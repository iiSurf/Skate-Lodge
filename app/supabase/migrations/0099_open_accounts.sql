-- Anyone 13 and over can make an account without a club's code (the owner, 2026-12-28: "Yes, no code needed"). It takes the robot
-- check Start a club uses, and a ticket of its own kind, with its own off switch and its own most for a day. The plan and "What
-- could a stranger do with this?" are in ACCOUNTS.md. Run after 0098, before the new pages. Safe while the old pages are live, and
-- safe to run twice.

insert into public.kill_switches (name, enabled) values ('open_accounts', true) on conflict (name) do nothing;

-- What a ticket was given for: starting a club (0058), or an account on its own.
alter table public.start_tickets add column if not exists kind text not null default 'club';
alter table public.start_tickets drop constraint if exists start_tickets_kind_check;
alter table public.start_tickets add constraint start_tickets_kind_check check (kind in ('club', 'account'));

-- As in 0058, for either kind. Left out, it's for a club, as the old server asks. Each kind has its own 300 a day, so neither can use up
-- the other's.
drop function if exists public.make_start_ticket();
create or replace function public.make_start_ticket(p_kind text default 'club')
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if p_kind is null or p_kind not in ('club', 'account') or not coalesce((select k.enabled from public.kill_switches k
      where k.name = case p_kind when 'club' then 'club_starts' else 'open_accounts' end), false) then
    return null;
  end if;
  perform pg_advisory_xact_lock(580058);
  delete from public.start_tickets t where t.made_at < now() - interval '1 day';
  if (select count(*) from public.start_tickets t where t.kind = p_kind) >= 300 then
    return null;
  end if;
  v_code := upper(replace(gen_random_uuid()::text, '-', ''));
  insert into public.start_tickets (code, kind) values (v_code, p_kind);
  return v_code;
end;
$$;
revoke execute on function public.make_start_ticket(text) from public, anon, authenticated;
grant execute on function public.make_start_ticket(text) to service_role;

-- As in 0058, and each kind of ticket stops with its own switch.
create or replace function public.on_new_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(coalesce(new.raw_user_meta_data ->> 'invite', ''));
begin
  -- Only email accounts. (to_jsonb reads is_anonymous where Supabase has it, and finds nothing in CI's stand-in.)
  if coalesce(new.email, '') = '' or coalesce((to_jsonb(new) ->> 'is_anonymous')::boolean, false) then
    raise exception 'Skate Lodge accounts need an email.' using errcode = 'P0001';
  end if;
  if not public.signups_open() then
    perform 1 from public.invites i
      where i.code = v_code and i.email = lower(new.email) and i.used_at is null and i.expires_at > now()
      for update;
    if found then
      update public.invites set used_at = now(), used_by = new.id
        where invites.code = v_code and invites.email = lower(new.email) and invites.used_at is null;
    elsif v_code ~ '^[0-9A-F]{32}$' then
      update public.start_tickets t set used_at = now() where t.code = v_code and t.used_at is null and t.made_at > now() - interval '1 hour'
        and exists (select 1 from public.kill_switches k where k.name = case t.kind when 'club' then 'club_starts' else 'open_accounts' end and k.enabled);
      if not found then
        raise exception 'Sign up isn''t open yet, and this invite doesn''t match.' using errcode = 'P0001';
      end if;
    elsif not public.club_code_opens(v_code, new.id) then
      raise exception 'Sign up isn''t open yet, and this invite doesn''t match.' using errcode = 'P0001';
    end if;
  end if;
  -- The profile (username and age answer) is made later, by the skater, after two-step sign-in: create_my_profile.
  return new;
end;
$$;
