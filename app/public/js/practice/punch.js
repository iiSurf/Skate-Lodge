/* The punch card (ROADMAP, decided): the punch cards and passes a skater has bought at each rink, a punch used after a
   session, and a word when one is nearly used up or about to run out. Saved to the skater's account when signed in (0040,
   account/records.js), with this phone's copy (localStorage) for when there is no signal. Prices are costs: only the
   skater reads them. Fixed shapes only (the rink is an id from the rink list, never typed), cleaned every time they are
   read. Pure, so it can be tested. */

export const PUNCH_KEY = "skatelodge.punch.v1";
export const KINDS = [["punch", "Punch card"], ["pass", "Pass"]];
export const MAX_CARDS = 30;
export const MAX_PUNCHES = 100;
export const MAX_PRICE = 1000000;
export const LOW = 2;
export const SOON_DAYS = 7;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9-]{1,64}$/;
const RINK = /^[a-z0-9-]{2,40}$/;

export const emptyPunch = () => ({ schema: 1, cards: [] });

export function realDay(d) {
  if (typeof d !== "string" || !DAY.test(d) || d < "2000-01-02" || d > "2099-12-31") return false;
  const t = new Date(d + "T12:00:00");
  return !Number.isNaN(t.getTime()) && isoDay(t) === d;
}
export function isoDay(t) {
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
/* Whole days from a to b (b later: positive). */
export const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
const whole = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

/* One card as stored, or null. A pass has no punches and must have a last day; a punch card may have one. */
export function cleanCard(c) {
  if (!c || typeof c !== "object") return null;
  if (typeof c.id !== "string" || !ID.test(c.id) || typeof c.rink !== "string" || !RINK.test(c.rink) || !realDay(c.bought)) return null;
  const until = c.until === "" || c.until == null ? "" : realDay(c.until) ? c.until : null;
  if (until === null) return null;
  const price = c.price == null ? null : whole(c.price, 0, MAX_PRICE) ? c.price : undefined;
  if (price === undefined) return null;
  if (c.kind === "pass") {
    if (!until) return null;
    return { id: c.id, rink: c.rink, kind: "pass", punches: 0, used: 0, until, bought: c.bought, price };
  }
  if (c.kind !== "punch" || !whole(c.punches, 1, MAX_PUNCHES) || !whole(c.used, 0, c.punches)) return null;
  return { id: c.id, rink: c.rink, kind: "punch", punches: c.punches, used: c.used, until, bought: c.bought, price };
}

/* Whatever was stored (or damaged), as a clean record: good cards, each id once, oldest bought first, the newest kept. */
export function cleanPunch(raw) {
  const out = emptyPunch();
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.cards)) return out;
  const seen = new Set();
  out.cards = raw.cards.map(cleanCard).filter((c) => c && !seen.has(c.id) && seen.add(c.id))
    .sort((a, b) => (a.bought < b.bought ? -1 : a.bought > b.bought ? 1 : 0))
    .slice(-MAX_CARDS);
  return out;
}

export const addCard = (data, card) => cleanPunch({ ...data, cards: [...data.cards, card] });
export const removeCard = (data, id) => cleanPunch({ ...data, cards: data.cards.filter((c) => c.id !== id) });
/* "Used one" (by 1) and its undo (by -1): never below 0 or past the card's punches. */
export function punch(data, id, by = 1) {
  return cleanPunch({ ...data, cards: data.cards.map((c) => (c.id === id && c.kind === "punch" ? { ...c, used: Math.max(0, Math.min(c.punches, c.used + by)) } : c)) });
}

/* Where a card stands today: punches left, days left, and whether to warn. */
export function status(card, today) {
  const left = card.kind === "punch" ? card.punches - card.used : null;
  const days = card.until ? daysBetween(today, card.until) : null;
  const expired = days !== null && days < 0;
  const usedUp = left === 0;
  const done = expired || usedUp;
  const low = !done && left !== null && left <= LOW;
  const soon = !done && days !== null && days <= SOON_DAYS;
  return { left, days, expired, usedUp, done, low, soon, warn: low || soon };
}

/* Cards that can take a punch today at this rink: a punch card with punches left, not run out. */
export function punchable(data, rinkId, today) {
  return data.cards.filter((c) => c.rink === rinkId && c.kind === "punch" && !status(c, today).done);
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/* With the year when it isn't this one: a pass good until next December read as if it ended today (2026-12-26). */
export const longDay = (d, today = d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", ...(d.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) });
export function money(cents) {
  return cents == null ? "" : `$${(cents / 100).toFixed(2)}`;
}
/* "$12.50" typed into the price box as cents, null when empty, undefined when it isn't a price. */
export function parsePrice(text) {
  const t = String(text ?? "").trim().replace(/^\$/, "").replace(/,/g, "");
  if (!t) return null;
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return undefined;
  const cents = Math.round(Number(t) * 100);
  return cents <= MAX_PRICE ? cents : undefined;
}

/* What the card says about itself, in plain words. */
export function statusWords(card, today) {
  const s = status(card, today);
  if (s.usedUp) return "Used up.";
  if (s.expired) return `Ran out on ${longDay(card.until, today)}.`;
  const parts = [];
  if (s.left !== null) parts.push(`${plural(s.left, "punch", "punches")} left of ${card.punches}.`);
  if (s.days === 0) parts.push("Last day today.");
  else if (s.days !== null) parts.push(s.soon ? `Runs out in ${plural(s.days, "day")}.` : `Good until ${longDay(card.until, today)}.`);
  return parts.join(" ");
}

/* The warnings at the top of the card, one a card. */
export function warnings(data, today, rinkName) {
  const out = [];
  for (const c of data.cards) {
    const s = status(c, today);
    if (!s.warn) continue;
    const what = `Your ${c.kind === "pass" ? "pass" : "punch card"} at ${rinkName(c.rink)}`;
    if (s.low && s.soon) out.push(`${what} has ${plural(s.left, "punch", "punches")} left and runs out ${s.days === 0 ? "today" : `in ${plural(s.days, "day")}`}.`);
    else if (s.low) out.push(`${what} has ${plural(s.left, "punch", "punches")} left.`);
    else out.push(`${what} runs out ${s.days === 0 ? "today" : `in ${plural(s.days, "day")}`}.`);
  }
  return out;
}

const cell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function punchCSV(data, rinkName) {
  const rows = data.cards.map((c) => [c.bought, rinkName(c.rink), c.kind === "pass" ? "pass" : "punch card", c.kind === "punch" ? String(c.punches) : "", c.kind === "punch" ? String(c.used) : "", c.until, money(c.price)]);
  return [["bought", "rink", "kind", "punches", "used", "good until", "price"], ...rows].map((r) => r.map((v) => cell(String(v))).join(",")).join("\n") + "\n";
}
