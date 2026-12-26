/* Small helpers shared by the app: safe HTML templates, dates, and formatting. */

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/* Markup that is already safe to insert. Everything else interpolated into html`` is escaped. */
export class Raw {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}

export const raw = (text) => new Raw(String(text));

/* A sheet whose code is still coming opens once, however many taps it takes on a slow signal (2026-12-26). */
export function once(open) {
  let busy = false;
  return async (...a) => {
    if (busy) return;
    busy = true;
    try {
      return await open(...a);
    } finally {
      busy = false;
    }
  };
}

function part(value) {
  if (value instanceof Raw) return value.text;
  if (Array.isArray(value)) return value.map(part).join("");
  if (value == null) return "";
  /* Booleans print as true or false, so ARIA state attributes such as aria-pressed are never left empty. */
  return esc(value);
}

export function html(strings, ...values) {
  let out = "";
  strings.forEach((s, i) => {
    out += s;
    if (i < values.length) out += part(values[i]);
  });
  return new Raw(out);
}

export function uid() {
  if (globalThis.crypto && globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  return "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function todayISO(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISODate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + n);
  return todayISO(d);
}

export function daysBetween(a, b) {
  return Math.round((parseISODate(b) - parseISODate(a)) / 86400000);
}

/* The Monday that starts the week containing this date. */
export function weekKey(iso) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return todayISO(d);
}

export function fmtClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/* Minutes as hours and minutes, the same way everywhere in the app: "1 hr 5 mins", "40 mins", "2 hrs". */
export function fmtMinutes(min) {
  return fmtDuration(Math.round(Number(min) || 0) * 60);
}

/* A length of time as hours, minutes, and seconds: [{ n: 10, unit: "hrs" }, { n: 14, unit: "mins" }, { n: 13, unit: "secs" }]. What is zero at
   the front is left out, and so is what is zero at the end (so no seconds when there are none); a zero in the middle stays. Nothing at all
   is "0 mins". */
export function durationParts(totalSec) {
  const t = Math.max(0, Math.round(Number(totalSec) || 0));
  const values = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60];
  const first = values.findIndex((v) => v > 0);
  if (first < 0) return [{ n: 0, unit: "mins" }];
  const last = values.length - 1 - [...values].reverse().findIndex((v) => v > 0);
  const units = [["hr", "hrs"], ["min", "mins"], ["sec", "secs"]];
  return values.slice(first, last + 1).map((n, i) => ({ n, unit: units[first + i][n === 1 ? 0 : 1] }));
}

/* "10 hrs 14 mins 13 secs" */
export function fmtDuration(totalSec) {
  return durationParts(totalSec).map((p) => `${p.n} ${p.unit}`).join(" ");
}

/* The same in the short form a flap board spells out, one letter to a tile: "10 H 14 M 13 S" */
export function fmtDurationShort(totalSec) {
  return durationParts(totalSec).map((p) => `${p.n} ${p.unit[0].toUpperCase()}`).join(" ");
}

export function fmtNum(n) {
  return String(Math.round(n * 100) / 100);
}

/* One decimal, for hours. */
export function fmt1(n) {
  return String(Math.round(n * 10) / 10);
}

export function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

export function fmtDate(iso, opts = { weekday: "short", month: "short", day: "numeric" }) {
  return parseISODate(iso).toLocaleDateString(undefined, opts);
}

/* Pages that draw themselves again after a tap (Programs, Music room, Journal) dropped the focus to the top of the page,
   where VoiceOver starts reading again (the screen-reader pass, 2026-12-13). After a tap inside root, if the focus was
   lost, the same control (the same data-act, data-id and data-key) gets it back; if that control is gone, the page's
   heading does, so a screen reader reads where the tap led. A control the page focused itself, or a sheet that opened,
   is left alone. */
export function keepFocus(root, heading) {
  const same = (a, b) => ["act", "id", "key"].every((k) => a.dataset[k] === b.dataset[k]);
  root.addEventListener("click", (ev) => {
    const b = ev.target.closest?.("[data-act]");
    if (!b || (typeof root.contains === "function" && !root.contains(b))) return;
    setTimeout(() => {
      const now = document.activeElement;
      if (now && now !== document.body && now.isConnected) return;
      const again = [...document.querySelectorAll("[data-act]")].find((x) => same(x, b) && !x.disabled && !x.closest("[hidden], [inert]"));
      if (again) return again.focus({ preventScroll: true });
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }, 60);
  }, true);
}

/* Nothing else is on top: waits for each open dialog to close, so a sheet that opens by itself never covers one. */
export async function whenClear() {
  for (let d; (d = document.querySelector("dialog[open]")); ) await new Promise((done) => d.addEventListener("close", done, { once: true }));
}

/* A page left open overnight: calls fn once when the phone's day is no longer the one the page was drawn on, looking every
   minute and whenever the page comes back on screen. If fn answers false it wasn't a good moment (someone is typing, a clock
   is running), and it's asked again at the next look. Any page whose words depend on today needs this (the sweep, 2026-12-25). */
export function onNewDay(fn, day = todayISO) {
  let drawn = day(), busy = false;
  const look = async () => {
    const now = day();
    if (busy || now === drawn || document.hidden) return;
    busy = true;
    try {
      if ((await fn(now, drawn)) !== false) drawn = now;
    } catch {
      /* Asked again in a minute. */
    } finally {
      busy = false;
    }
  };
  setInterval(look, 60000)?.unref?.();
  document.addEventListener?.("visibilitychange", look);
  globalThis.addEventListener?.("pageshow", look);
  return look;
}

/* "26-27" stays on one line: a browser may break a line at its hyphen. Only for showing. */
export const wholeYears = (name) => String(name).replace(/(\d)-(?=\d)/g, "$1\u2011");
