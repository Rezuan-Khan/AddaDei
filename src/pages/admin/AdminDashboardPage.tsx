import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Minus,
  RefreshCw,
} from 'lucide-react';
import type { VolumeRange } from '@/shared/chat-types';
import { PairedBarChart } from '@/src/components/admin/AdminCharts';
import {
  AdminUnauthorizedError,
  adminFetch,
  formatClockShort,
  formatDurationSeconds,
  formatMinutes,
  formatPercentDelta,
  formatTimeOnly,
  type AdminDashboardSummary,
  type AdminLiveResponse,
  type AdminLiveSnapshot,
  type AdminVolumeResponse,
} from '@/src/lib/admin-api';
import { Link } from '@/src/lib/router';

const LIVE_POLL_MS = 5100;

const VOLUME_TABS: Array<{ value: VolumeRange; label: string; hint: string }> = [
  { value: '1h', label: 'Last 1 hour', hint: '5-minute buckets · UTC' },
  { value: '24h', label: '24 hours', hint: 'Hourly buckets · UTC' },
  { value: '3d', label: '3 days', hint: 'Daily totals · UTC' },
  { value: '7d', label: '7 days', hint: 'Daily totals · UTC' },
  { value: '30d', label: '30 days', hint: 'Daily totals · UTC' },
];

function LiveSparkline({ points }: { points: AdminLiveSnapshot['sparkline60m'] }) {
  const width = 360;
  const height = 56;
  const padY = 6;
  const usableH = height - padY * 2;
  const maxVal = points.reduce((m, p) => Math.max(m, p.chats), 0);
  const scaleMax = Math.max(1, maxVal);
  const count = Math.max(2, points.length);
  const stepX = width / (count - 1);

  const coords = points.map((p, i) => {
    const x = i * stepX;
    const y = padY + usableH - (p.chats / scaleMax) * usableH;
    return { x, y, ts: p.ts, chats: p.chats };
  });

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPoints =
    coords.length > 0
      ? `0,${height - padY} ${linePoints} ${width},${height - padY}`
      : '';

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-ink">Live chats — last 60 min</span>
        <span className="tabular-nums text-muted">Peak {maxVal}</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Sparkline of concurrent live chats over the last 60 minutes. Peak was ${maxVal}.`}
        className="block h-14 w-full"
      >
        <line
          x1="0"
          y1={height - padY}
          x2={width}
          y2={height - padY}
          className="stroke-line"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        {maxVal > 0 && areaPoints ? (
          <polygon points={areaPoints} className="fill-leaf/15" />
        ) : null}
        {linePoints ? (
          <polyline
            points={linePoints}
            fill="none"
            className={maxVal > 0 ? 'stroke-leaf' : 'stroke-line-strong'}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {coords.map((c, i) => {
          const hitW = width / points.length;
          return (
            <rect
              key={c.ts}
              x={i * hitW}
              y={0}
              width={hitW}
              height={height}
              className="fill-transparent"
            >
              <title>{`${formatClockShort(c.ts)} — ${c.chats} ${c.chats === 1 ? 'live chat' : 'live chats'}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-1 flex items-center justify-between text-xs tabular-nums text-muted">
        <span>60m ago</span>
        <span>30m ago</span>
        <span>Now</span>
      </div>
    </div>
  );
}

