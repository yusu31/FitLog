import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STAMP_KEYS, type StampKey } from '@/lib/feed';
import { StampButton } from './stamp-button';

describe('StampButton', () => {
  it('どのスタンプにも絵文字が付き、名前は文字に出さない（読み上げと title に置く）', () => {
    const expected: Record<StampKey, string> = {
      nice: '👍',
      fire: '🔥',
      clap: '👏',
      smile: '❤️',
      strong: '💪',
      congrats: '🎉',
      respect: '🙌',
      together: '🤝',
      rest_slow: '😌',
      rest_again: '👋',
      rest_night: '🌙',
      rest_tea: '🍵',
    };
    for (const key of Object.values(STAMP_KEYS).flat()) {
      const { container, unmount } = render(<StampButton stampKey={key} count={0} pressed={false} disabled={false} onClick={() => {}} />);
      expect(container.querySelector('[data-testid="stamp-emoji"]')?.textContent, key).toBe(expected[key]);
      expect(screen.getByRole('button').textContent).toContain(expected[key]);
      unmount();
    }
  });

  it('押した状態は aria-pressed と読み上げ名の数で伝える', () => {
    render(<StampButton stampKey="nice" count={2} pressed disabled={false} onClick={() => {}} />);
    const button = screen.getByRole('button', { name: 'ナイス 2' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('数が0なら数字を出さず、押すと onClick が呼ばれる', async () => {
    const onClick = vi.fn();
    render(<StampButton stampKey="fire" count={0} pressed={false} disabled={false} onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'すごい' });
    expect(button.textContent).toBe('🔥');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('付けたときだけ絵が弾んで粒が6つ出る。取り消しでは出さず、粒は読み上げない', async () => {
    const { rerender } = render(<StampButton stampKey="nice" count={0} pressed={false} disabled={false} onClick={() => {}} />);
    expect(screen.queryAllByTestId('stamp-spark')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'ナイス' }));
    expect(screen.getAllByTestId('stamp-spark')).toHaveLength(6);
    expect(screen.getByTestId('stamp-emoji')).toHaveClass('fl-stamp-pop');
    expect(screen.getAllByTestId('stamp-spark')[0]).toHaveAttribute('aria-hidden', 'true');
    // 押した状態で取り消す（もう一度押す）→ 粒は増えない
    rerender(<StampButton stampKey="nice" count={1} pressed disabled={false} onClick={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'ナイス 1' }));
    expect(screen.getAllByTestId('stamp-spark')).toHaveLength(6);
  });

  it('disabled のときは押せない', async () => {
    const onClick = vi.fn();
    render(<StampButton stampKey="clap" count={0} pressed={false} disabled onClick={onClick} />);
    await userEvent.click(screen.getByRole('button', { name: 'おつかれ' }));
    expect(onClick).not.toHaveBeenCalled();
  });

  describe('⑭-3 長押しと数字', () => {
    afterEach(() => vi.useRealTimers());

    it('指の長押し（0.5秒）で名前を見せ、離したときの click は「押した」にしない。短い押しは通常どおり', () => {
      vi.useFakeTimers();
      const onClick = vi.fn();
      const onLongPress = vi.fn();
      render(<StampButton stampKey="nice" count={2} pressed={false} disabled={false} who="ナイス あなた・たなか" onLongPress={onLongPress} onClick={onClick} />);
      const button = screen.getByRole('button', { name: 'ナイス 2' });
      expect(button).toHaveAttribute('title', 'ナイス あなた・たなか');
      fireEvent.pointerDown(button, { pointerType: 'touch' });
      vi.advanceTimersByTime(600);
      fireEvent.pointerUp(button, { pointerType: 'touch' });
      fireEvent.click(button);
      expect(onLongPress).toHaveBeenCalledOnce();
      expect(onClick).not.toHaveBeenCalled();
      // 短い押し
      fireEvent.pointerDown(button, { pointerType: 'touch' });
      vi.advanceTimersByTime(100);
      fireEvent.pointerUp(button, { pointerType: 'touch' });
      fireEvent.click(button);
      expect(onLongPress).toHaveBeenCalledOnce();
      expect(onClick).toHaveBeenCalledOnce();
    });

    it('マウスの押しっぱなしでは長押しにしない（マウスは乗せると title で名前が出る）', () => {
      vi.useFakeTimers();
      const onLongPress = vi.fn();
      render(<StampButton stampKey="nice" count={1} pressed={false} disabled={false} who="ナイス たろう" onLongPress={onLongPress} onClick={() => {}} />);
      fireEvent.pointerDown(screen.getByRole('button'), { pointerType: 'mouse' });
      vi.advanceTimersByTime(900);
      expect(onLongPress).not.toHaveBeenCalled();
    });

    it('数が変わると数字が縦に転がる（増えたら下から・減ったら上から）。最初の表示では転がらない', () => {
      const { rerender } = render(<StampButton stampKey="nice" count={1} pressed={false} disabled={false} onClick={() => {}} />);
      expect(screen.getByTestId('stamp-count')).not.toHaveClass('fl-num-roll-up');
      rerender(<StampButton stampKey="nice" count={2} pressed disabled={false} onClick={() => {}} />);
      expect(screen.getByTestId('stamp-count')).toHaveClass('fl-num-roll-up');
      rerender(<StampButton stampKey="nice" count={1} pressed={false} disabled={false} onClick={() => {}} />);
      expect(screen.getByTestId('stamp-count')).toHaveClass('fl-num-roll-down');
    });
  });
});
