# MVIT World: Next-Gen Roadmap

_Written 2026-12-21, after the overnight run on `preview` (HUD overhaul, realism pass, Auditorium + Hype Stage, Gully Cricket Super Over).
Read `AGENTS.md` and `docs/HANDOFF.md` first, as always. Nothing here is built yet unless it says so._

> **Polish pass (2026-12-21): both new games are parked** (`core/devFlags.ts`). The Auditorium interior opens only with `?play=hall`
> until it is rebuilt as a **spectator show**; on foot its doors keep their vote tease. The Super Over answers only with `?cricket=1`
> until its own **real 3D cricket** sprint (visible batter, bowler, bat and fielders). Ideas below that lean on either wait for those
> rebuilds.

> **Team notes (2026-12-21, New Year sprint):**
> - **Cricket:** the rebuild is its own dedicated 3D scene switch (like the classroom: lazy chunk, curtain, its own palette and budget),
>   with a visible batsman, bat, bowler and fielders, and stumps that fly when you are bowled. Not a 2D ball over the campus strip.
> - **Auditorium:** the rebuild is a **spectator live show**: animated 3D performers on the stage and a cheering crowd you sit in, a
>   show you watch together. Not a solo rhythm bar.
> - **Order:** New Year 2027 first (on Preview before Dec 30), then Daily Missions built only on *finished* activities (Tea Run, Pen Fight,
>   Oru Kal, PT Sir, the sleigh: never a parked game), and only then the Cricket and Auditorium rebuilds and Campus Snitch.

The rules every idea below keeps: **≤ 60 draw calls** on Full (new places are scene switches with their own budget, like the classroom
and the Auditorium), **Fast clearly lighter than Full**, **zero third-party browser requests** (Supabase only through our Pages Functions,
`docs/SUPABASE_PLAN.md` §1, Option A), **no typed text over PeerJS**, votes **additive only** on KV, and every new line in
`core/copy/dictionary.ts` in both voices.

## 0. Where we are

| Shipped on `preview` | What it gives the next phase |
|---|---|
| Classroom, Auditorium (scene switches, `hibernate: 'indoor'`) | A proven pattern for any new room: lazy chunk, curtain, `cameraShot`, ready-after-3-frames, own palette. The Auditorium costs 5 calls |
| Hype Stage (`core/auditorium/hypeRules.ts`) | A pure, seeded-per-day rhythm core: the same cues for everyone today, so a **daily leaderboard** is a small server step |
| Super Over (`core/activities/superOver/rules.ts`) | A pure, seeded cricket over with a 2D ball over the real strip (0 calls): ready for a human bowler |
| Rock Beach bus + `rock-beach` vote card | A demand signal for the first trip scene |
| Demo chat (Supabase `001_chat.sql`), `/api/config` | The server path, kill switches and the moderation posture for everything social below |

## 1. Campus Snitch (social deduction)

