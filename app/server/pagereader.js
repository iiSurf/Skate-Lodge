/* The page reader: a rink's open schedule page, opened the way a visitor's browser opens it, read by plain code into the
   same session rows the calendar job writes ({ sourceId, rinkId, date, start, end, kind, title }).

   The owner's rules (CLAUDE.md, ROADMAP.md "The page reader's rules") and SECURITY.md section 5:
   - It opens only hosts on PAGE_HOSTS, a list written here in the code, each with the day its site's terms were read.
     Until a site's terms allow it, the reader opens nothing there. The Kraken rink is the first (server/kraken.js).
   - It only opens the page a visitor sees: https, text/html only, no cookies, no sign-in, no key, never a booking system's
     data service, and never a link found in the page. Redirects must stay on the same allowed host.
   - Plain code reads the page (no AI, no script run, no DOM): `htmltext.js` keeps only the words.
   - What comes out is checked strictly: real clock times, real dates inside the five weeks shown, kinds from the fixed list,
     and a title that is always our own name for the kind, never the page's words.
   - Errors are fixed sentences. The page's contents never reach an error or a log.
   - runPageReader's drafts are returned, never written. The Kraken pages, whose rink said yes in writing, are read by
     their own readers in server/kraken.js and saved by the calendar job like a calendar's sessions. */

import { safeFetch } from "./fetcher.js";
import { checkUrl } from "./net.js";
import { pageParts } from "./htmltext.js";
import { KIND_IDS, kindName, guessKind, isTime, toMin } from "../public/js/ice.js";
import { addDays } from "../public/js/util.js";
import { isPublicSession, finishRows, todayIn, DAYS_AHEAD } from "../public/js/schedule.js";

/* The sites the reader may open. Only ever edited here, in the code, and reviewed. Each entry:
     { host: "exact.host.name", termsChecked: "YYYY-MM-DD", note: "whose terms, where they were read, and what they allow" }
   No wildcards: the host must match exactly. A rink that asks to be left out is taken off this list.
   One so far: the Kraken rink, after its written yes. The other rinks surveyed in ROADMAP.md show their schedules through
   booking systems whose terms forbid automatic tools, and Bellevue's hours are entered by hand. */
export const PAGE_HOSTS = Object.freeze([
  Object.freeze({
    host: "www.krakencommunityiceplex.com",
    termsChecked: "2026-12-13",
    note: "Kraken Community Iceplex gave the app full permission to read its schedule, in writing, by email to the owner (ROADMAP.md, the Kraken terms note, 2026-12-13). Its terms of use (read 2026-12-05) forbid automatic access without written permission; this is that permission. The rink wrote again on 2026-12-23 that its calendar's address is public and may be used. Only the pages and the calendar address named in server/kraken.js are read.",
  }),
]);

export const SWITCH = "page_reader";
export const SHAPES = ["month", "days", "table"];
export const PAGE_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  timeoutMs: 15000,
  perDay: 30,
  total: 500,
  minMinutes: 10,
  maxMinutes: 14 * 60,
};
export const USER_AGENT = "SkateLodge-page-reader/0.1";

/* ---------- Which sites may be opened ---------- */

const isRealDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};

/* The hosts on a list that are written properly: an exact name, the day its terms were read (not in the future), and a note.
   Anything else on the list does not count. */
export function allowedHosts(list = PAGE_HOSTS, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  return (Array.isArray(list) ? list : [])
    .filter((e) =>
      e && typeof e.host === "string" && /^[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})+$/.test(e.host) &&
      isRealDate(e.termsChecked) && e.termsChecked <= today &&
      typeof e.note === "string" && e.note.trim().length >= 20)
    .map((e) => e.host);
}

/* Parameter names that mean a key, a token or a sign-in. The reader never sends one, even one left in plain view. Whole
   names only (lower case, without "-", "_" or "."), so "design" or "session" are fine (the page reader's review, 2026-12-13). */
const KEY_NAMES = new Set([
  "key", "apikey", "xapikey", "accesskey", "subscriptionkey", "token", "accesstoken", "authtoken", "idtoken", "refreshtoken",
  "auth", "authorization", "sig", "signature", "secret", "clientsecret", "password", "passwd", "pwd", "pass", "sessionid",
  "jsessionid", "phpsessid", "sid", "credential", "credentials", "bearer",
]);
const isKeyName = (name) => KEY_NAMES.has(String(name).toLowerCase().replace(/[-_.\s]/g, ""));

