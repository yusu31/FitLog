import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// 02-10 G-04: 要件の「意図的に作らないもの」（docs/requirements.md「差別化ポイント」・F-29・F-31）を、画面のソース全体で機械的に確かめる。
// 全体ランキング・連続日数（ストリーク）・仲間の順位・目標の未達（あと◯km・達成率）を画面に出さない。
// 責めない言葉（lib/forbidden-words.ts）は文言の定数だけを見るので、ここではソース全体（直書きの文字も）を見る。
const root = join(__dirname, '..');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (name === 'node_modules' || name === 'generated.ts') return [];
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const sources = ['components', 'app', 'lib']
  .flatMap((d) => walk(join(root, d)))
  .filter((p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p))
  .map((p) => ({ path: p.replace(root, ''), text: readFileSync(p, 'utf8') }));
// コメント行は見ない（// と {/* */}）。作らない理由をコメントに書くのは良い
const code = (text: string) => text.split('\n').filter((l) => !/^\s*(\/\/|\{?\/\*|\*)/.test(l)).join('\n');

// 「作らない」ことを利用者に説明する文と、きつさの目安（RIR）だけは、語が出てもよい
const ALLOWED = ['連続日数は数えません', 'あと5回はできそう'];
const NOT_BUILT: { name: string; re: RegExp }[] = [
  { name: '全体ランキング', re: /ランキング/ },
  { name: '連続日数（ストリーク）', re: /連続|ストリーク|streak/i },
  { name: '仲間の順位', re: /順位|\d\s*位|\}\s*位/ },
  { name: '目標の未達', re: /未達|達成率|あと\s*[\d０-９$]/ },
];
const hits = (text: string) => {
  const t = ALLOWED.reduce((s, a) => s.split(a).join(''), text);
  return NOT_BUILT.filter((n) => n.re.test(t)).map((n) => n.name);
};

describe('要件の「作らないもの」を画面に出さない（G-04）', () => {
  it('検査そのものが働く（違反の例は引っかかり、許した文は通る）', () => {
    expect(hits("'全体ランキング'")).toEqual(['全体ランキング']);
    expect(hits('`${n}日連続`')).toEqual(['連続日数（ストリーク）']);
    expect(hits("'3位'")).toEqual(['仲間の順位']);
    expect(hits('`${rank}位`')).toEqual(['仲間の順位']);
    expect(hits('`目標まであと${km}km`')).toEqual(['目標の未達']);
    expect(hits("'はい。連続日数は数えません。'")).toEqual([]);
    expect(hits("'ややきつい（あと5回はできそう）'")).toEqual([]);
  });

  it('画面のソースのどこにも出ない', () => {
    const bad = sources.flatMap((s) => hits(code(s.text)).map((n) => `${s.path}: ${n}`));
    expect(bad).toEqual([]);
  });
});
