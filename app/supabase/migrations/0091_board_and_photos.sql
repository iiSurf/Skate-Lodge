-- The executive board's own page, a new board in one save, and a member's own photo inside their club (the owner, 2026-12-26).
-- Run after 0090. Safe while the old pages are live, and safe to run twice. Photos stay switched off with the switch named 'photos' (0056).

alter table public.safety_tries drop constraint safety_tries_kind_check;
alter table public.safety_tries add constraint safety_tries_kind_check check (kind in ('block', 'report', 'ask', 'code', 'invite', 'cue', 'club', 'homework', 'share', 'clip', 'clipreply', 'name', 'look', 'skater', 'card', 'sticker', 'message', 'react', 'channel',
  'official', 'mention', 'photo', 'title', 'link', 'sign', 'people', 'pwcode', 'clipstart', 'life', 'fundraiser', 'date', 'order', 'orderpic', 'hours', 'approve', 'show', 'showstart', 'showwatch', 'showopen', 'dm', 'boardcard', 'newboard', 'clubphoto'));

-- ---------- 1. the year someone was voted in ----------

-- The school year a title, or the presidency, is for: 2026 is 2026 to 2027.
alter table public.club_members add column if not exists seat_year integer check (seat_year between 2020 and 2100);
update public.club_members m set seat_year = public.school_year(public.la_today()) where m.seat_year is null and (m.title is not null or m.role = 'admin');

-- A new title, or a new place on the board, is for this school year, or for the year of the board it joins when next year's has already been started; unless the same save says another.
create or replace function public.on_seat()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  -- Something new here, with no year said.
  fresh boolean := case when tg_op = 'INSERT' then new.seat_year is null
    else new.seat_year is not distinct from old.seat_year and (new.title is distinct from old.title or (new.role = 'admin') <> (old.role = 'admin') or new.board and not old.board) end;
begin
  if new.title is null and new.role <> 'admin' then
    new.seat_year := null;
  elsif fresh then
    new.seat_year := greatest(public.school_year(public.la_today()), (select max(m.seat_year) from public.club_members m where m.club_id = new.club_id and m.user_id <> new.user_id and (m.board or m.role = 'admin')),
      case when tg_op = 'UPDATE' and (old.board or old.role = 'admin') then old.seat_year end);
  end if;
  return new;
end;
$$;
drop trigger if exists on_seat on public.club_members;
create trigger on_seat before insert or update of title, role, board, seat_year on public.club_members for each row execute function public.on_seat();

-- ---------- 2. a board member's card ----------

-- Their own words, and only while they're on the board of that club. for_year: the board year it was written for, so a new year asks again.
create table if not exists public.club_board_cards (
  club_id bigint not null,
  user_id uuid not null,
  for_year integer,
  year text check (year in ('freshman', 'sophomore', 'junior', 'senior', 'masters', 'phd')),
  kind text check (kind in ('fact', 'memory')),
  words text check (char_length(words) between 1 and 120),
  at timestamptz not null default now(),
  primary key (club_id, user_id),
  foreign key (club_id, user_id) references public.club_members (club_id, user_id) on delete cascade,
  check ((kind is null) = (words is null))
);
alter table public.club_board_cards enable row level security;
revoke all on public.club_board_cards from public, anon, authenticated;

-- Looked at when the whole save is done, so a president who becomes a vice president in the same save keeps theirs.
create or replace function public.on_off_board()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.club_board_cards b where b.club_id = new.club_id and b.user_id = new.user_id
    and not exists (select 1 from public.club_members m where m.club_id = b.club_id and m.user_id = b.user_id and (m.board or m.role = 'admin'));
  return null;
end;
$$;
drop trigger if exists on_off_board on public.club_members;
create constraint trigger on_off_board after update on public.club_members deferrable initially deferred
  for each row when ((old.board or old.role = 'admin') and not (new.board or new.role = 'admin')) execute function public.on_off_board();

-- The board, for anyone in the club. The president sees everyone on it, even across a block, as they give the jobs.
create or replace function public.club_board(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mine text := public.my_role(p_club);
  yr integer := public.school_year(public.la_today());
begin
  perform public.ready_or_stop();
  if mine is null or not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'club', (select c.name from public.clubs c where c.id = p_club), 'president', mine = 'admin', 'year', yr,
    -- Clubs vote in spring for the year after, so from March the next one can be chosen.
    'years', case when extract(month from public.la_today()) between 3 and 6 then jsonb_build_array(yr, yr + 1) else jsonb_build_array(yr) end,
    'people', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'me', m.user_id = me,
        'president', m.role = 'admin', 'title', m.title, 'seat_year', m.seat_year, 'year', b.year, 'kind', b.kind, 'words', b.words, 'purchaser', m.purchaser)
        || case when m.user_id = me then jsonb_build_object('ask', b.user_id is null or b.for_year is distinct from m.seat_year) else '{}'::jsonb end
        order by m.role <> 'admin', m.title is null, lower(m.title), p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
      left join public.club_board_cards b on b.club_id = m.club_id and b.user_id = m.user_id
      where m.club_id = p_club and (m.board or m.role = 'admin') and (m.user_id = me or mine = 'admin' or not public.is_blocked_between(me, m.user_id))), '[]'::jsonb));
end;
$$;

