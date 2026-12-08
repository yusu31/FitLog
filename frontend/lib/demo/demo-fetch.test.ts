import { setDemo } from '@/lib/demo-mode';
import { demoResponse, installDemoFetch } from './demo-fetch';
import { buildSample, mondayOf } from './sample';

const NOW = new Date('2026-12-09T03:00:00.000Z'); // 日本時間 12/9（水）12:00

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

  it('用意していない通信は 404、書き込みは受け取って終わり（204。本物には送らない）', async () => {
    expect((await get('/api/health')).status).toBe(404);
    expect(demoResponse('POST', new URL('/api/records', 'http://localhost'), NOW).status).toBe(204);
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
