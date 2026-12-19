# Adda Dei

Anonymous, text-only 1-to-1 web chat for adults (18+). Built for Bangladesh first and open worldwide, with support for Bangla, Banglish, and English.

## Core Principles

- **No user accounts or profiles:** Users get an anonymous Supabase session automatically when pressing "Start chatting".
- **No friends system:** Every chat is strictly stranger-to-stranger.
- **Ephemeral live chats:** Messages travel through Supabase Realtime broadcast channels and are never stored in a database.
- **Temporary waiting list:** Matchmaking uses a short-lived `waiting` table via `find_match` and `cancel_wait` RPC functions. Stale waiting rows are removed after 15 seconds.
- **Reported chats only:** When a user submits a report, up to the last 50 messages and the chosen reason are saved in the `reports` table for safety review.

## Stack

- Static React 19 + Vite 8 + TypeScript + Tailwind CSS v4 frontend
- Supabase (`@supabase/supabase-js`) for Anonymous Auth, matchmaking RPCs, Realtime Broadcast/Presence, and `reports`
- Vercel Serverless Function (`api/country.js`) reading `x-vercel-ip-country`
- Self-hosted fonts (`Bricolage Grotesque` and `Hind Siliguri`)

## Supabase Setup

1. Open your Supabase SQL Editor and run `supabase/schema.sql`.
2. In **Authentication → Providers**, enable **Anonymous Sign-Ins**.
3. Public client constants live in `src/config.ts` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `ADSENSE_CLIENT_ID`). Never place a `service_role` or secret key in client code.

## Local Development

```bash
npm install
npm run dev
```

Build and preview:

```bash
npm run build
npm start
```

## Safety & Client Controls

- **Send and receive filters:** Contact masking (phones, links, emails, social handles → `***`), Bangla/Banglish/English severe word blocking and mild flagging (`shared/safety-filter.ts`), max 1,000 characters, max 1 message per 700ms, max 30 per minute.
- **Local blocking:** Blocking a stranger stores their anonymous ID in `localStorage` for 30 days and skips matching with them.
- **Save chat on this phone:** Optional local-only copy stored in `localStorage` for 24 hours (max 5 per day).

## Vercel Deployment

- `vercel.json` rewrites all non-`/api/` routes to `/index.html`.
- `api/country.js` returns `{ country }` from `x-vercel-ip-country`.
- `public/sitemap.xml`, `public/robots.txt`, and `public/ads.txt` are served statically.
