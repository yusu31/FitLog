'use client';

import Link from 'next/link';
import { Check, Moon } from 'lucide-react';
import { cn } from 'cn';
import { MyChara } from '@/components/fitlog/my-chara';
import { buttonClass } from '@/components/fitlog/thick-button';
import { GROUND_NAMES } from '@/components/friends/friends-text';
import type { GroupBackground, WeekDay } from '@/lib/api/generated';
import { useGetCurrentGroup, useGetWeek, useListRecords } from '@/lib/api/generated';
import { WEEKDAYS, formatMonthDay, weekdayIndex } from '@/lib/format';
import { pickHomeBeat, pickHomeGhost } from '@/lib/home-ghost';
import { HOME_MESSAGES } from '@/lib/messages';
import { toLocalDate } from '@/lib/shared/local-date';

// ホームの主役「今日の舞台」（02-10 監査 ⑦「ホームのデザインがしょぼい」→ 市場リサーチ S3 の部品で作り直した）。
// - 主役は1つ（Duolingo のタブ改修: 枠を入れ子にせず、余白で区切る）。ホームの一番上に、自分のキャラが立つ舞台を置く
// - キャラは舞台の真ん中に1か所だけ（Finch）。今日の一言は、キャラの吹き出し（文字を写真の上に直接置かないので、読みやすさが絵に左右されない）
// - やることは1つを大きく（Nike Run Club・Duolingo の大きな開始ボタン）。記録済みの日は「記録を見る」
// - 今週の7日は小さなドット（記録=金・休み=紫・まだ=薄い）。円の輪（Apple の Activity rings）は Apple の規約で真似ない
// 地面の絵はグループの背景（仲間タブの運動場と同じ絵。グループが無ければ運動場）。160×90 の本物のドット絵なので、
// スマホは3倍・PC は4倍の整数倍で敷く（半端な倍率だとドットの大きさが不ぞろいになる。02-10 監査 ⑤ と同じ理由）。キャラも 64px の2倍。
// 責める言葉・下回りの表示・連続日数は出さない（要件）。前回の数字は小さく添えるだけ（02-10 C-23）
const CONFETTI = ['bg-gold left-[12%] top-3', 'bg-coral left-[30%] top-1', 'bg-white left-[52%] top-4', 'bg-gold left-[70%] top-2', 'bg-coral left-[86%] top-5'];
const DOT_TEXT = { rec: '記録あり', rest: 'おやすみ', none: 'まだ' } as const;

