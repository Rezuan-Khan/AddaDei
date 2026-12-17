export type RegionPreference = 'worldwide' | 'bd';

export const ALLOWED_REACTIONS = ['👍', '❤️', '😂', '😮', '🙏', '☕'] as const;
export type ReactionEmoji = (typeof ALLOWED_REACTIONS)[number];

export const REPORT_REASONS = [
  'spam_or_scam',
  'bot_or_ai',
  'abuse_or_harassment',
  'underage_or_unsafe',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam_or_scam: 'Spam or scam',
  bot_or_ai: 'Bot or AI',
  abuse_or_harassment: 'Abuse or harassment',
  underage_or_unsafe: 'Underage or unsafe',
};

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_REPORT_NOTE_LENGTH = 400;
export const MAX_APPEAL_LENGTH = 1000;
export const MAX_ROOM_MESSAGES = 1000;
export const REPORT_CONTEXT_MESSAGES = 50;
export const RECONNECT_GRACE_MS = 120_000;
export const PAGEHIDE_GRACE_MS = 10_000;
export const RECENT_ROOM_REPORT_WINDOW_MS = 60_000;

export const RETENTION_MS = {
  reports: 90 * 24 * 60 * 60 * 1000,
  flaggedMessages: 7 * 24 * 60 * 60 * 1000,
  blocks: 30 * 24 * 60 * 60 * 1000,
  fingerprints: 7 * 24 * 60 * 60 * 1000,
  sessions: 60 * 60 * 1000,
  hourlyTotals: 30 * 24 * 60 * 60 * 1000,
  totals: 400 * 24 * 60 * 60 * 1000,
  safetyRecords: 30 * 24 * 60 * 60 * 1000,
  spamTrackers: 24 * 60 * 60 * 1000,
} as const;

export const SESSION_IDLE_TTL_MS = RETENTION_MS.sessions;

export interface CountryInfo {
  code: string;
  name: string;
  flag: string;
}

export interface ChatReactions {
  mine: ReactionEmoji | null;
  stranger: ReactionEmoji | null;
}

export interface ChatMessage {
  id: string;
  clientMessageId?: string;
  sender: 'me' | 'stranger';
  text: string;
  sentAt: number;
  reactions: ChatReactions;
  pending?: boolean;
  masked?: boolean;
  mildFlagged?: boolean;
}

export type ChatEndReason = 'partner-left' | 'partner-timeout' | 'moderator-ended';

export interface BanInfo {
  banId: string;
  kind: 'cooldown' | 'ban';
  reason: string;
  createdAt: number;
  expiresAt: number | null;
  permanent?: boolean;
  appealSubmitted: boolean;
}

export type WordLanguage = 'en' | 'banglish' | 'bn';
export type WordSeverity = 'block' | 'mild';

export interface WordEntry {
  id: string;
  word: string;
  language: WordLanguage;
  severity: WordSeverity;
  updatedAt: number;
}

export type FlaggedReason = 'underage' | 'self_harm' | 'spam' | 'severe_word';
export type SubmissionType = 'feedback' | 'support' | 'feature_request';
export type SubmissionStatus = 'open' | 'done';

export interface AdminNote {
  id: string;
  author: string;
  text: string;
  createdAt: number;
}

export type BrowserCategory =
  | 'chrome'
  | 'safari'
  | 'firefox'
  | 'edge'
  | 'opera'
  | 'samsung'
  | 'other';

export interface TrafficSources {
  direct: number;
  google: number;
  facebook: number;
  other: number;
}

export interface ChatLengthBuckets {
  under1m: number;
  oneTo5m: number;
  fiveTo15m: number;
  over15m: number;
}

export interface DailyStats {
  date: string;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
  startChatClicks: number;
  matchedUsers: number;
  queueJoins: number;
  queueMatched: number;
  totalWaitMs: number;
  waitSamples: number;
  matches: number;
  endedChats: number;
  totalChatDurationSec: number;
  totalMessages: number;
  shortChats30s: number;
  lengthBuckets: ChatLengthBuckets;
  peakConcurrentChats: number;
  peakConcurrentAt: number | null;
  hourChats: number[];
  devices: { mobile: number; tablet: number; desktop: number };
  browsers: Record<BrowserCategory, number>;
  sources: TrafficSources;
  countries: Record<string, number>;
  regionModes: { worldwide: number; bd: number };
  reports: number;
  reportsByReason: Record<ReportReason, number>;
  bans: number;
  blocks: number;
  autoFiltered: number;
  selfHarmPopups: number;
  ageReminders: number;
  turnstileFails: number;
  feedbackRatings: [number, number, number, number, number];
  expiresAt: number;
}

export interface HourlyStats {
  hour: string;
  chatsStarted: number;
  chatsEnded: number;
  visitors: number;
  peakConcurrentChats: number;
  reports: number;
  bans: number;
  turnstileFails: number;
  expiresAt: number;
}

export type VolumeRange = '1h' | '24h' | '3d' | '7d' | '30d';
export type AnalyticsRange = 'today' | 'yesterday' | '7d' | '30d' | '90d' | '400d';

export interface DraftMetrics {
  typingEvents: number;
  pastedChars: number;
  draftDurationMs: number;
}

export interface SessionSnapshot {
  sessionToken: string;
  roomId: string;
  region: RegionPreference;
  partnerCountry: CountryInfo | null;
  partnerConnected: boolean;
  partnerGraceMs?: number;
  messages: ChatMessage[];
  seenUpToId: string | null;
}

