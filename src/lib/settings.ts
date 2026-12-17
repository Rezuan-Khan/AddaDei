export interface ChatSettings {
  soundEnabled: boolean;
  alertsEnabled: boolean;
}

const SETTINGS_KEY = 'adda_dei_settings';

const DEFAULT_SETTINGS: ChatSettings = {
  soundEnabled: true,
  alertsEnabled: false,
};

export function loadSettings(): ChatSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<ChatSettings>;
    return {
      soundEnabled: parsed.soundEnabled !== false,
      alertsEnabled: parsed.alertsEnabled === true && getNotificationPermission() === 'granted',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(next: ChatSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore restricted localStorage environments.
  }
}

export type NotificationSupport = 'unsupported' | 'default' | 'granted' | 'denied';

export function getNotificationPermission(): NotificationSupport {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  const perm = window.Notification.permission;
  if (perm === 'granted' || perm === 'denied') {
    return perm;
  }
  return 'default';
}

export async function requestNotificationPermission(): Promise<NotificationSupport> {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    if (result === 'granted' || result === 'denied') {
      return result;
    }
    return 'default';
  } catch {
    return getNotificationPermission();
  }
}

// Generic browser alert — strictly NEVER displays message text or sender details.
export function showPrivateBrowserAlert(kind: 'message' | 'matched'): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  if (document.visibilityState === 'visible') {
    return;
  }
  if (getNotificationPermission() !== 'granted') {
    return;
  }
  try {
    const body =
      kind === 'matched' ? 'Someone is ready to chat with you.' : 'You have a new message.';
    const notification = new window.Notification('Adda Dei', {
      body,
      icon: '/icon-192.png',
      tag: 'adda-dei-private-alert',
      silent: false,
    });
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus restriction in embedded contexts.
      }
      notification.close();
    };
  } catch {
    // Ignore notification delivery errors.
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // Browser requires a user gesture before resuming audio.
    });
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain: number,
): void {
  try {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore playback errors.
  }
}

function playTone(freq: number, startOffset: number, duration: number, peakGain: number): void {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }
  if (ctx.state === 'running') {
    scheduleTone(ctx, freq, startOffset, duration, peakGain);
    return;
  }
  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          scheduleTone(ctx, freq, startOffset, duration, peakGain);
        }
      })
      .catch(() => {
        // Ignore when browser blocks audio before user interaction.
      });
  }
}

// Gentle ceramic-cup inspired chime for incoming replies.
export function playMessageChime(): void {
  playTone(660, 0, 0.14, 0.06);
  playTone(990, 0.045, 0.16, 0.035);
}

// Two-note warm clink when paired with a stranger.
export function playMatchChime(): void {
  playTone(784, 0, 0.13, 0.065);
  playTone(1174.66, 0.07, 0.22, 0.05);
}
