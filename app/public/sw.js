/* Skate Lodge's service worker. Two jobs.

   1. Lock-screen alerts (the owner, 2026-12-02). It shows only its own fixed words: the lock screen never says which
      rink, when, or who (the owner chose fixed words). Tapping the alert opens the week, where the details are behind
      the bell. Since 2026-12-09 there is a second kind, time to sharpen (the owner's page D: "Time to sharpen your
      blades" and the hours). Of what a push carries, only its kind and a whole number of minutes are read; the words
      around them are the worker's own, and anything else, or nothing readable, shows the session words. Since
      2026-12-13 a third kind goes to the owner's phones only: a spike (server/spikes.js), its kind and a number.

   2. Keeping the app's own files on the phone (the owner, 2026-12-03), so a tap on the bottom bar opens the next page at
      once and the app opens with no signal. It keeps only the files in the list below: every file the site publishes,
      the same for everyone, except the big libraries in LIB_DIRS, which are kept the first time they're used. Never
      anything from /api, Supabase or any other site; nothing but plain GETs; never a redirect, an error or part of a file.
      Each version of the site has its own list and version: the phone gathers the whole new set in the background (what
      changed and every page from the site, the rest from the copies it has), then switches to it and deletes the old one. A page opened after the switch gets only new files. A page already open
      may get a new file for something it loads later, as it would with no worker at all.
      While a new version goes out, the site can hand out a new sw.js with an old file for a moment (seen 2026-12-22). So
      every file has a fingerprint in SUMS, and one that doesn't match is asked for again, then the whole new version is
      dropped: the phone keeps the one it has, whole, and tries again on a later page (the owner, 2026-12-22).
      On this computer (localhost) it asks the server first, so changes show at once while building.

   The off switch, for a bad day: set KEEP_FILES to false, run `npm run sw`, and deploy. Each phone picks up the new
   sw.js on its next page, stops answering from kept files and deletes them, and lock-screen alerts keep working. Don't
   delete sw.js or stop registering it instead: a phone keeps its worker when sw.js is missing, and keeps the frame.js
   it already has; unregistering the worker would also end every phone's alerts. */

