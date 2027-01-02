-- Tries to break "when the ice moves" (0017) in a real Postgres (CI runs it after the outfit checks). Made-up names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
-- Today at the rinks, and a day two days ahead.
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Los_Angeles')::date + n $$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000901', 'ice.a@example.com'), ('00000000-0000-0000-0000-000000000902', 'ice.b@example.com'),
  ('00000000-0000-0000-0000-000000000903', 'ice.c@example.com'), ('00000000-0000-0000-0000-000000000904', 'ice.d@example.com'),
  ('00000000-0000-0000-0000-000000000905', 'ice.e@example.com'), ('00000000-0000-0000-0000-000000000906', 'ice.f@example.com'),
  ('00000000-0000-0000-0000-000000000907', 'ice.g@example.com'), ('00000000-0000-0000-0000-000000000908', 'ice.h@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-000000000901', 'ana_axel', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000902', 'bo_bracket', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000903', 'cal_counter', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000904', 'dee_coach', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000905', 'eli_edge', '13-17', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000906', 'fay_flutter', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000907', 'gus_glide', '18+', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000908', 'hal_hop', '18+', now() - interval '3 days');
-- Stamps at Kent for A, B, F, G and H. C and E have none. D is a coach in an approved club.
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) select u::uuid, 'kent', current_date - 10, 2 from unnest(array[
  '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000902', '00000000-0000-0000-0000-000000000906',
  '00000000-0000-0000-0000-000000000907', '00000000-0000-0000-0000-000000000908']) u;
-- A stamp counts for schedule changes only with a second day and a first visit a week ago (0019).
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps on conflict do nothing;
insert into public.clubs (name, status) values ('Ice Test FSC', 'approved');
insert into public.club_members (club_id, user_id, role) select c.id, '00000000-0000-0000-0000-000000000904', 'coach' from public.clubs c where c.name = 'Ice Test FSC';

-- ---------- who may suggest, and only choices ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000903');
do $$
begin
  if (public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '18:00', '19:00') ->> 'ok')::boolean then
    raise exception 'TEST FAILED: a skater with no stamp suggested a change';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
do $$
declare r jsonb;
begin
  foreach r in array array[
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '25:00', '26:00'),
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '18:00', '18:20'),
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '12:00', '17:00'),
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '19:00', '18:00'),
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(40), '18:00', '19:00'),
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(-1), '18:00', '19:00'),
    public.suggest_change('add', 'kent', null, 'party', pg_temp.d(2), '18:00', '19:00'),
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '18:00', '19:00', null, 'come at 6 <b>now</b>'),
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '18:00', '19:00', -5),
    public.suggest_change('add', 'nowhere', null, 'freestyle', pg_temp.d(2), '18:00', '19:00'),
    public.suggest_change('rename', 'kent', null, 'freestyle', pg_temp.d(2), '18:00', '19:00'),
    public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '6pm', '7pm')]
  loop
    if (r ->> 'ok')::boolean then raise exception 'TEST FAILED: a bad suggestion was taken: %', r; end if;
  end loop;
  if not (public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '18:00', '19:00', 1200, null) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: a good suggestion was refused';
  end if;
