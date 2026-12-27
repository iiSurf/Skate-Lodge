/* The kiss and cry: after saving a session, a full-screen scoreboard reveals one line at a time, then the XP counts up
   and the level bar fills, the way scores come up after a program (the owner approved the look, 2026-11-29, from
   design/kiss-and-cry.html). The lines come from the phone's own log at once; the XP comes from the database. A tap shows
   everything at once; with Reduce Motion, everything is simply there. Then a new level, if there is one. */

import { keptFace } from "../frame/face.js";
import { levelFrom, breakdown, afterBonus } from "./xp.js";
import { ROAD } from "./rewards.js";
import { inkFor } from "./rewards.js";
import { wordsOf } from "./gifts.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const STEP = 550;

function row(label, value, small, cls, said) {
  const li = el("li", cls);
  li.append(el("span", "k", label));
  const v = el("span", "v", value);
  if (said) {
    /* "3 stars", not "black star black star black star". A label is only read out on something with a role. */
    v.setAttribute("role", "img");
    v.setAttribute("aria-label", said);
  }
  if (small) v.append(" ", el("small", null, small));
  li.append(v);
  return li;
}

/* numbers: from sessionNumbers(); when: "Saturday 14 November · North Star Ice"; who: { username } or null;
   pbName: the personal best's skill name; progress: a promise of myProgress(sessionId). Resolves when closed. */
