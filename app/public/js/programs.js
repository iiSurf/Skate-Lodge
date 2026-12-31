/* The program planner page (design/program-planner.html, approved by the owner 2026-12-06; its look is
   design/new-look-more-gear.jpg, the owner's yes 2026-12-24): your programs, each as its own drawing on the ice, and for each
   one the rink (draw the path, place elements), the timeline (each element at its time in the music), full screen held
   sideways, and Watch your program. Kept in this browser (localStorage), cleaned every time it is read
   (program/plan.js), and in the account when signed in. A music file chosen here is kept on this phone for the music
   room (music/store.js, the owner, 2026-12-11) and never sent: its shape (200 numbers) and length are drawn from it, and
   Watch plays it so the skater skates along. The Journal tab lists the program's journal pages (journal.js, the owner,
   2026-12-12), newest first, and the Rink tab shows the last note to next time. */

import { isWide } from "./frame/side.js";
import { html, raw, uid, todayISO, daysBetween, keepFocus, onNewDay } from "./util.js";
import * as P from "./program/plan.js";
import { loadSkills } from "./practice/skills.js";
import { cleanLog, totalTries } from "./practice/log.js";
import { autoSync, syncSoon, forgetProgram } from "./account/auto.js";
import { later } from "./account/stamps.js";
import { getMusic, putMusic, dropMusic } from "./music/store.js";
import { fileProblem } from "./music/model.js";
import { readMusic } from "./music/read.js";
import { fileName } from "./music/clean.js";
import * as J from "./journal/model.js";
import { playIcon } from "./frame/icons.js";
import { journalStore } from "./journal/store.js";
import { noteCard, pageCard, ic } from "./journal/look.js";
import { askFirst } from "./frame/ask.js";

const KEY = "skatelodge.programs.v1", PRACTICE = "skatelodge.practice.v1";
const $ = (id) => document.getElementById(id);
const main = $("main");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  list: [],
  cur: null, // the open program's id
  view: "rink",
  tool: "draw",
  placing: null, // an element waiting for its tap on the rink
  sel: null,
  undo: [],
  full: false,
  sec: 0,
  playing: false,
  draft: { kind: "free", name: "", length: "1:40" },
  skills: null,
  practice: new Map(),
  pick: { type: "jump", q: "" },
  msg: "",
  note: "", // what the last stroke did, shown under the rink
  pages: [], // journal pages on this phone (journal/store.js)
  pagesOk: true,
};

/* ---------- storage ---------- */

let seen = null; // the kept programs, as this page last read or wrote them
function load() {
  try {
    const t = (seen = localStorage.getItem(KEY));
    return P.cleanPrograms(t ? JSON.parse(t)?.programs : []);
  } catch {
    return [];
  }
}
function save() {
  try {
    const t = JSON.stringify({ schema: 1, programs: state.list });
    localStorage.setItem(KEY, t);
    seen = t;
    state.msg = "";
    /* Signed in, the account gets it a moment later (account/records.js); signed out, it stays on this phone. */
    syncSoon();
  } catch {
    state.msg = "This device is out of room, so the last change wasn't kept.";
  }
}
/* A sync brings another device's changes down a moment before it says so, and this page's older list, saved in that moment,
   put them back (the separate review, 2026-12-26). So the open program is always the one that's kept now. A save that
   failed for lack of room isn't lost by this: then what's kept hasn't changed. */
function catchUp() {
  try {
    const t = localStorage.getItem(KEY);
    if (t && t !== seen) state.list = load();
  } catch {
    /* no storage: the list here is all there is */
  }
}
/* Undo puts a whole earlier program back, so its steps count only while nobody else has changed the program since: a song
   added in the music room, or an element from another phone, went with them (2026-12-26). */
const drawn = (p) => p && JSON.stringify({ ...p, updated: 0, synced: 0, acct: 0, runs: 0 });
function cur() {
  catchUp();
  const p = state.list.find((x) => x.id === state.cur) || null;
  if (state.undo.length && p?.updated !== state.mine) {
    /* A device whose clock runs fast gets the account's own time back on its change: the same program, so Undo stays. */
    if (p && drawn(p) === state.last) state.mine = p.updated;
    else state.undo = [];
  }
  return p;
}
function change(next, { keepUndo = true } = {}) {
  const p = cur();
  if (!p || next === p) return;
  if (keepUndo) (state.undo.push(p), state.undo.length > 30 && state.undo.shift());
  next = P.cleanProgram({ ...next, updated: later(next.updated) });
  state.mine = next.updated;
  state.last = drawn(next);
  state.list = state.list.map((x) => (x.id === p.id ? next : x));
  save();
}

/* How each skill has gone in the last two weeks of the practice log. */
function readPractice() {
  const by = new Map();
  let log;
  try {
    log = cleanLog(JSON.parse(localStorage.getItem(PRACTICE) || "null"));
  } catch {
    return by;
  }
  const today = todayISO();
  for (const s of log.sessions) {
    if (daysBetween(s.date, today) > 14) continue;
    for (const e of s.entries) {
      const st = by.get(e.skillId) || { landed: 0, tries: 0, stars: 0 };
      if (e.tries) (st.landed += e.tries.landed, st.tries += totalTries(e.tries));
      if (e.stars) st.stars = e.stars;
      by.set(e.skillId, st);
    }
  }
  return by;
}
function practiceLine(skillId) {
  const st = skillId && state.practice.get(skillId);
  if (!st) return null;
  if (st.tries) {
    const share = st.landed / st.tries;
    return { dot: share >= 0.7 ? "good" : share >= 0.4 ? "mid" : "", words: `Landed ${st.landed} of ${st.tries} in two weeks` };
  }
  return { dot: st.stars >= 4 ? "good" : st.stars >= 2 ? "mid" : "", words: st.stars ? `Rated ${st.stars} of 5 stars lately` : "Practiced lately" };
}

/* ---------- the address: #p=<id>&v=<view> ---------- */

function readHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  const id = q.get("p");
  state.cur = id && state.list.some((p) => p.id === id) ? id : null;
  const v = q.get("v");
  state.view = ["rink", "timeline", "watch", "journal"].includes(v) ? v : "rink";
}
/* What belongs to the view being left. Undo's steps are one program's, so they never follow to another. */
function leave() {
  stop();
  state.placing = null, state.sel = null, state.undo = [], state.full = false, state.sec = 0, state.note = "";
}
function go(id, view = "rink") {
  leave();
  const h = id ? `#p=${encodeURIComponent(id)}${view !== "rink" ? `&v=${view}` : ""}` : "";
  if (location.hash !== h) history.pushState(null, "", h || location.pathname);
  readHash();
  render();
  scrollTo(0, 0);
}

/* ---------- drawing the rink ---------- */

const NUMS = (els) => new Map(els.map((e, i) => [e.id, i + 1]));
const tClass = (e) => `t-${P.typeOf(e.type).id}`;

