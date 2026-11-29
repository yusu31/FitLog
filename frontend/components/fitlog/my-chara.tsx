'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { Chara } from '@/components/fitlog/chara';
import { Sprite, type PoseKey } from '@/components/fitlog/sprite';
import { useGetMyAvatar } from '@/lib/api/generated';
import { normalizeChara } from '@/lib/chara';

// タップしたときに、ポーズを変えたままにする長さ（ms）
export const TAP_REACTION_MS = 900;

// 画面に立つ「自分のキャラ」（F-32）。保存した見た目（GET /avatar）で組み立てる。
// 読み込み前・読めなかったときは、既定の見た目と同じ Sprite（1枚絵）を出す（見た目が一瞬変わらず、失敗しても画面が崩れない）
// tappable: タップすると、ポーズが一瞬「ガッツポーズ」に変わって小さくはねる（02-9 ⑩）。飾りなので読み上げ・キーボードの対象にしない。
// 動きを減らす設定のときは、はねない（ポーズ変更だけ。globals.css の fl-hop）
export function MyChara({ pose, size, className, tappable = false }: { pose: PoseKey; size?: number; className?: string; tappable?: boolean }) {
  const avatar = useGetMyAvatar();
  const [reacting, setReacting] = useState(0); // タップのたびに増やす（はねるアニメを最初からやり直すため key に使う）
  const [active, setActive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const shown: PoseKey = active ? 'cheer' : pose;
  const inner =
    avatar.data?.status === 200 ? (
      <Chara settings={normalizeChara(avatar.data.data)} pose={shown} size={size} className={className} />
    ) : (
      <Sprite pose={shown} size={size} className={className} />
    );
  if (!tappable) return inner;

  const onTap = () => {
    setReacting((n) => n + 1);
    setActive(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setActive(false), TAP_REACTION_MS);
  };
  return (
    // 飾りなので button にはしない（キーボードで届く先を増やさない。押せることは見た目で誘わない遊び要素）
    <div aria-hidden="true" data-testid="tappable-chara" key={reacting} onClick={onTap} className={cn('shrink-0 cursor-pointer select-none', reacting > 0 && 'fl-hop')}>
      {inner}
    </div>
  );
}
