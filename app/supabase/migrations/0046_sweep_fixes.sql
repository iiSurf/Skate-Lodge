-- Fixes for the bugs the second-eyes sweep tests found (supabase/tests/sweep_*.sql, handed over 2026-12-13; LOG.md the
-- same day). Every change is a "create or replace" of a function already there, one new constraint list, three
-- triggers swapped for cheaper ones, and three helpers that only server functions may call. No table is added, no
-- right is widened, and nothing here is callable by anon.
--
--   07-a  "Download everything" (my_skate_extras) holds the schedule changes a skater suggested or confirmed and their
--         "this is wrong" calls, as the privacy page says. Never who else.
--   08-a  A session's change after its window is late whichever day it moves from or to (it was judged on the old day
--   08-d  only, so a far-future placeholder could be moved onto a closed day and earn). The same for Jump Lab.
--   08-b  A Fresh Ice day doubles that day's practice, not a new rink's stamp.
--   09-a  A request from a paused account can't be accepted.
--   10-a  The word check (cue cards, club names, clip notes, shop names) reads past marks, spaces between single
--         letters, hidden characters and look-alike letters; lines that flip the text or show nothing are refused.
--   10-b  A paused coach's homework and cue cards disappear from the student's page, as their name does.
--   11    Shop names: full-width digits and @, any web address, and hidden characters are caught; a link with an
--         "xn--" name is refused (the shop page couldn't draw it).
--   12    Undoing a cancel or a move never puts a session back on a time already on the list again.
--   17    Choosing a username: 20 tries a day.
--   18    A friend's profile: 25 looks a day. A coach's look at a student stays small. Requests waiting for you: the
--         latest 100. The rows-per-account limits are checked once a statement, not once a row.
--
-- Not changed here (LOG.md says why): one stamp holder turning down a waiting schedule suggestion (ice_fixes.sql
-- tests that it works, the sweep says it shouldn't: the owner decides); a limit on anonymous invite checks (the
-- database can't tell one visitor from another); the catalog sweep's reviewed lists, which predate 0044 and 0045.

-- ---------- the daily limits: two more kinds ----------

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check
  check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look'));

-- ---------- 10-a: the word check reads past separators and hidden characters ----------

-- True when a text holds a blocked word, read the way a person would read it: full-width and other look-alike letters
-- made plain (NFKC), hidden characters taken out, marks inside a word taken out where a piece of it is one or two
-- letters ("sl.ut", "s-l-u-t", "re.tard"), and a run of single letters read as one word ("s l u t"). Two longer words
-- joined by a mark stay apart, so a coach's "Axels/Lutz" is not read as holding a blocked word; nor are two words with
-- a space between them ("is lutz"). For server functions only.
create function public.has_blocked_word(p_text text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t text := lower(normalize(left(coalesce(p_text, ''), 2000), NFKC));
  word text;
  bits text[];
  i integer;
  joined text;
  run text := '';
  k text := '';
  tk text;
begin
  tk := public.plain_key(t);
  if exists (select 1 from public.blocked_words b where position(public.plain_key(b.word) in tk) > 0) then
    return true;
  end if;
  t := regexp_replace(t, '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]', '', 'g');
  foreach word in array regexp_split_to_array(trim(t), '[[:space:]]+') loop
    bits := array_remove(regexp_split_to_array(word, '[^[:alnum:]]+'), '');
    joined := coalesce(bits[1], '');
    for i in 2 .. coalesce(cardinality(bits), 0) loop
      joined := joined || case when char_length(bits[i - 1]) <= 2 or char_length(bits[i]) <= 2 then '' else ' ' end || bits[i];
    end loop;
    if char_length(joined) = 1 then
      run := run || joined;
    else
      k := k || ' ' || run || ' ' || joined;
      run := '';
    end if;
  end loop;
  k := public.plain_key(k || ' ' || run);
  return exists (select 1 from public.blocked_words b where position(public.plain_key(b.word) in k) > 0);
end;
$$;

-- A line of a cue card, a club's name, a note on a clip: characters that flip the text around them are refused,
-- zero-width ones are taken out, a line with nothing visible left is refused, and the word check is the one above.

create or replace function public.clean_line(p_text text, p_max integer)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t text := trim(regexp_replace(left(coalesce(p_text, ''), p_max * 2), '[[:cntrl:]]+', ' ', 'g'));
begin
  if t ~ '[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]' then
    return null;
  end if;
  t := trim(regexp_replace(t, '[\u00ad\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b\u2060-\u2064\u3164\ufeff\uffa0]', '', 'g'));
  if char_length(t) not between 1 and p_max or regexp_replace(t, '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0[:space:]\u2800\U000e0000-\U000e007f]', '', 'g') = '' then
    return null;
  end if;
  if public.has_blocked_word(t) then
    return null;
  end if;
  return t;
end;
$$;


-- ---------- 11: shop names read as a person reads them; links in plain letters ----------

create or replace function public.suggest_shop(p_name text, p_rink text, p_at_rink boolean, p_services text[], p_site text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  v_name text := regexp_replace(trim(left(coalesce(p_name, ''), 200)), '\s+', ' ', 'g'); -- cut before any check (the review)
  v_site text := nullif(trim(left(coalesce(p_site, ''), 300)), '');
  v_id bigint;
  -- The name as a person reads it: look-alike characters made plain, hidden ones out (sweep 11).
  v_key text := regexp_replace(normalize(v_name, NFKC), '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]', '', 'g');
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
  if exists (select 1 from public.shop_suggestions s where s.rink_id = p_rink and (lower(s.name) = lower(v_name) or lower(normalize(s.name, NFKC)) = lower(v_key)) and s.status in ('waiting', 'live')) then
    return jsonb_build_object('ok', false, 'why', 'That shop is already listed or waiting at this rink.');
  end if;
  if public.has_blocked_word(v_name) then
    return jsonb_build_object('ok', false, 'why', 'Try another name.');
  end if;
  -- The table's own check, read again on the plain form, with any web address (not only .com, .net and .org), and no
  -- hidden characters at all (sweep 11). A link's name must be in plain letters: an "xn--" name may not be a real one,
  -- and the shop page can't show it.
  if v_name ~ '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]'
     or v_key ~* '[0-9]+[a-z]?\s+([a-z.]+\s+){0,3}(st|street|ave|avenue|rd|road|blvd|boulevard|way|dr|drive|ln|lane|ct|court|pl|place|hwy|highway|pkwy|parkway|cir|circle|ter|terrace)\M'
     or v_key ~* '(https?:|www\.|@|[a-z0-9-]{2,}\.[a-z]{2,24}\M|[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9][^A-Za-z]{0,2}[0-9])'
     or v_site ~* '(//|\.)xn--' then
    return jsonb_build_object('ok', false, 'why', 'Check the name (no links, emails, phone numbers or street addresses), what they do, and the link (https only).');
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

-- A link already kept with an "xn--" name would stop the shop page drawing; it goes (the shop stays, without a link).
update public.shop_suggestions set site = null where site ~* '(//|\.)xn--';

-- ---------- 08-a, 08-d: a change after a window closed is late, whichever day it moves from or to ----------

create or replace function public.stamp_row_facts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  here boolean := false;
begin
  if tg_table_name = 'practice_sessions' then
    here := new.rink_id is not null and exists (
      select 1 from public.checkins c join public.rinks k on k.id = c.rink_id
      where c.user_id = new.user_id and c.rink_id = new.rink_id and public.rink_day(c.at, k.time_zone) = new.date
        and c.at >= now() - interval '4 hours'); -- (second look, 2026-12-05)
  end if;
  if tg_op = 'INSERT' then
    new.first_synced_at := now();
    if tg_table_name = 'practice_sessions' then new.checked_in := here; end if;
  else
    new.first_synced_at := old.first_synced_at;
    if tg_table_name = 'practice_sessions' then
      -- Worked out again only when the rink or the day changes; a session sent again unchanged keeps its flag.
      new.checked_in := case when (new.rink_id, new.date) is distinct from (old.rink_id, old.date) then here else old.checked_in end;
      -- A change to what earns, after the window: the session earns nothing from now on.
      if (new.minutes, new.date, new.rink_id) is distinct from (old.minutes, old.date, old.rink_id) and now() >= public.window_end(least(old.date, new.date)) then -- the earlier of the two days (sweep 08-a)
        insert into public.late_sessions (user_id, session_id) values (old.user_id, old.id) on conflict do nothing;
      end if;
    end if;
    -- A change to what a Jump Lab result earns, after its day's window: it earns nothing from now on (second look, 2026-12-05).
    if tg_table_name = 'jump_results' then
      if (new.jump, new.level, new.outcome, new.filmed_at) is distinct from (old.jump, old.level, old.outcome, old.filmed_at)
         and now() >= public.window_end(least(
               (coalesce(old.filmed_at, old.first_synced_at, old.saved_at) at time zone 'America/Los_Angeles')::date,
               (coalesce(new.filmed_at, new.first_synced_at, new.saved_at) at time zone 'America/Los_Angeles')::date)) then -- (sweep 08-d)
        insert into public.late_jumps (user_id, jump_id) values (old.user_id, old.id) on conflict do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;


-- ---------- 08-b: a Fresh Ice day doubles that day's practice, not a new rink's stamp ----------
-- ROADMAP, phase 5's numbers: "on a Fresh Ice day, that day's practice counts twice". Everything else is as 0021.

create or replace function public.progress_state(p_uid uuid, p_items public.xp_item[])
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  cap constant integer := 300;
  start_day date;
  this_week date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  w record;
  d record;
  goal_now integer;
  ring_days date[] := '{}';
  closers text[] := '{}';
  streak integer := 0;
  best integer := 0;
  marks jsonb := '{}'::jsonb;
  freezes integer := 2;
  met_run integer := 0;
  total integer := 0;
  today_xp integer := 0;
  lvl integer := 1;
  rest integer;
  cost integer;
  weeks jsonb := '{}'::jsonb;
  days jsonb := '[]'::jsonb;
  counts jsonb := '{}'::jsonb;
  fresh date[];
begin
  select (p.created_at at time zone 'America/Los_Angeles')::date into start_day from public.profiles p where p.id = p_uid;
  if start_day is null then
    return null;
  end if;
  -- Fresh Ice days (0017): that day's practice counts twice, up to 600.
  fresh := array(select f.day from public.fresh_ice_days f where f.user_id = p_uid);

  for w in
    with wk as (select w0::date as wk,
                       coalesce((select g.goal from public.weekly_goals g where g.user_id = p_uid and g.from_week <= w0::date order by g.from_week desc limit 1), 3) as goal
                from generate_series(date_trunc('week', start_day)::date, this_week, interval '7 days') w0),
         ice_days as (select distinct i.day from unnest(p_items) i where i.kind = 'session' and i.eligible),
         office as (
           select o.day, bool_and(o.kind = 'rest') as rest_only
           from public.office_logs o where o.user_id = p_uid and o.day >= start_day group by o.day
         ),
         office_units as (
           -- One a day. A rest day on a day with an ice session adds nothing. Rest days count only up to one less than the
           -- week's goal, and at most two, so the ring never closes on rest alone (the review of 2026-11-30).
           select x.day, 'office:' || to_char(x.day, 'YYYY-MM-DD') as ref from (
             select o.*, row_number() over (partition by date_trunc('week', o.day), o.rest_only order by o.day) as rn
             from office o where not (o.rest_only and o.day in (select k.day from ice_days k))) x
           join wk on wk.wk = date_trunc('week', x.day)::date
           where not x.rest_only or x.rn <= least(2, wk.goal - 1)
         ),
         units as (
           select i.day, 'session:' || i.ref as ref, coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer as minutes, 1 as ice from unnest(p_items) i where i.kind = 'session' and i.eligible
           union all select u.day, u.ref, 0, 0 from office_units u
         ),
         c as (select date_trunc('week', u.day)::date as wk, array_agg(u.day order by u.day, u.ref) as days, array_agg(u.ref order by u.day, u.ref) as refs,
                      sum(u.minutes) as minutes, sum(u.ice) as ice
               from units u group by 1)
    select wk.wk, coalesce(cardinality(c.days), 0) as n, coalesce(c.ice, 0) as ice, coalesce(c.minutes, 0) as minutes, c.days, c.refs, wk.goal
    from wk left join c on c.wk = wk.wk order by wk.wk
  loop
    if w.n >= w.goal then
      streak := streak + 1;
      met_run := met_run + 1;
      ring_days := ring_days || w.days[w.goal];
      closers := closers || w.refs[w.goal];
      if met_run % 4 = 0 and freezes < 2 then freezes := freezes + 1; end if;
      if streak > best then
        best := streak;
        if best in (2, 4, 8) and not marks ? best::text then marks := marks || jsonb_build_object(best::text, w.days[w.goal]); end if;
      end if;
    elsif w.wk < this_week then
      if streak > 0 and freezes > 0 then
        freezes := freezes - 1;
      else
        streak := 0;
      end if;
      met_run := 0;
    end if;
    if w.wk = this_week then goal_now := w.goal; end if;
    counts := counts || jsonb_build_object(w.wk::text, jsonb_build_array(w.n, w.goal));
    if w.wk >= this_week - 7 then
      weeks := weeks || jsonb_build_object(case when w.wk = this_week then 'week' else 'last_week' end,
        jsonb_build_object('start', w.wk, 'sessions', w.ice, 'off_ice', w.n - w.ice, 'minutes', w.minutes, 'goal', w.goal, 'met', w.n >= w.goal, 'xp', 0));
    end if;
  end loop;

  for d in
    -- A Fresh Ice day doubles that day's practice, not a new rink's stamp (sweep 08-b).
    select x.day, (case when x.day = any(fresh) then least(2 * cap, sum(x.xp)) else least(cap, sum(x.xp)) end)::integer as xp
    from (select i.day, i.xp * (case when i.day = any(fresh) and i.kind <> 'stamp' then 2 else 1 end) as xp from unnest(p_items) i where i.eligible
          union all select r, 30 * (case when r = any(fresh) then 2 else 1 end) from unnest(ring_days) r) x
    group by x.day order by x.day
  loop
    total := total + d.xp;
    days := days || jsonb_build_array(jsonb_build_object('day', d.day, 'xp', d.xp));
    if d.day = today then today_xp := d.xp; end if;
    if weeks ? 'week' and d.day >= this_week then
      weeks := jsonb_set(weeks, '{week,xp}', to_jsonb((weeks #>> '{week,xp}')::integer + d.xp));
    elsif weeks ? 'last_week' and d.day >= this_week - 7 and d.day < this_week then
      weeks := jsonb_set(weeks, '{last_week,xp}', to_jsonb((weeks #>> '{last_week,xp}')::integer + d.xp));
    end if;
  end loop;

  rest := total;
  loop
    cost := 100 + 50 * (lvl - 1);
    exit when rest < cost;
    rest := rest - cost;
    lvl := lvl + 1;
  end loop;

  return jsonb_build_object('total', total, 'level', lvl, 'into', rest, 'need', 100 + 50 * (lvl - 1), 'today', today_xp, 'cap', case when today = any(fresh) then 2 * cap else cap end, 'fresh_today', today = any(fresh),
    'goal', coalesce(goal_now, 3), 'streak', streak, 'best', best, 'marks', marks, 'freezes', freezes,
    'week', weeks -> 'week', 'last_week', weeks -> 'last_week',
    'ring_days', to_jsonb(ring_days), 'closers', to_jsonb(closers), 'days', days, 'counts', counts);
end;
$$;


create or replace function public.my_progress(p_session text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cap constant integer := 300;
  items public.xp_item[];
  without_items public.xp_item[];
  st jsonb;
  st0 jsonb;
  s public.xp_item;
  wk text;
  day_cap integer;
  raw integer;
  hw integer;
  sess jsonb := null;
begin
  if uid is null or not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  items := public.all_items(uid);
  st := public.progress_state(uid, items);
  if p_session is not null then
    select i.* into s from unnest(items) i where i.kind = 'session' and i.ref = left(p_session, 80);
    if found then
      -- Everything as it would be without this session: its own item gone, and the homework worked out without it.
      without_items := array(select i from unnest(items) i where i.kind not in ('session', 'homework') or (i.kind = 'session' and i.ref <> s.ref))
        || array(select (d.done_day, 'homework', d.id::text, 15, jsonb_build_object('skill', h.skill_id), true)::public.xp_item
                 from public.homework_met(uid, s.ref) d join public.homework h on h.id = d.id);
      st0 := public.progress_state(uid, without_items);
      hw := (select count(*) from unnest(items) i where i.kind = 'homework') - (select count(*) from unnest(without_items) i where i.kind = 'homework');
      wk := date_trunc('week', s.day)::date::text;
      day_cap := case when exists (select 1 from public.fresh_ice_days f where f.user_id = uid and f.day = s.day) then 2 * cap else cap end;
      -- Doubled like progress_state: practice only, never a stamp (sweep 08-b).
      select coalesce(sum(x.xp), 0)::integer into raw
      from (select i.xp * (case when day_cap > cap and i.kind <> 'stamp' then 2 else 1 end) as xp from unnest(items) i where i.eligible and i.day = s.day
            union all select 30 * (day_cap / cap) from jsonb_array_elements_text(st -> 'ring_days') r(v) where r.v::date = s.day) x;
      sess := jsonb_build_object('xp', s.xp, 'eligible', s.eligible, 'parts', s.parts, 'day', s.day,
        'added', case when s.eligible then greatest(0, (st ->> 'total')::integer - coalesce((st0 ->> 'total')::integer, 0)) else 0 end,
        'capped', s.eligible and raw > day_cap,
        'cap', day_cap, 'today', s.day = (now() at time zone 'America/Los_Angeles')::date, 'fresh', day_cap > cap,
        'homework', case when s.eligible then greatest(0, hw) else 0 end,
        'ring_closed', s.eligible
          and coalesce((st -> 'counts' -> wk ->> 0)::integer >= (st -> 'counts' -> wk ->> 1)::integer, false)
          and coalesce((st0 -> 'counts' -> wk ->> 0)::integer < (st0 -> 'counts' -> wk ->> 1)::integer, false));
    end if;
  end if;
  return (st - 'ring_days' - 'closers' - 'days' - 'marks' - 'best' - 'counts') || jsonb_build_object('session', sess);
end;
$$;


-- ---------- 09-a: a request from a paused account can't be accepted ----------

create or replace function public.answer_request(p_username text, p_yes boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  asker uuid;
begin
  perform public.ready_or_stop();
  asker := public.account_of(p_username);
  -- A paused account disappears: its waiting request can't be answered (sweep 09-a).
  if asker is null or not exists (select 1 from public.friend_requests r where r.from_id = asker and r.to_id = me)
     or exists (select 1 from public.profiles p where p.id = asker and p.closed_at is not null) then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_yes, false) and not public.is_blocked_between(me, asker) then
    perform public.make_friends(me, asker);
  else
    delete from public.friend_requests r where r.from_id = asker and r.to_id = me;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;


-- ---------- 10-b: a paused coach's homework and cue cards disappear with them ----------

create or replace function public.my_coaching()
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
  return jsonb_build_object(
    'coaches', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour,
        'sessions', s.sessions, 'skills', s.skills, 'landed', s.landed, 'homework', s.homework, 'notes', s.notes) order by p.username)
      from public.coach_links l join public.profiles p on p.id = l.coach
      join public.coach_shares s on s.student = me and s.coach = l.coach
      where l.student = me and public.linked_coach(l.coach, me)), '[]'::jsonb),
    'homework', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'coach', public.name_of(h.coach), 'skill', h.skill_id,
        'target_landed', h.target_landed, 'target_of', h.target_of, 'target_stars', h.target_stars, 'week', h.week, 'done', d.done_day) order by h.week desc, h.id)
      from public.homework h left join public.homework_done(me) d on d.id = h.id
      where h.student = me and not public.is_blocked_between(me, h.coach)
        and exists (select 1 from public.profiles cp where cp.id = h.coach and cp.closed_at is null) and h.week >= date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date - 28), '[]'::jsonb),
    'cues', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'coach', public.name_of(c.coach), 'cues', to_jsonb(c.cues), 'at', c.at) order by c.at desc)
      from (select * from public.cue_cards c where c.student = me and not public.is_blocked_between(me, c.coach)
        and exists (select 1 from public.profiles cp where cp.id = c.coach and cp.closed_at is null) order by c.at desc limit 5) c), '[]'::jsonb));
