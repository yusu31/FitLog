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
    expect(screen.queryByRole('button', { name: /デモ仲間/ })).not.toBeInTheDocument();
  });

  it('ログイン中はデモ仲間とスマホ表示が並び、デモ仲間は押すと 無し→有り に変わる', async () => {
    session = { user: { id: 'u1' } };
    render(<ViewControls />);
    await userEvent.click(screen.getByRole('button', { name: 'デモ仲間 無し' }));
    expect(screen.getByRole('button', { name: 'デモ仲間 有り' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /スマホ表示に切り替える/ })).toBeInTheDocument();
  });
});
