# Adda Dei

Anonymous, text-only 1-to-1 web chat for adults (18+). Built for Bangladesh first and open worldwide, with support for Bangla, Banglish, and English.

## Core Principles

- **No user accounts or profiles:** Users never log in.
- **No friends system:** Every chat is strictly stranger-to-stranger.
- **Zero environment variables and zero secrets:** Runs out of the box with no external database, no API keys, and no auth secrets.
- **Ephemeral live chats:** Normal chat messages stay strictly in server memory during the active session and are deleted when the chat ends.
- **Reported chat logging:** When a user submits a report, one structured JSON line is written via `console.log` (`event: "adda_dei_report"`) with the reason, severity, timestamp, SHA-256 hashed IDs, and up to the last 50 messages of that chat only — readable in Vercel Logs / stdout.

## Stack

- React 19 + Vite 8 + TypeScript + Tailwind CSS v4
- Custom Express 4 + Socket.IO server (`server.ts`, listening on port `3000`)
- Self-hosted fonts (`Bricolage Grotesque` and `Hind Siliguri`)
- `geoip-lite` fallback for two-letter country code display when `cf-ipcountry` is absent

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

No `.env` file or environment variables are needed.

## In-Memory Safety & Bot Protection

- **Hashing:** Plain SHA-256 (`server/crypto-hash.ts`) with a constant salt defined in code. Raw IPs are never logged.
- **Bot & spam protection:** Per-connection and per-IP rate limits (keyed by hashed IP in memory), a minimum delay before the first message in a new chat (`600ms`), hidden honeypot fields on the entry gate and support/feedback forms, and escalating spam cooldowns.
- **Temporary in-memory store (`server/safety-store.ts`):** Reports (capped at last 500), flagged messages, blocks, bans, appeals, safety records, spam trackers, and form submissions are held strictly in server memory with TTL cleanup and size caps. They reset when the server restarts.
- **Public AdSense ID (`src/config.ts`):** Set `ADSENSE_CLIENT_ID` (public publisher ID) to enable ads later. Leaving it as `''` keeps ads disabled.

## Deployment Notes

- Deploy with **no environment variables or secrets** required.
- Note that Socket.IO matching and in-memory state require a single persistent Node process so active chats stay in the same memory space.
- Verify `/robots.txt` blocks `/api/`, `/chat`, and `/banned`, and `/sitemap.xml` lists the 10 public indexable routes.
