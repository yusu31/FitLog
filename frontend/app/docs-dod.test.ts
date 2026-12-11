import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// 02-10 G-01: 提出物の完成の定義（講義 No.39 の9項目）のうち、機械で測れる所を毎回確かめる。
// 表は Obsidian `Projects/FitLog/02-10_完成の定義9項目.md`。LICENSE の有無は本人の判断待ちなので、ここでは見ない。
const repo = join(__dirname, '..', '..');
const readme = readFileSync(join(repo, 'README.md'), 'utf8');

describe('完成の定義（G-01）', () => {
  it('項目1: README に必須の節がそろっている', () => {
    const headings = [...readme.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
    for (const h of ['主な機能', '技術スタック', '構成図', 'ドキュメント', 'ローカルで動かす', 'テスト', '公開について', '既知の制限']) {
      expect(headings, `README に「## ${h}」が無い`).toContain(h);
    }
    expect(readme).toMatch(/!\[[^\]]*\]\(\.\/docs\/images\/[^)]+\.png\)/); // スクショ
    expect(readme).toMatch(/```mermaid/); // 構成図
    expect(readme).toContain('選定の理由');
  });

  it('項目2: README に CI のバッジがある', () => {
    expect(readme).toMatch(/\[!\[CI\]\(https:\/\/github\.com\/[^/]+\/FitLog\/actions\/workflows\/ci\.yml\/badge\.svg\)\]/);
  });

  it('項目4: 追跡されている作業ゴミが無い', () => {
    const tracked = execFileSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n');
    const junk = tracked.filter((f) => /(^|\/)(\.DS_Store|Thumbs\.db|Hello World\.txt|.*\.(orig|rej|bak|tmp))$/i.test(f) || /^(\.claude\/worktrees|\.playwright-mcp)\//.test(f));
    expect(junk).toEqual([]);
  });

  it('G-37: 既知の制限の台帳があり、README から辿れ、種類と理由を持つ', () => {
    const doc = readFileSync(join(repo, 'docs', 'known-limitations.md'), 'utf8');
    expect(readme).toContain('./docs/known-limitations.md');
    const rows = doc.split('\n').filter((l) => /^\|/.test(l)).slice(2);
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const r of rows) {
      const cells = r.split('|').slice(1, -1).map((c) => c.trim());
      expect(cells, r).toHaveLength(4);
      expect(['作らない', '先送り', '却下', '行わない'], r).toContain(cells[1]);
      expect(cells[2].length, r).toBeGreaterThan(5);
    }
  });

  it('G-13: README に「試してみる」があり、ログインせずに試すデモと2人で試す手順がある（パスワード等の秘密は載せない。公開は停止中と書く）', () => {
    const sec = readme.split(/^## 試してみる$/m)[1]?.split(/^## /m)[0] ?? '';
    expect(sec).toContain('ログインせずにデモで試す');
    expect(sec).toContain('2人で試す');
    expect(sec).not.toMatch(/example\.com|fitlog-demo/);
    // 2026-12-11 に AWS 側を削除した（案D）。停止中と書き、動かない URL は載せない（旧: Issue #734 で公開 URL を載せる検査）
    expect(sec).toContain('停止中');
    expect(sec).not.toMatch(/https:\/\/[a-z0-9]+\.cloudfront\.net/);
  });

  it('項目9: 既知の制限に「作っていないもの」が書かれている', () => {
    const limits = readme.split(/^## 既知の制限$/m)[1]?.split(/^## /m)[0] ?? '';
    expect(limits).toContain('作っていないもの');
    expect(limits).toContain('FIT');
  });
});
