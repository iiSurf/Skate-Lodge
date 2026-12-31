/* Every question goes through the app's own sheet (public/js/frame/ask.js). The browser's own confirm() twice stayed away without a
   word on the simulated iPhone (2026-12-30), and then tapping Save did nothing. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const PUBLIC = new URL("../public/", import.meta.url), read = (f) => readFileSync(new URL(f, PUBLIC), "utf8");
const files = (dir, end) => readdirSync(new URL(dir, PUBLIC), { recursive: true }).map(String).filter((f) => f.endsWith(end)).map((f) => dir + f);
/* Comments don't count. A name that only ends in it, or another object's own confirm, isn't the browser's. */
const bare = (js) => js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;{}(),])\/\/.*$/gm, "$1");
const BROWSERS = /(?<![\w$.])confirm\s*\(|\b(?:window|globalThis|self|top|parent)\s*(?:\?\.|\.)\s*confirm\b|\[\s*["'`]confirm["'`]\s*\]/;

test("no page asks with the browser's own confirm()", () => {
  const js = files("js/", ".js"), pages = files("", ".html");
  assert.ok(js.length > 200 && pages.length > 20, "the files were found");
  assert.deepEqual([...js, ...pages].filter((f) => BROWSERS.test(bare(read(f)))), [], "ask with askFirst (js/frame/ask.js)");
});
test("the check above sees each way to write it, and leaves other things called confirm alone", () => {
  for (const x of ['if (!confirm("Sure?")) return;', "window.confirm(x)", "globalThis.confirm?.(x)", "ok = confirm (x)", 'window["confirm"](x)', "a || confirm(`x`)"]) assert.match(bare(x), BROWSERS, x);
  for (const x of ['act === "confirm"', '$("ci-confirm").hidden = true', "/* confirm() stays away */", "go(); // confirm() stays away", "row.confirm(x)", "reconfirm(x)"]) assert.doesNotMatch(bare(x), BROWSERS, x);
});
test("each question is waited for: a promise by itself always looks like a yes", () => {
  let n = 0;
  for (const f of files("js/", ".js").filter((f) => f !== "js/frame/ask.js")) for (const [line] of bare(read(f)).matchAll(/^.*\baskFirst\(.*$/gm)) {
    n++;
    assert.match(line, /await askFirst\(|stillClear: \(\) => .*\|\| askFirst\(/, `${f}: ${line.trim().slice(0, 90)}`);
  }
  assert.ok(n >= 35, `${n} questions`);
  assert.match(read("js/account/clear.js"), /!\(await stillClear\(\)\)/, "the one handed on is waited for there");
});

/* ---------- the sheet, on a small made-up page ---------- */

class El extends EventTarget {
  constructor(tag) {
    super();
    Object.assign(this, { tagName: tag, kids: [], up: null, attrs: {}, className: "", text: "", open: false });
    this.classList = { add: (c) => (this.className += ` ${c}`) };
  }
  get textContent() { return this.text + this.kids.map((k) => k.textContent).join(""); }
  set textContent(t) { this.text = t; }
  get isConnected() { return this === document.body || Boolean(this.up?.isConnected); }
  append(...ns) { for (const n of ns) (n.up = this), this.kids.push(n); }
  replaceChildren(...ns) { this.kids = []; this.append(...ns); }
  remove() { if (this.up) this.up.kids = this.up.kids.filter((k) => k !== this); this.up = null; }
  setAttribute(k, v) { this.attrs[k] = v; }
  all() { return this.kids.flatMap((k) => [k, ...k.all()]); }
  querySelector(sel) { return sel.startsWith("[") ? null : this.all().find((k) => k.tagName === "button") || null; }
  closest(tag) { return this.tagName === tag ? this : this.up?.closest(tag) || null; }
  focus() { document.activeElement = this; }
  showModal() { this.open = true; }
  close() { if (this.open) (this.open = false), setTimeout(() => this.dispatchEvent(new Event("close"))); } // a moment later, as in a browser
}
const page = new EventTarget(), SOON = 370, later = (ms = 5) => new Promise((r) => setTimeout(r, ms));
globalThis.document = { createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), body: new El("body"), activeElement: null };
globalThis.addEventListener = page.addEventListener.bind(page);
const { askFirst } = await import("../public/js/frame/ask.js");
const sheets = () => document.body.kids.filter((k) => k.tagName === "dialog");
const tap = (n) => n.dispatchEvent(new Event("click"));
const named = (t) => sheets().at(-1).all().find((k) => k.tagName === "button" && k.textContent === t);
const opener = () => { const b = new El("button"); document.body.append(b); return b; };

test("yes is true; the other button, a tap outside, Escape and the page moving on are false; the sheet is gone each time", async () => {
  const ways = [[true, () => tap(named("Delete"))], [false, () => tap(named("Keep it"))], [false, () => tap(sheets()[0])], [false, () => sheets()[0].close()], [false, () => page.dispatchEvent(new Event("popstate"))], [false, () => page.dispatchEvent(new Event("hashchange"))]];
  for (const [want, way] of ways) {
    const from = opener(), said = askFirst(from, "Delete Swan Lake?", "This can't be undone.", "Delete", "Keep it"), d = sheets()[0];
    assert.match(d.textContent, /Delete Swan Lake\?This can't be undone\.DeleteKeep it/);
    assert.equal(d.all().find((k) => k.id === d.attrs["aria-describedby"]).textContent, "This can't be undone.", "a screen reader says it all");
    await later(SOON);
    way();
    assert.equal(await said, want, String(way));
    assert.deepEqual([sheets().length, document.activeElement === from], [0, true], "and the focus is back before anything else happens");
  }
});
test("a question with nothing to add, and Cancel when no other word is given", async () => {
  const said = askFirst(opener(), "Clear tonight's plan?", null, "Clear it"), d = sheets()[0];
  assert.equal(d.textContent, "Clear tonight's plan?Clear itCancel");
  assert.equal(d.attrs["aria-describedby"], undefined);
  await later(SOON);
  tap(named("Cancel"));
  assert.equal(await said, false);
});
test("a double tap asks once, and its second tap answers nothing", async () => {
  const from = opener(), first = askFirst(from, "Delete it?", null, "Delete");
  assert.equal(await askFirst(from, "Delete it?", null, "Delete"), false, "asked while it's up");
  assert.equal(sheets().length, 1);
  tap(named("Delete"));
  tap(sheets()[0]);
  await later();
  assert.equal(sheets().length, 1, "still up: that tap was meant for the button before it");
  await later(SOON);
  tap(named("Delete"));
  assert.equal(await first, true);
  const next = askFirst(from, "And this?", null, "Yes");
  await later(SOON);
  tap(named("Yes"));
  assert.equal(await next, true, "the next question comes up as usual");
});
test("asked from inside another sheet, the answer leaves that one open", async () => {
  const under = new El("dialog"), from = new El("button");
  under.append(from);
  document.body.append(under);
  under.showModal();
  const said = askFirst(from, "Turn your link off?", null, "Turn it off");
  await later(SOON);
  tap(named("Cancel"));
  assert.equal(await said, false);
  assert.deepEqual([under.open, sheets().length, document.activeElement === from], [true, 1, true]);
  under.remove();
});
