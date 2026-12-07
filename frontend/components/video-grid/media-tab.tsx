'use client';

import { useState } from 'react';
import { EmptyState } from '@/components/fitlog/empty-state';
import { LoadFailure } from '@/components/fitlog/load-failure';
import { useGetVideosThisWeek, type VideoWeekResponse } from '@/lib/api/generated';
import { formatJstMonthDayTime } from '@/lib/format';
import { VIDEO_GRID_MESSAGES } from './messages';
import { ShootButton } from './shoot-button';
import { VideoGrid } from './video-grid';
import { VideoViewer, type ViewerItem } from './video-viewer';

// ホームの足跡の「メディア」タブ（⑭-5。台帳 A14-2 の「直近7日の2秒動画」の帯を、タブの中のグリッドに移した。3列から2列へは Issue #679）。
// GET /videos/week をそのまま VideoGrid の grid に渡す。新しい順で、動画の隅に日本時間の日付・時刻を小さく出す（日付の区切りは入れない）。
// 見られる条件（その週に自分が1本撮った人だけ仲間の動画が見える）は API の unlocked と GET /videos/{id}/url が守る。ここでは決めない。動画を押すと全画面の縦スワイプ（VideoViewer。⑭-6）が開く
export function MediaTab() {
  const { data, isPending, isError, refetch } = useGetVideosThisWeek();

  if (isPending) return <div aria-busy="true" aria-label={VIDEO_GRID_MESSAGES.loading} className="h-40 animate-pulse rounded-fl bg-canvas" />;
  if (isError || data?.status !== 200) return <LoadFailure message={VIDEO_GRID_MESSAGES.loadFailed} onRetry={() => void refetch()} />;
  const week = data.data;
  if (week.items.length === 0) {
    return <EmptyState title={VIDEO_GRID_MESSAGES.mediaEmpty} hint={VIDEO_GRID_MESSAGES.mediaEmptyHint} pose="relax" action={<ShootButton />} />;
  }
  return <WeekBody week={week} />;
}

function WeekBody({ week }: { week: VideoWeekResponse }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const sorted = [...week.items].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const hrefOf = (v: (typeof sorted)[number]): string => {
    const rid = encodeURIComponent(v.recordId);
    return v.mine ? `/record-detail?id=${rid}&from=me&back=home` : `/record-detail?id=${rid}&by=${encodeURIComponent(v.author.id)}&back=home`;
  };
  const items: ViewerItem[] = sorted.map((v) => ({ id: v.id, label: v.mine ? '自分' : v.author.name, mine: v.mine, recordId: v.recordId, kind: v.kind, at: formatJstMonthDayTime(v.recordedAt), href: hrefOf(v) }));
  const hasOthers = week.items.some((v) => !v.mine);
  return (
    <div className="space-y-3">
      <VideoGrid
        items={items}
        layout="grid"
        columns={2}
        ariaLabel={VIDEO_GRID_MESSAGES.mediaLabel}
        locked={!week.unlocked}
        onSelect={setOpenId}
      />
      {openId && <VideoViewer items={items} startId={openId} locked={!week.unlocked} onClose={() => setOpenId(null)} />}
      {!week.unlocked && hasOthers ? (
        <div className="space-y-2">
          <p className="text-sm font-bold text-fg-muted">{VIDEO_GRID_MESSAGES.lockedNote}</p>
          <ShootButton />
        </div>
      ) : null}
    </div>
  );
}
