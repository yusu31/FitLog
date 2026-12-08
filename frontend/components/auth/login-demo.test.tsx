import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readDemo, setDemo } from '@/lib/demo-mode';
import { LoginForm } from './login-form';

// 「ログインせずにデモで試す」（⑥ PR5）。登録もログインもせず、画面の側の見本へ入る（本物の口座・DB には触らない）
const replace = vi.fn();
const signInEmail = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/auth-client', () => ({
  authClient: { signIn: { email: (...args: unknown[]) => signInEmail(...args) }, signUp: { email: vi.fn() } },
}));

beforeEach(() => {
  replace.mockReset();
  signInEmail.mockReset();
  window.history.replaceState(null, '', '/login');
});
afterEach(() => setDemo(false));

describe('ログインの「ログインせずにデモで試す」', () => {
  it('いつも出る（環境変数は要らない。以前の「デモアカウントで試す」は無い）', () => {
    render(<LoginForm />);
    expect(screen.getByRole('button', { name: 'ログインせずにデモで試す' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'デモアカウントで試す' })).not.toBeInTheDocument();
  });

  it('押すとデモを有効にして、ログインの通信はせずホームへ移る', async () => {
    render(<LoginForm />);
    expect(readDemo()).toBe(false);
    await userEvent.setup().click(screen.getByRole('button', { name: 'ログインせずにデモで試す' }));
    expect(readDemo()).toBe(true);
    expect(replace).toHaveBeenCalledWith('/home');
    expect(signInEmail).not.toHaveBeenCalled();
  });
});
