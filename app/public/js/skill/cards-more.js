/* More skill cards, in the same format as cards.js (see the note there), built from a few recipes so each skill is a few
   lines: `chain` (a list of moves), `jump`, `spin`, `edges` (half circles along a line) and `xovers` (crossovers on a
   circle). Set by hand from how each skill is taught; every card waits for a coach to check it. */

const π = Math.PI;
const TAU = 2 * π;
const FOOT = { l: "Left", r: "Right" };

/* Small circles round (x, z): a spin's tracing. */
const circles = (cx, cz, r, turns, n = 40) =>
  Array.from({ length: Math.max(2, Math.round(n * turns)) + 1 }, (_, i) => { const a = (i / n) * TAU; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });

/* On a circle round (cx, cz) of radius r at angle a. "l": the center is on the skater's left going forward (on the right
   going backward); "r" the other way. Gives [x, z, facing]. */
const C = (cx, cz, r, a, side = "l", back = false) => [
  side === "l" ? cx - r * Math.cos(a) : cx + r * Math.cos(a), cz + r * Math.sin(a), (side === "l" ? a : -a) + (back ? π : 0)];

/* What move i stands on, named the way the cards name it: its foot, the way it travels (forward or back, from its facing
   and the way it came) and its edge, a toe pick or a push. Where an earlier step of the card stood the same way, that
   step's own words are used. */
const poseName = (p) => (typeof p === "string" ? p : p.from || "");
function edgeName(moves, i, reuse = true) {
  const [p, , , f, o = {}] = moves[i];
  const [a, b] = i > 0 ? [moves[i - 1], moves[i]] : [moves[i], moves[i + 1] || moves[i]];
  const d = (b[1] - a[1]) * Math.sin(f) + (b[2] - a[2]) * Math.cos(f);
  const way = Math.abs(d) < 1e-6 ? "" : d > 0 ? "forward " : "back ";
  const edge = o.e === "out" ? "outside" : "inside";
  const named = !o.ft ? "In the air"
    : o.ft === "lr" ? (o.e ? `Both feet, ${edge} edges` : "Both blades flat")
    : o.pick ? `${FOOT[o.ft]} toe pick`
    : /push/i.test(poseName(p)) && o.e === "in" ? `Pushing from the ${FOOT[o.ft].toLowerCase()} inside edge`
    : /xoverPush/.test(poseName(p)) && o.e === "out" ? `${FOOT[o.ft]} outside edge, pushing under`
    : !o.e ? `${FOOT[o.ft]} blade flat`
    : `${FOOT[o.ft]} ${way}${edge} edge`;
  if (!reuse) return named;
  for (let j = i - 1; j >= 0; j--) {
    const [pj, , , , oj = {}] = moves[j];
    if (oj.s && poseName(pj) === poseName(p) && (oj.e || null) === (o.e || null) && (oj.ft || null) === (o.ft || null) && edgeName(moves, j, false) === named) return oj.s[1];
  }
  return named;
}

/* A card from moves: [pose, x, z, facing, { h: height, l: lean (+ to the skater's left), e: edge, ft: foot, k: kind of
   tracing from here to the next move (default: the edge, else flat), pick: [x, z] toe pick mark, ring: [r, turns] spin
   circles from here, s: [title, what's named at the top, cue, callout] starts a step }]. */
function chain(name, moves, more = {}) {
  const n = moves.length;
  const T = more.times || moves.map((_, i) => i / (n - 1));
  const keys = moves.map(([p, x, z, f, o = {}], i) => [T[i], p, x, z, f, o.h || 0, o.l || 0]);
  const steps = [], path = [], labels = [];
  let showing = null;
  moves.forEach(([, x, z, , o = {}], i) => {
    if (o.s) {
      steps.push([i === 0 ? 0 : Math.max(0, T[i] - 0.01), o.s[0], o.e || null, o.ft || null, o.s[1], o.s[2], o.s[3]]);
      labels.push([o.s[0], x + 0.35, z]);
      showing = steps[steps.length - 1];
    } else if (showing && ((o.e || null) !== showing[2] || (o.ft || null) !== showing[3])) {
      // A move that changes the foot or edge within a step: the lit blade and the words at the top follow the skater,
      // while the step's title, cue and button stay. Its 8th item is the time of the step it belongs to. They used to
      // stay on the step's first foot (bug hunt, 2026-12-04).
      steps.push([Math.max(0, T[i] - 0.01), showing[1], o.e || null, o.ft || null, edgeName(moves, i), showing[5], showing[6], showing[7] ?? showing[0]]);
      showing = steps[steps.length - 1];
    }
    if (o.pick) path.push(["pick", [o.pick]]);
    if (i === n - 1) return;
    const kind = o.k || o.e || "flat";
    const [, x1, z1] = moves[i + 1];
    if (o.ring) { path.push([kind, circles(x, z, o.ring[0], o.ring[1])]); return; }
    const last = path[path.length - 1];
    if (last && last[0] === kind && !last.ring && last[1].length > 1 && last[1][last[1].length - 1][0] === x && last[1][last[1].length - 1][1] === z) last[1].push([x1, z1]);
    else path.push([kind, [[x, z], [x1, z1]]]);
  });
  return {
    name, checked: null, turns: more.turns || null, turnFrom: more.turnFrom || 0, keys, steps,
    path, labels: more.labels || labels, mistakes: more.mistakes, drills: more.drills || [],
  };
}

/* ---------- jumps ---------- */

