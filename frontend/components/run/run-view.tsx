'use client';

import { Check, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useId, useState, useSyncExternalStore, type ChangeEvent } from 'react';
import { cn } from 'cn';
import { FullScreen } from '@/components/fitlog/full-screen';
import { AutoVideoRecorder } from '@/components/record/auto-video-recorder';
import { canRecordVideo } from '@/components/record/video-recorder';
import { buttonClass, ThickButton } from '@/components/fitlog/thick-button';
import { sendErrorText } from '@/lib/api/api-error';
import { RouteMap } from '@/components/record-detail/route-map';
import { GpsTracker } from '@/components/run/gps-tracker';
import { useGetStats } from '@/lib/api/generated';
import { dayDateOf, dayLabel, isLateDay, lateBannerText, parseDayMode, recordedAtFor } from '@/lib/day-mode';
import { locateOnRoute, nextText, TOTAL_KM, trekProgress } from '@/lib/japan-route';
import { parseGpx, type GpxRun, type RouteLineString } from '@/lib/gpx/parse-gpx';
import { GPS_MESSAGES, GPX_MESSAGES, LATE_MESSAGES, RECORD_MESSAGES, RUN_MESSAGES, runSavedMessage } from '@/lib/messages';
import { useRecordMutations } from '@/lib/mutations';
import {
  formatPace,
  kmToMeters,
  minSecToSeconds,
  paceSecPerKm,
  parseKm,
  parseWholeNumber,
  validateRun,
  type RunError,
} from '@/lib/run';
import { toLocalDate } from '@/lib/shared/local-date';
import { useOnline } from '@/lib/use-browser-state';
import { useRequireSession } from '@/lib/use-require-session';
import { InfoTip } from '@/components/fitlog/info-tip';

// 端末の時計は少しずれるので、未来は5分先まで受け付ける（API と同じ。backend の FUTURE_LIMIT_MS）
const FUTURE_LIMIT_MS = 5 * 60 * 1000;

// 取り込んだ GPX。保存のときに route と開始時刻を使う
type Gpx = { name: string; route: RouteLineString; startedAt: string | null };

// totalBeforeM: 保存する前の走った距離の累計（日本縦断の前進を出すため。分からなければ出さない）
// filmId: 動画を付けられる記録の id（API に届いた今日のランだけ。送信待ち・あとから記録は付けない）
type Saved = { distanceM: number; durationS: number; totalBeforeM?: number; filmId?: string };

const noSubscribe = () => () => {};

// 入力（文字）を、API に送る値（m・秒の整数）にする。読めない欄があれば NaN が入り、validateRun が弾く
function toRun(kmText: string, minText: string, secText: string) {
  const seconds = parseWholeNumber(secText);
  // 秒は 0〜59 の欄。60 以上は「分に直してね」の意味で範囲の外にする（画面と API の「1分〜24時間」を正しく守るため）
  const durationS = seconds > 59 ? NaN : minSecToSeconds(parseWholeNumber(minText), seconds);
  return { distanceM: kmToMeters(parseKm(kmText)), durationS };
}