create or replace function public.set_board_card(p_club bigint, p_year text, p_kind text, p_words text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v text := nullif(trim(coalesce(p_words, '')), '');
  seat integer;
begin
  perform public.ready_or_stop();
  select m.seat_year into seat from public.club_members m where m.club_id = p_club and m.user_id = auth.uid() for no key update;
  if not public.is_board(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if p_year is not null and p_year not in ('freshman', 'sophomore', 'junior', 'senior', 'masters', 'phd') or v is not null and coalesce(p_kind, '') not in ('fact', 'memory') then
    return jsonb_build_object('ok', false, 'why', 'pick');
  end if;
  if char_length(v) > 120 then
    return jsonb_build_object('ok', false, 'why', 'long');
  end if;
  if not public.safety_try('boardcard', 40) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  if v is not null then
    v := public.clean_line(v, 120);
    if v is null then
      return jsonb_build_object('ok', false, 'why', 'word');
    end if;
  end if;
  insert into public.club_board_cards as b (club_id, user_id, for_year, year, kind, words) values (p_club, auth.uid(), seat, p_year, case when v is not null then p_kind end, v)
    on conflict (club_id, user_id) do update set for_year = excluded.for_year, year = excluded.year, kind = excluded.kind, words = excluded.words, at = now();
  return jsonb_build_object('ok', true);
end;
$$;

-- The president can take the words off a card, never write any.
create or replace function public.clear_board_card(p_club bigint, p_username text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  other uuid := public.account_of(p_username);
begin
  perform public.ready_or_stop();
  if public.my_role(p_club) is distinct from 'admin' or other is null then
    return jsonb_build_object('ok', false);
  end if;
  update public.club_board_cards b set kind = null, words = null, at = now() where b.club_id = p_club and b.user_id = other and b.words is not null;
  if found then
    perform public.club_log(p_club, 'cleared the board card of ' || public.name_of(other));
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.report_board_card(p_club bigint, p_username text, p_block boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  other uuid := public.account_of(p_username);
  v text;
begin
  perform public.ready_or_stop();
  select b.words into v from public.club_board_cards b join public.club_members m on m.club_id = b.club_id and m.user_id = b.user_id and (m.board or m.role = 'admin')
    where b.club_id = p_club and b.user_id = other and other <> me and (public.my_role(p_club) = 'admin' or not public.is_blocked_between(me, other)); -- whoever sees it
  if v is null or not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return public.report_account(p_username, coalesce((select a.reason from public.account_reports a where a.reporter = me and a.reported = other), 'unkind'), left('Board card: ' || v, 200), coalesce(p_block, false));
end;
$$;

-- ---------- 3. a new board ----------

-- One save, all of it or none. p_list: [{"username", "title", "purchaser", "president"}]. Whoever was on the board and isn't in the list has their
-- title and jobs taken away. With nobody marked president, the caller stays the president.
create or replace function public.start_board(p_club bigint, p_year integer, p_list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  yr integer := public.school_year(public.la_today());
  boss uuid;
  x record;
  -- The same as in js/team/seats.js (tests/board.test.js).
  places constant text[] := array['VP of Internal Affairs', 'VP of Operations', 'Treasurer', 'Co-Fundraiser', 'Social Media Chair', 'Activities Chair', 'Recreational Team Chair'];
  v text;
  key text;
  seen uuid[] := '{}';
  n bigint;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  if p_year is null or not (p_year = yr or p_year = yr + 1 and extract(month from public.la_today()) between 3 and 6) then
    return jsonb_build_object('ok', false, 'why', 'year');
  end if;
  if p_list is null or jsonb_typeof(p_list) <> 'array' or jsonb_array_length(p_list) not between 1 and 30 then
    return jsonb_build_object('ok', false, 'why', 'list');
  end if;
  if not public.safety_try('newboard', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  perform 1 from public.club_members m where m.club_id = p_club order by m.user_id for update;
  -- Everything is looked at before anything is changed. Someone new on the board can make locked channels, as when a place is given on its own.
  for x in select public.account_of(e ->> 'username') as uid, e ->> 'username' as username, e ->> 'title' as title, coalesce(e ->> 'president' = 'true', false) as president, coalesce(e ->> 'purchaser' = 'true', false) as purchaser from jsonb_array_elements(p_list) e loop
    v := trim(regexp_replace(left(coalesce(x.title, ''), 60), '\s+', ' ', 'g'));
    if x.uid is null or x.uid = any (seen) or not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null where m.club_id = p_club and m.user_id = x.uid)
       -- A block stops giving somebody anything new, not keeping what they have, as in set_title and set_jobs.
       or (x.uid <> me and public.is_blocked_between(me, x.uid) and (x.president or not exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = x.uid and m.board and m.title = v and (m.purchaser or not x.purchaser)))) then
      return jsonb_build_object('ok', false, 'why', 'who', 'username', x.username);
    end if;
    seen := seen || x.uid;
    if x.president then
      if boss is not null then
        return jsonb_build_object('ok', false, 'why', 'list');
      end if;
      boss := x.uid;
      continue;
    end if;
    key := regexp_replace(lower(v), '[^a-z0-9]', '', 'g');
    if v !~ '^[A-Za-z0-9][A-Za-z0-9 &/.''-]*$' or char_length(v) not between 2 and 24 then
      return jsonb_build_object('ok', false, 'why', 'title', 'username', x.username);
    end if;
    if key in ('president', 'thepresident', 'clubpresident', 'official', 'you') or key like '%skatelodge%' then
      return jsonb_build_object('ok', false, 'why', 'kept', 'username', x.username);
    end if;
    if public.clean_line(v, 24) is null then
      return jsonb_build_object('ok', false, 'why', 'word', 'username', x.username);
    end if;
  end loop;
  -- The caller can't also have another title and stay the president.
  if boss is null and me = any (seen) then
    return jsonb_build_object('ok', false, 'why', 'list');
  end if;

  perform public.club_log(p_club, 'started the board for ' || p_year || ' to ' || (p_year + 1));
  -- Someone with one of the board's own places is off it too, even when their board job was switched off.
  for x in select m.user_id as uid, m.board from public.club_members m where m.club_id = p_club and (m.board or m.title = any (places)) and m.role <> 'admin' and m.user_id <> all (seen) order by m.user_id loop
    update public.club_members m set title = null, board = false, purchaser = false, can_lock = false where m.club_id = p_club and m.user_id = x.uid;
    perform public.club_log(p_club, case when x.board then 'took ' || public.name_of(x.uid) || ' off the executive board' else 'took away the title of ' || public.name_of(x.uid) end);
  end loop;
  if boss is not null and boss <> me then
    -- As set_president does, which would also find new people to run the locked channels before everyone has their place; that is done once, at the end.
    update public.club_members m set role = case when exists (select 1 from public.coach_links l where l.club_id = p_club and l.coach = m.user_id) then 'coach' else 'skater' end, title = null, can_lock = false, board = false, purchaser = false
      where m.club_id = p_club and m.role = 'admin';
    update public.club_members m set role = 'admin', title = null, can_lock = false, board = false, purchaser = false where m.club_id = p_club and m.user_id = boss;
    perform public.club_log(p_club, 'made ' || public.name_of(boss) || ' the president');
  end if;
  -- The year first, for everyone on it, so nobody's new title is given another.
  update public.club_members m set seat_year = p_year where m.club_id = p_club and (m.role = 'admin' or m.user_id = any (seen));
  for x in select public.account_of(e ->> 'username') as uid, trim(regexp_replace(left(e ->> 'title', 60), '\s+', ' ', 'g')) as title, coalesce(e ->> 'purchaser' = 'true', false) as purchaser, m.board as was_board, m.title as was_title, m.purchaser as was_purchaser
      from jsonb_array_elements(p_list) e join public.club_members m on m.club_id = p_club and m.user_id = public.account_of(e ->> 'username') where coalesce(e ->> 'president' = 'true', false) is false loop
    update public.club_members m set title = x.title, board = true, purchaser = x.purchaser, can_lock = m.can_lock or not m.board, seat_year = p_year where m.club_id = p_club and m.user_id = x.uid;
    if x.was_title is distinct from x.title then
      perform public.club_log(p_club, 'gave ' || public.name_of(x.uid) || ' the title ' || x.title);
    end if;
    if not x.was_board then
      perform public.club_log(p_club, 'put ' || public.name_of(x.uid) || ' on the executive board');
    end if;
    if x.was_purchaser <> x.purchaser then
      perform public.club_log(p_club, case when x.purchaser then 'made ' || public.name_of(x.uid) || ' a team purchaser' else 'stopped ' || public.name_of(x.uid) || ' being a team purchaser' end);
    end if;
  end loop;
  for n in select c.id from public.chats c where c.club_id = p_club and c.locked and c.ended_at is null order by c.id loop
    perform public.tend_channel(n);
  end loop;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- 4. a member's own photo, inside one club ----------

-- Locked by our server like every photo (server/messages.js). One for each club, gone when they leave it. Its own id, so a new photo is a new picture.
create table if not exists public.club_photos (
  club_id bigint not null,
  user_id uuid not null,
  id uuid not null unique,
  at timestamptz not null default now(),
  size integer not null,
  body text not null check (body ~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$' and char_length(body) between 200 and 90000),
  primary key (club_id, user_id),
  foreign key (club_id, user_id) references public.club_members (club_id, user_id) on delete cascade
);
alter table public.club_photos alter column body set storage external;
alter table public.club_photos enable row level security;
revoke all on public.club_photos from public, anon, authenticated;

-- A reported one: hidden from the club at once, and kept here until the owner has looked, even if its owner takes it down or leaves.
create table if not exists public.club_photo_reports (
  id uuid primary key,
  club_id bigint not null,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  state text not null default 'waiting' check (state in ('waiting', 'fine', 'down')),
  done_at timestamptz,
  body text,
  check ((state = 'waiting') = (body is not null))
);
create index if not exists club_photo_reports_user on public.club_photo_reports (user_id);
alter table public.club_photo_reports enable row level security;
revoke all on public.club_photo_reports from public, anon, authenticated;

-- May the caller see this one? Someone in the same club now, neither blocked; its own skater always.
create or replace function public.sees_club_photo(f public.club_photos)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.photos_on() and public.my_role(f.club_id) is not null and public.club_checked(f.club_id) and public.is_adult(f.user_id)
    and exists (select 1 from public.profiles p where p.id = f.user_id and p.closed_at is null)
    and (f.user_id = auth.uid() or (not public.is_blocked_between(auth.uid(), f.user_id)
      and not exists (select 1 from public.club_photo_reports r where r.id = f.id and r.state <> 'fine')));
$$;

-- For club_names(): which clubmates show a photo, and my own. Null while photos are off, or the club isn't checked.
create or replace function public.club_photo_ids(p_club bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when public.photos_on() and public.club_checked(p_club) and public.my_role(p_club) is not null then jsonb_build_object(
    'can', public.is_adult(auth.uid()),
    'waiting', exists (select 1 from public.club_photo_reports r where r.user_id = auth.uid() and r.state = 'waiting'),
    -- My own, reported: only I still see it.
    'hidden', exists (select 1 from public.club_photo_reports r join public.club_photos f on f.id = r.id where f.club_id = p_club and f.user_id = auth.uid() and r.state <> 'fine'),
    'ids', coalesce((select jsonb_object_agg(p.username, f.id) from public.club_photos f join public.profiles p on p.id = f.user_id where f.club_id = p_club and public.sees_club_photo(f)), '{}'::jsonb)) end;
$$;

create or replace function public.set_club_photo(p_club bigint, p_id uuid, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  perform 1 from public.club_members m where m.club_id = p_club and m.user_id = me for no key update;
  -- Their photo is held before the reports are looked at: one being reported or taken down this moment finishes first.
  perform 1 from public.club_photos f where f.club_id = p_club and f.user_id = me for update;
  if public.my_role(p_club) is null then
    return jsonb_build_object('ok', false);
  end if;
  if not public.photos_on() or not public.club_checked(p_club) then
    return jsonb_build_object('ok', false, 'why', 'photos');
  end if;
  if not public.is_adult(me) then
    return jsonb_build_object('ok', false, 'why', 'age');
  end if;
  if p_id is null or p_body is null or char_length(p_body) not between 200 and 90000 or p_body !~ '^1\.[0-9]{1,3}\.[A-Za-z0-9_-]+$'
     or exists (select 1 from public.club_photos f where f.id = p_id and (f.club_id <> p_club or f.user_id <> me)) or exists (select 1 from public.club_photo_reports r where r.id = p_id) then
    return jsonb_build_object('ok', false, 'why', 'photo');
  end if;
  -- One of theirs is waiting to be looked at: no new one until then.
  if exists (select 1 from public.club_photo_reports r where r.user_id = me and r.state = 'waiting') then
    return jsonb_build_object('ok', false, 'why', 'waiting');
  end if;
  if not public.safety_try('clubphoto', 20) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  -- Beside the channels' 250 MB (0056), and small enough that both fit on our plan.
  if (select coalesce(sum(f.size), 0) from public.club_photos f where not (f.club_id = p_club and f.user_id = me)) > 40000000 then
    return jsonb_build_object('ok', false, 'why', 'space');
  end if;
  insert into public.club_photos as f (club_id, user_id, id, size, body) values (p_club, me, p_id, char_length(p_body), p_body)
    -- The picture under one id never changes, so what the owner looked at is what the club sees.
    on conflict (club_id, user_id) do update set id = excluded.id, size = case when f.id = excluded.id then f.size else excluded.size end, body = case when f.id = excluded.id then f.body else excluded.body end, at = now();
  return jsonb_build_object('ok', true);
end;
$$;

-- My own, any time, even with photos switched off. The president can take down someone else's.
create or replace function public.drop_club_photo(p_club bigint, p_username text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  other uuid := case when p_username is null then auth.uid() else public.account_of(p_username) end;
begin
  perform public.ready_or_stop();
  if other is null or (other <> auth.uid() and public.my_role(p_club) is distinct from 'admin') then
    return jsonb_build_object('ok', false);
  end if;
  delete from public.club_photos f where f.club_id = p_club and f.user_id = other;
  if found and other <> auth.uid() then
    perform public.club_log(p_club, 'took down the club photo of ' || public.name_of(other));
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Up to twelve at once, still locked. Each is checked by itself; one that can't be seen is simply not there.
create or replace function public.read_club_photos(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object('ok', true, 'photos', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'club', f.club_id, 'body', f.body)) from public.club_photos f
    where f.id = any (p_ids[1:12]) and public.sees_club_photo(f)), '[]'::jsonb));
end;
$$;

create or replace function public.report_club_photo(p_id uuid, p_block boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  f public.club_photos;
  r jsonb;
begin
  perform public.ready_or_stop();
  -- The member first, then their photo, as when one is saved or an account is deleted: two people never wait for each other.
  perform 1 from public.club_members m join public.club_photos x on x.club_id = m.club_id and x.user_id = m.user_id where x.id = p_id for key share of m;
  select x.* into f from public.club_photos x where x.id = p_id and x.user_id <> me for key share of x;
  if f.id is null or not public.sees_club_photo(f) then
    return jsonb_build_object('ok', false, 'why', 'photo');
  end if;
  r := public.report_account(public.name_of(f.user_id), coalesce((select a.reason from public.account_reports a where a.reporter = me and a.reported = f.user_id), 'other'),
    left('Their photo in ' || (select c.name from public.clubs c where c.id = f.club_id), 200), coalesce(p_block, false));
  if not coalesce((r ->> 'ok')::boolean, false) then
    return r;
  end if;
  -- One the owner already looked at and found fine isn't hidden again.
  insert into public.club_photo_reports (id, club_id, user_id, body) values (f.id, f.club_id, f.user_id, f.body) on conflict (id) do nothing;
  return jsonb_build_object('ok', true, 'hidden', not public.sees_club_photo(f));
end;
$$;

-- For the owner: the ones waiting, one opened (written down each time), and what was decided.
create or replace function public.owner_club_photos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.owner_check();
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'username', public.name_of(r.user_id), 'club', (select c.name from public.clubs c where c.id = r.club_id), 'at', r.at) order by r.at, r.id)
    from public.club_photo_reports r where r.state = 'waiting'), '[]'::jsonb);
end;
$$;
create or replace function public.owner_club_photo(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v jsonb;
  v_name text;
begin
  perform public.owner_check();
  select jsonb_build_object('ok', true, 'club', r.club_id, 'body', r.body), public.name_of(r.user_id) into v, v_name from public.club_photo_reports r where r.id = p_id and r.state = 'waiting';
  if v is null then
    select jsonb_build_object('ok', true, 'club', (k.item ->> 'club_id')::bigint, 'body', k.body), k.item ->> 'from' into v, v_name from public.kept_photos k where k.id = p_id and k.item ? 'club_id';
  end if;
  if v is null then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.owner_actions (action, username) values ('opened a reported photo of', v_name);
  return v;
end;
$$;
-- The locked copy the law asks for (as owner_keep_photo).
create or replace function public.owner_keep_club_photo(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_name text;
begin
  perform public.owner_check();
  insert into public.kept_photos (id, item, body) select r.id, jsonb_build_object('club_id', r.club_id, 'uid', r.user_id, 'from', public.name_of(r.user_id), 'at', r.at,
      'email', (select u.email from auth.users u where u.id = r.user_id), 'club', (select c.name from public.clubs c where c.id = r.club_id)), r.body
    from public.club_photo_reports r where r.id = p_id and r.state = 'waiting' on conflict (id) do nothing;
  select k.item ->> 'from' into v_name from public.kept_photos k where k.id = p_id and k.item ? 'club_id';
  if v_name is null then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.owner_actions (action, username) values ('kept a reported photo of', v_name);
  return jsonb_build_object('ok', true);
end;
$$;
create or replace function public.owner_club_photo_done(p_id uuid, p_down boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  who uuid;
begin
  perform public.owner_check();
  if p_down is null then
    return jsonb_build_object('ok', false);
  end if;
  update public.club_photo_reports r set state = case when p_down then 'down' else 'fine' end, body = null, done_at = now() where r.id = p_id and r.state = 'waiting' returning r.user_id into who;
  if who is null then
    return jsonb_build_object('ok', false);
  end if;
  if p_down then
    delete from public.club_photos f where f.id = p_id;
  end if;
  insert into public.owner_actions (action, username) values (case when p_down then 'took down a club photo of' else 'found nothing wrong with a club photo of' end, public.name_of(who));
  return jsonb_build_object('ok', true);
end;
$$;
alter table public.owner_actions drop constraint owner_actions_action_check;
alter table public.owner_actions add constraint owner_actions_action_check
  check (action in ('paused', 'reopened', 'dismissed', 'deleted, under 13', 'deleted after 30 days', 'took down the skater name of', 'opened the reported messages of', 'opened a reported photo of', 'kept a reported photo of', 'made a new-password code for',
    'opened a reported video of', 'kept a reported video of', 'deleted a reported video of', 'found nothing wrong with a video of', 'deleted after 30 days, leaving a club with no president,', 'deleted their account, leaving a club with no president,',
    'took down a club photo of', 'found nothing wrong with a club photo of'));

-- ---------- 5. what the pages already ask for, with the new facts in it ----------

-- As in 0064, with which clubmates show a photo.
create or replace function public.club_names(p_club bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  mine text := public.my_role(p_club);
  whole boolean;
begin
  perform public.ready_or_stop();
  if mine is null then
    return jsonb_build_object('ok', false);
  end if;
  whole := mine = 'admin' or public.is_board(p_club);
  return jsonb_build_object('ok', true,
    'mine', (select m.name from public.club_members m where m.club_id = p_club and m.user_id = me),
    'names', coalesce((select jsonb_object_agg(p.username, case when whole or m.user_id = me or p.age_band = '18+' then m.name else public.first_word(m.name) end)
      from public.club_members m join public.profiles p on p.id = m.user_id
      where m.club_id = p_club and m.name is not null and (m.user_id = me or (p.closed_at is null and ((mine = 'admin' and (m.board or m.purchaser or m.can_lock or m.title is not null)) or not public.is_blocked_between(me, m.user_id))))), '{}'::jsonb),
    'photos', public.club_photo_ids(p_club),
    'asks', case when mine = 'admin' then coalesce((select jsonb_object_agg(p.username, a.name)
      from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and a.name is not null and (public.is_adult(a.user_id) or public.club_open_young(p_club)) and not public.is_blocked_between(me, a.user_id)), '{}'::jsonb) end);
end;
$$;

-- As in 0068, with my own place on the board, for the gold bar on Home.
create or replace function public.club_life(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  j record;
  q public.club_quarters;
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  select * into j from public.my_jobs(p_club);
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  q := public.quarter_now(p_club);
  return jsonb_build_object('ok', true, 'president', j.role = 'admin', 'board', j.board, 'purchaser', j.purchaser, 'on_team', j.on_team, 'today', today,
    'coming', coalesce((select jsonb_agg(to_jsonb(x) order by x.day, x.at nulls first, x.title) from (select * from public.club_days(p_club, today, today + 180) d
        where d.what <> 'order' or exists (select 1 from public.club_orders o where o.id = d.ref and o.closes_at > now()) order by d.day, d.at nulls first, d.title limit 4) x), '[]'::jsonb),
    'open', (select coalesce(sum(public.places_open(f)), 0) from public.club_fundraisers f where f.club_id = p_club and f.day >= today),
    'fundraisers', (select count(*) from public.club_fundraisers f where f.club_id = p_club and f.day >= today),
    'next', (select jsonb_build_object('name', x.name, 'day', x.day, 'at', coalesce(x.mine, x.starts), 'mine', x.mine is not null) from (
        select f.*, (select min(f.starts + make_interval(mins => f.each * p.slot)) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = me and public.slot_from(f, p.slot + 1) > now()) as mine
        from public.club_fundraisers f where f.club_id = p_club and public.slot_from(f, public.slots_in(f)) > now()) x order by x.mine is null, x.day, x.starts, x.id limit 1),
    'seat', (select jsonb_build_object('president', m.role = 'admin', 'title', m.title, 'year', m.seat_year) from public.club_members m where m.club_id = p_club and m.user_id = me and (m.board or m.role = 'admin')),
    'on_board', (select count(*) from public.club_members m join public.profiles u on u.id = m.user_id and u.closed_at is null where m.club_id = p_club and (m.board or m.role = 'admin') and (m.user_id = me or j.role = 'admin' or not public.is_blocked_between(me, m.user_id))),
    'hours', case when q.club_id is not null then (select jsonb_build_object('term', q.term, 'needed', q.needed, 'ends', q.ends, 'served', h.served, 'waiting', h.waiting) from public.minutes_of(p_club, me, q.starts, q.ends) h) end,
    'to_approve', case when j.board then public.hours_to_look_at(p_club) end,
    'order', (select jsonb_build_object('name', o.name, 'closes', o.closes_at, 'sent', exists (select 1 from public.orders_sent s where s.order_id = o.id and s.user_id = me))
      from public.club_orders o where o.club_id = p_club and o.opened_at is not null and o.closes_at > now() order by o.closes_at limit 1));
end;
$$;

-- As in 0056, but a block no longer keeps the president from taking a title or the locked channels away.
create or replace function public.set_title(p_club bigint, p_username text, p_title text, p_can_lock boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  other uuid := public.account_of(p_username);
  v text := nullif(trim(regexp_replace(left(coalesce(p_title, ''), 60), '\s+', ' ', 'g')), '');
  key text := regexp_replace(lower(coalesce(v, '')), '[^a-z0-9]', '', 'g');
  was record;
  n bigint;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or other is null or other = auth.uid() then
    return jsonb_build_object('ok', false);
  end if;
  if v is not null and (v !~ '^[A-Za-z0-9][A-Za-z0-9 &/.''-]*$' or char_length(v) not between 2 and 24) then
    return jsonb_build_object('ok', false, 'why', 'title');
  end if;
  -- "President" is only ever the president, and nobody in a club speaks for Skate Lodge.
  if key in ('president', 'thepresident', 'clubpresident', 'official', 'you') or key like '%skatelodge%' then
    return jsonb_build_object('ok', false, 'why', 'kept');
  end if;
  if v is not null and public.clean_line(v, 24) is null then
    return jsonb_build_object('ok', false, 'why', 'word');
  end if;
  if not public.safety_try('title', 100) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select m.title, m.can_lock into was from public.club_members m where m.club_id = p_club and m.user_id = other for update;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  -- A block either way stops giving a title or a job, never taking one away, as in set_jobs.
  if public.is_blocked_between(auth.uid(), other) and (v is not null and v is distinct from was.title or coalesce(p_can_lock, false) and not was.can_lock) then
    return jsonb_build_object('ok', false, 'why', 'take');
  end if;
  update public.club_members m set title = v, can_lock = coalesce(p_can_lock, false) where m.club_id = p_club and m.user_id = other;
  if was.title is distinct from v then
    perform public.club_log(p_club, case when v is null then 'took away the title of ' || public.name_of(other) else 'gave ' || public.name_of(other) || ' the title ' || v end);
  end if;
  if was.can_lock and not coalesce(p_can_lock, false) then
    for n in select q.chat_id from public.chat_people q join public.chats c on c.id = q.chat_id and c.club_id = p_club where q.user_id = other order by q.chat_id loop
      perform public.tend_channel(n);
    end loop;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0060, and next year's board stays next year's.
create or replace function public.set_president(p_club bigint, p_uid uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  was integer;
begin
  perform 1 from public.clubs c where c.id = p_club and c.status = 'approved' for no key update;
  if not found then
    return false;
  end if;
  perform 1 from public.club_members m where m.club_id = p_club and (m.user_id = p_uid or m.role = 'admin') order by m.user_id for update;
  if not exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
      where m.club_id = p_club and m.user_id = p_uid and m.role <> 'admin') then
    return false;
  end if;
  select m.seat_year into was from public.club_members m where m.club_id = p_club and m.role = 'admin';
  update public.club_members m set role = case when exists (select 1 from public.coach_links l where l.club_id = p_club and l.coach = m.user_id) then 'coach' else 'skater' end, title = null, can_lock = false, board = false, purchaser = false
    where m.club_id = p_club and m.role = 'admin';
  update public.club_members m set role = 'admin', title = null, can_lock = false, board = false, purchaser = false where m.club_id = p_club and m.user_id = p_uid;
  -- The board stays the board of its year, also when nobody else is on it yet.
  update public.club_members m set seat_year = greatest(m.seat_year, was) where m.club_id = p_club and m.user_id = p_uid;
  perform public.tend_channel(q.id) from (select c.id from public.chats c where c.club_id = p_club and c.locked and c.ended_at is null order by c.id) q;
  return true;
end;
$$;

-- As in 0079: the number beside Club members counts who the list shows.
create or replace function public.my_chats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  grown boolean;
  hide uuid[];
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"on": false}'::jsonb;
  end if;
  select p.age_band = '18+' into grown from public.profiles p where p.id = me;
  hide := public.hidden_from(me);
  return jsonb_build_object('on', true, 'photos', public.photos_on(), 'me', (select p.username from public.profiles p where p.id = me),
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'admin', m.role = 'admin', 'can_lock', k.checked_at is not null and (m.role = 'admin' or m.can_lock),
        'open_small', k.open_small, 'people', (select count(*) from public.club_members o join public.profiles p on p.id = o.user_id and p.closed_at is null where o.club_id = k.id and (o.user_id <> all (hide) or (m.role = 'admin' and (o.board or o.purchaser or o.can_lock or o.title is not null)))),
        'channels', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'main', c.main, 'locked', c.locked,
            'can_write', public.channel_big_enough(c.id), 'new', public.new_in_chat(me, c.id, coalesce(q.since, m.since), hide)) order by c.locked, c.main desc, c.name, c.id)
          from public.chats c left join public.chat_people q on q.chat_id = c.id and q.user_id = me
          where c.club_id = k.id and c.ended_at is null and (not c.locked or q.user_id is not null)), '[]'::jsonb)) order by k.name)
      from public.club_members m join public.clubs k on k.id = m.club_id and k.status = 'approved'
      where m.user_id = me), '[]'::jsonb),
    'friends', coalesce((select jsonb_agg(z.who order by z.at desc nulls last, z.name) from (
      select l.at, p.username as name, jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'on', public.online_step(p.id), 'chat', c.id, 'can_write', (p.age_band = '18+') = grown, 'last', l.at,
        'new', case when c.id is null then 0 else public.new_in_chat(me, c.id, '-infinity', hide) end) as who
      from public.friends f join public.profiles p on p.id = case when f.a = me then f.b else f.a end
      left join public.chats c on c.a = f.a and c.b = f.b and c.ended_at is null
      left join lateral (select x.at from public.messages x where x.chat_id = c.id and x.gone_at is null order by x.seq desc limit 1) l on true
      where (f.a = me or f.b = me) and p.id <> all (hide)
      union all
      -- A clubmate who isn't a friend, once there are words between you. "club" is one you share; whether they're on is for friends.
      select l.at, p.username, jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'on', null, 'club', public.shared_club(me, p.id),
        'chat', c.id, 'can_write', public.can_dm(me, p.id), 'last', l.at, 'new', public.new_in_chat(me, c.id, '-infinity', hide))
      from public.chats c join public.profiles p on p.id = case when c.a = me then c.b else c.a end
      cross join lateral (select x.at from public.messages x where x.chat_id = c.id and x.gone_at is null order by x.seq desc limit 1) l
      where (c.a = me or c.b = me) and p.id <> all (hide) and not public.are_friends(c.a, c.b) and public.can_read_chat(me, c.id)) z), '[]'::jsonb),
    -- Chats that closed with words from the other person in them: nobody can read them, but they can still be reported.
    'closed', coalesce((select jsonb_agg(p.username order by p.username) from public.chats c
      join public.profiles p on p.id = case when c.a = me then c.b else c.a end
      where (c.a = me or c.b = me) and (p.id = any (hide) or not public.can_read_chat(me, c.id))
        and exists (select 1 from public.messages x where x.chat_id = c.id and x.sender = p.id and (x.body is not null or x.fwd is not null))), '[]'::jsonb),
    -- The same for channels deleted or left in the last 14 days: who wrote what this skater could see there.
    'closed_channels', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'club', z.club, 'who', z.who) order by z.club, z.name) from (
      select c.id, c.name, k.name as club, (select jsonb_agg(p.username order by p.username) from (select x.sender, min(x.at) as at from public.messages x
          where x.chat_id = c.id and not x.official and x.sender <> me and (x.body is not null or x.fwd is not null or x.photo) group by x.sender) w
          join public.profiles p on p.id = w.sender
          where exists (select 1 from public.messages x where x.sender = w.sender and x.at = w.at and x.chat_id = c.id and not x.official and public.could_see(me, x))) as who
        from public.chat_reads h join public.chats c on c.id = h.chat_id join public.clubs k on k.id = c.club_id
        where h.user_id = me and (c.ended_at is not null or h.left_at is not null) and least(c.ended_at, h.left_at) > now() - interval '14 days' offset 0) z -- offset 0: who is worked out once
      where z.who is not null), '[]'::jsonb));
