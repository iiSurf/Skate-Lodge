# Skate Lodge roadmap

The record of what we have decided to build, so that neither the owner nor the agent forgets it. Most of it is built and live: a ticked box is built. Update this file when a decision changes, and note the change in `LOG.md`.

The platform is called **Skate Lodge** (chosen 2026-11-14). The repository is github.com/iiSurf/Skate-Lodge, and the folder on the owner's computer is `Skate-Lodge`.

How to read it:

- **Decided** means the owner said yes or asked for it.
- **Suggested** means the agent proposed it and the owner has not said yes or no yet. Do not build a suggested item as if it were decided.
- **Open questions** need an answer before the part they touch is built.
- **Set aside** means we chose not to do it, with the reason.

## The assignment (TCSS 490, Artifact 5: The Moonshot)

- Build something much larger than anything built before. Grading rewards a genuine attempt, not a finished product.
- 40 to 60 hours, solo. The owner looked for a team and did not find one, so the result has to impress.
- Final show and tell: Monday 2026-12-07, in class. Due: Sunday 2026-12-13, 11:59pm, on Canvas (the Portfolio link).
- Checkpoints at the end of Weeks 6 to 9: the Portfolio link with the Artifact 5 card showing progress.
- Required: its own repository, a plan broken into pieces, a `CLAUDE.md`, a log of plans and changes in the repository, a deployment real people can reach, and the Artifact 5 card in the Portfolio (title, link, short reflection).
- Source: https://cfb3.github.io/TCSS490-26-AUTUMN/assignments/artifact-5/

## What it is

MySkate grown into a platform for figure skaters, their coaches, and their clubs. One product with these parts:

1. **The platform:** accounts, sync across devices, and clubs with a coach view.
2. **Jump Lab:** film a jump and get measurements from the video. This is the headline.
3. **The game:** rink time turned into a game, played off the ice.
4. **The AI coach:** carried over from Artifact 3 if we go that way.
5. **Rink schedules:** several rinks' schedules on one page, kept up to date by the rinks' own calendars and by skaters, with an alert when your ice time moves.
6. **Friends and the rink map:** find friends by username, and see on a map drawn from above who is skating where right now.

Around these sit the things that make it fun to come back to: a scoreboard when you save a session, jump cards that show how each jump is done, a dress studio, friends on the same ice, and more (see Fun and coming back under Decided).

It serves three audiences: the skater, the coach, and the club.

## Next to build (the owner, 2027-01-01: "I like these")

Chosen from a list of what's left. The numbers are an order the agent suggests, not one the owner set.

1. Block and Report on the club lists that lack them. *(Live 2027-01-01.)* Blocking someone also takes them out of the invite only channels you look after (the owner, 2027-01-01: "also the full fix"): live 2027-01-01 (`0106`).
2. Celebrations with your own 3-D skater: the week's sheet, and the scoreboard, new level and "first landed" card (`design/week-sheet-new.jpg`, `design/celebrations-new.jpg`). The owner saw old and new side by side, liked some of the old ones better, and chose a mix of the two (2027-01-01, "Build the mix"): `design/celebrations-mix.jpg`. *(Built and live 2027-01-01, `design/celebrations-built.jpg`.)*
3. Your patterns (`design/four-ideas.jpg`).
4. Buddy visits (`design/four-ideas.jpg`).
5. Your pond: decorate it yourself, and a pond for a club.
6. Together: cheers, postcards, the swap shelf and the show board.
7. Practice: plan my week, and say your log out loud.
8. Ice: the trip finder, and the competition and test board.
9. Coaches: open lesson times that skaters can book.
10. Jump Lab: time in the air, height, landing, and what to correct. It needs real clips at 60 frames a second.

Numbers 5 to 10 have no drawing yet, and each gets one before it's built. Left out the same day and taken off this page: an alert for new ice of a kind you choose, quiet hours for lock screen alerts, and the pond's stickers in 3-D.

## What's still open (every box checked against the code, 2026-12-23)

On 2026-12-23 every open box in this file and in `SECURITY.md` was compared with the code, and the ones that are built were ticked. A box that is still open now means something is left, and most say what. The code was read; each feature was not tried again.

**Live since 2026-12-23, 11:40 pm, and not yet tried on a real phone:** a coach's filmed video for their own students; the new look with the glass menu and Jump Lab beside your skater; hours with a finish line.

