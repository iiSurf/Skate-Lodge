# Skate Lodge

A platform for figure skaters, their coaches, and their clubs. Its skaters are mostly adults, with some of 13 to 17. It grows out of MySkate (a practice tracker) and adds accounts, clubs, Jump Lab (measurements from a video of a jump), a game played off the ice, and rink schedules (several rinks on one page, with an alert when your ice time moves). The owner (GitHub: iiSurf) is a figure skater at Learn to Skate USA Pre-Free Skate and its first user.

This is Artifact 5 ("The Moonshot") for TCSS 490. Solo. Final show and tell is Monday 2026-12-07. Due Sunday 2026-12-13, 11:59pm. The Canvas submission is the Portfolio link, not this repo. The Portfolio card is the Artifact 5 entry in `cards.js` in github.com/iiSurf/Portfolio.

## Status: building

The owner said "start building" on 2026-11-22. Build in the order of `BUILD.md`, one phase at a time, each ending deployed and checked. Looks (the village, the pond, colors) still need an approved drawing before they are built.

- The app is in `app/`: a static site with no build step (`index.html`, `css/`, `js/`), Vercel server functions in `app/api/`, server-only code in `app/server/`, database changes as SQL in `app/supabase/migrations/`, and tests in `app/tests/` (run `npm test` in `app/`).
- Run it locally with `node app/tools/dev.mjs`, which serves the site and the functions on 127.0.0.1. Without Supabase settings it keeps data in a local file under `app/.data/` (ignored by Git). With the testing project's settings: `doppler run --config dev -- node tools/dev.mjs` from `app/`.
- After changing anything in `app/public/` or `app/vercel.json`, run `npm run sw` in `app/`. It rewrites each page's modulepreload lines (every module the page imports, `tools/preload.mjs`) and the list of files the phone keeps (in `public/sw.js`) and its version, so phones pick up the change. If you forget, a test fails and Vercel refuses the deploy.
- Secrets live in Doppler, never in a file. There are no `.env` files, not even ignored ones, and no example settings file. The code reads settings by name from the environment only.
- Work on a branch per phase (`phase-1`, ...), merged to `main` when the phase is done and checked. `main` deploys to https://skate-lodge.vercel.app (Vercel, root directory `app`). Vercel builds only `main` (`git.deploymentEnabled` in `app/vercel.json`), to stay inside its free storage.

## Where things are

- `ROADMAP.md` is the source of truth for scope. It has four kinds of entry, and the difference matters:
  - **Decided:** the owner said yes or asked for it.
  - **Suggested:** the agent proposed it and the owner has not answered. Never build a suggested item as if it were decided. Ask.
  - **Open questions:** need an answer before the part they touch is built.
  - **Set aside:** chosen not to do, with the reason.
- `SECURITY.md` holds the project's security rules, as boxes to tick. Read it before planning or building anything, and tick a box only when its rule is in place and has been checked.
- `LOG.md` records what was planned, what was decided, what changed, and what was not verified, oldest first.
- `CLUBS.md` is how anyone starts a club, what waits for the owner's check, and the robot check.
- `ACCOUNTS.md` is how accounts open (with a club's code, or without one after a robot check) and how a skater gets back in, with recovery codes and no email. `EMAIL.md` is how emails would be sent, if there is ever a sender (set aside).
- `design/` holds sneak peeks: single pages drawn for inspiration. They are not the app, and every name and number in them is made up.
- The app's own pictures are drawn by scripts: `node design/themes/draw.mjs` (each theme's pond, into `app/public/img/pond/` and `ponds/`), and `design/icons3d/icons.py` in Blender then `design/icons3d/sheet.mjs` (the small 3-D things, `app/public/img/things.webp`). The five app icons are `design/appicons/icons.py` in Blender, then `icons.mjs` there, then `node tools/icons.mjs` in `app/` (`app/public/icons/`). The club challenge's stuffed animals are made in `app/public/js/toy/plush.js`, one a week in the order of `js/toy/list.js` (add new ones only to the end), and their pictures by `node design/toys/draw.mjs` (`app/public/img/toys/`). The skater is `design/blender/pack.py` and `hair.py` in Blender then `small.mjs` there (`app/public/models/`), looked at with `design/blender/look/look.mjs`; when the skater's look changes, raise the numbers in `js/skill/pictures.js`, `js/pond/faces.js` and `js/frame/face.js` so phones draw their kept pictures again. Then `node design/you/draw.mjs` draws the ready pictures a first visit gets (`app/public/img/you/`, listed in `js/skill/ready.js`) again. Run `npm run sw` after any of them.

## What it builds on

- MySkate (Artifact 2) is in `../MySkate`. Live at https://iisurf.github.io/MySkate/. It stays as it was submitted: read it, reuse its ideas and code here, and never write into that folder.
- MySkate Coach (Artifact 3) is in `../MySkate-Coach`. Same rule. Its pattern is worth keeping: the model answers in a fixed shape and plain code checks the answer.
- The owner lets the agent work only inside `~/claude_sandbox`, where this project now lives (`~/claude_sandbox/claude-workspace/Skate-Lodge`). The agent no longer has access to the Documents folder: never read, search or write there, or anywhere else on the Mac.

## Decisions that shape everything

The full list is in `ROADMAP.md`. These few are the ones most likely to be broken by accident:

