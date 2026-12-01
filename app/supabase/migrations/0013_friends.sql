-- Friends (the owner, 2026-11-30): by username, as a request the other skater accepts, or by QR code in person, which
-- makes friends at once because showing your code is your yes. Being friends shares a username, a colour and a title,
-- nothing about rinks. Who may ask: anyone, friends of friends or nobody; under 18, never wider than friends of friends
-- (clubmates later), except by showing your own code (the owner's decision). Blocks end friendships and requests.

-- ---------- tables ----------

alter table public.profiles add column who_may_ask text not null default 'anyone' check (who_may_ask in ('anyone', 'fof', 'nobody'));

-- One row per pair, the smaller id first.
create table public.friends (
  a uuid not null references auth.users on delete cascade,
  b uuid not null references auth.users on delete cascade,
  since timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index friends_b on public.friends (b);

create table public.friend_requests (
  from_id uuid not null references auth.users on delete cascade,
  to_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index friend_requests_to on public.friend_requests (to_id);

-- One live code per skater, 10 minutes, used once.
create table public.friend_codes (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  user_id uuid not null unique references auth.users on delete cascade,
  made_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.friends enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friend_codes enable row level security;
revoke all on public.friends, public.friend_requests, public.friend_codes from public, anon, authenticated;

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code'));

-- ---------- helpers (server functions only) ----------

create function public.are_friends(x uuid, y uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.friends f where f.a = least(x, y) and f.b = greatest(x, y));
$$;

create function public.friends_of_friends(x uuid, y uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friends f1 join public.friends f2
      on (case when f1.a = x then f1.b else f1.a end) = (case when f2.a = y then f2.b else f2.a end)
    where (f1.a = x or f1.b = x) and (f2.a = y or f2.b = y));
$$;

-- Whether asker may send target a request: no block either way, target not paused, and target's choice; under 18,
-- friends of friends at most.
create function public.may_ask(asker uuid, target uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
begin
  select p.who_may_ask, p.age_band, p.closed_at into t from public.profiles p where p.id = target;
  if not found or t.closed_at is not null or public.is_blocked_between(asker, target) then
    return false;
  end if;
  if t.who_may_ask = 'nobody' then
    return false;
  end if;
  if t.who_may_ask = 'fof' or t.age_band = '13-17' then
    return public.friends_of_friends(asker, target);
  end if;
  return true;
end;
$$;

create function public.make_friends(x uuid, y uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.friends (a, b) values (least(x, y), greatest(x, y)) on conflict do nothing;
  delete from public.friend_requests r where (r.from_id = x and r.to_id = y) or (r.from_id = y and r.to_id = x);
$$;

-- Blocking ends a friendship and any requests, both ways.
create function public.on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.friends f where f.a = least(new.user_id, new.blocked) and f.b = greatest(new.user_id, new.blocked);
  delete from public.friend_requests r
    where (r.from_id = new.user_id and r.to_id = new.blocked) or (r.from_id = new.blocked and r.to_id = new.user_id);
  return new;
end;
$$;
create trigger on_block after insert on public.blocks for each row execute function public.on_block();

create function public.ready_or_stop()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.account_ready() then
    raise exception 'Sign in with your code first.' using errcode = '42501';
  end if;
end;
$$;

-- ---------- for skaters ----------

-- The same answer whether or not the name exists, may be asked, or blocked you.
create function public.ask_friend(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  target uuid;
begin
  perform public.ready_or_stop();
  if not public.safety_try('ask', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  target := public.account_of(p_username);
  if target is not null and target <> me and not public.are_friends(me, target) and public.may_ask(me, target) then
    if exists (select 1 from public.friend_requests r where r.from_id = target and r.to_id = me) then
      perform public.make_friends(me, target);
    else
      insert into public.friend_requests (from_id, to_id) values (me, target) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.answer_request(p_username text, p_yes boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  asker uuid;
begin
  perform public.ready_or_stop();
  asker := public.account_of(p_username);
  if asker is null or not exists (select 1 from public.friend_requests r where r.from_id = asker and r.to_id = me) then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_yes, false) and not public.is_blocked_between(me, asker) then
    perform public.make_friends(me, asker);
  else
    delete from public.friend_requests r where r.from_id = asker and r.to_id = me;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function public.cancel_request(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  delete from public.friend_requests r where r.from_id = auth.uid() and r.to_id = public.account_of(p_username);
  return jsonb_build_object('ok', true);
end;
$$;

-- The other skater isn't told.
create function public.remove_friend(p_username text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid;
begin
  perform public.ready_or_stop();
  other := public.account_of(p_username);
  delete from public.friends f where f.a = least(auth.uid(), other) and f.b = greatest(auth.uid(), other);
  return jsonb_build_object('ok', true);
end;
$$;

create function public.set_who_may_ask(p_choice text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.ready_or_stop();
  if coalesce(p_choice, '') not in ('anyone', 'fof', 'nobody') then
    return jsonb_build_object('ok', false);
  end if;
  update public.profiles p
    set who_may_ask = case when p.age_band = '13-17' and p_choice = 'anyone' then 'fof' else p_choice end
    where p.id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- Your friends, who asked you, and whom you asked: username, avatar colour and passport title only. Paused accounts
-- don't show.
create function public.my_friends()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'title', p.title, 'since', f.since) order by p.username)
      from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
      where (f.a = me or f.b = me) and p.closed_at is null), '[]'::jsonb),
    'asked_me', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'title', p.title) order by r.at desc)
      from public.friend_requests r join public.profiles p on p.id = r.from_id
      where r.to_id = me and p.closed_at is null), '[]'::jsonb),
    'i_asked', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour) order by r.at desc)
      from public.friend_requests r join public.profiles p on p.id = r.to_id
      where r.from_id = me and p.closed_at is null), '[]'::jsonb),
    'who_may_ask', (select p.who_may_ask from public.profiles p where p.id = me),
    'adult', (select p.age_band = '18+' from public.profiles p where p.id = me));
