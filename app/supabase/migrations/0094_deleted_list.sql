-- The sweep of 2026-12-26: what was deleted stays findable to report when its writer then blocks the reader, and reading a chat no longer reads every club's messages.
-- Run after 0093. Safe before or after the new pages, and safe to run twice. The functions in the list at the end are changed where they are, as in 0092.

-- What was deleted and can still be reported, by chat.
create index if not exists messages_held on public.messages (chat_id, seq desc) where gone_at is not null and (body is not null or fwd is not null or photo);

-- Deleted, and this person may still report it: the rule reporting itself uses (could_see), so a block made after the message takes nothing off the list,
-- and doesn't show. A paused account's messages stay out, as before.
create or replace function public.deleted_for(p_uid uuid, m public.messages)
returns boolean
language sql
stable
cost 10000 -- so the quick checks beside it always come first
security definer
set search_path = ''
as $$
  select m.gone_at is not null and (m.official or exists (select 1 from public.profiles p where p.id = m.sender and p.closed_at is null)) and public.could_see(p_uid, m);
$$;
revoke all on function public.deleted_for(uuid, public.messages) from public, anon, authenticated;

create or replace function public.deleted_messages(p_chat bigint, p_before bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  hide uuid[];
  chief boolean;
  r jsonb;
begin
  perform public.ready_or_stop();
  if not public.messages_on() or p_chat is null or not public.can_read_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  hide := public.hidden_from(me);
  chief := coalesce((select public.my_role(c.club_id) = 'admin' from public.chats c where c.id = p_chat and c.club_id is not null), false);
  -- The president sees an empty place where someone hidden from them writes, so here too: that it was there, and no name. For everyone else the name stays
  -- as it was, or a name going missing would show the block.
  select jsonb_agg(public.message_seen(me, m, case when chief then hide else '{}' end) - 'replies'
      || jsonb_build_object('was_photo', m.photo, 'can_report', true) || case when chief and not m.official and m.sender = any (hide) then '{"nameless": true}'::jsonb else '{}'::jsonb end order by m.seq desc) into r
    from (select z.* from public.messages z where z.chat_id = p_chat and z.gone_at is not null and (z.body is not null or z.fwd is not null or z.photo)
        and (p_before is null or z.seq < p_before) and z.sender <> me and (z.official or not exists (select 1 from public.blocks b where b.at <= z.at and ((b.user_id = me and b.blocked = z.sender) or (b.user_id = z.sender and b.blocked = me)))) and public.deleted_for(me, z)
      order by z.seq desc limit 50) m;
  return jsonb_build_object('ok', true, 'more', coalesce(jsonb_array_length(r), 0) = 50, 'messages', coalesce(r, '[]'::jsonb));
end;
$$;
revoke all on function public.deleted_messages(bigint, bigint) from public, anon;
grant execute on function public.deleted_messages(bigint, bigint) to authenticated;

do $do$
declare
  part record;
  def text;
  times integer;
begin
  for part in select * from (values
    (1, 'public.read_chat(bigint,uuid,bigint)', 1, $w$z.gone_at is not null and z.sender <> me and (z.official or z.sender <> all (hide))
      and (z.body is not null or z.fwd is not null or z.photo)),$w$, $w$z.gone_at is not null and (z.body is not null or z.fwd is not null or z.photo)
      and z.sender <> me and (z.official or not exists (select 1 from public.blocks b where b.at <= z.at and ((b.user_id = me and b.blocked = z.sender) or (b.user_id = z.sender and b.blocked = me)))) and public.deleted_for(me, z)),$w$),
    -- "offset 0" asks about one message at a time, by its index, in place of reading the whole table first.
    (2, 'public.read_chat(bigint,uuid,bigint)', 2, $w$q.gone_at is null and (q.official or q.sender <> all (hide))))$w$, $w$q.gone_at is null and (q.official or q.sender <> all (hide)) offset 0))$w$),
    -- The president reporting what someone hidden from them wrote: kept the way a report of the club's own post is, so their list of reports and
    -- "Download everything" name nobody, and the tick to block does nothing, or the list of people they blocked would.
    (3, 'public.report_message(uuid,text,boolean,boolean)', 1, $w$if not m.official then$w$,
      $w$if not m.official and not (not public.shown_to(me, m.sender) and coalesce((select public.my_role(c.club_id) = 'admin' from public.chats c where c.id = m.chat_id and c.club_id is not null), false)) then$w$),
    -- A report kept with no name doesn't touch an earlier one by name, so its reason is only with the messages it holds. The owner's page, the alert and
    -- "Delete now (under 13)" read it there too.
    (4, 'public.review_reports()', 1, $w$(select r.reason, count(*) n from public.account_reports r where r.reported = p.id group by r.reason) x$w$,
      $w$(select z.reason, count(*) n from (select r.reporter, r.reason from public.account_reports r where r.reported = p.id
        union select r.reporter, i ->> 'reason' from public.message_reports r cross join lateral jsonb_array_elements(r.items) i where r.reported = p.id and i ? 'reported_at') z group by z.reason) x$w$),
    (5, 'public.review_reports()', 2, $w$(select max(r.at) from public.account_reports r where r.reported = p.id)$w$,
      $w$greatest((select max(r.at) from public.account_reports r where r.reported = p.id), (select max(r.at) from public.message_reports r where r.reported = p.id))$w$),
    (6, 'public.delete_under_13(text)', 1, $w$where r.reported = target and r.reason = 'under-13') then$w$,
      $w$where r.reported = target and r.reason = 'under-13')
       and not exists (select 1 from public.message_reports r where r.reported = target and r.items @> '[{"reason": "under-13"}]') then$w$),
    (7, 'public.spike_counts(timestamp with time zone)', 1, $w$(select count(*) from public.account_reports r, s where r.at >= s.since and r.reason = 'under-13')$w$,
      $w$(select count(*) from (select r.reporter, r.reported from public.account_reports r, s where r.at >= s.since and r.reason = 'under-13'
        union select r.reporter, r.reported from public.message_reports r cross join s cross join lateral jsonb_array_elements(r.items) i
          where r.at >= s.since and i ->> 'reason' = 'under-13' and (i ->> 'reported_at')::timestamptz >= s.since) u)$w$),
    -- And a later report by name never copies the reason of one kept with no name, which would say who it was.
    (8, 'public.report_account(text,text,text,boolean)', 1, $w$public.account_reports.reason = 'under-13' then$w$,
      $w$public.account_reports.reason = 'under-13' and public.account_reports.club_at is distinct from public.account_reports.at then$w$),
    (9, 'public.keep_report(uuid,text,boolean,jsonb)', 1, $w$a.reported = p_reported;$w$, $w$a.reported = p_reported and a.club_at is distinct from a.at;$w$),
    (10, 'public.report_board_card(bigint,text,boolean)', 1, $w$a.reported = other)$w$, $w$a.reported = other and a.club_at is distinct from a.at)$w$),
    (11, 'public.report_club_photo(uuid,boolean)', 1, $w$a.reported = f.user_id)$w$, $w$a.reported = f.user_id and a.club_at is distinct from a.at)$w$),
    (12, 'public.report_show(uuid)', 1, $w$a.reported = s.coach;$w$, $w$a.reported = s.coach and a.club_at is distinct from a.at;$w$),
    -- A report holds the newest 60 messages. One reported as under 13 is never the one dropped.
    (13, 'public.keep_report(uuid,text,boolean,jsonb)', 1, $w$order by n limit 60) z$w$, $w$order by (i ->> 'reason' = 'under-13') is true desc, n limit 60) z$w$),
    (14, 'public.report_message(uuid,text,boolean,boolean)', 1, $w$order by n limit 60) z$w$, $w$order by (i ->> 'reason' = 'under-13') is true desc, n limit 60) z$w$)
  ) v(n, f, want, old, new) order by n loop
    def := pg_get_functiondef(part.f::regprocedure);
    if strpos(def, part.new) > 0 then
      continue; -- already in place
    end if;
    times := (length(def) - length(replace(def, part.old, ''))) / length(part.old);
    if times <> part.want then
      raise exception '0094: part % of % is there % times', part.n, part.f, times;
    end if;
    execute replace(def, part.old, part.new);
  end loop;
end $do$;
