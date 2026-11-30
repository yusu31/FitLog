import { randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';

// H-04（02-10）: 招待 → 参加 → お互いに見える → 取り消すと使えない、を本物の2アカウント（別のブラウザの文脈）で通す。
// API だけの検査（backend/test/invitations.e2e-spec.ts）では、画面の「招待リンクを作る」「参加する」と、参加の後の移動が確かめられないため
const PASSWORD = 'e2e-password-1234';
const newEmail = (tag: string) => `e2e-${tag}-${randomUUID().slice(0, 8)}@example.com`;

async function newUser(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/signup/');
  await page.getByLabel('表示名').fill(name);
  await page.getByLabel('メールアドレス').fill(newEmail('invite'));
  await page.getByLabel(/^パスワード/).fill(PASSWORD);
  await page.getByRole('checkbox', { name: /同意/ }).check();
  await page.getByRole('button', { name: '登録する' }).click();
  await expect(page).toHaveURL(/\/home\/?$/);
  return page;
}

test('T-PEER-E2E-01 招待リンクで仲間が加わり、お互いの仲間タブに出る。取り消したリンクは3人目に使えない', async ({ browser }) => {
  const host = await newUser(browser, '招く人');

  // 1. グループを作る（仲間タブの案内から）
  await host.goto('/friends/');
  await host.getByRole('button', { name: 'グループを作る' }).click();
  await host.getByLabel(/ミッション名|グループ名/).fill('朝トレ部');
  await host.getByRole('button', { name: '作る', exact: true }).click();

  // 2. 招待リンクを作る。リンクは画面の入力欄に出る（共有・コピーは端末の機能なので、ここでは値を読む）
  await host.getByRole('button', { name: '招待リンクを作る' }).first().click();
  const urlBox = host.getByLabel('招待リンク');
  await expect(urlBox).toHaveValue(/\/invite\?token=/);
  const inviteUrl = await urlBox.inputValue();

  // 3. 別の人が登録してリンクを開き、「参加する」→ 仲間タブへ移る
  const guest = await newUser(browser, '招かれる人');
  await guest.goto(inviteUrl);
  await guest.getByRole('button', { name: '参加する' }).click();
  await expect(guest).toHaveURL(/\/friends\/?$/);
  await expect(guest.getByRole('link', { name: '招く人さんのプロフィール' }).first()).toBeVisible();

  // 4. 招いた人の仲間タブにも、加わった人が出る
  await host.goto('/friends/');
  await expect(host.getByRole('link', { name: '招かれる人さんのプロフィール' }).first()).toBeVisible();

  // 5. リンクを取り消すと、3人目が開いても参加できない
  await host.getByRole('button', { name: '招待リンクを作る' }).first().click();
  const urlBox2 = host.getByLabel('招待リンク');
  await expect(urlBox2).toHaveValue(/\/invite\?token=/);
  const revokedUrl = await urlBox2.inputValue();
  const revoked = host.waitForResponse((r) => r.request().method() === 'DELETE' && r.ok());
  await host.getByRole('button', { name: '取り消す' }).click();
  await revoked;

  const third = await newUser(browser, '三人目');
  await third.goto(revokedUrl);
  await expect(third.getByText('このリンクは使えません')).toBeVisible();
  await expect(third.getByRole('button', { name: '参加する' })).toHaveCount(0);

  await Promise.all([host.context().close(), guest.context().close(), third.context().close()]);
});
