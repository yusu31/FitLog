import { fireEvent, screen, within } from '@testing-library/react';
import { installFakeApi, renderWithQuery } from '@/lib/test/fake-api';
import { VIDEO_GRID_MESSAGES } from './messages';
import { MyVideoGrid } from './my-video-grid';
import { MediaTab } from './media-tab';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const AVATAR = { body: 'A', hair: 1, hairColor: 'brown', shirtColor: 'teal', pantsColor: 'navy' };
const url = (id: string) => ({ [`/api/videos/${id}/url`]: { status: 200, body: { url: `https://s3.example/videos/${id}?sig=x`, expiresInSeconds: 300 } } });
const week = (unlocked: boolean, items: unknown[]) => ({ '/api/videos/week': { status: 200, body: { weekStart: '2026-11-16', unlocked, items } } });
const wItem = (id: string, name: string, mine = false) => ({
  id,
  recordId: `r-${id}`,
  recordedAt: '2026-11-18T01:00:00.000Z',
  visibleUntil: '2026-11-22T15:00:00.000Z',
  mine,
  author: { id: `u-${id}`, name, avatar: AVATAR },
});
const mItem = (id: string, localDate: string) => ({ id, recordId: `r-${id}`, recordedAt: `${localDate}T01:00:00.000Z`, localDate, visibleUntil: '2026-11-22T15:00:00.000Z' });

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

