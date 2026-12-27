/* Skate shops (page E, the owner's pick, 2026-12-09): which shops to show and in what order. Pure, with no page code,
   so it can be tested. Shops are sorted by the rinks you skate at, never by where the phone is: the phone's location is
   never asked for. */

export const SERVICES = {
  sharpening: "Sharpening",
  fitting: "Fitting",
  heat_moulding: "Heat molding",
  blade_mounting: "Blade mounting",
  while_you_skate: "Done while you skate",
};
const SERVICE_IDS = Object.keys(SERVICES);

/* How far counts as near one of your rinks, by road. */
export const NEAR_MI = 20;

/* A link to a shop's own site: https, a host that ends in a name (not an address made of numbers) and a path, nothing
   else (the same rule the database keeps, 0031). It must also be a link the browser can read: a name like "xn--a.com"
   passes the pattern but isn't a real name, and new URL() threw on it in the shop card, which left the whole list
   empty (sweep, 2026-12-13). */
const parses = (v) => {
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
};
export const siteOk = (v) => typeof v === "string" && v.length <= 200 && /^https:\/\/([a-z0-9-]+\.)+[a-z]{2,24}(\/[A-Za-z0-9._~\/-]*)?$/.test(v) && parses(v);

/* A shop's name: short, with no hidden or text-flipping characters, and not a street address (0031 keeps the same rules,
   and more). */
const STREET = /\d+[a-z]?\s+([a-z.]+\s+){0,3}(st|street|ave|avenue|rd|road|blvd|boulevard|way|dr|drive|ln|lane|ct|court|pl|place|hwy|highway|pkwy|parkway|cir|circle|ter|terrace)\b/i;
export const nameOk = (v) => typeof v === "string" && v.trim().length >= 2 && v.length <= 60
  && !/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(v) && !STREET.test(v);

/* A shop as the page shows it, from the app's list or the database. Anything unexpected is dropped. */
export function cleanShop(raw, rinkIds) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && /^(s-[0-9]{1,18}|l-[a-z0-9-]{1,40})$/.test(raw.id) ? raw.id : null;
  if (!id || !nameOk(raw.name) || !rinkIds.has(raw.rink)) return null;
  const services = Array.isArray(raw.services) ? SERVICE_IDS.filter((s) => raw.services.includes(s)) : [];
  if (!services.length) return null;
  const listed = id.startsWith("l-");
  const num = (v, lo, hi) => (typeof v === "number" && v >= lo && v <= hi ? v : null);
  return {
    id, name: raw.name.trim(), rink: raw.rink, atRink: raw.atRink !== false, services,
    site: siteOk(raw.site) ? raw.site : null, listed,
    /* Only shops the app lists itself have a town, and a place of their own: never a skater's suggestion. */
    city: listed && typeof raw.city === "string" ? raw.city.slice(0, 40) : "",
    lat: listed ? num(raw.lat, 45, 50) : null, lng: listed ? num(raw.lng, -125, -116) : null,
    /* What sharpening costs and how long it takes, as the shop's own site says it (the owner, 2026-12-24). Entered by hand
       for the app's own list, and never taken from a skater's suggestion. */
    sharpen: listed ? cleanSharpen(raw.sharpen) : null,
    all: listed ? cleanAll(raw.all) : [],
    /* How to reach it, and what it's certified for (the owner, 2026-12-24). The app's own list only: a phone number, an
       email or a badge never comes from a suggestion. */
    address: listed && typeof raw.address === "string" ? raw.address.slice(0, 80) : "",
    phone: listed && /^\d{3}-\d{3}-\d{4}$/.test(raw.phone) ? raw.phone : "",
    email: listed && typeof raw.email === "string" && raw.email.length <= 80 && /^[A-Za-z0-9._-]+@([a-z0-9-]+\.)+[a-z]{2,24}$/.test(raw.email) ? raw.email : "",
    person: listed && typeof raw.person === "string" ? raw.person.trim().slice(0, 40) : "",
    book: listed && raw.book === true,
    texts: listed && raw.texts === true,
    far: listed && raw.far === true,
    cert: listed && Object.hasOwn(CERTS, raw.cert) ? raw.cert : null,
  };
}
/* What a shop can be certified for, in the words of whoever certifies it, and where they list it themselves. */
export const CERTS = {
  shaping: { words: "Skates U.S. Shaping Certified", means: "certified by Skates U.S. for shaping boots to fit", list: "https://skatesus.com/dealers/" },
};
const cleanAll = (x) => (Array.isArray(x) ? x : []).filter((r) => Array.isArray(r) && typeof r[0] === "string" && r[0].trim() && typeof r[1] === "number" && r[1] > 0 && r[1] < 1000)
  .slice(0, 12).map(([what, d, plus]) => [what.trim().slice(0, 60), d, plus === "more" ? "more" : ""]);
