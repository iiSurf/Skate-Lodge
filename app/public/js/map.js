/* The rink map page (the owner approved the drawing 2026-12-12, design/rink-map-final.html, style D in Night ice; the rules
   are SECURITY.md section 1; the plan is in LOG.md, 2026-12-12). Everything about people comes from the database's
   rink_map() and who_is_here(), which decide what this skater may see (0036_rink_map.sql). The page lays it out and
   never decides who is shown. Location is read only when the skater taps Check in. If they then share, that one reading
   (latitude, longitude, accuracy) goes to start_presence once, so the server can answer "at this rink?" yes or no; it
   keeps none of it. The map is looked at no more than once a minute (the server also limits looks). */

import { gameCall, myProfile } from "./account/auto.js";
import { explainNeed } from "./account/need.js";
import { openPersonMenu } from "./safety/menu.js";
import { rinkHere, whereAmI, howFar, rinkPlaces } from "./passport/checkin.js";
import { rememberPlace, cleanPlace } from "./place.js";
import { todayIn } from "./schedule.js";
import { STATUSES, statusWords, centreRink, placeRinks, sessionTag, minutesToStay, mapMode, offersEveryone, peopleByRink, endsWords } from "./map/layout.js";
import { el, avatar, drawRings, drawChips, drawList, personButton } from "./map/view.js";

const $ = (id) => document.getElementById(id);
const VIEW = "skatelodge.mapView.v1"; // "map" or "list", this tab only
const ZONE = "America/Los_Angeles";

let rinks = [], sessions = [], map = null, sharing = null, me = null;
let lastLoad = 0;
const EVERY = 60000;

/* ---------- loading ---------- */

/* The rinks and today's public sessions (/api/week, public information only), falling back to the rinks kept on this
   phone with no signal. */
async function loadRinks() {
  try {
    const res = await fetch("/api/week");
    if (res.ok) {
      const d = await res.json();
      rinks = (d.rinks || []).filter((r) => r && typeof r.id === "string" && typeof r.name === "string" && Number.isFinite(r.lat) && Number.isFinite(r.lng))
        .map((r) => ({ id: r.id.slice(0, 40), name: r.name.slice(0, 80), lat: r.lat, lng: r.lng }));
      sessions = Array.isArray(d.sessions) ? d.sessions : [];
      return;
    }
  } catch {}
  rinks = await rinkPlaces();
  sessions = [];
}