// BEGIN FILES (written by tools/sw-files.mjs: run `npm run sw` after changing anything in public/)
const VERSION = "98a4f22e323e";
const LIBS_VERSION = "f0e1c2842d78";
const FILES = [
  "/account",
  "/apple-touch-icon.png",
  "/club",
  "/coach",
  "/css/app.css",
  "/css/club.css",
  "/css/coach.css",
  "/css/desktop.css",
  "/css/firstday.css",
  "/css/fonts.css",
  "/css/frame.css",
  "/css/friends.css",
  "/css/game.css",
  "/css/home.css",
  "/css/journal.css",
  "/css/jumplab.css",
  "/css/map.css",
  "/css/messages.css",
  "/css/music.css",
  "/css/passport.css",
  "/css/pond.css",
  "/css/practice.css",
  "/css/privacy.css",
  "/css/profile.css",
  "/css/programs.css",
  "/css/rink.css",
  "/css/sessions.css",
  "/css/shows.css",
  "/css/skates.css",
  "/css/skill.css",
  "/css/team.css",
  "/css/tour.css",
  "/css/trophies.css",
  "/css/wardrobe.css",
  "/css/warmup.css",
  "/css/week.css",
  "/css/you.css",
  "/data/skills/index.json",
  "/data/skills/lts-adult.json",
  "/data/skills/lts-basic.json",
  "/data/skills/lts-freeskate.json",
  "/data/videos.json",
  "/explore",
  "/first-day",
  "/fonts/atkinson-next-italic-latin.woff2",
  "/fonts/atkinson-next-latin.woff2",
  "/friends",
  "/home",
  "/icon-192.png",
  "/icon-512.png",
  "/icon.svg",
  "/icons/rink-night.svg",
  "/icons/rink-night.webmanifest",
  "/icons/rink-seattle.svg",
  "/icons/rink-seattle.webmanifest",
  "/icons/roof-night.svg",
  "/icons/roof-night.webmanifest",
  "/icons/roof-seattle.svg",
  "/icons/roof-seattle.webmanifest",
  "/icons/smoke-night.svg",
  "/icons/smoke-night.webmanifest",
  "/icons/smoke-seattle.svg",
  "/icons/smoke-seattle.webmanifest",
  "/icons/snow-night.svg",
  "/icons/snow-night.webmanifest",
  "/icons/snow-seattle.svg",
  "/icons/snow-seattle.webmanifest",
  "/icons/uwfs.svg",
  "/icons/uwfs.webmanifest",
  "/img/blades/classic-bare.webp",
  "/img/blades/classic-due.webp",
  "/img/blades/classic-full.webp",
  "/img/blades/classic-side.webp",
  "/img/blades/frame-bare.webp",
  "/img/blades/frame-due.webp",
  "/img/blades/frame-full.webp",
  "/img/blades/frame-side.webp",
  "/img/journal-doodles.svg",
  "/img/welcome-spiral.webp",
  "/img/welcome-stroke.webp",
  "/",
  "/journal",
  "/js/account.js",
  "/js/account/age.js",
  "/js/account/auto.js",
  "/js/account/breach.js",
  "/js/account/clear.js",
  "/js/account/client.js",
  "/js/account/coaches.js",
  "/js/account/home.js",
  "/js/account/icon.js",
  "/js/account/look.js",
  "/js/account/movein.js",
  "/js/account/need.js",
  "/js/account/online.js",
  "/js/account/pwcode.js",
  "/js/account/records.js",
  "/js/account/season.js",
  "/js/account/stamps.js",
  "/js/account/sync.js",
  "/js/account/waiting.js",
  "/js/account/wipe.js",
  "/js/celebrate/card.js",
  "/js/celebrate/celebrate.js",
  "/js/celebrate/confetti.js",
  "/js/celebrate/stamps.js",
  "/js/club.js",
  "/js/club/duo.js",
  "/js/club/names.js",
  "/js/club/rink.js",
  "/js/club/rooms.js",
  "/js/coach.js",
  "/js/coachclip/api.js",
  "/js/coachclip/coach.js",
  "/js/coachclip/cues.js",
  "/js/coachclip/dressed.js",
  "/js/coachclip/duo.js",
  "/js/coachclip/moves.js",
  "/js/coachclip/mp4.js",
  "/js/coachclip/send.js",
  "/js/coachclip/show.js",
  "/js/coachclip/shown.js",
  "/js/coachclip/shrink.js",
  "/js/coachclip/trim.js",
  "/js/coachclip/view.js",
  "/js/crowd.js",
  "/js/early.js",
  "/js/explore.js",
  "/js/firstday.js",
  "/js/firstday/model.js",
  "/js/formmsg.js",
  "/js/frame.js",
  "/js/frame/bar.js",
  "/js/frame/cloud.js",
  "/js/frame/columns.js",
  "/js/frame/face.js",
  "/js/frame/find.js",
  "/js/frame/go.js",
  "/js/frame/icons.js",
  "/js/frame/meter.js",
  "/js/frame/opened.js",
  "/js/frame/pages.js",
  "/js/frame/plusxp.js",
  "/js/frame/ring.js",
  "/js/frame/side.js",
  "/js/frame/visits.js",
  "/js/fresh.js",
  "/js/friends.js",
  "/js/friends/choices.js",
  "/js/friends/code.js",
  "/js/friends/jumps.js",
  "/js/friends/mate.js",
  "/js/friends/qr.js",
  "/js/friends/same.js",
  "/js/from-coach.js",
  "/js/game/badges.js",
  "/js/game/bell.js",
  "/js/game/goes.js",
  "/js/game/inboxcache.js",
  "/js/game/jumpshelf.js",
  "/js/game/kisscry.js",
  "/js/game/rewards.js",
  "/js/game/road.js",
  "/js/game/seasonsheet.js",
  "/js/game/weeksheet.js",
  "/js/game/xp.js",
  "/js/home.js",
  "/js/home/after.js",
  "/js/home/club.js",
  "/js/home/firstday.js",
  "/js/home/hero.js",
  "/js/home/hsguide.js",
  "/js/home/jump.js",
  "/js/home/logic.js",
  "/js/home/pond.js",
  "/js/home/rings.js",
  "/js/home/room.js",
  "/js/home/scene.js",
  "/js/home/skates.js",
  "/js/home/tiles.js",
  "/js/home/welcome.js",
  "/js/home/wide.js",
  "/js/ice.js",
  "/js/ice/phone.js",
  "/js/ice/weekview.js",
  "/js/journal.js",
  "/js/journal/look.js",
  "/js/journal/model.js",
  "/js/journal/store.js",
  "/js/journal/sync.js",
  "/js/jump/best.js",
  "/js/jump/clip.js",
  "/js/jump/container.js",
  "/js/jump/draw.js",
  "/js/jump/history.js",
  "/js/jump/integrity.js",
  "/js/jump/saved.js",
  "/js/jump/stage.js",
  "/js/jump/status.js",
  "/js/jump/strip.js",
  "/js/jump/tiles.js",
  "/js/jump/tracker.js",
  "/js/jump/turns.js",
  "/js/jumplab.js",
  "/js/look.js",
  "/js/map.js",
  "/js/map/ground.js",
  "/js/map/ice.js",
  "/js/map/layout.js",
  "/js/map/shapes.js",
  "/js/map/sound.js",
  "/js/map/view.js",
  "/js/messages.js",
  "/js/messages/api.js",
  "/js/messages/channel.js",
  "/js/messages/el.js",
  "/js/messages/model.js",
  "/js/messages/newest.js",
  "/js/messages/pictures.js",
  "/js/messages/thread.js",
  "/js/messages/words.js",
  "/js/music.js",
  "/js/music/clean.js",
  "/js/music/model.js",
  "/js/music/parts.js",
  "/js/music/read.js",
  "/js/music/store.js",
  "/js/myice.js",
  "/js/passport.js",
  "/js/passport/checkin.js",
  "/js/passport/here.js",
  "/js/passport/moment.js",
  "/js/passport/stamps.js",
  "/js/place.js",
  "/js/pond.js",
  "/js/pond/figures.js",
  "/js/pond/heads.js",
  "/js/pond/stickers.js",
  "/js/practice.js",
  "/js/practice/aches.js",
  "/js/practice/cheer.js",
  "/js/practice/list.js",
  "/js/practice/log.js",
  "/js/practice/punch.js",
  "/js/practice/punchcard.js",
  "/js/practice/room.js",
  "/js/practice/skills.js",
  "/js/practice/stars.js",
  "/js/practice/tonight.js",
  "/js/practice/weekcard.js",
  "/js/practice/wide.js",
  "/js/privacy.js",
  "/js/probe.js",
  "/js/profile.js",
  "/js/profile/art.js",
  "/js/program/plan.js",
  "/js/programs.js",
  "/js/push.js",
  "/js/report/model.js",
  "/js/report/picks.js",
  "/js/report/picture.js",
  "/js/report/view.js",
  "/js/reports.js",
  "/js/review.js",
  "/js/safety/menu.js",
  "/js/schedule.js",
  "/js/season/model.js",
  "/js/season/open.js",
  "/js/season/week.js",
  "/js/season/weekopen.js",
  "/js/sessions.js",
  "/js/sessions/model.js",
  "/js/shared.js",
  "/js/shops.js",
  "/js/shops/list.js",
  "/js/shops/logic.js",
  "/js/skates.js",
  "/js/skates/blade.js",
  "/js/skates/clock.js",
  "/js/skates/edges.js",
  "/js/skates/model.js",
  "/js/skates/store.js",
  "/js/skates/ui.js",
  "/js/skill.js",
  "/js/skill/booth.js",
  "/js/skill/cards-free.js",
  "/js/skill/cards-more.js",
  "/js/skill/cards.js",
  "/js/skill/facts.js",
  "/js/skill/follow.js",
  "/js/skill/heads.js",
  "/js/skill/link.js",
  "/js/skill/lookbook.js",
  "/js/skill/looks.js",
  "/js/skill/moves.js",
  "/js/skill/moving.js",
  "/js/skill/outfit.js",
  "/js/skill/pictures.js",
  "/js/skill/poses.js",
  "/js/skill/prints.js",
  "/js/skill/setlist.js",
  "/js/skill/skater.js",
  "/js/skill/soft.js",
  "/js/skill/view.js",
  "/js/skill/you.js",
  "/js/start.js",
  "/js/start/name.js",
  "/js/team.js",
  "/js/team/approve.js",
  "/js/team/calendar.js",
  "/js/team/came.js",
  "/js/team/doors.js",
  "/js/team/fundraisers.js",
  "/js/team/garment.js",
  "/js/team/hours.js",
  "/js/team/ics.js",
  "/js/team/model.js",
  "/js/team/orders.js",
  "/js/team/parts.js",
  "/js/team/phone.js",
  "/js/team/quarters.js",
  "/js/tour.js",
  "/js/tour/plan.js",
  "/js/trophies.js",
  "/js/util.js",
  "/js/videos.js",
  "/js/wardrobe.js",
  "/js/warmup.js",
  "/js/warmup/model.js",
  "/js/week.js",
  "/js/words.js",
  "/jumplab",
  "/manifest.webmanifest",
  "/map",
  "/messages",
  "/music",
  "/passport",
  "/pond",
  "/practice",
  "/privacy",
  "/probe",
  "/profile",
  "/programs",
  "/review",
  "/sessions",
  "/shops",
  "/skates",
  "/skill",
  "/start",
  "/team",
  "/trophies",
  "/vendor/qrcode-generator-2.0.4/qrcode.mjs",
  "/vendor/supabase-js-2.119.0/supabase.js",
  "/wardrobe",
  "/warmup"
];
const LIB_DIRS = ["/models/","/vendor/mediapipe-1.2.3/","/vendor/three-0.160.0/"];
const SUMS = {
  "/account": "4e6fa6f5e3e17063",
  "/apple-touch-icon.png": "565d76c465f4fec4",
  "/club": "2be5e66bae23492a",
  "/coach": "b98420f2ff6458dd",
  "/css/app.css": "5ce6a4778ca1abb5",
  "/css/club.css": "7c51503b3f9de789",
  "/css/coach.css": "9813812222483e22",
  "/css/desktop.css": "bea2bdae84927f7c",
  "/css/firstday.css": "544087c902723ce8",
  "/css/fonts.css": "f4d1e39c0c3befb0",
  "/css/frame.css": "60efa6f389bc2ed4",
  "/css/friends.css": "c6993628585fac99",
  "/css/game.css": "79df2aefeecc688b",
  "/css/home.css": "c73d12ea27b40822",
  "/css/journal.css": "a4aeeeaa5d5995f5",
  "/css/jumplab.css": "26cce8f4f3a9d52e",
  "/css/map.css": "47e56d2f0c418940",
  "/css/messages.css": "bd458e981cc82439",
  "/css/music.css": "2bc5ea10de54d7a0",
  "/css/passport.css": "2793c12a9792b7cb",
  "/css/pond.css": "7b26f6b4ae4a8284",
  "/css/practice.css": "67c0a8adc5a67d24",
  "/css/privacy.css": "55af4ae946130cf2",
  "/css/profile.css": "3de4604b7df4e740",
  "/css/programs.css": "fcf5fab57de0ffaf",
  "/css/rink.css": "7eb7f19fdda4945c",
  "/css/sessions.css": "d7782ef22c70f2e4",
  "/css/shows.css": "257b5b15875e0e61",
  "/css/skates.css": "7cf9d5bd495e2d28",
  "/css/skill.css": "d31feca370f90f63",
  "/css/team.css": "b9818216e22cea92",
  "/css/tour.css": "db1d592ec00919fe",
  "/css/trophies.css": "d06a186fbe76531a",
  "/css/wardrobe.css": "10ab9beaa2bfe350",
  "/css/warmup.css": "2cd439ad0c6ba078",
  "/css/week.css": "db7a9c4e4be0fb4d",
  "/css/you.css": "c83c258a970681af",
  "/data/skills/index.json": "d75f65be9d8a9bf0",
  "/data/skills/lts-adult.json": "a70923460fe035d6",
  "/data/skills/lts-basic.json": "1bcc49780a4db31a",
  "/data/skills/lts-freeskate.json": "03c14de0fa55abd2",
  "/data/videos.json": "b34d25e12abdf873",
  "/explore": "b23af93edf808cfe",
  "/first-day": "63af8fa4ba54a16d",
  "/fonts/atkinson-next-italic-latin.woff2": "6e221fe2869a755f",
  "/fonts/atkinson-next-latin.woff2": "1e4cea71d75ec427",
  "/friends": "7b1f4e97750b0327",
  "/home": "ee431e309199dee9",
  "/icon-192.png": "3a689fa9cccde48d",
  "/icon-512.png": "d406db7965367afe",
  "/icon.svg": "e8dee95ccc13c4c4",
  "/icons/rink-night.svg": "9729072ec7d68468",
  "/icons/rink-night.webmanifest": "c6451cf448183417",
  "/icons/rink-seattle.svg": "21a5573d4e6ebc21",
  "/icons/rink-seattle.webmanifest": "515c1ea45829ed5c",
  "/icons/roof-night.svg": "1af0a19a875a0238",
  "/icons/roof-night.webmanifest": "3f9fe7ffaf8ac00e",
  "/icons/roof-seattle.svg": "d991f0008932e59b",
  "/icons/roof-seattle.webmanifest": "ed7ca69d13d88ed2",
  "/icons/smoke-night.svg": "e8dee95ccc13c4c4",
  "/icons/smoke-night.webmanifest": "d2fb73944a1906d6",
  "/icons/smoke-seattle.svg": "4a2577263203dc43",
  "/icons/smoke-seattle.webmanifest": "b666de15aefeba47",
  "/icons/snow-night.svg": "3787c4bfc3aa1e42",
  "/icons/snow-night.webmanifest": "b61b3d3e29e69f12",
  "/icons/snow-seattle.svg": "a90c5452b1039a02",
  "/icons/snow-seattle.webmanifest": "29c4ac4856dca257",
  "/icons/uwfs.svg": "b0ca5333a8e6fda3",
  "/icons/uwfs.webmanifest": "ed8d0a2d3bd81e30",
  "/img/blades/classic-bare.webp": "4b16d485059405a8",
  "/img/blades/classic-due.webp": "02ded1ba01928441",
  "/img/blades/classic-full.webp": "f06369a86d3f5ce6",
  "/img/blades/classic-side.webp": "0bc15429d4e621bf",
  "/img/blades/frame-bare.webp": "2bd9f1f583c20118",
  "/img/blades/frame-due.webp": "0605901534dfe89b",
  "/img/blades/frame-full.webp": "c2f9ee5258235619",
  "/img/blades/frame-side.webp": "fc7066c65b2bd3fc",
  "/img/journal-doodles.svg": "22061d880848188e",
  "/img/welcome-spiral.webp": "fa37aa73a58d0c66",
  "/img/welcome-stroke.webp": "3aef1ab365f4cf5e",
  "/": "17b28f7bf2b5efb3",
  "/journal": "0ab6ba889bd19669",
  "/js/account.js": "60a83cec7db5a461",
  "/js/account/age.js": "ca3297c3bb82760c",
  "/js/account/auto.js": "25d872b7f87e9d20",
  "/js/account/breach.js": "be7f06fdc46e4a0e",
  "/js/account/clear.js": "394e8aa7f5a2c603",
  "/js/account/client.js": "81e64938dcc2a2e7",
  "/js/account/coaches.js": "33922c37cccc4067",
  "/js/account/home.js": "5b99f2f532ee259d",
  "/js/account/icon.js": "a40f16afa948515c",
  "/js/account/look.js": "3d4ecb0b00789c05",
  "/js/account/movein.js": "344eea4735815864",
  "/js/account/need.js": "5a60078fd0623428",
  "/js/account/online.js": "d3cf76c69e6bfbcc",
  "/js/account/pwcode.js": "d4c336590595084e",
  "/js/account/records.js": "45163875cb08488e",
  "/js/account/season.js": "3e5adfe7475ef17f",
  "/js/account/stamps.js": "232f19be3bd8a7c4",
  "/js/account/sync.js": "72c9523bde89dac5",
  "/js/account/waiting.js": "9b9526979f232a83",
  "/js/account/wipe.js": "94a926b879a2c4c6",
  "/js/celebrate/card.js": "9dbf0dc19ecab634",
  "/js/celebrate/celebrate.js": "1ee02a2fc2a93dc1",
  "/js/celebrate/confetti.js": "8ad3e4b9f75ca33a",
  "/js/celebrate/stamps.js": "5150d9b21d0a1ece",
  "/js/club.js": "72a88478ae0d1ac3",
  "/js/club/duo.js": "9f2587ed40e5f149",
  "/js/club/names.js": "9480bf86f42b7bbc",
  "/js/club/rink.js": "fd465e56ec59c751",
  "/js/club/rooms.js": "d0e31893ba8ca898",
  "/js/coach.js": "05e2a7f2308f6316",
  "/js/coachclip/api.js": "1bae768f3bcaa274",
  "/js/coachclip/coach.js": "6c013a5f92b11f04",
  "/js/coachclip/cues.js": "d31441ad43acdf35",
  "/js/coachclip/dressed.js": "aab6ce75f779f04b",
  "/js/coachclip/duo.js": "8d2d05db7041730b",
  "/js/coachclip/moves.js": "aacc69b7ccbd6c1e",
  "/js/coachclip/mp4.js": "80d85a1c5f1088ac",
  "/js/coachclip/send.js": "21af002918c8a4c9",
  "/js/coachclip/show.js": "ce99bfb071647255",
  "/js/coachclip/shown.js": "c20ae07d26cd1ff9",
  "/js/coachclip/shrink.js": "118a650695a6f92b",
  "/js/coachclip/trim.js": "51d18a1b9215666a",
  "/js/coachclip/view.js": "1b1942feeb4b0c05",
  "/js/crowd.js": "eef7bdda7939d5e7",
  "/js/early.js": "24b32a6611b5268c",
  "/js/explore.js": "6714b9cee64342f8",
  "/js/firstday.js": "6bdf9a0e6d8393a4",
  "/js/firstday/model.js": "651d784c63660c87",
  "/js/formmsg.js": "d87efc426ea7dccf",
  "/js/frame.js": "c6fbd4a1ae5f2997",
  "/js/frame/bar.js": "ed015ab729e1542f",
  "/js/frame/cloud.js": "b3076fe6c4a0e8aa",
  "/js/frame/columns.js": "016f21f757c9f933",
  "/js/frame/face.js": "03f0c528bfdf4789",
  "/js/frame/find.js": "f9fa07c0606b1d71",
  "/js/frame/go.js": "2e7ba71354bdd92c",
  "/js/frame/icons.js": "d6260542e6c6669c",
  "/js/frame/meter.js": "cbaa55d226c1fee4",
  "/js/frame/opened.js": "571cd3d77d7af700",
  "/js/frame/pages.js": "fbdc5cdab96b119a",
  "/js/frame/plusxp.js": "7c95cabb4801231d",
  "/js/frame/ring.js": "8704b30619bcf4f9",
  "/js/frame/side.js": "3641dbe1df9ac701",
  "/js/frame/visits.js": "fd05c27b3f36478e",
  "/js/fresh.js": "d77692ff509b503e",
  "/js/friends.js": "f1e5715cf39c8090",
  "/js/friends/choices.js": "edff2a01709fa153",
  "/js/friends/code.js": "da2c571e7f88847c",
  "/js/friends/jumps.js": "b3b71aafbc19cc68",
  "/js/friends/mate.js": "3449b405b87a661e",
  "/js/friends/qr.js": "6b610cb4a8d92d18",
  "/js/friends/same.js": "bf7273c7c2d8480a",
  "/js/from-coach.js": "f4ffe0eee69cf8c9",
  "/js/game/badges.js": "7119ab7cb44b31a1",
  "/js/game/bell.js": "c39c267164b16009",
  "/js/game/goes.js": "2654b77f7d2103c8",
  "/js/game/inboxcache.js": "b5353638e0383fcd",
  "/js/game/jumpshelf.js": "4c45b771d8998dd3",
  "/js/game/kisscry.js": "a395c5c68535318c",
  "/js/game/rewards.js": "2386937a77622987",
  "/js/game/road.js": "385394898b701185",
  "/js/game/seasonsheet.js": "c0ef527995fbdd5e",
  "/js/game/weeksheet.js": "27d0e8f2a6056058",
  "/js/game/xp.js": "8a55699c93916f39",
  "/js/home.js": "6282f94dbbd7b40b",
  "/js/home/after.js": "e4553f5cbc972fd9",
  "/js/home/club.js": "b63e30d4b16583b3",
  "/js/home/firstday.js": "dcc4f39d415efefa",
  "/js/home/hero.js": "6ae8ab89cb89dfff",
  "/js/home/hsguide.js": "a1d91435c5e1f62e",
  "/js/home/jump.js": "34fa3e01dfc7f369",
  "/js/home/logic.js": "26736d9d8ab2a8e5",
  "/js/home/pond.js": "c99faa5391de52ed",
  "/js/home/rings.js": "479df54762857e61",
  "/js/home/room.js": "1d0612ec05daff92",
  "/js/home/scene.js": "56c9b0c585c1a78f",
  "/js/home/skates.js": "2050412b337796bd",
  "/js/home/tiles.js": "7056c226e1c2450e",
  "/js/home/welcome.js": "08f7c66481cbec4b",
  "/js/home/wide.js": "f3e61de626ecd958",
  "/js/ice.js": "18014ee634746d36",
  "/js/ice/phone.js": "1a41455294615b2a",
  "/js/ice/weekview.js": "d55fc89a938838b2",
  "/js/journal.js": "dfb495d29d229acb",
  "/js/journal/look.js": "633f8171f189cdde",
  "/js/journal/model.js": "7a5abf1ec96cef92",
  "/js/journal/store.js": "a3746bc00a9e0c40",
  "/js/journal/sync.js": "720446fdb216d6f6",
  "/js/jump/best.js": "4070f4cbee85ce62",
  "/js/jump/clip.js": "861c1bfe26873df5",
  "/js/jump/container.js": "d110ad1bcc10f4f9",
  "/js/jump/draw.js": "374f4ce7e486b64a",
  "/js/jump/history.js": "b34ebbc114c2825f",
  "/js/jump/integrity.js": "7a45a68d0bbeea18",
  "/js/jump/saved.js": "29702733af9b2338",
  "/js/jump/stage.js": "02c6d6c097143df0",
  "/js/jump/status.js": "1b82cc214f6f83fa",
  "/js/jump/strip.js": "8c039e950246ee28",
  "/js/jump/tiles.js": "9c5f691c9afb470c",
  "/js/jump/tracker.js": "76959e5b3ed885f0",
  "/js/jump/turns.js": "4a5b4ca8fec5a0c2",
  "/js/jumplab.js": "80ccad4435053ba4",
  "/js/look.js": "d647f4a9621df4d4",
  "/js/map.js": "83dcc8193159c9d6",
  "/js/map/ground.js": "33b1fc87d751ef9b",
  "/js/map/ice.js": "7348cd0440e0256a",
  "/js/map/layout.js": "ea0b2f0b8f105f50",
  "/js/map/shapes.js": "581fa4dd6637005d",
  "/js/map/sound.js": "0430e3492f728425",
  "/js/map/view.js": "efb89ad39d51b146",
  "/js/messages.js": "8b8aa8ddc30fb73e",
  "/js/messages/api.js": "394c3bb1556bda72",
  "/js/messages/channel.js": "2cb4b5100cb39d53",
  "/js/messages/el.js": "d67bb34abb427794",
  "/js/messages/model.js": "b6c2dd63a1e9144f",
  "/js/messages/newest.js": "44c8b62ecb9b1170",
  "/js/messages/pictures.js": "7ec45a2b4174ed09",
  "/js/messages/thread.js": "84598181c5f2cb1e",
  "/js/messages/words.js": "a7ddf50da7942232",
  "/js/music.js": "92c4fc3e926afc15",
  "/js/music/clean.js": "69717520c2f201c0",
  "/js/music/model.js": "c0f52045bd8790a6",
  "/js/music/parts.js": "d1386513d433ce3f",
  "/js/music/read.js": "35df33d3fd172087",
  "/js/music/store.js": "0774d504fc2ec1e3",
  "/js/myice.js": "52ca11b676fbb798",
  "/js/passport.js": "5bbf8c6cb8453777",
  "/js/passport/checkin.js": "a8744a441ea57459",
  "/js/passport/here.js": "7483f7991dba184e",
  "/js/passport/moment.js": "f6ae068eb2a4a247",
  "/js/passport/stamps.js": "0a29fe5f60639d08",
  "/js/place.js": "095942b5847848bb",
  "/js/pond.js": "b521ab5ba7f9a4b4",
  "/js/pond/figures.js": "fe735e0c359f64c2",
  "/js/pond/heads.js": "8dd52f07edfb236d",
  "/js/pond/stickers.js": "e1fbdb8f3c859d51",
  "/js/practice.js": "43119e60e905893d",
  "/js/practice/aches.js": "00c4a52b89bf4ca2",
  "/js/practice/cheer.js": "4a47fa6c9e85285b",
  "/js/practice/list.js": "e1b0b3c2ca364a2b",
  "/js/practice/log.js": "dc7a3e1857931e25",
  "/js/practice/punch.js": "61458fb1c0efbb01",
  "/js/practice/punchcard.js": "b31f67256bab4b8e",
  "/js/practice/room.js": "c6c4b6b02f10ebd5",
  "/js/practice/skills.js": "afc80ea1cdd5dccc",
  "/js/practice/stars.js": "9b54fbcffd5ea1df",
  "/js/practice/tonight.js": "75318b514e6ad87d",
  "/js/practice/weekcard.js": "1bb00dfcd4209f0e",
  "/js/practice/wide.js": "749e4548433c98c4",
  "/js/privacy.js": "4e77200a8570624f",
  "/js/probe.js": "f56f0e938412d643",
  "/js/profile.js": "93fc27636f623554",
  "/js/profile/art.js": "f8457a28e68398d5",
  "/js/program/plan.js": "95991491020b82c4",
  "/js/programs.js": "281cb74dfc840eb7",
  "/js/push.js": "e8fda85e153ee3bf",
  "/js/report/model.js": "38d6960ddd45531b",
  "/js/report/picks.js": "3607fa3f6fc675f0",
  "/js/report/picture.js": "7906d3c5e31c991c",
  "/js/report/view.js": "36f9109969303909",
  "/js/reports.js": "72dcbca81f355d6f",
  "/js/review.js": "e93043418e3d6fad",
  "/js/safety/menu.js": "c401d3fa44b75a12",
  "/js/schedule.js": "457b463cf4d8d7dc",
  "/js/season/model.js": "97535c4e6c3e09ad",
  "/js/season/open.js": "6e783fc091cd35ba",
  "/js/season/week.js": "b6a65cb6bf72d588",
  "/js/season/weekopen.js": "080e1dfab79e978e",
  "/js/sessions.js": "6857216583d70efb",
  "/js/sessions/model.js": "142807fb97469638",
  "/js/shared.js": "a1d5dc7541c6f1c2",
  "/js/shops.js": "fb8200ff2e2dd039",
  "/js/shops/list.js": "5453edb326633323",
  "/js/shops/logic.js": "90167c33ae9b8d1e",
  "/js/skates.js": "3f1a933df16b6bce",
  "/js/skates/blade.js": "adf06f6bbb2b6e76",
  "/js/skates/clock.js": "7d530159ba95f2bc",
  "/js/skates/edges.js": "b0bb8314bef76180",
  "/js/skates/model.js": "f2df796a1a690c6e",
  "/js/skates/store.js": "e90cba3077d23d70",
  "/js/skates/ui.js": "1df61fe3e7bb4afa",
  "/js/skill.js": "4d3e25068d147954",
  "/js/skill/booth.js": "f14b562b00bf0a9a",
  "/js/skill/cards-free.js": "725897ad8b6685f7",
  "/js/skill/cards-more.js": "9e37c2344d66286f",
  "/js/skill/cards.js": "9258b7d99c36990f",
  "/js/skill/facts.js": "3889dec2c7b1305f",
  "/js/skill/follow.js": "199faaaf4378c632",
  "/js/skill/heads.js": "7bcb648ae91d64bd",
  "/js/skill/link.js": "c628e096a9189457",
  "/js/skill/lookbook.js": "d0dd79294aec44d8",
  "/js/skill/looks.js": "13f9094ee763393a",
  "/js/skill/moves.js": "eb66ed0df7976348",
  "/js/skill/moving.js": "8beafa06605dd8a3",
  "/js/skill/outfit.js": "3442403f3a196f74",
  "/js/skill/pictures.js": "ae1839d1bd5b1a56",
  "/js/skill/poses.js": "3922f7b6485b8a0d",
  "/js/skill/prints.js": "4b7bdf89b7b54411",
  "/js/skill/setlist.js": "93a3f84d0d5b5a11",
  "/js/skill/skater.js": "da220799c6c04e1b",
  "/js/skill/soft.js": "b4c40b1c6b2ff09a",
  "/js/skill/view.js": "0f691490a756351f",
  "/js/skill/you.js": "adabf6334d5268fa",
  "/js/start.js": "6e0ab4f50f6f8ea4",
  "/js/start/name.js": "a7f6c895ff081cbf",
  "/js/team.js": "1ee4b06daf46c8fb",
  "/js/team/approve.js": "2c977e29eb10fe95",
  "/js/team/calendar.js": "581b5bc1e6aed3f4",
  "/js/team/came.js": "94ab3730fef24b75",
  "/js/team/doors.js": "883dfcd4dd52835b",
  "/js/team/fundraisers.js": "2ae21ed5a68c6fec",
  "/js/team/garment.js": "1251463758cbb180",
  "/js/team/hours.js": "b3a8be7b7d4cc3a8",
  "/js/team/ics.js": "a29885e16a23b173",
  "/js/team/model.js": "1031661cbf61c1d2",
  "/js/team/orders.js": "5d84bea92991c391",
  "/js/team/parts.js": "44ce81b205d39a14",
  "/js/team/phone.js": "5e249d5ccf838055",
  "/js/team/quarters.js": "d0ba927f0667b5f6",
  "/js/tour.js": "e445718eba194658",
  "/js/tour/plan.js": "f155939f1d7e5977",
  "/js/trophies.js": "0a73c78c17e41bcb",
  "/js/util.js": "a80aeea38036913f",
  "/js/videos.js": "2c9bfce6b7977665",
  "/js/wardrobe.js": "b324d39c6e694d6b",
  "/js/warmup.js": "4b65abd490a5e44f",
  "/js/warmup/model.js": "d19a6d5b3ac3acc9",
  "/js/week.js": "6346ab4f4b3610ab",
  "/js/words.js": "7ea7594eeeeb970a",
  "/jumplab": "61fefcab25bd0ec8",
  "/manifest.webmanifest": "78c015da52b9519c",
  "/map": "1688aa2e3e86632f",
  "/messages": "7c814260b309701f",
  "/models/looks/braids-hat.bin": "a9320f481283190c",
  "/models/looks/braids.bin": "b23002df4c9a8606",
  "/models/looks/bun-hat.bin": "52274e767c272a17",
  "/models/looks/bun.bin": "269e330819ea3c2a",
  "/models/looks/buns-hat.bin": "756958dcc5f5f8b5",
  "/models/looks/buns.bin": "119c53203cf98be0",
  "/models/looks/buzz-hat.bin": "df774295f233c7e9",
  "/models/looks/buzz.bin": "5de0037986ced450",
  "/models/looks/coils-hat.bin": "234d2695aee44709",
  "/models/looks/coils.bin": "b0ff4c7fe0338f35",
  "/models/looks/crop-hat.bin": "83ba438ea1af759c",
  "/models/looks/crop.bin": "e6066f6eb14fb148",
  "/models/looks/curls-hat.bin": "c3d181b7d457880a",
  "/models/looks/curls.bin": "3cf884c33721549d",
  "/models/looks/curly-hat.bin": "e694fb27d21363ae",
  "/models/looks/curly.bin": "a875732031edb938",
  "/models/looks/face.bin": "c8aa23966469ae71",
  "/models/looks/french-hat.bin": "2a500857d57117f6",
  "/models/looks/french.bin": "3eb9d487309c0a78",
  "/models/looks/loose-hat.bin": "a8716557c6f4efc8",
  "/models/looks/loose.bin": "455a38248459ebaa",
  "/models/looks/messy-hat.bin": "bace52ea62c67328",
  "/models/looks/messy.bin": "cf4769c50ed733f2",
  "/models/looks/pony-hat.bin": "3a0caf445da2abdd",
  "/models/looks/pony.bin": "ee7e8d4ef09e369e",
  "/models/looks/quiff-hat.bin": "c220b184c65f49f1",
  "/models/looks/quiff.bin": "7c34f1fe79ce3bd6",
  "/models/looks/shag-hat.bin": "95ad6491b09342a1",
  "/models/looks/shag.bin": "43cf9a989cb3f5c2",
  "/models/looks/sweep-hat.bin": "9025216a1a900cd9",
  "/models/looks/sweep.bin": "08a8a53dae95fd3e",
  "/models/looks/topknot-hat.bin": "b7d12b9630955f06",
  "/models/looks/topknot.bin": "c3d25e59339d0f2a",
  "/models/looks/twists-hat.bin": "eb4a53db4a829d3c",
  "/models/looks/twists.bin": "d8b2cbdbf9a8da79",
  "/models/looks/waves-hat.bin": "0df305a095e41154",
  "/models/looks/waves.bin": "ce7cae1625d73ab1",
  "/models/skater-1.bin": "97cc1107976a10fb",
  "/models/sound.bin": "aa728f1dad546e1f",
  "/music": "deed64af7772f6de",
  "/passport": "da024c5352677ba5",
  "/pond": "c2ff393c29c698ca",
  "/practice": "4f5480f2a36077cc",
  "/privacy": "352148d9a85439e9",
  "/probe": "daebc836d9b9d3e4",
  "/profile": "43041e65de5c8c1a",
  "/programs": "d56e36b3a5687023",
  "/review": "2d509dda106a3a59",
  "/sessions": "806b0e6c11f3980f",
  "/shops": "8a63057894d97a1b",
  "/skates": "3cb25e7b28b357a1",
  "/skill": "84501c410cad6714",
  "/start": "d97c096eb278b2ce",
  "/team": "3fd6239f1b2ec5a5",
  "/trophies": "86e7de635c33c94d",
  "/vendor/mediapipe-1.2.3/pose_landmarker_full.task": "4eaa5eb7a9836522",
  "/vendor/mediapipe-1.2.3/vision_bundle.mjs": "fb0c02c296f44ce0",
  "/vendor/mediapipe-1.2.3/wasm/vision_wasm_internal.js": "2aa5fd3fdd3d8208",
  "/vendor/mediapipe-1.2.3/wasm/vision_wasm_internal.wasm": "225bc06c0f51a9cf",
  "/vendor/qrcode-generator-2.0.4/qrcode.mjs": "ea91d7118a539528",
  "/vendor/supabase-js-2.119.0/supabase.js": "a867edbcfb029370",
  "/vendor/three-0.160.0/three.module.min.js": "3e690ac7d180b0aa",
  "/wardrobe": "f2d96e520dbbcecf",
  "/warmup": "277c4bcfa390a5bd"
};
// END FILES

