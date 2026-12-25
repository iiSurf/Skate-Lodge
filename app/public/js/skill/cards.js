/* Skill cards: fixed data we write, one per skill, with nothing from a skater in it (the owner approved the card,
   2026-12-01, design/skill-card.html). Every skater sees every card (the owner, 2026-12-23).
   `checked` is { by, on } once a coach has checked it; until then the card says that no coach has.

   keys:  [time 0..1, pose (see poses.js), x, z, facing (radians, 0 = travelling forward, π = backward), height]. The
          skater travels toward +z; the camera follows. Facing grows by 2π for each turn (one turn in a toe loop, three
          in a spin).
   steps: [from time, title, edge in use ("out", "in" or null), foot ("l", "r", "lr" or null), what's named at the top,
          the cue, the callout]. A step with an 8th item only changes the foot or edge within the step that starts at
          that time: it has no button of its own (chain() in cards-more.js makes these).
   path:  the tracing on the ice, in metres: [kind ("out", "in", "flat", "air", "pick"), points [x, z]].
   labels: [text, x, z] on the tracing from above.
   turns: "jump" or "spin" counts turns from `turnFrom`; null shows none. */

const π = Math.PI;
/* Points along a gentle curve from (x0, z0) to (x1, z1), bowed sideways by `bend` metres. */
const arc = (x0, z0, x1, z1, bend = 0, n = 10) =>
  Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x0 + (x1 - x0) * t + Math.sin(π * t) * bend, z0 + (z1 - z0) * t]; });
/* Small circles round (cx, cz): a spin's tracing. */
const circles = (cx, cz, r, turns, n = 48) =>
  Array.from({ length: n * turns + 1 }, (_, i) => { const a = (i / n) * 2 * π; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });

/* On a circle of radius r round (cx, cz), at angle a: "l" puts the center on the skater's left when travelling forward
   (on the right when travelling backward), "r" the other way. `on` gives the place; `face` the facing for forward
   travel (add π for backward); `ring` the tracing. */
const on = (cx, cz, r, a, side = "l") => [side === "l" ? cx - r * Math.cos(a) : cx + r * Math.cos(a), cz + r * Math.sin(a)];
const face = (a, side = "l") => (side === "l" ? a : -a);
const ring = (cx, cz, r, a0, a1, side = "l", n = 16) => Array.from({ length: n + 1 }, (_, i) => on(cx, cz, r, a0 + ((a1 - a0) * i) / n, side));
/* A key on a circle: [t, pose, x, z, facing, height, lean]. */
const kOn = (t, pose, c, a, { back = false, h = 0, lean = 0 } = {}) => [t, pose, ...on(c[0], c[1], c[2], a, c[3]), face(a, c[3]) + (back ? π : 0), h, lean];

const note = "Follow your own coach: this is a picture to learn from, not coaching.";

