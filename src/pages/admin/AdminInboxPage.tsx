import { useCallback, useEffect, useState } from 'react';
import { Check, Inbox, RotateCcw, Trash2 } from 'lucide-react';
import type { SubmissionType } from '@/shared/chat-types';
import {
  AdminApiError,
  AdminUnauthorizedError,
  adminFetch,
  formatDateTime,
  type AdminSubmissionItem,
} from '@/src/lib/admin-api';

const TYPE_LABELS: Record<SubmissionType, string> = {
  feedback: 'Feedback',
  support: 'Support',
  feature_request: 'Feature request',
};

export function AdminInboxPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [items, setItems] = useState<AdminSubmissionItem[]>([]);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('open');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (typeFilter) params.set('type', typeFilter);
    if (statusFilter) params.set('status', statusFilter);
    const qs = params.toString() ? `?${params.toString()}` : '';
    try {
      const res = await adminFetch<{ submissions: AdminSubmissionItem[] }>(`/submissions${qs}`);
      setItems(res.submissions);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError('Could not load inbox messages.');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleStatus = async (item: AdminSubmissionItem) => {
    setBusyId(item.id);
    setError(null);
    try {
      await adminFetch(`/submissions/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: item.status === 'open' ? 'done' : 'open' }),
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

  const remove = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await adminFetch(`/submissions/${encodeURIComponent(id)}`, { method: 'DELETE' });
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
          Inbox
        </h1>
        <p className="mt-1 m-0 text-sm text-muted">
          Feedback, support messages, and feature requests sent through Adda Dei.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="inbox-type" className="mb-1 block text-xs font-semibold text-muted">
            Type
          </label>
          <select
            id="inbox-type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="">All types</option>
            <option value="support">Support</option>
            <option value="feedback">Feedback</option>
            <option value="feature_request">Feature request</option>
          </select>
        </div>

        <div>
          <label htmlFor="inbox-status" className="mb-1 block text-xs font-semibold text-muted">
            Status
          </label>
          <select
            id="inbox-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="open">Open / unread</option>
            <option value="done">Done</option>
            <option value="">All</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-terracotta/30 bg-terracotta-soft px-4 py-3 text-sm text-terracotta-text">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted">Loading inbox…</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <Inbox className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="mt-3 m-0 font-display text-base font-bold text-ink">Inbox is clear</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const busy = busyId === item.id;
            return (
              <article key={item.id} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-marigold/25 px-2 py-0.5 text-xs font-semibold text-ink">
                      {TYPE_LABELS[item.type]}
                    </span>
                    <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs capitalize text-muted">
                      {item.status}
                    </span>
                  </div>
                  <span className="text-xs tabular-nums text-muted">
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>

                <h2 className="mt-2 m-0 font-display text-lg font-bold text-ink">{item.subject}</h2>
                <p className="mt-2 rounded-xl border border-line bg-canvas px-3.5 py-3 whitespace-pre-wrap text-sm text-ink">
                  {item.message}
                </p>

                {item.contactEmail && (
                  <p className="mt-2 m-0 text-xs text-muted">
                    Reply email: <span className="font-medium text-ink">{item.contactEmail}</span>
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleStatus(item)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-canvas-subtle cursor-pointer disabled:opacity-60"
                  >
                    {item.status === 'open' ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mark done</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reopen</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(item.id)}
                    className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-muted hover:bg-terracotta-soft hover:text-terracotta-text cursor-pointer disabled:opacity-60"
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
