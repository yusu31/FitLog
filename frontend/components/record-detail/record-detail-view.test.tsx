import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getCopyPlan, resetCopyPlan } from '@/lib/copy-plan';
import { FORBIDDEN_WORDS } from '@/lib/forbidden-words';
import { calls, installFakeApi, renderWithQuery, restRecord, runRecord, workout } from '@/lib/test/fake-api';
import { RecordDetailView } from './record-detail-view';

// 詳細画面の枠（AppShell＝ログイン確認・下のタブ・PC の3列）は app-shell.test.tsx で確かめる。ここでは中身だけを見る（02-10 R-NAV-1）
vi.mock('@/components/fitlog/app-shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/fitlog/app-shell')>()),
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

let search = 'id=r1&from=me';
const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => '/record-detail/',
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock('./route-map', () => ({
  RouteMap: ({ route, ghost }: { route: { coordinates: unknown[] }; ghost?: { coordinates: unknown[] } }) => (
    <div data-testid="route-map" data-points={route.coordinates.length} data-ghost-points={ghost?.coordinates.length} />
  ),
}));
vi.mock('@/lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: { user: { id: 'u1' } }, isPending: false }) },
}));

const ok = (body: unknown) => ({ status: 200, body });
const REC = '/api/records/r1';
const REACTIONS = '/api/records/r1/reactions';
const COMMENTS = '/api/records/r1/comments';
const ME = { id: 'u1', name: 'わたし', avatar: { body: 'normal', hair: 'short', hairColor: 'black', shirtColor: 'navy', pantsColor: 'gray' } };
const HANAKO = { ...ME, id: 'u2', name: 'はなこ' };
const comment = (id: string, body: string, author = HANAKO) => ({ id, recordId: 'r1', body, createdAt: '2026-11-02T10:11:00.000Z', author });
// スタンプ・コメントは空が既定。テストごとに上書きできる
const install = (routes: Parameters<typeof installFakeApi>[0]) =>
  installFakeApi({
    [REACTIONS]: ok({ items: [] }),
    [COMMENTS]: ok({ items: [] }),
    '/api/groups/current': ok({ id: 'g1', name: 'チーム', members: [ME, HANAKO] }),
    ...routes,
  });
// workout() は localDate の 03:00Z に記録した扱い。前回の問い合わせは before=その時刻
const prevUrl = (exercise: string, date = '2026-10-22') =>
  `/api/exercises/${exercise}/previous?before=${encodeURIComponent(`${date}T03:00:00.000Z`)}`;

const squat = { id: 'sq', name: 'スクワット', sets: [[60, 10], [60, 8]] as [number, number][] };
const prev = (sets: [number, number][], best: number | null) => ({
  previous: sets.length === 0 ? null : { recordedAt: '2026-10-20T03:00:00.000Z', sets: sets.map(([weightKg, reps], i) => ({ setNo: i + 1, weightKg, reps })) },
  personalBest: best === null ? null : { weightKg: 60, reps: best / 60, volume: best },
});

beforeEach(() => {
  search = 'id=r1&from=me';
  replace.mockReset();
  push.mockReset();
  resetCopyPlan();
});
afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

