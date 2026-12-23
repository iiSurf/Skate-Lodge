/* The journal page (design/program-journal.html, approved by the owner 2026-12-12; the plan in LOG.md the same day).
   After skating a program: how it went (a face for the day, each element good, shaky or not today, and the day's
   run-throughs from the music room), then a diary page and a note to next time. Also one element over time, and the
   list of programs when none is chosen. Pages are saved on this phone as the skater taps and types
   (journal/store.js), and in the account when signed in (journal/sync.js). Written after skating, never on the ice. */

import { html, todayISO, keepFocus } from "./util.js";
import * as P from "./program/plan.js";
import * as J from "./journal/model.js";
import { journalStore as store } from "./journal/store.js";
import { face, dots, pageCard } from "./journal/look.js";
import { WORDS } from "./words.js";
import { autoSync, syncSoon, forgetPage } from "./account/auto.js";
import { cleanLog } from "./practice/log.js";

const KEY = "skatelodge.programs.v1";
/* The practice log's sessions, to tie a page to the session it was written for (0039). */
const practiceSessions = () => {
  try {
    return cleanLog(JSON.parse(localStorage.getItem("skatelodge.practice.v1") || "null")).sessions;
  } catch {
    return [];
  }
};
const $ = (id) => document.getElementById(id);
const main = $("main");
const enc = encodeURIComponent;

const state = {
  list: [], // the programs on this phone
  pages: [], // every journal page on this phone
  ok: true, // whether this phone's journal could be read
  cur: null, // the program's id
  day: todayISO(),
  view: "how", // how (step 1) or write (step 2)
  el: null, // an element, for one element over time
  from: "", // where the skater came from: music, programs or practice
  page: null, // the page being written
  more: false, // every element shown
  msg: "",
};

/* ---------- reading ---------- */

function load() {
  try {
    const t = localStorage.getItem(KEY);
    return P.cleanPrograms(t ? JSON.parse(t)?.programs : []);
  } catch {
    return [];
  }
}
async function loadPages() {
  try {
    state.pages = await store.all();
    state.ok = true;
  } catch {
    state.pages = [];
    state.ok = false;
  }
}
const cur = () => state.list.find((p) => p.id === state.cur) || null;
const stored = () => (state.page ? state.pages.find((x) => x.id === state.page.id) || null : null);
const NUMS = (p) => new Map(P.ordered(p).map((e, i) => [e.id, i + 1]));
const tClass = (e) => `t-${P.typeOf(e.type).id}`;

/* ---------- the address: #p=<id>&d=<day>&v=write&el=<element>&from=<music|programs|practice> ---------- */

function readHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  const id = q.get("p");
  state.cur = id && state.list.some((p) => p.id === id) ? id : null;
  const d = q.get("d");
  state.day = J.realDay(d) && d <= todayISO() ? d : todayISO();
  state.view = q.get("v") === "write" ? "write" : "how";
  const el = q.get("el");
  state.el = el && cur()?.elements.some((e) => e.id === el) ? el : null;
  const from = q.get("from");
  state.from = ["music", "programs", "practice"].includes(from) ? from : "";
  openPage();
}
/* The page for the program and day in the address: this phone's, or a new one. The one being written stays as it is
   when only the step changes. */
function openPage() {
  if (!state.cur) return (state.page = null);
  const id = J.pageId(state.cur, state.day);
  if (state.page?.id === id) return;
  const have = state.pages.find((x) => x.id === id);
  state.page = have ? { ...have } : J.cleanPage({ program: state.cur, day: state.day, updated: new Date().toISOString() });
  bases.set(id, state.page);
  state.more = false;
  state.msg = "";
}
function hashFor({ p = state.cur, d = state.day, v = "", el = "", from = state.from } = {}) {
  const q = new URLSearchParams();
  if (p) q.set("p", p);
  if (d && d !== todayISO()) q.set("d", d);
  if (v) q.set("v", v);
  if (el) q.set("el", el);
  if (from) q.set("from", from);
  const s = q.toString();
  return s ? `#${s}` : "";
}
function go(opts) {
  const h = hashFor(opts);
  if (location.hash !== h) history.pushState(null, "", h || location.pathname);
  readHash();
  render();
  scrollTo(0, 0);
}
/* Back where the skater came from. */
function backTo(p) {
  if (state.from === "music") return { href: `/music#p=${enc(p.id)}`, words: "Music room" };
  if (state.from === "programs") return { href: `/programs#p=${enc(p.id)}&v=journal`, words: p.name };
  return { href: "/journal", words: "Journal" };
}
const journalOf = (p) => `/programs#p=${enc(p.id)}&v=journal`;

