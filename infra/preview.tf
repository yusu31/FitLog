# 確認用の入口（Issue #657）。見た目・操作の PR を、マージ前に本人がスマホと PC で操作して確かめるための URL。
# 画面は確認用の S3（PR のブランチを組み立てて置く。scripts/deploy-preview.sh）、/api/* は本番と同じ Lambda へ振り分ける。
# データは本番と同じ（画面だけの変更を確かめる用途）。API と DB を分ける案は、API を変える論点（⑥デモの作り直し）で再判断する。
# 守りのヘッダ・CloudFront Function・OAC は本番（cloudfront.tf）と同じものを使い回す。料金は CloudFront と S3 の無料枠内の見込み。

resource "aws_s3_bucket" "preview" {
  bucket = "${var.name_prefix}-preview-${data.aws_caller_identity.current.account_id}"
  # 中身は組み立て直せる画面のファイルだけ。destroy のとき、中のファイルごと消してよい
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "preview" {
  bucket                  = aws_s3_bucket.preview.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

data "aws_iam_policy_document" "preview" {
  statement {
    sid       = "AllowCloudFrontRead"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.preview.arn}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    # 確認用のディストリビューションだけに許す
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.preview.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "preview" {
  bucket     = aws_s3_bucket.preview.id
  policy     = data.aws_iam_policy_document.preview.json
  depends_on = [aws_s3_bucket_public_access_block.preview]
}

# 振る舞いは本番（cloudfront.tf の main）と同じ。違うのは画面の置き場（確認用の S3）だけ
resource "aws_cloudfront_distribution" "preview" {
  enabled             = true
  comment             = "${var.name_prefix}: 確認用（画面は確認用 S3、/api/* は本番の Lambda）"
  default_root_object = "index.html"
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  # 料金区分は本番と同じ既定（日本の拠点を含む）。安い区分（北米・欧州だけ）にすると、本番より遅く見えて確認を誤らせる

  origin {
    origin_id                = "site"
    domain_name              = aws_s3_bucket.preview.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.s3.id
  }

  origin {
    origin_id                = "api"
    domain_name              = local.lambda_url_host
    origin_access_control_id = aws_cloudfront_origin_access_control.lambda.id
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    target_origin_id           = "site"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
    compress                   = true

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.index_html.arn
    }
    function_association {
      event_type   = "viewer-response"
      function_arn = aws_cloudfront_function.index_html_response.arn
    }
  }

  ordered_cache_behavior {
    path_pattern               = "/serwist/*"
    target_origin_id           = "site"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.disabled.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.service_worker.id
    compress                   = true
  }

  ordered_cache_behavior {
    path_pattern               = "/api/*"
    target_origin_id           = "api"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
    compress                   = true
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

# 確認用のディストリビューションにも、API の Lambda を呼ぶことを許す（本番と同じ2つ。lambda.tf）
resource "aws_lambda_permission" "preview_url" {
  statement_id           = "AllowPreviewCloudFrontInvokeUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.api.function_name
  principal              = "cloudfront.amazonaws.com"
  source_arn             = aws_cloudfront_distribution.preview.arn
  function_url_auth_type = "AWS_IAM"
}

resource "aws_lambda_permission" "preview_invoke" {
  statement_id             = "AllowPreviewCloudFrontInvoke"
  action                   = "lambda:InvokeFunction"
  function_name            = aws_lambda_function.api.function_name
  principal                = "cloudfront.amazonaws.com"
  source_arn               = aws_cloudfront_distribution.preview.arn
  invoked_via_function_url = true
}

# better-auth は既定で本番の URL からのログイン・書き込みしか受け付けない（Origin 検査）。確認用の入口を足す値。
# Lambda の環境変数に直接書くと「Lambda → この入口 → Lambda の URL → Lambda」と依存が輪になるので、
# Parameter Store に置き、API が起動時に読む（backend/src/config/ssm-secrets.ts の extra-trusted-origins）。秘密ではないので String
resource "aws_ssm_parameter" "extra_trusted_origins" {
  name        = local.extra_trusted_origins_name
  description = "better-auth が追加で信頼する送り元（確認用の入口）。Terraform が入れる"
  type        = "String"
  value       = "https://${aws_cloudfront_distribution.preview.domain_name}"
}

locals {
  # IAM の許可（iam.tf）はこの名前から ARN を組み立てる（上のリソースを参照すると、Lambda の更新を許可の後に回せなくなるため）
  extra_trusted_origins_name = "${local.ssm_prefix}/extra-trusted-origins"
}