export function HomeStage() {
  const today = toLocalDate(new Date());
  const week = useGetWeek({ date: today });
  const days = week.data?.status === 200 ? week.data.data.days : [];
  const status = week.data?.status === 200 ? (days.find((d) => d.date === today)?.status ?? 'none') : null;
  const text = status === 'rec' ? HOME_MESSAGES.todayRecorded : status === 'rest' ? HOME_MESSAGES.todayRest : HOME_MESSAGES.todayNone;
  const recent = useListRecords({ limit: '10' });
  const items = recent.data?.status === 200 ? recent.data.data.items : [];
  const ghost = pickHomeGhost(items, today);
  const beat = status === 'rec' ? pickHomeBeat(items, today) : null;
  const pose = status === 'rec' ? 'cheer' : status === 'rest' ? 'relax' : 'welcome';
  const group = useGetCurrentGroup();
  const ground: GroupBackground = group.data?.status === 200 ? (group.data.data.background as GroupBackground) : 'yard';

  return (
    <section aria-label="今日" data-testid="home-stage" className="overflow-hidden rounded-3xl border-2 border-line-dark bg-surface shadow-[0_4px_0_rgb(0_0_0/0.06)]">
      {/* 舞台（絵は飾り。中身は吹き出しの文字と下の欄で伝える） */}
      <div
        data-testid="home-scene"
        data-ground={ground}
        className="relative flex h-[228px] flex-col bg-teal-light max-[239px]:h-auto max-[239px]:gap-3 max-[239px]:px-3 max-[239px]:pt-12 max-[239px]:pb-3 [background-position:center_bottom] [background-repeat:no-repeat] [background-size:480px_270px] [image-rendering:pixelated] pc:h-[300px] pc:[background-size:640px_360px]"
        style={{ backgroundImage: `url(/ground/${ground}.png)` }}
      >
        <span className="sr-only">{GROUND_NAMES[ground]}</span>
        <p className="absolute top-3 left-3 rounded-full bg-black/55 px-3 py-1 text-note font-extrabold text-white">
          {formatMonthDay(today)}（{WEEKDAYS[weekdayIndex(today)]}）
        </p>
        {status === 'rec' && (
          // 紙吹雪は飾り（読み上げない・動かさない）
          <div data-testid="home-confetti" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-16">
            {CONFETTI.map((c) => (
              <span key={c} className={`fl-confetti absolute size-2 rotate-12 ${c}`} />
            ))}
          </div>
        )}
        {/* 吹き出し（キャラの一言）。右上に置き、しっぽはキャラへ向ける */}
        <div className="absolute top-12 right-3 left-[42%] pc:left-[46%] max-[239px]:static max-[239px]:w-full">
          <div className="relative rounded-2xl border-2 border-fg bg-surface px-3 py-2.5 shadow-[0_3px_0_rgb(0_0_0/0.15)]">
            <p className="font-extrabold leading-snug text-balance [word-break:auto-phrase]">{status === null ? '　' : text}</p>
            {status === 'rest' && <p className="mt-1 text-note font-bold text-fg-muted">{HOME_MESSAGES.restNote}</p>}
            {beat && (
              <p data-testid="home-beat" className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-note font-bold">
                <span className="fl-tag bg-gold text-fg">{HOME_MESSAGES.beatBadge}</span>
                <span className="text-fg-muted">
                  {beat.prev.text} → {beat.nowText}
                </span>
              </p>
            )}
            <span aria-hidden="true" className="absolute -bottom-[9px] left-5 size-4 rotate-45 border-r-2 border-b-2 border-fg bg-surface" />
          </div>
        </div>
        {/* キャラは床の上（下から少し浮かせる）。タップで一瞬ガッツポーズ（遊び要素） */}
        <div className="absolute bottom-3 left-[10%] pc:left-[14%] max-[239px]:static max-[239px]:self-start">
          <MyChara pose={pose} size={128} tappable />
        </div>
      </div>

      {/* 下の欄: 今週の7日・前回・いちばん大きなボタン */}
      {/* 舞台の色を下まで続ける（②A）。淡いティールから白へ溶かし、白いカードへの落差をなくす */}
      <div data-testid="home-band" className="space-y-3 bg-gradient-to-b from-teal-light from-60% to-surface px-4 pt-3 pb-4">
        {days.length === 7 && <WeekDots days={days} today={today} />}
        {status === 'none' && ghost && (
          <p data-testid="home-ghost-text" className="text-note font-bold text-fg-muted">
            {/* 「セット／）」で折れないよう、日付と中身をそれぞれ折れない塊にする */}
            <span className="inline-block">前回 {ghost.date}</span>
            <span className="inline-block">（{ghost.text}）</span>
          </p>
        )}
        {/* 記録済みの「記録を見る」は帯（淡いティール）に溶けないよう白にする */}
        <Link href="/log" className={buttonClass({ variant: status === 'rec' ? 'secondary' : undefined }, status === 'rec' ? 'w-full bg-surface!' : 'w-full')}>
          {status === 'rec' ? '今日の記録を見る' : '記録をはじめる'}
        </Link>
      </div>
    </section>
  );
}

// 今週の7日のドット（月曜始まり）。色だけに頼らず形（✓・月）でも分かる。押せない表示（日を選ぶのは記録の画面の週の帯）
function WeekDots({ days, today }: { days: readonly WeekDay[]; today: string }) {
  return (
    <ol aria-label="今週の7日" data-testid="home-week" className="flex items-center justify-between gap-1 max-[239px]:flex-wrap max-[239px]:justify-start max-[239px]:gap-y-2">
      {days.map((day) => {
        const status = day.date > today ? 'none' : day.status;
        const isToday = day.date === today;
        const label = WEEKDAYS[weekdayIndex(day.date)];
        return (
          <li
            key={day.date}
            aria-label={`${formatMonthDay(day.date)} ${label}曜 ${isToday ? '今日 ' : ''}${DOT_TEXT[status]}`}
            aria-current={isToday ? 'date' : undefined}
            className="flex flex-1 flex-col items-center gap-1 max-[239px]:flex-none max-[239px]:basis-[calc(25%-4px)]"
          >
            <span aria-hidden="true" className={cn('text-note font-bold', isToday ? 'text-fg' : 'text-fg-muted')}>
              {label}
            </span>
            <span
              aria-hidden="true"
              data-status={status}
              className={cn(
                'flex size-8 items-center justify-center rounded-lg border-2 max-[239px]:size-6',
                status === 'rec' ? 'border-fg bg-gold text-fg' : status === 'rest' ? 'border-fg bg-grape text-white' : 'border-line-dark bg-canvas',
                isToday && 'ring-2 ring-teal-dark ring-offset-2 ring-offset-surface',
              )}
            >
              {status === 'rec' ? <Check className="size-4" strokeWidth={3} /> : status === 'rest' ? <Moon className="size-4" /> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