const WORDS = "A session you picked changed. Open Skate Lodge to see it.";

const KEEP_FILES = true;

/* How a new version is fetched: this many files at a time (see install). */
const AT_ONCE = 4;

const APP = `skate-lodge-${VERSION}`;
const LIBS = `skate-lodge-libs-${LIBS_VERSION}`;
const KEEP = new Set(FILES);
const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);

/* Only a whole, plain answer from our own site is ever kept. */
const keepable = (res) => Boolean(res) && res.status === 200 && res.type === "basic" && !res.redirected;

/* Is this answer the very file this version lists? On this computer files change while building, so it isn't asked. */
async function ours(path, res) {
  if (LOCAL) return true;
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", await res.clone().arrayBuffer()));
  return Array.from(sum.subarray(0, 8), (b) => b.toString(16).padStart(2, "0")).join("") === SUMS[path];
}

/* The kept copy of a file that is already the one this version lists, or null: from this version's own set when an earlier
   try was cut off, else from an older set. A page from an older set is never used again: it keeps the headers it was served
   with (the content security policy). On this computer nothing is, because files there change with no new version. */
async function already(path, cache, older) {
  if (LOCAL) return null;
  try {
    for (const c of /\.[a-z0-9]+$/i.test(path) ? [cache, ...older] : [cache]) {
      const res = await c.match(path);
      if (res && (await ours(path, res))) return { res, here: c === cache };
    }
  } catch {
    /* Its kept files can't be read: ask the site. */
  }
  return null;
}

