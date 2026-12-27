/* The season sheet: the kiss and cry's navy scoreboard (approved 2026-11-29, design/kiss-and-cry.html) for a whole
   season, from the skater's own records (season/model.js). One line at a time, the way scores come up after a program,
   then the season's best moment in gold and, signed in, the XP and levels the season added (0041's my_season). A tap
   shows everything at once; with Reduce Motion, everything is simply there. Nothing is put on the page as markup. */

import { keptFace } from "../frame/face.js";
import { levelFrom } from "./xp.js";
import { inkFor } from "./rewards.js";
import { hours, longestRun, momentWords } from "../season/model.js";

/* The best moment in words lives with the totals (season/model.js), shared with the week sheet. */
export { momentWords };

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const STEP = 550;

function row(label, value, small, cls) {
  const li = el("li", cls);
  li.append(el("span", "k", label));
  const v = el("span", "v", value);
  if (small) v.append(" ", el("small", null, small));
  li.append(v);
  return li;
}

/* The scoreboard's styles, for pages that don't already have them (Home, Sessions). */
function ensureStyles() {
  if ([...document.styleSheets].some((x) => (x.href || "").endsWith("/css/game.css"))) return Promise.resolve();
  return new Promise((ok) => {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/css/game.css" });
    link.addEventListener("load", ok);
    link.addEventListener("error", ok);
    document.head.append(link);
  });
}

/* season: seasonOf(); totals: seasonTotals(); best: momentWords() or null; who: a promise of { username, colour } or
   null; xp: a promise of mySeason() (null signed out). first: as in weeksheet.js. Resolves when closed. */
