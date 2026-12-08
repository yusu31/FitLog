import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setDemo } from '@/lib/demo-mode';
import { setPhoneView } from '@/lib/phone-view';
import { ViewControls } from './view-controls';

let session: { user: { id: string } } | null = null;
vi.mock('@/lib/use-app-session', () => ({ useAppSession: () => ({ data: session, isPending: false }) }));

describe('ViewControls（右上の切替。02-10 C-02）', () => {
  afterEach(() => {
    setDemo(false);
    setPhoneView(false);
  });

  it('ログイン前は「スマホ表示」だけ（デモは出さない）', () => {
    session = null;
    render(<ViewControls />);
    expect(screen.getByRole('button', { name: /スマホ表示に切り替える/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /デモ/ })).not.toBeInTheDocument();
  });

  it('ログイン中はデモとスマホ表示が並び、デモは押すと「デモをやめる」に変わる（C-15）', async () => {
    session = { user: { id: 'u1' } };
    render(<ViewControls />);
    await userEvent.click(screen.getByRole('button', { name: 'デモ' }));
    expect(screen.getByRole('button', { name: 'デモをやめる' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /スマホ表示に切り替える/ })).toBeInTheDocument();
  });
});
