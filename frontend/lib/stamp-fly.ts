// スタンプを付けたとき、その絵文字が足跡の上の「人の列」のその人の顔へ飛ぶ（見本 ③B）。
// 足跡のカードと人の列は離れているので、画面の中の合図（イベント）でつなぐ。押した場所の画面上の位置も一緒に渡す
export const STAMP_FLY_EVENT = 'fl-stamp-fly';

export type StampFlyDetail = { authorId: string; emoji: string; from: { x: number; y: number } };

export function announceStampFly(detail: StampFlyDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<StampFlyDetail>(STAMP_FLY_EVENT, { detail }));
}