export async function showSeasonSheet({ season, totals: t, best, who, xp, first = null }) {
  await ensureStyles();
  await first?.(); // right before it opens, so nothing can come between
  return new Promise((resolve) => {
    const dialog = el("dialog", "kc");
    dialog.setAttribute("aria-labelledby", "kc-title");
    const board = el("div", "kc-board");
    const head = el("div", "kc-head");
    const title = el("div", "kc-title", `SEASON ${season.name.toUpperCase()}`);
    title.id = "kc-title";
    const heart = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    heart.setAttribute("viewBox", "0 0 40 28");
    heart.setAttribute("width", "40");
    heart.setAttribute("height", "28");
    heart.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M20 26 C6 17 2 11 6 6 C9 2 15 2 20 8 C25 2 31 2 34 6 C38 11 34 17 20 26 Z");
    path.setAttribute("fill", "#c8402f");
    heart.append(path);
    head.append(title, heart);

    const whoRow = el("div", "kc-who");
    const av = el("span", "kc-av", "★");
    av.setAttribute("aria-hidden", "true");
    const face = keptFace(); // the skater's own face, as at the top of every page; the letter only until Home has drawn one
    if (face) {
      const i = el("img");
      i.src = face;
      i.alt = "";
      av.replaceChildren(i);
      av.classList.add("kc-av--face");
    }
    const whoText = el("div");
    const whoName = el("b", null, t.over ? "Your season" : "Your season so far");
    whoText.append(whoName, el("span", "sub", season.span));
    Promise.resolve(who).then((w) => {
      if (w?.username) {
        whoName.textContent = t.over ? w.username : `${w.username} · so far`;
        if (face) return;
        av.textContent = w.username[0].toUpperCase();
        if (/^#[0-9a-f]{6}$/.test(w.colour || "")) {
          av.style.setProperty("--c", w.colour);
          av.style.setProperty("--ink", inkFor(w.colour));
        }
      }
    }).catch(() => {});
    whoRow.append(av, whoText);

    const rows = el("ol", "kc-rows");
    rows.append(row("Sessions", String(t.sessions)));
    rows.append(row("Time on the ice", hours(t.minutes)));
    rows.append(row("Rinks skated", String(t.rinks), t.topRink && t.rinks > 1 ? `mostly at ${t.topRink.name}` : t.topRink ? t.topRink.name : null));
    if (t.ratedUp.length) rows.append(row("Skills rated higher", String(t.ratedUp.length)));
    if (t.firsts.length) rows.append(row("First landings", String(t.firsts.length)));
    if (t.runs.all) rows.append(row("Program runs", String(t.runs.all), `${t.runs.clean} clean`));
    /* The longest weekly streak: weeks in a row with a session, or, signed in, with the goal ring closed. */
    const streak = row("Longest weekly streak", String(t.weeks), t.weeks === 1 ? "week" : "weeks");
    rows.append(streak);
    if (best) {
      const li = el("li", "pb kc-best");
      li.append(el("span", "k", "Best moment"), el("b", null, best.title), el("span", "sub", best.sub));
      rows.append(li);
    }

    const xpBox = el("div", "kc-xp");
    const said = el("p", "sr-only");
    said.setAttribute("aria-live", "polite");
    const big = el("div", "big");
    const num = el("span", null, "…");
    big.append(num, " XP");
    const why = el("div", "why", "this season");
    xpBox.append(big, why);
    xpBox.hidden = true;

    const lvl = el("div", "kc-lvl");
    const top = el("div", "kc-lvl-top");
    const lvlName = el("span");
    const lvlNum = el("span");
    top.append(lvlName, lvlNum);
    const bar = el("div", "bar");
    const fill = el("i");
    bar.append(fill);
    lvl.append(top, bar);
    lvl.hidden = true;

    const foot = el("div", "kc-foot");
    const hint = el("p", "hint", "Tap to see it all at once");
    const done = el("button", "btn kc-done", "Done");
    done.type = "button";
    foot.append(hint, done);

    board.append(head, whoRow, rows, xpBox, lvl, foot, said);
    dialog.append(board);
    document.body.append(dialog);
    document.documentElement.classList.add("celebrating");

    const timers = [];
    const items = [...rows.children];
    let shownAll = false, target = null, after = null, raf = 0;
    const setBar = (lv) => {
      lvlName.replaceChildren("Level ", el("b", null, String(lv.level)));
      lvlNum.textContent = `${lv.into} / ${lv.need} XP`;
      fill.style.setProperty("--w", `${Math.min(100, (lv.into / lv.need) * 100)}%`);
    };
    const countUp = (instant) => {
      if (target == null) return;
      cancelAnimationFrame(raf);
      if (instant || still()) {
        num.textContent = `+${target}`;
        setBar(after);
        return;
      }
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / 1100);
        num.textContent = `+${Math.round(target * (1 - (1 - p) ** 3))}`;
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      timers.push(setTimeout(() => setBar(after), 300));
    };
    const revealAll = () => {
      shownAll = true;
      timers.forEach(clearTimeout);
      for (const li of items) li.classList.add("in", "now");
      xpBox.classList.add("in", "now");
      lvl.classList.add("in", "now");
      hint.hidden = true;
      countUp(true);
    };
    let rowsDone = false;
    const xpWhenReady = () => {
      if (target == null || !rowsDone || shownAll) return;
      xpBox.classList.add("in");
      lvl.classList.add("in");
      countUp(false);
    };
    if (still()) revealAll();
    else {
      items.forEach((li, i) => timers.push(setTimeout(() => li.classList.add("in"), 300 + i * STEP)));
      timers.push(setTimeout(() => {
        rowsDone = true;
        hint.hidden = true;
        xpWhenReady();
      }, 300 + items.length * STEP));
    }
    board.addEventListener("click", (e) => {
      if (e.target.closest("button, a")) return;
      revealAll();
    });

    /* Signed in: the season's XP, and the weeks its goal ring closed, from the database. */
    Promise.resolve(xp).then((x) => {
      if (!x) return;
      if (x.rings.length) {
        const n = longestRun(x.rings);
        streak.querySelector(".v").replaceChildren(String(n), " ", el("small", null, n === 1 ? "week, ring closed" : "weeks, ring closed"));
      }
      if (!(x.gained > 0)) return;
      target = x.gained;
      const before = levelFrom(x.before);
      after = levelFrom(x.before + x.gained);
      why.textContent = after.level > before.level ? `this season · level ${before.level} to level ${after.level}` : `this season · level ${after.level}`;
      said.textContent = `${target} XP this season.`;
      setBar(before);
      xpBox.hidden = false;
      lvl.hidden = false;
      if (shownAll || still()) {
        xpBox.classList.add("in", "now");
        lvl.classList.add("in", "now");
        countUp(true);
      } else xpWhenReady();
    }).catch(() => {});

    done.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove("celebrating");
      dialog.remove();
      resolve();
    });
    dialog.showModal();
    done.focus({ preventScroll: true });
    dialog.scrollTop = 0; // on a small phone its last button would pull it down: it starts at the top
  });
}
