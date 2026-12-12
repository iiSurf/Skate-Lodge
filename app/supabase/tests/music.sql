-- Tries to break the music room's records (0032) in a real Postgres: a program's music settings and sections, and its
-- run-throughs counted by day. The music file itself never comes here. Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
create function pg_temp.refused(sql text, why text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when check_violation or not_null_violation or invalid_text_representation or program_limit_exceeded then
    return;
  end;
  raise exception 'TEST FAILED: %', why;
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000010a1', 'music.a@example.com'), ('00000000-0000-0000-0000-0000000010b1', 'music.b@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000010a1', 'mia_music', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000010b1', 'max_nosy', '13-17', now() - interval '2 days');

-- ---------- a skater keeps their music room ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000010a1');
do $$
begin
  -- A program from before the music room still saves: both start empty.
  insert into public.programs (id, name, kind, length_sec, updated_at) values ('p-1', 'Free skate', 'free', 150, now());
  if (select music from public.programs where id = 'p-1') <> '{}'::jsonb or (select runs from public.programs where id = 'p-1') <> '[]'::jsonb then
    raise exception 'TEST FAILED: an old program didn''t start with an empty music room';
  end if;
  update public.programs set
    music = '{"countdown":10,"speed":80,"sections":[{"id":"s-1","a":"e:e-1","b":"m:m-1","lead":3,"repeat":0,"speed":75}],"file":{"name":"Free skate cut (final).m4a","sec":151}}',
    runs = '[["2026-12-11",2,1,0],["2026-12-09",0,0,3]]',
    updated_at = now()
  where id = 'p-1';
  if (select music -> 'file' ->> 'name' from public.programs where id = 'p-1') <> 'Free skate cut (final).m4a'
     or jsonb_array_length((select runs from public.programs where id = 'p-1')) <> 2 then
    raise exception 'TEST FAILED: the music room''s choices were not kept';
  end if;
  -- No file chosen yet is kept as null.
  update public.programs set music = '{"countdown":0,"speed":100,"sections":[],"file":null}', updated_at = now() where id = 'p-1';
end;
$$;

-- ---------- nobody else reads or changes them ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000010b1');
do $$
begin
  if exists (select 1 from public.programs where id = 'p-1') then raise exception 'TEST FAILED: another skater read a music room'; end if;
  update public.programs set runs = '[["2026-12-11",100,0,0]]' where id = 'p-1';
end;
$$;
reset role;
do $$
begin
  if (select runs from public.programs where user_id = '00000000-0000-0000-0000-0000000010a1' and id = 'p-1') <> '[["2026-12-11",2,1,0],["2026-12-09",0,0,3]]'::jsonb then
    raise exception 'TEST FAILED: another skater changed someone''s run-throughs';
  end if;
end;
$$;

-- ---------- only the shapes the music room makes ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000010a1');
do $$
declare
  m text := $b$update public.programs set updated_at = now(), music = $b$;
  r text := $b$update public.programs set updated_at = now(), runs = $b$;
  sec text := '{"id":"s-1","a":"e:e-1","b":"e:e-2","lead":3,"repeat":3,"speed":80}';
