'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Dumbbell, Footprints, MessageCircle, Moon, Video } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { cn } from 'cn';
import { buttonClass, ThickButton } from '@/components/fitlog/thick-button';
import { Input } from '@/components/ui/input';
import { sendErrorText, unwrap } from '@/lib/api/api-error';
import {
  getGetFeedQueryKey,
  useAddComment,
  useAddReaction,
  useDeleteReaction,
  type FeedItem,
} from '@/lib/api/generated';
import {
  COMMENT_MAX,
  STAMP_KEYS,
  describeItem,
  normalizeComment,
  stampState,
  type PendingStamp,
  type StampKey,
} from '@/lib/feed';
import { LateTag } from '@/components/fitlog/late-tag';
import type { BackKey } from '@/lib/back-target';
import { formatJstTime, formatMonthDay } from '@/lib/format';
import { FEED_MESSAGES, FRIEND_MESSAGES } from '@/lib/messages';
import { useOnline } from '@/lib/use-browser-state';
import { announceStampFly } from '@/lib/stamp-fly';
import { useAppSession } from '@/lib/use-app-session';
import { FRIENDS_TEXT } from './friends-text';
import { Avatar } from '@/components/fitlog/avatar';
import { FeedBand, FeedMedia, MediaBadges } from './feed-media';
import { STAMP_EMOJI as STAMP_EMOJI_FOR_FLY } from './stamp-button';
import { StampRow } from './stamp-row';

// 「新着」の札を外すまでの時間。カードが画面に見えてから、この時間そのまま見えていたら「読んだ」とみなす（通り過ぎただけでは外さない。A04-8）
const SEEN_AFTER_MS = 1500;

