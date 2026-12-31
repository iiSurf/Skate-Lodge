-- What the sweep of 2026-12-30 found in the database. Run after 0103. Safe while the old page is live, and safe to run twice.
-- "What could a stranger do with this?" is in LOG.md, 2026-12-30: nobody can call or read anything they couldn't before.

create or replace function pg_temp.swap(p_name text, variadic p_pairs text[]) returns void language plpgsql as $$
declare
  def text;
  was text;
  n integer;
begin
  select pg_get_functiondef(p.oid) into strict def from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_name;
  was := def;
  for i in 1 .. cardinality(p_pairs) by 2 loop
    continue when position(p_pairs[i + 1] in def) > 0;
    n := (length(def) - length(replace(def, p_pairs[i], ''))) / length(p_pairs[i]);
    if n <> 1 then
      raise exception '0104: % has the old words % times, not once: %', p_name, n, left(p_pairs[i], 80);
    end if;
    def := replace(def, p_pairs[i], p_pairs[i + 1]);
  end loop;
  if def <> was then
    execute def;
  end if;
end;
$$;

-- ---------- a quarter that's over keeps what was true then ----------

-- Its totals followed today's switches: taking practice hours or the team away from someone in winter took them out of autumn's summary, and the
-- nightly tidying wrote over their kept line. Now who it was asked of is written down the night after it ends.
alter table public.club_quarters add column if not exists closed date; -- when that was; null: not yet
alter table public.practice_totals add column if not exists asked boolean, add column if not exists on_team boolean;
update public.practice_totals t set asked = t.goal is not null, on_team = t.needed is not null where t.asked is null;
update public.club_quarters q set closed = public.la_today() where q.closed is null and q.ends < public.la_today()
  and exists (select 1 from public.practice_totals t where t.club_id = q.club_id and t.year = q.year and t.term = q.term);

create or replace function public.practice_lines(q public.club_quarters)
returns table (user_id uuid, goal integer, practiced integer, days_off integer, volunteer integer, needed integer) language sql stable security definer set search_path = '' as $$
  select m.user_id, case when w.asked and q.practice is not null then (s.st ->> 'goal')::integer end, coalesce((s.st ->> 'done')::integer, 0), coalesce((s.st ->> 'days_off')::integer, 0), h.served, case when w.team then q.needed end
  from public.club_members m left join public.practice_totals k on k.club_id = q.club_id and k.user_id = m.user_id and k.year = q.year and k.term = q.term
    cross join lateral (select case when q.closed is not null and q.ends < public.la_today() then coalesce(k.asked, false) else m.practice end as asked,
      case when q.closed is not null and q.ends < public.la_today() then coalesce(k.on_team, false) else m.on_team end as team) w
    cross join lateral (select public.practice_state(q.club_id, m.user_id, q) as st) s cross join lateral public.minutes_of(q.club_id, m.user_id, q.starts, q.ends) h
  where m.club_id = q.club_id and (w.asked or w.team);
$$;

