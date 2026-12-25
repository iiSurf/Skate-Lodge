/* The stuffed animals a club wins for its skaters (the owner, 2026-12-25: "have our skater hold a stuffed animal that the user can
   choose"; design/club-challenge-toys.jpg). All ours, made of round shapes in code with a short soft fur, so the whole set weighs
   a few kilobytes. plush(id) gives one about 1 tall, sitting at y = 0, its middle on the axis, facing z. Which week each belongs to
   is in list.js. { fine: true } is for a picture of one up close; a skater holding one needs far less. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
const shape = (w, h, cw, ch) => ({ BALL: new THREE.SphereGeometry(1, w, h), CURL: new THREE.SphereGeometry(1, cw, ch) });
const FINE = shape(40, 28, 14, 10), PLAIN = shape(24, 16, 9, 6), SMALL = shape(14, 10, 6, 5), rad = (r = [0, 0, 0]) => r.map((a) => (a * Math.PI) / 180);

/* ---------- fur: thin copies of the shape, each a little further out, with holes between the hairs ---------- */
function furry(color, { long = .021, thick = 104, shells = 14, curl = 0, tip = .16 } = {}, many = 1) {
  const c = new THREE.Color(color), m = new THREE.MeshStandardMaterial({ color: c, roughness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLong: { value: long }, uThick: { value: thick }, uN: { value: shells }, uCurl: { value: curl }, uTip: { value: tip }, uMany: { value: many } });
    s.vertexShader = "uniform float uLong; uniform float uN; uniform float uMany; varying float vH; varying vec3 vP;\n" + s.vertexShader.replace("#include <begin_vertex>", "vP = position; vH = floor((float(gl_InstanceID) + 0.5) / uMany) / (uN - 1.0); vec3 transformed = position + normalize(objectNormal) * uLong * vH + vec3(0.0, -uLong * 0.18 * vH * vH, 0.0);");
    s.fragmentShader = `uniform float uThick; uniform float uCurl; uniform float uTip; varying float vH; varying vec3 vP;
      vec3 h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      ` + s.fragmentShader.replace("#include <color_fragment>", `
      vec3 pp = vP * uThick + uCurl * vec3(sin(vH * 6.0 + vP.y * 40.0), cos(vH * 6.0 + vP.x * 40.0), 0.0), cell = floor(pp); float near = 9.0; vec3 who = vec3(0.0);
      for (int x = 0; x <= 1; x++) for (int y = 0; y <= 1; y++) for (int z = 0; z <= 1; z++) { vec3 c = cell + vec3(x, y, z) - step(fract(pp), vec3(0.5)); vec3 j = h3(c + 91.7); float d = length(pp - c - 0.5 - (j - 0.5) * 0.8); if (d < near) { near = d; who = j; } }
      if (vH > 0.0 && near > 0.78 * (1.0 - vH * (0.7 + 0.5 * who.x))) discard;
      diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.75, vH)) * (0.93 + 0.14 * who.y);`)
      .replace("#include <opaque_fragment>", "float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.4); outgoingLight += diffuseColor.rgb * rim * uTip * 2.6 + diffuseColor.rgb * uTip * 0.5; \n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "plush-fur";
  m.userData = { shells };
  return m;
}
const felt = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .92, ...o });
const EYE = () => new THREE.MeshStandardMaterial({ color: "#17131c", roughness: .16, metalness: .1 }), SHINE = () => new THREE.MeshBasicMaterial({ color: "#ffffff" });

