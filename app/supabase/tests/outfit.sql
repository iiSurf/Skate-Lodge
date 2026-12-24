-- Tries to break the outfit editor in a real Postgres (CI runs it after the clubs checks). Made-up emails and names only.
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
  ('00000000-0000-0000-0000-0000000008a1', 'outfit.a@example.com'), ('00000000-0000-0000-0000-0000000008b1', 'outfit.b@example.com'),
  ('00000000-0000-0000-0000-0000000008c1', 'outfit.c@example.com');
update public.kill_switches set enabled = false where name = 'signups';
insert into public.profiles (id, username, age_band, created_at) values
  ('00000000-0000-0000-0000-0000000008a1', 'tess_toque', '18+', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000008b1', 'mo_mitten', '13-17', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000008c1', 'cy_camel', '18+', now() - interval '2 days');
select public.make_friends('00000000-0000-0000-0000-0000000008a1', '00000000-0000-0000-0000-0000000008b1');

-- ---------- only colours from the sets, every piece, nothing else ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a1');
do $$
declare
  good jsonb := '{"toque":"#1f7a4f","jacket":"#f4f4f0","pants":"#c8402f","gloves":"#7b4fc8","skates":"#1b1d22","skin":"#c08a63","hair":"#3b2a20"}';
  whole jsonb := '{"hair":"curls","hat":"off","eyes":"#5a9e5c","lids":"soft","lashes":"on","liner":"on","brows":"on","shadow":"#8d5bd6","lips":"#b3264a","cheeks":"#e8607a","gems":"on","beard":"short","freckles":"on","glasses":"on","hoops":"on"}';
  bad jsonb;
begin
  if public.my_outfit() ->> 'outfit' is not null then raise exception 'TEST FAILED: an outfit before one was saved'; end if;
  if (public.set_outfit(good || '{"jacket":"#123456"}') ->> 'ok')::boolean then raise exception 'TEST FAILED: a colour not in the set'; end if;
  if (public.set_outfit(good || '{"jacket":"#F4F4F0"}') ->> 'ok')::boolean then raise exception 'TEST FAILED: a colour in capitals'; end if;
  if (public.set_outfit(good || '{"skin":"#1f7a4f"}') ->> 'ok')::boolean then raise exception 'TEST FAILED: a clothes colour as a skin tone'; end if;
  if (public.set_outfit(good || '{"hair":"#7b4fc8"}') ->> 'ok')::boolean then raise exception 'TEST FAILED: a clothes colour as hair'; end if;
  if (public.set_outfit(good - 'gloves') ->> 'ok')::boolean then raise exception 'TEST FAILED: a piece missing'; end if;
  if (public.set_outfit(good || '{"note":"hi"}') ->> 'ok')::boolean then raise exception 'TEST FAILED: an extra key (typed words)'; end if;
  if (public.set_outfit(good || '{"toque":["#1f7a4f"]}') ->> 'ok')::boolean then raise exception 'TEST FAILED: a list as a colour'; end if;
  if (public.set_outfit(good || '{"toque":"<b>#1f7a4f</b>"}') ->> 'ok')::boolean then raise exception 'TEST FAILED: markup as a colour'; end if;
  if (public.set_outfit('"#1f7a4f"') ->> 'ok')::boolean then raise exception 'TEST FAILED: a bare string as an outfit'; end if;
  if (public.set_outfit('[]') ->> 'ok')::boolean then raise exception 'TEST FAILED: a list as an outfit'; end if;
  if public.my_outfit() ->> 'outfit' is not null then raise exception 'TEST FAILED: a refused outfit was kept'; end if;
  -- The look inside it (0072): only its own keys and choices, never words, and it comes back as it was saved.
  if (public.my_outfit() ->> 'looks')::boolean is distinct from true then raise exception 'TEST FAILED: the page isn''t told that looks can be saved'; end if;
  foreach bad in array array['{}', '[]', '"loose"', 'null', '{"hair":"mohawk"}', '{"hair":null}', '{"hair":["loose"]}', '{"hair":"loose","note":"hi"}', '{"eyes":"#123456"}', '{"eyes":"#5A9E5C"}',
      '{"lips":"#5a9e5c"}', '{"hat":"on"}', '{"gems":true}', '{"beard":"<b>full</b>"}', '{"hair":{"hair":"loose"}}', '{"look":{"hair":"loose"}}']::jsonb[] loop
    if (public.set_outfit(good || jsonb_build_object('look', bad)) ->> 'ok')::boolean then raise exception 'TEST FAILED: this passed as a look: %', bad; end if;
  end loop;
  if (public.set_outfit(good || '{"Look":{"hair":"loose"}}') ->> 'ok')::boolean then raise exception 'TEST FAILED: another key'; end if;
  if (public.set_outfit('{"look":{"hair":"loose"}}') ->> 'ok')::boolean then raise exception 'TEST FAILED: a look with no outfit'; end if;
  if not (public.set_outfit(good || jsonb_build_object('look', whole)) ->> 'ok')::boolean then raise exception 'TEST FAILED: a good look was refused'; end if;
  if public.my_outfit() -> 'outfit' is distinct from good || jsonb_build_object('look', whole) then raise exception 'TEST FAILED: the look came back changed'; end if;
  if not (public.set_outfit(good) ->> 'ok')::boolean then raise exception 'TEST FAILED: a good outfit was refused'; end if;
  if public.my_outfit() -> 'outfit' ? 'look' then raise exception 'TEST FAILED: the look stayed after it was taken off'; end if;
  if public.my_outfit() -> 'outfit' <> good then raise exception 'TEST FAILED: my outfit came back as %', public.my_outfit(); end if;
  -- Not by hand, around the server function.
  begin
    update public.profiles set outfit = good || '{"jacket":"#e8833a"}' where id = auth.uid();
    raise exception 'TEST FAILED: a skater set an outfit by hand';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- ---------- the database itself refuses a bad outfit, whoever writes it ----------
