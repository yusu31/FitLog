import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FORBIDDEN_WORDS } from '@/lib/forbidden-words';
import { DEFAULT_PREFS, PREFS_KEY, savePrefs } from '@/lib/preferences';
import { toLocalDate } from '@/lib/shared/local-date';
import { STAMP_FLY_EVENT, type StampFlyDetail } from '@/lib/stamp-fly';
import { mediaState } from './feed-media';
import { FeedSection } from './feed-section';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: { user: { id: 'u1', name: 'わたし' } }, isPending: false }) },
}));

const AVATAR = { body: 'A', hair: 1, hairColor: 'brown', shirtColor: 'teal', pantsColor: 'navy' };
const HANAKO = { id: 'u2', name: 'はなこ', avatar: { ...AVATAR, shirtColor: 'coral' } };

const item = (over: Record<string, unknown>) => ({
  id: 'r1',
  kind: 'workout',
  recordedAt: '2026-11-02T10:10:00.000Z',
  localDate: toLocalDate(new Date()),
  author: HANAKO,
  exerciseNames: ['スクワット', 'ベンチプレス'],
  stamps: [],
  commentCount: 0,
  ...over,
});
const feed = (over: Record<string, unknown> = {}) => ({
  weekStart: '2026-11-02',
  items: [item({})],
  nextCursor: null,
  totals: { recordedUserCount: 4, totalVolumeKg: 12400, totalDistanceM: 18000 },
  ...over,
});

// 呼ばれた方法・パスで応答を返す偽物の fetch。パスの比べ方は「メソッド＋パス（? の前）」
type Reply = { status: number; body?: unknown };
let replies: Record<string, Reply[]> = {};
const calls: { method: string; url: string; body?: unknown }[] = [];

// 足跡を開くと「見た」（POST /feed/seen。F4）が必ず1回飛ぶ。ほかのテストではそれを除いて数える
const feedGets = () => calls.filter((c) => c.method === 'GET' && (c.url === '/api/feed' || c.url.startsWith('/api/feed?')));
const sentPosts = () => calls.filter((c) => c.method === 'POST' && c.url !== '/api/feed/seen');

beforeEach(() => {
  replies = { 'POST /api/feed/seen': [{ status: 204 }] };
  calls.length = 0;
  onlineManager.setOnline(true);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const queue = replies[`${method} ${url.split('?')[0]}`];
      if (!queue?.length) throw new Error(`想定外の呼び出し: ${method} ${url}`);
      const { status, body } = queue.length > 1 ? queue.shift()! : queue[0];
      return new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

const renderFeed = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedSection />
    </QueryClientProvider>,
  );
};

