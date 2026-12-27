/* Your skates (the owner, 2026-12-09; the plan in LOG.md, "Yes, build it"): pairs of skates, each with its own blades and
   sharpening limit, the sharpenings, and every pair of boots. Pure, with no page or storage in it, so it can be tested.

   Time is counted from the practice log, never kept as a running number: the time on a pair's blades is what was on them
   when they were set up or last sharpened, plus every session skated on that pair since. Editing or deleting a session
   corrects it, and two phones can't count one session twice. A session counts after a moment (a "cut": a set-up, a
   sharpening, new boots) when it was skated on a later day, or on that day and saved after it. */

import { firstSavedAt } from "../practice/log.js";

export const SKATES_KEY = "skatelodge.skates.v1";
export const KINDS = ["classic", "frame"];
export const KIND_NAMES = { classic: "Classic", frame: "Carbon frame" };
export const KIND_WORDS = { classic: "All steel, with one window under the sole plate.", frame: "A steel runner held in a gray frame, open at the heel." };
/* The hollow, in inches, as shops write it. Optional. */
export const HOLLOWS = ["3/8", "7/16", "1/2", "9/16", "5/8", "11/16", "3/4", "7/8", "1"];
export const COLORS = ["white", "black", "tan", "navy", "lilac", "teal"];
export const COLOR_NAMES = { white: "White", black: "Black", tan: "Tan", navy: "Navy", lilac: "Lilac", teal: "Teal" };
/* Most skaters sharpen every 20 to 35 hours (the owner); any whole hour from 10 to 60 can be set. */
export const LIMIT_HOURS = [15, 20, 25, 30, 35];
export const MAX = {
  pairs: 10, boots: 60, sharpenings: 300, name: 40, shop: 60, bladeMin: 100 * 60, bootMin: 5000 * 60,
  /* Boot work and notes on fit (0037): each list has a limit a pair and in all, and a note a length. */
  work: 60, workPerPair: 20, notes: 100, notesPerPair: 30, note: 280,
};
/* Boot work: what was done, and to which boot. */
export const WORK_KINDS = ["heat", "punch"];
export const WORK_NAMES = { heat: "Heat molded", punch: "Punched out" };
export const SIDES = ["both", "left", "right"];
export const SIDE_NAMES = { both: "Both boots", left: "Left boot", right: "Right boot" };
/* "Getting dull" from 70% of the limit. */
export const DULL_AT = 0.7;
/* Remind me later asks again after 3 more hours on the ice. */
export const REMIND_AFTER_MIN = 180;

const str = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "");
const int = (v, lo, hi, dflt) => (Number.isFinite(+v) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, Math.round(+v))) : dflt);
const isId = (v) => typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v);
const isDay = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(v + "T12:00:00Z");
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v && v >= "2000-01-02" && v <= "2099-12-31";
};
const isStamp = (v) => typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v)) && Date.parse(v) >= Date.UTC(2000, 0, 1) && Date.parse(v) <= Date.UTC(2100, 0, 1);
const stamp = (v) => new Date(Date.parse(v)).toISOString();

export const emptySkates = () => ({ schema: 1, current: "", pairs: [], boots: [], sharpenings: [], work: [], notes: [] });

/* Typed text cut to a number of characters as the account counts them (code points), never cutting an emoji in half.
   Line breaks and tabs become one space; other control characters are dropped. */
export function shortText(v, max) {
  if (typeof v !== "string") return "";
  const one = v.replace(/[\t\n\r\u2028\u2029]+/g, " ").replace(/[\u0000-\u001f\u007f-\u009f]/g, "").replace(/ {2,}/g, " ").trim();
  return Array.from(one).slice(0, max).join("").trim();
}


/* A moment the count starts from: when (an ISO time) and the day it was on this phone (YYYY-MM-DD). */
export function cut(at, day) {
  return isStamp(at) && isDay(day) ? { at: stamp(at), day } : null;
}
const cleanCut = (c) => (c && typeof c === "object" ? cut(c.at, c.day) : null);

function cleanPair(p) {
  if (!p || typeof p !== "object" || !isId(p.id) || !KINDS.includes(p.kind)) return null;
  const since = cleanCut(p.since);
  if (!since) return null;
  return {
    id: p.id, kind: p.kind, blades: str(p.blades, MAX.name),
    limitMin: int(p.limitMin, 600, 3600, 1500), since, startMin: int(p.startMin, 0, MAX.bladeMin, 0),
    /* The cut whose full blade was already shown, and when to ask again after Remind me later (minutes on the blades). */
    alerted: isStamp(p.alerted) ? stamp(p.alerted) : "", remindAt: int(p.remindAt, 0, MAX.bladeMin + 600, 0),
  };
}

