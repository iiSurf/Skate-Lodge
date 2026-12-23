-- Tries to break naming your skater in a real Postgres (0051). Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000051a1', 'name.a@example.com'), ('00000000-0000-0000-0000-0000000051b1', 'name.b@example.com'),
  ('00000000-0000-0000-0000-0000000051c1', 'name.c@example.com'), ('00000000-0000-0000-0000-0000000051d1', 'name.d@example.com'),
  ('00000000-0000-0000-0000-0000000051f1', 'name.owner@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000051a1', 'nell_namer', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000051b1', 'finn_pal', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000051c1', 'stu_stranger', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000051d1', 'cleo_clubmate', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000051f1', 'olga_boss', '18+', now() - interval '2 days');
insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-0000000051f1', 'owner');
select public.make_friends('00000000-0000-0000-0000-0000000051a1', '00000000-0000-0000-0000-0000000051b1');
with c as (insert into public.clubs (name, status, asked_by) values ('Name Test Club', 'approved', '00000000-0000-0000-0000-0000000051a1') returning id)
insert into public.club_members (club_id, user_id, role)
select c.id, u.id::uuid, u.role from c, (values ('00000000-0000-0000-0000-0000000051a1', 'admin'), ('00000000-0000-0000-0000-0000000051d1', 'skater')) u(id, role);

-- ---------- what a name may be ----------
do $$
declare
  x text;
begin
  foreach x in array array['Biscuit', 'Zoë', 'Mary-Jane', 'O''Leary', 'Sir Spins A Lot', 'A', 'Łucja', 'Skillful Kit', 'Axel Lutz', 'Class Act', 'Miss Lutz', 'Mr Lutz'] loop
    if public.skater_name_problem(x) is not null then raise exception 'TEST FAILED: % was refused: %', x, public.skater_name_problem(x); end if;
  end loop;
  foreach x in array array['', ' ', 'Kit 5551234', 'kit@home', 'kit.com', 'a/b', '<b>Kit</b>', 'Kit_', '-Kit', 'Kit-', 'Kit  Kat', 'Seventeen Letters', E'Ki\u200bt', E'K\u0456t', E'\u202eKit', '★',
      'Shit', 'S h i t', 's-h-i-t', 'Shìt', 'SHÍT', 'Sh ít Kit', 'fu ck', 'Fück', 'Ştaff', 'Coach Kit', 'C-o-a-c-h', 'Cöach', 'Skate Lodge', 'Admin', E'Fuc\u0138', E'Shi\u0167', E'S\u0127it', E'Cun\u0167', E'\u014aigger', E'Coac\u0127', E'Ska\u0167e Lodge'] loop
    if public.skater_name_problem(x) is null then raise exception 'TEST FAILED: "%" was allowed', x; end if;
  end loop;
  begin
    update public.profiles set skater_name = 'call 555' where username = 'nell_namer';
    raise exception 'TEST FAILED: the table took a number';
  exception when check_violation then null;
  end;
end;
$$;

-- ---------- setting it ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000051a1');
do $$
declare v jsonb;
begin
  if public.my_outfit() ->> 'name' is not null or not public.my_outfit() ? 'name' then raise exception 'TEST FAILED: before a name: %', public.my_outfit(); end if;
  v := public.set_skater_name(E'  Mary   O\u2019Kit ');
  if v ->> 'name' is distinct from 'Mary O''Kit' then raise exception 'TEST FAILED: not tidied: %', v; end if;
  v := public.set_skater_name('Coach Kit');
  if (v ->> 'ok')::boolean then raise exception 'TEST FAILED: a kept name went in'; end if;
  begin
    update public.profiles set skater_name = 'Shit' where id = auth.uid();
    raise exception 'TEST FAILED: a name by hand, around the check';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.skater_name_problem('Kit');
    raise exception 'TEST FAILED: the word check can be tried without a limit';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.take_down_skater_name('nell_namer');
    raise exception 'TEST FAILED: a skater used the owner''s button';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
end;
$$;
do $$
begin
  if public.my_outfit() ->> 'name' is distinct from 'Mary O''Kit' then raise exception 'TEST FAILED: my name came back as %', public.my_outfit(); end if;
end;
$$;

-- ---------- who sees it: friends; not clubmates, strangers, or anyone after a block ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000051b1');
do $$
begin
  if public.friend_profile('nell_namer') ->> 'skater_name' is distinct from 'Mary O''Kit' then raise exception 'TEST FAILED: a friend didn''t see the name'; end if;
  if (select count(*) from public.profiles where skater_name is not null) <> 0 then raise exception 'TEST FAILED: names can be read straight from the table'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000051d1');
do $$
declare v jsonb := public.friend_profile('nell_namer');
begin
  if not (v ->> 'ok')::boolean then raise exception 'TEST FAILED: a clubmate can''t open the profile'; end if;
  if v ->> 'skater_name' is not null then raise exception 'TEST FAILED: a clubmate saw the name'; end if;
  -- A clubmate's report of a name carries none, so the name can't be fished for, and the owner sees only what a friend saw.
  perform public.report_account('nell_namer', 'name', null, false);
end;
$$;
reset role;
do $$
begin
  if (select r.about from public.account_reports r where r.reporter = '00000000-0000-0000-0000-0000000051d1') is not null then raise exception 'TEST FAILED: a clubmate''s report carried the name'; end if;
  delete from public.account_reports where reporter = '00000000-0000-0000-0000-0000000051d1';
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000051c1');
do $$
begin
  if public.friend_profile('nell_namer') <> '{"ok": false}' then raise exception 'TEST FAILED: a stranger saw the profile'; end if;