/* ---------- saving, as the skater taps and types ---------- */

/* Each page as it was last read or saved here (by its id). When this device's copy is a newer one, from another tab or
   from before Back, what was changed here is added to it, never written over it (sweep 3, 2026-12-23). */
const bases = new Map();
let timer = 0;
let saving = Promise.resolve(true);
function edit(patch, { soon = false } = {}) {
  state.page = J.cleanPage({ ...state.page, ...patch, updated: new Date().toISOString() }) || state.page;
  clearTimeout(timer);
  timer = 0;
  if (soon) timer = setTimeout(() => save().then((ok) => ok || showMsg()), 700);
  else save().then((ok) => ok || showMsg());
}
/* Writes the page to this phone, or removes it when nothing is left on it. The account the page was saved to is read
   from this phone's copy as it is now (a sync may have just sent it), so a deletion always reaches the account.
   gone: the skater deleted the whole page, so nothing is kept of a newer copy either. */
function save({ gone = false } = {}) {
  clearTimeout(timer);
  timer = 0;
  const asked = state.page;
  saving = saving.then(async () => {
    /* As it is now, unless another page was opened meanwhile: the save before this one may have added to it. */
    const page = asked && state.page?.id === asked.id ? state.page : asked;
    if (!page) return true;
    const base = bases.get(page.id) || page;
    let both = false, tooLong = false;
    const withNewer = (c) => {
      both = Boolean(c) && !gone && c.updated !== base.updated;
      const p = both ? J.mergePage(base, page, c) : page;
      tooLong = !p;
      return p;
    };
    try {
      let was = null, emptied = false;
      if (J.isEmpty(page)) {
        await store.update(page.id, (c) => ((was = c), (emptied = J.isEmpty(withNewer(c)) && !tooLong), c && emptied ? null : undefined));
      }
      if (emptied) {
        state.pages = state.pages.filter((x) => x.id !== page.id);
        /* Noted even when this phone doesn't know it reached the account yet (a sync may be sending it right now):
           deleting a page the account hasn't got changes nothing there. */
        if (was) forgetPage(page.id);
        return true;
      }
      if (!state.pages.some((x) => x.id === page.id) && state.pages.length >= J.LIMITS.pages) {
        state.msg = `Your journals hold ${J.LIMITS.pages.toLocaleString("en-US")} pages, as many as an account keeps. Delete some old pages to write new ones.`;
        return false;
      }
      /* The session it belongs to, once one is clearly the one (the only one that day, or the one just saved). */
      const session = page.session || J.sessionFor(practiceSessions(), page.day);
      let kept = null;
      await store.update(page.id, (c) => {
        const p = withNewer(c);
        return p ? (kept = { ...p, acct: c?.acct ?? null, ...(session ? { session } : {}) }) : undefined;
      });
      if (tooLong) {
        state.msg = "This page was changed in another place too, and the two together are too long to keep. Copy your words, then open the page again.";
        return false;
      }
      kept = J.cleanPage(kept);
      bases.set(kept.id, kept);
      if (both && state.page?.id === kept.id) {
        /* Typed while this was being saved: that goes onto the newer copy too. */
        const now = state.page === page ? kept : J.mergePage(page, state.page, kept);
        if (now) (state.page = now), showNewer();
        else bases.set(kept.id, page); // too long: the next save says so
      }
      state.pages = [...state.pages.filter((x) => x.id !== page.id), kept];
      if (kept.session && state.page?.id === kept.id && !state.page.session) state.page = { ...state.page, session: kept.session };
      if (state.msg.startsWith("This device couldn't")) state.msg = "";
      syncSoon();
      return true;
    } catch {
      state.msg = state.ok ? "This device couldn't save your page just now. Your words are still here: try Save again." : "This browser can't keep journal pages. In Safari, turn off Private Browsing and try again.";
      return false;
    }
  });
  return saving;
}
const flush = () => (timer ? save() : saving);
/* The page on screen, once a newer copy was added to it. The boxes are filled in place, so typing can go on. */
function showNewer() {
  const w = $("jn-words"), n = $("jn-next");
  if (!w || !n) return document.querySelector("dialog[open]") ? undefined : render();
  for (const [box, v] of [[w, state.page.words], [n, state.page.next]]) {
    if (box.value === v) continue;
    const fromEnd = box.value.length - (box.selectionEnd ?? box.value.length);
    box.value = v;
    if (document.activeElement === box) box.setSelectionRange?.(v.length - fromEnd, v.length - fromEnd);
  }
  $("jn-count").textContent = countWords(w.value);
}

