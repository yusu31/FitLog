#!/usr/bin/env bash
# 公開後のスモーク（Issue #498）。deploy.sh が公開の最後に呼ぶ。単独でも使える: scripts/smoke-prod.sh https://...
#   画面（/）と API の窓口（/api/health）が 200 を返すか。落ちたら終了コード 1。
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
URL="${1:-$(terraform "-chdir=$ROOT/infra" output -raw site_url)}"
URL="${URL%/}"
[ -n "$URL" ] || { echo "公開 URL が読めません" >&2; exit 1; }
ng=0
for path in / /api/health; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$URL$path" || echo 000)"
  if [ "$code" = "200" ]; then echo "OK: $URL$path → $code"; else echo "NG: $URL$path → $code" >&2; ng=1; fi
done
exit $ng
