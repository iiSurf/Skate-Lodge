/* Hair, eyes, makeup, beards and the rest of a skater's look (the owner, 2026-12-24, design/skater-hair.jpg and
   skater-look.jpg), put on the skater in soft.js. The shapes come from design/blender/hair.py, made small by small.mjs:
   a file for each hairstyle, one more for it under the hat, and one for the face. Each is fetched only when somebody on
   the page wears it. What may be chosen is in lookbook.js. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { cleanLook } from "./lookbook.js";

const FACE = ["lashes", "liner", "brows", "shadow", "lips", "gems", "beard", "freckles", "glasses", "hoops", "lids"];
const parts = new Map(), coming = new Map();

/* What this look needs from the files: its hair (a skater with no hat and no style of their own wears the skating bun). */
const styleOf = (k) => k.hair || (k.hat === "off" ? "bun" : null);
export function filesFor(look) {
  const k = cleanLook(look);
  if (!k) return [];
  const s = styleOf(k);
  return [...(s ? [k.hat === "off" ? s : `${s}-hat`] : []), ...(FACE.some((x) => k[x]) ? ["face"] : [])];
}

/* A file as points and triangles again: the other half of design/blender/small.mjs. Throws if it isn't whole. */
export function unpack(bytes) {
  const b = new Uint8Array(bytes), len = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + len))), top = 2 ** head.bits - 1;
  let at = 4 + len;
  const take = (n) => {
    if (at + n > b.length) throw new Error("short file");
    return b.subarray(at, (at += n));
  };
  return head.parts.map((p) => {
    const pos = new Float32Array(p.n * 3), skin = new Uint8Array(p.n * 4), w = new Uint8Array(p.n * 4), shade = new Uint8Array(p.n * 4).fill(255);
    for (let a = 0; a < 3; a++) {
      const lo = take(p.n), hi = take(p.n);
      for (let i = 0, q = 0; i < p.n; i++) {
        const z = lo[i] | (hi[i] << 8);
        q += z & 1 ? -((z + 1) >> 1) : z >> 1;
        pos[i * 3 + a] = p.lo[a] + (q / top) * p.size[a];
      }
    }
    const s = take(p.n), torso = p.long ? take(p.n) : null;
    for (let i = 0, v = 0; i < p.n; i++) {
      v = (v + s[i]) & 255;
      if (p.fade) shade[i * 4 + 3] = v; // thin places fade out
      else shade[i * 4] = shade[i * 4 + 1] = shade[i * 4 + 2] = v; // and the grooves between locks are darker
      skin[i * 4] = 3; // the head carries it; the ends of long hair rest on the shoulders
      skin[i * 4 + 1] = 1;
      w[i * 4 + 1] = torso ? torso[i] : 0;
      w[i * 4] = 255 - w[i * 4 + 1];
    }
    const lo = take(p.t * 3), hi = take(p.t * 3), tri = new Uint16Array(p.t * 3);
    for (let i = 0, next = 0; i < tri.length; i++) {
      const v = next - (lo[i] | (hi[i] << 8));
      if (v < 0 || v >= p.n) throw new Error("broken file");
      tri[i] = v;
      if (v === next) next++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(skin, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(w, 4, true));
    g.setAttribute("color", new THREE.BufferAttribute(shade, 4, true));
    g.setIndex(new THREE.BufferAttribute(tri, 1));
    g.computeVertexNormals();
    return { name: p.name, fade: Boolean(p.fade), g };
  });
}
const inflate = async (r) => {
  const buf = await r.arrayBuffer(), b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf; // opened on the way by the browser already
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
};
async function get(name) {
  if (parts.has(name)) return;
  if (!coming.has(name)) coming.set(name, fetch(`/models/looks/${name}.bin`, { signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? inflate(r) : Promise.reject(new Error(String(r.status)))))
    .then((b) => parts.set(name, unpack(b)))
    .catch(() => {}) // drawn without it, and asked for again next time
    .finally(() => coming.delete(name)));
  await coming.get(name);
}
/* Before a skater is made: what they wear is here (or couldn't be had). Any number of outfits. */
export const looksReady = (...outfits) => Promise.all([...new Set(outfits.flatMap((o) => filesFor(o?.look)))].map(get));
export const hasLook = (outfit) => filesFor(outfit?.look).every((n) => parts.has(n));

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const M = (color, roughness = 0.6, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, vertexColors: true, ...more });
const plain = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1 });
const thin = (color, roughness = 0.7) => M(color, roughness, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });

