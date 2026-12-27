-- Deleting in a chat (the owner, 2026-12-26). A deleted photo leaves one line in its place, saying who deleted it. A deleted message leaves nothing, unless
-- people replied to it: then its place holds the replies. Only the writer deletes a message, or the club's president in a channel they can read: nobody else who
-- looks after a locked channel can any more. What was deleted can still be reported for 14 days (0054), now from "Who can read this" at the top of the chat.
-- Run after 0092. Safe while the old pages are live, and safe to run twice. The functions are changed where they are, as in 0092.

-- Who deleted a message that had a photo; null for every other message.
alter table public.messages add column if not exists photo_gone text check (photo_gone in ('writer', 'president'));

do $do$
declare
  part record;
  def text;
  times integer;
begin
  for part in select * from (values
    (1, 'public.delete_message(uuid)', 1, $w$public.runs_channel(me, m.chat_id)) then$w$, $w$(public.runs_channel(me, m.chat_id) and public.my_role(m.club_id) = 'admin')) then$w$),
    (2, 'public.delete_message(uuid)', 1, $w$set gone_at = now() where x.id = p_id$w$,
      $w$set gone_at = now(), photo_gone = case when x.photo then case when x.sender is not distinct from me then 'writer' else 'president' end end where x.id = p_id$w$),
    -- An account deleted: no name to say, so no line.
    (3, 'public.on_message_writer_gone()', 1, $w$  new.photo := false;$w$, $w$  new.photo := false;
  new.photo_gone := null;$w$),
    (4, 'public.message_seen(uuid,public.messages,uuid[])', 1, $w$'from', case when not m.official then (select p.username from public.profiles p where p.id = m.sender) end) else '{"gone": "deleted"}'::jsonb end$w$,
      $w$'from', case when not m.official then (select p.username from public.profiles p where p.id = m.sender) end) else '{"gone": "deleted"}'::jsonb end
              || case when m.photo_gone = 'writer' then jsonb_build_object('photo_gone', 'writer', 'from', case when not m.official then (select p.username from public.profiles p where p.id = m.sender) end)
                      when m.photo_gone is not null then jsonb_build_object('photo_gone', m.photo_gone) else '{}'::jsonb end$w$),
    (5, 'public.read_chat(bigint,uuid,bigint)', 2, $w$(m.gone_at is null or ((m.body is not null or m.fwd is not null or m.photo) and m.sender <> me) or exists ($w$,
      $w$(m.gone_at is null or m.photo_gone is not null or exists ($w$),
    -- An empty place for someone hidden is only for whoever can delete it.
    (6, 'public.read_chat(bigint,uuid,bigint)', 2, $w$(boss and m.gone_at is null))$w$, $w$(boss and chief and m.gone_at is null))$w$),
    (7, 'public.read_chat(bigint,uuid,bigint)', 1, $w$'admin', boss, $w$, $w$'admin', boss, 'can_remove', boss and chief, $w$),
    -- Is there anything deleted that can still be reported? deleted_messages() below lists it.
    (8, 'public.read_chat(bigint,uuid,bigint)', 1, $w$    'last', top,$w$, $w$    'last', top,
    'deleted', exists (select 1 from public.messages z where z.chat_id = p_chat and z.gone_at is not null and z.sender <> me and (z.official or z.sender <> all (hide))
      and (z.body is not null or z.fwd is not null or z.photo)),$w$),
    -- Someone hidden by a block or a pause isn't named once their message is deleted either.
    (9, 'public.message_seen(uuid,public.messages,uuid[])', 1, $w$when m.gone_at is not null then case when m.sender <> p_uid and ($w$,
      $w$when m.gone_at is not null and not m.official and m.sender = any (p_hidden) then '{"gone": "deleted"}'::jsonb
            when m.gone_at is not null then case when m.sender <> p_uid and ($w$)
  ) v(n, fn, want, old, new) order by n loop
    def := pg_get_functiondef(part.fn::regprocedure);
    if strpos(def, part.new) > 0 then
      continue; -- already in place
    end if;
    times := (length(def) - length(replace(def, part.old, ''))) / length(part.old);
    if times <> part.want then
      raise exception '0093: part % of % is there % times', part.n, part.fn, times;
    end if;
    execute replace(def, part.old, part.new);
  end loop;
end $do$;

-- What was deleted in a chat in the last 14 days and can still be reported, newest first, 50 at a time, so deleting more never hides one: who and when,
-- never the words.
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
  r jsonb;
begin
  perform public.ready_or_stop();
  if not public.messages_on() or p_chat is null or not public.can_read_chat(me, p_chat) then
    return jsonb_build_object('ok', false);
  end if;
  hide := public.hidden_from(me);
  select jsonb_agg(public.message_seen(me, m, hide) - 'replies' || jsonb_build_object('was_photo', m.photo) order by m.seq desc) into r
    from (select z.* from public.messages z where z.chat_id = p_chat and z.gone_at is not null and z.sender <> me and (z.official or z.sender <> all (hide))
        and (z.body is not null or z.fwd is not null or z.photo) and (p_before is null or z.seq < p_before)
      order by z.seq desc limit 50) m;
  return jsonb_build_object('ok', true, 'more', coalesce(jsonb_array_length(r), 0) = 50, 'messages', coalesce(r, '[]'::jsonb));
end;
$$;
revoke all on function public.deleted_messages(bigint, bigint) from public, anon;
grant execute on function public.deleted_messages(bigint, bigint) to authenticated;
