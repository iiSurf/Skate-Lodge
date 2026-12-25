/* My skates: boot work and notes on fit, the skate bench's last two parts (ROADMAP; 0037). The page's own code
   (skates.js) runs on a small fake page below, since it needs a browser. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../public/js/skates/model.js";

const PUB = new URL("../public/", import.meta.url);
const HTML = readFileSync(new URL("skates.html", PUB), "utf8");
const IDS = new Set([...HTML.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
const noop = () => {};
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/* Set when anything on the page is given markup: nothing should be. */
let markup = 0;

class El {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.hidden = false;
    this.value = "";
    this._text = "";
    this.dataset = {};
    this.style = { setProperty: noop };
    this.classList = { add: noop, remove: noop, toggle: noop, contains: () => false };
    this.parent = null;
    this.open = false;
  }
  get textContent() {
    return this._text + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(v) {
    this._text = String(v);
    this.children = [];
  }
  append(...n) {
    for (const c of n) {
      if (c && typeof c === "object") c.parent = this;
      this.children.push(c);
    }
  }
  replaceChildren(...n) {
    this._text = "";
    this.children = [];
    this.append(...n);
  }
  replaceWith(n) {
    if (!this.parent) return;
    const i = this.parent.children.indexOf(this);
    if (i >= 0) this.parent.children[i] = n;
  }
  addEventListener(t, f) {
    (this.listeners[t] ||= []).push(f);
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  querySelector() {
    return null;
  }
  get lastChild() {
    return this.children.at(-1);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
  }
  fire(type, ev = {}) {
    for (const f of this.listeners[type] || []) f({ target: this, preventDefault: noop, ...ev });
  }
  click() {
    this.fire("click");
  }
  focus() {}
  scrollIntoView() {}
  reset() {}
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
    this.fire("close");
  }
  set innerHTML(v) {
    markup++;
  }
  insertAdjacentHTML() {
    markup++;
  }
}

const find = (node, ok) => {
  if (!node || typeof node !== "object") return null;
  if (ok(node)) return node;
  for (const c of node.children) {
    const f = find(c, ok);
    if (f) return f;
  }
  return null;
};
const button = (root, text) => find(root, (n) => n.tagName === "BUTTON" && n.textContent === text);

let opened = 0;
/* A fresh tab of My skates, with the phone's storage given. */
async function openPage(store) {
  const byId = new Map(), body = new El("body");
  const document = {
    getElementById: (id) => {
      if (!IDS.has(id)) return null;
      if (!byId.has(id)) byId.set(id, new El("div", id));
      return byId.get(id);
    },
    createElement: (t) => new El(t),
    createElementNS: (_, t) => new El(t),
    body,
    documentElement: new El("html"),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop,
    visibilityState: "visible",
  };
  Object.assign(globalThis, {
    document,
    window: globalThis,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      key: (i) => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      },
    },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    location: { pathname: "/skates", hash: "", search: "", origin: "http://127.0.0.1" },
    history: { replaceState: noop },
    addEventListener: noop,
    scrollTo: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop }),
  });
  delete globalThis.supabase;
  await import(new URL(`js/skates.js?tab=${++opened}`, PUB));
  await wait(5);
  return { $: (id) => document.getElementById(id), body, skates: () => S.cleanSkates(JSON.parse(store.get(S.SKATES_KEY))) };
}

function withPair() {
  const s = S.addPair(S.emptySkates(), { id: "p1", bootId: "b1", kind: "classic", boots: "Blue boots" }, Date.now() - 86400000);
  return new Map([[S.SKATES_KEY, JSON.stringify(s)]]);
}

