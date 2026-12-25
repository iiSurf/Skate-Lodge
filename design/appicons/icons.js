/* Each icon put together: its background, its mirror in the ice, the 3-D thing (icons.py), and a little light. window.ICONS holds
   each finished picture, 1024 wide. ?d=<folder with icons.py's pictures> (served by icons.mjs). */
const N = 1024, img = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(u)); i.src = u; });
const cv = (w = N, h = N) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
const grad = (g, stops, x0 = 0, y0 = 0, x1 = 0, y1 = N) => { const f = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => f.addColorStop(Array.isArray(c) ? c[0] : i / (stops.length - 1), Array.isArray(c) ? c[1] : c)); return f; };
const glow = (g, x, y, r, c, a = 1, sy = 1) => { g.save(); g.translate(x * N, y * N); g.scale(1, sy); const f = g.createRadialGradient(0, 0, 0, 0, 0, r * N); for (let i = 0; i <= 8; i++) f.addColorStop(i / 8, c + Math.round(255 * a * (1 - i / 8) ** 1.9).toString(16).padStart(2, "0")); g.fillStyle = f; g.fillRect(-2 * N, -2 * N / sy, 4 * N, 4 * N / sy); g.restore(); };
const rnd = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
const stars = (g, n, low = .5) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(255,255,255,${.35 + .6 * rnd(i + 9)})`; g.beginPath(); g.arc(rnd(i) * N, rnd(i + 50) * N * low, 2 + 3.5 * rnd(i + 99), 0, 7); g.fill(); } };
/* Northern lights: soft curtains hanging from a wave. */
const aurora = (g, y, high, colors, a = 1) => { const [c, q] = cv(); for (let x = 0; x < N; x += 3) { const u = x / N, top = (y + .07 * Math.sin(u * 5.2 + .6) + .03 * Math.sin(u * 12)) * N, h = high * N * (.75 + .25 * Math.sin(u * 21) * Math.sin(u * 47)), f = q.createLinearGradient(0, top - h, 0, top + 18); f.addColorStop(0, colors[2] + "00"); f.addColorStop(.45, colors[1] + "66"); f.addColorStop(.9, colors[0] + "ee"); f.addColorStop(1, colors[0] + "00"); q.fillStyle = f; q.fillRect(x, top - h, 3.5, h + 20); } g.save(); g.globalAlpha = a; g.filter = "blur(9px)"; g.globalCompositeOperation = "screen"; g.drawImage(c, 0, 0); g.restore(); };
/* A figure eight just drawn on the ice, seen from above and a little behind: bright where the blade is, fading where it began. */
function eight(g) {
  const P = (k) => { const a = -Math.PI / 2 + k * 2 * Math.PI, x = Math.cos(a) * Math.sin(a) * -1.18, y = -Math.sin(a), d = 1 / (1.25 + y * .34); return [N * (.5 + x * .56 * d), N * (.435 - y * .365 * d), d]; }, n = 420, from = .03, to = .985;
  const run = (w, col, blur) => { g.save(); if (blur) g.filter = `blur(${blur}px)`; g.globalCompositeOperation = "screen"; g.lineCap = "round"; for (let i = 0; i < n; i++) { const k = from + (to - from) * i / n, [x, y, d] = P(k), [x2, y2] = P(k + (to - from) / n * 1.2), u = i / n; g.strokeStyle = col(u); g.lineWidth = w * d * (.35 + .65 * Math.min(1, u * 1.6)); g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); } g.restore(); };
  const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), hue = (u) => (u < .5 ? mixc([140, 84, 255], [54, 140, 255], u * 2) : mixc([54, 140, 255], [90, 255, 226], u * 2 - 1)), al = (u) => Math.min(1, .16 + u * 1.25);
  run(120, (u) => `rgba(${hue(u)},${.32 * al(u)})`, 34); run(74, (u) => `rgba(${hue(u)},${.9 * al(u)})`, 5); run(26, (u) => `rgba(255,255,255,${.95 * al(u)})`, 2);
  const [x, y] = P(to); glow(g, x / N, y / N, .17, "#9ffff0", .95); glow(g, x / N, y / N, .055, "#ffffff", 1); g.save(); g.translate(x, y); g.fillStyle = "#fff"; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 15 : i % 4 ? 74 : 104, a = i * Math.PI / 4; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.shadowColor = "#7ffff0"; g.shadowBlur = 24; g.fill(); g.restore();
}
/* name, what it's called, and its background. ice: how strong the mirror is, and where the ice begins. */
export const LIST = [
  { id: "skate", name: "Skate", bg: (g) => { g.fillStyle = grad(g, ["#5b2df2", "#2c52ff", "#1f8bff"]); g.fillRect(0, 0, N, N); glow(g, .5, .46, .62, "#8fc0ff", .8); glow(g, .5, .92, .6, "#bfe6ff", .75, .3); }, ice: .34 },
  { id: "black", name: "Black skate", bg: (g) => { g.fillStyle = grad(g, ["#ff3f7f", "#ff6a86", "#ff9f7a"]); g.fillRect(0, 0, N, N); glow(g, .5, .44, .6, "#ffd6d0", .85); glow(g, .5, .92, .6, "#fff0e0", .75, .3); }, ice: .3 },
  { id: "lodge", name: "Lodge", bg: (g) => { g.fillStyle = grad(g, ["#080c33", "#1a2170", "#4657cf"]); g.fillRect(0, 0, N, N); stars(g, 26, .4); aurora(g, .36, .34, ["#46f0c8", "#4fb8ff", "#a77bff"]); }, top: (g) => { glow(g, .4, .7, .3, "#ffb347", .26); } },
  { id: "initial", name: "The S", bg: (g) => { g.fillStyle = grad(g, ["#ffffff", "#f1f6ff", "#cfe0ff"]); g.fillRect(0, 0, N, N); glow(g, .5, .95, .6, "#ffffff", .9, .3); }, ice: .3 },
  { id: "eight", name: "Figure eight", bg: (g) => { g.fillStyle = grad(g, ["#050822", "#101a66", "#1c2f9c"]); g.fillRect(0, 0, N, N); glow(g, .5, .62, .62, "#3f6bff", .5); g.save(); g.strokeStyle = "rgba(190,215,255,.13)"; g.lineWidth = 3; for (let i = 0; i < 16; i++) { const y = N * (.16 + .84 * rnd(i + 3)), x = N * rnd(i + 21); g.beginPath(); g.moveTo(x - 190, y); g.quadraticCurveTo(x, y - 60 * (rnd(i) - .3), x + 210, y + 50 * (rnd(i + 7) - .5)); g.stroke(); } g.restore(); }, flat: eight },
  { id: "spiral", name: "Spiral", bg: (g) => { g.fillStyle = grad(g, ["#1b0f55", "#5a35d8", "#9d6bff"]); g.fillRect(0, 0, N, N); aurora(g, .5, .46, ["#ff7fd0", "#8f6bff", "#46d8ff"], .8); glow(g, .5, .95, .6, "#f2dcff", .8, .3); }, ice: .34 },
  { id: "penguin", name: "Penguin", bg: (g) => { g.fillStyle = grad(g, ["#7fdcff", "#3fbcff", "#1f8ff2"]); g.fillRect(0, 0, N, N); glow(g, .5, .5, .66, "#e9fbff", .8); } },
  { id: "fox", name: "Fox", bg: (g) => { g.fillStyle = grad(g, ["#0f7f78", "#149a86", "#0a5f66"]); g.fillRect(0, 0, N, N); glow(g, .5, .46, .64, "#9ff5d0", .72); } },
  { id: "skater", name: "Skater", bg: (g) => { g.fillStyle = grad(g, ["#ffe06a", "#ffc02e", "#ff9a1f"]); g.fillRect(0, 0, N, N); glow(g, .5, .48, .64, "#fffbe0", .85); } },
  { id: "uwfs", name: "UW Figure Skating", svg: true },
];
const D = new URLSearchParams(location.search).get("d") || "/pics";
/* round: for a phone that cuts icons into a circle (Android): the thing a little smaller, so nothing of it is cut off. The lodge
   stands on ice that runs to the edges and fits as it is. */
export async function icon(k, round = false) {
  const [c, g] = cv(); g.imageSmoothingQuality = "high";
  if (k.svg) { let t = await (await fetch("/design/appicons/uwfs.svg")).text(); if (round) t = t.replace('<g fill="url(#gold)">', '<g transform="translate(122 100.5) scale(.8) translate(-122 -100.5)"><g fill="url(#gold)">').replace("</svg>", "</g></svg>"); g.drawImage(await img(URL.createObjectURL(new Blob([t], { type: "image/svg+xml" }))), 0, 0, N, N); return c; }
  k.bg(g); if (round && k.id !== "lodge") { g.translate(N * .1, N * .1); g.scale(.8, .8); } if (k.flat) { k.flat(g); return c; }
  const o = await img(`${D}/${k.id}.png`);
  if (k.ice) { const [m, q] = cv(); q.drawImage(await img(`${D}/${k.id}-ice.png`), 0, 0, N, N); q.globalCompositeOperation = "destination-in"; q.fillStyle = grad(q, [[0, "#000"], [.8, "#000"], [1, "#0000"]]); q.fillRect(0, 0, N, N); g.save(); g.globalAlpha = k.ice; g.filter = "blur(5px)"; g.drawImage(m, 0, 0); g.restore(); }
  else { g.save(); g.shadowColor = "rgba(20,24,70,.28)"; g.shadowBlur = 44; g.shadowOffsetY = 24; g.drawImage(o, 0, 0, N, N); g.restore(); }
  g.drawImage(o, 0, 0, N, N); k.top?.(g); return c;
}
const el = (t, c, w) => { const n = document.createElement(t); if (c) n.className = c; if (w) n.textContent = w; return n; };
/* The five the owner picked (2026-12-24): the only ones in the app. */
export const PICKED = ["skate", "black", "lodge", "eight", "uwfs"];
/* Every size the app needs, each made smaller by halves so small ones stay crisp: "skate-180.png", "skate.webp", "skate-round.png". */
const sized = (c, n) => { let a = c; while (a.width / 2 >= n) { const [b, g] = cv(a.width / 2, a.width / 2); g.imageSmoothingQuality = "high"; g.drawImage(a, 0, 0, b.width, b.width); a = b; } const [b, g] = cv(n, n); g.imageSmoothingQuality = "high"; g.drawImage(a, 0, 0, n, n); return b; };
window.SIZES = async (id) => { const k = LIST.find((x) => x.id === id), c = await icon(k), r = await icon(k, true); return { ...Object.fromEntries([180, 192, 512].map((n) => [`${id}-${n}.png`, sized(c, n).toDataURL("image/png")])), [`${id}-round.png`]: sized(r, 512).toDataURL("image/png"), [`${id}.webp`]: sized(c, 320).toDataURL("image/webp", .92) }; }; window.PICKED = PICKED;
window.ICONS = {}; const pics = {};
for (const k of LIST) { const c = await icon(k); ICONS[k.id] = () => c.toDataURL("image/png"); pics[k.id] = URL.createObjectURL(await new Promise((ok) => c.toBlob(ok))); }
const pic = (id, cls = "") => Object.assign(el("img", cls), { src: pics[id], alt: "" });
/* The picture for the owner: all ten large; the pick screen; and a Home Screen at its real size. */
const big = el("section", "big"); for (const k of LIST) { const d = el("div"); d.append(pic(k.id), el("b", "", k.name)); big.append(d); } document.body.append(el("h1", "", "App icons"), big);
const row = el("section", "row"), old = el("div", "old"); old.append(el("h2", "", "UWFS, before and after")); const two = el("div", "two"); two.append(Object.assign(new Image(), { src: "/design/appicons/uwfs-before.svg" }), pic("uwfs")); old.append(two); const sm = el("div", "small"); sm.append(el("h2", "", "On a phone")); const ph = el("div", "phone"); LIST.forEach((k) => { const d = el("div"); d.append(pic(k.id), el("span", "", "Skate Lodge")); ph.append(d); }); sm.append(ph); row.append(old, sm); document.body.append(row);
await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); document.title = "ready";
