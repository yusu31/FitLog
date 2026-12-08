import type {
  AvatarResponse,
  CommentResponse,
  FeedItem,
  GroupDetailResponse,
  GroupMemberResponse,
  MemberResponse,
  MemberToday,
  RecordDetailResponse,
  VideoWeekItem,
  WeekDay,
} from '@/lib/api/generated';
import { toLocalDate } from '@/lib/shared/local-date';

// デモの見本データ（⑥ PR1）。画面の側だけで作り、DB にも API にも置かない。
// 日付は「今日」から逆算して毎回作る（開いた日が変わっても、いつも直近の記録に見える）。
// 要件で出さないもの（順位・連続日数・体重の公開）は入れない。休んだ人も責めない。
// 名前は架空と分かるひらがな。動画は public/demo-videos（出典は CREDITS.md）

const DAY_MS = 24 * 60 * 60 * 1000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export type DemoMe = { id: string; name: string };

const AV = {
  me: { body: 'A', hair: 2, hairColor: 'brown', shirtColor: 'teal', pantsColor: 'navy', accessory: 'none' },
  sato: { body: 'A', hair: 1, hairColor: 'black', shirtColor: 'blue', pantsColor: 'navy', accessory: 'none' },
  tanaka: { body: 'B', hair: 2, hairColor: 'brown', shirtColor: 'coral', pantsColor: 'black', accessory: 'band2' },
  suzuki: { body: 'B', hair: 4, hairColor: 'red', shirtColor: 'purple', pantsColor: 'gray', accessory: 'none' },
  yamada: { body: 'A', hair: 5, hairColor: 'gray', shirtColor: 'gold', pantsColor: 'khaki', accessory: 'glasses' },
} as const satisfies Record<string, AvatarResponse>;

export const DEMO_VIDEO_FILES: Record<string, string> = {
  'demo-video-bench': '/demo-videos/bench.mp4',
  'demo-video-jog': '/demo-videos/jog.mp4',
  'demo-video-squat': '/demo-videos/squat.mp4',
};

// 「その日の日本時間 hh:mm」を UTC の ISO にする。daysAgo は今日から数えた日数
function at(now: Date, daysAgo: number, hour: number, minute = 0): { recordedAt: string; localDate: string } {
  const today = toLocalDate(now);
  const [y, m, d] = today.split('-').map(Number);
  const jst = Date.UTC(y, m - 1, d, hour, minute) - daysAgo * DAY_MS;
  const instant = new Date(jst - JST_OFFSET_MS);
  return { recordedAt: instant.toISOString(), localDate: toLocalDate(instant) };
}

type Spec = {
  key: string;
  who: 'me' | 'sato' | 'tanaka' | 'suzuki' | 'yamada';
  daysAgo: number;
  hour: number;
  kind: FeedItem['kind'];
  exerciseNames?: string[];
  topSet?: FeedItem['topSet'];
  run?: FeedItem['run'];
  caption?: string;
  video?: keyof typeof DEMO_VIDEO_FILES;
  stamps?: { stampKey: FeedItem['stamps'][number]['stampKey']; by: ('me' | 'sato' | 'tanaka' | 'suzuki' | 'yamada')[] }[];
  commentCount?: number;
  personalBest?: string[];
  milestoneDay?: FeedItem['milestoneDay'];
  longestRun?: boolean;
  bodyParts?: FeedItem['bodyParts'];
};

