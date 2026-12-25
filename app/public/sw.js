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
const VERSION = "97eff11534d7";
const LIBS_VERSION = "78607ab89c84";
const FILES = [
  "/account",
  "/apple-touch-icon.png",
  "/club",
  "/coach",
  "/css/addhome.css",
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
  "/data/skills/adaptive-badges.json",
  "/data/skills/adaptive.json",
  "/data/skills/artistry.json",
  "/data/skills/axel.json",
  "/data/skills/dance.json",
  "/data/skills/hockey.json",
  "/data/skills/index.json",
  "/data/skills/lts-adult.json",
  "/data/skills/lts-basic.json",
  "/data/skills/lts-freeskate.json",
  "/data/skills/pairs.json",
  "/data/skills/snowplow-sam.json",
  "/data/skills/speed.json",
  "/data/skills/synchro.json",
  "/data/skills/theatre.json",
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
  "/img/pond/head.webp",
  "/img/pond/home.webp",
  "/img/pond/page.webp",
  "/img/pond/tile.webp",
  "/img/pond/wide.webp",
  "/img/things.webp",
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
  "/js/addhome.js",
  "/js/addhome/model.js",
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
  "/js/frame/sheet.js",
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
  "/js/home/jump.js",
  "/js/home/logic.js",
  "/js/home/pond.js",
  "/js/home/rings.js",
  "/js/home/room.js",
  "/js/home/skates.js",
  "/js/home/tiles.js",
  "/js/home/welcome.js",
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
  "/js/learn.js",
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
  "/js/messages/person.js",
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
  "/js/practice/picker.js",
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
  "/js/skill/cards-programs.js",
  "/js/skill/cards-same.js",
  "/js/skill/cards-together.js",
  "/js/skill/cards.js",
  "/js/skill/covers.js",
  "/js/skill/facts.js",
  "/js/skill/follow.js",
  "/js/skill/heads.js",
  "/js/skill/link.js",
  "/js/skill/lookbook.js",
  "/js/skill/looks.js",
  "/js/skill/mates.js",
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
  "/js/tour/bits.js",
  "/js/tour/plan.js",
  "/js/tour/preview.js",
  "/js/tour/tries.js",
  "/js/trophies.js",
  "/js/util.js",
  "/js/videos.js",
  "/js/wardrobe.js",
  "/js/warmup.js",
  "/js/warmup/model.js",
  "/js/week.js",
  "/js/words.js",
  "/jumplab",
  "/learn",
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
const LIB_DIRS = ["/img/ponds/","/models/","/vendor/mediapipe-1.2.3/","/vendor/three-0.160.0/"];
const SUMS = {
  "/account": "4090c77e2536e923",
  "/apple-touch-icon.png": "565d76c465f4fec4",
  "/club": "551958178a6a6e03",
  "/coach": "8e2798f3920d62dc",
  "/css/addhome.css": "2a9ebe34f67259aa",
  "/css/app.css": "305d61e4ff83a174",
  "/css/club.css": "7c51503b3f9de789",
  "/css/coach.css": "9813812222483e22",
  "/css/desktop.css": "72c51240e68cd86a",
  "/css/firstday.css": "5acdf62609f48989",
  "/css/fonts.css": "f4d1e39c0c3befb0",
  "/css/frame.css": "58fb15613606d1e4",
  "/css/friends.css": "d8e4c09a61b79e99",
  "/css/game.css": "79df2aefeecc688b",
  "/css/home.css": "cd03f370d7c0e059",
  "/css/journal.css": "a4aeeeaa5d5995f5",
  "/css/jumplab.css": "26cce8f4f3a9d52e",
  "/css/map.css": "47e56d2f0c418940",
  "/css/messages.css": "f7fccc5420f3ee25",
  "/css/music.css": "2bc5ea10de54d7a0",
  "/css/passport.css": "2793c12a9792b7cb",
  "/css/pond.css": "9aebac2537a20b3e",
  "/css/practice.css": "64d48f529fec421c",
  "/css/privacy.css": "55af4ae946130cf2",
  "/css/profile.css": "3de4604b7df4e740",
  "/css/programs.css": "fcf5fab57de0ffaf",
  "/css/rink.css": "c17b53fd227b5b23",
  "/css/sessions.css": "d7782ef22c70f2e4",
  "/css/shows.css": "257b5b15875e0e61",
  "/css/skates.css": "c0173fb951b75d18",
  "/css/skill.css": "98e8c2ada9133160",
  "/css/team.css": "7bac8bed44d7ed30",
  "/css/tour.css": "649b61b034dcf4d5",
  "/css/trophies.css": "d06a186fbe76531a",
  "/css/wardrobe.css": "6b0c519b5125b060",
  "/css/warmup.css": "2cd439ad0c6ba078",
  "/css/week.css": "db7a9c4e4be0fb4d",
  "/css/you.css": "b319930f547a1cda",
  "/data/skills/adaptive-badges.json": "2c85f52fe9346c39",
  "/data/skills/adaptive.json": "685f2ef70542c54b",
  "/data/skills/artistry.json": "d5e83dcd53773554",
  "/data/skills/axel.json": "341a7ad2454e3e22",
  "/data/skills/dance.json": "a62c9d0bea0a4024",
  "/data/skills/hockey.json": "0af3041640d79b27",
  "/data/skills/index.json": "8becd1f492371f18",
  "/data/skills/lts-adult.json": "efcd4f5ad023d37d",
  "/data/skills/lts-basic.json": "ae52c44dafd94c10",
  "/data/skills/lts-freeskate.json": "24e321eb301a6dcf",
  "/data/skills/pairs.json": "7486ef94bdc4feff",
  "/data/skills/snowplow-sam.json": "ebbdffdb798f043c",
  "/data/skills/speed.json": "261aa555a78e35d6",
  "/data/skills/synchro.json": "4105cbf2aa3c82f4",
  "/data/skills/theatre.json": "9c3215b6f8d0e30b",
  "/data/videos.json": "b34d25e12abdf873",
  "/explore": "396bd9c13410fd16",
  "/first-day": "e0aac5e3318bd180",
  "/fonts/atkinson-next-italic-latin.woff2": "6e221fe2869a755f",
  "/fonts/atkinson-next-latin.woff2": "1e4cea71d75ec427",
  "/friends": "7e9a968e4ea6dc43",
  "/home": "f9babfafe54e3ce6",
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
  "/img/pond/head.webp": "a5783aedc870950a",
  "/img/pond/home.webp": "dd4cd48d607ecba6",
  "/img/pond/page.webp": "8f969331a2c42328",
  "/img/pond/tile.webp": "32772eded457227d",
  "/img/pond/wide.webp": "2e6678b9b772239b",
  "/img/ponds/bold-head.webp": "ec88249d0d1fb433",
  "/img/ponds/bold-home.webp": "989d1ca84867f389",
  "/img/ponds/bold-page.webp": "5525a94eabfa1ff7",
  "/img/ponds/bold-tile.webp": "bc54e1c7c854a358",
  "/img/ponds/bold-wide.webp": "8468ec37a552bdfc",
  "/img/ponds/cabin-head.webp": "6940bb344dae0504",
  "/img/ponds/cabin-home.webp": "5ccdf5036edad719",
  "/img/ponds/cabin-page.webp": "0a51ad743c918533",
  "/img/ponds/cabin-tile.webp": "d7c837a117f97994",
  "/img/ponds/cabin-wide.webp": "58e029ecbb846fe2",
  "/img/ponds/candy-head.webp": "375c170b39a8a499",
  "/img/ponds/candy-home.webp": "fb1901202fdad6cf",
  "/img/ponds/candy-page.webp": "64c7e5e63aa9a730",
  "/img/ponds/candy-tile.webp": "ed30a9588f0223a6",
  "/img/ponds/candy-wide.webp": "57049da28ed94e55",
  "/img/ponds/evergreen-head.webp": "385a31f5984f409a",
  "/img/ponds/evergreen-home.webp": "48837a404a6c67bf",
  "/img/ponds/evergreen-page.webp": "ca69c52e5e553945",
  "/img/ponds/evergreen-tile.webp": "62cf347d3e6aefa5",
  "/img/ponds/evergreen-wide.webp": "095be745275afcb0",
  "/img/ponds/iceberry-head.webp": "0e6f223e23f876f9",
  "/img/ponds/iceberry-home.webp": "da1e1fa4acc6e3fe",
  "/img/ponds/iceberry-page.webp": "c9e0de269700de8b",
  "/img/ponds/iceberry-tile.webp": "d12cfd5bea611fdb",
  "/img/ponds/iceberry-wide.webp": "0c2143780b534532",
  "/img/ponds/journal-head.webp": "5a488e845f20c139",
  "/img/ponds/journal-home.webp": "56189a6d215210de",
  "/img/ponds/journal-page.webp": "4a679c987d8f87b4",
  "/img/ponds/journal-tile.webp": "6f79f3e1efd2bb9b",
  "/img/ponds/journal-wide.webp": "08a71f0764ee489e",
  "/img/ponds/neon-head.webp": "c5b3f8f5ed8a7ee9",
  "/img/ponds/neon-home.webp": "c23c1662518781a8",
  "/img/ponds/neon-page.webp": "2ac6905f1c73e02a",
  "/img/ponds/neon-tile.webp": "04dce2572464f55a",
  "/img/ponds/neon-wide.webp": "b51aef8ae568b5b2",
  "/img/ponds/nightice-head.webp": "d36d439b3ac75993",
  "/img/ponds/nightice-home.webp": "43917b49d0061e20",
  "/img/ponds/nightice-page.webp": "1ffb42e024703f22",
  "/img/ponds/nightice-tile.webp": "93e223d94bd59259",
  "/img/ponds/nightice-wide.webp": "7e8254f98b5bbe32",
  "/img/ponds/pixel-head.webp": "7016dbea2c356f96",
  "/img/ponds/pixel-home.webp": "ea7ed24f8d453961",
  "/img/ponds/pixel-page.webp": "985eee337bb5cd32",
  "/img/ponds/pixel-tile.webp": "eeaf67d039ba23a2",
  "/img/ponds/pixel-wide.webp": "ce02c0740c7db864",
  "/img/ponds/purplegold-head.webp": "afd7f784e70b060e",
  "/img/ponds/purplegold-home.webp": "81dd782fd828ac16",
  "/img/ponds/purplegold-page.webp": "71c0a8fbd84b68a4",
  "/img/ponds/purplegold-tile.webp": "a80d844933ffe332",
  "/img/ponds/purplegold-wide.webp": "bf8bf0a940ef5aa1",
  "/img/ponds/rinklines-head.webp": "16e7e5f4cfa87d97",
  "/img/ponds/rinklines-home.webp": "3a0050cb08a5b148",
  "/img/ponds/rinklines-page.webp": "66bacdb60303a5d0",
  "/img/ponds/rinklines-tile.webp": "e09bde263c92d23b",
  "/img/ponds/rinklines-wide.webp": "1cbef0406fe0f025",
  "/img/ponds/seattle-head.webp": "3107471d6571416c",
  "/img/ponds/seattle-home.webp": "d892be6789cb8cec",
  "/img/ponds/seattle-page.webp": "b9057ee51cf95f39",
  "/img/ponds/seattle-tile.webp": "bff82f953703f229",
  "/img/ponds/seattle-wide.webp": "be15d36439465b38",
  "/img/ponds/snowglobe-head.webp": "881f6be2fd3c6b2e",
  "/img/ponds/snowglobe-home.webp": "46dc22582a1b8c51",
  "/img/ponds/snowglobe-page.webp": "b7fafcade6411c5d",
  "/img/ponds/snowglobe-tile.webp": "8f25dc9e511cebb6",
  "/img/ponds/snowglobe-wide.webp": "ec17f4c127c495d3",
  "/img/ponds/sunrise-head.webp": "5c3e6828c0c17deb",
  "/img/ponds/sunrise-home.webp": "f914a7343ad84c52",
  "/img/ponds/sunrise-page.webp": "bf4a6cebe41bff70",
  "/img/ponds/sunrise-tile.webp": "842b9b7882ef36ca",
  "/img/ponds/sunrise-wide.webp": "468255e2e2050ebe",
  "/img/ponds/themes.webp": "47ae0f154d9a262b",
  "/img/things.webp": "6d893b108653dbcd",
  "/img/welcome-spiral.webp": "fa37aa73a58d0c66",
  "/img/welcome-stroke.webp": "3aef1ab365f4cf5e",
  "/": "9b74222b1e148c78",
  "/journal": "11b6551912fd620a",
  "/js/account.js": "192a7d62d33d39e4",
  "/js/account/age.js": "ca3297c3bb82760c",
  "/js/account/auto.js": "25d872b7f87e9d20",
  "/js/account/breach.js": "e8f998c0c4ea6f00",
  "/js/account/clear.js": "c71d0c1f7f81446e",
  "/js/account/client.js": "81e64938dcc2a2e7",
  "/js/account/coaches.js": "4ffbd03585a24dde",
  "/js/account/home.js": "c05f8bf67e90178d",
  "/js/account/icon.js": "a40f16afa948515c",
  "/js/account/look.js": "9ed8321ceaea5d90",
  "/js/account/movein.js": "2b9575772d6031a3",
  "/js/account/need.js": "5a60078fd0623428",
  "/js/account/online.js": "33d6e40269cecef2",
  "/js/account/pwcode.js": "d4c336590595084e",
  "/js/account/records.js": "8ae6f4c2f83c4ff7",
  "/js/account/season.js": "d2661dfba3771bc6",
  "/js/account/stamps.js": "232f19be3bd8a7c4",
  "/js/account/sync.js": "f541feea81e7829a",
  "/js/account/waiting.js": "9b9526979f232a83",
  "/js/account/wipe.js": "09464d7077967273",
  "/js/addhome.js": "5ca4264125300867",
  "/js/addhome/model.js": "96561875cf3e36b3",
  "/js/celebrate/card.js": "9dbf0dc19ecab634",
  "/js/celebrate/celebrate.js": "1ee02a2fc2a93dc1",
  "/js/celebrate/confetti.js": "8ad3e4b9f75ca33a",
  "/js/celebrate/stamps.js": "de0d02da75574fcf",
  "/js/club.js": "f71e028aab094c79",
  "/js/club/duo.js": "9f2587ed40e5f149",
  "/js/club/names.js": "454b3b127559aa2d",
  "/js/club/rink.js": "fd465e56ec59c751",
  "/js/club/rooms.js": "d0e31893ba8ca898",
  "/js/coach.js": "66ed6819c25833df",
  "/js/coachclip/api.js": "79c5fad0b773a6e0",
  "/js/coachclip/coach.js": "076e0ca7847be28d",
  "/js/coachclip/cues.js": "d31441ad43acdf35",
  "/js/coachclip/dressed.js": "aab6ce75f779f04b",
  "/js/coachclip/duo.js": "8d2d05db7041730b",
  "/js/coachclip/moves.js": "d2ee55aa966e2eb3",
  "/js/coachclip/mp4.js": "80d85a1c5f1088ac",
  "/js/coachclip/send.js": "d858dca90c6a1f19",
  "/js/coachclip/show.js": "799bb9089f48f331",
  "/js/coachclip/shown.js": "c20ae07d26cd1ff9",
  "/js/coachclip/shrink.js": "118a650695a6f92b",
  "/js/coachclip/trim.js": "51d18a1b9215666a",
  "/js/coachclip/view.js": "1b1942feeb4b0c05",
  "/js/crowd.js": "8fcfb7eb97f5e256",
  "/js/early.js": "197e41c01e76a50b",
  "/js/explore.js": "4dfb96306bb2a4d7",
  "/js/firstday.js": "1c1f2268a6017ade",
  "/js/firstday/model.js": "fb98cb31051dc3b2",
  "/js/formmsg.js": "d87efc426ea7dccf",
  "/js/frame.js": "c203ac98c8ef325c",
  "/js/frame/bar.js": "ed015ab729e1542f",
  "/js/frame/cloud.js": "cc8c4b414e17c7a6",
  "/js/frame/columns.js": "016f21f757c9f933",
  "/js/frame/face.js": "03f0c528bfdf4789",
  "/js/frame/find.js": "a95a27ce97a442e1",
  "/js/frame/go.js": "778e251787e5fcb3",
  "/js/frame/icons.js": "26ece370915f3dc3",
  "/js/frame/meter.js": "cbaa55d226c1fee4",
  "/js/frame/opened.js": "9979fdc6cd8e790e",
  "/js/frame/pages.js": "088e9a6a6fb3b8a8",
  "/js/frame/plusxp.js": "7c95cabb4801231d",
  "/js/frame/ring.js": "8704b30619bcf4f9",
  "/js/frame/sheet.js": "b8a69468903147a0",
  "/js/frame/side.js": "82fe79cc1652879d",
  "/js/frame/visits.js": "fd05c27b3f36478e",
  "/js/fresh.js": "d77692ff509b503e",
  "/js/friends.js": "bb47d5a5d6d8485f",
  "/js/friends/choices.js": "b5f5e4e3f6add38d",
  "/js/friends/code.js": "da2c571e7f88847c",
  "/js/friends/jumps.js": "b3b71aafbc19cc68",
  "/js/friends/mate.js": "7ab52d7a30bebef6",
  "/js/friends/qr.js": "6b610cb4a8d92d18",
  "/js/friends/same.js": "c84774300fb0d74e",
  "/js/from-coach.js": "f4ffe0eee69cf8c9",
  "/js/game/badges.js": "7119ab7cb44b31a1",
  "/js/game/bell.js": "191d91a47052a20f",
  "/js/game/goes.js": "2654b77f7d2103c8",
  "/js/game/inboxcache.js": "b5353638e0383fcd",
  "/js/game/jumpshelf.js": "4c45b771d8998dd3",
  "/js/game/kisscry.js": "1a6bd009607ed168",
  "/js/game/rewards.js": "819e5d26b67c5374",
  "/js/game/road.js": "d567334bb1607ddf",
  "/js/game/seasonsheet.js": "c601e20276ba3c78",
  "/js/game/weeksheet.js": "d2049ef4ed56972f",
  "/js/game/xp.js": "db1f218d76c069cd",
  "/js/home.js": "ab6a886430aca892",
  "/js/home/after.js": "aac43a53ffceb6b0",
  "/js/home/club.js": "2970be1093213d91",
  "/js/home/firstday.js": "dcc4f39d415efefa",
  "/js/home/hero.js": "58bed3a2bcc41754",
  "/js/home/jump.js": "34fa3e01dfc7f369",
  "/js/home/logic.js": "26736d9d8ab2a8e5",
  "/js/home/pond.js": "b9c41aa0f8a6f6a8",
  "/js/home/rings.js": "479df54762857e61",
  "/js/home/room.js": "8a4130cb082efdf6",
  "/js/home/skates.js": "6f91fc4a76990270",
  "/js/home/tiles.js": "7056c226e1c2450e",
  "/js/home/welcome.js": "8c6a793c2ce5b80b",
  "/js/ice.js": "0140791ad6630030",
  "/js/ice/phone.js": "eb167e591455354a",
  "/js/ice/weekview.js": "986026d31c175789",
  "/js/journal.js": "16828da65d5b05b1",
  "/js/journal/look.js": "633f8171f189cdde",
  "/js/journal/model.js": "cda19fb5d31c51d8",
  "/js/journal/store.js": "a3746bc00a9e0c40",
  "/js/journal/sync.js": "720446fdb216d6f6",
  "/js/jump/best.js": "4070f4cbee85ce62",
  "/js/jump/clip.js": "861c1bfe26873df5",
  "/js/jump/container.js": "d110ad1bcc10f4f9",
  "/js/jump/draw.js": "374f4ce7e486b64a",
  "/js/jump/history.js": "b34ebbc114c2825f",
  "/js/jump/integrity.js": "3af6c9553c6781ff",
  "/js/jump/saved.js": "29702733af9b2338",
  "/js/jump/stage.js": "02c6d6c097143df0",
  "/js/jump/status.js": "1b82cc214f6f83fa",
  "/js/jump/strip.js": "8c039e950246ee28",
  "/js/jump/tiles.js": "fef7839cb7661494",
  "/js/jump/tracker.js": "00fa6213076aff74",
  "/js/jump/turns.js": "4a5b4ca8fec5a0c2",
  "/js/jumplab.js": "411c5e1eff457140",
  "/js/learn.js": "a0491684b63b52e6",
  "/js/look.js": "76f24f219b4bfbd0",
  "/js/map.js": "b4f6d04e19c63c0d",
  "/js/map/ground.js": "33b1fc87d751ef9b",
  "/js/map/ice.js": "7348cd0440e0256a",
  "/js/map/layout.js": "cfd43b39e5e10ae1",
  "/js/map/shapes.js": "581fa4dd6637005d",
  "/js/map/sound.js": "0430e3492f728425",
  "/js/map/view.js": "efb89ad39d51b146",
  "/js/messages.js": "4fe15978dcee906d",
  "/js/messages/api.js": "394c3bb1556bda72",
  "/js/messages/channel.js": "94dd9a26f4bd0399",
  "/js/messages/el.js": "d67bb34abb427794",
  "/js/messages/model.js": "984f9e284356c9c3",
  "/js/messages/newest.js": "44c8b62ecb9b1170",
  "/js/messages/person.js": "5f3e6c1a6d1b010c",
  "/js/messages/pictures.js": "7ec45a2b4174ed09",
  "/js/messages/thread.js": "84598181c5f2cb1e",
  "/js/messages/words.js": "a7ddf50da7942232",
  "/js/music.js": "09f6a2d69037915b",
  "/js/music/clean.js": "69717520c2f201c0",
  "/js/music/model.js": "c0f52045bd8790a6",
  "/js/music/parts.js": "d1386513d433ce3f",
  "/js/music/read.js": "35df33d3fd172087",
  "/js/music/store.js": "0774d504fc2ec1e3",
  "/js/myice.js": "52ca11b676fbb798",
  "/js/passport.js": "6fb3c6710aceb07b",
  "/js/passport/checkin.js": "a8744a441ea57459",
  "/js/passport/here.js": "d971cb5c109948f2",
  "/js/passport/moment.js": "f6ae068eb2a4a247",
  "/js/passport/stamps.js": "0a29fe5f60639d08",
  "/js/place.js": "095942b5847848bb",
  "/js/pond.js": "3b2f60b0716a63f9",
  "/js/pond/figures.js": "f66957c3c9c62784",
  "/js/pond/heads.js": "8dd52f07edfb236d",
  "/js/pond/stickers.js": "e1fbdb8f3c859d51",
  "/js/practice.js": "dfd714a5419d78db",
  "/js/practice/aches.js": "44ae6309153bdd62",
  "/js/practice/cheer.js": "4a47fa6c9e85285b",
  "/js/practice/list.js": "0069e5e930ec25b5",
  "/js/practice/log.js": "b0fe8d2264ff3029",
  "/js/practice/picker.js": "3f96d4a9aa2b3d40",
  "/js/practice/punch.js": "61458fb1c0efbb01",
  "/js/practice/punchcard.js": "979190ed374031ac",
  "/js/practice/room.js": "c6c4b6b02f10ebd5",
  "/js/practice/skills.js": "0d5b33d7fe905fe2",
  "/js/practice/stars.js": "9b54fbcffd5ea1df",
  "/js/practice/tonight.js": "75318b514e6ad87d",
  "/js/practice/weekcard.js": "1bb00dfcd4209f0e",
  "/js/practice/wide.js": "749e4548433c98c4",
  "/js/privacy.js": "4e77200a8570624f",
  "/js/probe.js": "6c8c874ef5331392",
  "/js/profile.js": "22638121ed636e63",
  "/js/profile/art.js": "f8457a28e68398d5",
  "/js/program/plan.js": "5decf8822a86f085",
  "/js/programs.js": "348a1a88edfdfc43",
  "/js/push.js": "0de49d097eb9d00a",
  "/js/report/model.js": "38d6960ddd45531b",
  "/js/report/picks.js": "3607fa3f6fc675f0",
  "/js/report/picture.js": "7906d3c5e31c991c",
  "/js/report/view.js": "7c0a77d4ff3a376e",
  "/js/reports.js": "72dcbca81f355d6f",
  "/js/review.js": "9e2f3f6094c29340",
  "/js/safety/menu.js": "c401d3fa44b75a12",
  "/js/schedule.js": "457b463cf4d8d7dc",
  "/js/season/model.js": "45c3f74395fdd7c1",
  "/js/season/open.js": "6e783fc091cd35ba",
  "/js/season/week.js": "a61d17fff66f8aff",
  "/js/season/weekopen.js": "080e1dfab79e978e",
  "/js/sessions.js": "77eb776551d58ed1",
  "/js/sessions/model.js": "d34406b3f01e98ed",
  "/js/shared.js": "f81b290a102b4084",
  "/js/shops.js": "4cf13d2ef1d64500",
  "/js/shops/list.js": "8d937de1fe90f232",
  "/js/shops/logic.js": "ac64625c0162d409",
  "/js/skates.js": "026841953c3c8b60",
  "/js/skates/blade.js": "adf06f6bbb2b6e76",
  "/js/skates/clock.js": "7d530159ba95f2bc",
  "/js/skates/edges.js": "b0bb8314bef76180",
  "/js/skates/model.js": "da8b1d2003667b62",
  "/js/skates/store.js": "4faae58e013a4578",
  "/js/skates/ui.js": "1df61fe3e7bb4afa",
  "/js/skill.js": "2b5b817e1348006a",
  "/js/skill/booth.js": "c642b128f027553d",
  "/js/skill/cards-free.js": "482e51564c11f7e4",
  "/js/skill/cards-more.js": "e1838ca4ec1d539e",
  "/js/skill/cards-programs.js": "04de0e6a43e5f57b",
  "/js/skill/cards-same.js": "4de68908a9fcc511",
  "/js/skill/cards-together.js": "40e9aff07a1fdcb4",
  "/js/skill/cards.js": "b152fa22016ec31c",
  "/js/skill/covers.js": "9dd285bfff29301e",
  "/js/skill/facts.js": "3889dec2c7b1305f",
  "/js/skill/follow.js": "199faaaf4378c632",
  "/js/skill/heads.js": "5f3f32e139803733",
  "/js/skill/link.js": "c628e096a9189457",
  "/js/skill/lookbook.js": "a11935c856bf9a55",
  "/js/skill/looks.js": "7db8c8faca8e6b44",
  "/js/skill/mates.js": "601819deea9f0404",
  "/js/skill/moves.js": "eb66ed0df7976348",
  "/js/skill/moving.js": "8beafa06605dd8a3",
  "/js/skill/outfit.js": "c27df08b7b927018",
  "/js/skill/pictures.js": "2b7c0e9bbdec3b4d",
  "/js/skill/poses.js": "38388f36f121ddcd",
  "/js/skill/prints.js": "8c85ce7ee4754242",
  "/js/skill/setlist.js": "d46a8908795a8af5",
  "/js/skill/skater.js": "6eba1c3b74bf1a69",
  "/js/skill/soft.js": "ddccf92a14617044",
  "/js/skill/view.js": "a2c2148181c115fa",
  "/js/skill/you.js": "adabf6334d5268fa",
  "/js/start.js": "c8356dd9826af733",
  "/js/start/name.js": "a7f6c895ff081cbf",
  "/js/team.js": "1ee4b06daf46c8fb",
  "/js/team/approve.js": "be03f6200593c2b2",
  "/js/team/calendar.js": "cd6597f0bdc5f695",
  "/js/team/came.js": "241f0271c47be334",
  "/js/team/doors.js": "4cc8ccb331d61165",
  "/js/team/fundraisers.js": "301f70d22366a845",
  "/js/team/garment.js": "1251463758cbb180",
  "/js/team/hours.js": "61f04d88db26d4bf",
  "/js/team/ics.js": "a29885e16a23b173",
  "/js/team/model.js": "a2a1e9d07755ed10",
  "/js/team/orders.js": "f3d37da6d072bae9",
  "/js/team/parts.js": "a7dd684861a30b9b",
  "/js/team/phone.js": "1f5ff4419c7af257",
  "/js/team/quarters.js": "d0ba927f0667b5f6",
  "/js/tour.js": "dfb44717b6e8f568",
  "/js/tour/bits.js": "18e88f3c942787a7",
  "/js/tour/plan.js": "c2deacd913dc2d88",
  "/js/tour/preview.js": "cce64eaec7ef8060",
  "/js/tour/tries.js": "d41fbc431c8ea040",
  "/js/trophies.js": "0a73c78c17e41bcb",
  "/js/util.js": "a80aeea38036913f",
  "/js/videos.js": "2c9bfce6b7977665",
  "/js/wardrobe.js": "4bc7355fe685359d",
  "/js/warmup.js": "81f7cc0073dc2c17",
  "/js/warmup/model.js": "6e8a6800ec496a41",
  "/js/week.js": "a60fb29784fe3583",
  "/js/words.js": "1f7ba0da9b42f6cd",
  "/jumplab": "8caa9fb26b8f9be9",
  "/learn": "ed1e564fc30f0717",
  "/manifest.webmanifest": "78c015da52b9519c",
  "/map": "95ffec544dfdbe9f",
  "/messages": "c3a573ad5090edef",
  "/models/looks/braids-hat.bin": "f87caf10ac63d2cc",
  "/models/looks/braids.bin": "b23002df4c9a8606",
  "/models/looks/bun-hat.bin": "d6ea90cc0256ac06",
  "/models/looks/bun.bin": "269e330819ea3c2a",
  "/models/looks/buns-hat.bin": "90b41676ae98f11b",
  "/models/looks/buns.bin": "b25ed89c93eb40f9",
  "/models/looks/buzz-hat.bin": "df774295f233c7e9",
  "/models/looks/buzz.bin": "5de0037986ced450",
  "/models/looks/coils-hat.bin": "ec01843eb8f73b85",
  "/models/looks/coils.bin": "b0ff4c7fe0338f35",
  "/models/looks/crop-hat.bin": "a8f1b65e9ebf35f7",
  "/models/looks/crop.bin": "632f0dc49ba4921c",
  "/models/looks/curls-hat.bin": "96781341b56da928",
  "/models/looks/curls.bin": "ac1ceb9ac5a8f308",
  "/models/looks/curly-hat.bin": "69a7eb6e06569bca",
  "/models/looks/curly.bin": "f5089479b9f7899f",
  "/models/looks/face.bin": "d5e5557fbdf613d9",
  "/models/looks/french-hat.bin": "48ea2fdd33777216",
  "/models/looks/french.bin": "3eb9d487309c0a78",
  "/models/looks/loose-hat.bin": "dc54d1226257f941",
  "/models/looks/loose.bin": "455a38248459ebaa",
  "/models/looks/messy-hat.bin": "515e8f3596fe8812",
  "/models/looks/messy.bin": "cf4769c50ed733f2",
  "/models/looks/pony-hat.bin": "37c3f82ad3017edb",
  "/models/looks/pony.bin": "ee7e8d4ef09e369e",
  "/models/looks/quiff-hat.bin": "319b8c126a93c431",
  "/models/looks/quiff.bin": "2610edebaf37add4",
  "/models/looks/shag-hat.bin": "2ecf7cd3b1d7c4b2",
  "/models/looks/shag.bin": "d3ed796cc654dc9d",
  "/models/looks/sweep-hat.bin": "7935e01b37a13fab",
  "/models/looks/sweep.bin": "355d66ca366c66e9",
  "/models/looks/topknot-hat.bin": "b7d12b9630955f06",
  "/models/looks/topknot.bin": "c3d25e59339d0f2a",
  "/models/looks/twists-hat.bin": "b3aa26085071aed0",
  "/models/looks/twists.bin": "d8b2cbdbf9a8da79",
  "/models/looks/waves-hat.bin": "8be364f63a907d83",
  "/models/looks/waves.bin": "ce7cae1625d73ab1",
  "/models/skater-1.bin": "96ce924a2166843d",
  "/models/sound.bin": "aa728f1dad546e1f",
  "/music": "1074e4efa1c743a9",
  "/passport": "ae04a4c443b1b180",
  "/pond": "9a235290af3c4a40",
  "/practice": "3313c6f2b3417861",
  "/privacy": "5156e4989acbf575",
  "/probe": "12e69aab212e003d",
  "/profile": "bb0af5725989384e",
  "/programs": "6e872a8342c29b24",
  "/review": "47c1bf64381c7876",
  "/sessions": "2ee16bf302816846",
  "/shops": "e9ebaf946c0f0734",
  "/skates": "aaa1e4327916bf9e",
  "/skill": "02af5b9766d8ea17",
  "/start": "b30efe88a555b376",
  "/team": "3a915ca81c177175",
  "/trophies": "cf03802c1782b1bf",
  "/vendor/mediapipe-1.2.3/pose_landmarker_full.task": "4eaa5eb7a9836522",
  "/vendor/mediapipe-1.2.3/vision_bundle.mjs": "fb0c02c296f44ce0",
  "/vendor/mediapipe-1.2.3/wasm/vision_wasm_internal.js": "2aa5fd3fdd3d8208",
  "/vendor/mediapipe-1.2.3/wasm/vision_wasm_internal.wasm": "225bc06c0f51a9cf",
  "/vendor/qrcode-generator-2.0.4/qrcode.mjs": "ea91d7118a539528",
  "/vendor/supabase-js-2.119.0/supabase.js": "a867edbcfb029370",
  "/vendor/three-0.160.0/three.module.min.js": "3e690ac7d180b0aa",
  "/wardrobe": "af3a44238ad1813f",
  "/warmup": "3a85745d848b568b"
};
// END FILES

const WORDS = "A session you picked has changed. Open Skate Lodge to see it.";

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
    e.waitUntil(self.registration.showNotification(s.club ? `New club: ${s.club}` : "Skate Lodge: worth a look", { body: s.club ? (s.what === "new_clubs" ? "Have a look when you can" : "Skaters under 18 are waiting to join") : `${s.n} ${SPIKE_WORDS[s.what]}.`, icon: "/icon-192.png", tag: `spike-${s.what}`, renotify: true }));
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
