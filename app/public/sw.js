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
const VERSION = "d11f8c03231b";
const LIBS_VERSION = "5696bec0d24a";
const FILES = [
  "/account",
  "/apple-touch-icon.png",
  "/club",
  "/coach",
  "/css/addhome.css",
  "/css/app.css",
  "/css/board.css",
  "/css/calendar.css",
  "/css/challenge.css",
  "/css/club.css",
  "/css/coach.css",
  "/css/codes.css",
  "/css/desktop.css",
  "/css/firstday.css",
  "/css/fonts.css",
  "/css/frame.css",
  "/css/friends.css",
  "/css/game.css",
  "/css/hatch.css",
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
  "/icons/black.webmanifest",
  "/icons/black.webp",
  "/icons/eight.webmanifest",
  "/icons/eight.webp",
  "/icons/lodge.webmanifest",
  "/icons/lodge.webp",
  "/icons/skate.webmanifest",
  "/icons/skate.webp",
  "/icons/uwfs.webmanifest",
  "/icons/uwfs.webp",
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
  "/js/account/codes.js",
  "/js/account/home.js",
  "/js/account/icon.js",
  "/js/account/look.js",
  "/js/account/movein.js",
  "/js/account/need.js",
  "/js/account/online.js",
  "/js/account/pwcode.js",
  "/js/account/records.js",
  "/js/account/room.js",
  "/js/account/season.js",
  "/js/account/stamps.js",
  "/js/account/sync.js",
  "/js/account/trouble.js",
  "/js/account/waiting.js",
  "/js/account/wipe.js",
  "/js/addhome.js",
  "/js/addhome/model.js",
  "/js/buddy/hatch.js",
  "/js/buddy/hatchup.js",
  "/js/buddy/list.js",
  "/js/buddy/models.js",
  "/js/buddy/room.js",
  "/js/celebrate/card.js",
  "/js/celebrate/celebrate.js",
  "/js/celebrate/confetti.js",
  "/js/celebrate/stamps.js",
  "/js/challenge/card.js",
  "/js/challenge/club.js",
  "/js/challenge/ends.js",
  "/js/challenge/home.js",
  "/js/challenge/lanterns.js",
  "/js/challenge/logic.js",
  "/js/challenge/page.js",
  "/js/challenge/show.js",
  "/js/club.js",
  "/js/club/duo.js",
  "/js/club/faces.js",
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
  "/js/frame/turn.js",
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
  "/js/game/cases.js",
  "/js/game/double.js",
  "/js/game/gifts.js",
  "/js/game/goes.js",
  "/js/game/inboxcache.js",
  "/js/game/jumpshelf.js",
  "/js/game/kisscry.js",
  "/js/game/minutes.js",
  "/js/game/rewards.js",
  "/js/game/road.js",
  "/js/game/seasonsheet.js",
  "/js/game/weeksheet.js",
  "/js/game/xp.js",
  "/js/home.js",
  "/js/home/after.js",
  "/js/home/calendar.js",
  "/js/home/club.js",
  "/js/home/firstday.js",
  "/js/home/hero.js",
  "/js/home/jump.js",
  "/js/home/lap.js",
  "/js/home/logic.js",
  "/js/home/pond.js",
  "/js/home/rings.js",
  "/js/home/room.js",
  "/js/home/skates.js",
  "/js/home/tiles.js",
  "/js/home/welcome.js",
  "/js/ice.js",
  "/js/ice/follow.js",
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
  "/js/messages/alerts.js",
  "/js/messages/api.js",
  "/js/messages/atname.js",
  "/js/messages/channel.js",
  "/js/messages/el.js",
  "/js/messages/emoji.js",
  "/js/messages/mention.js",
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
  "/js/pond/faces.js",
  "/js/pond/figures.js",
  "/js/pond/heads.js",
  "/js/pond/lake.js",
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
  "/js/shops/stars.js",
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
  "/js/skill/lids.js",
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
  "/js/skill/quick.js",
  "/js/skill/setlist.js",
  "/js/skill/skater.js",
  "/js/skill/soft.js",
  "/js/skill/view.js",
  "/js/skill/you.js",
  "/js/start.js",
  "/js/start/name.js",
  "/js/team.js",
  "/js/team/approve.js",
  "/js/team/board.js",
  "/js/team/caldays.js",
  "/js/team/calendar.js",
  "/js/team/came.js",
  "/js/team/doors.js",
  "/js/team/event.js",
  "/js/team/fundraisers.js",
  "/js/team/garment.js",
  "/js/team/grid.js",
  "/js/team/hours.js",
  "/js/team/ics.js",
  "/js/team/likes.js",
  "/js/team/mine.js",
  "/js/team/model.js",
  "/js/team/orders.js",
  "/js/team/parts.js",
  "/js/team/phone.js",
  "/js/team/photo.js",
  "/js/team/quarters.js",
  "/js/team/seats.js",
  "/js/team/title.js",
  "/js/tour.js",
  "/js/tour/bits.js",
  "/js/tour/plan.js",
  "/js/tour/preview.js",
  "/js/tour/tries.js",
  "/js/toy/hold.js",
  "/js/toy/list.js",
  "/js/toy/plush.js",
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
const LIB_DIRS = ["/img/buddies/","/img/ponds/","/img/toys/","/img/trophies/","/models/","/vendor/mediapipe-1.2.3/","/vendor/three-0.160.0/"];
const SUMS = {
  "/account": "8cacd5172b1fc933",
  "/apple-touch-icon.png": "2063fd85c830e7f9",
  "/club": "f1692f639835b346",
  "/coach": "bc4cef07b3e2c412",
  "/css/addhome.css": "2a9ebe34f67259aa",
  "/css/app.css": "ad259fbd8514bcf9",
  "/css/board.css": "b6e037ca5dc93490",
  "/css/calendar.css": "09a6282ce5b480dd",
  "/css/challenge.css": "cf1e0f42e5c93f12",
  "/css/club.css": "3f9c6155339a8358",
  "/css/coach.css": "9813812222483e22",
  "/css/codes.css": "09fc776da52be06a",
  "/css/desktop.css": "ad6948c535e58829",
  "/css/firstday.css": "6c23b5b1c80f7912",
  "/css/fonts.css": "f4d1e39c0c3befb0",
  "/css/frame.css": "59d3823881d8cc87",
  "/css/friends.css": "683e5da18dc2afbf",
  "/css/game.css": "d6b0f456023b86c2",
  "/css/hatch.css": "cda980ff61449680",
  "/css/home.css": "6ac69c1f49d460d9",
  "/css/journal.css": "a4aeeeaa5d5995f5",
  "/css/jumplab.css": "2814f22d86ca1b0d",
  "/css/map.css": "09ba831836ea2f64",
  "/css/messages.css": "744e4c9a5c6a6882",
  "/css/music.css": "c0a13bda2dc79fb7",
  "/css/passport.css": "f91dbec6c88b0f52",
  "/css/pond.css": "15d3379581b10e52",
  "/css/practice.css": "e01456316ed7fb13",
  "/css/privacy.css": "11014dad2d2a4d0f",
  "/css/profile.css": "603168b928c689d6",
  "/css/programs.css": "b30b6d8c36ffa15e",
  "/css/rink.css": "65233a9107ccdeea",
  "/css/sessions.css": "9885dabcb9ceab99",
  "/css/shows.css": "257b5b15875e0e61",
  "/css/skates.css": "c7d2d309b699c44c",
  "/css/skill.css": "93f2ecf368b99908",
  "/css/team.css": "13393c1133bb7557",
  "/css/tour.css": "63c471f0aeae2736",
  "/css/trophies.css": "7905c3f5532d13b5",
  "/css/wardrobe.css": "ddc3bc74b25ab0d1",
  "/css/warmup.css": "7f7902beab9b5417",
  "/css/week.css": "1eae2b556e696ded",
  "/css/you.css": "05bd416cd8620464",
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
  "/explore": "ede2719f48098e64",
  "/first-day": "6be4e0897d0267ab",
  "/fonts/atkinson-next-italic-latin.woff2": "6e221fe2869a755f",
  "/fonts/atkinson-next-latin.woff2": "1e4cea71d75ec427",
  "/friends": "93d8b2b43e69520b",
  "/home": "a6248ddc014b6310",
  "/icon-192.png": "eb40f9284e5f21a4",
  "/icons/black.webmanifest": "dc113e2c513eb0ff",
  "/icons/black.webp": "0c541dbe961f8eba",
  "/icons/eight.webmanifest": "4ce54a02890b54cf",
  "/icons/eight.webp": "bcb57cacd3dfd5ec",
  "/icons/lodge.webmanifest": "675ae4d37d5fbc1f",
  "/icons/lodge.webp": "5f7f2ea6c3a2e374",
  "/icons/skate.webmanifest": "2eab7a91c1fdb865",
  "/icons/skate.webp": "3e7f17f6109dc608",
  "/icons/uwfs.webmanifest": "a2c120ded37054a2",
  "/icons/uwfs.webp": "682538f4061a63cb",
  "/img/blades/classic-bare.webp": "4b16d485059405a8",
  "/img/blades/classic-due.webp": "02ded1ba01928441",
  "/img/blades/classic-full.webp": "f06369a86d3f5ce6",
  "/img/blades/classic-side.webp": "0bc15429d4e621bf",
  "/img/blades/frame-bare.webp": "2bd9f1f583c20118",
  "/img/blades/frame-due.webp": "0605901534dfe89b",
  "/img/blades/frame-full.webp": "c2f9ee5258235619",
  "/img/blades/frame-side.webp": "fc7066c65b2bd3fc",
  "/img/buddies/avocado.webp": "aaa75eb4db4cd5ef",
  "/img/buddies/axolotl.webp": "f18759b30283be77",
  "/img/buddies/bear.webp": "544de5233fa6ef3c",
  "/img/buddies/bunny.webp": "eb9408172f1a3fd8",
  "/img/buddies/cocoa.webp": "102167cf4a6e45db",
  "/img/buddies/dragon.webp": "27da341d671757ec",
  "/img/buddies/duck.webp": "241a540e73a23acd",
  "/img/buddies/egg.webp": "6d7983eaf99c7090",
  "/img/buddies/fox.webp": "d887de9ce245b05e",
  "/img/buddies/frog.webp": "565275708fe86f47",
  "/img/buddies/hedgehog.webp": "93805ab3ffa65423",
  "/img/buddies/kitten.webp": "1994179399cbb17a",
  "/img/buddies/koala.webp": "366975e8decf1860",
  "/img/buddies/lemon.webp": "7e153ab3d9a7fa6c",
  "/img/buddies/mushroom.webp": "d4212eaf2a05f040",
  "/img/buddies/narwhal.webp": "f0fc6c1e62361379",
  "/img/buddies/owl.webp": "10efcbbd625872d7",
  "/img/buddies/panda.webp": "75c70148b6b8799b",
  "/img/buddies/penguin.webp": "9c57545756a5844a",
  "/img/buddies/polar.webp": "5ece23bc25a3de20",
  "/img/buddies/reindeer.webp": "e94f907f7e597f77",
  "/img/buddies/seal.webp": "00b51e9a090f5163",
  "/img/buddies/snowman.webp": "49e3320204164bec",
  "/img/buddies/strawberry.webp": "a8de3fb2e8f1fb20",
  "/img/buddies/unicorn.webp": "3bb81cfb44ca874d",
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
  "/img/toys/bunny-on.webp": "c4d8380a5ac9e0f1",
  "/img/toys/bunny.webp": "39e3f719df7a7cde",
  "/img/toys/dino-on.webp": "9651ac3c8c29bf13",
  "/img/toys/dino.webp": "b0103392ab9f90d5",
  "/img/toys/elephant-on.webp": "dd934be0e568474e",
  "/img/toys/elephant.webp": "54bd331d8520591c",
  "/img/toys/lamb-on.webp": "757960c1a71002a6",
  "/img/toys/lamb.webp": "e5be9d4495db058d",
  "/img/toys/moose-on.webp": "9cd2d583975385ec",
  "/img/toys/moose.webp": "d287ab4e60168055",
  "/img/toys/octopus-on.webp": "dad01a50f8e50757",
  "/img/toys/octopus.webp": "ff5356b4cd782800",
  "/img/toys/orca-on.webp": "10945ed23527b210",
  "/img/toys/orca.webp": "2a9e2c687b9a7007",
  "/img/toys/puppy-on.webp": "3061f6566e4901dc",
  "/img/toys/puppy.webp": "52748946b70a6327",
  "/img/toys/teddy-on.webp": "9ecfed253f62d629",
  "/img/toys/teddy.webp": "a7614dca97f49a2c",
  "/img/trophies/challenge-5.webp": "d4217612716b8d4f",
  "/img/trophies/club-1.webp": "cce8eb05ecc4cd12",
  "/img/trophies/club-10.webp": "ed6328dff0439f9e",
  "/img/trophies/club-5.webp": "21959eede10d057b",
  "/img/trophies/comp-1.webp": "62e05f7e6310701d",
  "/img/trophies/double-1.webp": "c77ce1665adc1d67",
  "/img/trophies/double.webp": "eab7b617c81504a7",
  "/img/trophies/finish-1.webp": "db9a8fb73a8785a9",
  "/img/trophies/first-landed.webp": "da17044c6e67b261",
  "/img/trophies/first-session.webp": "60d6d101d58b74aa",
  "/img/trophies/fund-1.webp": "d563cd513a5c6cfb",
  "/img/trophies/fund-5.webp": "2a4b839f3abfa56a",
  "/img/trophies/helped-1.webp": "1a69994f3e6db2e6",
  "/img/trophies/homework.webp": "751474a02038ec56",
  "/img/trophies/hour-1.webp": "0f2e7ee7e4eb9d8e",
  "/img/trophies/hours-10.webp": "980cb3a9beca4591",
  "/img/trophies/keeper-1.webp": "bb8746a06849f637",
  "/img/trophies/keeper-10.webp": "d7f208802531b36b",
  "/img/trophies/keeper-50.webp": "70aa3bbfeef3abb5",
  "/img/trophies/lab-1.webp": "ad1e9117379991ca",
  "/img/trophies/lab-10.webp": "7b3204669a1f65ed",
  "/img/trophies/landed-10.webp": "434631279717bfa2",
  "/img/trophies/landed-100.webp": "f7707437692bb859",
  "/img/trophies/long-90.webp": "ddabc7944a8372d4",
  "/img/trophies/marathon.webp": "6a77a9f2524e3a40",
  "/img/trophies/office-1.webp": "6057e23c6164feca",
  "/img/trophies/office-10.webp": "51d2d819525f8201",
  "/img/trophies/pb-1.webp": "780a13c29ed18390",
  "/img/trophies/pb-10.webp": "7fd0d5f7c5f35c4f",
  "/img/trophies/report-5.webp": "1a69994f3e6db2e6",
  "/img/trophies/rinks-5.webp": "d2519ac67b62edc9",
  "/img/trophies/sessions-10.webp": "f68d7a0df5471794",
  "/img/trophies/sessions-25.webp": "41c495bb4359bae6",
  "/img/trophies/sessions-5.webp": "5a706e618b40211c",
  "/img/trophies/solid-1.webp": "92a1110fb1bbc36b",
  "/img/trophies/solid-5.webp": "4f600f872a4101b6",
  "/img/trophies/stamp-1.webp": "981e3bb79266a252",
  "/img/trophies/streak-2.webp": "42f55cd2adaa5db0",
  "/img/trophies/streak-4.webp": "5b0a9e900f2e78b0",
  "/img/trophies/time-10.webp": "b299721bbc418aec",
  "/img/trophies/time-25.webp": "956107e15d228fbd",
  "/img/trophies/time-5.webp": "10a0a38353e4f24d",
  "/img/trophies/warm-1.webp": "42f55cd2adaa5db0",
  "/img/trophies/week-1.webp": "9a1a2f07ac6145d2",
  "/img/welcome-spiral.webp": "371670c099cad7fa",
  "/img/welcome-stroke.webp": "66ae6e184a35eec7",
  "/": "195055cf876187dc",
  "/journal": "cf58f4d40797b37a",
  "/js/account.js": "529928193c3ceb64",
  "/js/account/age.js": "ca3297c3bb82760c",
  "/js/account/auto.js": "25d872b7f87e9d20",
  "/js/account/breach.js": "e8f998c0c4ea6f00",
  "/js/account/clear.js": "9e35ce318af0edcf",
  "/js/account/client.js": "d4f240673991cfa1",
  "/js/account/coaches.js": "934730248ebe55af",
  "/js/account/codes.js": "04866e3e82526f1c",
  "/js/account/home.js": "28ba89a41fc59dbc",
  "/js/account/icon.js": "f53da11088b22bc4",
  "/js/account/look.js": "9ed8321ceaea5d90",
  "/js/account/movein.js": "2b9575772d6031a3",
  "/js/account/need.js": "5a60078fd0623428",
  "/js/account/online.js": "33d6e40269cecef2",
  "/js/account/pwcode.js": "a70a7a111ecfc075",
  "/js/account/records.js": "eaa1b7f70e45f137",
  "/js/account/room.js": "d214fe3847b22cdd",
  "/js/account/season.js": "d2661dfba3771bc6",
  "/js/account/stamps.js": "6ddbd85b8e785950",
  "/js/account/sync.js": "80562d0bc2c6210b",
  "/js/account/trouble.js": "ce0f1907a1c2c9e9",
  "/js/account/waiting.js": "9b9526979f232a83",
  "/js/account/wipe.js": "4f03a4869782a2b0",
  "/js/addhome.js": "58df0a35466db43c",
  "/js/addhome/model.js": "96561875cf3e36b3",
  "/js/buddy/hatch.js": "6b75ce1563d86c8a",
  "/js/buddy/hatchup.js": "9023cc27594ea0cc",
  "/js/buddy/list.js": "9f22ea2412df6d7a",
  "/js/buddy/models.js": "cb000a4c04d534fb",
  "/js/buddy/room.js": "8409fc980f8380de",
  "/js/celebrate/card.js": "9dbf0dc19ecab634",
  "/js/celebrate/celebrate.js": "1ee02a2fc2a93dc1",
  "/js/celebrate/confetti.js": "8ad3e4b9f75ca33a",
  "/js/celebrate/stamps.js": "df1b861d0af4260e",
  "/js/challenge/card.js": "2abf31b428476259",
  "/js/challenge/club.js": "4cbed5ea7d591bdb",
  "/js/challenge/ends.js": "c3e9b77e58a096da",
  "/js/challenge/home.js": "5bf134d1f1fbea8d",
  "/js/challenge/lanterns.js": "26249a4340b9fd2f",
  "/js/challenge/logic.js": "93728b3521804982",
  "/js/challenge/page.js": "f9cea9ed46b58423",
  "/js/challenge/show.js": "38cfe82cf4b58e9a",
  "/js/club.js": "d665935e7f76205a",
  "/js/club/duo.js": "9f2587ed40e5f149",
  "/js/club/faces.js": "f946a88f5ba11f29",
  "/js/club/names.js": "c9f95e44d84efc5e",
  "/js/club/rink.js": "fd465e56ec59c751",
  "/js/club/rooms.js": "cfade8404857d9f7",
  "/js/coach.js": "5329187c75dea6cb",
  "/js/coachclip/api.js": "79c5fad0b773a6e0",
  "/js/coachclip/coach.js": "900b92ce7f4a8967",
  "/js/coachclip/cues.js": "d31441ad43acdf35",
  "/js/coachclip/dressed.js": "aab6ce75f779f04b",
  "/js/coachclip/duo.js": "4dad20e0fd02bc96",
  "/js/coachclip/moves.js": "d2ee55aa966e2eb3",
  "/js/coachclip/mp4.js": "80d85a1c5f1088ac",
  "/js/coachclip/send.js": "2ec60353feaefabb",
  "/js/coachclip/show.js": "764f6e42aa2c319a",
  "/js/coachclip/shown.js": "37a50289d1c7b034",
  "/js/coachclip/shrink.js": "118a650695a6f92b",
  "/js/coachclip/trim.js": "51d18a1b9215666a",
  "/js/coachclip/view.js": "85bf5ee70f09e050",
  "/js/crowd.js": "8fcfb7eb97f5e256",
  "/js/early.js": "705333755bd8d13b",
  "/js/explore.js": "32fde4ce44aa612f",
  "/js/firstday.js": "c6a2d65b78dade8a",
  "/js/firstday/model.js": "fb98cb31051dc3b2",
  "/js/formmsg.js": "d87efc426ea7dccf",
  "/js/frame.js": "23ce648652a395f6",
  "/js/frame/bar.js": "ed015ab729e1542f",
  "/js/frame/cloud.js": "cc8c4b414e17c7a6",
  "/js/frame/columns.js": "016f21f757c9f933",
  "/js/frame/face.js": "f2becaa97440a7b7",
  "/js/frame/find.js": "987238e9eccdebbc",
  "/js/frame/go.js": "331b12989efe8810",
  "/js/frame/icons.js": "e41ed5d91c14a1f1",
  "/js/frame/meter.js": "cbaa55d226c1fee4",
  "/js/frame/opened.js": "9979fdc6cd8e790e",
  "/js/frame/pages.js": "088e9a6a6fb3b8a8",
  "/js/frame/plusxp.js": "7c95cabb4801231d",
  "/js/frame/ring.js": "8704b30619bcf4f9",
  "/js/frame/sheet.js": "b8a69468903147a0",
  "/js/frame/side.js": "b71e20a78c7c3c4f",
  "/js/frame/turn.js": "3f5b5c458462aab3",
  "/js/frame/visits.js": "fd05c27b3f36478e",
  "/js/fresh.js": "d77692ff509b503e",
  "/js/friends.js": "de9f22729069afd3",
  "/js/friends/choices.js": "663fb9f87f209ee3",
  "/js/friends/code.js": "da2c571e7f88847c",
  "/js/friends/jumps.js": "fd14951b911df08f",
  "/js/friends/mate.js": "f9acb0ecfcd1a5e4",
  "/js/friends/qr.js": "6b610cb4a8d92d18",
  "/js/friends/same.js": "c84774300fb0d74e",
  "/js/from-coach.js": "e5d5aaef254ae955",
  "/js/game/badges.js": "5ec6377e8e5a8e03",
  "/js/game/bell.js": "7280271421352689",
  "/js/game/cases.js": "f8c22e1972ddff2c",
  "/js/game/double.js": "ac22acfc0c7c20db",
  "/js/game/gifts.js": "c7f3be9c3ad64cee",
  "/js/game/goes.js": "e9431227b3f10f45",
  "/js/game/inboxcache.js": "b5353638e0383fcd",
  "/js/game/jumpshelf.js": "9e0b1b2ba29bc983",
  "/js/game/kisscry.js": "df25dd807b4a8f46",
  "/js/game/minutes.js": "eda0fb434741846d",
  "/js/game/rewards.js": "73f4f1e528d98455",
  "/js/game/road.js": "b9ff232857444965",
  "/js/game/seasonsheet.js": "a71aa3d590697285",
  "/js/game/weeksheet.js": "f3c5809302f71318",
  "/js/game/xp.js": "9dbec665c4f6ce61",
  "/js/home.js": "d280e077f3ee13be",
  "/js/home/after.js": "83c2b5907b0978c7",
  "/js/home/calendar.js": "eb294ada48bc3648",
  "/js/home/club.js": "19772d90161e96fc",
  "/js/home/firstday.js": "dcc4f39d415efefa",
  "/js/home/hero.js": "63db926571b9fa9d",
  "/js/home/jump.js": "4b99b0369f786b98",
  "/js/home/lap.js": "fe98df065e36f389",
  "/js/home/logic.js": "26736d9d8ab2a8e5",
  "/js/home/pond.js": "254ff4c5d7836c4b",
  "/js/home/rings.js": "6c4e9b090fc3e7a6",
  "/js/home/room.js": "e05934f000c1c54b",
  "/js/home/skates.js": "1376812c69647948",
  "/js/home/tiles.js": "7056c226e1c2450e",
  "/js/home/welcome.js": "a0d475d6f65bf1db",
  "/js/ice.js": "dac7ff6a4e6ea6f2",
  "/js/ice/follow.js": "58c05caec0c36d77",
  "/js/ice/phone.js": "eb167e591455354a",
  "/js/ice/weekview.js": "6e1cb3f4cc549502",
  "/js/journal.js": "8e7f6b068fd97611",
  "/js/journal/look.js": "633f8171f189cdde",
  "/js/journal/model.js": "7598a7284cd3ae0d",
  "/js/journal/store.js": "a3746bc00a9e0c40",
  "/js/journal/sync.js": "0809c09e77769f35",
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
  "/js/jump/tiles.js": "10ae710f2c0b3437",
  "/js/jump/tracker.js": "14d585bcaf88f92f",
  "/js/jump/turns.js": "4a5b4ca8fec5a0c2",
  "/js/jumplab.js": "93a82a4a4fe01108",
  "/js/learn.js": "a0491684b63b52e6",
  "/js/look.js": "a900c152505dad95",
  "/js/map.js": "074614ddb9d94584",
  "/js/map/ground.js": "33b1fc87d751ef9b",
  "/js/map/ice.js": "acd6d723c949f338",
  "/js/map/layout.js": "1433d5525bfc077f",
  "/js/map/shapes.js": "581fa4dd6637005d",
  "/js/map/sound.js": "01bcdc4b29e3eb75",
  "/js/map/view.js": "efb89ad39d51b146",
  "/js/messages.js": "ca6f0e122b8aa692",
  "/js/messages/alerts.js": "807f3661b87270d6",
  "/js/messages/api.js": "e041b18619882ab2",
  "/js/messages/atname.js": "06fda8b9608c28c5",
  "/js/messages/channel.js": "dbfc831b4adc463d",
  "/js/messages/el.js": "99fb55be285207da",
  "/js/messages/emoji.js": "84bafd68120aafe1",
  "/js/messages/mention.js": "6ed3d5201e2a5826",
  "/js/messages/model.js": "017c8b2280a0c766",
  "/js/messages/newest.js": "44c8b62ecb9b1170",
  "/js/messages/person.js": "98cad131638fe47d",
  "/js/messages/pictures.js": "7ec45a2b4174ed09",
  "/js/messages/thread.js": "76415b66b44858d8",
  "/js/messages/words.js": "46d721119d96ed43",
  "/js/music.js": "e8ba0e528e8ef5e2",
  "/js/music/clean.js": "69717520c2f201c0",
  "/js/music/model.js": "44f6196651a220bd",
  "/js/music/parts.js": "d1386513d433ce3f",
  "/js/music/read.js": "35df33d3fd172087",
  "/js/music/store.js": "0774d504fc2ec1e3",
  "/js/myice.js": "52ca11b676fbb798",
  "/js/passport.js": "22570e09aa91b2cf",
  "/js/passport/checkin.js": "a8744a441ea57459",
  "/js/passport/here.js": "7ca098c20a51b292",
  "/js/passport/moment.js": "f6ae068eb2a4a247",
  "/js/passport/stamps.js": "0a29fe5f60639d08",
  "/js/place.js": "fad1e82c011c10bd",
  "/js/pond.js": "ccb5e5bed6034ccf",
  "/js/pond/faces.js": "d1b1b8c58304ea90",
  "/js/pond/figures.js": "f42eefa99d46ab37",
  "/js/pond/heads.js": "203c84e96cc93d9d",
  "/js/pond/lake.js": "f62cdbcffef70f64",
  "/js/pond/stickers.js": "890ecafa2166cd72",
  "/js/practice.js": "7202123c1fb6bc91",
  "/js/practice/aches.js": "44ae6309153bdd62",
  "/js/practice/cheer.js": "4a47fa6c9e85285b",
  "/js/practice/list.js": "4af726d8497f4410",
  "/js/practice/log.js": "b99aeebc7605ff27",
  "/js/practice/picker.js": "3f96d4a9aa2b3d40",
  "/js/practice/punch.js": "7d34a7bb9b68ed53",
  "/js/practice/punchcard.js": "44aa9904fee49e40",
  "/js/practice/room.js": "5cb757353abab548",
  "/js/practice/skills.js": "0411aba450e7d3c4",
  "/js/practice/stars.js": "9b54fbcffd5ea1df",
  "/js/practice/tonight.js": "75318b514e6ad87d",
  "/js/practice/weekcard.js": "5a11c9b87da94dc2",
  "/js/practice/wide.js": "def7d0dc5072228f",
  "/js/privacy.js": "4e77200a8570624f",
  "/js/probe.js": "6c8c874ef5331392",
  "/js/profile.js": "49ff90c7bbb61d0e",
  "/js/profile/art.js": "44afc4ab0a47f986",
  "/js/program/plan.js": "dbaef8f52c523710",
  "/js/programs.js": "c5f04c074f889750",
  "/js/push.js": "9624b94a59077340",
  "/js/report/model.js": "b554c0adf4c0d120",
  "/js/report/picks.js": "3607fa3f6fc675f0",
  "/js/report/picture.js": "7906d3c5e31c991c",
  "/js/report/view.js": "85d5650973cdd18f",
  "/js/reports.js": "72dcbca81f355d6f",
  "/js/review.js": "42faa707a1daf1ed",
  "/js/safety/menu.js": "115a112580eb8ba0",
  "/js/schedule.js": "5ec49725e896d3bc",
  "/js/season/model.js": "130103c4565db2be",
  "/js/season/open.js": "34c0b133eeacb2fb",
  "/js/season/week.js": "843741ac5d3350ea",
  "/js/season/weekopen.js": "57a2aac1137b291b",
  "/js/sessions.js": "5a054c6bd8d7dea9",
  "/js/sessions/model.js": "1e85d200cb65b1bb",
  "/js/shared.js": "f81b290a102b4084",
  "/js/shops.js": "5745a7eb8c53c384",
  "/js/shops/list.js": "8d937de1fe90f232",
  "/js/shops/logic.js": "ef7abbbde3eb430c",
  "/js/shops/stars.js": "67b65edcd0117a65",
  "/js/skates.js": "d17baf377ed22928",
  "/js/skates/blade.js": "adf06f6bbb2b6e76",
  "/js/skates/clock.js": "92b284751c8b31f8",
  "/js/skates/edges.js": "b0bb8314bef76180",
  "/js/skates/model.js": "1f34d9d3c7fffda4",
  "/js/skates/store.js": "a24ba85b251af675",
  "/js/skates/ui.js": "41ef25d094649c68",
  "/js/skill.js": "15a0defc041eb402",
  "/js/skill/booth.js": "d374585473d91492",
  "/js/skill/cards-free.js": "482e51564c11f7e4",
  "/js/skill/cards-more.js": "e1838ca4ec1d539e",
  "/js/skill/cards-programs.js": "04de0e6a43e5f57b",
  "/js/skill/cards-same.js": "4de68908a9fcc511",
  "/js/skill/cards-together.js": "3ba74df0a5b8a028",
  "/js/skill/cards.js": "dad131af527bcc02",
  "/js/skill/covers.js": "16016094ea66da49",
  "/js/skill/facts.js": "3889dec2c7b1305f",
  "/js/skill/follow.js": "199faaaf4378c632",
  "/js/skill/heads.js": "398d253a79935e39",
  "/js/skill/lids.js": "66afb9891a1d1f16",
  "/js/skill/link.js": "a50c4b1d51f983e3",
  "/js/skill/lookbook.js": "a11935c856bf9a55",
  "/js/skill/looks.js": "6591b3e447682964",
  "/js/skill/mates.js": "601819deea9f0404",
  "/js/skill/moves.js": "eb66ed0df7976348",
  "/js/skill/moving.js": "6f7486c76bca4bc9",
  "/js/skill/outfit.js": "249ab7dea3d185b1",
  "/js/skill/pictures.js": "ebff4a26b948b9be",
  "/js/skill/poses.js": "38388f36f121ddcd",
  "/js/skill/prints.js": "e340529063871528",
  "/js/skill/quick.js": "5cad14a17f68bfe9",
  "/js/skill/setlist.js": "d46a8908795a8af5",
  "/js/skill/skater.js": "31dbeac9b693808c",
  "/js/skill/soft.js": "d9274246bd8e63a5",
  "/js/skill/view.js": "4fac8b15c1546a0a",
  "/js/skill/you.js": "adabf6334d5268fa",
  "/js/start.js": "8f512460aacf9cc9",
  "/js/start/name.js": "5a3821c59ec1ff2b",
  "/js/team.js": "201d226f305c3d84",
  "/js/team/approve.js": "483db41550931f77",
  "/js/team/board.js": "249b22208bd4610c",
  "/js/team/caldays.js": "00194950495afed3",
  "/js/team/calendar.js": "815652959ef2739e",
  "/js/team/came.js": "241f0271c47be334",
  "/js/team/doors.js": "d92890aaf4a09490",
  "/js/team/event.js": "533b3a5a887fc295",
  "/js/team/fundraisers.js": "ca4419d659894c07",
  "/js/team/garment.js": "1251463758cbb180",
  "/js/team/grid.js": "3bdd8625ef6b9b8c",
  "/js/team/hours.js": "80320cf6ec1b197a",
  "/js/team/ics.js": "a29885e16a23b173",
  "/js/team/likes.js": "877b67d7cc3aab98",
  "/js/team/mine.js": "20070389a3f68127",
  "/js/team/model.js": "68764f838c0f7dd1",
  "/js/team/orders.js": "7e50afc4c0afa424",
  "/js/team/parts.js": "0bcc7085c09a1dc8",
  "/js/team/phone.js": "1f5ff4419c7af257",
  "/js/team/photo.js": "9ddf7b680925445b",
  "/js/team/quarters.js": "c74e21dce0ee2ac8",
  "/js/team/seats.js": "488b394c38ff1802",
  "/js/team/title.js": "8a878cb20a31a238",
  "/js/tour.js": "dfb44717b6e8f568",
  "/js/tour/bits.js": "18e88f3c942787a7",
  "/js/tour/plan.js": "c2deacd913dc2d88",
  "/js/tour/preview.js": "cce64eaec7ef8060",
  "/js/tour/tries.js": "7edfb4a94e9fcc33",
  "/js/toy/hold.js": "dbbc4263287898ee",
  "/js/toy/list.js": "e1b084da4ff39ddc",
  "/js/toy/plush.js": "92e5d60706ee27e3",
  "/js/trophies.js": "2a884592deb333f2",
  "/js/util.js": "67f5be858cc1ff95",
  "/js/videos.js": "3c39e1dd0101b42b",
  "/js/wardrobe.js": "b6a76939bc589cc8",
  "/js/warmup.js": "a8649ddc2ccdb622",
  "/js/warmup/model.js": "5c4efce428b13eea",
  "/js/week.js": "003981800c798ba9",
  "/js/words.js": "1f7ba0da9b42f6cd",
  "/jumplab": "fe63495a99f95b70",
  "/learn": "7fd5d1faff14a67f",
  "/manifest.webmanifest": "810ef9f01dd856f7",
  "/map": "75e031039aecd47b",
  "/messages": "6fa3b5698866c2d4",
  "/models/looks/braids-hat.bin": "30f18bd29d2f3561",
  "/models/looks/braids.bin": "d909a4756721eee6",
  "/models/looks/bun-hat.bin": "b546cda8bf342daa",
  "/models/looks/bun.bin": "a45d751d760d679d",
  "/models/looks/buns-hat.bin": "609789c02002e762",
  "/models/looks/buns.bin": "1e871500d8e9624b",
  "/models/looks/buzz-hat.bin": "041f0fb30efd2cf8",
  "/models/looks/buzz.bin": "9609515c81f48176",
  "/models/looks/coils-hat.bin": "3d13db1dc5040af3",
  "/models/looks/coils.bin": "4ca803f31e2610f9",
  "/models/looks/crop-hat.bin": "86b6949e56ff7b41",
  "/models/looks/crop.bin": "8072eaeed9f670b6",
  "/models/looks/curls-hat.bin": "fa2ce0a3c1c07253",
  "/models/looks/curls.bin": "02d9a51cde50a38b",
  "/models/looks/curly-hat.bin": "bcb590a99e66f62d",
  "/models/looks/curly.bin": "4e2808fbe659234c",
  "/models/looks/face.bin": "577579256d874110",
  "/models/looks/french-hat.bin": "8180ff41ccc7f8a3",
  "/models/looks/french.bin": "2b7735d7a24103fa",
  "/models/looks/loose-hat.bin": "cc50135f81191a57",
  "/models/looks/loose.bin": "01b97e12fee2e756",
  "/models/looks/messy-hat.bin": "9a88462a029026bb",
  "/models/looks/messy.bin": "5f665f35ec784802",
  "/models/looks/pony-hat.bin": "c5dbdb720de721b9",
  "/models/looks/pony.bin": "1ac10811f06953b1",
  "/models/looks/quiff-hat.bin": "b17ea2d890e88c62",
  "/models/looks/quiff.bin": "d5462789e1bda720",
  "/models/looks/shag-hat.bin": "becc87adb40cf2a4",
  "/models/looks/shag.bin": "c683b7aaa3c8b4a4",
  "/models/looks/sweep-hat.bin": "224433409dd3a5a1",
  "/models/looks/sweep.bin": "66fa797444ab1077",
  "/models/looks/topknot-hat.bin": "f23b076b0f91e903",
  "/models/looks/topknot.bin": "70893aa3b232e757",
  "/models/looks/twists-hat.bin": "915a64eec965dd4c",
  "/models/looks/twists.bin": "e3a2de0aa89bbc10",
  "/models/looks/waves-hat.bin": "6f4ffa4c65c3fe44",
  "/models/looks/waves.bin": "5f56dc9f785fb5b3",
  "/models/skater-1.bin": "f207b839813db655",
  "/models/sound.bin": "aa728f1dad546e1f",
  "/music": "9e7bb09fa2615f1a",
  "/passport": "b6ef7a157c5ad024",
  "/pond": "81f52e65c5fa5d6f",
  "/practice": "f7d827c16737ca3d",
  "/privacy": "94a6f47a7d8891fe",
  "/probe": "c3128cb001c339ba",
  "/profile": "09e8bc7d63033fde",
  "/programs": "85482744c7fabc88",
  "/review": "56d5625776850356",
  "/sessions": "88a45ef5f83b31b5",
  "/shops": "b3fcc938b9ae9d61",
  "/skates": "4410274ce56fe442",
  "/skill": "51ea5756ad3479cc",
  "/start": "d3bbb6a4726daada",
  "/team": "983f0ac409086644",
  "/trophies": "84619064c067d264",
  "/vendor/mediapipe-1.2.3/pose_landmarker_full.task": "4eaa5eb7a9836522",
  "/vendor/mediapipe-1.2.3/vision_bundle.mjs": "fb0c02c296f44ce0",
  "/vendor/mediapipe-1.2.3/wasm/vision_wasm_internal.js": "2aa5fd3fdd3d8208",
  "/vendor/mediapipe-1.2.3/wasm/vision_wasm_internal.wasm": "225bc06c0f51a9cf",
  "/vendor/qrcode-generator-2.0.4/qrcode.mjs": "ea91d7118a539528",
  "/vendor/supabase-js-2.119.0/supabase.js": "a867edbcfb029370",
  "/vendor/three-0.160.0/three.module.min.js": "3e690ac7d180b0aa",
  "/wardrobe": "884f0c9740c1269e",
  "/warmup": "5c57817c9a1800fb"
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
  /* A new message (0054_messages.sql): { kind: "message" } and, for an @, at: true. Nothing else, so the lock screen never shows a word or a name. */
  if (said && said.kind === "message") {
    const at = said.at === true; // someone named them with an @: said, and not covered up by the next message
    e.waitUntil(self.registration.showNotification("Skate Lodge", { body: at ? "Someone mentioned you in Skate Lodge" : "New message in Skate Lodge", icon: "/icon-192.png", tag: at ? "mention" : "message", renotify: true }));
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
  const to = tag === "sharpen" ? "/skates" : tag === "message" || tag === "mention" ? "/messages" : tag === "clubdate" ? "/team" : /^spike-[a-z0-9_]+$/.test(tag) ? "/review" : "/";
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
