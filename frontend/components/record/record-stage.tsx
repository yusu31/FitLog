'use client';

import type { ReactNode } from 'react';
import { cn } from 'cn';
import { ScreenHeader } from '@/components/fitlog/screen-header';

// 記録中の見出し（M4）。上に × ・種目名・自分のキャラ（72px）を置き、その下にできたセットを金のコインで数える。
// ・キャラはトレーニング中の動き。「できた」の直後（cheering）だけガッツポーズになり、「+1」が浮かんで、最新のコインが弾む
// ・コインは前回のセット数（なければいまの数）ぶん。多すぎると数えにくいので最大 12 個にし、超えたら割合で金にする
// ・進み具合の読み上げは role=progressbar（コインは飾り）。動きは globals.css の fl-coin-pop・fl-plus1（動きを減らす設定では止まる）
// 景色の帯（ジム）はやめた。ランと同じ見出しの形にそろえる（ScreenHeader）
const MAX_COINS = 12;

export function coinCounts(done: number, total: number): { coins: number; gold: number } {
  const coins = Math.min(Math.max(total, 1), MAX_COINS);
  const gold = total <= MAX_COINS ? Math.min(done, coins) : Math.min(coins, Math.round((done / total) * coins));
  return { coins, gold };
}

export function RecordStage({
  closer,
  title,
  done,
  total,
  pct,
  progressText,
  cheering,
  cheerCount,
}: {
  closer: ReactNode;
  title: string;
  done: number;
  total: number;
  pct: number;
  progressText: string;
  cheering: boolean;
  cheerCount: number;
}) {
  const { coins, gold } = coinCounts(done, total);
  return (
    <div data-testid="record-stage" className="shrink-0">
      <ScreenHeader
        closer={closer}
        title={title}
        pose={cheering ? 'cheer' : 'train'}
        extra={
          cheering && cheerCount > 0 ? (
            <span
              key={cheerCount}
              aria-hidden="true"
              data-testid="record-plus1"
              className="fl-plus1 pointer-events-none absolute top-0 right-full text-[28px] leading-none font-extrabold italic text-gold [-webkit-text-stroke:1.5px_var(--color-night)]"
            >
              +1
            </span>
          ) : null
        }
      />
      <div
        role="progressbar"
        aria-label="できたセット"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={progressText}
        className="mx-auto mt-1 flex w-fit max-w-[calc(100%-1rem)] flex-wrap justify-center gap-[3px] rounded-2xl bg-night/70 px-2 py-1.5 max-[239px]:gap-[2px] max-[239px]:px-1.5"
      >
        {Array.from({ length: coins }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            data-coin={i < gold ? 'gold' : 'empty'}
            className={cn(
              'block size-3 rounded-[3px] max-[239px]:size-2',
              i < gold ? 'bg-gold shadow-[inset_-2px_-2px_0_var(--color-gold-dark)]' : 'bg-white/25',
              cheering && i === gold - 1 && 'fl-coin-pop',
            )}
          />
        ))}
      </div>
    </div>
  );
}