/* How long to wait before asking again for a file from another version, in milliseconds. */
const AGAIN = [4000, 12000];

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      if (!KEEP_FILES) return self.skipWaiting();
      const cache = await caches.open(APP);
      /* Out of the way of the page being opened (the owner's iPhone simulator check, 2026-12-13: a white page for
         seconds on the first visit after a new version). A new version is noticed while a page is open, and that page
         still reads its files from the kept set through this phone's one store of kept files: so a few files at a time,
         at low priority, instead of all of them at once. (A pause before starting was tried and left out: in headless
         Chrome it only moved the overlap onto the next page.) The very first install starts after the page has loaded
         (frame.js). */
      const queue = FILES.slice();
      const names = await caches.keys().catch(() => []);
      const older = await Promise.all(names.filter((n) => n.startsWith("skate-lodge-") && !n.startsWith("skate-lodge-libs") && n !== APP).map((n) => caches.open(n))).catch(() => []);
      const one = async () => {
        for (let path = queue.shift(); path; path = queue.shift()) {
          const kept = await already(path, cache, older);
          if (kept) {
            if (!kept.here) await cache.put(path, kept.res);
            continue;
          }
          for (let turn = 0; ; turn++) {
            const res = await fetch(path, { cache: "reload", redirect: "error", priority: "low" });
            if (!keepable(res)) throw new Error(`not kept: ${path}`);
            if (await ours(path, res)) {
              await cache.put(path, res);
              break;
            }
            if (turn === AGAIN.length) throw new Error(`from another version: ${path}`);
            await new Promise((r) => setTimeout(r, AGAIN[turn]));
          }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, one));
      /* Only once every file is in: if any failed, this version is dropped and the phone keeps the one it has. */
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      /* Every older set, and every library set from older libraries. With the off switch, every set. */
      for (const name of await caches.keys()) {
        if (name.startsWith("skate-lodge-") && !(KEEP_FILES && (name === APP || name === LIBS))) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (!KEEP_FILES || req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  /* A page opened with something after "?" is still that page; any other file must be asked for exactly. */
  if (KEEP.has(url.pathname) && (req.mode === "navigate" || !url.search)) e.respondWith(fromKept(url.pathname, req));
  else if (!url.search && LIB_DIRS.some((d) => url.pathname.startsWith(d))) e.respondWith(fromLibs(url.pathname, req, e));
});

