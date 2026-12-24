/* What each student's skater wears, for the pictures on the Coach page. coach.js fills it once it knows the students; the
   list of jumps (coachclip/coach.js) starts by itself, so it waits for this. */
import { dressedAs, DEFAULT } from "../skill/outfit.js";

let known;
const worn = new Promise((ok) => (known = ok));
export const dressStudents = (list) => known(new Map(list.map((s) => [s.username, dressedAs(s.outfit, s.wearing)])));
export const wornBy = async (name) => (await worn).get(name) || { ...DEFAULT };
