import crypto from 'node:crypto';

let cachedSecret: string | null = null;

function getHmacSecret(): string {
  if (cachedSecret) {
    return cachedSecret;
  }
  const envSecret = process.env.HMAC_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    cachedSecret = envSecret;
    return cachedSecret;
  }
  // Ephemeral fallback keeps hashing keyed even before HMAC_SECRET is configured in env.
  cachedSecret = crypto.randomBytes(32).toString('hex');
  return cachedSecret;
}

export function hmacHash(namespace: string, value: string): string {
  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(`${namespace}:${value}`)
    .digest('base64url');
}

export function hashDevicePair(hashA: string, hashB: string): string {
  const ordered = hashA < hashB ? `${hashA}|${hashB}` : `${hashB}|${hashA}`;
  return hmacHash('pair', ordered);
}

export function hashTextKey(normalized: string): string {
  return hmacHash('spam', normalized);
}

export function generateBanId(): string {
  const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `AD-${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
}

export function generateRecordId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString('base64url')}`;
}
