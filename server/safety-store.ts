import {
  REPORT_CONTEXT_MESSAGES,
  RETENTION_MS,
  type BanInfo,
  type FlaggedReason,
  type ReportReason,
  type SubmissionType,
} from '../shared/chat-types.ts';
import { buildDefaultWordEntries, type WordList } from '../shared/safety-filter.ts';
import { generateBanId, generateRecordId, hashDevicePair } from './crypto-hash.ts';

export type ReportSeverity = 'low' | 'medium' | 'high' | 'critical';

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
  reportedIpHash: string | null;
  reason: ReportReason;
  severity: ReportSeverity;
  note: string;
  messages: ReportMessageSnapshot[];
  createdAt: number;
  expiresAt: number;
}

export interface FlaggedMessageRecord {
  id: string;
  roomId: string | null;
  deviceHash: string;
  reason: FlaggedReason;
  severity: ReportSeverity;
  text: string;
  createdAt: number;
  expiresAt: number;
}

export interface BlockRecord {
  pairHash: string;
  createdAt: number;
  expiresAt: number;
}

export interface BanRecord {
  banId: string;
  deviceHash: string;
  ipHash: string | null;
  kind: 'cooldown' | 'ban';
  reason: string;
  createdAt: number;
  expiresAt: number | null;
  permanent: boolean;
  appealSubmitted: boolean;
}

export interface AppealRecord {
  id: string;
  banId: string;
  deviceHash: string;
  message: string;
  contactEmail: string | null;
  createdAt: number;
  expiresAt: number;
}

export interface SubmissionRecord {
  id: string;
  type: SubmissionType;
  subject: string;
  message: string;
  contactEmail: string | null;
  rating: number | null;
  createdAt: number;
  expiresAt: number;
}

export interface SafetyRecord {
  deviceHash: string;
  warnings: number;
  blockedMessages: number;
  mildMessages: number;
  reporterHashes: string[];
  spamStrikes: number;
  banCount: number;
  restrictedUntil: number;
  updatedAt: number;
  expiresAt: number;
}

interface SpamTracker {
  roomIds: string[];
  lastTriggeredCount: number;
  expiresAt: number;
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

const MAX_REPORTS = 500;
const MAX_FLAGGED = 500;
const MAX_BLOCKS = 2000;
const MAX_BANS = 1000;
const MAX_APPEALS = 500;
const MAX_SUBMISSIONS = 500;
const MAX_SAFETY_RECORDS = 2000;
const MAX_SPAM_TRACKERS = 2000;
const SUBMISSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const APPEAL_TTL_MS = 30 * 24 * 60 * 60 * 1000;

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

function capMapSize<K, V>(map: Map<K, V>, maxSize: number): void {
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    map.delete(oldestKey);
  }
}

function sweepExpired<V extends { expiresAt: number | null }>(map: Map<string, V>, now: number): void {
  for (const [key, value] of map) {
    if (value.expiresAt !== null && value.expiresAt <= now) {
      map.delete(key);
    }
  }
}

// Pure in-memory safety store with TTL cleanup and size caps.
// Records may reset when the server restarts.
export class SafetyStore {
  private readonly reports = new Map<string, ReportRecord>();
  private readonly flaggedMessages = new Map<string, FlaggedMessageRecord>();
  private readonly blocks = new Map<string, BlockRecord>();
  private readonly safetyRecords = new Map<string, SafetyRecord>();
  private readonly bans = new Map<string, BanRecord>();
  private readonly appeals = new Map<string, AppealRecord>();
  private readonly submissions = new Map<string, SubmissionRecord>();
  private readonly spamTrackers = new Map<string, SpamTracker>();
  private readonly wordList: WordList;
  private readonly sweepTimer: ReturnType<typeof setInterval>;

  constructor() {
    const entries = buildDefaultWordEntries();
    this.wordList = {
      severe: entries.filter((e) => e.severity === 'block').map((e) => e.word),
      mild: entries.filter((e) => e.severity === 'mild').map((e) => e.word),
      updatedAt: Date.now(),
    };
    this.sweepTimer = setInterval(() => this.sweepExpiredRecords(), 10 * 60_000);
    this.sweepTimer.unref();
  }

  public dispose(): void {
    clearInterval(this.sweepTimer);
  }

  public getWordList(): WordList {
    return this.wordList;
  }

