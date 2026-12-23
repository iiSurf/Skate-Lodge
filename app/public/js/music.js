/* The music room (design/music-room.html, approved by the owner 2026-12-11; the plan in LOG.md the same day). Each
   program's own music, played from this phone: a countdown to get into the starting pose, a big clock and "now and
   next" while it plays, marking each element off the ice (the times go to the planner), a section slowed down and
   repeated, and run-throughs counted by day. The file stays on this phone (music/store.js); the program, with its
   music settings and run-throughs, is kept like every program (localStorage, and the account when signed in). */

import { html, uid, todayISO, keepFocus } from "./util.js";
import * as P from "./program/plan.js";
import * as C from "./music/clean.js";
import * as M from "./music/model.js";
import { getMusic, putMusic, dropMusic, dropAllMusic, pruneMusic, musicIds } from "./music/store.js";
import { readMusic } from "./music/read.js";
import { autoSync, syncSoon } from "./account/auto.js";
import { lastNotes } from "./journal/model.js";
import { noteCard } from "./journal/look.js";

const KEY = "skatelodge.programs.v1";
const $ = (id) => document.getElementById(id);
const main = $("main"), stage = $("mr-stage");

const state = {
  list: [],
  cur: null,
  view: "list", // list, room, mark, section
  has: new Set(), // programs with music on this phone
  file: null, // the open program's music: { blob, name, sec }
  msg: "",
  markMode: false,
  marks: [], // [element id, second] while marking
  draft: null, // a section being set up
  fresh: null, // "Start with just the music": { file, sec, name }
  mode: null, // "countdown", "run" or "mark" while something plays
  removed: null, // a program whose music was just removed from this phone here
  notes: new Map(), // each program's last note to next time, from its journal (journal.js)
};

/* ---------- storage ---------- */

let readOk = false; // whether the last load read this phone's programs (an empty list included)
function load() {
  try {
    const t = localStorage.getItem(KEY);
    const list = P.cleanPrograms(t ? JSON.parse(t)?.programs : []);
    readOk = true;
    return list;
  } catch {
    readOk = false;
    return [];
  }
}
/* Each program's last note to next time, shown before it's skated again. */
async function readNotes() {
  try {
    const { journalStore } = await import("./journal/store.js");
    state.notes = lastNotes(await journalStore.all());
  } catch {
    state.notes = new Map();
  }
}
const journalLink = (id, day) => `/journal#p=${encodeURIComponent(id)}${day && day !== todayISO() ? `&d=${day}` : ""}&from=music`;

/* Music left with no program on this phone is removed; never when the programs couldn't be read. */
async function tidy() {
  if (!readOk) return;
  try {
    if (await pruneMusic(new Set(state.list.map((p) => p.id)))) state.has = await musicIds();
  } catch {
    /* tried again next time */
  }
}
/* The programs as they are kept now. Another tab may have changed them, and while music plays this page doesn't follow:
   saving its own older list put the other tab's changes back (sweep 3, 2026-12-23). So every change starts here. */
function catchUp() {
  const list = load();
  if (readOk) state.list = list;
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs: state.list }));
    syncSoon();
    return true;
  } catch {
    state.msg = "This device is out of room, so the last change wasn't kept.";
    return false;
  }
}
const cur = () => state.list.find((p) => p.id === state.cur) || null;
/* The planner keeps 40 programs: a 41st was written and then dropped the next time the list was read, with its music
   (sweep, 2026-12-13). So a new one is refused before anything is kept. */
const FULL = () => state.list.length >= P.LIMITS.programs;
const FULL_MSG = () => `That's ${P.LIMITS.programs} programs, as many as this device keeps. Delete one in Programs to start another.`;
function change(next) {
  next = P.cleanProgram({ ...next, updated: new Date().toISOString() });
  state.list = state.list.some((x) => x.id === next.id) ? state.list.map((x) => (x.id === next.id ? next : x)) : [...state.list, next];
  return save();
}

/* ---------- the music ---------- */

const audio = new Audio();
audio.preload = "auto";
let url = "";
function pitchKept() {
  if ("preservesPitch" in audio) audio.preservesPitch = true;
  else if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
}
async function openFile(id) {
  if (url) URL.revokeObjectURL(url), (url = "");
  /* Without load(), the last file stays loaded and its length would show for a program with no music here. */
  audio.removeAttribute("src");
  audio.load();
  state.file = null;
  if (!id) return;
  try {
    const rec = await getMusic(id);
    if (rec && state.cur === id) {
      state.file = rec;
      url = URL.createObjectURL(rec.blob);
      audio.src = url;
      pitchKept();
    }
  } catch {
    state.file = null;
  }
}
const lengthNow = (p) => (state.file && Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : state.file?.sec || p.lengthSec);

/* iPhones play sound only after a tap. The countdown starts from the tap on Start, so the music is started and paused
   silently in that tap, which lets it start again on its own when the countdown ends. */
function unlock() {
  audio.muted = true;
  const go = audio.play();
  return Promise.resolve(go).catch(() => {}).then(() => {
    audio.pause();
    audio.muted = false;
  });
}