reset role;
do $$
begin
  begin
    update public.profiles set outfit = '{"toque":"#000000"}' where username = 'cy_camel';
    raise exception 'TEST FAILED: the table took a bad outfit';
  exception when check_violation then null;
  end;
end;
$$;

-- ---------- who sees it: friends and clubmates, as with the rest of the profile ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
do $$
begin
  if public.friend_profile('tess_toque') -> 'outfit' ->> 'gloves' <> '#7b4fc8' then raise exception 'TEST FAILED: a friend didn''t see the outfit: %', public.friend_profile('tess_toque'); end if;
  if public.my_outfit() ->> 'outfit' is not null then raise exception 'TEST FAILED: my_outfit gave someone else''s outfit'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008c1');
do $$
begin
  if public.friend_profile('tess_toque') <> '{"ok": false}' then raise exception 'TEST FAILED: a stranger saw the outfit'; end if;
end;
$$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000008b1');
select public.block_user('tess_toque');
do $$
begin
  if public.friend_profile('tess_toque') <> '{"ok": false}' then raise exception 'TEST FAILED: the outfit showed after a block'; end if;
end;
$$;

-- ---------- clearing, and nothing without two-step sign-in ----------
select pg_temp.act_as('00000000-0000-0000-0000-0000000008a1');
do $$
begin
  if not (public.set_outfit('null') ->> 'ok')::boolean then raise exception 'TEST FAILED: null was refused'; end if;
end;
$$;
-- In its own statement, after the change above.
do $$
begin
  if public.my_outfit() ->> 'outfit' is not null then raise exception 'TEST FAILED: null didn''t clear'; end if;
end;
$$;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000008a1', 'role', 'authenticated', 'aal', 'aal1')::text, false);
do $$
begin
  begin
    perform public.set_outfit('null');
    raise exception 'TEST FAILED: saved without two-step sign-in';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
end;
$$;
reset role;
set role anon;
do $$
begin
  begin
    perform public.my_outfit();
    raise exception 'TEST FAILED: a visitor read an outfit';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

select 'all outfit checks passed' as result;
