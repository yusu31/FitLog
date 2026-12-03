'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { STAMP_FLY_EVENT, type StampFlyDetail } from '@/lib/stamp-fly';

const FLY_MS = 560;

// 足跡でスタンプを付けたとき、その絵文字が「今日の記録」の帯のその人の顔へ飛んでとまる（見本 ③B）。
// 顔には data-person-id（人の ID）と data-face（飛び先の丸）を付けておく。飛ぶ絵は飾り（読み上げない）。
// 「動きを減らす」設定では飛ばさず、顔のところにすぐ出す。戻り値は、顔にとまった絵文字（人の ID → 絵文字）
export function useStampFly(rowRef: RefObject<HTMLElement | null>): Record<string, string> {
  const [badges, setBadges] = useState<Record<string, string>>({});
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const onFly = (e: Event) => {
      const { authorId, emoji, from } = (e as CustomEvent<StampFlyDetail>).detail;
      const face = rowRef.current?.querySelector<HTMLElement>(`[data-person-id="${CSS.escape(authorId)}"] [data-face]`);
      if (!face) return; // その人が帯にいない（今日の記録がない人への古い足跡）。飛ばない
      const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const land = () => {
        if (alive.current) setBadges((b) => ({ ...b, [authorId]: emoji }));
      };
      if (calm) {
        land();
        return;
      }
      const to = face.getBoundingClientRect();
      const flyer = document.createElement('span');
      flyer.setAttribute('aria-hidden', 'true');
      flyer.textContent = emoji;
      Object.assign(flyer.style, {
        position: 'fixed',
        left: `${from.x}px`,
        top: `${from.y}px`,
        zIndex: '60',
        fontSize: '20px',
        pointerEvents: 'none',
        transition: `transform ${FLY_MS}ms cubic-bezier(0.4, 0, 0.2, 1), opacity ${FLY_MS}ms`,
      });
      document.body.appendChild(flyer);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          flyer.style.transform = `translate(${to.left + to.width / 2 - from.x}px, ${to.top + to.height / 2 - from.y}px) scale(0.8)`;
        }),
      );
      const t = setTimeout(() => {
        flyer.remove();
        land();
        timers.delete(t);
      }, FLY_MS);
      timers.add(t);
    };
    window.addEventListener(STAMP_FLY_EVENT, onFly);
    return () => {
      alive.current = false;
      window.removeEventListener(STAMP_FLY_EVENT, onFly);
      timers.forEach(clearTimeout);
    };
  }, [rowRef]);

  return badges;
}
