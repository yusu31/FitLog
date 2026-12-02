'use client';

import { buttonClass } from '@/components/fitlog/thick-button';
import { Users } from 'lucide-react';
import Link from 'next/link';
import { withBack } from '@/lib/back-target';
import { Avatar, AVATAR_BG } from '@/components/fitlog/avatar';
import { useAppSession } from '@/lib/use-app-session';
import type { GroupDetailResponse } from '@/lib/api/generated';
import { TODAY_LABEL } from './friends-text';

export const GROUP_MEMBER_MAX = 5;

// 丸の色の表は fitlog/avatar.tsx に移した（顔の丸 Avatar と同じ表を使う）。既存の import を壊さないため、ここからも出す
export { AVATAR_BG };

// 仲間タブ（S-20）とグループの設定（S-32）の上の1行の帯（D7-4）。グループ名・人数・招待への入口だけ。大きな赤いカードは、人数しか載せないのに場所をとっていた。
// 招待への入口は、招待の場所（S-32）の中では要らないので withInvite=false で隠す
export function GroupBand({ group, withInvite = true }: { group: GroupDetailResponse; withInvite?: boolean }) {
  const full = group.members.length >= GROUP_MEMBER_MAX;
  return (
    <section aria-label="グループ" className="fl-slab flex min-h-14 items-center gap-2.5 py-1.5 pr-1.5 pl-4">
      <Users aria-hidden className="size-5 shrink-0 text-brand" />
      <h2 className="min-w-0 flex-1 truncate text-base font-extrabold">{group.name}</h2>
      <p className="shrink-0 text-sm font-bold text-fg-muted">
        <span aria-label="いまの人数" className="fl-num text-xl text-fg">
          {group.members.length}
        </span>
        人<span className="hidden min-[260px]:inline">／{GROUP_MEMBER_MAX}人まで</span>
      </p>
      {withInvite && !full && (
        <Link
          href={withBack('/settings/group', 'friends')}
          className={buttonClass({ variant: 'link' }, 'shrink-0')}
        >
          招待
        </Link>
      )}
    </section>
  );
}

// メンバーの一覧（参加した順）。自分には「あなた」を付ける
// back: プロフィールから「＜」で戻る先。仲間タブ（既定）か、グループの設定（02-10 R-NAV-2）
export function MemberList({ group, back = 'friends' }: { group: GroupDetailResponse; back?: 'friends' | 'group' }) {
  const { data: session } = useAppSession();
  const me = session?.user.id;

  return (
    <section>
      <h2 id="members-heading" className="flex items-center gap-1.5 pb-2 text-note font-bold tracking-widest text-fg-subtle">
        <Users aria-hidden className="size-4" />
        メンバー
      </h2>
      <ul aria-labelledby="members-heading" className="space-y-2">
        {group.members.map((m) => (
          <li key={m.id} className="fl-slab flex min-h-14 items-center gap-3 p-2.5">
            <Link href={withBack(`/member?id=${encodeURIComponent(m.id)}`, back)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-teal/40">
              <Avatar avatar={m.avatar} seedId={m.id} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-extrabold">{m.name}</p>
                {m.bio && <p className="truncate text-sm text-fg-muted">{m.bio}</p>}
              </div>
            </Link>
            {/* 札は右端に縦に積む。横に2つ並べると、自分の行だけ名前の場所が無くなり「リ…」と切れた（02-10 #541。#536 で札が「今日はまだ」に伸びた後戻り） */}
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="fl-tag bg-canvas text-fg">{TODAY_LABEL[m.today]}</span>
              {m.id === me && <span className="fl-tag bg-gold text-fg">あなた</span>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