/* A short tick in the last three seconds of the countdown. */
let ctx = null;
function tickReady() {
  /* The ticks follow the music, not the ring/silent switch (Safari's audio session; from memory, not checked on a phone). */
  try {
    if (navigator.audioSession) navigator.audioSession.type = "playback";
  } catch {
    /* the ticks may be silent with the switch on */
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = ctx || new Ctx();
    ctx.resume?.();
  } catch {
    ctx = null;
  }
}
function tick(high) {
  if (!ctx) return;
  try {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = high ? 1320 : 880;
    g.gain.setValueAtTime(0.25, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    o.connect(g).connect(ctx.destination);
    o.start(), o.stop(ctx.currentTime + 0.13);
  } catch {
    /* no tick */
  }
}

/* The screen stays on while the countdown or the music runs, so the phone on the boards doesn't lock. The browser lets
   go whenever the page is hidden, so it's asked again on coming back (the separate review, 2026-12-12). */
let lock = null, wanted = false;
async function wake() {
  wanted = true;
  if (lock && !lock.released) return;
  try {
    const got = (await navigator.wakeLock?.request("screen")) || null;
    /* Stopped while the phone was answering: let go at once. */
    if (!wanted) return void Promise.resolve(got?.release?.()).catch(() => {});
    lock = got;
    got?.addEventListener?.("release", () => lock === got && (lock = null));
  } catch {
    lock = null;
  }
}
function sleep() {
  wanted = false;
  try {
    Promise.resolve(lock?.release?.()).catch(() => {});
  } catch {
    /* already let go */
  }
  lock = null;
}

/* ---------- the address: #p=<id>&v=<view> ---------- */

function readHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  const id = q.get("p");
  state.cur = id && state.list.some((p) => p.id === id) ? id : null;
  const v = q.get("v");
  state.view = !state.cur ? "list" : ["section", "mark"].includes(v) ? v : "room";
  if (state.view === "mark" && state.mode !== "mark") state.view = "room";
}
async function go(id, view = "room") {
  halt();
  state.msg = "", state.draft = null, state.marks = [];
  const h = id ? `#p=${encodeURIComponent(id)}${view !== "room" ? `&v=${view}` : ""}` : "";
  if (location.hash !== h) history.pushState(null, "", h || location.pathname);
  const was = state.cur;
  readHash();
  if (state.cur !== was || !state.file) await openFile(state.cur);
  render();
  scrollTo(0, 0);
}

/* ---------- small pieces ---------- */

const NUMS = (p) => new Map(P.ordered(p).map((e, i) => [e.id, i + 1]));
const tClass = (type) => `t-${P.typeOf(type).id}`;
const marked = (p) => p.elements.filter((e) => e.at !== null).length;

/* Heights, places and widths from data attributes: the page's rules allow no style written into the markup. */
function geometry(root = document) {
  root.querySelectorAll("[data-h]").forEach((el) => (el.style.height = `${el.dataset.h}%`));
  root.querySelectorAll("[data-l]").forEach((el) => (el.style.left = `${el.dataset.l}%`));
  root.querySelectorAll("[data-w]").forEach((el) => (el.style.width = `${el.dataset.w}%`));
}

/* The music's shape (the planner's, from the file on this phone), with marks, a played part, a section and a head. */
function wave(p, { played = null, head = null, section = null, marks = [] } = {}) {
  const len = lengthNow(p);
  const pct = (s) => Math.max(0, Math.min(100, (s / len) * 100)).toFixed(2);
  const bars = p.peaks.filter((_, i) => i % 2 === 0);
  const shape = bars.length
    ? bars.map((v, i) => { const s = (i / bars.length) * len; const on = (played !== null && s <= played) || (section && s >= section.from && s <= section.to); return html`<i class="${on ? "mr-in" : ""}" data-h="${Math.max(8, Math.round(v * 100))}"></i>`; })
    : html`<span class="mr-flat"></span>`;
  return html`<div class="mr-wave" aria-hidden="true">${shape}
    ${section ? html`<span class="mr-sec" data-l="${pct(section.from)}" data-w="${(pct(section.to) - pct(section.from)).toFixed(2)}"></span>` : ""}
    ${marks.map((m) => html`<span class="mr-mk ${tClass(m.type)}" data-l="${pct(m.at)}">${m.n}</span>`)}
    ${head !== null ? html`<span class="mr-head" id="mr-head" data-l="${pct(head)}"></span>` : ""}
  </div>
  <div class="mr-clock"><span>0:00</span>${section ? html`<span>${P.fmtTime(section.from)} → ${P.fmtTime(section.to)}</span>` : html`<span>${P.fmtTime(len / 2)}</span>`}<span>${P.fmtTime(len)}</span></div>`;
}

function weekBars(t) {
  return html`<div class="mr-week" role="img" aria-label="${`${t.clean} clean of ${t.all} run-throughs this week`}">${t.week.map((d) => html`<i class="${d.clean ? "mr-clean " : ""}h${Math.min(5, d.all)}"></i>`)}</div>`;
}

const chips = (name, list, value, label) => html`<div class="mr-chips" role="group" aria-label="${name}">${list.map((v) => html`<button type="button" class="chip" data-set="${name}" data-v="${v}" aria-pressed="${String(v === value)}">${label(v)}</button>`)}</div>`;
const speedWord = (v) => (v === 100 ? "Full" : `${v}%`);
/* name: what a screen reader hears, starting with the words shown ("Open" alone wouldn't say which program). */
const fileInput = (id, words, cls = "btn", name = "", more = false) => html`<label class="${cls}">${words}${more ? html` <span aria-hidden="true">›</span>` : ""}<input type="file" class="mr-file-in" data-file="${id}" accept="audio/*,.mp3,.m4a,.wav,.aif,.aiff,.aac"${name ? html` aria-label="${name}"` : ""}></label>`;

/* ---------- pages ---------- */

