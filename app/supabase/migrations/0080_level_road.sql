-- The level road to 50, Double XP, trophies you can earn again and again, blade buddies that hatch, and sticker packs (the
-- owner's yes, 2026-12-24: design/level-road.jpg, trophies-buddies.jpg, buddies.jpg, hatching-eggs.jpg; the plan and "What
-- could a stranger do with this?" are in LOG.md). Run after 0079.
--
-- Everything here is worked out on the server from what it already knows. The page never says a level, a trophy, a token or a
-- buddy is earned: it asks.

-- ---------- levels ----------

-- All the XP it takes to reach a level: as before up to 25, then 1,300 for each.
create function public.level_xp(p_level integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_level <= 25 then 100 * (p_level - 1) + 25 * (p_level - 1) * (p_level - 2) else 16200 + 1300 * (p_level - 25) end;
$$;

-- What each level gives: more than one thing now. The ten sets are in set_level() (0053). A test keeps the page's list the same.
alter table public.level_rewards drop constraint level_rewards_pkey;
alter table public.level_rewards add primary key (level, kind);
alter table public.level_rewards drop constraint level_rewards_kind_check;
alter table public.level_rewards add constraint level_rewards_kind_check check (kind in ('colour', 'foil', 'title', 'stickers', 'buddy', 'trail', 'move', 'token', 'blades'));
delete from public.level_rewards;
insert into public.level_rewards (level, kind, name, value) values
  (2, 'colour', 'Ring color: Ice blue', '#9fd3f5'),
  (3, 'buddy', 'Blade buddy: Penguin', 'penguin'),
  (3, 'colour', 'Ring color: Berry', '#a33b72'),
  (4, 'stickers', 'Sticker pack: Snowflakes', 'snowflakes'),
  (5, 'buddy', 'Blade buddy: Bunny', 'bunny'),
  (5, 'colour', 'Ring color: Forest', '#1f7a4f'),
  (5, 'token', 'Double XP', 'double'),
  (6, 'title', 'Passport title: Edge seeker', 'Edge seeker'),
  (7, 'buddy', 'Blade buddy: Duckling', 'duck'),
  (7, 'colour', 'Ring color: Lilac', '#c9b8ff'),
  (8, 'foil', 'Foil shine on your stamps', 'foil'),
  (9, 'trail', 'Ice trail: Frost', 'frost'),
  (9, 'stickers', 'Sticker pack: Tracings', 'tracings'),
  (10, 'buddy', 'Blade buddy: Fox', 'fox'),
  (10, 'title', 'Passport title: Clean edges', 'Clean edges'),
  (10, 'token', 'Double XP', 'double'),
  (11, 'buddy', 'Blade buddy: Frog', 'frog'),
  (11, 'colour', 'Ring color: Coral', '#c8402f'),
  (12, 'move', 'Move: Spiral', 'spiral'),
  (12, 'stickers', 'Sticker pack: Lodge lights', 'lodge-lights'),
  (13, 'colour', 'Ring color: Gold', '#f4c04e'),
  (14, 'buddy', 'Blade buddy: Bear cub', 'bear'),
  (14, 'stickers', 'Sticker pack: Winter lodge', 'winter-lodge'),
  (15, 'buddy', 'Blade buddy: Kitten', 'kitten'),
  (15, 'title', 'Passport title: Edge to edge', 'Edge to edge'),
  (15, 'token', 'Double XP', 'double'),
  (16, 'colour', 'Ring color: Peach', '#ffb3a7'),
  (17, 'buddy', 'Blade buddy: Strawberry', 'strawberry'),
  (17, 'stickers', 'Sticker pack: Pond friends', 'pond-friends'),
  (18, 'trail', 'Ice trail: Aurora', 'aurora'),
  (18, 'stickers', 'Sticker pack: Aurora', 'aurora'),
  (19, 'colour', 'Ring color: Teal', '#127a73'),
  (20, 'buddy', 'Blade buddy: Polar bear', 'polar'),
  (20, 'title', 'Passport title: Lodge legend', 'Lodge legend'),
  (20, 'token', 'Double XP', 'double'),
  (21, 'move', 'Move: Waltz jump', 'waltz-jump'),
  (23, 'buddy', 'Blade buddy: Avocado', 'avocado'),
  (24, 'trail', 'Ice trail: Petals', 'petals'),
  (25, 'buddy', 'Blade buddy: Owl', 'owl'),
  (25, 'token', 'Double XP', 'double'),
  (26, 'move', 'Move: Layback spin', 'layback-spin'),
  (27, 'buddy', 'Blade buddy: Hedgehog', 'hedgehog'),
  (28, 'trail', 'Ice trail: Gold dust', 'gold-dust'),
  (29, 'colour', 'Ring color: Midnight', '#26307a'),
  (30, 'buddy', 'Blade buddy: Panda', 'panda'),
  (30, 'token', 'Double XP', 'double'),
  (31, 'move', 'Move: Sit spin', 'sit-spin'),
  (32, 'buddy', 'Blade buddy: Seal', 'seal'),
  (33, 'trail', 'Ice trail: Fireflies', 'fireflies'),
  (34, 'colour', 'Ring color: Rose', '#ff7fa6'),
  (35, 'buddy', 'Blade buddy: Cocoa', 'cocoa'),
  (35, 'token', 'Double XP', 'double'),
  (36, 'move', 'Move: Camel spin', 'camel-spin'),
  (37, 'buddy', 'Blade buddy: Koala', 'koala'),
  (38, 'trail', 'Ice trail: Snowstorm', 'snowstorm'),
  (39, 'title', 'Passport title: Heart of the lodge', 'Heart of the lodge'),
  (40, 'buddy', 'Blade buddy: Narwhal', 'narwhal'),
  (40, 'token', 'Double XP', 'double'),
  (41, 'move', 'Move: Loop jump', 'loop-jump'),
  (42, 'buddy', 'Blade buddy: Lemon', 'lemon'),
  (43, 'trail', 'Ice trail: Rainbow', 'rainbow'),
  (44, 'colour', 'Ring color: Aurora', '#3fe0b0'),
  (45, 'buddy', 'Blade buddy: Unicorn', 'unicorn'),
  (45, 'token', 'Double XP', 'double'),
  (46, 'move', 'Move: Axel', 'axel'),
  (47, 'trail', 'Ice trail: Starlight', 'starlight'),
  (48, 'colour', 'Ring color: Starlight', '#ffe9a8'),
  (49, 'title', 'Passport title: Keeper of the ice', 'Keeper of the ice'),
  (50, 'buddy', 'Blade buddy: Dragon', 'dragon'),
  (50, 'blades', 'Gold blades', 'blades'),
  (50, 'token', 'Double XP', 'double');

-- ---------- what a skater has picked, and which eggs have hatched ----------

alter table public.profiles
  add column level_now smallint not null default 1 check (level_now between 1 and 1000), -- the level when they last opened the app, for friends
  add column buddy text check (buddy ~ '^[a-z]{2,20}$'),
  add column trail text check (trail ~ '^[a-z-]{2,20}$'),
  add column move text check (move ~ '^[a-z-]{2,20}$'),
  add column hatched text[] not null default '{}' check (cardinality(hatched) <= 60);

-- ---------- minutes in the app ----------

-- One row for each skater: today's minutes, up to 25, and how many days reached 5, 10 and 25. Never a list of days.
create table public.app_time (
  user_id uuid primary key references auth.users on delete cascade,
  day date not null,
  minutes smallint not null check (minutes between 1 and 25),
  at timestamptz not null default now(),
  five integer not null default 0, ten integer not null default 0, twenty_five integer not null default 0,
  first_five date, first_ten date, first_twenty_five date,
  tenth_twenty_five date
);
alter table public.app_time enable row level security;
revoke all on public.app_time from public, anon, authenticated;

-- Another minute with the app on the screen. The page says so; one every 50 seconds is the most that counts.
create function public.minute_in_app()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  m integer;
begin
  perform public.ready_or_stop();
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || me::text, 0));
  insert into public.app_time as t (user_id, day, minutes) values (me, today, 1)
    on conflict (user_id) do update set day = today, at = now(), minutes = case when t.day = today then t.minutes + 1 else 1 end
    where t.at < now() - interval '50 seconds' and (t.day <> today or t.minutes < 25)
    returning t.minutes into m;
  if m in (5, 10, 25) then
    update public.app_time t set
      five = t.five + (m = 5)::integer, first_five = coalesce(t.first_five, case when m = 5 then today end),
      ten = t.ten + (m = 10)::integer, first_ten = coalesce(t.first_ten, case when m = 10 then today end),
      twenty_five = t.twenty_five + (m = 25)::integer, first_twenty_five = coalesce(t.first_twenty_five, case when m = 25 then today end),
      tenth_twenty_five = coalesce(t.tenth_twenty_five, case when m = 25 and t.twenty_five >= 9 then today end)
    where t.user_id = me;
  end if;
  return jsonb_build_object('ok', true, 'minutes', coalesce(m, (select case when t.day = today then t.minutes else 0 end from public.app_time t where t.user_id = me)));
