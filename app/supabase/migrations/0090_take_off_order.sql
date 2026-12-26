-- The order of someone who has left the club (the owner, 2026-12-26: whoever runs an order "should be able to edit things like this").
-- Run after 0089. Safe while the old pages are live, and safe to run twice. Someone who left after an order closed, whose order was then
-- given more time, stayed on it for good: they couldn't change it, and nobody could take it off.

-- 1. As in 0061, and says who has left.
create or replace function public.order_list(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  o public.club_orders;
begin
  perform public.ready_or_stop();
  select * into o from public.club_orders x where x.id = p_id;
  if not found or not public.is_purchaser(o.club_id) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'name', o.name, 'cleared', o.cleared_at is not null,
    'people', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'total', case when o.cleared_at is null then public.order_total(o.id, w.user_id) else w.due end, 'paid', y.cents, 'by', public.name_of(y.by_user), 'at', y.at,
        'left', not exists (select 1 from public.club_members m where m.club_id = o.club_id and m.user_id = w.user_id)) order by p.username)
      from (select s.user_id, s.due from public.orders_sent s where s.order_id = o.id and (o.cleared_at is null or s.due is not null)
        union select z.user_id, null from public.order_payments z where z.order_id = o.id and not exists (select 1 from public.orders_sent s where s.order_id = o.id and s.user_id = z.user_id)) w
      join public.profiles p on p.id = w.user_id left join public.order_payments y on y.order_id = o.id and y.user_id = w.user_id), '[]'::jsonb),
    'list', coalesce((select jsonb_agg(jsonb_build_object('item', i.id, 'username', p.username, 'side', i.side, 'name', i.name, 'size', k.size, 'cents', i.cents) order by p.username, i.id)
    from public.order_choices k join public.order_items i on i.id = k.item_id join public.profiles p on p.id = k.user_id where k.order_id = p_id), '[]'::jsonb));
end;
$$;

-- 2. Takes the order of someone who has left off, by whoever runs the club's orders and nobody else. Never a member's: that one is
-- theirs to change. A payment already marked stays, so the club sees there is money to give back.
create or replace function public.take_off_order(p_id bigint, p_username text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.club_orders;
  who uuid;
begin
  perform public.ready_or_stop();
  o := public.hold_order(p_id);
  if o.id is null then
    return jsonb_build_object('ok', false);
  end if;
  select p.id into who from public.profiles p join public.orders_sent s on s.order_id = p_id and s.user_id = p.id
    where p.username = p_username and not exists (select 1 from public.club_members m where m.club_id = o.club_id and m.user_id = p.id);
  if who is null or o.cleared_at is not null then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  if not public.safety_try('approve', 300) then
    return jsonb_build_object('ok', false, 'why', 'limit');
  end if;
  delete from public.orders_sent s where s.order_id = p_id and s.user_id = who;
  perform public.club_log(o.club_id, 'took ' || public.name_of(who) || ', who has left, off the order ' || o.name);
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.order_list(bigint), public.take_off_order(bigint, text) from public, anon;
grant execute on function public.order_list(bigint) to authenticated;
grant execute on function public.take_off_order(bigint, text) to authenticated;
