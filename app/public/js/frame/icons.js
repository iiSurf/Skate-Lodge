/* Our own line icons, for the frame (bottom bar, All sheet) and the few page buttons drawn with them (Home's Warm up).
   Pure data and one builder that makes SVG with DOM calls, never HTML strings. */

const NS = "http://www.w3.org/2000/svg";

/* Our own line icons, drawn on a 24 grid: a string is a path, { r } a rounded box, { c } a circle, { p, fine } a path
   drawn with a thinner line. */
export const ICONS = {
  home: ["M4 11 12 4l8 7v9H4z", "M10 20v-5h4v5"],
  cal: [{ r: [3, 5, 18, 16, 3] }, "M3 10h18M8 3v4M16 3v4"],
  /* The club calendar: a month with its days, so it isn't taken for Ice (2026-12-29). */
  month: [{ r: [3, 5, 18, 16, 3] }, "M3 10h18M8 3v4M16 3v4", "M7.5 13.8h.01M12 13.8h.01M16.5 13.8h.01M7.5 17.4h.01M12 17.4h.01"],
  book: ["M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z", "M9 9h6M9 13h6"],
  clip: [{ r: [3, 5, 14, 14, 3] }, "m17 10 4-2v8l-4-2", "M8 9.5v5l4-2.5z"],
  grid: [{ r: [4, 4, 6, 6, 1.5] }, { r: [14, 4, 6, 6, 1.5] }, { r: [4, 14, 6, 6, 1.5] }, { r: [14, 14, 6, 6, 1.5] }],
  pass: [{ r: [5, 3, 14, 18, 2] }, { c: [12, 10, 3] }, "M9 16h6"],
  whistle: [{ c: [9, 14, 5] }, "M12 10h9v4h-5M5 6l2 3"],
  trophy: ["M8 4h8v5a4 4 0 0 1-8 0z", "M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"],
  people: [{ c: [9, 8, 3] }, "M3 19a6 6 0 0 1 12 0", { c: [17, 9, 2.5] }, "M16 14a5 5 0 0 1 5 5"],
  flag: ["M5 21V4M5 4h11l-2 4 2 4H5"],
  user: [{ c: [12, 8, 4] }, "M4 21a8 8 0 0 1 16 0"],
  shield: ["M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"],
  cap: ["M2.5 9.5 12 5l9.5 4.5L12 14z", "M6.5 11.8v4.4c3.2 2.4 7.8 2.4 11 0v-4.4M21.5 9.5v5.500"],
  /* A skate: the boot and its blade (2026-12-09). */
  skate: ["M6 3h5l1 6c3.5.8 6.5 2.2 7.5 4.5V16H5.5z", "M4 20h16.5", "M8 16v4M17 16v4"],
  /* A music note, for the music room (2026-12-11). */
  note: [{ c: [8, 17.5, 3] }, "M11 17.5V4l8 2.5v4L11 8"],
  /* The rink map: a rink seen from above, on a ring (2026-12-12). */
  clock: [{ c: [12, 12, 8.6] }, "M12 7.2V12l3.2 2"],
  pin: ["M12 21.5s7-6.4 7-11.8a7 7 0 0 0-14 0c0 5.400 7 11.800 7 11.800z", { c: [12, 9.800, 2.500] }],
  shop: ["M4 10v9.500a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V10", "M3 9l1.800-5.500h14.400L21 9a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z", "M9.500 20.500v-5.500h5v5.500"],
  explore: [{ c: [12, 12, 9.5] }, "m15.8 8.200-2.300 5.300-5.300 2.300 2.300-5.300z"],
  rinkmap: [{ c: [12, 12, 9.5] }, { r: [7, 9, 10, 6, 3] }, "M12 9v6"],
  /* Sessions: a clock with a list, so it no longer looks like Practice's page (the owner, 2026-12-13, option C of
     design/sessions-icon.html); Warm-up: a stopwatch (the owner, 2026-12-13, design/layout-before-after.html). */
  sessions: [{ c: [9, 12, 6.5] }, "M9 8.5V12l2.3 1.6", "M18 8h3.5M18 12h3.5M18 16h3.5"],
  warm: [{ c: [12, 14, 7] }, "M12 14v-3.5M10 3h4M12 3v4M18 8l1.5-1.5"],
  /* Programs: a path drawn on a rink; Journal: a page with a folded corner (the five tiles on Practice, same drawing). */
  path: [{ r: [3, 6, 18, 12, 6] }, "M7.5 14.5c1.5-3 3.5-1 5-2.5s2-3 4-3"],
  page: ["M7 3h7l4 4v14H7z", "M14 3v4h4M10 12h5M10 16h5"],
  close: ["M6 6l12 12M18 6 6 18"],
  /* Messages and Find, in the side menu of a wide window (2026-12-22). */
  bubble: ["M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"],
  find: [{ c: [11, 11, 6.5] }, "m16 16 5 5"],
  phone: [{ r: [7, 2.5, 10, 19, 2.6] }, "M10.6 18h2.8"],
  /* The new look (the owner, 2026-12-23): adding, a club's news, clothing, helping out, a star, going back, playing. */
  plus: ["M12 5v14M5 12h14"],
  check: ["m5 12.500 4.500 4.500L19 7.500"],
  minus: ["M5 12h14"],
  horn: ["M4 10v4h3l8 4.5v-13L7 10z", "M18.5 9.5a4 4 0 0 1 0 5"],
  shirt: ["M8 4 3.5 7l2 4L8 10v10h8V10l2.5 1 2-4L16 4a4 4 0 0 1-8 0z"],
  heart: ["M12 20C5 15 3.500 11.500 4.500 8.500 6 5 10.5 5.500 12 9c1.500-3.500 6-4 7.500-.500 1 3-.500 6.500-7.500 11.500z"],
  star: ["m12 4 2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z"],
  back: ["m15 5-7 7 7 7"],
  play: ["M8 5v14l11-7z"],
  stop: [{ r: [6, 6, 12, 12, 2.5] }],
  /* The rest of the new look (design/new-look-rest-*.jpg, the owner's yes 2026-12-23): friends, chats, music and your profile. */
  bell: ["M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2H4.4z", "M10 21h4"],
  lock: [{ r: [5, 11, 14, 9, 3] }, "M8 11V8a4 4 0 0 1 8 0v3"],
  hash: ["M9 4 7 20M17 4l-2 16M4 9h16M3.5 15h16"],
  qr: [{ r: [4, 4, 6, 6, 1.5] }, { r: [14, 4, 6, 6, 1.5] }, { r: [4, 14, 6, 6, 1.5] }, "M14 14h2v2M20 14v2M14 20h2M18 18h2v2"],
  dots: ["M5 12h.01M12 12h.01M19 12h.01"],
  up: ["M12 19V5M6 11l6-6 6 6"],
  go: ["m9 5 7 7-7 7"],
  palette: ["M12 3a9 9 0 0 0 0 18c1.8 0 2-1.2 1.4-2.2-.8-1.5.2-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z", "M7.5 11h.01M10.5 7.5h.01M15 7.8h.01"],
  /* Sharp, and boot work (design/new-look-more-gear.jpg, the owner's yes 2026-12-24). */
  move: ["M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"],
  wide: ["M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"],
  spark: ["M12 3l2 6 6 2.500-6 2.500-2 6.500-2-6.500-6-2.500 6-2.500z"],
  wrench: ["M14.500 5.500a4 4 0 0 0 4.800 5l-9 9a2.500 2.500 0 0 1-3.600-3.600l9-9M14.500 5.500 17 3.800l3.300 3.300-1 3.400"],
  pen: ["M5 19l1-4L16 5l3 3L9 18z"],
  key: [{ c: [8, 15, 4] }, "m11 12 8-8M16 7l3 3"],
  down: ["M12 4v11M7 11l5 5 5-5M5 20h14"],
  open: ["m6 9 6 6 6-6"],
  mail: ["M4 6.5h16a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1z", "m3.5 7.5 8.5 6 8.5-6"],
  seal: ["M19.4 15.1A3.3 3.3 0 0 1 15.1 19.4A3.3 3.3 0 0 1 8.9 19.4A3.3 3.3 0 0 1 4.6 15.1A3.3 3.3 0 0 1 4.6 8.9A3.3 3.3 0 0 1 8.9 4.6A3.3 3.3 0 0 1 15.1 4.6A3.3 3.3 0 0 1 19.4 8.9A3.3 3.3 0 0 1 19.4 15.1z", "m8.7 12.2 2.3 2.2 4.3-4.6"],
  out: ["M10 4H5v16h5M14 8l4 4-4 4M18 12H9"],
  bin: ["M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"],
  undo: ["M9 6 4.5 10.5 9 15M4.5 10.5H14a5.5 5.5 0 0 1 0 9h-3"],
  rewind: ["m11.5 6-7 6 7 6zM19.5 6l-7 6 7 6z"],
  loop: ["M5 12a7 7 0 0 1 12-5l2 2M19 12a7 7 0 0 1-12 5l-2-2M19 5v4h-4M5 19v-4h4"],
  pause: ["M9 5v14M15 5v14"],
  eye: ["M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z", { c: [12, 12, 2.5] }],
  flake: ["M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 5 12 7l2.5-2M9.5 19l2.5-2 2.5 2"],
  smile: [{ c: [12, 12, 8.4] }, "M8.4 14a4.4 4.4 0 0 0 7.2 0M9 9.5h.01M15 9.5h.01"],
  smileplus: ["M20.4 12.6A8.4 8.4 0 1 1 11.4 3.6", "M8.4 14a4.4 4.4 0 0 0 7.2 0M9 9.5h.01M15 9.5h.01", "M19 2.5v6M16 5.5h6"],
  copy: [{ r: [8, 8, 12, 12, 3] }, "M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"],
  reply: ["M10 6 4 12l6 6M4 12h10a6 6 0 0 1 6 6"],
  link: ["M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"],
  list: ["M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"],
  block: [{ c: [12, 12, 8.4] }, "m6.2 6.2 11.6 11.6"],
  photo: [{ r: [3, 5, 18, 14, 3] }, { c: [8.5, 10, 1.6] }, "m4 17 5-4.5 3.5 3L16 11.5l5 5"],
  at: [{ c: [12, 12, 3.6] }, "M15.6 8.5v5a2.5 2.5 0 0 0 5 0V12a8.6 8.6 0 1 0-3.4 6.9"],
  /* The cloud with one snowflake inside it (the owner, 2026-12-03, design/save-cloud.html). */
  snowcloud: [
    "M6.95 18.95h10.12a4.4 4.4 0 0 0 .44-8.78 6.16 6.16 0 0 0-11.88 1.54A3.74 3.74 0 0 0 6.95 18.95z",
    { p: "M12.4 14.2V11.1M12.4 12.34l-.81-.63M12.4 12.34l.81-.63M12.4 14.2 9.72 12.65M10.79 13.27l-.95.38M10.79 13.27l-.14-1.01M12.4 14.2 9.72 15.75M10.79 15.13l-.14 1.01M10.79 15.13l-.95-.38M12.4 14.2v3.1M12.4 16.06l.81.63M12.4 16.06l-.81.63M12.4 14.2l2.68 1.55M14.01 15.13l.95-.38M14.01 15.13l.14 1.01M12.4 14.2l2.68-1.55M14.01 13.27l.14-1.01M14.01 13.27l.95.38", fine: true },
  ],
};

