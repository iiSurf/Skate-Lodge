# Accounts without email

**Status: live since 2026-12-22 (bda6a40). "Confirm email" still has to be switched off in both Supabase projects.** The owner asked for this on 2026-12-22 instead of an email sender.

## Making an account

1. The president posts the club's link, QR code or 10-character code where the club already talks.
2. The skater opens it (or types the code), says which age group they're in (under 13, 13 to 17, 18 or older), then gives their email twice and a password. No email is sent.
3. They set up an authenticator app and choose a username.
4. They ask to join. The president approves or rejects each person, or lets everyone in at once.

Sign-ups stay closed to anyone without a working club code, a one-person club invite, or the owner's own invite. One club code can never open more accounts than the number of people it was made for.

## A forgotten password

1. The skater asks their president, who taps ⋯ beside their name, then "Help with a forgotten password", and gets a code. The owner can do it for anyone, on Reports.
2. On You, under "Forgot your password?", they type their email, the code and a new password. Every phone of theirs is signed out (one already open can go on for up to about an hour). Their inbox tells them a code was made, and that it was used.
3. They sign in, with their own authenticator's code as always.

"Change my password", signed in, asks for the authenticator's code again and needs nobody else.

**The owner's own password** can't be reset this way, so a president can never reach it. If the owner forgets it: in Supabase, open the SQL Editor and run this with the real email and a temporary password, then sign in and change it on You.

```sql
update auth.users set encrypted_password = extensions.crypt('a temporary password', extensions.gen_salt('bf', 10)) where email = 'the email';
delete from auth.sessions where user_id = (select id from auth.users where email = 'the email');
```

**A lost authenticator** needs the owner, after making sure it is really them. **Never remove the authenticator alone**: whoever last set the password could then set up their own. Do it all at once, in the SQL Editor, with their real email and a temporary password you give only to them:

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
| A president getting into a member's account | The same: they would need the member's phone. They could lock someone out by changing the password, if they know the email. The person's inbox says so, the club's history keeps it, and the owner can put it right |
| An ex-president using a code they kept | It stops working when they hand over, are paused, or the member leaves |
| Guessing a password code | About a million billion possible codes, and it lasts a day. Wrong tries aren't counted, because then a stranger could end anyone's code |
| Learning from how long an answer takes | A right code takes longer. A wrong one takes about the same for any email. Not measured |

## Turning it on

1. In Supabase, check under Authentication, Sign In / Providers, Email that **Secure password change** and **Require current password** are off ("Change my password" asks for the authenticator instead). Under Users, delete any account still waiting to confirm its email.
2. Run `0057_club_code_accounts.sql` in each project, then `ready.sql`.
3. Merge, so the new pages are live.
4. In each Supabase project: Authentication, Sign In / Providers, Email: switch **Confirm email** off. Until then, people would be asked for a code from an email that never comes.