/* The moves of one jump: glide in on an edge, maybe a toe pick, up, `rot` turns in the air, land and glide out. */
function jumpMoves(o) {
  const f0 = o.back ? π : 0, R = (o.rot || 0) * TAU;
  const m = [
    [o.entry, 0, -2.3, f0, { e: o.e, ft: o.ft, l: o.l || 0, s: o.entryS }],
    [o.entry, 0, -1.2, f0, { e: o.e, ft: o.ft, l: o.l || 0 }],
  ];
  if (o.pick) m.push([o.pick, 0, -0.55, f0, { e: o.e, ft: o.ft, l: o.l || 0, pick: [o.back ? -0.25 : 0.2, -0.5], s: o.pickS, ...(o.pickFt ? { e: null, ft: o.pickFt } : {}) }]);
  m.push([o.takeoff || (o.pick ? "vault" : "takeoff"), 0, -0.25, f0 + 0.3 * Math.sign(R || 1), { h: 0.08, k: "air", e: o.pick ? null : o.e, ft: o.pick ? null : o.ft, s: o.pick ? null : o.upS }]);
  m.push([o.air || "airIn", 0, 0.15, f0 + R * 0.5, { h: o.h || 0.42, k: "air", s: o.airS || ["In the air", "In the air", o.airCue || "Arms in, legs crossed, tall and tight.", "Tight"] }]);
  m.push([o.air || "airIn", 0, 0.5, f0 + R - 0.4 * Math.sign(R || 1) * (R ? 1 : 0), { h: (o.h || 0.42) * 0.6, k: "air" }]);
  // `touch`: the pose the landing touches down in, when it lands on a toe pick before stepping onto `land` (bug hunt,
  // 2026-12-04: these landings were drawn already on the other foot).
  m.push([o.touch || o.land || "land", 0, 0.82, f0 + R, { e: o.landE === undefined ? "out" : o.landE, ft: o.landFt || "r", s: o.landS || ["Land", "Right back outside edge", "Land on the right back outside edge, knee bent, left leg back, arms out.", "Knee bent"] }]);
  m.push([o.land || "land", 0, 1.9, f0 + R, { e: o.landE === undefined ? "out" : o.landE, ft: o.landFt || "r" }]);
  const T = o.pick ? [0, 0.14, 0.27, 0.38, 0.52, 0.66, 0.78, 1] : [0, 0.16, 0.36, 0.5, 0.66, 0.78, 1];
  return { m, T, turnFrom: T[o.pick ? 3 : 2] };
}
function jump(name, o) {
  const { m, T, turnFrom } = jumpMoves(o);
  return chain(name, m, { times: T, turns: o.rot ? "jump" : null, turnFrom, mistakes: o.mistakes, drills: o.drills });
}
/* Two or more jumps in a row, each landing edge the next one's take-off; titles say which jump. */
function combo(name, parts, more = {}) {
  let moves = [], times = [], dz = 0, lastF = 0, landed = {};
  parts.forEach(([label, o], i) => {
    const { m, T } = jumpMoves(o);
    // Each later jump starts from the last one's landing glide: drop its first move, and carry on along the line, still
    // on the landing's foot and edge (bug hunt, 2026-12-04).
    const df = i ? Math.round((lastF - m[0][3]) / TAU) * TAU : 0;
    const keep = i ? m.slice(1) : m, tt = (i ? T.slice(1) : T).map((t) => (i + t) / parts.length);
    if (i) dz += 1.9 + 1.2 + 0.4;
    moves = moves.concat(keep.map(([p, x, z, f, op], k) => [p, x, z + dz, f + df, { ...op, ...(i && !k ? { e: landed.e, ft: landed.ft } : {}), s: op.s ? [`${label}: ${op.s[0]}`, op.s[1], op.s[2], op.s[3]] : null }]));
    times = times.concat(tt);
    lastF = m[m.length - 1][3] + df;
    landed = m[m.length - 1][4];
  });
  return chain(name, moves, { times, drills: more.drills, mistakes: more.mistakes });
}

/* ---------- spins ---------- */

/* Enter on an edge, spin `rot` turns in a pose, exit on the right back outside edge (or as given). `pre` moves come first.
   The exit pose stands on the right, the left leg back (`land`); it stood on the left before (bug hunt, 2026-12-04). */
function spin(name, o) {
  const pre = o.pre || [];
  const start = pre.length ? 0.32 : 0;
  const sp = (t) => start + t * (1 - start);
  const f1 = 2.6, f2 = f1 + TAU * o.rot;
  const sm = [
    [o.entry || "spinEntry", -0.7, -1.6, 0.2, { e: o.e || "out", ft: o.ft || "l", l: 0.12, s: o.entryS || ["Enter", "Left forward outside edge", "Skate into the spin on a deep left forward outside edge, knee bent, arms open.", "Knee bent"] }],
    [o.entry || "spinEntry", -0.2, -0.4, 1.4, { e: o.e || "out", ft: o.ft || "l", l: 0.15 }],
    [o.pose, 0, 0, f1, { e: o.spinE || "in", ft: o.spinFt || "l", ring: [0.06, Math.min(3, o.rot)], s: o.spinS }],
    [o.pose, 0, 0, f2, { e: o.spinE || "in", ft: o.spinFt || "l" }],
    [o.exit || "land", 0.2, 0.6, f2 + 0.4, { e: "out", ft: "r", s: o.exitS || ["Exit", "Right back outside edge", "Step out onto the right back outside edge, left leg back, arms out.", "Check"] }],
    [o.exit || "land", 0.4, 1.6, f2 + 0.4, { e: "out", ft: "r" }],
  ];
  const times = [...pre.map((_, i) => (i / pre.length) * start), ...[0, 0.18, 0.3, 0.86, 0.93, 1].map(sp)];
  return chain(name, [...pre, ...sm], { times, turns: "spin", turnFrom: sp(0.25), mistakes: o.mistakes, drills: o.drills });
}

/* ---------- edges along a line ---------- */

/* Half circles along a straight line: lobes [foot "l"/"r"/"lr", bulge +1 (to +x) or -1, pose?]. The edge follows from
   the foot and which way the curve goes. */
