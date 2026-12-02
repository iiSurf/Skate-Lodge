/* Skill cards: fixed data we write, one per skill, with nothing from a skater in it (the owner approved the card,
   2026-12-01, design/skill-card.html). A card shows to skaters only once a coach has checked it (Decided, 2026-11-15):
   `checked` is { by, on } then; until then only the owner and coaches see it, marked as not checked.

   keys:  [time 0..1, pose (see poses.js), x, z, facing (radians, 0 = travelling forward, π = backward), height]. The
          skater travels toward +z; the camera follows. Facing grows by 2π for each turn (one turn in a toe loop, three
          in a spin).
   steps: [from time, title, edge in use ("out", "in" or null), foot ("l", "r", "lr" or null), what's named at the top,
          the cue, the callout].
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

const note = "Follow your own coach: this is a picture to learn from, not coaching.";

export const CARDS = {
  // ---------- jumps ----------
  "pre-free-skate.waltz-jump": {
    name: "Waltz jump",
    checked: null,
    turns: "jump", turnFrom: 0.32,
    keys: [[0, "glide", 0, -1.0, 0, 0], [0.32, "takeoff", 0, -0.2, 0, 0], [0.58, "air", 0, 0.42, π / 2, 0.45], [0.86, "land", 0, 1.0, π, 0], [1, "land", 0, 1.35, π, 0]],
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
    drills: [["Off-ice step-up, hold it", "Two seconds on the left, arms forward", "off"], ["Two-foot hop, half turn", "On the floor, land facing back", "off"], ["Forward outside edge glides", "Left foot, knee bent, 3 times each way", "on"], ["Waltz jump from a standstill", "At the boards, hand on the rail", "on"], ["Waltz jump from a glide", "The full skill", "on"]],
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
      ["Pick straight back", "Reaching the toe pick across behind you swings you round on the ice instead of vaulting up.",
        ["Pick straight back", { from: "toePickL" }, "back"], ["Picked across", { from: "toePickL", lth: [0.6, 0, -0.45], torso: [0.32, 0.5] }, "back"]],
    ],
    drills: [["Off-ice toe loop", "A full turn on the floor, landing on one foot", "off"], ["Right back outside edge glides", "Knee bent, held for a count of 4", "on"], ["Toe loop from a standstill", "Pick, vault, land on two feet first", "on"], ["Toe loop from back crossovers", "The full skill", "on"]],
  },

  "free-skate-2.salchow": {
    name: "Salchow",
    checked: null,
    turns: "jump", turnFrom: 0.44,
    keys: [[0, "lbiReady", 0, -1.6, π, 0], [0.3, "lbiReady", 0, -0.75, π + 0.4, 0], [0.44, "swingR", 0, -0.3, π + 1.1, 0.06], [0.56, "airIn", 0, 0.05, 2 * π + 0.4, 0.42], [0.7, "airIn", 0, 0.45, 3 * π - 0.5, 0.28], [0.8, "land", 0, 0.7, 3 * π, 0], [1, "land", 0, 1.4, 3 * π, 0]],
    steps: [
      [0, "Back inside edge", "in", "l", "Left back inside edge", "After a left forward outside three-turn, glide on the left back inside edge, knee bent, right leg behind.", "Knee bent"],
      [0.34, "Swing and spring", "in", "l", "Left back inside edge", "Swing the right leg round to the front and spring up off the left.", "Swing"],
      [0.5, "One turn in the air", null, null, "In the air", "Arms in, legs crossed, one full turn.", "Tight"],
      [0.8, "Land", "out", "r", "Right back outside edge", "Land on the right back outside edge, knee bent, left leg back, arms out.", "Knee bent"],
    ],
    path: [["in", arc(0.45, -2.6, 0.075, -0.3, -0.25)], ["air", [[0.075, -0.3], [0.075, 0.7]]], ["out", arc(0.075, 0.7, 0.075, 2.6, 0.12)]],
    labels: [["L back inside", 0.6, -1.7], ["Take off", 0.3, -0.35], ["1 turn in the air", 0.3, 0.25], ["Land: R back outside", 0.3, 1.7]],
    mistakes: [
      ["Swing, don't kick", "The free leg sweeps round in a wide arc. Kicking it straight up throws you off the edge.",
        ["Swing round", { from: "swingR" }], ["Kicked up", { from: "swingR", rth: [-1.4, 0, -0.05], torso: [-0.15] }]],
    ],
    drills: [["Left forward outside three-turns", "Check the back inside edge after the turn", "on"], ["Swing the free leg on a back inside edge", "Without jumping, 3 each time", "on"], ["Salchow on two feet", "Land on both feet first", "on"], ["Salchow", "The full skill", "on"]],
  },

  "free-skate-1.half-flip": {
    name: "Half flip",
    checked: null,
    turns: "jump", turnFrom: 0.42,
    keys: [[0, "lbiReady", 0, -1.6, π, 0], [0.26, "toePickL~", 0, -0.7, π, 0], [0.42, "vault", 0, -0.25, π + 0.4, 0.08], [0.56, "hop", 0, 0.12, π + π / 2 + 0.3, 0.32], [0.7, "toePickL~", 0, 0.5, 2 * π, 0.02], [0.82, "glideL", 0, 0.85, 2 * π, 0], [1, "glideL", 0, 1.5, 2 * π, 0]],
    steps: [
      [0, "Back inside edge", "in", "l", "Left back inside edge", "Glide back on the left back inside edge, knee bent.", "Knee bent"],
      [0.22, "Pick", "in", "l", "Left back inside edge, right toe pick in", "Reach the right leg straight back and put its toe pick in.", "Pick"],
      [0.42, "Half a turn", null, null, "In the air", "Spring up over the pick and turn half a turn, to face forward.", "Half a turn"],
      [0.68, "Land and step", null, "r", "Right toe pick, then the left foot", "Land on the right toe pick and step forward onto the left foot.", "Step forward"],
    ],
    path: [["in", arc(0.4, -2.6, 0.075, -0.25, -0.2)], ["pick", [[-0.2, -0.65]]], ["air", [[0.075, -0.25], [-0.075, 0.5]]], ["pick", [[-0.075, 0.5]]], ["flat", arc(0.075, 0.85, 0.075, 2.6, 0)]],
    labels: [["L back inside", 0.55, -1.7], ["R toe pick in", -1.5, -0.8], ["½ turn", 0.3, 0.1], ["Land on the pick, step forward", 0.3, 1.3]],
    drills: [["Off-ice half flip", "Pick, half a turn, step forward", "off"], ["Left back inside edges", "Knee bent, count of 4", "on"], ["Half flip from a standstill", "At the boards", "on"], ["Half flip", "The full skill", "on"]],
  },

  "basic-1.two-foot-hop": {
    name: "Two-foot hop",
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
    drills: [["Hops on the floor", "5 in a row, landing softly", "off"], ["Two-foot hop at the boards", "Holding the rail", "on"], ["Two-foot hop", "In the open", "on"]],
  },

  // ---------- spins ----------
  "pre-free-skate.one-foot-upright-spin": {
    name: "One-foot upright spin",
    checked: null,
    turns: "spin", turnFrom: 0.3,
    keys: [[0, "spinEntry", -0.7, -1.6, 0.2, 0], [0.18, "spinEntry", -0.2, -0.4, 1.4, 0], [0.3, "spin", 0, 0, 2.6, 0], [0.88, "spin", 0, 0, 2.6 + 2 * π * 3.5, 0], [1, "backR~", 0.2, 0.5, 2.6 + 2 * π * 3.5 + 0.4, 0]],
    steps: [
      [0, "Enter", "out", "l", "Left forward outside edge", "Skate into the spin on a deep left forward outside edge, knee bent, arms open.", "Knee bent"],
      [0.28, "Spin", "in", "l", "Left back inside edge, near the front of the blade", "Rise up tall, cross the right foot in front of the left shin, pull the arms in. 3 turns or more.", "Tall and tight"],
      [0.88, "Exit", "out", "r", "Right back outside edge", "Step out onto the right back outside edge, left leg back, arms out.", "Check"],
    ],
    path: [["out", arc(-1.4, -2.6, 0, 0, -0.3)], ["in", circles(0.06, 0, 0.06, 3)], ["out", arc(0.06, 0.06, 0.6, 1.8, 0.2)]],
    labels: [["L forward outside", -2.2, -1.6], ["Spin: small circles", 0.25, -0.35], ["Exit: R back outside", 0.4, 1.5]],
    mistakes: [
      ["Pull in tight", "Arms and the free foot close to the body make the spin fast and centred. Wide arms slow it and it travels.",
        ["Arms in, tall", { from: "spin" }, "front"], ["Arms wide, leaning", { from: "spin", lua: [-0.2, 0, 1.3], rua: [-0.2, 0, -1.3], lfa: [-0.1], rfa: [-0.1], torso: [0.3] }, "front"]],
    ],
    drills: [["Two-foot spin", "3 turns, arms in", "on"], ["Off-ice spinner or a sock on the floor", "Free foot at the shin", "off"], ["One-foot spin, 2 turns", "From a standstill", "on"], ["One-foot upright spin", "3 turns or more", "on"]],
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
    drills: [["Turn-out stance at the boards", "Heels together, toes out", "on"], ["Mohawk from a standstill", "Holding the boards", "on"], ["Mohawk", "Both ways", "on"]],
  },

  "free-skate-1.bo-three-turns": {
    name: "Backward outside three-turn",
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
    drills: [["Off-ice three-turns", "On one foot, shoulders first", "off"], ["Back outside edges", "Count of 4, checked", "on"], ["Back outside three-turn at the boards", "Holding the rail", "on"], ["Back outside three-turns", "Right and left", "on"]],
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
    drills: [["Off-ice arabesque at a counter", "Hold 10 seconds each leg", "off"], ["Forward glides with the free leg back", "Count of 3", "on"], ["Spiral at the boards", "Holding the rail", "on"], ["Forward spiral", "Count of 3", "on"]],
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
    drills: [["Off-ice: bend and push", "Slide a foot out to the side on a towel", "off"], ["Half swizzle pumps", "On a straight line", "on"], ["Forward stroking", "Across the rink and back", "on"]],
  },

  "basic-2.fwd-one-foot-glides": {
    name: "Forward one-foot glide",
    checked: null,
    turns: null,
    keys: [[0, "twoFoot", 0, -1.3, 0, 0], [0.25, "glideL", 0, -0.6, 0, 0], [1, "glideL", 0, 1.6, 0, 0]],
    steps: [
      [0, "Glide on two feet", null, "lr", "Both blades flat", "Push off and glide on both feet, knees soft.", "Knees soft"],
      [0.22, "Lift the right foot", null, "l", "Left blade flat", "Shift your weight over the left foot and lift the right just off the ice beside it. Hold for a count of 3.", "Balance"],
    ],
    path: [["flat", [[0.075, -2.4], [0.075, 2.6]]], ["flat", [[-0.075, -2.4], [-0.075, -0.6]]]],
    labels: [["Two feet", -1.4, -1.6], ["Left foot only", 0.3, 1.0]],
    drills: [["Stand on one foot", "10 seconds each, off the ice", "off"], ["Glide, lift a foot for 1 second", "Then for 3", "on"], ["One-foot glides", "Right and left", "on"]],
  },

  "basic-1.two-foot-glide": {
    name: "Forward two-foot glide",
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
    drills: [["March in place", "On the ice, at the boards", "on"], ["March, then glide", "Glide for a count of 3", "on"], ["Two-foot glide", "As long as your height, then longer", "on"]],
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
};

/* Only an exact known card id, from after # in the address. */
export function cardFromHash(hash) {
  const m = /^#id=([a-z0-9.-]{3,80})$/.exec(String(hash || ""));
  return m && Object.hasOwn(CARDS, m[1]) ? m[1] : null;
}
