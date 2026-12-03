import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { AUDIT_NOW, PASSWORD, seedAll, type SeedResult } from './seed';
import { hideDevOverlay } from './hide-dev-overlay';

// 02-10 監査: 全画面の「押せる物」を1つずつ押し、反応したか（画面が変わった・URL が変わった・ダイアログが開いた）を記録する。
// 本人の指摘「ボタンが反応しない」を、どのボタンかを機械で見つけるための検査。
// 重いので、AUDIT_BUTTONS=1 のときだけ動く（buttons.yml）。PR ごとの監査（audit.yml）には混ぜない。
// buttons.yml はこのファイルだけを動かすので、シード（.seed.json）が無ければ自分で作る。
const OUT = join(__dirname, 'out', 'buttons');
const SEED = join(__dirname, '.seed.json');
const seed = (): SeedResult => JSON.parse(readFileSync(SEED, 'utf-8'));

test.beforeAll(async ({ baseURL }) => {
  if (!process.env.AUDIT_BUTTONS || existsSync(SEED)) return;
  writeFileSync(SEED, JSON.stringify(await seedAll(baseURL!), null, 2), 'utf-8');
});

// 押すと後の検査が続けられなくなる物（セッションが切れる・アカウントが消える）は押さない
// 名前の先頭で判定する（「アカウントの設定 パスワード・からだ・退会」まで押さずに飛ばしていた・#599）
const SKIP = /^(ログアウト|退会の手続きへ|退会する|アカウントを削除|ファイルを選ぶ|写真を選ぶ)/;

const SCREENS = [
  '/home/', '/log/', '/exercises/', '/run/', '/rest/', '/friends/', '/me/', '/me/posts/', '/me/profile/', '/me/body/',
  '/me/chara/', '/me/stats/', '/notifications/', '/settings/', '/settings/account/', '/settings/group/', '/settings/credits/',
  '/settings/help/',
];
const PUBLIC = ['/login/', '/signup/', '/terms/', '/privacy/', '/invite/?token=invalid', '/no-such-page/'];
const VIEWPORTS = [
  { id: '390x844', width: 390, height: 844 },
  { id: '1280x800', width: 1280, height: 800 },
];

type Row = { screen: string; vp: string; i: number; role: string; label: string; result: string; detail: string; shot?: string };

const slug = (screen: string) => screen.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root';

// 全動作の目視用（#599）: 画面ごとに、押せる物へ番号を振った「地図」を1枚撮る。番号＝json の i
async function numberedMap(page: Page, path: string) {
  await page.evaluate((sel) => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(sel)).filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    });
    els.forEach((el, n) => {
      const r = el.getBoundingClientRect();
      const tag = document.createElement('div');
      tag.className = '__audit_num';
      tag.textContent = String(n);
      const fixed = getComputedStyle(el).position === 'fixed' || !!el.closest('[class*="fixed"],[class*="sticky"]');
      Object.assign(tag.style, {
        position: fixed ? 'fixed' : 'absolute', zIndex: '2147483647', left: `${r.left + (fixed ? 0 : scrollX)}px`, top: `${r.top + (fixed ? 0 : scrollY)}px`,
        background: '#e11d48', color: '#fff', font: 'bold 12px/16px sans-serif', padding: '0 4px', borderRadius: '4px', pointerEvents: 'none',
        outline: '2px solid #fff',
      });
      const box = document.createElement('div');
      box.className = '__audit_num';
      Object.assign(box.style, { position: tag.style.position, zIndex: '2147483646', left: tag.style.left, top: tag.style.top, width: `${r.width}px`, height: `${r.height}px`, outline: '2px solid #e11d48', pointerEvents: 'none' });
      document.body.append(box, tag);
    });
  }, SELECTOR);
  await page.screenshot({ path, fullPage: true });
  await page.evaluate(() => document.querySelectorAll('.__audit_num').forEach((e) => e.remove()));
}


const SELECTOR = 'a[href],button,[role="button"],[role="tab"],[role="switch"],[role="checkbox"],input[type="checkbox"],input[type="radio"],summary,select';

async function listTargets(page: Page) {
  return page.evaluate((sel) => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(sel));
    return els
      .map((el, idx) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const visible = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
        const label = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.getAttribute('href') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
        const disabled = (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';
        return { idx, visible, label, disabled, role: el.getAttribute('role') || el.tagName.toLowerCase() };
      })
      .filter((t) => t.visible);
  }, SELECTOR);
}

// 押す前後の DOM の変化を数える（押した物そのものの focus は数えない）
async function arm(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __mut: number; __obs?: MutationObserver };
    w.__mut = 0;
    w.__obs?.disconnect();
    w.__obs = new MutationObserver((list) => {
      for (const m of list) if (!(m.type === 'attributes' && m.attributeName === 'data-focus-visible')) w.__mut += 1;
    });
    w.__obs.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
}
const mutations = (page: Page) => page.evaluate(() => (window as unknown as { __mut: number }).__mut);

