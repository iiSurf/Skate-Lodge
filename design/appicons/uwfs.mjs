/* The team's logo, drawn as clean shapes (a drawing, 2026-12-24). UW is as traced on 2026-12-03. The ring's letters are drawn again:
   the first trace borrowed a phone font, and the real ones are square, one line wide, with a foot and a cap on the I. They sit on
   a circle round (153.2, 95.95), measured from the team's picture. node design/appicons/uwfs.mjs : writes uwfs.svg and uwfs-trace.svg. */
import { writeFileSync } from "node:fs";
const h = 9.9, base = 34.25, at = (n) => (n * h).toFixed(2), Y = (y) => (-y).toFixed(2);
const L = {
  F: [6.4, (w) => `M0 0V${Y(h)}H${w}M0 ${Y(h * .5)}H${w - .5}`], I: [4.6, (w) => `M0 0H${w}M0 ${Y(h)}H${w}M${w / 2} 0V${Y(h)}`],
  G: [7.6, (w) => `M${w - .1} ${Y(h - 1.5)}Q${w - 1.2} ${Y(h)} ${w - 2.8} ${Y(h)}H2.5Q0 ${Y(h)} 0 ${Y(h - 2.5)}V-2.5Q0 0 2.5 0H${w}V${Y(h * .47)}H${w * .5}`],
  U: [7.4, (w) => `M0 ${Y(h)}V-2.4Q0 0 2.4 0H${w - 2.4}Q${w} 0 ${w} -2.4V${Y(h)}`], R: [6.9, (w) => `M0 0V${Y(h)}H${w - 2}Q${w} ${Y(h)} ${w} ${Y(h - 2)}V${Y(h * .42 + 1.8)}Q${w} ${Y(h * .42)} ${w - 1.8} ${Y(h * .42)}H0M${w * .6} ${Y(h * .42)}L${w + .2} 0`],
  E: [6.6, (w) => `M${w} ${Y(h)}H0V0H${w}M0 ${Y(h * .5)}H${w - .5}`], S: [7, (w) => `M${w - .2} ${Y(h)}H2.3Q0 ${Y(h)} 0 ${Y(h - 2.2)}V${Y(h * .5 + 2.2)}Q0 ${Y(h * .5)} 2.3 ${Y(h * .5)}H${w - 2.3}Q${w} ${Y(h * .5)} ${w} ${Y(h * .5 - 2.2)}V-2.2Q${w} 0 ${w - 2.3} 0H0`],
  K: [7.1, (w) => `M0 0V${Y(h)}M${w - .5} ${Y(h)}L0 ${Y(h * .36)}M${w * .34} ${Y(h * .55)}L${w} 0`], A: [8, (w) => `M0 0L${w / 2 - .8} ${Y(h)}H${w / 2 + .8}L${w} 0M${w * .15} ${Y(h * .32)}H${w * .85}`], T: [7.6, (w) => `M0 ${Y(h)}H${w}M${w / 2} ${Y(h)}V0`], N: [7, (w) => `M0 0V${Y(h)}L${w} 0V${Y(h)}`],
};
const RING = [["F", -151.2], ["I", -137.2], ["G", -122.6], ["U", -102], ["R", -83], ["E", -65.2], ["S", -39], ["K", -20.2], ["A", -2], ["T", 15.4], ["I", 29], ["N", 45], ["G", 64.2]];
export const ring = RING.map(([k, a]) => { const [w, d] = L[k]; return `<path transform="translate(153.2 95.95) rotate(${(a + 90).toFixed(1)}) translate(${(-w / 2).toFixed(2)} ${-base})" d="${d(w)}"/>`; }).join("");
export const UW = '<path d="M46 102V127A21 21 0 0 0 88 127V92H77V127A10.500 10.500 0 0 1 56.500 127V102Z"/><path d="M90.500 102H101L107.500 120L119.500 92H129.500L142 120L148.800 102H159L141.500 148L124.500 106L108 148Z"/>'.replaceAll(".500", ".5").replaceAll(".800", ".8");
const svg = (box, bg, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="1024" height="1024"><title>UW Figure Skating</title>${extra}${bg}<g fill="url(#gold)">${UW}</g><g fill="none" stroke="#fbf4ff" stroke-width="1.9" stroke-linejoin="round">${ring}</g></svg>`;
const flat = '<defs><linearGradient id="gold"><stop stop-color="#f3e3a5"/></linearGradient></defs>';
writeFileSync(new URL("uwfs-trace.svg", import.meta.url), svg("0 0 225 225", '<rect width="225" height="225" fill="#663994"/>', flat));
/* The icon: the same logo, in the middle and larger, on the same purple with a little light in it. */
const S = 196, X = 122 - S / 2, T = 100.5 - S / 2, all = `x="${X}" y="${T}" width="${S}" height="${S}"`;
writeFileSync(new URL("uwfs.svg", import.meta.url), svg(`${X} ${T} ${S} ${S}`, `<rect ${all} fill="url(#p)"/><rect ${all} fill="url(#q)"/>`, `<defs><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b45b8"/><stop offset="1" stop-color="#4c2380"/></linearGradient><radialGradient id="q" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#b07cf0" stop-opacity=".5"/><stop offset="1" stop-color="#b07cf0" stop-opacity="0"/></radialGradient><linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="0" y1="92" x2="0" y2="148"><stop offset="0" stop-color="#fff3c0"/><stop offset="1" stop-color="#f0d583"/></linearGradient></defs>`));
