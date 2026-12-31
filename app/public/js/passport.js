/* The rink passport: check in at a rink for a stamp, and see every stamp you have (LOG.md, 2026-11-29: the plan, the
   check-in rule and the approved drawing). Location is asked only in the "Check in" tap and never leaves the phone; the
   database decides the stamp. */

import { countsPractice } from "./account/practice.js";
import { getClient } from "./account/client.js";
import { rinkPlaces, rinkHere, whereAmI, checkIn, howFar } from "./passport/checkin.js";
import { styleFor, stampSvg, stampDate, longDate } from "./passport/stamps.js";
import { playMoment } from "./passport/moment.js";
import { rememberPlace } from "./place.js";
import { myProgress } from "./account/auto.js";
import { html, todayISO, onNewDay } from "./util.js";
import { showHere } from "./passport/here.js";
import { showNeed, needWhy } from "./account/need.js";
import { tileName } from "./map/layout.js";
import { icon } from "./frame/icons.js";
import { onlyFor } from "./friends/same.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OPEN = "skatelodge.passportOpen";
const PER_PAGE = 4;
let sb = null, rinks = [], stamps = [], pending = null, foil = false, xpBefore = null;
let pages = [], at = 0, turning = null;

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const ordinal = (n) => `${n}${[, "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th"}`;
/* The rinks couldn't be loaded: "Sno King Renton" from its id, not "sno-king-renton" (2026-12-26). */
const rinkName = (id) => rinks.find((r) => r.id === id)?.name || String(id).split("-").map((w) => w[0]?.toUpperCase() + w.slice(1)).join(" ");

document.querySelectorAll("[data-ic]").forEach((n) => n.replaceChildren(icon(n.dataset.ic)));
start();
/* The stamps are one skater's: signed out, or someone else in another tab, and they go (2026-12-26). Back again after
   another page, they're read again. */
onlyFor("Passport", () => {});
addEventListener("pageshow", (e) => e.persisted && location.reload());

async function start() {
  sb = await getClient();
  if (!sb) return needWhy() === "away" ? away() : need("Accounts aren't switched on here yet.");
  /* Right after another page, the sign-in can take a moment to be read back (found on the simulated iPhone, 2026-11-29):
     ask once more before saying there's no account. */
  let { data: s } = await sb.auth.getSession();
  if (!s.session) {
    await new Promise((r) => setTimeout(r, 900));
    ({ data: s } = await sb.auth.getSession());
  }
  if (!s.session) return need("Sign in to keep a passport: every rink you check in at gives you a stamp.");
  const { data: level } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (level?.currentLevel !== "aal2") return need("Finish signing in with your 6 digit code first.");
  /* The rinks and the stamps are asked for beside the profile, not after it. */
  const places = rinkPlaces(), kept = askStamps();
  const { data: profile, error: profileError } = await sb.from("profiles").select("username, title").eq("id", s.session.user.id).maybeSingle();
  /* Not reached is not "no username" (bug hunt, 2026-12-03). */
  if (profileError) return away();
  if (!profile) return need("Choose your username first.");
  $("page-name").textContent = profile.title ? `${profile.username} · ${profile.title}` : profile.username;
  /* The foil shine on stamps is level 8's reward (Decided: the level road). */
  myProgress().then((p) => {
    foil = !!p && !p.error && p.level >= 8;
    xpBefore = p && !p.error && Number.isFinite(p.total) ? p.total : null;
  });
  rinks = await places;
  if (!(await loadStamps(kept))) return away();
  $("loading").hidden = true; // only now: on a slow signal the page was blank until the stamps came (sweep 7, 2026-12-28)
  $("checkin").hidden = false;
  showHere($("here"), rinkName).catch(() => {});
  /* Left open overnight: last night's "You're at" goes, and so does a check-in found but not tapped (the sweep,
     2026-12-25). */
  onNewDay(() => {
    if (pending && !$("ci-confirm").hidden && !$("ci-yes").disabled) (resetCheckIn(), say(""));
    if (!$("here").hidden) return showHere($("here"), rinkName);
  });
  let open = false;
  try {
    open = sessionStorage.getItem(OPEN) === "1";
  } catch {}
  showBook(open);
  hint();
}