export const CARDS = {
  // ---------- jumps ----------
  "pre-free-skate.waltz-jump": {
    name: "Waltz jump",
    checked: null,
    turns: "jump", turnFrom: 0.32,
    // The air pose already lifts the skater: a small height on top, as in the combinations (bug hunt, 2026-12-04).
    keys: [[0, "glide", 0, -1.0, 0, 0], [0.32, "takeoff", 0, -0.2, 0, 0], [0.58, "air", 0, 0.42, π / 2, 0.05], [0.86, "land", 0, 1.0, π, 0], [1, "land", 0, 1.35, π, 0]],
    steps: [
      [0, "Glide in", "out", "l", "Left forward outside edge", "On a left forward outside edge, knee bent, arms back, eyes up.", "Knee bent"],
      [0.25, "Take off", "out", "l", "Left forward outside edge", "Swing the right leg and both arms forward and up. Jump straight up off the edge before turning.", "Arms up"],
      [0.45, "In the air", null, null, "In the air", "Legs open, arms out, eyes level. Half a turn, from forward to backward.", "Half a turn"],
      [0.84, "Land", "out", "r", "Right back outside edge", "Land on the right back outside edge, knee bent, left leg back, arms out.", "Knee bent"],
    ],
    path: [["out", arc(0.075, -2.6, 0.075, -0.2, 0.1)], ["air", [[0.075, -0.2], [-0.075, 1.0]]], ["out", arc(-0.075, 1.0, -0.075, 2.8, -0.12)]],
    labels: [["L forward outside", 0.3, -1.6], ["Take off", 0.3, -0.25], ["½ turn in the air", 0.3, 0.45], ["Land: R back outside", 0.3, 1.8]],
    mistakes: [
      ["Up first, then turn", "Jump straight up off the edge before the body turns. Turning early pulls you off the edge and short of the half turn.",
        ["Square, up first", { from: "takeoff", root: { y: 0.12 } }], ["Turned early", { from: "takeoff", torso: [0.1, 0.9, 0.15], head: [0, 0.7], root: { y: 0.05 } }]],
      ["Land on a bent knee", "A bent knee soaks up the landing and holds the edge. A straight knee bounces off it.",
        ["Knee bent, free leg back", { from: "land" }, "back"], ["Stiff knee", { from: "land", rth: [-0.05], rshn: [0.05], torso: [-0.05, 0], lth: [0.3] }, "back"]],
    ],
    drills: [["Off ice step up, hold it", "Two seconds on the left, arms forward", "off"], ["Two foot hop, half turn", "On the floor, land facing back", "off"], ["Forward outside edge glides", "Left foot, knee bent, 3 times each way", "on"], ["Waltz jump from a standstill", "At the boards, hand on the rail", "on"], ["Waltz jump from a glide", "The full skill", "on"]],
  },

  "free-skate-1.toe-loop": {
    name: "Toe loop",
    checked: null,
    turns: "jump", turnFrom: 0.38,
    keys: [[0, "backR", 0, -1.5, π, 0], [0.24, "toePickL", 0, -0.65, π - 0.3, 0], [0.38, "vault", 0, -0.25, π, 0.1], [0.5, "airIn", 0, 0.1, 2 * π, 0.42], [0.66, "airIn", 0, 0.45, 3 * π - 0.5, 0.28], [0.78, "land", 0, 0.72, 3 * π, 0], [1, "land", 0, 1.4, 3 * π, 0]],
    steps: [
      [0, "Glide back", "out", "r", "Right back outside edge", "Glide backward on a right back outside edge, knee bent, arms out.", "Knee bent"],
      [0.2, "Pick", "out", "r", "Right back outside edge, left toe pick in", "Reach the left leg straight back and put its toe pick in, behind and a little to the side.", "Pick straight back"],
      [0.36, "Take off", null, null, "Over the toe pick", "Vault up over the pick and pull the arms in.", "Up"],
      [0.44, "One turn in the air", null, null, "In the air", "Arms in, legs crossed, one full turn.", "Tight"],
      [0.78, "Land", "out", "r", "Right back outside edge", "Land on the right back outside edge, knee bent, left leg back, arms out.", "Knee bent"],
    ],
    path: [["out", arc(0.075, -2.6, 0.075, -0.25, -0.1)], ["pick", [[-0.25, -0.55]]], ["air", [[0.075, -0.25], [0.075, 0.72]]], ["out", arc(0.075, 0.72, 0.075, 2.6, 0.12)]],
    labels: [["R back outside", 0.3, -1.6], ["L toe pick in", -1.5, -0.75], ["1 turn in the air", 0.3, 0.25], ["Land: R back outside", 0.3, 1.7]],
    mistakes: [
      ["Pick straight back", "Reaching the toe pick across behind you swings you around on the ice instead of vaulting up.",
        ["Pick straight back", { from: "toePickL" }, "back"], ["Picked across", { from: "toePickL", lth: [0.6, 0, -0.45], torso: [0.32, 0.5] }, "back"]],
    ],
    drills: [["Off ice toe loop", "A full turn on the floor, landing on one foot", "off"], ["Right back outside edge glides", "Knee bent, held for a count of 4", "on"], ["Toe loop from a standstill", "Pick, vault, land on two feet first", "on"], ["Toe loop from back crossovers", "The full skill", "on"]],
  },

  "free-skate-2.salchow": {
    name: "Salchow",
    checked: null,
    turns: "jump", turnFrom: 0.44,
    keys: [[0, "lbiReady", 0, -1.6, π, 0], [0.3, "lbiReady", 0, -0.75, π + 0.4, 0], [0.44, "swingR", 0, -0.3, π + 1.1, 0.06], [0.56, "airIn", 0, 0.05, 2 * π + 0.4, 0.42], [0.7, "airIn", 0, 0.45, 3 * π - 0.5, 0.28], [0.8, "land", 0, 0.7, 3 * π, 0], [1, "land", 0, 1.4, 3 * π, 0]],
    steps: [
      [0, "Back inside edge", "in", "l", "Left back inside edge", "After a left forward outside three turn, glide on the left back inside edge, knee bent, right leg behind.", "Knee bent"],
      [0.34, "Swing and spring", "in", "l", "Left back inside edge", "Swing the right leg around to the front and spring up off the left.", "Swing"],
      [0.5, "One turn in the air", null, null, "In the air", "Arms in, legs crossed, one full turn.", "Tight"],
      [0.8, "Land", "out", "r", "Right back outside edge", "Land on the right back outside edge, knee bent, left leg back, arms out.", "Knee bent"],
    ],
    path: [["in", arc(0.45, -2.6, 0.075, -0.3, -0.25)], ["air", [[0.075, -0.3], [0.075, 0.7]]], ["out", arc(0.075, 0.7, 0.075, 2.6, 0.12)]],
    labels: [["L back inside", 0.6, -1.7], ["Take off", 0.3, -0.35], ["1 turn in the air", 0.3, 0.25], ["Land: R back outside", 0.3, 1.7]],
    mistakes: [
      ["Swing, don't kick", "The free leg sweeps around in a wide arc. Kicking it straight up throws you off the edge.",
        ["Swing round", { from: "swingR" }], ["Kicked up", { from: "swingR", rth: [-1.4, 0, -0.05], torso: [-0.15] }]],
    ],
    drills: [["Left forward outside three turns", "Check the back inside edge after the turn", "on"], ["Swing the free leg on a back inside edge", "Without jumping, 3 each time", "on"], ["Salchow on two feet", "Land on both feet first", "on"], ["Salchow", "The full skill", "on"]],
  },

  "free-skate-1.half-flip": {
    name: "Half flip",
    checked: null,
    turns: "jump", turnFrom: 0.42,
    // Lands on the right toe pick (toeL~), then steps onto the left, as the step says (bug hunt, 2026-12-04).
    keys: [[0, "lbiReady", 0, -1.6, π, 0], [0.26, "toePickL~", 0, -0.7, π, 0], [0.42, "vault", 0, -0.25, π + 0.4, 0.08], [0.56, "hop", 0, 0.12, π + π / 2 + 0.3, 0.32], [0.7, "toeL~", 0, 0.5, 2 * π, 0], [0.82, "glideL", 0, 0.85, 2 * π, 0], [1, "glideL", 0, 1.5, 2 * π, 0]],
    steps: [
      [0, "Back inside edge", "in", "l", "Left back inside edge", "Glide back on the left back inside edge, knee bent.", "Knee bent"],
      [0.22, "Pick", "in", "l", "Left back inside edge, right toe pick in", "Reach the right leg straight back and put its toe pick in.", "Pick"],
      [0.42, "Half a turn", null, null, "In the air", "Spring up over the pick and turn half a turn, to face forward.", "Half a turn"],
      [0.68, "Land and step", null, "r", "Right toe pick, then the left foot", "Land on the right toe pick and step forward onto the left foot.", "Step forward"],
    ],
    path: [["in", arc(0.4, -2.6, 0.075, -0.25, -0.2)], ["pick", [[-0.2, -0.65]]], ["air", [[0.075, -0.25], [-0.075, 0.5]]], ["pick", [[-0.075, 0.5]]], ["flat", arc(0.075, 0.85, 0.075, 2.6, 0)]],
    labels: [["L back inside", 0.55, -1.7], ["R toe pick in", -1.5, -0.8], ["½ turn", 0.3, 0.1], ["Land on the pick, step forward", 0.3, 1.3]],
    drills: [["Off ice half flip", "Pick, half a turn, step forward", "off"], ["Left back inside edges", "Knee bent, count of 4", "on"], ["Half flip from a standstill", "At the boards", "on"], ["Half flip", "The full skill", "on"]],
  },

  "basic-1.two-foot-hop": {
    name: "Two foot hop",
    checked: null,
    turns: null,
    keys: [[0, "twoFoot", 0, 0, 0, 0], [0.3, "crouch", 0, 0, 0, 0], [0.45, "hop", 0, 0.05, 0, 0.25], [0.6, "crouch", 0, 0.1, 0, 0], [1, "twoFoot", 0, 0.1, 0, 0]],
    steps: [
      [0, "Stand", null, "lr", "Both blades flat", "Stand with your feet together, knees soft, arms out in front.", "Ready"],
      [0.25, "Bend", null, "lr", "Both blades flat", "Bend both knees and swing the arms back.", "Bend"],
      [0.4, "Hop", null, null, "In the air", "Spring straight up off both feet, arms up.", "Up"],
      [0.56, "Land", null, "lr", "Both blades flat", "Land on both feet with knees bent, then stand up.", "Soft knees"],
    ],
    path: [["flat", [[0.075, -0.2], [0.075, 0.25]]], ["flat", [[-0.075, -0.2], [-0.075, 0.25]]]],
    labels: [["Take off and land in the same place", -1.4, 1.0]],
    drills: [["Hops on the floor", "5 in a row, landing softly", "off"], ["Two foot hop at the boards", "Holding the rail", "on"], ["Two foot hop", "In the open", "on"]],
  },

  // ---------- spins ----------
  "pre-free-skate.one-foot-upright-spin": {
    name: "One foot upright spin",
    checked: null,
    turns: "spin", turnFrom: 0.3,
    // Exits backward on the right, left leg back, as the step says; it went out forward on the left (bug hunt, 2026-12-04).
    keys: [[0, "spinEntry", -0.7, -1.6, 0.2, 0], [0.18, "spinEntry", -0.2, -0.4, 1.4, 0], [0.3, "spin", 0, 0, 2.6, 0], [0.88, "spin", 0, 0, 2.6 + 2 * π * 3, 0], [1, "land", 0.2, 0.5, 2.6 + 2 * π * 3 + 0.4, 0]],
    steps: [
      [0, "Enter", "out", "l", "Left forward outside edge", "Skate into the spin on a deep left forward outside edge, knee bent, arms open.", "Knee bent"],
      [0.28, "Spin", "in", "l", "Left back inside edge, near the front of the blade", "Rise up tall, cross the right foot in front of the left shin, pull the arms in. 3 turns or more.", "Tall and tight"],
      [0.88, "Exit", "out", "r", "Right back outside edge", "Step out onto the right back outside edge, left leg back, arms out.", "Check"],
    ],
    path: [["out", arc(-1.4, -2.6, 0, 0, -0.3)], ["in", circles(0.06, 0, 0.06, 3)], ["out", arc(0.06, 0.06, 0.6, 1.8, 0.2)]],
    labels: [["L forward outside", -2.2, -1.6], ["Spin: small circles", 0.25, -0.35], ["Exit: R back outside", 0.4, 1.5]],
    mistakes: [
      ["Pull in tight", "Arms and the free foot close to the body make the spin fast and centered. Wide arms slow it and it travels.",
        ["Arms in, tall", { from: "spin" }, "front"], ["Arms wide, leaning", { from: "spin", lua: [-0.2, 0, 1.3], rua: [-0.2, 0, -1.3], lfa: [-0.1], rfa: [-0.1], torso: [0.3] }, "front"]],
    ],
    drills: [["Two foot spin", "3 turns, arms in", "on"], ["Off ice spinner or a sock on the floor", "Free foot at the shin", "off"], ["One foot spin, 2 turns", "From a standstill", "on"], ["One foot upright spin", "3 turns or more", "on"]],
  },

  // ---------- turns and steps ----------
  "pre-free-skate.fi-open-mohawk": {
    name: "Forward inside open mohawk",
    checked: null,
    turns: null,
    keys: [[0, "glideL", 0, -1.4, 0, 0], [0.32, "mohawkReady", -0.05, -0.45, 0.35, 0], [0.5, "backR", -0.12, 0.0, π, 0], [1, "backR", -0.35, 1.3, π + 0.25, 0]],
    steps: [
      [0, "Forward inside edge", "in", "l", "Left forward inside edge", "Glide on the left forward inside edge, knee bent, arms out.", "Knee bent"],
      [0.28, "Heel to instep", "in", "l", "Left forward inside edge", "Open the hips and bring the right heel in to the left instep.", "Open the hips"],
      [0.5, "Step back", "in", "r", "Right back inside edge", "Step onto the right back inside edge, left leg in front, and glide.", "Glide"],
    ],
    path: [["in", arc(0.3, -2.4, 0.0, -0.1, -0.15)], ["in", arc(-0.05, 0.0, -0.4, 2.2, -0.15)]],
    labels: [["L forward inside", 0.45, -1.6], ["Step: heel to instep", 0.25, -0.15], ["R back inside", -1.6, 1.4]],
    drills: [["Turnout stance at the boards", "Heels together, toes out", "on"], ["Mohawk from a standstill", "Holding the boards", "on"], ["Mohawk", "Both ways", "on"]],
  },

  "free-skate-1.bo-three-turns": {
    name: "Backward outside three turn",
    checked: null,
    turns: null,
    keys: [[0, "backR", 0.3, -1.4, π, 0], [0.38, "backR", 0, -0.2, π + 0.35, 0], [0.5, "glideL~", -0.05, 0.1, 2 * π, 0.02], [1, "glideL~", 0.3, 1.4, 2 * π - 0.2, 0]],
    steps: [
      [0, "Back outside edge", "out", "r", "Right back outside edge", "Glide back on the right back outside edge, free leg in front, shoulders checked.", "Check"],
      [0.34, "Turn", "out", "r", "Turning on the right foot", "Rotate the shoulders, rise, and turn on the front part of the blade.", "Rise and turn"],
      [0.5, "Forward inside edge", "in", "r", "Right forward inside edge", "Come out on the right forward inside edge, knee bent, arms checked.", "Check"],
    ],
    path: [["out", arc(0.6, -2.4, 0.0, 0.0, -0.25)], ["in", arc(0.0, 0.0, 0.6, 2.3, -0.25)]],
    labels: [["R back outside", 0.75, -1.6], ["Turn", -0.6, 0.0], ["R forward inside", 0.75, 1.6]],
    drills: [["Off ice three turns", "On one foot, shoulders first", "off"], ["Back outside edges", "Count of 4, checked", "on"], ["Back outside three turn at the boards", "Holding the rail", "on"], ["Back outside three turns", "Right and left", "on"]],
  },

  // ---------- edges, glides and stroking ----------
  "free-skate-2.spiral-variation": {
    name: "Forward spiral",
    checked: null,
    turns: null,
    keys: [[0, "glideL", 0, -1.6, 0, 0], [0.3, "spiral", 0.05, -0.5, -0.05, 0], [0.82, "spiral", 0.3, 1.0, -0.2, 0], [1, "glideL", 0.4, 1.5, -0.25, 0]],
    steps: [
      [0, "Glide in", "out", "l", "Left forward outside edge", "Glide on the left forward outside edge, arms out.", "Edge"],
      [0.28, "Spiral", "out", "l", "Left forward outside edge", "Lift the right leg behind, higher than the hip, chest up and forward, arms wide. Hold for a count of 3.", "Free leg high"],
      [0.82, "Come up", "out", "l", "Left forward outside edge", "Lower the free leg and come up tall, still on the edge.", "Up tall"],
    ],
    path: [["out", arc(0.0, -2.6, 0.5, 2.4, -0.5, 14)]],
    labels: [["L forward outside", 0.5, -1.4], ["Hold the spiral", 0.6, 0.6]],
    mistakes: [
      ["Free leg above the hip", "The spiral is the free leg lifted higher than the hip with the chest up. A low leg is an arabesque glide, not yet a spiral.",
        ["Leg above the hip", { from: "spiral" }], ["Leg low", { from: "spiral", rth: [0.7, 0, -0.06], torso: [0.6] }]],
    ],
    drills: [["Off ice arabesque at a counter", "Hold 10 seconds each leg", "off"], ["Forward glides with the free leg back", "Count of 3", "on"], ["Spiral at the boards", "Holding the rail", "on"], ["Forward spiral", "Count of 3", "on"]],
  },

  "basic-3.fwd-stroking": {
    name: "Forward stroking",
    checked: null,
    turns: null,
    keys: [[0, "pushL", 0.05, -1.6, 0.15, 0], [0.25, "glideL", 0.1, -0.8, 0.1, 0], [0.5, "pushL~", -0.05, 0, -0.15, 0], [0.75, "glideL~", -0.1, 0.8, -0.1, 0], [1, "pushL", 0.05, 1.6, 0.15, 0]],
    steps: [
      [0, "Push", "in", "r", "Pushing from the right inside edge", "Bend the left knee and push the right foot out to the side from its inside edge, not the toe pick.", "Push to the side"],
      [0.25, "Glide", "out", "l", "Left forward outside edge", "Bring the right foot back beside the left and glide.", "Knee bent"],
      [0.5, "Push", "in", "l", "Pushing from the left inside edge", "Now bend the right knee and push with the left.", "Push to the side"],
      [0.75, "Glide", "out", "r", "Right forward outside edge", "Bring the left foot back and glide on the right.", "Knee bent"],
    ],
    path: [["out", arc(0.12, -2.4, 0.12, -0.35, -0.12)], ["in", [[-0.15, -1.6], [-0.5, -1.05]]], ["out", arc(-0.12, -0.6, -0.12, 1.25, 0.12)], ["in", [[0.15, 0], [0.5, 0.55]]], ["out", arc(0.12, 1.0, 0.12, 2.6, -0.12)]],
    labels: [["L glide", 0.4, -1.4], ["R push", -1.4, -1.3], ["R glide", -1.2, 0.3], ["L push", 0.6, 0.2]],
    mistakes: [
      ["Push from the side, not the toe", "The push comes from the whole inside edge out to the side. Pushing off the toe pick scrapes and trips.",
        ["Side push, inside edge", { from: "pushL" }], ["Toe push", { from: "pushL", rth: [0.9, 0, -0.05], rft: [1.0] }]],
    ],
    drills: [["Off ice: bend and push", "Slide a foot out to the side on a towel", "off"], ["Half swizzle pumps", "On a straight line", "on"], ["Forward stroking", "Across the rink and back", "on"]],
  },

  "basic-2.fwd-one-foot-glides": {
    name: "Forward one foot glide",
    checked: null,
    turns: null,
    keys: [[0, "twoFoot", 0, -1.3, 0, 0], [0.25, "glideL", 0, -0.6, 0, 0], [1, "glideL", 0, 1.6, 0, 0]],
    steps: [
      [0, "Glide on two feet", null, "lr", "Both blades flat", "Push off and glide on both feet, knees soft.", "Knees soft"],
      [0.22, "Lift the right foot", null, "l", "Left blade flat", "Shift your weight over the left foot and lift the right just off the ice beside it. Hold for a count of 3.", "Balance"],
    ],
    path: [["flat", [[0.075, -2.4], [0.075, 2.6]]], ["flat", [[-0.075, -2.4], [-0.075, -0.6]]]],
    labels: [["Two feet", -1.4, -1.6], ["Left foot only", 0.3, 1.0]],
    drills: [["Stand on one foot", "10 seconds each, off the ice", "off"], ["Glide, lift a foot for 1 second", "Then for 3", "on"], ["One foot glides", "Right and left", "on"]],
  },

  "basic-1.two-foot-glide": {
    name: "Forward two foot glide",
    checked: null,
    turns: null,
    keys: [[0, "twoFoot", 0, -1.4, 0, 0], [1, "twoFoot", 0, 1.4, 0, 0]],
    steps: [
      [0, "Glide", null, "lr", "Both blades flat", "Feet under your hips, knees softly bent, arms out in front, eyes up. Let the glide carry you.", "Eyes up"],
    ],
    path: [["flat", [[0.075, -2.6], [0.075, 2.6]]], ["flat", [[-0.075, -2.6], [-0.075, 2.6]]]],
    labels: [["Both feet, both blades flat", 0.3, 0.2]],
    mistakes: [
      ["Knees soft, eyes up", "Soft knees and eyes up keep your weight over the middle of the blades. Stiff legs and looking down tip you forward.",
        ["Knees soft, eyes up", { from: "twoFoot" }], ["Stiff, looking down", { from: "twoFoot", lshn: [0.02], rshn: [0.02], lth: [0, 0, 0.03], rth: [0, 0, -0.03], head: [0.7], torso: [0.35] }]],
    ],
    drills: [["March in place", "On the ice, at the boards", "on"], ["March, then glide", "Glide for a count of 3", "on"], ["Two foot glide", "As long as your height, then longer", "on"]],
  },

  "basic-1.dip": {
    name: "Dip",
    checked: null,
    turns: null,
    keys: [[0, "twoFoot", 0, -1.4, 0, 0], [0.35, "dip", 0, -0.2, 0, 0], [0.7, "dip", 0, 0.8, 0, 0], [1, "twoFoot", 0, 1.5, 0, 0]],
    steps: [
      [0, "Glide", null, "lr", "Both blades flat", "Glide forward on both feet, knees soft.", "Glide"],
      [0.3, "Dip", null, "lr", "Both blades flat", "Bend both knees as far as you can, back straight, arms reaching forward. Hold it.", "Low, back straight"],
      [0.72, "Stand up", null, "lr", "Both blades flat", "Come back up and keep gliding.", "Up"],
    ],
    path: [["flat", [[0.075, -2.6], [0.075, 2.6]]], ["flat", [[-0.075, -2.6], [-0.075, 2.6]]]],
    labels: [["Glide", 0.3, -1.6], ["Dip and hold", 0.3, 0.3], ["Up", 0.3, 1.6]],
    drills: [["Squats", "10, arms forward", "off"], ["Dip at the boards", "Holding the rail", "on"], ["Dip", "Gliding, hold for a count of 3", "on"]],
  },
  // ---------- more, 2026-12-01 ----------
  "basic-4.fwd-crossovers": (() => {
    const c = [4, 0, 4, "l"];
    return {
      name: "Forward crossovers",
      checked: null,
      turns: null,
      keys: [kOn(0, "glideL", c, -0.75, { lean: 0.18 }), kOn(0.2, "xoverL", c, -0.4, { lean: 0.22 }), kOn(0.42, "xoverPush", c, -0.05, { lean: 0.22 }),
        kOn(0.62, "glideL", c, 0.28, { lean: 0.18 }), kOn(0.8, "xoverL", c, 0.55, { lean: 0.22 }), kOn(1, "xoverPush", c, 0.85, { lean: 0.22 })],
      steps: [
        [0, "Glide on the inside foot", "out", "l", "Left forward outside edge", "Counterclockwise: glide on the left forward outside edge, leaning into the circle, right arm forward, left arm back.", "Lean in"],
        [0.14, "Cross over", "in", "r", "Right forward inside edge", "Lift the right foot, pass it over in front of the left toe and set it down on its inside edge.", "Over the toe"],
        [0.36, "Push under", "out", "l", "Left outside edge, pushing under", "Push the left foot out from under you to the right, from its outside edge.", "Push under"],
        [0.58, "Step back in", "out", "l", "Left forward outside edge", "Bring the left foot back in front and step onto its outside edge. Repeat around the circle.", "Lean in"],
      ],
      path: [["out", ring(4, 0, 4, -0.8, 0.95, "l", 24)], ["in", ring(4, 0, 3.86, -0.4, 0.02, "l", 6)], ["in", ring(4, 0, 3.86, 0.55, 0.95, "l", 6)]],
      labels: [["L forward outside", 0.6, -2.6], ["R crosses over", 1.3, -1.4], ["L pushes under", -0.4, 0.4], ["← Center of the circle", 2.2, 0.6]],
      mistakes: [
        ["Over the toe, not the heel", "The right foot passes over in front of the left toe and lands close beside it. Stepping wide or around the heel breaks the circle.",
          ["Close, over the toe", { from: "xoverL" }, "front"], ["Stepped wide", { from: "xoverL", rth: [-0.45, 0, -0.15] }, "front"]],
      ],
      drills: [["Off ice crossovers", "Sideways along a line, both ways", "off"], ["Half swizzle pumps on a circle", "Counterclockwise and clockwise", "on"], ["Crossovers at the boards", "Step over, slowly", "on"], ["Forward crossovers", "Both ways around a circle", "on"]],
    };
  })(),

  "pre-free-skate.bkwd-xovers-bo-glide": (() => {
    const c = [4, 0, 4, "l"];
    return {
      name: "Backward crossovers to a back outside edge",
      checked: null,
      turns: null,
      keys: [kOn(0, "backR", c, -0.75, { back: true, lean: -0.15 }), kOn(0.18, "xoverL~", c, -0.45, { back: true, lean: -0.2 }), kOn(0.36, "xoverPush~", c, -0.15, { back: true, lean: -0.2 }),
        kOn(0.52, "backR", c, 0.12, { back: true, lean: -0.15 }), kOn(0.66, "xoverL~", c, 0.35, { back: true, lean: -0.2 }), kOn(0.8, "land", c, 0.6, { back: true, lean: -0.15 }), kOn(1, "land", c, 0.95, { back: true, lean: -0.12 })],
      steps: [
        [0, "Glide back", "out", "r", "Right back outside edge", "Clockwise, travelling backward: glide on the right back outside edge, looking into the circle.", "Look in"],
        [0.13, "Cross in front", "in", "l", "Left back inside edge", "Pass the left foot in front of the right and set it down on its inside edge.", "Cross in front"],
        [0.3, "Push under", "out", "r", "Right outside edge, pushing under", "Push the right foot out from under you, from its outside edge.", "Push under"],
        [0.76, "Back outside glide", "out", "r", "Right back outside edge", "After the last crossover, step onto the right back outside edge and hold it: knee bent, left leg back, arms out.", "Hold it"],
      ],
      path: [["out", ring(4, 0, 4, -0.8, 0.98, "l", 24)], ["in", ring(4, 0, 4.14, -0.45, -0.1, "l", 6)], ["in", ring(4, 0, 4.14, 0.35, 0.55, "l", 4)]],
      labels: [["R back outside", 0.6, -2.6], ["L crosses in front", -0.9, -1.4], ["Glide: R back outside", 1.6, 2.2], ["← Center of the circle", 2.2, 0.6]],
      drills: [["Backward half swizzle pumps", "On a circle, both ways", "on"], ["Back crossovers at the boards", "Step in front, slowly", "on"], ["Back crossovers, then hold the edge", "Count of 3", "on"]],
    };
  })(),

  "basic-4.fo-edge": (() => {
    const c = [3, 0, 3, "l"];
    return {
      name: "Forward outside edge",
      checked: null,
      turns: null,
      keys: [[0, "pushL", ...on(3, 0, 3, -1.05), face(-1.05), 0, 0.05], kOn(0.2, "glideL", c, -0.7, { lean: 0.2 }), kOn(1, "glideL", c, 1.1, { lean: 0.2 })],
      steps: [
        [0, "Push", "in", "r", "Pushing from the right inside edge", "Push from the right foot onto the left, stepping onto the edge, not the flat.", "Step on the edge"],
        [0.18, "Hold the edge", "out", "l", "Left forward outside edge", "Lean into the circle from the ankle up, knee bent, right leg behind, arms out. Hold it for half a circle.", "Lean in"],
      ],
      path: [["out", ring(3, 0, 3, -0.75, 1.15, "l", 20)]],
      labels: [["L forward outside", 0.4, -1.6], ["Half a circle", 0.9, 1.6], ["← Center", 2.0, 0.2]],
      mistakes: [
        ["Lean from the ankle", "The whole body leans in as one line. Bending at the waist leaves the blade on its flat.",
          ["One line", { from: "glideL" }, "front"], ["Bent at the waist", { from: "glideL", torso: [0.15, 0, 0.35], head: [0, 0, -0.2] }, "front"]],
      ],
      drills: [["Off ice: stand on one foot, lean", "Hold a lean for 5 seconds", "off"], ["Outside edges on a circle", "Half a circle, both feet", "on"], ["Forward outside edges", "Right and left", "on"]],
    };
  })(),

  "basic-4.two-foot-spin": {
    name: "Two foot spin",
    checked: null,
    turns: "spin", turnFrom: 0.22,
    keys: [[0, "twoFoot", 0, 0, 0, 0], [0.2, "glideL", 0, 0, -0.6, 0], [0.3, "twoFootSpin", 0, 0, 0.3, 0], [0.9, "twoFootSpin", 0, 0, 0.3 + 2 * π * 2, 0], [1, "twoFoot", 0, 0, 0.3 + 2 * π * 2 + 0.3, 0]],
    steps: [
      [0, "Stand", null, "lr", "Both blades flat", "Feet a little apart, knees soft. Wind up: right arm forward, left arm back.", "Wind up"],
      [0.28, "Spin", null, "lr", "Both feet, on the front of the blades", "Unwind to the left, pulling the arms in. Turn on the front of both blades, tall and centered.", "Arms in"],
      [0.9, "Stop", null, "lr", "Both blades flat", "Open the arms and press on the blades to stop.", "Open"],
    ],
    path: [["flat", circles(0.075, 0, 0.075, 2)], ["flat", circles(-0.075, 0, 0.075, 2)]],
    labels: [["Spin in one place", 0.3, 0.6]],
    drills: [["Turn in place on the floor", "Arms in, both ways", "off"], ["Two foot turns at the boards", "Half a turn", "on"], ["Two foot spin", "Two turns, then more", "on"]],
  },

  "free-skate-2.half-lutz": {
    name: "Half Lutz",
    checked: null,
    turns: "jump", turnFrom: 0.42,
    // Glides in with the right leg reaching back off the ice, picks, and lands on the right toe pick (bug hunt, 2026-12-04).
    keys: [[0, "reachL~", 0, -1.6, π, 0, 0.12], [0.26, "toePickL~", 0, -0.7, π, 0, 0.1], [0.42, "vault", 0, -0.25, π + 0.4, 0.08], [0.56, "hop", 0, 0.12, π + π / 2 + 0.3, 0.32], [0.7, "toeL~", 0, 0.5, 2 * π, 0], [0.82, "glideL", 0, 0.85, 2 * π, 0], [1, "glideL", 0, 1.5, 2 * π, 0]],
    steps: [
      [0, "Back outside edge", "out", "l", "Left back outside edge", "Glide back on the left back outside edge, knee bent, right leg reaching back.", "Stay outside"],
      [0.22, "Pick", "out", "l", "Left back outside edge, right toe pick in", "Put the right toe pick in straight behind, still on the outside edge.", "Pick"],
      [0.42, "Half a turn", null, null, "In the air", "Spring up over the pick and turn half a turn, to face forward.", "Half a turn"],
      [0.68, "Land and step", null, "r", "Right toe pick, then the left foot", "Land on the right toe pick and step forward onto the left foot.", "Step forward"],
    ],
    path: [["out", arc(-0.4, -2.6, 0.075, -0.25, 0.2)], ["pick", [[-0.2, -0.65]]], ["air", [[0.075, -0.25], [-0.075, 0.5]]], ["pick", [[-0.075, 0.5]]], ["flat", arc(0.075, 0.85, 0.075, 2.6, 0)]],
    labels: [["L back outside", -1.7, -1.7], ["R toe pick in", -1.5, -0.8], ["½ turn", 0.3, 0.1], ["Land on the pick, step forward", 0.3, 1.3]],
    drills: [["Left back outside edges", "Knee bent, count of 4", "on"], ["Half Lutz from a standstill", "At the boards", "on"], ["Half Lutz", "The full skill", "on"]],
  },

  "free-skate-3.loop-jump": {
    name: "Loop jump",
    checked: null,
    turns: "jump", turnFrom: 0.36,
    keys: [[0, "backR", 0, -1.6, π, 0], [0.3, "loopReady", 0, -0.5, π + 0.25, 0], [0.48, "airIn", 0, -0.05, 2 * π, 0.42], [0.64, "airIn", 0, 0.4, 3 * π - 0.5, 0.28], [0.78, "land", 0, 0.72, 3 * π, 0], [1, "land", 0, 1.4, 3 * π, 0]],
    steps: [
      [0, "Back outside edge", "out", "r", "Right back outside edge", "Glide on the right back outside edge.", "Edge"],
      [0.2, "Sit", "out", "r", "Right back outside edge", "Sit on the edge: knee bent, left leg crossed in front, shoulders still.", "Sit"],
      [0.4, "One turn in the air", null, null, "In the air", "Spring up off the same edge, arms in, legs crossed, one full turn. No toe pick.", "Up and tight"],
      [0.78, "Land", "out", "r", "Right back outside edge", "Land on the right back outside edge, knee bent, left leg back, arms out.", "Knee bent"],
    ],
    path: [["out", arc(0.075, -2.6, 0.075, -0.15, -0.15)], ["air", [[0.075, -0.15], [0.075, 0.72]]], ["out", arc(0.075, 0.72, 0.075, 2.6, 0.12)]],
    labels: [["R back outside", 0.3, -1.6], ["Take off: same edge", 0.3, -0.35], ["1 turn in the air", 0.3, 0.3], ["Land: R back outside", 0.3, 1.7]],
    mistakes: [
      ["Spring from a bent knee", "The loop takes off from a deep, bent knee with the free leg crossed in front. Standing up first leaves no spring.",
        ["Sitting, leg crossed", { from: "loopReady" }, "back"], ["Stood up early", { from: "loopReady", root: { y: -0.02 }, rth: [-0.1], rshn: [0.2], rft: [0], lth: [-0.2, 0, 0.1] }, "back"]],
    ],
    drills: [["Off ice loop", "Sit, jump, one turn, land on the right", "off"], ["Right back outside edges", "Free leg crossed in front", "on"], ["Loop from a standstill", "At the boards", "on"], ["Loop jump", "The full skill", "on"]],
  },

  // ---------- spins and turns ----------
  "free-skate-2.beginning-backspin": {
    name: "Beginning backspin",
    checked: null,
    turns: "spin", turnFrom: 0.2,
    // The exit turns on to face back, so it glides out backward as the step says (bug hunt, 2026-12-04).
    keys: [[0, "twoFoot", 0, 0, 0, 0], [0.18, "twoFootSpin", 0, 0, 0.4, 0], [0.32, "spin~", 0, 0, 0.4 + 2 * π * 0.6, 0], [0.86, "spin~", 0, 0, 0.4 + 2 * π * 2, 0], [1, "land", 0, 0.4, π + 2 * π * 2, 0]],
    steps: [
      [0, "Two foot spin", null, "lr", "Both feet", "Start a two foot spin, arms in.", "Arms in"],
      [0.24, "Onto the right foot", "out", "r", "Right back outside edge", "Shift your weight to the right foot and lift the left, crossing it in front at the shin. Spin on the right back outside edge.", "Weight right"],
      [0.86, "Exit", "out", "r", "Right back outside edge", "Open the arms and stretch the left leg back. Glide out on the right back outside edge.", "Check"],
    ],
    path: [["flat", circles(0.075, 0, 0.075, 1)], ["out", circles(0.06, 0, 0.06, 2)], ["out", arc(0.06, 0.06, 0.2, 1.4, 0.15)]],
    labels: [["Spin on the right foot", 0.3, -0.4], ["Exit: R back outside", 0.4, 1.2]],
    drills: [["Two foot spin", "4 to 6 turns", "on"], ["Off ice: balance on the right", "Left foot crossed at the shin", "off"], ["Backspin from a two foot spin", "1 to 2 turns", "on"]],
  },

  "basic-5.fo-three-turn": (() => {
    const c = [2.5, 0, 2.5, "l"];
    return {
      name: "Forward outside three turn",
      checked: null,
      turns: null,
      keys: [kOn(0, "glideL", c, -0.9, { lean: 0.15 }), kOn(0.38, "glideL", c, -0.15, { lean: 0.15, h: 0.02 }), kOn(0.5, "backR~", c, 0.05, { back: true, lean: -0.12 }), kOn(1, "backR~", c, 0.85, { back: true, lean: -0.12 })],
      steps: [
        [0, "Forward outside edge", "out", "l", "Left forward outside edge", "Glide on the left forward outside edge, knee bent, right leg behind, arms checked.", "Check"],
        [0.32, "Turn", "out", "l", "Turning on the left foot", "Turn the shoulders into the circle, rise, and turn on the front part of the blade.", "Rise and turn"],
        [0.48, "Back inside edge", "in", "l", "Left back inside edge", "Come out on the left back inside edge, knee bent, free leg in front, checked.", "Check"],
      ],
      path: [["out", ring(2.5, 0, 2.5, -1.0, -0.05, "l", 12)], ["in", ring(2.5, 0, 2.5, -0.05, 0.9, "l", 12)]],
      labels: [["L forward outside", -0.2, -1.9], ["Turn: the 3", -0.8, 0.0], ["L back inside", 0.4, 1.9]],
      drills: [["Off ice three turns", "On one foot, shoulders first", "off"], ["Forward outside edges", "Count of 4, checked", "on"], ["Three turn at the boards", "Holding the rail", "on"], ["Forward outside three turns", "Right and left", "on"]],
    };
  })(),

  "pre-free-skate.bkwd-inside-pivots": {
    name: "Backward inside pivot",
    checked: null,
    turns: null,
    keys: Array.from({ length: 7 }, (_, i) => {
      const a = (i / 6) * 2 * π * 1.25;
      return [i / 6, "pivot", Math.cos(a) * 0.5, Math.sin(a) * 0.5, π - a, 0];
    }),
    steps: [
      [0, "Set the pick", "in", "r", "Right back inside edge", "Put the left toe pick into the ice, leg stretched out to the side. Bend the right knee deep.", "Pick in"],
      [0.25, "Skate around", "in", "r", "Right back inside edge, left toe pick in", "Skate backward around the pick on the right back inside edge. The pick stays in one spot.", "Pick still"],
    ],
    path: [["in", circles(0, 0, 0.5, 1)], ["pick", [[0, 0]]]],
    labels: [["L toe pick stays here", 0.3, 0.15], ["R back inside, round it", 0.8, -0.8]],
    mistakes: [
      ["Bend the skating knee", "A deep bend on the right knee keeps the circle round and the pick still. A straight knee drags the pick.",
        ["Deep bend", { from: "pivot" }, "front"], ["Straight knee", { from: "pivot", root: { y: -0.04 }, rth: [-0.1], rshn: [0.2], rft: [0], torso: [0.1] }, "front"]],
    ],
    drills: [["Off ice: lunge to the side", "Hold 5 seconds", "off"], ["Pivot at the boards", "Half a circle", "on"], ["Backward inside pivots", "Both ways", "on"]],
  },

  // ---------- glides, hops and stops ----------
  "basic-6.shoot-the-duck": {
    name: "Shoot the duck",
    checked: null,
    turns: null,
    keys: [[0, "twoFoot", 0, -1.6, 0, 0], [0.25, "dip", 0, -0.6, 0, 0], [0.42, "shootDuck", 0, 0.1, 0, 0], [0.78, "shootDuck", 0, 1.2, 0, 0], [1, "dip", 0, 1.6, 0, 0]],
    steps: [
      [0, "Glide", null, "lr", "Both blades flat", "Glide forward on both feet.", "Glide"],
      [0.22, "Go down", null, "lr", "Both blades flat", "Bend both knees into a dip.", "Down"],
      [0.38, "Shoot the leg", null, "l", "Left blade flat", "Stretch the right leg out in front, low over the ice, arms forward, and glide on the left.", "Leg straight"],
    ],
    path: [["flat", [[0.075, -2.6], [0.075, 2.4]]], ["flat", [[-0.075, -2.6], [-0.075, 0.1]]]],
    labels: [["Dip", -1.2, -0.6], ["On the left, right leg out", 0.3, 1.0]],
    drills: [["Squats on one leg at a counter", "Hold on, 5 each", "off"], ["Dips", "Hold for a count of 3", "on"], ["Shoot the duck at the boards", "Holding the rail", "on"], ["Shoot the duck", "Gliding", "on"]],
  },

  "basic-6.bunny-hop": {
    name: "Bunny hop",
    checked: null,
    turns: null,
    keys: [[0, "glideL~", 0, -1.6, 0, 0], [0.28, "takeoff~", 0, -0.6, 0, 0], [0.42, "bunnyAir", 0, -0.15, 0, 0.22], [0.56, "toeL", 0, 0.3, 0, 0], [0.7, "glideL~", 0, 0.75, 0, 0], [1, "glideL~", 0, 1.6, 0, 0]],
    steps: [
      [0, "Glide", null, "r", "Right blade flat", "Glide forward on the right foot.", "Glide"],
      [0.24, "Swing and hop", null, "r", "Right blade flat", "Swing the left leg forward and spring up off the right.", "Swing"],
      [0.4, "In the air", null, null, "In the air", "Legs apart, arms forward.", "Up"],
      [0.54, "Toe and step", null, "l", "Left toe pick, then the right foot", "Touch down on the left toe pick, then step forward onto the right foot and glide.", "Toe, step"],
    ],
    path: [["flat", [[-0.075, -2.6], [-0.075, -0.5]]], ["air", [[-0.075, -0.5], [0.075, 0.3]]], ["pick", [[0.075, 0.3]]], ["flat", [[-0.075, 0.75], [-0.075, 2.6]]]],
    labels: [["R glide", 0.3, -1.6], ["Hop", 0.3, -0.15], ["L toe", 0.4, 0.3], ["Step onto R", 0.3, 1.4]],
    drills: [["Off ice bunny hops", "Along a line", "off"], ["One foot glides", "Right and left", "on"], ["Bunny hop", "Two in a row", "on"]],
  },

  "basic-5.hockey-stop": {
    name: "Hockey stop",
    checked: null,
    turns: null,
    keys: [[0, "twoFoot", 0, -1.6, 0, 0], [0.36, "twoFoot", 0, -0.15, 0, 0, 0], [0.46, "hockey", 0, 0.2, π / 2, 0, 0.2], [0.8, "hockey", 0, 0.6, π / 2, 0, 0.2], [1, "twoFoot", 0, 0.62, π / 2, 0, 0]],
    steps: [
      [0, "Glide", null, "lr", "Both blades flat", "Glide forward on both feet, knees soft.", "Glide"],
      [0.45, "Turn and skid", null, "lr", "Both blades, turned across", "Turn the hips and both feet sideways together. Bend the knees and skid on the blades, leaning back from the skid.", "Knees bent"],
      [0.85, "Stop", null, "lr", "Both blades flat", "Stand up once you have stopped.", "Stop"],
    ],
    path: [["flat", [[0.075, -2.6], [0.075, 0.0]]], ["flat", [[-0.075, -2.6], [-0.075, 0.0]]], ["flat", [[0.12, 0.05], [0.12, 0.6]]], ["flat", [[-0.12, 0.05], [-0.12, 0.6]]]],
    labels: [["Glide", 0.3, -1.6], ["Skid: both feet turned across", 0.4, 0.35]],
    drills: [["Snowplow stops", "Both feet", "on"], ["Two foot turns", "Hips first", "on"], ["Hockey stop, slow", "Both directions", "on"], ["Hockey stop", "From a faster glide", "on"]],
  },
};

import { MORE } from "./cards-more.js";
import { FREE, SAME } from "./cards-free.js";
import { programCards } from "./cards-programs.js";
import { togetherCards } from "./cards-together.js";
import { PROGRAM_SAME } from "./cards-same.js";
Object.assign(CARDS, MORE, FREE);
for (const [id, same] of Object.entries(SAME)) CARDS[id] = CARDS[same];
/* The other programs in the record book (the owner, 2026-12-24): their own cards, then the ones they share. */
Object.assign(CARDS, programCards(CARDS));
Object.assign(CARDS, togetherCards(CARDS));
for (const [level, list] of Object.entries(PROGRAM_SAME)) {
  for (const [skill, to] of Object.entries(list)) {
    const [same, name] = Array.isArray(to) ? to : [to];
    CARDS[`${level}.${skill}`] = name ? { ...CARDS[same], name } : CARDS[same];
  }
}

/* Only an exact known card id, from after # in the address. "&at=videos" opens the card on its videos (skill.js). */
export function cardFromHash(hash) {
  const m = /^#id=([a-z0-9.-]{3,80})(?:&at=videos)?$/.exec(String(hash || ""));
  return m && Object.hasOwn(CARDS, m[1]) ? m[1] : null;
}
