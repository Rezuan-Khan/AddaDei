import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isValidCountryCode,
  REPORT_CONTEXT_MESSAGES,
  RETENTION_MS,
  type AdminNote,
  type AnalyticsRange,
  type BanInfo,
  type BrowserCategory,
  type DailyStats,
  type FlaggedReason,
  type HourlyStats,
  type RegionPreference,
  type ReportReason,
  type SubmissionStatus,
  type SubmissionType,
  type TrafficSources,
  type VolumeRange,
  type WordEntry,
  type WordLanguage,
  type WordSeverity,
} from '../shared/chat-types.ts';
import { buildDefaultWordEntries, type WordList } from '../shared/safety-filter.ts';
import { generateBanId, generateRecordId, hashDevicePair } from './crypto-hash.ts';

export type ReportSeverity = 'low' | 'medium' | 'high' | 'critical';
export type ReportStatus = 'open' | 'reviewed' | 'resolved' | 'dismissed';

export interface ReportMessageSnapshot {
  sender: 'reporter' | 'reported';
  text: string;
  sentAt: number;
}

export interface ReportRecord {
  id: string;
  roomId: string;
  reporterDeviceHash: string;
  reportedDeviceHash: string;
  reportedFingerprintHash: string | null;
  reportedIpHash: string | null;
  reason: ReportReason;
  severity: ReportSeverity;
  note: string;
  messages: ReportMessageSnapshot[];
  status: ReportStatus;
  notes: AdminNote[];
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

export interface FlaggedMessageRecord {
  id: string;
  roomId: string | null;
  deviceHash: string;
  reason: FlaggedReason;
  severity: ReportSeverity;
  text: string;
  reviewed: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface BlockRecord {
  pairHash: string;
  createdAt: number;
  expiresAt: number;
}

export interface FingerprintLinkRecord {
  fingerprintHash: string;
  deviceHashes: string[];
  updatedAt: number;
  expiresAt: number;
}

export interface BanRecord {
  banId: string;
  deviceHash: string;
  fingerprintHash: string | null;
  ipHash: string | null;
  kind: 'cooldown' | 'ban';
  reason: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number | null;
  permanent: boolean;
  appealSubmitted: boolean;
  liftedAt: number | null;
  notes: AdminNote[];
}

export interface AppealRecord {
  id: string;
  banId: string;
  deviceHash: string;
  message: string;
  contactEmail: string | null;
  status: 'open' | 'approved' | 'denied';
  response: string | null;
  reviewedBy: string | null;
  reviewedAt: number | null;
  createdAt: number;
  expiresAt: number;
}

export interface SubmissionRecord {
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

export interface ActionLogRecord {
  id: string;
  actor: string;
  action: string;
  targetType:
    | 'auth'
    | 'report'
    | 'ban'
    | 'appeal'
    | 'flagged'
    | 'submission'
    | 'word_list'
    | 'room'
    | 'settings';
  targetId: string | null;
  detail: string;
  ipHash: string | null;
  createdAt: number;
  expiresAt: number;
}

export interface AdminCredentialsRecord {
  username: string;
  passwordHash: string; // bcrypt hash only — never plain text
  sessionSecret: string; // random 32-byte hex signing secret
  sessionVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface SafetyRecord {
  deviceHash: string;
  warnings: number;
  blockedMessages: number;
  mildMessages: number;
  reporterHashes: string[];
  spamStrikes: number;
  banCount: number;
  botScore: number;
  restrictedUntil: number;
  updatedAt: number;
  expiresAt: number;
}

interface SpamTracker {
  roomIds: string[];
  lastTriggeredCount: number;
  expiresAt: number;
}

interface PersistedSnapshot {
  version: 1;
  admin_settings: {
    credentials: AdminCredentialsRecord | null;
  };
  reports: ReportRecord[];
  flaggedMessages: FlaggedMessageRecord[];
  blocks: BlockRecord[];
  fingerprints: FingerprintLinkRecord[];
  safetyRecords: SafetyRecord[];
  bans: BanRecord[];
  appeals: AppealRecord[];
  submissions: SubmissionRecord[];
  actionLog: ActionLogRecord[];
  dailyStats: DailyStats[];
  hourlyStats?: HourlyStats[];
  seenVisitorHashes?: Array<[string, number]>;
  wordEntries: WordEntry[];
  wordListUpdatedAt: number;
  spamTrackers: Array<[string, SpamTracker]>;
}

export const SPAM_COOLDOWN_MS = [
  1 * 60 * 60 * 1000,
  1 * 60 * 60 * 1000,
  6 * 60 * 60 * 1000,
  12 * 60 * 60 * 1000,
] as const;

export const ABUSE_BAN_MS = [
  15 * 60 * 1000,
  60 * 60 * 1000,
  24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
] as const;

const SUBMISSION_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;
const SEVERITY_RANK: Record<ReportSeverity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', '.adda-dei-data');
const DEFAULT_DATA_FILE = path.join(DEFAULT_DATA_DIR, 'store.json');

export function severityForReason(reason: ReportReason): ReportSeverity {
  switch (reason) {
    case 'underage_or_unsafe':
      return 'critical';
    case 'abuse_or_harassment':
      return 'high';
    case 'spam_or_scam':
      return 'medium';
    case 'bot_or_ai':
      return 'low';
  }
}

export function severityForFlagged(reason: FlaggedReason): ReportSeverity {
  switch (reason) {
    case 'self_harm':
      return 'critical';
    case 'underage':
      return 'high';
    case 'severe_word':
      return 'medium';
    case 'spam':
      return 'low';
  }
}

export function toPublicBanInfo(ban: BanRecord): BanInfo {
  const permanent = ban.permanent || ban.expiresAt === null;
  return {
    banId: ban.banId,
    kind: ban.kind,
    reason: ban.reason,
    createdAt: ban.createdAt,
    expiresAt: permanent ? null : ban.expiresAt,
    permanent: permanent || undefined,
    appealSubmitted: ban.appealSubmitted,
  };
}

export function utcDateKey(timestamp = Date.now()): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function utcHourKey(timestamp = Date.now()): string {
  return new Date(timestamp).toISOString().slice(0, 13);
}

function utcMinuteBucket(timestamp = Date.now()): number {
  return Math.floor(timestamp / 60_000) * 60_000;
}

function nonNegInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

const MAX_SEEN_VISITOR_HASHES = 200_000;
const HOURLY_FLUSH_INTERVAL_MS = 60 * 60 * 1000;
const MINUTE_BUCKET_RETENTION_MS = 120 * 60 * 1000;

export function createEmptyDaily(date: string, expiresAt?: number): DailyStats {
  const baseMs = Date.parse(`${date}T00:00:00.000Z`);
  const exp = expiresAt ?? (Number.isFinite(baseMs) ? baseMs : Date.now()) + RETENTION_MS.totals;
  return {
    date,
    visitors: 0,
    newVisitors: 0,
    returningVisitors: 0,
    startChatClicks: 0,
    matchedUsers: 0,
    queueJoins: 0,
    queueMatched: 0,
    totalWaitMs: 0,
    waitSamples: 0,
    matches: 0,
    endedChats: 0,
    totalChatDurationSec: 0,
    totalMessages: 0,
    shortChats30s: 0,
    lengthBuckets: { under1m: 0, oneTo5m: 0, fiveTo15m: 0, over15m: 0 },
    peakConcurrentChats: 0,
    peakConcurrentAt: null,
    hourChats: Array.from({ length: 24 }, () => 0),
    devices: { mobile: 0, tablet: 0, desktop: 0 },
    browsers: {
      chrome: 0,
      safari: 0,
      firefox: 0,
      edge: 0,
      opera: 0,
      samsung: 0,
      other: 0,
    },
    sources: { direct: 0, google: 0, facebook: 0, other: 0 },
    countries: {},
    regionModes: { worldwide: 0, bd: 0 },
    reports: 0,
    reportsByReason: {
      spam_or_scam: 0,
      bot_or_ai: 0,
      abuse_or_harassment: 0,
      underage_or_unsafe: 0,
    },
    bans: 0,
    blocks: 0,
    autoFiltered: 0,
    selfHarmPopups: 0,
    ageReminders: 0,
    turnstileFails: 0,
    feedbackRatings: [0, 0, 0, 0, 0],
    expiresAt: exp,
  };
}

function normalizeDaily(raw: unknown): DailyStats | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(obj.date)) {
    return null;
  }
  const out = createEmptyDaily(
    obj.date,
    typeof obj.expiresAt === 'number' && Number.isFinite(obj.expiresAt) ? obj.expiresAt : undefined,
  );
  out.visitors = nonNegInt(obj.visitors);
  out.newVisitors = nonNegInt(obj.newVisitors);
  out.returningVisitors = nonNegInt(obj.returningVisitors);
  out.startChatClicks = nonNegInt(obj.startChatClicks);
  out.matchedUsers = nonNegInt(obj.matchedUsers);
  out.queueJoins = nonNegInt(obj.queueJoins);
  out.queueMatched = nonNegInt(obj.queueMatched);
  out.totalWaitMs = nonNegInt(obj.totalWaitMs);
  out.waitSamples = nonNegInt(obj.waitSamples);
  out.matches = nonNegInt(obj.matches);
  out.endedChats = nonNegInt(obj.endedChats);
  out.totalChatDurationSec = nonNegInt(obj.totalChatDurationSec);
  out.totalMessages = nonNegInt(obj.totalMessages);
  out.shortChats30s = nonNegInt(obj.shortChats30s);
  out.peakConcurrentChats = nonNegInt(obj.peakConcurrentChats);
  out.peakConcurrentAt =
    typeof obj.peakConcurrentAt === 'number' && Number.isFinite(obj.peakConcurrentAt)
      ? obj.peakConcurrentAt
      : null;

