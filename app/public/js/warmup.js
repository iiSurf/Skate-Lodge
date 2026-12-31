/* The warm-up and cool-down page (ROADMAP, decided; design/new-look-more-train.jpg and -desk.jpg, the owner's yes
   2026-12-24): one routine at a time, the National Dynamic Warm-Up first, with your own skater doing every move; follow it
   with the step timer; make your own from a fixed list of moves and seconds. A finished routine is saved with its day. Saved to the account when signed in
   (warmup/model.js, account/records.js, 0040), with this phone's copy for when there is no signal. DOM calls only, never
   HTML strings: a routine's name is the skater's own typed text. */

import * as W from "./warmup/model.js";
import { autoSync, syncSoon } from "./account/auto.js";
import { stamp } from "./account/stamps.js";
import { clearOnChange } from "./formmsg.js";
import { icon, thing } from "./frame/icons.js";
import { yourPictures } from "./skill/pictures.js";
import { onNewDay } from "./util.js";
import { askFirst } from "./frame/ask.js";

const RUN_KEY = "skatelodge.warmup.run.v1";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, onClick, label) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
};
const today = () => W.isoDay(new Date());
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};

/* ---------- the record ---------- */

let data = W.cleanWarmup(read(W.WARMUP_KEY));
/* Every change is made to what is kept now, not to the copy read when the page opened: another tab may have changed it
   since (sweep 3, 2026-12-23). In a private window nothing is kept, so the page's own copy goes on. */
let kept = true;
const latest = () => (kept ? (data = W.cleanWarmup(read(W.WARMUP_KEY))) : data);
function save(next) {
  data = W.cleanWarmup(next);
  try {
    localStorage.setItem(W.WARMUP_KEY, JSON.stringify(data));
    kept = true;
    stamp("warmup");
    syncSoon({ onChanged: reload });
    return true;
  } catch {
    kept = false;
    return false;
  }
}
function reload() {
  data = W.cleanWarmup(read(W.WARMUP_KEY));
  drawPick();
}

/* ---------- the routine on top, its moves, and the others ---------- */

let picked = W.BUILT_IN[0].id;
const current = () => W.routine(data, picked) || W.BUILT_IN[0];
const pic = (id, i) => {
  const box = el("span", "sk-pic"), img = el("img");
  box.dataset.t = String(i % 5);
  box.setAttribute("aria-hidden", "true");
  img.alt = "";
  box.append(img);
  return [box, { img, id: `warm-${id}` }];
};
const short = (s) => W.amount(s).split(",")[0];
const drawn = new Map(); // what each part of the page last showed, so a look at the account doesn't draw it all again
const changed = (part, what) => {
  const is = JSON.stringify(what);
  if (drawn.get(part) === is) return false;
  drawn.set(part, is);
  return true;
};

