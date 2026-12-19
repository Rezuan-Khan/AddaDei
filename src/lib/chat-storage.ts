import type { RegionPreference } from '@/shared/chat-types';

const GATE_PREF_KEY = 'adda_dei_gate_pref';

export interface StoredGatePref {
  region: RegionPreference;
  ageConfirmed: boolean;
  rulesAccepted: boolean;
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
