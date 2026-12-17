import fs from 'node:fs';
import type { IncomingMessage } from 'node:http';
import os from 'node:os';
import v8 from 'node:v8';
import express, { Router } from 'express';
import {
  getCountryName,
  isReportReason,
  type AnalyticsRange,
  type BrowserCategory,
  type ChatLengthBuckets,
  type DailyStats,
  type FlaggedReason,
  type ReportReason,
  type SubmissionStatus,
  type SubmissionType,
  type TrafficSources,
  type VolumeRange,
  type WordLanguage,
  type WordSeverity,
} from '../shared/chat-types.ts';
import {
  ADMIN_USERNAME_RE,
  clearAdminSessionCookie,
  createCredentialsRecord,
  enforceFailureDelay,
  hashPassword,
  readAdminSession,
  setAdminSessionCookie,
  signAdminToken,
  usernamesMatch,
  validateNewPassword,
  verifyPasswordConstant,
  type LoginThrottle,
} from './admin-auth.ts';
import { hmacHash } from './crypto-hash.ts';
import type { ChatEngine, LiveSnapshot } from './matchmaking.ts';
import {
  toPublicBanInfo,
  type BanRecord,
  type ReportRecord,
  type ReportStatus,
  type SafetyStore,
} from './safety-store.ts';

interface AdminRouterDeps {
  safetyStore: SafetyStore;
  chatEngine: ChatEngine;
  loginThrottle: LoginThrottle;
  isSameOrigin: (req: IncomingMessage) => boolean;
}

const REPORT_STATUSES = new Set<ReportStatus>(['open', 'reviewed', 'resolved', 'dismissed']);
const FLAGGED_REASONS = new Set<FlaggedReason>(['underage', 'self_harm', 'spam', 'severe_word']);
const SUBMISSION_TYPES = new Set<SubmissionType>(['feedback', 'support', 'feature_request']);
const SUBMISSION_STATUSES = new Set<SubmissionStatus>(['open', 'done']);
const WORD_LANGUAGES = new Set<WordLanguage>(['en', 'banglish', 'bn']);
const WORD_SEVERITIES = new Set<WordSeverity>(['block', 'mild']);
const APPEAL_STATUSES = new Set<'open' | 'approved' | 'denied'>(['open', 'approved', 'denied']);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const BAN_ID_RE = /^AD-[A-F0-9]{5}-[A-F0-9]{5}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{4,80}$/;