  if (obj.lengthBuckets && typeof obj.lengthBuckets === 'object') {
    const lb = obj.lengthBuckets as Record<string, unknown>;
    out.lengthBuckets = {
      under1m: nonNegInt(lb.under1m),
      oneTo5m: nonNegInt(lb.oneTo5m),
      fiveTo15m: nonNegInt(lb.fiveTo15m),
      over15m: nonNegInt(lb.over15m),
    };
  }
  if (Array.isArray(obj.hourChats) && obj.hourChats.length === 24) {
    out.hourChats = obj.hourChats.map((v) => nonNegInt(v));
  }
  if (obj.devices && typeof obj.devices === 'object') {
    const d = obj.devices as Record<string, unknown>;
    out.devices = {
      mobile: nonNegInt(d.mobile),
      tablet: nonNegInt(d.tablet),
      desktop: nonNegInt(d.desktop),
    };
  }
  if (obj.browsers && typeof obj.browsers === 'object') {
    const b = obj.browsers as Record<string, unknown>;
    out.browsers = {
      chrome: nonNegInt(b.chrome),
      safari: nonNegInt(b.safari),
      firefox: nonNegInt(b.firefox),
      edge: nonNegInt(b.edge),
      opera: nonNegInt(b.opera),
      samsung: nonNegInt(b.samsung),
      other: nonNegInt(b.other),
    };
  }
  if (obj.sources && typeof obj.sources === 'object') {
    const s = obj.sources as Record<string, unknown>;
    const legacyOther = nonNegInt(s.search) + nonNegInt(s.social) + nonNegInt(s.referral);
    out.sources = {
      direct: nonNegInt(s.direct),
      google: nonNegInt(s.google),
      facebook: nonNegInt(s.facebook),
      other: nonNegInt(s.other) + (s.google === undefined && s.facebook === undefined ? legacyOther : 0),
    };
  }
  if (obj.countries && typeof obj.countries === 'object' && !Array.isArray(obj.countries)) {
    const countries: Record<string, number> = {};
    for (const [k, v] of Object.entries(obj.countries as Record<string, unknown>)) {
      if (isValidCountryCode(k)) {
        const count = nonNegInt(v);
        if (count > 0) countries[k.toUpperCase()] = count;
      }
    }
    out.countries = countries;
  }
  if (obj.regionModes && typeof obj.regionModes === 'object') {
    const rm = obj.regionModes as Record<string, unknown>;
    out.regionModes = {
      worldwide: nonNegInt(rm.worldwide),
      bd: nonNegInt(rm.bd),
    };
  }
  out.reports = nonNegInt(obj.reports);
  if (obj.reportsByReason && typeof obj.reportsByReason === 'object') {
    const rr = obj.reportsByReason as Record<string, unknown>;
    out.reportsByReason = {
      spam_or_scam: nonNegInt(rr.spam_or_scam),
      bot_or_ai: nonNegInt(rr.bot_or_ai),
      abuse_or_harassment: nonNegInt(rr.abuse_or_harassment),
      underage_or_unsafe: nonNegInt(rr.underage_or_unsafe),
    };
  }
  out.bans = nonNegInt(obj.bans);
  out.blocks = nonNegInt(obj.blocks);
  out.autoFiltered = nonNegInt(obj.autoFiltered);
  out.selfHarmPopups = nonNegInt(obj.selfHarmPopups);
  out.ageReminders = nonNegInt(obj.ageReminders);
  out.turnstileFails = nonNegInt(obj.turnstileFails);
  if (Array.isArray(obj.feedbackRatings) && obj.feedbackRatings.length === 5) {
    out.feedbackRatings = [
      nonNegInt(obj.feedbackRatings[0]),
      nonNegInt(obj.feedbackRatings[1]),
      nonNegInt(obj.feedbackRatings[2]),
      nonNegInt(obj.feedbackRatings[3]),
      nonNegInt(obj.feedbackRatings[4]),
    ];
  }
  return out;
}

function cloneDaily(row: DailyStats): DailyStats {
  return {
    ...row,
    lengthBuckets: { ...row.lengthBuckets },
    hourChats: [...row.hourChats],
    devices: { ...row.devices },
    browsers: { ...row.browsers },
    sources: { ...row.sources },
    countries: { ...row.countries },
    regionModes: { ...row.regionModes },
    reportsByReason: { ...row.reportsByReason },
    feedbackRatings: [...row.feedbackRatings] as [number, number, number, number, number],
  };
}

function createEmptyHourly(hour: string, expiresAt?: number): HourlyStats {
  const baseMs = Date.parse(`${hour}:00:00.000Z`);
  return {
    hour,
    chatsStarted: 0,
    chatsEnded: 0,
    visitors: 0,
    peakConcurrentChats: 0,
    reports: 0,
    bans: 0,
    turnstileFails: 0,
    expiresAt: expiresAt ?? (Number.isFinite(baseMs) ? baseMs : Date.now()) + RETENTION_MS.hourlyTotals,
  };
}

function normalizeHourly(raw: unknown): HourlyStats | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.hour !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(obj.hour)) {
    return null;
  }
  const out = createEmptyHourly(
    obj.hour,
    typeof obj.expiresAt === 'number' && Number.isFinite(obj.expiresAt) ? obj.expiresAt : undefined,
  );
  out.chatsStarted = nonNegInt(obj.chatsStarted);
  out.chatsEnded = nonNegInt(obj.chatsEnded);
  out.visitors = nonNegInt(obj.visitors);
  out.peakConcurrentChats = nonNegInt(obj.peakConcurrentChats);
  out.reports = nonNegInt(obj.reports);
  out.bans = nonNegInt(obj.bans);
  out.turnstileFails = nonNegInt(obj.turnstileFails);
  return out;
}

export interface SafetyStoreOptions {
  persist?: boolean;
  dataFile?: string;
}