function cleanBoot(b) {
  if (!b || typeof b !== "object" || !isId(b.id) || !isId(b.pairId)) return null;
  const since = cleanCut(b.since);
  if (!since) return null;
  const until = cleanCut(b.until);
  return {
    id: b.id, pairId: b.pairId, name: str(b.name, MAX.name), color: COLORS.includes(b.color) ? b.color : "white",
    since, until: until && until.at >= since.at ? until : null, startMin: int(b.startMin, 0, MAX.bootMin, 0),
    from: typeof b.from === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(b.from) && b.from >= "1990-01" && b.from <= since.day.slice(0, 7) ? b.from : since.day.slice(0, 7),
  };
}

function cleanSharpening(s) {
  if (!s || typeof s !== "object" || !isId(s.id) || !isId(s.pairId)) return null;
  const at = cut(s.at, s.day);
  if (!at) return null;
  return { id: s.id, pairId: s.pairId, at: at.at, day: at.day, min: int(s.min, 0, MAX.bladeMin, 0), shop: str(s.shop, MAX.shop), hollow: HOLLOWS.includes(s.hollow) ? s.hollow : "" };
}

/* Heat-molded or punched out, on a pair and the boots on it then ("" for none), on a day, by someone (optional). */
function cleanWork(w) {
  if (!w || typeof w !== "object" || !isId(w.id) || !isId(w.pairId) || !(w.bootId === "" || isId(w.bootId))) return null;
  if (!WORK_KINDS.includes(w.kind) || !SIDES.includes(w.side) || !isDay(w.day) || !isStamp(w.at)) return null;
  return { id: w.id, pairId: w.pairId, bootId: w.bootId, kind: w.kind, side: w.side, day: w.day, who: shortText(w.who, MAX.shop), at: stamp(w.at) };
}

/* A note on fit: never empty, at most 280 characters; the day it was written and when it was last changed. */
function cleanNote(n) {
  if (!n || typeof n !== "object" || !isId(n.id) || !isId(n.pairId) || !(n.bootId === "" || isId(n.bootId))) return null;
  const text = shortText(n.text, MAX.note);
  if (!text || !isDay(n.day) || !isStamp(n.at)) return null;
  return { id: n.id, pairId: n.pairId, bootId: n.bootId, day: n.day, text, at: stamp(n.at) };
}

/* Keeps at most per items of each pair, the first ones met. */
const perPair = (list, per) => {
  const seen = new Map();
  return list.filter((x) => {
    const n = (seen.get(x.pairId) || 0) + 1;
    seen.set(x.pairId, n);
    return n <= per;
  });
};

/* Everything read back, from the phone or the account, goes through here first. Unknown fields are dropped. Boots and
   sharpenings of a pair that is gone are kept (they are history); each pair keeps one pair of boots on it. */
export function cleanSkates(raw) {
  const out = emptySkates();
  if (!raw || typeof raw !== "object" || raw.schema !== 1) return out;
  const ids = new Set();
  const take = (list, clean, max) => {
    const kept = [];
    for (const x of (Array.isArray(list) ? list : []).map(clean)) {
      if (!x || ids.has(x.id) || kept.length >= max) continue;
      ids.add(x.id);
      kept.push(x);
    }
    return kept;
  };
  out.pairs = take(raw.pairs, cleanPair, MAX.pairs);
  const onPair = new Set();
  out.boots = take(raw.boots, cleanBoot, MAX.boots).map((b) => {
    /* A second pair of boots on the same pair, or boots on a pair that's gone, have come off. */
    if (b.until) return b;
    if (!out.pairs.some((p) => p.id === b.pairId) || onPair.has(b.pairId)) return { ...b, until: b.since };
    onPair.add(b.pairId);
    return b;
  });
  out.sharpenings = take(raw.sharpenings, cleanSharpening, MAX.sharpenings).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  out.work = perPair(take(raw.work, cleanWork, MAX.work), MAX.workPerPair);
  out.notes = perPair(take(raw.notes, cleanNote, MAX.notes), MAX.notesPerPair);
  out.current = out.pairs.some((p) => p.id === raw.current) ? raw.current : out.pairs[0]?.id || "";
  return out;
}

/* ---------- counting ---------- */

