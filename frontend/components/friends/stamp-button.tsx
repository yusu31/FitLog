'use client';

import { useState, type CSSProperties } from 'react';
import { cn } from 'cn';
import { STAMP_LABELS, type StampKey } from '@/lib/feed';

// スタンプの絵。SNS で見慣れた絵文字にする（Strava の称賛・Facebook の Like に当たる 👍、Instagram の「いいね」に当たる ❤️）。
// キーは DB のまま。絵文字は端末ごとに見た目が少し違うが、意味は同じ
export const STAMP_EMOJI: Record<StampKey, string> = {
  nice: '👍',
  fire: '🔥',
  clap: '👏',
  smile: '❤️',
  strong: '💪',
  congrats: '🎉',
  respect: '🙌',
  together: '🤝',
  rest_slow: '😌',
  rest_again: '👋',
  rest_night: '🌙',
  rest_tea: '🍵',
};

// 押した（付けた）ときの粒の向き。上へ扇形に6つ（取り消しでは出さない）
const SPARKS = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((i) => {
  const angle = -Math.PI / 2 + i * 0.45;
  return { dx: Math.round(Math.cos(angle) * 34), dy: Math.round(Math.sin(angle) * 34) };
});

// 足跡カードと記録の詳細で共通。押した状態は枠・背景・aria-pressed の3つで伝える（色だけに頼らない）。
// 読み上げは「ナイス 2」。絵文字は飾りなので外す
export function StampButton({
  stampKey,
  count,
  pressed,
  disabled,
  onClick,
  compact = false,
  fill = false,
}: {
  stampKey: StampKey;
  count: number;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
  // 足跡カード用。少し小さくする。絵の下の短いことばは、どちらでも見せる（絵だけでは意味が分からない。A04-1）
  compact?: boolean;
  // 足跡カード用。置かれた枠の幅いっぱいに広げる（横に均等に並べる）
  fill?: boolean;
}) {
  const label = STAMP_LABELS[stampKey];
  // 付けたときだけ弾んで粒が飛ぶ（見本 ③A）。回数を key にして、続けて押してもやり直す。動きは「動きを減らす」設定で止まる（globals.css）
  const [burst, setBurst] = useState(0);
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={count > 0 ? `${label} ${count}` : label}
      disabled={disabled}
      onClick={() => {
        if (!pressed) setBurst((n) => n + 1);
        onClick();
      }}
      className={cn(
        'relative flex items-center justify-center rounded-2xl border-2 outline-none focus-visible:ring-4 focus-visible:ring-teal/40 disabled:opacity-60',
        fill && 'w-full',
        compact ? 'min-h-14 min-w-14 flex-col gap-0.5 px-1 py-1' : 'min-h-14 min-w-16 flex-col gap-0.5 px-2.5 py-1.5',
        pressed ? 'border-teal-dark bg-teal-light text-brand' : 'border-line bg-surface text-fg-muted',
      )}
    >
      <span className="flex items-center gap-1">
        <span
          key={`e${burst}`}
          aria-hidden
          data-testid="stamp-emoji"
          className={cn('leading-none', compact ? 'text-[22px]' : 'text-[26px]', burst > 0 && 'fl-stamp-pop')}
        >
          {STAMP_EMOJI[stampKey]}
        </span>
        {count > 0 && <span className="fl-num text-base">{count}</span>}
      </span>
      <span className="text-note leading-none font-extrabold whitespace-nowrap">{label}</span>
      {burst > 0 &&
        SPARKS.map((s, i) => (
          <span
            key={`${burst}-${i}`}
            aria-hidden
            data-testid="stamp-spark"
            className="fl-stamp-spark pointer-events-none absolute top-1/2 left-1/2 text-[13px] leading-none"
            style={{ '--dx': `${s.dx}px`, '--dy': `${s.dy}px` } as CSSProperties}
          >
            {STAMP_EMOJI[stampKey]}
          </span>
        ))}
    </button>
  );
}

// 自分の記録にもらったスタンプ。押せない（自分の記録には自分でスタンプを付けない）ので、ボタンにせず絵と数だけ見せる。
// 読み上げは「ナイス 2」
export function StampChip({ stampKey, count }: { stampKey: StampKey; count: number }) {
  const label = STAMP_LABELS[stampKey];
  return (
    <span
      role="img"
      aria-label={`${label} ${count}`}
      className="flex min-h-14 min-w-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-line bg-surface px-2.5 py-1.5 text-fg-muted"
    >
      <span aria-hidden className="flex items-center gap-1">
        <span className="text-[26px] leading-none">{STAMP_EMOJI[stampKey]}</span>
        <span className="fl-num text-base">{count}</span>
      </span>
      <span aria-hidden className="text-note leading-none font-extrabold">
        {label}
      </span>
    </span>
  );
}
