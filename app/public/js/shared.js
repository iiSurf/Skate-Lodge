/* Sessions skaters keep (phase 5, "when the ice moves"; the owner approved design/ice-moves.html, 2026-12-02).
   Pure logic for the week page, with no page code, so it can be tested. The database (0017_ice_moves.sql) checks every
   change again: these lists only decide what the page offers. Never a name anywhere: a change says where it came from
   ("confirmed by 2 skaters", "by a coach"), never who. */

import { addDays, fmtDate } from "./util.js";
import { kindName, fmtRange, toMin, fromMin } from "./ice.js";

/* The reasons a skater may give, from the database's fixed list. */
export const NOTES = [
  ["moved", "Moved"],
  ["holiday", "Holiday hours"],
  ["cancelled", "Cancelled this week"],
];
export const noteName = (id) => (NOTES.find((n) => n[0] === id) || [null, ""])[1];

/* The key of a shared session in My picks. Calendar sessions keep their old keys (rink|date|start|end|kind). */
export const sharedKey = (id) => `shared:${id}`;
export const isSharedKey = (k) => typeof k === "string" && /^shared:[0-9a-f-]{36}$/i.test(k);

/* My picks as kept on the phone. A calendar pick ("rink|date|start|end|kind") whose day has passed is dropped, and the
   newest 500 are kept: before, past picks stayed for good, were counted in "My picks", and once 500 had built up the
   oldest were kept and every new pick was lost on the next visit (bug hunt, 2026-12-04). A shared pick has no date in its
   key, so it stays until it moves up to the account or the skater unpicks it. */
export function keptPicks(list, today, max = 500) {
  const ok = (Array.isArray(list) ? list : []).filter((k) => typeof k === "string" && k.length <= 200);
  const live = ok.filter((k) => isSharedKey(k) || !(String(k.split("|")[1] || "") < today));
  return [...new Set(live)].slice(-max);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/* One row of shared_week, made into the week page's shape. Anything malformed gives null and is left out. */
export function fromShared(r) {
  if (!r || !UUID.test(r.id) || typeof r.rink !== "string" || !DAY.test(r.date) || !TIME.test(r.start) || !TIME.test(r.end)) return null;
  /* "was" keeps whether the session was cancelled before this change: a cancelled session put back on is a "move" to the
     same times, and read as "Moved from 6:00–7:00 pm" to 6:00–7:00 pm (bug hunt, 2026-12-04). */
  const was = r.was && DAY.test(r.was.day) && TIME.test(r.was.start) && TIME.test(r.was.end) ? { date: r.was.day, start: r.was.start, end: r.was.end, cancelled: r.was.cancelled === true } : null;
  return {
    shared: r.id,
    rinkId: r.rink,
    kind: String(r.kind || "other"),
    date: r.date,
    start: r.start,
    end: r.end,
    price: Number.isInteger(r.price) ? r.price : null,
    note: NOTES.some((n) => n[0] === r.note) ? r.note : null,
    cancelled: r.cancelled === true,
    how: ["skaters", "coach", "coach-own"].includes(r.how) ? r.how : null,
    action: ["add", "move", "cancel"].includes(r.action) ? r.action : null,
    was,
    waiting: r.waiting === true,
  };
}

/* Where the latest change came from, in the words of the inbox (0017's inbox_items). */
export function howWords(how) {
  return how === "skaters" ? "confirmed by 2 skaters" : how === "coach" ? "confirmed by a coach" : how === "coach-own" ? "changed by a coach" : "";
}

/* The line under a shared session: what last happened to it, and from where. Empty for a session nobody changed. */
export function changeLine(s) {
  const how = howWords(s.how);
  if (!how) return "";
  if (s.action === "move" && s.was) {
    const sameDay = s.was.date === s.date;
    const from = `${sameDay ? "" : `${fmtDate(s.was.date, { weekday: "short", month: "short", day: "numeric" })}, `}${fmtRange(s.was.start, s.was.end)}`;
    if (s.was.cancelled) return sameDay && s.was.start === s.start && s.was.end === s.end ? `Back on · ${how}` : `Back on, moved from ${from} · ${how}`;
    return `Moved from ${from} · ${how}`;
  }
  if (s.action === "cancel") return `Cancelled · ${how}`;
  if (s.action === "add") return `Added · ${how}`;
  return `Changed · ${how}`;
}

/* A waiting suggestion in a sentence: "6:00–7:00 pm → Sat Dec 5, 7:30–8:30 pm" or "→ Cancelled this week". */
export function waitingWords(w) {
  const when = (d, a, b) => `${fmtDate(d, { weekday: "short", month: "short", day: "numeric" })}, ${fmtRange(a, b)}`;
  if (w.action === "add") return { was: "", now: `New: ${kindName(w.kind)}, ${when(w.date, w.start, w.end)}` };
  const was = w.before && DAY.test(w.before.day) ? when(w.before.day, w.before.start, w.before.end) : "";
  if (w.action === "cancel") return { was, now: noteName(w.note) || "Cancelled" };
  /* Putting a cancelled session back on (bug hunt, 2026-12-04). */
  if (w.before && w.before.cancelled === true) return { was: was ? `Cancelled: ${was}` : "Cancelled", now: `Back on, ${when(w.date, w.start, w.end)}` };
  return { was, now: when(w.date, w.start, w.end) };
}

/* Days a change may be for: today and up to 35 days ahead (the database's limit). The first 7 show at once. */
export function dayChoices(today, n = 36) {
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(today, i);
    return { date: d, label: i === 0 ? "Today" : fmtDate(d, { weekday: "short", day: "numeric" }) };
  });
}

