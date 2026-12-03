import { describe, expect, it } from 'vitest';
import { isDemoBlocked } from './demo-guard.js';

const DEMO = 'demo@example.com';

describe('デモ専用アカウントの保護', () => {
  it('デモ口座の退会・パスワード変更・メール変更・パスワード設定は断る', () => {
    for (const path of ['/delete-user', '/change-password', '/change-email', '/set-password']) {
      expect(isDemoBlocked(path, DEMO, DEMO)).toBe(true);
    }
  });

  it('メールの大文字小文字・前後の空白は区別しない', () => {
    expect(isDemoBlocked('/delete-user', ' Demo@Example.com ', DEMO)).toBe(true);
  });

  it('デモ口座でも、ほかの操作（名前の変更・サインアウトなど）は断らない', () => {
    expect(isDemoBlocked('/update-user', DEMO, DEMO)).toBe(false);
    expect(isDemoBlocked('/sign-out', DEMO, DEMO)).toBe(false);
  });

  it('ほかの人の口座は断らない', () => {
    expect(isDemoBlocked('/delete-user', 'other@example.com', DEMO)).toBe(false);
  });

  it('デモ口座の設定が無い（未設定・空）なら、だれも断らない', () => {
    expect(isDemoBlocked('/delete-user', DEMO, undefined)).toBe(false);
    expect(isDemoBlocked('/delete-user', DEMO, '')).toBe(false);
  });

  it('メールが分からない（ログインしていない）ときは断らない（別の検査が扱う）', () => {
    expect(isDemoBlocked('/delete-user', undefined, DEMO)).toBe(false);
  });
});
