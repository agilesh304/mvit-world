# The daily autopilot

The MVIT Daily, the Concept of the Day, the announcements and the seasons change by themselves: no deploy, no server to look after, nothing to
pay. If every part below is off or broken, the site still shows a whole edition and a whole concept for the day, from a bank it carries.

```
05:47 IST  GitHub Action ── scripts/daily-autopilot.mjs ──> Supabase (4 small tables) <── you, in the Table Editor on a phone
                 │ headlines: Hacker News, DEV                     │
                 └ concepts, editions: dailyBank.json              │ daily_read / campus_flags_read (service role, server only)
                                                                   v
           the browser ── /api/daily (15 min edge copy), /api/config (1 min) ── our own Pages Functions; nothing else is ever asked
```

## Switching it on (once)

1. **Supabase > SQL Editor:** paste the whole of `supabase/003_daily_autopilot.sql`, run it. Safe to run again.
2. **GitHub > the repository > Settings > Secrets and variables > Actions > New repository secret**, two of them:
   - `SUPABASE_URL`: `https://<project>.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase > Project Settings > API keys, the **secret** key (`sb_secret_...`; the old `service_role` key also works)
3. **The workflow must be on `main`.** GitHub runs schedules, and shows the "Run workflow" button, only for the default branch. After the merge:
   Actions > *Daily MVIT update* > Run workflow, once, and look at its log.

Cloudflare needs nothing new: the Pages project already has `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (docs/SUPABASE_PLAN.md).

## Posting from a phone

Supabase > Table Editor (the website works in a phone browser).

| To | Do |
|---|---|
| Post breaking news | `daily_editions` > open today's row > change `headline` (and `subhead`, `campus_note`) > Save. No row yet: Insert row, fill in only `headline` |
| Put your own concept on the wall | `daily_concepts`, the same: `title`, `subject`, `summary` |
| Pin an announcement | `campus_notices` > Insert row > `message`; `expires_on` is the last day it shows; untick `active` to take it down |
| Hold an event on or off | `campus_seasons` > `mode` = `on` / `off` / `auto`; `until_date` ends it by itself |

- A row you add or change becomes yours (`is_manual`), and the robot leaves it alone for good. To hand it back, untick `is_manual`.
- News shows within 15 minutes, seasons and the top line within a minute or two. A phone with the page open looks again every ten minutes.
- `tech_bytes` may be plain lines: `["First line", "Second line"]`. With a link: `[{"text": "...", "source": "DEV", "url": "https://..."}]`.
- Longest texts: headline 90, subhead 160, note 260, announcement 160, concept title 60, summary 240 (the wall shows three lines). Shorter reads better
  from across the courtyard: a headline of 45 letters or fewer fills the board on the stand.

## Where it shows

| Surface | What | Code |
|---|---|---|
| Newspaper stands (courtyard, APJ Space, canteen veranda) | the board over the rack: date, number, headline, NEW dot | `textures.ts` `setNewsFront`, the `news-stands` sheet |
| The MVIT Daily | four pages: front page, tech bytes, concept, back page (announcements, events, your campus in numbers, a tip, the poll) | `ui/daily/Newspaper.tsx`, `TodayCards.tsx`, `BackPage.tsx` |
| Classroom wall and its card | the TODAY pill first (one concept for everyone), then the six departments' own | `setClassScreen`, `ui/classroom/ClassroomOverlay.tsx` |
| Campus board by the canteen | one slip: the newest announcement, or the day's headline | `setBoardSlip` |
| Campus Board window | the announcements | `ui/CampusBoard.tsx` |
| Title screen, and a line on arrival | the newest announcement with `place` top or both | `core/net/siteConfig.ts` `topNotice` |
| The tree's fortunes | one fortune of the day, the rest shuffled by the date | `core/presence/chit.ts` |

Nothing here is a new mesh, texture or draw call: the sheets already on campus are painted again when the text changes.

The NEW dot is `localStorage` `mvit-daily-seen` / `mvit-concept-seen`: up until that day's paper or board has been opened on this device, and up
again if the headline or the concept changes later in the day.

## The parts

- **`src/core/data/dailyBank.json`**: 64 concepts (eight subjects taking turns), 32 editions, 17 for one date each (`on: 'MM-DD'`), 60 tech
  tips. Everything in it is true on any day: no dates, no invented events. Add at the end of a list; `npm run verify` holds the lengths.
- **`src/core/data/daily.ts`** (pure): the day in India (`istDate`, turns at midnight; the streak's press day still turns at 7:00), the bank's pick
  for a date, and the reading of anything that comes from outside (`packOf`, `readPack`): plain text, cut to length, https links only.
- **`functions/api/daily.ts`**: `GET /api/daily`. Kept 15 minutes per data centre and day (`X-Daily-Cache: HIT` or `MISS`); 1 minute when Supabase gave
  nothing. Always 200 with something whole. 403 for pages of other sites.
- **`functions/api/config.ts`**: the chat switch as before, plus `seasons` and `notice` (null when unknown: the game then leaves things as they are).
- **`src/core/data/dailyLive.ts`**: the bank at once, then `/api/daily`; again when the tab comes back, at most every ten minutes, and at midnight.
- **`scripts/daily-autopilot.mjs`**: no dependencies. Today and tomorrow each morning, so a late run never leaves a gap. Two Hacker News lines and one
  from DEV with their links, sifted (computing and science only; nothing abusive, violent, political or adult; no old, shouting or very long
  titles; nothing printed in the last week). The concept is the bank's for the date, or the next one not used for 62 days.
- **`.github/workflows/daily-mvit-update.yml`**: 00:17 UTC = 05:47 IST, off the round minutes, when GitHub's queue is longest. It may still start some minutes late. The daily write also keeps a free
  Supabase project from being paused for inactivity, and the last step keeps GitHub from switching the schedule off after 60 quiet days.

Try the robot without touching anything (no key needed):

```
node scripts/daily-autopilot.mjs --dry-run
node scripts/daily-autopilot.mjs --dry-run --offline --day=2026-12-31
```

On a Preview or this computer (not the live site), `?day=2026-12-31` shows the bank's page for a date (never asks `/api/daily`).

## Seasons

`src/seasons/calendar.ts`, in India's time, every year: Christmas December 1 to the end of December 29; **New Year December 30 00:00 to January 2
23:59**; **Pongal January 14 00:00 to January 17 23:59** (Bhogi to Kaanum Pongal). `campus_seasons`
holds any of them on or off whatever the date. Christmas held on during New Year's days keeps the tree, with New Year's party inside it.

`?newyear=1`, `&nycountdown=1`, `&nyshow=N`, `?season=newyear`, `?pongal=1` and `?season=pongal` work on Preview and local hosts only.

## If something looks wrong

| You see | It means |
|---|---|
| GitHub mails "Daily MVIT update failed" | open the run's log: it says what refused (a missing secret, the SQL not run). The site is showing its bank meanwhile |
| `X-Daily-Cache: MISS` every minute and `from: bank` in `/api/daily` | Supabase does not answer: paused, 003 not run, or the Pages secrets are missing |
| Your post does not show | `edition_date` is not today (India), or 15 minutes have not passed |
| A headline you do not like | change today's row; for good, add the word to `BLOCKED` in `scripts/daily-autopilot.mjs` |