  private getOrCreateSafetyRecord(deviceHash: string, now = Date.now()): SafetyRecord {
    const existing = this.safetyRecords.get(deviceHash);
    if (existing && existing.expiresAt > now) {
      existing.updatedAt = now;
      existing.expiresAt = now + RETENTION_MS.safetyRecords;
      return existing;
    }
    const created: SafetyRecord = {
      deviceHash,
      warnings: 0,
      blockedMessages: 0,
      mildMessages: 0,
      reporterHashes: [],
      spamStrikes: 0,
      banCount: 0,
      restrictedUntil: 0,
      updatedAt: now,
      expiresAt: now + RETENTION_MS.safetyRecords,
    };
    this.safetyRecords.set(deviceHash, created);
    capMapSize(this.safetyRecords, MAX_SAFETY_RECORDS);
    return created;
  }

  // ---- Blocks (in-memory, 30-day TTL, size cap) ----

  public addBlock(deviceHashA: string, deviceHashB: string): void {
    const now = Date.now();
    const pairHash = hashDevicePair(deviceHashA, deviceHashB);
    this.blocks.delete(pairHash);
    this.blocks.set(pairHash, {
      pairHash,
      createdAt: now,
      expiresAt: now + RETENTION_MS.blocks,
    });
    capMapSize(this.blocks, MAX_BLOCKS);
  }

  public isBlocked(deviceHashA: string, deviceHashB: string): boolean {
    const pairHash = hashDevicePair(deviceHashA, deviceHashB);
    const rec = this.blocks.get(pairHash);
    if (!rec) {
      return false;
    }
    if (rec.expiresAt <= Date.now()) {
      this.blocks.delete(pairHash);
      return false;
    }
    return true;
  }

  public isRestricted(deviceHash: string): boolean {
    const rec = this.safetyRecords.get(deviceHash);
    if (!rec) {
      return false;
    }
    return rec.restrictedUntil > Date.now();
  }

  // ---- Reports (last 500 in memory + one structured JSON line to console.log) ----

  public createReport(input: {
    roomId: string;
    reporterDeviceHash: string;
    reportedDeviceHash: string;
    reportedIpHash: string | null;
    reason: ReportReason;
    note: string;
    messages: ReportMessageSnapshot[];
  }): { report: ReportRecord; shouldWarn: boolean; ban: BanRecord | null } {
    const now = Date.now();
    const lastMessages = input.messages.slice(-REPORT_CONTEXT_MESSAGES);
    const report: ReportRecord = {
      id: generateRecordId('rep'),
      roomId: input.roomId,
      reporterDeviceHash: input.reporterDeviceHash,
      reportedDeviceHash: input.reportedDeviceHash,
      reportedIpHash: input.reportedIpHash,
      reason: input.reason,
      severity: severityForReason(input.reason),
      note: input.note.trim().slice(0, 400),
      messages: lastMessages,
      createdAt: now,
      expiresAt: now + RETENTION_MS.reports,
    };
    this.reports.set(report.id, report);
    capMapSize(this.reports, MAX_REPORTS);

    // Log one structured JSON line for review in Vercel Logs (never raw IPs).
    console.log(
      JSON.stringify({
        event: 'adda_dei_report',
        id: report.id,
        reason: report.reason,
        severity: report.severity,
        timestamp: new Date(now).toISOString(),
        reporterHash: report.reporterDeviceHash,
        reportedHash: report.reportedDeviceHash,
        reportedIpHash: report.reportedIpHash,
        note: report.note,
        messageCount: lastMessages.length,
        messages: lastMessages,
      }),
    );

    const rec = this.getOrCreateSafetyRecord(input.reportedDeviceHash, now);
    if (!rec.reporterHashes.includes(input.reporterDeviceHash)) {
      rec.reporterHashes.push(input.reporterDeviceHash);
    }

    const distinctCount = rec.reporterHashes.length;
    let shouldWarn = false;
    let ban: BanRecord | null = null;

    if (distinctCount >= 2) {
      rec.restrictedUntil = Math.max(rec.restrictedUntil, now + 24 * 60 * 60 * 1000);
    }
    if (distinctCount === 2) {
      rec.warnings += 1;
      shouldWarn = true;
    }
    if (distinctCount >= 3 || (input.reason === 'underage_or_unsafe' && distinctCount >= 2)) {
      const duration =
        input.reason === 'underage_or_unsafe'
          ? 24 * 60 * 60 * 1000
          : ABUSE_BAN_MS[Math.min(rec.banCount, ABUSE_BAN_MS.length - 1)];
      ban = this.issueBan({
        deviceHash: input.reportedDeviceHash,
        ipHash: input.reportedIpHash,
        kind: 'ban',
        reason:
          input.reason === 'underage_or_unsafe'
            ? 'Multiple safety reports received.'
            : 'Multiple reports from different users.',
        durationMs: duration,
      });
    }

    return { report, shouldWarn, ban };
  }