function setHeader(p) {
  const views = { room: p?.name, mark: "Mark my elements", section: "A section" };
  $("mr-title").textContent = p ? views[state.view] || p.name : "Music room";
  const sub = !p ? "Your program music, on this device"
    : state.view === "mark" ? `Tap as each one starts. Listening at ${speedWord(p.music.speed).toLowerCase()}.`
    : state.view === "section" ? "Over and over, as slow as you like"
    : `${P.kindName(p.kind)} · ${P.fmtTime(p.lengthSec)}`;
  $("mr-sub").textContent = sub;
  document.title = p ? `Skate Lodge: music for ${p.name}` : "Skate Lodge: music room";
}

function render() {
  const p = cur();
  setHeader(p);
  main.className = "mr";
  if (!p) renderList();
  else if (state.view === "mark") renderMark(p);
  else if (state.view === "section") renderSection(p);
  else renderRoom(p);
  geometry(main);
}

function renderList() {
  const today = todayISO();
  main.innerHTML = String(html`
    ${state.msg ? html`<p class="note warn" role="status">${state.msg}</p>` : ""}
    ${state.list.length ? "" : html`<p class="note">No programs yet. Start one with just its music below, or plan one in Programs.</p>`}
    ${state.list.map((p) => {
      const t = M.tally(p.runs, today), has = state.has.has(p.id);
      return html`<section class="card mr-prog" aria-label="${p.name}">
        <b>${p.name}</b><span class="mr-len">${P.fmtTime(p.lengthSec)}</span>
        <span class="mr-st">${has ? html`<span class="mr-ok"><span aria-hidden="true">♪</span> Music on this device</span>` : html`<span class="mr-miss">No music on this device yet</span>`} · ${p.elements.length ? `${marked(p)} of ${p.elements.length} elements marked` : "no elements planned yet"}</span>
        ${has ? weekBars(t) : html`<span class="note">${p.music.file ? `Choose ${p.music.file.name} again.` : "Choose the file your coach sent you."}</span>`}
        ${has ? html`<a class="btn btn--small" href="#p=${encodeURIComponent(p.id)}" aria-label="Open ${p.name}">Open</a>` : fileInput(p.id, "Choose file", "btn btn--plain btn--small", `Choose file for ${p.name}`)}
        ${has ? html`<span class="mr-st">${t.clean} clean ${t.clean === 1 ? "run-through" : "run-throughs"} this week</span>` : ""}
      </section>`;
    })}
    <p class="mr-sh">A program without a plan?</p>
    <section class="card stack" aria-labelledby="h-fresh">
      ${state.fresh ? html`
        <h2 class="mr-h" id="h-fresh">${C.fileName(state.fresh.file.name)}</h2>
        <p class="note">${P.fmtTime(state.fresh.sec)} long. Give it a name and a kind, and plan its path later in Programs.</p>
        <label class="field"><span>Name</span><input id="fresh-name" maxlength="60" value="${state.fresh.name}"></label>
        <label class="field"><span>Kind</span><select id="fresh-kind">${P.KINDS.map((k) => html`<option value="${k.id}">${k.name}</option>`)}</select></label>
        <div class="cluster"><button type="button" class="btn" data-act="fresh">Make the program</button><button type="button" class="btn btn--plain" data-act="fresh-no">Cancel</button></div>`
      : html`
        <div class="mr-row"><h2 class="mr-h" id="h-fresh">Start with just the music</h2>${FULL() ? "" : fileInput("new", "New", "btn btn--plain btn--small", "New program from a music file", true)}</div>
        <p class="note">${FULL() ? FULL_MSG() : "Gives it a name and a kind, so you can mark it now and plan the path later."}</p>`}
    </section>
    ${state.has.size ? html`<button type="button" class="btn btn--plain btn--small mr-back" data-act="drop-all">Remove all music from this device</button>` : ""}
`);
}

function renderRoom(p) {
  const t = M.tally(p.runs, todayISO());
  const f = state.file;
  main.innerHTML = String(html`
    <button type="button" class="btn btn--plain btn--small mr-back" data-act="list"><span aria-hidden="true">‹</span> Music room</button>
    ${state.msg ? html`<p class="note warn" role="status">${state.msg}</p>` : ""}
    ${noteCard(state.notes.get(p.id), state.notes.get(p.id) ? journalLink(p.id, state.notes.get(p.id).day) : "")}
    ${f ? html`<div class="card mr-file"><span class="mr-ic" aria-hidden="true">♪</span><b>${f.name}</b><small>${P.fmtTime(f.sec || lengthNow(p))} · on this device · ${fileInput(p.id, "Choose another", "mr-link")} · <button type="button" class="mr-link" data-act="drop-music" aria-label="Remove this music from this device">Remove</button></small></div>`
      : p.music.file ? html`<div class="mr-gone" role="status"><b>Your music isn't on this device anymore</b>
          <p>${state.removed === p.id ? "You removed it from this device." : "Safari can clear a website's files after a week without a visit, or you may be on a new device."}</p>
          ${fileInput(p.id, `Choose ${p.music.file.name} again`)}
          <p>Look in Files, or in the email or message it came in.</p></div>
        <section class="card stack" aria-labelledby="h-safe"><h2 class="mr-h" id="h-safe">Nothing else is lost</h2>
          <ul class="mr-safe"><li>${p.elements.length} elements, ${marked(p)} with times</li><li>${p.music.sections.length} ${p.music.sections.length === 1 ? "section" : "sections"}</li><li>Your run-throughs: ${t.ever} clean${t.first ? ` since ${M.sinceWords(t.first, todayISO())}` : ""}</li></ul></section>`
      : html`<section class="card stack" aria-labelledby="h-choose"><h2 class="mr-h" id="h-choose">Choose your music</h2>
          <p class="note">The program cut you skate to, from Files or a message. It stays on this device.</p>${fileInput(p.id, "Choose a music file")}</section>`}
    <button type="button" class="btn mr-start" data-act="start" ${f ? "" : "disabled"}>${state.markMode ? "▶ Start marking" : "▶ Start run-through"}</button>
    <section class="card mr-set" aria-labelledby="h-cd"><h2 class="mr-h" id="h-cd">Countdown</h2>
      ${chips("countdown", C.COUNTDOWNS, p.music.countdown, (v) => (v ? `${v} s` : "Off"))}
      <p class="note">Time to set the phone on the boards and get into your starting pose.</p></section>
    <section class="card mr-set" aria-labelledby="h-sp"><h2 class="mr-h" id="h-sp">Speed</h2>
      ${chips("speed", C.SPEEDS, p.music.speed, speedWord)}
      <p class="note">Slower keeps the same pitch.</p></section>
    <button type="button" class="card mr-row mr-linkcard" data-act="section"><b>Practise a section</b><span class="mr-ok">Choose <span aria-hidden="true">›</span></span></button>
    <label class="card acc-switch"><span><b>Mark my elements</b><span class="note">Off the ice: listen, and tap as each one starts.</span></span><input type="checkbox" role="switch" id="mr-markmode" ${state.markMode ? "checked" : ""}></label>
    <section class="card stack" aria-labelledby="h-runs"><div class="mr-row"><h2 class="mr-h" id="h-runs">Run-throughs</h2>${weekBars(t)}</div>
      <p class="note">This week: ${t.clean} clean of ${t.all}.${t.ever ? ` ${t.ever} clean since ${M.sinceWords(t.first, todayISO())}.` : ""}</p></section>
    <a class="btn btn--plain btn--small mr-back" href="/programs#p=${encodeURIComponent(p.id)}">Plan this program <span aria-hidden="true">›</span></a>`);
}

