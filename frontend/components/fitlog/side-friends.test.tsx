import { fireEvent, screen } from '@testing-library/react';
import { installFakeApi, renderWithQuery } from '@/lib/test/fake-api';
import { SideFriends } from './side-friends';

afterEach(() => vi.unstubAllGlobals());

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches, addEventListener: () => {}, removeEventListener: () => {} }));
}

const EXERCISES = [
  { id: 'e-bench', name: 'ベンチプレス', bodyPart: 'chest', isCustom: false, trialWeightKg: 40, trialReps: 10 },
  { id: 'e-squat', name: 'スクワット', bodyPart: 'legs', isCustom: false, trialWeightKg: 40, trialReps: 10 },
];

describe('SideFriends（PC の右の列）', () => {
  it('スマホ幅（lg 未満）では何も出さない', () => {
    installFakeApi({});
    stubMatchMedia(false);
    renderWithQuery(<SideFriends />);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('PC 幅（lg 以上）では、一番上に検索窓、その下に「仲間の今日」を出す（⑭-1）', () => {
    installFakeApi({});
    stubMatchMedia(true);
    renderWithQuery(<SideFriends />);
    const aside = screen.getByRole('complementary', { name: '検索と仲間の今日' });
    expect(aside).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: '種目・設定を探す' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '仲間の今日' })).toBeInTheDocument();
  });

  it('検索: 種目は押すとその種目の記録を始める所へ、設定はその設定へ移る（種目は打ち始めてから取る）', async () => {
    installFakeApi({ 'GET /api/exercises': { status: 200, body: EXERCISES } });
    stubMatchMedia(true);
    renderWithQuery(<SideFriends />);
    const box = screen.getByRole('searchbox', { name: '種目・設定を探す' });

    fireEvent.change(box, { target: { value: 'ベンチ' } });
    expect(await screen.findByRole('link', { name: /ベンチプレス/ })).toHaveAttribute('href', '/record?exercise=e-bench');
    expect(screen.queryByRole('link', { name: /スクワット/ })).not.toBeInTheDocument();

    fireEvent.change(box, { target: { value: '通知' } });
    expect(await screen.findByRole('link', { name: /^おしらせ/ })).toHaveAttribute('href', '/notifications');
  });

  it('検索: どれにも当たらないときは、別の言葉を勧める', async () => {
    installFakeApi({ 'GET /api/exercises': { status: 200, body: EXERCISES } });
    stubMatchMedia(true);
    renderWithQuery(<SideFriends />);
    fireEvent.change(screen.getByRole('searchbox', { name: '種目・設定を探す' }), { target: { value: 'ぜったいに無い言葉' } });
    expect(await screen.findByText('見つかりませんでした。別の言葉で探してみてください')).toBeInTheDocument();
  });
});
