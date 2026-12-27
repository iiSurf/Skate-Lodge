-- Only accounts of 18 and over can put up a picture, anywhere in a club (the owner, 2026-12-26): a photo in a channel, a thing's picture in a team
-- order, and the club's logo. A member's own photo already works like that (0091). Everyone in the club still sees them, and one can be taken away as before.
-- Run after 0091. Safe while the old pages are live, and safe to run twice. Photos stay switched off with the switch named 'photos' (0056).
-- The four functions are changed where they are, as in 0081, so nothing added to them since is lost.

do $do$
declare
  part record;
  def text;
begin
  for part in select * from (values
    (1, 'public.send_message(bigint,uuid,text,uuid,uuid,text[],boolean,text)', $w$    if char_length(p_photo) not between$w$, $w$    if not public.is_adult(me) then
      return jsonb_build_object('ok', false, 'why', 'age');
    end if;
    if char_length(p_photo) not between$w$),
    -- The photo button shows only for someone who can use it.
    (2, 'public.read_chat(bigint,uuid,bigint)', $w$public.photos_on() and public.club_checked(c.club_id),$w$, $w$public.photos_on() and public.club_checked(c.club_id) and public.is_adult(me),$w$),
    (3, 'public.set_order_picture(bigint,text)', $w$  if p_body !~ '^1$w$, $w$  if not public.is_adult(auth.uid()) then
    return jsonb_build_object('ok', false, 'why', 'age');
  end if;
  if p_body !~ '^1$w$),
    -- The short name can still be changed.
    (4, 'public.set_club_sign(bigint,text,text)', $w$  if p_logo <> '' and (p_logo$w$, $w$  if p_logo <> '' and not public.is_adult(auth.uid()) then
    return jsonb_build_object('ok', false, 'why', 'age');
  end if;
  if p_logo <> '' and (p_logo$w$)
  ) v(n, fn, old, new) order by n loop
    def := pg_get_functiondef(part.fn::regprocedure);
    if strpos(def, part.new) > 0 then
      continue; -- already in place
    end if;
    if (length(def) - length(replace(def, part.old, ''))) / length(part.old) <> 1 then
      raise exception '0092: part % of % isn''t there once', part.n, part.fn;
    end if;
    execute replace(def, part.old, part.new);
  end loop;
end $do$;
