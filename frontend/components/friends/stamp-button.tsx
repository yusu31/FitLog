'use client';

import { useRef, useState, type CSSProperties } from 'react';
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

// 長押しとみなす長さ（ミリ秒）。スマホで「だれが押したか」を見せる
const LONG_PRESS_MS = 500;

// 小さい丸のスタンプ（⑭-3）。絵と数だけ見せ、名前は読み上げ（aria-label「ナイス 2」）とマウスの吹き出し（title）に置く。
// 見た目の高さは 32px、押せる範囲は ::before で上下に広げて 44px。押した状態は枠・背景・aria-pressed の3つで伝える（色だけに頼らない）。
// who は押した人の名前（「ナイス あなた・たなか」）。マウスを乗せると title で出て、スマホは長押しで onLongPress が呼ばれる
export function StampButton({
  stampKey,
  count,
  pressed,
  disabled,
  onClick,
  who = '',
  onLongPress,
}: {
  stampKey: StampKey;
  count: number;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
  who?: string;
  onLongPress?: () => void;
}) {
  const label = STAMP_LABELS[stampKey];
  // 付けたときだけ弾んで粒が飛ぶ（見本 ③A）。回数を key にして、続けて押してもやり直す。動きは「動きを減らす」設定で止まる（globals.css）
  const [burst, setBurst] = useState(0);
  // 数が変わったら数字が縦に転がる（増えたら下から、減ったら上から）。変わった描画のうちに前の数と比べて向きを決める
  const [prevCount, setPrevCount] = useState(count);
  const [roll, setRoll] = useState<'up' | 'down' | null>(null);
  if (count !== prevCount) {
    setPrevCount(count);
    setRoll(count > prevCount ? 'up' : 'down');
  }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const longPressed = useRef(false);
  const clearTimer = () => clearTimeout(timer.current);
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={count > 0 ? `${label} ${count}` : label}
      title={who || label}
      disabled={disabled}
      onPointerDown={(e) => {
        longPressed.current = false;
        if (e.pointerType === 'mouse' || !onLongPress || !who) return;
        clearTimer();
        timer.current = setTimeout(() => {
          longPressed.current = true;
          onLongPress();
        }, LONG_PRESS_MS);
      }}
      onPointerUp={clearTimer}
      onPointerLeave={clearTimer}
      onPointerCancel={clearTimer}
      onContextMenu={(e) => {
        if (onLongPress && who) e.preventDefault();
      }}
      onClick={() => {
        // 長押しで名前を見せたあとの指を離したときの click は、押したことにしない
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        if (!pressed) setBurst((n) => n + 1);
        onClick();
      }}
      className={cn(
        'fl-tap relative inline-flex h-8 min-w-10 items-center justify-center gap-1 rounded-full border-[1.5px] px-2 font-extrabold outline-none select-none focus-visible:ring-4 focus-visible:ring-teal/40 disabled:opacity-60',
        // 押せる範囲を上下に 6px ずつ広げる（見た目 32px → 44px）
        'before:absolute before:-inset-x-0.5 before:-inset-y-1.5 before:content-[""]',
        pressed ? 'border-teal-dark bg-teal-light text-brand' : 'border-line bg-surface text-fg-muted',
      )}
    >
      <span
        key={`e${burst}`}
        aria-hidden
        data-testid="stamp-emoji"
        className={cn('text-[18px] leading-none', burst > 0 && 'fl-stamp-pop')}
      >
        {STAMP_EMOJI[stampKey]}
      </span>
      {count > 0 && (
        <span
          key={`n${count}`}
          aria-hidden
          data-testid="stamp-count"
          className={cn('fl-num text-sm', roll === 'up' && 'fl-num-roll-up', roll === 'down' && 'fl-num-roll-down')}
        >
          {count}
        </span>
      )}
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
// 小さい丸（StampButton と同じ大きさ）。読み上げは「ナイス 2」
export function StampChip({ stampKey, count, who = '' }: { stampKey: StampKey; count: number; who?: string }) {
  const label = STAMP_LABELS[stampKey];
  return (
    <span
      role="img"
      aria-label={`${label} ${count}`}
      title={who || label}
      className="inline-flex h-8 min-w-10 items-center justify-center gap-1 rounded-full border-[1.5px] border-line bg-surface px-2 font-extrabold text-fg-muted"
    >
      <span aria-hidden className="text-[18px] leading-none">
        {STAMP_EMOJI[stampKey]}
      </span>
      <span aria-hidden className="fl-num text-sm">
        {count}
      </span>
    </span>
  );
}
