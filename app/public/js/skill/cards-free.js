/* Skill cards for Pre-Free Skate and Free Skate 1-6, the Adult levels' own skills, and the Adult skills that are the same
   as a Basic one (they share its card). Built from the recipes in cards-more.js. Every card waits for a coach to check it. */

import { chain, jump, combo, spin, edges, xoverMoves, C, line, lineB, π, TAU } from "./cards-more.js";

const FOOT = { l: "Left", r: "Right" };

/* A three-turn on a circle: on `foot`, starting forward ("f") or backward ("b") on edge "out"/"in"; turns at `at`. */
function threeMoves(foot, start, edge, { cx = 2.5, cz = 0, r = 2.5, from = -0.9, at = -0.15, to = 0.85, title = "" } = {}) {
  const fwd = start === "f";
  const centerLeft = fwd ? (edge === "out") === (foot === "l") : !((edge === "out") === (foot === "r"));
  // Ring side: forward, "l" puts the center on the skater's left; backward, "l" puts it on the right.
  const side = fwd ? (centerLeft ? "l" : "r") : (centerLeft ? "r" : "l");
  const leanIn = centerLeft ? 0.15 : -0.15;
  const p1 = fwd ? (foot === "l" ? "glideL" : "glideL~") : (foot === "r" ? "backR" : "backR~");
  const p2 = fwd ? (foot === "r" ? "backR" : "backR~") : (foot === "l" ? "glideL" : "glideL~");
  const e2 = edge === "out" ? "in" : "out";
  const d1 = fwd ? "forward" : "back", d2 = fwd ? "back" : "forward";
  const name1 = `${FOOT[foot]} ${d1} ${edge === "out" ? "outside" : "inside"} edge`;
  const name2 = `${FOOT[foot]} ${d2} ${e2 === "out" ? "outside" : "inside"} edge`;
  return [
    [p1, ...C(cx, cz, r, from, side, !fwd), { e: edge, ft: foot, l: leanIn, s: [`${title}${d1 === "forward" ? "Forward" : "Back"} ${edge === "out" ? "outside" : "inside"} edge`, name1, `Glide on the ${name1.toLowerCase()}, knee bent, shoulders checked.`, "Check"] }],
    [p1, ...C(cx, cz, r, at, side, !fwd), { e: edge, ft: foot, l: leanIn, h: 0.02, s: ["Turn", `Turning on the ${FOOT[foot].toLowerCase()} foot`, "Rotate the shoulders into the circle, rise, and turn on the front part of the blade.", "Rise and turn"] }],
    [p2, ...C(cx, cz, r, at + 0.2, side, fwd), { e: e2, ft: foot, l: -leanIn * 0.8, s: [`${d2 === "forward" ? "Forward" : "Back"} ${e2 === "out" ? "outside" : "inside"} edge`, name2, `Come out on the ${name2.toLowerCase()}, knee bent, checked.`, "Check"] }],
    [p2, ...C(cx, cz, r, to, side, fwd), { e: e2, ft: foot, l: -leanIn * 0.8 }],
  ];
}
const three = (name, foot, start, edge, more = {}) => chain(name, threeMoves(foot, start, edge), { times: [0, 0.38, 0.5, 1], ...more });

/* Jumps used in more than one card. */
const J = {
  waltz: { entry: "glide", e: "out", ft: "l", rot: 0.5, entryS: ["Glide in", "Left forward outside edge", "On a left forward outside edge, knee bent, arms back.", "Knee bent"], upS: ["Take off", "Left forward outside edge", "Swing the right leg and arms forward and up. Jump straight up off the edge.", "Up"], air: "air", h: 0.05, airS: ["In the air", "In the air", "Legs open, arms out, half a turn.", "Half a turn"] },
  toe: { back: true, entry: "backR", e: "out", ft: "r", pick: "toePickL", rot: 1, entryS: ["Glide back", "Right back outside edge", "Glide backward on a right back outside edge, knee bent.", "Knee bent"], pickS: ["Pick", "Right back outside edge, left toe pick in", "Reach the left leg straight back and put its toe pick in.", "Pick straight back"] },
  sal: { back: true, entry: "lbiReady", e: "in", ft: "l", takeoff: "swingR", rot: 1, entryS: ["Back inside edge", "Left back inside edge", "On the left back inside edge, knee bent, right leg behind.", "Knee bent"], upS: ["Swing and spring", "Left back inside edge", "Swing the right leg around to the front and spring up.", "Swing"] },
  loop: { back: true, entry: "loopReady", e: "out", ft: "r", takeoff: "loopReady", rot: 1, entryS: ["Sit", "Right back outside edge", "Sit on the right back outside edge, left leg crossed in front.", "Sit"], upS: ["Take off", "Right back outside edge", "Spring up off the same edge. No toe pick.", "Up"] },
  halfLoop: { back: true, entry: "loopReady", e: "out", ft: "r", takeoff: "loopReady", rot: 1, land: "lbiReady", landE: "in", landFt: "l", entryS: ["Sit", "Right back outside edge", "Sit on the right back outside edge, left leg crossed in front.", "Sit"], upS: ["Take off", "Right back outside edge", "Spring up off the edge, one turn.", "Up"], landS: ["Land", "Left back inside edge", "Land on the left back inside edge, knee bent, right leg behind.", "Knee bent"] },
  flip: { back: true, entry: "lbiReady", e: "in", ft: "l", pick: "toePickL~", rot: 1, entryS: ["Back inside edge", "Left back inside edge", "Glide on the left back inside edge, knee bent.", "Knee bent"], pickS: ["Pick", "Left back inside edge, right toe pick in", "Reach the right leg straight back and put its toe pick in.", "Pick"] },
  // The Lutz glides in with the right leg reaching back off the ice; its toe pick goes in only at the pick (bug hunt, 2026-12-04).
  lutz: { back: true, entry: "reachL~", e: "out", ft: "l", l: 0.12, pick: "toePickL~", rot: 1, entryS: ["Back outside edge", "Left back outside edge", "Glide back on a long left back outside edge, right leg reaching back.", "Stay outside"], pickS: ["Pick", "Left back outside edge, right toe pick in", "Put the right toe pick in, still on the outside edge.", "Stay outside"] },
};

