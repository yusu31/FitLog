import { cn } from 'cn';
import logoImage from './fitlog-logo.png';

// FitLog のロゴ（02-10 監査 ①・本人決定「本人の画像をできるだけそのまま使う」）。
// 本人が選んだ P1（金の再生ボタン入りの立体のダンベル）を、元の画像から切り出して地（緑の角丸）を外した透明の PNG。
// アプリの中では地なしで置く（明るい地・暗い地・写真の上のどれでも輪郭の濃紺が効く）。端末のホーム画面のアイコンだけは規格で地が要るので、
// public/icons/*.png（濃ティールの地＋同じ絵）を別に持つ。
// 画像は import して使う（ビルドで /_next/static/media に入り、Service Worker が先に保存するのでオフラインでも出る）。
// withName を付けると右に「FitLog」の字を添える。印だけのときは img の名前「FitLog」で読み上げる。
// big: 入口（ログイン・登録）の大きな字。同梱の Barlow Condensed の太い斜体で、名前を目立たせる（02-10 C-07・D-027・D-035）
const SRC = typeof logoImage === 'string' ? logoImage : logoImage.src;

export function Logo({
  size = 40,
  withName = false,
  big = false,
  className,
}: {
  size?: number;
  withName?: boolean;
  big?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)} data-testid="logo">
      {/* eslint-disable-next-line @next/next/no-img-element -- 静的書き出し（画像の最適化は使わない） */}
      <img
        src={SRC}
        width={size}
        height={size}
        alt={withName ? '' : 'FitLog'}
        aria-hidden={withName ? true : undefined}
        draggable={false}
        className="shrink-0 select-none"
      />
      {withName && (
        <span data-testid="logo-name" className={big ? 'font-num text-[2.5rem] leading-none font-extrabold tracking-wide italic' : 'font-extrabold tracking-wider'}>
          FitLog
        </span>
      )}
    </span>
  );
}