/* No stamps to show: the closed book lies on the desk, over the reason. */
function shut() {
  $("loading").hidden = true;
  document.body.dataset.view = "need";
  $("desk").hidden = false;
  $("desk").inert = true;
}
function away() {
  shut();
  showNeed("away");
}
function need(why) {
  shut();
  $("need-why").textContent = why;
  $("need").hidden = false;
}

async function askStamps() {
  return sb.from("rink_stamps").select("rink_id, first_visit, visits");
}
async function loadStamps(asked = askStamps()) {
  const { data, error } = await asked;
  /* Not read is not "none": the book looked empty, as if the stamps were lost (sweep 4, 2026-12-25). */
  if (error || !Array.isArray(data)) return false;
  keep(data);
  return true;
}
function keep(list) {
  stamps = list.slice().sort((a, b) => (a.first_visit < b.first_visit ? -1 : a.first_visit > b.first_visit ? 1 : 0));
  render();
}

/* ---------- the page ---------- */

function render() {
  $("pp-n").textContent = String(stamps.length);
  $("pp-of").textContent = rinks.length ? `of ${plural(Math.max(rinks.length, stamps.length), "rink")}` : stamps.length === 1 ? "rink" : "rinks";
  $("summary").hidden = false;
  drawTiles();
  /* The home rink: the one you've been to most (nothing more is stored for it). */
  const home = stamps.slice().sort((a, b) => b.visits - a.visits || (a.first_visit < b.first_visit ? -1 : 1))[0];
  $("seal").hidden = !home;
  if (home) $("seal").setAttribute("aria-label", `Home rink: ${rinkName(home.rink_id)}`);

  const slots = stamps.map((s) => {
    const el = document.createElement("div");
    el.className = "slot has";
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    el.dataset.rink = s.rink_id;
    el.setAttribute("aria-label", `${rinkName(s.rink_id)}: see it up close`);
    el.innerHTML = String(html`<div class="art"><div class="stamp">${stampSvg(styleFor(s.rink_id, rinkName(s.rink_id)), stampDate(s.first_visit), "s-" + s.rink_id)}</div></div>`);
    /* Each stamp sits at its own slight angle (set here: style="" attributes are refused by the security policy). */
    el.querySelector(".stamp").style.setProperty("--tilt", `${(hash(s.rink_id) % 15) - 7}deg`);
    const count = document.createElement("div");
    count.className = "pp-count";
    count.innerHTML = String(html`<b>${Number(s.visits)}</b> ${s.visits === 1 ? "visit" : "visits"}`);
    el.append(count);
    el.addEventListener("click", () => showStamp(s.rink_id));
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showStamp(s.rink_id); } });
    return el;
  });
  const left = Math.max(0, rinks.length - stamps.length);
  const empties = Math.min(left, stamps.length % 2 ? 1 : 2);
  for (let i = 0; i < empties; i++) {
    const el = document.createElement("div");
    el.className = "slot empty";
    el.innerHTML = String(html`<div class="art">${stamps.length ? "Your next rink" : i ? "Check in at any rink on the list" : "Your first rink"}</div><div class="pp-count">&nbsp;</div>`);
    slots.push(el);
  }
  /* Four places a page. The last page keeps its size with blank places, so nothing below it moves when a page turns. */
  pages = [];
  for (let i = 0; i < slots.length; i += PER_PAGE) pages.push(slots.slice(i, i + PER_PAGE));
  if (pages.length > 1) {
    const last = pages[pages.length - 1];
    while (last.length < PER_PAGE) {
      const el = document.createElement("div");
      el.className = "slot blank";
      el.innerHTML = String(html`<div class="art"></div><div class="pp-count">&nbsp;</div>`);
      last.push(el);
    }
  }
  showPage(at);
}