/* A kept file, or nothing when there is none or this device's kept files can't be read: then the site answers. */
async function fromCache(name, path) {
  try {
    return await (await caches.open(name)).match(path);
  } catch {
    return undefined;
  }
}

async function fromKept(path, req) {
  if (LOCAL) {
    try {
      return await fetch(req);
    } catch {
      /* no server: use the kept copy */
    }
  }
  const hit = await fromCache(APP, path);
  return hit || fetch(req);
}

async function fromLibs(path, req, e) {
  const hit = LOCAL ? null : await fromCache(LIBS, path);
  if (hit) return hit;
  const res = await fetch(req);
  if (keepable(res)) {
    const copy = res.clone();
    e.waitUntil(ours(path, copy).then(async (yes) => (yes ? (await caches.open(LIBS)).put(path, copy) : undefined)).catch(() => {}));
  }
  return res;
}

/* What a push carries, read in this one place: its JSON, or null. */
function pushSaid(e) {
  try {
    return e.data ? e.data.json() : null;
  } catch {
    return null;
  }
}
/* Full blades (0030_sharpen_push.sql): { kind: "sharpen", minutes }. Nothing else from the push is ever shown. */
function sharpenMinutes(said) {
  const min = said && said.kind === "sharpen" ? said.minutes : null;
  return Number.isInteger(min) && min >= 0 && min <= 100000 ? min : null;
}
/* Spike alerts, to the owner's phones only (server/spikes.js, 0043): { kind: "spike", what, n }. Only a known kind and a
   whole number are read; the words are the worker's own, and never say who. */