/* Puts the look on a skater made by softSkater(). Only what has arrived is drawn, so nobody is ever left bald. */
export function putLook(root, skeleton, outfit) {
  const k = cleanLook(outfit.look);
  if (!k) return;
  const on = (n) => root.children.find((m) => m.name === n), hide = (...a) => a.forEach((n) => { const m = on(n); if (m) m.visible = false; });
  const add = (q, mat, order = 0) => {
    const m = new THREE.SkinnedMesh(q.g, mat);
    m.name = `look-${q.name}`;
    m.bind(skeleton, new THREE.Matrix4());
    m.frustumCulled = false;
    m.renderOrder = order;
    root.add(m);
  };
  const { hair, skin } = outfit, bare = k.hat === "off", style = styleOf(k), locks = style && parts.get(bare ? style : `${style}-hat`);
  if (locks) {
    hide("hair");
    if (bare) hide("toque", "pompom");
    for (const q of locks) add(q, M(hair, q.fade ? 0.8 : 0.5, q.fade ? { transparent: true } : {}));
  }
  /* The ring round the color and the middle of the eye are a deep shade of it, never black: a black ring made a stare of a
     soft face (the owner, 2026-12-24: "the cuteness of the 3-D models went away"). */
  if (k.eyes) for (const [n, mat] of [["iris", () => M(k.eyes, 0.8, { emissive: k.eyes, emissiveIntensity: 0.1 })], ["eye", () => plain(mix(k.eyes, "#1d1219", 0.8))], ["pupil", () => plain(mix(k.eyes, "#1d1219", 0.88))]])
    for (const m of [on(`${n}.l`), on(`${n}.r`)]) if (m) m.material = mat();
  if (k.cheeks) for (const n of ["blush.l", "blush.r"]) {
    const m = on(n);
    if (m) (m.material = m.material.clone()).color = mix(skin, k.cheeks, 0.85);
  }
  const face = parts.get("face");
  if (!face) return;
  const wear = (n, mat, order) => face.filter((q) => q.name === n || q.name.startsWith(`${n}.`)).forEach((q) => add(q, mat(q), order));
  if (k.lids) {
    hide("lid.l", "lid.r");
    wear("lid", () => M("#1d1517", 1), 3);
  }
  if (k.shadow) wear("shadow", () => thin(mix(skin, k.shadow, 0.85), 0.7), 1);
  if (k.liner) wear("liner", () => M("#241619", 0.9), 3);
  if (k.lashes) wear("lash", () => M("#241619", 0.9, { side: THREE.DoubleSide }), 4);
  if (k.lips) {
    hide("mouth", "lip");
    wear("lips", () => M(mix(skin, k.lips, 0.8), 0.5), 2);
    wear("laughlips", () => M(mix(skin, k.lips, 0.8), 0.5), 3);
    wear("smile", () => M(mix(k.lips, "#2a0d10", 0.45)), 3);
  }
  if (k.freckles) wear("freckles", () => thin(mix(skin, "#7a3a1c", 0.62)), 1);
  if (k.gems) wear("gems", () => M("#ffffff", 0.12, { emissive: "#cfe4ff", emissiveIntensity: 0.35 }), 4);
  if (k.brows) {
    hide("brow.l", "brow.r");
    wear("brow", () => M(mix(hair, "#1b1210", 0.35), 0.9), 2);
  }
  if (k.beard) wear(`beard-${k.beard}`, (q) => (q.fade ? thin(mix(hair, skin, 0.12)) : M(mix(hair, "#1b1210", 0.12), 0.7)), k.beard === "stubble" ? 1 : 0);
  if (k.glasses) wear("glasses", () => M("#22283a", 0.3), 0);
  if (k.hoops) wear("hoops", () => M("#e8b04a", 0.25, { metalness: 0.6 }), 0);
}
