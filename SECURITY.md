# Skate Lodge security rules

**Status: these are the project's rules.** The agent proposed them on 2026-11-16, the owner shaped the first section over the same day and then left the decision to the agent, who adopted them. Sections 1, 2, 3 and 8 were checked against the code, the database and the live site on 2026-12-23: a ticked box was in place and passed that check, and "Where it stands" near the end says why each other box there is still open. The remaining sections haven't been gone through, so an empty box in them doesn't mean the rule is missing.

Revised the same day, twice. The owner set the audience to mostly adults, with some skaters of 14 to 17, asked for friends to be found by username, and added a map of who is at which rink. The first draft was written around young children and has been reworked.

These are the rules for keeping Skate Lodge and the people who use it safe from outside threats. They are written before any building so that every feature starts out safe. A box is ticked when its rule is in place and has been checked.

## Who we protect, and from what

Skate Lodge is mostly for adults, and some skaters of 13 to 17 will use it too (changed from 14 by the owner, 2026-11-30). It will show, to people a skater chooses, which rink that skater is at. So the first worry is one person using the app to find, follow, or pester another, and above all an adult using it to reach a teenager.

The threats, worst first:

1. Someone using the app to find out where another skater is, to follow them, or to keep contacting them when they do not want it. Worst of all, an adult doing this to a skater under 18.
2. Someone taking over an account, above all a coach's or a club admin's.
3. Someone reading data they should not: a skater's notes, a club's roster, where a skater has been.
4. Bad input that turns into running code or a broken page: a name, a rink's calendar, a file, an answer from the AI.
5. Someone using our server as a tool: to reach other machines, to run up the AI bill, or to fill the database with junk.
6. A leaked key, or a bad piece of someone else's code inside the app.
7. Cheating and vandalism: fake experience points, prank schedule changes, mass reports.

## 1. People first

