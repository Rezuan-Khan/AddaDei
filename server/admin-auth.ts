import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Response } from 'express';
import bcrypt from 'bcryptjs';
import type { AdminCredentialsRecord, SafetyStore } from './safety-store.ts';

export const ADMIN_COOKIE_NAME = 'adda_admin_session';
export const ADMIN_SESSION_TTL_SEC = 8 * 60 * 60; // 8 hours
const BCRYPT_ROUNDS = 12;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
const FAILURE_DELAY_MS = 500;

export const ADMIN_USERNAME_RE = /^[A-Za-z0-9_.-]{3,32}$/;

// Dummy bcrypt hash computed at startup to equalize timing when username does not exist.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(24).toString('base64url'), BCRYPT_ROUNDS);

export interface AdminSessionPayload {
  sub: string;
  ver: number;
  iat: number;
  exp: number;
}

interface LoginAttemptBucket {
  failures: number[];
  lockedUntil: number;
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = Object.create(null);
  if (!header) {
    return result;
  }
  const parts = header.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function isLocalhostRequest(req: IncomingMessage): boolean {
  const forwardedHost = Array.isArray(req.headers['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : req.headers['x-forwarded-host'];
  const host = (forwardedHost || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const hostname = host.replace(/:\d+$/, '');
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export function shouldUseSecureCookie(req: IncomingMessage): boolean {
  const proto = Array.isArray(req.headers['x-forwarded-proto'])
    ? req.headers['x-forwarded-proto'][0]
    : req.headers['x-forwarded-proto'];
  if (proto && proto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  const encrypted = Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
  if (encrypted) {
    return true;
  }
  return !isLocalhostRequest(req) && process.env.NODE_ENV === 'production';
}

export function signAdminToken(creds: AdminCredentialsRecord): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminSessionPayload = {
    sub: creds.username,
    ver: creds.sessionVersion,
    iat: now,
    exp: now + ADMIN_SESSION_TTL_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', creds.sessionSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(
  token: string | undefined,
  creds: AdminCredentialsRecord | null,
): AdminSessionPayload | null {
  if (!token || !creds || !creds.sessionSecret) {
    return null;
  }
  const dot = token.indexOf('.');
  if (dot <= 0 || dot === token.length - 1 || token.indexOf('.', dot + 1) !== -1) {
    return null;
  }
  const encoded = token.slice(0, dot);
  const providedSig = token.slice(dot + 1);
  const expectedSig = crypto
    .createHmac('sha256', creds.sessionSecret)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<AdminSessionPayload>;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.ver !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= now || parsed.ver !== creds.sessionVersion || parsed.sub !== creds.username) {
      return null;
    }
    return parsed as AdminSessionPayload;
  } catch {
    return null;
  }
}

export function readAdminSession(
  req: IncomingMessage,
  store: SafetyStore,
): AdminSessionPayload | null {
  const cookies = parseCookieHeader(req.headers.cookie);
  return verifyAdminToken(cookies[ADMIN_COOKIE_NAME], store.getAdminCredentials());
}

export function setAdminSessionCookie(
  req: IncomingMessage,
  res: Response,
  token: string,
): void {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${ADMIN_SESSION_TTL_SEC}`,
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (shouldUseSecureCookie(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAdminSessionCookie(req: IncomingMessage, res: Response): void {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (shouldUseSecureCookie(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function validateNewPassword(password: unknown): string | null {
  if (typeof password !== 'string') {
    return 'Password must be text.';
  }
  if (password.length < 10) {
    return 'Password must be at least 10 characters long.';
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'Password must be 72 bytes or fewer.';
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function createCredentialsRecord(
  username: string,
  password: string,
): Promise<AdminCredentialsRecord> {
  const now = Date.now();
  const passwordHash = await hashPassword(password);
  const sessionSecret = crypto.randomBytes(32).toString('hex');
  return {
    username,
    passwordHash,
    sessionSecret,
    sessionVersion: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export async function verifyPasswordConstant(
  password: string,
  hash: string | null,
): Promise<boolean> {
  const target = hash ?? DUMMY_HASH;
  try {
    return await bcrypt.compare(password, target);
  } catch {
    return false;
  }
}

export function usernamesMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided.trim().toLowerCase(), 'utf8');
  const b = Buffer.from(expected.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export async function enforceFailureDelay(startedAt: number): Promise<void> {
  const elapsed = Date.now() - startedAt;
  const remaining = Math.max(0, FAILURE_DELAY_MS - elapsed);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

export class LoginThrottle {
  private readonly buckets = new Map<string, LoginAttemptBucket>();
  private readonly timer: ReturnType<typeof setInterval>;

  constructor() {
    this.timer = setInterval(() => this.sweep(), LOGIN_WINDOW_MS);
    this.timer.unref();
  }

  public dispose(): void {
    clearInterval(this.timer);
  }

  public isLocked(ipKey: string): boolean {
    const now = Date.now();
    const bucket = this.buckets.get(ipKey);
    if (!bucket) return false;
    if (bucket.lockedUntil > now) return true;
    bucket.lockedUntil = 0;
    return false;
  }

  public recordFailure(ipKey: string): { locked: boolean; attempts: number } {
    const now = Date.now();
    const cutoff = now - LOGIN_WINDOW_MS;
    const bucket = this.buckets.get(ipKey) ?? { failures: [], lockedUntil: 0 };
    bucket.failures = bucket.failures.filter((t) => t > cutoff);
    bucket.failures.push(now);
    if (bucket.failures.length >= MAX_LOGIN_FAILURES) {
      bucket.lockedUntil = now + LOGIN_LOCK_MS;
    }
    this.buckets.set(ipKey, bucket);
    return { locked: bucket.lockedUntil > now, attempts: bucket.failures.length };
  }

  public reset(ipKey: string): void {
    this.buckets.delete(ipKey);
  }

  private sweep(): void {
    const now = Date.now();
    const cutoff = now - LOGIN_WINDOW_MS;
    for (const [k, b] of this.buckets) {
      b.failures = b.failures.filter((t) => t > cutoff);
      if (b.failures.length === 0 && b.lockedUntil <= now) {
        this.buckets.delete(k);
      }
    }
  }
}
