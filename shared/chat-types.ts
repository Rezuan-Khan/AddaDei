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
export const MAX_REPLY_SNIPPET_LENGTH = 80;
export const MAX_REPORT_NOTE_LENGTH = 400;
export const MAX_APPEAL_LENGTH = 1000;
export const MAX_ROOM_MESSAGES = 1000;
export const REPORT_CONTEXT_MESSAGES = 50;
export const MIN_MESSAGE_INTERVAL_MS = 700;
export const MAX_MESSAGES_PER_MINUTE = 30;
export const MATCH_POLL_INTERVAL_MS = 2000;
export const TYPING_THROTTLE_MS = 2000;
export const SEEN_BATCH_MS = 450;

export interface ReplyReference {
  id: string;
  from: 'me' | 'stranger';
  snippet: string;
}

export function truncateReplySnippet(raw: string, max = MAX_REPLY_SNIPPET_LENGTH): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (!collapsed) {
    return '';
  }
  const chars = Array.from(collapsed);
  if (chars.length <= max) {
    return collapsed;
  }
  return chars.slice(0, max).join('');
}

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
  replyTo?: ReplyReference;
}

export type ChatEndReason = 'partner-left' | 'partner-timeout';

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

export type SubmissionType = 'feedback' | 'support' | 'feature_request';

export interface DraftMetrics {
  typingEvents: number;
  pastedChars: number;
  draftDurationMs: number;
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