// S-13 記録（ラン）（docs/screen-design.md 1章・features.md 2.4 UC-09）。
// 距離（km）と時間（分・秒）を入れて保存する。ペース（分/km）は画面が計算して見せる（DB には持たない）。
// GPX（F-14）は、選ぶと距離・時間を入力欄に入れ、ルートと開始時刻を保存に使う。電波があるときだけ（F-30）。地図は別の PR（F-15）
export function RunView() {
  const { signedIn } = useRequireSession();
  const router = useRouter();
  const online = useOnline();
  const { createRecord } = useRecordMutations();
  const stats = useGetStats({ date: toLocalDate(new Date()) });
  const totalRunM = stats.data?.status === 200 ? stats.data.data.totalRunDistanceM : undefined;
  // きのうの分（F-21）。?day=yesterday のとき、きのうの12:00（日本時間）の記録として late つきで送る
  const day = parseDayMode(useSearchParams().get('day'));

  const [kmText, setKmText] = useState('');
  const [minText, setMinText] = useState('');
  const [secText, setSecText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gpx, setGpx] = useState<Gpx | null>(null);
  const [gpxMessage, setGpxMessage] = useState<{ text: string; kind: 'error' | 'info' } | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [filming, setFilming] = useState(false);
  const videoCapable = useSyncExternalStore(noSubscribe, canRecordVideo, () => false);
  const [manual, setManual] = useState(false); // 「手入力で記録」を押したら入力欄を出す（GPX を読み込んだあとも出す）
  const [tracking, setTracking] = useState(false); // GPS で記録している間は、入力欄を隠して保存も止める
  // 送っている最中の値。送れずに再送待ちになったら（failureCount>0）、結果の画面へ進む（送信待ちの帯が知らせる）
  const [inFlight, setInFlight] = useState<Saved | null>(null);
  const shown = saved ?? (sending && createRecord.failureCount > 0 ? inFlight : null);

  const { distanceM, durationS } = toRun(kmText, minText, secText);
  const problem: RunError | null = validateRun(distanceM, durationS);
  const touched = kmText.trim() !== '' || minText.trim() !== '' || secText.trim() !== '';
  // GPS の終了や GPX で値が入ったときも入力欄を出す
  const entryOpen = manual || gpx !== null || touched;
  // 範囲の説明は、その欄に何か入れたあとだけ出す（まっさらなうちは責めない）
  const distanceProblem = kmText.trim() !== '' && validateRun(distanceM, 60) === 'distance';
  const durationProblem = (minText.trim() !== '' || secText.trim() !== '') && validateRun(100, durationS) === 'duration';
  const pace = problem === null ? paceSecPerKm(distanceM, durationS) : null;

  // 距離を手で直したら、GPX のルートとはずれるので外す
  function onKmChange(next: string) {
    setKmText(next);
    if (gpx) clearGpx();
  }

  function clearGpx() {
    setGpx(null);
    setGpxMessage(null);
  }

  // GPS の記録が終わったら、GPX を選んだときと同じ形で入力欄とルートに入れ、そのまま保存して完了画面へ進む（A07-5）。
  // 入力欄に入れておくのは、保存できなかったときに、入力画面で内容を見てもう一度保存できるようにするため。
  // 時間が取れていない（durationS が null）ときは保存できないので、入力画面に残して手で入れてもらう
  function onGpsFinish(run: GpxRun) {
    setKmText(String(run.distanceM / 1000));
    if (run.durationS !== null) {
      setMinText(String(Math.floor(run.durationS / 60)));
      setSecText(String(run.durationS % 60));
    }
    const finished: Gpx = { name: 'GPS の記録', route: run.route, startedAt: run.startedAt };
    setGpx(finished);
    setGpxMessage({ text: GPS_MESSAGES.filled, kind: 'info' });
    if (run.durationS !== null && validateRun(run.distanceM, run.durationS) === null) {
      void save(run.distanceM, run.durationS, finished);
    }
  }

  async function onPickGpx(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // 同じファイルをもう一度選べるようにする
    if (!file) return;
    setGpxMessage(null);
    const result = parseGpx(await file.text(), file.size);
    if (!result.ok) {
      setGpxMessage({ text: GPX_MESSAGES[result.error], kind: 'error' });
      return;
    }
    const { distanceM: gpxDistanceM, durationS: gpxDurationS, startedAt, route } = result.value;
    setKmText(String(gpxDistanceM / 1000));
    if (gpxDurationS !== null) {
      setMinText(String(Math.floor(gpxDurationS / 60)));
      setSecText(String(gpxDurationS % 60));
    }
    setGpx({ name: file.name, route, startedAt });
    // 過ぎた日を選んでいるときは、GPX の開始日と食い違っても選んだ日で保存する（知らせる。02-9 PR 2 ④）
    const gpxDay = startedAt ? toLocalDate(new Date(startedAt)) : null;
    const pickedDay = dayDateOf(day, new Date());
    if (isLateDay(day) && gpxDay !== null && gpxDay !== pickedDay) {
      setGpxMessage({ text: LATE_MESSAGES.gpxOtherDay(dayLabel(gpxDay), dayLabel(pickedDay)), kind: 'info' });
    } else {
      setGpxMessage(gpxDurationS === null ? { text: GPX_MESSAGES.noTime, kind: 'info' } : null);
    }
  }

  // 記録の日時: GPX に開始時刻があればそれ（昔の走りも、その日の記録になる）。無い・未来（5分より先）なら今（きのうの分はきのうの12:00）。
  // あとから記録（late）は、きのうの分、または GPX の開始が今日（日本時間）より前のとき
  function recordedAtOf(source: Gpx | null): { recordedAt: string; late: boolean } {
    const now = new Date();
    const started = source?.startedAt ? new Date(source.startedAt) : null;
    // 過ぎた日を選んでいるときは、GPX の開始時刻より選んだ日を優先する（その日の12:00）
    if (isLateDay(day)) return { recordedAt: recordedAtFor(day, now), late: true };
    if (started && started.getTime() <= now.getTime() + FUTURE_LIMIT_MS) {
      return { recordedAt: started.toISOString(), late: toLocalDate(started) < toLocalDate(now) };
    }
    return { recordedAt: recordedAtFor(day, now), late: false };
  }

  function onSave() {
    if (sending || problem !== null) return;
    void save(distanceM, durationS, gpx);
  }

  // 入力欄の値で保存する。GPS の終了からは、入力欄がまだ更新される前なので、値を引数で受ける
  async function save(distanceM: number, durationS: number, source: Gpx | null) {
    if (sending) return;
    setError(null);
    const { recordedAt, late } = recordedAtOf(source);
    const data = {
      id: crypto.randomUUID(),
      kind: 'run' as const,
      run: { distanceM, durationS, ...(source ? { route: source.route } : {}) },
      recordedAt,
      ...(late ? { late: true } : {}),
    };
    if (!online) {
      // 電波が無いときは、送信待ちに入れて待たずに結果を出す（F-30）
      createRecord.mutate({ data });
      setSaved({ distanceM, durationS, totalBeforeM: totalRunM });
      return;
    }
    setSending(true);
    setInFlight({ distanceM, durationS, totalBeforeM: totalRunM });
    try {
      await createRecord.mutateAsync({ data });
      setSaved({ distanceM, durationS, totalBeforeM: totalRunM, ...(late ? {} : { filmId: data.id }) });
    } catch (e) {
      setError(sendErrorText(e, RUN_MESSAGES.sendError));
    } finally {
      setSending(false);
    }
  }

  if (!signedIn) return <Skeleton />;

  if (shown) {
    const savedPace = paceSecPerKm(shown.distanceM, shown.durationS);
    const trek = shown.totalBeforeM === undefined ? null : trekProgress(shown.totalBeforeM, shown.totalBeforeM + shown.distanceM);
    return (
      <FullScreen
        footer={
          <div className="flex flex-col gap-2">
            {shown.filmId && videoCapable && online && (
              <ThickButton variant="secondary" onClick={() => setFilming(true)}>
                {RECORD_MESSAGES.video}
              </ThickButton>
            )}
            <ThickButton onClick={() => router.push('/log')} autoFocus>
              今日へ
            </ThickButton>
          </div>
        }
      >
        <div className="flex flex-1 flex-col justify-center gap-4 px-4 pb-8">
          <section
            role="status"
            className="fl-stripes relative overflow-hidden rounded-fl bg-teal-dark px-[18px] pt-3.5 pb-5 text-white shadow-[0_4px_0_var(--color-teal-deep)] [--stripe:rgb(0_0_0/0.14)]"
          >
            <span className="fl-tag bg-gold text-fg">ラン</span>
            <p className="mt-3 flex items-center gap-2 text-2xl leading-snug font-extrabold">
              <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gold text-fg">
                <Check className="size-5" strokeWidth={3.2} />
              </span>
              {RUN_MESSAGES.saved}
            </p>
            <p className="mt-2 text-sm leading-relaxed font-bold">{runSavedMessage(shown.distanceM, shown.durationS)}</p>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="text-note font-extrabold">ペース</span>
              <span data-testid="pace" className="fl-num text-3xl">
                {savedPace === null ? '--' : formatPace(savedPace)}
              </span>
            </p>
          </section>
          {trek && (
            <section data-testid="trek-progress" aria-label="日本縦断" className="fl-slab space-y-1 px-4 py-3">
              <p className="text-note font-extrabold tracking-widest text-fg-subtle">日本縦断</p>
              {trek.arrived && <p className="text-lg font-extrabold">{trek.arrived}に着きました！</p>}
              <p className="text-sm font-bold text-fg-muted">{trek.next}</p>
              <Link href="/me?metric=m#japan-trek" className={buttonClass({ variant: 'link' })}>
                日本地図で見る
              </Link>
            </section>
          )}
        </div>
        {filming && shown.filmId && <AutoVideoRecorder recordId={shown.filmId} onClose={() => setFilming(false)} />}
      </FullScreen>
    );
  }

  return (
    <FullScreen
      footer={
        entryOpen && !tracking ? (
          <ThickButton onClick={onSave} disabled={problem !== null || sending}>
            保存する
          </ThickButton>
        ) : undefined
      }
    >
      <header className="flex items-center gap-1 px-2 pt-3">
        <Link
          href="/log"
          aria-label="とじる"
          className={buttonClass({ variant: 'icon' }, '[&_svg]:size-7')}
        >
          <X aria-hidden className="size-6" />
        </Link>
      </header>

      <div className={cn('flex flex-1 flex-col gap-5 px-4 pt-2', entryOpen ? 'pb-24' : 'pb-8')}>
        <h1 className="text-page-title leading-tight font-extrabold">ラン</h1>
        {isLateDay(day) && (
          <p className="rounded-fl bg-gold-light px-4 py-2 text-center text-sm font-extrabold text-fg">{lateBannerText(day, new Date())}</p>
        )}

        {/* GPS は今のランだけ。過ぎた日は手入力か GPX（02-9 PR 2 ④） */}
        {isLateDay(day) ? <p className="text-note font-bold text-fg-muted">{LATE_MESSAGES.pastRunHint}</p> : <GpsTracker onFinish={onGpsFinish} onActiveChange={setTracking} />}
        {!tracking && <TrekStrip totalRunM={totalRunM} />}
        {!tracking && (
          <GpxPicker
            online={online}
            gpx={gpx}
            message={gpxMessage}
            onPick={onPickGpx}
            onClear={clearGpx}
            manualOpen={entryOpen}
            onOpenManual={() => setManual(true)}
          />
        )}
        {/* 保存する前に、読み取ったルートの形を確かめられる（U19）。保存後の詳細と同じ地図の部品 */}
        {!tracking && gpx && <RouteMap route={gpx.route} />}

        {!tracking && entryOpen && (
          <>
        <NumberField
          label="距離（km）"
          unit="km"
          inputMode="decimal"
          value={kmText}
          onChange={onKmChange}
          placeholder="例 5.2"
          invalid={distanceProblem}
          big
        />
        {distanceProblem && <Hint>{RUN_MESSAGES.distanceRange}</Hint>}

        <div>
          <p className="mb-2 text-sm font-extrabold text-fg-muted">時間</p>
          <div className="flex items-end gap-3">
            <NumberField label="時間（分）" unit="分" inputMode="numeric" value={minText} onChange={setMinText} placeholder="例 32" invalid={durationProblem} />
            <NumberField label="時間（秒）" unit="秒" inputMode="numeric" value={secText} onChange={setSecText} placeholder="例 10" invalid={durationProblem} />
          </div>
          {durationProblem && <Hint>{RUN_MESSAGES.durationRange}</Hint>}
        </div>

        <section aria-label="ペース" className="fl-slab flex items-baseline justify-between px-4 py-3">
          <span className="text-sm font-extrabold text-fg-muted">ペース（1kmあたり）</span>
          <span data-testid="pace" className={cn('fl-num text-3xl', pace === null ? 'text-fg-subtle' : 'text-brand')}>
            {pace === null ? '--' : formatPace(pace)}
          </span>
        </section>
        {!touched && <p className="text-note font-bold text-fg-muted">距離と時間を入れると、ペースが出ます</p>}
          </>
        )}

        {error && (
          <p role="alert" className="rounded-fl bg-coral-light px-4 py-3 text-sm font-bold text-fg">
            {error}
          </p>
        )}
      </div>
    </FullScreen>
  );
}

