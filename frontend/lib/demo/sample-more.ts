import type {
  BodyResponse,
  ExerciseResponse,
  HeatmapResponse,
  OneRepMaxResponse,
  ProfileResponse,
  RoutineListResponse,
  StatsCalendarDay,
  StatsResponse,
  StampKey,
} from '@/lib/api/generated';
import { toLocalDate } from '@/lib/shared/local-date';
import { exerciseIdOf, mondayOf, type DemoSample } from './sample';

// デモの見本データ その2（⑥ PR2）: 記録タブ・自分タブ・スタンプ帳（メダル）・詳細の見本。
// 古い日（直近の足跡より前）は、決まった並びで「記録した日・休んだ日」を作る（開くたびに同じ見た目になる）。
// 体重は自分の画面だけ。仲間には出さない（要件）。順位・連続日数は作らない

const DAY_MS = 24 * 60 * 60 * 1000;
const dayStr = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const EXERCISES: ExerciseResponse[] = [
  ['ベンチプレス', 'chest', 40, 10],
  ['インクラインプレス', 'chest', 30, 10],
  ['スクワット', 'legs', 50, 10],
  ['レッグプレス', 'legs', 80, 12],
  ['ラットプルダウン', 'back', 35, 10],
  ['ダンベルロウ', 'back', 16, 10],
  ['ショルダープレス', 'shoulders', 20, 10],
  ['アームカール', 'arms', 12, 12],
  ['クランチ', 'abs', 0, 20],
  ['デッドリフト', 'back', 60, 5],
].map(([name, bodyPart, kg, reps]) => ({
  id: exerciseIdOf(name as string),
  name: name as string,
  bodyPart: bodyPart as ExerciseResponse['bodyPart'],
  isCustom: false,
  trialWeightKg: kg as number,
  trialReps: reps as number,
  muscles: null,
  difficulty: null,
  steps: null,
  cue: null,
}));

export function buildRoutines(): RoutineListResponse {
  const set = (kg: number, reps: number) => [1, 2, 3].map((n) => ({ setNo: n, weightKg: kg, reps }));
  return {
    items: [
      {
        id: 'demo-routine-1',
        name: '胸と脚の日',
        createdAt: '2026-11-01T00:00:00.000Z',
        exercises: [
          { exerciseId: exerciseIdOf('ベンチプレス'), name: 'ベンチプレス', bodyPart: 'chest', sets: set(40, 10) },
          { exerciseId: exerciseIdOf('スクワット'), name: 'スクワット', bodyPart: 'legs', sets: set(50, 10) },
        ],
      },
    ],
    max: 5,
  } as unknown as RoutineListResponse;
}

export function buildStats(now: Date, sample: DemoSample): StatsResponse {
  const today = toLocalDate(now);
  const [y, m, d] = today.split('-').map(Number);
  const end = Date.UTC(y, m - 1, d);
  const mine = sample.feed.filter((f) => f.author.id === sample.me.id);
  const calendar: StatsCalendarDay[] = Array.from({ length: 365 }, (_, i) => {
    const date = dayStr(end - (364 - i) * DAY_MS);
    const own = mine.filter((f) => f.localDate === date);
    const old = date < (mine[mine.length - 1]?.localDate ?? today);
    // 直近の足跡より前は、3日に1回ほど記録・その次の日は休み、の並び
    const k = (364 - i) % 7;
    const status: StatsCalendarDay['status'] = old ? (k === 1 || k === 4 ? 'rec' : k === 2 ? 'rest' : 'none') : own.some((f) => f.kind !== 'rest') ? 'rec' : own.length ? 'rest' : 'none';
    const rec = status === 'rec';
    return { date, status, weightKg: rec ? 1800 + ((i * 37) % 900) : 0, runM: rec && k === 4 ? 3000 : 0, workoutCount: rec ? 1 : 0, runCount: rec && k === 4 ? 1 : 0 };
  });
  const sum = (from: string) => {
    const days = calendar.filter((c) => c.date >= from);
    return {
      activeDays: days.filter((c) => c.status === 'rec').length,
      restDays: days.filter((c) => c.status === 'rest').length,
      totalWeightKg: days.reduce((a, c) => a + c.weightKg, 0),
      runDistanceM: days.reduce((a, c) => a + c.runM, 0),
    };
  };
  const earned = new Set<StampKey>(['first-record', 'first-run', 'first-5k', 'days-10', 'weight-1t', 'run-50k']);
  const stampKeys: StampKey[] = ['first-record', 'first-run', 'first-5k', 'first-10k', 'days-10', 'days-30', 'days-100', 'weight-1t', 'weight-10t', 'weight-100t', 'run-50k', 'run-100k', 'run-500k'];
  const weekMon = Date.parse(`${mondayOf(today)}T00:00:00Z`);
  return {
    today,
    calendar,
    week: sum(mondayOf(today)),
    month: { ...sum(`${today.slice(0, 7)}-01`), month: today.slice(0, 7) },
    year: sum(calendar[0].date),
    weekly: Array.from({ length: 12 }, (_, i) => {
      const from = dayStr(weekMon - (11 - i) * 7 * DAY_MS);
      const to = dayStr(weekMon - (10 - i) * 7 * DAY_MS);
      const days = calendar.filter((c) => c.date >= from && c.date < to);
      return { weekStart: from, totalWeightKg: days.reduce((a, c) => a + c.weightKg, 0), runDistanceM: days.reduce((a, c) => a + c.runM, 0) };
    }),
    // 取得日は本物の API と同じ「日付だけ」（時刻つきだと画面の shortDate が NaN になる）
    stamps: stampKeys.map((key, i) => ({ key, earned: earned.has(key), earnedAt: earned.has(key) ? dayStr(end - (60 - i * 5) * DAY_MS) : null })),
    totalRunDistanceM: 120_000,
  } as unknown as StatsResponse;
}