end;
$$;

-- ---------- Double XP ----------

-- A token for finishing a week, every 5th level, a new rink, a week's homework, or the first Saturday of the month. A change to
-- the ice that somebody else agrees with still gives one through fresh_ice_earned (0017). At most 3 a week in all, and 3 held.
create table public.double_earned (
  user_id uuid not null references auth.users on delete cascade,
  key text not null check (key ~ '^(week|level|rink|homework|saturday):[A-Za-z0-9_-]{1,64}$'),
  at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.double_earned enable row level security;
revoke all on public.double_earned from public, anon, authenticated;

create function public.double_held(p_uid uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(0, (select count(*) from public.fresh_ice_earned e where e.user_id = p_uid) + (select count(*) from public.double_earned d where d.user_id = p_uid)
    - (select count(*) from public.fresh_ice_days f where f.user_id = p_uid))::integer;
$$;
create function public.double_this_week(p_uid uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from (select e.at from public.fresh_ice_earned e where e.user_id = p_uid union all select d.at from public.double_earned d where d.user_id = p_uid) x
  where (x.at at time zone 'America/Los_Angeles')::date >= date_trunc('week', public.la_today())::date;
$$;

-- The day each level was reached, from each day's XP.
create function public.level_days(p_state jsonb)
returns table (level integer, day date)
language sql
immutable
set search_path = ''
as $$
  with lv as (select (d ->> 'day')::date as day, sum((d ->> 'xp')::integer) over (order by (d ->> 'day')::date) as total from jsonb_array_elements(p_state -> 'days') d)
  select g.n, min(lv.day) from generate_series(2, 200) g(n) join lv on lv.total >= public.level_xp(g.n) group by g.n;
$$;

-- Hands over the tokens earned in the last 14 days that haven't been, oldest first, as long as there's room for them.
create function public.claim_double(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := public.la_today();
  saturday date := date_trunc('month', today)::date + ((6 - extract(dow from date_trunc('month', today))::integer + 7) % 7);
  waiting text[];
  k text;
begin
  select array_agg(x.key order by x.day, x.key) into waiting from (
    select 'week:' || to_char(date_trunc('week', r.v::date), 'YYYY-MM-DD') as key, r.v::date as day from jsonb_array_elements_text(p_state -> 'ring_days') r(v)
    union all select 'level:' || l.level, l.day from public.level_days(p_state) l where l.level % 5 = 0
    union all select 'rink:' || i.ref, i.day from unnest(p_items) i where i.kind = 'stamp' and i.eligible
    union all select 'homework:' || to_char(h.week, 'YYYY-MM-DD'), max(i.day) from public.homework h left join unnest(p_items) i on i.kind = 'homework' and i.ref = h.id::text
      where h.student = p_uid group by h.week having bool_and(i.ref is not null)
    union all select 'saturday:' || to_char(saturday, 'YYYY-MM'), saturday
      where exists (select 1 from public.profiles p where p.id = p_uid and (p.created_at at time zone 'America/Los_Angeles')::date <= saturday)
  ) x where x.day between today - 14 and today and not exists (select 1 from public.double_earned d where d.user_id = p_uid and d.key = x.key);
  if waiting is null then
    return;
  end if;
  -- One at a time, and beside use_fresh_ice and apply_change, which hold the same row.
  perform 1 from public.profiles p where p.id = p_uid for update;
  foreach k in array waiting loop
    exit when public.double_held(p_uid) >= 3 or public.double_this_week(p_uid) >= 3;
    insert into public.double_earned (user_id, key) values (p_uid, k) on conflict do nothing;
  end loop;
end;
$$;

-- As in 0017, with both kinds of token, and which ways gave one this week.
create or replace function public.my_fresh_ice()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wk date := date_trunc('week', public.la_today())::date;
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'held', public.double_held(me),
    'this_week', public.double_this_week(me),
    'days', (select coalesce(jsonb_agg(d.day order by d.day), '[]'::jsonb) from public.fresh_ice_days d where d.user_id = me and d.day >= public.la_today()),
    'got', (select coalesce(jsonb_agg(distinct x.way), '[]'::jsonb) from (
      select split_part(d.key, ':', 1) as way, d.at from public.double_earned d where d.user_id = me
      union all select 'fix', e.at from public.fresh_ice_earned e where e.user_id = me) x where (x.at at time zone 'America/Los_Angeles')::date >= wk),
    'kept', (select count(*) from public.session_changes c where c.by_user = me and c.live_at is not null and c.status <> 'wrong'));
end;
$$;
create or replace function public.use_fresh_ice(p_day date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  if p_day is null or p_day < public.la_today() or p_day > public.la_today() + 7 then
    return jsonb_build_object('ok', false, 'why', 'Choose today or a day in the next week.');
  end if;
  perform 1 from public.profiles p where p.id = me for update;
  if public.double_held(me) < 1 then
    return jsonb_build_object('ok', false, 'why', 'You have no Double XP yet.');
  end if;
  if exists (select 1 from public.fresh_ice_days d where d.user_id = me and d.day = p_day) then
    return jsonb_build_object('ok', false, 'why', 'That day already has Double XP.');
  end if;
  insert into public.fresh_ice_days (user_id, day) values (me, p_day);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- trophies ----------

-- As in 0068, with time in the lodge, the ones you earn again and again and how many times, and plainer names.
create or replace function public.badges_for(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with start as (select (p.created_at at time zone 'America/Los_Angeles')::date as d from public.profiles p where p.id = p_uid),
  ev(metric, day, amount) as (
    select 'sessions', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'minutes', i.day, coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'long90', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce(i.parts ->> 'on_ice', i.parts ->> 'minutes')::integer >= 90
    union all select 'landed', i.day, (i.parts ->> 'landed')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, (i.parts ->> 'firsts')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'firsts', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible and (i.parts ->> 'first_landed')::boolean
    union all select 'solids', i.day, (i.parts ->> 'solids')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'pbs', i.day, (i.parts ->> 'pbs')::integer from unnest(p_items) i where i.kind = 'session' and i.eligible
    union all select 'jumplab', i.day, 1 from unnest(p_items) i where i.kind = 'jump' and i.eligible
    union all select 'stamps', i.day, 1 from unnest(p_items) i where i.kind = 'stamp' and i.eligible
    union all select 'reports', i.day, 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and coalesce((i.parts ->> 'reported')::boolean, false)
    union all select 'events', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible
    union all select 'funds', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible and (i.parts ->> 'fund')::boolean
    union all select 'comps', i.day, 1 from unnest(p_items) i where i.kind = 'event' and i.eligible and (i.parts ->> 'comp')::boolean
    union all select 'finishes', i.day, 1 from unnest(p_items) i where i.kind = 'finish' and i.eligible
    union all select 'weeks', r.v::date, 1 from jsonb_array_elements_text(coalesce(p_state -> 'ring_days', '[]'::jsonb)) r(v)
    union all select 'warmed', w.day, 1 from (select distinct (x ->> 'date')::date as day from public.warmups u cross join lateral jsonb_array_elements(u.done) x where u.user_id = p_uid and x ->> 'kind' = 'warm') w
      where exists (select 1 from unnest(p_items) i where i.kind = 'session' and i.eligible and i.day = w.day)
    union all select 'doubles', f.day, 1 from public.fresh_ice_days f where f.user_id = p_uid and f.day <= (now() at time zone 'America/Los_Angeles')::date
    union all select m.metric, m.first, m.n from public.app_time t cross join lateral (values ('time5', t.first_five, t.five), ('time10', t.first_ten, t.ten), ('time25', t.first_twenty_five, t.twenty_five)) m(metric, first, n) where t.user_id = p_uid and m.n > 0
    union all select 'challenges', i.day, 1 from unnest(p_items) i where i.kind = 'challenge'
    union all select 'office', o.day, 1 from public.office_logs o, start where o.user_id = p_uid and o.kind <> 'rest' and o.day >= start.d
    union all select 'keeper', (c.live_at at time zone 'America/Los_Angeles')::date, 1 from public.session_changes c
      where c.by_user = p_uid and c.live_at is not null and c.status <> 'wrong' and c.how in ('skaters', 'coach')
    union all select 'streak' || m.key, m.value::date, m.key::integer from jsonb_each_text(coalesce(p_state -> 'marks', '{}'::jsonb)) m
  ),
  daily as (select e.metric, e.day, sum(e.amount) as amount from ev e where e.amount > 0 group by e.metric, e.day),
  cum as (select d.metric, d.day, sum(d.amount) over (partition by d.metric order by d.day rows unbounded preceding) as total from daily d),
  defs(n, id, grp, name, text, metric, goal) as (values
    (1, 'time-5', 'Time in the lodge', '5 minutes', 'Spend 5 minutes in the lodge in one day.', 'time5', 1),
    (2, 'time-10', 'Time in the lodge', '10 minutes', 'Spend 10 minutes in the lodge in one day.', 'time10', 1),
    (3, 'time-25', 'Time in the lodge', '25 minutes', 'Spend 25 minutes in the lodge in one day.', 'time25', 1),
    (4, 'week-1', 'Again and again', 'Week finished', 'Finish your weekly goal.', 'weeks', 1),
    (5, 'warm-1', 'Again and again', 'Warmed up first', 'Warm up on a day you skate.', 'warmed', 1),
    (6, 'long-90', 'Again and again', '90 minutes', 'Spend 90 minutes on the ice in one session.', 'long90', 1),
    (7, 'pb-1', 'Again and again', 'Personal best', 'Beat your best rating of a skill.', 'pbs', 1),
    (8, 'helped-1', 'Again and again', 'Helped the club', 'Help at a fundraiser.', 'funds', 1),
    (9, 'double-1', 'Again and again', 'Double XP day', 'Use a Double XP.', 'doubles', 1),
    (10, 'first-session', 'On the ice', 'First session', 'Save your first session.', 'sessions', 1),
    (11, 'sessions-5', 'On the ice', '5 sessions', 'Save 5 sessions.', 'sessions', 5),
    (12, 'sessions-10', 'On the ice', '10 sessions', 'Save 10 sessions.', 'sessions', 10),
    (13, 'sessions-25', 'On the ice', '25 sessions', 'Save 25 sessions.', 'sessions', 25),
    (14, 'hour-1', 'On the ice', 'First hour', 'Spend an hour on the ice, all sessions together.', 'minutes', 60),
    (15, 'hours-10', 'On the ice', '10 hours', 'Spend 10 hours on the ice.', 'minutes', 600),
    (16, 'marathon', 'On the ice', 'Marathon', 'Spend 26.2 hours on the ice, a marathon''s worth.', 'minutes', 1572),
    (17, 'stamp-1', 'Rinks', 'First stamp', 'Check in at a rink.', 'stamps', 1),
    (18, 'rinks-5', 'Rinks', '5 rinks', 'Skate at 5 different rinks.', 'stamps', 5),
    (19, 'report-5', 'Rinks', '5 reports', 'Tell other skaters how 5 sessions were.', 'reports', 5),
    (20, 'keeper-1', 'Rinks', 'Rink Keeper', 'Suggest a schedule change that goes live.', 'keeper', 1),
    (21, 'keeper-10', 'Rinks', 'Rink Keeper 10', 'Suggest 10 schedule changes that go live.', 'keeper', 10),
    (22, 'keeper-50', 'Rinks', 'Rink Keeper 50', 'Suggest 50 schedule changes that go live.', 'keeper', 50),
    (23, 'first-landed', 'Jumps and skills', 'First landing', 'Land a jump for the first time.', 'firsts', 1),
    (24, 'landed-10', 'Jumps and skills', 'Ten landings', 'Land 10 jumps.', 'landed', 10),
    (25, 'landed-100', 'Jumps and skills', 'One hundred landings', 'Land 100 jumps.', 'landed', 100),
    (26, 'solid-1', 'Jumps and skills', 'First Solid skill', 'Rate a skill Solid (4 stars) for the first time.', 'solids', 1),
    (27, 'solid-5', 'Jumps and skills', 'Five Solid skills', 'Get 5 different skills to Solid.', 'solids', 5),
    (28, 'pb-10', 'Jumps and skills', 'Climber', 'Beat your best rating 10 times.', 'pbs', 10),
    (29, 'lab-1', 'Jumps and skills', 'In the lab', 'Save a jump in Jump Lab.', 'jumplab', 1),
    (30, 'lab-10', 'Jumps and skills', 'Lab regular', 'Save 10 jumps in Jump Lab.', 'jumplab', 10),
    (31, 'office-1', 'Habits', 'Off ice', 'Log off ice work.', 'office', 1),
    (32, 'office-10', 'Habits', 'Off ice regular', 'Log off ice work 10 times.', 'office', 10),
    (33, 'streak-2', 'Habits', 'Two weeks in a row', 'Close your goal ring 2 weeks in a row.', 'streak2', 2),
    (34, 'streak-4', 'Habits', 'Four weeks in a row', 'Close your goal ring 4 weeks in a row.', 'streak4', 4),
    (35, 'challenge-5', 'Habits', 'Challenge accepted', 'Finish 5 weekly challenges.', 'challenges', 5),
    (36, 'club-1', 'With your club', 'First club event', 'Come to a club event.', 'events', 1),
    (37, 'club-5', 'With your club', 'Team regular', 'Come to club events on 5 days.', 'events', 5),
    (38, 'club-10', 'With your club', 'Always there', 'Come to club events on 10 days.', 'events', 10),
    (39, 'fund-1', 'With your club', 'First fundraiser', 'Help at a fundraiser.', 'funds', 1),
    (40, 'fund-5', 'With your club', 'Helping hands', 'Help at fundraisers on 5 days.', 'funds', 5),
    (41, 'finish-1', 'With your club', 'Finish line', 'Finish your team''s volunteer hours for a quarter.', 'finishes', 1),
    (42, 'comp-1', 'With your club', 'Team colors', 'Come to a competition with your club.', 'comps', 1))
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'group', f.grp, 'name', f.name, 'text', f.text, 'goal', f.goal,
      'progress', least(f.goal, case when f.metric in ('streak2', 'streak4') then coalesce((p_state ->> 'best')::integer, 0)
        else coalesce((select max(c.total) from cum c where c.metric = f.metric), 0) end),
      'times', case when f.grp in ('Time in the lodge', 'Again and again') then coalesce((select max(c.total) from cum c where c.metric = f.metric), 0) end,
      'earned', (select min(c.day) from cum c where c.metric = f.metric and c.total >= f.goal)) order by f.n), '[]'::jsonb)
  from defs f;
$$;

-- ---------- blade buddies, trails, moves and sticker packs ----------

-- The buddies a skater has earned, and the day they did: twenty from levels and four from trophies.
create function public.buddy_days(p_uid uuid, p_items public.xp_item[], p_state jsonb)
returns table (id text, day date)
language sql
stable
security definer
set search_path = ''
as $$
  select r.value, l.day from public.level_rewards r join public.level_days(p_state) l on l.level = r.level where r.kind = 'buddy'
  union all select 'reindeer', min(i.day) from unnest(p_items) i where i.kind = 'session' and i.eligible and extract(month from i.day) = 12 having count(*) > 0
  union all select 'mushroom', x.day from (select i.day, row_number() over (order by i.day, i.ref) as n from unnest(p_items) i where i.kind = 'stamp' and i.eligible) x where x.n = 5
  -- Ten different days, today at the latest: the phone writes these itself, so one write with ten of the same day isn't enough.
  union all select 'axolotl', x.day from (select w.day, row_number() over (order by w.day) as n from (select distinct (d ->> 'date')::date as day
    from public.warmups u cross join lateral jsonb_array_elements(u.done) d where u.user_id = p_uid and d ->> 'kind' = 'warm') w where w.day <= public.la_today()) x where x.n = 10
  union all select 'snowman', t.tenth_twenty_five from public.app_time t where t.user_id = p_uid and t.tenth_twenty_five is not null;
$$;

-- What's yours, what's picked, and which eggs are still closed.
create function public.my_extras()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  items public.xp_item[];
  st jsonb;
  lvl integer;
  p record;
begin
  perform public.ready_or_stop();
  items := public.all_items(me);
  st := public.progress_state(me, items);
  lvl := (st ->> 'level')::integer;
  select * into p from public.profiles where id = me;
  return jsonb_build_object('ok', true, 'level', lvl, 'buddy', p.buddy, 'trail', p.trail, 'move', p.move,
    'buddies', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'day', b.day, 'hatched', b.id = any(p.hatched)) order by b.day, b.id) from public.buddy_days(me, items, st) b), '[]'::jsonb),
    'trails', coalesce((select jsonb_agg(r.value order by r.level) from public.level_rewards r where r.kind = 'trail' and r.level <= lvl), '[]'::jsonb),
    'moves', coalesce((select jsonb_agg(r.value order by r.level) from public.level_rewards r where r.kind = 'move' and r.level <= lvl), '[]'::jsonb),
    'packs', coalesce((select jsonb_agg(r.value order by r.level) from public.level_rewards r where r.kind = 'stickers' and r.level <= lvl), '[]'::jsonb));
