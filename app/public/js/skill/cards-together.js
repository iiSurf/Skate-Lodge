/* Skill cards for skating with someone, and with music (the owner, 2026-12-24): synchronized teams, ice dance, pairs,
   theatre on ice and artistry. `mates` puts a partner or the team on the ice beside the skater (mates.js).
   The dances' holds, counts and steps were checked against U.S. Figure Skating's 2026-27 rulebook; the words are our own,
   and every card waits for a coach to check it. */

import { chain, xoverMoves, C, line, lineB, π, TAU } from "./cards-more.js";

const TWO = { ft: "lr" }, IN2 = { e: "in", ft: "lr", k: "flat" }, FLAT = "Both blades flat";
const NAMED = { l: "Left", r: "Right" };
const wear = (p, arms) => ({ ...(typeof p === "string" ? { from: p } : p), ...arms });
/* A card with other arms, others on the ice, and a first cue of its own. */
const withMates = (card, name, mates, { arms, cue, callout, drills, title } = {}) => ({
  ...card, name, mates, drills: drills || card.drills,
  keys: arms ? card.keys.map(([t, p, ...r]) => [t, wear(p, arms), ...r]) : card.keys,
  steps: card.steps.map((s, i) => (i || !cue ? s : [s[0], title || s[1], s[2], s[3], s[4], cue, callout || s[6], ...s.slice(7)])),
});

/* ---------- holds: the skater's arms, and the partner's ---------- */

const HOLD = {
  // Side by side, left hands joined in front, right hands at the partner's hip.
  kilian: [{ lua: [-0.9, 0, 0.5], lfa: [-0.2], rua: [0.2, 0, -0.95], rfa: [-0.3] }, { by: "own", at: [[0, -0.52, 0.06, 0]], arms: { lua: [-0.55, 0, 1.0], lfa: [-0.15], rua: [0.35, 0, -0.7], rfa: [-1.5] } }],
  reverse: [{ rua: [-0.9, 0, -0.5], rfa: [-0.2], lua: [0.2, 0, 0.95], lfa: [-0.3] }, { by: "own", at: [[0, 0.52, 0.06, 0]], arms: { rua: [-0.55, 0, -1.0], rfa: [-0.15], lua: [0.35, 0, 0.7], lfa: [-1.5] } }],
  // Side by side at arm's length.
  hands: [{ lua: [-0.1, 0, 1.2], lfa: [-0.2], rua: [0, 0, -1.0], rfa: [-0.05] }, { by: "own", at: [[0, -1.22, 0, 0]], arms: { lua: [0, 0, 1.0], lfa: [-0.05], rua: [-0.1, 0, -1.2], rfa: [-0.2] } }],
  // Facing each other: one hand at the shoulder blade, the other hands joined out to the side.
  waltz: [{ lua: [-0.45, 0, 1.2], lfa: [-0.5], rua: [-1.15, 0, -0.3], rfa: [-0.5] }, { by: "own", at: [[0, -0.05, 0.56, π]], arms: { rua: [-0.45, 0, -1.2], rfa: [-0.5], lua: [-1.3, 0, 0.3], lfa: [-0.35] } }],
};
/* A partner going backward does the matching step on the other foot. */
const BACK = { glideL: "backR", "glideL~": "backR~", pushL: "backR", "pushL~": "backR~", freeFront: { from: "backR", lth: [0.55], lshn: [0.05], lft: [0.5] }, "freeFront~": { from: "backR~", rth: [0.55], rshn: [0.05], rft: [0.5] }, freeBack: "backR", "freeBack~": "backR~", chasse: "chasse~", "chasse~": "chasse", twoFoot: "twoFoot" };
const asBack = (card) => card.keys.map(([t, p, ...r]) => [t, BACK[p] || "twoFoot", ...r]);
const couple = (card, hold, more = {}) => {
  const [arms, mate] = HOLD[hold];
  return withMates(card, more.name || card.name, [hold === "waltz" ? { ...mate, keys: asBack(card) } : mate], { arms, ...more });
};

/* ---------- a team ---------- */

const SP = 0.92, HP = 1.25; // apart: hands on shoulders, and hand in hand
const SHOULDER = { lua: [0, 0, 1.42], lfa: [-0.1], rua: [0, 0, -1.42], rfa: [-0.1] }, HAND = { lua: [0, 0, 1.05], lfa: [-0.05], rua: [0, 0, -1.05], rfa: [-0.05] };
const row = (list) => list.map(([s, a]) => ({ by: "ice", at: [[0, s, a, 0]] }));
const LINE = row([[SP, 0], [-SP, 0], [2 * SP, 0], [-2 * SP, 0]]);
const BLOCK = row([[SP, 0], [-SP, 0], [0, -1.4], [SP, -1.4], [-SP, -1.4]]);
const RING = (cx, n = 6) => Array.from({ length: n - 1 }, (_, i) => ({ ring: [cx, 0], turn: ((i + 1) * TAU) / n }));
const WHEEL = (cx, spokes) => Array.from({ length: spokes * 2 - 1 }, (_, i) => ({ ring: [cx, 0], turn: (Math.floor((i + 1) / 2) * TAU) / spokes, in: (i + 1) % 2 ? 0.45 : 1 }));
const CROSSING = [...row([[SP, 0], [-SP, 0]]), ...[-0.5, 0.5, 1.5].map((k) => ({ across: [k * SP, 0] }))];
const team = (name, moves, mates, arms, drills, more = {}) => ({ ...chain(name, moves.map(([p, x, z, f, o]) => [arms ? wear(p, arms) : p, x, z, f, o]), { drills }), ...more, mates });
/* Six skaters moving from shape to shape: frames of [time, pose, six [x, z, facing], what the skater stands on and words]. */
const shapes = (name, frames, arms, drills) => ({
  ...chain(name, frames.map(([, p, at, o]) => [wear(p, arms), ...at[0], o]), { times: frames.map((f) => f[0]), drills }),
  mates: [1, 2, 3, 4, 5].map((i) => ({ keys: frames.map(([t, p, at]) => [t, wear(p, arms), ...at[i], 0, 0]) })),
});
const sLine = (z, f = 0, x = 0) => [0, 1, -1, 2, -2, 3].map((i) => [x + (i - 0.5) * SP, z, f]);
const sBlock = (z, f = 0) => [[0, 0], [1, 0], [-1, 0], [1, -1], [-1, -1], [0, -1]].map(([i, k]) => [i * SP, z + k * 1.4, f]);
const sFacing = (z, gap) => [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0], [0, 0]].map(([i, front]) => [i * SP + (front ? 0 : SP / 2), z + (front ? gap : -gap), front ? π : 0]);
const sRing = (z, turn) => [0, 1, 5, 2, 4, 3].map((k) => { const a = turn + (k * TAU) / 6; return [-Math.cos(a) * HP, z + Math.sin(a) * HP, a]; });

/* ---------- steps round a curve ---------- */

/* [pose, foot, edge, words?, how far round (radians)]: forward or back, the middle on the skater's left ("l") or right. */
function round(name, list, { R = 3, side = "l", back = false, from = -1.1, drills, times, lean = 0.15 } = {}) {
  let a = from;
  const s = (side === "l") === !back ? 1 : -1;
  return chain(name, list.map(([p, ft, e, words, d = 0.4]) => {
    const m = [p, ...C(R, 0, R, a, side, back), { e, ft, l: s * lean, s: words || null }];
    a += d;
    return m;
  }), { drills, times });
}
const LFO = "Left forward outside edge", RFI = "Right forward inside edge", LFI = "Left forward inside edge", RFO = "Right forward outside edge";
const RBO = "Right back outside edge", LBI = "Left back inside edge", LBO = "Left back outside edge";

/* Half circles down the rink, each with a swing of the free leg: push, leg behind, leg in front. */
function rolls(name, { edge = "out", back = false, words, counts, drills, lobes = 2 }) {
  const m = [];
  for (let i = 0; i < lobes; i++) {
    const ft = (i % 2 === 0) === !back ? "l" : "r", tw = ft === "l" ? "" : "~", tb = ft === "r" ? "" : "~", R = 1.45;
    // Which way the half circle bows (+x is the skater's left going forward).
    const s = ((ft === "l") === (edge === "out") ? 1 : -1) * (back ? 1 : -1);
    const at = (u) => [s * R * 0.75 * Math.sin(π * u), -2.7 + (i + u) * R * 1.9, Math.atan2(s * 0.75 * π * Math.cos(π * u), 1.9) + (back ? π : 0)];
    const o = { e: edge, ft, l: (back ? 1 : -1) * s * 0.12 }, on = `${NAMED[ft]} ${back ? "back" : "forward"} ${edge === "out" ? "outside" : "inside"} edge`;
    const behind = back ? { from: `backR${tb}`, [ft === "r" ? "lth" : "rth"]: [-0.55], [ft === "r" ? "lshn" : "rshn"]: [0.05] } : `freeBack${tw}`;
    const front = back ? { from: `backR${tb}`, [ft === "r" ? "lth" : "rth"]: [0.6], [ft === "r" ? "lshn" : "rshn"]: [0.05], [ft === "r" ? "lft" : "rft"]: [0.5] } : `freeFront${tw}`;
    m.push([back ? `backR${tb}` : `glideL${tw}`, ...at(0), { ...o, s: [i ? "Other foot" : "Step", on, i ? "And again on the other foot, curving the other way." : words[0], counts[0]] }]);
    m.push([behind, ...at(0.3), { ...o, s: i ? null : ["Reach", on, words[1], counts[1]] }]);
    m.push([front, ...at(0.66), { ...o, s: i ? null : ["Swing", on, words[2], counts[2]] }]);
    m.push([front, ...at(0.9), o]);
  }
  return chain(name, m, { drills });
}

/* A moment of theatre or artistry: [pose, x, z, facing, words, foot]. */
const act = (name, list, drills, mates, still) => ({ ...chain(name, list.map(([p, x, z, f, s, ft = "lr"]) => [p, x, z, f, { ft, s: s && [s[0], ft === "lr" ? FLAT : `${NAMED[ft]} blade flat`, s[1], s[2]] }]), { drills }), ...(mates && { mates }), ...(still && { still }) });
const UP = { lua: [-2.65, 0, 0.35], lfa: [-0.25], rua: [-2.65, 0, -0.35], rfa: [-0.25] };
const WIDE = { lua: [-0.3, 0, 1.75], lfa: [-0.2], rua: [-0.3, 0, -1.75], rfa: [-0.2] };
const SOFT = { lua: [-0.7, 0, 0.75], lfa: [-0.55], rua: [-0.7, 0, -0.75], rfa: [-0.55] };
const HEART = { lua: [-0.85, 0, 0.3], lfa: [-0.5, 0, -1.45], rua: [-0.85, 0, -0.3], rfa: [-0.5, 0, 1.45] };
const SHARP = { lua: [0, 0, 2.75], lfa: [0], rua: [0, 0, -1.5], rfa: [0] };
const SHARP2 = { rua: [0, 0, -2.75], rfa: [0], lua: [0, 0, 1.5], lfa: [0] };
const ONEUP = { lua: [-2.6, 0, 0.25], lfa: [-0.3], rua: [-0.3, 0, -1.2], rfa: [-0.25] };
const smile = { torso: [-0.08], head: [-0.25] };
const duoRow = [{ by: "ice", at: [[0, 1.35, 0, 0]] }, { by: "ice", at: [[0, -1.35, 0, 0]] }];
const inTurn = [{ by: "ice", at: [[0, -1.35, 0, 0]], late: 0.14 }, { by: "ice", at: [[0, -2.7, 0, 0]], late: 0.28 }];

const PROG_CHASSE = round("Progressive and chasse sequence", [
  ["glideL", "l", "out", ["Progressive", LFO, "Outside, then the other foot passes in front on its inside edge, then outside.", "1 and 2"], 0.28], ["glideL~", "r", "in", null, 0.22], ["freeBack", "l", "out", null, 0.45],
  ["chasse~", "r", "in", ["Chasse", RFI, "Now the foot comes down beside you instead of passing, and the other lifts straight up.", "3 and 4"], 0.28], ["glideL", "l", "out", null, 0.45], ["glideL~", "r", "in", null, 0.25], ["freeBack", "l", "out"],
], { drills: [["Step both on the floor", "Passing, then beside", "off"], ["Around a circle", "Count of 4, both ways", "on"]] });