function rinkSvg(p, { cls = "pg-rink", watch = false, mini = false, label = "" } = {}) {
  const els = P.ordered(p), nums = NUMS(els);
  const d = P.smoothD(p.path);
  const marks = mini ? "" : P.arrows(p.path).map((a) => {
    const deg = (a.angle * 180) / Math.PI;
    return `<path class="pg-arrow" d="M-2.6,-2.2 L2.6,0 L-2.6,2.2 z" transform="translate(${a.x.toFixed(1)},${a.y.toFixed(1)}) rotate(${deg.toFixed(0)})"/>`;
  }).join("");
  const start = p.path.length && !mini ? `<circle class="pg-start" cx="${p.path[0][0]}" cy="${p.path[0][1]}" r="2.6"/>` : "";
  const editing = !mini && !watch && state.tool === "move" && !state.placing;
  const handles = editing ? p.path.map((q, i) => `<circle class="pg-handle" data-pt="${i}" cx="${q[0]}" cy="${q[1]}" r="2.4"/>`).join("") : "";
  const endRing = !mini && !watch && state.tool === "draw" && p.path.length ? `<circle class="pg-endring" cx="${p.path[p.path.length - 1][0]}" cy="${p.path[p.path.length - 1][1]}" r="${P.NEAR}"/>` : "";
  const dots = mini ? els.filter((e) => e.x !== null).map((e) => `<circle class="pg-spot ${tClass(e)}" cx="${e.x}" cy="${e.y}" r="4.6"/>`).join("") : watch ? "" : els.filter((e) => e.x !== null).map((e) =>
    `<g class="pg-dot${state.sel === e.id ? " pg-sel" : ""}" data-el="${e.id}"><circle class="${tClass(e)}" cx="${e.x}" cy="${e.y}" r="5.5"/><text x="${e.x}" y="${e.y + 2.2}">${nums.get(e.id)}</text></g>`).join("");
  const name = label || (p.path.length ? `The rink with ${p.name}'s path and ${els.filter((e) => e.x !== null).length} elements placed` : "The rink, with no path drawn yet");
  return raw(`<svg class="${cls}" viewBox="0 0 ${P.W} ${P.H}" role="img" aria-label="${String(html`${name}`)}">
    <rect class="pg-ice" x="2" y="2" width="196" height="96" rx="26"/>
    <line class="pg-red" x1="100" y1="3" x2="100" y2="97"/><line class="pg-blue" x1="68" y1="3" x2="68" y2="97"/><line class="pg-blue" x1="132" y1="3" x2="132" y2="97"/>
    <circle class="pg-blue" cx="100" cy="50" r="11"/>
    ${mini ? "" : `<text class="pg-judges" x="100" y="94" text-anchor="middle">JUDGES</text>`}
    ${d ? `<path class="pg-path${watch ? " pg-faint" : ""}" d="${d}"/>` : ""}
    ${watch ? `<path class="pg-trail" id="pg-trail" d=""/>` : ""}
    ${marks}${start}${endRing}${handles}${dots}
    ${watch ? `<g class="pg-skater" id="pg-skater"><circle class="pg-ring" r="6"/><path class="pg-body" d="M-3,4.2 L0,-0.6 L3,4.2 z"/><circle class="pg-head" cy="-2.2" r="2.2"/></g>` : ""}
  </svg>`);
}

/* Keep a drag going when the finger leaves the rink. */
function capture(svg, ev) {
  try {
    svg.setPointerCapture(ev.pointerId);
  } catch {
    /* no such pointer: nothing to hold */
  }
}

/* Let go of the finger before the rink is drawn again, and draw it just after the touch ends.
   Safari on iPhone drops the next tap anywhere on the page if the element holding the finger
   is replaced while it still holds it. */
function letGo(svg, ev) {
  try {
    if (svg.hasPointerCapture?.(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
  } catch {
    /* already let go */
  }
}
const renderSoon = () => setTimeout(render, 0);

function toRink(svg, ev) {
  const pt = svg.createSVGPoint();
  pt.x = ev.clientX, pt.y = ev.clientY;
  const m = svg.getScreenCTM();
  if (!m) return null;
  const r = pt.matrixTransform(m.inverse());
  return [Math.max(0, Math.min(P.W, r.x)), Math.max(0, Math.min(P.H, r.y))];
}

/* ---------- pages ---------- */

function setHeader(p) {
  const n = state.list.length, soon = state.list.map((x) => ({ x, line: eventLine(x) })).filter((x) => x.line && x.x.eventDate).sort((a, b) => a.x.eventDate.localeCompare(b.x.eventDate))[0];
  $("pg-title").textContent = p ? p.name : "Programs";
  $("pg-title").dataset.long = (p?.name || "").length > 24;
  $("pg-back").hidden = !p;
  $("pg-big").hidden = Boolean(p) || !n;
  $("pg-n").textContent = String(n);
  $("pg-sub").textContent = soon ? soon.line : n === 1 ? "program" : "programs";
  $("pg-what").textContent = p ? [eventLine(p) ? "" : P.kindName(p.kind), P.fmtTime(p.lengthSec), eventLine(p)].filter(Boolean).join(" · ") : "";
  $("pg-views").hidden = !p;
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === state.view)));
  document.title = p ? `Skate Lodge: ${p.name}` : "Skate Lodge: programs";
}

function render() {
  const p = cur();
  setHeader(p);
  main.className = p ? `pg pg-v-${state.view}` : "pg";
  if (!p) return renderList();
  if (state.view === "timeline") renderTimeline(p);
  else if (state.view === "watch") renderWatch(p);
  else if (state.view === "journal") renderJournal(p);
  else renderRink(p);
  renderFull();
}

function eventLine(p) {
  if (!p.eventDate) return p.event ? p.event : "";
  const days = daysBetween(todayISO(), p.eventDate);
  if (days < 0) return "";
  const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return `${p.event || "Event"} ${when}`;
}

