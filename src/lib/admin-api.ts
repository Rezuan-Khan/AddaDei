import type {
  AdminNote,
  AnalyticsRange,
  BanInfo,
  BrowserCategory,
  ChatLengthBuckets,
  DailyStats,
  FlaggedReason,
  ReportReason,
  SubmissionStatus,
  SubmissionType,
  TrafficSources,
  VolumeRange,
  WordEntry,
} from '@/shared/chat-types';

export type ReportSeverity = 'low' | 'medium' | 'high' | 'critical';
export type ReportStatus = 'open' | 'reviewed' | 'resolved' | 'dismissed';
export type BanDuration = '1h' | '24h' | '7d' | '30d' | 'permanent';

export interface AdminAuthStatus {
  authenticated: boolean;
  setupRequired: boolean;
  username: string | null;
}

export interface AdminLiveSnapshot {
  activeChats: number;
  usersConnected: number;
  usersWaiting: number;
  avgLiveChatMinutes: number;
  longestLiveChatMinutes: number;
  longestQueueWaitSec: number;
  peakConcurrentToday: number;
  peakConcurrentTodayAt: number | null;
  sparkline60m: Array<{ ts: number; chats: number }>;
  updatedAt: number;
}

export interface AdminAlert {
  id: string;
  severity: 'warning' | 'critical';
  message: string;
}

export interface AdminQueueCounts {
  reportsWaiting: number;
  activeBans: number;
  openAppeals: number;
  unreadSubmissions: number;
  unreviewedFlagged: number;
}

export interface AdminDashboardSummary extends AdminQueueCounts {
  today: DailyStats;
  yesterday: DailyStats;
  live: AdminLiveSnapshot;
  alerts: AdminAlert[];
}

export interface AdminLiveResponse {
  live: AdminLiveSnapshot;
  alerts: AdminAlert[];
  queues: AdminQueueCounts;
}

export interface AdminVolumeBucket {
  ts: number;
  label: string;
  started: number;
  ended: number;
}

export interface AdminVolumeResponse {
  range: VolumeRange;
  granularity: '5m' | '1h' | '1d';
  totalStarted: number;
  totalEnded: number;
  buckets: AdminVolumeBucket[];
}

export interface AdminAnalyticsDayRow {
  date: string;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
  startChatClicks: number;
  matchedUsers: number;
  queueJoins: number;
  queueMatched: number;
  avgWaitSec: number;
  matches: number;
  endedChats: number;
  avgChatSec: number;
  avgMessagesPerChat: number;
  shortChats30s: number;
  reports: number;
  reportsByReason: Record<ReportReason, number>;
  bans: number;
  blocks: number;
  autoFiltered: number;
  selfHarmPopups: number;
  ageReminders: number;
  turnstileFails: number;
}

export interface AdminAnalyticsResponse {
  range: AnalyticsRange;
  generatedAt: number;
  days: AdminAnalyticsDayRow[];
  summary: {
    visitors: number;
    newVisitors: number;
    returningVisitors: number;
    startChatClicks: number;
    matchedUsers: number;
    queueJoins: number;
    queueMatched: number;
    matchSuccessRate: number | null;
    avgWaitSec: number;
    matches: number;
    endedChats: number;
    totalMessages: number;
    avgChatSec: number;
    avgMessagesPerChat: number;
    shortChats30s: number;
    nextSkipRate: number | null;
    reportRatePer100: number | null;
    lengthBuckets: ChatLengthBuckets;
    devices: { mobile: number; tablet: number; desktop: number };
    browsers: Record<BrowserCategory, number>;
    sources: TrafficSources;
    regionModes: { worldwide: number; bd: number };
    topCountries: Array<{ code: string; name: string; count: number }>;
    reports: number;
    reportsByReason: Record<ReportReason, number>;
    bans: number;
    blocks: number;
    autoFiltered: number;
    selfHarmPopups: number;
    ageReminders: number;
    turnstileFails: number;
    feedbackRatings: {
      counts: [number, number, number, number, number];
      total: number;
      average: number | null;
    };
  };
  heatmap: {
    dhaka: number[][];
    utc: number[][];
    max: number;
  };
}

export interface AdminReportListItem {
  id: string;
  roomId: string;
  reporterRef: string | null;
  reportedRef: string | null;
  reason: ReportReason;
  severity: ReportSeverity;
  note: string;
  status: ReportStatus;
  notesCount: number;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  isRoomActive: boolean;
}

export interface AdminReportMessage {
  sender: 'reporter' | 'reported';
  text: string;
  sentAt: number;
}

