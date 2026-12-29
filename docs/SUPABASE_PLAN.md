# Supabase on MVIT World: Plan

_Written 2026-12-20. Decisions locked with the user the same day (section 6). Read `AGENTS.md` and `docs/HANDOFF.md` first, as always._

Supabase project `mvit-world` (South Asia, Mumbai; automatic RLS on). Environment, set locally (`.env.local`, untracked) and on the
Cloudflare Pages project:

| Variable | Where it is used | Note |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (`sb_secret_...`) | **Pages Functions only** (`functions/api/*`) | A Pages **secret**. Not a JWT: send it as the `apikey` header, never `Authorization: Bearer`. Bypasses RLS |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | **Nothing, on purpose** | Vite inlines a `VITE_*` value only where code reads it, and no code does. The site is built locally and deployed as `dist`, so the Pages copies are inert |
| `CHAT_SALT` | Pages Functions | A Pages secret, any long random string: the salt of the daily IP hash (raw IPs are never stored) |

## 1. Architecture: Option A for everything

The browser only ever talks to `mvit-world.pages.dev` (the zero third-party request rule holds), and the client bundle carries no
`supabase-js`. Pages Functions call PostgREST RPCs with plain `fetch` and the `apikey` header (`src/server/supabase.ts`). Votes **stay on
KV** (`functions/api/votes.ts`): moving them would only risk the zero-data-loss rule.

Option B (browser to `*.supabase.co`) earns its keep nowhere today. Its only future cases: Google sign-in through Supabase Auth, or
Realtime if a full chat ever outgrows PeerJS (and even that can be proxied through Workers WebSockets). The SQL locks the publishable key
out anyway: RLS on, no policies, no grants, every function's `EXECUTE` revoked from `public`, `anon` and `authenticated`.

If Supabase is down or paused (free projects pause after a week with no activity), every endpoint answers as if the feature were off and
the client says so; nothing breaks, like votes without KV.

## 2. What Supabase unlocks, ranked

| # | Idea | Effort | Payoff | Notes |
|---|---|---|---|---|
| 1 | **Campus Ops**: live config and kill switches (`/api/config`, edge-cached 60 s) | S | High (ops) | Turn chat (and later the sleigh, New Year, Sheru lines, Digital Board cards, a notice) on or off without a redeploy. Edits happen in Supabase's Table Editor: no admin UI. `conceptBoard` in `data/index.ts` is the seam; it calls `/api`, never Supabase. Local copy is checked against verify's word list on the server |
| 2 | **5-message demo chat, then vote for Full Chat** (section 3) | M | High (demand signal) | Also a funnel: opened, sent, capped, voted |
| 3 | **Department War**: Last Bench Dodge leaderboard by department | M | Highest viral | `/api/run/start` issues a run token; a submission is checked against the time played and the wave rules (`classroom/rules.ts` is pure). A department's total is each device's best, capped |
| 4 | **Global event counters**: "🏮 1,284 lanterns tonight", gifts dropped | S | High at midnight | HTML only, 0 draw calls; one increment per release, reads cached 30 s. Optional add-on to `NEW_YEAR_PLAN.md`. **Built for lanterns** (New Year sprint): `functions/api/lanterns.ts` + `supabase/004_lanterns.sql`, the 003 posture, Production-only counting during the party by the server's clock |
| 5 | **Campus Pass**: a backup code | S-M | Medium-high retention | "Save my progress" gives a 6-word code or link that restores coins, wardrobe and streak on another device. No OAuth, no third party, zero-login intact |
| 6 | **First-party analytics** (daily aggregated counters) | S | High for decisions | Where people quit, League reach, the Instagram in-app share. No third-party tracker |
| 7 | **Campus Selfie Wall** (moderated) | M-L | High viral | The photos are in-game renders of avatars, not faces. Approve-first or report-to-hide; served through `/api` with Cloudflare caching (Supabase's free egress) |
| 8 | **Guest to Google profile** | L | Medium | Needs Supabase Auth (redirect through `*.supabase.co`). Campus Pass gets most of the value first |
| 9 | **Sheru's Petition Box opens** | S | Fun | The locked box at the VIP corner becomes a "Vote to unlock Full Chat" spot |

## 3. The 5-message demo chat

> **Since 2026-12-28 (branch `feat/highway`): opened up on the user's word.** No quota: private notes and a new open chat for everybody on
> campus go through `src/server/chatPost.ts` (`/api/chat/send`, `/api/chat/room`), on the same tables, with the same filter, pacing, reports and
> switch; 80 letters. No new SQL, no room Worker change. AGENTS.md has how it works now; what follows is how the demo was planned.

### Flow
1. A live player's card (T or a tap) shows **💬 Message** when they are within wave range and their card says `chat: 1` (a new optional
   field in `LiveCard`; old clients drop it, so they are never offered).
