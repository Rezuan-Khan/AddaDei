import { useState, type FormEvent } from 'react';
import { CheckCircle2, Send, Star } from 'lucide-react';
import type { SubmissionType } from '@/shared/chat-types';

interface SubmissionFormProps {
  defaultType?: SubmissionType;
  allowedTypes?: SubmissionType[];
  heading?: string;
  description?: string;
  idPrefix: string;
}

const TYPE_META: Record<
  SubmissionType,
  {
    label: string;
    subjectPlaceholder: string;
    messagePlaceholder: string;
    buttonLabel: string;
    successTitle: string;
    successBody: string;
  }
> = {
  feedback: {
    label: 'Feedback',
    subjectPlaceholder: 'For example: Bangla typing feels smooth on mobile',
    messagePlaceholder:
      'Share what worked well, what felt awkward, or a bug you ran into. Please do not paste private chat messages.',
    buttonLabel: 'Send feedback',
    successTitle: 'Thank you for your feedback',
    successBody:
      'Your note has been received in temporary server memory. Thank you for helping make Adda Dei better.',
  },
  support: {
    label: 'Support',
    subjectPlaceholder: 'For example: Connection keeps dropping on mobile data',
    messagePlaceholder:
      'Describe what happened, which device/browser you use, and any error text you saw.',
    buttonLabel: 'Send support message',
    successTitle: 'Support message received',
    successBody:
      'Your message has been received. If you left an email address, we can follow up there.',
  },
  feature_request: {
    label: 'Feature request',
    subjectPlaceholder: 'For example: Larger font option in settings',
    messagePlaceholder:
      'Explain the idea and how it would make anonymous text-only adda better.',
    buttonLabel: 'Send request',
    successTitle: 'Feature request received',
    successBody:
      'Thanks for sharing an idea while keeping Adda Dei simple and text-only.',
  },
};

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Okay',
  4: 'Good',
  5: 'Great',
};

const SIMPLE_EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,24}$/;

