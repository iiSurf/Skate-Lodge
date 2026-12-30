# Accounts without email

**Status: live since 2026-12-22 (bda6a40). "Confirm email" still has to be switched off in both Supabase projects.** The owner asked for this on 2026-12-22 instead of an email sender.

## Making an account

1. The president posts the club's link, QR code or 10-character code where the club already talks.
2. The skater opens it (or types the code), says which age group they're in (under 13, 13 to 17, 18 or older), then gives their email twice and a password. No email is sent.
3. They set up an authenticator app and choose a username.
4. They ask to join. The president approves or rejects each person, or lets everyone in at once.

Since 2026-12-28 an account can also be made with no code, after a robot check ("Without a code", below). Everyone else needs a working club code, a one-person club invite, or the owner's own invite. One club code can never open more accounts than the number of people it was made for.

## A forgotten password

The skater's own recovery codes are the way back in ("Recovery codes", below). When those are lost too:

1. Their president opens **Help someone back in**, above the members on the Club page (or ⋯ beside their name), and makes a code. The owner can do it for anyone, on Reports.
2. On Profile, under "Forgot your password?", the skater types their email, the code and a new password. Every phone of theirs is signed out (one already open can go on for up to about an hour). Their inbox tells them a code was made, and that it was used.
3. They sign in, with their own authenticator's code as always.

"Change my password", signed in, asks for the authenticator's code again and needs nobody else.

**The owner's own password** can't be reset this way, so a president can never reach it. If the owner forgets it: in Supabase, open the SQL Editor and run this with the real email and a temporary password, then sign in and change it on You.

```sql
update auth.users set encrypted_password = extensions.crypt('a temporary password', extensions.gen_salt('bf', 10)) where email = 'the email';
delete from auth.sessions where user_id = (select id from auth.users where email = 'the email');
```

**A lost authenticator** takes a recovery code, or one from the president ("Recovery codes", below). By hand, for the owner's own account or when nothing else is left, and only after making sure it is really them. **Never remove the authenticator alone**: whoever last set the password could then set up their own. Do it all at once, in the SQL Editor, with their real email and a temporary password you give only to them:

```sql
begin;
update auth.users set encrypted_password = extensions.crypt('a temporary password', extensions.gen_salt('bf', 10)) where email = 'their email';
delete from auth.sessions where user_id = (select id from auth.users where email = 'their email');
delete from public.password_codes where user_id = (select id from auth.users where email = 'their email');
delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'their email');
commit;
```

They sign in straight away, set up a new authenticator, and change the password on You.

**Someone who forgets their password before choosing a username** has no name to make a code for. Nothing is in the account yet: the owner deletes it in Supabase (Authentication, Users) and they start again.

## What could a stranger do with this?