function renderList() {
  const progs = [...state.list].sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
  const card = (p) => html`<button type="button" class="pgm" data-act="open" data-id="${p.id}">
      ${rinkSvg(p, { cls: "pg-mini", mini: true, label: p.path.length ? `${p.name}'s path` : `${p.name}, with no path drawn yet` })}
      <span class="pgm-name"><b>${p.name}</b><span>${P.fmtTime(p.lengthSec)}</span></span>
    </button>`;
  const full = state.list.length >= P.LIMITS.programs;
  main.innerHTML = String(html`
    ${state.msg ? html`<p class="note warn">${state.msg}</p>` : ""}
    ${progs.length ? html`<div class="pgms">${progs.map(card)}</div>` : html`<div class="pgm pgm--none">
      ${rinkSvg(P.cleanProgram({ id: "none", name: "Yours", kind: "free", lengthSec: 100, path: SAMPLE, elements: [] }) || { name: "", path: [], elements: [] }, { cls: "pg-mini", mini: true, label: "An empty rink, waiting for your path" })}
      <span class="pgm-name"><b>Draw your first one</b></span></div>`}
    ${full ? html`<p class="note">That's ${P.LIMITS.programs}, as many as this device keeps. Delete one to start another.</p>` : html`<button type="button" class="btn pg-new" data-act="new">${ic("plus")}New program</button>`}`);
}
/* A faint curve on the empty rink, only to show what goes there. */
const SAMPLE = [[30, 70], [42, 36], [66, 24], [90, 40], [106, 64], [134, 78], [160, 66], [170, 40], [150, 24], [122, 32]];

/* New program: what kind, its name and its length, then the rink. */
function openNew() {
  const d = sheet("pg-new", "h-new"), t = state.draft;
  d.innerHTML = String(html`<div class="sg">
    <h2 id="h-new" tabindex="-1" autofocus>New program</h2>
    <div class="pg-kinds" role="group" aria-label="What kind of program">${P.KINDS.map((k) => html`<button type="button" class="chip" data-act="kind" data-id="${k.id}" aria-pressed="${t.kind === k.id}">${k.name}</button>`)}</div>
    <div class="pg-row2">
      <label class="field"><span>Name</span><input id="new-name" maxlength="${P.LIMITS.name}" placeholder="${P.kindName(t.kind)}" value="${t.name}" autocomplete="off"></label>
      <label class="field"><span>Length</span><input id="new-len" inputmode="numeric" value="${t.length}" aria-describedby="new-len-note" autocomplete="off"></label>
    </div>
    <p class="note" id="new-len-note">Minutes and seconds, as your event or coach asks.</p>
    <p class="note warn" id="new-err" role="alert" hidden></p>
    <button type="button" class="btn" data-act="create">Start drawing</button>
  </div>`);
  if (!d.open) d.showModal();
}
/* What's typed so far, kept while a kind is picked. */
const keepDraft = () => Object.assign(state.draft, { name: $("new-name")?.value ?? "", length: $("new-len")?.value ?? "1:40" });

function elementRows(p, { withBase = true } = {}) {
  const els = P.ordered(p);
  if (!els.length) return html`<button type="button" class="lk-card lk-ln" data-act="add"><span class="jelly jelly--s" data-c="coach" aria-hidden="true">${ic("plus")}</span><span class="lk-words"><b>Add your first element</b><small>A jump, a spin or steps</small></span></button>`;
  return html`<div class="lk-card pg-els">${els.map((e, i) => {
    const pl = practiceLine(e.skillId);
    const where = e.x === null ? "Not on the rink yet" : "";
    return html`<button type="button" class="pg-el" data-act="edit" data-id="${e.id}">
      <span class="pg-num ${tClass(e)}">${i + 1}</span>
      <span><b>${e.name}</b><small>${pl ? html`<span class="pg-rd ${pl.dot}"></span>${pl.words}` : where || P.typeOf(e.type).name}${pl && where ? ` · ${where}` : ""}</small></span>
      ${withBase ? html`<span class="pg-bv">${P.fmtBase(P.baseOf(e))}</span>` : ""}
    </button>`;
  })}</div>`;
}

function totalCard(p) {
  const t = P.baseTotal(p);
  if (!t.count) return "";
  return html`<div class="pg-total"><span>Base value<small>${t.matched === t.count ? "Every element has one" : `${t.matched} of ${t.count} elements have one`} · ISU ${P.SOV_SOURCE.season}</small></span><big>${t.total.toFixed(2)}</big></div>`;
}

function hint(p) {
  if (state.placing) {
    const e = p.elements.find((x) => x.id === state.placing);
    return e ? `Tap the rink where the ${e.name} goes.${p.path.length ? " It snaps to your path." : ""}` : "";
  }
  if (state.note) return state.note;
  if (state.tool === "draw") return p.path.length ? "Keep drawing from the ring, or draw over a part to change it." : "Draw your path with a finger, from where you start.";
  if (state.tool === "move") return p.path.length ? "Drag an element, or a small dot to bend your path." : "Drag an element to move it.";
  return "";
}

function renderRink(p) {
  main.innerHTML = String(html`
    ${state.msg ? html`<p class="note warn">${state.msg}</p>` : ""}
    ${noteCard(J.lastNote(state.pages, p.id), pageLink(p.id, J.lastNote(state.pages, p.id)?.day))}
    <div class="pg-rinkwrap pg-board">
      ${rinkSvg(p, { cls: `pg-rink${state.tool === "draw" || state.tool === "move" || state.placing ? " pg-touch" : ""}` })}
    </div>
    ${tools()}
    <p class="pg-hint" id="pg-hint" aria-live="polite">${hint(p)}</p>
    ${p.path.length && state.tool === "draw" && !state.placing ? html`<button type="button" class="pg-clear" data-act="clear-path">Clear the path</button>` : ""}
    <div class="pg-side">
      <h2 class="lk-h">The elements</h2>
      ${elementRows(p)}
      ${totalCard(p)}
      <button type="button" class="lk-card lk-ln" data-act="details"><span class="jelly jelly--s" data-c="quiet" aria-hidden="true">${ic("pen")}</span><span class="lk-words"><b>Name, length and event</b></span><span class="lk-end is-mute" aria-hidden="true">${ic("go")}</span></button>
    </div>`);
  wireRink(main.querySelector(".pg-rink"));
}

/* ---------- the journal (journal.js) ---------- */

const pageLink = (id, day) => (day ? `/journal#p=${encodeURIComponent(id)}${day !== todayISO() ? `&d=${day}` : ""}&from=programs` : "");

async function loadPages() {
  try {
    state.pages = await journalStore.all();
    state.pagesOk = true;
  } catch {
    state.pages = [];
    state.pagesOk = false;
  }
}

function renderJournal(p) {
  const pages = J.pagesOf(state.pages, p.id), note = J.lastNote(state.pages, p.id), els = P.ordered(p);
  const today = pages.some((x) => x.day === todayISO());
  main.innerHTML = String(html`
    ${state.pagesOk ? "" : html`<p class="note warn">This browser can't keep journal pages. In Safari, turn off Private Browsing and try again.</p>`}
    ${noteCard(note, pageLink(p.id, note?.day))}
    <a class="btn jn-go" href="${pageLink(p.id, todayISO())}">${ic("pen")}${today ? "Open today's page" : "Write today's page"}</a>
    ${pages.length ? html`
      <div class="jn-key" aria-hidden="true"><span><i class="k-good"></i>Good</span><span><i class="k-shaky"></i>Shaky</span><span><i class="k-not"></i>Not today</span></div>
      <div class="lk-card jn-list">${pages.map((x) => pageCard(p, x, pageLink(p.id, x.day)))}</div>
      ${els.length ? html`<h2 class="lk-h">How each element has gone</h2>
        <section class="lk-card jn-els" aria-label="How each element has gone">${els.map((e, i) => {
          const h = J.history(state.pages, p.id, e.id, 5);
          return html`<a class="lk-ln jn-elrow" href="/journal#p=${encodeURIComponent(p.id)}&el=${encodeURIComponent(e.id)}&from=programs">
            <span class="pg-num ${tClass(e)}">${i + 1}</span><b>${e.name}</b>
            <span class="jn-dots" aria-label="${h.days.length ? `Good on ${h.good} of the last ${h.days.length}` : "Not marked yet"}">${h.days.map((d) => html`<span class="jn-dot jn-${d.mark}"></span>`)}</span></a>`;
        })}</section>` : ""}`
    : html`<p class="lk-card pg-none">A face for the day, how each element went, and a few words. Only you read it.</p>`}`);
}

function tools() {
  const t = (act, id, name, words, { on = false, off = false } = {}) => html`<button type="button" class="pg-tool" data-act="${act}"${id ? raw(` data-id="${id}"`) : ""}${off ? raw(" disabled") : ""} aria-pressed="${on}">${ic(name)}<span>${words}</span></button>`;
  return html`<div class="pg-tools">
    ${t("tool", "draw", "pen", "Draw", { on: state.tool === "draw" && !state.placing })}
    ${t("add", "", "plus", "Element", { on: Boolean(state.placing), off: cur().elements.length >= P.LIMITS.elements })}
    ${t("tool", "move", "move", "Move", { on: state.tool === "move" && !state.placing })}
    ${t("undo", "", "undo", "Undo", { off: !state.undo.length })}
    ${t("full", "", "wide", "Full screen")}
  </div>`;
}

/* Drawing, placing and moving on the rink. */
function wireRink(svg) {
  if (!svg) return;
  let drawing = null, moving = null, bending = null;
  svg.addEventListener("pointerdown", (ev) => {
    const p = cur();
    const at = toRink(svg, ev);
    if (!p || !at) return;
    if (state.placing) {
      const id = state.placing;
      state.placing = null, state.tool = "move", state.sel = id;
      change(P.placeElement(p, id, at[0], at[1]));
      ev.preventDefault();
      renderSoon();
      return;
    }
    if (state.tool === "move") {
      /* A finger is wide: take the closest element, else the closest point of the path, within reach. */
      const reach = 12;
      const el = p.elements.filter((e) => e.x !== null).map((e) => ({ e, d: Math.hypot(e.x - at[0], e.y - at[1]) })).sort((a, b) => a.d - b.d)[0];
      if (el && el.d <= reach) {
        const g = svg.querySelector(`[data-el="${el.e.id}"]`);
        if (!g) return;
        moving = { id: el.e.id, g };
        state.sel = moving.id;
      } else {
        const pt = p.path.map((q, i) => ({ i, d: Math.hypot(q[0] - at[0], q[1] - at[1]) })).sort((a, b) => a.d - b.d)[0];
        if (!pt || pt.d > reach) return;
        bending = { i: pt.i, line: svg.querySelector(".pg-path"), dot: svg.querySelector(`[data-pt="${pt.i}"]`) };
        svg.querySelectorAll(".pg-arrow").forEach((n) => n.remove());
      }
      capture(svg, ev);
      ev.preventDefault();
      return;
    }
    if (state.tool === "draw") {
      drawing = { pts: [at], line: document.createElementNS("http://www.w3.org/2000/svg", "polyline") };
      /* The old path stays in sight while drawing: a stroke changes it, never wipes it. */
      drawing.line.setAttribute("class", "pg-stroke");
      svg.append(drawing.line);
      capture(svg, ev);
      ev.preventDefault();
    }
  });
  svg.addEventListener("pointermove", (ev) => {
    const at = drawing || moving || bending ? toRink(svg, ev) : null;
    if (!at) return;
    if (drawing) {
      const last = drawing.pts[drawing.pts.length - 1];
      if (Math.hypot(at[0] - last[0], at[1] - last[1]) < 1.2 || drawing.pts.length > 2000) return;
      drawing.pts.push(at);
      drawing.line.setAttribute("points", drawing.pts.map((q) => q.map((n) => n.toFixed(1)).join(",")).join(" "));
    } else if (moving) {
      moving.g.querySelector("circle").setAttribute("cx", at[0]), moving.g.querySelector("circle").setAttribute("cy", at[1]);
      moving.g.querySelector("text").setAttribute("x", at[0]), moving.g.querySelector("text").setAttribute("y", at[1] + 2.2);
      moving.at = at;
    } else if (bending) {
      bending.at = at;
      const p = cur();
      if (bending.line) bending.line.setAttribute("d", P.smoothD(P.movePoint(p.path, bending.i, at[0], at[1])));
      if (bending.dot) (bending.dot.setAttribute("cx", at[0]), bending.dot.setAttribute("cy", at[1]));
    }
  });
  const end = (ev) => {
    letGo(svg, ev);
    const p = cur();
    if (drawing && p) {
      if (drawing.pts.length >= 3) {
        const r = P.editPath(p.path, drawing.pts);
        if (r.path !== p.path) change({ ...p, path: r.path });
        state.note = {
          new: "",
          extend: "Added to the end of your path.",
          part: "Redrew that part of your path. The rest stayed as it was.",
          start: "Gave your path a new beginning.",
          ending: "Gave your path a new ending from there.",
          away: "Nothing changed: start on your path, or at the ring at its end, to change it.",
        }[r.how] || "";
      }
      drawing = null;
      renderSoon();
    } else if (moving && p) {
      if (moving.at) change(P.placeElement(p, moving.id, moving.at[0], moving.at[1]));
      moving = null;
      renderSoon();
    } else if (bending && p) {
      if (bending.at) change({ ...p, path: P.movePoint(p.path, bending.i, bending.at[0], bending.at[1]) });
      bending = null;
      renderSoon();
    }
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
}

/* ---------- full screen ---------- */

function renderFull() {
  let fs = $("pg-fs");
  const p = cur();
  /* While it's open everything behind it is inert, so VoiceOver and the Tab key stay in it; on Done or Escape the focus
     goes back to Full screen (the screen-reader pass, 2026-12-13). */
  const behind = () => [...document.body.children].filter((n) => n.id !== "pg-fs" && !["SCRIPT", "DIALOG"].includes(n.tagName));
  if (!state.full || !p || state.view !== "rink") {
    if (fs) {
      fs.remove();
      behind().forEach((n) => (n.inert = false));
      document.querySelector("[data-act=full]")?.focus({ preventScroll: true });
    }
    document.documentElement.style.overflow = "";
    return;
  }
  const opening = !fs;
  if (opening) {
    fs = document.createElement("div");
    fs.id = "pg-fs";
    fs.className = "pg-fs";
    fs.setAttribute("role", "dialog");
    fs.setAttribute("aria-modal", "true");
    fs.setAttribute("aria-label", `${p.name}, full screen`);
    fs.addEventListener("click", onClick);
    /* The hint's line stays the same one while its words change, so a screen reader says each new hint. */
    fs.innerHTML = String(html`<div class="pg-fs-bar"></div><div class="pg-fs-main"></div><p class="pg-turn" role="status"></p>`);
    document.body.append(fs);
    behind().forEach((n) => (n.inert = true));
  }
  document.documentElement.style.overflow = "hidden";
  const els = P.ordered(p), bar = fs.querySelector(".pg-fs-bar"), turn = fs.querySelector(".pg-turn");
  /* The button in use is drawn again too: the focus stays on it. */
  const held = bar.contains(document.activeElement) ? document.activeElement.dataset : null;
  bar.innerHTML = String(html`<span class="grow">${p.name}</span>
      <button type="button" class="pg-tool" data-act="tool" data-id="draw" aria-pressed="${state.tool === "draw" && !state.placing}">${ic("pen")}<span>Draw</span></button>
      <button type="button" class="pg-tool" data-act="add" aria-pressed="${Boolean(state.placing)}">${ic("plus")}<span>Element</span></button>
      <button type="button" class="pg-tool" data-act="tool" data-id="move" aria-pressed="${state.tool === "move" && !state.placing}">${ic("move")}<span>Move</span></button>
      <button type="button" class="pg-tool" data-act="undo"${state.undo.length ? "" : " disabled"}>${ic("undo")}<span>Undo</span></button>
      <button type="button" class="btn btn--small" data-act="unfull">Done</button>`);
  fs.querySelector(".pg-fs-main").innerHTML = String(html`<div class="pg-fs-list">${els.map((e, i) => html`<div><span class="pg-num ${tClass(e)}">${i + 1}</span>${e.name}</div>`)}</div>
      ${rinkSvg(p, { cls: "pg-rink pg-touch" })}`);
  const words = hint(p) || (isWide() ? "" : "Turn your phone sideways for the biggest rink.");
  if (turn.textContent !== words) turn.textContent = words;
  wireRink(fs.querySelector(".pg-rink"));
  if (opening) {
    fs.querySelector("[data-act=unfull]").focus({ preventScroll: true });
  } else if (held) {
    const same = [...bar.querySelectorAll("button")].find((b) => b.dataset.act === held.act && b.dataset.id === held.id);
    (same && !same.disabled ? same : bar.querySelector("button")).focus({ preventScroll: true });
  }
}

/* ---------- the timeline ---------- */

const TL = { w: 340, left: 10, right: 330, wave: [22, 62], jumps: 84, others: 120, h: 160 };
const xOf = (p, sec) => TL.left + (sec / p.lengthSec) * (TL.right - TL.left);

function timelineSvg(p) {
  const nums = NUMS(P.ordered(p));
  const warn = new Set(P.overlaps(p).flatMap((o) => [o.first.id, o.second.id]).concat(P.pastEnd(p).map((e) => e.id)));
  const step = p.lengthSec > 240 ? 60 : 30;
  let ruler = "";
  for (let s = 0; s <= p.lengthSec; s += step) ruler += `<text class="pg-ruler" x="${xOf(p, s).toFixed(1)}" y="14" text-anchor="${s === 0 ? "start" : "middle"}">${P.fmtTime(s)}</text>`;
  const n = p.peaks.length, bw = n ? (TL.right - TL.left) / n : 0, mid = (TL.wave[0] + TL.wave[1]) / 2, half = (TL.wave[1] - TL.wave[0]) / 2;
  const wave = n ? p.peaks.map((v, i) => { const h = Math.max(1, v * half * 2); return `<rect class="pg-wave" x="${(TL.left + i * bw).toFixed(2)}" y="${(mid - h / 2).toFixed(1)}" width="${Math.max(0.6, bw - 0.4).toFixed(2)}" height="${h.toFixed(1)}" rx="0.6"/>`; }).join("")
    : `<text class="pg-lane" x="${(TL.left + TL.right) / 2}" y="${mid + 3}" text-anchor="middle">Your music's shape shows here</text>`;
  const moms = p.moments.map((m) => `<g class="pg-mom"><line x1="${xOf(p, m.at).toFixed(1)}" x2="${xOf(p, m.at).toFixed(1)}" y1="18" y2="${TL.h - 4}"/><text x="${(xOf(p, m.at) + 3).toFixed(1)}" y="${TL.h - 6}">${String(html`${m.text}`)}</text></g>`).join("");
  const blocks = p.elements.map((e) => {
    const t = P.timeOf(p, e);
    if (t.at === null) return "";
    const x = xOf(p, t.at), w = Math.max(14, xOf(p, t.at + e.dur) - x), y = e.type === "jump" ? TL.jumps : TL.others;
    const label = w > 46 && e.type === "steps" ? `${nums.get(e.id)} Steps` : String(nums.get(e.id));
    return `<g class="pg-blk${t.suggested ? " pg-sug" : ""}${warn.has(e.id) ? " pg-warn" : ""}" data-blk="${e.id}" role="button" tabindex="-1" aria-label="${String(html`${e.name}`)} at ${P.fmtTime(t.at)}"><rect class="${tClass(e)}" x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="24" rx="6"/><text x="${(x + w / 2).toFixed(1)}" y="${y + 15.5}">${label}</text></g>`;
  }).join("");
  return raw(`<svg class="pg-tl" id="pg-tl" viewBox="0 0 ${TL.w} ${TL.h}" role="img" aria-label="Timeline of ${String(html`${p.name}`)}, ${P.fmtTime(p.lengthSec)} long">
    ${ruler}${wave}
    <text class="pg-lane" x="${TL.left}" y="${TL.jumps - 4}">JUMPS</text>
    <text class="pg-lane" x="${TL.left}" y="${TL.others - 4}">SPINS, STEPS AND MOVES</text>
    ${moms}${blocks}
  </svg>`);
}

function renderTimeline(p) {
  const ov = P.overlaps(p), past = P.pastEnd(p);
  const els = P.ordered(p);
  main.innerHTML = String(html`
    ${state.msg ? html`<p class="note warn">${state.msg}</p>` : ""}
    ${timelineSvg(p)}
    <p class="note pg-says">Drag an element to its time. Faint ones are a guess from your path.</p>
    ${ov.map((o) => html`<div class="pg-warnbox">${o.first.name} runs ${o.by} ${o.by === 1 ? "second" : "seconds"} into the ${o.second.name}.<button type="button" class="btn btn--small" data-act="fix" data-id="${o.second.id}" data-at="${o.freeAt}">Move the ${o.second.name} to ${P.fmtTime(o.freeAt)}</button></div>`)}
    ${past.map((e) => html`<div class="pg-warnbox">The ${e.name} ends after the music does (${P.fmtTime(p.lengthSec)}).</div>`)}
    <section aria-labelledby="h-times">
      <h2 class="lk-h" id="h-times">Times</h2>
      <div class="lk-card pg-els">${els.length ? els.map((e, i) => { const t = P.timeOf(p, e); return html`<label class="pg-trow"><span class="pg-num ${tClass(e)}">${i + 1}</span><span>${e.name}</span><input class="pg-time" data-time="${e.id}" inputmode="numeric" value="${e.at === null ? "" : P.fmtTime(e.at)}" placeholder="${t.at === null ? "m:ss" : `~${P.fmtTime(t.at)}`}" aria-label="${e.name} starts at (minutes:seconds)"></label>`; }) : html`<p class="note">Add elements on the rink first.</p>`}</div>
    </section>
    <section aria-labelledby="h-music">
      <h2 class="lk-h" id="h-music">Your music</h2>
      <div class="lk-card">
        <a class="lk-ln" href="/music#p=${encodeURIComponent(p.id)}"><span class="jelly jelly--s" data-c="music" aria-hidden="true">${ic("note")}</span><span class="lk-words"><b>Open the music room</b><small>Tap each element as your music plays, and the times land here</small></span><span class="lk-end is-mute" aria-hidden="true">${ic("go")}</span></a>
        <label class="lk-ln pg-file"><input type="file" id="pg-music" accept="audio/*,.mp3,.m4a,.wav,.aif,.aiff,.aac" class="sr"><span class="jelly jelly--s" data-c="ice" aria-hidden="true">${ic("plus")}</span><span class="lk-words"><b>${p.peaks.length ? "Use another file" : "Choose my music"}</b><small>${p.music.file ? p.music.file.name : "It stays on this device and is never sent"}</small></span></label>
      </div>
      <p class="note pg-says" id="pg-music-msg" aria-live="polite"></p>
    </section>
    <section aria-labelledby="h-moments">
      <h2 class="lk-h" id="h-moments">Music moments</h2>
      <div class="lk-card pg-moms">
        ${p.moments.map((m) => html`<div class="pg-mrow"><b>${P.fmtTime(m.at)}</b><span>${m.text}</span><button type="button" class="pg-x" data-act="unmoment" data-id="${m.id}" aria-label="Remove ${m.text}">×</button></div>`)}
        <div class="pg-add2"><input id="mom-at" inputmode="numeric" placeholder="0:45" aria-label="Moment time (minutes:seconds)"><input id="mom-text" maxlength="30" placeholder="Drums come in" aria-label="What happens there"><button type="button" class="lk-pill" data-act="moment">Add</button></div>
        <p class="note warn" id="mom-err" role="alert" hidden></p>
      </div>
    </section>`);
  wireTimeline($("pg-tl"));
}

function wireTimeline(svg) {
  if (!svg) return;
  let drag = null;
  svg.addEventListener("pointerdown", (ev) => {
    const g = ev.target.closest("[data-blk]");
    const p = cur();
    if (!g || !p) return;
    const at = toTl(svg, ev);
    const e = p.elements.find((x) => x.id === g.dataset.blk);
    drag = { g, e, x0: at, at0: P.timeOf(p, e).at, at: null };
    capture(svg, ev);
    ev.preventDefault();
  });
  svg.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const p = cur(), x = toTl(svg, ev);
    const sec = Math.max(0, Math.min(p.lengthSec - 1, Math.round(drag.at0 + ((x - drag.x0) / (TL.right - TL.left)) * p.lengthSec)));
    drag.at = sec;
    drag.g.setAttribute("transform", `translate(${(xOf(p, sec) - xOf(p, drag.at0)).toFixed(1)},0)`);
  });
  const end = (ev) => {
    if (!drag) return;
    letGo(svg, ev);
    const p = cur();
    if (drag.at !== null && drag.at !== drag.at0) change(P.updateElement(p, drag.e.id, { at: drag.at }));
    else if (drag.at === null) {
      const id = drag.e.id;
      drag = null;
      return setTimeout(() => openEdit(id), 0);
    }
    drag = null;
    renderSoon();
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
}
const toTl = (svg, ev) => {
  const pt = svg.createSVGPoint();
  pt.x = ev.clientX, pt.y = ev.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse()).x;
};

