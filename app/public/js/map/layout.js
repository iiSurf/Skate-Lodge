/* The rink map's own sums (design/rink-map-final.html, style D in Night ice, approved 2026-12-12). Pure, with no page code,
   so it can be tested: where each rink sits on the rings, which rinks are farther chips, the session tag under a rink,
   the status menu, and what a skater may be shown in each mode. What anyone may see is decided by the database
   (0036_rink_map.sql, rink_map()); this only lays out what it sent. */

/* The statuses: a fixed menu, never typed (SECURITY.md section 1). The same list as the database's. */
export const STATUSES = [
  ["skating", "Just skating"],
  ["together", "Open to skating together"],
  ["coach", "With my coach"],
  ["jumps", "Working on jumps"],
  ["spins", "Working on spins"],
  ["skills", "Edges and skills"],
  ["program", "Running my program"],
  ["quiet", "Heads down"],
];
const STATUS_WORDS = new Map(STATUSES);
export const statusWords = (s) => STATUS_WORDS.get(s) || "";

/* The picture: a 328 by 300 box, your rink in the middle, two rings around it. */
export const BOX = { w: 328, h: 300 };
export const C = { x: 164, y: 152 };
export const INNER = 58;
export const OUTER = 118;
/* Rinks within NEAR_KM sit on the rings (at most MAX_NEAR of them, nearest first); the inner ring is INNER_KM away. */
export const NEAR_KM = 25;
export const INNER_KM = 8;
export const MAX_NEAR = 5;
/* Two rink outlines closer than this are turned apart so their names don't sit on each other. */
const APART = 40;

export function kmBetween(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* Compass bearing from a to b in radians, 0 = north, clockwise. */
function bearing(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return Math.atan2(y, x);
}

/* How far from the middle a rink d km away is drawn: inside the inner ring up to INNER_KM, then out to the outer ring. */
export function ringRadius(km) {
  const d = Math.max(0, Number(km) || 0);
  if (d <= INNER_KM) return 46 + (INNER - 46) * (d / INNER_KM);
  return INNER + (OUTER - 14 - INNER) * Math.min(1, (d - INNER_KM) / (NEAR_KM - INNER_KM));
}

const placed = (r) => r && typeof r.id === "string" && typeof r.name === "string" && Number.isFinite(r.lat) && Number.isFinite(r.lng);

/* The rink in the middle: the one you're sharing at, else the last one this phone checked in at, else the rink nearest
   the middle of them all. Never the phone's own location: that is only read when checking in. */
export function centreRink(rinks, { sharingAt = null, lastId = null } = {}) {
  const list = (rinks || []).filter(placed);
  if (!list.length) return null;
  const by = (id) => list.find((r) => r.id === id) || null;
  if (sharingAt && by(sharingAt)) return by(sharingAt);
  if (lastId && by(lastId)) return by(lastId);
  const mid = { lat: list.reduce((n, r) => n + r.lat, 0) / list.length, lng: list.reduce((n, r) => n + r.lng, 0) / list.length };
  return list.slice().sort((a, b) => kmBetween(mid, a) - kmBetween(mid, b))[0];
}

/* Where every rink goes: { centre, near: [{ id, name, km, x, y, up }], far: [{ id, name, km }] }. North is up. */
export function placeRinks(rinks, centre) {
  const list = (rinks || []).filter(placed);
  const mid = centre && list.find((r) => r.id === centre.id);
  if (!mid) return { centre: null, near: [], far: list.map((r) => ({ id: r.id, name: r.name, km: null })) };
  const others = list.filter((r) => r.id !== mid.id).map((r) => ({ r, km: kmBetween(mid, r), angle: bearing(mid, r) }))
    .sort((a, b) => a.km - b.km || a.r.name.localeCompare(b.r.name));
  const nearOnes = others.filter((o) => o.km <= NEAR_KM).slice(0, MAX_NEAR);
  const near = [];
  for (const o of nearOnes) {
    const radius = ringRadius(o.km);
    let angle = o.angle;
    /* Turn it a little at a time until it is clear of the rinks already placed (at most half a turn). */
    for (let step = 0; step < 18; step++) {
      const x = C.x + radius * Math.sin(angle), y = C.y - radius * Math.cos(angle);
      if (near.every((p) => Math.hypot(p.x - x, p.y - y) >= APART)) break;
      angle += (step % 2 ? -1 : 1) * (Math.PI / 18) * (step + 1);
    }
    const x = Math.round(C.x + radius * Math.sin(angle)), y = Math.round(C.y - radius * Math.cos(angle));
    near.push({ id: o.r.id, name: o.r.name, km: Math.round(o.km * 10) / 10, x, y, up: y < C.y });
  }
  const nearIds = new Set(near.map((n) => n.id));
  const far = others.filter((o) => !nearIds.has(o.r.id)).map((o) => ({ id: o.r.id, name: o.r.name, km: Math.round(o.km) }));
  return { centre: { id: mid.id, name: mid.name }, near, far };
}

/* "8:45 pm", from "20:45". */
export function clockWords(hhmm, { ampm = true } = {}) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ""));
  if (!m) return "";
  const h = Number(m[1]), min = m[2];
  const h12 = h % 12 || 12;
  return `${h12}${min === "00" && !ampm ? "" : `:${min}`}${ampm ? (h < 12 ? " am" : " pm") : ""}`;
}