function cleanSharpen(x) {
  if (!x || typeof x !== "object") return null;
  const words = (v, n) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : "");
  const prices = (Array.isArray(x.prices) ? x.prices : []).filter((p) => Array.isArray(p) && typeof p[0] === "number" && p[0] > 0 && p[0] < 500 && words(p[1], 40)).slice(0, 2).map(([d, w]) => [d, words(w, 40)]);
  const time = Array.isArray(x.time) && words(x.time[0], 16) && words(x.time[1], 40) ? [words(x.time[0], 16), words(x.time[1], 40)] : null;
  return { prices, time, more: words(x.more, 120) };
}
/* "$14.50", and a whole number of dollars without its cents. */
export const dollars = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/* Miles between two points on the earth. */
export function miles(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const placed = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/* About how far that is by road, and how long the drive takes with no traffic. Our own sums, asked of no map service:
   a road is about a quarter longer than the straight line, and a rink on the Kitsap side of the Sound (Bremerton) is
   driven to round by the Narrows bridge in Tacoma, not across the water. Close enough to choose a shop by; Directions on
   the card asks the skater's own map for the real time. */
const NARROWS = { lat: 47.269, lng: -122.551 };
const overWater = (p) => p.lng < -122.5 && p.lat > 47.3;
export const roadMiles = (a, b) => 1.25 * (overWater(a) !== overWater(b) ? miles(a, NARROWS) + miles(NARROWS, b) : miles(a, b));
/* Past 80 miles it's nearly all highway (Spokane), so each mile takes less. */
export const driveMinutes = (mi) => (mi === null || mi < 0.3 ? 0 : 5 + Math.min(mi, 80) * 1.05 + Math.max(0, mi - 80) * 0.88);
/* "10 min", "1 h 20 min": to the nearest 5, since it's only about right. */
export function driveWords(mi) {
  const m = Math.max(5, Math.round(driveMinutes(mi) / 5) * 5), h = Math.floor(m / 60);
  return !driveMinutes(mi) ? "" : h ? [`${h} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(" ") : `${m} min`;
}

/* Where a shop is: its own place if the app lists one, or its rink's. */
const whereIs = (shop, rinks) => (placed(shop) ? shop : rinks.get(shop.rink) || null);

/* The rinks you skate at: the ones you chose in Ice, and the ones in your recent sessions and the last one you picked. */
export function myRinks({ myIce = null, sessions = [], last = null } = {}, rinks) {
  const ids = new Set();
  /* Kept as "<rink>|<kind>" (myice.js). */
  for (const k of Array.isArray(myIce) ? myIce : []) if (typeof k === "string") ids.add(k.split("|")[0]);
  for (const s of [...sessions].slice(-60)) if (s?.rink?.id) ids.add(s.rink.id);
  if (last?.id) ids.add(last.id);
  return [...ids].filter((id) => rinks.has(id));
}

/* Each shop with how far it is from the nearest of your rinks, and which; nearest first, then by name. With no rinks
   of yours, by name. */
export function sortShops(shops, rinks, mine) {
  const yours = mine.map((id) => rinks.get(id)).filter(placed);
  const out = shops.map((shop) => {
    const at = whereIs(shop, rinks);
    let best = null;
    if (mine.includes(shop.rink) && shop.atRink) best = { mi: 0, rink: shop.rink };
    else if (placed(at)) for (const r of yours) {
      const mi = roadMiles(at, r);
      if (!best || mi < best.mi) best = { mi, rink: r.id };
    }
    return { ...shop, mi: best ? best.mi : null, nearRink: best?.rink || null, near: Boolean(best && (best.mi <= NEAR_MI || (!shop.far && mine.includes(shop.rink)))) };
  });
  return out.sort((a, b) => (a.mi === null) - (b.mi === null) || (a.mi ?? 0) - (b.mi ?? 0) || a.name.localeCompare(b.name));
}

/* "2.1 mi", or nothing when it's at your rink, there's nothing to measure from, or it wasn't measured (a shop waiting for a second skater). */
export const milesWords = (mi) => (!(mi >= 0.3) ? "" : mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi)} mi`);

/* Which shops a filter shows: near your rinks (all of them, when you have none yet), all, or one service. */
export function filterShops(sorted, filter, haveRinks) {
  if (filter === "near") return haveRinks ? sorted.filter((s) => s.near) : sorted;
  if (SERVICES[filter]) return sorted.filter((s) => s.services.includes(filter));
  return sorted;
}

/* "You sharpened here last": the shop typed on your last sharpening, read loosely. */
export function sharpenedHere(shop, lastShop) {
  const a = String(lastShop || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const b = shop.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return a.length >= 3 && (a.includes(b) || b.includes(a));
}
