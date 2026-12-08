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
      <Logo size={compact ? 56 : 72} className="-ml-1 max-sm:[&>img]:h-11 max-sm:[&>img]:w-11" />
      {/* 巨大な字は飾り（読み上げはロゴの img「FitLog」が担う）。字の大きさは画面の幅に合わせる */}
      <p
        aria-hidden="true"
        data-testid="logo-name"
        className={cn(
          'font-num mt-1 -ml-1 leading-[0.82]! font-extrabold tracking-tight text-white/95 italic [text-shadow:0_5px_0_rgb(0_0_0/0.25)] pc:text-teal-dark pc:[text-shadow:none]',
          compact ? 'text-[clamp(3rem,16vw,4.5rem)] pc:text-[8.5rem] pc:leading-[0.8]!' : 'text-[clamp(4.5rem,26vw,7rem)] pc:text-[8.5rem] pc:leading-[0.8]!',
        )}
      >
        Fit
        <br className={compact ? 'hidden pc:block' : undefined} />
        {/* 金の字のコントラスト（axe・大きい字は 3:1 以上）: 濃ティールの上は #ffd24d（3.33）、PC の明るい面は #8a5a00（約5.6） */}
        <span className="text-[#ffd24d] pc:text-[#8a5a00]">Log</span>
      </p>
      <h1 className="mt-4 text-page-title pc:mt-8 leading-tight font-extrabold [text-shadow:0_2px_10px_rgb(0_0_0/0.5)] pc:text-fg pc:[text-shadow:none]">{children}</h1>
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
    <div className="min-h-dvh bg-line pc:bg-canvas">
      {/* PC は三つの列（①〜⑤・12/8 本人決定）: 左にロゴ（2行で大きく）｜中央に地なしの舞台（絵のカバーフロー）｜右にフォーム。スマホは今までの1列 */}
      <main
        className={cn(
          'relative mx-auto flex min-h-dvh max-w-[430px] flex-col overflow-hidden pc:grid pc:max-w-none pc:grid-cols-[minmax(340px,0.9fr)_minmax(0,1.1fr)_minmax(380px,440px)] pc:items-center pc:overflow-visible pc:bg-canvas pc:py-10 pc:text-fg',
          // PC は右が明るい面なので斜線の飾り（::before・右へ 30px はみ出す作り）を消す。残すと画面の外へはみ出して横スクロールが出る（監査 #588 で 42px）
          login ? 'fl-stripes bg-teal-dark [--stripe:rgb(0_0_0/0.14)] text-white pc:before:hidden' : 'bg-canvas',
        )}
      >
        {/* 背景の絵（1つだけ置く。場面のランダム選びを1回にするため）。スマホは列の中（login は全面・signup は上の帯）、PC は左の枠に固定 */}
        <div
          aria-hidden="true"
          data-testid="entrance-art"
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 overflow-hidden bg-teal-dark pc:sticky pc:inset-auto pc:top-0 pc:col-start-2 pc:row-start-1 pc:-my-10 pc:h-dvh pc:self-start pc:bg-transparent',
            login ? 'bottom-0' : 'h-[300px]',
          )}
        >
          <LoginBackdrop />
        </div>
        <div className="relative flex w-full flex-1 flex-col pc:contents">
          <header className={cn('relative px-6 pt-6 pb-3 pc:col-start-1 pc:row-start-1 pc:self-center pc:px-0 pc:pt-0 pc:pr-4 pc:pb-0 pc:pl-14', !login && 'h-[300px] text-white pc:h-auto pc:text-fg')}>{hero}</header>
          <div className="flex flex-1 flex-col pc:col-start-3 pc:row-start-1 pc:w-full pc:flex-none pc:self-center pc:px-8">
            {login ? (
              <LoginStage>
                <div className="relative z-10 mt-auto flex flex-col gap-4 px-6 pt-3 pb-5 pc:mt-0 pc:gap-6 pc:p-0">{body}</div>
              </LoginStage>
            ) : (
              <div className="relative z-10 -mt-6 flex flex-1 flex-col gap-6 rounded-t-3xl bg-canvas px-6 pt-6 pb-10 pc:mt-0 pc:rounded-none pc:bg-transparent pc:p-0">{body}</div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
