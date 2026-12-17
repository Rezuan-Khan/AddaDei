import { useCallback, useEffect, useState } from 'react';
import { Check, Scale, X } from 'lucide-react';
import {
  AdminApiError,
  AdminUnauthorizedError,
  adminFetch,
  formatDateTime,
  type AdminAppealItem,
} from '@/src/lib/admin-api';

export function AdminAppealsPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [appeals, setAppeals] = useState<AdminAppealItem[]>([]);
  const [status, setStatus] = useState('open');
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    try {
      const res = await adminFetch<{ appeals: AdminAppealItem[] }>(`/appeals${qs}`);
      setAppeals(res.appeals);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError('Could not load appeals.');
    } finally {
      setLoading(false);
    }
  }, [status, onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (appeal: AdminAppealItem, decision: 'approved' | 'denied') => {
    setBusyId(appeal.id);
    setError(null);
    setNotice(null);
    try {
      await adminFetch(`/appeals/${encodeURIComponent(appeal.id)}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, response: replies[appeal.id] ?? '' }),
      });
      setNotice(
        decision === 'approved'
          ? `Approved appeal for ${appeal.banId} and unbanned.`
          : `Rejected appeal for ${appeal.banId}.`,
      );
      await load();
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not update appeal.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Appeals
          </h1>
          <p className="mt-1 m-0 text-sm text-muted">
            Approving an appeal immediately lifts the linked ban.
          </p>
        </div>
        <div>
          <label htmlFor="appeal-status" className="sr-only">
            Appeal status
          </label>
          <select
            id="appeal-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink"
          >
            <option value="open">Open</option>
            <option value="approved">Approved</option>
            <option value="denied">Rejected</option>
            <option value="">All</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-terracotta/30 bg-terracotta-soft px-4 py-3 text-sm text-terracotta-text">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-leaf/30 bg-leaf-soft px-4 py-3 text-sm text-leaf-text">
          {notice}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted">Loading appeals…</p>
      ) : appeals.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <Scale className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="mt-3 m-0 font-display text-base font-bold text-ink">No matching appeals</p>
        </div>
      ) : (
        <div className="space-y-4">
          {appeals.map((appeal) => {
            const busy = busyId === appeal.id;
            return (
              <article key={appeal.id} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-ink">{appeal.banId}</span>
                    <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs font-semibold capitalize text-ink">
                      {appeal.status === 'denied' ? 'Rejected' : appeal.status}
                    </span>
                    <span className="text-xs text-muted">
                      {appeal.banActive ? 'Ban active' : 'Ban inactive'}
                    </span>
                  </div>
                  <span className="text-xs tabular-nums text-muted">
                    {formatDateTime(appeal.createdAt)}
                  </span>
                </div>

                {appeal.banReason && (
                  <p className="mt-2 m-0 text-xs text-muted">
                    <strong className="text-ink">Original ban reason:</strong> {appeal.banReason}
                  </p>
                )}

                <p className="mt-3 rounded-xl border border-line bg-canvas px-3.5 py-3 whitespace-pre-wrap text-sm text-ink">
                  {appeal.message}
                </p>

                {appeal.contactEmail && (
                  <p className="mt-2 m-0 text-xs text-muted">
                    Contact email (optional): <span className="font-medium text-ink">{appeal.contactEmail}</span>
                  </p>
                )}

                {appeal.status === 'open' ? (
                  <div className="mt-4 space-y-2.5 border-t border-line pt-4">
                    <label htmlFor={`reply-${appeal.id}`} className="block text-xs font-semibold text-muted">
                      Short reply / note (saved with decision)
                    </label>
                    <textarea
                      id={`reply-${appeal.id}`}
                      rows={2}
                      maxLength={1000}
                      value={replies[appeal.id] ?? ''}
                      onChange={(e) =>
                        setReplies((prev) => ({ ...prev, [appeal.id]: e.target.value }))
                      }
                      placeholder="Optional short explanation…"
                      className="w-full rounded-xl border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decide(appeal, 'approved')}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-leaf px-4 text-sm font-semibold text-[#FFFDF8] hover:opacity-90 cursor-pointer disabled:opacity-60"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Approve &amp; unban</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decide(appeal, 'denied')}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--terracotta-solid)] px-4 text-sm font-semibold text-[#FFFDF8] hover:bg-terracotta-hover cursor-pointer disabled:opacity-60"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 border-t border-line pt-3 text-xs text-muted">
                    Reviewed by <strong className="text-ink">{appeal.reviewedBy ?? 'admin'}</strong>
                    {appeal.reviewedAt ? ` on ${formatDateTime(appeal.reviewedAt)}` : ''}.
                    {appeal.response && <p className="mt-1 m-0 text-ink">Reply: {appeal.response}</p>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
