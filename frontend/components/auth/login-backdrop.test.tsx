import { act, render, screen, waitFor } from '@testing-library/react';
import { LoginBackdrop } from '@/components/auth/login-backdrop';
import { LOGIN_BG_KEY, SCENE_FADE_MS, nextScene, sceneFrames, sceneHoldMs, STILL_HOLD_MS } from '@/lib/login-backgrounds';

const BGS = [{ src: '/login-bg/a.webp' }, { src: '/login-bg/b.webp', position: 'top' }];

// 読み込みの成功・失敗をテストから決められる Image の代役（jsdom は画像を読まない）
function stubImage(result: 'load' | 'error') {
  class FakeImage {
    onload: (() => void) | null = null;
    set src(_v: string) {
      if (result === 'load') queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal('Image', FakeImage);
}

describe('LoginBackdrop（背景の差し替え・Issue #473）', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('?bg=1 で2枚目に固定され、読めたら出る。番号を覚える', async () => {
    stubImage('load');
    window.history.replaceState(null, '', '/login?bg=1');
    render(<LoginBackdrop backgrounds={BGS} />);
    await waitFor(() => expect(screen.getByTestId('login-backdrop')).toHaveAttribute('data-shown', '/login-bg/b.webp'));
    expect(localStorage.getItem(LOGIN_BG_KEY)).toBe('1');
  });

  it('画像が読めないときは何も出さない（今までの帯のまま）', async () => {
    stubImage('error');
    window.history.replaceState(null, '', '/login?bg=0');
    render(<LoginBackdrop backgrounds={BGS} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId('login-backdrop')).toHaveAttribute('data-shown', '');
  });

  it('絵の配列が空なら何もしない', () => {
    render(<LoginBackdrop backgrounds={[]} />);
    expect(screen.getByTestId('login-backdrop')).toHaveAttribute('data-shown', '');
    expect(localStorage.getItem(LOGIN_BG_KEY)).toBeNull();
  });
});

// 場面ごとのコマ撮り（Issue #485）
const MOVIE = { src: '/login-bg/a_0.webp', frames: ['/login-bg/a_0.webp', '/login-bg/a_1.webp', '/login-bg/a_2.webp'], ms: 100, loops: 2 };
const STILL = { src: '/login-bg/b.webp' };

function stubReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
}

describe('場面の長さ・順番（lib）', () => {
  it('コマがあれば コマ数×くり返し×1コマの長さ、1枚なら STILL_HOLD_MS', () => {
    expect(sceneHoldMs(MOVIE)).toBe(3 * 2 * 100);
    expect(sceneHoldMs(STILL)).toBe(STILL_HOLD_MS);
    expect(sceneFrames(STILL)).toEqual(['/login-bg/b.webp']);
  });
  it('最後の場面のあとは最初に戻る', () => {
    expect(nextScene(0, 2)).toBe(1);
    expect(nextScene(1, 2)).toBe(0);
  });
});

describe('LoginBackdrop（場面のコマ撮り・Issue #485）', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    stubImage('load');
    stubReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('コマを順に切り替え、場面の長さがたつと次の場面へ移り、最後は最初に戻る', async () => {
    window.history.replaceState(null, '', '/login?bg=0');
    // 固定ではない動きを見るため、番号を覚えた状態から別の場面で始まるよう、?bg なしで検証する
    window.history.replaceState(null, '', '/login');
    localStorage.setItem(LOGIN_BG_KEY, '1'); // 前回は STILL → 今回は MOVIE（0番）から
    render(<LoginBackdrop backgrounds={[MOVIE, STILL]} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    const el = () => screen.getByTestId('login-backdrop');
    expect(el()).toHaveAttribute('data-shown', MOVIE.src);
    expect(el()).toHaveAttribute('data-frame', '0');
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(el()).toHaveAttribute('data-frame', '1');
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(el()).toHaveAttribute('data-frame', '2');
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(el()).toHaveAttribute('data-frame', '0'); // 2周目
    // 場面の長さ（600ms）＋フェード後に、2つ目の場面へ
    await act(async () => { await vi.advanceTimersByTimeAsync(600 + SCENE_FADE_MS); });
    expect(el()).toHaveAttribute('data-shown', STILL.src);
    // 1枚の場面は STILL_HOLD_MS 見せて、最初の場面へ戻る
    await act(async () => { await vi.advanceTimersByTimeAsync(STILL_HOLD_MS + SCENE_FADE_MS); });
    expect(el()).toHaveAttribute('data-shown', MOVIE.src);
  });

  it('?bg=番号 で固定したときは、コマは動くが次の場面へ移らない', async () => {
    window.history.replaceState(null, '', '/login?bg=0');
    render(<LoginBackdrop backgrounds={[MOVIE, STILL]} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(screen.getByTestId('login-backdrop')).toHaveAttribute('data-frame', '1');
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(screen.getByTestId('login-backdrop')).toHaveAttribute('data-shown', MOVIE.src);
  });

  it('動きを減らす設定のときは、1コマ目で止まり、場面も切り替えない', async () => {
    stubReducedMotion(true);
    window.history.replaceState(null, '', '/login');
    localStorage.setItem(LOGIN_BG_KEY, '1');
    render(<LoginBackdrop backgrounds={[MOVIE, STILL]} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    const el = screen.getByTestId('login-backdrop');
    expect(el).toHaveAttribute('data-shown', MOVIE.src);
    expect(el).toHaveAttribute('data-frame', '0');
  });
});

// コマごとの長さ・往復（Issue #494）
describe('LoginBackdrop（コマごとの長さと往復）', () => {
  const SHOW = { src: '/login-bg/s-1.webp', frames: ['/login-bg/s-1.webp', '/login-bg/s-2.webp', '/login-bg/s-3.webp'], holds: [100, 200, 900], pingPong: true, loops: 1 };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    stubImage('load');
    stubReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('コマごとの長さで進み、最後のコマのあとは往復して戻る', async () => {
    window.history.replaceState(null, '', '/login?bg=0');
    render(<LoginBackdrop backgrounds={[SHOW, STILL]} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    const el = () => screen.getByTestId('login-backdrop');
    expect(el()).toHaveAttribute('data-frame', '0');
    await act(async () => { await vi.advanceTimersByTimeAsync(100); }); // 0番を 100ms 見せた
    expect(el()).toHaveAttribute('data-frame', '1');
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(el()).toHaveAttribute('data-frame', '2');
    await act(async () => { await vi.advanceTimersByTimeAsync(899); }); // 山場はまだ長く見せている
    expect(el()).toHaveAttribute('data-frame', '2');
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(el()).toHaveAttribute('data-frame', '1'); // 往復で戻る
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(el()).toHaveAttribute('data-frame', '0'); // 1周して最初へ
  });
});

