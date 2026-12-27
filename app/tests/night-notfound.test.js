/* A mistyped or old link gets our own page (the overnight pass, 2026-12-26), and no phone ever keeps it: Vercel sends it
   as "404 Not Found", and one file that can't be fetched stops a phone's whole update. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { swList } from "../tools/sw-files.mjs";
test("the not found page is there, with a way Home", () => {
  const page = readFileSync(new URL("../public/404.html", import.meta.url), "utf8");
  assert.match(page, /href="\/home"/);
  assert.doesNotMatch(page, /(?:src|href)="(?!\/)/, "every address starts at the top: it's shown at any depth");
});
test("a phone never keeps it", () => {
  const words = JSON.stringify(swList());
  assert.doesNotMatch(words, /"\/404/);
  assert.doesNotMatch(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), /"\/404/);
});
