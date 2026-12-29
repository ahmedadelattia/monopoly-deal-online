# Instructions for coding agents

A web version of a property card game. Bun + Hono + WebSockets in `server/`, React 19 + Vite + Tailwind 4 in `client/`. The live site is https://monopolydealonline.com.

This is a fork of Coopoly Deal by Alex Wohlbruck.

## Commands

- Run locally: `bun run dev`
- Server tests: `cd server && bun test`
- Client type check and build: `cd client && npm run build`
- Production build: `bun run build`, then `bun run start` with `NODE_ENV=production`

Run the server tests and the client build before committing.

## Where things are

- Rules engine: `server/src/engine/`. The server owns the rules; the client only shows them.
- Text in 15 languages, including right-to-left Arabic and Urdu: `client/src/i18n/`. Every new string goes in every language.
- Visit and game counts: `server/src/analytics.ts`, shown at `/stats` when `STATS_PASSWORD` is set.
- Rules reference: `docs/GAME_RULES.md`. Product and design notes: `PRODUCT.md`.

## Branches

- `main`: the live game.
- `no-mercy`, `redesign`, `fix/known-bugs`: the history of how it was built.

## Keep

- Credits: made by Ahmed Attia, the fork acknowledgement, and music. Nothing else.
- Artwork is original. No publisher logo, mascot or illustration.
- The mode name "No Mercy" and its rules.
- Saved rooms and players' stored settings stay compatible (the `coopoly-*` storage keys and volume name).
- Analytics stays self-hosted: no cookies, no stored IP addresses.
- Never commit passwords, keys or data files.
