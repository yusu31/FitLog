// 動画が仲間に見える期限（F-13）。撮った時刻（記録の recordedAt）から7日後ちょうど。
// 期限ちょうど以後は仲間に見せない（本人は期限に関係なく見られる）。以前は記録の週の日曜 24:00 JST だったが、
// 月曜に仲間の動画がほぼ消えるのを避けるため、週の区切りを持たない7日にした（Issue #681）
export const VISIBLE_DAYS = 7;

export function visibleUntilOf(recordedAt: Date): Date {
  return new Date(recordedAt.getTime() + VISIBLE_DAYS * 24 * 60 * 60 * 1000);
}