end;
$$;


-- ---------- 12: undoing a cancel or a move never puts a session back on a time that is already on the list ----------

-- True when putting a change's session back as it was would make two of the same session (the same rink, day, start
-- and kind, both on): another change has filled that time since. For server functions only.
create function public.back_is_taken(p_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.session_changes c join public.shared_sessions o
      on o.rink_id = c.rink_id and o.day = (c.before ->> 'day')::date and o.start_time = (c.before ->> 'start')::time
        and o.kind = c.before ->> 'kind' and not o.removed and not o.cancelled and o.id <> c.session_id
    where c.id = p_id and c.action in ('move', 'cancel') and c.before is not null
      and not coalesce((c.before ->> 'cancelled')::boolean, false));
$$;


create or replace function public.revert_change(p_id bigint, p_status text, p_by uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.session_changes;
  back boolean := true;
begin
  select * into c from public.session_changes where id = p_id for update;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  -- Anything waiting on this session was suggested against the version being undone: turn it down.
  update public.session_changes set status = 'declined', ended_at = now() where session_id = c.session_id and status = 'waiting';
  if c.action = 'add' then
    update public.shared_sessions set removed = true where id = c.session_id;
  else
    -- Three reports that a change was wrong, when that time is on the list again already: the copy there stands (sweep
    -- 12). A cancelled session stays cancelled; a moved one comes off the list, as its old time is there already.
    back := not public.back_is_taken(p_id);
    if not back and c.action = 'move' then
      update public.shared_sessions set removed = true where id = c.session_id;
    end if;
  end if;
  if c.action <> 'add' and back then
    update public.shared_sessions set kind = c.before ->> 'kind', day = (c.before ->> 'day')::date,
      start_time = (c.before ->> 'start')::time, end_time = (c.before ->> 'end')::time,
      price_cents = (c.before ->> 'price')::integer, note = c.before ->> 'note', cancelled = (c.before ->> 'cancelled')::boolean
    where id = c.session_id;
  end if;
  update public.session_changes set status = p_status, ended_at = now(), ended_by = p_by where id = p_id;
  -- Nothing earned for a change undone as wrong (a token already spent stays spent).
  if p_status = 'wrong' then
    delete from public.fresh_ice_earned e where e.change_id = p_id
      and (select count(*) from public.fresh_ice_earned x where x.user_id = e.user_id)
        > (select count(*) from public.fresh_ice_days d where d.user_id = e.user_id); -- (second look, 2026-12-05)
  end if;
  if back or c.action = 'move' then
    insert into public.schedule_alerts (user_id, change_id, what)
    select k.user_id, p_id, 'undone' from public.shared_picks k where k.session_id = c.session_id
      and k.user_id is distinct from p_by
    on conflict do nothing;
  end if;
end;
$$;



create or replace function public.undo_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.session_changes;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  if not public.is_trusted(auth.uid()) then
    return jsonb_build_object('ok', false, 'why', 'Only a coach or club admin can undo a change.');
  end if;
  if (select count(*) from public.session_changes e where e.ended_by = auth.uid() and e.ended_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'Twenty in a day is the most. Try again tomorrow.');
  end if;
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status <> 'live' then
    return jsonb_build_object('ok', false, 'why', 'That change isn''t live.');
  end if;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  if public.back_is_taken(p_id) then
    return jsonb_build_object('ok', false, 'why', 'That time is on the list again already, so there''s nothing to put back.');
  end if;
  perform public.revert_change(p_id, 'undone', auth.uid());
  return jsonb_build_object('ok', true);
end;
$$;


-- ---------- 17: choosing a username: twenty tries a day ----------

create or replace function public.create_my_profile(p_username text, p_age_band text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := lower(trim(coalesce(p_username, '')));
  a record;
  problem text;
begin
  if auth.uid() is null or not public.passed_two_step() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid()) then
    return 'Your username is already chosen.';
  end if;
  select * into a from public.signup_ages s where s.user_id = auth.uid();
  if not found then
    return 'Your age wasn''t recorded when you signed up. Delete this account and make it again.';
  end if;
  -- Twenty tries a day, so a new account can't test which names are in use one after another (sweep 17).
  if not public.safety_try('name', 20) then
    return 'That''s a lot of names for one day. Try again tomorrow.';
  end if;
  problem := public.username_problem(v_name);
  if problem is not null then
    return problem;
  end if;
  insert into public.profiles (id, username, age_band, adult_from)
  values (auth.uid(), v_name,
          case when a.adult_from <= (now() at time zone 'America/Los_Angeles')::date then '18+' else a.age_band end,
          a.adult_from);
  delete from public.signup_ages s where s.user_id = auth.uid();
  return null;
exception when unique_violation then
  return 'That name, or one that looks just like it, is taken.';
end;
$$;


-- ---------- 18: limits on what one skater can make the database do ----------

-- A friend's profile: 25 looks a day.
create or replace function public.friend_profile(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
  p record;
  st jsonb;
  clubmates boolean;
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  if other is null or other = me or public.is_blocked_between(me, other) then
    return jsonb_build_object('ok', false);
  end if;
  clubmates := exists (select 1 from public.club_members a join public.club_members b on b.club_id = a.club_id
                       join public.clubs c on c.id = a.club_id and c.status = 'approved'
                       where a.user_id = me and b.user_id = other);
  if not public.are_friends(me, other) and not clubmates then
    return jsonb_build_object('ok', false);
  end if;
  select * into p from public.profiles where id = other;
  if p.closed_at is not null then
    return jsonb_build_object('ok', false);
  end if;
  -- Each look works through the friend's whole record, so 25 a day (sweep 18).
  if not public.safety_try('look', 25) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  st := public.look_state(other);
  return jsonb_build_object('ok', true,
    'username', p.username, 'colour', p.avatar_colour, 'title', p.title,
    'picture', p.picture, 'ring', p.ring_colour, 'charm', p.charm, 'outfit', p.outfit,
    'level', st -> 'level', 'badge_count', jsonb_array_length(st -> 'badges'),
    'badges', coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements_text(st -> 'badges') x limit 4) y), '[]'::jsonb),
    'stamps', (select count(*) from public.rink_stamps s where s.user_id = other),
    'since', (select f.since from public.friends f where f.a = least(me, other) and f.b = greatest(me, other)));
