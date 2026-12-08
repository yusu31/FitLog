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
    expect((await get('/api/body')).status).toBe(404);
    expect(demoResponse('POST', new URL('/api/records', 'http://localhost'), NOW).status).toBe(204);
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
