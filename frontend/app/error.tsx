'use client';

import { ProblemScreen } from '@/components/fitlog/problem-screen';

// 画面の途中で例外が起きたとき（02-10 H-03・C-05）。真っ白にせず、もう一度試す道とホームへの道を出す。
// 中身（error.message）は利用者に見せない（内部の情報を出さない）
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ProblemScreen kind="error" onRetry={reset} />;
}
