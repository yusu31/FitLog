import { Avatar } from '@/components/fitlog/avatar';
import { Logo } from '@/components/fitlog/logo';
import { DEMO_FRIENDS } from '@/lib/demo-friends';

// ログイン画面の見出し（案 R＝D-023。02-10 C-06〜C-08）。02-10 C-06（見本 L8）: 写真の上に巨大な「FitLog」の斜体文字（Log は金）のポスター。
// ダンベル全体のロゴ（full）を上に置き、大見出しは小さく残す。仲間の見本のキャラの顔と名前。
// 背景の絵は LoginBackdrop が全面に敷く（差し替え式）。数字や見本の枠は置かない。サブの一言は置かない（D-026）
export function LoginHero() {
  return (
    <div data-testid="login-hero">
      <Logo size={64} variant="full" />
      {/* 巨大な字は飾り（読み上げはロゴの img「FitLog」が担う）。字の大きさは画面の幅に合わせて 72〜112px */}
      <p
        aria-hidden="true"
        data-testid="logo-name"
        className="font-num mt-4 -ml-1 text-[clamp(4.5rem,26vw,7rem)] leading-[0.82] font-extrabold tracking-tight text-white/95 italic [text-shadow:0_5px_0_rgb(0_0_0/0.25)]"
      >
        Fit
        <br />
        <span className="text-gold">Log</span>
      </p>
      <h1 className="mt-5 text-page-title leading-tight font-extrabold [text-shadow:0_2px_10px_rgb(0_0_0/0.5)]">
        今日の1回を、
        <br />
        <span className="text-gold">動画に</span>。
      </h1>
      {/* 仲間の見本（デモ仲間と同じ4人）。飾りなので読み上げない */}
      <ul aria-hidden="true" data-testid="login-friends" className="mt-4 flex gap-3">
        {DEMO_FRIENDS.map(({ item }) => (
          <li key={item.author.id} className="flex flex-col items-center gap-1">
            <Avatar avatar={item.author.avatar} seedId={item.author.id} size={44} className="ring-2 ring-white" />
            <span className="text-note font-extrabold [text-shadow:0_1px_4px_rgb(0_0_0/0.6)]">{item.author.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
