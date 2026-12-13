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
export const NEAR_KM = 30;
export const INNER_KM = 10;
export const MAX_NEAR = 5;
/* What a rink takes up on the picture, for keeping names off each other: its outline, and its name above it (rinks north of
   the middle) or below it, at its widest (name, count and three faces, with the session tag). */
const FIXED = [
  { x0: C.x - 30, x1: C.x + 30, y0: C.y - 18, y1: C.y + 18 },
  { x0: C.x - 66, x1: C.x + 66, y0: C.y + 20, y1: C.y + 54 },
];
/* The short name on the rings, so more rinks fit: the words every rink has taken out ("Kent Valley Ice Centre" is "Kent
   Valley"). The full name is in the chips, the list, the sheets and what a screen reader says. */
const PLAIN = new Set(["ice", "centre", "center", "arena", "community", "iceplex", "rink", "rinks", "recreation", "skating"]);
export function mapName(name) {
  const short = String(name || "").split(/\s+/).filter((w) => w && !PLAIN.has(w.toLowerCase())).join(" ");
  const n = short || String(name || "");
  return n.length > 20 ? `${n.slice(0, 19)}…` : n;
}

export function rinkBoxes(name, x, y, up = y < C.y) {
  const short = mapName(name).length;
  const w = short * 7.3 + 30 + 43;
  const lx0 = Math.max(4, Math.min(BOX.w - 4 - w, x - w / 2));
  return [
    { x0: x - 20, x1: x + 20, y0: y - 12, y1: y + 12 },
    { x0: lx0, x1: lx0 + w, y0: up ? y - 52 : y + 13, y1: up ? y - 14 : y + 50 },
  ];
}
const area = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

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
  if (d <= INNER_KM) return 50 + (INNER - 50) * (d / INNER_KM);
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
  const near = [];
  const taken = [...FIXED];
  for (const o of others.filter((x) => x.km <= NEAR_KM)) {
    if (near.length >= MAX_NEAR) break;
    const base = ringRadius(o.km);
    /* Its true direction first, with its name above it north of the middle and below it south. If that would sit on
       something already placed: the name on the other side, a little in or out, then turned a little either way (never
       more than 50 degrees, so it still points the right way). */
    let best = null;
    for (let step = 0; step <= 10 && !(best && best.cost === 0); step++) {
      const turn = (step % 2 ? -1 : 1) * Math.ceil(step / 2) * (Math.PI / 18);
      for (const radius of [base, base + 12, base - 12, base + 24, base - 24, base + 36, base + 48]) {
        if (radius < 50 || radius > OUTER - 6) continue;
        const x = Math.round(C.x + radius * Math.sin(o.angle + turn)), y = Math.round(C.y - radius * Math.cos(o.angle + turn));
        for (const up of y < C.y ? [true, false] : [false, true]) {
          const boxes = rinkBoxes(o.r.name, x, y, up);
          const out = Math.max(0, -boxes[1].y0) + Math.max(0, boxes[1].y1 - BOX.h);
          const cost = boxes.reduce((n, bx) => n + taken.reduce((m, t) => m + area(bx, t), 0), 0) + out * 100;
          if (!best || cost < best.cost) best = { x, y, up, boxes, cost };
          if (cost === 0) break;
        }
        if (best.cost === 0) break;
      }
    }
    /* No clear place that still points the right way: it goes with the farther rinks, as a chip, rather than sit on
       another name. */
    if (best.cost > 0) continue;
    taken.push(...best.boxes);
    near.push({ id: o.r.id, name: o.r.name, km: Math.round(o.km * 10) / 10, x: best.x, y: best.y, up: best.up });
  }
  const nearIds = new Set(near.map((n) => n.id));
  const far = others.filter((o) => !nearIds.has(o.r.id)).map((o) => ({ id: o.r.id, name: o.r.name, km: Math.round(o.km * 10) / 10 }));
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
   no counts. Sharing with everyone (18 and over, and only while its own switch is on; "Friends only for now", the owner,
   2026-12-12): counts, faces and session tags. */
export function mapMode(map) {
  if (!map || map.on !== true) return "off";
  if (!map.me || typeof map.me.rink !== "string") return "none";
  return map.me.audience === "everyone" && map.adult === true && map.everyone === true ? "everyone" : "friends";
}

/* Whether the check-in sheet offers "Everyone sharing" at all: 18 and over, and its switch on. */
export const offersEveryone = (map) => map?.on === true && map.adult === true && map.everyone === true;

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
