// 仲間タブ（S-20）の足跡・スタンプ・コメントの決まりごと（docs/screen-design.md「スタンプと定型コメント（F-10）」）。
// 画面の部品から切り離した純粋な関数・定数。順位・数を競う言い方は入れない。
import { formatDistance, formatDuration, formatPace } from '@/lib/format';
import { FEED_MESSAGES } from '@/lib/messages';
import { addDays, weekStartOf } from '@/lib/shared/week';
import { STAMP_LABEL } from '@/lib/stats';
import type { FeedItem, FeedItemKind, FeedStamp, FeedTotals } from '@/lib/api/generated';

export type StampKey = FeedStamp['stampKey'];

// 記録の種類ごとに付けられるスタンプ（キーは DB の reactions.stamp_key。「☺＋」の選ぶ枠の並びもこの順＝よく使う順。バックエンドの stamps.ts と同じ）
export const STAMP_KEYS: Record<FeedItemKind, readonly StampKey[]> = {
  workout: ['nice', 'fire', 'clap', 'smile', 'strong', 'congrats', 'respect', 'together'],
  run: ['nice', 'fire', 'clap', 'smile', 'strong', 'congrats', 'respect', 'together'],
  rest: ['rest_slow', 'rest_again', 'rest_night', 'rest_tea'],
  post: ['nice', 'fire', 'clap', 'smile', 'strong', 'congrats', 'respect', 'together'],
};

// カードにいつも並べる「よく使う」スタンプ（⑭-3 の並べ方 C）。ほかは「☺＋」の枠から選ぶ。誰かが付けたものは並びに足される
export const STAMP_QUICK: Record<FeedItemKind, readonly StampKey[]> = {
  workout: ['nice', 'fire', 'clap', 'smile'],
  run: ['nice', 'fire', 'clap', 'smile'],
  rest: ['rest_slow', 'rest_again'],
  post: ['nice', 'fire', 'clap', 'smile'],
};

// カードの行に出すスタンプ。よく使う分は常に、それ以外は付いている（count > 0）ものだけ。並びは STAMP_KEYS の順
export function visibleStampKeys(kind: FeedItemKind, countOf: (key: StampKey) => number): StampKey[] {
  const quick = STAMP_QUICK[kind];
  return STAMP_KEYS[kind].filter((key) => quick.includes(key) || countOf(key) > 0);
}

export const STAMP_LABELS: Record<StampKey, string> = {
  nice: 'ナイス',
  fire: 'すごい',
  clap: 'おつかれ',
  smile: 'いいね',
  strong: 'つよい',
  congrats: 'おめでとう',
  respect: 'さすが',
  together: 'いっしょにやろう',
  rest_slow: 'ゆっくりね',
  rest_again: 'またあした',
  rest_night: 'おやすみ',
  rest_tea: 'ひとやすみ',
};

// 定型コメント（本文そのまま保存する）
export const QUICK_COMMENTS: Record<FeedItemKind, readonly string[]> = {
  workout: ['ナイス！', 'いい調子！', 'おつかれさま', '今度いっしょにやろう'],
  run: ['ナイス！', 'いい調子！', 'おつかれさま', '今度いっしょにやろう'],
  rest: ['ゆっくり休んでね', 'また一緒にやろう'],
  post: ['ナイス！', 'いい調子！', 'おつかれさま', '今度いっしょにやろう'],
};

export const COMMENT_MAX = 50;

// コメントの本文を整える。前後の空白を除き、1〜50字（見た目の1文字を1と数える。API と同じ数え方）。
// 範囲外のときは null（送らない）
export function normalizeComment(raw: string): string | null {
  const body = raw.trim();
  const length = Array.from(body).length;
  return length >= 1 && length <= COMMENT_MAX ? body : null;
}

// 12400 → "12,400kg"（小数は四捨五入）
export const formatVolumeKg = (kg: number): string => `${Math.round(kg).toLocaleString('en-US')}kg`;

export type TotalsView = { empty: boolean; recorded: string; volume: string; distance: string };

// 週の合計の見せ方。だれも記録していない週は empty（数字ではなく一言を出す）
export function describeTotals(totals: FeedTotals): TotalsView {
  return {
    empty: totals.recordedUserCount <= 0,
    recorded: `${totals.recordedUserCount}人が記録`,
    volume: formatVolumeKg(totals.totalVolumeKg),
    distance: formatDistance(totals.totalDistanceM),
  };
}

// ランの足跡: 距離・時間・ペースを「・」でつなぐ（U13）。時間が 0 以下なら時間もペースも出さない（ペースは距離 0 でも出さない）
function describeRun(run: FeedItem['run']): string {
  if (!run) return '';
  const parts = [formatDistance(run.distanceM)];
  if (run.durationS > 0) {
    parts.push(formatDuration(run.durationS));
    const pace = formatPace(run.distanceM, run.durationS);
    if (pace) parts.push(pace);
  }
  return parts.join('・');
}

