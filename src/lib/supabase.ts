import { createClient } from '@supabase/supabase-js';
import { isValidCountryCode } from '@/shared/chat-types';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/src/config';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export async function ensureAnonymousSession(): Promise<{ userId: string } | { error: string }> {
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (!sessionError && sessionData.session?.user?.id) {
      const expiresAtMs = (sessionData.session.expires_at ?? 0) * 1000;
      const isExpired = expiresAtMs > 0 && expiresAtMs <= Date.now() + 5_000;
      if (!isExpired) {
        return { userId: sessionData.session.user.id };
      }
      const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
      if (!refreshError && refreshed.session?.user?.id) {
        return { userId: refreshed.session.user.id };
      }
    }

    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data.user?.id) {
      return {
        error:
          error?.message ||
          'Could not start an anonymous session. Make sure anonymous sign-in is enabled.',
      };
    }
    return { userId: data.user.id };
  } catch {
    return { error: 'Could not reach the matching service. Check your connection and try again.' };
  }
}

let countryFetchPromise: Promise<string> | null = null;

/** Calls the Vercel Function /api/country once per page load and caches the 2-letter code. */
export function fetchCountryCodeOnce(): Promise<string> {
  if (countryFetchPromise) {
    return countryFetchPromise;
  }
  countryFetchPromise = fetch('/api/country', { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) {
        return '';
      }
      const data = (await res.json()) as { country?: unknown };
      if (isValidCountryCode(data?.country)) {
        return data.country.trim().toUpperCase();
      }
      return '';
    })
    .catch(() => '');
  return countryFetchPromise;
}
