/* Warm-up and cool-down (ROADMAP, decided): a short timed routine off the ice, before stepping on and after stepping off.
   Built-in routines in our own words, routines a skater makes from a fixed list of moves and seconds, and the routines
   finished, by day. Saved to the skater's account when signed in (0040, account/records.js), with this phone's copy
   (localStorage) for when there is no signal. The only typed text is a routine's optional name (40 characters), seen
   only by its own skater. Cleaned every time it is read. Pure, so it can be tested. */

export const WARMUP_KEY = "skatelodge.warmup.v1";
export const KINDS = [["warm", "Warm-up"], ["cool", "Cool-down"]];
export const SECONDS = [15, 20, 30, 45, 60, 90, 120];
export const MAX_ROUTINES = 20;
export const MAX_STEPS = 20;
export const MAX_DONE = 1000;
export const MAX_NAME = 40;

/* [id, name, how, one side at a time]. Our own plain words. The ids are checked by the database too (0040). */
export const MOVES = [
  ["march", "March in place", "Lift your knees and swing your arms. Easy pace.", false],
  ["walk", "Walk slowly", "Walk around and let your breathing settle.", false],
  ["jog", "Jog in place", "Light and quick on the balls of your feet.", false],
  ["jacks", "Jumping jacks", "Arms up as your feet go out, down as they come in.", false],
  ["high-knees", "High knees", "Knees up to hip height, one after the other.", false],
  ["butt-kicks", "Heel kicks", "Jog and bring each heel up behind you.", false],
  ["arm-circles", "Arm circles", "Small circles growing bigger. Turn the other way halfway.", false],
  ["leg-swing-front", "Leg swings, front and back", "Hold a wall. Swing one leg forward and back, loose and easy.", true],
  ["leg-swing-side", "Leg swings, side to side", "Face the wall. Swing one leg across and out.", true],
  ["hip-circles", "Hip circles", "Hands on hips, draw big slow circles. Turn the other way halfway.", false],
  ["ankle-circles", "Ankle circles", "Lift one foot and circle the ankle both ways.", true],
  ["squats", "Squats", "Feet apart, sit back and down, then stand tall.", false],
  ["lunges", "Lunges", "Step forward and bend both knees, then step back. Change legs each time.", false],
  ["skater-hops", "Side hops", "Hop from one foot to the other, side to side, and land softly.", false],
  ["two-foot-hops", "Two-foot hops", "Small hops on the spot, landing on the balls of your feet with soft knees.", false],
  ["heel-raises", "Heel raises", "Rise up onto your toes, then lower slowly.", false],
  ["twists", "Standing twists", "Arms in front, turn your shoulders gently side to side.", false],
  ["balance", "Balance on one foot", "Stand tall on one foot, free knee lifted, arms out.", true],
  ["calf", "Calf stretch", "Hands on a wall, one leg back with the heel down.", true],
  ["quad", "Thigh stretch", "Stand on one foot and hold the other ankle behind you.", true],
  ["hamstring", "Back of the leg stretch", "One heel forward, toes up, and lean forward from the hips.", true],
  ["hip-flexor", "Front of the hip stretch", "Kneel on one knee, the other foot forward, and ease your hips forward.", true],
  ["figure-four", "Seat stretch", "Lying down, cross one ankle over the other knee and pull the legs in.", true],
  ["butterfly", "Butterfly stretch", "Sit with the soles of your feet together and let your knees drop.", false],
  ["child-pose", "Folded rest", "Kneel, sit back on your heels and reach your arms forward on the floor.", false],
  ["cat-cow", "Back curls", "On hands and knees, round your back up, then let it dip. Slowly.", false],
  ["shoulder", "Shoulder stretch", "Pull one arm across your chest with the other.", true],
  ["neck", "Neck turns", "Turn your head slowly to look over one shoulder, then the other.", false],
  ["breathe", "Slow breaths", "Stand or sit. Breathe in for 4, out for 6.", false],
];
const MOVE = new Map(MOVES.map(([id, name, how, sides]) => [id, { id, name, how, sides }]));
export const move = (id) => MOVE.get(id) || null;

const step = (m, sec) => ({ move: m, sec });
/* The built-in routines, 5 to 8 minutes each. Their ids start with "b-" so a skater's own can't take one. */
export const BUILT_IN = [
  { id: "b-warm-quick", name: "Quick warm-up", kind: "warm", steps: [step("march", 60), step("arm-circles", 30), step("leg-swing-front", 30), step("leg-swing-side", 30), step("hip-circles", 30), step("ankle-circles", 30), step("squats", 30), step("high-knees", 30), step("twists", 30)] },
  { id: "b-warm-jumps", name: "Jump day warm-up", kind: "warm", steps: [step("jog", 60), step("jacks", 30), step("arm-circles", 30), step("leg-swing-front", 30), step("leg-swing-side", 30), step("lunges", 45), step("squats", 30), step("skater-hops", 30), step("two-foot-hops", 30), step("balance", 45), step("twists", 30)] },
  { id: "b-cool-quick", name: "Quick cool-down", kind: "cool", steps: [step("walk", 45), step("calf", 45), step("quad", 45), step("hamstring", 45), step("hip-flexor", 45), step("shoulder", 30), step("breathe", 45)] },
  { id: "b-cool-long", name: "Long stretch", kind: "cool", steps: [step("walk", 60), step("calf", 60), step("quad", 60), step("hamstring", 60), step("hip-flexor", 60), step("figure-four", 60), step("butterfly", 45), step("child-pose", 45), step("cat-cow", 30)] },
];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9-]{1,64}$/;
export function realDay(d) {
  if (typeof d !== "string" || !DAY.test(d) || d < "2000-01-02" || d > "2099-12-31") return false;
  const t = new Date(d + "T12:00:00");
  return !Number.isNaN(t.getTime()) && isoDay(t) === d;
}
export function isoDay(t) {
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
const isId = (v) => typeof v === "string" && ID.test(v);
const isKind = (k) => k === "warm" || k === "cool";

/* A routine name: no control characters, spaces tidied, at most 40 characters. "" is allowed (no name). */
export const cleanName = (s) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "");