const BAN_DURATION_MS: Record<string, number> = {
  '1h': 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

const DEFAULT_WARNING_TEXT =
  'A moderator reviewed a recent report on your chat. Please follow the community rules or your access may be restricted.';

const VOLUME_RANGES = new Set<VolumeRange>(['1h', '24h', '3d', '7d', '30d']);
const ANALYTICS_RANGES = new Set<AnalyticsRange>(['today', 'yesterday', '7d', '30d', '90d', '400d']);
const BROWSER_KEYS: readonly BrowserCategory[] = [
  'chrome',
  'safari',
  'firefox',
  'edge',
  'opera',
  'samsung',
  'other',
];
const STATS_CACHE_TTL_MS = 5_000;
const STATS_CACHE_MAX = 64;
const HIGH_MEMORY_RATIO = 0.85;
const TURNSTILE_ALERT_THRESHOLD = 20;
const QUEUE_WAIT_ALERT_SEC = 60;
const BST_OFFSET_MS = 6 * 60 * 60 * 1000;

interface AdminAlert {
  id: string;
  severity: 'warning' | 'critical';
  message: string;
}

let cachedMemoryLimitBytes: number | null = null;
function readMemoryLimitBytes(): number {
  if (cachedMemoryLimitBytes !== null) {
    return cachedMemoryLimitBytes;
  }
  const candidates = ['/sys/fs/cgroup/memory.max', '/sys/fs/cgroup/memory/memory.limit_in_bytes'];
  for (const filePath of candidates) {
    try {
      const raw = fs.readFileSync(filePath, 'utf8').trim();
      if (raw && raw !== 'max') {
        const parsed = Number.parseInt(raw, 10);
        if (Number.isFinite(parsed) && parsed > 0 && parsed < 1e15) {
          cachedMemoryLimitBytes = parsed;
          return parsed;
        }
      }
    } catch {
      // Fall through to next cgroup path or os.totalmem().
    }
  }
  cachedMemoryLimitBytes = Math.max(1, os.totalmem());
  return cachedMemoryLimitBytes;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function evaluateAlerts(
  live: LiveSnapshot,
  todayReports: number,
  avgReportsPrev7d: number,
  turnstileFailsLastHour: number,
): AdminAlert[] {
  const alerts: AdminAlert[] = [];

  if (avgReportsPrev7d > 0 && todayReports > avgReportsPrev7d * 2 && todayReports >= 2) {
    alerts.push({
      id: 'reports_spike',
      severity: 'warning',
      message: `Reports today (${todayReports}) are more than 2× the 7-day average (${avgReportsPrev7d.toFixed(1)}/day).`,
    });
  }

  if (live.longestQueueWaitSec > QUEUE_WAIT_ALERT_SEC) {
    const mins = Math.floor(live.longestQueueWaitSec / 60);
    const secs = live.longestQueueWaitSec % 60;
    alerts.push({
      id: 'queue_wait',
      severity: 'warning',
      message: `Longest matching queue wait is ${mins}m ${secs}s (over 60 seconds).`,
    });
  }

  if (turnstileFailsLastHour >= TURNSTILE_ALERT_THRESHOLD) {
    alerts.push({
      id: 'turnstile_fails',
      severity: 'warning',
      message: `${turnstileFailsLastHour} human-check (Turnstile) failures recorded in the last hour.`,
    });
  }

  const memLimit = readMemoryLimitBytes();
  const rssRatio = process.memoryUsage().rss / memLimit;
  const heapStats = v8.getHeapStatistics();
  const heapRatio =
    heapStats.heap_size_limit > 0 ? heapStats.used_heap_size / heapStats.heap_size_limit : 0;
  const peakRatio = Math.max(rssRatio, heapRatio);
  if (peakRatio >= HIGH_MEMORY_RATIO) {
    alerts.push({
      id: 'memory_high',
      severity: 'critical',
      message: `Server memory usage is high (${Math.round(peakRatio * 100)}% of container/heap limit).`,
    });
  }

  return alerts;
}

function buildAnalyticsPayload(days: DailyStats[], range: AnalyticsRange) {
  let visitors = 0;
  let newVisitors = 0;
  let returningVisitors = 0;
  let startChatClicks = 0;
  let matchedUsers = 0;
  let queueJoins = 0;
  let queueMatched = 0;
  let totalWaitMs = 0;
  let waitSamples = 0;
  let matches = 0;
  let endedChats = 0;
  let totalChatDurationSec = 0;
  let totalMessages = 0;
  let shortChats30s = 0;
  let reports = 0;
  let bans = 0;
  let blocks = 0;
  let autoFiltered = 0;
  let selfHarmPopups = 0;
  let ageReminders = 0;
  let turnstileFails = 0;

  const lengthBuckets: ChatLengthBuckets = {
    under1m: 0,
    oneTo5m: 0,
    fiveTo15m: 0,
    over15m: 0,
  };
  const devices = { mobile: 0, tablet: 0, desktop: 0 };
  const browsers: Record<BrowserCategory, number> = {
    chrome: 0,
    safari: 0,
    firefox: 0,
    edge: 0,
    opera: 0,
    samsung: 0,
    other: 0,
  };
  const sources: TrafficSources = { direct: 0, google: 0, facebook: 0, other: 0 };
  const regionModes = { worldwide: 0, bd: 0 };
  const reportsByReason: Record<ReportReason, number> = {
    spam_or_scam: 0,
    bot_or_ai: 0,
    abuse_or_harassment: 0,
    underage_or_unsafe: 0,
  };
  const feedbackCounts: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  const countryTotals = new Map<string, number>();

  const utcGrid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  const dhakaGrid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));

  const compactDays = days.map((d) => {
    visitors += d.visitors;
    newVisitors += d.newVisitors;
    returningVisitors += d.returningVisitors;
    startChatClicks += d.startChatClicks;
    matchedUsers += d.matchedUsers;
    queueJoins += d.queueJoins;
    queueMatched += d.queueMatched;
    totalWaitMs += d.totalWaitMs;
    waitSamples += d.waitSamples;
    matches += d.matches;
    endedChats += d.endedChats;
    totalChatDurationSec += d.totalChatDurationSec;
    totalMessages += d.totalMessages;
    shortChats30s += d.shortChats30s;
    reports += d.reports;
    bans += d.bans;
    blocks += d.blocks;
    autoFiltered += d.autoFiltered;
    selfHarmPopups += d.selfHarmPopups;
    ageReminders += d.ageReminders;
    turnstileFails += d.turnstileFails;

    lengthBuckets.under1m += d.lengthBuckets.under1m;
    lengthBuckets.oneTo5m += d.lengthBuckets.oneTo5m;
    lengthBuckets.fiveTo15m += d.lengthBuckets.fiveTo15m;
    lengthBuckets.over15m += d.lengthBuckets.over15m;

    devices.mobile += d.devices.mobile;
    devices.tablet += d.devices.tablet;
    devices.desktop += d.devices.desktop;

    for (const key of BROWSER_KEYS) {
      browsers[key] += d.browsers[key] ?? 0;
    }

    sources.direct += d.sources.direct;
    sources.google += d.sources.google;
    sources.facebook += d.sources.facebook;
    sources.other += d.sources.other;

    regionModes.worldwide += d.regionModes.worldwide;
    regionModes.bd += d.regionModes.bd;

    reportsByReason.spam_or_scam += d.reportsByReason.spam_or_scam;
    reportsByReason.bot_or_ai += d.reportsByReason.bot_or_ai;
    reportsByReason.abuse_or_harassment += d.reportsByReason.abuse_or_harassment;
    reportsByReason.underage_or_unsafe += d.reportsByReason.underage_or_unsafe;

    for (let i = 0; i < 5; i += 1) {
      feedbackCounts[i] += d.feedbackRatings[i] ?? 0;
    }

    for (const [code, count] of Object.entries(d.countries)) {
      if (count > 0) {
        countryTotals.set(code, (countryTotals.get(code) ?? 0) + count);
      }
    }

    const parts = d.date.split('-');
    const year = Number.parseInt(parts[0] ?? '0', 10);
    const month = Number.parseInt(parts[1] ?? '0', 10);
    const dayNum = Number.parseInt(parts[2] ?? '0', 10);
    if (year > 0 && month > 0 && dayNum > 0) {
      for (let h = 0; h < 24; h += 1) {
        const count = d.hourChats[h] ?? 0;
        if (count <= 0) continue;
        const utcMs = Date.UTC(year, month - 1, dayNum, h);
        const utcDate = new Date(utcMs);
        utcGrid[utcDate.getUTCDay()][h] += count;
        const bstDate = new Date(utcMs + BST_OFFSET_MS);
        dhakaGrid[bstDate.getUTCDay()][bstDate.getUTCHours()] += count;
      }
    }

    return {
      date: d.date,
      visitors: d.visitors,
      newVisitors: d.newVisitors,
      returningVisitors: d.returningVisitors,
      startChatClicks: d.startChatClicks,
      matchedUsers: d.matchedUsers,
      queueJoins: d.queueJoins,
      queueMatched: d.queueMatched,
      avgWaitSec: d.waitSamples > 0 ? round1(d.totalWaitMs / d.waitSamples / 1000) : 0,
      matches: d.matches,
      endedChats: d.endedChats,
      avgChatSec: d.endedChats > 0 ? round1(d.totalChatDurationSec / d.endedChats) : 0,
      avgMessagesPerChat: d.endedChats > 0 ? round1(d.totalMessages / d.endedChats) : 0,
      shortChats30s: d.shortChats30s,
      reports: d.reports,
      reportsByReason: { ...d.reportsByReason },
      bans: d.bans,
      blocks: d.blocks,
      autoFiltered: d.autoFiltered,
      selfHarmPopups: d.selfHarmPopups,
      ageReminders: d.ageReminders,
      turnstileFails: d.turnstileFails,
    };
  });

  const topCountries = Array.from(countryTotals.entries())
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .slice(0, 10)
    .map(([code, count]) => ({ code, name: getCountryName(code), count }));

  let heatmapMax = 0;
  for (let day = 0; day < 7; day += 1) {
    for (let h = 0; h < 24; h += 1) {
      if (utcGrid[day][h] > heatmapMax) heatmapMax = utcGrid[day][h];
    }
  }

  const feedbackTotal = feedbackCounts.reduce((sum, c) => sum + c, 0);
  const feedbackWeighted = feedbackCounts.reduce((sum, c, idx) => sum + c * (idx + 1), 0);

  return {
    range,
    generatedAt: Date.now(),
    days: compactDays,
    summary: {
      visitors,
      newVisitors,
      returningVisitors,
      startChatClicks,
      matchedUsers,
      queueJoins,
      queueMatched,
      matchSuccessRate: queueJoins > 0 ? round1((queueMatched / queueJoins) * 100) : null,
      avgWaitSec: waitSamples > 0 ? round1(totalWaitMs / waitSamples / 1000) : 0,
      matches,
      endedChats,
      totalMessages,
      avgChatSec: endedChats > 0 ? round1(totalChatDurationSec / endedChats) : 0,
      avgMessagesPerChat: endedChats > 0 ? round1(totalMessages / endedChats) : 0,
      shortChats30s,
      nextSkipRate: endedChats > 0 ? round1((shortChats30s / endedChats) * 100) : null,
      reportRatePer100: matches > 0 ? round2((reports / matches) * 100) : null,
      lengthBuckets,
      devices,
      browsers,
      sources,
      regionModes,
      topCountries,
      reports,
      reportsByReason,
      bans,
      blocks,
      autoFiltered,
      selfHarmPopups,
      ageReminders,
      turnstileFails,
      feedbackRatings: {
        counts: feedbackCounts,
        total: feedbackTotal,
        average: feedbackTotal > 0 ? round2(feedbackWeighted / feedbackTotal) : null,
      },
    },
    heatmap: {
      dhaka: dhakaGrid,
      utc: utcGrid,
      max: heatmapMax,
    },
  };
}

