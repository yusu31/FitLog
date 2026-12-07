'use client';

import { Lock, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ThickButton } from '@/components/fitlog/thick-button';
import { usePlayableVideoUrl } from '@/lib/video/use-video-url';
import { VIDEO_GRID_MESSAGES } from './messages';
import type { VideoGridItem } from './video-grid';
import { ViewerStamps } from './viewer-stamps';
import type { FeedItemKind } from '@/lib/api/generated';

// 全画面の縦スワイプ（⑭-6）。メディアタブの動画を押すと開き、押した動画から、タブと同じ並びで上下に見続けられる。
// 1本ごとに CSS の scroll-snap で止まり、画面に入った1本だけ自動再生（音なし・くり返し）。前後1本は URL を先に取っておく。
// 見られる条件は API が守る（unlocked でない仲間の動画は locked＝URL を取りに行かず案内だけ）。スタンプは右側（ViewerStamps。⑭-6b）
export type ViewerItem = VideoGridItem & { href?: string; recordId: string; kind: FeedItemKind };

export function VideoViewer({ items, startId, locked, onClose }: { items: ViewerItem[]; startId: string; locked: boolean; onClose: () => void }) {
  const start = Math.max(0, items.findIndex((i) => i.id === startId));
  const [active, setActive] = useState(start);
  const feedRef = useRef<HTMLDivElement>(null);

  // 押した動画の位置まで、アニメーションなしで送る
  useLayoutEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = start * el.clientHeight;
  }, [start]);

  // 画面に6割以上入った1本を「いま見ている動画」にする
  useEffect(() => {
    const el = feedRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
      },
      { root: el, threshold: 0.6 },
    );
    el.querySelectorAll('[data-index]').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [items.length]);

  // 後ろの画面がスクロールしないよう止め、Esc で閉じる
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={VIDEO_GRID_MESSAGES.viewerLabel} className="fixed inset-0 z-50 bg-black">
      <div className="relative mx-auto h-full max-w-[430px]">
        <ThickButton
          variant="icon"
          aria-label={VIDEO_GRID_MESSAGES.close}
          onClick={onClose}
          autoFocus
          className="absolute left-2 top-[max(8px,env(safe-area-inset-top))] z-10 bg-black/40 text-white hover:bg-black/60"
        >
          <X aria-hidden className="size-6" />
        </ThickButton>
        <div ref={feedRef} data-testid="viewer-feed" className="h-full snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map((item, i) => (
            <section key={item.id} data-index={i} aria-label={item.label} className="relative h-full snap-start snap-always overflow-hidden text-white">
              {Math.abs(i - active) <= 1 && <Clip item={item} playing={i === active} locked={locked && !item.mine} />}
              {i === active && !(locked && !item.mine) && <ViewerStamps recordId={item.recordId} kind={item.kind} mine={Boolean(item.mine)} />}
              <div className="absolute inset-x-0 bottom-0 space-y-1 bg-gradient-to-t from-black/70 to-transparent px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-10">
                <p className="text-base font-extrabold">{item.label}</p>
                {item.at && <p className="text-sm font-normal">{item.at}</p>}
                {item.href && (
                  <Link href={item.href} className="inline-block min-h-11 pt-1 text-sm font-bold underline underline-offset-4">
                    {VIDEO_GRID_MESSAGES.openRecord}
                  </Link>
                )}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Clip({ item, playing, locked }: { item: ViewerItem; playing: boolean; locked: boolean }) {
  if (locked) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-sm font-bold">
        <Lock aria-hidden className="size-8" />
        <span>{VIDEO_GRID_MESSAGES.locked}</span>
      </div>
    );
  }
  return <PlayingClip id={item.id} playing={playing} />;
}

function PlayingClip({ id, playing }: { id: string; playing: boolean }) {
  const { data, isPending, failed, onError } = usePlayableVideoUrl(id);
  const ref = useRef<HTMLVideoElement>(null);
  const src = data?.status === 200 ? data.data.url : undefined;
  const playable = Boolean(src) && !failed;
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) void v.play?.()?.catch(() => {});
    else v.pause?.();
  }, [playing, src]);
  return (
    <>
      {isPending && <div aria-busy="true" className="absolute inset-0 animate-pulse bg-white/10" />}
      {playable && <video ref={ref} src={src} muted loop playsInline preload="auto" onError={onError} className="absolute inset-0 size-full object-contain" />}
      {!isPending && !playable && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm font-bold">{VIDEO_GRID_MESSAGES.unavailable}</p>}
    </>
  );
}
