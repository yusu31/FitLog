'use client';

import { useListNotifications } from '@/lib/api/generated';
import { usePreferences } from '@/lib/use-preferences';

// 未読のおしらせの数（02-10 C-21）。歯車の数字と、設定の先頭の「おしらせ」の行が同じ数を使う。
// 1分ごとと、画面に戻ったときに取り直す。失敗しても 0 を返すだけで、画面は使える。
// 設定でオフにした種類は数えない（一覧と同じ）
export const NOTIFICATIONS_REFRESH_MS = 60_000;

export function useUnreadCount(): number {
  const { data } = useListNotifications({ query: { staleTime: NOTIFICATIONS_REFRESH_MS, refetchInterval: NOTIFICATIONS_REFRESH_MS, retry: false } });
  const { notify } = usePreferences();
  return data?.status === 200 ? data.data.items.filter((n) => n.unread && notify[n.kind]).length : 0;
}
