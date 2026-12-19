import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { CornerUpLeft, SmilePlus } from 'lucide-react';
import {
  ALLOWED_REACTIONS,
  type ChatMessage,
  type ReactionEmoji,
} from '@/shared/chat-types';

const REACTION_LABELS: Record<ReactionEmoji, string> = {
  '👍': 'Thumbs up',
  '❤️': 'Heart',
  '😂': 'Laugh',
  '😮': 'Surprised',
  '🙏': 'Thanks',
  '☕': 'Tea cup',
};

const SWIPE_TRIGGER_PX = 56;
const SWIPE_MAX_PX = 72;
const EDGE_GUARD_PX = 16;
const LOCK_MIN_DX = 8;
const LOCK_RATIO = 1.35;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
}

function triggerHaptic(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
  } catch {
    // Ignore vibration errors on restricted devices.
  }
}

function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

interface MessageBubbleProps {
  message: ChatMessage;
  showSeen: boolean;
  showTime: boolean;
  pickerOpen: boolean;
  openPickerBelow: boolean;
  canReact: boolean;
  canReply?: boolean;
  highlighted?: boolean;
  onTogglePicker: () => void;
  onReact: (emoji: ReactionEmoji) => void;
  onReply?: (message: ChatMessage) => void;
  onJumpToMessage?: (messageId: string) => void;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  locked: 'none' | 'horizontal' | 'vertical';
  crossed: boolean;
}

