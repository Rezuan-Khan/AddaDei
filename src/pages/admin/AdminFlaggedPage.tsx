import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Ban, Check, ShieldAlert, Trash2 } from 'lucide-react';
import {
  AdminApiError,
  AdminUnauthorizedError,
  BAN_DURATION_OPTIONS,
  FLAGGED_REASON_LABELS,
  adminFetch,
  formatDateTime,
  severityBadgeClass,
  type AdminFlaggedItem,
  type BanDuration,
} from '@/src/lib/admin-api';

export function AdminFlaggedPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [items, setItems] = useState<AdminFlaggedItem[]>([]);
  const [reason, setReason] = useState('');
  const [reviewedFilter, setReviewedFilter] = useState('false');
  const [durations, setDurations] = useState<Record<string, BanDuration>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (reason) params.set('reason', reason);
    if (reviewedFilter) params.set('reviewed', reviewedFilter);
    const qs = params.toString() ? `?${params.toString()}` : '';
    try {
      const res = await adminFetch<{ items: AdminFlaggedItem[] }>(`/flagged${qs}`);
      setItems(res.items);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError('Could not load flagged messages.');
    } finally {
      setLoading(false);
    }
  }, [reason, reviewedFilter, onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleReviewed = async (item: AdminFlaggedItem) => {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      await adminFetch(`/flagged/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewed: !item.reviewed }),
      });
      await load();
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const runAction = async (id: string, payload: Record<string, unknown>) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminFetch<{ ok: boolean; message: string }>(
        `/flagged/${encodeURIComponent(id)}/action`,
        { method: 'POST', body: JSON.stringify(payload) },
      );
      setNotice(res.message);
      await load();
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await adminFetch(`/flagged/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-4">
        <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Flagged messages
        </h1>
        <p className="mt-1 m-0 text-sm text-muted">
          Single automatically flagged messages (age-suspect, self-harm, spam, or blocked words). Auto-deleted after 7 days.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="flg-reason" className="mb-1 block text-xs font-semibold text-muted">
            Category
          </label>
          <select
            id="flg-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="">All categories</option>
            <option value="self_harm">Self-harm</option>
            <option value="underage">Age-suspect</option>
            <option value="spam">Spam</option>
            <option value="severe_word">Blocked word</option>
          </select>
        </div>

        <div>
          <label htmlFor="flg-reviewed" className="mb-1 block text-xs font-semibold text-muted">
            Review state
          </label>
          <select
            id="flg-reviewed"
            value={reviewedFilter}
            onChange={(e) => setReviewedFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="false">Unreviewed</option>
            <option value="true">Reviewed</option>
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
        <p className="text-sm text-muted">Loading flagged messages…</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <AlertTriangle className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="mt-3 m-0 font-display text-base font-bold text-ink">Nothing here right now</p>
          <p className="mt-1 m-0 text-sm text-muted">No flagged single messages match your filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const selectedDuration = durations[item.id] ?? '24h';
            const isBusy = busyId === item.id;
            return (
              <article key={item.id} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase ${severityBadgeClass(item.severity)}`}
                    >
                      {FLAGGED_REASON_LABELS[item.reason]}
                    </span>
                    <span className="text-xs text-muted">
                      {item.reviewed ? 'Reviewed' : 'Unreviewed'}
                    </span>
                    {item.isRoomActive && (
                      <span className="rounded-md bg-terracotta-soft px-2 py-0.5 text-xs font-semibold text-terracotta-text">
                        Chat active
                      </span>
                    )}
                  </div>
                  <span className="text-xs tabular-nums text-muted">
                    {formatDateTime(item.createdAt)} · Deletes {formatDateTime(item.expiresAt)}
                  </span>
                </div>

                <p className="mt-3 rounded-xl border border-line bg-canvas px-3.5 py-2.5 whitespace-pre-wrap break-words text-sm text-ink">
                  {item.text}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void toggleReviewed(item)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-canvas-subtle cursor-pointer disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.reviewed ? 'Mark unreviewed' : 'Mark reviewed'}</span>
                  </button>

                  {item.reason !== 'self_harm' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void runAction(item.id, { action: 'warn' })}
                        className="min-h-[44px] rounded-xl bg-marigold px-3 text-xs font-semibold text-marigold-ink hover:bg-marigold-hover cursor-pointer disabled:opacity-60"
                      >
                        Warn
                      </button>

                      <select
                        aria-label={`Ban duration for ${item.id}`}
                        value={selectedDuration}
                        onChange={(e) =>
                          setDurations((prev) => ({
                            ...prev,
                            [item.id]: e.target.value as BanDuration,
                          }))
                        }
                        className="min-h-[44px] rounded-xl border border-line-strong bg-canvas px-2.5 text-xs text-ink"
                      >
                        {BAN_DURATION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(item.id, { action: 'ban', duration: selectedDuration })
                        }
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[var(--terracotta-solid)] px-3 text-xs font-semibold text-[#FFFDF8] hover:bg-terracotta-hover cursor-pointer disabled:opacity-60"
                      >
                        <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ban</span>
                      </button>
                    </>
                  )}

                  {item.isRoomActive && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void runAction(item.id, { action: 'end_chat' })}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-terracotta/40 bg-terracotta-soft px-3 text-xs font-semibold text-terracotta-text hover:opacity-90 cursor-pointer disabled:opacity-60"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>End chat</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void remove(item.id)}
                    aria-label="Delete flagged message"
                    className="ml-auto inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-muted hover:bg-terracotta-soft hover:text-terracotta-text cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
