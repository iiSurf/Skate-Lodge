/* Home's blade card and New ice session (the owner, 2026-12-09: "the ice blade time is recorded and added at the end of
   each ice session. With the option to subtract or add minutes at the end"; drawn small in the new look, 2026-12-23).
   At your own limit the blade turns coral, with the two things to do. Everything here is read from and kept on this phone (skates go to the account like the settings);
   the clock's start never leaves the phone. Built with DOM calls, never HTML strings. */

import * as S from "../skates/model.js";
import { readSkates, writeSkates, readClock, readLog } from "../skates/store.js";
import { bladePicture } from "../skates/blade.js";
import { el, btn, link, longDay, sheet } from "../skates/ui.js";
import { keyOf } from "./logic.js";
import { toMin } from "../ice.js";
import { todayIn, minutesIn } from "../schedule.js";
import { openAfter, showScoreboard } from "./after.js";
import { icon } from "../frame/icons.js";
import { startIce, askCancel } from "../frame/go.js";
import { drawHero } from "./hero.js";
import { countsPractice } from "../account/practice.js";

/* For a skater whose club asks for practice hours only (home/practice.js): nobody else fetches it. */
const practice = () => (countsPractice() ? import("./practice.js").catch(() => null) : Promise.resolve(null));

const $ = (id) => document.getElementById(id);

/* The ice Home loaded (your picked sessions), so a timed session can take the rink of the one it was skated in. */
let ice = null;
export function iceIs(loaded) {
  ice = loaded;
}
const ZONE = "America/Los_Angeles";
function rinkFor(clock) {
  if (!ice) return null;
  const d = new Date(Date.parse(clock.startedAt));
  /* In the rinks' own time, which is how their sessions are written. */
  const day = todayIn(ZONE, d), at = minutesIn(ZONE, d);
  /* A picked session that day that you started within half an hour before it began, or while it was on. */
  const on = ice.sessions.find((s) => s && !s.cancelled && s.date === day && ice.isPick(keyOf(s)) && at >= toMin(s.start) - 30 && at < toMin(s.end));
  const rink = on && ice.rinks.get(on.rinkId);
  return rink ? { id: String(rink.id).slice(0, 40), name: String(rink.name || "").slice(0, 80) } : null;
}

/* ---------- the blade card ---------- */

/* Small, beside your level (the new look, 2026-12-23): the blade, a bar for the hours on it, and where that is of your own
   limit. A tap opens My skates; at the limit it turns coral and opens what to do about it. */
function showCard() {
  const box = $("hm-blade"), skates = readSkates(), pair = S.currentPair(skates), v = pair && S.pairView(skates, pair, readLog().sessions), due = v?.state === "due";
  const kind = pair?.kind || "classic", bar = el("span", "lk-meter"), fill = el("i"), of = pair ? Math.round(pair.limitMin / 60) : 0;
  let a;
  if (due) a = btn("", "hm-card hm-card--due", () => openAlert(v));
  else a = link("", pair ? "hm-card" : "hm-card hm-card--new", pair ? "/skates" : "/skates#setup");
  const words = el("span", "hm-card-words"), say = !pair ? "Add your skates" : due ? "Time to sharpen" : `${Math.floor(v.min / 60)} of ${of} h`, then = !pair ? "Know when to sharpen" : due ? (v.over ? `${S.hm(v.over)} over` : "Due now") : "Blades";
  fill.style.setProperty("--p", `${pair ? v.pct : 0}%`);
  bar.dataset.c = due ? "due" : "blade";
  bar.append(fill);
  words.append(el("b", null, say), el("small", null, then));
  a.append(el("b", "hm-card-h", "Blades"), bladePicture(kind, 0, { due }), ...(pair ? [bar] : []), words);
  if (pair) a.setAttribute("aria-label", due ? `Blades: time to sharpen, ${then.toLowerCase()}` : `Blades: ${S.hm(v.min)} of ${of} hours, ${S.STATE_WORDS[v.state].toLowerCase()}. Open My skates`);
  box.replaceChildren(a);
  return v || null;
}

/* ---------- New ice session ---------- */

/* On a phone the skate button in the menu starts it (frame/go.js); in a wide window these three are on the village. While
   the clock runs, both show how to end it. */