end;
$$;

-- ---------- reported, renamed, and still seen as it was ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000051b1');
do $$
begin
  if not (public.report_account('nell_namer', 'name', null, false) ->> 'ok')::boolean then raise exception 'TEST FAILED: the report was refused'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000051a1');
select public.set_skater_name('Nice Now');
-- A second report, with a block first, for another reason: the names saved stay.
select pg_temp.act_as('00000000-0000-0000-0000-0000000051b1');
select public.report_account('nell_namer', 'name', null, true);
select public.report_account('nell_namer', 'unkind', 'again', false);
select public.report_account('nell_namer', 'name', null, false);
select pg_temp.act_as('00000000-0000-0000-0000-0000000051f1');
do $$
declare a jsonb;
begin
  select x into a from jsonb_array_elements(public.review_reports() -> 'accounts') x where x ->> 'username' = 'nell_namer';
  if a -> 'skater_names' <> '["Mary O''Kit", "Nice Now"]' or a ->> 'skater_name' <> 'Nice Now' or a -> 'reasons' ->> 'name' <> '1' then raise exception 'TEST FAILED: the owner saw %', a; end if;
  perform public.take_down_skater_name('nell_namer');
end;
$$;
do $$
declare v jsonb := public.review_reports();
begin
  if (select x ->> 'skater_name' from jsonb_array_elements(v -> 'accounts') x where x ->> 'username' = 'nell_namer') is not null then raise exception 'TEST FAILED: the name wasn''t taken down'; end if;
  if v -> 'done' -> 0 ->> 'action' <> 'took down the skater name of' then raise exception 'TEST FAILED: the record says %', v -> 'done' -> 0; end if;
end;
$$;

-- A name taken down can't go back, however it's spelt; another can. The owner sees none that no friend reported.
select pg_temp.act_as('00000000-0000-0000-0000-0000000051a1');
do $$
begin
  if public.set_skater_name('NICE-now') ->> 'why' not like '%took that name down%' then raise exception 'TEST FAILED: a name taken down went back'; end if;
  if jsonb_path_query_array(public.my_skater_names(), '$[*] ? (@.taken_down == true).name') <> '["Nice Now"]' then raise exception 'TEST FAILED: the download has %', public.my_skater_names(); end if;
  if not (public.set_skater_name('Biscuit') ->> 'ok')::boolean then raise exception 'TEST FAILED: no other name after a take-down'; end if;
  begin
    perform 1 from public.skater_names_past;
    raise exception 'TEST FAILED: past names can be read';
  exception when insufficient_privilege then null;
  end;
end;
$$;
-- After a day only the one taken down is left, and nobody else's are in a download.
reset role;
update public.skater_names_past set ended_at = now() - interval '25 hours';
select public.forget_old_skater_names();
do $$
begin
  if (select string_agg(name, ',') from public.skater_names_past) is distinct from 'Nice Now' then raise exception 'TEST FAILED: past names left: %', (select string_agg(name, ',') from public.skater_names_past); end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000051d1');
do $$
begin
  if public.my_skater_names() <> '[]' then raise exception 'TEST FAILED: someone else''s past names came down'; end if;
end;
$$;
select public.set_skater_name('Quiet One');
select pg_temp.act_as('00000000-0000-0000-0000-0000000051c1');
select public.report_account('cleo_clubmate', 'name', null, false);
select pg_temp.act_as('00000000-0000-0000-0000-0000000051f1');
do $$
declare a jsonb;
begin
  select x into a from jsonb_array_elements(public.review_reports() -> 'accounts') x where x ->> 'username' = 'cleo_clubmate';
  if a is null or a ->> 'skater_name' is not null or a -> 'skater_names' <> '[]' then raise exception 'TEST FAILED: a stranger''s report showed the owner a name: %', a; end if;
end;
$$;

-- ---------- 10 tries a day, refused ones counted; taking your own name away is always allowed ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000051c1');
do $$
declare v jsonb;
begin
  for i in 1 .. 9 loop perform public.set_skater_name('Coach'); end loop;
  if not (public.set_skater_name('Tenth') ->> 'ok')::boolean then raise exception 'TEST FAILED: the tenth try was refused'; end if;
  v := public.set_skater_name('Eleventh');
  if (v ->> 'ok')::boolean or v ->> 'why' not like '%tomorrow%' then raise exception 'TEST FAILED: an eleventh try: %', v; end if;
  if not (public.set_skater_name('  ') ->> 'ok')::boolean then raise exception 'TEST FAILED: couldn''t take the name away'; end if;
end;
$$;
do $$
begin
  if public.my_outfit() ->> 'name' is not null then raise exception 'TEST FAILED: the name stayed'; end if;
end;
$$;

-- ---------- nobody without two-step sign-in, and no visitors ----------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000051a1', 'role', 'authenticated', 'aal', 'aal1')::text, false);
do $$
begin
  begin
    perform public.set_skater_name('Kit');
    raise exception 'TEST FAILED: named without two-step sign-in';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
end;
$$;
reset role;
set role anon;
do $$
begin
  begin
    perform public.set_skater_name('Kit');
    raise exception 'TEST FAILED: a visitor named a skater';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

select 'all skater name checks passed' as result;
