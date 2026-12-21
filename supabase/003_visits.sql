-- MVIT World on Supabase: the campus visit counter (functions/api/visits.ts, the 👀 pill on the title screen).
-- Paste the whole file into the Supabase SQL Editor and run it. It is safe to run again (idempotent): the counter is seeded at 100 once
-- (ON CONFLICT DO NOTHING), so a second run never resets it.
--
-- Same posture as 001_chat.sql: only our Pages Functions, with the secret key (service role). RLS on with no policies, nothing granted to
-- anon or authenticated, every function's EXECUTE revoked from public, anon and authenticated. No IP, device or visitor is stored:
-- only one running total.

-- ---------------------------------------------------------------- table
create table if not exists public.site_stats (
  key text primary key,
  count bigint not null default 0 check (count >= 0),
  updated_at timestamptz not null default now()
);
-- 100 for the visitors before the counter existed; never lowered or reset by running this again
insert into public.site_stats (key, count) values ('campus_visits', 100) on conflict (key) do nothing;

alter table public.site_stats enable row level security;
revoke all on public.site_stats from anon, authenticated;
grant all on public.site_stats to service_role;

-- ---------------------------------------------------------------- functions (called by functions/api/visits.ts as the service role)

-- one more visit, in one atomic statement (concurrent calls never lose a count); returns the new total
create or replace function public.increment_visit()
returns bigint
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.site_stats as s (key, count) values ('campus_visits', 101)
  on conflict (key) do update set count = s.count + 1, updated_at = now()
  returning s.count;
$$;

-- the total, without counting (a refresh in the same tab)
create or replace function public.visit_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select count from public.site_stats where key = 'campus_visits'), 0);
$$;

revoke execute on function public.increment_visit() from public, anon, authenticated;
revoke execute on function public.visit_count() from public, anon, authenticated;
grant execute on function public.increment_visit() to service_role;
grant execute on function public.visit_count() to service_role;
