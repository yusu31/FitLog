'use client';

import { Check, Moon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { Avatar } from '@/components/fitlog/avatar';
import { useGetCurrentGroup, type MemberToday } from '@/lib/api/generated';
import { STAMP_FLY_EVENT, type StampFlyDetail } from '@/lib/stamp-fly';

// 足跡の上の「人の列」（見本 ③B）。今日だれが記録したかが顔の輪で一目で分かる。
// 輪の形: 記録あり＝金の実線＋✓／おやすみ＝紫の実線＋月／まだ＝点線の灰色（色だけに頼らない）。順位・連続日数は出さない（要件）。
// スタンプを付けると、その絵文字がこの列のその人の顔へ飛んでとまる
const STATE = {
  workout: { text: '記録あり', ring: 'border-gold' },
  run: { text: '記録あり', ring: 'border-gold' },
  rest: { text: 'おやすみ', ring: 'border-grape' },
  none: { text: 'まだ', ring: 'border-dashed border-line-dark' },
} as const satisfies Record<MemberToday, { text: string; ring: string }>;

const FLY_MS = 560;

export function PeopleRow() {
  const group = useGetCurrentGroup();
  const rowRef = useRef<HTMLUListElement>(null);
  const [badges, setBadges] = useState<Record<string, string>>({});

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const onFly = (e: Event) => {
      const { authorId, emoji, from } = (e as CustomEvent<StampFlyDetail>).detail;
      const face = rowRef.current?.querySelector<HTMLElement>(`[data-person-id="${CSS.escape(authorId)}"] [data-face]`);
      const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const land = () => setBadges((b) => ({ ...b, [authorId]: emoji }));
      if (!face || calm) {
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
      window.removeEventListener(STAMP_FLY_EVENT, onFly);
      timers.forEach(clearTimeout);
    };
  }, []);

  const members = group.data?.status === 200 ? group.data.data.members : [];
  if (members.length < 2) return null;
  return (
    // 横にあふれたらスクロール。スクロールできる領域はキーボードでも触れるよう tabIndex を付ける
    <ul aria-label="仲間の今日" tabIndex={0} data-testid="people-row" className="flex gap-3 overflow-x-auto px-1 pb-1 outline-none focus-visible:ring-4 focus-visible:ring-teal/40">
      {members.map((m) => {
        const st = STATE[m.today];
        return (
          <li key={m.id} data-person-id={m.id} aria-label={`${m.name} ${st.text}`} className="relative flex w-14 shrink-0 flex-col items-center gap-0.5">
            <span data-face aria-hidden className={cn('relative rounded-full border-[3px] p-0.5', st.ring)}>
              <Avatar avatar={m.avatar} seedId={m.id} size={40} />
              {(m.today === 'workout' || m.today === 'run') && (
                <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-gold text-fg">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              )}
              {m.today === 'rest' && (
                <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-grape text-white">
                  <Moon className="size-3" />
                </span>
              )}
            </span>
            <span aria-hidden className="w-full truncate text-center text-note font-extrabold">
              {m.name}
            </span>
            {badges[m.id] && (
              <span aria-hidden data-testid="people-badge" className="absolute top-0 right-0 rounded-full bg-surface px-0.5 text-sm shadow-sm">
                {badges[m.id]}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