export const FREE = {
  // ---------- Pre-Free Skate ----------
  "pre-free-skate.bo-to-fo-transition": chain("Back outside to forward outside transition", [
    ["backR~", ...C(3, 0, 3, -0.9, "r", true), { e: "out", ft: "l", l: 0.18, s: ["Back outside edge", "Left back outside edge", "Counterclockwise, backward: glide on the left back outside edge, looking into the circle.", "Look in"] }],
    [{ from: "backR~", rth: [0.1, -0.7, -0.25], torso: [0.12, 0.6], head: [0, 0.7] }, ...C(3, 0, 3, -0.2, "r", true), { e: "out", ft: "l", l: 0.18, s: ["Open", "Left back outside edge", "Open the right hip and shoulder, turning to look where you are going.", "Open"] }],
    ["glideL~", ...C(3, 0, 3, 0.1, "r"), { e: "out", ft: "r", l: -0.18, s: ["Step forward", "Right forward outside edge", "Step forward onto the right forward outside edge and glide.", "Step"] }],
    ["glideL~", ...C(3, 0, 3, 0.9, "r"), { e: "out", ft: "r", l: -0.18 }],
  ], { drills: [["Back outside edges", "Both feet", "on"], ["Open and step at the boards", "Slowly", "on"], ["Transitions", "Both ways", "on"]] }),

  "pre-free-skate.xover-mohawk-sequence": chain("Crossovers into a mohawk sequence", [
    ...xoverMoves(["fwd-ccw", "fwd-ccw"]).slice(0, 6),
    ["mohawkReady", ...C(4, 0, 4, 0.9), { e: "in", ft: "l", l: 0.1, s: ["Mohawk", "Left forward inside edge, then the right back inside", "Step onto the left forward inside edge, then heel to instep onto the right back inside edge.", "Heel to instep"] }],
    ["backR", ...C(4, 0, 4, 1.15, "l", true), { e: "in", ft: "r", l: -0.1 }],
    ["xoverL~", ...C(4, 0, 4, 1.4, "l", true), { e: "out", ft: "l", l: -0.15, s: ["Step down and cross behind", "Left back outside edge, right foot crossing", "Step down onto the left back outside edge and cross the right foot behind.", "Cross behind"] }],
    ["xoverPush~", ...C(4, 0, 4, 1.7, "l", true), { e: "out", ft: "r", l: -0.15, s: ["Back crossover", "Right back outside edge", "One backward crossover.", "Cross"] }],
    ["glideL", ...C(4, 0, 4, 2.0), { e: "in", ft: "l", l: 0.1, s: ["Step forward", "Left forward inside edge", "Step forward onto the left forward inside edge.", "Step"] }],
    ["glideL", ...C(4, 0, 4, 2.4), { e: "in", ft: "l", l: 0.1 }],
  ], { drills: [["Forward crossovers", "Both ways", "on"], ["Mohawks from a standstill", "Both ways", "on"], ["The whole sequence, slowly", "Both ways", "on"]] }),

  "pre-free-skate.mazurka": jump("Mazurka", {
    // The left toe pick reaches the ice at the pick, and the landing touches down on the right toe pick before the left
    // foot, as the steps say (bug hunt, 2026-12-04).
    entry: "glideL~", e: "out", ft: "r", pick: { from: "glideL~", lth: [0.35, 0, 0.05], lshn: [0.1], lft: [0.9] }, takeoff: "vault", air: "bunnyAir", rot: 0, h: 0.32,
    entryS: ["Glide", "Right forward outside edge", "Glide on the right forward outside edge.", "Glide"],
    pickS: ["Pick", "Right forward outside edge, left toe pick in", "Put the left toe pick in behind you.", "Pick"],
    airS: ["In the air", "In the air", "Jump up over the pick and pass the legs like scissors in the air.", "Scissors"],
    touch: "toeL~", land: "glideL", landE: null, landFt: "r", landS: ["Land", "Right toe pick, then the left foot", "Land on the right toe pick and step forward onto the left foot.", "Toe, step"],
    drills: [["Scissor jumps on the floor", "Both ways", "off"], ["Mazurka at the boards", "Slowly", "on"], ["Mazurka", "Right or left", "on"]],
  }),

  // ---------- Free Skate 1 ----------
  "free-skate-1.fwd-power-stroking": chain("Forward perimeter stroking", [
    ["pushL", -0.1, -2.2, -0.2, { e: "out", ft: "l", l: 0.08, s: ["Deep push", "Left forward outside edge, pushing from the right inside edge", "Bend the left knee deep and push the right out to the side with the whole inside edge, all the way to a straight leg.", "Full push"] }],
    ["glideL", -0.4, -1.3, -0.1, { e: "out", ft: "l", l: 0.12, s: ["Glide", "Left forward outside edge", "Bring the right foot in and glide on a strong outside edge.", "Edge"] }],
    ["pushL~", 0.0, -0.4, 0.2, { e: "out", ft: "r", l: -0.08, s: ["Deep push", "Right forward outside edge, pushing from the left inside edge", "Now the other side, just as deep.", "Full push"] }],
    ["glideL~", 0.4, 0.5, 0.1, { e: "out", ft: "r", l: -0.12 }],
    ["pushL", 0.0, 1.4, -0.2, { e: "out", ft: "l", l: 0.08 }],
    ["glideL", -0.4, 2.3, -0.1, { e: "out", ft: "l", l: 0.12 }],
  ], { drills: [["Off ice: deep lunges to the side", "Five each", "off"], ["Forward stroking", "Across the rink", "on"], ["Perimeter stroking", "Both ways around the rink", "on"]] }),

  "free-skate-1.consecutive-edges": edges("Forward consecutive edges", {
    lobes: [["l", -1, null, "Push onto the left forward outside edge and hold a half circle."], ["r", 1, null, "Step onto the right forward outside edge, the other way around."], ["l", 1, null, "Then the inside edges: left forward inside, curving the other way."], ["r", -1, null, "And right forward inside."]],
    drills: [["Forward outside edges on a circle", "Both feet", "on"], ["Consecutive outside edges", "On the blue line", "on"], ["Outside and inside edges", "4 to 6", "on"]],
  }),

  "free-skate-1.upright-spin-back-xovers": spin("Upright spin from back crossovers", {
    pre: xoverMoves(["back-cw"], { from: -1.6, cx: 3.2 }).map(([p, x, z, f, o]) => [p, x - 4.2, z - 3, f, o]),
    pose: "spin", rot: 5,
    spinS: ["Spin", "Left back inside edge, near the front of the blade", "Rise up tall, free foot at the shin, pull the arms in. 4 to 6 turns.", "Tall and tight"],
    entryS: ["Step forward", "Left forward outside edge", "After the back crossovers, step forward onto a deep left forward outside edge.", "Deep edge"],
    drills: [["Back crossovers", "Clockwise", "on"], ["One foot spin from a standstill", "3 turns", "on"], ["Upright spin from back crossovers", "4 to 6 turns", "on"]],
  }),

  "free-skate-1.bonus-jump-options": combo("Waltz jump, waltz jump", [
    ["Waltz", J.waltz],
    ["Waltz", { ...J.waltz, back: true, entry: "backR", entryS: ["Step forward", "Left forward outside edge", "Hold the landing, then step forward onto the left forward outside edge.", "Step"] }],
  ], { drills: [["Waltz jumps", "One at a time, landings held", "on"], ["Land, then step forward", "Without the second jump", "on"], ["The sequence", "Slowly at first", "on"]] }),

  // ---------- Free Skate 2 ----------
  "free-skate-2.alt-spirals": edges("Alternating forward spirals", {
    spiral: true, r: 1.8,
    lobes: [["l", -1, null, "A spiral on the left forward outside edge, curving one way."], ["l", 1, null, "Change to the left forward inside edge without putting the free foot down, still in the spiral."], ["r", 1, null, "Step and spiral on the right forward outside edge."], ["r", -1, null, "Then the right forward inside edge."]],
    callout: "Free leg high",
    drills: [["Spirals on a line", "Both feet", "on"], ["Outside edge spirals", "Count of 3", "on"], ["Alternating spirals", "Two sets", "on"]],
  }),

  "free-skate-2.bkwd-consecutive-edges": edges("Backward consecutive edges", {
    back: true,
    lobes: [["r", -1, null, "Push onto the right back outside edge, looking over the shoulder into the curve."], ["l", 1, null, "Step onto the left back outside edge."], ["r", 1, null, "Then the inside edges: right back inside."], ["l", -1, null, "And left back inside."]],
    drills: [["Back outside edges on a circle", "Both feet", "on"], ["Consecutive back edges", "On the blue line", "on"]],
  }),

  "free-skate-2.bi-three-turns": three("Backward inside three turn", "r", "b", "in", {
    drills: [["Back inside edges", "Count of 4", "on"], ["Back inside three turn at the boards", "Holding the rail", "on"], ["Back inside three turns", "Right and left", "on"]],
  }),

  // ---------- Free Skate 3 ----------
  "free-skate-3.alt-bkwd-xovers-bo": chain("Alternating back crossovers to back outside edges", xoverMoves(["back-cw", "back-ccw"], { finish: ["backR~", "out", "l", ["Hold the edge", "Left back outside edge", "Finish each set by holding the back outside edge, then change direction.", "Hold it"]] }), {
    drills: [["Back crossovers", "Both ways", "on"], ["Back outside edge glides", "Count of 3", "on"], ["Alternating sets", "Four sets", "on"]],
  }),

  "free-skate-3.mohawk-crossover-sequence": chain("Mohawk and crossover sequence", [
    ["glideL", ...C(4, 0, 4, -1.0), { e: "in", ft: "l", l: 0.1, s: ["Forward inside", "Left forward inside edge", "Glide on the left forward inside edge.", "Edge"] }],
    ["mohawkReady", ...C(4, 0, 4, -0.7), { e: "in", ft: "l", l: 0.1, s: ["Mohawk", "Left forward inside, then the right back inside", "Heel to instep and step onto the right back inside edge.", "Heel to instep"] }],
    ["backR", ...C(4, 0, 4, -0.4, "l", true), { e: "in", ft: "r", l: -0.1 }],
    ["xoverL~", ...C(4, 0, 4, -0.1, "l", true), { e: "in", ft: "l", l: -0.15, s: ["Back crossover", "Left crosses in front", "Step down and do one backward crossover.", "Cross"] }],
    ["xoverPush~", ...C(4, 0, 4, 0.2, "l", true), { e: "out", ft: "r", l: -0.15 }],
    ["glideL", ...C(4, 0, 4, 0.5), { e: "in", ft: "l", l: 0.1, s: ["Step forward", "Left forward inside edge", "Step forward and repeat. Then the other way.", "Step"] }],
    ["glideL", ...C(4, 0, 4, 0.9), { e: "in", ft: "l", l: 0.1 }],
  ], { drills: [["Mohawks", "Both ways", "on"], ["Back crossovers", "Both ways", "on"], ["The sequence", "Right to left and left to right", "on"]] }),

  "free-skate-3.waltz-three-turns": chain("Waltz three turns", [
    ...threeMoves("l", "f", "out", { to: 0.15 }),
    ["backR", ...C(2.5, 0, 2.5, 0.35, "l", true), { e: "out", ft: "r", l: -0.15, s: ["Step back", "Right back outside edge", "Step back onto the right back outside edge and glide.", "Glide"] }],
    ["backR", ...C(2.5, 0, 2.5, 0.9, "l", true), { e: "out", ft: "r", l: -0.15 }],
  ], { times: [0, 0.25, 0.33, 0.45, 0.55, 1], drills: [["Forward outside three turns", "Left foot", "on"], ["Back outside edges", "Right foot", "on"], ["Waltz three turns", "Both ways", "on"]] }),

  "free-skate-3.toe-step-sequence": chain("Toe steps", [
    line("glideL", -2.0, { e: "out", ft: "l", s: ["Glide", "Left forward outside edge", "Glide in on the left foot.", "Glide"] }),
    line("toeL~", -1.3, { ft: "r", pick: [-0.1, -1.3], k: "pick", s: ["Toe step", "Right toe pick", "Small, quick steps on the toe picks, knees bent, arms moving with the music.", "Quick"] }),
    line("toeL", -0.8, { ft: "l", pick: [0.1, -0.8], k: "pick" }),
    line("toeL~", -0.3, { ft: "r", pick: [-0.1, -0.3], k: "pick" }),
    [{ from: "toeL", torso: [0.1, 0.8] }, 0, 0.2, 0.8, { ft: "l", pick: [0.1, 0.2], k: "pick", s: ["Turn on the toes", "Left toe pick", "A quick turn on the toe picks, then carry on.", "Turn"] }],
    [{ from: "toeL~", torso: [0.1, -0.8] }, 0, 0.7, TAU, { ft: "r", pick: [-0.1, 0.7], k: "pick" }],
    line("glideL", 1.6, { e: "out", ft: "l", s: ["Glide out", "Left forward outside edge", "Step out onto an edge.", "Glide"] }),
  ], { drills: [["Toe running on the floor", "Light and quick", "off"], ["Toe steps at the boards", "Hands on the rail", "on"], ["Your own toe step sequence", "To music", "on"]] }),

  "free-skate-3.advanced-backspin": spin("Advanced backspin", {
    entry: "glideL", e: "in", ft: "l", pose: "backspinX", spinE: "out", spinFt: "r", rot: 3,
    entryS: ["Enter", "Left forward inside edge", "Skate in on a left forward inside edge, then step onto the right foot and turn to backward.", "Step"],
    spinS: ["Spin", "Right back outside edge", "Spin on the right back outside edge, the left leg crossed in front of the right shin, arms in. 3 turns or more.", "Legs crossed"],
    exit: "land",
    drills: [["Beginning backspin", "2 turns", "on"], ["Backspin, free leg crossed", "From a standstill", "on"], ["Advanced backspin", "3 turns or more", "on"]],
  }),

  "free-skate-3.waltz-toe-or-sal-toe": combo("Waltz jump and toe loop", [["Waltz", J.waltz], ["Toe loop", J.toe]], {
    drills: [["Waltz jump, hold the landing", "Count of 3", "on"], ["Toe loop", "From a standstill", "on"], ["Waltz jump into toe loop", "The combination", "on"]] }),

  // ---------- Free Skate 4 ----------
  "free-skate-4.fwd-power-three-turns": chain("Forward power three turns", [
    ...threeMoves("l", "f", "out", { to: 0.15 }),
    ["xoverL~", ...C(2.5, 0, 2.5, 0.35, "r", true), { e: "in", ft: "r", l: 0.15, s: ["Back crossover", "Right crosses in front", "One backward crossover.", "Cross"] }],
    ["glideL", ...C(2.5, 0, 2.5, 0.7), { e: "out", ft: "l", l: 0.15, s: ["Step forward", "Left forward outside edge", "Step forward onto the left and turn again. Three sets each way.", "Again"] }],
  ], { times: [0, 0.25, 0.33, 0.45, 0.62, 1], drills: [["Forward outside three turns", "Both feet", "on"], ["Back crossovers", "Both ways", "on"], ["Power three turns", "Three sets each way", "on"]] }),

  "free-skate-4.waltz-eight": chain("Waltz eight", [
    ...threeMoves("r", "f", "out", { cx: -2.5, from: -0.9, to: 0.1 }).map(([p, x, z, f, o], i) => [p, x, z, f, i === 0 ? { ...o, s: ["Right outside three", o.s[1], "On the first circle, a right forward outside three turn.", "Check"] } : o]),
    ["backR~", ...C(-2.5, 0, 2.5, 0.5, "r", true), { e: "out", ft: "l", l: 0.15, s: ["Back outside", "Left back outside edge", "Step back onto the left back outside edge around the circle.", "Glide"] }],
    ["glideL~", ...C(-2.5, 0, 2.5, 1.4, "r"), { e: "out", ft: "r", l: -0.15, s: ["Step forward", "Right forward outside edge", "Step forward to finish the circle, then change to the other circle and do it on the left.", "Change circles"] }],
    ["glideL~", ...C(-2.5, 0, 2.5, 2.0, "r"), { e: "out", ft: "r", l: -0.15 }],
  ], { drills: [["Waltz three turns", "Both ways", "on"], ["Each circle on its own", "Slowly", "on"], ["Waltz eight", "Both circles", "on"]] }),

  "free-skate-4.fwd-to-bkwd-upright-spin": chain("Forward to backward upright spin", [
    ["spinEntry", -0.7, -1.6, 0.2, { e: "out", ft: "l", l: 0.12, s: ["Enter", "Left forward outside edge", "Skate into the spin on a deep left forward outside edge.", "Knee bent"] }],
    ["spin", 0, 0, 2.6, { e: "in", ft: "l", ring: [0.06, 3], s: ["Forward spin", "Left back inside edge, near the front of the blade", "3 turns on the left foot, tall and tight.", "3 turns"] }],
    ["spin", 0, 0, 2.6 + TAU * 3, { e: "in", ft: "l" }],
    ["backspinX", 0.05, 0.05, 2.6 + TAU * 3.3, { e: "out", ft: "r", ring: [0.06, 3], s: ["Change feet", "Right back outside edge", "Step onto the right foot and keep spinning: 3 turns on the right back outside edge.", "Step and spin"] }],
    ["backspinX", 0.05, 0.05, 2.6 + TAU * 6.3, { e: "out", ft: "r" }],
    ["land", 0.3, 1.0, 2.6 + TAU * 6.3 + 0.4, { e: "out", ft: "r", s: ["Exit", "Right back outside edge", "Open the arms and glide out.", "Check"] }],
  ], { times: [0, 0.12, 0.47, 0.53, 0.9, 1], turns: "spin", turnFrom: 0.1, drills: [["One foot spin", "3 turns", "on"], ["Backspin", "3 turns", "on"], ["Forward to backward spin", "3 turns each", "on"]] }),

  "free-skate-4.sit-spin": spin("Sit spin", {
    pose: "sit", rot: 3,
    spinS: ["Sit", "Left back inside edge, near the front of the blade", "Bend the left knee until the thigh is level, the right leg straight out in front, arms forward. 3 turns or more.", "Thigh level"],
    mistakes: [["Sit low enough", "The spinning thigh is level with the ice. Staying high is a half sit, not yet a sit spin.",
      ["Thigh level", { from: "sit" }], ["Too high", { from: "sit", root: { y: -0.22 }, lth: [-0.7, 0, 0.08], lshn: [1.1], lft: [-0.4] }]]],
    drills: [["Off ice sit on one leg", "Holding a rail", "off"], ["Shoot the duck", "Gliding", "on"], ["Sit spin", "3 turns or more", "on"]],
  }),

  "free-skate-4.half-loop": jump("Half loop", { ...J.halfLoop, drills: [["Loop jump", "Clean landing", "on"], ["Off ice half loop", "Land on the left", "off"], ["Half loop", "The full skill", "on"]] }),

  "free-skate-4.flip": jump("Flip", { ...J.flip, drills: [["Half flip", "Clean", "on"], ["Off ice flip", "One turn", "off"], ["Flip", "The full skill", "on"]] }),

  "free-skate-4.split-stag-leaf": jump("Split jump", {
    back: true, entry: "lbiReady", e: "in", ft: "l", pick: "toePickL~", air: "splitAir", rot: 0.5, h: 0.35,
    entryS: ["Back inside edge", "Left back inside edge", "Glide on the left back inside edge, as for a half flip.", "Knee bent"],
    pickS: ["Pick", "Left back inside edge, right toe pick in", "Put the right toe pick in behind.", "Pick"],
    airS: ["Split", "In the air", "Spring up, turn half a turn and open the legs into a split, front and back. (A stag jump bends the front knee.)", "Legs wide"],
    // Touches down on the right toe pick before the left foot, as the step says (bug hunt, 2026-12-04).
    touch: "toeL~", land: "glideL", landE: null, landFt: "r", landS: ["Land", "Right toe pick, then the left foot", "Land on the right toe pick and step forward onto the left.", "Toe, step"],
    drills: [["Splits stretching", "Every day", "off"], ["Half flip", "Clean", "on"], ["Split jump", "Or stag, or split falling leaf", "on"]],
  }),

  // ---------- Free Skate 5 ----------
  "free-skate-5.bkwd-power-three-turns": chain("Backward power three turns", [
    ...threeMoves("r", "b", "out", { to: 0.15 }),
    ["mohawkReady~", ...C(2.5, 0, 2.5, 0.35, "l"), { e: "in", ft: "r", l: 0.12, s: ["Mohawk", "Right forward inside edge, then the left back inside", "Mohawk back onto the left back inside edge.", "Heel to instep"] }],
    ["backR", ...C(2.5, 0, 2.5, 0.7, "l", true), { e: "out", ft: "r", l: -0.15, s: ["Back outside again", "Right back outside edge", "Step onto the right back outside edge and turn again.", "Again"] }],
  ], { times: [0, 0.25, 0.33, 0.45, 0.62, 1], drills: [["Back outside three turns", "Both feet", "on"], ["Mohawks", "Both ways", "on"], ["Back power three turns", "Both ways", "on"]] }),

  "free-skate-5.five-step-mohawk": chain("Five step mohawk sequence", [
    ["glideL", ...C(4, 0, 4, -1.0), { e: "out", ft: "l", l: 0.15, s: ["1: Left forward outside", "Left forward outside edge", "Counterclockwise: step onto the left forward outside edge.", "One"] }],
    ["chasse~", ...C(4, 0, 4, -0.7), { e: "in", ft: "r", l: 0.15, s: ["2: Right forward inside", "Right forward inside edge", "Step the right beside it, onto its inside edge (a chassé).", "Two"] }],
    ["glideL", ...C(4, 0, 4, -0.4), { e: "out", ft: "l", l: 0.15, s: ["3: Left forward outside", "Left forward outside edge", "Back onto the left forward outside edge.", "Three"] }],
    ["mohawkReady~", ...C(4, 0, 4, -0.1), { e: "in", ft: "r", l: 0.12, s: ["4: Mohawk", "Right forward inside, then the left back inside", "Step onto the right forward inside edge and mohawk onto the left back inside edge.", "Four"] }],
    ["backR~", ...C(4, 0, 4, 0.2, "l", true), { e: "in", ft: "l", l: -0.12 }],
    ["xoverL~", ...C(4, 0, 4, 0.5, "l", true), { e: "out", ft: "r", l: -0.15, s: ["5: Cross under", "Right back outside edge", "Step the right foot under onto its back outside edge, then step forward and repeat.", "Five"] }],
    ["glideL", ...C(4, 0, 4, 0.9), { e: "out", ft: "l", l: 0.15 }],
  ], { drills: [["Chassés", "On a circle", "on"], ["Mohawks", "Both ways", "on"], ["Five step mohawk", "Both ways", "on"]] }),

  "free-skate-5.camel-spin": spin("Camel spin", {
    pose: "camel", rot: 3,
    spinS: ["Camel", "Left back inside edge, near the front of the blade", "Lean forward until chest and free leg are level with the ice, like a spiral, arms out. 3 turns or more.", "Level"],
    drills: [["Spirals", "Count of 5", "on"], ["Off ice camel balance", "Arms out", "off"], ["Camel spin", "3 turns or more", "on"]],
  }),

  "free-skate-5.waltz-loop-combo": combo("Waltz jump and loop", [["Waltz", J.waltz], ["Loop", J.loop]], {
    drills: [["Waltz jump, hold the landing", "Count of 3", "on"], ["Loop jump", "Clean", "on"], ["Waltz jump into loop", "The combination", "on"]] }),

  "free-skate-5.lutz": jump("Lutz", { ...J.lutz, drills: [["Half Lutz", "Clean", "on"], ["Long back outside edges", "Left foot", "on"], ["Lutz", "The full skill", "on"]] }),

  "free-skate-5.loop-loop": combo("Loop loop", [["Loop 1", J.loop], ["Loop 2", J.loop]], {
    drills: [["Loop jump", "Hold the landing", "on"], ["Loop, then sit again", "No jump", "on"], ["Loop loop", "The combination", "on"]] }),

  // ---------- Free Skate 6 ----------
  "free-skate-6.fwd-power-pulls": edges("Forward power pulls", {
    r: 1.0, lobes: [["l", 1], ["l", -1], ["l", 1], ["l", -1]],
    cue: "On one foot, rock from outside edge to inside edge and back, bending and rising to pull yourself along without pushing.", callout: "Bend and rise",
    drills: [["Off ice: one foot knee bends", "Rocking ankle in and out", "off"], ["Edge changes on one foot", "Slowly", "on"], ["Power pulls", "Right and left", "on"]],
  }),

  "free-skate-6.creative-step-sequence": chain("Choreographic step sequence", [
    ...threeMoves("l", "f", "out", { to: 0.1, cx: 3 }),
    ["mohawkReady", ...C(3, 0, 3, 0.35, "r", true), { e: "in", ft: "l", l: 0.1, s: ["Mohawk", "Left back inside, then the right forward inside", "Step forward through a mohawk.", "Turn"] }],
    ["toeL~", ...C(3, 0, 3, 0.7, "r"), { ft: "r", k: "pick", pick: C(3, 0, 3, 0.7, "r").slice(0, 2), s: ["Toe steps", "Toe picks", "A few quick toe steps.", "Quick"] }],
    ["glideL", ...C(3, 0, 3, 1.1, "r"), { e: "in", ft: "l", l: -0.1, s: ["Your own way", "Left forward inside edge", "Put three turns, mohawks and toe steps together your own way, to music.", "Yours"] }],
  ], { times: [0, 0.2, 0.28, 0.38, 0.55, 0.75, 1], drills: [["Three turns", "All of them", "on"], ["Mohawks", "Both ways", "on"], ["Your sequence", "To music", "on"]] }),

  "free-skate-6.bkwd-outside-pivot": chain("Backward outside pivot", Array.from({ length: 7 }, (_, i) => {
    const a = (i / 6) * TAU * 1.25;
    return [{ from: "pivot~", rth: [-0.05, 0, -0.55], lth: [-0.45, 0, 0], lshn: [1.05], lft: [-0.35], rshn: [0.1], rft: [0.85] }, Math.cos(a) * 0.5, Math.sin(a) * 0.5, -a, i === 0
      ? { e: "out", ft: "l", pick: [0, 0], s: ["Set the pick", "Left back outside edge, right toe pick in", "Put the right toe pick into the ice at the center. Bend the left knee deep.", "Pick in"] }
      : i === 1 ? { e: "out", ft: "l", s: ["Skate around", "Left back outside edge, right toe pick in", "Skate backward around the pick on the left back outside edge, the pick still.", "Pick still"] } : { e: "out", ft: "l" }];
  }), { drills: [["Back inside pivots", "Both ways", "on"], ["Back outside pivot at the boards", "Half a circle", "on"], ["Back outside pivot", "Entry optional", "on"]] }),

  "free-skate-6.camel-sit-combo": chain("Camel sit spin combination", [
    ["spinEntry", -0.7, -1.6, 0.2, { e: "out", ft: "l", l: 0.12, s: ["Enter", "Left forward outside edge", "Skate into the spin on a deep left forward outside edge.", "Knee bent"] }],
    ["camel", 0, 0, 2.6, { e: "in", ft: "l", ring: [0.06, 2], s: ["Camel", "Left back inside edge", "Camel position: chest and free leg level. 2 turns or more.", "Level"] }],
    ["camel", 0, 0, 2.6 + TAU * 2, { e: "in", ft: "l" }],
    ["sit", 0, 0, 2.6 + TAU * 2.6, { e: "in", ft: "l", ring: [0.06, 2], s: ["Sit", "Left back inside edge", "Bring the free leg around to the front and sit. 2 turns or more.", "Down"] }],
    // The exit stands on the right, left leg back, travelling backward: the sit turns on to a whole number of turns so
    // the exit faces back (bug hunt, 2026-12-04).
    ["sit", 0, 0, 2.6 + TAU * 5, { e: "in", ft: "l" }],
    ["land", 0.3, 1.0, 2.6 + TAU * 5 + 0.4, { e: "out", ft: "r", s: ["Exit", "Right back outside edge", "Rise and step out onto the right back outside edge.", "Check"] }],
  ], { times: [0, 0.12, 0.45, 0.55, 0.9, 1], turns: "spin", turnFrom: 0.1, drills: [["Camel spin", "3 turns", "on"], ["Sit spin", "3 turns", "on"], ["Camel sit", "2 turns each", "on"]] }),

  "free-skate-6.layback-attitude-cross-foot": spin("Layback spin", {
    pose: "layback", rot: 3,
    spinS: ["Layback", "Left back inside edge, near the front of the blade", "Arch the head and shoulders back, the free leg bent behind, arms up. 3 turns. (An attitude or cross foot spin counts too.)", "Arch back"],
    drills: [["Off ice back arch", "Holding a rail", "off"], ["Upright spin", "5 turns", "on"], ["Layback spin", "3 turns", "on"]],
  }),

  "free-skate-6.waltz-half-loop-sal-sequence": combo("Waltz jump, Euler, Salchow", [["Waltz", J.waltz], ["Euler", { ...J.halfLoop, entry: "loopReady" }], ["Salchow", J.sal]], {
    drills: [["Waltz jumps", "Clean", "on"], ["Eulers (half loops)", "Clean", "on"], ["The combination", "Slowly at first", "on"]] }),

  "free-skate-6.beginning-axel": jump("Beginning Axel", {
    entry: "glide", e: "out", ft: "l", rot: 1.5, takeoff: "takeoff",
    entryS: ["Glide in", "Left forward outside edge", "Step forward onto a strong left forward outside edge, knee bent, arms back.", "Knee bent"],
    upS: ["Take off", "Left forward outside edge", "Swing the right leg and arms forward and up, jump up off the edge.", "Up"],
    airS: ["One and a half turns", "In the air", "Pull the arms in and cross the legs: one and a half turns.", "Tight"],
    drills: [["Waltz jumps", "Big and high", "on"], ["Off ice Axel", "One and a half turns", "off"], ["Waltz jump into loop", "The Axel's feel", "on"], ["Beginning Axel", "On a harness first", "on"]],
  }),

  // ---------- Adult levels: their own skills ----------
  "adult-3.fwd-chasses": chain("Forward chassés", [
    ["glideL", ...C(3, 0, 3, -1.0), { e: "out", ft: "l", l: 0.15, s: ["Outside foot steps", "Left forward outside edge", "Counterclockwise: glide on the left forward outside edge.", "Edge"] }],
    ["chasse~", ...C(3, 0, 3, -0.7), { e: "in", ft: "r", l: 0.15, s: ["Chassé", "Right forward inside edge", "Step the right foot down beside the left, then lift the left just off the ice.", "Step, lift"] }],
    ["glideL", ...C(3, 0, 3, -0.4), { e: "out", ft: "l", l: 0.15, s: ["Step again", "Left forward outside edge", "Put the left back down and glide. Repeat around the circle.", "Again"] }],
    ["chasse~", ...C(3, 0, 3, -0.1), { e: "in", ft: "r", l: 0.15 }],
    ["glideL", ...C(3, 0, 3, 0.3), { e: "out", ft: "l", l: 0.15 }],
    ["glideL", ...C(3, 0, 3, 0.8), { e: "out", ft: "l", l: 0.15 }],
  ], { drills: [["Step lift on the floor", "In a circle", "off"], ["Chassés at the boards", "Slowly", "on"], ["Forward chassés", "Both ways", "on"]] }),

  // Each step's words come up as its move begins: the turn's while still gliding in.
  "adult-3.moving-two-foot-turns": chain("Moving two foot turns, both ways around", [
    ["twoFoot", ...C(3, 0, 3, -1.1), { ft: "lr", l: 0.12, s: ["Glide", "Both blades", "Counterclockwise: glide forward on both feet around the circle.", "Lean in"] }],
    ["twoFoot", ...C(3, 0, 3, -0.6), { ft: "lr", l: 0.12, s: ["Turn backward", "Both feet, on the front of the blades", "Rise, turn the shoulders into the circle and let both feet follow, still moving around.", "Turn"] }],
    ["twoFoot", ...C(3, 0, 3, -0.35, "l", true), { ft: "lr", l: -0.12, s: ["Glide backward", "Both blades", "Knees soft, and keep gliding backward around the same circle.", "Glide"] }],
    ["twoFoot", ...C(3, 0, 3, 0.3, "l", true), { ft: "lr", l: -0.12, s: ["Turn forward", "Both feet", "Rise and turn the shoulders again, and both feet come around to face forward.", "Turn"] }],
    ["twoFoot", ...C(3, 0, 3, 0.55), { ft: "lr", l: 0.12, s: ["Glide forward", "Both blades", "Glide on forward. Then the whole thing the other way around.", "Glide"] }],
    ["twoFoot", ...C(3, 0, 3, 1.2), { ft: "lr", l: 0.12 }],
  ], { times: [0, 0.22, 0.34, 0.6, 0.72, 1], drills: [["Two foot turns in place", "Both ways", "on"], ["Forward to backward", "On a circle, both ways", "on"], ["Backward to forward", "On a circle, both ways", "on"]] }),

  // Each half circle: push, the free leg held behind, swung past the skating foot, and held in front.
  "adult-5.fwd-swing-rolls": chain("Forward swing rolls", [["l", -1], ["r", 1]].flatMap(([ft, s], i) => {
    const m = ft === "l" ? "" : "~", free = ft === "l" ? "r" : "l", R = 1.5, name = `${FOOT[ft]} forward outside edge`, foot = FOOT[free].toLowerCase();
    const at = (u) => [s * R * 0.75 * Math.sin(π * u), -2.8 + (i + u) * R * 1.9, Math.atan2(s * 0.75 * π * Math.cos(π * u), 1.9)];
    const leg = (thigh, shin, toe) => ({ from: "glideL" + m, [free + "th"]: [thigh], [free + "shn"]: [shin], [free + "ft"]: [toe] });
    const o = { e: "out", ft, l: -s * 0.12 };
    return [
      ["pushL" + m, ...at(0), { ...o, s: ["Push", name, `Push onto the ${name.toLowerCase()}, knee bent.`, "Push"] }],
      [leg(0.6, 0.05, 0.5), ...at(0.22), { ...o, s: ["Leg behind", name, `Hold the ${foot} leg stretched behind you: 1, 2, 3.`, "1, 2, 3"] }],
      [leg(0.6, 0.05, 0.5), ...at(0.42), { ...o, s: ["Swing through", name, `Rise a little as the ${foot} leg swings close past the skating foot to the front.`, "Swing"] }],
      [leg(0.0, 0.45, 0.2), ...at(0.52), o],
      [leg(-0.6, 0.05, 0.45), ...at(0.64), { ...o, s: ["Leg in front", name, `Hold it out in front, toe pointed: 4, 5, 6. Then onto the other foot.`, "4, 5, 6"] }],
      [leg(-0.6, 0.05, 0.45), ...at(0.92), o],
    ];
  }), { drills: [["Leg swings at the boards", "Back to front, standing tall", "on"], ["Forward outside edges on a circle", "Hold for a count of six", "on"], ["Swing rolls", "Right and left, count of six", "on"]] }),

  "adult-6.fwd-stroking-xover-ends": chain("Forward stroking with crossovers at the ends", [
    line("pushL", -2.6, { e: "out", ft: "l", s: ["Stroke", "Left forward outside edge", "Stroke down the side of the rink.", "Push to the side"] }),
    line("glideL~", -1.6, { e: "out", ft: "r" }),
    line("pushL", -0.6, { e: "out", ft: "l" }),
    ...xoverMoves(["fwd-ccw"], { from: -1.4, cx: 4 }).map(([p, x, z, f, o], i) => [p, x - 0.6, z + 1.8, f, i === 0 ? { ...o, s: ["Crossovers at the end", o.s[1], "Around the end of the rink, crossovers.", "Lean in"] } : o]),
  ], { drills: [["Forward stroking", "Down the side", "on"], ["Forward crossovers", "Both ways", "on"], ["Stroking with crossovers at the ends", "Around the rink", "on"]] }),

  "adult-6.bkwd-stroking-xover-ends": chain("Backward stroking with crossovers at the ends", [
    lineB("backR", -2.6, { e: "out", ft: "r", s: ["Stroke", "Right back outside edge", "Backward stroking down the side.", "Push in a C"] }),
    lineB("bkPush", -1.6, { e: "in", ft: "l" }),
    lineB("backR~", -0.6, { e: "out", ft: "l" }),
    ...xoverMoves(["back-cw"], { from: -1.4, cx: 4 }).map(([p, x, z, f, o], i) => [p, x - 0.6, z + 1.8, f, i === 0 ? { ...o, s: ["Back crossovers at the end", o.s[1], "Around the end, backward crossovers.", "Look in"] } : o]),
  ], { drills: [["Backward stroking", "Down the side", "on"], ["Back crossovers", "Both ways", "on"], ["Backward stroking with crossovers at the ends", "Around the rink", "on"]] }),

  "adult-6.two-foot-to-one-foot-spin": chain("Two foot to one foot spin", [
    ["twoFoot", 0, 0, 0, { ft: "lr", s: ["Wind up", "Both blades flat", "Feet a little apart, wind up.", "Wind up"] }],
    ["twoFootSpin", 0, 0, 0.3, { ft: "lr", ring: [0.075, 2], s: ["Two foot spin", "Both feet", "Unwind into a two foot spin, arms in.", "Arms in"] }],
    ["twoFootSpin", 0, 0, 0.3 + TAU * 2, { ft: "lr" }],
    ["spin", 0, 0, 0.3 + TAU * 2.4, { e: "in", ft: "l", ring: [0.06, 2], s: ["One foot", "Left back inside edge, near the front of the blade", "Lift the right foot to the left shin and keep spinning on the left.", "Lift"] }],
    ["spin", 0, 0, 0.3 + TAU * 4.4, { e: "in", ft: "l" }],
    // The exit stands on the right, left leg back; it stood on the left (bug hunt, 2026-12-04).
    ["land", 0.3, 0.9, 0.3 + TAU * 4.4 + 0.3, { e: "out", ft: "r", s: ["Exit", "Right back outside edge", "Step out onto the right foot.", "Check"] }],
  ], { times: [0, 0.12, 0.45, 0.52, 0.9, 1], turns: "spin", turnFrom: 0.1, drills: [["Two foot spin", "4 turns", "on"], ["Two foot to one foot spin", "The full skill", "on"]] }),
};

