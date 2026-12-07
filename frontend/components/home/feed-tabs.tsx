'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from 'cn';
import { HOME_MESSAGES } from '@/lib/messages';

type TabKey = 'timeline' | 'media';
const TABS: { key: TabKey; label: string }[] = [
  { key: 'timeline', label: HOME_MESSAGES.tabTimeline },
  { key: 'media', label: HOME_MESSAGES.tabMedia },
];

// ホームの足跡の上のタブ「タイムライン／メディア」（⑭-5・1A）。選ばれた側の中身だけを出す（開いていない側は通信もしない）。
// 下線は、選ばれた側へ滑って移る。「動きを減らす」設定では滑らず、すぐ切り替わる。矢印キー・Home・End でも切り替えられる（WAI-ARIA の tabs）
export function FeedTabs({ timeline, media }: { timeline: ReactNode; media: ReactNode }) {
  const [tab, setTab] = useState<TabKey>('timeline');
  const base = useId();
  const refs = useRef<Record<TabKey, HTMLButtonElement | null>>({ timeline: null, media: null });
  const index = TABS.findIndex((t) => t.key === tab);
  const tabId = (key: TabKey) => `${base}-tab-${key}`;

  const onKeyDown = (e: KeyboardEvent) => {
    const next = e.key === 'ArrowRight' ? Math.min(index + 1, TABS.length - 1) : e.key === 'ArrowLeft' ? Math.max(index - 1, 0) : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next].key);
    refs.current[TABS[next].key]?.focus();
  };

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label={HOME_MESSAGES.tabsLabel} className="relative flex border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[t.key] = el;
            }}
            id={tabId(t.key)}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            aria-controls={`${base}-panel`}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => setTab(t.key)}
            onKeyDown={onKeyDown}
            className={cn(
              'min-h-11 flex-1 rounded-t-fl text-base font-extrabold outline-none focus-visible:ring-4 focus-visible:ring-teal/40',
              tab === t.key ? 'text-fg' : 'text-fg-muted',
            )}
          >
            {t.label}
          </button>
        ))}
        <span
          aria-hidden
          data-testid="feed-tabs-underline"
          className="absolute bottom-0 left-0 h-[3px] w-1/2 rounded-full bg-teal transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(${index * 100}%)` }}
        />
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={tabId(tab)}>
        {tab === 'timeline' ? timeline : media}
      </div>
    </div>
  );
}
