-- Checks that 0046's fixes didn't take away what was there: the rows-per-account limits still hold when checked once a
-- statement, a row changed through "on conflict do update" at the limit is still never refused, and the word check
-- still lets ordinary skating words and emoji through. Run on a fresh copy of the migrated database. Made-up names.
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f4601', 'fix46.a@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000f4601', 'fix46_ada', '18+', now() - interval '3 days');
-- 4999 sessions and 1999 Jump Lab results already there.
set session_replication_role = replica;
insert into public.practice_sessions (user_id, id, date, minutes, saved_at, first_synced_at)
  select '00000000-0000-0000-0000-0000000f4601', 'f' || g, current_date - 400, 10, now(), now() from generate_series(1, 4999) g;
insert into public.jump_results (user_id, id, jump, level, tried, outcome, saved_at, first_synced_at)
  select '00000000-0000-0000-0000-0000000f4601', 'j' || g, 'waltz', 1, 1, 'fell', now(), now() from generate_series(1, 1999) g;
set session_replication_role = default;

select pg_temp.act_as('00000000-0000-0000-0000-0000000f4601');
do $$
begin
  -- Two at once would make 5001: refused, and neither is kept.
  begin
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('x1', current_date, 10, now()), ('x2', current_date, 10, now());
    raise exception 'TEST FAILED: two new sessions past the limit of 5000 were kept';
  exception when sqlstate '54000' then null;
  end;
  if exists (select 1 from public.practice_sessions where id in ('x1', 'x2')) then raise exception 'TEST FAILED: a refused session stayed'; end if;
  -- One more makes exactly 5000: kept. The next: refused.
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('x1', current_date, 10, now());
  begin
    insert into public.practice_sessions (id, date, minutes, saved_at) values ('x2', current_date, 10, now());
    raise exception 'TEST FAILED: session 5001 was kept';
  exception when sqlstate '54000' then null;
  end;
  -- At the limit, sending one that's there again (the phone's upsert) is never refused.
  insert into public.practice_sessions (id, date, minutes, saved_at) values ('x1', current_date, 20, now())
    on conflict (user_id, id) do update set minutes = excluded.minutes;
  if (select minutes from public.practice_sessions where id = 'x1') <> 20 then raise exception 'TEST FAILED: the upsert at the limit'; end if;
  -- Jump Lab: the 2000th is kept, the 2001st refused.
  insert into public.jump_results (id, jump, level, tried, outcome, saved_at) values ('jx1', 'waltz', 1, 1, 'fell', now());
  begin
    insert into public.jump_results (id, jump, level, tried, outcome, saved_at) values ('jx2', 'waltz', 1, 1, 'fell', now());
    raise exception 'TEST FAILED: Jump Lab result 2001 was kept';
  exception when sqlstate '54000' then null;
  end;
end;
$$;

-- Entries: the limit is 20000, and a new account's first entries go in.
do $$
begin
  insert into public.practice_entries (session_id, position, skill_id, landed) values ('x1', 0, 'pre-free-skate.waltz-jump', 1), ('x1', 1, 'pre-free-skate.waltz-jump', 2);
  if (select count(*) from public.practice_entries where session_id = 'x1') <> 2 then raise exception 'TEST FAILED: entries under the limit'; end if;
end;
$$;
reset role;
set session_replication_role = replica;
insert into public.practice_entries (user_id, session_id, position, skill_id, landed)
  select '00000000-0000-0000-0000-0000000f4601', 'f' || (g / 5 + 1), g % 5, 'pre-free-skate.waltz-jump', 1 from generate_series(1, 19998) g;
set session_replication_role = default;
select pg_temp.act_as('00000000-0000-0000-0000-0000000f4601');
do $$
begin
  begin
    insert into public.practice_entries (session_id, position, skill_id, landed) values ('x1', 2, 'pre-free-skate.waltz-jump', 1);
    raise exception 'TEST FAILED: entry 20001 was kept';
  exception when sqlstate '54000' then null;
  end;
end;
$$;

-- The word check: ordinary lines pass, as they did before 0046.
reset role;
do $$
declare t text;
begin
  foreach t in array array['Axels/Lutz', 'Lutz/flip, then loop', 'is lutz', 'Push it', 'Stop or not', 'Knees bent...arms out',
                           'Great job ❤️', 'Our family 👨‍👩‍👧', 'St. Paul FSC'] loop
    if public.clean_line(t, 80) is null then raise exception 'TEST FAILED: an ordinary line was refused: %', t; end if;
  end loop;
  foreach t in array array['f.u.c.k', 'sh-it', E'n\u2060azi', E'\uff50\uff4f\uff52\uff4e', E'\u200d', E'\u3000\u3000', E'\u2800', E'abc\u202e'] loop
    if public.clean_line(t, 80) is not null then raise exception 'TEST FAILED: a hidden blocked word or invisible line passed: %', t; end if;
  end loop;
end;
$$;
select 'ok' as result;