/* ---------- drawing ---------- */

function setHeader(title, sub) {
  $("jn-title").textContent = title;
  $("jn-sub").textContent = sub;
  document.title = `Skate Lodge: ${title}`;
}

function render() {
  main.className = "jn";
  const p = cur();
  if (!p) return renderPick();
  if (state.el) return renderElement(p, P.ordered(p).find((e) => e.id === state.el));
  if (state.view === "write") return renderWrite(p);
  renderHow(p);
}

const msg = () => (state.msg ? html`<p class="note warn" role="status" id="jn-msg">${state.msg}</p>` : html`<p class="note warn" role="status" id="jn-msg" hidden></p>`);
function showMsg() {
  const m = $("jn-msg");
  if (m) (m.textContent = state.msg), (m.hidden = !state.msg);
}
const pageTitle = () => (state.day === todayISO() ? "Today's journal" : "Journal page");
/* Today's date is already above the title; another day's is named. */
const daySub = (p) => (state.day === todayISO() ? p.name : `${p.name} · ${J.longDay(state.day)}`);

/* No program chosen: which one did you skate? */
function renderPick() {
  setHeader("Journal", "Which program did you skate?");
  const count = (p) => state.pages.filter((x) => x.program === p.id).length;
  main.innerHTML = String(html`
    ${state.ok ? "" : html`<p class="note warn">This browser can't keep journal pages. In Safari, turn off Private Browsing and try again.</p>`}
    ${state.list.length ? state.list.map((p) => {
      const n = count(p), last = J.pagesOf(state.pages, p.id)[0];
      return html`<a class="card jn-pick" href="${hashFor({ p: p.id, d: state.day, from: "practice" })}">
        <b>${p.name}</b><span class="jn-len">${P.fmtTime(p.lengthSec)}</span>
        <span class="note">${P.kindName(p.kind)} · ${n ? `${n} ${n === 1 ? "page" : "pages"}, the last on ${J.shortDay(last.day)}` : "no pages yet"}</span>
      </a>`;
    }) : html`<section class="card stack"><h2 class="jn-h">No programs yet</h2>
      <p class="note">Each program has its own journal. Plan one in Programs, or start one with just its music in the Music room.</p>
      <div class="cluster"><a class="btn btn--small" href="/programs">Programs</a><a class="btn btn--plain btn--small" href="/music">Music room</a></div></section>`}`);
}

/* Step 1: how it went. */
function renderHow(p) {
  setHeader(pageTitle(), daySub(p));
  const page = state.page, els = P.ordered(p), back = backTo(p);
  const r = J.runsOn(p.runs, state.day);
  /* Long programs fold after three, unless something below is already marked. */
  const fold = els.length > 4 && !state.more && !els.slice(3).some((e) => page.marks[e.id]);
  const shown = fold ? els.slice(0, 3) : els;
  const hidden = els.slice(shown.length);
  main.innerHTML = String(html`
    <a class="btn btn--plain btn--small jn-back" href="${back.href}"><span aria-hidden="true">‹</span> ${back.words}</a>
    ${msg()}
    ${r ? html`<div class="jn-today"><span class="jn-ic" aria-hidden="true">♪</span><span><b>${r.all} ${r.all === 1 ? "run-through" : "run-throughs"} ${state.day === todayISO() ? "today" : "that day"}</b>${J.runsDetail(r)}</span></div>` : ""}
    <section class="card jn-card" aria-labelledby="h-feel">
      <h2 class="jn-h" id="h-feel">How did it feel?</h2>
      <div class="jn-faces" role="group" aria-labelledby="h-feel">
        ${J.FEELS.map((f) => html`<button type="button" class="jn-facebtn" data-act="feel" data-n="${f.n}" aria-pressed="${page.feel === f.n}">${face(f.n)}<span>${f.word}</span></button>`)}
      </div>
    </section>
    <section class="card jn-card" aria-labelledby="h-els">
      <h2 class="jn-h" id="h-els">Each element</h2>
      ${els.length ? shown.map((e, i) => html`<div class="jn-el">
        <span class="pg-num ${tClass(e)}">${i + 1}</span><b id="el-${e.id}">${e.name}</b>
        <div class="jn-three" role="group" aria-labelledby="el-${e.id}">
          ${J.MARKS.map((m) => html`<button type="button" class="jn-m jn-m-${m.id}" data-act="mark" data-id="${e.id}" data-m="${m.id}" aria-pressed="${page.marks[e.id] === m.id}">${m.word}</button>`)}
        </div>
      </div>`) : html`<p class="note">No elements planned yet. Add them in <a href="/programs#p=${enc(p.id)}">Programs</a> and they'll show here.</p>`}
      ${hidden.length ? html`<button type="button" class="jn-more" data-act="more">${hidden.length} more: ${hidden.map((e) => e.name).join(", ")} <span aria-hidden="true">▾</span></button>` : ""}
    </section>
    <button type="button" class="btn jn-go" data-act="write">Next: write about it <span aria-hidden="true">›</span></button>
    <p class="note jn-saved-note">Saved on this device as you tap. ${state.day === todayISO() ? "Skip anything you like." : ""}</p>
    ${stored() ? html`<button type="button" class="btn btn--plain btn--small jn-back" data-act="delete">Delete this page</button>` : ""}`);
}

/* Step 2: the diary page. */
function renderWrite(p) {
  setHeader(pageTitle(), daySub(p));
  const page = state.page;
  const used = (s) => page.words.includes(`${s}:`);
  main.innerHTML = String(html`
    <button type="button" class="btn btn--plain btn--small jn-back" data-act="how"><span aria-hidden="true">‹</span> How it went</button>
    ${msg()}
    <div class="jn-starts" role="group" aria-label="Start a line">
      ${J.STARTS.map((s, i) => html`<button type="button" class="chip jn-start" data-act="start" data-i="${i}" aria-pressed="${used(s)}">${s}</button>`)}
    </div>
    <label class="jn-lined"><span class="sr-only">Your diary page</span><textarea id="jn-words" rows="9" placeholder="Write as much or as little as you like.">${page.words}</textarea></label>
    <p class="jn-count" id="jn-count">${countWords(page.words)}</p>
    <label class="field jn-nextnote"><span>A note to next time</span><input type="text" id="jn-next" maxlength="${J.LIMITS.next}" value="${page.next}" autocomplete="off" placeholder="One thing to remember"></label>
    <p class="note">Shown to you before you skate ${p.name} again.</p>
    <button type="button" class="btn jn-go" data-act="save">${state.day === todayISO() ? "Save today's page" : "Save this page"}</button>`);
}
const countWords = (s) => `${Array.from(s).length.toLocaleString("en-US")} of ${J.LIMITS.words.toLocaleString("en-US")}`;

/* One element over time. */
function renderElement(p, e) {
  const n = NUMS(p).get(e.id);
  const h = J.history(state.pages, p.id, e.id);
  setHeader(`${n} · ${e.name}`, `${p.name} · ${h.days.length ? `your last ${h.days.length} ${h.days.length === 1 ? "page" : "pages"}` : "no pages mark it yet"}`);
  const wrote = J.linesAbout(state.pages, p.id, e.name);
  const notes = J.linesAbout(state.pages, p.id, e.name, { field: "next" });
  const SIGN = { good: "✓", shaky: "~", not: "–" };
  const WORD = { good: "good", shaky: "shaky", not: "not today" };
  const row = (x) => html`<a class="jn-said" href="${hashFor({ p: p.id, d: x.day, el: "", from: "programs" })}"><small>${J.monthDay(x.day)}</small><span>${x.line}</span></a>`;
  main.innerHTML = String(html`
    <a class="btn btn--plain btn--small jn-back" href="${journalOf(p)}"><span aria-hidden="true">‹</span> Journal</a>
    <section class="card jn-card" aria-label="${e.name}, page by page">
      ${h.days.length ? html`<ol class="jn-strip">${h.days.map((d) => html`<li><span class="jn-dot jn-${d.mark}" aria-hidden="true">${SIGN[d.mark]}</span><span>${J.monthDay(d.day).replace(" ", "\n")}</span><span class="sr-only">: ${WORD[d.mark]}</span></li>`)}</ol>
        <p class="note">Oldest on the left. Good on ${h.good} of your last ${h.days.length} ${h.days.length === 1 ? "page" : "pages"}.</p>`
      : html`<p class="note">No page marks the ${e.name} yet. After you skate ${p.name}, mark it Good, Shaky or Not today.</p>`}
    </section>
    <p class="jn-sh">What you wrote about it</p>
    <section class="card jn-card">${wrote.length ? wrote.map(row) : html`<p class="note">Nothing yet. Lines you write that name the ${e.name} show here.</p>`}</section>
    <p class="jn-sh">Your notes to next time</p>
    <section class="card jn-card">${notes.length ? notes.map(row) : html`<p class="note">None yet that name the ${e.name}.</p>`}</section>`);
}

/* ---------- saved ---------- */

function showSaved(p) {
  let d = $("jn-saved");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "jn-saved";
    d.className = "sg-dlg";
    d.setAttribute("aria-labelledby", "h-saved");
    d.addEventListener("click", (e) => e.target === d && d.close());
    document.body.append(d);
  }
  const page = state.page, ids = P.ordered(p).map((e) => e.id);
  const mine = J.pagesOf(state.pages, p.id);
  const group = J.cheerFor(page, mine.filter((x) => x.id !== page.id));
  const lines = WORDS[group]?.lines || WORDS.any.lines;
  const line = lines[Math.floor(Math.random() * lines.length)];
  const t = J.tally(page, ids), r = J.runsOn(p.runs, page.day);
  const parts = [t.good && `${t.good} good`, t.shaky && `${t.shaky} shaky`, t.not && `${t.not} not today`].filter(Boolean).join(", ");
  const runs = r ? `${r.all} ${r.all === 1 ? "run-through" : "run-throughs"}` : "";
  const first = mine[mine.length - 1];
  d.innerHTML = String(html`<div class="sg">
    <h2 id="h-saved" tabindex="-1">Saved to your journal</h2>
    <div class="jn-cheer"><p>${line}</p></div>
    <div class="jn-sum">
      ${page.feel ? html`<span class="jn-sumline">${face(page.feel, "on")}<b>Felt ${J.feelWord(page.feel).toLowerCase()}</b></span>` : ""}
      ${Object.keys(page.marks).length ? dots(p, page) : ""}
      ${parts || runs ? html`<span class="note">${[parts, runs].filter(Boolean).join(" · ")}</span>` : ""}
    </div>
    <div class="jn-tally"><span>This program's journal<br><small>${first ? J.sinceWords(first.day, todayISO()) : ""}</small></span><big>${mine.length} ${mine.length === 1 ? "page" : "pages"}</big></div>
    <a class="btn" href="${journalOf(p)}">See your journal</a>
    <a class="btn btn--plain" href="${backTo(p).href}">Done</a>
  </div>`);
  d.showModal();
  d.querySelector("h2")?.focus();
}

/* ---------- taps ---------- */

async function onClick(ev) {
  const b = ev.target.closest("[data-act]");
  if (!b) return;
  const p = cur();
  const act = b.dataset.act;
  if (!p) return;
  switch (act) {
    case "feel": {
      const n = Number(b.dataset.n);
      edit({ feel: state.page.feel === n ? 0 : n });
      main.querySelectorAll('[data-act="feel"]').forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.n) === state.page.feel)));
      return;
    }
    case "mark": {
      const id = b.dataset.id, m = b.dataset.m;
      const marks = { ...state.page.marks };
      if (marks[id] === m) delete marks[id];
      else marks[id] = m;
      edit({ marks });
      b.parentElement.querySelectorAll("[data-m]").forEach((x) => x.setAttribute("aria-pressed", String(state.page.marks[id] === x.dataset.m)));
      return;
    }
    case "more": state.more = true; return render();
    case "write": await flush(); return go({ v: "write" });
    case "how": await flush(); return go({ v: "" });
    case "start": {
      const t = $("jn-words"), s = J.STARTS[Number(b.dataset.i)];
      if (!t || !s) return;
      const v = t.value;
      t.value = `${v}${v && !v.endsWith("\n") ? "\n" : ""}${s}: `;
      t.focus();
      t.setSelectionRange(t.value.length, t.value.length);
      return typed();
    }
    case "save": {
      readFields();
      if (J.isEmpty(state.page)) {
        state.msg = "Nothing to save yet: tap a face, mark an element, or write a line.";
        return showMsg();
      }
      if (!(await save())) return showMsg();
      showMsg();
      return showSaved(p);
    }
    case "delete": {
      if (!confirm(`Delete your page for ${J.longDay(state.day)}? This can't be undone.`)) return;
      state.page = J.cleanPage({ program: p.id, day: state.day, updated: new Date().toISOString() });
      await save({ gone: true });
      return (location.href = journalOf(p));
    }
  }
}