function renderMark(p) {
  const order = M.markOrder(p), nums = NUMS(p);
  const done = new Map(state.marks);
  const next = order.find((e) => !done.has(e.id)) || null;
  const sec = audio.currentTime || 0;
  main.innerHTML = String(html`
    <p class="mr-now" id="mr-now">${P.fmtTime(sec)}<small>of ${P.fmtTime(lengthNow(p))}</small></p>
    <div class="card">${wave(p, { played: sec, head: sec, marks: state.marks.map(([id, at]) => { const e = p.elements.find((x) => x.id === id); return { at, type: e?.type || "move", n: nums.get(id) }; }) })}</div>
    ${order.length === 0 ? html`<p class="note">This program has no elements yet. Add them in Programs, then mark them here.</p>`
      : next ? html`<button type="button" class="mr-mark ${tClass(next.type)}" data-act="mark"><b>Tap: ${nums.get(next.id)} · ${next.name}</b><small>when it starts</small></button>`
      : html`<p class="note" role="status">All ${order.length} elements are marked.</p>`}
    ${state.marks.length ? html`<div class="card">${[...state.marks].reverse().slice(0, 4).reverse().map(([id, at]) => { const e = p.elements.find((x) => x.id === id); return html`<div class="mr-done"><span class="pg-num ${tClass(e?.type)}">${nums.get(id)}</span><span>${e?.name || ""}</span><span class="mr-tm">${P.fmtTime(at)}</span></div>`; })}</div>` : ""}
    <div class="mr-ctrl">
      <button type="button" class="btn btn--plain btn--small" data-act="unmark" ${state.marks.length ? "" : "disabled"}><span aria-hidden="true">↶</span> Undo</button>
      <button type="button" class="btn btn--plain btn--small" data-act="pause" id="mr-pp">${audio.paused ? "▶ Play" : "❚❚ Pause"}</button>
      <button type="button" class="btn btn--plain btn--small" data-act="back5">↺ Back 5 s</button>
    </div>
    <div class="cluster"><button type="button" class="btn" data-act="save-marks" ${state.marks.length ? "" : "disabled"}>Save ${state.marks.length} ${state.marks.length === 1 ? "time" : "times"}</button><button type="button" class="btn btn--plain" data-act="room">Cancel</button></div>
    <p class="note">The times go to the planner's timeline when you save. Slower speed makes tapping on time easier, and the times are still the music's own.</p>`);
}

function sectionDraft(p) {
  const list = M.ends(p);
  if (!state.draft) {
    const last = p.music.sections[p.music.sections.length - 1];
    state.draft = last && M.sectionSpan(p, last) ? { ...last } : { id: uid(), a: list[0]?.ref || "", b: list[Math.min(1, list.length - 1)]?.ref || "", lead: 3, repeat: 3, speed: 80 };
  }
  return list;
}

