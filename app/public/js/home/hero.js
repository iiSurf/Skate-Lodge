/* The top of Home (design/new-look-mix-home.jpg, the owner's yes 2026-12-23, and design/home-pond.jpg, 2026-12-24): your next
   ice as one big time over your pond or a night rink, whichever you picked, with your own skater; while the clock runs, how long you've been on; and with nothing picked, "Find your ice". A tap
   on the time opens what you can do about it: say you're going, get directions, see it in Ice, and how many usually come.
   The words are read from this phone's picks and the public week; nothing new is sent. DOM calls only, never HTML. */

import { fmtTime, fmtRange, kindName } from "../ice.js";
import { pastFor, BANDS } from "../crowd.js";
import { whenWord, dayWord, lasts, greeting, keyOf } from "./logic.js";
import { readClock } from "../skates/store.js";
import { elapsedMin, sinceWords } from "../skates/clock.js";
import { sheet } from "../skates/ui.js";
import { icon, thing } from "../frame/icons.js";
import { gameCall, syncSoon } from "../account/auto.js";
import { wornMedal } from "../account/practice.js";
import { medalPic } from "../team/practice/words.js";
import { stamp } from "../account/stamps.js";
import { signedIn } from "./firstday.js";
import { picturesFor, picturesIn } from "../skill/pictures.js";
import { standOf, standFor } from "../skill/lookbook.js";
import { askOnce } from "../frame/side.js";
import { isBuddy, frameOf, picOf } from "../buddy/list.js";
export { drawFace } from "../skill/pictures.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/* now: { next, rink, today, nowMin, picked, crowd } once the schedules are in; { none } with nothing coming; { failed }. */
let now = null, onPick = () => {}, said = "", fresh = false;
export function heroIs(state, { picked = onPick, first = fresh } = {}) {
  now = state;
  onPick = picked;
  fresh = first;
  drawHero();
}

const big = (text, small) => {
  const p = el("span", "hm-big", text);
  p.dataset.long = String(text.length);
  if (small) p.append(el("small", null, small));
  return p;
};
/* "8:15" and "pm". */
export const bigTime = (t) => {
  const [n, half] = fmtTime(t).split(" ");
  return [n, half.toLowerCase()];
};
/* Minutes on the ice: "42" and "min", then "1:05" and "h". */
export const bigSpan = (min) => (min < 60 ? [String(min), "min"] : [`${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`, "h"]);

/* Said again as the minutes pass; drawn again only when it would say something else, since the card is read out and may hold
   the focus. */
export function drawHero() {
  const clock = readClock(), box = $("hm-next"), hello = $("hm-hello");
  const d = clock || !now ? null : now, word = clock ? "On the ice" : !now ? null : d.next ? whenWord(d.next, d.today, d.nowMin) : fresh ? "Welcome" : greeting(new Date().getHours());
  const mins = clock ? elapsedMin(clock) : 0;
  document.body.dataset.hero = clock ? "ice" : !now ? "wait" : d.next ? "next" : "find";
  if (word && hello.textContent !== word) hello.textContent = word;
  /* Its times too: a session skaters keep has the same key after it's moved (the sweep, 2026-12-25). */
  const early = new Date().getHours() < 15;
  const says = JSON.stringify(clock ? ["clock", clock.startedAt, mins] : !now ? null : [d.next ? [keyOf(d.next), d.next.date, d.next.start, d.next.end, d.next.kind] : early, d.rink?.name, d.today, d.failed, fresh]);
  if (says === said) return;
  said = says;
  const held = box.contains(document.activeElement), put = (...parts) => {
    box.replaceChildren(...parts);
    if (held) box.querySelector("button, a")?.focus({ preventScroll: true });
  };
  if (clock) return put(big(...bigSpan(mins)), sub(`Since ${sinceWords(clock)}`, "Put your phone away"));
  if (!now) return put();
  if (!d.next) {
    const a = el("a", "btn hm-pill"), words = el("span", "hm-big hm-big--words");
    words.append(el("span", null, "Find "), el("span", null, "your ice"));
    a.href = "/";
    a.append(icon("cal"), d.failed ? "Open Ice" : early ? "See today" : "See tonight");
    return put(words, a, ...(d.failed ? [el("span", "hm-sub", "Schedules couldn't load. Your picks are safe.")] : []));
  }
  const b = el("button", "hm-tap"), [t, half] = bigTime(d.next.start), kind = kindName(d.next.kind);
  b.type = "button";
  b.setAttribute("aria-haspopup", "dialog");
  b.setAttribute("aria-label", `Your next ice: ${kind} at ${d.rink.name}, ${dayWord(d.next.date, d.today)}, ${fmtTime(d.next.start)}`);
  b.append(big(t, half), sub([kind, lasts(d.next)].filter(Boolean).join(", "), d.rink.name));
  b.addEventListener("click", () => now?.next && openNext(now, b)); // as it is at the tap, not as it was drawn
  put(b);
}
function sub(first, then) {
  const s = el("span", "hm-sub");
  s.append(el("b", null, first), el("span", null, then));
  return s;
}

