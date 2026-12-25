/* Which stuffed animal each week's club challenge is for (the owner, 2026-12-25: "There's a new animal each week"). The database
   only knows the week (0083); the animal is worked out here, so a new one needs no database change.
   ORDER: one a week from FIRST, and round again after the last. Add new ones only to the end, and before the week they'd be for: nine
   last until Sunday, February 28, 2027. A change to one that's been given out would change what skaters already have. No three.js here. */
export const FIRST = "2026-12-28";
export const ORDER = ["teddy", "orca", "bunny", "elephant", "puppy", "octopus", "lamb", "moose", "dino"];
/* name; with "a" or "an" in front; and many of them. */
const WORDS = {
  teddy: ["Teddy bear", "a teddy bear", "Teddy bears"], orca: ["Orca", "an orca", "Orcas"], bunny: ["Floppy bunny", "a floppy bunny", "Floppy bunnies"],
  elephant: ["Elephant", "an elephant", "Elephants"], puppy: ["Puppy", "a puppy", "Puppies"], octopus: ["Octopus", "an octopus", "Octopuses"],
  lamb: ["Lamb", "a lamb", "Lambs"], moose: ["Moose", "a moose", "Moose"], dino: ["Dinosaur", "a dinosaur", "Dinosaurs"],
};
const DAY = 864e5, at = (d) => (/^\d{4}-\d\d-\d\d$/.test(d || "") ? Date.parse(`${d}T00:00:00Z`) : NaN);
/* The animal for the week that starts on this Monday, or null for a day that isn't one. */
export function toyOf(week) {
  const n = (at(week) - at(FIRST)) / (7 * DAY);
  return Number.isInteger(n) && n >= 0 ? ORDER[n % ORDER.length] : null;
}
/* The Monday of a day's week, and the animal that week's challenge is for (before the first week, the first one). */
export const mondayOf = (day) => new Date(at(day) - ((new Date(at(day)).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
export const prizeOn = (day) => toyOf(mondayOf(day)) || ORDER[0];
export const weekAfter = (week, n = 1) => new Date(at(week) + n * 7 * DAY).toISOString().slice(0, 10);
export const isToy = (id) => Object.hasOwn(WORDS, id || "");
export const nameOfToy = (id) => WORDS[id][0];
export const aToy = (id) => WORDS[id][1];
export const theToy = (id) => `the ${WORDS[id][0].toLowerCase()}`;
export const manyToys = (id) => WORDS[id][2];
/* Won ones, each animal once however often it came round, the newest: [{ week }]. */
export const oneEach = (list) => (Array.isArray(list) ? list : []).filter((t, i, all) => toyOf(t.week) && all.findIndex((x) => toyOf(x.week) === toyOf(t.week)) === i);
/* Its picture; on: on a round of snow. */
export const picOfToy = (id, on = false) => `/img/toys/${id}${on ? "-on" : ""}.webp`;
