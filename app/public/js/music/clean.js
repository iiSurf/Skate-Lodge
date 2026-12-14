/* The music room's part of a program (design/music-room.html, approved by the owner 2026-12-11), cleaned every time it
   is read, the same as the rest of a program (program/plan.js). The music file itself is never here: it stays on the
   phone (music/store.js). What is here goes to the account with the program (account/records.js, 0032):
   - music: the countdown, the speed, saved sections, and the file's name and length (to ask for it again by name);
   - runs: run-throughs counted by day, [day, clean, mostly, stopped]. A day only, never a time or a rink.
   Pure, with nothing imported, so program/plan.js can use it. */

export const SPEEDS = [100, 90, 80, 75];
export const COUNTDOWNS = [0, 5, 10, 15];
export const LEADS = [0, 3, 5];
export const REPEATS = [1, 3, 0]; // 0: until I stop
export const LIMITS = { sections: 10, runDays: 400, perDay: 100, fileName: 120, fileSec: 600 };
export const DEFAULT_MUSIC = Object.freeze({ countdown: 10, speed: 100, sections: [], file: null });

const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
const idOk = (v) => typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v);
/* A section's ends: "e:<element id>" or "m:<moment id>". */
const refOk = (v) => typeof v === "string" && /^[em]:[A-Za-z0-9-]{1,64}$/.test(v);
/* Control characters and line separators become spaces; counted in whole characters, as program names are. */
export const fileName = (v) => (typeof v === "string" ? [...v.replace(/[\p{Cc}\u2028\u2029]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, LIMITS.fileName).join("").trim() : "");

export function cleanSection(s) {
  if (!s || typeof s !== "object" || !idOk(s.id) || !refOk(s.a) || !refOk(s.b)) return null;
  return { id: s.id, a: s.a, b: s.b, lead: pick(s.lead, LEADS, 3), repeat: pick(s.repeat, REPEATS, 3), speed: pick(s.speed, SPEEDS, 100) };
}

export function cleanMusic(m) {
  if (!m || typeof m !== "object") return { ...DEFAULT_MUSIC, sections: [] };
  const seen = new Set(), sections = [];
  for (const s of Array.isArray(m.sections) ? m.sections : []) {
    const c = cleanSection(s);
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id), sections.push(c);
    if (sections.length >= LIMITS.sections) break;
  }
  const f = m.file && typeof m.file === "object" ? m.file : null;
  const name = f ? fileName(f.name) : "";
  const sec = f && typeof f.sec === "number" && Number.isFinite(f.sec) ? Math.round(f.sec) : 0;
  return {
    countdown: pick(m.countdown, COUNTDOWNS, 10),
    speed: pick(m.speed, SPEEDS, 100),
    sections,
    file: name && sec >= 1 && sec <= LIMITS.fileSec ? { name, sec } : null,
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/* A day that is on the calendar (not 30 February), from 2000 to 2100, as the database checks it. */
export const dayOk = (v) => {
  if (typeof v !== "string" || !DAY.test(v) || v < "2000-01-01" || v > "2100-01-01") return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const count = (v) => (Number.isInteger(v) && v >= 0 ? Math.min(v, LIMITS.perDay) : 0);

/* Newest day first, one entry a day, days with nothing dropped. */
export function cleanRuns(list) {
  const by = new Map();
  for (const r of Array.isArray(list) ? list : []) {
    if (!Array.isArray(r) || r.length !== 4 || !dayOk(r[0])) continue;
    const c = [count(r[1]), count(r[2]), count(r[3])];
    if (!c[0] && !c[1] && !c[2]) continue;
    const had = by.get(r[0]);
    by.set(r[0], had ? had.map((n, i) => Math.min(LIMITS.perDay, n + c[i])) : c);
  }
  return [...by.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, LIMITS.runDays).map(([d, c]) => [d, ...c]);
}

/* Two copies of the same run-throughs, put together: for each day, the larger count of each kind. Counts only grow (a
   run-through is never taken back), so the larger one already holds the smaller, and counting the same copy twice adds
   nothing. Two phones counting on the same day keep the larger of their two counts (the separate review, 2026-12-12). */
export function mergeRuns(a, b) {
  const by = new Map();
  for (const list of [cleanRuns(a), cleanRuns(b)]) {
    for (const [d, ...c] of list) {
      const had = by.get(d);
      by.set(d, had ? had.map((n, i) => Math.max(n, c[i])) : c);
    }
  }
  return cleanRuns([...by.entries()].map(([d, c]) => [d, ...c]));
}
export const sameRuns = (a, b) => JSON.stringify(cleanRuns(a)) === JSON.stringify(cleanRuns(b));

export const RESULTS = ["clean", "mostly", "stopped"];

/* One more run-through on a day. A day already at the limit stays as it is. */
export function addRun(runs, day, result) {
  const i = RESULTS.indexOf(result);
  if (i < 0 || !dayOk(day)) return cleanRuns(runs);
  const list = cleanRuns(runs);
  const at = list.findIndex((r) => r[0] === day);
  if (at < 0) return cleanRuns([[day, 0, 0, 0].map((v, k) => (k === i + 1 ? 1 : v)), ...list]);
  const r = [...list[at]];
  if (r[1] + r[2] + r[3] >= LIMITS.perDay) return list;
  r[i + 1] += 1;
  return list.map((x, k) => (k === at ? r : x));
}