// 足跡の1件。スタンプ（付け外し）とコメント（自由入力 50字まで）。
// 付け外しは電波があるときだけ（F-30）。送ったあとは足跡を取り直すので、数と「自分が付けた」はサーバーの値になる。
// コメントの本文を読む画面は記録の詳細（S-21）。ここでは件数だけ出す
// back: 詳細から「＜」で戻る先（02-10 R-NAV-2）。既定はホーム（タイムラインはホームにある）。仲間のプロフィールの中では member
export function FeedCard({ item, back = 'home' }: { item: FeedItem; back?: BackKey | 'member' }) {
  const online = useOnline();
  const { data: session } = useAppSession();
  const isOwn = session?.user.id === item.author.id;
  const queryClient = useQueryClient();
  const addReaction = useAddReaction();
  const deleteReaction = useDeleteReaction();
  const [openComments, setOpenComments] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [stampNote, setStampNote] = useState<string | null>(null);
  // 「新着」の札は、そのカードを触ったら外す。触らなくても、画面に見えて少し経てば外す（A04-8）。サーバー側は、見たあと次に開いたときに外れる
  const [seen, setSeen] = useState(false);
  const cardRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const el = cardRef.current;
    if (!item.isNew || seen || !el || typeof IntersectionObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry?.isIntersecting) timer = setTimeout(() => setSeen(true), SEEN_AFTER_MS);
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [item.isNew, seen]);
  const [pending, setPending] = useState<PendingStamp | null>(null);
  const { title, detail } = describeItem(item);
  const busy = addReaction.isPending || deleteReaction.isPending;

  const refresh = () => queryClient.invalidateQueries({ queryKey: getGetFeedQueryKey() });

  async function toggle(key: StampKey) {
    const { mine } = stampState(item.stamps, key);
    setNotice(null);
    setStampNote(null);
    setPending({ key, add: mine === null, base: item.stamps });
    // 付けたとき（取り消しでなく）は、絵文字が上の人の列のその人の顔へ飛ぶ（見本 ③B）。押したボタンの位置から出す
    const pressedAt = mine === null && document.activeElement instanceof HTMLElement ? document.activeElement.getBoundingClientRect() : null;
    if (pressedAt) announceStampFly({ authorId: item.author.id, emoji: STAMP_EMOJI_FOR_FLY[key], from: { x: pressedAt.left + pressedAt.width / 2, y: pressedAt.top + pressedAt.height / 2 } });
    try {
      if (mine) unwrap(await deleteReaction.mutateAsync({ id: item.id, reactionId: mine }));
      else unwrap(await addReaction.mutateAsync({ id: item.id, data: { id: crypto.randomUUID(), stampKey: key } }));
      setStampNote(mine ? FRIENDS_TEXT.stampCancelled : FRIENDS_TEXT.stampSent);
    } catch (e) {
      setPending(null);
      setNotice(sendErrorText(e, FEED_MESSAGES.stampFailed));
    } finally {
      void refresh();
    }
  }

  const stampKeys = STAMP_KEYS[item.kind];
  const hasMine = !isOwn && stampKeys.some((key) => stampState(item.stamps, key).mine !== null);
  const KindIcon = item.kind === 'run' ? Footprints : item.kind === 'rest' ? Moon : item.kind === 'post' ? Video : Dumbbell;
  return (
    <li ref={cardRef} className="fl-slab space-y-2.5 px-4 py-3" onClickCapture={() => setSeen(true)}>
      <div className="flex items-center gap-3">
        <Avatar avatar={item.author.avatar} seedId={item.author.id} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] leading-tight font-extrabold">
            {item.author.name}
            <KindIcon aria-hidden data-testid="kind-icon" className="ml-2 inline size-4 shrink-0 align-[-2px] text-brand" />
          </p>
          <p className="mt-0.5 text-note font-bold text-fg-subtle">
            {formatMonthDay(item.localDate)} {item.late ? <LateTag /> : formatJstTime(item.recordedAt)}
            {item.isNew && !seen && (
              <span className="ml-1.5 rounded-full bg-coral px-1.5 py-0.5 text-note font-extrabold text-fg">{FEED_MESSAGES.newTag}</span>
            )}
          </p>
        </div>
      </div>

      {/* PR 5: 動画の上のふちに帯（種目と数字・達成のチップ）。動画には重ねない。動画があれば縦の写真の面に押した人の顔だけ重ねる */}
      <FeedBand item={item} title={title} detail={detail} thin={!item.hasVideo} />
      {item.hasVideo ? <FeedMedia item={item} isOwn={isOwn} title={title} /> : <MediaBadges item={item} />}

      {/* ひとこと（PR 4）。仲間にも見える。動画の下に出す */}
      {item.caption && <p className="text-base font-bold">{item.caption}</p>}

      {/* スタンプは小さい丸。よく使う4つ＋☺＋（⑭-3）。自分の記録は、もらった分だけ見せる（U11） */}
      <StampRow
        kind={item.kind}
        stamps={item.stamps}
        pending={pending}
        isOwn={isOwn}
        disabled={!online || busy}
        myId={session?.user.id}
        label={`${item.author.name}の${title}へのスタンプ`}
        onToggle={(key) => void toggle(key)}
      />

      {/* 「くわしく見る」「コメント」は下の行。仲間の投稿には「くわしく見る」を出さない（見る先が無い）。自分の投稿は消す入口なので残す */}
      <ul aria-label={`${item.author.name}の${title}の操作`} className="flex flex-wrap gap-1.5">
        {item.kind !== 'rest' && (item.kind !== 'post' || isOwn) && (
          <li className="min-w-fit flex-1">
            <Link
              href={
                isOwn
                  ? `/record-detail?id=${encodeURIComponent(item.id)}&from=me&back=${back === 'member' ? 'friends' : back}`
                  : `/record-detail?id=${encodeURIComponent(item.id)}&by=${encodeURIComponent(item.author.id)}&back=${back}`
              }
              className={cn(buttonClass({ variant: 'secondary', size: 'sm' }), 'w-full whitespace-nowrap max-[359px]:px-2')}
            >
              {FRIEND_MESSAGES.open}
            </Link>
          </li>
        )}
        <li className="min-w-fit flex-1">
          <ThickButton variant="secondary" size="sm" className="w-full whitespace-nowrap max-[359px]:px-2" aria-expanded={openComments} onClick={() => setOpenComments((v) => !v)}>
            <MessageCircle aria-hidden className="size-4" />
            {FEED_MESSAGES.commentsOpen(item.commentCount)}
          </ThickButton>
        </li>
      </ul>

      {stampNote && (
        <p role="status" className="text-sm font-bold text-brand">
          {stampNote}
        </p>
      )}
      {hasMine && !stampNote && <p className="text-note font-bold text-fg-muted">{FRIENDS_TEXT.stampUndoHint}</p>}
      {stampNote === FRIENDS_TEXT.stampSent && <p className="text-note font-bold text-fg-muted">{FRIENDS_TEXT.stampUndoHint}</p>}
      {!online && <p className="text-note font-bold text-fg-muted">{FEED_MESSAGES.offlineNote}</p>}
      {notice && (
        <p role="alert" className="rounded-lg bg-coral-light px-3 py-2 text-sm font-bold text-fg">
          {notice}
        </p>
      )}
      {openComments && <CommentPanel item={item} title={title} detail={detail} online={online} onSent={() => void refresh()} onClose={() => setOpenComments(false)} />}
    </li>
  );
}

