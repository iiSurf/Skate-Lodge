-- Names inside a club, and counting visits (the owner, 2026-12-23; design/club-names.jpg). 0063 is the birth date's.
--
-- A name is kept on the membership (or on the ask, while it waits) and nowhere else, so it goes when that row goes. Only
-- club_names() gives names out: to the club's members, first names only for members under 18 unless the reader is the
-- president or on the executive board. Every other function still answers with usernames.

-- ---------- a name ----------

alter table public.club_members add column name text check (char_length(name) between 1 and 40);
-- Told no, or removed: their name isn't kept.
alter table public.club_asks add column name text check (char_length(name) between 1 and 40), add check (no_at is null or name is null);

-- A name as it may be kept, or null when it can't be. Letters, spaces and a few marks: no digits, links, symbols or emoji.
-- Bad words are looked for as whole words, because real names hold them (Akshita, Nazir, Siriporn).
create function public.clean_name(p_name text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t text := left(coalesce(p_name, ''), 200);
begin
  if t ~ '[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]' then
    return null;
  end if;
  t := regexp_replace(t, '[\u00ad\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b\u2060-\u2064\u2800\u3164\ufeff\uffa0]', '', 'g');
  t := trim(regexp_replace(t, '[[:cntrl:][:space:]\u00a0\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+', ' ', 'g'));
  if char_length(t) not between 1 and 40 or regexp_replace(t, '[[:space:][:punct:]\u200c\u200d\u2010-\u2027]', '', 'g') = ''
     or t ~ '[0-9@#$%^&*_=+<>{}|\\/:;"!?~`\[\]]' or t ~ '[\u2030-\u2bff\u3001-\u303f\ufe00-\ufe0f\ufff0-\uffff\U0001f000-\U0001faff\U000e0000-\U000e007f]' or t ~ '[\u0300-\u036f]{3}' then
    return null;
  end if;
  if position('skatelodge' in public.plain_key(regexp_replace(normalize(t, NFKC), '[[:space:][:punct:]]', '', 'g'))) > 0 then
    return null;
  end if;
  if exists (select 1 from regexp_split_to_table(lower(normalize(t, NFKC)), '[[:space:][:punct:]]+') w cross join public.blocked_words b
      where public.plain_key(w) ~ ('^' || public.plain_key(b.word) || case when b.word = 'nigg' then '(a|ah|as|az|er|ers)' else '(t?y|t?er|t?ers|e?s|t?lng|t?ed|head|face|hole)?' end || '$')
        or (b.word in ('fuck', 'cunt', 'hitler') and position(public.plain_key(b.word) in public.plain_key(w)) > 0)) then
    return null;
  end if;
  return t;
end;
$$;

-- The names in a club, by username, for its members. Whole names go to their owner, the president and the board; everyone
-- else gets a member's first name while they are under 18. Someone hidden by a block, or paused, isn't in it. The president
-- also gets the names of those asking to join, which are read before letting anyone in.
create function public.club_names(p_club bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  mine text := public.my_role(p_club);
  whole boolean;
begin
  perform public.ready_or_stop();
  if mine is null then
    return jsonb_build_object('ok', false);
  end if;
  whole := mine = 'admin' or public.is_board(p_club);
  return jsonb_build_object('ok', true,
    'mine', (select m.name from public.club_members m where m.club_id = p_club and m.user_id = me),
    'names', coalesce((select jsonb_object_agg(p.username, case when whole or m.user_id = me or p.age_band = '18+' then m.name else split_part(m.name, ' ', 1) end)
      from public.club_members m join public.profiles p on p.id = m.user_id
      where m.club_id = p_club and m.name is not null and (m.user_id = me or (p.closed_at is null and ((mine = 'admin' and (m.board or m.purchaser)) or not public.is_blocked_between(me, m.user_id))))), '{}'::jsonb),
    'asks', case when mine = 'admin' then coalesce((select jsonb_object_agg(p.username, a.name)
      from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and a.name is not null and (public.is_adult(a.user_id) or public.club_open_young(p_club)) and not public.is_blocked_between(me, a.user_id)), '{}'::jsonb) end);
end;
$$;

-- My own name in a club I'm in, or have asked to join. The history says that a name changed, never what it was.
create function public.set_club_name(p_club bigint, p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v text := public.clean_name(p_name);
  old text;
begin
  perform public.ready_or_stop();
  -- The club first, as in every change to one.
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if not exists (select 1 from public.club_members m join public.clubs c on c.id = m.club_id and c.status = 'approved' where m.club_id = p_club and m.user_id = me) then
    return jsonb_build_object('ok', false);
  end if;
  if v is null then
    return jsonb_build_object('ok', false, 'why', 'name');
  end if;
  select m.name into old from public.club_members m where m.club_id = p_club and m.user_id = me;
  if old is not distinct from v then
    return jsonb_build_object('ok', true, 'name', v);
  end if;
  if not public.safety_try('name', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  update public.club_members m set name = v where m.club_id = p_club and m.user_id = me;
  if old is not null then
    perform public.club_log(p_club, 'changed their name in this club');
  end if;
  return jsonb_build_object('ok', true, 'name', v);
end;
$$;

-- ---------- joining, with a name ----------

-- As in 0058, with the name typed on the join page. A page from before sends none, and is asked for it in the club.
drop function public.use_club_link(text);
create function public.use_club_link(p_code text, p_name text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  l record;
  boss uuid;
  v text := public.clean_name(p_name);
  held boolean := exists (select 1 from public.club_code_accounts h where h.user_id = auth.uid() and h.code = upper(trim(coalesce(p_code, ''))));
begin
  perform public.ready_or_stop();
  if not public.safety_try('code', 40) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select k.club_id into l from public.club_links k where k.code = upper(trim(coalesce(p_code, '')));
  if found then
    perform 1 from public.clubs c where c.id = l.club_id for no key update;
  end if;
  select k.*, c.name into l from public.club_links k join public.clubs c on c.id = k.club_id and c.status = 'approved'
    where k.code = upper(trim(coalesce(p_code, ''))) and k.expires_at > now() and (k.used < k.most or held);
  if not found then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  select m.user_id into boss from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = l.club_id and m.role = 'admin';
  if boss is null or public.is_blocked_between(me, boss) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  if public.my_role(l.club_id) is not null then
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', true);
  end if;
  if not public.is_adult(me) and not public.club_open_young(l.club_id) then
    return jsonb_build_object('ok', false, 'why', 'young');
  end if;
  if p_name is not null and v is null then
    return jsonb_build_object('ok', false, 'why', 'name');
  end if;
  -- Asked already, or told no: the same answer, and nothing changes but the name of one still waiting.
  if exists (select 1 from public.club_asks a where a.club_id = l.club_id and a.user_id = me) then
    update public.club_asks a set name = v where a.club_id = l.club_id and a.user_id = me and a.no_at is null and v is not null;
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', false);
  end if;
  -- An account this code opened was counted then, and its place was kept.
  if held then
    delete from public.club_code_accounts h where h.user_id = me;
  else
    update public.club_links k set used = k.used + 1 where k.club_id = l.club_id;
  end if;
  if l.ask then
    insert into public.club_asks (club_id, user_id, name) values (l.club_id, me, v);
    return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', false);
  end if;
  insert into public.club_members (club_id, user_id, role, name) values (l.club_id, me, 'skater', v);
  perform public.club_log(l.club_id, 'joined with the link');
  return jsonb_build_object('ok', true, 'id', l.club_id, 'club', l.name, 'joined', true);
end;
$$;

-- As in 0058, and the name comes along; someone told no has theirs deleted.
create or replace function public.decide_asks(p_club bigint, p_yes text[] default '{}', p_no text[] default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_in text[];
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' then
    return jsonb_build_object('ok', false);
  end if;
  with ok as (select a.user_id, a.name, p.username from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and p.username = any (p_yes) and p.username <> all (coalesce(p_no, '{}')) and not public.is_blocked_between(me, a.user_id)
        and (public.is_adult(a.user_id) or public.club_open_young(p_club))),
    ins as (insert into public.club_members (club_id, user_id, role, name) select p_club, ok.user_id, 'skater', ok.name from ok on conflict do nothing returning user_id)
  select array_agg(ok.username order by ok.username) into v_in from ok where ok.user_id in (select ins.user_id from ins);
  update public.club_asks a set no_at = now(), name = null from public.profiles p where p.id = a.user_id and a.club_id = p_club and a.no_at is null and p.username = any (p_no)
    and not public.is_blocked_between(me, a.user_id);
  if v_in is not null then
    perform public.club_log(p_club, 'let in ' || case when cardinality(v_in) > 1 then cardinality(v_in) || ' people: ' else '' end || array_to_string(v_in, ', '));
  end if;
  return jsonb_build_object('ok', true, 'n', coalesce(cardinality(v_in), 0));
end;
$$;

-- As in 0058, with my own name in each club: null when the club still has to ask me for one.
create or replace function public.my_clubs()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'role', m.role, 'title', m.title, 'my_name', m.name) order by c.name)
      from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid() and c.status = 'approved'), '[]'::jsonb),
    'paused', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'my_name', m.name) order by c.name) from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid() and c.status = 'paused'), '[]'::jsonb),
    'waiting', coalesce((select jsonb_agg(c.name order by c.name) from public.club_asks a join public.clubs c on c.id = a.club_id and c.status = 'approved'
      where a.user_id = auth.uid() and not a.removed), '[]'::jsonb),
    'asked', (select case when c.status in ('pending', 'declined') then jsonb_build_object('name', c.name, 'status', c.status) end
      from public.clubs c where c.asked_by = auth.uid() order by c.asked_at desc limit 1));
