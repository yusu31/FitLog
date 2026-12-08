import type { ReactNode } from 'react';
import { MyChara } from '@/components/fitlog/my-chara';
import type { PoseKey } from '@/components/fitlog/sprite';

// 筋トレ・ランの全画面の見出し（M4）。左に × ・真ん中にタイトル（h1）・右に自分のキャラ（72px・動く）。
// 2つの画面を同じ形にそろえる部品。景色の帯は置かず、縦を最小にする（START などの主ボタンを上に保つ）
// extra: キャラの横に重ねる飾り（筋トレの「+1」）。キャラの枠を基準に置く
export function ScreenHeader({
  closer,
  title,
  pose,
  extra,
}: {
  closer: ReactNode;
  title: string;
  pose: PoseKey;
  extra?: ReactNode;
}) {
  return (
    <header data-testid="screen-header" className="grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-1 px-2 pt-3">
      <div>{closer}</div>
      {/* 狭い画面でも種目名が切れないよう、語の途中でも折り返す（02-10 E-026） */}
      <h1 className="min-w-0 text-center text-page-title leading-tight font-extrabold [overflow-wrap:anywhere] max-[239px]:text-2xl">{title}</h1>
      <div className="relative">
        <MyChara pose={pose} size={72} />
        {extra}
      </div>
    </header>
  );
}
