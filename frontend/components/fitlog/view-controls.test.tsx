import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setDemoFriends } from '@/lib/demo-mode';
import { setPhoneView } from '@/lib/phone-view';
import { ViewControls } from './view-controls';

let session: { user: { id: string } } | null = null;
vi.mock('@/lib/use-app-session', () => ({ useAppSession: () => ({ data: session, isPending: false }) }));

describe('ViewControls（右上の切替。02-10 C-02）', () => {
  afterEach(() => {
    setDemoFriends(false);
    setPhoneView(false);
  });

  it('ログイン前は「スマホ表示」だけ（デモ仲間は出さない）', () => {
    session = null;
    render(<ViewControls />);
    expect(screen.getByRole('button', { name: /スマホ表示に切り替える/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /仲間の見本/ })).not.toBeInTheDocument();
  });

  it('ログイン中はデモ仲間とスマホ表示が並び、見本は押すと「出す」→「消す」に変わる（C-15）', async () => {
    session = { user: { id: 'u1' } };
    render(<ViewControls />);
    await userEvent.click(screen.getByRole('button', { name: '仲間の見本を出す' }));
    expect(screen.getByRole('button', { name: '仲間の見本を消す' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /スマホ表示に切り替える/ })).toBeInTheDocument();
  });
});
