output "site_url" {
  description = "画面の入口（これが better-auth-url に入れる値。https://xxxx.cloudfront.net）"
  value       = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "distribution_id" {
  description = "CloudFront の ID（キャッシュを消すときに使う）"
  value       = aws_cloudfront_distribution.main.id
}

output "site_bucket" {
  description = "画面用 S3 のバケット名（out/ を置く場所）"
  value       = aws_s3_bucket.site.id
}

output "lambda_function_name" {
  description = "API の Lambda の名前（zip を更新するときに使う）"
  value       = aws_lambda_function.api.function_name
}

output "ssm_prefix" {
  description = "秘密情報を手で入れるときの名前の頭"
  value       = local.ssm_prefix
}

output "video_bucket" {
  description = "動画用 S3 のバケット名（Lambda の環境変数 VIDEO_BUCKET に入る）"
  value       = aws_s3_bucket.videos.id
}

output "preview_url" {
  description = "確認用の入口（PR を本人が操作して確かめる URL。preview.tf）"
  value       = "https://${aws_cloudfront_distribution.preview.domain_name}"
}

output "preview_distribution_id" {
  description = "確認用の CloudFront の ID（置き直したあとキャッシュを消すときに使う）"
  value       = aws_cloudfront_distribution.preview.id
}

output "preview_bucket" {
  description = "確認用の画面を置く S3 のバケット名"
  value       = aws_s3_bucket.preview.id
}