function renderSection(p) {
  const list = sectionDraft(p), d = state.draft;
  const span = M.sectionSpan(p, d);
  const opt = (sel) => list.map((x) => html`<option value="${x.ref}" ${x.ref === sel ? "selected" : ""}>${x.name} · ${P.fmtTime(x.at)}</option>`);
  main.innerHTML = String(html`
    <button type="button" class="btn btn--plain btn--small mr-back" data-act="room"><span aria-hidden="true">‹</span> ${p.name}</button>
    ${state.msg ? html`<p class="note warn" role="status">${state.msg}</p>` : ""}
    ${list.length < 2 ? html`<p class="note">A section runs from one element or music moment to another, so it needs two with times. Mark your elements first, or add music moments in Programs.</p>` : html`
    <div class="card">${wave(p, { section: span })}</div>
    <label class="card mr-pick"><span>From</span><select id="sec-a">${opt(d.a)}</select></label>
    <label class="card mr-pick"><span>To</span><select id="sec-b">${opt(d.b)}</select></label>
    ${span ? "" : html`<p class="note warn">"To" has to come after "From".</p>`}
    <section class="card mr-set" aria-labelledby="h-lead"><h2 class="mr-h" id="h-lead">Start a little before</h2>${chips("lead", C.LEADS, d.lead, (v) => `${v} s`)}</section>
    <section class="card mr-set" aria-labelledby="h-rep"><h2 class="mr-h" id="h-rep">Repeat</h2>${chips("repeat", C.REPEATS, d.repeat, (v) => (v === 1 ? "Once" : v ? `${v} times` : "Until I stop"))}</section>
    <section class="card mr-set" aria-labelledby="h-ssp"><h2 class="mr-h" id="h-ssp">Speed</h2>${chips("sspeed", C.SPEEDS, d.speed, speedWord)}</section>
    <button type="button" class="btn mr-start" data-act="play-section" ${span && state.file ? "" : "disabled"}>▶ Start the section</button>
    ${state.file ? "" : html`<p class="note">Choose your music first.</p>`}`}
    ${p.music.sections.length ? html`<section class="card stack" aria-labelledby="h-saved"><h2 class="mr-h" id="h-saved">Your sections</h2>
      ${p.music.sections.map((s) => { const sp = M.sectionSpan(p, s); return html`<div class="mr-saved"><span>${sp ? `${sp.a.name} → ${sp.b.name} · ${P.fmtTime(sp.from)} to ${P.fmtTime(sp.to)}` : "An element in this section was removed"}</span>
        <button type="button" class="btn btn--plain btn--small" data-act="use-section" data-id="${s.id}" ${sp ? "" : "disabled"}>Use</button>
        <button type="button" class="btn btn--plain btn--small" data-act="drop-section" data-id="${s.id}" aria-label="Remove this section">Remove</button></div>`; })}</section>` : ""}`);
}

/* ---------- the stage: countdown and playing ---------- */

let plan = null, loop = null, timer = null;

function showStage(markup) {
  const first = stage.hidden;
  stage.innerHTML = String(markup);
  stage.hidden = false;
  geometry(stage);
  if (first) stage.querySelector("button")?.focus();
}
function hideStage() {
  stage.hidden = true;
  stage.innerHTML = "";
}

/* Counted from the clock, not from the ticks, so a phone that slows the page's timers still starts on time. */
function countdown(p) {
  const total = plan.countdown, end = Date.now() + total * 1000;
  let left = total;
  const draw = () => {
    showStage(html`<div class="mr-top"><span>${p.name}</span><span>${plan.speed === 100 ? "Full speed" : `${plan.speed}% speed`}</span></div>
      <div class="mr-mid" data-act="cancel">
        <div class="mr-ringwrap" aria-hidden="true"><svg class="mr-ring" viewBox="0 0 100 100"><circle class="mr-track" cx="50" cy="50" r="44"/><circle class="mr-sweep" id="mr-sweep" cx="50" cy="50" r="44"/></svg><span class="mr-big" id="mr-count">${left}</span></div>
        <div class="mr-say"><h2>Phone on the boards</h2><p>Then into your starting pose.<br>${plan.kind === "section" ? `The section starts at ${P.fmtTime(plan.from)}.` : "The music starts at 0."}</p></div>
      </div>
      <div class="mr-acts"><button type="button" class="mr-stop" data-act="cancel">Tap anywhere to stop</button></div>`);
    sweep(left, total);
  };
  state.mode = "countdown";
  draw();
  timer = setInterval(() => {
    const now = Math.ceil((end - Date.now()) / 1000);
    if (now <= 0) return clearInterval(timer), (timer = null), begin(p);
    if (now === left) return;
    left = now;
    const n = $("mr-count");
    if (n) n.textContent = String(left);
    sweep(left, total);
    if (left <= 3) tick(false);
  }, 200);
}
function sweep(left, total) {
  const s = $("mr-sweep");
  if (s) s.style.strokeDashoffset = String((276.5 * (1 - left / total)).toFixed(1));
}

function playScreen(p) {
  const len = lengthNow(p), nums = NUMS(p);
  const ticks = p.elements.filter((e) => e.at !== null).map((e) => html`<span class="mr-tick ${tClass(e.type)}" data-l="${((e.at / len) * 100).toFixed(2)}"></span>`);
  showStage(html`<div class="mr-top"><span>${p.name}</span><span id="mr-what">${plan.kind === "section" ? `Section${plan.repeat !== 1 ? ` · ${plan.round}${plan.repeat ? ` of ${plan.repeat}` : ""}` : ""}` : "Run-through"}</span></div>
    <div class="mr-mid">
      <p class="mr-time" id="mr-time">${P.fmtTime(audio.currentTime)}<small>of ${P.fmtTime(len)}</small></p>
      <div class="mr-bar" aria-hidden="true"><span class="mr-fill" id="mr-fill"></span>${ticks}</div>
      <div class="mr-nextup" id="mr-nn" aria-live="polite"></div>
    </div>
    <div class="mr-acts"><button type="button" class="mr-pause" data-act="pause" id="mr-pp">Pause</button><button type="button" class="mr-stop" data-act="stop">Stop</button></div>`);
  paintPlay(p, nums);
}
function paintPlay(p, nums = NUMS(p)) {
  const sec = audio.currentTime, len = lengthNow(p);
  const t = $("mr-time");
  if (t && t.firstChild) t.firstChild.textContent = P.fmtTime(sec);
  const f = $("mr-fill");
  if (f) f.style.width = `${Math.min(100, (sec / len) * 100).toFixed(2)}%`;
  const nn = $("mr-nn");
  if (nn) {
    const { now, next } = M.nowNext(p, sec);
    const key = `${now?.e.id || ""}|${next?.e.id || ""}`;
    if (nn.dataset.key !== key) {
      nn.dataset.key = key;
      nn.innerHTML = String(now || next ? html`
        ${now ? html`<span class="mr-k">Now</span><span class="mr-e"><span class="pg-num ${tClass(now.e.type)}">${nums.get(now.e.id)}</span>${now.e.name}</span>` : ""}
        ${next ? html`<span class="mr-k">Next, at ${P.fmtTime(next.at)}</span><span class="mr-e mr-small"><span class="pg-num ${tClass(next.e.type)}">${nums.get(next.e.id)}</span>${next.e.name}</span>` : ""}`
        : html`<span class="mr-k">Mark your elements to see what's next here</span>`);
    }
  }
}

