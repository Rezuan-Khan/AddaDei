import 'dotenv/config';
import http, { type IncomingMessage } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import {
  MAX_APPEAL_LENGTH,
  type BrowserCategory,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SubmissionType,
  type TrafficSources,
} from './shared/chat-types.ts';
import { LoginThrottle, readAdminSession } from './server/admin-auth.ts';
import { createAdminRouter } from './server/admin-routes.ts';
import { hmacHash } from './server/crypto-hash.ts';
import { extractClientIp, resolveCountryFromRequest } from './server/geo.ts';
import { ChatEngine } from './server/matchmaking.ts';
import { SafetyStore, toPublicBanInfo } from './server/safety-store.ts';
import { getTurnstileSiteKey } from './server/turnstile.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const isProd = process.env.NODE_ENV === 'production';
const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;

const BAN_ID_RE = /^AD-[A-F0-9]{5}-[A-F0-9]{5}$/;
const SIMPLE_EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,24}$/;
const SUBMISSION_TYPES = new Set<SubmissionType>(['feedback', 'support', 'feature_request']);
const GOOGLE_HOST_RE = /(^|\.)google\.[a-z.]+$/i;
const FACEBOOK_HOST_RE = /(^|\.)(facebook\.com|fb\.com|fb\.me)$/i;

function normalizeHost(raw: string | undefined): string {
  if (!raw) {
    return '';
  }
  return raw.split(',')[0].trim().toLowerCase().replace(/:(80|443)$/, '');
}

function getExpectedHost(req: IncomingMessage): string {
  const forwardedHost = Array.isArray(req.headers['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : req.headers['x-forwarded-host'];
  return normalizeHost(forwardedHost || req.headers.host);
}

function isSameOrigin(req: IncomingMessage): boolean {
  const expectedHost = getExpectedHost(req);
  const originHeader = req.headers.origin;
  if (originHeader) {
    if (originHeader === 'null' || !expectedHost) {
      return false;
    }
    try {
      return normalizeHost(new URL(originHeader).host) === expectedHost;
    } catch {
      return false;
    }
  }
  const refererHeader = req.headers.referer;
  if (refererHeader) {
    if (!expectedHost) {
      return false;
    }
    try {
      return normalizeHost(new URL(refererHeader).host) === expectedHost;
    } catch {
      return false;
    }
  }
  return true;
}

function createWindowLimiter(windowMs: number, maxRequests: number) {
  const buckets = new Map<string, number[]>();
  const timer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, list] of buckets) {
      while (list.length > 0 && list[0] < cutoff) list.shift();
      if (list.length === 0) buckets.delete(key);
    }
  }, windowMs);
  timer.unref();

  return (key: string): boolean => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const list = buckets.get(key) ?? [];
    while (list.length > 0 && list[0] < cutoff) list.shift();
    if (list.length >= maxRequests) {
      buckets.set(key, list);
      return false;
    }
    list.push(now);
    buckets.set(key, list);
    return true;
  };
}

function sanitizeString(value: unknown, minLen: number, maxLen: number): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    return null;
  }
  return trimmed;
}

function classifyDevice(hint: unknown, userAgent: string | undefined): 'mobile' | 'tablet' | 'desktop' {
  if (hint === 'mobile' || hint === 'tablet' || hint === 'desktop') {
    return hint;
  }
  const ua = (userAgent ?? '').toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(ua)) return 'tablet';
  if (/mobi|android|iphone|ipod/.test(ua)) return 'mobile';
  return 'desktop';
}

function classifyBrowser(userAgent: string | undefined): BrowserCategory {
  const ua = (userAgent ?? '').toLowerCase();
  if (!ua) return 'other';
  if (/samsungbrowser/.test(ua)) return 'samsung';
  if (/opr\/|opera/.test(ua)) return 'opera';
  if (/edg\/|edga\/|edgios/.test(ua)) return 'edge';
  if (/firefox|fxios/.test(ua)) return 'firefox';
  if (/chrome|crios|chromium/.test(ua)) return 'chrome';
  if (/safari/.test(ua)) return 'safari';
  return 'other';
}

function classifyTrafficSource(
  rawHost: unknown,
  expectedHost: string,
): keyof TrafficSources {
  if (typeof rawHost !== 'string') {
    return 'direct';
  }
  const host = rawHost.trim().toLowerCase().slice(0, 120);
  if (!host || !/^[a-z0-9.-]+$/.test(host) || host === expectedHost.replace(/:\d+$/, '')) {
    return 'direct';
  }
  if (GOOGLE_HOST_RE.test(host)) {
    return 'google';
  }
  if (FACEBOOK_HOST_RE.test(host)) {
    return 'facebook';
  }
  return 'other';
}

