import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// 02-10 C-05: CloudFront Function（infra/functions/index-html.js）の画面の一覧が、app/**/page.tsx と同じか。
// ずれると、新しい画面が公開版で「見つかりません」になる（または消した画面が 404 にならない）
const FN = readFileSync(join(__dirname, '..', '..', 'infra', 'functions', 'index-html.js'), 'utf-8');

function pages(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...pages(p, base ? `${base}/${name}` : name));
    else if (name === 'page.tsx') out.push(base);
  }
  return out;
}

type Req = { uri: string };
const handler = new Function(`${FN}; return handler;`)() as (e: { request: Req }) => Req;
const go = (uri: string) => handler({ request: { uri } }).uri;

describe('CloudFront Function の画面の一覧（index-html.js）', () => {
  it('app/**/page.tsx と同じ', () => {
    const routes = JSON.parse(FN.match(/var ROUTES = (\[[\s\S]*?\]);/)![1].replace(/'/g, '"').replace(/,\s*\]/, ']')) as string[];
    expect([...routes].sort()).toEqual(pages(__dirname).sort());
  });
});

describe('CloudFront Function の読み替え', () => {
  it('画面のパスは、末尾の / があっても無くてもそのフォルダの index.html', () => {
    expect(go('/')).toBe('/index.html');
    expect(go('/login/')).toBe('/login/index.html');
    expect(go('/login')).toBe('/login/index.html');
    expect(go('/settings/group')).toBe('/settings/group/index.html');
  });

  it('ファイルはそのまま', () => {
    expect(go('/_next/static/chunks/app.js')).toBe('/_next/static/chunks/app.js');
    expect(go('/icons/icon-192.png')).toBe('/icons/icon-192.png');
    expect(go('/404.html')).toBe('/404.html');
  });

  it('知らないパスは 404.html', () => {
    expect(go('/nope')).toBe('/404.html');
    expect(go('/nope/')).toBe('/404.html');
    expect(go('/settings/nope/')).toBe('/404.html');
    expect(go('/me/body/extra')).toBe('/404.html');
  });
});
