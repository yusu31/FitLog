import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FORBIDDEN_WORDS } from '@/lib/forbidden-words';
import { SettingsView } from './settings-view';

// 詳細画面の枠（AppShell＝ログイン確認・下のタブ・PC の3列）は app-shell.test.tsx で確かめる。ここでは中身だけを見る（02-10 R-NAV-1）
vi.mock('@/components/fitlog/app-shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/fitlog/app-shell')>()),
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), usePathname: () => '/settings/' }));
const signOut = vi.fn();
let session: { data: unknown; isPending: boolean } = { data: null, isPending: false };
const updateUser = vi.fn();
vi.mock('@/lib/auth-client', () => ({
  authClient: {
    useSession: () => session,
    signOut: (...args: unknown[]) => signOut(...args),
    updateUser: (...args: unknown[]) => updateUser(...args),
  },
}));

const SIGNED_IN = { data: { user: { id: 'u1', name: 'たろう', email: 'taro@example.com' } }, isPending: false };
const GROUP = { id: 'g1', name: '朝トレ部', members: [{ id: 'u1', name: 'たろう', avatar: {} }] };

let groupReply: { status: number; body?: unknown } = { status: 200, body: GROUP };
beforeEach(() => {
  session = SIGNED_IN;
  groupReply = { status: 200, body: GROUP };
  replace.mockClear();
  signOut.mockReset();
  updateUser.mockReset();
  updateUser.mockResolvedValue({ data: {}, error: null });
  localStorage.removeItem('fitlog:add-to-home-dismissed');
  signOut.mockResolvedValue(undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/notifications') return new Response(JSON.stringify({ unreadCount: 0, items: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url !== '/api/groups/current') throw new Error(`想定外の呼び出し: ${url}`);
      return new Response(JSON.stringify(groupReply.body ?? {}), { status: groupReply.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const renderView = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SettingsView />
    </QueryClientProvider>,
  );
};

describe('SettingsView（S-31 設定）', () => {
  // 02-10 C-21: 通知（おしらせ）の入口はここ。一番上の行
  it('一番上に「おしらせ」の行があり、おしらせ（/notifications）へのリンクになる', () => {
    renderView();
    const link = screen.getByRole('link', { name: /おしらせ/ });
    expect(link).toHaveAttribute('href', '/notifications');
    // 先頭の「＜」（自分へ戻る）の次、つまり設定の中身の一番上
    const links = screen.getAllByRole('link');
    expect(links[1]).toBe(link);
  });

  it('見出しと、自分タブへ戻るリンクを出す', () => {
    renderView();
    expect(screen.getByRole('heading', { level: 1, name: '設定' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '自分へ戻る' })).toHaveAttribute('href', '/me');
  });

  it('「記録を書き出す（CSV）」ボタンを出す（C-01）', () => {
    renderView();
    expect(screen.getByRole('button', { name: /記録を書き出す（CSV）/ })).toBeInTheDocument();
  });

  it('ユーザー情報（表示名・メール）を出す', () => {
    renderView();
    const section = screen.getByRole('region', { name: 'ユーザー情報' });
    expect(within(section).getByLabelText('表示名')).toHaveValue('たろう');
    expect(section).toHaveTextContent('taro@example.com');
  });

  // A10-4: 設定の上部で、そのまま名前を直せる（アカウントの設定を開かなくてよい）
  it('上部の表示名の欄を直して保存すると、updateUser を呼んで保存できたことを知らせる', async () => {
    const user = userEvent.setup();
    renderView();
    const input = screen.getByLabelText('表示名');
    await user.clear(input);
    await user.type(input, 'じろう');
    await user.click(screen.getByRole('button', { name: '名前を保存' }));
    expect(updateUser).toHaveBeenCalledWith({ name: 'じろう' });
    expect(await screen.findByText('保存しました')).toBeInTheDocument();
  });

  it('表示名が空白だけなら送らずに知らせる', async () => {
    const user = userEvent.setup();
    renderView();
    const input = screen.getByLabelText('表示名');
    await user.clear(input);
    await user.type(input, '   ');
    await user.click(screen.getByRole('button', { name: '名前を保存' }));
    expect(updateUser).not.toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toHaveTextContent('表示名を入れてください');
  });

  // A10-5: 追加済みなら説明を隠し、閉じるボタンで消せる
  describe('「ホーム画面に追加」の説明', () => {
    afterEach(() => Reflect.deleteProperty(window, 'matchMedia'));
    const standalone = (matches: boolean) =>
      Object.defineProperty(window, 'matchMedia', { value: () => ({ matches, addEventListener() {}, removeEventListener() {} }), configurable: true });

    it('追加していなければ出す', () => {
      standalone(false);
      renderView();
      expect(screen.getByRole('heading', { name: 'ホーム画面に追加' })).toBeInTheDocument();
    });

    it('ホーム画面から開いている（追加済み）なら出さない', () => {
      standalone(true);
      renderView();
      expect(screen.queryByRole('heading', { name: 'ホーム画面に追加' })).not.toBeInTheDocument();
    });

    it('閉じるを押すと隠れ、次に開いても隠れたまま', async () => {
      standalone(false);
      const user = userEvent.setup();
      const first = renderView();
      await user.click(screen.getByRole('button', { name: 'ホーム画面に追加の説明を閉じる' }));
      expect(screen.queryByRole('heading', { name: 'ホーム画面に追加' })).not.toBeInTheDocument();
      first.unmount();
      renderView();
      expect(screen.queryByRole('heading', { name: 'ホーム画面に追加' })).not.toBeInTheDocument();
    });
  });

  it('グループに入っていれば、グループ名を出し、グループの設定（S-32）へのリンクにする', async () => {
    renderView();
    const link = await screen.findByRole('link', { name: /朝トレ部/ });
    expect(link).toHaveAttribute('href', '/settings/group');
  });

  it('グループに入っていなければ「グループに入っていません」と出し、S-32 へのリンクは残す', async () => {
    groupReply = { status: 404, body: { code: 'GROUP_NOT_FOUND', message: 'グループに入っていません' } };
    renderView();
    const link = await screen.findByRole('link', { name: /グループに入っていません/ });
    expect(link).toHaveAttribute('href', '/settings/group');
  });

  it('グループの読み込み中は骨組みを出す', () => {
    renderView();
    expect(screen.getByLabelText('グループを読み込み中')).toHaveAttribute('aria-busy', 'true');
  });

  // U14: 未完成に見える「準備中」は出さない（キャラの編集は「できれば」の範囲。できたときに足す）
  it('「準備中」の行を出さない', () => {
    renderView();
    expect(screen.queryByText('準備中')).not.toBeInTheDocument();
    expect(screen.queryByText(/キャラの編集/)).not.toBeInTheDocument();
  });

  it('クレジット（S-34）は /settings/credits へのリンク（素材の作者表示のため必ず開ける）', () => {
    renderView();
    expect(screen.getByRole('link', { name: /クレジット/ })).toHaveAttribute('href', '/settings/credits');
  });

  // L19: ログアウトと退会の入口は「アカウント」の節に置き、上の方で見つかるようにする（02-10 C-09: 退会の操作はアカウントの設定の中＝D-156）
  it('「アカウント」の節に、アカウントの設定（退会の入口と分かる補足つき）・ログアウトを、この順で置く', () => {
    renderView();
    const section = screen.getByRole('region', { name: 'アカウント' });
    const link = within(section).getByRole('link', { name: /アカウントの設定/ });
    expect(link).toHaveAttribute('href', '/settings/account');
    expect(link).toHaveTextContent('退会');
    const logout = within(section).getByRole('button', { name: 'ログアウト' });
    expect(link.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // 退会の操作そのものは設定の一番上の画面には置かない
    expect(screen.queryByRole('button', { name: '退会の手続きへ' })).not.toBeInTheDocument();
  });

  it('アカウント（ログアウト）は、仲間・表示・書き出し・ホーム画面に追加より上にある', () => {
    renderView();
    const logout = screen.getByRole('button', { name: 'ログアウト' });
    for (const later of [screen.getByRole('region', { name: '仲間' }), screen.getByRole('button', { name: /記録を書き出す（CSV）/ })]) {
      expect(logout.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('ヘルプ・使い方は /settings/help へのリンク', () => {
    renderView();
    expect(screen.getByRole('link', { name: /ヘルプ・使い方/ })).toHaveAttribute('href', '/settings/help');
  });

  it('最初に開くタブと重さの単位を選べる（表示の節）', () => {
    renderView();
    expect(screen.getByRole('radiogroup', { name: '最初に開くタブ' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: '重さの単位' })).toBeInTheDocument();
  });

  it('ログアウトを押すと signOut を呼び、ログイン画面へ移す', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('button', { name: 'ログアウト' }));
    expect(signOut).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  });

  it('ログアウトが通信で止まったら、ログイン画面へは移さず、責めない文言で知らせる', async () => {
    signOut.mockRejectedValue(new TypeError('Failed to fetch'));
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('button', { name: 'ログアウト' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('通信できませんでした');
    expect(replace).not.toHaveBeenCalledWith('/login');
  });

  it('ログインしていなければ、戻り先つきでログイン画面へ移す（ユーザー情報は出さない）', () => {
    session = { data: null, isPending: false };
    renderView();
    expect(replace).toHaveBeenCalledWith('/login?next=%2Fsettings%2F');
    expect(screen.queryByText('taro@example.com')).not.toBeInTheDocument();
  });

  it('画面の文言に、使ってはいけない語を含まない', async () => {
    renderView();
    await screen.findByRole('link', { name: /朝トレ部/ });
    const text = document.body.textContent ?? '';
    for (const word of FORBIDDEN_WORDS) expect(text).not.toContain(word);
  });

  it('「ホーム画面に追加」の案内を出す（Android は Chrome のメニュー・iPhone は Safari の共有から。通知はこの追加が前提）', () => {
    renderView();
    const section = screen.getByRole('region', { name: 'ホーム画面に追加' });
    expect(section).toHaveTextContent('Android');
    expect(section).toHaveTextContent('iPhone');
    expect(section).toHaveTextContent('共有');
    expect(section).toHaveTextContent('ホーム画面に追加');
  });

  it('追加の案内を受け取れない端末（iPhone など）では、追加ボタンを出さない（F7）', () => {
    renderView();
    expect(screen.queryByRole('button', { name: 'ホーム画面に追加する' })).not.toBeInTheDocument();
  });

  it('追加の案内を受け取れた端末（Android の Chrome）では、追加ボタンを出し、押すと案内を呼ぶ（F7）', async () => {
    renderView();
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    event.prompt = vi.fn(async () => {});
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    act(() => {
      window.dispatchEvent(event);
    });
    await userEvent.click(await screen.findByRole('button', { name: 'ホーム画面に追加する' }));
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'ホーム画面に追加する' })).not.toBeInTheDocument();
  });
});

// 02-10 C-09（Issue #573）: 見出しの右の虫眼鏡で開く検索。ふだんは項目だけが見える
describe('設定の検索（虫眼鏡）', () => {
  it('ふだんは検索窓が見えない。虫眼鏡を押すと開き、閉じるボタンで閉じる', async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '設定を探す' }));
    expect(screen.getByRole('searchbox', { name: '設定を探す' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: '設定の検索を閉じる' }));
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('「通知」と打つと、別名で「おしらせ」が出て、押すとおしらせの画面へ行ける', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('button', { name: '設定を探す' }));
    await user.type(screen.getByRole('searchbox'), '通知');
    const results = within(screen.getByRole('search'));
    expect(results.getByRole('link', { name: /おしらせ/ })).toHaveAttribute('href', '/notifications');
  });

  it('この画面の中の項目（画面の色）は、押すと窓が閉じて見出しへ移る。見つからない言葉は案内を出す', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('button', { name: '設定を探す' }));
    await user.type(screen.getByRole('searchbox'), 'ぜったいにない');
    expect(screen.getByText(/見つかりませんでした/)).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'ダークモード');
    await user.click(within(screen.getByRole('search')).getByRole('button', { name: /画面の色/ }));
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });
});

