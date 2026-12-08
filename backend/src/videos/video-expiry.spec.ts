import { VISIBLE_DAYS, visibleUntilOf } from './video-expiry.js';

// 動画が仲間に見える期限（F-13・docs/database-design.md videos.visible_until）。
// 撮った時刻（記録の recordedAt）の7日後ちょうど。この瞬間以後は仲間に見せない（Issue #681。以前は記録の週の日曜 24:00 JST）
describe('visibleUntilOf（仲間に見える期限）', () => {
  it('見える日数は7日', () => {
    expect(VISIBLE_DAYS).toBe(7);
  });

  it('水曜の昼に撮った動画は、7日後の同じ時刻（週をまたいでも切れない）', () => {
    expect(visibleUntilOf(new Date('2026-10-28T03:00:00Z')).toISOString()).toBe('2026-11-04T03:00:00.000Z');
  });

  it('日曜 23:59:59 JST に撮った動画も、翌週の月曜に消えず、7日後まで見える（週の区切りを持たない）', () => {
    expect(visibleUntilOf(new Date('2026-11-01T14:59:59Z')).toISOString()).toBe('2026-11-08T14:59:59.000Z');
  });

  it('月曜 0:00 JST ちょうどに撮った動画は、次の月曜 0:00 JST まで', () => {
    expect(visibleUntilOf(new Date('2026-10-25T15:00:00Z')).toISOString()).toBe('2026-11-01T15:00:00.000Z');
  });

  it('年またぎ・うるう日をまたいでも、ちょうど7日後（暦ではなく時間で足す）', () => {
    expect(visibleUntilOf(new Date('2026-12-28T10:00:00Z')).toISOString()).toBe('2027-01-04T10:00:00.000Z');
    expect(visibleUntilOf(new Date('2028-02-25T10:00:00Z')).toISOString()).toBe('2028-03-03T10:00:00.000Z'); // 2028-02-29 を含む
  });

  it('渡した日時は書き換えない（新しい Date を返す）', () => {
    const recorded = new Date('2026-12-08T00:00:00Z');
    const until = visibleUntilOf(recorded);
    expect(recorded.toISOString()).toBe('2026-12-08T00:00:00.000Z');
    expect(until).not.toBe(recorded);
  });
});
