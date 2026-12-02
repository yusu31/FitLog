'use client';

import { ChevronLeft, Moon, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ALL_BACK_KEYS, BACK_TARGETS, backTarget } from '@/lib/back-target';
import { useState } from 'react';
import { ghostLegend } from '@/lib/map/ghost-legend';
import { RouteMap } from './route-map';
import { SocialSection } from './social-section';
import { VideoPlayer } from './video-player';
import { ConfirmDialog } from '@/components/fitlog/confirm-dialog';
import { AppShell } from '@/components/fitlog/app-shell';
import { LoadFailure } from '@/components/fitlog/load-failure';
import { buttonClass, ThickButton } from '@/components/fitlog/thick-button';
import { sendErrorText } from '@/lib/api/api-error';
import { useCreateExercise, useGetCalories, useGetCurrentGroup, useGetPrevious, useGetRecord, useListExercises, type RecordDetailResponse, type RecordedExercise } from '@/lib/api/generated';
import { SaveRoutine } from '@/components/routine/save-routine';
import { RecordMemo } from './record-memo';
import { RecordCaption } from './record-caption';
import { RecordVideoDelete } from './record-video-delete';
import { setCopyPlan } from '@/lib/copy-plan';
import {
  formatDistance,
  formatDuration,
  formatJstTime,
  formatMonthDay,
  formatPace,
  formatSet,
  WEEKDAYS,
  weekdayIndex,
} from '@/lib/format';
import { CopiedTag } from '@/components/fitlog/copied-tag';
import { LateTag } from '@/components/fitlog/late-tag';
import { DETAIL_MESSAGES, FRIEND_MESSAGES, GHOST_MESSAGES, ME_MESSAGES, RECORD_MESSAGES, ghostUpMessage } from '@/lib/messages';
import { useRecordMutations } from '@/lib/mutations';
import { setOutcomes } from '@/lib/record-detail';
import { BODY_CONNECT_MESSAGES, formatKcal } from '@/lib/body/body';
import { useOnline } from '@/lib/use-browser-state';
import { useRequireSession } from '@/lib/use-require-session';
import { useWeightUnit } from '@/lib/use-preferences';
import { InfoTip } from '@/components/fitlog/info-tip';

