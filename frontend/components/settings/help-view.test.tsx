import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GPS_NOTICE_SEEN_KEY } from '@/lib/gps/device';
import { FORBIDDEN_WORDS } from '@/lib/forbidden-words';
import { FIRST_TAB_OPTIONS } from '@/lib/preferences';
import { DISMISSED_KEY } from './add-to-home';
import { FAQ, HelpView } from './help-view';

// 詳細画面の枠（AppShell＝ログイン確認・下のタブ・PC の3列）は app-shell.test.tsx で確かめる。ここでは中身だけを見る（02-10 R-NAV-1）
vi.mock('@/components/fitlog/app-shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/fitlog/app-shell')>()),
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/lib/use-require-session', () => ({ useRequireSession: () => ({ signedIn: true }) }));

afterEach(() => {
  localStorage.removeItem(DISMISSED_KEY);
  localStorage.removeItem(GPS_NOTICE_SEEN_KEY);
});

describe('HelpView（ヘルプ・使い方。D6-5）', () => {
  it('見出しと、設定へ戻るリンクを出す', () => {
    render(<HelpView />);
    expect(screen.getByRole('heading', { level: 1, name: 'ヘルプ・使い方' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '設定へ戻る' })).toHaveAttribute('href', '/settings');
  });

  it('よくある質問を、開閉できる形ですべて出す', () => {
    render(<HelpView />);
    expect(FAQ.length).toBeGreaterThan(5);
    for (const { q } of FAQ) expect(screen.getByText(q)).toBeInTheDocument();
    expect(document.querySelectorAll('details')).toHaveLength(FAQ.length);
  });

  // 設定に無い選択肢や、無い役割を案内しない（#543）
  it('最初に開くタブの答えは設定の選択肢と同じ名前で、パスワードは運営者への連絡を案内する', () => {
    const tab = FAQ.find(({ q }) => q.includes('最初に見たい'));
    for (const { label } of FIRST_TAB_OPTIONS) expect(tab?.a).toContain(label);
    expect(tab?.q).not.toContain('今日');
    const pw = FAQ.find(({ q }) => q === 'パスワードを忘れた');
    expect(pw?.a).toContain('このアプリの運営者に連絡');
    expect(FAQ.some(({ a }) => a.includes('管理者'))).toBe(false);
  });

  it('「案内をもう一度出す」で、ホーム画面に追加とランの案内の「見た」印を消す', async () => {
    localStorage.setItem(DISMISSED_KEY, '1');
    localStorage.setItem(GPS_NOTICE_SEEN_KEY, '1');
    const user = userEvent.setup();
    render(<HelpView />);
    await user.click(screen.getByRole('button', { name: '案内をもう一度出す' }));
    expect(localStorage.getItem(DISMISSED_KEY)).toBeNull();
    expect(localStorage.getItem(GPS_NOTICE_SEEN_KEY)).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('出すようにしました');
  });

  it('文言に、使ってはいけない語を含まない', () => {
    render(<HelpView />);
    const text = document.body.textContent ?? '';
    for (const word of FORBIDDEN_WORDS) expect(text).not.toContain(word);
  });
});
