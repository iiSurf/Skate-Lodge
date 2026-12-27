/* The program planner's logic (the owner, 2026-12-05 and 2026-12-06, design/program-planner.html): one program, two
   views, the rink (a drawn path with each element placed on it) and the timeline (each element at its time in the music).
   Pure, with no page code, so it can be tested. Grown from MySkate's competition planner (Artifact 2, js/compete.js).

   Like MySkate it never claims an event's rules: the length and the elements are whatever the skater enters. Base values
   are read from the ISU's table for this season and only for elements we can match to it plainly; anything else shows
   no value rather than a guess. Programs are kept on this phone, cleaned every time they are read, and in the skater's account when signed in
   (account/records.js). */

import { cleanMusic, cleanRuns, dayOk } from "../music/clean.js";

/* The rink is drawn on a 200 by 100 grid, the shape of a rink of about 200 by 100 feet. */
export const W = 200, H = 100;

export const LIMITS = { programs: 40, elements: 30, moments: 20, path: 400, peaks: 200, name: 60, text: 60, codes: 3, lengthMin: 20, lengthMax: 600 };

export const KINDS = [
  { id: "free", name: "Free skate" },
  { id: "short", name: "Short program" },
  { id: "showcase", name: "Showcase" },
  { id: "exhibition", name: "Exhibition" },
  { id: "rhythm", name: "Rhythm dance" },
  { id: "freedance", name: "Free dance" },
  { id: "pairs", name: "Pairs" },
  { id: "other", name: "Other" },
];
const KIND_IDS = KINDS.map((k) => k.id);
export const kindName = (id) => (KINDS.find((k) => k.id === id) || KINDS[KINDS.length - 1]).name;

/* Jump, spin and step colours match the drawing; "move" covers moves, poses and anything else. */
export const TYPES = [
  { id: "jump", name: "Jump", dur: 3 },
  { id: "spin", name: "Spin", dur: 8 },
  { id: "steps", name: "Steps", dur: 20 },
  { id: "move", name: "Move or pose", dur: 4 },
];
const TYPE_IDS = TYPES.map((t) => t.id);
export const typeOf = (id) => TYPES.find((t) => t.id === id) || TYPES[3];

/* ISU Communication 2786, Singles and Pairs Scale of Values 2026-27 (posted by U.S. Figure Skating 2026-06-03, read
   2026-12-06): the BASE column only, for the elements a skater at our levels is likely to plan. Everything else on the
   table is left out rather than copied by hand. Names are ours, in plain words. */
export const SOV_SOURCE = { label: "ISU Communication 2786, Scale of Values, 2026 to 2027", season: "2026 to 2027", read: "2026-12-06" };
export const SOV = {
  "1T": { name: "Toe loop", type: "jump", base: 0.4 },
  "1S": { name: "Salchow", type: "jump", base: 0.4 },
  "1Lo": { name: "Loop", type: "jump", base: 0.5 },
  "1F": { name: "Flip", type: "jump", base: 0.5 },
  "1Lz": { name: "Lutz", type: "jump", base: 0.6 },
  "1A": { name: "Axel", type: "jump", base: 1.1 },
  "1Eu": { name: "Euler (in a combination)", type: "jump", base: 0 },
  "2T": { name: "Double toe loop", type: "jump", base: 1.3 },
  "2S": { name: "Double Salchow", type: "jump", base: 1.3 },
  "2Lo": { name: "Double loop", type: "jump", base: 1.7 },
  "2F": { name: "Double flip", type: "jump", base: 1.8 },
  "2Lz": { name: "Double Lutz", type: "jump", base: 2.1 },
  "USpB": { name: "Upright spin", type: "spin", base: 1.2 },
  "LSpB": { name: "Layback spin", type: "spin", base: 1.4 },
  "CSpB": { name: "Camel spin", type: "spin", base: 1.3 },
  "SSpB": { name: "Sit spin", type: "spin", base: 1.3 },
  "CoSpB": { name: "Combination spin", type: "spin", base: 1.8 },
  "StSqB": { name: "Step sequence", type: "steps", base: 1.6 },
  "ChSq1": { name: "Choreographic sequence", type: "steps", base: 3.5 },
};
export const isJumpCode = (c) => SOV[c]?.type === "jump";

