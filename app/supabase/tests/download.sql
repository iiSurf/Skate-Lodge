-- Tries to break my_skate_extras() (0034), the part of "Download everything" that reads the skater's sharpening alerts
-- and the shops they suggested, confirmed or reported: only the caller's own rows, never anyone else's id, and nothing
-- before two-step sign-in or for a visitor. Made-up emails and names only.
\set ON_ERROR_STOP 1

create function pg_temp.act_as(uid uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
end;
$$;

reset role;
update public.kill_switches set enabled = true where name = 'signups';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000012a1', 'download.a@example.com'), ('00000000-0000-0000-0000-0000000012b1', 'download.b@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000012a1', 'dee_download', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000012b1', 'bex_downloadless', '18+', now() - interval '2 days');

-- Written as the database owner, as the app's own functions would write them.
insert into public.sharpen_alerts (user_id, pair_id, cut_at, minutes) values
  ('00000000-0000-0000-0000-0000000012a1', 'pair-dee', now() - interval '20 days', 900),
  ('00000000-0000-0000-0000-0000000012b1', 'pair-bo', now() - interval '20 days', 950);
insert into public.shop_suggestions (name, rink_id, at_rink, services, status, by_user, confirmed_by, live_at) values
  ('Dee Edge Corner', 'kent', true, array['sharpening'], 'live', '00000000-0000-0000-0000-0000000012a1', '00000000-0000-0000-0000-0000000012b1', now()),
  ('Bo Blade Bench', 'kent', false, array['fitting', 'sharpening'], 'live', '00000000-0000-0000-0000-0000000012b1', '00000000-0000-0000-0000-0000000012a1', now()),
  ('Bo Other Shop', 'bremerton', true, array['sharpening'], 'waiting', '00000000-0000-0000-0000-0000000012b1', null, null);
insert into public.shop_reports (shop, user_id) values
  ('l-download-test', '00000000-0000-0000-0000-0000000012a1'), ('l-download-other', '00000000-0000-0000-0000-0000000012b1');

-- ---------- the skater gets their own, and nothing about anyone else ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000012a1');
do $$
declare
  r jsonb := public.my_skate_extras();
begin
  if jsonb_array_length(r -> 'sharpen_alerts') <> 1 or r -> 'sharpen_alerts' -> 0 ->> 'pair' <> 'pair-dee' then
    raise exception 'TEST FAILED: my sharpening alerts weren''t mine alone: %', r -> 'sharpen_alerts';
  end if;
  if jsonb_array_length(r -> 'shop_suggestions') <> 2
     or (select count(*) from jsonb_array_elements(r -> 'shop_suggestions') x where x ->> 'you' = 'suggested' and x ->> 'name' = 'Dee Edge Corner') <> 1
     or (select count(*) from jsonb_array_elements(r -> 'shop_suggestions') x where x ->> 'you' = 'confirmed' and x ->> 'name' = 'Bo Blade Bench') <> 1 then
    raise exception 'TEST FAILED: the shops I suggested and confirmed weren''t all there, or others were: %', r -> 'shop_suggestions';
  end if;
  if jsonb_array_length(r -> 'shop_reports') <> 1 or r -> 'shop_reports' -> 0 ->> 'shop' <> 'l-download-test' then
    raise exception 'TEST FAILED: my shop reports weren''t mine alone: %', r -> 'shop_reports';
  end if;
  if position('00000000-0000-0000-0000-0000000012b1' in r::text) > 0 or position('Bo Other Shop' in r::text) > 0 then
    raise exception 'TEST FAILED: the download named another skater or their shop';
  end if;
  -- Another skater's action is a day, never a time: no suggested_at on a shop I only confirmed.
  if (select count(*) from jsonb_array_elements(r -> 'shop_suggestions') x where x ->> 'you' = 'confirmed' and x ? 'suggested_at') <> 0
     or (select count(*) from jsonb_array_elements(r -> 'shop_suggestions') x where x ->> 'you' = 'suggested' and x ->> 'live_on' !~ '^\d{4}-\d{2}-\d{2}$') <> 0 then
    raise exception 'TEST FAILED: the download gave the time of another skater''s action: %', r -> 'shop_suggestions';
  end if;
end;
$$;

-- ---------- not before two-step sign-in, and not for a visitor ----------
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000012a1', 'aal1');
do $$
begin
  perform public.my_skate_extras();
  raise exception 'TEST FAILED: the download was read without two-step sign-in';
exception when insufficient_privilege then null;
end;
$$;
-- Paused (closed, waiting to be deleted): nothing either.
reset role;
update public.profiles set closed_at = now() where id = '00000000-0000-0000-0000-0000000012a1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000012a1');
do $$
begin
  perform public.my_skate_extras();
  raise exception 'TEST FAILED: a paused account read its download';
exception when insufficient_privilege then null;
end;
$$;
-- A visitor, with no account's claims left over, so only the missing grant can stop it.
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
do $$
begin
  perform public.my_skate_extras();
  raise exception 'TEST FAILED: a visitor read a download';
exception when insufficient_privilege then null;
end;
$$;

reset role;
delete from auth.users where id in ('00000000-0000-0000-0000-0000000012a1', '00000000-0000-0000-0000-0000000012b1');
