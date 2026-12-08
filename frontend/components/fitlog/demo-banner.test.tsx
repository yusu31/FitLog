import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setDemo } from '@/lib/demo-mode';
import { DemoBanner } from './demo-banner';

describe('DemoBanner（⑥）', () => {
  afterEach(() => setDemo(false));

  it('デモでないときは出さない', () => {
    render(<DemoBanner />);
    expect(screen.queryByTestId('demo-banner')).not.toBeInTheDocument();
  });

  it('デモ中は「押したものは保存されません」と言い、「やめる」で本物の表示に戻る', async () => {
    setDemo(true);
    render(<DemoBanner />);
    expect(screen.getByTestId('demo-banner')).toHaveTextContent('デモ表示中・押したものは保存されません');
    await userEvent.click(screen.getByRole('button', { name: 'やめる' }));
    expect(screen.queryByTestId('demo-banner')).not.toBeInTheDocument();
    expect(localStorage.getItem('fitlog.demo')).toBeNull();
  });
});