function showPage(n) {
  at = Math.max(0, Math.min(pages.length - 1, n));
  $("slots").replaceChildren(...(pages[at] || []));
  $("prev").hidden = $("next").hidden = pages.length < 2;
  $("page-of").textContent = `Page ${at + 1} of ${pages.length}`;
  $("prev").disabled = at === 0;
  $("next").disabled = at >= pages.length - 1;
}

/* Turns a page on the book's spine: a copy of the page goes over, and the real one is already there under it. Going back,
   the copy comes over from the left. With Reduce Motion the page simply changes. */
function turnTo(n) {
  if (n < 0 || n >= pages.length || n === at) return;
  turning?.();
  const forward = n > at, paper = $("paper");
  if (still) return showPage(n);
  const copyOf = () => {
    const c = paper.cloneNode(true);
    for (const el of [c, ...c.querySelectorAll("[id]:not(svg *)")]) el.removeAttribute("id");
    for (const el of c.querySelectorAll("[tabindex]")) el.removeAttribute("tabindex");
    c.classList.remove("thunk", "arrive");
    c.setAttribute("aria-hidden", "true");
    return c;
  };
  const from = at;
  let copy;
  if (forward) {
    copy = copyOf();
    showPage(n);
  } else {
    showPage(n);
    copy = copyOf();
    showPage(from);
  }
  copy.classList.add("leaf", forward ? "over" : "back");
  $("tilt-page").append(copy);
  const done = () => {
    clearTimeout(timer);
    copy.remove();
    turning = null;
    if (!forward) showPage(n);
  };
  const timer = setTimeout(done, 720);
  turning = done;
}
/* A turn still under way finishes first, so two quick taps turn two pages. */
function turnBy(by) {
  turning?.();
  turnTo(at + by);
}
$("prev").addEventListener("click", () => turnBy(-1));
$("next").addEventListener("click", () => turnBy(1));

/* Under the book: every stamp you have, then the rinks still to go (design/new-look-more-out.jpg). */
function drawTiles() {
  $("pp-tiles").replaceChildren(...stamps.map((s) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pp-tile";
    b.setAttribute("aria-label", `${rinkName(s.rink_id)}, first visit ${longDate(s.first_visit)}, ${plural(s.visits, "visit")}: see it up close`);
    b.innerHTML = String(html`<span class="pp-pic" aria-hidden="true"><span class="stamp">${stampSvg(styleFor(s.rink_id, rinkName(s.rink_id)), stampDate(s.first_visit), "t-" + s.rink_id)}</span></span><b>${tileName(rinkName(s.rink_id))}</b><small>${plural(Number(s.visits), "visit")}</small>`);
    b.querySelector(".stamp").style.setProperty("--tilt", `${(hash(s.rink_id) % 15) - 7}deg`);
    b.addEventListener("click", () => showStamp(s.rink_id));
    return b;
  }));
  const been = new Set(stamps.map((s) => s.rink_id)), left = rinks.filter((x) => !been.has(x.id));
  $("pp-gaps").replaceChildren(...left.map((x) => {
    const li = document.createElement("li");
    li.innerHTML = String(html`<span class="pp-pic" aria-hidden="true"></span><b>${tileName(x.name)}</b>`);
    return li;
  }));
  $("togo").hidden = !left.length;
}

function showBook(open) {
  $("desk").hidden = open;
  $("book").hidden = !open;
  /* Open, the book shows the stamps itself. */
  $("tiles").hidden = open || !stamps.length;
  document.body.dataset.view = open ? "open" : "closed";
}
$("shut").addEventListener("click", () => {
  turning?.();
  try {
    sessionStorage.removeItem(OPEN);
  } catch {}
  showBook(false);
  $("cover").focus({ preventScroll: true });
});

/* Tap the cover: it swings open on its hinge, a leaf follows it over, and the stamps press in one after another. A tap
   while they do skips to the end. With Reduce Motion, it simply opens. */
