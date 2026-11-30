'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BACK_TARGETS, backTarget } from '@/lib/back-target';
import { Chara } from '@/components/fitlog/chara';
import { AppShell } from '@/components/fitlog/app-shell';
import { buttonClass } from '@/components/fitlog/thick-button';
import { useGetCurrentGroup, useGetFeed } from '@/lib/api/generated';
import { normalizeChara } from '@/lib/chara';
import { FeedCard } from './feed-card';
import { FRIENDS_TEXT, TODAY_LABEL } from './friends-text';
import { TODAY_POSE } from './ground';

// 仲間のプロフィール（02-9 ⑬）。運動場のキャラ・メンバー一覧の行から開く（?id=仲間の ID）。
// 大きいキャラ（今日のポーズ）・名前・ひとこと・今日のようす、その仲間の足跡（動画つきも）。体重・からだの数字・順位・連続日数は出さない。
// 足跡は GET /feed の最初のページ（新しい順 20 件）を、書いた人で絞る。仲間ごとの API は無い（5 人・最近の分で足りる）
export function MemberProfileView() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  // 来た所へ（仲間タブ・グループの設定）。直接開いたら仲間タブ（02-10 R-NAV-2）
  const back = backTarget(params.get('back'), ['friends', 'group'], BACK_TARGETS.friends);
  const group = useGetCurrentGroup();
  const feed = useGetFeed({});
  const member = group.data?.status === 200 ? group.data.data.members.find((m) => m.id === id) : undefined;

  const header = (
    <header className="flex items-center px-2 pt-4 pr-4">
      <Link href={back.href} aria-label={back.label} className={buttonClass({ variant: 'icon' }, '[&_svg]:size-7')}>
        <ChevronLeft aria-hidden className="size-6" />
      </Link>
    </header>
  );

  if (group.isPending) {
    return (
      <AppShell tab={back.tab}>
        {header}
        <div aria-busy="true" aria-label="読み込み中" className="space-y-3 px-4 pt-4">
          <div className="h-40 animate-pulse rounded-fl bg-canvas" />
        </div>
      </AppShell>
    );
  }
  if (!member) {
    return (
      <AppShell tab={back.tab}>
        {header}
        <p role="alert" className="mx-4 mt-4 rounded-fl bg-coral-light px-4 py-3 text-sm font-bold text-fg">
          {FRIENDS_TEXT.profileNotFound}
        </p>
      </AppShell>
    );
  }

  const items = feed.data?.status === 200 ? feed.data.data.items.filter((it) => it.author.id === member.id) : [];
  return (
    <AppShell tab={back.tab}>
      {header}
      <section aria-label="プロフィール" className="flex flex-col items-center gap-1 px-4 pt-2">
        <Chara settings={normalizeChara(member.avatar)} pose={TODAY_POSE[member.today]} size={128} />
        <h1 className="text-page-title font-extrabold">{member.name}</h1>
        <span className="fl-tag bg-canvas text-fg">{member.today === 'none' ? TODAY_LABEL.none : `今日: ${TODAY_LABEL[member.today]}`}</span>
        {member.bio && <p className="mt-1 text-center text-sm text-fg-muted [word-break:auto-phrase]">{member.bio}</p>}
      </section>
      <section aria-labelledby="member-feed" className="space-y-2 px-4 pt-5 pb-8">
        <h2 id="member-feed" className="text-note font-bold tracking-widest text-fg-subtle">
          {FRIENDS_TEXT.profileFeed}
        </h2>
        {feed.isPending ? (
          <div aria-busy="true" aria-label="足跡を読み込み中" className="h-24 animate-pulse rounded-fl bg-canvas" />
        ) : items.length === 0 ? (
          <p className="fl-slab px-4 py-3 text-sm font-bold text-fg-muted">{FRIENDS_TEXT.profileFeedEmpty}</p>
        ) : (
          <ul aria-label={`${member.name}さんの足跡`} className="space-y-2">
            {items.map((item) => (
              <FeedCard key={item.id} item={item} back="member" />
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
