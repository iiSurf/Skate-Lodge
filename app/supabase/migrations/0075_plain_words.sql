-- 0075: the app's own sentences in plain words, with no hyphens (the owner, 2026-12-24).
--
-- Names of badges, lines in the inbox and the reasons a request is turned down are written inside functions. This changes
-- only those words: each function is made again from its own text with the old words swapped for the new ones, so who may
-- call it, whose rights it runs with and what it does all stay as they were. Safe to run twice.
--
-- A later script that copies a function out of an older script must use these words (tests/words.test.js looks).

do $do$
declare
  pair record;
  fn record;
  def text;
  missing text := '';
begin
  create temp table plain_words (old text primary key, new text not null) on commit drop;
  insert into plain_words (old, new) values
      ($w$That target can''t be logged for this skill. Jumps take "land some of some", other skills take stars.$w$, $w$That target doesn''t fit this skill. Jumps use a number landed out of tries, other skills use stars.$w$),
      ($w$That time is on the list again already, so there''s nothing to put back.$w$, $w$That time is already back on the list.$w$),
      ($w$Ten cancellations in a day is the most, even for a coach or club admin.$w$, $w$You can cancel up to 10 sessions a day, even as a coach or club admin.$w$),
      ($w$That''s 3 rinks in 4 hours, the most there can be. Try again later.$w$, $w$You can check in at up to 3 rinks in 4 hours. Try again later.$w$),
      ($w$'By your club''s president. If you didn''t ask, tell Skate Lodge.'$w$, $w$'Made by your club''s president. If you didn''t ask for it, tell Skate Lodge.'$w$),
      ($w$This visit is already reported, or the check-in has run out.$w$, $w$You already reported this visit, or your check in has ended.$w$),
      ($w$Off-ice work can be logged for today or the 2 days before.$w$, $w$Off ice work can be logged for today or the 2 days before.$w$),
      ($w$Sign-ups aren''t open yet, and this invite doesn''t match.$w$, $w$Sign up isn''t open yet, and this invite doesn''t match.$w$),
      ($w$That name is kept for Skate Lodge itself. Choose another.$w$, $w$That name is reserved for Skate Lodge. Choose another.$w$),
      ($w$A username is 3 to 20 lower-case letters, numbers or _.$w$, $w$A username is 3 to 20 lowercase letters, numbers or _.$w$),
      ($w$This phone''s alert address wasn''t one we can use.$w$, $w$We can''t send alerts to this browser. Try another one.$w$),
      ($w$That''s the most for one day. Try again tomorrow.$w$, $w$You''ve reached today''s limit. Try again tomorrow.$w$),
      ($w$Twenty in a day is the most. Try again tomorrow.$w$, $w$You can undo up to 20 changes a day. Try again tomorrow.$w$),
      ($w$'By Skate Lodge. If you didn''t ask, tell us.'$w$, $w$'Made by Skate Lodge. If you didn''t ask for it, tell us.'$w$),
      ($w$That''s 6 for that day, the most there can be.$w$, $w$You can log off ice work up to 6 times a day.$w$),
      ($w$That''s 10 lines already for these two weeks.$w$, $w$You''ve given this student 10 homework items for these two weeks, which is the most.$w$),
      ($w$Lock-screen alerts are switched off for now.$w$, $w$Lock screen alerts are switched off for now.$w$),
      ($w$That''s the most picks. Unpick some first.$w$, $w$You''ve picked as many sessions as you can. Remove some first.$w$),
      ($w$'Report on 5 sessions for other skaters.'$w$, $w$'Tell other skaters how 5 sessions were.'$w$),
      ($w$'10 schedule changes of yours went live.'$w$, $w$'Suggest 10 schedule changes that go live.'$w$),
      ($w$'50 schedule changes of yours went live.'$w$, $w$'Suggest 50 schedule changes that go live.'$w$),
      ($w$That session isn''t on the list any more.$w$, $w$That session is no longer on the list.$w$),
      ($w$That suggestion isn''t waiting any more.$w$, $w$That suggestion is no longer open.$w$),
      ($w$'A schedule change of yours went live.'$w$, $w$'Suggest a schedule change that goes live.'$w$),
      ($w$Those colours aren''t all from our set.$w$, $w$Choose your colors from the ones shown.$w$),
      ($w$'A new-password code was made for you'$w$, $w$'A code for a new password was made for you'$w$),
      ($w$'Be at a competition with your club.'$w$, $w$'Come to a competition with your club.'$w$),
      ($w$That''s how the session is already.$w$, $w$The session is already set that way.$w$),
      ($w$That session is already cancelled.$w$, $w$That session is already canceled.$w$),
      ($w$' skaters who count themselves.'$w$, $w$' skaters who picked that session.'$w$),
      ($w$That colour isn''t unlocked yet.$w$, $w$That color isn''t unlocked yet.$w$),
      ($w$'made a new-password code for '$w$, $w$'made a password code for '$w$),
      ($w$Cancelling more than 3 sessions$w$, $w$Canceling more than 3 sessions$w$),
      ($w$That drawing couldn''t be kept.$w$, $w$That drawing couldn''t be saved.$w$),
      ($w$That homework isn''t complete.$w$, $w$Check the skill, the target and the week.$w$),
      ($w$'A new rink on your passport'$w$, $w$'A new rink in your passport'$w$),
      ($w$'Log off-ice work 10 times.'$w$, $w$'Log off ice work 10 times.'$w$),
      ($w$'Any off-ice work on 3 days'$w$, $w$'Any off ice work on 3 days'$w$),
      ($w$That''s the most for today.$w$, $w$You''ve reached today''s limit. Try again tomorrow.$w$),
      ($w$'Off-ice jumps on 2 days'$w$, $w$'Off ice jumps on 2 days'$w$),
      ($w$Counting starts at 18.$w$, $w$Only skaters 18 and over can be counted.$w$),
      ($w$'Twenty-five sessions'$w$, $w$'25 sessions'$w$),
      ($w$'Two weeks running'$w$, $w$'Two weeks in a row'$w$),
      ($w$'Log off-ice work.'$w$, $w$'Log off ice work.'$w$),
      ($w$ticked who came to $w$, $w$marked who came to $w$),
      ($w$'A month of habit'$w$, $w$'Four weeks in a row'$w$),
      ($w$'Back as it was: '$w$, $w$'Changed back: '$w$),
      ($w$'Getting regular'$w$, $w$'Finding your rhythm'$w$),
      ($w$'Off-ice regular'$w$, $w$'Off ice regular'$w$),
      ($w$'Hundred landed'$w$, $w$'One hundred landings'$w$),
      ($w$'First landed'$w$, $w$'First landing'$w$),
      ($w$'Team colours'$w$, $w$'Team colors'$w$),
      ($w$'Ten sessions'$w$, $w$'10 sessions'$w$),
      ($w$'Cancelled: '$w$, $w$'Canceled: '$w$),
      ($w$'Ten landed'$w$, $w$'Ten landings'$w$),
      ($w$'Five Solid'$w$, $w$'Five Solid skills'$w$),
      ($w$'Now Solid'$w$, $w$'First Solid skill'$w$),
      ($w$|| ' – ' ||$w$, $w$|| ' to ' ||$w$),
      ($w$'Off-ice'$w$, $w$'Off ice'$w$);

  for fn in
    select p.oid, p.proname from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
       and p.prolang in (select l.oid from pg_language l where l.lanname in ('plpgsql', 'sql'))
       and exists (select 1 from plain_words x where position(x.old in p.prosrc) > 0)
     order by p.oid
  loop
    def := pg_get_functiondef(fn.oid);
    for pair in select x.old, x.new from plain_words x order by length(x.old) desc loop
      def := replace(def, pair.old, pair.new);
    end loop;
    execute def;
  end loop;

  /* Every new sentence is somewhere now, or the old one wasn't where it was expected. */
  select coalesce(string_agg(x.new, ' | '), '') into missing from plain_words x
   where not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and position(x.new in p.prosrc) > 0);
  if missing <> '' then raise exception 'These words are in no function: %', missing; end if;
end $do$;

/* The same words where they are kept in rows. */
update public.level_rewards set name = 'Ring color: ' || substr(name, length('Avatar colour: ') + 1) where name like 'Avatar colour: %';
update public.schedule_sources set label = 'Kraken''s public and drop in calendar' where label = 'Kraken''s public and drop-in calendar';
