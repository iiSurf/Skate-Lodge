/* What built up to a first, and the stamps on its card, worked out from the phone's own history: the practice log's
   sessions and Jump Lab's saved jumps. Pure, so it can be tested. (Before accounts these are keepsakes, not the passport's
   stamps or experience points, which only the server can award: ROADMAP.md.) */

import { totalTries } from "../practice/log.js";
import { levelOf } from "../jump/best.js";

/* Jump Lab's single jumps and the same jump in the skill lists. Doubles and up have no list entry yet. */
export const JUMP_SKILL = {
  waltz: "pre-free-skate.waltz-jump",
  "toe-loop": "free-skate-1.toe-loop",
  salchow: "free-skate-2.salchow",
  loop: "free-skate-3.loop-jump",
  flip: "free-skate-4.flip",
  lutz: "free-skate-5.lutz",
  axel: "free-skate-6.beginning-axel",
};
export const skillForJump = (jump, level) => (level === 1 || jump === "waltz" ? JUMP_SKILL[jump] || null : null);
/* The same jumps in the other programs, and the hops more than one program has, which Jump Lab doesn't measure. The
   database has the same list (jump_of, 0077), so a first counts once. */
export const SAME_JUMP = {
  "badge-12.waltz-jump": "waltz", "pairs-2.waltz-jumps": "waltz",
  "pairs-4.toe-loops": "toe-loop",
  "pairs-3.salchows": "salchow",
  "axel-on.standstill": "axel", "axel-on.back-xovers": "axel",
};
export const SAME_HOP = {
  "basic-1.two-foot-hop": "two-foot-hop", "sam-2.two-foot-hop": "two-foot-hop", "sam-4.two-foot-hop": "two-foot-hop", "badge-4.two-foot-jump": "two-foot-hop", "speed-1.two-foot-hop": "two-foot-hop",
  "basic-6.bunny-hop": "bunny-hop", "badge-9.bunny-hop": "bunny-hop", "pairs-1.bunny-hops": "bunny-hop",
  "basic-5.side-toe-hop": "side-toe-hop", "adaptive-10.side-toe-hop": "side-toe-hop",
};
export const jumpForSkill = (skillId) => Object.keys(JUMP_SKILL).find((j) => JUMP_SKILL[j] === skillId) || SAME_JUMP[skillId] || null;
export const oneOf = (id) => jumpForSkill(id) || SAME_HOP[id] || id;
const isSame = (a, b) => oneOf(a) === oneOf(b);

/* A date or "YYYY-MM-DD[THH:MM]" as the local day "YYYY-MM-DD". */
export function localDay(v) {
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) && !v.endsWith("Z") && !/[+-]\d{2}:\d{2}$/.test(v)) return v.slice(0, 10);
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const dayNumber = (day) => Math.round(Date.parse(day + "T12:00:00Z") / 86400000);

/* Everything up to and including the day of the first: how many days it was practised on, how many tries, and since when.
   `skillId` is the practice log's skill; `jump` and `level` are Jump Lab's (either may be missing). A waltz jump counts
   whatever level it was saved under. When `when` has a time (a Jump Lab first), Jump Lab's jumps count only up to that
   moment, and `savedAt` settles a tie in the same minute, so the card says the same when opened again later that day
   (second look, 2026-12-05). */
export function buildUp({ skillId = null, jump = null, level = null, sessions = [], jumps = [], when, savedAt = null }) {
  const last = localDay(when);
  const moment = typeof when === "string" && /^\d{4}-\d{2}-\d{2}$/.test(when) ? null : Date.parse(when instanceof Date ? when.toISOString() : when);
  const days = new Set();
  let tries = 0, first = "";
  const seen = (day) => {
    days.add(day);
    if (!first || day < first) first = day;
  };
  for (const s of sessions) {
    if (!s || !s.date || s.date > last) continue;
    for (const e of s.entries || []) {
      if (!skillId || !isSame(e.skillId, skillId)) continue;
      seen(s.date);
      tries += e.tries ? totalTries(e.tries) : 0;
    }
  }
  for (const j of jumps) {
    if (!jump || j.jump !== jump || levelOf(j.jump, j.level) !== levelOf(jump, level)) continue;
    const day = localDay(j.when || j.savedAt);
    if (!day || day > last) continue;
    if (moment != null && !Number.isNaN(moment)) {
      const at = Date.parse(j.when || j.savedAt);
      if (at > moment || (at === moment && savedAt && j.savedAt && j.savedAt > savedAt)) continue;
    }
    seen(day);
    tries += 1;
  }
  return { sessions: days.size, tries, first, days: first ? Math.max(0, dayNumber(last) - dayNumber(first)) : 0 };
}

/* Up to four stamps for the card: the first itself, then what built up to it, biggest story first. */
export function stampsFor(kind, built) {
  const stamps = [kind === "solid" ? { big: "★", small: "solid" } : { big: "1st", small: "landed" }];
  if (built.days > 0) stamps.push({ big: String(built.days), small: built.days === 1 ? "day in the making" : "days in the making" });
  if (built.sessions > 1) stamps.push({ big: String(built.sessions), small: "sessions" });
  if (built.tries > 1) stamps.push({ big: String(built.tries), small: "tries" });
  return stamps.slice(0, 4);
}

/* The two numbers on the card: the tries and the sessions before them, or the days when there aren't two of those. */
export const builtUp = (kind, built) => stampsFor(kind, built).slice(1).slice(-2).map((s) => ({ ...s, small: s.small.replace(" in the making", "") }));

/* "Working on it since November 29", when it took more than a day; with the year when that isn't the year of the first itself. */
export function sinceLine(built, day = "") {
  if (!built.first || built.days < 1) return null;
  return `Working on it since ${new Date(`${built.first}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", ...(String(day).slice(0, 4) !== built.first.slice(0, 4) && { year: "numeric" }) })}`;
}

/* The firsts in a session just logged, given every session before it and Jump Lab's saved jumps: a jump's first landed try
   (unless Jump Lab already celebrated it), or a skill's first "Solid" (4 stars) or better. */
export function firstsIn(session, before = [], jumps = []) {
  const out = [];
  for (const e of session.entries) {
    if (e.tries && e.tries.landed > 0) {
      const earlier = before.some((s) => s.entries.some((x) => isSame(x.skillId, e.skillId) && x.tries && x.tries.landed > 0));
      const j = jumpForSkill(e.skillId);
      const inLab = j && jumps.some((r) => r.jump === j && levelOf(r.jump, r.level) === 1 && r.outcome === "landed");
      if (!earlier && !inLab) out.push({ kind: "landed", entry: e });
    } else if (!e.tries && e.stars >= 4) {
      if (!before.some((s) => s.entries.some((x) => x.skillId === e.skillId && x.stars >= 4))) out.push({ kind: "solid", entry: e });
    }
  }
  return out;
}