describe('FeedSection（S-20 の足跡・週の合計）', () => {
  it('今週（日本時間の今日を含む週）の足跡を取り、合計と足跡を出す', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    expect(await screen.findByText('4人が記録')).toBeInTheDocument();
    expect(screen.getByText('12,400kg')).toBeInTheDocument();
    expect(screen.getByText('18.0km')).toBeInTheDocument();
    expect(screen.getByText('はなこ')).toBeInTheDocument();
    expect(screen.getByText('スクワット')).toBeInTheDocument();
    expect(screen.getByText('ほか1種目')).toBeInTheDocument();
    expect(calls[0].url).not.toContain('weekStart'); // 全期間（D7-6）
  });

  it('あとから記録（late）の足跡は、時刻を出さず「あとから記録」の札を出す。ふつうの足跡は時刻を出す（F-21）', async () => {
    replies['GET /api/feed'] = [
      {
        status: 200,
        body: feed({ items: [item({ id: 'r1', late: true }), item({ id: 'r2', recordedAt: '2026-11-02T10:10:00.000Z' })] }),
      },
    ];
    renderFeed();
    await screen.findByText('4人が記録');
    expect(screen.getAllByText('あとから記録')).toHaveLength(1);
    expect(screen.getAllByText(/19:10/)).toHaveLength(1); // 日本時間。late の足跡には時刻が無い
  });

  it('筋トレの足跡には「くわしく見る」があり、書いた人の userId を付けて詳細へ（メニューのコピーの入口。F-24）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ id: 'r1' })] }) }];
    renderFeed();
    await screen.findByText('4人が記録');
    const link = screen.getByRole('link', { name: 'くわしく見る' });
    expect(link.getAttribute('href')).toMatch(/^\/record-detail\?id=r1&by=.+/);
  });

  it('順位・連続日数・禁止語を出さない', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await screen.findByText('4人が記録');
    const text = document.body.textContent ?? '';
    for (const word of ['順位', '連続', ...FORBIDDEN_WORDS]) expect(text).not.toContain(word);
  });

  it('足跡が0件（空）なら一言を出し、合計は0人の一言になる', async () => {
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ items: [], totals: { recordedUserCount: 0, totalVolumeKg: 0, totalDistanceM: 0 } }) },
    ];
    renderFeed();
    expect(await screen.findByText('足跡は まだないよ。最初の1つを どうぞ')).toBeInTheDocument();
    expect(screen.getByText('今週は まだ だれも記録していないよ')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '足跡' })).not.toBeInTheDocument();
  });

  it('今週の足跡（おやすみだけ）が並ぶときは、合計が0人でも「だれも記録していない」を出さない。先週より前だけなら出す（#438）', async () => {
    const totals = { recordedUserCount: 0, totalVolumeKg: 0, totalDistanceM: 0 };
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ kind: 'rest', exerciseNames: [] })], totals }) }];
    const first = renderFeed();
    await screen.findByText('はなこ');
    expect(screen.queryByText('今週は まだ だれも記録していないよ')).not.toBeInTheDocument();
    first.unmount();
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ localDate: '2026-01-05' })], totals }) }];
    renderFeed();
    expect(await screen.findByText('今週は まだ だれも記録していないよ')).toBeInTheDocument();
  });

  it('読み込みに失敗したら、画面に出せる文言を出す（内部の事情は出さない）', async () => {
    replies['GET /api/feed'] = [{ status: 500, body: { code: 'INTERNAL', message: 'stack trace' } }];
    renderFeed();
    expect(await screen.findByRole('alert')).toHaveTextContent('足跡を読み込めませんでした。電波の良い所で開き直してください');
    expect(document.body.textContent).not.toContain('stack trace');
  });

  it('ランは距離つき、休みは「おやすみ」を出す', async () => {
    replies['GET /api/feed'] = [
      {
        status: 200,
        body: feed({
          items: [
            item({ id: 'r2', kind: 'run', exerciseNames: [], run: { distanceM: 5200, durationS: 1800 } }),
            item({ id: 'r3', kind: 'rest', exerciseNames: [] }),
          ],
        }),
      },
    ];
    renderFeed();
    expect(await screen.findByText('ラン')).toBeInTheDocument();
    expect(screen.getByText('5.2km・30:00・5:46/km')).toBeInTheDocument();
    expect(screen.getByText('おやすみ')).toBeInTheDocument();
  });

  it('続きがあるときだけ「もっと見る」を出し、押すと nextCursor を渡して次の20件を足す', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ nextCursor: 'c1' }) },
      { status: 200, body: feed({ items: [item({ id: 'r9', author: { ...HANAKO, name: 'じろう' }, exerciseNames: ['ラット'] })], nextCursor: null }) },
    ];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'もっと見る' }));
    expect(await screen.findByText('じろう')).toBeInTheDocument();
    expect(screen.getByText('はなこ')).toBeInTheDocument();
    expect(feedGets()[1].url).toContain('cursor=c1');
    expect(screen.queryByRole('button', { name: 'もっと見る' })).not.toBeInTheDocument();
  });

  it('続きがなければ「もっと見る」は出ない', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await screen.findByText('4人が記録');
    expect(screen.queryByRole('button', { name: 'もっと見る' })).not.toBeInTheDocument();
  });
});

