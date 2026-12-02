import { formatDistance } from '@/lib/format';

// ホームの「前回の数字」と「前回超え」（02-9 ⑱・02-10 C-23）。
// 前回＝今日より前の直近の筋トレ・ラン。休み・投稿は数えない。見つからなければ null（何も出さない＝責めない）。
// 前回の絵（ゴースト）はもう出さない。数字を小さく添えるだけ。今日が前回を上回ったときだけ「前回超え」を返す（下回りは返さない）
type GhostSource = {
  kind: string;
  localDate: string;
  run?: { distanceM: number };
  exercises?: { sets: { weightKg?: number; reps?: number }[] }[];
};

export type HomeGhost = { date: string; text: string };
export type HomeBeat = { prev: HomeGhost; nowText: string };

const isTrainable = (r: GhostSource): boolean => r.kind === 'workout' || r.kind === 'run';

const describe = (r: GhostSource): string => {
  if (r.kind === 'run') return r.run ? `ラン ${formatDistance(r.run.distanceM)}` : 'ラン';
  const exercises = (r.exercises ?? []).filter((e) => e.sets.length > 0);
  const sets = exercises.reduce((n, e) => n + e.sets.length, 0);
  return exercises.length > 0 ? `筋トレ ${exercises.length}種目 ${sets}セット` : '筋トレ';
};

// 比べる数字。ランは距離。筋トレは重量×回数の合計（重量が全部 0＝自重だけのときは回数の合計）
const score = (r: GhostSource): number => {
  if (r.kind === 'run') return r.run?.distanceM ?? 0;
  const sets = (r.exercises ?? []).flatMap((e) => e.sets);
  const volume = sets.reduce((n, s) => n + (s.weightKg ?? 0) * (s.reps ?? 0), 0);
  return volume > 0 ? volume : sets.reduce((n, s) => n + (s.reps ?? 0), 0);
};

export function pickHomeGhost(items: readonly GhostSource[], today: string): HomeGhost | null {
  const prev = items.find((r) => r.localDate < today && isTrainable(r));
  if (!prev) return null;
  const [, m, d] = prev.localDate.split('-');
  return { date: `${Number(m)}/${Number(d)}`, text: describe(prev) };
}

// 今日の記録が、前回（同じ種類の直近）を上回ったときだけ返す。種類が違う（前回が筋トレで今日はラン）・同じ・下回りは null
export function pickHomeBeat(items: readonly GhostSource[], today: string): HomeBeat | null {
  const now = items.find((r) => r.localDate === today && isTrainable(r));
  if (!now) return null;
  const prev = items.find((r) => r.localDate < today && r.kind === now.kind);
  if (!prev || score(now) <= score(prev)) return null;
  const [, m, d] = prev.localDate.split('-');
  return { prev: { date: `${Number(m)}/${Number(d)}`, text: describe(prev) }, nowText: describe(now) };
}
