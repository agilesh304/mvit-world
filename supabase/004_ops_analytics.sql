-- MVIT World on Supabase: what the owner's page at /ops counts (functions/api/telemetry.ts writes, functions/api/ops-stats.ts reads).
-- Paste the whole file into the Supabase SQL Editor and run it. It is safe to run again (idempotent): the table is created only if missing,
-- so a second run never loses a visit. (There is a 004_lanterns.sql too: the two have nothing to do with each other, run them in any order.)
--
-- Same posture as 001_chat.sql: only our Pages Functions, with the secret key (service role). RLS on with no policies, nothing granted to
-- anon or authenticated, every function's EXECUTE revoked from public, anon and authenticated. No name, message, email, IP or place is
-- stored: one row per visit, with two random ids the browser made up, how long, which places and activities (from fixed lists) and settings.
-- Rows older than 180 days are removed as new ones come in.

-- ---------------------------------------------------------------- table
create table if not exists public.campus_sessions (
  id uuid primary key,
  visitor_id uuid not null,
  started_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  ist_hour smallint not null check (ist_hour between 0 and 23),
  active_secs integer not null default 0 check (active_secs between 0 and 21600),
  zones text[] not null default '{}' check (cardinality(zones) <= 32),
  actions text[] not null default '{}' check (cardinality(actions) <= 32),
  device text not null check (device in ('mobile', 'desktop')),
  quality text not null check (quality in ('fast', 'full')),
  voice text not null check (voice in ('local', 'general')),
  entry text not null check (entry ~ '^[a-z]{2,12}$'),
  is_preview boolean not null default false
);
create index if not exists campus_sessions_when on public.campus_sessions (is_preview, started_at desc);
create index if not exists campus_sessions_old on public.campus_sessions (started_at);

alter table public.campus_sessions enable row level security;
revoke all on public.campus_sessions from anon, authenticated;
grant select, insert, update, delete on public.campus_sessions to service_role;

-- ---------------------------------------------------------------- functions (called by our Pages Functions as the service role)

-- a visit's report: its row made or brought up to date, in one atomic upsert. Seconds only grow, places and activities only add up, and only
-- the visitor who began a visit can go on with it. The hour is India's, by this clock, when the visit began
create or replace function public.campus_beat(
  p_id uuid, p_visitor uuid, p_secs integer, p_zones text[], p_actions text[], p_device text, p_quality text, p_voice text, p_entry text, p_preview boolean
)
returns boolean
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  insert into public.campus_sessions as s (id, visitor_id, ist_hour, active_secs, zones, actions, device, quality, voice, entry, is_preview)
  values (
    p_id, p_visitor, extract(hour from now() at time zone 'Asia/Kolkata')::smallint, least(21600, greatest(0, coalesce(p_secs, 0))),
    (coalesce(p_zones, '{}'))[1:32], (coalesce(p_actions, '{}'))[1:32], p_device, p_quality, p_voice, p_entry, coalesce(p_preview, false)
  )
  on conflict (id) do update set
    seen_at = now(),
    active_secs = greatest(s.active_secs, excluded.active_secs),
    zones = (array(select distinct z from unnest(s.zones || excluded.zones) z order by z))[1:32],
    actions = (array(select distinct a from unnest(s.actions || excluded.actions) a order by a))[1:32],
    quality = excluded.quality,
    voice = excluded.voice
  where s.visitor_id = excluded.visitor_id;
  -- now and then, a sweep of what is older than half a year
  if random() < 0.002 then
    delete from public.campus_sessions where started_at < now() - interval '180 days';
  end if;
  return true;
end;
$$;

-- everything /ops shows, counted here in one go: the last p_days days in India (today is the last of them), the live site's or the Previews'
create or replace function public.get_ops_summary(p_days integer default 7, p_preview boolean default false)
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  with v as materialized (
    select *
    from public.campus_sessions c
    where c.is_preview = p_preview
      and c.started_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') - make_interval(days => least(180, greatest(1, p_days)) - 1)) at time zone 'Asia/Kolkata'
  ),
  people as (select count(*) as n from v group by visitor_id),
  hours as (select h, (select count(*) from v where v.ist_hour = h) as n from generate_series(0, 23) h)
  select json_build_object(
    'sessions', (select count(*) from v),
    'visitors', (select count(*) from people),
    'repeat', (select count(*) from people where n >= 2),
    'median_secs', (select coalesce(percentile_cont(0.5) within group (order by active_secs), 0) from v),
    'deep', (select count(*) from v where active_secs >= 180),
    'hours', (select json_agg(n order by h) from hours),
    'times', json_build_array(
      (select count(*) from people where n = 1), (select count(*) from people where n = 2),
      (select count(*) from people where n between 3 and 4), (select count(*) from people where n >= 5)
    ),
    'zones', (select coalesce(json_object_agg(k, n), '{}') from (select z as k, count(*) as n from v, unnest(v.zones) z group by z) t),
    'actions', (select coalesce(json_object_agg(k, n), '{}') from (select a as k, count(*) as n from v, unnest(v.actions) a group by a) t),
    'entries', (select coalesce(json_object_agg(k, n), '{}') from (select entry as k, count(*) as n from v group by entry) t),
    'devices', (select coalesce(json_object_agg(k, n), '{}') from (select device as k, count(*) as n from v group by device) t),
    'qualities', (select coalesce(json_object_agg(k, n), '{}') from (select quality as k, count(*) as n from v group by quality) t),
    'voices', (select coalesce(json_object_agg(k, n), '{}') from (select voice as k, count(*) as n from v group by voice) t),
    'recent', (
      select coalesce(json_agg(r order by r.at desc), '[]')
      from (
        select left(md5(visitor_id::text), 6) as who, started_at as at, active_secs as secs, zones, actions, device, quality, voice, entry
        from v order by started_at desc limit 20
      ) r
    )
  );
$$;

revoke execute on function public.campus_beat(uuid, uuid, integer, text[], text[], text, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.get_ops_summary(integer, boolean) from public, anon, authenticated;
grant execute on function public.campus_beat(uuid, uuid, integer, text[], text[], text, text, text, text, boolean) to service_role;
grant execute on function public.get_ops_summary(integer, boolean) to service_role;
