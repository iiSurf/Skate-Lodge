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
      Each version of the site has its own list and version: the phone fetches the whole new set in the background, then
      switches to it and deletes the old one. A page opened after the switch gets only new files. A page already open
      may get a new file for something it loads later, as it would with no worker at all.
      On this computer (localhost) it asks the server first, so changes show at once while building.

   The off switch, for a bad day: set KEEP_FILES to false, run `npm run sw`, and deploy. Each phone picks up the new
   sw.js on its next page, stops answering from kept files and deletes them, and lock-screen alerts keep working. Don't
   delete sw.js or stop registering it instead: a phone keeps its worker when sw.js is missing, and keeps the frame.js
   it already has; unregistering the worker would also end every phone's alerts. */

// BEGIN FILES (written by tools/sw-files.mjs: run `npm run sw` after changing anything in public/)
const VERSION = "7c8211f02d8e";
const LIBS_VERSION = "4229c223184e";
const FILES = [
  "/account",
  "/apple-touch-icon.png",
  "/club",
  "/coach",
  "/css/app.css",
  "/css/firstday.css",
  "/css/fonts.css",
  "/css/frame.css",
  "/css/game.css",
  "/css/home.css",
  "/css/journal.css",
  "/css/map.css",
  "/css/music.css",
  "/css/passport.css",
  "/css/profile.css",
  "/css/programs.css",
  "/css/sessions.css",
  "/css/skates.css",
  "/css/skill.css",
  "/css/warmup.css",
  "/css/week.css",
  "/data/skills/index.json",
  "/data/skills/lts-adult.json",
  "/data/skills/lts-basic.json",
  "/data/skills/lts-freeskate.json",
  "/data/videos.json",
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
  "/",
  "/journal",
  "/js/account.js",
  "/js/account/age.js",
  "/js/account/auto.js",
  "/js/account/breach.js",
  "/js/account/clear.js",
  "/js/account/client.js",
  "/js/account/coaches.js",
  "/js/account/icon.js",
  "/js/account/look.js",
  "/js/account/movein.js",
  "/js/account/need.js",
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
  "/js/coach.js",
  "/js/coachclip/api.js",
  "/js/coachclip/coach.js",
  "/js/coachclip/send.js",
  "/js/coachclip/view.js",
  "/js/crowd.js",
  "/js/early.js",
  "/js/firstday.js",
  "/js/firstday/model.js",
  "/js/formmsg.js",
  "/js/frame.js",
  "/js/frame/bar.js",
  "/js/frame/cloud.js",
  "/js/frame/icons.js",
  "/js/frame/pages.js",
  "/js/fresh.js",
  "/js/friends.js",
  "/js/friends/code.js",
  "/js/friends/qr.js",
  "/js/from-coach.js",
  "/js/game/badges.js",
  "/js/game/bell.js",
  "/js/game/inboxcache.js",
  "/js/game/kisscry.js",
  "/js/game/rewards.js",
  "/js/game/seasonsheet.js",
  "/js/game/weeksheet.js",
  "/js/game/xp.js",
  "/js/home.js",
  "/js/home/after.js",
  "/js/home/firstday.js",
  "/js/home/hsguide.js",
  "/js/home/logic.js",
  "/js/home/skates.js",
  "/js/ice.js",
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
  "/js/jump/status.js",
  "/js/jump/strip.js",
  "/js/jump/tracker.js",
  "/js/jump/turns.js",
  "/js/jumplab.js",
  "/js/look.js",
  "/js/map.js",
  "/js/map/layout.js",
  "/js/map/night.js",
  "/js/map/view.js",
  "/js/music.js",
  "/js/music/clean.js",
  "/js/music/model.js",
  "/js/music/store.js",
  "/js/myice.js",
  "/js/passport.js",
  "/js/passport/checkin.js",
  "/js/passport/here.js",
  "/js/passport/moment.js",
  "/js/passport/stamps.js",
  "/js/place.js",
  "/js/practice.js",
  "/js/practice/aches.js",
  "/js/practice/cheer.js",
  "/js/practice/log.js",
  "/js/practice/punch.js",
  "/js/practice/punchcard.js",
  "/js/practice/skills.js",
  "/js/practice/stars.js",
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
  "/js/skill/cards-free.js",
  "/js/skill/cards-more.js",
  "/js/skill/cards.js",
  "/js/skill/outfit.js",
  "/js/skill/poses.js",
  "/js/skill/skater.js",
  "/js/skill/soft.js",
  "/js/skill/view.js",
  "/js/trophies.js",
  "/js/util.js",
  "/js/videos.js",
  "/js/warmup.js",
  "/js/warmup/model.js",
  "/js/week.js",
  "/js/words.js",
  "/jumplab",
  "/manifest.webmanifest",
  "/map",
  "/music",
  "/passport",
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
  "/trophies",
  "/vendor/qrcode-generator-2.0.4/qrcode.mjs",
  "/vendor/supabase-js-2.119.0/supabase.js",
  "/warmup"
];
const LIB_DIRS = ["/models/","/vendor/mediapipe-1.2.3/","/vendor/three-0.160.0/"];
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
      const one = async () => {
        for (let path = queue.shift(); path; path = queue.shift()) {
          const res = await fetch(path, { cache: "reload", redirect: "error", priority: "low" });
          if (!keepable(res)) throw new Error(`not kept: ${path}`);
          await cache.put(path, res);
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

async function fromKept(path, req) {
  if (LOCAL) {
    try {
      return await fetch(req);
    } catch {
      /* no server: use the kept copy */
    }
  }
  const hit = await (await caches.open(APP)).match(path);
  return hit || fetch(req);
}

async function fromLibs(path, req, e) {
  const libs = await caches.open(LIBS);
  const hit = LOCAL ? null : await libs.match(path);
  if (hit) return hit;
  const res = await fetch(req);
  if (keepable(res)) e.waitUntil(libs.put(path, res.clone()));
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
  signups: "new accounts in 6 hours",
  reports: "reports filed in 6 hours",
  under13: "reports of an account under 13 in 6 hours",
  blocks: "blocks in 6 hours",
  proposals: "schedule and shop suggestions in 6 hours",
  failed_reads: "rink calendars failed to read in 6 hours",
  map_starts: "\"I am here\" starts today",
  asks: "friend, code and share asks today",
};
function spike(said) {
  if (!said || said.kind !== "spike" || typeof said.what !== "string" || !Object.hasOwn(SPIKE_WORDS, said.what)) return null;
  return Number.isInteger(said.n) && said.n >= 0 && said.n <= 1000000 ? { what: said.what, n: said.n } : null;
}
self.addEventListener("push", (e) => {
  const said = pushSaid(e);
  const s = spike(said);
  if (s) {
    e.waitUntil(self.registration.showNotification("Skate Lodge: worth a look", { body: `${s.n} ${SPIKE_WORDS[s.what]}.`, icon: "/icon-192.png", tag: `spike-${s.what}`, renotify: true }));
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
  /* The week, My skates for full blades, or the Reports page for the owner's spike alerts (the owner, 2026-12-13: "The
     Reports page"): only one of these three, whatever the alert says. The page itself still shows nothing to anyone but
     the owner. */
  const tag = String(e.notification.tag || "");
  const to = tag === "sharpen" ? "/skates" : /^spike-[a-z0-9_]+$/.test(tag) ? "/review" : "/";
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
