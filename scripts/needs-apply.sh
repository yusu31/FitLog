#!/usr/bin/env bash
# 公開で terraform apply を飛ばせるか判定する（Issue #743）。表示だけで、本番は何も変えない。
#   終了コード 0 = apply は不要（前回の公開から infra/ と backend/ に変更が無い）
#   終了コード 1 = apply が必要、または判定できない（迷ったら必要側に倒す）
# 前回の公開コミットは、公開版の画面に入っている版（NEXT_PUBLIC_APP_REVISION）から探す。
# 単独で使える: scripts/needs-apply.sh [公開URL]。テスト用に PUBLISHED_REV=<ハッシュ> で版を直接渡せる。
# 前提: 公開のたびに apply と画面の更新を同じコミットで行っている（飛ばしたときは変更が無いと確かめた時だけ）。
#       手元の .lambda/（API の一式）が前回の公開時のままであること。AWS 側を手で変えた分は見つけられない。
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
need() { echo "apply が必要: $1"; exit 1; }

rev="${PUBLISHED_REV:-}"
if [ -z "$rev" ]; then
  URL="${1:-$(terraform "-chdir=$ROOT/infra" output -raw site_url 2>/dev/null || true)}"
  URL="${URL%/}"
  [ -n "$URL" ] || need "公開 URL が読めません"
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  for p in $(curl -s --max-time 20 "$URL/settings/" | grep -o '/_next/static/[^"]*\.js' | sort -u); do
    curl -s --max-time 20 "$URL$p" -o "$tmp/$(basename "$p")" || true
  done
  # 手元の履歴を新しい順に見て、画面の JS に "ハッシュ" が文字列として入っている最初のコミットを前回の公開とする
  for h in $(git log -n 300 --format=%h HEAD); do
    if grep -rqF -- "\"$h\"" "$tmp" 2>/dev/null; then rev="$h"; break; fi
  done
  [ -n "$rev" ] || need "公開版の版が読めない、または手元の履歴にありません"
fi
git cat-file -e "$rev^{commit}" 2>/dev/null || need "版 $rev が手元の履歴にありません（git fetch してください）"

# API の一式に入らないテストだけの変更は数えない
SPEC=(infra backend ':(exclude)backend/test' ':(exclude)backend/**/*.spec.ts')
if git diff --quiet "$rev" HEAD -- "${SPEC[@]}"; then
  echo "apply は不要: 前回の公開（$rev）から infra/・backend/ に変更はありません"
  exit 0
fi
echo "apply が必要: 前回の公開（$rev）から次のファイルが変わっています"
git diff --stat "$rev" HEAD -- "${SPEC[@]}" | tail -n 8
exit 1
