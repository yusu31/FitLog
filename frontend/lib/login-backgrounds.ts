// ログイン画面の背景の絵（差し替え式。Issue #473・#485）。1つの絵＝1つの「場面」。場面は順に切り替わる。
// 絵を足す手順: ① public/login-bg/ に画像（WebP・縦長 9:16）を置く ② 下の配列に { src: '/login-bg/名前.webp' } を足す。
// 動かす（コマ撮り）ときは frames にコマ画像を順に並べる: { src: '/login-bg/a_0.webp', frames: ['/login-bg/a_0.webp', '/login-bg/a_1.webp', '/login-bg/a_2.webp'], ms: 400, loops: 3 }
//   → コマを ms ごとに切り替えて loops 回くり返し、次の場面へフェードで移る。frames が無い（1枚）の場面は、止まったまま STILL_HOLD_MS 見せて次へ。最後の場面のあとは最初に戻る
// 配列が空・画像が読めないときは、今までの「ティールの帯＋縞」のままになる。position は絵の見せたい場所（CSS の background-position。省略時は中央）
//   holds＝コマごとの長さ（ms。山場のコマを長く見せる。省略したコマは ms）。pingPong＝true なら 1→…→最後→…→2 と往復して動きをなめらかにつなぐ（最後→最初の飛びを避ける）
export type LoginBackground = {
  src: string;
  position?: string;
  frames?: readonly string[];
  ms?: number;
  loops?: number;
  holds?: readonly number[];
  pingPong?: boolean;
};

export const DEFAULT_FRAME_MS = 400;
export const DEFAULT_LOOPS = 3;
export const STILL_HOLD_MS = 4000;
// 場面の切り替えのフェード（出る・消えるそれぞれ）
export const SCENE_FADE_MS = 700;

// 場面のコマ画像（frames が無い・空なら src の1枚）
export function sceneFrames(bg: LoginBackground): readonly string[] {
  return bg.frames && bg.frames.length > 0 ? bg.frames : [bg.src];
}

// 1周で見せるコマの番号の並び。往復なら 0,1,2,3,4,3,2,1（最後と最初は1回ずつ）
export function playOrder(count: number, pingPong = false): number[] {
  const forward = Array.from({ length: Math.max(count, 0) }, (_, i) => i);
  if (!pingPong || count <= 2) return forward;
  return [...forward, ...forward.slice(1, -1).reverse()];
}

// そのコマを見せる長さ（ms）。holds があればそれ、無ければ ms（さらに無ければ既定）
export function frameHold(bg: LoginBackground, frameIndex: number): number {
  return bg.holds?.[frameIndex] ?? bg.ms ?? DEFAULT_FRAME_MS;
}

// 場面を見せる長さ（ms）。コマがあるなら『1周の長さ × くり返し』、1枚なら STILL_HOLD_MS
export function sceneHoldMs(bg: LoginBackground): number {
  const frames = sceneFrames(bg);
  if (frames.length <= 1) return STILL_HOLD_MS;
  const cycle = playOrder(frames.length, bg.pingPong).reduce((sum, i) => sum + frameHold(bg, i), 0);
  return cycle * (bg.loops ?? DEFAULT_LOOPS);
}

// 次の場面の番号（最後のあとは最初に戻る）
export function nextScene(index: number, count: number): number {
  return count <= 0 ? 0 : (index + 1) % count;
}

// 5場面（Issue #494）。どれも『動画を撮る → 称賛が届く／仲間と楽しむ』の流れ。コマの最後（⑤）が山場なので長く見せ、往復で動きをつなぐ。
// ダンスは④で人が1人抜けていたため、①②③⑤の4コマにしている（ファイル名の番号は元の5コマの番号）
const frames = (key: string, numbers: readonly number[]) => numbers.map((n) => `/login-bg/${key}-${n}.webp`);
const scene = (key: string, numbers: readonly number[], holds: readonly number[]): LoginBackground => ({
  src: `/login-bg/${key}-${numbers[0]}.webp`,
  frames: frames(key, numbers),
  holds,
  pingPong: true,
  loops: 2,
});

export const LOGIN_BACKGROUNDS: readonly LoginBackground[] = [
  scene('stretch', [1, 2, 3, 4, 5], [500, 500, 500, 700, 1400]),
  scene('gym', [1, 2, 3, 4, 5], [500, 500, 500, 700, 1400]),
  scene('dance', [1, 2, 3, 5], [500, 500, 600, 1400]),
  scene('beach', [1, 2, 3, 4, 5], [500, 500, 500, 700, 1400]),
  scene('run', [1, 2, 3, 4, 5], [500, 500, 500, 700, 1400]),
];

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
