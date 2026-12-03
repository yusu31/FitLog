import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DemoNote } from './demo-video';

const LABEL = 'さとうのベンチプレスの動画（見本）';

describe('見本の動画（X 型・#605）', () => {
  it('動画が無いカードは言葉だけで、ボタンは出ない', () => {
    render(<DemoNote note="休む日" label={LABEL} />);
    expect(screen.getByText('休む日')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('ふだんは小窓。押すと大きく広がり、もう一度押す・×で小窓に戻る', async () => {
    const user = userEvent.setup();
    render(<DemoNote note="胸の日" video="/demo-videos/bench.mp4" label={LABEL} />);
    expect(screen.queryByTestId('demo-video-open')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('demo-video-thumb'));
    expect(screen.getByTestId('demo-video-open')).toBeInTheDocument();
    expect(screen.getByText('胸の日')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: `${LABEL}を小さくする` }));
    expect(screen.getByTestId('demo-video-thumb')).toBeInTheDocument();

    await user.click(screen.getByTestId('demo-video-thumb'));
    await user.click(screen.getByRole('button', { name: '小さくする' }));
    expect(screen.queryByTestId('demo-video-open')).not.toBeInTheDocument();
  });

  it('下へ60px 超スワイプすると小窓に戻る（上へは戻らない）', async () => {
    const user = userEvent.setup();
    render(<DemoNote note="胸の日" video="/demo-videos/bench.mp4" label={LABEL} />);
    await user.click(screen.getByTestId('demo-video-thumb'));
    const area = screen.getByRole('button', { name: `${LABEL}を小さくする` });

    fireEvent.touchStart(area, { touches: [{ clientY: 300 }] });
    fireEvent.touchEnd(area, { changedTouches: [{ clientY: 200 }] });
    expect(screen.getByTestId('demo-video-open')).toBeInTheDocument();

    fireEvent.touchStart(area, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(area, { changedTouches: [{ clientY: 200 }] });
    expect(screen.getByTestId('demo-video-thumb')).toBeInTheDocument();
  });
});