/* Times from a list, every 15 minutes from 5:00 am to 11:45 pm. No typing. */
export const TIMES = Array.from({ length: (24 - 5) * 4 }, (_, i) => fromMin(5 * 60 + i * 15));

/* The page's own check of a suggestion before it is sent (the database checks the same and more). "" when fine. */
export function problemWith(f, today) {
  if (f.action === "cancel") return "";
  /* A new session at a page with more than one rink starts with none chosen: say so here, not with the server's "That
     rink isn't on our list" (bug hunt, 2026-12-03). */
  if (f.action === "add" && !f.rink) return "Choose the rink.";
  if (!f.kind) return "Choose the kind of session.";
  if (!f.date || f.date < today || f.date > addDays(today, 35)) return "Choose a day from today up to 5 weeks ahead.";
  if (!TIME.test(f.start || "") || !TIME.test(f.end || "")) return "Choose a start and an end time.";
  const mins = toMin(f.end) - toMin(f.start);
  if (mins < 30 || mins > 240) return "A session is between 30 minutes and 4 hours, and ends after it starts.";
  return "";
}

/* "5 skaters picked this": the server counts only others who turned "count me" on, only from 3 (0018), and never the
   skater asking; the page never shows fewer than 3 either. On your own pick it says "You and 3 others". */
export const countWords = (n, mine = false) => (Number.isInteger(n) && n >= 3 ? (mine ? `You and ${n} others picked this` : `${n} skaters picked this`) : "");

/* "3 slots of 30 minutes, back to back" only when every slot is that long; slots of different lengths were all called
   the first one's length (bug hunt, 2026-12-04). "" for a session that isn't joined. */
export function slotWords(parts) {
  if (!Array.isArray(parts) || parts.length < 2) return "";
  const lengths = new Set(parts.map((p) => toMin(p.end) - toMin(p.start)));
  return lengths.size === 1 ? `${parts.length} slots of ${[...lengths][0]} minutes, back to back` : `${parts.length} slots, back to back`;
}

/* What the week says when nothing is shown. It said "No sessions match these filters" with no filter on, when the only
   sessions read were earlier in the week, and "No picks this week" when picks were only hidden by a filter (bug hunt,
   2026-12-04). filters: any Type or Rink chosen; shown: sessions from today on, before filters; picks: picks among those;
   read: any session this week at all, earlier days too. */
export function emptyWords({ picksOnly = false, filters = false, shown = 0, picks = 0, read = false } = {}) {
  if (picksOnly) return filters && picks ? "None of your picks match these filters." : "No picks this week. Choose All sessions and tap the star on the ones you want.";
  if (filters && shown) return "No sessions match these filters this week.";
  if (read) return "No more sessions this week.";
  return "No schedules have been read for this week yet.";
}

/* Rinks with no session read this week, for "More rinks". A rink whose calendar we do read, and that was read without a
   problem, is marked read: it was listed under "We don't read these schedules yet" whenever its calendar had nothing
   for the week shown, next week especially (bug hunt, 2026-12-04). */
export function otherRinks(rinks, sessions, sources = [], checks = {}) {
  const withSessions = new Set((sessions || []).map((s) => s.rinkId));
  const readOk = new Set((sources || []).filter((s) => checks && checks[s.id] && checks[s.id].lastOk).map((s) => s.rinkId));
  return (rinks || []).filter((r) => !withSessions.has(r.id)).map((r) => ({ ...r, read: readOk.has(r.id) }));
}
