'use client';

import { useEffect, useState } from 'react';
import {
  LOGIN_BACKGROUNDS,
  LOGIN_BG_KEY,
  SCENE_FADE_MS,
  frameHold,
  nextScene,
  pickBackground,
  playOrder,
  sceneFrames,
  sceneHoldMs,
  type LoginBackground,
} from '@/lib/login-backgrounds';
import { usePrefersReducedMotion } from '@/lib/use-browser-state';

// 画像をまとめて読み込む。全部読めたら onDone(true)、1枚でも失敗したら onDone(false)。返す関数で読み込みの結果を捨てる
function preload(urls: readonly string[], onDone: (ok: boolean) => void): () => void {
  let live = true;
  let left = urls.length;
  for (const url of urls) {
    const img = new Image();
    img.onload = () => {
      left -= 1;
      if (live && left === 0) onDone(true);
    };
    img.onerror = () => {
      if (live) onDone(false);
      live = false;
    };
    img.src = url;
  }
  return () => {
    live = false;
  };
}

// ログイン画面の上の背景。静的書き出しなので、絵の選択はブラウザ側（onMount）で行う。
// 絵は「場面」。場面のコマを数回くり返し動かしたあと、フェードで次の場面へ移る（Issue #485）。
// 選ぶまで・絵が無いとき・読めないときは、ティールの単色（呼ぶ側の縞）のまま。
// ?bg=番号 のときはその場面に固定（動かすが、切り替えない。E2E・監査・撮影用）。
// 「動きを減らす」設定のときは、1コマ目で止めて切り替えもしない。
// 文字の読みやすさのため、絵の上には必ず暗いグラデーションを重ねる（色のコントラスト）
// 02-10 監査 ⑤: ドットの拡大（image-rendering: pixelated）はやめた。絵は AI 生成の JPEG で格子がそろっておらず（4.0〜4.75px でばらつく）、
// 半端な倍率で角を立てると、ドットの大きさが不ぞろいに見えて「画質の悪い画像」になっていたため。滑らかな拡大・縮小で表示する
export function LoginBackdrop({ backgrounds = LOGIN_BACKGROUNDS }: { backgrounds?: readonly LoginBackground[] }) {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState<number | null>(null);
  const [fixed, setFixed] = useState(false);
  const [shown, setShown] = useState<LoginBackground | null>(null);
  const [step, setStep] = useState(0); // 再生の順番の何番目か（往復なら 0,1,2,3,4,3,2,1,0…）
  const [visible, setVisible] = useState(false);

  // 1) 開いたとき、最初の場面を決める（前回と違う場面。?bg=番号 なら固定）
  useEffect(() => {
    let previous: number | null = null;
    try {
      const saved = localStorage.getItem(LOGIN_BG_KEY);
      if (saved !== null && /^\d+$/.test(saved)) previous = Number(saved);
    } catch {
      // 覚えられない端末では、毎回ランダム
    }
    const query = new URLSearchParams(window.location.search).get('bg');
    const start = pickBackground(backgrounds.length, previous, query);
    if (start === null) return;
    try {
      localStorage.setItem(LOGIN_BG_KEY, String(start));
    } catch {
      // 保存できなくても絵は出す
    }
    // effect の中で state を直に変えない（描画の連鎖を避ける）。1つ後ろ（microtask）に回して、外された場合は反映しない
    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      setFixed(query !== null && /^\d+$/.test(query) && Number(query) < backgrounds.length);
      setIndex(start);
    });
    return () => {
      live = false;
    };
  }, [backgrounds]);

  // 2) 場面が決まったら、コマを読み込んで出す。読めなかったときは何もしない（単色のまま）。次の場面も裏で読んでおく
  useEffect(() => {
    if (index === null) return;
    const scene = backgrounds[index];
    const cancel = preload(sceneFrames(scene), (ok) => {
      if (!ok) return;
      setStep(0);
      setShown(scene);
      // 1コマ置いてから濃くする（フェードが効くように）
      requestAnimationFrame(() => setVisible(true));
    });
    const following = backgrounds[nextScene(index, backgrounds.length)];
    const cancelNext = following === scene ? () => {} : preload(sceneFrames(following), () => {});
    return () => {
      cancel();
      cancelNext();
    };
  }, [index, backgrounds]);

  // 3) コマ送り（動きを減らす設定・1枚の場面では動かさない）。コマごとの長さ（holds）で次へ進む
  const scene = index === null ? null : backgrounds[index];
  const order = scene ? playOrder(sceneFrames(scene).length, scene.pingPong) : [];
  const frame = order.length > 0 ? order[step % order.length] : 0;
  useEffect(() => {
    if (reduced || !scene || order.length <= 1) return;
    const timer = setTimeout(() => setStep((s) => s + 1), frameHold(scene, frame));
    return () => clearTimeout(timer);
    // order は scene から作るので scene と step で足りる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, scene, step]);

  // 4) 場面の長さがたったら、フェードで消して次の場面へ（固定・動きを減らす設定・場面が1つだけのときは切り替えない）
  useEffect(() => {
    if (index === null || reduced || fixed || backgrounds.length <= 1) return;
    let fadeTimer: ReturnType<typeof setTimeout> | undefined;
    const holdTimer = setTimeout(() => {
      setVisible(false);
      fadeTimer = setTimeout(() => setIndex(nextScene(index, backgrounds.length)), SCENE_FADE_MS);
    }, sceneHoldMs(backgrounds[index]));
    return () => {
      clearTimeout(holdTimer);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [index, reduced, fixed, backgrounds]);

  const url = shown ? sceneFrames(shown)[Math.min(frame, sceneFrames(shown).length - 1)] : undefined;
  // PC の舞台（①〜⑤）: 両脇に前後の場面の1コマ目を小さく控えさせる。山場の最後のコマで真ん中がズームし、引いて次へ移る。動きを減らす設定ではズームしない
  const count = backgrounds.length;
  const sideScenes = index === null || count < 2 ? [] : [backgrounds[(index - 1 + count) % count], backgrounds[nextScene(index, count)]];
  const climax = shown !== null && sceneFrames(shown).length > 1 && frame === sceneFrames(shown).length - 1;
  const zoom = !reduced && visible && climax;
  return (
    <>
      {sideScenes.map((bg, i) => (
        <div
          key={i}
          aria-hidden="true"
          data-testid="login-side"
          className={`pointer-events-none absolute top-1/2 left-1/2 z-0 hidden aspect-[578/1028] h-[60%] rounded-2xl bg-cover bg-center transition-opacity duration-700 motion-reduce:transition-none pc:block ${i === 0 ? '-translate-x-[139%]' : 'translate-x-[39%]'} -translate-y-1/2 ${visible ? 'opacity-70' : 'opacity-0'}`}
          style={{ backgroundImage: `url(${sceneFrames(bg)[0]})` }}
        />
      ))}
      <div
        aria-hidden="true"
        data-testid="login-backdrop"
        data-shown={shown ? shown.src : ''}
        data-frame={shown ? String(frame) : ''}
        data-zoom={zoom ? 'true' : 'false'}
        className={`pointer-events-none absolute inset-0 bg-cover transition-[opacity,scale] duration-700 motion-reduce:transition-none pc:inset-auto pc:top-1/2 pc:left-1/2 pc:z-10 pc:aspect-[578/1028] pc:h-[84%] pc:-translate-x-1/2 pc:-translate-y-1/2 pc:rounded-3xl pc:shadow-[0_18px_40px_rgb(0_0_0/0.22)] ${zoom ? 'pc:scale-[1.15]' : 'pc:scale-100'} ${visible ? 'opacity-80 pc:opacity-100' : 'opacity-0'}`}
        style={shown ? { backgroundImage: `url(${url})`, backgroundPosition: shown.position ?? 'center' } : undefined}
      />
      {/* スマホは絵の上に白い字を置くので、暗いグラデーションで読みやすくする。PC は絵を舞台の中の角丸のカードにするので、重ねない */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/40 via-black/25 to-black/55 pc:hidden" />
    </>
  );
}
