/* Home's blade card and New ice session (the owner, 2026-12-09: draft 12, "The studio"; "the ice blade time is recorded
   and added at the end of each ice session. With the option to subtract or add minutes at the end"). The blade is the
   progress bar: it fills as you skate, up to your own limit, and turns into draft 19's coral blade at the limit, with
   the two things to do. Everything here is read from and kept on this phone (skates go to the account like the settings);
   the clock's start never leaves the phone. Built with DOM calls, never HTML strings. */

import * as S from "../skates/model.js";
import * as C from "../skates/clock.js";
import { readSkates, writeSkates, readClock, writeClock, clearClock, readLog } from "../skates/store.js";
import { bladePicture } from "../skates/blade.js";
import { el, btn, link, counter, longDay, sheet } from "../skates/ui.js";
import { keyOf } from "./logic.js";
import { toMin } from "../ice.js";
import { todayIn, minutesIn } from "../schedule.js";
import { openAfter, showScoreboard } from "./after.js";
import { icon } from "../frame/icons.js";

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

function showCard() {
  const box = $("hm-blade");
  const skates = readSkates();
  const pair = S.currentPair(skates);
  box.replaceChildren();
  box.className = "sk-card sk-studio";
  if (!pair) {
    const top = el("div", "sk-split");
    top.append(el("p", "sk-eb", "Blade time"));
    box.append(top, el("p", "sk-lead", "Count the time on your blades, and know when to sharpen."), bladePicture("classic", 0));
    box.append(link("Set up your skates", "btn sk-line sk-wide", "/skates#setup"));
    return null;
  }
  const v = S.pairView(skates, pair, readLog().sessions);
  if (v.state === "due") {
    box.className = "sk-card sk-ember";
    const top = el("div", "sk-split");
    top.append(el("p", "sk-eb sk-eb--due", "Time to sharpen"), el("span", "sk-chip sk-chip--due", `${Math.round(pair.limitMin / 60)} h reached`));
    const row = el("div", "sk-split sk-end");
    row.append(counter(v.min), el("span", "sk-dim", v.over ? `${S.hm(v.over)} over` : "Right at your limit"));
    const acts = el("div", "sk-row2");
    acts.append(link("Find a skate shop", "btn btn--warn", "/shops"), link("I got them sharpened", "btn sk-line", "/skates#sharpened"));
    box.append(top, bladePicture(pair.kind, 100, { due: true }), row, acts);
    return v;
  }
  const a = el("a", "sk-cardlink");
  a.href = "/skates";
  a.setAttribute("aria-label", `Blade time: ${S.hm(v.min)} of ${Math.round(pair.limitMin / 60)} hours, ${S.STATE_WORDS[v.state].toLowerCase()}. Open My skates.`);
  const top = el("div", "sk-split");
  top.append(el("p", "sk-eb", "Blade time"), el("span", `sk-chip sk-chip--${v.state}`, S.STATE_WORDS[v.state]));
  const row = el("div", "sk-split sk-end");
  row.append(counter(v.min), el("span", "sk-dim", `of ${Math.round(pair.limitMin / 60)} h · ${S.hm(v.left)} left`));
  a.append(top, row, bladePicture(pair.kind, v.pct));
  box.append(a);
  return v;
}

/* ---------- New ice session ---------- */

