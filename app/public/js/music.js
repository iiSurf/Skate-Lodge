/* The music room (design/new-look-rest-play.jpg and -desk.jpg, the owner's yes 2026-12-23; the first one was approved
   2026-12-11, with its plan in LOG.md the same day). Each
   program's own music, played from this phone: a countdown to get into the starting pose, a big clock and "now and
   next" while it plays, marking each element off the ice (the times go to the planner), a section slowed down and
   repeated, and run-throughs counted by day. The file stays on this phone (music/store.js); the program, with its
   music settings and run-throughs, is kept like every program (localStorage, and the account when signed in). */

import { html, uid, todayISO, keepFocus, focusAgain, onNewDay } from "./util.js";
import { PLAY, coverOf, thumb, kindLine, line, playedTo, weekCard, stepper, picks, fileInput, geometry } from "./music/parts.js";
import { yourPictures } from "./skill/pictures.js";
import { WIDE, isWide } from "./frame/side.js";
import { icon } from "./frame/icons.js";
import * as P from "./program/plan.js";
import * as C from "./music/clean.js";
import * as M from "./music/model.js";
import { getMusic, putMusic, dropMusic, dropAllMusic, pruneMusic, musicIds } from "./music/store.js";
import { readMusic } from "./music/read.js";
import { autoSync, syncSoon } from "./account/auto.js";
import { later } from "./account/stamps.js";
import { lastNotes } from "./journal/model.js";
import { noteCard } from "./journal/look.js";
import { askFirst } from "./frame/ask.js";

const KEY = "skatelodge.programs.v1";
const $ = (id) => document.getElementById(id);
const main = $("main"), stage = $("mr-stage"), head = $("mr-head"), hero = $("mr-hero");

const state = {
  list: [],
  cur: null,
  view: "list", // list, room, mark, section
  has: new Set(), // programs with music on this phone
  file: null, // the open program's music: { blob, name, sec }
  msg: "",
  marks: [], // [element id, second] while marking
  draft: null, // a section being set up
  fresh: null, // a new program being made: { name, kind, length, and once chosen its file, sec and peaks }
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
    state.msg = "This device is out of room, so the last change wasn't saved.";
    return false;
  }
}
const cur = () => state.list.find((p) => p.id === state.cur) || null;
/* The planner keeps 40 programs: a 41st was written and then dropped the next time the list was read, with its music
   (sweep, 2026-12-13). So a new one is refused before anything is kept. */
const FULL = () => state.list.length >= P.LIMITS.programs;
const FULL_MSG = () => `That's ${P.LIMITS.programs} programs, as many as this device keeps. Delete one in Programs to start another.`;
function change(next) {
  next = P.cleanProgram({ ...next, updated: later(next.updated) });
  state.list = state.list.some((x) => x.id === next.id) ? state.list.map((x) => (x.id === next.id ? next : x)) : [...state.list, next];
  return save();
}

/* ---------- the music ---------- */

