'use client';

import Link from 'next/link';
import { FullScreen } from '@/components/fitlog/full-screen';
import { Sprite } from '@/components/fitlog/sprite';
import { buttonClass, ThickButton } from '@/components/fitlog/thick-button';
import { PROBLEM_MESSAGES } from '@/lib/messages';

// 「見つかりません」（404）と「うまく表示できませんでした」（エラー）の画面（02-10 C-05）。
// どちらも責めない言葉＋キャラ＋ホームへ。エラーのときだけ「もう一度ためす」を先に出す
export function ProblemScreen({ kind, onRetry }: { kind: 'notFound' | 'error'; onRetry?: () => void }) {
  const m = PROBLEM_MESSAGES[kind];
  return (
    <FullScreen>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-16 text-center">
        <Sprite pose={kind === 'error' ? 'relax' : 'stretch'} size={112} />
        <h1 className="text-page-title font-extrabold">{m.title}</h1>
        <p className="text-sm font-bold text-fg-muted">{m.body}</p>
        <div className="mt-4 flex w-full max-w-xs flex-col gap-2">
          {kind === 'error' && onRetry && (
            <ThickButton variant="primary" onClick={onRetry}>
              {PROBLEM_MESSAGES.retry}
            </ThickButton>
          )}
          <Link href="/home" className={buttonClass({ variant: kind === 'error' ? 'secondary' : 'primary' })}>
            {PROBLEM_MESSAGES.home}
          </Link>
        </div>
      </div>
    </FullScreen>
  );
}