/* Path parts that mean a data service or a handler, not a page a visitor sees. */
const DATA_PARTS = new Set(["api", "apis", "graphql", "rest", "service", "services", "wp-json", "ajax", "odata", "feed", "feeds", "rss", "atom"]);
const FILE_ENDINGS = /\.(json|xml|ics|pdf|csv|js|aspx|ashx|asmx|svc|rss|atom)$/i;
const notAPage = () => new Error("The reader only opens a page a visitor sees, never a data service or a file.");

/* Checks an address against the list before anything is sent. Returns the parsed URL or throws a plain reason. */
export function checkPageUrl(raw, list = PAGE_HOSTS, now = new Date()) {
  const hosts = allowedHosts(list, now);
  if (!hosts.length) throw new Error("The page reader is off: no site is on its list.");
  const u = checkUrl(raw);
  if (!hosts.includes(u.hostname.toLowerCase())) throw new Error("That address is not on the list of sites that may be read.");
  for (const name of u.searchParams.keys()) if (isKeyName(name)) throw new Error("The reader never sends a key or a sign-in.");
  /* Each part of the path is read as the site will read it: percent-decoded (an address that will not decode is refused),
     with any ";name=value" parameters checked like the query's. */
  for (const rawPart of u.pathname.split("/")) {
    let part;
    try {
      part = decodeURIComponent(rawPart);
    } catch {
      throw new Error("That address could not be read.");
    }
    /* Plain printable ASCII only after decoding: no control characters (%00), no look-alike letters (fullwidth "ａpi"). */
    if (/[%/\\]/.test(part) || /[^\x20-\x7e]/.test(part)) throw new Error("That address could not be read.");
    const [name, ...params] = part.split(";");
    for (const p of params) if (isKeyName(p.split("=")[0])) throw new Error("The reader never sends a key or a sign-in.");
    /* Many servers ignore trailing dots and spaces ("/API.", "/x.json."), so they are dropped before comparing. */
    const base = name.replace(/[. ]+$/, "").trim().toLowerCase();
    if (DATA_PARTS.has(base) || DATA_PARTS.has(base.replace(/\.[a-z0-9]+$/, "")) || /ajax/.test(base) || FILE_ENDINGS.test(base)) throw notAPage();
  }
  return u;
}

/* Fetches one schedule page. Returns its HTML as text, or throws a plain reason (never the page's contents). */
export async function fetchPage(rawUrl, { allowlist = PAGE_HOSTS, fetch = safeFetch, transport, now = new Date() } = {}) {
  const u = checkPageUrl(rawUrl, allowlist, now);
  const res = await fetch(u.href, {
    accept: ["text/html"],
    maxBytes: PAGE_LIMITS.maxBytes,
    timeoutMs: PAGE_LIMITS.timeoutMs,
    maxRedirects: 3,
    onlyHosts: [u.hostname.toLowerCase()],
    userAgent: USER_AGENT,
    headers: {},
    ...(transport ? { transport } : {}),
  });
  return res.text;
}

/* ---------- Times ---------- */

const T = "(noon|midnight|\\d{1,2}(?::[0-5]\\d)?\\s*(?:[ap]\\.?\\s?m\\.?|[ap](?![a-z]))?)";
const RANGE = new RegExp(`(?:^|[^\\d:])${T}\\s*(?:-|–|—|to|until|till)\\s*${T}`, "gi");

/* One clock reading: { h, m, mer } where mer is "am", "pm" or "" when not written. */
function reading(tok) {
  const t = tok.toLowerCase().replace(/\s+/g, "");
  if (t === "noon") return { h: 12, m: 0, mer: "pm" };
  if (t === "midnight") return { h: 12, m: 0, mer: "am", midnight: true };
  const m = /^(\d{1,2})(?::(\d{2}))?([ap])?/.exec(t.replace(/\./g, ""));
  if (!m) return null;
  return { h: +m[1], m: m[2] ? +m[2] : 0, mer: m[3] ? (m[3] === "a" ? "am" : "pm") : "", twoDigit: /^0\d/.test(t), colon: !!m[2] };
}

function minutes(r, mer) {
  if (mer) {
    if (r.h < 1 || r.h > 12) return null;
    return ((r.h % 12) + (mer === "pm" ? 12 : 0)) * 60 + r.m;
  }
  if (r.h > 23) return null;
  return r.h * 60 + r.m;
}

