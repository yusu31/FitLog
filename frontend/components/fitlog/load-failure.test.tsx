import { fireEvent, render, screen } from '@testing-library/react';
import { LoadFailure, LoadNote, isLoadFailed } from './load-failure';

const q = (over: Partial<Parameters<typeof isLoadFailed>[0]> = {}) => ({ isError: false, fetchStatus: 'fetching', data: undefined, refetch: vi.fn(), ...over });

describe('読み込めなかったときの表示（監査 2026-12-03）', () => {
  it('失敗の文と「もう一度」を出し、押すと再取得する', () => {
    const onRetry = vi.fn();
    render(<LoadFailure onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('読み込めませんでした');
    fireEvent.click(screen.getByRole('button', { name: 'もう一度' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('取得中は「読み込み中…」、通信エラー・電波なしで待たされているとき・使えない応答は失敗として見分ける', () => {
    expect(isLoadFailed(q())).toBe(false);
    expect(isLoadFailed(q({ isError: true }))).toBe(true);
    expect(isLoadFailed(q({ fetchStatus: 'paused' }))).toBe(true);
    expect(isLoadFailed(q({ data: { status: 500 } }))).toBe(true);
  });

  it('LoadNote は取得中なら読み込み中、失敗なら「もう一度」で refetch を呼ぶ', () => {
    const { rerender } = render(<LoadNote query={q()} />);
    expect(screen.getByText('読み込み中…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'もう一度' })).not.toBeInTheDocument();
    const failed = q({ fetchStatus: 'paused' });
    rerender(<LoadNote query={failed} />);
    fireEvent.click(screen.getByRole('button', { name: 'もう一度' }));
    expect(failed.refetch).toHaveBeenCalledTimes(1);
  });
});
