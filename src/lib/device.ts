import type { BanInfo } from '@/shared/chat-types';

const DEVICE_ID_KEY = 'adda_dei_device_id';
const CACHED_BAN_KEY = 'adda_dei_cached_ban';

function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim().length >= 8 && existing.trim().length <= 128) {
      return existing.trim();
    }
    const fresh = generateDeviceId();
    window.localStorage.setItem(DEVICE_ID_KEY, fresh);
    return fresh;
  } catch {
    return generateDeviceId();
  }
}

// Coarse browser attributes sent to the server and immediately HMAC-hashed for 7-day ban evasion checks.
export function getBrowserFingerprint(): string {
  if (typeof window === 'undefined') {
    return 'ssr';
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
    const lang = navigator.language || 'unknown';
    const platform = navigator.platform || 'unknown';
    const screenSize = `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}x${window.screen?.colorDepth ?? 0}`;
    const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 0;
    return [tz, lang, platform, screenSize, cores].join('|').slice(0, 280);
  } catch {
    return 'unknown';
  }
}

export function saveCachedBan(ban: BanInfo): void {
  try {
    window.sessionStorage.setItem(CACHED_BAN_KEY, JSON.stringify(ban));
  } catch {
    // Ignore storage errors.
  }
}

export function loadCachedBan(): BanInfo | null {
  try {
    const raw = window.sessionStorage.getItem(CACHED_BAN_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<BanInfo>;
    const isPermanent = parsed.permanent === true || parsed.expiresAt === null;
    if (
      !parsed ||
      typeof parsed.banId !== 'string' ||
      (!isPermanent && (typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()))
    ) {
      clearCachedBan();
      return null;
    }
    return {
      banId: parsed.banId,
      kind: parsed.kind === 'cooldown' ? 'cooldown' : 'ban',
      reason: typeof parsed.reason === 'string' ? parsed.reason : 'Access restricted',
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      expiresAt: isPermanent ? null : (parsed.expiresAt as number),
      permanent: isPermanent || undefined,
      appealSubmitted: parsed.appealSubmitted === true,
    };
  } catch {
    clearCachedBan();
    return null;
  }
}

export function clearCachedBan(): void {
  try {
    window.sessionStorage.removeItem(CACHED_BAN_KEY);
  } catch {
    // Ignore storage errors.
  }
}