export const emptyWarmup = () => ({ schema: 1, routines: [], done: [] });

function cleanRoutine(r) {
  if (!r || typeof r !== "object" || !isId(r.id) || r.id.startsWith("b-") || !isKind(r.kind) || !Array.isArray(r.steps)) return null;
  const steps = r.steps.filter((s) => s && MOVE.has(s.move) && SECONDS.includes(s.sec)).map((s) => ({ move: s.move, sec: s.sec })).slice(0, MAX_STEPS);
  if (!steps.length) return null;
  return { id: r.id, name: cleanName(r.name), kind: r.kind, steps };
}
function cleanDone(d) {
  if (!d || typeof d !== "object" || !realDay(d.date) || !isKind(d.kind) || !isId(d.routine) || !Number.isInteger(d.sec) || d.sec < 1 || d.sec > 3600) return null;
  return { date: d.date, kind: d.kind, routine: d.routine, sec: d.sec };
}

/* Whatever was stored (or damaged), as a clean record within the limits: each routine id once, finished ones by day. */
export function cleanWarmup(raw) {
  const out = emptyWarmup();
  if (!raw || typeof raw !== "object") return out;
  const seen = new Set();
  out.routines = (Array.isArray(raw.routines) ? raw.routines : []).map(cleanRoutine).filter((r) => r && !seen.has(r.id) && seen.add(r.id)).slice(0, MAX_ROUTINES);
  out.done = (Array.isArray(raw.done) ? raw.done : []).map(cleanDone).filter(Boolean)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-MAX_DONE);
  return out;
}

export const allRoutines = (data) => [...BUILT_IN, ...data.routines];
export const routine = (data, id) => allRoutines(data).find((r) => r.id === id) || null;
export const totalSec = (r) => r.steps.reduce((n, s) => n + s.sec, 0);
export function saveRoutine(data, r) {
  const others = data.routines.filter((x) => x.id !== r.id);
  const at = data.routines.findIndex((x) => x.id === r.id);
  const list = at < 0 ? [...others, r] : [...others.slice(0, at), r, ...others.slice(at)];
  return cleanWarmup({ ...data, routines: list });
}
export const removeRoutine = (data, id) => cleanWarmup({ ...data, routines: data.routines.filter((r) => r.id !== id) });
export const markDone = (data, { date, kind, routine: id, sec }) => cleanWarmup({ ...data, done: [...data.done, { date, kind, routine: id, sec }] });

/* "5 min 30 s", "45 s", "7 min". */
export function length(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return m ? (s ? `${m} min ${s} s` : `${m} min`) : `${s} s`;
}
export function routineName(r) {
  if (r.name) return r.name;
  return r.kind === "warm" ? "My warm-up" : "My cool-down";
}

/* The days finished, newest first, for the last 7 days (today included): "Today: warm-up, 5 min 30 s". */
export function recent(data, today, days = 7) {
  const t = new Date(today + "T12:00:00");
  t.setDate(t.getDate() - (days - 1));
  const from = isoDay(t);
  return data.done.filter((d) => d.date >= from && d.date <= today).reverse();
}
export const doneToday = (data, today, kind) => data.done.some((d) => d.date === today && d.kind === kind);

/* ---------- the step timer ----------
   Worked out from the clock, not counted: the time spent before the last pause plus the time since the last start. A
   locked phone or a slow tab never loses its place; when it comes back, any steps whose time ran out are passed. */

export function startTimer(r, now) {
  return { steps: r.steps.map((s) => ({ ...s })), i: 0, spent: 0, since: now, paused: false };
}
const spentNow = (t, now) => t.spent + (t.paused ? 0 : Math.max(0, now - t.since));
/* Moves on past steps whose time is up. */
export function tick(t, now) {
  let { i, spent } = t;
  let ms = spentNow(t, now);
  while (i < t.steps.length && ms >= t.steps[i].sec * 1000) {
    ms -= t.steps[i].sec * 1000;
    i++;
  }
  spent = ms;
  return { ...t, i, spent, since: now };
}
export const finished = (t) => t.i >= t.steps.length;
export function secLeft(t, now) {
  if (finished(t)) return 0;
  return Math.max(0, Math.ceil((t.steps[t.i].sec * 1000 - spentNow(t, now)) / 1000));
}
/* How far through this step, 0 to 1. */
export function fraction(t, now) {
  if (finished(t)) return 1;
  return Math.min(1, spentNow(t, now) / (t.steps[t.i].sec * 1000));
}
export const pause = (t, now) => (t.paused ? t : { ...tick(t, now), paused: true });
export const resume = (t, now) => (t.paused ? { ...t, paused: false, since: now } : t);
export const next = (t, now) => ({ ...t, i: Math.min(t.steps.length, tick(t, now).i + 1), spent: 0, since: now });
export const back = (t, now) => ({ ...t, i: Math.max(0, tick(t, now).i - (spentNow(t, now) < 3000 ? 1 : 0)), spent: 0, since: now });
/* "Switch sides" for a one-sided move once half its time has gone. */
export function switchNow(t, now) {
  if (finished(t)) return false;
  return Boolean(move(t.steps[t.i].move)?.sides) && fraction(t, now) >= 0.5;
}
/* The seconds a routine actually took the skater through: every step reached, counted whole. */
export const doneSec = (t) => t.steps.slice(0, t.i).reduce((n, s) => n + s.sec, 0);