let opening = false;
function openBook() {
  if (opening) return;
  try {
    sessionStorage.setItem(OPEN, "1");
  } catch {}
  if (still || $("desk").hidden) return showBook(true);
  opening = true;
  $("closed").classList.add("opening");
  setTimeout(() => {
    opening = false;
    $("closed").classList.remove("opening");
    showBook(true);
    arrive();
    $("shut").focus({ preventScroll: true });
  }, 1000);
}
function arrive() {
  const paper = $("paper");
  document.querySelectorAll("#slots .slot").forEach((el, i) => el.style.setProperty("--i", i));
  paper.classList.add("arrive");
  const done = () => {
    clearTimeout(timer);
    paper.removeEventListener("pointerdown", done);
    paper.classList.remove("arrive");
  };
  const timer = setTimeout(done, 1800);
  paper.addEventListener("pointerdown", done);
}
$("cover").addEventListener("click", openBook);
$("cover").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openBook(); } });

/* ---------- one stamp up close ---------- */

const sheet = $("sheet");
function showStamp(id) {
  const s = stamps.find((x) => x.rink_id === id);
  if (!s) return;
  $("sheet-art").innerHTML = String(stampSvg(styleFor(id, rinkName(id)), stampDate(s.first_visit), "big-" + id));
  $("sheet-rink").textContent = rinkName(id);
  $("sheet-first").textContent = longDate(s.first_visit);
  $("sheet-visits").textContent = String(s.visits);
  document.querySelector(".big-stamp").classList.toggle("is-foil", foil);
  sheet.showModal();
}
$("sheet-done").addEventListener("click", () => sheet.close());
/* Dragging across a foil stamp moves its shine. */
document.querySelector(".big-stamp").addEventListener("pointermove", (e) => {
  if (!foil) return;
  const b = e.currentTarget.getBoundingClientRect();
  lean(((e.clientX - b.left) / b.width) * 2 - 1, 0);
});
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
/* After a tap, closing leaves no focus ring behind; after the keyboard, focus goes back where it was. */
let byTouch = false;
addEventListener("pointerdown", () => (byTouch = true), true);
addEventListener("keydown", () => (byTouch = false), true);
sheet.addEventListener("close", () => { if (byTouch) setTimeout(() => document.activeElement?.blur(), 0); });

/* ---------- lean and swipe ---------- */

/* The passport leans under a finger, light slides over it, and it springs back when let go. It never asks to follow the
   phone's own tilt: iPhones allow that only after a question, and the owner wants no button for it (2026-12-22). */
function lean(x, y) {
  if (still) return;
  for (const el of [$("tilt-page"), $("closed")]) {
    el.style.setProperty("--ry", (x * 13).toFixed(2) + "deg");
    el.style.setProperty("--rx", (-y * 7).toFixed(2) + "deg");
  }
  document.documentElement.style.setProperty("--sh", x.toFixed(3));
}
/* Once each time the page opens, the passport shakes left, then right, by itself, so it's plain that a finger can tilt it
   (the owner, 2026-12-22). A touch, a key or the cover opening ends it at once; none with Reduce Motion, where nothing tilts. */