function edges(name, o) {
  const r = o.r || 1.5, back = !!o.back, moves = [];
  const dir = back ? "back" : "forward";
  o.lobes.forEach(([ft, s, pose, cue], i) => {
    const z0 = -2.6 + i * r * 1.9;
    const lean = (back ? 1 : -1) * s * 0.22;
    const e = ft === "lr" ? null : (lean > 0) === (ft === "l") ? "out" : "in";
    const p = pose || (ft === "lr" ? "twoFoot" : back ? (ft === "r" ? "backR" : "backR~") : o.spiral ? (ft === "l" ? "spiral" : "spiral~") : ft === "l" ? "glideL" : "glideL~");
    const label = ft === "lr" ? "Both feet, leaning" : `${FOOT[ft]} ${dir} ${e === "out" ? "outside" : "inside"} edge`;
    const title = ft === "lr" ? (s > 0 ? "Curve right" : "Curve left") : `${FOOT[ft]} ${e === "out" ? "outside" : "inside"}`;
    const d = back ? π : 0;
    moves.push([p, 0, z0, d + s * 0.7, { e, ft, l: lean * 0.6, s: [title, label, cue || o.cue || `Step onto the ${label.toLowerCase()} and lean into the curve from the ankle up. Hold it to the end of the half circle.`, o.callout || "Lean in"] }]);
    moves.push([p, s * r * 0.75, z0 + r * 0.95, d, { e, ft, l: lean }]);
  });
  const lastS = o.lobes[o.lobes.length - 1];
  moves.push([moves[moves.length - 1][0], 0, -2.6 + o.lobes.length * r * 1.9, (back ? π : 0) - lastS[1] * 0.7, { e: moves[moves.length - 1][4].e, ft: lastS[0], l: 0 }]);
  return chain(name, moves, { mistakes: o.mistakes, drills: o.drills });
}

/* ---------- crossovers on a circle ---------- */

const XO = {
  // [ring side, lean sign, inner-foot glide pose, cross pose, push pose, inner foot, crossing foot]
  "fwd-ccw": ["l", 1, "glideL", "xoverL", "xoverPush", "l", "r"],
  "fwd-cw": ["r", -1, "glideL~", "xoverL~", "xoverPush~", "r", "l"],
  "back-cw": ["l", -1, "backR", "xoverL~", "xoverPush~", "r", "l"],
  "back-ccw": ["r", 1, "backR~", "xoverL", "xoverPush", "l", "r"],
};
/* Crossover sets round a circle, in one direction or more (`sets`: list of "fwd-ccw" ...), then an optional glide. */
function xoverMoves(sets, { finish, from = -0.9, cx = 4 } = {}) {
  const moves = [];
  let a = from, center = [cx, 0];
  sets.forEach((kind, i) => {
    const [side, sg, g, x, p, inner, cross] = XO[kind];
    const back = kind.startsWith("back");
    const dir = back ? "back" : "forward";
    const at = (aa) => C(center[0], center[1], 4, aa, side, back);
    const tag = new Set(sets).size > 1 ? ` (${kind.endsWith("ccw") ? "counterclockwise" : "clockwise"})` : "";
    moves.push([g, ...at(a), { e: "out", ft: inner, l: sg * 0.18, s: [`Glide${tag}`, `${FOOT[inner]} ${dir} outside edge`, `Glide on the ${FOOT[inner].toLowerCase()} ${dir} outside edge, leaning into the circle${back ? ", looking in" : ""}.`, "Lean in"] }]);
    moves.push([x, ...at(a + 0.3), { e: "in", ft: cross, l: sg * 0.22, s: ["Cross", `${FOOT[cross]} ${dir} inside edge`, `Pass the ${FOOT[cross].toLowerCase()} foot ${back ? "in front of" : "over"} the ${FOOT[inner].toLowerCase()} and set it down on its inside edge.`, back ? "Cross in front" : "Over the toe"] }]);
    moves.push([p, ...at(a + 0.6), { e: "out", ft: inner, l: sg * 0.22, s: ["Push under", `${FOOT[inner]} outside edge, pushing under`, `Push the ${FOOT[inner].toLowerCase()} foot out from under you, from its outside edge.`, "Push under"] }]);
    a += 0.9;
    if (i < sets.length - 1 && sets[i + 1] !== kind) {
      // Change direction: the next circle sits on the other side of the line.
      const [x0, z0] = at(a);
      const next = XO[sets[i + 1]];
      const nb = sets[i + 1].startsWith("back");
      const off = C(0, 0, 4, a, next[0], nb);
      center = [x0 - off[0], z0 - off[1]];
    }
  });
  if (finish) {
    const kind = sets[sets.length - 1];
    const [side, sg] = XO[kind];
    const back = kind.startsWith("back");
    moves.push([finish[0], ...C(center[0], center[1], 4, a, side, back), { e: finish[1], ft: finish[2], l: sg * 0.15, s: finish[3] }]);
    moves.push([finish[0], ...C(center[0], center[1], 4, a + 0.5, side, back), { e: finish[1], ft: finish[2], l: sg * 0.12 }]);
  } else {
    const [, sg, g, , , inner] = XO[sets[sets.length - 1]];
    moves.push([g, ...C(center[0], center[1], 4, a, XO[sets[sets.length - 1]][0], sets[sets.length - 1].startsWith("back")), { e: "out", ft: inner, l: sg * 0.18 }]);
  }
  return moves;
}

/* A glide forward on both feet: [pose, z]. */
const line = (p, z, o = {}) => [p, 0, z, 0, o];
const lineB = (p, z, o = {}) => [p, 0, z, π, o];

/* ===================================================================================================================== */