export function MessageBubble({
  message,
  showSeen,
  showTime,
  pickerOpen,
  openPickerBelow,
  canReact,
  canReply = false,
  highlighted = false,
  onTogglePicker,
  onReact,
  onReply,
  onJumpToMessage,
}: MessageBubbleProps) {
  const isMine = message.sender === 'me';
  const dragRef = useRef<DragState | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [armed, setArmed] = useState(false);

  const canTriggerReply = canReply && !message.pending && Boolean(onReply);

  const resetSwipe = () => {
    dragRef.current = null;
    setIsDragging(false);
    setSwipeOffset(0);
    setArmed(false);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!canTriggerReply) {
      return;
    }
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') {
      return;
    }
    // Never hijack the browser's left-edge back gesture.
    if (event.clientX < EDGE_GUARD_PX) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a')) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      locked: 'none',
      crossed: false,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;

    if (state.locked === 'none') {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        state.locked = 'vertical';
        dragRef.current = null;
        return;
      }
      if (dx < -8) {
        state.locked = 'vertical';
        dragRef.current = null;
        return;
      }
      if (dx >= LOCK_MIN_DX && dx > Math.abs(dy) * LOCK_RATIO) {
        state.locked = 'horizontal';
        setIsDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Ignore capture errors on synthetic events.
        }
      } else {
        return;
      }
    }

    if (state.locked !== 'horizontal') {
      return;
    }

    const clampedRaw = Math.max(0, dx);
    const resisted =
      clampedRaw <= SWIPE_TRIGGER_PX
        ? clampedRaw
        : Math.min(SWIPE_MAX_PX, SWIPE_TRIGGER_PX + (clampedRaw - SWIPE_TRIGGER_PX) * 0.25);

    setSwipeOffset(resisted);

    const isCrossed = resisted >= SWIPE_TRIGGER_PX;
    if (isCrossed && !state.crossed) {
      state.crossed = true;
      setArmed(true);
      triggerHaptic();
    } else if (!isCrossed && state.crossed) {
      state.crossed = false;
      setArmed(false);
    }
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }
    const shouldReply = state.locked === 'horizontal' && state.crossed;
    if (state.locked === 'horizontal') {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore release errors.
      }
    }
    resetSwipe();
    if (shouldReply && onReply) {
      onReply(message);
    }
  };

  const handleBubbleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!canTriggerReply || !onReply) {
      return;
    }
    if (event.target !== event.currentTarget) {
      return;
    }
    if (event.key === 'Enter' || event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      onReply(message);
    }
  };

  const reactionCounts: Array<{ emoji: ReactionEmoji; count: number; mine: boolean }> = [];
  if (message.reactions.mine && message.reactions.stranger === message.reactions.mine) {
    reactionCounts.push({ emoji: message.reactions.mine, count: 2, mine: true });
  } else {
    if (message.reactions.mine) {
      reactionCounts.push({ emoji: message.reactions.mine, count: 1, mine: true });
    }
    if (message.reactions.stranger) {
      reactionCounts.push({ emoji: message.reactions.stranger, count: 1, mine: false });
    }
  }

  const timeLabel = formatTime(message.sentAt);
  const statusText = message.pending ? 'Sending…' : showSeen ? 'Seen' : null;
  const metaParts: Array<{ key: string; node: ReactNode }> = [];
  if (showTime && timeLabel) {
    metaParts.push({
      key: 'time',
      node: <time dateTime={new Date(message.sentAt).toISOString()}>{timeLabel}</time>,
    });
  }
  if (message.masked && !message.pending) {
    metaParts.push({
      key: 'masked',
      node: <span>Details masked</span>,
    });
  }
  if (message.mildFlagged && !message.pending && isMine) {
    metaParts.push({
      key: 'mild',
      node: <span className="text-terracotta-text">Mild language flagged</span>,
    });
  }
  if (statusText) {
    metaParts.push({
      key: 'status',
      node: (
        <span className={showSeen ? 'font-semibold text-leaf-text' : 'text-muted'}>
          {statusText}
        </span>
      ),
    });
  }
  const showMetaRow = metaParts.length > 0;
  const swipeProgress = Math.min(1, swipeOffset / SWIPE_TRIGGER_PX);
  const reduceMotion = prefersReducedMotion();

  return (
    <div
      data-message-id={message.id}
      className={`group relative flex w-full flex-col px-0.5 py-0.5 ${isMine ? 'items-end' : 'items-start'} ${
        highlighted ? 'adda-reply-highlight' : ''
      }`}
      data-reaction-root={pickerOpen ? 'true' : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={resetSwipe}
      style={{ touchAction: 'pan-y' }}
    >
      {/* Curved reply icon revealed on left while swiping right on touch devices */}
      {swipeOffset > 0 && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-1.5 top-1/2 flex h-9 w-9 items-center justify-center rounded-full border ${
            armed
              ? 'border-marigold bg-marigold text-marigold-ink'
              : 'border-line bg-surface text-muted'
          }`}
          style={{
            opacity: swipeProgress,
            transform: `translate3d(0, -50%, 0) scale(${armed ? 1.15 : 0.78 + swipeProgress * 0.22})`,
            transition: isDragging || reduceMotion
              ? 'transform 120ms ease-out, opacity 80ms linear'
              : 'opacity 180ms ease-out, transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <CornerUpLeft className="h-4 w-4" aria-hidden="true" />
        </span>
      )}

      <div
        className={`flex max-w-[92%] items-end gap-0.5 sm:max-w-[78%] ${
          isMine ? 'flex-row-reverse' : 'flex-row'
        }`}
        style={{
          transform: swipeOffset > 0 ? `translate3d(${swipeOffset}px, 0, 0)` : undefined,
          transition:
            isDragging || reduceMotion
              ? 'none'
              : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div
          tabIndex={canTriggerReply ? 0 : undefined}
          onDoubleClick={() => {
            if (canTriggerReply && onReply) {
              onReply(message);
            }
          }}
          onKeyDown={handleBubbleKeyDown}
          aria-keyshortcuts={canTriggerReply ? 'Enter R' : undefined}
          className={`min-w-0 rounded-2xl px-4 py-2.5 text-[16px] leading-relaxed whitespace-pre-wrap break-words sm:text-[17px] ${
            isMine
              ? 'rounded-br-md bg-marigold text-marigold-ink'
              : 'rounded-bl-md border border-line bg-surface text-ink'
          } ${message.pending ? 'opacity-80' : ''}`}
        >
          {message.replyTo && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onJumpToMessage?.(message.replyTo!.id);
              }}
              onDoubleClick={(event) => event.stopPropagation()}
              aria-label={`Jump to message from ${message.replyTo.from === 'me' ? 'You' : 'Stranger'}: ${message.replyTo.snippet}`}
              className={`mb-1.5 block w-full rounded-lg border-l-2 px-2.5 py-1.5 text-left text-xs leading-snug transition-colors cursor-pointer ${
                isMine
                  ? 'border-marigold-ink/60 bg-marigold-ink/10 text-marigold-ink/85 hover:bg-marigold-ink/15'
                  : 'border-marigold bg-canvas-subtle text-muted hover:bg-surface-hover'
              }`}
            >
              <span
                className={`block font-semibold ${isMine ? 'text-marigold-ink' : 'text-ink'}`}
              >
                {message.replyTo.from === 'me' ? 'You' : 'Stranger'}
              </span>
              <span className="mt-0.5 block line-clamp-2 break-words">
                {message.replyTo.snippet}
              </span>
            </button>
          )}
          {message.text}
        </div>

        <div
          className={`flex shrink-0 items-center ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
        >
          {canReact && !message.pending && (
            <button
              type="button"
              data-reaction-trigger="true"
              onClick={onTogglePicker}
              aria-label={isMine ? 'React to your message' : "React to stranger's message"}
              aria-expanded={pickerOpen}
              aria-haspopup="menu"
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-opacity transition-colors hover:bg-canvas-subtle hover:text-ink cursor-pointer ${
                pickerOpen
                  ? 'opacity-100 bg-canvas-subtle text-ink'
                  : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
              }`}
            >
              <SmilePlus className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {canTriggerReply && (
            <button
              type="button"
              onClick={() => onReply?.(message)}
              aria-label={isMine ? 'Reply to your message' : "Reply to stranger's message"}
              className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-opacity transition-colors hover:bg-canvas-subtle hover:text-ink cursor-pointer sm:inline-flex sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
            >
              <CornerUpLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {pickerOpen && canReact && !message.pending && (
        <div
          role="menu"
          aria-label="Choose a reaction"
          className={`absolute z-30 flex items-center rounded-2xl border border-line bg-surface p-1 shadow-[var(--shadow-soft)] ${
            openPickerBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
          } ${isMine ? 'right-0' : 'left-0'}`}
        >
          {ALLOWED_REACTIONS.map((emoji) => {
            const selected = message.reactions.mine === emoji;
            return (
              <button
                key={emoji}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                aria-label={REACTION_LABELS[emoji]}
                onClick={() => onReact(emoji)}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-xl text-xl transition-transform hover:scale-110 hover:bg-surface-hover cursor-pointer ${
                  selected ? 'bg-canvas-subtle ring-1 ring-marigold' : ''
                }`}
              >
                <span aria-hidden="true">{emoji}</span>
              </button>
            );
          })}
        </div>
      )}

      {reactionCounts.length > 0 && (
        <div
          className={`mt-1 flex flex-wrap items-center gap-1.5 ${
            isMine ? 'justify-end' : 'justify-start'
          }`}
        >
          {reactionCounts.map((item) => (
            <button
              key={item.emoji}
              type="button"
              disabled={!canReact}
              onClick={() => onReact(item.emoji)}
              aria-pressed={item.mine}
              aria-label={
                item.mine
                  ? `Remove ${REACTION_LABELS[item.emoji]} reaction`
                  : `React with ${REACTION_LABELS[item.emoji]}`
              }
              className={`relative inline-flex min-h-[32px] min-w-[36px] items-center justify-center gap-1 rounded-full border px-2.5 py-0.5 text-sm transition-colors before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-[''] cursor-pointer disabled:cursor-default ${
                item.mine
                  ? 'border-marigold bg-surface text-ink'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              <span aria-hidden="true">{item.emoji}</span>
              {item.count > 1 && <span className="text-xs font-semibold tabular-nums">2</span>}
            </button>
          ))}
        </div>
      )}

      {showMetaRow && (
        <div
          className={`mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-1 text-xs text-muted ${
            isMine ? 'justify-end' : 'justify-start'
          }`}
        >
          {metaParts.map((part, idx) => (
            <span key={part.key} className="inline-flex items-center gap-1.5">
              {idx > 0 && (
                <span aria-hidden="true" className="text-line-strong">
                  ·
                </span>
              )}
              {part.node}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
