/* Where a tap on something in the inbox goes (the owner, 2026-12-24: "Level 2" went nowhere, and should open the level road
   on what it unlocked). Only pages from this list: what the item says is never an address. */
const AT = { stamp: "/passport", ring: "/home", challenge: "/practice", ice: "/", kept: "/", password: "/account", club: "/club", came: "/club", remind: "/team", double: "/trophies" };
export function goesTo({ kind, key, ice } = {}) {
  const k = String(key || ""), level = /^level:(\d{1,3})$/.exec(k)?.[1], badge = /^badge:([a-z0-9_-]{1,40})$/i.exec(k)?.[1], egg = /^egg:([a-z]{2,20})$/.exec(k)?.[1];
  /* Ice that changed opens My Ice on its day: it opened on today (tried on a phone, 2027-01-01). */
  const day = kind === "ice" && /^20\d\d-\d\d-\d\d$/.exec(String((ice?.now || ice?.was)?.day || ""))?.[0];
  if (day) return `/#day=${day}`;
  if (kind === "level") return level ? `/trophies#level-${level}` : "/trophies";
  if (kind === "badge") return badge ? `/trophies#badge-${badge}` : "/trophies#room";
  if (kind === "egg") return egg ? `/trophies#egg-${egg}` : "/trophies#buddies";
  if (k.startsWith("finish:")) return "/team#v=hours";
  if (/^(practice|timeoff|nudge):/.test(k)) return "/team#v=practice";
  return Object.hasOwn(AT, kind) ? AT[kind] : null;
}
/* What Trophies was asked to open: { level }, { badge }, { egg } (a buddy that hasn't hatched yet), or null. */
export function askedFor(hash) {
  const h = String(hash || ""), level = /^#level-(\d{1,3})$/.exec(h)?.[1], badge = /^#badge-([a-z0-9_-]{1,40})$/i.exec(h)?.[1], egg = /^#egg-([a-z]{2,20})$/.exec(h)?.[1];
  return level ? { level: Number(level) } : badge ? { badge } : egg ? { egg } : null;
}