export const togetherCards = (CARDS) => ({
  // ---------- synchronized ----------
  "synchro-1.block": team("Block", [
    line("pushL", -2.4, { ft: "l", s: ["Two rows", "Left blade flat", "Rows straight across and lines straight back. Arms out, hands on your neighbors' shoulders.", "Look across"] }),
    line("glideL~", -1.4, { ft: "r", s: ["Stroke together", "Right blade flat", "Everyone pushes with the same foot on the same count.", "Same foot"] }), line("pushL", -0.4, { ft: "l" }), line("twoFoot", 0.6, TWO),
    line("snowplow", 1.4, { ...IN2, s: ["Stop as one", "Both feet, inside edges, scraping", "Snowplow stop on the same count, still in your rows.", "Stop together"] }), line("snowplow", 1.6, IN2),
  ], BLOCK, SHOULDER, [["Rows on the floor", "Arms up, shoulder hold", "off"], ["Stroking in a block", "Count out loud", "on"], ["Block and stop", "All together", "on"]]),
  "synchro-1.circle": team("Circle", [0, 0.5, 1.1, 1.7].map((a, i) => ["twoFoot", ...C(HP, 0, HP, a), { ...TWO, l: 0.08, s: [["Hand hold", FLAT, "Take hands and stretch the circle until every arm is long.", "Stretch it round"], null, ["Glide around", FLAT, "Glide on two feet, everyone at the same speed. Then the other way.", "Keep it round"]][i] || null }]), RING(HP), HAND, [["Circle on the floor", "Walk both ways", "off"], ["Glide around", "Both ways", "on"]]),
  "synchro-1.line": team("Line", [
    line("pushL", -2.4, { ft: "l", s: ["One line", "Left blade flat", "Side by side, hands on shoulders. Look down the line, not at your feet.", "Straight line"] }),
    line("glideL~", -1.3, { ft: "r", s: ["Stroke together", "Right blade flat", "Small, even pushes. The people in the middle set the speed.", "Same foot"] }), line("pushL", -0.2, { ft: "l" }), line("twoFoot", 0.8, TWO),
    line("snowplow", 1.6, { ...IN2, s: ["Stop as one", "Both feet, inside edges, scraping", "Stop on the count with the line still straight.", "Stop together"] }), line("snowplow", 1.8, IN2),
  ], LINE, SHOULDER, [["A line on the floor", "Walk eight counts", "off"], ["Stroking in a line", "Eight counts", "on"], ["Line and stop", "All together", "on"]]),
  "synchro-1.wheel": team("Wheel, 4 spokes", Array.from({ length: 6 }, (_, i) => [i % 2 ? "pumpR" : "glideL", ...C(1.75, 0, 1.75, i * 0.36), i % 2
    ? { e: "in", ft: "r", l: 0.06, k: "out", s: i === 1 ? ["Pump", "Right inside edge, pumping", "Half swizzle pumps together. The outside skaters go farther, so they push more.", "Pump together"] : null }
    : { e: "out", ft: "l", l: 0.06, s: i ? null : ["Make the spokes", LFO, "Lines like the spokes of a wheel, meeting in the middle. Shoulder hold.", "Straight spokes"] }]), WHEEL(1.75, 4), SHOULDER, [["Wheel on the floor", "Walk it both ways", "off"], ["Three spokes, then four", "Slowly", "on"]]),
  "synchro-1.intersection": team("Intersection", [
    line("glideL", -2.4, { ft: "l", s: ["Two lines", "Left blade flat", "Two lines face each other. Find the gap you'll go through.", "Find your gap"] }), line("twoFoot", -1.2, TWO),
    line("twoFoot", 0, { ...TWO, s: ["Pass through", FLAT, "Glide on two feet, straight through your gap. Eyes ahead.", "Straight through"] }), line("twoFoot", 2.2, TWO),
  ], CROSSING, SHOULDER, [["Walk through the gaps", "On the floor", "off"], ["Glide through", "Slowly", "on"]]),

  "synchro-2.block": team("Block with a glide and a dip", [
    line("pushL", -2.6, { ft: "l", s: ["Stroke", "Left blade flat", "Stroke together in your rows.", "Same foot"] }), line("glideL~", -1.6, { ft: "r" }),
    line("glideL", -0.8, { ft: "l", s: ["One foot glide", "Left blade flat", "Everyone lifts the same foot to the same height.", "Same height"] }), line("glideL", 0.2, { ft: "l" }),
    line("dip", 1.0, { ...TWO, s: ["Dip", FLAT, "Down on the count, and up on the count.", "Down, up"] }), line("dip", 1.5, TWO), line("twoFoot", 2.1, TWO),
  ], BLOCK, SHOULDER, [["The steps in a block on the floor", "Count out loud", "off"], ["Block across the ice", "Rows stay straight", "on"]]),
  "synchro-2.circle": team("Circle with edges and a turn", [
    ["glideL", ...C(HP, 0, HP, 0), { e: "out", ft: "l", l: 0.1, s: ["Outside edge", LFO, "Hand in hand, on the outside edge.", "Edge"] }],
    ["glideL~", ...C(HP, 0, HP, 0.6), { e: "in", ft: "r", l: 0.1, s: ["Inside edge", RFI, "Step onto the inside edge without pulling on the circle.", "Edge"] }],
    ["twoFoot", ...C(HP, 0, HP, 1.2), TWO],
    ["twoFoot", ...C(HP, 0, HP, 1.6, "l", true), { ...TWO, s: ["Turn", "Both feet", "Let go, turn on two feet, and take hands again. Then all of it the other way.", "Turn together"] }], ["twoFoot", ...C(HP, 0, HP, 2.2, "l", true), TWO],
  ], RING(HP), HAND, [["Edges on your own circle", "Both ways", "on"], ["In the team circle", "Both ways", "on"]]),
  "synchro-2.line": team("Line with a crossover each way", [
    line("pushL", -2.4, { ft: "l", s: ["Stroke", "Left blade flat", "Stroke down the ice in one line.", "Same foot"] }), line("glideL~", -1.5, { ft: "r" }),
    ["xoverL", 0.35, -0.6, 0.35, { ft: "r", e: "in", s: ["Cross left", RFI, "One crossover to the left. The whole line slides over together.", "Over"] }], ["glideL", 0.7, 0.1, 0.2, { ft: "l" }],
    ["xoverL~", 0.4, 0.9, -0.35, { ft: "l", e: "in", s: ["Cross right", LFI, "And one back to the right.", "And back"] }], ["twoFoot", 0, 1.9, 0, TWO],
  ], LINE, SHOULDER, [["Crossover walk in a line", "On the floor", "off"], ["One each way", "Slowly", "on"]]),
  "synchro-2.wheel": team("Backward wheel", Array.from({ length: 6 }, (_, i) => [i % 2 ? { from: "backR", lth: [-0.3, 0.45, 0.2], lshn: [0.5], lft: [0] } : "backR", ...C(1.75, 0, 1.75, i * 0.36, "l", true), i % 2
    ? { e: "in", ft: "l", l: -0.06, k: "out", s: i === 1 ? ["Pump", "Left inside edge, pumping", "Backward half swizzle pumps on the same count.", "Pump together"] : null }
    : { e: "out", ft: "r", l: -0.06, s: i ? null : ["Look in", RBO, "Everyone faces the other way and looks toward the middle.", "Look in"] }]), WHEEL(1.75, 4), SHOULDER, [["Backward pumps on a circle", "Both ways", "on"], ["Backward wheel", "Both ways", "on"]]),
  "synchro-2.intersection": team("Intersection on one or two feet", [
    line("glideL", -2.4, { ft: "l", s: ["Two lines", "Left blade flat", "Come in at the same speed as the other line.", "Same speed"] }), line("glideL", -1.2, { ft: "l" }),
    line("glideL", 0, { ft: "l", s: ["Pass through", "Left blade flat", "Hold your glide, on two feet or one, all the way out the other side.", "Hold it"] }), line("glideL", 2.2, { ft: "l" }),
  ], CROSSING, SHOULDER, [["Two feet", "Both lines", "on"], ["One foot", "Both lines", "on"]]),
  "synchro-2.line-to-block": shapes("From a line to a block", [
    [0, "pushL", sLine(-2.4), { ft: "l", s: ["Line", "Left blade flat", "Start in one straight line.", "Line"] }], [0.26, "glideL~", sLine(-1.2), { ft: "r" }],
    [0.62, "twoFoot", sBlock(0.6), { ...TWO, s: ["Change", FLAT, "Half the line slips in behind the other half. Know who you follow.", "Who do you follow?"] }],
    [0.8, "glideL", sBlock(1.4), { ft: "l", s: ["Block", "Left blade flat", "Take the new hold right away and look across your row.", "Rows straight"] }], [1, "glideL", sBlock(2.3), { ft: "l" }],
  ], SHOULDER, [["Walk the change", "On the floor", "off"], ["Line, change, block", "Eight counts", "on"]]),
  "synchro-2.holds": team("Different holds", [
    line(wear("twoFoot", { lua: [-0.5, 0, 0.9], lfa: [-0.2, 0, -0.4], rua: [-0.5, 0, -0.9], rfa: [-0.2, 0, 0.4] }), -2.2, { ...TWO, s: ["Basket weave", FLAT, "Arms cross in front of your neighbors to the hands on the far side.", "Weave"] }),
    line(wear("glideL", { lua: [0.3, 0, 0.75], lfa: [-1.5], rua: [-0.2, 0, -1.3], rfa: [-0.3] }), -0.9, { ft: "l", s: ["Teapot", "Left blade flat", "One hand on your hip, the other through your neighbor's elbow.", "Handle and spout"] }),
    line(wear("glideL", { lua: [0, 0, 1.45], lfa: [-1.5], rua: [0, 0, -1.45], rfa: [-1.5] }), 0.5, { ft: "l", s: ["Goal post", "Left blade flat", "Elbows level, hands up, like a goal post.", "Hands up"] }),
    line(wear("twoFoot", { lua: [-1.45, 0, 0.2], lfa: [-0.1], rua: [-1.45, 0, -0.2], rfa: [-0.1] }), 1.7, { ...TWO, s: ["Choo choo", FLAT, "One behind the other, hands on the hips or shoulders in front, like a train.", "Like a train"] }), line("twoFoot", 2.3, TWO),
  ], LINE.slice(0, 2), null, [["Each hold on the floor", "Change on a count", "off"], ["Two holds in a line", "Change while gliding", "on"]]),

  "synchro-3.block": shapes("Block, two shapes", [
    [0, "pushL", sBlock(-2.2), { ft: "l", s: ["First shape", "Left blade flat", "Two rows of three, stroking together.", "Rows straight"] }], [0.26, "glideL", sBlock(-1.0), { ft: "l" }],
    [0.6, "twoFoot", sBlock(0.6).map(([x, z, f], i) => [x + (i > 2 ? SP / 2 : 0), z + (i > 2 ? 0.45 : 0), f]), { ...TWO, s: ["Second shape", FLAT, "The back row slides into the gaps and closes in.", "Into the gaps"] }],
    [0.8, "lunge", sBlock(1.4).map(([x, z, f], i) => [x + (i > 2 ? SP / 2 : 0), z + (i > 2 ? 0.45 : 0), f]), { ft: "l", s: ["Add a skill", "Left blade flat", "Put in something from Basic 3 to 6. Here, a lunge, all at once.", "All at once"] }], [1, "lunge", sBlock(2.2).map(([x, z, f], i) => [x + (i > 2 ? SP / 2 : 0), z + (i > 2 ? 0.45 : 0), f]), { ft: "l" }],
  ], SHOULDER, [["Both shapes on the floor", "Eight counts each", "off"], ["Both shapes", "With one skill", "on"]]),
  "synchro-3.circle": team("Backward circle on edges", [
    ["backR", ...C(HP, 0, HP, 0, "l", true), { e: "out", ft: "r", l: -0.1, s: ["Back outside edge", RBO, "Hand in hand, gliding backward on the outside edge.", "Look in"] }], ["backR", ...C(HP, 0, HP, 0.7, "l", true), { e: "out", ft: "r", l: -0.1 }],
    ["backR~", ...C(HP, 0, HP, 1.2, "l", true), { e: "in", ft: "l", l: -0.1, s: ["Back inside edge", LBI, "Step to the inside edge together. Then the other way around.", "Together"] }], ["backR~", ...C(HP, 0, HP, 2.0, "l", true), { e: "in", ft: "l", l: -0.1 }],
  ], RING(HP), HAND, [["Back edges on your own", "Both ways", "on"], ["In the circle", "Both ways", "on"]]),
  "synchro-3.line": team("Line, forward and backward", [
    line("pushL", -2.5, { ft: "l", s: ["Forward", "Left blade flat", "Stroke forward in one line.", "Same foot"] }), line("glideL~", -1.5, { ft: "r" }), line("twoFoot", -0.6, TWO),
    lineB("twoFoot", 0.1, { ...TWO, s: ["Turn as one", "Both feet", "Everyone turns on the same count.", "Turn on the count"] }),
    lineB("backR", 0.8, { ft: "r", s: ["Backward", "Right blade flat", "Keep the line straight going backward: check it out of the corner of your eye.", "Check the line"] }), lineB("backR", 2.2, { ft: "r" }),
  ], LINE, SHOULDER, [["Turns in a line", "On the floor", "off"], ["Forward, turn, backward", "Across the ice", "on"]], { still: [0.12, 0.75] }),
  "synchro-3.wheel": team("Backward wheel, 2 spokes", Array.from({ length: 6 }, (_, i) => [i % 2 ? { from: "backR", lth: [-0.3, 0.45, 0.2], lshn: [0.5], lft: [0] } : "backR", ...C(1.75, 0, 1.75, i * 0.36, "l", true), i % 2
    ? { e: "in", ft: "l", l: -0.06, k: "out", s: i === 1 ? ["Pump", "Left inside edge, pumping", "Longer lines mean the ends work harder. Middle skaters take tiny pumps.", "Ends push more"] : null }
    : { e: "out", ft: "r", l: -0.06, s: i ? null : ["Two spokes", RBO, "One long line turning around its middle, half facing each way.", "One long line"] }]), WHEEL(1.75, 2), SHOULDER, [["Four spokes first", "Both ways", "on"], ["Two spokes", "Both ways", "on"]]),
  "synchro-3.intersection": team("Intersection on one foot", [
    line("glideL", -2.4, { ft: "l", s: ["Wrist hold", "Left blade flat", "Hold wrists, not hands. Lines the same distance from the middle.", "Wrists"] }), line("glideL", -1.2, { ft: "l" }),
    line("spiral", 0, { ft: "l", s: ["One foot through", "Left blade flat", "Pass on one foot. Keep the free leg inside your own space.", "One foot"] }), line("glideL", 1.2, { ft: "l" }), line("glideL", 2.2, { ft: "l" }),
  ], CROSSING, HAND, [["One foot glide in a line", "Count of 5", "on"], ["Pass on one foot", "Slowly", "on"]]),
  "synchro-3.line-block-intersection": shapes("Line, block, intersection", [
    [0, "pushL", sLine(-2.8), { ft: "l", s: ["Line", "Left blade flat", "Start in a line.", "Line"] }], [0.14, "glideL", sLine(-2.1), { ft: "l" }],
    [0.38, "twoFoot", sBlock(-0.8), { ...TWO, s: ["Block", FLAT, "Fold into two rows.", "Rows"] }], [0.5, "twoFoot", sBlock(0), TWO],
    [0.68, "twoFoot", sFacing(0.2, 1.3), { ...TWO, s: ["Face each other", "Both feet", "The front row turns around.", "Turn"] }],
    [0.86, "twoFoot", sFacing(0.2, 0), { ...TWO, s: ["Through", FLAT, "The rows pass through each other.", "Through the gaps"] }], [1, "twoFoot", sFacing(0.2, -1.2), TWO],
  ], SHOULDER, [["Walk all three", "On the floor", "off"], ["Two of them", "Then add the third", "on"], ["All three", "Without stopping", "on"]]),
  "synchro-3.creative": team("Creative element", [
    line("glideL", -2.2, { ft: "l", s: ["Glide in", "Left blade flat", "Come in together at one speed.", "Together"] }),
    line("spiral", -1.0, { ft: "l", s: ["Your element", "Left blade flat", "A lunge, a spiral, or a bunny hop: anything your team does well at the same time.", "Same height"] }), line("spiral", 0.8, { ft: "l" }),
    line("glideL", 1.5, { ft: "l", s: ["Out together", "Left blade flat", "Come out on the same count and take your hold again.", "Same count"] }), line("glideL", 2.2, { ft: "l" }),
  ], LINE.slice(0, 2).map((m) => ({ ...m, at: [[0, m.at[0][1] * 1.5, 0, 0]] })), null, [["Pick the element", "Everyone tries it", "off"], ["In a line", "On a count", "on"]]),

  "synchro-4.block": shapes("Block with a turn", [
    [0, "pushL", sBlock(-2.4), { ft: "l", s: ["First shape", "Left blade flat", "Two rows, forward.", "Rows straight"] }], [0.3, "twoFoot", sBlock(-1.0), TWO],
    [0.48, "twoFoot", sBlock(-0.2).map(([x, z, f]) => [x, z, f + π]), { ...TWO, s: ["Turn", "Both feet", "Everyone turns to backward without the rows moving.", "Turn on the count"] }],
    [0.78, "backR", sBlock(1.2).map(([x, z, f], i) => [x + (i > 2 ? SP / 2 : 0), z, f + π]), { ft: "r", s: ["Second shape", "Right blade flat", "Shift into the gaps while you go backward.", "Into the gaps"] }], [1, "backR", sBlock(2.2).map(([x, z, f], i) => [x + (i > 2 ? SP / 2 : 0), z, f + π]), { ft: "r" }],
  ], SHOULDER, [["The turn in rows", "On the floor", "off"], ["Shape, turn, shape", "Across the ice", "on"]]),
  "synchro-4.circle": team("Circle with crossovers and a turn", [
    ["glideL", ...C(HP, 0, HP, 0), { e: "out", ft: "l", l: 0.12, s: ["Edge", LFO, "Hand in hand, on an outside edge.", "Edge"] }],
    ["xoverL", ...C(HP, 0, HP, 0.5), { e: "in", ft: "r", l: 0.12, s: ["Cross", RFI, "Crossovers together, small enough to keep the circle round.", "Small crosses"] }], ["glideL", ...C(HP, 0, HP, 1.0), { e: "out", ft: "l", l: 0.12 }], ["twoFoot", ...C(HP, 0, HP, 1.4), TWO],
    ["twoFoot", ...C(HP, 0, HP, 1.8, "l", true), { ...TWO, s: ["Turn", "Both feet", "Let go, turn, and take hands again.", "Turn"] }],
    ["backR", ...C(HP, 0, HP, 2.3, "l", true), { e: "out", ft: "r", l: -0.12, s: ["Back edges", RBO, "Outside, then inside, backward. Then the whole thing the other way.", "Look in"] }], ["backR~", ...C(HP, 0, HP, 2.9, "l", true), { e: "in", ft: "l", l: -0.12 }],
  ], RING(HP), HAND, [["Each part on its own", "Both ways", "on"], ["All of it", "Both ways", "on"]]),
  "synchro-4.line": team("Line, two holds", [
    line(wear("pushL", SHOULDER), -2.6, { ft: "l", s: ["Shoulder hold", "Left blade flat", "Forward in one line, hands on shoulders.", "Straight line"] }), line(wear("glideL~", SHOULDER), -1.4, { ft: "r" }),
    line(wear("twoFoot", HAND), -0.4, { ...TWO, s: ["Change hold", FLAT, "Slide down to hand hold without losing the line.", "Hands"] }),
    lineB(wear("twoFoot", HAND), 0.5, { ...TWO, s: ["Turn", "Both feet", "Turn on the count.", "Turn"] }), lineB(wear("backR", HAND), 2.2, { ft: "r", s: ["Backward", "Right blade flat", "Backward, arms long, line straight.", "Long arms"] }), lineB(wear("backR", HAND), 2.6, { ft: "r" }),
  ], LINE, null, [["Change holds on the floor", "Eight counts", "off"], ["Forward and backward", "Both holds", "on"]], { still: [0.12, 0.75] }),
  "synchro-4.wheel": team("Backward wheel", [0, 0.5, 1.0, 1.5, 2.0].map((a, i) => [i % 2 ? "xoverL~" : "backR", ...C(1.75, 0, 1.75, a, "l", true), i % 2
    ? { e: "in", ft: "l", l: -0.08, s: i === 1 ? ["Cross", LBI, "Backward crossovers or pumps, all on the same count.", "Cross together"] : null }
    : { e: "out", ft: "r", l: -0.08, s: i ? null : ["Any shape", RBO, "Two, three, or four spokes, going backward. Look to the middle.", "Look in"] }]), WHEEL(1.75, 3), SHOULDER, [["Backward pumps", "Every kind of wheel", "on"], ["Backward crossovers", "In three spokes", "on"]]),
  "synchro-4.intersection": team("Intersection, your shape", [
    line("glideL", -2.4, { ft: "l", s: ["Any shape", "Left blade flat", "Two lines, a box, or a triangle: choose where you'll pass.", "Choose"] }), line("twoFoot", -1.0, TWO),
    line("inaBauer", 0, { ...TWO, s: ["Point of intersection", "Both blades", "Let go of wrists and show a position as you pass. Take hold again right after.", "Show it off"] }), line("glideL", 1.2, { ft: "l" }), line("glideL", 2.2, { ft: "l" }),
  ], CROSSING, null, [["Walk your shape", "On the floor", "off"], ["Pass on two feet", "Then with a position", "on"]]),
  "synchro-4.all-four": shapes("Block, line, intersection, circle", [
    [0, "pushL", sBlock(-2.6), { ft: "l", s: ["Block", "Left blade flat", "Start in two rows.", "Block"] }], [0.12, "glideL", sBlock(-2.0), { ft: "l" }],
    [0.3, "twoFoot", sLine(-0.9), { ...TWO, s: ["Line", FLAT, "The back row opens out into one line.", "Line"] }], [0.4, "twoFoot", sLine(-0.4), TWO],
    [0.56, "twoFoot", sFacing(0, 1.2), { ...TWO, s: ["Intersection", "Both feet", "Every other skater turns, and the halves pass through each other.", "Through"] }], [0.72, "twoFoot", sFacing(0, -0.7), TWO],
    [0.88, "twoFoot", sRing(0, 0.4), { ...TWO, s: ["Circle", FLAT, "Take hands and let the circle turn.", "Take hands"] }], [1, "twoFoot", sRing(0, 1.0), TWO],
  ], HAND, [["Walk all four", "On the floor", "off"], ["Two at a time", "On the ice", "on"], ["All four", "Without stopping", "on"]]),

  // ---------- ice dance ----------
  "dance-1.progressives-6": round("Forward progressives", [
    ["glideL", "l", "out", ["Outside, 2 beats", LFO, "Step onto the outside edge, knee soft.", "1, 2"], 0.45],
    ["glideL~", "r", "in", ["Pass, 1 beat", RFI, "The other foot passes in front and takes your weight on its inside edge.", "3"], 0.3],
    ["freeBack", "l", "out", ["Outside, 3 beats", LFO, "Step onto the outside edge again and hold it, free leg stretched back. Then curve the other way.", "4, 5, 6"], 0.5],
    ["freeBack", "l", "out", null, 0.4], ["glideL~", "r", "in", null, 0.3], ["freeBack", "l", "out"],
  ], { drills: [["Step it on the floor", "2, 1, 3", "off"], ["Around a circle", "Both ways", "on"], ["Curve one way, then the other", "Down the rink", "on"]] }),
  "dance-1.kilian": couple(chain("Kilian hold", [
    ["stand", 0, -1.2, 0, { ...TWO, s: ["Side by side", FLAT, "Stand hip to hip, both facing forward.", "Hip to hip"] }],
    ["twoFoot", 0, -0.8, 0, { ...TWO, s: ["Take hold", FLAT, "Left hands join in front. Right hands meet at the right partner's hip.", "Left in front"] }],
    line("glideL", 0.2, { ft: "l", s: ["Skate in it", "Left blade flat", "Stay close and push together. Shoulders level.", "Stay close"] }), line("glideL", 1.8, { ft: "l" }),
  ]), "kilian", { drills: [["Find the hold on the floor", "Five times", "off"], ["Stroke in the hold", "Across the ice", "on"]] }),
  "dance-1.dutch-corner": couple(round("Dutch Waltz corner steps", [
    ["glideL", "l", "out", ["Left, 3 beats", LFO, "Step onto the left outside edge and hold for three beats around the corner.", "1, 2, 3"], 0.45], ["freeBack", "l", "out", null, 0.55],
    ["glideL~", "r", "in", ["Right, 3 beats", RFI, "Step onto the right inside edge and hold for three more.", "4, 5, 6"], 0.45], ["freeBack~", "r", "in", null, 0.55], ["glideL", "l", "out"],
  ]), "kilian", { drills: [["Hold each edge alone", "3 beats", "on"], ["Both edges with a partner", "Around the end", "on"]] }),
  "dance-1.dutch-waltz": couple(round("Dutch Waltz", [
    ["glideL", "l", "out", ["Progressive", LFO, "Outside for 2, inside for 1, outside for 3: the beat of the waltz.", "2, 1, 3"], 0.35], ["glideL~", "r", "in", null, 0.2], ["freeBack", "l", "out", null, 0.35],
    ["freeFront", "l", "out", ["Swing roll", LFO, "Long, soft swing rolls down the side. Swing the free leg together.", "Swing together"], 0.4],
    ["glideL~", "r", "in", ["Corner", RFI, "Hold the corner edges, then start the pattern again. Kilian hold the whole way, all forward edges.", "3 beats each"], 0.4], ["glideL", "l", "out"],
  ], { R: 3.2 }), "kilian", { drills: [["The pattern alone", "Counting out loud", "on"], ["With a partner", "Slowly", "on"], ["To waltz music", "138 beats a minute", "on"]] }),

  "dance-2.progressive-chasses": PROG_CHASSE,
  "dance-2.slide-chasses": round("Forward slide chasses", [
    ["glideL", "l", "out", ["Outside", LFO, "Step onto the outside edge, knee bent.", "1, 2"], 0.4],
    ["slide~", "r", "in", ["Slide", RFI, "Set the other foot down beside it and let the first foot slide off the front, leg straight.", "3, 4"], 0.45],
    ["glideL", "l", "out", null, 0.4], ["slide~", "r", "in", null, 0.45], ["glideL", "l", "out"],
  ], { drills: [["Slide the foot at the boards", "Straight leg", "on"], ["Around a circle", "Four, both ways", "on"]] }),
  "dance-2.swing-rolls-4": rolls("Forward swing rolls, count of 4", { words: ["Push onto the outside edge.", "Free leg stretched behind.", "Swing it past to the front as you rise."], counts: ["1", "2", "3, 4"], drills: [["Leg swings at the boards", "Tall and easy", "on"], ["Swing rolls", "Count of 6, then 4", "on"]] }),
  "dance-2.cross-rolls": chain("Forward outside cross rolls", [["l", -1], ["r", 1], ["l", -1]].flatMap(([ft, s], i) => {
    const m = ft === "l" ? "" : "~", on = ft === "l" ? LFO : RFO, z = -2.7 + i * 2.1, o = { e: "out", ft, l: -s * 0.14 };
    return [[`xoverL${ft === "l" ? "~" : ""}`, -s * 0.05, z, s * 0.6, { ...o, l: 0, s: [["Cross", on, "Swing the free foot forward, cross it over in front, and set it down on its outside edge.", "Cross in front"], ["Roll over", on, "Roll from one outside edge right onto the other. Push from the outside edge you leave.", "Roll"]][i] || null }],
      [`glideL${m}`, s * 0.9, z + 1.05, 0, o]];
  }).concat([["glideL", 0, 3.5, 0.5, { e: "out", ft: "l" }]]), { drills: [["Outside edges in a row", "On a line", "on"], ["Cross and hold", "Each foot", "on"], ["Cross rolls", "Four in a row", "on"]] }),
  "dance-2.reverse-kilian": couple(chain("Reverse Kilian hold", [
    ["stand", 0, -1.2, 0, { ...TWO, s: ["Switch sides", FLAT, "Like Kilian, with the partners on opposite sides.", "Other side"] }],
    ["twoFoot", 0, -0.8, 0, { ...TWO, s: ["Take hold", FLAT, "Right hands join in front. Left hands meet at the left partner's hip.", "Right in front"] }],
    line("glideL~", 0.2, { ft: "r", s: ["Skate in it", "Right blade flat", "Stay close, hips side by side.", "Stay close"] }), line("glideL~", 1.8, { ft: "r" }),
  ]), "reverse", { drills: [["Both holds on the floor", "Change on a count", "off"], ["Stroke in reverse Kilian", "Across the ice", "on"]] }),
  "dance-2.canasta-tango": couple(round("Canasta Tango", [
    ["glideL", "l", "out", ["Sharp and smooth", LFO, "Reverse Kilian hold, all forward edges. Push from the blade, never the toe.", "Tango"], 0.35], ["glideL~", "r", "in", null, 0.25],
    ["chasse~", "r", "in", ["Chasse", RFI, "Step 4 is a chasse: neat, quick feet.", "Neat feet"], 0.3], ["glideL", "l", "out", null, 0.35],
    ["slide~", "r", "in", ["Slide chasse", RFI, "Steps 7 and 10 slide the free foot out in front, knee bending to match the music.", "Slide"], 0.45], ["freeBack", "l", "out"],
  ], { R: 3.2 }), "reverse", { drills: [["The pattern alone", "Counting", "on"], ["With a partner", "Slowly", "on"], ["To tango music", "104 beats a minute", "on"]] }),

  "dance-3.promenade": round("Promenade progressives", [
    ["glideL", "l", "out", ["Step, 2 beats", LFO, "Step onto the outside edge as if strolling, and rise.", "1, 2"], 0.45], ["freeFront", "l", "out", null, 0.3],
    ["glideL~", "r", "in", ["Quick", RFI, "One beat on the inside edge, passing in front.", "3"], 0.25], ["glideL", "l", "out", ["Quick", LFO, "One beat back on the outside edge.", "4"], 0.3], ["glideL~", "r", "in"],
  ], { drills: [["Stroll it on the floor", "Slow, quick, quick", "off"], ["Around a circle", "Count of 4", "on"]] }),
  "dance-3.inside-swing-rolls": rolls("Forward inside swing rolls", { edge: "in", words: ["Step onto the inside edge, hips square.", "Free leg stretched behind.", "Swing it past to the front without dropping your shoulder."], counts: ["1", "2", "3, 4"], drills: [["Inside edges on a line", "Count of 4", "on"], ["Add the swing", "Both feet", "on"]] }),
  "dance-3.lilt": round("Lilt", [
    ["glideL", "l", "out", ["Down", LFO, "Bend softly as you step.", "Bend"], 0.35],
    [wear("freeFront", { root: { y: 0 }, lth: [-0.05, 0, 0.02], lshn: [0.1], lft: [-0.05] }), "l", "out", ["Rise", LFO, "Straighten that knee and lift the free foot in front, light and easy. Hold the step for two full beats.", "And up"], 0.4],
    ["freeBack", "l", "out", ["Down again", LFO, "Bend into the next step. Your head goes gently up and down, never in a jerk.", "And down"], 0.35], ["glideL~", "r", "in"],
  ], { drills: [["Bend and rise at the boards", "To slow music", "on"], ["Lilt on an edge", "Each foot", "on"]] }),
  "dance-3.cross-behinds": round("Cross behinds", [
    ["glideL", "l", "out", ["Outside", LFO, "Finish the last progressive with speed.", "Speed"], 0.4],
    ["crossBehind", "l", "out", ["Cross behind", LFO, "Set the free foot down behind the other, close and quiet.", "Behind"], 0.35], ["glideL~", "r", "in", ["Step out", RFI, "Step out from the cross and keep the end of the pattern round.", "Keep it round"], 0.4],
    ["crossBehind", "l", "out", null, 0.35], ["glideL~", "r", "in"],
  ], { drills: [["Cross behind at the boards", "Slowly", "on"], ["Two in a row", "On a curve", "on"]] }),
  "dance-3.rhythm-blues": couple(round("Rhythm Blues", [
    ["glideL", "l", "out", ["Progressive", LFO, "A slow progressive, then an outside swing roll. Bend deep and stretch long.", "Slow and deep"], 0.3], ["glideL~", "r", "in", null, 0.2], ["freeFront", "l", "out", null, 0.35],
    ["glideL", "l", "out", ["Promenade", LFO, "Step 5 for two beats, two quick steps, then inside swing rolls.", "Slow, quick, quick"], 0.3], ["freeFront~", "r", "in", null, 0.35],
    ["crossBehind", "l", "out", ["Cross behinds", LFO, "Strong progressives, then crisp cross behinds around the end. Kilian hold the whole way.", "Crisp"], 0.3], ["glideL~", "r", "in"],
  ], { R: 3.2 }), "kilian", { drills: [["The pattern alone", "Counting", "on"], ["With a partner", "Slowly", "on"], ["To blues music", "88 beats a minute", "on"]] }),

  "dance-4.inside-chasse": round("Inside chasse, wide step", [
    ["glideL", "l", "in", ["Inside edge", LFI, "Step onto the inside edge.", "Quick"], 0.3], ["chasse~", "r", "out", ["Chasse", RFO, "The other foot comes down beside it, and the first one lifts.", "Quick"], 0.3],
    [wear("glideL", { rth: [0.1, 0, -0.42], rshn: [0.15], rft: [0.1] }), "l", "in", ["Wide step", LFI, "Step a little wider than usual onto the top of the curve.", "A little wide"], 0.45], ["glideL", "l", "in"],
  ], { side: "r", drills: [["Chasses on an inside edge", "Slowly", "on"], ["Add the wide step", "To the count", "on"]] }),
  "dance-4.four-beat-edge": round("Four beat edge", [
    ["glideL~", "r", "in", ["Step", RFI, "Step onto a long inside edge.", "1"], 0.35], [wear("freeBack~", { root: { y: -0.12 }, rth: [-0.6], rshn: [1.1], rft: [-0.5] }), "r", "in", ["Bend", RFI, "Bend the knee once.", "2"], 0.25],
    ["glideL~", "r", "in", null, 0.2], [wear("freeBack~", { root: { y: -0.12 }, rth: [-0.6], rshn: [1.1], rft: [-0.5] }), "r", "in", ["Bend again", RFI, "Rise and bend again, stretching the free leg out as you do.", "3, 4"], 0.35], ["freeBack~", "r", "in"],
  ], { drills: [["Double knee bend at the boards", "To cha cha music", "on"], ["On an inside edge", "Four beats", "on"]] }),
  "dance-4.cha-cha-end": round("Cha Cha end pattern", [
    ["freeFront", "l", "out", ["Swing roll", LFO, "A deep outside swing roll to start the end pattern.", "Deep"], 0.4], ["xoverL", "r", "in", ["Cross in front", RFI, "Cross in front, or take an open step.", "Front"], 0.3],
    ["crossBehind", "l", "out", ["Cross behind", LFO, "Then a cross behind.", "Behind"], 0.3], ["freeFront~", "r", "in", ["Inside swing", RFI, "An inside swing roll brings you back to the start.", "Swing"], 0.4], ["glideL", "l", "out"],
  ], { drills: [["The crosses alone", "Slowly", "on"], ["The whole end", "To the count", "on"]] }),
  "dance-4.cha-cha": couple(round("Cha Cha", [
    ["glideL", "l", "out", ["Start", LFO, "Two beats outside, two beats inside, then a quick chasse. Kilian or open hold.", "2 and 2"], 0.3], ["glideL~", "r", "in", null, 0.25], ["chasse~", "r", "in", null, 0.2],
    ["freeBack~", "r", "in", ["Four beat edge", RFI, "Bend twice and show the rhythm with the free leg.", "Bend, bend"], 0.35],
    ["twoFoot", "lr", null, ["Slalom", FLAT, "Both feet, knees rising and falling, hips turning under still shoulders.", "Hips"], 0.35],
    ["freeFront", "l", "out", ["End pattern", LFO, "Swing roll, crosses, and an inside swing back to the start.", "Around the end"], 0.35], ["glideL~", "r", "in"],
  ], { R: 3.2 }), "kilian", { drills: [["The pattern alone", "Counting", "on"], ["With a partner", "Slowly", "on"], ["To cha cha music", "100 beats a minute", "on"]] }),

  "dance-5.open-mohawk": chain("Forward inside open mohawk", [
    ["glideL~", ...C(3, 0, 3, -1.1), { e: "in", ft: "r", l: 0.15, s: ["Inside edge", RFI, "Glide on the right forward inside edge around a circle, arms checked across you.", "Steady"] }],
    ["mohawkReady~", ...C(3, 0, 3, -0.4), { e: "in", ft: "r", l: 0.14, s: ["Heel to instep", RFI, "Open your hips and bring the left heel to the inside of the right foot.", "Open up"] }],
    ["backR~", ...C(3, 0, 3, -0.05, "l", true), { e: "in", ft: "l", l: -0.12, s: ["Change feet", LBI, "Set the left foot down going backward and lift the right behind you. The curve never changes.", "Same curve"] }],
    ["backR~", ...C(3, 0, 3, 1.0, "l", true), { e: "in", ft: "l", l: -0.12 }],
  ], { times: [0, 0.38, 0.54, 1], drills: [["Mohawks at the boards", "Hands on the rail", "on"], ["From a standstill", "Both ways", "on"], ["Moving, on a circle", "Both ways", "on"]] }),
  "dance-5.bo-swing-rolls": rolls("Backward outside swing rolls", { back: true, words: ["Push onto the back outside edge, looking over your shoulder.", "Free leg out in front of you.", "Swing it past to the back as you rise."], counts: ["1", "2", "3, 4"], drills: [["Back outside edges on a line", "Count of 4", "on"], ["Add the swing", "Both feet", "on"]] }),
  "dance-5.bkwd-chasse": round("Backward chasse", [
    ["backR", "r", "out", ["Outside", RBO, "Glide on the back outside edge, looking in.", "1"], 0.4], ["chasse", "l", "in", ["Chasse", LBI, "Set the other foot down beside it and lift the first one straight up.", "2"], 0.35],
    ["backR", "r", "out", ["Again", RBO, "Step back onto the outside edge and hold it.", "3, 4"], 0.45], ["chasse", "l", "in", null, 0.35], ["backR", "r", "out"],
  ], { back: true, drills: [["Forward chasses", "Both ways", "on"], ["Backward at the boards", "Slowly", "on"], ["Backward on a circle", "Both ways", "on"]] }),
  "dance-5.waltz-hold": (() => {
    const c = chain("Waltz hold and hand in hand", [
      line("twoFoot", -2.2, { ...TWO, s: ["Waltz hold", FLAT, "Face each other, one forward and one backward. One hand at the shoulder blade, the others joined out to the side.", "Face to face"] }), line("glideL", -1.0, { ft: "l" }),
      line("twoFoot", 0.2, { ...TWO, s: ["Open up", FLAT, "The partner going backward steps forward, keeping one hand.", "Step forward"] }),
      line("glideL", 1.2, { ft: "l", s: ["Hand in hand", "Left blade flat", "Side by side with room between you. Then close back into waltz hold.", "Room between"] }), line("glideL", 2.4, { ft: "l" }),
    ]);
    const [w, wm] = HOLD.waltz, [h, hm] = HOLD.hands;
    return { ...c, keys: c.keys.map(([t, p, ...r]) => [t, wear(p, t < 0.4 ? w : h), ...r]),
      mates: [{ by: "ice", at: [[0, -0.05, 0.56, π], [0.32, -0.05, 0.56, π], [0.66, -1.22, 0, 0], [1, -1.22, 0, 0]], keys: c.keys.map(([t, p, ...r]) => [t, wear(t < 0.4 ? BACK[p] : p, t < 0.4 ? wm.arms : hm.arms), ...r]) }],
      drills: [["Both holds on the floor", "Change on a count", "off"], ["Waltz hold", "One forward, one backward", "on"], ["Open and close", "While gliding", "on"]] };
  })(),
  "dance-5.swing-dance": couple(round("Swing Dance", [
    ["glideL", "l", "out", ["Waltz hold", LFO, "Start face to face: chasses and swing rolls, one of you going backward.", "Face to face"], 0.3], ["chasse~", "r", "in", null, 0.25], ["glideL", "l", "out", null, 0.35],
    ["freeFront", "l", "out", ["Swing", LFO, "Swing your free legs at the same time.", "Swing together"], 0.4],
    ["glideL~", "r", "in", ["Then switch", RFI, "Open to hand in hand, turn, and do it again with the other partner going backward.", "Trade places"], 0.4], ["glideL", "l", "out"],
  ], { R: 3.2 }), "waltz", { drills: [["Each side alone", "Forward and backward", "on"], ["In waltz hold", "Slowly", "on"], ["To foxtrot music", "96 beats a minute", "on"]] }),

  "dance-6.swing-roll-change": chain("Swing roll with a change of edge", [
    ["glideL", 0, -2.6, -0.6, { e: "out", ft: "l", l: 0.14, s: ["Outside, 4 beats", LFO, "A long outside edge, free leg behind.", "1, 2"] }], ["freeBack", -0.75, -1.4, -0.1, { e: "out", ft: "l", l: 0.16 }],
    ["freeFront", -0.55, -0.2, 0.45, { e: "out", ft: "l", l: 0.1, s: ["Swing through", LFO, "Swing the free leg to the front on the third beat.", "3, 4"] }],
    ["freeBack", 0.1, 0.7, 0.5, { e: "in", ft: "l", l: -0.12, s: ["Change edge, 2 beats", LFI, "Press over to the inside edge right on the beat, and let the free leg come back.", "5, 6"] }], ["freeBack", 0.7, 1.9, 0.1, { e: "in", ft: "l", l: -0.14 }],
  ], { drills: [["Change of edge on one foot", "Both feet", "on"], ["Swing roll, count of 4", "Both feet", "on"], ["Put together", "Count of 6", "on"]] }),
  "dance-6.closed-mohawk": chain("Closed inside mohawk", [
    ["glideL~", ...C(3, 0, 3, -1.0), { e: "in", ft: "r", l: 0.15, s: ["Inside edge", RFI, "Glide in on the inside edge, hips square.", "Steady"] }],
    [wear("glideL~", { lth: [0.15, 0.8, 0.02], lshn: [0.35], lft: [0.1] }), ...C(3, 0, 3, -0.4), { e: "in", ft: "r", l: 0.14, s: ["Behind the heel", RFI, "Bring the free foot in close behind the skating foot.", "Close"] }],
    ["chasse", ...C(3, 0, 3, -0.05, "l", true), { e: "in", ft: "l", l: -0.12, s: ["Change, feet closed", LBI, "Change feet and keep the free foot in front, close to the other: hips stay closed.", "Stay closed"] }],
    [wear("backR~", { rth: [-0.35], rshn: [0.15] }), ...C(3, 0, 3, 0.9, "l", true), { e: "in", ft: "l", l: -0.12 }],
  ], { times: [0, 0.38, 0.54, 1], drills: [["Closed position at the boards", "Hold it", "on"], ["From a standstill", "Slowly", "on"], ["On a circle", "To the count", "on"]] }),
  "dance-6.cross-behind-slide": round("Cross behind into a slide chasse", [
    ["glideL", "l", "out", ["Outside", LFO, "Glide on the outside edge.", "Edge"], 0.35], ["crossBehind", "l", "out", ["Cross behind", LFO, "Set the free foot down behind.", "Behind"], 0.35],
    ["slide~", "r", "in", ["Slide", RFI, "Take your weight on the inside edge and let the front foot slide forward off the ice.", "Slide"], 0.5], ["slide~", "r", "in", null, 0.3], ["glideL", "l", "out"],
  ], { drills: [["Cross behind", "On a curve", "on"], ["Slide chasse", "On its own", "on"], ["Both", "Smoothly", "on"]] }),
  "dance-6.fiesta-end": couple(round("Fiesta Tango end pattern", [
    ["glideL", "l", "out", ["Step 10", LFO, "Come into the corner in reverse Kilian.", "Into the corner"], 0.35], ["glideL~", "r", "in", ["Change the hold", RFI, "Move to Kilian hold as step 11 begins.", "Change sides"], 0.35],
    ["glideL", "l", "out", null, 0.3], ["crossBehind", "l", "out", null, 0.3], ["slide~", "r", "in", ["Round it off", RFI, "Keep the end a smooth curve, and be ready to start again.", "Keep it round"], 0.4], ["glideL", "l", "out"],
  ], { R: 2.8 }), "kilian", { drills: [["The steps alone", "Around the end", "on"], ["With the change of hold", "Slowly", "on"]] }),
  "dance-6.hold-change": (() => {
    const c = chain("Kilian to reverse Kilian", [
      line("glideL", -2.4, { ft: "l", s: ["Kilian", "Left blade flat", "Left hands joined in front, hip to hip.", "Left in front"] }), line("twoFoot", -1.2, TWO),
      line("twoFoot", 0, { ...TWO, s: ["Cross over", FLAT, "Let go in front. One partner glides across behind while the other keeps straight.", "Slide behind"] }),
      line("twoFoot", 1.0, { ...TWO, s: ["Reverse Kilian", FLAT, "Right hands join in front. Then change back.", "Right in front"] }), line("glideL~", 2.4, { ft: "r" }),
    ]);
    const [k, km] = HOLD.kilian, [r, rm] = HOLD.reverse;
    return { ...c, keys: c.keys.map(([t, p, ...a]) => [t, t < 0.4 ? wear(p, k) : t < 0.6 ? p : wear(p, r), ...a]),
      mates: [{ by: "ice", at: [[0, -0.52, 0.06, 0], [0.28, -0.52, 0.06, 0], [0.5, 0, -0.75, 0], [0.74, 0.52, 0.06, 0], [1, 0.52, 0.06, 0]], keys: c.keys.map(([t, p, ...a]) => [t, t < 0.4 ? wear(p, km.arms) : t < 0.6 ? p : wear(p, rm.arms), ...a]) }],
      drills: [["Change sides on the floor", "Eight counts", "off"], ["While gliding", "On two feet", "on"], ["While stroking", "To music", "on"]] };
  })(),
  "dance-6.fiesta-tango": couple(round("Fiesta Tango", [
    ["glideL", "l", "out", ["Reverse Kilian", LFO, "Steps 1 to 10 in reverse Kilian: tall, soft knees, easy flow.", "Tall"], 0.3], ["glideL~", "r", "in", null, 0.25], ["freeBack", "l", "out", null, 0.35],
    ["freeFront", "l", "out", ["The long step", LFO, "Step 8: swing on the third count, then change edge right on the beat.", "Swing, change"], 0.4],
    ["glideL~", "r", "in", ["Kilian", RFI, "Change to Kilian at step 11 and hold it to the start of the pattern.", "Change sides"], 0.4], ["glideL", "l", "out"],
  ], { R: 3.2 }), "reverse", { drills: [["The pattern alone", "Counting", "on"], ["With a partner", "Slowly", "on"], ["To tango music", "108 beats a minute", "on"]] }),

  // ---------- pairs ----------
  "pairs-1.hand-hold": couple(CARDS["basic-1.two-foot-glide"], "hands", { name: "Hand to hand hold", title: "Take hands", cue: "Stand side by side at arm's length and take hands. Hold gently: you guide each other, you don't pull.", callout: "Gentle hands", drills: [["Side by side on the floor", "Walk eight counts", "off"], ["Glide hand in hand", "Across the ice", "on"]] }),
  "pairs-1.stroking": withMates(CARDS["basic-3.fwd-stroking"], "Stroking side by side", [{ by: "ice", at: [[0, -1.35, 0, 0]] }], { title: "Match", cue: "No hands. Push at the same time, with the same knee bend and the same free leg.", callout: "Match each other", drills: [["Stroking alone", "To a count", "on"], ["Side by side", "Both ways around", "on"]] }),
  "pairs-1.stroking-hands": couple(CARDS["basic-3.fwd-stroking"], "hands", { name: "Stroking hand in hand", title: "Hand in hand", cue: "The same matching strokes, now holding hands. Keep the space between you the same.", callout: "Same space", drills: [["Side by side, no hands", "Both ways", "on"], ["Hand in hand", "Both ways", "on"]] }),
  "pairs-1.fwd-xovers-eight": couple(CARDS["power.alt-fwd-xovers"], "hands", { name: "Forward crossovers in a figure eight", title: "One circle", cue: "Crossovers around one circle, hand in hand. The outside partner takes longer steps.", callout: "Outside goes farther", drills: [["Your own figure eight", "Alone", "on"], ["Hand in hand", "One circle", "on"], ["The whole figure eight", "Change edges together", "on"]] }),
  "pairs-1.fi-pivots": withMates(CARDS["basic-3.fwd-pivots"], "Inside pivots side by side", [{ by: "ice", at: [[0, -1.7, 0, 0]] }], { title: "Set together", cue: "Set your toe picks on the same count and go around at the same speed.", callout: "Same count", drills: [["Pivots alone", "Both ways", "on"], ["Side by side", "Finish together", "on"]] }),
  "pairs-1.bunny-hops": withMates(CARDS["basic-6.bunny-hop"], "Bunny hops side by side", [{ by: "ice", at: [[0, -1.3, 0, 0]] }], { title: "Count in", cue: "Count it in out loud and glide in at the same speed.", callout: "Count it in", drills: [["Bunny hops alone", "Even ones", "on"], ["Side by side", "On a count", "on"]] }),
  "pairs-2.bkwd-xovers-bo": withMates(CARDS["pre-free-skate.bkwd-xovers-bo-glide"], "Back crossovers to an edge, side by side", [{ by: "own", at: [[0, 1.3, 0, 0]] }], { title: "Side by side", cue: "Backward crossovers side by side, no hands. Look at each other over your shoulder.", callout: "Look at each other", drills: [["Alone", "Both ways", "on"], ["Side by side", "Hold the edge together", "on"]] }),
  "pairs-2.bkwd-xovers-bo-hands": couple(CARDS["pre-free-skate.bkwd-xovers-bo-glide"], "hands", { name: "Back crossovers to an edge, hand in hand", title: "Hand in hand", cue: "The same crossovers holding hands. Finish on the edge with arms long.", callout: "Long arms", drills: [["Side by side, no hands", "Both ways", "on"], ["Hand in hand", "Hold the edge", "on"]] }),
  "pairs-2.bkwd-xovers-eight": couple(CARDS["free-skate-3.alt-bkwd-xovers-bo"], "hands", { name: "Back crossovers in a figure eight", title: "One circle", cue: "Backward crossovers around one circle, hand in hand, then change to the other.", callout: "Look in", drills: [["Your own figure eight", "Alone", "on"], ["Hand in hand", "Slowly", "on"]] }),
  "pairs-2.two-foot-spins": withMates(CARDS["basic-4.two-foot-spin"], "Two foot spins side by side", [{ by: "ice", at: [[0, -1.7, 0, 0]] }], { title: "Start together", cue: "Wind up on the same count, far enough apart that arms never touch.", callout: "Leave room", drills: [["Spins alone", "Two turns", "on"], ["Side by side", "Start and stop together", "on"]] }),
  "pairs-2.waltz-jumps": withMates(CARDS["pre-free-skate.waltz-jump"], "Waltz jumps side by side", [{ by: "ice", at: [[0, -1.7, 0, 0]] }], { title: "Glide in together", cue: "Two or three back crossovers together, step forward on the same count, and go.", callout: "Same count", drills: [["Crossovers into a waltz jump", "Alone", "on"], ["Side by side", "Land together", "on"]] }),
  "pairs-3.progressive-chasses": couple(PROG_CHASSE, "hands", { name: "Progressives and chasses hand in hand", title: "Hand in hand", cue: "Progressives, then chasses, holding hands. Listen for each other's blades.", callout: "Listen", drills: [["The steps alone", "Count of 4", "on"], ["Hand in hand", "Both ways around", "on"]] }),
  "pairs-3.edges-together": withMates(CARDS["free-skate-1.consecutive-edges"], "Edges in shadow or mirror", [{ by: "ice", at: [[0, 0, -1.2, 0]] }], { title: "Shadow", cue: "Shadow: one behind the other, on the same foot and the same curve. Mirror: side by side on opposite feet, curving apart and back.", callout: "Same curve", drills: [["Edges alone", "The same size", "on"], ["Shadow", "One behind the other", "on"], ["Mirror", "Opposite feet", "on"]] }),
  "pairs-3.spirals": (() => {
    const c = CARDS["basic-6.fwd-spiral"], arms = { lua: [-1.3, 0, 0.55], rua: [-1.3, 0, -0.55] };
    return withMates(c, "Spirals together, hand in hand", [{ by: "ice", at: [[0, 0, 1.95, π]], keys: c.keys.map(([t, p, ...r]) => [t, wear(p === "glideL" ? "backR~" : "spiral~", arms), ...r]) }], { arms, title: "Take hands", cue: "One of you forward, one backward, holding hands. Agree who counts.", callout: "Who counts?", drills: [["Your spiral alone", "Forward and backward", "on"], ["Hand in hand", "Legs up together", "on"]] });
  })(),
  "pairs-3.circling-spin": (() => {
    const c = chain("Circling pair spin", [
      ["twoFoot", 0, 0, 0, { ...TWO, s: ["Take hold", FLAT, "Face each other and hold each other's upper arms.", "Hold on"] }],
      ["twoFoot", 0, 0, 0.6, { ...TWO, ring: [0.42, 1], s: ["Go around", "Both feet", "Step around each other, leaning back a little so you balance.", "Lean away"] }],
      ["twoFoot", 0, 0, 0.6 + TAU * 2.5, { ...TWO, s: ["Slow and open", "Both feet", "Let the turning slow, then glide apart with one hand still held.", "Open out"] }], ["twoFoot", 0, 0, 0.9 + TAU * 2.5, TWO],
    ], { times: [0, 0.15, 0.88, 1], turns: "spin", turnFrom: 0.15, drills: [["Around each other on the floor", "Slowly", "off"], ["Two feet, one turn", "Then more", "on"]] });
    const arms = { lua: [-1.25, 0, 0.35], lfa: [-0.25], rua: [-1.25, 0, -0.35], rfa: [-0.25] };
    return withMates(c, c.name, [{ by: "own", at: [[0, 0, 0.72, π]], arms }], { arms });
  })(),
  "pairs-3.salchows": withMates(CARDS["free-skate-2.salchow"], "Salchows side by side", [{ by: "ice", at: [[0, 1.8, 0, 0]] }], { title: "Same entry", cue: "Use the same entry, at the same speed. Leave plenty of room between you.", callout: "Leave room", drills: [["Your Salchow alone", "Five in a row", "on"], ["Side by side", "On a count", "on"]] }),
  "pairs-4.dance-lift": (() => {
    const c = chain("Open dance lift position", [
      ["twoFoot", 0, 0, 0, { ...TWO, s: ["Stand close", FLAT, "Side by side, or one just behind. Do this only with your coach right there.", "Coach there"] }],
      ["dip", 0, 0, 0, { ...TWO, s: ["Bend together", FLAT, "One hand goes under the partner's arm. Both bend on the count.", "Bend, 1, 2"] }],
      [wear("stand", { rua: [-1.5, 0, -0.4], rfa: [-0.25], lua: [-0.2, 0, 1.2] }), 0, 0, 0, { ...TWO, s: ["Rise", FLAT, "The lifted partner jumps, and the other steadies and rises with them. A few inches is plenty.", "Up together"] }],
      ["dip", 0, 0, 0, { ...TWO, s: ["Set down softly", FLAT, "Both knees bend on the way down.", "Soft knees"] }], ["twoFoot", 0, 0, 0, TWO],
    ], { times: [0, 0.25, 0.55, 0.85, 1], drills: [["The position on the floor", "No lifting, coach there", "off"], ["Bend and rise", "Off the ice, coach there", "off"], ["On the ice", "Only with your coach", "on"]] });
    const mate = { keys: [[0, "twoFoot", -0.5, 0.28, 0, 0, 0], [0.25, "dip", -0.5, 0.28, 0, 0, 0], [0.55, wear("hop", { lua: [-0.2, 0, 1.3], rua: [-0.2, 0, -1.3], rth: [-0.6, 0, -0.05], rshn: [1.1] }), -0.5, 0.28, 0, 0.3, 0], [0.85, "dip", -0.5, 0.28, 0, 0, 0], [1, "twoFoot", -0.5, 0.28, 0, 0, 0]] };
    return { ...c, mates: [mate] };
  })(),
  "pairs-4.bo-edges-together": withMates(CARDS["free-skate-2.bkwd-consecutive-edges"], "Back outside edges in shadow or mirror", [{ by: "ice", at: [[0, 0, 1.3, 0]] }], { title: "Shadow", cue: "One behind the other going backward, on the same foot and curve. Then try it as a mirror.", callout: "Same curve", drills: [["Back edges alone", "The same size", "on"], ["Shadow", "Slowly", "on"], ["Mirror", "Opposite feet", "on"]] }),
  "pairs-4.kilian-spiral": (() => {
    const c = CARDS["basic-6.fwd-spiral"], [a, m] = HOLD.kilian;
    return withMates(c, "Spiral in Kilian hold", [{ ...m, at: [[0, -0.6, 0, 0]] }], { arms: { ...a, rua: [-0.2, 0, -1.3] }, title: "Kilian hold", cue: "Take Kilian hold and glide in on the same foot.", callout: "Same foot", drills: [["Kilian hold", "Stroking", "on"], ["Spiral side by side", "No hold", "on"], ["In the hold", "Legs up together", "on"]] });
  })(),
  "pairs-4.waltz-spin": (() => {
    const c = chain("Waltz pair spin", [
      ["twoFoot", 0, 0, 0, { ...TWO, s: ["Waltz hold", FLAT, "Close waltz hold, feet close to each other.", "Close"] }],
      ["twoFoot", 0, 0, 0.5, { ...TWO, ring: [0.3, 1], s: ["Turn as one", "Both feet", "Turn around the space between you, each stepping around the other. Stay tall.", "Stay tall"] }],
      ["glideL", 0, 0, 0.5 + TAU * 1.5, { ft: "l" }],
      ["twoFoot", 0, 0, 0.5 + TAU * 3, { ...TWO, s: ["Open", "Both feet", "Slow down and open out, holding one hand.", "Open out"] }], ["twoFoot", 0, 0, 0.8 + TAU * 3, TWO],
    ], { times: [0, 0.14, 0.5, 0.88, 1], turns: "spin", turnFrom: 0.14, drills: [["Waltz turns on the floor", "Slowly", "off"], ["Two feet", "Two turns", "on"], ["Add one foot", "With your coach", "on"]] });
    const [arms, m] = HOLD.waltz;
    return withMates(c, c.name, [{ ...m, at: [[0, 0, 0.6, π]] }], { arms });
  })(),
  "pairs-4.scratch-spins": withMates(CARDS["pre-free-skate.one-foot-upright-spin"], "Scratch spins side by side", [{ by: "ice", at: [[0, -1.8, 0, 0]] }], { title: "Same entry", cue: "Same entry and same count. Try to turn at the same speed.", callout: "Same speed", drills: [["Your spin alone", "Centered", "on"], ["Side by side", "In and out together", "on"]] }),
  "pairs-4.toe-loops": withMates(CARDS["free-skate-1.toe-loop"], "Toe loops side by side", [{ by: "ice", at: [[0, 1.8, 0, 0]] }], { title: "Same entry", cue: "Same entry, same count, and room between you.", callout: "Leave room", drills: [["Your toe loop alone", "Five in a row", "on"], ["Side by side", "On a count", "on"]] }),

  // ---------- theatre on ice ----------
  "theatre-1.joy": act("Joy", [
    [wear("twoFoot", HEART), 0, -1.6, 0, ["A small start", "Begin small and quiet, hands at your heart. What makes you happy?", "Think of it"]],
    [wear("glideL", { ...UP, ...smile }), 0, -0.4, 0, ["Let it out", "Open up: arms high, chest lifted, a real smile. The back row should feel it.", "Open up"], "l"], [wear("glideL", { ...WIDE, ...smile }), 0, 0.8, 0, null, "l"],
    [wear("twoFoot", { ...UP, ...smile }), 0, 1.6, 0, ["Share it", "Look at one person and give it to them.", "Give it away"]], [wear("twoFoot", { ...WIDE, ...smile }), 0, 1.9, 0, null],
  ], [["Joy in the mirror", "Face, then arms, then all of you", "off"], ["Three ways to show joy", "While gliding", "on"]]),
  "theatre-1.repetition": act("Repetition", [
    [wear("twoFoot", SHARP), 0, -1.8, 0, ["Make a move", "Choose one short, clear move.", "One move"]], [wear("twoFoot", SOFT), 0, -1.1, 0, null],
    [wear("twoFoot", SHARP), 0, -0.4, 0, ["Do it again", "Repeat it so people start to know it.", "Again"]], [wear("twoFoot", SOFT), 0, 0.3, 0, null],
    [wear("dip", SHARP2), 0, 1.0, 0, ["Change one thing", "Now do it lower, slower, or facing the other way.", "One change"]], [wear("twoFoot", SHARP2), 0, 1.7, 0, null],
  ], [["One move, three times", "In the mirror", "off"], ["Repeat, then change it", "On the ice", "on"]]),
  "theatre-1.allegro": act("Allegro: fast and lively", [
    ["march", 0, -2.0, 0, ["Quick feet", "Small, quick steps, up on the front of your blades.", "Light feet"], "l"], ["march~", 0, -1.5, 0.2, null, "r"], ["march", 0, -1.0, -0.2, null, "l"], ["march~", 0, -0.5, 0.2, null, "r"],
    [wear("chasse", UP), 0, 0.2, 0, ["Bounce", "Little lifts and hops, always on the beat.", "Bounce"], "l"], [wear("chasse~", UP), 0, 0.8, 0, null, "r"],
    [wear("twoFoot", SHARP), 0, 1.5, 0, ["Stop clean", "Finish exactly on the last beat, and freeze.", "Freeze"]], [wear("twoFoot", SHARP), 0, 1.6, 0, null],
  ], [["Fast feet on the floor", "16 counts", "off"], ["Fast steps to music", "On the beat", "on"]]),
  "theatre-1.program": act("A program with joy", [
    [wear("twoFoot", HEART), 0, -2.2, 0, ["Beginning", "Start in a clear pose. Make people curious.", "Opening pose"]], ["march", 0, -1.4, 0, ["Fast part", "Lively steps, with one move that keeps coming back.", "Your move"], "l"], ["march~", 0, -0.8, 0, null, "r"],
    [wear("glideL", { ...UP, ...smile }), 0, 0.2, 0, ["The big moment", "Let the joy out at the best part of the music.", "Biggest here"], "l"], [wear("twoFoot", { ...WIDE, ...smile }), 0, 1.6, 0, ["Ending", "End on the last note and hold it.", "Hold"]], [wear("twoFoot", { ...WIDE, ...smile }), 0, 1.7, 0, null],
  ], [["Walk it to the music", "1:30", "off"], ["Skate it in halves", "Then all of it", "on"]], duoRow),
  "theatre-2.instrument": act("Your body is the instrument", [
    [wear("twoFoot", SOFT), 0, -1.4, 0, ["Listen", "Pick one sound in the music: a drum, a violin, a voice.", "Pick a sound"]], [wear("twoFoot", ONEUP), 0, -0.7, 0, ["Play it", "Let one part of you play that sound: a hand, a shoulder, a knee.", "One part"]],
    [wear("glideL", { torso: [0.3, -0.4], ...ONEUP }), 0, 0.3, 0.2, ["Louder", "Let it spread until your whole body is playing.", "All of you"], "l"], [wear("glideL", { torso: [-0.15, 0.3], ...UP }), 0, 1.4, 0, null, "l"],
  ], [["One sound, one body part", "Sitting down", "off"], ["Add a part at a time", "While gliding", "on"]]),
  "theatre-2.canon": act("Canon: one after another", [
    [wear("twoFoot", SOFT), 0.9, 0, 0, ["You start", "The first skater does the move alone.", "First"]], [wear("twoFoot", UP), 0.9, 0, 0, null],
    [wear("dip", WIDE), 0.9, 0, 0, ["They follow", "The next one starts the same move a few counts later, and then the next, like a ripple.", "Ripple"]], [wear("twoFoot", SHARP), 0.9, 0, 0, null],
    [wear("twoFoot", SOFT), 0.9, 0, 0, ["Finish", "Wait still until the last skater is done.", "Wait for them"]], [wear("twoFoot", SOFT), 0.9, 0, 0, null], [wear("twoFoot", SOFT), 0.9, 0, 0, null],
  ], [["Ripple down a line", "Four counts apart", "off"], ["Two counts apart", "On the ice", "on"]], inTurn),
  "theatre-2.soft": act("Soft and flowing", [
    [wear("glideL", SOFT), 0, -2.0, 0.2, ["Breathe", "Let your arms float up as you breathe in.", "Breathe in"], "l"], [wear("glideL", { ...UP, torso: [-0.1, 0.2] }), 0.3, -0.9, 0, null, "l"],
    [wear("glideL~", { ...SOFT, torso: [0.25, -0.2] }), 0, 0.3, -0.2, ["No corners", "One move melts into the next. Fingers arrive last.", "Melt"], "r"],
    ["inaBauer", -0.2, 1.3, 0, ["Light", "Skate as if the ice were a cloud, with quiet blades.", "Quiet blades"]], [wear("twoFoot", SOFT), -0.2, 2.2, 0, null],
  ], [["Arms like seaweed", "In the mirror", "off"], ["One long flowing line", "To slow music", "on"]]),
  "theatre-2.program": act("A program with canon", [
    [wear("twoFoot", SOFT), 0.9, -2.0, 0, ["Beginning", "Start soft, playing one sound with one part of you.", "Quiet start"]], [wear("glideL", UP), 0.9, -1.0, 0, ["Canon", "Pass a move down the group, one after another.", "Ripple"], "l"], [wear("dip", WIDE), 0.9, 0, 0, null],
    [wear("glideL", SOFT), 0.9, 0.9, 0, ["Together", "Come back together in long, soft lines.", "Flow"], "l"], [wear("twoFoot", ONEUP), 0.9, 1.7, 0, ["Ending", "Finish quietly and hold it.", "Hold"]], [wear("twoFoot", ONEUP), 0.9, 1.7, 0, null],
  ], [["Walk it to the music", "1:30", "off"], ["Skate it in halves", "Then all of it", "on"]], inTurn),
  "theatre-3.traveling": act("Traveling through space", [
    [wear("pushL", WIDE), -1.4, -2.0, 0.6, ["Where to?", "Decide where you're going before you move. Use the whole rink.", "Choose a spot"], "l"], [wear("glideL", WIDE), 0.2, -0.8, 0.9, null, "l"],
    [wear("glideL~", UP), 1.3, 0.4, 0.1, ["Change the path", "Curves, zigzags, straight lines: each one tells a different story.", "Curve or line"], "r"], ["spreadEagle", 0.4, 1.5, -0.9 + π / 2, null],
    [wear("twoFoot", SHARP), -0.8, 2.2, 0, ["Arrive", "Get there as if it mattered.", "Arrive"]], [wear("twoFoot", SHARP), -0.8, 2.2, 0, null],
  ], [["Draw your path on paper", "Three shapes", "off"], ["Skate the path", "Corner to corner", "on"]]),
  "theatre-3.mirroring": act("Mirroring", [
    [wear("twoFoot", SOFT), 0.75, 0, -π / 2, ["Face each other", "Stand face to face, like looking into a mirror.", "Eyes on them"]], [wear("twoFoot", ONEUP), 0.75, 0, -π / 2, ["Move slowly", "One leads, slowly. The other copies as a reflection: your left is their right.", "Slowly"]],
    [wear("dip", WIDE), 0.75, 0, -π / 2, null], [wear("twoFoot", SHARP), 0.75, 0, -π / 2, ["Trade", "Swap who leads without stopping. Can people tell who it is?", "Who leads?"]], [wear("twoFoot", SOFT), 0.75, 0, -π / 2, null],
  ], [["Mirror game", "One minute each", "off"], ["Mirror while gliding", "Side by side", "on"]], [{ mirror: 0 }], [0.35, -1.85]),
  "theatre-3.unison": act("Unison", [
    [wear("pushL", WIDE), 0, -2.0, 0, ["As one", "Everyone does the same thing at the same time.", "All together"], "l"], [wear("glideL", ONEUP), 0, -0.9, 0, null, "l"],
    [wear("dip", SHARP), 0, 0.2, 0, ["Same everything", "Same height, same angles, same look on your face.", "Same angles"]], [wear("twoFoot", SHARP2), 0, 1.0, 0, null],
    [wear("twoFoot", UP), 0, 1.8, 0, ["Breathe together", "Breathe in together before each move. That's what keeps you in time.", "One breath"]], [wear("twoFoot", UP), 0, 1.9, 0, null],
  ], [["Eight counts together", "Film it and look", "off"], ["Eight counts on the ice", "Count out loud, then don't", "on"]], duoRow),
  "theatre-3.program": act("A program that travels", [
    [wear("pushL", WIDE), 0, -2.4, 0, ["Travel", "Cover the ice together from the first note.", "Go somewhere"], "l"], [wear("glideL", WIDE), 0, -1.2, 0, null, "l"],
    [wear("twoFoot", ONEUP), 0, -0.2, 0, ["Mirror", "Two of you face each other and mirror.", "Mirror"]], [wear("dip", WIDE), 0, 0.5, 0, null],
    [wear("glideL", UP), 0, 1.4, 0, ["Unison", "Then everyone together, all the way to the ending.", "All together"], "l"], [wear("twoFoot", SHARP), 0, 2.2, 0, null],
  ], [["Walk it to the music", "1:30", "off"], ["Skate it in halves", "Then all of it", "on"]], duoRow),
  "theatre-4.rhythm": act("Rhythm", [
    ["march", 0, -1.6, 0, ["Find the beat", "Step to the steady beat: 1, 2, 3, 4.", "1, 2, 3, 4"], "l"], ["march~", 0, -1.1, 0, null, "r"], ["march", 0, -0.6, 0, null, "l"], ["march~", 0, -0.1, 0, null, "r"],
    [wear("twoFoot", SHARP), 0, 0.5, 0, ["Play with it", "Clap, stamp, or pause where people don't expect it.", "Surprise"]], [wear("twoFoot", SHARP2), 0, 0.9, 0, null], ["march", 0, 1.4, 0, ["Back to the beat", "Come back to the steady beat together.", "And 1"], "l"], ["twoFoot", 0, 1.8, 0, null],
  ], [["Clap the beat, then between it", "One song", "off"], ["Step to three songs", "Slow, medium, fast", "on"]]),
  "theatre-4.call-response": act("Call and response", [
    [wear("twoFoot", SHARP), 0.8, 0, -0.5, ["Call", "One skater, or half the group, does a move like asking a question.", "Ask"]], [wear("twoFoot", SOFT), 0.8, 0, -0.5, ["Wait", "Hold still and look at them while they answer.", "Listen"]], [wear("twoFoot", SOFT), 0.8, 0, -0.5, null],
    [wear("dip", UP), 0.8, 0, -0.5, ["Call again", "Ask something new. The answer can copy you or argue back.", "Ask again"]], [wear("twoFoot", SOFT), 0.8, 0, -0.5, null], [wear("twoFoot", SOFT), 0.8, 0, -0.5, null],
  ], [["Clap and answer", "In pairs", "off"], ["Move and answer", "Across the ice", "on"]], [{ keys: [[0, wear("twoFoot", SOFT), -0.8, 0, 0.5], [0.24, wear("twoFoot", SOFT), -0.8, 0, 0.5], [0.42, wear("twoFoot", SHARP2), -0.8, 0, 0.5], [0.62, wear("twoFoot", SOFT), -0.8, 0, 0.5], [0.84, wear("lunge", UP), -0.8, 0, 0.5], [1, wear("lunge", UP), -0.8, 0, 0.5]] }], [0.08, -0.6]),
  "theatre-4.percussive": act("Sharp and fast", [
    [wear("ready", SHARP), 0, -1.4, 0, ["Hit it", "Get to each position fast, and stop dead.", "Hit"]], [wear("ready", SHARP), 0, -1.2, 0, null], [wear("ready", SHARP2), 0, -0.4, 0.5, ["Hit, hold", "Like a drum: hit, hold, hit, hold.", "Hold"]], [wear("ready", SHARP2), 0, -0.2, 0.5, null],
    [wear("lunge", SHARP), 0, 0.7, 0, ["Big hit", "Save the biggest one for the loudest sound.", "Biggest"], "l"], [wear("lunge", SHARP), 0, 1.0, 0, null, "l"], ["twoFoot", 0, 1.8, 0, null],
  ], [["Four hits in the mirror", "Freeze after each", "off"], ["Hits to a drum", "On the ice", "on"]]),
  "theatre-4.program": act("A program with rhythm", [
    ["march", 0, -2.2, 0, ["Beat", "Set the beat with your feet.", "1, 2, 3, 4"], "l"], ["march~", 0, -1.6, 0, null, "r"], [wear("twoFoot", SHARP), 0, -0.9, 0, ["Call", "One asks, the others answer.", "Ask"]], [wear("twoFoot", SOFT), 0, -0.3, 0, null],
    [wear("ready", SHARP2), 0, 0.5, 0, ["Sharp part", "Fast, sharp moves together.", "Hit"]], [wear("lunge", SHARP), 0, 1.4, 0, ["Ending", "End on the biggest beat.", "Freeze"], "l"], [wear("lunge", SHARP), 0, 1.7, 0, null, "l"],
  ], [["Walk it to the music", "1:30", "off"], ["Skate it in halves", "Then all of it", "on"]], [{ ...duoRow[0], late: 0.08 }, { ...duoRow[1], late: 0.08 }]),

  // ---------- artistry in motion ----------
  "artistry-1.dance-basics": act("Basic dance moves", [
    ["dip", 0, -1.2, 0, ["Plie", "Bend both knees with your back tall. It starts and ends almost everything.", "Bend"]], [wear("twoFoot", UP), 0, -0.6, 0, ["Releve", "Rise up tall and long.", "Rise"]],
    [wear("freeFront", SOFT), 0, 0.2, 0, ["Tendu", "Stretch one leg out until the toe just touches or lifts.", "Stretch"], "l"], [wear("spiral", WIDE), 0, 1.2, 0, ["Arabesque", "One leg long behind you. On the ice, that's a spiral.", "Long line"], "l"], ["glideL", 0, 2.0, 0, null, "l"],
  ], [["Plie, releve, tendu", "At a counter, eight each", "off"], ["Find them on the ice", "One of each", "on"]]),
  "artistry-1.rhythm": act("Tempo, rhythm, and music", [
    ["march", 0, -1.8, 0, ["Tempo", "Tempo is how fast the beat goes. Step on every beat.", "Every beat"], "l"], ["march~", 0, -1.3, 0, null, "r"], ["march", 0, -0.8, 0, null, "l"],
    ["glideL", 0, 0, 0, ["Rhythm", "Rhythm is the pattern of long and short. Try slow, slow, quick, quick.", "Slow, quick"], "l"], ["glideL~", 0, 0.8, 0, null, "r"], [wear("twoFoot", WIDE), 0, 1.6, 0, ["Music", "Find the start of each phrase and begin something new there.", "New phrase"]], [wear("twoFoot", WIDE), 0, 1.9, 0, null],
  ], [["Clap a song's beat", "Then its rhythm", "off"], ["Stroke to three tempos", "Slow, medium, fast", "on"]]),
  "artistry-1.expression": act("Showing a feeling with your face", [
    [wear("twoFoot", { ...HEART, head: [0.15] }), 0, -1.2, 0, ["Quiet", "Start with your eyes. Think the feeling before you show it.", "Eyes first"]], [wear("glideL", { ...WIDE, ...smile }), 0, -0.1, 0, ["Happy", "Lift your eyebrows and cheeks. Let your chest follow.", "Lift"], "l"],
    [wear("lunge", SHARP), 0, 1.0, 0, ["Strong", "Steady eyes, chin level.", "Steady eyes"], "l"], [wear("twoFoot", SOFT), 0, 1.8, 0, ["Look up", "Look out at the people, not down at the ice.", "Look out"]], [wear("twoFoot", SOFT), 0, 1.9, 0, null],
  ], [["Four feelings in the mirror", "Face only", "off"], ["One feeling each lap", "Look at someone", "on"]]),
  "artistry-1.levels": act("High, middle, and low", [
    [wear("glideL", UP), 0, -1.8, 0, ["High", "Reach up: arms, chest, eyes.", "High"], "l"], [wear("glideL", WIDE), 0, -0.7, 0, ["Middle", "Level arms, soft knees.", "Middle"], "l"],
    ["lunge", 0, 0.5, 0, ["Low", "Down in a lunge or a deep dip. Mix all three so it's never flat.", "Low"], "l"], ["lunge", 0, 1.0, 0, null, "l"], [wear("twoFoot", UP), 0, 1.9, 0, null],
  ], [["Three shapes at three heights", "In the mirror", "off"], ["High, middle, low", "While gliding", "on"]]),
  "artistry-1.program": act("How a program is put together", [
    [wear("twoFoot", ONEUP), 0, -2.2, 0, ["Opening", "A clear pose, then something people remember in the first ten seconds.", "Opening"]], ["pushL", 0, -1.2, 0, ["Middle", "Spread your best skills out and join them with steps.", "Spread out"], "l"], ["glideL~", 0, -0.2, 0, null, "r"],
    ["spiral", 0, 0.9, 0, ["Highlight", "Put your best moment on the best part of the music.", "Best moment"], "l"], [wear("twoFoot", SHARP), 0, 2.0, 0, ["Ending", "Finish with the music and hold it.", "Hold"]], [wear("twoFoot", SHARP), 0, 2.1, 0, null],
  ], [["Draw your program", "Where each skill goes", "off"], ["Skate the drawing", "No music, then with it", "on"]]),
  "artistry-2.classical-music": act("Classical music", [
    [wear("glideL", SOFT), 0, -2.0, 0.15, ["Listen for the line", "Classical music moves in long lines. Match one long glide to each.", "Long line"], "l"], [wear("spiral", WIDE), 0.2, -0.7, 0, null, "l"],
    [wear("glideL~", UP), 0, 0.6, -0.15, ["Grow", "When the music swells, you get bigger too.", "Grow"], "r"], ["layback", 0, 1.6, 0, ["Settle", "Let it fade and end softly.", "Fade"], "l"], ["glideL", 0, 2.2, 0, null, "l"],
  ], [["Listen with eyes closed", "Raise a hand at each phrase", "off"], ["One glide for each phrase", "To a slow piece", "on"]]),
  "artistry-2.torso": act("Chest and back", [
    [wear("twoFoot", SOFT), 0, -1.4, 0, ["Tall", "Ribs over hips, shoulders down, neck long.", "Tall"]], [wear("glideL", { ...WIDE, torso: [0.05, 0.5] }), 0, -0.4, 0, ["Turn", "Turn your ribs over your hips without moving the hips.", "Ribs turn"], "l"],
    [wear("glideL", { ...WIDE, torso: [-0.3, 0], head: [-0.3] }), 0, 0.6, 0, ["Open", "Lift the breastbone and open your upper back.", "Open"], "l"], [wear("twoFoot", { torso: [0.55], head: [0.35], ...HEART }), 0, 1.6, 0, ["Curve", "Round forward from the middle of your back.", "Curve"]], ["twoFoot", 0, 2.0, 0, null],
  ], [["Turn, open, curve", "Sitting on a chair", "off"], ["The same while gliding", "Two feet, then one", "on"]]),
  "artistry-2.arms": act("Carrying the arms", [
    [wear("twoFoot", { lua: [-0.35, 0, 0.3], lfa: [-0.5, 0, -0.4], rua: [-0.35, 0, -0.3], rfa: [-0.5, 0, 0.4] }), 0, -1.4, 0, ["Low", "Arms rounded in front of your hips, as if around a big ball.", "Round"]],
    [wear("glideL", { lua: [-1.2, 0, 0.35], lfa: [-0.4, 0, -0.5], rua: [-1.2, 0, -0.35], rfa: [-0.4, 0, 0.5] }), 0, -0.5, 0, ["Front", "Lift the ball to the height of your ribs. Elbows stay up.", "Elbows up"], "l"],
    [wear("glideL", { lua: [-0.2, 0, 1.45], lfa: [-0.3], rua: [-0.2, 0, -1.45], rfa: [-0.3] }), 0, 0.5, 0, ["Side", "Open to the sides, hands a little in front of you.", "Open"], "l"],
    [wear("glideL", UP), 0, 1.4, 0, ["High", "Frame your face from above, shoulders still down.", "Frame your face"], "l"], ["glideL", 0, 2.1, 0, null, "l"],
  ], [["Low, front, side, high", "In the mirror, slowly", "off"], ["The same while gliding", "One foot", "on"]]),
  "artistry-2.classical-moves": act("Classical dance moves", [
    [wear("freeFront", UP), 0, -2.0, 0, ["Attitude in front", "One leg lifted in front, arms high.", "Lift"], "l"], [wear("glideL", { ...ONEUP, rth: [0.8, 0, -0.35], rshn: [1.2], rft: [0.5] }), 0, -0.8, 0, ["Attitude behind", "The free leg bent behind you, knee out to the side.", "Knee out"], "l"],
    [wear("spiral", WIDE), 0, 0.4, 0, ["Arabesque", "Now stretch it long.", "Stretch"], "l"], [wear("glideL", SOFT), 0, 1.4, 0, ["Join them", "Move from one to the next without a stop.", "No stops"], "l"], ["glideL", 0, 2.0, 0, null, "l"],
  ], [["Each position at a counter", "Hold 5 seconds", "off"], ["Two in a row", "On one glide", "on"]]),
  "artistry-2.choreography": act("Make up your own steps", [
    [wear("twoFoot", ONEUP), 0, -2.0, 0, ["Start with the music", "Listen first. Write down what you see in your head.", "Listen"]], ["pushL", 0.3, -1.0, 0.3, ["Try things", "Try three ideas for each part. Keep the one that feels best.", "Three ideas"], "l"], ["spreadEagle", 0.5, 0, π / 2, null],
    [wear("glideL~", WIDE), 0, 1.0, -0.3, ["Join them up", "Find steps that lead from one idea into the next.", "Connect"], "r"], [wear("twoFoot", SHARP), 0, 2.0, 0, ["Show someone", "Skate it for a friend and ask what they remember.", "Show it"]], [wear("twoFoot", SHARP), 0, 2.1, 0, null],
  ], [["Eight counts of your own", "On the floor", "off"], ["Sixteen counts", "On the ice", "on"]]),
  "artistry-3.jazz": act("Jazz", [
    [wear("ready", { torso: [0.25, -0.3], ...SHARP }), 0, -1.6, 0.3, ["Low and loose", "Knees bent, hips free, shoulders easy.", "Loose"]], [wear("ready", { torso: [0.25, 0.3], ...SHARP2 }), 0, -0.8, -0.3, ["One part at a time", "Move just a shoulder, just a hip, or just your ribs.", "Just one"]],
    ["march", 0, 0, 0, null, "l"], [wear("lunge", WIDE), 0, 0.9, 0, ["Off the beat", "Hit the beat in between and play with it.", "In between"], "l"], [wear("twoFoot", SHARP), 0, 1.8, 0, null],
  ], [["Shoulders, ribs, hips", "One at a time", "off"], ["Steps to a jazz song", "On and off the beat", "on"]]),
  "artistry-3.contemporary": act("Contemporary music", [
    [wear("twoFoot", { torso: [0.7], head: [0.4], ...HEART }), 0, -1.6, 0, ["Curl", "Curl in from the middle, as if something pulled you.", "Curl in"]], [wear("glideL", { ...WIDE, torso: [-0.25, 0.4], head: [-0.3] }), 0, -0.5, 0.2, ["Release", "Let go and open out. Fall off balance and catch it.", "Let go"], "l"],
    ["kneeSlide", 0, 0.8, 0, ["Down to the ice", "The floor is part of the dance.", "Down"], "l"], ["kneeSlide", 0, 1.3, 0, null, "l"], [wear("twoFoot", ONEUP), 0, 2.2, 0, null],
  ], [["Curl and release", "With your breath", "off"], ["One long phrase", "Without counting", "on"]]),
  "artistry-3.connecting": act("Connecting moves", [
    ["glideL", 0, -3.2, 0, ["Speed", "Glide in with plenty of speed. Each of these carries it on to the next.", "Speed first"], "l"], ["inaBauer", 0, -2.4, 0.1, ["Ina Bauer", "Front knee bent, back leg straight, feet on two lines, back arched.", "Two lines"]], ["inaBauer", 0, -1.6, 0.1, null],
    ["spreadEagle", 0, -0.7, π / 2, ["Spread eagle", "Heels toward each other, toes out, hips open, gliding sideways.", "Hips open"]], ["spreadEagle", 0, 0.1, π / 2, null],
    ["spiral", 0, 1.1, 0, ["Spiral", "Leg high behind, chest up.", "Leg high"], "l"], ["spiral", 0, 1.8, 0, null, "l"], ["kneeSlide", 0, 2.8, 0, ["Knee slide", "One foot flat, down onto the other knee. Learn this one with your coach, in knee pads.", "Coach first"], "l"], ["kneeSlide", 0, 3.4, 0, null, "l"],
  ], [["Hip openers", "Before you skate", "off"], ["Each one at the boards", "Then in the open", "on"], ["Two joined together", "Without a push", "on"]], undefined, [0.22, 0.95]),
  "artistry-3.footwork": act("Footwork at three levels", [
    [wear("glideL", UP), 0, -2.0, 0.3, ["High", "A turn or toe steps with arms high.", "High"], "l"], [wear("twoFoot", UP), 0.3, -1.2, π, null], [wear("glideL~", WIDE), 0, -0.2, TAU - 0.2, ["Middle", "Edges and mohawks with level arms.", "Middle"], "r"],
    [wear("lunge", ONEUP), 0, 0.9, TAU, ["Low", "Drop into a lunge or a shoot the duck, then come up into the next step.", "Low"], "l"], [wear("glideL", WIDE), 0, 2.0, TAU, null, "l"],
  ], [["Pick three steps", "One for each level", "off"], ["Join them", "Down the ice", "on"]]),
  "artistry-3.spiral-sequence": withMates(CARDS["free-skate-2.alt-spirals"], "Spiral sequence", undefined, { title: "First spiral", cue: "Hold the first spiral long enough to be seen, then flow into the next.", callout: "Hold it", drills: [["Leg lifts at a counter", "Ten each", "off"], ["Two spirals", "Different edges", "on"], ["Three in a row", "With arms", "on"]] }),
  "artistry-3.interpreting": act("Showing what the music says", [
    [wear("glideL", SOFT), 0, -2.0, 0, ["Quiet parts", "Quiet music: small, close moves.", "Small"], "l"], [wear("glideL", HEART), 0, -1.1, 0, null, "l"], [wear("lunge", SHARP), 0, 0, 0, ["Loud parts", "Loud music: big shapes and speed.", "Big"], "l"], [wear("twoFoot", UP), 0, 0.9, 0, null],
    [wear("glideL~", { ...SOFT, torso: [0.2, -0.3] }), 0, 1.8, 0, ["The story", "Decide what the music is saying and tell it your way.", "Tell it"], "r"], ["glideL~", 0, 2.4, 0, null, "r"],
  ], [["Draw the music", "Loud, quiet, fast, slow", "off"], ["Skate one song two ways", "Which one was true?", "on"]]),
  "artistry-4.presentation": act("Presentation and style", [
    [wear("twoFoot", { ...SOFT, head: [-0.15] }), 0, -2.0, 0, ["Walk out", "The program starts when you step on the ice. Head up, take your time.", "Head up"]], [wear("pushL", WIDE), 0, -0.9, 0, ["Finish every line", "Stretch to your fingertips and your free toe.", "To the fingertips"], "l"],
    [wear("spiral", ONEUP), 0, 0.4, 0, ["Your style", "Choose moves that look like you, not like anyone else.", "Like you"], "l"], [wear("twoFoot", { ...WIDE, torso: [0.4], head: [0.1] }), 0, 1.7, 0, ["Bow", "Thank the people watching, all the way around.", "Bow"]], ["twoFoot", 0, 1.8, 0, null],
  ], [["Film your entrance", "And your bow", "off"], ["Run it as if it were the day", "Start to finish", "on"]]),
  "artistry-4.spins": withMates(CARDS["free-skate-6.layback-attitude-cross-foot"], "Spins with style", undefined, { cue: "Choose the spin that suits your music. Enter as part of the dance, not as a pause in it.", callout: "Part of the dance", drills: [["Arm positions for a spin", "Three ideas", "off"], ["One spin, three arm positions", "Which one fits?", "on"]] }),
  "artistry-4.level-sequence": act("One sequence, three levels", [
    [wear("glideL", UP), 0, -2.4, 0, ["Plan it", "Write down the order: high, low, middle, or your own.", "Your order"], "l"], ["lunge", 0, -1.2, 0, ["Go down", "Drop on a strong beat.", "Down"], "l"], ["shootDuck", 0, -0.2, 0, null, "l"],
    [wear("spiral", WIDE), 0, 1.0, 0, ["Come up", "Rise through the middle.", "Middle"], "l"], [wear("twoFoot", UP), 0, 2.2, 0, ["Finish high", "End on your tallest shape.", "Tallest"]], [wear("twoFoot", UP), 0, 2.3, 0, null],
  ], [["Write it in eight counts", "With the music", "off"], ["Skate it twice the same", "Film it to check", "on"]]),
  "artistry-4.program": act("Your own program", [
    [wear("twoFoot", ONEUP), 0, -2.6, 0, ["The idea", "One idea, then music that says it. 1 minute 30 seconds.", "One idea"]], ["pushL", 0, -1.6, 0, ["The steps", "Your skills, joined together, at three levels.", "Three levels"], "l"], [wear("spiral", WIDE), 0, -0.4, 0, null, "l"],
    [wear("glideL~", SOFT), 0, 0.8, 0, ["Costume and prop", "Skate in the costume first. A prop must be part of the story, and never left on the ice.", "Try it on"], "r"], [wear("lunge", SHARP), 0, 1.8, 0, ["The show", "Skate it for people.", "Show time"], "l"], [wear("lunge", SHARP), 0, 2.0, 0, null, "l"],
  ], [["Plan the program", "On one page", "off"], ["Skate it in costume", "With the prop", "on"], ["Skate it for someone", "Start to finish", "on"]]),
});