describe('MediaTab（ホームのメディアタブ。⑭-5）', () => {
  it('自分が直近7日に撮っていれば（unlocked）、仲間の動画も開ける。新しい順で、隅に日本時間の日付・時刻が出る。選ぶと全画面で開く', async () => {
    installFakeApi({
      ...week(true, [wItem('v1', 'はなこ'), { ...wItem('v2', 'たろう', true), recordedAt: '2026-11-19T12:30:00.000Z' }]),
      ...url('v1'),
      ...url('v2'),
    });
    renderWithQuery(<MediaTab />);
    const list = await screen.findByRole('list', { name: VIDEO_GRID_MESSAGES.mediaLabel });
    const tiles = within(list).getAllByRole('listitem');
    expect(tiles[0]).toHaveTextContent('11/19 21:30'); // 新しい動画が先
    expect(tiles[1]).toHaveTextContent('11/18 10:00');
    expect(list).toHaveClass('grid-cols-2'); // 2列（#679。3列から変更）
    expect(list).not.toHaveClass('grid-cols-3');
  });

  it('動画を選ぶと全画面の縦スワイプが開き、同じ並びで続く。各動画に記録の詳細へのリンクがあり、閉じると一覧にもどる（⑭-6）', async () => {
    installFakeApi({
      ...week(true, [wItem('v1', 'はなこ'), { ...wItem('v2', 'たろう', true), recordedAt: '2026-11-19T12:30:00.000Z' }]),
      ...url('v1'),
      ...url('v2'),
    });
    renderWithQuery(<MediaTab />);
    fireEvent.click(await screen.findByLabelText(VIDEO_GRID_MESSAGES.open('はなこ')));
    const dialog = screen.getByRole('dialog', { name: VIDEO_GRID_MESSAGES.viewerLabel });
    const slides = within(dialog).getAllByRole('region');
    expect(slides.map((x) => x.getAttribute('aria-label'))).toEqual(['自分', 'はなこ']); // 一覧と同じ新しい順
    const links = within(dialog).getAllByRole('link', { name: VIDEO_GRID_MESSAGES.openRecord });
    expect(links[0]).toHaveAttribute('href', '/record-detail?id=r-v2&from=me&back=home');
    expect(links[1]).toHaveAttribute('href', '/record-detail?id=r-v1&by=u-v1&back=home');
    fireEvent.click(within(dialog).getByRole('button', { name: VIDEO_GRID_MESSAGES.close }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('撮っていない人（unlocked でない）の全画面では、仲間の動画は「1本撮ると見られます」だけ', async () => {
    installFakeApi({ ...week(false, [wItem('v1', 'はなこ'), { ...wItem('v2', 'たろう', true), recordedAt: '2026-11-19T12:30:00.000Z' }]), ...url('v2') });
    renderWithQuery(<MediaTab />);
    fireEvent.click(await screen.findByLabelText(VIDEO_GRID_MESSAGES.open('自分')));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('region', { name: 'はなこ' })).toHaveTextContent(VIDEO_GRID_MESSAGES.locked);
  });

  it('直近7日にまだ撮っていないとき（unlocked でない）、仲間の動画はぼかして「1本撮ると見られます」。動画の URL は取りに行かない。撮る導線もある', async () => {
    installFakeApi(week(false, [wItem('v1', 'はなこ')]));
    renderWithQuery(<MediaTab />);
    expect(await screen.findByRole('img', { name: `はなこ: ${VIDEO_GRID_MESSAGES.locked}` })).toBeInTheDocument();
    expect(screen.queryByLabelText(VIDEO_GRID_MESSAGES.open('はなこ'))).not.toBeInTheDocument();
    expect(screen.getByText(VIDEO_GRID_MESSAGES.lockedNote)).toBeInTheDocument();
  });

  it('動画が1本もないときは、空の案内文（直近7日は まだ…）を出す。読み込み中は場所だけ取る', async () => {
    installFakeApi(week(true, []));
    renderWithQuery(<MediaTab />);
    expect(screen.getByLabelText(VIDEO_GRID_MESSAGES.loading)).toHaveAttribute('aria-busy', 'true');
    expect(await screen.findByText(VIDEO_GRID_MESSAGES.mediaEmpty)).toBeInTheDocument();
    expect(screen.getByText(VIDEO_GRID_MESSAGES.mediaEmptyHint)).toBeInTheDocument();
  });

  it('読み込めなかったときは、やさしい文言と「もう一度」', async () => {
    installFakeApi({ '/api/videos/week': { status: 500, body: { code: 'X', message: 'x' } } });
    renderWithQuery(<MediaTab />);
    expect(await screen.findByRole('alert')).toHaveTextContent(VIDEO_GRID_MESSAGES.loadFailed);
  });
});

describe('MyVideoGrid（自分の過去の動画のグリッド。A04-10）', () => {
  it('自分の動画は条件なしで開ける。日付の札つき。選ぶと自分の記録の詳細へ', async () => {
    installFakeApi({ '/api/videos/mine': { status: 200, body: { items: [mItem('v1', '2026-11-02')], nextCursor: null } }, ...url('v1') });
    renderWithQuery(<MyVideoGrid />);
    expect(await screen.findByRole('heading', { name: VIDEO_GRID_MESSAGES.gridLabel })).toBeInTheDocument();
    fireEvent.click(await screen.findByLabelText(VIDEO_GRID_MESSAGES.open('11/2')));
    expect(push).toHaveBeenCalledWith('/record-detail?id=r-v1&from=me&back=mePosts');
  });

  it('続きがあるときは「もっと見る」で nextCursor を渡して読む', async () => {
    installFakeApi({
      '/api/videos/mine': { status: 200, body: { items: [mItem('v1', '2026-11-02')], nextCursor: 'c1' } },
      '/api/videos/mine?cursor=c1': { status: 200, body: { items: [mItem('v0', '2026-10-30')], nextCursor: null } },
      ...url('v1'),
      ...url('v0'),
    });
    renderWithQuery(<MyVideoGrid />);
    fireEvent.click(await screen.findByRole('button', { name: VIDEO_GRID_MESSAGES.loadMore }));
    expect(await screen.findByLabelText(VIDEO_GRID_MESSAGES.open('10/30'))).toBeInTheDocument();
  });

  it('メディアタブと同じ2列で並ぶ（Issue #699）', async () => {
    installFakeApi({ '/api/videos/mine': { status: 200, body: { items: [mItem('v1', '2026-11-02')], nextCursor: null } }, ...url('v1') });
    renderWithQuery(<MyVideoGrid />);
    const list = await screen.findByRole('list', { name: VIDEO_GRID_MESSAGES.gridLabel });
    expect(list).toHaveClass('grid-cols-2');
    expect(list).not.toHaveClass('grid-cols-3');
  });

  it('空・失敗のときのやさしい文言', async () => {
    installFakeApi({ '/api/videos/mine': { status: 200, body: { items: [], nextCursor: null } } });
    const { unmount } = renderWithQuery(<MyVideoGrid />);
    expect(await screen.findByText(VIDEO_GRID_MESSAGES.emptyGrid)).toBeInTheDocument();
    unmount();
    installFakeApi({ '/api/videos/mine': { status: 500, body: { code: 'X', message: 'x' } } });
    renderWithQuery(<MyVideoGrid />);
    expect(await screen.findByRole('alert')).toHaveTextContent(VIDEO_GRID_MESSAGES.loadFailed);
  });
});
