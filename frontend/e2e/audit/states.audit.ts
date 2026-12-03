import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { AUDIT_NOW, PASSWORD, type SeedResult, type StateName } from './seed';
import { hideDevOverlay } from './hide-dev-overlay';
import { HOME_MESSAGES, LATE_MESSAGES } from '../../lib/messages';
import { THEME_KEY } from '../../lib/theme';

// 02-10 H-05・H-06: 状態の再現基盤。名前つきの状態（シード）×時計×失敗の注入を作り、決定表どおりに出る・出ないを判定して写真を残す。
// ファイル名は seed.audit.ts より後に並ぶ名前にする（workers: 1 でファイル名の順に流れる。シードが先に要る）。
// 判定は expect.soft（全部撮ってから最後にまとめて落とす）。結果は out/states/result-*.json にも書く。
const OUT = join(__dirname, 'out', 'states');
const seed = (): SeedResult => JSON.parse(readFileSync(join(__dirname, '.seed.json'), 'utf-8'));

const VIEWPORTS = [
  { id: '390x844', width: 390, height: 844 },
  { id: '1280x800', width: 1280, height: 800 },
] as const;

// 日本時間の日時。シードの「今日」は 2026-11-18（水）。記録の日付は seed.ts の at() を参照
const JST = (date: string, time = '09:00') => `${date}T${time}:00+09:00`;

type Check = { name: string; pass: boolean };
const results: Record<string, Check[]> = {};

async function open(browser: Browser, baseURL: string, vp: { width: number; height: number }, now: string, user: StateName | null) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(now);
  await hideDevOverlay(page);
  if (user) {
    const res = await page.request.post(`${baseURL}/api/auth/sign-in/email`, {
      data: { email: seed().users[user].email, password: PASSWORD },
      headers: { Origin: baseURL },
    });
    if (!res.ok()) throw new Error(`login 失敗 ${user}: ${res.status()}`);
  }
  return { ctx, page };
}

