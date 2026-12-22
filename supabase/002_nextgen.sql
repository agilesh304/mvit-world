-- MVIT World on Supabase: next-gen (docs/NEXT_GEN_ROADMAP.md §5). Daily boards, Campus Snitch results, the Auditorium's notice.
-- Paste it into the Supabase SQL Editor whenever you like: it is idempotent (safe to run again, also over an older run of this file), adds
-- only empty tables, functions and one config row with an empty notice. Last Bench Dodge's global scorecard (functions/api/board/*) uses
-- board_scores, board_rate, board_submit and board_top; until this file has run, those endpoints answer "no board" and the game hides it.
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
-- added for Last Bench Dodge's global board (safe over a table made by an older run of this file): the filtered display name, and how many
-- runs this device sent today (the daily rate)
alter table public.board_scores add column if not exists name text not null default '';
alter table public.board_scores add column if not exists tries int not null default 1;
do $$ begin
  alter table public.board_scores add constraint board_scores_name_len check (char_length(name) <= 16);
exception when duplicate_object then null; end $$;
create index if not exists board_scores_all on public.board_scores (game, score desc);

-- the daily rate per hashed IP (salted, with the day: never the IP itself), so one network cannot flood the board from many devices
create table if not exists public.board_rate (
  ip_day text primary key check (ip_day ~ '^[0-9a-f]{64}$'),
  day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  n int not null default 0
);
create index if not exists board_rate_day on public.board_rate (day);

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
alter table public.board_rate enable row level security;
revoke all on public.board_scores, public.snitch_matches, public.board_rate from anon, authenticated;
grant all on public.board_scores, public.snitch_matches, public.board_rate to service_role;

-- ---------------------------------------------------------------- functions (called by functions/api/* as the service role)

-- The first draft's board_submit(text, text, text, int) and board_top(text, date, int) never had a caller: they are dropped and made again
-- with the new arguments, so no second copy is ever left beside them
drop function if exists public.board_submit(text, text, text, int);
drop function if exists public.board_top(text, date, int);

-- keep a device's best for today, with its filtered name; the endpoint has already checked the run against the pure rules. At most 40 runs a
-- device and 300 an IP hash per IST day. Answers { ok, best, top } (top: this score is now the game's all-time #1) or { ok: false, why: 'rate' }
create or replace function public.board_submit(p_game text, p_device text, p_ip_day text, p_name text, p_dept text, p_score int)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_tries int;
  v_ip int;
  v_best int;
  v_top int;
begin
  select b.tries into v_tries from public.board_scores b where b.game = p_game and b.day = v_today and b.device = p_device for update;
  if coalesce(v_tries, 0) >= 40 then
    return jsonb_build_object('ok', false, 'why', 'rate');
  end if;
  delete from public.board_rate r where r.day < v_today - 1;
  insert into public.board_rate (ip_day, day, n) values (p_ip_day, v_today, 1)
  on conflict (ip_day) do update set n = public.board_rate.n + 1
  returning n into v_ip;
  if v_ip > 300 then
    return jsonb_build_object('ok', false, 'why', 'rate');
  end if;
  select max(b.score) into v_top from public.board_scores b where b.game = p_game;
  insert into public.board_scores (game, day, device, name, dept, score)
  values (p_game, v_today, p_device, left(coalesce(p_name, ''), 16), left(coalesce(p_dept, ''), 12), p_score)
  on conflict (game, day, device) do update
    set score = greatest(public.board_scores.score, excluded.score),
        name = excluded.name,
        dept = excluded.dept,
        tries = public.board_scores.tries + 1,
        at = case when excluded.score > public.board_scores.score then now() else public.board_scores.at end
  returning score into v_best;
  return jsonb_build_object('ok', true, 'best', v_best, 'top', p_score > coalesce(v_top, 0));
end;
$$;

-- the top scores, today (IST) or of all time (each device once, at its best), no device ids out
create or replace function public.board_top(p_game text, p_scope text default 'today', p_limit int default 10)
returns table (name text, dept text, score int)
language sql
stable
security invoker
set search_path = ''
as $$
  select x.name, x.dept, x.score
  from (
    select b.name, b.dept, b.score, b.at,
           row_number() over (partition by b.device order by b.score desc, b.at asc) as rn
    from public.board_scores b
    where b.game = p_game
      and (p_scope = 'all' or b.day = (now() at time zone 'Asia/Kolkata')::date)
  ) x
  where x.rn = 1
  order by x.score desc, x.at asc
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

revoke execute on function public.board_submit(text, text, text, text, text, int) from public, anon, authenticated;
revoke execute on function public.board_top(text, text, int) from public, anon, authenticated;
revoke execute on function public.snitch_record(text, int, boolean, int) from public, anon, authenticated;
grant execute on function public.board_submit(text, text, text, text, text, int) to service_role;
grant execute on function public.board_top(text, text, int) to service_role;
grant execute on function public.snitch_record(text, int, boolean, int) to service_role;
