# 入口（CloudFront）。docs/infrastructure.md 2.1章。/api/* は Lambda へ、それ以外は S3 へ振り分ける。
# 入口が1つなので、画面と API は「同じサイト」になり、Cookie がそのまま送られる。

# AWS が用意している設定（名前で引く）
data "aws_cloudfront_cache_policy" "disabled" {
  # API はログインした本人ごとに答えが違うので、キャッシュしない
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_origin_request_policy" "all_viewer_except_host" {
  # Cookie・Origin・クエリ文字列などを Lambda へ渡し、Host は渡さない（Lambda 側の署名の検証と食い違うため。infrastructure.md 2.1・3.1章）
  name = "Managed-AllViewerExceptHostHeader"
}

# OAC（Origin Access Control）: CloudFront が、自分が誰かを証明する署名を付けて、S3 と Lambda を呼ぶ仕組み
resource "aws_cloudfront_origin_access_control" "s3" {
  name                              = "${var.name_prefix}-s3"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_origin_access_control" "lambda" {
  name                              = "${var.name_prefix}-lambda"
  origin_access_control_origin_type = "lambda"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# 画面のパスに index.html を付け、知らないパスは 404.html にする（S3 を OAC で読むと自動では読み替わらないため。infrastructure.md 2.1章）。
# 本体は functions/index-html.js（画面の一覧と同じかを frontend/app/routes-in-sync.test.ts が確かめる。02-10 C-05）
resource "aws_cloudfront_function" "index_html" {
  name    = "${var.name_prefix}-index-html"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/functions/index-html.js")
}

# 同じファイルを、応答の段階（viewer-response）にも使う。知らない URL の画面（/404.html）を返すときだけ、HTTP の状態を 404 にする
# （読み替えるだけだと S3 の 200 のまま＝soft 404。#583）。API の 403・404 には触れない（default behavior だけに付ける）
resource "aws_cloudfront_function" "index_html_response" {
  name    = "${var.name_prefix}-index-html-response"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/functions/index-html.js")
}

# Service Worker のファイル（/serwist/sw.js）に付けるヘッダー。
# ① Service-Worker-Allowed: / … 置き場所が /serwist/ の下なので、サイト全体（/）を担当してよいと許す。無いと登録が失敗する
# ② Cache-Control: no-cache … 古い Service Worker が端末に居座らないよう、毎回 CloudFront と端末が更新を確かめる
resource "aws_cloudfront_response_headers_policy" "service_worker" {
  name = "${var.name_prefix}-service-worker"

  # 下の security と同じ守りのヘッダ（1つの振る舞いには1つのポリシーしか付けられないため、ここにも書く）
  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = false
      preload                    = false
      override                   = true
    }
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }
  }

  custom_headers_config {
    items {
      header   = "Service-Worker-Allowed"
      value    = "/"
      override = true
    }
    items {
      header   = "Cache-Control"
      value    = "no-cache"
      override = true
    }
  }
}

# 画面と API の応答に付ける守りのヘッダ（02-10 G-06）。料金はかからない。
# ① HSTS … 一度開いた端末は、次から http でなく https だけで開く（1年）。cloudfront.net の他の名前には及ばないよう include_subdomains は付けない
# ② nosniff … ファイルの種類を推測させない（画像のふりをしたスクリプトを動かさない）
# ③ DENY … 他のサイトの枠（iframe）の中に表示させない（クリックの乗っ取りを防ぐ）
# ④ Referrer-Policy … 外のサイトへ移るとき、URL の道のり（?token= など）を渡さない
# CSP は入れない: 地図（MapLibre の worker・OpenFreeMap）・動画（blob:）・Service Worker と食い違うと画面が壊れるため。入れるなら Report-Only で測ってから
resource "aws_cloudfront_response_headers_policy" "security" {
  name = "${var.name_prefix}-security"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = false
      preload                    = false
      override                   = true
    }
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }
  }
}

locals {
  # Function URL は https://xxxx.lambda-url.<region>.on.aws/ の形。CloudFront の origin には、https:// と末尾の / を除いたホスト名を渡す
  lambda_url_host = replace(replace(aws_lambda_function_url.api.function_url, "https://", ""), "/", "")
}

resource "aws_cloudfront_distribution" "main" {
  enabled             = true
  comment             = "${var.name_prefix}: 画面は S3、/api/* は Lambda"
  default_root_object = "index.html"
  is_ipv6_enabled     = true
  http_version        = "http2and3"

  origin {
    origin_id                = "site"
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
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

  # 画面・地図: キャッシュする（ファイル名にハッシュが付く静的ファイルが中心）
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

  # Service Worker: キャッシュせず、上のヘッダーを付ける。/serwist/ の下には sw.js 以外も出る（読み込む部品）が、同じ扱いで困らない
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

  # API: キャッシュしない。GET/POST/PATCH/DELETE をすべて通す（公開の第1段で PATCH・DELETE が通るか確かめる。infrastructure.md 3.2章）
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

  # 証明書は既定の *.cloudfront.net（独自ドメインは持たない）
  viewer_certificate {
    cloudfront_default_certificate = true
  }

  # 料金プラン（Free）は、この設定では選べるか未確認。スパイクで画面から確かめる（infrastructure.md 6章）
}