begin
  perform pg_temp.refused(m || $q$'[]' where id = 'p-1'$q$, 'music that is a list');
  perform pg_temp.refused(m || $q$'{"countdown":7}' where id = 'p-1'$q$, 'a countdown that isn''t offered');
  perform pg_temp.refused(m || $q$'{"countdown":"10"}' where id = 'p-1'$q$, 'a countdown in words');
  perform pg_temp.refused(m || $q$'{"speed":50}' where id = 'p-1'$q$, 'a speed that isn''t offered');
  perform pg_temp.refused(m || $q$'{"volume":3}' where id = 'p-1'$q$, 'an extra key');
  perform pg_temp.refused(m || $q$'{"url":"https://example.com/song.mp3"}' where id = 'p-1'$q$, 'a link to a music file');
  perform pg_temp.refused(m || format($q$'{"sections":[%s]}' where id = 'p-1'$q$, replace(sec, '"e:e-1"', '"x:e-1"')), 'a section from something that isn''t an element or a moment');
  perform pg_temp.refused(m || format($q$'{"sections":[%s]}' where id = 'p-1'$q$, replace(sec, '"lead":3', '"lead":4')), 'a lead-in that isn''t offered');
  perform pg_temp.refused(m || format($q$'{"sections":[%s]}' where id = 'p-1'$q$, replace(sec, '"repeat":3', '"repeat":99')), 'a repeat that isn''t offered');
  perform pg_temp.refused(m || format($q$'{"sections":[%s]}' where id = 'p-1'$q$, replace(sec, '"speed":80', '"speed":80,"note":"hi"')), 'a section with an extra key');
  perform pg_temp.refused(m || format($q$'{"sections":[%s,%s]}' where id = 'p-1'$q$, sec, sec), 'two sections with one id');
  perform pg_temp.refused(m || format($q$'{"sections":[%s]}' where id = 'p-1'$q$,
    (select string_agg(replace(sec, '"s-1"', '"s-' || i || '"'), ',') from generate_series(1, 11) i)), 'eleven sections');
  perform pg_temp.refused(m || $q$'{"file":{"name":"","sec":100}}' where id = 'p-1'$q$, 'a file with no name');
  perform pg_temp.refused(m || $q$'{"file":{"name":"a\nb.mp3","sec":100}}' where id = 'p-1'$q$, 'a file name with a line break');
  perform pg_temp.refused(m || format($q$'{"file":{"name":"%s","sec":100}}' where id = 'p-1'$q$, repeat('x', 121)), 'a file name of 121 characters');
  perform pg_temp.refused(m || $q$'{"file":{"name":"a.mp3","sec":601}}' where id = 'p-1'$q$, 'a file of more than ten minutes');
  perform pg_temp.refused(m || $q$'{"file":{"name":"a.mp3","sec":12.5}}' where id = 'p-1'$q$, 'a file length that isn''t whole seconds');
  perform pg_temp.refused(m || $q$'{"file":{"name":"a.mp3","sec":100,"bytes":"AAAA"}}' where id = 'p-1'$q$, 'the music itself');
  perform pg_temp.refused(m || $q$null where id = 'p-1'$q$, 'no music at all');

  perform pg_temp.refused(r || $q$'{}' where id = 'p-1'$q$, 'run-throughs that aren''t a list');
  perform pg_temp.refused(r || $q$'[["2026-12-11",1,0]]' where id = 'p-1'$q$, 'a day of three numbers');
  perform pg_temp.refused(r || $q$'[["2026-12-11T06:15:00",1,0,0]]' where id = 'p-1'$q$, 'a run-through with a time of day');
  perform pg_temp.refused(r || $q$'[["2026-12-11",1,0,0,"kent"]]' where id = 'p-1'$q$, 'a run-through with a rink');
  perform pg_temp.refused(r || $q$'[["2026-02-30",1,0,0]]' where id = 'p-1'$q$, 'a day that doesn''t exist');
  perform pg_temp.refused(r || $q$'[["1999-12-31",1,0,0]]' where id = 'p-1'$q$, 'a day before 2000');
  perform pg_temp.refused(r || $q$'[["2026-12-11",101,0,0]]' where id = 'p-1'$q$, 'more than 100 in a day');
  perform pg_temp.refused(r || $q$'[["2026-12-11",-1,0,0]]' where id = 'p-1'$q$, 'a count below zero');
  perform pg_temp.refused(r || $q$'[["2026-12-11",1.5,0,0]]' where id = 'p-1'$q$, 'half a run-through');
  perform pg_temp.refused(r || $q$'[["2026-12-11","1",0,0]]' where id = 'p-1'$q$, 'a count in words');
  perform pg_temp.refused(r || $q$'[["2026-12-11",1,0,0],["2026-12-11",0,1,0]]' where id = 'p-1'$q$, 'one day twice');
  perform pg_temp.refused(r || format($q$'%s' where id = 'p-1'$q$,
    (select jsonb_agg(jsonb_build_array(to_char(date '2025-01-01' + i, 'YYYY-MM-DD'), 1, 0, 0)) from generate_series(0, 400) i)), '401 days');
  perform pg_temp.refused(r || $q$null where id = 'p-1'$q$, 'no run-throughs at all');

  -- 400 days is allowed.
  update public.programs set updated_at = now(), runs = (select jsonb_agg(jsonb_build_array(to_char(date '2025-01-01' + i, 'YYYY-MM-DD'), 1, 0, 0)) from generate_series(0, 399) i) where id = 'p-1';
  if jsonb_array_length((select runs from public.programs where id = 'p-1')) <> 400 then raise exception 'TEST FAILED: 400 days were refused'; end if;
end;
$$;

-- ---------- they go with the account ----------
reset role;
delete from auth.users where id in ('00000000-0000-0000-0000-0000000010a1', '00000000-0000-0000-0000-0000000010b1');
do $$
begin
  if exists (select 1 from public.programs where user_id = '00000000-0000-0000-0000-0000000010a1') then
    raise exception 'TEST FAILED: a music room outlived the account';
  end if;
end;
$$;
