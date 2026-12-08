import { useSyncExternalStore } from 'react';

// 「デモ」の切替（⑥）。講師・転職先に見せるとき、画面から本物の API への通信を見本の答えに差し替える（lib/demo/demo-fetch.ts）。
// 既定は無し。端末に覚える（保存できない端末では、この画面を開いている間だけ有効）
export const DEMO_KEY = 'fitlog.demo';

let memory = false; // 保存できない端末のための手元の値
const listeners = new Set<() => void>();

export function readDemo(): boolean {
  try {
    return localStorage.getItem(DEMO_KEY) === '1';
  } catch {
    return memory;
  }
}

export function setDemo(on: boolean): void {
  memory = on;
  try {
    if (on) localStorage.setItem(DEMO_KEY, '1');
    else localStorage.removeItem(DEMO_KEY);
  } catch {
    // 保存できなくても、手元の値で切り替える
  }
  listeners.forEach((fn) => fn());
}

export function subscribeDemo(fn: () => void): () => void {
  return subscribe(fn);
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

// 書き出し時と最初の描画は「無し」にそろえ、そのあと端末の値に切り替わる
export function useDemo(): boolean {
  return useSyncExternalStore(subscribe, readDemo, () => false);
}