/* Whether a session counts after a cut: skated on a later day, or on that day and over after it. The clock's own end when it
   has one: saving an old session again made its ice count on the fresh blades too (sweep 4, 2026-12-25). Without one,
   when it was first saved, never when it was last changed (the sweep, 2026-12-25; blade_minutes, 0085, does the same). */
export function after(session, c) {
  if (!c) return true;
  return session.date > c.day || (session.date === c.day && String(session.endedAt || firstSavedAt(session)) > c.at);
}

/* Where a pair's blade count starts: its last sharpening, or its set-up (with the time already on them then). */
export function bladeCut(skates, pair) {
  const last = skates.sharpenings.filter((s) => s.pairId === pair.id && s.at >= pair.since.at).at(-1);
  return last ? { at: last.at, day: last.day, base: 0, sharpened: last } : { ...pair.since, base: pair.startMin, sharpened: null };
}

const onPair = (sessions, pairId) => (sessions || []).filter((s) => s && s.skates === pairId && s.minutes > 0);

/* Minutes on a pair's blades now. */
export function bladeMinutes(skates, pair, sessions) {
  const c = bladeCut(skates, pair);
  return c.base + onPair(sessions, pair.id).filter((s) => after(s, c)).reduce((n, s) => n + s.minutes, 0);
}

/* Minutes in a pair of boots: what was in them when counting began, plus sessions on their pair while they were on it. */
export function bootMinutes(boot, sessions) {
  return boot.startMin + onPair(sessions, boot.pairId).filter((s) => after(s, boot.since) && (!boot.until || !after(s, boot.until))).reduce((n, s) => n + s.minutes, 0);
}

/* "sharp", "dull" (from 70% of the limit) or "due" (at the limit). */
export function bladeState(min, limitMin) {
  if (min >= limitMin) return "due";
  return min >= limitMin * DULL_AT ? "dull" : "sharp";
}
export const STATE_WORDS = { sharp: "Sharp", dull: "Getting dull", due: "Time to sharpen" };

/* How full the blade is drawn: 0 to 100, whole percents. */
export const fillPercent = (min, limitMin) => Math.max(0, Math.min(100, Math.floor((100 * min) / Math.max(1, limitMin))));

/* Always hours and two-digit minutes, so the number keeps its shape as it changes (the After skating sheet's − and +
   showed "0 h 00 m" and then "10 m", found on the iPhone simulator, 2026-12-13): "11 h 32 m", "1 h 05 m", "0 h 45 m",
   "0 h 00 m". The one helper for Home, the After skating sheet and My skates. */