const SPECS: Spec[] = [
  { key: 'a1', who: 'tanaka', daysAgo: 0, hour: 7, kind: 'run', run: { distanceM: 5000, durationS: 1680 }, caption: '朝の川沿いを、気持ちよく', video: 'demo-video-jog', longestRun: true, stamps: [{ stampKey: 'clap', by: ['sato', 'me', 'yamada'] }, { stampKey: 'smile', by: ['suzuki'] }], commentCount: 1 },
  { key: 'a2', who: 'sato', daysAgo: 1, hour: 19, kind: 'workout', exerciseNames: ['ベンチプレス', 'インクラインプレス'], topSet: { exerciseName: 'ベンチプレス', weightKg: 60, reps: 8 }, bodyParts: ['chest', 'arms'], caption: '今日は胸の日。ゆっくり丁寧に', video: 'demo-video-bench', personalBest: ['ベンチプレス'], stamps: [{ stampKey: 'nice', by: ['tanaka', 'me'] }, { stampKey: 'fire', by: ['yamada'] }], commentCount: 2 },
  { key: 'a3', who: 'me', daysAgo: 1, hour: 18, kind: 'workout', exerciseNames: ['スクワット', 'レッグプレス'], topSet: { exerciseName: 'スクワット', weightKg: 50, reps: 10 }, bodyParts: ['legs', 'glutes'], stamps: [{ stampKey: 'strong', by: ['sato', 'yamada'] }, { stampKey: 'nice', by: ['suzuki'] }] },
  { key: 'a4', who: 'suzuki', daysAgo: 1, hour: 21, kind: 'rest', stamps: [{ stampKey: 'rest_slow', by: ['tanaka', 'me'] }] },
  { key: 'a5', who: 'yamada', daysAgo: 2, hour: 20, kind: 'workout', exerciseNames: ['スクワット', 'レッグプレス'], topSet: { exerciseName: 'スクワット', weightKg: 80, reps: 5 }, bodyParts: ['legs'], caption: 'スクワットを3セット。脚が笑ってる', video: 'demo-video-squat', stamps: [{ stampKey: 'smile', by: ['sato', 'me'] }, { stampKey: 'nice', by: ['tanaka'] }] },
  { key: 'a6', who: 'me', daysAgo: 3, hour: 7, kind: 'run', run: { distanceM: 3200, durationS: 1140 }, stamps: [{ stampKey: 'clap', by: ['tanaka'] }] },
  { key: 'a7', who: 'tanaka', daysAgo: 4, hour: 18, kind: 'workout', exerciseNames: ['ラットプルダウン', 'ダンベルロウ'], topSet: { exerciseName: 'ラットプルダウン', weightKg: 35, reps: 10 }, bodyParts: ['back'], milestoneDay: 30, stamps: [{ stampKey: 'congrats', by: ['sato', 'me', 'suzuki', 'yamada'] }] },
  { key: 'a8', who: 'me', daysAgo: 5, hour: 19, kind: 'workout', exerciseNames: ['ベンチプレス'], topSet: { exerciseName: 'ベンチプレス', weightKg: 40, reps: 10 }, bodyParts: ['chest'], stamps: [{ stampKey: 'nice', by: ['sato'] }] },
  { key: 'a9', who: 'sato', daysAgo: 6, hour: 6, kind: 'run', run: { distanceM: 8000, durationS: 2700 }, stamps: [{ stampKey: 'respect', by: ['yamada', 'tanaka'] }] },
  { key: 'b1', who: 'yamada', daysAgo: 8, hour: 20, kind: 'workout', exerciseNames: ['デッドリフト'], topSet: { exerciseName: 'デッドリフト', weightKg: 100, reps: 5 }, bodyParts: ['back', 'legs'], stamps: [{ stampKey: 'strong', by: ['sato'] }] },
  { key: 'b2', who: 'me', daysAgo: 9, hour: 19, kind: 'workout', exerciseNames: ['ショルダープレス'], topSet: { exerciseName: 'ショルダープレス', weightKg: 20, reps: 10 }, bodyParts: ['shoulders'], stamps: [] },
  { key: 'b3', who: 'tanaka', daysAgo: 11, hour: 7, kind: 'run', run: { distanceM: 4000, durationS: 1500 }, stamps: [{ stampKey: 'clap', by: ['me'] }] },
];

export const exerciseIdOf = (name: string): string => `demo-ex-${name}`;

export type DemoSample = {
  me: MemberResponse;
  members: MemberResponse[];
  group: GroupDetailResponse;
  feed: FeedItem[];
  records: RecordDetailResponse[];
  details: Record<string, RecordDetailResponse>;
  comments: Record<string, CommentResponse[]>;
  videos: VideoWeekItem[];
  weekDays: (weekStart: string) => WeekDay[];
};