end;
$$;


-- A coach's look at a student: the answer stays small, however much the student logs.
create or replace function public.coach_view(p_student text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  st uuid := public.account_of(p_student);
  sh record;
  today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  perform public.ready_or_stop();
  if st is null or not public.linked_coach(me, st) then
    return jsonb_build_object('ok', false);
  end if;
  select * into sh from public.coach_shares s where s.student = st and s.coach = me;
  return jsonb_build_object('ok', true, 'username', p_student,
    'shares', jsonb_build_object('sessions', sh.sessions, 'skills', sh.skills, 'landed', sh.landed, 'homework', sh.homework, 'notes', sh.notes),
    'days', case when sh.sessions or sh.skills or sh.landed or sh.notes then coalesce((
      select jsonb_agg(d order by d ->> 'date' desc) from (
        select jsonb_build_object('date', s.date,
          'minutes', case when sh.sessions then sum(s.minutes) end,
          'sessions', case when sh.sessions then count(*) end,
          -- At most 5 notes a day, the latest (sweep 18).
          'notes', case when sh.notes then coalesce((select jsonb_agg(n.note order by n.saved_at desc) from (
              select s2.note, s2.saved_at from public.practice_sessions s2 where s2.user_id = st and s2.date = s.date and s2.note <> ''
              order by s2.saved_at desc limit 5) n), '[]'::jsonb) end,
          -- One line a skill a day (the day's tries added up, its best stars), at most 40, the most tried first (sweep 18).
          'skills', case when sh.skills or sh.landed then coalesce((select jsonb_agg(jsonb_build_object('skill', k.skill_id,
              'stars', case when sh.skills then k.stars end, 'landed', case when sh.landed then k.landed end,
              'tries', case when sh.landed then k.tries end) order by k.tries desc, k.skill_id)
            from (select e.skill_id, max(e.stars) as stars, sum(e.landed)::integer as landed,
                    sum(coalesce(e.landed,0) + coalesce(e.two_footed,0) + coalesce(e.stepped_out,0) + coalesce(e.under_rotated,0) + coalesce(e.popped,0) + coalesce(e.fell,0))::integer as tries
                  from public.practice_entries e join public.practice_sessions s3 on s3.user_id = e.user_id and s3.id = e.session_id
                  where e.user_id = st and s3.date = s.date
                  group by e.skill_id order by 4 desc, e.skill_id limit 40) k), '[]'::jsonb) end) d
        from public.practice_sessions s
        where s.user_id = st and s.date < today and s.date >= today - 28 and not s.before_account
          -- (second look, 2026-12-05)
          and (sh.sessions or (sh.notes and s.note <> '') or ((sh.skills or sh.landed) and exists (
            select 1 from public.practice_entries e2 where e2.user_id = st and e2.session_id = s.id)))
        group by s.date) x), '[]'::jsonb) end,
    'homework', case when sh.homework then coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'skill', h.skill_id,
        'target_landed', h.target_landed, 'target_of', h.target_of, 'target_stars', h.target_stars, 'week', h.week, 'done', d.done_day) order by h.week desc, h.id)
      from public.homework h left join public.homework_done(st) d on d.id = h.id
      where h.student = st and h.coach = me and h.week >= date_trunc('week', today)::date - 28), '[]'::jsonb) end);
