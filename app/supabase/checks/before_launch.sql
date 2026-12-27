-- What's in Skate Lodge before people start using it (the owner, 2026-12-27: "should we clear any test data"). Paste into the REAL project's SQL
-- Editor and press Run. It only reads: nothing is changed or deleted. Usernames, and the names of clubs and of what clubs have made; never an email,
-- an age, a message or anything somebody wrote. A locked channel is only counted: its name is for those invited. Look for made-up accounts, clubs,
-- dates and answers. Answers about a rink's crowd keep no user, so they stay when the account that gave them is deleted.
select t.what, t.name, t.day, t.more from (
  select 1 as n, 'Account' as what, p.username as name, (p.created_at at time zone 'America/Los_Angeles')::date as day,
    concat_ws(', ', coalesce((select string_agg(c.name, ', ' order by c.name) from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = p.id), 'no club'),
      case when exists (select 1 from public.practice_sessions s where s.user_id = p.id) then 'has practice' else 'no practice' end, case when p.closed_at is not null then 'paused' end) as more
    from public.profiles p
  union all
  select 2, 'Sign-up never finished', count(*)::text, max((u.created_at at time zone 'America/Los_Angeles')::date), 'no username yet, and the day the newest began'
    from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id) having count(*) > 0
  union all
  select 3, 'Club', c.name, (c.asked_at at time zone 'America/Los_Angeles')::date, concat_ws(', ', c.status, 'members: ' || (select count(*) from public.club_members m where m.club_id = c.id),
      'messages: ' || (select count(*) from public.messages g join public.chats h on h.id = g.chat_id where h.club_id = c.id and g.gone_at is null),
      'locked channels: ' || (select count(*) from public.chats h where h.club_id = c.id and h.locked and h.ended_at is null),
      'volunteer hours written down: ' || (select count(*) from public.club_hours h where h.club_id = c.id),
      'quarters with volunteer hours set: ' || (select count(*) from public.club_quarters q where q.club_id = c.id))
    from public.clubs c
  union all
  select 3.5, 'Channel', h.name, (h.made_at at time zone 'America/Los_Angeles')::date, c.name || ', messages: ' || (select count(*) from public.messages g where g.chat_id = h.id and g.gone_at is null)
    from public.chats h join public.clubs c on c.id = h.club_id where not h.main and not h.locked and h.ended_at is null
  union all
  select 4, 'Calendar date', d.title, d.day, c.name from public.club_dates d join public.clubs c on c.id = d.club_id
  union all
  select 5, 'Fundraiser', f.name, f.day, c.name from public.club_fundraisers f join public.clubs c on c.id = f.club_id
  union all
  select 6, 'Order', o.name, (o.made_at at time zone 'America/Los_Angeles')::date, c.name from public.club_orders o join public.clubs c on c.id = o.club_id
  union all
  select 7, 'Skate shop suggested', s.name, (s.created_at at time zone 'America/Los_Angeles')::date, s.status from public.shop_suggestions s
  union all
  select 7.5, 'Skate shop somebody said is wrong', r.shop, max((r.at at time zone 'America/Los_Angeles')::date), 'times: ' || count(*) || ', and one from a coach or a club president takes it off the page'
    from public.shop_reports r group by r.shop
  union all
  select 8, 'Ice time added by skaters', r.name, s.day, case when s.cancelled then 'canceled' when s.removed then 'taken away' else 'showing' end from public.shared_sessions s join public.rinks r on r.id = s.rink_id
  union all
  select 8.5, 'Ice time change waiting for a yes', r.name, s.day, s.action from public.session_changes s join public.rinks r on r.id = s.rink_id where s.status = 'waiting'
  union all
  select 9, 'How busy it was, answered', r.name, d.day, d.part || ', answers: ' || (d.b1 + d.b2 + d.b3 + d.b4) from public.crowd_days d join public.rinks r on r.id = d.rink_id
  union all
  select 10, 'Report after skating', r.name, s.week, 'the week it was in, ' || s.part || ', ' || s.busy || ', ' || s.ice from public.session_reports s join public.rinks r on r.id = s.rink_id
) t order by t.n, t.day, t.name;
