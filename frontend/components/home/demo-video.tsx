'use client';

import { Play, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

// 見本の仲間の動画（Issue #605）。public/demo-videos の mp4 を直接 <video> に渡す（本番の動画 API・署名付き URL は使わない）。
// X 型: ふだんは言葉の右に小窓（72×96）。押すとその場で全幅の大きな再生に広がり、右上の ×・もう一度押す・下へスワイプで小窓に戻る。
// 音なし・ループ。小窓のときは先頭の1コマだけ（自動再生しない）
const SWIPE_DOWN_PX = 60;

// children（スタンプの行）は、小窓のときは言葉の下（小窓の左の列）に入れて余白を作らない。広がったときは動画と言葉の下
export function DemoNote({ note, video, label, children }: { note: string; video?: string; label: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!video) {
    return (
      <>
        <p className="text-base font-bold">{note}</p>
        {children}
      </>
    );
  }
  if (!open) {
    return (
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-base font-bold">{note}</p>
          {children}
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`${label}を大きく再生する`}
          data-testid="demo-video-thumb"
          className="relative h-24 w-[72px] shrink-0 overflow-hidden rounded-xl bg-canvas outline-none focus-visible:ring-4 focus-visible:ring-teal/40"
        >
          <video src={`${video}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} className="size-full bg-black object-cover" />
          <span aria-hidden className="absolute top-1/2 left-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white">
            <Play className="ml-0.5 size-4 fill-white" />
          </span>
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <ExpandedVideo src={video} label={label} onClose={() => setOpen(false)} />
      <p className="text-base font-bold">{note}</p>
      {children}
    </div>
  );
}

function ExpandedVideo({ src, label, onClose }: { src: string; label: string; onClose: () => void }) {
  const startY = useRef<number | null>(null);
  return (
    <div data-testid="demo-video-open" className="relative mx-auto aspect-[3/4] w-full max-w-[420px] overflow-hidden rounded-fl bg-black">
      <button
        type="button"
        onClick={onClose}
        onTouchStart={(e) => {
          startY.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          const y = e.changedTouches[0]?.clientY;
          if (startY.current !== null && y !== undefined && y - startY.current > SWIPE_DOWN_PX) onClose();
          startY.current = null;
        }}
        aria-label={`${label}を小さくする`}
        className="absolute inset-0 size-full outline-none focus-visible:ring-4 focus-visible:ring-teal/40"
      >
        <video src={src} muted loop autoPlay playsInline aria-hidden="true" tabIndex={-1} className="size-full object-cover" />
        <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-1 text-note font-extrabold text-white">2秒動画</span>
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="小さくする"
        className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full bg-black/60 text-white outline-none focus-visible:ring-4 focus-visible:ring-white/60"
      >
        <X aria-hidden className="size-5" />
      </button>
    </div>
  );
}
