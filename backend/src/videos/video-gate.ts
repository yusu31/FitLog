// 仲間の動画を見る条件（案B・Issue #220 → #681）。直近7日に、自分の動画が1本以上あること。
// 動画の見える期限（visible_until）は撮った時刻＋7日なので、期限がまだ来ていない動画があれば、直近7日に撮ったことになる。
// 期限ちょうど以後は数えない（仲間の動画の期限と同じ「以後は見せない」）
export function hasShotRecently(now: Date, myVisibleUntils: readonly Date[]): boolean {
  return myVisibleUntils.some((until) => until.getTime() > now.getTime());
}
