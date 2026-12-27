-- Any emoji as a reaction (the owner, 2026-12-26): the six stay, and one more from the phone's own keyboard. Safe to run twice.
-- What could someone do with this? Send words as a "reaction", spell something with flags, cover a message in emoji, or put something rude on it without
-- being seen. So the database takes one emoji and nothing else, a person has 10 on a message and a message 40 different ones, and everyone who can read
-- the message can see who reacted.

-- Exactly one emoji: a picture sign, with its skin tone, or joined to another the way families and jobs are; a number in a box; a country's own flag.
-- Never a letter, and never two flag letters that aren't a country. The middle finger is refused.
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
    else t ~ ('^([0-9#*]\uFE0F?\u20E3|\U0001F3F4(\U000E0067\U000E0062\U000E0065\U000E006E\U000E0067|\U000E0067\U000E0062\U000E0073\U000E0063\U000E0074|\U000E0067\U000E0062\U000E0077\U000E006C\U000E0073)\U000E007F|'
      || '[\u00A9\u00AE\u203C\u2049\u2122\u2139\u2194-\u2199\u21A9-\u21AA\u231A-\u231B\u2328\u2388\u23CF\u23E9-\u23F3\u23F8-\u23FA\u24C2\u25AA-\u25AB\u25B6\u25C0\u25FB-\u25FE\u2600-\u2605\u2607-\u2612\u2614-\u2685\u2690-\u2705\u2708-\u2712\u2714\u2716\u271D\u2721\u2728\u2733-\u2734\u2744\u2747\u274C\u274E\u2753-\u2755\u2757\u2763-\u2767\u2795-\u2797\u27A1\u27B0\u27BF\u2934-\u2935\u2B05-\u2B07\u2B1B-\u2B1C\u2B50\u2B55\u3030\u303D\u3297\u3299\U0001F000-\U0001F0FF\U0001F10D-\U0001F10F\U0001F12F\U0001F16C-\U0001F171\U0001F17E-\U0001F17F\U0001F18E\U0001F191-\U0001F19A\U0001F1AD-\U0001F1E5\U0001F201-\U0001F20F\U0001F21A\U0001F22F\U0001F232-\U0001F23A\U0001F23C-\U0001F23F\U0001F249-\U0001F3FA\U0001F400-\U0001F53D\U0001F546-\U0001F64F\U0001F680-\U0001F6FF\U0001F774-\U0001F77F\U0001F7D5-\U0001F7FF\U0001F80C-\U0001F80F\U0001F848-\U0001F84F\U0001F85A-\U0001F85F\U0001F888-\U0001F88F\U0001F8AE-\U0001F8FF\U0001F90C-\U0001F93A\U0001F93C-\U0001F945\U0001F947-\U0001FAFF](\uFE0F|[\U0001F3FB-\U0001F3FF])?'
      || '(\u200D[\u2194\u2195\u2620\u2640\u2642\u2695\u2696\u26A7\u2708\u2744\u2764\u27A1\u2B1B\U0001F308\U0001F32B\U0001F33E\U0001F373\U0001F37C\U0001F384\U0001F393\U0001F3A4\U0001F3A8\U0001F3EB\U0001F3ED\U0001F466-\U0001F469\U0001F48B\U0001F4A5\U0001F4A8\U0001F4AB\U0001F4BB\U0001F4BC\U0001F525\U0001F527\U0001F52C\U0001F5E8\U0001F680\U0001F692\U0001F7E9\U0001F7EB\U0001F91D\U0001F9AF-\U0001F9B3\U0001F9BA\U0001F9BC\U0001F9BD\U0001F9D1\U0001F9D2\U0001FA79](\uFE0F|[\U0001F3FB-\U0001F3FF])?){0,3})$') end, false);
$$;
revoke all on function public.one_emoji(text) from public, anon, authenticated;

alter table public.message_reactions drop constraint if exists message_reactions_emoji_check;
alter table public.message_reactions add constraint message_reactions_emoji_check check (emoji in ('up', 'heart', 'laugh', 'party', 'skate', 'fire') or public.one_emoji(emoji));

do $do$
declare
  part record;
  def text;
  times integer;
begin
  for part in select * from (values
    -- One of the six picked from the keyboard is the same as its button.
    (1, $w$  select x.id, x.chat_id, x.sender, x.official into m from public.messages x where x.id = p_id and x.gone_at is null;$w$,
      $w$  p_emoji := case replace(left(p_emoji, 40), U&'\FE0F', '') when U&'\+01F44D' then 'up' when U&'\2764' then 'heart' when U&'\+01F602' then 'laugh' when U&'\+01F389' then 'party' when U&'\26F8' then 'skate' when U&'\+01F525' then 'fire' else left(p_emoji, 40) end;
  select x.id, x.chat_id, x.sender, x.official into m from public.messages x where x.id = p_id and x.gone_at is null;$w$),
    (2, $w$p_emoji not in ('up', 'heart', 'laugh', 'party', 'skate', 'fire')$w$, $w$not (p_emoji in ('up', 'heart', 'laugh', 'party', 'skate', 'fire') or public.one_emoji(p_emoji))$w$),
    -- The chat is held here, so two people can't both be the fortieth.
    (3, $w$  if not public.safety_try('react', 1000) then$w$,
      $w$  if coalesce(p_on, false) and not exists (select 1 from public.message_reactions r where r.message_id = p_id and r.user_id = me and r.emoji = p_emoji)
     and ((select count(*) from public.message_reactions r where r.message_id = p_id and r.user_id = me) >= 10
       or (not exists (select 1 from public.message_reactions r where r.message_id = p_id and r.emoji = p_emoji)
         and (select count(distinct r.emoji) from public.message_reactions r where r.message_id = p_id) >= 40)) then
    return jsonb_build_object('ok', false, 'why', 'emojis');
  end if;
  if not public.safety_try('react', 1000) then$w$)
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
  select x.id, x.chat_id, x.sender, x.official into m from public.messages x where x.id = p_id and x.gone_at is null;
  if not found or not public.messages_on() or not public.can_read_chat(me, m.chat_id) or not (m.official or public.shown_to(me, m.sender)) then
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
