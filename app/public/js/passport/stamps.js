/* Each rink's own stamp, as approved by the owner from design/passport.html (2026-11-29: "looks fine for now"): its own
   shape (round with a postage-stamp edge, a ticket, a hexagon, a shield), colour and small picture, with the rink's name
   and the first-visit date on it. Drawn as SVG on the phone; nothing here is sent anywhere. */

import { html, raw } from "../util.js";

const PAPER = "#fffaf0";
const FONT = `font-family="Atkinson Hyperlegible Next, -apple-system, system-ui, sans-serif" font-weight="800"`;

export const INK = {
  teal: { c: "#127a73", d: "#0b524d", l: "#c4ebe4" },
  berry: { c: "#a33b72", d: "#6e2049", l: "#f6d3e5" },
  blue: { c: "#1d659f", d: "#0f3f69", l: "#cfe6f7" },
  coral: { c: "#c8402f", d: "#7d2216", l: "#fbd9cf" },
  forest: { c: "#1f7a4f", d: "#114a2f", l: "#cdebd9" },
  gold: { c: "#a87a08", d: "#5e4300", l: "#fbefc9" },
};

/* Each rink on the list: shape, ink, picture, and the words on its stamp (short enough to fit). */
const RINKS = {
  kent: { shape: "seal", ink: "teal", art: "peaks", label: "KENT VALLEY ICE" },
  bremerton: { shape: "ticket", ink: "berry", art: "harbor", label: "BREMERTON ICE" },
  kraken: { shape: "shield", ink: "blue", art: "star", label: "KRAKEN ICEPLEX" },
  "snoking-renton": { shape: "hex", ink: "forest", art: "pines", label: "SNO-KING RENTON" },
  "snoking-snoqualmie": { shape: "seal", ink: "coral", art: "peaks", label: "SNO-KING SNOQUALMIE" },
  "snoking-kirkland": { shape: "ticket", ink: "teal", art: "pines", label: "SNO-KING KIRKLAND" },
  "tacoma-twin": { shape: "shield", ink: "coral", art: "star", label: "TACOMA TWIN RINKS" },
  sprinker: { shape: "hex", ink: "gold", art: "aurora", label: "SPRINKER" },
  bellevue: { shape: "seal", ink: "blue", art: "aurora", label: "BELLEVUE ICE RINK" },
  lynnwood: { shape: "ticket", ink: "forest", art: "star", label: "LYNNWOOD ICE" },
  olympicview: { shape: "hex", ink: "berry", art: "peaks", label: "OLYMPICVIEW ARENA" },
  everett: { shape: "shield", ink: "teal", art: "harbor", label: "EVERETT ICE" },
};
const SHAPES = ["seal", "ticket", "hex", "shield"], ARTS = ["peaks", "pines", "harbor", "star", "aurora"];

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/* The stamp for a rink. A rink not in the table still gets a steady one of its own, from its id. */
export function styleFor(rinkId, name = "") {
  const known = RINKS[rinkId];
  if (known) return { ...known, ink: INK[known.ink] };
  const h = hash(rinkId);
  const inks = Object.keys(INK);
  return { shape: SHAPES[h % 4], ink: INK[inks[(h >> 2) % inks.length]], art: ARTS[(h >> 5) % ARTS.length], label: String(name || rinkId).toUpperCase().slice(0, 20) };
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/* "2026-10-03" as "3 OCT 2026" (the date as the rink had it; no time zones involved). */
export function stampDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : "";
}
/* "2026-10-03" as "Saturday 3 October 2026". */
export function longDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return "";
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/* The plain avatar's colour, picked from the username (choosing it is still Suggested). Letters read at 5:1 or better. */
const AVATAR = [["#0e2347", "#fff"], ["#1d659f", "#fff"], ["#127a73", "#fff"], ["#1f7a4f", "#fff"], ["#a33b72", "#fff"],
                ["#c8402f", "#fff"], ["#f4c04e", "#0e2347"], ["#9fd3f5", "#0e2347"], ["#c9b8ff", "#0e2347"], ["#ffb3a7", "#0e2347"]];
export function avatarColours(username) {
  const [c, ink] = AVATAR[hash(username) % AVATAR.length];
  return { c, ink };
}