end;
$$;

-- As in 0060, and it says why when a block stops it.
create or replace function public.set_jobs(p_club bigint, p_username text, p_board boolean, p_purchaser boolean, p_team boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  other uuid := public.account_of(p_username);
  was public.club_members;
begin
  perform public.ready_or_stop();
  perform 1 from public.clubs c where c.id = p_club for no key update;
  if public.my_role(p_club) is distinct from 'admin' or not public.in_club_life(p_club) or other is null then
    return jsonb_build_object('ok', false);
  end if;
  if not public.safety_try('title', 100) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  select * into was from public.club_members m where m.club_id = p_club and m.user_id = other for no key update;
  -- A block either way stops giving a job, never taking one away: nobody keeps one by blocking the president.
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  if (other <> auth.uid() and public.is_blocked_between(auth.uid(), other) and ((coalesce(p_board, false) and not was.board) or (coalesce(p_purchaser, false) and not was.purchaser) or (coalesce(p_team, false) and not was.on_team))) then
    return jsonb_build_object('ok', false, 'why', 'take');
  end if;
  -- The president can do both jobs already; only the team is a choice for them.
  update public.club_members m set board = coalesce(p_board, false) and m.role <> 'admin', purchaser = coalesce(p_purchaser, false) and m.role <> 'admin', on_team = coalesce(p_team, false)
    where m.club_id = p_club and m.user_id = other;
  if was.role <> 'admin' and was.board <> coalesce(p_board, false) then
    perform public.club_log(p_club, case when p_board then 'put ' || public.name_of(other) || ' on the executive board' else 'took ' || public.name_of(other) || ' off the executive board' end);
  end if;
  if was.role <> 'admin' and was.purchaser <> coalesce(p_purchaser, false) then
    perform public.club_log(p_club, case when p_purchaser then 'made ' || public.name_of(other) || ' a team purchaser' else 'stopped ' || public.name_of(other) || ' being a team purchaser' end);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- As in 0060 and 0079: the president sees everyone with a title or a job, across a block too, so it can be taken away.
create or replace function public.club_roster(p_club bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me text := public.my_role(p_club);
begin
  perform public.ready_or_stop();
  if me is null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'role', me,
    'name', (select c.name from public.clubs c where c.id = p_club),
    'checked', public.club_checked(p_club), 'grown', case when me = 'admin' then public.club_open_young(p_club) end,
    'page', case when me = 'admin' then (select c.page from public.clubs c where c.id = p_club) end,
    'general', (select x.id from public.chats x where x.club_id = p_club and x.main),
    'short', (select c.short_name from public.clubs c where c.id = p_club), 'logo', (select c.logo_at from public.clubs c where c.id = p_club),
    'members', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'role', m.role, 'title', m.title,
        'me', m.user_id = auth.uid(), 'my_coach', exists (select 1 from public.coach_links l where l.coach = m.user_id and l.student = auth.uid()))
        || case when me = 'admin' then jsonb_build_object('can_lock', m.can_lock) || case when public.club_life_on() then jsonb_build_object('board', m.board, 'purchaser', m.purchaser, 'on_team', m.on_team) else '{}'::jsonb end else '{}'::jsonb end
        order by m.role <> 'admin', m.title is null, (m.role = 'skater'), p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id
      -- The president always sees who holds a job, even across a block, so it can be taken away.
      where m.club_id = p_club and p.closed_at is null and (m.user_id = auth.uid() or (me = 'admin' and (m.board or m.purchaser or m.can_lock or m.title is not null)) or not public.is_blocked_between(auth.uid(), m.user_id))), '[]'::jsonb),
    'link', case when me = 'admin' then (select jsonb_build_object('code', l.code, 'until', l.expires_at, 'most', l.most, 'used', case when public.club_checked(p_club) then l.used end, 'ask', l.ask)
      from public.club_links l where l.club_id = p_club and l.expires_at > now()) end,
    'asks', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing, 'at', a.at) order by a.at, p.username)
      from public.club_asks a join public.profiles p on p.id = a.user_id and p.closed_at is null
      where a.club_id = p_club and a.no_at is null and (public.is_adult(a.user_id) or public.club_open_young(p_club)) and not public.is_blocked_between(auth.uid(), a.user_id)), '[]'::jsonb) end,
    'history', case when me = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action) order by h.at desc)
        from (select k.*, row_number() over (partition by public.history_kind(k.action) order by k.at desc) as nth from public.club_history k where k.club_id = p_club) h
        where h.nth <= case public.history_kind(h.action) when 'all' then 50 else 25 end), '[]'::jsonb) end);
