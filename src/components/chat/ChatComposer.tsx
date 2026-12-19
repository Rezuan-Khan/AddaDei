import {
  useEffect,
  useRef,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { ArrowUp, X } from 'lucide-react';
import {
  MAX_MESSAGE_LENGTH,
  type DraftMetrics,
  type ReplyReference,
} from '@/shared/chat-types';

const QUICK_EMOJIS: ReadonlyArray<{ emoji: string; label: string }> = [
  { emoji: '😊', label: 'smiling face' },
  { emoji: '😂', label: 'face with tears of joy' },
  { emoji: '❤️', label: 'red heart' },
  { emoji: '👍', label: 'thumbs up' },
  { emoji: '🙏', label: 'folded hands' },
  { emoji: '😢', label: 'crying face' },
  { emoji: '😮', label: 'surprised face' },
  { emoji: '🔥', label: 'fire' },
  { emoji: '🎉', label: 'party popper' },
  { emoji: '☕', label: 'hot beverage' },
  { emoji: '😅', label: 'grinning face with sweat' },
  { emoji: '👋', label: 'waving hand' },
];

interface ChatComposerProps {
  value: string;
  disabled: boolean;
  confirmNextArmed: boolean;
  placeholder?: string;
  inlineHint?: string | null;
  replyTo?: ReplyReference | null;
  focusSignal?: number;
  roomKey?: string | null;
  onChange: (value: string) => void;
  onSend: (metrics: DraftMetrics) => void;
  onNextTap: () => void;
  onCancelReply?: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  onFocusInput?: () => void;
}

export function ChatComposer({
  value,
  disabled,
  confirmNextArmed,
  placeholder = 'Type a message',
  inlineHint = null,
  replyTo = null,
  focusSignal = 0,
  roomKey = null,
  onChange,
  onSend,
  onNextTap,
  onCancelReply,
  onTypingChange,
  onFocusInput,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // Track only numeric counts for light bot scoring—never which keys or pasted content.
  const typingEventsRef = useRef(0);
  const pastedCharsRef = useRef(0);
  const draftStartedAtRef = useRef<number | null>(null);
  // Only remembers whether we owe a { typing: false } on idle/blur/send/empty/unmount.
  // Never gates or blocks sending { typing: true }.
  const needsStopEmitRef = useRef(false);
  const typingStopTimerRef = useRef<number | null>(null);
  const onTypingChangeRef = useRef(onTypingChange);
  onTypingChangeRef.current = onTypingChange;

  const clearTypingTimer = () => {
    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
  };

  const stopTyping = () => {
    const shouldEmit = needsStopEmitRef.current || typingStopTimerRef.current !== null;
    clearTypingTimer();
    needsStopEmitRef.current = false;
    if (shouldEmit) {
      onTypingChangeRef.current?.(false);
    }
  };

  // Reset typing timer state whenever a new chat room starts.
  useEffect(() => {
    clearTypingTimer();
    needsStopEmitRef.current = false;
  }, [roomKey]);

  useEffect(() => {
    return () => {
      stopTyping();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [value]);

  useEffect(() => {
    if (focusSignal > 0 && !disabled) {
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus({ preventScroll: true });
      });
    }
  }, [focusSignal, disabled]);

  useEffect(() => {
    if (value.length === 0) {
      typingEventsRef.current = 0;
      pastedCharsRef.current = 0;
      draftStartedAtRef.current = null;
      stopTyping();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const flushMetrics = (): DraftMetrics => {
    const now = Date.now();
    const duration =
      draftStartedAtRef.current !== null ? Math.max(0, now - draftStartedAtRef.current) : 0;
    const metrics: DraftMetrics = {
      typingEvents: typingEventsRef.current,
      pastedChars: pastedCharsRef.current,
      draftDurationMs: duration,
    };
    typingEventsRef.current = 0;
    pastedCharsRef.current = 0;
    draftStartedAtRef.current = null;
    return metrics;
  };

  const triggerSend = () => {
    if (disabled || value.trim().length === 0 || Boolean(inlineHint)) {
      return;
    }
    stopTyping();
    onSend(flushMetrics());
    // Keep the keyboard open on mobile and focus ready for the next line.
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus({ preventScroll: true });
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    triggerSend();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }
    // Avoid sending mid-character when typing with Bangla IME keyboards.
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    event.preventDefault();
    triggerSend();
  };

  const handleChange = (next: string) => {
    if (draftStartedAtRef.current === null && next.length > 0) {
      draftStartedAtRef.current = Date.now();
    }
    typingEventsRef.current = Math.min(10_000, typingEventsRef.current + 1);
    onChange(next);

    if (next.trim().length > 0 && !disabled) {
      needsStopEmitRef.current = true;
      onTypingChangeRef.current?.(true);
      clearTypingTimer();
      typingStopTimerRef.current = window.setTimeout(() => {
        typingStopTimerRef.current = null;
        needsStopEmitRef.current = false;
        onTypingChangeRef.current?.(false);
      }, 3000);
    } else {
      stopTyping();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (draftStartedAtRef.current === null) {
      draftStartedAtRef.current = Date.now();
    }
    const len = event.clipboardData?.getData('text')?.length ?? 0;
    if (len > 0) {
      pastedCharsRef.current = Math.min(10_000, pastedCharsRef.current + len);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    if (disabled) {
      return;
    }
    const el = textareaRef.current;
    const start = el && typeof el.selectionStart === 'number' ? el.selectionStart : value.length;
    const end = el && typeof el.selectionEnd === 'number' ? el.selectionEnd : value.length;
    const next = `${value.slice(0, start)}${emoji}${value.slice(end)}`;
    if (next.length > MAX_MESSAGE_LENGTH) {
      return;
    }
    handleChange(next);
    const nextCaret = start + emoji.length;
    window.requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) {
        return;
      }
      target.focus({ preventScroll: true });
      try {
        target.setSelectionRange(nextCaret, nextCaret);
      } catch {
        // Ignore selection errors on unsupported browsers.
      }
    });
  };

  const canSend = !disabled && value.trim().length > 0 && !inlineHint;
  const showCounter = value.length >= 800;

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 bg-canvas px-3 pt-1.5 pb-3 sm:px-4 sm:pb-4"
    >
      {inlineHint && (
        <p
          role="alert"
          className="mb-2 m-0 px-2 text-xs font-medium text-terracotta-text sm:text-sm"
        >
          {inlineHint}
        </p>
      )}

      {showCounter && (
        <p
          aria-live="polite"
          className="mb-1.5 m-0 px-3 text-right text-xs tabular-nums text-muted"
        >
          {value.length} / {MAX_MESSAGE_LENGTH}
        </p>
      )}

      <div
        role="toolbar"
        aria-label="Quick emojis"
        className="mb-1 flex items-center gap-0.5 overflow-x-auto px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {QUICK_EMOJIS.map(({ emoji, label }) => (
          <button
            key={emoji}
            type="button"
            disabled={disabled}
            onMouseDown={(e) => {
              // Keep focus inside the input so inserting an emoji does not blur or stop typing.
              e.preventDefault();
            }}
            onClick={() => handleInsertEmoji(emoji)}
            aria-label={`Insert ${label}`}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl leading-none transition-colors hover:bg-surface-hover active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span aria-hidden="true">{emoji}</span>
          </button>
        ))}
      </div>

      <div
        className={`relative flex flex-col rounded-[28px] border bg-surface transition-colors ${
          inlineHint
            ? 'border-terracotta'
            : 'border-line focus-within:border-marigold'
        }`}
      >
        {replyTo && (
          <div className="flex items-center justify-between gap-2 border-b border-line px-3 pt-2 pb-1.5">
            <div className="min-w-0 flex-1 border-l-2 border-marigold pl-2.5">
              <p className="m-0 text-xs font-semibold text-ink">
                {replyTo.from === 'me' ? 'You' : 'Stranger'}
              </p>
              <p className="m-0 truncate text-xs text-muted">{replyTo.snippet}</p>
            </div>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onCancelReply?.();
                window.requestAnimationFrame(() => {
                  textareaRef.current?.focus({ preventScroll: true });
                });
              }}
              aria-label="Cancel reply"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-1.5 p-1.5">
          <div className="relative shrink-0">
            {confirmNextArmed && (
              <div
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink shadow-[var(--shadow-soft)]"
              >
                Tap again to skip
              </div>
            )}
            <button
              type="button"
              onClick={onNextTap}
              disabled={disabled}
              aria-live="polite"
              aria-label={confirmNextArmed ? 'Sure? Tap again to skip' : 'Next stranger'}
              className={`inline-flex h-11 min-w-[60px] items-center justify-center rounded-full px-3.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                confirmNextArmed
                  ? 'bg-[var(--terracotta-solid)] text-[#FFFDF8] hover:bg-terracotta-hover'
                  : 'bg-canvas-subtle text-ink hover:bg-surface-hover'
              }`}
            >
              {confirmNextArmed ? 'Sure?' : 'Next'}
            </button>
          </div>

          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            disabled={disabled}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder={placeholder}
            aria-label="Message"
            aria-invalid={Boolean(inlineHint)}
            enterKeyHint="send"
            onChange={(e) => handleChange(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            onFocus={onFocusInput}
            onBlur={stopTyping}
            className="block max-h-[128px] min-h-[44px] min-w-0 flex-1 resize-none border-0 bg-transparent px-2 py-2.5 text-[16px] leading-snug text-ink placeholder:text-muted/80 focus:outline-none disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={!canSend}
            onMouseDown={(e) => {
              // Keep focus inside the input when tapping Send on desktop/touch.
              if (canSend) {
                e.preventDefault();
              }
            }}
            aria-label="Send message"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-marigold text-marigold-ink transition-colors hover:bg-marigold-hover disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowUp className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </div>
    </form>
  );
}
