'use client';

import { cn } from 'cn';
import { ThickButton } from '@/components/fitlog/thick-button';
import { setDemo, useDemo } from '@/lib/demo-mode';
import { DEMO_MESSAGES } from '@/lib/messages';
import { useAppSession } from '@/lib/use-app-session';
import { PhoneViewSwitch } from './phone-view-switch';

// 右上の切替（02-10 C-02）。アプリ全体の外枠（app/layout.tsx）に1つだけ置き、ログイン・登録・詳細・記録中を含む全画面に出す。
// PC 幅（1024px 以上）だけ表示する（スマホでは「スマホ表示」は意味が無い。デモ仲間はホームの見出しの行に置く）。
// デモ仲間はログイン中だけ（ログイン前の画面は仲間の見本がいつも出ているので、切り替えても何も変わらない）
export function ViewControls() {
  const { data: session } = useAppSession();
  return (
    <div data-floating-controls className="fixed top-3 right-4 z-30 hidden items-center gap-2 min-[1024px]:flex">
      {session && <DemoSwitch />}
      <PhoneViewSwitch />
    </div>
  );
}

// 「デモ」の切替（⑥）。講師・転職先に見せるため、画面を見本のデータに切り替える。既定は無し・端末に覚える
export function DemoSwitch({ className }: { className?: string }) {
  const demo = useDemo();
  // 名前が押した後の動きを言うので、aria-pressed は付けない（名前と押された状態が二重になる）
  return (
    <ThickButton tone="white" size="sm" className={cn('shrink-0', className)} onClick={() => setDemo(!demo)}>
      {demo ? DEMO_MESSAGES.toggleHide : DEMO_MESSAGES.toggleShow}
    </ThickButton>
  );
}