// 足跡の帯に出す達成チップの文言（自己ベスト・節目・その日に取ったスタンプ）。休み・投稿には出さない。
// 節目の1回目は「初めての記録」のスタンプと同じ日なので、重ねて出さない
export function achievementChips(item: Pick<FeedItem, 'kind' | 'personalBestExercises' | 'longestRun' | 'milestoneDay' | 'earnedStamps'>): string[] {
  if (item.kind !== 'workout' && item.kind !== 'run') return [];
  const chips: string[] = [];
  const pb = item.personalBestExercises ?? [];
  if (pb.length > 0) chips.push(`自己ベスト ${pb[0]}${pb.length > 1 ? ` ほか${pb.length - 1}` : ''}`);
  if (item.longestRun) chips.push('自己ベスト 最長ラン');
  const stamps = item.earnedStamps ?? [];
  if (item.milestoneDay && !(item.milestoneDay === 1 && stamps.includes('first-record'))) chips.push(`${item.milestoneDay}回目`);
  for (const key of stamps) chips.push(STAMP_LABEL[key]);
  return chips;
}

// 足跡の1行目（何をしたか）。筋トレは最初の種目名＋「ほかN種目」
export function describeItem(item: Pick<FeedItem, 'kind' | 'exerciseNames' | 'run'>): { title: string; detail: string } {
  if (item.kind === 'rest') return { title: 'おやすみ', detail: '' };
  if (item.kind === 'post') return { title: '投稿', detail: '' };
  if (item.kind === 'run') return { title: 'ラン', detail: describeRun(item.run) };
  const [first, ...rest] = item.exerciseNames;
  if (!first) return { title: '筋トレ', detail: '' };
  return { title: first, detail: rest.length > 0 ? `ほか${rest.length}種目` : '' };
}

// そのスタンプの現在の状態（付いた人の数・自分が付けているか）。誰も付けていなければ count 0
// 足跡カードの「だれが押したか」（A04-2）。スタンプごとに「ナイス はなこ・あなた」の1行にする。自分は「あなた」。並びは押した順のまま
export function stampWhoLines(stamps: readonly FeedStamp[], myId: string | undefined): string[] {
  return stamps.filter((s) => s.by.length > 0).map((s) => `${STAMP_LABELS[s.stampKey]} ${s.by.map((u) => (u.id === myId ? 'あなた' : u.name)).join('・')}`);
}

// 1つのスタンプを押した人の名前（長押し・マウスを乗せたときの吹き出し）。誰も付けていなければ空の文字
export function stampWhoTitle(stamps: readonly FeedStamp[], key: StampKey, myId: string | undefined): string {
  const found = stamps.find((s) => s.stampKey === key);
  if (!found || found.by.length === 0) return '';
  return `${STAMP_LABELS[key]} ${found.by.map((u) => (u.id === myId ? 'あなた' : u.name)).join('・')}`;
}

export function stampState(stamps: readonly FeedStamp[], key: StampKey): { count: number; mine: string | null } {
  const found = stamps.find((s) => s.stampKey === key);
  return { count: found?.count ?? 0, mine: found?.mine ?? null };
}

// 押した直後に、サーバーの返事を待たず数と「付いた」状態を先に変える（S5。楽観的更新）。
// pending は「押した操作」。base は押した時点のスタンプ一覧（サーバーの値）で、取り直して一覧が入れ替わったら、この先読みは使わない
export type PendingStamp = { key: StampKey; add: boolean; base: readonly FeedStamp[] };
export function stampStateWithPending(stamps: readonly FeedStamp[], key: StampKey, pending: PendingStamp | null): { count: number; mine: string | null } {
  const actual = stampState(stamps, key);
  if (!pending || pending.key !== key || pending.base !== stamps) return actual;
  return pending.add ? { count: actual.count + 1, mine: 'pending' } : { count: Math.max(0, actual.count - 1), mine: null };
}

// 足跡の流れに入れる週の区切り（D7-5・D7-6）。新しい順に並んだ足跡で、前の足跡（prevDate。先頭は今日）と週（月曜始まり）が変わるところだけ、区切りの文字を返す。
// 先週ならそのまま「先週」、それより前は「11/2の週」（その週の月曜）。同じ週の中・API のデータは変えない（今日の日付だけで決める）
export function weekDividerLabel(prevDate: string | undefined, date: string, today: string): string | null {
  const week = weekStartOf(date);
  if (week === weekStartOf(prevDate ?? today)) return null;
  if (week === weekStartOf(addDays(today, -7))) return FEED_MESSAGES.lastWeek;
  return `${Number(week.slice(5, 7))}/${Number(week.slice(8, 10))}の週`;
}
