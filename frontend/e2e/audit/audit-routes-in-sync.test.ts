import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// 02-10 G-29: 画面（app/**/page.tsx）を足したのに監査（ui.audit.ts の SCREENS）へ足し忘れる、を落とす。
// 監査は手動実行なので、追従漏れは写真が撮られないまま気づかれない。ここで毎回の vitest が見張る。
const appDir = join(__dirname, '..', '..', 'app');
const audit = readFileSync(join(__dirname, 'ui.audit.ts'), 'utf8');

function pages(dir: string, base = ''): { route: string; src: string }[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return pages(p, `${base}/${f}`);
    return f === 'page.tsx' ? [{ route: `${base}/`, src: readFileSync(p, 'utf8') }] : [];
  });
}

// 一覧の path では写せず、操作して着く画面（SCREENS の name で守られている）
const REACHED_BY_ACTION: Record<string, string> = {
  '/record/': 'record',
  '/record-detail/': 'record-detail',
  '/member/': 'member',
};

describe('監査の画面表と app の画面（G-29）', () => {
  const screenPaths = [...audit.matchAll(/path: '([^']+)'/g)].map((m) => m[1].split('?')[0]);
  const screenNames = [...audit.matchAll(/name: '([^']+)'/g)].map((m) => m[1]);
  // 転送だけの旧画面（LegacyRedirect）は写す対象ではない
  const real = pages(appDir).filter((p) => !p.src.includes('LegacyRedirect') && p.route !== '/');

  it('画面を探せている（0件で素通りしない）', () => {
    expect(real.length).toBeGreaterThanOrEqual(20);
  });

  it('転送でない画面はすべて、監査の画面表に入っている', () => {
    const missing = real
      .map((p) => p.route)
      .filter((r) => !screenPaths.includes(r) && !(r in REACHED_BY_ACTION && screenNames.includes(REACHED_BY_ACTION[r])));
    expect(missing).toEqual([]);
  });
});
