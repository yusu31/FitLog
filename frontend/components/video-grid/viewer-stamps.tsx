'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StampButton, StampChip } from '@/components/friends/stamp-button';
import { sendErrorText, unwrap } from '@/lib/api/api-error';
import {
  getListReactionsQueryKey,
  useAddReaction,
  useDeleteReaction,
  useListReactions,
  type FeedItemKind,
} from '@/lib/api/generated';
import { STAMP_KEYS, stampState, stampStateWithPending, stampWhoTitle, visibleStampKeys, type PendingStamp, type StampKey } from '@/lib/feed';
import { FEED_MESSAGES } from '@/lib/messages';
import { useAppSession } from '@/lib/use-app-session';
import { useOnline } from '@/lib/use-browser-state';
import { VIDEO_GRID_MESSAGES } from './messages';

// 全画面の縦スワイプの右側に縦に並べるスタンプ（⑭-6b）。いま見ている1本のときだけ置く（置かれたときにスタンプを取るので、通信が減る）。
// 仲間の動画: 付け外しできる。付けたとき（add）だけ粒が舞う（StampButton が出す。動きを減らす設定では粒なし）。電波が無いときは押せない。
// 自分の動画: 押せず、もらったスタンプだけ小さく見せる。付け外しの流れは記録の詳細（social-section.tsx）と同じ
export function ViewerStamps({ recordId, kind, mine }: { recordId: string; kind: FeedItemKind; mine: boolean }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const { data, isError } = useListReactions(recordId);
  const addReaction = useAddReaction();
  const deleteReaction = useDeleteReaction();
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingStamp | null>(null);
  const { data: session } = useAppSession();
  const myId = session?.user.id;
  const stamps = data?.status === 200 ? data.data.items : [];
  const failed = isError || (data !== undefined && data.status !== 200);
  const busy = addReaction.isPending || deleteReaction.isPending;

  async function toggle(key: StampKey) {
    const { mine: mineId } = stampState(stamps, key);
    setNotice(null);
    setPending({ key, add: mineId === null, base: stamps });
    try {
      if (mineId) unwrap(await deleteReaction.mutateAsync({ id: recordId, reactionId: mineId }));
      else unwrap(await addReaction.mutateAsync({ id: recordId, data: { id: crypto.randomUUID(), stampKey: key } }));
    } catch (e) {
      setPending(null);
      setNotice(sendErrorText(e, FEED_MESSAGES.stampFailed));
    } finally {
      void queryClient.invalidateQueries({ queryKey: getListReactionsQueryKey(recordId) });
    }
  }

  // 古い API（kind の無い項目）に新しい画面が当たったとき（画面を先に公開して Lambda が後のとき）は、スタンプだけ出さずビューアは生かす
  if (data === undefined || failed || !(kind in STAMP_KEYS)) return null;

  if (mine) {
    const received = STAMP_KEYS[kind].filter((key) => stampState(stamps, key).count > 0);
    if (received.length === 0) return null;
    return (
      <ul aria-label={VIDEO_GRID_MESSAGES.receivedLabel} className={WRAP}>
        {received.map((key) => (
          <li key={key}>
            <StampChip stampKey={key} count={stampState(stamps, key).count} who={stampWhoTitle(stamps, key, myId)} />
          </li>
        ))}
      </ul>
    );
  }

  const keys = visibleStampKeys(kind, (key) => stampStateWithPending(stamps, key, pending).count);
  return (
    <>
      <ul aria-label={VIDEO_GRID_MESSAGES.stampsLabel} className={WRAP}>
        {keys.map((key) => (
          <li key={key}>
            <StampButton
              stampKey={key}
              count={stampStateWithPending(stamps, key, pending).count}
              pressed={stampStateWithPending(stamps, key, pending).mine !== null}
              disabled={!online || busy}
              who={stampWhoTitle(stamps, key, myId)}
              onClick={() => void toggle(key)}
            />
          </li>
        ))}
      </ul>
      {notice && (
        <p role="alert" className="absolute inset-x-4 bottom-24 z-10 rounded-lg bg-coral-light px-3 py-2 text-sm font-bold text-fg">
          {notice}
        </p>
      )}
    </>
  );
}

// 右の端に縦に並べる（左下の名前・日付とは重ならない位置）
const WRAP = 'absolute bottom-[max(96px,calc(env(safe-area-inset-bottom)+76px))] right-2 z-10 flex flex-col items-end gap-2';
