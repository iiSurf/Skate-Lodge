/* Skaters' session reports on the rinks page (Decided, the owner 2026-11-30: from the first report, a history of counts
   over the last 8 weeks with no dates, each report showing from the next day). The server sends only those counts, with
   no skater in them; this turns them into plain words. */

export const PARTS = { morning: "mornings", afternoon: "afternoons", evening: "evenings" };
const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const BUSY = [["quiet", "quiet"], ["busy", "busy"], ["packed", "packed"]];
const ICE = [["fresh", "fresh"], ["fine", "fine"], ["rough", "rough"]];

/* The part of the day a start time ("HH:MM") falls in, matching the database: before 12, before 17, then evening. */
export function partOf(start) {
  const h = Number(String(start || "").slice(0, 2));
  return !Number.isFinite(h) ? null : h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

/* ISO day of the week (Monday 1 ... Sunday 7) of a "YYYY-MM-DD". */
export function dowOf(day) {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return Number.isNaN(d) ? null : d === 0 ? 7 : d;
}

/* One side of a report (how busy, or the ice) in a few words: "1 skater said quiet", "usually quiet" (2 or more and at
   least 60% one answer), or "mixed". Empty when nobody answered. */
function side(r, pairs, prefix) {
  const total = pairs.reduce((n, [k]) => n + (r[k] || 0), 0);
  if (!total) return "";
  const top = pairs.reduce((a, b) => ((r[b[0]] || 0) > (r[a[0]] || 0) ? b : a));
  if (total === 1) return `${prefix}${top[1]}`;
  return (r[top[0]] || 0) * 5 >= total * 3 ? `${prefix}usually ${top[1]}` : `${prefix}mixed`;
}

/* The headline for a slot: "Skaters say: usually quiet · ice usually fresh", "1 skater said: quiet · ice fresh", or "". */
export function sayFor(r) {
  if (!r || !r.reports) return "";
  const bits = [side(r, BUSY, ""), side(r, ICE, "ice ")].filter(Boolean);
  if (!bits.length) return "";
  return `${r.reports === 1 ? "1 skater said" : "Skaters say"}: ${bits.join(" · ")}`;
}

/* The history behind it: the counts, as rows ("Quiet", 3) for dots, and a sentence for screen readers. */
export function historyFor(r) {
  if (!r || !r.reports) return null;
  const rows = [...BUSY, ...ICE].map(([k], i) => ({ key: k, label: (i >= 3 ? "Ice " : "") + k[0].toUpperCase() + k.slice(1), n: r[k] || 0, group: i < 3 ? "busy" : "ice" }));
  const words = (g) => rows.filter((x) => x.group === g && x.n).map((x) => `${x.key} ${x.n === 1 ? "once" : x.n === 2 ? "twice" : `${x.n} times`}`).join(", ");
  const sentence = `Last 8 weeks, ${r.reports} ${r.reports === 1 ? "report" : "reports"}: ${[words("busy"), words("ice") && `ice ${words("ice")}`].filter(Boolean).join("; ")}.`;
  return { reports: r.reports, rows, sentence };
}

/* The summary for one session: same rink, day of the week and part of the day. */
export function reportFor(reports, rinkId, day, start) {
  const dow = dowOf(day), part = partOf(start);
  return (reports || []).find((r) => r.rinkId === rinkId && r.dow === dow && r.part === part) || null;
}

/* For a rink without a schedule yet: its slots with something to say, as short lines ("Saturday evenings: usually quiet"). */
export function linesForRink(reports, rinkId) {
  return (reports || [])
    .filter((r) => r.rinkId === rinkId && sayFor(r))
    .sort((a, b) => a.dow - b.dow || Object.keys(PARTS).indexOf(a.part) - Object.keys(PARTS).indexOf(b.part))
    .slice(0, 3)
    .map((r) => `${DAYS[r.dow]} ${PARTS[r.part]}: ${sayFor(r).replace(/^(Skaters say|1 skater said): /, "")}${r.reports === 1 ? " (1 report)" : ` (${r.reports} reports)`}`);
}
