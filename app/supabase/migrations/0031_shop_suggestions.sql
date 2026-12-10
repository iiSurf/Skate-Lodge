-- Skate shops: suggestions from skaters (the owner, 2026-12-09: page E, "Skaters can suggest a shop, and it shows once
-- someone else confirms it"; the plan in LOG.md, "Yes, build it").
--
-- The shops the app lists itself are entered by hand from each shop's own site, after reading its terms, and live in
-- the page (js/shops/list.js). This is only what skaters add. A suggestion is made of choices and short fields the
-- database checks: a name, a rink from the list, whether it is inside that rink or a shop of its own near it, what it
-- does, and an https link to its own site if it has one. There is nowhere to type an address, a phone number or an
-- email: a skate tech without a shop is listed by the rink where they take skates, never by where they live.
--
-- It goes live only once a second skater with that rink's stamp (or a coach or club admin) confirms it, like a schedule
-- change (0017). "This is wrong" turns a waiting one down; a live one is hidden at once by a coach or club admin, or after
-- 3 skaters with the stamp say so. Shops the app lists itself are hidden the same way, for the owner to look at again.
-- Who suggested or confirmed a shop is never shown to anyone.
--
-- The review of 2026-12-09 (a separate reviewer) tightened it: the app's own shops are kept here too (listed_shops), so
-- a report on one is checked against its real rink; a waiting suggestion is turned down by two skaters (or a coach),
-- and each answer counts toward the day's limit; suggestions left waiting 60 days drop off; names can't hold a street
-- address or characters that flip the text; a link's host must be a name, not numbers; and it all has an off switch.

insert into public.kill_switches (name, enabled, note)
values ('shop_suggestions', true, 'On: skaters with a stamp, coaches and admins may suggest, confirm and report skate shops, and confirmed ones show. Off: only the app''s own list shows, and no report hides anything.');

create function public.shops_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select k.enabled from public.kill_switches k where k.name = 'shop_suggestions'), false);
$$;

-- The shops the app lists itself (js/shops/list.js), by id and the rink each is at or near. A test keeps the two the same.
create table public.listed_shops (
  id text primary key check (id ~ '^l-[a-z0-9-]{1,40}$'),
  rink_id text not null references public.rinks on delete cascade
);
insert into public.listed_shops (id, rink_id) values
  ('l-kent-pro-shop', 'kent'),
  ('l-kraken-sharpening', 'kraken'),
  ('l-breakaway', 'olympicview'),
  ('l-play-it-again-lynnwood', 'lynnwood');
alter table public.listed_shops enable row level security;
revoke all on public.listed_shops from public, anon, authenticated;

create table public.shop_suggestions (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 60 and name !~ '[[:cntrl:]]'
    -- No characters that hide or flip the text around them.
    and name !~ '[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]'
    -- Not a street address: a number, then up to three words, then a kind of street.
    and name !~* '[0-9]+[a-z]?\s+([a-z.]+\s+){0,3}(st|street|ave|avenue|rd|road|blvd|boulevard|way|dr|drive|ln|lane|ct|court|pl|place|hwy|highway|pkwy|parkway|cir|circle|ter|terrace)\M'
    -- A name, not a way to reach someone: no links, emails or phone numbers.
    and name !~* '(https?:|www\.|\.com|\.net|\.org|@|[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9])'),
  rink_id text not null references public.rinks on delete cascade,
  at_rink boolean not null,
  services text[] not null check (cardinality(services) between 1 and 5
    and services <@ array['sharpening', 'fitting', 'heat_moulding', 'blade_mounting', 'while_you_skate']),
  site text check (site is null or (char_length(site) <= 200 and site ~ '^https://([a-z0-9-]+\.)+[a-z]{2,24}(/[A-Za-z0-9._~/-]*)?$')),
  status text not null default 'waiting' check (status in ('waiting', 'live', 'declined', 'wrong')),
  by_user uuid references auth.users on delete set null,
  confirmed_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  live_at timestamptz,
  ended_at timestamptz
);
create index shop_suggestions_rink on public.shop_suggestions (rink_id, status);
create index shop_suggestions_by on public.shop_suggestions (by_user, created_at desc);
-- The same name at the same rink is suggested once while it waits or is live.
create unique index shop_suggestions_one on public.shop_suggestions (rink_id, lower(name)) where status in ('waiting', 'live');

