-- A coach's name leaves their students' plans with their account (2026-12-26). Run after 0085. Safe while the old pages are live, and
-- safe to run twice.
-- "Add to tonight's plan" on a coach's note copies the cues and the coach's name into the plan. The cues stay; the name now goes when
-- the coach's account does, and a phone with an older copy can't put it back.

-- A plan's line keeps a coach's name only while that coach is linked with this skater, or has a clip or a note of theirs. It looks at
-- nothing but the skater's own, so it can't be used to find out who has an account.
create or replace function public.on_plan_names()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(new.items) = 'array' and new.items @? '$[*].coach' then
    new.items := (select coalesce(jsonb_agg(case when jsonb_typeof(i.x) = 'object' and i.x ? 'coach' and not exists (
          select 1 from public.profiles p where p.username = i.x ->> 'coach' and (
            exists (select 1 from public.coach_links l where l.coach = p.id and l.student = new.user_id)
            or exists (select 1 from public.coach_clip_notes n where n.coach = p.id and n.student = new.user_id)
            or exists (select 1 from public.coach_clips c where c.coach = p.id and c.student = new.user_id)))
        then i.x - 'coach' else i.x end order by i.n), '[]'::jsonb)
      from jsonb_array_elements(new.items) with ordinality i(x, n));
  end if;
  return new;
end;
$$;
revoke execute on function public.on_plan_names() from public, anon, authenticated;
create or replace trigger b_plan_names before insert or update on public.practice_plans for each row execute function public.on_plan_names();

-- As in 0085, and now the plans too. The plan's own time doesn't move, so a change waiting on the skater's phone still wins; the phone
-- sees that the words differ and takes the plan without the name.
create or replace function public.on_coach_gone()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  shut boolean := exists (select 1 from public.profiles p where p.id = old.id and p.closed_at is not null);
  name text := (select p.username from public.profiles p where p.id = old.id);
begin
  update public.homework h set put_away = true where h.coach = old.id and (shut or public.is_blocked_between(h.student, old.id));
  delete from public.cue_cards c where c.coach = old.id and (shut or public.is_blocked_between(c.student, old.id));
  delete from public.coach_clip_notes n where n.coach = old.id and (shut or public.is_blocked_between(n.student, old.id));
  if name is not null then
    update public.practice_plans t set items = (select jsonb_agg(case when jsonb_typeof(i.x) = 'object' and i.x ->> 'coach' = name then i.x - 'coach' else i.x end order by i.n)
        from jsonb_array_elements(t.items) with ordinality i(x, n))
      where t.items @> jsonb_build_array(jsonb_build_object('coach', name)) and public.calm_json(t.items); -- one 0067 would refuse never stops a deletion
  end if;
  return old;
end;
$$;
revoke execute on function public.on_coach_gone() from public, anon, authenticated;

-- Names of coaches already gone.
update public.practice_plans t set items = t.items
  where public.calm_json(t.items) and exists (select 1 from jsonb_array_elements(t.items) x where jsonb_typeof(x) = 'object' and x ? 'coach'
    and not exists (select 1 from public.profiles p where p.username = x ->> 'coach'));