end;
$$;

-- A new code, replacing any old one: 10 of 32 letters and digits, from the database's random UUIDs.
create function public.make_friend_code()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code text := '';
  v_until timestamptz := now() + interval '10 minutes';
begin
  perform public.ready_or_stop();
  for i in 0..9 loop
    v_code := v_code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  delete from public.friend_codes c where c.user_id = auth.uid() or c.expires_at < now();
  insert into public.friend_codes (code, user_id, expires_at) values (v_code, auth.uid(), v_until);
  return jsonb_build_object('code', v_code, 'expires_at', v_until);
end;
$$;

-- Scanning: once, before it runs out, never your own; 20 tries a day. A wrong, used, old or blocked code all answer the
-- same.
create function public.use_friend_code(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c record;
  who record;
begin
  perform public.ready_or_stop();
  if not public.safety_try('code', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if coalesce(p_code, '') !~ '^[A-HJ-NP-Z2-9]{10}$' then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  select * into c from public.friend_codes k where k.code = p_code and k.expires_at > now() for update;
  if not found or c.user_id = me then
    return jsonb_build_object('ok', false, 'why', case when found then 'own' else 'code' end);
  end if;
  select p.username, p.avatar_colour, p.closed_at into who from public.profiles p where p.id = c.user_id;
  if who.closed_at is not null or public.is_blocked_between(me, c.user_id) then
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  delete from public.friend_codes k where k.code = p_code;
  perform public.make_friends(me, c.user_id);
  return jsonb_build_object('ok', true, 'username', who.username, 'colour', who.avatar_colour);
end;
$$;

-- ---------- who may call what ----------

revoke execute on function public.are_friends(uuid, uuid), public.friends_of_friends(uuid, uuid), public.may_ask(uuid, uuid),
  public.make_friends(uuid, uuid), public.on_block(), public.ready_or_stop() from public, anon, authenticated;
revoke execute on function public.ask_friend(text), public.answer_request(text, boolean), public.cancel_request(text),
  public.remove_friend(text), public.set_who_may_ask(text), public.my_friends(), public.make_friend_code(),
  public.use_friend_code(text) from public, anon;
grant execute on function public.ask_friend(text), public.answer_request(text, boolean), public.cancel_request(text),
  public.remove_friend(text), public.set_who_may_ask(text), public.my_friends(), public.make_friend_code(),
  public.use_friend_code(text) to authenticated;