/* ---------- what you can do about your next ice ---------- */

/* Stars it, as Ice does: this browser's own picks, or the account's for a session skaters keep. */
async function star(k, on) {
  if (k.startsWith("shared:") && signedIn()) {
    const r = await gameCall("pick_shared", { p_session: k.slice(7), p_on: on }).catch(() => null);
    return Boolean(r) && !r.error && r.ok !== false;
  }
  try {
    const kept = JSON.parse(localStorage.getItem("skatelodge.picks.v1") || "[]"), set = new Set(Array.isArray(kept) ? kept : []);
    on ? set.add(k) : set.delete(k);
    localStorage.setItem("skatelodge.picks.v1", JSON.stringify([...set]));
    stamp("picks");
    syncSoon();
    return true;
  } catch {
    return false;
  }
}
function row(what, words, small, act) {
  const x = el(typeof act === "string" ? "a" : "button", "go-row"), w = el("span", "go-words");
  if (typeof act === "string") x.href = act;
  else (x.type = "button"), x.addEventListener("click", act);
  w.append(el("b", null, words), ...(small ? [el("small", null, small)] : []));
  x.append(thing(what), w);
  return x;
}
function openNext(d, opener) {
  const { next, rink, today, crowd } = d, k = keyOf(next), usual = BANDS[pastFor(crowd, next.rinkId, next.date, next.start)?.rows?.[0]?.band];
  const day = dayWord(next.date, today), s = sheet(kindName(next.kind), `${rink.name}. ${day}, ${fmtRange(next.start, next.end)}`), list = el("div", "go-list"), note = el("p", "sg-sub");
  s.d.classList.add("go-dlg");
  note.setAttribute("role", "status");
  let on = d.picked, changed = false;
  const going = row("star", "", "", async () => {
    going.disabled = true;
    const ok = await star(k, !on);
    if (ok) (on = !on), (changed = true);
    note.textContent = ok ? "" : "That didn't save. Check your connection and try again.";
    going.disabled = false;
    say();
    going.focus({ preventScroll: true });
  });
  const say = () => {
    going.querySelector("b").textContent = on ? "You're going" : "I'm going";
    going.setAttribute("aria-pressed", String(on));
  };
  say();
  list.append(going);
  if (rink.address) {
    const a = row("map", "Directions", "In Maps", "https://maps.apple.com/?daddr=" + encodeURIComponent(rink.address));
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    list.append(a);
  }
  list.append(row("ice", "See it in Ice", usual ? `Last time: ${usual.say}` : null, "/"));
  s.in_.append(list, note);
  s.d.addEventListener("close", () => {
    if (changed) onPick(k, on);
    (opener.isConnected ? opener : $("hm-next").querySelector("button, a"))?.focus({ preventScroll: true });
  });
  s.d.showModal();
}

/* ---------- your skater, on your pond or on the night rink ---------- */

/* Facing you, so their hair and makeup show (the owner, 2026-12-24): in the stand picked on the pond; with none picked,
   waving on the pond and hands on hips on the rink, and arms up on a day you've saved a session (not with
   a stuffed animal, which would cover the clock: that they hold in one arm, waving). */
export const TOP_KEY = "skatelodge.hometop.v1";
export const topNow = () => (document.documentElement.dataset.top === "rink" ? "rink" : "pond");
export const standNow = (outfit, where, skated) => (skated && !outfit?.look?.stand && !outfit?.toy ? "cheer" : standOf(outfit, where));
let shown = "", standing = Promise.resolve(), asked = null;
/* A practice medal they chose to wear (0102), at their chest. Only on this device, for them to see. */
function putMedal() {
  const i = $("hm-medal"), m = wornMedal();
  if (!i) return;
  i.hidden = !m;
  i.style.backgroundImage = m ? `url("${medalPic(m.term, m.medal)}")` : "";
}
export async function showSkater(outfit, skated) {
  putMedal();
  const box = $("hm-you"), top = topNow(), stand = standNow(outfit, top, skated), id = `${top}-${stand}`, key = `${id}|${JSON.stringify(outfit)}`;
  if (!box || shown === key) return;
  shown = key;
  stopGlide();
  asked = { outfit, stand };
  await (standing = stood(box, stand, outfit?.toy, (pair) => picturesFor(pair.map((img) => ({ img, id })), outfit)));
}

