import { describe, expect, it } from 'vitest';
import { ALL_BACK_KEYS, BACK_TARGETS, backTarget, withBack } from './back-target';

describe('backTarget（来た所へ戻る。許可した値だけ）', () => {
  const fallback = { href: '/settings', label: '設定へ戻る', tab: '/me' } as const;

  it('許可した値なら、その画面へ戻る', () => {
    expect(backTarget('friends', ['friends'], fallback)).toEqual({ href: '/friends', label: '仲間へ戻る', tab: '/friends' });
    expect(backTarget('notifications', ['notifications'], fallback)).toEqual({ href: '/notifications', label: '通知へ戻る', tab: '/home' });
    expect(backTarget('home', ALL_BACK_KEYS, fallback)).toEqual({ href: '/home', label: 'ホームへ戻る', tab: '/home' });
  });

  it('値が無い・許可していない・知らない値なら、既定の戻り先', () => {
    expect(backTarget(null, ['friends'], fallback)).toBe(fallback);
    expect(backTarget('settings', ['friends'], fallback)).toBe(fallback);
    expect(backTarget('https://evil.example', ['friends'], fallback)).toBe(fallback);
  });
});

describe('BACK_TARGETS（R-NAV-3: 戻り先ごとに選択中のタブ）', () => {
  it('どの戻り先も、アプリの中のパスと4つのタブのどれかを持つ', () => {
    for (const key of ALL_BACK_KEYS) {
      const t = BACK_TARGETS[key];
      expect(t.href.startsWith('/')).toBe(true);
      expect(t.href.startsWith('//')).toBe(false);
      expect(['/home', '/log', '/friends', '/me']).toContain(t.tab);
    }
  });
});

describe('withBack', () => {
  it('? があれば & でつなぐ', () => {
    expect(withBack('/settings/group', 'friends')).toBe('/settings/group?back=friends');
    expect(withBack('/record-detail?id=r1', 'notifications')).toBe('/record-detail?id=r1&back=notifications');
  });
});