function begin(p) {
  const mine = plan;
  state.mode = plan.kind === "mark" ? "mark" : "run";
  audio.defaultPlaybackRate = audio.playbackRate = plan.speed / 100;
  pitchKept();
  seek(plan.from);
  audio.play().catch(() => {
    /* Stopped before it started (Stop, Cancel, or leaving): nothing to say. */
    if (plan !== mine) return;
    const marking = state.view === "mark";
    halt();
    state.msg = "The music didn't start. Tap Start again.";
    if (marking && state.cur) {
      state.view = "room";
      state.marks = [];
      history.replaceState(null, "", `#p=${encodeURIComponent(state.cur)}`);
    }
    render();
  });
  if (plan.kind !== "mark") playScreen(p);
  follow(p);
}

/* A place in the music. Before an iPhone has read the file, it may not take one, so it's set again once it has. */
function seek(sec) {
  const mine = plan;
  audio.currentTime = sec;
  if (audio.readyState < 1) audio.addEventListener("loadedmetadata", () => plan === mine && (audio.currentTime = sec), { once: true });
}

/* A section's end, also checked when the music says where it is: the screen's own loop stops while it's hidden. */
function atEnd() {
  const p = cur();
  if (plan?.kind === "section" && p && !plan.gap && !audio.paused && audio.currentTime >= plan.to) roundDone(p);
}

/* Keeps the screen in step with the music, and ends each round of a section at its end. */
function follow(p) {
  const nums = NUMS(p);
  const step = () => {
    if (!plan) return;
    if (plan.kind === "section" && !plan.gap && audio.currentTime >= plan.to && !audio.paused) return roundDone(p);
    if (plan.kind === "mark") paintMark(p);
    else paintPlay(p, nums);
    loop = requestAnimationFrame(step);
  };
  if (loop) cancelAnimationFrame(loop);
  loop = requestAnimationFrame(step);
}

/* A section played to its end: again after a two-second gap, or done. */
function roundDone(p) {
  if (!plan || plan.gap) return;
  if (loop) cancelAnimationFrame(loop), (loop = null);
  plan.gap = true;
  audio.pause();
  if (plan.repeat !== 0 && plan.round >= plan.repeat) return finish(p, true);
  plan.round += 1;
  const w = $("mr-what");
  if (w) w.textContent = `Section · ${plan.round}${plan.repeat ? ` of ${plan.repeat}` : ""}`;
  timer = setTimeout(() => nextRound(p), 2000);
}
function nextRound(p) {
  timer = null;
  if (!plan) return;
  plan.gap = false;
  plan.held = false;
  seek(plan.from);
  audio.play().catch(() => {});
  follow(p);
  paintPause();
}

/* Pause's own words follow the music, which the lock screen or headphones can also pause. Between a section's rounds,
   Pause holds there until Resume. */
function paintPause() {
  const b = $("mr-pp");
  if (!b) return;
  const still = plan?.gap ? plan.held : audio.paused;
  b.textContent = state.view === "mark" ? (still ? "▶ Play" : "❚❚ Pause") : still ? "Resume" : "Pause";
}

function paintMark(p) {
  const sec = audio.currentTime;
  const n = $("mr-now");
  if (n && n.firstChild) n.firstChild.textContent = P.fmtTime(sec);
  const h = $("mr-head");
  if (h) h.style.left = `${Math.min(100, (sec / lengthNow(p)) * 100).toFixed(2)}%`;
}

/* Stop everything without asking anything. */
function halt() {
  if (loop) cancelAnimationFrame(loop), (loop = null);
  if (timer) clearInterval(timer), clearTimeout(timer), (timer = null);
  audio.pause();
  plan = null;
  state.mode = null;
  sleep();
  hideStage();
}

/* The end of a run-through, a section or marking. A run-through of more than a few seconds asks how it went. */
function finish(p, ended) {
  const was = plan;
  const played = Math.max(0, audio.currentTime - (was?.from || 0)), at = audio.currentTime;
  halt();
  if (was?.kind === "run" && M.counts(played)) askAfter(p, ended ? null : at);
  else render();
}

function startRun(p, opts) {
  if (!state.file || plan) return;
  plan = { kind: "run", from: 0, to: null, repeat: 1, round: 1, speed: p.music.speed, countdown: p.music.countdown, ...opts };
  tickReady();
  wake();
  if (plan.countdown > 0) unlock(), countdown(p);
  else begin(p);
}

/* ---------- after a run-through ---------- */

