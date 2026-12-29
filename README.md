# BLUFF — real-time multiplayer bluffing card game

Four players, one 52-card deck, face-down claims and challenges. Built from the **BLUFF Game Design & Gameplay Logic Specification v1.0** and the **BLUFF Brand Kit v1.0** (Crimson & Ivory, Space Grotesk / Inter, vertical crimson table, jester mark).

- **Server** (`server/`): Node + Express + Socket.IO. Controls the whole game: shuffling, dealing, turns, timers, challenge checks, AI takeover, reconnection, results.
- **Client** (`client/`): React + TypeScript + Vite + Tailwind + Framer Motion.
- **Shared** (`shared/src/`): types and the spec's rule values (rewards, timers, rank order, username rules).

## Run it

```bash
npm install
npm run dev          # server on :3001, client on http://localhost:5173 (proxied)
```

Open four browser tabs (each tab is its own guest player; refreshing a tab keeps you in your seat), create a Friendly room in one, and join with the code in the others. For Ranked/Classic, press the mode in four tabs and matchmaking seats you together.

Production (one process serves the built client and the socket server):

```bash
npm run build && npm start      # http://localhost:3001  (PORT env var to change)
```

Tests:

```bash
npm test             # 21 engine tests + 5 live multi-client Socket.IO tests
npm run typecheck
```

## Landing page & store links

The site opens on a two-panel landing page: **BLUFF App** (phone mockups, feature carousel, store buttons) and **BLUFF Online** (rules, guest nickname, Enter game → the existing Ranked / Classic / Friendly options). Below it are the Expansion Packs carousel (design concepts with previews, no purchases) and the "Play BLUFF with Friends" banner.

Store buttons show **Coming Soon** until you set real links. Copy `client/.env.example` to `client/.env.local`, fill in `VITE_APP_STORE_URL` / `VITE_GOOGLE_PLAY_URL` (https only), and restart `npm run dev` or rebuild.

## Logs, connections and monitoring

**Server logs.** The server prints one line per event to stdout: connections (socket id, IP, transport, online count), disconnections with the reason, player sign-in (`hello`), every action (`room:join`, `game:discard`, `game:challenge`, …) with its result or error, and match events (start, plays, challenges, AI takeovers, wins). Card identities are never logged.

```
2026-12-11T07:09:22.452Z INFO  socket:connect     socket=oeiI… ip=127.0.0.1 transport=websocket online=1
2026-12-11T07:09:22.464Z INFO  room:create        player=demo_player_0 name=Demo_0 room=4589ZH
2026-12-11T07:09:22.569Z INFO  match:start        room=4589ZH mode=friendly players=Demo_0,Demo_1,Demo_2,Demo_3
2026-12-11T07:09:23.372Z INFO  socket:disconnect  socket=2BaL… reason="client namespace disconnect" player=demo_player_3 online=3
```

| Env var | Effect |
|---|---|
| `LOG_LEVEL=debug` | Also logs transport upgrades (polling → websocket). `warn` shows only rejected actions and errors. |
| `LOG_FORMAT=json` | One JSON object per line, for Datadog, Loki, CloudWatch and similar tools. |
| `DEBUG=socket.io:*` | Socket.IO's own internal debug output (very verbose; for troubleshooting the library itself). |

**Live connections (JSON).** Set `ADMIN_TOKEN`, then:

```bash
ADMIN_TOKEN=change-me npm start
curl -H "Authorization: Bearer change-me" http://localhost:3001/admin/connections
```

This returns the connected sockets (id, player, IP, user agent, connect time), every known player (online or not, room, queue), every room with its lobby and match state (phase, whose turn, card counts, AI or offline seats), and queue sizes. Without `ADMIN_TOKEN` the endpoint returns 404. `/health` gives quick counts with no auth.

**Socket.IO Admin UI (dashboard).** Set `ADMIN_UI_PASSWORD` (and optionally `ADMIN_UI_USER`, default `admin`), start the server, open https://admin.socket.io, and enter your server URL (e.g. `http://localhost:3001`), with "Advanced options → Admin namespace" left at `/admin`, then the username and password. You get live sockets, rooms, a connections graph and the ability to disconnect a socket. When `NODE_ENV=production` the UI runs in production mode (less detail, lower overhead). If you set `CORS_ORIGIN`, `https://admin.socket.io` is added to it automatically while the UI is enabled.

## What's implemented