/* Our skill list's jumps and spins that match one ISU element plainly. A skill missing here (a waltz jump, a half
   flip, a beginning backspin, an "or" choice) has no base value on that table, and the planner says so. */
export const SKILL_CODES = {
  "pre-free-skate.one-foot-upright-spin": ["USpB"],
  "free-skate-1.upright-spin-back-xovers": ["USpB"],
  "free-skate-1.toe-loop": ["1T"],
  "free-skate-2.salchow": ["1S"],
  "free-skate-3.loop-jump": ["1Lo"],
  "free-skate-4.sit-spin": ["SSpB"],
  "free-skate-4.flip": ["1F"],
  "free-skate-5.camel-spin": ["CSpB"],
  "free-skate-5.lutz": ["1Lz"],
  "free-skate-5.loop-loop": ["1Lo", "1Lo"],
  "free-skate-6.camel-sit-combo": ["CoSpB"],
};
export const typeForCat = (cat) => (cat === "jumps" ? "jump" : cat === "spins" ? "spin" : "move");

const num = (v, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
/* Every control character (the account refuses them too, 0028) and line or paragraph separators become spaces, and the
   length is counted in whole characters, so an emoji is never cut in half. */
const text = (v, max) => (typeof v === "string" ? [...v.replace(/[\p{Cc}\u2028\u2029]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, max).join("").trim() : "");
const idOk = (v) => typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v);
const r1 = (n) => Math.round(n * 10) / 10;

/* ---------- cleaning ---------- */

export function cleanElement(e) {
  if (!e || typeof e !== "object" || !idOk(e.id)) return null;
  const codes = Array.isArray(e.codes) ? e.codes.filter((c) => typeof c === "string" && SOV[c]).slice(0, LIMITS.codes) : [];
  const name = text(e.name, LIMITS.text) || codesName(codes);
  if (!name) return null;
  const x = num(e.x, 0, W), y = num(e.y, 0, H);
  const placed = x !== null && y !== null;
  const at = num(e.at, 0, LIMITS.lengthMax);
  const type = TYPE_IDS.includes(e.type) ? e.type : codes.length ? SOV[codes[0]].type : "move";
  return {
    id: e.id, name, type, codes,
    skillId: typeof e.skillId === "string" && /^[a-z0-9.-]{1,80}$/.test(e.skillId) ? e.skillId : "",
    x: placed ? r1(x) : null, y: placed ? r1(y) : null,
    at: at === null ? null : Math.round(at),
    dur: Math.round(num(e.dur, 1, 60) ?? typeOf(type).dur),
  };
}

export function cleanMoment(m) {
  if (!m || typeof m !== "object" || !idOk(m.id)) return null;
  const at = num(m.at, 0, LIMITS.lengthMax), t = text(m.text, 30);
  return at === null || !t ? null : { id: m.id, at: Math.round(at), text: t };
}

export function cleanPoint(p) {
  if (!Array.isArray(p) || p.length !== 2) return null;
  const x = num(p[0], 0, W), y = num(p[1], 0, H);
  return x === null || y === null ? null : [r1(x), r1(y)];
}

export function cleanProgram(p) {
  if (!p || typeof p !== "object" || !idOk(p.id)) return null;
  const once = (list, fn, max) => {
    const seen = new Set(), out = [];
    for (const v of Array.isArray(list) ? list : []) {
      const c = fn(v);
      if (!c || seen.has(c.id)) continue;
      seen.add(c.id), out.push(c);
      if (out.length >= max) break;
    }
    return out;
  };
  const path = (Array.isArray(p.path) ? p.path : []).map(cleanPoint).filter(Boolean).slice(0, LIMITS.path);
  const peaks = (Array.isArray(p.peaks) ? p.peaks : []).map((v) => num(v, 0, 1)).filter((v) => v !== null).slice(0, LIMITS.peaks).map((v) => Math.round(v * 100) / 100);
  return {
    id: p.id,
    name: text(p.name, LIMITS.name) || "My program",
    kind: KIND_IDS.includes(p.kind) ? p.kind : "free",
    lengthSec: Math.round(num(p.lengthSec, LIMITS.lengthMin, LIMITS.lengthMax) ?? 90),
    event: text(p.event, LIMITS.name),
    /* A day on the calendar, as the account checks it: 30 February made the account refuse the program every time (sweep, 2026-12-13). */
    eventDate: dayOk(p.eventDate) ? p.eventDate : "",
    path: path.length >= 2 ? path : [],
    elements: once(p.elements, cleanElement, LIMITS.elements),
    moments: once(p.moments, cleanMoment, LIMITS.moments),
    peaks,
    /* The music room's settings and run-throughs (music/clean.js); the music file itself stays on the phone. */
    music: cleanMusic(p.music),
    runs: cleanRuns(p.runs),
    updated: typeof p.updated === "string" ? p.updated.slice(0, 30) : "",
    /* The account this program was last saved to, so a program deleted on another phone isn't sent back
       (account/records.js). Empty until it is. */
    acct: typeof p.acct === "string" && /^[A-Za-z0-9-]{1,80}$/.test(p.acct) ? p.acct : "",
    /* The time of the copy that account has, as far as this phone knows. The same as `updated`: not changed here since. */
    ...(typeof p.synced === "string" && p.synced ? { synced: p.synced.slice(0, 30) } : {}),
  };
}

export function cleanPrograms(raw) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.programs) ? raw.programs : [];
  const seen = new Set(), out = [];
  for (const p of list) {
    const c = cleanProgram(p);
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id), out.push(c);
    if (out.length >= LIMITS.programs) break;
  }
  return out;
}

