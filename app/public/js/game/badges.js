/* How each badge looks on the trophy room's shelves (approved 2026-11-30): its shape, colours and picture. What a badge is
   for and whether it's earned come from the database (my_badges); a test checks every badge there has a look here. */

import { html, raw } from "../util.js";

const SHAPES = {
  medal: (c, d) => `<circle cx="38" cy="50" r="26" fill="${c}"/><circle cx="38" cy="50" r="19" fill="none" stroke="${d}" stroke-width="2.5"/><path d="M24 4h10l4 22-9 0zM52 4H42l-4 22 9 0z" fill="${d}"/>`,
  shield: (c, d) => `<path d="M38 6 L66 14 V40 C66 60 52 72 38 78 C24 72 10 60 10 40 V14 Z" fill="${c}"/><path d="M38 14 L58 20 V40 C58 55 48 64 38 69 C28 64 18 55 18 40 V20 Z" fill="none" stroke="${d}" stroke-width="2.5"/>`,
  cup: (c, d) => `<path d="M18 10h40v14c0 14-9 24-20 24S18 38 18 24z" fill="${c}"/><path d="M18 16H8c0 10 5 16 12 16M58 16h10c0 10-5 16-12 16" fill="none" stroke="${c}" stroke-width="4"/><rect x="33" y="48" width="10" height="14" fill="${d}"/><rect x="22" y="62" width="32" height="10" rx="3" fill="${d}"/>`,
};
const ICONS = {
  skate: '<path d="M26 44h22v6H22z M30 34h14v10H30z" fill="#fff"/><path d="M20 56h36" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  star: '<polygon points="38,32 42,44 54,44 44,51 48,63 38,56 28,63 32,51 22,44 34,44" fill="#fff"/>',
  flame: '<path d="M38 30 C40 38 48 41 48 50 A10 10 0 0 1 28 50 C28 44 33 42 33 36 C36 39 36 42 38 44 C40 40 39 34 38 30 Z" fill="#fff"/>',
  pin: '<path d="M38 30a10 10 0 0 1 10 10c0 8-10 18-10 18S28 48 28 40a10 10 0 0 1 10-10z" fill="#fff"/><circle cx="38" cy="40" r="4" fill="rgba(0,0,0,0.35)"/>',
  jump: '<path d="M24 56 Q38 22 52 56" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="38" cy="34" r="4" fill="#fff"/>',
  clock: '<circle cx="38" cy="48" r="12" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M38 41v8l5 3" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>',
  lab: '<path d="M33 32h10M35 32v10l-9 16h24l-9-16V32" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/>',
  heart: '<path d="M38 60 C26 52 24 46 26 41 C28 37 34 37 38 42 C42 37 48 37 50 41 C52 46 50 52 38 60 Z" fill="#fff"/>',
  dumbbell: '<path d="M24 48h28M28 41v14M48 41v14M22 44v8M54 44v8" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>',
  flake: '<path d="M38 32v28M26 39l24 14M26 53l24-14M33 34l5 3 5-3M33 58l5-3 5 3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  team: '<circle cx="38" cy="38" r="5.5" fill="#fff"/><circle cx="26" cy="42" r="4" fill="#fff"/><circle cx="50" cy="42" r="4" fill="#fff"/><path d="M28 60c0-8 4-13 10-13s10 5 10 13z M18 58c0-6 3-10 8-10M58 58c0-6-3-10-8-10" fill="#fff" stroke="#fff" stroke-width="2"/>',
  hands: '<path d="M25 46h26v14H25z M29 46c0-12 18-12 18 0" fill="none" stroke="#fff" stroke-width="3.6" stroke-linejoin="round"/><path d="M38 57c-4-3-5-5-4-6.5 1-1.5 3-1 4 .8 1-1.8 3-2.3 4-.8 1 1.5 0 3.5-4 6.5z" fill="#fff"/>',
  flag: '<path d="M29 62V33" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/><path d="M30 34h20l-5 7 5 7H30z" fill="#fff"/>',
  up: '<path d="M38 60V36M28 46l10-10 10 10" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
};
const INK = {
  blue: ["#1d659f", "#0f3f69"], green: ["#1f7a4f", "#114a2f"], gold: ["#c9962b", "#8a5a00"], berry: ["#a33b72", "#6e2049"],
  teal: ["#127a73", "#0b524d"], coral: ["#c8402f", "#7d2216"], navy: ["#2c4466", "#0e2347"],
};
export const LOOKS = {
  "club-1": ["medal", "teal", "team"], "club-5": ["shield", "blue", "team"], "club-10": ["cup", "gold", "team"],
  "fund-1": ["medal", "berry", "hands"], "fund-5": ["cup", "berry", "hands"], "comp-1": ["shield", "coral", "flag"], "finish-1": ["cup", "gold", "flag"],
  "first-session": ["medal", "blue", "skate"], "sessions-5": ["medal", "green", "skate"], "sessions-10": ["medal", "teal", "skate"],
  "sessions-25": ["cup", "gold", "skate"], "hour-1": ["medal", "navy", "clock"], "hours-10": ["cup", "gold", "clock"],
  marathon: ["cup", "coral", "star"], "long-90": ["shield", "blue", "clock"],
  "first-landed": ["shield", "teal", "jump"], "landed-10": ["shield", "berry", "jump"], "landed-100": ["cup", "gold", "jump"],
  "solid-1": ["shield", "green", "star"], "solid-5": ["cup", "green", "star"], "pb-10": ["medal", "coral", "up"],
  "lab-1": ["shield", "navy", "lab"], "lab-10": ["medal", "navy", "lab"],
  "stamp-1": ["medal", "gold", "pin"], "rinks-5": ["cup", "blue", "pin"], "report-5": ["cup", "berry", "heart"],
  "office-1": ["shield", "coral", "dumbbell"], "office-10": ["medal", "coral", "dumbbell"],
  "streak-2": ["medal", "coral", "flame"], "streak-4": ["cup", "coral", "flame"], "challenge-5": ["shield", "gold", "star"],
  "keeper-1": ["medal", "blue", "flake"], "keeper-10": ["shield", "teal", "flake"], "keeper-50": ["cup", "gold", "flake"],
};

/* The badge's picture (our own drawing, never text from outside), with its name as a label. */
export function badgeArt(id, name) {
  const [shape, ink, icon] = LOOKS[id] || ["medal", "navy", "star"];
  const [c, d] = INK[ink];
  return html`<svg viewBox="0 0 76 84" role="img" aria-label="${name}">${raw(SHAPES[shape](c, d))}<g transform="translate(0 ${shape === "cup" ? -16 : 0})">${raw(ICONS[icon])}</g></svg>`;
}

/* "6h 12m of 10h" for time badges, "3 of 5" for the rest. */
export function progressText(id, progress, goal) {
  if (["hour-1", "hours-10", "marathon"].includes(id)) {
    const hm = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
    return `${hm(progress)} of ${hm(goal)}`;
  }
  return `${progress} of ${goal}`;
}