// 日本縦断の小さな進み具合（D4）。押すと日本地図。累計が分からないとき（読み込み前・電波なし）は進みを出さず、入口だけ
function TrekStrip({ totalRunM }: { totalRunM: number | undefined }) {
  const pos = totalRunM === undefined ? null : locateOnRoute(totalRunM);
  return (
    <Link
      href="/me?metric=m#japan-trek"
      data-testid="trek-strip"
      className="fl-slab block space-y-1.5 px-4 py-3 outline-none focus-visible:border-teal"
    >
      <span className="flex flex-wrap items-center justify-between gap-x-2 text-sm font-extrabold">
        <span className="[word-break:auto-phrase]">日本縦断{pos ? ` · ${pos.name}のあたり` : ''}</span>
        <span className="flex items-center whitespace-nowrap text-brand">
          日本地図で見る
          <ChevronRight aria-hidden className="size-4" />
        </span>
      </span>
      {pos && (
        <>
          <span aria-hidden className="relative block h-1.5 overflow-hidden rounded-full bg-line">
            <span className="absolute inset-y-0 left-0 bg-coral" style={{ width: `${Math.min(100, (pos.kmInLap / TOTAL_KM) * 100)}%` }} />
          </span>
          <span className="block text-note font-bold text-fg-muted">{nextText(pos)}</span>
        </>
      )}
    </Link>
  );
}