export function hm(min) {
  const m = Math.max(0, Math.round(min || 0));
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m`;
}
/* The hours and minutes as two numbers, for the big counter. */
export const hmParts = (min) => ({ h: Math.floor(Math.max(0, Math.round(min || 0)) / 60), m: Math.max(0, Math.round(min || 0)) % 60 });

/* The pair you skate in, or null. */
export const currentPair = (skates) => skates.pairs.find((p) => p.id === skates.current) || null;
/* The boots on a pair now. */
export const bootsOn = (skates, pairId) => skates.boots.find((b) => b.pairId === pairId && !b.until) || null;

/* Everything Home and My skates show for one pair. */
export function pairView(skates, pair, sessions) {
  const min = bladeMinutes(skates, pair, sessions);
  const state = bladeState(min, pair.limitMin);
  const c = bladeCut(skates, pair);
  return {
    pair, min, state, pct: fillPercent(min, pair.limitMin), left: Math.max(0, pair.limitMin - min), over: Math.max(0, min - pair.limitMin),
    cut: c, boots: bootsOn(skates, pair.id), alert: shouldAlert(pair, min, c),
  };
}

/* The full-blade alert shows once per sharpening, and again after Remind me later's 3 more hours. */
export function shouldAlert(pair, min, c) {
  if (min < pair.limitMin) return false;
  if (pair.alerted !== c.at) return true;
  return pair.remindAt > 0 && min >= pair.remindAt;
}

/* The average time on the blades at each sharpening, in minutes, or null with none. */
export function averageAtSharpening(skates, pairId = null) {
  const list = skates.sharpenings.filter((s) => (!pairId || s.pairId === pairId) && s.min > 0);
  return list.length ? Math.round(list.reduce((n, s) => n + s.min, 0) / list.length) : null;
}

/* Every pair of boots, the ones on a pair first, then the rest, newest first, each with its minutes; and the total. */
export function bootShelf(skates, sessions) {
  const rows = skates.boots.map((b) => ({ boot: b, min: bootMinutes(b, sessions), on: !b.until, pair: skates.pairs.find((p) => p.id === b.pairId) || null }));
  rows.sort((a, b) => (a.on !== b.on ? (a.on ? -1 : 1) : a.boot.since.at < b.boot.since.at ? 1 : -1));
  return { rows, total: rows.reduce((n, r) => n + r.min, 0) };
}

/* ---------- changes: each returns new skates, cleaned ---------- */

const day = (now) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const nowCut = (now) => ({ at: new Date(now).toISOString(), day: day(now) });
/* Today on this phone, YYYY-MM-DD. */
export const dayOf = (now = Date.now()) => day(now);
const make = (s) => cleanSkates(s);

/* A new pair: the blades (kind, name, minutes on them now, the limit) and the boots (name, colour, minutes in them so far).
   The first pair, or one asked for, becomes the pair you skate in. */
export function addPair(skates, { id, bootId, kind, blades = "", bladeMin = 0, limitHours = 25, boots = "", bootMin = 0, color = "white", from = "", current = false }, now = Date.now()) {
  if (skates.pairs.length >= MAX.pairs) return skates;
  const since = nowCut(now);
  const pair = { id, kind, blades, limitMin: int(limitHours, 10, 60, 25) * 60, since, startMin: bladeMin, alerted: "", remindAt: 0 };
  const boot = { id: bootId, pairId: id, name: boots, color, since, until: null, startMin: bootMin, from };
  return make({ ...skates, pairs: [...skates.pairs, pair], boots: [...skates.boots, boot], current: current || !skates.pairs.length ? id : skates.current });
}

/* Change a pair's blades or limit in place (a mistake fixed, not new blades): kind, name, limit, or the time on them at
   set-up. min: the minutes on them now. With a new limit above that, the full-blade alert comes again when they reach it
   (the sweep, 2026-12-25). */
export function editPair(skates, pairId, change, min = null) {
  return make({ ...skates, pairs: skates.pairs.map((p) => {
    if (p.id !== pairId) return p;
    const next = { ...p, ...change, id: p.id, since: p.since };
    return min !== null && next.limitMin !== p.limitMin && min < next.limitMin ? { ...next, alerted: "", remindAt: 0 } : next;
  }) });
}

export const setCurrent = (skates, pairId) => make({ ...skates, current: pairId });

/* I got them sharpened: the count starts again from 0, and the sharpening is kept with the time that was on them. */
export function sharpen(skates, pairId, { id, min, shop = "", hollow = "" }, now = Date.now()) {
  const pair = skates.pairs.find((p) => p.id === pairId);
  if (!pair) return skates;
  const c = nowCut(now);
  const keep = skates.sharpenings.length >= MAX.sharpenings ? skates.sharpenings.slice(1) : skates.sharpenings;
  return make({ ...skates, sharpenings: [...keep, { id, pairId, at: c.at, day: c.day, min, shop, hollow }], pairs: skates.pairs.map((p) => (p.id === pairId ? { ...p, alerted: "", remindAt: 0 } : p)) });
}

/* Take back a sharpening logged by mistake: the count goes back to what it was. */
export const removeSharpening = (skates, id) => make({ ...skates, sharpenings: skates.sharpenings.filter((s) => s.id !== id) });

/* New blades on a pair: a new kind and name, counting from the minutes on them (0 for new ones). */
export function newBlades(skates, pairId, { kind, blades = "", bladeMin = 0 }, now = Date.now()) {
  return make({ ...skates, pairs: skates.pairs.map((p) => (p.id === pairId ? { ...p, kind, blades, since: nowCut(now), startMin: bladeMin, alerted: "", remindAt: 0 } : p)) });
}

/* New boots on a pair: the boots on it now move down the shelf, and the new ones start at the minutes given (0 for new). */
export function newBoots(skates, pairId, { id, name = "", color = "white", bootMin = 0 }, now = Date.now()) {
  if (!skates.pairs.some((p) => p.id === pairId)) return skates;
  const c = nowCut(now);
  const boots = skates.boots.map((b) => (b.pairId === pairId && !b.until ? { ...b, until: c } : b));
  const kept = boots.length >= MAX.boots ? boots.slice(1) : boots;
  return make({ ...skates, boots: [...kept, { id, pairId, name, color, since: c, until: null, startMin: bootMin, from: "" }] });
}

export const editBoot = (skates, bootId, change) => make({ ...skates, boots: skates.boots.map((b) => (b.id === bootId ? { ...b, ...change, id: b.id, pairId: b.pairId, since: b.since, until: b.until } : b)) });

/* A pair given up: its boots come off and stay on the shelf, its sharpenings stay in the history. */
export function removePair(skates, pairId, now = Date.now()) {
  const c = nowCut(now);
  return make({ ...skates, pairs: skates.pairs.filter((p) => p.id !== pairId), boots: skates.boots.map((b) => (b.pairId === pairId && !b.until ? { ...b, until: c } : b)), current: skates.current === pairId ? "" : skates.current });
}

/* A session made shorter or deleted: a pair that isn't full after all gets its alert back for when it is, and a "Remind me
   later" counted from the longer time is counted from the real one (2026-12-26). The same skates when nothing changes. */
export function settleAlerts(skates, sessions) {
  let moved = false;
  const pairs = skates.pairs.map((p) => {
    const min = bladeMinutes(skates, p, sessions);
    if (p.alerted && min < p.limitMin) return (moved = true), { ...p, alerted: "", remindAt: 0 };
    if (p.remindAt > min + REMIND_AFTER_MIN) return (moved = true), { ...p, remindAt: min + REMIND_AFTER_MIN };
    return p;
  });
  return moved ? make({ ...skates, pairs }) : skates;
}

/* The full-blade alert was seen (closed, or a button tapped): it won't show again for this sharpening. Remind me later:
   again after 3 more hours on the ice. */
export function alertSeen(skates, pairId, { later = false, min = 0 } = {}) {
  return make({
    ...skates,
    pairs: skates.pairs.map((p) => (p.id === pairId ? { ...p, alerted: bladeCut(skates, p).at, remindAt: later ? min + REMIND_AFTER_MIN : 0 } : p)),
  });
}

/* ---------- boot work and notes on fit (the skate bench, 0037) ---------- */

/* Newest first: the later day, then the later change. */
const newest = (a, b) => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : a.at < b.at ? 1 : a.at > b.at ? -1 : 0);
export const workNewest = (skates, pairId = null) => skates.work.filter((w) => !pairId || w.pairId === pairId).sort(newest);
export const notesNewest = (skates, pairId = null) => skates.notes.filter((n) => !pairId || n.pairId === pairId).sort(newest);

/* Heat-molded or punched out, on a day up to today, for the boots on that pair now. Unchanged when the pair is gone,
   the day is odd or later than today, or the pair's or the whole list is full. */
export function addWork(skates, pairId, { id, kind, side = "both", day, who = "" }, now = Date.now()) {
  if (!skates.pairs.some((p) => p.id === pairId) || !isDay(day) || day > dayOf(now)) return skates;
  if (skates.work.length >= MAX.work || skates.work.filter((w) => w.pairId === pairId).length >= MAX.workPerPair) return skates;
  const w = { id, pairId, bootId: bootsOn(skates, pairId)?.id || "", kind, side, day, who: shortText(who, MAX.shop), at: new Date(now).toISOString() };
  return make({ ...skates, work: [...skates.work, w] });
}
export const removeWork = (skates, id) => make({ ...skates, work: skates.work.filter((w) => w.id !== id) });

/* A note on fit for a pair (and the boots on it now), dated today. Unchanged when empty or full. */
export function addNote(skates, pairId, { id, text }, now = Date.now()) {
  const t = shortText(text, MAX.note);
  if (!t || !skates.pairs.some((p) => p.id === pairId)) return skates;
  if (skates.notes.length >= MAX.notes || skates.notes.filter((n) => n.pairId === pairId).length >= MAX.notesPerPair) return skates;
  return make({ ...skates, notes: [...skates.notes, { id, pairId, bootId: bootsOn(skates, pairId)?.id || "", day: dayOf(now), text: t, at: new Date(now).toISOString() }] });
}
/* A note changed keeps its day; emptied, it is left as it was (delete is its own button). */
export function editNote(skates, id, text, now = Date.now()) {
  const t = shortText(text, MAX.note);
  if (!t) return skates;
  return make({ ...skates, notes: skates.notes.map((n) => (n.id === id ? { ...n, text: t, at: new Date(now).toISOString() } : n)) });
}
export const removeNote = (skates, id) => make({ ...skates, notes: skates.notes.filter((n) => n.id !== id) });

/* Whether a pair has room for one more of each. */
export const workRoom = (skates, pairId) => skates.work.length < MAX.work && skates.work.filter((w) => w.pairId === pairId).length < MAX.workPerPair;
export const noteRoom = (skates, pairId) => skates.notes.length < MAX.notes && skates.notes.filter((n) => n.pairId === pairId).length < MAX.notesPerPair;
