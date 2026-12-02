'use client';

import { cn } from 'cn';
import { ThickButton } from '@/components/fitlog/thick-button';

// 読み込めなかったときの表示（監査 2026-12-03）。文だけで止めず、「もう一度」（再取得）を必ず添える。
// どの画面も同じ型にするため、ここに寄せる。責める言葉は使わない
export const LOAD_FAILED_TEXT = '読み込めませんでした';

type Query = { isError: boolean; fetchStatus: string; data?: unknown; refetch: () => unknown };

// 「読み込み中」のまま止まらないよう、失敗を見分ける。
// 失敗＝通信エラー／電波が無くて待たされている（paused）／返ってきたが中身が使えない（data はあるのに使えない側の分岐に来た）。
// 使える中身が無い分岐でだけ呼ぶこと
export function isLoadFailed(q: Query): boolean {
  return q.isError || q.data !== undefined || q.fetchStatus === 'paused';
}

export function LoadFailure({
  message = LOAD_FAILED_TEXT,
  onRetry,
  tone = 'alert',
  className,
}: {
  message?: string;
  onRetry: () => void;
  tone?: 'alert' | 'note';
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-2 text-center text-sm font-bold text-fg',
        tone === 'alert' ? 'rounded-fl bg-coral-light px-4 py-3' : 'rounded-lg bg-canvas px-3 py-6 text-fg-muted',
        className,
      )}
    >
      <p>{message}</p>
      <ThickButton variant="secondary" size="sm" onClick={onRetry}>
        もう一度
      </ThickButton>
    </div>
  );
}

// 「読み込み中…」か「失敗＋もう一度」かを、問い合わせの状態から選ぶ（使える中身が無い分岐で使う）
export function LoadNote({
  query,
  failedMessage = LOAD_FAILED_TEXT,
  loadingText = '読み込み中…',
  tone = 'note',
  className,
}: {
  query: Query;
  failedMessage?: string;
  loadingText?: string;
  tone?: 'alert' | 'note';
  className?: string;
}) {
  if (isLoadFailed(query)) return <LoadFailure message={failedMessage} tone={tone} onRetry={() => void query.refetch()} className={className} />;
  return <p className={cn('text-center text-sm font-bold text-fg-muted', tone === 'note' && 'rounded-lg bg-canvas px-3 py-6', className)}>{loadingText}</p>;
}
