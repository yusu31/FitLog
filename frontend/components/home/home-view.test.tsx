import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { weekOf } from '@/lib/test/fake-api';
import { toLocalDate } from '@/lib/shared/local-date';
import { dayModeOfDate, withDay } from '@/lib/day-mode';
import { HomeView } from './home-view';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

// ホーム（02-9 ⑫）: 自分のキャラと今日の1行・仲間のタイムライン（畳める）・ベル（見出しの行）
const AVATAR = { body: 'A', hair: 1, hairColor: 'brown', shirtColor: 'teal', pantsColor: 'navy' };
const GROUP = {
  id: 'g1',
  name: '朝トレ部',
  members: [
    { id: 'u1', name: 'たろう', avatar: AVATAR },
    { id: 'u2', name: 'はなこ', avatar: AVATAR },
  ],
};
const today = toLocalDate(new Date());
const VIDEO = { id: 'v1', recordId: 'r1', recordedAt: '2026-11-18T01:00:00.000Z', visibleUntil: '2026-11-22T15:00:00.000Z', mine: false, author: { id: 'u2', name: 'はなこ', avatar: AVATAR } };

type Reply = { status: number; body?: unknown };
let routes: Record<string, Reply> = {};
const calls: string[] = [];

beforeEach(() => {
  calls.length = 0;
  push.mockClear();
  routes = {
    '/api/week': { status: 200, body: weekOf(today) },
    '/api/groups/current': { status: 200, body: GROUP },
    '/api/notifications': { status: 200, body: { items: [] } },
    '/api/avatar': { status: 404, body: { code: 'NOT_FOUND', message: 'x', details: null } },
    '/api/records': { status: 200, body: { items: [], nextCursor: null } },
    '/api/videos/week': { status: 200, body: { weekStart: '2026-11-16', unlocked: false, items: [VIDEO] } },
    '/api/feed': { status: 200, body: { items: [], nextCursor: null, totals: { activeDays: 0, restDays: 0, totalWeightKg: 0, runDistanceM: 0 } } },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const path = url.split('?')[0];
      calls.push(path);
      const r = routes[path];
      if (!r) throw new Error(`想定外の呼び出し: ${url}`);
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const renderView = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <HomeView />
    </QueryClientProvider>,
  );
};

describe('HomeView（ホーム）', () => {
  it('見出し「ホーム」と同じ行に、設定の歯車がある（通知のベルはない。02-10 C-21）', async () => {
    renderView();
    const h1 = screen.getByRole('heading', { level: 1, name: 'ホーム' });
    expect(h1.parentElement).toContainElement(screen.getByRole('link', { name: '設定' }));
    expect(screen.queryByRole('link', { name: 'おしらせ' })).not.toBeInTheDocument();
    await screen.findByText('今日の 1セットから はじめよう');
  });

  it('今日の1行は、今日の状態で変わる（記録した日・おやすみ・まだ）。記録タブへの入口がある', async () => {
    routes['/api/week'] = { status: 200, body: weekOf(today, { [today]: 'rec' }) };
    const first = renderView();
    expect(await screen.findByText('今日は記録できたよ。おつかれさま')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '今日の記録を見る' })).toHaveAttribute('href', '/log');
    first.unmount();
    routes['/api/week'] = { status: 200, body: weekOf(today, { [today]: 'rest' }) };
    renderView();
    expect(await screen.findByText('今日はおやすみ。ゆっくり休もう')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '記録をはじめる' })).toHaveAttribute('href', '/log');
  });

  it('02-10 監査 ⑦: 舞台の地面のドット絵は整数倍（スマホ3倍・PC4倍）で、キャラは 64px の2倍', async () => {
    routes['/api/week'] = { status: 200, body: weekOf(today, { [today]: 'rec' }) };
    renderView();
    const scene = await screen.findByTestId('home-scene');
    expect(scene.className).toContain('[background-size:480px_270px]');
    expect(scene.className).toContain('pc:[background-size:640px_360px]');
    expect(scene).toHaveAttribute('data-ground', 'yard');
    expect(within(screen.getByTestId('home-stage')).getByTestId('tappable-chara').firstElementChild).toHaveStyle({ width: '128px' });
  });

  // ⑭-2（要望 ⑪）: 記録タブと同じ日付バーを舞台の上に置き、舞台の下の曜日の列と左上の日付は無くす（1A・2A）
  it('⑭-2: 今週の7日は舞台の上の日付バー（記録タブと同じ部品）。舞台の中には曜日の列も日付も無い', async () => {
    routes['/api/week'] = { status: 200, body: weekOf(today, { [today]: 'rec' }) };
    renderView();
    const strip = await screen.findByRole('region', { name: '今週' });
    const stage = screen.getByTestId('home-stage');
    // バーが舞台より前（上）にある
    expect(strip.compareDocumentPosition(stage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(strip).getAllByRole('listitem')).toHaveLength(7);
    expect(within(strip).getByRole('button', { name: /今日 記録あり/ })).toBeInTheDocument();
    expect(within(stage).queryByRole('list', { name: '今週の7日' })).not.toBeInTheDocument();
    expect(within(stage).queryByText(/^\d+\/\d+（.）$/)).not.toBeInTheDocument();
  });

  // ⑭-2（3A）: 押せる日は記録タブと同じ。押すと記録タブがその日を選んだ状態で開く
  it('⑭-2: バーの今日を押すと記録タブへ、今週の過ぎた日を押すと ?day= 付きで記録タブへ', async () => {
    renderView();
    const strip = await screen.findByRole('region', { name: '今週' });
    await userEvent.click(within(strip).getByRole('button', { name: /今日/ }));
    expect(push).toHaveBeenLastCalledWith('/log/');
    const first = weekOf(today).days[0].date;
    if (first < today) {
      await userEvent.click(within(strip).getAllByRole('button')[0]);
      expect(push).toHaveBeenLastCalledWith(withDay('/log/', dayModeOfDate(first, new Date())));
      expect(push.mock.lastCall?.[0]).toMatch(/^\/log\/\?day=/);
    }
  });

  it('⑭-2: 週を読み込み中はバーと同じ高さの枠で場所を取る。読めなければバーは出さず、舞台は出る', async () => {
    routes['/api/week'] = { status: 500, body: { code: 'INTERNAL', message: 'x' } };
    renderView();
    expect(screen.getByTestId('home-week-loading')).toHaveClass('h-[140px]');
    expect(await screen.findByTestId('home-stage')).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByTestId('home-week-loading')).not.toBeInTheDocument());
    expect(screen.queryByRole('region', { name: '今週' })).not.toBeInTheDocument();
  });

  const WORKOUT = (id: string, date: string, weight: number, reps: number) => ({
    id,
    kind: 'workout',
    recordedAt: `${date}T01:00:00.000Z`,
    localDate: date,
    exercises: [{ exerciseId: 'e1', name: 'ベンチ', sets: [{ id: `${id}s1`, setNo: 1, weightKg: weight, reps }, { id: `${id}s2`, setNo: 2, weightKg: weight, reps }] }],
  });

  it('02-10 C-23: ゴーストの2体と名札は出さない。まだの日は手招き（welcome）で誘い、前回の数字を小さく添える', async () => {
    routes['/api/records'] = { status: 200, body: { nextCursor: null, items: [WORKOUT('r1', '2026-11-27', 60, 8)] } };
    renderView();
    expect(await screen.findByTestId('home-ghost-text')).toHaveTextContent('前回 11/27（筋トレ 1種目 2セット）');
    expect(document.querySelector('[data-pose="welcome"]')).toBeInTheDocument();
    expect(screen.queryByTestId('home-ghost')).not.toBeInTheDocument();
    expect(screen.queryByText('前回の自分')).not.toBeInTheDocument();
    expect(screen.queryByText('今日の自分')).not.toBeInTheDocument();
    expect(screen.queryByTestId('home-confetti')).not.toBeInTheDocument();
  });

  it('前回の記録が無い・読めないときも、まだの日は誘うだけ（数字は出さない・責めない）', async () => {
    const first = renderView();
    await screen.findByText('今日の 1セットから はじめよう');
    expect(screen.queryByTestId('home-ghost-text')).not.toBeInTheDocument();
    first.unmount();
    routes['/api/records'] = { status: 500, body: { code: 'INTERNAL', message: 'x' } };
    renderView();
    await screen.findByText('今日の 1セットから はじめよう');
    expect(screen.queryByTestId('home-ghost-text')).not.toBeInTheDocument();
  });

  it('おやすみの日は、休むのも記録のうち（relax）。誘わない・前回の数字も出さない', async () => {
    routes['/api/week'] = { status: 200, body: weekOf(today, { [today]: 'rest' }) };
    routes['/api/records'] = { status: 200, body: { nextCursor: null, items: [WORKOUT('r1', '2026-11-27', 60, 8)] } };
    renderView();
    expect(await screen.findByText('休むのも 記録のうち')).toBeInTheDocument();
    expect(document.querySelector('[data-pose="relax"]')).toBeInTheDocument();
    expect(screen.queryByTestId('home-ghost-text')).not.toBeInTheDocument();
  });

  it('記録した日は cheer と紙吹雪。前回を上回ったときだけ金の「前回超え」と前回→今日の数字', async () => {
    routes['/api/week'] = { status: 200, body: weekOf(today, { [today]: 'rec' }) };
    routes['/api/records'] = { status: 200, body: { nextCursor: null, items: [WORKOUT('r2', today, 60, 10), WORKOUT('r1', '2026-11-27', 60, 8)] } };
    renderView();
    const beat = await screen.findByTestId('home-beat');
    expect(beat).toHaveTextContent('前回超え');
    expect(beat).toHaveTextContent('筋トレ 1種目 2セット → 筋トレ 1種目 2セット');
    expect(screen.getByTestId('home-confetti')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('[data-pose="cheer"]')).toBeInTheDocument();
    // ②A: 紙吹雪は1回だけ降りる動き付き・下の欄は舞台の色から白へ続く
    expect(screen.getByTestId('home-confetti').firstElementChild).toHaveClass('fl-confetti');
    expect(screen.getByTestId('home-band')).toHaveClass('bg-gradient-to-b', 'from-teal-light');
  });

  it('記録した日でも、前回と同じか下回りなら「前回超え」は出さず、今日もえらい！だけ（下回りを見せない）', async () => {
    routes['/api/week'] = { status: 200, body: weekOf(today, { [today]: 'rec' }) };
    routes['/api/records'] = { status: 200, body: { nextCursor: null, items: [WORKOUT('r2', today, 60, 6), WORKOUT('r1', '2026-11-27', 60, 8)] } };
    renderView();
    expect(await screen.findByText('今日は記録できたよ。おつかれさま')).toBeInTheDocument();
    expect(screen.queryByTestId('home-beat')).not.toBeInTheDocument();
    expect(screen.queryByText('前回超え')).not.toBeInTheDocument();
    expect(screen.getByTestId('home-confetti')).toBeInTheDocument();
  });

  // ⑭-5: 足跡の上にタブ「タイムライン／メディア」。2秒動画の帯はタイムラインから外し、メディアのグリッド（#679 で2列）に移した
  it('仲間のタイムラインは畳める（<details>）。タブは最初がタイムラインで、メディアを押すと直近7日の2秒動画のグリッドに替わる', async () => {
    const user = userEvent.setup();
    renderView();
    const summary = screen.getByText('足跡');
    expect(summary.closest('details')).toHaveAttribute('open');
    expect(await screen.findByRole('tab', { name: 'タイムライン', selected: true })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '直近7日の2秒動画' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'メディア' }));
    expect(await screen.findByRole('list', { name: '直近7日の2秒動画' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'メディア', selected: true })).toBeInTheDocument();
  });

  it('仲間がいれば、タイムラインの一番上に「今日の記録」の帯が出る（記録した人の顔だけ）', async () => {
    routes['/api/groups/current'] = {
      status: 200,
      body: { ...GROUP, members: [{ ...GROUP.members[0], today: 'workout' }, { ...GROUP.members[1], today: 'none' }] },
    };
    renderView();
    const band = await screen.findByTestId('today-band');
    expect(band).toHaveAttribute('data-complete', 'false');
    expect(screen.getAllByTestId('today-band-face')).toHaveLength(1);
    // 帯は、タブより上（タイムラインの一番上）
    const tabs = await screen.findByRole('tablist', { name: '足跡の表示' });
    expect(band.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('グループの出来事（加わった・ミッションを変えた）が、今日の帯とタブのあいだに出る', async () => {
    routes['/api/groups/current'] = {
      status: 200,
      body: { ...GROUP, events: [{ kind: 'joined', at: '2026-11-26T03:00:00.000Z', actorId: 'u2', actorName: 'はなこ' }] },
    };
    renderView();
    expect(await screen.findByText('はなこさんが仲間に加わりました')).toBeInTheDocument();
  });

  it('グループが無いときは、足跡を読みに行かず、仲間タブへ案内する', async () => {
    routes['/api/groups/current'] = { status: 404, body: { code: 'NOT_FOUND', message: 'x', details: null } };
    renderView();
    expect(await screen.findByRole('link', { name: 'グループを作る・参加する' })).toHaveAttribute('href', '/friends');
    expect(calls).not.toContain('/api/feed');
  });
});

// 02-9 ⑭: 講師・転職先に見せるための「デモ仲間 有り／無し」。既定は無し。有りにすると見本の4人（見本の札つき）が入り、API は呼ばない
describe('デモ仲間の切替（⑭）', () => {
  it('既定は無し。ボタンで有りにすると見本の4人が出て、無しに戻すと消える。端末に覚える', async () => {
    const user = userEvent.setup();
    renderView();
    const toggle = await screen.findByRole('button', { name: 'デモ仲間を出す' });
    expect(screen.queryByTestId('demo-friends')).not.toBeInTheDocument();

    await user.click(toggle);
    const demo = await screen.findByTestId('demo-friends');
    const cards = within(demo).getAllByRole('listitem').filter((li) => within(li).queryByText('見本', { selector: 'span' }));
    expect(cards).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'デモ仲間を消す' })).toBeInTheDocument();
    expect(localStorage.getItem('fitlog.demoFriends')).toBe('1');
    // 見本は触れない（スタンプのボタン・コメント・詳細へのリンクを置かない）。順位・連続日数の言葉も出さない
    // 動画の開閉だけは押せる
    expect(within(demo).queryAllByRole('button').filter((b) => !/動画/.test(b.getAttribute('aria-label') ?? ''))).toHaveLength(0);
    expect(within(demo).queryByRole('link')).not.toBeInTheDocument();
    expect(demo).not.toHaveTextContent(/順位|連続|位/);

    await user.click(screen.getByRole('button', { name: 'デモ仲間を消す' }));
    expect(screen.queryByTestId('demo-friends')).not.toBeInTheDocument();
    expect(localStorage.getItem('fitlog.demoFriends')).toBeNull();
  });

  it('デモ仲間ONでグループに入っているときも、タブは「今日の記録」の帯の下に出る（本物と同じ並び。Issue #701）', async () => {
    const user = userEvent.setup();
    routes['/api/groups/current'] = {
      status: 200,
      body: { ...GROUP, members: [{ ...GROUP.members[0], today: 'workout' }, { ...GROUP.members[1], today: 'none' }] },
    };
    renderView();
    await user.click(await screen.findByRole('button', { name: 'デモ仲間を出す' }));
    const band = await screen.findByTestId('today-band');
    const tabs = await screen.findByRole('tablist');
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
    expect(await screen.findByTestId('demo-friends')).toBeInTheDocument();
    expect(band.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('⑭-5: デモ仲間のときも「タイムライン／メディア」のタブが出る。メディアには見本の動画が並び、「見本」の札が付く', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(await screen.findByRole('button', { name: 'デモ仲間を出す' }));
    expect(await screen.findByTestId('demo-friends')).toBeInTheDocument();
    expect(screen.getAllByRole('tablist')).toHaveLength(1); // 本物のタブは隠れ、上下2組にならない
    const tabs = within(screen.getByRole('tablist'));
    await user.click(tabs.getByRole('tab', { name: 'メディア' }));
    const media = await screen.findByTestId('demo-media');
    expect(media).toHaveClass('grid-cols-2'); // 本物のメディアタブと同じ2列（#679）
    expect(within(media).getAllByRole('listitem').length).toBeGreaterThanOrEqual(2);
    expect(within(media).getAllByText('見本').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByTestId('demo-friends')).not.toBeInTheDocument();
  });

  it('見本は本物の仲間として API に送らない（見本の id が通信に出ない）', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(await screen.findByRole('button', { name: 'デモ仲間を出す' }));
    await screen.findByTestId('demo-friends');
    // 見本の id（demo-…）は、どの呼び出しの宛先にも中身にも出ない
    expect(JSON.stringify(vi.mocked(fetch).mock.calls)).not.toContain('demo-');
  });
});
