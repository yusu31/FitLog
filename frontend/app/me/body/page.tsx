import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BodyPage } from '@/components/body/body-view';

export const metadata: Metadata = { title: 'からだ' };

export default function MeBodyPage() {
  // 戻り先を ?back= で受ける（useSearchParams）。静的書き出しでは Suspense で包む
  return (
    <Suspense>
      <BodyPage />
    </Suspense>
  );
}
