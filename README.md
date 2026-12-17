# Adda Dei

Anonymous, text-only 1-to-1 web chat for adults (18+). Built for Bangladesh first and open worldwide, with support for Bangla, Banglish, and English.

## Core Principles

- **No user accounts or profiles:** Users never log in.
- **No friends system:** Every chat is strictly stranger-to-stranger.
- **Ephemeral live chats:** Normal chat messages live strictly in server memory during the active session and are never written to disk, a database, or logs.
- **No live-chat eavesdropping:** The admin console can never view active live chats — only aggregate counts, saved reports (last 50 messages of a reported chat), and single auto-flagged messages.

## Stack

- React 19 + Vite 8 + TypeScript + Tailwind CSS v4
- Custom Express 4 + Socket.IO server (`server.ts`, listening on `PORT`, default `3000`)
- Self-hosted fonts (`Bricolage Grotesque` and `Hind Siliguri`)
- `bcryptjs` for password hashing and Node HMAC-SHA256 for signed admin sessions

## Local Development

```bash
npm install
npm run dev
```

Build and run for production:

```bash
npm run build
npm start
```

## Environment Variables

Configure these in your host's secret manager (see `.env.example`):

- `PORT` — Server port (default `3000`).
- `HMAC_SECRET` — Long random secret used for hashing device IDs, fingerprints, IPs, and block pairs.
- `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` — Optional Cloudflare Turnstile keys for bot checks.

> **Admin credentials are never stored in environment variables.** They are hashed with `bcryptjs` (cost 12) and stored together with an auto-generated random session signing secret inside the server's data store (`admin_settings.credentials`).

## Storage & Data Retention

Because Firebase setup was declined during initial build, server-side moderation records are currently stored in a gitignored local file at `.adda-dei-data/store.json` (directory mode `0700`, file mode `0600`, atomic writes). Direct HTTP access to dotfiles and `.adda-dei-data` is blocked. Note that local container disk on Cloud Run is ephemeral across restarts — connect a persistent server-side database before launching to real traffic.

| Record | Retention |
| --- | --- |
| Normal live chat messages | Server memory only (deleted when chat ends) |
| Live sparkline & per-minute counters (last 60–120 min) | Server memory only |
| Reports (last 50 messages of reported chat) | 90 days |
| Single flagged messages (age-suspect, self-harm, spam, blocked word) | 7 days |
| Blocks (hashed pair) | 30 days |
| Fingerprint links | 7 days |
| Bans | Until expiry (or lifted/deleted) + 90-day archive for temporary bans |
| Appeals | 90 days |
| Feedback / support / feature requests | 180 days |
| Anonymous hourly totals (counts only) | 30 days (flushed hourly & on shutdown) |
| Anonymous daily totals, hashed returning-visitor keys & admin action log | 400 days |

## Admin Console (`/admin`)

- Open `/admin` in its own browser tab (not inside an iframe — `/admin` sends `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'`).
- **Sign-in (`/admin/login`):** Username + password only. When no credentials exist yet, a one-time setup form creates the initial account and locks permanently once saved.
- **Session cookie:** Signed `HttpOnly`, `SameSite=Strict`, `Secure` (on HTTPS / non-localhost production), expires after 8 hours.
- **Brute-force protection:** 5 failed attempts per hashed IP within 15 minutes triggers a 15-minute lockout. Every failure enforces a ~500ms delay and returns `"Wrong username or password"`.
- **Change password (`/admin/password`):** Requires the current password and invalidates older sessions.
- **Live counts & analytics (`/admin`, `/admin/analytics`):** Read-only `GET` endpoints (`/api/admin/dashboard`, `/api/admin/live`, `/api/admin/volume`, `/api/admin/analytics`, `/api/admin/analytics/export`) return aggregate counts only (never live chat content, room IDs, IPs, device IDs, or per-chat countries) and are cached in server memory for 5 seconds. Analytics counters increment strictly in memory and flush to disk hourly (plus on graceful shutdown and alongside moderation saves).
- **Caching & indexing:** All `/admin`, `/admin/*`, and `/api/admin/*` responses send `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, and are disallowed in `public/robots.txt`. No ads are loaded in `/admin`.
- **Audit log (`/admin/log`):** Records every admin login success/failure (time + hashed IP prefix), logout, password change, and moderation action.

## Deployment Checklist (Cloud Run)

- [ ] Deploy as a **single instance** (`max-instances=1`) so in-memory matching and active chats stay together.
- [ ] Set request timeout to **3600s** for long-lived Socket.IO connections.
- [ ] Set a strong `HMAC_SECRET` in Cloud Run secrets/environment variables.
- [ ] Configure `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` if you want human verification enabled.
- [ ] Connect a persistent server-side database (replacing `.adda-dei-data/store.json`) before public launch.
- [ ] Verify `/robots.txt` blocks `/admin`, `/api/`, `/chat`, and `/banned`.
- [ ] Open `/admin/login` in a standalone HTTPS tab and confirm the session cookie has `HttpOnly`, `Secure`, and `SameSite=Strict`.
- [ ] Confirm unauthenticated `GET /admin` redirects `302` to `/admin/login` and returns `X-Frame-Options: DENY`, `Cache-Control: no-store`, and `X-Robots-Tag: noindex, nofollow`.
