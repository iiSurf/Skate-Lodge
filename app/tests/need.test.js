/* A signed-in skater with no signal is told their account can't be reached, never that they need an account or that
   accounts aren't switched on (bug hunt, 2026-12-03). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { needWhy, showNeed, AWAY, explainNeed, BLOCKED } from "../public/js/account/need.js";

const signedIn = { user: "u1", ready: true };

test("signed in, and the account couldn't be reached: \"away\"; anything else: the page's own words", () => {
  assert.equal(needWhy({ session: signedIn, trouble: "signal", online: true }), "away");
  assert.equal(needWhy({ session: signedIn, trouble: null, online: false }), "away");
  assert.equal(needWhy({ session: signedIn, trouble: null, online: true, failed: true }), "away");
  assert.equal(needWhy({ session: signedIn, trouble: null, online: true }), "account");
  assert.equal(needWhy({ session: signedIn, trouble: "off", online: true }), "account", "accounts switched off here");
  assert.equal(needWhy({ session: null, trouble: "signal", online: false }), "account", "not signed in: sign in");
  assert.equal(needWhy({ session: { user: "u1", ready: false }, trouble: "signal", online: false }), "account", "the 6-digit code isn't done");
});

/* Just enough of a page for the card. */
function el(tag, text = "") {
  const n = {
    tag, textContent: text, children: [], dataset: {}, hidden: true, attrs: {}, listeners: {}, parent: null,
    querySelector(sel) {
      const want = sel === 'a[href="/account"]' ? (c) => c.tag === "a" && c.attrs.href === "/account" : (c) => c.tag === sel;
      for (const c of n.children) {
        if (want(c)) return c;
        const deeper = c.querySelector(sel);
        if (deeper) return deeper;
      }
      return null;
    },
    append(c) {
      c.parent = n;
      n.children.push(c);
    },
    prepend(c) {
      c.parent = n;
      n.children.unshift(c);
    },
    after(c) {
      c.parent = n.parent;
      n.parent.children.splice(n.parent.children.indexOf(n) + 1, 0, c);
    },
    replaceWith(c) {
      c.parent = n.parent;
      n.parent.children[n.parent.children.indexOf(n)] = c;
    },
    addEventListener(type, f) {
      n.listeners[type] = f;
    },
  };
  return n;
}
globalThis.document = { createElement: (tag) => el(tag) };

function card() {
  const c = el("section");
  c.append(el("h2", "Friends need an account"));
  const row = el("div");
  const a = el("a", "Go to your account");
  a.attrs.href = "/account";
  row.append(a);
  c.append(row);
  return c;
}

test("the card says the account can't be reached, with Try again in place of the link to sign in", () => {
  const c = card();
  showNeed("away", c);
  assert.equal(c.hidden, false);
  assert.equal(c.querySelector("h2").textContent, AWAY.title);
  assert.equal(c.querySelector("p").textContent, AWAY.text);
  assert.equal(c.querySelector('a[href="/account"]'), null);
  const b = c.querySelector("button");
  assert.equal(b.textContent, "Try again");
  assert.equal(typeof b.listeners.click, "function");
  showNeed("away", c);
  const all = (n) => [n, ...n.children.flatMap(all)];
  assert.equal(all(c).filter((x) => x.tag === "p").length, 1, "shown twice, it's still one card");
  assert.equal(all(c).filter((x) => x.tag === "button").length, 1, "with one Try again");

  const d = card();
  showNeed("account", d);
  assert.equal(d.hidden, false);
  assert.equal(d.querySelector("h2").textContent, "Friends need an account", "not signed in: the page's own words and link");
  assert.ok(d.querySelector('a[href="/account"]'));
});

test("every page with a \"needs an account\" card shows it through the check", () => {
  for (const f of ["club", "coach", "friends", "profile", "review", "trophies", "passport"]) {
    const src = readFileSync(new URL(`../public/js/${f}.js`, import.meta.url), "utf8");
    assert.match(src, /import \{ [^}]*\b(showNeed|explainNeed)\b[^}]* \} from "\.\/account\/need\.js";/, f);
    const direct = (src.match(/\$\("need"\)\.hidden = false/g) || []).length;
    assert.equal(direct, f === "passport" ? 1 : 0, `${f} shows #need only through showNeed (Passport's own need() for its other reasons)`);
  }
  const passport = readFileSync(new URL("../public/js/passport.js", import.meta.url), "utf8");
  assert.match(passport, /if \(!sb\) return needWhy\(\) === "away" \? away\(\) : need\(/);
  assert.match(passport, /if \(profileError\) return away\(\);\s*if \(!profile\) return need\("Choose your username first\."\);/);
  assert.match(passport, /function away\(\) \{[^}]*showNeed\("away"\);/, "the same words as everywhere else, with the closed book above them");
  const review = readFileSync(new URL("../public/js/review.js", import.meta.url), "utf8");
  assert.ok(!/needWhy\(\{ failed/.test(review), "a non-owner's call fails too: not \"away\" for that");
});

test("the client says why it couldn't be made", () => {
  const src = readFileSync(new URL("../public/js/account/client.js", import.meta.url), "utf8");
  assert.match(src, /made = null;\s*trouble = "signal";\s*return null;/);
  assert.match(src, /if \(!config\.accounts\) \{\s*trouble = "off";/);
});

/* Bug hunt, second pass (2026-12-04): no username yet, or a paused account, is not "no signal". */

test("a refusal with no username yet, or a paused account, says so; a real failure still says 'away'", async () => {
  const realNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
  try {
    for (const [block, title] of [["none", BLOCKED.none.title], ["paused", BLOCKED.paused.title]]) {
      const c = card();
      const why = await explainNeed({ failed: true, block: async () => block, card: c, session: signedIn });
      assert.equal(why, block);
      assert.equal(c.querySelector("h2").textContent, title);
      assert.equal(c.hidden, false);
      assert.ok(c.querySelector('a[href="/account"]'), "the link to the account page stays, which is where to fix it");
      assert.equal(c.querySelector("button"), null, "no Try again that loops for ever");
    }
    const c = card();
    assert.equal(await explainNeed({ failed: true, block: async () => null, card: c }), needWhy({ failed: true }));
    let asked = 0;
    await explainNeed({ failed: false, block: async () => (asked++, "none"), card: card() });
    assert.equal(asked, 0, "only asked when a call reached the account and was refused");
    Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
    const off = card();
    assert.equal(await explainNeed({ failed: true, block: async () => (asked++, "none"), card: off, session: signedIn }), "away");
    assert.equal(asked, 0, "with no signal the account isn't asked: the card says to check your signal");
  } finally {
    if (realNav) Object.defineProperty(globalThis, "navigator", realNav);
    else delete globalThis.navigator;
  }
});

test("Trophies, Friends, Club, Coach and Profile explain a refusal instead of calling it no signal", () => {
  for (const f of ["trophies", "friends", "club", "coach", "profile"]) {
    const src = readFileSync(new URL(`../public/js/${f}.js`, import.meta.url), "utf8");
    assert.match(src, /explainNeed\(\{ failed:/, f);
    assert.doesNotMatch(src, /showNeed\(needWhy\(\{ failed/, `${f} never takes a refusal for no signal`);
  }
});
