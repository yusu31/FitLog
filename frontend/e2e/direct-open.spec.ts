import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

// 02-10 H-03: URL を直接開く・リロードする・知らない URL・存在しない ID を開く、を通す。
// リンクをたどるだけの検査では入れなかった入口（ブックマーク・通知・古い URL・共有されたリンク）の抜けを見つける。
// app/ の page.tsx に画面を足したら、下の SCREENS にも足す（足し忘れは routes-in-sync と同じ型で検査する）。

async function signUp(page: Page): Promise<void> {
  await page.goto('/signup/');
  await page.getByLabel('表示名').fill('E2E太郎');
  await page.getByLabel('メールアドレス').fill(`e2e-direct-${randomUUID().slice(0, 8)}@example.com`);
  await page.getByLabel(/^パスワード/).fill('e2e-password-1234');
  await page.getByRole('checkbox', { name: /同意/ }).check();
  await page.getByRole('button', { name: '登録する' }).click();
  await expect(page).toHaveURL(/\/home\/?$/);
}

// ログイン後に直接開ける画面（h1 は読み上げだけの物も含む）。?id= が要る画面は、不在 ID のテストで別に見る
const SCREENS: { path: string; h1: RegExp }[] = [
  { path: '/home/', h1: /ホーム/ },
  { path: '/log/', h1: /記録/ },
  { path: '/friends/', h1: /仲間/ },
  { path: '/me/', h1: /自分/ },
  { path: '/me/posts/', h1: /自分/ },
  { path: '/me/profile/', h1: /自分/ },
  { path: '/me/body/', h1: /からだ/ },
  { path: '/me/chara/', h1: /キャラ/ },
  { path: '/notifications/', h1: /おしらせ/ },
  { path: '/exercises/', h1: /種目/ },
  { path: '/settings/', h1: /設定/ },
  { path: '/settings/account/', h1: /アカウント/ },
  { path: '/settings/group/', h1: /グループ/ },
  { path: '/settings/help/', h1: /ヘルプ/ },
  { path: '/settings/credits/', h1: /クレジット|素材/ },
];

const NOT_FOUND = /ページが見つかりません/;
const ERROR = /うまく表示できませんでした/;

test('ログイン後、どの画面も URL を直接開いても、リロードしても、同じ画面が出る（404・エラーにならない）', async ({ page }) => {
  await signUp(page);
  const failures: string[] = [];
  for (const s of SCREENS) {
    for (const how of ['直接開く', 'リロード'] as const) {
      if (how === 'リロード') await page.reload();
      else await page.goto(s.path);
      await page.waitForLoadState('load');
      const h1 = page.locator('h1').first();
      await h1.waitFor({ state: 'attached', timeout: 15_000 }).catch(() => undefined);
      const text = (await h1.textContent().catch(() => null)) ?? '';
      if (NOT_FOUND.test(text) || ERROR.test(text) || !s.h1.test(text)) failures.push(`${s.path}（${how}）: h1=「${text}」`);
      if (!page.url().includes(s.path.replace(/\/$/, ''))) failures.push(`${s.path}（${how}）: 別の URL に移った ${page.url()}`);
    }
  }
  expect(failures).toEqual([]);
});

test('知らない URL を開くと「ページが見つかりません」と、ホームへ戻るボタンが出る', async ({ page }) => {
  await signUp(page);
  await page.goto('/this-page-does-not-exist/');
  await expect(page.getByRole('heading', { level: 1, name: NOT_FOUND })).toBeVisible();
  await page.getByRole('link', { name: 'ホームへ' }).click();
  await expect(page).toHaveURL(/\/home\/?$/);
});

test('存在しない記録・仲間・招待リンクを開いても、画面が壊れず、責めない文言で行き先が出る', async ({ page }) => {
  await signUp(page);
  const ghost = randomUUID();

  await page.goto(`/record-detail/?id=${ghost}`);
  await expect(page.getByRole('heading', { level: 1, name: '記録が見つかりませんでした' })).toBeVisible();

  await page.goto(`/member/?id=${ghost}`);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: ERROR })).toHaveCount(0);

  await page.goto(`/invite/?token=${ghost}`);
  await expect(page.getByText('このリンクは使えません')).toBeVisible();
});

test('ログインしていないまま画面を直接開くと、ログインへ送られる', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  for (const path of ['/home/', '/me/', '/friends/', '/settings/']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\/?/);
  }
  await context.close();
});
