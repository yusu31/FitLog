'use client';

import type { ReactNode } from 'react';
import { cn } from 'cn';
import { MyChara } from '@/components/fitlog/my-chara';

// 記録中の運動場（①B）。上に「ジムの景色」と自分のキャラを置き、できたセットを金のコインで数える。
// ・キャラはトレーニング中の動き。「できた」の直後（cheering）だけガッツポーズになり、「+1」が浮かんで、最新のコインが弾む
// ・コインは前回のセット数（なければいまの数）ぶん。多すぎると数えにくいので最大 12 個にし、超えたら割合で金にする
// ・進み具合の読み上げは role=progressbar（コインは飾り）。動きは globals.css の fl-coin-pop・fl-plus1（動きを減らす設定では止まる）
// 地面の絵は 160×90 のドット絵を3倍（整数倍）で敷く
const MAX_COINS = 12;

export function coinCounts(done: number, total: number): { coins: number; gold: number } {
  const coins = Math.min(Math.max(total, 1), MAX_COINS);
  const gold = total <= MAX_COINS ? Math.min(done, coins) : Math.min(coins, Math.round((done / total) * coins));
  return { coins, gold };
}

export function RecordStage({
  closer,
  done,
  total,
  pct,
  progressText,
  cheering,
  cheerCount,
}: {
  closer: ReactNode;
  done: number;
  total: number;
  pct: number;
  progressText: string;
  cheering: boolean;
  cheerCount: number;
}) {
  const { coins, gold } = coinCounts(done, total);
  return (
    <header
      data-testid="record-stage"
      className="relative h-[168px] shrink-0 overflow-hidden bg-teal-light [background-image:url(/ground/gym.png)] [background-position:center_bottom] [background-repeat:no-repeat] [background-size:480px_270px] [image-rendering:pixelated] short:h-[112px]"
    >
      <div className="absolute top-2 left-2 z-10 rounded-full bg-surface/85">{closer}</div>
      <div
        role="progressbar"
        aria-label="できたセット"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={progressText}
        className="absolute top-3 right-3 z-10 flex max-w-[calc(100%-4.5rem)] flex-wrap justify-end gap-[3px] rounded-2xl bg-night/70 px-2 py-1.5 max-[239px]:gap-[2px] max-[239px]:px-1.5"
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
      <div className="absolute bottom-[-6px] left-1/2 origin-bottom -translate-x-1/2 short:bottom-0 short:scale-75">
        <MyChara pose={cheering ? 'cheer' : 'train'} size={128} />
      </div>
      {cheering && cheerCount > 0 && (
        <span
          key={cheerCount}
          aria-hidden="true"
          data-testid="record-plus1"
          className="fl-plus1 pointer-events-none absolute top-14 left-[calc(50%+44px)] text-[28px] short:top-10 leading-none font-extrabold italic text-gold [-webkit-text-stroke:1.5px_var(--color-night)]"
        >
          +1
        </span>
      )}
    </header>
  );
}
