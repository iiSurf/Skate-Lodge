# Accounts without email

**Status: built on the branch `club-code-signup`, not live.** The owner asked for this on 2026-12-22 instead of an email sender.

## Making an account

1. The president posts the club's link, QR code or 10-character code where the club already talks.
2. The skater opens it (or types the code), gives their month and year of birth, their email twice, and a password. No email is sent.
3. They set up an authenticator app and choose a username.
4. They ask to join. The president approves or rejects each person, or lets everyone in at once.

Sign-ups stay closed to anyone without a working club code, a one-person club invite, or the owner's own invite. One club code can never open more accounts than the number of people it was made for.

## A forgotten password

1. The skater asks their president, who taps ⋯ beside their name, then "Help with a forgotten password", and gets a code. The owner can do it for anyone, on Reports.
2. On You, under "Forgot your password?", they type their email, the code and a new password. Every phone of theirs is signed out.
3. They sign in, with their own authenticator's code as always.

"Change my password", signed in, asks for the authenticator's code again and needs nobody else.

**The owner's own password** can't be reset this way, so a president can never reach it. If the owner forgets it: in Supabase, open the SQL Editor and run this with the real email and a temporary password, then sign in and change it on You.

```sql
update auth.users set encrypted_password = extensions.crypt('a temporary password', extensions.gen_salt('bf', 10)) where email = 'the email';
```

**A lost authenticator** still needs the owner, who removes it in Supabase after making sure it is them. If the password is forgotten too, do the password first: a code isn't made for someone with no authenticator.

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
| A president getting into a member's account | The same: they would need the member's phone. They could sign someone out by changing the password, if they know the email. It is written in the club's history |
| Guessing a password code | Ten wrong tries end it, and it lasts a day |

## Turning it on

1. Run `0057_club_code_accounts.sql` in each project, then `ready.sql`.
2. Merge, so the new pages are live.
3. In each Supabase project: Authentication, Sign In / Providers, Email: switch **Confirm email** off. Until then, people would be asked for a code from an email that never comes.
