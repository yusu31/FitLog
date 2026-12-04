'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { AppShell } from '@/components/fitlog/app-shell';
import { buttonClass, ThickButton } from '@/components/fitlog/thick-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { ACCOUNT_MESSAGES } from '@/lib/messages';
import { BodySettings } from './body-settings';
import { DeleteAccount } from './delete-account';
import { useAppSession } from '@/lib/use-app-session';
import { useRequireSession } from '@/lib/use-require-session';

// 登録時と同じ境界（API 側でも守る。ここは入力中に気づかせるため）
const MIN_PASSWORD_LENGTH = 8;

type Notice = { kind: 'ok' | 'error'; text: string } | null;

// アカウントの設定（F2-a。設定 S-31 から開く）。ひとこととパスワードを変える。表示名は設定の上（InlineNameEdit）だけ（2026-11-23 本人判断で一本化）。
// 変更は better-auth の標準の窓口（updateUser・changePassword）を使い、自前の API は作らない
export function AccountSettingsView() {
  const { signedIn } = useRequireSession();
  const { data: session } = useAppSession();
  const user = session?.user;

  return (
    <AppShell tab="/me">
      <header className="flex items-center gap-1 px-2 pt-3">
        <Link
          href="/settings"
          aria-label="設定へ戻る"
          className={buttonClass({ variant: 'icon' }, '[&_svg]:size-7')}
        >
          <ChevronLeft aria-hidden className="size-7" />
        </Link>
        <h1 className="min-w-0 text-page-title font-extrabold [overflow-wrap:anywhere]">アカウントの設定</h1>
      </header>

      {signedIn && user && (
        <div className="space-y-5 px-4 pt-3 pb-10">
          <BodySettings />
          <PasswordForm />
          {/* 退会はアカウントの中（D-156・02-10 C-09）。危ない操作なので一番下 */}
          <DeleteAccount />
        </div>
      )}
    </AppShell>
  );
}

function NoticeText({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return notice.kind === 'ok' ? (
    <p role="status" className="rounded-lg bg-teal-light px-3 py-2 text-sm font-extrabold text-fg">
      {notice.text}
    </p>
  ) : (
    <p role="alert" className="rounded-lg bg-coral-light px-3 py-2 text-sm font-bold text-fg">
      {notice.text}
    </p>
  );
}

function PasswordForm() {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    // 全ボタン検査（#586）: ブラウザ標準の吹き出しは見落としやすく、画面に何も出ないように見えた。登録画面（A13-7）と同じく自前で検査して、画面に文を出す
    const current = String(form.get('currentPassword') ?? '');
    const next = String(form.get('newPassword') ?? '');
    if (current === '') {
      setNotice({ kind: 'error', text: '今のパスワードを入力してください' });
      return;
    }
    if (next.length < MIN_PASSWORD_LENGTH) {
      setNotice({ kind: 'error', text: `新しいパスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください` });
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      const { error } = await authClient.changePassword({
        currentPassword: current,
        newPassword: next,
        // 変更したら、ほかの端末のログインは外す（落としたスマホなどに残さない）
        revokeOtherSessions: true,
      });
      if (error) {
        setNotice({ kind: 'error', text: messageFor(error.code) });
        return;
      }
      formElement.reset();
      setNotice({ kind: 'ok', text: ACCOUNT_MESSAGES.passwordChanged });
    } catch {
      setNotice({ kind: 'error', text: ACCOUNT_MESSAGES.network });
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="password-heading" className="fl-slab space-y-3 px-4 py-3">
      <h2 id="password-heading" className="font-extrabold">
        パスワードの変更
      </h2>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label className="font-extrabold" htmlFor="current-password">
            今のパスワード
          </Label>
          <Input className="h-12 text-base" id="current-password" name="currentPassword" type="password" autoComplete="current-password" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="font-extrabold" htmlFor="new-password">
            新しいパスワード（{MIN_PASSWORD_LENGTH}文字以上）
          </Label>
          <Input
            className="h-12 text-base"
            id="new-password"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
          />
        </div>
        <NoticeText notice={notice} />
        <ThickButton type="submit" disabled={pending}>
          {pending ? '変更中…' : 'パスワードを変更する'}
        </ThickButton>
      </form>
    </section>
  );
}

// better-auth のエラーコード（英語）→ 日本語。知らないコードは汎用の文にする
function messageFor(code: string | undefined): string {
  switch (code) {
    case 'INVALID_PASSWORD':
      return ACCOUNT_MESSAGES.passwordWrong;
    case 'PASSWORD_TOO_SHORT':
      return ACCOUNT_MESSAGES.passwordShort;
    default:
      return ACCOUNT_MESSAGES.passwordFailed;
  }
}
