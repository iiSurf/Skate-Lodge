/* The week sheet, as drawn and approved (the owner, 2026-11-29, design/kiss-and-cry.html part 3, "The end of the
   week"): a light card with "Your week" and its days, the goal ring with the weeks in a row and the freezes left,
   three tiles (sessions, time on the ice, XP), the week's best moment in gold, and "See the whole week", which opens
   the longer list of counts. Counts and moments, never a list of places and times. The ring fills and the parts come up
   one after another; a tap shows everything at once, and with Reduce Motion everything is simply there. Nothing is put
   on the page as markup. */

import { hours } from "../season/model.js";
import { DEFAULT_GOAL } from "../season/week.js";

const NS = "http://www.w3.org/2000/svg";
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const svg = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const STEP = 260;
const RING = 201;

function ensureStyles() {
  if ([...document.styleSheets].some((x) => (x.href || "").endsWith("/css/game.css"))) return Promise.resolve();
  return new Promise((ok) => {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/css/game.css" });
    link.addEventListener("load", ok);
    link.addEventListener("error", ok);
    document.head.append(link);
  });
}

/* The drawn flame beside the weeks in a row. */
function flame() {
  const s = svg("svg", { class: "wk-flame", viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" });
  s.append(svg("path", { d: "M12 2 C13 7 18 9 18 15 A6 6 0 0 1 6 15 C6 11 9 10 9 6 C11 8 11 10 12 11 C13 8 12 5 12 2 Z", fill: "#c8402f" }));
  return s;
}

/* What the ring row says. ring: season/week.js's ringFor(), or null (signed out, or the account can't be reached), when
   the ring counts the log's sessions against the usual goal of 3 and the run is weeks in a row with a session. */
export function ringWords(t, ring) {
  if (!ring) {
    const count = t.sessions, goal = DEFAULT_GOAL;
    return { count, goal, text: `${count}/${goal}`, fill: Math.min(1, count / goal),
      title: t.thisWeek ? `${many(count, "session")} so far` : many(count, "session"),
      line: `${many(t.inARow, "week")} in a row with a session` };
  }
  const count = ring.count ?? t.sessions;
  const fill = ring.met ? 1 : Math.min(1, count / ring.goal);
  const title = ring.met ? "Goal ring closed" : t.thisWeek ? `${ring.goal - Math.min(count, ring.goal)} more to close your ring` : "Goal ring not closed";
  const bits = [ring.met || ring.streak ? `${many(ring.streak, "week")} in a row` : null,
    ring.freezes != null ? `${ring.freezes} ${ring.freezes === 1 ? "freeze" : "freezes"} left` : null].filter(Boolean);
  return { count, goal: ring.goal, text: ring.met && ring.count == null ? "✓" : `${count}/${ring.goal}`, fill, title, line: bits.join(" · ") };
}

/* The longer list behind "See the whole week": counts only. */
export function wholeWeek(t, ring) {
  const rows = [
    ["Days on the ice", String(t.days)],
    ["Rinks", String(t.rinks), t.topRink && t.rinks > 1 ? `most at ${t.topRink.name}` : t.topRink ? t.topRink.name : null],
    ["Skills practiced", String(t.skills)],
    ["Jumps and moves landed", String(t.landed)],
  ];
  if (t.ratedUp.length) rows.push(["Skills rated up", String(t.ratedUp.length)]);
  if (t.firsts.length) rows.push(["First landings", String(t.firsts.length)]);
  if (t.runs.all) rows.push(["Program run-throughs", String(t.runs.all), `${t.runs.clean} clean`]);
  if (ring?.offIce) rows.push(["Off the ice", String(ring.offIce)]);
  if (t.longest) rows.push(["Longest session", hours(t.longest.minutes)]);
  return rows;
}

/* week: season/week.js's weekFrom(); totals: weekTotals(); best: momentWords() or null; ring: ringFor() or null;
   xp: the week's XP signed in, or null. Resolves when closed. */
export async function showWeekSheet({ week, totals: t, best, ring, xp }) {
  await ensureStyles();
  return new Promise((resolve) => {
    const dialog = el("dialog", "wk");
    dialog.setAttribute("aria-labelledby", "wk-title");
    const sheet = el("div", "wk-sheet");

    const head = el("div", "wk-head");
    const h = el("h2", null, t.thisWeek ? "Your week so far" : "Your week");
    h.id = "wk-title";
    head.append(h, el("p", null, week.span));

    const r = ringWords(t, ring);
    const ringRow = el("div", "wk-ring-row wk-part");
    const pic = svg("svg", { class: "wk-ring", viewBox: "0 0 80 80", role: "img", "aria-label": `${r.count} of ${r.goal} sessions` });
    const arc = svg("circle", { cx: 40, cy: 40, r: 32, fill: "none", stroke: "#f4c04e", "stroke-width": 10, "stroke-linecap": "round", "stroke-dasharray": `0 ${RING}`, transform: "rotate(-90 40 40)" });
    const label = svg("text", { x: 40, y: 47, "text-anchor": "middle", "font-size": 20, "font-weight": 800, fill: "#0e2347" });
    label.textContent = r.text;
    pic.append(svg("circle", { cx: 40, cy: 40, r: 32, fill: "none", stroke: "#dbe7f0", "stroke-width": 10 }), arc, label);
    const words = el("div");
    const line = el("span");
    if (r.line) line.append(ring?.met || (!ring && t.inARow > 1) ? flame() : "", r.line);
    words.append(el("b", null, r.title), line);
    ringRow.append(pic, words);
    const fillRing = () => arc.setAttribute("stroke-dasharray", `${Math.round(r.fill * RING)} ${RING}`);

    const tiles = el("div", "wk-tiles");
    const tile = (big, small) => {
      const d = el("div", "wk-tile wk-part");
      d.append(el("b", null, big), el("span", null, small));
      return d;
    };
    tiles.append(tile(String(t.sessions), t.sessions === 1 ? "session" : "sessions"), tile(hours(t.minutes), "on the ice"),
      xp != null ? tile(String(xp), "XP") : tile(String(t.skills), t.skills === 1 ? "skill" : "skills"));

    const parts = [ringRow, ...tiles.children];
    const body = [head, ringRow, tiles];
    if (best) {
      const b = el("div", "wk-best wk-part");
      b.append(el("b", null, `Best moment: ${best.title[0].toLowerCase()}${best.title.slice(1)}`), best.sub);
      body.push(b);
      parts.push(b);
    }

    const more = el("ul", "wk-more");
    more.id = "wk-more";
    more.hidden = true;
    for (const [k, v, small] of wholeWeek(t, ring)) {
      const li = el("li");
      const val = el("b", null, v);
      if (small) val.append(" ", el("small", null, small));
      li.append(el("span", null, k), val);
      more.append(li);
    }
    const acts = el("div", "wk-acts wk-part");
    const whole = el("button", "btn wk-quiet", "See the whole week");
    whole.type = "button";
    whole.setAttribute("aria-expanded", "false");
    whole.setAttribute("aria-controls", "wk-more");
    const done = el("button", "btn wk-done", "Done");
    done.type = "button";
    acts.append(whole, done);
    parts.push(acts);
    body.push(more, acts);
    sheet.append(...body);
    dialog.append(sheet);
    document.body.append(dialog);

    const timers = [];
    const revealAll = () => {
      timers.forEach(clearTimeout);
      for (const p of parts) p.classList.add("in", "now");
      fillRing();
    };
    if (still()) revealAll();
    else {
      parts.forEach((p, i) => timers.push(setTimeout(() => p.classList.add("in"), 200 + i * STEP)));
      timers.push(setTimeout(fillRing, 350));
    }
    sheet.addEventListener("click", (e) => {
      if (!e.target.closest("button, a")) revealAll();
    });
    whole.addEventListener("click", () => {
      revealAll();
      more.hidden = !more.hidden;
      whole.textContent = more.hidden ? "See the whole week" : "Show less";
      whole.setAttribute("aria-expanded", String(!more.hidden));
    });
    done.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      timers.forEach(clearTimeout);
      dialog.remove();
      resolve();
    });
    dialog.showModal();
    done.focus();
  });
}