- [ ] Accounts for skaters of 13 and over (changed from 14 by the owner, 2026-11-30). Signing up first asks "How old are you?", neutrally: Under 13, 13 to 17, or 18 or older, with none chosen to start with and nothing beforehand saying who it's for. The rest of the form opens only after an answer, and an under-13 answer is remembered on the device so it can't simply be changed. (The FTC's COPPA FAQ, read 2026-12-23, asks for those things; its own example is typing a month and year, and it doesn't mention age ranges either way. The owner said yes to asking it this way, 2026-12-23.) Under 13 is refused in the database and nothing is kept; only the band is stored, never a birth month or year, nor the month the skater turns 18 (the owner, 2026-12-23; 0063). Supabase's sign-in service copies what the sign-up page sends into its own two tables, so the database takes it out of both as they are written. With no month kept, nobody moves up to 18 and over by themselves any more. A web page cannot check an age, so any skater can report an account that seems to belong to someone under 13, and such an account is deleted at once. *(Checked 2026-12-23. Waits for the owner. Built and tested (0063, tests/ages.sql). The owner reruns ready.sql after a new person signs up and checks rows 11 and 80.)*
- [x] Sharing with everyone is for accounts of 18 and over only. A skater under 18 does not have that choice, and does not see those who use it. They can get friend requests only from clubmates and friends of friends. The one exception (the owner, 2026-11-30): showing their own QR code in person, which is their own yes, makes a friend of whoever scans it, at any age.
- [x] Sharing with chosen people works person by person and always both ways, like Find My, and is only ever about rinks: the one a skater is at, or ones nearby. Never where someone is through the rest of the day. Being friends shares nothing by itself: sharing is a second yes. The approval stays on between visits, each check-in shows who will see it with one tap for "just me this time", and either skater can end it at any moment without the other being told. Friends who are not approved show as online or away only.
- [x] Only skaters who are sharing where they are can see the others who share with everyone, and they see them at every rink. Because that reaches further than one rink, the other rules here matter more: 18 and over only, the rink and nothing finer, ending by itself, no list of past visits, and block and report on every avatar.
- [x] Collect as little as possible. No real name is required for an account; a club asks for the name it knows you by (below). No date of birth, home address, phone number, or school.
- [x] A profile shows a username, the skater's drawn character, a level, and badges. Never a photo, a real name, a name typed for a club, a home rink, or the times a person usually skates.
- [x] Names inside a club (0064, the owner, 2026-12-23): a name is kept on the membership and nowhere else, and goes with it. Only `club_names()` gives names out, to members of that club, never to either side of a block; under 18 only the first word (shown to them before they save it, since a surname typed first can't be detected), except to the president and the executive board. The page forgets them when someone else signs in. Never on a profile, a pond, the rink map, in a friend's messages (a clubmate's shows above a direct message with them, asked from `club_names()`, `0079`), in another club, in an alert or in a log. A new function that shows clubmates answers with usernames, and the page asks `club_names()`.
- [x] Skaters are found by exact username only. There is no browsing, no searching by real name or email, no "people you may know", and no way to list who uses the app.
- [x] A friend is only a friend after accepting a request. Each skater chooses who may send them one (anyone, friends of friends, nobody), and there is a daily limit on sending.
- [ ] Block and report are on every avatar, profile, and list. A blocked person cannot see you on the map, find you by username, or send a request, and is not told. Reports from several skaters get an account looked at. *(Checked 2026-12-23: partly built. Missing on "In this channel" (messages/channel.js), "Asked to join" (club.js), and who came, hours and orders (js/team/).)*
- [x] Sharing where you are is off until you turn it on. At a check-in the choices are: just me, the skaters I have approved, or (18 and over) everyone. "Everyone" never stays on by itself, and means signed-in skaters only. The map cannot be seen without an account.
- [x] The map knows the rink and nothing finer. Location is asked for only at the moment of checking in, the server answers yes or no, and no coordinates are kept.
- [ ] Being "there now" ends by itself when the session is saved or the booked time runs out. "Recently" means the last two hours and is shown only to skaters you have approved. *(Checked 2026-12-23: partly built. Ends at the booked time or 3 hours. Saving a session doesn't end it, and "Recently" isn't built.)*
- [x] Nobody's past visits are ever listed for anyone else. A routine is what a follower wants most. The passport's stamps are the skater's own to see.
- [x] Statuses are choices from a menu, never typed.
- [x] "Who is on the ice" follows the same rules: each skater turns it on for themselves. Changed by the owner, 2026-12-22: everyone sees a rough number with no names, and a skater may show friends, or friends and clubmates, that they are checked in and since when. It is off until tapped at each check-in, ends within 3 hours, leaves no list, and clubmates is only between accounts of 18 and over.
- [x] A member's link to their club's calendar (0060) needs no sign-in, because a phone's calendar can't sign in. It is 256 bits, one per member and club, gives the club's name and what, when and where, never who signed up, can be replaced or turned off, and stops when they leave, their account is paused or the club is. A link that opens nothing gives an empty calendar, so nobody learns why. Our code never logs it; Vercel's own request log can show it to the owner.
- [ ] A skater's private calendar address holds session times and rinks only, no names. It is a long random secret that the skater can throw away and replace. *(Checked 2026-12-23: not built.)*
- [x] A visitor to a pond can only leave stickers.
- [x] Messages (the owner, 2026-12-22) are only between accepted friends, between two adults in the same club (the owner, 2026-12-24, `0079`; each can switch it off for clubmates who aren't friends; nothing in the list marks who can't be written to, and tries are counted), or in a club's channels between its members. An adult and someone under 18 can't direct message each other, and the server decides that, not the page. Every message has block and report, and there is a limit a day. A block ends the chat both ways at once.
- [x] A locked channel is unknown to everyone outside it, the club's president included: not its name, people, counts or alerts, and no refusal hints at it. Nothing in it can be forwarded. Two people are enough only where the owner has opened that club's channels; everywhere else it takes four.
- [x] Only a club's president posts as the club, and the database checks it each time. Members are never told who wrote it; the club's history is.
- [x] A club nobody has checked is for accounts of 18 and over only. The database refuses anyone younger, however they come in. Nobody in the club learns that someone younger is waiting. Its president and coaches get no say over rink schedules, no locked channels, no photos and no password codes (`CLUBS.md`). Taking the Checked mark away also stops writing in the locked channels it already has (0059).
- [x] Club life (0060): every part asks the database for the caller's membership and job each time, and a title gives no job. Nobody approves their own hours, the president included. A skater under 18 shows only the first word of their name, and their username, on a fundraiser (0064; before, only a username), and members can't see who was at one that's over. Who ordered what, and in which size, goes only to the purchaser and the president, and is deleted 90 days after the order closes. Order pictures are redrawn on the way in, are only for a club the owner has checked, and can be reported. Skate Lodge takes no money and says so beside the club's own words about paying. A reminder's alert never says which date.
- [x] The database's timer (0062) proves itself to the site with a random ticket that works once, for 2 minutes. Our tables keep only its hash (the ticket itself waits in the sending queue until it goes), there is no lasting password in the database, and the address it calls is fixed. All a ticket can do is send alerts already owed.
- [x] The ice times' timer (0082) works the same way, with tickets of its own. One works only for its own job, and can only have our server read the rinks' calendars: it can't hand in sessions, and nothing it sends is looked at. Checked on a local copy and reviewed separately; in the real project since 2026-12-25, where it has run.
- [x] A link in a message is https only, shows where it really goes, asks before it opens, and nothing is ever fetched from it.
- [x] The app shows a chat only to the people in it, checked by the database on every request (changed by the owner, 2026-12-22: "Just sign in, like Slack"). Words are locked before they are stored, with a key that is never in the database. Skate Lodge opens a message only when someone in the chat reports it, and each opening is written down. The app says plainly that Skate Lodge could read messages. Alerts never show the words. A direct message can't be forwarded. The list's newest lines (0069) go through the same check as opening the chat, are cut to 90 characters by the server, mark nothing as read, and are never kept in the browser.
- [ ] The hours a quarter needs, and the finish line (0068): only the president or someone with a board job sets the hours and dates, asked of the database each time; a title gives no such job. XP and the trophy come once each quarter, only for 2 hours or more in a club that counts for XP. The same hours never pay twice, moving a quarter's dates included, and whoever sets the hours doesn't cross by setting them. Reviewed separately 2026-12-23: no way in found, seven smaller things, all fixed and tested. In the real project since 2026-12-23; tick once a real quarter has been set and approved there.
- [x] The level road, buddies and time trophies (0080): the page never says a level, a trophy, a Double XP or a buddy is earned; the server works it out and is asked. Friends see only each other's level and buddy, clubmates only the level, and both only as kept when that skater last opened the app, so nothing tells who has been back. Time in the app is for the skater alone: today's minutes and a count, never which page and never a list of days, and its trophies are in nobody else's view or count. Reviewed separately 2026-12-25: no way in for a stranger; five smaller things, all fixed and tested. In the real project since 2026-12-25: the owner ran `0080` and `ready.sql`, and a visitor who asks for the new functions is refused.
- [x] The fourth sweep (0081): a report never loses what the same person said before, or "Seems under 13"; taking a message back can't ring a phone over and over; a president hands the club over before deleting their account, but a paused one is never kept from deleting; an old club link tells only its own members anything. Checked on a local copy and reviewed separately; in both projects since 2026-12-25, run by the owner.
- [x] Being online, and last on, is shown to friends only, in rough steps ("2 hours ago", "over a week ago"), with a switch that hides it, off to start for under 18. It never says where, and is never kept as a history.

## 2. Accounts and signing in

- [ ] Passwords are handled by Supabase's sign-in service. Our code never sees, stores, or logs one. *(Checked 2026-12-23: partly built. Supabase keeps passwords, but a new password set with a code passes through our database function (0057), kept only scrambled.)*
- [x] ~~An email address must be confirmed before the account works.~~ Changed by the owner, 2026-12-22, because there is no free way to send the emails: an account opens with a club's code or a personal invite, the email is typed twice and not checked, and a club's president decides who is let in. The plan is in `ACCOUNTS.md`.
- [ ] Long beats clever: at least 10 characters, no forced symbols, and passwords known from past breaches are refused. The 10 characters are enforced by Supabase too (set by the owner in the testing project, 2026-11-29). Supabase's own breach check is on the paid plan only, so ours runs on the page (`/api/pwned`, the range method): someone who goes around the page with the public key can give their own account a breached password. Two-step sign-in limits what that password alone can do (the review of 2026-11-29). *(Checked 2026-12-23. Waits for the owner. The page checks 10 characters and breaches (account/breach.js, api/pwned.js). The owner checks Supabase's own minimum is 10 in the real project.)*
- [ ] Signing in with Google is offered, so fewer people need a password at all. *(Checked 2026-12-23: not built.)*
- [x] Two-step sign-in (an authenticator app's 6-digit code) is required for every account (the owner, 2026-11-29; it was required for coaches and club admins and offered to everyone else). Nothing in an account can be read or changed without it (and without the username and age answer, chosen after it). Supabase itself refuses a new password or a new authenticator from a sign-in without the code once one is set up (its source, read by the review of 2026-11-29). Deleting the account needs the code given in the last 5 minutes, checked in the database.
- [ ] Limits on tries for signing in, signing up, and resetting a password. The message is the same whether or not an email has an account, so nobody can test which emails are members. Known gap (the review of 2026-11-29): while sign-ups are switched off, someone calling Supabase directly can tell an existing email (a quiet "yes") from a new one (refused for having no invite). A robot check (Suggested) or a different way of refusing closes it before the live site opens. With no email check (2026-12-22) this is plainer: Supabase itself answers "already registered". The page says the same words for every refusal, but someone calling Supabase directly can tell. *(Checked 2026-12-23: partly built. Limits exist, but someone asking Supabase directly can still tell whether an email has an account.)*
- [x] Sign-in links (confirming an email, a new password) use PKCE: a link's one-time code works only in the browser that asked for it, so nobody can sign a skater's phone into another account by sending a link. A phone sends its own log into an account only after the skater says yes, the first time on that phone or after another account used it.
- [x] A forgotten password takes a one-time code made by the club's president or the owner, the account's own email, and then its authenticator. The code is kept scrambled, for a day, and stops working if whoever made it stops being that person's president. The person is told in their inbox when one is made and used. It is never made for the owner's account, or for one with no authenticator. Making one is written down.
- [x] If Skate Lodge ever has an email sender, our emails hold a 6-digit code, never a link (2026-12-22): it runs out in an hour, works from any browser, and is typed by the person who asked. A new password needs the authenticator's code as well. The email service's key can only send, only from our domain, and lives only in Supabase's settings. The rest is in `EMAIL.md`.
- [ ] Someone who signs up first with another person's email can't choose that account's username or age answer (both come after two-step sign-in). Known gap: they could know its first password until the real owner sets a new one. Unconfirmed sign-ups should be removed after a day (not built yet). *(Checked 2026-12-23: partly built. Username and age come after two-step sign-in. Removing unconfirmed sign-ups after a day isn't built (server/housekeeping.js).)*
- [ ] A way to sign out everywhere. Coach and admin sessions run out sooner than skaters'. *(Checked 2026-12-23: partly built. Sign out everywhere works (account.js). Coach and president sessions don't end sooner.)*
- [x] Usernames cannot pretend: no "admin", "coach", "staff", or "skatelodge", no look-alikes of an existing name, and a word filter.