let hinting = [];
function endHint() {
  if (!hinting.length) return;
  hinting.forEach(clearTimeout);
  hinting = [];
  for (const el of [$("tilt-page"), $("closed")]) el.classList.remove("hint");
  lean(0, 0);
}
function hint() {
  if (still) return;
  const at = (ms, x) => setTimeout(() => {
    for (const el of [$("tilt-page"), $("closed")]) el.classList.add("hint");
    lean(x, 0);
  }, ms);
  hinting = [at(900, -0.9), at(1220, 0.9), setTimeout(endHint, 1620)];
}
for (const type of ["pointerdown", "keydown"]) addEventListener(type, endHint, true);
const SWIPE = 56;
let press = null, swiped = false;
for (const el of [$("stage"), $("closed")]) {
  el.addEventListener("pointerdown", (e) => {
    press = { x: e.clientX, y: e.clientY };
    swiped = false;
  });
  el.addEventListener("pointermove", (e) => {
    if (press && Math.abs(e.clientX - press.x) > 10) swiped = true;
    const b = el.getBoundingClientRect();
    el.classList.add("held");
    lean(Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width) * 2 - 1)), Math.max(-1, Math.min(1, ((e.clientY - b.top) / b.height) * 2 - 1)));
  });
  for (const end of ["pointerleave", "pointerup", "pointercancel"]) {
    el.addEventListener(end, (e) => {
      const dx = press ? e.clientX - press.x : 0, dy = press ? e.clientY - press.y : 0;
      if (end === "pointerup" && el === $("stage") && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) turnBy(dx < 0 ? 1 : -1);
      press = null;
      el.classList.remove("held");
      lean(0, 0);
    });
  }
}
/* A swipe that ends on a stamp isn't a tap on it. */
$("stage").addEventListener("click", (e) => {
  if (!swiped || e.detail === 0) return;
  swiped = false;
  e.stopPropagation();
}, true);

/* ---------- check-in ---------- */

const say = (t) => ($("ci-msg").textContent = t);
function resetCheckIn() {
  pending = null;
  $("ci-confirm").hidden = true;
  $("ci-start").hidden = false;
  $("ci-go").disabled = false;
  $("ci-yes").disabled = false;
}

$("ci-go").addEventListener("click", async () => {
  $("ci-go").disabled = true;
  $("toast-slot").replaceChildren();
  say("Finding where you are. Your location stays on this device.");
  let reading;
  try {
    reading = await whereAmI();
  } catch (err) {
    resetCheckIn();
    return say(err?.code === 1
      ? "Location is off for this site. To check in, allow it for Safari in Settings, Privacy & Security, Location Services, then try again."
      : "Your location couldn't be found just now. Try again in a moment, near the rink's door.");
  }
  /* The list didn't load with the page: asked for again now, or trying again never helped (2026-12-26). */
  if (!rinks.length && (rinks = await rinkPlaces()).length) render();
  const here = rinkHere(rinks, reading);
  reading = null;
  if (!here.ok) {
    resetCheckIn();
    if (here.why === "rough") return say("Your location is too rough right now to tell which rink you're at. Try again in a moment.");
    if (here.why === "far") return say(`You're not at a rink on the list. The nearest is ${here.nearest.name}, ${howFar(here.metres)} away.`);
    return say("The rink list isn't available right now. Try again in a minute.");
  }
  pending = { id: here.rink.id, name: here.rink.name };
  $("ci-here").textContent = `You're at ${here.rink.name}.`;
  $("ci-start").hidden = true;
  $("ci-confirm").hidden = false;
  say("");
});

$("ci-no").addEventListener("click", () => {
  resetCheckIn();
  say("Not checked in.");
});

$("ci-yes").addEventListener("click", async () => {
  if (!pending) return resetCheckIn();
  const rink = pending;
  $("ci-yes").disabled = true;
  say("Checking in…");
  let result;
  try {
    result = await checkIn(sb, rink.id);
  } catch {
    resetCheckIn();
    return say("The check in couldn't be saved just now. Try again in a minute.");
  }
  resetCheckIn();
  if (!result?.ok) return say(result?.why || "That check in didn't work.");
  /* The practice log fills itself in: its rink is this rink. */
  rememberPlace(rink);
  showHere($("here"), rinkName, rink).catch(() => {});
  say(`Checked in at ${rink.name}. Your practice log and Jump Lab will use this rink.`);
  if (countsPractice()) import("./home/practice.js").then((m) => m.alsoHere(rink.id)).then((ok) => ok && say(`Checked in at ${rink.name}. Your practice time started too. Finish it from Home.`)).catch(() => {});
  if (!(await loadStamps())) {
    const had = stamps.find((s) => s.rink_id === rink.id);
    if (!had) keep([...stamps, { rink_id: rink.id, first_visit: todayISO(new Date()), visits: 1 }]);
  }
  try {
    sessionStorage.setItem(OPEN, "1");
  } catch {}
  showBook(true);
  land(result, rink);
});