end;
$$;

create or replace function public.club_people(p_club bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  mine text;
  may boolean;
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"ok": false, "why": "off"}'::jsonb;
  end if;
  mine := public.my_role(p_club);
  if mine is null then
    return jsonb_build_object('ok', false);
  end if;
  -- The caller's own switch. Under 18 there is none: only friends can write to them.
  select case when p.age_band = '18+' then p.club_messages end into may from public.profiles p where p.id = me;
  return jsonb_build_object('ok', true, 'name', (select k.name from public.clubs k where k.id = p_club), 'open', may,
    'people', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'colour', p.avatar_colour, 'outfit', p.outfit, 'wearing', p.wearing,
        'role', m.role, 'title', m.title, 'me', m.user_id = me, 'friend', public.are_friends(me, m.user_id),
        'can_message', m.user_id <> me and case when public.are_friends(me, m.user_id) then public.can_dm(me, m.user_id) else coalesce(may, false) end)
        order by m.role <> 'admin', m.title is null, m.role = 'skater', p.username)
      from public.club_members m join public.profiles p on p.id = m.user_id
      -- The president sees who is on the board across a block too, as on the club's page: leaving them out would say who blocked whom.
      where m.club_id = p_club and p.closed_at is null and (m.user_id = me or (mine = 'admin' and (m.board or m.purchaser or m.can_lock or m.title is not null)) or not public.is_blocked_between(me, m.user_id))), '[]'::jsonb));