/* Small pictures, drawn around (0, 0) in a box about 90 wide. */
const ART = {
  peaks: (k) => `<path d="M-46 22 L-14 -26 L4 -2 L18 -20 L46 22 Z" fill="${k.d}"/><path d="M-14 -26 L-4 -11 L-10 -6 L-16 -12 L-22 -6 Z M18 -20 L26 -9 L20 -6 L15 -10 Z" fill="${PAPER}"/>
                 <ellipse cx="0" cy="28" rx="40" ry="8" fill="${k.l}"/><ellipse cx="0" cy="28" rx="27" ry="4.5" fill="none" stroke="${k.d}" stroke-width="2"/>`,
  pines: (k) => `<path d="M-46 26 Q0 14 46 26 L46 34 L-46 34 Z" fill="${k.l}"/>
                 ${[-24, 0, 24].map((x, i) => `<path d="M${x} ${-30 + (i === 1 ? -6 : 0)} L${x + 15} 2 L${x + 7} 2 L${x + 18} 22 L${x - 18} 22 L${x - 7} 2 L${x - 15} 2 Z" fill="${k.d}"/>`).join("")}
                 <circle cx="30" cy="-28" r="3" fill="${k.l}"/><circle cx="-34" cy="-18" r="2.4" fill="${k.l}"/>`,
  harbor: (k) => `<path d="M-6 -30 H6 L10 18 H-10 Z" fill="${k.d}"/><path d="M-8 -14 H8 M-9 0 H9" stroke="${PAPER}" stroke-width="4"/><path d="M-9 -38 H9 L6 -30 H-6 Z" fill="${k.d}"/>
                  <path d="M8 -36 L44 -46 L44 -26 Z" fill="${k.l}" opacity="0.9"/>
                  <path d="M-46 24 q8 -8 16 0 t16 0 t16 0 t16 0 t16 0 t16 0" fill="none" stroke="${k.d}" stroke-width="4" stroke-linecap="round"/>`,
  star: (k) => `<polygon points="0,-40 7,-7 40,0 7,7 0,40 -7,7 -40,0 -7,-7" fill="${k.d}"/><polygon points="0,-20 4,-4 20,0 4,4 0,20 -4,4 -20,0 -4,-4" fill="${k.l}"/>
                <circle cx="-30" cy="-28" r="3.5" fill="${k.d}"/><circle cx="32" cy="24" r="3" fill="${k.d}"/><circle cx="30" cy="-30" r="2.2" fill="${k.d}"/>`,
  aurora: (k) => `<path d="M-46 -8 C-26 -40 -6 -2 12 -26 S40 -30 46 -40" fill="none" stroke="${k.l}" stroke-width="9" stroke-linecap="round"/>
                  <path d="M-46 6 C-24 -22 -4 12 16 -10 S40 -14 46 -22" fill="none" stroke="${k.d}" stroke-width="5" stroke-linecap="round" opacity="0.8"/>
                  ${[-30, -10, 12, 32].map((x) => `<path d="M${x} 6 L${x + 9} 28 H${x - 9} Z" fill="${k.d}"/>`).join("")}`,
};

/* The stamp as SVG markup, built through the html tag (SECURITY.md section 4): the words and the date are escaped, the
   pictures are our own drawing, and the id is cut to letters, digits and dashes. */
