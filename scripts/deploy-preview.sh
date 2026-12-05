#!/usr/bin/env bash
# 確認用の入口（infra/preview.tf・Issue #657）に、今のブランチの画面を置く。
# 見た目・操作の PR を、マージ前に本人がスマホと PC で操作して確かめるため（CLAUDE.md「見た目・操作の変更の進め方」⑤）。
#
#   scripts/deploy-preview.sh
#
# - 置くのは画面だけ。/api/* は本番の API（Lambda）とデータを使う。API を変える PR は、これだけでは確かめられない
# - 本番の画面（site_bucket）には触れない。置き先のバケット名を表示し、確認用（-preview-）でなければ止める
# - npm ci は使わない（node_modules を作り直して手元の環境を壊すことがある）。依存は入っている前提
# 前提: AWS CLI と Terraform が使え、infra/ で preview.tf を apply 済み（outputs が読める）こと。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TF=(terraform "-chdir=$ROOT/infra")

bucket="$("${TF[@]}" output -raw preview_bucket)"
dist_id="$("${TF[@]}" output -raw preview_distribution_id)"
url="$("${TF[@]}" output -raw preview_url)"

# 取り違え防止: 確認用のバケット名でなければ何もしない（terraform output が空や本番の名前を返したとき）
case "$bucket" in
  *-preview-*) ;;
  *) echo "確認用のバケット名ではありません: '$bucket'（何も変えていません）" >&2; exit 1 ;;
esac

rev="$(git -C "$ROOT" rev-parse --short HEAD)"
branch="$(git -C "$ROOT" rev-parse --abbrev-ref HEAD)"
echo "置くもの: $branch ($rev) → s3://$bucket"

(cd "$ROOT/frontend" && SW_REVISION="$rev" npm run build)

# ハッシュ付きの部品は長くキャッシュ、それ以外は毎回確かめる（本番の手順と同じ。docs/operations.md）
aws s3 sync "$ROOT/frontend/out/_next/static" "s3://$bucket/_next/static" \
  --cache-control "public,max-age=31536000,immutable"
aws s3 sync "$ROOT/frontend/out" "s3://$bucket" --delete --exclude "_next/static/*" \
  --cache-control "public,max-age=0,must-revalidate"
aws cloudfront create-invalidation --distribution-id "$dist_id" --paths "/*" >/dev/null

echo "確認用 URL: $url （$branch / $rev）"
"$ROOT/scripts/smoke-prod.sh" "$url"
