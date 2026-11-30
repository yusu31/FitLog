import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

let search = 'id=u2';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams(search) }));
vi.mock('@/lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: { user: { id: 'u1', name: 'たろう' } }, isPending: false }) },
}));

import { MemberProfileView } from './member-profile-view';

// 詳細画面の枠（AppShell＝ログイン確認・下のタブ・PC の3列）は app-shell.test.tsx で確かめる。ここでは中身だけを見る（02-10 R-NAV-1）
vi.mock('@/components/fitlog/app-shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/fitlog/app-shell')>()),
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const AVATAR = { body: 'A', hair: 1, hairColor: 'brown', shirtColor: 'teal', pantsColor: 'navy' };
const GROUP = {
  id: 'g1',
  name: '朝トレ部',
  members: [
    { id: 'u1', name: 'たろう', avatar: AVATAR, today: 'none' },
    { id: 'u2', name: 'はなこ', bio: '週3でがんばる', avatar: AVATAR, today: 'run' },
  ],
};
const item = (id: string, authorId: string, name: string) => ({
  id,
  kind: 'run',
  recordedAt: '2026-11-27T01:00:00.000Z',
  localDate: '2026-11-27',
  author: { id: authorId, name, avatar: AVATAR },
  exerciseNames: [],
  run: { distanceM: 5200, durationS: 1930 },
  stamps: [],
  comments: [],
  commentCount: 0,
});

let routes: Record<string, { status: number; body?: unknown }> = {};
beforeEach(() => {
  search = 'id=u2';
  routes = {
    '/api/groups/current': { status: 200, body: GROUP },
    '/api/feed': { status: 200, body: { items: [item('r1', 'u2', 'はなこ'), item('r2', 'u1', 'たろう')], nextCursor: null, totals: { activeDays: 0, restDays: 0, totalWeightKg: 0, runDistanceM: 0 } } },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const r = routes[url.split('?')[0]];
      if (!r) throw new Error(`想定外の呼び出し: ${url}`);
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const renderView = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemberProfileView /></QueryClientProvider>);

describe('MemberProfileView（仲間のプロフィール・02-9 ⑬）', () => {
  it('名前・ひとこと・今日のようすと、その仲間の足跡だけを出す（ほかの人の足跡・体重は出さない）', async () => {
    renderView();
    expect(await screen.findByRole('heading', { level: 1, name: 'はなこ' })).toBeInTheDocument();
    expect(screen.getByText('週3でがんばる')).toBeInTheDocument();
    expect(screen.getByText('今日: ラン済み')).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'はなこさんの足跡' });
    expect(list.querySelectorAll(':scope > li')).toHaveLength(1);
    expect(screen.queryByText(/kg|体重|BMI/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '仲間へ戻る' })).toHaveAttribute('href', '/friends');
  });

  it('足跡が無い仲間には「まだ足跡がありません」', async () => {
    routes['/api/feed'] = { status: 200, body: { items: [item('r2', 'u1', 'たろう')], nextCursor: null, totals: { activeDays: 0, restDays: 0, totalWeightKg: 0, runDistanceM: 0 } } };
    renderView();
    expect(await screen.findByText('まだ足跡がありません')).toBeInTheDocument();
  });

  it('グループにいない ID・ID なしは「見つかりませんでした」', async () => {
    search = 'id=zzz';
    renderView();
    expect(await screen.findByRole('alert')).toHaveTextContent('仲間が見つかりませんでした');
  });
});
