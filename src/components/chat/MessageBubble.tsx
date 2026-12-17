import type { ReactNode } from 'react';
import { SmilePlus } from 'lucide-react';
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
  onTogglePicker: () => void;
  onReact: (emoji: ReactionEmoji) => void;
}

export function MessageBubble({
  message,
  showSeen,
  showTime,
  pickerOpen,
  openPickerBelow,
  canReact,
  onTogglePicker,
  onReact,
}: MessageBubbleProps) {
  const isMine = message.sender === 'me';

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

  return (
    <div
      className={`group relative flex w-full flex-col ${isMine ? 'items-end' : 'items-start'}`}
      data-reaction-root={pickerOpen ? 'true' : undefined}
    >
      <div
        className={`flex max-w-[92%] items-end gap-1 sm:max-w-[78%] ${
          isMine ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <div
          className={`min-w-0 rounded-2xl px-4 py-2.5 text-[16px] leading-relaxed whitespace-pre-wrap break-words sm:text-[17px] ${
            isMine
              ? 'rounded-br-md bg-marigold text-marigold-ink'
              : 'rounded-bl-md border border-line bg-surface text-ink'
          } ${message.pending ? 'opacity-80' : ''}`}
        >
          {message.text}
        </div>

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