function showIce(saved = null) {
  const box = $("hm-ice"), clock = readClock(), row = el("div", "hm-acts");
  if (clock) {
    const endBtn = btn("End session", "btn hm-end", () => endIt(clock, endBtn));
    const cancel = btn("Cancel it", "btn btn--plain", () => askCancel(cancel));
    row.append(endBtn, cancel);
    box.replaceChildren(row);
    return drawHero();
  }
  const go = btn("", "btn hm-go", () => startIce((t) => box.append(el("p", "sk-saved", t))) && box.querySelector(".hm-end")?.focus({ preventScroll: true }));
  go.append(icon("skate"), "Start");
  const more = [["warm", "Warm up", "/warmup"], ["sessions", "Sessions", "/sessions"]].map(([pic, name, href]) => {
    const a = link("", "btn btn--plain", href);
    a.append(icon(pic), name);
    return a;
  });
  row.classList.add("is-wide");
  row.append(go, ...more);
  box.replaceChildren(row);
  if (saved) {
    const done = el("p", "sk-saved");
    done.setAttribute("role", "status");
    done.tabIndex = -1;
    done.append(`Saved: ${S.hm(saved.minutes)} on the ice${saved.skates ? ", added to your blades" : ""}.`);
    box.append(done);
  }
  drawHero();
}
/* The skate button starts and cancels the clock, and asks for the end, from any page (frame/go.js). */
addEventListener("skatelodge:clock", () => refresh());
const practiceCard = () => practice().then((m) => (m ? m.draw($("hm-practice")) : ($("hm-practice").hidden = true)));
addEventListener("skatelodge:practice", practiceCard);
addEventListener("skatelodge:end", endNow);
export function endNow() {
  const clock = readClock();
  if (clock) endIt(clock, $("hm-ice").querySelector(".hm-end"));
}

/* From Save until the kiss and cry closes, the full-blade alert waits: on a slow phone it opened first (the sweep, 2026-12-25). */
let scoring = false;
/* A skate begun for a club is checked out of first, while you're still at the rink, and then comes After skating. */
async function endIt(clock, opener) {
  const m = await practice();
  if (m) await m.beforeEnd(opener).catch(() => {});
  if (readClock()?.startedAt === clock.startedAt) openEnd(clock, opener);
}
/* End session opens the After skating sheet (home/after.js, the owner, 2026-12-13). Once it's saved, the card and the
   button are drawn again with a line saying so; the sheet asked the sore spot and the punch, so they aren't offered
   again here. The focus comes back to the button that opened it, or to the line saying it's saved. */
function openEnd(clock, opener) {
  openAfter(clock, {
    rink: rinkFor(clock),
    done: (saved) => {
      if (!saved) return opener?.isConnected && opener.focus();
      scoring = true;
      dispatchEvent(new Event("skatelodge:clock")); // the skate button's gold ring goes out
      const v = refresh(saved);
      $("hm-ice").querySelector(".sk-saved")?.focus();
      /* Then the kiss and cry, once, as after Practice's Save; closing it comes back to Home (and the full-blade alert,
         if the blades just filled). */
      showScoreboard(saved).catch(() => {}).finally(() => {
        scoring = false;
        $("hm-ice").querySelector(".sk-saved")?.focus();
        if (v?.alert && !document.querySelector("dialog[open]")) openAlert(v);
      });
    },
  });
}

/* ---------- the full-blade alert (page D of the first drawing) ---------- */

function openAlert(v) {
  const since = v.cut.sharpened ? `since ${longDay(v.cut.day)}` : "on them";
  const { d, in_ } = sheet("Your blades are due for sharpening", `${S.hm(v.min)} ${since}. Dull blades slip on edges and landings, so it's a good time to book a sharpening.`);
  const acts = el("div", "sk-stack");
  acts.append(
    link("Find a skate shop", "btn btn--warn", "/shops"),
    link("I got them sharpened", "btn sk-line", "/skates#sharpened"),
    btn("Remind me later", "btn btn--plain", () => {
      writeSkates(S.alertSeen(readSkates(), v.pair.id, { later: true, min: v.min }));
      d.close();
    }),
  );
  in_.append(acts, el("p", "sk-hint", "Tap Remind me later to be asked again after 3 more hours on the ice."));
  /* Shown once: seen as soon as it opens, whichever way it's left. */
  writeSkates(S.alertSeen(readSkates(), v.pair.id));
  d.showModal();
}

/* Draws the card and the button again: when Home opens, after a session is saved, and when another page changed them. */
export function refresh(saved = null) {
  const v = showCard();
  showIce(saved);
  practiceCard();
  /* A moment after Home opens, so it doesn't arrive in the middle of the page's change. */
  /* After a save it waits for the kiss and cry to close (openEnd). */
  if (v?.alert && !saved && typeof HTMLDialogElement === "function" && !scoring) setTimeout(() => !document.querySelector("dialog[open]") && openAlert(v), 700);
  return v;
}