describe('スタンプ', () => {
  it('筋トレ・ランは4種、休みは2種だけが並ぶ', async () => {
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ items: [item({ id: 'r1' }), item({ id: 'r3', kind: 'rest', exerciseNames: [] })] }) },
    ];
    renderFeed();
    const lists = await screen.findAllByRole('list', { name: /へのスタンプ$/ });
    expect(within(lists[0]).getAllByRole('button').map((b) => b.textContent)).toEqual(['👍', '🔥', '👏', '❤️', '☺＋']);
    expect(within(lists[1]).getAllByRole('button').map((b) => b.textContent)).toEqual(['😌', '👋', '☺＋']);
  });

  it('付いた数を出し、自分が付けたものは押された状態で表す', async () => {
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ items: [item({ stamps: [{ stampKey: 'nice', count: 2, mine: 'x1', by: [] }, { stampKey: 'fire', count: 1, mine: null, by: [] }] })] }) },
    ];
    renderFeed();
    const nice = await screen.findByRole('button', { name: 'ナイス 2' });
    expect(nice).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'すごい 1' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'おつかれ' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('P5 N3: 自分の足跡の「くわしく見る」は自分用の詳細（from=me）へ。仲間の足跡は by 付きのまま', async () => {
    const ME = { id: 'u1', name: 'わたし', avatar: HANAKO.avatar };
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ id: 'mine1', author: ME }), item({ id: 'th1' })] }) }];
    renderFeed();
    await screen.findAllByRole('link', { name: 'くわしく見る' });
    const hrefs = screen.getAllByRole('link', { name: 'くわしく見る' }).map((l) => l.getAttribute('href'));
    // 02-10 R-NAV-2: タイムラインはホームにあるので、どちらも「＜」でホームへ戻る
    expect(hrefs).toContain('/record-detail?id=mine1&from=me&back=home');
    expect(hrefs).toContain('/record-detail?id=th1&by=u2&back=home');
  });

  it('U11: 自分の足跡には押すボタンを出さず、もらった分だけ数つきで出す', async () => {
    const ME = { id: 'u1', name: 'わたし', avatar: HANAKO.avatar };
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ items: [item({ author: ME, stamps: [{ stampKey: 'nice', count: 2, mine: null, by: [] }] })] }) },
    ];
    renderFeed();
    const list = await screen.findByRole('list', { name: /へのスタンプ$/ });
    expect(within(list).getByRole('img', { name: 'ナイス 2' })).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: /ナイス|すごい|おつかれ/ })).not.toBeInTheDocument();
  });

  it('押すと POST /records/{id}/reactions へ id とスタンプのキーを送り、足跡を取り直す', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [
      { status: 200, body: feed() },
      { status: 200, body: feed({ items: [item({ stamps: [{ stampKey: 'clap', count: 1, mine: 'rx', by: [] }] })] }) },
    ];
    replies['POST /api/records/r1/reactions'] = [{ status: 201, body: { id: 'rx', recordId: 'r1', stampKey: 'clap' } }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'おつかれ' }));
    expect(await screen.findByRole('button', { name: 'おつかれ 1' })).toHaveAttribute('aria-pressed', 'true');
    const post = sentPosts()[0];
    expect(post.body).toMatchObject({ stampKey: 'clap' });
    expect((post.body as { id: string }).id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('S5: 押した瞬間に数と「付いた」が変わる（サーバーの返事を待たない）。失敗したら元に戻る', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    let rejectPost: (e: Error) => void = () => {};
    const base = globalThis.fetch as unknown as (url: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) =>
        init?.method === 'POST' && url === '/api/records/r1/reactions' ? new Promise<Response>((_, rej) => (rejectPost = rej)) : base(url, init),
      ),
    );
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'おつかれ' }));
    // 返事はまだ来ていないのに、もう「おつかれ 1」で押した状態
    expect(screen.getByRole('button', { name: 'おつかれ 1' })).toHaveAttribute('aria-pressed', 'true');
    rejectPost(new Error('offline'));
    expect(await screen.findByRole('button', { name: 'おつかれ' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('付けたときだけ、押したボタンの位置から「人の顔へ飛ぶ」合図を出す。外すときは出さない（③B）', async () => {
    const user = userEvent.setup();
    const heard: StampFlyDetail[] = [];
    const onFly = (e: Event) => heard.push((e as CustomEvent<StampFlyDetail>).detail);
    window.addEventListener(STAMP_FLY_EVENT, onFly);
    try {
      replies['GET /api/feed'] = [{ status: 200, body: feed() }, { status: 200, body: feed() }];
      replies['POST /api/records/r1/reactions'] = [{ status: 201, body: { id: 'rx', recordId: 'r1', stampKey: 'clap' } }];
      renderFeed();
      await user.click(await screen.findByRole('button', { name: 'おつかれ' }));
      expect(heard).toHaveLength(1);
      expect(heard[0]).toMatchObject({ emoji: '👏', from: { x: expect.any(Number), y: expect.any(Number) } });
    } finally {
      window.removeEventListener(STAMP_FLY_EVENT, onFly);
    }
  });

  it('自分が付けているスタンプを押すと、DELETE /records/{id}/reactions/{reactionId} で外す', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ items: [item({ stamps: [{ stampKey: 'nice', count: 1, mine: 'x1', by: [] }] })] }) },
      { status: 200, body: feed() },
    ];
    replies['DELETE /api/records/r1/reactions/x1'] = [{ status: 204 }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'ナイス 1' }));
    expect(await screen.findByRole('button', { name: 'ナイス' })).toHaveAttribute('aria-pressed', 'false');
    expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/records/r1/reactions/x1')).toBe(true);
  });

  it('送れなかったら、日本語の文言を出す（API の message は出さず、内部の事情を出さない）', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    replies['POST /api/records/r1/reactions'] = [{ status: 500, body: { code: 'INTERNAL', message: 'db down' } }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'ナイス' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('スタンプを送れませんでした。少し待って、もう一度お試しください');
    expect(document.body.textContent).not.toContain('db down');
  });

  it('電波がないときは押せず、理由を一言出す', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await screen.findByRole('button', { name: 'ナイス' });
    onlineManager.setOnline(false);
    await waitFor(() => expect(screen.getByRole('button', { name: 'ナイス' })).toBeDisabled());
    expect(screen.getByText('電波があるときだけ スタンプとコメントを付けられます')).toBeInTheDocument();
  });
});

