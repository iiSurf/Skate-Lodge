# Full sweep, 2026-12-23

Eight readers went through the app, the server and the database; the live site was timed signed out. Nothing is fixed yet: tick a box when its fix is in and tested.
How each was shown: **run** (made to happen with the real code), **read** (followed through the code only). A star means the main session checked it too, by running it or by reading the lines.
Paths are under `app/public/js/` unless they start with another folder.

## A. Fix first: wrong results, lost records, privacy

- [ ] A1* A club code that fills up refuses people who signed up with it but haven't asked to join yet. `see_club_link` never got the exception `use_club_link` has. `app/supabase/migrations/0058` line 749. Needs a database update. (run)
- [ ] A2* President of two clubs: if the second club's list is slow or fails, the first club's names stay on screen but Remove and Make president go to the second. `club.js` 208, 296, 306, 574. (run)
- [ ] A3* Tonight's plan: an old plan on one device replaces a newer one made on another, at every sync. `account/sync.js` 338. (run)
- [ ] A4* Report card's picks for next week go back to old ones, and cleared ones return: "weekpicks" is missing from the list of names. `account/stamps.js` 12. (run, by two readers)
- [ ] A5* Programs: Undo after the browser's Back puts one program over another. `programs.js` 925, 1022. (run)
- [ ] A6* On a computer, the weekly celebration is a blank coloured screen, and won't open by itself again. From the desktop layout: `.wk` is used twice. `app/public/css/desktop.css` 213, 225. (run)
- [ ] A7* On a computer, "Choose my ice" from All ice starts empty, and one tap replaces the saved rinks. From the desktop layout. `week.js` 415, 826. (run)
- [ ] A8 Signing out in another tab leaves messages on the screen. `messages.js` 347. (run)
- [ ] A9* A report about an account under 13 can go without an alert to the owner: alerts stay quiet for 6 hours, the count looks back 9, and the runs are up to 8.5 hours apart. `app/server/spikes.js` 17. (run)
- [ ] A10 Journal: Back to an older kept page, then a note, replaces newer words. `journal.js`. (run)
- [ ] A11 Edits and deletions of a session don't reach a device that already has it, and that copy can overwrite the account. `account/sync.js` 291, 391. (run)
- [ ] A12 A session can reach another device without its skills, and stay that way. `account/sync.js` 352. (run)
- [ ] A13* At an account limit (say 2,000 jumps) every later sync stops, for everything after it. `account/sync.js` 267. (run)
- [ ] A14 "Sign out and clear this device" says sessions stay in the account when some were refused by it. `account.js` 762. (run in part)

## B. Wrong or misleading, less often

- [ ] B1 Lowering the weekly goal, then raising it back, still lowers it on Monday. `app/supabase/migrations/0022` 588.* (run)
- [ ] B2 Deleting a timed session leaves Practice stuck on its date; saving brings it back. `sessions.js` 429. (run)
- [ ] B3 Practice left open past midnight logs to yesterday. `practice.js` 140. (run)
- [ ] B4 Ice left open past midnight still says yesterday is today. `week.js` 424. (run)
- [ ] B5 Practice, Sessions, My skates and Warm-up don't refresh after Back. Chrome repairs Practice by itself (tried); Safari not tried. (run in part)*
- [ ] B6 Jump Lab: "Start here" works during tracking and can shift the skeleton or measure the wrong frame. `jumplab.js`. (run in part)
- [ ] B7 A reply can be sent twice from the wide pane if it's closed and reopened mid-send. `messages/thread.js` 124.* (run)
- [ ] B8 The reply pane can miss a reply after one failed read. `messages/thread.js` 68. (run)
- [ ] B9 One stalled request stops new messages arriving until it ends. `messages.js` 1172. (run)
- [ ] B10 A dropped signal while joining a club says the invite is dead. `club.js` 703.* (run)
- [ ] B11 "Who may ask" can show a choice that wasn't saved. `friends.js` 357.* (run)
- [ ] B12 Shops never uses the rinks chosen in Ice. `shops/logic.js` 69.* (run)
- [ ] B13 Rink map: one failed refresh hides the map, with "End now" on it, and the error then stays. `map.js` 62.* (run)
- [ ] B14 Home's "Your next ice" misses picks that arrive later. `home.js` 213. (run)
- [ ] B15 One empty Kraken week wipes that week's good sessions. `app/server/kraken.js` 407. Not seen on the real page. (run)
- [ ] B16 One failed database write stops the rest of the rinks being read. `app/server/refresh.js`.* (run)
- [ ] B17 If one alert query fails, other alerts already marked sent are lost; two of the queries can also block each other. `app/api/push.js` 68, `0030` 156.* (run in part)
- [ ] B18 Coach clip: replay after the end takes three taps. `coachclip/view.js`. (run)
- [ ] B19 First-day setup: a late rinks error replaces the next step. `firstday.js` 73.* (read)
- [ ] B20 A Kraken session ending "12:00am" is dropped. `app/server/pagereader.js` 163. (run)
- [ ] B21 A sending failure at the store deletes a coach clip and blames the file; failed sends also use up the 5 a day. `app/server/clips.js`, `0049` 145. (run in part)

