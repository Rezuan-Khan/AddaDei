import { useEffect, useState, type FormEvent } from 'react';
import {
  MAX_REPORT_NOTE_LENGTH,
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  type ReportReason,
} from '@/shared/chat-types';
import { BottomSheet } from '@/src/components/BottomSheet';

interface ReportSheetProps {
  open: boolean;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (reason: ReportReason, note: string) => void;
}

export function ReportSheet({
  open,
  submitting,
  error,
  onClose,
  onSubmit,
}: ReportSheetProps) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setReason(null);
      setNote('');
      setLocalError(null);
    }
  }, [open]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reason) {
      setLocalError('Select a reason before submitting your report.');
      return;
    }
    setLocalError(null);
    onSubmit(reason, note.trim());
  };

  const displayError = localError || error;

  return (
    <BottomSheet open={open} onClose={onClose} title="Report this chat">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="m-0 text-sm leading-relaxed text-muted">
          Reporting ends this chat, saves only the last 50 messages for human review (deleted
          after 90 days), and connects you with someone new.
        </p>

        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 block font-display text-sm font-bold text-ink">
            Choose a reason
          </legend>
          <div role="radiogroup" aria-label="Report reason" className="space-y-2">
            {REPORT_REASONS.map((value) => {
              const selected = reason === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setReason(value);
                    setLocalError(null);
                  }}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-[15px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-terracotta bg-terracotta-soft text-ink'
                      : 'border-line bg-canvas text-ink hover:bg-canvas-subtle'
                  }`}
                >
                  <span>{REPORT_REASON_LABELS[value]}</span>
                  <span
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                      selected
                        ? 'border-terracotta bg-terracotta'
                        : 'border-line-strong bg-transparent'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor="report-note" className="mb-1.5 block text-sm font-medium text-ink">
            Extra details <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="report-note"
            rows={2}
            maxLength={MAX_REPORT_NOTE_LENGTH}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Anything helpful for the reviewer…"
            className="block w-full resize-none rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted/80 focus:border-marigold focus:ring-2 focus:ring-[var(--focus-ring)] focus:outline-none"
          />
          <p className="mt-1 m-0 text-right text-xs tabular-nums text-muted">
            {note.length} / {MAX_REPORT_NOTE_LENGTH}
          </p>
        </div>

        {displayError && (
          <p
            role="alert"
            className="m-0 rounded-xl border border-terracotta/40 bg-terracotta-soft px-3.5 py-2.5 text-sm font-medium text-terracotta-text"
          >
            {displayError}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-canvas px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--terracotta-solid)] px-5 py-2.5 text-sm font-semibold text-[#FFFDF8] transition-colors hover:bg-terracotta-hover whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Submitting…' : 'Report and find next'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
