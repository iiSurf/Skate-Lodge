-- Sweep 11: a link with an invalid punycode name (https://xn--a.com) passes the server check (0031) and then crashes the page (shops.js:69).
\set ON_ERROR_STOP 1
\set ON_ERROR_STOP 1
create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;
reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000b1101', 'sw11.a@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values ('00000000-0000-0000-0000-0000000b1101', 'sw11_ada', '18+', now() - interval '20 days');
insert into public.rink_stamps (user_id, rink_id, first_visit, visits) values ('00000000-0000-0000-0000-0000000b1101', 'kent', current_date - 10, 2);
insert into public.stamp_second_days (user_id, rink_id) values ('00000000-0000-0000-0000-0000000b1101', 'kent');
select pg_temp.act_as('00000000-0000-0000-0000-0000000b1101');
do $$
begin
  if (public.suggest_shop('Punycode Skates', 'kent', true, array['sharpening'], 'https://xn--a.com/') ->> 'ok')::boolean then
    raise exception 'TEST FAILED: BUG: link https://xn--a.com/ accepted; new URL() throws on it in shops.js siteLink, which blanks the shop list';
  end if;
end;
$$;
