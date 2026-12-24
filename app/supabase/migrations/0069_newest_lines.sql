-- The newest message of every chat, for the list on Messages (design/new-look-rest-talk.jpg, the owner's yes 2026-12-23).
--
-- What could a stranger do with this? Nothing new. It answers only for whoever asks, only for the chats that opening one by
-- one would show them (can_read_chat, the same check read_chat makes), and leaves out the same people: someone blocked, a
-- paused account, a deleted message. The words come out locked, as they are stored; only the messages server can open
-- them (server/messages.js), and it sends on the first line's worth. Looking at the list marks nothing as read.

create or replace function public.newest_lines()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  hide uuid[];
begin
  perform public.ready_or_stop();
  if not public.messages_on() then
    return '{"ok": false, "why": "off"}'::jsonb;
  end if;
  hide := public.hidden_from(me);
  return jsonb_build_object('ok', true, 'lines', coalesce((
    select jsonb_agg(jsonb_build_object('chat', c.id, 'id', l.id, 'at', l.at, 'mine', l.sender is not distinct from me and not l.official, 'body', l.body,
        'photo', l.photo, 'forwarded', l.forwarded, 'official', l.official,
        'from', case when l.official then public.club_sign(c.club_id) else (select p.username from public.profiles p where p.id = l.sender) end) order by c.id)
    from (
      -- Every chat that could be theirs, and then the one check that decides.
      select x.id, x.club_id from public.club_members m join public.chats x on x.club_id = m.club_id where m.user_id = me and x.ended_at is null
      union
      select x.id, x.club_id from public.chats x where x.a = me or x.b = me) c
    cross join lateral (
      select z.id, z.at, z.sender, z.body, z.photo, z.forwarded, z.official from public.messages z
      where z.chat_id = c.id and z.parent is null and z.gone_at is null
        and case when z.official then not exists (select 1 from public.profiles p where p.id = z.sender and p.closed_at is not null)
          else z.sender is not null and z.sender <> all (hide) end
      order by z.seq desc limit 1) l
    where public.can_read_chat(me, c.id)), '[]'::jsonb));
end;
$$;

revoke execute on function public.newest_lines() from public, anon;
grant execute on function public.newest_lines() to authenticated;