/* ---------- their blade buddy, and the two of them skating ---------- */

/* What they picked on Trophies, from the account. Signed out, or with none picked, nobody's there. */
let extras = null;
export async function showBuddy({ fresh = false } = {}) {
  const x = await (fresh ? gameCall("my_extras") : askOnce("extras", () => gameCall("my_extras"))).catch(() => null), box = $("hm-bud"), id = x?.ok && isBuddy(x.buddy) ? x.buddy : null;
  extras = x?.ok ? { pal: id, trail: x.trail, move: x.move } : {};
  box.hidden = !id;
  if (!id) return;
  const [k, g] = frameOf(id);
  box.style.setProperty("--k", k);
  box.style.setProperty("--g", g);
  for (const i of box.querySelectorAll("img")) i.src = picOf(id);
}
/* Once Home has nothing else to do, they glide about with you for half a minute, once, and rest where the still picture
   stands (home/lap.js, the owner, 2026-12-24). Never with Reduce Motion, on a device saving data or short of memory, or
   while you're on the ice: then the still picture is all there is. */
let stop = null, turn = 0;
function stopGlide() {
  turn += 1;
  stop?.();
  stop = null;
  document.querySelector(".hm-pond")?.classList.remove("is-gliding");
}
const mayGlide = () => !matchMedia("(prefers-reduced-motion: reduce)").matches && !navigator.connection?.saveData && !(navigator.deviceMemory < 3) && !readClock();
export async function glide() {
  await Promise.all([standing.catch(() => {}), extras || showBuddy().catch(() => {})]);
  if (!asked || !mayGlide() || stop) return;
  const mine = (turn += 1), box = document.querySelector(".hm-pond"), { skate } = await import("./lap.js");
  if (mine !== turn) return;
  const end = await skate(box, { rink: topNow() === "rink", aside: document.body.dataset.hero === "find", wide: matchMedia("(min-width: 600px)").matches, ...asked, ...extras, on: (is) => mine === turn && box.classList.toggle("is-gliding", is) });
  if (mine === turn) stop = end;
  else end();
}
/* A friend who is online, beside you on the pond: a wide window has the room. null takes them off. */
let beside = "";
export async function showPal(outfit, name = "") {
  const box = $("hm-pal"), stand = standFor(name, outfit), key = outfit ? `${stand}|${JSON.stringify(outfit)}` : "";
  if (!box || beside === key) return;
  beside = key;
  await stood(box, stand, outfit?.toy, (pair) => outfit && picturesIn("beside", pair.map((img) => ({ img, id: `pond-${stand}`, outfit }))));
}
function stood(box, stand, toy, draw) {
  const pair = [...box.querySelectorAll("img")];
  for (const i of pair) i.classList.remove("is-in");
  box.dataset.stand = stand;
  toy ? (box.dataset.toy = toy) : delete box.dataset.toy; // up over the head, the picture is taller (css/rink.css)
  return draw(pair);
}

/* The little switch on the ice (design/home-pond.jpg): the other top, kept with the account's settings. */
export function flips(then) {
  const b = $("hm-flip"), say = () => b.setAttribute("aria-label", topNow() === "rink" ? "Show your pond" : "Show the night rink");
  say();
  b.addEventListener("click", () => {
    const to = topNow() === "rink" ? "pond" : "rink";
    keepTop(to);
    putTop(to);
    say();
    then();
    glide().catch(() => {});
  });
  return () => (putTop(readTop()), say(), then());
}
const putTop = (to) => (to === "rink" ? (document.documentElement.dataset.top = "rink") : delete document.documentElement.dataset.top);
const readTop = () => {
  try {
    return localStorage.getItem(TOP_KEY) === "rink" ? "rink" : "pond";
  } catch {
    return "pond";
  }
};
function keepTop(to) {
  try {
    localStorage.setItem(TOP_KEY, to);
    stamp("settings");
    syncSoon();
  } catch {
    /* for this visit only */
  }
}