/* A page's own small object on its soft square (css/frame.css): what names the object, color the square when it isn't the
   object's own page. A picture beside words, so a screen reader skips it. */
export function thing(what, { small = false, color = what, cls = "" } = {}) {
  const s = document.createElement("span");
  s.className = `jelly${small ? " jelly--s" : ""}${cls ? ` ${cls}` : ""}`;
  s.dataset.c = color;
  s.dataset.pic = what;
  s.setAttribute("aria-hidden", "true");
  return s;
}
/* The same line icon as markup, for the pages that are written with the html tag (programs, the journal): our own fixed
   drawing, nothing typed. */
export const iconText = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="ic">${(ICONS[name] || []).map((x) => (typeof x === "string" || x.p ? `<path d="${x.p || x}"${x.fine ? ' class="ic-fine"' : ""}/>`
  : x.r ? `<rect x="${x.r[0]}" y="${x.r[1]}" width="${x.r[2]}" height="${x.r[3]}" rx="${x.r[4]}"/>` : `<circle cx="${x.c[0]}" cy="${x.c[1]}" r="${x.c[2]}"/>`)).join("")}</svg>`;
/* Play, or two bars for pause: drawn, since a phone can show the typed ones as emoji. Its size follows the words beside it. */
export function playIcon(pause = false) {
  const p = icon(pause ? "pause" : "play");
  p.classList.add("ic-play");
  return p;
}
/* The small arrow at the end of a line that opens something. */
export function goIcon() {
  const a = icon("go");
  a.classList.add("ic-go");
  return a;
}
export function icon(name) {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("class", "ic");
  for (const part of ICONS[name] || []) {
    let n;
    if (typeof part === "string" || part.p) {
      n = document.createElementNS(NS, "path");
      n.setAttribute("d", part.p || part);
      if (part.fine) n.setAttribute("class", "ic-fine");
    } else if (part.r) {
      const [x, y, w, h, rx] = part.r;
      n = document.createElementNS(NS, "rect");
      for (const [k, v] of Object.entries({ x, y, width: w, height: h, rx })) n.setAttribute(k, v);
    } else {
      const [cx, cy, r] = part.c;
      n = document.createElementNS(NS, "circle");
      for (const [k, v] of Object.entries({ cx, cy, r })) n.setAttribute(k, v);
    }
    s.append(n);
  }
  return s;
}
