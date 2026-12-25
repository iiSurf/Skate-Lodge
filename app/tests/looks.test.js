/* Hair, eyes, makeup and beards (0072): the page's lists are the database's, the small files hold every choice, and a
   skater is never drawn bald when a file can't be had. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { register } from "node:module";

const PUB = new URL("../public/", import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) { return n(s.startsWith("/vendor/") ? ${JSON.stringify(PUB)} + s.slice(1) : s, c); }`)}`);
const { LOOK, HAIRS, BEARDS, MAKEUPS, MAKEUP_KEYS, cleanLook, withLook, makeupOf } = await import("../public/js/skill/lookbook.js");
const { filesFor, unpack, looksReady, hasLook } = await import("../public/js/skill/looks.js");
const { readModel, softSkater } = await import("../public/js/skill/soft.js");
const { DEFAULT, clean, dressedAs } = await import("../public/js/skill/outfit.js");
const { wornName, outOfDate, MOVING } = await import("../public/js/skill/pictures.js");

const DIR = new URL("../public/models/looks/", import.meta.url), read = (n) => gunzipSync(readFileSync(new URL(`${n}.bin`, DIR)));

test("the page's choices are the database's", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0076_pond_and_home.sql", import.meta.url), "utf8");
  const theirs = Object.fromEntries([...sql.matchAll(/when '([a-z]+)' then array\[([^\]]+)\]/g)].map((m) => [m[1], [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1])]));
  assert.deepEqual(theirs, LOOK);
  assert.equal(HAIRS.length, 18);
  for (const [id, , m] of MAKEUPS) {
    assert.deepEqual({ ...cleanLook(m) }, Object.fromEntries(Object.keys(LOOK).filter((k) => k in m).map((k) => [k, m[k]])), id);
    assert.ok(Object.keys(m).every((k) => MAKEUP_KEYS.includes(k)), id);
    assert.equal(makeupOf({ ...m, hair: "loose" }), id);
  }
});

test("only a look from the lists passes, always in the same order, and an outfit carries it", () => {
  for (const bad of [null, "loose", [], {}, { hair: "mohawk" }, { hair: ["loose"] }, { note: "hi" }, { eyes: "#6d4329" }, { gems: true }, { hair: "loose", toString: "on" }]) {
    assert.equal(cleanLook(bad), null, JSON.stringify(bad));
    assert.equal(clean({ ...DEFAULT, look: bad }), null, "and no outfit with it");
  }
  const a = clean({ ...DEFAULT, look: { lips: "#b3264a", hair: "curls" } }), b = clean({ look: { hair: "curls", lips: "#b3264a" }, ...DEFAULT });
  assert.equal(JSON.stringify(a.look), '{"hair":"curls","lips":"#b3264a"}');
  assert.equal(wornName(a), wornName(b), "one picture for the same clothes");
  assert.notEqual(wornName(a), wornName(DEFAULT));
  assert.deepEqual(clean(DEFAULT), DEFAULT);
  assert.deepEqual(dressedAs(a, "signature").look, a.look, "still there under a set");
  assert.equal(withLook({ hair: "curls" }, { hair: null }), null);
  assert.deepEqual(withLook({ hair: "curls" }, { eyes: "#6d4329", beard: "full" }), { hair: "curls", beard: "full" }, "their own brown is no choice");
});

test("every style has its file, whole and small enough for a phone", () => {
  const files = readdirSync(DIR).map((f) => f.replace(".bin", "")).sort();
  assert.deepEqual(files, [...HAIRS.flatMap(([id]) => [id, `${id}-hat`]), "face"].sort());
  for (const f of files) {
    assert.ok(statSync(new URL(`${f}.bin`, DIR)).size < 100_000, `${f} is over 100 KB`);
    for (const { name, g } of unpack(read(f))) {
      const { position: p, normal: n, skinWeight: w } = g.attributes, i = g.index.array;
      assert.ok(p.array.every(Number.isFinite) && n.array.every(Number.isFinite), `${f} ${name}`);
      assert.ok(i.length % 3 === 0 && i.every((v) => v < p.count), `${f} ${name}: triangles`);
      g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      assert.ok(min.y > 1.1 && max.y < 2.2 && Math.max(max.x, -min.x) < 0.4, `${f} ${name} is on the head`);
      for (let v = 0; v < p.count; v += 50) assert.ok(Math.abs(w.getX(v) + w.getY(v) - 1) < 0.01);
    }
  }
  const face = new Set(unpack(read("face")).map((q) => q.name.split(".")[0]));
  for (const n of ["lid", "liner", "lash", "shadow", "brow", "freckles", "gems", "lips", "smile", "glasses", "hoops", ...BEARDS.map(([id]) => `beard-${id}`)]) assert.ok(face.has(n), n);
  assert.throws(() => unpack(read("buzz").subarray(0, 9000)));
});

const bytes = readFileSync(new URL("../public/models/skater-1.bin", import.meta.url)), model = readModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const seen = (sk) => sk.root.children.filter((m) => m.isSkinnedMesh && m.visible).map((m) => m.name);

test("a phone fetches only what's worn, and without it the skater keeps their own hair and hat", async (t) => {
  assert.deepEqual(filesFor(null), []);
  assert.deepEqual(filesFor({ eyes: "#5a9e5c" }), [], "eyes need no file");
  assert.deepEqual(filesFor({ hair: "curls" }), ["curls-hat"]);
  assert.deepEqual(filesFor({ hair: "curls", hat: "off", beard: "full" }), ["curls", "face"]);
  assert.deepEqual(filesFor({ hat: "off" }), ["bun"], "no hat and no style: the skating bun, never bald");
  const plain = seen(softSkater(model, DEFAULT)), o = { ...DEFAULT, look: { hair: "crop", hat: "off", beard: "short", lips: "#b3264a", lids: "soft" } };
  assert.ok(plain.includes("hair") && plain.includes("toque"));
  let asked = [], ok = false;
  t.mock.method(globalThis, "fetch", async (u) => {
    asked.push(u);
    if (!ok) throw new Error("no signal");
    return new Response(readFileSync(new URL(u.split("/").pop(), DIR)));
  });
  await looksReady(o);
  assert.equal(hasLook(o), false);
  assert.deepEqual(seen(softSkater(model, o)), plain, "no signal: as they were");
  ok = true;
  await looksReady(o, o);
  assert.deepEqual(asked.slice(2).sort(), ["/models/looks/crop.bin", "/models/looks/face.bin"], "asked for again, once each");
  assert.equal(hasLook(o), true);
  const now = seen(softSkater(model, o));
  for (const gone of ["hair", "toque", "pompom", "lid.l", "mouth"]) assert.ok(!now.includes(gone), gone);
  for (const n of ["look-bare", "look-beard-short", "look-lips", "look-lid.l"]) assert.ok(now.includes(n), `${n} in ${now}`);
  assert.deepEqual(seen(softSkater(model, DEFAULT)), plain, "the next skater isn't touched");
});

/* The owner, 2026-12-24: "the 3-D models looked cute before but upon adding customizations ... the cuteness went away". */
test("nothing a skater puts on makes the face hard", async (t) => {
  t.mock.method(globalThis, "fetch", async (u) => new Response(readFileSync(new URL(u.split("/").pop(), DIR))));
  const o = { ...DEFAULT, look: { eyes: "#4f95d6", hat: "off", hair: "curls", lashes: "on", shadow: "#8d5bd6", lips: "#c2202f" } };
  await looksReady(o);
  const part = (sk, n) => sk.root.children.find((m) => m.name === n), sk = softSkater(model, o), plain = softSkater(model, DEFAULT);
  for (const n of ["eye.l", "eye.r", "pupil.l", "pupil.r"]) {
    const c = part(sk, n).material.color;
    assert.ok(c.b > c.r * 1.5, `${n}: a deep shade of the blue, not black`);
  }
  assert.ok(part(plain, "iris.l").geometry.attributes.color, "the color of the eyes is darker above and lighter below");
  const box = (n) => { const g = part(sk, n).geometry; g.computeBoundingBox(); return g.boundingBox; }, eye = box("eye.l"), tall = eye.max.y - eye.min.y, wide = eye.max.x - eye.min.x;
  assert.ok(box("look-lash.l").max.y - eye.max.y < tall * 0.25 && box("look-lash.l").max.x - eye.max.x < wide * 0.35, "short lashes");
  /* A real smile, like the owner's reference faces (2026-12-25), but never wider than from the middle of one eye to the other. */
  const lips = box("look-lips"), other = box("eye.r"), apart = Math.abs((eye.max.x + eye.min.x) / 2 - (other.max.x + other.min.x) / 2);
  assert.ok(lips.max.x - lips.min.x < apart * 0.8, "a smile that fits between the eyes");
  /* No eye shadow on the eye itself, and no hair hanging in front of it. */
  const mid = { x: (eye.max.x + eye.min.x) / 2, y: (eye.max.y + eye.min.y) / 2 }, over = (n, kx, ky, see = () => true) => {
    const { position: p, color: c } = part(sk, n).geometry.attributes;
    for (let i = 0; i < p.count; i++) if (see(c, i) && p.getZ(i) > eye.min.z - 0.02 && Math.hypot((p.getX(i) - mid.x) / (wide * kx), (p.getY(i) - mid.y) / (tall * ky)) < 0.5) return true;
    return false;
  };
  assert.equal(over("look-shadow.l", 0.9, 0.9, (c, i) => c.getW(i) > 0.05), false, "eye shadow stays on the lid");
  assert.equal(over("look-bare", 1, 1), false, "curls keep clear of the eyes");
});

test("pictures of an older skater don't stay on the phone", () => {
  const src = readFileSync(new URL("../public/js/skill/pictures.js", import.meta.url), "utf8"), now = +src.match(/const DRAWN = (\d+)/)[1], at = "/skater-pictures/abc/basic-1.dip";
  assert.equal(outOfDate(`${at}-${now}`), false);
  assert.equal(outOfDate(`${at}-${now - 1}`), true);
  assert.equal(outOfDate(`${at}~320x320-night-bones-${MOVING}`), false, "a moving one goes by its own number");
  assert.equal(outOfDate(`${at}~320x320-night-${MOVING - 1}`), true);
});