end;
$$;


-- Requests waiting for you: the latest 100.
create or replace function public.my_friends()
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
  return jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'title', p.title, 'since', f.since) order by p.username)
      from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
      where (f.a = me or f.b = me) and p.closed_at is null), '[]'::jsonb),
    'asked_me', coalesce((
      -- The latest 100 (sweep 18).
      select jsonb_agg(jsonb_build_object('username', x.username, 'colour', x.avatar_colour, 'title', x.title) order by x.at desc)
      from (select p.username, p.avatar_colour, p.title, r.at
            from public.friend_requests r join public.profiles p on p.id = r.from_id
            where r.to_id = me and p.closed_at is null order by r.at desc limit 100) x), '[]'::jsonb),
    -- The asker's own records, the same for every name (second look, 2026-12-05).
    'i_asked', coalesce((
      select jsonb_agg(jsonb_build_object('username', k.username) order by k.at desc, k.username)
      from public.friend_asks k
      where k.from_id = me and not exists (
        select 1 from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
        where (f.a = me or f.b = me) and p.closed_at is null and p.username = k.username)), '[]'::jsonb),
    'who_may_ask', (select p.who_may_ask from public.profiles p where p.id = me),
    'adult', (select p.age_band = '18+' from public.profiles p where p.id = me));
