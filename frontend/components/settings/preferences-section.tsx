'use client';

import Link from 'next/link';
import { withBack } from '@/lib/back-target';
import { InfoTip } from '@/components/fitlog/info-tip';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { FIRST_TAB_OPTIONS, NOTIFY_OPTIONS, REMINDER_HOURS, savePrefs } from '@/lib/preferences';
import { WEIGHT_UNITS } from '@/lib/unit';
import { usePreferences } from '@/lib/use-preferences';

const REVISION = process.env.NEXT_PUBLIC_APP_REVISION ?? 'dev';

// 設定の「表示」（最初のタブ・単位）「通知」「動画」「規約・版」。端末に保存する（サーバーには送らない）
export function PreferencesSection() {
  const prefs = usePreferences();
  return (
    <>
      <section aria-labelledby="prefs-display" className="space-y-3">
        <h2 id="prefs-display" className="text-note font-bold tracking-widest text-fg-subtle">
          表示
        </h2>
        <div className="fl-slab space-y-3 px-4 py-3">
          <div className="space-y-2">
            <p className="font-bold">最初に開くタブ</p>
            <Segmented
              legend="最初に開くタブ"
              options={FIRST_TAB_OPTIONS}
              value={prefs.firstTab}
              onChange={(firstTab) => savePrefs({ ...prefs, firstTab })}
            />
          </div>
          <div className="space-y-2">
            <InfoTip label="重さの単位の説明" heading={<p className="text-base font-bold text-fg">重さの単位</p>}>
              表示だけが変わります。記録は kg のまま保存します（lb は 5lb 刻みで入れます）
            </InfoTip>
            <Segmented
              legend="重さの単位"
              options={WEIGHT_UNITS.map((u) => ({ value: u, label: u }))}
              value={prefs.unit}
              onChange={(unit) => savePrefs({ ...prefs, unit })}
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="prefs-notify" className="space-y-2">
        <h2 id="prefs-notify" className="text-note font-bold tracking-widest text-fg-subtle">
          通知
        </h2>
        {/* 02-10 C-16: スマホへの通知（Web Push）はまだ無い。スイッチが効くのはアプリの中のおしらせだけだと、いつも見える所に書く。「準備中」の語は使わない（U14） */}
        <p data-testid="notify-scope" className="px-1 text-note font-bold text-fg-muted [word-break:auto-phrase]">
          いまはアプリの中のおしらせだけです。スマホには、まだ届きません
        </p>
        <ul className="fl-slab divide-y divide-line px-4">
          {NOTIFY_OPTIONS.map(({ kind, label }) => (
            <li key={kind} className="flex min-h-14 items-center justify-between gap-3">
              <span className="min-w-0 font-bold [overflow-wrap:anywhere] [word-break:auto-phrase]">{label}</span>
              <Switch label={label} checked={prefs.notify[kind]} onChange={(on) => savePrefs({ ...prefs, notify: { ...prefs.notify, [kind]: on } })} />
            </li>
          ))}
        </ul>
        <div className="fl-slab space-y-2 px-4 py-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="min-w-0 font-bold [overflow-wrap:anywhere] [word-break:auto-phrase]">記録していない日に誘う</span>
            <Switch label="記録していない日に誘う" checked={prefs.reminderOn} onChange={(on) => savePrefs({ ...prefs, reminderOn: on })} />
          </div>
          <div className="space-y-2">
            <p className="font-bold">誘う時刻</p>
            <Segmented
              legend="誘う時刻"
              options={REMINDER_HOURS.map((h) => ({ value: String(h), label: `${h}時` }))}
              value={String(prefs.reminderHour)}
              disabled={!prefs.reminderOn}
              onChange={(h) => savePrefs({ ...prefs, reminderHour: Number(h) })}
            />
          </div>
          <InfoTip label="お誘いの説明" heading={<p className="text-fg-muted">スマホへの通知はこれから作ります</p>}>
            届くようになったとき、1日1回・この時刻に（その日に記録が無いときだけ）お誘いします
          </InfoTip>
        </div>
      </section>

      <section aria-labelledby="prefs-video" className="space-y-2">
        <h2 id="prefs-video" className="text-note font-bold tracking-widest text-fg-subtle">
          動画
        </h2>
        <div className="fl-slab px-4 py-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="font-bold">動画を自動で再生する</span>
            <Switch label="動画を自動で再生する" checked={prefs.autoplayVideo} onChange={(on) => savePrefs({ ...prefs, autoplayVideo: on })} />
          </div>
          <p className="mt-1 text-note text-fg-muted">音なしで流れます。通信量が増えます</p>
        </div>
      </section>

      <section aria-labelledby="prefs-about" className="space-y-2">
        <h2 id="prefs-about" className="text-note font-bold tracking-widest text-fg-subtle">
          このアプリについて
        </h2>
        <ul className="fl-slab divide-y divide-line px-4">
          <li>
            <Link href={withBack('/terms', 'settings')} className="flex min-h-14 items-center font-bold outline-none focus-visible:ring-4 focus-visible:ring-teal/40">
              利用規約
            </Link>
          </li>
          <li>
            <Link href={withBack('/privacy', 'settings')} className="flex min-h-14 items-center font-bold outline-none focus-visible:ring-4 focus-visible:ring-teal/40">
              プライバシー
            </Link>
          </li>
          <li className="flex min-h-14 items-center justify-between">
            <span className="font-bold">版</span>
            <span className="fl-num text-fg-muted">{REVISION}</span>
          </li>
        </ul>
      </section>
    </>
  );
}