end;
$$;

-- A buddy, an ice trail or a move to skate with, or none (null). Only one that's yours. What was picked stays if a later change
-- to the log lowers the level, as a set does (0053).
create function public.pick_extra(p_kind text, p_id text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  items public.xp_item[];
  st jsonb;
  mine boolean;
begin
  perform public.ready_or_stop();
  if p_kind is null or p_kind not in ('buddy', 'trail', 'move') or char_length(p_id) > 20 then
    return jsonb_build_object('ok', false);
  end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || me::text, 0));
  if p_id is not null then
    items := public.all_items(me);
    st := public.progress_state(me, items);
    if p_kind = 'buddy' then
      mine := exists (select 1 from public.buddy_days(me, items, st) b where b.id = p_id);
    else
      mine := exists (select 1 from public.level_rewards r where r.kind = p_kind and r.value = p_id and r.level <= (st ->> 'level')::integer);
    end if;
    if not mine then
      return jsonb_build_object('ok', false, 'why', 'That one isn''t yours yet.');
    end if;
  end if;
  update public.profiles p set
    buddy = case when p_kind = 'buddy' then p_id else p.buddy end,
    trail = case when p_kind = 'trail' then p_id else p.trail end,
    move = case when p_kind = 'move' then p_id else p.move end,
    hatched = case when p_kind = 'buddy' and p_id is not null and not p_id = any(p.hatched) then p.hatched || p_id else p.hatched end
  where p.id = me;
  return jsonb_build_object('ok', true, 'kind', p_kind, 'id', p_id);