## 3. Who can see and change what

- [x] Every database table has its access rules switched on, starting from "nobody can read or write this" and adding only what a feature needs. A table without rules does not ship.
- [ ] Supabase's publishable key (`sb_publishable_`) is meant to be seen. Its secret key (`sb_secret_`), which skips all the rules, lives only on the server and is never in the page, the repository, or a chat. Only the new kind of key is used (the older anon and service_role keys are being retired by the end of 2026), always in the `apikey` header, and the server refuses a key of the wrong kind in either place. *(Checked 2026-12-23: partly built. No secret in the page or repo. api/push.js, api/club-dates.js, server/start.js also send it in Authorization. The owner turned the old keys off in both projects, 2026-12-26, and the live site still worked signed in.)*
- [x] The page asks; the server decides. Experience points, tokens, stamps, approvals, and roles are worked out by the server and the database. A number sent by the page is never taken as true.
- [x] A coach sees only their own skaters, a club admin only their own club. A skater's private things (notes, costs, settings) are kept apart from anything shared.
- [ ] Tests for the rules, run on every change: a stranger, another skater, a clubmate, and a coach from another club each try to read and change each table, and each must be refused. *(Checked 2026-12-23: partly built. Checks on GitHub try a stranger and another skater, not a clubmate or another club's coach on every table.)*
- [ ] Any database function that runs with extra powers is short, is listed in one place, and is reviewed. *(Checked 2026-12-23: partly built. A test keeps the list (sweep_17_catalog.sql). Not every function has been reviewed again.)*

## 4. Nothing that arrives is trusted

Usernames, rink names, calendar titles, coach's cues, anything in a backup file, and every answer from the AI are all "text from outside".

- [x] Text from outside is only ever put on the page through the `html` tag from MySkate, which makes it harmless. Never by building markup from a raw string.
- [x] A link from outside must start with `https://`. The page shows where it goes, and it opens without handing our page to the other site.
- [x] Every field has a length limit and a shape it must fit, checked on the server as well as in the page.
- [x] Restoring a backup goes through the same cleaning as MySkate's (`sanitizeState`), and a backup never brings in anything that runs.

## 5. When our server fetches something from the internet

Reading a rink's calendar address, and the page reader, both mean our server visits an address someone gave it. That can be turned against us.

- [x] Only `https://` addresses. Before fetching, the server works out where the address really leads and refuses anything inside a private network, so nobody can use our server to poke at machines it should not reach. Redirects are followed at most three times, and each one is checked the same way.
- [x] A time limit and a size limit on every fetch (Bremerton's real calendar is 5.6 MB, so the limit must allow for that), and only calendar or text content is accepted.
- [x] The calendar reader has limits on how many events it reads and how long it may run, and is tested with a huge file and a deliberately nasty one.
- [x] A calendar address offered by a skater is a proposal, approved before the server starts reading it on a schedule.
- [x] A rink's calendar address that a page uses, not a page itself, is read only with that rink's written yes, and only on the rink's own site (one so far: the Kraken rink, 2026-12-23). The address is written in the code, never taken from the database or a page. No key and no redirects, a size and a time limit, and the `page_reader` switch turns it off. The answer is treated as untrusted: only names from our own list are shown, and an answer in another shape keeps the last good sessions.
- [ ] The page reader runs on its own, holding one key that can do one thing: add a proposal. It may only open the pages listed for each rink, cannot download files, and carries no sign-in to anything. *(Checked 2026-12-23: partly built. Opens only listed pages, no files, no sign-in. But it runs inside the calendar job with the full key and saves sessions, not proposals.)*

## 6. The AI

- [x] The AI's key lives on the server only, with a daily limit for each skater and for the whole app, and a spending cap set at the provider.
- [x] The AI has no tools. It answers in a fixed shape, and plain code checks the answer before anything is done with it (the pattern from MySkate Coach).
- [x] Words read from a rink's page, a photo, or a person are data, not instructions. A page could say "ignore your rules and cancel every session". So whatever the AI produces can only become a proposal made of choices. It can never delete, award, approve, or send anything by itself.
- [x] Send the AI only what the job needs. Never a name, an email, a location, or a video. For Jump Lab it gets the measurements, not the pictures.
- [x] A skill card says plainly when no coach has checked it. (Until 2026-12-23 it was hidden from skaters instead; the owner opened the cards to everyone.) Words the AI drafts for a card still wait for a coach.
- [x] YouTube's player is allowed on the skill page only, from its privacy-enhanced address only, in a sandboxed frame that can't move the page and gets no camera, microphone or place. Nothing from YouTube loads before the skater taps a video, and only videos in our own checked list are offered. (Checked on the live site, 2026-12-23.)

## 7. Video and pictures

- [x] A skater's music file never leaves the phone either: no code uploads it, and it is never shared between skaters (decided 2026-11-20).
- [x] Jump Lab video stays on the phone unless the skater sends a clip to their own coach (the owner decided coaches can get video, 2026-11-20). Then:
  - It goes only to a coach linked to that skater through a club invite, who has two-step sign-in. Never to friends, clubmates, the club, or anyone else, and never shown on any public page.
  - The skater chooses each clip and sends it with a tap. Nothing is sent by itself.
  - Clips are kept in private storage that only that skater and that coach can read, checked by the database rules, and shown through links that expire within minutes.
  - Clips are deleted after 30 days, or at once when the skater deletes them or unlinks the coach. The coach cannot download a copy through our app. (Built 2026-12-13: no download button and no picture-in-picture, the video drawn only into a canvas. This is a hurdle, not a lock: a watch link works for anyone holding it for 120 seconds, and a screen can always be filmed. The sheet says so.)
  - A clip is uploaded only from Jump Lab's send button, with a size and length limit, as video only; the server checks the type. The browser may send video only to our own storage address.
  - Clips are never used to train or test anything and never sent to the AI, unless the skater separately gives that clip.
  - Before sending, the skater is reminded that other skaters may be in the background.
  - The access tests in section 3 include clips: a stranger, a clubmate, a friend, and a coach from another club must each be refused.
- [x] The body-tracking files are served from our own site, with a check that they have not been changed.
- [x] The camera and location are asked for only at the moment they are used, never when the app opens.
- [x] Photos in club channels (the owner, 2026-12-22): never in direct messages, never forwarded out of the club, behind their own switch. The page sends a small redrawn copy. The server refuses anything that isn't a plain JPEG and rebuilds it from only the parts a picture needs, so its place, time, phone, thumbnail and anything stuck on the end are gone. It is locked with our key like words and given only to someone who can read that channel. A daily limit, a size limit, and a limit on the space one person, one club and the whole site can use. Every photo can be reported, and the owner's opening of one is written down.
- [ ] A member's own photo (the owner, 2026-12-26; planned, not built): shown only to people in the same club, now, and gone from them the moment either leaves or blocks the other. Cleaned, locked and kept like a channel photo, one small picture each. Never in an alert, a link, a friend's page outside the club, or a saved picture. Its own report button; a reported photo is hidden until the owner has looked. The president can take one down. Deleting it, or the account, deletes it for good, unless the law says to keep it. Behind the photos switch. A separate review before it goes on.
- [ ] If a reported photo appears to show a child being sexually abused or exploited: report it at report.cybertip.org as soon as possible, and keep a locked copy for a year (the button on Reports does that part). Never save, send or show it anywhere else. **Before photos are switched on:** the owner reads the steps in `MESSAGES.md`, and it is found out how a small site registers with NCMEC. *(Checked 2026-12-23. Waits for the owner. Read the steps in MESSAGES.md and find out how a small site registers with NCMEC, before photos go on.)*
- [ ] Swap shelf pictures: images only, with a size limit. The server saves its own fresh copy of each picture, which drops hidden details such as where it was taken and stops a disguised file. Pictures are kept privately and shown through links that expire. A club admin approves each one, and no picture may show a person. *(Checked 2026-12-23: not built.)*

- [ ] A coach's own demonstration video (the owner, 2026-12-01), filmed in Jump Lab to make a skill's animation, follows the same rules as a skater's clip to a coach, the other way round: only the coach's own linked students see it, never clubmates, friends, the club or anyone else; it is kept in private storage the database rules guard, shown through links that expire within minutes, never downloadable through our app, and deleted when the coach deletes it or a student is unlinked from that coach (for that student). It is behind its own switch and gets a separate review before it is turned on. The 3-D character made from it carries only skeleton points, never the video. Only the chosen seconds leave the coach's phone, and one small still picture of them is kept beside the video for the lists. A student can report a video even after hiding it, unlinking or blocking, and a reported one can't be deleted out of the owner's sight. (Built and reviewed separately on 2026-12-23, `0066`; tick it once it's live and tried there.)
- [x] Anything a page may save as a record has its numbers looked at before it's measured (`0067`, 2026-12-23): a number can be short to send and very long to write out, and one small request could fill the database's memory. A database test checks that every table a signed-in person may write such a record into has the guard, new ones too. (Tick it once `0067` is in the real project.) *(Checked 2026-12-23. In both projects since 2026-12-23; not tried there yet.)*

## 8. Keys and secrets

- [ ] Every secret lives in Doppler (the owner's choice, 2026-11-22), and nowhere else by hand. Never in the repository, the page, a screenshot, or a chat, and never in a settings file: there are no `.env` files, not even ignored ones. On this computer the app gets its settings with `doppler run --config dev`, and the local server refuses to start beside a stray `.env` file or with the production config. *(Checked 2026-12-23. Waits for the owner. The repo side is clean (no .env, tests/dev.test.js). Only the owner can see that secrets are in Doppler and nowhere else.)*
- [ ] Doppler copies secrets to the services by its own sync: its staging config to Vercel's Preview settings, its production config to Vercel's Production settings, and a small config of its own to GitHub. A synced config goes over whole, so each service gets a config holding only what it needs. GitHub never gets the production config: only the testing project's keys (for the access tests) and the scheduled job's secret and address. *(Checked 2026-12-23. Waits for the owner. Look in Doppler: each sync carries only what its service needs.)*
- [ ] Doppler has four environments, the free plan's limit: dev (this computer, the testing project), stg (Vercel's previews, the testing project), prd (the live address, the real project) and ci (GitHub's `testing` environment: only the testing project's keys, named `TEST_...` so the access tests can never be pointed at the real project by a name mix-up). The real project's secret key exists only in prd. *(Checked 2026-12-23. Waits for the owner. Look in Doppler: dev, stg, prd and ci, with the real secret key only in prd.)*
- [ ] Only features of Doppler's free Developer plan are used, though the owner has the student Team plan: at most 5 syncs, and no config inheritance, automatic rotation or trusted IPs. Then nothing breaks or needs moving when the student plan ends. *(Checked 2026-12-23. Waits for the owner. Look in Doppler: at most 5 syncs, and no paid features used.)*
- [ ] GitHub's secret scanning and push protection are turned on for this repository. *(Checked 2026-12-23. Waits for the owner. Turn on secret scanning and push protection in GitHub's settings.)*
- [x] Any key that ever shows up in a commit, a log, or a picture is replaced that day.
- [ ] Separate projects and keys for testing and for the real thing. Each key can do only its own job. *(Checked 2026-12-23. Waits for the owner. Two projects are used (vercel.json, ci.yml TEST_ names). The owner confirms each key is its own.)*
- [ ] Two-step sign-in is on for the owner's Doppler, GitHub, Supabase, Vercel, Google Cloud, AI provider, and email accounts. Whoever holds those holds everything, Doppler most of all. *(Checked 2026-12-23. Waits for the owner. Turn on two-step sign-in on Doppler, GitHub, Supabase, Vercel, Google Cloud and email.)*
- [ ] The Google API key (for reading public Google Calendars, decided 2026-11-22) is restricted in Google Cloud to the Calendar API only, lives only in Doppler's stg and prd configs as GOOGLE_API_KEY (and from there in Vercel's settings), is sent in a header (never in an address), and is never logged. Its project has a quota low enough that a stolen key could not run up anything. A separate key for testing. *(Checked 2026-12-23. Waits for the owner. In Google Cloud: Calendar API only, a low quota, and a separate testing key. The code sends it in a header (server/google.js).)*