2. A compact sheet opens: the thread, a 60-character counter, **5 dots of quota**. It is a window (`busy`, `thumbStick.release()`), and
   game keys ignore key events from its text field.
3. Send: `POST /api/chat/send` filters, enforces the quota and stores it, and answers `{ id, left }`.
4. The sender passes `{ t: 'note', id, to }` over PeerJS (about 100 bytes). The hub relays it **only to the addressee** (acts go to
   everyone), checks the id is a UUID and paces one note per 2 s per guest.
5. The addressee fetches the text with `GET /api/chat/msg?id=` and sees it in the thread, and as a toast if the sheet is closed (0 draw
   calls; as built, no bubble over the sender).
6. After message 5 the input locks and the card appears (both voices; the real count from `hypeCount`, never invented):
   "You've used your 5 demo messages. Full Campus Chat is coming soon — vote to unlock it!" / "5 demo message mudinjiduchu da! Full
   Campus Chat seekiram varudhu — vote podu, unlock pannalam!"

### The vote (additive only)
`full-chat` joins `VOTE_CARDS` (`hypeBook.ts`). `castHype('full-chat')` sends `UPVOTE` with it and `upvoteCount` counts every voter on
any card, so the global MVIT World upvote grows by itself. **No KV entry is rewritten.** The funnel's `voted` step is a marker for
measuring demand, never a vote.

### Safety
| Guardrail | How |
|---|---|
| Length | 60 characters (the database allows 80 as headroom) |
| Characters | Latin letters, digits, `. , ! ? ' -` and a small curated emoji set |
| Links, handles | `http`, `www`, domain endings, "dot com", `@handle`, emails, "insta id", "snap", "dm me": contact-seeking matters with an Instagram audience that can include school students |
| Phone numbers | 5 or more digits once spaces, dots and dashes are stripped |
| Abuse filter (server) | NFKC, lowercase, leetspeak (`0 1 3 4 5 7 @ $ !`), separators between letters removed, repeats collapsed. Since 2026-12-29 also: single letters set apart by spaces, dots or emoji, words cut in pieces ("pu n da"), other spellings by sound, and one player's last lines read together, so a word sent letter by letter is caught. Short words match whole tokens, long ones as substrings; ordinary words that would be caught are in `FINE`. English, Tanglish variants, caste and body-shaming terms, in **`src/server/chatWords.ts`**, never in the client bundle. A refusal never echoes the word |
| Pacing | One message per 3 s; the same text twice is refused |
| Mute / hide | One tap on any player's card: hides their notes, bubbles, phrases and invites; their name tag dims; kept on the device. The body stays (collisions stay consistent) |
| Report | One tap. The note is hidden at once; a sender reported by **2 different devices** is blocked |
| Quota | In Postgres, in one locked transaction. Identity is `sha256(device secret)`, 24 random bytes in localStorage never shared (the hype voter id is public: it travels in every hype book). Backstop: a hashed-IP daily cap of 40 (campus Wi-Fi and carrier NAT share IPs). Without a login a determined person can still get a few more: fine for a demo |
| Retention | Notes deleted after 7 days (`pg_cron`); quota counters stay |
| Kill switch | `app_config.chat.enabled`, read on every send |

