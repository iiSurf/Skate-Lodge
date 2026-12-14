-- Audit 05: username rules in the database (SECURITY.md section 2: "Usernames cannot pretend: no admin, coach, staff or
-- skatelodge, no look-alikes of an existing name, and a word filter"). Made-up names only.
-- The passing checks come first; the block marked BUG at the end is expected to FAIL against the current code.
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
  ('00000000-0000-0000-0000-0000000a0501', 'audit05.one@example.com'),
  ('00000000-0000-0000-0000-0000000a0502', 'audit05.two@example.com'),
  ('00000000-0000-0000-0000-0000000a0503', 'audit05.three@example.com');
update public.kill_switches set enabled = false where name = 'signups';
-- An existing skater called "bam".
insert into public.profiles (id, username, age_band) values ('00000000-0000-0000-0000-0000000a0501', 'bam', '18+');

-- ---------- passing: what the rules already catch ----------
do $$
begin
  if public.username_problem('adrnin') is null then raise exception 'TEST FAILED: "adrnin" (rn for m) passed as admin'; end if;
  if public.username_problem('c0ach') is null then raise exception 'TEST FAILED: "c0ach" passed'; end if;
  if public.username_problem('skate_lodge') is null then raise exception 'TEST FAILED: "skate_lodge" passed'; end if;
  if public.username_problem('5taff') is null then raise exception 'TEST FAILED: "5taff" passed'; end if;
  if public.username_problem('barn') is null then raise exception 'TEST FAILED: "barn" passed although "bam" exists'; end if;
  if public.username_problem('Ice_Fan') is null then raise exception 'TEST FAILED: upper case passed the shape check'; end if;
  if public.username_problem('ab') is null then raise exception 'TEST FAILED: 2 letters passed'; end if;
  if public.username_problem(repeat('a', 21)) is null then raise exception 'TEST FAILED: 21 letters passed'; end if;
  if public.username_problem('ice_fan') is not null then raise exception 'TEST FAILED: an ordinary name was refused'; end if;
end;
$$;

-- create_my_profile lower-cases and trims, then applies the same rules, and takes the band from the sign-up.
select pg_temp.act_as('00000000-0000-0000-0000-0000000a0502');
do $$
declare msg text;
begin
  msg := public.create_my_profile('  C0ACH  ', '18+');
  if msg is null then raise exception 'TEST FAILED: create_my_profile took "c0ach"'; end if;
  msg := public.create_my_profile('  Rink_Rat  ', null);
  if msg is not null then raise exception 'TEST FAILED: create_my_profile refused a plain name: %', msg; end if;
end;
$$;
reset role;
do $$
begin
  if (select username from public.profiles where id = '00000000-0000-0000-0000-0000000a0502') is distinct from 'rink_rat' then
    raise exception 'TEST FAILED: the username wasn''t kept lower-cased and trimmed';
  end if;
end;
$$;

-- ---------- BUG: "_" is dropped only after "rn" and "vv" are read as "m" and "w" ----------
-- name_key drops "_" so "1ce_fan" counts as "ice_fan", but it reads "rn" as "m" before the "_" goes, so "r_n" is never
-- read as "m": "adr_nin" is not caught as "admin" (while "adrnin" is), and "bar_n" is not caught as a look-alike of the
-- existing "bam" (while "barn" is).
do $$
declare bad text := '';
begin
  if public.name_key('adr_nin') <> public.name_key('adrnin') then
    bad := bad || format('name_key(adr_nin)=%s but name_key(adrnin)=%s; ', public.name_key('adr_nin'), public.name_key('adrnin'));
  end if;
  if public.username_problem('adr_nin') is null then bad := bad || '"adr_nin" passed as a look-alike of admin; '; end if;
  if public.username_problem('bar_n') is null then bad := bad || '"bar_n" passed although "bam" exists; '; end if;
  if bad <> '' then raise exception 'TEST FAILED (BUG 05-a): %', bad; end if;
end;
$$;