  public getReportCount(): number {
    return this.reports.size;
  }

  // ---- Flagged single messages (in-memory, 7-day TTL, size cap) ----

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
      text: input.text.slice(0, 1000),
      createdAt: now,
      expiresAt: now + RETENTION_MS.flaggedMessages,
    };
    this.flaggedMessages.set(record.id, record);
    capMapSize(this.flaggedMessages, MAX_FLAGGED);
    return record;
  }

  // ---- Word filter warnings, abuse escalation, and spam cooldowns ----

  public recordBlockedMessage(
    deviceHash: string,
    ipHash: string | null,
  ): { warn: boolean; ban: BanRecord | null } {
    const now = Date.now();
    const rec = this.getOrCreateSafetyRecord(deviceHash, now);
    rec.blockedMessages += 1;

    if (rec.blockedMessages >= 2) {
      rec.restrictedUntil = Math.max(rec.restrictedUntil, now + 12 * 60 * 60 * 1000);
    }

    if (rec.blockedMessages === 1) {
      rec.warnings += 1;
      return { warn: true, ban: null };
    }

    if (rec.blockedMessages >= 3 && rec.blockedMessages % 2 === 1) {
      const idx = Math.min(rec.banCount, ABUSE_BAN_MS.length - 1);
      const ban = this.issueBan({
        deviceHash,
        ipHash,
        kind: 'ban',
        reason: 'Repeated severe or explicit language.',
        durationMs: ABUSE_BAN_MS[idx],
      });
      return { warn: false, ban };
    }

    return { warn: false, ban: null };
  }

  public recordMildMessage(deviceHash: string): { warn: boolean } {
    const now = Date.now();
    const rec = this.getOrCreateSafetyRecord(deviceHash, now);
    rec.mildMessages += 1;
    if (rec.mildMessages === 3) {
      rec.warnings += 1;
      return { warn: true };
    }
    return { warn: false };
  }

  public recordFlaggedSpamCandidate(input: {
    deviceHash: string;
    ipHash: string | null;
    messageHash: string;
    roomId: string;
  }): BanRecord | null {
    const now = Date.now();
    const key = `${input.deviceHash}:${input.messageHash}`;
    let tracker = this.spamTrackers.get(key);
    if (!tracker || tracker.expiresAt <= now) {
      tracker = { roomIds: [], lastTriggeredCount: 0, expiresAt: now + RETENTION_MS.spamTrackers };
      this.spamTrackers.set(key, tracker);
      capMapSize(this.spamTrackers, MAX_SPAM_TRACKERS);
    }
    if (!tracker.roomIds.includes(input.roomId)) {
      tracker.roomIds.push(input.roomId);
    }
    tracker.expiresAt = now + RETENTION_MS.spamTrackers;

    if (tracker.roomIds.length >= 5 && tracker.roomIds.length - tracker.lastTriggeredCount >= 5) {
      tracker.lastTriggeredCount = tracker.roomIds.length;
      const rec = this.getOrCreateSafetyRecord(input.deviceHash, now);
      const durationMs = SPAM_COOLDOWN_MS[Math.min(rec.spamStrikes, SPAM_COOLDOWN_MS.length - 1)];
      rec.spamStrikes += 1;
      return this.issueBan({
        deviceHash: input.deviceHash,
        ipHash: input.ipHash,
        kind: 'cooldown',
        reason: 'Repeated spam or flagged messages across multiple chats.',
        durationMs,
      });
    }
    return null;
  }

  // ---- Bans (in-memory, TTL cleanup, size cap) ----

  public issueBan(input: {
    deviceHash: string;
    ipHash: string | null;
    kind: 'cooldown' | 'ban';
    reason: string;
    durationMs: number | null;
  }): BanRecord {
    const now = Date.now();
    let banId = generateBanId();
    while (this.bans.has(banId)) {
      banId = generateBanId();
    }
    const permanent = input.durationMs === null;
    const ban: BanRecord = {
      banId,
      deviceHash: input.deviceHash,
      ipHash: input.ipHash,
      kind: input.kind,
      reason: input.reason.trim().slice(0, 240) || 'Access restricted.',
      createdAt: now,
      expiresAt: permanent ? null : now + Math.max(60_000, input.durationMs as number),
      permanent,
      appealSubmitted: false,
    };
    this.bans.set(banId, ban);
    capMapSize(this.bans, MAX_BANS);

    const rec = this.getOrCreateSafetyRecord(input.deviceHash, now);
    rec.banCount += 1;
    return ban;
  }

  public findActiveBan(input: {
    deviceHash: string | null;
    ipHash: string | null;
  }): BanRecord | null {
    const now = Date.now();
    let best: BanRecord | null = null;
    for (const ban of this.bans.values()) {
      const active = ban.permanent || (ban.expiresAt !== null && ban.expiresAt > now);
      if (!active) {
        continue;
      }
      const matchDevice = Boolean(input.deviceHash && ban.deviceHash === input.deviceHash);
      const matchIp = Boolean(input.ipHash && ban.ipHash === input.ipHash && ban.kind === 'cooldown');
      if (!matchDevice && !matchIp) {
        continue;
      }
      if (!best) {
        best = ban;
      } else if (ban.permanent && !best.permanent) {
        best = ban;
      } else if (!best.permanent && ban.expiresAt !== null && best.expiresAt !== null && ban.expiresAt > best.expiresAt) {
        best = ban;
      }
    }
    return best;
  }

  // ---- Appeals (in-memory, size cap) ----

  public submitAppeal(input: {
    banId: string;
    deviceHash: string | null;
    message: string;
    contactEmail: string | null;
  }): { ok: boolean; error?: string; appeal?: AppealRecord } {
    const ban = this.bans.get(input.banId.toUpperCase());
    if (!ban) {
      return { ok: false, error: 'Ban ID not found.' };
    }
    if (!input.deviceHash || ban.deviceHash !== input.deviceHash) {
      return { ok: false, error: 'This Ban ID does not match your current browser session.' };
    }
    if (ban.appealSubmitted) {
      return { ok: false, error: 'An appeal has already been submitted for this Ban ID.' };
    }

    const now = Date.now();
    const appeal: AppealRecord = {
      id: generateRecordId('apl'),
      banId: ban.banId,
      deviceHash: ban.deviceHash,
      message: input.message.trim().slice(0, 1000),
      contactEmail: input.contactEmail,
      createdAt: now,
      expiresAt: now + APPEAL_TTL_MS,
    };
    ban.appealSubmitted = true;
    this.appeals.set(appeal.id, appeal);
    capMapSize(this.appeals, MAX_APPEALS);
    return { ok: true, appeal };
  }

  // ---- Feedback / Support / Feature Requests (in-memory, size cap) ----

  public createSubmission(input: {
    type: SubmissionType;
    subject: string;
    message: string;
    contactEmail?: string | null;
    rating?: number | null;
  }): SubmissionRecord {
    const now = Date.now();
    const rating =
      input.type === 'feedback' &&
      typeof input.rating === 'number' &&
      Number.isInteger(input.rating) &&
      input.rating >= 1 &&
      input.rating <= 5
        ? input.rating
        : null;
    const record: SubmissionRecord = {
      id: generateRecordId('sub'),
      type: input.type,
      subject: input.subject.trim().slice(0, 140),
      message: input.message.trim().slice(0, 2000),
      contactEmail: input.contactEmail ? input.contactEmail.trim().toLowerCase().slice(0, 200) : null,
      rating,
      createdAt: now,
      expiresAt: now + SUBMISSION_TTL_MS,
    };
    this.submissions.set(record.id, record);
    capMapSize(this.submissions, MAX_SUBMISSIONS);
    return record;
  }

  public getSubmissionCount(): number {
    return this.submissions.size;
  }

  public sweepExpiredRecords(now = Date.now()): void {
    sweepExpired(this.reports, now);
    sweepExpired(this.flaggedMessages, now);
    sweepExpired(this.blocks, now);
    sweepExpired(this.safetyRecords, now);
    sweepExpired(this.appeals, now);
    sweepExpired(this.submissions, now);
    sweepExpired(this.spamTrackers, now);
    for (const [banId, ban] of this.bans) {
      if (!ban.permanent && ban.expiresAt !== null && ban.expiresAt <= now) {
        this.bans.delete(banId);
      }
    }
  }
}
