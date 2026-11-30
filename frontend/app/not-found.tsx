import type { Metadata } from 'next';
import { ProblemScreen } from '@/components/fitlog/problem-screen';

export const metadata: Metadata = { title: 'ページが見つかりません' };

// 存在しない URL（02-10 H-03・C-05）。静的書き出しで out/404.html になり、CloudFront Function が知らないパスをここへ読み替える
export default function NotFound() {
  return <ProblemScreen kind="notFound" />;
}
