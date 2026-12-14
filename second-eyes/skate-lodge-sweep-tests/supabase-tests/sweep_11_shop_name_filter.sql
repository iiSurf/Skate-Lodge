-- Sweep 11: the shop-name filter ("no links, emails or phone numbers", 0031) can be walked round. Each BUG below is
-- reported separately; the file fails at the end if any was accepted.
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
-- sanity: the plain forms are refused
do $$
begin
  if (public.suggest_shop('Call 253 555 0199', 'kent', true, array['sharpening']) ->> 'ok')::boolean then raise exception 'TEST FAILED: plain phone accepted'; end if;
  if (public.suggest_shop('me@example.com', 'kent', true, array['sharpening']) ->> 'ok')::boolean then raise exception 'TEST FAILED: plain email accepted'; end if;
end;
$$;
-- the daily limit is 5, so reset it between tries by backdating
create function pg_temp.try(n text, label text) returns text language plpgsql as $$
declare r jsonb;
begin
  reset role;
  update public.shop_suggestions set created_at = now() - interval '2 days' where by_user = '00000000-0000-0000-0000-0000000b1101';
  perform pg_temp.act_as('00000000-0000-0000-0000-0000000b1101');
  r := public.suggest_shop(n, 'kent', true, array['sharpening']);
  if (r ->> 'ok')::boolean then return 'BUG: ' || label || ' accepted'; end if;
  return null;
end;
$$;
do $$
declare bad text[] := '{}'; x text;
begin
  for x in select pg_temp.try(v.n, v.l) from (values
    (E'Call ２０６５５５０１９９ now', 'full-width phone number in a shop name'),
    (E'skates＠gmail．com', 'full-width email in a shop name'),
    (E'Cheap skates at skates.shop', 'a web address ending .shop'),
    (E'Cheap⁠skates.c⁠om', 'a .com split by an invisible word joiner')
  ) v(n, l) loop
    if x is not null then bad := bad || x; end if;
  end loop;
  if cardinality(bad) > 0 then raise exception 'TEST FAILED: %', array_to_string(bad, '; '); end if;
end;
$$;
