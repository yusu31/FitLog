import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { STAMP_KEYS, type StampKey } from '@/lib/feed';
import { StampButton } from './stamp-button';

describe('StampButton', () => {
  it('どのスタンプにも絵文字が付き、文字は小さく残る', () => {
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
    expect(button.textContent).toBe('🔥すごい');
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
});