end;
$$;

-- An egg has opened, once for each buddy. The first one skates with you at once.
create function public.hatch_buddy(p_id text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  items public.xp_item[];
begin
  perform public.ready_or_stop();
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || me::text, 0));
  items := public.all_items(me);
  if p_id is null or not exists (select 1 from public.buddy_days(me, items, public.progress_state(me, items)) b where b.id = p_id) then
    return jsonb_build_object('ok', false);
  end if;
  update public.profiles p set hatched = p.hatched || p_id where p.id = me and not p_id = any(p.hatched);
  return jsonb_build_object('ok', true, 'new', found);
end;
$$;

-- The pack a sticker is in: the six everyone has, and three for each pack on the level road.
create function public.sticker_pack(p_sticker text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_sticker in ('star', 'snow', 'skate', 'heart', 'pine', 'fire') then 'all'
    when p_sticker in ('snowman', 'icecube', 'snowcloud') then 'snowflakes'
    when p_sticker in ('eight', 'swirl', 'loops') then 'tracings'
    when p_sticker in ('bulb', 'candle', 'sparkles') then 'lodge-lights'
    when p_sticker in ('lodge', 'cocoa', 'scarf') then 'winter-lodge'
    when p_sticker in ('penguin', 'fox', 'frog') then 'pond-friends'
    when p_sticker in ('aurora', 'moon', 'comet') then 'aurora'
  end;
$$;
alter table public.pond_stickers drop constraint pond_stickers_sticker_check;
alter table public.pond_stickers add constraint pond_stickers_sticker_check check (sticker in ('star', 'snow', 'skate', 'heart', 'pine', 'fire', 'snowman', 'icecube', 'snowcloud', 'eight', 'swirl', 'loops',
  'bulb', 'candle', 'sparkles', 'lodge', 'cocoa', 'scarf', 'penguin', 'fox', 'frog', 'aurora', 'moon', 'comet'));

-- What is kept about you here, for "Download everything".
create function public.my_extras_kept()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'picked', (select jsonb_build_object('buddy', p.buddy, 'trail', p.trail, 'move', p.move, 'hatched', p.hatched, 'level', p.level_now) from public.profiles p where p.id = auth.uid()),
    'time_in_app', (select to_jsonb(t) - 'user_id' from public.app_time t where t.user_id = auth.uid()),
    'double_xp', jsonb_build_object(
      'earned', coalesce((select jsonb_agg(jsonb_build_object('for', d.key, 'at', d.at) order by d.at, d.key) from public.double_earned d where d.user_id = auth.uid()), '[]'::jsonb),
      'used_on', coalesce((select jsonb_agg(f.day order by f.day) from public.fresh_ice_days f where f.user_id = auth.uid()), '[]'::jsonb)));
