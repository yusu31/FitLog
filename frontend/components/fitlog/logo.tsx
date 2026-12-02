import { cn } from 'cn';

// FitLog のロゴ（02-10 C-07・Issue #575）。大小の2種類を、場所で使い分ける。
// - mark（既定）: 重りの断面＋金の再生ボタン。小さい所（ホーム画面・タブ・下タブ・小さな見出し）でもつぶれない。public/logo.svg と同じ絵
// - full: ダンベル全体（前の重りに再生ボタン・バー・後ろの重り）。大きいポスター（ログイン）用。public/logo-full.svg と同じ絵
// どちらも画面の中に直接描く（画像を取りにいかないので、オフラインでも出る）。色は docs/design.md の役割の色: 濃ティールの地・白・濃紺の輪郭・金の再生ボタン。
// withName を付けると右に「FitLog」の字を添える。印だけのときは aria-label で名前を付ける（読み上げ用）。
// big: 入口（ログイン・登録）の大きな字。同梱の Barlow Condensed の太い斜体で、名前を目立たせる（02-10 C-07・D-027・D-035）
const INK = '#1e2a3a';

export function Logo({
  size = 40,
  withName = false,
  big = false,
  variant = 'mark',
  className,
}: {
  size?: number;
  withName?: boolean;
  big?: boolean;
  variant?: 'mark' | 'full';
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)} data-testid="logo">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        role={withName ? undefined : 'img'}
        aria-label={withName ? undefined : 'FitLog'}
        aria-hidden={withName ? true : undefined}
        data-variant={variant}
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="#0e7f83" />
        {variant === 'full' ? (
          <>
            <rect x="34" y="29" width="22" height="6" rx="3" fill="#fff" stroke={INK} strokeWidth="2" />
            <rect x="50" y="18" width="8" height="28" rx="3" fill="#fff" stroke={INK} strokeWidth="2" />
            <rect x="36" y="23" width="6" height="18" rx="2.5" fill="#fff" stroke={INK} strokeWidth="2" />
            <circle cx="22" cy="32" r="16" fill="#fff" stroke={INK} strokeWidth="2.5" />
            <circle cx="22" cy="32" r="10.5" fill="#fff" stroke={INK} strokeWidth="2" />
            <path d="M19 25.5 L19 38.5 L29.5 32 Z" fill="#ffc21a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <circle cx="32" cy="32" r="24" fill="#fff" stroke={INK} strokeWidth="3" />
            <circle cx="32" cy="32" r="15.5" fill="#fff" stroke={INK} strokeWidth="2.5" />
            <path d="M27.5 23.5 L27.5 40.5 L42 32 Z" fill="#ffc21a" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          </>
        )}
      </svg>
      {withName && (
        <span data-testid="logo-name" className={big ? 'font-num text-[2.5rem] leading-none font-extrabold tracking-wide italic' : 'font-extrabold tracking-wider'}>
          FitLog
        </span>
      )}
    </span>
  );
}
