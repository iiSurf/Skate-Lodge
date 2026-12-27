/* The rink map page (design/rink-map-night.jpg, the owner's yes 2026-12-24; the rules are SECURITY.md section 1; the plan is
   in LOG.md, 2026-12-12 and 2026-12-24). Everything about people comes from the database's rink_map() and who_is_here(),
   which decide what this skater may see (0036_rink_map.sql). The page lays it out and never decides who is shown. Location
   is read only when the skater taps I'm at the rink. If they then share, that one reading (latitude, longitude, accuracy)
   goes to start_presence once, so the server can answer "at this rink?" yes or no; it keeps none of it. The map is looked
   at no more than once a minute (the server also limits looks). The picture itself is drawn from our own file: no map
   company is asked for anything. */

import { gameCall, myProfile } from "./account/auto.js";
import { explainNeed } from "./account/need.js";
import { openPersonMenu } from "./safety/menu.js";
import { rinkHere, whereAmI, howFar, rinkPlaces } from "./passport/checkin.js";
import { rememberPlace, cleanPlace } from "./place.js";
import { joinBlocks, todayIn } from "./schedule.js";
import { storedSession } from "./frame/cloud.js";
import { nowAt, BANDS, sinceWords } from "./crowd.js";
import { icon } from "./frame/icons.js";
import { onlyFor } from "./friends/same.js";
import { headOf } from "./pond/heads.js";
import { myOutfit, dressedAs } from "./skill/outfit.js";
import { STATUSES, statusWords, centreRink, nearFirst, sessionNow, minutesToStay, mapMode, offersEveryone, peopleByRink, endsWords, rinkColor, mapName } from "./map/layout.js";
import { el, spotsOn, listOf, personRow } from "./map/view.js";

const $ = (id) => document.getElementById(id);
const VIEW = "skatelodge.mapView.v1"; // "map" or "list", this tab only
const ZONE = "America/Los_Angeles";
for (const n of document.querySelectorAll("[data-ic]")) n.replaceChildren(icon(n.dataset.ic));

let times = null, rinks = [], sessions = [], crowd = null, map = null, sharing = null, me = null, mine = null;
let lastLoad = 0, weekAt = 0;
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
      sessions = joinBlocks(Array.isArray(d.sessions) ? d.sessions : []); // half hours in a row are one session, as on Ice (sweep 4, 2026-12-25)
      crowd = d.crowd || null;
      weekAt = Date.now();
      return;
    }
  } catch {}
  if (rinks.length) return; // asked again and missed: what's here stays
  rinks = await rinkPlaces();
  sessions = [];
}
/* Today's ice and the rough counts, asked again every ten minutes; your own name and clothes, until they're known. */
const facts = () => Promise.all([Date.now() - weekAt > 10 * EVERY ? loadRinks() : null, me || myProfile().catch(() => null), mine || myOutfit(gameCall).catch(() => null)]).then(([, profile, worn]) => {
  me = profile;
  mine = worn;
});

