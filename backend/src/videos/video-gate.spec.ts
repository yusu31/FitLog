import { visibleUntilOf } from './video-expiry.js';
import { hasShotRecently } from './video-gate.js';

// 仲間の動画を見る条件（案B・Issue #220 → Issue #681 で変更）: 直近7日に自分の動画が1本以上ある。
// 自分の動画の「見える期限（visible_until）」は撮った時刻＋7日なので、期限がまだ来ていない動画があれば、直近7日に撮ったことになる
describe('hasShotRecently（直近7日に、自分の動画が1本以上あるか）', () => {
  const NOW = new Date('2026-11-04T03:00:00Z');
  const DAY = 24 * 60 * 60 * 1000;

  it('動画が1本も無ければ false（同値分割: 空）', () => {
    expect(hasShotRecently(NOW, [])).toBe(false);
  });

  it('期限がこれから来る動画が1本あれば true', () => {
    expect(hasShotRecently(NOW, [new Date(NOW.getTime() + 3 * DAY)])).toBe(true);
  });

  it('期限が過ぎた動画だけなら false（7日たったらまた撮る）', () => {
    expect(hasShotRecently(NOW, [new Date(NOW.getTime() - DAY)])).toBe(false);
  });

  it('期限が過ぎた動画と、これから来る動画が混ざっていれば true', () => {
    expect(hasShotRecently(NOW, [new Date(NOW.getTime() - DAY), new Date(NOW.getTime() + DAY)])).toBe(true);
  });

  it('期限ちょうど（境界値）は数えない（仲間の動画の期限と同じ「以後は見せない」）', () => {
    expect(hasShotRecently(NOW, [new Date(NOW.getTime())])).toBe(false);
    expect(hasShotRecently(NOW, [new Date(NOW.getTime() + 1)])).toBe(true);
  });

  it('日曜に撮った人は、月曜になっても条件を満たしたまま（週の区切りで切り替わらない）', () => {
    const sundayShot = new Date('2026-11-01T14:00:00Z'); // 日曜 23:00 JST に撮った
    const until = new Date(sundayShot.getTime() + 7 * DAY);
    expect(hasShotRecently(new Date('2026-11-01T16:00:00Z'), [until])).toBe(true); // 月曜 1:00 JST
  });

  it('期限が並んでいる順に関わらず、1本でも未来なら true（順序に依存しない）', () => {
    const past = new Date(NOW.getTime() - 2 * DAY);
    const future = new Date(NOW.getTime() + DAY);
    expect(hasShotRecently(NOW, [future, past, past])).toBe(true);
    expect(hasShotRecently(NOW, [past, past, future])).toBe(true);
    expect(hasShotRecently(NOW, [past, past, past])).toBe(false);
  });

  it('撮ってからちょうど7日の瞬間までは「直近7日に撮った」。1ミリ秒前は条件を満たし、ちょうどは満たさない（期限と条件の境界がずれない）', () => {
    const shot = new Date('2026-12-01T03:00:00Z');
    const until = visibleUntilOf(shot);
    expect(hasShotRecently(new Date(until.getTime() - 1), [until])).toBe(true);
    expect(hasShotRecently(new Date(until.getTime()), [until])).toBe(false);
  });
});
