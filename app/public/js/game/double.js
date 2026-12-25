/* Double XP (design/level-road.jpg, the owner's yes 2026-12-24; Fresh Ice until then): use one, and a day's practice earns twice
   the XP, up to 600. Six ways to get one, with a check on the ones that gave one this week. The server decides all of it
   (0080_level_road.sql): at most 3 a week, and 3 held. DOM calls only. */
import { gameCall } from "../account/auto.js";
import { el, button } from "../messages/el.js";
import { picture, DOUBLE_PIC, S } from "./gifts.js";
import { trophyPic } from "./badges.js";
import { picOf } from "../buddy/list.js";
import { addDays, todayISO, fmtDate } from "../util.js";
import { icon } from "../frame/icons.js";

/* The server counts the days in Pacific time (use_fresh_ice takes la_today to 7 days on), so the days here do too: the phone's
   own date would call tomorrow "Today" in the east after 9 pm Pacific (sweep, 2026-12-13). */
export const pacificToday = () => {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return todayISO();
  }
};
const five = (n) => {
  const t = S("text", { x: 37, y: 47, "text-anchor": "middle", "font-size": 28, "font-weight": 780, fill: "#13284a" });
  t.textContent = String(n);
  return S("svg", { viewBox: "0 0 74 74", "aria-hidden": "true" }, S("circle", { cx: 37, cy: 37, r: 30, fill: "#fff", stroke: "#f5b93a", "stroke-width": 7 }), t);
};
/* Each way: its key from the server, its picture, its name and a few words. */
export const WAYS = [
  ["week", () => picture(trophyPic("week-1")), "Finish your week", () => "All your sessions, done"],
  ["level", (l) => five(nextFive(l)), "Every 5th level", (l) => `Next at level ${nextFive(l)}`],
  ["rink", () => picture(trophyPic("stamp-1")), "Skate a new rink", () => "Your first check in there"],
  ["homework", () => picture("/img/trophies/homework.webp"), "Finish homework", () => "From your coach"],
  ["fix", () => picture(trophyPic("long-90")), "Fix a wrong ice time", () => "In Ice, once another skater agrees"],
  ["saturday", () => picture(picOf("penguin")), "First Saturday", () => "Every month, for everyone"],
];
export const nextFive = (level) => (Math.floor(level / 5) + 1) * 5;

/* The row on the page. me(): { level, fresh_today }; used(day): the level and today's XP may have changed. */
let state = null;
export async function drawDouble(box, { me, used }) {
  state = await gameCall("my_fresh_ice");
  if (!state || state.error || typeof state.held !== "number") return;
  const line = () => {
    const n = Math.min(3, Math.max(0, state.held)), row = el("div", "lk-card tr-2x"), coins = el("span", "tr-coins"), words = el("div"), b = button(n ? "Use one" : "Get one", n ? "btn" : "btn btn--plain", () => openDouble(b, { me, again: line, used }));
    coins.setAttribute("aria-hidden", "true");
    coins.append(...Array.from({ length: Math.max(1, n) }, () => picture(DOUBLE_PIC, n ? null : "is-out")));
    words.append(el("b", null, me().fresh_today ? "Double XP today" : "Double XP"), el("small", null, `You have ${n || "none"}`));
    b.id = "double-open";
    b.setAttribute("aria-haspopup", "dialog");
    row.append(coins, words, b);
    box.replaceChildren(row);
    box.hidden = false;
  };
  line();
}

const sayDay = (d, today) => (d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : fmtDate(d, { weekday: "short", day: "numeric" }));
function openDouble(opener, { me, again, used }) {
  const d = el("dialog", "tr-sheet"), in_ = el("div", "tr-sheet-in tr-double"), said = el("p", "note");
  d.setAttribute("aria-labelledby", "double-h");
  said.setAttribute("role", "status");
  let day = null, other = false, changed = false;
  const draw = () => {
    const today = pacificToday(), taken = new Set(state.days || []), days = Array.from({ length: 8 }, (_, i) => addDays(today, i)), free = days.filter((x) => !taken.has(x)), held = Math.min(3, Math.max(0, state.held)), got = new Set(state.got || []);
    if (!day || taken.has(day)) day = free[0] || null;
    const coins = el("div", "tr-coins tr-coins--big"), h = el("h2", null, "Double XP"), can = held > 0 && day;
    coins.setAttribute("role", "img");
    coins.setAttribute("aria-label", `You have ${held} of 3`);
    coins.append(...[0, 1, 2].map((i) => picture(DOUBLE_PIC, i < held ? null : "is-out")));
    h.id = "double-h";
    h.tabIndex = -1;
    const parts = [coins, h, el("p", null, taken.has(today) ? "It's on today. Today's practice earns twice the XP." : "Use one, and that day's practice earns twice the XP.")];
    if (can) {
      const say = sayDay(day, today);
      if (other) {
        const row = el("div", "tr-days");
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", "Which day");
        row.append(...days.map((x) => {
          const b = button(`${sayDay(x, today)}${taken.has(x) ? " ✓" : ""}`, "chip", () => ((day = x), draw(), row_(x)));
          b.dataset.day = x;
          b.disabled = taken.has(x);
          b.setAttribute("aria-pressed", String(x === day));
          return b;
        }));
        parts.push(row);
      }
      parts.push(button(`Use one ${say === "Today" || say === "Tomorrow" ? say.toLowerCase() : `on ${say}`}`, "btn", use));
      if (!other) parts.push(button("Another day", "btn btn--plain", () => ((other = true), draw(), row_(day))));
    }
    const ways = el("ul", "tr-ways"), l = me().level;
    ways.append(...WAYS.map(([key, pic, name, words]) => {
      const li = el("li", got.has(key) ? "is-got" : null), p = el("span", "tr-way-pic");
      p.setAttribute("aria-hidden", "true");
      p.append(pic(l));
      li.append(p, el("b", null, name), el("small", null, words(l)));
      if (got.has(key)) {
        const c = el("span", "tr-got");
        c.append(icon("check"), el("span", "sr", "Got one this week"));
        li.append(c);
      }
      return li;
    }));
    parts.push(said, el("h3", null, "Ways to get one"), ways, el("p", "note", "Up to 3 a week, and you can hold 3."), button("Done", "btn btn--plain", () => d.close()));
    in_.replaceChildren(...parts);
  };
  const row_ = (x) => in_.querySelector(`[data-day="${x}"]`)?.focus();
  async function use(e) {
    e.currentTarget.disabled = true;
    const on = day, today = pacificToday(), r = await gameCall("use_fresh_ice", { p_day: on });
    if (r?.ok) {
      changed = true;
      state = { ...state, held: state.held - 1, days: [...(state.days || []), on] };
      const fresh = await gameCall("my_fresh_ice");
      if (fresh && !fresh.error && typeof fresh.held === "number") state = fresh;
      other = false;
    }
    said.textContent = !r || r.error ? "That didn't go through. Check your connection and try again." : !r.ok ? r.why || "That didn't go through." : on === today ? "It's on. Today counts twice, up to 600 XP." : `${fmtDate(on, { weekday: "long", month: "long", day: "numeric" })} counts twice.`;
    draw();
    in_.querySelector("#double-h").focus();
  }
  draw();
  d.append(in_);
  d.addEventListener("click", (e) => e.target === d && d.close());
  d.addEventListener("close", () => {
    d.remove();
    again();
    if (changed) used();
    document.getElementById("double-open")?.focus({ preventScroll: true });
  });
  document.body.append(d);
  d.showModal();
  in_.querySelector("#double-h").focus();
}
