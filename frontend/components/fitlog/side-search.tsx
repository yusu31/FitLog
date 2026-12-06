'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { useListExercises } from '@/lib/api/generated';
import { searchSettings } from '@/lib/settings-search';

// PC の右列の一番上の検索窓（⑭-1・Issue #659）。探せるのは「種目」と「設定」の2つ（本人の決定。仲間・投稿は探さない）。
// 種目＝「種目を選ぶ」の検索と同じ探し方（名前に含む）。押すとその種目の記録を始める（/record?exercise=）。
// 設定＝設定の検索（lib/settings-search）と同じ。押すとその設定へ（別の画面、または設定の画面の見出し）。API は変えない
const MAX_EXERCISES = 5;
const normalize = (text: string) => text.trim().toLowerCase();

export function SideSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const q = normalize(query);
  const asked = q.length > 0;
  // 打ち始めてから種目の一覧を取る（種目を選ぶ画面とキャッシュを共有する）
  const exercises = useListExercises({ query: { enabled: asked } });
  const exerciseHits = asked && exercises.data?.status === 200 ? exercises.data.data.filter((e) => normalize(e.name).includes(q)).slice(0, MAX_EXERCISES) : [];
  const settingHits = asked ? searchSettings(query) : [];
  const empty = asked && !exercises.isPending && exerciseHits.length === 0 && settingHits.length === 0;

  // 窓の外を押したら結果を閉じる
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const done = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={boxRef} role="search" className="relative">
      <label className="flex h-11 items-center gap-2 rounded-full border-2 border-line bg-surface px-4 focus-within:border-teal-dark focus-within:ring-4 focus-within:ring-teal/30">
        <Search aria-hidden className="size-5 shrink-0 text-fg-subtle" />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') done();
          }}
          aria-label="種目・設定を探す"
          aria-controls={listId}
          placeholder="種目・設定を探す"
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent font-bold outline-none placeholder:font-medium placeholder:text-fg-subtle"
        />
      </label>
      <div id={listId} aria-live="polite">
        {open && asked && (
          <div className="absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-[60dvh] overflow-y-auto rounded-fl border-2 border-line bg-surface p-2 shadow-lg">
            {exerciseHits.length > 0 && (
              <section aria-label="種目">
                <h3 className="px-2 pt-1 pb-0.5 text-note font-extrabold text-fg-muted">種目</h3>
                <ul>
                  {exerciseHits.map((e) => (
                    <li key={e.id}>
                      <Link href={`/record?exercise=${encodeURIComponent(e.id)}`} onClick={done} className={rowClass}>
                        <span className="min-w-0 flex-1 truncate font-extrabold">{e.name}</span>
                        <span className="shrink-0 text-note font-bold text-fg-muted">記録をはじめる</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {settingHits.length > 0 && (
              <section aria-label="設定">
                <h3 className="px-2 pt-1 pb-0.5 text-note font-extrabold text-fg-muted">設定</h3>
                <ul>
                  {settingHits.map((s) => (
                    <li key={s.label}>
                      <Link href={s.href ?? `/settings/#${s.anchor ?? ''}`} onClick={done} className={rowClass}>
                        <span className="min-w-0 flex-1 truncate font-extrabold">{s.label}</span>
                        <span className="shrink-0 truncate text-note font-bold text-fg-muted">{s.hint}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {exercises.isPending && settingHits.length === 0 && <p className="px-2 py-1 text-note font-bold text-fg-muted">探しています…</p>}
            {empty && <p className="px-2 py-1 text-note font-bold text-fg-muted">見つかりませんでした。別の言葉で探してみてください</p>}
          </div>
        )}
      </div>
    </div>
  );
}

const rowClass = 'flex min-h-11 items-center gap-2 rounded-xl px-2 outline-none hover:bg-canvas focus-visible:ring-4 focus-visible:ring-teal/40';
