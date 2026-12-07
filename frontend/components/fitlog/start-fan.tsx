'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';
import { Plus } from 'lucide-react';
import { AutoVideoRecorder } from '@/components/record/auto-video-recorder';
import { canRecordVideo } from '@/components/record/video-recorder';
import { Sprite, type PoseKey } from './sprite';

const noSubscribe = () => () => {};

// 扇の4つ（左から）。右下の ＋ から左上へ開く四分円で、角度は 180°・152°・124°・96°（cx＝cos・cy＝sin。⑭-4）。href が null の丸（撮影）は、画面を移らずその場で撮影を開く（付け先は自動。PR 4）
// 丸の中は「行き先の景色」（public/ground の 160×90 のドット絵）と、そこに立つキャラ（①B）
const ITEMS: ReadonlyArray<{ id: string; label: string; href: string | null; ground: 'gym' | 'city' | 'park'; pose: PoseKey; needsVideo: boolean; cx: number; cy: number }> = [
  { id: 'strength', label: '筋トレ', href: '/exercises', ground: 'gym', pose: 'train', needsVideo: false, cx: -1, cy: 0 },
  { id: 'run', label: 'ラン', href: '/run', ground: 'city', pose: 'run', needsVideo: false, cx: -0.883, cy: 0.469 },
  { id: 'camera', label: '撮影', href: null, ground: 'park', pose: 'react', needsVideo: true, cx: -0.559, cy: 0.829 },
  { id: 'rest', label: 'おやすみ', href: '/rest', ground: 'park', pose: 'relax', needsVideo: false, cx: -0.105, cy: 0.995 },
];

const MOVE_PX = 12; // これ以上動いたら「タップ」でなく「なぞり」

