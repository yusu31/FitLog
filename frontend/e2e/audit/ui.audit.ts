import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { AUDIT_NOW, PASSWORD, type SeedResult } from './seed';
import { hideDevOverlay } from './hide-dev-overlay';

// 1b UI 一貫性の機械検査（実施要領 7章 P1-1b）。全画面×画面条件×状態を撮り、見えている要素の computed style と位置・大きさを JSON に残す。
// 判定は analyze-ui.py が行う（基準は実施前に固定済み: 要領 7章 P1-1b「判定」）。P5 で同じスクリプトをそのまま再実行して前後を比べる。
const OUT = join(__dirname, 'out', 'ui');
// 動画の置き場（S3）は結合テスト環境に無いので、動画の URL を聞かれたら見本の 2 秒動画を返す（実行はしない。シードで動画の行だけ作ってある）
const SAMPLE_VIDEO = join(__dirname, 'sample-2s.mp4');
const SAMPLE_PATH = '/audit-sample-2s.mp4';
const seed = (): SeedResult => JSON.parse(readFileSync(join(__dirname, '.seed.json'), 'utf-8'));

const VIEWPORTS = [
  { id: '390x844', width: 390, height: 844, dsf: 1 },
  { id: '360x780', width: 360, height: 780, dsf: 1 },
  { id: '844x390', width: 844, height: 390, dsf: 1 },
  { id: '195x422-x2', width: 195, height: 422, dsf: 2 }, // 390 幅の 200% 拡大に相当（WCAG 1.4.4）
  { id: '320x568', width: 320, height: 568, dsf: 1 }, // 1.4.10 リフロー
  // 02-10 S3: PC（左のメニュー・中央・右の仲間の3列）。PC とスマホで中身と動きが同じかを並べて見る
  { id: '1280x800', width: 1280, height: 800, dsf: 1 },
] as const;

type Shot = { name: string; path: string; prepare?: (page: Page) => Promise<void> };

const SCREENS: Shot[] = [
  { name: 'home', path: '/home/' },
  { name: 'log', path: '/log/' },
  { name: 'exercises', path: '/exercises/' },
  { name: 'run', path: '/run/' },
  { name: 'rest', path: '/rest/' },
  { name: 'friends', path: '/friends/' },
  { name: 'me', path: '/me/' },
  { name: 'me-posts', path: '/me/posts/' },
  { name: 'me-profile', path: '/me/profile/' },
  { name: 'settings', path: '/settings/' },
  { name: 'settings-account', path: '/settings/account/' },
  { name: 'settings-group', path: '/settings/group/' },
  { name: 'settings-credits', path: '/settings/credits/' },
  { name: 'settings-help', path: '/settings/help/' }, // 02-10 G-29: 検査（audit-routes-in-sync）が足し忘れを見つけた
  // 2026-11-24（P5）: P1 の後に増えた画面を足した（前後の比較は元の画面どうしで行い、足した分は別に数える）
  { name: 'me-body', path: '/me/body/' },
  { name: 'me-chara', path: '/me/chara/' },
  { name: 'notifications', path: '/notifications/' },
  {
    // 記録中の画面（いつものメニューから始める）
    name: 'record',
    path: '/log/',
    prepare: async (page) => {
      await page.getByRole('button', { name: /を始める$/ }).first().click();
      await page.waitForURL(/\/record/);
    },
  },
  {
    // 記録の詳細（仲間の足跡から）
    name: 'record-detail',
    path: '/home/',
    prepare: async (page) => {
      await page.getByRole('list', { name: '足跡' }).getByRole('listitem').filter({ hasText: 'ユウスケ' }).first().getByRole('link', { name: 'くわしく見る' }).click();
      await page.waitForURL(/\/record-detail/);
    },
  },
  {
    // 自分の記録の詳細（記録タブの行から。from=me）。仲間の詳細とは別の画面なので別に撮る（Issue #629）
    name: 'record-detail-self',
    path: '/log/',
    prepare: async (page) => {
      await page.getByRole('link', { name: /ベンチプレス ほか1種目/ }).first().click();
      await page.waitForURL(/\/record-detail/);
    },
  },
  {
    // 中央の ● の扇を開いたところ（02-10 C-04: 名前はタイルの中・白い札なし）
    name: 'fan-open',
    path: '/home/',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'START 記録を始める' }).click();
      await page.waitForTimeout(400);
    },
  },
  {
    // 仲間のプロフィール（02-10: 詳細画面にも下のタブ・PC の3列が出るか）
    name: 'member',
    path: '/friends/',
    prepare: async (page) => {
      await page.getByRole('link', { name: /さんのプロフィール$/ }).first().click();
      await page.waitForURL(/\/member/);
    },
  },
  {
    // 結果シート（「できた」の直後）
    name: 'record-result-sheet',
    path: '/log/',
    prepare: async (page) => {
      await page.getByRole('button', { name: /を始める$/ }).first().click();
      await page.waitForURL(/\/record/);
      await page.getByRole('button', { name: 'できた' }).click();
      await page.waitForTimeout(600);
    },
  },
];
const PUBLIC: Shot[] = [
  { name: 'login', path: '/login/' },
  { name: 'signup', path: '/signup/' },
  { name: 'invite-invalid', path: '/invite/?token=invalid' },
  { name: 'terms', path: '/terms/' },
  { name: 'privacy', path: '/privacy/' },
  // 02-10 C-05: 存在しない URL（404 の画面）
  { name: 'not-found', path: '/no-such-page/' },
];

