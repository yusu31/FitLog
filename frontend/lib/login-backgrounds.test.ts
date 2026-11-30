import { LOGIN_BACKGROUNDS, frameHold, pickBackground, playOrder, sceneFrames, sceneHoldMs } from '@/lib/login-backgrounds';

// ログインの背景の選び方（Issue #473）。絵は差し替え式
describe('pickBackground', () => {
  it('絵が無いときは null（今までの帯のまま）', () => {
    expect(pickBackground(0, null, null)).toBeNull();
  });

  it('?bg=番号 があればそれに固定。範囲外・数字でない値は無視してランダム', () => {
    expect(pickBackground(5, 1, '3')).toBe(3);
    expect(pickBackground(5, null, '9', () => 0)).toBe(0);
    expect(pickBackground(5, null, 'abc', () => 0)).toBe(0);
  });

  it('前回と同じ番号は続けて選ばない', () => {
    for (let r = 0; r < 1; r += 0.05) expect(pickBackground(5, 2, null, () => r)).not.toBe(2);
  });

  it('1枚だけなら前回が同じでもその1枚', () => {
    expect(pickBackground(1, 0, null)).toBe(0);
  });
});

// 5場面の登録（Issue #494）と、コマごとの長さ・往復再生
describe('playOrder・frameHold・sceneHoldMs', () => {
  it('往復なら 0,1,2,3,4,3,2,1。往復でないときは順番どおり。2コマ以下は往復にしない', () => {
    expect(playOrder(5, true)).toEqual([0, 1, 2, 3, 4, 3, 2, 1]);
    expect(playOrder(4, true)).toEqual([0, 1, 2, 3, 2, 1]);
    expect(playOrder(3)).toEqual([0, 1, 2]);
    expect(playOrder(2, true)).toEqual([0, 1]);
    expect(playOrder(0, true)).toEqual([]);
  });

  it('コマの長さは holds → ms → 既定の順に使う', () => {
    const bg = { src: 'a', frames: ['a', 'b'], holds: [100, 900], ms: 300 };
    expect(frameHold(bg, 0)).toBe(100);
    expect(frameHold(bg, 1)).toBe(900);
    expect(frameHold({ src: 'a', ms: 300 }, 0)).toBe(300);
    expect(frameHold({ src: 'a' }, 0)).toBe(400);
  });

  it('場面の長さ＝1周（往復を含む）の合計 × くり返し', () => {
    const bg = { src: 'a', frames: ['a', 'b', 'c'], holds: [100, 200, 900], pingPong: true, loops: 2 };
    // 1周: 0,1,2,1 → 100+200+900+200 = 1400、2周で 2800
    expect(sceneHoldMs(bg)).toBe(2800);
  });
});

describe('登録した5場面', () => {
  it('5場面あり、どの場面もコマ・長さ・往復の指定が揃っている', () => {
    expect(LOGIN_BACKGROUNDS).toHaveLength(5);
    for (const bg of LOGIN_BACKGROUNDS) {
      const frames = sceneFrames(bg);
      expect(frames.length).toBeGreaterThanOrEqual(4);
      expect(bg.holds).toHaveLength(frames.length);
      expect(bg.pingPong).toBe(true);
      expect(frames.every((f) => /^\/login-bg\/[a-z]+-\d\.webp$/.test(f))).toBe(true);
      expect(frames[0]).toBe(bg.src);
    }
  });
});
