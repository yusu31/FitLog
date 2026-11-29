// ログイン画面の背景の絵（差し替え式。Issue #473・#485）。1つの絵＝1つの「場面」。場面は順に切り替わる。
// 絵を足す手順: ① public/login-bg/ に画像（WebP・縦長 9:16）を置く ② 下の配列に { src: '/login-bg/名前.webp' } を足す。
// 動かす（コマ撮り）ときは frames にコマ画像を順に並べる: { src: '/login-bg/a_0.webp', frames: ['/login-bg/a_0.webp', '/login-bg/a_1.webp', '/login-bg/a_2.webp'], ms: 400, loops: 3 }
//   → コマを ms ごとに切り替えて loops 回くり返し、次の場面へフェードで移る。frames が無い（1枚）の場面は、止まったまま STILL_HOLD_MS 見せて次へ。最後の場面のあとは最初に戻る
// 配列が空・画像が読めないときは、今までの「ティールの帯＋縞」のままになる。position は絵の見せたい場所（CSS の background-position。省略時は中央）
export type LoginBackground = { src: string; position?: string; frames?: readonly string[]; ms?: number; loops?: number };

export const DEFAULT_FRAME_MS = 400;
export const DEFAULT_LOOPS = 3;
export const STILL_HOLD_MS = 4000;
// 場面の切り替えのフェード（出る・消えるそれぞれ）
export const SCENE_FADE_MS = 700;

// 場面のコマ画像（frames が無い・空なら src の1枚）
export function sceneFrames(bg: LoginBackground): readonly string[] {
  return bg.frames && bg.frames.length > 0 ? bg.frames : [bg.src];
}

// 場面を見せる長さ（ms）。コマがあるなら『コマ数 × くり返し × 1コマの長さ』、1枚なら STILL_HOLD_MS
export function sceneHoldMs(bg: LoginBackground): number {
  const frames = sceneFrames(bg);
  if (frames.length <= 1) return STILL_HOLD_MS;
  return frames.length * (bg.loops ?? DEFAULT_LOOPS) * (bg.ms ?? DEFAULT_FRAME_MS);
}

// 次の場面の番号（最後のあとは最初に戻る）
export function nextScene(index: number, count: number): number {
  return count <= 0 ? 0 : (index + 1) % count;
}

export const LOGIN_BACKGROUNDS: readonly LoginBackground[] = [];

// 覚えておく場所（この端末で前回出した絵の番号）
export const LOGIN_BG_KEY = 'fitlog-login-bg';

// 出す絵の番号を決める。?bg=番号 があればそれに固定（E2E・監査・撮影用）。無ければ前回と違う絵をランダムに選ぶ。空なら null
export function pickBackground(count: number, previous: number | null, fixed: string | null, random: () => number = Math.random): number | null {
  if (count <= 0) return null;
  if (fixed !== null && /^\d+$/.test(fixed)) {
    const n = Number(fixed);
    if (n < count) return n;
  }
  if (count === 1) return 0;
  // 前回の番号を除いた中から選ぶ（続けて同じ絵にしない）
  const candidates = Array.from({ length: count }, (_, i) => i).filter((i) => i !== previous);
  return candidates[Math.min(Math.floor(random() * candidates.length), candidates.length - 1)];
}