// Server-side safety, moderation, credential, and daily totals store with automatic TTL expiration.
// Normal live chat messages are NEVER stored here.
export class SafetyStore {
  private readonly persist: boolean;
  private readonly dataFile: string;
  private readonly reports = new Map<string, ReportRecord>();
  private readonly flaggedMessages = new Map<string, FlaggedMessageRecord>();
  private readonly blocks = new Map<string, BlockRecord>();
  private readonly fingerprints = new Map<string, FingerprintLinkRecord>();
  private readonly safetyRecords = new Map<string, SafetyRecord>();
  private readonly bans = new Map<string, BanRecord>();
  private readonly appealsByBanId = new Map<string, AppealRecord>();
  private readonly submissions = new Map<string, SubmissionRecord>();
  private readonly actionLog: ActionLogRecord[] = [];
  private readonly dailyStats = new Map<string, DailyStats>();
  private readonly hourlyStats = new Map<string, HourlyStats>();
  private readonly minuteStats = new Map<number, { chatsStarted: number; chatsEnded: number }>();
  private readonly seenVisitorHashes = new Map<string, number>();
  private readonly turnstileFailTimestamps: number[] = [];
  private readonly spamTrackers = new Map<string, SpamTracker>();
  private adminCredentials: AdminCredentialsRecord | null = null;
  private wordEntries: WordEntry[] = buildDefaultWordEntries();
  private wordListUpdatedAt = Date.now();
  private readonly sweepTimer: ReturnType<typeof setInterval>;
  private readonly hourlyFlushTimer: ReturnType<typeof setInterval>;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private analyticsDirty = false;

  constructor(options: SafetyStoreOptions = {}) {
    this.persist = options.persist ?? false;
    this.dataFile = options.dataFile ?? DEFAULT_DATA_FILE;
    if (this.persist) {
      this.loadFromDisk();
    }
    this.sweepExpired();
    this.sweepTimer = setInterval(() => this.sweepExpired(), 5 * 60 * 1000);
    this.sweepTimer.unref();
    // Flush hourly/daily count buckets once per hour so live traffic causes zero disk churn.
    this.hourlyFlushTimer = setInterval(() => {
      if (this.persist && this.analyticsDirty) {
        this.saveSync();
      }
    }, HOURLY_FLUSH_INTERVAL_MS);
    this.hourlyFlushTimer.unref();
  }