/* Every piece of one color becomes one shape, so a whole animal is a handful of things to draw. */
function kit(fine, many = 1) {
  const bins = new Map(), g = new THREE.Group(), { BALL, CURL } = fine ? FINE : many > 1 ? SMALL : PLAIN, few = (o) => (fine ? o : { ...o, shells: Math.ceil((o.shells || 14) * (many > 1 ? 0.36 : 0.6)) });
  const add = (geo, key, make, at, size, rot) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rad(rot))), new THREE.Vector3(...(Array.isArray(size) ? size : [size, size, size])));
    if (!bins.has(key)) bins.set(key, { make, list: [] });
    bins.get(key).list.push(geo.clone().applyMatrix4(m));
  };
  const k = {
    curl: CURL,
    fur: (c, at, s, rot, o = {}, geo = BALL) => add(geo, "f" + c + JSON.stringify(o), () => furry(c, few(o), many), at, s, rot),
    felt: (c, at, s, rot, geo = BALL) => add(geo, "t" + c, () => felt(c), at, s, rot),
    eye: (at, s) => { add(BALL, "e", EYE, at, [s, s * 1.08, s * .7]); add(BALL, "s", SHINE, [at[0] - s * .3, at[1] + s * .42, at[2] + s * .58], [s * .27, s * .3, s * .14]); },
    two: (f, c, at, s, rot = [0, 0, 0], ...r) => { for (const d of [1, -1]) k[f](c, [at[0] * d, at[1], at[2]], s, [rot[0], rot[1] * d, rot[2] * d], ...r); },
    eyes: (x, y, z, s) => { for (const d of [1, -1]) k.eye([x * d, y, z + .013], s * 1.12); },
    line: (c, pts, r) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 30, r, 8), "t" + c, () => felt(c), [0, 0, 0], 1),
    /* wool: little curls all over a round shape */
    wool: (c, at, s, n, r) => { for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y), v = [q * Math.cos(a), y, q * Math.sin(a)]; k.fur(c, v.map((x, j) => at[j] + x * s[j]), r * (.88 + .24 * ((i * 7) % 5) / 4), [0, 0, 0], { long: .014, thick: 70, shells: 5, tip: .2 }, CURL); } },
    /* a stitched smile, and a ribbon tied at the neck */
    smile: (y, z, w = .07, c = "#4a3030") => { z += .008; k.line(c, [[0, y + .05, z], [0, y, z + .004], [-w * .55, y - .035, z - .006], [-w, y - .012, z - .02]], .0085); k.line(c, [[0, y, z + .004], [w * .55, y - .035, z - .006], [w, y - .012, z - .02]], .0085); },
    bow: (c, y, z, R = z - .012, s = 1) => {
      const deep = "#" + new THREE.Color(c).multiplyScalar(.62).getHexString();
      add(new THREE.TorusGeometry(R, .026, 10, 48), "t" + c, () => felt(c), [0, y + .012, 0], [1.06, 1, 1.7], [90, 0, 0]);
      for (const d of [1, -1]) { k.felt(c, [.088 * d * s, y + .008, z + .035], [.085 * s, .058 * s, .034], [0, -18 * d, 14 * d]); k.felt(deep, [.075 * d * s, y + .006, z + .062], [.042 * s, .026 * s, .012], [0, -18 * d, 14 * d]); k.felt(c, [.05 * d * s, y - .085 * s, z + .034], [.03 * s, .085 * s, .013], [-8, 0, 20 * d]); }
      k.felt(deep, [0, y + .004, z + .05], [.032 * s, .036 * s, .03]);
    },
    done: () => {
      for (const { make, list } of bins.values()) {
        const pos = [], nor = [], idx = []; let at = 0;
        for (const x of list) { pos.push(...x.attributes.position.array); nor.push(...x.attributes.normal.array); for (const i of x.index.array) idx.push(i + at); at += x.attributes.position.count; }
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
        const mat = make(), n = mat.userData.shells || 0, all = (n || 1) * many, m = n || many > 1 ? new THREE.InstancedMesh(geo, mat, all) : new THREE.Mesh(geo, mat);
        if (m.isInstancedMesh) { const I = new THREE.Matrix4(); for (let i = 0; i < all; i++) m.setMatrixAt(i, I); m.frustumCulled = false; }
        g.add(m);
      }
      return g;
    },
  };
  return k;
}

/* The way most of them sit: legs out in front with their soles showing, arms a little open. */
function sitting(k, { body, belly, sole, arm = body, leg = body, wide = 1, o = {} }) {
  k.fur(body, [0, .27, 0], [.235 * wide, .27, .205], [0, 0, 0], o);
  if (belly) k.fur(belly, [0, .25, .075], [.165 * wide, .195, .15], [0, 0, 0], o);
  k.two("fur", leg, [.17 * wide, .1, .17], [.098, .1, .17], [-6, 24, 0], o);
  if (sole) k.two("felt", sole, [.243 * wide, .118, .345], [.062, .068, .016], [-8, 24, 0]);
  k.two("fur", arm, [.235 * wide, .33, .07], [.072, .155, .078], [-34, 0, 46], o);
}

