# Lambda の実行ロール（docs/infrastructure.md 4.2章。最小権限）
# 許すこと: ①ログを書く ②秘密情報（上の3つだけ）を読む。S3 への書き込み・s3:*・* への許可はしない。
# 動画・GPX 用の S3 の権限は、その S3 を作る 02-4 で足す。
data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "lambda" {
  name               = "${var.name_prefix}-lambda"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

# ログを書く標準の基本ポリシー（CloudWatch Logs への書き込みだけ）
resource "aws_iam_role_policy_attachment" "lambda_logs" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "lambda_secrets" {
  statement {
    sid = "ReadOwnParameters"
    # GetParameters（まとめて読む）: backend/src/config/ssm-secrets.ts が起動時に3つを1回で読むために使う。
    # GetParameter（1件ずつ）だけでは、まとめて読む呼び出しが拒否される（IAM シミュレーターで implicitDeny を確認）
    actions = ["ssm:GetParameter", "ssm:GetParameters"]
    # 3つの秘密情報＋確認用の入口（preview.tf）。確認用の分は名前から組み立てる（リソースを参照すると依存が輪になる）。
    # 許可が無い名前が1つでも混ざると、まとめて読む呼び出し全体が拒否され API が起動しない。だから Lambda は、この許可の後に更新する（lambda.tf の depends_on）
    resources = concat(
      [for p in aws_ssm_parameter.secret : p.arn],
      ["arn:aws:ssm:${var.aws_region}:${data.aws_caller_identity.current.account_id}:parameter${local.extra_trusted_origins_name}"],
    )
  }
}

resource "aws_iam_role_policy" "lambda_secrets" {
  name   = "read-own-parameters"
  role   = aws_iam_role.lambda.id
  policy = data.aws_iam_policy_document.lambda_secrets.json
}

# 動画の署名付き URL（POST/GET）を発行する人（このロール）が、その操作の権限を持っている必要がある。
# 許すのは動画用バケットの videos/ の下だけ（キーは videos/{id}。backend/src/videos）。ListBucket は許さない。
# DeleteObject は退会（F2-b）で本人の動画を消すために足した。持ち主の確認はアプリ側（account-deletion.ts）で行う
data "aws_iam_policy_document" "lambda_videos" {
  statement {
    sid       = "VideoObjects"
    actions   = ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.videos.arn}/videos/*"]
  }
}

resource "aws_iam_role_policy" "lambda_videos" {
  name   = "videos-objects"
  role   = aws_iam_role.lambda.id
  policy = data.aws_iam_policy_document.lambda_videos.json
}
