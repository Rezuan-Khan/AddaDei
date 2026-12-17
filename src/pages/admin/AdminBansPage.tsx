import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Ban, ChevronDown, ChevronUp, Search, Trash2 } from 'lucide-react';
import {
  AdminApiError,
  AdminUnauthorizedError,
  BAN_DURATION_OPTIONS,
  adminFetch,
  formatDateTime,
  type AdminBanItem,
  type BanDuration,
} from '@/src/lib/admin-api';

export function AdminBansPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [bans, setBans] = useState<AdminBanItem[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'active' | 'all' | 'inactive'>('active');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editReason, setEditReason] = useState('');
  const [editDuration, setEditDuration] = useState<BanDuration | ''>('');
  const [noteText, setNoteText] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set('status', status);
    if (query.trim()) params.set('q', query.trim());
    try {
      const res = await adminFetch<{ bans: AdminBanItem[] }>(`/bans?${params.toString()}`);
      setBans(res.bans);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError('Could not load bans.');
    } finally {
      setLoading(false);
    }
  }, [query, status, onUnauthorized]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [load]);

  const toggleExpand = (ban: AdminBanItem) => {
    if (expandedId === ban.banId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(ban.banId);
    setEditReason(ban.reason);
    setEditDuration('');
    setNoteText('');
  };

  const patchBan = async (banId: string, body: Record<string, unknown>, message: string) => {
    setBusyId(banId);
    setError(null);
    setNotice(null);
    try {
      await adminFetch(`/bans/${encodeURIComponent(banId)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setNotice(message);
      setEditDuration('');
      await load();
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not update ban.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (event: FormEvent, banId: string) => {
    event.preventDefault();
    const payload: Record<string, unknown> = { reason: editReason.trim() };
    if (editDuration) {
      payload.duration = editDuration;
    }
    await patchBan(banId, payload, `Updated ${banId}.`);
  };

  const handleAddNote = async (event: FormEvent, banId: string) => {
    event.preventDefault();
    if (!noteText.trim()) return;
    setBusyId(banId);
    setError(null);
    try {
      await adminFetch(`/bans/${encodeURIComponent(banId)}/notes`, {
        method: 'POST',
        body: JSON.stringify({ text: noteText.trim() }),
      });
      setNoteText('');
      await load();
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not save note.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (banId: string) => {
    setBusyId(banId);
    setError(null);
    setNotice(null);
    try {
      await adminFetch(`/bans/${encodeURIComponent(banId)}`, { method: 'DELETE' });
      setNotice(`Removed ${banId}.`);
      if (expandedId === banId) setExpandedId(null);
      setBans((prev) => prev.filter((b) => b.banId !== banId));
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not delete ban.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-4">
        <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Ban list
        </h1>
        <p className="mt-1 m-0 text-sm text-muted">
          Search by Ban ID or reason. Edit durations, add private notes, unban, or remove records.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="ban-search" className="mb-1 block text-xs font-semibold text-muted">
            Search Ban ID or reason
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              id="ban-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="AD-1A2B3-4C5D6 or keyword"
              className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas pl-10 pr-3 text-sm text-ink"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ban-status" className="mb-1 block text-xs font-semibold text-muted">
            Status
          </label>
          <select
            id="ban-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'active' | 'all' | 'inactive')}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="active">Active</option>
            <option value="inactive">Expired / lifted</option>
            <option value="all">All</option>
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
        <p className="text-sm text-muted">Loading bans…</p>
      ) : bans.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <Ban className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="mt-3 m-0 font-display text-base font-bold text-ink">No matching bans</p>
        </div>
      ) : (
        <div className="space-y-3">
          {bans.map((ban) => {
            const expanded = expandedId === ban.banId;
            const busy = busyId === ban.banId;
            return (
              <article key={ban.banId} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink">{ban.banId}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                          ban.isActive
                            ? 'bg-[var(--terracotta-solid)] text-[#FFFDF8]'
                            : 'border border-line bg-canvas text-muted'
                        }`}
                      >
                        {ban.isActive ? (ban.permanent ? 'Permanent' : 'Active') : ban.liftedAt ? 'Lifted' : 'Expired'}
                      </span>
                      <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs capitalize text-muted">
                        {ban.kind}
                      </span>
                      {ban.appealSubmitted && (
                        <span className="rounded-md bg-marigold/25 px-2 py-0.5 text-xs font-semibold text-ink">
                          Appeal filed
                        </span>
                      )}
                    </div>
                    <p className="mt-2 m-0 text-sm text-ink">{ban.reason}</p>
                    <p className="mt-1 m-0 text-xs text-muted">
                      Created {formatDateTime(ban.createdAt)} ·{' '}
                      {ban.permanent || ban.expiresAt === null
                        ? 'Does not expire'
                        : `Ends ${formatDateTime(ban.expiresAt)}`}
                      {ban.deviceRef ? ` · Ref ${ban.deviceRef}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {ban.isActive ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void patchBan(ban.banId, { active: false }, `Unbanned ${ban.banId}.`)}
                        className="min-h-[44px] rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-leaf-text hover:bg-leaf-soft cursor-pointer disabled:opacity-60"
                      >
                        Unban
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => toggleExpand(ban)}
                      aria-expanded={expanded}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-canvas-subtle cursor-pointer"
                    >
                      <span>{expanded ? 'Close' : 'Edit / notes'}</span>
                      {expanded ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-4 grid grid-cols-1 gap-5 border-t border-line pt-4 lg:grid-cols-2">
                    <form onSubmit={(e) => void handleSaveEdit(e, ban.banId)} className="space-y-3">
                      <h2 className="m-0 font-display text-sm font-bold text-ink">Edit ban</h2>
                      <div>
                        <label
                          htmlFor={`reason-${ban.banId}`}
                          className="mb-1 block text-xs font-semibold text-muted"
                        >
                          Reason
                        </label>
                        <input
                          id={`reason-${ban.banId}`}
                          type="text"
                          maxLength={300}
                          value={editReason}
                          onChange={(e) => setEditReason(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`dur-${ban.banId}`}
                          className="mb-1 block text-xs font-semibold text-muted"
                        >
                          Change duration from now (optional)
                        </label>
                        <select
                          id={`dur-${ban.banId}`}
                          value={editDuration}
                          onChange={(e) => setEditDuration(e.target.value as BanDuration | '')}
                          className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
                        >
                          <option value="">Keep current end time</option>
                          {BAN_DURATION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={busy || !editReason.trim()}
                          className="min-h-[44px] rounded-xl bg-marigold px-4 text-xs font-semibold text-marigold-ink hover:bg-marigold-hover cursor-pointer disabled:opacity-60"
                        >
                          Save changes
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(ban.banId)}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-terracotta-text hover:bg-terracotta-soft cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove record</span>
                        </button>
                      </div>
                    </form>

                    <div className="space-y-3">
                      <h2 className="m-0 font-display text-sm font-bold text-ink">
                        Private notes ({ban.notes.length})
                      </h2>
                      {ban.notes.length === 0 ? (
                        <p className="m-0 text-xs text-muted">No notes yet.</p>
                      ) : (
                        <ul className="m-0 list-none space-y-2 p-0">
                          {ban.notes.map((n) => (
                            <li key={n.id} className="rounded-xl border border-line bg-canvas px-3 py-2 text-xs">
                              <p className="m-0 whitespace-pre-wrap text-ink">{n.text}</p>
                              <p className="mt-1 m-0 text-muted">
                                {n.author} · {formatDateTime(n.createdAt)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                      <form onSubmit={(e) => void handleAddNote(e, ban.banId)} className="flex flex-col gap-2">
                        <textarea
                          rows={2}
                          maxLength={1000}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Add an internal note…"
                          aria-label={`Private note for ${ban.banId}`}
                          className="w-full rounded-xl border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                        />
                        <button
                          type="submit"
                          disabled={busy || !noteText.trim()}
                          className="min-h-[44px] self-start rounded-xl border border-line bg-canvas px-4 text-xs font-semibold text-ink hover:bg-canvas-subtle cursor-pointer disabled:opacity-60"
                        >
                          Add note
                        </button>
                      </form>
                    </div>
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
