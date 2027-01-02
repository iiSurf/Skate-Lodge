/* What each still picture of a skater shows: which card or pose, when in it, and from which side. On its own because it needs every
   skill card, and most visits only show pictures that are kept already: pictures.js fetches it with the 3-D library, when there's
   one to draw (the sweep, 2026-12-30). */
import { CARDS } from "./cards.js";
import { moveScene } from "./moves.js";
import { STAND } from "./heads.js";
import { COVERS } from "./covers.js";

/* The moment that shows a skill best, where it isn't the usual one, and the side it's seen from. */
const H = Math.PI / 2;
const STILL = {
  "basic-6.fwd-spiral": [0.55, H * 0.8],
  "pre-free-skate.one-foot-upright-spin": [0.6, 0.5],
  "basic-4.fwd-crossovers": [0.45, H * 0.6],
  "basic-5.fo-three-turn": [0.3, 0.7],
  "pre-free-skate.waltz-jump": [0.5, 0.5],
  /* Every full turn looks the same in the air, so each of these shows what sets it apart: the swing, the pick, the edge. */
  "free-skate-2.salchow": [0.47, 0.95],
  "free-skate-1.toe-loop": [0.21, H * 0.72],
  "free-skate-4.flip": [0.24, H * 0.95],
  "free-skate-5.lutz": [0.12, -H * 0.85],
  "free-skate-6.beginning-axel": [0.41, 0.7],
};
/* Where to look on a card: a jump in the air, a spin once it's spinning, anything else a little past the middle. */
export function stillOf(id) {
  const c = CARDS[id];
  if (!c) return null;
  if (STILL[id] || c.still) return STILL[id] || c.still;
  if (c.turns === "jump") {
    const up = c.steps.findIndex((s) => /air/i.test(s[1])), from = c.steps[up]?.[0], to = c.steps[up + 1]?.[0];
    return [up < 0 ? (c.turnFrom || 0.3) + 0.15 : (from + (to ?? 1)) / 2, 0.5];
  }
  return [c.turns === "spin" ? 0.6 : 0.55, 0.75];
}
/* A jump on its landing, from the side: where in the card, and how the skater is turned. */
export const LANDING = { t: 0.95, ry: H * 1.2 };
/* The big ones: Home's night rink, and the round button's face. */
const SCENES = {
  "night-spiral": { card: "basic-6.fwd-spiral", t: 0.55, ry: H * 0.8, light: "night", max: 800 },
  "night-land": { card: "pre-free-skate.waltz-jump", t: 0.95, ry: H * 1.2, light: "night", max: 800 },
  "night-cheer": { cheer: true, ry: 0.15, light: "night", max: 900 },
  land: { card: "pre-free-skate.waltz-jump", t: 0.95, ry: H * 1.2, max: 500 },
  sit: { card: "free-skate-4.sit-spin", t: 0.55, ry: H * 0.7, max: 420 },
  /* Standing on the profile's picture, showing a set, and a layback for a program's cover (design/new-look-rest-*.jpg). */
  "night-stand": { pose: "glideL", ry: 0.35, light: "night", max: 900 },
  front: { pose: "glideL", ry: 0.35, max: 420 },
  "night-layback": { pose: "layback", ry: H * 0.7, light: "night", max: 700 },
  "night-stroke": { card: "basic-3.fwd-stroking", t: 0.55, ry: H * 0.9, light: "night", max: 700 },
};
/* Friends out on the ice, each doing something else: at night for the ones who are on, by day for the rest. */
const OUT = [{ pose: "layback", ry: H * 0.7 }, { card: "pre-free-skate.waltz-jump", t: 0.5, ry: 0.5 }, { pose: "glideL", ry: 0.3 }, { pose: "glideL", ry: -0.5 }, { card: "basic-6.fwd-spiral", t: 0.55, ry: H * 0.8 }];
for (const [i, o] of OUT.entries()) (SCENES[`out-${i}`] = { ...o, light: "night", max: 520 }), (SCENES[`tile-${i}`] = { ...o, max: 340 });
export const OUTS = OUT.length; // pictures.js says the same number, so a page needn't fetch this file for it
/* The celebrations: the week's sheet, the scoreboard after a session and a new level (design/week-sheet-new.jpg and
   celebrations-new.jpg). Nothing in their hands, so both arms are free. */
for (const [id, o] of Object.entries({ cheer: { pose: STAND.cheer.pose, ry: 0.06 }, wave: { pose: STAND.wave.pose, ry: 0 }, hips: { pose: STAND.hips.pose, ry: -0.08 }, glide: { pose: "glideL", ry: 0.5 }, leap: { card: "pre-free-skate.waltz-jump", t: 0.41, ry: 1.1 } })) SCENES[`party-${id}`] = { ...o, light: "night", max: 900 };
const MOVES = {
  spiral: { card: "basic-6.fwd-spiral", t: 0.55, ry: 1.25 }, "waltz-jump": { card: "pre-free-skate.waltz-jump", t: 0.5, ry: 0.5 }, "layback-spin": { pose: "layback", ry: 1.1 }, "sit-spin": { card: "free-skate-4.sit-spin", t: 0.55, ry: 1.2 },
  "camel-spin": { card: "free-skate-5.camel-spin", t: 0.55, ry: 1.4 }, "loop-jump": { card: "free-skate-3.loop-jump", t: 0.55, ry: 0.6 }, axel: { card: "free-skate-6.beginning-axel", t: 0.5, ry: 0.5 },
};
export const sceneOf = (id) => {
  if (SCENES[id]) return SCENES[id];
  /* "cover-pairs": a program's cover (covers.js). */
  if (id.startsWith("cover-") && Object.hasOwn(COVERS, id.slice(6))) return { max: 520, ...COVERS[id.slice(6)] };
  /* "head-wave": your headshot in a pose from the profile pictures (heads.js), on a clear background: the tour's guide. */
  if (/^head-[a-z]+$/.test(id)) return { head: id.slice(5) };
  /* "pond-wave", "rink-hips": the whole skater on the pond or the night rink, in one of the stands (heads.js). */
  const at = /^(pond|rink)-([a-z]+)$/.exec(id);
  if (at && Object.hasOwn(STAND, at[2])) return { ...STAND[at[2]], stand: at[2], light: at[1] === "pond" ? "pond" : "night", max: 900 };
  /* "jump-36": the waltz jump 36 hundredths of the way through, from the side: the frames of the tour's takeoff. */
  const cut = /^jump-(\d\d)$/.exec(id);
  if (cut) return { card: "pre-free-skate.waltz-jump", t: Number(cut[1]) / 100, ry: H * 0.9, box: [120, 20, 860, 940], max: 520 };
  /* "move-spiral": the moves from the level road (home/lap.js does them on Home). */
  if (id.startsWith("move-") && Object.hasOwn(MOVES, id.slice(5))) return { max: 420, ...MOVES[id.slice(5)] };
  /* "big-pre-free-skate.waltz-jump": a skill on its "first landed" card: a jump on its landing, anything else at its best. */
  if (id.startsWith("big-")) {
    const skill = id.slice(4), c = CARDS[skill];
    return { ...sceneOf(skill), ...(c?.turns === "jump" && !c.mates && LANDING), light: "night", max: 900 };
  }
  const m = moveScene(id);
  if (m) return m;
  const s = stillOf(id);
  return s ? { card: id, t: s[0], ry: s[1], max: 360 } : { pose: "glideL", ry: H * 0.75, max: 360 };
};