for (const vp of VIEWPORTS) {
  for (const [group, list] of [['public', PUBLIC], ['app', SCREENS]] as const) {
    test(`buttons ${group} ${vp.id}`, async ({ browser, baseURL }) => {
      test.skip(!process.env.AUDIT_BUTTONS, 'AUDIT_BUTTONS=1 のときだけ（重い）');
      test.setTimeout(40 * 60_000);
      // 画面の幅ごとに新しい見本データを作る（前の幅で押した結果＝おやすみ・lb・通知オフが残らないように・#599）
      const s = group === 'app' ? await seedAll(baseURL!) : seed();
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(AUDIT_NOW);
      await hideDevOverlay(page);
      page.on('dialog', (d) => d.dismiss().catch(() => {}));
      if (group === 'app') {
        const res = await page.request.post('/api/auth/sign-in/email', {
          data: { email: s.users.active.email, password: PASSWORD },
          headers: { Origin: baseURL as string },
        });
        if (!res.ok()) throw new Error(`login 失敗: ${res.status()}`);
      }
      const rows: Row[] = [];
      for (const screen of list) {
        await page.goto(screen);
        await page.waitForLoadState('networkidle').catch(() => {});
        const targets = await listTargets(page);
        mkdirSync(join(OUT, 'maps', vp.id), { recursive: true });
        await numberedMap(page, join(OUT, 'maps', vp.id, `${group}-${slug(screen)}.png`)).catch(() => {});
        for (let n = 0; n < targets.length; n++) {
          const t = targets[n];
          const row: Row = { screen, vp: vp.id, i: n, role: t.role, label: t.label, result: '', detail: '' };
          rows.push(row);
          if (t.disabled) { row.result = 'disabled'; continue; }
          if (SKIP.test(t.label)) { row.result = 'skipped'; continue; }
          try {
            if (n > 0) {
              await page.goto(screen);
              await page.waitForLoadState('networkidle').catch(() => {});
            }
            const now = await listTargets(page);
            // 同じ名前の物（くわしく見る・コメント）は、何番目の物かで押し分ける（いつも最初の1つを押していた・#599）
            const nth = targets.slice(0, n).filter((x) => x.label === t.label && x.role === t.role).length;
            const same = now.filter((x) => x.label === t.label && x.role === t.role)[nth] ?? now[n];
            if (!same) { row.result = 'gone'; continue; }
            const before = page.url();
            await arm(page);
            const popup = ctx.waitForEvent('page', { timeout: 1200 }).catch(() => null);
            await page.locator(SELECTOR).nth(same.idx).click({ timeout: 3000 });
            await page.waitForTimeout(800);
            const p = await popup;
            // 「スマホ表示／PC 表示」の切り替えは、撮った後に元へ戻す（その後の PC の写真が細い列になっていた・#599）
            const restoreView = /表示に切り替える/.test(t.label);
            // 押した後の画面（全動作の目視用・#599）。新しいタブは開いた先を撮る
            const shotDir = join(OUT, 'shots', vp.id);
            mkdirSync(shotDir, { recursive: true });
            row.shot = `shots/${vp.id}/${group}-${slug(screen)}-${n}.jpg`;
            if (p) await p.waitForLoadState().catch(() => {});
            await (p ?? page).screenshot({ path: join(OUT, row.shot), type: 'jpeg', quality: 60 }).catch(() => { row.shot = undefined; });
            const after = page.url();
            const mut = after === before ? await mutations(page).catch(() => -1) : -1;
            if (restoreView) {
              await page.screenshot({ path: join(OUT, 'shots', vp.id, `${group}-${slug(screen)}-${n}-view.jpg`), type: 'jpeg', quality: 60 }).catch(() => {});
              await page.getByRole('button', { name: /表示に切り替える/ }).first().click({ timeout: 3000 }).catch(() => {});
            }
            const dialog = await page.locator('[role="dialog"],[role="alertdialog"],dialog[open]').count();
            if (p) { row.result = 'new-tab'; row.detail = p.url(); await p.close(); }
            else if (after !== before) { row.result = 'navigated'; row.detail = new URL(after).pathname + new URL(after).search; }
            else if (dialog > 0) { row.result = 'dialog'; }
            else if (mut > 0) { row.result = 'changed'; row.detail = `${mut} mutations`; }
            else {
              row.result = 'NO-REACTION';
            }
          } catch (e) {
            row.result = 'error';
            row.detail = String(e).split('\n')[0].slice(0, 160);
            // 押せなかったときも、そのときの画面を残す（何が上に重なっていたか見るため・#599）
            mkdirSync(join(OUT, 'shots', vp.id), { recursive: true });
            row.shot = `shots/${vp.id}/${group}-${slug(screen)}-${n}.jpg`;
            await page.screenshot({ path: join(OUT, row.shot), type: 'jpeg', quality: 60 }).catch(() => { row.shot = undefined; });
          }
        }
      }
      mkdirSync(OUT, { recursive: true });
      writeFileSync(join(OUT, `${group}-${vp.id}.json`), JSON.stringify(rows, null, 1), 'utf-8');
      await ctx.close();
    });
  }
}
