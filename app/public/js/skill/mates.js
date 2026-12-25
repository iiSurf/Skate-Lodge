/* The other skaters on a card (2026-12-24): a partner, or the rest of a team. `card.mates` is a list, each one
   - keys: their own moves, the same shape as a card's keys (without them they do what the skater does), and
   - where they are: at [[time, to the skater's left, ahead, turned]] beside the skater (`by: "ice"` keeps left and ahead
     fixed on the ice, for spins, jumps and straight lines); ring [x, z] with `turn` and `in`, round a circle's middle;
     across [x, z], coming the other way through a point; mirror x, a mirror image over a line; or nothing, with keys that
     say it all.
   - late: how much later they do it (0 to 1), arms: joints of their own (a hold). */

import { poseOn, mirror } from "./poses.js";
import { DEFAULT, SKIN, HAIR } from "./outfit.js";

/* In the same clothes as the skater, like a team, each with their own face and hair. */
export const mateOutfit = (i, mine) => ({ ...DEFAULT, jacket: mine?.jacket || DEFAULT.jacket, pants: mine?.pants || DEFAULT.pants, toque: mine?.toque || DEFAULT.toque, gloves: mine?.gloves || DEFAULT.gloves, skates: mine?.skates || DEFAULT.skates, ...(mine?.set ? { set: mine.set } : {}), skin: SKIN[(i * 3 + 1) % SKIN.length], hair: HAIR[(i * 5 + 2) % HAIR.length] });

const mix = (list, t) => {
  let i = 0;
  while (i < list.length - 2 && t > list[i + 1][0]) i++;
  const a = list[i], b = list[i + 1] || a, u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1))), e = u * u * (3 - 2 * u);
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * e);
};

export function matesOn(card, t) {
  return (card.mates || []).map((m) => {
    const { q, x, z } = poseOn(m.keys ? { keys: m.keys } : card, Math.max(0, t - (m.late || 0)));
    let to = { x, z, ry: q.root.ry, lean: q.root.lean }, joints = q;
    if (m.at) {
      const [side, ahead, turn = 0] = mix(m.at, t), f = q.root.ry, s = m.by === "ice" ? 0 : Math.sin(f), c = m.by === "ice" ? 1 : Math.cos(f);
      to = { x: x + side * c + ahead * s, z: z - side * s + ahead * c, ry: f + turn, lean: q.root.lean * Math.cos(turn) };
    } else if (m.ring) {
      const [cx, cz] = m.ring, k = m.in ?? 1, dx = (x - cx) * k, dz = (z - cz) * k, s = Math.sin(m.turn), c = Math.cos(m.turn);
      to = { ...to, x: cx + dx * c + dz * s, z: cz - dx * s + dz * c, ry: q.root.ry + m.turn };
    } else if (m.across) to = { ...to, x: m.across[0] - x, z: m.across[1] - z, ry: q.root.ry + Math.PI };
    else if (m.mirror != null) {
      joints = mirror(q);
      to = { x: m.mirror - x, z, ry: -q.root.ry, lean: -q.root.lean };
    }
    return { q: { ...joints, ...m.arms, root: { ...q.root, ry: to.ry, lean: to.lean } }, x: to.x, z: to.z };
  });
}

/* How far apart everyone gets, and everywhere the others go, for the camera and the picture from above. */
export function roomFor(card) {
  const spots = [];
  let wide = 0;
  for (let i = 0; card.mates?.length && i <= 12; i++) {
    const all = matesOn(card, i / 12), me = poseOn(card, i / 12), at = middle(me, all);
    for (const m of [me, ...all]) wide = Math.max(wide, Math.hypot(m.x - at[0], m.z - at[1]));
    for (const m of all) spots.push([m.x, m.z]);
  }
  return { wide, spots };
}
/* The middle of the skater and everyone with them. */
export const middle = (me, all) => [me, ...all].reduce((s, m) => [s[0] + m.x / (all.length + 1), s[1] + m.z / (all.length + 1)], [0, 0]);