function drawPick() {
  const r = current(), day = today(), own = !r.id.startsWith("b-"), n = r.steps.length;
  const [big, unit] = W.bigLength(W.totalSec(r));
  put("wu-n", big);
  $("wu-n").dataset.long = String(big.length);
  put("wu-u", unit);
  put("wu-many", String(n));
  put("wu-many-u", n === 1 ? "move" : "moves");
  put("wu-name", W.routineName(r));
  put("wu-h", `${n} ${n === 1 ? "move" : "moves"}`);
  put("wu-done", r.kind === "warm" ? "Warmed up today" : "Cooled down today");
  $("wu-done").hidden = !W.doneToday(data, day, r.kind);
  put("wu-from", r.from || "");
  $("wu-from").hidden = !r.from;
  if (changed("moves", r)) {
    const pics = [];
    $("wu-moves").replaceChildren(...r.steps.map((s, i) => {
      const li = el("li", "wu-mv"), m = W.move(s.move), [box, p] = pic(s.move, i);
      pics.push(p);
      li.append(box, el("b", null, m.name), el("em", null, short(s)), el("p", null, m.how));
      return li;
    }));
    const [a, b] = W.showing(r);
    yourPictures([{ img: $("wu-you"), id: `warm-${a}-night` }, { img: $("wu-you2"), id: `warm-${b}-night` }, ...pics]);
    $("wu-own").hidden = !own;
    $("wu-own").replaceChildren(...(own ? [
      button("Change", "btn btn--card", () => edit(current()), `Change ${W.routineName(r)}`),
      button("Delete", "btn btn--card", async (e) => {
        if (!(await askFirst(e.currentTarget, `Delete "${W.routineName(r)}"?`, "It's deleted here and in your account.", "Delete"))) return;
        save(W.removeRoutine(latest(), r.id));
        pick(W.BUILT_IN[0].id);
      }, `Delete ${W.routineName(r)}`),
    ] : []));
  }
  const others = W.allRoutines(data).filter((x) => x.id !== r.id);
  if (changed("others", others)) $("others").replaceChildren(...others.map((x) => {
    const b = button("", "lk-ln", () => pick(x.id, true)), words = el("span", "lk-words"), end = el("span", "lk-end is-mute");
    words.append(el("b", null, W.routineName(x)), el("small", null, `${W.howLong(x)}${x.kind === "warm" ? "" : ", after you step off"}`));
    end.append(icon("go"));
    b.append(thing(x.kind === "warm" ? "warmup" : "cool", { small: true, color: x.kind === "warm" ? "coach" : "ice" }), words, end);
    return b;
  }));
  const days = W.recent(data, day);
  $("done").hidden = !days.length;
  $("done-list").replaceChildren(...days.map((d) => {
    const x = W.routine(data, d.routine), at = new Date(d.date + "T12:00:00"), row = el("div", "lk-ln"), date = el("span", "lk-date"), words = el("span", "lk-words");
    date.append(el("small", null, at.toLocaleDateString(undefined, { weekday: "short" })), String(at.getDate()));
    words.append(el("b", null, x ? W.routineName(x) : d.kind === "warm" ? "Warm up" : "Cool down"));
    if (d.date === day) words.append(el("small", null, "Today"));
    row.append(date, words, el("span", "lk-end", W.length(d.sec)));
    return row;
  }));
}
/* Another routine takes the top of the page. */
function pick(id, look = false) {
  picked = id;
  drawPick();
  if (!look) return;
  scrollTo(0, 0);
  $("wu-start").focus({ preventScroll: true });
}

/* "See all": the moves as a list with how to do each. A computer has the words beside the pictures already. */
function see() {
  const all = location.hash === "#moves";
  document.body.classList.toggle("is-all", all);
  $("wu-less").hidden = !all;
}
$("wu-all").addEventListener("click", () => {
  location.hash = "moves";
  scrollTo(0, 0);
});
$("wu-less").addEventListener("click", () => {
  history.replaceState(null, "", location.pathname);
  see();
  scrollTo(0, 0);
  $("wu-all").focus({ preventScroll: true });
});
addEventListener("hashchange", see);

/* ---------- make your own ---------- */

