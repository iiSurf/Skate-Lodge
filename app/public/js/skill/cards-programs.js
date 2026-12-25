/* Skill cards for the programs beyond Basic, Adult and Free Skate (the owner, 2026-12-24): Little Skaters, hockey and power,
   adaptive, speed and the Axel. Dance, pairs, teams and theatre are in cards-together.js. A skill that is the same move as
   one with a card shares it (cards-same.js). Built from the recipes in cards-more.js; the words are our own, and
   every card waits for a coach to check it. */

import { chain, jumpMoves, edges, xoverMoves, C, line, lineB, π, TAU } from "./cards-more.js";

const TWO = { ft: "lr" }, IN2 = { e: "in", ft: "lr", k: "flat" };
const FLAT = "Both blades flat";

/* The same card off the ice: no tracing, no edge, and a floor under the skater. */
const onFloor = (card, name = card.name) => ({ ...card, name, floor: true, path: [], labels: [], steps: card.steps.map((s) => [s[0], s[1], null, null, "On the floor", s[5], s[6], ...s.slice(7)]) });
/* A card with left and right swapped: the same move on the other foot. */
const swapWords = (t) => t.replace(/\b(left|right|clockwise|counterclockwise)\b/gi, (w) => {
  const to = { left: "right", right: "left", clockwise: "counterclockwise", counterclockwise: "clockwise" }[w.toLowerCase()];
  return w[0] === w[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
});
const SW = { l: "r", r: "l" };
const SIDE = { lua: "rua", lfa: "rfa", lth: "rth", lshn: "rshn", lft: "rft" };
const other = (k) => SIDE[k] || Object.keys(SIDE).find((n) => SIDE[n] === k) || k;
const flipPose = (p) => (typeof p === "string" ? (p.endsWith("~") ? p.slice(0, -1) : `${p}~`)
  : Object.fromEntries(Object.entries(p).map(([k, v]) => [other(k), k === "from" ? flipPose(v) : Array.isArray(v) ? [v[0] || 0, -(v[1] || 0), -(v[2] || 0)] : v])));
export const otherFoot = (card, name) => ({
  ...card, name,
  keys: card.keys.map(([t, p, x, z, f, h, l]) => [t, flipPose(p), -x, z, -f, h, -(l || 0)]),
  steps: card.steps.map(([t, a, e, ft, ...w]) => [t, swapWords(a), e, SW[ft] || ft, ...w.map((x) => (typeof x === "string" ? swapWords(x) : x))]),
  path: card.path.map(([k, pts]) => [k, pts.map(([x, z]) => [-x, z])]),
  labels: card.labels.map(([t, x, z]) => [swapWords(t), -x + 0.7, z]),
});

/* Hockey: the stance over any stride. */
const low = (from, more = {}) => ({ from, torso: [0.5, 0.1], head: [-0.4], ...more });
const drive = { lua: [-1.0, 0, 0.2], lfa: [-0.9], rua: [0.75, 0, -0.25], rfa: [-0.6] };
const driveR = { rua: [-1.0, 0, -0.2], rfa: [-0.9], lua: [0.75, 0, 0.25], lfa: [-0.6] };
/* Speed: the basic position over any stride. */
const fast = (from, more = {}) => ({ from, torso: [0.95, 0.12], head: [-0.75], lua: [0.6, 0, 0.12], lfa: [0, 0, -1.3], rua: [0.6, 0, -0.12], rfa: [0, 0, 1.3], ...more });
const swingL = { lua: [-1.15, 0, 0.1], lfa: [-0.7], rua: [1.0, 0, -0.25], rfa: [-0.1] }, swingR = { rua: [-1.15, 0, -0.1], rfa: [-0.7], lua: [1.0, 0, 0.25], lfa: [-0.1] };

/* Laps of the track, counterclockwise: down one straight, round the corner, up the other. Three moments get words. */
function laps(name, a, b, c, more = {}) {
  const R = 1.6, Z = 2.4, m = [];
  const straight = (x, d, first) => {
    m.push([fast("speedPush", d > 0 ? swingL : swingR), x, -Z * d, d > 0 ? 0 : π, { ft: "l", s: first ? a : null }]);
    m.push([fast("speedL~"), x, -Z * 0.2 * d, d > 0 ? 0 : π, { ft: "r" }]);
  };
  const corner = (z, a0, s) => [0, 0.32, 0.66].forEach((u, i) => m.push([fast(["speedPush", "xoverL", "xoverPush"][i], swingR), ...C(R, z, R, a0 + u * π), { e: i === 1 ? "in" : "out", ft: i === 1 ? "r" : "l", l: 0.24, s: i ? null : s }]));
  straight(0, 1, true);
  corner(Z, 0, b);
  straight(2 * R, -1);
  corner(-Z, π, null);
  m.push(["speed", 0, -Z, TAU, { ft: "lr", s: c }]);
  return chain(name, m, more);
}

const consecutive = (name, back, out, cue, drills) => edges(name, {
  back, r: 1.35, cue,
  lobes: (back === out ? [["l", 1], ["r", -1], ["l", 1], ["r", -1]] : [["l", -1], ["r", 1], ["l", -1], ["r", 1]]),
  callout: "Lean in", drills,
});

/* `CARDS`: the cards made so far, which a few of these start from. */
export const programCards = (CARDS) => ({
  // ---------- first steps ----------
  "sam-1.march-in-place": chain("March in place", [
    ["twoFoot", 0, 0, 0, { ...TWO, s: ["Stand", FLAT, "Stand tall with soft knees and your arms out in front like a tray.", "Ready"] }],
    ["march", 0, 0, 0, { ft: "l", s: ["Up, down", "Left blade flat", "Lift one foot, set it down flat, then lift the other. Stay on one spot.", "Up, down"] }],
    ["march~", 0, 0, 0, { ft: "r" }], ["march", 0, 0, 0, { ft: "l" }], ["march~", 0, 0, 0, { ft: "r" }],
    ["twoFoot", 0, 0, 0, TWO],
  ], { drills: [["March in shoes", "Knees up", "off"], ["March at the boards", "One hand on the rail", "on"], ["March in place", "Count to ten", "on"]] }),

  "sam-1.march-glide": chain("March, then glide", [
    line("march", -2.0, { ft: "l", s: ["March", "Left blade flat", "Take a few quick marching steps to get moving.", "Step, step"] }),
    line("march~", -1.4, { ft: "r" }), line("march", -0.8, { ft: "l" }),
    line("twoFoot", -0.2, { ...TWO, s: ["Glide", FLAT, "Set both feet down side by side, stay still, and let the ice carry you.", "Statue"] }),
    line("twoFoot", 1.9, TWO),
  ], { drills: [["March across the ice", "Eight steps", "on"], ["Three marches, then glide", "Hold for 2 counts", "on"], ["Five marches, then glide", "Hold until you stop", "on"]] }),

  "sam-1.dip-in-place": chain("Dip in place", [
    ["twoFoot", 0, 0, 0, { ...TWO, s: ["Stand", FLAT, "Feet under your hips, arms out in front.", "Ready"] }],
    ["dip", 0, 0, 0, { ...TWO, s: ["Bend", FLAT, "Bend your knees as if sitting down on a small chair. Chest up, both blades flat.", "Sit down"] }],
    ["dip", 0, 0, 0, TWO],
    ["twoFoot", 0, 0, 0, { ...TWO, s: ["Up", FLAT, "Push through both feet and stand tall again.", "Stand tall"] }],
  ], { drills: [["Sit and stand from a chair", "Without using your hands", "off"], ["Dip at the boards", "Five times", "on"], ["Dip in place", "Hold for 3 counts", "on"]] }),

  "sam-2.bkwd-walk": chain("Walk backward", [
    lineB("twoFoot", -1.3, { ...TWO, s: ["Toes in", FLAT, "Turn your toes in a little, bend your knees, and lean slightly forward.", "Toes in"] }),
    lineB("march", -0.8, { ft: "l", s: ["Step back", "Left blade flat", "Pick up one foot and set it down a little behind you. Shift your weight onto it, then the other.", "Small steps"] }),
    lineB("march~", -0.35, { ft: "r" }), lineB("march", 0.1, { ft: "l" }), lineB("march~", 0.55, { ft: "r" }),
    lineB("twoFoot", 1.2, TWO),
  ], { drills: [["Walk backward on the floor", "Toes in", "off"], ["Walk backward at the boards", "Look over a shoulder", "on"], ["Walk backward", "Six steps", "on"]] }),

  "sam-2.snowplow-in-place": chain("First snowplow stop, in place", [
    ["twoFoot", 0, 0, 0, { ...TWO, s: ["Stand", FLAT, "Stand still, or hold the boards. Knees soft.", "Ready"] }],
    ["snowplow", 0, 0, 0, { ...IN2, s: ["Push out", "Both feet, inside edges, scraping", "Turn your toes in and press both heels out, scraping the ice as you go.", "Make snow"] }],
    ["twoFoot", 0, 0, 0, TWO],
    ["snowplow", 0, 0, 0, { ...IN2, s: ["Again", "Both feet, inside edges, scraping", "Bring your feet back together and scrape again. A little pile of snow means it's working.", "More snow"] }],
  ], { drills: [["Scrape one foot at the boards", "Make a pile of snow", "on"], ["Scrape both feet", "Three times", "on"], ["Slow glide into a stop", "At the boards", "on"]] }),

  "badge-1.stand": chain("Stand on the ice", [
    ["twoFoot", 0, 0, 0, { ...TWO, s: ["Feet", FLAT, "Feet under your hips and pointing straight ahead.", "Feet still"] }],
    ["stand", 0, 0, 0, { ...TWO, s: ["Tall", FLAT, "Knees soft, chest up, eyes on something across the rink.", "Eyes up"] }],
    ["twoFoot", 0, 0, 0, { ...TWO, s: ["Count", FLAT, "Hold still and count to five.", "1 to 5"] }],
  ], { drills: [["Stand in skates off the ice", "Count to ten", "off"], ["Stand at the boards", "Let go for 3 counts", "on"], ["Stand on your own", "Count to five", "on"]] }),

  "badge-2.swizzle-still": chain("Swizzles standing still", [
    ["swizzleIn", 0, 0, 0, { ...IN2, s: ["Together", "Both feet, inside edges", "Heels together, toes a little open, knees bent.", "Bend"] }],
    ["swizzleOut", 0, 0, 0, { ...IN2, s: ["Out", "Both feet, inside edges", "Let both feet slide apart.", "Out"] }],
    ["swizzleIn", 0, 0, 0, { ...IN2, s: ["In", "Both feet, inside edges", "Pull both feet back together. Three times without moving off your spot.", "In"] }],
    ["swizzleOut", 0, 0, 0, IN2], ["swizzleIn", 0, 0, 0, IN2],
  ], { drills: [["Slide socks out and in on the floor", "Three times", "off"], ["At the boards", "Both hands on the rail", "on"], ["On your own", "Three in a row", "on"]] }),

  // ---------- off the ice, in skates ----------
  "adaptive-1.stand": onFloor(chain("Stand, off the ice", [
    ["twoFoot", 0, 0, 0, { s: ["Feet", "", "Skates on, guards on. Feet under your hips.", "Feet still"] }],
    ["stand", 0, 0, 0, { s: ["Tall", "", "Knees soft, back straight, eyes up. Find the middle of each blade.", "Eyes up"] }],
    ["stand", 0, 0, 0],
  ], { drills: [["Stand holding a chair", "10 seconds", "off"], ["Let go", "5 seconds", "off"]] })),
  "adaptive-1.fall-get-up": onFloor(CARDS["basic-1.sit-stand"], "Sit down and get up, off the ice"),
  "adaptive-1.dip": onFloor(chain("Dip, off the ice", [
    ["twoFoot", 0, 0, 0, { s: ["Stand", "", "Feet apart, arms out in front.", "Ready"] }],
    ["dip", 0, 0, 0, { s: ["Bend", "", "Bend your knees and ankles together and keep your chest up.", "Sit down"] }],
    ["dip", 0, 0, 0],
    ["twoFoot", 0, 0, 0, { s: ["Up", "", "Press up to standing without rocking back.", "Stand tall"] }],
  ], { drills: [["Dips holding a chair", "Five times", "off"], ["Dips on your own", "Five times", "off"]] })),
  "adaptive-1.march": onFloor(chain("March, off the ice", [
    line("twoFoot", -0.9, { s: ["Stand", "", "Skates on, guards on, eyes up.", "Ready"] }),
    line("march", -0.5, { s: ["March", "", "Lift a knee, set the foot down flat, then the other. Four or five steps.", "Up, down"] }),
    line("march~", -0.1), line("march", 0.3), line("march~", 0.7), line("twoFoot", 1.0),
  ], { drills: [["March in place", "Count to ten", "off"], ["March forward", "Five steps", "off"]] })),
  "adaptive-1.balance": onFloor(chain("Stand on one foot, off the ice", [
    ["twoFoot", 0, 0, 0, { s: ["Stand", "", "Feet under your hips, arms out to the sides.", "Ready"] }],
    ["glideL", 0, 0, 0, { s: ["One foot", "", "Shift over the left foot and lift the right. Hold for 2 counts.", "1, 2"] }],
    ["glideL", 0, 0, 0],
    ["glideL~", 0, 0, 0, { s: ["Other foot", "", "Set it down and lift the left. Hold for 2 counts.", "1, 2"] }],
    ["glideL~", 0, 0, 0],
  ], { drills: [["One foot holding a chair", "5 seconds each", "off"], ["One foot on your own", "2 counts each", "off"]] })),

  "badge-12.three-moves": chain("Three moves, put together", [
    line("glideL", -3.4, { ft: "l", s: ["Choose three", "Left blade flat", "Pick three moves you do well from badges 9 to 12. Here: a lunge, a spiral, and a landing position.", "Your choice"] }),
    line("lunge", -2.3, { ft: "l", s: ["First", "Left blade flat", "The first move. Hold it long enough for people to see it.", "Hold it"] }), line("lunge", -1.5, { ft: "l" }),
    line("glideL", -0.8, { ft: "l" }),
    line("spiral", 0, { ft: "l", s: ["Second", "Left blade flat", "Flow straight into the second. No stopping to get ready.", "Keep moving"] }), line("spiral", 1.0, { ft: "l" }),
    line("twoFoot", 1.7, TWO),
    lineB("land", 2.5, { e: "out", ft: "r", s: ["Third", "Right back outside edge", "Finish with the third and hold your ending.", "Finish"] }), lineB("land", 3.4, { e: "out", ft: "r" }),
  ], { drills: [["Each move on its own", "Three times", "on"], ["Two moves in a row", "No stop between them", "on"], ["All three", "With an ending", "on"]] }),
  "badge-11.bo-edges": consecutive("Backward outside edges in a row", true, true, "Push onto the back outside edge, look into the curve, and hold it all the way around. Then the other foot.", [["Back outside edges on a circle", "Both feet", "on"], ["One half circle each", "On a line", "on"], ["Four in a row", "Two on each foot", "on"]]),
  "badge-11.bi-edges": consecutive("Backward inside edges in a row", true, false, "Step onto the back inside edge, keep your hips square, and hold the curve. Then the other foot.", [["Back inside edges on a circle", "Both feet", "on"], ["One half circle each", "On a line", "on"], ["Four in a row", "Two on each foot", "on"]]),

  // ---------- hockey and power ----------
  "hockey-1.stance": chain("Hockey stance", [
    line("twoFoot", -2.2, { ...TWO, s: ["Glide", FLAT, "Glide forward with your feet a little wider than your hips.", "Glide"] }),
    line("ready", -1.4, { ...TWO, s: ["Sit into it", FLAT, "Bend knees and hips, chest up, hands in front as if you held a stick. Eyes on the play.", "Knees bent"] }),
    line("ready", 0.1, TWO),
    lineB("ready", 0.7, { ...TWO, s: ["Backward too", FLAT, "The same stance going backward: don't stand up when you turn.", "Stay low"] }),
    lineB("ready", 2.2, TWO),
  ], { drills: [["Hold the stance on the floor", "20 seconds", "off"], ["Stance glide", "Blue line to blue line", "on"], ["Stance backward", "Stay the same height", "on"]] }),

  "hockey-1.t-push": chain("T push", [
    line("tStop~", -2.3, { ...TWO, s: ["Make a T", "Both blades", "Front foot points where you're going. The back foot sits behind its heel, turned out.", "Make a T"] }),
    line(low("pushL"), -1.8, { ft: "l", s: ["Push", "Left blade flat", "Bend, then press the back blade away from its inside edge.", "Press"] }),
    line("ready", -1.1, { ...TWO, s: ["Two foot glide", FLAT, "Bring your feet side by side and glide for 2 to 4 seconds. Stay on the line.", "Hold it"] }),
    line("ready", 0.1, TWO),
    line("tStop", 0.5, { ...TWO, s: ["Other foot", "Both blades", "Now the other foot in front, and push again.", "Switch"] }),
    line(low("pushL~"), 1.0, { ft: "r" }), line("ready", 1.7, TWO), line("ready", 2.6, TWO),
  ], { drills: [["T position on the floor", "Heel to instep", "off"], ["One T push, long glide", "Each foot", "on"], ["T pushes along a line", "Change feet each time", "on"]] }),

  "hockey-2.fwd-strides": chain("Forward strides", [
    ["ready", 0, -2.6, 0, { ...TWO, s: ["Stance", FLAT, "Start low, weight over the balls of your feet.", "Stay low"] }],
    [low("pushL", drive), 0.15, -1.7, 0.12, { ft: "l", s: ["Push in a V", "Left blade flat", "Turn the right foot out and push back and to the side until the leg is straight.", "Full push"] }],
    [low("glideL"), 0.2, -0.9, 0.04, { ft: "l", s: ["Bring it back", "Left blade flat", "Bring that foot back under you, close to the ice, before the next push.", "Heel to heel"] }],
    [low("pushL~", driveR), -0.1, 0, -0.12, { ft: "r", s: ["Drive the arms", "Right blade flat", "Arms swing forward and back with the legs, not across your body.", "Arms drive"] }],
    [low("glideL~"), -0.2, 0.8, -0.04, { ft: "r" }],
    [low("pushL", drive), 0.1, 1.7, 0.12, { ft: "l" }], [low("glideL"), 0.2, 2.6, 0.04, { ft: "l" }],
  ], { drills: [["Skater jumps on the floor", "Side to side", "off"], ["Push, glide, bring it back", "Slowly", "on"], ["Strides", "Goal line to blue line", "on"]] }),

  "hockey-2.c-cuts": chain("Forward C cuts", [
    line("ready", -2.4, { ...TWO, s: ["Stance", FLAT, "Low, with your weight on the gliding foot.", "Stay low"] }),
    line(low("pumpR"), -1.6, { e: "in", ft: "r", k: "flat", s: ["Cut a C", "Right inside edge, pumping", "Turn the right toe out, press from the heel, and draw a C on the ice back to your side.", "Draw a C"] }),
    line("ready", -0.9, TWO),
    line(low("pumpR"), -0.2, { e: "in", ft: "r", k: "flat" }), line("ready", 0.5, TWO),
    line(low("pumpR~"), 1.2, { e: "in", ft: "l", k: "flat", s: ["Change legs", "Left inside edge, pumping", "Now the left leg cuts. The other foot never leaves the ice.", "Other side"] }),
    line("ready", 2.0, TWO),
  ], { drills: [["C shapes at the boards", "One leg", "on"], ["One leg down the ice", "Then the other back", "on"], ["Changing legs", "Along a line", "on"]] }),

  "hockey-2.bkwd-c-cuts": chain("Backward C cuts", [
    lineB("ready", -2.4, { ...TWO, s: ["Stance", FLAT, "Backward, low, chest up, eyes ahead.", "Stay low"] }),
    lineB(low("backR", { lth: [-0.3, 0.45, 0.2], lshn: [0.5], lft: [0] }), -1.6, { e: "in", ft: "l", k: "flat", s: ["Cut a C", "Left inside edge, pumping", "Turn the left heel out, press from the ball of the foot, and sweep a C in front of you.", "Heel out"] }),
    lineB("ready", -0.9, TWO),
    lineB(low("backR", { lth: [-0.3, 0.45, 0.2], lshn: [0.5], lft: [0] }), -0.2, { e: "in", ft: "l", k: "flat" }), lineB("ready", 0.5, TWO),
    lineB(low("backR~", { rth: [-0.3, -0.45, -0.2], rshn: [0.5], rft: [0] }), 1.2, { e: "in", ft: "r", k: "flat", s: ["Change legs", "Right inside edge, pumping", "Same on the other side. Keep your hips facing straight.", "Other side"] }),
    lineB("ready", 2.0, TWO),
  ], { drills: [["Backward C cuts at the boards", "Hands on the rail", "on"], ["One leg along a line", "Then the other", "on"], ["Changing legs", "The length of the ice", "on"]] }),

  "hockey-2.scooter-circle": chain("Scooter pushes on a circle", Array.from({ length: 7 }, (_, i) => {
    const push = i % 2 === 1;
    return [low(push ? "pushL" : "glideL"), ...C(2.6, 0, 2.6, -1.1 + i * 0.37), push
      ? { ft: "lr", l: 0.15, k: "out", s: i === 1 ? ["Push", "Left blade glides, right blade pushes", "The outside foot pushes to the side, again and again. The inside foot keeps gliding.", "Push out"] : null }
      : { e: "out", ft: "l", l: 0.18, s: i === 0 ? ["Glide", "Left forward outside edge", "Stand on the foot nearest the middle and lean into the circle.", "Lean in"] : null }];
  }), { drills: [["Scooter pushes on a line", "Each foot", "on"], ["Around a faceoff circle", "Five pushes", "on"], ["The other way", "Five pushes", "on"]] }),

  "hockey-3.lateral-march": chain("Sideways crossover march", [
    ["twoFoot", 0, -1.7, -π / 2, { ...TWO, s: ["Face sideways", FLAT, "Stand with your shoulder toward where you're going. Knees bent.", "Shoulder first"] }],
    ["xoverL", 0, -1.1, -π / 2, { ft: "l", s: ["Cross over", "Left blade flat", "Pick up the far foot and set it down across the front of the other.", "Step over"] }],
    ["twoFoot", 0, -0.5, -π / 2, { ...TWO, s: ["Uncross", FLAT, "Step the back foot out from behind. Keep your hips level.", "Step out"] }],
    ["xoverL", 0, 0.1, -π / 2, { ft: "l" }], ["twoFoot", 0, 0.7, -π / 2, TWO], ["xoverL", 0, 1.3, -π / 2, { ft: "l" }], ["twoFoot", 0, 1.8, -π / 2, TWO],
  ], { drills: [["Crossover walk on the floor", "Both ways", "off"], ["Along the boards", "Five steps each way", "on"], ["Across the ice", "Both ways", "on"]] }),

  "hockey-3.fo-half-circles": consecutive("Forward outside edges on half circles", false, true, "Push onto the outside edge, lean from the ankles, and hold it until you're back on the line. Then the other foot.", [["Outside edges on a circle", "Both feet", "on"], ["One half circle each", "On a line", "on"], ["Four in a row", "Changing feet", "on"]]),
  "hockey-3.fi-half-circles": consecutive("Forward inside edges on half circles", false, false, "Step onto the inside edge, press your knee over your toe, and hold it back to the line. Then the other foot.", [["Inside edges on a circle", "Both feet", "on"], ["One half circle each", "On a line", "on"], ["Four in a row", "Changing feet", "on"]]),

  "hockey-3.bkwd-v-stop": chain("Backward V stop", [
    lineB("ready", -2.0, { ...TWO, s: ["Glide back", FLAT, "Glide backward in your stance, looking over a shoulder.", "Glide"] }),
    lineB("ready", -0.7, TWO),
    lineB(low("swizzleOut"), 0.0, { ...IN2, s: ["Toes out", "Both feet, inside edges, scraping", "Turn both toes out into a V and press the inside edges into the ice.", "Make a V"] }),
    lineB(low("swizzleOut"), 0.35, { ...IN2, s: ["Stop", "Both feet, inside edges", "Sit lower as you stop, ready to go forward. Then try it with one foot.", "Ready to go"] }),
  ], { drills: [["V shape at the boards", "Press and scrape", "on"], ["Slow, two feet", "Three times", "on"], ["One foot", "Right and left", "on"]] }),

  "hockey-3.stops-starts": chain("Stops and starts", [
    [low("pushL", drive), 0, -2.4, 0, { ft: "l", s: ["Go", "Left blade flat", "Two or three hard strides.", "Go"] }],
    [low("glideL~"), 0, -1.2, 0, { ft: "r" }],
    ["ready", 0, -0.2, 0, TWO],
    ["hockey", 0, 0.7, π / 2, { ...TWO, l: 0.2, s: ["Stop", "Both blades, turned across", "Turn hips and feet together, sit down into it, and stop.", "Sit into it"] }],
    ["hockey", 0, 0.8, π / 2, { ...TWO, l: 0.12 }],
    [low("pushL~", driveR), 0.25, 0.3, π, { ft: "r", s: ["Start again", "Right blade flat", "Push off right away and go back the way you came. Then stop facing the other way.", "Go back"] }],
    [low("glideL"), 0.3, -0.9, π, { ft: "l" }], [low("pushL~", driveR), 0.3, -2.2, π, { ft: "r" }],
  ], { times: [0, 0.16, 0.3, 0.44, 0.52, 0.66, 0.82, 1], drills: [["Hockey stops", "Both ways", "on"], ["Stop, then three quick steps", "Back the way you came", "on"], ["Line to line", "Stop on every line", "on"]] }),

  "hockey-4.v-starts": chain("Quick V start", [
    line({ from: "swizzleIn", torso: [0.55], head: [-0.4], root: { y: -0.06 }, lth: [-0.35, 0.5, 0.05], lshn: [0.75], lft: [-0.35], rth: [-0.35, -0.5, -0.05], rshn: [0.75], rft: [-0.35] }, -2.4, { ...IN2, s: ["Heels together", "Both feet, inside edges", "Heels close, toes wide apart, knees bent, leaning ahead.", "Make a V"] }),
    line(low("pushL", drive), -2.0, { ft: "l", s: ["Quick steps", "Left blade flat", "Fall forward and run: short, sharp steps with your toes turned out. No gliding yet.", "Run"] }),
    line(low("pushL~", driveR), -1.5, { ft: "r" }), line(low("pushL", drive), -0.8, { ft: "l" }),
    line(low("pushL~", driveR), 0.2, { ft: "r", s: ["Open up", "Right blade flat", "After three or four steps, make the strides longer.", "Longer"] }),
    line(low("glideL~"), 1.1, { ft: "r" }), line(low("pushL", drive), 2.2, { ft: "l" }),
  ], { times: [0, 0.16, 0.28, 0.42, 0.6, 0.78, 1], drills: [["V starts on the floor", "Three quick steps", "off"], ["V walk on the ice", "Toes out", "on"], ["Start to the blue line", "On a signal", "on"]] }),

  "hockey-4.fwd-xover-glide": chain("Forward crossover glide", [
    [low("glideL"), ...C(3, 0, 3, -1.0), { e: "out", ft: "l", l: 0.18, s: ["Lean in", "Left forward outside edge", "Skate into a circle, low, leaning to the middle.", "Lean in"] }],
    [low("xoverL"), ...C(3, 0, 3, -0.4), { ...TWO, l: 0.2, s: ["Cross and hold", "Both blades, crossed", "Set the outside foot down across the front, and glide with both blades on the ice.", "Hold 1, 2"] }],
    [low("xoverL"), ...C(3, 0, 3, 0.5), { ...TWO, l: 0.2 }],
    ["ready", ...C(3, 0, 3, 1.0), { ...TWO, l: 0.12, s: ["Uncross", FLAT, "Step out and do it again. Then go the other way.", "Both ways"] }],
  ], { drills: [["Cross and stand still", "At the boards", "on"], ["Hold for 1 count", "Both ways", "on"], ["Hold for 2 counts", "Both ways", "on"]] }),

  "hockey-4.bkwd-xover-glide": chain("Backward crossover glide", [
    [low("backR"), ...C(3, 0, 3, -1.0, "l", true), { e: "out", ft: "r", l: -0.18, s: ["Lean in", "Right back outside edge", "Backward on a circle, low, looking into it.", "Look in"] }],
    [low("xoverL~"), ...C(3, 0, 3, -0.4, "l", true), { ...TWO, l: -0.2, s: ["Cross and hold", "Both blades, crossed", "Set the outside foot down across the front, and glide backward with both blades on the ice.", "Hold 1, 2"] }],
    [low("xoverL~"), ...C(3, 0, 3, 0.5, "l", true), { ...TWO, l: -0.2 }],
    ["ready", ...C(3, 0, 3, 1.0, "l", true), { ...TWO, l: -0.12, s: ["Uncross", FLAT, "Step out and do it again. Then go the other way.", "Both ways"] }],
  ], { drills: [["Backward C cuts on a circle", "Both ways", "on"], ["Hold for 1 count", "Both ways", "on"], ["Hold for 2 counts", "Both ways", "on"]] }),

  "power.alt-fwd-xovers": chain("Alternating forward crossovers", xoverMoves(["fwd-ccw", "fwd-cw"], { from: -0.6 }).map(([p, x, z, f, o]) => [low(p), x, z, f, o]), {
    drills: [["Crossovers on a circle", "Both ways", "on"], ["Three one way, then change", "Slowly", "on"], ["Down the ice", "Three left, three right, wide steps", "on"]] }),

  "power.tight-turns": chain("Tight turns", [
    line(low("pushL", drive), -2.6, { ft: "l", s: ["Speed", "Left blade flat", "Skate in with speed, then glide on two feet.", "Speed"] }),
    line("ready", -1.2, TWO),
    ...Array.from({ length: 7 }, (_, i) => [{ from: "ready", lth: [-1.05, 0, 0.08], lshn: [1.45], lft: [-0.4], rth: [-0.6, 0, -0.1], rshn: [1.3], rft: [-0.7], torso: [0.55, 0.35], head: [-0.4, 0.4] }, ...C(1, 0, 1, (i / 6) * TAU),
      { ...TWO, l: i === 6 ? 0.1 : 0.34, s: i === 0 ? ["Turn tight", "Both blades, leaning in", "Inside foot ahead, both knees deep. Look and point your hands where you want to go.", "Inside foot first"] : i === 3 ? ["Half way: 180", "Both blades, leaning in", "Stop here for a half turn, or keep going all the way around.", "Keep low"] : null }]),
    line(low("pushL"), 1.4, { ft: "l", s: ["Cross out", "Left blade flat", "Come out with a crossover or a hard push.", "Push out"] }).map((v, i) => (i === 3 ? TAU : v)),
  ], { drills: [["Glide turns around a cone", "Both ways", "on"], ["Half turns", "Out with a crossover", "on"], ["Full turns", "Both ways", "on"]] }),

  "power.lateral-pivots": chain("Sideways pivots", [
    line("ready", -2.4, { ...TWO, s: ["Forward", FLAT, "Glide forward in your stance.", "Stay low"] }),
    line(low("mohawkReady"), -1.3, { ft: "l", s: ["Open the hips", "Left blade flat", "Open your hips to the side and turn the free foot to point behind you.", "Open up"] }),
    lineB("ready", -0.3, { ...TWO, s: ["Backward", FLAT, "Step onto it and you're going backward, on the same line and at the same height.", "Same speed"] }),
    lineB("ready", 0.5, TWO),
    line(low("mohawkReady~"), 1.4, { ft: "r", s: ["Forward again", "Right blade flat", "Open the other way and step forward.", "Step forward"] }),
    line("ready", 2.4, TWO),
  ], { drills: [["Pivot steps on the floor", "Both sides", "off"], ["Pivots along a line", "Slowly", "on"], ["Pivots at speed", "Both sides", "on"]] }),

  // ---------- speed ----------
  "speed-1.basic-position": chain("Basic position", [
    ["twoFoot", 0, 0, 0, { ...TWO, s: ["Stand", FLAT, "Feet under your hips.", "Ready"] }],
    ["speed", 0, 0, 0, { ...TWO, s: ["Sit low", FLAT, "Bend your ankles, knees, and hips. Round your back until it's nearly level, hands resting behind it.", "Knees over toes"] }],
    ["speed", 0, 0, 0, { ...TWO, s: ["Hold", FLAT, "Eyes ahead, weight in the middle of the blades. Hold for 10 seconds.", "Eyes up"] }],
    ["speed", 0, 0, 0, TWO],
  ], { drills: [["Hold it on the floor", "20 seconds", "off"], ["Hold it at the boards", "10 seconds", "on"], ["Hold it on your own", "10 seconds", "on"]] }),
  "speed-2.position-glide": chain("Glide in the basic position", [
    line("pushL", -2.2, { ft: "l", s: ["Get moving", "Left blade flat", "A few pushes to pick up speed.", "Push"] }), line("twoFoot", -1.4, TWO),
    line("speed", -0.7, { ...TWO, s: ["Sit into it", FLAT, "Sink into the basic position and stay there.", "Low and still"] }), line("speed", 1.9, TWO),
  ], { drills: [["Basic position at the boards", "10 seconds", "on"], ["Glide in position", "Until you stop", "on"]] }),
  "speed-2.side-extension": chain("Leg out to the side", [
    line("speed", -1.9, { ...TWO, s: ["Glide low", FLAT, "Glide in the basic position.", "Low"] }),
    line("speedPush", -0.9, { ft: "l", s: ["Reach out", "Left blade flat", "Slide the right leg straight out to the side, blade on the ice. Your hips stay level.", "Straight leg"] }), line("speedPush", -0.2, { ft: "l" }),
    line("speed", 0.4, TWO),
    line("speedPush~", 1.2, { ft: "r", s: ["Other side", "Right blade flat", "Bring it back in and reach with the left.", "Other leg"] }), line("speedPush~", 1.9, { ft: "r" }),
  ], { drills: [["Side reaches on the floor", "Ten each", "off"], ["At the boards", "Five each", "on"], ["While gliding", "One each side", "on"]] }),
  "speed-3.arm-swing": chain("Arm swing", [
    ["speed", 0, 0, 0, { ...TWO, s: ["Basic position", FLAT, "Sit low with your feet still.", "Low"] }],
    [{ from: "speed", ...swingL }, 0, 0, 0, { ...TWO, s: ["Swing", FLAT, "One arm swings up toward your chin, the other straight back past your hip.", "Chin, hip"] }],
    [{ from: "speed", ...swingR }, 0, 0, 0, { ...TWO, s: ["And change", FLAT, "Pass them close to your knees. The rest of you stays still.", "Brush the knees"] }],
    [{ from: "speed", ...swingL }, 0, 0, 0, TWO], [{ from: "speed", ...swingR }, 0, 0, 0, TWO],
  ], { drills: [["Arm swings on the floor", "20 seconds", "off"], ["Arm swings standing still", "On the ice", "on"], ["Arm swings while striding", "Down the straight", "on"]] }),
  "speed-3.start-position": chain("Start position", [
    ["twoFoot", 0, 0, 0, { ...TWO, s: ["To the line", FLAT, "Walk up to the start line and stand still.", "To the line"] }],
    ["speedStart", 0, 0, 0, { ...TWO, s: ["Get down", "Both blades", "Front toe behind the line, back foot turned out. Bend low, the opposite arm forward.", "Get low"] }],
    ["speedStart", 0, 0, 0, { ...TWO, s: ["Hold still", "Both blades", "Freeze until the signal. Moving early is a false start.", "Freeze"] }],
    ["speedStart", 0, 0, 0, TWO],
  ], { drills: [["Start position on the floor", "Hold 3 seconds", "off"], ["Down and hold", "On the line, five times", "on"]] }),
  "speed-3.start": chain("Start", [
    line("speedStart", -2.5, { ...TWO, s: ["Ready", "Both blades", "Low and still on the line.", "Freeze"] }), line("speedStart", -2.5, TWO),
    line(low("pushL", drive), -2.0, { ft: "l", s: ["Run", "Left blade flat", "Short, quick steps with your toes turned out. Push back, not up.", "Quick steps"] }),
    line(low("pushL~", driveR), -1.3, { ft: "r" }), line(low("pushL", drive), -0.4, { ft: "l" }),
    line(fast("speedPush~", swingR), 0.8, { ft: "r", s: ["Settle", "Right blade flat", "Sink lower and let the strides get long.", "Low and long"] }),
    line(fast("speedPush", swingL), 2.2, { ft: "l" }),
  ], { times: [0, 0.18, 0.32, 0.46, 0.62, 0.8, 1], drills: [["Three quick steps", "Off the ice", "off"], ["Start to the corner", "Three times", "on"]] }),
  "speed-3.track": laps("The track",
    ["Straightaway", "Left blade flat", "Everyone skates counterclockwise. The inside lane is the short way around, marked by blocks.", "This way"],
    ["Corner", "Left forward outside edge", "Skate around the outside of the blocks, leaning in. Never cut inside them.", "Outside the blocks"],
    ["Finish line", FLAT, "One lap is back to where you started. Slower skaters keep to the outside.", "One lap"],
    { drills: [["Walk the track", "Find the blocks and the lines", "on"], ["One slow lap", "Stay outside the blocks", "on"]] }),
  "speed-3.corner-glide": chain("Corner glide in position", [
    ["speed", ...C(2.6, 0, 2.6, -1.2), { ...TWO, l: 0.1, s: ["Into the corner", FLAT, "Come in low on both feet.", "Low"] }],
    ["speed", ...C(2.6, 0, 2.6, -0.3), { ...TWO, l: 0.26, s: ["Lean", "Both blades, leaning in", "Lean your whole body into the circle. Shoulders stay level with your hips.", "Lean in"] }],
    ["speed", ...C(2.6, 0, 2.6, 0.7), { ...TWO, l: 0.26 }], ["speed", ...C(2.6, 0, 2.6, 1.3), { ...TWO, l: 0.08 }],
  ], { drills: [["Lean against a wall", "10 seconds each side", "off"], ["Glide around a circle", "Both ways", "on"]] }),
  "speed-3.line-glide": chain("One foot glide in position", [
    line("speed", -2.2, { ...TWO, s: ["Glide low", FLAT, "Two feet on the line, in the basic position.", "Low"] }),
    line("speedL", -1.4, { ft: "l", s: ["Left foot", "Left blade flat", "Lift the right foot behind you and stay on the line.", "On the line"] }), line("speedL", 0.0, { ft: "l" }),
    line("speed", 0.5, TWO),
    line("speedL~", 1.1, { ft: "r", s: ["Right foot", "Right blade flat", "Now the other side. Knee stays bent.", "On the line"] }), line("speedL~", 2.4, { ft: "r" }),
  ], { drills: [["One leg sit", "10 seconds each", "off"], ["One foot in position", "Count of 3", "on"], ["Along a line", "Right and left", "on"]] }),
  "speed-3.stride": chain("Straightaway stride", [
    ["speedPush", -0.1, -2.5, 0.1, { ft: "l", s: ["Push", "Left blade flat", "Push straight out to the side until the leg is long.", "Push out"] }],
    ["speedL", 0.15, -1.6, 0.05, { ft: "l", s: ["Bring it back", "Left blade flat", "Bring the foot around behind you and back under your body.", "Around and in"] }],
    ["speed", 0.15, -1.0, -0.02, { ...TWO }],
    ["speedPush~", 0.1, -0.3, -0.1, { ft: "r", s: ["Other side", "Right blade flat", "Shift your weight all the way over and push with the left.", "Shift over"] }],
    ["speedL~", -0.15, 0.6, -0.05, { ft: "r" }], ["speed", -0.15, 1.2, 0.02, TWO], ["speedPush", -0.1, 1.9, 0.1, { ft: "l" }], ["speedL", 0.15, 2.8, 0.05, { ft: "l" }],
  ], { drills: [["Side pushes on the floor", "Ten each", "off"], ["Push and hold", "Each side", "on"], ["Five strides", "Down the straight", "on"]] }),

  "speed-4.corner-extension": chain("Corner push, held", [
    ["speed", ...C(2.6, 0, 2.6, -1.1), { ...TWO, l: 0.15, s: ["Lean", "Both blades, leaning in", "Low, leaning into the corner.", "Lean in"] }],
    ["speedPush", ...C(2.6, 0, 2.6, -0.5), { e: "out", ft: "l", l: 0.1, s: ["Push and hold", "Left forward outside edge", "Push the right leg out away from the middle and hold it there. The lean stays.", "Hold it"] }],
    ["speedPush", ...C(2.6, 0, 2.6, 0.4), { e: "out", ft: "l", l: 0.1 }],
    ["speed", ...C(2.6, 0, 2.6, 0.9), { ...TWO, l: 0.15, s: ["Back in", "Both blades, leaning in", "Bring it back beside the other foot.", "Bring it in"] }],
  ], { drills: [["Corner reach on the floor", "Holding a strap or a rail", "off"], ["On a circle", "Five holds", "on"]] }),
  "speed-4.corner-hold": chain("Corner glide on the right leg", [
    ["speed", ...C(2.6, 0, 2.6, -1.1), { ...TWO, l: 0.15, s: ["Lean", "Both blades, leaning in", "Low, leaning into the corner.", "Lean in"] }],
    ["speedL~", ...C(2.6, 0, 2.6, -0.5), { e: "in", ft: "r", l: 0.22, s: ["Right leg only", "Right forward inside edge", "Lift the left foot behind and ride the right inside edge around the corner.", "Stay on it"] }],
    ["speedL~", ...C(2.6, 0, 2.6, 0.7), { e: "in", ft: "r", l: 0.22 }],
    ["speed", ...C(2.6, 0, 2.6, 1.1), { ...TWO, l: 0.12 }],
  ], { drills: [["Right leg sit, leaning", "10 seconds", "off"], ["Around a circle", "Count of 3", "on"]] }),
  "speed-4.right-push": chain("Right leg corner push", Array.from({ length: 7 }, (_, i) => [i % 2 ? "speedPush" : "speed", ...C(2.6, 0, 2.6, -1.2 + i * 0.4), i % 2
    ? { e: "out", ft: "l", l: 0.1, s: i === 1 ? ["Push out", "Left forward outside edge", "Push the right leg away from the middle of the circle, all the way straight.", "Away from the middle"] : null }
    : { ...TWO, l: 0.18, s: i === 0 ? ["Lean", "Both blades, leaning in", "Around the circle, low, weight on the left.", "Lean in"] : null }]), { drills: [["Right leg reaches", "Ten on the floor", "off"], ["Around a circle", "Right pushes only", "on"]] }),
  "speed-4.left-push": chain("Left leg corner push", Array.from({ length: 7 }, (_, i) => [i % 2 ? fast("xoverPush") : "speedL~", ...C(2.6, 0, 2.6, -1.2 + i * 0.4), i % 2
    ? { e: "out", ft: "l", l: 0.22, s: i === 1 ? ["Push under", "Left outside edge, pushing under", "Push the left leg under you, away from the middle, from its outside edge.", "Push under"] : null }
    : { e: "in", ft: "r", l: 0.2, s: i === 0 ? ["On the right", "Right forward inside edge", "Weight on the right leg, leaning into the circle.", "Lean in"] : null }]), { drills: [["Left leg under", "Holding a rail", "off"], ["Around a circle", "Left pushes only", "on"]] }),
  "speed-4.crossover": chain("Speed crossover", xoverMoves(["fwd-ccw", "fwd-ccw"]).map(([p, x, z, f, o]) => [fast(p), x, z, f, o]), {
    drills: [["Crossover steps up a stair", "Slowly", "off"], ["Right push, left push", "Around a circle", "on"], ["Three crossovers", "In the corner", "on"]] }),
  "speed-4.bkwd-position-glide": chain("Backward glide in position", [
    lineB("wiggle", -2.0, { ...TWO, s: ["Get moving", FLAT, "Backward wiggles or swizzles.", "Go back"] }), lineB("wiggle~", -1.4, TWO),
    lineB("speed", -0.6, { ...TWO, s: ["Sit into it", FLAT, "Sink into the basic position and glide backward. Look under one arm to see behind you.", "Low and still"] }), lineB("speed", 1.8, TWO),
  ], { drills: [["Backward two foot glide", "Standing tall", "on"], ["The same, low", "Count of 5", "on"]] }),

  "speed-5.four-laps": laps("Four laps in position",
    ["Stay low", "Left blade flat", "Four laps without standing up. Long, even pushes.", "Low"],
    ["Corner", "Left forward outside edge", "Crossovers in the corners. Keep the same height.", "Lean in"],
    ["Again", FLAT, "Rest your hands behind your back when your legs burn. Don't stand up.", "Three to go"],
    { drills: [["Two laps low", "Rest between", "on"], ["Four laps", "Same speed each lap", "on"]] }),
  "speed-5.start-lap": laps("Start and one lap",
    ["Start", "Left blade flat", "Quick steps off the line, then longer and lower.", "Go"],
    ["Hold your speed", "Left forward outside edge", "Carry the speed around the corner with crossovers.", "Lean in"],
    ["Through the line", FLAT, "Skate past the finish line. Don't slow down before it.", "Past the line"],
    { drills: [["Start to the first corner", "Three times", "on"], ["Start and one lap", "Timed", "on"]] }),
  "speed-5.three-lap-trial": laps("Three lap time trial",
    ["Start", "Left blade flat", "You against the clock. Start fast.", "Go"],
    ["Settle", "Left forward outside edge", "Find a pace you can keep, and stay close to the blocks.", "Close to the blocks"],
    ["Last lap", FLAT, "Give the last lap everything. Write down your time.", "Everything"],
    { drills: [["One fast lap", "Timed", "on"], ["Three laps", "Write down your time", "on"]] }),
  "speed-5.relay-push": {
    ...chain("Relay push", [
      line("speedL", -2.6, { ft: "l", s: ["Line up", "Left blade flat", "Skate up straight behind your teammate, both of you low.", "Line up"] }),
      line({ from: "speed", lua: [-1.3, 0, 0.12], lfa: [-0.35], rua: [-1.3, 0, -0.12], rfa: [-0.35] }, -0.9, { ...TWO, s: ["Hands on hips", FLAT, "Put both hands on their hips. Keep your arms strong.", "Hands on hips"] }),
      line({ from: "speed", lua: [-1.75, 0, 0.12], lfa: [-0.05], rua: [-1.75, 0, -0.12], rfa: [-0.05] }, 0.1, { ...TWO, s: ["Push", FLAT, "Give one long, smooth push, and let them carry your speed.", "Long push"] }),
      line("twoFoot", 0.6, { ...TWO, s: ["Move away", FLAT, "Stand up and glide to the inside, out of everyone's way.", "Clear the track"] }),
    ], { times: [0, 0.4, 0.66, 1], drills: [["Push on the floor", "Hands on hips, slowly", "off"], ["Push at a glide", "Take turns", "on"], ["Exchange at speed", "With a coach watching", "on"]] }),
    mates: [{ keys: [[0, "speed", 0, -0.7, 0, 0, 0], [0.4, "speed", 0, 0.02, 0, 0, 0], [0.66, "speed", 0, 1.02, 0, 0, 0], [0.82, "speedPush", 0, 2.2, 0, 0, 0], [1, "speedL~", 0, 3.6, 0, 0, 0]] }],
  },
  "speed-5.bkwd-one-foot-glide": chain("Backward one foot glide in position", [
    lineB("speed", -2.0, { ...TWO, s: ["Glide back", FLAT, "Backward, in the basic position.", "Low"] }), lineB("speed", -1.0, TWO),
    lineB("speedL~", -0.4, { ft: "r", s: ["One foot", "Right blade flat", "Lift the left foot just off the ice and hold your line.", "Hold it"] }), lineB("speedL~", 1.8, { ft: "r" }),
  ], { drills: [["Backward glide, low", "Both feet", "on"], ["Lift one foot", "Count of 3 each", "on"]] }),

  "speed-6.one-foot-slalom": edges("One foot slalom", {
    r: 0.95, lobes: [["l", -1, "speedL"], ["l", 1, "speedL"], ["l", -1, "speedL"], ["l", 1, "speedL"]],
    cue: "Stay on one foot and roll from edge to edge with your knee and ankle, around imaginary cones. Then the other foot.", callout: "Knee and ankle",
    drills: [["Two foot slalom", "Low", "on"], ["Two curves on one foot", "Each foot", "on"], ["One foot slalom", "Four cones", "on"]] }),
  "speed-6.up-downs": chain("One leg down and up", [
    line("speedL", -2.4, { ft: "l", s: ["Glide", "Left blade flat", "Glide on one leg in the basic position.", "One leg"] }),
    line("shootDuck", -1.2, { ft: "l", s: ["Down", "Left blade flat", "Bend as low as you can keep your balance, the other leg off the ice.", "Down"] }),
    line("speedL", 0, { ft: "l", s: ["Up", "Left blade flat", "Press back up on the same leg. No hands on your knee.", "Up"] }),
    line("shootDuck", 1.2, { ft: "l" }), line("speedL", 2.4, { ft: "l" }),
  ], { drills: [["One leg squats", "Five each", "off"], ["Down and up", "Twice on each leg", "on"]] }),
  "speed-6.corner-up-downs": chain("One leg down and up in the corner", [-1.3, -0.65, 0, 0.65, 1.3].map((a, i) => [i % 2 ? "shootDuck" : "speedL", ...C(2.8, 0, 2.8, a), {
    e: "out", ft: "l", l: 0.16, s: [["Lean", "Left forward outside edge", "Ride the corner on one leg, leaning in.", "Lean in"], ["Down", "Left forward outside edge", "Bend low without losing the curve.", "Down"], ["Up", "Left forward outside edge", "Press back up. Then the other leg.", "Up"]][i] || null }]), {
    drills: [["Down and up on a line", "Each leg", "on"], ["On a circle", "Each leg", "on"]] }),
  "speed-6.turn-right": otherFoot(CARDS["basic-5.fo-three-turn"], "Half turn on the right leg"),
  "speed-6.seven-laps": laps("Seven lap time trial",
    ["Start", "Left blade flat", "A strong start, then find your rhythm right away.", "Go"],
    ["Keep it even", "Left forward outside edge", "Seven laps is long. Each lap should take about the same time.", "Even laps"],
    ["Finish strong", FLAT, "Stay low when you get tired, and push all the way through the line.", "Stay low"],
    { drills: [["Four laps", "Even times", "on"], ["Seven laps", "Write down your time", "on"]] }),

  // ---------- the Axel, piece by piece ----------
  "axel-off.takeoff-edge": onFloor(chain("Axel takeoff, position 1", [
    ["glideL", 0, 0, 0, { s: ["Stand on the left", "", "Balance on the takeoff leg. If you jump the other way, swap sides.", "Balance"] }],
    ["glide", 0, 0, 0, { s: ["Takeoff edge", "", "Bend that knee deep. Both arms and the free leg stay behind you, chest up.", "Arms back"] }],
    ["glide", 0, 0, 0, { s: ["Hold", "", "Hold for 3 counts without wobbling.", "1, 2, 3"] }], ["glide", 0, 0, 0],
  ], { drills: [["Hold position 1", "3 counts, five times", "off"]] })),
  "axel-off.takeoff-step": onFloor(chain("Axel takeoff, position 2", [
    ["glide", 0, 0, 0, { s: ["Position 1", "", "Start in the deep bend, arms back.", "Bend"] }],
    ["takeoff", 0, 0.15, 0, { s: ["Step up", "", "Drive the free knee and both arms up in front, as if climbing one tall stair.", "Up the stair"] }],
    ["takeoff", 0, 0.15, 0, { s: ["Hold", "", "Up on your toe, tall, still facing forward. Turning comes later.", "Face forward"] }], ["takeoff", 0, 0.15, 0],
  ], { drills: [["Step up onto a low box", "Ten times", "off"], ["Position 1 to position 2", "Ten times", "off"]] })),
  "axel-off.air": onFloor(chain("Axel air position", [
    ["takeoff", 0, 0, 0, { s: ["From the step", "", "Start from the tall step up.", "Tall"] }],
    ["backspinX", 0, 0, 0, { s: ["Shift and close", "", "Move your weight over the right side. Cross the left leg in front, arms in tight.", "Right side"] }],
    ["backspinX", 0, 0, 0, { s: ["Squeeze", "", "Hold it: hips under you, legs squeezed, elbows in.", "Squeeze"] }], ["backspinX", 0, 0, 0],
  ], { drills: [["Hold the air position", "10 seconds", "off"], ["Jump straight up into it", "Five times", "off"]] })),
  "axel-off.landing": onFloor(chain("Landing position", [
    ["backspinX", 0, 0, 0, { s: ["Air position", "", "Start closed and tight.", "Tight"] }],
    ["land", 0, 0, 0, { s: ["Open", "", "Open your arms, send the left leg back, and bend the right knee.", "Open"] }],
    ["land", 0, 0, 0, { s: ["Hold", "", "Chest up, hips level. Hold for 3 counts.", "1, 2, 3"] }], ["land", 0, 0, 0],
  ], { drills: [["Hold the landing", "10 seconds", "off"], ["Air position to landing", "Five times", "off"]] })),
  "axel-off.walk-through": onFloor(chain("Axel walk through", [
    ["glide", 0, -0.5, 0, { s: ["Position 1", "", "Deep bend, arms back.", "Bend"] }],
    ["takeoff", 0, -0.2, 0, { s: ["Position 2", "", "Step up tall, facing forward.", "Up"] }],
    ["backspinX", 0, 0.1, 0.4, { s: ["Close and turn", "", "Shift to the right side and turn slowly on your toe: one and a half turns, no jump.", "One and a half"] }],
    ["backspinX", 0, 0.1, 3 * π - 0.3],
    ["land", 0, 0.4, 3 * π, { s: ["Landing", "", "Open and hold the landing.", "Hold"] }], ["land", 0, 0.4, 3 * π],
  ], { times: [0, 0.2, 0.36, 0.74, 0.86, 1], drills: [["Each position, with a pause", "Five times", "off"], ["All of it, slowly", "Five times", "off"]] })),
  "axel-off.floor-axel": onFloor(CARDS["free-skate-6.beginning-axel"], "Axel on the floor"),

  "axel-on.takeoff-edge": chain("Gliding takeoff, position 1", [
    line("glideL", -2.0, { e: "out", ft: "l", s: ["Glide", "Left forward outside edge", "Push onto a strong forward outside edge.", "Edge"] }),
    line("glide", -0.9, { e: "out", ft: "l", s: ["Bend", "Left forward outside edge", "Sink into the knee with both arms and the free leg behind.", "Arms back"] }), line("glide", 1.8, { e: "out", ft: "l", s: ["Hold", "Left forward outside edge", "Hold the edge for 3 counts. No wobble, no scrape.", "1, 2, 3"] }), line("glide", 2.2, { e: "out", ft: "l" }),
  ], { times: [0, 0.3, 0.9, 1], drills: [["Position 1 on the floor", "3 counts", "off"], ["Glide and hold", "Five times", "on"]] }),
  "axel-on.takeoff-step": chain("Gliding takeoff, position 2", [
    line("glide", -1.8, { e: "out", ft: "l", s: ["Position 1", "Left forward outside edge", "Glide in the deep bend.", "Bend"] }), line("glide", -0.6, { e: "out", ft: "l" }),
    line({ from: "swingR", lua: [-1.8, 0, 0.3], rua: [-1.8, 0, -0.3], rth: [-1.1, 0, -0.05], rshn: [0.7] }, 0.1, { e: "out", ft: "l", s: ["Step up", "Left forward outside edge", "Drive the free knee and arms up and over the edge.", "Up"] }),
    lineB("backspinX", 0.8, { e: "out", ft: "r", s: ["Shift your weight", "Right back outside edge", "Step onto the right foot, turn backward, and close your legs.", "Right side"] }), lineB("backspinX", 1.9, { e: "out", ft: "r" }),
  ], { times: [0, 0.24, 0.42, 0.62, 1], drills: [["Step up on the floor", "Ten times", "off"], ["Step up and over, slowly", "On the ice", "on"], ["Waltz jumps", "High ones", "on"]] }),
  "axel-on.air": chain("Glide back in the air position", [
    lineB("twoFoot", -1.8, { ...TWO, s: ["Glide back", FLAT, "Glide backward on both feet.", "Glide"] }),
    lineB("backspinX", -0.8, { e: "out", ft: "r", s: ["Close", "Right back outside edge", "Shift onto the right foot and cross the left in front, arms in.", "Close"] }), lineB("backspinX", 1.0, { e: "out", ft: "r", s: ["Hold", "Right back outside edge", "Stay tall and tight for 3 counts.", "Tight"] }), lineB("backspinX", 1.9, { e: "out", ft: "r" }),
  ], { drills: [["Air position on the floor", "10 seconds", "off"], ["Glide back in it", "3 counts", "on"], ["Backspin", "3 turns", "on"]] }),
  "axel-on.landing": chain("Glide in the landing position", [
    lineB("backspinX", -1.6, { e: "out", ft: "r", s: ["Closed", "Right back outside edge", "Start gliding back in the air position.", "Tight"] }),
    lineB("land", -0.6, { e: "out", ft: "r", s: ["Open", "Right back outside edge", "Open your arms, stretch the left leg back, and bend the right knee.", "Open"] }), lineB("land", 1.2, { e: "out", ft: "r", s: ["Hold", "Right back outside edge", "Ride the edge as long as it lasts.", "Ride it"] }), lineB("land", 2.2, { e: "out", ft: "r" }),
  ], { drills: [["Landing position on the floor", "10 seconds", "off"], ["Glide and hold", "Five times", "on"]] }),
  "axel-on.straddle-backspin": chain("Straddle waltz jump, backspin, jump out", [
    line("glide", -2.4, { e: "out", ft: "l", s: ["Glide in", "Left forward outside edge", "Deep knee, arms back.", "Bend"] }), line("glide", -1.4, { e: "out", ft: "l" }),
    [{ from: "bunnyAir", lth: [0.35, 0, 0.35], rth: [-0.6, 0, -0.35] }, 0, -0.6, π / 2, { h: 0.34, k: "air", s: ["Straddle", "In the air", "A waltz jump with your legs wide apart, moving onto the right side.", "Legs wide"] }],
    ["backspinX", 0, 0.1, π + 0.2, { e: "out", ft: "r", ring: [0.06, 3], s: ["Backspin", "Right back outside edge", "Land on the right foot and spin: tight and tall.", "Spin"] }],
    ["backspinX", 0, 0.1, π + 0.2 + TAU * 3, { e: "out", ft: "r" }],
    ["airIn", 0, 0.35, 2 * TAU + TAU + π * 2 - 0.6, { h: 0.22, k: "air", s: ["Jump out", "In the air", "A small jump straight up out of the spin.", "Hop up"] }],
    ["land", 0, 0.7, 7 * π + TAU, { e: "out", ft: "r", s: ["Land", "Right back outside edge", "Open into a strong landing.", "Open"] }], ["land", 0, 1.9, 7 * π + TAU, { e: "out", ft: "r" }],
  ], { times: [0, 0.12, 0.24, 0.32, 0.68, 0.76, 0.84, 1], drills: [["Waltz jump into a backspin", "Slowly", "on"], ["Backspin, jump out", "On its own", "on"], ["All of it", "In one flow", "on"]] }),
  "axel-on.back-xovers": (() => {
    // The crossover ends just behind where the jump glides in.
    const set = xoverMoves(["back-cw"], { from: -1.5 }).slice(0, 3), [, ex, ez] = set[2];
    const pre = set.map(([p, x, z, f, o]) => [p, x - ex - 0.35, z - ez - 3.1, f, o]);
    const { m, T } = jumpMoves({
      entry: "glide", e: "out", ft: "l", rot: 1.5, takeoff: "takeoff", h: 0.5,
      entryS: ["Step forward", "Left forward outside edge", "Hold a strong back outside edge, then step forward onto the takeoff edge.", "Step up"],
      upS: ["Take off", "Left forward outside edge", "Free knee and arms drive up off the edge.", "Up"],
      airS: ["One and a half turns", "In the air", "Close onto the right side: one and a half turns.", "Tight"],
    });
    return chain("Axel from backward crossovers", [...pre, ...m], {
      times: [0, 0.12, 0.24, ...T.map((t) => 0.36 + t * 0.64)], turns: "jump", turnFrom: 0.36 + T[2] * 0.64,
      drills: [["Waltz jump from back crossovers", "High ones", "on"], ["Axel from a standstill", "First", "on"], ["Axel from back crossovers", "With your coach", "on"]] });
  })(),
});
