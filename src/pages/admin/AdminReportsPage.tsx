import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Ban, CheckCircle2, Flag, ShieldAlert, XCircle } from 'lucide-react';
import { REPORT_REASON_LABELS, REPORT_REASONS } from '@/shared/chat-types';
import {
  AdminApiError,
  AdminUnauthorizedError,
  BAN_DURATION_OPTIONS,
  adminFetch,
  formatDateTime,
  formatTimeOnly,
  severityBadgeClass,
  type AdminReportDetail,
  type AdminReportListItem,
  type BanDuration,
} from '@/src/lib/admin-api';
import { Link } from '@/src/lib/router';

export function AdminReportsPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [reports, setReports] = useState<AdminReportListItem[]>([]);
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState('open');
  const [date, setDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (reason) params.set('reason', reason);
    if (status) params.set('status', status);
    if (date) params.set('date', date);
    const qs = params.toString() ? `?${params.toString()}` : '';
    try {
      const res = await adminFetch<{ reports: AdminReportListItem[] }>(`/reports${qs}`);
      setReports(res.reports);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError('Could not load reports.');
    } finally {
      setLoading(false);
    }
  }, [reason, status, date, onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-4">
        <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Report queue
        </h1>
        <p className="mt-1 m-0 text-sm text-muted">
          Sorted by severity (Underage or unsafe first). Shows saved reports only — never live chats.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-4">
        <div>
          <label htmlFor="filter-status" className="mb-1 block text-xs font-semibold text-muted">
            Status
          </label>
          <select
            id="filter-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="reviewed">Reviewed</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-reason" className="mb-1 block text-xs font-semibold text-muted">
            Reason
          </label>
          <select
            id="filter-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="">All reasons</option>
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {REPORT_REASON_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-date" className="mb-1 block text-xs font-semibold text-muted">
            Date (UTC)
          </label>
          <input
            id="filter-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setReason('');
              setStatus('open');
              setDate('');
            }}
            className="min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 text-sm font-semibold text-ink hover:bg-canvas-subtle cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-terracotta/30 bg-terracotta-soft px-4 py-3 text-sm text-terracotta-text">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted">Loading reports…</p>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <Flag className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="mt-3 m-0 font-display text-base font-bold text-ink">No matching reports</p>
          <p className="mt-1 m-0 text-sm text-muted">
            Try switching the status filter or check back later.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((item) => (
            <Link
              key={item.id}
              to={`/admin/reports/${encodeURIComponent(item.id)}`}
              className="block rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-hover sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${severityBadgeClass(item.severity)}`}
                  >
                    {item.severity}
                  </span>
                  <span className="font-display text-base font-bold text-ink">
                    {REPORT_REASON_LABELS[item.reason]}
                  </span>
                  <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs font-medium capitalize text-muted">
                    {item.status}
                  </span>
                  {item.isRoomActive && (
                    <span className="rounded-md bg-terracotta-soft px-2 py-0.5 text-xs font-semibold text-terracotta-text">
                      Chat active
                    </span>
                  )}
                </div>
                <span className="text-xs tabular-nums text-muted">
                  {formatDateTime(item.createdAt)}
                </span>
              </div>

              {item.note && (
                <p className="mt-2 m-0 line-clamp-2 text-sm text-ink">{item.note}</p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span>ID: {item.id}</span>
                <span className="tabular-nums">{item.messageCount} saved message(s)</span>
                {item.reportedRef && <span>Reported ref: {item.reportedRef}</span>}
                {item.notesCount > 0 && <span>{item.notesCount} note(s)</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminReportDetailPage({
  reportId,
  onUnauthorized,
}: {
  reportId: string;
  onUnauthorized: () => void;
}) {
  const [report, setReport] = useState<AdminReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [banDuration, setBanDuration] = useState<BanDuration>('24h');
  const [banReason, setBanReason] = useState('');
  const [warningText, setWarningText] = useState('');
  const [noteText, setNoteText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<{ report: AdminReportDetail }>(
        `/reports/${encodeURIComponent(reportId)}`,
      );
      setReport(res.report);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not load report.');
    } finally {
      setLoading(false);
    }
  }, [reportId, onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await adminFetch<{ ok: boolean; message: string; report: AdminReportDetail }>(
        `/reports/${encodeURIComponent(reportId)}/action`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      setReport(res.report);
      setFeedback(res.message);
      setBanReason('');
      setWarningText('');
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!noteText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/reports/${encodeURIComponent(reportId)}/notes`, {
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
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/admin/reports"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to report queue</span>
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-terracotta/30 bg-terracotta-soft px-4 py-3 text-sm font-medium text-terracotta-text">
          {error}
        </div>
      )}
      {feedback && (
        <div role="status" className="rounded-xl border border-leaf/30 bg-leaf-soft px-4 py-3 text-sm font-medium text-leaf-text">
          {feedback}
        </div>
      )}

      {loading && !report ? (
        <p className="text-sm text-muted">Loading report…</p>
      ) : !report ? null : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left: metadata + transcript */}
          <div className="space-y-6 lg:col-span-2">
            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase ${severityBadgeClass(report.severity)}`}
                >
                  {report.severity}
                </span>
                <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs font-semibold capitalize text-ink">
                  {report.status}
                </span>
                {report.isRoomActive && (
                  <span className="rounded-md bg-terracotta-soft px-2 py-0.5 text-xs font-semibold text-terracotta-text">
                    Chat still active
                  </span>
                )}
              </div>

              <h1 className="mt-2 m-0 font-display text-2xl font-bold text-ink">
                {REPORT_REASON_LABELS[report.reason]}
              </h1>
              <p className="mt-1 m-0 text-xs text-muted">
                Report {report.id} · Submitted {formatDateTime(report.createdAt)} · Expires{' '}
                {formatDateTime(report.expiresAt)}
              </p>

              {report.note && (
                <div className="mt-4 rounded-xl border border-line bg-canvas px-4 py-3">
                  <p className="m-0 text-xs font-semibold text-muted">Reporter note</p>
                  <p className="mt-1 m-0 whitespace-pre-wrap text-sm text-ink">{report.note}</p>
                </div>
              )}

              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-muted">Reported ref</dt>
                  <dd className="m-0 font-mono font-semibold text-ink">{report.reportedRef ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-muted">Warnings</dt>
                  <dd className="m-0 font-semibold tabular-nums text-ink">{report.safetySummary.warnings}</dd>
                </div>
                <div>
                  <dt className="text-muted">Blocked msgs</dt>
                  <dd className="m-0 font-semibold tabular-nums text-ink">
                    {report.safetySummary.blockedMessages}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Distinct reporters</dt>
                  <dd className="m-0 font-semibold tabular-nums text-ink">
                    {report.safetySummary.distinctReporters}
                  </dd>
                </div>
              </dl>

              {report.activeBan && (
                <div className="mt-4 rounded-xl border border-terracotta/30 bg-terracotta-soft px-4 py-3 text-xs text-terracotta-text">
                  <strong>Active ban:</strong> {report.activeBan.banId} — {report.activeBan.reason} (
                  {report.activeBan.permanent || report.activeBan.expiresAt === null
                    ? 'Permanent'
                    : `until ${formatDateTime(report.activeBan.expiresAt)}`}
                  )
                </div>
              )}
            </section>

            {/* Saved transcript (up to 50 messages) */}
            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                <h2 className="m-0 font-display text-base font-bold text-ink">
                  Saved transcript ({report.messages.length} / 50 max)
                </h2>
                <span className="text-xs text-muted">Reported chat only</span>
              </div>

              {report.messages.length === 0 ? (
                <p className="mt-4 m-0 text-sm text-muted">
                  No messages were captured in this report snapshot.
                </p>
              ) : (
                <div className="mt-4 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
                  {report.messages.map((msg, idx) => {
                    const isReported = msg.sender === 'reported';
                    return (
                      <div
                        key={`${msg.sentAt}-${idx}`}
                        className={`rounded-xl border px-3.5 py-2.5 ${
                          isReported
                            ? 'border-terracotta/30 bg-terracotta-soft/60'
                            : 'border-line bg-canvas'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              isReported ? 'text-terracotta-text' : 'text-leaf-text'
                            }`}
                          >
                            {isReported ? 'Reported user' : 'Reporter'}
                          </span>
                          <span className="tabular-nums text-muted">{formatTimeOnly(msg.sentAt)}</span>
                        </div>
                        <p className="mt-1 m-0 whitespace-pre-wrap break-words text-sm text-ink">
                          {msg.text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right: actions + private notes */}
          <div className="space-y-6">
            <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
              <h2 className="m-0 font-display text-base font-bold text-ink">Moderation actions</h2>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction({ action: 'review' })}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-canvas-subtle cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark reviewed</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction({ action: 'dismiss' })}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-muted hover:bg-canvas-subtle hover:text-ink cursor-pointer disabled:opacity-60"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dismiss</span>
                </button>
              </div>

              {report.isRoomActive && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction({ action: 'end_chat' })}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-terracotta/40 bg-terracotta-soft px-3 text-sm font-semibold text-terracotta-text hover:opacity-90 cursor-pointer disabled:opacity-60"
                >
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  <span>End flagged chat</span>
                </button>
              )}

              <div className="space-y-2 border-t border-line pt-4">
                <label htmlFor="warn-msg" className="block text-xs font-semibold text-muted">
                  Send warning (optional custom message)
                </label>
                <input
                  id="warn-msg"
                  type="text"
                  maxLength={300}
                  value={warningText}
                  onChange={(e) => setWarningText(e.target.value)}
                  placeholder="Default community rules warning"
                  className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction({ action: 'warn', warningMessage: warningText })}
                  className="min-h-[44px] w-full rounded-xl bg-marigold px-4 text-sm font-semibold text-marigold-ink hover:bg-marigold-hover cursor-pointer disabled:opacity-60"
                >
                  Warn user
                </button>
              </div>

              <div className="space-y-2 border-t border-line pt-4">
                <label htmlFor="ban-duration" className="block text-xs font-semibold text-muted">
                  Ban reported user
                </label>
                <select
                  id="ban-duration"
                  value={banDuration}
                  onChange={(e) => setBanDuration(e.target.value as BanDuration)}
                  className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
                >
                  {BAN_DURATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={300}
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="Reason shown on ban page (optional)"
                  aria-label="Ban reason"
                  className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction({ action: 'ban', duration: banDuration, reason: banReason })
                  }
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--terracotta-solid)] px-4 text-sm font-semibold text-[#FFFDF8] hover:bg-terracotta-hover cursor-pointer disabled:opacity-60"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  <span>{banDuration === 'permanent' ? 'Permanent ban' : `Ban (${banDuration})`}</span>
                </button>

                {report.activeBan && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction({ action: 'unban' })}
                    className="min-h-[44px] w-full rounded-xl border border-line bg-canvas px-4 text-sm font-semibold text-leaf-text hover:bg-leaf-soft cursor-pointer disabled:opacity-60"
                  >
                    Unban user
                  </button>
                )}
              </div>
            </section>

            {/* Private notes */}
            <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
              <h2 className="m-0 font-display text-base font-bold text-ink">Private notes</h2>
              {report.notes.length === 0 ? (
                <p className="m-0 text-xs text-muted">No notes yet.</p>
              ) : (
                <ul className="m-0 list-none space-y-2 p-0">
                  {report.notes.map((n) => (
                    <li key={n.id} className="rounded-xl border border-line bg-canvas px-3 py-2 text-xs">
                      <p className="m-0 whitespace-pre-wrap text-ink">{n.text}</p>
                      <p className="mt-1 m-0 text-muted">
                        {n.author} · {formatDateTime(n.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={handleAddNote} className="space-y-2">
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add an internal note…"
                  aria-label="Private note"
                  className="w-full rounded-xl border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
                />
                <button
                  type="submit"
                  disabled={busy || !noteText.trim()}
                  className="min-h-[44px] w-full rounded-xl border border-line bg-canvas px-4 text-sm font-semibold text-ink hover:bg-canvas-subtle cursor-pointer disabled:opacity-60"
                >
                  Save note
                </button>
              </form>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
