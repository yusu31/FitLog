import type { FeedResponse } from '@/lib/api/generated';
import { readDemo, subscribeDemo } from '@/lib/demo-mode';
import { readCachedUser } from '@/lib/session-cache';
import { toLocalDate } from '@/lib/shared/local-date';
import { applyWrite, mineRecords, refreshToday, type DemoState } from './demo-writes';
import { buildSample, DEMO_VIDEO_FILES, mondayOf } from './sample';
import { buildBody, buildHeatmap, buildOneRepMax, buildProfile, buildRoutines, buildStats, EXERCISES } from './sample-more';

// デモの差し替え口（⑥ PR1）。デモ表示中は、画面から本物の API（/api/*）への通信を、ここで見本の答えに差し替える。
// 本番の DB・API には一切触らない（読むのも書くのも）。ログインの確認（/api/auth/*）だけは本物に通す。
// orval の生成物も better-auth も globalThis.fetch を使うので、body-hash と同じ作りで fetch を1か所だけ包む。
// 押したもの（書き込み）は、いまは受け取って終わり（保存しない）。見本の中で動くようにするのは PR3
const WRAPPED = Symbol.for('fitlog.demoFetch');

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function apiUrl(raw: string): URL | null {
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin && url.pathname.startsWith('/api/') ? url : null;
  } catch {
    return null;
  }
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// 押したもの（書き込み）を覚えておく、この端末のメモリ上の見本。デモをやめる・開き直すと最初に戻る
let state: DemoState | null = null;
export function resetDemoState(): void {
  state = null;
}
function getState(now: Date): DemoState {
  state ??= { sample: buildSample(now, readCachedUser()), weights: {}, heightCm: null, routines: buildRoutines().items };
  return state;
}

