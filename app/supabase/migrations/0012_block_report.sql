-- Block and report (phase 4, built first; the owner's choices and approved drawing, 2026-11-30). Blocks and reports are
-- reached only through these functions. A report is one of four reasons plus an optional note only the owner reads.
-- The owner sees how many different skaters reported and why, never who. Closing pauses an account at once (nothing in
-- it works); unless reopened it is deleted after 30 days. "Seems under 13" can be deleted at once.

-- ---------- a paused account stops everywhere ----------

alter table public.profiles add column closed_at timestamptz;

-- Every account table's "ready" rule calls this, so a paused account can read or change nothing, at once.
create or replace function public.account_ready()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.passed_two_step() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.closed_at is null);
$$;

-- ---------- tables ----------

create table public.blocks (
  user_id uuid not null references auth.users on delete cascade,
  blocked uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, blocked),
  check (user_id <> blocked)
);

-- Open reports only: settling them (dismiss, reopen) deletes them, notes and all. One per reporter and account, so the
-- same skater counts once; a second report replaces the first.
create table public.account_reports (
  reporter uuid not null references auth.users on delete cascade,
  reported uuid not null references auth.users on delete cascade,
  reason text not null check (reason in ('under-13', 'unkind', 'pretending', 'other')),
  note text check (char_length(note) <= 200),
  at timestamptz not null default now(),
  primary key (reporter, reported),
  check (reporter <> reported)
);
create index account_reports_reported on public.account_reports (reported);

-- How many blocks and reports a skater sent each day (Pacific), for the daily limits.
create table public.safety_tries (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  kind text not null check (kind in ('block', 'report')),
  n integer not null default 0,
  primary key (user_id, day, kind)
);

-- What the owner did, kept for the record (username as it was, never who reported).
create table public.owner_actions (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  action text not null check (action in ('paused', 'reopened', 'dismissed', 'deleted, under 13', 'deleted after 30 days')),
  username text not null check (char_length(username) <= 20)
);

alter table public.blocks enable row level security;
alter table public.account_reports enable row level security;
alter table public.safety_tries enable row level security;
alter table public.owner_actions enable row level security;
revoke all on public.blocks, public.account_reports, public.safety_tries, public.owner_actions from public, anon, authenticated;

-- ---------- helpers ----------

