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
const { poseOf } = await import("../public/js/skill/poses.js");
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

test("a foot near the ice is as high as in the skater the poses were made on, in every pose", () => {
  const a = skater(DEFAULT), b = softSkater(model, DEFAULT);
  let near = 0;
  for (const name of names) {
    const q = poseOf(name);
    pose(a, q);
    a.root.position.y = q.root?.y || 0;
    poseSoft(b, q);
    for (const f of ["lft", "rft"]) {
      const want = y(a[f]), is = y(b[f]);
      if (want > 27) continue; // standing, an ankle is 20 cm up: this is a skate within about 7 cm of the ice
      near++;
      assert.ok(Math.abs(want - is) < 1, `${name} ${f}: meant ${want.toFixed(1)} cm, is ${is.toFixed(1)} cm`);
    }
  }
  assert.ok(names.length >= 40 && near >= 50, `${names.length} poses, ${near} feet`);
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