function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

const ANALYTICS_CSV_HEADER = [
  'date',
  'visitors',
  'new_visitors',
  'returning_visitors',
  'start_chat_clicks',
  'matched_users',
  'queue_joins',
  'queue_matched',
  'avg_wait_sec',
  'chats_started',
  'chats_ended',
  'avg_chat_sec',
  'avg_messages_per_chat',
  'short_chats_30s',
  'len_under_1m',
  'len_1_to_5m',
  'len_5_to_15m',
  'len_15m_plus',
  'peak_concurrent_chats',
  'mode_worldwide',
  'mode_bd',
  'device_mobile',
  'device_tablet',
  'device_desktop',
  'source_direct',
  'source_google',
  'source_facebook',
  'source_other',
  'reports',
  'reports_spam',
  'reports_bot',
  'reports_abuse',
  'reports_underage',
  'bans',
  'blocks',
  'auto_filtered',
  'self_harm_popups',
  'age_reminders',
  'turnstile_fails',
] as const;

function buildAnalyticsCsv(days: DailyStats[]): string {
  const lines = [ANALYTICS_CSV_HEADER.join(',')];
  for (const d of days) {
    const avgWaitSec = d.waitSamples > 0 ? round1(d.totalWaitMs / d.waitSamples / 1000) : 0;
    const avgChatSec = d.endedChats > 0 ? round1(d.totalChatDurationSec / d.endedChats) : 0;
    const avgMsg = d.endedChats > 0 ? round1(d.totalMessages / d.endedChats) : 0;
    lines.push(
      [
        d.date,
        d.visitors,
        d.newVisitors,
        d.returningVisitors,
        d.startChatClicks,
        d.matchedUsers,
        d.queueJoins,
        d.queueMatched,
        avgWaitSec,
        d.matches,
        d.endedChats,
        avgChatSec,
        avgMsg,
        d.shortChats30s,
        d.lengthBuckets.under1m,
        d.lengthBuckets.oneTo5m,
        d.lengthBuckets.fiveTo15m,
        d.lengthBuckets.over15m,
        d.peakConcurrentChats,
        d.regionModes.worldwide,
        d.regionModes.bd,
        d.devices.mobile,
        d.devices.tablet,
        d.devices.desktop,
        d.sources.direct,
        d.sources.google,
        d.sources.facebook,
        d.sources.other,
        d.reports,
        d.reportsByReason.spam_or_scam,
        d.reportsByReason.bot_or_ai,
        d.reportsByReason.abuse_or_harassment,
        d.reportsByReason.underage_or_unsafe,
        d.bans,
        d.blocks,
        d.autoFiltered,
        d.selfHarmPopups,
        d.ageReminders,
        d.turnstileFails,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

function getIpHash(req: express.Request): string | null {
  // Use Express req.ip (computed via app.set('trust proxy', 1)) so a spoofed leftmost X-Forwarded-For
  // header cannot bypass the per-IP login lockout, while still recording a hashed IP on localhost.
  const raw = (req.ip || req.socket.remoteAddress || '').trim().replace(/^::ffff:/, '');
  return raw ? hmacHash('ip', raw) : null;
}

function shortHash(value: string | null): string | null {
  if (!value) return null;
  return value.slice(0, 12);
}

function serializeBan(ban: BanRecord, active: boolean) {
  return {
    banId: ban.banId,
    deviceRef: shortHash(ban.deviceHash),
    kind: ban.kind,
    reason: ban.reason,
    createdAt: ban.createdAt,
    updatedAt: ban.updatedAt,
    expiresAt: ban.permanent ? null : ban.expiresAt,
    permanent: ban.permanent || ban.expiresAt === null,
    appealSubmitted: ban.appealSubmitted,
    liftedAt: ban.liftedAt,
    isActive: active,
    notes: ban.notes,
  };
}

function serializeReportDetail(report: ReportRecord, store: SafetyStore, chatEngine: ChatEngine) {
  const rec = store.getSafetyRecord(report.reportedDeviceHash);
  const activeBan = store.findActiveBan({
    deviceHash: report.reportedDeviceHash,
    fingerprintHash: report.reportedFingerprintHash,
    ipHash: report.reportedIpHash,
  });
  return {
    id: report.id,
    roomId: report.roomId,
    reporterRef: shortHash(report.reporterDeviceHash),
    reportedRef: shortHash(report.reportedDeviceHash),
    reason: report.reason,
    severity: report.severity,
    note: report.note,
    messages: report.messages,
    status: report.status,
    notes: report.notes,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    expiresAt: report.expiresAt,
    isRoomActive: chatEngine.isRoomActive(report.roomId),
    activeBan: activeBan ? toPublicBanInfo(activeBan) : null,
    safetySummary: {
      warnings: rec.warnings,
      blockedMessages: rec.blockedMessages,
      mildMessages: rec.mildMessages,
      distinctReporters: rec.reporterHashes.length,
      banCount: rec.banCount,
      isRestricted: store.isRestricted(report.reportedDeviceHash),
    },
  };
}

function parseBanDuration(raw: unknown): { permanent: boolean; durationMs?: number; label: string } | null {
  if (raw === 'permanent') {
    return { permanent: true, label: 'permanent' };
  }
  if (typeof raw === 'string' && Object.prototype.hasOwnProperty.call(BAN_DURATION_MS, raw)) {
    return { permanent: false, durationMs: BAN_DURATION_MS[raw], label: raw };
  }
  return null;
}

export function createAdminRouter({
  safetyStore,
  chatEngine,
  loginThrottle,
  isSameOrigin,
}: AdminRouterDeps): Router {
  const router = Router();
  router.use(express.json({ limit: '64kb' }));

  let setupInProgress = false;

  // 5-second server-side cache for read-only admin count/analytics endpoints.
  const statsCache = new Map<string, { ts: number; value: unknown }>();
  const getCached = <T,>(key: string, compute: () => T): T => {
    const now = Date.now();
    const existing = statsCache.get(key);
    if (existing && now - existing.ts < STATS_CACHE_TTL_MS) {
      return existing.value as T;
    }
    const value = compute();
    if (!existing && statsCache.size >= STATS_CACHE_MAX) {
      const oldest = statsCache.keys().next().value;
      if (oldest !== undefined) statsCache.delete(oldest);
    }
    statsCache.set(key, { ts: now, value });
    return value;
  };

  // ---- Auth status (public to admin login screen) ----
  router.get('/auth/status', (req, res) => {
    const setupRequired = !safetyStore.hasAdminCredentials();
    const session = readAdminSession(req, safetyStore);
    res.json({
      authenticated: session !== null,
      setupRequired,
      username: session ? session.sub : null,
    });
  });

  // ---- One-time atomic initial admin setup (disabled permanently once claimed) ----
  router.post('/auth/setup', async (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Origin not allowed.' });
      return;
    }
    const ipHash = getIpHash(req);
    const ipKey = ipHash ?? 'unknown';
    if (loginThrottle.isLocked(ipKey)) {
      res.status(429).json({ ok: false, error: 'Too many attempts. Please wait and try again.' });
      return;
    }
    if (safetyStore.hasAdminCredentials() || setupInProgress) {
      res.status(403).json({ ok: false, error: 'Admin account is already set up.' });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!ADMIN_USERNAME_RE.test(rawUsername)) {
      loginThrottle.recordFailure(ipKey);
      res.status(400).json({
        ok: false,
        error: 'Username must be 3–32 characters using letters, numbers, dots, dashes, or underscores.',
      });
      return;
    }
    const passwordErr = validateNewPassword(rawPassword);
    if (passwordErr) {
      loginThrottle.recordFailure(ipKey);
      res.status(400).json({ ok: false, error: passwordErr });
      return;
    }

    setupInProgress = true;
    try {
      const creds = await createCredentialsRecord(rawUsername, rawPassword);
      if (safetyStore.hasAdminCredentials()) {
        res.status(403).json({ ok: false, error: 'Admin account is already set up.' });
        return;
      }
      safetyStore.setAdminCredentials(creds);
      safetyStore.addActionLog({
        actor: creds.username,
        action: 'admin_setup',
        targetType: 'auth',
        detail: 'Initial admin account created.',
        ipHash,
      });
      loginThrottle.reset(ipKey);
      setAdminSessionCookie(req, res, signAdminToken(creds));
      res.status(201).json({ ok: true, username: creds.username });
    } finally {
      setupInProgress = false;
    }
  });

  // ---- Username + password login (always bcrypt, ~500ms failure delay, 5/15m IP lockout) ----
  router.post('/auth/login', async (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Origin not allowed.' });
      return;
    }
    const startedAt = Date.now();
    const ipHash = getIpHash(req);
    const ipKey = ipHash ?? 'unknown';

    if (loginThrottle.isLocked(ipKey)) {
      safetyStore.addActionLog({
        actor: 'anonymous',
        action: 'admin_login_failure',
        targetType: 'auth',
        detail: 'Login attempt blocked during 15-minute lockout.',
        ipHash,
      });
      await enforceFailureDelay(startedAt);
      res.status(429).json({ ok: false, error: 'Wrong username or password' });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const passwordTooLong = rawPassword.length > 512;
    const creds = safetyStore.getAdminCredentials();

    // Always run a bcrypt comparison to avoid timing leaks on unknown usernames or unconfigured state.
    const passOk = passwordTooLong
      ? await verifyPasswordConstant('invalid-placeholder', null).then(() => false)
      : await verifyPasswordConstant(rawPassword, creds ? creds.passwordHash : null);
    const userOk = creds ? usernamesMatch(rawUsername, creds.username) : false;

    if (!creds || !userOk || !passOk) {
      const outcome = loginThrottle.recordFailure(ipKey);
      safetyStore.addActionLog({
        actor: 'anonymous',
        action: 'admin_login_failure',
        targetType: 'auth',
        detail: outcome.locked
          ? 'Wrong username or password (IP locked for 15 minutes).'
          : `Wrong username or password (attempt ${outcome.attempts}).`,
        ipHash,
      });
      await enforceFailureDelay(startedAt);
      res.status(401).json({ ok: false, error: 'Wrong username or password' });
      return;
    }

    loginThrottle.reset(ipKey);
    safetyStore.addActionLog({
      actor: creds.username,
      action: 'admin_login_success',
      targetType: 'auth',
      detail: 'Signed in.',
      ipHash,
    });
    setAdminSessionCookie(req, res, signAdminToken(creds));
    res.json({ ok: true, username: creds.username });
  });

  // ---- Authentication & same-origin gate for all remaining /api/admin/* routes ----
  router.use((req, res, next) => {
    const session = readAdminSession(req, safetyStore);
    if (!session) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isSameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Origin not allowed.' });
      return;
    }
    res.locals.adminUser = session.sub;
    next();
  });

  const getActor = (res: express.Response): string => String(res.locals.adminUser || 'admin');

  // ---- Logout ----
  router.post('/auth/logout', (req, res) => {
    const actor = getActor(res);
    clearAdminSessionCookie(req, res);
    safetyStore.addActionLog({
      actor,
      action: 'admin_logout',
      targetType: 'auth',
      detail: 'Signed out.',
      ipHash: getIpHash(req),
    });
    res.json({ ok: true });
  });

  // ---- Change password (requires current password; invalidates older cookies) ----
  router.post('/auth/change-password', async (req, res) => {
    const startedAt = Date.now();
    const actor = getActor(res);
    const ipHash = getIpHash(req);
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    const creds = safetyStore.getAdminCredentials();
    const currentOk = creds && currentPassword.length <= 512
      ? await verifyPasswordConstant(currentPassword, creds.passwordHash)
      : false;
    if (!creds || !currentOk) {
      safetyStore.addActionLog({
        actor,
        action: 'admin_password_change_failed',
        targetType: 'auth',
        detail: 'Current password did not match.',
        ipHash,
      });
      await enforceFailureDelay(startedAt);
      res.status(400).json({ ok: false, error: 'Current password is incorrect.' });
      return;
    }

    const pwErr = validateNewPassword(newPassword);
    if (pwErr) {
      res.status(400).json({ ok: false, error: pwErr });
      return;
    }

    const updated = {
      ...creds,
      passwordHash: await hashPassword(newPassword),
      sessionVersion: creds.sessionVersion + 1,
      updatedAt: Date.now(),
    };
    safetyStore.setAdminCredentials(updated);
    safetyStore.addActionLog({
      actor,
      action: 'admin_password_change',
      targetType: 'auth',
      detail: 'Password updated; older sessions invalidated.',
      ipHash,
    });
    setAdminSessionCookie(req, res, signAdminToken(updated));
    res.json({ ok: true });
  });

  // ---- Dashboard (read-only counts, cached 5s) ----
  router.get('/dashboard', (_req, res) => {
    const payload = getCached('dashboard', () => {
      const summary = safetyStore.getDashboardSummary();
      const live = chatEngine.getLiveSnapshot();
      const alerts = evaluateAlerts(
        live,
        summary.today.reports,
        summary.avgReportsPrev7d,
        safetyStore.getTurnstileFailsLastHour(),
      );
      return {
        reportsWaiting: summary.reportsWaiting,
        activeBans: summary.activeBans,
        openAppeals: summary.openAppeals,
        unreadSubmissions: summary.unreadSubmissions,
        unreviewedFlagged: summary.unreviewedFlagged,
        today: summary.today,
        yesterday: summary.yesterday,
        live,
        alerts,
      };
    });
    res.json(payload);
  });

  // ---- Live snapshot (read-only aggregate counts only, cached 5s) ----
  router.get('/live', (_req, res) => {
    const payload = getCached('live', () => {
      const summary = safetyStore.getDashboardSummary();
      const live = chatEngine.getLiveSnapshot();
      const alerts = evaluateAlerts(
        live,
        summary.today.reports,
        summary.avgReportsPrev7d,
        safetyStore.getTurnstileFailsLastHour(),
      );
      return {
        live,
        alerts,
        queues: {
          reportsWaiting: summary.reportsWaiting,
          activeBans: summary.activeBans,
          openAppeals: summary.openAppeals,
          unreadSubmissions: summary.unreadSubmissions,
          unreviewedFlagged: summary.unreviewedFlagged,
        },
      };
    });
    res.json(payload);
  });

  // ---- Chat volume over time (1h / 24h / 3d / 7d / 30d, cached 5s) ----
  router.get('/volume', (req, res) => {
    const raw = typeof req.query.range === 'string' ? req.query.range : '24h';
    const range: VolumeRange = VOLUME_RANGES.has(raw as VolumeRange) ? (raw as VolumeRange) : '24h';
    const payload = getCached(`volume:${range}`, () => safetyStore.getChatVolume(range));
    res.json(payload);
  });

  // ---- Full analytics (totals only, cached 5s) ----
  router.get('/analytics', (req, res) => {
    const raw = typeof req.query.range === 'string' ? req.query.range : '30d';
    const range: AnalyticsRange = ANALYTICS_RANGES.has(raw as AnalyticsRange)
      ? (raw as AnalyticsRange)
      : '30d';
    const payload = getCached(`analytics:${range}`, () =>
      buildAnalyticsPayload(safetyStore.getStatsForRange(range), range),
    );
    res.json(payload);
  });

  // ---- CSV export of daily totals (numbers & dates only, cached 5s) ----
  router.get('/analytics/export', (req, res) => {
    const raw = typeof req.query.range === 'string' ? req.query.range : '30d';
    const range: AnalyticsRange = ANALYTICS_RANGES.has(raw as AnalyticsRange)
      ? (raw as AnalyticsRange)
      : '30d';
    const csv = getCached(`analytics-csv:${range}`, () =>
      buildAnalyticsCsv(safetyStore.getStatsForRange(range)),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="adda-dei-analytics-${range}.csv"`);
    res.send(csv);
  });

  // ---- Report queue (saved reported chats only; never live chats) ----
  router.get('/reports', (req, res) => {
    const reasonRaw = typeof req.query.reason === 'string' ? req.query.reason : '';
    const statusRaw = typeof req.query.status === 'string' ? req.query.status : '';
    const dateRaw = typeof req.query.date === 'string' ? req.query.date : '';

    const items = safetyStore.listReports({
      reason: isReportReason(reasonRaw) ? reasonRaw : undefined,
      status: REPORT_STATUSES.has(statusRaw as ReportStatus) ? (statusRaw as ReportStatus) : undefined,
      date: DATE_KEY_RE.test(dateRaw) ? dateRaw : undefined,
    });

    res.json({
      reports: items.map((r) => ({
        id: r.id,
        roomId: r.roomId,
        reporterRef: shortHash(r.reporterDeviceHash),
        reportedRef: shortHash(r.reportedDeviceHash),
        reason: r.reason,
        severity: r.severity,
        note: r.note,
        status: r.status,
        notesCount: r.notes.length,
        messageCount: r.messageCount,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        expiresAt: r.expiresAt,
        isRoomActive: chatEngine.isRoomActive(r.roomId),
      })),
    });
  });

  router.get('/reports/:id', (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid report ID.' });
      return;
    }
    const report = safetyStore.getReport(id);
    if (!report) {
      res.status(404).json({ ok: false, error: 'Report not found.' });
      return;
    }
    res.json({ report: serializeReportDetail(report, safetyStore, chatEngine) });
  });

  router.patch('/reports/:id', (req, res) => {
    const id = req.params.id;
    const status = req.body?.status;
    if (!SAFE_ID_RE.test(id) || !REPORT_STATUSES.has(status)) {
      res.status(400).json({ ok: false, error: 'Invalid report status.' });
      return;
    }
    const updated = safetyStore.updateReportStatus(id, status);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Report not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'report_status',
      targetType: 'report',
      targetId: updated.id,
      detail: `Marked report as ${status}.`,
      ipHash: getIpHash(req),
    });
    res.json({ report: serializeReportDetail(updated, safetyStore, chatEngine) });
  });

  router.post('/reports/:id/notes', (req, res) => {
    const id = req.params.id;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!SAFE_ID_RE.test(id) || text.length === 0 || text.length > 1000) {
      res.status(400).json({ ok: false, error: 'Note must be between 1 and 1000 characters.' });
      return;
    }
    const note = safetyStore.addReportNote(id, getActor(res), text);
    if (!note) {
      res.status(404).json({ ok: false, error: 'Report not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'report_note_added',
      targetType: 'report',
      targetId: id,
      detail: 'Added private note.',
      ipHash: getIpHash(req),
    });
    res.status(201).json({ note });
  });

  router.post('/reports/:id/action', (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid report ID.' });
      return;
    }
    const report = safetyStore.getReport(id);
    if (!report) {
      res.status(404).json({ ok: false, error: 'Report not found.' });
      return;
    }

    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const actor = getActor(res);
    const ipHash = getIpHash(req);
    let summaryMessage = '';

    if (action === 'warn') {
      const customMsg =
        typeof req.body?.warningMessage === 'string' && req.body.warningMessage.trim().length > 0
          ? req.body.warningMessage.trim().slice(0, 300)
          : DEFAULT_WARNING_TEXT;
      safetyStore.recordManualWarning(report.reportedDeviceHash);
      const delivered = chatEngine.warnDevice(report.reportedDeviceHash, customMsg);
      safetyStore.updateReportStatus(report.id, 'resolved');
      summaryMessage = delivered > 0 ? 'Warning recorded and delivered.' : 'Warning recorded.';
      safetyStore.addActionLog({
        actor,
        action: 'report_warn',
        targetType: 'report',
        targetId: report.id,
        detail: summaryMessage,
        ipHash,
      });
    } else if (action === 'ban') {
      const parsed = parseBanDuration(req.body?.duration);
      if (!parsed) {
        res.status(400).json({ ok: false, error: 'Choose a valid ban duration.' });
        return;
      }
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim().length > 0
          ? req.body.reason.trim().slice(0, 300)
          : 'Moderator action following a user report';
      const rec = safetyStore.getSafetyRecord(report.reportedDeviceHash);
      rec.banCount += 1;
      const ban = safetyStore.issueBan({
        deviceHash: report.reportedDeviceHash,
        fingerprintHash: report.reportedFingerprintHash,
        ipHash: report.reportedIpHash,
        kind: 'ban',
        reason,
        durationMs: parsed.durationMs,
        permanent: parsed.permanent,
      });
      chatEngine.enforceBanByDevice(ban);
      safetyStore.updateReportStatus(report.id, 'resolved');
      summaryMessage = parsed.permanent
        ? `Permanent ban issued (${ban.banId}).`
        : `Temporary ${parsed.label} ban issued (${ban.banId}).`;
      safetyStore.addActionLog({
        actor,
        action: 'report_ban',
        targetType: 'report',
        targetId: report.id,
        detail: `${summaryMessage} Reason: ${reason}`,
        ipHash,
      });
    } else if (action === 'unban') {
      const lifted = safetyStore.unbanByDeviceHash(report.reportedDeviceHash);
      summaryMessage = lifted > 0 ? `Lifted ${lifted} active ban(s).` : 'No active bans found for this user.';
      safetyStore.addActionLog({
        actor,
        action: 'report_unban',
        targetType: 'report',
        targetId: report.id,
        detail: summaryMessage,
        ipHash,
      });
    } else if (action === 'dismiss') {
      safetyStore.updateReportStatus(report.id, 'dismissed');
      summaryMessage = 'Report dismissed.';
      safetyStore.addActionLog({
        actor,
        action: 'report_dismiss',
        targetType: 'report',
        targetId: report.id,
        detail: summaryMessage,
        ipHash,
      });
    } else if (action === 'review') {
      safetyStore.updateReportStatus(report.id, 'reviewed');
      summaryMessage = 'Report marked as reviewed.';
      safetyStore.addActionLog({
        actor,
        action: 'report_review',
        targetType: 'report',
        targetId: report.id,
        detail: summaryMessage,
        ipHash,
      });
    } else if (action === 'resolve') {
      safetyStore.updateReportStatus(report.id, 'resolved');
      summaryMessage = 'Report marked as resolved.';
      safetyStore.addActionLog({
        actor,
        action: 'report_resolve',
        targetType: 'report',
        targetId: report.id,
        detail: summaryMessage,
        ipHash,
      });
    } else if (action === 'end_chat') {
      const ended = safetyStore.isRoomFlagged(report.roomId)
        ? chatEngine.endFlaggedRoom(report.roomId)
        : false;
      summaryMessage = ended ? 'Flagged chat ended.' : 'That chat has already ended.';
      safetyStore.addActionLog({
        actor,
        action: 'room_end',
        targetType: 'room',
        targetId: report.roomId,
        detail: `${summaryMessage} (from report ${report.id})`,
        ipHash,
      });
    } else {
      res.status(400).json({ ok: false, error: 'Unsupported moderation action.' });
      return;
    }

    res.json({
      ok: true,
      message: summaryMessage,
      report: serializeReportDetail(report, safetyStore, chatEngine),
    });
  });

  // ---- Flagged single messages (7-day auto-delete) ----
  router.get('/flagged', (req, res) => {
    const reasonRaw = typeof req.query.reason === 'string' ? req.query.reason : '';
    const reviewedRaw = typeof req.query.reviewed === 'string' ? req.query.reviewed : '';
    const reviewed =
      reviewedRaw === 'true' ? true : reviewedRaw === 'false' ? false : undefined;

    const items = safetyStore.listFlaggedMessages({
      reason: FLAGGED_REASONS.has(reasonRaw as FlaggedReason)
        ? (reasonRaw as FlaggedReason)
        : undefined,
      reviewed,
    });
    res.json({
      items: items.map((f) => ({
        id: f.id,
        roomId: f.roomId,
        deviceRef: shortHash(f.deviceHash),
        reason: f.reason,
        severity: f.severity,
        text: f.text,
        reviewed: f.reviewed,
        createdAt: f.createdAt,
        expiresAt: f.expiresAt,
        isRoomActive: f.roomId ? chatEngine.isRoomActive(f.roomId) : false,
      })),
    });
  });

  router.patch('/flagged/:id', (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id) || typeof req.body?.reviewed !== 'boolean') {
      res.status(400).json({ ok: false, error: 'Invalid flagged message update.' });
      return;
    }
    const updated = safetyStore.markFlaggedReviewed(id, req.body.reviewed);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Flagged message not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'flagged_reviewed',
      targetType: 'flagged',
      targetId: id,
      detail: updated.reviewed ? 'Marked flagged message as reviewed.' : 'Reopened flagged message.',
      ipHash: getIpHash(req),
    });
    res.json({
      ok: true,
      item: {
        ...updated,
        deviceRef: shortHash(updated.deviceHash),
        isRoomActive: updated.roomId ? chatEngine.isRoomActive(updated.roomId) : false,
      },
    });
  });

  router.post('/flagged/:id/action', (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid flagged message ID.' });
      return;
    }
    const flagged = safetyStore.getFlaggedMessage(id);
    if (!flagged) {
      res.status(404).json({ ok: false, error: 'Flagged message not found.' });
      return;
    }

    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const actor = getActor(res);
    const ipHash = getIpHash(req);
    let summaryMessage = '';

    if (action === 'warn') {
      const msg =
        typeof req.body?.warningMessage === 'string' && req.body.warningMessage.trim().length > 0
          ? req.body.warningMessage.trim().slice(0, 300)
          : DEFAULT_WARNING_TEXT;
      safetyStore.recordManualWarning(flagged.deviceHash);
      const delivered = chatEngine.warnDevice(flagged.deviceHash, msg);
      safetyStore.markFlaggedReviewed(flagged.id, true);
      summaryMessage = delivered > 0 ? 'Warning recorded and delivered.' : 'Warning recorded.';
      safetyStore.addActionLog({
        actor,
        action: 'flagged_warn',
        targetType: 'flagged',
        targetId: flagged.id,
        detail: summaryMessage,
        ipHash,
      });
    } else if (action === 'ban') {
      const parsed = parseBanDuration(req.body?.duration);
      if (!parsed) {
        res.status(400).json({ ok: false, error: 'Choose a valid ban duration.' });
        return;
      }
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim().length > 0
          ? req.body.reason.trim().slice(0, 300)
          : `Moderator action (${flagged.reason.replace('_', ' ')})`;
      const rec = safetyStore.getSafetyRecord(flagged.deviceHash);
      rec.banCount += 1;
      const ban = safetyStore.issueBan({
        deviceHash: flagged.deviceHash,
        fingerprintHash: null,
        ipHash: null,
        kind: 'ban',
        reason,
        durationMs: parsed.durationMs,
        permanent: parsed.permanent,
      });
      chatEngine.enforceBanByDevice(ban);
      safetyStore.markFlaggedReviewed(flagged.id, true);
      summaryMessage = parsed.permanent
        ? `Permanent ban issued (${ban.banId}).`
        : `Temporary ${parsed.label} ban issued (${ban.banId}).`;
      safetyStore.addActionLog({
        actor,
        action: 'flagged_ban',
        targetType: 'flagged',
        targetId: flagged.id,
        detail: `${summaryMessage} Reason: ${reason}`,
        ipHash,
      });
    } else if (action === 'end_chat') {
      if (!flagged.roomId) {
        res.status(400).json({ ok: false, error: 'No room associated with this message.' });
        return;
      }
      const ended = chatEngine.endFlaggedRoom(flagged.roomId);
      safetyStore.markFlaggedReviewed(flagged.id, true);
      summaryMessage = ended ? 'Flagged chat ended.' : 'That chat has already ended.';
      safetyStore.addActionLog({
        actor,
        action: 'room_end',
        targetType: 'room',
        targetId: flagged.roomId,
        detail: `${summaryMessage} (from flagged message ${flagged.id})`,
        ipHash,
      });
    } else {
      res.status(400).json({ ok: false, error: 'Unsupported action.' });
      return;
    }

    res.json({
      ok: true,
      message: summaryMessage,
      isRoomActive: flagged.roomId ? chatEngine.isRoomActive(flagged.roomId) : false,
      reviewed: flagged.reviewed,
    });
  });

  router.delete('/flagged/:id', (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid flagged message ID.' });
      return;
    }
    const deleted = safetyStore.deleteFlaggedMessage(id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'Flagged message not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'flagged_deleted',
      targetType: 'flagged',
      targetId: id,
      detail: 'Deleted flagged message.',
      ipHash: getIpHash(req),
    });
    res.json({ ok: true });
  });

  // ---- End a flagged/reported room (strictly blocked for unflagged rooms) ----
  router.post('/rooms/:roomId/end', (req, res) => {
    const roomId = req.params.roomId;
    if (!SAFE_ID_RE.test(roomId)) {
      res.status(400).json({ ok: false, error: 'Invalid room ID.' });
      return;
    }
    if (!safetyStore.isRoomFlagged(roomId)) {
      res.status(403).json({ ok: false, error: 'Only reported or flagged chats can be ended.' });
      return;
    }
    const ended = chatEngine.endFlaggedRoom(roomId);
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'room_end',
      targetType: 'room',
      targetId: roomId,
      detail: ended ? 'Ended flagged chat.' : 'Flagged chat was already ended.',
      ipHash: getIpHash(req),
    });
    res.json({ ok: true, ended });
  });

  // ---- Bans ----
  router.get('/bans', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const statusRaw = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status = statusRaw === 'active' || statusRaw === 'inactive' ? statusRaw : 'all';
    const list = safetyStore.listBans({ query, status });
    res.json({
      bans: list.map((b) => serializeBan(b, safetyStore.isBanActive(b))),
    });
  });

  router.patch('/bans/:banId', (req, res) => {
    const banId = req.params.banId.toUpperCase();
    if (!BAN_ID_RE.test(banId)) {
      res.status(400).json({ ok: false, error: 'Invalid Ban ID.' });
      return;
    }
    const patch: { reason?: string; durationMs?: number; permanent?: boolean; active?: boolean } = {};
    const changes: string[] = [];

    if (typeof req.body?.reason === 'string') {
      const trimmed = req.body.reason.trim().slice(0, 300);
      if (trimmed) {
        patch.reason = trimmed;
        changes.push('reason updated');
      }
    }
    if (req.body?.duration !== undefined) {
      const parsed = parseBanDuration(req.body.duration);
      if (!parsed) {
        res.status(400).json({ ok: false, error: 'Choose a valid ban duration.' });
        return;
      }
      patch.permanent = parsed.permanent;
      patch.durationMs = parsed.durationMs;
      changes.push(`duration set to ${parsed.label}`);
    }
    if (typeof req.body?.active === 'boolean') {
      patch.active = req.body.active;
      changes.push(req.body.active ? 'ban re-enabled' : 'unbanned');
    }

    const updated = safetyStore.updateBan(banId, patch);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Ban not found.' });
      return;
    }
    const isActive = safetyStore.isBanActive(updated);
    if (isActive && (patch.durationMs !== undefined || patch.permanent || patch.active === true)) {
      chatEngine.enforceBanByDevice(updated);
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: patch.active === false ? 'ban_unbanned' : 'ban_updated',
      targetType: 'ban',
      targetId: banId,
      detail: changes.length > 0 ? changes.join(', ') : 'Ban updated.',
      ipHash: getIpHash(req),
    });
    res.json({ ok: true, ban: serializeBan(updated, isActive) });
  });

  router.delete('/bans/:banId', (req, res) => {
    const banId = req.params.banId.toUpperCase();
    if (!BAN_ID_RE.test(banId)) {
      res.status(400).json({ ok: false, error: 'Invalid Ban ID.' });
      return;
    }
    const deleted = safetyStore.deleteBan(banId);
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'Ban not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'ban_deleted',
      targetType: 'ban',
      targetId: banId,
      detail: 'Ban record removed.',
      ipHash: getIpHash(req),
    });
    res.json({ ok: true });
  });

  router.post('/bans/:banId/notes', (req, res) => {
    const banId = req.params.banId.toUpperCase();
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!BAN_ID_RE.test(banId) || text.length === 0 || text.length > 1000) {
      res.status(400).json({ ok: false, error: 'Note must be between 1 and 1000 characters.' });
      return;
    }
    const note = safetyStore.addBanNote(banId, getActor(res), text);
    if (!note) {
      res.status(404).json({ ok: false, error: 'Ban not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'ban_note_added',
      targetType: 'ban',
      targetId: banId,
      detail: 'Added private note.',
      ipHash: getIpHash(req),
    });
    res.status(201).json({ note });
  });

  // ---- Appeals ----
  router.get('/appeals', (req, res) => {
    const statusRaw = typeof req.query.status === 'string' ? req.query.status : '';
    const status = APPEAL_STATUSES.has(statusRaw as 'open' | 'approved' | 'denied')
      ? (statusRaw as 'open' | 'approved' | 'denied')
      : undefined;
    const appeals = safetyStore.listAppeals(status).map((a) => ({
      id: a.id,
      banId: a.banId,
      deviceRef: shortHash(a.deviceHash),
      message: a.message,
      contactEmail: a.contactEmail,
      status: a.status,
      response: a.response,
      reviewedBy: a.reviewedBy,
      reviewedAt: a.reviewedAt,
      createdAt: a.createdAt,
      banReason: a.banReason,
      banActive: a.banActive,
    }));
    res.json({ appeals });
  });

  router.post('/appeals/:id/decide', (req, res) => {
    const id = req.params.id;
    const decision = req.body?.decision;
    const responseText = typeof req.body?.response === 'string' ? req.body.response : '';
    if (!SAFE_ID_RE.test(id) || (decision !== 'approved' && decision !== 'denied')) {
      res.status(400).json({ ok: false, error: 'Choose approve or deny.' });
      return;
    }
    const updated = safetyStore.resolveAppeal(id, decision, responseText, getActor(res));
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Appeal not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: decision === 'approved' ? 'appeal_approved' : 'appeal_denied',
      targetType: 'appeal',
      targetId: updated.id,
      detail:
        decision === 'approved'
          ? `Approved appeal for ${updated.banId} and lifted ban.`
          : `Denied appeal for ${updated.banId}.`,
      ipHash: getIpHash(req),
    });
    res.json({ ok: true, appeal: updated });
  });

  // ---- Inbox (feedback, support messages, feature requests) ----
  router.get('/submissions', (req, res) => {
    const typeRaw = typeof req.query.type === 'string' ? req.query.type : '';
    const statusRaw = typeof req.query.status === 'string' ? req.query.status : '';
    const items = safetyStore.listSubmissions({
      type: SUBMISSION_TYPES.has(typeRaw as SubmissionType)
        ? (typeRaw as SubmissionType)
        : undefined,
      status: SUBMISSION_STATUSES.has(statusRaw as SubmissionStatus)
        ? (statusRaw as SubmissionStatus)
        : undefined,
    });
    res.json({ submissions: items });
  });

  router.patch('/submissions/:id', (req, res) => {
    const id = req.params.id;
    const status = req.body?.status;
    if (!SAFE_ID_RE.test(id) || !SUBMISSION_STATUSES.has(status)) {
      res.status(400).json({ ok: false, error: 'Invalid status.' });
      return;
    }
    const updated = safetyStore.updateSubmissionStatus(id, status);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Message not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'submission_status',
      targetType: 'submission',
      targetId: id,
      detail: `Marked ${updated.type.replace('_', ' ')} as ${status}.`,
      ipHash: getIpHash(req),
    });
    res.json({ ok: true, submission: updated });
  });

  router.delete('/submissions/:id', (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid message ID.' });
      return;
    }
    const deleted = safetyStore.deleteSubmission(id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'Message not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'submission_deleted',
      targetType: 'submission',
      targetId: id,
      detail: 'Deleted inbox message.',
      ipHash: getIpHash(req),
    });
    res.json({ ok: true });
  });

  // ---- Word filter editor (Bangla, Banglish, English; changes apply immediately) ----
  router.get('/words', (_req, res) => {
    const list = safetyStore.getWordList();
    res.json({
      entries: safetyStore.listWordEntries(),
      updatedAt: list.updatedAt,
    });
  });

  router.post('/words', (req, res) => {
    const word = typeof req.body?.word === 'string' ? req.body.word : '';
    const language = req.body?.language;
    const severity = req.body?.severity;
    if (!WORD_LANGUAGES.has(language) || !WORD_SEVERITIES.has(severity)) {
      res.status(400).json({ ok: false, error: 'Choose a valid language and severity.' });
      return;
    }
    const result = safetyStore.addWordEntry({ word, language, severity });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'word_added',
      targetType: 'word_list',
      targetId: result.entry.id,
      detail: `Added "${result.entry.word}" (${language}, ${severity}).`,
      ipHash: getIpHash(req),
    });
    res.status(201).json({ ok: true, entry: result.entry });
  });

  router.patch('/words/:id', (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid word ID.' });
      return;
    }
    const patch: { word?: string; language?: WordLanguage; severity?: WordSeverity } = {};
    if (req.body?.word !== undefined) {
      if (typeof req.body.word !== 'string') {
        res.status(400).json({ ok: false, error: 'Word must be text.' });
        return;
      }
      patch.word = req.body.word;
    }
    if (req.body?.language !== undefined) {
      if (!WORD_LANGUAGES.has(req.body.language)) {
        res.status(400).json({ ok: false, error: 'Invalid language.' });
        return;
      }
      patch.language = req.body.language;
    }
    if (req.body?.severity !== undefined) {
      if (!WORD_SEVERITIES.has(req.body.severity)) {
        res.status(400).json({ ok: false, error: 'Invalid severity.' });
        return;
      }
      patch.severity = req.body.severity;
    }
    const result = safetyStore.updateWordEntry(id, patch);
    if (!result.ok) {
      res.status(result.error.toLowerCase().includes('not found') ? 404 : 400).json(result);
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'word_updated',
      targetType: 'word_list',
      targetId: result.entry.id,
      detail: `Updated "${result.entry.word}" (${result.entry.language}, ${result.entry.severity}).`,
      ipHash: getIpHash(req),
    });
    res.json({ ok: true, entry: result.entry });
  });

  router.delete('/words/:id', (req, res) => {
    const id = req.params.id;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid word ID.' });
      return;
    }
    const existing = safetyStore.listWordEntries().find((w) => w.id === id);
    const deleted = safetyStore.deleteWordEntry(id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'Word entry not found.' });
      return;
    }
    safetyStore.addActionLog({
      actor: getActor(res),
      action: 'word_deleted',
      targetType: 'word_list',
      targetId: id,
      detail: existing ? `Removed "${existing.word}".` : 'Removed word entry.',
      ipHash: getIpHash(req),
    });
    res.json({ ok: true });
  });

  // ---- Action log ----
  router.get('/log', (req, res) => {
    const limitRaw = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 250;
    const limit = Number.isFinite(limitRaw) ? limitRaw : 250;
    res.json({
      entries: safetyStore.listActionLog(limit).map((e) => ({
        id: e.id,
        actor: e.actor,
        action: e.action,
        targetType: e.targetType,
        targetId: e.targetId,
        detail: e.detail,
        ipRef: shortHash(e.ipHash),
        createdAt: e.createdAt,
      })),
    });
  });

  // ---- Anonymous daily stats (last 30 days, totals only, cached 5s) ----
  router.get('/stats', (_req, res) => {
    const payload = getCached('stats:30d', () => ({ days: safetyStore.getStatsLastDays(30) }));
    res.json(payload);
  });

  return router;
}