-- "This is wrong", one a skater a shop: a skater's suggestion ('s-<id>') or one the app lists ('l-<key>').
create table public.shop_reports (
  shop text not null check (shop ~ '^(s-[0-9]{1,18}|l-[a-z0-9-]{1,40})$'),
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (shop, user_id)
);

alter table public.shop_suggestions enable row level security;
alter table public.shop_reports enable row level security;
revoke all on public.shop_suggestions, public.shop_reports from public, anon, authenticated;

-- ---------- for anyone ----------

-- The live suggestions, and which of the app's own shops are hidden. Nothing about who. With the switch off, neither:
-- only the app's own list shows.
create function public.shops_live()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not public.shops_on() then jsonb_build_object('shops', '[]'::jsonb, 'hidden', '[]'::jsonb) else jsonb_build_object(
    'shops', coalesce((select jsonb_agg(jsonb_build_object('id', 's-' || s.id, 'name', s.name, 'rink', s.rink_id, 'atRink', s.at_rink,
      'services', to_jsonb(s.services), 'site', s.site) order by s.id)
      from public.shop_suggestions s where s.status = 'live'), '[]'::jsonb),
    'hidden', coalesce((select jsonb_agg(h.shop order by h.shop) from (
      select r.shop from public.shop_reports r join public.listed_shops l on l.id = r.shop group by r.shop having count(*) >= 3
      union
      select r.shop from public.shop_reports r join public.listed_shops l on l.id = r.shop where public.is_trusted(r.user_id)) h), '[]'::jsonb)) end;
$$;

-- ---------- for skaters ----------

-- Suggestions waiting at rinks where you may confirm, and your own. Yours say so, and can't be confirmed by you.
create function public.shops_waiting()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  if not public.shops_on() then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', 's-' || s.id, 'name', s.name, 'rink', s.rink_id, 'atRink', s.at_rink,
      'services', to_jsonb(s.services), 'site', s.site, 'mine', s.by_user = me) order by s.id)
    from public.shop_suggestions s
    where s.status = 'waiting' and s.created_at > now() - interval '60 days'
      and (s.by_user = me or public.may_change(me, s.rink_id))), '[]'::jsonb);
end;
$$;

