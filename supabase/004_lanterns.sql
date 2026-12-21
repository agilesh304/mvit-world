-- MVIT World on Supabase: New Year's wish lanterns released (functions/api/lanterns.ts, the 🏮 pill on the Celebrate bar and the HAPPY NEW
-- YEAR card). Paste the whole file into the Supabase SQL Editor and run it. It is safe to run again (idempotent): the table is created only
-- if missing and nothing is seeded, so a second run never resets a count.
--
-- Same posture as 001_chat.sql and 003_visits.sql: only our Pages Functions, with the secret key (service role). RLS on with no policies,
-- nothing granted to anon or authenticated, every function's EXECUTE revoked from public, anon and authenticated. No IP, device, wish or
-- player is stored: only one running total per New Year (the year it begins: 2027 for Dec 31 2026 to Jan 1 2027).

-- ---------------------------------------------------------------- table
create table if not exists public.ny_lanterns (
  year integer primary key check (year between 2026 and 2100),
  released bigint not null default 0 check (released >= 0),
  updated_at timestamptz not null default now()
);

alter table public.ny_lanterns enable row level security;
revoke all on public.ny_lanterns from anon, authenticated;
grant all on public.ny_lanterns to service_role;

-- ---------------------------------------------------------------- functions (called by functions/api/lanterns.ts as the service role)

-- one more lantern for that New Year, in one atomic statement (concurrent calls never lose one); returns the new total, or null for a
-- year out of range
create or replace function public.release_lantern(p_year integer)
returns bigint
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.ny_lanterns as l (year, released)
  select p_year, 1 where p_year between 2026 and 2100
  on conflict (year) do update set released = l.released + 1, updated_at = now()
  returning l.released;
$$;

-- the total for that New Year, without counting (0 before the first)
create or replace function public.lantern_count(p_year integer)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select released from public.ny_lanterns where year = p_year), 0);
$$;

revoke execute on function public.release_lantern(integer) from public, anon, authenticated;
revoke execute on function public.lantern_count(integer) from public, anon, authenticated;
grant execute on function public.release_lantern(integer) to service_role;
grant execute on function public.lantern_count(integer) to service_role;
