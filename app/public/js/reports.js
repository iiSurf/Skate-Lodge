/* Skaters' session reports on the rinks page (Decided: "the schedule page then shows 'usually quiet' beside a session").
   The server sends only the public summary (from 5 reports up, with no skater in them); this turns it into plain words. */

export const PARTS = { morning: "mornings", afternoon: "afternoons", evening: "evenings" };
const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const BUSY = { quiet: "usually quiet", busy: "usually busy", packed: "usually packed" };
const ICE = { fresh: "ice usually fresh", fine: "ice usually fine", rough: "ice usually rough" };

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

/* "Skaters say: usually quiet, ice usually fresh", or "" when there's nothing to say. */
export function sayFor(r) {
  if (!r) return "";
  const bits = [BUSY[r.busy], ICE[r.ice]].filter(Boolean);
  return bits.length ? `Skaters say: ${bits.join(", ")}` : "";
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
    .map((r) => `${DAYS[r.dow]} ${PARTS[r.part]}: ${sayFor(r).replace(/^Skaters say: /, "")}`);
}
