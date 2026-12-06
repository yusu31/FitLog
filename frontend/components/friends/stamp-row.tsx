'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { cn } from 'cn';
import {
  STAMP_KEYS,
  STAMP_LABELS,
  stampState,
  stampStateWithPending,
  stampWhoLines,
  stampWhoTitle,
  visibleStampKeys,
  type PendingStamp,
  type StampKey,
} from '@/lib/feed';
import type { FeedItemKind, FeedStamp } from '@/lib/api/generated';
import { StampButton, StampChip, STAMP_EMOJI } from './stamp-button';

// 長押しで出した名前を消すまでの時間（ミリ秒）
const TIP_MS = 3000;

// スタンプの行（足跡カードと記録の詳細で共通。⑭-3 の並べ方 C）。
// 自分の記録: もらった分だけ小さい丸で見せる（押せない）。
// 仲間の記録: よく使う4つ（休みは2つ）は常に並べ、誰かが付けたものは足される。ほかは「☺＋」で開く枠から選ぶ。
// だれが押したかは、マウスを乗せる（title）・スマホは長押し（すぐ下に3秒出る）で見せる。見えない行にも同じ文を置き、読み上げでも分かるようにする
export function StampRow({
  kind,
  stamps,
  pending,
  isOwn,
  disabled,
  myId,
  label,
  onToggle,
}: {
  kind: FeedItemKind;
  stamps: readonly FeedStamp[];
  pending: PendingStamp | null;
  isOwn: boolean;
  disabled: boolean;
  myId: string | undefined;
  label: string;
  onToggle: (key: StampKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState<string | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const paletteId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  useEffect(() => () => clearTimeout(tipTimer.current), []);

  const countOf = (key: StampKey) => (isOwn ? stampState(stamps, key).count : stampStateWithPending(stamps, key, pending).count);
  const showTip = (key: StampKey) => {
    const text = stampWhoTitle(stamps, key, myId);
    if (!text) return;
    setTip(text);
    clearTimeout(tipTimer.current);
    tipTimer.current = setTimeout(() => setTip(null), TIP_MS);
  };
  const who = stampWhoLines(stamps, myId);

  if (isOwn) {
    const received = STAMP_KEYS[kind].filter((key) => countOf(key) > 0);
    return (
      <>
        {received.length > 0 && (
          <ul aria-label={label} className="flex flex-wrap items-center gap-1.5">
            {received.map((key) => (
              <li key={key}>
                <StampChip stampKey={key} count={countOf(key)} who={stampWhoTitle(stamps, key, myId)} />
              </li>
            ))}
          </ul>
        )}
        {who.length > 0 && (
          <p data-testid="stamp-who" className="sr-only">
            {who.join(' ／ ')}
          </p>
        )}
      </>
    );
  }

  const keys = visibleStampKeys(kind, countOf);
  return (
    <>
      <ul aria-label={label} className="flex flex-wrap items-center gap-1.5">
        {keys.map((key) => {
          const { mine } = stampStateWithPending(stamps, key, pending);
          return (
            <li key={key}>
              <StampButton
                stampKey={key}
                count={countOf(key)}
                pressed={mine !== null}
                disabled={disabled}
                who={stampWhoTitle(stamps, key, myId)}
                onLongPress={() => showTip(key)}
                onClick={() => onToggle(key)}
              />
            </li>
          );
        })}
        <li>
          <button
            ref={addRef}
            type="button"
            aria-label="スタンプを選ぶ"
            aria-expanded={open}
            aria-controls={open ? paletteId : undefined}
            disabled={disabled}
            onClick={() => setOpen((v) => !v)}
            className="fl-tap relative inline-flex h-8 min-w-11 items-center justify-center rounded-full border-[1.5px] border-dashed border-fg-muted bg-surface px-2 text-[15px] font-extrabold text-fg-muted outline-none before:absolute before:-inset-x-0.5 before:-inset-y-1.5 before:content-[''] focus-visible:ring-4 focus-visible:ring-teal/40 disabled:opacity-60"
          >
            <span aria-hidden>☺＋</span>
          </button>
        </li>
      </ul>
      {open && (
        <ul
          id={paletteId}
          aria-label="スタンプを選ぶ"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              addRef.current?.focus();
            }
          }}
          className="grid w-fit grid-cols-4 gap-1 rounded-2xl border border-line bg-surface p-2 shadow-sm"
        >
          {STAMP_KEYS[kind].map((key) => {
            const { mine } = stampStateWithPending(stamps, key, pending);
            return (
              <li key={key}>
                <button
                  type="button"
                  aria-label={STAMP_LABELS[key]}
                  aria-pressed={mine !== null}
                  title={STAMP_LABELS[key]}
                  disabled={disabled}
                  onClick={() => {
                    onToggle(key);
                    setOpen(false);
                  }}
                  className={cn(
                    'fl-tap flex size-11 items-center justify-center rounded-xl text-[22px] leading-none outline-none focus-visible:ring-4 focus-visible:ring-teal/40 disabled:opacity-60',
                    mine !== null ? 'bg-teal-light' : 'bg-canvas',
                  )}
                >
                  <span aria-hidden>{STAMP_EMOJI[key]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {tip && (
        <p role="status" className="text-note font-bold text-fg-muted">
          {tip}
        </p>
      )}
      {who.length > 0 && (
        <p data-testid="stamp-who" className="sr-only">
          {who.join(' ／ ')}
        </p>
      )}
    </>
  );
}