async function drawMusic(file) {
  const out = $("pg-music-msg");
  const p = cur();
  if (!file || !p) return;
  const problem = fileProblem(file);
  if (problem) return (out.textContent = problem);
  out.textContent = "Reading your music…";
  try {
    const { problem: unread, sec, peaks } = await readMusic(file);
    if (unread) return (out.textContent = unread);
    if (!peaks) throw new Error("not read");
    const len = Math.round(sec);
    try {
      await putMusic(p.id, file, sec);
      if (song.id === p.id) dropSong();
    } catch {
      return (out.textContent = "This device is out of room for that file. Free some space and try again.");
    }
    /* The program the music was chosen for, as it is now: the skater may have opened another one while the music was
       read, and that one was replaced by this one (sweep, 2026-12-13). */
    catchUp();
    const now = state.list.find((x) => x.id === p.id);
    if (!now) return;
    const next = { ...now, peaks, music: { ...now.music, file: { name: fileName(file.name), sec: len } } };
    if (len >= P.LIMITS.lengthMin && len <= P.LIMITS.lengthMax && Math.abs(len - now.lengthSec) > 1) next.lengthSec = len;
    if (state.cur !== p.id) {
      state.list = state.list.map((x) => (x.id === p.id ? P.cleanProgram({ ...next, updated: later(next.updated) }) : x));
      return save();
    }
    change(next);
    render();
    const msg = $("pg-music-msg");
    if (msg) msg.textContent = next.lengthSec !== now.lengthSec ? `Drawn. Your music is ${P.fmtTime(len)}, so the program's length is now ${P.fmtTime(len)}.` : "Drawn.";
  } catch {
    out.textContent = "This device couldn't read that file as music. Try an MP3, M4A or WAV.";
  }
}

