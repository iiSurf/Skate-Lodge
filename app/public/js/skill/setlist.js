/* The ten sets in the wardrobe (the owner's own designs, drawn on the skater in design/wardrobe-sets.jpg, approved
   2026-12-22), and the level each unlocks at. The database has the same list (0053_wardrobe.sql; a test checks), and it
   decides who may wear what. top and legs are the cloth's colours; the prints are drawn in prints.js. */
export const SETS = [
  { id: "signature", name: "Signature", level: 2, top: "#f5db8b", legs: "#32006e" },
  { id: "six-minute", name: "Six Minute Warm Up", level: 4, top: "#32006e", legs: "#32006e" },
  { id: "varsity", name: "Varsity Club", level: 6, top: "#f1ece1", legs: "#f1ece1" },
  { id: "kiss-cry", name: "Kiss & Cry", level: 8, top: "#bdbdbf", legs: "#bdbdbf" },
  { id: "home-ice", name: "Home Ice", level: 10, top: "#c5b4e3", legs: "#c5b4e3" },
  { id: "atelier", name: "Atelier", level: 13, top: "#2c1850", legs: "#2c1850" },
  { id: "rink-layer", name: "Rink Layer", level: 16, top: "#f5db8b", legs: "#32006e" },
  { id: "sakura", name: "Sakura Bloom", level: 19, top: "#32006e", legs: "#f5db8b" },
  { id: "bow-down", name: "Bow Down", level: 22, top: "#f5db8b", legs: "#f5db8b" },
  { id: "archive", name: "Archive", level: 25, top: "#57457c", legs: "#57457c" },
];
const BY = new Map(SETS.map((s) => [s.id, s]));
export const setOf = (id) => BY.get(id) || null;
/* An outfit with its set's jacket and pants colours in place of the skater's own. */
export function inSet(o) {
  const s = setOf(o?.set);
  return s ? { ...o, jacket: s.top, pants: s.legs } : o;
}