end;
$$;

-- As in 0068, with the board card and photos, for "Download everything".
create or replace function public.my_club_life()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    'times', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'fundraiser', f.name, 'day', f.day, 'from', f.starts + make_interval(mins => f.each * p.slot), 'name_shown', p.shown) order by f.day, p.slot)
      from public.fundraiser_places p join public.club_fundraisers f on f.id = p.fundraiser_id join public.clubs c on c.id = f.club_id where p.user_id = auth.uid()), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'what', h.what, 'day', h.day, 'minutes_asked', h.asked, 'minutes_approved', h.minutes, 'state', h.state, 'decided_at', h.decided_at, 'note', h.note) order by h.day, h.id)
      from public.club_hours h join public.clubs c on c.id = h.club_id where h.user_id = auth.uid()), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'order', o.name, 'sent_at', s.at, 'still_to_pay_when_cleared', s.due, 'things', (select jsonb_agg(jsonb_build_object('side', i.side, 'name', i.name, 'size', k.size, 'cents', i.cents) order by i.id)
        from public.order_choices k join public.order_items i on i.id = k.item_id where k.order_id = o.id and k.user_id = auth.uid())) order by s.at)
      from public.orders_sent s join public.club_orders o on o.id = s.order_id join public.clubs c on c.id = o.club_id where s.user_id = auth.uid()), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'order', o.name, 'cents', y.cents, 'marked_at', y.at) order by y.at)
      from public.order_payments y join public.club_orders o on o.id = y.order_id join public.clubs c on c.id = o.club_id where y.user_id = auth.uid()), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'what', v.title, 'kind', v.kind, 'day', v.day, 'ticked_at', v.at) order by v.day, v.at)
      from public.club_visits v left join public.clubs c on c.id = v.club_id where v.user_id = auth.uid()), '[]'::jsonb),
    'hours_finished', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'year', f.year, 'quarter', f.term, 'minutes', f.needed, 'at', f.at) order by f.at)
      from public.hour_finishes f left join public.clubs c on c.id = f.club_id where f.user_id = auth.uid()), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('about', t.title, 'rings_at', r.due_at) order by r.due_at) from public.club_reminders r cross join lateral public.club_thing(r.what, r.ref) t where r.user_id = auth.uid()), '[]'::jsonb),
    'board_cards', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'year_at_school', b.year, 'kind', b.kind, 'words', b.words, 'saved_at', b.at) order by c.name)
      from public.club_board_cards b join public.clubs c on c.id = b.club_id where b.user_id = auth.uid()), '[]'::jsonb),
    'club_photos', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'id', f.id, 'added_at', f.at) order by c.name)
      from public.club_photos f join public.clubs c on c.id = f.club_id where f.user_id = auth.uid()), '[]'::jsonb),
    'calendar_links', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'made_at', f.made_at) order by f.made_at) from public.club_feeds f join public.clubs c on c.id = f.club_id where f.user_id = auth.uid()), '[]'::jsonb));
