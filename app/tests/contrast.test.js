/* Contrast in every look (signed-in run on the simulator, 2026-12-13): dark green words on Neon's purple, white chips with
   near-white words, a ring's number in navy on a dark card. For each look in js/look.js this reads the colours straight from
   the CSS (the base :root, then the look's own :root[data-theme] block, then any rule for that look that overrides the
   part), works out the WCAG contrast, and wants 4.5 to 1 for text and 3 to 1 for large text and a control's edge.
   Run `node tests/contrast.test.js` to see the whole table. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");
const LOOKS = JSON.parse(read("js/look.js").match(/var THEMES = (\[[^\]]+\])/)[1]);

/* Every rule in a stylesheet as [selector, declarations]. Rules inside @media come out too (their own selector only). */
function rules(css) {
  const out = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = {};
    for (const d of m[2].split(";")) {
      const k = d.indexOf(":");
      if (k > 0) decls[d.slice(0, k).trim()] = d.slice(k + 1).trim();
    }
    out.push([m[1].trim().replace(/\s+/g, " "), decls]);
  }
  return out;
}

/* A page's stylesheets in the order it loads them. */
const SHEETS = { base: ["app.css", "frame.css"] };
const sheet = (files) => files.flatMap((f) => rules(read(`css/${f}`)));

/* The colour variables of one look: the base :root, then the look's own block, in file order. */
function vars(all, look) {
  const v = {};
  for (const [sel, d] of all) {
    if (sel !== ":root" && sel !== `:root[data-theme="${look}"]`) continue;
    for (const [k, val] of Object.entries(d)) if (k.startsWith("--")) v[k] = val;
  }
  return v;
}

const split = (sel) => sel.split(/\s*,\s*(?![^()]*\))/);
/* Does a rule for one look name the part itself (not something inside another part)? ":root[data-theme="x"] .part" and
   ":root:is([data-theme="x"], ...) :is(.a, .part)" do; ":root[data-theme="x"] .other .part" doesn't. */
function namesPart(sel, look, selector) {
  return split(sel).some((one) => {
    const m = one.match(/^:root(?:\[data-theme="([\w-]+)"\]|:is\(([^)]*)\))\s+(.+)$/);
    if (!m || !(m[1] === look || (m[2] || "").includes(`data-theme="${look}"`))) return false;
    const rest = m[3].match(/^:is\((.*)\)$/);
    return (rest ? split(rest[1]) : [m[3]]).includes(selector);
  });
}
/* The value of one property for a part, in one look: a rule for that look naming the part wins (it starts with
   :root[data-theme], so it outranks the part's own rule wherever it is), else the part's own rule. */
function prop(all, look, selector, name) {
  let base, themed;
  for (const [sel, d] of all) {
    if (!(name in d)) continue;
    if (split(sel).includes(selector)) base = d[name];
    else if (namesPart(sel, look, selector)) themed = d[name];
  }
  return themed ?? base;
}

function resolve(value, v, depth = 0) {
  if (value == null) return value;
  return value.replace(/var\((--[\w-]+)(?:,\s*([^)]+))?\)/g, (_, n, fb) => {
    if (depth > 8) throw new Error(`var loop at ${n}`);
    return resolve(v[n] ?? fb, v, depth + 1);
  });
}