  public dispose(): void {
    clearInterval(this.sweepTimer);
    clearInterval(this.hourlyFlushTimer);
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.persist) {
      this.saveSync();
    }
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.dataFile)) {
        return;
      }
      const raw = fs.readFileSync(this.dataFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSnapshot>;
      if (!parsed || typeof parsed !== 'object') {
        return;
      }
      if (parsed.admin_settings && parsed.admin_settings.credentials) {
        const c = parsed.admin_settings.credentials;
        if (
          typeof c.username === 'string' &&
          typeof c.passwordHash === 'string' &&
          typeof c.sessionSecret === 'string'
        ) {
          this.adminCredentials = {
            username: c.username,
            passwordHash: c.passwordHash,
            sessionSecret: c.sessionSecret,
            sessionVersion: typeof c.sessionVersion === 'number' ? c.sessionVersion : 1,
            createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
            updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now(),
          };
        }
      }
      for (const r of parsed.reports ?? []) this.reports.set(r.id, r);
      for (const f of parsed.flaggedMessages ?? []) this.flaggedMessages.set(f.id, f);
      for (const b of parsed.blocks ?? []) this.blocks.set(b.pairHash, b);
      for (const fp of parsed.fingerprints ?? []) this.fingerprints.set(fp.fingerprintHash, fp);
      for (const sr of parsed.safetyRecords ?? []) this.safetyRecords.set(sr.deviceHash, sr);
      for (const ban of parsed.bans ?? []) this.bans.set(ban.banId, ban);
      for (const apl of parsed.appeals ?? []) this.appealsByBanId.set(apl.banId, apl);
      for (const sub of parsed.submissions ?? []) this.submissions.set(sub.id, sub);
      for (const entry of parsed.actionLog ?? []) this.actionLog.push(entry);
      for (const rawDaily of parsed.dailyStats ?? []) {
        const normalized = normalizeDaily(rawDaily);
        if (normalized) this.dailyStats.set(normalized.date, normalized);
      }
      for (const rawHourly of parsed.hourlyStats ?? []) {
        const normalized = normalizeHourly(rawHourly);
        if (normalized) this.hourlyStats.set(normalized.hour, normalized);
      }
      for (const entry of parsed.seenVisitorHashes ?? []) {
        if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'number') {
          this.seenVisitorHashes.set(entry[0], entry[1]);
        }
      }
      if (Array.isArray(parsed.wordEntries) && parsed.wordEntries.length > 0) {
        this.wordEntries = parsed.wordEntries;
        this.wordListUpdatedAt =
          typeof parsed.wordListUpdatedAt === 'number' ? parsed.wordListUpdatedAt : Date.now();
      }
      for (const [k, v] of parsed.spamTrackers ?? []) this.spamTrackers.set(k, v);
    } catch {
      // Ignore corrupted local store file on boot; start fresh rather than crashing.
    }
  }

  private markAnalyticsDirty(): void {
    this.analyticsDirty = true;
  }

  private scheduleSave(): void {
    if (!this.persist || this.saveTimer) {
      return;
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveSync();
    }, 150);
    this.saveTimer.unref();
  }

  public saveSync(): void {
    if (!this.persist) {
      return;
    }
    try {
      const dir = path.dirname(this.dataFile);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const snapshot: PersistedSnapshot = {
        version: 1,
        admin_settings: {
          credentials: this.adminCredentials,
        },
        reports: Array.from(this.reports.values()),
        flaggedMessages: Array.from(this.flaggedMessages.values()),
        blocks: Array.from(this.blocks.values()),
        fingerprints: Array.from(this.fingerprints.values()),
        safetyRecords: Array.from(this.safetyRecords.values()),
        bans: Array.from(this.bans.values()),
        appeals: Array.from(this.appealsByBanId.values()),
        submissions: Array.from(this.submissions.values()),
        actionLog: this.actionLog.slice(-5000),
        dailyStats: Array.from(this.dailyStats.values()),
        hourlyStats: Array.from(this.hourlyStats.values()),
        seenVisitorHashes: Array.from(this.seenVisitorHashes.entries()),
        wordEntries: this.wordEntries,
        wordListUpdatedAt: this.wordListUpdatedAt,
        spamTrackers: Array.from(this.spamTrackers.entries()),
      };
      const tmp = `${this.dataFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snapshot), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, this.dataFile);
      this.analyticsDirty = false;
    } catch {
      // Keep running in memory if disk is read-only.
    }
  }

  // ---- Admin credentials (admin_settings/credentials) ----

  public getAdminCredentials(): AdminCredentialsRecord | null {
    return this.adminCredentials;
  }

  public hasAdminCredentials(): boolean {
    return this.adminCredentials !== null;
  }

  public setAdminCredentials(creds: AdminCredentialsRecord): void {
    this.adminCredentials = creds;
    this.saveSync();
  }

  // ---- Word filter list ----

  public getWordList(): WordList {
    const severe: string[] = [];
    const mild: string[] = [];
    for (const entry of this.wordEntries) {
      if (entry.severity === 'block') {
        severe.push(entry.word);
      } else {
        mild.push(entry.word);
      }
    }
    return { severe, mild, updatedAt: this.wordListUpdatedAt };
  }

  public listWordEntries(): WordEntry[] {
    return [...this.wordEntries].sort((a, b) => a.word.localeCompare(b.word));
  }

  public addWordEntry(input: {
    word: string;
    language: WordLanguage;
    severity: WordSeverity;
  }): { ok: true; entry: WordEntry } | { ok: false; error: string } {
    const word = input.word.trim();
    if (!word || word.length > 64) {
      return { ok: false, error: 'Word must be between 1 and 64 characters.' };
    }
    const lower = word.toLowerCase();
    if (this.wordEntries.some((e) => e.word.toLowerCase() === lower)) {
      return { ok: false, error: 'That word is already in the filter list.' };
    }
    const now = Date.now();
    const entry: WordEntry = {
      id: generateRecordId('wrd'),
      word,
      language: input.language,
      severity: input.severity,
      updatedAt: now,
    };
    this.wordEntries.push(entry);
    this.wordListUpdatedAt = now;
    this.scheduleSave();
    return { ok: true, entry };
  }

  public updateWordEntry(
    id: string,
    patch: { word?: string; language?: WordLanguage; severity?: WordSeverity },
  ): { ok: true; entry: WordEntry } | { ok: false; error: string } {
    const target = this.wordEntries.find((e) => e.id === id);
    if (!target) {
      return { ok: false, error: 'Word entry not found.' };
    }
    if (patch.word !== undefined) {
      const cleaned = patch.word.trim();
      if (!cleaned || cleaned.length > 64) {
        return { ok: false, error: 'Word must be between 1 and 64 characters.' };
      }
      const lower = cleaned.toLowerCase();
      if (this.wordEntries.some((e) => e.id !== id && e.word.toLowerCase() === lower)) {
        return { ok: false, error: 'Another entry already uses that word.' };
      }
      target.word = cleaned;
    }
    if (patch.language) {
      target.language = patch.language;
    }
    if (patch.severity) {
      target.severity = patch.severity;
    }
    const now = Date.now();
    target.updatedAt = now;
    this.wordListUpdatedAt = now;
    this.scheduleSave();
    return { ok: true, entry: target };
  }

  public deleteWordEntry(id: string): boolean {
    const idx = this.wordEntries.findIndex((e) => e.id === id);
    if (idx < 0) {
      return false;
    }
    this.wordEntries.splice(idx, 1);
    this.wordListUpdatedAt = Date.now();
    this.scheduleSave();
    return true;
  }

  // ---- Anonymous counts-only stats (hourly 30d, daily 400d; flushed hourly) ----

  private getOrCreateDaily(date = utcDateKey()): DailyStats {
    const existing = this.dailyStats.get(date);
    if (existing) {
      return existing;
    }
    const fresh = createEmptyDaily(date);
    this.dailyStats.set(date, fresh);
    return fresh;
  }

  private getOrCreateHourly(hour = utcHourKey()): HourlyStats {
    const existing = this.hourlyStats.get(hour);
    if (existing) {
      return existing;
    }
    const fresh = createEmptyHourly(hour);
    this.hourlyStats.set(hour, fresh);
    return fresh;
  }

  private getOrCreateMinute(now = Date.now()): { chatsStarted: number; chatsEnded: number } {
    const bucket = utcMinuteBucket(now);
    let entry = this.minuteStats.get(bucket);
    if (!entry) {
      entry = { chatsStarted: 0, chatsEnded: 0 };
      this.minuteStats.set(bucket, entry);
      if (this.minuteStats.size > 130) {
        const cutoff = bucket - MINUTE_BUCKET_RETENTION_MS;
        for (const key of this.minuteStats.keys()) {
          if (key < cutoff) this.minuteStats.delete(key);
        }
      }
    }
    return entry;
  }

  public recordVisit(input: {
    device: 'mobile' | 'tablet' | 'desktop';
    browser: BrowserCategory;
    source: keyof TrafficSources;
    country: string | null;
    deviceHash: string | null;
  }): void {
    const now = Date.now();
    const row = this.getOrCreateDaily(utcDateKey(now));
    const hourly = this.getOrCreateHourly(utcHourKey(now));
    row.visitors += 1;
    hourly.visitors += 1;
    row.devices[input.device] += 1;
    row.browsers[input.browser] += 1;
    row.sources[input.source] += 1;

    if (input.deviceHash) {
      const prev = this.seenVisitorHashes.get(input.deviceHash);
      if (prev !== undefined && now - prev <= RETENTION_MS.totals) {
        row.returningVisitors += 1;
      } else {
        row.newVisitors += 1;
      }
      this.seenVisitorHashes.set(input.deviceHash, now);
      if (this.seenVisitorHashes.size > MAX_SEEN_VISITOR_HASHES) {
        const oldest = this.seenVisitorHashes.keys().next().value;
        if (oldest) this.seenVisitorHashes.delete(oldest);
      }
    } else {
      row.newVisitors += 1;
    }

    if (isValidCountryCode(input.country)) {
      const code = input.country.trim().toUpperCase();
      row.countries[code] = (row.countries[code] ?? 0) + 1;
    }

    this.markAnalyticsDirty();
  }

  public recordStartChat(region: RegionPreference): void {
    const row = this.getOrCreateDaily();
    row.startChatClicks += 1;
    row.regionModes[region] += 1;
    this.markAnalyticsDirty();
  }

  public recordQueueJoin(): void {
    const row = this.getOrCreateDaily();
    row.queueJoins += 1;
    this.markAnalyticsDirty();
  }

  public recordMatchedUser(waitMs: number, countFunnelUser: boolean): void {
    const row = this.getOrCreateDaily();
    row.queueMatched += 1;
    row.totalWaitMs += Math.max(0, Math.min(3_600_000, Math.round(waitMs)));
    row.waitSamples += 1;
    if (countFunnelUser) {
      row.matchedUsers += 1;
    }
    this.markAnalyticsDirty();
  }

  public recordMatch(concurrentNow: number): void {
    const now = Date.now();
    const date = new Date(now);
    const row = this.getOrCreateDaily(utcDateKey(now));
    const hourly = this.getOrCreateHourly(utcHourKey(now));
    const minute = this.getOrCreateMinute(now);

    row.matches += 1;
    row.hourChats[date.getUTCHours()] = (row.hourChats[date.getUTCHours()] ?? 0) + 1;
    if (concurrentNow > row.peakConcurrentChats) {
      row.peakConcurrentChats = concurrentNow;
      row.peakConcurrentAt = now;
    }
    hourly.chatsStarted += 1;
    if (concurrentNow > hourly.peakConcurrentChats) {
      hourly.peakConcurrentChats = concurrentNow;
    }
    minute.chatsStarted += 1;
    this.markAnalyticsDirty();
  }

  public recordChatEnded(durationMs: number, messageCount = 0): void {
    const now = Date.now();
    const row = this.getOrCreateDaily(utcDateKey(now));
    const hourly = this.getOrCreateHourly(utcHourKey(now));
    const minute = this.getOrCreateMinute(now);

    const clampedSec = Math.max(0, Math.min(86_400, Math.round(durationMs / 1000)));
    row.endedChats += 1;
    row.totalChatDurationSec += clampedSec;
    row.totalMessages += Math.max(0, Math.min(100_000, Math.round(messageCount)));
    if (clampedSec <= 30) {
      row.shortChats30s += 1;
    }
    if (clampedSec < 60) {
      row.lengthBuckets.under1m += 1;
    } else if (clampedSec < 300) {
      row.lengthBuckets.oneTo5m += 1;
    } else if (clampedSec < 900) {
      row.lengthBuckets.fiveTo15m += 1;
    } else {
      row.lengthBuckets.over15m += 1;
    }

    hourly.chatsEnded += 1;
    minute.chatsEnded += 1;
    this.markAnalyticsDirty();
  }

  public recordAutoFiltered(): void {
    this.getOrCreateDaily().autoFiltered += 1;
    this.markAnalyticsDirty();
  }

  public recordSelfHarmPopup(): void {
    this.getOrCreateDaily().selfHarmPopups += 1;
    this.markAnalyticsDirty();
  }

  public recordAgeReminder(): void {
    this.getOrCreateDaily().ageReminders += 1;
    this.markAnalyticsDirty();
  }

  public recordTurnstileFail(): void {
    const now = Date.now();
    this.getOrCreateDaily(utcDateKey(now)).turnstileFails += 1;
    this.getOrCreateHourly(utcHourKey(now)).turnstileFails += 1;
    this.turnstileFailTimestamps.push(now);
    const cutoff = now - 60 * 60 * 1000;
    while (this.turnstileFailTimestamps.length > 0 && this.turnstileFailTimestamps[0] < cutoff) {
      this.turnstileFailTimestamps.shift();
    }
    this.markAnalyticsDirty();
  }

  public getTurnstileFailsLastHour(now = Date.now()): number {
    const cutoff = now - 60 * 60 * 1000;
    while (this.turnstileFailTimestamps.length > 0 && this.turnstileFailTimestamps[0] < cutoff) {
      this.turnstileFailTimestamps.shift();
    }
    return this.turnstileFailTimestamps.length;
  }

  public getTodayPeakConcurrent(now = Date.now()): { count: number; at: number | null } {
    const existing = this.dailyStats.get(utcDateKey(now));
    if (!existing) {
      return { count: 0, at: null };
    }
    return { count: existing.peakConcurrentChats, at: existing.peakConcurrentAt };
  }

  public getStatsLastDays(days = 30): DailyStats[] {
    const count = Math.max(1, Math.min(400, Math.round(days)));
    const out: DailyStats[] = [];
    const now = new Date();
    now.setUTCHours(0, 0, 0, 0);
    for (let i = count - 1; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      const existing = this.dailyStats.get(key);
      out.push(existing ? cloneDaily(existing) : createEmptyDaily(key, d.getTime() + RETENTION_MS.totals));
    }
    return out;
  }

  public getStatsForRange(range: AnalyticsRange): DailyStats[] {
    switch (range) {
      case 'today':
        return this.getStatsLastDays(1);
      case 'yesterday':
        return [this.getStatsLastDays(2)[0]];
      case '7d':
        return this.getStatsLastDays(7);
      case '30d':
        return this.getStatsLastDays(30);
      case '90d':
        return this.getStatsLastDays(90);
      case '400d':
        return this.getStatsLastDays(400);
    }
  }

  public getChatVolume(range: VolumeRange, now = Date.now()): {
    range: VolumeRange;
    granularity: '5m' | '1h' | '1d';
    totalStarted: number;
    totalEnded: number;
    buckets: Array<{ ts: number; label: string; started: number; ended: number }>;
  } {
    const buckets: Array<{ ts: number; label: string; started: number; ended: number }> = [];
    let totalStarted = 0;
    let totalEnded = 0;

    if (range === '1h') {
      const stepMs = 5 * 60_000;
      const latestBucket = Math.floor(now / stepMs) * stepMs;
      for (let i = 11; i >= 0; i -= 1) {
        const startTs = latestBucket - i * stepMs;
        let started = 0;
        let ended = 0;
        for (let m = 0; m < 5; m += 1) {
          const entry = this.minuteStats.get(startTs + m * 60_000);
          if (entry) {
            started += entry.chatsStarted;
            ended += entry.chatsEnded;
          }
        }
        const d = new Date(startTs);
        const label = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
        buckets.push({ ts: startTs, label, started, ended });
        totalStarted += started;
        totalEnded += ended;
      }
      return { range, granularity: '5m', totalStarted, totalEnded, buckets };
    }

    if (range === '24h') {
      const stepMs = 60 * 60_000;
      const latestHour = Math.floor(now / stepMs) * stepMs;
      for (let i = 23; i >= 0; i -= 1) {
        const ts = latestHour - i * stepMs;
        const key = utcHourKey(ts);
        const entry = this.hourlyStats.get(key);
        const started = entry?.chatsStarted ?? 0;
        const ended = entry?.chatsEnded ?? 0;
        const d = new Date(ts);
        const label = `${String(d.getUTCHours()).padStart(2, '0')}:00`;
        buckets.push({ ts, label, started, ended });
        totalStarted += started;
        totalEnded += ended;
      }
      return { range, granularity: '1h', totalStarted, totalEnded, buckets };
    }

    const dayCount = range === '3d' ? 3 : range === '7d' ? 7 : 30;
    const days = this.getStatsLastDays(dayCount);
    for (const day of days) {
      const ts = Date.parse(`${day.date}T00:00:00.000Z`);
      buckets.push({
        ts,
        label: day.date.slice(5),
        started: day.matches,
        ended: day.endedChats,
      });
      totalStarted += day.matches;
      totalEnded += day.endedChats;
    }
    return { range, granularity: '1d', totalStarted, totalEnded, buckets };
  }

  // ---- Fingerprints & blocks ----

  public recordFingerprint(fingerprintHash: string, deviceHash: string): void {
    const now = Date.now();
    const existing = this.fingerprints.get(fingerprintHash);
    if (existing && existing.expiresAt > now) {
      if (!existing.deviceHashes.includes(deviceHash)) {
        existing.deviceHashes.push(deviceHash);
        if (existing.deviceHashes.length > 20) {
          existing.deviceHashes.shift();
        }
      }
      existing.updatedAt = now;
      existing.expiresAt = now + RETENTION_MS.fingerprints;
      this.scheduleSave();
      return;
    }
    this.fingerprints.set(fingerprintHash, {
      fingerprintHash,
      deviceHashes: [deviceHash],
      updatedAt: now,
      expiresAt: now + RETENTION_MS.fingerprints,
    });
    this.scheduleSave();
  }

  public getSafetyRecord(deviceHash: string): SafetyRecord {
    const now = Date.now();
    const existing = this.safetyRecords.get(deviceHash);
    if (existing && existing.expiresAt > now) {
      return existing;
    }
    const fresh: SafetyRecord = {
      deviceHash,
      warnings: 0,
      blockedMessages: 0,
      mildMessages: 0,
      reporterHashes: [],
      spamStrikes: 0,
      banCount: 0,
      botScore: 0,
      restrictedUntil: 0,
      updatedAt: now,
      expiresAt: now + RETENTION_MS.safetyRecords,
    };
    this.safetyRecords.set(deviceHash, fresh);
    return fresh;
  }

  public isRestricted(deviceHash: string): boolean {
    const rec = this.safetyRecords.get(deviceHash);
    return Boolean(rec && rec.restrictedUntil > Date.now());
  }

  public addBlock(deviceHashA: string, deviceHashB: string): void {
    if (deviceHashA === deviceHashB) {
      return;
    }
    const now = Date.now();
    const pairHash = hashDevicePair(deviceHashA, deviceHashB);
    const existing = this.blocks.get(pairHash);
    const isNewBlock = !existing || existing.expiresAt <= now;
    this.blocks.set(pairHash, {
      pairHash,
      createdAt: now,
      expiresAt: now + RETENTION_MS.blocks,
    });
    if (isNewBlock) {
      this.getOrCreateDaily(utcDateKey(now)).blocks += 1;
    }
    this.scheduleSave();
  }

  public isBlocked(deviceHashA: string, deviceHashB: string): boolean {
    if (deviceHashA === deviceHashB) {
      return false;
    }
    const pairHash = hashDevicePair(deviceHashA, deviceHashB);
    const entry = this.blocks.get(pairHash);
    if (!entry) {
      return false;
    }
    if (entry.expiresAt <= Date.now()) {
      this.blocks.delete(pairHash);
      return false;
    }
    return true;
  }

  // ---- Reports (last 50 messages, 90-day retention) ----

  public createReport(input: {
    roomId: string;
    reporterDeviceHash: string;
    reportedDeviceHash: string;
    reportedFingerprintHash?: string | null;
    reportedIpHash: string | null;
    reason: ReportReason;
    note: string;
    messages: ReportMessageSnapshot[];
  }): { report: ReportRecord; distinctReporters: number; shouldWarn: boolean; ban: BanRecord | null } {
    const now = Date.now();
    const report: ReportRecord = {
      id: generateRecordId('rep'),
      roomId: input.roomId,
      reporterDeviceHash: input.reporterDeviceHash,
      reportedDeviceHash: input.reportedDeviceHash,
      reportedFingerprintHash: input.reportedFingerprintHash ?? null,
      reportedIpHash: input.reportedIpHash,
      reason: input.reason,
      severity: severityForReason(input.reason),
      note: input.note,
      messages: input.messages.slice(-REPORT_CONTEXT_MESSAGES),
      status: 'open',
      notes: [],
      createdAt: now,
      updatedAt: now,
      expiresAt: now + RETENTION_MS.reports,
    };
    this.reports.set(report.id, report);
    const daily = this.getOrCreateDaily(utcDateKey(now));
    daily.reports += 1;
    daily.reportsByReason[input.reason] += 1;
    this.getOrCreateHourly(utcHourKey(now)).reports += 1;

    if (input.reporterDeviceHash === input.reportedDeviceHash) {
      this.scheduleSave();
      return { report, distinctReporters: 0, shouldWarn: false, ban: null };
    }

    const rec = this.getSafetyRecord(input.reportedDeviceHash);
    if (!rec.reporterHashes.includes(input.reporterDeviceHash)) {
      rec.reporterHashes.push(input.reporterDeviceHash);
    }
    rec.updatedAt = now;
    rec.expiresAt = now + RETENTION_MS.safetyRecords;

    const distinctReporters = rec.reporterHashes.length;
    let shouldWarn = false;
    let ban: BanRecord | null = null;

    if (distinctReporters >= 2) {
      rec.restrictedUntil = Math.max(rec.restrictedUntil, now + 24 * 60 * 60 * 1000);
    }
    if (distinctReporters === 2) {
      rec.warnings += 1;
      shouldWarn = true;
    } else if (distinctReporters === 4 || distinctReporters === 6 || distinctReporters >= 8) {
      const idx = Math.min(rec.banCount + 1, ABUSE_BAN_MS.length - 1);
      rec.banCount += 1;
      ban = this.issueBan({
        deviceHash: input.reportedDeviceHash,
        fingerprintHash: input.reportedFingerprintHash ?? null,
        ipHash: input.reportedIpHash,
        kind: 'ban',
        reason: 'Multiple reports from other people',
        durationMs: ABUSE_BAN_MS[idx],
      });
    }

    this.scheduleSave();
    return { report, distinctReporters, shouldWarn, ban };
  }

  public listReports(filters: {
    reason?: ReportReason;
    status?: ReportStatus;
    date?: string;
  } = {}): Array<Omit<ReportRecord, 'messages'> & { messageCount: number }> {
    const now = Date.now();
    const out: ReportRecord[] = [];
    for (const r of this.reports.values()) {
      if (r.expiresAt <= now) continue;
      if (filters.reason && r.reason !== filters.reason) continue;
      if (filters.status && r.status !== filters.status) continue;
      if (filters.date && utcDateKey(r.createdAt) !== filters.date) continue;
      out.push(r);
    }
    out.sort((a, b) => {
      const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
      if (sevDiff !== 0) return sevDiff;
      return b.createdAt - a.createdAt;
    });
    return out.map(({ messages, ...rest }) => ({
      ...rest,
      messageCount: messages.length,
    }));
  }

  public getReport(id: string): ReportRecord | null {
    const r = this.reports.get(id);
    if (!r || r.expiresAt <= Date.now()) {
      return null;
    }
    return r;
  }

  public updateReportStatus(id: string, status: ReportStatus): ReportRecord | null {
    const r = this.getReport(id);
    if (!r) return null;
    r.status = status;
    r.updatedAt = Date.now();
    this.scheduleSave();
    return r;
  }

  public addReportNote(id: string, author: string, text: string): AdminNote | null {
    const r = this.getReport(id);
    if (!r) return null;
    const note: AdminNote = {
      id: generateRecordId('not'),
      author,
      text: text.trim().slice(0, 1000),
      createdAt: Date.now(),
    };
    r.notes.push(note);
    r.updatedAt = Date.now();
    this.scheduleSave();
    return note;
  }

  // ---- Flagged single messages (7-day auto-delete) ----

  public addFlaggedMessage(input: {
    roomId: string | null;
    deviceHash: string;
    reason: FlaggedReason;
    text: string;
  }): FlaggedMessageRecord {
    const now = Date.now();
    const record: FlaggedMessageRecord = {
      id: generateRecordId('flg'),
      roomId: input.roomId,
      deviceHash: input.deviceHash,
      reason: input.reason,
      severity: severityForFlagged(input.reason),
      text: input.text,
      reviewed: false,
      createdAt: now,
      expiresAt: now + RETENTION_MS.flaggedMessages,
    };
    this.flaggedMessages.set(record.id, record);
    this.scheduleSave();
    return record;
  }

  public listFlaggedMessages(filters: {
    reason?: FlaggedReason;
    reviewed?: boolean;
  } = {}): FlaggedMessageRecord[] {
    const now = Date.now();
    const out: FlaggedMessageRecord[] = [];
    for (const f of this.flaggedMessages.values()) {
      if (f.expiresAt <= now) continue;
      if (filters.reason && f.reason !== filters.reason) continue;
      if (filters.reviewed !== undefined && f.reviewed !== filters.reviewed) continue;
      out.push(f);
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  }

  public getFlaggedMessage(id: string): FlaggedMessageRecord | null {
    const f = this.flaggedMessages.get(id);
    if (!f || f.expiresAt <= Date.now()) return null;
    return f;
  }

  public markFlaggedReviewed(id: string, reviewed = true): FlaggedMessageRecord | null {
    const f = this.getFlaggedMessage(id);
    if (!f) return null;
    f.reviewed = reviewed;
    this.scheduleSave();
    return f;
  }

  public deleteFlaggedMessage(id: string): boolean {
    const deleted = this.flaggedMessages.delete(id);
    if (deleted) this.scheduleSave();
    return deleted;
  }

  public isRoomFlagged(roomId: string): boolean {
    const now = Date.now();
    for (const r of this.reports.values()) {
      if (r.expiresAt > now && r.roomId === roomId) return true;
    }
    for (const f of this.flaggedMessages.values()) {
      if (f.expiresAt > now && f.roomId === roomId) return true;
    }
    return false;
  }

  // ---- Automated abuse & spam tracking ----

  public recordBlockedMessage(
    deviceHash: string,
    fingerprintHash: string | null,
    ipHash: string | null,
  ): { warn: boolean; ban: BanRecord | null } {
    const now = Date.now();
    const rec = this.getSafetyRecord(deviceHash);
    rec.blockedMessages += 1;
    rec.updatedAt = now;
    rec.expiresAt = now + RETENTION_MS.safetyRecords;

    if (rec.blockedMessages >= 3) {
      rec.restrictedUntil = Math.max(rec.restrictedUntil, now + 12 * 60 * 60 * 1000);
    }
    if (rec.blockedMessages === 2) {
      rec.warnings += 1;
      this.scheduleSave();
      return { warn: true, ban: null };
    }
    if (rec.blockedMessages >= 4 && rec.blockedMessages % 2 === 0) {
      const duration = ABUSE_BAN_MS[Math.min(rec.banCount, ABUSE_BAN_MS.length - 1)];
      rec.banCount += 1;
      const ban = this.issueBan({
        deviceHash,
        fingerprintHash,
        ipHash,
        kind: 'ban',
        reason: 'Repeated blocked language',
        durationMs: duration,
      });
      return { warn: false, ban };
    }
    this.scheduleSave();
    return { warn: false, ban: null };
  }

  public recordMildMessage(deviceHash: string): { warn: boolean } {
    const now = Date.now();
    const rec = this.getSafetyRecord(deviceHash);
    rec.mildMessages += 1;
    rec.updatedAt = now;
    rec.expiresAt = now + RETENTION_MS.safetyRecords;

    if (rec.mildMessages >= 6) {
      rec.restrictedUntil = Math.max(rec.restrictedUntil, now + 12 * 60 * 60 * 1000);
    }
    if (rec.mildMessages === 4) {
      rec.warnings += 1;
      this.scheduleSave();
      return { warn: true };
    }
    this.scheduleSave();
    return { warn: false };
  }

  public recordManualWarning(deviceHash: string): void {
    const now = Date.now();
    const rec = this.getSafetyRecord(deviceHash);
    rec.warnings += 1;
    rec.updatedAt = now;
    rec.expiresAt = now + RETENTION_MS.safetyRecords;
    this.scheduleSave();
  }

  // Same flagged message sent to 5 chats triggers escalating cooldowns: 1h, 1h, 6h, 12h.
  public recordFlaggedSpamCandidate(input: {
    deviceHash: string;
    fingerprintHash: string | null;
    ipHash: string | null;
    messageHash: string;
    roomId: string;
  }): BanRecord | null {
    const now = Date.now();
    const key = `${input.deviceHash}:${input.messageHash}`;
    const existing = this.spamTrackers.get(key);
    let tracker: SpamTracker;
    if (existing && existing.expiresAt > now) {
      tracker = existing;
    } else {
      tracker = { roomIds: [], lastTriggeredCount: 0, expiresAt: now + RETENTION_MS.spamTrackers };
      this.spamTrackers.set(key, tracker);
    }

    if (!tracker.roomIds.includes(input.roomId)) {
      tracker.roomIds.push(input.roomId);
    }
    tracker.expiresAt = now + RETENTION_MS.spamTrackers;

    if (tracker.roomIds.length >= 5 && tracker.roomIds.length > tracker.lastTriggeredCount) {
      tracker.lastTriggeredCount = tracker.roomIds.length;
      const rec = this.getSafetyRecord(input.deviceHash);
      const duration = SPAM_COOLDOWN_MS[Math.min(rec.spamStrikes, SPAM_COOLDOWN_MS.length - 1)];
      rec.spamStrikes += 1;
      rec.restrictedUntil = Math.max(rec.restrictedUntil, now + duration);
      rec.updatedAt = now;
      return this.issueBan({
        deviceHash: input.deviceHash,
        fingerprintHash: input.fingerprintHash,
        ipHash: input.ipHash,
        kind: 'cooldown',
        reason: 'Same flagged message sent to multiple chats',
        durationMs: duration,
      });
    }
    this.scheduleSave();
    return null;
  }

  public updateBotScore(
    deviceHash: string,
    delta: number,
  ): { score: number; requireTurnstile: boolean } {
    const now = Date.now();
    const rec = this.getSafetyRecord(deviceHash);
    rec.botScore = Math.max(0, Math.min(20, rec.botScore + delta));
    rec.updatedAt = now;
    if (rec.botScore >= 6) {
      rec.restrictedUntil = Math.max(rec.restrictedUntil, now + 6 * 60 * 60 * 1000);
    }
    return { score: rec.botScore, requireTurnstile: rec.botScore >= 6 };
  }

  // ---- Bans ----

  public isBanActive(ban: BanRecord, now = Date.now()): boolean {
    if (ban.liftedAt !== null) return false;
    if (ban.permanent || ban.expiresAt === null) return true;
    return ban.expiresAt > now;
  }

  public issueBan(input: {
    deviceHash: string;
    fingerprintHash: string | null;
    ipHash: string | null;
    kind: 'cooldown' | 'ban';
    reason: string;
    durationMs?: number;
    permanent?: boolean;
  }): BanRecord {
    const now = Date.now();
    const permanent = input.permanent === true;
    const ban: BanRecord = {
      banId: generateBanId(),
      deviceHash: input.deviceHash,
      fingerprintHash: input.fingerprintHash,
      ipHash: input.ipHash,
      kind: permanent ? 'ban' : input.kind,
      reason: input.reason.trim().slice(0, 300) || 'Rule violation',
      createdAt: now,
      updatedAt: now,
      expiresAt: permanent ? null : now + Math.max(60_000, input.durationMs ?? 3_600_000),
      permanent,
      appealSubmitted: false,
      liftedAt: null,
      notes: [],
    };
    this.bans.set(ban.banId, ban);
    this.getOrCreateDaily(utcDateKey(now)).bans += 1;
    this.getOrCreateHourly(utcHourKey(now)).bans += 1;
    this.scheduleSave();
    return ban;
  }

  public findActiveBan(input: {
    deviceHash: string | null;
    fingerprintHash: string | null;
    ipHash: string | null;
  }): BanRecord | null {
    const now = Date.now();
    let linkedDevices: Set<string> | null = null;
    if (input.fingerprintHash) {
      const fp = this.fingerprints.get(input.fingerprintHash);
      if (fp && fp.expiresAt > now) {
        linkedDevices = new Set(fp.deviceHashes);
      }
    }

    let strongest: BanRecord | null = null;
    for (const ban of this.bans.values()) {
      if (!this.isBanActive(ban, now)) continue;
      const matchesDevice = Boolean(input.deviceHash && ban.deviceHash === input.deviceHash);
      const matchesFp = Boolean(
        input.fingerprintHash &&
          ban.fingerprintHash === input.fingerprintHash &&
          now - ban.createdAt <= RETENTION_MS.fingerprints,
      );
      const matchesLinked = Boolean(linkedDevices && linkedDevices.has(ban.deviceHash));
      const matchesIpWithFp = Boolean(
        input.ipHash &&
          ban.ipHash === input.ipHash &&
          input.fingerprintHash &&
          ban.fingerprintHash === input.fingerprintHash,
      );

      if (matchesDevice || matchesFp || matchesLinked || matchesIpWithFp) {
        if (!strongest) {
          strongest = ban;
        } else if (ban.permanent || ban.expiresAt === null) {
          strongest = ban;
        } else if (!strongest.permanent && strongest.expiresAt !== null && ban.expiresAt > strongest.expiresAt) {
          strongest = ban;
        }
      }
    }
    return strongest;
  }

  public getBanById(banId: string): BanRecord | null {
    const ban = this.bans.get(banId);
    if (!ban || !this.isBanActive(ban)) return null;
    return ban;
  }

  public getAnyBanById(banId: string): BanRecord | null {
    return this.bans.get(banId) ?? null;
  }

  public listBans(options: { query?: string; status?: 'active' | 'all' | 'inactive' } = {}): BanRecord[] {
    const now = Date.now();
    const q = (options.query ?? '').trim().toUpperCase();
    const out: BanRecord[] = [];
    for (const ban of this.bans.values()) {
      const active = this.isBanActive(ban, now);
      if (options.status === 'active' && !active) continue;
      if (options.status === 'inactive' && active) continue;
      if (q && !ban.banId.toUpperCase().includes(q) && !ban.reason.toUpperCase().includes(q)) {
        continue;
      }
      out.push(ban);
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  }

  public updateBan(
    banId: string,
    patch: { reason?: string; durationMs?: number; permanent?: boolean; active?: boolean },
  ): BanRecord | null {
    const ban = this.bans.get(banId);
    if (!ban) return null;
    const now = Date.now();
    if (patch.reason !== undefined) {
      const trimmed = patch.reason.trim().slice(0, 300);
      if (trimmed) ban.reason = trimmed;
    }
    if (patch.permanent === true) {
      ban.permanent = true;
      ban.expiresAt = null;
      ban.kind = 'ban';
      ban.liftedAt = null;
    } else if (patch.durationMs !== undefined) {
      ban.permanent = false;
      ban.expiresAt = now + Math.max(60_000, patch.durationMs);
      ban.liftedAt = null;
    }
    if (patch.active === false && ban.liftedAt === null) {
      ban.liftedAt = now;
    } else if (patch.active === true && ban.liftedAt !== null) {
      ban.liftedAt = null;
    }
    ban.updatedAt = now;
    this.scheduleSave();
    return ban;
  }

  public unban(banId: string): BanRecord | null {
    return this.updateBan(banId, { active: false });
  }

  public unbanByDeviceHash(deviceHash: string): number {
    const now = Date.now();
    let count = 0;
    for (const ban of this.bans.values()) {
      if (ban.deviceHash === deviceHash && this.isBanActive(ban, now)) {
        ban.liftedAt = now;
        ban.updatedAt = now;
        count += 1;
      }
    }
    if (count > 0) this.scheduleSave();
    return count;
  }

  public deleteBan(banId: string): boolean {
    const deleted = this.bans.delete(banId);
    if (deleted) this.scheduleSave();
    return deleted;
  }

  public addBanNote(banId: string, author: string, text: string): AdminNote | null {
    const ban = this.bans.get(banId);
    if (!ban) return null;
    const note: AdminNote = {
      id: generateRecordId('not'),
      author,
      text: text.trim().slice(0, 1000),
      createdAt: Date.now(),
    };
    ban.notes.push(note);
    ban.updatedAt = Date.now();
    this.scheduleSave();
    return note;
  }

  // ---- Appeals ----

  public submitAppeal(input: {
    banId: string;
    deviceHash: string | null;
    fingerprintHash: string | null;
    message: string;
    contactEmail: string | null;
  }): { ok: boolean; error?: string } {
    const ban = this.getBanById(input.banId);
    if (!ban) {
      return { ok: false, error: 'We could not find an active restriction with that Ban ID.' };
    }
    const ownsBan =
      (input.deviceHash && ban.deviceHash === input.deviceHash) ||
      (input.fingerprintHash && ban.fingerprintHash === input.fingerprintHash);
    if (!ownsBan) {
      return { ok: false, error: 'We could not find an active restriction with that Ban ID.' };
    }
    if (ban.appealSubmitted || this.appealsByBanId.has(ban.banId)) {
      return { ok: false, error: 'An appeal has already been submitted for this Ban ID.' };
    }

    const now = Date.now();
    const appeal: AppealRecord = {
      id: generateRecordId('apl'),
      banId: ban.banId,
      deviceHash: ban.deviceHash,
      message: input.message,
      contactEmail: input.contactEmail,
      status: 'open',
      response: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: now,
      expiresAt: now + RETENTION_MS.reports,
    };
    this.appealsByBanId.set(ban.banId, appeal);
    ban.appealSubmitted = true;
    ban.updatedAt = now;
    this.scheduleSave();
    return { ok: true };
  }

  public listAppeals(status?: 'open' | 'approved' | 'denied'): Array<
    AppealRecord & { banReason: string | null; banActive: boolean }
  > {
    const now = Date.now();
    const out: Array<AppealRecord & { banReason: string | null; banActive: boolean }> = [];
    for (const apl of this.appealsByBanId.values()) {
      if (apl.expiresAt <= now) continue;
      if (status && apl.status !== status) continue;
      const ban = this.bans.get(apl.banId) ?? null;
      out.push({
        ...apl,
        banReason: ban?.reason ?? null,
        banActive: ban ? this.isBanActive(ban, now) : false,
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  }

  public resolveAppeal(
    appealId: string,
    decision: 'approved' | 'denied',
    response: string,
    actor: string,
  ): AppealRecord | null {
    for (const apl of this.appealsByBanId.values()) {
      if (apl.id !== appealId) continue;
      const now = Date.now();
      apl.status = decision;
      apl.response = response.trim().slice(0, 1000) || null;
      apl.reviewedBy = actor;
      apl.reviewedAt = now;
      if (decision === 'approved') {
        this.unban(apl.banId);
      }
      this.scheduleSave();
      return apl;
    }
    return null;
  }

  // ---- Feedback, support messages, feature requests ----

  public createSubmission(input: {
    type: SubmissionType;
    subject: string;
    message: string;
    contactEmail: string | null;
    rating?: number | null;
  }): SubmissionRecord {
    const now = Date.now();
    const validRating =
      input.type === 'feedback' &&
      typeof input.rating === 'number' &&
      Number.isInteger(input.rating) &&
      input.rating >= 1 &&
      input.rating <= 5
        ? input.rating
        : null;
    const rec: SubmissionRecord = {
      id: generateRecordId('sub'),
      type: input.type,
      subject: input.subject.trim().slice(0, 140),
      message: input.message.trim().slice(0, 2000),
      contactEmail: input.contactEmail,
      rating: validRating,
      status: 'open',
      createdAt: now,
      updatedAt: now,
      expiresAt: now + SUBMISSION_RETENTION_MS,
    };
    this.submissions.set(rec.id, rec);
    if (validRating !== null) {
      this.getOrCreateDaily(utcDateKey(now)).feedbackRatings[validRating - 1] += 1;
    }
    this.scheduleSave();
    return rec;
  }

  public listSubmissions(filters: {
    type?: SubmissionType;
    status?: SubmissionStatus;
  } = {}): SubmissionRecord[] {
    const now = Date.now();
    const out: SubmissionRecord[] = [];
    for (const s of this.submissions.values()) {
      if (s.expiresAt <= now) continue;
      if (filters.type && s.type !== filters.type) continue;
      if (filters.status && s.status !== filters.status) continue;
      out.push(s);
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  }

  public updateSubmissionStatus(id: string, status: SubmissionStatus): SubmissionRecord | null {
    const s = this.submissions.get(id);
    if (!s) return null;
    s.status = status;
    s.updatedAt = Date.now();
    this.scheduleSave();
    return s;
  }

  public deleteSubmission(id: string): boolean {
    const deleted = this.submissions.delete(id);
    if (deleted) this.scheduleSave();
    return deleted;
  }

  // ---- Admin action log ----

  public addActionLog(input: {
    actor: string;
    action: string;
    targetType: ActionLogRecord['targetType'];
    targetId?: string | null;
    detail: string;
    ipHash?: string | null;
  }): ActionLogRecord {
    const now = Date.now();
    const entry: ActionLogRecord = {
      id: generateRecordId('log'),
      actor: input.actor.slice(0, 64),
      action: input.action.slice(0, 64),
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      detail: input.detail.slice(0, 500),
      ipHash: input.ipHash ?? null,
      createdAt: now,
      expiresAt: now + RETENTION_MS.totals,
    };
    this.actionLog.push(entry);
    if (this.actionLog.length > 5000) {
      this.actionLog.splice(0, this.actionLog.length - 5000);
    }
    this.scheduleSave();
    return entry;
  }

  public listActionLog(limit = 200): ActionLogRecord[] {
    const clamped = Math.max(1, Math.min(1000, Math.round(limit)));
    return this.actionLog.slice(-clamped).reverse();
  }

  // ---- Dashboard overview ----

  public getDashboardSummary() {
    const now = Date.now();
    let reportsWaiting = 0;
    for (const r of this.reports.values()) {
      if (r.expiresAt > now && r.status === 'open') reportsWaiting += 1;
    }
    let activeBans = 0;
    for (const b of this.bans.values()) {
      if (this.isBanActive(b, now)) activeBans += 1;
    }
    let openAppeals = 0;
    for (const a of this.appealsByBanId.values()) {
      if (a.expiresAt > now && a.status === 'open') openAppeals += 1;
    }
    let unreadSubmissions = 0;
    for (const s of this.submissions.values()) {
      if (s.expiresAt > now && s.status === 'open') unreadSubmissions += 1;
    }
    let unreviewedFlagged = 0;
    for (const f of this.flaggedMessages.values()) {
      if (f.expiresAt > now && !f.reviewed) unreviewedFlagged += 1;
    }
    const last8 = this.getStatsLastDays(8);
    const today = last8[7];
    const yesterday = last8[6];
    const prev7Reports = last8.slice(0, 7).reduce((sum, d) => sum + d.reports, 0);
    const avgReportsPrev7d = prev7Reports / 7;
    return {
      reportsWaiting,
      activeBans,
      openAppeals,
      unreadSubmissions,
      unreviewedFlagged,
      today,
      yesterday,
      avgReportsPrev7d,
    };
  }

  public sweepExpired(): void {
    const now = Date.now();
    let changed = false;
    const sweepMap = <V extends { expiresAt: number }>(map: Map<string, V>) => {
      for (const [k, v] of map) {
        if (v.expiresAt <= now) {
          map.delete(k);
          changed = true;
        }
      }
    };
    sweepMap(this.reports);
    sweepMap(this.flaggedMessages);
    sweepMap(this.blocks);
    sweepMap(this.fingerprints);
    sweepMap(this.safetyRecords);
    sweepMap(this.spamTrackers);
    sweepMap(this.appealsByBanId);
    sweepMap(this.submissions);
    sweepMap(this.dailyStats);
    sweepMap(this.hourlyStats);

    const minCutoff = utcMinuteBucket(now) - MINUTE_BUCKET_RETENTION_MS;
    for (const key of this.minuteStats.keys()) {
      if (key < minCutoff) this.minuteStats.delete(key);
    }
    const visitorCutoff = now - RETENTION_MS.totals;
    for (const [hash, ts] of this.seenVisitorHashes) {
      if (ts <= visitorCutoff) {
        this.seenVisitorHashes.delete(hash);
        this.markAnalyticsDirty();
      }
    }

    for (const [k, v] of this.bans) {
      if (!v.permanent && v.expiresAt !== null && v.expiresAt + RETENTION_MS.reports <= now) {
        this.bans.delete(k);
        changed = true;
      }
    }
    if (this.actionLog.length > 0) {
      const before = this.actionLog.length;
      let writeIdx = 0;
      for (let i = 0; i < this.actionLog.length; i += 1) {
        if (this.actionLog[i].expiresAt > now) {
          this.actionLog[writeIdx++] = this.actionLog[i];
        }
      }
      this.actionLog.length = writeIdx;
      if (writeIdx !== before) changed = true;
    }
    if (changed) {
      this.scheduleSave();
    }
  }
}
