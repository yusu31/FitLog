'use client';

import { buttonClass } from '@/components/fitlog/thick-button';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { AppShell } from '@/components/fitlog/app-shell';
import { CREDIT_PARTS, CREDIT_SOURCE_URL, OTHER_CREDITS } from '@/lib/credits-data';
import { useRequireSession } from '@/lib/use-require-session';

// S-34 クレジット（docs/screen-design.md 1章・F-33）。キャラ素材（LPC）のライセンスが作者表示を求めるため、
// キャラを出すなら必ず置く。作者・ライセンス・配布元の URL・加工した旨を載せる
export function CreditsView() {
  useRequireSession();
  return (
    <AppShell tab="/me">
      <header className="flex items-center gap-1 px-2 pt-3">
        <Link
          href="/settings"
          aria-label="設定へ戻る"
          className={buttonClass({ variant: 'icon' }, '[&_svg]:size-7')}
        >
          <ChevronLeft aria-hidden className="size-7" />
        </Link>
        <h1 className="min-w-0 text-page-title font-extrabold [overflow-wrap:anywhere]">クレジット</h1>
      </header>

      <div className="space-y-5 px-4 pt-3 pb-10">
        <section aria-labelledby="credits-chara" className="fl-slab space-y-2 px-4 py-3">
          <h2 id="credits-chara" className="font-extrabold">
            キャラクターの素材
          </h2>
          <p className="text-sm leading-relaxed">
            アプリの中のドット絵のキャラは、Liberated Pixel Cup（LPC）の素材で作っています。配布元:{' '}
            <a href={CREDIT_SOURCE_URL} target="_blank" rel="noopener noreferrer" className="font-bold break-all text-brand underline">
              Universal LPC Spritesheet Character Generator
            </a>
          </p>
          <p className="text-sm leading-relaxed">
            各部品は複数のライセンスから選べるため、作者の表示だけが条件のもの（OGA-BY 3.0・CC-BY 4.0・CC0）を選んで使っています。
            この素材から、色（ティール・紺・白・茶）の塗り替え、コマの切り出し、小物（ダンベル・星・クッション・マグ・ハート・太陽・後光・メダル）の描き足しをしました。
          </p>
        </section>

        <section aria-labelledby="credits-parts">
          <h2 id="credits-parts" className="pb-2 text-note font-bold tracking-widest text-fg-subtle">
            部品ごとの作者とライセンス
          </h2>
          <ul className="space-y-2">
            {CREDIT_PARTS.map((p) => (
              <li key={p.part} className="fl-slab px-4 py-2.5">
                <p className="text-sm font-extrabold break-all">{p.part}</p>
                <p className="text-note font-bold text-brand">{p.license}</p>
                <p className="text-note leading-relaxed text-fg-muted">{p.authors}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* キャラ以外の素材（02-10 G-05）。上の部品の一覧（ul）と分けるため dl で並べる */}
        <section aria-labelledby="credits-other" className="space-y-2">
          <h2 id="credits-other" className="pb-2 text-note font-bold tracking-widest text-fg-subtle">
            そのほかの素材
          </h2>
          <dl className="space-y-2">
            {OTHER_CREDITS.map((c) => (
              <div key={c.what} className="fl-slab px-4 py-2.5">
                <dt className="text-sm font-extrabold">{c.what}</dt>
                <dd className="text-note leading-relaxed">
                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="font-bold break-all text-brand underline">
                    {c.source}
                  </a>
                </dd>
                <dd className="text-note font-bold text-fg-muted">{c.license}</dd>
              </div>
            ))}
          </dl>
          <p className="fl-slab px-4 py-2.5 text-note leading-relaxed [word-break:auto-phrase]">
            運動場の背景は、このアプリのために描いたドット絵です。ログイン画面の背景は、作者が画像生成 AI で作った絵です。
          </p>
        </section>
      </div>
    </AppShell>
  );
}