describe('RecordDetailView（S-21 記録の詳細）', () => {
  // B14b: 自分の記録だけに「約○kcal」。体重が無い・時間が測れない（kcal が null）なら出さない。仲間の記録では問い合わせない
  describe('約○kcal（B14b）', () => {
    const CAL = '/api/body/calories/r1';
    const cal = (kcal: number | null) => ok({ recordId: 'r1', kcal, mets: kcal ? 5 : null, durationSec: kcal ? 3600 : null, weightKg: kcal ? 60 : null, reason: kcal ? null : 'NO_WEIGHT' });

    it('自分の筋トレに「約 312 kcal」を出す', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)), [CAL]: cal(312) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByTestId('record-kcal')).toHaveTextContent('約 312 kcal');
    });

    it('kcal が null（体重なし・時間が測れない）のときは出さない', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)), [CAL]: cal(null) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'いつものメニューに保存' });
      await waitFor(() => expect(calls).toContain(`GET ${CAL}`));
      expect(screen.queryByTestId('record-kcal')).not.toBeInTheDocument();
    });

    it('仲間の記録では問い合わせず、出さない', async () => {
      search = 'id=r1&by=u2';
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), '/api/exercises': ok([]) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'コピーして始める' });
      expect(screen.queryByTestId('record-kcal')).not.toBeInTheDocument();
      expect(calls).not.toContain(`GET ${CAL}`);
    });
  });

  describe('戻り先（02-9 N3）', () => {
    it('通知から開いた（back=notifications）ら、通知へ戻る。仲間の記録でも「コピーして始める」は出る', async () => {
      search = 'id=r1&by=u2&back=notifications';
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), '/api/exercises': ok([]) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'コピーして始める' });
      expect(screen.getByRole('link', { name: '通知へ戻る' })).toHaveAttribute('href', '/notifications');
    });

    it('仲間タブで自分の記録を開いた（from=me&back=friends）ら、自分ではなく仲間へ戻る', async () => {
      search = 'id=r1&from=me&back=friends';
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'いつものメニューに保存' });
      expect(screen.getByRole('link', { name: '仲間へ戻る' })).toHaveAttribute('href', '/friends');
    });

    it('戻り先が無ければ、自分の記録は記録タブへ（02-10 R-NAV-2: したことを見る所が親）', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'いつものメニューに保存' });
      expect(screen.getByRole('link', { name: '記録へ戻る' })).toHaveAttribute('href', '/log');
    });

    it('タイムライン（ホーム）から来たら、ホームへ戻る（back=home。02-10 指摘⑩）', async () => {
      search = 'id=r1&by=u2&back=home';
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), '/api/exercises': ok([]) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'コピーして始める' });
      expect(screen.getByRole('link', { name: 'ホームへ戻る' })).toHaveAttribute('href', '/home');
    });

    it('仲間のプロフィールから来たら、その仲間のプロフィールへ戻る（back=member）', async () => {
      search = 'id=r1&by=u2&back=member';
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), '/api/exercises': ok([]) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'コピーして始める' });
      expect(screen.getByRole('link', { name: 'プロフィールにもどる' })).toHaveAttribute('href', '/member?id=u2');
    });

    it('知らない戻り先（外のサイト）は受けない', async () => {
      search = 'id=r1&by=u2&back=https://evil.example';
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), '/api/exercises': ok([]) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'コピーして始める' });
      expect(screen.getByRole('link', { name: 'ホームへ戻る' })).toHaveAttribute('href', '/home');
    });
  });

  describe('いつものメニューに保存（F3）', () => {
    it('自分の筋トレ（セットあり）には「いつものメニューに保存」が出る', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('button', { name: 'いつものメニューに保存' })).toBeInTheDocument();
    });

    it('仲間の記録・自分のランには出ない', async () => {
      search = 'id=r1&by=u2';
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), '/api/exercises': ok([]), '/api/groups/current': ok({ id: 'g1', name: 'チーム', members: [ME, HANAKO] }) });
      const { unmount } = renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: 'コピーして始める' });
      expect(screen.queryByRole('button', { name: 'いつものメニューに保存' })).not.toBeInTheDocument();
      unmount();

      search = 'id=r1&from=me';
      install({ [REC]: ok(runRecord('r1', '2026-10-22', 5000, 1800)) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('heading', { level: 1, name: 'ラン' });
      expect(screen.queryByRole('button', { name: 'いつものメニューに保存' })).not.toBeInTheDocument();
    });
  });

  describe('メニューのコピー（F-24）', () => {
    const GROUP = { id: 'g1', name: 'チーム', members: [ME, HANAKO] };
    const MY_EXERCISES = [{ id: 'e-bench', name: 'ベンチプレス', bodyPart: 'chest', isCustom: false, trialWeightKg: null, trialReps: null }];
    const friendRoutes = (extra: Parameters<typeof installFakeApi>[0] = {}) =>
      install({
        [REC]: ok(workout('r1', '2026-10-22', [squat])),
        '/api/exercises': ok(MY_EXERCISES),
        '/api/groups/current': ok(GROUP),
        ...extra,
      });

    it('仲間の足跡から来た筋トレ（by つき）には「コピーして始める」が出る。自分の記録・ランには出ない', async () => {
      search = 'id=r1&by=u2';
      friendRoutes();
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('button', { name: 'コピーして始める' })).toBeInTheDocument();
    });

    it('自分の記録（from=me）には出ない', async () => {
      search = 'id=r1&from=me&by=u2';
      friendRoutes({ [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('heading', { level: 1, name: '筋トレ' });
      expect(screen.queryByRole('button', { name: 'コピーして始める' })).not.toBeInTheDocument();
    });

    it('押すと、自分に無い種目を作り、記録は作らず、記録画面へ「やる予定」を渡す', async () => {
      search = 'id=r1&by=u2';
      friendRoutes({ 'POST /api/exercises': { status: 201, body: { id: 'e-new', name: 'スクワット', bodyPart: 'chest', isCustom: true, trialWeightKg: null, trialReps: null } } });
      renderWithQuery(<RecordDetailView />);
      await userEvent.click(await screen.findByRole('button', { name: 'コピーして始める' }));
      await waitFor(() => expect(push).toHaveBeenCalledWith('/record?exercise=e-new&plan=1'));
      expect(calls).toContain('POST /api/exercises');
      expect(calls.filter((c) => c.startsWith('POST /api/records'))).toHaveLength(0);
      expect(getCopyPlan()).toMatchObject({ fromUserId: 'u2', fromName: 'はなこ', used: false, items: [{ exerciseId: 'e-new', name: 'スクワット', sets: [{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 8 }] }] });
    });

    it('自分の一覧に同じ名前の種目があれば、新しく作らずそれを使う', async () => {
      search = 'id=r1&by=u2';
      friendRoutes({ '/api/exercises': ok([...MY_EXERCISES, { id: 'e-mine-sq', name: 'スクワット', bodyPart: 'legs', isCustom: false, trialWeightKg: null, trialReps: null }]) });
      renderWithQuery(<RecordDetailView />);
      await userEvent.click(await screen.findByRole('button', { name: 'コピーして始める' }));
      await waitFor(() => expect(push).toHaveBeenCalledWith('/record?exercise=e-mine-sq&plan=1'));
      expect(calls).not.toContain('POST /api/exercises');
    });

    it('電波がないときは押せない', async () => {
      search = 'id=r1&by=u2';
      friendRoutes();
      renderWithQuery(<RecordDetailView />);
      const button = await screen.findByRole('button', { name: 'コピーして始める' });
      act(() => onlineManager.setOnline(false));
      await waitFor(() => expect(button).toBeDisabled());
    });

    it('コピーして始めた記録には「◯◯さんから」の札。抜けた仲間なら「仲間から」', async () => {
      search = 'id=r1&from=me';
      install({ [REC]: ok({ ...workout('r1', '2026-10-22', [squat]), copiedFrom: { name: 'はなこ' } }), [prevUrl('sq')]: ok(prev([], null)) });
      const { unmount } = renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('はなこさんから')).toBeInTheDocument();
      unmount();
      install({ [REC]: ok({ ...workout('r1', '2026-10-22', [squat]), copiedFrom: { name: null } }), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('仲間から')).toBeInTheDocument();
    });
  });

  describe('あとから記録（late。F-21）', () => {
    it('時刻を出さず、「あとから記録」の札を出す', async () => {
      install({ [REC]: ok({ ...workout('r1', '2026-10-22', [squat]), late: true }), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('heading', { level: 1, name: '筋トレ' });
      expect(screen.getByText('あとから記録')).toBeInTheDocument();
      expect(screen.queryByText(/12:00/)).not.toBeInTheDocument();
    });

    it('ふつうの記録には札を出さず、時刻を出す', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('heading', { level: 1, name: '筋トレ' });
      expect(screen.queryByText('あとから記録')).not.toBeInTheDocument();
      expect(screen.getByText(/12:00/)).toBeInTheDocument();
    });
  });

  describe('筋トレ', () => {
    it('種類・日時（日本時間）・種目ごとのセット（重量×回数）を出す', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([[60, 10], [60, 8]], 600)) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('heading', { level: 1, name: '筋トレ' })).toBeInTheDocument();
      expect(screen.getByText('10/22')).toBeInTheDocument();
      expect(screen.getByText(/12:00/)).toBeInTheDocument();
      const section = screen.getByRole('region', { name: 'スクワット' });
      expect(section).toHaveTextContent('セット1');
      expect(section).toHaveTextContent('60kg × 10');
      expect(section).toHaveTextContent('セット2');
      expect(section).toHaveTextContent('60kg × 8');
    });

    it('自重（0kg）は「自重 × 回数」', async () => {
      install({
        [REC]: ok(workout('r1', '2026-10-22', [{ id: 'pu', name: '腕立て', sets: [[0, 15]] }])),
        [prevUrl('pu')]: ok(prev([], null)),
      });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('自重 × 15')).toBeInTheDocument();
    });

    it('セットごとにゴーストの結果（上回り・同じ・下回り）と自己ベストを出す', async () => {
      install({
        [REC]: ok(workout('r1', '2026-10-22', [{ id: 'sq', name: 'スクワット', sets: [[60, 12], [60, 10], [60, 8]] }])),
        // 前回は 60×10 を3セット。過去の最大は 600
        [prevUrl('sq')]: ok(prev([[60, 10], [60, 10], [60, 10]], 600)),
      });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('前回超え +2')).toBeInTheDocument(); // セット1
      expect(screen.queryByText('前回と おなじ')).not.toBeInTheDocument(); // セット2は変化なしなので出さない（A05-2）
      expect(screen.getByText('ちゃんと 記録したよ。むりしない日もOK')).toBeInTheDocument(); // セット3
      expect(screen.getAllByText('ベスト')).toHaveLength(1); // 60×12=720 だけが 600 を超える
    });

    it('前回が無い種目は、結果の行を出さない（比べる相手がいない。A05-2）', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByText('60kg × 10');
      expect(screen.queryByText('記録したよ')).not.toBeInTheDocument();
    });

    it('セットが0件でも崩れず、案内を出す', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [])) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('セットは まだありません')).toBeInTheDocument();
    });

    it('セットが多数（10件）でも、そのぶんだけ並ぶ', async () => {
      const many = Array.from({ length: 10 }, (_, i) => [20 + i, 10] as [number, number]);
      install({
        [REC]: ok(workout('r1', '2026-10-22', [{ id: 'sq', name: 'スクワット', sets: many }])),
        [prevUrl('sq')]: ok(prev([], null)),
      });
      renderWithQuery(<RecordDetailView />);
      const section = await screen.findByRole('region', { name: 'スクワット' });
      expect(section.querySelectorAll('li')).toHaveLength(10);
    });

    it('セットが1件でも、そのぶんだけ並ぶ', async () => {
      install({
        [REC]: ok(workout('r1', '2026-10-22', [{ id: 'sq', name: 'スクワット', sets: [[60, 10]] }])),
        [prevUrl('sq')]: ok(prev([], null)),
      });
      renderWithQuery(<RecordDetailView />);
      const section = await screen.findByRole('region', { name: 'スクワット' });
      expect(section.querySelectorAll('li')).toHaveLength(1);
    });

    it('前回の取得が失敗しても、セットの値は出す（結果だけ出さない）', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: { status: 500, body: {} } });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('60kg × 10')).toBeInTheDocument();
      expect(screen.queryByText('記録したよ')).not.toBeInTheDocument();
    });

    it('自分の記録でない（from=me が無い）ときは、前回を取りに行かず結果も出さない', async () => {
      search = 'id=r1';
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('60kg × 10')).toBeInTheDocument();
      expect(calls.filter((c) => c.includes("/previous"))).toEqual([]);
      expect(screen.queryByText('ベスト')).not.toBeInTheDocument();
    });
  });

  describe('2秒動画（F-13）', () => {
    it('videoId がある記録には動画を出し、無い記録には出さない', async () => {
      install({
        [REC]: ok({ ...workout('r1', '2026-10-22', [squat]), videoId: 'v1' }),
        [prevUrl('sq')]: ok(prev([], null)),
        '/api/videos/v1/url': ok({ url: 'https://s3.example/v', expiresInSeconds: 300 }),
      });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByLabelText('2秒ラストレップの動画')).toBeInTheDocument();
    });

    it('videoId が無い記録では、動画の URL を取りに行かない', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('heading', { level: 1, name: '筋トレ' });
      expect(calls.some((c) => c.includes('/api/videos/'))).toBe(false);
    });
  });

  describe('ラン', () => {
    it.each([
      ['通常', 5200, 1930, '5.2km', '32:10', '6:11/km'],
      ['下限（0.1km・1分）', 100, 60, '0.1km', '1:00', '10:00/km'],
      ['上限（200km・24時間）', 200000, 86400, '200.0km', '24:00:00', '7:12/km'],
    ])('%s: 距離・時間・ペースを出す', async (_n, d, t, dist, dur, pace) => {
      install({ [REC]: ok(runRecord('r1', '2026-10-22', d, t)) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('heading', { level: 1, name: 'ラン' })).toBeInTheDocument();
      expect(screen.getByText(dist)).toBeInTheDocument();
      expect(screen.getByText(dur)).toBeInTheDocument();
      expect(screen.getByText(pace)).toBeInTheDocument();
    });

    // F-15: GPX から保存したランだけ、ルートの地図を出す（手入力のランには出さない）
    it('route があるランは、距離・時間・ペースの下にルートの地図を出す', async () => {
      const route = { type: 'LineString', coordinates: [[139.7, 35.6], [139.8, 35.7], [139.9, 35.8]] };
      install({ [REC]: ok({ ...runRecord('r1', '2026-10-22', 5200, 1930), run: { distanceM: 5200, durationS: 1930, route } }) });
      renderWithQuery(<RecordDetailView />);
      const map = await screen.findByTestId('route-map');
      expect(map).toHaveAttribute('data-points', '3');
      expect(screen.getByText('5.2km')).toBeInTheDocument(); // 数字は地図があっても出る
    });

    // F-17: 自分のルート付きランに、前回のルートを点線で重ね、凡例を出す
    it('previousRun があれば、地図に前回のルートを渡し、凡例（日付・距離・ペース）を出す', async () => {
      const route = { type: 'LineString', coordinates: [[139.7, 35.6], [139.8, 35.7], [139.9, 35.8]] };
      const previousRun = { recordId: 'r0', recordedAt: '2026-10-20T03:00:00.000Z', distanceM: 4200, durationS: 1800, route: { type: 'LineString', coordinates: [[139.7, 35.6], [139.75, 35.65]] } };
      install({ [REC]: ok({ ...runRecord('r1', '2026-10-22', 5200, 1930), run: { distanceM: 5200, durationS: 1930, route }, previousRun }) });
      renderWithQuery(<RecordDetailView />);
      const map = await screen.findByTestId('route-map');
      expect(map).toHaveAttribute('data-ghost-points', '2');
      expect(screen.getByText('点線は前回（10/20・4.2km・7:09/km）')).toBeInTheDocument();
    });

    it('previousRun が無ければ、前回の線も凡例も出さない', async () => {
      const route = { type: 'LineString', coordinates: [[139.7, 35.6], [139.8, 35.7], [139.9, 35.8]] };
      install({ [REC]: ok({ ...runRecord('r1', '2026-10-22', 5200, 1930), run: { distanceM: 5200, durationS: 1930, route } }) });
      renderWithQuery(<RecordDetailView />);
      const map = await screen.findByTestId('route-map');
      expect(map).not.toHaveAttribute('data-ghost-points');
      expect(screen.queryByText(/点線は前回/)).not.toBeInTheDocument();
    });

    it('route が無い（手入力の）ランには、地図を出さない', async () => {
      install({ [REC]: ok(runRecord('r1', '2026-10-22', 5200, 1930)) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('5.2km')).toBeInTheDocument();
      expect(screen.queryByTestId('route-map')).not.toBeInTheDocument();
    });

    it('距離が 0 のような壊れた値でも落ちず、ペースは「—」', async () => {
      install({ [REC]: ok(runRecord('r1', '2026-10-22', 0, 600)) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('—')).toBeInTheDocument();
    });
  });

  it('休みは「おやすみ」と責めない一言', async () => {
    install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
    renderWithQuery(<RecordDetailView />);
    expect(await screen.findByRole('heading', { level: 1, name: 'おやすみ' })).toBeInTheDocument();
    expect(screen.getByText(/休むのも 記録のひとつ/)).toBeInTheDocument();
  });

  describe('読み込めないとき', () => {
    it('読み込み中は仮の表示を出す', () => {
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      renderWithQuery(<RecordDetailView />);
      expect(screen.getByLabelText('読み込み中')).toHaveAttribute('aria-busy', 'true');
    });

    it('404（無い・他人の記録）は、責めない文言の画面。もどるリンクつき', async () => {
      install({ [REC]: { status: 404, body: { code: 'RECORD_NOT_FOUND', message: 'x', details: null } } });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('heading', { name: '記録が見つかりませんでした' })).toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: '記録へ戻る' })[0]).toHaveAttribute('href', '/log');
      expect(screen.queryByRole('button', { name: /消す/ })).not.toBeInTheDocument();
    });

    it('id が無いときも 404 の画面（APIは呼ばない）。from=me が無ければ戻り先はホーム（タイムライン）', async () => {
      search = '';
      install({});
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('heading', { name: '記録が見つかりませんでした' })).toBeInTheDocument();
      expect(calls).toEqual([]);
      expect(screen.getAllByRole('link', { name: 'ホームへ戻る' })[0]).toHaveAttribute('href', '/home');
    });

    it('5xx は「読み込めませんでした」（内部の事情を出さない）', async () => {
      install({ [REC]: { status: 500, body: { code: 'X', message: 'stack trace', details: null } } });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('alert')).toHaveTextContent('読み込めませんでした');
      expect(screen.queryByText('stack trace')).not.toBeInTheDocument();
    });

    it('通信できないときも「読み込めませんでした」', async () => {
      install({});
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('alert')).toHaveTextContent('読み込めませんでした');
    });
  });

  describe('取り消し（自分の記録だけ）', () => {
    const DEL = 'DELETE /api/records/r1';
    const open = async () => {
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: /この記録を 消す/ }));
      return user;
    };

    it('自分の記録（from=me）に入口がある。押すと確認が出て、ここでは何も送らない', async () => {
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      renderWithQuery(<RecordDetailView />);
      await open();
      expect(screen.getByRole('alertdialog')).toHaveTextContent('この記録を 消しますか？');
      expect(calls.filter((c) => c.startsWith('DELETE'))).toHaveLength(0);
    });

    it('筋トレの確認には「中のセットも一緒に消えます」を添える', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([], null)) });
      renderWithQuery(<RecordDetailView />);
      await open();
      expect(screen.getByRole('alertdialog')).toHaveTextContent('中のセットも一緒に消えます');
    });

    it('from=me が無い記録（仲間の記録など）には入口を出さない', async () => {
      search = 'id=r1';
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('heading', { level: 1, name: 'おやすみ' });
      expect(screen.queryByRole('button', { name: /消す/ })).not.toBeInTheDocument();
    });

    it('「やめる」で閉じる。何も送らない', async () => {
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      renderWithQuery(<RecordDetailView />);
      const user = await open();
      await user.click(screen.getByRole('button', { name: 'やめる' }));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(calls.filter((c) => c.startsWith('DELETE'))).toHaveLength(0);
    });

    it('「削除する」で DELETE を送り、成功したら自分タブへ戻る', async () => {
      install({ [REC]: ok(restRecord('r1', '2026-10-22')), [DEL]: { status: 204 }, '/api/records?limit=20': ok({ items: [], nextCursor: null }) });
      renderWithQuery(<RecordDetailView />);
      const user = await open();
      await user.click(screen.getByRole('button', { name: '削除する' }));
      await waitFor(() => expect(replace).toHaveBeenCalledWith('/me'));
      expect(calls.filter((c) => c.startsWith('DELETE'))).toEqual([DEL]);
    });

    it('消せなかったら（5xx）画面に残り、責めない文言を出す', async () => {
      install({ [REC]: ok(restRecord('r1', '2026-10-22')), [DEL]: { status: 500, body: { code: 'X', message: 'boom', details: null } } });
      renderWithQuery(<RecordDetailView />);
      const user = await open();
      await user.click(screen.getByRole('button', { name: '削除する' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('消せませんでした');
      expect(replace).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /この記録を 消す/ })).toBeEnabled();
    });

    it('電波が無いときは押せず、理由を言う', async () => {
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('heading', { level: 1, name: 'おやすみ' });
      onlineManager.setOnline(false);
      await waitFor(() => expect(screen.getByRole('button', { name: /この記録を 消す/ })).toBeDisabled());
      expect(screen.getByText('電波があるときだけ 消せます')).toBeInTheDocument();
    });
  });

  describe('スタンプとコメント', () => {
    const rest = { [REC]: ok(restRecord('r1', '2026-10-22')) };
    // 自分の記録（from=me）にはスタンプを押せない（U11）。押すテストは仲間の記録として開く
    beforeEach(() => {
      search = 'id=r1&by=u2';
    });

    it('スタンプの数と自分が付けたものをサーバーの値で出す。休みには休み用の2つだけ', async () => {
      install({ ...rest, [REACTIONS]: ok({ items: [{ stampKey: 'rest_slow', count: 2, mine: 'x1', by: [] }] }) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('button', { name: 'ゆっくりね 2' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'またあした' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.queryByRole('button', { name: 'ナイス' })).not.toBeInTheDocument();
    });

    it('筋トレには4つのスタンプ。空（だれも付けていない）なら数を出さない', async () => {
      install({ [REC]: ok(workout('r1', '2026-10-22', [])) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('button', { name: 'ナイス' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('list', { name: 'スタンプ' }).querySelectorAll('button')).toHaveLength(5);
    });

    it('押すと POST で付け、取り直した値を出す', async () => {
      install({
        ...rest,
        [REACTIONS]: [ok({ items: [] }), ok({ items: [{ stampKey: 'rest_again', count: 1, mine: 'rx', by: [] }] })],
        ['POST ' + REACTIONS]: { status: 201, body: { id: 'rx', recordId: 'r1', stampKey: 'rest_again' } },
      });
      renderWithQuery(<RecordDetailView />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: 'またあした' }));
      expect(await screen.findByRole('button', { name: 'またあした 1' })).toHaveAttribute('aria-pressed', 'true');
      expect(calls).toContain('POST ' + REACTIONS);
    });

    it('付けているスタンプを押すと DELETE で外す', async () => {
      install({
        ...rest,
        [REACTIONS]: ok({ items: [{ stampKey: 'rest_slow', count: 1, mine: 'x1', by: [] }] }),
        ['DELETE ' + REACTIONS + '/x1']: { status: 204 },
      });
      renderWithQuery(<RecordDetailView />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: 'ゆっくりね 1' }));
      await waitFor(() => expect(calls).toContain('DELETE ' + REACTIONS + '/x1'));
    });

    it('スタンプを送れなかったら（5xx）責めない文言', async () => {
      install({ ...rest, ['POST ' + REACTIONS]: { status: 500, body: { code: 'X', message: 'boom', details: null } } });
      renderWithQuery(<RecordDetailView />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: 'またあした' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('スタンプを送れませんでした');
    });

    it('U11: 自分の記録では、押すボタンを出さず、もらったスタンプだけを数つきで出す', async () => {
      search = 'id=r1&from=me';
      install({ ...rest, [REACTIONS]: ok({ items: [{ stampKey: 'rest_slow', count: 2, mine: null, by: [] }] }) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByRole('img', { name: 'ゆっくりね 2' })).toBeInTheDocument();
      expect(screen.getByRole('list', { name: 'もらったスタンプ' }).querySelectorAll('button')).toHaveLength(0);
      expect(screen.queryByRole('button', { name: 'ゆっくりね 2' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'またあした' })).not.toBeInTheDocument();
    });

    it('U11: 自分の記録でまだスタンプが無いときは、その旨を出す', async () => {
      search = 'id=r1&from=me';
      install(rest);
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('まだスタンプはもらっていないよ')).toBeInTheDocument();
    });

    it('コメントが0件なら「まだないよ」', async () => {
      install(rest);
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('コメントは まだないよ')).toBeInTheDocument();
    });

    it('コメントは API の順（古い順）に出し、削除ボタンは自分のコメントにだけ付く', async () => {
      install({ ...rest, [COMMENTS]: ok({ items: [comment('c1', 'ナイス！'), comment('c2', 'ありがとう', ME)] }) });
      renderWithQuery(<RecordDetailView />);
      const rows = (await screen.findByRole('list', { name: 'コメント一覧' })).querySelectorAll('li');
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveTextContent('はなこ');
      expect(rows[0]).toHaveTextContent('ナイス！');
      expect(rows[0].querySelector('button')).toBeNull();
      expect(rows[1].querySelector('button')).not.toBeNull();
    });

    it('自分のコメントの削除は DELETE /comments/{id} のあと一覧を取り直す', async () => {
      install({
        ...rest,
        [COMMENTS]: [ok({ items: [comment('c2', 'ありがとう', ME)] }), ok({ items: [] })],
        'DELETE /api/comments/c2': { status: 204 },
      });
      renderWithQuery(<RecordDetailView />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: /消す: ありがとう/ }));
      expect(await screen.findByText('コメントは まだないよ')).toBeInTheDocument();
      expect(calls).toContain('DELETE /api/comments/c2');
    });

    it('削除に失敗したら（404）API の文言を出す', async () => {
      install({
        ...rest,
        [COMMENTS]: ok({ items: [comment('c2', 'ありがとう', ME)] }),
        'DELETE /api/comments/c2': { status: 404, body: { code: 'COMMENT_NOT_FOUND', message: 'コメントが見つかりません', details: null } },
      });
      renderWithQuery(<RecordDetailView />);
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: /消す: ありがとう/ }));
      expect(await screen.findByRole('alert')).toHaveTextContent('コメントが見つかりません');
    });

    const send = async (text: string) => {
      const user = userEvent.setup();
      const input = await screen.findByLabelText(/自由に書く/);
      if (text) await user.type(input, text);
      await user.click(screen.getByRole('button', { name: '送る' }));
    };

    it.each([
      ['1字（下限）', 'あ'],
      ['50字（上限）', 'あ'.repeat(50)],
    ])('%s は POST で送り、入力欄を空にして一覧を取り直す', async (_n, body) => {
      install({
        ...rest,
        [COMMENTS]: [ok({ items: [] }), ok({ items: [comment('c9', body, ME)] })],
        ['POST ' + COMMENTS]: { status: 201, body: comment('c9', body, ME) },
      });
      renderWithQuery(<RecordDetailView />);
      await send(body);
      expect(await screen.findByText('コメントを送ったよ')).toBeInTheDocument();
      expect(await screen.findByRole('list', { name: 'コメント一覧' })).toHaveTextContent(body);
      expect(screen.getByLabelText(/自由に書く/)).toHaveValue('');
    });

    it.each([
      ['0字', ''],
      ['空白だけ', '   '],
    ])('%s は送らず、1〜50字と案内する', async (_n, body) => {
      install(rest);
      renderWithQuery(<RecordDetailView />);
      await send(body);
      expect(await screen.findByRole('alert')).toHaveTextContent('コメントは1〜50字で入れてください');
      expect(calls.some((c) => c.startsWith('POST'))).toBe(false);
    });

    it('51字目は入力できない（maxLength=50）', async () => {
      install(rest);
      renderWithQuery(<RecordDetailView />);
      await userEvent.setup().type(await screen.findByLabelText(/自由に書く/), 'あ'.repeat(51));
      expect(screen.getByLabelText(/自由に書く/)).toHaveValue('あ'.repeat(50));
    });

    it('送れなかったら（5xx）責めない文言を出し、入力は残す', async () => {
      install({ ...rest, ['POST ' + COMMENTS]: { status: 500, body: { code: 'X', message: 'boom', details: null } } });
      renderWithQuery(<RecordDetailView />);
      await send('こんにちは');
      expect(await screen.findByRole('alert')).toHaveTextContent('コメントを送れませんでした');
      expect(screen.getByLabelText(/自由に書く/)).toHaveValue('こんにちは');
    });

    it('一覧・スタンプが読み込めなくても、記録の本体は出す。それぞれ案内を出す', async () => {
      install({
        ...rest,
        [COMMENTS]: { status: 404, body: { code: 'RECORD_NOT_FOUND', message: 'x', details: null } },
        [REACTIONS]: { status: 500, body: {} },
      });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText(/コメントを読み込めませんでした/)).toBeInTheDocument();
      expect(await screen.findByText(/スタンプを読み込めませんでした/)).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'おやすみ' })).toBeInTheDocument();
    });

    it('電波が無いときはスタンプも送信も削除も押せず、理由を言う', async () => {
      install({
        ...rest,
        [REACTIONS]: ok({ items: [{ stampKey: 'rest_slow', count: 1, mine: 'x1', by: [] }] }),
        [COMMENTS]: ok({ items: [comment('c2', 'ありがとう', ME)] }),
      });
      renderWithQuery(<RecordDetailView />);
      await screen.findByRole('button', { name: /消す: ありがとう/ });
      onlineManager.setOnline(false);
      await waitFor(() => expect(screen.getByRole('button', { name: '送る' })).toBeDisabled());
      expect(screen.getByRole('button', { name: 'ゆっくりね 1' })).toBeDisabled();
      expect(screen.getByRole('button', { name: /消す: ありがとう/ })).toBeDisabled();
      expect(screen.getByText('電波があるときだけ スタンプとコメントを付けられます')).toBeInTheDocument();
    });
  });

  it('画面に出る文言は、使ってはいけない語を含まない', async () => {
    install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), [prevUrl('sq')]: ok(prev([[60, 8], [60, 6]], 500)) });
    const { container } = renderWithQuery(<RecordDetailView />);
    await screen.findByText('60kg × 10');
    await screen.findAllByText('前回超え +2');
    for (const word of FORBIDDEN_WORDS) expect(container.textContent).not.toContain(word);
  });
});

