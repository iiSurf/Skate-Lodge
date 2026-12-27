-- Any emoji as a reaction (the owner, 2026-12-26): the six stay, and one more from the phone's own keyboard. Safe to run twice.
-- What could someone do with this? Send words as a "reaction", spell something with flags, cover a message in emoji, or put something rude on it without
-- being seen. So the database takes one emoji and nothing else, a person has 10 on a message and a message 40 different ones, and everyone who can read
-- the message can see who reacted.

-- Exactly one emoji, by the shapes Unicode has: a string of pictures joined by hand (a knife, a girl, a bang) is not one, and neither is a chess piece.
-- Never a letter, and never two flag letters that aren't a country. The middle finger is refused. The few empty places where next years' emoji go are let in.
create or replace function public.one_emoji(t text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(char_length(t) <= 16 and strpos(t, U&'\+01F595') = 0 and case
    when t ~ '^[\U0001F1E6-\U0001F1FF]{2}$' then
      translate(t, U&'\+01F1E6\+01F1E7\+01F1E8\+01F1E9\+01F1EA\+01F1EB\+01F1EC\+01F1ED\+01F1EE\+01F1EF\+01F1F0\+01F1F1\+01F1F2\+01F1F3\+01F1F4\+01F1F5\+01F1F6\+01F1F7\+01F1F8\+01F1F9\+01F1FA\+01F1FB\+01F1FC\+01F1FD\+01F1FE\+01F1FF', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
        ~ '^(A[CDEFGILMOQRSTUWXZ]|B[ABDEFGHIJLMNOQRSTVWYZ]|C[ACDFGHIKLMNOPQRUVWXYZ]|D[EGJKMOZ]|E[ACEGHRSTU]|F[IJKMOR]|G[ABDEFGHILMNPQRSTUWY]|H[KMNRTU]|I[CDELMNOQRST]|J[EMOP]|K[EGHIMNPRWYZ]|L[ABCIKRSTUVY]|M[ACDEFGHKLMNOPQRSTUVWXYZ]|N[ACEFGILOPRUZ]|OM|P[AEFGHKLMNRSTWY]|QA|R[EOSUW]|S[ABCDEGHIJKLMNORSTVXYZ]|T[ACDFGHJKLMNORTVWZ]|U[AGMNSYZ]|V[ACEGINU]|W[FS]|XK|Y[ET]|Z[AMW])$'
    else t ~ ('^('
      -- a number in a box, and the three flags inside the United Kingdom
      || '[0-9#*]\uFE0F?\u20E3|\U0001F3F4(\U000E0067\U000E0062\U000E0065\U000E006E\U000E0067|\U000E0067\U000E0062\U000E0073\U000E0063\U000E0074|\U000E0067\U000E0062\U000E0077\U000E006C\U000E0073)\U000E007F'
      -- one picture
      || '|[\u00A9\u00AE\u203C\u2049\u2122\u2139\u2194-\u2199\u21A9\u21AA\u231A\u231B\u2328\u23CF\u23E9-\u23F3\u23F8-\u23FA\u24C2\u25AA\u25AB\u25B6\u25C0\u25FB-\u25FE\u2600-\u2604\u260E\u2611\u2614\u2615\u2618\u261D\u2620\u2622\u2623\u2626\u262A\u262E\u262F\u2638-\u263A\u2640\u2642\u2648-\u2653\u265F\u2660\u2663\u2665\u2666\u2668\u267B\u267E\u267F\u2692-\u2697\u2699\u269B\u269C\u26A0\u26A1\u26A7\u26AA\u26AB\u26B0\u26B1\u26BD\u26BE\u26C4\u26C5\u26C8\u26CE\u26CF\u26D1\u26D3\u26D4\u26E9\u26EA\u26F0-\u26F5\u26F7-\u26FA\u26FD\u2702\u2705\u2708-\u270D\u270F\u2712\u2714\u2716\u271D\u2721\u2728\u2733\u2734\u2744\u2747\u274C\u274E\u2753-\u2755\u2757\u2763\u2764\u2795-\u2797\u27A1\u27B0\u27BF\u2934\u2935\u2B05-\u2B07\u2B1B\u2B1C\u2B50\u2B55\u3030\u303D\u3297\u3299\U0001F004\U0001F0CF\U0001F170\U0001F171\U0001F17E\U0001F17F\U0001F18E\U0001F191-\U0001F19A\U0001F201\U0001F202\U0001F21A\U0001F22F\U0001F232-\U0001F23A\U0001F250\U0001F251\U0001F300-\U0001F321\U0001F324-\U0001F393\U0001F396\U0001F397\U0001F399-\U0001F39B\U0001F39E-\U0001F3F0\U0001F3F3-\U0001F3F5\U0001F3F7-\U0001F3FA\U0001F400-\U0001F4FD\U0001F4FF-\U0001F53D\U0001F549-\U0001F54E\U0001F550-\U0001F567\U0001F56F\U0001F570\U0001F573-\U0001F57A\U0001F587\U0001F58A-\U0001F58D\U0001F590\U0001F596\U0001F5A4\U0001F5A5\U0001F5A8\U0001F5B1\U0001F5B2\U0001F5BC\U0001F5C2-\U0001F5C4\U0001F5D1-\U0001F5D3\U0001F5DC-\U0001F5DE\U0001F5E1\U0001F5E3\U0001F5E8\U0001F5EF\U0001F5F3\U0001F5FA-\U0001F64F\U0001F680-\U0001F6C5\U0001F6CB-\U0001F6D2\U0001F6D5-\U0001F6E5\U0001F6E9\U0001F6EB-\U0001F6F0\U0001F6F3-\U0001F6FF\U0001F7E0-\U0001F7F0\U0001F90C-\U0001F93A\U0001F93C-\U0001F945\U0001F947-\U0001F9FF\U0001FA70-\U0001FAFF]\uFE0F?'
      -- one with a skin tone
      || '|[\u261D\u26F9\u270A-\u270D\U0001F385\U0001F3C2-\U0001F3C4\U0001F3C7\U0001F3CA-\U0001F3CC\U0001F442\U0001F443\U0001F446-\U0001F450\U0001F466-\U0001F478\U0001F47C\U0001F481-\U0001F483\U0001F485-\U0001F487\U0001F48F\U0001F491\U0001F4AA\U0001F574\U0001F575\U0001F57A\U0001F590\U0001F596\U0001F645-\U0001F647\U0001F64B-\U0001F64F\U0001F6A3\U0001F6B4-\U0001F6B6\U0001F6C0\U0001F6CC\U0001F90C\U0001F90F\U0001F918-\U0001F91F\U0001F926\U0001F930-\U0001F939\U0001F93C-\U0001F93E\U0001F977\U0001F9B5\U0001F9B6\U0001F9B8\U0001F9B9\U0001F9BB\U0001F9CD-\U0001F9CF\U0001F9D1-\U0001F9DD\U0001FAC3-\U0001FAC5\U0001FAF0-\U0001FAF8][\U0001F3FB-\U0001F3FF]'
      -- a person with a job
      || '|[\U0001F468\U0001F469\U0001F9D1][\U0001F3FB-\U0001F3FF]?\u200D[\u2695\u2696\u2708\U0001F33E\U0001F373\U0001F37C\U0001F384\U0001F393\U0001F3A4\U0001F3A8\U0001F3EB\U0001F3ED\U0001F4BB\U0001F4BC\U0001F527\U0001F52C\U0001F680\U0001F692\U0001F9AF-\U0001F9B3\U0001F9BC\U0001F9BD\U0001FA70]\uFE0F?(\u200D\u27A1\uFE0F?)?'
      -- a woman or a man doing something, and which way they go
      || '|[\u26F9\U0001F3C3\U0001F3C4\U0001F3CA-\U0001F3CC\U0001F46E-\U0001F471\U0001F473\U0001F477\U0001F481\U0001F482\U0001F486\U0001F487\U0001F575\U0001F645-\U0001F647\U0001F64B\U0001F64D\U0001F64E\U0001F6A3\U0001F6B4-\U0001F6B6\U0001F926\U0001F935\U0001F937-\U0001F939\U0001F93C-\U0001F93E\U0001F9B8\U0001F9B9\U0001F9CD-\U0001F9CF\U0001F9D4\U0001F9D6-\U0001F9DF]([\U0001F3FB-\U0001F3FF]|\uFE0F)?\u200D[\u2640\u2642]\uFE0F?(\u200D\u27A1\uFE0F?)?|[\U0001F3C3\U0001F6B6\U0001F9CE][\U0001F3FB-\U0001F3FF]?\u200D\u27A1\uFE0F?'
      -- two people
      || '|[\U0001F468\U0001F469\U0001F9D1][\U0001F3FB-\U0001F3FF]?\u200D(\u2764\uFE0F?(\u200D\U0001F48B)?|[\U0001F430\U0001F91D\U0001FAEF])\u200D[\U0001F468\U0001F469\U0001F9D1][\U0001F3FB-\U0001F3FF]?'
      -- a family
      || '|[\U0001F468\U0001F469\U0001F9D1](\u200D[\U0001F468\U0001F469\U0001F9D1])?(\u200D[\U0001F466\U0001F467\U0001F9D2]){1,2}'
      -- the other joined ones there are
      || '|\U0001F3F3\uFE0F?\u200D\U0001F308\uFE0F?|\U0001F3F3\uFE0F?\u200D\u26A7\uFE0F?|\U0001F3F4\uFE0F?\u200D\u2620\uFE0F?|\U0001F441\uFE0F?\u200D\U0001F5E8\uFE0F?|\U0001F415\uFE0F?\u200D\U0001F9BA\uFE0F?|\U0001F408\uFE0F?\u200D\u2B1B\uFE0F?|\U0001F426\uFE0F?\u200D\u2B1B\uFE0F?|\U0001F426\uFE0F?\u200D\U0001F525\uFE0F?|\U0001F43B\uFE0F?\u200D\u2744\uFE0F?|\U0001F344\uFE0F?\u200D\U0001F7EB\uFE0F?|\U0001F34B\uFE0F?\u200D\U0001F7E9\uFE0F?|\u26D3\uFE0F?\u200D\U0001F4A5\uFE0F?|\u2764\uFE0F?\u200D\U0001F525\uFE0F?|\u2764\uFE0F?\u200D\U0001FA79\uFE0F?|\U0001F62E\uFE0F?\u200D\U0001F4A8\uFE0F?|\U0001F635\uFE0F?\u200D\U0001F4AB\uFE0F?|\U0001F636\uFE0F?\u200D\U0001F32B\uFE0F?|\U0001F642\uFE0F?\u200D\u2194\uFE0F?|\U0001F642\uFE0F?\u200D\u2195\uFE0F?'
      || ')$') end, false);
$$;
revoke all on function public.one_emoji(text) from public, anon, authenticated;

alter table public.message_reactions drop constraint if exists message_reactions_emoji_check;
alter table public.message_reactions add constraint message_reactions_emoji_check check (emoji in ('up', 'heart', 'laugh', 'party', 'skate', 'fire') or (public.one_emoji(emoji) and strpos(emoji, U&'\FE0F') = 0));

-- Whether this person can see a message at all, the way read_chat shows it: not one hidden by a block or a pause, a club post by someone paused
-- included, and not a reply in a thread they can't open. Reading the chat is asked before this.
create or replace function public.message_open_to(p_uid uuid, p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.messages m left join public.messages t on t.id = m.parent
    where m.id = p_id and m.gone_at is null
      and case when m.official then not exists (select 1 from public.profiles p where p.id = m.sender and p.closed_at is not null) else m.sender is null or public.shown_to(p_uid, m.sender) end
      and (m.parent is null or t.official or t.sender is null or public.shown_to(p_uid, t.sender) or public.runs_channel(p_uid, m.chat_id)));
$$;
revoke all on function public.message_open_to(uuid, uuid) from public, anon, authenticated;

do $do$
declare
  part record;
  def text;
  times integer;
begin
  for part in select * from (values
    -- One of the six picked from the keyboard is the same as its button. Any other is kept without U+FE0F, so one picture written two ways is one
    -- reaction. Never by looking at what others put on: that would tell someone what a person hidden from them reacted with.
    (1, $w$  select x.id, x.chat_id, x.sender, x.official into m from public.messages x where x.id = p_id and x.gone_at is null;$w$,
      $w$  p_emoji := case replace(left(p_emoji, 40), U&'\FE0F', '') when U&'\+01F44D' then 'up' when U&'\2764' then 'heart' when U&'\+01F602' then 'laugh' when U&'\+01F389' then 'party' when U&'\26F8' then 'skate' when U&'\+01F525' then 'fire' else replace(left(p_emoji, 40), U&'\FE0F', '') end;
  select x.id, x.chat_id, x.sender, x.official into m from public.messages x where x.id = p_id and x.gone_at is null;$w$),
    (2, $w$p_emoji not in ('up', 'heart', 'laugh', 'party', 'skate', 'fire')$w$, $w$not (p_emoji in ('up', 'heart', 'laugh', 'party', 'skate', 'fire') or public.one_emoji(p_emoji))$w$),
    -- The chat is held here, so two people can't both be the fortieth. Someone who sees fewer than 40 isn't told why: that
    -- would say someone hidden from them reacted.
    (3, $w$  if not public.safety_try('react', 1000) then$w$,
      $w$  if coalesce(p_on, false) and not exists (select 1 from public.message_reactions r where r.message_id = p_id and r.user_id = me and r.emoji = p_emoji)
     and ((select count(*) from public.message_reactions r where r.message_id = p_id and r.user_id = me) >= 10
       or (not exists (select 1 from public.message_reactions r where r.message_id = p_id and r.emoji = p_emoji)
         and (select count(distinct r.emoji) from public.message_reactions r where r.message_id = p_id) >= 40)) then
    return case when (select count(*) from public.message_reactions r where r.message_id = p_id and r.user_id = me) >= 10
      or (select count(distinct r.emoji) from public.message_reactions r where r.message_id = p_id and r.user_id <> all (public.hidden_from(me))) >= 40
      then jsonb_build_object('ok', false, 'why', 'emojis') else jsonb_build_object('ok', false) end;
  end if;
  if not public.safety_try('react', 1000) then$w$),
    (4, $w$not (m.official or public.shown_to(me, m.sender))$w$, $w$not public.message_open_to(me, p_id)$w$)
  ) v(n, old, new) order by n loop
    def := pg_get_functiondef('public.react(uuid,text,boolean)'::regprocedure);
    if strpos(def, part.new) > 0 then
      continue; -- already in place
    end if;
    times := (length(def) - length(replace(def, part.old, ''))) / length(part.old);
    if times <> 1 then
      raise exception '0095: part % of react is there % times', part.n, times;
    end if;
    execute replace(def, part.old, part.new);
  end loop;
end $do$;

-- Who reacted with what, for anyone who can read the message. Someone hidden by a block isn't counted on the message, and isn't named here.
create or replace function public.who_reacted(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  m record;
  hide uuid[];
begin
  perform public.ready_or_stop();
  select x.chat_id into m from public.messages x where x.id = p_id and x.gone_at is null;
  if not found or not public.messages_on() or not public.can_read_chat(me, m.chat_id) or not public.message_open_to(me, p_id) then
    return jsonb_build_object('ok', false);
  end if;
  hide := public.hidden_from(me);
  return jsonb_build_object('ok', true, 'list', coalesce((select jsonb_agg(jsonb_build_object('e', r.emoji, 'who', r.who) order by r.n desc, r.emoji) from (
    select x.emoji, count(*) n, jsonb_agg(p.username order by p.id <> me, p.username) who
      from public.message_reactions x join public.profiles p on p.id = x.user_id
      where x.message_id = p_id and x.user_id <> all (hide) group by x.emoji) r), '[]'::jsonb));
end;
$$;
revoke all on function public.who_reacted(uuid) from public, anon;
grant execute on function public.who_reacted(uuid) to authenticated;