/* ---------- names and values ---------- */

export function codesName(codes) {
  const names = codes.map((c) => SOV[c]?.name).filter(Boolean);
  if (!names.length) return "";
  return names.map((n, i) => (i ? n.toLowerCase().replace(/^double /, "double ") : n)).join(" + ");
}

/* An element's base value: the sum of its matched codes, or null when we have nothing plain to match it to. */
export function baseOf(e) {
  if (!e.codes || !e.codes.length) return null;
  return Math.round(e.codes.reduce((s, c) => s + (SOV[c]?.base || 0), 0) * 100) / 100;
}

export function baseTotal(p) {
  let total = 0, matched = 0;
  for (const e of p.elements) {
    const b = baseOf(e);
    if (b !== null) (total += b, matched++);
  }
  return { total: Math.round(total * 100) / 100, matched, count: p.elements.length };
}

export const fmtBase = (n) => (n === null || n === undefined ? "–" : n.toFixed(2));

/* ---------- time ---------- */

export function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/* "1:40", "1.40", "1 40" and "140" are all 1:40, since a phone's number pad has no colon (2026-12-26); "75" and "175" are
   seconds. Anything else gives null. */
export function parseTime(t) {
  const typed = String(t ?? "").trim().replace(/^(\d{1,2})([0-5]\d)$/, "$1:$2");
  const m = typed.match(/^(?:(\d{1,2})[:.\s])?(\d{1,3})$/);
  if (!m) return null;
  const sec = m[1] !== undefined ? Number(m[1]) * 60 + Number(m[2]) : Number(m[2]);
  if (m[1] !== undefined && Number(m[2]) > 59) return null;
  return sec <= LIMITS.lengthMax ? sec : null;
}