end;
$$;


-- The rows-per-account limits (0004), checked once a statement on the rows it added, not once a row on the whole
-- account: a big upload near the limit took seconds (sweep 18). Same limits, same message; a row changed through
-- "on conflict do update" is not an added row, so it is still never refused.
create function public.under_the_limit_all()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cap integer;
begin
  if tg_table_name = 'practice_sessions' then
    cap := 5000;
    if exists (select 1 from (select distinct n.user_id from new_rows n) u
               where (select count(*) from public.practice_sessions s where s.user_id = u.user_id) > cap) then
      raise exception 'This account has reached its limit of % here.', cap using errcode = '54000';
    end if;
  elsif tg_table_name = 'practice_entries' then
    cap := 20000;
    if exists (select 1 from (select distinct n.user_id from new_rows n) u
               where (select count(*) from public.practice_entries e where e.user_id = u.user_id) > cap) then
      raise exception 'This account has reached its limit of % here.', cap using errcode = '54000';
    end if;
  elsif tg_table_name = 'jump_results' then
    cap := 2000;
    if exists (select 1 from (select distinct n.user_id from new_rows n) u
               where (select count(*) from public.jump_results j where j.user_id = u.user_id) > cap) then
      raise exception 'This account has reached its limit of % here.', cap using errcode = '54000';
    end if;
  end if;
  return null;
