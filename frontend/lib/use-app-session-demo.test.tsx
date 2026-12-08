import { renderHook } from '@testing-library/react';
import { setDemo } from '@/lib/demo-mode';
import { DEMO_USER, useAppSession } from './use-app-session';

// ⑥ PR5: デモ表示中は、ログインしていなくても見本の「あなた」としてアプリの画面を開ける
let raw: { data: { user: { id: string; name: string } } | null; isPending: boolean; error: null } = { data: null, isPending: false, error: null };
vi.mock('@/lib/auth-client', () => ({ authClient: { useSession: () => raw } }));

afterEach(() => {
  setDemo(false);
  localStorage.clear();
});

describe('useAppSession（デモ）', () => {
  it('デモでなく未ログインなら、セッションは無い（ログイン画面へ移る）', () => {
    raw = { data: null, isPending: false, error: null };
    expect(renderHook(() => useAppSession()).result.current.data).toBeNull();
  });

  it('デモ表示中で未ログインなら、見本の「あなた」としてすぐ開ける（確認中も待たない）', () => {
    setDemo(true);
    raw = { data: null, isPending: true, error: null };
    expect(renderHook(() => useAppSession()).result.current).toEqual({ data: { user: DEMO_USER }, isPending: false });
  });

  it('ログインしている人は、デモ中も本物の名前のまま', () => {
    setDemo(true);
    raw = { data: { user: { id: 'u1', name: 'ゆす' } }, isPending: false, error: null };
    expect(renderHook(() => useAppSession()).result.current.data?.user.name).toBe('ゆす');
  });
});