export function buildSample(now: Date, meUser: DemoMe | null): DemoSample {
  const meId = meUser?.id ?? 'demo-me';
  const people: Record<Spec['who'], MemberResponse> = {
    me: { id: meId, name: meUser?.name ?? 'あなた', bio: null, avatar: AV.me },
    sato: { id: 'demo-sato', name: 'さとう', bio: '胸と肩が好き', avatar: AV.sato },
    tanaka: { id: 'demo-tanaka', name: 'たなか', bio: '朝ラン派', avatar: AV.tanaka },
    suzuki: { id: 'demo-suzuki', name: 'すずき', bio: null, avatar: AV.suzuki },
    yamada: { id: 'demo-yamada', name: 'やまだ', bio: '脚の日が多め', avatar: AV.yamada },
  };
  const today = toLocalDate(now);

  const feed: FeedItem[] = SPECS.map((s) => {
    const when = at(now, s.daysAgo, s.hour);
    const item: FeedItem = {
      id: `demo-feed-${s.key}`,
      kind: s.kind,
      ...when,
      author: people[s.who],
      exerciseNames: s.exerciseNames ?? [],
      stamps: (s.stamps ?? []).map((st) => ({
        stampKey: st.stampKey,
        count: st.by.length,
        mine: st.by.includes('me') ? `demo-reaction-${s.key}-${st.stampKey}` : null,
        by: st.by.map((w) => ({ id: people[w].id, name: people[w].name })),
      })),
      commentCount: s.commentCount ?? 0,
    };
    if (s.topSet) item.topSet = s.topSet;
    if (s.bodyParts) item.bodyParts = s.bodyParts;
    if (s.run) item.run = s.run;
    if (s.caption) item.caption = s.caption;
    if (s.personalBest) item.personalBestExercises = s.personalBest;
    if (s.longestRun) item.longestRun = true;
    if (s.milestoneDay) item.milestoneDay = s.milestoneDay;
    if (s.video) {
      item.hasVideo = true;
      item.videoId = s.video;
      item.videoVisibleUntil = new Date(Date.parse(when.recordedAt) + 7 * DAY_MS).toISOString();
    }
    return item;
  }).sort((a, b) => (a.recordedAt < b.recordedAt ? 1 : -1));

  const todayOf = (who: Spec['who']): MemberToday => {
    const mine = feed.filter((f) => f.author.id === people[who].id && f.localDate === today);
    if (mine.some((f) => f.kind === 'workout')) return 'workout';
    if (mine.some((f) => f.kind === 'run')) return 'run';
    if (mine.some((f) => f.kind === 'rest')) return 'rest';
    return 'none';
  };
  const members: GroupMemberResponse[] = (['me', 'sato', 'tanaka', 'suzuki', 'yamada'] as const).map((w) => ({
    ...people[w],
    today: todayOf(w),
  }));

  const group: GroupDetailResponse = {
    id: 'demo-group',
    name: 'ゆるっと筋トレ部',
    description: '週に2回、できる日にできるだけ。休んでもOK',
    background: 'park',
    members,
    events: [{ kind: 'joined', at: at(now, 2, 12).recordedAt, actorId: people.yamada.id, actorName: people.yamada.name }],
  };

  // 記録の詳細（自分の分も仲間の分も。詳細画面は仲間の記録も開く）
  const toDetail = (f: FeedItem): RecordDetailResponse =>
    ({
      id: f.id,
      kind: f.kind === 'post' ? 'workout' : f.kind,
      recordedAt: f.recordedAt,
      localDate: f.localDate,
      ...(f.caption ? { caption: f.caption } : {}),
      ...(f.run ? { run: f.run } : {}),
      ...(f.videoId ? { videoId: f.videoId } : {}),
      ...(f.kind === 'workout'
        ? {
            exercises: f.exerciseNames.map((name, i) => ({
              exerciseId: exerciseIdOf(name),
              name,
              bodyPart: f.bodyParts?.[Math.min(i, (f.bodyParts?.length ?? 1) - 1)] ?? 'chest',
              sets: [0, 1, 2].map((n) => ({
                id: `${f.id}-s${i}${n}`,
                setNo: n + 1,
                weightKg: (f.topSet?.exerciseName === name ? f.topSet.weightKg : 20) - (n === 0 ? 2.5 : 0),
                reps: Math.max(1, (f.topSet?.reps ?? 10) - n),
              })),
            })),
          }
        : {}),
    }) as unknown as RecordDetailResponse;
  const details: Record<string, RecordDetailResponse> = Object.fromEntries(feed.map((f) => [f.id, toDetail(f)]));
  const records: RecordDetailResponse[] = feed.filter((f) => f.author.id === meId).map((f) => details[f.id]);

  // コメントは自由入力の見本（定型は消す＝⑨）。コメントの数（commentCount）と合わせる
  const commentTexts: Record<string, [Spec['who'], string][]> = {
    a1: [['sato', '朝からすごい！']],
    a2: [['tanaka', 'フォームきれい'], ['yamada', '次は65kgいけそう']],
  };
  const comments: Record<string, CommentResponse[]> = Object.fromEntries(
    Object.entries(commentTexts).map(([k, list]) => [
      `demo-feed-${k}`,
      list.map(([w, body], i) => ({ id: `demo-comment-${k}-${i}`, recordId: `demo-feed-${k}`, body, createdAt: at(now, k === 'a1' ? 0 : 1, 22 - i).recordedAt, author: people[w] })),
    ]),
  );

  const videos: VideoWeekItem[] = feed
    .filter((f) => f.hasVideo && f.videoId)
    .map((f) => ({
      id: f.videoId as string,
      recordId: f.id,
      kind: f.kind === 'run' ? 'run' : 'workout',
      recordedAt: f.recordedAt,
      visibleUntil: f.videoVisibleUntil as string,
      mine: f.author.id === meId,
      author: f.author,
    })) as VideoWeekItem[];

  const weekDays = (weekStart: string): WeekDay[] => {
    const [y, m, d] = weekStart.split('-').map(Number);
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10);
      const mine = feed.filter((f) => f.author.id === meId && f.localDate === date);
      const status: WeekDay['status'] = mine.some((f) => f.kind !== 'rest') ? 'rec' : mine.length > 0 ? 'rest' : 'none';
      return { date, status };
    });
  };

  return { me: people.me, members: members, group, feed, records, details, comments, videos, weekDays };
}

// 日本時間の日付 → その週の月曜の日付
export function mondayOf(localDate: string): string {
  const [y, m, d] = localDate.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=日
  const back = (dow + 6) % 7;
  return new Date(Date.UTC(y, m - 1, d - back)).toISOString().slice(0, 10);
}