export function showKissAndCry({ numbers, when, who, pbName, progress }) {
  return new Promise((resolve) => {
    const dialog = el("dialog", "kc");
    dialog.setAttribute("aria-labelledby", "kc-title");
    const starWords = numbers.pb ? `${numbers.pb.stars} ${numbers.pb.stars === 1 ? "star" : "stars"}` : "";
    const board = el("div", "kc-board");
    const head = el("div", "kc-head");
    const title = el("div", "kc-title", "KISS AND CRY");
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
    const whoName = el("b", null, "Your session");
    whoText.append(whoName, el("span", "sub", when));
    /* The name arrives when it arrives; the scoreboard never waits for it. */
    Promise.resolve(who).then((w) => {
      if (w?.username) {
        whoName.textContent = w.username;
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
    rows.append(row("Time on the ice", String(numbers.minutes), "min"));
    rows.append(row("Skills practiced", String(numbers.practiced)));
    if (numbers.tries > 0) rows.append(row("Jumps landed", String(numbers.landed), `of ${numbers.tries}`));
    if (numbers.targets > 0) rows.append(row("Targets met", String(numbers.met), `of ${numbers.targets}`));
    if (numbers.pb) rows.append(row(`Personal best · ${pbName || "a skill"}`, "★".repeat(numbers.pb.stars), null, "pb", starWords));
    /* The scoreboard said once as it opens, as words (the screen-reader pass, 2026-12-13); the XP follows in its own line. */
    const board1 = el("p", "sr-only");
    board1.setAttribute("role", "status");
    const boardWords = [`${numbers.minutes} ${numbers.minutes === 1 ? "minute" : "minutes"} on the ice`, `${numbers.practiced} ${numbers.practiced === 1 ? "skill" : "skills"} practiced`,
      numbers.tries > 0 ? `${numbers.landed} of ${numbers.tries} jumps landed` : "", numbers.targets > 0 ? `${numbers.met} of ${numbers.targets} targets met` : "",
      numbers.pb ? `a personal best on ${pbName || "a skill"}, ${starWords}` : ""].filter(Boolean).join(", ") + ".";

    const xp = el("div", "kc-xp");
    /* Screen readers hear the final number once, not every step of the count. */
    const said = el("p", "sr-only");
    said.setAttribute("aria-live", "polite");
    const big = el("div", "big");
    const num = el("span", null, "…");
    big.append(num, " XP");
    const why = el("div", "why", "Adding up your XP…");
    const parts = el("div", "kc-breakdown");
    xp.append(big, why, parts);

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

    board.append(head, whoRow, rows, xp, lvl, foot, board1, said);
    dialog.append(board);
    document.body.append(dialog);
    document.documentElement.classList.add("celebrating");

    /* The reveal. */
    const timers = [];
    const items = [...rows.children];
    let shownAll = false, xpTarget = null, after = null, before = null, raf = 0;
    const setBar = (lv) => {
      lvlName.replaceChildren("Level ", el("b", null, String(lv.level)));
      lvlNum.textContent = `${lv.into} / ${lv.need} XP`;
      fill.style.setProperty("--w", `${Math.min(100, (lv.into / lv.need) * 100)}%`);
    };
    const showXp = (instant) => {
      if (xpTarget == null) return;
      cancelAnimationFrame(raf);
      if (instant || still()) {
        num.textContent = `+${xpTarget}`;
        if (after) setBar(after.level > before.level ? { level: before.level, into: before.need, need: before.need } : after);
        return;
      }
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / 1100);
        num.textContent = `+${Math.round(xpTarget * (1 - (1 - p) ** 3))}`;
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      if (after) timers.push(setTimeout(() => setBar(after.level > before.level ? { level: before.level, into: before.need, need: before.need } : after), 300));
    };
    const revealAll = () => {
      shownAll = true;
      timers.forEach(clearTimeout);
      for (const li of items) li.classList.add("in", "now");
      xp.classList.add("in", "now");
      lvl.classList.add("in", "now");
      hint.hidden = true;
      showXp(true);
    };
    if (still()) revealAll();
    else {
      items.forEach((li, i) => timers.push(setTimeout(() => li.classList.add("in"), 300 + i * STEP)));
      timers.push(setTimeout(() => xp.classList.add("in"), 300 + items.length * STEP + 200));
    }
    board.addEventListener("click", (e) => {
      if (e.target.closest("button, a")) return;
      revealAll();
    });

    /* The XP, from the database. */
    Promise.resolve(progress).then((p) => {
      if (!p || p.signedIn === false) {
        num.textContent = "—";
        why.replaceChildren("Sign in to earn XP for your sessions. ", Object.assign(el("a", null, "Your account"), { href: "/account" }));
        return;
      }
      if (p.error) {
        num.textContent = "—";
        why.textContent = "Your XP will show when you're back online.";
        return;
      }
      const s = p.session;
      if (!s) {
        num.textContent = "—";
        why.replaceChildren("This device's log isn't in your account yet. ", Object.assign(el("a", null, "Move it in"), { href: "/account" }), " to earn XP.");
        return;
      }
      if (s.parts?.checked_in) {
        const stamp = row("Checked in at the rink", "× 1.5", null, "here");
        rows.append(stamp);
        items.push(stamp);
        if (shownAll || still()) stamp.classList.add("in", "now");
        else timers.push(setTimeout(() => stamp.classList.add("in"), 100));
      }
      /* What this session added to the total: its own XP and any goal ring it closed, within the day's limit. */
      xpTarget = Math.max(0, Number(s.added) || 0);
      said.textContent = `${xpTarget} XP.`;
      const nothing = !s.eligible && numbers.empty, lines = nothing ? [] : breakdown(s.parts);
      for (const [label, n] of lines) parts.append(el("span", null, label), el("b", null, String(n)));
      if (s.parts?.checked_in) parts.append(el("span", "times", "Checked in at the rink"), el("b", "times", "× 1.5"));
      for (const [label, n] of afterBonus(s.parts)) parts.append(el("span", null, label), el("b", null, String(n)));
      /* Homework from a coach this session met: 15 each, in "added" (bug hunt PR-3). */
      const hw = Math.max(0, Number(s.homework) || 0);
      if (hw) parts.append(el("span", null, hw === 1 ? "Coach homework done" : `${hw} homework skills done`), el("b", null, String(15 * hw)));
      /* The limit of the session's own day, which Double XP doubles (bug hunt GAME-2). */
      const limit = `${s.today === false ? "That day's" : "Today's"} limit is ${s.cap || p.cap} XP${s.fresh ? " (Double XP)" : ""}`;
      why.textContent = nothing ? "Nothing in this session yet. Add minutes, a skill or a note and it earns XP."
        : !s.eligible
        ? "This session is older than your account, or reached your account more than 2 days later, so it earns no XP."
        : s.capped ? `${limit}, so this session added ${xpTarget}.`
        : s.ring_closed ? "30 of these XP are for closing your weekly goal ring." : "";
      after = levelFrom(p.total);
      before = levelFrom(Math.max(0, p.total - xpTarget));
      setBar(before);
      lvl.hidden = false;
      if (shownAll || still()) {
        lvl.classList.add("in", "now");
        showXp(true);
      } else {
        lvl.classList.add("in");
        showXp(false);
      }
    });

    /* Done: a new level first, if there is one. */
    const levelUp = () => {
      const up = el("div", "kc-levelup");
      const rays = el("div", "rays");
      const medal = el("div", "medal");
      const inner = el("div");
      inner.append(el("small", null, "LEVEL"), el("b", null, String(after.level)));
      medal.append(inner);
      const h = el("h2", null, `Level ${after.level}!`);
      h.id = "kc-title";
      title.removeAttribute("id");
      const next = el("p", null, `Level ${after.level + 1} is ${after.need - after.into} XP away.`);
      next.id = "kc-next";
      /* What the new level (or levels) unlocked, from the same list as the level road. */
      const got = ROAD.filter((r) => r.level > before.level && r.level <= after.level);
      const gift = got.length ? el("p", "kc-gift", `Unlocked: ${got.map((r) => { const w = wordsOf(r); return w.also || w.name; }).join(", ")}.${got.some((r) => r.kind === "buddy") ? " A new buddy is waiting to hatch in Trophies." : got.some((r) => r.kind === "set") ? " Wear it from your Wardrobe." : got.some((r) => r.kind === "colour" || r.kind === "title") ? " Choose it in Edit profile." : ""}`) : null;
      const keep = el("button", "btn kc-done", "Keep going");
      keep.type = "button";
      keep.addEventListener("click", () => dialog.close());
      up.append(rays, medal, h, ...(gift ? [gift] : []), next, keep);
      board.replaceWith(up);
      /* The focus moves to Keep going, which carries the news, so a screen reader hears it. */
      keep.setAttribute("aria-describedby", "kc-title kc-next");
      keep.focus();
    };
    done.addEventListener("click", () => {
      if (after && before && after.level > before.level) levelUp();
      else dialog.close();
    });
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
    const sayAt = setTimeout(() => (board1.textContent = boardWords), 300);
    dialog.addEventListener("close", () => clearTimeout(sayAt));
  });
}