- A website, not an App Store app. It must work well on an iPhone.
- Supabase (hosted Postgres) is the database. Accounts have a username other people see, an email, and a password.
- Mostly adults, and skaters of 13 to 17 may use it too. No accounts under 13 (a US law, COPPA, would need a parent's provable consent); anyone may use the parts that need no account, which keep everything on the phone. The age is asked neutrally, before anything else (the owner, 2026-11-30): Under 13, 13 to 17, or 18 or older. Nobody's birth month or year is asked or kept (the owner, 2026-12-23). Messages (the owner, 2026-12-22): direct messages only between accepted friends, or between two members of the same club who are both 18 or over (the owner, 2026-12-24; each can switch that off), never between an adult and someone under 18, and chat in a club's channels: open ones anyone in the club can make, and locked ones made by the president and people they trust, which only those invited can see or know about. All are shown only to the people in them (the server holds the key, so Skate Lodge could read them and says so; rules in `SECURITY.md` section 1), a visitor to a pond can only leave stickers, and nothing is ever sold as a mystery pack.
- The rink map shows where people are, so it is the part most open to misuse. Sharing is off until a skater turns it on, it is chosen at each check-in, it only ever says "I am here" at a rink, and it ends by itself. Only skaters who are sharing can see the others who share with everyone, and only accounts of 18 and over can share with everyone. Otherwise sharing is person by person, approved both ways, and only ever about rinks. Nobody's past visits are ever listed. Separate from the map (the owner, 2026-12-22): everyone sees a rough count of how many are at a rink, with no names, and friends and clubmates can see who checked in and when, only if that skater taps to show it at that check-in (clubmates only between accounts of 18 and over; it ends within 3 hours). Every avatar has a block and a report button.
- Practice hours for a club's team (the owner, 2026-12-30, `0102`): the one place a skater's rinks and times are kept and shown to others. Only for skaters whose board asks it of them, only after they tap Start, and only the skates they choose. Their check-ins stay 14 days. The board sees names, days, rinks and hours; for someone under 18 only the day and the length, and no answer may depend on when they skated. The rest of the club sees who is keeping up, with no hours. The club's history is for the whole board, for 2 years.
- Jump Lab needs clips at 60 frames a second.
- The screens used at the rink stay clean and easy to read. The cozy village belongs everywhere else.
- No phone use while skating. The game happens before and after.
- The page reader only opens a rink's schedule page the way a visitor's browser does. It never asks a booking system's data service directly, and never uses a key, even one left in plain view on a rink's page. Read a site's terms of use before pointing the reader at it. One exception, with the rink's own written yes (2026-12-23): the Kraken rink's calendar is read from the address on the rink's own site that its calendar page uses, written in `app/server/kraken.js`.
- Every secret lives in Doppler and reaches Vercel and GitHub by Doppler's own sync. No `.env` files.
- Public Google Calendars are read only through Google's Calendar API, with our own API key, restricted to that API and kept in Doppler and the server's settings (never the page, the repository, a URL, or a log). Never through calendar.google.com, whose robots file disallows it.
- Only accounts of 18 and over can add a picture in a club, checked by the database: photos in channels, their own photo, a team order's pictures, the club's logo (the owner, 2026-12-26, `0092`). Everyone in the club sees them.
- What skaters share with each other is choices, stickers, or pictures of things. Typed messages are only in direct messages (friends, and adult clubmates) and club channels, as above. Photos, people included, may be shared in a club's channels and nowhere else, never in direct messages (the owner, 2026-12-22; behind their own switch, on since 2026-12-26). A member of 18 or over may also show their own photo to their own club in place of their skater (the owner, 2026-12-26; built, behind the same switch). Otherwise pictures or video of people are not in the plan. Two more exceptions, both under the rules in `SECURITY.md` section 7: a skater may send a Jump Lab clip to their own linked coach, and a coach may share their own demonstration of a skill with their own linked students (the owner, 2026-12-01). Seeing which clubmates are on a session is something each skater turns on for themselves. A swap shelf listing waits for a club admin.
- Shared rink schedules are made of choices, not typed text, and an update only goes live once someone else agrees or a coach or club admin makes it. Nothing a skater sends is trusted by the page alone: the server checks it.

## Working agreements

- Go big. The owner has said more than once that the size of an idea is not a reason to hold it back, and that this project calls for it. Do not warn about scope or hours, and do not suggest cutting one thing to make room for another unless the owner asks. Say what is hard or unknown about an idea, then plan it.
- Before any code for a feature, its plan answers one question in `LOG.md`: "What could a stranger do with this?" Anything that touches signing in, permissions, uploads, sharing where someone is, or fetching from the internet gets a separate review before it is called done.
- Plan before building anything large. Keep changes small and commit after each working step with a clear message.
- Add a dated entry to `LOG.md` after each meaningful change: what was planned, what changed, what was verified, and what was not.
- `LOG.md` starts each week (Monday to Sunday) with a `# Week of Monday YYYY-MM-DD to Sunday YYYY-MM-DD` marker, which the instructor asked for. Add the marker before the first entry of a new week.
- When the owner decides something, record it in `ROADMAP.md` under Decided the same day. When the agent suggests something, record it under Suggested.
- Say plainly when a fact came from memory and was not checked. `LOG.md` keeps a list of these.
- Plain language in everything the owner or a skater reads.
- No secrets, tokens, or personal data in the repo. Made-up names only in examples and drawings.
- Never commit PDFs or other copyrighted source documents.
- Every animation has an off state for people who ask their phone to reduce motion.
- Our own look and our own characters. Other apps and games are inspiration for a feeling only.
- The owner judges looks from rendered pictures, not descriptions. Show a drawing before building a look.
