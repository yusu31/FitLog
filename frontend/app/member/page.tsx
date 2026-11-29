import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MemberProfileView } from '@/components/friends/member-profile-view';

export const metadata: Metadata = { title: '仲間のプロフィール' };

// 仲間の ID はクエリ（?id=）で受ける（記録の詳細と同じ。静的書き出しでは useSearchParams を Suspense で包む）
export default function MemberPage() {
  return (
    <Suspense>
      <MemberProfileView />
    </Suspense>
  );
}
