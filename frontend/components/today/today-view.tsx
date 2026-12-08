'use client';

import { Check, ChevronRight, Plus, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { LoadFailure } from '@/components/fitlog/load-failure';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from 'cn';
import { MyChara } from '@/components/fitlog/my-chara';
import { SyncBanner } from '@/components/fitlog/sync-banner';
import { buttonClass, ThickButton } from '@/components/fitlog/thick-button';
import { sendErrorText } from '@/lib/api/api-error';
import { getRecord, type RecordedExercise } from '@/lib/api/generated';
import { bestCountOf, bestNamesOf, endCurrentWorkout } from '@/lib/current-workout';
import { useRecordMutations } from '@/lib/mutations';
import { useOnline, useShortScreen } from '@/lib/use-browser-state';
import {
  ListRecordsKind,
  useGetWeek,
  useListExercises,
  useListRecords,
  type WeekDay,
} from '@/lib/api/generated';
import { dayDateOf, dayLabel, dayModeOfDate, isLateDay, parseDayMode, selectableDates, withDay, type DayMode } from '@/lib/day-mode';
import { formatSet, formatWeight } from '@/lib/format';
import { HOME_MESSAGES, LATE_MESSAGES, REST_MESSAGES, WORKOUT_END_MESSAGES } from '@/lib/messages';
import { toLocalDate } from '@/lib/shared/local-date';
import { buildMenu, type MenuItem, type TodayMenu } from '@/lib/today-menu';
import { shouldWelcomeBack } from '@/lib/welcome-back';
import { RoutineStarter } from '@/components/routine/routine-starter';
import { SettingsLink } from '@/components/fitlog/settings-link';
import { PageTitle } from '@/components/fitlog/app-shell';
import { WeekStrip } from './week-strip';
import { useWeightUnit } from '@/lib/use-preferences';

const LOAD_ERROR = '読み込めませんでした。電波の良い所で開き直してください';

const recordHref = (exerciseId: string) => `/record?exercise=${encodeURIComponent(exerciseId)}`;

// 読み込み中の形（データ待ちと、URL を読む前の Suspense の待ちで共通）
export function TodayLoading() {
  return (
    <div aria-busy="true" aria-label="読み込み中">
      <PageTitle overlayWhenShort action={<SettingsLink className="short:text-white" />}>記録</PageTitle>
      <div className="h-[128px] animate-pulse bg-canvas" />
      <div className="mx-4 mt-4 h-44 animate-pulse rounded-fl bg-canvas" />
      <div className="mx-4 mt-4 h-16 animate-pulse rounded-fl bg-canvas" />
    </div>
  );
}

// S-10 今日（docs/screen-design.md 4章）。読み取り専用。
// 「送信待ちの帯」は端末への保存（02-4）のあとに足す。
export function TodayView() {
  // 日付は日本時間。端末のタイムゾーンを使わない（T-DATE-11）
  const today = toLocalDate(new Date());
  // 記録する日（F-21 あとから記録）。きのうを選ぶと、記録・ラン・種目一覧のリンクに day=yesterday が付く
  // ⑭-2: ホームの日付バーで日を押すと ?day= 付きでここへ来る。開いたときの値をはじめの日にする（範囲の外は今日）。
  // useSearchParams を使うので、記録タブ（LogView）でこの画面を Suspense で包んでいる（静的書き出しの決まり。種目の一覧と同じ）
  const searchParams = useSearchParams();
  const [day, setDay] = useState<DayMode>(() => parseDayMode(searchParams.get('day')));
  // 「今日はここまで」を押したあとのまとめ（N1）。記録中の札が消えても、閉じるまで出し続ける
  const [finished, setFinished] = useState<Finished | null>(null);
  // 高さが低い画面（横向き。L3）は、キャラを小さくして「はじめる」を最初の画面に入れる
  const short = useShortScreen();
  const week = useGetWeek({ date: today });
  // 今日の分（今日の日付の記録）と前回（それより前の一番新しい記録）の両方を取るため、少し多めに読む
  const workouts = useListRecords({ kind: ListRecordsKind.workout, limit: '5' });
  // 休みも数えた最後の記録（おかえりの判定用）
  const latest = useListRecords({ limit: '1' });

  const retryAll = () => {
    void week.refetch();
    void workouts.refetch();
    void latest.refetch();
  };

  if (week.isPending || workouts.isPending) return <TodayLoading />;

  const days: WeekDay[] = week.data?.status === 200 ? week.data.data.days : [];
  const todayStatus = days.find((d) => d.date === today)?.status ?? 'none';
  const items = workouts.data?.status === 200 ? workouts.data.data.items : null;
  const lastDate = latest.data?.status === 200 ? (latest.data.data.items[0]?.localDate ?? null) : null;
  const welcomeBack = shouldWelcomeBack(lastDate, today);
  const menu = items ? buildMenu(items, dayDateOf(day, new Date())) : null;
  const yesterday = dayDateOf('yesterday', new Date());
  const selected = dayDateOf(day, new Date());
  // 7マスを押して日を選ぶ（D2-2・D2-7）。押せるのは今週の過ぎた日と今日・きのう（あとから記録は今週まで。F-21・02-9 PR 2）
  const onSelectDate = (date: string) => setDay(dayModeOfDate(date, new Date()));
  // 月曜は、きのう（日曜）が前の週で7マスに無い。そのときだけ帯の下に小さい入口を置く
  const yesterdayInStrip = days.some((d) => d.date === yesterday);

  const yesterdayEntry = !yesterdayInStrip && days.length === 7 && <YesterdayOutsideWeek day={day} onChange={setDay} />;
  const welcome = day === 'today' && welcomeBack && (
    <p className="flex items-center gap-2 rounded-fl bg-teal-light px-4 py-3 text-sm font-extrabold text-fg">
      <Sparkles aria-hidden className="size-5 shrink-0 text-brand" />
      {HOME_MESSAGES.welcomeBack}
    </p>
  );

  return (
    <>
      <PageTitle overlayWhenShort action={<SettingsLink className="short:text-white" />}>記録</PageTitle>
      {days.length === 7 ? (
        <WeekStrip days={days} today={today} selected={selected} selectable={selectableDates(new Date())} onSelect={onSelectDate} />
      ) : (
        <LoadFailure message={LOAD_ERROR} onRetry={retryAll} className="m-4" />
      )}
      <SyncBanner />

      <div className="space-y-4 px-4 pt-4 pb-6 short:space-y-2 short:pt-2">
        {/* 02-10 C-10: 仲間の今日の帯・招待は記録タブに出さない（ホームのタイムライン・PC の右の列・仲間タブにある）。記録タブは自分の記録だけ */}
        {!short && yesterdayEntry}
        {/* ⑬ 記録の入口は、同じ大きさの濃い色のタイル3つ（筋トレ・ラン・休む）。ランは上部に（A07-1）、休みの日でもランは出す（記録すると、その日の休みは消える。D2-6） */}
        <div className="space-y-4 short:flex short:flex-wrap short:items-center short:justify-between short:gap-2 short:space-y-0">
        <DayHeading date={selected} day={day} />
        <ActionTiles
          day={day}
          next={menu?.next ?? null}
          workoutDone={Boolean(menu?.items.some((i) => i.done))}
          runDone={latest.data?.status === 200 && latest.data.data.items[0]?.kind === 'run' && latest.data.data.items[0].localDate === selected}
          todayStatus={todayStatus}
        />
        </div>
        {!short && welcome}

        {menu === null ? (
          <LoadFailure message={LOAD_ERROR} onRetry={retryAll} />
        ) : isLateDay(day) ? (
          // 過ぎた日（きのう・今週のさかのぼり）の分: つぎにやることと休みは出さず、種目を選んで記録する（きのうの休みは作れない）
          menu.items.length > 0 ? (
            <>
              <Menu items={menu.items} day={day} />
              <RoutineStarter day={day} />
            </>
          ) : (
            <>
              <LinkButton href={withDay('/exercises', day)}>種目を選ぶ</LinkButton>
              <RoutineStarter day={day} />
            </>
          )
        ) : (
          <>
            {menu.session && todayStatus !== 'rest' ? (
              <ActiveCard session={menu.session} next={menu.next} onEnded={setFinished} />
            ) : (
              <NextCard menu={menu} todayStatus={todayStatus} />
            )}
            {/* 低い画面では、仲間の足跡・おかえり・きのうの入口を主ボタンの下に回す（L3） */}
            {short && welcome}
            {/* 入口は上から「前回と同じで始める」→ ほかの始めかた（いつものメニュー）の順（A02-2） */}
            {todayStatus !== 'rest' && <RoutineStarter day={day} />}
            {menu.items.length > 0 && <Menu items={menu.items} day={day} />}
          </>
        )}

        {short && yesterdayEntry}
      </div>
      {finished && <WorkoutSummary finished={finished} onClose={() => setFinished(null)} />}
    </>
  );
}

// 選んだ日の見出し（A02-7・D2-2）。「今日 11月4日（水）」の1つだけ。きのうは「あとから記録」の札を添える。
// 日の切り替えは上の7マス（今日・きのうのマスが押せる）
function DayHeading({ date, day }: { date: string; day: DayMode }) {
  const label = dayLabel(date);
  return (
    <div className="flex items-center gap-2">
      <h2 className="text-lg font-extrabold short:text-base">
        {day === 'today' ? (
          <>
            {LATE_MESSAGES.today} <span className="text-fg-muted">{label}</span>
          </>
        ) : day === 'yesterday' ? (
          <>
            {LATE_MESSAGES.yesterday} <span className="text-fg-muted">{label}</span>
          </>
        ) : (
          <span>{label}</span>
        )}
      </h2>
      {isLateDay(day) && <span className="fl-tag bg-gold-light text-fg">{LATE_MESSAGES.tag}</span>}
    </div>
  );
}

// 月曜だけの、きのう（前の週の日曜）への入口。7マスに無い日を選べるようにする小さいボタン
function YesterdayOutsideWeek({ day, onChange }: { day: DayMode; onChange: (next: DayMode) => void }) {
  const toYesterday = day === 'today';
  return (
    <ThickButton variant="link"
      onClick={() => onChange(toYesterday ? 'yesterday' : 'today')}
    >
      {toYesterday ? LATE_MESSAGES.toYesterday : LATE_MESSAGES.toToday}
    </ThickButton>
  );
}

type Session = NonNullable<TodayMenu['session']>;
type Finished = { recordId: string; exerciseCount: number; setCount: number; bestCount: number; bestNames: string[]; exercises: RecordedExercise[]; detailFailed: boolean };

// 記録中のカード（N1）。開始は自動（最初の「できた」）なので、ここで出すのは「続ける」と「今日はここまで」だけ。
// 終了は電波があるときだけ（サーバーに終了時刻を残すため）。送れなかったときは記録中のまま、やさしい文言を出す
function ActiveCard({ session, next, onEnded }: { session: Session; next: MenuItem | null; onEnded: (f: Finished) => void }) {
  const online = useOnline();
  const { endWorkout } = useRecordMutations();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onEnd() {
    if (sending) return;
    setError(null);
    setSending(true);
    try {
      // まとめの「セット一覧」用に、終える前の記録を取る。取れなくても、まとめ（種目数・セット数）は出す
      const detail = await getRecord(session.recordId).catch(() => null);
      const detailFailed = !detail || detail.status !== 200;
      const exercises = detail && detail.status === 200 ? (detail.data.exercises ?? []) : [];
      await endWorkout.mutateAsync({ id: session.recordId });
      onEnded({
        recordId: session.recordId,
        exerciseCount: session.exerciseCount,
        setCount: session.setCount,
        bestCount: bestCountOf(session.recordId),
        bestNames: bestNamesOf(session.recordId),
        exercises,
        detailFailed,
      });
      endCurrentWorkout();
    } catch (e) {
      setError(sendErrorText(e, WORKOUT_END_MESSAGES.sendError));
    } finally {
      setSending(false);
    }
  }

  return (
    <CardFrame label={WORKOUT_END_MESSAGES.active} tone="teal" tag={WORKOUT_END_MESSAGES.tag}>
      <h2 className="mt-3 text-2xl leading-snug font-extrabold short:mt-0 short:text-lg">{WORKOUT_END_MESSAGES.active}</h2>
      <p className="fl-num mt-1 text-lg">{WORKOUT_END_MESSAGES.count(session.exerciseCount, session.setCount)}</p>
      {next && <p className="mt-1 text-sm font-bold">次は {next.name}</p>}
      {/* まだの種目が無ければ、最後に記録した種目のセット入力へ（種目の一覧へ戻さない。D2-4） */}
      <LinkButton href={next ? recordHref(next.exerciseId) : session.lastExerciseId ? recordHref(session.lastExerciseId) : '/exercises'}>
        {WORKOUT_END_MESSAGES.keepGoing}
      </LinkButton>
      {/* 主は「続ける」。「今日はここまで」は小さい副のボタン（A02-3） */}
      <div className="mt-3 flex justify-center">
        <ThickButton tone="white" size="sm" disabled={!online || sending} onClick={onEnd}>
          {WORKOUT_END_MESSAGES.end}
        </ThickButton>
      </div>
      {!online && <p className="mt-2 text-note font-bold">{WORKOUT_END_MESSAGES.offlineNote}</p>}
      {error && (
        <p role="alert" className="mt-2 rounded-lg bg-coral-light px-3 py-2 text-sm font-bold text-fg">
          {error}
        </p>
      )}
    </CardFrame>
  );
}

// 終了のまとめ（N1）。大きい祝福はここだけに置き、セットごとの結果シートは小さいままにする（U1）。
// 自己ベストの回数は、この画面を開いている間に数えた分だけ（読み直したあとは 0 に戻り、出さない）
function WorkoutSummary({ finished, onClose }: { finished: Finished; onClose: () => void }) {
  const unit = useWeightUnit();
  // セットの一覧が取れなかったとき（電波・サーバー）は、その場で取り直せる。取れるまで「1種目2セット」だけで終わらせない
  const [exercises, setExercises] = useState(finished.exercises);
  const [failed, setFailed] = useState(finished.detailFailed);
  const [loading, setLoading] = useState(false);
  async function reload() {
    if (loading) return;
    setLoading(true);
    try {
      const res = await getRecord(finished.recordId);
      if (res.status === 200) {
        setExercises(res.data.exercises ?? []);
        setFailed(false);
      } else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  // 総重量（kg）。自重（0kg）のセットは足さない
  const total = exercises.reduce((sum, e) => sum + e.sets.reduce((a, s) => a + s.weightKg * s.reps, 0), 0);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div aria-hidden onClick={onClose} className="absolute inset-0 bg-night/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={WORKOUT_END_MESSAGES.summaryTitle}
        className="fl-slab relative m-4 max-h-[calc(100dvh-2rem)] w-full max-w-[398px] space-y-3 overflow-y-auto px-5 pt-6 pb-5 text-center shadow-lg"
      >
        <div className="flex justify-center">
          <MyChara pose={finished.bestCount > 0 ? 'pb' : 'cheer'} size={144} />
        </div>
        <h2 className="text-2xl font-extrabold">{WORKOUT_END_MESSAGES.thanks}</h2>
        <p className="fl-num text-3xl">{WORKOUT_END_MESSAGES.count(finished.exerciseCount, finished.setCount)}</p>
        {/* 総重量・自己ベスト・仲間へは、セットの一覧より上（先に目に入る場所）に置く */}
        {total > 0 && (
          <p data-testid="total-weight" className="text-base font-extrabold">
            {WORKOUT_END_MESSAGES.total(formatWeight(total, unit), unit)}
          </p>
        )}
        {finished.bestCount > 0 && <p className="text-base font-extrabold text-brand">{WORKOUT_END_MESSAGES.best(finished.bestCount, finished.bestNames)}</p>}
        <Link
          href="/friends"
          className={buttonClass({ variant: 'link' })}
        >
          {WORKOUT_END_MESSAGES.shareWithFriends}
        </Link>
        {failed && (
          <div role="alert" className="space-y-2 rounded-fl bg-coral-light px-4 py-3 text-sm font-bold text-fg">
            <p>{WORKOUT_END_MESSAGES.detailFailed}</p>
            <ThickButton tone="white" size="sm" className="w-full" onClick={reload} disabled={loading}>
              {loading ? '…' : WORKOUT_END_MESSAGES.reload}
            </ThickButton>
          </div>
        )}
        {exercises.length > 0 && (
          <ul aria-label="やったセット" className="max-h-48 space-y-2 overflow-y-auto rounded-fl bg-canvas px-4 py-3 text-left">
            {exercises.map((e) => (
              <li key={e.exerciseId}>
                <p className="text-sm font-extrabold">{e.name}</p>
                <p className="fl-num text-note text-fg-muted">{e.sets.map((s) => formatSet(s, unit)).join('　')}</p>
              </li>
            ))}
          </ul>
        )}
        <ThickButton autoFocus onClick={onClose}>
          {WORKOUT_END_MESSAGES.close}
        </ThickButton>
      </div>
    </div>
  );
}

// つぎにやること（ティールの大きいカード）。状態で中身が変わる
function NextCard({ menu, todayStatus }: { menu: TodayMenu; todayStatus: string }) {
  if (todayStatus === 'rest') {
    return (
      <CardFrame label="つぎにやること" tone="grape" tag="おやすみ">
        <h2 className="mt-3 text-2xl leading-snug font-extrabold">今日は おやすみ</h2>
        <p className="mt-1 text-sm leading-relaxed font-bold">休むのも、立派な記録です。また 気が向いたら 一緒に。</p>
        <Link
          href="/exercises"
          className="mt-3 inline-flex min-h-11 items-center text-sm font-extrabold text-white underline underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-surface/60"
        >
          {REST_MESSAGES.changeMind}
        </Link>
      </CardFrame>
    );
  }
  if (menu.allDone) {
    return (
      <CardFrame label="つぎにやること" tone="teal" tag="おわり">
        <h2 className="mt-3 text-2xl leading-snug font-extrabold">今日の分は できた</h2>
        <p className="mt-1 text-sm leading-relaxed font-bold">おつかれさま。もう1セット足したいときは、下のメニューから。</p>
      </CardFrame>
    );
  }
  if (menu.isFirstTime || !menu.next) return <FirstCard />;
  return <NextExercise item={menu.next} />;
}

function NextExercise({ item }: { item: MenuItem }) {
  const unit = useWeightUnit();
  return (
    <CardFrame label="つぎにやること" tone="teal" tag="つぎ">
      <h2 className="mt-2.5 text-[30px] leading-[1.15] font-extrabold short:mt-1 short:text-xl">{item.name}</h2>
      {item.previous && (
        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-note font-extrabold">前回</span>
          <span className="fl-num text-5xl leading-none short:text-3xl">{formatSet(item.previous, unit)}</span>
        </p>
      )}
      {item.suggestion && (
        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-note font-extrabold">今日の目標</span>
          <span className="fl-num text-2xl leading-none">{formatSet(item.suggestion, unit)}</span>
        </p>
      )}
      <LinkButton href={recordHref(item.exerciseId)}>{item.previous ? '前回と同じで始める' : 'はじめる'}</LinkButton>
    </CardFrame>
  );
}

// 初回（前回の筋トレなし）: 種目を選ぶ。お試しの前回値を灰色の札つきで見せる
function FirstCard() {
  const unit = useWeightUnit();
  const exercises = useListExercises();
  const trial = exercises.data?.data.find((e) => e.trialWeightKg !== null && e.trialReps !== null);
  return (
    <CardFrame label="つぎにやること" tone="teal" tag="つぎ">
      <h2 className="mt-3 text-2xl leading-snug font-extrabold short:mt-0 short:text-lg">最初の種目を選ぼう</h2>
      {trial && trial.trialWeightKg !== null && trial.trialReps !== null && (
        <div className="mt-3 rounded-lg bg-black/15 px-3 py-2 short:mt-1 short:py-1">
          <p className="flex items-center gap-2">
            <span className="fl-tag bg-line text-fg-muted">お試し</span>
            <span className="text-sm font-extrabold">{trial.name}</span>
          </p>
          <p className="fl-num mt-1 text-3xl">{formatSet({ weightKg: trial.trialWeightKg, reps: trial.trialReps }, unit)}</p>
          <p className="mt-0.5 text-note font-bold short:hidden">お試しの値です。1回やると、次から前回の値が出ます。</p>
        </div>
      )}
      <LinkButton href="/exercises">種目を選ぶ</LinkButton>
    </CardFrame>
  );
}

const cardTones = {
  teal: 'bg-teal-dark shadow-[0_4px_0_var(--color-teal-deep)]',
  grape: 'bg-grape-dark shadow-[0_4px_0_#4b3ba8]',
} as const;

function CardFrame({ label, tone, tag, children }: { label: string; tone: keyof typeof cardTones; tag: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className={cn(
        'fl-stripes relative overflow-hidden rounded-fl px-[18px] pt-3.5 pb-4 text-white [--stripe:rgb(0_0_0/0.14)] short:pt-2 short:pb-2.5',
        cardTones[tone],
      )}
    >
      <span className="fl-tag bg-gold text-fg short:hidden">{tag}</span>
      {children}
    </section>
  );
}

// ThickButton と同じ見た目の、リンク。ボタンの中にリンクは置けないので別に持つ（gold のみ）
function LinkButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={buttonClass({ variant: 'accent' }, 'relative mt-4 short:mt-2 short:min-h-12 focus-visible:ring-surface/60')}
    >
      {children}
    </Link>
  );
}

