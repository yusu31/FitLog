'use client';

import { Flag, UserPlus } from 'lucide-react';
import type { GroupEventResponse } from '@/lib/api/generated';

// タイムラインの上の出来事の1行（02-9 PR 7b）。仲間が加わった・ミッションを直した（直近14日・新しい順・最大5件。API が絞って返す）。
// 自分のことは「あなた」と書く。退会した人は「だれか」。events が無い（古い応答）ときは何も出さない
export function groupEventText(e: Pick<GroupEventResponse, 'kind' | 'actorId' | 'actorName'>, meId: string | undefined): string {
  const who = e.actorId && e.actorId === meId ? 'あなた' : e.actorName ? `${e.actorName}さん` : 'だれか';
  return e.kind === 'joined' ? `${who}が仲間に加わりました` : `${who}がミッションを変えました`;
}

type Line = { key: string; kind: GroupEventResponse['kind']; text: string; at: string };

// 出来事を新しい順にそろえ、続けて並ぶ「仲間に加わりました」は1行にまとめる（02-10 監査 #9。
// 同じ日に3人入ると「◯さんが仲間に加わりました」が3行並び、足跡より上を占めていた）。日付はまとめた中で一番新しいもの
export function groupEventLines(events: GroupEventResponse[], meId: string | undefined): Line[] {
  const sorted = [...events].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const lines: Line[] = [];
  for (const e of sorted) {
    const prev = lines[lines.length - 1];
    if (e.kind === 'joined' && prev?.kind === 'joined') {
      const who = groupEventText(e, meId).replace('が仲間に加わりました', '');
      prev.text = prev.text.replace('が仲間に加わりました', `・${who}が仲間に加わりました`);
      continue;
    }
    lines.push({ key: `${e.kind}-${e.at}-${e.actorId ?? 'x'}`, kind: e.kind, text: groupEventText(e, meId), at: e.at });
  }
  return lines;
}

const dayOf = (at: string) => {
  const d = new Date(at);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

export function GroupEvents({ events, meId }: { events: GroupEventResponse[] | undefined; meId: string | undefined }) {
  if (!events || events.length === 0) return null;
  return (
    <ul aria-label="グループの出来事" data-testid="group-events" className="space-y-1.5">
      {groupEventLines(events, meId).map((e) => {
        const Icon = e.kind === 'joined' ? UserPlus : Flag;
        return (
          <li key={e.key} className="flex flex-wrap items-center gap-2 rounded-fl bg-surface/70 px-3 py-1.5 text-sm font-bold text-fg-muted">
            <Icon aria-hidden className="size-4 shrink-0 text-brand max-[239px]:hidden" />
            <span className="min-w-0 flex-1 max-[239px]:basis-full">{e.text}</span>
            <time dateTime={e.at} className="shrink-0 text-note text-fg-subtle">
              {dayOf(e.at)}
            </time>
          </li>
        );
      })}
    </ul>
  );
}
