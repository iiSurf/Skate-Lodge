/* Skill cards: fixed data we write, one per skill, with nothing from a skater in it (the owner approved the card,
   2026-12-01, design/skill-card.html). A card shows to skaters only once a coach has checked it (Decided, 2026-11-15):
   `checked` is { by, on } then; until then only the owner and coaches see it, marked as not checked. */

export const CARDS = {
  "pre-free-skate.waltz-jump": {
    name: "Waltz jump",
    checked: null,
    // Keyframes: [time 0..1, pose, distance along the path, in the air?]. Half a turn, forward to backward.
    keys: [[0, "glide", -0.9], [0.32, "takeoff", -0.15], [0.58, "air", 0.45], [0.86, "land", 1.0], [1, "land", 1.25]],
    air: [0.32, 0.86, 0.45],
    turns: 0.5,
    // Steps: [from time, title, edge in use ("out"/"in"), foot ("l"/"r"), edge name, cue, callout].
    steps: [
      [0, "Glide in", "out", "l", "Left forward outside edge", "On a left forward outside edge, knee bent, arms back, eyes up.", "Knee bent"],
      [0.25, "Take off", "out", "l", "Left forward outside edge", "Swing the right leg and both arms forward and up. Jump straight up off the edge before turning.", "Arms up"],
      [0.45, "In the air", null, null, "In the air", "Legs open, arms out, eyes level. Half a turn, from forward to backward.", "Half a turn"],
      [0.84, "Land", "out", "r", "Right back outside edge", "Land on the right back outside edge, knee bent, left leg back, arms out.", "Knee bent"],
    ],
    // The path seen from above, in metres: [kind, points], kind "out", "in" or "air". The skater travels up the page.
    path: [["out", [[-0.6, 0], [-0.45, 1.0], [-0.2, 1.9]]], ["air", [[-0.2, 1.9], [-0.05, 2.3], [0.15, 2.7]]], ["out", [[0.15, 2.7], [0.6, 3.3], [0.9, 4.0]]]],
    labels: [["L forward outside", -2.2, 0.6], ["Take off", -1.35, 1.95], ["½ turn in the air", 0.3, 2.45], ["Land: R back outside", -2.4, 3.55]],
    // Right and wrong: [title, text, [good label, pose changes, camera], [bad label, pose changes, camera]].
    mistakes: [
      ["Up first, then turn", "Jump straight up off the edge before the body turns. Turning early pulls you off the edge and short of the half turn.",
        ["Square, up first", { from: "takeoff", root: { y: 0.12 } }], ["Turned early", { from: "takeoff", torso: [0.1, 0.9, 0.15], head: [0, 0.7], root: { y: 0.05 } }]],
      ["Land on a bent knee", "A bent knee soaks up the landing and holds the edge. A straight knee bounces off it.",
        ["Knee bent, free leg back", { from: "land" }], ["Stiff knee", { from: "land", rth: [-0.05], rshn: [0.05], torso: [-0.05, 0], lth: [0.3] }]],
    ],
    drills: [
      ["Off-ice step-up, hold it", "Two seconds on the left, arms forward", "off"],
      ["Two-foot hop, half turn", "On the floor, land facing back", "off"],
      ["Forward outside edge glides", "Left foot, knee bent, 3 times each way", "on"],
      ["Waltz jump from a standstill", "At the boards, hand on the rail", "on"],
      ["Waltz jump from a glide", "The full skill", "on"],
    ],
  },
};

/* Only an exact known card id, from after # in the address. */
export function cardFromHash(hash) {
  const m = /^#id=([a-z0-9.-]{3,80})$/.exec(String(hash || ""));
  return m && Object.hasOwn(CARDS, m[1]) ? m[1] : null;
}
