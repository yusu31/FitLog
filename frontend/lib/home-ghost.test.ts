import { pickHomeGhost } from './home-ghost';

const sets = (n: number) => Array.from({ length: n }, () => ({}));

describe('pickHomeGhost（ホームの前回の自分・02-9 ⑱）', () => {
  it('今日より前の一番新しい筋トレを「筋トレ N種目 Mセット」にする', () => {
    const items = [
      { kind: 'workout', localDate: '2026-11-29', exercises: [{ sets: sets(3) }] },
      { kind: 'workout', localDate: '2026-11-27', exercises: [{ sets: sets(3) }, { sets: sets(2) }, { sets: [] }] },
    ];
    expect(pickHomeGhost(items, '2026-11-29')).toEqual({ date: '11/27', text: '筋トレ 2種目 5セット' });
  });
  it('ランは距離を出す', () => {
    expect(pickHomeGhost([{ kind: 'run', localDate: '2026-11-28', run: { distanceM: 5200 } }], '2026-11-29')).toEqual({ date: '11/28', text: 'ラン 5.2km' });
  });
  it('休み・投稿は前回に数えない。今日だけ・空なら null（ゴーストを出さない）', () => {
    expect(pickHomeGhost([{ kind: 'rest', localDate: '2026-11-28' }, { kind: 'post', localDate: '2026-11-28' }], '2026-11-29')).toBeNull();
    expect(pickHomeGhost([{ kind: 'workout', localDate: '2026-11-29' }], '2026-11-29')).toBeNull();
    expect(pickHomeGhost([], '2026-11-29')).toBeNull();
  });
});