// 今日のメニュー: 前回と同じ種目が同じ順で並ぶ。できた種目は黄のチェック。
// 下の「種目を足す」から一覧（S-11）で選んだ種目は、記録すると末尾に並ぶ（buildMenu）。外す・並べ替えは未実装
function Menu({ items, day }: { items: MenuItem[]; day: DayMode }) {
  const unit = useWeightUnit();
  return (
    <section>
      <h2 className="mb-2 text-sm font-extrabold text-fg-muted">今日のメニュー</h2>
      <ul aria-label="今日のメニュー" className="space-y-2">
        {items.map((item, i) => {
          const value = item.todayLast ?? item.previous;
          return (
            <li key={item.exerciseId}>
              <Link
                href={withDay(recordHref(item.exerciseId), day)}
                className={cn(
                  'fl-slab flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1 outline-none focus-visible:ring-4 focus-visible:ring-teal/40',
                  item.done && 'bg-canvas',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'fl-num flex size-11 shrink-0 items-center justify-center rounded-full border-2 text-xl',
                    item.done
                      ? 'border-gold bg-gold text-fg shadow-[0_3px_0_var(--color-gold-dark)]'
                      : 'border-line-dark bg-surface text-fg-muted',
                  )}
                >
                  {item.done ? <Check className="size-6" strokeWidth={3.2} /> : i + 1}
                </span>
                <span className="min-w-[6.5rem] flex-1 text-[15px] leading-tight font-extrabold">
                  {item.name}
                  {item.done && <small className="block text-note font-bold text-fg-muted">できた</small>}
                  {!item.done && item.suggestion && (
                    <small className="block text-note font-bold text-fg-muted">目標 {formatSet(item.suggestion, unit)}</small>
                  )}
                </span>
                <span className="ml-auto flex items-center gap-3">
                  {value && <span className="fl-num shrink-0 text-xl text-fg">{formatSet(value, unit)}</span>}
                  <ChevronRight data-testid="row-arrow" aria-hidden className="size-5 shrink-0 text-fg-muted" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link
        href={withDay('/exercises', day)}
        className={buttonClass({ variant: 'secondary' }, 'mt-2 min-h-12 text-base')}
      >
        <Plus aria-hidden className="size-5" strokeWidth={3} />
        種目を足す
      </Link>
    </section>
  );
}

// ⑬ 記録の入口のタイル（12/8 本人決定・見本 C1-3「濃い色のタイル」）。同じ大きさで横に3つ: 筋トレ（青緑）・ラン（朱色）・休む（紫）。
// タイル全体がボタン（リンク）。自分のキャラが動く（「動きを減らす」設定では Sprite が止まる）。記録した種類のタイルには「済」の印。
// 休むは押すと確かめを1回挟む（A02-4: 押し間違いが不安）。休みは今日だけ（きのう以前の休みは作れない・N5: 記録した日・休みの日は出さない）
const tileBase =
  'fl-stripes relative flex min-h-[132px] min-w-0 flex-col items-center justify-end overflow-hidden rounded-fl px-1.5 pt-2 pb-2.5 text-center text-white outline-none [--stripe:rgb(0_0_0/0.14)] focus-visible:ring-4 focus-visible:ring-teal/40 short:min-h-11 short:flex-row short:justify-center short:gap-2 short:px-3 short:py-1';
const tileTones = {
  teal: 'bg-teal-dark shadow-[0_4px_0_var(--color-teal-deep)]',
  run: 'bg-coral-strong shadow-[0_4px_0_#8f2a20]',
  grape: 'bg-grape-dark shadow-[0_4px_0_#4b3ba8]',
} as const;

function TileBody({ pose, name, line, done }: { pose: 'train' | 'run' | 'relax'; name: string; line: string; done: boolean }) {
  return (
    <>
      {done && <span className="fl-tag absolute top-1.5 right-1.5 bg-gold text-fg">済</span>}
      <span className="short:hidden">
        <MyChara pose={pose} size={64} />
      </span>
      <span className="mt-1 block text-base leading-tight font-extrabold break-words">{name}</span>
      <span className="mt-0.5 block text-note leading-tight short:hidden font-bold break-words text-white/90">{line}</span>
    </>
  );
}

function ActionTiles({
  day,
  next,
  workoutDone,
  runDone,
  todayStatus,
}: {
  day: DayMode;
  next: MenuItem | null;
  workoutDone: boolean;
  runDone: boolean;
  todayStatus: string;
}) {
  const unit = useWeightUnit();
  const showRest = day === 'today';
  const workoutHref = next ? withDay(recordHref(next.exerciseId), day) : withDay('/exercises', day);
  const workoutLine = next?.previous ? `前回 ${formatSet(next.previous, unit)}` : '最初の1回へ';
  return (
    <div className="short:min-w-0 short:flex-1">
      <div className={cn('grid gap-2', showRest ? 'grid-cols-3' : 'grid-cols-2')}>
        <Link href={workoutHref} className={cn(tileBase, tileTones.teal)}>
          <TileBody pose="train" name="筋トレ" line={workoutLine} done={workoutDone} />
        </Link>
        <Link href={withDay('/run', day)} className={cn(tileBase, tileTones.run)}>
          <TileBody pose="run" name="ランを記録" line="距離とタイム" done={runDone} />
        </Link>
        {showRest && <RestTile status={todayStatus} />}
      </div>
    </div>
  );
}

// 「今日は休む」（UC-13）: 押すと確かめ（「休みにする」「やめる」）が出て、「休みにする」で kind=rest の記録を作り、S-14 おやすみへ移る。
// 休みは1日1件で、2回目以降はサーバーが 200 で既存を返す（どちらも成功として扱う）。
// 電波があるときは、送れたのを確かめてから移る（送れなかったのに「休んだ」画面へ行かないため）。
// 電波が無いときは、F-30 の形で、送信待ちに入れて待たずに移る（電波が戻ったら送られる）
function RestTile({ status }: { status: string }) {
  const router = useRouter();
  const online = useOnline();
  const { createRecord } = useRecordMutations();
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 送れずに再送待ちになったら（failureCount>0）、待たずに休みの画面へ移る（送信待ちの帯が知らせる）
  const queuedNow = sending && createRecord.failureCount > 0;
  const moved = useRef(false);
  useEffect(() => {
    if (queuedNow && !moved.current) {
      moved.current = true;
      router.push('/rest');
    }
  }, [queuedNow, router]);

  async function onRest() {
    if (sending) return;
    setError(null);
    const data = { id: crypto.randomUUID(), kind: 'rest' as const, recordedAt: new Date().toISOString() };
    if (!online) {
      createRecord.mutate({ data });
      router.push('/rest');
      return;
    }
    setSending(true);
    moved.current = false;
    try {
      await createRecord.mutateAsync({ data });
      if (!moved.current) router.push('/rest');
    } catch (e) {
      if (!moved.current) setError(sendErrorText(e, REST_MESSAGES.sendError));
      setSending(false);
    }
  }

  // 休みの日は「済」つきで、おやすみの画面へのリンク。記録した日（rec）は、休むと矛盾するのでタイル自体を出さない
  if (status === 'rest') {
    return (
      <Link href="/rest" className={cn(tileBase, tileTones.grape)}>
        <TileBody pose="relax" name="今日は休み" line="おやすみ中" done />
      </Link>
    );
  }
  if (status !== 'none') return <div aria-hidden className="hidden" />;
  return (
    <>
      <button type="button" disabled={sending} onClick={() => setConfirming(true)} className={cn(tileBase, tileTones.grape, 'disabled:opacity-60')}>
        <TileBody pose="relax" name="今日は休む" line="取り消せる" done={false} />
      </button>
      {(confirming || error) && (
        <div role="group" aria-label="休みの確かめ" className="col-span-full rounded-fl bg-teal-light p-3">
          <p className="text-sm font-extrabold">今日は休みにしますか？（あとで取り消せます）</p>
          <div className="mt-2 flex gap-2">
            <ThickButton variant="secondary" disabled={sending} onClick={onRest}>
              休みにする
            </ThickButton>
            <ThickButton variant="link" disabled={sending} onClick={() => { setConfirming(false); setError(null); }}>
              やめる
            </ThickButton>
          </div>
          {error && (
            <p role="alert" className="mt-2 rounded-lg bg-coral-light px-3 py-2 text-sm font-bold text-fg">
              {error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
