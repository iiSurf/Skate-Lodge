/* The weekly club challenge, worked out for the page (design/club-challenge.jpg, the owner's yes 2026-12-25). The database counts
   (0083): everyone's XP, up to 150 each, times 1 plus how many skated over how many usually do. Only counts for the club come
   here, never who. No page and no network in this file. */
import { toyOf, theToy, prizeOn } from "../toy/list.js";

const DAY = 864e5, at = (d) => Date.parse(`${d}T00:00:00Z`);
export const MOST = 2.5, GIANT = 1.5;
/* Today counts: on Friday, 3. */
export const daysLeft = (today, week) => Math.min(7, Math.max(1, 7 - Math.round((at(today) - at(week)) / DAY)));
/* Never 100 before it's won. */
export const percentOf = (points, goal) => (points >= goal ? 100 : Math.min(99, Math.max(0, Math.floor((points / goal) * 100))));
export const boostOf = (skaters, usual) => Math.min(MOST, 1 + skaters / usual);
/* "×1.8", "×2". */
export const times = (n) => `×${String(Math.floor(n * 10 + 1e-6) / 10)}`;
/* How many more skaters make it the next step up: { n: 3, to: 2 }, or null at the top. */
export function moreFor(skaters, usual) {
  const to = [1.5, 2, MOST].find((x) => 1 + skaters / usual < x - 1e-9);
  return to ? { n: Math.ceil((to - 1) * usual - 1e-9) - skaters, to } : null;
}
export const count = (n) => Math.round(n).toLocaleString("en-US");
/* "Dec 14": the Monday it began. */
export const dayOf = (week) => new Date(at(week)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/* "Tomorrow", "Monday", "Dec 28". */
export function startsWord(today, starts) {
  const n = Math.round((at(starts) - at(today)) / DAY);
  return n <= 1 ? "Tomorrow" : n < 7 ? new Date(at(starts)).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }) : dayOf(starts);
}
/* Lanterns on the string: one for each who skated, and unlit ones up to how many usually do. */
const ROOM = 36;
export const lanternsFor = (skaters, usual) => ({ lit: Math.min(ROOM, skaters), all: Math.min(ROOM, Math.max(usual, skaters, 8)) });

/* What the cards say: { at, toy, big, unit, title, bar (0 to 100, or null), gold, toGo, days, skaters, lit, all }, or null when
   there's nothing to show. at: "soon" before the first week, "small" under four members, "on", "won" (now for a giant one), "giant". */
export function tell(r) {
  if (!r?.ok) return null;
  if (r.starts) return { at: "soon", toy: prizeOn(r.starts), big: startsWord(r.today, r.starts), unit: "", title: `Win ${theToy(prizeOn(r.starts))}`, bar: null, lit: 0, all: 12 };
  const toy = toyOf(r.week);
  if (!toy) return null;
  if (r.small) return { at: "small", toy, big: "4", unit: " skaters to start", title: `Win ${theToy(toy)}`, bar: null, lit: 0, all: 12 };
  if (!(r.goal > 0) || !(r.usual > 0)) return null;
  const same = { toy, days: daysLeft(r.today, r.week), skaters: r.skaters, ...lanternsFor(r.skaters, r.usual) }, top = r.goal * GIANT;
  if (r.giant) return { at: "giant", ...same, big: "Giant!", unit: "", title: r.mine?.skated ? "It sits on your pond" : "Skate to get yours", bar: 100, gold: true, toGo: 0 };
  if (r.won) return { at: "won", ...same, big: "Won!", unit: "", title: "Now a giant one", bar: Math.min(99, percentOf(r.points, top)), gold: true, toGo: Math.max(1, Math.ceil(top - r.points)) };
  return { at: "on", ...same, big: String(percentOf(r.points, r.goal)), unit: "%", title: `Win ${theToy(toy)}`, bar: percentOf(r.points, r.goal), gold: false, toGo: Math.max(1, r.goal - r.points) };
}
/* What's still to be shown to them, in order: { kind: "toss" | "giant" | "miss", week, toy, ... }. A near miss only when nothing
   was won, this week either: its animal is already theirs then. In a club that went down to three, what was won before is still shown. */
export function endsOf(r) {
  if (!r?.ok || r.starts) return [];
  const open = (Array.isArray(r.open) ? r.open : []).filter((o) => toyOf(o.week)), out = [];
  for (const o of open) {
    if (!o.picked) out.push({ kind: "toss", week: o.week, toy: toyOf(o.week), skaters: o.skaters });
    if (o.giant) out.push({ kind: "giant", week: o.week, toy: toyOf(o.week), skaters: o.skaters });
  }
  if (!out.length && !r.won && !r.small && r.missed && toyOf(r.missed.week)) out.push({ kind: "miss", week: r.missed.week, toy: toyOf(r.missed.week), skaters: r.missed.skaters, usual: r.missed.usual, percent: Math.min(99, Math.max(0, r.missed.percent)), next: toyOf(r.week) });
  return out;
}