function DeltaRow({
  current,
  previous,
  invertTone = false,
  isDuration = false,
}: {
  current: number;
  previous: number;
  invertTone?: boolean;
  isDuration?: boolean;
}) {
  const delta = formatPercentDelta(current, previous, isDuration);
  const Icon =
    delta.direction === 'up'
      ? ArrowUpRight
      : delta.direction === 'down'
        ? ArrowDownRight
        : Minus;

  let tone = 'text-muted';
  if (delta.direction === 'up') {
    tone = invertTone ? 'text-terracotta-text' : 'text-leaf-text';
  } else if (delta.direction === 'down') {
    tone = invertTone ? 'text-leaf-text' : 'text-terracotta-text';
  }

  return (
    <span className={`mt-1 inline-flex items-center gap-1 text-xs font-medium tabular-nums ${tone}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{delta.label}</span>
    </span>
  );
}

export function AdminDashboardPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [data, setData] = useState<AdminDashboardSummary | null>(null);
  const [volumeRange, setVolumeRange] = useState<VolumeRange>('24h');
  const [volume, setVolume] = useState<AdminVolumeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [volumeLoading, setVolumeLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [volumeError, setVolumeError] = useState<string | null>(null);
  const volumeReqRef = useRef(0);

  const loadVolume = useCallback(
    async (range: VolumeRange, silent = false) => {
      const reqId = ++volumeReqRef.current;
      if (!silent) setVolumeLoading(true);
      setVolumeError(null);
      try {
        const res = await adminFetch<AdminVolumeResponse>(`/volume?range=${encodeURIComponent(range)}`);
        if (reqId === volumeReqRef.current) {
          setVolume(res);
        }
      } catch (err) {
        if (err instanceof AdminUnauthorizedError) {
          onUnauthorized();
          return;
        }
        if (reqId === volumeReqRef.current) {
          setVolumeError('Could not load chat volume.');
        }
      } finally {
        if (reqId === volumeReqRef.current) {
          setVolumeLoading(false);
        }
      }
    },
    [onUnauthorized],
  );

  const loadDashboard = useCallback(
    async (showSpinner = true) => {
      if (showSpinner) setLoading(true);
      setError(null);
      try {
        const res = await adminFetch<AdminDashboardSummary>('/dashboard');
        setData(res);
      } catch (err) {
        if (err instanceof AdminUnauthorizedError) {
          onUnauthorized();
          return;
        }
        setError('Could not load dashboard totals.');
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [onUnauthorized],
  );

  const pollLive = useCallback(async () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    try {
      const res = await adminFetch<AdminLiveResponse>('/live');
      setData((prev) =>
        prev
          ? {
              ...prev,
              ...res.queues,
              live: res.live,
              alerts: res.alerts,
            }
          : prev,
      );
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
      }
      // Keep previous snapshot on transient polling errors; full Refresh reports errors visibly.
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void loadDashboard(true);
  }, [loadDashboard]);

  useEffect(() => {
    void loadVolume(volumeRange);
  }, [loadVolume, volumeRange]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void pollLive();
    }, LIVE_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollLive();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [pollLive]);

  const handleRefresh = () => {
    void loadDashboard(true);
    void loadVolume(volumeRange);
  };

  const activeVolumeTab = VOLUME_TABS.find((t) => t.value === volumeRange) ?? VOLUME_TABS[1];

  const volumeChartData = useMemo(() => {
    if (!volume) return [];
    return volume.buckets.map((b) => ({
      key: `${b.ts}`,
      label: b.label,
      tooltipLabel:
        volume.granularity === '1d'
          ? new Date(b.ts).toISOString().slice(0, 10)
          : `${b.label} UTC`,
      primary: b.started,
      secondary: b.ended,
    }));
  }, [volume]);

  const liveCards = data
    ? [
        { label: 'Live chats', value: data.live.activeChats, hint: 'Active in memory' },
        { label: 'Users online', value: data.live.usersConnected, hint: 'Connected now' },
        { label: 'Waiting in queue', value: data.live.usersWaiting, hint: 'Seeking a match' },
      ]
    : [];

  const queueCards = data
    ? [
        {
          label: 'Reports waiting',
          value: data.reportsWaiting,
          to: '/admin/reports',
          urgent: data.reportsWaiting > 0,
        },
        {
          label: 'Flagged messages',
          value: data.unreviewedFlagged,
          to: '/admin/flagged',
          urgent: data.unreviewedFlagged > 0,
        },
        { label: 'Active bans', value: data.activeBans, to: '/admin/bans', urgent: false },
        {
          label: 'Open appeals',
          value: data.openAppeals,
          to: '/admin/appeals',
          urgent: data.openAppeals > 0,
        },
        {
          label: 'Unread inbox',
          value: data.unreadSubmissions,
          to: '/admin/inbox',
          urgent: data.unreadSubmissions > 0,
        },
      ]
    : [];

  const avgChatToday =
    data && data.today.endedChats > 0
      ? data.today.totalChatDurationSec / data.today.endedChats
      : 0;
  const avgChatYesterday =
    data && data.yesterday.endedChats > 0
      ? data.yesterday.totalChatDurationSec / data.yesterday.endedChats
      : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 m-0 text-sm text-muted">
            Live server counts, moderation queues, and today&apos;s anonymous totals.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-hover cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-terracotta/40 bg-terracotta-soft px-4 py-3 text-sm font-medium text-terracotta-text"
        >
          {error}
        </div>
      )}

      {data && data.alerts.length > 0 && (
        <section
          aria-label="Active alerts"
          role="status"
          className="rounded-2xl border border-terracotta/40 bg-terracotta-soft px-5 py-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-terracotta-text"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <h2 className="m-0 font-display text-sm font-bold text-terracotta-text">
                {data.alerts.length === 1 ? 'Attention needed' : `${data.alerts.length} alerts`}
              </h2>
              <ul className="mt-1.5 m-0 list-disc space-y-1 pl-4 text-sm text-ink">
                {data.alerts.map((alert) => (
                  <li key={alert.id}>{alert.message}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {loading && !data ? (
        <p className="text-sm text-muted">Loading overview…</p>
      ) : data ? (
        <>
          <section aria-label="Live now and moderation queues">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="m-0 font-display text-base font-bold text-ink">Live now</h2>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-leaf-soft px-2 py-0.5 text-xs font-semibold text-leaf-text">
                  <span className="h-2 w-2 rounded-full bg-leaf dark:bg-leaf-text" aria-hidden="true" />
                  Live
                </span>
              </div>
              <p className="m-0 text-xs tabular-nums text-muted" aria-live="polite">
                Auto-refreshes every 5s · Updated {formatTimeOnly(data.live.updatedAt)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {liveCards.map((card) => (
                <div
                  key={card.label}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4"
                >
                  <span className="text-xs font-semibold text-muted">{card.label}</span>
                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <span className="font-display text-3xl font-bold tabular-nums leading-none text-ink">
                      {card.value}
                    </span>
                    <span className="truncate text-xs text-muted">{card.hint}</span>
                  </div>
                </div>
              ))}

              {queueCards.map((card) => (
                <Link
                  key={card.to}
                  to={card.to}
                  className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-hover"
                >
                  <span className="text-xs font-semibold text-muted">{card.label}</span>
                  <div className="mt-3 flex items-end justify-between gap-2">
                    <span
                      className={`font-display text-3xl font-bold tabular-nums leading-none ${
                        card.urgent ? 'text-terracotta-text' : 'text-ink'
                      }`}
                    >
                      {card.value}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>

            <div className="mt-3 rounded-2xl border border-line bg-surface p-5">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                <dl className="m-0 grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-6">
                  <div>
                    <dt className="text-xs font-medium text-muted">Avg live chat age</dt>
                    <dd className="mt-1 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                      {formatMinutes(data.live.avgLiveChatMinutes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted">Longest live chat</dt>
                    <dd className="mt-1 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                      {formatMinutes(data.live.longestLiveChatMinutes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted">Peak concurrent today</dt>
                    <dd className="mt-1 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                      {data.live.peakConcurrentToday}
                    </dd>
                    <p className="mt-0.5 m-0 text-xs tabular-nums text-muted">
                      {data.live.peakConcurrentTodayAt !== null
                        ? `at ${formatClockShort(data.live.peakConcurrentTodayAt)}`
                        : 'No chats yet'}
                    </p>
                  </div>
                </dl>

                <div className="border-t border-line pt-4 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                  <LiveSparkline points={data.live.sparkline60m} />
                </div>
              </div>
            </div>
          </section>

          <section
            aria-label="Chats started over time"
            className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="m-0 font-display text-base font-bold text-ink">Chats started</h2>
                <p className="mt-0.5 m-0 text-xs text-muted">{activeVolumeTab.hint}</p>
              </div>
              <div
                role="tablist"
                aria-label="Chat volume range"
                className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-canvas p-1"
              >
                {VOLUME_TABS.map((tab) => {
                  const active = tab.value === volumeRange;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setVolumeRange(tab.value)}
                      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-marigold text-marigold-ink'
                          : 'text-ink hover:bg-surface-hover'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {volumeError ? (
              <p role="alert" className="mt-4 m-0 text-sm text-terracotta-text">
                {volumeError}
              </p>
            ) : volumeLoading && !volume ? (
              <p className="mt-4 m-0 text-sm text-muted">Loading chart…</p>
            ) : volume ? (
              <div className="mt-5">
                <dl className="m-0 mb-4 flex flex-wrap gap-x-8 gap-y-2 border-b border-line pb-4">
                  <div>
                    <dt className="text-xs font-medium text-muted">Total chats started</dt>
                    <dd className="mt-0.5 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                      {volume.totalStarted}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted">Total chats ended</dt>
                    <dd className="mt-0.5 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                      {volume.totalEnded}
                    </dd>
                  </div>
                </dl>
                <PairedBarChart
                  ariaLabel={`Chats started and ended over ${activeVolumeTab.label.toLowerCase()}`}
                  data={volumeChartData}
                  primaryLabel="Started"
                  secondaryLabel="Ended"
                  primaryClass="fill-marigold"
                  secondaryClass="fill-leaf"
                  emptyText={`No chats recorded in ${activeVolumeTab.label.toLowerCase()} yet.`}
                />
              </div>
            ) : null}
          </section>

          <section
            aria-label="Today's totals"
            className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 font-display text-base font-bold text-ink">
                Today&apos;s totals ({data.today.date} · UTC)
              </h2>
              <Link
                to="/admin/analytics"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-leaf-text underline-offset-4 hover:underline"
              >
                <span>Open full analytics</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <dl className="mt-4 m-0 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <dt className="text-xs font-medium text-muted">Visitors</dt>
                <dd className="mt-1 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                  {data.today.visitors}
                </dd>
                <DeltaRow current={data.today.visitors} previous={data.yesterday.visitors} />
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Matches</dt>
                <dd className="mt-1 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                  {data.today.matches}
                </dd>
                <DeltaRow current={data.today.matches} previous={data.yesterday.matches} />
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Avg chat length</dt>
                <dd className="mt-1 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                  {formatDurationSeconds(avgChatToday)}
                </dd>
                <DeltaRow current={avgChatToday} previous={avgChatYesterday} isDuration />
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Reports today</dt>
                <dd className="mt-1 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                  {data.today.reports}
                </dd>
                <DeltaRow
                  current={data.today.reports}
                  previous={data.yesterday.reports}
                  invertTone
                />
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Bans today</dt>
                <dd className="mt-1 m-0 font-display text-2xl font-bold tabular-nums text-ink">
                  {data.today.bans}
                </dd>
                <DeltaRow current={data.today.bans} previous={data.yesterday.bans} invertTone />
              </div>
            </dl>
          </section>

          <section
            aria-label="Privacy reminder"
            className="rounded-2xl border border-line bg-canvas-subtle px-5 py-4"
          >
            <p className="m-0 text-sm leading-relaxed text-muted">
              <strong className="text-ink">Privacy boundary:</strong> Live chats exist only in
              server memory. This panel shows counts only and can never open a live chat. Only
              explicitly reported chats (last 50 messages) and single auto-flagged messages
              (deleted after 7 days) are stored for moderation review.
            </p>
          </section>
        </>
      ) : null}
    </div>
  );
}
