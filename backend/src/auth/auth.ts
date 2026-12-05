import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Db } from '../db/db.module.js';
import * as schema from '../db/schema.js';
import { createVideoStorage, type VideoStorage } from '../videos/video-storage.js';
import { deleteAccountData } from './account-deletion.js';
import { logFromBetterAuth } from './auth-log.js';
import { DEMO_BLOCKED_MESSAGE, isDemoBlocked } from './demo-guard.js';

const authLogger = new Logger('Auth');

const MAX_NAME_LENGTH = 30;

// 数え方は画面の maxLength（UTF-16 の長さ）と同じにそろえる
function assertValidName(name: string): void {
  const length = name.trim().length;
  if (length < 1 || length > MAX_NAME_LENGTH) {
    throw new APIError('BAD_REQUEST', { message: `表示名は1〜${MAX_NAME_LENGTH}文字にしてください` });
  }
}

// 追加で信頼する送り元（カンマ区切り）。https の「入口だけ」（https://xxxx.cloudfront.net）しか受け付けない。
// 道のり・http・ワイルドカード（*）は黙って捨てる（書き間違いで守りが広がらないように）。空・未設定なら何も足さない
export function parseExtraTrustedOrigins(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^https:\/\/[a-z0-9.-]+$/i.test(s));
}

// 認証の設定（docs/design.md 2章）。メール＋パスワードで登録・ログインし、Cookie でセッションを持つ。
// 受け付けるパスは /api/auth/*（sign-up/email・sign-in/email・sign-out・get-session ほか）。
export function createAuth(db: Db, storage: VideoStorage = createVideoStorage()) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error('BETTER_AUTH_SECRET が設定されていません（32文字以上の秘密の文字列。ローカルは .env.example を参照）');
  }
  // 本番で URL の設定を忘れると、Cookie に Secure が付かず、信頼する送信元も localhost になる。黙って既定に落とさず、起動を止める
  const baseURL = process.env.BETTER_AUTH_URL ?? (process.env.NODE_ENV === 'production' ? undefined : 'http://localhost:3000');
  if (!baseURL) {
    throw new Error('BETTER_AUTH_URL が設定されていません（本番は画面と同じサイトの URL。例: https://fitlog.example）');
  }
  return betterAuth({
    secret,
    // 画面と同じサイトで動かす（/api/* を CloudFront の下に置く）。Cookie は同じサイトにだけ付く
    baseURL,
    // 既定で信頼するのは baseURL だけ。確認用の入口（infra/preview.tf）からのログイン・書き込みも受け付けるため、足す分を環境変数で渡す
    trustedOrigins: parseExtraTrustedOrigins(process.env.EXTRA_TRUSTED_ORIGINS),
    basePath: '/api/auth',
    // usePlural: 表名を複数形（users・sessions・accounts・verifications）にする（docs/database-design.md）
    database: drizzleAdapter(db, { provider: 'pg', usePlural: true, schema }),
    // better-auth のログは、アプリのログ（JSON）に通し、SQL の引数などを出さない形にする（auth-log.ts）
    logger: { level: 'warn', log: (level, message, ...args) => logFromBetterAuth(authLogger, level, message, ...args) },
    // Origin 検査（別のサイトから Cookie 付きで送られた書き込みを断る）を、必ず有効にする。
    // 明示しないと better-auth は NODE_ENV=test のとき検査を飛ばし、テストが本番の守りを確かめられなくなる
    advanced: { disableOriginCheck: false },
    // 表示名は 1〜30 文字（画面の maxLength と同じ境界。画面を通さず API を直接呼ぶ人も止める）
    databaseHooks: {
      user: {
        create: {
          before: (user) => {
            assertValidName(user.name);
            return Promise.resolve();
          },
        },
        // 名前の変更（/update-user）でも、登録時と同じ境界を守る。name を含まない更新（アバターなど）は素通し
        update: {
          before: (user) => {
            if (user.name !== undefined) assertValidName(user.name);
            return Promise.resolve();
          },
        },
      },
    },
    // 退会（F2-b）。better-auth の /delete-user を使う。標準では「ログイン直後（1日以内）ならパスワード無しで消せる」ので、
    // 下の hooks で、必ずパスワードを求める（置き忘れた端末・Cookie の悪用で消されないように）
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          await deleteAccountData(db, storage, user.id);
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // デモ専用アカウントは、退会・パスワード・メールの変更を断る（DEMO_ACCOUNT_EMAIL 未設定なら何もしない）
        if (process.env.DEMO_ACCOUNT_EMAIL) {
          const session = await getSessionFromCtx(ctx).catch(() => null);
          if (isDemoBlocked(ctx.path, session?.user.email)) {
            throw new APIError('FORBIDDEN', { message: DEMO_BLOCKED_MESSAGE });
          }
        }
        if (ctx.path === '/delete-user') {
          const password = (ctx.body as { password?: unknown } | undefined)?.password;
          if (typeof password !== 'string' || password.length === 0) {
            throw new APIError('BAD_REQUEST', { message: '退会にはパスワードが必要です' });
          }
        }
      }),
    },
    emailAndPassword: {
      enabled: true,
      // 登録時のメール確認・パスワード再設定は作らない（docs/requirements.md「やらない」・判断ログ 01-7 決定5）
      requireEmailVerification: false,
      // 登録したらそのままログイン済みにする（S-02 から今日の画面へ移れるように）
      autoSignIn: true,
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