export const PLUSH = {
  teddy: (k) => {
    const c = "#b8753a", l = "#f0cf9c";
    sitting(k, { body: c, belly: l, sole: l });
    k.fur(c, [0, .7, .01], [.265, .24, .235]); k.two("fur", c, [.2, .885, -.01], [.092, .092, .055], [0, 10, -20]); k.two("felt", l, [.203, .885, .048], [.054, .054, .014], [0, 14, -20]);
    k.fur(l, [0, .64, .185], [.125, .098, .085]); k.felt("#40262a", [0, .69, .285], [.045, .032, .026]); k.smile(.625, .29); k.eyes(.108, .745, .232, .03); k.bow("#e0403e", .468, .175);
  },
  bunny: (k) => {
    const c = "#f3e6dc", p = "#f6a9b6";
    sitting(k, { body: c, belly: "#fffaf4", sole: p });
    k.fur(c, [0, .69, .01], [.235, .225, .215]); k.two("fur", c, [.255, .62, .03], [.08, .235, .05], [6, 0, 17]); k.two("felt", p, [.262, .595, .085], [.045, .165, .014], [6, 0, 17]);
    k.fur("#fffaf4", [0, .635, .17], [.1, .075, .068]); k.felt("#e87f93", [0, .675, .245], [.032, .023, .02]); k.smile(.62, .245, .055); k.eyes(.1, .735, .205, .029); k.fur("#fffaf4", [.13, .15, -.155], .072); k.bow("#6a4bd6", .468, .165);
  },
  elephant: (k) => {
    const c = "#8fa6c8", p = "#f3b3c1";
    sitting(k, { body: c, belly: "#c9d6ea", sole: p });
    k.fur(c, [0, .7, 0], [.235, .225, .21]); k.two("fur", c, [.315, .72, -.03], [.17, .2, .042], [0, 24, 0]); k.two("felt", p, [.322, .715, .012], [.112, .138, .016], [0, 24, 0]);
    for (const [y, z, r] of [[.665, .19, .08], [.605, .245, .07], [.545, .282, .062], [.492, .318, .056], [.468, .37, .051], [.488, .42, .048], [.532, .44, .046]]) k.fur(c, [0, y, z], r); k.felt(p, [0, .568, .443], [.027, .013, .027]);
    k.eyes(.115, .74, .188, .028); k.line("#54678a", [[-.13, .6, .165], [-.105, .572, .185], [-.07, .565, .2]], .008); k.line("#54678a", [[.13, .6, .165], [.105, .572, .185], [.07, .565, .2]], .008); k.bow("#ffb830", .895, .1, .02, .95);
  },
  orca: (k) => {
    const c = "#262b3d", w = "#fdfbf5";
    k.fur(c, [0, .47, 0], [.3, .47, .27]); k.fur(w, [0, .31, .085], [.215, .3, .212]); k.two("fur", w, [.185, .755, .13], [.05, .085, .05], [-22, 40, -26]);
    k.two("fur", c, [.33, .4, .06], [.17, .068, .1], [0, -18, -38]); k.fur(c, [0, .72, -.27], [.045, .2, .11], [38, 0, 0]); k.two("fur", c, [.17, .06, -.12], [.19, .05, .1], [0, 28, 0]);
    k.eyes(.12, .645, .238, .027); k.line("#6e7596", [[-.085, .572, .284], [-.04, .545, .298], [0, .538, .302], [.04, .545, .298], [.085, .572, .284]], .0085); k.two("felt", "#f59aa8", [.17, .575, .262], [.03, .018, .01], [0, 30, 0]);
  },
  lamb: (k) => {
    const wool = "#fff8ec", f = "#e2c3a4";
    k.felt(wool, [0, .28, 0], [.205, .235, .18]); k.wool(wool, [0, .28, 0], [.2, .225, .175], 74, .052); k.two("fur", f, [.17, .09, .19], [.075, .08, .15], [-6, 24, 0]); k.two("felt", "#7c5647", [.225, .105, .335], [.055, .062, .022], [-8, 24, 0]); k.two("fur", f, [.235, .33, .08], [.056, .14, .06], [-34, 0, 46]);
    k.felt(wool, [0, .75, -.03], [.2, .185, .175]); k.wool(wool, [0, .755, -.035], [.195, .18, .17], 60, .05); for (const [x, y] of [[0, .87], [.07, .86], [-.07, .86], [.03, .83], [-.035, .835]]) k.fur(wool, [x, y, .12], .045, [0, 0, 0], { long: .014, thick: 70, shells: 5, tip: .2 }, k.curl); k.fur(f, [0, .67, .1], [.168, .175, .135]); k.two("fur", f, [.25, .705, .02], [.105, .045, .035], [0, -10, -24]);
    k.felt("#8a5a52", [0, .64, .243], [.03, .02, .016]); k.smile(.59, .24, .048); k.eyes(.085, .705, .215, .026); k.bow("#3aa6d8", .462, .165);
  },
  puppy: (k) => {
    const c = "#e9c28c", d = "#8a552f", w = "#fff6e6";
    sitting(k, { body: c, belly: w, sole: "#f0a999" });
    k.fur(c, [0, .7, .01], [.25, .225, .225]); k.fur(w, [0, .77, .1], [.055, .14, .135]); k.two("fur", d, [.25, .69, .01], [.075, .17, .055], [4, 6, 22]); k.fur(w, [0, .635, .18], [.125, .092, .095]);
    k.felt("#2c1f24", [0, .695, .282], [.046, .033, .028]); k.smile(.625, .292); k.felt("#ee7f8a", [0, .572, .272], [.03, .042, .014], [-18, 0, 0]); k.eyes(.108, .74, .222, .029); k.fur(d, [.17, .15, -.17], [.048, .048, .12], [28, 128, 0]); k.bow("#2f7de0", .468, .175);
  },
  octopus: (k) => {
    const c = "#ff8d74", l = "#ffc9b6";
    k.fur(c, [0, .6, 0], [.315, .325, .3]); k.two("felt", "#ff6f7f", [.2, .5, .245], [.042, .026, .012], [0, 38, 0]);
    for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4, s = Math.sin(a), z = Math.cos(a); const back = z < 0 ? .52 : 1; for (const [r, y, w] of [[.17, .3, .1], [.24, .2, .092], [.31, .12, .084], [.375, .085, .076], [.43, .1, .066]]) k.fur(c, [s * r, y, z * r * back], w); k.felt(l, [s * .475, .125, z * .475 * back], [.03, .036, .03]); }
    k.eyes(.11, .575, .278, .034); k.line("#8c3a35", [[-.045, .5, .31], [0, .478, .316], [.045, .5, .31]], .009); k.bow("#ffd34d", .875, .14, .02, 1);
  },
  dino: (k) => {
    const c = "#5fbf86", l = "#d9f2b8", s = "#ffb14a";
    sitting(k, { body: c, belly: l, sole: l }); k.fur(c, [0, .7, -.005], [.215, .215, .2]); k.fur(c, [0, .645, .165], [.155, .115, .125]); for (const [x, z, w] of [[.07, -.17, .1], [.17, -.185, .088], [.26, -.155, .074], [.325, -.095, .06], [.36, -.03, .046]]) k.fur(c, [x, w * .95, z], w);
    for (const [y, z, r, t] of [[.95, -.03, .062, -8], [.87, -.155, .066, -42], [.72, -.225, .062, -70], [.45, -.2, .06, -70], [.3, -.215, .056, -80]]) k.felt(s, [0, y, z], [.022, r * 1.15, r], [t, 0, 0]);
    k.two("felt", "#2f7a55", [.045, .69, .292], [.011, .013, .008]); k.line("#2f6b4c", [[-.09, .625, .27], [-.04, .598, .302], [0, .592, .308], [.04, .598, .302], [.09, .625, .27]], .0085); k.eyes(.118, .765, .16, .031); k.two("felt", "#ff9d8c", [.13, .655, .228], [.026, .017, .01], [0, 42, 0]); k.bow("#ff6a4d", .462, .165);
  },
  moose: (k) => {
    const c = "#8a5a3c", l = "#dcb58a", a = "#f0d3a0";
    sitting(k, { body: c, belly: l, sole: l }); k.fur(c, [0, .71, -.01], [.2, .205, .19]); k.fur(l, [0, .61, .15], [.15, .12, .13]); k.two("fur", c, [.215, .775, -.02], [.075, .038, .03], [0, 0, 12]);
    k.two("felt", a, [.2, .94, -.03], [.115, .042, .035], [0, 0, 32]); k.two("felt", a, [.315, 1.03, -.03], [.075, .06, .032], [0, 0, 58]); for (const [x, y, r] of [[.21, 1.03, 8], [.28, 1.11, 4], [.365, 1.12, -14], [.395, 1.05, -48]]) k.two("felt", a, [x, y, -.03], [.028, .068, .03], [0, 0, r]);
    k.two("felt", "#5a3626", [.05, .645, .284], [.017, .021, .012]); k.smile(.555, .272, .06); k.eyes(.09, .755, .163, .027); k.bow("#2fa36b", .468, .17);
  },
};
/* How a toy is held differently from the teddy bear, in metres: low, further down in the arms, so antlers never poke a chin; hands, up
   and out from there, so they rest on it and not in it. */
export const FIT = { moose: { low: 0.1 }, lamb: { low: 0.035 }, dino: { low: 0.035 }, octopus: { hands: [-0.012, 0.095] } };
export function plush(id, { fine = false } = {}) {
  const k = kit(fine);
  PLUSH[id](k);
  return k.done();
}
/* Many of one animal at once, for the toy toss: put(i, matrix) moves one, and thin(true) leaves the fur off, for a reflection. */
export function crowd(id, many) {
  const k = kit(false, many);
  PLUSH[id](k);
  const g = k.done(), layers = g.children.map((m) => m.count / many);
  return {
    g,
    put: (i, matrix) => g.children.forEach((m, j) => { for (let n = 0; n < layers[j]; n++) m.setMatrixAt(n * many + i, matrix); m.instanceMatrix.needsUpdate = true; }),
    thin: (on) => g.children.forEach((m, j) => (m.count = on ? many : many * layers[j])),
  };
}
export const isPlush = (id) => Object.hasOwn(PLUSH, id || "");
/* Its shapes and colors, given back. */
export const dropPlush = (g) => g.traverse((m) => m.isMesh && (m.geometry.dispose(), m.material.dispose(), m.isInstancedMesh && m.dispose()));
