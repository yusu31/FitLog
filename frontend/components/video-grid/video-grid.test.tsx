import { fireEvent, screen, within } from '@testing-library/react';
import { calls, installFakeApi, renderWithQuery } from '@/lib/test/fake-api';
import { VIDEO_GRID_MESSAGES } from './messages';
import { VideoGrid, type VideoGridItem } from './video-grid';

const ok = (id: string) => ({ [`/api/videos/${id}/url`]: { status: 200, body: { url: `https://s3.example/videos/${id}?sig=x`, expiresInSeconds: 300 } } });
const items: VideoGridItem[] = [
  { id: 'v1', label: 'たろう' },
  { id: 'v2', label: '自分', mine: true },
];

describe('VideoGrid（A14-2 動画のサムネの並び）', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('#679: columns を渡さない grid は今まで通り3列（195px 幅だけ2列）。「自分」タブの動画一覧はこちら', () => {
    installFakeApi({});
    renderWithQuery(<VideoGrid items={[{ id: 'v1', label: '11/2' }]} layout="grid" ariaLabel="過去の動画" />);
    expect(screen.getByRole('list', { name: '過去の動画' })).toHaveClass('grid-cols-3', 'max-[239px]:grid-cols-2');
  });

  it('⑭-5・#679: columns={2} は、どの幅でも2列。at を渡すと動画の隅に小さく出す（見られない動画にも）。ariaLabel で一覧の名前を変えられる', () => {
    installFakeApi({});
    renderWithQuery(<VideoGrid items={[{ id: 'v1', label: 'たろう', at: '12/7 21:30' }]} layout="grid" columns={2} locked ariaLabel="メディアの動画" />);
    const list = screen.getByRole('list', { name: 'メディアの動画' });
    expect(list).toHaveClass('grid-cols-2');
    expect(list).not.toHaveClass('grid-cols-3');
    expect(within(list).getByTestId('video-at')).toHaveClass('font-normal');
    expect(within(list).getByTestId('video-at')).toHaveTextContent('12/7 21:30');
    expect(within(list).getByText('21:30')).toHaveClass('max-[239px]:hidden'); // 195px 幅では日付だけ
  });

  it('見られるとき（locked でない）は、動画ごとに署名付き URL をもらい、先頭の1コマをサムネにする（音なし・自動再生しない）', async () => {
    installFakeApi({ ...ok('v1'), ...ok('v2') });
    const { container } = renderWithQuery(<VideoGrid items={items} layout="strip" />);
    await vi.waitFor(() => expect(container.querySelectorAll('video')).toHaveLength(2));
    const video = container.querySelector('video')!;
    expect(video.getAttribute('src')).toBe('https://s3.example/videos/v1?sig=x#t=0.1');
    expect(video).toHaveProperty('muted', true);
    expect(video).not.toHaveAttribute('autoplay');
    expect(screen.getByLabelText(VIDEO_GRID_MESSAGES.stripLabel)).toBeInTheDocument();
  });

  it('locked のとき、仲間の動画はぼかして「1本撮ると見られます」を出し、URL を取りに行かない。自分の動画（mine）は見られる', async () => {
    installFakeApi({ ...ok('v2') });
    const { container } = renderWithQuery(<VideoGrid items={items} layout="strip" locked />);
    expect(screen.getByRole('img', { name: `たろう: ${VIDEO_GRID_MESSAGES.locked}` })).toBeInTheDocument();
    expect(screen.queryByLabelText(VIDEO_GRID_MESSAGES.open('たろう'))).not.toBeInTheDocument();
    expect(screen.getByLabelText(VIDEO_GRID_MESSAGES.open('自分'))).toBeInTheDocument();
    await vi.waitFor(() => expect(container.querySelectorAll('video')).toHaveLength(1));
    // 仲間の動画の URL は呼ばれていない（条件外では URL を出さない）
    expect(calls.some((c) => c.includes('/videos/v1/'))).toBe(false);
  });

  it('タップすると、その動画の id で onSelect が呼ばれる', async () => {
    installFakeApi({ ...ok('v1'), ...ok('v2') });
    const onSelect = vi.fn();
    renderWithQuery(<VideoGrid items={items} layout="grid" onSelect={onSelect} />);
    fireEvent.click(screen.getByLabelText(VIDEO_GRID_MESSAGES.open('たろう')));
    expect(onSelect).toHaveBeenCalledWith('v1');
    expect(screen.getByLabelText(VIDEO_GRID_MESSAGES.gridLabel)).toBeInTheDocument();
  });

  it('locked の仲間の動画は押せない（button ではない）。onSelect は呼ばれず、自分の動画だけが選べる。日付・時刻（at）も見られない枠に出る', () => {
    installFakeApi({ ...ok('v2') });
    const onSelect = vi.fn();
    renderWithQuery(
      <VideoGrid
        items={[
          { id: 'v1', label: 'たろう', at: '12/7 21:30' },
          { id: 'v2', label: '自分', mine: true, at: '12/6 08:00' },
        ]}
        layout="grid"
        columns={2}
        locked
        onSelect={onSelect}
      />,
    );
    const locked = screen.getByRole('img', { name: `たろう: ${VIDEO_GRID_MESSAGES.locked}` });
    expect(locked.tagName).not.toBe('BUTTON');
    expect(within(locked).getByTestId('video-at')).toHaveTextContent('12/7 21:30');
    fireEvent.click(locked);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(VIDEO_GRID_MESSAGES.open('自分')));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('v2');
  });

  it('at が日付だけ（時刻なし）でも崩れず、時刻の span は出さない。at が無ければ札ごと出さない', () => {
    installFakeApi({});
    const { container } = renderWithQuery(
      <VideoGrid
        items={[
          { id: 'v1', label: 'たろう', at: '12/7' },
          { id: 'v2', label: 'はなこ' },
        ]}
        layout="grid"
        locked
      />,
    );
    const stamps = screen.getAllByTestId('video-at');
    expect(stamps).toHaveLength(1);
    expect(stamps[0]).toHaveTextContent('12/7');
    expect(stamps[0]!.querySelector('span')).toBeNull();
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });

  it('URL を取れなかった（403・404）動画は、枠だけ「再生できませんでした」と出す', async () => {
    installFakeApi({ '/api/videos/v1/url': { status: 403, body: { code: 'VIDEO_LOCKED', message: 'x', details: null } } });
    renderWithQuery(<VideoGrid items={[items[0]!]} layout="grid" />);
    const tile = screen.getByLabelText(VIDEO_GRID_MESSAGES.open('たろう'));
    expect(await within(tile).findByText(VIDEO_GRID_MESSAGES.unavailable)).toBeInTheDocument();
    expect(tile.querySelector('video')).toBeNull();
  });

  it('再生できない形式（読み込みエラー）のサムネも、責めずに伝える', async () => {
    installFakeApi({ ...ok('v1') });
    const { container } = renderWithQuery(<VideoGrid items={[items[0]!]} layout="grid" />);
    await vi.waitFor(() => expect(container.querySelector('video')).not.toBeNull());
    // 1回目は URL を取り直す（期限切れの URL のことがある）。2回目も失敗したら案内を出す
    fireEvent.error(container.querySelector('video')!);
    await vi.waitFor(() => expect(container.querySelector('video')).not.toBeNull());
    fireEvent.error(container.querySelector('video')!);
    expect(await screen.findByText(VIDEO_GRID_MESSAGES.unavailable)).toBeInTheDocument();
  });

  it('0本のときは、並びごとの空の案内を出す', () => {
    installFakeApi({});
    const { unmount } = renderWithQuery(<VideoGrid items={[]} layout="strip" />);
    expect(screen.getByText(VIDEO_GRID_MESSAGES.emptyStrip)).toBeInTheDocument();
    unmount();
    renderWithQuery(<VideoGrid items={[]} layout="grid" />);
    expect(screen.getByText(VIDEO_GRID_MESSAGES.emptyGrid)).toBeInTheDocument();
  });
});
