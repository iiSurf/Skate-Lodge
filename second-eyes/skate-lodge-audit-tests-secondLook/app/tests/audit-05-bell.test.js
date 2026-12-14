/* Audit 05: after signing out (or "Sign out and clear this phone"), the bell must not show the last account's inbox.
   game/bell.js says "Signed out, there's no bell", but it reads its 2-minute cache (sessionStorage, this tab) before it
   asks whether anyone is signed in, and nothing on the You page clears that cache when signing out.
   The test whose name starts with "BUG:" is expected to FAIL against the current code. */

import test from "node:test";
import assert from "node:assert/strict";

function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

/* Just enough of a page for bell.js to draw its button into the top bar. */
function fakeNode(tag) {
  const n = {
    tag, children: [], attrs: {}, style: { setProperty() {} }, hidden: false, textContent: "",
    classList: { add() {}, contains: () => true },
    setAttribute(k, v) { n.attrs[k] = v; }, append(...c) { n.children.push(...c); }, prepend(...c) { n.children.unshift(...c); },
    addEventListener() {},
  };
  return n;
}

test("BUG: signed out in this tab, the bell is not drawn with the last account's inbox", async () => {
  const band = fakeNode("div");
  globalThis.window = globalThis; // no Supabase library on the page: nobody can be signed in
  globalThis.document = {
    querySelector: (sel) => (sel === ".top-acts" ? band : null),
    createElement: fakeNode, createElementNS: (_ns, tag) => fakeNode(tag), body: fakeNode("body"),
  };
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.localStorage = memoryStorage();
  /* What the bell kept a minute ago, while the last skater was signed in on this phone. */
  globalThis.sessionStorage = memoryStorage({
    "skatelodge.bell.cache.v1": JSON.stringify({ at: Date.now() - 60 * 1000, data: { unread: 3, items: [{ key: "b1", kind: "badge", title: "First session", detail: "Badge", day: "2026-12-04", new: true }] } }),
  });
  await import("../public/js/game/bell.js");
  await new Promise((r) => setTimeout(r, 20));
  const bell = band.children.find((c) => c.tag === "button");
  assert.equal(bell, undefined, `a bell was drawn for a signed-out phone (${bell && bell.attrs["aria-label"]}), from the last account's cached inbox`);
});
