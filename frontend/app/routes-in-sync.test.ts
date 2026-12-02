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

// #583: 知らない URL の画面（/404.html）を返すときだけ、応答の状態を 404 にする（soft 404 を防ぐ）。
// viewer-response の event.request.uri が「元の URL」でも「読み替えた後の URL」でも、同じ結果になること
type Res = { statusCode: number; statusDescription: string };
const respondHandler = new Function(`${FN}; return handler;`)() as (e: { context: { eventType: string }; request: Req; response: Res }) => Res;
const respond = (uri: string): number => respondHandler({ context: { eventType: 'viewer-response' }, request: { uri }, response: { statusCode: 200, statusDescription: 'OK' } }).statusCode;

describe('CloudFront Function の応答（viewer-response・soft 404 を防ぐ）', () => {
  it('知らないパスは、元の URL でも読み替え後（/404.html）でも 404', () => {
    for (const uri of ['/nope', '/nope/', '/settings/nope/', '/me/body/extra', '/404.html']) expect(respond(uri), uri).toBe(404);
  });

  it('知っている画面は、元の URL でも読み替え後（…/index.html）でも 200 のまま', () => {
    for (const uri of ['/', '/index.html', '/login', '/login/', '/login/index.html', '/settings/group', '/settings/group/index.html']) expect(respond(uri), uri).toBe(200);
  });

  it('ファイル（js・画像・manifest）は触らない', () => {
    for (const uri of ['/_next/static/chunks/app.js', '/icons/icon-192.png', '/manifest.webmanifest', '/serwist/sw.js']) expect(respond(uri), uri).toBe(200);
  });

  it('404 にするときは説明の文言も Not Found にし、本文・ヘッダーは変えない', () => {
    const res = respondHandler({ context: { eventType: 'viewer-response' }, request: { uri: '/nope' }, response: { statusCode: 200, statusDescription: 'OK', headers: { 'content-type': { value: 'text/html' } }, body: 'x' } as Res });
    expect(res.statusDescription).toBe('Not Found');
    expect(res).toMatchObject({ headers: { 'content-type': { value: 'text/html' } }, body: 'x' });
  });

  it('viewer-request としての動き（読み替え）は変わらない', () => {
    expect(go('/nope')).toBe('/404.html');
    expect(go('/login')).toBe('/login/index.html');
  });
});

