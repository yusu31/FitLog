import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { AUDIT_NOW, PASSWORD, seedAll } from './seed';
import { hideDevOverlay } from './hide-dev-overlay';

// 02-10 監査（#599 の続き）: アクセシビリティを「一部の画面」ではなく全画面で確かめる。
// 本人の指示（12/3）「一部しかできていない、はやめて。すべてチェックして」。
// 1 axe（WCAG 2.1 A/AA と best-practice）を全画面×2幅で
// 2 キーボードだけ: Tab を押し続けて、フォーカスの順番・見え方・届かない押せる物・閉じ込め を記録し、番号つきの写真を撮る
// 3 構造: h1 の数・見出しの順・main・ページの題名・lang
// 4 動きを減らす設定: reduce のときに動いているアニメーションの数
// 重いので AUDIT_A11Y=1 のときだけ（a11y-full.yml）。
const OUT = join(__dirname, 'out', 'a11y');
const APP = [
  '/home/', '/log/', '/exercises/', '/run/', '/rest/', '/friends/', '/me/', '/me/posts/', '/me/profile/', '/me/body/',
  '/me/chara/', '/me/stats/', '/notifications/', '/settings/', '/settings/account/', '/settings/group/', '/settings/credits/',
  '/settings/help/',
];
const PUBLIC = ['/login/', '/signup/', '/terms/', '/privacy/', '/invite/?token=invalid', '/no-such-page/'];
const VIEWPORTS = [
  { id: '390x844', width: 390, height: 844 },
  { id: '1280x800', width: 1280, height: 800 },
];
const SELECTOR = 'a[href],button,[role="button"],[role="tab"],[role="switch"],[role="checkbox"],input,select,textarea,summary,[onclick]';
const slug = (s: string) => s.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root';

async function keyboardWalk(page: Page) {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  const stops: { n: number; tag: string; name: string; visible: boolean; ring: boolean; x: number; y: number; w: number; h: number; fixed: boolean }[] = [];
  const seen = new Set<string>();
  let trapped = false;
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const ring =
        (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow !== 'none' && cs.boxShadow !== '');
      const name = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.getAttribute('title') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
      const fixed = !!el.closest('nav') || cs.position === 'fixed';
      const key = `${el.tagName}|${name}|${Math.round(r.left)}|${Math.round(r.top + scrollY)}`;
      return { key, tag: el.tagName.toLowerCase(), name, visible: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden', ring, x: r.left, y: r.top + (fixed ? 0 : scrollY), w: r.width, h: r.height, fixed };
    });
    if (!info) {
      if (stops.length > 0) break; // body に戻った＝一周した
      continue;
    }
    if (seen.has(info.key)) break; // 一周した
    seen.add(info.key);
    stops.push({ n: stops.length + 1, ...info });
    if (i === 119) trapped = true;
  }
  // 押せる物のうち、Tab で一度も止まらなかった物
  const reachable = await page.evaluate(
    ({ sel, names }) =>
      Array.from(document.querySelectorAll<HTMLElement>(sel))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !(el as HTMLButtonElement).disabled;
        })
        .map((el) => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40))
        .filter((n) => !names.includes(n)),
    { sel: SELECTOR, names: stops.map((s) => s.name) },
  );
  return { stops, trapped, notReached: reachable };
}

async function drawFocusMap(page: Page, stops: Awaited<ReturnType<typeof keyboardWalk>>['stops'], path: string) {
  await page.evaluate((list) => {
    for (const s of list) {
      const box = document.createElement('div');
      box.className = '__kb';
      Object.assign(box.style, {
        position: s.fixed ? 'fixed' : 'absolute', left: `${s.x}px`, top: `${s.y}px`, width: `${s.w}px`, height: `${s.h}px`, zIndex: '2147483646',
        outline: `2px solid ${s.ring ? '#2563eb' : '#e11d48'}`, pointerEvents: 'none',
      });
      const tag = document.createElement('div');
      tag.className = '__kb';
      tag.textContent = String(s.n);
      Object.assign(tag.style, {
        position: box.style.position, left: box.style.left, top: box.style.top, zIndex: '2147483647', background: s.ring ? '#2563eb' : '#e11d48',
        color: '#fff', font: 'bold 11px/14px sans-serif', padding: '0 3px', borderRadius: '3px', pointerEvents: 'none',
      });
      document.body.append(box, tag);
    }
  }, stops);
  await page.screenshot({ path, fullPage: true });
  await page.evaluate(() => document.querySelectorAll('.__kb').forEach((e) => e.remove()));
}

for (const vp of VIEWPORTS) {
  for (const [group, list] of [['public', PUBLIC], ['app', APP]] as const) {
    test(`a11y ${group} ${vp.id}`, async ({ browser, baseURL }) => {
      test.skip(!process.env.AUDIT_A11Y, 'AUDIT_A11Y=1 のときだけ（重い）');
      test.setTimeout(40 * 60_000);
      const results: Record<string, unknown>[] = [];
      for (const motion of ['reduce', 'no-preference'] as const) {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: motion });
        const page = await ctx.newPage();
        await page.clock.setFixedTime(AUDIT_NOW);
        await hideDevOverlay(page);
        if (group === 'app') {
          const s = await seedAll(baseURL!);
          const res = await page.request.post('/api/auth/sign-in/email', {
            data: { email: s.users.active.email, password: PASSWORD },
            headers: { Origin: baseURL as string },
          });
          if (!res.ok()) throw new Error(`login 失敗: ${res.status()}`);
        }
        for (const screen of list) {
          await page.goto(screen);
          await page.waitForLoadState('networkidle').catch(() => {});
          await page.waitForTimeout(600);
          const animations = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
          if (motion === 'no-preference') {
            results.push({ screen, vp: vp.id, motion, animations });
            continue;
          }
          const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
          const structure = await page.evaluate(() => ({
            title: document.title,
            lang: document.documentElement.lang,
            h1: Array.from(document.querySelectorAll('h1')).map((h) => (h as HTMLElement).innerText.trim()),
            headings: Array.from(document.querySelectorAll('h1,h2,h3,h4')).map((h) => `${h.tagName}:${(h as HTMLElement).innerText.trim().slice(0, 24)}`),
            main: document.querySelectorAll('main').length,
          }));
          const kb = await keyboardWalk(page);
          const dir = join(OUT, 'focus', vp.id);
          mkdirSync(dir, { recursive: true });
          await drawFocusMap(page, kb.stops, join(dir, `${group}-${slug(screen)}.png`)).catch(() => {});
          results.push({
            screen, vp: vp.id, motion, animations, structure,
            axe: axe.violations.map((v) => ({ id: v.id, impact: v.impact, tags: v.tags.filter((t) => t.startsWith('wcag') || t === 'best-practice'), help: v.help, nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 6), count: v.nodes.length })),
            keyboard: { stops: kb.stops.length, noRing: kb.stops.filter((s) => !s.ring).map((s) => `${s.n}:${s.name}`), hidden: kb.stops.filter((s) => !s.visible).map((s) => `${s.n}:${s.name}`), trapped: kb.trapped, notReached: kb.notReached, order: kb.stops.map((s) => `${s.n}:${s.name}`) },
          });
        }
        await ctx.close();
      }
      mkdirSync(OUT, { recursive: true });
      writeFileSync(join(OUT, `${group}-${vp.id}.json`), JSON.stringify(results, null, 1), 'utf-8');
    });
  }
}