end;
$$;
do $$
begin
  if jsonb_array_length(public.shared_week(pg_temp.d(0), pg_temp.d(6))) <> 0 then raise exception 'TEST FAILED: a suggestion showed before anyone confirmed it'; end if;
  if (public.suggest_change('add', 'kent', null, 'freestyle', pg_temp.d(2), '18:00', '19:00') ->> 'ok')::boolean then raise exception 'TEST FAILED: the same suggestion twice'; end if;
  perform set_config('t.add', public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting' -> 0 ->> 'id', false);
  if (public.confirm_change(current_setting('t.add')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: confirmed my own suggestion'; end if;
end;
$$;
-- C (no stamp, no pick) doesn't see it waiting; B confirms it.
select pg_temp.act_as('00000000-0000-0000-0000-000000000903');
do $$
begin
  if jsonb_array_length(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting') <> 0 then raise exception 'TEST FAILED: a stranger saw a waiting suggestion'; end if;
  if (public.confirm_change(current_setting('t.add')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: a skater with no stamp confirmed'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000902');
do $$
begin
  if not (public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting' -> 0 ->> 'may')::boolean then raise exception 'TEST FAILED: a stamp holder may not confirm'; end if;
  if not (public.confirm_change(current_setting('t.add')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: a stamp holder''s confirm was refused'; end if;
end;
$$;
do $$
declare w jsonb := public.shared_week(pg_temp.d(0), pg_temp.d(6));
begin
  if jsonb_array_length(w) <> 1 or w -> 0 ->> 'how' <> 'skaters' or w -> 0 ->> 'start' <> '18:00' or (w -> 0 ->> 'price')::int <> 1200 then
    raise exception 'TEST FAILED: the confirmed session was %', w;
  end if;
  if w::text ~ '(ana_axel|bo_bracket|0000-0000-0000-00000000090)' then raise exception 'TEST FAILED: a name or account in the week'; end if;
  perform set_config('t.sid', w -> 0 ->> 'id', false);
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
do $$
begin
  if (public.my_fresh_ice() ->> 'held')::int <> 1 then raise exception 'TEST FAILED: no token for a confirmed suggestion: %', public.my_fresh_ice(); end if;
  if not exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') i where i ->> 'key' like 'kept:%') then raise exception 'TEST FAILED: the helper wasn''t told'; end if;
  if not exists (select 1 from jsonb_array_elements(public.my_badges()) b where b ->> 'id' = 'keeper-1' and b ->> 'earned' is not null) then
    raise exception 'TEST FAILED: no Rink Keeper badge: %', public.my_badges();
  end if;
end;
$$;

-- ---------- picks and counts: only from 3, only of skaters who turned it on, only 18 and over (0019) ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000905');
select public.pick_shared(current_setting('t.sid')::uuid, true);
do $$
begin
  if (public.set_count_me(true) ->> 'ok')::boolean then raise exception 'TEST FAILED: a skater of 13 to 17 turned on counting'; end if;
  if (public.my_ice(pg_temp.d(0), pg_temp.d(6)) ->> 'may_count')::boolean then raise exception 'TEST FAILED: may_count for 13 to 17'; end if;
end;
$$;
reset role;
do $$
begin
  update public.profiles set count_me = true where id = '00000000-0000-0000-0000-000000000905';
  raise exception 'TEST FAILED: the table let a skater of 13 to 17 be counted';
exception when check_violation then null;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000906');
select public.pick_shared(current_setting('t.sid')::uuid, true), public.set_count_me(true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000907');
select public.pick_shared(current_setting('t.sid')::uuid, true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000903');
do $$
begin
  if public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts' ? current_setting('t.sid') then raise exception 'TEST FAILED: a count showed (E is 13 to 17, G didn''t turn it on)'; end if;
  if (public.pick_shared('00000000-0000-0000-0000-00000000abcd', true) ->> 'ok')::boolean then raise exception 'TEST FAILED: picked a session that doesn''t exist'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000907');
select public.set_count_me(true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000908');
select public.pick_shared(current_setting('t.sid')::uuid, true), public.set_count_me(true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000903');
do $$
begin
  if (public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'counts' ->> current_setting('t.sid'))::int <> 3 then raise exception 'TEST FAILED: the count of 3 was %', public.my_ice(pg_temp.d(0), pg_temp.d(6)); end if;
  if jsonb_array_length(public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'picks') <> 0 then raise exception 'TEST FAILED: someone else''s picks'; end if;
end;
$$;

-- ---------- a move, confirmed: the pickers hear, with no names ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
do $$
begin
  if not (public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(2), '19:00', '20:00', 1200, 'moved') ->> 'ok')::boolean then
    raise exception 'TEST FAILED: a move was refused';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000905');
do $$
declare v jsonb := public.my_ice(pg_temp.d(0), pg_temp.d(6));
begin
  if not (public.shared_week(pg_temp.d(0), pg_temp.d(6)) -> 0 ->> 'waiting')::boolean then raise exception 'TEST FAILED: no "may have changed"'; end if;
  if public.shared_week(pg_temp.d(0), pg_temp.d(6)) -> 0 ->> 'start' <> '18:00' then raise exception 'TEST FAILED: a waiting move changed the session'; end if;
  if jsonb_array_length(v -> 'waiting') <> 1 or (v -> 'waiting' -> 0 ->> 'may')::boolean then raise exception 'TEST FAILED: the picker''s view of the waiting move was %', v -> 'waiting'; end if;
  if (public.confirm_change((v -> 'waiting' -> 0 ->> 'id')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: a picker with no stamp confirmed'; end if;
  perform set_config('t.move', v -> 'waiting' -> 0 ->> 'id', false);
end;
$$;
-- G confirms (B confirmed A's last change this week, and the same pair can't again: 0018).
select pg_temp.act_as('00000000-0000-0000-0000-000000000907');
select public.confirm_change(current_setting('t.move')::bigint);
select pg_temp.act_as('00000000-0000-0000-0000-000000000905');
do $$
declare i jsonb;
begin
  select x into i from jsonb_array_elements(public.my_inbox() -> 'items') x where x ->> 'key' = 'ice:live:' || current_setting('t.move');
  if i is null then raise exception 'TEST FAILED: the picker got no alert: %', public.my_inbox(); end if;
  if i ->> 'detail' !~ 'Confirmed by 2 skaters' or i ->> 'detail' !~ 'was' then raise exception 'TEST FAILED: the alert said %', i; end if;
  if i #>> '{ice,how}' <> 'moved' or i #> '{ice,was}' = 'null' or i #> '{ice,now}' = 'null' or i #> '{ice,was}' = i #> '{ice,now}' or i #>> '{ice,by}' <> 'Confirmed by 2 skaters' then raise exception 'TEST FAILED: the alert''s bar: %', i; end if;
  if i::text ~ '(ana_axel|bo_bracket)' then raise exception 'TEST FAILED: a name in the alert'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
do $$
begin
  if (public.my_fresh_ice() ->> 'held')::int <> 2 then raise exception 'TEST FAILED: the second token of the week: %', public.my_fresh_ice(); end if;
end;
$$;

-- ---------- "This is wrong": 3 stamp holders undo it, and the token goes ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
do $$
begin
  if (public.report_change(current_setting('t.move')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: reported my own change'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000903');
do $$
begin
  if (public.report_change(current_setting('t.move')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: a skater with no stamp reported'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000906');
select public.report_change(current_setting('t.move')::bigint), public.report_change(current_setting('t.move')::bigint);
select pg_temp.act_as('00000000-0000-0000-0000-000000000907');
select public.report_change(current_setting('t.move')::bigint);
do $$
begin
  if public.shared_week(pg_temp.d(0), pg_temp.d(6)) -> 0 ->> 'start' <> '19:00' then raise exception 'TEST FAILED: undone by 2 reports (one skater twice)'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000908');
select public.report_change(current_setting('t.move')::bigint);
do $$
begin
  if public.shared_week(pg_temp.d(0), pg_temp.d(6)) -> 0 ->> 'start' <> '18:00' then raise exception 'TEST FAILED: 3 reports didn''t undo it'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
do $$
begin
  if (public.my_fresh_ice() ->> 'held')::int <> 1 then raise exception 'TEST FAILED: a token kept for a change undone as wrong'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000905');
do $$
begin
  if not exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') x where x ->> 'key' = 'ice:undone:' || current_setting('t.move') and x #>> '{ice,how}' = 'moved' and x #>> '{ice,by}' = 'A change was undone') then
    raise exception 'TEST FAILED: the picker wasn''t told it was undone';
  end if;
end;
$$;

-- ---------- back and forth earns nothing ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000902');
select public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(2), '20:00', '21:00', 1200);
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
select public.confirm_change((public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting' -> 0 ->> 'id')::bigint);
select pg_temp.act_as('00000000-0000-0000-0000-000000000902');
do $$
begin
  if (public.my_fresh_ice() ->> 'held')::int <> 1 then raise exception 'TEST FAILED: B''s first token'; end if;
  perform public.suggest_change('move', null, current_setting('t.sid')::uuid, 'freestyle', pg_temp.d(2), '18:00', '19:00', 1200);
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
do $$
begin
  -- A confirmed B's last change this week, so not this one (0018); F does.
  if (public.confirm_change((public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting' -> 0 ->> 'id')::bigint) ->> 'ok')::boolean then
    raise exception 'TEST FAILED: the same pair confirmed twice in a week';
  end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000906');
select public.confirm_change((public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'waiting' -> 0 ->> 'id')::bigint);
select pg_temp.act_as('00000000-0000-0000-0000-000000000902');
do $$
begin
  if public.shared_week(pg_temp.d(0), pg_temp.d(6)) -> 0 ->> 'start' <> '18:00' then raise exception 'TEST FAILED: F''s confirm didn''t go live'; end if;
  if (public.my_fresh_ice() ->> 'held')::int <> 1 then raise exception 'TEST FAILED: a token for changing it back: %', public.my_fresh_ice(); end if;
end;
$$;

-- ---------- a coach: live at once, and undo ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000904');
do $$
begin
  if not (public.suggest_change('cancel', null, current_setting('t.sid')::uuid) ->> 'live')::boolean then raise exception 'TEST FAILED: a coach''s cancel wasn''t live at once'; end if;
end;
$$;
do $$
begin
  if not (public.shared_week(pg_temp.d(0), pg_temp.d(6)) -> 0 ->> 'cancelled')::boolean then raise exception 'TEST FAILED: not cancelled'; end if;
  perform set_config('t.cancel', public.my_ice(pg_temp.d(0), pg_temp.d(6)) -> 'recent' -> current_setting('t.sid') ->> 'id', false);
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000905');
do $$
begin
  if not exists (select 1 from jsonb_array_elements(public.my_inbox() -> 'items') x where x ->> 'title' like 'Canceled:%' and x ->> 'detail' like '%Changed by a coach%'
      and x #>> '{ice,how}' = 'canceled' and x #> '{ice,now}' = 'null' and x #> '{ice,was}' <> 'null') then
    raise exception 'TEST FAILED: the cancel alert: %', public.my_inbox();
  end if;
  if (public.undo_change(current_setting('t.cancel')::bigint) ->> 'ok')::boolean then raise exception 'TEST FAILED: a skater undid a change'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000904');
select public.undo_change(current_setting('t.cancel')::bigint);
do $$
begin
  if (public.shared_week(pg_temp.d(0), pg_temp.d(6)) -> 0 ->> 'cancelled')::boolean then raise exception 'TEST FAILED: undo didn''t bring it back'; end if;
end;
$$;

-- ---------- limits ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000904');
do $$
declare i integer;
begin
  for i in 1..4 loop perform public.suggest_change('add', 'kent', null, 'public', pg_temp.d(3), lpad((8 + i)::text, 2, '0') || ':00', lpad((9 + i)::text, 2, '0') || ':00'); end loop;
end;
$$;
-- H has a Bremerton stamp too, so the 10-a-day limit is reached before the 6-a-day limit at one rink (0018).
reset role;
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values ('00000000-0000-0000-0000-000000000908', 'bremerton', current_date - 10, 2);
-- A stamp counts for schedule changes only with a second day and a first visit a week ago (0019).
insert into public.stamp_second_days (user_id, rink_id) select user_id, rink_id from public.rink_stamps on conflict do nothing;
select pg_temp.act_as('00000000-0000-0000-0000-000000000908');
do $$
declare
  ids uuid[] := array(select (x ->> 'id')::uuid from jsonb_array_elements(public.shared_week(pg_temp.d(3), pg_temp.d(3))) x where x ->> 'kind' = 'public');
  i integer;
begin
  if cardinality(ids) <> 4 then raise exception 'TEST FAILED: the coach''s 4 sessions: %', ids; end if;
  for i in 1..3 loop
    if not (public.suggest_change('cancel', null, ids[i]) ->> 'ok')::boolean then raise exception 'TEST FAILED: cancel % refused', i; end if;
  end loop;
  if (public.suggest_change('cancel', null, ids[4]) ->> 'ok')::boolean then raise exception 'TEST FAILED: a 4th cancel at one rink in a day'; end if;
  for i in 1..7 loop
    if not (public.suggest_change('add', case when i <= 4 then 'kent' else 'bremerton' end, null, 'adult', pg_temp.d(4),
            lpad((6 + i)::text, 2, '0') || ':00', lpad((7 + i)::text, 2, '0') || ':00') ->> 'ok')::boolean then
      raise exception 'TEST FAILED: add % refused', i;
    end if;
  end loop;
  if (public.suggest_change('add', 'kent', null, 'adult', pg_temp.d(5), '07:00', '08:00') ->> 'ok')::boolean then raise exception 'TEST FAILED: an 11th suggestion in a day'; end if;
end;
$$;

-- ---------- Fresh Ice: a day counts twice, up to 600 ----------
select pg_temp.act_as('00000000-0000-0000-0000-000000000901');
do $$
begin
  if (public.use_fresh_ice(pg_temp.d(-1)) ->> 'ok')::boolean or (public.use_fresh_ice(pg_temp.d(9)) ->> 'ok')::boolean then raise exception 'TEST FAILED: a token on a past or far day'; end if;
  if not (public.use_fresh_ice(pg_temp.d(0)) ->> 'ok')::boolean then raise exception 'TEST FAILED: using a token'; end if;
end;
$$;
do $$
begin
  if (public.use_fresh_ice(pg_temp.d(1)) ->> 'ok')::boolean then raise exception 'TEST FAILED: used a token I don''t have'; end if;
  if (public.my_fresh_ice() ->> 'held')::int <> 0 then raise exception 'TEST FAILED: held after using'; end if;
end;
$$;
reset role;
do $$
begin
  if (public.progress_state('00000000-0000-0000-0000-000000000901', public.all_items('00000000-0000-0000-0000-000000000901')) ->> 'cap')::int <> 600 then
    raise exception 'TEST FAILED: today''s limit on a Fresh Ice day';
  end if;
  if (public.progress_state('00000000-0000-0000-0000-000000000902', public.all_items('00000000-0000-0000-0000-000000000902')) ->> 'cap')::int <> 300 then
    raise exception 'TEST FAILED: the limit on an ordinary day';
  end if;
end;
$$;

-- ---------- the switch, visitors and the tables ----------
update public.kill_switches set enabled = false where name = 'shared_updates';
select pg_temp.act_as('00000000-0000-0000-0000-000000000904');
do $$
begin
  if (public.suggest_change('add', 'kent', null, 'stick', pg_temp.d(5), '10:00', '11:00') ->> 'ok')::boolean then raise exception 'TEST FAILED: a change with the switch off'; end if;
  begin
    perform 1 from public.shared_sessions;
    raise exception 'TEST FAILED: a skater read the sessions table directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.shared_picks;
    raise exception 'TEST FAILED: a skater read the picks table';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.apply_change(1, auth.uid(), 'coach');
    raise exception 'TEST FAILED: a skater called apply_change';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'shared_updates';
set role anon;
do $$
begin
  if jsonb_array_length(public.shared_week(pg_temp.d(0), pg_temp.d(6))) < 1 then raise exception 'TEST FAILED: a visitor can''t read the week'; end if;
  begin
    perform public.my_ice(pg_temp.d(0), pg_temp.d(6));
    raise exception 'TEST FAILED: a visitor read my_ice';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.suggest_change('add', 'kent', null, 'stick', pg_temp.d(5), '10:00', '11:00');
    raise exception 'TEST FAILED: a visitor suggested';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.tables_without_rules()) then raise exception 'TEST FAILED: a table has no rules'; end if;
end;
$$;

select 'all ice checks passed' as result;
