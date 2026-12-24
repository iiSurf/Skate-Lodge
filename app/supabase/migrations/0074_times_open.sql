-- Each fundraiser's times on the list, with how many places are left in each (design/new-look-more-club.jpg, the owner's
-- yes 2026-12-24), so a skater can tap an open one straight from there.
--
-- What could a stranger do with this? Nothing. Only a member of the club gets an answer, as before, and the times say how
-- many places are open and whether one is yours: never who took the others. That stays on the fundraiser's own page, with
-- its checks (0068).

create or replace function public.club_fundraisers_list(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := public.la_today();
begin
  perform public.ready_or_stop();
  if not public.in_club_life(p_club) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'can_run', public.is_board(p_club), 'list', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'place', f.place, 'day', f.day, 'from', f.starts, 'until', f.ends, 'each', f.each,
      'my_from', (select min(f.starts + make_interval(mins => f.each * p.slot)) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = auth.uid()),
      'open', public.places_open(f), 'total', public.slots_in(f) * f.people, 'over', f.day < today,
      'mine', (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.user_id = auth.uid()),
      'times', case when f.day >= today then (select jsonb_agg(jsonb_build_object('n', s, 'from', f.starts + make_interval(mins => f.each * s), 'started', public.slot_from(f, s) <= now(),
          'open', greatest(0, f.people - (select count(*) from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s)),
          'mine', exists (select 1 from public.fundraiser_places p where p.fundraiser_id = f.id and p.slot = s and p.user_id = auth.uid())) order by s)
        from generate_series(0, public.slots_in(f) - 1) s) end) order by f.day, f.starts, f.id)
    from public.club_fundraisers f where f.club_id = p_club and f.day >= today - 60), '[]'::jsonb));
end;
$$;
