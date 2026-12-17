const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const VERIFY_TIMEOUT_MS = 5000;

export function getTurnstileSiteKey(): string | null {
  const siteKey = process.env.VITE_TURNSTILE_SITE_KEY?.trim();
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!siteKey || !secretKey) {
    return null;
  }
  return siteKey;
}

export function isTurnstileEnabled(): boolean {
  return getTurnstileSiteKey() !== null;
}

export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secretKey || !process.env.VITE_TURNSTILE_SITE_KEY?.trim()) {
    return { ok: true };
  }

  if (typeof token !== 'string' || token.trim().length < 10 || token.length > 2048) {
    return { ok: false, error: 'Please complete the quick human check before chatting.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);

  try {
    const body = new URLSearchParams();
    body.set('secret', secretKey);
    body.set('response', token.trim());
    if (remoteIp) {
      body.set('remoteip', remoteIp);
    }

    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, error: 'Human verification could not be checked right now. Try again.' };
    }

    const data = (await response.json()) as { success?: boolean };
    if (data?.success === true) {
      return { ok: true };
    }
    return { ok: false, error: 'Human verification expired or failed. Please try again.' };
  } catch {
    return { ok: false, error: 'Human verification timed out. Please try again.' };
  } finally {
    clearTimeout(timer);
  }
}