## C. Speed

- [ ] C1 Home jumps as it loads, every visit: the blade card draws, then the village pushes it down. Layout shift 0.80 on a phone, 0.20 on a computer (0.1 is good).* (measured live)
- [ ] C2 Ice jumps when its week arrives: 0.42 on a phone, 0.28 on a computer. Also Practice and Messages on a computer, 0.13 each.* (measured live)
- [ ] C3 Every sync is about 18 requests in a row, 1.85 s at 100 ms each; a first move-in of 30 sessions took 108. Most can go together. `account/sync.js`, `account/records.js`. (run)
- [ ] C4 Ice and Home wait for the account's answers before drawing the public schedule. `week.js` 235, `home.js` 54.* (run)
- [ ] C5 `/api/week` asks the database five things in turn; one round would do. `app/api/week.js`, `app/server/store.js` 257.* (run)
- [ ] C6 Each sync reads every point of every saved jump; 200 jumps froze a Mac for 0.2 s. `jump/history.js` 43. (run)
- [ ] C7 Message lists cost more as a chat grows: unread counts and threads can read the whole chat, and a deleted channel is reread for 14 days. Needs database indexes. `0054`, `0056`, `0058`. (read)
- [ ] C8 Long chats read up to 5 pages again on any change and drop the oldest rows on screen. `messages.js` 341. (run)
- [ ] C9 The calendar job reads seven sources in turn and can pass its 60 seconds. `app/server/refresh.js`. (read)
- [ ] C10 A long music file is decoded before its length is checked: about 1 GB for 50 MB. `music.js`, `programs.js`. (read)
- [ ] C11 The 14.7 MB tracking code is read twice each time. `jump/tracker.js`. (run)
- [ ] C12 The phone's kept copy (3 MB) starts again from nothing if a download is cut off. `app/public/sw.js`. (run)
- [ ] C13 Map, Passport, Shops and forwarding also ask one thing at a time. (read)

## D. Small

- [ ] D1 Two sessions at one rink and time with different names "clash" with each other. `week.js` 448. (run)
- [ ] D2 "Your first closed ring" is said at every restart. `game/weeksheet.js` 73.* (run)
- [ ] D3 Blocking a thread's first writer from its own page shows a false error. `messages.js` 650. (run)
- [ ] D4 Two tabs syncing at once can save jumps twice. `account/sync.js` 243. (run)
- [ ] D5 "Sign out on every device" with no signal fails without saying so. `account.js` 740.* (read)
- [ ] D6 Blocked names can appear after signing out if an answer is late. `account.js` 898. (run)
- [ ] D7 "Download everything" reads pages without an order; its schedule and shop days are UTC. `account.js` 810, `0046` 816. (read)
- [ ] D8 Quick taps on pictures or charms can save out of order. `profile.js`. (read)
- [ ] D9 No signal after opening is blamed on the account. `account/auto.js` 55. (run)
- [ ] D10 Shops fails in Hawaii on a Sunday night. `shops.js` 26. (run)
- [ ] D11 Home from narrow to wide breaks the friends row. `home/pond.js` 32. (run)
- [ ] D12 Side menu keeps the old outfit; "opens in N minutes" never counts down. `frame/side.js` 175, `home/wide.js` 119. (read)
- [ ] D13 A save refused in Jump Lab may show no message. `jump/history.js` 27. (run)
- [ ] D14 Clearing the minutes in Edit saves 0. `sessions.js` 475. (read)
- [ ] D15 If the phone's kept files error, pages fail even with signal. `app/public/sw.js`. (run)
- [ ] D16 The music room can save an old program list with two tabs open. `music.js`. (read)
- [ ] D17 Picking a new friend on a computer leaves the old chat live for a moment; a channel waiting for four members stays shut until reopened. `messages.js` 1070, `0056`. (run in part)
- [ ] D18 Database, rare races: the same shared session added twice, confirm against undo, a block and a friend request at once, daily limits passed by sending at once. (read)
- [ ] D19 Database, tidying: the day of a crowd answer is never cleared, though the privacy page says only a count is kept; scheduler history grows; six rows of `ready.sql` can say true wrongly; missing indexes. (read, checks run)
- [ ] D20 Removing a club's Checked mark leaves its locked channels working; clubs someone left still count toward their three. `0058`. (read)
- [ ] D21 `app/tools/vapid-keys.mjs` can replace the alert keys if Doppler hiccups; the owner's alerts say 6 hours but count 9. (read)
- [ ] D22 3-D card blurry after turning the phone with its tab hidden. `skill.js` 112. (read)

## Found sound

No permission hole, no way into a locked channel, no way for an adult and a minor to message, and check-in sharing ends as promised. Level maths, streaks, daylight saving and New Year agree on reading. Messages stop asking when the page is hidden. The live pages first paint in about half a second on a slowed-down phone, signed out.

## Not covered

Real accounts, a real iPhone, Safari and Firefox, two real requests at the same instant, a real clip in Jump Lab, real iPhone video that is rotated or slow motion, and speed signed in on the real database.
