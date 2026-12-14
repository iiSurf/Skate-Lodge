/* Aches and rest (ROADMAP, decided): a sore spot noted after a session with two taps, a word when the same spot keeps
   coming up, and rest days planned ahead. Saved to the skater's account when signed in (0038, account/records.js; the
   owner, 2026-12-12), with this phone's copy (localStorage) for when there is no signal. Health details: only the
   skater reads them, never a coach, friend or club. Fixed choices only, cleaned every time they are read. Pure, so it
   can be tested. */

export const ACHES_KEY = "skatelodge.aches.v1";
export const SPOTS = [["ankle", "Ankle"], ["foot", "Foot or heel"], ["shin", "Shin"], ["knee", "Knee"], ["hip", "Hip"], ["back", "Lower back"], ["other", "Somewhere else"]];
export const SIDES = [["left", "Left"], ["right", "Right"], ["both", "Both"]];
export const MAX_ACHES = 500, MAX_REST = 200, REPEAT = 3, WINDOW = 14;
const SPOT = new Map(SPOTS), SIDE = new Map(SIDES);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/* A practice session's id, as the account takes it beside a sore spot or on a journal page (0039). */
export const SESSION_ID = /^[A-Za-z0-9_.:-]{1,80}$/;

export const emptyAches = () => ({ schema: 1, aches: [], rest: [] });

function realDay(d) {
  if (typeof d !== "string" || !DAY.test(d) || d < "2000-01-02" || d > "2099-12-31") return false; // as the account (skate_day_ok)
  const t = new Date(d + "T12:00:00");
  return !Number.isNaN(t.getTime()) && isoDay(t) === d;
}
export function isoDay(t) {
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
export function addDays(d, n) {
  const t = new Date(d + "T12:00:00");
  t.setDate(t.getDate() + n);
  return isoDay(t);
}

/* Whatever was stored (or damaged), as a clean record: known spots and sides, real days, newest kept within the limits. */
export function cleanAches(raw) {
  const out = emptyAches();
  if (!raw || typeof raw !== "object") return out;
  const aches = Array.isArray(raw.aches) ? raw.aches : [];
  out.aches = aches
    .filter((a) => a && realDay(a.date) && SPOT.has(a.spot) && SIDE.has(a.side))
    /* The session it was noted after, when there is one (0039): the id in the phone's own letters, nothing else. */
    .map((a) => ({ date: a.date, spot: a.spot, side: a.side, ...(typeof a.session === "string" && SESSION_ID.test(a.session) ? { session: a.session } : {}) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-MAX_ACHES);
  out.rest = [...new Set((Array.isArray(raw.rest) ? raw.rest : []).filter(realDay))].sort().slice(-MAX_REST);
  return out;
}

export function addAche(data, { date, spot, side, session }) {
  return cleanAches({ ...data, aches: [...data.aches, { date, spot, side, session }] });
}
export function removeAche(data, i) {
  return cleanAches({ ...data, aches: data.aches.filter((_, k) => k !== i) });
}
export function toggleRest(data, day) {
  const on = data.rest.includes(day);
  return cleanAches({ ...data, rest: on ? data.rest.filter((d) => d !== day) : [...data.rest, day] });
}

export const spotName = (s) => SPOT.get(s) || s;
export function acheWords(a) {
  const spot = spotName(a.spot).toLowerCase();
  return a.side === "both" ? `${spot}, both sides` : `${a.side} ${spot}`;
}

/* Spots noted REPEAT or more times in the last WINDOW days (today included), most first. Sides count together. */
export function repeated(data, today) {
  const from = addDays(today, -(WINDOW - 1));
  const n = new Map();
  for (const a of data.aches) if (a.date >= from && a.date <= today) n.set(a.spot, (n.get(a.spot) || 0) + 1);
  return [...n].filter(([, c]) => c >= REPEAT).sort((a, b) => b[1] - a[1]).map(([spot, count]) => ({ spot, count }));
}
export function repeatWords({ spot, count }) {
  const where = spot === "other" ? "A sore spot" : `Your ${spotName(spot).toLowerCase()}`;
  return `${where} has come up ${count} times in the last ${WINDOW} days. Worth showing your coach, and a doctor if it keeps hurting.`;
}

/* This week, Monday to Sunday: days skated (from the log's session dates) and rest days planned. A planned rest is a
   day kept, never a day missed. */
export function weekLine(data, sessionDates, today) {
  const t = new Date(today + "T12:00:00");
  const monday = addDays(today, -((t.getDay() + 6) % 7)), sunday = addDays(monday, 6);
  const inWeek = (d) => d >= monday && d <= sunday;
  const skated = new Set(sessionDates.filter(inWeek));
  const rest = data.rest.filter((d) => inWeek(d) && !skated.has(d)).length;
  const s = skated.size;
  return `This week: ${s} ${s === 1 ? "day" : "days"} skated, ${rest} rest ${rest === 1 ? "day" : "days"} planned. A planned rest keeps your week whole.`;
}

/* The days a rest can be planned for: today and the next 6. */
export function restChoices(today) {
  return Array.from({ length: 7 }, (_, k) => addDays(today, k));
}

const cell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function achesCSV(data) {
  const body = [...data.aches.map((a) => [a.date, "sore", spotName(a.spot), a.side]), ...data.rest.map((d) => [d, "planned rest", "", ""])];
  body.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return [["date", "what", "spot", "side"], ...body].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
