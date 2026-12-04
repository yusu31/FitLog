'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { LoadFailure } from '@/components/fitlog/load-failure';
import { buttonClass } from '@/components/fitlog/thick-button';
import { useEffect, useRef } from 'react';
import { Avatar } from '@/components/fitlog/avatar';
import { MyChara } from '@/components/fitlog/my-chara';
import { getListNotificationsQueryKey, markNotificationsSeen, useListNotifications } from '@/lib/api/generated';
import { describeNotification, formatNotificationTime, notificationHref } from '@/lib/notifications';
import { usePreferences } from '@/lib/use-preferences';
import { EmptyState } from '@/components/fitlog/empty-state';

// S-37 通知（D7-3）。スタンプ／コメントをもらった・仲間が記録した・仲間が加わった を新しい順に。
// 開いて一覧が読めたら「見た」を送る。ベルの数字は0にするが、この画面では「どれが新しかったか」の点を残す
export function NotificationsView() {
  const { data, isPending, isError, refetch } = useListNotifications();
  const ready = data?.status === 200;
  useMarkSeen(ready);
  const { notify } = usePreferences();
  // 設定でオフにした種類は出さない
  const items = data?.status === 200 ? data.data.items.filter((n) => notify[n.kind]) : [];

  return (
    <div className="relative">
      {/* 02-10 E-067・C-01・C-21: 詳細画面なので「＜」で来た画面へ。入口は設定の先頭の行なので、設定へ戻す */}
      <header className="flex items-center gap-1 px-2 pt-3">
        <Link href="/settings" aria-label="設定へ戻る" className={buttonClass({ variant: 'icon' }, '[&_svg]:size-7')}>
          <ChevronLeft aria-hidden className="size-7" />
        </Link>
        <h1 className="text-page-title font-extrabold">おしらせ</h1>
      </header>
      <div className="space-y-2 px-4 pt-3">
        {isPending ? (
          <div aria-busy="true" aria-label="読み込み中" className="h-40 animate-pulse rounded-fl bg-canvas" />
        ) : isError || !data || data.status !== 200 ? (
          <LoadFailure message="通知を読み込めませんでした。電波の良い所でもう一度ためしてください" onRetry={() => void refetch()} />
        ) : items.length === 0 ? (
          <EmptyState as="section" title="まだ おしらせは ありません" hint="仲間がスタンプやコメントをくれると、ここに届きます" character={<MyChara pose="idle" size={96} />} />
        ) : (
          <>
          {/* 未読が届いているときだけ、反応ポーズのキャラを小さく出す（02-9 ⑩ B。常駐させない・飾り） */}
          {items.some((n) => n.unread) && (
            <div data-testid="notice-chara" className="flex justify-end">
              <MyChara pose="react" size={56} tappable />
            </div>
          )}
          <ul aria-label="通知の一覧" className="space-y-2">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  href={notificationHref(n)}
                  className="fl-slab flex min-h-14 items-center gap-3 py-2 pr-3 pl-2.5 outline-none focus-visible:ring-4 focus-visible:ring-teal/40"
                >
                  <Avatar avatar={n.actor.avatar} seedId={n.actor.id} size={44} />
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="block text-[15px] font-extrabold [word-break:auto-phrase]">{describeNotification(n)}</span>
                    <span className="block text-note font-bold text-fg-subtle">{formatNotificationTime(String(n.at))}</span>
                  </span>
                  {n.unread && (
                    <span data-testid="unread-dot" className="size-2.5 shrink-0 rounded-full bg-coral-strong">
                      <span className="sr-only">未読</span>
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          </>
        )}
      </div>
    </div>
  );
}

// 一覧が読めたら1回だけ「見た」を送り、ベルの数字を0にする（一覧の中身は取り直さない＝未読の点は残る）
function useMarkSeen(ready: boolean) {
  const queryClient = useQueryClient();
  const sent = useRef(false);
  useEffect(() => {
    if (!ready || sent.current) return;
    sent.current = true;
    markNotificationsSeen()
      .then(() =>
        queryClient.setQueryData(getListNotificationsQueryKey(), (old: { status: number; data: { unreadCount: number; items: unknown[] }; headers: Headers } | undefined) =>
          old ? { ...old, data: { ...old.data, unreadCount: 0 } } : old,
        ),
      )
      .catch(() => undefined);
  }, [ready, queryClient]);
}