**Pitch.** "Who leaked the question paper?" 5-8 players on the campus channel. One or two are the **Snitch**; everyone else is a student
finishing errands before the exam bell (return a library book, fill the water can, get the HOD's signature). The Snitch quietly
sabotages: trips the Main Block's lights, hides an ID card, rings the bell early. A student who finds a "tipped-off" desk calls a
**meeting in the Auditorium** (scene switch: everyone seated, the stage is the meeting table, the LED screen shows the clues). Discuss
with **preset lines and reactions only** (the reaction bar's phrases, accusations as "I saw ___ near ___" built from menus: no typed text
over PeerJS), then vote. College-safe framing: no violence, a "suspended for a day" out, not an elimination.

**How it runs.**
- PeerJS, host-authoritative like Ground League's rooms (`league/squad.ts`): a lobby with a 4-digit code, the host deals roles from a
  seed and is the only one who knows them; guests get only their own role (addressed message, like `OFFER`).
- Tasks are existing places and activities (Tea Run's stops, the canteen counter, the campus board): no new geometry outdoors.
- Sabotage is state, not meshes: a dimmed palette uniform, a hidden prop flag, a toast. 0 draw calls.
- Meetings reuse `HallWorld` with a `meeting` mode: seated avatars use the instanced crowd (one call) tinted by each player's colour.
- Bots fill empty seats (Ground League's bot pattern) so a 3-player room still works.

**Supabase (free tier).** Only what must outlive a tab: room codes are PeerJS ids (no table needed); **results** for a weekly "best
detective" board, written by the host through `/api/snitch/result` (one row per match, `snitch_matches` in `002_nextgen.sql`). No
Realtime, 0 connections. Budget: a match is one row of ~200 bytes; thousands a month stay far inside 500 MB.

**Order.** (1) solo vs bots in the Main Block only; (2) PeerJS rooms; (3) results + weekly board.

## 2. Daily Missions and Story Quests

**Daily Missions** (local-first, seeded by the press day like the Hype Stage cues): three a day from the activities that exist (pass an
act on the Hype Stage, chase today's Super Over, a Tea Run under 35 s, read The MVIT Daily). They extend `data/dailyTasks.ts` (already
seeded and paid through `progressRules`), so coins stay under the existing daily limits. No server needed.

**Story Quests**: short chains told by the roster's students (`npcs/mockRoster`), one beat a day ("Divya lost her record note before the
viva: find it, then help her rehearse in the Auditorium"). Each beat is a spot plus a line in both voices plus a flag in progress; the
Support Story vote (`npc-stories`) decides whose story comes next. Optional later: Campus Pass (SUPABASE_PLAN §2 #5) backs the flags up.

## 3. Ground Games, Culturals Calendar, Rock Beach

- **Super Over, two players.** One bowls (picks kind, line and pace from three buttons; ~40 bytes over PeerJS), the other bats; the
  batter's client judges with the same pure `judge()`, the bowler's checks it (both have the seed). Then a **daily Super Over board**:
  the day's over is the same for everyone, so a server can replay a submitted list of swing times through `rules.ts` and accept only what
  the rules give (the Department War pattern, SUPABASE_PLAN §2 #3). Table: `board_scores`.
- **Lagori (Seven Stones)** as the next ground game: a stack of seven flat stones at the strip's far end (props chunk, 0 calls), a
  throw with the existing slingshot feel (`penFight/slingshot.ts`), then a rebuild-the-stack timer while bots chase. Solo first.
- **Culturals Calendar.** The Auditorium's LED screen and the door's sub-line read an `app_config` key `hall` (`{ notice, events: [{
  date, title }] }`, already whitelisted by nothing yet: add it to `functions/api/config.ts`'s whitelist). Dated events switch the Hype
  Stage's act list (Symposium week: Pitch only, double points). Edited in Supabase's Table Editor, no redeploy. Copy checked server-side
  against verify's word list, as for `chat`.
- **Rock Beach trip.** When the `rock-beach` card leads the trip votes, the bus becomes a scene switch to a promenade scene of its own
  (a new shell, like `indoor`): the sea wall, the Gandhi statue silhouette, the old lighthouse; a sunset palette; a photo mode moment.
  Its own draw-call budget (aim ≤ 20). Draft the layout from public-domain references offline; never fetch maps from the client.

## 4. New Year 2027

**Built on `preview` (New Year sprint, 2026-12-21)** from `docs/NEW_YEAR_PLAN.md` with its Section 9 choices locked: retire Jan 1 23:59
IST with Christmas; mini-shows every 15 minutes (Jan 1 at night only); the day's first wish lantern pays 10 Canteen Coins; the sleigh
stays parked as decor. Every effect is an instance of the Christmas fairy-lights mesh (0 new draw calls); the sky look tilts a standing
follow camera up while a show plays. The lantern counter is `/api/lanterns` + `supabase/004_lanterns.sql` (Production counts only).
See `AGENTS.md` (New Year) and `docs/HANDOFF.md`.

## 5. Supabase: tables and RPCs (for the Supabase MCP or the SQL Editor)

Posture for every table: RLS on with **no policies**, nothing granted to `anon` or `authenticated`, every function `security invoker`,
`search_path = ''`, `EXECUTE` revoked from `public, anon, authenticated` and granted to `service_role` only. The browser never talks to
`*.supabase.co`.

| From | Table | Purpose |
|---|---|---|
| `001_chat.sql` (live) | `app_config` | Kill switches and config (`chat`; `hall` added by 002) |
| `001_chat.sql` | `chat_devices`, `chat_ip_days`, `chat_messages`, `chat_reports`, `chat_funnel` | The demo chat |
| `002_nextgen.sql` (draft, not used by any code yet) | `board_scores` | Daily boards: game, IST day, device hash, dept, score; one best per device per game per day |
| `002_nextgen.sql` | `snitch_matches` | Campus Snitch results, written by a room's host |
| `003_visits.sql` (live) | `site_stats` | The visit counter (`/api/visits`) |
| `004_lanterns.sql` (ready, New Year) | `ny_lanterns` | Wish lanterns released per New Year (`/api/lanterns`, Production counts only) |

| RPC | From | Called by (future) |
|---|---|---|
| `app_config_read()` | 001 | `functions/api/config.ts` |
| `chat_send`, `chat_read`, `chat_report` | 001 | `functions/api/chat/*` |
| `board_submit(p_game, p_device, p_dept, p_score)` | 002 | `functions/api/board/submit.ts`, after replaying the run through the pure rules |
| `board_top(p_game, p_day, p_limit)` | 002 | `functions/api/board/top.ts`, edge-cached 30 s |
| `snitch_record(p_host, p_players, p_snitch_won, p_seconds)` | 002 | `functions/api/snitch/result.ts` |

`002_nextgen.sql` is idempotent and safe to paste early: it only adds empty tables, three functions and the `hall` config row (with an
empty notice), and changes nothing for players until an endpoint calls it.

## 6. Recommended order

1. New Year 2027 on Preview, checked on phones, then the normal Production path before Dec 30.
2. Daily Missions on *finished* activities only (no server; never the parked hall or Super Over).
3. The Super Over rebuilt as a 3D cricket scene switch, and the Auditorium as a spectator live show (team notes above).
4. Culturals Calendar via `app_config.hall` (small: one whitelist entry, the screen already paints from a struct).
5. Daily boards (`board_scores`) for the rebuilt games, then two-player cricket.
6. Campus Snitch, solo vs bots, then rooms.
7. Rock Beach trip scene when its card leads.
