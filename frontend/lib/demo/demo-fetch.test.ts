import { setDemo } from '@/lib/demo-mode';
import { demoResponse, installDemoFetch, resetDemoState } from './demo-fetch';
import { buildSample, mondayOf } from './sample';

const NOW = new Date('2026-12-09T03:00:00.000Z'); // 日本時間 12/9（水）12:00
beforeEach(() => resetDemoState());

describe('デモの見本データ（⑥ PR1）', () => {
  it('日付は今日から逆算して作り、いちばん新しい足跡は今日になる', () => {
    const s = buildSample(NOW, null);
    expect(s.feed[0].localDate).toBe('2026-12-09');
    expect(s.feed.every((f, i, a) => i === 0 || a[i - 1].recordedAt >= f.recordedAt)).toBe(true);
    expect(s.group.members).toHaveLength(5);
    expect(s.videos).toHaveLength(3);
  });

  it('要件で出さないもの（順位・連続日数・体重の公開）を含まない', () => {
    const text = JSON.stringify(buildSample(NOW, null));
    expect(text).not.toMatch(/順位|連続|ランキング|体重/);
  });

  it('自分の分は、端末に控えたログイン中の人の id・名前になる', () => {
    const s = buildSample(NOW, { id: 'u-real', name: 'ゆす' });
    expect(s.me.id).toBe('u-real');
    expect(s.feed.some((f) => f.author.id === 'u-real')).toBe(true);
  });

  it('週の月曜を出す', () => {
    expect(mondayOf('2026-12-09')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
  });
});

describe('demoResponse（見本の答え）', () => {
  const get = async (path: string) => {
    const res = demoResponse('GET', new URL(path, 'http://localhost'), NOW);
    return { status: res.status, body: await res.json() };
  };

  it('グループ・足跡・週・動画に見本を返す', async () => {
    expect((await get('/api/groups/current')).body.members).toHaveLength(5);
    expect((await get('/api/feed')).body.items.length).toBeGreaterThan(5);
    expect((await get('/api/week?date=2026-12-09')).body.days).toHaveLength(7);
    expect((await get('/api/videos/week')).body.items).toHaveLength(3);
    expect((await get('/api/videos/demo-video-bench/url')).body.url).toBe('/demo-videos/bench.mp4');
  });

  it('用意していない読み出しは 404、用意していない書き込みは受け取って終わり（204。本物には送らない）', async () => {
    expect((await get('/api/health')).status).toBe(404);
    expect(demoResponse('POST', new URL('/api/health', 'http://localhost'), NOW).status).toBe(204);
  });
});

describe('demoResponse（PR2: 記録・自分・メダル・詳細）', () => {
  const get = async (path: string) => {
    const res = demoResponse('GET', new URL(path, 'http://localhost'), NOW);
    return { status: res.status, body: await res.json() };
  };

  it('記録の一覧は種類・日で絞れる。詳細は自分の記録も仲間の記録も開ける', async () => {
    const all = (await get('/api/records')).body.items;
    expect(all.length).toBeGreaterThan(3);
    const runs = (await get('/api/records?kind=run')).body.items;
    expect(runs.every((r: { kind: string }) => r.kind === 'run')).toBe(true);
    const day = (await get(`/api/records?date=${all[0].localDate}`)).body.items;
    expect(day.every((r: { localDate: string }) => r.localDate === all[0].localDate)).toBe(true);
    expect((await get(`/api/records/${all[0].id}`)).status).toBe(200);
    expect((await get('/api/records/demo-feed-a2')).body.exercises[0].name).toBe('ベンチプレス'); // 仲間の記録
    expect((await get('/api/records/nothing')).status).toBe(404);
  });

  it('コメント・スタンプ一覧は、足跡のコメント数・スタンプと食い違わない', async () => {
    const feed = (await get('/api/feed')).body.items as { id: string; commentCount: number; stamps: unknown[] }[];
    for (const f of feed) {
      expect((await get(`/api/records/${f.id}/comments`)).body.items).toHaveLength(f.commentCount);
      expect((await get(`/api/records/${f.id}/reactions`)).body.items).toHaveLength(f.stamps.length);
    }
  });

  it('自分タブ: 統計（365日・12週・スタンプ13個）・ヒートマップ・体重・1RM・プロフィールがある', async () => {
    const stats = (await get('/api/me/stats?date=2026-12-09')).body;
    expect(stats.calendar).toHaveLength(365);
    expect(stats.weekly).toHaveLength(12);
    expect(stats.stamps).toHaveLength(13);
    expect(stats.stamps.some((s: { earned: boolean }) => s.earned)).toBe(true);
    // 取得日は本物の API と同じ「日付だけ」（時刻つきだと画面で 10/NaN になる）
    for (const st of stats.stamps as { earned: boolean; earnedAt: string | null }[]) {
      if (st.earned) expect(st.earnedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      else expect(st.earnedAt).toBeNull();
    }
    expect((await get('/api/me/heatmap?weekStart=2026-12-07')).body.parts).toHaveLength(7);
    expect((await get('/api/body')).body.weights.length).toBeGreaterThan(3);
    expect((await get('/api/body/one-rm')).body.items.length).toBeGreaterThan(0);
    expect((await get('/api/body/profile/demo-tanaka')).body.favoriteKind).toBe('run');
    expect((await get('/api/exercises')).body.length).toBeGreaterThan(5);
    expect((await get('/api/routines')).body.items).toHaveLength(1);
  });

  it('体重は自分の画面だけ。仲間の記録・プロフィールに体重は出ない', async () => {
    const text = JSON.stringify([(await get('/api/records/demo-feed-a2')).body, (await get('/api/body/profile/demo-sato')).body, (await get('/api/feed')).body]);
    expect(text).not.toMatch(/weightKg":6[0-9]\.|bmi|体重/);
  });
});

describe('デモの中で押したものが動く（PR3・⑦）', () => {
  const call = async (method: string, path: string, body?: unknown) => {
    const res = demoResponse(method, new URL(path, 'http://localhost'), NOW, body);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  const feedItem = async (id: string) => ((await call('GET', '/api/feed')).body.items as { id: string; stamps: { stampKey: string; count: number; mine: string | null }[]; commentCount: number }[]).find((f) => f.id === id)!;

  it('スタンプを押すと数が増え、外すと戻る（同じスタンプは自分の1回分）', async () => {
    const before = (await feedItem('demo-feed-a1')).stamps.find((x) => x.stampKey === 'fire');
    expect(before).toBeUndefined();
    expect((await call('POST', '/api/records/demo-feed-a1/reactions', { id: 'r1', stampKey: 'fire' })).status).toBe(201);
    const on = (await feedItem('demo-feed-a1')).stamps.find((x) => x.stampKey === 'fire');
    expect(on).toMatchObject({ count: 1, mine: 'r1' });
    await call('DELETE', '/api/records/demo-feed-a1/reactions/r1');
    expect((await feedItem('demo-feed-a1')).stamps.find((x) => x.stampKey === 'fire')).toBeUndefined();
  });

  it('コメントを送ると一覧と数が増え、消すと戻る', async () => {
    const n = (await feedItem('demo-feed-a1')).commentCount;
    await call('POST', '/api/records/demo-feed-a1/comments', { id: 'c1', body: 'いいね' });
    expect((await feedItem('demo-feed-a1')).commentCount).toBe(n + 1);
    expect((await call('GET', '/api/records/demo-feed-a1/comments')).body.items.at(-1).body).toBe('いいね');
    await call('DELETE', '/api/comments/c1');
    expect((await feedItem('demo-feed-a1')).commentCount).toBe(n);
  });

  it('記録を作って、セットを足して、終えて、消す。足跡・今日のようす・週の印に反映される', async () => {
    const rec = await call('POST', '/api/records', { id: 'new1', kind: 'workout', recordedAt: NOW.toISOString() });
    expect(rec.status).toBe(200);
    await call('POST', '/api/records/new1/sets', { id: 's1', exerciseId: 'demo-ex-ベンチプレス', setNo: 1, weightKg: 45, reps: 8 });
    const detail = (await call('GET', '/api/records/new1')).body;
    expect(detail.exercises[0]).toMatchObject({ name: 'ベンチプレス', sets: [{ weightKg: 45, reps: 8 }] });
    const item = await feedItem('new1');
    expect(item).toBeTruthy();
    const me = (await call('GET', '/api/groups/current')).body.members[0];
    expect(me.today).toBe('workout');
    expect((await call('GET', '/api/week?date=2026-12-09')).body.days.find((d: { date: string }) => d.date === '2026-12-09').status).toBe('rec');
    expect((await call('POST', '/api/records/new1/end')).body.endedAt).toBeTruthy();
    await call('DELETE', '/api/records/new1');
    expect((await call('GET', '/api/records/new1')).status).toBe(404);
  });

  it('体重を入れると自分の体重に出る。デモをやめる（リセット）と最初の見本に戻る', async () => {
    await call('PUT', '/api/body/weights/2026-12-09', { kg: 60.5 });
    expect((await call('GET', '/api/body')).body.latest).toEqual({ date: '2026-12-09', kg: 60.5 });
    resetDemoState();
    expect((await call('GET', '/api/body')).body.latest.kg).not.toBe(60.5);
  });

  it('いつものメニューを保存・削除できる', async () => {
    await call('POST', '/api/records', { id: 'new2', kind: 'workout', recordedAt: NOW.toISOString() });
    await call('POST', '/api/records/new2/sets', { id: 's2', exerciseId: 'demo-ex-スクワット', setNo: 1, weightKg: 50, reps: 10 });
    const r = await call('POST', '/api/routines', { name: '脚の日', recordId: 'new2' });
    expect(r.status).toBe(201);
    expect((await call('GET', '/api/routines')).body.items).toHaveLength(2);
    await call('DELETE', `/api/routines/${r.body.id}`);
    expect((await call('GET', '/api/routines')).body.items).toHaveLength(1);
  });
});

describe('installDemoFetch（fetch の包み）', () => {
  afterEach(() => {
    setDemo(false);
    vi.unstubAllGlobals();
  });

  it('デモ中だけ /api/* を見本に差し替え、ログインの確認（/api/auth/*）と別サイトは本物に通す', async () => {
    const base = vi.fn(async () => new Response('real', { status: 200 }));
    vi.stubGlobal('fetch', base);
    installDemoFetch();

    await fetch('/api/groups/current');
    expect(base).toHaveBeenCalledTimes(1); // デモでなければ本物

    setDemo(true);
    const demo = await fetch('/api/groups/current');
    expect(base).toHaveBeenCalledTimes(1); // 増えない＝本物に送っていない
    expect((await demo.json()).name).toBe('ゆるっと筋トレ部');

    await fetch('/api/auth/get-session');
    expect(base).toHaveBeenCalledTimes(2); // ログインの確認は本物

    await fetch('https://example.com/api/x');
    expect(base).toHaveBeenCalledTimes(3); // 別サイトは触らない
  });
});
