/* A drawn picture for a thing on a team order that has no photo (design/new-look-more-club.jpg): its shape and its colour
   come from its name, "Crewneck, purple". Our own drawings, never a shop's picture. */
const COLOURS = [["navy", "#26365e"], ["purple", "#5b35b5"], ["violet", "#5b35b5"], ["gold", "#d99a00"], ["yellow", "#e0a800"], ["black", "#1b1c3a"], ["white", "#f4f5fa"], ["cream", "#efe6d2"], ["gray", "#7d879f"], ["grey", "#7d879f"], ["pink", "#d9508a"], ["red", "#c23a3a"], ["burgundy", "#7a2440"], ["maroon", "#7a2440"], ["teal", "#127a73"], ["green", "#1f7a4f"], ["blue", "#2b5fd9"], ["orange", "#d9702a"], ["brown", "#7a4d2f"]];
const SHAPES = [
  ["pants", /pant|legging|tight|short|jogger|trouser|sweatpant/i, "#1b1c3a", "M24 10h32l4 60H46l-6-38-6 38H20z", ["M23.500 20 21 63M56.500 20 59 63"]],
  ["jacket", /jacket|coat|zip|hood|crew|sweat|fleece|vest|warm/i, "#26365e", "M28 10 9 23l7 15 6-4v36h36V34l6 4 7-15-19-13c-3 6-21 6-24 0z", ["M40 15.500V70", "M25 34v36M55 34v36"]],
  ["hat", /hat|beanie|toque|cap|headband/i, "#5b35b5", "M18 52c0-17 9-28 22-28s22 11 22 28v10H18z", ["M18 52h44"]],
  ["bag", /bag|backpack|tote/i, "#26365e", "M18 28h44l4 40H14z", ["M30 34V24c0-14 20-14 20 0v10"]],
  ["glove", /glove|mitten/i, "#1b1c3a", "M26 70V32c0-12 22-12 22 0v10c4-7 12-3 9 4l-9 17v7z", ["M26 60h22"]],
  ["tee", /./, "#5b35b5", "M28 11 10 24l7 14 6-4v35h34V34l6 4 7-14-18-13c-3 6-21 6-24 0z", ["M31 41h18"]],
];
const GOLD = "#f7c948";
export const kindOf = (name) => SHAPES.find(([, is]) => is.test(name || "")) || SHAPES.at(-1);
export const colourOf = (name) => COLOURS.find(([word]) => new RegExp(`\\b${word}\\b`, "i").test(name || ""))?.[1] || null;

const NS = "http://www.w3.org/2000/svg";
const shape = (tag, set) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(set)) n.setAttribute(k, v);
  return n;
};
export function garment(name) {
  const [, , usual, body, trims] = kindOf(name), fill = colourOf(name) || usual, svg = shape("svg", { viewBox: "0 0 80 80", "aria-hidden": "true" });
  svg.append(shape("path", { d: body, fill, stroke: "rgba(18, 22, 43, 0.16)", "stroke-width": 1.5, "stroke-linejoin": "round" }),
    /* Gold on gold would be no line at all. */
    ...trims.map((d) => shape("path", { d, fill: "none", stroke: /^#(d99a00|e0a800|f4f5fa|efe6d2)$/.test(fill) ? "#5b35b5" : GOLD, "stroke-width": 3, "stroke-linecap": "round" })));
  return svg;
}
