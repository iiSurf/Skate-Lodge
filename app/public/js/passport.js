/* The rink passport: check in at a rink for a stamp, and see every stamp you have (LOG.md, 2026-11-29: the plan, the
   check-in rule and the approved drawing). Location is asked only in the "Check in" tap and never leaves the phone; the
   database decides the stamp. */

import { getClient } from "./account/client.js";
import { rinkPlaces, rinkHere, whereAmI, checkIn, howFar } from "./passport/checkin.js";
import { styleFor, stampSvg, stampDate, longDate, avatarColours } from "./passport/stamps.js";
import { rememberPlace } from "./place.js";
import { myProgress } from "./account/auto.js";
import { inkFor } from "./game/rewards.js";
import { html } from "./util.js";
import { showNeed, needWhy } from "./account/need.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OPEN = "skatelodge.passportOpen";
let sb = null, rinks = [], stamps = [], pending = null, foil = false;

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const ordinal = (n) => `${n}${[, "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th"}`;
const rinkName = (id) => rinks.find((r) => r.id === id)?.name || id;

start();

async function start() {
  sb = await getClient();
  $("loading").hidden = true;
  if (!sb) return needWhy() === "away" ? showNeed("away") : need("Accounts aren't switched on here yet.");
  /* Right after another page, the sign-in can take a moment to be read back (found on the simulated iPhone, 2026-11-29):
     ask once more before saying there's no account. */
  let { data: s } = await sb.auth.getSession();
  if (!s.session) {
    await new Promise((r) => setTimeout(r, 900));
    ({ data: s } = await sb.auth.getSession());
  }
  if (!s.session) return need("Sign in to keep a passport: every rink you check in at gives you a stamp.");
  const { data: level } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (level?.currentLevel !== "aal2") return need("Finish signing in with your 6-digit code first.");
  const { data: profile, error: profileError } = await sb.from("profiles").select("username, avatar_colour, title").eq("id", s.session.user.id).maybeSingle();
  /* Not reached is not "no username" (bug hunt, 2026-12-03). */
  if (profileError) return showNeed("away");
  if (!profile) return need("Choose your username first.");
  /* The colour and title the skater chose from what their levels unlocked (set_look checks the level). */
  const auto = avatarColours(profile.username);
  const c = profile.avatar_colour || auto.c, ink = profile.avatar_colour ? inkFor(profile.avatar_colour) : auto.ink;
  for (const [av, name] of [["cover-av", "cover-name"], ["page-av", "page-name"]]) {
    $(av).style.setProperty("--c", c);
    $(av).style.setProperty("--ink", ink);
    $(av).textContent = profile.username[0].toUpperCase();
    $(name).textContent = profile.title ? `${profile.username} · ${profile.title}` : profile.username;
  }
  /* The foil shine on stamps is level 8's reward (Decided: the level road). */
  myProgress().then((p) => { foil = !!p && !p.error && p.level >= 8; });
  rinks = await rinkPlaces();
  await loadStamps();
  $("checkin").hidden = false;
  let open = false;
  try {
    open = sessionStorage.getItem(OPEN) === "1";
  } catch {}
  showBook(open);
}

function need(why) {
  $("need-why").textContent = why;
  $("need").hidden = false;
}

async function loadStamps() {
  const { data, error } = await sb.from("rink_stamps").select("rink_id, first_visit, visits");
  stamps = error || !Array.isArray(data) ? [] : data.slice().sort((a, b) => (a.first_visit < b.first_visit ? -1 : a.first_visit > b.first_visit ? 1 : 0));
  render();
}

/* ---------- the page ---------- */

function render() {
  const visits = stamps.reduce((n, s) => n + s.visits, 0);
  $("summary").textContent = stamps.length ? `${plural(stamps.length, "rink")} · ${plural(visits, "visit")}` : "A stamp for every rink you skate at.";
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
    el.innerHTML = String(html`<div class="art">${stamps.length ? "Your next rink" : i ? "Check in at any rink on the list" : "Your first rink"}</div>`);
    slots.push(el);
  }
  $("slots").replaceChildren(...slots);
}

function showBook(open) {
  $("desk").hidden = open;
  $("book").hidden = !open;
}