export function stampSvg(style, date, id) {
  const sid = String(id).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 60) || "x";
  const k = style.ink, art = raw(ART[style.art](k)), label = style.label, when = String(date || "");
  const fit = (text, max, width) => raw(String(text).length > max ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : "");
  let body;
  if (style.shape === "seal") {
    const bites = raw(Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * Math.PI * 2; return `<circle cx="${(100 + Math.cos(a) * 97).toFixed(1)}" cy="${(100 + Math.sin(a) * 97).toFixed(1)}" r="6" fill="${PAPER}"/>`; }).join(""));
    const size = label.length <= 14 ? 15.5 : label.length <= 17 ? 13.5 : 12;
    body = html`<circle cx="100" cy="100" r="94" fill="${k.c}"/>${bites}
      <circle cx="100" cy="100" r="78" fill="none" stroke="${k.l}" stroke-width="2.5" stroke-dasharray="1 6" stroke-linecap="round"/>
      <circle cx="100" cy="100" r="54" fill="${k.l}"/>
      <clipPath id="c${sid}"><circle cx="100" cy="100" r="52"/></clipPath>
      <g clip-path="url(#c${sid})"><g transform="translate(100 104) scale(0.95)">${art}</g></g>
      <path id="tp${sid}" d="M34 100 A66 66 0 0 1 166 100" fill="none"/><path id="bp${sid}" d="M28 100 A72 72 0 0 0 172 100" fill="none"/>
      <text font-size="${size}" letter-spacing="${size > 14 ? 2 : 1.2}" fill="${PAPER}" ${raw(FONT)}><textPath href="#tp${sid}" startOffset="50%" text-anchor="middle">${label}</textPath></text>
      <text font-size="12.5" letter-spacing="2" fill="${PAPER}" ${raw(FONT)}><textPath href="#bp${sid}" startOffset="50%" text-anchor="middle">${when}</textPath></text>`;
  } else if (style.shape === "shield") {
    body = html`<path d="M100 8 L180 32 V92 C180 146 142 176 100 192 C58 176 20 146 20 92 V32 Z" fill="${k.c}"/>
      <path d="M100 22 L166 42 V92 C166 136 135 162 100 176 C65 162 34 136 34 92 V42 Z" fill="none" stroke="${k.l}" stroke-width="2.5"/>
      <text x="100" y="52" text-anchor="middle" font-size="11.5" letter-spacing="2" fill="${k.l}" ${raw(FONT)}>${when}</text>
      <circle cx="100" cy="94" r="36" fill="${k.l}"/><clipPath id="c${sid}"><circle cx="100" cy="94" r="34"/></clipPath>
      <g clip-path="url(#c${sid})"><g transform="translate(100 98) scale(0.66)">${art}</g></g>
      <path d="M18 128 H182 L170 142 L182 156 H18 L30 142 Z" fill="${k.d}"/><path d="M30 128 L42 120 H158 L170 128 Z" fill="${k.d}" opacity="0.7"/>
      <text x="100" y="147" text-anchor="middle" font-size="14" letter-spacing="1.5" fill="${PAPER}" ${raw(FONT)}${fit(label, 14, 136)}>${label}</text>`;
  } else if (style.shape === "ticket") {
    const words = label.split(" "), first = words[0], rest = words.slice(1).join(" ");
    const name = rest
      ? html`<text x="132" y="101" text-anchor="middle" font-size="18" letter-spacing="1" fill="${PAPER}" ${raw(FONT)}${fit(first, 8, 104)}>${first}</text><text x="132" y="123" text-anchor="middle" font-size="18" letter-spacing="1" fill="${PAPER}" ${raw(FONT)}${fit(rest, 8, 104)}>${rest}</text>`
      : html`<text x="132" y="112" text-anchor="middle" font-size="18" fill="${PAPER}" ${raw(FONT)}${fit(first, 8, 104)}>${first}</text>`;
    body = html`<path d="M14 40 H186 a10 10 0 0 1 10 10 V86 a14 14 0 0 0 0 28 V150 a10 10 0 0 1 -10 10 H14 a10 10 0 0 1 -10 -10 V114 a14 14 0 0 0 0 -28 V50 a10 10 0 0 1 10 -10 Z" fill="${k.c}"/>
      <line x1="70" y1="48" x2="70" y2="152" stroke="${k.l}" stroke-width="2.5" stroke-dasharray="5 5"/>
      <circle cx="38" cy="100" r="25" fill="${k.l}"/><clipPath id="c${sid}"><circle cx="38" cy="100" r="23"/></clipPath>
      <g clip-path="url(#c${sid})"><g transform="translate(38 102) scale(0.48)">${art}</g></g>
      <text x="132" y="74" text-anchor="middle" font-size="10.5" letter-spacing="2.5" fill="${k.l}" ${raw(FONT)}>ADMIT ONE</text>
      ${name}
      <text x="132" y="146" text-anchor="middle" font-size="11" letter-spacing="2" fill="${k.l}" ${raw(FONT)}>${when}</text>`;
  } else {
    body = html`<polygon points="100,6 182,53 182,147 100,194 18,147 18,53" fill="${k.c}" stroke="${k.c}" stroke-width="6" stroke-linejoin="round"/>
      <polygon points="100,22 168,61 168,139 100,178 32,139 32,61" fill="none" stroke="${k.l}" stroke-width="2.5" stroke-linejoin="round"/>
      <text x="100" y="60" text-anchor="middle" font-size="10.5" letter-spacing="1.5" fill="${k.l}" ${raw(FONT)}>${when}</text>
      <rect x="58" y="68" width="84" height="60" rx="10" fill="${k.l}"/><clipPath id="c${sid}"><rect x="60" y="70" width="80" height="56" rx="8"/></clipPath>
      <g clip-path="url(#c${sid})"><g transform="translate(100 101) scale(0.68)">${art}</g></g>
      <path d="M22 134 H178 L170 145 L178 156 H22 L30 145 Z" fill="${k.d}"/>
      <text x="100" y="150" text-anchor="middle" font-size="13" letter-spacing="1" fill="${PAPER}" ${raw(FONT)}${fit(label, 13, 128)}>${label}</text>`;
  }
  return html`<svg viewBox="0 0 200 200" role="img" aria-label="${label}, first visit ${when}"><g filter="url(#ink)">${body}</g></svg>`;
}