### Bandwidth and presence
Positions stay on PeerJS exactly as now. **Supabase Realtime is not used** (0 connections). A note is about 100 bytes on PeerJS, at most 5
per player: no TURN impact. An old tab acting as hub drops `note` messages until it reloads.

## 4. Files

```
src/core/chat/chatShape.ts     pure, client + server + verify: length, characters, links, phone, handles
src/core/chat/chatClient.ts    the client: /api/config, the device secret, notes left, threads, send, read, report, mute
src/ui/chat/ChatSheet.tsx      the sheet: thread, 60-letter line, five dots, the lock card's full-chat vote
src/server/chatWords.ts        server + verify only: the word list and matcher (never imported under src/ui or src/core)
src/server/supabase.ts         rpc(env, name, args): fetch, timeout, apikey header
functions/api/config.ts        GET: whitelisted config, kept 60 s
functions/api/chat/send.ts     POST { key, name, dept, text } -> { ok, id, left } | { ok: false, why }
functions/api/chat/msg.ts      GET ?id= -> { ok, name, dept, body }
functions/api/chat/report.ts   POST { key, id, reason } -> { ok }
supabase/001_chat.sql          the schema to paste (section 5)
src/core/data/visits.ts        the visit counter's client: POST once a browser session, GET on a refresh, our hosts only
functions/api/visits.ts        POST -> { visits } (counts, on mvit-world.pages.dev only; Preview reads), GET -> { visits }; { visits: null } when off
supabase/003_visits.sql        site_stats, seeded at 100 once; increment_visit() and visit_count() (security definer)
```
Each endpoint: the Origin check of `turn.ts`, a 1 KB body limit, `CF-Connecting-IP` for the IP hash.

Verify: the filter (leetspeak, spaced letters, links, phones, handles, no false positives on a list of ordinary words), `full-chat` in
`VOTE_CARDS`, the hub's addressee-only relay and UUID check, every endpoint `off` without env and 403 for a foreign Origin, no
`supabase.co`, `sb_` key or word list in `dist/`, 0 new draw calls.

## 5. SQL

The schema to paste into the Supabase SQL Editor is **`supabase/001_chat.sql`** (written with the build; chat ships with
`enabled: false`, so pasting it early is harmless). Tables: `app_config`, `chat_devices`, `chat_ip_days`, `chat_messages`,
`chat_reports`, `chat_funnel` (steps `sent` and `capped`, written by `chat_send`); functions `app_config_read`, `chat_send`, `chat_read`,
`chat_report` (security invoker, `search_path = ''`,
`EXECUTE` for `service_role` only); a `pg_cron` retention job at 03:00 IST. Demand dashboard:
`select step, count(*) from public.chat_funnel group by step;`

## 6. Decisions (locked 2026-12-20)

1. **Timing:** ship the demo chat as soon as it is built, right after the Santa Sleigh, before New Year. New Year is not trimmed. The
   `app_config.chat.enabled` switch is the answer if NYE midnight needs a pause.
2. **Who sees a note:** the addressee only.
3. **Quota:** 5 per device for the whole demo, with the 40-a-day hashed-IP backstop.
4. **Script and words:** Latin letters (Tanglish) plus a small curated emoji set; 7-day retention. **The user reviews
   `src/server/chatWords.ts` before setting `enabled: true`.**

## 7. Build order

| When | Work |
|---|---|
| Dec 20-21 | Santa Sleigh Ride (Appendix A of `NEW_YEAR_PLAN.md`), deployed |
| Right after | Supabase Ops (`/api/config`) and the demo chat, deployed with chat off; the user pastes the SQL, reviews the word list, flips it on |
| Dec 24-26 | Sleigh live; fixes only |
| Dec 26-30 | New Year as planned (0 draw calls), optional lantern counter |
| January | Department War, Campus Pass, analytics, Selfie Wall |
