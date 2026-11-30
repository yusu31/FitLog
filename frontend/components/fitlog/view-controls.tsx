'use client';

import { cn } from 'cn';
import { ThickButton } from '@/components/fitlog/thick-button';
import { setDemoFriends, useDemoFriends } from '@/lib/demo-mode';
import { DEMO_FRIENDS_MESSAGES } from '@/lib/messages';
import { useAppSession } from '@/lib/use-app-session';
import { PhoneViewSwitch } from './phone-view-switch';

// 右上の切替（02-10 C-02）。アプリ全体の外枠（app/layout.tsx）に1つだけ置き、ログイン・登録・詳細・記録中を含む全画面に出す。
// PC 幅（1024px 以上）だけ表示する（スマホでは「スマホ表示」は意味が無い。デモ仲間はホームの見出しの行に置く）。
// デモ仲間はログイン中だけ（ログイン前の画面は仲間の見本がいつも出ているので、切り替えても何も変わらない）
export function ViewControls() {
  const { data: session } = useAppSession();
  return (
    <div className="fixed top-3 right-4 z-30 hidden items-center gap-2 min-[1024px]:flex">
      {session && <DemoFriendsSwitch />}
      <PhoneViewSwitch />
    </div>
  );
}

// 「デモ仲間 有り／無し」（02-9 ⑭）。講師・転職先に見せるため、見本の仲間4人をホームのタイムラインに入れる。既定は無し・端末に覚える
export function DemoFriendsSwitch({ className }: { className?: string }) {
  const demo = useDemoFriends();
  const state = demo ? DEMO_FRIENDS_MESSAGES.toggleOn : DEMO_FRIENDS_MESSAGES.toggleOff;
  return (
    <ThickButton
      tone="white"
      size="sm"
      aria-pressed={demo}
      aria-label={`${DEMO_FRIENDS_MESSAGES.toggleLabel} ${state}`}
      className={cn('shrink-0', className)}
      onClick={() => setDemoFriends(!demo)}
    >
      {DEMO_FRIENDS_MESSAGES.toggleLabel} {state}
    </ThickButton>
  );
}
