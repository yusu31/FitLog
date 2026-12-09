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

# 画面の版: 設定画面の JS に入っている SW_REVISION（コミットのハッシュ）を読み、手元の HEAD と比べる（02-10 G-08）。
# 公開版の更新日時だけでは、どのコミットが出ているか分からない（11/30 の版を「11/9」と思い込んだ実例）。
# SMOKE_EXPECT_HEAD=1（deploy.sh site が付ける）のときは、違えば NG。単独で使うときは版を表示するだけ
# SMOKE_REV: 比べる版を決めて渡す（公開の最中に別タブの git pull などで手元の HEAD が動いても誤判定しない。Issue #747）。無ければ今の HEAD
head_rev="${SMOKE_REV:-$(git -C "$ROOT" rev-parse --short HEAD)}"
found=""
tmp="$(mktemp -d)"
for p in $(curl -s --max-time 20 "$URL/settings/" | grep -o '/_next/static/[^"]*\.js' | sort -u); do
  curl -s --max-time 20 "$URL$p" -o "$tmp/$(basename "$p")" || true
done
# 文字列として入っている版だけを探す（引用符つきの完全一致。数字の並びにたまたま当たって誤って OK にならないように）
if grep -rqF -- "\"$head_rev\"" "$tmp" 2>/dev/null; then found="$head_rev"; fi
rm -rf "$tmp"
if [ -n "$found" ]; then
  echo "OK: 公開版の版は手元の HEAD（$head_rev）と同じ"
elif [ "${SMOKE_EXPECT_HEAD:-}" = "1" ]; then
  echo "NG: 公開版の画面に HEAD（$head_rev）の版が見つかりません（置き忘れ・キャッシュの可能性）" >&2; ng=1
else
  echo "INFO: 公開版の画面に手元の HEAD（$head_rev）の版は見つかりません（古い版が出ている可能性。確かめるなら SMOKE_EXPECT_HEAD=1）"
fi

# ログインの画面は 200
code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$URL/login/" || echo 000)"
if [ "$code" = "200" ]; then echo "OK: $URL/login/ → $code"; else echo "NG: $URL/login/ → $code" >&2; ng=1; fi

# 知らない URL は、404 の画面を HTTP 404 で返す（#509 の CloudFront Function と、#583 の応答の関数を apply した後）。
# 200（soft 404）や 403（apply 前）のままなら、terraform apply が済んでいないので落とす
code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$URL/this-page-does-not-exist/" || echo 000)"
if [ "$code" = "404" ]; then echo "OK: 知らない URL → 404"; else echo "NG: 知らない URL → $code（404 のはず。200 は応答の関数 #583、403 は #509 の terraform apply が済んでいない）" >&2; ng=1; fi

exit $ng
