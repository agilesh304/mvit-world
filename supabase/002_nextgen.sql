-- MVIT World on Supabase: next-gen DRAFT (docs/NEXT_GEN_ROADMAP.md §5). Daily boards, Campus Snitch results, the Auditorium's notice.
-- Nothing shipped calls this yet. Paste it into the Supabase SQL Editor whenever you like: it is idempotent (safe to run again), adds only
-- empty tables, three functions and one config row with an empty notice, and changes nothing for players until an endpoint uses it.
--
-- Same posture as 001_chat.sql: only our Pages Functions, with the secret key (service role). RLS on with no policies, nothing granted to
-- anon or authenticated, every function's EXECUTE revoked from public, anon and authenticated. Devices are sha-256 hashes, never raw ids.

-- ---------------------------------------------------------------- config: the Auditorium's LED screen notice and Culturals calendar
insert into public.app_config (key, value) values ('hall', '{"notice": "", "events": []}'::jsonb) on conflict (key) do nothing;

-- ---------------------------------------------------------------- tables

-- one best score per device, game and IST day (the Hype Stage, the Super Over, Last Bench Dodge later)
create table if not exists public.board_scores (
  game text not null check (game in ('hype-stage', 'super-over', 'bench-dodge')),
  day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  device text not null check (device ~ '^[0-9a-f]{64}$'),
  dept text not null default '' check (char_length(dept) <= 12),
  score int not null check (score between 0 and 1000000),
  at timestamptz not null default now(),
  primary key (game, day, device)
);
create index if not exists board_scores_top on public.board_scores (game, day, score desc);

-- one row per finished Campus Snitch match, written by the room's host
create table if not exists public.snitch_matches (
  id uuid primary key default gen_random_uuid(),
  host text not null check (host ~ '^[0-9a-f]{64}$'),
  players int not null check (players between 3 and 16),
  snitch_won boolean not null,
  seconds int not null check (seconds between 0 and 7200),
  at timestamptz not null default now()
);
create index if not exists snitch_matches_at on public.snitch_matches (at);

alter table public.board_scores enable row level security;
alter table public.snitch_matches enable row level security;
revoke all on public.board_scores, public.snitch_matches from anon, authenticated;
grant all on public.board_scores, public.snitch_matches to service_role;

-- ---------------------------------------------------------------- functions (called by functions/api/* as the service role)

-- keep a device's best for today; the endpoint has already replayed the run through the pure rules
create or replace function public.board_submit(p_game text, p_device text, p_dept text, p_score int)
returns int
language sql
security invoker
set search_path = ''
as $$
  insert into public.board_scores (game, device, dept, score)
  values (p_game, p_device, left(coalesce(p_dept, ''), 12), p_score)
  on conflict (game, day, device) do update
    set score = greatest(public.board_scores.score, excluded.score), dept = excluded.dept, at = now()
  returning score;
$$;

-- today's (or a given day's) top scores, no device ids out
create or replace function public.board_top(p_game text, p_day date default null, p_limit int default 10)
returns table (dept text, score int)
language sql
stable
security invoker
set search_path = ''
as $$
  select b.dept, b.score
  from public.board_scores b
  where b.game = p_game and b.day = coalesce(p_day, (now() at time zone 'Asia/Kolkata')::date)
  order by b.score desc, b.at asc
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

create or replace function public.snitch_record(p_host text, p_players int, p_snitch_won boolean, p_seconds int)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  insert into public.snitch_matches (host, players, snitch_won, seconds)
  values (p_host, p_players, p_snitch_won, p_seconds)
  returning id;
$$;

revoke execute on function public.board_submit(text, text, text, int) from public, anon, authenticated;
revoke execute on function public.board_top(text, date, int) from public, anon, authenticated;
revoke execute on function public.snitch_record(text, int, boolean, int) from public, anon, authenticated;
grant execute on function public.board_submit(text, text, text, int) to service_role;
grant execute on function public.board_top(text, date, int) to service_role;
grant execute on function public.snitch_record(text, int, boolean, int) to service_role;