describe('コメント', () => {
  it('コメントの数をボタンに出す（0件は数なし）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ id: 'r1', commentCount: 3 }), item({ id: 'r2' })] }) }];
    renderFeed();
    expect(await screen.findByRole('button', { name: 'コメント 3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'コメント' })).toBeInTheDocument();
  });

  it('⑨: コメント欄は自由入力だけ。定型のボタンは無い（スタンプと重なるので消した）', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'コメント' }));
    expect(screen.queryByRole('list', { name: '定型コメント' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ナイス！|いい調子！|さすが！|今度いっしょにやろう/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText('自由に書く（50字まで）')).toBeInTheDocument();
  });

  it('自由入力: 50字ちょうどは送れて、入力欄は空になる', async () => {
    const user = userEvent.setup();
    const body = 'あ'.repeat(50);
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    replies['POST /api/records/r1/comments'] = [{ status: 201, body: { id: 'c1', recordId: 'r1', body, createdAt: '2026-11-02T10:11:00.000Z', author: HANAKO } }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'コメント' }));
    const input = screen.getByLabelText('自由に書く（50字まで）');
    await user.type(input, body);
    await user.click(screen.getByRole('button', { name: '送る' }));
    await screen.findByText('コメントを送ったよ');
    expect(sentPosts()[0].body).toMatchObject({ body });
    expect(input).toHaveValue('');
  });

  it('自由入力: 空白だけ（境界の外）は送らず、1〜50字の案内を出す', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'コメント' }));
    await user.type(screen.getByLabelText('自由に書く（50字まで）'), '   ');
    await user.click(screen.getByRole('button', { name: '送る' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('コメントは1〜50字で入れてください');
    expect(sentPosts()).toHaveLength(0);
  });

  it('入力欄は 51 字目を受け付けない（maxLength=50）', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'コメント' }));
    expect(screen.getByLabelText('自由に書く（50字まで）')).toHaveAttribute('maxlength', '50');
  });

  it('送れなかったら日本語の文言。入力は残る', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    replies['POST /api/records/r1/comments'] = [{ status: 500, body: { message: 'boom' } }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'コメント' }));
    const input = screen.getByLabelText('自由に書く（50字まで）');
    await user.type(input, 'がんばって');
    await user.click(screen.getByRole('button', { name: '送る' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('コメントを送れませんでした。少し待って、もう一度お試しください');
    expect(input).toHaveValue('がんばって');
  });

  it('電波がないときは送るボタンも押せない', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'コメント' }));
    onlineManager.setOnline(false);
    await waitFor(() => expect(screen.getByRole('button', { name: '送る' })).toBeDisabled());
  });
});

// 新着の印（F4）。足跡の最初のページが読めたら「見た」を1回だけ送る。新着の足跡には NEW の札
describe('新着の印', () => {
  it('新着（isNew）の足跡にだけ「新着」の札を出す', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ id: 'r1', isNew: true }), item({ id: 'r2' })] }) }];
    replies['POST /api/feed/seen'] = [{ status: 204 }];
    renderFeed();
    const list = await screen.findByRole('list', { name: '足跡' });
    const items = within(list).getAllByRole('listitem').filter((li) => li.parentElement === list);
    expect(within(items[0]).getByText('新着')).toBeInTheDocument();
    expect(within(items[1]).queryByText('新着')).not.toBeInTheDocument();
  });

  it('足跡が読めたら POST /feed/seen を1回だけ送る（もっと見るで続きを読んでも増えない）', async () => {
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ nextCursor: 'c1' }) },
      { status: 200, body: feed({ items: [item({ id: 'r9' })], nextCursor: null }) },
    ];
    replies['POST /api/feed/seen'] = [{ status: 204 }];
    renderFeed();
    await userEvent.click(await screen.findByRole('button', { name: 'もっと見る' }));
    await waitFor(() => expect(feedGets().length).toBe(2));
    expect(calls.filter((c) => c.method === 'POST' && c.url === '/api/feed/seen')).toHaveLength(1);
  });

  it('読み込みに失敗したら「見た」は送らない', async () => {
    replies['GET /api/feed'] = [{ status: 500, body: {} }];
    renderFeed();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(calls.some((c) => c.url === '/api/feed/seen')).toBe(false);
  });
});