test("boot work: add heat-molded or punched out with the boot, the day and who; listed newest first; removed", async () => {
  markup = 0;
  const p = await openPage(withPair());
  assert.equal(p.$("work-box").hidden, false);
  assert.match(p.$("work").textContent, /None yet/);

  p.$("add-work").click();
  const dlg = p.body.children.at(-1);
  assert.equal(dlg.open, true);
  button(dlg, "Punched out").click();
  button(dlg, "Left boot").click();
  const date = find(dlg, (n) => n.type === "date");
  assert.equal(date.max, S.dayOf(), "no later than today");
  /* A day after today is refused and says why. */
  date.value = "2099-01-01";
  button(dlg, "Save").click();
  assert.match(find(dlg, (n) => n.className === "sk-msg").textContent, /today or an earlier day/);
  date.value = "2025-03-04";
  find(dlg, (n) => n.type === "text").value = "<img src=x onerror=alert(1)>";
  button(dlg, "Save").click();
  assert.equal(dlg.open, false);

  const kept = p.skates().work;
  assert.equal(kept.length, 1);
  assert.deepEqual([kept[0].kind, kept[0].side, kept[0].day, kept[0].bootId], ["punch", "left", "2025-03-04", "b1"]);
  assert.match(p.$("work").textContent, /March 4, 2025: Punched outLeft boot · <img src=x onerror=alert\(1\)>/, "who did it shows as the words typed");

  /* Added again with today's day: newest first. And the second sheet offers who did it before. */
  p.$("add-work").click();
  const again = p.body.children.at(-1);
  assert.ok(find(again, (n) => n.tagName === "OPTION" && n.value === "<img src=x onerror=alert(1)>"), "who did it before is offered");
  button(again, "Save").click();
  assert.deepEqual(S.workNewest(p.skates()).map((w) => w.kind), ["heat", "punch"]);
  assert.match(p.$("work").children[0].textContent, /Heat moldedBoth boots/);

  find(p.$("work").children[0], (n) => n.className === "sk-x").click();
  button(p.body.children.at(-1), "Remove it").click();
  assert.deepEqual(p.skates().work.map((w) => w.kind), ["punch"]);
  assert.equal(markup, 0, "nothing was put on the page as markup");
});

test("notes on fit: add, change keeping the day, delete; always text; one line of up to 280 characters", async () => {
  markup = 0;
  const p = await openPage(withPair());
  assert.equal(p.$("notes-box").hidden, false);

  p.$("add-note").click();
  let dlg = p.body.children.at(-1);
  const box = find(dlg, (n) => n.tagName === "TEXTAREA");
  assert.equal(box.maxLength, 280);
  button(dlg, "Save").click();
  assert.match(find(dlg, (n) => n.className === "sk-msg").textContent, /few words/, "an empty note isn't kept");
  box.value = "<script>alert(1)</script>\nRubs at the left ankle bone.";
  box.fire("input");
  assert.equal(find(dlg, (n) => n.className === "sk-count").textContent, `${Array.from(box.value).length} / 280`);
  button(dlg, "Save").click();
  assert.equal(dlg.open, false);
  let notes = p.skates().notes;
  assert.equal(notes.length, 1);
  assert.equal(notes[0].text, "<script>alert(1)</script> Rubs at the left ankle bone.");
  assert.equal(find(p.$("notes"), (n) => n.className === "sk-note-words").textContent, notes[0].text, "shown as the words, as text");
  const day = notes[0].day;

  /* Tapping the note opens it to change. */
  find(p.$("notes"), (n) => n.className === "sk-li-btn").click();
  dlg = p.body.children.at(-1);
  assert.match(dlg.attrs["aria-label"], /Change this note/);
  const edit = find(dlg, (n) => n.tagName === "TEXTAREA");
  assert.equal(edit.value, notes[0].text);
  edit.value = "Fine after the punch.";
  button(dlg, "Save").click();
  notes = p.skates().notes;
  assert.deepEqual([notes.length, notes[0].text, notes[0].day], [1, "Fine after the punch.", day]);

  find(p.$("notes"), (n) => n.className === "sk-x").click();
  button(p.body.children.at(-1), "Delete it").click();
  assert.equal(p.skates().notes.length, 0);
  assert.match(p.$("notes").textContent, /None yet/);
  assert.equal(markup, 0, "nothing was put on the page as markup");
});

test("with no skates set up, boot work and notes on fit stay hidden", async () => {
  const p = await openPage(new Map());
  assert.equal(p.$("work-box").hidden, true);
  assert.equal(p.$("notes-box").hidden, true);
});

test("the page's code for the bench: no markup from data, no inline styles, no lookbehind, and the notes are private", () => {
  for (const f of ["js/skates.js", "js/skates/model.js", "js/skates/ui.js"]) {
    const src = readFileSync(new URL(f, PUB), "utf8");
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|outerHTML/, `${f} builds with DOM calls only`);
    assert.doesNotMatch(src, /style="|setAttribute\("style"/, `${f} sets no inline style`);
    assert.doesNotMatch(src, /\(\?<[=!]/, `${f} has no regex lookbehind`);
  }
  assert.doesNotMatch(HTML, /style="/);
  assert.match(HTML, /Only you see these notes\. They're never shared/);
});