| They try | What stops it |
|---|---|
| Making an account without a code | The database refuses it, whatever the page says |
| Guessing a club's code | About a million billion possible codes. **Known gap:** nothing slows the guessing on its own, as before |
| Using a code someone passed on | They get an account of their own, but not the club: the president has to let them in. The list says to let in only people you know |
| Using up a club's code with made-up accounts | It stops at the number of people it was made for. The president makes a new one |
| Signing up with someone else's email | It works, because emails aren't checked. They get an empty account, and that person can't make one until the owner deletes it |
| Finding out which emails have accounts | The page says the same words for every refusal. **Known gap:** someone calling Supabase directly can tell |
| Setting someone's password | Takes a code only a president or the owner can make, and their email. It still doesn't open the account without their authenticator |
| A president getting into a member's account | The same: they would need the member's phone. They could lock someone out by changing the password, if they know the email. The person's inbox says so, Skate Lodge's own record keeps who made the code (`0102`; before, the club's history), and the owner can put it right |
| An ex-president using a code they kept | It stops working when they hand over, are paused, or the member leaves |
| Guessing a password code | About a million billion possible codes, and it lasts a day. Wrong tries aren't counted, because then a stranger could end anyone's code |
| Learning from how long an answer takes | A right code takes longer. A wrong one takes about the same for any email. Not measured |

## Without a code (the owner, 2026-12-28: "Yes, no code needed")

"New here" on the Profile page, and the welcome page, offer **Make an account**. It opens `/start#me`: the age first, then an email typed twice, a password and Cloudflare's robot check. It's the same page as Start a club, without the club, so Cloudflare's script still runs on that one page only and never where people sign in. On a phone it's on step 1 of the first-day setup, and on Home while signed out. Two-step sign-in and a username follow as for everyone.

Right after the username, once, it asks **Skate with a club?**: Join a club (type its code), Continue without a club (the first of the three first steps still empty, then Home), or Start a club. Someone who came with a club's code, or who is starting a club, isn't asked. Joining a club still takes its link or code, and its president's yes.

### What could a stranger do with this?

A stranger could already get an account by tapping Start a club and never starting one. This says so plainly and gives it its own limit, so what an account can see or do doesn't change.

| They try | What stops it |
|---|---|
| Making accounts with a script | Each takes a passed robot check, checked by our server, which gets a ticket that opens one account within an hour. At most 300 a day. Without a ticket, a code or an invite, the database refuses |
| Using the club check's pass for this, or the other way around | The server checks what the pass was run for, and the ticket says which kind it is |
| Using up the day's 300 | Each costs a passed check. Codes, invites and Start a club keep working. **Known gap** |
| Getting into a club, or seeing its people | Nothing about a club shows until its president lets them in |
| Reaching a teenager | The same rules as any account: no messages between someone of 18 or over and someone under 18, friends only when both say yes |
| Saying they're older or younger than they are | They can, as with a club's code. The age is their own word. **Known gap** |
| Signing up with someone else's email | It works, because emails aren't checked, and that person then can't make an account until the owner deletes it. **Known gap**, and easier now that no code is needed. Clearing accounts never finished is under Suggested in `ROADMAP.md` |

Off switch: `open_accounts` (`BAD-DAY.md`). The owner's alert when sign-ups jump counts these too.

## Recovery codes (built 2026-12-28, `0100`, not live; drawn in `design/recovery-codes.jpg`, `-president.jpg` and `-desk.jpg`)

The owner has no money for a domain and doesn't want anyone answering password emails, so skaters get themselves back in. It costs nothing: the codes are made and checked in our own database.

**Getting them**

- Right after the username, before "Skate with a club?": eight codes of 12 letters and numbers, shown once.
- **They go in the skater's own password app** (the owner, 2026-12-28), beside the email, the password and the authenticator, so there's one place to look. A website can't write into a password app, so the page copies the codes and shows where to paste them: the Notes of the Skate Lodge entry in Apple's Passwords, or the Note in Google Password Manager. "Save a file" is there for anyone who keeps things another way.
- The page says plainly that with no club, nobody can let them back in without these. "They're in" goes on. Until then the set before it keeps working. Leaving before copying makes a new set next time; leaving after copying asks "They're in" again, because phones often reload a page after a visit to another app.
- What is copied says Skate Lodge and the codes, never the email.
- Accounts from before this are asked once on each device, by a card at the top of Profile, with Not now.
- Profile, Recovery codes: how many are left; Check one, which says whether a code still works without using it up; and Make new codes, which asks for the authenticator's code and ends the old ones. About a month after sign-up, once, Profile asks people to check they can find theirs. At two left, it says so.

**Using one.** Nobody else is needed.

| Lost | What they give | What happens |
|---|---|---|
| The password | Email, a recovery code, a new password | The password changes and every phone is signed out. Signing in still takes their authenticator |
| The authenticator | Their password first, then a recovery code and a new password | In one step: the new password is set, every phone is signed out, the old authenticator goes. The rest of the old codes stop, as they may be on the lost phone. They sign in, set up a new one, and get new codes |

**The president is only for lost codes** (the owner, 2026-12-28: "maybe club president doesnt need to be involved", then "the president can issue new recovery codes to the user"). They make **one code that works once, for a day**, never a set of eight: whoever makes a code has seen it, and a set would leave the president holding keys to the account for years. It does what one recovery code does. Once back in, the member makes their own new eight, which nobody else sees.

- Where: "Help someone back in", on the Club page above the members, for the president only. It stays there, so it's also how a new president finds out. The ⋯ beside a member opens the same thing.
- It says what to do: be sure it's them, give them the code, have them sign in and save new ones.
- A club the owner hasn't checked yet can't make one, and now says so instead of "That can't be done for this person".

**Who can't get back in**

| Lost | In a club | No club |
|---|---|---|
| The codes only | Nothing is wrong: make new ones in Profile | The same |
| The codes and the password | The president's code | **Locked out for good** |
| The codes and the authenticator | Their password and the president's code | **Locked out for good** |
| The password and the authenticator, not the codes | The president's code for one, their own for the other | **Locked out for good** |
| All three | **Locked out for good** | **Locked out for good** |

They can make a new account, with a different email, since the old account still holds theirs. A practice log still on their phone can be moved into it.

**Why the codes alone never open an account:** then anyone who found the sheet, and knew the email, would have it. So two codes from the same place never do both: after a recovery code sets a password, no recovery code can remove the authenticator until the old one has been used to sign in, and the same goes for two codes from a president.

**Why a new password with a new authenticator:** for a moment only the password guards the account, so it has to be one that nobody else has.

### What could a stranger do with this?

| They try | What stops it |
|---|---|
| Guessing a code | 12 letters and numbers: about a billion billion possible codes |
| Using a sheet they found | They need the email as well, and could then only change the password, not get in. The person can set it back with another code. At most one password a day by recovery code, so a thief can't use them all up at once. **Known gap:** the person is held up for that day too, unless their president helps |
| Using a password they stole | They need a recovery code as well. **Known gap, chosen:** with everything in one password app, whoever opens that app has the account. The authenticator is often in there already, the app has its own lock, and codes nobody can find are the likelier trouble |
| Taking codes from a copy of the database | Only scrambled codes are kept, each account's scrambled its own way |
| A president getting into a member's account | One code changes only the password, and a second can't then remove the authenticator. **Known gap:** a president who already knows the password could. The member's inbox says a code was made and used, and Skate Lodge's own record keeps who made it (`0102`; before, the club's history) |
| Making new codes on a phone left open | Takes the authenticator's code from the last 5 minutes. A first set takes one from the last hour, and an account more than a day old is told in its inbox |
| Using a phone whose sign-in was ended | A phone keeps its pass for up to an hour after. Making codes, replacing the authenticator and clearing the rule above all check that the sign-in is still open |
| Finding out which emails have accounts | The same words for every refusal, and about the same time taken |
| Reaching the owner's account | Codes are never made for it, as with a president's code. The owner gets back in through Supabase's SQL Editor instead ("A forgotten password" and "A lost authenticator", above). The app has no way to add a second authenticator |

The person's inbox says whenever a code is used or a new set is made. Off switch: `recovery_codes`. Turning it off stops both making and using them; a president's codes go on.

**Before it goes live**

1. In the testing project: `0099_open_accounts.sql`, then `0100_recovery_codes.sql`, then `ready.sql`. Line 124 says whether the database may remove an authenticator.
2. There, with a made-up account: lose the authenticator, use a code, and see that signing in asks for a new one. It has only been tried on a stand-in.
3. The steps for the password apps on a real iPhone and a real Android phone. Their exact words haven't been checked.
4. The same two scripts and `ready.sql` in the main project. Then the pages.

## Turning it on

1. In Supabase, check under Authentication, Sign In / Providers, Email that **Secure password change** and **Require current password** are off ("Change my password" asks for the authenticator instead). Under Users, delete any account still waiting to confirm its email.
2. Run `0057_club_code_accounts.sql` in each project, then `ready.sql`.
3. Merge, so the new pages are live.
4. In each Supabase project: Authentication, Sign In / Providers, Email: switch **Confirm email** off. Until then, people would be asked for a code from an email that never comes.