// B05: 仲間タブの分かりにくさ（A04-1,2,3,4,6,8,10,12,13 / V-02,V-03）
describe('B05 仲間タブの改善', () => {
  it('⑭-3: スタンプは絵と数だけ。名前は読み上げ（aria-label）とマウスの吹き出し（title）に置く', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    const button = await screen.findByRole('button', { name: 'おつかれ' });
    expect(button.textContent).toBe('👏');
    expect(button).toHaveAttribute('title', 'おつかれ');
  });

  it('⑭-3: 「☺＋」で選ぶ枠が開き、よく使う4つ以外（💪など）を選んで付けられる。枠は選ぶと閉じる', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }, { status: 200, body: feed() }];
    replies['POST /api/records/r1/reactions'] = [{ status: 201, body: { id: 'rx', recordId: 'r1', stampKey: 'strong' } }];
    renderFeed();
    const add = await screen.findByRole('button', { name: 'スタンプを選ぶ' });
    expect(add).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'つよい' })).not.toBeInTheDocument();
    await user.click(add);
    expect(add).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'つよい' }));
    await waitFor(() => expect(screen.queryByRole('list', { name: 'スタンプを選ぶ' })).not.toBeInTheDocument());
    expect(await screen.findByRole('button', { name: 'つよい 1' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('⑭-3: 誰かが付けたよく使う4つ以外のスタンプは、行に足される。押した人の名前は title に出る', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ stamps: [{ stampKey: 'strong', count: 1, mine: null, by: [{ id: 'u9', name: 'すずき' }] }] })] }) }];
    renderFeed();
    const strong = await screen.findByRole('button', { name: 'つよい 1' });
    expect(strong).toHaveAttribute('title', 'つよい すずき');
    expect(screen.queryByRole('button', { name: 'いっしょにやろう' })).not.toBeInTheDocument();
  });

  it('A04-2: 押すと「送ったよ」、もう一度押すと取り消せて「取り消したよ」。押した状態の案内も出る', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [
      { status: 200, body: feed() },
      { status: 200, body: feed({ items: [item({ stamps: [{ stampKey: 'clap', count: 1, mine: 'rx', by: [] }] })] }) },
      { status: 200, body: feed() },
    ];
    replies['POST /api/records/r1/reactions'] = [{ status: 201, body: { id: 'rx', recordId: 'r1', stampKey: 'clap' } }];
    replies['DELETE /api/records/r1/reactions/rx'] = [{ status: 204 }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'おつかれ' }));
    expect(await screen.findByText('スタンプを送ったよ')).toBeInTheDocument();
    expect(screen.getByText('もう一度押すと取り消せます')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'おつかれ 1' }));
    expect(await screen.findByText('スタンプを取り消したよ')).toBeInTheDocument();
  });

  it('A04-3: 送ったコメントの文面が一覧に残る', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    replies['POST /api/records/r1/comments'] = [{ status: 201, body: { id: 'c1', recordId: 'r1', body: 'ナイス！', createdAt: '2026-11-02T10:11:00.000Z', author: HANAKO } }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'コメント' }));
    await user.type(screen.getByLabelText('自由に書く（50字まで）'), 'ナイス！');
    await user.click(screen.getByRole('button', { name: '送る' }));
    const sent = await screen.findByRole('list', { name: '送ったコメント' });
    expect(within(sent).getByText('ナイス！')).toBeInTheDocument();
  });

  it('A04-4: コメントはシート（dialog）で開き、開いている間は body がスクロールしない。Escape で閉じ、閉じたら元のボタンにフォーカスが戻る', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    const opener = await screen.findByRole('button', { name: 'コメント' });
    await user.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'コメント' });
    expect(within(dialog).getByTestId('comment-quote')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '閉じる' })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(opener).toHaveFocus();
  });

  it('A04-4: 「閉じる」と、うしろの暗い所（backdrop）を押しても閉じる', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    const opener = await screen.findByRole('button', { name: 'コメント' });
    await user.click(opener);
    await user.click(within(await screen.findByRole('dialog', { name: 'コメント' })).getByRole('button', { name: '閉じる' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(opener);
    await user.click(await screen.findByTestId('comment-backdrop'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('#721: 中央に出すのは pc:（スマホ表示では効かない判定）だけ。幅だけの sm: は使わない', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await user.click(await screen.findByRole('button', { name: 'コメント' }));
    const dialog = await screen.findByRole('dialog', { name: 'コメント' });
    expect(dialog.className).toContain('pc:rounded-3xl');
    expect(dialog.parentElement?.className).toContain('pc:items-center');
    expect(dialog.parentElement?.innerHTML).not.toMatch(/\bsm:/);
  });

  it('A04-8/V-02: 新着の札は触ると外れ、文字は紺（白字×コーラルにしない）', async () => {
    const user = userEvent.setup();
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ id: 'r1', isNew: true })] }) }];
    renderFeed();
    const tag = await screen.findByText('新着');
    expect(tag.className).toContain('text-fg');
    expect(tag.className).not.toContain('text-white');
    await user.click(screen.getByRole('button', { name: 'コメント' }));
    expect(screen.queryByText('新着')).not.toBeInTheDocument();
  });

  it('A04-8: 新着の札は、画面に見えて少し経つと外れる（見えていない間は残る）', async () => {
    // jsdom に IntersectionObserver は無いので、見えた・見えなくなったを自分で知らせる偽物に差し替える
    const observers: Array<(entries: Array<{ isIntersecting: boolean }>) => void> = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
          observers.push(cb);
        }
        observe() {}
        disconnect() {}
      },
    );
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ id: 'r1', isNew: true })] }) }];
    renderFeed();
    await screen.findByText('新着');
    await waitFor(() => expect(observers.length).toBeGreaterThan(0));
    // 見えたあと、すぐに見えなくなれば残る（通り過ぎただけ）
    observers.forEach((cb) => cb([{ isIntersecting: true }]));
    observers.forEach((cb) => cb([{ isIntersecting: false }]));
    await new Promise((r) => setTimeout(r, 1700));
    expect(screen.getByText('新着')).toBeInTheDocument();
    // 見えたまま少し経てば外れる
    observers.forEach((cb) => cb([{ isIntersecting: true }]));
    await waitFor(() => expect(screen.queryByText('新着')).not.toBeInTheDocument(), { timeout: 3000 });
    vi.unstubAllGlobals();
  });

  it('A04-2: スタンプの下に、だれが押したかを出す（自分は「あなた」・自分の足跡ではもらった名前）', async () => {
    const stamps = [
      { stampKey: 'nice', count: 2, mine: 'x1', by: [{ id: 'u2', name: 'はなこ' }, { id: 'u1', name: 'わたし' }] },
      { stampKey: 'fire', count: 1, mine: null, by: [{ id: 'u3', name: 'たろう' }] },
    ];
    const ME = { id: 'u1', name: 'わたし', avatar: HANAKO.avatar };
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ id: 'r1', stamps }), item({ id: 'r2', author: ME, stamps: [stamps[1]] })] }) }];
    renderFeed();
    const who = await screen.findAllByTestId('stamp-who');
    expect(who).toHaveLength(2);
    expect(who[0]).toHaveTextContent('ナイス はなこ・あなた');
    expect(who[0]).toHaveTextContent('すごい たろう');
    expect(who[1]).toHaveTextContent('すごい たろう');
  });

  it('A04-2: スタンプが付いていない足跡には、押した人の行を出さない', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await screen.findByRole('button', { name: 'ナイス' });
    expect(screen.queryByTestId('stamp-who')).not.toBeInTheDocument();
  });

  it('⑭-3: だれが押したかの行は見えなくする（読み上げ用に残す）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ stamps: [{ stampKey: 'nice', count: 1, mine: null, by: [{ id: 'u3', name: 'たろう' }] }] })] }) }];
    renderFeed();
    expect(await screen.findByTestId('stamp-who')).toHaveClass('sr-only');
  });

  it('V-03: 押した状態の文字は濃いティール（4.5:1 以上）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ stamps: [{ stampKey: 'clap', count: 1, mine: 'rx', by: [] }] })] }) }];
    renderFeed();
    const button = await screen.findByRole('button', { name: 'おつかれ 1' });
    expect(button.className).toContain('text-brand');
  });

  it('A04-10: 足跡に種目のアイコンが付く（筋トレ・ラン・休み）', async () => {
    replies['GET /api/feed'] = [
      {
        status: 200,
        body: feed({
          items: [
            item({ id: 'a' }),
            item({ id: 'b', kind: 'run', exerciseNames: [], run: { distanceM: 5000, durationS: 1800 } }),
            item({ id: 'c', kind: 'rest', exerciseNames: [] }),
          ],
        }),
      },
    ];
    const { container } = renderFeed();
    await screen.findByText('4人が記録');
    expect(container.querySelectorAll('[data-testid="kind-icon"]')).toHaveLength(3);
  });

  it('A04-12: ランの足跡にも「くわしく見る」がある。休みにはない', async () => {
    replies['GET /api/feed'] = [
      {
        status: 200,
        body: feed({
          items: [
            item({ id: 'run1', kind: 'run', exerciseNames: [], run: { distanceM: 5000, durationS: 1800 } }),
            item({ id: 'rest1', kind: 'rest', exerciseNames: [] }),
          ],
        }),
      },
    ];
    renderFeed();
    await screen.findByText('4人が記録');
    const links = screen.getAllByRole('link', { name: 'くわしく見る' });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toMatch(/^\/record-detail\?id=run1&by=/);
  });

  it('D7-6: 週の区切りなしで全期間を出す（古い日の足跡も最初から並ぶ）。weekStart は付けない', async () => {
    replies['GET /api/feed'] = [
      {
        status: 200,
        body: feed({ items: [item({ id: 't1' }), item({ id: 'o1', localDate: '2020-01-01', exerciseNames: ['デッドリフト'] })] }),
      },
    ];
    renderFeed();
    await screen.findByText('スクワット');
    expect(screen.getByText('デッドリフト')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /前の日の足跡を見る/ })).not.toBeInTheDocument();
    expect(calls[0].url).not.toContain('weekStart');
  });

  it('D7-6: 週が変わるところにだけ小さな区切りを入れる（今週→先週→もっと前）', async () => {
    const lastWeek = toLocalDate(new Date(Date.now() - 7 * 86400_000)); // 7日前は、どの曜日でも必ず先週（8日前は月曜に先々週になる）
    const older = toLocalDate(new Date(Date.now() - 22 * 86400_000));
    replies['GET /api/feed'] = [
      {
        status: 200,
        body: feed({ items: [item({ id: 't1' }), item({ id: 'l1', localDate: lastWeek, exerciseNames: ['デッドリフト'] }), item({ id: 'o1', localDate: older, exerciseNames: ['ベンチプレス'] })] }),
      },
    ];
    renderFeed();
    await screen.findByText('スクワット');
    const seps = screen.getAllByRole('separator');
    expect(seps).toHaveLength(2);
    expect(seps[0]).toHaveAccessibleName('先週');
    expect(seps[1]).toHaveAccessibleName(/\d+\/\d+の週/);
    // 区切りは足跡どうしの間（今週の足跡の後ろ・先週の足跡の前）に入る
    const list = screen.getByRole('list', { name: '足跡' });
    expect(list.children[1]).toBe(seps[0]);
    expect(list.children).toHaveLength(5);
  });

  it('D7-6: 今週の足跡だけなら区切りは出ない', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ id: 't1' }), item({ id: 't2', exerciseNames: ['デッドリフト'] })] }) }];
    renderFeed();
    await screen.findByText('スクワット');
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
  });

  it('D7-6: 区切りは続きのページをまたいでも入る（前のページの最後の足跡と比べる）', async () => {
    const lastWeek = toLocalDate(new Date(Date.now() - 7 * 86400_000)); // 7日前は、どの曜日でも必ず先週（8日前は月曜に先々週になる）
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ nextCursor: 'CUR2' }) },
      { status: 200, body: feed({ items: [item({ id: 'p2', localDate: lastWeek, exerciseNames: ['デッドリフト'] })], nextCursor: null }) },
    ];
    renderFeed();
    await screen.findByText('スクワット');
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'もっと見る' }));
    expect(await screen.findByRole('separator')).toHaveAccessibleName('先週');
  });

  it('D7-6: 下までスクロールすると（印が画面に入ると）自動で続きを読む', async () => {
    let fire: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
          fire = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    replies['GET /api/feed'] = [
      { status: 200, body: feed({ nextCursor: 'CUR2' }) },
      { status: 200, body: feed({ items: [item({ id: 'p2', exerciseNames: ['デッドリフト'] })], nextCursor: null }) },
    ];
    renderFeed();
    await screen.findByText('スクワット');
    await waitFor(() => expect(fire).toBeDefined());
    fire!([{ isIntersecting: true }]);
    expect(await screen.findByText('デッドリフト')).toBeInTheDocument();
    expect(feedGets()[1].url).toContain('cursor=CUR2');
  });
});

