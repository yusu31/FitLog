'use client';

import { Settings } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { badgeText } from '@/lib/notifications';
import { useUnreadCount } from '@/lib/use-unread-count';

// 右上の歯車（02-10 C-21）。ホーム・記録・仲間・自分の4つのタブ画面の右上に出し、押すと設定（/settings）。
// 通知（おしらせ）の入口は設定の先頭の行に移したので、未読があればこの歯車に数字を重ねて、どのタブでも気づけるようにする。
// マークだけで分かるものは枠なし（D0 の決定 15）。数字のバッジは枠の外に重ねる。
// onDark: 濃い色の帯（記録タブの週の帯）の上に置くときは、歯車を白にする
export function SettingsLink({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  const count = useUnreadCount();
  return (
    <Link
      href="/settings"
      aria-label={count > 0 ? `設定（未読のおしらせ${count}件）` : '設定'}
      className={cn(
        'relative flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-teal/40',
        onDark ? 'text-white' : 'text-fg-muted',
        className,
      )}
    >
      <Settings aria-hidden className="size-6" />
      {count > 0 && (
        <span
          data-testid="notification-badge"
          aria-hidden
          className="absolute top-0.5 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral-strong px-1 text-note leading-none font-extrabold text-white ring-2 ring-canvas"
        >
          {badgeText(count)}
        </span>
      )}
    </Link>
  );
}
