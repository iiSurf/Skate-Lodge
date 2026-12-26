/* The small faces kept on the device are only ever the right ones (the separate review, 2026-12-26). The real modules, with a
   stand-in for the graphics chip that notes which parts it was given. */
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";

const PUBLIC = new URL("../public", import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`
  const P = ${JSON.stringify(PUBLIC)};
  export async function resolve(s, c, n) {
    if (s.startsWith("/vendor/three") && !c.parentURL?.startsWith("fake:")) return { url: "fake:three", shortCircuit: true };
    if (s.startsWith("/vendor/")) return { url: P + s, shortCircuit: true };
    return n(s, c);
  }
  export async function load(u, c, n) {
    if (u !== "fake:three") return n(u, c);
    return { format: "module", shortCircuit: true, source: "export * from " + JSON.stringify(P + "/vendor/three-0.160.0/three.module.min.js") + ";" +
      "export class WebGLRenderer { constructor() { this.domElement = {}; this.debug = {}; this.info = { programs: [] }; } setSize() {} setPixelRatio() {} compile() {} dispose() {}" +
      "render(s) { globalThis.DRAWN = []; s.traverse((m) => m.isMesh && m.visible && globalThis.DRAWN.push(m.name)); } }" };
  }
`)}`);

const canvas = () => ({
  classList: { add() {} },
  getContext() {
    return { drawImage: (from) => (this.parts = from.parts || [...globalThis.DRAWN]) };
  },
  toBlob(done) {
    done({ type: "image/webp", parts: this.parts });
  },
});
const shelf = new Map();
globalThis.document = { createElement: canvas };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.caches = { open: async () => ({ match: async (k) => (shelf.has(k) ? { blob: async () => shelf.get(k) } : undefined), put: async (k, r) => void shelf.set(k, r.was), keys: async () => [...shelf.keys()].map((k) => ({ url: `http://x${k}` })), delete: async (k) => shelf.delete(k) }) };
const Real = globalThis.Response;
globalThis.Response = class extends Real { constructor(b, how) { super(b?.parts ? "picture" : b, how); this.was = b; } };
globalThis.createImageBitmap = async (b) => ({ width: 1, height: 1, parts: b.parts });
let down = null;
globalThis.fetch = async (u) => {
  if (down?.test(u)) throw new Error("no signal");
  const b = readFileSync(new URL(PUBLIC + u));
  return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
};

test("a skater drawn without the model, or without their hair, is never kept, and is drawn right once the signal is back", async () => {
  const { portraits } = await import("../public/js/pond/faces.js");
  const colors = { skin: "#e0ac88", hair: "#553322", toque: "#3355ff", jacket: "#224488", pants: "#222222", gloves: "#ffffff", skates: "#ffffff" };
  const draw = async (outfit) => {
    const c = canvas();
    await portraits([{ canvas: c, outfit }], "head");
    await new Promise((r) => setTimeout(r, 40));
    return c.parts;
  };
  down = /./;
  const plain = await draw(colors);
  assert.ok(plain.length, "a figure is still shown");
  assert.equal(shelf.size, 0, "the plain figure isn't kept");
  down = null;
  const real = await draw(colors);
  assert.notDeepEqual(real, plain, "the real one takes its place on the same page");
  assert.equal(shelf.size, 1);

  const bun = { ...colors, look: { hair: "bun" } };
  down = /looks/;
  const without = await draw(bun);
  assert.equal(shelf.size, 1, "a skater missing their hair isn't kept");
  down = null;
  const withHair = await draw(bun);
  assert.notDeepEqual(withHair, without, "their hair is there once it can be fetched");
  assert.equal(shelf.size, 2);
});
