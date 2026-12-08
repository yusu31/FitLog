'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { cn } from 'cn';
import { useGetMyAvatar } from '@/lib/api/generated';
import { clearJustSignedIn, loginRedirectPath } from '@/lib/login-failure';
import { useAppSession } from '@/lib/use-app-session';
import { useHideBarsOnScroll } from '@/lib/bars-hide';
import { Avatar } from './avatar';
import { DemoBanner } from './demo-banner';
import { Logo } from './logo';
import { SideFriends } from './side-friends';
import { SyncBanner } from './sync-banner';
import { TabBar } from './tab-bar';
import type { TabHref } from '@/lib/back-target';

// タブのある画面（ホーム・記録・仲間・自分）の枠。ログインしていなければ、戻り先つきでログイン画面へ移す。
// 静的書き出しなのでサーバーでは確かめられない。本当の守りは API 側のログイン必須（design.md 2章）で、ここは画面の案内。
// syncBanner: 送信待ちの帯を枠の上部に出すか。記録の画面は「週の帯のすぐ下」に自分で置くので false
// tab: 詳細画面（記録の詳細・仲間のプロフィール・設定など）で、下のタブのどれを選択中にするか（02-10 R-NAV-1・3）。
// 詳細画面もこの枠を使い、下のタブと PC の3列を出す（出さないのは集中画面＝FullScreen と、ログイン・登録だけ）
export function AppShell({ children, syncBanner = true, tab }: { children: ReactNode; syncBanner?: boolean; tab?: TabHref }) {
  const router = useRouter();
  const pathname = usePathname() ?? '/home';
  const { data: session, isPending } = useAppSession();
  const signedOut = !isPending && !session;
  // ⑭-4（2A）: 下へスクロールで上のヘッダーと下のタブが隠れ、上へ戻すと出る（スマホだけ。PC は CSS 側で動かさない）
  useHideBarsOnScroll(pathname);

  useEffect(() => {
    if (signedOut) router.replace(loginRedirectPath(pathname));
  }, [signedOut, router, pathname]);

  // セッションが取れたら、ログイン直後の印はもう要らない
  useEffect(() => {
    if (session && !isPending) clearJustSignedIn();
  }, [session, isPending]);

  return (
    <div className="min-h-dvh bg-line">
      {/* PC（lg 以上）は 左=タブのメニュー・中央=画面（600px まで）・右=仲間の今日 の3列。スマホは今のまま */}
      <div className="mx-auto pc:flex pc:max-w-[1200px] pc:justify-center pc:gap-6 pc:px-6">
      <div className="relative mx-auto flex min-h-dvh max-w-[430px] flex-col bg-canvas pc:mx-0 pc:w-full pc:max-w-[600px]">
        {session && <DemoBanner />}
        {session ? (
          <main className="flex-1 pb-36">
            {syncBanner && <SyncBanner />}
            {children}
          </main>
        ) : (
          <main aria-busy="true" aria-label="読み込み中" className="flex-1 space-y-4 px-4 pt-8">
            <div className="h-8 w-28 animate-pulse rounded-lg bg-canvas" />
            <div className="h-40 animate-pulse rounded-fl bg-canvas" />
            <div className="h-16 animate-pulse rounded-fl bg-canvas" />
            <WakingNote />
          </main>
        )}
      </div>
      {/* メニューは3列の行の直下に置く（中央の列の中だと縦に積まれて中身が下へ押し出される）。スマホでは fixed なので位置は変わらない */}
      <TabBar signedIn={Boolean(session)} activeTab={tab} />
      {session && <SideFriends />}
      </div>
    </div>
  );
}

// タブの画面の見出し＝上に貼り付くヘッダー（⑭-1・Issue #659。X の形）。半透明＋ぼかしで、下の中身が透けて見える。
// スマホ: 1行に「左＝自分のアバター（押すと自分の画面）・中央＝画面名（ホームだけ FitLog のロゴ）・右＝action」。
// 右の action が広い画面（ホームのデモ仲間の切替）でもはみ出さないよう、中央の列が残りの幅を使う（真ん中からは少しずれる）。
// PC: 左メニューにロゴと自分のアバターがあるので、「左＝画面名・右＝action」だけ。
// logo: ホームの画面。スマホでは画面名の代わりにロゴを見せる（h1 は読み上げ用に残す）
// reserveCorner: 右上にキャラ（Sprite placement="corner"）を置く画面は、見出しの右を空けて重ならないようにする
// action: 見出しと同じ行の右端に置く部品（歯車など）
// overlayWhenShort: 低い画面（スマホの横向き）では行を作らず、action だけを画面の右上に重ねる（記録タブ。主ボタンを最初の画面に入れる L3）
export function PageTitle({ children, reserveCorner = false, action, logo = false, overlayWhenShort = false }: { children: ReactNode; reserveCorner?: boolean; action?: ReactNode; logo?: boolean; overlayWhenShort?: boolean }) {
  const overlay = overlayWhenShort && 'short:pointer-events-none short:absolute short:inset-x-0 short:top-0 short:min-h-0 short:border-0 short:bg-transparent short:backdrop-blur-none';
  return (
    <header data-bar className={cn("bar-top sticky top-0 z-20 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-line bg-canvas/75 px-3 backdrop-blur-md pc:flex pc:justify-between pc:px-4", overlay)}>
      <MyAvatarLink className={overlayWhenShort ? 'short:hidden' : undefined} />
      <h1 className={cn('min-w-0 truncate text-center text-header-title font-extrabold pc:text-left', logo && 'sr-only pc:not-sr-only', overlayWhenShort && 'short:sr-only', reserveCorner && 'pr-24')}>{children}</h1>
      {logo && (
        <span className="flex justify-center pc:hidden">
          <Logo size={28} withName />
        </span>
      )}
      <div className={cn('flex min-w-0 items-center justify-end gap-1', overlayWhenShort && 'short:pointer-events-auto short:col-start-3')}>{action}</div>
    </header>
  );
}

// スマホの上端の左: 自分のアバター。押すと自分の画面（⑭-1 の 3A）。PC は左メニューの一番下に同じものがあるので出さない
function MyAvatarLink({ className }: { className?: string }) {
  const avatar = useGetMyAvatar();
  return (
    <Link
      href="/me"
      aria-label="自分の画面"
      className={cn('flex size-11 items-center justify-center justify-self-start rounded-full outline-none focus-visible:ring-4 focus-visible:ring-teal/40 pc:hidden', className)}
    >
      <Avatar avatar={avatar.data?.status === 200 ? avatar.data.data : null} size={34} />
    </Link>
  );
}

// S1: 少人数のアプリは利用の間隔が空き、API（Lambda）が眠っていて最初の確認に5秒前後かかる。
// 3秒を超えたら、止まったのではなく待てば進むことを伝える（設定は変えず、無料のまま）
const WAKING_DELAY_MS = 3000;

function WakingNote() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), WAKING_DELAY_MS);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <p role="status" className="rounded-fl bg-teal-light px-4 py-3 text-sm font-extrabold text-fg">
      サーバーを起こしています。数秒お待ちください
    </p>
  );
}