/* Adult skills that are the same as a Basic one: they share its card. */
export const SAME = {
  "adult-1.sit-stand": "basic-1.sit-stand", "adult-1.rocking-horse": "basic-2.rocking-horse", "adult-1.dip": "basic-1.dip",
  "adult-1.march": "basic-1.march", "adult-1.two-foot-glide": "basic-1.two-foot-glide", "adult-1.fwd-swizzles": "basic-1.fwd-swizzles", "adult-1.snowplow-stop": "basic-1.snowplow-stop",
  "adult-2.fwd-skating-width": "basic-3.fwd-stroking", "adult-2.fwd-one-foot-glides": "basic-2.fwd-one-foot-glides", "adult-2.fwd-slalom": "basic-3.fwd-slalom", "adult-2.bkwd-skating": "basic-1.bkwd-wiggles", "adult-2.bkwd-swizzles": "basic-2.bkwd-swizzles", "adult-2.two-foot-turns": "basic-2.two-foot-turns",
  "adult-3.fwd-stroking": "basic-3.fwd-stroking", "adult-3.half-swizzle-pumps": "basic-3.half-swizzle-pumps", "adult-3.bkwd-to-two-foot-glide": "basic-2.bkwd-two-foot-glide", "adult-3.bkwd-snowplow-stop": "basic-3.bkwd-snowplow-stop",
  "adult-4.fo-edge": "basic-4.fo-edge", "adult-4.fi-edge": "basic-4.fi-edge", "adult-4.fwd-crossovers": "basic-4.fwd-crossovers", "adult-4.bkwd-one-foot-glides": "basic-3.bkwd-one-foot-glides", "adult-4.hockey-stop": "basic-5.hockey-stop", "adult-4.bkwd-half-swizzle-pumps": "basic-4.bkwd-half-swizzle-pumps",
  "adult-5.bo-edge": "basic-5.bo-edge", "adult-5.bi-edge": "basic-5.bi-edge", "adult-5.bkwd-crossovers": "basic-5.bkwd-crossovers", "adult-5.fo-three-turn": "basic-5.fo-three-turn", "adult-5.two-foot-spin": "basic-4.two-foot-spin",
  "adult-6.fi-three-turn": "basic-6.fi-three-turn", "adult-6.t-stop": "basic-6.t-stops", "adult-6.lunge": "basic-4.fwd-lunges", "adult-6.power-pull": "free-skate-6.fwd-power-pulls",
  "basic-4.bkwd-one-foot-glides": "basic-3.bkwd-one-foot-glides",
};