// 見本の答え。読み出しは見本から、書き込みは demo-writes.ts がメモリ上の見本に反映する。まだ作っていない読み出しは 404
export function demoResponse(method: string, url: URL, now: Date = new Date(), body?: unknown): Response {
  const path = url.pathname.replace(/\/$/, '');
  const st = getState(now);
  const sample = st.sample;
  const today = toLocalDate(now);
  if (method !== 'GET') return applyWrite(st, method, path, body, now) ?? new Response(null, { status: 204 });
  refreshToday(sample, today);

  if (path === '/api/groups/current') return json(sample.group);
  if (path === '/api/week') {
    const date = url.searchParams.get('date') ?? today;
    const weekStart = mondayOf(date);
    return json({ weekStart, days: sample.weekDays(weekStart) });
  }
  if (path === '/api/feed/unread') return json({ hasNew: false });
  if (path === '/api/feed') {
    const weekStart = mondayOf(url.searchParams.get('weekStart') ?? today);
    const inWeek = sample.feed.filter((f) => mondayOf(f.localDate) === weekStart);
    const body: FeedResponse = {
      weekStart,
      items: sample.feed,
      nextCursor: null,
      totals: {
        recordedUserCount: new Set(inWeek.filter((f) => f.kind === 'workout' || f.kind === 'run').map((f) => f.author.id)).size,
        totalVolumeKg: inWeek.filter((f) => f.kind === 'workout').length * 3200,
        totalDistanceM: inWeek.reduce((sum, f) => sum + (f.run?.distanceM ?? 0), 0),
      },
    };
    return json(body);
  }
  if (path === '/api/videos/week') return json({ weekStart: mondayOf(today), unlocked: true, items: sample.videos });
  const video = /^\/api\/videos\/([^/]+)\/url$/.exec(path);
  if (video) {
    const file = DEMO_VIDEO_FILES[video[1]];
    return file ? json({ url: file, expiresInSeconds: 300 }) : json({ error: { code: 'NOT_FOUND', message: '見つかりません' } }, 404);
  }
  if (path === '/api/records') {
    const kind = url.searchParams.get('kind');
    const date = url.searchParams.get('date');
    const limit = Number(url.searchParams.get('limit') ?? 20);
    const items = mineRecords(sample).filter((r) => (!kind || r.kind === kind) && (!date || r.localDate === date)).slice(0, limit);
    return json({ items, nextCursor: null });
  }
  const record = /^\/api\/records\/([^/]+)(?:\/(comments|reactions))?$/.exec(path);
  if (record) {
    const [, id, sub] = record;
    const detail = sample.details[id];
    if (!detail) return json({ error: { code: 'NOT_FOUND', message: '見つかりません' } }, 404);
    if (sub === 'comments') return json({ items: sample.comments[id] ?? [] });
    if (sub === 'reactions') return json({ items: sample.feed.find((f) => f.id === id)?.stamps ?? [] });
    return json(detail);
  }
  if (path === '/api/exercises') return json(EXERCISES);
  if (/^\/api\/exercises\/[^/]+\/previous$/.test(path)) return json({ previous: null, personalBest: null });
  if (path === '/api/routines') return json({ items: st.routines, max: 5 });
  if (path === '/api/me/stats') return json(buildStats(now, sample));
  if (path === '/api/me/heatmap') return json(buildHeatmap(url.searchParams.get('weekStart') ?? mondayOf(today)));
  if (path === '/api/body') return json(buildBody(now, st.weights, st.heightCm));
  if (path === '/api/body/one-rm') return json(buildOneRepMax(now));
  if (path === '/api/body/profile') return json(buildProfile(sample.me.id, sample.me.name));
  const mate = /^\/api\/body\/profile\/([^/]+)$/.exec(path);
  if (mate) {
    const who = sample.members.find((m) => m.id === mate[1]);
    return who ? json(buildProfile(who.id, who.name)) : json({ error: { code: 'NOT_FOUND', message: '見つかりません' } }, 404);
  }
  const maxw = /^\/api\/body\/exercises\/([^/]+)\/max-weights$/.exec(path);
  if (maxw) {
    const ex = EXERCISES.find((e) => e.id === maxw[1]);
    if (!ex) return json({ error: { code: 'NOT_FOUND', message: '見つかりません' } }, 404);
    return json({ exerciseId: ex.id, name: ex.name, points: [0, 1, 2, 3].map((n) => ({ date: toLocalDate(new Date(now.getTime() - (3 - n) * 7 * 86_400_000)), kg: (ex.trialWeightKg ?? 20) + n * 2.5 })) });
  }
  if (path === '/api/videos/mine') {
    return json({ items: sample.videos.filter((v) => v.mine).map((v) => ({ id: v.id, recordId: v.recordId, recordedAt: v.recordedAt, localDate: toLocalDate(new Date(v.recordedAt)), visibleUntil: v.visibleUntil })), nextCursor: null });
  }
  const cal = /^\/api\/body\/calories\/([^/]+)$/.exec(path);
  if (cal) return json({ recordId: cal[1], kcal: 180, mets: 5, durationSec: 2400, weightKg: 66, reason: null });
  if (path === '/api/avatar') return json(sample.me.avatar);
  if (path === '/api/notifications') return json({ unreadCount: 0, items: [] });
  return json({ error: { code: 'NOT_FOUND', message: 'デモではまだ用意していません' } }, 404);
}

export function installDemoFetch(): void {
  if (typeof window === 'undefined') return;
  const base = globalThis.fetch;
  if (typeof base !== 'function' || (base as unknown as Record<symbol, boolean>)[WRAPPED]) return;
  const wrapped = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (!readDemo()) return base(input, init);
    const url = apiUrl(urlOf(input));
    // 本物の通信に通すもの: ログインの確認（/api/auth/*）。それ以外の /api/* は見本に差し替える
    if (!url || url.pathname.startsWith('/api/auth/')) return base(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    let body: unknown;
    try {
      body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    } catch {
      body = undefined;
    }
    return Promise.resolve(demoResponse(method, url, new Date(), body));
  };
  // デモの入り切りで、押したものを捨てて最初の見本に戻す
  subscribeDemo(resetDemoState);
  (wrapped as unknown as Record<symbol, boolean>)[WRAPPED] = true;
  globalThis.fetch = wrapped as typeof fetch;
}
