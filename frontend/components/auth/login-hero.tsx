import { Avatar } from '@/components/fitlog/avatar';
import { Logo } from '@/components/fitlog/logo';
import { DEMO_FRIENDS } from '@/lib/demo-friends';

// ログイン画面の見出し（案 R＝D-023。02-10 C-06〜C-08）。左上にロゴ（登録と同じ部品・大きな字）、大見出し、仲間の見本のキャラの顔と名前。
// 背景の絵は LoginBackdrop が全面に敷く（差し替え式）。数字や見本の枠は置かない。サブの一言は置かない（D-026）
export function LoginHero() {
  return (
    <div data-testid="login-hero">
      <Logo size={44} withName big className="gap-3 [text-shadow:0_2px_6px_rgb(0_0_0/0.4)]" />
      <h1 className="mt-8 text-[2.25rem] leading-tight font-extrabold [text-shadow:0_2px_10px_rgb(0_0_0/0.5)] pc:text-5xl pc:leading-tight">
        今日の1回を、
        <br />
        <span className="text-gold">動画に</span>。
      </h1>
      {/* 仲間の見本（デモ仲間と同じ4人）。飾りなので読み上げない */}
      <ul aria-hidden="true" data-testid="login-friends" className="mt-6 flex gap-3">
        {DEMO_FRIENDS.map(({ item }) => (
          <li key={item.author.id} className="flex flex-col items-center gap-1">
            <Avatar avatar={item.author.avatar} size={44} className="ring-2 ring-white" />
            <span className="text-note font-extrabold [text-shadow:0_1px_4px_rgb(0_0_0/0.6)]">{item.author.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