## 9. The browser's own protections

Set once, as headers on every page:

- [x] A content security policy: scripts run only from our own site, with nothing written inline and nothing built from text. The app may send data only to our own server and Supabase. No other site may show ours inside a frame. (In place since 2026-11-22; from 2026-11-29 it also allows WebAssembly, `'wasm-unsafe-eval'`, for Jump Lab's body tracking, which compiles code but never builds script from text. Checked by `tests/vendor.test.js`, on the live site, and in a separate review.)
- [x] HTTPS only, and the browser is told to insist on it. (Checked on the live site: `http` redirects, and HSTS is sent.)
- [x] Camera and location can be asked for by our site only. (Checked on the live site: `Permissions-Policy` allows them for our site only, and no microphone.)
- [x] No outside scripts, trackers, analytics, or fonts (a MySkate rule that carries over).

## 10. Other people's code

- [x] As few outside packages as possible. Adding one is a decision, written in `LOG.md` with the reason.
- [ ] Exact versions are pinned and locked, and GitHub's alerts for known problems in packages are on. *(Checked 2026-12-23. Waits for the owner. Versions are pinned (public/vendor, ci.yml). The owner turns on GitHub's alerts.)*
- [ ] Nothing is loaded from another site while the app runs. We serve our own copy of every file, with a check that it is the file we expect. *(Checked 2026-12-23: partly built. MediaPipe, Supabase and QR files are checked by hash (tests/vendor.test.js). three.js only by its version number.)*
  - Found 2026-12-13 (sweep): the vendored MediaPipe (`vendor/mediapipe-1.2.3/vision_bundle.mjs`) has usage logging built in that tries to send to Google (`https://odml.pa.googleapis.com/v1/log`). Nothing in our code turns it off; only the content security policy's `connect-src` (section 9), which allows our own site and Supabase only, stops it. That policy must never allow `googleapis.com`. The dev server (`tools/dev.mjs`) sends the same headers from `vercel.json`, so it is stopped there too.