export interface AdminReportDetail extends Omit<AdminReportListItem, 'notesCount' | 'messageCount'> {
  messages: AdminReportMessage[];
  notes: AdminNote[];
  activeBan: BanInfo | null;
  safetySummary: {
    warnings: number;
    blockedMessages: number;
    mildMessages: number;
    distinctReporters: number;
    banCount: number;
    isRestricted: boolean;
  };
}

export interface AdminFlaggedItem {
  id: string;
  roomId: string | null;
  deviceRef: string | null;
  reason: FlaggedReason;
  severity: ReportSeverity;
  text: string;
  reviewed: boolean;
  createdAt: number;
  expiresAt: number;
  isRoomActive: boolean;
}

export interface AdminBanItem {
  banId: string;
  deviceRef: string | null;
  kind: 'cooldown' | 'ban';
  reason: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number | null;
  permanent: boolean;
  appealSubmitted: boolean;
  liftedAt: number | null;
  isActive: boolean;
  notes: AdminNote[];
}

export interface AdminAppealItem {
  id: string;
  banId: string;
  deviceRef: string | null;
  message: string;
  contactEmail: string | null;
  status: 'open' | 'approved' | 'denied';
  response: string | null;
  reviewedBy: string | null;
  reviewedAt: number | null;
  createdAt: number;
  banReason: string | null;
  banActive: boolean;
}

export interface AdminSubmissionItem {
  id: string;
  type: SubmissionType;
  subject: string;
  message: string;
  contactEmail: string | null;
  rating?: number | null;
  status: SubmissionStatus;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

export interface AdminLogItem {
  id: string;
  actor: string;
  action: string;
  targetType: string;
  targetId: string | null;
  detail: string;
  ipRef: string | null;
  createdAt: number;
}

export type AdminWordEntry = WordEntry;
export type AdminDailyStats = DailyStats;

export class AdminUnauthorizedError extends Error {
  constructor() {
    super('Authentication required.');
    this.name = 'AdminUnauthorizedError';
  }
}

export class AdminApiError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (res.status === 401 && path !== '/auth/login') {
    throw new AdminUnauthorizedError();
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : 'Request failed. Please try again.';
    throw new AdminApiError(msg, res.status);
  }
  return data as T;
}

export async function adminDownloadAnalyticsCsv(range: AnalyticsRange): Promise<void> {
  const res = await fetch(`/api/admin/analytics/export?range=${encodeURIComponent(range)}`, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (res.status === 401) {
    throw new AdminUnauthorizedError();
  }
  if (!res.ok) {
    throw new AdminApiError('Could not export CSV right now.', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `adda-dei-analytics-${range}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatDateTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function formatTimeOnly(ts: number): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(11, 19);
  }
}

export function formatClockShort(ts: number): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(11, 16);
  }
}

export function formatDurationSeconds(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) {
    return '0s';
  }
  const sec = Math.round(totalSec);
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

export function formatMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return '0 min';
  }
  if (minutes < 10) {
    return `${minutes.toFixed(1)} min`;
  }
  return `${Math.round(minutes)} min`;
}

export function formatPercent(value: number | null, digits = 0): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  return `${digits > 0 ? value.toFixed(digits) : Math.round(value)}%`;
}

export interface DeltaIndicator {
  label: string;
  direction: 'up' | 'down' | 'flat';
}

export function formatPercentDelta(
  current: number,
  previous: number,
  isDuration = false,
): DeltaIndicator {
  if (current === 0 && previous === 0) {
    return { label: '0% vs yesterday', direction: 'flat' };
  }
  if (previous === 0) {
    return {
      label: isDuration
        ? `+${formatDurationSeconds(current)} vs yesterday`
        : `+${current} vs yesterday`,
      direction: 'up',
    };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) {
    return { label: '0% vs yesterday', direction: 'flat' };
  }
  return {
    label: `${pct > 0 ? '+' : ''}${pct}% vs yesterday`,
    direction: pct > 0 ? 'up' : 'down',
  };
}

export function severityBadgeClass(severity: ReportSeverity): string {
  switch (severity) {
    case 'critical':
      return 'bg-[var(--terracotta-solid)] text-[#FFFDF8]';
    case 'high':
      return 'bg-terracotta-soft text-terracotta-text border border-terracotta/30';
    case 'medium':
      return 'bg-marigold/25 text-ink border border-marigold/50';
    case 'low':
      return 'bg-canvas-subtle text-muted border border-line';
  }
}

export const FLAGGED_REASON_LABELS: Record<FlaggedReason, string> = {
  self_harm: 'Self-harm',
  underage: 'Age-suspect',
  spam: 'Spam',
  severe_word: 'Blocked word',
};

export const BAN_DURATION_OPTIONS: Array<{ value: BanDuration; label: string }> = [
  { value: '1h', label: '1 hour' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'permanent', label: 'Permanent' },
];
