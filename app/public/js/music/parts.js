/* The music room's pictures in words and lines (design/new-look-rest-play.jpg and -desk.jpg, the owner's yes 2026-12-23):
   a cover for each program, the program on one line with its numbered elements, the week's run-throughs, and the small
   − and + settings. Markup only: heights, places and widths are numbers in the markup, put on by geometry() from code. */

import { html } from "../util.js";
import * as P from "../program/plan.js";
import { icon } from "../frame/icons.js";

export const PLAY = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;

/* Every program gets a cover: a color and your own skater, by its place in the list. */
const COLORS = ["north", "light", "snow", "sea", "rose", "gold"], POSES = ["night-layback", "night-stroke", "night-land", "night-spiral"];
export const coverOf = (i) => ({ color: COLORS[Math.max(0, i) % COLORS.length], pose: POSES[Math.max(0, i) % POSES.length] });
export const thumb = (i) => html`<span class="mr-thumb" data-cov="${coverOf(i).color}" aria-hidden="true"><img data-pose="${coverOf(i).pose}" alt="" decoding="async"></span>`;
export const kindLine = (p) => `${P.kindName(p.kind)}, ${P.fmtTime(p.lengthSec)}`;

/* The music's shape in n bars, each as tall as the loudest moment in it. Without the shape (another device's file), short
   even bars hold its place. */
export function shape(peaks, n) {
  if (!peaks.length) return Array(n).fill(0.16);
  const at = (i) => Math.floor((i / n) * peaks.length);
  return Array.from({ length: n }, (_, i) => Math.max(0.08, ...peaks.slice(at(i), Math.max(at(i) + 1, at(i + 1)))));
}
/* Pins that would sit on each other are moved apart, in order; the thin line under each one stays at its real time.
   places and gap are in percent of the line. */
export function spread(places, gap) {
  const out = [...places], room = Math.min(gap, 100 / Math.max(1, places.length - 1));
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + room);
  if (out.length && out[out.length - 1] > 100) {
    out[out.length - 1] = 100;
    for (let i = out.length - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] - room);
  }
  return out.map((v) => Math.max(0, v));
}

/* The whole program on one line. marks: [{ n, type, at }]; section: { from, to }; played: how far it has got. */
export function line(p, len, { bars = 62, marks = [], section = null, played = null, wide = false } = {}) {
  const pct = (s) => Math.max(0, Math.min(100, (s / len) * 100));
  const at = marks.map((m) => pct(m.at)), pins = spread(at, wide ? 2.6 : 7.6), small = marks.length > (wide ? 30 : 13);
  return html`<div class="mr-line${marks.length ? " has-pins" : ""}${small ? " is-small" : ""}" aria-hidden="true">
    ${marks.map((m, i) => html`<i class="mr-stalk" data-l="${at[i].toFixed(2)}"></i>`)}
    ${marks.map((m, i) => html`<span class="mr-pin t-${P.typeOf(m.type).id}" data-l="${pins[i].toFixed(2)}">${small ? "" : m.n}</span>`)}
    ${section ? html`<span class="mr-sec" data-l="${pct(section.from).toFixed(2)}" data-w="${(pct(section.to) - pct(section.from)).toFixed(2)}"></span>` : ""}
    <div class="mr-wv">${shape(p.peaks, bars).map((v, i) => { const s = (i / bars) * len, on = (played !== null && s <= played) || (section && s >= section.from && s <= section.to); return html`<i class="${on ? "on" : ""}" data-h="${Math.round(v * 100)}"></i>`; })}</div>
  </div>`;
}
/* The played part, brought up to a moment: only the bars that change are touched. */
export function playedTo(root, part) {
  const wv = root?.querySelector?.(".mr-wv");
  if (!wv) return;
  const n = Math.round(Math.max(0, Math.min(1, part)) * wv.children.length);
  if (wv.dataset.n === String(n)) return;
  wv.dataset.n = String(n);
  [...wv.children].forEach((b, i) => b.classList.toggle("on", i < n));
}

/* The week's run-throughs, a block each, the clean ones green and at the bottom. */
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
export function week(t) {
  return html`<div class="mr-days" aria-hidden="true">${t.week.map((d, i) => {
    const all = Math.min(5, d.all), clean = d.clean && Math.max(1, Math.round((d.clean / d.all) * all));
    return html`<div><span>${Array.from({ length: all }, (_, k) => html`<i class="${k >= all - clean ? "on" : ""}"></i>`)}</span>${DAYS[i]}</div>`;
  })}</div>`;
}
export const weekCard = (t) => html`<div class="mr-week"><p><b>${t.clean}</b> <span>clean of ${t.all}</span></p>${week(t)}</div>`;

/* A setting with − and +. id names it for the taps; at either end its button stays, and does nothing. */
export function stepper(id, name, value, unit, { low, high }) {
  return html`<div class="mr-step" role="group" aria-label="${name}"><span class="mr-step-n">${name}</span>
    <button type="button" data-act="step" data-id="${id}" data-key="-1" aria-label="Less" aria-disabled="${String(low)}"><span data-ic="minus" aria-hidden="true"></span></button>
    <b aria-live="polite">${value}${unit ? html`<small>${unit}</small>` : ""}</b>
    <button type="button" data-act="step" data-id="${id}" data-key="1" aria-label="More" aria-disabled="${String(high)}"><span data-ic="plus" aria-hidden="true"></span></button></div>`;
}
/* A few choices side by side, one of them on. */
export const picks = (id, name, list, value, words) => html`<div class="mr-pick" role="group" aria-label="${name}"><span>${name}</span><div class="seg">${list.map((v) => html`<button type="button" data-act="set" data-id="${id}" data-key="${v}" aria-pressed="${String(v === value)}">${words(v)}</button>`)}</div></div>`;

/* A music file, chosen from the phone. name: what a screen reader hears, starting with the words shown. */
export const fileInput = (id, words, cls, name = "") => html`<label class="${cls}"><span data-ic="plus" aria-hidden="true"></span>${words}<input type="file" class="mr-file-in" data-file="${id}" accept="audio/*,.mp3,.m4a,.wav,.aif,.aiff,.aac" aria-label="${name || words}"></label>`;

/* What the markup only names: the page's rules allow no style written into it. */
export function geometry(root = document) {
  for (const [k, prop, unit] of [["h", "height", "%"], ["l", "left", "%"], ["w", "width", "%"]]) root.querySelectorAll(`[data-${k}]`).forEach((x) => (x.style[prop] = x.dataset[k] + unit));
  root.querySelectorAll("[data-ic]").forEach((x) => x.firstChild || x.append(icon(x.dataset.ic)));
}
