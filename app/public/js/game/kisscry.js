/* The kiss and cry: after saving a session, your own 3-D skater cheers under the spotlight while the XP counts up and the level
   bar fills, the way scores come up after a program (the owner's pick 2027-01-01, design/celebrations-new.jpg; before it, the
   scoreboard of 2026-11-29). The numbers come from the phone's own log at once; the XP comes from the database. A tap shows
   everything at once; with Reduce Motion, everything is simply there. Then a new level, if there is one. */

import { levelFrom, breakdown, afterBonus } from "./xp.js";
import { ROAD } from "./rewards.js";
import { wordsOf, artOf, drawMine, inOrder } from "./gifts.js";
import { hours } from "../season/model.js";
import { localWorn } from "../skill/outfit.js";
import { el, after as comes, still, topOf, beams, stats, note, starsOf, confettiBits, you, drawYou, partyDialog } from "../celebrate/party.js";

/* numbers: from sessionNumbers(); when: whenWhere()'s "Saturday at North Star Ice"; pbName: the personal best's skill name;
   progress: a promise of myProgress(sessionId). Resolves when closed. */
export function showKissAndCry({ numbers, when, pbName, progress }) {
  return new Promise((resolve) => {
    const { dialog, sheet } = partyDialog("pt-skate", "kc-title"), pics = [];
    const top = topOf(when, numbers.empty ? "Session saved" : "Nice skate", "kc-title");
    const stage = el("div", "pt-stage"), cards = el("div", "pt-cards");

    /* The XP, big, beside the skater. A tap on it shows what it's made of. */
    const xp = el("button", "pt-xp"), num = el("b");
    xp.type = "button";
    xp.hidden = true;
    xp.setAttribute("aria-expanded", "false");
    xp.setAttribute("aria-controls", "kc-parts");
    xp.append(num, el("span", null, "XP"));
    stage.append(you("party-cheer", pics), xp);

    const row = [[hours(numbers.minutes), "on the ice"], [String(numbers.practiced), numbers.practiced === 1 ? "skill" : "skills"]];
    if (numbers.tries > 0) row.push([`${numbers.landed}/${numbers.tries}`, "landed"]);
    else if (numbers.targets > 0) row.push([`${numbers.met}/${numbers.targets}`, numbers.targets === 1 ? "target" : "targets"]);
    cards.append(stats(row));
    if (numbers.pb) {
      const img = el("img");
      img.alt = "";
      pics.push({ img, id: numbers.pb.skillId });
      cards.append(note(img, `Your best ${pbName || "yet"}`, starsOf(numbers.pb.stars)));
    }
    const parts = el("dl", "pt-card pt-parts");
    parts.id = "kc-parts";
    parts.hidden = true;
    const why = el("p", "pt-card pt-why");
    why.hidden = true;
    const lvl = el("div", "pt-card pt-level"), lvlTop = el("div"), lvlName = el("b"), lvlNum = el("small"), bar = el("span", "pt-bar"), fill = el("i");
    lvlTop.append(lvlName, lvlNum);
    bar.append(fill);
    lvl.append(lvlTop, bar);
    lvl.hidden = true;
    cards.append(parts, why, lvl);
    [...cards.children].forEach((c, i) => comes(c, 0.35 + i * 0.13).classList.add("pt-e", "pt-rise"));

    /* The scoreboard said once as it opens, as words (the screen-reader pass, 2026-12-13); the XP follows in its own line, once,
       and never each number as it counts. */
    const board1 = el("p", "sr-only");
    board1.setAttribute("role", "status");
    const boardWords = [`${numbers.minutes} ${numbers.minutes === 1 ? "minute" : "minutes"} on the ice`, `${numbers.practiced} ${numbers.practiced === 1 ? "skill" : "skills"} practiced`,
      numbers.tries > 0 ? `${numbers.landed} of ${numbers.tries} jumps landed` : "", numbers.targets > 0 ? `${numbers.met} of ${numbers.targets} targets met` : "",
      numbers.pb ? `a personal best on ${pbName || "a skill"}, ${numbers.pb.stars} ${numbers.pb.stars === 1 ? "star" : "stars"}` : ""].filter(Boolean).join(", ") + ".";
    const said = el("p", "sr-only");
    said.setAttribute("aria-live", "polite");

    const acts = el("div", "pt-acts"), done = el("button", "btn pt-go", "Done");
    done.type = "button";
    acts.append(done);
    sheet.append(beams(), top, stage, cards, acts, board1, said);
    document.body.append(dialog);
    document.documentElement.classList.add("celebrating");

    /* The reveal. */
    const timers = [];
    let shownAll = still(), xpTarget = null, after = null, before = null, raf = 0;
    const setBar = (lv) => {
      lvlName.textContent = `Level ${lv.level}`;
      lvlNum.textContent = `${lv.into} of ${lv.need} XP`;
      fill.style.setProperty("--w", `${Math.min(100, (lv.into / lv.need) * 100)}%`);
    };
    const fillBar = () => after && setBar(after.level > before.level ? { level: before.level, into: before.need, need: before.need } : after);
    const showXp = () => {
      if (xpTarget == null) return;
      cancelAnimationFrame(raf);
      if (shownAll) {
        num.textContent = `+${xpTarget.toLocaleString("en-US")}`;
        return void fillBar();
      }
      const t0 = performance.now(), step = (t) => {
        const p = Math.min(1, (t - t0) / 1100);
        num.textContent = `+${Math.round(xpTarget * (1 - (1 - p) ** 3)).toLocaleString("en-US")}`;
        if (p < 1) raf = requestAnimationFrame(step);
      };
      num.textContent = "+0";
      raf = requestAnimationFrame(step);
      timers.push(setTimeout(fillBar, 300));
    };
    sheet.addEventListener("click", (e) => {
      if (e.target.closest("button, a")) return;
      shownAll = true;
      timers.forEach(clearTimeout);
      dialog.classList.add("pt-now");
      showXp();
    });
    xp.addEventListener("click", () => {
      parts.hidden = !parts.hidden;
      xp.setAttribute("aria-expanded", String(!parts.hidden));
      if (!parts.hidden) parts.scrollIntoView?.({ block: "nearest", behavior: still() ? "auto" : "smooth" });
    });

    /* The XP, from the database. */
    const tell = (...words) => {
      why.replaceChildren(...words);
      why.hidden = false;
    };
    const account = (text) => Object.assign(el("a", null, text), { href: "/account" });
    Promise.resolve(progress).then((p) => {
      if (!p || p.signedIn === false) return tell("Sign in to earn XP for your sessions. ", account("Your account"));
      if (p.error) return tell("Your XP will show when you're back online.");
      const s = p.session;
      if (!s) return tell("This device's log isn't in your account yet. ", account("Move it in"), " to earn XP.");
      /* What this session added to the total: its own XP and any goal ring it closed, within the day's limit. */
      xpTarget = Math.max(0, Number(s.added) || 0);
      said.textContent = `${xpTarget} XP.`;
      const nothing = !s.eligible && numbers.empty, lines = nothing ? [] : breakdown(s.parts);
      const line = (label, n) => parts.append(el("dt", null, label), el("dd", null, String(n)));
      for (const [label, n] of lines) line(label, n);
      if (s.parts?.checked_in) line("Checked in at the rink", "× 1.5");
      for (const [label, n] of afterBonus(s.parts)) line(label, n);
      /* Homework from a coach this session met: 15 each, in "added" (bug hunt PR-3). */
      const hw = Math.max(0, Number(s.homework) || 0);
      if (hw) line(hw === 1 ? "Coach homework done" : `${hw} homework skills done`, 15 * hw);
      if (s.ring_closed) line("Weekly goal ring closed", 30);
      /* Nothing to open: the number is only a number. */
      xp.disabled = !parts.children.length;
      /* The limit of the session's own day, which Double XP doubles (bug hunt GAME-2). */
      const limit = `${s.today === false ? "That day's" : "Today's"} limit is ${s.cap || p.cap} XP${s.fresh ? " (Double XP)" : ""}`;
      if (nothing) tell("Nothing in this session yet. Add minutes, a skill or a note and it earns XP.");
      else if (!s.eligible) tell("This session is older than your account, or reached your account more than 2 days later, so it earns no XP.");
      else if (s.capped) tell(`${limit}, so this session added ${xpTarget.toLocaleString("en-US")}.`);
      after = levelFrom(p.total);
      before = levelFrom(Math.max(0, p.total - xpTarget));
      setBar(before);
      xp.classList.toggle("is-long", xpTarget > 999);
      xp.hidden = false;
      lvl.hidden = false;
      showXp();
    });

    done.addEventListener("click", () => {
      if (after && before && after.level > before.level) newLevel(dialog, sheet, before.level, after);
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
    drawYou(pics);
    const sayAt = setTimeout(() => (board1.textContent = boardWords), 300);
    dialog.addEventListener("close", () => clearTimeout(sayAt));
  });
}

/* Where each kind of gift is waiting. */
const WHERE = { buddy: "Its egg is waiting in Trophies", set: "Wear it from your Wardrobe", colour: "Choose it in Edit profile", title: "Choose it in Edit profile" };
const KIND = { buddy: "A new buddy" };

/* A new level, in the same sheet: its number behind your skater, and what it unlocked, from the same list as the level road. */
function newLevel(dialog, sheet, from, now) {
  dialog.classList.replace("pt-skate", "pt-newlevel");
  dialog.classList.remove("pt-now");
  const pics = [], mine = [], stage = el("div", "pt-stage"), cards = el("div", "pt-cards");
  const number = el("div", `pt-number pt-e pt-pop${now.level > 99 ? " is-long" : ""}`, String(now.level));
  number.setAttribute("aria-hidden", "true");
  stage.append(number, confettiBits(), you("party-cheer", pics));
  const name = el("div", "pt-card pt-run"), h = el("h2", null, `Level ${now.level}`), next = el("p", null, `${(now.need - now.into).toLocaleString("en-US")} XP to level ${now.level + 1}`);
  h.id = "kc-title";
  next.id = "kc-next";
  name.append(h, next);
  cards.append(name);
  const got = inOrder(ROAD.filter((r) => r.level > from && r.level <= now.level)), [first, ...rest] = got;
  const nameOf = (r) => { const w = wordsOf(r); return w.also || w.name; };
  if (first) {
    cards.append(note(artOf(first, localWorn(), mine), KIND[first.kind] || nameOf(first), WHERE[first.kind] || wordsOf(first).what));
    if (rest.length) {
      const more = el("div", "pt-card pt-run pt-also");
      more.append(el("small", null, `Also unlocked: ${rest.map((r) => (r.kind === "buddy" ? "a new buddy" : nameOf(r))).join(", ")}`));
      cards.append(more);
    }
  }
  [...cards.children].forEach((c, i) => comes(c, 0.3 + i * 0.13).classList.add("pt-e", "pt-rise"));
  const acts = el("div", "pt-acts"), keep = el("button", "btn pt-go", "Keep going");
  keep.type = "button";
  keep.addEventListener("click", () => dialog.close());
  /* The focus moves to Keep going, which carries the news, so a screen reader hears it. */
  keep.setAttribute("aria-describedby", "kc-title kc-next");
  acts.append(keep);
  sheet.replaceChildren(stage, cards, acts);
  keep.focus({ preventScroll: true });
  dialog.scrollTop = 0;
  drawYou(pics);
  drawMine(mine);
}
