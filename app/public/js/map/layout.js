/* The rink map's own sums (design/rink-map-night.jpg, the owner's yes 2026-12-24). Pure, with no page code, so it can be
   tested: each rink's short name and color, which come first in the list, the session on now, the status menu, where the
   names go on the picture, and what a skater may be shown in each mode. What anyone may see is decided by the database
   (0036_rink_map.sql, rink_map()); this only lays out what it sent. */

/* The statuses: a fixed menu, never typed (SECURITY.md section 1). The same list as the database's. */
export const STATUSES = [
  ["skating", "Just skating"],
  ["together", "Happy to skate together"],
  ["coach", "With my coach"],
  ["jumps", "Working on jumps"],
  ["spins", "Working on spins"],
  ["skills", "Edges and skills"],
  ["program", "Running my program"],
  ["quiet", "Here to focus"],
];
const STATUS_WORDS = new Map(STATUSES);
export const statusWords = (s) => STATUS_WORDS.get(s) || "";

/* The short name on the map: the words every rink has taken out ("Kent Valley Ice Centre" is "Kent Valley", "Sno-King Ice
   Arena Renton" is "Renton"). The full name is in the list and in what a screen reader says. */
const PLAIN = new Set(["ice", "centre", "center", "arena", "community", "iceplex", "rink", "rinks", "recreation", "skating", "sno-king"]);
export function mapName(name) {
  const short = String(name || "").split(/\s+/).filter((w) => w && !PLAIN.has(w.toLowerCase())).join(" ");
  const n = short || String(name || "");
  return n.length > 20 ? `${n.slice(0, 19)}…` : n;
}

/* On a tile there's room for whose rink it is: "Sno-King Renton". */
export const tileName = (name) => (/^sno-king\b/i.test(name || "") ? `Sno-King ${mapName(name)}` : mapName(name));

/* Each rink's own color on the map. */
const COLORS = { kent: "#5b8dff", bremerton: "#3fd6a6", kraken: "#4fe0e6", "snoking-renton": "#b18cff", "snoking-snoqualmie": "#ffb15c", "snoking-kirkland": "#ff8fc0", "tacoma-twin": "#ffd166", sprinker: "#7cc4ff",
  bellevue: "#8df0c0", lynnwood: "#c9b8ff", olympicview: "#ff9f8a", everett: "#9fd3f5" };
export const rinkColor = (id) => COLORS[id] || "#9fb4ff";

export function kmBetween(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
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

/* The list's order: your rink (or the middle one) first, then nearest first. */
export function nearFirst(rinks, centre) {
  const list = (rinks || []).filter(placed), mid = centre && list.find((r) => r.id === centre.id);
  if (!mid) return list;
  return list.map((r) => ({ ...r, km: Math.round(kmBetween(mid, r) * 10) / 10 })).sort((a, b) => a.km - b.km || a.name.localeCompare(b.name));
}

/* Which side of each rink its name goes: under it when there's room, else beside it or over it, clear of the other names
   and of the friends' faces. spots: [{ id, x, y, low, half, w, h, pin: { w, h } | null }] in CSS pixels, w and h the size of
   its words. Gives Map(id -> "below" | "left" | "right" | "above"). Nearest the eye first, since those are the biggest. */
export function sides(spots) {
  const out = new Map(), taken = [], hit = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  for (const s of spots) {
    taken.push({ id: s.id, x0: s.x - s.half, x1: s.x + s.half, y0: s.y - (s.low - s.y) * 0.8, y1: s.low });
    if (s.pin) taken.push({ id: s.id, x0: s.x - s.pin.w / 2, x1: s.x + s.pin.w / 2, y0: s.y - 8 - s.pin.h, y1: s.y - 4 });
  }
  for (const s of [...spots].sort((a, b) => b.y - a.y)) {
    const boxes = [["below", s.x - s.w / 2, s.low], ["right", s.x + s.half + 4, s.y - s.h / 2], ["left", s.x - s.half - 4 - s.w, s.y - s.h / 2], ...(s.pin ? [] : [["above", s.x - s.w / 2, 2 * s.y - s.low - s.h]])];
    let best = null;
    boxes.forEach(([side, x, y], i) => {
      const b = { id: s.id, x0: x, x1: x + s.w, y0: y, y1: y + s.h }, cost = taken.reduce((n, t) => n + (t.id === s.id && !t.words ? 0 : hit(b, t)), 0) + i * 14;
      if (!best || cost < best.cost) best = { side, b, cost };
    });
    taken.push({ ...best.b, words: true });
    out.set(s.id, best.side);
  }
  return out;
}

/* "8:45 pm", from "20:45". */
export function clockWords(hhmm, { ampm = true } = {}) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ""));
  if (!m) return "";
  const h = Number(m[1]), min = m[2];
  const h12 = h % 12 || 12;
  return `${h12}${min === "00" && !ampm ? "" : `:${min}`}${ampm ? (h < 12 ? " am" : " pm") : ""}`;
}

const KINDS = { freestyle: "Freestyle", public: "Public", stick: "Stick and puck", learn: "Learn to skate", adult: "Adult skate", collegiate: "Collegiate" };
const kindWords = (s) => KINDS[s.kind] || "Session";

/* The session on now at a rink ({ kind: "Freestyle", when: "Until 9" }), or the next one today ({ kind: "Public", when: "At
   7:30" }), or null. Public schedule information only. now is { date: "YYYY-MM-DD", time: "HH:MM" } in the rinks' own
   time. */
export function sessionNow(sessions, rinkId, now) {
  const today = (sessions || []).filter((s) => s && s.rinkId === rinkId && s.date === now?.date && /^\d{2}:\d{2}$/.test(s.start) && /^\d{2}:\d{2}$/.test(s.end))
    .sort((a, b) => a.start.localeCompare(b.start));
  const on = today.find((s) => s.start <= now.time && s.end > now.time);
  if (on) return { kind: kindWords(on), when: `Until ${clockWords(on.end, { ampm: false })}` };
  const next = today.find((s) => s.start > now.time);
  return next ? { kind: kindWords(next), when: `At ${clockWords(next.start, { ampm: false })}` } : null;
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