const nowHere = () => {
  const t = new Date().toLocaleTimeString("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hour12: false });
  return { date: todayIn(ZONE), time: t };
};

const MISSED = "No signal just now, so this may be a little behind. It tries again every minute.";
const LIMIT = "The map has refreshed too many times in the last few minutes. It will catch up shortly.";
/* Each look is numbered, and only the newest may draw: a slow answer from before you tapped Stop, or blocked somebody,
   must never put them back. over: nothing here to look at again (signed out, or the map is switched off). */
/* unsure: sharing was asked for and no answer came, so it may be on. "Nobody sees you" isn't said until a look gets through, and
   looks come every few seconds (2026-12-26). */
let goodAt = 0, turn = 0, over = false, unsure = false;
async function load() {
  const look = ++turn;
  looks++;
  lastLoad = Date.now();
  const [got, sh, seen] = await Promise.all([gameCall("rink_map"), gameCall("my_rink_sharing"), shown && mapMode(map) !== "none" ? whoCame() : null, facts()]);
  if (look !== turn) return;
  $("loading").hidden = true;
  /* No answer while a finished sign-in is still on this phone: it couldn't be renewed for want of signal, which is a missed
     look, never "you need an account": Stop was gone while friends still saw you (sweep 4, 2026-12-25). */
  const m = got ?? (storedSession()?.ready ? { error: true } : null);
  if (!m || m.error || m.why === "limit") {
    /* A look that didn't get through, or one too many: the map stays, with Stop on it, and is looked at again in a minute
       (sweep 3, 2026-12-23). After five minutes it goes, so nobody who has left still looks as if they're here. */
    if (map && m && Date.now() - goodAt < 5 * EVERY) return mapMode(map) === "none" ? undefined : say(m.why === "limit" ? LIMIT : MISSED);
    showNone();
    over = !m;
    document.body.dataset.view = "off";
    return explainNeed({ failed: Boolean(m) });
  }
  if (m.on !== true) {
    showNone();
    over = true;
    document.body.dataset.view = "off";
    $("off").hidden = false;
    return;
  }
  if ([MISSED, LIMIT].includes($("rm-msg").textContent)) say("");
  $("need").hidden = true;
  map = m;
  if (unsure) say(m.me ? "You're on the map. Tap Stop to take yourself off." : "You're not on the map. Nobody sees you.", true);
  unsure = false;
  goodAt = Date.now();
  times = sinces(seen);
  sharing = sh && !sh.error ? sh : null;
  await dressed();
  if (look === turn) draw();
}
/* Since when, only for the skaters who chose to show it at their check-in (0050). */
const whoCame = () => gameCall("who_checked_in").catch(() => null);
const sinces = (seen) => (Array.isArray(seen?.people) ? new Map(seen.people.map((p) => [`${p.rink}|${p.username}`, sinceWords(p.at)])) : null);
/* You've stopped, or your time is up: from this moment the page shows nobody, whatever the next look says or doesn't. */
function notSharing() {
  if (!map) return;
  Object.assign(map, { me: null, people: [] });
  times = null;
  draw();
}
const timeUp = () => Boolean(map?.me) && Date.parse(map.me.until) <= Date.now();
/* Nothing to show: the map and everything on it goes. */
function showNone() {
  map = null;
  leaveRink();
  lines = "";
  $("rm-lines").replaceChildren();
  document.body.dataset.view = "wait";
  for (const id of ["rm-map", "rm-list", "rm-rink", "rm-go", "rm-as", "rm-back"]) $(id).hidden = true;
  $("rm-count").replaceChildren();
  say("");
}

/* What each friend's skater wears, from your own friends list, which already has it; asked for only while sharing, and
   again only when somebody new shows up. Anyone who isn't your friend stays a letter. */
const worn = new Map();
async function dressed() {
  const names = (map.people || []).filter((p) => p?.friend === true).map((p) => p.username);
  if (mapMode(map) === "none" || names.every((n) => worn.has(n))) return;
  const d = await gameCall("my_friends").catch(() => null);
  for (const f of d?.friends || []) worn.set(f.username, { outfit: f.outfit, wearing: f.wearing });
}
const withClothes = (list) => list.map((p) => (p.friend ? { ...p, ...worn.get(p.username) } : p));

/* ---------- drawing ---------- */

function lastRinkId() {
  try {
    return cleanPlace(JSON.parse(localStorage.getItem("skatelodge.lastRink.v1") || "null"))?.id || null;
  } catch {
    return null;
  }
}

/* Every rink with what may be said about it now: rough counts are everyone's (js/crowd.js); people only while sharing. */
function rinksNow() {
  const here = map.me?.rink || null, byRink = mapMode(map) === "none" ? new Map() : peopleByRink(map.people), now = nowHere();
  return nearFirst(rinks, centreRink(rinks, { sharingAt: here, lastId: lastRinkId() })).map((r) => {
    const c = nowAt(crowd, r.id);
    return { ...r, color: rinkColor(r.id), crowd: c && { say: c.words[0].toLowerCase() + c.words.slice(1), short: BANDS[c.band].short }, session: sessionNow(sessions, r.id, now), people: withClothes(byRink.get(r.id) || []) };
  });
}

let picture = null, spots = null, noPicture = false, drawing = null;
/* The 3-D picture, made once the map is first looked at. Without it (an old device, no signal) the list does the job. */
const drawMap = (list) => (drawing ||= import("./map/sound.js").then(async ({ soundView }) => {
  spots = spotsOn($("rm-spots"), openRink, (id) => picture?.go(id));
  picture = await soundView($("rm-c"), list, { start: matchMedia("(min-width: 1000px)").matches ? null : map?.me?.rink, onMove: (at, moving) => spots.place(at, moving) });
}).catch(() => {
  noPicture = true;
  if (map) draw();
}));

function draw() {
  if (!map) return; // it went while something was being waited for
  const mode = mapMode(map), here = mode === "none" ? null : map.me.rink, list = rinksNow(), asList = wantsList(), open = openId();
  const view = open ? "rink" : asList ? "list" : "map";
  document.body.dataset.view = view === "rink" && asList && wide.matches ? "list" : view; // a computer keeps the list beside the rink
  $("rm-map").hidden = asList;
  $("rm-list").hidden = !asList || (view === "rink" && !wide.matches);
  $("rm-go").hidden = view === "rink" && !wide.matches;
  $("rm-rink").hidden = !open;
  $("rm-back").hidden = view !== "rink" || wide.matches;
  $("rm-as").hidden = noPicture || (view === "rink" && !wide.matches);
  $("rm-as").setAttribute("aria-label", asList ? "Show the rinks on the map" : "Show the rinks as a list");
  $("rm-as-ic").replaceChildren(icon(asList ? "rinkmap" : "list"));
  $("rm-title").textContent = view === "rink" && !wide.matches ? mapName(rinks.find((r) => r.id === open)?.name) : asList ? "Rinks now" : "Rink map";

  /* How many friends are out, big. */
  const n = list.reduce((k, r) => k + r.people.length, 0), c = $("rm-count");
  if (mode === "none" || (view === "rink" && !wide.matches)) c.replaceChildren();
  else if (n) c.replaceChildren(el("b", null, String(n)), ` ${mode === "everyone" ? (n === 1 ? "skater" : "skaters") : n === 1 ? "friend" : "friends"} on the ice`);
  else c.replaceChildren(el("span", null, "No friends on the ice yet"));

  /* The foot: say you're here, or where you are and until when. */
  $("rm-check").hidden = mode !== "none";
  $("rm-nobody").hidden = mode !== "none" || unsure;
  $("rm-here").hidden = mode === "none";
  if (mode !== "none") {
    const name = rinks.find((r) => r.id === here)?.name || "your rink", friends = Number(map.friends_sharing) || 0;
    $("rm-me-av").replaceChildren(headOf(myself()));
    $("rm-here-name").textContent = `You're at ${mapName(name)}`;
    $("rm-until").textContent = mode === "friends" && !friends ? "No friends share rinks with you yet" : `${mode === "everyone" ? "Everyone who's sharing sees" : "Friends see"} you until ${endsWords(map.me.until)}`;
  }

  if (asList) drawList(list, here);
  else drawMap(list).then(() => {
    if (!map || !spots || !picture) return;
    spots.draw(rinksNow());
    picture.light(new Set([...rinksNow().filter((r) => r.people.length).map((r) => r.id), ...(here ? [here] : [])]));
  });
  if (open) drawRink(open);

  $("rm-foot").textContent = unsure ? "We couldn't tell if sharing started, so friends may see you here. This page keeps looking." : mode === "none"
    ? "While you're not sharing, the map shows rinks only. Nobody sees you."
    : mode === "friends"
      ? "Friends you share rinks with see you here, and you see them. It ends by itself."
      : "Skaters 18 and over who share with everyone see you at this rink, and you see them. It ends by itself.";
}
/* Made again only when something in it changed, and the keyboard stays on its rink. */
let lines = "";
function drawList(list, here) {
  const says = JSON.stringify([here, list]), at = document.activeElement?.closest?.("#rm-lines .rm-line")?.dataset.rink;
  if (says === lines) return;
  lines = says;
  $("rm-lines").replaceChildren(...listOf(list, { here, onRink: openRink }));
  if (at) lineOf(at)?.focus({ preventScroll: true });
}
const lineOf = (id) => [...$("rm-lines").children].find((b) => b.dataset.rink === id);
const myself = () => ({ username: me?.username || "You", colour: me?.avatar_colour, outfit: mine?.outfit, wearing: mine?.wearing });

/* ---------- map or list ---------- */

const wide = matchMedia("(min-width: 1000px)");
wide.addEventListener("change", () => map && draw());
const wantsList = () => {
  try {
    return noPicture || sessionStorage.getItem(VIEW) === "list";
  } catch {
    return noPicture;
  }
};
$("rm-as").addEventListener("click", () => {
  try {
    sessionStorage.setItem(VIEW, wantsList() ? "map" : "list");
  } catch {}
  draw();
  scrollTo(0, 0);
});

/* ---------- Stop, and the status ---------- */

$("rm-end").addEventListener("click", async () => {
  $("rm-end").disabled = true;
  const r = await gameCall("end_presence");
  $("rm-end").disabled = false;
  if (r?.ok) notSharing();
  say(r?.ok ? "You've stopped sharing. Nobody sees you on the map." : "That didn't go through. Try again in a minute.", r?.ok);
  if (r?.ok && [document.body, $("rm-end")].includes(document.activeElement)) $("rm-check").focus({ preventScroll: true });
  await load();
});

/* A word over the button. Good news leaves by itself; a reason something didn't work stays until the next tap. */
let gone = 0;
const say = (t, brief = false) => {
  clearTimeout(gone);
  $("rm-msg").textContent = t;
  if (brief) gone = setTimeout(() => ($("rm-msg").textContent = ""), 7000);
};

/* ---------- check in ---------- */

$("rm-check").addEventListener("click", async () => {
  const b = $("rm-check");
  b.disabled = true;
  say("Finding where you are. Your location is checked once against the rink and never kept.");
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
  set.append(el("legend", null, "Who sees it"));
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
  const line = el("p", "rm-ends", `Ends at ${endsWords(Date.now() + mins * 60000)}. No visit history.`);
  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");
  const go = el("button", "btn rm-big", "Check in");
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
      return (msg.textContent = r?.why || "The check in couldn't be saved just now. Try again in a minute.");
    }
    /* The practice log fills itself in: its rink is this rink (as on the passport). */
    rememberPlace(rink);
    let said, good = true;
    /* Any older "I am here" ends first: one can't be stretched, only ended and started again (the daily limits count). */
    const ended = await gameCall("end_presence"); // always: it may have been started on another device
    if (ended?.ok) notSharing();
    if (who === "me") {
      good = Boolean(ended?.ok);
      said = good ? `Checked in at ${rink.name}, just you. Nobody sees you on the map.` : `Checked in at ${rink.name}, but we couldn't tell if you're still on the map from before.${map?.me ? " Tap Stop to take yourself off." : ""}`;
      unsure = !good;
    } else {
      const p = await gameCall("start_presence", { p_rink: rink.id, p_audience: who, p_status: stSel.value, p_minutes: mins, p_lat: fix?.lat, p_lng: fix?.lng, p_accuracy: fix?.accuracy });
      good = Boolean(p?.ok);
      unsure = !p || Boolean(p.error);
      said = unsure ? `You're checked in at ${rink.name}. The signal went before we heard if sharing started, so friends may see you. This page keeps looking.` : good ? `Checked in at ${rink.name}. ${who === "everyone" ? "Skaters 18 and over who share with everyone" : "Friends you share with"} can see you until ${endsWords(p.until)}.`
        : `You're checked in at ${rink.name}${p?.why === "already" ? "" : ", just you"}. ${SHARE_WHY[p?.why] || "Sharing didn't start. Try again in a minute."}`;
    }
    fix = null;
    dialog.close();
    if (unsure && map) draw();
    say(said, good);
    await load();
    if (map?.me && document.activeElement === document.body) $("rm-mine").focus({ preventScroll: true });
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
  day: "You've shared 3 times today, the most for one day. Try again tomorrow.",
  everyone_off: "Sharing with everyone is switched off for now. You can share with friends.",
  everyone_day: "You've shared with everyone for 4 hours today, the most for one day. You can still share with friends.",
  already: "You're still on the map from before. Tap Stop, then check in again.",
  checkin: "The check in didn't count for sharing. Try again in a minute.",
  off: "The rink map is switched off right now.",
};

/* ---------- tap a rink ---------- */

/* Which rink is open is in the address (#r=kent), so the phone's own Back closes it. */
const openId = () => {
  const id = /^#r=([a-z0-9-]{1,40})$/.exec(location.hash)?.[1];
  return id && rinks.some((r) => r.id === id) ? id : null;
};
let shown = null, ice = null, looks = 0, rows = "", flying = false;
async function openRink(id) {
  if (flying) return; // a second tap on the way down
  if (!wide.matches && !wantsList()) {
    flying = true;
    await picture?.fly(id);
    flying = false;
    if (!map) return;
  }
  if (openId()) history.replaceState(history.state, "", `#r=${id}`);
  else history.pushState({ rink: true }, "", `#r=${id}`);
  draw();
  scrollTo(0, 0);
  (wide.matches ? $("rm-rink-h") : $("rm-title")).focus({ preventScroll: true });
}
function closeRink() {
  if (history.state?.rink) return history.back();
  history.replaceState(null, "", location.pathname);
  moved();
}
/* A rink that's closed leaves nobody's name behind on the page. */
function leaveRink() {
  shown = null;
  ice?.close();
  ice = null;
  rows = "";
  for (const id of ["rm-people", "rm-names"]) $(id).replaceChildren();
}
/* The address changed: open what it says, or fly back up. */
function moved() {
  if (!map) return;
  if (openId()) return draw();
  const was = shown;
  leaveRink();
  draw();
  if (picture?.near()) picture.back(); // opened on an upright tablet, closed on one turned sideways: it comes up all the same
  if (was) wantsList() ? lineOf(was)?.focus({ preventScroll: true }) : spots?.focus(was);
}
addEventListener("popstate", moved);
$("rm-back").addEventListener("click", closeRink);
$("rm-shut").addEventListener("click", closeRink);
$("rm-mine").addEventListener("click", () => map?.me && openRink(map.me.rink));

function drawRink(id) {
  const r = rinksNow().find((x) => x.id === id), mode = mapMode(map), atMine = mode !== "none" && map.me.rink === id;
  if (shown !== id) {
    /* Asked again at the tap, by the same rule (who_is_here): the map's own answer can be a minute old. */
    shown = id;
    ice?.close();
    ice = null;
    if (wide.matches) picture?.go(id, 14);
    if (mode !== "none") lookAgain(id);
    const c = $("rm-ice").cloneNode();
    $("rm-ice").replaceWith(c); // a canvas that has been given back can't be drawn on again
    import("./map/ice.js").then(({ iceView }) => {
      if (shown !== id || !c.isConnected) return; // closed, or closed and opened again, meanwhile
      ice = iceView(c, { color: r.color, onPlace: nameTags });
      $("rm-rink").classList.remove("is-flat");
      drawRink(id);
    }).catch(() => shown === id && $("rm-rink").classList.add("is-flat")); // no picture on this device: just the words
  }
  $("rm-rink-h").textContent = mapName(r.name);
  const words = r.session ? `${r.session.kind} ${r.session.when[0].toLowerCase()}${r.session.when.slice(1)}` : "", count = r.crowd?.short ? `${r.crowd.short} here` : "";
  $("rm-rink-sub").textContent = [words, count].filter(Boolean).join(" · ");
  $("rm-kind").textContent = r.session?.kind || "Nothing more today";
  $("rm-when").textContent = [r.session?.when, count].filter(Boolean).join(" · ");
  $("rm-people").hidden = !r.people.length && !atMine;
  /* The rows are made again only when something about them changed, so a finger or the keyboard isn't thrown off. */
  const list = r.people.map((p) => ({ ...p, since: times?.get(`${id}|${p.username}`) })), says = JSON.stringify([id, atMine && map.me.status, list]);
  if (says !== rows) {
    const at = document.activeElement?.closest?.("#rm-people .rm-who")?.dataset.who;
    $("rm-people").replaceChildren(...(atMine ? [statusRow()] : []), ...list.map((p) => personRow(p, { since: p.since, onPerson: safety })));
    if (at != null) [...$("rm-people").children].find((x) => x.dataset.who === at)?.querySelector("select, button")?.focus({ preventScroll: true });
  }
  rows = says;
  $("rm-none").hidden = r.people.length > 0;
  $("rm-none").textContent = mode === "none" ? "Check in to see your friends here." : mode === "friends" ? "None of the friends you share with are here now." : "Nobody here is sharing with you right now.";
  ice?.show([...(atMine ? [{ id: "You", outfit: dressedAs(mine?.outfit, mine?.wearing) || dressedAs({}, null) || mine?.worn, you: true }] : []),
    ...r.people.filter((p) => p.outfit || p.wearing).map((p) => ({ id: p.username, outfit: dressedAs(p.outfit, p.wearing), status: p.status })).filter((p) => p.outfit)]);
}
async function lookAgain(id) {
  const ask = ++looks;
  const [list, seen] = await Promise.all([gameCall("who_is_here", { p_rink: id }), times ? null : whoCame()]);
  if (ask !== looks || shown !== id || !map) return;
  times = sinces(seen) || times;
  if (Array.isArray(list)) map.people = [...(map.people || []).filter((p) => p?.rink !== id), ...list.map((p) => ({ ...p, rink: id }))];
  await dressed();
  if (ask === looks && shown === id) draw();
}
/* The names over the skaters' heads; the rows under the picture say them to a screen reader. */
function nameTags(at) {
  $("rm-names").replaceChildren(...[...at].map(([name, p]) => {
    const t = el("span", null, name);
    t.style.setProperty("--x", `${p.x.toFixed(1)}px`);
    t.style.setProperty("--y", `${p.y.toFixed(1)}px`);
    return t;
  }));
}
/* You, with what you're working on, to change while you're there. */
function statusRow() {
  const row = el("div", "lk-ln rm-who"), l = el("label", "rm-g"), s = el("select");
  s.append(...STATUSES.map(([v, words]) => Object.assign(el("option", null, words), { value: v })));
  s.value = map.me.status;
  s.addEventListener("change", async () => {
    const r = await gameCall("set_map_status", { p_status: s.value });
    if (!map?.me) return; // it ended meanwhile
    if (r?.ok) map.me.status = s.value, (rows = "");
    else s.value = map.me.status;
    say(r?.ok ? `Status: ${statusWords(s.value)}.` : "That didn't go through. Try again in a minute.", r?.ok);
  });
  l.append(el("b", null, "You"), s);
  row.dataset.who = "";
  row.append(headOf(myself()), l);
  return row;
}
/* The existing Block and Report (0012), on everyone the map shows. */
const safety = (p, opener) => openPersonMenu(p.username, opener, [], { onDone: (what) => {
  /* Blocked: gone from the page at once, whether or not the next look gets through. */
  if (map && what === "block") map.people = (map.people || []).filter((x) => x?.username !== p.username);
  draw();
  if (document.activeElement === document.body) (wide.matches ? $("rm-rink-h") : $("rm-title")).focus({ preventScroll: true });
  load();
} });

/* ---------- start ---------- */

/* Fresh when the phone comes back to the page or finds its signal again, and once a minute while it's on screen (the
   data, not anything that moves). It keeps trying after a miss, so Stop is never lost for good. */
const due = (every = EVERY) => document.visibilityState === "visible" && !over && Date.now() - lastLoad >= every;
const back = () => {
  if (timeUp()) notSharing();
  if (due(unsure ? 10000 : EVERY)) load();
};
document.addEventListener("visibilitychange", back);
addEventListener("online", () => due(5000) && load());
setInterval(() => {
  if (document.querySelector("dialog[open]")) return;
  back();
}, 15000);
/* Back to a page the phone kept whole: asked again, so someone who signed out leaves nothing behind. */
addEventListener("pageshow", (e) => e.persisted && location.reload());
/* Someone else signed in in another tab: one tap here changed the new skater's account (2026-12-26). */
onlyFor("Rink map", () => {});

load();
