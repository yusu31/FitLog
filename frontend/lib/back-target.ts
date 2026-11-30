// 「＜」の戻り先を、来た所に合わせる（02-9 遷移の地図 N2・N3・N5／02-10 UIルール表 R-NAV-2）。
// 入口のリンクに ?back=home のように付け、行き先の画面が読む。静的書き出しなので状態はクエリで運ぶ。
// 任意の URL を受けると外のサイトへ飛ばされる（オープンリダイレクト）ので、決めた名前だけを受け、知らない値は既定の戻り先にする。
// tab: その画面へ戻る詳細画面で、下のタブのどれを選択中にするか（R-NAV-3）
export const BACK_TARGETS = {
  home: { href: '/home', label: 'ホームへ戻る', tab: '/home' },
  log: { href: '/log', label: '記録へ戻る', tab: '/log' },
  friends: { href: '/friends', label: '仲間へ戻る', tab: '/friends' },
  me: { href: '/me', label: '自分へ戻る', tab: '/me' },
  mePosts: { href: '/me/posts', label: '投稿へ戻る', tab: '/me' },
  meProfile: { href: '/me/profile', label: 'プロフィールへ戻る', tab: '/me' },
  notifications: { href: '/notifications', label: '通知へ戻る', tab: '/home' },
  settings: { href: '/settings', label: '設定へ戻る', tab: '/me' },
  group: { href: '/settings/group', label: 'グループへ戻る', tab: '/me' },
  account: { href: '/settings/account', label: 'アカウントへ戻る', tab: '/me' },
} as const;

export type BackKey = keyof typeof BACK_TARGETS;
export type TabHref = '/home' | '/log' | '/friends' | '/me';
export type Back = { href: string; label: string; tab: TabHref };

export function backTarget(value: string | null | undefined, allowed: readonly BackKey[], fallback: Back): Back {
  const key = allowed.find((k) => k === value);
  return key ? BACK_TARGETS[key] : fallback;
}

export const withBack = (href: string, key: BackKey): string => `${href}${href.includes('?') ? '&' : '?'}back=${key}`;

export const ALL_BACK_KEYS = Object.keys(BACK_TARGETS) as BackKey[];