async function shoot(page: Page, dir: string, name: string, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle').catch(() => undefined);
  // 読み込み中の印（aria-busy）が消えるまで待つ。「出ない」の判定を読み込み前にしないため（メモリ absence-test-wait-for-load）
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(300);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`), fullPage: true, mask: [page.locator('canvas'), page.locator('video')], maskColor: '#e5e7eb' });
}

// 出る・出ないを判定して記録する
async function check(id: string, name: string, visible: boolean, locator: ReturnType<Page['getByText']>) {
  const actual = (await locator.count()) > 0 && (await locator.first().isVisible());
  (results[id] ??= []).push({ name: `${name}: ${visible ? '出る' : '出ない'}`, pass: actual === visible });
  expect.soft(actual, `${id} ${name}`).toBe(visible);
}

// ── H-06 日付の決定表（記録タブ /log/ の出し分け）────────────────────────────
// おかえり＝最後の記録（休みも数える）から3日以上（lib/welcome-back.ts）。
// 「きのうの分を記録する」＝きのうが7マス（今週）に無い日＝月曜だけ（today-view.tsx YesterdayOutsideWeek）
type DateCase = { id: string; user: StateName; now: string; welcome: boolean; yesterdayEntry: boolean; note: string };
const DATE_CASES: DateCase[] = [
  { id: 'D1-wed-usual', user: 'active', now: AUDIT_NOW, welcome: false, yesterdayEntry: false, note: '水曜・最後の記録はきのう' },
  { id: 'D2-thu-2days', user: 'active', now: JST('2026-11-19'), welcome: false, yesterdayEntry: false, note: '2日空き（境界の手前）' },
  { id: 'D3-fri-3days', user: 'active', now: JST('2026-11-20'), welcome: true, yesterdayEntry: false, note: '3日空き（境界ちょうど）' },
  { id: 'D4-wed-back6', user: 'back6', now: AUDIT_NOW, welcome: true, yesterdayEntry: false, note: '6日空き' },
  { id: 'D5-mon', user: 'active', now: JST('2026-11-23'), welcome: true, yesterdayEntry: true, note: '月曜（きのうは先週の日曜）・6日空き' },
  { id: 'D6-first', user: 'first', now: AUDIT_NOW, welcome: false, yesterdayEntry: false, note: '初日（今朝の1件だけ）' },
  { id: 'D7-new', user: 'new', now: AUDIT_NOW, welcome: false, yesterdayEntry: false, note: '記録0（祝わない）' },
];

for (const vp of VIEWPORTS) {
  test(`states 日付 ${vp.id}`, async ({ browser, baseURL }) => {
    for (const c of DATE_CASES) {
      const id = `${vp.id}/${c.id}`;
      const { ctx, page } = await open(browser, baseURL!, vp, c.now, c.user);
      try {
        const dir = join(OUT, 'dates', vp.id, c.id);
        await shoot(page, dir, 'log', '/log/');
        await check(id, '7マス', true, page.getByRole('list', { name: '今週の7日' }));
        await check(id, 'おかえり', c.welcome, page.getByText(HOME_MESSAGES.welcomeBack));
        await check(id, 'きのうの分を記録する', c.yesterdayEntry, page.getByRole('button', { name: LATE_MESSAGES.toYesterday }));
        await shoot(page, dir, 'home', '/home/');
      } finally {
        await ctx.close();
      }
    }
  });
}

// ── H-05 名前つきの状態（初日・満員）───────────────────────────────────────
test('states 状態 初日と満員', async ({ browser, baseURL }) => {
  const vp = VIEWPORTS[0];
  const s = seed();
  for (const user of ['first', 'full'] as const) {
    const { ctx, page } = await open(browser, baseURL!, vp, AUDIT_NOW, user);
    try {
      const dir = join(OUT, 'named', user);
      for (const [name, path] of [['home', '/home/'], ['log', '/log/'], ['friends', '/friends/'], ['me', '/me/'], ['settings-group', '/settings/group/']] as const) {
        await shoot(page, dir, name, path);
        // 02-10 #541: 仲間の一覧で名前が「リ…」と切れない（札が「今日はまだ」「あなた」と2つ並ぶ自分の行で起きた）
        if (name === 'friends' && user === 'full') {
          const names = page.getByRole('list', { name: 'メンバー' }).locator('li p.truncate:first-child');
          const cut = await names.evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
          (results['named/full'] ??= []).push({ name: `仲間の名前が切れない（切れた: ${cut.join('・') || 'なし'}）`, pass: cut.length === 0 });
          expect.soft(cut, 'full friends 切れた名前').toEqual([]);
          expect.soft(await names.count(), 'full friends 名前の数').toBe(5);
        }
      }
    } finally {
      await ctx.close();
    }
  }
  // グループに入っていない人（solo）が満員のグループの招待を開く → 参加の入口を出さずに「満員」と知らせる
  const { ctx, page } = await open(browser, baseURL!, vp, AUDIT_NOW, 'solo');
  try {
    await shoot(page, join(OUT, 'named', 'solo'), 'invite-full', `/invite/?token=${s.fullGroupToken}`);
    await check('invite-full', '満員の知らせ', true, page.getByText('このグループは満員です'));
    await check('invite-full', '参加するボタン', false, page.getByRole('button', { name: '参加する' }));
  } finally {
    await ctx.close();
  }
});

// ── #605 デモ仲間の動画（X 型）: 小窓3つ → 押すと広がる → 戻る。video は写真では灰色に塗られる（shoot の mask）
// 狭い幅（320・360）と横向き（844x390）でも、小窓が崩れないかを撮る（#607）
const DEMO_VIDEO_VIEWPORTS = [...VIEWPORTS, { id: '360x780', width: 360, height: 780 }, { id: '320x568', width: 320, height: 568 }, { id: '844x390', width: 844, height: 390 }] as const;
for (const vp of DEMO_VIDEO_VIEWPORTS) {
  test(`states デモ仲間の動画 ${vp.id}`, async ({ browser, baseURL }) => {
    const { ctx, page } = await open(browser, baseURL!, vp, AUDIT_NOW, 'solo');
    try {
      await page.addInitScript(() => localStorage.setItem('fitlog.demoFriends', '1'));
      const dir = join(OUT, 'demo-video', vp.id);
      await shoot(page, dir, 'closed', '/home/');
      const thumbs = page.getByTestId('demo-video-thumb');
      await check(`demo-video/${vp.id}`, '小窓が3つ', true, thumbs.nth(2));
      expect.soft(await thumbs.count(), '小窓の数').toBe(3);
      await thumbs.first().scrollIntoViewIfNeeded();
      await thumbs.first().click();
      await expect(page.getByTestId('demo-video-open')).toHaveCount(1);
      await page.getByTestId('demo-video-open').scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      // × と札が見えるよう、広げた写真だけ動画を塗らない（動画は先頭の1コマ付近。決まった時刻に止めて撮る）
      await page.screenshot({ path: join(dir, 'open.png'), fullPage: true });
      await page.getByRole('button', { name: '小さくする', exact: true }).click();
      await check(`demo-video/${vp.id}`, '×で小窓に戻る', false, page.getByTestId('demo-video-open'));
      await page.screenshot({ path: join(dir, 'closed-again.png'), fullPage: true, mask: [page.locator('video')], maskColor: '#e5e7eb' });
    } finally {
      await ctx.close();
    }
  });
}

// ── ダークの見た目（今まで写真が無く、本人の実機でしか見られなかった）。設定の「ダーク」と同じ保存値を入れて開く
const DARK_VIEWPORTS = [...VIEWPORTS, { id: '360x780', width: 360, height: 780 }, { id: '320x568', width: 320, height: 568 }, { id: '195x422', width: 195, height: 422 }, { id: '844x390', width: 844, height: 390 }] as const;
for (const vp of DARK_VIEWPORTS) {
  test(`states ダーク ${vp.id}`, async ({ browser, baseURL }) => {
    const { ctx, page } = await open(browser, baseURL!, vp, AUDIT_NOW, 'active');
    try {
      await page.addInitScript((key) => localStorage.setItem(key, 'dark'), THEME_KEY);
      const dir = join(OUT, 'dark', vp.id);
      for (const [name, path] of [['home', '/home/'], ['log', '/log/'], ['friends', '/friends/'], ['me', '/me/'], ['settings', '/settings/']] as const) {
        await shoot(page, dir, name, path);
        // 本当に暗い見た目になったか（<html> に dark が付く）
        const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
        (results[`dark/${vp.id}`] ??= []).push({ name: `${name}: ダークになる`, pass: isDark });
        expect.soft(isDark, `dark ${vp.id} ${name}`).toBe(true);
      }
    } finally {
      await ctx.close();
    }
  });
}

// ── H-05 失敗の注入（API 500・通信の切断）────────────────────────────────
// ログインの確認（/api/auth/）は通す。それ以外の API の読み込みを失敗させ、黙って空の画面にならず知らせが出るかを撮る。
// 記録タブ（/log/）は知らせ（role=alert）を出す作り。ほかの画面は今の作りを記録する（出ない画面は H-11 の材料）
const FAILURES = [
  { id: 'api500', apply: (page: Page) => page.route('**/api/**', (r) => (r.request().url().includes('/api/auth/') ? r.continue() : r.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"INTERNAL","message":"audit"}' }))) },
  { id: 'network', apply: (page: Page) => page.route('**/api/**', (r) => (r.request().url().includes('/api/auth/') ? r.continue() : r.abort('internetdisconnected'))) },
] as const;

test('states 失敗の注入', async ({ browser, baseURL }) => {
  const vp = VIEWPORTS[0];
  for (const f of FAILURES) {
    const { ctx, page } = await open(browser, baseURL!, vp, AUDIT_NOW, 'active');
    try {
      await f.apply(page);
      const dir = join(OUT, 'failures', f.id);
      for (const [name, path] of [['log', '/log/'], ['home', '/home/'], ['friends', '/friends/'], ['me', '/me/']] as const) {
        await shoot(page, dir, name, path);
        const alert = page.getByRole('alert');
        const shown = (await alert.count()) > 0;
        (results[`failures/${f.id}`] ??= []).push({ name: `${name}: 知らせ（role=alert）`, pass: shown });
        // 記録タブだけは作りが決まっている（LOAD_ERROR）ので判定する
        if (name === 'log') expect.soft(shown, `${f.id} log の知らせ`).toBe(true);
      }
    } finally {
      await ctx.close();
    }
  }
});

// テストごとに書き出す（途中で落ちて作業者が入れ替わっても、それまでの結果が消えないように）
test.afterEach(({}, info) => {
  mkdirSync(OUT, { recursive: true });
  // 日本語の題も残す（\w だけにすると「状態」と「失敗」がどちらも states_ になり上書きされた）
  const file = `result-${info.title.replace(/[\/:*?"<>|\s]+/g, '_')}.json`;
  writeFileSync(join(OUT, file), JSON.stringify({ title: info.title, status: info.status, results }, null, 1), 'utf-8');
  for (const k of Object.keys(results)) delete results[k];
});