function askAfter(p, stoppedAt) {
  let d = $("mr-after");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "mr-after";
    d.className = "sg-dlg";
    d.setAttribute("aria-labelledby", "h-after");
    d.addEventListener("click", onClick);
    d.addEventListener("click", (e) => e.target === d && d.close());
    d.addEventListener("close", () => render());
    document.body.append(d);
  }
  const t = M.tally(p.runs, todayISO());
  /* The program it was for: going back meanwhile mustn't count it on another one, or on none. */
  d.dataset.p = p.id;
  d.innerHTML = String(html`<div class="sg">
    <h2 id="h-after" tabindex="-1">How was that run-through?</h2>
    <p class="sg-sub">Only you see this. It counts toward your week.</p>
    <button type="button" class="mr-ans mr-clean" data-run="clean"><span aria-hidden="true">✓</span> Clean <small>every element, no stops</small></button>
    <button type="button" class="mr-ans" data-run="mostly">Mostly <small>a fall or a pop</small></button>
    <button type="button" class="mr-ans" data-run="stopped">Stopped partway ${stoppedAt !== null ? html`<small>at ${P.fmtTime(stoppedAt)}</small>` : ""}</button>
    <div class="mr-tally"><span>This week<br><small>Clean run-throughs</small></span><big>${t.clean} of ${t.all}</big></div>
    <a class="jn-write" href="${journalLink(p.id)}"><span>✎ Write in today's journal<small>When you're off the ice</small></span><span aria-hidden="true">›</span></a>
    <button type="button" class="btn btn--plain" data-act="after-no">Not now</button>
  </div>`);
  render();
  d.showModal();
  d.querySelector("h2")?.focus();
}

/* Counting a run-through leaves the program's time as it is: the account puts run-throughs together on their own
   (account/records.js), so a count made at the rink never makes this phone's plan win over a newer one. */
function countRun(result) {
  const d = $("mr-after");
  catchUp();
  const p = state.list.find((x) => x.id === d?.dataset.p);
  if (p) {
    const next = P.cleanProgram({ ...p, runs: C.addRun(p.runs, todayISO(), result) });
    state.list = state.list.map((x) => (x.id === p.id ? next : x));
    if (save()) {
      const t = M.tally(next.runs, todayISO());
      state.msg = result === "clean" ? `Clean! That's ${t.clean} this week.` : "Counted. Keep going.";
    }
  }
  d?.close();
}

/* ---------- choosing music ---------- */

async function chooseFile(target, file) {
  state.msg = "";
  if (target === "new" && FULL()) return (state.msg = FULL_MSG()), render();
  const problem = M.fileProblem(file);
  if (problem) return (state.msg = problem), render();
  state.msg = "Reading your music…";
  render();
  const { problem: unread, sec, peaks } = await readMusic(file);
  if (unread) return (state.msg = unread), render();
  if (target === "new") {
    if (sec < P.LIMITS.lengthMin || sec > P.LIMITS.lengthMax) return (state.msg = "Program music is between 20 seconds and 10 minutes long, and this file isn't."), render();
    state.fresh = { file, sec: Math.round(sec), name: C.fileName(String(file.name).replace(/\.[A-Za-z0-9]{2,4}$/, "")).slice(0, 60), peaks: peaks || [] };
    state.msg = "";
    return render();
  }
  try {
    if (!state.list.some((x) => x.id === target)) return;
    await putMusic(target, file, sec);
  } catch {
    return (state.msg = "This device is out of room for that file. Free some space and try again."), render();
  }
  catchUp();
  const p = state.list.find((x) => x.id === target);
  if (!p) {
    /* Deleted in another tab meanwhile, so its music goes too. */
    await dropMusic(target).catch(() => {});
    state.msg = "";
    return go(null);
  }
  const note = M.lengthNote(p.music.file?.sec, Math.round(sec));
  const next = { ...p, music: { ...p.music, file: { name: C.fileName(file.name), sec: Math.round(sec) } }, peaks: peaks || p.peaks };
  const len = Math.round(sec);
  if (len >= P.LIMITS.lengthMin && len <= P.LIMITS.lengthMax && Math.abs(len - p.lengthSec) > 1) next.lengthSec = len;
  change(next);
  state.has = await musicIds();
  state.msg = note || (next.lengthSec !== p.lengthSec ? `Your music is ${P.fmtTime(len)}, so the program's length is now ${P.fmtTime(len)}.` : "");
  const said = state.msg;
  if (state.cur === p.id) await openFile(p.id);
  else await go(p.id);
  state.msg = said;
  render();
}

async function makeFresh() {
  const f = state.fresh;
  if (!f) return;
  catchUp();
  if (FULL()) return (state.msg = FULL_MSG()), render();
  const name = C.fileName($("fresh-name")?.value || "") || "My program";
  const kind = $("fresh-kind")?.value || "free";
  const p = P.newProgram({ name, kind, lengthSec: f.sec }, uid);
  try {
    await putMusic(p.id, f.file, f.sec);
  } catch {
    return (state.msg = "This device is out of room for that file. Free some space and try again."), render();
  }
  state.fresh = null;
  catchUp();
  if (!change({ ...p, peaks: f.peaks, music: { ...p.music, file: { name: C.fileName(f.file.name), sec: f.sec } } })) {
    /* The program wasn't kept, so neither is its music. */
    await dropMusic(p.id).catch(() => {});
    return render();
  }
  state.has = await musicIds();
  go(p.id);
}

/* ---------- taps ---------- */

function setChoice(name, v) {
  catchUp();
  const p = cur();
  if (!p) return;
  const n = Number(v);
  if (name === "countdown" || name === "speed") return change({ ...p, music: { ...p.music, [name]: n } }), render();
  if (state.draft) state.draft = { ...state.draft, [name === "sspeed" ? "speed" : name]: n };
  render();
}

