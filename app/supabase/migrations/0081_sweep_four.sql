-- The fourth sweep's database fixes (SWEEP4.md, 2026-12-25). Nothing here opens anything to anyone new. Each function is changed
-- where it stands, and the script stops, changing nothing, if a part it looks for isn't there exactly once.

-- Reports join up to this much. The reports page shows the whole note.
alter table public.account_reports drop constraint account_reports_note_check;
alter table public.account_reports add constraint account_reports_note_check check (char_length(note) <= 2000);

-- What someone's report says after one more about the same person: the newest words first, none lost, none twice.
create function public.report_words(p_old text, p_new text)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(case when p_new is null or position(p_new in coalesce(p_old, '')) > 0 then p_old when p_old is null then p_new else p_new || ' / ' || p_old end, 2000);
$$;

-- Called just before an account goes: each club left with people in it and no president has it in its history. True if there was one.
create function public.club_loses_president(p_uid uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into public.club_history (club_id, actor, action)
    select m.club_id, 'Skate Lodge', 'needs a new president: the last one''s account is gone' from public.club_members m join public.clubs c on c.id = m.club_id and c.status in ('approved', 'paused')
      where m.user_id = p_uid and m.role = 'admin' and exists (select 1 from public.club_members x where x.club_id = m.club_id and x.user_id <> p_uid);
  return found;
end;
$$;
revoke execute on function public.report_words(text, text), public.club_loses_president(uuid) from public, anon, authenticated;

-- An account paused for 30 days goes by itself, so nobody can be asked to hand its club over first: the owner's list says a club
-- needs a president, and names it in the club's own history.
alter table public.owner_actions drop constraint owner_actions_action_check;
alter table public.owner_actions add constraint owner_actions_action_check
  check (action in ('paused', 'reopened', 'dismissed', 'deleted, under 13', 'deleted after 30 days', 'took down the skater name of', 'opened the reported messages of', 'opened a reported photo of', 'kept a reported photo of', 'made a new-password code for',
    'opened a reported video of', 'kept a reported video of', 'deleted a reported video of', 'found nothing wrong with a video of', 'deleted after 30 days, leaving a club with no president,', 'deleted their account, leaving a club with no president,'));

do $do$
declare
  part record;
  def text;
begin
  for part in select * from (values
    -- A cue card, a clip's note, an order or a video is reported as "something else", over whatever the same person had
    -- reported before: the first card's words were gone, and so was "seems under 13".
    (1, 'public.report_account(text,text,text,boolean)', $w$do update set reason = excluded.reason, note = excluded.note, at = now(),$w$,
      $w$do update set reason = case when excluded.reason = 'other' and public.account_reports.reason = 'under-13' then public.account_reports.reason else excluded.reason end,
      note = public.report_words(public.account_reports.note, excluded.note), at = now(),$w$),
    -- A message taken back before it was opened left its alert marked as rung, so that chat never rang again. Within ten
    -- minutes of ringing it stays, so sending and taking back can't ring a phone over and over.
    (2, 'public.delete_message(uuid)', $w$  delete from public.message_reactions r where r.message_id = p_id;$w$, $w$  delete from public.message_reactions r where r.message_id = p_id;
  delete from public.message_alerts l where l.chat_id = m.chat_id and (l.pushed_at is null or l.pushed_at < now() - interval '10 minutes')
    and public.new_in_chat(l.user_id, l.chat_id, '-infinity', public.hidden_from(l.user_id)) = 0;$w$),
    -- And one that rang over ten minutes ago, with nothing else left to read, rings for this message.
    (11, 'public.send_message(bigint,uuid,text,uuid,uuid,text[],boolean,text)', $w$(v_official or l.user_id = any (told)) and l.pushed_at < now() - interval '10 minutes' then null$w$,
      $w$l.pushed_at < now() - interval '10 minutes' and (v_official or l.user_id = any (told)
        or public.new_in_chat(l.user_id, l.chat_id, '-infinity', public.hidden_from(l.user_id)) <= 1) then null$w$),
    -- A member who taps the club's link again, once it's full or old, is taken to the club.
    (3, 'public.see_club_link(text)', $w$k.expires_at > now()
      and (k.used < k.most or exists (select 1 from public.club_code_accounts h where h.user_id = auth.uid() and h.code = k.code));$w$, $w$(public.my_role(k.club_id) is not null or (k.expires_at > now()
      and (k.used < k.most or exists (select 1 from public.club_code_accounts h where h.user_id = auth.uid() and h.code = k.code))));$w$),
    -- A club nobody is in any more doesn't keep its name for good.
    (4, 'public.club_name_taken(text,bigint)', $w$c.id is distinct from p_except$w$, $w$c.id is distinct from p_except
      and exists (select 1 from public.club_members m where m.club_id = c.id)$w$),
    (5, 'public.owner_name_president(bigint,text)', $w$     and not exists (select 1 from public.club_members m where m.club_id = p_club) then$w$, $w$     and not exists (select 1 from public.club_members m where m.club_id = p_club) then
    -- Someone else may have its name by now.
    if (select public.club_name_taken(c.name, c.id) from public.clubs c where c.id = p_club) then
      return jsonb_build_object('ok', false);
    end if;$w$),
    -- Ten warm-ups count from the day the account began, as everything else does.
    (6, 'public.buddy_days(uuid,public.xp_item[],jsonb)', $w$w.day <= public.la_today()$w$, $w$w.day <= public.la_today()
      and w.day >= (select (p.created_at at time zone 'America/Los_Angeles')::date from public.profiles p where p.id = p_uid)$w$),
    -- A pack just unlocked works at once: the kept level is a visit behind, so it's worked out when that one isn't enough.
    (7, 'public.leave_sticker(text,text)', $w$and r.level <= w.level_now where w.id = me)) then$w$, $w$and r.level <= w.level_now where w.id = me)
    and not exists (select 1 from public.level_rewards r where r.kind = 'stickers' and r.value = public.sticker_pack(p_sticker)
      and r.level <= (public.progress_state(me, public.all_items(me)) ->> 'level')::integer)) then$w$),
    -- A president hands the club over, or empties it, before deleting their account, the same as before leaving it (leave_club):
    -- a club was left with nobody who could let anyone in, make a code or name a president. Only while they still can: a paused
    -- account, or a paused club, is never a reason to refuse, and then the owner's list says so instead.
    (8, 'public.delete_my_account()', $w$  perform public.hold_chats(auth.uid());$w$, $w$  perform public.hold_chats(auth.uid());
  if exists (select 1 from public.club_members a join public.clubs c on c.id = a.club_id and c.status = 'approved' join public.profiles y on y.id = a.user_id and y.closed_at is null
      where a.user_id = auth.uid() and a.role = 'admin' and exists (select 1 from public.club_members m join public.profiles p on p.id = m.user_id and p.closed_at is null
        where m.club_id = a.club_id and m.user_id <> auth.uid() and not public.is_blocked_between(auth.uid(), m.user_id))) then
    raise exception 'president' using errcode = 'P0001';
  end if;
  if public.club_loses_president(auth.uid()) then
    insert into public.owner_actions (action, username) select 'deleted their account, leaving a club with no president,', p.username from public.profiles p where p.id = auth.uid();
  end if;$w$),
    (9, 'public.forget_closed()', $w$    delete from auth.users where id = r.id;
    insert into public.owner_actions (action, username) values ('deleted after 30 days', r.username);$w$, $w$    insert into public.owner_actions (action, username) values (case when public.club_loses_president(r.id) then 'deleted after 30 days, leaving a club with no president,' else 'deleted after 30 days' end, r.username);
    delete from auth.users where id = r.id;$w$)
  ) v(n, fn, old, new) order by n loop
    def := pg_get_functiondef(part.fn::regprocedure);
    if (length(def) - length(replace(def, part.old, ''))) / length(part.old) <> 1 then
      raise exception '0081: part % of % isn''t there once', part.n, part.fn;
    end if;
    execute replace(def, part.old, part.new);
  end loop;
end $do$;
