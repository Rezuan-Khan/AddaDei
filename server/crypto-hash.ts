import crypto from 'node:crypto';

// Constant in-code salt for SHA-256 hashing in server memory (no secrets or env vars required).
const HASH_SALT = 'adda-dei-v1-public-salt-no-raw-ids';

export function sha256Hash(namespace: string, value: string): string {
  return crypto
    .createHash('sha256')
    .update(`${HASH_SALT}:${namespace}:${value}`)
    .digest('base64url');
}

export function hashDevicePair(hashA: string, hashB: string): string {
  const ordered = hashA < hashB ? `${hashA}|${hashB}` : `${hashB}|${hashA}`;
  return sha256Hash('pair', ordered);
}

export function hashTextKey(normalized: string): string {
  return sha256Hash('spam', normalized);
}

export function generateBanId(): string {
  const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `AD-${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
}

export function generateRecordId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString('base64url')}`;
}
