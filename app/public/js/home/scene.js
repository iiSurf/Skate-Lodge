/* The village, spread out for a wide window (design/desktop/1-home-side-menu.jpg and 8-welcome-signed-out.jpg): the same
   houses, trees, peaks and pond as the phone's picture, in the theme's own village colours (css/home.css). Made of
   numbers written here, nothing from anyone. */

const pine = (x, y, h, c) => `<path class="${c}" d="M${x - h * 0.33} ${y}l${h * 0.33}-${h}l${h * 0.33} ${h}z"/>`;
const house = (x, y) => `<g transform="translate(${x} ${y})"><path class="v-wall" d="M8 26h104v56H8z"/><path class="v-roof" d="M-6 32 60-12l66 44z"/><path class="v-top" d="M6 24 60-12l54 36-20-5-16-10-16 6-18-8-16 13z"/><rect class="v-glow" x="22" y="42" width="24" height="20" rx="3"/><rect class="v-glow" x="76" y="42" width="24" height="20" rx="3"/><path class="v-roof" d="M50 82V56a11 11 0 0 1 22 0v26z"/></g>`;

export function scene(w, h) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="v-wide" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<g class="v-aurora"><path d="M0 90C160 20 330 130 520 60S860 110 ${w} 40" stroke="#5ff2c9" stroke-width="30" opacity=".38"/><path d="M0 130C200 70 380 160 600 100S920 140 ${w} 88" stroke="#b58cff" stroke-width="22" opacity=".4"/></g>
<g class="v-top v-flakes">${Array.from({ length: 46 }, (_, i) => `<circle cx="${(i * 197) % w}" cy="${Math.round((i * 71) % (h * 0.6))}" r="${(1.2 + (i % 3) * 0.6).toFixed(1)}"/>`).join("")}</g>
<path class="v-peak" d="M${w * 0.3} ${h - 120}l150-130 70 60 90-96 170 166zM${w * 0.58} ${h - 120}l130-112 64 50 96-86 180 148z"/><path class="v-cap" d="M${w * 0.3 + 150} ${h - 250}l-34 30 24-4 14 12 18-14zM${w * 0.3 + 310} ${h - 286}l-34 36 22-6 16 14 20-12 14 8z"/>
<path class="v-snow2" d="M0 ${h - 130}c200-34 ${w * 0.4}-4 ${w * 0.6}-20s${w * 0.3} 6 ${w * 0.4}-8v160H0z"/>${house(w * 0.44, h - 200)}${house(w * 0.74, h - 212)}
${[[0.05, 130], [0.13, 96], [0.4, 84], [0.63, 84], [0.69, 104], [0.93, 104], [0.985, 140]].map(([x, s], i) => pine(w * x, h - 112, s, i % 2 ? "v-pine2" : "v-pine")).join("")}
<path class="v-snow" d="M0 ${h - 104}q${w / 2}-26 ${w} 0v110H0z"/><ellipse class="v-rim" cx="${w / 2}" cy="${h - 40}" rx="${w * 0.4}" ry="52"/><ellipse class="v-ice" cx="${w / 2}" cy="${h - 42}" rx="${w * 0.385}" ry="45"/><path class="v-glint" d="M${w * 0.24} ${h - 48}q${w * 0.13}-24 ${w * 0.26}-2t${w * 0.24}-6"/></svg>`;
  return document.importNode(new DOMParser().parseFromString(svg, "image/svg+xml").documentElement, true);
}