// ＋（START）で開く扇（02-9 PR 3。⑭-4 でスマホは右下の ＋ に移った）。
// ・スマホ: ● を押している間だけ4つが出て、指をすべらせて選びたいところで離すと選べる。動かさずに離す（タップ）と開いたままになり、あとで押して選べる
// ・PC: カーソルを重ねると出る（クリックで開いたままにもできる）
// ・キーボード・読み上げ: ● を Enter/Space で開閉。4つは Tab で届く（リンク）。Esc で閉じて ● にもどる
export function StartFan() {
  const [open, setOpen] = useState(false);
  const [sticky, setSticky] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  // 撮影（付け先は自動）を開いているか。扇を閉じても撮影の画面は残る
  const [filming, setFilming] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLLIElement>(null);
  const press = useRef<{ x: number; y: number; moved: boolean; wasSticky: boolean } | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const groupId = useId();
  const videoCapable = useSyncExternalStore(noSubscribe, canRecordVideo, () => false);
  const items = ITEMS.filter((i) => !i.needsVideo || videoCapable);

  const close = useCallback((refocus = false) => {
    setOpen(false);
    setSticky(false);
    setHot(null);
    if (refocus) button.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close(true);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  // 開いたままのとき、扇の外を押したら閉じる。タブの枠の中に置いた fixed の幕は、枠の外まで届かないため
  useEffect(() => {
    if (!open || !sticky) return;
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, sticky, close]);

  const itemAt = (x: number, y: number): HTMLElement | null => {
    const el = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
    return (el?.closest('[data-fan-item]') as HTMLElement | null) ?? null;
  };

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.pointerType === 'mouse') return; // PC は重ねる・クリックで動く
    press.current = { x: e.clientX, y: e.clientY, moved: false, wasSticky: open && sticky };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setOpen(true);
  }
  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const p = press.current;
    if (!p) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_PX) p.moved = true;
    setHot(itemAt(e.clientX, e.clientY)?.dataset.fanItem ?? null);
  }
  function onPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const p = press.current;
    if (!p) return;
    press.current = null;
    const target = itemAt(e.clientX, e.clientY);
    if (target) {
      target.click(); // 離したところの丸を選ぶ（リンクの移動と、撮影を開くのは丸の onClick が行う）
      close();
    } else if (!p.moved && !p.wasSticky) {
      setSticky(true); // タップ: 開いたままにする
    } else {
      close();
    }
  }
  function onPointerCancel() {
    press.current = null;
    close();
  }

  const cancelLeave = () => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    leaveTimer.current = null;
  };

  return (
    <li
      ref={root}
      className="fan fan-fab flex items-center pc:order-last pc:mt-3 pc:block"
      data-open={open}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse') return;
        cancelLeave();
        setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse' || sticky) return;
        cancelLeave();
        leaveTimer.current = setTimeout(() => close(), 250);
      }}
    >
      {open && sticky && <div aria-hidden data-testid="fan-backdrop" className="fixed inset-0 z-[-1]" onPointerDown={() => close()} />}
      <button
        ref={button}
        type="button"
        aria-label="START 記録を始める"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={groupId}
        onClick={(e) => {
          // マウス・キーボードのクリック。スマホのなぞり／タップは pointer の側で扱う（二重に動かさない）
          const type = (e.nativeEvent as PointerEvent).pointerType;
          if (type === 'touch' || type === 'pen') return;
          if (open && sticky) close();
          else {
            setOpen(true);
            setSticky(true);
          }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
        style={{ touchAction: 'none', WebkitTouchCallout: 'none', userSelect: 'none' }}
        className="fab-glass fl-thick flex aspect-square w-full max-w-14 items-center justify-center gap-2 rounded-full bg-teal-dark text-white shadow-lg outline-none pc:shadow-none [--thick:var(--color-teal-deep)] focus-visible:ring-4 focus-visible:ring-teal/40 pc:aspect-auto pc:h-12 pc:max-w-none pc:w-full pc:rounded-full pc:text-lg pc:font-extrabold pc:tracking-wider"
      >
        <Plus aria-hidden className={`size-7 transition-transform pc:size-5 ${open ? 'rotate-45' : ''} motion-reduce:transition-none`} strokeWidth={3} />
        <span aria-hidden className="hidden pc:inline">
          START
        </span>
      </button>
      <div id={groupId} role="group" aria-label="記録を始める" onPointerEnter={cancelLeave}>
        {items.map((it, i) => {
          const common = {
            'data-fan-item': it.id,
            'data-hot': hot === it.id,
            // 名前はスマホ用（タイルの中）と PC 用（右）の2か所に書くので、読み上げの名前はここで1つにする
            'aria-label': it.label,
            tabIndex: open ? 0 : -1,
            // 02-10 C-04: リンクもボタンも指のカーソル（button は既定で矢印になるため明示）
            className: 'fan-item cursor-pointer rounded-fl text-center outline-none focus-visible:ring-4 focus-visible:ring-teal/40',
            style: { ['--cx' as string]: it.cx, ['--cy' as string]: it.cy, ['--i' as string]: i },
          };
          const face = (
            <>
              {/* 丸の中は景色とキャラ（飾り）。名前は丸の下の札（PC は横並びなので、名前は丸の右に出す。02-10 C-04） */}
              <span
                className="fan-tile relative block size-14 overflow-hidden rounded-full border-[3px] border-white bg-teal-light shadow-md max-[239px]:size-11 pc:size-14"
                style={{ backgroundImage: `url(/ground/${it.ground}.png)`, backgroundSize: '160px 90px', backgroundPosition: 'center bottom', imageRendering: 'pixelated' }}
              >
                <span aria-hidden className="absolute -bottom-1 left-1/2 block -translate-x-1/2">
                  <Sprite pose={it.pose} size={64} />
                </span>
              </span>
              <span aria-hidden className="rounded-full border-2 border-line-dark bg-surface px-2 py-0.5 text-note leading-none font-extrabold text-fg max-[239px]:hidden pc:hidden">{it.label}</span>
              <span aria-hidden className="hidden text-sm font-extrabold text-fg pc:inline">{it.label}</span>
            </>
          );
          return it.href ? (
            <Link key={it.id} href={it.href} {...common} onClick={() => close()}>
              {face}
            </Link>
          ) : (
            <button
              key={it.id}
              type="button"
              {...common}
              onClick={() => {
                setFilming(true);
                close();
              }}
            >
              {face}
            </button>
          );
        })}
      </div>
      {filming && <AutoVideoRecorder onClose={() => setFilming(false)} />}
    </li>
  );
}
