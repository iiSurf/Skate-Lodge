# Starting a club

**Status: live since 2026-12-22.** The owner asked for clubs people can create and set up themselves (2026-12-22) and approved `design/start-a-club.jpg` the same day.

## How it works

1. Anyone taps Start a club. They say which age group they're in. Then a robot check runs, and they give the club's name, their email twice and a password.
2. They set up an authenticator and choose a username, as every account does. The club asks for their name when they open it (0064).
3. The club is running, with them as its president, # general made, and its link and code ready.

Someone who already has an account types the name and taps once. Someone under 18 can ask, and their club opens when the owner has checked it.

## What waits for the owner's check

| Works at once, for adults | Waits for Checked |
|---|---|
| Members, titles, open channels, the link and code, the logo | Members under 18 (and four people in the club, unless its switch is on) |
| Posting as the club | Locked channels, and photos if they are ever switched on |
| Coaches and their adult students | Changing a rink's shared schedule without a second person |
| | Making new-password codes for members (the owner makes them until then) |

A new club's channels work from the first member, because everyone in it is 18 or over. Once it's checked and has had four members, or someone under 18 has joined, today's rule applies: four people, unless the owner switched the club to work from the first.

Taking the Checked mark away from a club with anyone under 18 in it pauses it too, and it can't be opened again until it's checked. Anyone but a president with members can leave a paused club.

The owner sees new clubs on Reports, gets an alert, and can check or pause one. Pausing hides the club from everyone, and stops its link, until it's undone.

## What could a stranger do with this?

| They try | What stops it |
|---|---|
| Starting a fake club to reach teenagers | The database refuses anyone under 18 until the club is checked, whichever way they come in. Nobody in the club is told that someone is waiting |
| Pretending to be a real club | The same name as a checked club, or Skate Lodge's own, is refused, and two clubs of one name can't both be checked. Only the owner gives the Checked mark. A look-alike name can still be made: the mark, reports and Pause are the answer |
| Getting checked, then becoming something else | A club's name can't be changed. Its short name and logo can: reports and Pause |
| Making themselves a president to change every rink's schedule | Presidents and coaches count as trusted only in checked clubs |
| Making accounts with a script | Cloudflare's robot check, on our server, gives a ticket that opens one account, for an hour. At most 300 tickets a day for everyone (and 300 more, of their own kind, for accounts made without a club, since `0099`). Without a ticket, a club's code or an invite, the database refuses the account |
| Using up the day's 300 tickets | Each costs a passed robot check. New clubs would wait until tomorrow; nothing else stops. **Known gap** |
| Getting an account and never starting a club | They can. It's an ordinary account, 13 and over, with the same limits as any other |
| Making hundreds of clubs | Three tries a day, and three unchecked clubs at a time, for each account. One everybody has left still counts for 30 days after it was started (0059) |
| Sending the owner a harmful address as the club's web page | https only, shown in full as plain words, opened only on a tap in a new tab. Our server never opens it |
| Flooding the owner with alerts | One alert, with a count, at most every ten minutes |

Off switch: `club_starts` (`BAD-DAY.md`).

## The robot check: Cloudflare Turnstile

Read on Cloudflare's own pages, 2026-12-22: the free plan has unlimited checks and up to 20 widgets; no domain with them is needed. A pass is good for 5 minutes and must be checked on our server. It sees the visitor's IP address, browser and connection details, and Cloudflare says it can't tell who someone is from them. Its script runs beside the email and password boxes there, so we trust Cloudflare not to read them; our own code sends it nothing typed. It loads only on the Start a club page, for someone with no account: every other page still refuses all outside code.