| Area | Behaviour (spec §) |
|---|---|
| Deal | 52 cards, no jokers, 13 each, crypto-random Fisher–Yates; card ids random per deal (§2.1) |
| Turns | 1–4 cards face down, rank sequence A→K→A, advances on each completed discard (§2.3–2.5) |
| Challenge | Any other player may challenge the latest discard until the next player completes theirs; first call wins, later ones rejected (§3.2) |
| Outcomes | Bluff → bluffer takes pile, challenger plays next, keeps their challenge. Truth → challenger takes pile, loses 1 of 3 challenges, sequence continues (§3.3–3.4) |
| Timer | 10s per turn; on timeout the player's highlighted cards (exactly those) are auto-discarded, face down and challengeable. With nothing highlighted, 4 random cards from their hand (or all, if fewer remain) are discarded (§4.2) |
| Winning | Last discard must survive a challenge window; caught final bluff takes the pile and play continues (§5.1–5.2) |
| Finishing order | Winner 1st; others by remaining hand value (A=1, J/Q/K=10), competition ranking 1-2-2-4 (§5.3) |
| Modes | Ranked & Classic: matchmaking with 4 humans only. Friendly: room code, ready check, host sets timer (10/15/20/30s) and challenges (1–5), host can remove players before start, host transfer (§6) |
| Rewards | Gold/XP tables per mode, +1 Card Pack for an eligible win, Friendly gives nothing (§6.1–6.3) |
| Disconnects | 60s reconnect window. Ranked: forfeit, never AI. Classic/Friendly: AI takes over; voluntary exit = immediate AI, no rejoin; a returning player resumes after the AI's current turn (§6, §7.3) |
| AI ("Automatic Safe Play") | Plays truthful or strategic bluffs, never challenges, acts in ~1–2.5s; shown with an AI badge under the original name (§7.4–7.5) |
| AI rewards | Seat that ends under AI: reward × human turns ÷ total turns, rounded down; labelled AI-controlled (§6.2, §7.6) |
| Privacy | Each client receives only its own hand; tested by inspecting every network payload |
| Usernames | 3–16 letters/numbers/underscores, case-insensitive unique among active players (§17.4) |

## Decisions where the sources disagreed or were silent

The two inputs (BLUFF spec and a Plato "Bullsh!t" recreation prompt) conflict in places. **The BLUFF spec wins**, and the visuals follow the BLUFF brand kit instead of copying Plato's look.

1. **Challenges:** spec's 3 challenge opportunities, spent only on a *failed* challenge. The prompt's "Ammo" variant (every challenge costs a bullet, refunded on success) is not used.
2. **Who plays after a failed challenge:** spec says the normal sequence continues, so the player whose turn it was keeps it. The prompt instead gives the turn to the truthful player.
3. **Rank after a challenge:** caught bluff → the challenger plays the **same rank** again; truthful discard (failed challenge) → the rank **moves on** to the next one.
4. **Challenge window:** stays open until the next player completes a discard (spec), not a fixed 5 seconds.
5. **Final-discard window:** nobody plays after a final discard, so there's no "next discard" to close the window. It lasts one full turn timer (10s by default) and ends early if no one is able to challenge.
6. **Ranking non-winners:** by hand *value* (spec), not card count (prompt).
7. **Forfeits (Ranked):** forfeited seats are skipped, ranked below everyone who finished, and get 0 Gold/XP. If only one player is left, they win.
8. **AI-controlled XP:** the spec's proportional formula is written for currency. XP uses the same ratio, since AI turns must not earn human XP (§8.1).
9. **Avatars:** no avatar images were supplied, so avatars are brand-palette monogram badges.

## Not in this build (needs the account/back-office backend)

Glicko-2 rating and seasons, leaderboards, persistent levels/XP/Gold, Gems and store, Card Pack inventory and unlocking, achievements, missions, mailbox, friends, Email OTP/Google sign-in, moderation. Players are session guests and all state is in memory. Several of these also have values the spec marks as pending (§23).

## Project layout

```
shared/src/        types.ts, rules.ts (spec constants)
server/src/
  engine/          deck.ts, game.ts (state machine), ai.ts, scoring.ts
  rooms/           roomManager.ts (rooms, matchmaking, reconnection)
  sockets/         handlers.ts
  index.ts
server/test/       engine.test.ts, multiplayer.test.ts
client/src/
  lib/store.ts     socket, identity, global store
  components/      Brand, Avatar, PlayingCard, ui, HowToPlay, game/*
  components/landing/  AppPanel, OnlinePanel, PacksSection, FriendsBanner, Carousel, PhoneMockup, StoreButtons, packs
  screens/         Landing, Queue, Lobby, Game, Results
  config.ts        store links (from client/.env.local)
```