function onClick(ev) {
  const run = ev.target.closest("[data-run]");
  if (run) return countRun(run.dataset.run);
  const set = ev.target.closest("[data-set]");
  if (set) return setChoice(set.dataset.set, set.dataset.v);
  const b = ev.target.closest("[data-act]");
  if (!b || b.disabled) return;
  if (["save-marks", "play-section", "drop-section"].includes(b.dataset.act)) {
    catchUp();
    if (!cur()) return go(null); // deleted in another tab
  }
  const p = cur();
  switch (b.dataset.act) {
    case "list": return go(null);
    case "room": return go(state.cur);
    case "section": return go(state.cur, "section");
    case "start":
      if (!p) return;
      if (state.markMode) {
        if (!state.file) return;
        plan = { kind: "mark", from: 0, to: null, repeat: 1, round: 1, speed: p.music.speed, countdown: 0 };
        state.marks = [];
        history.pushState(null, "", `#p=${encodeURIComponent(p.id)}&v=mark`);
        state.view = "mark";
        state.mode = "mark";
        wake();
        begin(p);
        return render();
      }
      return startRun(p, {});
    case "cancel": return halt(), render();
    case "stop": return p && finish(p, false);
    case "pause":
      if (plan?.gap) {
        if (plan.held) return nextRound(p);
        if (timer) clearTimeout(timer), (timer = null);
        plan.held = true;
      } else if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
      return paintPause();
    case "back5": audio.currentTime = Math.max(0, audio.currentTime - 5); return;
    case "mark": {
      const next = M.markOrder(p).find((e) => !state.marks.some(([id]) => id === e.id));
      if (next) state.marks.push([next.id, audio.currentTime]);
      return render();
    }
    case "unmark": state.marks.pop(); return render();
    case "save-marks": {
      const n = state.marks.length;
      if (!n) return;
      const ok = change(M.applyMarks(p, state.marks));
      halt();
      state.marks = [];
      history.replaceState(null, "", `#p=${encodeURIComponent(p.id)}`);
      state.view = "room";
      state.msg = ok ? `Saved ${n} ${n === 1 ? "time" : "times"} to ${p.name}'s timeline.` : state.msg;
      return render();
    }
    case "play-section": {
      const d = state.draft, sp = d && M.sectionSpan(p, d);
      if (!sp) return;
      const kept = p.music.sections.filter((s) => !(s.a === d.a && s.b === d.b) && s.id !== d.id);
      const sections = [...kept, C.cleanSection(d)].slice(-C.LIMITS.sections);
      change({ ...p, music: { ...p.music, sections } });
      return startRun(cur(), { kind: "section", from: sp.from, to: sp.to, repeat: d.repeat, speed: d.speed });
    }
    case "use-section": state.draft = { ...p.music.sections.find((s) => s.id === b.dataset.id) }; return render();
    case "drop-section": change({ ...p, music: { ...p.music, sections: p.music.sections.filter((s) => s.id !== b.dataset.id) } }); state.draft = null; return render();
    case "fresh": return makeFresh();
    case "fresh-no": state.fresh = null; return render();
    case "after-no": $("mr-after")?.close(); return;
    case "drop-music":
      if (!p || !confirm(`Remove ${state.file?.name || "this music"} from this device? ${p.name}, its marks, sections and run-throughs stay. You can choose the file again any time.`)) return;
      return dropMusic(p.id).then(async () => {
        state.has = await musicIds();
        state.removed = p.id;
        await openFile(p.id);
        state.msg = "";
        render();
      }, () => ((state.msg = "That couldn't be removed right now. Try again in a minute."), render()));
    case "drop-all":
      if (!confirm("Remove the music of every program from this device? Your programs, their marks, sections and run-throughs stay.")) return;
      return dropAllMusic().then(async () => {
        state.has = await musicIds();
        state.msg = state.has.size ? "Some music couldn't be removed. Try again in a minute." : "All program music is removed from this device.";
        render();
      }, () => ((state.msg = "That couldn't be removed right now. Try again in a minute."), render()));
  }
}

keepFocus(main, $("mr-title"));
main.addEventListener("click", onClick);
stage.addEventListener("click", (ev) => {
  if (state.mode === "countdown") return halt(), render();
  onClick(ev);
});
main.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.dataset.file) return chooseFile(t.dataset.file, t.files?.[0]);
  if (t.id === "mr-markmode") return (state.markMode = t.checked), render();
  if ((t.id === "sec-a" || t.id === "sec-b") && state.draft) return (state.draft = { ...state.draft, [t.id === "sec-a" ? "a" : "b"]: t.value }), render();
});
audio.addEventListener("timeupdate", atEnd);
audio.addEventListener("play", paintPause);
audio.addEventListener("pause", paintPause);
audio.addEventListener("ended", () => {
  const p = cur();
  if (!plan || !p) return;
  if (plan.kind === "section") return roundDone(p);
  if (plan.kind === "mark") return render();
  finish(p, true);
});
addEventListener("popstate", () => {
  halt();
  readHash();
  openFile(state.cur).then(render);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !state.mode) return;
  wake();
  atEnd();
});
addEventListener("pagehide", () => halt());
addEventListener("storage", (ev) => {
  if (ev.key !== KEY || state.mode) return;
  state.list = load();
  readHash();
  render();
});

state.list = load();
readHash();
state.has = await musicIds();
await tidy();
await openFile(state.cur);
await readNotes();
render();
autoSync({
  onChanged: async () => {
    if (state.mode) return;
    state.list = load();
    readHash();
    await tidy();
    await readNotes();
    render();
  },
});
/* Back to a page the browser kept as it was: the note to next time may be new, and the programs and music too. */
addEventListener("pageshow", async (ev) => {
  if (!ev.persisted || state.mode) return;
  catchUp();
  readHash();
  state.has = await musicIds();
  await readNotes();
  if (!state.mode) render();
});