/* Tap the cover: it opens like a book. With Reduce Motion, it simply opens. */
function openBook() {
  try {
    sessionStorage.setItem(OPEN, "1");
  } catch {}
  if (still || $("desk").hidden) return showBook(true);
  $("cover").classList.add("opening");
  setTimeout(() => {
    $("cover").classList.remove("opening");
    showBook(true);
    $("book").scrollIntoView({ behavior: "smooth", block: "start" });
  }, 650);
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

/* ---------- tilt and drag ---------- */

function lean(x, y) {
  if (still) return;
  $("tilt-page").style.setProperty("--ry", (x * 9).toFixed(2) + "deg");
  $("tilt-page").style.setProperty("--rx", (-y * 6).toFixed(2) + "deg");
  document.documentElement.style.setProperty("--sh", x.toFixed(3));
}
for (const el of [$("stage"), $("cover")]) {
  el.addEventListener("pointermove", (e) => { const b = el.getBoundingClientRect(); lean(((e.clientX - b.left) / b.width) * 2 - 1, ((e.clientY - b.top) / b.height) * 2 - 1); });
  for (const end of ["pointerleave", "pointerup", "pointercancel"]) el.addEventListener(end, () => lean(0, 0));
}
const clamp = (v) => Math.max(-1, Math.min(1, v));
const onTilt = (e) => { if (e.gamma != null) lean(clamp(e.gamma / 25), clamp((e.beta - 45) / 25)); };
$("tilt").addEventListener("click", async (ev) => {
  if (still) return (ev.target.textContent = "Tilting is off with Reduce Motion");
  try {
    /* iPhones ask for motion only after a tap, and only once. */
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      if ((await DeviceOrientationEvent.requestPermission()) !== "granted") return (ev.target.textContent = "Drag the page instead");
    }
    addEventListener("deviceorientation", onTilt);
    ev.target.textContent = "Tilting is on";
  } catch {
    ev.target.textContent = "Drag the page instead";
  }
});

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
  say("Finding where you are. Your location stays on this phone.");
  let reading;
  try {
    reading = await whereAmI();
  } catch (err) {
    resetCheckIn();
    return say(err?.code === 1
      ? "Location is off for this site. To check in, allow it for Safari in Settings, Privacy & Security, Location Services, then try again."
      : "Your location couldn't be found just now. Try again in a moment, near the rink's door.");
  }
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
    return say("The check-in couldn't be saved just now. Try again in a minute.");
  }
  resetCheckIn();
  if (!result?.ok) return say(result?.why || "That check-in didn't work.");
  /* The practice log fills itself in: its rink is this rink. */
  rememberPlace(rink);
  say(`Checked in at ${rink.name}. Your practice log and Jump Lab will use this rink.`);
  await loadStamps();
  try {
    sessionStorage.setItem(OPEN, "1");
  } catch {}
  showBook(true);
  land(result, rink);
});

/* The stamp lands: it lifts, presses with an ink ring and a small shake, and stays. A tap skips it. Reduce Motion: it's
   simply there. */
function land(result, rink) {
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
  const slot = document.querySelector(`.slot[data-rink="${CSS.escape(rink.id)}"]`);
  if (!slot || result.again) return;
  slot.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
  if (still) return;
  const art = slot.querySelector(".art");
  for (const [x, y] of [[-46, -30], [44, -34], [-40, 30], [46, 26], [0, -48], [6, 46]]) {
    const p = document.createElement("span");
    p.className = "puff";
    p.style.setProperty("--dx", x + "px");
    p.style.setProperty("--dy", y + "px");
    art.append(p);
  }
  slot.classList.add("new");
  const shake = setTimeout(() => $("paper").classList.add("thunk"), 820);
  const skip = () => {
    clearTimeout(shake);
    slot.classList.remove("new");
    $("paper").classList.remove("thunk");
    art.querySelectorAll(".puff").forEach((p) => p.remove());
  };
  $("paper").addEventListener("pointerdown", skip, { once: true });
  setTimeout(() => {
    $("paper").removeEventListener("pointerdown", skip);
    $("paper").classList.remove("thunk");
  }, 2000);
}
