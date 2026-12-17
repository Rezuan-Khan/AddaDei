import {
  useEffect,
  useRef,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { SendHorizontal } from 'lucide-react';
import { MAX_MESSAGE_LENGTH, type DraftMetrics } from '@/shared/chat-types';

interface ChatComposerProps {
  value: string;
  disabled: boolean;
  placeholder?: string;
  inlineHint?: string | null;
  onChange: (value: string) => void;
  onSend: (metrics: DraftMetrics) => void;
  onFocusInput?: () => void;
}

export function ChatComposer({
  value,
  disabled,
  placeholder = 'Write a message…',
  inlineHint = null,
  onChange,
  onSend,
  onFocusInput,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // Track only numeric counts for light bot scoring—never which keys or pasted content.
  const typingEventsRef = useRef(0);
  const pastedCharsRef = useRef(0);
  const draftStartedAtRef = useRef<number | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [value]);

  useEffect(() => {
    if (value.length === 0) {
      typingEventsRef.current = 0;
      pastedCharsRef.current = 0;
      draftStartedAtRef.current = null;
    }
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
    onSend(flushMetrics());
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

  const canSend = !disabled && value.trim().length > 0 && !inlineHint;
  const showCounter = value.length >= 800;

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 border-t border-line bg-surface px-3 py-2.5 sm:px-4 sm:py-3"
    >
      {inlineHint && (
        <p
          role="alert"
          className="mb-2 m-0 text-xs font-medium text-terracotta-text sm:text-sm"
        >
          {inlineHint}
        </p>
      )}
      <div className="flex items-end gap-2">
        <div className="relative min-w-0 flex-1">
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
            className={`block max-h-[132px] min-h-[44px] w-full resize-none rounded-xl border bg-canvas px-3.5 py-2.5 text-[16px] leading-snug text-ink placeholder:text-muted/80 focus:ring-2 focus:ring-[var(--focus-ring)] focus:outline-none disabled:opacity-60 ${
              inlineHint ? 'border-terracotta focus:border-terracotta' : 'border-line focus:border-marigold'
            }`}
          />
          {showCounter && (
            <span
              aria-live="polite"
              className="mt-1 block text-right text-xs tabular-nums text-muted"
            >
              {value.length} / {MAX_MESSAGE_LENGTH}
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-marigold px-3.5 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover disabled:opacity-45 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed sm:px-4"
        >
          <span className="hidden sm:inline">Send</span>
          <SendHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