let draft = null;
function newDraft(kind = "warm") {
  return { id: uid(), name: "", kind, steps: [] };
}
function edit(r) {
  draft = { id: r.id, name: r.name, kind: r.kind, steps: r.steps.map((s) => ({ ...s })) };
  openMake();
}
function openMake() {
  $("make").hidden = false;
  $("make-open").hidden = true;
  drawDraft();
  $("make").scrollIntoView({ block: "start" });
  $("h-make").focus({ preventScroll: true });
}
function closeMake() {
  $("make").hidden = true;
  $("make-open").hidden = false;
}
$("make-open").addEventListener("click", openMake);
function drawDraft() {
  if (!draft) draft = newDraft();
  for (const b of $("mk-kinds").children) b.setAttribute("aria-pressed", String(b.dataset.k === draft.kind));
  $("mk-name").value = draft.name;
  $("mk-name").placeholder = draft.kind === "warm" ? "My warm up" : "My cool down";
  const pics = [];
  $("mk-steps").replaceChildren(...draft.steps.map((s, i) => {
    const li = el("li"), m = W.move(s.move), name = `${m.name}, ${W.length(s.sec)}`, [box, p] = pic(s.move, i), words = el("span", "lk-words");
    pics.push(p);
    words.append(el("b", null, m.name), el("small", null, W.length(s.sec)));
    const swap = (j) => {
      if (j < 0 || j >= draft.steps.length) return;
      [draft.steps[i], draft.steps[j]] = [draft.steps[j], draft.steps[i]];
      drawDraft();
    };
    li.append(
      box, words,
      button("↑", "btn btn--plain btn--small", () => swap(i - 1), `Move ${name} up`),
      button("↓", "btn btn--plain btn--small", () => swap(i + 1), `Move ${name} down`),
      button("×", "btn btn--plain btn--small", () => (draft.steps.splice(i, 1), drawDraft()), `Take out ${name}`),
    );
    return li;
  }));
  if (pics.length) yourPictures(pics);
  const total = draft.steps.reduce((n, s) => n + s.sec, 0);
  $("mk-total").textContent = draft.steps.length ? `${draft.steps.length} of ${W.MAX_STEPS} moves · ${W.length(total)}` : "";
  $("mk-add").disabled = draft.steps.length >= W.MAX_STEPS;
}
$("mk-kinds").replaceChildren(...W.KINDS.map(([k, t]) => {
  const b = button(t, "", () => {
    draft.kind = k;
    drawDraft();
  });
  b.dataset.k = k;
  return b;
}));
$("mk-move").replaceChildren(...W.MOVES.map(([id, name]) => new Option(name, id)));
$("mk-sec").replaceChildren(...W.SECONDS.map((s) => new Option(W.length(s), String(s))));
$("mk-sec").value = "30";
$("mk-name").addEventListener("input", () => (draft.name = $("mk-name").value));
$("mk-add").addEventListener("click", () => {
  if (draft.steps.length >= W.MAX_STEPS) return;
  draft.steps.push({ move: $("mk-move").value, sec: Number($("mk-sec").value) });
  $("mk-msg").textContent = "";
  drawDraft();
});
clearOnChange($("make"), $("mk-msg"));
$("mk-save").addEventListener("click", () => {
  if (!draft.steps.length) return ($("mk-msg").textContent = "Add at least one move.");
  latest();
  const isNew = !data.routines.some((r) => r.id === draft.id);
  if (isNew && data.routines.length >= W.MAX_ROUTINES) return ($("mk-msg").textContent = `You can keep ${W.MAX_ROUTINES} routines of your own. Delete one first.`);
  const r = { ...draft, name: W.cleanName(draft.name) };
  if (!save(W.saveRoutine(data, r))) return ($("mk-msg").textContent = "This browser isn't saving this. Are you in a private window?");
  draft = newDraft(r.kind);
  closeMake();
  drawDraft();
  pick(r.id, true);
});
$("mk-cancel").addEventListener("click", () => {
  draft = newDraft();
  $("mk-msg").textContent = "";
  closeMake();
  drawDraft();
  $("make-open").focus();
});

/* ---------- the step timer ---------- */

let run = null, routineNow = null, timer = null, lastI = -1;

/* The screen stays on while a routine runs, so the phone on the bench doesn't lock (as in the music room). */
let lock = null, wanted = false;
async function wake() {
  wanted = true;
  if (lock && !lock.released) return;
  try {
    const got = (await navigator.wakeLock?.request("screen")) || null;
    if (!wanted) return void Promise.resolve(got?.release?.()).catch(() => {});
    lock = got;
  } catch {
    lock = null;
  }
}
function sleep() {
  wanted = false;
  try {
    Promise.resolve(lock?.release?.()).catch(() => {});
  } catch {}
  lock = null;
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && run && !run.paused) wake();
});

/* The running routine is kept on this phone, so a reload or a closed tab carries on where it was. */
let isKept = false;
function keepRun() {
  try {
    if (run) {
      localStorage.setItem(RUN_KEY, JSON.stringify({ id: routineNow.id, t: run }));
      isKept = true;
    } else localStorage.removeItem(RUN_KEY);
  } catch {}
}

