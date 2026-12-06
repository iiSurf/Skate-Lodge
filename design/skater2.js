/* A new build of our skater for the drawings (2026-12-05, after the owner: the smoothed skater "looks too similar as
   before"). The old one was separate shapes meeting at round joints, which read as blocks and sausages. This one is a
   single skin over a skeleton: the body, each arm and each leg is one continuous surface, and bending an elbow or a
   knee bends the surface smoothly instead of turning a separate piece. Slimmer, longer-limbed proportions, a sculpted
   head with real eyes, hands with fingers, and clothes that are layers of their own: a top (jacket, shirt or dress),
   pants or tights, socks, a hat, a scarf and gloves. The joint names and poses match skater.js, so its POSES work here. */
import * as THREE from "three";
import { makeSkate, mats as oldMats } from "./skater.js";
export { POSES, pose } from "./skater.js";

const fabric = (c, sheen = 0.6, rough = 0.75) =>
  new THREE.MeshPhysicalMaterial({ color: c, roughness: rough, sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(c).lerp(new THREE.Color("#ffffff"), 0.5) });

/* A smooth tube along the y axis, skinned. rows: [y, rx, rz, zOffset?] from top to bottom; weight(y) gives
   [[bone, w], ...]; group(y) picks the material index. Rows are filled in between so the surface stays smooth. */
