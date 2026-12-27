/* Rink schedules for Skate Lodge: turning a rink's calendar into dated sessions, deciding which sessions are for the public,
   and joining freestyle slots that touch into one block. Pure logic shared by the server (reading calendars) and the page
   (showing the week), so both are tested the same way. */

import { parseIcs, occurrencesInWeek, sanitizeIceSession, KIND_IDS, toMin } from "./ice.js";
import { addDays, weekKey } from "./util.js";

/* How far ahead sessions are kept: five weeks covers "this week" and "next week" with room to spare. */
export const DAYS_AHEAD = 35;

/* Titles in a calendar that mixes everything (Bremerton's) that are not public sessions: team practices, rentals, games,
   ice maintenance. A mixed calendar shows only sessions whose kind is known and whose title does not say any of these. */
const NOT_PUBLIC = /\b(practice|rental|rented|private|maintenance|resurfac\w*|hockey|game|games|tournament|league|team|closed|staff|camp|clinic|birthday|party|reserved|booked)\b|\b\d+u\b/i;

/* A title that says the session is off ("Public Skate - CANCELLED", "No Public Skate", "Rink closed"), on any calendar: it
   showed as ordinary ice, and on a mixed calendar without even the rink's own words (2026-12-26). Off on one named day only
   ("cancelled 12/25") isn't off every week. */
const OFF = /\b(cancell?ed|called off)\b(?!\s*((on|for)\s+)?(\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))|\bcancell?ation\W*$|^\W*(cancell?ation\b|closed\b|no\s+(public|open|family|free|stick|skat(?!\w*\s+rental)|ice|session|learn))|\b(rink|arena|ice|facility|building)\s+(is\s+)?closed\b(?!\s*((on|for)\s+)?(\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))|\bclosed\W*$/i;
export const isOff = (title) => OFF.test(String(title || ""));

export function isPublicSession(kind, title, sourceKind) {
  if (isOff(title)) return false;
  if (sourceKind !== "mixed") return true;
  if (kind === "other") return false;
  return !NOT_PUBLIC.test(String(title || ""));
}

/* "YYYY-MM-DD" for this moment on the clock of a time zone (the rink's), whatever the server's own zone is. */
export function todayIn(zone, now = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/* Minutes since midnight in a time zone (the rinks' own), not the phone's: a phone in New York at 5 pm must not call a 3 pm
   Pacific session finished (sweep, 2026-12-13). */
export function minutesIn(zone, now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const get = (t) => Number(parts.find((p) => p.type === t)?.value);
    const h = get("hour") % 24, m = get("minute");
    if (Number.isInteger(h) && Number.isInteger(m)) return h * 60 + m;
  } catch {}
  return now.getHours() * 60 + now.getMinutes();
}

/* Reads one calendar for one source and returns the dated sessions from today for DAYS_AHEAD days.
   source: { id, rinkId, kind ("mixed" or one of the kinds), zone }. Returns { rows, counts }. */
export function readCalendar(text, source, { today, maxEvents = 5000, deadline = 0 } = {}) {
  const parsed = parseIcs(text, { today, maxEvents, deadline, zone: source.zone || "America/Los_Angeles" });
  const last = addDays(today, DAYS_AHEAD - 1);
  /* The calendar's title travels as the session's note. */
  const sessions = parsed.sessions.map((s, i) => sanitizeIceSession({ ...s, id: `${source.id}#${i}`, rinkId: source.rinkId })).filter(Boolean);
  const rows = [];
  let hidden = 0;
  for (let week = weekKey(today); week <= last; week = addDays(week, 7)) {
    for (const o of occurrencesInWeek(sessions, week)) {
      if (o.date < today || o.date > last) continue;
      const kind = source.kind === "mixed" ? o.kind : KIND_IDS.includes(source.kind) ? source.kind : o.kind;
      const title = (o.note || "").slice(0, 200);
      if (!isPublicSession(kind, title, source.kind)) {
        hidden++;
        continue;
      }
      rows.push({ sourceId: source.id, rinkId: source.rinkId, date: o.date, start: o.start, end: o.end, kind, title });
    }
  }
  const unique = finishRows(rows);
  return { rows: unique, counts: { events: parsed.total, kept: unique.length, hidden, ended: parsed.ended, skipped: parsed.skipped, overflow: parsed.overflow || 0 } };
}

/* The same session written twice in a calendar shows once, and sessions come in time order. */
export function finishRows(rows) {
  const seen = new Set();
  const unique = rows.filter((r) => {
    const k = [r.date, r.start, r.end, r.kind, r.title].join("|");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return unique.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/* Freestyle at Sno-King and the Kraken rink is sold in 30-minute slots, so one morning can be six cards in a row. Sessions at the
   same rink, of the same kind and title, where one ends exactly when the next starts, are joined into one block that keeps its
   parts. Input must be sorted by date and start. Each rink's slots are followed on their own: looking only at the card
   just before missed every join where another rink's session started in between, which is most mornings with two slot
   rinks (bug hunt, 2026-12-04). Blocks come out in the order of their first slot, so still by date and start. */
export function joinBlocks(sessions) {
  const out = [];
  const last = new Map();
  for (const s of sessions) {
    const k = [s.date, s.rinkId, s.kind, s.title].join("|");
    const prev = last.get(k);
    if (prev && toMin(prev.end) === toMin(s.start)) {
      prev.end = s.end;
      prev.parts.push(s);
    } else {
      const block = { ...s, parts: [s] };
      out.push(block);
      last.set(k, block);
    }
  }
  return out;
}
