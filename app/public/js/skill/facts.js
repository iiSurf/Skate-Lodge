/* A skill in numbers, and where your own jump is while your skater does the skill's (design/new-look-mix-pages.jpg, the
   owner's yes 2026-12-23). From the practice log this browser keeps and Jump Lab's saved jumps. Pure, so it can be tested. */

import { levelOf } from "../jump/best.js";
import { jumpForSkill, localDay } from "../celebrate/stamps.js";
import { totalTries } from "../practice/log.js";

const shortDay = (day) => new Date(day + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
/* Turns in halves: "½", "1", "1½". */
export function halves(n) {
  const h = Math.round(n * 2), whole = Math.floor(h / 2);
  return `${whole || (h % 2 ? "" : "0")}${h % 2 ? "½" : ""}`;
}
export const jumpsOf = (id, jumps) => {
  const kind = jumpForSkill(id);
  return kind ? (jumps || []).filter((j) => j.jump === kind && levelOf(j.jump, j.level) === 1) : [];
};

/* Up to three: { big, small }. sessions: the log's, with tonight's; jumps: Jump Lab's saved ones. */
export function skillFacts(id, sessions, jumps) {
  const mine = (sessions || []).flatMap((s) => (s.entries || []).filter((e) => e.skillId === id).map((e) => ({ date: s.date, e }))).filter(({ e }) => totalTries(e.tries) || e.stars);
  const tried = mine.filter(({ e }) => totalTries(e.tries)), all = tried.reduce((n, { e }) => n + totalTries(e.tries), 0), landed = tried.reduce((n, { e }) => n + (e.tries.landed || 0), 0);
  const lab = jumpsOf(id, jumps), out = [];
  if (all) out.push({ big: all > 99 ? `${Math.round((landed / all) * 100)}%` : `${landed}/${all}`, small: "landed" });
  const turns = lab.filter((j) => j.measured?.clear && j.measured.turns != null).map((j) => j.measured.turns);
  if (turns.length) {
    const most = Math.max(...turns);
    out.push({ big: halves(most), small: most < 1.25 ? "turn" : "turns" });
  }
  const firsts = [...tried.filter(({ e }) => e.tries.landed > 0).map((x) => x.date), ...lab.filter((j) => j.outcome === "landed").map((j) => localDay(j.when || j.savedAt))].filter(Boolean).sort();
  if (firsts.length) out.push({ big: shortDay(firsts[0]), small: "first landed" });
  if (out.length >= 2 || !mine.length) return out.slice(0, 3);
  const days = [...new Set(mine.map((x) => x.date))].sort(), stars = Math.max(0, ...mine.map(({ e }) => e.stars || 0));
  if (stars) out.push({ big: `${stars}★`, small: "best" });
  out.push({ big: String(days.length), small: days.length === 1 ? "session" : "sessions" }, { big: shortDay(days.at(-1)), small: "last practiced" });
  return out.slice(0, 3);
}

/* When the card's jump leaves the ice and lands, from its steps. */
export function airOf(card) {
  if (card?.turns !== "jump") return null;
  const up = card.turnFrom ?? card.steps.find((s) => !s[3])?.[0], down = card.steps.find((s) => s[0] > up && s[3])?.[0];
  return up > 0 && down < 1 ? { up, down } : null;
}
/* The clip's frame for a moment of the card (0 to 1): off the ice with the skater, landed with the skater, and a little of
   the clip before and after. air: { from, to } in frames, or null when Jump Lab couldn't tell; then it runs straight through. */
export function frameFor(t, card, air, { first, last, fps }) {
  const a = airOf(card), clamp = (i) => Math.max(first, Math.min(last, Math.round(i)));
  if (!a || !air) return clamp(first + t * (last - first));
  if (t < a.up) return clamp(air.from - ((a.up - t) / a.up) * Math.min(0.8 * fps, air.from - first));
  if (t <= a.down) return clamp(air.from + ((t - a.up) / (a.down - a.up)) * (air.to - air.from));
  return clamp(air.to + ((t - a.down) / (1 - a.down)) * Math.min(0.6 * fps, last - air.to));
}

/* Where to look in each frame so the skater fills the picture: { x, y, h } in the clip's own pixels, one size all through,
   following them smoothly. ratio: the picture's width over its height. */
export function follows(frames, w, h, ratio) {
  const boxes = frames.map((p) => {
    const seen = Array.isArray(p) ? p.filter((k) => k[2] >= 0.3) : [];
    if (seen.length < 8) return null;
    const xs = seen.map((k) => k[0] * w), ys = seen.map((k) => k[1] * h), [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
  });
  const found = boxes.filter(Boolean);
  if (!found.length) return null;
  const big = (k) => found.map((b) => b[k]).sort((a, b) => a - b)[Math.floor((found.length - 1) * 0.92)];
  const high = Math.max(big("h") * 1.42, (big("w") * 1.16) / ratio);
  /* A frame with no body looks where the nearest one did. */
  let near = found[0];
  const full = boxes.map((b) => (near = b || near));
  return full.map((_, i) => {
    const part = full.slice(Math.max(0, i - 7), i + 8);
    return { x: part.reduce((n, b) => n + b.x, 0) / part.length, y: part.reduce((n, b) => n + b.y, 0) / part.length, h: high };
  });
}
