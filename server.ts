import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import http, { type IncomingMessage } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import {
  MAX_APPEAL_LENGTH,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SubmissionType,
} from './shared/chat-types.ts';
import { buildRobotsTxt, buildSitemapXml, resolveRouteSeo } from './shared/seo.ts';
import { sha256Hash } from './server/crypto-hash.ts';
import { extractClientIp } from './server/geo.ts';
import { ChatEngine } from './server/matchmaking.ts';
import { SafetyStore, toPublicBanInfo } from './server/safety-store.ts';
import { injectSeoIntoHtml, resolveRequestBaseUrl } from './server/seo-html.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const isProd = !process.argv.includes('--dev');
const port = 3000;

const BAN_ID_RE = /^AD-[A-F0-9]{5}-[A-F0-9]{5}$/;
const SIMPLE_EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,24}$/;
const SUBMISSION_TYPES = new Set<SubmissionType>(['feedback', 'support', 'feature_request']);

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

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const safetyStore = new SafetyStore();
  const allowAppealReq = createWindowLimiter(60 * 60 * 1000, 8);
  const allowStatusReq = createWindowLimiter(60 * 1000, 40);
  const allowSubmissionReq = createWindowLimiter(60 * 60 * 1000, 10);

  // Block dotfiles and traversal paths before any static/Vite middleware.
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
      /(^|\/)\.(?!well-known(\/|$))/i.test(dotCheckPath)
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  // Security headers and noindex for private/API routes.
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (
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

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolveRequestBaseUrl(req.headers);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildRobotsTxt(baseUrl));
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = resolveRequestBaseUrl(req.headers);
    if (!baseUrl) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildSitemapXml(baseUrl));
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

  // Check caller's own active ban/cooldown status using SHA-256 hashed identifiers.
  app.post('/api/safety/ban-status', express.json({ limit: '4kb' }), (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).end();
      return;
    }
    const rawIp = extractClientIp(req.headers, req.socket.remoteAddress);
    const ipHash = rawIp ? sha256Hash('ip', rawIp) : null;
    const rawDevice = sanitizeString(req.body?.deviceId, 4, 128);
    const deviceHash = rawDevice ? sha256Hash('dev', rawDevice) : null;

    const rateKey = deviceHash ?? ipHash ?? 'anon';
    if (!allowStatusReq(rateKey)) {
      res.status(429).json({ banned: false, error: 'Too many requests.' });
      return;
    }

    const active = safetyStore.findActiveBan({
      deviceHash,
      ipHash,
    });
    if (!active) {
      res.json({ banned: false });
      return;
    }
    res.json({ banned: true, ban: toPublicBanInfo(active) });
  });

  // Submit one appeal per active Ban ID (in server memory only).
  app.post('/api/appeals', express.json({ limit: '8kb' }), (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Origin not allowed.' });
      return;
    }
    const rawIp = extractClientIp(req.headers, req.socket.remoteAddress);
    const ipHash = rawIp ? sha256Hash('ip', rawIp) : null;
    const rawDevice = sanitizeString(req.body?.deviceId, 4, 128);
    const deviceHash = rawDevice ? sha256Hash('dev', rawDevice) : null;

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
      message: rawMessage,
      contactEmail,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json({ ok: true });
  });

  // Public feedback, support messages, and feature requests (kept in memory with size cap).
  app.post('/api/submissions', express.json({ limit: '16kb' }), (req, res) => {
    if (!isSameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Origin not allowed.' });
      return;
    }
    // Hidden honeypot field stops automated form spam.
    if (typeof req.body?.honeypot === 'string' && req.body.honeypot.trim().length > 0) {
      res.status(201).json({ ok: true, id: 'ignored' });
      return;
    }
    const rawIp = extractClientIp(req.headers, req.socket.remoteAddress);
    const rateKey = rawIp ? sha256Hash('ip', rawIp) : 'anon';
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
    const reqBaseUrlStore = new AsyncLocalStorage<string>();
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'adda-dei-seo-html',
          transformIndexHtml: {
            order: 'post',
            handler(html, ctx) {
              const rawUrl = ctx.originalUrl ?? '/';
              const baseUrl = reqBaseUrlStore.getStore() ?? '';
              return injectSeoIntoHtml(html, rawUrl, baseUrl);
            },
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        fs: {
          deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**'],
        },
      },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (req.path.startsWith('/socket.io')) {
        return;
      }
      const baseUrl = resolveRequestBaseUrl(req.headers);
      reqBaseUrlStore.run(baseUrl, () => {
        vite.middlewares(req, res, next);
      });
    });
  } else {
    const indexHtmlPath = path.join(distDir, 'index.html');
    const indexHtmlTemplate = fs.readFileSync(indexHtmlPath, 'utf8');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      const baseUrl = resolveRequestBaseUrl(req.headers);
      const seoMeta = resolveRouteSeo(req.path);
      const rendered = injectSeoIntoHtml(indexHtmlTemplate, req.path, baseUrl);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (!seoMeta.indexable && seoMeta.path === '/404') {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.status(404).send(rendered);
        return;
      }
      res.status(200).send(rendered);
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Adda Dei server listening on port ${port}`);
  });

  const shutdown = () => {
    chatEngine.dispose();
    safetyStore.dispose();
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