// 手入力・GPX は、START の下の小さなリンク。電波が無いときは GPX を選べない（GPX は電波があるときだけ）
function GpxPicker({
  online,
  gpx,
  message,
  onPick,
  onClear,
  manualOpen,
  onOpenManual,
}: {
  online: boolean;
  gpx: Gpx | null;
  message: { text: string; kind: 'error' | 'info' } | null;
  onPick: (e: ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
  manualOpen: boolean;
  onOpenManual: () => void;
}) {
  const linkClass = 'flex min-h-11 items-center rounded-fl px-2 text-sm font-extrabold text-brand underline outline-none focus-visible:ring-4 focus-visible:ring-teal/40';
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap justify-center gap-x-5">
        {!manualOpen && (
          <ThickButton variant="link" onClick={onOpenManual} className={linkClass}>
            手入力で記録
          </ThickButton>
        )}
        <label className={cn(linkClass, 'focus-within:ring-4 focus-within:ring-teal/40', online ? 'cursor-pointer' : 'opacity-60')}>
          <span>ほかのアプリの記録を取り込む</span>
          <input type="file" accept=".gpx,application/gpx+xml" disabled={!online} onChange={onPick} className="sr-only" />
        </label>
      </div>
      <InfoTip label="取り込むファイルの説明" className="text-center">ふだん使っているラン用のアプリ（Strava・Garmin Connect など）で書き出した記録のファイル（GPX 形式）を選んでください。</InfoTip>
      {!online && <p className="text-sm font-bold text-fg-muted">{GPX_MESSAGES.offline}</p>}
      {gpx && (
        <p className="flex items-center justify-between gap-2 text-sm font-bold text-fg">
          <span>{gpx.name} を読み取りました</span>
          <ThickButton variant="link" className="shrink-0" onClick={onClear}>
            取り込みをはずす
          </ThickButton>
        </p>
      )}
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={cn('rounded-fl px-4 py-3 text-sm font-bold text-fg', message.kind === 'error' ? 'bg-coral-light' : 'bg-canvas')}>
          {message.text}
        </p>
      )}
    </div>
  );
}