/* ---------- the path ---------- */

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/* Fewer points for the same shape (Ramer-Douglas-Peucker), so a drawn path stays small to keep. */
export function simplify(points, tol = 0.8) {
  if (points.length < 3) return points.slice();
  const seg = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (!l) return dist(p, a);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let far = -1, at = -1;
    for (let k = i + 1; k < j; k++) {
      const d = seg(points[k], points[i], points[j]);
      if (d > far) (far = d, at = k);
    }
    if (far > tol) (keep[at] = 1, stack.push([i, at], [at, j]));
  }
  return points.filter((_, k) => keep[k]);
}

/* A smooth SVG path through the points (Catmull-Rom turned into curves). */
export function smoothD(points) {
  if (points.length < 2) return "";
  const f = (n) => Math.round(n * 10) / 10;
  let d = `M${f(points[0][0])},${f(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i], p1 = points[i], p2 = points[i + 1], p3 = points[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}

export function pathLength(path) {
  let l = 0;
  for (let i = 1; i < path.length; i++) l += dist(path[i - 1], path[i]);
  return l;
}

/* The closest place on the path to (x, y): the point, how far along the path it is (0 to 1), and how far away. */
export function nearest(path, x, y) {
  if (path.length < 2) return null;
  const total = pathLength(path) || 1;
  let best = null, run = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
    const px = a[0] + t * dx, py = a[1] + t * dy, d = Math.hypot(x - px, y - py);
    if (!best || d < best.d) best = { x: px, y: py, d, along: (run + t * l) / total, i };
    run += l;
  }
  return best;
}

/* The point a share of the way along the path, and which way it is heading there (radians). */
export function pointAt(path, share) {
  if (path.length < 2) return null;
  const goal = Math.max(0, Math.min(1, share)) * pathLength(path);
  let run = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = dist(a, b);
    if (run + l >= goal || i === path.length - 1) {
      const t = l ? Math.min(1, (goal - run) / l) : 0;
      return { x: a[0] + t * (b[0] - a[0]), y: a[1] + t * (b[1] - a[1]), angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    run += l;
  }
  return null;
}

/* Where to draw direction arrows: every so often along the path. */
export function arrows(path, every = 0.12) {
  const out = [];
  if (path.length < 2 || pathLength(path) < 20) return out;
  for (let s = every / 2; s < 1; s += every) out.push(pointAt(path, s));
  return out;
}

/* How far along the path each placed element is, or null when it is off the path or there is no path. */
export function alongOf(p, e) {
  if (e.x === null || p.path.length < 2) return null;
  const n = nearest(p.path, e.x, e.y);
  return n && n.d <= 8 ? n.along : null;
}

/* Elements in skating order: by time when timed, else by their place along the path, else as added. */
export function ordered(p) {
  const key = (e, i) => {
    if (e.at !== null) return e.at / p.lengthSec;
    const a = alongOf(p, e);
    return a !== null ? a : 2 + i / 1000;
  };
  return p.elements.map((e, i) => ({ e, k: key(e, i), i })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.e);
}

/* ---------- the timeline ---------- */

/* Each element's time: its own when set, otherwise a suggestion from its place along the path. */
export function timeOf(p, e) {
  if (e.at !== null) return { at: e.at, suggested: false };
  const a = alongOf(p, e);
  return { at: a === null ? null : Math.round(a * Math.max(0, p.lengthSec - e.dur)), suggested: true };
}

/* Pairs of elements whose times run into each other, and the first free second after the earlier one. */
export function overlaps(p) {
  const timed = p.elements.map((e) => ({ e, at: timeOf(p, e).at })).filter((x) => x.at !== null).sort((a, b) => a.at - b.at);
  const out = [];
  for (let i = 1; i < timed.length; i++) {
    const a = timed[i - 1], b = timed[i], end = a.at + a.e.dur;
    if (b.at < end) out.push({ first: a.e, second: b.e, by: end - b.at, freeAt: end });
  }
  return out;
}

/* Elements that end after the music does. */
export const pastEnd = (p) => p.elements.filter((e) => { const t = timeOf(p, e).at; return t !== null && t + e.dur > p.lengthSec; });

/* ---------- watching ---------- */

/* Where the skater is at a second of the program: elements with a place on the path anchor time to place, and between
   anchors the skater moves along the path at an even pace. The current element is the one being done at that second. */
export function watchAt(p, sec) {
  if (p.path.length < 2) return null;
  const anchors = [{ t: 0, a: 0 }];
  for (const e of p.elements) {
    const a = alongOf(p, e), t = timeOf(p, e).at;
    if (a !== null && t !== null) anchors.push({ t, a });
  }
  anchors.push({ t: p.lengthSec, a: 1 });
  anchors.sort((x, y) => x.t - y.t);
  /* Keep the skater going forward only: an anchor behind the last one is dropped. */
  const fwd = [anchors[0]];
  for (const x of anchors.slice(1)) if (x.a >= fwd[fwd.length - 1].a && x.t >= fwd[fwd.length - 1].t) fwd.push(x);
  let share = 1;
  for (let i = 1; i < fwd.length; i++) {
    if (sec <= fwd[i].t) {
      const span = fwd[i].t - fwd[i - 1].t;
      share = fwd[i - 1].a + (span ? (sec - fwd[i - 1].t) / span : 1) * (fwd[i].a - fwd[i - 1].a);
      break;
    }
  }
  const at = pointAt(p.path, share);
  /* Two at once: the one that started last. */
  const now = p.elements.filter((e) => { const t = timeOf(p, e).at; return t !== null && sec >= t && sec < t + e.dur; }).sort((a, b) => timeOf(p, a).at - timeOf(p, b).at).pop() || null;
  return { ...at, share, now };
}

/* ---------- the music's shape ---------- */

/* The loudness of a decoded track in n pieces, 0 to 1, for drawing only. The track itself is never kept or played. */
export function peaksOf(samples, n = LIMITS.peaks) {
  if (!samples || !samples.length) return [];
  const size = Math.max(1, Math.floor(samples.length / n)), out = [];
  let top = 0;
  for (let i = 0; i < n; i++) {
    let m = 0;
    const from = i * size, to = Math.min(samples.length, from + size);
    for (let k = from; k < to; k += 16) m = Math.max(m, Math.abs(samples[k]));
    out.push(m), (top = Math.max(top, m));
  }
  return out.map((v) => Math.round((top ? v / top : 0) * 100) / 100);
}

/* ---------- changes ---------- */

export function newProgram({ name = "", kind = "free", lengthSec = 90 } = {}, makeId) {
  return cleanProgram({ id: makeId(), name: name || kindName(kind), kind, lengthSec, path: [], elements: [], moments: [], updated: new Date().toISOString() });
}

export function addElement(p, fields, makeId) {
  if (p.elements.length >= LIMITS.elements) return p;
  const e = cleanElement({ id: makeId(), at: null, x: null, y: null, ...fields });
  return e ? { ...p, elements: [...p.elements, e] } : p;
}

export function updateElement(p, id, patch) {
  return { ...p, elements: p.elements.map((e) => (e.id === id ? cleanElement({ ...e, ...patch }) || e : e)) };
}

export const removeElement = (p, id) => ({ ...p, elements: p.elements.filter((e) => e.id !== id) });

/* Place an element where the skater tapped, snapped onto the path when it's close. */
export function placeElement(p, id, x, y) {
  const n = p.path.length >= 2 ? nearest(p.path, x, y) : null;
  const at = n && n.d <= 10 ? [n.x, n.y] : [x, y];
  return updateElement(p, id, { x: at[0], y: at[1] });
}

/* How close a stroke must start to the path to change it, on the 200 by 100 rink. */
export const NEAR = 8;

/* A stroke drawn on the rink changes the path without throwing it away (the owner, 2026-12-06: drawing again must not
   delete what was drawn, because nobody knows a program exactly before planning it). Where the stroke starts decides:
   - no path yet: it becomes the path ("new");
   - at the path's end: it carries the path on ("extend");
   - on the path and back onto it: it redraws just that part ("part");
   - on the path near its start and off it: a new beginning ("start");
   - on the path elsewhere and off it: a new ending from there ("ending");
   - away from the path: nothing changes ("away"), so a stray tap never loses work.
   Returns { path, how }. */
export function editPath(path, stroke) {
  const pts = simplify(stroke.map(cleanPoint).filter(Boolean));
  if (pts.length < 2) return { path, how: "none" };
  const fit = (list) => {
    let out = list, tol = 0.8;
    while (out.length > LIMITS.path && tol < 20) out = simplify(list, (tol *= 1.6));
    return out.slice(0, LIMITS.path);
  };
  if (path.length < 2) return { path: fit(pts), how: "new" };
  const first = pts[0], lastP = pts[pts.length - 1], end = path[path.length - 1];
  if (dist(first, end) <= NEAR) return { path: fit([...path, ...pts.slice(1)]), how: "extend" };
  if (dist(lastP, path[0]) <= NEAR && nearest(path, first[0], first[1]).d > NEAR) return { path: fit([...pts.slice(0, -1), ...path]), how: "start" };
  const a = nearest(path, first[0], first[1]);
  if (a.d > NEAR) return { path, how: "away" };
  const b = nearest(path, lastP[0], lastP[1]);
  const pt = (n) => [r1(n.x), r1(n.y)];
  if (b.d <= NEAR && Math.abs(b.along - a.along) > 0.01) {
    const [lo, hi, mid] = a.along < b.along ? [a, b, pts] : [b, a, [...pts].reverse()];
    return { path: fit([...path.slice(0, lo.i), pt(lo), ...mid.slice(1, -1), pt(hi), ...path.slice(hi.i)]), how: "part" };
  }
  if (a.along < 0.08) return { path: fit([...[...pts].reverse(), ...path.slice(a.i)]), how: "start" };
  return { path: fit([...path.slice(0, a.i), pt(a), ...pts.slice(1)]), how: "ending" };
}

/* Bend the path by moving one of its points. */
export function movePoint(path, i, x, y) {
  const q = cleanPoint([x, y]);
  if (!q || i < 0 || i >= path.length) return path;
  return path.map((p, k) => (k === i ? q : p));
}

export function setPath(p, points) {
  const path = simplify(points.map(cleanPoint).filter(Boolean)).slice(0, LIMITS.path);
  return { ...p, path: path.length >= 2 ? path : [] };
}

export function addMoment(p, at, words, makeId) {
  if (p.moments.length >= LIMITS.moments) return p;
  const m = cleanMoment({ id: makeId(), at, text: words });
  return m ? { ...p, moments: [...p.moments, m].sort((a, b) => a.at - b.at) } : p;
}

export const removeMoment = (p, id) => ({ ...p, moments: p.moments.filter((m) => m.id !== id) });

/* What's done, for the list of programs. */
export function status(p) {
  const timed = p.elements.filter((e) => e.at !== null).length;
  return { path: p.path.length >= 2, elements: p.elements.length, placed: p.elements.filter((e) => e.x !== null).length, timed };
}

/* A skater's skills as things to put in a program: the ones they practice first, then the free skate levels' (most programs
   are made of them), then the rest. A move that's in more than one of the lists shows once. practiced: a Map or Set by id. */
export function elementsFirst(skills, practiced) {
  const seen = new Set(), place = (s) => (practiced?.has(s.id) ? 0 : s.levelKey.startsWith("lts-freeskate/") ? 1 : 2);
  return [...skills].sort((a, b) => place(a) - place(b) || a.order - b.order).filter((s) => {
    const name = s.name.toLowerCase().split(" (")[0];
    return !seen.has(name) && seen.add(name);
  });
}
