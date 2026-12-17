import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  REPORT_REASON_LABELS,
  type AnalyticsRange,
  type BrowserCategory,
} from '@/shared/chat-types';
import { HorizontalBreakdown, PairedBarChart } from '@/src/components/admin/AdminCharts';
import {
  AdminUnauthorizedError,
  adminDownloadAnalyticsCsv,
  adminFetch,
  formatDurationSeconds,
  formatPercent,
  type AdminAnalyticsResponse,
} from '@/src/lib/admin-api';

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '400d', label: '400d' },
];

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const BROWSER_LABELS: Record<BrowserCategory, string> = {
  chrome: 'Chrome',
  safari: 'Safari',
  firefox: 'Firefox',
  edge: 'Edge',
  opera: 'Opera',
  samsung: 'Samsung Internet',
  other: 'Other',
};

function heatmapCellClass(count: number, max: number): string {
  if (count <= 0 || max <= 0) return 'bg-canvas-subtle';
  const ratio = count / max;
  if (ratio <= 0.25) return 'bg-marigold/25';
  if (ratio <= 0.5) return 'bg-marigold/50';
  if (ratio <= 0.75) return 'bg-marigold/80';
  return 'bg-terracotta';
}

export function AdminAnalyticsPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heatmapTz, setHeatmapTz] = useState<'dhaka' | 'utc'>('dhaka');
  const [showAllFunnelDays, setShowAllFunnelDays] = useState(false);
  const [showAllSafetyDays, setShowAllSafetyDays] = useState(false);
  const reqRef = useRef(0);

  const load = useCallback(
    async (targetRange: AnalyticsRange) => {
      const reqId = ++reqRef.current;
      setLoading(true);
      setError(null);
      try {
        const res = await adminFetch<AdminAnalyticsResponse>(
          `/analytics?range=${encodeURIComponent(targetRange)}`,
        );
        if (reqId === reqRef.current) {
          setData(res);
        }
      } catch (err) {
        if (err instanceof AdminUnauthorizedError) {
          onUnauthorized();
          return;
        }
        if (reqId === reqRef.current) {
          setError('Could not load analytics.');
        }
      } finally {
        if (reqId === reqRef.current) {
          setLoading(false);
        }
      }
    },
    [onUnauthorized],
  );

  useEffect(() => {
    setShowAllFunnelDays(false);
    setShowAllSafetyDays(false);
    void load(range);
  }, [load, range]);

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    try {
      await adminDownloadAnalyticsCsv(range);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError('Could not export CSV right now.');
    } finally {
      setExporting(false);
    }
  };

  const safetyChartData = useMemo(() => {
    if (!data) return [];
    return data.days.map((d) => ({
      key: d.date,
      label: d.date.slice(5),
      tooltipLabel: d.date,
      primary: d.reports,
      secondary: d.bans,
    }));
  }, [data]);

  const reversedDays = useMemo(() => {
    if (!data) return [];
    return [...data.days].reverse();
  }, [data]);

  const visibleFunnelDays = useMemo(() => {
    if (reversedDays.length <= 30 || showAllFunnelDays) return reversedDays;
    return reversedDays.filter(
      (d) => d.visitors > 0 || d.startChatClicks > 0 || d.matchedUsers > 0 || d.matches > 0,
    );
  }, [reversedDays, showAllFunnelDays]);

  const visibleSafetyDays = useMemo(() => {
    if (reversedDays.length <= 14 || showAllSafetyDays) return reversedDays;
    return reversedDays.filter(
      (d) =>
        d.reports > 0 ||
        d.bans > 0 ||
        d.blocks > 0 ||
        d.autoFiltered > 0 ||
        d.turnstileFails > 0,
    );
  }, [reversedDays, showAllSafetyDays]);

  const summary = data?.summary;
  const heatmapGrid = data ? (heatmapTz === 'dhaka' ? data.heatmap.dhaka : data.heatmap.utc) : null;
  const tzShort = heatmapTz === 'dhaka' ? 'BST' : 'UTC';
  const tzLabel = heatmapTz === 'dhaka' ? 'Asia/Dhaka (UTC+6)' : 'UTC';

  const funnelBase = summary ? Math.max(summary.visitors, summary.startChatClicks, 1) : 1;
  const starterPctOfVisitors =
    summary && summary.visitors > 0
      ? Math.round((summary.startChatClicks / summary.visitors) * 100)
      : 0;
  const matchedPctOfVisitors =
    summary && summary.visitors > 0
      ? Math.round((summary.matchedUsers / summary.visitors) * 100)
      : 0;
  const matchedPctOfStarters =
    summary && summary.startChatClicks > 0
      ? Math.round((summary.matchedUsers / summary.startChatClicks) * 100)
      : 0;

  const browserRows = summary
    ? (Object.keys(BROWSER_LABELS) as BrowserCategory[])
        .map((key) => ({ label: BROWSER_LABELS[key], count: summary.browsers[key] ?? 0 }))
        .sort((a, b) => b.count - a.count)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Analytics
          </h1>
          <p className="mt-1 m-0 text-sm text-muted">
            Anonymous totals only — never live chat content, IPs, or personal data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exporting || loading}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-hover cursor-pointer disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{exporting ? 'Exporting…' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => void load(range)}
            disabled={loading}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-hover cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Analytics date range"
          className="grid w-full grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center"
        >
          {RANGE_OPTIONS.map((opt) => {
            const active = opt.value === range;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRange(opt.value)}
                className={`inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-marigold text-marigold-ink'
                    : 'text-ink hover:bg-surface-hover'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {data && data.days.length > 0 && (
          <p className="m-0 text-xs tabular-nums text-muted">
            {data.days.length === 1
              ? `${data.days[0].date} (UTC)`
              : `${data.days[0].date} to ${data.days[data.days.length - 1].date} (UTC)`}
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-terracotta/40 bg-terracotta-soft px-4 py-3 text-sm font-medium text-terracotta-text"
        >
          {error}
        </div>
      )}

      {loading && !summary ? (
        <p className="text-sm text-muted">Loading analytics…</p>
      ) : summary && data ? (
        <>
          <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs font-semibold text-muted">Visitors</dt>
              <dd className="mt-2 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                {summary.visitors}
              </dd>
              <p className="mt-1 m-0 text-xs tabular-nums text-muted">
                {summary.newVisitors} new · {summary.returningVisitors} returning
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs font-semibold text-muted">Chats started</dt>
              <dd className="mt-2 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                {summary.matches}
              </dd>
              <p className="mt-1 m-0 text-xs tabular-nums text-muted">
                {summary.endedChats} ended
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs font-semibold text-muted">Match success rate</dt>
              <dd className="mt-2 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                {formatPercent(summary.matchSuccessRate, 1)}
              </dd>
              <p className="mt-1 m-0 text-xs tabular-nums text-muted">
                {summary.queueMatched} of {summary.queueJoins} queue joins
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs font-semibold text-muted">Avg wait time</dt>
              <dd className="mt-2 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                {formatDurationSeconds(summary.avgWaitSec)}
              </dd>
              <p className="mt-1 m-0 text-xs text-muted">To find a match</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs font-semibold text-muted">Avg chat length</dt>
              <dd className="mt-2 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                {formatDurationSeconds(summary.avgChatSec)}
              </dd>
              <p className="mt-1 m-0 text-xs text-muted">Ended chats</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs font-semibold text-muted">Messages / chat</dt>
              <dd className="mt-2 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                {summary.endedChats > 0 ? summary.avgMessagesPerChat.toFixed(1) : '—'}
              </dd>
              <p className="mt-1 m-0 text-xs text-muted">Average count only</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs font-semibold text-muted">Report rate</dt>
              <dd className="mt-2 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                {summary.reportRatePer100 !== null ? summary.reportRatePer100.toFixed(1) : '—'}
              </dd>
              <p className="mt-1 m-0 text-xs text-muted">Reports per 100 chats</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs font-semibold text-muted">Next-skip rate</dt>
              <dd className="mt-2 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                {formatPercent(summary.nextSkipRate, 1)}
              </dd>
              <p className="mt-1 m-0 text-xs text-muted">Ended within 30 seconds</p>
            </div>
          </dl>

          {/* Conversion funnel */}
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="m-0 font-display text-base font-bold text-ink">Conversion funnel</h2>
            <p className="mt-0.5 m-0 text-xs text-muted">
              Visitors vs people who pressed Start chatting vs people who got matched.
            </p>

            <div className="mt-4 space-y-3">
              {[
                {
                  label: 'Visitors',
                  count: summary.visitors,
                  meta: summary.visitors > 0 ? '100%' : '0%',
                  barClass: 'fill-marigold/65',
                },
                {
                  label: 'Pressed Start chatting',
                  count: summary.startChatClicks,
                  meta: `${starterPctOfVisitors}% of visitors`,
                  barClass: 'fill-marigold',
                },
                {
                  label: 'Got matched',
                  count: summary.matchedUsers,
                  meta: `${matchedPctOfVisitors}% of visitors · ${matchedPctOfStarters}% of starters`,
                  barClass: 'fill-leaf',
                },
              ].map((step) => {
                const widthPct =
                  step.count > 0 ? Math.max(2, Math.min(100, (step.count / funnelBase) * 100)) : 0;
                return (
                  <div key={step.label}>
                    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-ink">{step.label}</span>
                      <span className="tabular-nums text-muted">
                        <strong className="font-semibold text-ink">{step.count}</strong> ·{' '}
                        {step.meta}
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 100 10"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="block h-2.5 w-full overflow-hidden rounded bg-canvas-subtle"
                    >
                      {widthPct > 0 && (
                        <rect width={widthPct} height="10" className={step.barClass} />
                      )}
                    </svg>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 font-display text-sm font-bold text-ink">Per-day funnel</h3>
                {reversedDays.length > 30 && (
                  <button
                    type="button"
                    onClick={() => setShowAllFunnelDays((v) => !v)}
                    className="inline-flex min-h-[44px] items-center text-xs font-semibold text-leaf-text underline-offset-4 hover:underline cursor-pointer"
                  >
                    {showAllFunnelDays
                      ? 'Hide zero-activity days'
                      : `Show all ${reversedDays.length} days`}
                  </button>
                )}
              </div>
              {visibleFunnelDays.length === 0 ? (
                <p className="m-0 text-sm text-muted">No funnel activity in this range yet.</p>
              ) : (
                <div className="max-h-72 overflow-x-auto overflow-y-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                    <thead className="sticky top-0 bg-surface">
                      <tr className="border-b border-line text-xs font-semibold text-muted">
                        <th className="py-2 pr-4 font-semibold">Date (UTC)</th>
                        <th className="py-2 px-3 text-right font-semibold">Visitors</th>
                        <th className="py-2 px-3 text-right font-semibold">Started</th>
                        <th className="py-2 px-3 text-right font-semibold">Matched</th>
                        <th className="py-2 px-3 text-right font-semibold">Match rate</th>
                        <th className="py-2 pl-3 text-right font-semibold">Avg wait</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {visibleFunnelDays.map((d) => {
                        const rate =
                          d.queueJoins > 0
                            ? `${Math.round((d.queueMatched / d.queueJoins) * 100)}%`
                            : '—';
                        return (
                          <tr key={d.date}>
                            <td className="py-2 pr-4 font-medium text-ink">{d.date}</td>
                            <td className="py-2 px-3 text-right text-ink">{d.visitors}</td>
                            <td className="py-2 px-3 text-right text-ink">{d.startChatClicks}</td>
                            <td className="py-2 px-3 text-right text-ink">{d.matchedUsers}</td>
                            <td className="py-2 px-3 text-right text-muted">{rate}</td>
                            <td className="py-2 pl-3 text-right text-muted">
                              {formatDurationSeconds(d.avgWaitSec)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* Chat length & Language/region mode */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <HorizontalBreakdown
                title="Chat length distribution"
                subtitle="Duration of ended 1-to-1 chats."
                barClass="fill-marigold"
                rows={[
                  { label: 'Under 1 min', count: summary.lengthBuckets.under1m },
                  { label: '1–5 min', count: summary.lengthBuckets.oneTo5m },
                  { label: '5–15 min', count: summary.lengthBuckets.fiveTo15m },
                  { label: '15+ min', count: summary.lengthBuckets.over15m },
                ]}
              />
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <HorizontalBreakdown
                title="Language & region mode"
                subtitle="Preference chosen when pressing Start chatting."
                barClass="fill-leaf"
                rows={[
                  { label: 'Anyone worldwide', count: summary.regionModes.worldwide },
                  { label: 'Only Bangladesh', count: summary.regionModes.bd },
                ]}
              />
              <dl className="mt-5 m-0 grid grid-cols-3 gap-4 border-t border-line pt-4">
                <div>
                  <dt className="text-xs font-medium text-muted">Queue joins</dt>
                  <dd className="mt-0.5 m-0 font-display text-lg font-bold tabular-nums text-ink">
                    {summary.queueJoins}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">Matched</dt>
                  <dd className="mt-0.5 m-0 font-display text-lg font-bold tabular-nums text-ink">
                    {summary.queueMatched}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">Ended ≤ 30s</dt>
                  <dd className="mt-0.5 m-0 font-display text-lg font-bold tabular-nums text-ink">
                    {summary.shortChats30s}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          {/* Peak hours heatmap */}
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="m-0 font-display text-base font-bold text-ink">
                  Peak hours heatmap
                </h2>
                <p className="mt-0.5 m-0 text-xs text-muted">
                  Chats started by hour of day and day of week · {tzLabel}
                </p>
              </div>
              <div
                role="tablist"
                aria-label="Heatmap timezone"
                className="flex items-center gap-1 rounded-xl border border-line bg-canvas p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={heatmapTz === 'dhaka'}
                  onClick={() => setHeatmapTz('dhaka')}
                  className={`inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    heatmapTz === 'dhaka'
                      ? 'bg-marigold text-marigold-ink'
                      : 'text-ink hover:bg-surface-hover'
                  }`}
                >
                  Bangladesh (BST)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heatmapTz === 'utc'}
                  onClick={() => setHeatmapTz('utc')}
                  className={`inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    heatmapTz === 'utc'
                      ? 'bg-marigold text-marigold-ink'
                      : 'text-ink hover:bg-surface-hover'
                  }`}
                >
                  UTC
                </button>
              </div>
            </div>

            {heatmapGrid && (
              <div className="mt-4 overflow-x-auto">
                <div
                  className="grid min-w-[660px] grid-cols-[2.75rem_repeat(24,minmax(0,1fr))] items-center gap-1"
                  role="img"
                  aria-label={`Heatmap of chats started by day of week and hour in ${tzLabel}. Peak hour bucket has ${data.heatmap.max} chats.`}
                >
                  <span aria-hidden="true" />
                  {HOURS.map((h) => (
                    <span
                      key={`hdr-${h}`}
                      className="text-center text-[11px] tabular-nums text-muted"
                    >
                      {h % 2 === 0 ? String(h).padStart(2, '0') : ''}
                    </span>
                  ))}

                  {DAY_NAMES.map((dayName, dayIdx) => (
                    <Fragment key={dayName}>
                      <span className="pr-1 text-xs font-medium text-muted">{dayName}</span>
                      {HOURS.map((h) => {
                        const count = heatmapGrid[dayIdx]?.[h] ?? 0;
                        const hourStr = String(h).padStart(2, '0');
                        const label = `${dayName} ${hourStr}:00 ${tzShort}: ${count} ${count === 1 ? 'chat' : 'chats'}`;
                        return (
                          <div
                            key={`${dayName}-${h}`}
                            title={label}
                            aria-label={label}
                            className={`h-6 rounded-sm ${heatmapCellClass(count, data.heatmap.max)}`}
                          />
                        );
                      })}
                    </Fragment>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span className="tabular-nums">Peak bucket: {data.heatmap.max} chats</span>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span>Less</span>
                <span className="h-3 w-3 rounded-sm bg-canvas-subtle" />
                <span className="h-3 w-3 rounded-sm bg-marigold/25" />
                <span className="h-3 w-3 rounded-sm bg-marigold/50" />
                <span className="h-3 w-3 rounded-sm bg-marigold/80" />
                <span className="h-3 w-3 rounded-sm bg-terracotta" />
                <span>More</span>
              </div>
            </div>
          </section>

          {/* Audience & Traffic */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <HorizontalBreakdown
                title="Returning vs new visitors"
                subtitle="Based on HMAC-hashed device IDs — counts only."
                barClass="fill-marigold"
                rows={[
                  { label: 'New visitors', count: summary.newVisitors },
                  { label: 'Returning visitors', count: summary.returningVisitors },
                ]}
              />
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <HorizontalBreakdown
                title="Traffic sources"
                subtitle="Grouped from referrer domain only."
                barClass="fill-leaf"
                rows={[
                  { label: 'Direct', count: summary.sources.direct },
                  { label: 'Google', count: summary.sources.google },
                  { label: 'Facebook', count: summary.sources.facebook },
                  { label: 'Other', count: summary.sources.other },
                ]}
              />
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <HorizontalBreakdown
                title="Device types"
                barClass="fill-marigold"
                rows={[
                  { label: 'Mobile', count: summary.devices.mobile },
                  { label: 'Desktop', count: summary.devices.desktop },
                  { label: 'Tablet', count: summary.devices.tablet },
                ]}
              />
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <HorizontalBreakdown
                title="Browsers"
                barClass="fill-leaf"
                rows={browserRows}
              />
            </section>
          </div>

          {/* Top 10 countries */}
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="m-0 font-display text-base font-bold text-ink">
              Top 10 countries
            </h2>
            <p className="mt-0.5 m-0 text-xs text-muted">
              Aggregate visitor counts only — never linked to individual chats.
            </p>
            {summary.topCountries.length === 0 ? (
              <p className="mt-4 m-0 text-sm text-muted">
                No country counts recorded in this range yet. Country totals populate automatically
                when traffic arrives behind a proxy or CDN providing geo headers.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                {(() => {
                  const countrySum = summary.topCountries.reduce((s, c) => s + c.count, 0);
                  return summary.topCountries.map((c) => {
                    const pct = countrySum > 0 ? Math.round((c.count / countrySum) * 100) : 0;
                    const barW = countrySum > 0 ? Math.max(1.5, (c.count / countrySum) * 100) : 0;
                    return (
                      <div key={c.code}>
                        <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                          <span className="min-w-0 truncate font-medium text-ink">
                            {c.name}{' '}
                            <span className="text-xs font-normal text-muted">{c.code}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-muted">
                            {c.count} ({pct}%)
                          </span>
                        </div>
                        <svg
                          viewBox="0 0 100 8"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                          className="block h-2 w-full overflow-hidden rounded bg-canvas-subtle"
                        >
                          <rect width={barW} height="8" className="fill-marigold" />
                        </svg>
                      </div>
                    );
                  });
                })()}
              </div>
            )}
          </section>

          {/* Safety metrics */}
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="m-0 font-display text-base font-bold text-ink">Safety metrics</h2>
            <p className="mt-0.5 m-0 text-xs text-muted">
              Moderation and automated safety totals — counts only, no message content.
            </p>

            <dl className="mt-4 m-0 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-4 sm:grid-cols-4 lg:grid-cols-7">
              <div>
                <dt className="text-xs font-medium text-muted">Reports</dt>
                <dd className="mt-0.5 m-0 font-display text-xl font-bold tabular-nums text-ink">
                  {summary.reports}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Bans</dt>
                <dd className="mt-0.5 m-0 font-display text-xl font-bold tabular-nums text-ink">
                  {summary.bans}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Blocks</dt>
                <dd className="mt-0.5 m-0 font-display text-xl font-bold tabular-nums text-ink">
                  {summary.blocks}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Auto-filtered</dt>
                <dd className="mt-0.5 m-0 font-display text-xl font-bold tabular-nums text-ink">
                  {summary.autoFiltered}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Self-harm popups</dt>
                <dd className="mt-0.5 m-0 font-display text-xl font-bold tabular-nums text-ink">
                  {summary.selfHarmPopups}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Age reminders</dt>
                <dd className="mt-0.5 m-0 font-display text-xl font-bold tabular-nums text-ink">
                  {summary.ageReminders}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Turnstile fails</dt>
                <dd className="mt-0.5 m-0 font-display text-xl font-bold tabular-nums text-ink">
                  {summary.turnstileFails}
                </dd>
              </div>
            </dl>

            <div className="mt-6 grid grid-cols-1 gap-6 border-t border-line pt-6 lg:grid-cols-2">
              <PairedBarChart
                title="Reports & bans per day"
                ariaLabel="Daily reports and bans over the selected date range"
                data={safetyChartData}
                primaryLabel="Reports"
                secondaryLabel="Bans"
                primaryClass="fill-terracotta"
                secondaryClass="fill-line-strong"
                emptyText="No reports or bans recorded in this range."
              />
              <div>
                <h3 className="m-0 font-display text-sm font-bold text-ink">Reports by reason</h3>
                <HorizontalBreakdown
                  barClass="fill-terracotta"
                  rows={[
                    {
                      label: REPORT_REASON_LABELS.underage_or_unsafe,
                      count: summary.reportsByReason.underage_or_unsafe,
                    },
                    {
                      label: REPORT_REASON_LABELS.abuse_or_harassment,
                      count: summary.reportsByReason.abuse_or_harassment,
                    },
                    {
                      label: REPORT_REASON_LABELS.spam_or_scam,
                      count: summary.reportsByReason.spam_or_scam,
                    },
                    {
                      label: REPORT_REASON_LABELS.bot_or_ai,
                      count: summary.reportsByReason.bot_or_ai,
                    },
                  ]}
                />
              </div>
            </div>

            <div className="mt-6 border-t border-line pt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 font-display text-sm font-bold text-ink">
                  Daily reports by reason &amp; bans
                </h3>
                {reversedDays.length > 14 && (
                  <button
                    type="button"
                    onClick={() => setShowAllSafetyDays((v) => !v)}
                    className="inline-flex min-h-[44px] items-center text-xs font-semibold text-leaf-text underline-offset-4 hover:underline cursor-pointer"
                  >
                    {showAllSafetyDays
                      ? 'Show active days only'
                      : `Show all ${reversedDays.length} days`}
                  </button>
                )}
              </div>
              {visibleSafetyDays.length === 0 ? (
                <p className="m-0 text-sm text-muted">
                  No reports, bans, blocks, or filter events in this range.
                </p>
              ) : (
                <div className="max-h-72 overflow-x-auto overflow-y-auto">
                  <table className="w-full min-w-[660px] border-collapse text-left text-sm">
                    <thead className="sticky top-0 bg-surface">
                      <tr className="border-b border-line text-xs font-semibold text-muted">
                        <th className="py-2 pr-4 font-semibold">Date (UTC)</th>
                        <th className="py-2 px-2 text-right font-semibold">Reports</th>
                        <th className="py-2 px-2 text-right font-semibold">Underage</th>
                        <th className="py-2 px-2 text-right font-semibold">Abuse</th>
                        <th className="py-2 px-2 text-right font-semibold">Spam/scam</th>
                        <th className="py-2 px-2 text-right font-semibold">Bot/AI</th>
                        <th className="py-2 px-2 text-right font-semibold">Bans</th>
                        <th className="py-2 px-2 text-right font-semibold">Blocks</th>
                        <th className="py-2 pl-2 text-right font-semibold">Filtered</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {visibleSafetyDays.map((d) => (
                        <tr key={d.date}>
                          <td className="py-2 pr-4 font-medium text-ink">{d.date}</td>
                          <td className="py-2 px-2 text-right font-medium text-ink">{d.reports}</td>
                          <td className="py-2 px-2 text-right text-muted">
                            {d.reportsByReason.underage_or_unsafe}
                          </td>
                          <td className="py-2 px-2 text-right text-muted">
                            {d.reportsByReason.abuse_or_harassment}
                          </td>
                          <td className="py-2 px-2 text-right text-muted">
                            {d.reportsByReason.spam_or_scam}
                          </td>
                          <td className="py-2 px-2 text-right text-muted">
                            {d.reportsByReason.bot_or_ai}
                          </td>
                          <td className="py-2 px-2 text-right text-ink">{d.bans}</td>
                          <td className="py-2 px-2 text-right text-muted">{d.blocks}</td>
                          <td className="py-2 pl-2 text-right text-muted">{d.autoFiltered}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* Feedback ratings */}
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="m-0 font-display text-base font-bold text-ink">Feedback ratings</h2>
              {summary.feedbackRatings.average !== null && (
                <p className="m-0 text-sm font-semibold tabular-nums text-ink">
                  {summary.feedbackRatings.average.toFixed(1)} / 5{' '}
                  <span className="font-normal text-muted">
                    ({summary.feedbackRatings.total}{' '}
                    {summary.feedbackRatings.total === 1 ? 'rating' : 'ratings'})
                  </span>
                </p>
              )}
            </div>
            {summary.feedbackRatings.total === 0 ? (
              <p className="mt-3 m-0 text-sm text-muted">
                No rated feedback submitted in this range yet.
              </p>
            ) : (
              <HorizontalBreakdown
                barClass="fill-marigold"
                rows={[5, 4, 3, 2, 1].map((star) => ({
                  label: `${star} ${star === 1 ? 'star' : 'stars'}`,
                  count: summary.feedbackRatings.counts[star - 1] ?? 0,
                }))}
              />
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
