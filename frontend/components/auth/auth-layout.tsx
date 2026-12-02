import { buttonClass } from '@/components/fitlog/thick-button';
import { cn } from 'cn';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/fitlog/logo';
import { LoginBackdrop } from '@/components/auth/login-backdrop';
import { LoginStage } from '@/components/auth/login-stage';

// 入口の「塗りのボタン」に見えるリンク（A01-2・N-06）。副ボタンと同じ見た目
export function AuthLinkButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass({ variant: 'secondary' })}>
      {children}
    </Link>
  );
}

// 入口の見出し（ログインと登録で同じ部品。02-10 監査 ①④）。本人のロゴ（地なし）＋大きな「FitLog」の字（Log は金）＋何ができるかの一文。
// スマホは写真の上なので白い字。PC は右の明るい面に置くので濃い字（pc:）。
// 仲間の見本の顔は出さない（02-10 監査 ⑥: 仲間がいない人に、いない仲間を見せない）
export function EntranceHero({ children, compact = false, testId }: { children: ReactNode; compact?: boolean; testId: string }) {
  return (
    <div data-testid={testId}>
      <Logo size={compact ? 56 : 72} className="-ml-1" />
      {/* 巨大な字は飾り（読み上げはロゴの img「FitLog」が担う）。字の大きさは画面の幅に合わせる */}
      <p
        aria-hidden="true"
        data-testid="logo-name"
        className={cn(
          'font-num mt-2 -ml-1 leading-[0.82] font-extrabold tracking-tight text-white/95 italic [text-shadow:0_5px_0_rgb(0_0_0/0.25)] pc:text-teal-dark pc:[text-shadow:none]',
          compact ? 'text-[clamp(3rem,16vw,4.5rem)] pc:text-[5rem]' : 'text-[clamp(4.5rem,26vw,7rem)] pc:text-[5.5rem]',
        )}
      >
        Fit
        {compact ? null : <br className="pc:hidden" />}
        {/* 金の字のコントラスト（axe・大きい字は 3:1 以上）: 濃ティールの上は #ffd24d（3.33）、PC の明るい面は #8a5a00（約5.6） */}
        <span className="text-[#ffd24d] pc:text-[#8a5a00]">Log</span>
      </p>
      <h1 className="mt-4 text-page-title leading-tight font-extrabold [text-shadow:0_2px_10px_rgb(0_0_0/0.5)] pc:text-fg pc:[text-shadow:none]">{children}</h1>
    </div>
  );
}

// ログイン・新規登録の枠（S-01・S-02）。ログインか登録かは、フォームの上の見出し（h2）で伝える（D1・判断ログ 65）。
// 02-10 監査（本人の実機確認 ②③④⑤・12/3 本人決定「PC は左右分割」）で作り直した:
// - PC（pc:）: 左に縦長の絵を「切らずに」置き（枠の縦横比を絵と同じ 9:16 にする）、右の明るい面にロゴとフォーム。shadcn の login-02 と同じ左右分割
// - スマホ: 幅 430px までの列。絵は列の中だけに敷く（列の外の余白に出さない）
//   - login: 絵を全面に敷き、上にロゴのポスター、下に線だけのフォーム。入力中だけ列の中の下半分を暗くする（LoginStage・フェード）
//   - signup: 入力欄が多いので、上に絵の帯（ロゴ）、下に明るい面のフォーム
export function AuthLayout({ title, hero, kind, children }: { title: string; hero: ReactNode; kind: 'login' | 'signup'; children: ReactNode }) {
  const login = kind === 'login';
  const body = (
    <>
      <h2 className={login ? 'sr-only' : 'text-xl font-extrabold'}>{title}</h2>
      {children}
    </>
  );
  return (
    <div className="min-h-dvh bg-line pc:flex pc:bg-canvas">
      {/* PC の左: 絵の枠の場所取り（縦横比を絵と同じ 9:16 にして切らない）。絵そのものは main の中の1つを、PC のときだけここへ重ねる（fixed） */}
      <div aria-hidden="true" className="hidden pc:block pc:aspect-[578/1028] pc:h-dvh pc:shrink-0" />
      <main
        className={cn(
          'relative mx-auto flex min-h-dvh max-w-[430px] flex-col overflow-hidden pc:max-w-none pc:flex-1 pc:items-center pc:justify-center pc:overflow-visible pc:bg-canvas pc:px-12 pc:py-10 pc:text-fg',
          // PC は右が明るい面なので斜線の飾り（::before・右へ 30px はみ出す作り）を消す。残すと画面の外へはみ出して横スクロールが出る（監査 #588 で 42px）
          login ? 'fl-stripes bg-teal-dark [--stripe:rgb(0_0_0/0.14)] text-white pc:before:hidden' : 'bg-canvas',
        )}
      >
        {/* 背景の絵（1つだけ置く。場面のランダム選びを1回にするため）。スマホは列の中（login は全面・signup は上の帯）、PC は左の枠に固定 */}
        <div
          aria-hidden="true"
          data-testid="entrance-art"
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 overflow-hidden bg-teal-dark pc:fixed pc:inset-auto pc:top-0 pc:left-0 pc:aspect-[578/1028] pc:h-dvh',
            login ? 'bottom-0' : 'h-[300px]',
          )}
        >
          <LoginBackdrop />
        </div>
        <div className="relative flex w-full flex-1 flex-col pc:max-w-[400px] pc:flex-none">
          <header className={cn('relative px-6 pt-10 pb-6 pc:px-0 pc:pt-0 pc:pb-8', !login && 'h-[300px] text-white pc:h-auto pc:text-fg')}>{hero}</header>
          {login ? (
            <LoginStage>
              <div className="relative z-10 mt-auto flex flex-col gap-6 px-6 pt-4 pb-8 pc:mt-0 pc:p-0">{body}</div>
            </LoginStage>
          ) : (
            <div className="relative z-10 -mt-6 flex flex-1 flex-col gap-6 rounded-t-3xl bg-canvas px-6 pt-6 pb-10 pc:mt-0 pc:rounded-none pc:bg-transparent pc:p-0">{body}</div>
          )}
        </div>
      </main>
    </div>
  );
}
