'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { SettingsLink } from '@/components/fitlog/settings-link';
import { PageTitle } from '@/components/fitlog/app-shell';
import { buttonClass } from '@/components/fitlog/thick-button';
import { FeedSection } from '@/components/friends/feed-section';
import { DemoFriends } from '@/components/home/demo-friends';
import { GroupEvents } from '@/components/home/group-events';
import { HomeStage } from '@/components/home/home-stage';
import { TodayBand } from '@/components/home/today-band';
import { WeekVideoStrip } from '@/components/video-grid/week-video-strip';
import { useGetCurrentGroup } from '@/lib/api/generated';
import { HOME_MESSAGES } from '@/lib/messages';
import { useDemoFriends } from '@/lib/demo-mode';
import { DemoFriendsSwitch } from '@/components/fitlog/view-controls';
import { useAppSession } from '@/lib/use-app-session';

// S-05 ホーム（02-9 ⑫）。上＝今日の舞台（HomeStage: 自分のキャラ・吹き出し・今週の7日・記録の大きなボタン）、下＝仲間のタイムライン（畳める）。
// ベルは見出しと同じ行の右端（①）。タイムラインは仲間タブから移した（足跡の既読もここで付く）
export function HomeView() {
  return (
    <>
      {/* 右上: スマホはデモ仲間の切替＋歯車。PC はデモ仲間を画面の右上（view-controls）に出すので、ここは歯車だけ（02-10 C-02・C-21: ベルは廃止し、通知は設定の先頭へ） */}
      <PageTitle
        logo
        action={
          <div className="flex items-center gap-1">
            <DemoFriendsSwitch className="min-[1024px]:hidden" />
            <SettingsLink />
          </div>
        }
      >
        ホーム
      </PageTitle>
      <div className="space-y-4 px-4 pt-3">
        <HomeStage />
        <Timeline />
      </div>
    </>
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
    <details open className="group space-y-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-fl px-1 text-lg font-extrabold outline-none focus-visible:ring-4 focus-visible:ring-teal/40 [&::-webkit-details-marker]:hidden">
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
            {/* 195幅では3行に折れる。言葉の途中で切れないよう、まとまりごとに折れない塊にする（#543）。
                ボタンは flex なので、塊を1つの span で包まないと塊ごとに別の列になって間が空く */}
            <span>
              {['グループを', '作る・', '参加する'].map((w) => (
                <span key={w} className="inline-block">
                  {w}
                </span>
              ))}
            </span>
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
