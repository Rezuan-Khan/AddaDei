import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, RefreshCw } from 'lucide-react';
import {
  AdminUnauthorizedError,
  adminFetch,
  formatDateTime,
  type AdminLogItem,
} from '@/src/lib/admin-api';

export function AdminLogPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [entries, setEntries] = useState<AdminLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<{ entries: AdminLogItem[] }>('/log?limit=300');
      setEntries(res.entries);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError('Could not load action log.');
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Action log
          </h1>
          <p className="mt-1 m-0 text-sm text-muted">
            Sign-in successes and failures (with hashed IP prefix) and every moderation action.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-hover cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-terracotta/30 bg-terracotta-soft px-4 py-3 text-sm text-terracotta-text">
          {error}
        </div>
      )}

      {loading && entries.length === 0 ? (
        <p className="text-sm text-muted">Loading log…</p>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <ClipboardList className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="mt-3 m-0 font-display text-base font-bold text-ink">No log entries yet</p>
        </div>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {entries.map((entry) => {
            const isFailure = entry.action.includes('failure') || entry.action.includes('failed');
            return (
              <div
                key={entry.id}
                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                        isFailure
                          ? 'bg-terracotta-soft text-terracotta-text'
                          : 'border border-line bg-canvas text-ink'
                      }`}
                    >
                      {entry.action}
                    </span>
                    <span className="text-xs font-semibold text-ink">{entry.actor}</span>
                    {entry.targetId && (
                      <span className="font-mono text-xs text-muted">{entry.targetId}</span>
                    )}
                    {entry.ipRef && (
                      <span className="font-mono text-xs text-muted">IP#{entry.ipRef}</span>
                    )}
                  </div>
                  <p className="mt-1 m-0 break-words text-sm text-muted">{entry.detail}</p>
                </div>
                <span className="shrink-0 text-xs tabular-nums text-muted">
                  {formatDateTime(entry.createdAt)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