Pictures of the new look from the app itself: `design/new-look-built-pages.jpg`, `design/new-look-built-hours.jpg`, `design/new-look-built-computer.jpg`. **Built and live 2026-12-24 (the owner's "Yes, build it" and "Yes, merge it"):** Messages, Friends, Trophies, Music and Profile, as drawn (`design/new-look-rest-talk.jpg`, `-play.jpg`, `-you.jpg`, `-desk.jpg`). Pictures from the app: `design/new-look-built-rest.jpg` and `design/new-look-built-rest-desk.jpg`. `0069_newest_lines.sql` is in both projects.

**Drawn, waiting for the owner's yes:** the team page (`design/our-team.jpg`); the owner's statistics page (`design/owner-numbers.jpg`).

**Live since 2026-12-24 (`finish-list` merged):** 10 XP for each page opened for the first time, the National Dynamic Warm-Up, hair, eyes, makeup and beards in a new Wardrobe, square profile pictures, the new rink map, first-day setup, the tour and Explore, moving Jump Lab jumps on Home, in the trophy room and on a friend's page, and every page in the new look (`design/first-*.jpg`, `design/new-look-more-*.jpg`). Scripts `0070` to `0074` are in both projects. **Last, not started:** the fourth sweep, and two simulators through every feature.

**Every page is in the new look (2026-12-24)**, live the same day. The forms behind them (adding a date, a fundraiser or an order, and the purchaser's lists) have the new top and cards, and the same fields as before.

**Works only in part, and matters most:**

- "Your ice moved" for the rinks' own calendars: live since 2027-01-01 (`0105`). Still to be seen for real: a lock screen alert, and a rink changing its calendar.
- Skill cards: 113 of 132 have no common mistakes; none has a picture on its front; a card can't add its skill to tonight's plan; no coach has checked one yet; a coach can't draw on the rink from above.
- The last day of "This week" sticks out of its card on Home at 1280 wide.

**Decided, and not built:**

- Jump Lab: time in the air, height, landing and axis; what to correct; adding a competition's official call to a clip. Turning speed is worked out and never shown.
- Coaches: booking a lesson; the coach board.
- Practice: say it, don't type it; plan my week; your patterns; "learn first" and "next" on each skill card; the off-ice studio; the record book's other programs.
- Ice: rink guides (directions are built); adding a rink of your own; the trip finder; which clubmates picked your session; the competition and test board.
- Together: cheering a friend; postcards; lodge hosts; the swap shelf; the show board; all seven team goals (this list used to say two were built; they aren't); friends' and clubs' podiums; the full player card.
- The pond and the game: blade buddies and their visits; decorating your pond; tracings as stickers; a club's pond; designing a dress (choosing clothes in the wardrobe is built); rare cards for the big firsts.
- Small ones: a note that skaters clear their own music; the map's status set from tonight's plan; the reminder an hour before starred ice; the encouraging lines for before your ice and for test day.
- Settings: four favourites in the menu, with a set-up step; themes in a rink's colours; signing in with Google or Apple.

**Only the owner can do:** the lines marked "Waits for the owner" in `SECURITY.md`; turning on the rink map; asking coaches and clubs to try it; naming the jumps in the four stands clips.

## Decided

### Foundations

- [x] "Your ice moved" for the rinks' own calendars too, not only the sessions skaters keep (the owner, 2027-01-01: "yes lets build it if it has not been built yet, that is huge!"). In the bell, on the lock screen for those with alerts on, and on the Ice page; told only when a second look at the calendar agrees. Shown as one bar, the old time beside the new (the owner, 2027-01-01: "Build side by side", `design/ice-moved-side-by-side.jpg`). Live since 2027-01-01.
- [x] A skater's records are saved to their account in the database, not kept on the phone alone (the owner, 2026-12-12: "things like this need to be in the database so that they are saved ... it cant sit in the phone only because of deletion risk. This is why we have a database"). Phone storage is only a copy for use without signal. This covers aches and rest, and anything else a skater records; settings like a dismissed guide or the last map view may stay on the phone.
- [x] The skate clock's finished sessions are saved to the account too, and a page lists finished session history with all of its stats (the owner, 2026-12-12: "skate clock for example is data we want in the database for example we want a page of finished session history with all of the stats"). Each timed session also keeps its start and end times, readable only by the skater (the owner, 2026-12-12: "Yes, save them"); this replaces the bench plan's choice to keep them on the phone. A finished session keeps everything recorded during it, journal entries included, and its history shows all of it. Ending a session updates what depends on it: the blade time on the pair worn is added from the session timer automatically, and the skater can still add or fix ice time on a blade by hand (the owner, 2026-12-12). *Live.*
- [x] The look of session history (the owner approved the drawing, 2026-12-13, `design/session-history.html`): Sessions on Practice, newest first by week with a week/month/year summary; one session opened with its times (only you see them), blade time added, skills, the journal page, run-throughs and aches, with Edit and Delete; and "Your ice time" stats (hours a week, by rink, by skates, usual length), numbers beside every bar. *Live.*
- [x] Its own new repository, separate from MySkate (Artifact 2 stays as it was submitted).
- [x] A log kept from the start, like the other four artifacts, plus a `CLAUDE.md` and a plan in pieces.
- [x] Build on what exists: MySkate (Artifact 2, `../MySkate`) and MySkate Coach (Artifact 3, `../MySkate-Coach`).
- [x] A website, not an App Store app. It must work well on an iPhone.
- [x] A big platform with many tools. The owner accepts the risk of thin tools and believes there is time and skill to avoid it.
- [x] Mostly adults. The owner first said the youngest skater is 18, then that a skater of 14, 15, 16, or 17 may sometimes use it, and that this is fine (2026-11-16). No younger children are expected. Earlier parts of this plan were written with young children in mind, and those parts were reworked the same day.
- [x] Go big. The size of an idea is not a reason to hold it back: this project calls for it, and building goes fast with the agent (the owner, 2026-11-15). Plan the hard parts of an idea; do not shrink it.
- [x] A database with a schema: Supabase (hosted Postgres).
- [x] Everything a skater records is kept safely in Supabase, so it comes back if a phone is lost (the owner, 2026-12-06: "Any important details in the entire application can not be stored in the phone browser, it has to be stored safely in supabase ... The moment a phone is lost with the users data and history is gone, the user will no longer want to use the application"). The one exception is Jump Lab's videos, too big for one shared database; the skater is told plainly that videos stay on the phone. Still on the phone only, to be moved (found 2026-12-06): planned programs (and their journal, to come), starred calendar sessions, Choose my ice choices, ticked drills on each skill page, and the colour theme, menu order and last rink. A video can also be picked straight from the skater's own cloud storage (the owner's idea, the same day). The plan (`LOG.md`, 2026-12-06) was approved the same day ("Yes, build it"), with its three choices: a program's music shape (the loudness bars under the timeline) stays on the phone like the music it comes from; the last rink picked stays on the phone; and a program changed on two phones before either syncs keeps the later change whole.
- [x] Secrets live in Doppler, not in `.env` files (the owner, 2026-11-22: a `.env` file can be forgotten in the ignore list and expose a key by accident). The owner uses Doppler's student offer, which gives its Team plan through GitHub Education. When that ends, the project moves to Doppler's free Developer plan (free for up to 3 people; 10 projects, 4 environments, 5 syncs, read on Doppler's pricing page on 2026-11-22), which is enough for this project. The code only reads settings by name, so nothing in it depends on Doppler.
- [ ] Coaches and clubs the owner knows will be asked to try it.
- [x] `BUILD.md` has a Phase final: features that are wanted but can't be built yet, built once everything else is. Each says what it waits for (the owner, 2026-11-28).

### The name and the world

- [x] The name is Skate Lodge.
- [x] The whole app feels like staying in a cozy winter village, in the spirit of Whistler Village or the Chateau at Lake Louise. The feeling to aim for is community and coziness.
- [ ] Each skater has their own frozen pond. It is their personal space, where their buddies live and thaw. *(Checked 2026-12-23: partly built. Missing: buddies that live and thaw there.)*
- [ ] A skater can visit their pond, edit it, and decorate it. *(Checked 2026-12-23: partly built. Missing: editing and decorating.)* **Chosen to build (the owner, 2027-01-01).**
- [x] Friends can come and visit a pond. A friend's pond looks like another Lake Louise style scene, with their pond in it.
- [ ] A club is "your pond" too: the pond idea carries through to clubs. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [x] Probably not live multiplayer. Visiting does not need everyone online at once.
- [ ] Decorating works like a page in a sticker book: the skater places things anywhere they like. Floating decorations are allowed and can be fun, so no gravity physics is needed. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [x] Skaters get a customizable character of our own design.
- [x] The character appears on ponds, the skater's own and friends'.
- [ ] Possibly in Jump Lab too: the character drawn in the video view with the skeleton's joints and lines. If that is too much, a toggle goes back to the skeleton alone. *(Checked 2026-12-23: not built.)*
- [x] The village is fun and cozy, but the screens used at the rink stay clean and readable, so stats are easy to reach. How to have both is still to be worked out (see Suggested).

### Accounts

- [x] Accounts with a username (the part other people see), an email, and a password.
- [ ] Apple sign-in is wanted (see Open questions: Apple charges for it). *(Checked 2026-12-23: not built.)*
- [ ] Google sign-in beside email and password (in the adopted `SECURITY.md` section 2, 2026-11-16). *(Checked 2026-12-23: not built.)*
- [x] Data is stored on the server wherever it is needed.
- [x] The page sends a password straight to Supabase's sign-in service, never through our server, using Supabase's official browser library (`@supabase/supabase-js`, MIT) served from our own site with a pinned hash; the security policy may connect to our own Supabase projects as well as our site (the owner, 2026-11-29: "Yes").
- [x] The check-in rule: location asked only at the tap, the server answers only "at this rink: yes or no", no coordinates kept, check-ins gone after a few hours (the owner, 2026-11-29: "Yes, that's the rule").
- [x] The log fills itself in: after skating, the session is filled in from the session picked and the check-in, and the skater taps outcomes from the fixed list (the owner, 2026-11-29, choosing "Fill itself in"; it was the agent's Suggested idea "The log that is already written").
- [x] Anyone 14 and over can make an account; no invite is needed (the owner, 2026-11-29: invites were for joining a club or a coach, never for making an account; the agent's build plan had wrongly made every account invite-only). A switch the owner controls opens and closes sign-ups: open on the testing project now; on the live site it stays closed until `SECURITY.md`'s "Before real people use it" list and a real email sender are ready ("Open on testing now, live later"). While it is closed, an invite from the owner still lets someone in. *(Replaced. Ages 13 and over since 2026-11-30, and accounts opened with a club's code since 2026-12-22.)*
- [x] Two-step sign-in is required for every account (the owner, 2026-11-29: "Required for everyone"): a 6-digit code from an authenticator app on top of the password, needed to use the account at all and again for changes like a new password or deleting the account. The email must be confirmed first, as before.
- [x] Everything about a skater's practice is kept in the database, so a new phone or a cleared browser loses nothing (the owner, 2026-11-29): the practice log, Jump Lab's results, and the skeleton points too ("Yes, save them"), so milestone cards and the ghost work on every device. Clips (video) stay on the phone: they are too big for the free database plan. Syncing happens by itself whenever the skater is signed in. This replaces "skeleton frames live in separate stores the sync code cannot read" in `BUILD.md` phase 3.
- [ ] Nothing waits on the phone longer than it must (the owner, 2026-12-03, "Yes, all four", after asking what a lost, broken or stolen phone would cost): *(Checked 2026-12-23: partly built. Missing: menu favourites, so nothing to sync.)*
  1. **Unsent saves go out at every chance while the app is open:** when the signal comes back, when the app comes back on screen, and on any page, not only Practice, Jump Lab and You. Only when something is waiting, after the page is drawn, so taps stay quick.
  2. **Each save says where it is:** in your account, or on this phone until there's signal. How it looks (the owner, 2026-12-03: "I love the cloud icon idea", "one single snowflake with the cloud"; drawings `design/save-sign.html`, `design/save-cloud.html`):
     - **Nothing shows when everything is in the account**, the usual case. The message after a save says "Saved to your account" once.
     - **While something is still on the phone** (no signal, or signed in but not yet moved in), a small still cloud with one snowflake, beside You, on every page. A tap on it says what's waiting, with a "Try now" button.
     - **The same words above Your sessions and Your jumps**, for as long as something waits.
     - **No cloud for someone without an account**: Practice says "Kept on this phone only".
     - The snowflake sits inside the cloud (the owner, 2026-12-03: "Snowflake in the cloud", `design/save-cloud.html`).
     - **After "Not now", it stops asking** (the owner, 2026-12-03: "Yes it should stop asking but maybe have a option in a menu to turn the ask every sign-in to on or off"; it was the agent's suggestion). This applies when a skater says "Not now" to moving this phone's log into their account. The phone remembers it for that account, so neither the cloud nor the You page asks again. Practice and Jump Lab say "Kept on this phone only", and Sync now on the You page asks again whenever the skater wants. A switch on the You page, "Ask at every sign-in", off unless turned on, makes the "Not now" last only until the next time that account signs in on this phone with its 6-digit code. A "Not now" never hides that the log may be someone else's: another account that signs in is warned first.
  3. **The browser is asked to keep the practice log**, as Jump Lab already does.
  4. **The small settings are kept with the account:**
     - The outfit already is (with the profile, since 0016).
     - Picks of shared sessions already are (`shared_picks`).
     - The bar menu, the colour theme, and picks from schedules read off a rink's page get their account copy built into the Your menu and Look pickers (slice 3), so they're kept from the first day they exist. Until then nothing can change them.

### Jump Lab

- [ ] Record a jump and measure it: air time, height, how many rotations, rotation speed, the landing, and where the skater's axis was. *(Checked 2026-12-23: partly built. Missing: air time, height, landing, axis. Turn speed is computed (js/jump/turns.js) but never shown.)* **Chosen to build (the owner, 2027-01-01).**
- [x] Label which jump it was.
- [ ] Show problem areas: what was done, and what to correct in body placement to complete the skill. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [ ] Save each result to that skill's history. *(Checked 2026-12-23: partly built. Missing: results on that skill's own row or card.)* **Chosen to build (the owner, 2027-01-01).**
- [x] Require 60 frames a second. If the clip is not 60, a pop-up explains that the feature needs it for accurate numbers.
- [x] Works best with the phone still, on a tripod or the boards.
- [x] The body-tracking files (Google's MediaPipe, Apache 2.0 licence) ship inside the app, served from our own site, and the security policy allows WebAssembly for them (`'wasm-unsafe-eval'`). The owner, 2026-11-28, answering the question that asked for this yes: "Lets get started."
- [x] Clips for testing Jump Lab may include public training videos and programs that friends share (the owner, 2026-11-28: they are for checking and testing the measurements only). They stay on this Mac: never in Git, never on the card or anywhere public, and any result from them carries no name.

### The game

- [x] Rink time is the game. Nobody uses a phone while skating, so everything happens before and after.
- [x] Sessions earn hatches: cute collectibles in the spirit of the animal and fruit soft guards skaters buy for their blades (working name: blade buddies). *(2026-12-25: 24 blade buddies hatch from eggs, earned by levels and trophies, on `level-road`, live since 2026-12-25.)*
- [x] Buddies and stamps are enough kinds of collectible for now.
- [x] A more sophisticated badge and XP system than MySkate has.
- [x] Many more ways to earn XP.
- [x] Every level unlocks something new. *(Checked 2027-01-01: every level to 50 gives something, and the sticker packs are for a friend's pond, built 2026-12-25.)*
- [x] The skater can see the levels ahead and what each one will unlock.
- [x] Off-ice training challenges (stretching, working out).
- [x] Extra XP for finishing tasks a coach sent.

### Rink passport

- [x] Skaters earn a stamp for each rink they visit, to encourage trying new rinks, local or while travelling.
- [x] Stamps must look desirable at first glance.
- [x] To start, being at the rink (by location) is what counts as a visit.
- [x] Visits are not limited to one a day: back-to-back sessions each count (the owner, 2026-11-29: "I would say to not limit it that way because it is possible a user signs up to back to back public skate sessions, this is definitely apparent when it comes to freestyle skate sessions where those skate times are staggered together commonly"). This answers the open question from the check-in review.
- [x] The look of the passport, its stamps and the plain avatar, as drawn in `design/passport.html`, is approved for now (the owner, 2026-11-29: "looks fine for now", from pictures and a video on a simulated iPhone): the navy leather cover with gold foil at the front desk; each rink's own stamp (its own shape, colour and picture, with the rink's name and first-visit date, and the visit count under it); the gold home-rink seal; a new stamp landing right after check-in (it lifts, presses with an ink ring and a small shake, and stays; a tap skips it; with Reduce Motion it is simply there); and the first letter on a colour for the avatar, with Block and Report on anyone's. Still Suggested: the foil shine on stamps, choosing the avatar's colour, and the empty slot naming the nearest rink.

### Rink schedules

- [x] Skaters see the schedules of several rinks on one page. The owner thinks this is vital, and that following each rink's Google Calendar on a phone is not efficient.
- [ ] A skater chooses rinks in their area, and can still add their own. *(Checked 2026-12-23: partly built. Missing: adding your own rink; the list of twelve is fixed.)*
- [ ] An alert when a session the skater picked moves or is cancelled, so they know before a planned visit that their ice time got bumped. The owner called this huge. *(Checked 2026-12-23: partly built. Missing: a session read from a rink's own calendar (Kent, Bremerton, Kraken, Sprinker) can move or be cancelled and nobody who picked it is told; only sessions kept by skaters alert.)*
- [x] Shared updating. When a rink's schedule has to be updated by a person, one skater updates it and it is updated for everyone. It is a shared space in that way only. The point is less work for everyone else.
- [x] Protect the shared schedules against anything malicious, inappropriate, or junk.
- [x] The skater who helps everyone gets a thank-you: bonus experience points that they can use on a day they choose.
- [x] A shared update is a proposal first, and it goes live only when someone else approves it. The owner: this is "exactly how a pull request works" on a software team. (In the app itself use plain words, such as "suggest a change" and "confirm".)
- [x] Rinks that publish their schedule as a public Google Calendar (Kent Valley, Bremerton) are read through Google's official Calendar API, with an API key of our own kept on the server (the owner, 2026-11-22). Not through the calendar's public address: Google's robots file disallows automated reading there.
- [x] Before a rink's Google Calendar is switched on, that rink has said yes in writing. Google's API terms (section 5e, read 2026-11-22) forbid keeping a database of a calendar's content, or showing it publicly, "unless expressly permitted by the content owner", and the owner is the rink. Until a rink says yes, it stays a link to its own page.
- [x] Kent Valley Ice Centre and Bremerton Ice Center said yes in writing (2026-12-06, to the owner; both thanked them for asking): "Yes you are welcome to use the public link for our public skate calendar (read only)". Recorded as each source's `terms_checked` date (migration 0023). Kent's yes covers its freestyle calendar too (the owner, 2026-12-06: "Yes, include freestyle"). Still needed before sessions show: a Google API key, and the scheduled run.
- [x] My ice (the owner asked, 2026-12-06): open the app and quickly see the ice on any given day, for the ice the skater chose to follow. They choose per rink and per kind of ice (collegiate, freestyle, public skate, and so on), not just per rink. Rinks whose calendar Skate Lodge reads come first and are easy to reach, not mixed into the list. Drawn in `design/my-ice.html` and approved ("Yes, build it", 2026-12-06), built the same day. Collegiate ice is a kind of session (migration 0025).
- [x] Every rink told the owner its calendar is public and Skate Lodge is free to read from it, and they are excited to see the app (the owner, 2026-12-06: "We are free to read from the calendars of the ice rinks"). So the rinks' permission is in place for all twelve. What still stands in the way at ten of them is how their schedule can be reached, below: the booking systems that hold most of them have terms of their own, which bind whoever reads their pages, and a rink's yes can't waive those.
- [x] The other ten rinks' terms, read 2026-12-06 (the agent's research; details in `LOG.md`): none can be read automatically today. Kraken, Sno-King (three rinks), Tacoma Twin Rinks, Lynnwood and Olympicview, and Everett show their schedules through booking systems (DaySmart, LeagueApps, RecTimes, Bond Sports) whose terms forbid robots and automatic tools, and the pages fill themselves from those systems' data services, which the page reader's rules already rule out. Sprinker's county calendar has an iCalendar feed, but the county's robots file shuts it to every robot and its terms ask for written approval. Bellevue has no terms in the way. Until a calendar link reachable without those systems is in hand, those rinks show the sessions skaters, coaches and club admins add and confirm (built in phase 5), and a link to the rink's own page. *(Replaced. Kraken and Sprinker are read now, each with the rink's written yes; the other eight still show links.)*
- [x] Reading the rinks' calendars is paused, and moves to Phase final in `BUILD.md` (the owner, 2026-11-28). Neither rink had answered; a coach who teaches at both thought it would be no problem, but the rule above still applies. Until then each rink is a link to its own page. *(Replaced. Kent and Bremerton said yes in writing on 2026-12-06, so reading is on.)*
- [x] Keep as little as the terms allow: only the next five weeks, everything older deleted on each run, no organizer or attendee details ever asked for, and a way to forget a rink's sessions completely if it withdraws. Each session credits and links the rink's own schedule page, and the site never suggests a rink or Google endorses it.
- [ ] A page reader, for rinks whose schedule is an open page with no calendar address (the owner said yes on 2026-11-15, choosing this over asking the rinks first). A job that runs a few times a day opens the page the way a visitor's browser does and reads the words on it. The AI turns those words into a draft of the sessions, and plain code checks the draft. Then the draft goes in as a proposal like anyone else's and is approved the same way: the reader is one more helper, not a way round the rules. *(Checked 2026-12-23: partly built. Missing: AI drafts and sending drafts in as proposals.)*
- [x] The page reader's rules: it only opens the page a visitor sees. It never asks a booking system's data service directly and never uses a key. It goes slowly (a few visits a day), and every schedule links back to the rink's page. If a rink asks to be left out, the reader stops for that rink.
  - Built 2026-12-13 on the branch `page-reader`, not merged (LOG.md): `server/pagereader.js` reads three page shapes (a month calendar, a list of days, a list table) by plain code, with no AI, into checked session drafts. Its list of sites (`PAGE_HOSTS`) is empty, so it opens no site, and nothing schedules it. Still to build before any rink: a site whose terms allow it on the list, its drafts sent in as proposals, a `page_reader` switch row, the few-visits-a-day limit, and a separate review.
- [x] Rinks do not need to be told when the reader only reads their open page, the same page any visitor reads (the owner, 2026-11-15). Ask a rink only when we want a direct way to get its calendar, such as a calendar address.
- [ ] Once a rink's page-reader drafts have been approved many times with no corrections, they go live on their own, without waiting for approval (the owner agreed, 2026-11-15). *(Checked 2026-12-23: not built.)*
- [x] The thank-you is a Fresh Ice token. The owner left the details to the agent (2026-11-15), and these are them: a skater earns one token when an update of theirs is approved, at most two a week, and can hold three. They spend a token on a day they choose, and that day's practice earns double experience points. The helper is also told how many skaters their update reached, and there is a Rink Keeper badge at 1, 10, and 50 approved updates.
- [x] Who may suggest a change to a rink's schedule (the owner, 2026-12-02, chosen from options): skaters with that rink's passport stamp, plus coaches and club admins. A suggestion goes live once someone else confirms it; a coach's or club admin's change goes live at once.
- [x] No names on a schedule change (the owner, 2026-12-02): the alert says where it came from ("confirmed by 2 skaters", "confirmed by a coach"), never who suggested or confirmed it. The helper alone sees how many skaters it reached.
- [x] Picks on the server, signed in only (the owner, 2026-12-02): a signed-in skater's picked sessions are kept with their account, so a moved session can reach them. Nobody else sees them; "who is on the ice" may count them, never name them. With no account, picks stay on the phone and there are no alerts.
- [x] Alerts in the bell first, push after (the owner, 2026-12-02): for the show, a moved or cancelled session reaches the skater in the bell on every page. A push to an iPhone with the site on the Home Screen is tried after phase 5's core works.
- [x] A stamp counts for schedule changes only after a second day and a week (the owner left it to the agent, 2026-12-02: "Whatever you think is best"). A skater may suggest or confirm a change at a rink once they have checked in there on two different days and their first visit is at least 7 days old. One check-in, or several on one day, isn't enough. Built in `0019_stamp_strength.sql`; the week tells a skater when their stamp will count.
- [x] Coaches and club admins have no rink limits (the owner, 2026-12-02): "coaches should have no restrictions as they are trusted and background checked by rinks." A coach or admin of an approved club may suggest or confirm at any rink, and their own change goes live at once, as built.
- [x] Only accounts of 18 and over are counted in "N skaters picked this" and "It reached N skaters" (the owner, 2026-12-02: "Yes, 18 and over"), as with the rink map's "share with everyone". Skaters of 13 to 17 still see counts, pick, and get alerts; their "Count me" switch says counting starts at 18. Built in `0019_stamp_strength.sql`.
- [x] Lock-screen alerts (the owner, 2026-12-02: "Yes, build it"; the plan is in LOG.md). The lock screen shows fixed words only, "A session you picked changed. Open Skate Lodge to see it.", never the rink, time or a name (the owner chose "Fixed words"). Only for sessions you picked, one alert per change, a daily cap, push addresses only on the known push services, its own off switch and a separate review. The owner makes the VAPID keys and saves them into Doppler themself ("I'll do it myself"); the agent provides a script and steps.
- [x] The look of phase 5 (the owner approved the drawing, 2026-12-02, `design/ice-moves.html`, with "Approve all"): sessions from skaters marked as such, with where a change came from and a count; "May have changed" and "Is this right?" for the skaters who picked it; suggest a change (Moved or Cancelled, the day, times from a list, a reason from a short list) and Add a session; the alert in the bell; Fresh Ice tokens on Trophies; "Count me" on Account, off at first.
- [x] Phase 5's numbers (the agent's, approved by the owner 2026-12-02): on a Fresh Ice day, that day's practice counts twice and the day's limit is 600 XP in place of 300; at most 10 schedule suggestions a day per skater; more than 3 cancellations at one rink in a day needs a coach or club admin; 3 "This is wrong" reports from different stamp holders (or one coach) undo a change; a "picked this" count of skaters who turned "count me" on, shown only from 3; a shared session lasts 30 minutes to 4 hours and is at most 5 weeks ahead.
- [x] Sprinker reads both of the county's feeds (the owner, 2026-12-06: "Yes, read both"): category 142, "Sprinker - Public Skate Schedule" (empty that day, kept in case the county fills it), and category 173, "Parks & Recreation - Ice Lights" (Sprinker's skating times for its holiday event, until 2027-01-02). Both shown as public skating. Category 25 (all county parks events) was looked at and left out: Sprinker is one all-day entry there, with no times.
- [x] The ice times' jobs start from the database's timer, not GitHub (the owner, 2026-12-25: "Yes, move them"), so they don't depend on the owner's GitHub plan. The browser, the spare for the Kraken rink, still runs on GitHub. Live since 2026-12-25 (LOG.md).
- [x] Read the Kraken rink's calendar straight from the rink's own site (the owner, 2026-12-23: "Yes, both"), after the rink wrote to the owner that its calendar's API is public and may be used. The rink's page asks the rink's own website, not DaySmart, with no key, and that is the address our server asks now, three times a day, for all five weeks (it was four). So the rule stays: never a booking system's data service, never a key. The browser on GitHub, which didn't finish 4 of its 31 runs, is kept as the spare: it opens the pages only when the rink's site gave nothing that could be read.
- [x] Read the Kraken Community Iceplex's schedule, both ways (the owner, 2026-12-13: "yes, build both"), after the rink's written yes (see the Kraken terms note under Open questions): its plain pages read by our server's page reader (the weekly freestyle times laid out on the season's days, and the dated special skates), and its two calendar pages, which DaySmart fills in, read in a real browser by a scheduled GitHub workflow that sends the rows to the live site. Built 2026-12-13 on the branch `kraken-reader`, not pushed or merged (LOG.md, 2026-12-13): `server/kraken.js`, `api/kraken-calendar.js`, `.github/workflows/kraken-calendar.yml` and migration `0042_page_reader.sql`, whose `page_reader` switch is off until the owner turns it on. Needs its separate review.

### Fun and coming back

The owner said yes to all fifteen of the agent's ideas on 2026-11-15, then took one out (the "Name that jump" puzzle, see Set aside) and put jump cards, the owner's own idea, in its place. Each idea keeps the safety detail it was suggested with.

After you skate:

- [x] Session reports. When a session is saved, one tap for how busy it was (quiet, busy, packed) and one for the ice (fresh, fine, rough). The schedule page then shows "usually quiet" beside a session, which no rink's own site can tell you. Choices only, so nothing to moderate, and worth a little experience.
- [x] The kiss and cry's look and the XP numbers are approved (the owner, 2026-11-29: "Approve both", from pictures and a video of `design/kiss-and-cry.html` on a simulated iPhone): the navy scoreboard that reveals one line at a time, then the XP counting up and the level bar filling; the level-up medal; the week sheet. XP, worked out by the server: a session 20; 1 a minute on the ice (up to 120); 5 a skill practiced; 10 a target met; 10 a personal best; 25 a skill newly Solid; a session on a day checked in at that rink earns × 1.5; a new rink stamp 40; a Jump Lab result 5; a first landed jump 50; the weekly goal ring closed 30. At most 300 a day. Levels cost 100 + 50 × (n − 1). Nothing logged before the account earns, by the server's clock: a session earns only if its day is on or after the account's first day and it reached the server within 2 days. The weekly streak: the skater sets the goal ring; 2 freezes, used by themselves on a missed week, one earned back every 4 weeks met.
- [x] The × 1.5 for checking in stays tied to the check-in itself, kept about 4 hours; no last-visit date is kept on a stamp (the owner, 2026-11-29: "We can have it so its 4 hours still. Becuase sometimes a user might visit two rinks in the same day.").
- [x] A first landed jump pays once, whichever comes first, Jump Lab or the practice log (the owner, 2026-11-29: "pay it once").
- [x] Session reports show from the first report, not after 5, because there will be few skaters at first, and they show a history so a skater can judge whether to go to that slot (the owner, 2026-11-30: "We may not have many users at first so requiring 5 skaters to report ice busyness may not be the way to go as it may never be seen. I believe it will be helpful if there is a busyness history as well"). Chosen the same day from three options: the history is counts over the last 8 weeks for that rink, day of the week and part of the day, with no dates ("Last 8 weeks: quiet 3 times, packed once"), and a report only appears from the next day, so it never shows who is at the rink now. A dated week-by-week history was turned down: with few skaters it would list one skater's past visits. Then, after the review of 2026-11-30 showed that someone saving the counts every day can work out each report's date, the owner chose to keep daily updates ("Keep it daily") over updating every Monday or every 4 weeks, knowing that. A report from a late-evening check-in waits until 4 hours past midnight.
- [x] The bell, the trophy room, the level road and off-ice training, as drawn in `design/trophies.html`, are approved (the owner, 2026-11-30: "Approve all four"): the bell at the top right of every page with a count and an inbox of only what was earned or sent; badges on shelves by group, earned in colour and the rest faded with progress, worked out by the server; the level road with every level ahead, its reward and how far away; off-ice work (stretching, strength, off-ice jumps, balance, cardio, a rest day) logged with minutes and counting toward the goal ring, and two challenges a week chosen for the skater, 25 XP each. What each level unlocks is still the owner's to choose; the drawing's rewards are used until then.
- [x] The kiss and cry. Saving a session ends with a scoreboard that reveals the numbers one at a time (minutes, jumps landed, a personal best), the way scores come up after a program. A longer sheet at the end of each week and each season. Each skater picks the month their season starts, July by default (the owner, 2026-12-13: "Each skater picks"). The season sheet and the start month are built on branch `season-sheet` (2026-12-13, not merged; 0041 must be applied first).
- [x] The week sheet is a celebration that also encourages, in four looks from `design/week-sheet-party.html` (A your own podium, B lantern night on your pond, C You did it!, D scores are in), one each week in turn, each with its kind small-week version (the owner, 2026-12-13: "Lets do all of them. Each screen is selected each rotating week."). Built on branch `week-sheet` (2026-12-13, not merged; no migration), all four looks and their small weeks, the look picked by the week's Monday (`design/week-sheet-party-built.png`): once on Home or Practice after a week with a session, and from Sessions (This week and past weeks).
- [x] The passport shakes left and right once to show it can be tilted, and nothing ever asks permission for it (the owner, 2026-12-22). Built on `last-notes`.
- [x] The database never goes inactive (the owner, 2026-12-22): besides the schedule job, Vercel reads it once a day. Built on `last-notes`.
- [x] Skaters can say about how many people are at the rink, so others can decide whether to come, with past counts to look back on (the owner, 2026-12-22). Drawn in `design/last-notes.html`. The owner's answer the same day: "Skaters count should show up to non friends or non club members. But club members and friends should be able to see who checked in and at what time." So the count is live and dated for everyone, with no names; who and when is for friends and clubmates only. This replaces the next-day, no-dates rule of 2026-11-30 for the number of skaters.
- [x] A weekly progress report card: sessions, times, what was worked on, what still needs work, and what's next (the owner, 2026-12-22). Drawn in `design/last-notes.html`; the owner said "Yes, build it" the same day. The weekly celebration stays.
- [x] Every skater can open every skill card (the owner, 2026-12-23: "Skating skill cards should not be something that only I or a coach has access to, it is for the skater as well"). This replaces the rule of 2026-11-15 that a card waits until a coach has checked it: a card now says on it whether a coach has. On one card: the 3-D skater, a YouTube coach's video, and what the skater's own coach sends them. (Live 2026-12-23, all but the coach's own video: see "Where the movement comes from".)
- [x] Coach videos on the skill cards (the owner, 2026-12-22; since 2026-12-23 they play on the card itself): buttons that open a trusted coach's YouTube video of that skill, more than one where there are more, so a skater picks the teacher they like. The owner's channels: @CoachJulia, @nextedgetutorials, @IceEdgeAcademy, @hashtagjimmy.
- [x] A much better 3-D skater, made in Blender (the owner, 2026-12-22: "Our 3-D model is lacking appeal from many"). A rendered picture is approved before it goes in the app. Drawn 2026-12-22 (round 5): `design/skater-round5.jpg`, made by the scripts in `design/blender/`. Waiting for the owner's yes.
- [x] Each person names their own skater (the owner, 2026-12-22: "the user will choose the name of their skater"). The names on earlier drawings were only labels. Friends see it too (the owner, 2026-12-22: "Friends too"); clubmates who aren't friends don't.
- [x] The 3-D skater is cuter (the owner, 2026-12-22: "can we make the 3-D models cuter?"). Three strengths drawn side by side in `design/skater-round6.jpg`. Chosen the same day: B ("B, cuter"). On every skill card and the profile (the owner, 2026-12-22: "Yes, everywhere").
- [x] Phones keep a file only if it belongs to the new version, so an update is never a mix of old and new files (suggested by the agent; the owner, 2026-12-22: "Yes, add it"). `public/sw.js`.
- [x] A forward lunge rests on the inner side of the back boot, with that blade and toe pick off the ice: a blade there would turn the skater and a toe pick would stop them (the owner, 2026-12-22).
- [x] Ways into your sessions (the owner, 2026-12-22): past ice sessions open from right beside New ice session, and Home's three counts (days in a row, this month, sessions this week) are buttons to their own pages. Built on `home-doors`; the owner said yes to the look the same day (`design/home-doors.png`). "Days in a row" had no page, so it got one in Sessions: the streak, the longest one, and a month calendar of the days skated.
- [x] The bottom bar never floats mid-screen (the owner, 2026-12-22): it hides while the phone's keyboard is up.
- [x] Where things sit (the owner approved the drawing, 2026-12-13, `design/layout-before-after.html`): Practice follows the day (Tonight's plan and the after-skating log first; Sessions, Warm-up, Programs, Music and Journal as one row of small tiles; then level, coach, off the ice, aches, punch cards, skills, the log; the long sessions list leaves Practice for the Sessions page); Home gets a Warm up button beside New ice session, and ending a session opens one After skating sheet (the log with minutes from the clock, sore spots, Used one punch, Write in your journal); the All sheet groups At the rink: Ice, Rink map, Passport; Training: Practice, Sessions, Warm-up, Jump Lab, Music room, Coach, My skates; The lodge: Home, Friends, Club, Trophies; You: You, Privacy. The bottom bar stays. Layout built on branch `layout` (2026-12-13, not merged; no migration; `design/layout-built.png`).
- [x] The Sessions icon is option C from `design/sessions-icon.html`: a cyan clock with a list, so it no longer looks like Practice (the owner, 2026-12-13: "C, cyan clock").
- [ ] Your patterns. The app finds things in your own log and tells you: "You land more waltz jumps in morning sessions", "Your best practices come after a rest day". A new one every week or two. *(Checked 2026-12-23: not built.)* Drawn in `design/four-ideas.jpg` (2026-12-26). **Chosen to build (the owner, 2027-01-01).**

With other skaters, safely:

- [ ] Who is on the ice. On a session you picked, see which clubmates picked it too. Skating the same session (both checked in by location) earns both a bonus. Clubmates only, and only skaters who have turned it on for themselves. *(Checked 2026-12-23: not built.)*
- [ ] Buddy visits. Send one of your buddies to a friend's pond. It is there when they open the app, and it comes home the next day with a sticker from them. No typing anywhere. *(Checked 2026-12-23: not built.)* Drawn in `design/four-ideas.jpg` (2026-12-26). **Chosen to build (the owner, 2027-01-01).**
- [ ] The swap shelf. A club's board for outgrown dresses and skates: a kind, a size, and a picture of the item, approved by a club admin before it shows. Families need this every season. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [x] Cue cards. After a lesson the coach taps a few cues from a list or adds their own ("more knee bend on the landing"). The skater sees their coach's three cues before the next practice.

At home, off the ice:

- [ ] Jump cards (the owner's idea). They have their own section below. *(Checked 2026-12-23: partly built. A pointer to the Jump cards section: cards work, but card pictures and 'add to tonight's plan' are missing.)*
- [ ] The off-ice studio. The phone's camera checks an exercise at home with the same body tracking as Jump Lab: how long a spiral position is held, balance on one foot, air turns on the floor. Holds and balance only; nothing about body size or weight. *(Checked 2026-12-23: not built.)*
- [ ] The dress studio. Design the dress or outfit your skater wears: the cut, the colors, where the sparkle goes. Levels unlock new pieces. Dresses are a big part of the sport, and a club could have its own jacket. *(Checked 2026-12-23: partly built. Missing: a dress, its cut and sparkle.)*
- [x] Watch your program. MySkate's planner already lays a program out on a rink. Here your skater skates that path from above, in time with the music, with each element popping up as it comes. Built 2026-12-06 inside the program planner (Watch); it skates silently until the music room plays the music.

In Jump Lab:

- [x] Your best as a ghost. Play today's jump with the skeleton of your best one drawn faintly on top, so progress can be seen, not only read.
- [x] Send a jump to your coach. A skater can send a Jump Lab clip, the real video with the skeleton and numbers, to their own coach, who draws on it and sends it back (the owner, 2026-11-20; this replaces "send the skeleton, not the video"). Sending only the skeleton stays a choice.
- [ ] Milestone cards. A keepsake card for a first: your first clean salchow, with the date and its numbers. Rare ones for the big firsts. *(Checked 2026-12-23: partly built. Missing: rare ones for the big firsts.)*

The front door:

- [x] Anyone can look at rink schedules without an account. Signing in is for picking sessions and getting alerts. The schedule page is then the thing people share, and how a new skater finds Skate Lodge.

Build these three first (the agent's pick): session reports, who is on the ice, and the jump cards.

### Jump cards

The owner's idea, with the agent's list of how the cards work, which the owner approved on 2026-11-15.

- [ ] Homework shows the skill (the owner, 2026-12-01: "providing homework ... that only says land this jump this many times, is not very helpful coaching"; chosen from options). A coach's homework opens four things: the skill's animated card (our own 3-D low-poly character doing it step by step, with callouts, right and wrong side by side, a slider, play and pause); a tracing of the skill on the ice from above (edges in two colours, turns, where the weight is, animated as the character skates it); the coach's own marker drawing on a top-down rink, drawn with a finger like a marker on the ice; and a ladder of drills that build to it, each ticked off. The owner shared five teaching reels as reference for this (kept in `clips/`, never in Git); they are inspiration for a feeling only, as for everything else: our own character, art and words. *(Checked 2026-12-23: partly built. Missing: the coach's marker drawing on a top-down rink.)*
- [ ] Where the movement comes from (the owner, 2026-12-01): both. Key poses set by hand for each skill (the card says whether a coach has checked them; skaters see them either way since 2026-12-23); and a coach can make a skill's animation from their own demonstration filmed in Jump Lab, which drives the 3-D character. The student then sees the character and the coach's own video side by side, both scrubbable frame by frame, forward and back. This is a second exception to "no video of people between skaters": a coach's own demonstration, to their own linked students only (rules in `SECURITY.md` section 7). How the coach films, trims and sends one is drawn in `design/coach-shows.jpg` (the owner approved it, 2026-12-23: "Yes, build it"). Built and live the same day (`0066`); not tried on a real phone yet.
- [x] One skater everywhere (the owner, 2026-12-01): the 3-D skater is the skater's own character, dressed on the profile screen (toque, jacket, pants, gloves, skates, each in a colour the skater picks), and the very same character, in the same clothes, shows on the profile, at the skater's pond, and in every skill card's animation. It looks like a person: human proportions, not blocks ("rather than a trash can with a lid").
- [x] The look of the skater (the owner approved the drawing, 2026-12-01, `design/character.html`): our own 3-D skater with human proportions and a face, a knit toque with a pompom, a zipped jacket, pants, mittens, and figure skates (ankle-high laced boots with a tongue and heel block, on a standard blade with toe pick, plates, an arch and a tail). Every piece is its own colour from the profile screen. Each blade's outside edge is blue and its inside edge coral, the same colours as edges traced on the ice, and the edge in use lights up. Still to refine: the boot seen from behind (boxy) and the windows in the blade. *(Replaced. The newer skater made in Blender, "B, cuter", 2026-12-22.)*
- [ ] The look of the skill card (the owner approved the drawing, 2026-12-01, `design/skill-card.html`): homework opens it, with tabs for the skill, on the ice, the coach's video and drills. The skill: the skater animated with a slider, play/pause and slow motion, the camera following, the edge in use glowing on the blade and named, a turn count, callouts, steps and a cue for each, and right and wrong side by side. On the ice: the path from above in blue and coral, the air dashed, a dot that moves with the slider, and the coach's marker drawing with pens for outside edge, inside edge and notes. The coach's video beside the skater made from it, one slider for both, frame by frame. Drills that build to the skill, ticked off, one added to tonight's plan. *(Checked 2026-12-23: partly built. Missing: coach's marker drawing with pens, and adding a drill to tonight's plan.)*
- [x] Every skill gets an animated card, not only waltz jump, toe loop and Salchow (the owner, 2026-12-01: "all the skills, preferrably"), starting with the owner's level and the next.
- [ ] A menu of cards, one for each jump. A card shows the jump's name and a character caught at the moment that makes that jump what it is. Tap a card to see an animation of how the jump is done, tips and tricks for doing it, and the mistakes skaters commonly make while learning it. *(Checked 2026-12-23: partly built. Missing: character pictures; mistakes on only 19 of 132 cards.)*
- [ ] The moment on the front of each card is the one that tells that jump apart: the toe pick going in for a toe loop, the forward takeoff of a waltz jump or an Axel, the back outside edge of a loop. *(Checked 2026-12-23: not built.)*
- [ ] Each card is tied to the same jump in the practice tracker. From a practice plan, tap the jump to open its card. From the card, add the jump to tonight's plan. *(Checked 2026-12-23: partly built. Missing: adding the jump to tonight's plan from its card.)*
- [x] Tips and common mistakes are drafted by the owner, a coach or the AI. A card says whether a coach has checked it. Until 2026-12-23 a coach had to approve them before skaters saw them; the owner opened the cards to everyone.
- [x] Every card says it is a picture to learn from, not coaching, and to follow your own coach. A jump taught wrong can hurt someone.
- [x] The animation is our skater drawn with the skeleton and its joints, the same drawing used in Jump Lab and elsewhere (the owner, 2026-11-15). The poses can come from a clean jump recorded in Jump Lab by a skater who agrees to it. Only the skeleton is kept, never the video. *(Replaced. The 3-D character, decided 2026-11-29.)*
- [x] Slow the animation down, step through it, and turn the skater round to see it from the front, the side, and above.
- [ ] In Jump Lab, put your own attempt beside the card's animation, so the difference can be seen. *(Checked 2026-12-23: not built.)*
- [ ] When you land the jump for the first time, its card turns gold and becomes your milestone card for it. *(Checked 2026-12-23: partly built. A gold milestone card is made for a first (js/celebrate/, jumplab.js, practice.js). The skill's own card on /skill never turns gold or links to it.)*
- [x] The same kind of card for spins, turns, and the Learn to Skate skills, after the jumps.
- [x] **The skill viewer is 3-D** (the owner, 2026-11-29, after skating friends found instruction videos with a 3-D model very valuable). A low-poly character with enough detail to see where each part of the body should be, instead of the simple skeleton figure, which is hard to relate to your own body. The skater moves the camera anywhere around it, slides forward and back through the skill, and plays and pauses. For jumps, spins and basic skills, whatever the skill. This replaces "our skater drawn with the skeleton" above for the cards' animation.
- [x] The 3-D character is our own, in a low-poly style (`CLAUDE.md`: other apps are inspiration for a feeling only). A rendered picture of it is approved before it is built.

### Friends and the rink map

All of this is the owner's (2026-11-16).

- [x] Friends are found by searching for a username, and added with a friend request that the other skater accepts. This keeps some privacy: nobody is a friend without saying yes.
- [x] Friends by QR code too, in person, like Snapchat or LinkedIn (the owner, 2026-11-30, chosen from options): your code is a link the other person's phone Camera scans, so Skate Lodge never asks for the camera; it lasts 10 minutes and works once; scanning it makes you friends at once, because showing it is your yes; and it works at every age, so a skater of 13 to 17 may add anyone in person by showing their code (an exception to requests only from clubmates and friends of friends, which still holds for typed requests).
- [x] Profiles (the owner, 2026-11-30, chosen from options): tap a friend to open their profile. Friends only (clubmates later); a stranger who knows a username sees nothing; block and report on every profile. Customizable with choices only, no typed words: colours, a picture and a charm. The picture is chosen from a set we draw (rinks, skates, mountains), not uploaded, so the rule against pictures of people stands and there is nothing to check. Charms are small drawings of our own (a skate, a snowflake, a star, a bunny blade guard...) that animate gently, still with Reduce Motion, each earned on the level road or by a badge.
- [x] The look of profiles (the owner approved the drawing, 2026-11-30, `design/profile.html`): a friend's profile with the picture on top, the avatar in a coloured ring with the charm on its edge, username, title, level, badge count, stamp count (a number only), a few badges and "Friends since"; editing your own by tapping (picture, ring colour, charm), locked ones saying what earns them; "This profile is for friends" for anyone else. Six pictures (Rink at night, Frozen pond, Mountain lake, Skates on a hook, Snowfall, The lodge), all free. Eight charms: Skate (level 2), Snowflake (4), Gold star (6), Bunny guard (first session badge), Heart tracing (8), Cocoa (10 sessions badge), Mitten (10), Night skate (12).
- [x] The look of friends (the owner approved the drawing, 2026-11-30, `design/friends.html`): Show my code on top, Add by username, Asked you, Your friends and You asked with ⋯ for Remove or Decline, Block and Report, Who may ask; the code sheet with its countdown and New code; "You're friends with …" after a scan; sign in first when signed out.
- [ ] A page of its own with a map. On it you can see your friends: who is online, who checked in to a rink recently, and who is there skating now. *(Checked 2026-12-23: partly built. Friends there now show on the map (map.js); online shows on Friends instead. "Checked in recently" isn't on the map.)*
- [x] A second filter shows skaters who have chosen to share where they are with everyone, with the rink they are at, so that people can make new friends and skate with new people. *(Replaced. "Everyone" sharing is off for now: friends only, the owner, 2026-12-12.)*
- [x] The map is seen from above. Each rink is an arena you look down on, with round avatars beside it when skaters are there. *(Replaced. The Night ice look of the map, approved later.)*
- [x] The look of the rink map (the owner approved the drawing, 2026-12-12, `design/rink-map-final.html`, style D in Night ice, after several rounds): your rink in a big card on top; nearby rinks as tiny rink outlines on rings around it; farther rinks as chips; ice texture, pines, a mountain line and still snowflakes. Counts, small faces and session tags appear only while sharing with everyone; sharing with friends shows approved friends only; not sharing shows no one. Tap a rink for avatars and usernames with Block and Report. The screen for use at the rink is a plain big-type list. This look replaces "an arena you look down on" above; the rules are unchanged. Check-in starts on approved friends, with one tap for "just me this time", as decided above (the owner, 2026-12-12: "Approved friends"); the drawing's "Just me" first is to be changed when built.
- [x] "Everyone" sharing is off for now (the owner, 2026-12-12: "Friends only for now"). A web page can't prove where a phone is, and every rink's location is public, so a changed browser could pretend to be at a rink and watch everyone who shares with everyone. Until there is a stronger check, only approved friends see each other on the map. The code for "everyone" stays behind its own switch, off.
- [x] Tap the avatars and a list opens of the skaters who are there now.
- [x] Each skater has a status, chosen from a menu and shown beside their username and avatar: for example, working on skills with a coach, or looking for someone to skate with. It works like the statuses in Slack (active, away, in a huddle).
- [ ] The status can be set by itself from what the skater chose to work on in their session. *(Checked 2026-12-23: not built.)*
- [x] Only skaters who are sharing where they are, at a rink, can see the other skaters who are sharing with everyone. If you are not sharing, you do not see them.
- [x] What is shared is "I am here" at a rink, never an exact position, and only while at a rink.
- [x] Friends see who is online, and when each was last on (the owner, 2026-12-22). The friends list puts who is on now first, then the most recent. Tapping a friend opens their card, with their profile and a visit to their pond. "On, with a switch" (chosen from options): adults are shown to friends from the start and told so once, with a switch to hide it; under 18 it starts off. It never says where anyone is.
- [x] The skater's own 3-D skater is on their pond on Home, in place of the drawn figure, and friends can visit (the owner, 2026-12-22).
- [x] The look of friends online, the pond, the wardrobe and chat in `design/friends-pond-chat.jpg`, and the ten sets with their levels (2 to 25) in `design/wardrobe-sets.jpg` (the owner, 2026-12-22: "Approve both"). Built in this order: the pond, friends online, the card and visiting; then the wardrobe; then club channels and messages.
- [x] Friends can message each other (the owner, 2026-12-22, chosen from options: "Friends only"). Both must have accepted. Adults and under-18s can't direct message each other. Block and Report on every message. This replaces "No messages between friends for now". *(Changed 2026-12-24: adult clubmates too, below.)*
- [x] Adult clubmates can message each other (the owner, 2026-12-24, chosen from options: "Adults in my club"): two people in the same club, both 18 or over, without being friends first. Under 18 stays friends only, and never with an adult. Anyone can turn it off for themselves, and a block stops it. Built on `club-members` (`0079`), live since 2026-12-25.
- [x] Messages higher on Home, right under your level and blade time, and it opens Messages, not a channel (the owner, 2026-12-24). On Messages, a Club members button: a list, and a card for each person with their picture, name and Direct message; the picture opens their profile. Built on `club-members`, live since 2026-12-25.
- [x] Visitors to a pond leave stickers, and that is all. Keep it simple.
- [ ] Sticker packs with different themes and colors, unlocked by reaching certain levels. *(Checked 2026-12-23: not built.)*
- [ ] Tracings as stickers: a figure eight, a three-turn, a heart, a star, a spiral, laid on the ice like marks a blade left. They give the look of etching into the pond with nothing to check, because every tracing is one we drew. (The agent's idea; the owner left adding it to the agent, 2026-11-16.) *(Checked 2026-12-23: not built.)*
- [x] Sharing with everyone that you are at a rink is for accounts of 18 and over only. A skater under 18 does not have that choice.
- [x] So signing up asks one thing about age: 14 to 17, or 18 and over. *(Replaced. Three choices since 2026-12-23: Under 13, 13 to 17, or 18 or older.)*
- [x] Sharing with chosen people, the way Apple's Find My works: two skaters each approve sharing rink visits with the other, and then each can see when the other is at a rink. Every skater can use this, at any age.
- [x] Approved sharing always works both ways: you see a skater at a rink only if they see you (the owner, 2026-11-16).
- [x] A skater who is sharing with everyone sees the others who are sharing with everyone at every rink, not only at the rink they are at (the owner, 2026-11-16; the agent had suggested their own rink only).
- [x] Being friends does not share anything by itself. Sharing rink visits is a second yes, given person by person, on top of being friends.
- [x] The approval stays on between visits, so there is nothing to decide each time. Every check-in shows who will see it, with one tap for "just me this time".
- [x] Either skater can end the sharing at any moment, and the other is not told.
- [x] Friends you have not approved show as online or away only, with no rink.
- [x] A skater under 18 does not see the skaters who share with everyone, just as they are not shown to them.
- [x] The difference from Find My: it is only about rinks, the one a skater is at now or the ones nearby. It never shares where someone is through the rest of the day. That is what this plan avoids.

### More tools

The owner said yes to all sixteen of these on 2026-11-16. They were the agent's ideas.

At the rink:

- [ ] Say it, don't type it. Step off the ice and say "waltz jump, eight out of ten, sit spin three stars". The AI fills in the session log for you to confirm. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [x] The music room. Keep your program music, mark where each element falls, slow it down to practise a section, and count clean run-throughs.
- [x] The punch card. Track the passes and punch cards you have bought at each rink, and be told when one is nearly used up or about to run out. Built 2026-12-13 on branch `punch-warmup` (not merged yet): a Punch cards and passes card on Practice, with a note at 1 or 2 punches left or within 7 days of the last day, and "Used one punch" offered after a session at that rink; saved to the account (0040). Notes are in the app only, no lock-screen alert.
- [ ] Rink guides. A page for each rink: parking, rental skates, the pro shop, lockers, and the rules for freestyle and music. Kept up to date the same way as schedules, by a suggestion that someone else confirms. *(Checked 2026-12-23: not built.)*
- [x] Warm-up and cool-down. A short timed routine to follow off the ice before stepping on and after stepping off. Built 2026-12-13 on branch `punch-warmup` (not merged yet): its own page linked from Practice, four built-in routines (5 to 8 minutes), a step timer, routines of your own from a fixed list of moves and seconds, and the routines finished saved to the account by day (0040).

Planning:

- [ ] Plan my week. Give it your free time, your budget, and your goals, and it picks the sessions for the week, favouring the ones skaters report as quiet. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [ ] The trip finder. Going somewhere? See the rinks near where you will be, with their sessions on your dates, and the stamps you could earn. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [x] The program builder's score. As you lay a program out, see what its elements add up to in base value, so you can weigh one layout against another. Built 2026-12-06 in the program planner: the BASE column of ISU Communication 2786 (2026-27), only for elements that match it plainly.
- [ ] The competition and test board. Local competitions and test sessions with their entry deadlines, a reminder before each, and a packing list. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**

Looking after yourself and your skates:

- [x] The skate bench. A record for each pair: sharpenings and who did them, the hollow you asked for, when the boots were heat-moulded or punched out, and notes on fit. Sharpenings, who did them and the hollow built 2026-12-09 in My skates. Boot work (heat-moulded or punched out, which boot, the day, who did it) and notes on fit built 2026-12-12 on the branch `bench-extras`, not merged: it needs `0037_bench_extras.sql` in both projects first.
- [x] Aches and rest. Note a sore spot after a session with two taps. If the same one keeps coming up, the app says so and suggests showing your coach, and a planned rest keeps your week whole. **Built on branch `aches` (2026-12-12), on the phone only; not merged.**

People:

- [ ] The coach board. Coaches at each rink who are taking new skaters, what they teach, and their open lesson times. A skater asks for a time and the coach says yes or no. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [ ] Cheers. One tap to cheer a friend's milestone: a first clean jump, a new level, a hundredth hour. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [ ] Postcards. Earn a postcard at each rink you visit and send it to a friend's pond, where it sits on a shelf. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
- [ ] Lodge hosts. An experienced skater who offers to welcome newcomers at their rink wears a host mark on the map. A newcomer can see who to say hello to. *(Checked 2026-12-23: not built.)*
- [ ] The show board. For a club's ice show or event: sign up, see your group and rehearsal times, and take a volunteer shift. *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**

Build these three first (the agent's pick): say it, don't type it; plan my week; and the coach board.

### Refinements learned from other apps

From the study of 44 figure skating apps (2026-11-20). The owner left the call to the agent: add, fold in, or ignore, including ignoring all of them. The agent had three reviewers judge each candidate from different angles (the skater, a strict editor, and safety and honesty) and went with where at least two agreed. None of these is a new tool. Each sharpens something already decided.

- [ ] The practice log's outcomes grow from landed or missed to: landed, two-footed, stepped out, under-rotated, popped, fell (as in Inside Edge and IceNote). The same fixed list is used when saying it instead of typing, in a jump card's common mistakes, and as the skater's own label on a Jump Lab clip. Jump Lab never sets "under-rotated" itself: the tests missed by 0.65 of a turn on average, too far off for that call. *(Checked 2026-12-23: partly built. Six outcomes in the log and Jump Lab (practice/log.js). Not tied to the cards' common mistakes, and no saying it.)*
- [ ] Tonight's plan becomes a real list: the skills for the session, each with an optional target (for example 6 of 10 landed), set before skating and ticked off on the kiss and cry when the session is saved. Coach homework arrives as lines in it, and jump cards add to it. *(Checked 2026-12-23: partly built. Plan with targets, ticked when saved (practice/log.js). Homework stays in its own card, and skill cards can't add to the plan.)*
- [ ] The download of everything held about a skater includes the practice log as a spreadsheet file, as MySkate already does. Cells that start with =, +, - or @ are made safe, so an opened file cannot run a formula. *(Checked 2026-12-23: partly built. The safe spreadsheet is a separate button on Practice; "Download everything" (account.js) is one JSON file without it.)*
- [x] The practice log and Jump Lab work without an account, with everything kept on the phone, the way MySkate works today. Signing up moves the log into the account through the same cleaning as a restored backup. Nothing logged before signing up earns experience points, stamps, or badges, because the server could not check it. Nothing social, no map, and no club works without an account.
- [x] The skate bench counts hours on each pair from the log since its last sharpening, and gives one reminder at a number of hours the skater sets (five apps have this).
- [ ] Every skill card shows "learn first" and "next" links to other skills, drafted and then approved by a coach like the tips, with the line that the order is a guide and to follow your own coach (as in SkatePath). *(Checked 2026-12-23: not built.)*
- [x] Skill and level lists are stored as data with a federation field (a group since 2026-12-24: the name came off the labels, below). Only Learn to Skate USA is filled in, so another federation can be added later without a rewrite.
- [x] The streak is counted in weeks: a weekly goal ring the skater sets (for example 3 sessions), where off-ice training and planned rest count. A rest week, a sore week, or a week the rink cancelled uses a freeze by itself instead of breaking the streak. The server works it out.
- [x] The coach sees only the lines and notes the skater turns on for them. Unlinking ends the coach's access at once in the database rules, and the skater keeps everything, including the coach's cue cards and homework.
- [x] A plan can be printed or saved as a sheet made on the phone, to hand to a coach who has not joined. It holds skills and targets only, never a rink, session, or time. There is no public link.
- [x] Each picked session has an "add to my calendar" button, and each rink guide a "directions" link that opens the phone's own maps app with the rink's address. The app never reads or sends the skater's position for this.
- [x] The music room has a countdown before the music starts, so the skater can put the phone on the boards and get into position (as in SkateLoops).
- [ ] A skater can add the official call for their own jump from a competition protocol (clean, under-rotated, downgraded, an edge call) to a clip of that jump, as a known answer for Jump Lab. Taken from IceReel, which puts official scores on competition video; the replay itself is left to IceReel. *(Checked 2026-12-23: not built.)*
- [x] Jump Lab does not have to hide the skater behind a skeleton or wireframe. Replays, the side-by-side with a card, and saved pictures can show the real skater, with the skeleton drawn over them or toggled off (the owner, 2026-11-20). A skater may also send the video to their own coach (see "Send a jump to your coach").
- [x] ~~A milestone card can be saved as a picture: a frame of the skater or the skeleton, the jump's name, the date, and only measurements that passed the clip check, shown as ranges and marked "measured by a phone, not judged". No rink, time, or username unless the skater turns the username on. Never the video.~~ Changed by the owner on 2026-11-29, below. *(Replaced. Struck out in the line itself.)*
- [x] **A first is celebrated, and remembered** (the owner, 2026-11-29: "When the user finally completes a skill, it needs to be celebrated and have all these stats to remember it by... look back to years later to see when and what built up to that achievement. We do not want to take that away."). The milestone card has the date and time, the rink it happened at, the achievement stamps earned, and a celebration animation for a job well done. For any skill, not only jumps: a first landed jump in Jump Lab or the practice log, and a skill reaching "Solid" in the practice log. It shows what built up to it (how many sessions and tries, since when). These are on by default; the skater can still leave a line off a picture they are about to share. Measurements stay ranges marked "measured by a phone, not judged". This replaces "no rink, time, or username unless turned on" above, and the same words in `BUILD.md` phase 2.
- [x] The celebration's look is approved (the owner, 2026-11-29, from pictures on a simulated iPhone: "Approve and ship"): the navy card with the gold border, "FIRST LANDED" or "NOW SOLID", the jump replaying as a skeleton or a gold star burst, round gold stamps, confetti, and saving as a picture or a short video.
- [x] The celebration fills the screen (the owner, 2026-11-29: the card showed "nothing on top of screen and bottom of screen"; "Either show the background like it is liquid glass effect or make the card the full screen"). Both were done: on screen, the celebration covers the whole screen in a liquid-glass background (navy, glowing lights in gold, ice blue and red, the page blurred through it), with Safari's own bars turned navy; the saved picture and video are shaped like the phone's screen, with the card on a frosted glass panel over the same glowing background, so in Photos they fill the screen. Approved by the owner from the simulator pictures (2026-11-29: "Approve and ship").

### Music

The owner said yes on 2026-11-20, after the agent checked Apple Music's and Spotify's rules (details in `LOG.md`).

- [x] The music room plays only the skater's own file: the program cut they or their coach already have, loaded from their phone. No Apple Music and no Spotify. Drawn 2026-12-11 (the owner: "Draw the music room"): `design/music-room.html`. Approved as drawn the same day (the owner: "I like it" ... "just go with what we have and approve the music room drawing"; then "lets ignore my suggestion in the last message"; and "Lets approve the music room that you asked to approve or not before I mentioned the music player integration", the question whose answer was "Approve, build it"), with the drawing's three additions: a big "now and next" screen while the music plays, for whoever is at the boards; "Start with just the music", for a program marked before its path is planned; and "Mostly" and "Stopped partway" beside "Clean" after a run-through.
- [x] The file stays on that phone. It is never uploaded to our server, never passed to another skater, and never hosted by us.
- [x] The countdown, element marks, section repeats, and run-through counts all work on that file.
- [x] Run-throughs are put together across phones, not replaced (the owner, 2026-12-12: "Yes, push it", to the question that named this). It changes the rule "a program changed on two phones keeps the later change whole" for run-throughs only. Counting a run doesn't change the program's time, and each sync keeps, for each day, the larger count of each kind from either copy. So counts made at the rink with no signal survive a newer plan made elsewhere, and never make the phone's older plan win. Two phones counting on the same day keep the larger of the two. The rest of a program still keeps the later change whole.
- [x] The music room asks the browser to keep its storage (Safari can delete a site's stored files after seven days without a tap), shows when a file is missing, and makes loading it again one tap.
- [x] The countdown starts from a tap on "Start", because iPhones only play sound after a tap.
- [ ] A short note says the skater is responsible for their music being cleared for where they skate it. U.S. Figure Skating covers cleared songs at its sanctioned events, and ClicknClear sells licences for edited mixes. *(Checked 2026-12-23: not built.)*

### Security

- [x] The rules in `SECURITY.md` are the project's security rules, set before any building (adopted 2026-11-16; the owner left the decision to the agent, who adopted them). Every feature is planned and built to them.
- [x] Before any code for a feature, its plan answers one question: "What could a stranger do with this?"
- [x] Block and report, the details (the owner, 2026-11-30, chosen from options). A report is one of four reasons (seems under 13, unkind or bullying, pretending to be someone, something else) plus an optional short note only the owner reads. On the owner's review page, every report shows from the first one, with accounts reported by 3 or more different skaters at the top; the owner sees how many different skaters reported and why, never who. Closing an account pauses it at once (nothing in it works, and the owner can reopen it); unless reopened, it is deleted after 30 days. "Seems under 13" deletes at once.
- [x] The look of block and report (the owner approved the drawing, 2026-11-30, `design/block-report.html`): a ⋯ button on every avatar opening a sheet with Block and Report; the report sheet with the four reasons, the note and "Block them too" ticked; one "Thanks for telling us" answer every time; Blocked accounts with Unblock on the account page; the paused-account screen with Delete my account; the owner's review page with 3 or more skaters at the top, Pause, Dismiss, Delete now for under 13, Reopen, and "What you did". *(Checked 2027-01-01: the button is on the club lists that lacked it.)*
- [x] Ages (the owner, 2026-11-30: "We also should be okay with allowing users 14 and under to use the application", then chose from options): accounts from 13, in place of 14. Under 13, no account, because COPPA needs a parent's provable consent before collecting anything personal from a child under 13 (read on the FTC's COPPA FAQ, 2026-11-30); anyone may use the parts that need no account (rinks, Jump Lab, the practice log), which keep everything on the phone. The age is asked neutrally, as the FTC's FAQ asks: month and year of birth typed freely, before the email, with nothing saying beforehand who it's for. Only the band (13 to 17, or 18 and over) and the month the skater turns 18 are kept. *(Replaced. The same ages, asked as three choices with no birth month, since 2026-12-23.)*
- [x] No birth month or year, asked or kept (the owner, 2026-12-23: "you mentioned that we should remove having the skater add their birth month and year? I like that actually, we do not need to have this information at all so we can remove that part."). It replaces the birth date, and the month a skater turns 18, in the line above. Only the age group is kept: 13 to 17, or 18 and over (`0063`, live 2026-12-23). It is asked as "How old are you?" with three answers, Under 13, 13 to 17, and 18 or older (the agent's pick, with the owner's yes to it, 2026-12-23: "Yes, merge here").

### Clubs

- [x] Clubs have accounts and devices sync.
- [x] A coach view: assign homework and see students' progress.
- [ ] The look of clubs and coaches (the owner approved the drawing, 2026-11-30, `design/clubs.html`): the club page with members and roles, ⋯ for profile, Block and Report, and invites as a skater or a coach; an invite as a code and QR, once, for 7 days; the coach's lesson card from turned-on lines; homework (a skill, a target, a week) and a cue card (picks or the coach's words, 80 characters); the student's cue card and homework lines in tonight's plan with +15 XP; "What my coach sees" switches, all off at first, and Unlink. *(Checked 2026-12-23: partly built. Built (js/club.js, coach.js), but homework is its own card, not a line in tonight's plan.)*
- [ ] Clubs and coaches, the details (the owner, 2026-11-30, chosen from options): a coach sees the lines a student turned on, day by day, at every age (the next day; never a rink, start time or session). Cue cards are the coach's own words, at most 3 cues of 80 characters, through the blocked-word check, kept in the club's history and reportable by the skater, with picks from a list offered too. Anyone a club admin invites may be a coach or an admin, at any age. Homework is skills and targets from the skill list with a due week, arriving as lines in the skater's plan and worth extra XP when done. *(Checked 2026-12-23: partly built. Built (0015, 0019), but homework is not a line in tonight's plan.)*
- [x] Each club has one **Club President** (the owner, 2026-12-22: "They should not be application admin as that is for me. But the one person should be club president", then "President only" over officers or several presidents). A club can start with one person. Whoever asks for a club is its president once the owner approves it. The president can hand the club to another member. Changed later the same day: there is an executive board beside the president (below). This replaces "club admin" everywhere in the app; older entries here still say admin.
- [x] Channels in UW Figure Skating work from the first member (the owner, 2026-12-22: "This rule needs to be different for UW Figure Skating because some skaters could potentially be running start. But most if not all skaters are 17 years old and older."). Built as a switch only the owner has, for each club. Every other club still needs four members.
- [x] Channels like Slack (the owner, 2026-12-22): "Anyone within the club should be able to create a channel." The president and "executive board members" can also make **locked channels**, "only seen by those that were invited", so everyone sees the list of open channels and a locked one shows only to the people in it.
- [x] Titles, not a "Board" tag (the owner, 2026-12-22): a member shows "a title that user actually has within the club". The president gives it, and only after someone has joined, so nobody can join claiming to be on the board.
- [x] A way to invite a whole club at once (the owner, 2026-12-22: "UWFS has around 52 accounts and adding them one by one would be very tedious"). Approved with the drawing the same day ("Yes, build it"): one join link and QR the president posts where the club already talks, for a set number of days and people, that can be turned off. People ask to join, and the president lets them in all at once or one by one. Everyone joins as a skater. It depends on sign-ups being open, which they are not (checked on the live site, 2026-12-22).
- [x] Anyone can start a club and set it up themselves, in a few clicks, without the owner approving each one (the owner, 2026-12-22: "there should be more automation in this process that users can create clubs and set everything up themselves in just a few clicks"). Drawn in `design/start-a-club.jpg`, approved the same day ("Yes, build it"): the robot check, a new club for adults only until the owner checks it, Pause, and a club started by someone under 18 opening only once checked. How it works: `CLUBS.md`.
- [x] "Here for a club?" on step 1 of the first-day setup, for someone signed out, with Start a club and I have a code: version A of `design/first-day-club.jpg` (the owner, 2026-12-22: "Build A").
- [x] Fundraisers (the owner, 2026-12-23): a sign-up page with its times, where skaters in the club "type in their name to fill in the time slot". The executive board and the president can create one "and promote it on a channel".
- [x] Volunteer hours (the owner, 2026-12-23): the competition team has a number of hours to reach in each of the Autumn, Winter and Spring quarters. A skater sees the hours and minutes served and left. "So the numbers are not made up", the board or the president approves them.
- [x] A club calendar (the owner, 2026-12-23): only the president adds, removes and edits; everyone in the club sees it, and can set a reminder for a date. Its kinds, from the owner's own calendar: Fundraisers, Team bonding, Registration deadlines, Collegiate, Team practice, Competitions, Other.
- [x] Calendar in the menu for anyone in a club (the owner, 2026-12-29: "add Calendar to the menu"): in the side menu on a computer and the All menu on a phone or tablet, right after Club. Built on `club-calendar`, live since 2026-12-29.
- [x] Home sits at the top of the All menu, beside the graduation cap (the owner, 2027-01-01: "we can move home button to the bar with the other buttons like next to the graduation cap button"), so The lodge is two rows of four for someone in a club. Built on `device-check`, live since 2027-01-01.
- [x] Calendar has its own picture in the All menu (the owner, 2027-01-01: "the calendar button and the ice button are the same which can be confusing"): a coral top and days in colors, as on the club's calendar. Ice keeps its blue one with the snowflake. Built on `device-check`, live since 2027-01-01.
- [x] Team clothing orders (the owner, 2026-12-23): a deadline the "team purchaser" can extend; clothes with pictures, sizes and prices, one page for women and one for men; then the purchaser's own words, usually asking people to pay the club's treasury account.
- [x] The club calendar works like Google Calendar and is on Home (the owner, 2026-12-29: "our own version of calendar into the skate-lodge application. Right now the team uses google calendar and will need it to be similar so there is not a learning curve and be able to apply colors and dates", "placed on home page", "strictly managed by the club president"). Drawn in `design/club-calendar.jpg`, The owner liked the first drawing ("it looks great", 2026-12-29). Their screenshot then showed that the team's calendar is a Google Sheet, so the drawing was changed to its soft colors, its key and its busy days. The owner said "Build it" to the changed one the same day. **Built 2026-12-29** on the branch `club-calendar` (`0101`), live the same day.
  - Its details, from the drawing the owner said "Build it" to (the Week view was in it only as a button): on Home it sits under your level, blades and messages, and takes the place of "Coming up", with your own ice listed beside it. Month, Week and Schedule. An event can end at a time, repeat every week until a date, and have one of 12 colors; without one it takes its kind's color. The seven kinds take the colors of the team's sheet, a little clearer where two were alike, with dark words on them. Members can hide kinds for themselves.
- [x] The club's calendar on a phone's own calendar (the owner, 2026-12-23: "Yes, live link"): a private link for each member that their calendar follows, and a button to add one date by itself.
- [x] Reminders on time (the owner, 2026-12-23: "Yes, build it"): the database's own timer rings the site every 5 minutes when a reminder is due, in place of GitHub's, which started hours late (`0062`, live 2026-12-23; a real alert not seen yet).
- [x] Club life, the details (live since 2026-12-23; the agent's, approved by the owner 2026-12-23: "Yes, build it"; `design/club-life.jpg`, `TEAM.md`): orders made in Skate Lodge in place of a Google Form; "Executive board" and "Team purchaser" as ticks the president gives, since a title is only words; nobody approves their own hours; fundraisers and order deadlines appear on the calendar by themselves; a skater can send in other volunteering for approval; under 18, a slot shows the username, not a typed name; Skate Lodge never takes money.
- [x] Names inside a club (live 2026-12-23, `0064`; the owner, 2026-12-23: "we have to use our names in the club to be able to identify who is who"). The details are the agent's, drawn in `design/club-names.jpg`; the owner said to build it with "only first names shown for members under 18" ("Yes, those first"): asking to join has one new box, "Your name for this club", which has to be filled in. The name shows first, with the username small beside it, in Members, Asked to join, the club's channels, fundraiser times, volunteer hours, orders and who came. It never shows on a profile, a pond, the rink map, in direct messages or friend requests, to another club, or on a lock screen. A member can change their own, and the club's history shows it. Under 18, the whole club sees the first name and only the president and the executive board see all of it. Leaving the club deletes the club's copy. Members from before are asked for theirs the next time they open the club. Usernames stay as they are: strangers can see those, so they are still not a real name. When it is built, the "no real name" lines in `SECURITY.md` section 1 and in `privacy.html` change to match.
- [x] Skaters who share a name are told apart (the owner, 2026-12-30: "some skaters share the same name in the club and even have the same first letter of last name"). A first name stands alone only when nobody else in the club has it. Otherwise it's the whole name, never an initial, and the username too when the whole name is shared or when only the first name may be shown (under 18). Nobody is told more than before: the club already sees an adult's whole name and everyone's username. On Competition ready, the leaderboard, the board's page, the history, Messages and everywhere else in the club. *(Built 2026-12-30 on `practice-goal`; not live yet.)*
- [x] Hours on Home and a finish line (the owner, 2026-12-23): volunteer hours and other things a member wants "at first glance" live on Home, on a phone and a computer; "a line or something that allows the skater to see how many hours left until the volunteer requirement is reached"; reaching it gives "animations and another achievement and xp"; the line is "set by executive board members or president only and not by the skater themselves" (today only the president can). Drawn in `design/home-hours.jpg`, then redrawn in the new look in `design/new-look-mix-hours.jpg`. **The owner said "Yes, build it" the same day.** The agent's, drawn and said yes to with the rest: 150 XP and a trophy once each quarter, only for a requirement of 2 hours or more in a club that already counts for XP, so nobody can start a club, set one minute and collect. *(Built 2026-12-23, `0068_finish_line.sql`; live the same night.)*
- [x] Members can show their own photo in their club instead of their skater, "so everyone can better recognize each other" (the owner, 2026-12-26: "okay because club members are in a shared space", with reporting). Drawn in `design/club-photos.jpg`; the owner asked for it to be built the same day. Only people in the club see it; friends, ponds, the rink map and boards outside the club keep the skater. This changes "never a photo" on profiles, inside a club only. It uses the same switch and the same law steps as photos in channels (`MESSAGES.md`), which wait for the owner. **Only accounts of 18 and over can add one** (the owner, 2026-12-26: "yes I like the idea of only 18 and older can upload a photo"); someone of 13 to 17 keeps their skater. *(Built 2026-12-26, `0091`, and switched off until the owner has read the law steps in `MESSAGES.md`; not live yet.)*
- [x] Only accounts of 18 and over can add a picture in a club (the owner, 2026-12-26: "only 18 and above ages for club members too are the only ones able to upload a photo"): a photo in a channel, as well as their own. The agent applied the same rule to a team order's pictures and the club's logo. Everyone in the club still sees them. *(Built 2026-12-26, `0092`, live the same day.)* The owner switched photos on the same day.
- [x] An executive board member's title on their own Home (the owner, 2026-12-26: "They were voted into the position and it is like an award", and easy to see when someone shows their Home screen). Drawn in `design/home-title.jpg`: a gold step under their skater's skates, on both tops and a computer. Only the president and people on the executive board have one, and it goes when the position does. The owner, the same day: the title's tag "still need[s] more work with a redesign". Three new ones are drawn in `design/title-awards.jpg` (A a trophy base, B a prize ribbon, C a medal with their year), in place of the gold step. The owner didn't like those either ("takes too much space now on the skaters ice") and likes the gold tag more, moved off the ice. Drawn in two places in `design/title-spots.jpg`: 1 under the words on the left, 2 a gold bar between the picture and the cards. **The owner picked 2** ("i like option 2 as well") and asked for it to be built. The board page keeps its steps of ice. *(Built 2026-12-26, `0091`, live the same day; not live yet.)*
- [x] The Title and jobs form looks "clunky" (the owner, 2026-12-26). Redrawn in `design/title-menu.jpg`: a picture for each position, a small face on the ones someone has, then its jobs as switches. The owner asked for it to be built the same day. It names whichever club it's in. *(Built 2026-12-26, `0091`, live the same day; not live yet.)*
- [x] Photos in a chat (the owner, 2026-12-26): the preview shows the whole picture and stays small until it's tapped; an opened photo is as large as the screen allows but never stretched past its own size ("looks too soft"), on liquid glass, never on near black, and an X at the top right or a swipe down goes back to the chat. Members delete their own photos and messages, never another member's. A deleted photo leaves one line ("glide_owl deleted a photo"); a deleted message leaves nothing. The window for placing your own photo stays, "that is a good idea". Built with `0093`. The agent's choices: the president can still delete what others wrote, and a deleted message can be reported for 14 days from the top of the chat
- [x] The executive board's positions (the owner, 2026-12-26): President, VP of Internal Affairs, VP of Operations, Treasurer, two Co-Fundraisers, Social Media Chair, Activities Chair, Recreational Team Chair. "The president will assign these positions in the application", once each person has joined. They are "voted in, each year": the titles stay, and the person, their year in school and their fun fact or favorite team memory change. *(2026-12-26: the president can give each position now, and picking one checks its jobs. The page that shows the board, each person's own card and the yearly change are drawn in `design/our-board.jpg`. The owner, 2026-12-26: both Co-Fundraisers belong on one level, and the hierarchy and choosing a year need to look better. Drawn again in `design/our-board-2.jpg`, which replaces the first drawing's board, computer view and year. The owner asked for all of these to be built the same day.)* *(Built 2026-12-26, `0091`, live the same day; not live yet.)*
- [x] Who runs a team order (the owner, 2026-12-26): the fundraiser or organizer, who is on the executive board, "should be able to edit things like this", such as taking off the order of someone who has left. Club members can't edit it, and "should not be able to see the create an order". If every member ever had such a button, it would send a request to the organizer instead. *(Members have never had the button. Taking an order off: `0090_take_off_order.sql`, built 2026-12-26, waits for the owner to run it.)*
- [x] An animal is only for who was there (the owner, 2026-12-26): "if a member leaves a club before an animal was earned, then no animal should be rewarded". One already earned stays theirs. *(It worked this way; a test holds it now.)*
- [x] A waltz jump counts as half a turn in Jump Lab once it's picked (the owner, 2026-12-26: "if waltz jump is known, should record 1/2 spins"). It says that comes from the jump picked, not the clip.
- [x] Lists changed on two devices are put together (sore spots, skates, punch cards, warm ups), and something taken off can come back if the other device changed that list too (the owner, 2026-12-26: "yes").
- [ ] Jump Lab learns to count a half turn from the clip itself (the owner, 2026-12-26: "yes"). It needs a few real waltz jump clips at 60 frames a second.
- [ ] A page with the team, "name, title, and picture on some sort of tree but make it figure skating themed" (the owner, 2026-12-23, who asked who should be on it). The agent's answer, drawn in `design/our-team.jpg` and **waiting for the owner's yes**: everyone, in three parts (president and executive board, competition team, everyone else), joined by lines carved in ice. The picture is each person's own skater, never a photo. First names only under 18. It needs names inside a club first. *(Checked 2026-12-23: not built.)*
- [ ] A statistics page for the owner's account only (the owner, 2026-12-23: "a complete statistical dashboard as admin", with people using it now and people who looked without an account). Drawn in `design/owner-numbers.jpg`, **waiting for the owner's yes**. Counts only, never who. Visitors without an account are counted by the site itself, with no outside service: the phone says "new" or "back again" and nothing else. *(Checked 2026-12-23: not built.)*
- [x] Joining with a code no longer skips the first-day setup (live 2026-12-23; the owner, 2026-12-23: "Yes, those first"). It counted as shown the moment it opened, so whoever tapped "I have a code" never saw it again. The three steps (rinks, skates, tonight's skills) come right after asking to join, each with Skip.
- [x] Visitors without an account are counted, so launch day is in the numbers (live 2026-12-23, `0064`; the owner, 2026-12-23: "Yes, those first"). Counts only: the device says "new" or "back again" and nothing about who. The page that shows them comes later (above).
- [x] Every skill in the owner's Learn to Skate USA Skater record book, with mistakes in today's lists corrected (the owner, 2026-12-23). **The three lists we have were corrected the same day** (the owner: "Yes, both"; `0065`): Basic 46 skills, Adult 38, Free Skate 48. The other programs are still to come. The book is in the owner's `../resources` folder (21 photographed pages; they and the book stay out of this repository). Compared 2026-12-23, by reading every page: *(Checked 2026-12-23: partly built. The three lists are corrected (0065). The book's other programs (63 levels, 345 skills) are missing.)* **All of it is built 2026-12-24** (`0077`, live the same day): 14 programs, 82 levels, 477 skills, each with its own card.
  - **Basic 1 to 6 and Pre-Free Skate to Free Skate 6 were nearly right.** The forward inside open mohawk belongs in Basic 6, not Pre-Free Skate. Free Skate 1's bonus is a waltz jump, waltz jump sequence, and its first skill is perimeter stroking. Free Skate 6 calls the half loop in its combination an Euler. Small counts differ.
  - **Adult was missing eight skills:** falling and getting up, rocking horse and dip (Adult 1), two-foot turns in place (2), moving two-foot turns on a circle (3), backward half-swizzle pumps (4), forward swing rolls (5) and a beginning power pull (6). Adult 2's "Backward skating" is backward wiggles, and its first skill is stroking across the ice.
  - **Were not in the app at all until 2026-12-24:** 63 levels, 345 skills: Axel, Synchronized, Theatre on Ice, Ice Dance, Pairs, Artistry in Motion, Hockey and Power Skating, Speed, Special Olympics badges, Adaptive, and Snowplow Sam.
  - A skill that moves level keeps its id, so nobody's records change. The database keeps its own list of skills, so this needs a new script in both projects.
- [x] "You" is called Profile (the owner, 2026-12-23: "confusing and should be changed to Profile or something like that"). The card friends see, which was already called Profile, is Edit profile on your own menu.
- [x] A desktop layout for the whole site, beautiful on a computer and not a stretched phone page (the owner, 2026-12-22). The phone layout stays as it is. Drawn in `design/desktop/` (eight screens). The owner picked the side menu the same day ("Build, side menu"), with the new things the drawing brought: a search button, a week calendar on Ice, finding a chat or a member by name, a chart of the last eight weeks, replies beside the chat, and a welcome page.
- [x] A new club works at once, for adults only until the owner has checked it: members under 18, locked channels and photos wait for that one tap (the owner, 2026-12-22, "Yes, draw it").
- [x] Accounts open with the club's code, and no email is sent (the owner, 2026-12-22: "generate a 25 digit code and users enter in a field to join a club using the 25 digit code and then the club president approves or rejects", then "yes i like it" to a 10-character one, with what is lost by not checking emails spelled out). Sign-ups stay closed to anyone without a club's code or an invite. *(Added to, 2026-12-28: the next line.)*
- [x] An account needs no code (the owner, 2026-12-28: "Yes, no code needed", after someone was stopped at "Accounts open with your club's code"). Anyone 13 and over can make one after the robot check, at most 300 a day, and join a club at any time by its link or code. A club's code still works as before. After the account is made, they choose: join a club, or carry on without one (the owner, 2026-12-28). Built on `open-accounts` (`0099_open_accounts.sql`, `/start#me`); live since 2026-12-28. The plan is in `ACCOUNTS.md`.
- [ ] Getting back into an account never depends on a person answering an email (the owner, 2026-12-28: "having one created email to help users to reset their password is not realistic. What if I get 100,000 users asking me for a password reset?"). No support address for it. No domain and nothing paid (the owner, the same day: "I have no money as i am in school"). Recovery codes were planned and drawn at the owner's word ("Plan and draw them"); the skater needs nobody else, the codes go in their own password app, and the president, who should know they can, helps only when the codes are lost (the owner, the same day). Built the same day (next line).
- [x] Recovery codes (the owner, 2026-12-28: "Build it"): eight one-time codes, right after the username, kept in the skater's own password app. One changes a forgotten password, or replaces a lost authenticator, with nobody else needed. The president makes one code for a day only when they're lost, from "Help someone back in" above the members. Built (`0100`), live since 2026-12-28: `ACCOUNTS.md`, "Recovery codes". The email way (`EMAIL.md`) stays written and switched off, for when there is money for a domain.
- [x] A forgotten password is set through the database, not by email (the owner, 2026-12-22: "creating a gmail account is the odd part, cant we reset passwords and all that with the database"). How, chosen by the agent: the club's president, or the owner, makes a one-time code, and the person still needs their own authenticator.
- [x] The details of `design/club-channels.jpg` (the owner, 2026-12-22: "Yes, build it"):
  - Titles are up to 24 characters, checked for blocked words, with a few ready to tap. "President" only shows for the real president. "Can make locked channels" is its own tick beside the title.
  - The president isn't in a locked channel unless invited. Anyone in one can leave. Whoever made it, and anyone in it the president trusts with locked channels, can invite and remove.
  - Nothing in a locked channel can be forwarded. Whoever made an open channel, and the president, can delete it.
  - A post as the club alerts every member, shows as "Official", and is seen even by someone who blocked the president. The club's history keeps who really sent it.
  - Every club has # general, and today's Announcements becomes it.
  - An @ alerts only someone who can read that chat. A link shows its real address and asks before leaving the app, and nothing is fetched from it.
- [x] No separate Announcements channel (the owner, 2026-12-22: "we will want announcements to happen in general and not a seperate announcements channel"). Everyone posts in # general. The president, and only the president, can "tap a switch" to send a message as the club, with its short name and logo (for UW Figure Skating, "UWFS with UWFS logo"), or send as themself. This replaces the Announcements channel and "only admins write there".
- [x] A small bar of controls above the keyboard, "like slack": a photo, a bulleted list, @ someone to get their attention, and links (the owner, 2026-12-22).
- [ ] Photos in club channels (the owner, 2026-12-22): "let clubs be able to upload images freely", in "All club channels", open and locked. People may be in them. Not in direct messages. This replaces "Pictures or video of people are not in the plan" for club channels only. Built and live, switched off until the owner has read the law's steps in `MESSAGES.md`.
- [x] Locked channels follow each club's switch (the owner, 2026-12-22, over "four people if ages mix" and "adults only"): where the owner has turned it on, any two people can share one, an adult and someone under 18 included; every other club needs four people in the channel.
- [x] Chat in channels. Anyone in the club makes them (changed by the owner, 2026-12-22; it was club admins). Asked for again by the owner, 2026-12-22, "like what slack does or what discord does", with announcements.
- [x] Messages work "Just sign in, like Slack" (the owner, 2026-12-22, chosen from two options): no code to save, and every message is there on any phone. The app shows a chat only to the people in it; Skate Lodge's server holds the key, so it could read messages, and the app says so. This replaces the owner's answer earlier the same day, "No, only the people in it".
- [x] In every chat (the owner, 2026-12-22): a time on each message, and the weekday and date above the first message of each day, like Slack; reply in a thread; react to a message. The plan is in `MESSAGES.md`.
- [x] The chat's new look (the owner, 2026-12-26), after a picture the owner chose: no chat bubbles, words straight on the page with everyone at the left; smaller profile pictures; a smaller box to type in, with a smaller + and send button; "1 reply" under the message it answers; copying a message; and a date line like "Dec 26th" with a very thin line, only on days someone wrote. This replaces the weekday and date above.
- [x] Any emoji as a reaction (the owner, 2026-12-26): the six stay, and a 7th button opens the phone's own emoji keyboard. The emoji shows just below the message, never on its corner.
- [x] @ someone with their name, not their username (the owner, 2026-12-26: a username "would be hard to remember"). Live since 2026-12-27.
- [x] An alert on the phone for every message, in every channel someone is in and in direct messages (the owner, 2026-12-26: "We can not rely on people needing to check if there are messages", "I really want this app to be reliable"). Live since 2026-12-27, `0096`. The alert's words stay as chosen on 2026-12-02: never the message or a name.
- [x] Only messages in channels can be forwarded, never direct messages between two skaters (the owner, 2026-12-22).
- [x] Someone who joins a channel can read everything written before (the owner, 2026-12-22).
- [x] The look of messages in `design/messages.jpg` (the owner, 2026-12-22: "Yes but I would have a report button more in a discreet place"). Report and Block sit behind a small ⋯, away from replies and reactions.

- [x] Skaters who come to a club's event or fundraiser get a trophy and XP (the owner, 2026-12-23). The board ticks who came to a calendar event ("Board ticks who came"); at a fundraiser, the times the board already approves count. Every club, with nothing for the owner to approve ("what if 1500 clubs are created? That would be a lot of work for me").
- [x] A team order's pictures, items, prices and payment words are cleared 14 days after it closes, to save space, and a short record that it happened stays. Moving the closing date starts the 14 days again (the owner, 2026-12-23).

- [x] A check that marks whether a club member has sent their payment for a team order (the owner, 2026-12-23), beside who ordered what and in which size. Both drawings approved the same day ("Yes, build both"). Skate Lodge still never takes or holds money.

### The outfit editor

- [x] The owner's own clothing designs as clothes for the 3-D skater, and as unlocks (the owner, 2026-12-22): the ten crewneck and jogger sets in "UW Figure Skating Sweats Part Two" (in the owner's `resources/` folder; the file itself is never committed).
- [x] Every member of UW Figure Skating may wear all ten sets without unlocking them. Everyone else still unlocks them by level (the owner, 2026-12-23).
- [x] Everyone may wear the UW Figure Skating logo on the wardrobe's clothes, not only the club's members (the owner, 2026-12-22: "Everyone", chosen over members only). "Huskies", "Washington" and the block W are the University's trademarks and stay out until there is a written yes.

- [x] The outfit editor (the owner approved the drawing, `design/outfit.html`, and all three suggestions, 2026-12-01): "My skater" on your own profile, a tab for each piece (toque, jacket, pants, gloves, skates) plus skin and hair, and one set of 16 colours for every piece; 8 skin tones and 8 hair colours; Undo and Save. Every colour is free from the start; new pieces (a dress, a scarf, sparkly skates, leggings) come later with the dress studio, unlocked by levels. Saved on the server with the profile, which keeps only colours from the set, so friends see your skater on your profile and every skill card plays in your own colours on any phone you sign in on. With no account, the colours stay on the phone.

### Look and feel

- [x] A new look and a new way to move between pages (the owner, 2026-12-03): the three rows of page buttons at the top go. There are too many pages for a plain row of icons at the bottom, so it starts with brainstorming and drawings, and nothing is built until the owner picks one. This comes before the other work of 2026-12-03.
- [x] A complete redesign of every screen, not just the menu (the owner, 2026-12-03): there is so much on each screen that getting around feels like work. It should feel fun, easy and beautiful. Drawn first, screen by screen.
- [x] **The redesign is approved** (the owner, 2026-12-03: "Lets choose this redesign"). The approved drawings are:
  - `design/screens.html`: every screen;
  - `design/looks.html`: the home page, the one-day schedule, the bottom bar of four favourites plus "All", and the village;
  - `design/themes.html`: the themes and the Look page;
  - `design/icons-2.html`: the icons.

  The default icon is still to choose. The default theme is the chosen redesign's own look (the owner, 2026-12-03: "the one we chose just before is the default"); the agent reads that as Frost, which every screen was drawn in first.
- [x] A new default theme, and six new themes (the owner, 2026-12-05: "I like them all, can we add all of them and make aurora the defualt?", after saying Frost is "too plain or empty"). From `design/default-themes.html`: Aurora (the new default), Sunrise, Snow globe, Evergreen, Bold blocks, and Ice & berry. Frost and Cabin stay as choices. A skater picks one on the You page; it's kept on the phone only.
- [x] Frost is no longer a choice (the owner, 2026-12-06: "We also have frost in the theme options that I thought we replaced with aurora"). A phone that kept Frost gets Aurora.
- [x] Star ratings are five stars, each its own button (the owner, 2026-12-06: "instead of having 5 buttons that have the user rate somethign from 1 to 5 stars, can we have it so each star is a button?"). Tapping a star lights it and the ones before it; tapping the lit one you're on clears it. Used for "How it went" and for a target in tonight's plan.
- [x] Many more trophies (the owner, 2026-12-05: "We definitely need a lot more achievement trophies"). There are 26 today; MySkate had 29.
- [ ] More unlockables along the level road, each level showing what it unlocks (the owner, 2026-12-05, from an example of a shop where earned XP buys costumes for the skater). Both ways (the owner, chosen from options): some items unlock at a level or with a trophy, and others are bought with XP from a separate balance, so spending never lowers a level. Every item shows what it is and its price before it's chosen: no mystery packs, no money. Costumes are our own designs, not copies of famous programs. The items must be far more detailed than the first drawing, with glow and sparkle, so a skater wants one and works to unlock it (the owner, 2026-12-05: "it has glow and a desire to want the item"). A drawing comes first. Clothes to unlock in every kind: shirts, pants, dresses, gloves, scarves, hats and socks, with options for guys and for girls (the owner, 2026-12-05), shown in our own way rather than a store's, with a little more detail. The feeling to aim for is the owner's example picture (2026-12-05): one piece painted softly under a warm spotlight, sheer fabric, rhinestones, gold sparkles, on a dark warm card. The painted shop in `design/shop-ceremony.png` is approved (the owner, 2026-12-05: "Approve both"): a piece of the week under a spotlight, every piece under small spotlights with a guys' cut and a girls' cut, and a try-on on the skater. *(Checked 2026-12-23: partly built. Level road, colours and ten wardrobe sets by level. No XP balance or shop, no painted pieces, dresses, gloves, scarves or socks.)*
- [ ] The 3-D skater less blocky (the owner, 2026-12-05: "we will need the 3d character to not be so blocky"): smoother body and clothes, so costumes look good on it. A drawing comes first. The first try only smoothed the same shapes, and the owner said it "looks too similar as before" (2026-12-05): the body itself has to change, not just its finish. The third try (a skin over a skeleton) was "a big step back". The feeling to aim for, from the owner's own screen recording of another app: one smooth sculpted body with soft natural curves, a large head with a simple drawn face and blush, soft shading (the owner, 2026-12-05). Our own character, not a copy. Chosen the same day (the owner: "Yes, keep this one"): the fourth try, one blended body traced from soft shapes, with a big head, a simple drawn face and blush, a girls' build and a guys' build (`design/skater3.js`, drawn in `design/skater-round4.png`). Before it goes in the app, each outfit and pose has to be built once and kept, since building one takes about 2 seconds. *(Checked 2026-12-23: partly built. One body for everyone: no girls' and guys' builds.)*
- [ ] A player card (the owner, 2026-12-05, from an example skater card with bests, podiums and a skating trace). It shows the skater's own character, never a photo, with username, level, XP, streak, trophies, hours and Jump Lab bests, and never a rink, a time or anything about where the skater is. Changed the same day (the owner: "instead of it being a temporary link ... I would rather have it so that is another way to add friends and be able to track friends progress at anytime"): the card is a way to add a friend, by its QR code or the phone's share button (AirDrop on an iPhone, Quick Share on Android), and a friend's card stays on Friends to follow their progress any time. No list of sent cards and no Stop. Unfriend, Block and Report stay on every friend, as on every avatar. Opening someone's card sends them a friend request, which they accept, under the same rules as Friends today (the owner, 2026-12-05: "Yes, they accept"). *(Checked 2026-12-23: partly built. A friend's card shows skater, level, online and since (js/friends.js). No XP, streak, trophies, hours, Jump Lab bests, or sharing by AirDrop.)*
- [ ] Podiums and leaderboards that get skaters out on the ice and never discourage them (the owner, 2026-12-05: "I dont want discouraged skaters by looking at the success of other skaters ... encourages use of this application and to go skating"). A friends podium and a club podium, each with its own switch, off at first; skaters of 13 to 17 can be on a club podium once they switch it on. Chosen from options, all four: several podiums a week (most XP, most days on the ice, biggest step up from last week, most homework done), so different skaters win; your own podium, this week against your last three; a finisher medal for everyone who reaches their own weekly goal; and a group goal that friends or a club fill together, with a shared reward. A skater outside the top three sees a nudge, never a rank ("One more session gets you on the podium"). The podium pictures look like a real medal ceremony, dramatic, with lights and a crowd behind (the owner, 2026-12-05), framed wide enough that it doesn't feel too close or too flashy (the owner, the same day: "Pulled back"). The pulled-back ceremony in `design/shop-ceremony.png` is approved (the owner, 2026-12-05: "Approve both"). *(Checked 2026-12-23: not built.)*
- [ ] More team goals: objectives that friends or a club work toward together (the owner, 2026-12-05: "We really need to build more team building objetives, I love that idea"). Which ones, decided the same day (the owner: "The team challenge added is great"), each counting only totals, never who skated where or when, and never who is missing: *(Checked 2026-12-23: not built.)*
  - The relay: someone in the group skates every day this week, and the torch passes from day to day.
  - Everyone in: every member logs at least one session this week; the bar shows how many, not who is missing.
  - The skill quilt: each new skill anyone lands adds a patch to a quilt that hangs in the lodge.
  - Ice sculpture: the group's minutes on the ice carve a sculpture by the pond, a little more each day.
  - Buddy days: two friends each log a session on the same day, and both get a sticker.
  - Homework night: the club finishes its coaches' homework together, counted as one number.
  - Shared rewards: a club banner, a sculpture or quilt that stays in every member's village, and a team colour for costumes.
- [x] The weekly club challenge (the owner, 2026-12-25). Every member's XP counts toward one club goal for the week, everyone can see how far away the club is, and reaching it earns a prize only club challenges give. The more members who skate, the easier it gets, through a multiplier, "so that one or two skaters are not the only ones 'carrying' the club". It joins the team goals above and keeps their rule: only totals, never who is missing. The prize is a stuffed animal (the owner, 2026-12-25, from skating's own toy toss): your skater holds it on Home with two hands or one, lifts it up in the air and spins with it, and hugs it, and you choose which of the ones you have in the wardrobe. The lanterns, one for each skater this week, stay. Also decided the same day ("love this"): winning is a toy toss, stuffed animals raining onto the ice, and you pick yours up; a really big week wins a giant one that sits on your pond; friends who visit your pond see the one you hold; and a new animal each week, always shown before the week is won, for everyone who skated that week ("i like this ... that would be A LOT of animals to draw, but maybe will be okay"). *("Yes, build it", the owner, 2026-12-25: built, and live the same day. Drawn 2026-12-25 in `design/club-challenge.jpg`, `club-challenge-computer.jpg`, `club-challenge-toys.jpg` and a clip made by `design/club-challenge/clip.mjs`.)* The owner, later that day: the giant one shows on the pond of everyone who earned it, for friends too; the tossed animals tumble and lie about, never upright in rows; every animal is as cute and as fuzzy as the new pink octopus (`design/stuffed-animals.jpg`). The first week starts Monday, January 11, 2027, not December 28 (the owner, 2026-12-27; `0098`). The nine animals last until Sunday, March 14, 2027.
- [ ] The year on ice (the owner, 2026-12-25): nobody gets one until the end of 2027, and who a skater interacted with most is left out, for privacy (the owner, the same day). It's a report at the end of the year of everything a skater did, to celebrate and share, by text, social media or other ways. In it: accomplishments, XP, friends made, hours and minutes on the ice, skills learned, rinks visited, new skates, club challenges won, "and maybe even more". All on a card. *(Not built. Needs a drawing. The season sheet and the skater's saved records are the start of it.)*
- [x] The program planner, from MySkate's competition planner (the owner, 2026-12-05: "I like the idea of a timeline to plan and ice rink on screen to plan"). Two views of one program: a rink on screen to draw the program's path and place each jump, spin and step sequence; and a timeline of the music where each element sits at its time. For every kind of program: short program, free skate, exhibition, rhythm dance, free dance, and others. Like MySkate, it never claims an event's rules and plays no music itself (the music room does that).
  - The rink (the owner, 2026-12-05: "Yes, both"): it sits inside the page, and a button opens it over the whole screen, best held sideways.
  - Drawn 2026-12-06 (the owner: "Yes, draw it"): `design/program-planner.html`. Approved the same day ("Approve, build it") and built: `/programs`, linked from Practice. Times come from typed times and dragging until the music room exists. The path can be changed bit by bit, never only redrawn whole (the owner, 2026-12-06: "making one line and not allowing the user to change the line assumes the user knows exactly how the skate program will be performed before they plan and thats not possible"): carry it on from its end, redraw one part, give it a new beginning or ending, bend it by dragging its points, and clear it only with its own button.
  - A journal for each program instead of videos (the owner, 2026-12-06: "storing in browser storage is not a good idea as that is temporary and may disappear. So may be better to have a journal to ask the skater how it went and could be a diary entry"). After skating the program, the skater answers how it went and can write a diary entry. Drawn 2026-12-12 (the owner: "Draw the journal"): `design/program-journal.html`. Approved the same day ("Approve it"), with everything the drawing adds. Built and live 2026-12-12, all eight screens and the Journal look (LOG.md, 2026-12-12):
    - How it went: a face for the day (five of our own: Hard, Meh, Okay, Good, Great), and each element of the program marked Good, Shaky or Not today. All of it can be skipped.
    - The day's run-throughs from the music room, filled in by themselves.
    - A diary page of up to 2,000 characters, with four starting lines (What went well, What felt off, What I'll try next, What my coach said).
    - A note to next time, one short line, shown at the top of the music room and the planner's Rink tab before the program is skated again.
    - One page per program per day: writing again that day adds to the same page. The day is kept, never the time or the rink. Words only, no pictures or video.
    - Where it opens: a line under the music room's "How was that run-through?", a fourth tab (Journal) on each program in the planner, and Practice.
    - After saving, a line from the words of encouragement already chosen, and a short summary.
    - One element over time: its Good, Shaky and Not today days, page by page, and the lines the skater wrote that name it. No score or grade.
    - Kept in the account with the program, waiting on the phone when there is no signal. Private to the skater. Deleting a program deletes its journal.
    - The same journal in the Journal look: pages taped in, the skater's words in handwriting, the note to next time pinned on top.
- [x] Five more themes a skater can choose, from `design/ten-looks.html` (the owner, 2026-12-03: "we have to have them in there"): 2 the skater's journal, 4 the pixel game, 5 rink lines, 8 candy pastel and 10 neon night. The journal was built 2026-12-06; the other four (Pixel, Rink lines, Candy, Neon) on 2026-12-12 on the branch `small-fixes` (LOG.md, 2026-12-12), with `0035` so the account keeps them.
- [x] The journal theme is the owner's favourite: a school notebook or scrapbook with goals taped in. Faint class notes and a couple of doodles sit in the background, with words of encouragement in ink pen. Built 2026-12-06 from `design/journal.html` (the owner: "The subtle little things and sketches in that is what makes those themes well loved"): lined cream paper with a red margin, handwritten page names, the village taped in like a photo, Today's note on a pinned sticky note in ink, Your next ice in a dashed box, tilted pastel doors, a dark brown bar, and faint class notes and doodles behind Home and Practice; the rink screens keep plain paper. Not yet built from that drawing: the taped goal card with tick boxes, and the taped-in note after saving. Since 2026-12-24 its background is the pond in ink and watercolor in place of the faint notes and doodles (the owner's yes to `design/themes-places.jpg`); the handwriting, the sticky note and the taped cards stay.
- [ ] Words of encouragement for skaters, in our own words (the owner, 2026-12-03), so skating doesn't feel like work. They appear in three places (the owner, 2026-12-03: "All three places", as drawn in `design/journal.html`): *(Checked 2026-12-23: partly built. Note on Home and line after saving are built. The reminder an hour before starred ice isn't (api/push.js).)*
  - a note of the day on the home page;
  - a short line after saving a session;
  - a reminder an hour before ice the skater starred. It is off until the skater turns it on. Its words are fixed and never name the rink or the time, and it keeps quiet hours (9 PM to 7 AM) unless the skater asks for early reminders.
- [ ] The first 42 encouraging lines, in seven groups by when they show (the owner, 2026-12-03: "Yes, keep them"). They are listed in `design/journal.html`, with a picture in `design/journal-words.png`: *(Checked 2026-12-23: partly built. All 42 lines are written; two of the seven groups never show: before your ice, and test day.)*
  - any day, as the note of the day on Home;
  - before your ice, in the reminder;
  - after a tough session, when the skater picks one of the two low faces;
  - after a win;
  - test or competition day;
  - December;
  - coming back after a break.

  All the lines are written for Skate Lodge. Lines the owner found online were examples only, and none of their words are used. The lines say nothing about weight or looks, make no medical claims, and give no technique tips that could clash with a coach. Two parts are still suggestions, under Suggested, Look and feel: the two-week rule for December lines, and a way to mark a test day.
- [x] The "All" sheet's icons and background look more finished (the owner, 2026-12-03, after seeing slice 1 built: "I love the organization but that part still looks like it is in prototype phase"). The owner suggested a liquid glass effect and asked for other ideas too. It is drawn first (`design/all-sheet.html`), and nothing is built until the owner picks one.
  The owner picked a mix the same day: "group cards is an excellent way to make that menu much less busy, lets keep that idea and also combine the idea of liquid glass from option 1 and jelly candy from option 2". So each group sits on its own card made of liquid glass, and the icons are jelly candy. The mix is drawn as one look (`design/all-sheet-mix.html`) before it is built.
  After seeing the mix, the owner said yes to the sheet: "I like the stacked side by side". The layout is fluid, and it follows how many pages each group has: "where the skater customizes which buttons where they want to place them will decide if we have the side by side stacked for smaller groups or just the stack for large groups of buttons that the user selects, should be fluid." So a group of one or two pages is a half-width card, which pairs with the next small group; a group of three or more is a full-width card.
  The bottom bar keeps its glass but drops the candy pill: "that makes the button feel too crowded in that space. Need a more subtle indicator letting us know what page you are on actively. We want the screen to feel as big as possible without overcrowding." Quieter marks are drawn in `design/bar-quiet.html`.
  The owner picked the same day: "I like that idea of its own color, and the menu bar shrinks when scrolling and is big again to display the text for navigation when the user taps the menu bar to go somewhere else. It will both go to that destination and get bigger just in case the user went to the wrong menu and wants to choose the right menu so we do not leave the user feeling frustrated". So:
  - the bar is glass, and only the page you're on changes: its icon and name turn that page's own colour;
  - full size is the size the bar was before the redesign, because it shrinks while you scroll (the owner, the same day: "since we have a shrinking menu bar, we can make the menu bar the size it was before it shrinks");
  - the bar shrinks to its icons while you scroll down a page;
  - a tap on the small bar goes straight to that page, and the bar is full size again, with its names, on the page you arrive at;
  - the bar is also full size at the top of a page, and when you scroll back up.
- [ ] Navigation (the owner, 2026-12-03): the owner likes drawings A (five rooms) and B (four favourites and "All"), and C (the village home) if it is refined a lot. Every page has a home in a category by default, and each skater can move icons between the bottom bar and the menu. *(Checked 2026-12-23: partly built. No screen lets a skater choose the four in the bar.)*
- [x] The bottom bar answers at once (the owner, 2026-12-03, "Yes, all three", after noticing a short pause between taps):
  1. the phone keeps the app's own files and opens them straight away, fetching a new version in the background, so the app also opens with no signal;
  2. each page asks for the bar's code up front;
  3. the bar stays in place while the page changes.
  Part 1 changes the service worker, which used to cache nothing, so it gets its own security review.
  Built 2026-12-03 on `redesign`. The review was done and its findings fixed, including an off switch in `sw.js` and a deploy that refuses an out-of-date list. Not live yet.
- [ ] A short "set up your menu" step offered the first time a skater signs in, which they can skip and redo later in settings. *(Checked 2026-12-23: not built.)*
- [x] A new app logo for the Home Screen, and a choice of app icons in settings. Built and live 2026-12-11 (LOG.md, 2026-12-11).
- [x] Colour themes the skater chooses, which change the look of the whole app. The owner loved all three drawn looks (Frost, Cabin, Night ice, `design/looks.html`, 2026-12-03); each becomes a theme. Night ice, the one dark theme, was built 2026-12-06; Frost was later taken out (above). Night ice has a quiet starry sky behind everything (the owner, 2026-12-06).
- [ ] Rink themes (the owner, 2026-12-03): a theme in the colours of a rink the skater loves, five rinks to start: Kent Valley Ice Centre, Kraken Community Iceplex, Sno-King Ice Arena Renton, Everett Community Ice Rink and Tacoma Twin Rinks (the owner's pick, 2026-12-03). Colours only, never a rink's logo (our own look rule). *(Checked 2026-12-23: not built.)*
- [x] A theme for the University of Washington figure skating team (the owner, 2026-12-03): purple and gold, with a little sparkle where it fits. Made more purple and gold (the owner, 2026-12-06: "even more purple and gold colors. Most of our themes have different colored accents but the same white background"): a purple band with gold specks, a page from lavender to soft gold, cream cards with gold edges. Built 2026-12-06 as Purple & Gold, from `design/themes.html`, with twinkling gold sparkles over the village (still for Reduce Motion).
- [x] A Seattle theme (the owner, 2026-12-03): sea mint, evergreen, and the green-blue of plankton in salt water. Built 2026-12-06 from `design/themes.html`, with a mountain behind the village.
- [x] The app icon (the owner, 2026-12-03): the lodge and the S traced on the ice combined into one mark, keeping the dot beside the S. The roof-and-trace and plain-skate ideas are dropped.
- [x] App icon choices (the owner, 2026-12-03, from `design/icons.html`): keep working on 1 (the roof is the S's top), 6 (with the circle made the shape of an ice rink), 7 (chimney smoke curls into the S: homey and cozy) and 8 (a bold S with snow on top). Each comes in the Night ice and Seattle colourways (purple and cream belong to the UWFS icon only, the owner, 2026-12-03).
- [x] The UW Figure Skating (UWFS) logo is one of the app icon choices. The owner says they have full rights to use it (2026-12-03). The original is `design/uwfs-logo.jpeg`, from the owner's `resources/` folder. It is used as the vector redrawing `design/uwfs-logo.svg`, so it stays sharp (the owner asked, 2026-12-03, and approved the redrawing the same day).
- [x] The app icon choices are built (the owner, 2026-12-11: "yes", after asking what happened to them: approved 2026-12-03 as the redesign's last slice, never built). The default is icon 7, the chimney smoke curling into the S, in Night ice (the owner's pick, 2026-12-11). Built and live 2026-12-11: the choice is in Look on You (LOG.md, 2026-12-11).
- [x] Where the app first tells a skater to add Skate Lodge to the Home Screen, it also says which icon they'll get and what to do to change it later (the owner, 2026-12-11: "mention this to the user when first telling them about adding the app to the homescreen and what to do to change the icon"). Built and live 2026-12-11: the alerts note and the Home Screen card on You both say it, and so does Look (LOG.md, 2026-12-11).
- [x] The Home Screen steps on You fit both kinds of Safari: newer ones keep Share in the menu at the left of the address bar, and Add to Home Screen under View More (the owner, 2026-12-11: "Yes, update it"). The alerts note points to the steps instead of keeping its own copy. Built and live 2026-12-11 (LOG.md, 2026-12-11).
- [x] Animation wherever it helps, including the small things.
- [x] The passport moves slightly as the phone tilts. Changed 2026-12-22: no button may ask about tilting (see the next line). *(Replaced. Since 2026-12-22 a finger tilts it, and nothing asks about tilting.)*
- [x] The passport's animation is improved, and there is no button asking to tilt the phone (the owner, 2026-12-22: "Passport needs improved animation and there shouldn't be a button that asks if you want to tilt the phone to move the passport"). Look approved the same day ("Yes, build it"), and built and live 2026-12-22.
- [x] Checking in at a rink for the first time and collecting its stamp is more exciting (the owner, 2026-12-22, after using the app at a rink: "More excitement is needed when checking into a rink for the first time and collecting the stamp"). The first drawing got "Even bigger"; the louder one is `design/rink-moment-big.html` and was approved the same day ("Yes, build it"). Built and live 2026-12-22.
- [x] A skater can delete all of their data (the owner, 2026-12-22: "There needs to be an option for the user to delete all of their data if they choose to"). The owner chose "Both choices" the same day: "Start fresh" (deletes everything logged, with stamps and XP; keeps the account, username, friends and clubs) or "Delete everything and my account". Both clear the phone too. Built and live 2026-12-22.
- [x] A stamp is animated being added to the passport. It does not just appear.
- [x] A notifications button at the top of every page, for a new stamp or collectible and the like. *(Checked 2027-01-01: the bell is on every page a skater uses. First day setup has none, on purpose.)*
- [x] Fun color.

### Privacy

- [x] A privacy policy page.

### Asked for on 2026-12-03 (the owner)

- [x] The Safari card that asks to add Skate Lodge to the Home Screen says what it's for now: alerts when a session you picked changes. Built 2026-12-12 on the branch `small-fixes` (LOG.md, 2026-12-12): it also names the sharpening alert, which is live.
- [x] Show each new skater how to add Skate Lodge to the Home Screen, so lock-screen alerts can work: on first use, or the first time they sign in. Built 2026-12-12 on the branch `small-fixes` from the drawing in `design/screens.html` (LOG.md, 2026-12-12).
- [ ] Get sending a Jump Lab clip to your own linked coach, and a coach's own demonstration for their linked students (both decided 2026-12-01), working and tested with the owner's clips in `clips/`. *(Checked 2026-12-23: partly built. Sending a clip is live (0044). A coach's own demonstration (0066) went live the same night. Neither was tried with the clips in clips/ on a real account.)*
- [ ] Find skate shops and skate techs nearby, for sharpening and fitting. Look through the many skate shops in the area, not just the nearest one (asked again 2026-12-05). *(Checked 2026-12-24: partly built. It lists eight shops and no skate techs.)*
  - Where the list comes from (the owner, 2026-12-05): both. We enter shops and techs by hand, and skaters suggest more, which go live once someone else confirms them, the same way as rink guides. The owner pointed to the dealer finder on Skates US (skatesus.com/dealers), which lists ice dealers by state. Its terms (read 2026-12-05) claim copyright on the list as a whole and forbid republishing it without written permission, so we never copy that list: shops go in one at a time, from what each shop publishes about itself, with a link to the finder. Or we ask Skates US for permission. A suggestion is made of choices and short fields the server checks, not free text. Read a shop's site's terms of use before reading anything from it.
  - Built 2026-12-09, live the same day (LOG.md, 2026-12-09): the Skate shops page, sorted by your rinks, with 4 shops read from their own sites, Suggest a shop and This is wrong. The Sno-King rinks' shops aren't listed yet: their sites couldn't be read automatically. Sprinker's was added 2026-12-24, from its page as the owner read it.
- [ ] Coach bookings: a coach publishes open lesson times and a skater books one. This is the coach board's "asks for a time" made concrete (asked again 2026-12-05). *(Checked 2026-12-23: not built.)* **Chosen to build (the owner, 2027-01-01).**
  - Who may book (the owner, 2026-12-05): anyone with an account, skaters of 13 to 17 included, may book any certified coach. The owner: most coaches already show their picture and how to reach them on their rink's website.
  - A coach can be booked only once they have their own account and publish their own open times. We never build a coach's profile from a rink's page. A coach shows as certified once an admin of a club they belong to confirms it (the owner, 2026-12-05); until then they can't be booked.
  - Payment stays out of the app (the owner, 2026-12-05). A booking holds a time; the skater and coach settle payment themselves.
  - Who sees a booking (the owner, 2026-12-05): only the coach and the skater. Nobody else sees who booked, where or when; others see only that a time is taken. Past lessons stay between the two as well and are shown to no one else, not even as a count. The owner: "Just keep that information between the coach and the skater." The agent's choice: as nobody needs past dates, the app keeps only how many lessons the two have had, which only they see. Their rink's coach page is linked, not copied: the Kraken rink's terms of use (read 2026-12-05) forbid copying its pages, by hand or by program, without written permission.

### Asked for on 2026-12-09 (the owner)

- [x] Blade time on Home. A picture of a blade that is also the progress bar: it fills like a loading bar as the skater logs time on the ice, with the hours and minutes since the last sharpening beside it. It fills up to the skater's own limit (most skaters sharpen every 20 to 35 hours, and the skater sets theirs). When it's full, the app says it's time to get the blades sharpened and points to the skate shops page. The look: draft 12, "The studio", picked by the owner on 2026-12-09 (`design/blade-real.html`, picture `design/blade-real-2.jpg`): a white studio card with Blade time, a Sharp / Getting dull / Time to sharpen chip, the hours and minutes and what's left, and the real blade under it with the runner filling in colour and a bright line where it ends; then the New ice session button, the next ice and the counts. It draws whichever blade the skater picked (draft 11), and turns into draft 19's look at the limit. The first round of drafts is `design/blade-time.html`.
  - Built 2026-12-09, live the same day (LOG.md, 2026-12-09): draft 12 on Home, both blades, and draft 19's look at the limit.
- [x] A new ice session can be started from Home: a big button there.
  - What it does (the owner, 2026-12-09): the time is counted for you. Tap New ice session when you go on the ice; at the end, the session's time is recorded and added to your blades (and your boots). Before it's saved you can add or take away minutes, so the count is right. "This way the skater does not need to worry about inputting their time themselves." The phone stays off the ice in between, as always: the clock runs from the time you tapped, not from anything the phone does while you skate.
  - Built 2026-12-09, live the same day (LOG.md, 2026-12-09): New ice session, End session with − and +, and Log today carrying on with the same session.
- [x] A page for your skates, from MySkate's setup (the owner loved its questions, not its look): the boots and the blades you have, the hours and minutes on the blades since they were sharpened, your sharpening limit, and "I got them sharpened". This begins the skate bench (More tools, above).
  - Built 2026-12-09, live the same day (LOG.md, 2026-12-09): My skates, with set-up, sharpenings and their average, and the limit.
- [x] Several pairs of skates (the owner, 2026-12-09), for a spare or a dance pair. Each pair has its own blades, its own hours and its own sharpening limit, and one is marked as the pair you skate in, so a session is added to that pair without an extra tap.
  - Built 2026-12-09, live the same day (LOG.md, 2026-12-09).
- [x] A history of every pair of boots you've worn, each with the hours and minutes spent in it. There is no limit to set for boots, because nobody keeps track of that; the history is for fun.
  - Built 2026-12-09, live the same day (LOG.md, 2026-12-09): Boots I've worn, the shelf.
- [x] The skate shops page (asked for 2026-12-03 and again 2026-12-05, above) is needed for the alert to point to.
  - Built 2026-12-09, live the same day (LOG.md, 2026-12-09): the alert's Find a skate shop opens it.
- [x] The blade drawn on Home looks like a real blade, in shape and in finish (light, shading, brushed steel). Two kinds, after the two blades the owner linked as the reference: a one-piece steel blade (the owner's link: johnwilsonskates.com/gold-seal) and a steel runner held in a carbon frame (johnwilsonskates.com/gold-seal-revolution). The skater picks which one they see, and these two are the only kinds offered (the owner, 2026-12-09): a skater with another blade picks whichever looks closest. No blade maker's names or logos anywhere on it ("There is not any copyright for blade shape, only logos and names which we will not include"). Round two of drafts: `design/blade-real.html` (pictures `design/blade-real-1.jpg` to `-3.jpg`).

- How a Jump Lab clip goes to your own coach, and how the coach answers (the agent, 2026-12-13, drawn in `design/coach-clip.html`, picture `design/coach-clip.png`; plan in `LOG.md` under 2026-12-13): a sheet after measuring, video and skeleton or skeleton only, saying what the coach sees; the coach answers with a marker on one paused frame (kept as points) and up to 3 cues under the cue-card rules (picks or their own words, 80 characters, blocked-word check, reportable); the skater answers only with choices (Got it, Add to tonight's plan); clips capped at 20 seconds and 50 MB, at most 5 sent a day and 20 kept at once, location removed from the file before it leaves the phone.
- A first-day setup (the agent, 2026-12-13, at the owner's ask; drawn in `design/first-day.html`, picture `design/first-day.png`): the age question first, then three skippable steps (your rinks, your skates, tonight's skills) that fill Home; Home gets a small Tonight's plan card and a "One step left" card while a step is skipped; the whole setup is also on You as First-day setup.
  - The owner, 2026-12-13: "Approve both" (both drawings, with the Tonight's plan card on Home).
  - Replies on a coach's clip note: taps and typed replies too (the owner, 2026-12-13: "Typed replies too"). A typed reply goes only from a skater to their own linked coach, about that clip, under the rules of SECURITY.md section 7: length cap, blocked words, report and block, kept with the clip and deleted with it.
  - The age question stays at sign-up only; a skater who isn't signed in is never asked (the owner, 2026-12-13: "Only at sign-up"). The first-day setup starts at step 1 for them.
  - Rink picks (My ice) are saved to the account too, like the rest of a skater's records (the owner, 2026-12-13).
  - Built on branch `first-day` (2026-12-13, not merged). My ice's choices were already in the account (`my_ice_choices`, 0028), so that choice holds with no change; 0045 holds the setup's own record (shown, Not now, the level last picked). `design/first-day-built.png` shows it beside the drawing.

### Asked for on 2026-12-23 (the owner's notes before launch)

- [ ] A better design, easier to use, with "all the information a skater needs at first glance before deciding to explore other menus". The first drawing (`design/new-home.jpg`) was turned down the same day: "the new layout looks similar to what we have now and there is a lot of text ... a lot of text and buttons rather than a professional looking application". So: very few words, pictures and big numbers instead of sentences, and one main button on a screen. Second drawing, waiting for a pick: `design/new-look-home.jpg` (A Night rink, B Clean ice, C Rings) and `design/new-look-app.jpg` (B on Ice, Practice, a jump and the computer). **Decided from the second drawing (the owner, 2026-12-23):** Home opens as A, the night rink, with what B and C show placed further down the same page. The computer keeps today's layout, combined with the new look ("best of both worlds"). Every page shows more than B did and less than the pages of today: with B "it feels like we are too near the screen". Drawn that way in the three `design/new-look-mix-` pictures, of which the owner said "looks great!" the same evening, asking whether the fundraiser hours tracker is part of it (drawn then: `design/new-look-mix-hours.jpg`), and then "Yes, build it". Live since 2026-12-23: Home, Ice, Practice, a skill, Club and hours, on a phone and a computer. Messages, Friends, Trophies, Music and Profile were drawn the same night (the four `design/new-look-rest-` pictures), and the owner said "Yes, build it".
- [x] A tutorial for the computer and the phone, "that is skippable but allows users to fully explore the app and what it is capable of": the tour and the Explore page (`design/first-tour.jpg`). Live since 2026-12-24.
- [x] The menu bar: lower on the screen and clear glass, not nearly solid. As the page scrolls down, whether it becomes one circle at the bottom left, or stays a full bar, is the owner's choice from the drawing. (Since 2026-12-03 it shrinks to icons.) *(Built as drawn and live 2026-12-23: clear glass, and two circles while you scroll down, the page you're on and the skate.)*
- [ ] Jump Lab "as much as we can throughout the app", first on the skill cards: your own jump beside the 3-D skater, then your coach's video, then YouTube. *(The skill cards are live since 2026-12-23. The rest of the app still to do.)*
- [x] The National Dynamic Warm-Up from the Learn to Skate USA record book as a warm-up session before ice time (built 2026-12-24 `0071`; live the same day). Its moves are counted or measured in yards, where ours are timed. Written in our own words, never the book's.
- [x] The fourth sweep for logic errors and bugs (live 2026-12-25).
- [ ] Two simulators through every tool and feature, as a user would, to catch what a sweep of the code can't.
- [x] The rink map turned on in the real project (friends only, as decided 2026-12-12; the owner turned it on, 2026-12-24).
- [x] The checklists gone through and ticked, with a plain answer on what is left ("Each time I have asked this, I never have gotten an answer"). See "What's still open".

### Asked for on 2026-12-24 (the owner)

- [x] "When users visit each webpage for the first time they should earn 10 experience points as a thank you for checking out the new unvisited page." Once per page for each account, given by the database from its own list of pages, never a number the device sends. **Live since 2026-12-24 (`0070`, 23 pages, 230 XP in all, beside the day's limit).**
- [ ] Profile pictures (the owner; the squares with the skater's headshot in a chosen pose are live since 2026-12-24, `design/first-faces.jpg`; uploading a photo is not): "either the users skater in a pose the user decides from a set list of options", as headshots, "or the user uploading an image instead". "Instead of the profile picture windows being circular, maybe should be squares and large enough to see who the person is, but small enough to not take up too much space". A drawing comes first. Uploading would need the owner to change a rule: photos of people are only in a club's channels (2026-12-22), and some skaters are 13 to 17.

### The owner's review of the nine drawings, 2026-12-24

The owner looked at `design/first-*.jpg` and `design/new-look-more-*.jpg` and sent these changes. The agent takes the rest of the drawings as agreed, with these changes in them. After the new drawings and the films, the owner's second look the same day: "Everything is beautiful! The only odd thing is the +10 XP animation". So everything drawn is decided, and is live since 2026-12-24.

- [x] "+10 XP" shows as a small animation the first time a page is opened (live since 2026-12-24, `js/frame/plusxp.js`; only the gold "+10 XP" since the owner's second look: "Saying Thanks for looking is too much"): "it is one of the only ways to compel users to navigate all around the app, especially for those that naturally skip the tutorial."
- [x] First-day setup: "What are you on?" is reworded ("this is awkward question"): "What are you learning?", as in `design/first-setup.jpg`. Live since 2026-12-24.
- [x] The warm-up says in words how to do each move, beside the picture. "I love everything about this, I do not want anything taken away, just the text to read each warm up skill." Drawn in `design/new-look-more-train.jpg` and `-desk.jpg`. Live since 2026-12-24.
- [x] The rink map is redesigned to be "even better" (a new drawing first). Drawn: `design/rink-map-night.jpg`, a small 3-D Puget Sound at night made of our own shapes. Live since 2026-12-24. The rules about who is seen are the same.
- [x] Many more hairstyles for the 3-D skater, after pictures the owner collected (for the hair only; the pictures stay out of the repository), and choices of makeup, eye color, beards "and all of that as well" (a new drawing first). Everything is open to every skater; the app doesn't ask who is a woman or a man. Drawn: `design/skater-hair.jpg` (18 styles) and `design/skater-look.jpg` (choosing). Live since 2026-12-24, in a new Wardrobe page.
- [x] Jump Lab's skeleton moves in the small pictures on Home, Trophies and a friend's page ("That would be so cool"). Drawn moving in `design/new-look/move.html`. Live since 2026-12-24.
- [x] The rink map is on in the real project (the owner, 2026-12-24: "I turned on rink map"). Friends only; `rink_map_everyone` stays off. *(The agent hasn't looked at the switch in the database.)*

### The owner's notes after using the new look, 2026-12-24

- [x] A tap on "Level 2" in the notifications opens the level road at that level, with what it unlocked. Built on `owner-notes`; live since 2026-12-24.
- [x] No XP for pages the tour opens: "XP should not be earned by visiting the pages through a tutorial but instead the users own page discovery". Built on `owner-notes`; live since 2026-12-24.
- [x] "Go through the whole app and fix awkward wording and remove hyphens", starting with the tour's "Chat, dates, and sign-ups". Built on `owner-notes`; live since 2026-12-24. Names of real things keep theirs: Pre-Free Skate, Sno-King, and the names coaches gave their YouTube videos.
- [x] Home: your level and your blades' ice time sit right under the top, and the skater on top faces the viewer, so hair, makeup and clothes show. Built on `owner-notes` as in `design/home-pond.jpg`; live since 2026-12-24.
- [x] Home has both tops, and each skater picks one: "I believe both home A and home B (without the extra pond below on home B)", with "a little switch toggle" on the ice. A is your pond, B is the night rink, and the pond card under B is left out. The choice is kept in the account. Built on `owner-notes`; live since 2026-12-24.
- [x] The pond's lights are warm white patio lights, not Christmas colors, since "in two days Christmas will be over". Built on `owner-notes`; live since 2026-12-24.
- [x] "Your pond" in the new look (`design/pond-new.jpg`), and every friend's pond with it. Built on `owner-notes`; live since 2026-12-24.
- [x] The All menu: every page and its word fits on a small iPhone without scrolling, and its candy look is on every icon in the app (`design/all-menu.jpg`). Built on `owner-notes`; live since 2026-12-24.
- [x] The All menu's background is frosted glass, not white (the owner, 2026-12-24, after seeing it built: "Keep the glass"; `design/all-glass.jpg`). Built on `owner-notes`; live since 2026-12-24.
- [x] The tour asks whether you want to try a page, in a preview where nothing is saved: "users learn better by doing. Some are okay with just showing the page", and it "can't be too long". What was skipped can be opened later from Profile (`design/tour-try.jpg`). Built on `owner-notes`; live since 2026-12-24.
- [x] With those drawings the owner also took: a "Pose" button on your pond (how your skater stands there and on Home), five more pages in the All menu (Messages, Pond, Shops, Programs, Journal), and ten things to try under "Learn the app" on Profile.

### The owner's findings before the push, 2026-12-24

- [x] The rest of the programs in Practice: Snowplow Sam, hockey and power, adaptive skating, speed, the Axel, synchronized, dance, pairs, theatre on ice, and artistry in motion (built 2026-12-24, `0077`, live the same day). A program is picked by its picture, then a level by its number, everywhere a level is chosen.
- [x] Pressing the plus again takes a skill back off tonight's plan (built 2026-12-24, live the same day).
- [x] Sharpening prices and how long it takes on Skate shops, where the shop's own site gives them, so skaters can choose (built 2026-12-24, live the same day). Kent Valley, Kraken, Sprinker, ICELINK and Northwest Skates have a price; Play It Again says while you wait; Highland gives a time and no price; Breakaway gives neither.
- [x] Estimated travel time beside the miles (built 2026-12-24, live the same day). Our own sum from the skater's nearest rink, by road and round the Sound, with no traffic. Directions opens the skater's own map for the real time.
- [x] Sprinker's sharpening, ICELINK (Lynnwood), Highland Skate Shop (Shoreline) and Northwest Skates (Spokane) are on Skate shops, with the prices the owner read for Sprinker and Kraken (built 2026-12-24, `0078`, live the same day).
- [x] A shop's card has its phone and email, and who to ask for when the shop names someone. No line about where a price was seen (built 2026-12-24, live the same day). Only for shops the app lists itself: a suggestion still can't carry a phone or an email.
- [x] A badge, Skates U.S. Shaping Certified, on shops Skates U.S. lists that way on its own dealer page (built 2026-12-24, live the same day). It is about shaping boots, not sharpening. Of the eight, ICELINK and Northwest Skates have it. Our own drawing, not their logo; it opens their page, so anyone can check.
- [x] Hair, makeup and the other choices keep the skater cute (the owner, 2026-12-24, after trying them on: "the cuteness of the 3-D models went away"). Softer eyes, lashes, liner, shadow, lips, gems and freckles, a rounder nose and chin, kinder hair and beards, and a warm light on the face (`design/faces-softer-built.jpg`; built 2026-12-24, live the same day).
- [x] Outfits that are still locked show in their own colors with a small lock, not gray (built 2026-12-24, live the same day).
- [x] When the owner marks a club as checked, or approves one, the app asks right there whether to unlock every outfit for its members (built 2026-12-24, live the same day). The app never goes by a club's name, because anyone could type one.
- [x] Learn to Skate USA's name is off the app's labels and lists (the owner asked whether it can legally be used). It is named once, in a line on Practice and the skill cards that says the levels are named after its classes and that it has not approved Skate Lodge. No logos, no badge art, no Snowplow Sam bear, and every skill is in our own words.

### Notes from someone the owner let try it, 2026-12-24

- [x] My Ice and All Ice, both words with a capital. Built on `club-members`, live since 2026-12-25.
- [x] A phone in dark mode no longer darkens the app by itself. Built on `club-members`, live since 2026-12-25. Tried with Chrome's own forced dark mode. Samsung's browser may still do it: its makers and its users disagree on whether it listens.
- [x] The All menu's icons look like the same app as Practice: the owner chose D, small 3-D things on soft squares ("Yes, build both", 2026-12-24). One set of pictures (`js/frame/icons.js`, `thing()`) on Home, Practice, All, Explore, Club, Learn and wherever else a page or a thing is pictured. Built on `club-members`, live since 2026-12-25. The first three ways (`design/calmer-icons.jpg`) were turned down.
- [x] Nothing of Learn to Skate USA's that could be protected (the owner's worry about copyright). Built on `club-members`, live since 2026-12-25: the longer skill names are in our own words, Snowplow Sam is called Little Skaters, and the note on Practice and the skill cards says exactly what is whose. LOG.md, 2026-12-24, has what the Copyright Office says.

### The owner's notes on the skater and the themes, 2026-12-24

- [x] The skater's awkward movements fixed: the wave, the shoulder of a raised arm, mittens that turn, and the words printed on the sleeves and legs. Built on `club-members`, live since 2026-12-25.
- [x] The skill levels' awkward pictures fixed: each of the 14 programs has its own composed picture, and partners and teams never hide each other. Built on `club-members`, live since 2026-12-25 (`design/program-covers.jpg`).
- [x] The setting is called Themes, not Colors ("colors sounds confusing"). Built on `club-members`, live since 2026-12-25.
- [x] The themes fit the new look: all fifteen names stay, everyone keeps the theme they picked, and each is its own place ("Yes, build both", 2026-12-24). The same pond at another time of day or in other weather, at the top of Home, on the pond's page and behind each page's name, in place of the old wallpaper patterns (`design/themes-places.jpg`, `design/themes-computer.jpg`; as built, `design/themes-built.jpg`). Built on `club-members`, live since 2026-12-25.
- [x] Icons the owner likes, after "im still not loving the options yet" about A, B and C: D from `design/icons-new.jpg` (as built, `design/icons-built.jpg`). Built on `club-members`, live since 2026-12-25. The menu bar and the settings rows keep line icons, the rows on the same soft squares, so a list is all one kind.

### The owner's notes on levels, trophies and the Home Screen, 2026-12-24

Drawn on 2026-12-24. The owner's answer the same day: "all looks great except the hero image on home page". So the double XP words and ways, the trophies with counts, the 24 buddies and the Home Screen steps are to be built as drawn. Two things are drawn again first:

- The skater on Home: "more relaxing and flowing motion thats more peaceful. The kind of movement a skater may have while talking to someone on ice, and that someone is the user, who the 3-D model is looking towards." No jump, no quick turns. The buddy too: "more relaxed and cute."
- The level road keeps all it says now and gets back the winding path the old one had ("made it fun, just needed to be updated"), with your friends standing on it at their levels ("The idea of seeing where your friends levels are by viewing the level road is brilliant").

- [x] The words about double XP make sense. "You earn one when a change you suggested in Ice is confirmed by someone else" was awkward. Drawn: `design/level-road.jpg`. Built 2026-12-25 on the branch `level-road`, live since 2026-12-25 (`design/level-road-built.jpg`).
- [x] More ways to earn double XP. Built 2026-12-25 on the branch `level-road`, live since 2026-12-25 (`design/level-road-built.jpg`).
- [x] More things to unlock on the level road. Built 2026-12-25 on the branch `level-road`, live since 2026-12-25 (`design/level-road-built.jpg`).
- [x] The level road redesigned so it is clearer. Each level shows how much XP it takes to reach it and how much the skater has now. Built 2026-12-25 on the branch `level-road`, live since 2026-12-25 (`design/level-road-built.jpg`).
- [x] Trophies for time spent in the app, about 5, 10 and 25 minutes, with a small count such as ×23 beside a trophy earned more than once. Drawn: `design/trophies-buddies.jpg`. Built 2026-12-25 on the branch `level-road`, live since 2026-12-25 (`design/level-road-built.jpg`).
- [x] Many more unlockables like blade buddies, in 3-D, that can be on the ice with your skater on Home. Drawn: `design/buddies.jpg`. Built 2026-12-25 on the branch `level-road`, live since 2026-12-25 (`design/level-road-built.jpg`).
- [x] Your skater on Home skates around a little, comes up to the camera, poses and stands again, if it doesn't slow the page down. Measured, and it doesn't on this computer (LOG.md, 2026-12-24). Drawn: `design/skating-home.mp4`, drawn again the same day as a slow glide while talking to you. Built 2026-12-25 on the branch `level-road`, live since 2026-12-25 (`design/level-road-built.jpg`).
- [x] Choosing an app icon and adding Skate Lodge to the Home Screen is obvious, since that is the preferred way to use it on a phone. A friend of the owner's was never told. Drawn: `design/add-to-home.jpg`. Built 2026-12-24 (`js/addhome.js`, pictures in `design/add-to-home-built.jpg`), on the branch `level-road`, live since 2026-12-25.

The redrawn skater and road: "Okay and two final things," (the owner, 2026-12-24, on seeing both). Taken as a yes to build them as drawn.

- [x] The first time a skating buddy is unlocked, it comes out of an egg that cracks open, with light in the cracks as the shell opens. White eggs, each buddy with its own color of light (the owner, 2026-12-24: "White eggs"). Drawn both ways: `design/hatching-eggs.mp4` (kept on the owner's computer) and all 24 in `design/hatching-eggs.jpg`. Built 2026-12-25 on the branch `level-road`, live since 2026-12-25 (`design/level-road-built.jpg`).
- [x] New app icons: "the app icons are all from the previous UI design, I believe we should redesign these app icons, but the only one we keep is the UWFS app icon, or if we need to update that to look cleaner in some way, but for it to have that logo." Drawn: `design/app-icons.jpg`. Five of them (the owner, 2026-12-24: "I like the white skate, black skate, lodge, and UWFS app icons", then "I like the figure 8 icon now too, so 5 app icons"). White skate is the one everybody starts with. Built 2026-12-24 on the branch `level-road`, live since 2026-12-25.

### The owner's notes on the 3-D skater, 2026-12-25

- [x] The shoulders and arms look natural in every pose ("the shoulder and arm are unnatural", "missing a left shoulder and an arm is coming out"). Built on the branch `level-road`, live since 2026-12-25 (`design/skater-before-after.jpg`).
- [x] The hips are round and line up with the coat, not "squared off ... like a lego piece". Built on `level-road`, live since 2026-12-25.
- [x] A cute face again, not "scary" or "almost alien like": in the spirit of the owner's reference faces, and simpler than they are. Built on `level-road`, live since 2026-12-25 (`design/skater-new-face.jpg`). The owner saw the pictures and said "Yes, push it".

### From the sweep, 2026-12-13 (the owner)

The second bot's sweep tests and the fixes for them (LOG.md, 2026-12-13) left questions only the owner could answer.

- [x] The note of the day: "Changes after a session". Today's behaviour stays: the same note all day, and the notes about having shown up wait for a session logged today, so the note may change once one is. The sweep's test that it never changes was overruled and now checks this (`tests/sweep-01-frame-home.test.js`, beside `tests/home.test.js`).
- [x] A tap on the owner's spike alert (sign-ups, reports and the other spikes): "The Reports page". It opens `/review`, which still shows nothing to anyone but the owner (`public/sw.js`).
- [x] Turning down a waiting schedule suggestion: "Two skaters" with the rink's stamp, or one coach or club admin, as shop suggestions already do (moved from Suggested). Built in `0047_two_to_decline.sql`, ready row 49. One skater's "This is wrong" is counted and the page says one more is needed.
- [x] The sweep tests whose premise was out of date: "Yes, correct them". The Home, shops and journal link tests read each link's target and spoken words with the ‹ › marks hidden from screen readers; Off the ice opens its day list before reading it after midnight; the push flush test works its worst case out from the code's own numbers and checks it against `api/push.js`'s maxDuration in `vercel.json` (which led to a fix: the flush now fits its 30 seconds); the catalog test's reviewed lists now include 0044 to 0047.
- [x] The four-favourites test stays, marked "todo" until there is an approved drawing of the picker (Navigation above is Decided; the picker isn't drawn yet), so it doesn't fail CI.
- [x] A limit on anonymous invite checks stays a known gap for now (moved from Suggested). It belongs outside the database (Supabase's or Vercel's own rate limits, or the check moved into a server function that sees the visitor's address): inside it every visitor looks the same, so one limit for everyone would let one stranger stop sign-ups. Its sweep check is in `sweep_18_anon_invite.sql`, run in CI as a warning only.

### The owner's notes while testing, 2026-12-26

- [x] A star on each shop's card. Starred shops sit at the top of Skate shops, and a second tap takes the star off. Kept in the skater's account, seen by nobody else (built 2026-12-26, `0087`, live the same day).
- [x] The team's name may be written "UW Figure Skating Team 26-27", so it has to fit everywhere (built 2026-12-26, live the same day).
- [x] The menus should be quicker: the pauses came from the 3-D skaters (built 2026-12-26, live the same day).
- [x] Music, Programs and Journal give their 10 XP on Explore (fixed 2026-12-26, live the same day).

### From an outside check, 2026-12-27 (the owner: "Yes, fix them")

- [x] A session with 0 minutes, no skill and no note earns nothing: no XP, no streak, and nothing toward the weekly goal or the club's challenge. It takes back what old empty sessions had earned. One minute, one skill or a note is enough. Live since 2026-12-27 (`0097`).

### The club's history, for the whole board (the owner, 2026-12-30)

- Every executive board member sees the same history, not only the president. The owner asked for it, and answered the agent's list of what to keep to the president: codes for a new password, notes and homework between a coach and a student, and deleted messages don't need to be in the history at all. So nothing in it is the president's alone.
- This changes the rule of 2026-11-30 that cue cards are kept in the club's history. How it works is below.

### Run the club: one page for the president and the board (the owner, 2026-12-30: "Build it")

The owner wondered about "a mission control page for the president with all of the assignments, switches, and everything", worried about "needing to go through so many menus", and said "Build it" to `design/run-the-club.jpg`.

- [x] One page in three parts, side by side on a computer: Waiting (who asked to join, practice, time off and volunteer hours, answered right there), People (a team switch and a practice switch for each, and one button for anyone on the team without practice hours), and Club (both goals, who is falling behind, and a way to everything else).
- [x] Undo. The agent's details: an answer waits 6 seconds before it's sent, so taking it back means nothing was ever sent, and nobody is told and then untold. Giving another answer, or leaving the page, sends it at once.
- [x] Practice requests that add up can be approved together. The database decides which do: an adult who checked in at that rink around then, with ice for the whole of it, and nothing else counted for that time. Anything else has to be looked at, and so does every request from someone under 18, so the board learns nothing new about when they skated.
- [x] On Home, a gold "Run the club" bar while something waits, in the place of the gold bar with their title.
- [x] Anyone else on the board sees only what their job allows, and nobody answers their own.

### Practice hours for the team (the owner, 2026-12-30)

- [ ] The club's board asked for something "to make sure people are practicing". Decided by the owner the same day, and built after "Yes, build it all"; live since 2026-12-30:
  - A page of its own inside Club, in the style of a leaderboard, that only the club's executive members see. For each skater who has to practice, by name: the day skated, the rink checked into, the hours and minutes practiced, and the hours and minutes left of the goal for that quarter. It should be "eye catching and pretty to look at".
  - Ending a session works as it does for anyone, with a choice, each time, to share that session toward the goal or not.
  - The board says who has to practice when someone is added to the club (or a better way, if there is one).
  - Separate from the weekly club challenge, which is for everyone, and still fun, with a reward for the skaters who have to practice (or joined to the challenge, if there's a good way).
  - Time off, such as for being sick, is a request the board approves or not.
  - A skater who falls behind has an alert on that page.
  - No recording practice from just anywhere: "there absolutely will be misuse and skaters logging in hours without ever having practiced".
  - The top of the page is "Competition ready", not a podium, and everyone in the club sees it, to "encourage others to reach the needed practice time" (the owner chose B from `design/practice-leaderboard-2.jpg`, the same day). The page with the days, rinks and hours stays the board's.
  - A skater who forgot to track a session can ask the board to add the time, and the board is shown what the app knows (the rink, the check-in, the time logged) "to make sure its a real request so that skaters can not fake it with a request either".
  - Check-ins are kept 14 days for skaters with practice hours, for these requests alone, and both the skater and whoever reviews a request are told so on their screens (the owner: "I agree that makes sense and I would add that to the menus for both the reviewer and the skater"). It changes the check-in rule of 2026-11-29 for these skaters only.
  - Letting someone into a club is one screen, not several (the owner): what's on "Title and jobs" today comes together with practice hours.
  - This is an exception, for the board alone and only for sessions a skater shares, to "only totals, never who is missing" and to session times and rinks being the skater's own.

### A history page for the board: how it works (the agent's details; the owner, 2026-12-30: "Yes, build it all")

- Today `club_history` keeps the newest 500 lines of each of four kinds, and only the president sees any: the newest 50, plus 25 each of hours, payments and jobs, as a plain list at the bottom of Club.
- A History page inside Club for the whole board: who did what and when, newest first, a page at a time, with filters (people and jobs, practice, hours, money, calendar) and a search by name. Nobody can edit or delete a line.
- Fill the gaps: saying no to someone who asked to join, who went on or off the competition team, and who may make locked channels aren't written down today. Practice hours adds its own: time added, changed or refused, time off answered, the goal changed.
- Only decisions, never every tap or page opened. Never a reason for time off, a rink, or what a message said. Codes for a new password, coaches' homework and cue cards, and deleted messages aren't in it at all (the owner, 2026-12-30, Decided).
- A code made by a president is written in Skate Lodge's own private record instead, where the owner's are already, since `ACCOUNTS.md` counts on a trace the president can't hide. The member's inbox still says so. The cue card screen stops saying "Kept in the club's history"; the card stays with the skater, who can still report it.
- Lines go after 2 years, by themselves, in place of the 500 limit: this year's board and last year's. About 2 MB for a busy club over 5 years even if nothing were deleted (an estimate: 40 lines a week).
- The privacy page says the president sees the history, so it changes first, and members are told.

### Three things to go with practice hours (suggested by the agent; the owner, 2026-12-30: "Yes, build it all")

- [ ] "Waiting for you", one list for the board: time off, missed time and volunteer hours, and for the president also who asked to join. Today volunteer hours and who asked to join are in different places. Your own requests show there as waiting for someone else.
- [ ] A private heads-up to a skater before they fall behind: the time to catch up, and the next freestyle or public ice at a rink whose schedule we read. Once a week at most, the skater can switch it off, and nobody else is told it was sent.
- [ ] A quarter's summary for the board when it ends: each skater's practice hours, volunteer hours and approved time off, and whether they reached the goal, to download as a spreadsheet. No rinks and no reasons. Days, times and rinks go 30 days after the quarter; these totals stay 2 years, like the history, and skaters are told so when they start.
- For later, not part of the yes: "I'm going" on a club calendar event, so the board knows how many to expect. Today it's only on a rink's ice times.

### Practice hours: how it works (the agent's details; the owner, 2026-12-30: "Yes, build it all")

- [ ] The details behind the owner's decision ("Practice hours for the team", under Decided), drawn in `design/practice-leaderboard.jpg`, `-2`, `-3` and `-4`. Built (`0102`); live since 2026-12-30.
  - What proves a session: check in at the rink by location, and check out at the same rink by location. The server keeps the time from one to the other; the skater can't type it or add to it. Sessions back to back count as one stretch: 4 half-hour freestyle sessions in a row are 2 hours (the owner, the same day), and there's no limit but the ice itself. A session typed into the log never counts.
  - Going to the rink without skating (the owner raised it the same day: "someone could make a trip to the rink and log there session as practice time"). The owner's idea: at least 25 minutes from check-in to check-out, or it doesn't count toward the goal; it still stays in the skater's own log. The agent adds two:
    - Ice times, checked by the app and not by the board (the owner, the same day: "checking to see if there actually was ice time happening when the skater checks in", with a buffer, "because sometimes rinks will let skaters skate a little early"). Where the app knows the rink's schedule, time counts from 30 minutes before a freestyle or public session to 15 minutes after it (the two numbers are the agent's). With no ice at all then, the skater is warned when checking in and again at the end, and can still send it; it counts only once the board says so (the owner: "allow the opportunity to share but to warn the skater").
    - Looking closer is under "more options" for one skater, never a list the board has to work through (the owner: reviewing it all "would be tiring"): each session beside the rink's ice times that day, with when they checked in and out. The app keeps the ice times it matched with the session, because the schedule is replaced each time it's read.
    - A rink whose schedule isn't read yet: the time counts, marked "Ice times not known". It's checked by itself once that rink is added (the owner: "we can add those in when those get added in at a later date").
    - The board can take off any session, with a reason the skater sees.
    - Not proof of skating: someone can still sit in the lobby during a session. Only a person who saw them can say otherwise.
  - A QR code at the rink's front desk: the owner thought of it, and that it may be too much. The agent agrees, for now: a printed code can be photographed and shared, it needs each rink's help, and it only proves someone was at the desk, which the location check already does.
  - Forgot to finish: the skater can fill in when they stopped until 11:59 pm that day (the owner). It counts, no later than the end of the ice where the schedule is known, and it's marked as filled in later. The board can see it, look into it and change the time, and the skater is told. The first times are kept beside the change. Late ice that passes midnight has until an hour after the ice ends (the agent's). Nobody decides or changes their own.
  - Team practices on the club calendar count for the skaters the board marks as there (ticking is built, `0061`), for as long as the calendar says. Never twice for the same time.
  - The whole competition team in one tap (the owner, 2026-12-30: "just a quick button to assign practice hours to the competition team", then "Build and fix"): Goal and skaters shows who on the team is still without practice hours, and one button flips their switches. Nothing is saved until Save, it never switches anyone off, and it goes once the whole team is on.
  - One screen for letting someone in, and the same one to change it later (`design/practice-leaderboard-4.jpg`): Competition team, Practice hours, then Position and jobs (the position, Fundraisers and hours, Team orders, Locked channels), closed until it's needed. The president's alone, as letting people in and giving jobs are today. Practice hours goes on with Competition team, and can be switched by itself. "Let all in" stays, as members with nothing switched on. Whoever let them in, nothing about practice is shared until the skater taps Start.
  - Who it's for can be changed at any time, from a list the board has too. The skater is shown what the board will see, and says yes, before it starts.
  - Falling behind: under an even pace for today. The row turns red with a bell and the time behind; the skater sees it on their own page too.
  - Time off: a kind (sick, hurt, exams, away, something else) and dates, nothing typed. Approved time takes its share off the goal, so 1 week of 10 makes 20 hours 18.
  - The reward: a bronze, silver and gold medal at half, three quarters and all of the goal, worn by the skater on Home, and 150 XP with the gold. They're trophies, with a number for how many times each was earned, and made in Blender (the owner, the same day). An emblem for each quarter: a leaf for autumn, a snowflake for winter, a blossom for spring (`design/medals/medals.py`). Separate from the stuffed animals; a session still earns its usual XP toward those.
  - What the club sees of "Competition ready" (`design/practice-leaderboard-3.jpg`): the skaters who are keeping up, by first name (the whole name where two in the club share one, see "Names inside a club"), with no hours. Nobody is shown or counted as behind; a skater who isn't there yet sees an empty spotlight, "Your spot", with their own time to go, and nobody else sees it. In a small team people can still work out who's missing. The board's own view shows everyone.
  - Asking for time that wasn't tracked, within 7 days: the skater gives the rink, day and times. The app adds what it knows, which the skater sees and can't change: a check-in that day or none, the rink's ice then or none, how many teammates' counted sessions were there then (the board sees who), whether a session was tracked, and how many requests this quarter. It never counts until someone else on the board adds it, and they can change the time first.
  - Check-ins are forgotten after a few hours today. For skaters with practice hours the rink and time stay 14 days (Decided).
  - Under 18: the board sees the day and how long, not the rink or the times of day.
  - The days, times and rinks go 30 days after the quarter ends. The totals and medals stay.
  - Settled while building (the agent, 2026-12-30), for the owner to change:
    - The goal uses the same first and last day as the quarter's volunteer hours.
    - The even pace starts the day practice hours were first asked of that skater. Nobody is behind in their first week, and behind means 15 minutes or more.
    - Collegiate and adult skating count as ice, beside freestyle and public.
    - The board's reasons are picked from a short list, not typed.
    - A skater can stop sharing at any time, and take back a skate they shared, but not one the board said no to.
    - Leaving the club deletes the rinks and times at once; the minutes and medals stay.
    - Medals need a club of four or more and a goal of 2 hours or more, as volunteer hours do.
    - Beside a request, only the board sees which teammates skated then, and only those of 18 and over. For a skater under 18 it isn't shown at all.
    - The medal a skater wears on Home shows on that device only.
    - Google's terms let no copy of a past calendar be kept. So at Kent and Bremerton only the app's own answer (ice, no ice, not known) stays with a skate, and a request for an earlier day says "Ice times not known". Kraken said yes in writing, so its last 14 days are kept. Sprinker publishes only its public skating, so "no ice" is never said there.

## Suggested (waiting for a yes or no)

- [ ] Someone in an invite only channel who blocks the person looking after it: they stay in it, and that person no longer sees them there, so can't remove them from the page. Either those who look after a channel always see everyone in it (which hints at the block), or it stays as it is.
- [ ] A very long skate at a rink whose ice times aren't known waits for the board (the agent, 2026-12-30, from the separate review of practice hours). Today it counts at once, up to 24 hours, even when the skater typed the end later: one real check-in in the morning could count most of a day. The board can see and change it. Suggested: over 4 hours, with the ice not known, it waits for a yes.

- [ ] On a phone about 385 to 435 px wide, with a rink's night picture, the words "Find your ice" can touch the skater's hat (the agent, 2026-12-27, from the outside check). Moving the skater or the words changes an approved look, so it waits for a drawing.
- [ ] On a phone set to save data, show the pictures of the skater and leave the 3-D files until asked for (the agent, 2026-12-27, from the outside check). Not built.
- [ ] Around the new alerts (the agent, 2026-12-26), none built: quieting one channel for yourself; a "Send me a test alert" button; the president seeing how many members have alerts on (a number, never who); tapping an alert to open that very chat; the alert saying which channel it is; a number on the app's icon.
- [ ] "Also send to the channel" (the agent, 2026-12-26, from the picture the owner chose for the chat): a box to tick when replying in a thread, so the reply shows in the channel too. Not built.
- [ ] On a phone, all the emoji laid out in the app too (the agent, 2026-12-26, found in the iPhone simulator). The 7th button opens the phone's own keyboard, as the owner asked, but iPhones open it on letters every time and no page can change that, so it takes one more tap on the smiley key. A computer already shows them all.
- [ ] Each club makes its own list of positions (the agent, 2026-12-26). Today every club is offered the same seven, which are UW Figure Skating's, and any other title can be typed.
- Small choices the agent made while building the board (2026-12-26), for the owner to change: only the president sees which places are open; next year's board can be chosen from March; the president can clear a card but never write one; someone who stays on the board is asked for a fresh card each year; a direct message between clubmates shows the skater, not the photo.
- [ ] The board sees everyone who has logged volunteer hours, not only the competition team (the owner asked on 2026-12-26 whether it does). Today anyone in the club can send in hours and the board approves them all, but once approved, someone who isn't on the team is in no list the board can open. A second list under Competition team on Team hours, with each person's approved and waiting hours for the quarter and no goal. Waiting for the owner's yes.
- Edit profile's eight charms and six backgrounds in the app's 3-D look (the agent, 2026-12-26, `design/charms.jpg`, made by `design/charms/`). They are the last flat drawings in the app. Same charms, same backgrounds, earned the same way. Not built.
- [x] The week's sheet with your own 3-D skater in all four looks (podium, lantern night, You did it!, Scores are in), the club's plush animals as what lands on the ice, and the same white card and buttons as every other page. Today it still shows a flat drawn skater from before the new look. Drawn in `design/week-sheet-new.jpg` (2026-12-26). **Chosen to build (the owner, 2027-01-01).** Chosen by the owner 2027-01-01 ("Start building"); built as a mix of the old and the new ("Build the mix"), live the same day.
- [x] The same for the three other celebrations: the scoreboard after a session, a new level, and the "first landed" card you can save, each with your own 3-D skater (the card shows a plain star today). Drawn in `design/celebrations-new.jpg` (2026-12-26). **Chosen to build (the owner, 2027-01-01).** Chosen by the owner 2027-01-01 ("Start building"); built as a mix of the old and the new ("Build the mix"), live the same day.
- How the weekly club challenge counts (the agent, 2026-12-25, redone after the owner said 15 to 20 of the 52 skate in a week, and that it must be reachable even if nobody skates more, yet not by a few). The goal follows the club's own usual turnout, not its member count: the middle of its last four weeks. It starts at a third of the members, goes up by at most one skater a week and comes down faster, and stays between a sixth and a half of the members (never under 3). Each skater's XP counts up to 150 a week. The boost is 1 plus skaters this week divided by the usual number (at most 2.5), so the usual turnout doubles the club's XP. A near miss is 70 percent or more, shown from Wednesday, once the week can't be won any more. The goal is 220 XP for each usual skater: 3,740 when 17 is usual. A gold version of the prize takes half as much again. Tried on made-up clubs over 8,000 weeks each (LOG.md, 2026-12-25); set the numbers again after a month of real weeks.
- How many stuffed animals the club challenge needs (the agent, 2026-12-25): 26, which is half a year of weeks, then the same ones come round again wearing a different ribbon, so nobody who missed a week has missed that animal for good. Nine are made: teddy bear, floppy bunny, lamb, puppy, elephant, moose, octopus, dinosaur and orca. Also suggested, in the drawing: a small card on Home with how far along the club is, and a missed week that says how close it was and shows the next animal. The ice sculpture drawn first that day is set aside: the owner wanted a prize the skater does something with. The other seventeen are drawn, for the owner to look at (2026-12-26, `design/stuffed-animals-next.jpg`); none is in the app.
- What the shared year card leaves out (the agent, 2026-12-25): the skater sees everything in the app, but the picture that leaves it shows numbers and their own 3-D skater, with no friend's name and no rink's name unless the skater adds the rinks. It comes out for the calendar year, beside the season sheet, which keeps the skater's own season.
- In the drawings of the last pages (the agent, 2026-12-24, `design/new-look-more-*.jpg`): the skater acts out each warm-up move (18 are drawn; the rest of the 38 moves would be made with the page); a "Your last jump" card on Home; a Jump Lab shelf in the trophy room; and on a friend's page the names of the jumps they landed in Jump Lab, never video, off until that skater turns it on.
- A photo of yourself as the profile picture (the owner asked, 2026-12-24) is left out of `design/first-faces.jpg` for now (the agent): it needs a change to the rule that photos of people are only in a club's channels, and a way to check pictures. The skater's headshot in a chosen pose is drawn.
- An order for the notes of 2026-12-23 (the agent): put the coach video live; the new Home, menu, Practice and jump card; the warm-up; the tutorial, which points at the new Home; then the sweep and the two simulators, so they test what skaters will really use.
- A member's name in a club can't be the club's short name either, such as "UWFS" (the agent, 2026-12-24). Today only the club's full name is refused, and the list marks the club's own posts Official.
- In the drawings of the other five pages (the agent, 2026-12-23, `design/new-look-rest-*.jpg`; the owner said "Yes, build it" to them, so decided with them), changes in where things live: a friend's card and their profile become one page; "Your look" leaves Trophies for Edit profile, with one colour for the ring and behind your face instead of two; "Friends see when I'm on" and "Who can add me" move from Friends to Profile; a chat's photo, list, @ and link buttons go behind one plus; each program gets a cover drawn with your own skater; the list of chats shows each one's newest line.
- With the new look (the agent, 2026-12-23; in the drawings the owner said yes to, so decided with them, except the last): one round skate button in the middle of the menu, in place of New ice session, Warm up and Past sessions as three buttons; the phone's own typeface for headings and big numbers, in place of Atkinson with its crossed zero; the themes kept as colours within the one layout; and A as the look after dark if B is picked.
- Two distances (the agent, 2026-12-23): each page is the view from arm's length, and tapping one thing on it opens B's close-up of just that thing, such as one skill filling the screen while you practice. On a phone the menu shrinks to two circles while scrolling down, the page you're on and the skate button. A brand new skater sees "Find your ice" and three pictures to start from, in place of explaining sentences.
- The edge drawn on the ice for each turn (the agent, 2026-12-23, from a teaching reel the owner saved): the line a mohawk, choctaw, three-turn, bracket, rocker or counter leaves, seen from above, drawn as the 3-D skater does it. Three-turns and mohawks have cards; the others don't yet.

- "Clubmates can message me" off to start, and each adult asked once (the separate review, 2026-12-24): then a refusal says nothing about anyone's age. The owner chose it on to start, so this needs their word.
- "I'm 18 now" on the Profile of a skater of 13 to 17 (the agent, 2026-12-23): once, with a fresh authenticator code, and it can't be changed back. Nobody turns 18 by themselves any more, since the month isn't kept. Built (`0063_turned_18.sql`, commit `e6c5cc9` on `claude/vigorous-mcclintock-1de80a`) and **left out of the Christmas Day version with the owner's yes**, because an adult could talk a teen into tapping it. Until there is a way, the owner changes the age group in Supabase for someone who asks.
- "Under 13" wearing off on a shared family device (the separate review, 2026-12-23): the answer is remembered for good, so a brother or sister of 13 can't make an account on the same tablet. It could wear off after some weeks, or the page could say a grown-up can use another device.

- A numbers card on the owner's Reports page: on now, today, this week, new this week, all accounts (the agent, 2026-12-22). For now `app/supabase/checks/people.sql` counts them. Replaced by the owner's request for a whole page (2026-12-23), under Decided, Clubs.

- A longer list of blocked words, for usernames, club names and skater names alike (the agent, 2026-12-22, from the separate review of skater names). The list has 11 on purpose, so ordinary words aren't refused; some common insults aren't on it, and a word split into two long pieces passes.


- A Sessions icon that doesn't look like Practice's (the agent, 2026-12-13, at the owner's ask after the simulator check): three options drawn in `design/sessions-icon.html` (picture `design/sessions-icon.png`): A, a stack of dated cards in green; B, a calendar with a check in indigo (close to Ice's calendar); C, a clock with a list in cyan. The app's icon stays as it is until the owner picks.
- How the app's files reach the phone faster (the agent, 2026-12-13, fixing the owner's simulator findings): every page preloads all the modules it imports, written by `npm run sw` and checked by Vercel's build; a new version is fetched 4 files at a time at low priority; a tap on a button before the page's scripts have run is held and done once they have (`js/early.js`).
- The app icon choice is kept on this phone only, not in the account like the colour theme (the agent, 2026-12-11): each Home Screen icon belongs to one phone, and the choice matters only at the moment Skate Lodge is added there. It also stays when a skater signs out and clears the phone, like the theme. Inside the Home Screen copy, Look shows only how to change the icon, since a choice made there can't change it.
- The build plan for blade time, your skates, New ice session, the alert and skate shops (the agent, 2026-12-09): seven steps, in `LOG.md` under 2026-12-09. Its own choices: time counted from the practice log rather than kept as a running number, a clock past 4 hours starting from the booked minutes, the start time never sent anywhere, no home addresses for skate techs, and the village and doors kept on Home under the blade card.
- How shop suggestions are checked, after the separate review (the agent, 2026-12-09): a waiting suggestion is turned down by two skaters with the rink's stamp (or a coach), every answer counts toward 10 a day, suggestions nobody answers in 60 days drop off, a shop's name can't hold a street address, each link shows its site's name, and shop suggestions have their own off switch. Details in `LOG.md`, 2026-12-09.
- A "Join this club?" step before a club invite link joins (the separate review, 2026-12-04; the question is under Open questions, "From the bug hunt").

### Foundations

- Host on Vercel: the site, plus one small server function that keeps the AI key secret.
- Start from MySkate's plain JavaScript code. Do not rewrite it into a framework.
- Local first: the phone keeps working with no signal at the rink and syncs when it can.
- Split the data: each skater's private things (notes, costs, colors, settings) saved as one bundle; only what is shared goes in tables (people, clubs, roles, which coach sees which skater, session summaries, skill ratings, homework, measurements, rinks and check-ins, quests). A coach can then never read a skater's private notes.
- Name one tool per audience that must be excellent: Jump Lab for the skater, the skater page for the coach, quests for the club.
- GitHub Student Pack offers only for things the running app does not depend on (the agent, 2026-11-22). Tools for building and testing are fine, because nothing breaks when they end: GitHub Pro, Copilot, and BrowserStack or LambdaTest for a one-time check on other phones. Hosting, the database, sign-in, sign-in emails, the domain and secrets stay on plans that are free with no end date, or that the owner chooses to pay for. Doppler is the one pack offer among those, because its free plan covers the project when the offer ends. Claim an offer only when it is needed, since most terms start when claimed (from memory). Vercel, Supabase and Resend are not in the pack.
- Sign-in emails through Resend's free plan (3,000 a month, 100 a day, "free-forever", read 2026-11-22), set up as Supabase's email sender before anyone but the owner signs up. Supabase's own sender only reaches the project's team members, at 2 an hour, and its docs say it is not for real use. Resend needs a domain of our own to send to other people (from memory), which brings the domain forward. A free first-year domain from the pack makes sense only if the owner will pay the renewal: if it lapsed, sign-in emails would stop and anyone could buy the name.
- Clearing accounts that were never finished (the agent, 2026-12-28). Someone can sign up with another person's email, and that person then can't make an account. An account with no two-step sign-in and no username after 7 days holds nothing, so the nightly tidy could delete it and free the email.
- Passkeys (the agent, 2026-12-28): a sign-in that a password app saves by itself, with nothing to lose or type. Supabase has had them in beta since 2026-05-28. Whether the free plan has them, and whether they can stand in for two-step sign-in here, wasn't found out. Worth a try in the testing project after recovery codes.
- A check against sign-up robots before sign-ups open on the live site (the agent, 2026-11-29). With anyone 14 and over able to sign up, a script could make accounts in bulk. Supabase can ask Cloudflare Turnstile (free, no picture puzzles for most people) on sign-up, sign-in and password reset (from memory, not checked). Switch it on with the live "signups" switch, not before.
- A lost authenticator (the agent, 2026-11-29). Two-step sign-in is required, so a skater who loses their phone can't get in. Suggested: they write to Skate Lodge from the account's own email, give their username, and the owner removes their old authenticator in Supabase (from memory, a user's factors can be deleted from the dashboard or with SQL on `auth.mfa_factors`; not checked). At their next sign-in the page asks them to set up a new one, and every other device is signed out. Backup codes printed at setup are the other way; Supabase doesn't make them itself (from memory).
- On a phone last synced with another account, the cloud never offers that log to the new account (the agent, 2026-12-03; built that way with the cloud, so it can be changed). The line says "This phone was last used with another account", and only the You page asks, with "Only say yes if they're yours". (The "Not now" half of this suggestion was decided: see Decided, "Nothing waits on the phone longer than it must".)
- Tapping a reminder in the inbox opens its date, fundraiser or order (the agent, 2026-12-23, found in the iPhone simulator). Today nothing in the inbox opens anything. It needs a small database change, because the inbox doesn't yet say which one a reminder is about.
- Say when something couldn't be saved to the account (the agent, 2026-12-11, found while checking the music room against the testing project). Today a program, log entry or jump that the database refuses is skipped and counted, but the sync message only says how many were saved and brought down, so the skater never knows. Suggested: add "1 couldn't be saved" to "Synced: …", with a line on what to do (usually: update the app).

### The lodge and the pond

- Each tool is a place in the village: Jump Lab is a room in the lodge, the passport is kept at the front desk, badges are in the trophy room, club channels are the lounge, announcements are on the notice board, homework comes from the coach's office, and the pond is out the back.
- A visit shows the pond as its owner last left it. Nothing is live, so there is no need for a server that keeps everyone connected.
- Decorations are earned: levels, badges, stamps, and quests unlock them, so the level road has plenty to give.
- Only friends and clubmates can visit. No pond is open to strangers.
- A way to have both: the village lives in the home screen, the pond, the rewards, and the names of places. Starting a session switches to a plain "rink mode" with big type and plain cards, and the village comes back when the session is saved.
- The character's default outfit is leggings and a top, with a dress as an option (the owner's choice in MySkate's roadmap).
- One character everywhere: change it once and it changes on the pond, in the village, and in Jump Lab.
- The pond and village need drawings. Build them from a small set of pieces (trees, cabins, lanterns, benches, snow) that can be arranged many ways.
- Our own look and our own characters. Other games are inspiration for the feeling only.

### Jump Lab

- The video never leaves the phone. Only the numbers are saved to the account.
- Three tiers, because the parts are not equally achievable. Sure: air time, height, slow replay with a skeleton drawn over the skater. Likely: rotation count, rotation speed, landing checks. Reach: axis lean, naming the jump automatically, corrections.
- The skater says which jump they tried. Automatic labelling is then a bonus check.
- Corrections are worded as things to show your coach, not instructions.
- Two filming modes: "propped" (still phone, every measurement) and "followed" (someone holds the phone, fewer measurements, marked approximate).
- A website cannot change the iPhone camera's frame rate. It can read a clip's frame rate, then refuse it or accept it and mark the numbers as rough.
- The skater taps themselves in the first frame, so the app does not follow the wrong person.
- A short filming guide (side-on, close enough).
- Spins as well as jumps: revolutions, speed, and how far the spin travels.

- (the agent, 2026-11-29) Stamps before accounts: until phase 3, a card's stamps are keepsakes worked out from the phone's own history (first landed, sessions, tries, days in the making), not the passport's stamps or experience points, which only the server can award (Decided: nothing logged before signing up earns them). Once accounts and check-in exist, the passport stamp from that visit shows on the card too.
- (the agent, 2026-11-29) Your own jump in the same 3-D view. Jump Lab already measures 33 body points in 3-D (in metres, around the hips) on every frame it tracks, so the character can replay the skater's own attempt from any angle, and stand beside the card's model of the skill. One camera judges depth roughly, so this view is smoothed and marked "from your clip".
- (the agent, 2026-11-29) How to build the 3-D viewer: Three.js (MIT licence), shipped from our own site with a pinned hash like the tracking files. The character is made of faceted parts placed between the body points, which suits the low-poly look and needs no animation rig, and the same parts can be driven by a skill's key poses or by a tracked clip.
- (the agent, 2026-11-29) Motion for each skill, in this order: key poses set by hand for the first skills (waltz jump, toe loop, Salchow, a two-foot spin, forward crossovers), checked by a coach before skaters see them; then poses from a clean recorded jump by a skater who agrees, keeping only the points, never the video.

### The game

- (the agent, 2026-11-30) Numbers for what the owner approved: +5 XP for a session report; reports kept 12 weeks; morning is before 12, afternoon before 5 pm. "Usually quiet" from 2 reports when one answer is at least 60%; with 1 report it says "1 skater said quiet". Off-ice: at most one off-ice log a day and two rest days a week count toward the goal ring (so the ring can't be closed by rest alone), off-ice logs themselves earn no XP, only the challenges do, and logging off-ice needs an account (it's kept on the server, like XP).
- (the agent, 2026-11-30) The level road's rewards until the owner chooses: avatar colours (levels 2, 3, 5, 7, 11, 13, 16, 19), foil shine on stamps (8), passport titles (6, 10, 15, 20), sticker packs for the pond, later (4, 9, 12, 14, 17, 18); every level from 2 to 20 has one, shown on the road now and used when the pond exists.
- (the agent, 2026-12-05) Anyone may wear any cut of clothes; the guys' and girls' switch in the locker only chooses what it shows first.



- (the agent, 2026-12-24, all in the drawings `design/level-road.jpg`, `design/trophies-buddies.jpg` and `design/buddies.jpg`; the list itself is `design/play/levels.js`)
  - Double XP tokens come from: finishing your week, every 5th level, a first check in at a new rink, finishing a coach's homework, and a wrong ice time you fixed, as now. On the first Saturday of each month everyone gets one. At most 3 a week, and you can hold 3, as now.
  - The road goes to level 50 and no level is empty. Levels 2 to 25 cost what they cost now and keep what they give now. After 25 each level costs the same 1,300 XP, so level 50 is 48,700 XP in place of 63,700.
  - 24 blade buddies: 20 from levels, 4 from trophies (Reindeer for skating in December, Axolotl for 10 warm ups, Mushroom for 5 rinks, Snowman for the 25 minute trophy 10 times). One at a time skates with you on Home.
  - 8 trails your skater's blade leaves on the ice, and 7 moves they do on their lap.
  - The six sticker packs become real stickers for a friend's pond.
  - Time trophies count once each a day, on the server, while the app is open and being used, and never while an ice session is running, because the game is for before and after the ice.
  - Counts on more trophies: a finished week, a warm up first, a 90 minute session, a personal best, helping the club.
  - The trophies themselves in 3-D.
- (the agent, 2026-12-24, in the drawings `design/hatching-eggs.jpg` and `design/app-icons.jpg`)
  - Three taps open an egg, and it plays once for each buddy. With Reduce Motion on: a still picture of the buddy in its open shell. (The colored eggs weren't chosen, nor five of the icons: The S, Spiral, Penguin, Fox and Skater.)
  - Somebody who had picked an old app icon gets White skate until they pick again.
- (the agent, 2026-12-25, small choices made while building the level road; none was in a drawing)
  - Gold blades come with level 50.
  - The skater glides once each time Home opens, then rests on the still picture. It doesn't start while an ice session is running.
  - The Axolotl asks for warm ups on 10 different days, so ten in one evening isn't enough.
  - Friends and clubmates don't see the time trophies, or a count that includes them: how long someone spends in the app is for them alone.
- Hatches are earned only, never bought. No paid mystery packs: they work the way gambling does, at any age.
- A buddy arrives frozen in an ice cube that thaws with minutes on the ice, so it is not a copy of an egg.
- An album with empty outlines for the buddies not yet found.
- Rarity, with rare buddies tied to real milestones.
- Buddies grow as the skater keeps practising.
- Sparkly special versions.
- Build many buddies from few drawings: a kind, a color, and an accessory.
- Later: sets with an end date (a winter set), and giving a duplicate to a clubmate.
- The level road: one long view of every level ahead and its reward.
- Rest counts: stretching and planned rest days keep a streak alive, so a sore skater is not pushed onto the ice.
- Club quests: everyone's sessions fill one bar ("the club skates 100 hours in December").

### Rink passport

- A QR poster at the owner's home rink as a pilot partnership, beside the location check.
- A foil shine on stamps and rare buddies that slides as the phone tilts.
- (the agent, 2026-11-29, built in `0006_visits_per_session.sql` to carry out the owner's decision above) The numbers: a check-in at the same rink counts as a new visit once 45 minutes have passed since the last one there (two check-ins for one session still count once), and at most 3 different rinks in 4 hours (more sessions at a rink already checked in at are always fine). Change either number if they don't fit real sessions.
- (the agent, 2026-11-29) An empty slot names the nearest rink not yet visited, worked out from the home rink's place, never from where the skater is.
- (the agent, 2026-11-29) The plain avatar's colour: the skater picks one of 10 (each checked for an easy-to-read letter, 5:1 or better), starting from one picked from the username.

### Rink schedules

Where the schedules come from:

- MySkate already has most of the skater's side (`../MySkate/js/ice.js`, with tests): one week of sessions from all your rinks, filters by type and rink, My picks, a warning when picks overlap, and a reader for calendar files that handles repeats and cancelled dates.
- What stopped MySkate going further was having no server. Skate Lodge has one, so a rink's public calendar address can be read automatically, every few hours, with the same reader.
- One shared list of rinks (name, city, place on the map, a link to its schedule page, its calendar address if it has one, and the day its schedule was last confirmed). The rink passport needs this same list for its stamps, so build it once for both.
- "Rinks near me" needs a starting list. OpenStreetMap has ice rinks marked and could seed names and places (MySkate found its free servers unreliable, so copy the list once; do not depend on it live).
- A rink of your own that only you see stays possible, as in MySkate. Offering it to the shared list is a shared update like any other (see below).
- Always show where a schedule came from and when it was last checked, with a link to the rink's own page. A wrong time sends a skater to a closed rink.
- Give each skater a private calendar address for their picks, so their phone calendar can still follow along, with only the sessions they chose.
- Reach: point the app at a rink's schedule page, PDF, or a photo of the printed schedule, and the AI drafts the sessions for a person to check. The draft then goes through the same checks as any shared update. The photo is read and thrown away; nobody else ever sees it.
- Only read what a rink publishes openly. No reading behind a login, and no copying a booking system's pages against its rules.
- How many is "many times": ten approved drafts in a row for that rink. One correction, or one "This is wrong" report that turns out to be right, puts the rink back on approval until it has ten in a row again.
- A draft that goes live on its own is still marked as read from the rink's page, so a skater can tell it from one a person confirmed.

Keeping shared updates safe (the owner asked for protection against malicious, inappropriate, and junk updates):

- Nothing to upload and almost nothing to type. A shared update is made of choices: the kind of session from a fixed list, the day, the start and end time, and a price as a number. No free text, no links, no pictures. Inappropriate words have nowhere to go. A note, if wanted, comes from a short fixed list ("Holiday hours", "Cancelled this week", "Moved").
- The one place for typing is the name and city of a new rink. A new rink waits for a coach or club admin to approve it, and is matched against the map list first.
- Only skaters who have that rink's passport stamp can update it. The stamp means they were really there, which strangers and troublemakers were not.
- Who can approve a proposal: one other skater with that rink's stamp, or a coach or club admin. The skaters who picked that session are the ones asked "Is this right?".
- Coaches and club admins can update directly, because the club has vouched for them.
- Plain code checks every update before anyone sees it: real times, an end after the start, a sensible length, no copy of a session that is already there, and no date far in the future. Removing a large part of a rink's schedule at once always needs a coach or club admin.
- A limit on how many updates one skater can make in a day.
- Every change is kept in a history (who, what, when), and anyone trusted can put the last good version back with one tap.
- A "This is wrong" button on every session. Enough reports hide the change and put the old one back until someone trusted looks.
- Trust is earned and lost: updates that others confirm make a skater's next ones go through faster, and updates that get undone take the right to update away.
- Where a rink's own calendar is read automatically, the calendar wins. A skater can only report that the page differs.
- The server enforces all of this, in the database's own rules. The page in the browser is never trusted.

Alerts and the thank-you:

- An alert only goes out for a change that is confirmed or comes from the rink's own calendar. An unconfirmed proposal never cancels anyone's plans; at most the session shows "may have changed".
- The alert says where the change came from ("from the rink's calendar", "confirmed by a coach", "confirmed by 2 skaters").
- No token for changing something back and forth, and none for an update that is undone as wrong.
- (the agent, 2026-12-02, from the security review; built in `0018` because each closes a hole in the approved plan, undo on the owner's no) Limits beyond the approved numbers: a coach's or club admin's own cancellations, 10 a day; undo, 20 a day; at one rink in a day, at most 6 new sessions and 6 cancellations from skaters who aren't coaches; the same skater confirms the same skater's changes at most once a week; a suggestion waits at most 3 days; at most 300 picks; "It reached N skaters" counts only skaters who turned "count me" on, and shows a number only from 3; Rink Keeper counts only changes someone else confirmed.

- (the agent, 2026-11-28; for Phase final) While the rinks haven't answered: build the scheduled job and test it from start to finish on a public Google Calendar the owner makes, holding made-up sessions. That needs no one's permission. When a rink says yes in writing, switching it on is one setting (the date in `terms_checked`). Also: a short, friendly follow-up email to each rink, perhaps after a coach who teaches at both introduces the owner to the person who runs the calendar.
- (the agent, 2026-12-06, after the rinks' yes) A short thank-you email to the five that use a booking system (Sno-King, Kraken, Lynnwood/Olympicview, Tacoma Twin, Everett), asking for a calendar link (iCal, or a Google Calendar they share to), drafted in `outreach/rink-emails.md`. Sprinker needs no email: the owner copies the county page's "Subscribe to iCalendar" link for category 173 ("Parks & Recreation - Ice Lights", Sprinker's skating sessions) and it goes in as a source; the reader already reads calendar files.
- (the agent, 2026-12-06) Bellevue's hours are mostly fixed for the season: enter them by hand as a weekly pattern, rather than pointing the page reader at a page for hours that rarely change.
- (the agent, 2026-12-13, built on `kraken-reader`; undo on the owner's no) Choices made while building the Kraken reading: every Kraken session gets our own fixed name (Open, Aspire, Competitive and Collegiate/adult freestyle, Ice dance and testing, Public skate, Sensory-friendly skate, Adult skate (21+), Stick and puck), never the rink's wording; left out are hockey drop-ins and goalie clinics, tot play hour, classes, watch-party skates, FIT skates, and sessions only some skaters may join ("Female only", "14 and under"); ice dance and testing shows as Other; the weekly freestyle pattern is not laid out on the season calendar's special-event days (the show, December 7 to 20, and April's competition simulations) or its days off, and steps aside while the dated freestyle calendar was read in the last 36 hours (the public specials do the same for the public calendar); the browser reads four weeks of each calendar, three times a day, and blocks the page's analytics so a robot's visit isn't counted in the rink's numbers.

### Friends and the rink map

The safety rules for the map are in `SECURITY.md` and are now the project's rules. What is left here are the agent's ideas about how it feels to use:

- A starting list of statuses: with my coach, working on jumps, working on spins, edges and skills, running my program, just skating, open to skating together, and heads down (please do not disturb).
- "Open to skating together" is the one that makes new friends: it puts a small mark on your avatar, and two skaters who skate the same session earn the skate-together bonus that is already planned.
- If you ask for it: a nudge when a skater you share with arrives at the rink you are at.
- The map is our own drawing of the region with each rink as a little arena, not a map from a map company. That keeps the lodge look and means no other company learns who looked at which rink. Rinks that are not on the drawing are in a list beside it.
- Online, away, and offline for friends, with a way to appear offline.

### What sets Skate Lodge apart (the agent, 2026-11-20)

The owner noticed many new figure skating apps and asked what would add more value than what is out there. The agent studied 44 apps from their App Store descriptions (read on 2026-11-20; no app was used). The short answer: be the app that knows the rink, and make Jump Lab win on honesty. None of these is decided.

One rule every idea below depends on: a check-in record (which session, what time) stays on the phone, or on the server for a few hours at most, then becomes counts or yes-or-no flags that are deleted once used. Only the stamp stays: the rink, the first visit, and a count.

1. ~~The log that is already written.~~ Decided by the owner on 2026-11-29 (see Accounts). After skating, most of the session is filled in from the session picked and the check-in; the skater taps or says outcomes from a fixed list.
2. Filming marks at each rink. One to three agreed spots on the boards per rink, so everyone films the same skill the same way, and history compares like with like. Each mark keeps only plain numbers, never a picture.
3. The weekly test skate. The same three skills each week; the result is the middle reading of the attempts, shown with their spread.
4. Four steps to gold. Tried, landed (silver), steady, and passed by a coach (gold). This changes the Decided rule that a card turns gold on the first landing.
5. Lessons that move with the ice. A coach puts lessons on real sessions, sent as requests the student accepts, so when the ice moves, the lessons move with it.
6. The lesson card. Before a lesson the coach sees one card per student, built only from lines the skater turned on. Never the rink, start time, or session.
7. Tonight's plan fits tonight's ice. A packed public session leads with edges and spins; a quiet freestyle leads with jumps.
8. How sure are we. A page of plain counts of how often each measurement was right, starting with the owner's own clips.
9. The virtual camera bench. A research tool: film a card's 3D skeleton with a pretend camera from many places, to learn how much the camera alone moves a number.
10. The rink desk. A free account for a rink's front desk to confirm its week, fix a session, or post a same-day notice from a fixed list.
11. A year frozen into your pond. Each week skated freezes a ring into the pond; at the season's end the pond makes a season book on the phone.
12. Ice wanted. A club admin sees which sessions members pick and which empty times they would skate, as evidence when buying ice.

The scoring approach behind ideas 2, 3, and 8: keep "measured" (what the camera sees, as a range, with "not measured yet" when it cannot tell) apart from "graded" (a coach's call). Check every clip first: 60 frames a second, the skater a quarter of the picture or more, a still phone, steady points. Bring measurements in by evidence: turns per second in mid-air first; air time and held positions after the owner's propped clips are tested; spins later.

### Skate shops and names (the agent, 2026-12-24)

- Ask Learn to Skate USA and U.S. Figure Skating for written permission to name the levels. The owner would send it. Asking is still the surest answer to the copyright worry too, since the levels follow its order.
- The app's own Night ice look for a phone that is in dark mode, unless the skater picked a look (the agent, 2026-12-24).
- Show shops waiting for a second skater on the owner's Reports page. Today nobody is told: a suggestion waits on the Skate shops page for skaters of that rink.
- Ask Skates U.S. whether it minds the badge. Its terms keep its marks and its dealer list to itself; the badge says one fact in plain text and copies neither. The owner would send it.

### Clubs and safety

- Bringing the team's own events over from their Google Sheet to the club calendar (the agent, 2026-12-29): not drawn, not built, and the owner hasn't been asked how yet.
- Coming back on new accounts after being reported (the owner asked, 2026-11-30; the agent suggested three answers, and the owner chose "None of these yet"): keep a scrambled form of a closed account's email for a year, with Gmail's dots and +tags counted as the same address, so it can't sign up again; a 3-day settling-in period before a new account can send friend requests or visit ponds; and, after a report, offering "only clubmates and friends of friends may ask me". What already limits it: a new email, its confirmation, two-step sign-in and a username each time; invite-only sign-ups for now; no messages, and friends only by an accepted request.
- Answered by the owner, 2026-12-22 (friends may message each other). It was: channels only, no private messages. (This was suggested when children were expected. The owner's own worry was bullying, which adults do too. Whether friends can message each other is now an open question.)
- Messages, in `MESSAGES.md` (the agent, 2026-12-22), none answered yet: a forward names its writer and channel only to people who can read that channel; Skate Lodge opens a message only when it is reported, and writes down each opening; links in messages aren't tappable at first (answered: the owner asked for links the same day).
- Messages, added while building (the agent, 2026-12-22, after the separate security review), built this way unless the owner says otherwise: a club's channels take new messages only while it has four or more members (answered in part by the owner the same day: not for UW Figure Skating), whatever their ages, so an adult and a teen can't be alone in one and a closed channel tells nobody's age; a deleted message disappears at once but its words are kept 14 days so it can still be reported; a chat that closed can still be reported, and so can a channel that was deleted or left, for 14 days; a club admin sees an empty place where someone hidden from them by a block wrote, so they can delete it (it hints at the block).
- Club presidents, from the security review (the agent, 2026-12-22), neither answered: a member says yes before they become president (today it happens at once, and they can hand it on); and a president's changes to rink times wait for a second person, as a skater's do (today they go live at once, by the owner's choice of 2026-12-02 for "club admins").
- Club channels, from the two security reviews (the agent, 2026-12-22), built this way unless the owner says otherwise: someone removed from a club can't come back by the link at all, only by an invite of their own; pausing an account hides what it posted as the club; and photos stop when one person holds about 40 MB (roughly 70 photos), one club 125 MB, or the whole site 250 MB, because the free database holds 500 MB. When photos are used a lot, they need a bigger plan or a last day.
- "Messages" in the All menu (the agent, 2026-12-22). It isn't there yet, because the owner approved that menu's order. Messages opens from Friends, a friend's card and the club page.
- A report button and a block button, everywhere one skater can see another.
- Standard encryption (in transit and stored) with moderation, not the kind that hides messages from club admins.
- Build chat last, after announcements and comments on homework.
- Signing up means saying you are 14 or older, and the terms say so. Nobody can check an age on a web page, so there is also a way to report an account that seems to belong to someone younger, and such an account is closed.
- Join a club by an invite from its coach or admin only.

### Notifications

- The bell with an inbox on every page.
- Alerts when the site is closed work on an iPhone only if the site is added to the Home Screen, so make the site installable.
- Only tell the skater about things they earned or were sent. No "come back" messages.

### Look and feel

- Every animation has an off state for people who ask their phone to reduce motion (a MySkate rule).
- Keep MySkate's clean rink look as the base and add color through the collectibles.
- (2026-12-03) December lines go only to skaters who have skated in the last two weeks. Someone coming back from a break or an injury gets the gentle group instead.
- (2026-12-03) A skater can mark a test or competition day, so the app can cheer them on that day. Nothing records such a day yet.
- (2026-12-03) In the journal theme, the handwriting font is for headings, notes and doodles only. Lists, times and buttons keep the plain font, and the rink screens drop the notes and doodles.

### The AI coach

- Keep Artifact 3's pattern: the model answers in a fixed shape and plain code checks the answer.
- Artifact 3 runs on the owner's own Claude Code sign-in, which only works on the owner's computer. A hosted coach needs a paid key held on the server and a limit per skater.
- The coach's best new job is explaining Jump Lab's numbers.

### Privacy page

- Written in plain language, with a short terms page beside it.
- It says what is collected and what never is, who can see what, who it is for (skaters of 14 and over), how the rink map and sharing where you are work, how chat is moderated, and how to export and delete your data.

### Order of work

Replaced on 2026-11-22 by the phased plan in `BUILD.md`. The owner said "start building" the same day, which made it the plan, with its stack defaults: Vercel, MySkate's plain JavaScript, two Supabase projects, email and Google sign-in, rink mode for the working screens, and local first. The old order put accounts and the rink list in the week of 11-16, and none of it was built.

### From the fourth sweep (the agent, 2026-12-25)

- When a president's account is deleted and nobody was named after them, should the club choose its next president by itself (the vice president, or whoever has been on the board longest)? For now the owner's list says the club needs one, and the owner names them.

### From the seventh sweep (the agent, 2026-12-28)

- [ ] About 39 links between tables have no index. It makes no difference at today's size, but deleting an account or a club would slow down with many thousands of rows. It would be one small migration.

### From the sweep fixes (the agent, 2026-12-13)

- Both items were answered by the owner the same day: see Decided, "From the sweep, 2026-12-13".

## Open questions


- Answered 2026-12-09 (see Decided, Asked for on 2026-12-09): blade time. New ice session counts the time for you and adds it at the end, with minutes to add or take away before saving; several pairs of skates, each with its own blades; and only the two blade kinds, classic and carbon frame.

- The program journal (2026-12-12): should a skater's linked coach be able to read a journal page the skater chooses to show them? It would follow the coach rule already decided (the coach sees only what the skater turns on, and unlinking ends it at once). Until the owner says yes, the journal is the skater's alone.

- From the bug hunt (2026-12-04), each to settle before the part it touches changes again:
  - Coach homework never reaches the skater's plan for tonight; it shows on Practice under "From your coach". Should a coach's homework also add itself to the plan? The coach's page now says where it shows instead of "Added to their plan".
  - A plain skater (not a coach or admin anywhere) can open the Coach page and sees "No students yet". Should the page say it is for coaches, or should the menu hide it from skaters?
  - The "You asked" list on Friends has no block or report button, unlike every other avatar. Should it get one?
  - The privacy page was rewritten to say what friends, clubs, coaches, shared schedules, blocks and reports keep and who sees them. Its words need the owner's read.
  - Skating facts on the skill cards, for the owner or a coach: which way the backward cards travel for their edge; the back outside pivot drawn skating forward; which way the forward pivot circles; the tracings and pick marks; and the edges named in the mohawk sequences and the backspin entry.
  - Also for the owner or a coach: the "Forward skating width" card for adult level 2 opens the March card. Is that the right card?
  - A club invite link joins with one tap, with no "Join this club?" step, and a coach's invite also makes them the skater's coach (skaters of 13 to 17 included). The separate review of 2026-12-04 suggested asking first: "Join this club? An invite from a coach makes them your coach", with Join and Cancel. Should it ask? (A waiting code now goes with any sign-out, so the next person to sign in on that tab isn't joined with it.)
  - Time badges ("Ten hours on the ice", "Long haul") now count each session's whole time, up to the log's 600 minutes, as their names say. Before, each session counted at most 2 hours. Time is what the skater types, so one long session can now earn "Ten hours", and badges show on profiles. XP is unchanged (still up to 2 hours a session). Keep the whole time, or go back to 2 hours a session?
  - A log full at 2,000 sessions: Save now says the log is full and keeps everything (it used to say "Saved." and quietly drop the oldest). Sessions brought down from the account past 2,000 are still dropped without a word. Is 2,000 right, and what should a full log do?
- From the second look (2026-12-05), choices the agent made while fixing, each for the owner to keep or change:
  - The last admin of a club can't leave while others are still in it (they can remove members or invite another admin first). The separate review noted a teenage admin wanting to get away from someone would have to remove everyone. Keep the rule, or let the last admin leave and the club go on without one?
  - Unchecked skill cards now show to club coaches and admins (not only coaches with students). They are only hidden on the page: the cards' words ship to every browser. If they must stay private until a coach checks them, they need to come from the server. Answered 2026-12-23: every skater sees every card.
  - A lower weekly goal always starts next week, so someone who raises it by mistake on an empty Monday can't lower it until next week.
  - Undoing a change as wrong takes its Fresh Ice token back only while the skater still holds one; a spent one stays spent.
  - "You asked" keeps up to 100 names a skater asked for, and a decline or block doesn't remove one, so the asker can't tell.
  - A new waltz jump is saved as level 1, whatever the level picker shows.

- Answered 2026-12-03 (see Decided, Look and feel): words of encouragement: where do they go? All three places: home, after saving, and a reminder the skater turns on.

- The UW team theme (2026-12-03): the owner says they have full rights to the UWFS logo, which answers it for the logo. Still to settle: the theme's name, and whether it is called official.

- Answered 2026-12-11 on the simulated iPhone (iOS 27.2), not yet on a real one: choosing the app icon (2026-12-03). The iPhone takes the icon the page names at the moment Skate Lodge is added to the Home Screen, and doesn't change it afterward. The Home Screen copy keeps its own data, apart from Safari, and deleting it deletes that data (iOS says so when you delete it). So the icon changes only by deleting Skate Lodge from the Home Screen and adding it again, and the app says so (LOG.md, 2026-12-11).



- A library of skills from real skaters, for later (the owner's idea, 2026-12-01: "Maybe something to think about later on?"). Skaters film themselves doing a skill; once enough examples exist, each skill's motion comes from real coach-approved examples instead of poses we set by hand, so the library grows to every skill and stays accurate. Each card gets a button: "Is this inaccurate? Send a better example." For now, cards are made one by one as a base. To answer before it's built: (1) the owner suggested the app could fix a card "on the spot"; the agent recommends instead that a sent example waits for a coach to approve it, because one wrong or mischievous upload would otherwise change what every skater learns; (2) only the skeleton points would be sent, never the video, as the open question on giving single attempts already says; (3) who may send (adults only, as in that question?), and what they get for it: XP, a thank-you sticker and an "example by …" credit on the card (the owner liked all three, 2026-12-01).

- Skate Lodge has not been checked against Google Play or trademarks. skatelodge.app and skatelodge.com looked free on 2026-11-14, which is not proof.
- Does a club have one shared pond that everyone's practice builds up?
- Rink schedules: six of the rink sites looked at keep their schedule in a booking system with no calendar address, though each shows it on an open page (see the rink survey below). The page reader is in, and rinks are not told when it only reads their open page. Still open: the sites' terms of use have not been read, and that should happen before the reader runs against a real rink. Which rink do we ask first for a calendar address? The owner knows coaches and clubs who could ask.
- The Kraken rink's terms of use (read 2026-12-05) forbid robots and any automatic access to its site, monitoring included, without written permission. So the page reader must not read the Kraken rink's schedule page unless the rink agrees in writing. Asking it for a calendar address is now the only way in. **Update (the owner, 2026-12-13):** the Kraken Community Iceplex gave the app full permission to read its schedule, in writing, by email to the owner, and wants to see the app once it has full functionality. No blockers from the rink. The owner, same day: "Please accept the yes as a yes." The written yes covers reading Kraken's whole schedule, including the calendars DaySmart fills in on the rink's own pages; no further ask to the rink or to DaySmart is needed. **Built 2026-12-13** on the branch `kraken-reader` (not merged): both ways, behind the `page_reader` switch (LOG.md, 2026-12-13).
- Answered 2026-12-02 (see Decided, Rink schedules): shared updates: who may propose one (the suggestion is skaters with that rink's stamp), and is the helper's username shown to everyone?
- Is the rest of the safety list under Suggested approved, or only the proposal-and-approval part?
- Do you want four steps to gold (tried, landed in frost silver, steady, coach-passed in gold) in place of gold on the first landing?
- For cue cards, keep the coach's own words with a length limit, an admin-visible history, and report and block, or limit cues to the list only? And are you happy for homework and coach corrections to be picks from lists?
- Should the coach see only the lines a skater turns on, off by default, shown the next day or as weekly totals (weekly totals by default under 18), never rink, start time or session?
- Voice through Safari may send audio to Apple, and our page's rules cannot stop that. After a test on a real iPhone, which do you want: speech recognition that runs on the phone (if it works), an exception, or tapping only?
- Should a second phone be able to film a test-skate try (recorded in the page, measured and thrown away, never saved, with its owner not stored)? Adults could let a friend approved both ways join. Under 18 it would be off until the SafeSport check, then only the linked coach or a friend also under 18. Is that acceptable, or should it be adults only, or left out?
- Do you agree to the one rule for check-ins: check-in records kept a few hours at most, then only counts or yes-or-no flags deleted once used, with the stamp kept as rink, first-visit date and a count?
- Can you ask the coach you know two things: what they want to see before a lesson, and whether they would put their lessons on rink sessions, sent as requests their students accept, so lessons move when the ice moves?
- Answered by the owner, 2026-12-22: no domain and no email sender for now, because of the cost. **Which domain?** (Asked again 2026-12-22, when the owner said "set up the email sender next". Resend won't send to other people without one; read on its own page.) It was: before anyone but you signs up (phase 6's invites at the earliest), sign-in emails need a real sender. Buy a domain (about $10 to $20 a year, from memory) and use Resend's free plan? Or send from a separate free Gmail account with no domain (free, but a Gmail sender looks less trustworthy, and its app password opens the whole mailbox)?
- Should the 'How sure are we' page be public, starting with raw counts from your own 3 to 5 propped clips and no rate until there are dozens of known answers, with per-rink and per-mark figures shown only to signed-in users?
- May adult skaters give single attempts (skeleton only, kept in a locked table in the real Supabase project, checked by a server job that returns totals only, never in the repo or CI) to grow the known answers, in return for XP and a thank-you sticker?
- Would the clubs and rinks you know want an 'ice wanted' page and a free rink desk account, and how should a rink prove it speaks for the rink?
- Should a rink desk's fixes and same-day notices wait for a coach or club admin of that rink to approve them, as planned, or go live at once? Going live at once would change the Decided rule that a shared update needs someone else's yes.
- Apple sign-in needs Apple's paid developer account (about $99 a year), even on a website. Pay for it, or launch with email and Google?
- (Answered, 2026-12-22: "Just sign in, like Slack": the server holds the key.) Chat encryption: the kind only the people in a chat can read would stop admins from moderating. Which matters more?
- Who checks the privacy policy?
- How is the hosted AI coach paid for?
- Is Vercel the host?
- Jump Lab: what do the owner's real clips show? This decides how much of the three tiers is realistic.
- What does a coach want to see about a student between lessons? (Ask one.)
- Partnering with rinks so a stamp is earned after buying a session, or redeemed at the front counter. How would that work?

- The 3-D skill viewer: which instruction videos did the skating friends like? A screenshot of the model helps match the feeling (it is not copied). Which skills come first? Where does each skill's motion come from: poses set by hand and checked by a coach, a recorded jump by a skater who agrees, or motion-capture data with a licence that allows it?

## Jump Lab test: body tracking on three real clips (2026-11-16)

A test, not the app. The code is in `spikes/jump-lab/`. The clips, the tracked points, and the pictures stay on the owner's Mac and are never committed, because they show other skaters.

The clips: three iPhone videos filmed from the stands at an event, looking down at an angle and following the skater, who fills a quarter to two fifths of the height of the picture. 60 frames a second, HDR, phone upright. Two are one jump each (3.7 and 2.6 seconds). The third, a whole program, has not been tracked yet.

What worked:

- The tracker (Google's MediaPipe pose model, running in Chrome) found a body in every frame of the first clip (223 of 223) and all but one of the second (156 of 157).
- The skeleton sits on the skater, also in mid-air while turning fast. The agent looked at twelve frames with the skeleton drawn over them.
- Turns can be counted. Seen from the camera, the width of the shoulders swings through zero twice in every turn. In the first clip that gave seven half turns in the air, evenly spaced: about 3.7 turns, 4.7 turns a second on average and 5.4 at the fastest. This was the part the agent had expected to be only "likely".
- HDR video and Chrome on the Mac are fine together.

What did not, or not yet:

- Air time is only rough when someone follows the skater with the phone. "Feet together and legs long" gave 0.83 and 0.85 seconds, which is probably too long by a few frames at each end. So no height was worked out: from those times it would come out near 85 cm, which is not believable.
- At the takeoff the picture blurs and the points jump about. In the second clip that added false half turns (it claimed 4.9 turns). The count is good in mid-air and poor at the edges.
- The tracker's own sense of depth, used to tell which way the shoulders face, counted too many turns. The simple width of the shoulders was better.
- It looked slow at first (a fifth of a second for each frame). That turned out to be the test code, not the tracker: see the second round below.

A second round, the same evening, on more clips:

- The slowness was the agent's own test code waiting too long between frames, not the tracker. Fixed, it tracks about 26 frames a second on this Mac without the graphics chip, with the same answers. The graphics chip made little difference.
- Two more single jumps gave clean readings: six evenly spaced half turns (about 3.3 turns, 5.9 turns a second, roughly 0.58 seconds in the air), and five (about 2.4 turns, 3.8 turns a second, roughly 0.65 seconds). The skeleton sat on the skater in mid-air in both.
- The size of the skater in the picture matters most. In the single-jump clips the skater fills a quarter to two fifths of the picture's height, and it works. In a whole program (200 seconds tracked) the skater fills about 18%, and in an 18-second clip about 14%. There the body is still "found" in over 95% of frames, but the points are loose: the search for bursts of turning raised about forty alarms in the program, most with speeds no person can turn at. About eight looked like real jumps (three to seven half turns at 3.3 to 5.1 turns a second, feet together). In a spin, with the skater small, the skeleton was simply wrong.
- So the rule of thumb so far: the skater should fill at least a quarter of the picture's height. That belongs in the filming guide, and the app should say so when a clip is too far away.
- The whole program, tracked again once the file was back (all 250 seconds, 15,029 frames, a body reported in 99.6%): the search marked seventeen bursts as jumps. The agent then drew a close-up of each and looked. Seven show a skater in the air with arms pulled in and feet together (at 0:24, 1:33, 2:09, 2:12, 2:14, 2:29, and 2:45). Three could not be judged because the tracker had lost the skater in that frame. Seven were wrong: the opening pose, a turn near the boards, one unclear, and four pieces of the spin that ends the program.
- So on a far-away, followed program the search finds real jumps but raises as many false alarms as true ones. It needs two things: to throw out bursts whose speed is impossible, and to treat a long run of turning as one spin.
- New weakness: words and logos painted on the ice. In one frame the skeleton was drawn along the letters, not the skater.

What this changes:

- Turn counting and rotation speed moved up to "sure" after this round, then back to "likely" after the third round below.
- Air time and height stay "sure" only for a propped phone, and that has not been tested, because none of these clips is propped. For followed clips they need a better way to find the takeoff and the landing.
- Still to do: the owner's own single jumps, from the side with the phone propped; the long clip; a real iPhone in Safari; and speed.

### Third round: nine jumps whose answer is known (2026-11-17)

Nine single jumps from Wikimedia Commons, each named in its title, so the right number of turns is known (credits in `spikes/jump-lab/CREDITS.md`). Filmed from the side at ice level, the skater filling a third to a half of the picture's height. All nine turned out to be 30 frames a second, not 60.

| Jump | Should be | Counted | Verdict |
| --- | --- | --- | --- |
| Triple Axel (Glenn, 01) | 3.5 | 3.5 | right |
| Triple Axel (Glenn, 02) | 3.5 | 2.6 | under by 0.9 |
| Triple flip (Brown) | 3 | 2.0 | under by 1.0 |
| Triple loop (Glenn) | 3 | 2.3 | under by 0.7 |
| Triple Lutz (Siao Him Fa) | 3 | 3.7 | over by 0.7 |
| Triple Salchow (Kim) | 3 | 2.6 | within half a turn |
| Triple toe loop (Andrews) | 3 | 3.2 | within half a turn |
| Quad toe loop (Siao Him Fa) | 4 | 2.9 | under by 1.1 |
| Quad Salchow (Tomono) | 4 | 3.0 | under by 1.0 |

- 3 of 9 within half a turn. The average miss is 0.65 of a turn, and the misses lean low: six of nine undercount.
- The skeleton sat on the skater in mid-air in all nine (one frame from each, looked at by eye). Finding the body is not the problem.
- The way of counting matters more than its settings. Counting from the width of the shoulders, at three different thresholds, gave the same answers. Counting from the tracker's own sense of depth was worse (2 of 9 at best).
- What 30 frames a second costs: the agent counted the owner's three 60-frame clips again using only every second frame. Two came out about the same; the third went from 3.3 turns to 5.0, because the time in the air was found wrongly. So a lower frame rate makes the takeoff and the landing harder to place, which is where the turns before and after the counted half turns are added.
- The likely reason for the undercount, not yet proven: at 30 frames a second a triple turns about one sixth of a turn between frames, so the moment of takeoff and of landing can each be a frame off, and part of a turn is lost at each end. A quad loses more.
- What it means for the plan: counting turns is right on some jumps but not reliable yet, so it moves back from "sure" to "likely". The 60-frame rule for Jump Lab is now backed by a test, not only a guess. The next fix is finding the takeoff and the landing from the blade and the free leg, not from "feet together, legs long".
- Still untested: the owner's own single jumps, filmed at 60 frames a second from the boards with the phone still.

### Fourth round: two 60-frame programs (2026-11-28)

Two programs a friend shared, tracked with the same test (`spikes/jump-lab`), and scored with the app's own counter (`app/public/js/jump/turns.js`). Numbers only: the clips stay on the owner's Mac, and no skater is named.

**A televised senior short program from 2017, 60 frames a second.** Its official scores list every element, so the answer is known: four jumps in three passes, a triple Axel, a triple flip followed by a triple toe loop, and a triple Lutz.

| Jump | Should be | Counted | Range shown | |
|---|---|---|---|---|
| Triple Axel | 3½ | 2.9 | 2½ to 3½ | under by 0.6; the range holds it |
| Triple flip | 3 | 3.2 | 3 to 4 | within half a turn |
| Triple toe loop | 3 | 2.5 | 2½ to 3½ | within half a turn |
| Triple Lutz | 3 | 2.8 | 2½ to 3½ | within half a turn |

- 3 of 4 within half a turn, and the range held the right answer all 4 times. On the nine 30-frame clips (third round) it was 3 of 9, which supports the guess that 30 frames a second loses part of a turn at each end.
- The search for jumps: of the 4 real jumps it called 3 "a jump". It called the triple Axel "a turn or steps", because the feet looked together in 59% of its frames and the line is 60%. It also flagged 13 moments that were not jumps (spin entries, footwork, two small leaps and one replay after the program), and flagged the flip's entry as well as the flip.
- The body was found in 93% of the video's frames (the broadcast includes the time before and after the program).

**A Sectionals free skate, 60 frames a second.** No official answer could be reached, so the jumps were named by the agent from the frames: a toe pick behind means a toe loop, flip or Lutz; no toe pick and a seated takeoff means a loop; a forward takeoff means an Axel. Flip and Lutz differ only in the lean of the edge, which could not be seen at this distance. To be confirmed by someone who knows the program.

| When | The agent's reading | Jump Lab called it | Counted (range) |
|---|---|---|---|
| 0:51.9 | a toe-pick jump (flip or Lutz), hand down or fall on the landing | a jump | 3.2 (3 to 4) |
| 1:10.6 | an edge jump (Salchow or loop), hand down or fall on the landing | a turn or steps | 2.0 (2 to 3) |
| 1:24.9 then 1:26.5 | a toe-pick jump (likely the Lutz: a long reach back), then a toe loop | a jump, a jump | 2.8 (2½ to 3½), 2.9 (2½ to 3½) |
| 2:29.1 then 2:30.7 | an Axel (forward takeoff), then a toe loop | a jump, a jump | 1.5 (1 to 2), none found |
| 2:33.1 | unclear: a small jump or a turn | a jump | 2.3 (2 to 3) |
| 2:42.8 | a toe-pick jump (flip or Lutz) | a jump | 2.5 (2 to 3) |
| 3:00.6 | likely a loop (seated takeoff, no toe pick) | a turn or steps | 2.1 (2 to 3) |

- The body was found in 99.7% of frames, and the skater filled 48% of the picture's height at the middle of the range.
- Two likely jumps were called "a turn or steps" (feet together in 50% and 51% of frames). Two spins were found as spins. Four other flags were footwork or the end of the program.

**What this says to fix next:** the search's "feet together" line misses real jumps that sit just under it, and spin entries and footwork pass it. The two counting fixes planned for phase 0 (throw out impossible speeds; find the takeoff and landing from the blade and free leg) should be tried on these two programs first, because one of them now has a known answer at 60 frames a second.

## Rink survey: how nine rink sites near the owner publish their schedules (looked at 2026-11-15)

The owner listed nine rink sites around Puget Sound (eleven rinks, because Sno-King has three). The agent read each site's home page and schedule pages once, on one day. Systems change, so check again before building on any of this.

| Rink | Where the schedule lives | Can a server read it today? |
| --- | --- | --- |
| Kent Valley Ice Centre (Kent) | Google Calendar, one calendar for each kind of session (public skating, freestyle) | Yes. Both calendars were downloaded and read. |
| Bremerton Ice Center (Bremerton) | Google Calendar, one calendar holding everything; sign-up is in DaySmart | Yes. Downloaded and read. It needs sorting (see below). |
| Sprinker Recreation Center (Parkland) | Pierce County's website calendar, with a "Subscribe to iCalendar" link | Maybe. The county's site refused the agent's automatic request, so it may need the county's permission. |
| Kraken Community Iceplex (Seattle) | DaySmart, a booking system, shown on the rink's own pages: a public and drop-in calendar, and a separate monthly freestyle calendar. The freestyle season calendar is also a PDF. | No calendar address. The pages are open to any visitor. Read with the rink's written yes since 2026-12-13 (branch `kraken-reader`): its plain pages by the page reader, its two DaySmart-filled calendars in a real browser on GitHub. |
| Sno-King Ice Arenas (Renton, Snoqualmie, Kirkland) | DaySmart, shown as a week view on their own site, with a filter for the rink and for the kind of session | No calendar address. The page is open to any visitor. |
| Tacoma Twin Rinks (Tacoma) | LeagueApps bookings (open skate, the club's freestyles, pond hockey, speed skating, curling). The rink's own Events page only explains the sessions and links there. | No calendar address. The bookings page is open to any visitor. |
| Lynnwood Ice Center (Lynnwood) and Olympicview Arena (Mountlake Terrace) | RecTimes, a live schedule app. One page covers both rinks and shows everything on the ice. | No calendar address. The page is open to any visitor. |
| Everett Community Ice Rink (Everett) | Bond Sports schedule page | No calendar address. The page is open to any visitor, though it did not finish loading in the agent's browser. |
| Bellevue Ice Rink (Bellevue, seasonal) | A month calendar of opening hours on a Wix site | No calendar address. Open to any visitor. Its hours are mostly fixed for the season, so by hand is fine. |

What this means:

- Two of the nine can be automatic today, one might be, and six cannot without the rink's help. So the shared updates the owner asked for are not a side feature: most rinks will depend on them, or on the AI drafting a schedule for a person to approve.
- The same few systems keep coming up. DaySmart alone runs the Kraken rink and all three Sno-King rinks, and takes sign-ups for Bremerton. If one of those rinks agrees to share its schedule, the same work may serve the others.
- Booking systems are not to be read without permission. The agent made no request to any of them. One rink's page carries its own key for its booking system in plain view; that key is the rink's and must never be used.
- The owner was right that one site carries several schedules. Kent keeps a separate calendar for each kind of session. Bremerton puts everything in one: public sessions, stick and puck, freestyle, learn to skate, team practices, private rentals, and ice maintenance. Sno-King is one organisation with three rinks. So the shared list needs: an organisation, its rinks, and for each rink one or more schedule sources, each marked with its kind or as mixed.
- A mixed calendar needs sorting by its titles, and hiding what is not for the public (private rentals, team practices). MySkate's reader sorted Bremerton's 286 coming sessions into 56 stick and puck, 50 public skate, 22 freestyle, 15 learn to skate, and 143 it could not place, which were mostly practices, rentals, and maintenance.
- MySkate's reader needs one change before it can read a real rink's calendar. These calendars go back years (Bremerton's has 14,256 events since 2011, and the file is 5.6 MB). The reader only looks at the first 300 events in a file, which are the oldest, so it found nothing in all three. With the past events removed first, it read 176 public sessions and 52 freestyle sessions at Kent, and 286 sessions at Bremerton. The fix: drop what has ended before counting, and raise the limit on the server.
- Kinds of session seen: public skating, holiday public skating, sessions under black lights, freestyle, stick and puck, learn to skate, drop-in hockey, curling, ice maintenance, and closed days. The owner also named collegiate sessions.
- Not looked at: whether Kent has more calendars (hockey), what the all-day entries in Kent's calendars are, Sprinker's calendar subscription itself, and anything inside a booking system.

A second look, with the schedule pages the owner sent (same day). The agent opened each page in a browser, the way a visitor would:

- None of the six needs a sign-in to see the schedule. Each is a page that fills itself in after it loads (the Kraken page says to allow 10 to 15 seconds).
- None has a "subscribe" or "export" button, so there is still no calendar address to read.
- None of these sites' robots files (where a site says what automatic visitors may read) forbids its schedule page. That is a good sign, not permission: the sites' terms of use were not read.
- So there is a middle way between an open calendar and updating by hand: read the page itself, as a visitor's browser does. See "A page reader" under Suggested.
- What the pages show adds to the list of kinds. The Kraken rink has four kinds of freestyle (open, aspire, competitive, and collegiate or adult), tot play hour, and several kinds of public skate. Tacoma has sessions for members only. Freestyle at Sno-King and the Kraken rink is sold in 30-minute slots, so one morning can be six entries in a row: the page should join slots that touch into one block.
- The owner's Lynnwood link covers a second rink, Olympicview Arena, which makes twelve rinks on ten sites.

## Name search (checked 2026-11-14)

What was checked: Apple's U.S. App Store search, whether a web address has name servers, GitHub repository names, and one web search each. Not checked: Google Play, trademarks, other countries. "No name servers" suggests an address is free but does not prove it.

- **Tracings:** avoid. tracings.net has been a well-known figure skating results site since 2004, so skaters would confuse the two. tracings.com and tracings.app are registered. No App Store app has the name.
- **Toe Pick:** usable with a caveat. An app called ToePick (English test practice, released October 2026) is in the App Store. It has nothing to do with skating. toepick.app and toepick.io look free; toepick.com is registered.
- **Twizzle:** avoid. Several apps and games already use it, and the .com, .app, and .io addresses are registered.
- **Soakers:** the cleanest so far. No App Store app has the name, and soakers.app looks free (soakers.com is registered).
- **Kiss & Cry:** avoid. A sports app with this exact name is in the App Store.
- **Three Turn** and **Fresh Ice:** no app has the exact name, but the .com and .app addresses are registered.

### Names with "skate" and a theme (checked 2026-11-14, same limits as above)

The owner asked for names with "skate" in them and a theme attached. In the U.S. App Store, only Star Skate already exists among these. Every .app address looked free.

- .com also looks free: Skate Pond, Skate Lodge, Skate Nest, Thaw Skate, Aurora Skate, North Star Skate, Skate Passport, Skate Hatch, Frost Skate, Skate Bloom.
- .com is registered: Moon Skate, Skate Atlas, Skate Haven, Skate Den, Skate Folk, Skate Quest, Ever Skate.
- Avoid: Star Skate (an app has the name).

## Set aside

- **A new trailer video** (the owner, 2026-12-28: "We will scrap this video idea for the moment"). The skaters' legs went through their skates, bodies moved oddly, and one skater's pants looked skin-colored.
- A free backup of the database on the owner's computer (asked for, then set aside by the owner, 2026-12-25: "lets skip this back up for now. We will rely on supabase for now"). The plan is in LOG.md. Supabase's free plan makes no backups, so this or Supabase Pro comes back before anyone is charged.
- Music controls beyond the music room: the phone's lock-screen and Control Center controls, and a small player floating over a program's views (the owner asked about them on 2026-12-11; the agent suggested both). The owner, the same day: "lets ignore my suggestion in the last message". The music room is built as drawn.
- Attaching a video of a run-through to a planned program (asked about by the owner, set aside by the owner, 2026-12-06): a video would have to live in the browser's storage, which is temporary and may disappear, and is far too big for Supabase's free 1 GB file storage. A journal of how each run-through went takes its place.
- "Help me choose", optional, inside Choose my ice: a few tap-only questions that tick the chips for you, and a "Times I can skate" filter in My ice (the agent's idea, drawn in `design/help-me-choose.html`; set aside by the owner, 2026-12-06: "we can think about adding this when more calendars from rinks become available"). With only three rinks read from calendars, ticking the chips yourself is already quick. Look at it again when more rinks have calendars.
- A progress bar, a flashing or circling save icon, a line along the bottom bar, or the bottom bar tinted while saves are on the phone (the owner's ideas, set aside by the owner 2026-12-03: "I dont like the bar progress Idea anymore"). A save has no real progress to show, and the cloud beside You explains itself when tapped.
- Apple Music and Spotify in the music room: neither can play an edited program cut, Spotify forbids playing music publicly from a business and caps small apps at five users, and Apple forbids editing or syncing its songs (2026-11-20).
- Random edge and turn drills (Edge Exercises): thin next to a plan a coach fills, and it puts the phone in the skater's hand between drills (2026-11-20).
- Finding the beats in program music automatically (Skate Plan): unreliable on free-tempo music, and marking elements by hand is already decided (2026-11-20).
- A competition replay with official scores drawn on the video (IceReel does it well): only the official call as a known answer for Jump Lab was kept (2026-11-20).
- Also from the study, not worth adding: Apple Watch and Lock Screen logging, a full score calculator, competition results, class payments, a public video feed, paid workout courses, blade condition from a photo, and comparing yourself with an Olympian as the main view (2026-11-20).
- A reward for inviting a friend who then makes an account (the owner's idea, set aside by the owner, 2026-11-29). The invite email would either have to come from the skater's own Mail with them pressing send, which the owner doesn't want, or be sent by Skate Lodge, which needs a paid domain and an email service the owner can't pay for.
- Accounts for young children, parents' accounts, and the rules written for them (a parent's yes for sharing): the owner expects mostly adults, with a few skaters of 14 to 17 (2026-11-16).
- Messages between friends: not needed for now, because friends already text each other (the owner, 2026-11-16).
- Drawing freehand into the ice of a pond: it would need checking for bad words and drawings, perhaps with computer vision. The owner chose to keep it simple with stickers (2026-11-16).
- "Name that jump", a daily puzzle of guessing a jump from a slow skeleton clip: the owner does not think it is needed, and would rather have jump cards that teach each jump (2026-11-15).
- A video game you play while skating: nobody should use a phone on the ice.
- An App Store app: there is no Apple developer account, and a website is enough.
- Checking a ticket purchase through a rink's sales system: out of reach for now. Location first.
- MongoDB: Supabase was chosen, because clubs, coaches, skaters, and homework are related tables with rules about who can read each row.

## The professor's feedback

- Week of 2026-11-16, on the Artifact 5 checkpoint: "In ROADMAP.md you kept what you decided apart from what Claude only suggested. Next week, put the Jump Lab results from your own clips on the card."
- What that asks for, by the next checkpoint (end of the week of 2026-11-23):
  - [x] ~~Film three to five of the owner's own jumps from the boards.~~ Not possible for now (the owner, 2026-11-22): the only clips are the four the owner filmed from the stands at an event. Those are used instead (`BUILD.md` phase 0). *(Replaced. The four stands clips are used instead.)*
  - [ ] The owner names the jump in each stands clip, and when each jump happens in the program, so the right answers are known.
  - [ ] Run the four clips through the Jump Lab test, and check each against its known answer, as was done for the Commons clips. *(Checked 2026-12-23: partly built. The clips were run (LOG 2026-11-28 to 30), but not checked against known answers, which wait for line 1052.)*
  - [ ] Put the results on the Artifact 5 card in the Portfolio (`cards.js`), in the owner's own words: what was measured, what was right, and what was not. Results from the clips the owner filmed only, not the Commons clips. Numbers only: the clips show other skaters, so no picture, name or event. *(Checked 2026-12-23: partly built. The results went on the card 2026-11-30 (Portfolio d118ef3), but today's shorter card no longer has them, and turn counts were never checked.)*
  - [x] Log it here.

## What the owner is bringing

- The names of the jumps in the four clips filmed from the stands, and when each jump happens in the program clip (for the professor's card, by 2026-11-25).
- Later, when possible: clips of the owner's own jumps from the boards, side-on, at 60 frames a second, with the phone still. Not possible for now (the owner, 2026-11-22). Until then air time stays untested and the jump cards have no animation.
- One coach's answer to: what would you want to see about a student between lessons?
- If the chance comes up: ask one rink that uses DaySmart (the Kraken rink or Sno-King) whether it has a calendar address it would share.