// 束 B06（記録の詳細の分かりにくさ。A05-1〜6・A04-5）
describe('RecordDetailView（B06）', () => {
  it('A05-1: 自分の記録には、コメントの入力欄と送るボタンを出さない。もらったコメントは見える', async () => {
    install({ [REC]: ok(restRecord('r1', '2026-10-22')), [COMMENTS]: ok({ items: [comment('c1', 'ナイス！')] }) });
    renderWithQuery(<RecordDetailView />);
    expect(await screen.findByRole('list', { name: 'コメント一覧' })).toHaveTextContent('ナイス！');
    expect(screen.queryByLabelText(/自由に書く/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '送る' })).not.toBeInTheDocument();
  });

  it('A05-1: 自分の記録では「スタンプとコメントを付けられます」の電波なし案内も出さない', async () => {
    install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
    renderWithQuery(<RecordDetailView />);
    await screen.findByText('まだスタンプはもらっていないよ');
    onlineManager.setOnline(false);
    await waitFor(() => expect(screen.queryByText(/スタンプとコメントを付けられます/)).not.toBeInTheDocument());
  });

  it('A05-2: セットの結果は、変化があるとき（前回超え・下回り）だけ出す。「おなじ」「記録したよ」は出さない', async () => {
    install({
      [REC]: ok(workout('r1', '2026-10-22', [{ id: 'sq', name: 'スクワット', sets: [[60, 12], [60, 10], [60, 8]] }])),
      [prevUrl('sq')]: ok(prev([[60, 10], [60, 10], [60, 10]], 600)),
    });
    renderWithQuery(<RecordDetailView />);
    expect(await screen.findByText('前回超え +2')).toBeInTheDocument();
    expect(screen.getByText('ちゃんと 記録したよ。むりしない日もOK')).toBeInTheDocument();
    expect(screen.queryByText('前回と おなじ')).not.toBeInTheDocument();
    expect(screen.queryByText('記録したよ')).not.toBeInTheDocument();
  });

  describe('A05-3/5: 見出しで誰の記録かを出す', () => {
    it('自分の記録は「あなたの記録」', async () => {
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('あなたの記録')).toBeInTheDocument();
    });

    it('仲間の記録は「◯◯さんの記録」。抜けた仲間なら「仲間の記録」', async () => {
      search = 'id=r1&by=u2';
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      const { unmount } = renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('はなこさんの記録')).toBeInTheDocument();
      unmount();

      search = 'id=r1&by=u9';
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('仲間の記録')).toBeInTheDocument();
    });

    it('入口（自分・仲間）によらず、日付は見出しのそばに出る', async () => {
      install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
      renderWithQuery(<RecordDetailView />);
      expect(await screen.findByText('10/22')).toBeInTheDocument();
    });
  });

  it('A05-4: 「コピーして始める」の下に、何が起きるかの説明を添える', async () => {
    search = 'id=r1&by=u2';
    install({ [REC]: ok(workout('r1', '2026-10-22', [squat])), '/api/exercises': ok([]) });
    renderWithQuery(<RecordDetailView />);
    await screen.findByRole('button', { name: 'コピーして始める' });
    // 説明は「?」を押すと開く（InfoTip）。閉じている間は見えない
    expect(screen.getByText(/この内容で今日を始めます/)).not.toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'この内容で始めるの説明' }));
    expect(screen.getByText(/この内容で今日を始めます/)).toBeVisible();
  });

  it('A05-6: 「この記録を 消す」は、スタンプ・コメントより下の「記録の削除」の枠に置く', async () => {
    install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
    renderWithQuery(<RecordDetailView />);
    const del = await screen.findByRole('region', { name: '記録の削除' });
    expect(within(del).getByRole('button', { name: /この記録を 消す/ })).toBeInTheDocument();
    const comments = screen.getByRole('region', { name: /^コメント/ });
    expect(comments.compareDocumentPosition(del) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('A04-5: コメントの見出しに件数を出す（仲間タブのカードと同じ「コメント N」。0件は数を付けない）', async () => {
    search = 'id=r1&by=u2';
    install({ [REC]: ok(restRecord('r1', '2026-10-22')), [COMMENTS]: ok({ items: [comment('c1', 'a'), comment('c2', 'b')] }) });
    const { unmount } = renderWithQuery(<RecordDetailView />);
    expect(await screen.findByRole('heading', { level: 2, name: 'コメント 2' })).toBeInTheDocument();
    unmount();

    install({ [REC]: ok(restRecord('r1', '2026-10-22')) });
    renderWithQuery(<RecordDetailView />);
    expect(await screen.findByRole('heading', { level: 2, name: 'コメント' })).toBeInTheDocument();
  });
});
