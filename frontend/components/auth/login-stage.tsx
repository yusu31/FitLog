'use client';

import { useState, type ReactNode } from 'react';

// ログインの舞台（02-10 C-06・見本 W3「打つときだけ暗幕が上がる」）。
// ふだんは写真が主役。入力欄に触れている間だけ、下から暗幕（黒70%）が上がって文字を読みやすくする。写真は上に残る。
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
      <div
        aria-hidden="true"
        data-testid="login-curtain"
        data-typing={typing ? 'true' : 'false'}
        className="pointer-events-none fixed inset-x-0 bottom-0 top-[34%] -z-0 translate-y-full bg-black/70 transition-transform duration-300 ease-out data-[typing=true]:translate-y-0 motion-reduce:transition-none pc:hidden"
      />
      {children}
    </div>
  );
}