end;
$$;

-- ---------- counting visits ----------

-- How many, never who: a day, what was opened, and whether the device had an account signed in. No name, address or number
-- for a device is sent or kept. Only the server adds to it (api/visit.js), and nobody else can read it.
create table public.visit_counts (
  day date not null,
  what text not null check (what ~ '^[a-z]{1,12}(:[a-z]{1,12})?$'),
  account boolean not null,
  n integer not null default 1,
  primary key (day, what, account)
);
create table public.visit_pace (one boolean primary key default true check (one), minute timestamptz not null, n integer not null);
insert into public.visit_pace (minute, n) values (now(), 0);
alter table public.visit_counts enable row level security;
alter table public.visit_pace enable row level security;
revoke all on public.visit_counts, public.visit_pace from public, anon, authenticated;
insert into public.kill_switches (name, enabled) values ('visits', true) on conflict do nothing;

-- One device's opening: at most 600 a minute and 100,000 a day of any one thing, however many are sent.
create function public.count_visit(p_what text[], p_account boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  pace integer;
begin
  if not coalesce((select k.enabled from public.kill_switches k where k.name = 'visits'), false) or p_account is null or coalesce(cardinality(p_what), 0) not between 1 and 6 then
    return;
  end if;
  update public.visit_pace v set n = case when v.minute = date_trunc('minute', now()) then v.n + 1 else 1 end, minute = date_trunc('minute', now()) returning v.n into pace;
  if pace > 600 then
    return;
  end if;
  insert into public.visit_counts as c (day, what, account)
    select public.la_today(), w, p_account from (select distinct unnest(p_what) as w) x where w ~ '^[a-z]{1,12}(:[a-z]{1,12})?$' order by w
    on conflict (day, what, account) do update set n = c.n + 1 where c.n < 100000;
end;
$$;

-- ---------- who may call what ----------

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('clean_name', 'count_visit') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('club_names', 'set_club_name', 'use_club_link') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
grant execute on function public.count_visit(text[], boolean) to service_role;
