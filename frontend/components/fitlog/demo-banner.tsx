'use client';

import { ThickButton } from '@/components/fitlog/thick-button';
import { setDemo, useDemo } from '@/lib/demo-mode';
import { DEMO_MESSAGES } from '@/lib/messages';

// デモ表示中の帯（⑥）。見本を自分の記録と思い込まないよう、全画面の一番上に出す。色だけにせず言葉で言う。
// 押したものは保存されない（本物の口座には書かない）。「やめる」で本物の表示に戻る
export function DemoBanner() {
  const demo = useDemo();
  if (!demo) return null;
  return (
    <div role="status" data-testid="demo-banner" className="flex min-h-10 items-center justify-between gap-2 bg-gold-light px-3 py-1.5 text-note font-extrabold text-fg">
      <span className="min-w-0">{DEMO_MESSAGES.bannerText}</span>
      <ThickButton tone="white" size="sm" className="shrink-0" onClick={() => setDemo(false)}>
        {DEMO_MESSAGES.bannerExit}
      </ThickButton>
    </div>
  );
}
