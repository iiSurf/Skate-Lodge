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
  const bins = new Map(), g = new THREE.Group(), whole = new THREE.Matrix4(), part = new THREE.Matrix4();
  const { BALL, CURL } = fine ? FINE : many > 1 ? SMALL : PLAIN, few = (o) => (fine ? o : { ...o, shells: Math.ceil((o.shells || 14) * (many > 1 ? 0.36 : 0.6)) });
  const add = (geo, key, make, at, size, rot) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rad(rot))), new THREE.Vector3(...(Array.isArray(size) ? size : [size, size, size])));
    m.premultiply(part).premultiply(whole);
    if (!bins.has(key)) bins.set(key, { make, list: [] });
    bins.get(key).list.push(geo.clone().applyMatrix4(m));
  };
  const k = {
    curl: CURL,
    fur: (c, at, s, rot, o = {}, geo = BALL) => add(geo, "f" + c + JSON.stringify(o), () => furry(c, few(o), many), at, s, rot),
    felt: (c, at, s, rot, geo = BALL) => add(geo, "t" + c, () => felt(c), at, s, rot),
    eye: (at, s) => { add(BALL, "e", EYE, at, [s, s * 1.08, s * .7]); add(BALL, "s", SHINE, [at[0] - s * .3, at[1] + s * .42, at[2] + s * .58], [s * .27, s * .3, s * .14]); },
    two: (f, c, at, s, rot = [0, 0, 0], ...r) => { for (const d of [1, -1]) k[f](c, [at[0] * d, at[1], at[2]], s, [rot[0], rot[1] * d, rot[2] * d], ...r); },
    /* The whole animal's size, and its head made bigger from the neck up, with everything fn puts on it. */
    size: (n) => whole.makeScale(n, n, n),
    head: (n, y, fn) => { part.makeTranslation(0, y * (1 - n), 0).multiply(new THREE.Matrix4().makeScale(n, n, n)); fn(); part.identity(); },
    /* Two big low eyes and pink cheeks, resting on the round head at c, r. */
    face: (c, r, { x = .13, y, s = .037, cx = x + .07, cy = y - .075, blush = "#ff8f9f", big = 1, out = .02 }) => {
      const on = (px, py) => { const q = [px / r[0], (py - c[1]) / r[1]], z = Math.sqrt(Math.max(.02, 1 - q[0] ** 2 - q[1] ** 2)), n = new THREE.Vector3(q[0] / r[0], q[1] / r[1], z / r[2]).normalize(); return { z: c[2] + z * r[2], n }; };
      k.eyes(x, y, on(x, y).z + out - .013, s);
      const { z, n } = on(cx, cy);
      for (const d of [1, -1]) k.felt(blush, [(cx + n.x * out) * d, cy + n.y * out, z + n.z * out], [.038 * big, .024 * big, .01], [Math.atan2(-n.y, n.z) * 45, Math.asin(n.x) * 45 * d, 0]);
    },
    eyes: (x, y, z, s) => { for (const d of [1, -1]) k.eye([x * d, y, z + .013], s * 1.12); },
    line: (c, pts, r) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 30, r, 8), "t" + c, () => felt(c), [0, 0, 0], 1),
    /* A soft arm along pts, from a thick start to a thinner round end. */
    limb: (c, pts, from, to, o = {}) => {
      const way = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), [along, round] = fine ? [26, 18] : many > 1 ? [8, 7] : [16, 11], g = new THREE.TubeGeometry(way, along, 1, round), P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3();
      for (let i = 0; i <= along; i++) {
        const t = i / along, end = Math.max(0, (t - .8) / .2), r = (from + (to - from) * t) * Math.sqrt(Math.max(0, 1 - end * end)), mid = way.getPointAt(t), dir = way.getTangentAt(t);
        for (let j = 0; j <= round; j++) { const at = i * (round + 1) + j; n.fromBufferAttribute(N, at); v.copy(mid).addScaledVector(n, Math.max(.0005, r)); P.setXYZ(at, v.x, v.y, v.z); n.multiplyScalar(Math.sqrt(Math.max(0, 1 - end * end))).addScaledVector(dir, end).normalize(); N.setXYZ(at, n.x, n.y, n.z); }
      }
      add(g, "f" + c + JSON.stringify(o), () => furry(c, few(o), many), [0, 0, 0], 1);
    },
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
    /* A tiny mouth right on the face; a ribbon pinned to the head; a knitted hat. */
    small: (y, z, c) => k.line(c, [[-.034, y, z], [-.017, y - .021, z + .002], [0, y - .006, z + .004], [.017, y - .021, z + .002], [.034, y, z]], .0085),
    tie: (c, deep, [x, y, z], tilt, s = 1) => {
      const [q] = rad([tilt]), at = (dx, up = 0, dz = 0) => [x + dx * s * Math.cos(q), y + dx * s * Math.sin(q) + up, z + dz * s];
      for (const d of [1, -1]) k.felt(c, at(.075 * d), [.074 * s, .055 * s, .036 * s], [-24, 0, tilt + 14 * d]), k.felt(deep, at(.066 * d, -.004, .029), [.038 * s, .025 * s, .012 * s], [-24, 0, tilt + 14 * d]);
      k.felt(deep, at(0, 0, .02), [.031 * s, .035 * s, .03 * s]);
    },
    hat: (c, band, [x, y, z], [w, h, d], tilt) => {
      const [q] = rad([tilt]), knit = { long: .012, thick: 80 }, at = (a, up) => [x + a * Math.cos(q) - up * Math.sin(q), y + a * Math.sin(q) + up * Math.cos(q)];
      k.fur(c, [...at(0, h * .12), z], [w, h, d], [0, 0, tilt], knit);
      for (let i = 0; i < 26; i++) { const a = i / 13 * Math.PI; k.fur(band, [...at(Math.sin(a) * w * 1.05, 0), z + Math.cos(a) * d * 1.05], [.046, .05, .042], [0, 0, 0], knit, CURL); }
      k.fur(band, [...at(0, h * 1.16), z], .07, [0, 0, 0], { long: .026, thick: 80 });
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

/* Heads are big, eyes are big and low, cheeks are pink and mouths are small (the owner, 2026-12-25, of the octopus: "looks cute now! I hope
   the other stuffed animals have the same level of detail"). */
export const PLUSH = {
  teddy: (k) => {
    const c = "#c07f45", l = "#f6d9ab", h = [0, .7, .01], r = [.275, .24, .24];
    k.size(.93); sitting(k, { body: c, belly: l, sole: l });
    k.head(1.22, .47, () => {
      k.fur(c, h, r); k.two("fur", c, [.205, .885, -.01], [.098, .096, .06], [0, 10, -20]); k.two("felt", l, [.208, .884, .062], [.054, .054, .014], [0, 14, -20]);
      k.fur(l, [0, .622, .19], [.108, .082, .08]); k.felt("#40262a", [0, .662, .28], [.04, .028, .024]); k.smile(.605, .283, .046); k.face(h, r, { x: .134, y: .69 });
    });
    k.bow("#e8504c", .452, .175);
  },
  bunny: (k) => {
    const c = "#f6eae1", p = "#f9b3bf", h = [0, .69, .01], r = [.25, .23, .225];
    k.size(.94); sitting(k, { body: c, belly: "#fffaf4", sole: p });
    k.head(1.24, .47, () => {
      k.fur(c, h, r); k.two("fur", c, [.272, .63, .03], [.085, .235, .055], [6, 0, 19]); k.two("felt", p, [.281, .605, .098], [.046, .165, .014], [6, 0, 19]);
      k.fur("#fffaf4", [0, .612, .186], [.09, .064, .066]); k.felt("#ef7f96", [0, .645, .25], [.03, .021, .019]); k.smile(.597, .25, .038); k.face(h, r, { x: .124, y: .675 });
    });
    k.fur("#fffaf4", [.13, .15, -.155], .085); k.bow("#7a5af0", .452, .165);
  },
  elephant: (k) => {
    const c = "#9db4d8", p = "#f9bccb", h = [0, .7, 0], r = [.255, .235, .225];
    k.size(.94); sitting(k, { body: c, belly: "#d6e2f4", sole: p });
    k.head(1.22, .47, () => {
      k.fur(c, h, r); k.two("fur", c, [.335, .705, -.03], [.18, .2, .046], [0, 24, 0]); k.two("felt", p, [.348, .7, .032], [.112, .134, .016], [0, 24, 0]);
      k.limb(c, [[0, .665, .15], [0, .628, .25], [0, .555, .3], [0, .515, .37], [0, .55, .435], [0, .6, .44]], .076, .05); k.face(h, r, { x: .137, y: .69, cx: .19 });
      k.line("#5d7298", [[-.1, .575, .2], [-.082, .558, .21], [-.06, .562, .218]], .007); k.line("#5d7298", [[.1, .575, .2], [.082, .558, .21], [.06, .562, .218]], .007); k.tie("#ffb830", "#d98e12", [.13, .905, .09], -24, .95);
    });
  },
  orca: (k) => {
    const c = "#3a4674", w = "#fffdf8", h = [0, .46, 0], r = [.365, .45, .335];
    k.fur(c, h, r); k.fur(w, [0, .25, .1], [.265, .245, .255]); k.two("fur", w, [.262, .622, .168], [.07, .085, .06], [-20, 48, -38]);
    k.two("fur", c, [.385, .35, .07], [.17, .072, .1], [0, -18, -34]); k.fur(c, [0, .55, -.35], [.05, .17, .11], [44, 0, 0]); k.limb(c, [[0, .14, -.2], [0, .09, -.32], [0, .1, -.4]], .12, .07); k.two("fur", c, [.13, .1, -.44], [.16, .045, .085], [0, 28, 0]);
    k.face(h, r, { x: .15, y: .5, s: .046, cx: .236, cy: .425, big: 1.15 }); k.small(.448, .366, "#f7dbe8");
    k.hat("#45c4b0", "#fff3d6", [.035, .79, -.02], [.225, .19, .21], -11);
  },
  lamb: (k) => {
    const wool = "#fff8ec", f = "#f0d3b6", h = [0, .665, .1], r = [.185, .175, .15], soft = { long: .014, thick: 70, shells: 5, tip: .2 };
    k.size(.94); k.felt(wool, [0, .28, 0], [.205, .235, .18]); k.wool(wool, [0, .28, 0], [.2, .225, .175], 74, .052); k.two("fur", f, [.17, .09, .19], [.08, .085, .15], [-6, 24, 0]); k.two("felt", "#a87565", [.225, .105, .34], [.055, .062, .022], [-8, 24, 0]); k.two("fur", f, [.235, .33, .08], [.06, .14, .064], [-34, 0, 46]);
    k.head(1.25, .47, () => {
      k.felt(wool, [0, .75, -.03], [.21, .19, .18]); k.wool(wool, [0, .755, -.035], [.205, .185, .175], 62, .052); for (const [x, y] of [[0, .87], [.075, .86], [-.075, .86], [.035, .825], [-.04, .83]]) k.fur(wool, [x, y, .13], .047, [0, 0, 0], soft, k.curl);
      k.fur(f, h, r); k.two("fur", f, [.262, .7, .02], [.105, .048, .036], [0, -10, -28]); k.felt("#d9808a", [0, .632, .264], [.026, .018, .015]); k.smile(.588, .254, .036); k.face(h, r, { x: .1, y: .665, s: .034, cx: .142, cy: .6 });
    });
    k.bow("#3aa6d8", .45, .2);
  },
  puppy: (k) => {
    const c = "#efcb97", d = "#9a6238", w = "#fff8ea", h = [0, .7, .01], r = [.265, .235, .235];
    k.size(.94); sitting(k, { body: c, belly: w, sole: "#f5b1ab" });
    k.head(1.22, .47, () => {
      k.fur(c, h, r); k.fur(w, [0, .775, .1], [.055, .14, .145]); k.two("fur", d, [.268, .69, .01], [.08, .175, .06], [4, 6, 22]); k.fur(d, [.135, .725, .13], [.088, .09, .09]); k.fur(w, [0, .62, .185], [.112, .08, .085]);
      k.felt("#2c1f24", [0, .665, .28], [.041, .029, .025]); k.smile(.607, .285, .046); k.felt("#f58c98", [0, .562, .268], [.025, .034, .013], [-18, 0, 0]); k.face(h, r, { x: .134, y: .69, out: .024 });
    });
    k.fur(d, [.17, .15, -.17], [.05, .05, .12], [28, 128, 0]); k.bow("#2f7de0", .452, .175);
  },
  octopus: (k) => {
    const c = "#ff9fbd", h = [0, .53, 0], r = [.41, .365, .37];
    k.fur(c, h, r); k.fur(c, [0, .3, 0], [.33, .2, .3]);
    for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4, z = Math.cos(a); k.fur(c, [Math.sin(a) * .3, .112, z * .3 * (z < 0 ? .62 : 1)], [.112, .108, .165], [-8, a * 180 / Math.PI, 0]); }
    k.face(h, r, { x: .16, y: .425, s: .046, cx: .245, cy: .355, big: 1.18, blush: "#ff7a9b" }); k.small(.372, .378, "#7a3550"); k.tie("#7a5af0", "#4f37a8", [.21, .82, .17], -26, 1.25);
  },
  dino: (k) => {
    const c = "#74cf98", l = "#e4f7c8", s = "#ffb95e", h = [0, .7, -.005], r = [.24, .23, .22];
    k.size(.94); sitting(k, { body: c, belly: l, sole: l }); for (const [x, z, w] of [[.07, -.17, .1], [.17, -.185, .088], [.26, -.155, .074], [.325, -.095, .06], [.36, -.03, .046]]) k.fur(c, [x, w * .95, z], w);
    for (const [y, z, t] of [[.4, -.2, -70], [.25, -.215, -80]]) k.felt(s, [0, y, z], [.024, .066, .058], [t, 0, 0]);
    k.head(1.24, .47, () => {
      k.fur(c, h, r); k.fur(c, [0, .625, .15], [.158, .102, .125]); for (const [y, z, w, t] of [[.955, .03, .062, 8], [.925, -.115, .068, -30], [.8, -.215, .064, -62]]) k.felt(s, [0, y, z], [.026, w * 1.15, w], [t, 0, 0]);
      k.two("felt", "#3f8f66", [.042, .668, .285], [.011, .012, .008]); k.line("#3b7d59", [[-.062, .603, .274], [-.03, .586, .29], [0, .582, .294], [.03, .586, .29], [.062, .603, .274]], .0075); k.face(h, r, { x: .14, y: .725, s: .039, cx: .185, cy: .645, out: .024 });
    });
    k.bow("#ff7a5c", .45, .165);
  },
  moose: (k) => {
    const c = "#a06d49", l = "#efcfa6", a = "#f7dfb4", h = [0, .705, -.01], r = [.24, .225, .215];
    k.size(.93); sitting(k, { body: c, belly: l, sole: l });
    k.head(1.18, .47, () => {
      k.fur(c, h, r); k.fur(l, [0, .605, .155], [.15, .102, .125]); k.two("fur", c, [.255, .775, -.02], [.082, .045, .034], [0, 0, 14]); k.fur("#7d5236", [0, .925, .03], [.07, .05, .06]);
      k.two("felt", a, [.185, .93, -.03], [.09, .042, .038], [0, 0, 36]); k.two("felt", a, [.275, .995, -.03], [.075, .062, .036], [0, 0, 56]); for (const [x, y, t] of [[.19, .995, 10], [.25, 1.06, 6], [.325, 1.065, -14], [.352, .995, -50]]) k.two("felt", a, [x, y, -.03], [.03, .055, .032], [0, 0, t]);
      k.two("felt", "#7a4c35", [.048, .642, .28], [.015, .018, .011]); k.small(.578, .292, "#5a3626"); k.face(h, r, { x: .134, y: .735, s: .036, cx: .192, cy: .67, out: .024 });
    });
    k.bow("#2fa36b", .45, .17);
  },
};
/* How a toy is held differently from the teddy bear, in metres: low, further down in the arms, so antlers never poke a chin; hands, up
   and out from there, and wide, further apart, so they rest on it, not in it, and never over its face. */
export const FIT = { moose: { low: 0.1 }, lamb: { low: 0.035 }, dino: { low: 0.035 }, octopus: { hands: [-0.095, 0.085], wide: 1.45 }, orca: { hands: [-0.075, 0.06], wide: 1.3 } };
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
