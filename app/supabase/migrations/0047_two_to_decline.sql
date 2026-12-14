-- Turning down a waiting schedule suggestion takes two skaters with the rink's stamp, or one coach or club admin, as
-- shop suggestions already do (0031). The owner, 2026-12-13: "Two skaters". Until now one stamp holder could turn down
-- any waiting suggestion alone (0018); supabase/tests/sweep_12_single_decline.sql is the sweep's test of the new rule.
--
-- Only report_change changes, and only its "waiting" branch: the first stamp holder's "This is wrong" is kept and
-- counted ("counted"), and the second one's (or a coach's or club admin's) turns it down ("declined"). A suggestion that
-- goes live with one such call already kept starts with it counted toward the 3 that undo a live change, as a shop's
-- reports do. Who may call it, the 10-a-day limit and the live branch are as in 0018. No table, no new right.

create or replace function public.report_change(p_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  c public.session_changes;
  n integer;
begin
  perform public.ready_or_stop();
  if not public.shared_on() then
    return jsonb_build_object('ok', false, 'why', 'Schedule changes are switched off for now.');
  end if;
  perform public.expire_waiting();
  select * into c from public.session_changes where id = p_id for update;
  if c.id is null or c.status not in ('waiting', 'live') then
    return jsonb_build_object('ok', false, 'why', 'That change can''t be reported now.');
  end if;
  if c.by_user = me then
    return jsonb_build_object('ok', false, 'why', 'That''s your own change.');
  end if;
  if not public.may_change(me, c.rink_id) then
    return jsonb_build_object('ok', false, 'why', 'Only skaters with this rink''s stamp, coaches and club admins can do that here.');
  end if;
  if (select count(*) from public.change_reports r where r.user_id = me and r.at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'why', 'That''s the most for one day. Try again tomorrow.');
  end if;
  if c.status = 'waiting' then
    insert into public.change_reports (change_id, user_id) values (p_id, me) on conflict do nothing;
    select count(*) into n from public.change_reports r where r.change_id = p_id;
    -- Two skaters (the owner, 2026-12-13), or one coach or club admin.
    if public.is_trusted(me) or n >= 2 then
      update public.session_changes set status = 'declined', ended_at = now(), ended_by = me where id = p_id;
      return jsonb_build_object('ok', true, 'done', 'declined');
    end if;
    return jsonb_build_object('ok', true, 'done', 'counted');
  end if;
  perform 1 from public.shared_sessions where id = c.session_id for update;
  if exists (select 1 from public.session_changes l where l.session_id = c.session_id and l.status = 'live' and l.live_at > c.live_at) then
    return jsonb_build_object('ok', false, 'why', 'This session has changed again since.');
  end if;
  insert into public.change_reports (change_id, user_id) values (p_id, me) on conflict do nothing;
  select count(*) into n from public.change_reports r where r.change_id = p_id;
  if public.is_trusted(me) or n >= 3 then
    perform public.revert_change(p_id, 'wrong', me);
    return jsonb_build_object('ok', true, 'done', 'undone');
  end if;
  return jsonb_build_object('ok', true, 'done', 'counted');
end;
$$;
