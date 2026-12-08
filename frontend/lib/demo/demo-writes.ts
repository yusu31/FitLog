import type { FeedItem, RecordDetailResponse, RoutineResponse } from '@/lib/api/generated';
import { toLocalDate } from '@/lib/shared/local-date';
import { EXERCISES } from './sample-more';
import type { DemoSample } from './sample';

// デモ中の書き込み（⑥ PR3・⑦）。押したものは、この端末のメモリ上の見本にだけ反映する（本物には送らない）。
// デモをやめる・開き直すと最初の見本に戻る（demo-fetch.ts の resetDemoState）

export type DemoState = {
  sample: DemoSample;
  weights: Record<string, number>; // 日付 → kg
  heightCm: number | null;
  routines: RoutineResponse[];
};

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const empty = (status = 204): Response => new Response(null, { status });
const notFound = (): Response => json({ error: { code: 'NOT_FOUND', message: '見つかりません' } }, 404);

export const mineRecords = (s: DemoSample): RecordDetailResponse[] => s.feed.filter((f) => f.author.id === s.me.id).map((f) => s.details[f.id]);

// グループの各人の「今日のようす」を、足跡から取り直す（記録を足す・消すと変わる）
export function refreshToday(s: DemoSample, today: string): void {
  for (const m of s.group.members) {
    const mine = s.feed.filter((f) => f.author.id === m.id && f.localDate === today);
    m.today = mine.some((f) => f.kind === 'workout') ? 'workout' : mine.some((f) => f.kind === 'run') ? 'run' : mine.some((f) => f.kind === 'rest') ? 'rest' : 'none';
  }
}

const feedItem = (s: DemoSample, id: string): FeedItem | undefined => s.feed.find((f) => f.id === id);

// 種目の追加に合わせて、足跡の見出し（種目名・一番重いセット・部位）を取り直す
function refreshWorkoutSummary(item: FeedItem, detail: RecordDetailResponse): void {
  const ex = detail.exercises ?? [];
  item.exerciseNames = ex.map((e) => e.name);
  const sets = ex.flatMap((e) => e.sets.map((st) => ({ exerciseName: e.name, weightKg: st.weightKg, reps: st.reps })));
  const top = sets.sort((a, b) => b.weightKg - a.weightKg || b.reps - a.reps)[0];
  if (top) item.topSet = top;
  else delete item.topSet;
  const parts = [...new Set(ex.map((e) => e.bodyPart).filter(Boolean))];
  if (parts.length) item.bodyParts = parts as FeedItem['bodyParts'];
}