describe('足跡カードの動画（BeReal 風。D7-6 PR-2）', () => {
  const week = (unlocked: boolean) => ({ status: 200, body: { weekStart: '2026-11-16', unlocked, items: [] } });
  const future = new Date(Date.now() + 3 * 86400_000).toISOString();
  const past = new Date(Date.now() - 86400_000).toISOString();
  const videoItem = (over: Record<string, unknown> = {}) => item({ hasVideo: true, videoId: 'v1', videoVisibleUntil: future, ...over });

  it('今週自分も撮っていれば、仲間の動画も縦の枠に出る。角に数字の札（種目名）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [videoItem()] }) }];
    replies['GET /api/videos/week'] = [week(true)];
    replies['GET /api/videos/v1/url'] = [{ status: 200, body: { url: 'https://s3.example/videos/v1?sig=x', expiresInSeconds: 300 } }];
    renderFeed();
    const media = await screen.findByTestId('feed-media');
    // PR 5: 種目と数字は動画の上の帯へ移した（動画には重ねない）
    expect(within(media).queryByTestId('number-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('feed-band')).toHaveTextContent('スクワット');
    expect(await within(media).findByRole('button', { name: 'はなこのスクワットの動画を再生する' })).toBeInTheDocument();
  });

  // L9: 動画だと一目で分かるように、止まっているときはカードの真ん中に大きな再生マークと「2秒動画」の札
  it('L9: 見られる動画は、真ん中に大きな再生マークと「2秒動画」の札が出る。再生中はマークが消える（札は残る）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [videoItem()] }) }];
    replies['GET /api/videos/week'] = [week(true)];
    replies['GET /api/videos/v1/url'] = [{ status: 200, body: { url: 'https://s3.example/videos/v1?sig=x', expiresInSeconds: 300 } }];
    renderFeed();
    const media = await screen.findByTestId('feed-media');
    await within(media).findByRole('button', { name: 'はなこのスクワットの動画を再生する' });
    const mark = within(media).getByTestId('play-mark');
    expect(mark).toHaveClass('top-1/2', 'left-1/2', 'size-16');
    expect(within(media).getByTestId('video-tag')).toHaveTextContent('2秒動画');
    fireEvent.play(media.querySelector('video')!);
    expect(within(media).queryByTestId('play-mark')).not.toBeInTheDocument();
    expect(within(media).getByTestId('video-tag')).toBeInTheDocument();
  });

  it('L9: 見られない動画（鍵）には再生マークも「2秒動画」の札も出さない', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [videoItem()] }) }];
    replies['GET /api/videos/week'] = [week(false)];
    renderFeed();
    const media = await screen.findByTestId('feed-media');
    await within(media).findByRole('img');
    expect(within(media).queryByTestId('play-mark')).not.toBeInTheDocument();
    expect(within(media).queryByTestId('video-tag')).not.toBeInTheDocument();
  });

  it('設定で自動再生をオンにすると、動画に autoplay が付く（はじめは付かない）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [videoItem()] }) }];
    replies['GET /api/videos/week'] = [week(true)];
    replies['GET /api/videos/v1/url'] = [{ status: 200, body: { url: 'https://s3.example/videos/v1?sig=x', expiresInSeconds: 300 } }];
    savePrefs({ ...DEFAULT_PREFS, autoplayVideo: true });
    try {
      renderFeed();
      const media = await screen.findByTestId('feed-media');
      await within(media).findByRole('button', { name: 'はなこのスクワットの動画を再生する' });
      expect(media.querySelector('video')).toHaveProperty('autoplay', true);
    } finally {
      localStorage.removeItem(PREFS_KEY);
      savePrefs(DEFAULT_PREFS);
      localStorage.removeItem(PREFS_KEY);
    }
  });

  it('今週まだ撮っていないとき、仲間の動画はぼかして「1本撮ると見られます」。動画の URL は取りに行かない', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [videoItem()] }) }];
    replies['GET /api/videos/week'] = [week(false)];
    renderFeed();
    expect(await screen.findByRole('img', { name: 'はなこのスクワットの動画: 1本撮ると 見られます' })).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/url'))).toBe(false);
  });

  it('見られる期限が過ぎた仲間の動画は、期間が過ぎたことだけ伝える（URL は取りに行かない）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [videoItem({ videoVisibleUntil: past })] }) }];
    replies['GET /api/videos/week'] = [week(true)];
    renderFeed();
    expect(await screen.findByRole('img', { name: 'はなこのスクワットの動画: 見られる期間が過ぎました' })).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/url'))).toBe(false);
  });

  it('動画が無い筋トレの足跡は、一番重いセットと使った部位の体の図を出す（D7-6）', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ topSet: { exerciseName: 'ベンチプレス', weightKg: 42.5, reps: 8 }, bodyParts: ['chest', 'legs'] })] }) }];
    renderFeed();
    const face = await screen.findByTestId('feed-top-set');
    expect(face).toHaveTextContent('ベンチプレス42.5kg × 8');
    expect(within(face).getByRole('img', { name: '使った部位: 胸・脚' })).toBeInTheDocument();
  });

  it('動画が無い足跡には縦の枠を出さず、数字の札だけ', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await screen.findByText('スクワット');
    expect(screen.queryByTestId('feed-media')).not.toBeInTheDocument();
    expect(screen.getByTestId('number-badge')).toHaveTextContent('ほか1種目');
    expect(calls.some((c) => c.url === '/api/videos/week')).toBe(false);
  });

  // PR 5: 達成のチップ（自己ベスト・節目・スタンプ）は帯に出る。休み・投稿には出さない
  it('達成チップ: 自己ベスト・節目・その日に取ったスタンプが帯に出る', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ personalBestExercises: ['スクワット'], milestoneDay: 30, earnedStamps: ['days-30'] })] }) }];
    renderFeed();
    const band = await screen.findByTestId('feed-band');
    const chips = within(band).getAllByTestId('achievement-chip').map((c) => c.textContent);
    expect(chips).toEqual(['自己ベスト スクワット', '30回目', '記録30日']);
  });

  it('達成が無い日の帯には、チップを出さない', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed() }];
    renderFeed();
    await screen.findByTestId('feed-band');
    expect(screen.queryByTestId('achievement-chip')).not.toBeInTheDocument();
  });

  it('仲間の投稿には「くわしく見る」を出さない。同じ4つのスタンプは出る', async () => {
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ kind: 'post', exerciseNames: [], caption: 'ジム着いた' })] }) }];
    renderFeed();
    await screen.findByText('ジム着いた');
    expect(screen.queryByRole('link', { name: 'くわしく見る' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ナイス' })).toBeInTheDocument();
  });

  it('押した人の顔と人数が出る（同じ人が複数のスタンプを押しても1人）', async () => {
    const stamps = [
      { stampKey: 'nice', count: 2, mine: null, by: [{ id: 'u3', name: 'じろう' }, { id: 'u4', name: 'さぶろう' }] },
      { stampKey: 'fire', count: 1, mine: null, by: [{ id: 'u3', name: 'じろう' }] },
    ];
    replies['GET /api/feed'] = [{ status: 200, body: feed({ items: [item({ stamps })] }) }];
    renderFeed();
    const faces = await screen.findByTestId('reaction-faces');
    expect(faces).toHaveAttribute('aria-label', '2人が反応');
    expect(within(faces).getAllByTestId('avatar')).toHaveLength(2);
  });
});

describe('mediaState（動画の見え方）', () => {
  const now = Date.parse('2026-11-20T00:00:00.000Z');
  const until = '2026-11-22T15:00:00.000Z';
  it('本人は期限が過ぎても・撮っていなくても open', () => {
    expect(mediaState({ isOwn: true, visibleUntil: '2026-11-01T00:00:00.000Z', unlocked: false, now })).toBe('open');
  });
  it('仲間: 期限の前で撮っていれば open／撮っていなければ locked／期限の時刻ちょうどは expired', () => {
    expect(mediaState({ isOwn: false, visibleUntil: until, unlocked: true, now })).toBe('open');
    expect(mediaState({ isOwn: false, visibleUntil: until, unlocked: false, now })).toBe('locked');
    expect(mediaState({ isOwn: false, visibleUntil: until, unlocked: true, now: Date.parse(until) })).toBe('expired');
  });
});