function rgba(c) {
  c = c.trim();
  let m = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  m = c.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  if (c === "#fff" || c === "white") return [255, 255, 255, 1];
  throw new Error(`can't read colour "${c}"`);
}
const over = (top, under) => top.slice(0, 3).map((x, i) => x * top[3] + under[i] * (1 - top[3])).concat(1);
const lum = ([r, g, b]) => {
  const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
export const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/* What to check. fg/bg: [selector, property] read from the CSS, or "--var" for a colour variable. under: what a see-through
   background sits on. min: 4.5 for text, 3 for large text and a control's edge. */
const CHECKS = [
  // The colour variables the whole app leans on.
  { name: "ink on a card", fg: "--navy", bg: "--card" },
  { name: "ink on the page", fg: "--navy", bg: "--floor" },
  { name: "ink on a chip", fg: "--navy", bg: "--chip" },
  { name: "second ink on a card", fg: "--navy-2", bg: "--card" },
  { name: "quiet words on a card", fg: "--mute", bg: "--card" },
  { name: "link colour on a card", fg: "--blue-deep", bg: "--card" },
  { name: "words on the solid buttons", fg: "--on-solid", bg: "--solid" },
  { name: "ink on a soft blue note", fg: "--navy", bg: "--blue-soft" },
  { name: "gold words on a card", fg: "--gold-text", bg: "--card" },
  { name: "the waiting cloud", fg: "--wait-ink", bg: "--wait-bg" },
  // Home: Warm up beside New ice session.
  { name: "Home: Warm up words", sheets: ["skates.css"], fg: [".sk-warm", "color"], bg: [".sk-warm", "background"] },
  { name: "Home: Warm up edge", sheets: ["skates.css"], fg: [".sk-warm", "border"], bg: "--card", min: 3 },
  // The After skating sheet's link to Practice, on the sheet.
  { name: "After skating: More detail link", sheets: ["skates.css"], fg: [".af-more", "color"], bg: [".sg", "background"] },
  // The Journal's marks, once picked, and the words of a page; the Coach page's New tag.
  { name: "Journal: Good, picked", sheets: ["journal.css"], fg: ['.jn-m-good[aria-pressed="true"]', "color"], bg: ['.jn-m-good[aria-pressed="true"]', "background"] },
  { name: "Journal: Shaky, picked", sheets: ["journal.css"], fg: ['.jn-m-shaky[aria-pressed="true"]', "color"], bg: ['.jn-m-shaky[aria-pressed="true"]', "background"] },
  { name: "Journal: Skip, picked", sheets: ["journal.css"], fg: ['.jn-m-not[aria-pressed="true"]', "color"], bg: ['.jn-m-not[aria-pressed="true"]', "background"] },
  { name: "Journal: the note to next time", sheets: ["journal.css"], fg: [".jn-nx", "color"], bg: [".jn-nx", "background"] },
  { name: "Journal: Delete this page", sheets: ["journal.css"], fg: [".jn-del", "color"], bg: "--floor" },
  { name: "Coach: New", sheets: ["coach.css"], fg: [".ch-new", "color"], bg: [".ch-new", "background"] },
  { name: "Coach: stars", sheets: ["coach.css"], fg: [".ch-stars", "color"], bg: "--card", min: 3 },
  // Practice: Off the ice.
  { name: "Off the ice: a chip", sheets: ["game.css"], fg: [".of-kind", "color"], bg: [".of-kind", "background"] },
  { name: "Off the ice: the picked chip", sheets: ["game.css"], fg: ['.of-kind[aria-pressed="true"]', "color"], bg: ['.of-kind[aria-pressed="true"]', "background"] },
  // Practice: the weekly goal rings' numbers, on the card.
  { name: "Your level: the ring's number", sheets: ["game.css"], fg: [".lv-ring text", "fill"], bg: "--card" },
  { name: "Off the ice: a challenge ring's number", sheets: ["game.css"], fg: [".of-ring text", "fill"], bg: "--card" },
  // Practice: Aches and rest, the Remove button on a row.
  { name: "Aches: Remove (a plain small button)", fg: [".btn--plain", "color"], bg: [".btn--plain", "background"] },
];

/* The colour in a value: a border's colour, a background's first plain colour. */
const colourIn = (s) => {
  const m = s.match(/#[0-9a-f]{3,6}\b|rgba?\([^)]*\)/i);
  if (!m) throw new Error(`no colour in "${s}"`);
  return m[0];
};

export function table() {
  const rows = [];
  for (const c of CHECKS) {
    const all = sheet([...SHEETS.base, ...(c.sheets || [])]);
    for (const look of LOOKS) {
      const v = vars(all, look);
      const get = (x) => (typeof x === "string" ? resolve(`var(${x})`, v) : resolve(prop(all, look, x[0], x[1]), v));
      const fgRaw = get(c.fg), bgRaw = get(c.bg);
      if (fgRaw == null || bgRaw == null) throw new Error(`${c.name}: no ${fgRaw == null ? "colour" : "background"} in the CSS`);
      const under = rgba(colourIn(resolve(`var(${c.under || "--card"})`, v)));
      const bg = over(rgba(colourIn(bgRaw)), under);
      const fg = over(rgba(colourIn(fgRaw)), bg);
      rows.push({ check: c.name, look, ratio: Math.round(ratio(fg, bg) * 100) / 100, min: c.min || 4.5 });
    }
  }
  return rows;
}

test("every look: text 4.5 to 1, large text and a control's edge 3 to 1", () => {
  const bad = table().filter((r) => r.ratio < r.min);
  assert.deepEqual(bad.map((r) => `${r.look}: ${r.check} ${r.ratio} (wants ${r.min})`), []);
});

test("the goal rings and the Remove button take their colours from the CSS, not from colours written into the page", () => {
  const html = read("practice.html"), js = read("js/practice.js");
  const ring = html.match(/<svg class="lv-ring"[\s\S]*?<\/svg>/)[0];
  assert.doesNotMatch(ring, /fill="#|stroke="#dbe7f0"/);
  assert.doesNotMatch(js.match(/async function showChallenges[\s\S]*?\n}\n/)[0], /"#0e2347"|"#dbe7f0"/);
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()) && process.argv.includes("--table")) {
  for (const r of table()) console.log(`${r.ratio < r.min ? "LOW " : "ok  "} ${r.look.padEnd(11)} ${r.ratio.toFixed(2).padStart(6)}  ${r.check}`);
}