/* What a new stamp earned, from the account's own total before and after: 40 XP, or less on a day already at its limit.
   Null when it can't be told, and then nothing is said about XP. */
async function xpFor() {
  const had = xpBefore, p = await myProgress().catch(() => null);
  if (!p || p.error || !Number.isFinite(p.total)) return null;
  xpBefore = p.total;
  return had === null ? null : Math.max(0, Math.min(40, p.total - had));
}

/* The stamp lands: it lifts, presses with an ink ring and a small shake, and stays. A tap skips it. Reduce Motion: it's
   simply there. A rink's first stamp gets the full-screen moment first (passport/moment.js), and lands from it. */
async function land(result, rink) {
  const visits = Number(result.visits) || 1;
  const toast = document.createElement("div");
  toast.className = "stamp-toast";
  toast.setAttribute("role", "status");
  toast.innerHTML = `<span class="ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#3a2600" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/></svg></span><span><b class="t"></b><span class="l"></span></span>`;
  const title = toast.querySelector(".t"), line = toast.querySelector(".l");
  if (result.again) {
    title.textContent = `You're already checked in at ${rink.name}`;
    line.textContent = "This session already counts. Check in again for your next session. Have a good skate!";
  } else if (result.new_stamp) {
    title.textContent = `New stamp: ${rink.name}`;
    line.textContent = `Your ${ordinal(stamps.length)} rink. Have a good skate!`;
  } else {
    title.textContent = `Visit ${visits} at ${rink.name}`;
    line.textContent = "Have a good skate!";
  }
  $("toast-slot").replaceChildren(toast);
  /* Its page first: with more than four rinks, the stamp may be on another one. */
  turning?.();
  showPage(pages.findIndex((p) => p.some((el) => el.dataset.rink === rink.id)));
  const slot = document.querySelector(`.slot[data-rink="${CSS.escape(rink.id)}"]`);
  if (!slot || result.again) return;
  const first = Boolean(result.new_stamp);
  slot.scrollIntoView({ behavior: still || first ? "auto" : "smooth", block: "center" });
  const art = slot.querySelector(".art"), paper = $("paper");
  if (first) {
    slot.classList.add("awaits");
    const svgOf = (x, id) => stampSvg(styleFor(x.rink_id, rinkName(x.rink_id)), stampDate(x.first_visit), id);
    const mine = stamps.find((x) => x.rink_id === rink.id), others = stamps.filter((x) => x !== mine).slice(-2);
    try {
      await playMoment($("moment"), {
        name: rink.name, face: svgOf(mine, "m-face"), before: others.map((x, i) => svgOf(x, `m-old-${i}`)), mini: svgOf(mine, "m-mini"),
        count: stamps.length, xp: xpFor(), target: () => art.getBoundingClientRect(), still,
      });
    } catch {
      /* The stamp is already in the account: whatever went wrong with the show, it's on the page. */
      if ($("moment").open) $("moment").close();
    }
    slot.classList.remove("awaits");
    slot.focus({ preventScroll: true });
  }
  if (still) return;
  for (const [x, y] of [[-46, -30], [44, -34], [-40, 30], [46, 26], [0, -48], [6, 46]]) {
    const p = document.createElement("span");
    p.className = "puff";
    p.style.setProperty("--dx", x + "px");
    p.style.setProperty("--dy", y + "px");
    art.append(p);
  }
  slot.classList.add(first ? "landed" : "new");
  const shake = setTimeout(() => paper.classList.add("thunk"), first ? 0 : 820);
  const end = () => {
    clearTimeout(shake);
    clearTimeout(over);
    paper.removeEventListener("pointerdown", end);
    slot.classList.remove("new", "landed");
    paper.classList.remove("thunk");
    art.querySelectorAll(".puff").forEach((p) => p.remove());
  };
  paper.addEventListener("pointerdown", end, { once: true });
  const over = setTimeout(end, 2000);
}