/* Finds a time range in a line. Returns { start, end, rest } with "HH:MM" times and the line without the range, or null.
   A range with no am or pm anywhere is read only when it is clearly on a 24-hour clock ("18:00-19:15", "06:00-07:00").
   A range ending at midnight, or at "12:00am" after an afternoon or evening start, ends at 23:59. Overnight ranges are not read. */
export function findRange(line) {
  const text = String(line).slice(0, 500);
  /* The first range that reads as times: "Ages 6-12, 3pm - 5pm" passes over "6-12". */
  for (const m of text.matchAll(RANGE)) {
    const r = readRange(m, text);
    if (r) return r;
  }
  return null;
}

function readRange(m, line) {
  const a = reading(m[1]);
  const b = reading(m[2]);
  if (!a || !b) return null;
  let s, e;
  if (b.midnight) e = 24 * 60;
  if (a.mer && (b.mer || b.midnight)) {
    s = minutes(a, a.mer);
    if (e === undefined) e = minutes(b, b.mer);
  } else if (!a.mer && (b.mer || b.midnight)) {
    if (e === undefined) e = minutes(b, b.mer);
    /* "6:00 - 7:15 pm" is both pm; "11:00 - 1:00 pm" starts in the morning. */
    s = minutes(a, b.midnight ? "pm" : b.mer);
    if (s !== null && e !== null && s >= e) s = minutes(a, b.mer === "pm" || b.midnight ? "am" : "pm");
  } else if (a.mer && !b.mer) {
    s = minutes(a, a.mer);
    e = minutes(b, a.mer);
    if (s !== null && e !== null && e <= s && a.mer === "am") e = minutes(b, "pm");
  } else {
    const clock24 = (r) => r.colon && (r.h >= 13 || r.twoDigit);
    if (!(clock24(a) || clock24(b)) || !a.colon || !b.colon) return null;
    s = minutes(a, "");
    e = minutes(b, "");
  }
  if (s === null || e === null || s === undefined || e === undefined) return null;
  if (e === 0 && b.mer === "am" && s >= 12 * 60) e = 24 * 60;
  if (e === 24 * 60) e = 23 * 60 + 59;
  if (e <= s) return null;
  const hhmm = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  const rest = (String(line).slice(0, m.index) + " " + String(line).slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
  return { start: hhmm(s), end: hhmm(e), rest };
}

/* ---------- Dates ---------- */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_WORD = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAY = /\b(sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|rsday|urday|\.)?\b/i;
const monthIndex = (w) => MONTHS.indexOf(w.slice(0, 3).toLowerCase());
const pad2 = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;

/* The year closest to today for a month and day written without one. */
function nearestYear(m, d, today) {
  const ty = +today.slice(0, 4);
  let best = null;
  for (const y of [ty - 1, ty, ty + 1]) {
    const s = iso(y, m, d);
    if (!isRealDate(s)) continue;
    const dist = Math.abs(Date.parse(s) - Date.parse(today));
    if (!best || dist < best.dist) best = { s, dist };
  }
  return best ? best.s : null;
}

/* Finds a date in a short piece of text. Returns "YYYY-MM-DD", null when there is none, or "odd" when one is written but
   is not a real date, is far from today, or names the wrong day of the week. */
export function findDate(text, today) {
  const t = String(text);
  let y, m, d;
  let r;
  if ((r = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = new RegExp(`\\b${MONTH_WORD}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4})\\b)?`, "i").exec(t))) {
    [m, d, y] = [monthIndex(r[1]) + 1, +r[2], r[3] ? +r[3] : 0];
  } else if ((r = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/.exec(t))) {
    [m, d, y] = [+r[1], +r[2], r[3] ? (r[3].length === 2 ? 2000 + +r[3] : +r[3]) : 0];
  } else return null;
  const s = y ? iso(y, m, d) : nearestYear(m, d, today);
  if (!s || !isRealDate(s)) return "odd";
  if (Math.abs(Date.parse(s) - Date.parse(today)) > 400 * 86400000) return "odd";
  const w = WEEKDAY.exec(t);
  if (w && WEEKDAYS.indexOf(w[1].toLowerCase()) !== new Date(s + "T12:00:00Z").getUTCDay()) return "odd";
  return s;
}

/* "December 2026" in a short line: { y, m }. */
function findMonthYear(text) {
  if (String(text).length > 40) return null;
  const r = new RegExp(`^\\s*${MONTH_WORD}\\s+(\\d{4})\\s*$`, "i").exec(String(text));
  return r ? { y: +r[2], m: monthIndex(r[1]) + 1 } : null;
}

const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/* ---------- From page parts to sessions ---------- */

/* A session's words: the line without its time, or the line before it when the time stands alone. */
function sessionsInLines(lines) {
  const out = [];
  let prev = "";
  for (const line of lines) {
    const r = findRange(line);
    if (r) {
      out.push({ start: r.start, end: r.end, label: /[a-z]/i.test(r.rest) ? r.rest : prev, line });
      prev = "";
    } else prev = line;
  }
  return out;
}

class Collector {
  constructor(source, today) {
    this.source = source;
    this.today = today;
    this.last = addDays(today, DAYS_AHEAD - 1);
    this.rows = [];
    this.perDay = new Map();
    this.counts = { found: 0, kept: 0, hidden: 0, outside: 0, elsewhere: 0, skipped: 0, odd: 0 };
  }
  add(date, s, where = s.line) {
    this.counts.found++;
    if (this.source.where && !String(where).toLowerCase().includes(this.source.where.toLowerCase())) {
      this.counts.elsewhere++;
      return;
    }
    if (!isRealDate(date)) {
      this.counts.odd++;
      return;
    }
    if (date < this.today || date > this.last) {
      this.counts.outside++;
      return;
    }
    const len = toMin(s.end) - toMin(s.start);
    if (!isTime(s.start) || !isTime(s.end) || len < PAGE_LIMITS.minMinutes || len > PAGE_LIMITS.maxMinutes) {
      this.counts.skipped++;
      return;
    }
    const label = String(s.label || "");
    const kind = this.source.kind === "mixed" ? guessKind(label) : this.source.kind;
    /* Whatever the source's kind, anything that sounds like a booking, a closing or a team's ice is hidden. */
    if (!KIND_IDS.includes(kind) || !isPublicSession(kind, label, "mixed")) {
      this.counts.hidden++;
      return;
    }
    const n = (this.perDay.get(date) || 0) + 1;
    this.perDay.set(date, n);
    if (n > PAGE_LIMITS.perDay) throw new Error("This page does not look like a schedule: too many sessions on one day.");
    if (this.rows.length >= PAGE_LIMITS.total) throw new Error("This page does not look like a schedule: too many sessions.");
    /* The title is always our own name for the kind, never the page's words. */
    this.rows.push({ sourceId: this.source.id, rinkId: this.source.rinkId, date, start: s.start, end: s.end, kind, title: kindName(kind) });
  }
}

/* A month calendar drawn as a table: "December 2026" above it (or as its caption), a day number first in each cell, and the
   sessions or hours under it. Days from the month before and after, shown greyed at the edges, are left out. */
function readMonth(parts, c) {
  let month = null;
  for (const part of parts) {
    if (part.type === "line") {
      month = findMonthYear(part.text) || month;
      continue;
    }
    let state = "before";
    let lastDay = 0;
    for (const row of part.rows) {
      if (row.length === 1 && row[0].length === 1 && findMonthYear(row[0][0])) {
        month = findMonthYear(row[0][0]);
        continue;
      }
      if (!month) continue;
      for (const cell of row) {
        const first = /^(\d{1,2})\b\s*(.*)$/.exec(cell[0] || "");
        if (!first) continue;
        const day = +first[1];
        if (state === "before" && day === 1) state = "in";
        else if (state === "in" && day === 1) state = "after";
        else if (state === "in" && day !== lastDay + 1) {
          c.counts.odd++;
          state = "broken";
        }
        if (state !== "in") continue;
        lastDay = day;
        if (day > daysIn(month.y, month.m)) {
          c.counts.odd++;
          continue;
        }
        const lines = [first[2], ...cell.slice(1)].filter(Boolean);
        for (const s of sessionsInLines(lines)) c.add(iso(month.y, month.m, day), s);
      }
    }
    if (state === "broken") throw new Error("This page does not look like a schedule: its calendar's days are out of order.");
  }
}

/* A list of days: a short line naming a date, then a line for each session. */
function readDays(parts, c) {
  let date = null;
  let block = [];
  const flush = () => {
    if (date && date !== "odd") for (const s of sessionsInLines(block)) c.add(date, s);
    else if (date === "odd") c.counts.odd++;
    block = [];
  };
  for (const part of parts) {
    if (part.type !== "line") continue;
    const hasRange = !!findRange(part.text);
    const d = !hasRange && part.text.length <= 60 ? findDate(part.text, c.today) : null;
    if (d) {
      flush();
      date = d;
    } else if (date) block.push(part.text);
  }
  flush();
}

const COLUMN = {
  date: /^(date|day)\b/i,
  time: /^(time|times|hours)\b/i,
  session: /^(session|activity|event|program|type|what)\b/i,
  rink: /^(rink|location|sheet|facility|arena|where|surface)\b/i,
};

/* A list table: a header row naming Date, Time and Session (and maybe Rink), then a row for each session. */
function readTable(parts, c) {
  for (const part of parts) {
    if (part.type !== "table") continue;
    let cols = null;
    let date = null;
    for (const row of part.rows) {
      const texts = row.map((cell) => cell.join(" "));
      if (!cols) {
        const find = (re) => texts.findIndex((t) => re.test(t.trim()));
        const found = { date: find(COLUMN.date), time: find(COLUMN.time), session: find(COLUMN.session), rink: find(COLUMN.rink) };
        if (found.date >= 0 && found.time >= 0 && found.session >= 0) cols = found;
        continue;
      }
      const dateText = texts[cols.date] || "";
      if (dateText.trim()) date = findDate(dateText, c.today);
      const r = findRange(texts[cols.time] || "");
      if (!r) {
        if (texts.join("").trim()) c.counts.skipped++;
        continue;
      }
      if (!date || date === "odd") {
        c.counts.odd++;
        continue;
      }
      const label = texts[cols.session] || "";
      c.add(date, { start: r.start, end: r.end, label, line: label }, cols.rink >= 0 ? texts[cols.rink] || "" : label);
    }
  }
}

const READERS = { month: readMonth, days: readDays, table: readTable };

/* A page-reader source: { id, rinkId, shape, kind ("mixed" or one of the kinds), where (optional words naming the rink on a
   page that shows several) }. */
export function checkSource(source) {
  if (!source || typeof source.id !== "string" || !source.id || typeof source.rinkId !== "string" || !source.rinkId) throw new Error("Not a page-reader source.");
  if (!SHAPES.includes(source.shape)) throw new Error("Not a page shape the reader knows.");
  if (source.kind !== "mixed" && (!KIND_IDS.includes(source.kind) || source.kind === "other")) throw new Error("Not a kind of session the reader knows.");
  if (source.where !== undefined && (typeof source.where !== "string" || !source.where.trim() || source.where.length > 60)) throw new Error("Not a rink name the reader can look for.");
  return source;
}

/* Reads one page's HTML for one source. Returns { rows, counts } like the calendar readers, or throws a plain reason. */
export function readPage(html, source, { today }) {
  checkSource(source);
  if (!isRealDate(today)) throw new Error("Not a day to read from.");
  if (typeof html !== "string") throw new Error("Not a page.");
  if (Buffer.byteLength(html) > PAGE_LIMITS.maxBytes) throw new Error("The page is too big to read.");
  const c = new Collector(source, today);
  READERS[source.shape](pageParts(html), c);
  const rows = finishRows(c.rows);
  c.counts.kept = rows.length;
  return { rows, counts: c.counts };
}

/* ---------- The job (not scheduled anywhere) ---------- */

/* Reads every source whose host is on the list, and returns the drafts. Nothing is written: the drafts are meant to go in
   as proposals, which is not built yet. Off unless the list has a host AND the page_reader switch is on. */
export async function runPageReader({ store, sources, allowlist = PAGE_HOSTS, fetch = safeFetch, transport, now = () => new Date() }) {
  if (!allowedHosts(allowlist, now()).length) return { ran: false, reason: "No site is on the page reader's list." };
  if (!store || !(await store.switchOn(SWITCH))) return { ran: false, reason: "The page reader is switched off." };
  const results = [];
  for (const src of Array.isArray(sources) ? sources : []) {
    const id = src && typeof src.id === "string" ? src.id.slice(0, 80) : "";
    try {
      if (!src || !isRealDate(src.termsChecked)) throw new Error("Its site's terms have not been read.");
      checkSource(src);
      const today = todayIn(src.zone || "America/Los_Angeles", now());
      const html = await fetchPage(src.url, { allowlist, fetch, transport, now: now() });
      const { rows, counts } = readPage(html, src, { today });
      results.push({ source: id, ok: true, drafts: rows, ...counts });
    } catch (err) {
      /* Our own fixed sentences only; never anything from the page. */
      results.push({ source: id, ok: false, message: String(err && err.message ? err.message : err).slice(0, 200) });
    }
  }
  return { ran: true, results };
}
