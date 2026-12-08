'use client';

import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { AuthLayout, AuthLinkButton, EntranceHero } from '@/components/auth/auth-layout';
import { PHOTO_FIELD, PasswordField } from '@/components/auth/password-field';
import { ThickButton } from '@/components/fitlog/thick-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { setDemo } from '@/lib/demo-mode';
import { DEMO_MESSAGES } from '@/lib/messages';
import { LOGIN_SESSION_FAILED, LOGIN_SESSION_FAILED_HINT, markJustSignedIn, readLoginFailed } from '@/lib/login-failure';
import { withNext } from '@/lib/next-path';
import { useNextParam } from '@/lib/use-next-param';

const subscribeNone = () => () => {};

// S-01 ログイン（docs/screen-design.md）。成功したら ?next= の画面（既定は今日）へ移る。
// 失敗の理由は「メールが無い」「パスワードが違う」を分けずに伝える（登録済みのメールを探られないため）。
export function LoginForm() {
  const router = useRouter();
  const next = useNextParam();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // ログインしたのに、次の画面でセッションが取れず戻されてきた（Cookie が保存されない端末など）
  const sessionFailed = useSyncExternalStore(subscribeNone, readLoginFailed, () => false);

  function startDemo() {
    setDemo(true);
    router.replace('/home');
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await signIn(String(form.get('email')), String(form.get('password')));
  }

  async function signIn(email: string, password: string) {
    setPending(true);
    setError(null);
    try {
      const { error: authError } = await authClient.signIn.email({ email, password });
      if (authError) {
        setError('メールアドレスかパスワードが違います');
        return;
      }
      markJustSignedIn();
      router.replace(next);
    } catch {
      setError('通信に失敗しました。電波の良い所でもう一度お試しください');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="ログイン"
      kind="login"
      hero={
        <EntranceHero testId="login-hero">
          今日の1回を、
          <br />
          <span className="text-gold pc:text-teal-dark">動画に</span>。
        </EntranceHero>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-3 pc:gap-5">
        <div className="flex flex-col gap-1.5">
          <Label className="sr-only" htmlFor="email">メールアドレス</Label>
          <Input className={PHOTO_FIELD} id="email" name="email" type="email" autoComplete="email" placeholder="メールアドレス" required />
        </div>
        <PasswordField label="パスワード" autoComplete="current-password" tone="photo" />
        {/* A01-6・D1: 再設定の機能は作らない（要件 4.3）。「パスワードを忘れたとき」を開くと（02-10 E-003: 何を忘れたかを書く）、アプリの運営者への連絡を案内する（グループに管理者の役割は無い。#543） */}
        <details className="-mt-2 text-sm text-white/90 pc:text-fg-muted">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-white underline outline-none focus-visible:ring-4 focus-visible:ring-white/40 pc:text-brand">
            パスワードを忘れたとき
          </summary>
          <p>パスワードの再設定の機能はありません。このアプリの運営者に連絡してください</p>
        </details>
        {sessionFailed && !error && (
          <p role="alert" className="rounded-lg bg-coral-light px-3 py-2 text-sm font-bold text-fg">
            {LOGIN_SESSION_FAILED}
            <span className="mt-1 block text-note font-normal text-fg-muted">{LOGIN_SESSION_FAILED_HINT}</span>
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-coral-light px-3 py-2 text-sm font-bold text-fg">
            {error}
          </p>
        )}
        {/* スマホは透明なボタン（背景の絵を邪魔しない。02-10 C-06）。白い枠線と白い文字。PC は明るい面なので塗りのボタン */}
        <button
          type="submit"
          disabled={pending}
          className="h-12 w-full rounded-fl border-2 border-white bg-transparent font-extrabold text-white outline-none hover:bg-white/10 focus-visible:ring-4 focus-visible:ring-white/50 disabled:opacity-60 [text-shadow:0_1px_4px_rgb(0_0_0/0.5)] pc:border-teal-dark pc:bg-teal-dark pc:[text-shadow:none] pc:hover:bg-teal"
        >
          {pending ? 'ログイン中…' : 'ログイン'}
        </button>
      </form>
      {/* A01-2: 新規登録は塗りのボタンとして、ログインの下に並べる */}
      <div className="flex flex-col gap-2">
        <p className="text-center text-sm text-white/90 [text-shadow:0_1px_4px_rgb(0_0_0/0.5)] pc:text-fg-subtle pc:[text-shadow:none]">はじめての方は</p>
        <AuthLinkButton href={withNext('/signup', next)}>新規登録</AuthLinkButton>
        {/* ⑥ PR5: 登録もログインもせず、画面の側の見本（デモ）で試す。本物の口座・DB には触らない（以前の「デモアカウントで試す」は廃止） */}
        <ThickButton variant="secondary" disabled={pending} onClick={startDemo}>
          {DEMO_MESSAGES.tryWithoutLogin}
        </ThickButton>
      </div>
    </AuthLayout>
  );
}
