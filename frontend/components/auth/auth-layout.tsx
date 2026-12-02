import { buttonClass } from '@/components/fitlog/thick-button';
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

// 登録画面の上の帯の中身（見本「登録-1」）。明るい地に、実際の画面3枚を少し傾けて重ね、大見出しを下に置く。文字は紺（明るい地なので）。画像は飾り（alt なし）
const SIGNUP_SHOTS = [
  { src: '/auth/shot-1.webp', tilt: '-rotate-6 translate-y-2' },
  { src: '/auth/shot-2.webp', tilt: 'z-10 -mx-3 -translate-y-1' },
  { src: '/auth/shot-3.webp', tilt: 'rotate-6 translate-y-2' },
] as const;

export function SignupHero() {
  return (
    <div data-testid="signup-hero">
      <Logo size={44} withName big className="gap-3" />
      <div className="mt-4 flex items-end justify-center" aria-hidden="true">
        {SIGNUP_SHOTS.map((shot) => (
          // eslint-disable-next-line @next/next/no-img-element -- 静的書き出し（画像の最適化は使わない）。飾りの画像
          <img key={shot.src} src={shot.src} alt="" width={112} height={242} className={`relative w-28 rounded-2xl border-2 border-white shadow-[0_8px_0_rgb(0_0_0/0.12)] ${shot.tilt}`} />
        ))}
      </div>
      <h1 className="mt-5 text-page-title leading-tight font-extrabold">前回の自分と並べて記録</h1>
    </div>
  );
}

// ログイン・新規登録の枠（S-01・S-02）。幅は 430px までで中央に寄せる。ログインか登録かは、フォームの上の見出し（h2）で伝える（D1・判断ログ 65）。
// tone="photo"（ログイン・02-10 C-06＝見本 L8＋W3）: コマ撮りの背景を画面全面に敷き、上に巨大なロゴのポスター、下に線だけの最小のフォーム（箱は作らない）を重ねる。
//   入力中だけ下から暗幕が上がる（LoginStage）。
//   PC（pc:）は中身はそのまま、並べ方だけ横（左＝見出し・右＝フォーム）。
// tone="light"（登録）: 上は明るい地に紺の文字。
export function AuthLayout({ title, hero, tone = 'light', children }: { title: string; hero: ReactNode; tone?: 'photo' | 'light'; children: ReactNode }) {
  const body = (
    <>
      <h2 className={tone === 'photo' ? 'sr-only' : 'text-xl font-extrabold'}>{title}</h2>
      {children}
    </>
  );
  if (tone === 'photo') {
    return (
      <div className="min-h-dvh bg-line pc:py-6">
        <main className="fl-stripes relative mx-auto flex min-h-dvh max-w-[430px] flex-col overflow-hidden bg-teal-dark [--stripe:rgb(0_0_0/0.14)] text-white pc:min-h-[calc(100dvh-48px)] pc:max-w-[1040px] pc:flex-row pc:items-end pc:rounded-3xl">
          <LoginBackdrop />
          <header className="relative px-6 pt-10 pb-6 pc:flex-1 pc:self-start pc:px-12 pc:pt-16">{hero}</header>
          <LoginStage>
            {/* 箱は作らない。PC は写真が明るいと文字が読みにくいので、PC のときだけ薄い暗幕の面を敷く */}
            <div className="relative z-10 mt-auto flex flex-col gap-6 px-6 pt-4 pb-8 pc:m-8 pc:w-[400px] pc:shrink-0 pc:rounded-3xl pc:bg-black/55 pc:p-8">{body}</div>
          </LoginStage>
        </main>
      </div>
    );
  }
  return (
    <div className="min-h-dvh bg-line">
      <main className="mx-auto flex min-h-dvh max-w-[430px] flex-col bg-canvas">
        <header className="relative overflow-hidden bg-teal-light px-6 pt-10 pb-6 text-fg">{hero}</header>
        <div className="flex flex-1 flex-col gap-6 px-6 pt-6 pb-10">{body}</div>
      </main>
    </div>
  );
}
