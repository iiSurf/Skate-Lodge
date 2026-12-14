/* Audit 07: the friend code and its QR link go to the right page and take only an exact friend code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CODE, friendLink, codeFromHash, clubLink, joinFromHash } from "../public/js/friends/code.js";

const ORIGIN = "https://skate-lodge.vercel.app";

test("a friend code's link opens the Friends page with the code after #, and reads back to the same code", () => {
  const link = friendLink("ABCDEFGH23", ORIGIN);
  assert.equal(link, `${ORIGIN}/friends#add=ABCDEFGH23`);
  const u = new URL(link);
  assert.equal(u.pathname, "/friends");
  assert.ok(existsSync(new URL("../public/friends.html", import.meta.url)), "/friends is served by friends.html (cleanUrls)");
  assert.equal(codeFromHash(u.hash), "ABCDEFGH23");
});

test("the Friends page takes no other code: a club invite, lower case, look-alike letters, extra text", () => {
  const club = new URL(clubLink("ABCDEFGH23", ORIGIN));
  assert.equal(club.pathname, "/club");
  assert.equal(codeFromHash(club.hash), null, "a club invite link is not a friend code");
  assert.equal(joinFromHash(new URL(friendLink("ABCDEFGH23", ORIGIN)).hash), null, "a friend code is not a club invite");
  for (const h of ["#add=abcdefgh23", "#add=ABCDEFGH2", "#add=ABCDEFGH234", "#add=ABCDEFGHI2", "#add=ABCDEFGH10", "#add=ABCDEFGH23&x=1", "#add=ABCDEFGH23/", "add=ABCDEFGH23", "", null, undefined, "#u=ann"]) {
    assert.equal(codeFromHash(h), null, `refused ${h}`);
  }
});

test("a link is never made for anything but an exact code on our own kind of address", () => {
  assert.throws(() => friendLink("abcdefgh23", ORIGIN));
  assert.throws(() => friendLink("ABCDEFGH23", "javascript:alert(1)"));
  assert.throws(() => friendLink("ABCDEFGH23", "http://evil.example"));
  assert.throws(() => friendLink("ABCDEFGH23/../x", ORIGIN));
  assert.equal(friendLink("ABCDEFGH23", "http://127.0.0.1:8790"), "http://127.0.0.1:8790/friends#add=ABCDEFGH23");
  assert.ok(CODE.test("ABCDEFGH23") && !CODE.test("ABCDEFGHO2"));
});
