import {
  RECONNECT_GRACE_MS,
  type ChatMessage,
  type CountryInfo,
  type RegionPreference,
} from '@/shared/chat-types';

const ACTIVE_CHAT_KEY = 'adda_dei_active_chat';
const GATE_PREF_KEY = 'adda_dei_gate_pref';
const SESSION_TOKEN_KEY = 'adda_dei_session_token';

export interface StoredActiveChat {
  sessionToken: string;
  roomId: string;
  region: RegionPreference;
  partnerCountry: CountryInfo | null;
  partnerConnected: boolean;
  messages: ChatMessage[];
  seenUpToId: string | null;
  savedAt: number;
}

export interface StoredGatePref {
  region: RegionPreference;
  ageConfirmed: boolean;
  rulesAccepted: boolean;
}

export function saveSessionToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore restricted sessionStorage environments.
  }
}

export function loadSessionToken(): string | null {
  try {
    const val = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    return val && val.length >= 16 ? val : null;
  } catch {
    return null;
  }
}

export function saveActiveChat(data: Omit<StoredActiveChat, 'savedAt'>): void {
  try {
    const payload: StoredActiveChat = {
      ...data,
      messages: data.messages.slice(-200),
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(ACTIVE_CHAT_KEY, JSON.stringify(payload));
    saveSessionToken(data.sessionToken);
  } catch {
    // Ignore quota or storage restriction errors.
  }
}

export function loadActiveChat(): StoredActiveChat | null {
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_CHAT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredActiveChat>;
    if (
      !parsed ||
      typeof parsed.sessionToken !== 'string' ||
      typeof parsed.roomId !== 'string' ||
      typeof parsed.savedAt !== 'number' ||
      !Array.isArray(parsed.messages)
    ) {
      clearActiveChat();
      return null;
    }
    if (Date.now() - parsed.savedAt > RECONNECT_GRACE_MS) {
      clearActiveChat();
      return null;
    }
    return {
      sessionToken: parsed.sessionToken,
      roomId: parsed.roomId,
      region: parsed.region === 'bd' ? 'bd' : 'worldwide',
      partnerCountry: parsed.partnerCountry ?? null,
      partnerConnected: parsed.partnerConnected !== false,
      messages: parsed.messages,
      seenUpToId: typeof parsed.seenUpToId === 'string' ? parsed.seenUpToId : null,
      savedAt: parsed.savedAt,
    };
  } catch {
    clearActiveChat();
    return null;
  }
}

export function clearActiveChat(): void {
  try {
    window.sessionStorage.removeItem(ACTIVE_CHAT_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function saveGatePref(pref: StoredGatePref): void {
  try {
    window.sessionStorage.setItem(GATE_PREF_KEY, JSON.stringify(pref));
  } catch {
    // Ignore storage errors.
  }
}

export function loadGatePref(): StoredGatePref {
  try {
    const raw = window.sessionStorage.getItem(GATE_PREF_KEY);
    if (!raw) {
      return { region: 'worldwide', ageConfirmed: false, rulesAccepted: false };
    }
    const parsed = JSON.parse(raw) as Partial<StoredGatePref>;
    return {
      region: parsed?.region === 'bd' ? 'bd' : 'worldwide',
      ageConfirmed: parsed?.ageConfirmed === true,
      rulesAccepted: parsed?.rulesAccepted === true,
    };
  } catch {
    return { region: 'worldwide', ageConfirmed: false, rulesAccepted: false };
  }
}

export function sendUnloadBeacon(sessionToken: string | null): void {
  if (!sessionToken || typeof navigator === 'undefined' || !navigator.sendBeacon) {
    return;
  }
  try {
    const blob = new Blob([JSON.stringify({ sessionToken })], { type: 'text/plain;charset=UTF-8' });
    navigator.sendBeacon('/api/session/unload', blob);
  } catch {
    // Ignore beacon failures during unload.
  }
}
