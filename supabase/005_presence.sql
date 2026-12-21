-- MVIT World on Supabase: the true number on campus across PeerJS channels (functions/api/presence.ts, the 🟢 online pill).
-- Paste the whole file into the Supabase SQL Editor and run it. It is safe to run again (idempotent): the table is created only if missing
-- and nothing is seeded, so a second run never changes a count.
--
-- Same posture as 001_chat.sql, 003_visits.sql and 004_lanterns.sql: only our Pages Functions, with the secret key (service role). RLS on
-- with no policies, nothing granted to anon or authenticated, every function's EXECUTE revoked from public, anon and authenticated. The
-- functions run as their caller (SECURITY INVOKER): the service role, which holds the table's grants and bypasses RLS; nobody else can call
-- them. No IP, device, peer id or player is stored: one row per lane and channel (at most 8 rows ever), how many its hub counted and when.
-- Only each channel's hub writes, about every 45 s; a row not heard of for 100 s no longer counts.

-- ---------------------------------------------------------------- table
create table if not exists public.campus_presence (
  lane text not null check (lane in ('live', 'pv')),
  channel smallint not null check (channel between 0 and 3),
  players smallint not null check (players between 1 and 16),
  seen_at timestamptz not null default now(),
  primary key (lane, channel)
);

alter table public.campus_presence enable row level security;
revoke all on public.campus_presence from anon, authenticated;
grant select, insert, update on public.campus_presence to service_role;

-- ---------------------------------------------------------------- functions (called by functions/api/presence.ts as the service role)

-- the lane's total: every channel heard from in the last 100 s, summed; and how many channels that was
create or replace function public.presence_total(p_lane text)
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select json_build_object('total', coalesce(sum(c.players), 0), 'channels', count(*))
  from public.campus_presence c
  where c.lane = p_lane and c.seen_at > now() - interval '100 seconds';
$$;

-- a hub's beat: its channel's count, in one atomic upsert (out-of-range values write nothing); then the lane's total, as presence_total
create or replace function public.presence_beat(p_lane text, p_channel integer, p_players integer)
returns json
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if p_lane in ('live', 'pv') and p_channel between 0 and 3 and p_players between 1 and 16 then
    insert into public.campus_presence as c (lane, channel, players, seen_at)
    values (p_lane, p_channel, p_players, now())
    on conflict (lane, channel) do update set players = excluded.players, seen_at = excluded.seen_at;
  end if;
  return public.presence_total(p_lane);
end;
$$;

revoke execute on function public.presence_total(text) from public, anon, authenticated;
revoke execute on function public.presence_beat(text, integer, integer) from public, anon, authenticated;
grant execute on function public.presence_total(text) to service_role;
grant execute on function public.presence_beat(text, integer, integer) to service_role;
