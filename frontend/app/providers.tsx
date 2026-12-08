'use client';

import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider, type Persister } from '@tanstack/react-query-persist-client';
import { useEffect, useState, type ReactNode } from 'react';
import { QueueOwner } from '@/components/fitlog/queue-owner';
import { installBodyHash } from '@/lib/api/body-hash';
import { installDemoFetch } from '@/lib/demo/demo-fetch';
import { subscribeDemo, readDemo } from '@/lib/demo-mode';
import { registerRecordMutations } from '@/lib/mutations';
import { BROWSE_MAX_AGE_MS, createQueuePersister, queueDehydrateOptions, QUEUE_MAX_AGE_MS } from '@/lib/offline/persister';
import { markQueueRestored } from '@/lib/offline/resume';

// 画面を開いた時点で、/api/* への本文つきリクエストに SHA-256 を付ける仕組みを入れる（公開環境の Lambda が要求する。lib/api/body-hash.ts）。
// 子の部品の effect（最初の通信）より先に済ませる必要があるので、読み込み時に行う
// デモ表示中は /api/* を見本に差し替える（lib/demo/demo-fetch.ts）。body-hash の内側に包む（外側は body-hash のまま）
installDemoFetch();
installBodyHash();

// 画面全体を包む入れ物。TanStack Query の QueryClient をここで1つ作り、
// 送信待ち（まだ API に届いていない書き込み）を IndexedDB に保存・復元する（F-30。docs/tech-stack.md）。
// persister は、テストで保存先を差し替えるために引数にできる（ふだんは IndexedDB）
export function Providers({ children, persister }: { children: ReactNode; persister?: Persister }) {
  // useState の初期化関数で作る: 再描画のたびに作り直さないため
  const [state] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        // 30秒は「新鮮」とみなして、画面を開き直しても取り直さない（通信を減らす）。
        // gcTime は保存の期限（閲覧キャッシュ1日）以上にする。既定の5分だと、見ていない間にキャッシュから消えて保存されない（S4）
        // 読み込みの失敗は、既定の3回（約7秒）待たず、1回だけやり直して早く「読み込めませんでした＋もう一度」を出す（監査 2026-12-03: 自分タブが「読み込み中…」のまま止まって見えた）
        queries: { staleTime: 30_000, gcTime: BROWSE_MAX_AGE_MS, retry: 1, retryDelay: 1000 },
      },
    });
    // 保存した送信待ちを戻すと、送信処理（mutationFn）は保存されていないので、先に登録しておく。
    // 利用者ごとの scope は、ログインしている人が分かった時点で登録し直す（useRecordMutations）
    registerRecordMutations(client, 'anonymous');
    return { client, persister: persister ?? createQueuePersister(), dehydrateOptions: queueDehydrateOptions(client) };
  });
  // デモの入り切りで、見本と本物の画面データが混ざらないよう取り直す（保存もしない。persister.ts）
  useEffect(() => subscribeDemo(() => void state.client.resetQueries()), [state.client]);
  return (
    <PersistQueryClientProvider
      client={state.client}
      persistOptions={{ persister: state.persister, maxAge: QUEUE_MAX_AGE_MS, dehydrateOptions: state.dehydrateOptions }}
      onSuccess={() => {
        markQueueRestored(state.client);
        // デモ表示のまま開き直したときは、端末に保存した本物の画面データを見本で取り直す
        if (readDemo()) void state.client.resetQueries();
      }}
    >
      <QueueOwner />
      {children}
    </PersistQueryClientProvider>
  );
}