-- Suggest a shop at or near a rink you have the stamp for. At most 5 a day, and 20 waiting at a rink.
create function public.suggest_shop(p_name text, p_rink text, p_at_rink boolean, p_services text[], p_site text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_site text := nullif(trim(coalesce(p_site, '')), '');
  v_id bigint;
begin
  perform public.ready_or_stop();
  if not public.shops_on() then
    return jsonb_build_object('ok', false, 'why', 'Shop suggestions are paused for now.');
  end if;
  if not exists (select 1 from public.rinks r where r.id = p_rink) then
    return jsonb_build_object('ok', false, 'why', 'Pick a rink from the list.');
  end if;
  if not public.may_change(me, p_rink) then
    return jsonb_build_object('ok', false, 'why', 'Check in at this rink first (its stamp in your passport), then you can suggest a shop near it.');
  end if;
  if (select count(*) from public.shop_suggestions s where s.by_user = me and s.created_at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  -- Suggestions nobody answered in 60 days drop off, so they don't fill the rink or hold a name.
  update public.shop_suggestions set status = 'declined', ended_at = now()
    where rink_id = p_rink and status = 'waiting' and created_at <= now() - interval '60 days';
  if (select count(*) from public.shop_suggestions s where s.rink_id = p_rink and s.status = 'waiting') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'This rink has a lot of suggestions waiting already. Try again once some are confirmed.');
  end if;
  if exists (select 1 from public.shop_suggestions s where s.rink_id = p_rink and lower(s.name) = lower(v_name) and s.status in ('waiting', 'live')) then
    return jsonb_build_object('ok', false, 'why', 'That shop is already listed or waiting at this rink.');
  end if;
  if exists (select 1 from public.blocked_words b where position(public.plain_key(b.word) in public.plain_key(v_name)) > 0) then
    return jsonb_build_object('ok', false, 'why', 'Try another name.');
  end if;
  begin
    insert into public.shop_suggestions (name, rink_id, at_rink, services, site, by_user)
      values (v_name, p_rink, coalesce(p_at_rink, true), (select coalesce(array_agg(distinct x order by x), '{}') from unnest(p_services) x), v_site, me)
      returning id into v_id;
  exception when check_violation or not_null_violation or invalid_text_representation then
    return jsonb_build_object('ok', false, 'why', 'Check the name (no links, emails, phone numbers or street addresses), what they do, and the link (https only).');
  end;
  return jsonb_build_object('ok', true, 'id', 's-' || v_id);
end;
$$;

-- "That's right": a second skater with the stamp (or a coach or club admin) puts it live.
create function public.confirm_shop(p_id text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.shop_suggestions;
begin
  perform public.ready_or_stop();
  if not public.shops_on() then
    return jsonb_build_object('ok', false, 'why', 'Shop suggestions are paused for now.');
  end if;
  if coalesce(p_id, '') !~ '^s-[0-9]{1,18}$' then
    return jsonb_build_object('ok', false, 'why', 'That suggestion isn''t waiting any more.');
  end if;
  select * into s from public.shop_suggestions x where x.id = substr(p_id, 3)::bigint for update;
  if s.id is null or s.status <> 'waiting' then
    return jsonb_build_object('ok', false, 'why', 'That suggestion isn''t waiting any more.');
  end if;
  if s.by_user = me then
    return jsonb_build_object('ok', false, 'why', 'Someone else has to confirm your suggestion.');
  end if;
  if not public.may_change(me, s.rink_id) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can confirm here.');
  end if;
  update public.shop_suggestions set status = 'live', confirmed_by = me, live_at = now() where id = s.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- "This is wrong". A waiting suggestion is turned down by a coach or club admin, or once 2 skaters with the stamp say so.
-- A live one, or one the app lists, is hidden at once by a coach or club admin, or after 3 skaters with the stamp say so.
-- The stamp is the one for the shop's own rink. Every answer counts toward 10 a day.
create function public.report_shop(p_id text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s public.shop_suggestions;
  n integer;
  v_rink text;
begin
  perform public.ready_or_stop();
  if not public.shops_on() then
    return jsonb_build_object('ok', false, 'why', 'Shop suggestions are paused for now.');
  end if;
  if coalesce(p_id, '') !~ '^(s-[0-9]{1,18}|l-[a-z0-9-]{1,40})$' then
    return jsonb_build_object('ok', false, 'why', 'That shop can''t be reported now.');
  end if;
  if (select count(*) from public.shop_reports r where r.user_id = me and r.at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  if p_id like 'l-%' then
    -- One the app lists: its rink is the one kept with it here, never one the caller names.
    select l.rink_id into v_rink from public.listed_shops l where l.id = p_id;
    if v_rink is null then
      return jsonb_build_object('ok', false, 'why', 'That shop can''t be reported now.');
    end if;
    if not public.may_change(me, v_rink) then
      return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can report a shop here.');
    end if;
    insert into public.shop_reports (shop, user_id) values (p_id, me) on conflict do nothing;
    return jsonb_build_object('ok', true, 'done', 'counted');
  end if;
  select * into s from public.shop_suggestions x where x.id = substr(p_id, 3)::bigint for update;
  if s.id is null or s.status not in ('waiting', 'live') then
    return jsonb_build_object('ok', false, 'why', 'That shop can''t be reported now.');
  end if;
  if s.by_user = me then
    -- Your own suggestion, taken back.
    update public.shop_suggestions set status = 'declined', ended_at = now() where id = s.id;
    return jsonb_build_object('ok', true, 'done', 'declined');
  end if;
  if not public.may_change(me, s.rink_id) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can report a shop here.');
  end if;
  insert into public.shop_reports (shop, user_id) values (p_id, me) on conflict do nothing;
  select count(*) into n from public.shop_reports r where r.shop = p_id;
  if s.status = 'waiting' then
    if public.is_trusted(me) or n >= 2 then
      update public.shop_suggestions set status = 'declined', ended_at = now() where id = s.id;
      return jsonb_build_object('ok', true, 'done', 'declined');
    end if;
    return jsonb_build_object('ok', true, 'done', 'counted');
  end if;
  if public.is_trusted(me) or n >= 3 then
    update public.shop_suggestions set status = 'wrong', ended_at = now() where id = s.id;
    return jsonb_build_object('ok', true, 'done', 'hidden');
  end if;
  return jsonb_build_object('ok', true, 'done', 'counted');
end;
$$;

revoke execute on function public.shops_on(), public.shops_live(), public.shops_waiting(), public.suggest_shop(text, text, boolean, text[], text),
  public.confirm_shop(text), public.report_shop(text) from public, anon, authenticated;
grant execute on function public.shops_live() to anon, authenticated;
grant execute on function public.shops_waiting(), public.suggest_shop(text, text, boolean, text[], text),
  public.confirm_shop(text), public.report_shop(text) to authenticated;
