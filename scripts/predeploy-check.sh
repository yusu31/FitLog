#!/usr/bin/env bash
# 公開前の検査（Issue #498）。deploy.sh が最初に呼ぶ。1つでも満たさなければ止まり、何も公開しない。
#   1) main ブランチで、作業ツリーがクリーン（未コミットの変更が無い）
#   2) 手元の main が origin/main と同じコミット（古い版・未マージの版を出さない）
#   3) そのコミットで CI（ci.yml）が success（lint・型・単体・結合・ビルド・E2E・gitleaks・Trivy）
#   4) そのコミットで監査（audit.yml・Playwright の写真と機械検査）が success
# 監査が未実行なら: gh workflow run audit.yml --ref main を実行し、終わってからやり直す。
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
fail() { echo "NG: $1" >&2; exit 1; }

[ "$(git rev-parse --abbrev-ref HEAD)" = "main" ] || fail "main ブランチではありません"
[ -z "$(git status --porcelain --untracked-files=no)" ] || fail "未コミットの変更があります"
git fetch origin main --quiet
SHA="$(git rev-parse HEAD)"
[ "$SHA" = "$(git rev-parse origin/main)" ] || fail "手元の main が origin/main と違います（git pull してください）"

check_workflow() {
  local wf="$1" label="$2" hint="$3" result
  result="$(gh run list --workflow="$wf" --commit "$SHA" --json conclusion,status --jq 'map(select(.status=="completed"))|.[0].conclusion // "none"')"
  [ "$result" = "success" ] || fail "$label が success ではありません（結果: $result）。$hint"
  echo "OK: $label success（$(git rev-parse --short HEAD)）"
}
check_workflow ci.yml "CI" "GitHub の Actions で確認してください"
check_workflow audit.yml "監査" "gh workflow run audit.yml --ref main を実行し、終わってからやり直してください"
echo "公開前の検査: すべて通りました"
