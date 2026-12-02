'use client';

import { useState, type ReactNode } from 'react';

// ログインの舞台（02-10 C-06・見本 W3「打つときだけ暗幕が上がる」）。
// ふだんは写真が主役。入力欄に触れている間だけ、フォームの後ろを暗くして文字を読みやすくする。写真は上に残る。
// 02-10 監査 ③: 画面全体（fixed）に出していたので列の外の余白まで暗くなり、下から滑り上がる動きも不自然だった。
// → フォームの列の中だけ（absolute）・上の端はぼかし・動きはフェードにした
// 暗幕は飾り（読み上げない・押せない）。「動きを減らす」設定のときは動かさずに切り替える
export function LoginStage({ children }: { children: ReactNode }) {
  const [typing, setTyping] = useState(false);
  return (
    <div
      className="relative z-10 flex flex-1 flex-col pc:flex-none"
      onFocusCapture={(e) => setTyping(e.target instanceof HTMLInputElement)}
      onBlurCapture={(e) => {
        // 次の入力欄へ移るときは下げない
        if (!(e.relatedTarget instanceof HTMLInputElement)) setTyping(false);
      }}
    >
      {/* 暗幕はフォームの後ろだけ（上へ少しはみ出し、ぼかしでつなぐ） */}
      <div className="relative mt-auto pc:mt-0">
        <div
          aria-hidden="true"
          data-testid="login-curtain"
          data-typing={typing ? 'true' : 'false'}
          className="pointer-events-none absolute inset-x-0 -top-16 bottom-0 -z-0 bg-gradient-to-b from-black/0 via-black/65 to-black/75 opacity-0 transition-opacity duration-300 ease-out data-[typing=true]:opacity-100 motion-reduce:transition-none pc:hidden"
        />
        {children}
      </div>
    </div>
  );
}
