-- Two people at the same moment, and sessions with nothing in them (the outside check of 2026-12-27). Run after 0096. Safe before or after the new
-- pages, and safe to run twice. Every function here is changed where it is.
--
-- What could a stranger do with this? Nothing new: who may do what is the same. The first five change only the order things are held in, so two people
-- never each hold what the other waits for (the order is the one at the top of 0059: the pair or the club, its members, then the chats). The last two take away a way to earn XP for nothing.
do $do$
declare
  part record;
  def text;
begin
  for part in select * from (values
    -- Leaving a club: all of its chats are held first, in order, as sending a message holds them, before this member's alerts go. on_member_gone_life marks the open ones next.
    ('public.on_member_chats()', $w$(c.club_id = old.club_id and exists (select 1 from public.chat_people q where q.chat_id = c.id and q.user_id = old.user_id))$w$, $w$(c.club_id = old.club_id)$w$),
    -- Giving up a fundraiser time: that person's membership first, as taking one does, so it never meets them leaving halfway.
    ('public.free_time(bigint, integer, text)', $w$  select * into f from public.club_fundraisers x where x.id = p_id for no key update;
$w$, $w$  perform 1 from public.club_members m join public.club_fundraisers x on x.club_id = m.club_id where x.id = p_id and m.user_id = who for share of m;
  select * into f from public.club_fundraisers x where x.id = p_id for no key update;
$w$),
    -- Leaving a locked channel, or being taken out of it, while writing in it: the membership a writer holds is waited for first.
    ('public.leave_channel(bigint, text)', $w$  perform 1 from public.chats x where x.id = p_chat for no key update;
$w$, $w$  perform 1 from public.club_members m join public.chats x on x.club_id = m.club_id where x.id = p_chat and m.user_id = who for no key update of m;
  perform 1 from public.chats x where x.id = p_chat for no key update;
$w$),
    -- Posting a fundraiser in a chat: the fundraiser is held first, as editing it does.
    ('public.post_fundraiser(bigint, bigint, uuid, text)', $w$from public.club_fundraisers f where f.id = p_fundraiser;$w$, $w$from public.club_fundraisers f where f.id = p_fundraiser for key share;$w$),
    -- Asking someone to be friends: the two of them are held before the ask is written down, as answering one does.
    ('public.ask_friend(text)', $w$  target := public.account_of(p_username);
$w$, $w$  target := public.account_of(p_username);
  if target <> me then
    perform public.hold_pair(me, target);
  end if;
$w$),
    -- A session started and ended at once, with nothing in it, was 20 XP, up to 300 a day, and counted for the weekly goal and the club's challenge. It needs a
    -- minute, a skill or a note to count; it stays in the log either way.
    ('public.xp_items(uuid)', $w$        and not exists (select 1 from public.late_sessions l where l.user_id = p_uid and l.session_id = s.id)) as eligible$w$,
     $w$        and not exists (select 1 from public.late_sessions l where l.user_id = p_uid and l.session_id = s.id)
        and (s.minutes > 0 or trim(s.note) <> '' or exists (select 1 from public.practice_entries x where x.user_id = p_uid and x.session_id = s.id and not x.late))) as eligible$w$),
    -- And a note written into an old empty session never pays for its day: after the window that counts as a late change, as minutes do. Words changed in a note that was
    -- there, or a note on a session with minutes or skills, stay harmless.
    ('public.stamp_row_facts()', $w$      if (new.minutes, new.date, new.rink_id) is distinct from (old.minutes, old.date, old.rink_id) and now() >=$w$,
     $w$      if ((new.minutes, new.date, new.rink_id) is distinct from (old.minutes, old.date, old.rink_id)
          or (new.minutes = 0 and trim(old.note) = '' and trim(new.note) <> '' and not exists (select 1 from public.practice_entries x where x.user_id = old.user_id and x.session_id = old.id and not x.late))) and now() >=$w$)) v(fn, old, new) loop
    def := pg_get_functiondef(part.fn::regprocedure);
    if strpos(def, part.new) = 0 then
      if (length(def) - length(replace(def, part.old, ''))) / length(part.old) <> 1 then
        raise exception '0097: % is not as expected', part.fn;
      end if;
      execute replace(def, part.old, part.new);
    end if;
  end loop;
end $do$;
