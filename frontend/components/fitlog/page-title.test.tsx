import { screen } from '@testing-library/react';
import { installFakeApi, renderWithQuery } from '@/lib/test/fake-api';
import { PageTitle } from './app-shell';

afterEach(() => vi.unstubAllGlobals());

// ⑭-1: タブの画面の見出しは、上に貼り付くヘッダー（スマホ＝左にアバター・中央に画面名・右に action）
describe('PageTitle', () => {
  beforeEach(() => installFakeApi({}));

  it('上に貼り付くヘッダーで、見出しの文字サイズはヘッダー用のトークン（text-header-title）', () => {
    renderWithQuery(<PageTitle>なかま</PageTitle>);
    expect(screen.getByRole('banner')).toHaveClass('sticky', 'top-0');
    expect(screen.getByRole('heading', { level: 1, name: 'なかま' })).toHaveClass('text-header-title');
  });

  it('左のアバターを押すと自分の画面へ（PC では出さない＝左メニューの一番下にある）', () => {
    renderWithQuery(<PageTitle>なかま</PageTitle>);
    const me = screen.getByRole('link', { name: '自分の画面' });
    expect(me).toHaveAttribute('href', '/me');
    expect(me).toHaveClass('pc:hidden');
  });

  it('logo のとき（ホーム）は、スマホでは画面名の代わりに FitLog を見せ、h1 は読み上げ用に残す', () => {
    renderWithQuery(<PageTitle logo>ホーム</PageTitle>);
    expect(screen.getByRole('heading', { level: 1, name: 'ホーム' })).toHaveClass('sr-only', 'pc:not-sr-only');
    expect(screen.getByText('FitLog')).toBeInTheDocument();
  });

  it('action は同じ行の右端に置く', () => {
    renderWithQuery(<PageTitle action={<button type="button">歯車</button>}>なかま</PageTitle>);
    expect(screen.getByRole('banner')).toContainElement(screen.getByRole('button', { name: '歯車' }));
  });

  it('reserveCorner のときは右にキャラの幅ぶんの余白を取る', () => {
    renderWithQuery(<PageTitle reserveCorner>なかま</PageTitle>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('pr-24');
  });
});
