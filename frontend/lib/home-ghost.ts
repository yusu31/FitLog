import { formatDistance } from '@/lib/format';

// ホームの「前回の自分」（02-9 ⑱）。直近の記録のうち、今日より前の筋トレ・ランを1件選んで1行にする。
// 休み・投稿は前回に数えない。見つからなければ null（ゴーストを出さない＝責めない）
type GhostSource = {
  kind: string;
  localDate: string;
  run?: { distanceM: number };
  exercises?: { sets: unknown[] }[];
};

export type HomeGhost = { date: string; text: string };

export function pickHomeGhost(items: readonly GhostSource[], today: string): HomeGhost | null {
  const prev = items.find((r) => r.localDate < today && (r.kind === 'workout' || r.kind === 'run'));
  if (!prev) return null;
  const [, m, d] = prev.localDate.split('-');
  const date = `${Number(m)}/${Number(d)}`;
  if (prev.kind === 'run') {
    return { date, text: prev.run ? `ラン ${formatDistance(prev.run.distanceM)}` : 'ラン' };
  }
  const exercises = (prev.exercises ?? []).filter((e) => e.sets.length > 0);
  const sets = exercises.reduce((n, e) => n + e.sets.length, 0);
  return { date, text: exercises.length > 0 ? `筋トレ ${exercises.length}種目 ${sets}セット` : '筋トレ' };
}
