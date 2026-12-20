-- MVIT World on Supabase: Campus Ops config and the 5-message demo chat (docs/SUPABASE_PLAN.md).
-- Paste the whole file into the Supabase SQL Editor and run it. It is safe to run again (idempotent), and chat starts OFF
-- (app_config.chat.enabled = false): nothing changes for players until you flip it (docs/HANDOFF.md has the steps).
--
-- Who can touch this: only our Pages Functions, with the secret key (service role). RLS is on with no policies, nothing is granted to
-- anon or authenticated, and every function's EXECUTE is revoked from public, anon and authenticated: the publishable key gets nothing.
-- No raw IP is stored (only a salted daily hash), no message outlives 7 days.

-- ---------------------------------------------------------------- tables
create table if not exists public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_config (key, value) values ('chat', '{"enabled": false}'::jsonb) on conflict (key) do nothing;

-- one row per device (sha-256 of a secret only that device holds): its quota, pacing, and whether reports blocked it
create table if not exists public.chat_devices (
  device text primary key check (device ~ '^[0-9a-f]{64}$'),
  sent int not null default 0,
  last_at timestamptz,
  last_body text,
  blocked boolean not null default false,
  created_at timestamptz not null default now()
);

-- the backstop: notes per (salted, hashed IP, IST day)
create table if not exists public.chat_ip_days (
  ip_day text primary key check (ip_day ~ '^[0-9a-f]{64}$'),
  day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  sent int not null default 0
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  device text not null references public.chat_devices (device) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  dept text not null default '' check (char_length(dept) <= 12),
  body text not null check (char_length(body) between 1 and 80),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_created_at on public.chat_messages (created_at);

create table if not exists public.chat_reports (
  message uuid not null references public.chat_messages (id) on delete cascade,
  reporter text not null check (reporter ~ '^[0-9a-f]{64}$'),
  sender text not null,
  reason text not null default 'other' check (reason in ('abuse', 'contact', 'spam', 'other')),
  created_at timestamptz not null default now(),
  primary key (message, reporter)
);
create index if not exists chat_reports_sender on public.chat_reports (sender);

-- demand: one row per device and step. Dashboard: select step, count(*) from public.chat_funnel group by step;
create table if not exists public.chat_funnel (
  device text not null,
  step text not null check (step in ('sent', 'capped')),
  at timestamptz not null default now(),
  primary key (device, step)
);

alter table public.app_config enable row level security;
alter table public.chat_devices enable row level security;
alter table public.chat_ip_days enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reports enable row level security;
alter table public.chat_funnel enable row level security;
revoke all on public.app_config, public.chat_devices, public.chat_ip_days, public.chat_messages, public.chat_reports, public.chat_funnel from anon, authenticated;
grant all on public.app_config, public.chat_devices, public.chat_ip_days, public.chat_messages, public.chat_reports, public.chat_funnel to service_role;

-- ---------------------------------------------------------------- functions (called by functions/api/* as the service role)

-- the whitelisted config the game reads (functions/api/config.ts whitelists again)
create or replace function public.app_config_read()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.app_config where key in ('chat', 'notice');
$$;

-- send a note: the switch, the device's block, quota (5), pacing (3 s), the same text twice, the IP backstop (40 a day), in one locked
-- transaction. The text was shaped and filtered by send.ts before it got here
create or replace function public.chat_send(p_device text, p_ip_day text, p_name text, p_dept text, p_body text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_on boolean;
  v_dev public.chat_devices%rowtype;
  v_ip int;
  v_id uuid;
begin
  select coalesce((value ->> 'enabled')::boolean, false) into v_on from public.app_config where key = 'chat';
  if not coalesce(v_on, false) then
    return jsonb_build_object('ok', false, 'why', 'off');
  end if;
  if p_device !~ '^[0-9a-f]{64}$' or p_ip_day !~ '^[0-9a-f]{64}$' or char_length(coalesce(p_body, '')) not between 1 and 80
     or char_length(coalesce(p_name, '')) not between 1 and 16 or char_length(coalesce(p_dept, '')) > 12 then
    return jsonb_build_object('ok', false, 'why', 'busy');
  end if;

  insert into public.chat_devices (device) values (p_device) on conflict (device) do nothing;
  select * into v_dev from public.chat_devices where device = p_device for update;
  if v_dev.blocked then
    return jsonb_build_object('ok', false, 'why', 'blocked');
  end if;
  if v_dev.sent >= 5 then
    insert into public.chat_funnel (device, step) values (p_device, 'capped') on conflict do nothing;
    return jsonb_build_object('ok', false, 'why', 'quota', 'left', 0);
  end if;
  if v_dev.last_at is not null and now() - v_dev.last_at < interval '3 seconds' then
    return jsonb_build_object('ok', false, 'why', 'fast', 'left', 5 - v_dev.sent);
  end if;
  if v_dev.last_body is not null and lower(v_dev.last_body) = lower(p_body) then
    return jsonb_build_object('ok', false, 'why', 'same', 'left', 5 - v_dev.sent);
  end if;

  insert into public.chat_ip_days (ip_day) values (p_ip_day) on conflict (ip_day) do nothing;
  select sent into v_ip from public.chat_ip_days where ip_day = p_ip_day for update;
  if v_ip >= 40 then
    return jsonb_build_object('ok', false, 'why', 'busy', 'left', 5 - v_dev.sent);
  end if;

  update public.chat_ip_days set sent = sent + 1 where ip_day = p_ip_day;
  update public.chat_devices set sent = sent + 1, last_at = now(), last_body = p_body where device = p_device;
  insert into public.chat_messages (device, name, dept, body) values (p_device, p_name, p_dept, p_body) returning id into v_id;
  insert into public.chat_funnel (device, step) values (p_device, 'sent') on conflict do nothing;
  if v_dev.sent + 1 >= 5 then
    insert into public.chat_funnel (device, step) values (p_device, 'capped') on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'left', 5 - (v_dev.sent + 1));
end;
$$;

-- read a note by its id (the addressee was handed the id over PeerJS): nothing if hidden, reported, blocked, or older than 7 days
create or replace function public.chat_read(p_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('name', m.name, 'dept', m.dept, 'body', m.body, 'at', m.created_at)
  from public.chat_messages m
  join public.chat_devices d on d.device = m.device
  where m.id = p_id and not m.hidden and not d.blocked and m.created_at > now() - interval '7 days';
$$;

-- report a note: hidden at once; a sender reported by two different devices is blocked
create or replace function public.chat_report(p_device text, p_id uuid, p_reason text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sender text;
  v_count int;
begin
  if p_device !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false);
  end if;
  select device into v_sender from public.chat_messages where id = p_id;
  if v_sender is null or v_sender = p_device then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.chat_reports (message, reporter, sender, reason)
  values (p_id, p_device, v_sender, case when p_reason in ('abuse', 'contact', 'spam') then p_reason else 'other' end)
  on conflict do nothing;
  update public.chat_messages set hidden = true where id = p_id;
  select count(distinct reporter) into v_count from public.chat_reports where sender = v_sender;
  if v_count >= 2 then
    update public.chat_devices set blocked = true where device = v_sender;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.app_config_read() from public, anon, authenticated;
revoke execute on function public.chat_send(text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.chat_read(uuid) from public, anon, authenticated;
revoke execute on function public.chat_report(text, uuid, text) from public, anon, authenticated;
grant execute on function public.app_config_read() to service_role;
grant execute on function public.chat_send(text, text, text, text, text) to service_role;
grant execute on function public.chat_read(uuid) to service_role;
grant execute on function public.chat_report(text, uuid, text) to service_role;

-- ---------------------------------------------------------------- retention: every day at 03:00 IST (21:30 UTC)
-- If this line errors, enable pg_cron first (Database, Extensions, pg_cron) and run this part again.
create extension if not exists pg_cron;
select cron.schedule(
  'mvit-chat-retention',
  '30 21 * * *',
  $$
    delete from public.chat_messages where created_at < now() - interval '7 days';
    delete from public.chat_ip_days where day < (now() at time zone 'Asia/Kolkata')::date - 2;
  $$
);