/* Over the whole page: the pictures below stay as they are, out of reach. */
function show(what) {
  for (const id of ["run", "finish"]) $(id).hidden = id !== what;
  document.body.classList.toggle("wu-on", Boolean(what));
  $("pick").inert = $("wu-top").inert = Boolean(what);
}

function start(r) {
  routineNow = r;
  run = W.startTimer(r, Date.now());
  lastI = -1;
  segments();
  show("run");
  keepRun();
  wake();
  loop();
  scrollTo(0, 0);
  $("run-pause").focus({ preventScroll: true });
}

function loop() {
  clearInterval(timer);
  timer = setInterval(drawRun, 250);
  drawRun();
}

/* Written only when it changes: drawRun runs four times a second, and a status line written again with the same words
   can be read out again by a screen reader (the screen-reader pass, 2026-12-13). */
const put = (id, text) => {
  const n = $(id);
  if (n.textContent !== text) n.textContent = text;
};

/* The focus goes where the eye goes: Pause when a routine starts, Start when it ends, so VoiceOver doesn't fall back to
   the top of the page when the button that had the focus is hidden. */
const focusStart = () => $("wu-start").focus({ preventScroll: true });

/* A part of the bar for each move; the one you're on fills as its time goes. */
function segments() {
  $("run-bar").replaceChildren(...run.steps.map(() => {
    const s = el("span");
    s.append(el("i"));
    return s;
  }));
}
/* The move you're on, and the next one drawn ahead of time so it's there when you are. */
function pictures(i) {
  const at = (k) => `warm-${run.steps[k].move}-night`, list = [{ img: $("run-pic"), id: at(i) }, { img: $("run-pic2"), id: at(i) }];
  for (const { img } of list) img.classList.remove("is-in");
  if (run.steps[i + 1]) list.push({ img: new Image(), id: at(i + 1) });
  yourPictures(list);
}

function drawRun() {
  if (!run) return;
  const now = Date.now();
  run = W.tick(run, now);
  if (W.finished(run)) return finish();
  const s = run.steps[run.i], m = W.move(s.move);
  put("run-count", `${run.i + 1} of ${run.steps.length}`);
  put("run-move", m.name);
  put("run-how", m.how);
  /* A counted move shows its number and waits for Done; a timed one counts down. */
  const count = W.counted(s), big = String(count ? s.n : W.secLeft(run, now));
  $("run").toggleAttribute("data-count", count);
  $("run-skip").hidden = count;
  put("run-secs", big);
  put("run-of", count ? s.of : "seconds");
  $("run-secs").classList.toggle("wu-paused", run.paused);
  [...$("run-bar").children].forEach((x, i) => x.firstChild.style.setProperty("--w", `${i < run.i ? 100 : i > run.i || count ? 0 : Math.round(W.fraction(run, now) * 1000) / 10}%`));
  put("run-switch", count ? "" : run.paused ? "Paused" : W.switchNow(run, now) ? "Switch sides" : "");
  const after = run.steps[run.i + 1];
  put("run-next", after ? `Next: ${W.move(after.move).name}, ${short(after)}` : "Last move");
  put("run-pause", count ? "Done" : run.paused ? "Resume" : "Pause");
  $("run-back").disabled = run.i === 0 && W.secLeft(run, now) >= s.sec - 2;
  if (run.i !== lastI) {
    lastI = run.i;
    pictures(run.i);
    $("run-say").textContent = `${m.name}, ${W.amount(s)}. ${m.how}`;
    try {
      navigator.vibrate?.(150);
    } catch {}
  }
}

/* Ended in another tab: there it was counted or stopped, so here it just closes (2026-12-26). */
function endedElsewhere() {
  if (!run || !isKept || read(RUN_KEY)) return false;
  clearInterval(timer);
  run = null;
  sleep();
  show(null);
  reload();
  return true;
}

