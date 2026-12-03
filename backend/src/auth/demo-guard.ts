// デモ専用アカウントの保護（フェーズ6）。ログイン画面の「デモアカウントで試す」で、だれでも同じ口座に入れるため、
// その口座の退会・パスワード・メールの変更だけを断る（ほかの操作は普通のアカウントと同じ）。
// 口座のメールは環境変数 DEMO_ACCOUNT_EMAIL で渡す。未設定なら何も断らない（本番に設定するのは本人が決めてから）。

// better-auth のパス。変更すると他人（次にデモを触る人）が入れなくなる・口座が消える操作だけ
const BLOCKED_PATHS: ReadonlySet<string> = new Set(['/delete-user', '/change-password', '/change-email', '/set-password']);

export const DEMO_BLOCKED_MESSAGE = 'デモアカウントでは、この操作はできません';

export function isDemoBlocked(path: string, userEmail: string | undefined, demoEmail: string | undefined = process.env.DEMO_ACCOUNT_EMAIL): boolean {
  if (!demoEmail || !userEmail) return false;
  if (!BLOCKED_PATHS.has(path)) return false;
  return userEmail.trim().toLowerCase() === demoEmail.trim().toLowerCase();
}