export function applyWrite(state: DemoState, method: string, path: string, body: unknown, now: Date): Response | null {
  const s = state.sample;
  const b = (body ?? {}) as Record<string, unknown>;

  // 記録を作る
  if (method === 'POST' && path === '/api/records') {
    const id = String(b.id);
    const existing = s.details[id];
    if (existing) return json(existing);
    const kind = b.kind as FeedItem['kind'];
    const recordedAt = String(b.recordedAt ?? now.toISOString());
    const localDate = toLocalDate(new Date(recordedAt));
    const item: FeedItem = { id, kind, recordedAt, localDate, author: s.me, exerciseNames: [], stamps: [], commentCount: 0 };
    if (b.late) item.late = true;
    if (b.caption) item.caption = String(b.caption);
    if (b.run) item.run = b.run as FeedItem['run'];
    const detail = {
      id,
      kind,
      recordedAt,
      localDate,
      ...(item.late ? { late: true } : {}),
      ...(item.caption ? { caption: item.caption } : {}),
      ...(item.run ? { run: item.run } : {}),
      ...(kind === 'workout' ? { exercises: [], active: true } : {}),
    } as unknown as RecordDetailResponse;
    s.feed.push(item);
    s.feed.sort((a, c) => (a.recordedAt < c.recordedAt ? 1 : -1));
    s.details[id] = detail;
    refreshToday(s, toLocalDate(now));
    return json(detail);
  }

  const rec = /^\/api\/records\/([^/]+)(?:\/(sets|end|memo|reactions|comments)(?:\/([^/]+))?)?$/.exec(path);
  if (rec) {
    const [, id, sub, subId] = rec;
    const detail = s.details[id];
    const item = feedItem(s, id);
    if (!detail || !item) return method === 'DELETE' && !sub ? empty() : notFound();

    if (!sub && method === 'DELETE') {
      s.feed.splice(s.feed.indexOf(item), 1);
      delete s.details[id];
      delete s.comments[id];
      refreshToday(s, toLocalDate(now));
      return empty();
    }
    if (sub === 'sets' && method === 'POST') {
      const ex = EXERCISES.find((e) => e.id === b.exerciseId);
      const exercises = (detail.exercises ??= []);
      let group = exercises.find((e) => e.exerciseId === b.exerciseId);
      if (!group) {
        group = { exerciseId: String(b.exerciseId), name: ex?.name ?? '種目', bodyPart: ex?.bodyPart, sets: [] } as unknown as NonNullable<RecordDetailResponse['exercises']>[number];
        exercises.push(group);
      }
      const dup = group.sets.find((st) => st.id === b.id);
      const set = dup ?? { id: String(b.id), setNo: Number(b.setNo), weightKg: Number(b.weightKg), reps: Number(b.reps) };
      if (!dup) group.sets.push(set);
      refreshWorkoutSummary(item, detail);
      return json({ ...set, result: null, isPersonalBest: false });
    }
    if (sub === 'sets' && method === 'DELETE') {
      for (const e of detail.exercises ?? []) e.sets = e.sets.filter((st) => st.id !== subId);
      detail.exercises = (detail.exercises ?? []).filter((e) => e.sets.length > 0);
      refreshWorkoutSummary(item, detail);
      return empty();
    }
    if (sub === 'end' && method === 'POST') {
      detail.endedAt = now.toISOString();
      detail.active = false;
      return json(detail);
    }
    if (sub === 'memo' && method === 'PUT') {
      if ('note' in b) detail.note = (b.note as string | null) ?? undefined;
      if ('rpe' in b) detail.rpe = (b.rpe as number | null) ?? undefined;
      if ('caption' in b) {
        detail.caption = (b.caption as string | null) ?? undefined;
        if (detail.caption) item.caption = detail.caption;
        else delete item.caption;
      }
      return json({ note: detail.note ?? null, rpe: detail.rpe ?? null, caption: detail.caption ?? null });
    }
    // スタンプ
    if (sub === 'reactions' && method === 'POST') {
      const key = b.stampKey as FeedItem['stamps'][number]['stampKey'];
      const me = { id: s.me.id, name: s.me.name };
      const found = item.stamps.find((st) => st.stampKey === key);
      if (found) {
        found.count += 1;
        found.mine = String(b.id);
        found.by.push(me);
      } else {
        item.stamps.push({ stampKey: key, count: 1, mine: String(b.id), by: [me] });
      }
      return json({ id: String(b.id), recordId: id, stampKey: key }, 201);
    }
    if (sub === 'reactions' && method === 'DELETE') {
      const found = item.stamps.find((st) => st.mine === subId);
      if (found) {
        found.count -= 1;
        found.mine = null;
        found.by = found.by.filter((u) => u.id !== s.me.id);
        if (found.count <= 0) item.stamps = item.stamps.filter((st) => st !== found);
      }
      return empty();
    }
    // コメント
    if (sub === 'comments' && method === 'POST') {
      const comment = { id: String(b.id), recordId: id, body: String(b.body), createdAt: now.toISOString(), author: s.me };
      (s.comments[id] ??= []).push(comment);
      item.commentCount = s.comments[id].length;
      return json(comment, 201);
    }
  }

  const com = /^\/api\/comments\/([^/]+)$/.exec(path);
  if (com && method === 'DELETE') {
    for (const [rid, list] of Object.entries(s.comments)) {
      if (list.some((c) => c.id === com[1])) {
        s.comments[rid] = list.filter((c) => c.id !== com[1]);
        const item = feedItem(s, rid);
        if (item) item.commentCount = s.comments[rid].length;
      }
    }
    return empty();
  }

  // 体重・身長・キャラ・いつものメニュー
  const wt = /^\/api\/body\/weights\/([^/]+)$/.exec(path);
  if (wt && method === 'PUT') {
    state.weights[wt[1]] = Number(b.kg);
    return empty(200);
  }
  if (wt && method === 'DELETE') {
    delete state.weights[wt[1]];
    return empty();
  }
  if (path === '/api/body/height' && method === 'PUT') {
    state.heightCm = (b.heightCm as number | null) ?? null;
    return empty(200);
  }
  if (path === '/api/avatar' && method === 'PUT') {
    const avatar = b as unknown as DemoSample['me']['avatar'];
    s.me.avatar = avatar;
    for (const m of s.group.members) if (m.id === s.me.id) m.avatar = avatar;
    for (const f of s.feed) if (f.author.id === s.me.id) f.author = { ...f.author, avatar };
    return json(avatar);
  }
  if (path === '/api/routines' && method === 'POST') {
    const detail = s.details[String(b.recordId)];
    const routine = {
      id: `demo-routine-${state.routines.length + 1}-${Date.now()}`,
      name: String(b.name),
      createdAt: new Date().toISOString(),
      exercises: (detail?.exercises ?? []).map((e) => ({ exerciseId: e.exerciseId, name: e.name, bodyPart: e.bodyPart ?? 'chest', sets: e.sets.map((st) => ({ setNo: st.setNo, weightKg: st.weightKg, reps: st.reps })) })),
    } as unknown as RoutineResponse;
    state.routines.push(routine);
    return json(routine, 201);
  }
  const rt = /^\/api\/routines\/([^/]+)$/.exec(path);
  if (rt && method === 'DELETE') {
    state.routines = state.routines.filter((r) => r.id !== rt[1]);
    return empty();
  }
  return null;
}
