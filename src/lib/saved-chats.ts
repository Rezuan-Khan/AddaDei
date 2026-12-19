import {
  truncateReplySnippet,
  type ChatMessage,
  type CountryInfo,
  type ReplyReference,
} from '@/shared/chat-types';

export const SAVED_CHATS_STORAGE_KEY = 'adda_dei_saved_chats';
export const SAVED_QUOTA_STORAGE_KEY = 'adda_dei_save_quota';
export const SAVED_CHAT_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_SAVED_CHATS_PER_DAY = 5;

export interface SavedChatMessage {
  id: string;
  sender: 'me' | 'stranger';
  text: string;
  sentAt: number;
  replyTo?: ReplyReference;
}

export interface SavedChatRecord {
  id: string;
  savedAt: number;
  expiresAt: number;
  partnerCountry: CountryInfo | null;
  messages: SavedChatMessage[];
}

interface SaveQuotaRecord {
  dateKey: string;
  count: number;
}

export interface StorageResult<T> {
  ok: boolean;
  data: T;
  error?: string;
}

const STORAGE_BLOCKED_MESSAGE =
  'Your browser is blocking local storage, so chats cannot be saved on this device right now.';

function getLocalDateKey(timestamp = Date.now()): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createSavedChatId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `saved_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizeMessages(raw: unknown): SavedChatMessage[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: SavedChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const record = item as Partial<SavedChatMessage>;
    if (
      typeof record.id === 'string' &&
      (record.sender === 'me' || record.sender === 'stranger') &&
      typeof record.text === 'string' &&
      typeof record.sentAt === 'number'
    ) {
      const rawReply = record.replyTo;
      const replyTo: ReplyReference | undefined =
        rawReply &&
        typeof rawReply === 'object' &&
        typeof rawReply.id === 'string' &&
        rawReply.id.length > 0 &&
        rawReply.id.length <= 64 &&
        (rawReply.from === 'me' || rawReply.from === 'stranger') &&
        typeof rawReply.snippet === 'string' &&
        truncateReplySnippet(rawReply.snippet).length > 0
          ? {
              id: rawReply.id,
              from: rawReply.from,
              snippet: truncateReplySnippet(rawReply.snippet),
            }
          : undefined;
      result.push({
        id: record.id,
        sender: record.sender,
        text: record.text,
        sentAt: record.sentAt,
        ...(replyTo ? { replyTo } : {}),
      });
    }
  }
  return result;
}

function parseSavedChats(raw: string | null): SavedChatRecord[] {
  if (!raw) {
    return [];
  }
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    return [];
  }
  const records: SavedChatRecord[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const entry = item as Partial<SavedChatRecord>;
    if (
      typeof entry.id !== 'string' ||
      typeof entry.savedAt !== 'number' ||
      typeof entry.expiresAt !== 'number'
    ) {
      continue;
    }
    const country =
      entry.partnerCountry &&
      typeof entry.partnerCountry === 'object' &&
      typeof entry.partnerCountry.code === 'string' &&
      typeof entry.partnerCountry.name === 'string' &&
      typeof entry.partnerCountry.flag === 'string'
        ? {
            code: entry.partnerCountry.code,
            name: entry.partnerCountry.name,
            flag: entry.partnerCountry.flag,
          }
        : null;
    records.push({
      id: entry.id,
      savedAt: entry.savedAt,
      expiresAt: entry.expiresAt,
      partnerCountry: country,
      messages: sanitizeMessages(entry.messages),
    });
  }
  return records;
}

function readQuota(now = Date.now()): SaveQuotaRecord {
  const today = getLocalDateKey(now);
  try {
    const raw = window.localStorage.getItem(SAVED_QUOTA_STORAGE_KEY);
    if (!raw) {
      return { dateKey: today, count: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<SaveQuotaRecord>;
    if (parsed.dateKey === today && typeof parsed.count === 'number' && parsed.count >= 0) {
      return { dateKey: today, count: Math.floor(parsed.count) };
    }
    return { dateKey: today, count: 0 };
  } catch {
    return { dateKey: today, count: 0 };
  }
}

export function pruneExpiredSavedChats(now = Date.now()): StorageResult<SavedChatRecord[]> {
  if (typeof window === 'undefined') {
    return { ok: true, data: [] };
  }
  try {
    const existing = parseSavedChats(window.localStorage.getItem(SAVED_CHATS_STORAGE_KEY));
    const active = existing
      .filter((chat) => chat.expiresAt > now)
      .sort((a, b) => b.savedAt - a.savedAt);
    if (active.length !== existing.length) {
      if (active.length === 0) {
        window.localStorage.removeItem(SAVED_CHATS_STORAGE_KEY);
      } else {
        window.localStorage.setItem(SAVED_CHATS_STORAGE_KEY, JSON.stringify(active));
      }
    }
    // Also roll over stale daily quota record from previous days.
    const rawQuota = window.localStorage.getItem(SAVED_QUOTA_STORAGE_KEY);
    if (rawQuota) {
      try {
        const parsedQuota = JSON.parse(rawQuota) as Partial<SaveQuotaRecord>;
        if (parsedQuota.dateKey !== getLocalDateKey(now)) {
          window.localStorage.removeItem(SAVED_QUOTA_STORAGE_KEY);
        }
      } catch {
        window.localStorage.removeItem(SAVED_QUOTA_STORAGE_KEY);
      }
    }
    return { ok: true, data: active };
  } catch {
    return { ok: false, data: [], error: STORAGE_BLOCKED_MESSAGE };
  }
}

export function loadSavedChats(): StorageResult<SavedChatRecord[]> {
  return pruneExpiredSavedChats();
}

export function getRemainingSavesToday(now = Date.now()): number {
  const quota = readQuota(now);
  return Math.max(0, MAX_SAVED_CHATS_PER_DAY - quota.count);
}

export function saveChatLocally(
  messages: ChatMessage[],
  partnerCountry: CountryInfo | null,
  now = Date.now(),
): StorageResult<SavedChatRecord | null> {
  if (typeof window === 'undefined') {
    return { ok: false, data: null, error: STORAGE_BLOCKED_MESSAGE };
  }
  const confirmed = messages
    .filter((m) => !m.pending && m.text.trim().length > 0)
    .map((m) => ({
      id: m.id,
      sender: m.sender,
      text: m.text,
      sentAt: m.sentAt,
      ...(m.replyTo
        ? {
            replyTo: {
              id: m.replyTo.id,
              from: m.replyTo.from,
              snippet: truncateReplySnippet(m.replyTo.snippet),
            },
          }
        : {}),
    }));

  if (confirmed.length === 0) {
    return {
      ok: false,
      data: null,
      error: 'Send or receive at least one message before saving this chat.',
    };
  }

  try {
    const existing = parseSavedChats(window.localStorage.getItem(SAVED_CHATS_STORAGE_KEY)).filter(
      (chat) => chat.expiresAt > now,
    );
    const quota = readQuota(now);
    if (quota.count >= MAX_SAVED_CHATS_PER_DAY) {
      return {
        ok: false,
        data: null,
        error: `You have reached the limit of ${MAX_SAVED_CHATS_PER_DAY} saved chats for today. Try again tomorrow.`,
      };
    }

    const record: SavedChatRecord = {
      id: createSavedChatId(),
      savedAt: now,
      expiresAt: now + SAVED_CHAT_TTL_MS,
      partnerCountry,
      messages: confirmed,
    };

    const nextList = [record, ...existing].sort((a, b) => b.savedAt - a.savedAt);
    window.localStorage.setItem(SAVED_CHATS_STORAGE_KEY, JSON.stringify(nextList));
    window.localStorage.setItem(
      SAVED_QUOTA_STORAGE_KEY,
      JSON.stringify({ dateKey: quota.dateKey, count: quota.count + 1 }),
    );
    return { ok: true, data: record };
  } catch {
    return { ok: false, data: null, error: STORAGE_BLOCKED_MESSAGE };
  }
}

export function deleteSavedChat(id: string): StorageResult<SavedChatRecord[]> {
  if (typeof window === 'undefined') {
    return { ok: true, data: [] };
  }
  try {
    const now = Date.now();
    const existing = parseSavedChats(window.localStorage.getItem(SAVED_CHATS_STORAGE_KEY));
    const next = existing
      .filter((chat) => chat.expiresAt > now && chat.id !== id)
      .sort((a, b) => b.savedAt - a.savedAt);
    if (next.length === 0) {
      window.localStorage.removeItem(SAVED_CHATS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SAVED_CHATS_STORAGE_KEY, JSON.stringify(next));
    }
    return { ok: true, data: next };
  } catch {
    return { ok: false, data: [], error: STORAGE_BLOCKED_MESSAGE };
  }
}

export function deleteAllSavedChats(): StorageResult<SavedChatRecord[]> {
  if (typeof window === 'undefined') {
    return { ok: true, data: [] };
  }
  try {
    window.localStorage.removeItem(SAVED_CHATS_STORAGE_KEY);
    return { ok: true, data: [] };
  } catch {
    return { ok: false, data: [], error: STORAGE_BLOCKED_MESSAGE };
  }
}
