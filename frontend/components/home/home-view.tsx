'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { NotificationBell } from '@/components/fitlog/notification-bell';
import { PageTitle } from '@/components/fitlog/app-shell';
import { MyChara } from '@/components/fitlog/my-chara';
import { buttonClass, ThickButton } from '@/components/fitlog/thick-button';
import { FeedSection } from '@/components/friends/feed-section';
import { DemoFriends } from '@/components/home/demo-friends';
import { GroupEvents } from '@/components/home/group-events';
import { TodayBand } from '@/components/home/today-band';
import { WeekVideoStrip } from '@/components/video-grid/week-video-strip';
import { useGetCurrentGroup, useGetWeek, useListRecords } from '@/lib/api/generated';
import { pickHomeGhost } from '@/lib/home-ghost';
import { DEMO_FRIENDS_MESSAGES, HOME_MESSAGES } from '@/lib/messages';
import { setDemoFriends, useDemoFriends } from '@/lib/demo-mode';
import { toLocalDate } from '@/lib/shared/local-date';
import { useAppSession } from '@/lib/use-app-session';

// S-05 ホーム（02-9 ⑫）。上＝自分のキャラと今日の1行、下＝仲間のタイムライン（畳める）。
// ベルは見出しと同じ行の右端（①）。タイムラインは仲間タブから移した（足跡の既読もここで付く）
export function HomeView() {
  return (
    <>
      <PageTitle action={<NotificationBell />}>ホーム</PageTitle>
      <div className="space-y-4 px-4 pt-3">
        <TodayLine />
        <Timeline />
      </div>
    </>
  );
}

// 自分のキャラと、今日の状態を1行で。記録の入口（記録タブ）へのリンクつき
function TodayLine() {
  const today = toLocalDate(new Date());
  const week = useGetWeek({ date: today });
  const status = week.data?.status === 200 ? (week.data.data.days.find((d) => d.date === today)?.status ?? 'none') : null;
  const text = status === 'rec' ? HOME_MESSAGES.todayRecorded : status === 'rest' ? HOME_MESSAGES.todayRest : HOME_MESSAGES.todayNone;
  // 前回の自分（ゴースト。02-9 ⑱）。今日より前の直近の記録。無い・読めないときは何も出さない（責めない）
  const recent = useListRecords({ limit: '10' });
  const ghost = recent.data?.status === 200 ? pickHomeGhost(recent.data.data.items, today) : null;
  return (
    <section aria-label="今日" className="fl-slab flex flex-wrap items-center gap-3 px-4 py-3">
      {/* 02-10 C-11: ゴースト（前回の自分）はレースゲームのゴーストと同じ。2体の足元に名札を付けて、何と何を並べているかを見せる */}
      <div className="flex shrink-0 items-end gap-2">
        {ghost && (
          // 半透明の「前回の自分」。飾りなので読み上げない（読み上げ用の説明は右の1行）
          <figure data-testid="home-ghost" aria-hidden="true" className="flex flex-col items-center gap-1">
            <div className="opacity-40 grayscale">
              <MyChara pose="idle" size={56} />
            </div>
            <figcaption className="fl-tag bg-canvas text-note text-fg-muted">{HOME_MESSAGES.ghostLabel}</figcaption>
          </figure>
        )}
        <div className="flex flex-col items-center gap-1">
          <MyChara pose={status === 'rec' ? 'cheer' : 'idle'} size={72} className="shrink-0" tappable />
          {ghost && (
            <span aria-hidden="true" className="fl-tag bg-teal-light text-note text-fg">
              {HOME_MESSAGES.nowLabel}
            </span>
          )}
        </div>
      </div>
      <div className="min-w-0 flex-1 basis-32 space-y-2">
        <p className="font-extrabold">{status === null ? '　' : text}</p>
        {ghost && (
          <p data-testid="home-ghost-text" className="text-note font-bold text-fg-muted">
            前回 {ghost.date}（{ghost.text}）と並べよう
          </p>
        )}
        <Link href="/log" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
          記録を開く
        </Link>
      </div>
    </section>
  );
}

// 仲間のタイムライン。グループが無いときは、仲間タブ（招待・作成の入口）へ案内する。「畳める」は <details>（開閉の button を増やさない）
function Timeline() {
  const group = useGetCurrentGroup();
  const noGroup = group.data?.status === 404;
  const { data: session } = useAppSession();
  const alone = group.data?.status === 200 && group.data.data.members.length <= 1;
  const demo = useDemoFriends();
  return (
    <div className="relative">
      {/* 02-9 ⑭: 講師・転職先に見せるための「デモ仲間 有り／無し」。見出しの横。見出しの開閉（details）の外に置く */}
      <ThickButton
        tone="white"
        size="sm"
        aria-pressed={demo}
        aria-label={`${DEMO_FRIENDS_MESSAGES.toggleLabel} ${demo ? DEMO_FRIENDS_MESSAGES.toggleOn : DEMO_FRIENDS_MESSAGES.toggleOff}`}
        className="absolute top-1 right-9 z-10"
        onClick={() => setDemoFriends(!demo)}
      >
        {DEMO_FRIENDS_MESSAGES.toggleLabel} {demo ? DEMO_FRIENDS_MESSAGES.toggleOn : DEMO_FRIENDS_MESSAGES.toggleOff}
      </ThickButton>
    <details open className="group space-y-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-fl px-1 text-lg font-extrabold outline-none focus-visible:ring-4 focus-visible:ring-teal/40 pr-44 [&::-webkit-details-marker]:hidden">
        {HOME_MESSAGES.timeline}
        <ChevronDown aria-hidden className="size-5 text-fg-muted transition-transform group-open:rotate-180" />
      </summary>
      {demo && <DemoFriends />}
      {group.isPending ? (
        <div aria-busy="true" aria-label="読み込み中" className="h-40 animate-pulse rounded-fl bg-canvas" />
      ) : noGroup ? (
        <div className="fl-slab space-y-2 px-4 py-3">
          <p className="text-sm font-bold">{HOME_MESSAGES.noGroup}</p>
          <Link href="/friends" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
            仲間を探す
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {group.data?.status === 200 && <TodayBand group={group.data.data} meId={session?.user.id} />}
          {group.data?.status === 200 && <GroupEvents events={group.data.data.events} meId={session?.user.id} />}
          {!alone && <WeekVideoStrip />}
          <FeedSection hideEmptyTotals={alone} />
        </div>
      )}
    </details>
    </div>
  );
}
