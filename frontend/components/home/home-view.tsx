'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { SettingsLink } from '@/components/fitlog/settings-link';
import { PageTitle } from '@/components/fitlog/app-shell';
import { buttonClass } from '@/components/fitlog/thick-button';
import { FeedSection } from '@/components/friends/feed-section';
import { FeedTabs } from '@/components/home/feed-tabs';
import { DemoFriends, DemoMedia } from '@/components/home/demo-friends';
import { GroupEvents } from '@/components/home/group-events';
import { HomeStage } from '@/components/home/home-stage';
import { TodayBand } from '@/components/home/today-band';
import { WeekStrip } from '@/components/today/week-strip';
import { MediaTab } from '@/components/video-grid/media-tab';
import { useGetCurrentGroup, useGetWeek } from '@/lib/api/generated';
import { dayModeOfDate, selectableDates, withDay } from '@/lib/day-mode';
import { toLocalDate } from '@/lib/shared/local-date';
import { HOME_MESSAGES } from '@/lib/messages';
import { useDemoFriends } from '@/lib/demo-mode';
import { DemoFriendsSwitch } from '@/components/fitlog/view-controls';
import { useAppSession } from '@/lib/use-app-session';

// S-05 ホーム（02-9 ⑫）。上＝今週の日付バー（⑭-2・記録タブと同じ部品）、その下＝今日の舞台（HomeStage: 自分のキャラ・吹き出し・記録の大きなボタン）、下＝仲間のタイムライン（畳める）。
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
      <HomeWeek />
      <div className="space-y-4 px-4 pt-3">
        <HomeStage />
        <Timeline />
      </div>
    </>
  );
}

// ⑭-2（要望 ⑪）: 記録タブと同じ緑の日付バーを、ヘッダーのすぐ下に横いっぱいで置く（1A）。
// 押せる日も記録タブと同じ（今週の過ぎた日・今日・きのう）。押すと記録タブがその日を選んだ状態で開く（3A。?day= で運ぶ）。
// 週のデータは舞台（HomeStage）と同じ問い合わせなので、通信は増えない。読み込み中は同じ高さの枠で場所を取り、下がずれないようにする。
// 読めなかったときは何も出さない（舞台の吹き出しとボタンは出るので、ホームは使える）
function HomeWeek() {
  const router = useRouter();
  const now = new Date();
  const today = toLocalDate(now);
  const week = useGetWeek({ date: today });
  if (week.isPending) return <div data-testid="home-week-loading" aria-hidden className="h-[140px] animate-pulse bg-canvas short:h-[88px]" />;
  const days = week.data?.status === 200 ? week.data.data.days : [];
  if (days.length !== 7) return null;
  return <WeekStrip days={days} today={today} selectable={selectableDates(now)} onSelect={(date) => router.push(withDay('/log/', dayModeOfDate(date, new Date())))} />;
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
      {/* デモ仲間ON: グループに入っているときは、本物と同じ並び（帯 → イベント → タブ）にするため下で出す。入っていない・読み込み中はここ */}
      {demo && group.data?.status !== 200 && <FeedTabs timeline={<DemoFriends />} media={<DemoMedia />} />}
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
          {/* デモ仲間ON中は、見本のタブだけを出す（タブが上下2組になるのを避ける）。位置は本物と同じ＝帯・イベントの下 */}
          {demo ? (
            group.data?.status === 200 && <FeedTabs timeline={<DemoFriends />} media={<DemoMedia />} />
          ) : (
            <FeedTabs timeline={<FeedSection hideEmptyTotals={alone} />} media={<MediaTab />} />
          )}
        </div>
      )}
    </details>
    </div>
  );
}