## 11. Stopping abuse and cheating

- [ ] A limit on everything that can be repeated: sign-ups, proposals, reports, check-ins, and questions to the AI. *(Checked 2026-12-23: partly built. Limits throughout, but none on guessing invite codes without an account (sweep_18_anon_invite.sql, known gap).)*
- [x] Check-ins must make sense: no visits counted twice for one session, and no two rinks far apart within minutes. (Changed 2026-11-29 by the owner from "one stamp for each rink each day": back-to-back sessions each count.) Built: one stamp per rink; a visit at the same rink counts again only after 45 minutes; at most 3 different rinks in 4 hours; no check-in that would mean travelling faster than 100 km/h from another rink checked in at in the last 4 hours; one check-in at a time per skater; all in the database.
- [x] Session reports carry no skater. Known and accepted by the owner (2026-11-30, "Keep it daily"): the public counts update daily, so someone saving them every day can work out the day of each new report, and with few skaters, narrow down who was likely there. The privacy page says so.
- [ ] A daily ceiling on experience points, and a coach's confirmation is worth more than a skater's own word (already decided). *(Checked 2026-12-23: partly built. 300 XP a day (0010, tests/xp.sql). No coach's confirmation exists to be worth more.)*
- [ ] Reports cannot be used as a weapon. A change is only hidden when several separate, trusted skaters report it, and reports that turn out false cost the right to report. *(Checked 2026-12-23: partly built. Three skaters, or one coach, undo a change (0017). False reports don't cost the right to report.)*
- [x] A club invite is used once and runs out. The one link for a whole club runs out by date and by number of people, can be turned off, only ever lets someone join as a skater, and by default the president says yes to each person. Someone removed can't come back through it; someone told no can ask again after 30 days. A new club, and its first president, are approved by the owner. A club has one president, who never gets the owner's tools (like coaches, presidents are trusted with rink times and shops). Everything a president or coach does is written to a history.
- [x] An account made without a code or invite takes a passed robot check, checked on our server: one pass, one account, within the hour, and at most 300 a day for everyone. Only the Start a club page may load the check; every other page refuses outside code.
- [x] A switch for each risky part (shared updates, the page reader, the AI, the swap shelf, club channels) that turns it off at once without taking the whole app down.

## 12. Keeping data safe, and letting people leave

- [ ] The database is backed up, and a restore is tried once for real before real clubs join (check what our Supabase plan includes). *(Checked 2026-12-23. Waits for the owner. Check whether the Supabase plan makes backups, and try one restore.)*
- [x] A skater can download everything held about them.
- [ ] Deleting an account really deletes it, and it is gone from the backups after a stated number of days. *(Checked 2026-12-23: partly built. Deleting works (delete_my_account). No number of days for backups is stated in privacy.html.)*
- [ ] Logs hold no names, emails, or message contents, and are cleared after 30 days. *(Checked 2026-12-23: partly built. 0043 tidies ours and is live. Supabase's and Vercel's own logs were never checked (owner).)*
  - Built 2026-12-13 (branch `gate`, migration 0043, not yet applied): `tidy_logs()`, run by the calendar job four times a day, clears the daily-limit counts, the map's counts, friend codes, old check-ins and "I am here", invites used or run out over 30 days ago, and the spike alerts' claims. Not ticked: it hasn't run on a real project, the owner's record (`owner_actions`) keeps usernames for its stated 2 years, and Supabase's and Vercel's own request logs keep to their own periods (not checked).

## 13. Watching for trouble, and what to do when it comes

- [ ] Alerts for sudden jumps in sign-ups, failed sign-ins, proposals, and AI spending. *(Checked 2026-12-23: partly built. Spike alerts built (0043, server/spikes.js). Failed sign-ins aren't covered, and no alert has reached a real phone.)*
  - Built 2026-12-13 (branch `gate`, 0043, `server/spikes.js`): the owner's phones get the kind and a number when new accounts, reports, under-13 reports, blocks, proposals, failed calendar reads, "I am here" starts or friend/code/share asks pass a threshold, at most once per kind per 6 hours, behind the `spike_alerts` switch. Since the sweep of 2026-12-23 each kind is counted from its last alert or the last look, so a report just after an alert is in the next one, and an alert no phone received is tried again. Not ticked: failed sign-ins are in Supabase's sign-in service, which our database can't count (not covered), there is no AI to spend on yet, and no alert has reached a real phone.
- [ ] A way to report a security problem in private: GitHub's private reporting, turned on for this repository. *(Checked 2026-12-23. Waits for the owner. Turn on private vulnerability reporting in GitHub's settings.)*
- [ ] A one-page plan for a bad day, written before launch: switch the part off, replace the keys, restore if needed, find out what was reached, and tell the people affected plainly and soon. The owner decides. *(Checked 2026-12-23. Waits for the owner. Read and approve BAD-DAY.md. It leaves out several switches and the messages key.)*
  - It must include the files kept on phones (2026-12-03). To switch them off, set `KEEP_FILES` to false in `app/public/sw.js`, run `npm run sw`, and deploy. Each phone then deletes its kept files on its next page, and lock-screen alerts keep working. Deleting `sw.js` or no longer registering it does not work: phones keep the worker they have.

## 14. How we build, so the rules hold

- [x] Every plan for a feature answers one question before any code: "What could a stranger do with this?" The answer goes in `LOG.md`.
- [ ] Tests that attack: the access tests from section 3, a hostile calendar file, a hostile answer from the AI, and outside text that tries to become markup. They run on every change. *(Checked 2026-12-23: partly built. Hostile calendar, page and markup tests run on every push. Access tests miss the roles in line 75.)*
- [x] Anything that touches signing in, permissions, uploads, or fetching gets a second look from a separate review before it is called done.
- [x] Test data is made up. No real person's details are ever used for testing or kept on a laptop. One exception, the owner's decision (2026-11-28): the clips of real skaters used to test Jump Lab stay in `clips/` on the owner's Mac and never go into the repository.

## Before real people use it

The short list that must all be true first: sections 1, 2, 3, and 8 complete; block and report working everywhere a skater can see another; the content security policy on; the access tests passing; a restore tried; the privacy page written and checked; and the bad-day plan written.

### Where it stands (checked 2026-12-23)

**Not all true yet.** 31 of the 55 boxes in sections 1, 2, 3 and 8 are ticked. The rest:

| Rule | Why it's still open |
|---|---|
| 1. Accounts for 13 and over; collect as little as possible | **Fixed: `0063` is in both projects (2026-12-23), and every row of `ready.sql` was true in each.** No month or year of birth is kept in Supabase's sign-in tables or ours. Tick the first box when rows 11 and 80 are still true in the real project after a new person has signed up. |
| 1. Block and report on every list | On profiles, friends, the club roster, coaches, the map, fundraisers and every message. Missing from "In this channel" (`js/messages/channel.js`), "Asked to join" (`js/club.js`), and the lists of who came, hours and orders (`js/team/`). |
| 1. "There now" ends by itself | It ends when the booked time runs out, after 3 hours at most. Saving a session doesn't end it, and "Recently" isn't built. |
| 1. A skater's private calendar address | Not built. |
| 2. Our code never sees a password | Out of date since 0057: a new password set with a club's code passes through our database function, which keeps only the scrambled form. |
| 2. At least 10 characters | The page checks it, and the breach list. Whether Supabase's own minimum is 10 in the real project is the owner's to check. |
| 2. Google sign-in; removing unfinished sign-ups after a day; coach and admin sessions ending sooner | Not built. "Sign out everywhere" is. |
| 2. The same answer whether or not an email has an account | The known gap in the rule: true of our page, not of Supabase asked directly. |
| 2. Emails with a code | No email sender, so nothing to check. |
| 3. Keys | No secret key is in the page or the Git history. Three server files also send it in the `Authorization` header (`api/push.js`, `api/club-dates.js`, `server/start.js`), only ever to Supabase. Whether the older keys are off is the owner's to check. |
| 3. Tests of every table on every change | The checks on GitHub try a stranger and another skater, not a clubmate or a coach from another club on every table. All four were tried by hand on all 121 tables on 2026-12-23, and each was refused. |
| 3. Functions with extra powers | A test keeps the list. Not every one was read again, so "reviewed" isn't confirmed. |
| 8. All nine | Settings in Doppler, GitHub, Supabase, Vercel and Google Cloud: only the owner can check them. The repository's side is clean. |

The other items on the list:

- **Block and report everywhere:** not yet, as above.
- **The content security policy:** on, checked on the live site.
- **The access tests:** passing on GitHub (`9f38f18`, 2026-12-23).
- **A restore:** not tried, and there may be nothing to restore from: Supabase makes automatic backups only on its paid plans.
- **The privacy page:** written, not checked by anyone qualified. What it says about ages is true since `0063` went in (2026-12-23). It gives no way to write to Skate Lodge, and there are no terms.
- **The bad-day plan:** a draft the owner hasn't approved. It leaves out some off switches (messages, photos, being online, showing a check-in) and the messages key.

## Not verified

These came from the agent's memory and must be checked against each service's own documentation when building:

- That Supabase offers two-step sign-in and backs up on the plan we use. (Breached passwords are no longer on this list: Supabase's own check is paid only, so ours, `/api/pwned`, refuses them on the page; see section 2. Second look, 2026-12-05.)
- That GitHub's secret scanning, push protection, and private reporting are free for a public repository.
- ~~The exact header settings Vercel needs, and what the content security policy must allow for the body-tracking files to run.~~ Answered 2026-11-29: `vercel.json` headers work on Vercel, and the body-tracking files need `'wasm-unsafe-eval'` and nothing more (checked in Chrome, in Safari on a simulated iPhone, on the owner's iPhone, and on the live site).
- What a privacy policy and terms must say for an app that shows where people are and that some skaters of 13 to 17 will use. This needs someone qualified, not the agent.