/* ---------- watch ---------- */

let timer = null, last = 0;
function stop() {
  state.playing = false;
  if (timer) cancelAnimationFrame(timer), (timer = null);
  song.audio?.pause();
}

/* The program's music from the music room, so the skater skates along with it. Kept on this phone only. */
const song = { id: null, audio: null, url: "" };
async function prepSong(p) {
  if (song.id === p.id) return song.audio;
  dropSong();
  song.id = p.id;
  try {
    const rec = await getMusic(p.id);
    if (!rec || song.id !== p.id) return null;
    song.url = URL.createObjectURL(rec.blob);
    song.audio = new Audio(song.url);
    song.audio.preload = "auto";
  } catch {
    song.audio = null;
  }
  return song.audio;
}
function dropSong() {
  song.audio?.pause();
  if (song.url) URL.revokeObjectURL(song.url);
  Object.assign(song, { id: null, audio: null, url: "" });
}
function renderWatch(p) {
  if (p.path.length < 2) {
    main.innerHTML = String(html`<p class="lk-card pg-none">Draw your path first, then watch your skater skate it.</p>
      <button type="button" class="btn pg-new" data-act="view" data-id="rink">Go to the rink</button>`);
    return;
  }
  main.innerHTML = String(html`
    <div class="pg-rinkwrap pg-board">${rinkSvg(p, { watch: true, label: `Your skater skating ${p.name}` })}</div>
    <p class="pg-pop" id="pg-pop" aria-live="polite"></p>
    <div class="pg-scrub">
      <button type="button" class="btn pg-play" data-act="play" aria-label="${state.playing ? "Pause" : "Play"}">${ic(state.playing ? "pause" : "play")}</button>
      <input type="range" id="pg-scrub" min="0" max="${p.lengthSec}" step="1" value="${Math.round(state.sec)}" aria-label="Where in the program">
      <span id="pg-clock">${P.fmtTime(state.sec)} / ${P.fmtTime(p.lengthSec)}</span>
    </div>
    <div class="lk-card pg-els" id="pg-ups"></div>
    <p class="note pg-says">${still() ? "Your device asks for less motion, so your skater steps from element to element." : ""} <span id="pg-song">${song.id === p.id && song.audio ? "It plays your music from the music room." : ""}</span></p>`);
  paintWatch();
  prepSong(p).then((a) => {
    const n = $("pg-song");
    if (!n || state.cur !== p.id) return;
    n.innerHTML = String(a ? html`It plays your music from the music room.` : html`Add your music in <a href="/music#p=${encodeURIComponent(p.id)}">the music room</a> and your skater skates to it.`);
  });
}

