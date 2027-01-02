/* The pictures drawn beforehand, in app/public/img/you (design/you/draw.mjs makes them from these lists). A skater who hasn't
   chosen clothes wears the lodge's own, so their picture is the same on every phone: a first visit fetches it, about 20 KB, and
   not the 3-D library and the skater to draw it with, about 850 KB (the sweep, 2027-01-01). Any other clothes are drawn on the
   phone, as before (pictures.js). */

/* In the lodge's own clothes: the pages with one picture of you at the top, and the face on the button at the top of a page. */
export const READY = ["face", "night-stand", "night-land", "night-cheer", "night-layback", "rink-hips", "glide", "cover-lts-freeskate"];
/* The two made-up skaters beside yours where an account starts (start.js): [picture, clothes]. */
export const START = [
  ["out-2", { toque: "#1f7a4f", jacket: "#1f7a4f", pants: "#1b1c3a", gloves: "#f4f4f0", skates: "#f4f4f0", skin: "#f0c7a8", hair: "#a0662c" }],
  ["out-0", { toque: "#a03a6a", jacket: "#d9508a", pants: "#3b2f6b", gloves: "#f4c04e", skates: "#f4f4f0", skin: "#7c4e33", hair: "#1e1611" }],
];
