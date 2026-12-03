import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// 「デモアカウントで試す」（フェーズ6）。ビルド時の環境変数が両方あるときだけ出る。値は読み込み時に決まるので、読み込み直して確かめる
const replace = vi.fn();
const signInEmail = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/auth-client', () => ({
  authClient: { signIn: { email: (...args: unknown[]) => signInEmail(...args) }, signUp: { email: vi.fn() } },
}));

beforeEach(() => {
  replace.mockReset();
  signInEmail.mockReset();
  vi.resetModules();
  window.history.replaceState(null, '', '/login');
});
afterEach(() => vi.unstubAllEnvs());

async function loadLogin() {
  const { LoginForm } = await import('./login-form');
  return LoginForm;
}

describe('ログインの「デモアカウントで試す」', () => {
  it('環境変数が無いときは出ない', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_EMAIL', '');
    vi.stubEnv('NEXT_PUBLIC_DEMO_PASSWORD', '');
    const LoginForm = await loadLogin();
    render(<LoginForm />);
    expect(screen.queryByRole('button', { name: 'デモアカウントで試す' })).not.toBeInTheDocument();
  });

  it('メールだけでは出ない（片方だけの設定ミスで半端に出さない）', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_EMAIL', 'demo@example.com');
    vi.stubEnv('NEXT_PUBLIC_DEMO_PASSWORD', '');
    const LoginForm = await loadLogin();
    render(<LoginForm />);
    expect(screen.queryByRole('button', { name: 'デモアカウントで試す' })).not.toBeInTheDocument();
  });

  it('両方あれば出て、押すとそのメールとパスワードでログインして今日の画面へ移る', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_EMAIL', 'demo@example.com');
    vi.stubEnv('NEXT_PUBLIC_DEMO_PASSWORD', 'dummy-password-1');
    signInEmail.mockResolvedValue({ data: {}, error: null });
    const LoginForm = await loadLogin();
    render(<LoginForm />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'デモアカウントで試す' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/home'));
    expect(signInEmail).toHaveBeenCalledWith({ email: 'demo@example.com', password: 'dummy-password-1' });
  });

  it('ログインに失敗したら、移動せず理由を出す', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_EMAIL', 'demo@example.com');
    vi.stubEnv('NEXT_PUBLIC_DEMO_PASSWORD', 'dummy-password-1');
    signInEmail.mockResolvedValue({ data: null, error: { code: 'X' } });
    const LoginForm = await loadLogin();
    render(<LoginForm />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'デモアカウントで試す' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
