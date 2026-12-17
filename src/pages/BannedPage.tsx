import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { MAX_APPEAL_LENGTH, type BanInfo } from '@/shared/chat-types';
import { SiteFooter } from '@/src/components/SiteFooter';
import { SiteHeader } from '@/src/components/SiteHeader';
import {
  clearCachedBan,
  getBrowserFingerprint,
  getOrCreateDeviceId,
  loadCachedBan,
  saveCachedBan,
} from '@/src/lib/device';
import { Link } from '@/src/lib/router';

function formatEndTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toUTCString();
  }
}

function formatRemaining(expiresAt: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((expiresAt - now) / 1000));
  if (diffSec <= 0) {
    return 'Ended — you can return to chat now.';
  }
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) {
    return `${days}d ${hours}h remaining`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m remaining`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s remaining`;
  }
  return `${secs}s remaining`;
}

export function BannedPage() {
  const [ban, setBan] = useState<BanInfo | null>(() => loadCachedBan());
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  const [banIdInput, setBanIdInput] = useState(() => loadCachedBan()?.banId ?? '');
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(() => loadCachedBan()?.appealSubmitted === true);

  // Never index or serve ads on the ban page.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/safety/ban-status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        deviceId: getOrCreateDeviceId(),
        fingerprint: getBrowserFingerprint(),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { banned?: boolean; ban?: BanInfo } | null) => {
        if (!active || !data) {
          return;
        }
        if (data.banned && data.ban) {
          setBan(data.ban);
          setBanIdInput(data.ban.banId);
          setSubmitted(data.ban.appealSubmitted);
          saveCachedBan(data.ban);
        } else {
          setBan(null);
          clearCachedBan();
        }
      })
      .catch(() => {
        // Keep cached view if offline.
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleCopyBanId = async () => {
    if (!ban) {
      return;
    }
    try {
      await navigator.clipboard.writeText(ban.banId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures.
    }
  };

  const handleSubmitAppeal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    const trimmedId = banIdInput.trim().toUpperCase();
    const trimmedMsg = message.trim();

    if (!trimmedId) {
      setSubmitError('Enter your Ban ID.');
      return;
    }
    if (trimmedMsg.length < 10) {
      setSubmitError('Write at least 10 characters explaining why this should be reviewed.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/appeals', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          banId: trimmedId,
          deviceId: getOrCreateDeviceId(),
          fingerprint: getBrowserFingerprint(),
          message: trimmedMsg,
          contactEmail: contactEmail.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setSubmitError(data.error ?? 'Could not submit appeal. Please try again.');
        return;
      }
      setSubmitted(true);
      setMessage('');
      if (ban) {
        const updated: BanInfo = { ...ban, appealSubmitted: true };
        setBan(updated);
        saveCachedBan(updated);
      }
    } catch {
      setSubmitError('Could not reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const isPermanent = ban !== null && (ban.permanent === true || ban.expiresAt === null);
  const isExpired = ban !== null && !isPermanent && ban.expiresAt !== null && ban.expiresAt <= now;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink">
      <SiteHeader />

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:py-16"
      >
        {loading && !ban ? (
          <p className="m-0 text-base text-muted">Checking access status…</p>
        ) : !ban || isExpired ? (
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {isExpired ? 'Your restriction has ended' : 'No active restriction'}
            </h1>
            <p className="mt-3 m-0 text-[15px] leading-relaxed text-muted">
              Your device is not currently restricted from chatting on Adda Dei.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/chat"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-marigold px-5 py-2.5 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap"
              >
                Go to chat
              </Link>
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-canvas px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Back to home</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
              <p className="m-0 text-sm font-semibold text-terracotta-text">
                {ban.kind === 'cooldown' ? 'Cooldown active' : 'Access restricted'}
              </p>
              <h1 className="mt-2 m-0 font-display text-2xl font-bold tracking-tight text-balance text-ink sm:text-3xl">
                {ban.kind === 'cooldown'
                  ? 'Chat access is paused for now.'
                  : isPermanent
                    ? 'You are permanently banned from chatting.'
                    : 'You are temporarily banned from chatting.'}
              </h1>
              <p className="mt-3 m-0 text-[15px] leading-relaxed text-muted">
                Reason: <span className="font-semibold text-ink">{ban.reason}</span>
              </p>

              <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-line pt-5 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-muted">Ban ID</dt>
                  <dd className="mt-1 m-0 flex items-center gap-2">
                    <span className="font-mono text-base font-semibold tabular-nums text-ink">
                      {ban.banId}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyBanId}
                      aria-label={copied ? 'Ban ID copied' : 'Copy Ban ID'}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-leaf-text" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-muted">Ends at</dt>
                  <dd className="mt-1 m-0 text-base font-semibold text-ink">
                    {isPermanent || ban.expiresAt === null ? 'Permanent' : formatEndTime(ban.expiresAt)}
                  </dd>
                  <p className="mt-0.5 m-0 text-sm tabular-nums text-muted">
                    {isPermanent || ban.expiresAt === null
                      ? 'Only an approved appeal can lift this ban.'
                      : formatRemaining(ban.expiresAt, now)}
                  </p>
                </div>
              </dl>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
              <h2 className="m-0 font-display text-xl font-bold text-ink">Submit an appeal</h2>
              <p className="mt-2 m-0 text-sm leading-relaxed text-muted">
                If you believe this restriction was a mistake, send one brief appeal for human
                review.
              </p>

              {submitted ? (
                <div
                  role="status"
                  className="mt-5 rounded-xl border border-leaf/30 bg-leaf-soft px-4 py-3.5 text-sm font-medium text-leaf-text"
                >
                  Your appeal for <span className="font-mono font-semibold">{ban.banId}</span> has
                  been received. A reviewer will look into it as soon as possible.
                </div>
              ) : (
                <form onSubmit={handleSubmitAppeal} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="appeal-ban-id"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Ban ID
                    </label>
                    <input
                      id="appeal-ban-id"
                      type="text"
                      value={banIdInput}
                      onChange={(e) => setBanIdInput(e.target.value)}
                      required
                      className="block min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 py-2 font-mono text-sm text-ink focus:border-marigold focus:ring-2 focus:ring-[var(--focus-ring)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="appeal-message"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      What happened?
                    </label>
                    <textarea
                      id="appeal-message"
                      rows={4}
                      maxLength={MAX_APPEAL_LENGTH}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      required
                      placeholder="Explain clearly why you believe this restriction should be lifted…"
                      className="block w-full resize-y rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-muted/80 focus:border-marigold focus:ring-2 focus:ring-[var(--focus-ring)] focus:outline-none"
                    />
                    <p className="mt-1 m-0 text-right text-xs tabular-nums text-muted">
                      {message.length} / {MAX_APPEAL_LENGTH}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="appeal-email"
                      className="mb-1.5 block text-sm font-medium text-ink"
                    >
                      Email address{' '}
                      <span className="font-normal text-muted">(optional, for a reply)</span>
                    </label>
                    <input
                      id="appeal-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="block min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 py-2 text-[15px] text-ink placeholder:text-muted/80 focus:border-marigold focus:ring-2 focus:ring-[var(--focus-ring)] focus:outline-none"
                    />
                  </div>

                  {submitError && (
                    <p
                      role="alert"
                      className="m-0 rounded-xl border border-terracotta/40 bg-terracotta-soft px-3.5 py-2.5 text-sm font-medium text-terracotta-text"
                    >
                      {submitError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-marigold px-6 py-2.5 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? 'Sending appeal…' : 'Submit appeal'}
                    </button>
                    <Link
                      to="/"
                      className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold text-ink underline-offset-4 hover:text-terracotta-text hover:underline"
                    >
                      Back to home
                    </Link>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