// 見えている要素の style・位置・大きさを集める（ブラウザ内で実行）
async function collect(page: Page) {
  return page.evaluate(() => {
    const out: Record<string, unknown>[] = [];
    const interactive = 'a,button,input,select,textarea,[role="button"],[role="tab"],[role="link"]';
    const vw = document.documentElement.clientWidth;
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0 || r.height === 0) continue;
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3 && (n.textContent ?? '').trim()).map((n) => (n.textContent ?? '').trim()).join('');
      const isInteractive = el.matches(interactive);
      if (!own && !isInteractive && !el.matches('h1,h2,h3,header,nav,main,footer')) continue;
      out.push({
        tag: el.tagName.toLowerCase(),
        text: (own || el.getAttribute('aria-label') || '').slice(0, 24),
        interactive: isInteractive,
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        lineHeight: cs.lineHeight,
        fontFamily: cs.fontFamily.split(',')[0].trim(),
        color: cs.color,
        background: cs.backgroundColor,
        radius: cs.borderRadius,
        shadow: cs.boxShadow === 'none' ? '' : cs.boxShadow,
        rect: [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10],
      });
    }
    // 固定の部品の位置（画面間で比べる）
    const pick = (sel: string) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10];
    };
    return {
      elements: out,
      overflowX: document.documentElement.scrollWidth - vw,
      scrollHeight: document.documentElement.scrollHeight,
      anchors: { h1: pick('h1'), header: pick('header'), main: pick('main'), nav: pick('nav'), tabbar: pick('nav[aria-label], [role="navigation"]') },
    };
  });
}

for (const state of ['active', 'new'] as const) {
  for (const vp of VIEWPORTS) {
    test(`UI ${state} ${vp.id}`, async ({ browser }) => {
      const s = seed();
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dsf, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(AUDIT_NOW);
      await hideDevOverlay(page);
      await page.route('**/api/videos/*/url', async (route) => {
        const res = await route.fetch();
        // 見られない（期限切れ 403・無い 404）はサーバーの答えのまま。見られるとき（200）と、置き場が無くて署名を作れなかったとき（503。見られる条件は通過済み）は見本の動画にする
        if (res.status() === 403 || res.status() === 404) return route.fulfill({ response: res });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: SAMPLE_PATH, expiresInSeconds: 300 }) });
      });
      await page.route(`**${SAMPLE_PATH}`, (route) => route.fulfill({ status: 200, contentType: 'video/mp4', body: readFileSync(SAMPLE_VIDEO) }));
      const dir = join(OUT, state, vp.id);
      mkdirSync(dir, { recursive: true });

      const shoot = async (shot: Shot) => {
        try {
          await page.goto(shot.path);
          await page.waitForLoadState('networkidle');
          if (shot.prepare) await shot.prepare(page);
          await page.waitForLoadState('networkidle');
          await page.waitForTimeout(300);
          const data = await collect(page);
          writeFileSync(join(dir, `${shot.name}.json`), JSON.stringify({ ...data, url: new URL(page.url()).pathname + new URL(page.url()).search }, null, 1), 'utf-8');
          // 地図（canvas）と動画は揺れるので隠して撮る。隠す色は既定のマゼンタだと「壊れた地図」に見えるので、灰色にする（V0: A07-8 の原因）
          await page.screenshot({ path: join(dir, `${shot.name}.png`), fullPage: true, mask: [page.locator('canvas'), page.locator('video')], maskColor: '#e5e7eb' });
        } catch (e) {
          writeFileSync(join(dir, `${shot.name}.error.txt`), String(e).slice(0, 600), 'utf-8');
        }
      };

      // 未ログインで撮る画面
      for (const shot of PUBLIC) await shoot(shot);
      // ログインして撮る
      const res = await page.request.post('/api/auth/sign-in/email', {
        data: { email: s.users[state].email, password: PASSWORD },
        headers: { Origin: new URL(page.url() === 'about:blank' ? (test.info().project.use.baseURL as string) : page.url()).origin },
      });
      if (!res.ok()) throw new Error(`login 失敗: ${res.status()}`);
      for (const shot of SCREENS) {
        // 記録・詳細・結果シートは new 状態では道が無い（いつものメニュー・仲間なし）ので対象外（待ち続けて時間切れになるため）
        if (state === 'new' && ['record', 'record-detail', 'record-detail-self', 'record-result-sheet', 'member'].includes(shot.name)) continue;
        await shoot(shot);
      }
      await ctx.close();
    });
  }
}
