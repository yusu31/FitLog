import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { cleanStores } from 'nanostores';
import { afterEach } from 'vitest';
import { resetRejectedSends } from '@/lib/offline/rejected';
import { disposeClients } from '@/lib/test/fake-api';

// 1件ごとに画面の部品を片づける（前のテストの描画が残らないように）
afterEach(async () => {
  cleanup();
  disposeClients();
  resetRejectedSends();
  // session の store をすぐ止める。放っておくと nanostores が約1秒後に仕掛けるタイマーが、
  // jsdom が片づいた後に window を触って TypeError になる（CI が時々赤くなる原因・Issue #745）。
  // auth-client を差し替えているテストでは $store が無いので何もしない
  const { authClient } = await import('@/lib/auth-client');
  const session = authClient?.$store?.atoms?.session;
  if (session) cleanStores(session);
});