function skinTube(rows, { x = 0, seg = 36, weight, group = () => 0, mats, bones, capTop = true, capBottom = true }) {
  const pts = [];
  const yC = new THREE.CatmullRomCurve3(rows.map((r) => new THREE.Vector3(r[1], r[0], r[2])));
  const zC = new THREE.CatmullRomCurve3(rows.map((r) => new THREE.Vector3(r[3] || 0, r[0], 0)));
  const N = Math.max(40, rows.length * 10);
  for (let i = 0; i <= N; i++) {
    const p = yC.getPoint(i / N), z = zC.getPoint(i / N).x;
    pts.push([p.y, Math.max(p.x, 0.001), Math.max(p.z, 0.001), z]);
  }
  if (capTop) pts.unshift([pts[0][0] + 0.004, 0.001, 0.001, pts[0][3]]);
  if (capBottom) pts.push([pts.at(-1)[0] - 0.004, 0.001, 0.001, pts.at(-1)[3]]);
  const pos = [], si = [], sw = [], groups = [];
  for (const [y, rx, rz, z0] of pts) {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2 + Math.PI; // the seam at the back
      pos.push(x + Math.sin(a) * rx, y, z0 + Math.cos(a) * rz);
            const w = weight(y);
      const idx = [0, 0, 0, 0], ws = [0, 0, 0, 0];
      w.slice(0, 4).forEach(([b, v], k) => { idx[k] = bones.indexOf(b); ws[k] = v; });
      si.push(...idx); sw.push(...ws);
    }
  }
  const index = [];
  const byGroup = new Map();
  for (let i = 0; i < pts.length - 1; i++) {
    const gi = group((pts[i][0] + pts[i + 1][0]) / 2);
    if (!byGroup.has(gi)) byGroup.set(gi, []);
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + seg + 1;
      byGroup.get(gi).push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  for (const [gi, list] of byGroup) { groups.push([index.length, list.length, gi]); index.push(...list); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(index);
  for (const [s, c, m] of groups) g.addGroup(s, c, m);
  g.computeVertexNormals();
  const mesh = new THREE.SkinnedMesh(g, mats);
  mesh.frustumCulled = false; mesh.castShadow = true;
  return mesh;
}
// Blend from bone a (above) to bone b (below) around height y0, over a band of half-width h.
const blend = (a, b, y0, h) => (y) => {
  const t = THREE.MathUtils.smoothstep(y, y0 - h, y0 + h); // 0 below, 1 above
  return t >= 1 ? [[a, 1]] : t <= 0 ? [[b, 1]] : [[a, t], [b, 1 - t]];
};

export const LOOKS = {
  girl: { name: "Jade", style: "girl", hair: "#2a1a12", hairStyle: "bun", skin: "#c98f6a", eyes: "#3b2a1e",
    top: "dress", topColor: "#2b7de0", trim: "#cfe8ff", bottom: "tights", bottomColor: "#d9a184", socks: null,
    hat: null, scarf: null, gloves: "#ffffff", skates: "#f7f7f2", sparkle: true },
  guy: { name: "Theo", style: "guy", hair: "#3b2416", hairStyle: "short", skin: "#e2b28f", eyes: "#2f4a5e",
    top: "shirt", topColor: "#1c2742", trim: "#e9c46a", bottom: "pants", bottomColor: "#151c2e", socks: null,
    hat: null, scarf: null, gloves: null, skates: "#1b1d22" },
  cozyGirl: { name: "Mina", style: "girl", hair: "#6b3a1f", hairStyle: "pony", skin: "#f0c7a8", eyes: "#4a3426",
    top: "jacket", topColor: "#f2f0ea", trim: "#c8402f", bottom: "tights", bottomColor: "#2a2f45", socks: "#c8402f",
    hat: "toque", hatColor: "#c8402f", scarf: "#f4c04e", gloves: "#7b4fc8", skates: "#f7f7f2" },
  cozyGuy: { name: "Sam", style: "guy", hair: "#1e1611", hairStyle: "short", skin: "#8d5a3b", eyes: "#22160f",
    top: "jacket", topColor: "#127a73", trim: "#0b4f4a", bottom: "pants", bottomColor: "#22355a", socks: null,
    hat: "beanie", hatColor: "#f4c04e", scarf: "#c8402f", gloves: "#1b1d22", skates: "#1b1d22" },
};

export function skater(o, opts = {}) {
  const guy = o.style === "guy";
  const skin = new THREE.MeshPhysicalMaterial({ color: o.skin, roughness: 0.48, sheen: 0.25, sheenColor: new THREE.Color("#ffd9c7"), clearcoat: 0.05 });
  const topM = o.top === "dress"
    ? new THREE.MeshPhysicalMaterial({ color: o.topColor, roughness: 0.35, sheen: 1, sheenColor: new THREE.Color(o.trim), sheenRoughness: 0.3, iridescence: 0.4 })
    : fabric(o.topColor, 0.7);
  const bottomM = o.bottom === "tights"
    ? new THREE.MeshPhysicalMaterial({ color: o.bottomColor, roughness: 0.4, sheen: 0.6, sheenColor: new THREE.Color("#ffffff"), sheenRoughness: 0.35 })
    : fabric(o.bottomColor, 0.5, 0.8);
  const trimM = fabric(o.trim, 0.8, 0.6);
  const gloveM = o.gloves ? fabric(o.gloves, 0.9, 0.85) : skin;

  // The skeleton, at rest: standing straight, arms down. Heights match skater.js so its poses still fit.
  const root = new THREE.Group();
  const B = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); (parent || root).add(b); return b; };
  const hips = B(null, 0, 1.0, 0);
  const torso = B(hips, 0, 0.04, 0);
  const neck = B(torso, 0, 0.52, 0);
  const head = B(neck, 0, 0.17, 0.005);
  const parts = { root, hips, torso, neck, head };
  const bones = [hips, torso, neck, head];
  for (const [side, s] of [["l", 1], ["r", -1]]) {
    const sh = B(torso, 0.152 * s, 0.44, 0);
    const ua = B(sh, 0, 0, 0);
    const fa = B(ua, 0, -0.27, 0);
    const hand = B(fa, 0, -0.26, 0);
    const th = B(hips, 0.078 * s, -0.04, 0);
    const shn = B(th, 0, -0.43, 0);
    const ft = B(shn, 0, -0.33, 0);
    bones.push(sh, ua, fa, hand, th, shn, ft);
    Object.assign(parts, { [side + "sh"]: sh, [side + "ua"]: ua, [side + "fa"]: fa, [side + "hand"]: hand, [side + "th"]: th, [side + "shn"]: shn, [side + "ft"]: ft });
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const bind = (m) => { root.add(m); m.bind(skeleton); return m; };

  // The body, crotch to neck: hips, a narrow waist, the chest, the shoulders. Girls' and guys' shapes differ a little.
  const W = guy ? { hip: 0.122, waist: 0.112, chest: 0.142, sh: 0.162 } : { hip: 0.132, waist: 0.098, chest: 0.128, sh: 0.145 };
  const hem = o.top === "dress" ? 1.06 : o.top === "shirt" ? 1.03 : 0.99;
  bind(skinTube([
    [1.72, 0.036, 0.036, -0.005], [1.62, 0.04, 0.04, 0], [1.565, 0.058, 0.052, 0], [1.535, 0.095, 0.07, -0.005],
    [1.49, W.sh - 0.025, 0.085, -0.005], [1.40, W.chest + 0.01, 0.1, 0.004], [1.30, W.chest, 0.096, 0.008], [1.17, W.waist, 0.078, 0],
    [1.06, W.hip - 0.01, 0.088, -0.004], [0.98, W.hip, 0.095, -0.01], [0.92, W.hip - 0.03, 0.08, -0.008], [0.89, 0.05, 0.05, 0],
  ], {
    bones, mats: [skin, topM, bottomM],
    weight: (y) => (y >= 1.56 ? blend(head, neck, 1.68, 0.03)(y) : y > 1.5 ? blend(neck, torso, 1.55, 0.03)(y) : blend(torso, hips, 1.1, 0.06)(y)),
    group: (y) => (y > 1.555 ? 0 : y > hem ? 1 : 2),
  }));

  for (const [side, s] of [["l", 1], ["r", -1]]) {
    const { [side + "ua"]: ua, [side + "fa"]: fa, [side + "hand"]: hand, [side + "th"]: th, [side + "shn"]: shn, [side + "ft"]: ft } = parts;
    const x = 0.152 * s;
    const sleeve = o.top === "dress" ? 1.16 : 0.97; // the dress has short sheer sleeves above the elbow
    // One arm, shoulder to wrist: a round shoulder, a slimmer upper arm, a soft elbow, the forearm to a narrow wrist.
    bind(skinTube([
      [1.55, 0.012, 0.012], [1.54, 0.03, 0.03], [1.515, 0.044, 0.044], [1.48, 0.048, 0.047], [1.42, 0.048, 0.047], [1.31, 0.042, 0.042], [1.21, 0.036, 0.035],
      [1.12, 0.037, 0.034], [1.02, 0.03, 0.027], [0.955, 0.024, 0.02],
    ], {
      x, bones, mats: [skin, topM],
      weight: (y) => (y > 1.46 ? blend(torso, ua, 1.5, 0.035)(y) : y > 1.02 ? blend(ua, fa, 1.21, 0.05)(y) : blend(fa, hand, 0.955, 0.02)(y)),
      group: (y) => (y > sleeve ? 1 : 0),
    }));
    if (o.top !== "dress" && o.trim) { // cuffs in the trim colour
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 10, 24), trimM); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.23; fa.add(cuff);
    }
    // A hand with four fingers and a thumb, in gloves or not.
    const hg = new THREE.Group(); hg.position.y = -0.005; hand.add(hg);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 16), gloveM); palm.scale.set(0.95, 1.25, 0.55); palm.position.y = -0.03; hg.add(palm);
    for (let f = 0; f < 4; f++) {
      const len = [0.042, 0.048, 0.046, 0.036][f];
      const fin = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, len, 6, 12), gloveM);
      fin.position.set((f - 1.5) * 0.0145 * s, -0.064 - len / 2, 0.004); fin.rotation.x = -0.25; hg.add(fin);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.03, 6, 12), gloveM); thumb.position.set(-0.026 * s, -0.04, 0.014); thumb.rotation.set(-0.4, 0, 0.6 * s); hg.add(thumb);

    // One leg, hip to ankle: a full thigh, a slim knee, the calf, a fine ankle.
    const lx = 0.078 * s;
    bind(skinTube([
      [1.0, 0.082, 0.085], [0.93, 0.08, 0.082], [0.82, 0.07, 0.072], [0.68, 0.058, 0.06], [0.56, 0.047, 0.05],
      [0.5, 0.048, 0.049], [0.42, 0.054, 0.058, -0.008], [0.33, 0.043, 0.046, -0.004], [0.24, 0.031, 0.033], [0.19, 0.03, 0.031],
    ], {
      x: lx, bones, mats: [bottomM, skin],
      weight: (y) => (y > 0.9 ? blend(hips, th, 0.97, 0.04)(y) : y > 0.24 ? blend(th, shn, 0.53, 0.06)(y) : [[shn, 1]]),
      group: () => 0,
    }));
    if (o.socks) { // leg warmers, ribbed, over the top of the boot
      for (let k = 0; k < 6; k++) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.04 - k * 0.0012, 0.008, 10, 28), fabric(o.socks, 0.9, 0.95));
        r.rotation.x = Math.PI / 2; r.position.y = -0.24 + k * 0.016; shn.add(r);
      }
    }
    if (o.bottom === "pants") { // the hem falls over the boot
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.054, 0.06, 28, 1, true), bottomM); h.position.y = -0.28; shn.add(h);
    }
    ft.add(makeSkate(oldMats({ ...o, skates: o.skates, toque: "#000", jacket: "#000", pants: "#000", gloves: "#000" }), o, s, !!opts.edges));
  }

  // The dress: a fitted bodice is the body itself; here a skirt in layers with a wavy hem, a trim and rhinestones.
  if (o.top === "dress") {
    const skirt = (r0, r1, len, y, m, waves, phase) => {
      const geo = new THREE.CylinderGeometry(r0, r1, len, 96, 8, true);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vy = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i));
        const t = (len / 2 - vy) / len;
        p.setY(i, vy - t * t * 0.03 * Math.sin(a * waves + phase));
        const k = 1 + t * t * 0.08 * Math.sin(a * waves * 0.5 + phase);
        p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * 0.8 * k);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, m); mesh.position.y = y; hips.add(mesh); return mesh;
    };
    const sheer = new THREE.MeshPhysicalMaterial({ color: o.trim, roughness: 0.2, transmission: 0.6, transparent: true, opacity: 0.55, side: THREE.DoubleSide, sheen: 1, sheenColor: new THREE.Color("#ffffff") });
    const main = topM.clone(); main.side = THREE.DoubleSide;
    skirt(0.118, 0.25, 0.2, -0.02, main, 7, 0);
    skirt(0.122, 0.29, 0.17, -0.035, sheer, 9, 1.2);
    // A belt of rhinestones at the waist and a scatter on the bodice.
    const stone = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, metalness: 0.1, clearcoat: 1, emissive: new THREE.Color(o.trim), emissiveIntensity: 0.6 });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.008), stone); st.position.set(Math.sin(a) * 0.104, 0.08, Math.cos(a) * 0.084); hips.add(st);
    }
    for (let i = 0; i < 26; i++) {
      const y = 0.18 + (i % 13) * 0.024, side = i < 13 ? 1 : -1;
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.0055), stone);
      st.position.set(side * (0.02 + (i % 13) * 0.0055), y, 0.095 - Math.abs(y - 0.3) * 0.08); torso.add(st);
    }
  } else {
    // The top's hem, and for the jacket a collar and a zip; for the shirt a neat collar.
    const hemM = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 10, 48), o.top === "jacket" ? trimM : topM);
    hemM.scale.set(W.hip + 0.005, (W.hip + 0.005) * 0.73, 1); hemM.rotation.x = Math.PI / 2; hemM.position.y = hem - 1.04 + 0.04; torso.add(hemM);
    const col = new THREE.Mesh(new THREE.TorusGeometry(0.058, o.top === "jacket" ? 0.02 : 0.011, 12, 32), o.top === "jacket" ? topM : trimM);
    col.rotation.x = Math.PI / 2 - 0.15; col.position.set(0, 0.5, 0.004); torso.add(col);
    if (o.top === "jacket") {
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.44, 0.004), trimM); zip.position.set(0, 0.27, 0.088); zip.rotation.x = -0.03; torso.add(zip);
    } else {
      // A trim line down the shirt front and across the shoulders, as on a men's competition shirt.
      for (const s of [-1, 1]) {
        const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.02 * s, 0.47, 0.06), new THREE.Vector3(0.06 * s, 0.36, 0.1), new THREE.Vector3(0.05 * s, 0.22, 0.1), new THREE.Vector3(0.02 * s, 0.1, 0.085)]), 24, 0.004, 6), trimM);
        torso.add(line);
      }
    }
  }
  if (o.scarf) {
    const sc = fabric(o.scarf, 0.9, 0.95);
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.026, 14, 32), sc); wrap.rotation.x = Math.PI / 2 - 0.1; wrap.position.set(0, 0.53, 0.005); torso.add(wrap);
    const end = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.16, 6, 14), sc); end.scale.set(1.4, 1, 0.45); end.position.set(0.045, 0.4, 0.085); end.rotation.z = 0.12; torso.add(end);
  }

  // The head: an egg shape with a soft chin, sculpted rather than two balls.
  const face = new THREE.LatheGeometry([[0.001, -0.115], [0.035, -0.112], [0.06, -0.095], [0.078, -0.06], [0.088, -0.015], [0.092, 0.03], [0.086, 0.075], [0.062, 0.108], [0.001, 0.12]].map(([r, y]) => new THREE.Vector2(r, y)), 48);
  const h = new THREE.Mesh(face, skin); h.scale.z = 1.04; h.position.y = 0.0; head.add(h);
  for (const s of [-1, 1]) {
    // Eyes: a white, a coloured iris, a dark pupil and a highlight; a lid line and a brow.
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.016, 24, 16), new THREE.MeshPhysicalMaterial({ color: "#fbfbf8", roughness: 0.15, clearcoat: 1 }));
    white.scale.set(1.15, 1, 0.5); white.position.set(0.034 * s, 0.008, 0.083); head.add(white);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0105, 24), new THREE.MeshStandardMaterial({ color: o.eyes, roughness: 0.3 }));
    iris.position.set(0.034 * s, 0.007, 0.0915); head.add(iris);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.005, 20), new THREE.MeshBasicMaterial({ color: "#0b0b10" })); pupil.position.set(0.034 * s, 0.007, 0.0918); head.add(pupil);
    const glint = new THREE.Mesh(new THREE.CircleGeometry(0.0028, 12), new THREE.MeshBasicMaterial({ color: "#ffffff" })); glint.position.set(0.037 * s, 0.011, 0.0921); head.add(glint);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.017, guy ? 0.0016 : 0.0022, 6, 20, Math.PI), new THREE.MeshStandardMaterial({ color: "#1d1512" }));
    lid.position.set(0.034 * s, 0.006, 0.09); lid.scale.set(1.1, 0.85, 1); head.add(lid);
    if (!guy) { const lash = new THREE.Mesh(new THREE.ConeGeometry(0.0025, 0.012, 6), lid.material); lash.position.set(0.052 * s, 0.014, 0.088); lash.rotation.z = -1.1 * s; head.add(lash); }
    const brow = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.018 * s, 0.03, 0.09), new THREE.Vector3(0.036 * s, guy ? 0.037 : 0.04, 0.093), new THREE.Vector3(0.054 * s, 0.032, 0.084)), 10, guy ? 0.0032 : 0.0022, 5), new THREE.MeshStandardMaterial({ color: o.hair }));
    head.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), skin); ear.scale.set(0.45, 1, 0.75); ear.position.set(0.089 * s, 0.0, -0.005); head.add(ear);
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), new THREE.MeshBasicMaterial({ color: "#e98f84", transparent: true, opacity: 0.35 }));
    cheek.position.set(0.05 * s, -0.03, 0.08); cheek.rotation.y = 0.5 * s; head.add(cheek);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 12), skin); nose.scale.set(0.9, 1.1, 1); nose.position.set(0, -0.022, 0.093); head.add(nose);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0028, 8, 20, Math.PI * 0.85), new THREE.MeshStandardMaterial({ color: "#a2493f" }));
  smile.position.set(0, -0.052, 0.084); smile.rotation.z = Math.PI + 0.24; head.add(smile);

  // Hair: a shell to a hairline, and a bun, a ponytail or short hair.
  const hairM = new THREE.MeshPhysicalMaterial({ color: o.hair, roughness: 0.42, sheen: 0.8, sheenColor: new THREE.Color(o.hair).lerp(new THREE.Color("#ffffff"), 0.35) });
  // A shell over the skull that stops at a hairline: just above the brows at the front, a side part with a swept
  // fringe dipping on one side, above the ears, and down to the nape at the back.
  const hairline = (az) => {
    const front = (1 + Math.cos(az)) / 2;
    const sweep = Math.exp(-(((az - (guy ? 0.55 : 0.6)) / 0.45) ** 2)) * (guy ? 0.012 : 0.03);
    return -0.075 + 0.125 * front ** 1.6 - sweep;
  };
  const R = 0.106, CY = 0.02, SY = 1.06, cols = 72, rows = 28, hp = [], hi = [];
  for (let c = 0; c <= cols; c++) {
    const az = (c / cols) * Math.PI * 2 - Math.PI;
    const yEnd = hairline(az), tEnd = Math.acos(Math.max(-1, Math.min(1, (yEnd - CY) / (R * SY))));
    for (let r = 0; r <= rows; r++) {
      const t = (r / rows) * tEnd, ring = Math.sin(t) * R * (1 + 0.04 * Math.sin(az * 9 + t * 6) * (r / rows));
      hp.push(Math.sin(az) * ring * 1.03, CY + Math.cos(t) * R * SY, Math.cos(az) * ring * 1.07 - 0.004);
    }
  }
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const a0 = c * (rows + 1) + r, b0 = a0 + rows + 1;
    hi.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1);
  }
  const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute(hp, 3)); hg.setIndex(hi); hg.computeVertexNormals();
  head.add(new THREE.Mesh(hg, hairM));
  // The underside of the hair, darker, so the edge reads as thickness rather than a hole.
  head.add(new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: new THREE.Color(o.hair).multiplyScalar(0.55), roughness: 0.8, side: THREE.BackSide })));
  if (o.hairStyle === "bun") {
    const bun = new THREE.Mesh(new THREE.TorusKnotGeometry(0.026, 0.013, 80, 10, 2, 3), hairM); bun.position.set(0, 0.085, -0.085); head.add(bun);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 20), new THREE.MeshPhysicalMaterial({ color: o.trim, roughness: 0.2, clearcoat: 1, emissive: o.trim, emissiveIntensity: 0.3 })); tie.position.set(0, 0.07, -0.072); tie.rotation.x = 0.9; head.add(tie);
  } else if (o.hairStyle === "pony") {
    const pony = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.03, -0.1), new THREE.Vector3(0, -0.03, -0.13), new THREE.Vector3(0.01, -0.1, -0.12), new THREE.Vector3(0.02, -0.16, -0.1)]), 30, 0.022, 14), hairM);
    pony.scale.set(1, 1, 1); head.add(pony);
  } else {
    // Short: the shell alone, cut higher at the nape (set in hairline).
  }
  if (o.hat === "toque" || o.hat === "beanie") {
    const hatM = fabric(o.hatColor, 0.9, 0.95);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.116, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), hatM); dome.scale.set(1.0, o.hat === "beanie" ? 1.0 : 1.18, 1.07); dome.position.y = 0.04; head.add(dome);
    for (let k = 0; k < 3; k++) { // ribbed band
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.007, 10, 48), hatM); r.rotation.x = Math.PI / 2; r.scale.y = 1.07; r.position.y = 0.045 + k * 0.013; head.add(r);
    }
    if (o.hat === "toque") { const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.036, 3), hatM); pom.position.y = 0.18; head.add(pom); }
  }
  return parts;
}