// S-21 記録の詳細（docs/screen-design.md 1章。v8 の部品の組み合わせ）。02-2 では記録の種類・日時・セット・ラン・取り消しまで。
// スタンプ・コメント・動画・ルートは 02-4 で足す（枠は置かない）。
// API の応答には「だれの記録か」が無い。自分の記録（自分タブから `&from=me` で来たとき）だけ、ゴースト比べと取り消しを出す
export function RecordDetailView() {
  const { signedIn } = useRequireSession();
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const mine = params.get('from') === 'me';
  // 仲間の足跡から来たとき、書いた人の userId（メニューのコピーのコピー元。サーバーが同じグループかを確かめる）
  const by = params.get('by') ?? '';
  const router = useRouter();
  const online = useOnline();
  const { deleteRecord } = useRecordMutations();
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, isPending, isError, refetch } = useGetRecord(id, { query: { enabled: signedIn && id !== '' } });
  // 戻り先は「来た所」（?back=）。無ければ自分の記録は自分へ、それ以外は仲間へ（N3。自分の記録か＝from=me とは別の値）
  // 02-10 R-NAV-2: 直接開いたときの親は、自分の記録＝記録タブ（したことを見る所）／仲間の記録＝ホーム（タイムライン）。
  // 仲間のプロフィールから来たとき（back=member）は、その仲間のプロフィールへ戻す（id は by で運ぶ）
  const back =
    params.get('back') === 'member' && by !== ''
      ? { href: `/member?id=${encodeURIComponent(by)}`, label: DETAIL_MESSAGES.backMember, tab: '/friends' as const }
      : backTarget(params.get('back'), ALL_BACK_KEYS, mine ? BACK_TARGETS.log : BACK_TARGETS.home);

  function onDelete() {
    setConfirming(false);
    setRemoving(true);
    setNotice(null);
    deleteRecord
      .mutateAsync({ id })
      .then(() => router.replace('/me'))
      .catch((e: unknown) => {
        setRemoving(false);
        setNotice(sendErrorText(e, ME_MESSAGES.deleteError));
      });
  }

  const header = (
    <header className="flex items-center px-2 pt-4 pr-4">
      <Link
        href={back.href}
        aria-label={back.label}
        className={buttonClass({ variant: 'icon' }, '[&_svg]:size-7')}
      >
        <ChevronLeft aria-hidden className="size-6" />
      </Link>
    </header>
  );

  if (!signedIn || (id !== '' && isPending)) {
    return (
      <AppShell tab={back.tab}>
        {header}
        <div aria-busy="true" aria-label="読み込み中" className="space-y-3 px-4 pt-4">
          <div className="h-9 w-40 animate-pulse rounded-lg bg-canvas" />
          <div className="h-24 animate-pulse rounded-fl bg-canvas" />
          <div className="h-24 animate-pulse rounded-fl bg-canvas" />
        </div>
      </AppShell>
    );
  }
  if (removing) {
    return (
      <AppShell tab={back.tab}>
        {header}
        <p role="status" className="px-4 pt-8 text-center font-bold text-fg-muted">
          {DETAIL_MESSAGES.removing}
        </p>
      </AppShell>
    );
  }
  // id が無い・存在しない・他人（別グループ）の記録は、どれも同じ 404（存在を教えない）
  if (id === '' || data?.status === 404) {
    return (
      <AppShell tab={back.tab}>
        {header}
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-16 text-center">
          <h1 className="text-page-title font-extrabold">{DETAIL_MESSAGES.notFoundTitle}</h1>
          <p className="text-sm font-bold text-fg-muted">{DETAIL_MESSAGES.notFoundBody}</p>
          <Link href={back.href} className={buttonClass({ variant: 'primary', size: 'sm' }, 'mt-3')}>
            {back.label}
          </Link>
        </div>
      </AppShell>
    );
  }
  if (isError || !data || data.status !== 200) {
    return (
      <AppShell tab={back.tab}>
        {header}
        <LoadFailure message={DETAIL_MESSAGES.loadFailed} onRetry={() => void refetch()} className="mx-4 mt-4" />
      </AppShell>
    );
  }

  const record = data.data;
  return (
    <AppShell tab={back.tab}>
      {header}
      <div className="flex-1 space-y-4 px-4 pt-2 pb-8">
        <Heading record={record} mine={mine} by={by} />
        {notice && (
          <p role="alert" className="rounded-fl bg-coral-light px-4 py-3 text-sm font-bold text-fg">
            {notice}
          </p>
        )}
        {record.kind === 'workout' && <Workout record={record} mine={mine} />}
        {record.kind === 'workout' && !mine && by !== '' && (record.exercises?.length ?? 0) > 0 && <CopyButton record={record} fromUserId={by} />}
        {record.kind === 'workout' && mine && (record.exercises?.length ?? 0) > 0 && <SaveRoutine recordId={record.id} />}
        {record.videoId && <VideoPlayer videoId={record.videoId} />}
        <RecordCaption recordId={record.id} caption={record.caption} mine={mine} />
        {record.kind === 'run' && record.run && <Run distanceM={record.run.distanceM} durationS={record.run.durationS} />}
        {record.kind === 'run' && record.run?.route && <RouteMap route={record.run.route} ghost={record.previousRun?.route} distanceM={record.run.distanceM} durationS={record.run.durationS} />}
        {record.kind === 'run' && record.run?.route && record.previousRun && (
          <p className="text-center text-note font-bold text-fg-muted">{ghostLegend(record.previousRun)}</p>
        )}
        {record.kind === 'rest' && (
          <p className="fl-slab px-4 py-5 text-center text-sm font-bold text-fg-muted">{DETAIL_MESSAGES.restBody}</p>
        )}
        {mine && record.kind !== 'rest' && record.kind !== 'post' && <RecordKcal recordId={record.id} />}
        {mine && record.kind !== 'post' && <RecordMemo recordId={record.id} note={record.note} rpe={record.rpe} />}
        {mine && record.videoId && <RecordVideoDelete recordId={record.id} isPost={record.kind === 'post'} />}
        <SocialSection recordId={record.id} kind={record.kind} mine={mine} />
        {mine && (
          <section aria-label={DETAIL_MESSAGES.deleteRegion} className="mt-10 border-t-2 border-line pt-6">
            <ThickButton variant="danger" size="sm" className="mx-auto flex" disabled={!online} onClick={() => setConfirming(true)}>
              <Trash2 aria-hidden />
              {DETAIL_MESSAGES.deleteButton}
            </ThickButton>
            {!online && <p className="mt-2 text-center text-note text-fg-muted">{ME_MESSAGES.offlineNote}</p>}
          </section>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        title={ME_MESSAGES.deleteTitle}
        description={<>{record.kind === 'workout' ? ME_MESSAGES.deleteNote : record.kind === 'post' ? '投稿を取り消します。動画も消えます。' : 'この記録を取り消します。'}</>}
        confirmLabel="削除する"
        onConfirm={onDelete}
        onCancel={() => setConfirming(false)}
      />
    </AppShell>
  );
}

const KIND_LABEL = {
  workout: DETAIL_MESSAGES.kindWorkout,
  run: DETAIL_MESSAGES.kindRun,
  rest: DETAIL_MESSAGES.kindRest,
  post: DETAIL_MESSAGES.kindPost,
} as const;

// 種類（見出し）と、日本時間の日付・曜日・時刻
function Heading({ record, mine, by }: { record: RecordDetailResponse; mine: boolean; by: string }) {
  return (
    <div>
      {mine ? <p className="text-sm font-extrabold text-fg-muted">{DETAIL_MESSAGES.ownerMine}</p> : <FriendOwner by={by} />}
      <h1 className="flex items-center gap-2 text-page-title leading-tight font-extrabold">
        {record.kind === 'rest' && (
          <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-grape-dark text-white">
            <Moon className="size-4" />
          </span>
        )}
        {KIND_LABEL[record.kind]}
      </h1>
      <p className="mt-1 text-sm font-bold text-fg-muted">
        <span className="fl-num text-base text-fg">{formatMonthDay(record.localDate)}</span>（{WEEKDAYS[weekdayIndex(record.localDate)]}）
        {' '}
        {record.late ? <LateTag /> : formatJstTime(record.recordedAt)}
        {record.copiedFrom && <>{' '}<CopiedTag name={record.copiedFrom.name} /></>}
      </p>
    </div>
  );
}

// 仲間の記録の持ち主の名前（A05-3・A05-5）。グループの顔ぶれから引く。抜けた仲間・by が無いときは「仲間の記録」
function FriendOwner({ by }: { by: string }) {
  const { data } = useGetCurrentGroup({ query: { enabled: by !== '' } });
  const name = data?.status === 200 ? (data.data.members.find((m) => m.id === by)?.name ?? null) : null;
  return <p className="text-sm font-extrabold text-fg-muted">{DETAIL_MESSAGES.ownerFriend(name)}</p>;
}

// 仲間のメニューをコピーして始める（F-24）。種目と回数・重さを、今日の記録画面に「やる予定」として渡す。
// 記録はここでは作らない（「できた」を押したときに初めて作る）。自分の一覧に無い種目は、同じ名前の種目があればそれ、無ければ自分の種目として作る（仮置き）
function CopyButton({ record, fromUserId }: { record: RecordDetailResponse; fromUserId: string }) {
  const router = useRouter();
  const online = useOnline();
  const createExercise = useCreateExercise();
  const { data: exerciseData } = useListExercises();
  const { data: groupData } = useGetCurrentGroup();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = exerciseData?.status === 200 ? exerciseData.data : [];
  const fromName = groupData?.status === 200 ? (groupData.data.members.find((m) => m.id === fromUserId)?.name ?? null) : null;

  async function onCopy() {
    setBusy(true);
    setError(null);
    try {
      const items = [];
      for (const e of record.exercises ?? []) {
        let id = mine.find((m) => m.id === e.exerciseId)?.id ?? mine.find((m) => m.name.toLowerCase() === e.name.toLowerCase())?.id;
        if (!id) {
          const res = await createExercise.mutateAsync({ data: { name: e.name, bodyPart: e.bodyPart ?? 'chest' } });
          if (res.status !== 201) throw new Error('create');
          id = res.data.id;
        }
        items.push({ exerciseId: id, name: e.name, sets: e.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps })) });
      }
      setCopyPlan({ fromUserId, fromName, items });
      router.push(`/record?exercise=${encodeURIComponent(items[0].exerciseId)}&plan=1`);
    } catch (e) {
      setBusy(false);
      setError(sendErrorText(e, FRIEND_MESSAGES.copyFailed));
    }
  }

  return (
    <div>
      <ThickButton size="sm" className="w-full" disabled={!online || busy} onClick={() => void onCopy()}>
        {busy ? FRIEND_MESSAGES.copying : FRIEND_MESSAGES.copyButton}
      </ThickButton>
      <InfoTip label="この内容で始めるの説明" className="text-center">{DETAIL_MESSAGES.copyExplain}</InfoTip>
      {!online && <p className="mt-2 text-center text-note text-fg-muted">{FRIEND_MESSAGES.copyOffline}</p>}
      {error && (
        <p role="alert" className="mt-2 rounded-fl bg-coral-light px-4 py-3 text-sm font-bold text-fg">
          {error}
        </p>
      )}
    </div>
  );
}