/* What's in the two boxes on the diary page, into the page being written. */
function readFields() {
  const w = $("jn-words"), n = $("jn-next");
  if (w && n && (w.value !== state.page.words || n.value !== state.page.next)) edit({ words: w.value, next: n.value }, { soon: true });
}
function typed() {
  const w = $("jn-words");
  if (!w) return;
  /* At most 2,000 characters as the account counts them (a box's own limit counts an emoji as two). */
  if (Array.from(w.value).length > J.LIMITS.words) w.value = J.cleanWords(w.value);
  $("jn-count").textContent = countWords(w.value);
  main.querySelectorAll('[data-act="start"]').forEach((x) => x.setAttribute("aria-pressed", String(w.value.includes(`${J.STARTS[Number(x.dataset.i)]}:`))));
  readFields();
}

keepFocus(main, $("jn-title"));
main.addEventListener("click", onClick);
main.addEventListener("input", (ev) => {
  if (ev.target.id === "jn-words") typed();
  if (ev.target.id === "jn-next") readFields();
});
addEventListener("popstate", async () => {
  await flush();
  readHash();
  render();
});
/* Leaving the page or the app mid-sentence: what's typed is saved first. */
document.addEventListener("visibilitychange", () => document.hidden && flush());
addEventListener("pagehide", () => flush());
/* The skater is typing in one of the two boxes: the page isn't drawn again under their fingers. */
const writing = () => Boolean(document.activeElement?.matches?.("#jn-words, #jn-next"));
/* Another tab changed the programs. */
addEventListener("storage", (ev) => {
  if (ev.key !== KEY) return;
  state.list = load();
  if (writing()) return;
  readHash();
  render();
});

async function start() {
  state.list = load();
  await loadPages();
  readHash();
  render();
}
start();
/* The page being written here stays as it is; one only being looked at is read again. back: the skater just came back to
   a page the browser had kept, so nobody is typing yet, even with the cursor left in a box. */
async function reread({ back = false } = {}) {
  await flush();
  const before = stored();
  state.list = load();
  await loadPages();
  /* Read again only when nothing was changed on it here, even while the pages were being read: it is just as this
     phone saved it, or it was never saved and is still empty (a page that couldn't be saved keeps its taps). */
  const p = state.page, busy = writing() && !back;
  if (p && !busy && (before ? p.updated === before.updated : J.isEmpty(p))) state.page = null;
  if (busy) return;
  readHash();
  render();
}
/* A page changed on another phone comes down. */
autoSync({ onChanged: () => reread() });
/* Back to a page the browser kept as it was: a newer page may have been written since. */
addEventListener("pageshow", (ev) => ev.persisted && reread({ back: true }));