const audio = new Audio();
audio.preload = "auto";
let url = "", opening = 0;
function pitchKept() {
  if ("preservesPitch" in audio) audio.preservesPitch = true;
  else if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
}
async function openFile(id) {
  const mine = ++opening;
  if (url) URL.revokeObjectURL(url), (url = "");
  /* Without load(), the last file stays loaded and its length would show for a program with no music here. */
  audio.removeAttribute("src");
  audio.load();
  state.file = null;
  if (!id) return;
  try {
    const rec = await getMusic(id);
    if (rec && state.cur === id && mine === opening) {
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

function readHash(open = null) {
  const q = new URLSearchParams(location.hash.slice(1));
  const id = q.get("p");
  /* A computer has room for the list beside a program, so it always shows one. open: the one to stay on when the address names
     none, while it's still kept. */
  state.cur = id && state.list.some((p) => p.id === id) ? id : isWide() ? (state.list.find((p) => p.id === open) || lead())?.id || null : null;
  const v = q.get("v");
  state.view = !state.cur ? "list" : ["section", "mark"].includes(v) ? v : "room";
  if (state.view === "mark" && state.mode !== "mark") state.view = "room";
}
/* The program skated last, of the ones with music here: the big cover, and the one a computer opens. */
function lead() {
  const here = state.list.filter((p) => state.has.has(p.id));
  const key = (p) => `${p.runs[0]?.[0] || "0"}|${p.updated || ""}`; // "0": never skated comes after every day
  return [...(here.length ? here : state.list)].sort((a, b) => (key(a) < key(b) ? 1 : -1))[0] || null;
}
/* The programs, or their music, changed in another tab, on another device or on a page just left: the open program stays open,
   and what plays is always its own file as it is now (sweep 6, 2026-12-25). False once something plays: that comes first. */
async function sameProgram() {
  const was = state.cur;
  readHash(was);
  if (state.cur !== was) {
    state.draft = null, state.marks = [];
    await openFile(state.cur);
  } else if (was) {
    const rec = await getMusic(was).catch(() => state.file);
    if (!state.mode && state.cur === was && rec?.saved !== state.file?.saved) await openFile(was);
  }
  state.has = await musicIds();
  return !state.mode;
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
const timed = (p, nums = NUMS(p)) => P.ordered(p).filter((e) => e.at !== null).map((e) => ({ n: nums.get(e.id), type: e.type, at: e.at })).sort((a, b) => a.at - b.at);
const bars = () => (isWide() ? 170 : 62);
const placeOf = (p) => state.list.findIndex((x) => x.id === p.id);
const saying = () => (state.msg && !state.fresh ? html`<p class="mr-msg" role="status">${state.msg}</p>` : "");

/* ---------- pages ---------- */

/* behind: drawn for a change from somewhere else, so a new program being typed is left as it is. */
function render({ behind = false } = {}) {
  const p = cur(), view = p ? state.view : "list";
  document.body.dataset.view = view === "mark" ? "room" : view;
  $("mr-title").textContent = !p ? "Music" : view === "section" ? "Section" : p.name;
  $("mr-title").dataset.long = String((p?.name || "").length > 20);
  $("mr-back").hidden = !p || (isWide() && view !== "section");
  document.title = p ? `Skate Lodge: music for ${p.name}` : "Skate Lodge: music room";
  if (view === "mark") return renderMark(p);
  main.className = `mr mr-${view}`;
  hero.hidden = !p;
  if (!p) renderList();
  else if (view === "section") renderSection(p);
  else renderRoom(p);
  geometry(hero);
  geometry(main);
  if (!behind) drawNew();
  /* Your skater, on each cover and beside the program's length. */
  const you = $("mr-you"), pose = p && coverOf(placeOf(p)).pose;
  if (pose && you.dataset.pose !== pose) you.classList.remove("is-in");
  if (pose) you.dataset.pose = pose;
  const pics = [...main.querySelectorAll("img[data-pose]"), ...(pose ? [you] : [])];
  if (pics.length) yourPictures(pics.map((img) => ({ img, id: img.dataset.pose }))).catch(() => {});
}

const addMusic = (p, cls) => fileInput(p.id, p.music.file ? "Find the file" : "Add music", cls, p.music.file ? `Find the file ${p.music.file.name} for ${p.name}` : `Add music to ${p.name}`);
const programLine = (p, end) => html`<div class="lk-ln">${thumb(placeOf(p))}
  <a class="lk-words mr-open" href="#p=${encodeURIComponent(p.id)}"${p.id === state.cur ? html` aria-current="true"` : ""}><b>${p.name}</b><small>${isWide() && !state.has.has(p.id) ? `${P.kindName(p.kind)}, no music yet` : kindLine(p)}</small></a>${end}</div>`;
const playPill = (p) => html`<button type="button" class="mr-go mr-go--s" data-act="play" data-id="${p.id}" aria-label="Play ${p.name}">${PLAY}</button>`;

function renderList() {
  const big = lead(), rest = state.list.filter((p) => p !== big), today = todayISO();
  const all = M.tallyAll(state.list, today);
  main.innerHTML = String(html`${saying()}
    ${big ? html`<article class="mr-cov" data-cov="${coverOf(placeOf(big)).color}">
        <i class="hm-beam"></i><i class="hm-beam"></i><i class="hm-beam"></i><i class="mr-ice"></i>
        <img data-pose="${coverOf(placeOf(big)).pose}" alt="" decoding="async">
        <div class="mr-cov-t"><h2 data-long="${String(big.name.length > 22)}"><a href="#p=${encodeURIComponent(big.id)}">${big.name}</a></h2><p>${P.kindName(big.kind)}</p></div><b class="mr-cov-n">${P.fmtTime(big.lengthSec)}</b>
        ${state.has.has(big.id) ? html`<button type="button" class="mr-go" data-act="play" data-id="${big.id}" aria-label="Play ${big.name}">${PLAY}</button>` : addMusic(big, "btn mr-cov-add")}
      </article>`
    : html`<section class="mr-cov is-first" data-cov="north"><i class="hm-beam"></i><i class="hm-beam"></i><i class="hm-beam"></i><i class="mr-ice"></i>
        <img data-pose="night-layback" alt="" decoding="async"><div class="mr-cov-t"><h2>Skate to<br>your music</h2></div></section>`}
    ${rest.length ? html`<div class="lk-card">${rest.map((p) => programLine(p, state.has.has(p.id) ? playPill(p) : addMusic(p, "lk-pill lk-pill--soft")))}</div>` : ""}
    ${FULL() ? html`<p class="mr-msg">${FULL_MSG()}</p>` : html`<button type="button" class="btn mr-new" data-act="new"><span data-ic="plus" aria-hidden="true"></span>New program</button>`}
    ${all.all ? html`<section><h2 class="lk-h">Runs this week</h2><div class="lk-card">${weekCard(all)}</div></section>` : ""}
    ${state.has.size ? dropAll() : ""}`);
}
const dropAll = () => html`<button type="button" class="mr-quiet" data-act="drop-all">Remove all music from this device</button>`;

/* ---------- one program ---------- */

const cdStep = (p) => { const i = C.COUNTDOWNS.indexOf(p.music.countdown); return stepper("countdown", "Countdown", p.music.countdown || "Off", p.music.countdown ? " s" : "", { low: i <= 0, high: i >= C.COUNTDOWNS.length - 1 }); };
/* Speeds are kept fastest first, so + goes back up the list. */
const spStep = (id, v) => { const i = C.SPEEDS.indexOf(v); return stepper(id, "Speed", v, "%", { low: i >= C.SPEEDS.length - 1, high: i <= 0 }); };
const tool = (act, name, ic, off = false) => html`<button type="button" class="mr-tool" data-act="${act}" ${off ? "disabled" : ""}><span data-ic="${ic}" aria-hidden="true"></span>${name}</button>`;

function renderRoom(p) {
  const t = M.tally(p.runs, todayISO()), f = state.file, wide = isWide(), order = P.ordered(p), gone = !f && p.music.file;
  const steps = f ? html`<div class="mr-steps">${cdStep(p)}${spStep("speed", p.music.speed)}</div>` : "";
  hero.innerHTML = String(html`
    <div class="mr-top"><b class="mr-big" data-long="${String(p.lengthSec >= 600)}">${P.fmtTime(p.lengthSec)}</b><span class="mr-kind">${P.kindName(p.kind)}</span>
      ${t.clean ? html`<span class="mr-clean"><b>${t.clean}</b> clean this week</span>` : ""}</div>
    ${wide ? steps : ""}
    ${line(p, lengthNow(p), { bars: bars(), marks: timed(p), wide })}
    ${f ? html`<div class="mr-ctl">${tool("mark-all", "Mark", "flag", !order.length)}<button type="button" class="mr-go mr-go--l" data-act="start" aria-label="Play the whole program">${PLAY}</button>${tool("section", "Section", "loop")}</div>`
      : html`<div class="mr-ctl is-none">${addMusic(p, "btn")}${gone ? html`<p>${state.removed === p.id ? "You removed it from this device." : `${p.music.file.name} isn't on this device anymore.`} Everything else is safe.</p>` : ""}</div>`}`);
  const plan = `/programs#p=${encodeURIComponent(p.id)}`, note = state.notes.get(p.id);
  const elements = html`<section class="mr-col"><div class="lk-h"><h2>${order.length ? `${order.length} ${order.length === 1 ? "element" : "elements"}` : "Elements"}</h2><a href="${plan}" aria-label="${order.length ? "Edit" : "Add"} the elements in Programs">${order.length ? "Edit" : "Add"}</a></div>
    <div class="lk-card">${order.length ? order.map((e, i) => html`<div class="lk-ln mr-el"><span class="pg-num ${tClass(e.type)}">${i + 1}</span><span class="lk-words"><b>${e.name}</b></span><span class="lk-end">${e.at !== null ? P.fmtTime(e.at) : html`<span class="lk-end is-mute">no time</span>`}</span></div>`)
      : html`<p class="mr-none">Jumps, spins and steps you add show here.</p>`}</div></section>`;
  const more = html`<div class="lk-card mr-more">
    ${f ? html`<label class="lk-ln"><span class="jelly jelly--s" data-c="music"><span data-ic="note" aria-hidden="true"></span></span><span class="lk-words"><b>${f.name}</b><small>Only on this device</small></span><span class="lk-pill lk-pill--soft">Change</span><input type="file" class="mr-file-in" data-file="${p.id}" accept="audio/*,.mp3,.m4a,.wav,.aif,.aiff,.aac" aria-label="Change the music file"></label>` : ""}
    <a class="lk-ln" href="${journalLink(p.id)}"><span class="jelly jelly--s" data-c="journal"><span data-ic="book" aria-hidden="true"></span></span><span class="lk-words"><b>Journal</b></span><span class="mr-chev" data-ic="go" aria-hidden="true"></span></a>
    ${f ? html`<button type="button" class="lk-ln mr-drop" data-act="drop-music"><span class="jelly jelly--s" data-c="quiet"><span data-ic="bin" aria-hidden="true"></span></span><span class="lk-words"><b>Remove from this device</b></span></button>` : ""}</div>`;
  const noted = noteCard(note, note ? journalLink(p.id, note.day) : "");
  const page = wide ? html`${saying()}${noted}<div class="mr-cols">
      <section class="mr-col"><div class="lk-h"><h2>Programs</h2>${FULL() ? "" : html`<button type="button" data-act="new" aria-label="New program">New</button>`}</div>
        <div class="lk-card">${state.list.map((x) => programLine(x, x.id === p.id ? html`<span class="lk-pill lk-pill--soft">Open</span>` : ""))}</div></section>
      ${elements}
      <div class="mr-side"><section class="mr-col"><div class="lk-h"><h2>This week</h2></div><div class="lk-card">${weekCard(t)}</div></section>${more}${state.has.size > 1 ? dropAll() : ""}</div></div>`
    : html`${saying()}${steps}${noted}${elements}${more}`;
  main.innerHTML = String(html`${page}`);
}

/* ---------- marking: listen, and tap as each one starts ---------- */

function renderMark(p) {
  const order = M.markOrder(p), nums = NUMS(p), done = new Map(state.marks), next = order.find((e) => !done.has(e.id)) || null;
  const sec = audio.currentTime || 0, len = lengthNow(p), n = state.marks.length;
  showStage(html`<div class="mr-st-top"><button type="button" class="mr-x" data-act="room">Cancel</button><span>Mark</span><button type="button" class="mr-x" data-act="save-marks" ${n ? "" : "disabled"}>Save${n ? ` ${n}` : ""}</button></div>
    <div class="mr-mid">
      <b class="mr-time" id="mr-now">${P.fmtTime(sec)}</b>
      ${line(p, len, { bars: bars(), played: sec, wide: isWide(), marks: state.marks.map(([id, at]) => ({ at, type: p.elements.find((x) => x.id === id)?.type || "move", n: nums.get(id) })).sort((a, b) => a.at - b.at) })}
      ${next ? html`<button type="button" class="mr-tap ${tClass(next.type)}" data-act="mark"><small>Tap when it starts</small><b data-long="${String(next.name.length > 16)}">${next.name}</b></button>`
        : html`<p class="mr-tap is-done" role="status"><small>All marked</small><b>${order.length} ${order.length === 1 ? "element" : "elements"}</b></p>`}
      <div class="mr-ctl">${tool("unmark", "Undo", "undo", !n)}<button type="button" class="mr-go mr-go--l" data-act="pause" id="mr-pp" aria-label="Pause"></button>${tool("back5", "Back 5 s", "rewind")}</div>
    </div>`);
  paintPause();
}

/* ---------- a section, over and over ---------- */

function sectionDraft(p) {
  const list = M.ends(p);
  if (!state.draft) {
    const last = p.music.sections[p.music.sections.length - 1];
    state.draft = last && M.sectionSpan(p, last) ? { ...last } : { id: uid(), a: list[0]?.ref || "", b: list[Math.min(1, list.length - 1)]?.ref || "", lead: 3, repeat: 3, speed: 80 };
  }
  return list;
}

function renderSection(p) {
  const list = sectionDraft(p), d = state.draft, span = M.sectionSpan(p, d), can = list.length > 1;
  const opt = (sel) => list.map((x) => html`<option value="${x.ref}" ${x.ref === sel ? "selected" : ""}>${x.name}, ${P.fmtTime(x.at)}</option>`);
  hero.innerHTML = String(html`
    <div class="mr-top"><b class="mr-big">${span ? P.fmtTime(span.to - span.from) : "0:00"}</b><span class="mr-kind">${span ? `${P.fmtTime(span.from)} to ${P.fmtTime(span.to)}` : p.name}</span></div>
    ${line(p, lengthNow(p), { bars: bars(), marks: timed(p), section: span, wide: isWide() })}
    <div class="mr-ctl">${state.file ? html`<button type="button" class="mr-go mr-go--l" data-act="play-section" aria-label="Play the section" ${span ? "" : "disabled"}>${PLAY}</button>` : addMusic(p, "btn")}</div>`);
  main.innerHTML = String(html`${saying()}
    ${!can ? html`<section class="lk-card mr-need"><h2>Mark two elements first</h2><p>A section runs from one to another.</p>${state.file && p.elements.length > 1 ? html`<button type="button" class="btn" data-act="mark-all">Mark them now</button>` : html`<a class="btn" href="/programs#p=${encodeURIComponent(p.id)}">Add elements</a>`}</section>`
    : html`<div class="lk-card mr-set">
        <label class="lk-ln"><span>From</span><select id="sec-a">${opt(d.a)}</select></label>
        <label class="lk-ln"><span>To</span><select id="sec-b">${opt(d.b)}</select></label></div>
      ${span ? "" : html`<p class="mr-msg" role="status">"To" has to come after "From".</p>`}
      <div class="lk-card mr-set">${picks("repeat", "Repeat", C.REPEATS, d.repeat, (v) => (v === 1 ? "Once" : v ? `${v} times` : "Until I stop"))}
        ${picks("lead", "Start early", C.LEADS, d.lead, (v) => (v ? `${v} s` : "No"))}</div>
      <div class="mr-steps is-one">${spStep("sspeed", d.speed)}</div>`}
    ${p.music.sections.length ? html`<section><h2 class="lk-h">Yours</h2><div class="lk-card">${p.music.sections.map((s) => { const sp = M.sectionSpan(p, s); return html`<div class="lk-ln">
        <button type="button" class="lk-words mr-open" data-act="use-section" data-id="${s.id}" ${sp ? "" : "disabled"}><b>${sp ? `${sp.a.name} to ${sp.b.name}` : "One of its elements is gone"}</b>${sp ? html`<small>${P.fmtTime(sp.from)} to ${P.fmtTime(sp.to)}</small>` : ""}</button>
        <button type="button" class="mr-cross" data-act="drop-section" data-id="${s.id}" aria-label="Remove ${sp ? `${sp.a.name} to ${sp.b.name}` : "this section"}"><span data-ic="close" aria-hidden="true"></span></button></div>`; })}</div></section>` : ""}`);
}

/* ---------- a new program ---------- */

/* What's typed stays when the box is drawn again, once its music is chosen. */
function keepTyped() {
  const f = state.fresh, name = $("fresh-name");
  if (!f || !name) return;
  if (name.value) f.name = name.value;
  if ($("fresh-kind")?.value) f.kind = $("fresh-kind").value;
  if ($("fresh-len")?.value) f.length = $("fresh-len").value;
}
function drawNew() {
  let d = $("mr-new");
  const f = state.fresh;
  if (!f) return void (d?.open && d.close());
  if (!d) {
    d = document.createElement("dialog");
    d.id = "mr-new";
    d.className = "sg-dlg mr-dlg";
    d.setAttribute("aria-labelledby", "h-new");
    d.addEventListener("click", onClick);
    d.addEventListener("change", onChange);
    d.addEventListener("click", (e) => e.target === d && d.close());
    d.addEventListener("close", () => state.fresh && ((state.fresh = null), (state.msg = ""), render()));
    document.body.append(d);
  }
  d.innerHTML = String(html`<div class="sg">
    <div class="mr-dlg-h"><h2 id="h-new" tabindex="-1">New program</h2><button type="button" class="mr-cross" data-act="fresh-no" aria-label="Close"><span data-ic="close" aria-hidden="true"></span></button></div>
    ${state.msg ? html`<p class="mr-msg" role="status">${state.msg}</p>` : ""}
    <label class="field"><span>Name</span><input type="text" id="fresh-name" maxlength="${P.LIMITS.name}" value="${f.name || ""}" autocomplete="off"></label>
    <label class="field"><span>Kind</span><select id="fresh-kind">${P.KINDS.map((k) => html`<option value="${k.id}" ${k.id === f.kind ? "selected" : ""}>${k.name}</option>`)}</select></label>
    ${f.file ? html`<p class="mr-got"><span class="jelly jelly--s" data-c="music"><span data-ic="note" aria-hidden="true"></span></span><span class="lk-words"><b>${C.fileName(f.file.name)}</b><small>${P.fmtTime(f.sec)}</small></span></p>`
      : html`<label class="field"><span>Length</span><input type="text" id="fresh-len" inputmode="numeric" value="${f.length || "1:40"}" autocomplete="off"></label>${fileInput("new", "Add music", "btn btn--plain", "Add music to the new program")}`}
    <button type="button" class="btn" data-act="fresh">Make it</button></div>`);
  geometry(d);
  if (!d.open) d.showModal();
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
    showStage(html`<div class="mr-st-top"><span>${p.name}${plan.speed === 100 ? "" : `, ${plan.speed}%`}</span></div>
      <div class="mr-mid is-count" data-act="cancel">
        <div class="mr-ringwrap" aria-hidden="true"><svg class="mr-ring" viewBox="0 0 100 100"><circle class="mr-track" cx="50" cy="50" r="44"/><circle class="mr-sweep" id="mr-sweep" cx="50" cy="50" r="44"/></svg><span class="mr-count" id="mr-count">${left}</span></div>
        <h2>Phone on<br>the boards</h2>
      </div>
      <div class="mr-acts is-one"><button type="button" class="mr-stop" data-act="cancel">Stop</button></div>`);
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
  const len = lengthNow(p);
  showStage(html`<div class="mr-st-top"><span>${p.name}<span id="mr-what">${roundWords()}</span></span></div>
    <div class="mr-mid">
      <b class="mr-time" id="mr-time">${P.fmtTime(audio.currentTime)}</b>
      ${line(p, len, { bars: bars(), played: audio.currentTime })}
      <div class="mr-nn" id="mr-nn" aria-live="polite"></div>
    </div>
    <div class="mr-acts"><button type="button" class="mr-pause" data-act="pause" id="mr-pp">Pause</button><button type="button" class="mr-stop" data-act="stop">Stop</button></div>`);
  paintPause();
  paintPlay(p);
}
const roundWords = () => (plan?.kind === "section" && plan.repeat !== 1 ? `, ${plan.round}${plan.repeat ? ` of ${plan.repeat}` : ""}` : "");
function paintPlay(p) {
  const sec = audio.currentTime, len = lengthNow(p), t = $("mr-time"), words = P.fmtTime(sec);
  if (t && t.textContent !== words) (t.textContent = words), (t.dataset.long = String(words.length > 4));
  playedTo(stage, sec / len);
  const nn = $("mr-nn");
  if (!nn) return;
  /* What's now is a big card in its own color; before the first one, and between two, the next one is the big card. */
  const { now, next } = M.nowNext(p, sec), key = `${now?.e.id || ""}|${next?.e.id || ""}`;
  if (nn.dataset.key === key) return;
  nn.dataset.key = key;
  const name = (e) => html`<b data-long="${String(e.name.length > 18)}">${e.name}</b>`;
  nn.innerHTML = String(html`${now ? html`<div class="mr-nowc ${tClass(now.e.type)}"><span>Now</span>${name(now.e)}</div>` : ""}
    ${next ? html`<div class="mr-nextc${now ? "" : " is-big"}"><div><span>Next</span>${name(next.e)}</div><em>${P.fmtTime(next.at)}</em></div>` : ""}
    ${now || next || p.elements.some((e) => e.at !== null) ? "" : html`<p>Mark your elements to see them here.</p>`}`);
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
  const step = () => {
    if (!plan) return;
    if (plan.kind === "section" && !plan.gap && audio.currentTime >= plan.to && !audio.paused) return roundDone(p);
    if (plan.kind === "mark") paintMark(p);
    else paintPlay(p);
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
  if (w) w.textContent = roundWords();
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
  const marking = state.view === "mark", words = still ? (marking ? "Play" : "Resume") : "Pause";
  if (b.dataset.words === words) return;
  b.dataset.words = words;
  b.replaceChildren(icon(still ? "play" : "pause"), ...(marking ? [] : [words]));
  if (marking) b.setAttribute("aria-label", words);
}

function paintMark(p) {
  const n = $("mr-now"), words = P.fmtTime(audio.currentTime);
  if (n && n.textContent !== words) n.textContent = words;
  playedTo(stage, audio.currentTime / lengthNow(p));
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
    d.className = "sg-dlg mr-dlg";
    d.setAttribute("aria-labelledby", "h-after");
    d.addEventListener("click", onClick);
    d.addEventListener("click", (e) => e.target === d && d.close());
    d.addEventListener("close", () => render());
    document.body.append(d);
  }
  const t = M.tally(p.runs, todayISO());
  /* The program it was for: going back meanwhile mustn't count it on another one, or on none. */
  d.dataset.p = p.id;
  /* And the day it was skated, when midnight comes before the answer. */
  d.dataset.day = todayISO();
  d.innerHTML = String(html`<div class="sg">
    <h2 id="h-after" tabindex="-1">How was it?</h2>
    <button type="button" class="mr-ans is-clean" data-run="clean"><b>Clean</b><small>No falls, no stops</small></button>
    <button type="button" class="mr-ans" data-run="mostly"><b>Mostly clean</b><small>A fall or a pop</small></button>
    <button type="button" class="mr-ans" data-run="stopped"><b>Stopped</b>${stoppedAt !== null ? html`<small>At ${P.fmtTime(stoppedAt)}</small>` : ""}</button>
    ${weekCard(t)}
    <div class="mr-after-end"><a href="${journalLink(p.id)}">Write about it</a><button type="button" data-act="after-no">Not now</button></div>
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
    const next = P.cleanProgram({ ...p, runs: C.addRun(p.runs, d.dataset.day || todayISO(), result) });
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
  const from = state.cur, f = state.fresh;
  state.msg = "";
  if (target === "new" && FULL()) return (state.msg = FULL_MSG()), render();
  keepTyped();
  const problem = M.fileProblem(file);
  if (problem) return (state.msg = problem), render();
  state.msg = "Reading your music…";
  if (target === "new" && f) f.reading = file;
  render();
  const { problem: unread, sec, peaks } = await readMusic(file);
  keepTyped();
  /* Closed while its music was being read (another may be open by now), or another file chosen since. */
  if (target === "new" && (!f || state.fresh !== f || f.reading !== file)) return;
  if (unread) return (state.msg = target === "new" || state.cur === from ? unread : ""), render();
  if (target === "new") {
    if (sec < P.LIMITS.lengthMin || sec > P.LIMITS.lengthMax) return (state.msg = "Program music is between 20 seconds and 10 minutes long, and this file isn't."), render();
    Object.assign(f, { file, sec: Math.round(sec), peaks: peaks || [] });
    state.fresh.name ||= C.fileName(String(file.name).replace(/\.[A-Za-z0-9]{2,4}$/, "")).slice(0, 60);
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
  else if (state.cur === from) await go(p.id);
  else return void ((state.msg = ""), !state.mode && render()); // they opened another program meanwhile: the music is in, and they stay there, with nothing said about this one
  state.msg = said;
  render();
}

let making = false; // a second tap while the song was being put away made a second program
async function makeFresh() {
  if (making) return;
  making = true;
  try {
    await makeIt();
  } finally {
    making = false;
  }
}
async function makeIt() {
  const f = state.fresh;
  if (!f) return;
  catchUp();
  if (FULL()) return (state.msg = FULL_MSG()), render();
  const kind = $("fresh-kind")?.value || "free", name = C.fileName($("fresh-name")?.value || "") || P.kindName(kind);
  const sec = f.file ? f.sec : P.parseTime($("fresh-len")?.value || "");
  if (!f.file && !(sec >= P.LIMITS.lengthMin && sec <= P.LIMITS.lengthMax)) return keepTyped(), (state.msg = "Write the length like 1:40."), render();
  const p = P.newProgram({ name, kind, lengthSec: sec }, uid);
  if (f.file) {
    try {
      await putMusic(p.id, f.file, f.sec);
    } catch {
      return keepTyped(), (state.msg = "This device is out of room for that file. Free some space and try again."), render();
    }
  }
  state.fresh = null;
  catchUp();
  if (!change(f.file ? { ...p, peaks: f.peaks, music: { ...p.music, file: { name: C.fileName(f.file.name), sec: f.sec } } } : p)) {
    /* The program wasn't kept, so neither is its music. */
    if (f.file) await dropMusic(p.id).catch(() => {});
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
/* − and +: the next choice down or up, and nothing at the end. */
function stepBy(name, by) {
  const p = cur(), list = name === "countdown" ? C.COUNTDOWNS : [...C.SPEEDS].reverse();
  if (!p) return;
  const now = name === "sspeed" ? state.draft?.speed : p.music[name], next = list[list.indexOf(now) + by];
  if (next !== undefined) setChoice(name, next);
}

function onClick(ev) {
  const run = ev.target.closest("[data-run]");
  if (run) return countRun(run.dataset.run);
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
    case "back": return state.view === "section" ? go(state.cur) : go(null);
    case "step": return stepBy(b.dataset.id, Number(b.dataset.key));
    case "set": return setChoice(b.dataset.id, b.dataset.key);
    case "new": state.msg = "", state.fresh = { name: "", kind: "free" }; return drawNew();
    /* Straight from a cover. The sound is woken in the tap itself, before the file is read. */
    case "play": tickReady(); return go(b.dataset.id).then(() => cur()?.id === b.dataset.id && startRun(cur(), {}));
    case "start": return p && startRun(p, {});
    case "mark-all":
      if (p) {
        if (!state.file || plan) return;
        plan = { kind: "mark", from: 0, to: null, repeat: 1, round: 1, speed: p.music.speed, countdown: 0 };
        state.marks = [];
        history.pushState(null, "", `#p=${encodeURIComponent(p.id)}&v=mark`);
        state.view = "mark";
        state.mode = "mark";
        wake();
        begin(p);
        render();
      }
      return;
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
    case "fresh-no": state.fresh = null, state.msg = ""; return render();
    case "after-no": $("mr-after")?.close(); return;
    case "drop-music":
      return p && removeMusic(b, [`Remove ${state.file?.name || "this music"} from this device?`, `${p.name}, its marks, sections and runs stay. You can choose the file again any time.`, "Remove"], () => dropMusic(p.id), async () => {
        state.has = await musicIds();
        state.removed = p.id;
        await openFile(p.id);
        return "";
      });
    case "drop-all":
      return removeMusic(b, ["Remove the music of every program from this device?", "Your programs, their marks, sections and runs stay.", "Remove it all"], () => dropAllMusic(), async () => {
        state.has = await musicIds();
        await openFile(state.cur);
        return state.has.size ? "Some music couldn't be removed. Try again in a minute." : "All program music is removed from this device.";
      });
  }
}
/* Asks, removes, and says how it went. The focus stays on the same button, or goes to the heading when it's gone. */
async function removeMusic(b, question, drop, after) {
  if (!(await askFirst(b, ...question))) return;
  const gone = await drop().then(() => true, () => false);
  state.msg = gone ? await after() : "That couldn't be removed right now. Try again in a minute.";
  render();
  focusAgain(b, $("mr-title"));
}

/* The other − or +, and the same choice, stay under the finger when a page is drawn again. */
keepFocus(main, $("mr-title"));
keepFocus(head, $("mr-title"));
keepFocus(stage, null);
geometry(head);
main.addEventListener("click", onClick);
head.addEventListener("click", onClick);
stage.addEventListener("click", (ev) => {
  if (state.mode === "countdown") return halt(), render();
  onClick(ev);
});
function onChange(ev) {
  const t = ev.target;
  if (t.dataset.file) return chooseFile(t.dataset.file, t.files?.[0]);
  if ((t.id === "sec-a" || t.id === "sec-b") && state.draft) return (state.draft = { ...state.draft, id: uid(), [t.id === "sec-a" ? "a" : "b"]: t.value }), render();
}
main.addEventListener("change", onChange);
head.addEventListener("change", onChange);
/* A window made wider or narrower: the list beside the program, or on its own page. */
matchMedia(WIDE).addEventListener?.("change", async () => {
  if (state.mode) return;
  const was = state.cur;
  readHash();
  if (state.cur !== was) await openFile(state.cur);
  render();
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
/* The phone's Back. A run-through under way ends as Stop ends it, and what was said about one program stays with it
   (2026-12-26). */
addEventListener("popstate", () => {
  const p = cur(), at = audio.currentTime, ran = p && plan?.kind === "run" && M.counts(Math.max(0, at - (plan.from || 0)));
  halt();
  readHash();
  if (state.cur !== (p?.id || null)) state.msg = "", state.draft = null;
  openFile(state.cur).then(() => (ran ? askAfter(p, at) : render()));
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !state.mode) return;
  wake();
  atEnd();
});
addEventListener("pagehide", () => halt());
addEventListener("storage", async (ev) => {
  if (ev.key !== KEY || state.mode) return;
  state.list = load();
  if (await sameProgram()) render({ behind: true });
});

state.list = load();
state.has = await musicIds();
readHash();
await tidy();
await openFile(state.cur);
await readNotes();
render();
autoSync({
  onChanged: async () => {
    if (state.mode) return;
    state.list = load();
    if (!(await sameProgram())) return;
    await tidy();
    await readNotes();
    if (!state.mode) render({ behind: true });
  },
});
/* Back to a page the browser kept as it was: the note to next time may be new, and the programs and music too. */
addEventListener("pageshow", async (ev) => {
  if (!ev.persisted || state.mode) return;
  catchUp();
  await sameProgram();
  await readNotes();
  if (!state.mode) render({ behind: true });
});
/* Left open overnight: "This week", and today's journal page, are the new day's. */
onNewDay(() => (state.mode || document.querySelector("dialog[open]") ? false : render({ behind: true })));
