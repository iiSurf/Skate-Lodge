/* The new 3-D skater (skill/soft.js, 2026-12-22): the real file of shapes, read and posed with the real poses. Its legs are
   shorter than the skater's in skater.js, so what matters is that a skate meant to be on the ice still is. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

const PUB = new URL("../public/", import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) { return n(s.startsWith("/vendor/") ? ${JSON.stringify(PUB)} + s.slice(1) : s, c); }`)}`);
const { readModel, softSkater, poseSoft, loadModel } = await import("../public/js/skill/soft.js");
const { skater, pose, POSES } = await import("../public/js/skill/skater.js");
const { poseOf, poseOn } = await import("../public/js/skill/poses.js");
const { DEFAULT } = await import("../public/js/skill/outfit.js");
const { CARDS } = await import("../public/js/skill/cards.js");
const THREE = await import("/vendor/three-0.160.0/three.module.min.js");

const bytes = readFileSync(new URL("../public/models/skater-1.bin", import.meta.url));
const file = () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const model = readModel(file());
const names = [...new Set([...Object.keys(POSES), ...Object.values(CARDS).flatMap((c) => c.keys.map((k) => k[1])).filter((k) => typeof k === "string")])];
const y = (o) => (o.updateWorldMatrix(true, false), new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).y * 100);

test("the file is whole: every part has finite points, whole triangles and weights that add up", () => {
  assert.ok(model.parts.length > 5);
  for (const { name, g } of model.parts) {
    const n = g.attributes.position.count, w = g.attributes.skinWeight, i = g.index.array;
    assert.ok(g.attributes.position.array.every(Number.isFinite), name);
    assert.ok(i.length % 3 === 0 && i.every((v) => v < n), `${name}: triangles`);
    for (let v = 0; v < n; v++) assert.ok(Math.abs(w.getX(v) + w.getY(v) + w.getZ(v) + w.getW(v) - 1) < 0.03, `${name}: weights at ${v}`);
    assert.ok(g.attributes.skinIndex.array.every((b) => b < model.head.bones.length), `${name}: joints`);
  }
});

/* The lowest point of a skate (its blade, boot and laces), in centimetres above the ice. */
const parts = (p, side) => { const out = []; p.root.traverse((m) => m.isSkinnedMesh && m.name.endsWith(`.${side}`) && !/mitten/.test(m.name) && out.push(m)); return out; };
const low = (p, side) => {
  let l = Infinity;
  const v = new THREE.Vector3();
  p.root.updateMatrixWorld(true);
  for (const m of parts(p, side)) for (let i = 0; i < m.geometry.attributes.position.count; i += 3) l = Math.min(l, m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y);
  return l * 100;
};

test("a skate near the ice is as high as in the skater the poses were made on, or on the ice where that one sank into it", () => {
  const a = skater(DEFAULT), b = softSkater(model, DEFAULT);
  let near = 0;
  for (const name of names) {
    const q = poseOf(name);
    pose(a, q);
    a.root.position.y = q.root?.y || 0;
    a.root.updateMatrixWorld(true);
    poseSoft(b, q);
    for (const side of ["l", "r"]) {
      const was = new THREE.Box3().setFromObject(a[`${side}ft`], true).min.y * 100, is = low(b, side);
      if (was > 6) continue;
      near++;
      assert.ok(is > -0.8, `${name} ${side}: ${is.toFixed(1)} cm, in the ice`);
      assert.ok(Math.abs(is - Math.max(0, was)) < 1.5, `${name} ${side}: meant ${was.toFixed(1)} cm, is ${is.toFixed(1)} cm`);
    }
  }
  assert.ok(names.length >= 40 && near >= 60, `${names.length} poses, ${near} skates`);
});

test("no skate goes into the ice at any moment of any card, and nothing jerks", () => {
  const p = softSkater(model, DEFAULT), v = new THREE.Vector3();
  const heights = (q) => {
    poseSoft(p, q);
    p.root.updateMatrixWorld(true);
    return ["l", "r"].map((n) => model.under[n].reduce((l, u) => Math.min(l, v.copy(u).applyMatrix4(p[`${n}ft`].matrixWorld).y), Infinity) * 100);
  };
  for (const [id, card] of Object.entries(CARDS)) {
    let last = null;
    for (let i = 0; i <= 200; i++) {
      const y = heights(poseOn(card, i / 200).q);
      assert.ok(Math.min(...y) > -0.3, `${id} at ${i / 200}: ${Math.min(...y).toFixed(1)} cm`);
      if (last) assert.ok(Math.max(Math.abs(y[0] - last[0]), Math.abs(y[1] - last[1])) < 22, `${id} at ${i / 200}: a skate jumps from ${last.map((x) => x.toFixed(1))} to ${y.map((x) => x.toFixed(1))} cm`);
      last = y;
    }
  }
});

test("standing, the blades touch the ice, and the outfit's colours are the skater's own", () => {
  const p = softSkater(model, { ...DEFAULT, jacket: "#c8402f" }, { edges: true });
  poseSoft(p, poseOf("stand"));
  p.root.updateMatrixWorld(true);
  let low = Infinity;
  const v = new THREE.Vector3(), colours = [], edges = [];
  p.root.traverse((m) => {
    if (m.userData.edge) edges.push(m.userData.edge);
    if (!m.isSkinnedMesh) return;
    colours.push(m.material.color.getHexString());
    for (let i = 0; i < m.geometry.attributes.position.count; i++) low = Math.min(low, m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y);
  });
  assert.ok(Math.abs(low * 100) < 1, `the lowest point is ${(low * 100).toFixed(2)} cm from the ice`);
  assert.ok(colours.includes("c8402f"));
  assert.deepEqual(edges.sort(), ["in", "in", "out", "out"]);
});

test("a cut-short file is refused, and one that can't be had gives null, so the card draws today's skater", async () => {
  assert.throws(() => readModel(file().slice(0, 5000)));
  const real = globalThis.fetch;
  try {
    for (const answer of [async () => { throw new Error("offline"); }, async () => new Response("no", { status: 404 }), async () => new Response(file().slice(0, 5000))]) {
      globalThis.fetch = answer;
      assert.equal(await loadModel(), null);
    }
    globalThis.fetch = async () => new Response(file());
    assert.ok((await loadModel()).parts.length > 5, "and it is asked for again");
  } finally {
    globalThis.fetch = real;
  }
});

test("the others on a card (a partner, a team) stand on the ice in real places at every moment, and there's room for them", async () => {
  const { matesOn, mateOutfit, roomFor, middle } = await import("../public/js/skill/mates.js");
  let cards = 0;
  for (const [id, c] of Object.entries(CARDS)) {
    const first = matesOn(c, 0);
    if (!first.length) continue;
    cards += 1;
    for (let k = 0; k <= 40; k++) {
      const all = matesOn(c, k / 40);
      assert.equal(all.length, first.length, `${id}: nobody comes or goes`);
      for (const m of all) for (const v of [m.x, m.z]) assert.ok(Number.isFinite(v) && Math.abs(v) < 40, `${id} at ${k / 40}`);
    }
    const room = roomFor(c);
    assert.ok(room.wide > 0 && room.wide < 12, `${id}: ${room.wide}`);
    assert.ok(mateOutfit(0, {}));
    assert.ok(middle({ x: 0, z: 0 }, first).every(Number.isFinite));
  }
  assert.ok(cards > 60, String(cards));
});
