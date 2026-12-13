-- "Download everything" includes what 0029 to 0031 keep about a skater (found 2026-12-12 while planning the program
-- journal): the download read your skates' sharpening alerts and the shops you suggested, confirmed or reported from
-- nowhere, since a skater can't read those tables directly (on purpose: they hold other skaters' rows too). Your skates
-- themselves are read from their own table by the page (account.js).
--
-- One function, the same shape as my_reports(): read only, only the caller's own rows, and nothing about anyone else
-- (never who else suggested or confirmed a shop). Stops unless the account is ready (two-step passed, not paused).

create function public.my_skate_extras()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.ready_or_stop();
  return jsonb_build_object(
    -- When each pair was found due for sharpening, and when the phone was told.
    'sharpen_alerts', (select coalesce(jsonb_agg(jsonb_build_object('pair', a.pair_id, 'cut_at', a.cut_at, 'minutes', a.minutes, 'at', a.at, 'pushed_at', a.pushed_at) order by a.at), '[]'::jsonb)
      from public.sharpen_alerts a where a.user_id = me),
    -- Shops this skater suggested, or confirmed for someone else: the shop, never who. The exact time is given only
    -- for the skater's own action (suggesting, or confirming, which makes it live); what someone else did is a day
    -- only, so the times can't point at another skater at a quiet rink (the review of 2026-12-12).
    'shop_suggestions', (select coalesce(jsonb_agg(case when s.by_user = me then jsonb_build_object(
        'you', 'suggested', 'name', s.name, 'rink', s.rink_id, 'at_rink', s.at_rink, 'services', to_jsonb(s.services),
        'site', s.site, 'status', s.status, 'suggested_at', s.created_at, 'live_on', s.live_at::date, 'ended_on', s.ended_at::date)
      else jsonb_build_object(
        'you', 'confirmed', 'name', s.name, 'rink', s.rink_id, 'at_rink', s.at_rink, 'services', to_jsonb(s.services),
        'site', s.site, 'status', s.status, 'confirmed_at', s.live_at, 'ended_on', s.ended_at::date) end
      order by s.created_at), '[]'::jsonb)
      from public.shop_suggestions s where s.by_user = me or s.confirmed_by = me),
    -- "This is wrong" on a shop.
    'shop_reports', (select coalesce(jsonb_agg(jsonb_build_object('shop', r.shop, 'at', r.at) order by r.at), '[]'::jsonb)
      from public.shop_reports r where r.user_id = me));
end;
$$;

revoke execute on function public.my_skate_extras() from public, anon;
grant execute on function public.my_skate_extras() to authenticated;