const KINDS = { freestyle: "Freestyle", public: "Public", stick: "Stick and puck", learn: "Learn to skate", adult: "Adult skate" };
const kindWords = (s) => KINDS[s.kind] || "Session";

/* The small line under a rink while sharing: the session on now ("Freestyle till 9") or the next one today ("Public at
   7:30"). Public schedule information only. now is { date: "YYYY-MM-DD", time: "HH:MM" } in the rinks' own time. */
export function sessionTag(sessions, rinkId, now) {
  const today = (sessions || []).filter((s) => s && s.rinkId === rinkId && s.date === now?.date && /^\d{2}:\d{2}$/.test(s.start) && /^\d{2}:\d{2}$/.test(s.end))
    .sort((a, b) => a.start.localeCompare(b.start));
  const on = today.find((s) => s.start <= now.time && s.end > now.time);
  if (on) return `${kindWords(on)} till ${clockWords(on.end, { ampm: false })}`;
  const next = today.find((s) => s.start > now.time);
  return next ? `${kindWords(next)} at ${clockWords(next.start, { ampm: false })}` : "";
}

/* How long "I am here" lasts: to 15 minutes after the session on now ends, else 2 hours; 15 minutes to 3 hours. The
   database holds it to 3 hours from the check-in whatever is asked. */
export function minutesToStay(sessions, rinkId, now) {
  const on = (sessions || []).find((s) => s && s.rinkId === rinkId && s.date === now?.date && s.start <= now.time && s.end > now.time);
  if (!on) return 120;
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return Math.max(15, Math.min(180, mins(on.end) - mins(now.time) + 15));
}

/* What the map shows, from rink_map()'s answer. Not sharing: rinks only. Sharing with friends: approved friends' faces,
   no counts. Sharing with everyone (18 and over): counts, faces and session tags. */
export function mapMode(map) {
  if (!map || map.on !== true) return "off";
  if (!map.me || typeof map.me.rink !== "string") return "none";
  return map.me.audience === "everyone" && map.adult === true ? "everyone" : "friends";
}

/* The people the database sent, by rink: Map(rinkId -> [{ username, colour, status, friend }]). Anything not shaped right
   is dropped. */
export function peopleByRink(people) {
  const out = new Map();
  for (const p of Array.isArray(people) ? people : []) {
    if (!p || typeof p.rink !== "string" || typeof p.username !== "string" || !/^[a-z0-9_]{3,20}$/.test(p.username)) continue;
    const list = out.get(p.rink) || [];
    list.push({ username: p.username, colour: safeColour(p.colour), status: STATUS_WORDS.has(p.status) ? p.status : "skating", friend: p.friend === true });
    out.set(p.rink, list);
  }
  return out;
}

export const safeColour = (c) => (typeof c === "string" && /^#[0-9a-f]{6}$/.test(c) ? c : "#8fd0ff");

/* "Ends at 8:45 pm" in the phone's own time. */
export function endsWords(until) {
  const t = new Date(until);
  if (Number.isNaN(t.getTime())) return "";
  return t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();
}