const SPIKE_WORDS = {
  signups: "new accounts lately",
  reports: "reports filed lately",
  under13: "new reports of an account under 13",
  blocks: "blocks lately",
  proposals: "schedule and shop suggestions lately",
  failed_reads: "rink calendars failed to read lately",
  map_starts: "\"I am here\" starts today",
  asks: "friend, code and share asks today",
  new_clubs: "new clubs to check",
  waiting_clubs: "new clubs have skaters under 18 waiting",
};
/* A new club (0058): its name, in the letters a club's name can have, when the alert is about one. */
const clubName = (said) => (/^(new|waiting)_clubs$/.test(said.what) && said.n === 1 && typeof said.club === "string" && /^[A-Za-z0-9][A-Za-z0-9 '&.-]{1,59}$/.test(said.club) ? said.club : null);
function spike(said) {
  if (!said || said.kind !== "spike" || typeof said.what !== "string" || !Object.hasOwn(SPIKE_WORDS, said.what)) return null;
  return Number.isInteger(said.n) && said.n >= 0 && said.n <= 1000000 ? { what: said.what, n: said.n, club: clubName(said) } : null;
}
self.addEventListener("push", (e) => {
  const said = pushSaid(e);
  const s = spike(said);
  if (s) {
    e.waitUntil(self.registration.showNotification(s.club ? `New club: ${s.club}` : "Skate Lodge: worth a look", { body: s.club ? (s.what === "new_clubs" ? "Have a look when you can" : "Skaters under 18 are waiting") : `${s.n} ${SPIKE_WORDS[s.what]}.`, icon: "/icon-192.png", tag: `spike-${s.what}`, renotify: true }));
    return;
  }
  /* A new message (0054_messages.sql): { kind: "message" } and nothing else, so the lock screen never shows a word or a name. */
  if (said && said.kind === "message") {
    e.waitUntil(self.registration.showNotification("Skate Lodge", { body: "New message in Skate Lodge", icon: "/icon-192.png", tag: "message", renotify: true }));
    return;
  }
  /* A reminder on a club's calendar (0060_club_life.sql): never which date, or whose. */
  if (said && said.kind === "clubdate") {
    e.waitUntil(self.registration.showNotification("Skate Lodge", { body: "Something on your club's calendar is coming up", icon: "/icon-192.png", tag: "clubdate", renotify: true }));
    return;
  }
  const min = sharpenMinutes(said);
  if (min === null) {
    e.waitUntil(self.registration.showNotification("Skate Lodge", { body: WORDS, icon: "/icon-192.png", tag: "ice", renotify: true }));
    return;
  }
  const body = `You've skated ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} m on them. Find a skate shop near your rinks?`;
  e.waitUntil(self.registration.showNotification("Time to sharpen your blades", { body, icon: "/icon-192.png", tag: "sharpen", renotify: true }));
});

/* The browser renewed this phone's push address (the old one stops working). The worker can't sign in, so it never sends
   anything to our server itself: it gets the new address on this phone if the browser didn't give one, notes on this
   phone that the address changed (with the old address, so the page knows which one this was), and tells any open
   page. The next page that opens signed in saves the new address through the same path as turning alerts on, and
   forgets the old one (push.js, renewAlerts) (second look, 2026-12-05). */
const RENEWED = "push-renewed-v1"; // not "skate-lodge-...", so a new version of the files never deletes the note
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil((async () => {
    const old = e.oldSubscription && typeof e.oldSubscription.endpoint === "string" ? e.oldSubscription.endpoint : null;
    try {
      if (!e.newSubscription && !(await self.registration.pushManager.getSubscription()) && e.oldSubscription && e.oldSubscription.options) {
        await self.registration.pushManager.subscribe(e.oldSubscription.options);
      }
    } catch {
      /* The page tries again with the server's key. */
    }
    const cache = await caches.open(RENEWED);
    const before = await cache.match("/push-renewed").then((r) => (r ? r.json() : null)).catch(() => null);
    /* An address renewed twice before a page opened: the first old one is the one the server knows. */
    const note = { old: (before && before.old) || old, at: new Date().toISOString() };
    await cache.put("/push-renewed", new Response(JSON.stringify(note), { headers: { "content-type": "application/json" } }));
    for (const c of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) c.postMessage({ type: "push-renewed" });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  /* The week, My skates for full blades, Messages, the club's calendar, or the Reports page for the owner's spike alerts (the
     owner, 2026-12-13: "The Reports page"): only one of these, whatever the alert says. That last page itself still shows
     nothing to anyone but the owner. */
  const tag = String(e.notification.tag || "");
  const to = tag === "sharpen" ? "/skates" : tag === "message" ? "/messages" : tag === "clubdate" ? "/team" : /^spike-[a-z0-9_]+$/.test(tag) ? "/review" : "/";
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => new URL(c.url).origin === self.location.origin);
    if (open) {
      try {
        await open.focus();
        /* navigate() works only on a window this worker controls; otherwise open the page in a new one. */
        if ("navigate" in open && (await open.navigate(to))) return;
      } catch {
        /* fall through */
      }
    }
    await self.clients.openWindow(to);
  })());
});