function Workout({ record, mine }: { record: RecordDetailResponse; mine: boolean }) {
  const exercises = record.exercises ?? [];
  if (exercises.length === 0) {
    return <p className="fl-slab px-4 py-5 text-center text-sm font-bold text-fg-muted">{DETAIL_MESSAGES.noSets}</p>;
  }
  return (
    <div className="space-y-4">
      {exercises.map((e) => (
        <ExerciseBlock key={e.exerciseId} exercise={e} recordedAt={record.recordedAt} mine={mine} />
      ))}
    </div>
  );
}

// 1種目ぶん。自分の記録なら、その記録より前の「前回」「自己ベスト」を取って、セットごとの結果を出す
// （取れない間・取れなかったときは、結果を出さずセットの値だけ出す）
function ExerciseBlock({ exercise, recordedAt, mine }: { exercise: RecordedExercise; recordedAt: string; mine: boolean }) {
  const unit = useWeightUnit();
  const { data } = useGetPrevious(exercise.exerciseId, { before: recordedAt }, { query: { enabled: mine } });
  const previous = mine && data?.status === 200 ? data.data : null;
  const outcomes = previous
    ? setOutcomes(exercise.sets, previous.previous?.sets ?? null, previous.personalBest?.volume ?? null)
    : null;

  return (
    <section aria-label={exercise.name}>
      <h2 className="mb-2 text-base font-extrabold">{exercise.name}</h2>
      <ol className="space-y-2">
        {exercise.sets.map((s, i) => {
          const o = outcomes?.[i];
          return (
            <li key={s.id} className="fl-slab flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <span className="w-12 shrink-0 text-note font-bold text-fg-muted">セット{s.setNo}</span>
              <span className="fl-num min-w-0 flex-1 text-xl">{formatSet(s, unit)}</span>
              {o?.isBest && <span className="fl-tag bg-gold !py-0 !text-note !leading-4 text-fg">{RECORD_MESSAGES.best}</span>}
              {o && (o.result === 'up' || o.result === 'down') && (
                <span className="w-full pl-[60px] text-note font-bold text-fg-muted">{resultText(o.result, o.diff)}</span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// 変化があるとき（前回超え・下回り）だけ出す。「おなじ」「記録したよ」は並ぶと伸びた所が埋もれるので出さない（A05-2）
const resultText = (result: 'up' | 'down', diff: number): string => (result === 'up' ? ghostUpMessage(diff) : GHOST_MESSAGES.down);

function Run({ distanceM, durationS }: { distanceM: number; durationS: number }) {
  const pace = formatPace(distanceM, durationS);
  return (
    <dl className="fl-slab grid grid-cols-3 gap-2 px-3 py-4 text-center">
      <Stat label="距離" value={formatDistance(distanceM)} />
      <Stat label="時間" value={formatDuration(durationS)} />
      <Stat label="ペース" value={pace ?? '—'} />
    </dl>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-note font-bold text-fg-muted">{label}</dt>
      <dd className="fl-num mt-1 text-xl break-keep">{value}</dd>
    </div>
  );
}

// 推定消費カロリー（B14b。自分の記録だけ）。体重が無い・時間が測れない・読み込めないときは何も出さない
function RecordKcal({ recordId }: { recordId: string }) {
  const { data } = useGetCalories(recordId);
  const text = formatKcal(data?.status === 200 ? data.data.kcal : null);
  if (!text) return null;
  return (
    <p data-testid="record-kcal" className="fl-slab px-4 py-3 text-center text-sm font-extrabold">
      {text}
      <span className="ml-2 text-note font-bold text-fg-muted">{BODY_CONNECT_MESSAGES.kcalNote}</span>
    </p>
  );
}
