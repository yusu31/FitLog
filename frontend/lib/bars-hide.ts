'use client';

import { useEffect } from 'react';

// ⑭-4（2A）: 下へスクロールすると上のヘッダーと下のタブが隠れ、上へ戻すと出る。X と同じ「指の動いた分だけ」動く。
// 隠れ具合は 0（全部見える）〜1（全部隠れる）の数字1つで、<html> の CSS 変数 --bars-hide に入れる。
// 数字を React の state にしない（スクロールのたびに画面を作り直さないため）。バーの側は globals.css の .bar-top / .bar-bottom が
// この変数から transform を決める。PC（1024px 以上）は CSS 側で動かさない。

/** 指（スクロール）がこの距離だけ動くと、0 から 1（または 1 から 0）まで変わる */
export const BARS_HIDE_RANGE_PX = 72;
/** 画面からはみ出す分がこれ未満の短い画面では隠さない（隠しても残りが見えるだけで、動きが邪魔になる） */
export const BARS_MIN_SCROLLABLE_PX = 160;

/**
 * 次の隠れ具合。
 * prev: 今の値（0〜1）／delta: 前回からのスクロール量（下へ＝正）／y: 今の位置／scrollable: ページの高さ − 画面の高さ
 * 一番上（y が 0 以下）では必ず全部見せる。短い画面では隠さない。
 */
export function nextBarsHide(prev: number, delta: number, y: number, scrollable: number): number {
  if (y <= 0 || scrollable < BARS_MIN_SCROLLABLE_PX) return 0;
  return Math.min(1, Math.max(0, prev + delta / BARS_HIDE_RANGE_PX));
}

const VAR = '--bars-hide';

// 画面の枠（AppShell）で1回だけ呼ぶ。resetKey が変わったら（別の画面へ移ったら）全部見せる。
// 「動きを減らす」設定のときは隠さない（動きそのものを出さない）
export function useHideBarsOnScroll(resetKey: string) {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let hide = 0;
    let last = Math.max(0, window.scrollY);
    const set = (v: number) => {
      if (v === hide) return;
      hide = v;
      root.style.setProperty(VAR, String(v));
    };
    set(0);
    if (reduced) return () => root.style.removeProperty(VAR);

    const onScroll = () => {
      const scrollable = root.scrollHeight - window.innerHeight;
      // iOS の「引っぱって戻る」で端をはみ出した位置は、端に丸めて数える（戻りの動きで誤って出し入れしない）
      const y = Math.min(Math.max(0, window.scrollY), Math.max(0, scrollable));
      const delta = y - last;
      last = y;
      set(nextBarsHide(hide, delta, y, scrollable));
    };
    // キーボードの Tab でバーの中の部品に着いたら、隠れていても見せる（見えない所にフォーカスが残らないように）。
    // 指・マウスで押したときのフォーカス（:focus-visible にならない）では見せない。見せると右下の ＋ が押している最中に
    // 上へ逃げて、扇が開かない（確認用 URL で見つけた 12/7）
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target;
      if (!(t instanceof Element) || !t.closest('[data-bar]')) return;
      let keyboard = true;
      try {
        keyboard = t.matches(':focus-visible');
      } catch {
        // :focus-visible を知らない環境では、従来どおり見せる
      }
      if (keyboard) set(0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('focusin', onFocusIn);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('focusin', onFocusIn);
      root.style.removeProperty(VAR);
    };
  }, [resetKey]);
}
