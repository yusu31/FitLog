import type { Page } from '@playwright/test';

// 全ボタン検査・アクセシビリティ全画面検査で使う「画面の一覧」（#599）。
// URL だけで開けない画面（記録の詳細・仲間1人・記録中・できたの直後・扇を開いたところ）は「@名前」にして、
// openScreen が毎回ほかの画面から操作してたどり着く（ui.audit.ts の prepare と同じ道筋）。
export const APP_SCREENS = [
  '/home/', '/log/', '/exercises/', '/run/', '/rest/', '/friends/', '/me/', '/me/posts/', '/me/profile/', '/me/body/',
  '/me/chara/', '/me/stats/', '/notifications/', '/settings/', '/settings/account/', '/settings/group/', '/settings/credits/',
  '/settings/help/', '@record-detail', '@member', '@record', '@record-result-sheet', '@fan-open',
];
export const PUBLIC_SCREENS = ['/login/', '/signup/', '/terms/', '/privacy/', '/invite/?token=invalid', '/no-such-page/'];

const settle = (page: Page) => page.waitForLoadState('networkidle').catch(() => {});

async function startRecord(page: Page) {
  await page.goto('/log/');
  await settle(page);
  await page.getByRole('button', { name: /を始める$|^続ける$/ }).first().click();
  await page.waitForURL(/\/record/);
  await settle(page);
}

export async function openScreen(page: Page, screen: string) {
  if (!screen.startsWith('@')) {
    await page.goto(screen);
    await settle(page);
    return;
  }
  switch (screen) {
    case '@record-detail':
      await page.goto('/home/');
      await settle(page);
      await page.getByRole('link', { name: 'くわしく見る' }).first().click();
      await page.waitForURL(/\/record-detail/);
      break;
    case '@member':
      await page.goto('/friends/');
      await settle(page);
      await page.getByRole('link', { name: /さんのプロフィール$/ }).first().click();
      await page.waitForURL(/\/member/);
      break;
    case '@record':
      await startRecord(page);
      break;
    case '@record-result-sheet':
      await startRecord(page);
      await page.getByRole('button', { name: 'できた' }).click();
      await page.waitForTimeout(600);
      break;
    case '@fan-open':
      await page.goto('/home/');
      await settle(page);
      await page.getByRole('button', { name: 'START 記録を始める' }).first().click();
      await page.waitForTimeout(400);
      break;
  }
  await settle(page);
}