const LOCKED_ADMIN_HEADER_KEYS = new Set([
  'cache-control',
  'pragma',
  'expires',
  'etag',
  'last-modified',
  'x-frame-options',
  'content-security-policy',
  'x-robots-tag',
]);

function isAdminPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return (
    lower === '/admin' ||
    lower.startsWith('/admin/') ||
    lower === '/api/admin' ||
    lower.startsWith('/api/admin/')
  );
}

function applyAdminHeaders(res: express.Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.removeHeader('ETag');
  res.removeHeader('Last-Modified');
}

function stripLockedAdminHeaders(
  headers: http.OutgoingHttpHeaders | http.OutgoingHttpHeader[] | undefined,
): http.OutgoingHttpHeaders | http.OutgoingHttpHeader[] | undefined {
  if (!headers) {
    return headers;
  }
  if (Array.isArray(headers)) {
    const filtered: http.OutgoingHttpHeader[] = [];
    for (let i = 0; i < headers.length; i += 2) {
      const key = String(headers[i] ?? '').toLowerCase();
      if (!LOCKED_ADMIN_HEADER_KEYS.has(key)) {
        filtered.push(headers[i], headers[i + 1]);
      }
    }
    return filtered;
  }
  const copy: http.OutgoingHttpHeaders = {};
  for (const [key, value] of Object.entries(headers)) {
    if (!LOCKED_ADMIN_HEADER_KEYS.has(key.toLowerCase())) {
      copy[key] = value;
    }
  }
  return copy;
}

