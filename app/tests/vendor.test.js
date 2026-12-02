/* The body-tracking files shipped in public/vendor/ must be exactly the ones that were checked in (SECURITY.md: no third-party
   code changes without a review), and the security policy may allow WebAssembly but nothing looser. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { MODEL_SHA256, checkedModel } from "../public/js/jump/integrity.js";

const V = new URL("../public/vendor/mediapipe-1.2.3/", import.meta.url);
const PINNED = {
  "vision_bundle.mjs": "fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5",
  "wasm/vision_wasm_internal.js": "2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309",
  "wasm/vision_wasm_internal.wasm": "225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf",
  "pose_landmarker_full.task": "4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad",
};

test("Supabase's browser library is exactly the one that was checked in, and has no eval", () => {
  const file = readFileSync(new URL("../public/vendor/supabase-js-2.119.0/supabase.js", import.meta.url));
  assert.equal(createHash("sha256").update(file).digest("hex"), "a867edbcfb029370aeec7223dd6180b560b621fbe3bc64c6584fb0369d1b7bce");
  assert.ok(!/new Function\(|[^a-zA-Z_.]eval\(/.test(file.toString("utf8")), "no eval of text");
});

test("every body-tracking file is exactly the one that was checked in", () => {
  for (const [file, hash] of Object.entries(PINNED)) {
    assert.equal(createHash("sha256").update(readFileSync(new URL(file, V))).digest("hex"), hash, file);
  }
});

test("the phone checks the model against the same hash", async () => {
  assert.equal(MODEL_SHA256, PINNED["pose_landmarker_full.task"]);
  const model = readFileSync(new URL("pose_landmarker_full.task", V));
  const ok = await checkedModel(model.buffer.slice(model.byteOffset, model.byteOffset + model.byteLength));
  assert.equal(ok.byteLength, model.byteLength);
  const changed = Buffer.from(model);
  changed[1000] ^= 1;
  await assert.rejects(checkedModel(changed.buffer.slice(changed.byteOffset, changed.byteOffset + changed.byteLength)), /isn't the one/);
});

test("the security policy allows WebAssembly from our site and nothing looser", () => {
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const csp = vercel.headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
  const dir = (name) => (csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(name + " ")) || "").split(/\s+/).slice(1);
  assert.deepEqual(dir("script-src"), ["'self'", "'wasm-unsafe-eval'"]);
  assert.ok(!/'unsafe-eval'|'unsafe-inline'/.test(csp), "no eval of text and nothing inline");
  /* Our own site, and our own two Supabase projects by their exact address (the real one for the live site, the testing
     one for previews and this computer). No wildcard, so the page can't send anything to any other site. */
  const connect = dir("connect-src");
  assert.equal(connect[0], "'self'");
  assert.ok(connect.includes("https://bxwnpefnmlmvmwglrely.supabase.co"), "the testing project");
  assert.ok(connect.includes("https://uxcgjmhikbxxaavltifj.supabase.co"), "the real project");
  assert.equal(connect.length, 3, "our site and the two projects, nothing else");
  for (const src of connect.slice(1)) assert.match(src, /^https:\/\/[a-z]{20}\.supabase\.co$/, src);
  assert.deepEqual(dir("style-src"), ["'self'"]);
});

test("the QR library is the exact file checked against npm and jsDelivr, and is only ever drawn onto a canvas", () => {
  const file = readFileSync(new URL("../public/vendor/qrcode-generator-2.0.4/qrcode.mjs", import.meta.url));
  assert.equal(createHash("sha256").update(file).digest("hex"), "ea91d7118a5395289170da848b7c6758b996163bfbccf312591ab65a4911b7c0");
  for (const f of ["../public/js/friends/qr.js", "../public/js/friends.js"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.ok(!/createImgTag|createSvgTag|createTableTag|createASCII|innerHTML|insertAdjacentHTML|outerHTML/.test(src), f);
  }
});

import { friendLink, codeFromHash } from "../public/js/friends/code.js";

test("a friend code's link is only ever our own site with an exact code, and only an exact code is taken from an address", () => {
  assert.equal(friendLink("ABCDEFGH23", "https://skate-lodge.vercel.app"), "https://skate-lodge.vercel.app/friends#add=ABCDEFGH23");
  assert.equal(friendLink("ABCDEFGH23", "http://127.0.0.1:8790"), "http://127.0.0.1:8790/friends#add=ABCDEFGH23");
  for (const bad of ["", "abcdefgh23", "ABCDEFGHI2", "ABCDEFGH0O", "ABCDEFGH234", "ABCD<EF>23", "javascript:x"]) assert.throws(() => friendLink(bad, "https://skate-lodge.vercel.app"), bad);
  for (const bad of ["javascript:", "https://evil.example/x", "http://example.com", "https://a.b/c", "data:text/html,x"]) assert.throws(() => friendLink("ABCDEFGH23", bad), bad);
  assert.equal(codeFromHash("#add=ABCDEFGH23"), "ABCDEFGH23");
  for (const bad of ["#add=ABCDEFGH23&x=1", "#add=abcdefgh23", "#add=ABCDEFGH2", "#ADD=ABCDEFGH23", "#add=<script>", "", null]) assert.equal(codeFromHash(bad), null, String(bad));
});

test("three.js is the exact file checked against npm and jsDelivr", () => {
  const file = readFileSync(new URL("../public/vendor/three-0.160.0/three.module.min.js", import.meta.url));
  assert.equal(createHash("sha256").update(file).digest("hex"), "3e690ac7d180b0aadf0891bea39eec643e29e2d3e75c99b18689518665f69ba6");
});
