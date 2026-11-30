import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProblemScreen } from './problem-screen';

describe('ProblemScreen（404・エラーの画面。02-10 C-05）', () => {
  it('404: 見出しと、ホームへのリンク。もう一度ためすは出さない', () => {
    render(<ProblemScreen kind="notFound" />);
    expect(screen.getByRole('heading', { level: 1, name: 'ページが見つかりません' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ホームへ' })).toHaveAttribute('href', '/home');
    expect(screen.queryByRole('button', { name: 'もう一度ためす' })).not.toBeInTheDocument();
  });

  it('エラー: 「もう一度ためす」で呼び出し元のやり直しを呼ぶ。ホームへも行ける', async () => {
    const retry = vi.fn();
    render(<ProblemScreen kind="error" onRetry={retry} />);
    expect(screen.getByRole('heading', { level: 1, name: 'うまく表示できませんでした' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'もう一度ためす' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'ホームへ' })).toHaveAttribute('href', '/home');
  });
});
