import { pickHomeBeat, pickHomeGhost } from './home-ghost';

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

const w = (date: string, weightKg: number, reps: number) => ({ kind: 'workout', localDate: date, exercises: [{ sets: [{ weightKg, reps }] }] });

describe('pickHomeBeat（前回超え・02-10 C-23）', () => {
  it('今日の筋トレが前回より重量×回数で上回ったときだけ返す', () => {
    expect(pickHomeBeat([w('2026-12-02', 60, 10), w('2026-11-30', 60, 8)], '2026-12-02')).toEqual({
      prev: { date: '11/30', text: '筋トレ 1種目 1セット' },
      nowText: '筋トレ 1種目 1セット',
    });
  });
  it('同じ・下回り・前回なし・今日なし・種類違いは null', () => {
    expect(pickHomeBeat([w('2026-12-02', 60, 8), w('2026-11-30', 60, 8)], '2026-12-02')).toBeNull();
    expect(pickHomeBeat([w('2026-12-02', 60, 6), w('2026-11-30', 60, 8)], '2026-12-02')).toBeNull();
    expect(pickHomeBeat([w('2026-12-02', 60, 6)], '2026-12-02')).toBeNull();
    expect(pickHomeBeat([w('2026-11-30', 60, 8)], '2026-12-02')).toBeNull();
    expect(pickHomeBeat([{ kind: 'run', localDate: '2026-12-02', run: { distanceM: 9000 } }, w('2026-11-30', 60, 8)], '2026-12-02')).toBeNull();
  });
  it('自重（重量0）だけのときは回数で比べる。ランは距離で比べる', () => {
    expect(pickHomeBeat([w('2026-12-02', 0, 12), w('2026-11-30', 0, 10)], '2026-12-02')).not.toBeNull();
    expect(pickHomeBeat([{ kind: 'run', localDate: '2026-12-02', run: { distanceM: 5200 } }, { kind: 'run', localDate: '2026-11-30', run: { distanceM: 5000 } }], '2026-12-02')).toEqual({
      prev: { date: '11/30', text: 'ラン 5.0km' },
      nowText: 'ラン 5.2km',
    });
  });
});