function paintWatch() {
  const p = cur();
  if (!p || state.view !== "watch" || p.path.length < 2) return;
  let w = P.watchAt(p, state.sec);
  /* With less motion asked for, the skater waits at each element's place instead of gliding between them. */
  if (still()) {
    const done = P.ordered(p).filter((e) => e.x !== null && P.timeOf(p, e).at !== null && P.timeOf(p, e).at <= state.sec);
    const lastEl = done[done.length - 1];
    const a = lastEl ? P.alongOf(p, lastEl) : 0;
    const at = P.pointAt(p.path, a ?? 0);
    w = { ...w, ...at, share: a ?? 0 };
  }
  const sk = $("pg-skater");
  if (sk && w) sk.setAttribute("transform", `translate(${w.x.toFixed(2)},${w.y.toFixed(2)})`);
  const trail = $("pg-trail");
  if (trail && w) {
    const pts = [];
    for (let s = 0; s <= w.share; s += 0.01) { const q = P.pointAt(p.path, s); pts.push([q.x, q.y]); }
    pts.push([w.x, w.y]);
    trail.setAttribute("d", P.smoothD(pts));
  }
  const nums = NUMS(P.ordered(p));
  const pop = $("pg-pop");
  const words = w && w.now ? `${nums.get(w.now.id)} · ${w.now.name}` : "";
  if (pop && pop.textContent !== words) pop.textContent = words;
  const clock = $("pg-clock");
  if (clock) clock.textContent = `${P.fmtTime(state.sec)} / ${P.fmtTime(p.lengthSec)}`;
  const scrub = $("pg-scrub");
  if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(state.sec));
  const ups = $("pg-ups");
  if (ups) {
    const timed = P.ordered(p).map((e) => ({ e, at: P.timeOf(p, e).at })).filter((x) => x.at !== null);
    let i = timed.findIndex((x) => x.at + x.e.dur > state.sec);
    if (i < 0) i = timed.length - 1;
    const show = timed.slice(Math.max(0, i - 1), Math.max(0, i - 1) + 3);
    const key = show.map((x) => x.e.id).join() + (w?.now?.id || "");
    if (ups.dataset.key !== key) {
      ups.dataset.key = key;
      ups.innerHTML = show.length ? String(html`${show.map((x) => html`<div class="pg-up${w?.now?.id === x.e.id ? " pg-now" : ""}"><span class="pg-num ${tClass(x.e)}">${nums.get(x.e.id)}</span><span>${x.e.name}${w?.now?.id === x.e.id ? " · now" : ""}</span><span class="pg-when">${P.fmtTime(x.at)}</span></div>`)}`)
        : String(html`<p class="note">Place elements on your path, or give them times, and they show here as they come.</p>`);
    }
  }
}

function play() {
  const p = cur();
  if (!p) return;
  if (state.playing) return stop(), render();
  if (state.sec >= p.lengthSec) state.sec = 0;
  state.playing = true;
  last = performance.now();
  /* With music, the music keeps the time; it starts from this tap, as iPhones ask. */
  const a = song.id === p.id ? song.audio : null;
  if (a) {
    a.currentTime = state.sec;
    a.play().catch(() => {});
  }
  const tick = (now) => {
    if (!state.playing) return;
    state.sec = Math.min(p.lengthSec, a && !a.paused ? a.currentTime : state.sec + (now - last) / 1000);
    last = now;
    paintWatch();
    if (state.sec >= p.lengthSec) return stop(), render();
    timer = requestAnimationFrame(tick);
  };
  timer = requestAnimationFrame(tick);
  const b = main.querySelector("[data-act=play]");
  if (b) (b.replaceChildren(playIcon(true)), b.setAttribute("aria-label", "Pause"));
}

/* ---------- sheets ---------- */

/* The sheets this page makes, each the first time it opens. */
export const SHEETS = [{ id: "pg-new" }, { id: "pg-add" }, { id: "pg-edit" }, { id: "pg-det" }];

function sheet(id, label) {
  let d = $(id);
  if (!d) {
    d = document.createElement("dialog");
    d.id = id;
    d.className = "sg-dlg";
    d.setAttribute("aria-labelledby", label);
    d.addEventListener("click", onClick);
    d.addEventListener("click", (e) => e.target === d && d.close());
    document.body.append(d);
  }
  return d;
}

async function openAdd() {
  if (!state.skills) {
    try {
      state.skills = await loadSkills();
    } catch {
      state.skills = { skills: new Map(), levels: [] };
    }
  }
  renderAdd();
  const d = sheet("pg-add", "pg-add-h");
  if (!d.open) d.showModal();
  $("pg-q")?.focus({ preventScroll: true });
}

function renderAdd() {
  const d = sheet("pg-add", "pg-add-h");
  const { type, q } = state.pick;
  const words = q.trim().toLowerCase().replaceAll("-", " ");
  const match = (name) => !words || name.toLowerCase().replaceAll("-", " ").includes(words);
  const mine = P.elementsFirst([...(state.skills?.skills.values() || [])]
    .filter((s) => P.typeForCat(s.cat) === type && (s.cat === "jumps" || s.cat === "spins") && match(s.name)), state.practice);
  const isu = Object.entries(P.SOV).filter(([, v]) => v.type === type && match(v.name));
  const pickSkill = (s) => {
    const codes = P.SKILL_CODES[s.id] || [];
    const pl = practiceLine(s.id);
    return html`<button type="button" class="pg-pick" data-act="pick-skill" data-id="${s.id}"><b>${s.name}</b><small>${pl ? html`<span class="pg-rd ${pl.dot}"></span>${pl.words}` : s.level}</small><span class="pg-bv">${P.fmtBase(codes.length ? P.baseOf({ codes }) : null)}</span></button>`;
  };
  d.innerHTML = String(html`<div class="sg">
    <h2 id="pg-add-h">Add an element</h2>
    <p class="sg-sub">From your skills first. Then tap the rink where it goes.</p>
    <input class="pg-search" id="pg-q" type="search" placeholder="Search any jump, spin or step" value="${q}" aria-label="Search elements" autocomplete="off">
    <div class="pg-chips" role="group" aria-label="Kind of element">${P.TYPES.map((t) => html`<button type="button" class="chip" data-act="pick-type" data-id="${t.id}" aria-pressed="${type === t.id}">${t.id === "jump" ? "Jumps" : t.id === "spin" ? "Spins" : t.id === "steps" ? "Steps" : "Moves and poses"}</button>`)}</div>
    ${mine.length ? html`<h3 class="label">Your skills</h3><div class="pg-list">${mine.slice(0, 12).map(pickSkill)}</div>` : ""}
    ${isu.length ? html`<h3 class="label">ISU elements</h3><div class="pg-list">${isu.map(([c, v]) => html`<button type="button" class="pg-pick" data-act="pick-code" data-id="${c}"><b>${v.name}</b><small>${c}</small><span class="pg-bv">${P.fmtBase(v.base)}</span></button>`)}</div>` : ""}
    <h3 class="label">Or your own</h3>
    <div class="pg-own"><input id="pg-own" maxlength="${P.LIMITS.text}" placeholder="${type === "move" ? "Spiral, then a bow" : "Name it"}" aria-label="Your own element" autocomplete="off"><button type="button" class="btn btn--small" data-act="pick-own">Add</button></div>
    <p class="pg-src">Base values: the BASE column of ${P.SOV_SOURCE.label}. Anything without a plain match shows –, never a guess.</p>
    <button type="button" class="btn btn--plain" data-act="close">Cancel</button>
  </div>`);
  const qIn = $("pg-q");
  qIn?.addEventListener("input", () => {
    state.pick.q = qIn.value;
    const pos = qIn.selectionStart;
    renderAdd();
    const again = $("pg-q");
    again?.focus({ preventScroll: true });
    again?.setSelectionRange(pos, pos);
  });
}

