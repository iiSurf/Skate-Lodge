-- Blocking someone takes them out of the invite only channels you look after (the owner, 2027-01-01: "Yes and also the full fix").
-- Run after 0105. Safe to run twice, and safe with the old pages live.
--
-- Until now they stayed in the channel and could go on reading it, while the one who blocked them no longer saw them there and was refused when
-- removing them. Anyone blocked before today is taken out once, by the last part of this file.
--
-- What could a stranger do with this? Nothing. What could someone who looks after a channel do? Nothing they couldn't with Remove: only in channels they
-- are in and look after, and never the club's president. They notice the channel is gone, as with Remove. Nobody is told of a block. Lifting the block
-- doesn't bring them back: they're invited again.

-- Takes p_who out of every invite only channel that p_by is in and looks after. Called by the block itself and by the last part here, by nobody else.
create or replace function public.part_in_channels(p_by uuid, p_who uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  -- Held in the order of 0059 and 0097: their memberships, then the channels. Every channel the blocker is in, not only the ones they share, so an
  -- invite on its way is waited for, and one that comes after sees the block.
  perform 1 from public.club_members m where m.user_id in (p_by, p_who)
      and m.club_id in (select c.club_id from public.chats c join public.chat_people q on q.chat_id = c.id and q.user_id = p_by where c.locked and c.ended_at is null)
    order by m.club_id, m.user_id for no key update;
  perform 1 from public.chats c where c.locked and c.ended_at is null and exists (select 1 from public.chat_people q where q.chat_id = c.id and q.user_id = p_by)
    order by c.id for no key update;
  delete from public.chat_people q using public.chats c where c.id = q.chat_id and q.user_id = p_who and c.locked and c.ended_at is null
    and public.runs_channel(p_by, c.id)
    and not exists (select 1 from public.club_members m where m.club_id = c.club_id and m.user_id = p_who and m.role = 'admin');
end;
$$;
revoke execute on function public.part_in_channels(uuid, uuid) from public, anon, authenticated;

create or replace function public.on_block_channels()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.part_in_channels(new.user_id, new.blocked);
  return null;
end;
$$;
revoke execute on function public.on_block_channels() from public, anon, authenticated;
drop trigger if exists on_block_channels on public.blocks;
create trigger on_block_channels after insert on public.blocks for each row execute function public.on_block_channels();

-- Remove works across a block too: a list that was already open could still show them.
do $do$
declare
  def text := pg_get_functiondef('public.leave_channel(bigint, text)'::regprocedure);
  old text := '(not public.runs_channel(me, p_chat) or public.is_blocked_between(me, who)';
begin
  if strpos(def, old) > 0 then
    execute replace(def, old, '(not public.runs_channel(me, p_chat)');
  elsif strpos(def, 'is_blocked_between') > 0 or strpos(def, '(not public.runs_channel(me, p_chat)') = 0 then
    raise exception '0106: leave_channel is not as expected';
  end if;
end $do$;

-- Anyone blocked before today by someone who looks after a channel they're both in.
do $do$
declare
  b record;
begin
  for b in select k.user_id, k.blocked from public.blocks k where exists (select 1 from public.chat_people x join public.chat_people y on y.chat_id = x.chat_id and y.user_id = k.blocked where x.user_id = k.user_id)
      order by k.user_id, k.blocked loop
    perform public.part_in_channels(b.user_id, b.blocked);
  end loop;
end $do$;

notify pgrst, 'reload schema';