create or replace function public.tidy_practice()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := public.la_today();
begin
  delete from public.practice_checkins c where c.at < now() - interval '14 days';
  delete from public.ice_kept k where k.date < today - 14;
  delete from public.practice_open o where o.came < now() - interval '2 days';
  delete from public.practice_nudges n where n.at < now() - interval '30 days';
  -- The night after a quarter ends its totals are written down, with who it was asked of, and kept up while the last requests are answered.
  -- One whose days were changed so it hasn't ended any more is open again.
  delete from public.practice_totals t using public.club_quarters q where q.club_id = t.club_id and q.year = t.year and q.term = t.term and q.ends >= today;
  update public.club_quarters q set closed = null where q.closed is not null and q.ends >= today;
  insert into public.practice_totals (club_id, user_id, year, term, ended, goal, practiced, days_off, volunteer, needed, asked, on_team)
    select q.club_id, l.user_id, q.year, q.term, q.ends, l.goal, l.practiced, l.days_off, l.volunteer, l.needed, m.practice, m.on_team from public.club_quarters q cross join lateral public.practice_lines(q) l
      join public.club_members m on m.club_id = q.club_id and m.user_id = l.user_id and (m.since at time zone 'America/Los_Angeles')::date <= q.ends
    where q.ends < today
    on conflict (club_id, user_id, year, term) do update set ended = excluded.ended, goal = excluded.goal, practiced = excluded.practiced, days_off = excluded.days_off, volunteer = excluded.volunteer, needed = excluded.needed;
  update public.club_quarters q set closed = today where q.closed is null and q.ends < today;
  -- 30 days after a quarter, or after a skate outside one, every rink, time of day and reason goes.
  delete from public.practice_times t where t.state <> 'yes' and t.day < today - 30 and not exists (select 1 from public.club_quarters q where q.club_id = t.club_id and t.day between q.starts and q.ends and q.ends >= today - 30);
  update public.practice_times t set bare = true, rink_id = null, came = null, went = null, filled_at = null, slots = null, seen_in = null, tracked = null
    where not t.bare and t.day < today - 30 and not exists (select 1 from public.club_quarters q where q.club_id = t.club_id and t.day between q.starts and q.ends and q.ends >= today - 30);
  update public.club_members m set practice_asked = array(select a from unnest(m.practice_asked) a where a > today - 200) where m.practice_asked <> '{}' and today - 200 >= any (m.practice_asked);
  update public.practice_off o set kind = null where o.kind is not null and o.to_day < today - 30 and not exists (select 1 from public.club_quarters q where q.club_id = o.club_id and o.from_day between q.starts and q.ends and q.ends >= today - 30);
  -- Like volunteer hours: the school year and two months more. The medals stay, and so do the totals, for 2 years.
  delete from public.practice_times t where public.school_year(t.day) < public.school_year(today - 60);
  delete from public.practice_off o where public.school_year(o.to_day) < public.school_year(today - 60);
  delete from public.practice_totals t where t.ended < today - 730;
  delete from public.club_history h where h.at < now() - interval '2 years';
end;
$$;

-- ---------- a club with no quarter yet starts at the one it's in ----------

-- By the usual days (usualDays in team/quarters.js). It was always autumn, so in winter the days offered had passed.
create or replace function public.usual_term(p_day date)
returns text language sql immutable set search_path = '' as $$
  select case when to_char(p_day, 'MMDD') between '0701' and '1211' then 'autumn' when to_char(p_day, 'MMDD') > '1211' or to_char(p_day, 'MMDD') < '0320' then 'winter' else 'spring' end;
$$;
revoke execute on function public.usual_term(date) from public, anon, authenticated;
select pg_temp.swap('practice_board', $w$coalesce(q.term, p_term, 'autumn')$w$, $w$coalesce(q.term, p_term, public.usual_term(public.la_today()))$w$);
select pg_temp.swap('team_hours', $w$coalesce(q.term, p_term, 'autumn')$w$, $w$coalesce(q.term, p_term, public.usual_term(public.la_today()))$w$);

-- ---------- a stay of more than 12 hours can be answered ----------

-- One is kept up to 24 hours (practice_times), so a yes to it was refused and it waited for good.
select pg_temp.swap('decide_practice', $w$p_minutes not between 0 and 720$w$, $w$p_minutes not between 0 and 1440$w$);

-- ---------- Home knows when a quarter is over ----------

-- It said "10 h behind" of one nobody can add to any more.
select pg_temp.swap('club_life', $w$'started', m.practice_started is not null, 'term', case when q.practice is not null then q.term end,$w$,
  $w$'started', m.practice_started is not null, 'ends', case when q.practice is not null then q.ends end, 'term', case when q.practice is not null then q.term end,$w$);

-- ---------- the club's page ----------

-- Its history has its own page (club_happened, 0102), and no page reads it from here. It was still read and sorted in full at every visit.
select pg_temp.swap('club_roster', $w$'[]'::jsonb) end,
    'history', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc)
        from (select k.*, row_number() over (partition by public.history_kind(k.action) order by k.at desc) as nth from public.club_history k where k.club_id = p_club and public.history_group(k.action) is not null) h
        where h.nth <= case public.history_kind(h.action) when 'all' then 50 else 25 end), '[]'::jsonb) end);$w$, $w$'[]'::jsonb) end -- the history: club_happened
  );$w$);
