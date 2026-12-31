/* The trophies' pictures, as real cups, medals, shields and stopwatches (design/trophies-buddies.jpg, the owner's yes
   2026-12-24; drawn by design/play/stills.mjs into img/trophies). What a trophy is for, whether it's earned and how many times
   come from the database (my_badges); a test checks every one there has a picture here. */
export const TROPHIES = ["time-5", "time-10", "time-25", "week-1", "warm-1", "long-90", "pb-1", "helped-1", "double-1", "first-session", "sessions-5", "sessions-10", "sessions-25", "hour-1", "hours-10", "marathon", "stamp-1", "rinks-5", "report-5", "keeper-1", "keeper-10", "keeper-50",
  "first-landed", "landed-10", "landed-100", "solid-1", "solid-5", "pb-10", "lab-1", "lab-10", "office-1", "office-10", "streak-2", "streak-4", "challenge-5", "club-1", "club-5", "club-10", "fund-1", "fund-5", "finish-1", "comp-1", "medal-autumn-bronze", "medal-autumn-silver", "medal-autumn-gold", "medal-winter-bronze", "medal-winter-silver", "medal-winter-gold", "medal-spring-bronze", "medal-spring-silver", "medal-spring-gold"];
/* Its picture's address: only ever one of ours. One this page doesn't know yet gets the star. */
export const trophyPic = (id) => `/img/trophies/${TROPHIES.includes(id) ? id : "challenge-5"}.webp`;
export function trophyImg(id, name = "") {
  const i = document.createElement("img");
  i.alt = name;
  i.decoding = "async";
  i.src = trophyPic(id);
  return i;
}

/* "6h 12m of 10h" for the ones about time on the ice, "3 of 5" for the rest, "Not yet" for something done once. */
export function progressText(id, progress, goal) {
  if (["hour-1", "hours-10", "marathon"].includes(id)) {
    const hm = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
    return `${hm(progress)} of ${hm(goal)}`;
  }
  return goal > 1 ? `${progress} of ${goal}` : "Not yet";
}