end;
$$;
drop trigger sessions_limit on public.practice_sessions;
drop trigger entries_limit on public.practice_entries;
drop trigger jumps_limit on public.jump_results;
create trigger sessions_limit after insert on public.practice_sessions referencing new table as new_rows
  for each statement execute function public.under_the_limit_all();
create trigger entries_limit after insert on public.practice_entries referencing new table as new_rows
  for each statement execute function public.under_the_limit_all();
create trigger jumps_limit after insert on public.jump_results referencing new table as new_rows
  for each statement execute function public.under_the_limit_all();


-- ---------- 07-a: "Download everything" holds the schedule changes and "this is wrong" calls kept with the account ----------

create or replace function public.my_skate_extras()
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
  return jsonb_build_object(
    -- When each pair was found due for sharpening, and when the phone was told.
    'sharpen_alerts', (select coalesce(jsonb_agg(jsonb_build_object('pair', a.pair_id, 'cut_at', a.cut_at, 'minutes', a.minutes, 'at', a.at, 'pushed_at', a.pushed_at) order by a.at), '[]'::jsonb)
      from public.sharpen_alerts a where a.user_id = me),
    -- Shops this skater suggested, or confirmed for someone else: the shop, never who. The exact time is given only
    -- for the skater's own action (suggesting, or confirming, which makes it live); what someone else did is a day
    -- only, so the times can't point at another skater at a quiet rink (the review of 2026-12-12).
    'shop_suggestions', (select coalesce(jsonb_agg(case when s.by_user = me then jsonb_build_object(
        'you', 'suggested', 'name', s.name, 'rink', s.rink_id, 'at_rink', s.at_rink, 'services', to_jsonb(s.services),
        'site', s.site, 'status', s.status, 'suggested_at', s.created_at, 'live_on', s.live_at::date, 'ended_on', s.ended_at::date)
      else jsonb_build_object(
        'you', 'confirmed', 'name', s.name, 'rink', s.rink_id, 'at_rink', s.at_rink, 'services', to_jsonb(s.services),
        'site', s.site, 'status', s.status, 'confirmed_at', s.live_at, 'ended_on', s.ended_at::date) end
      order by s.created_at), '[]'::jsonb)
      from public.shop_suggestions s where s.by_user = me or s.confirmed_by = me),
    -- Schedule changes this skater suggested or confirmed (07-a): the change, never who else. As for shops, the exact
    -- time only for the skater's own action; someone else's is a day.
    'ice_changes', (select coalesce(jsonb_agg(case when c.by_user = me then jsonb_build_object(
        'you', 'suggested', 'action', c.action, 'rink', c.rink_id, 'kind', c.kind, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'),
        'end', to_char(c.end_time, 'HH24:MI'), 'status', c.status, 'suggested_at', c.created_at, 'live_on', c.live_at::date, 'ended_on', c.ended_at::date)
      else jsonb_build_object(
        'you', 'confirmed', 'action', c.action, 'rink', c.rink_id, 'kind', c.kind, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'),
        'end', to_char(c.end_time, 'HH24:MI'), 'status', c.status, 'confirmed_at', c.live_at, 'ended_on', c.ended_at::date) end
      order by c.created_at), '[]'::jsonb)
      from public.session_changes c where c.by_user = me or c.confirmed_by = me),
    -- "This is wrong" (or turning down) on a schedule change.
    'ice_reports', (select coalesce(jsonb_agg(jsonb_build_object('action', c.action, 'rink', c.rink_id, 'day', c.day,
        'start', to_char(c.start_time, 'HH24:MI'), 'at', r.at) order by r.at), '[]'::jsonb)
      from public.change_reports r join public.session_changes c on c.id = r.change_id where r.user_id = me),
    -- "This is wrong" on a shop.
    'shop_reports', (select coalesce(jsonb_agg(jsonb_build_object('shop', r.shop, 'at', r.at) order by r.at), '[]'::jsonb)
      from public.shop_reports r where r.user_id = me));
end;
$$;


-- ---------- rights: the new helpers are for server functions only ----------

revoke execute on function public.has_blocked_word(text), public.back_is_taken(bigint), public.under_the_limit_all()
  from public, anon, authenticated;