function finish() {
  if (endedElsewhere()) return;
  clearInterval(timer);
  const r = routineNow, sec = Math.max(1, Math.min(3600, W.doneSec(run))), [big, unit] = W.bigLength(sec);
  run = null;
  keepRun();
  sleep();
  const saved = save(W.markDone(latest(), { date: today(), kind: r.kind, routine: r.id, sec }));
  drawPick();
  put("finish-n", big);
  put("finish-u", unit);
  put("finish-h", r.kind === "warm" ? "You're warmed up" : "All done");
  put("finish-line", `${r.kind === "warm" ? "Enjoy the ice." : "Well skated."}${saved ? "" : " This browser isn't saving this. Are you in a private window?"}`);
  yourPictures(["finish-pic", "finish-pic2"].map((id) => ({ img: $(id), id: "night-cheer" })));
  show("finish");
  $("finish-h").focus();
}

$("finish-ok").addEventListener("click", () => {
  show(null);
  scrollTo(0, 0);
  focusStart();
});
$("wu-start").addEventListener("click", () => start(current()));
/* One tap, one move: the second of a double tap skipped the next one (2026-12-26). */
let movedAt = 0;
const tooSoon = () => Date.now() - movedAt < 400;
$("run-pause").addEventListener("click", () => {
  if (tooSoon()) return;
  const now = Date.now();
  const counted = W.counted(run.steps[W.tick(run, now).i]);
  if (counted) movedAt = now;
  run = counted ? W.next(run, now) : run.paused ? W.resume(run, now) : W.pause(run, now);
  if (run.paused) sleep();
  else wake();
  keepRun();
  drawRun();
});
$("run-skip").addEventListener("click", () => {
  if (tooSoon()) return;
  movedAt = Date.now();
  run = W.next(run, Date.now());
  if (!run.paused) wake();
  keepRun();
  drawRun();
});
$("run-back").addEventListener("click", () => {
  run = W.back(run, Date.now());
  if (!run.paused) wake();
  keepRun();
  drawRun();
});
$("run-stop").addEventListener("click", () => {
  clearInterval(timer);
  run = null;
  keepRun();
  sleep();
  show(null);
  drawPick();
  focusStart();
});

/* ---------- start ---------- */

draft = newDraft();
drawDraft();
for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));
see();
/* A routine left running on this phone, less than an hour ago: carry on. Paused, or on a move that waits for you, nothing ran
   on meanwhile, so it keeps for the day. */
(() => {
  const kept = read(RUN_KEY);
  const r = kept && typeof kept.id === "string" ? W.routine(data, kept.id) : null;
  const t = kept?.t;
  const ok = r && t && Array.isArray(t.steps) && t.steps.length === r.steps.length && Number.isInteger(t.i) && t.i >= 0 && t.i <= r.steps.length
    && Number.isFinite(t.spent) && t.spent >= 0 && Number.isFinite(t.since) && Date.now() - t.since < (t.paused || W.counted(r.steps[t.i]) ? 12 : 1) * 3600000 && t.since <= Date.now() + 60000;
  if (!ok) {
    try {
      localStorage.removeItem(RUN_KEY);
    } catch {}
    return;
  }
  routineNow = r;
  picked = r.id;
  /* Steps from the routine itself, never from what was kept. */
  isKept = true;
  run = W.carryOn({ steps: r.steps.map((s) => ({ ...s })), i: t.i, spent: t.spent, since: t.since, paused: Boolean(t.paused) }, Date.now());
  segments();
  show("run");
  if (!run.paused) wake();
  loop();
})();
drawPick();
autoSync({ onChanged: reload });
addEventListener("storage", (e) => (e.key === W.WARMUP_KEY ? reload() : e.key === RUN_KEY && endedElsewhere()));
/* Back can show the page as it was left, and not every browser says what changed in between (sweep 3, 2026-12-23). The
   routine being made stays as it is. */
addEventListener("pageshow", (e) => e.persisted && kept && reload());
/* Left open overnight, it said "Warmed up today" the next day (the sweep, 2026-12-25). Only the page under a running routine
   is drawn, and the one being made stays as it is. */
onNewDay(() => drawPick());
