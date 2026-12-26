/* The shops a skater starred, which sit at the top of Skate shops (the owner, 2026-12-26). Only the shops' own ids, kept on
   this device and in the skater's account (account/records.js, 0087); nobody else can see them. Pure, so it can be tested. */

export const STARS_KEY = "skatelodge.shopstars.v1";
const MAX = 100, ID = /^(s-[0-9]{1,18}|l-[a-z0-9-]{1,40})$/;

export const cleanStars = (raw) => [...new Set((Array.isArray(raw) ? raw : []).filter((x) => typeof x === "string" && ID.test(x)))].slice(0, MAX);
/* The newest star first, so with 100 already the oldest goes. */
export const withStar = (stars, id, on) => cleanStars([...(on ? [id] : []), ...stars.filter((x) => x !== id)]);

/* Starred shops first, in the order the page has them in. Under Near me and All that's every starred shop, even a far one:
   the skater picked it. Under what a shop does, only those that do it. */
export function starredFirst(sorted, shown, stars, filter) {
  const on = new Set(stars), from = filter === "near" || filter === "all" ? sorted : shown;
  return [...from.filter((s) => on.has(s.id)), ...shown.filter((s) => !on.has(s.id))];
}
