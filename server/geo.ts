import type { IncomingHttpHeaders } from 'node:http';
import geoip from 'geoip-lite';
import { isValidCountryCode } from '../shared/chat-types.ts';

function firstHeaderValue(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(value) && value.length > 0) {
    const trimmed = value[0].trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  let ip = raw.trim();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  if (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === '0.0.0.0' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    ip.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
    ip.toLowerCase().startsWith('fc') ||
    ip.toLowerCase().startsWith('fd') ||
    ip.toLowerCase().startsWith('fe80:')
  ) {
    return null;
  }
  return ip;
}

export function extractClientIp(
  headers: IncomingHttpHeaders,
  remoteAddress?: string,
): string | null {
  const cfConnecting = firstHeaderValue(headers['cf-connecting-ip']);
  if (cfConnecting) {
    const normalizedCf = normalizeIp(cfConnecting);
    if (normalizedCf) {
      return normalizedCf;
    }
  }
  const forwarded = firstHeaderValue(headers['x-forwarded-for']);
  const candidateIp = forwarded ? forwarded.split(',')[0] : remoteAddress;
  return normalizeIp(candidateIp);
}

export function resolveCountryFromRequest(
  headers: IncomingHttpHeaders,
  remoteAddress?: string,
): string | null {
  const cfCountry = firstHeaderValue(headers['cf-ipcountry']);
  if (isValidCountryCode(cfCountry)) {
    return cfCountry.trim().toUpperCase();
  }

  const ip = extractClientIp(headers, remoteAddress);
  if (!ip) {
    return null;
  }

  try {
    const lookup = geoip.lookup(ip);
    if (lookup && isValidCountryCode(lookup.country)) {
      return lookup.country.toUpperCase();
    }
  } catch {
    // Ignore lookup failures and return null without logging IP addresses.
  }

  return null;
}