const nowHere = () => {
  const t = new Date().toLocaleTimeString("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hour12: false });
  return { date: todayIn(ZONE), time: t };
};

const MISSED = "The map couldn't be updated just now, so it may be a little behind. It tries again every minute.";
/* The rinks and your own profile, asked for beside the first look (start, below). */
let ready = null, goodAt = 0;
async function load() {
  lastLoad = Date.now();
  const [m, sh] = await Promise.all([gameCall("rink_map"), gameCall("my_rink_sharing"), ready]);
  $("loading").hidden = true;
  /* Looked too often: keep what's showing and say so. */
  if (m?.why === "limit") {
    if (map) {
      $("rm-msg").textContent = "The map has been looked at a lot in the last few minutes. It will catch up shortly.";
      return;
    }
    $("page").hidden = true;
    return explainNeed({ failed: true });
  }
  if (!m || m.error) {
    /* A look that didn't get through: the map stays, with End now on it, and is looked at again in a minute (sweep 3,
       2026-12-23). After five minutes it goes, so nobody who has left still looks as if they're here. */
    if (map && m?.error && Date.now() - goodAt < 5 * EVERY) {
      $("rm-msg").textContent = MISSED;
      return;
    }
    $("page").hidden = true;
    return explainNeed({ failed: Boolean(m?.error) });
  }
  if (m.on !== true) {
    $("page").hidden = true;
    $("off").hidden = false;
    return;
  }
  if ($("rm-msg").textContent === MISSED) $("rm-msg").textContent = "";
  $("need").hidden = true;
  map = m;
  goodAt = Date.now();
  sharing = sh && !sh.error ? sh : null;
  $("page").hidden = false;
  draw();
}

/* ---------- drawing ---------- */

function lastRinkId() {
  try {
    return cleanPlace(JSON.parse(localStorage.getItem("skatelodge.lastRink.v1") || "null"))?.id || null;
  } catch {
    return null;
  }
}

function draw() {
  const mode = mapMode(map);
  const here = mode === "none" ? null : map.me.rink;
  const byRink = peopleByRink(map.people);
  const centre = centreRink(rinks, { sharingAt: here, lastId: lastRinkId() });
  const placed = placeRinks(rinks, centre);
  const now = nowHere();
  const tags = new Map(rinks.map((r) => [r.id, sessionTag(sessions, r.id, now)]));
  const hereName = rinks.find((r) => r.id === here)?.name || "your rink";

  /* The top: sharing, and until when. */
  $("rm-eyebrow").textContent = mode === "none" ? "Not sharing" : `Sharing${mode === "everyone" ? " with everyone" : " with friends"} · until ${endsWords(map.me.until)}`;
  $("rm-end").hidden = mode === "none";

  /* The big card. */
  $("rm-hero-off").hidden = mode !== "none";
  $("rm-hero-on").hidden = mode === "none";
  if (mode !== "none") {
    $("rm-me-av").replaceChildren(avatar(me?.avatar_colour, 44));
    $("rm-here-name").textContent = hereName;
    const others = (byRink.get(here) || []).length;
    $("rm-here-n").hidden = mode !== "everyone";
    $("rm-here-side").hidden = mode !== "friends";
    if (mode === "everyone") {
      $("rm-here-n").replaceChildren(document.createTextNode(String(others + 1)), el("small", null, "here"));
    } else {
      const n = Number(map.friends_sharing) || 0;
      $("rm-here-side").textContent = n === 0 ? "No friends share with you yet" : `Shared with ${n} ${n === 1 ? "friend" : "friends"}`;
    }
  }

  /* Your status, from the menu. */
  $("rm-status-row").hidden = mode === "none";
  if (mode !== "none") {
    $("rm-status").replaceChildren(...STATUSES.map(([v, words]) => Object.assign(el("option", null, words), { value: v })));
    $("rm-status").value = map.me.status;
  }

  /* The rings and chips, or the plain list. */
  $("rm-rings").replaceChildren(drawRings({ placed, mode, byRink, tags, here, meColour: me?.avatar_colour, onRink: openRink }));
  const chips = drawChips(placed.far, { mode, byRink, onRink: openRink });
  $("rm-far-label").hidden = !chips.length;
  $("rm-chips").replaceChildren(...chips);
  $("rm-list").replaceChildren(...drawList(placed, { mode, byRink, here, onRink: openRink }));
  showAs(asList());

  $("rm-foot").textContent = mode === "none"
    ? "While you're not sharing, the map shows rinks only. Nobody sees you."
    : mode === "friends"
      ? "Friends you share rinks with see you here, and you see them. It ends by itself."
      : "Skaters 18 and over who share with everyone see you at this rink, and you see them. It ends by itself.";
}

/* ---------- map or list ---------- */

const asList = () => {
  try {
    return sessionStorage.getItem(VIEW) === "list";
  } catch {
    return false;
  }
};
function showAs(list) {
  try {
    sessionStorage.setItem(VIEW, list ? "list" : "map");
  } catch {}
  $("rm-as-map").setAttribute("aria-pressed", String(!list));
  $("rm-as-list").setAttribute("aria-pressed", String(list));
  $("rm-map-view").hidden = list;
  $("rm-list").hidden = !list;
  /* The list for use at the rink is plain: no stars, and no big card while sharing (its first row says where you are). */
  document.body.classList.toggle("rm-plain", list);
  $("rm-hero").hidden = list && mapMode(map) !== "none" && mapMode(map) !== "off";
  $("rm-title").textContent = list ? "Rinks now" : "Rink map";
}
$("rm-as-map").addEventListener("click", () => showAs(false));
$("rm-as-list").addEventListener("click", () => showAs(true));

/* ---------- End now, and the status ---------- */

$("rm-end").addEventListener("click", async () => {
  $("rm-end").disabled = true;
  const r = await gameCall("end_presence");
  $("rm-end").disabled = false;
  say(r?.ok ? "You've stopped sharing. Nobody sees you on the map." : "That didn't go through. Try again in a minute.");
  load();
});

$("rm-status").addEventListener("change", async () => {
  const r = await gameCall("set_map_status", { p_status: $("rm-status").value });
  say(r?.ok ? `Status: ${statusWords($("rm-status").value)}.` : "That didn't go through. Try again in a minute.");
});

const say = (t) => ($("rm-msg").textContent = t);

/* ---------- check in ---------- */

$("rm-check").addEventListener("click", async () => {
  const b = $("rm-check");
  b.disabled = true;
  say("Finding where you are. It's checked once against the rink and never kept.");
  let reading;
  try {
    reading = await whereAmI();
  } catch (err) {
    b.disabled = false;
    return say(err?.code === 1
      ? "Location is off for this site. To check in, allow it for Safari in Settings, Privacy & Security, Location Services, then try again."
      : "Your location couldn't be found just now. Try again in a moment, near the rink's door.");
  }
  const found = rinkHere(rinks, reading);
  /* The one reading goes to the server once, if the skater shares, so it can answer yes or no to "at this rink" (it
     keeps nothing). Only these three numbers, and only until the sheet closes. */
  const fix = { lat: Number(reading.latitude), lng: Number(reading.longitude), accuracy: Number(reading.accuracy) };
  reading = null;
  b.disabled = false;
  if (!found.ok) {
    if (found.why === "rough") return say("Your location is too rough right now to tell which rink you're at. Try again in a moment.");
    if (found.why === "far") return say(`You're not at a rink on the list. The nearest is ${found.nearest.name}, ${howFar(found.metres)} away.`);
    return say("The rink list isn't available right now. Try again in a minute.");
  }
  say("");
  checkInSheet({ id: found.rink.id, name: found.rink.name }, fix, b);
});

/* The sheet: who will see it (approved friends first, "Just me" one tap away, "Everyone sharing" only for 18 and over
   and only while its switch is on),
   a status from the menu, then Check in. */
function checkInSheet(rink, fix, opener) {
  const dialog = el("dialog", "bell-sheet rm-sheet");
  dialog.setAttribute("aria-labelledby", "rm-ci-title");
  const sheet = el("form", "bell-in rm-sheet-in");
  sheet.method = "dialog";
  const h = el("h2", "sf-title", `I'm at ${rink.name}`);
  h.id = "rm-ci-title";
  const friends = (sharing?.sharing || []).map((p) => p.username);
  const options = [
    ["friends", "Friends I share with", friends.length ? friends.slice(0, 4).join(", ") + (friends.length > 4 ? ` and ${friends.length - 4} more` : "") : "No one yet. Ask a friend on the Friends page."],
    ["me", "Just me", "Stamp my passport"],
  ];
  /* Only while "everyone" is switched on (off for now: friends only). Hidden, not greyed. */
  if (offersEveryone(map)) options.push(["everyone", "Everyone sharing", "18 and over, this time only"]);
  const set = el("fieldset", "rm-opts");
  set.append(el("legend", "note", "Who sees it"));
  for (const [value, head, sub] of options) {
    const l = el("label", "rm-opt");
    const r = el("input");
    r.type = "radio";
    r.name = "rm-who";
    r.value = value;
    r.checked = value === "friends";
    const words = el("span", "rm-opt-words");
    words.append(el("b", null, head), el("span", null, sub));
    l.append(r, words);
    set.append(l);
  }
  const st = el("label", "field");
  const stSel = el("select");
  stSel.append(...STATUSES.map(([v, words]) => Object.assign(el("option", null, words), { value: v })));
  st.append(el("span", null, "Your status"), stSel);
  const mins = minutesToStay(sessions, rink.id, nowHere());
  const line = el("p", "rm-line", `Ends at ${endsWords(Date.now() + mins * 60000)}. No visit history.`);
  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");
  const go = el("button", "rm-big", "Check in");
  go.type = "submit";
  const cancel = el("button", "btn btn--plain sf-wide", "Not now");
  cancel.type = "button";
  cancel.addEventListener("click", () => dialog.close());
  const showStatus = () => (st.hidden = sheet.querySelector('input[name="rm-who"]:checked')?.value === "me");
  set.addEventListener("change", showStatus);
  sheet.append(el("div", "bell-grab"), h, set, st, line, msg, go, cancel);
  dialog.append(sheet);
  dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
  dialog.addEventListener("close", () => {
    fix = null;
    dialog.remove();
    opener?.focus();
  });
  sheet.addEventListener("submit", async (e) => {
    e.preventDefault();
    const who = sheet.querySelector('input[name="rm-who"]:checked')?.value || "friends";
    go.disabled = true;
    msg.textContent = "Checking in…";
    const r = await gameCall("check_in", { p_rink: String(rink.id).slice(0, 40) });
    if (!r || r.error || !r.ok) {
      go.disabled = false;
      return (msg.textContent = r?.why || "The check-in couldn't be saved just now. Try again in a minute.");
    }
    /* The practice log fills itself in: its rink is this rink (as on the passport). */
    rememberPlace(rink);
    let said;
    /* Any older "I am here" ends first: one can't be stretched, only ended and started again (the daily limits count). */
    if (map?.me) await gameCall("end_presence");
    if (who === "me") {
      said = `Checked in at ${rink.name}, just you. Nobody sees you on the map.`;
    } else {
      const p = await gameCall("start_presence", { p_rink: rink.id, p_audience: who, p_status: stSel.value, p_minutes: mins, p_lat: fix?.lat, p_lng: fix?.lng, p_accuracy: fix?.accuracy });
      said = p?.ok ? `Checked in at ${rink.name}. ${who === "everyone" ? "Skaters 18 and over who share with everyone" : "Friends you share with"} can see you until ${endsWords(p.until)}.`
        : `You're checked in at ${rink.name}, just you. ${SHARE_WHY[p?.why] || "Sharing didn't start. Try again in a minute."}`;
    }
    fix = null;
    dialog.close();
    say(said);
    load();
  });
  document.body.append(dialog);
  showStatus();
  dialog.showModal();
}

/* Why sharing didn't start, in words. */
const SHARE_WHY = {
  adult: "Sharing with everyone is for 18 and over.",
  far: "Your device's location doesn't put you at this rink, so sharing didn't start.",
  rough: "Your location was too rough to share from. Try again in a moment.",
  place: "This rink can't be shared with everyone.",
  day: "That's 3 times sharing today, the most there can be. Try again tomorrow.",
  everyone_off: "Sharing with everyone is switched off for now. You can share with friends.",
  everyone_day: "That's 4 hours of sharing with everyone today, the most there can be. You can still share with friends.",
  already: "You're already sharing. End it first.",
  checkin: "The check-in didn't count for sharing. Try again in a minute.",
  off: "The rink map is switched off right now.",
};

/* ---------- tap a rink ---------- */

async function openRink(id, name, opener) {
  const mode = mapMode(map);
  const dialog = el("dialog", "bell-sheet rm-sheet");
  dialog.setAttribute("aria-labelledby", "rm-rk-title");
  const sheet = el("div", "bell-in rm-sheet-in");
  const h = el("h2", "sf-title", name);
  h.id = "rm-rk-title";
  const body = el("div", "stack");
  const done = el("button", "btn btn--plain sf-wide", "Done");
  done.type = "button";
  done.addEventListener("click", () => dialog.close());
  sheet.append(el("div", "bell-grab"), h, body, done);
  dialog.append(sheet);
  dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus();
  });
  document.body.append(dialog);
  dialog.showModal();

  const tag = sessionTag(sessions, id, nowHere());
  if (mode === "none") {
    body.append(el("p", "note", "Check in and share to see who's here. While you're not sharing, the map shows rinks only."));
    if (tag) body.append(el("p", "rm-line", tag));
    return;
  }
  body.append(el("p", "note", "Looking…"));
  const list = await gameCall("who_is_here", { p_rink: id });
  const people = Array.isArray(list) ? peopleByRink(list.map((p) => ({ ...p, rink: id }))).get(id) || [] : null;
  if (!people) return body.replaceChildren(el("p", "note", list?.why === "limit" ? "That's a lot of looking in a few minutes. Try again shortly." : "That didn't load. Try again in a minute."));
  h.textContent = `${name} · ${people.length} here`;
  if (!people.length) {
    body.replaceChildren(el("p", "note", mode === "friends" ? "None of the friends you share with are here now." : "Nobody you can see is here now."));
    if (tag) body.append(el("p", "rm-line", tag));
    return;
  }
  const row = el("div", "rm-people");
  const chosen = el("div", "rm-chosen");
  chosen.hidden = true;
  const pick = (p, b) => {
    for (const x of row.querySelectorAll(".rm-person")) x.setAttribute("aria-pressed", String(x === b));
    const block = el("button", "rm-ghost", "Block");
    block.type = "button";
    const report = el("button", "rm-ghost rm-ghost--red", "Report");
    report.type = "button";
    /* The existing Block and Report (0012), straight to the one tapped. */
    const safety = (open) => () => {
      dialog.close();
      openPersonMenu(p.username, opener, [], { open, onDone: () => load() });
    };
    block.addEventListener("click", safety("block"));
    report.addEventListener("click", safety("report"));
    const who = el("div", "rm-who");
    who.append(avatar(p.colour, 40), el("b", null, p.username), el("span", "note", statusWords(p.status)));
    const two = el("div", "rm-two");
    two.append(block, report);
    chosen.replaceChildren(who, two);
    chosen.hidden = false;
  };
  row.append(...people.map((p) => personButton(p, pick)));
  body.replaceChildren(row, chosen);
  pick(people[0], row.querySelector(".rm-person"));
}

/* ---------- start ---------- */

async function start() {
  /* All at once; the map is drawn when all of it is here. */
  ready = Promise.all([loadRinks(), myProfile().catch(() => null)]).then(([, profile]) => {
    me = profile;
    showAs(asList());
  });
  await load();
}

/* Fresh when the phone comes back to the page, and once a minute while it's on screen (the data, not anything that
   moves). */
/* Fresh while it's open: at most once a minute, coming back to the tab included. */
const due = () => document.visibilityState === "visible" && map && Date.now() - lastLoad >= EVERY;
document.addEventListener("visibilitychange", () => {
  if (due()) load();
});
setInterval(() => {
  if (due() && !document.querySelector("dialog[open]")) load();
}, 15000);

start();
