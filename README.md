# Skate Lodge

A platform for figure skaters, their coaches, and their clubs. Its skaters are mostly adults, with some of 13 to 17.

**Live at https://skate-lodge.vercel.app**, and still growing. The app is in [`app/`](app/). It works in any browser, and an iPhone can keep it on the Home Screen. Ice times, skill cards, warm-ups and Jump Lab need no account, and what you save stays on your phone. With an account your practice follows you to every device, and you can have friends, join a club, send messages, and work on the club's weekly challenge together.

A rink's calendar is switched on only after that rink says yes.

To run it on your own computer (Node 22): `cd app`, then `node tools/demo.mjs` to fill it with made-up sessions, then `node tools/dev.mjs`, and open http://127.0.0.1:8787. `npm test` runs the tests. Nothing needs a key for that. Keys and secrets live in Doppler, never in a file in this repository: with access to the project's Doppler, `doppler run --config dev -- node tools/dev.mjs` runs it against the testing database.

## The idea

Skate Lodge grows out of [MySkate](https://github.com/iiSurf/MySkate), a practice tracker for figure skaters. The idea is one product with six parts, and five of them are built:

- **The platform.** Accounts, sync across devices, and clubs with a coach view: a coach assigns homework and sees how their skaters are doing.
- **Jump Lab.** Film a jump on your phone and get measurements from the video: air time, height, rotations, and the landing, saved to that skill's history.
- **The game.** Rink time turned into a game you play off the ice: collectibles earned from sessions, a passport of stamps from the rinks you visit, levels that each unlock something, and a pond of your own to decorate.
- **The AI coach.** To be carried over from [MySkate Coach](https://github.com/iiSurf/MySkate-Coach), to explain the numbers. Not built.
- **Friends and the rink map.** Find friends by username, and see on a map, drawn from above, which rinks they are skating at now. Skaters who want to meet new people can share where they are with everyone.
- **Rink schedules.** Several rinks' schedules on one page, with an alert when a session you picked moves or is cancelled. When a schedule has to be updated by hand, one skater's update, once confirmed, updates it for everyone.

Around those sit the things that make it fun to come back to: a scoreboard that reveals your numbers when you save a session, jump cards that show how each jump is done, a dress studio for your skater, seeing which clubmates are on the same ice, and more. The full list is in the roadmap.

## What is here

- [`ROADMAP.md`](ROADMAP.md): what has been decided, what has been suggested and is waiting for an answer, the open questions, and what was set aside.
- [`LOG.md`](LOG.md): what was planned and what changed, oldest first.
- [`CLAUDE.md`](CLAUDE.md): what an AI agent needs to know to work in this repository.
- [`BUILD.md`](BUILD.md): the build plan, in phases, from 2026-11-22 to 2026-12-13.
- [`SECURITY.md`](SECURITY.md): the project's security rules, set before any building and ticked once each is in place and checked.
- [`design/`](design/): the drawings each look was approved from, and the scripts that draw the app's own pictures. Every name and number in them is made up.

## Dates

- Final show and tell: Monday, December 7, 2026.
- Due: Sunday, December 13, 2026.

Built with Claude Code for TCSS 490, Artifact 5: The Moonshot.
