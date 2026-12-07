import { act, render } from '@testing-library/react';
import { BARS_HIDE_RANGE_PX, BARS_MIN_SCROLLABLE_PX, nextBarsHide, useHideBarsOnScroll } from './bars-hide';

describe('nextBarsHide（隠れ具合 0〜1）', () => {
  it('下へ動いた分だけ増え、範囲（72px）で全部隠れる', () => {
    expect(nextBarsHide(0, BARS_HIDE_RANGE_PX / 2, 100, 2000)).toBeCloseTo(0.5);
    expect(nextBarsHide(0.5, BARS_HIDE_RANGE_PX * 3, 400, 2000)).toBe(1);
  });
  it('上へ戻した分だけ減り、0 より小さくならない', () => {
    expect(nextBarsHide(1, -BARS_HIDE_RANGE_PX / 2, 300, 2000)).toBeCloseTo(0.5);
    expect(nextBarsHide(0.2, -500, 100, 2000)).toBe(0);
  });
  it('一番上では必ず全部見せる', () => {
    expect(nextBarsHide(1, 10, 0, 2000)).toBe(0);
  });
  it('はみ出す分が少ない短い画面では隠さない', () => {
    expect(nextBarsHide(0, 50, 50, BARS_MIN_SCROLLABLE_PX - 1)).toBe(0);
    expect(nextBarsHide(0, 50, 50, BARS_MIN_SCROLLABLE_PX)).toBeGreaterThan(0);
  });
});

function Probe({ k = 'a' }: { k?: string }) {
  useHideBarsOnScroll(k);
  return (
    <div>
      <header data-bar>
        <a href="#x">link</a>
      </header>
    </div>
  );
}

const hide = () => document.documentElement.style.getPropertyValue('--bars-hide');

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  act(() => {
    window.dispatchEvent(new Event('scroll'));
  });
}

describe('useHideBarsOnScroll', () => {
  beforeEach(() => {
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 3000, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty('--bars-hide');
  });

  it('下へスクロールすると --bars-hide が増え、上へ戻すと減る', () => {
    render(<Probe />);
    scrollTo(36);
    expect(Number(hide())).toBeCloseTo(0.5);
    scrollTo(200);
    expect(Number(hide())).toBe(1);
    scrollTo(164);
    expect(Number(hide())).toBeCloseTo(0.5);
    scrollTo(0);
    expect(Number(hide())).toBe(0);
  });

  it('バーの中の部品にフォーカスが来たら、隠れていても見せる', () => {
    const { getByRole } = render(<Probe />);
    scrollTo(300);
    expect(Number(hide())).toBe(1);
    act(() => getByRole('link').focus());
    expect(Number(hide())).toBe(0);
  });

  it('指・マウスで押したときのフォーカス（:focus-visible でない）では見せない（右下の ＋ が押している最中に逃げるため）', () => {
    const { getByRole } = render(<Probe />);
    scrollTo(300);
    const real = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, sel: string) {
      return sel === ':focus-visible' ? false : real.call(this, sel);
    });
    act(() => getByRole('link').focus());
    expect(Number(hide())).toBe(1);
    vi.restoreAllMocks();
  });

  it('別の画面へ移ったら（resetKey が変わったら）全部見せる', () => {
    const { rerender } = render(<Probe k="a" />);
    scrollTo(300);
    expect(Number(hide())).toBe(1);
    rerender(<Probe k="b" />);
    expect(Number(hide())).toBe(0);
  });

  it('「動きを減らす」設定のときは隠さない', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    render(<Probe />);
    scrollTo(300);
    expect(Number(hide())).toBe(0);
  });

  it('画面を閉じたら変数を消す', () => {
    const { unmount } = render(<Probe />);
    scrollTo(300);
    unmount();
    expect(hide()).toBe('');
  });
});
