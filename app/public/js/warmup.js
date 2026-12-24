/* The warm-up and cool-down page (ROADMAP, decided): pick a routine, follow it with the step timer, make your own from a
   fixed list of moves and seconds. A finished routine is saved with its day. Saved to the account when signed in
   (warmup/model.js, account/records.js, 0040), with this phone's copy for when there is no signal. DOM calls only, never
   HTML strings: a routine's name is the skater's own typed text. */

import * as W from "./warmup/model.js";
import { autoSync, syncSoon } from "./account/auto.js";
import { stamp } from "./account/stamps.js";
import { clearOnChange } from "./formmsg.js";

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
  if (!run) drawPick();
}

/* ---------- the lists ---------- */

function drawPick() {
  const now = today();
  for (const kind of ["warm", "cool"]) {
    const list = W.allRoutines(data).filter((r) => r.kind === kind);
    $(`list-${kind}`).replaceChildren(...list.map((r) => {
      const box = el("div", "wu-routine");
      const own = !r.id.startsWith("b-");
      box.append(el("strong", null, W.routineName(r)));
      box.append(el("span", "note", `${W.howLong(r)} · ${r.steps.length} ${r.steps.length === 1 ? "move" : "moves"}`));
      box.append(el("span", "note", r.steps.map((s) => W.move(s.move).name).join(" · ")));
      if (r.from) box.append(el("span", "note", r.from));
      const acts = el("div", "cluster");
      acts.append(button("Start", "btn btn--small", () => start(r), `Start ${W.routineName(r)}`));
      if (own) {
        acts.append(button("Change", "btn btn--plain btn--small", () => edit(r), `Change ${W.routineName(r)}`));
        acts.append(button("Delete", "btn btn--plain btn--small", () => {
          if (!confirm(`Delete "${W.routineName(r)}", here and in your account?`)) return;
          save(W.removeRoutine(latest(), r.id));
          drawPick();
        }, `Delete ${W.routineName(r)}`));
      }
      box.append(acts);
      return box;
    }));
    if (W.doneToday(data, now, kind)) $(`list-${kind}`).prepend(el("p", "wu-done", kind === "warm" ? "Warmed up today." : "Cooled down today."));
  }
  const days = W.recent(data, now);
  $("done-list").replaceChildren(...(days.length ? days.map((d) => {
    const r = W.routine(data, d.routine);
    const day = d.date === now ? "Today" : new Date(d.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    return el("p", "note", `${day}: ${r ? W.routineName(r) : d.kind === "warm" ? "A warm-up" : "A cool-down"}, ${W.length(d.sec)}`);
  }) : [el("p", "note", "Nothing finished in the last 7 days yet.")]));
}

/* ---------- make your own ---------- */

let draft = null;
function newDraft(kind = "warm") {
  return { id: uid(), name: "", kind, steps: [] };
}
function edit(r) {
  draft = { id: r.id, name: r.name, kind: r.kind, steps: r.steps.map((s) => ({ ...s })) };
  $("make").open = true;
  drawDraft();
  $("make").scrollIntoView({ block: "start" });
}
function drawDraft() {
  if (!draft) draft = newDraft();
  for (const b of $("mk-kinds").children) b.setAttribute("aria-pressed", String(b.dataset.k === draft.kind));
  $("mk-name").value = draft.name;
  $("mk-name").placeholder = draft.kind === "warm" ? "My warm-up" : "My cool-down";
  $("mk-steps").replaceChildren(...draft.steps.map((s, i) => {
    const li = el("li");
    const name = `${W.move(s.move).name}, ${s.sec} s`;
    li.append(el("span", null, name));
    const swap = (j) => {
      if (j < 0 || j >= draft.steps.length) return;
      [draft.steps[i], draft.steps[j]] = [draft.steps[j], draft.steps[i]];
      drawDraft();
    };
    li.append(
      button("↑", "btn btn--plain btn--small", () => swap(i - 1), `Move ${name} up`),
      button("↓", "btn btn--plain btn--small", () => swap(i + 1), `Move ${name} down`),
      button("×", "btn btn--plain btn--small", () => (draft.steps.splice(i, 1), drawDraft()), `Take out ${name}`),
    );
    return li;
  }));
  const total = draft.steps.reduce((n, s) => n + s.sec, 0);
  $("mk-total").textContent = draft.steps.length ? `${draft.steps.length} of ${W.MAX_STEPS} moves · ${W.length(total)}` : "Add moves one at a time, in the order you'll do them.";
  $("mk-add").disabled = draft.steps.length >= W.MAX_STEPS;
}
$("mk-kinds").replaceChildren(...W.KINDS.map(([k, t]) => {
  const b = button(t, "chip", () => {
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
  if (!save(W.saveRoutine(data, r))) return ($("mk-msg").textContent = "This browser isn't letting this be kept (a private window does this).");
  draft = newDraft(r.kind);
  $("make").open = false;
  drawDraft();
  drawPick();
});
$("mk-cancel").addEventListener("click", () => {
  draft = newDraft();
  $("mk-msg").textContent = "";
  $("make").open = false;
  drawDraft();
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
function keepRun() {
  try {
    if (run) localStorage.setItem(RUN_KEY, JSON.stringify({ id: routineNow.id, t: run }));
    else localStorage.removeItem(RUN_KEY);
  } catch {}
}

function show(running) {
  $("pick").hidden = running;
  $("wu-top").hidden = running;
  $("run").hidden = !running;
}

function start(r) {
  routineNow = r;
  run = W.startTimer(r, Date.now());
  lastI = -1;
  $("finish").hidden = true;
  show(true);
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

/* The focus goes where the eye goes: Pause when a routine starts, the routine's Start when it ends, so VoiceOver doesn't
   fall back to the top of the page when the button that had the focus is hidden. */
function focusStart(r) {
  const b = r && [...document.querySelectorAll("#pick button")].find((x) => x.getAttribute("aria-label") === `Start ${W.routineName(r)}`);
  b?.focus({ preventScroll: true });
}

function drawRun() {
  if (!run) return;
  const now = Date.now();
  run = W.tick(run, now);
  if (W.finished(run)) return finish();
  const s = run.steps[run.i], m = W.move(s.move);
  put("run-count", `${routineNow.kind === "warm" ? "Warm-up" : "Cool-down"} · move ${run.i + 1} of ${run.steps.length}`);
  put("run-move", m.name);
  put("run-how", m.how);
  /* A counted move shows its number and waits for Done; a timed one counts down. */
  const count = W.counted(s);
  $("run").toggleAttribute("data-count", count);
  $("run-skip").hidden = count;
  put("run-secs", String(count ? s.n : W.secLeft(run, now)));
  put("run-of", count ? s.of : "seconds");
  $("run-secs").classList.toggle("wu-paused", run.paused);
  $("run-bar").style.width = `${Math.round(W.fraction(run, now) * 1000) / 10}%`;
  put("run-switch", count ? "" : run.paused ? "Paused" : W.switchNow(run, now) ? "Switch sides" : "");
  const after = run.steps[run.i + 1];
  put("run-next", after ? `Next: ${W.move(after.move).name}, ${W.amount(after)}` : "Last move");
  put("run-pause", count ? "Done" : run.paused ? "Go on" : "Pause");
  $("run-back").disabled = run.i === 0 && W.secLeft(run, now) >= s.sec - 2;
  if (run.i !== lastI) {
    lastI = run.i;
    $("run-say").textContent = `${m.name}, ${W.amount(s)}. ${m.how}`;
    try {
      navigator.vibrate?.(150);
    } catch {}
  }
}

function finish() {
  clearInterval(timer);
  const r = routineNow, sec = W.doneSec(run);
  run = null;
  keepRun();
  sleep();
  show(false);
  $("pick").hidden = true;
  const saved = save(W.markDone(latest(), { date: today(), kind: r.kind, routine: r.id, sec: Math.max(1, Math.min(3600, sec)) }));
  $("finish-line").textContent = `${W.routineName(r)}: ${W.length(sec)}. ${r.kind === "warm" ? "You're warm. Enjoy the ice." : "All done. Well skated."}${saved ? " Saved for today." : ""}`;
  $("finish").hidden = false;
  $("finish-h").focus?.();
}

$("finish-h").tabIndex = -1;
$("finish-ok").addEventListener("click", () => {
  $("finish").hidden = true;
  $("pick").hidden = false;
  $("wu-top").hidden = false;
  drawPick();
  focusStart(routineNow);
});
$("run-pause").addEventListener("click", () => {
  const now = Date.now();
  const counted = W.counted(run.steps[W.tick(run, now).i]);
  run = counted ? W.next(run, now) : run.paused ? W.resume(run, now) : W.pause(run, now);
  if (run.paused) sleep();
  else wake();
  keepRun();
  drawRun();
});
$("run-skip").addEventListener("click", () => {
  run = W.next(run, Date.now());
  keepRun();
  drawRun();
});
$("run-back").addEventListener("click", () => {
  run = W.back(run, Date.now());
  keepRun();
  drawRun();
});
$("run-stop").addEventListener("click", () => {
  clearInterval(timer);
  run = null;
  keepRun();
  sleep();
  show(false);
  drawPick();
  focusStart(routineNow);
});

/* ---------- start ---------- */

draft = newDraft();
drawDraft();
drawPick();
/* A routine left running on this phone, less than an hour ago: carry on (a pause keeps it as it was). */
(() => {
  const kept = read(RUN_KEY);
  const r = kept && typeof kept.id === "string" ? W.routine(data, kept.id) : null;
  const t = kept?.t;
  const ok = r && t && Array.isArray(t.steps) && t.steps.length === r.steps.length && Number.isInteger(t.i) && t.i >= 0 && t.i <= r.steps.length
    && Number.isFinite(t.spent) && t.spent >= 0 && Number.isFinite(t.since) && Date.now() - t.since < 3600000 && t.since <= Date.now() + 60000;
  if (!ok) {
    try {
      localStorage.removeItem(RUN_KEY);
    } catch {}
    return;
  }
  routineNow = r;
  /* Steps from the routine itself, never from what was kept. */
  run = { steps: r.steps.map((s) => ({ ...s })), i: t.i, spent: t.spent, since: t.since, paused: Boolean(t.paused) };
  show(true);
  if (!run.paused) wake();
  loop();
})();
autoSync({ onChanged: reload });
addEventListener("storage", (e) => e.key === W.WARMUP_KEY && reload());
/* Back can show the page as it was left, and not every browser says what changed in between (sweep 3, 2026-12-23). The
   routine being made stays as it is. */
addEventListener("pageshow", (e) => e.persisted && kept && reload());