-- One more try of a kind today, or false when the day's limit is reached.
create function public.safety_try(p_kind text, p_limit integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  v integer;
begin
  insert into public.safety_tries (user_id, day, kind, n) values (auth.uid(), today, p_kind, 1)
  on conflict (user_id, day, kind) do update set n = public.safety_tries.n + 1
  returning n into v;
  delete from public.safety_tries t where t.user_id = auth.uid() and t.day < today - 2;
  return v <= p_limit;
end;
$$;

-- The account behind a username, or null. Only for these functions: never answers a skater directly.
create function public.account_of(p_username text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p where p.username = lower(trim(left(coalesce(p_username, ''), 40)));
$$;

-- For the features that show one skater to another (friends, clubs, the map): true when either has blocked the other.
-- Only server functions call it, so nobody can ask it about two accounts directly.
create function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.blocks k where (k.user_id = a and k.blocked = b) or (k.user_id = b and k.blocked = a));
$$;

create function public.owner_check()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.am_i_owner() then
    raise exception 'Only the owner can do that.' using errcode = '42501';
  end if;
end;
$$;

-- ---------- for skaters ----------

-- Always the same answer, whether or not the name exists, so trying names tells a stranger nothing.
create function public.block_user(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  if not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if not public.safety_try('block', 30) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  target := public.account_of(p_username);
  if target is not null and target <> auth.uid() then
    insert into public.blocks (user_id, blocked) values (auth.uid(), target) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.unblock_user(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  delete from public.blocks k where k.user_id = auth.uid() and k.blocked = public.account_of(p_username);
  return jsonb_build_object('ok', true);
end;
$$;

-- Your own blocks, newest first: the only list of blocks anywhere.
create function public.my_blocks()
returns table (username text, avatar_colour text, at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  return query
    select p.username, p.avatar_colour, k.at
    from public.blocks k join public.profiles p on p.id = k.blocked
    where k.user_id = auth.uid()
    order by k.at desc
    limit 500;
end;
$$;

create function public.report_account(p_username text, p_reason text, p_note text default null, p_block boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  v_note text := nullif(trim(regexp_replace(left(coalesce(p_note, ''), 400), '[[:cntrl:]]+', ' ', 'g')), '');
begin
  if not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if coalesce(p_reason, '') not in ('under-13', 'unkind', 'pretending', 'other') then
    return jsonb_build_object('ok', false, 'why', 'reason');
  end if;
  if char_length(coalesce(v_note, '')) > 200 then
    return jsonb_build_object('ok', false, 'why', 'note');
  end if;
  if not public.safety_try('report', 10) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  target := public.account_of(p_username);
  if target is not null and target <> auth.uid() then
    insert into public.account_reports (reporter, reported, reason, note) values (auth.uid(), target, p_reason, v_note)
    on conflict (reporter, reported) do update set reason = excluded.reason, note = excluded.note, at = now();
    if coalesce(p_block, true) then
      insert into public.blocks (user_id, blocked) values (auth.uid(), target) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- for the owner ----------

-- Every account with open reports, and every paused one: 3 or more different skaters first, then the newest. Reasons
-- as counts and notes as text; never who reported.
create function public.review_reports()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.owner_check();
  return jsonb_build_object(
    'accounts', coalesce((
      select jsonb_agg(a order by (a ->> 'skaters')::int >= 3 desc, a ->> 'newest' desc nulls last)
      from (
        select jsonb_build_object(
          -- Times, not dates: the page shows them on the phone's own calendar (a date here would be UTC's).
          'username', p.username, 'age_band', p.age_band, 'since', p.created_at, 'colour', p.avatar_colour,
          'paused', p.closed_at, 'deleted_on', p.closed_at + interval '30 days',
          'skaters', (select count(*) from public.account_reports r where r.reported = p.id),
          'reasons', coalesce((select jsonb_object_agg(x.reason, x.n) from (select r.reason, count(*) n from public.account_reports r where r.reported = p.id group by r.reason) x), '{}'::jsonb),
          'notes', coalesce((select jsonb_agg(r.note order by r.at desc) from public.account_reports r where r.reported = p.id and r.note is not null), '[]'::jsonb),
          'first', (select min(r.at) from public.account_reports r where r.reported = p.id),
          'newest', (select max(r.at) from public.account_reports r where r.reported = p.id)) a
        from public.profiles p
        where p.closed_at is not null or exists (select 1 from public.account_reports r where r.reported = p.id)
        limit 200) s), '[]'::jsonb),
    'done', coalesce((select jsonb_agg(jsonb_build_object('at', o.at, 'action', o.action, 'username', o.username) order by o.at desc)
                      from (select * from public.owner_actions order by at desc limit 50) o), '[]'::jsonb));
end;
$$;

create function public.close_account(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  perform public.owner_check();
  target := public.account_of(p_username);
  if target is null or target = auth.uid() then
    return jsonb_build_object('ok', false);
  end if;
  update public.profiles set closed_at = now() where id = target and closed_at is null;
  if found then
    insert into public.owner_actions (action, username) select 'paused', p.username from public.profiles p where p.id = target;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.reopen_account(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  perform public.owner_check();
  target := public.account_of(p_username);
  update public.profiles set closed_at = null where id = target and closed_at is not null;
  if found then
    delete from public.account_reports r where r.reported = target;
    insert into public.owner_actions (action, username) select 'reopened', p.username from public.profiles p where p.id = target;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.dismiss_reports(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  perform public.owner_check();
  target := public.account_of(p_username);
  delete from public.account_reports r where r.reported = target;
  if found then
    insert into public.owner_actions (action, username) select 'dismissed', p.username from public.profiles p where p.id = target;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Only for an account someone reported as seeming under 13: deleted at once, everything with it.
create function public.delete_under_13(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  v_name text;
begin
  perform public.owner_check();
  target := public.account_of(p_username);
  if target is null or target = auth.uid()
     or not exists (select 1 from public.account_reports r where r.reported = target and r.reason = 'under-13') then
    return jsonb_build_object('ok', false);
  end if;
  select p.username into v_name from public.profiles p where p.id = target;
  delete from auth.users where id = target;
  insert into public.owner_actions (action, username) values ('deleted, under 13', v_name);
  return jsonb_build_object('ok', true);
end;
$$;

-- Once a day: accounts paused more than 30 days ago are deleted, everything with them.
create function public.forget_closed()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in select p.id, p.username from public.profiles p where p.closed_at < now() - interval '30 days' loop
    delete from auth.users where id = r.id;
    insert into public.owner_actions (action, username) values ('deleted after 30 days', r.username);
    n := n + 1;
  end loop;
  delete from public.owner_actions where at < now() - interval '2 years';
  return n;
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.safety_try(text, integer), public.account_of(text), public.is_blocked_between(uuid, uuid),
  public.owner_check(), public.forget_closed() from public, anon, authenticated;
revoke execute on function public.block_user(text), public.unblock_user(text), public.my_blocks(),
  public.report_account(text, text, text, boolean), public.review_reports(), public.close_account(text),
  public.reopen_account(text), public.dismiss_reports(text), public.delete_under_13(text) from public, anon;
grant execute on function public.block_user(text), public.unblock_user(text), public.my_blocks(),
  public.report_account(text, text, text, boolean), public.review_reports(), public.close_account(text),
  public.reopen_account(text), public.dismiss_reports(text), public.delete_under_13(text) to authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
      execute $cron$select cron.schedule('forget-closed', '41 9 * * *', 'select public.forget_closed()')$cron$;
    exception when others then
      raise warning 'Deleting paused accounts after 30 days could not be scheduled (%). Switch on pg_cron (Integrations, Cron) and run this file''s last block again.', sqlerrm;
    end;
  end if;
end;
$$;
