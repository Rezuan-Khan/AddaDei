const BLOCKED_USERS_KEY = 'adda_dei_blocked_users';
export const BLOCK_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface BlockedUserEntry {
  userId: string;
  expiresAt: number;
}

function readRawBlocks(now = Date.now()): BlockedUserEntry[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(BLOCKED_USERS_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const active: BlockedUserEntry[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as BlockedUserEntry).userId === 'string' &&
        typeof (item as BlockedUserEntry).expiresAt === 'number' &&
        (item as BlockedUserEntry).expiresAt > now
      ) {
        active.push({
          userId: (item as BlockedUserEntry).userId,
          expiresAt: (item as BlockedUserEntry).expiresAt,
        });
      }
    }
    if (active.length !== parsed.length) {
      if (active.length === 0) {
        window.localStorage.removeItem(BLOCKED_USERS_KEY);
      } else {
        window.localStorage.setItem(BLOCKED_USERS_KEY, JSON.stringify(active));
      }
    }
    return active;
  } catch {
    return [];
  }
}

export function blockUserId(userId: string, now = Date.now()): void {
  const clean = userId.trim();
  if (!clean || typeof window === 'undefined') {
    return;
  }
  try {
    const existing = readRawBlocks(now).filter((entry) => entry.userId !== clean);
    const next: BlockedUserEntry[] = [
      { userId: clean, expiresAt: now + BLOCK_TTL_MS },
      ...existing,
    ].slice(0, 500);
    window.localStorage.setItem(BLOCKED_USERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore restricted localStorage environments.
  }
}

export function isUserBlocked(userId: string, now = Date.now()): boolean {
  const clean = userId.trim();
  if (!clean) {
    return false;
  }
  return readRawBlocks(now).some((entry) => entry.userId === clean);
}

export function pruneExpiredBlocks(now = Date.now()): void {
  readRawBlocks(now);
}
