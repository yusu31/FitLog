import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FeedTabs } from './feed-tabs';

// ⑭-5: 足跡の上のタブ「タイムライン／メディア」
const renderTabs = () => render(<FeedTabs timeline={<p>タイムラインの中身</p>} media={<p>メディアの中身</p>} />);

describe('FeedTabs（足跡のタブ。⑭-5）', () => {
  it('最初はタイムライン。メディアを押すと中身が替わり、下線が右の側へ移る（開いていない側は出さない）', async () => {
    const user = userEvent.setup();
    renderTabs();
    expect(screen.getByRole('tab', { name: 'タイムライン' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('タイムラインの中身')).toBeInTheDocument();
    expect(screen.queryByText('メディアの中身')).not.toBeInTheDocument();
    expect(screen.getByTestId('feed-tabs-underline')).toHaveStyle({ transform: 'translateX(0%)' });

    await user.click(screen.getByRole('tab', { name: 'メディア' }));
    expect(screen.getByRole('tab', { name: 'メディア' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('メディアの中身')).toBeInTheDocument();
    expect(screen.queryByText('タイムラインの中身')).not.toBeInTheDocument();
    expect(screen.getByTestId('feed-tabs-underline')).toHaveStyle({ transform: 'translateX(100%)' });
    // 中身のパネルは、選ばれたタブに結びついている
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('メディア');
  });

  it('矢印キーで切り替わり、選ばれた側にフォーカスが移る。端では動かない', async () => {
    const user = userEvent.setup();
    renderTabs();
    screen.getByRole('tab', { name: 'タイムライン' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'メディア' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'メディア' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'メディア' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'タイムライン' })).toHaveFocus();
  });

  it('下線は滑って移るが、「動きを減らす」設定では滑らない（motion-reduce で transition を切る）', () => {
    renderTabs();
    const underline = screen.getByTestId('feed-tabs-underline');
    expect(underline).toHaveClass('transition-transform', 'motion-reduce:transition-none');
  });
});
