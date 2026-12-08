import type { FeedResponse } from '@/lib/api/generated';
import { readDemo } from '@/lib/demo-mode';
import { readCachedUser } from '@/lib/session-cache';
import { toLocalDate } from '@/lib/shared/local-date';
import { buildSample, DEMO_VIDEO_FILES, mondayOf } from './sample';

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

// 見本の答え。GET だけ作る。まだ作っていない画面の通信は 404（画面は「無い」として扱う）
export function demoResponse(method: string, url: URL, now: Date = new Date()): Response {
  const path = url.pathname.replace(/\/$/, '');
  if (method !== 'GET') return new Response(null, { status: 204 });

  const sample = buildSample(now, readCachedUser());
  const today = toLocalDate(now);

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
    return json({ items: sample.records, nextCursor: null });
  }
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
    return Promise.resolve(demoResponse(method, url));
  };
  (wrapped as unknown as Record<symbol, boolean>)[WRAPPED] = true;
  globalThis.fetch = wrapped as typeof fetch;
}