function added(fields) {
  const p = cur();
  const next = P.addElement(p, fields, uid);
  if (next === p) return;
  change(next);
  state.placing = next.elements[next.elements.length - 1].id;
  $("pg-add")?.close();
  render();
}

function openEdit(id) {
  const p = cur();
  const e = p?.elements.find((x) => x.id === id);
  if (!e) return;
  state.sel = id;
  const d = sheet("pg-edit", "pg-edit-h");
  const canCombo = e.type === "jump" && e.codes.length && e.codes.length < P.LIMITS.codes && e.codes.every(P.isJumpCode);
  const singles = ["1T", "1S", "1Lo", "1F", "1Lz", "1A", "1Eu"];
  const pl = practiceLine(e.skillId);
  d.innerHTML = String(html`<div class="sg">
    <h2 id="pg-edit-h">${e.name}</h2>
    <p class="sg-sub">${P.typeOf(e.type).name}${e.codes.length ? ` · ${e.codes.join("+")} · base value ${P.fmtBase(P.baseOf(e))}` : " · no ISU base value"}</p>
    ${pl ? html`<p class="note"><span class="pg-rd ${pl.dot}"></span>${pl.words}</p>` : ""}
    <label class="field"><span>Name</span><input id="ed-name" maxlength="${P.LIMITS.text}" value="${e.name}" autocomplete="off"></label>
    <div class="pg-row2">
      <label class="field"><span>Starts at</span><input id="ed-at" inputmode="numeric" value="${e.at === null ? "" : P.fmtTime(e.at)}" placeholder="m:ss"></label>
      <label class="field"><span>Seconds long</span><input id="ed-dur" inputmode="numeric" value="${e.dur}"></label>
    </div>
    ${canCombo ? html`<h3 class="label">Make it a combination: add a jump after it</h3><div class="pg-chips">${singles.map((c) => html`<button type="button" class="chip" data-act="combo" data-id="${c}">+ ${P.SOV[c].name.replace(" (in a combination)", "")}</button>`)}</div>` : ""}
    <p class="note warn" id="ed-err" hidden></p>
    <button type="button" class="btn" data-act="ed-save" data-id="${e.id}">Save</button>
    <div class="cluster">
      <button type="button" class="btn btn--plain btn--small" data-act="ed-place" data-id="${e.id}">${e.x === null ? "Place it on the rink" : "Place it again on the rink"}</button>
      <button type="button" class="btn btn--plain btn--small pg-del" data-act="ed-del" data-id="${e.id}">Delete</button>
    </div>
  </div>`);
  if (!d.open) d.showModal();
}

function openDetails() {
  const p = cur();
  const d = sheet("pg-det", "pg-det-h");
  d.innerHTML = String(html`<div class="sg">
    <h2 id="pg-det-h">${p.name}</h2>
    <label class="field"><span>Name</span><input id="dt-name" maxlength="${P.LIMITS.name}" value="${p.name}" autocomplete="off"></label>
    <label class="field"><span>Kind</span><select id="dt-kind">${P.KINDS.map((k) => html`<option value="${k.id}"${k.id === p.kind ? raw(" selected") : ""}>${k.name}</option>`)}</select></label>
    <label class="field"><span>Length (minutes:seconds)</span><input id="dt-len" inputmode="numeric" value="${P.fmtTime(p.lengthSec)}"></label>
    <div class="pg-row2">
      <label class="field"><span>Event, if any</span><input id="dt-ev" maxlength="${P.LIMITS.name}" value="${p.event}" placeholder="Holiday showcase" autocomplete="off"></label>
      <label class="field"><span>Date</span><input id="dt-date" type="date" value="${p.eventDate}"></label>
    </div>
    <p class="note warn" id="dt-err" hidden></p>
    <button type="button" class="btn" data-act="dt-save">Save</button>
    <button type="button" class="btn btn--plain btn--small pg-del" data-act="dt-del">Delete this program</button>
  </div>`);
  if (!d.open) d.showModal();
}

const showErr = (id, words) => { const n = $(id); if (n) (n.textContent = words, (n.hidden = !words)); };

/* ---------- taps ---------- */

async function remove(p, opener) {
  if (!(await askFirst(opener, `Delete ${p.name}?`, "This can't be undone.", "Delete"))) return;
  state.list = state.list.filter((x) => x.id !== p.id);
  save();
  forgetProgram(p.id);
  dropMusic(p.id).catch(() => {});
  /* Its journal goes with it, here and (when the deletion reaches it) in the account. */
  journalStore.removeProgram(p.id).catch(() => {});
  state.pages = state.pages.filter((x) => x.program !== p.id);
  $("pg-det").close();
  go(null);
}

/* The taps that need no program open. */
const NO_PROGRAM = new Set(["open", "home", "view", "new", "kind", "create", "close"]);