function lockAdminHeaders(res: express.Response): void {
  applyAdminHeaders(res);
  const originalWriteHead = res.writeHead.bind(res) as (...args: unknown[]) => express.Response;
  res.writeHead = ((
    statusCode: number,
    reasonOrHeaders?: string | http.OutgoingHttpHeaders | http.OutgoingHttpHeader[],
    maybeHeaders?: http.OutgoingHttpHeaders | http.OutgoingHttpHeader[],
  ) => {
    applyAdminHeaders(res);
    if (typeof reasonOrHeaders === 'string') {
      return maybeHeaders !== undefined
        ? originalWriteHead(statusCode, reasonOrHeaders, stripLockedAdminHeaders(maybeHeaders))
        : originalWriteHead(statusCode, reasonOrHeaders);
    }
    return reasonOrHeaders !== undefined
      ? originalWriteHead(statusCode, stripLockedAdminHeaders(reasonOrHeaders))
      : originalWriteHead(statusCode);
  }) as express.Response['writeHead'];
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const safetyStore = new SafetyStore({ persist: true });
  const loginThrottle = new LoginThrottle();
  const allowAppealReq = createWindowLimiter(60 * 60 * 1000, 8);
  const allowStatusReq = createWindowLimiter(60 * 1000, 40);
  const allowVisitReq = createWindowLimiter(60 * 1000, 30);
  const allowSubmissionReq = createWindowLimiter(60 * 60 * 1000, 10);

  // Block dotfiles, environment files, and the local server data directory before any static/Vite middleware.
  app.use((req, res, next) => {
    let decoded = req.path;
    try {
      decoded = decodeURIComponent(req.path);
    } catch {
      res.status(400).end();
      return;
    }
    const dotCheckPath =
      !isProd && decoded.startsWith('/node_modules/.vite/')
        ? `/node_modules/vite/${decoded.slice('/node_modules/.vite/'.length)}`
        : decoded;
    if (
      decoded.includes('..') ||
      decoded.includes('\0') ||
      /\.adda-dei-data/i.test(decoded) ||
      /(^|\/)\.(?!well-known(\/|$))/i.test(dotCheckPath)
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  // Security headers. Leave public/chat routes free of X-Frame-Options so embedded previews keep working;
  // enforce strict X-Frame-Options DENY, CSP frame-ancestors 'none', no-store, and noindex on /admin* and /api/admin*.
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (isAdminPath(req.path)) {
      delete req.headers['if-none-match'];
      delete req.headers['if-modified-since'];
      lockAdminHeaders(res);
    } else if (
      req.path === '/chat' ||
      req.path.startsWith('/chat/') ||
      req.path === '/banned' ||
      req.path.startsWith('/banned/') ||
      req.path.startsWith('/api/')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  // Server-side redirect for unauthenticated GET/HEAD requests to /admin and /admin/* (except /admin/login).
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const trimmed = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
    const normalized = trimmed.toLowerCase();
    if (normalized === '/admin' || normalized.startsWith('/admin/')) {
      if (normalized !== '/admin/login' && !readAdminSession(req, safetyStore)) {
        res.redirect(302, '/admin/login');
        return;
      }
      if (normalized === '/admin/login' && trimmed !== '/admin/login') {
        res.redirect(302, '/admin/login');
        return;
      }
      if (trimmed.slice(0, 6) !== '/admin') {
        res.redirect(302, `/admin${trimmed.slice(6).replace(/^\/+/, '/')}`);
        return;
      }
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public runtime feature configuration (never exposes secret keys).
  app.get('/api/config', (_req, res) => {
    const turnstileSiteKey = getTurnstileSiteKey();
    res.json({
      turnstileSiteKey,
      turnstileEnabled: turnstileSiteKey !== null,
    });
  });

  // Severe word list for instant browser-side pre-check (also enforced authoritatively on server).
  app.get('/api/safety/word-list', (_req, res) => {
    const list = safetyStore.getWordList();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      severe: list.severe,
      updatedAt: list.updatedAt,
    });
  });

  // Check caller's own active ban/cooldown status using HMAC-hashed identifiers.
  app.post('/api/safety/ban-status', express.json({ limit: '4kb' }), (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).end();
      return;
    }
    const rawIp = extractClientIp(req.headers, req.socket.remoteAddress);
    const ipHash = rawIp ? hmacHash('ip', rawIp) : null;
    const rawDevice = sanitizeString(req.body?.deviceId, 4, 128);
    const rawFp = sanitizeString(req.body?.fingerprint, 4, 300);
    const deviceHash = rawDevice ? hmacHash('dev', rawDevice) : null;
    const fpHash = rawFp ? hmacHash('fp', rawFp) : null;

    const rateKey = deviceHash ?? ipHash ?? 'anon';
    if (!allowStatusReq(rateKey)) {
      res.status(429).json({ banned: false, error: 'Too many requests.' });
      return;
    }

    const active = safetyStore.findActiveBan({
      deviceHash,
      fingerprintHash: fpHash,
      ipHash,
    });
    if (!active) {
      res.json({ banned: false });
      return;
    }
    res.json({ banned: true, ban: toPublicBanInfo(active) });
  });

  // Submit one appeal per active Ban ID (verified against the caller's hashed device/fingerprint).
  app.post('/api/appeals', express.json({ limit: '8kb' }), (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Origin not allowed.' });
      return;
    }
    const rawIp = extractClientIp(req.headers, req.socket.remoteAddress);
    const ipHash = rawIp ? hmacHash('ip', rawIp) : null;
    const rawDevice = sanitizeString(req.body?.deviceId, 4, 128);
    const rawFp = sanitizeString(req.body?.fingerprint, 4, 300);
    const deviceHash = rawDevice ? hmacHash('dev', rawDevice) : null;
    const fpHash = rawFp ? hmacHash('fp', rawFp) : null;

    const rateKey = deviceHash ?? ipHash ?? 'anon';
    if (!allowAppealReq(rateKey)) {
      res.status(429).json({ ok: false, error: 'Too many appeal attempts. Please wait and try again.' });
      return;
    }

    const rawBanId = sanitizeString(req.body?.banId, 8, 32)?.toUpperCase() ?? null;
    if (!rawBanId || !BAN_ID_RE.test(rawBanId)) {
      res.status(400).json({ ok: false, error: 'Enter a valid Ban ID (for example AD-1A2B3-4C5D6).' });
      return;
    }

    const rawMessage = sanitizeString(req.body?.message, 10, MAX_APPEAL_LENGTH);
    if (!rawMessage) {
      res.status(400).json({
        ok: false,
        error: `Please write between 10 and ${MAX_APPEAL_LENGTH} characters explaining your appeal.`,
      });
      return;
    }

    let contactEmail: string | null = null;
    if (typeof req.body?.contactEmail === 'string' && req.body.contactEmail.trim().length > 0) {
      const candidate = req.body.contactEmail.trim();
      if (!SIMPLE_EMAIL_RE.test(candidate)) {
        res.status(400).json({ ok: false, error: 'Enter a valid email address or leave it blank.' });
        return;
      }
      contactEmail = candidate.toLowerCase();
    }

    const result = safetyStore.submitAppeal({
      banId: rawBanId,
      deviceHash,
      fingerprintHash: fpHash,
      message: rawMessage,
      contactEmail,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json({ ok: true });
  });

  // Anonymous daily visit counter (coarse device, browser, referrer bucket, country, and HMAC-hashed device ID for new vs returning counts only).
  app.post('/api/stats/visit', express.json({ limit: '2kb' }), (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).end();
      return;
    }
    const rawIp = extractClientIp(req.headers, req.socket.remoteAddress);
    const rateKey = rawIp ? hmacHash('ip', rawIp) : 'anon';
    if (!allowVisitReq(rateKey)) {
      res.status(204).end();
      return;
    }
    const rawDevice = sanitizeString(req.body?.deviceId, 4, 128);
    const deviceHash = rawDevice ? hmacHash('dev', rawDevice) : null;
    const device = classifyDevice(req.body?.deviceHint, req.headers['user-agent']);
    const browser = classifyBrowser(req.headers['user-agent']);
    const source = classifyTrafficSource(req.body?.referrerHost, getExpectedHost(req));
    const country = resolveCountryFromRequest(req.headers, req.socket.remoteAddress);
    safetyStore.recordVisit({ device, browser, source, country, deviceHash });
    res.status(204).end();
  });

  // Public feedback, support messages, and feature requests (read/managed inside /admin/inbox).
  app.post('/api/submissions', express.json({ limit: '16kb' }), (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Origin not allowed.' });
      return;
    }
    const rawIp = extractClientIp(req.headers, req.socket.remoteAddress);
    const rateKey = rawIp ? hmacHash('ip', rawIp) : 'anon';
    if (!allowSubmissionReq(rateKey)) {
      res.status(429).json({ ok: false, error: 'Too many submissions. Please wait and try again.' });
      return;
    }
    const type = req.body?.type;
    if (!SUBMISSION_TYPES.has(type)) {
      res.status(400).json({ ok: false, error: 'Choose feedback, support, or feature request.' });
      return;
    }
    const subject = sanitizeString(req.body?.subject, 2, 140);
    if (!subject) {
      res.status(400).json({ ok: false, error: 'Subject must be between 2 and 140 characters.' });
      return;
    }
    const message = sanitizeString(req.body?.message, 10, 2000);
    if (!message) {
      res.status(400).json({ ok: false, error: 'Message must be between 10 and 2000 characters.' });
      return;
    }
    let contactEmail: string | null = null;
    if (typeof req.body?.contactEmail === 'string' && req.body.contactEmail.trim().length > 0) {
      const candidate = req.body.contactEmail.trim();
      if (!SIMPLE_EMAIL_RE.test(candidate)) {
        res.status(400).json({ ok: false, error: 'Enter a valid email address or leave it blank.' });
        return;
      }
      contactEmail = candidate.toLowerCase();
    }
    let rating: number | null = null;
    if (req.body?.rating !== undefined && req.body?.rating !== null && req.body?.rating !== '') {
      if (type !== 'feedback') {
        res.status(400).json({ ok: false, error: 'Ratings are only supported on feedback messages.' });
        return;
      }
      const parsedRating = typeof req.body.rating === 'number' ? req.body.rating : Number(req.body.rating);
      if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
        res.status(400).json({ ok: false, error: 'Rating must be a whole number between 1 and 5.' });
        return;
      }
      rating = parsedRating;
    }
    const created = safetyStore.createSubmission({ type, subject, message, contactEmail, rating });
    res.status(201).json({ ok: true, id: created.id });
  });

  const httpServer = http.createServer(app);
  // Single Cloud Run instance configuration: 3600s request timeout for long-lived sockets.
  httpServer.requestTimeout = 3_600_000;
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    path: '/socket.io',
    maxHttpBufferSize: 16 * 1024,
    pingInterval: 20_000,
    pingTimeout: 20_000,
    allowRequest: (req, callback) => {
      if (!isSameOrigin(req)) {
        callback('Origin not allowed', false);
        return;
      }
      callback(null, true);
    },
  });

  const chatEngine = new ChatEngine(io, safetyStore);
  io.on('connection', (socket) => {
    chatEngine.registerSocket(socket);
  });

  // Mount protected admin API (custom bcrypt login + moderation queues + stats).
  app.use(
    '/api/admin',
    createAdminRouter({ safetyStore, chatEngine, loginThrottle, isSameOrigin }),
  );

  // Receives navigator.sendBeacon notifications on page close / reload to apply the 10s grace window.
  app.post('/api/session/unload', express.text({ type: '*/*', limit: '2kb' }), (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).end();
      return;
    }
    try {
      if (typeof req.body === 'string' && req.body.length > 0) {
        const parsed: unknown = JSON.parse(req.body);
        if (parsed && typeof parsed === 'object' && 'sessionToken' in parsed) {
          chatEngine.markPagehide((parsed as { sessionToken: unknown }).sessionToken);
        }
      }
    } catch {
      // Ignore malformed unload beacons without disclosing session state.
    }
    res.status(204).end();
  });

  // Return JSON 404 for unknown /api/* routes instead of falling through to the SPA.
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Not found.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        fs: {
          deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.adda-dei-data/**'],
        },
      },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (req.path.startsWith('/socket.io')) {
        return;
      }
      vite.middlewares(req, res, next);
    });
  } else {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      if (isAdminPath(req.path)) {
        res.sendFile(path.join(distDir, 'index.html'), {
          cacheControl: false,
          etag: false,
          lastModified: false,
        });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Adda Dei server listening on port ${port}`);
  });

  const shutdown = () => {
    chatEngine.dispose();
    safetyStore.dispose();
    loginThrottle.dispose();
    io.close(() => {
      httpServer.close(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch(() => {
  console.error('Failed to start Adda Dei server');
  process.exit(1);
});