export function buildHeatmap(weekStart: string): HeatmapResponse {
  return {
    weekStart,
    parts: [
      { bodyPart: 'chest', sets: 9 },
      { bodyPart: 'legs', sets: 12 },
      { bodyPart: 'back', sets: 3 },
      { bodyPart: 'shoulders', sets: 0 },
      { bodyPart: 'arms', sets: 3 },
      { bodyPart: 'abs', sets: 0 },
      { bodyPart: 'glutes', sets: 6 },
    ],
  } as unknown as HeatmapResponse;
}

export function buildBody(now: Date, overrides: Record<string, number> = {}, heightCm: number | null = 172): BodyResponse {
  const today = toLocalDate(now);
  const [y, m, d] = today.split('-').map(Number);
  const end = Date.UTC(y, m - 1, d);
  const base = Array.from({ length: 8 }, (_, i) => {
    const kg = Math.round((66.4 - i * 0.15 + (i % 2) * 0.3) * 10) / 10;
    return { date: dayStr(end - (7 - i) * 4 * DAY_MS), kg };
  });
  // 押して入れた体重（デモの中だけ）は、同じ日の見本を置き換える
  const byDate = new Map<string, number>(base.map((w) => [w.date, w.kg]));
  for (const [date, kg] of Object.entries(overrides)) byDate.set(date, kg);
  const weights = [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, kg]) => ({ date, kg, avg7: null }));
  const latest = weights[weights.length - 1];
  const bmi = heightCm ? Math.round((latest.kg / (heightCm / 100) ** 2) * 10) / 10 : null;
  return { heightCm, latest: { date: latest.date, kg: latest.kg }, bmi, avg7: 66.2, deltaFromPrevious: weights.length > 1 ? Math.round((latest.kg - weights[weights.length - 2].kg) * 10) / 10 : null, weights } as unknown as BodyResponse;
}

export function buildOneRepMax(now: Date): OneRepMaxResponse {
  const date = toLocalDate(now);
  return {
    items: [
      { exerciseId: exerciseIdOf('ベンチプレス'), name: 'ベンチプレス', kg: 53, weightKg: 42.5, reps: 8, approximate: true, date },
      { exerciseId: exerciseIdOf('スクワット'), name: 'スクワット', kg: 67, weightKg: 50, reps: 10, approximate: true, date },
    ],
  } as unknown as OneRepMaxResponse;
}

export function buildProfile(userId: string, name: string): ProfileResponse {
  const prefs: Record<string, Pick<ProfileResponse, 'bio' | 'favoriteKind' | 'activeTime'>> = {
    'demo-sato': { bio: '胸と肩が好き', favoriteKind: 'workout', activeTime: 'night' },
    'demo-tanaka': { bio: '朝ラン派', favoriteKind: 'run', activeTime: 'morning' },
    'demo-suzuki': { bio: null, favoriteKind: 'both', activeTime: 'noon' },
    'demo-yamada': { bio: '脚の日が多め', favoriteKind: 'workout', activeTime: 'night' },
  };
  const p = prefs[userId] ?? { bio: null, favoriteKind: 'both', activeTime: 'morning' };
  return { userId, name, ...p } as unknown as ProfileResponse;
}