export interface QueueJoinPayload {
  sessionToken?: string;
  deviceId?: string;
  fingerprint?: string;
  turnstileToken?: string;
  region: RegionPreference;
  ageConfirmed: boolean;
  rulesAccepted: boolean;
}

export interface QueueUpdateRegionPayload {
  region: RegionPreference;
}

export interface SessionResumePayload {
  sessionToken: string;
  deviceId?: string;
  fingerprint?: string;
}

export interface ChatSendPayload {
  clientMessageId: string;
  text: string;
  metrics?: DraftMetrics;
}

export interface ChatReactPayload {
  messageId: string;
  emoji: ReactionEmoji | null;
}

export interface ChatSeenPayload {
  upToMessageId: string;
}

export interface ChatReportPayload {
  reason: ReportReason;
  note?: string;
}

export interface ChatSendAck {
  ok: boolean;
  message?: ChatMessage;
  masked?: boolean;
  mildFlagged?: boolean;
  blocked?: boolean;
  selfHarmSupport?: boolean;
  ageReminder?: boolean;
  ban?: BanInfo;
  error?: string;
}

export interface ChatReportAck {
  ok: boolean;
  requireTurnstile?: boolean;
  error?: string;
}

export interface ChatBlockAck {
  ok: boolean;
  error?: string;
}

export interface QueueJoinAck {
  ok: boolean;
  sessionToken?: string;
  countryCode?: string | null;
  ban?: BanInfo;
  requireTurnstile?: boolean;
  error?: string;
}

export interface SessionResumeAck {
  ok: boolean;
  status: 'active' | 'expired' | 'banned';
  snapshot?: SessionSnapshot;
  ban?: BanInfo;
}

export interface ServerToClientEvents {
  'session:hello': (payload: { countryCode: string | null }) => void;
  'queue:waiting': (payload: { region: RegionPreference; queuedAt: number }) => void;
  'chat:matched': (payload: {
    sessionToken: string;
    roomId: string;
    region: RegionPreference;
    partnerCountry: CountryInfo | null;
    matchedAt: number;
  }) => void;
  'chat:message': (message: ChatMessage) => void;
  'chat:reaction': (payload: { messageId: string; reactions: ChatReactions }) => void;
  'chat:seen': (payload: { upToMessageId: string }) => void;
  'partner:status': (payload: { connected: boolean; graceMs?: number }) => void;
  'chat:ended': (payload: { reason: ChatEndReason; canReportRecent?: boolean }) => void;
  'chat:error': (payload: { message: string; requireTurnstile?: boolean }) => void;
  'safety:warning': (payload: { message: string }) => void;
  'safety:age-reminder': () => void;
  'safety:self-harm': () => void;
  'safety:banned': (ban: BanInfo) => void;
}

export interface ClientToServerEvents {
  'queue:join': (payload: QueueJoinPayload, ack?: (res: QueueJoinAck) => void) => void;
  'queue:cancel': () => void;
  'queue:update-region': (payload: QueueUpdateRegionPayload) => void;
  'session:resume': (payload: SessionResumePayload, ack?: (res: SessionResumeAck) => void) => void;
  'session:pagehide': () => void;
  'chat:send': (payload: ChatSendPayload, ack?: (res: ChatSendAck) => void) => void;
  'chat:react': (payload: ChatReactPayload) => void;
  'chat:seen': (payload: ChatSeenPayload) => void;
  'chat:report': (payload: ChatReportPayload, ack?: (res: ChatReportAck) => void) => void;
  'chat:block': (ack?: (res: ChatBlockAck) => void) => void;
  'chat:next': (payload?: { region?: RegionPreference; turnstileToken?: string }) => void;
  'chat:leave': () => void;
}

const EXCLUDED_COUNTRY_CODES = new Set(['XX', 'T1', 'A1', 'A2', 'O1', 'ZZ']);

let regionDisplayNames: Intl.DisplayNames | null = null;
try {
  regionDisplayNames = new Intl.DisplayNames(['en'], { type: 'region' });
} catch {
  regionDisplayNames = null;
}

export function isValidCountryCode(code: unknown): code is string {
  if (typeof code !== 'string') {
    return false;
  }
  const upper = code.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(upper) && !EXCLUDED_COUNTRY_CODES.has(upper);
}

export function countryCodeToFlag(code: string): string {
  const upper = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) {
    return '';
  }
  return String.fromCodePoint(
    0x1f1e6 + (upper.charCodeAt(0) - 65),
    0x1f1e6 + (upper.charCodeAt(1) - 65),
  );
}

export function getCountryName(code: string): string {
  const upper = code.toUpperCase();
  try {
    const resolved = regionDisplayNames?.of(upper);
    if (resolved && resolved !== upper) {
      return resolved;
    }
  } catch {
    // Fallback to uppercase ISO code if Intl rejects it.
  }
  return upper;
}

export function buildCountryInfo(code: string | null): CountryInfo | null {
  if (!isValidCountryCode(code)) {
    return null;
  }
  const upper = code.trim().toUpperCase();
  return {
    code: upper,
    name: getCountryName(upper),
    flag: countryCodeToFlag(upper),
  };
}

export function isAllowedReaction(value: unknown): value is ReactionEmoji {
  return typeof value === 'string' && (ALLOWED_REACTIONS as readonly string[]).includes(value);
}

export function isRegionPreference(value: unknown): value is RegionPreference {
  return value === 'worldwide' || value === 'bd';
}

export function isReportReason(value: unknown): value is ReportReason {
  return typeof value === 'string' && (REPORT_REASONS as readonly string[]).includes(value);
}