function onClick(ev) {
  const b = ev.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act, id = b.dataset.id;
  const p = cur();
  /* Deleted on another device while it, or a sheet about it, was open here (2026-12-26): back to the list. */
  if (!p && !NO_PROGRAM.has(act)) {
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
    return go(null);
  }
  switch (act) {
    case "open": return go(id);
    case "home": return go(null);
    case "view": return go(state.cur, id);
    case "new": return openNew();
    case "kind": keepDraft(); state.draft.kind = id; return openNew();
    case "create": {
      const len = P.parseTime($("new-len").value);
      if (len === null || len < P.LIMITS.lengthMin) return showErr("new-err", `The length needs minutes and seconds, like 1:40, between 0:${P.LIMITS.lengthMin} and ${P.fmtTime(P.LIMITS.lengthMax)}.`);
      if (state.list.length >= P.LIMITS.programs) return;
      const np = P.newProgram({ name: $("new-name").value, kind: state.draft.kind, lengthSec: len }, uid);
      np.updated = new Date().toISOString();
      state.list = [...state.list, np];
      state.draft = { kind: "free", name: "", length: "1:40" };
      save();
      state.tool = "draw";
      $("pg-new")?.close();
      return go(np.id);
    }
    case "tool": state.tool = id, (state.placing = null), (state.note = ""); return render();
    case "clear-path": change({ ...p, path: [] }); state.note = "Path cleared. Undo brings it back."; return render();
    case "add": if (state.placing) return (state.placing = null, render()); return openAdd();
    case "undo": {
      const prev = state.undo.pop();
      /* Undoing is a change too: it gets this moment's time, or the account's newer copy would win it back. */
      if (prev && prev.id === p?.id) (state.mine = later(p.updated), state.list = state.list.map((x) => (x.id === p.id ? { ...prev, runs: p.runs, updated: state.mine } : x)), (state.last = drawn(state.list.find((x) => x.id === p.id))), save());
      state.placing = null, (state.note = "");
      return render();
    }
    case "full": state.full = true; return renderFull();
    case "unfull": state.full = false; return render();
    case "details": return openDetails();
    case "edit": return openEdit(id);
    case "close": return b.closest("dialog")?.close();
    case "pick-type": state.pick.type = id; return renderAdd();
    case "pick-skill": {
      const s = state.skills.skills.get(id);
      if (!s) return;
      return added({ name: s.name, type: P.typeForCat(s.cat), codes: P.SKILL_CODES[id] || [], skillId: s.id });
    }
    case "pick-code": return added({ type: P.SOV[id].type, codes: [id] });
    case "pick-own": {
      const name = $("pg-own").value.trim();
      if (!name) return $("pg-own").focus();
      return added({ name, type: state.pick.type });
    }
    case "combo": {
      const e = p.elements.find((x) => x.id === state.sel);
      if (!e) return;
      const codes = [...e.codes, id];
      /* What's typed in the sheet and not saved yet stays, and so does a name of the skater's own (2026-12-26). */
      const typed = $("ed-name")?.value.trim() || e.name, at = P.parseTime($("ed-at")?.value.trim() || ""), dur = Number($("ed-dur")?.value);
      change(P.updateElement(p, e.id, { codes, name: typed === P.codesName(e.codes) ? P.codesName(codes) : typed, ...(at !== null && at < p.lengthSec ? { at } : {}), ...(dur > 0 ? { dur } : {}) }));
      openEdit(e.id);
      return render();
    }
    case "ed-save": {
      const at = $("ed-at").value.trim() ? P.parseTime($("ed-at").value) : null;
      if ($("ed-at").value.trim() && (at === null || at >= p.lengthSec)) return showErr("ed-err", `The time needs minutes and seconds, like 0:45, before the end at ${P.fmtTime(p.lengthSec)}.`);
      const dur = Number($("ed-dur").value);
      change(P.updateElement(p, id, { name: $("ed-name").value.trim() || p.elements.find((x) => x.id === id)?.name, at, dur: Number.isFinite(dur) && dur > 0 ? dur : undefined }));
      $("pg-edit").close();
      return render();
    }
    case "ed-place": $("pg-edit").close(); state.placing = id; if (state.view !== "rink") return go(state.cur, "rink"); return render();
    case "ed-del": change(P.removeElement(p, id)); $("pg-edit").close(); state.sel = null; return render();
    case "dt-save": {
      const len = P.parseTime($("dt-len").value);
      if (len === null || len < P.LIMITS.lengthMin) return showErr("dt-err", `The length needs minutes and seconds, like 1:40, between 0:${P.LIMITS.lengthMin} and ${P.fmtTime(P.LIMITS.lengthMax)}.`);
      change({ ...p, name: $("dt-name").value, kind: $("dt-kind").value, lengthSec: len, event: $("dt-ev").value, eventDate: $("dt-date").value });
      $("pg-det").close();
      return render();
    }
    case "dt-del": return remove(p, b);
    case "fix": change(P.updateElement(p, id, { at: Number(b.dataset.at) })); return render();
    case "moment": {
      const at = P.parseTime($("mom-at").value), words = $("mom-text").value.trim();
      if (at === null || at > p.lengthSec) return showErr("mom-err", "The time needs minutes and seconds, like 0:45, within the music.");
      if (!words) return showErr("mom-err", "Say what happens there, like Drums come in.");
      change(P.addMoment(p, at, words, uid));
      return render();
    }
    case "unmoment": change(P.removeMoment(p, id)); return render();
    case "play": return play();
  }
}

keepFocus(main, $("pg-title"));
main.addEventListener("click", (ev) => {
  /* A tap on a dot in Move mode is a drag; anywhere else on the rink, the dot opens its element. */
  const dot = ev.target.closest?.("[data-el]");
  if (dot && state.tool !== "move" && !state.placing) return openEdit(dot.dataset.el);
  onClick(ev);
});
main.addEventListener("change", (ev) => {
  const t = ev.target;
  const p = cur();
  if (t.id === "pg-music") return drawMusic(t.files?.[0]);
  if (t.dataset.time && p) {
    const v = t.value.trim();
    const at = v ? P.parseTime(v) : null;
    main.querySelector(".pg-no")?.remove();
    /* The time kept comes back, and it says why: an emptied box looked as if the time was gone (2026-12-26). */
    if (v && (at === null || at >= p.lengthSec)) {
      const was = p.elements.find((e) => e.id === t.dataset.time)?.at ?? null, no = document.createElement("p");
      t.value = was === null ? "" : P.fmtTime(was);
      no.className = "note warn pg-no";
      no.setAttribute("role", "alert");
      no.textContent = `Type a time like 0:45, before the end at ${P.fmtTime(p.lengthSec)}.`;
      t.closest(".pg-trow").after(no);
      return;
    }
    change(P.updateElement(p, t.dataset.time, { at }));
    return render();
  }
});
main.addEventListener("input", (ev) => {
  if (ev.target.id === "pg-scrub") {
    state.sec = Number(ev.target.value);
    if (song.audio && song.id === state.cur) song.audio.currentTime = state.sec;
    paintWatch();
  }
});
document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => go(state.cur, b.dataset.view)));
$("pg-back").addEventListener("click", (ev) => (ev.preventDefault(), go(null)));
/* The browser's Back and Forward leave a view as go() does: Undo after Back put the last program over the one now open
   (sweep 3, 2026-12-23). */
addEventListener("popstate", () => (leave(), readHash(), render()));
addEventListener("keydown", (ev) => {
  /* Escape on a sheet closes the sheet only. */
  if (ev.key === "Escape" && state.full && !document.querySelector("dialog[open]")) (state.full = false, render());
});
/* Another tab changed the programs: read them again, unless a drag or draw is under way here. */
addEventListener("storage", (ev) => {
  if (ev.key !== KEY) return;
  state.list = load();
  if (!state.playing) dropSong(); // its music may be another file now: Watch reads it again
  readHash();
  render();
});
document.addEventListener("visibilitychange", () => document.hidden && state.playing && (stop(), render()));

state.list = load();
state.practice = readPractice();
readHash();
render();
/* The journal's pages are in the browser's own database, read a moment later. */
loadPages().then(() => !document.querySelector(".pg-stroke") && render());
/* Back to a page the browser kept as it was, from the journal or the music room: read the pages and programs again. */
addEventListener("pageshow", async (ev) => {
  if (!ev.persisted) return;
  state.list = load();
  if (!state.playing) dropSong();
  readHash();
  await loadPages();
  if (!document.querySelector(".pg-stroke")) render();
});
/* A finger on the rink or the timeline: drawing the page again would take what it's moving away. */
let holding = false;
document.addEventListener("pointerdown", (ev) => (holding = Boolean(ev.target.closest?.("main svg"))), true);
for (const up of ["pointerup", "pointercancel"]) document.addEventListener(up, () => (holding = false), true);
/* A stroke, music or a sheet is under way, or something is half typed. */
function midway() {
  const at = document.activeElement;
  return Boolean(state.playing || holding || document.querySelector("dialog[open], .pg-stroke") || $("mom-at")?.value || $("mom-text")?.value || (main.contains(at) && at.matches("input:not([type=range]), textarea, select")));
}
/* Drawn again once they're done. The list itself is already the new one, so nothing saved meanwhile puts the old one back. A
   program that's gone doesn't wait: there is nothing left to type into. */
let waiting = 0;
function drawWhenClear() {
  clearTimeout(waiting);
  if (midway() && (!state.cur || state.list.some((p) => p.id === state.cur))) return void (waiting = setTimeout(drawWhenClear, 1500));
  readHash();
  render();
}
/* Left open overnight: "tomorrow" for an event, today's journal page and the last two weeks move on. Not mid-stroke, while it
   plays, or over a sheet or something half typed. */
onNewDay(() => {
  if (midway()) return false;
  state.practice = readPractice();
  render();
});
/* Anything changed on another phone comes down; the page is drawn again only if something did, and not mid-stroke. */
autoSync({
  onChanged: async () => {
    state.list = load();
    await loadPages();
    drawWhenClear();
  },
});
