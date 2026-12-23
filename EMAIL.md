# Emails from Skate Lodge

**Status: set aside by the owner, 2026-12-22. There is no email sender, because a domain costs money: accounts open with a club's code, and a forgotten password takes a code from the president (`ACCOUNTS.md`). If a sender is ever wanted, set `EMAILS` to true in `app/public/js/account.js`, put Resend back in `privacy.html`, and follow this.** The services' rules below were read on their own pages on 2026-12-22.

Skate Lodge sends two emails: a 6-digit code to prove an email is yours when you make an account, and one to set a new password. Supabase writes them. Until it has a sender of ours, they reach only the owner, 2 an hour.

**How it works:** Supabase hands each email to Resend, which sends it from a domain we own. Resend's free plan is 3,000 emails a month and 100 a day. It won't send to other people without a domain of ours.

**Why a code and not a link:** some mail services open every link to check it, which uses a one-time link up. And a link tapped in Mail opens in Safari, not in the app on the Home Screen that asked for it. Supabase only lets us change its emails once we have our own sender.

## Setting it up

The page that takes the code must be live **before** the emails change (step 5), or people get a code with nowhere to type it. Try one real code in the testing project first.

1. **Buy the domain** in Vercel (Domains). Turn on renewing by itself, or emails stop when it lapses.
2. **Resend:** make a free account with two-step sign-in. Add the domain as `mail.` and then the domain, so its reputation is its own. "Auto Configure" adds the records in Vercel. Wait for "Verified". Leave open and click tracking **off**: tracking rewrites links and records who opened what.
3. **An API key** in Resend, for each Supabase project: "Sending access", only that domain. It is shown once.
4. **Supabase, Authentication, Emails, SMTP Settings,** in each project:
   - Sender email `hello@mail.` and the domain. Sender name `Skate Lodge`.
   - Host `smtp.resend.com`, port `465`, username `resend`, password: the API key.
5. **The emails** (Authentication, Emails, Templates), in each project:
   - Confirm sign up: subject `Your code to join Skate Lodge`, body from `app/supabase/emails/confirm-sign-up.html`.
   - Reset password: subject `Your code for a new Skate Lodge password`, body from `app/supabase/emails/reset-password.html`.
   - The code: 6 digits, running out after 3600 seconds (Authentication, Sign In / Providers, Email).
6. **The limit** (Authentication, Rate Limits): 100 emails an hour. It starts at 30, too few for a whole club joining on one evening.

The key lives only in Supabase's own settings, not in Doppler: nothing else uses it, and Doppler would copy it to places that don't need it. If it is lost or leaks, delete it in Resend and make another.

## What could a stranger do with this?

| They try | What stops it |
|---|---|
| Guessing a code | It runs out in an hour, and Supabase allows 30 tries in 5 minutes from one address. A new password also needs the authenticator's code |
| Finding out who has an account | The page says the same words either way, also when the sender is broken. **Known gap:** someone calling Supabase directly could tell while the sender is failing |
| Signing up with someone else's email | Nothing works without the code sent to it. The email says to ignore it |
| Tricking someone into reading out a code | Both emails and the card say never to tell anyone. A new password still needs the authenticator, except on an account that never finished setting one up |
| Using up the day's 100 emails, so nobody can join | Supabase allows 30 requests in 5 minutes from one address and one email a minute to one person. **Not enough against someone determined:** a robot check would be the next step |
| Sending as us from elsewhere | The domain's records let receivers check. The key can only send, and only from our domain |