export function SubmissionForm({
  defaultType = 'feedback',
  allowedTypes,
  heading,
  description,
  idPrefix,
}: SubmissionFormProps) {
  const types = allowedTypes && allowedTypes.length > 0 ? allowedTypes : [defaultType];
  const [type, setType] = useState<SubmissionType>(defaultType);
  const [rating, setRating] = useState<number | null>(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedType, setSubmittedType] = useState<SubmissionType | null>(null);

  const meta = TYPE_META[type];

  const resetForm = () => {
    setSubject('');
    setMessage('');
    setContactEmail('');
    setRating(null);
    setError(null);
    setSubmittedType(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();
    const trimmedEmail = contactEmail.trim();

    if (trimmedSubject.length < 2 || trimmedSubject.length > 140) {
      setError('Subject must be between 2 and 140 characters.');
      return;
    }
    if (trimmedMessage.length < 10 || trimmedMessage.length > 2000) {
      setError('Message must be between 10 and 2000 characters.');
      return;
    }
    if (trimmedEmail.length > 0 && !SIMPLE_EMAIL_RE.test(trimmedEmail)) {
      setError('Enter a valid email address or leave the email field blank.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        type,
        subject: trimmedSubject,
        message: trimmedMessage,
        honeypot,
      };
      if (trimmedEmail) {
        payload.contactEmail = trimmedEmail;
      }
      if (type === 'feedback' && rating !== null) {
        payload.rating = rating;
      }

      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });

      let body: { ok?: boolean; error?: string } | null = null;
      try {
        body = (await res.json()) as { ok?: boolean; error?: string };
      } catch {
        body = null;
      }

      if (!res.ok || !body?.ok) {
        setError(body?.error || 'Could not send your message right now. Please try again.');
        return;
      }

      setSubmittedType(type);
      setSubject('');
      setMessage('');
      setContactEmail('');
      setRating(null);
    } catch {
      setError('Network error while sending. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedType) {
    const doneMeta = TYPE_META[submittedType];
    return (
      <div
        role="status"
        className="rounded-2xl border border-leaf/35 bg-leaf-soft px-6 py-8 text-center"
      >
        <CheckCircle2 className="mx-auto h-9 w-9 text-leaf-text" aria-hidden="true" />
        <h3 className="mt-3 m-0 font-display text-xl font-bold text-ink">{doneMeta.successTitle}</h3>
        <p className="mx-auto mt-2 max-w-[46ch] text-base leading-relaxed text-muted">
          {doneMeta.successBody}
        </p>
        <button
          type="button"
          onClick={resetForm}
          className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line bg-surface px-5 py-2.5 text-base font-semibold text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-7"
    >
      {heading || description ? (
        <div className="border-b border-line pb-4">
          {heading ? <h2 className="m-0 font-display text-xl font-bold text-ink">{heading}</h2> : null}
          {description ? (
            <p className="mt-1.5 m-0 text-sm leading-relaxed text-muted">{description}</p>
          ) : null}
        </div>
      ) : null}

      <div className="sr-only" aria-hidden="true">
        <label htmlFor={`${idPrefix}-website`}>Leave this field blank</label>
        <input
          id={`${idPrefix}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {types.length > 1 ? (
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-sm font-semibold text-ink">What is this about?</legend>
          <div className="flex flex-wrap gap-2">
            {types.map((item) => {
              const active = type === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setType(item);
                    if (item !== 'feedback') {
                      setRating(null);
                    }
                    setError(null);
                  }}
                  className={`inline-flex min-h-[48px] items-center justify-center rounded-xl border px-4 py-2 text-base font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-marigold bg-marigold text-marigold-ink'
                      : 'border-line bg-canvas text-ink hover:bg-canvas-subtle'
                  }`}
                >
                  {TYPE_META[item].label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {type === 'feedback' ? (
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-sm font-semibold text-ink">
            Overall experience <span className="font-normal text-muted">(optional)</span>
          </legend>
          <div className="grid grid-cols-5 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {[1, 2, 3, 4, 5].map((value) => {
              const selected = rating === value;
              const filled = rating !== null && value <= rating;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${value} out of 5 stars (${RATING_LABELS[value]})`}
                  onClick={() => setRating((prev) => (prev === value ? null : value))}
                  className={`inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl border px-2 text-base font-semibold tabular-nums transition-colors cursor-pointer sm:px-3 ${
                    selected
                      ? 'border-marigold bg-marigold text-marigold-ink'
                      : filled
                        ? 'border-marigold/60 bg-marigold/20 text-ink'
                        : 'border-line bg-canvas text-muted hover:bg-canvas-subtle hover:text-ink'
                  }`}
                >
                  <Star
                    className={`h-4 w-4 shrink-0 ${filled ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{value}</span>
                </button>
              );
            })}
            {rating !== null ? (
              <span className="col-span-5 text-sm font-medium text-muted sm:col-span-1 sm:ml-1">
                {RATING_LABELS[rating]}
              </span>
            ) : null}
          </div>
        </fieldset>
      ) : null}

      <div>
        <label htmlFor={`${idPrefix}-subject`} className="mb-1.5 block text-sm font-semibold text-ink">
          Subject
        </label>
        <input
          id={`${idPrefix}-subject`}
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          maxLength={140}
          required
          placeholder={meta.subjectPlaceholder}
          className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted/75"
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <label htmlFor={`${idPrefix}-message`} className="text-sm font-semibold text-ink">
            Message
          </label>
          <span className="text-xs tabular-nums text-muted">{message.length}/2000</span>
        </div>
        <textarea
          id={`${idPrefix}-message`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={5}
          maxLength={2000}
          required
          placeholder={meta.messagePlaceholder}
          className="w-full resize-y rounded-xl border border-line-strong bg-canvas px-3.5 py-3 text-[15px] leading-relaxed text-ink placeholder:text-muted/75"
        />
      </div>

      <div>
        <label htmlFor={`${idPrefix}-email`} className="mb-1.5 block text-sm font-semibold text-ink">
          Reply email <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id={`${idPrefix}-email`}
          type="email"
          autoComplete="email"
          value={contactEmail}
          onChange={(e) => setContactEmail(e.target.value)}
          maxLength={200}
          placeholder="you@example.com"
          className="min-h-[48px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2.5 text-base text-ink placeholder:text-muted/75"
        />
        <p className="mt-1.5 m-0 text-base leading-relaxed text-muted">
          Only needed if you would like a reply. Submissions stay in server memory temporarily and
          are never linked to any chat.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-terracotta/40 bg-terracotta-soft px-4 py-3 text-sm font-medium text-terracotta-text"
        >
          {error}
        </div>
      ) : null}

      <div className="pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-marigold px-6 py-2.5 text-base font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{submitting ? 'Sending…' : meta.buttonLabel}</span>
        </button>
      </div>
    </form>
  );
}
