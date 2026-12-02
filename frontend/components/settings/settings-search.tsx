'use client';

import { ChevronRight, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { buttonClass } from '@/components/fitlog/thick-button';
import { searchSettings } from '@/lib/settings-search';

// 設定の検索窓（02-10 C-09・Issue #573）。見出しの右の虫眼鏡で開く（S2）。ふだんは項目だけが見える。
// 範囲は設定画面の中だけ。項目名と別名（通知↔おしらせ・ダークモード 等）で絞り込み、押すと行き先へ（別の画面、またはこの画面の見出しへ）

export function SettingsSearchButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-label={open ? '設定の検索を閉じる' : '設定を探す'}
      aria-expanded={open}
      onClick={onToggle}
      className={buttonClass({ variant: 'icon' }, 'ml-auto')}
    >
      {open ? <X aria-hidden className="size-6" /> : <Search aria-hidden className="size-6" />}
    </button>
  );
}

export function SettingsSearchPanel({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const results = searchSettings(query);
  const asked = query.trim().length > 0;

  // 開いたらすぐ打てるように
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // この画面の中の見出しへ移る（開いた窓は閉じる。閉じたあとに画面が詰まるので、次の描画で移動する）
  function jumpTo(anchor: string) {
    onClose();
    requestAnimationFrame(() => {
      const el = document.getElementById(anchor);
      el?.scrollIntoView?.({ block: 'center' });
      if (el instanceof HTMLInputElement) el.focus();
    });
  }

  return (
    <section aria-label="設定の検索" role="search" className="space-y-2 px-4 pt-3">
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="設定を探す"
        aria-controls={listId}
        placeholder="例: 通知・パスワード・ダークモード"
        enterKeyHint="search"
        className="fl-slab h-12 w-full px-4 font-bold outline-none placeholder:font-medium placeholder:text-fg-subtle focus-visible:ring-4 focus-visible:ring-teal/40"
      />
      <div id={listId} aria-live="polite">
        {asked &&
          (results.length === 0 ? (
            <p className="px-1 text-note font-bold text-fg-muted">見つかりませんでした。別の言葉（「おしらせ」「アカウント」など）で探してみてください</p>
          ) : (
            <ul className="space-y-2">
              {results.map((e) => (
                <li key={e.label}>
                  {e.href ? (
                    <Link href={e.href} className={rowClass}>
                      <ResultBody label={e.label} hint={e.hint} />
                    </Link>
                  ) : (
                    <button type="button" onClick={() => jumpTo(e.anchor ?? '')} className={`${rowClass} w-full text-left`}>
                      <ResultBody label={e.label} hint={e.hint} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ))}
      </div>
    </section>
  );
}

const rowClass = 'fl-slab flex min-h-14 items-center gap-3 px-4 py-2 outline-none focus-visible:ring-4 focus-visible:ring-teal/40';

function ResultBody({ label, hint }: { label: string; hint: string }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-extrabold">{label}</span>
        <span className="block truncate text-note font-bold text-fg-muted">{hint}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-fg-subtle" />
    </>
  );
}
