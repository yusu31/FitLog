'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// 写真の上（ログイン）の入力欄: 箱でなく、下の線だけ（02-10 C-06・見本 L8）。文字は白。PC は右の明るい面に置くので、線と文字を濃くする（02-10 監査 ②）
export const PHOTO_FIELD =
  'h-12 rounded-none border-0 border-b-2 border-white bg-transparent px-1 text-base text-white placeholder:text-white/85 focus-visible:border-gold focus-visible:ring-0 dark:bg-transparent pc:border-line-dark pc:text-fg pc:placeholder:text-fg-subtle pc:focus-visible:border-teal-dark';

// パスワード欄（A01-5）。目のボタンで文字を見せる・隠すを切り替える。確認用の2つ目の欄は置かない（入力が増えるため）
export function PasswordField({
  label,
  autoComplete,
  minLength,
  tone = 'light',
}: {
  label: string;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
  tone?: 'light' | 'photo';
}) {
  const photo = tone === 'photo';
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label className={photo ? 'sr-only' : 'font-extrabold'} htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          className={photo ? `${PHOTO_FIELD} pr-12` : 'h-12 pr-12 text-base'}
          placeholder={photo ? label : undefined}
          id={id}
          name="password"
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          minLength={minLength}
        />
        <button
          type="button"
          aria-label={shown ? '文字を隠す' : '文字を表示'}
          aria-pressed={shown}
          onClick={() => setShown((v) => !v)}
          className={`absolute top-0 right-0 flex size-12 items-center justify-center rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-teal/40 ${photo ? 'text-white pc:text-brand' : 'text-brand'}`}
        >
          {shown ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
        </button>
      </div>
    </div>
  );
}
