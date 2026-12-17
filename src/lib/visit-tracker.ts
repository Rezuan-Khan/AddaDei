import { getOrCreateDeviceId } from '@/src/lib/device';

const VISIT_RECORDED_KEY = 'adda_dei_visit_counted';

// Records one anonymous daily visit count per tab session (deviceId is HMAC-hashed on the server for new vs returning counts only).
export function recordAnonymousVisitOnce(): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/')) {
    return;
  }
  try {
    if (window.sessionStorage.getItem(VISIT_RECORDED_KEY) === '1') {
      return;
    }
    window.sessionStorage.setItem(VISIT_RECORDED_KEY, '1');
  } catch {
    return;
  }

  let referrerHost = '';
  try {
    if (document.referrer) {
      const parsed = new URL(document.referrer);
      if (parsed.host && parsed.host !== window.location.host) {
        referrerHost = parsed.hostname.toLowerCase().slice(0, 120);
      }
    }
  } catch {
    referrerHost = '';
  }

  const width = window.innerWidth || window.screen?.width || 1024;
  const deviceHint = width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
  const deviceId = getOrCreateDeviceId();

  fetch('/api/stats/visit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ referrerHost, deviceHint, deviceId }),
    keepalive: true,
  }).catch(() => {
    // Non-critical anonymous counter.
  });
}