end;
$$;

-- ---------- functions that stay as they are but for a line or two ----------

-- Each is made again from its own text with one part swapped, so who may call it and whose rights it runs with stay as they
-- were. If a part isn't there, nothing here is kept and the message says which.
do $do$
declare
  part record;
  def text;
begin
  for part in select * from (values
    -- 1,300 XP a level after 25.
    (1, 'public.progress_state(uuid,public.xp_item[])', $w$cost := 100 + 50 * (lvl - 1);$w$, $w$cost := least(100 + 50 * (lvl - 1), 1300);$w$),
    (2, 'public.progress_state(uuid,public.xp_item[])', $w$'need', 100 + 50 * (lvl - 1),$w$, $w$'need', least(100 + 50 * (lvl - 1), 1300),$w$),
    -- Your progress hands over what you've earned since, and keeps your level for your friends.
    (3, 'public.my_progress(text)', E'\n STABLE ', E'\n VOLATILE '),
    (4, 'public.my_progress(text)', $w$  items := public.all_items(uid);
  st := public.progress_state(uid, items);
$w$, $w$  -- Not beside a fresh start, which clears what this would write.
  perform pg_advisory_xact_lock_shared(hashtextextended('start_fresh:' || uid::text, 0));
  items := public.all_items(uid);
  st := public.progress_state(uid, items);
  update public.profiles p set level_now = least((st ->> 'level')::integer, 1000) where p.id = uid and p.level_now is distinct from least((st ->> 'level')::integer, 1000);
  perform public.claim_double(uid, items, st);
$w$),
    -- A change to the ice: at most 3 tokens a week in all, and 3 held.
    (5, 'public.apply_change(bigint,uuid,text)', $w$select count(*) filter (where (e.at at time zone 'America/Los_Angeles')::date >= wk) into this_week from public.fresh_ice_earned e where e.user_id = c.by_user;$w$, $w$this_week := public.double_this_week(c.by_user);$w$),
    (6, 'public.apply_change(bigint,uuid,text)', $w$held := (select count(*) from public.fresh_ice_earned e where e.user_id = c.by_user) - (select count(*) from public.fresh_ice_days d where d.user_id = c.by_user);$w$, $w$held := public.double_held(c.by_user);$w$),
    (7, 'public.apply_change(bigint,uuid,text)', $w$this_week < 2 and$w$, $w$this_week < 3 and$w$),
    -- The inbox: levels after 25, Double XP, and eggs.
    (8, 'public.inbox_items(uuid)', $w$lv.total >= 100 * (g.n - 1) + 25 * (g.n - 1) * (g.n - 2)$w$, $w$lv.total >= public.level_xp(g.n)$w$),
    (9, 'public.inbox_items(uuid)', $w$'You earned a Fresh Ice token.'$w$, $w$'You earned Double XP.'$w$),
    (10, 'public.inbox_items(uuid)', $w$    union all select 'club:' || c.id, 'club', c.name || ' is ready'$w$, $w$    union all select 'double:' || d.key, 'double', 'You earned Double XP',
      case split_part(d.key, ':', 1) when 'week' then 'You finished your week' when 'level' then 'Level ' || split_part(d.key, ':', 2) when 'rink' then 'A new rink' when 'homework' then 'You finished your homework' else 'First Saturday of the month' end,
      (d.at at time zone 'America/Los_Angeles')::date from public.double_earned d where d.user_id = p_uid
    union all select 'egg:' || b.id, 'egg', 'A new buddy is waiting', 'Tap its egg to meet it', b.day
      from public.buddy_days(p_uid, items, st) b where not b.id = any((select p.hatched from public.profiles p where p.id = p_uid)::text[])
    union all select 'club:' || c.id, 'club', c.name || ' is ready'$w$),
    -- Friends: their level for the road, and their buddy.
    (11, 'public.my_friends()', $w$'outfit', p.outfit, 'wearing', p.wearing, 'on', public.online_step(p.id))$w$, $w$'outfit', p.outfit, 'wearing', p.wearing, 'level', p.level_now, 'buddy', p.buddy, 'on', public.online_step(p.id))$w$),
    (12, 'public.visit_pond(text)', $w$'outfit', p.outfit,$w$, $w$'outfit', p.outfit, 'buddy', p.buddy,$w$),
    -- A sticker from a pack is for those who have the pack.
    (13, 'public.leave_sticker(text,text)', $w$  if p_sticker is null or p_sticker not in ('star', 'snow', 'skate', 'heart', 'pine', 'fire') then$w$, $w$  if public.sticker_pack(p_sticker) is null or (public.sticker_pack(p_sticker) <> 'all' and not exists (
    select 1 from public.profiles w join public.level_rewards r on r.kind = 'stickers' and r.value = public.sticker_pack(p_sticker) and r.level <= w.level_now where w.id = me)) then$w$),
    -- A fresh start.
    (14, 'public.start_fresh()', $w$  delete from public.pages_opened where user_id = uid;$w$, $w$  delete from public.pages_opened where user_id = uid;
  delete from public.double_earned where user_id = uid;
  delete from public.app_time where user_id = uid;
  update public.profiles set buddy = null, trail = null, move = null, hatched = '{}', level_now = 1 where id = uid;$w$),
    -- Gold blades from level 50.
    (15, 'public.my_outfit()', $w$'stands', true)$w$, $w$'stands', true, 'gold', p.level_now >= 50)$w$),
    -- Friends and clubmates see the same kept level everywhere, so comparing two of them never says who has been back (the review, 2026-12-25).
    (16, 'public.friend_card(text)', $w$'level', case when public.safety_try('card', 60) then (public.progress_state(other, public.all_items(other)) ->> 'level')::integer end,$w$, $w$'level', p.level_now,$w$),
    (17, 'public.friend_profile(text)', $w$'level', st -> 'level',$w$, $w$'level', p.level_now,$w$),
    -- How long someone spends in the app is for them alone: the time trophies aren't among the ones others see (the review, 2026-12-25).
    (18, 'public.look_state(uuid)', $w$where b ->> 'earned' is not null)$w$, $w$where b ->> 'earned' is not null and b ->> 'group' <> 'Time in the lodge')$w$),
    -- A token for a change undone as wrong goes back if any is still held, whichever way it was earned.
    (19, 'public.revert_change(bigint,text,uuid)', $w$and (select count(*) from public.fresh_ice_earned x where x.user_id = e.user_id)
        > (select count(*) from public.fresh_ice_days d where d.user_id = e.user_id);$w$, $w$and public.double_held(e.user_id) > 0;$w$)
  ) v(n, fn, old, new) order by n loop
    def := pg_get_functiondef(part.fn::regprocedure);
    if (length(def) - length(replace(def, part.old, ''))) / length(part.old) <> 1 then
      raise exception '0080: part % of % isn''t there once', part.n, part.fn;
    end if;
    execute replace(def, part.old, part.new);
  end loop;
end $do$;

-- Everyone's level as it is now, so friends stand on the road at it from the start.
update public.profiles p set level_now = least((public.progress_state(p.id, public.all_items(p.id)) ->> 'level')::integer, 1000);

-- ---------- who may ask ----------

revoke execute on function public.level_xp(integer), public.level_days(jsonb), public.double_held(uuid), public.double_this_week(uuid), public.claim_double(uuid, public.xp_item[], jsonb),
  public.buddy_days(uuid, public.xp_item[], jsonb), public.sticker_pack(text) from public, anon, authenticated;
revoke execute on function public.minute_in_app(), public.my_extras(), public.pick_extra(text, text), public.hatch_buddy(text), public.my_extras_kept() from public, anon;
grant execute on function public.minute_in_app(), public.my_extras(), public.pick_extra(text, text), public.hatch_buddy(text) to authenticated;
grant execute on function public.my_extras_kept() to authenticated;