function showIce(saved = null) {
  const box = $("hm-ice");
  box.replaceChildren();
  const clock = readClock();
  if (clock) {
    box.className = "sk-onice";
    const words = el("div", "sk-onice-words");
    words.append(el("b", null, `On the ice since ${C.sinceWords(clock)}`), el("span", null, "Phone in your bag. End it when you step off."));
    const acts = el("div", "sk-onice-acts");
    const endBtn = btn("End session", "btn", () => openEnd(clock, endBtn));
    acts.append(endBtn, btn("Cancel", "btn btn--plain", () => openCancel()));
    box.append(words, acts);
    return;
  }
  box.className = "sk-ice";
  /* Warm up sits before New ice session, the step right before it (the owner, 2026-12-13), and Past sessions after it
     (the owner, 2026-12-22: "right next to starting a new ice session"). */
  const row = el("div", "sk-gorow");
  const warm = link("", "sk-warm", "/warmup");
  warm.append(icon("warm"), el("span", null, "Warm up"));
  const go = btn("", "sk-go", startSession);
  go.append(el("i", null, "+"), el("span", null, "New ice session"));
  const past = link("", "sk-warm sk-past", "/sessions");
  past.append(icon("sessions"), el("span", null, "Past sessions"));
  row.append(warm, go, past);
  box.append(row);
  if (saved) {
    const done = el("p", "sk-saved");
    done.setAttribute("role", "status");
    done.tabIndex = -1;
    done.append(`Saved: ${S.hm(saved.minutes)} on the ice${saved.skates ? ", added to your blades" : ""}.`);
    box.append(done);
  } else box.append(el("p", "sk-hint", "Warm up off the ice first, then tap New ice session as you step on."));
}

function startSession() {
  const skates = readSkates();
  if (!writeClock(C.startClock(skates.current))) {
    $("hm-ice").append(el("p", "sk-hint", "This browser isn't letting anything be kept (a private window does this)."));
    return;
  }
  showIce();
}

function openCancel() {
  const { d, in_ } = sheet("Cancel this session?", "Nothing is saved and the clock stops.");
  const acts = el("div", "sk-row2");
  acts.append(btn("Keep it running", "btn btn--plain", () => d.close()), btn("Cancel it", "btn btn--warn", () => {
    clearClock();
    d.close();
    showIce();
  }));
  in_.append(acts);
  d.showModal();
}

/* End session opens the After skating sheet (home/after.js, the owner, 2026-12-13). Once it's saved, the card and the
   button are drawn again with a line saying so; the sheet asked the sore spot and the punch, so they aren't offered
   again here. The focus comes back to the button that opened it, or to the line saying it's saved. */
function openEnd(clock, opener) {
  openAfter(clock, {
    rink: rinkFor(clock),
    done: (saved) => {
      if (!saved) return opener?.isConnected && opener.focus();
      const v = refresh(saved);
      $("hm-ice").querySelector(".sk-saved")?.focus();
      /* Then the kiss and cry, once, as after Practice's Save; closing it comes back to Home (and the full-blade alert,
         if the blades just filled). */
      showScoreboard(saved).catch(() => {}).finally(() => {
        $("hm-ice").querySelector(".sk-saved")?.focus();
        if (v?.alert && !document.querySelector("dialog[open]")) openAlert(v);
      });
    },
  });
}

/* ---------- the full-blade alert (page D of the first drawing) ---------- */

function openAlert(v) {
  const since = v.cut.sharpened ? `since ${longDay(v.cut.day)}` : "on them";
  const { d, in_ } = sheet("Your blades are full", `${S.hm(v.min)} ${since}. Dull blades slip on edges and landings, so it's a good time to book a sharpening.`);
  const acts = el("div", "sk-stack");
  acts.append(
    link("Find a skate shop", "btn btn--warn", "/shops"),
    link("I got them sharpened", "btn sk-line", "/skates#sharpened"),
    btn("Remind me later", "btn btn--plain", () => {
      writeSkates(S.alertSeen(readSkates(), v.pair.id, { later: true, min: v.min }));
      d.close();
    }),
  );
  in_.append(acts, el("p", "sk-hint", "Remind me later asks again after 3 more hours on the ice."));
  /* Shown once: seen as soon as it opens, whichever way it's left. */
  writeSkates(S.alertSeen(readSkates(), v.pair.id));
  d.showModal();
}

/* Draws the card and the button again: when Home opens, after a session is saved, and when another page changed them. */
export function refresh(saved = null) {
  const v = showCard();
  showIce(saved);
  /* A moment after Home opens, so it doesn't arrive in the middle of the page's change. */
  /* After a save it waits for the kiss and cry to close (openEnd). */
  if (v?.alert && !saved && typeof HTMLDialogElement === "function") setTimeout(() => !document.querySelector("dialog[open]") && openAlert(v), 700);
  return v;
}