end;
$$;

-- ---------- 6. who may ask ----------

revoke execute on function public.on_seat(), public.on_off_board(), public.sees_club_photo(public.club_photos), public.club_photo_ids(bigint) from public, anon, authenticated;
revoke execute on function public.club_board(bigint), public.set_board_card(bigint, text, text, text), public.clear_board_card(bigint, text), public.report_board_card(bigint, text, boolean), public.start_board(bigint, integer, jsonb), public.set_club_photo(bigint, uuid, text), public.drop_club_photo(bigint, text), public.read_club_photos(uuid[]), public.report_club_photo(uuid, boolean), public.owner_club_photos(), public.owner_club_photo(uuid), public.owner_keep_club_photo(uuid), public.owner_club_photo_done(uuid, boolean) from public, anon;
grant execute on function public.club_board(bigint) to authenticated;
grant execute on function public.set_board_card(bigint, text, text, text) to authenticated;
grant execute on function public.clear_board_card(bigint, text) to authenticated;
grant execute on function public.report_board_card(bigint, text, boolean) to authenticated;
grant execute on function public.start_board(bigint, integer, jsonb) to authenticated;
grant execute on function public.set_club_photo(bigint, uuid, text) to authenticated;
grant execute on function public.drop_club_photo(bigint, text) to authenticated;
grant execute on function public.read_club_photos(uuid[]) to authenticated;
grant execute on function public.report_club_photo(uuid, boolean) to authenticated;
grant execute on function public.owner_club_photos() to authenticated;
grant execute on function public.owner_club_photo(uuid) to authenticated;
grant execute on function public.owner_keep_club_photo(uuid) to authenticated;
grant execute on function public.owner_club_photo_done(uuid, boolean) to authenticated;