function Hint({ children }: { children: string }) {
  return <p className="-mt-3 text-sm font-bold text-fg">{children}</p>;
}

// 大きな数字の入力欄。文字として受け、読み取りと範囲の検査は lib/run.ts に任せる（打っている途中の「5.」なども壊さない）
function NumberField({
  label,
  unit,
  value,
  onChange,
  inputMode,
  placeholder,
  invalid,
  big = false,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (next: string) => void;
  inputMode: 'decimal' | 'numeric';
  placeholder: string;
  invalid: boolean;
  big?: boolean;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={cn(
        'fl-slab flex min-w-0 items-baseline gap-2 px-4 py-3 focus-within:border-teal',
        big ? 'w-full' : 'flex-1',
        invalid && 'border-coral',
      )}
    >
      <input
        id={id}
        type="text"
        inputMode={inputMode}
        aria-label={label}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'fl-num min-w-0 flex-1 bg-transparent leading-none text-fg outline-none placeholder:text-line-dark',
          big ? 'text-[56px]' : 'text-[44px]',
        )}
      />
      <span className="shrink-0 text-xl font-extrabold text-fg-muted">{unit}</span>
    </label>
  );
}

function Skeleton() {
  return (
    <FullScreen>
      <div aria-busy="true" aria-label="読み込み中" className="space-y-4 px-4 pt-8">
        <div className="h-8 w-24 animate-pulse rounded-lg bg-canvas" />
        <div className="h-24 animate-pulse rounded-fl bg-canvas" />
        <div className="h-24 animate-pulse rounded-fl bg-canvas" />
      </div>
    </FullScreen>
  );
}
