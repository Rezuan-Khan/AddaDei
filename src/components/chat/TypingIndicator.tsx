export function TypingIndicator() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 px-4 py-1.5 text-sm text-muted sm:px-5"
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className="adda-typing-dot adda-typing-dot-1 h-1.5 w-1.5 rounded-full bg-muted" />
        <span className="adda-typing-dot adda-typing-dot-2 h-1.5 w-1.5 rounded-full bg-muted" />
        <span className="adda-typing-dot adda-typing-dot-3 h-1.5 w-1.5 rounded-full bg-muted" />
      </span>
      <span>Stranger is typing…</span>
    </div>
  );
}