// 自由入力のコメント（50字まで。⑨: 定型のボタンは、スタンプと重なるので無くした）。送れたら一言出して入力欄を空にする
// 12/8 本人決定（案B）: スマホは下から出るシート、PC（sm 以上）は中央のモーダル。元の足跡を引用して、下に入力欄。
// うしろの画面は動かない（A04-4）・送った文は一覧に残る（A04-3）。Escape・外側のタップ・「閉じる」で閉じ、閉じたら押したボタンへフォーカスを戻す
function CommentPanel({
  item,
  title,
  detail,
  online,
  onSent,
  onClose,
}: {
  item: FeedItem;
  title: string;
  detail: string;
  online: boolean;
  onSent: () => void;
  onClose: () => void;
}) {
  const addComment = useAddComment();
  const inputId = useId();
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [text, setText] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  // 開いている間は、うしろの画面が動かないようにする。閉じたら押す前の場所へフォーカスを戻す。開いたら入力欄へ
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.getElementById(inputId)?.focus();
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, [inputId]);

  // Escape で閉じる。Tab は中の操作だけを回る
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
    if (!items || items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function send(raw: string): Promise<boolean> {
    const body = normalizeComment(raw);
    if (body === null) {
      setMessage({ kind: 'error', text: FEED_MESSAGES.commentLength });
      return false;
    }
    setMessage(null);
    try {
      unwrap(await addComment.mutateAsync({ id: item.id, data: { id: crypto.randomUUID(), body } }));
      setMessage({ kind: 'ok', text: FEED_MESSAGES.commentSent });
      setSent((list) => [...list, body]);
      onSent();
      return true;
    } catch (e) {
      setMessage({ kind: 'error', text: sendErrorText(e, FEED_MESSAGES.commentFailed) });
      return false;
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await send(text)) setText('');
  }

  const disabled = !online || addComment.isPending;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" onKeyDown={onKeyDown}>
      <div data-testid="comment-backdrop" aria-hidden onClick={onClose} className="absolute inset-0 bg-night/50" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative max-h-[85dvh] w-full max-w-[430px] space-y-3 overflow-y-auto rounded-t-3xl bg-surface px-4 pt-3 pb-6 shadow-lg sm:m-4 sm:rounded-3xl sm:pb-4"
      >
      <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-line-dark sm:hidden" />
      <div className="flex items-center justify-between">
        <h2 id={titleId} className="text-base font-extrabold">
          {FEED_MESSAGES.commentsHeading}
        </h2>
        <ThickButton variant="link" onClick={onClose}>
          {FEED_MESSAGES.commentClose}
        </ThickButton>
      </div>
      <p data-testid="comment-quote" className="rounded-lg bg-canvas px-3 py-2 text-sm font-bold">
        {item.author.name}の足跡
        <span className="block text-note font-bold text-fg-muted">{[title, detail].filter(Boolean).join(' ')}</span>
      </p>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-2">
        <label htmlFor={inputId} className="text-note font-bold text-fg-muted">
          {FEED_MESSAGES.commentInputLabel}
        </label>
        <div className="flex gap-2">
          <Input
            id={inputId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={COMMENT_MAX}
            autoComplete="off"
            className="h-11 flex-1 text-base"
          />
          <ThickButton type="submit" size="sm" disabled={disabled}>
            {FEED_MESSAGES.commentSend}
          </ThickButton>
        </div>
      </form>
      {sent.length > 0 && (
        <ul aria-label={FRIENDS_TEXT.sentCommentsLabel} className="space-y-1">
          {sent.map((body, i) => (
            <li key={`${i}-${body}`} className="rounded-lg bg-surface px-3 py-2 text-sm font-bold break-all">
              {body}
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={cn('rounded-lg px-3 py-2 text-sm font-bold text-fg', message.kind === 'error' ? 'bg-coral-light' : 'bg-teal-light')}
        >
          {message.text}
        </p>
      )}
      </div>
    </div>
  );
}
