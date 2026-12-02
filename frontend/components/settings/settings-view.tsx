'use client';

import { Bell, ChevronLeft, ChevronRight, CircleHelp, Info, LogOut, UserRound, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppShell } from '@/components/fitlog/app-shell';
import { buttonClass, ThickButton } from '@/components/fitlog/thick-button';
import { Segmented } from '@/components/ui/segmented';
import { AddToHome } from './add-to-home';
import { SettingsSearchButton, SettingsSearchPanel } from './settings-search';
import { ExportRecords } from './export-records';
import { InlineNameEdit } from './inline-name-edit';
import { PreferencesSection } from './preferences-section';
import { readTheme, saveTheme, subscribeTheme, THEME_OPTIONS, type ThemeMode } from '@/lib/theme';
import { useGetCurrentGroup } from '@/lib/api/generated';
import { authClient } from '@/lib/auth-client';
import { clearCachedUser } from '@/lib/session-cache';
import { useAppSession } from '@/lib/use-app-session';
import { useUnreadCount } from '@/lib/use-unread-count';
import { GROUP_MESSAGES } from '@/lib/messages';
import { useRequireSession } from '@/lib/use-require-session';

// S-31 設定（docs/screen-design.md 1章）。タブの無い全画面。
// ユーザー情報・アカウント（ログアウト・退会）・グループ（S-32 へ）・ヘルプ・クレジット（S-34）。
// キャラの編集は「できれば」の範囲なので、押せない見た目だけ置く（クレジットは F-31 を出すので S-34 へ）
export function SettingsView() {
  const router = useRouter();
  const { signedIn } = useRequireSession();
  const { data: session } = useAppSession();
  const unread = useUnreadCount();
  const group = useGetCurrentGroup({ query: { enabled: signedIn } });
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => 'light' as ThemeMode);

  async function onSignOut() {
    setError(null);
    try {
      await authClient.signOut();
      clearCachedUser();
      router.replace('/login');
    } catch {
      setError(GROUP_MESSAGES.network);
    }
  }

  const user = session?.user;
  const groupLabel =
    group.data?.status === 200 ? group.data.data.name : group.data?.status === 404 ? 'グループに入っていません' : group.isError ? '読み込めませんでした' : null;

  return (
    <AppShell tab="/me">
      <header className="flex items-center gap-1 px-2 pt-3">
        <Link
          href="/me"
          aria-label="自分へ戻る"
          className={buttonClass({ variant: 'icon' }, '[&_svg]:size-7')}
        >
          <ChevronLeft aria-hidden className="size-7" />
        </Link>
        <h1 className="text-page-title font-extrabold">設定</h1>
        <SettingsSearchButton open={searching} onToggle={() => setSearching((v) => !v)} />
      </header>
      {searching && <SettingsSearchPanel onClose={() => setSearching(false)} />}

      {/* 02-10 C-09: 並びは Android の設定ガイドに合わせる（関係する物をまとめ、今の値を行に出す）。
          アカウント（ログアウト・退会の入口）は上に置く（盲検 L19: 下にあると見つからない）。退会の操作はアカウントの設定の一番下（D-156）。
          検索窓は見出しの右の虫眼鏡で開く（C-09・S2。ふだんは項目だけが見える） */}
      <div className="space-y-5 px-4 pt-3 pb-28">
        <section aria-label="おしらせ">
          <Row
            href="/notifications"
            icon={<Bell aria-hidden className="size-5" />}
            label="おしらせ"
            value={unread > 0 ? `未読 ${unread}件` : 'スタンプ・コメント・仲間の動き'}
          />
        </section>

        {user && <InlineNameEdit key={user.name} initialName={user.name} email={user.email} />}

        <section aria-labelledby="account-heading" className="space-y-2">
          <h2 id="account-heading" className="text-note font-bold tracking-widest text-fg-subtle">
            アカウント
          </h2>
          <Row href="/settings/account" icon={<UserRound aria-hidden className="size-5" />} label="アカウントの設定" value="パスワード・からだ・退会" />
          <ThickButton tone="white" onClick={onSignOut}>
            <LogOut aria-hidden />
            ログアウト
          </ThickButton>
          {error && (
            <p role="alert" className="rounded-lg bg-coral-light px-3 py-2 text-sm font-bold text-fg">
              {error}
            </p>
          )}
        </section>

        <section aria-labelledby="group-heading" className="space-y-2">
          <h2 id="group-heading" className="text-note font-bold tracking-widest text-fg-subtle">
            仲間
          </h2>
          {groupLabel === null ? (
            <div aria-busy="true" aria-label="グループを読み込み中" className="h-16 animate-pulse rounded-fl bg-canvas" />
          ) : (
            <Row href="/settings/group" icon={<Users aria-hidden className="size-5" />} label="グループ" value={groupLabel} />
          )}
        </section>

        <section aria-labelledby="appearance-heading" className="space-y-2">
          <h2 id="appearance-heading" className="text-note font-bold tracking-widest text-fg-subtle">
            画面の色
          </h2>
          <Segmented
            legend="見た目"
            options={THEME_OPTIONS}
            value={theme}
            onChange={(mode) => {
              saveTheme(mode);
            }}
          />
        </section>

        <PreferencesSection />

        <section aria-labelledby="help-heading" className="space-y-2">
          <h2 id="help-heading" className="text-note font-bold tracking-widest text-fg-subtle">
            ヘルプとデータ
          </h2>
          <ul className="space-y-2">
            <li>
              <Row href="/settings/help" icon={<CircleHelp aria-hidden className="size-5" />} label="ヘルプ・使い方" />
            </li>
            <li>
              <Row href="/settings/credits" icon={<Info aria-hidden className="size-5" />} label="クレジット" />
            </li>
          </ul>
          <ExportRecords />
          <AddToHome />
        </section>

      </div>
    </AppShell>
  );
}

// 設定の1行（右に矢印。value は今の値や中身の補足＝Android の設定ガイド「現在の値が一目で分かる」）
function Row({ href, icon, label, value }: { href: string; icon: ReactNode; label: string; value?: string }) {
  return (
    <Link href={href} className="fl-slab flex min-h-16 items-center gap-3 px-4 py-2.5 outline-none focus-visible:ring-4 focus-visible:ring-teal/40">
      <RowIcon>{icon}</RowIcon>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-extrabold">{label}</span>
        {value && <span className="block truncate text-note font-bold text-fg-muted">{value}</span>}
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-fg-subtle" />
    </Link>
  );
}

function RowIcon({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return (
    <span
      className={`flex size-10 shrink-0 items-center justify-center rounded-full ${muted ? 'bg-canvas text-fg-subtle' : 'bg-teal-light text-brand'}`}
    >
      {children}
    </span>
  );
}