export const MORE = {
  // ---------- Basic 1 ----------
  "basic-1.sit-stand": chain("Sit on the ice and stand up", [
    ["sitIce", 0, 0, 0, { s: ["Sit", "On the ice", "Sit down on the ice the safe way: bend the knees, lean a little to one side, and sit, hands off the ice and in your lap.", "Bend and sit"] }],
    ["sitIce", 0, 0, 0],
    ["kneel", 0, 0, 0, { s: ["Onto one knee", "On the ice", "Roll onto your hands and knees, then bring one foot up flat between your hands.", "One foot up"] }],
    ["twoFoot", 0, 0, 0, { ft: "lr", s: ["Stand", "Both blades flat", "Push up with your hands on your knee, bring the other foot in, and stand with knees soft.", "Up"] }],
  ], { drills: [["Practice falling on a mat", "Bend, lean, sit", "off"], ["Sit and stand at the boards", "Three times", "on"], ["Sit and stand in the open", "Hands off the ice to sit", "on"]] }),

  "basic-1.march": chain("March forward", [
    line("twoFoot", -1.5, { ft: "lr", s: ["Stand", "Both blades flat", "Feet under your hips, knees soft, arms out in front.", "Ready"] }),
    line("march", -0.9, { ft: "l", s: ["March", "Left blade flat", "Lift the right foot a little and set it down, then the left. Small steps, knees soft, eyes up.", "Small steps"] }),
    line("march~", -0.3, { ft: "r" }),
    line("march", 0.3, { ft: "l" }),
    line("march~", 0.9, { ft: "r" }),
    line("twoFoot", 1.5, { ft: "lr" }),
  ], { drills: [["March on the floor in skates", "Knees soft", "off"], ["March at the boards", "Hand on the rail", "on"], ["March across the ice", "Then glide", "on"]] }),

  "basic-1.fwd-swizzles": chain("Forward swizzles", [
    line("swizzleIn", -1.8, { e: "in", ft: "lr", k: "flat", s: ["Heels together", "Both feet, inside edges", "Heels together, toes turned out, knees bent.", "Toes out"] }),
    line("swizzleOut", -1.0, { e: "in", ft: "lr", k: "flat", s: ["Out", "Both feet, inside edges", "Push both feet out and apart on their inside edges.", "Out"] }),
    line("swizzleIn", -0.2, { e: "in", ft: "lr", k: "flat", s: ["In", "Both feet, inside edges", "Pull the toes together and straighten up as the feet come in. Repeat.", "In"] }),
    line("swizzleOut", 0.6, { e: "in", ft: "lr", k: "flat" }),
    line("swizzleIn", 1.4, { e: "in", ft: "lr", k: "flat" }),
  ], { drills: [["Lemon shapes on the floor", "In shoes, toes out then in", "off"], ["Swizzles at the boards", "Three in a row", "on"], ["Forward swizzles", "6 to 8 in a row", "on"]] }),

  "basic-1.bkwd-wiggles": chain("Backward wiggles", [
    lineB("twoFoot", -1.2, { ft: "lr", s: ["Stand", "Both blades flat", "Feet a little apart, knees bent, weight on the front of the blades, arms forward.", "Knees bent"] }),
    lineB("wiggle", -0.7, { ft: "lr", s: ["Wiggle", "Both blades", "Swing both heels to one side, then the other, wiggling backward.", "Heels side to side"] }),
    lineB("wiggle~", -0.2, { ft: "lr" }),
    lineB("wiggle", 0.3, { ft: "lr" }),
    lineB("wiggle~", 0.8, { ft: "lr" }),
    lineB("twoFoot", 1.2, { ft: "lr" }),
  ], { drills: [["Twist on the floor", "Heels side to side", "off"], ["Wiggles at the boards", "Hands on the rail", "on"], ["Backward wiggles", "6 to 8 in a row", "on"]] }),

  "basic-1.snowplow-stop": chain("Snowplow stop", [
    line("twoFoot", -2.0, { ft: "lr", s: ["Glide", "Both blades flat", "Glide forward on both feet.", "Glide"] }),
    line("twoFoot", -0.6, { ft: "lr" }),
    line("snowplow", 0.1, { e: "in", ft: "lr", k: "flat", s: ["Push out", "Both feet, inside edges, scraping", "Bend the knees, turn the toes in and push the heels out, scraping the ice.", "Heels out"] }),
    line("snowplow", 0.35, { e: "in", ft: "lr", s: ["Stop", "Both feet, inside edges", "Keep pushing until you stop. Snow builds up in front of the blades.", "Stop"] }),
  ], { mistakes: [["Knees bent, toes in", "Bent knees and toes turned in let the blades scrape. Straight legs just glide on.",
    ["Knees bent, toes in", { from: "snowplow" }, "front"], ["Straight legs", { from: "snowplow", lshn: [0.1], rshn: [0.1], lth: [-0.05, -0.1, 0.15], rth: [-0.05, 0.1, -0.15], root: { y: -0.01 } }, "front"]]],
  drills: [["Scrape snow at the boards", "One foot, then the other", "on"], ["Snowplow stop, slow", "From a short glide", "on"], ["Snowplow stop", "From a longer glide", "on"]] }),

  // ---------- Basic 2 ----------
  "basic-2.scooter-pushes": chain("Scooter pushes", [
    line("glideL", -2.0, { ft: "l", s: ["Glide", "Left blade flat", "Bend the left knee and glide on it.", "Knee bent"] }),
    line("pushL", -1.1, { ft: "r", e: "in", s: ["Push", "Right inside edge, pushing", "Push the right foot out to the side from its inside edge, like riding a scooter.", "Push to the side"] }),
    line("glideL", -0.3, { ft: "l" }),
    line("pushL", 0.5, { ft: "r", e: "in" }),
    line("twoFoot", 1.4, { ft: "lr", s: ["Together", "Both blades flat", "Bring the right foot back beside the left and glide. Then the other side.", "Together"] }),
  ], { drills: [["Scooter on the floor", "Bend and push to the side", "off"], ["Scooter pushes at the boards", "Right, then left", "on"], ["Scooter pushes", "Across the ice", "on"]] }),

  "basic-2.bkwd-two-foot-glide": chain("Backward two foot glide", [
    lineB("wiggle", -1.6, { ft: "lr", s: ["Wiggle back", "Both blades", "A few backward wiggles to get moving.", "Wiggle"] }),
    lineB("wiggle~", -1.0, { ft: "lr" }),
    lineB("twoFoot", -0.4, { ft: "lr", s: ["Glide", "Both blades flat", "Feet under the hips, knees soft, look over one shoulder, and glide backward as far as your height.", "Look back"] }),
    lineB("twoFoot", 1.6, { ft: "lr" }),
  ], { drills: [["Backward wiggles", "Six in a row", "on"], ["Backward glide", "As long as your height", "on"]] }),

  "basic-2.rocking-horse": chain("Rocking horse", [
    line("swizzleOut", -0.6, { e: "in", ft: "lr", k: "flat", s: ["Forward swizzle", "Both feet, inside edges", "One forward swizzle: out and in.", "Out, in"] }),
    line("swizzleIn", 0.2, { e: "in", ft: "lr", k: "flat" }),
    lineB("bSwizzleOut", -0.4, { e: "in", ft: "lr", k: "flat", s: ["Backward swizzle", "Both feet, inside edges", "Rock onto the front of the blades and do one backward swizzle: heels out and in.", "Rock back"] }),
    line("swizzleIn", -0.9, { e: "in", ft: "lr", k: "flat" }),
    line("swizzleOut", -0.3, { e: "in", ft: "lr", k: "flat", s: ["Again", "Both feet, inside edges", "Repeat: forward, then backward.", "Rock"] }),
    line("swizzleIn", 0.4, { e: "in", ft: "lr", k: "flat" }),
  ], { drills: [["Rock on the floor", "Toes, then heels", "off"], ["Forward and backward swizzles", "Three each", "on"], ["Rocking horse", "Twice", "on"]] }),

  "basic-2.bkwd-swizzles": chain("Backward swizzles", [
    lineB("swizzleIn~", -1.8, { e: "in", ft: "lr", k: "flat", s: ["Toes together", "Both feet, inside edges", "Toes together, heels apart, knees bent, weight on the front of the blades.", "Toes in"] }),
    lineB("bSwizzleOut", -1.0, { e: "in", ft: "lr", k: "flat", s: ["Out", "Both feet, inside edges", "Push both heels out and apart.", "Heels out"] }),
    lineB("twoFoot", -0.2, { ft: "lr", s: ["In", "Both feet", "Pull the heels together and straighten up. Repeat.", "In"] }),
    lineB("bSwizzleOut", 0.6, { e: "in", ft: "lr", k: "flat" }),
    lineB("twoFoot", 1.4, { ft: "lr" }),
  ], { drills: [["Backward lemons on the floor", "Heels out, then in", "off"], ["Backward swizzles at the boards", "Three in a row", "on"], ["Backward swizzles", "6 to 8 in a row", "on"]] }),

  "basic-2.two-foot-turns": chain("Two foot turns", [
    ["twoFoot", 0, 0, 0, { ft: "lr", s: ["Wind up", "Both blades flat", "Feet together, knees soft. Turn the shoulders and arms the other way first.", "Wind up"] }],
    ["twoFoot", 0, 0, -0.5, { ft: "lr" }],
    ["twoFoot", 0, 0, π, { ft: "lr", h: 0.02, s: ["Turn", "Both feet, on the front of the blades", "Unwind and turn on both feet together, half a turn, to face backward.", "Half a turn"] }],
    ["twoFoot", 0, 0, π, { ft: "lr", s: ["Back the other way", "Both blades flat", "Wind up and turn back to the front. Then try it turning the other way.", "Both ways"] }],
    ["twoFoot", 0, 0, TAU, { ft: "lr" }],
  ], { drills: [["Jump turns on the floor", "Half a turn", "off"], ["Two foot turns at the boards", "Hands on the rail", "on"], ["Two foot turns", "Clockwise and counterclockwise", "on"]] }),

  // The scraping right blade is on the ice; it was 6 cm above it (bug hunt, 2026-12-04).
  "basic-2.moving-snowplow-stop": chain("Moving snowplow stop", [
    line("twoFoot", -2.2, { ft: "lr", s: ["Glide", "Both blades flat", "Glide forward on both feet at a good speed.", "Glide"] }),
    line("glideL", -0.9, { ft: "l", s: ["Shift", "Left blade flat", "Weight onto the left foot, knee bent.", "Weight left"] }),
    line({ from: "glideL", rth: [-0.1, 0.4, -0.18], rshn: [0.2], rft: [0] }, 0.0, { e: "in", ft: "r", s: ["Scrape", "Right inside edge, scraping", "Turn the right toe in and push its heel out, scraping the ice until you stop. Or push both feet out.", "Heel out"] }),
    line({ from: "glideL", rth: [-0.1, 0.4, -0.18], rshn: [0.2], rft: [0] }, 0.35, { e: "in", ft: "r" }),
  ], { drills: [["Scrape with one foot at the boards", "Right and left", "on"], ["Snowplow stop from a glide", "Both feet", "on"], ["Moving snowplow stop", "One foot", "on"]] }),

  "basic-2.curves": chain("Curves", [
    ["twoFoot", 0, -2.2, -0.4, { ft: "lr", l: 0, s: ["Glide", "Both blades flat", "Glide forward on both feet.", "Glide"] }],
    ["twoFoot", -0.5, -1.1, -0.2, { ft: "lr", l: 0.15, s: ["Curve left", "Both feet, leaning", "Turn the head and shoulders to the left and lean a little: the blades curve to the left.", "Look left"] }],
    ["twoFoot", -0.4, 0.0, 0.3, { ft: "lr", l: 0.1 }],
    ["twoFoot", 0.1, 1.0, 0.4, { ft: "lr", l: -0.15, s: ["Curve right", "Both feet, leaning", "Now turn to the right and lean the other way.", "Look right"] }],
    ["twoFoot", 0.3, 2.2, -0.1, { ft: "lr", l: -0.05 }],
  ], { drills: [["Look and lean on the floor", "Shoulders first", "off"], ["Curves", "Left and right", "on"]] }),

  // ---------- Basic 3 ----------
  "basic-3.half-swizzle-pumps": (() => {
    const m = [];
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.45;
      m.push(["glideL", ...C(3, 0, 3, a), { e: "out", ft: "l", l: 0.15, s: i === 0 ? ["Glide", "Left forward outside edge", "Counterclockwise: glide on the left foot around the circle, knees bent.", "Lean in"] : null }]);
      m.push(["pumpR", ...C(3, 0, 3, a + 0.22), { e: "in", ft: "r", l: 0.15, s: i === 0 ? ["Pump", "Right inside edge, pumping", "Press the right foot out and back in on its inside edge, like half a swizzle. The left never leaves the ice.", "Out and in"] : null }]);
    }
    m.push(["glideL", ...C(3, 0, 3, 0.9), { e: "out", ft: "l", l: 0.1 }]);
    return chain("Forward half swizzle pumps", m, { drills: [["Half lemons with one foot", "At the boards", "on"], ["Pumps on a circle", "Counterclockwise", "on"], ["Pumps on a circle", "Clockwise", "on"]] });
  })(),

  "basic-3.moving-two-foot-turns": chain("Moving two foot turns on a circle", [
    ["twoFoot", ...C(3, 0, 3, -0.9), { ft: "lr", l: 0.12, s: ["Glide", "Both blades", "Counterclockwise: glide forward on both feet around the circle.", "Lean in"] }],
    ["twoFoot", ...C(3, 0, 3, -0.3), { ft: "lr", l: 0.12 }],
    ["twoFoot", ...C(3, 0, 3, 0.0, "l", true), { ft: "lr", l: -0.12, h: 0.02, s: ["Turn", "Both feet, on the front of the blades", "Turn the shoulders into the circle and turn on both feet to face backward, still moving around.", "Turn"] }],
    ["twoFoot", ...C(3, 0, 3, 0.7, "l", true), { ft: "lr", l: -0.12, s: ["Glide backward", "Both blades", "Keep gliding backward around the circle. Then the other way.", "Glide"] }],
  ], { drills: [["Two foot turns in place", "Both ways", "on"], ["Moving two foot turns", "On a circle, both ways", "on"]] }),

  "basic-3.bkwd-one-foot-glides": chain("Backward one foot glide", [
    lineB("wiggle", -1.6, { ft: "lr", s: ["Wiggle back", "Both blades", "A few backward wiggles or swizzles to get moving.", "Wiggle"] }),
    lineB("twoFoot", -0.9, { ft: "lr" }),
    lineB("backR", -0.3, { ft: "r", s: ["Lift the left foot", "Right blade", "Weight over the right foot, knee soft, and lift the left foot just in front. Look over a shoulder. Hold for a count of 3.", "Balance"] }),
    lineB("backR", 1.6, { ft: "r" }),
  ], { drills: [["Stand on one foot", "10 seconds each", "off"], ["Backward glide, lift a foot", "For 1 second, then 3", "on"], ["Backward one foot glides", "Right and left", "on"]] }),

  "basic-3.bkwd-snowplow-stop": chain("Backward snowplow stop", [
    lineB("twoFoot", -1.8, { ft: "lr", s: ["Glide back", "Both blades", "Glide backward on both feet.", "Glide"] }),
    lineB("twoFoot", -0.6, { ft: "lr" }),
    lineB("bSnowplow", 0.1, { e: "in", ft: "r", s: ["Toe out, heel in", "Right inside edge, scraping", "Bend the knees, turn the right toe out and press its heel into the ice until you stop.", "Heel down"] }),
    lineB("bSnowplow", 0.35, { e: "in", ft: "r" }),
  ], { drills: [["Backward glides", "Knees bent", "on"], ["Backward snowplow at the boards", "Right and left", "on"], ["Backward snowplow stop", "Right and left", "on"]] }),

  "basic-3.fwd-slalom": edges("Forward slalom", {
    r: 1.0, lobes: [["lr", 1], ["lr", -1], ["lr", 1], ["lr", -1]],
    cue: "Feet together, knees bent, and swing both feet from side to side around imaginary cones, leaning with the turn.", callout: "Knees bent",
    drills: [["Ski swings on the floor", "Knees bent, feet together", "off"], ["Slalom around cones", "Slowly", "on"], ["Forward slalom", "Across the ice", "on"]],
  }),

  "basic-3.fwd-pivots": chain("Forward pivot", Array.from({ length: 7 }, (_, i) => {
    const a = (i / 6) * TAU;
    return ["pivot~", -Math.cos(a) * 0.5, Math.sin(a) * 0.5, a, i === 0
      ? { e: "in", ft: "l", pick: [0, 0], s: ["Set the pick", "Left forward inside edge, right toe pick in", "Put the right toe pick into the ice beside you, leg stretched out. Bend the left knee deep.", "Pick in"] }
      : i === 1 ? { e: "in", ft: "l", s: ["Skate around", "Left forward inside edge", "Skate forward around the pick on the left foot. The pick stays in one spot.", "Pick still"] } : { e: "in", ft: "l" }];
  }), { drills: [["Off ice: lunge to the side", "Hold 5 seconds", "off"], ["Pivot at the boards", "Half a circle", "on"], ["Forward pivots", "Both ways", "on"]] }),

  // ---------- Basic 4 ----------
  "basic-4.fi-edge": chain("Forward inside edge", [
    ["pushL", ...C(3, 0, 3, -1.05, "r"), { e: "in", ft: "r", l: -0.05, s: ["Push", "Pushing from the right inside edge", "Push from the right foot onto the left.", "Step on the edge"] }],
    ["glideL", ...C(3, 0, 3, -0.7, "r"), { e: "in", ft: "l", l: -0.2, s: ["Hold the edge", "Left forward inside edge", "Lean into the circle on the left forward inside edge, knee bent, right leg behind. Hold for half a circle.", "Lean in"] }],
    ["glideL", ...C(3, 0, 3, 0.2, "r"), { e: "in", ft: "l", l: -0.2 }],
    ["glideL", ...C(3, 0, 3, 1.1, "r"), { e: "in", ft: "l", l: -0.2 }],
  ], { drills: [["Off ice: one foot, lean in", "5 seconds", "off"], ["Inside edges on a circle", "Half a circle, both feet", "on"], ["Forward inside edges", "Right and left", "on"]] }),

  "basic-4.bkwd-half-swizzle-pumps": (() => {
    const m = [];
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.45;
      m.push(["backR", ...C(3, 0, 3, a, "l", true), { e: "out", ft: "r", l: -0.15, s: i === 0 ? ["Glide back", "Right back outside edge", "Clockwise, backward: glide on the right foot around the circle, looking in.", "Look in"] : null }]);
      // The pumping left blade is on the ice; it was 5 cm above it (bug hunt, 2026-12-04).
      m.push([{ from: "backR", lth: [-0.3, 0.45, 0.2], lshn: [0.5], lft: [0] }, ...C(3, 0, 3, a + 0.22, "l", true), { e: "in", ft: "l", l: -0.15, s: i === 0 ? ["Pump", "Left inside edge, pumping", "Press the left foot out and back in on its inside edge. The right never leaves the ice.", "Out and in"] : null }]);
    }
    m.push(["backR", ...C(3, 0, 3, 0.9, "l", true), { e: "out", ft: "r", l: -0.1 }]);
    return chain("Backward half swizzle pumps", m, { drills: [["Forward pumps", "Both ways", "on"], ["Backward pumps at the boards", "Slowly", "on"], ["Backward pumps on a circle", "Both ways", "on"]] });
  })(),

  "basic-4.fwd-lunges": chain("Forward lunge", [
    line("twoFoot", -1.8, { ft: "lr", s: ["Glide", "Both blades flat", "Glide forward on both feet.", "Glide"] }),
    line("dip", -0.8, { ft: "lr" }),
    line("lunge", 0.0, { ft: "l", s: ["Lunge", "Left blade flat, inside of the right boot on the ice", "Bend the left knee deep and stretch the right leg back, turned out, with the inner side of the boot on the ice. Keep that blade and toe pick off it. Back straight, arms out.", "Back straight"] }),
    line("lunge", 1.4, { ft: "l" }),
    line("twoFoot", 2.0, { ft: "lr", s: ["Up", "Both blades flat", "Bring the right foot in and stand up.", "Up"] }),
  ], { drills: [["Lunges on the floor", "Five each leg", "off"], ["Lunge at the boards", "Holding the rail", "on"], ["Forward lunges", "Both legs", "on"]] }),

  // ---------- Basic 5 ----------
  "basic-5.bo-edge": chain("Backward outside edge", [
    ["backR", ...C(3, 0, 3, -1.0, "l", true), { e: "out", ft: "r", l: -0.2, s: ["Back outside edge", "Right back outside edge", "Clockwise: glide backward on the right foot, leaning into the circle, left leg in front, looking in.", "Lean in"] }],
    ["backR", ...C(3, 0, 3, -0.1, "l", true), { e: "out", ft: "r", l: -0.2 }],
    ["backR", ...C(3, 0, 3, 0.9, "l", true), { e: "out", ft: "r", l: -0.2 }],
  ], { drills: [["Backward one foot glides", "Right and left", "on"], ["Back crossovers then hold", "Count of 3", "on"], ["Back outside edges", "Half a circle, both feet", "on"]] }),

  "basic-5.bi-edge": chain("Backward inside edge", [
    ["backR~", ...C(3, 0, 3, -1.0, "l", true), { e: "in", ft: "l", l: -0.2, s: ["Back inside edge", "Left back inside edge", "Clockwise: glide backward on the left foot, leaning into the circle, right leg in front.", "Lean in"] }],
    ["backR~", ...C(3, 0, 3, -0.1, "l", true), { e: "in", ft: "l", l: -0.2 }],
    ["backR~", ...C(3, 0, 3, 0.9, "l", true), { e: "in", ft: "l", l: -0.2 }],
  ], { drills: [["Backward one foot glides", "Right and left", "on"], ["Back inside edges", "Half a circle, both feet", "on"]] }),

  "basic-5.bkwd-crossovers": chain("Backward crossovers", xoverMoves(["back-cw", "back-cw"]), {
    drills: [["Backward half swizzle pumps", "Both ways", "on"], ["Back crossovers at the boards", "Step in front, slowly", "on"], ["Backward crossovers", "Both ways", "on"]] }),

  "basic-5.adv-two-foot-spin": chain("Advanced two foot spin", [
    ["twoFoot", 0, 0, 0, { ft: "lr", s: ["Wind up", "Both blades flat", "Feet a little apart, knees soft. Right arm forward, left arm back.", "Wind up"] }],
    ["glideL", 0, 0, -0.6, { ft: "lr" }],
    ["twoFootSpin", 0, 0, 0.3, { ft: "lr", ring: [0.075, 3], s: ["Spin", "Both feet, on the front of the blades", "Unwind to the left and pull the arms in tight. Stay tall and centered for 4 to 6 turns.", "Tall and tight"] }],
    ["twoFootSpin", 0, 0, 0.3 + TAU * 5, { ft: "lr" }],
    ["twoFoot", 0, 0, 0.6 + TAU * 5, { ft: "lr", s: ["Stop", "Both blades flat", "Open the arms to slow and stop.", "Open"] }],
  ], { times: [0, 0.12, 0.2, 0.9, 1], turns: "spin", turnFrom: 0.15, drills: [["Two foot spin", "Two turns", "on"], ["Advanced two foot spin", "4 to 6 turns", "on"]] }),

  "basic-5.side-toe-hop": chain("Side toe hop", [
    lineB("backR", -1.6, { e: "out", ft: "r", s: ["Glide back", "Right back outside edge", "Glide backward on the right foot.", "Glide"] }),
    lineB({ from: "toeL", torso: [0.1, 0.5] }, -0.6, { ft: "l", k: "air", pick: [0.1, -0.6], s: ["Toe", "Left toe pick", "Turn sideways and step onto the left toe pick.", "Step"] }),
    [{ from: "bunnyAir", lth: [-0.1, 0, 0.35], rth: [0.1, 0, -0.35] }, 0, -0.1, π + 0.7, { h: 0.2, k: "air", s: ["Hop", "In the air", "Hop sideways off the toe pick.", "Hop"] }],
    lineB("toeL~", 0.4, { ft: "r", pick: [-0.1, 0.4], s: ["Land", "Right toe pick, then the right back outside edge", "Land on the right toe pick and glide away on the right back outside edge.", "Land"] }),
    lineB("land", 1.6, { e: "out", ft: "r" }),
  ], { drills: [["Side hops on the floor", "Left foot to right foot", "off"], ["Side toe hop at the boards", "Hands on the rail", "on"], ["Side toe hop", "Right and left", "on"]] }),

  // ---------- Basic 6 ----------
  "basic-6.fi-three-turn": chain("Forward inside three turn", [
    ["glideL", ...C(2.5, 0, 2.5, -0.9, "r"), { e: "in", ft: "l", l: -0.15, s: ["Forward inside edge", "Left forward inside edge", "Glide on the left forward inside edge, knee bent, arms checked.", "Check"] }],
    ["glideL", ...C(2.5, 0, 2.5, -0.15, "r"), { e: "in", ft: "l", l: -0.15, h: 0.02, s: ["Turn", "Turning on the left foot", "Turn the shoulders into the circle, rise, and turn on the front part of the blade.", "Rise and turn"] }],
    ["backR~", ...C(2.5, 0, 2.5, 0.05, "r", true), { e: "out", ft: "l", l: 0.12, s: ["Back outside edge", "Left back outside edge", "Come out on the left back outside edge, knee bent, checked.", "Check"] }],
    ["backR~", ...C(2.5, 0, 2.5, 0.85, "r", true), { e: "out", ft: "l", l: 0.12 }],
  ], { times: [0, 0.38, 0.5, 1], drills: [["Off ice three turns", "Shoulders first", "off"], ["Forward inside edges", "Count of 4", "on"], ["Forward inside three turns", "Right and left", "on"]] }),

  "basic-6.bkwd-to-fwd-two-foot-turn": chain("Moving backward to forward two foot turn", [
    ["twoFoot", ...C(3, 0, 3, -0.9, "l", true), { ft: "lr", l: -0.12, s: ["Glide backward", "Both blades", "Clockwise, backward: glide on both feet around the circle.", "Look in"] }],
    ["twoFoot", ...C(3, 0, 3, -0.3, "l", true), { ft: "lr", l: -0.12 }],
    ["twoFoot", ...C(3, 0, 3, 0.0, "l"), { ft: "lr", l: 0.12, h: 0.02, s: ["Turn", "Both feet", "Turn the shoulders and turn on both feet to face forward, still moving around.", "Turn"] }],
    ["twoFoot", ...C(3, 0, 3, 0.7, "l"), { ft: "lr", l: 0.12, s: ["Glide forward", "Both blades", "Keep gliding forward around the circle. Then the other way.", "Glide"] }],
  ], { drills: [["Two foot turns in place", "Both ways", "on"], ["Moving turns", "Both ways", "on"]] }),

  "basic-6.bkwd-stroking": chain("Backward stroking", [
    lineB("backR", -2.0, { e: "out", ft: "r", s: ["Glide", "Right back outside edge", "Glide backward on the right foot, knee bent.", "Knee bent"] }),
    lineB("bkPush~", -1.2, { e: "in", ft: "r", s: ["Push", "Pushing from the right inside edge", "Bend the left knee and push the right foot out in front of you in a curve, from its inside edge.", "Push in a C"] }),
    lineB("backR~", -0.4, { e: "out", ft: "l", s: ["Glide", "Left back outside edge", "Bring the right foot in and glide on the left.", "Knee bent"] }),
    lineB("bkPush", 0.4, { e: "in", ft: "l", s: ["Push", "Pushing from the left inside edge", "Now push with the left.", "Push in a C"] }),
    lineB("backR", 1.2, { e: "out", ft: "r" }),
    lineB("backR", 2.0, { e: "out", ft: "r" }),
  ], { drills: [["Backward swizzles", "6 in a row", "on"], ["Backward half swizzles", "On a line", "on"], ["Backward stroking", "Across the ice", "on"]] }),

  "basic-6.one-foot-spin": spin("Beginning one foot spin", {
    pose: "spin", rot: 3, spinS: ["Spin", "Left back inside edge, near the front of the blade", "Rise up on the left foot and bring the arms in. 2 to 4 turns; the free foot can be anywhere comfortable.", "Tall"],
    drills: [["Two foot spin", "4 turns", "on"], ["Two foot to one foot spin", "Lift the right foot", "on"], ["One foot spin", "2 to 4 turns", "on"]],
  }),

  "basic-6.t-stops": chain("T stop", [
    line("glideL~", -2.2, { ft: "r", s: ["Glide", "Right blade flat", "Glide forward on the right foot, knee bent.", "Glide"] }),
    line("glideL~", -1.0, { ft: "r" }),
    line("tStop", -0.2, { ft: "lr", s: ["Put the left down", "Right blade, left outside edge dragging", "Put the left foot down behind the right, turned across like a T, and let its outside edge drag.", "Make a T"] }),
    line("tStop", 0.4, { ft: "lr", s: ["Stop", "Both blades", "Press down on the left until you stop.", "Press"] }),
  ], { drills: [["T position at the boards", "Heel to instep", "on"], ["T stop, slow", "Right and left", "on"], ["T stops", "Right and left", "on"]] }),

  "basic-6.fwd-spiral": chain("Forward spiral on a straight line", [
    line("glideL", -2.0, { ft: "l", s: ["Glide", "Left blade flat", "Push off and glide on the left foot in a straight line.", "Straight"] }),
    line("spiral", -0.8, { ft: "l", s: ["Spiral", "Left blade flat", "Lift the right leg behind, higher than the hip, chest up and forward, arms wide. Hold for a count of 3.", "Free leg high"] }),
    line("spiral", 1.4, { ft: "l" }),
    line("glideL", 2.0, { ft: "l", s: ["Come up", "Left blade flat", "Lower the free leg and stand up tall.", "Up"] }),
  ], { drills: [["Arabesque at a counter", "10 seconds each", "off"], ["Spiral at the boards", "Holding the rail", "on"], ["Forward spiral", "Right or left", "on"]] }),

};

export { chain, jump, jumpMoves, combo, spin, edges, xoverMoves, C, line, lineB, π, TAU };
