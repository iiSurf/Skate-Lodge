/* What the skate button opens (the new look, the owner, 2026-12-23, design/new-look-mix-home.jpg): New ice session, Warm up
   and Past sessions, the three that used to be a row on Home; or, while the clock runs, how long it has been and End
   session. Starting keeps the clock on this phone only and goes to Home, where the session is ended (home/skates.js).
   DOM calls only. */

import * as C from "../skates/clock.js";
import { readClock, readSkates, writeClock, clearClock } from "../skates/store.js";
import { hm } from "../skates/model.js";
import { el, btn, sheet } from "../skates/ui.js";
import { thing } from "./icons.js";

const onHome = () => /^\/home(\.html)?\/?$/.test(location.pathname);
const tell = (name) => window.dispatchEvent(new Event(name));

function tile(what, words, small, act) {
  const x = typeof act === "string" ? el("a", "go-row") : btn("", "go-row", act);
  if (typeof act === "string") x.href = act;
  const w = el("span", "go-words");
  w.append(el("b", null, words));
  if (small) w.append(el("small", null, small));
  x.append(thing(what), w);
  return x;
}

/* The clock starts; Home shows it. Says so when this browser keeps nothing. */
export function startIce(say = () => {}) {
  if (!writeClock(C.startClock(readSkates().current))) {
    say("This browser isn't letting anything be kept (a private window does this).");
    return false;
  }
  tell("skatelodge:clock");
  if (!onHome()) location.href = "/home";
  return true;
}

/* Asked first, from Home's button and from here: one tap beside End session threw the whole session away (2026-12-27). Keep it
   running is where Cancel it was, so a quick second tap keeps the session. */
export function askCancel(opener, then = () => {}) {
  const { d, in_ } = sheet("Cancel this session?", "Nothing is saved and the clock stops."), acts = el("div", "sk-row2");
  d.addEventListener("close", () => opener?.isConnected && opener.focus({ preventScroll: true }));
  acts.append(btn("Cancel it", "btn btn--warn", () => {
    clearClock();
    d.close();
    then();
    tell("skatelodge:clock");
  }), btn("Keep it running", "btn btn--plain", () => d.close()));
  in_.append(acts);
  d.showModal();
}

export function openGo(opener) {
  const clock = readClock();
  const { d, in_ } = sheet(clock ? "On the ice" : "Skate");
  d.classList.add("go-dlg");
  d.addEventListener("close", () => opener?.isConnected && opener.focus({ preventScroll: true }));
  if (clock) {
    const big = el("p", "go-big", hm(C.elapsedMin(clock)));
    const row = el("div", "sk-row2");
    row.append(btn("End session", "btn", () => {
      d.close();
      if (onHome()) tell("skatelodge:end");
      else location.href = "/home#end";
    }), btn("Cancel it", "btn btn--plain", () => {
      d.close();
      askCancel(opener);
    }));
    in_.append(big, el("p", "sg-sub", `Since ${C.sinceWords(clock)}. Put your phone away.`), row);
  } else {
    const list = el("div", "go-list"), note = el("p", "sg-sub");
    note.setAttribute("role", "status");
    list.append(
      tile("skates", "New ice session", "The clock runs while you skate", () => startIce((t) => (note.textContent = t)) && d.close()),
      tile("warmup", "Warm up", "Before you step on the ice", "/warmup"),
      tile("sessions", "Past sessions", null, "/sessions"),
    );
    in_.append(list, note);
  }
  d.showModal();
}
