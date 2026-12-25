/* hatch.html?id=fox : both kinds side by side. &one=white : one phone alone. &eggs : every egg in both kinds. window.H.draw(t). */
import { hatch, AT, EGG } from "./hatch.js";
const q = new URLSearchParams(location.search), id = q.get("id") || "fox", el = (t, c, w) => { const n = document.createElement(t); if (c) n.className = c; if (w) n.textContent = w; return n; }, cl = (x) => Math.min(1, Math.max(0, x)), ease = (t) => (t = cl(t), t * t * (3 - 2 * t));
if (q.has("eggs")) {
  document.body.className = "eggs"; const ids = Object.keys(EGG).slice(0, +(q.get("n") || 8));
  for (const kind of ["white", "color"]) { document.body.append(el("h1", "", kind === "white" ? "A. White eggs, each buddy's own light" : "B. Colored eggs, golden light")); for (const k of ids) { const i = el("i"), c = el("canvas"); i.append(c); document.body.append(i); const h = hatch(c, k, { eggs: kind, dpr: 2, view: { fov: 25, y: .62, far: 3.9, up: .35 } }); h.draw(3.42); const m = new Image(); m.src = c.toDataURL(); h.renderer.dispose(); h.renderer.forceContextLoss(); i.replaceChildren(m); await m.decode(); } }
} else {
  const kinds = q.get("one") ? [q.get("one")] : ["white", "color"], all = []; if (q.get("one")) document.body.className = "one";
  for (const kind of kinds) {
    const side = el("div", "side"), ph = el("div", "ph"), c = el("canvas"), h2 = el("h2"), p = el("p", "", "Your new buddy"), go = el("div", "go", "Skate together"), no = el("div", "no", "Later"), tap = el("div", "tap", "Tap the egg"), dot = el("div", "dot");
    side.append(el("div", "cap", kind === "white" ? "A. White egg, buddy's own light" : "B. Colored egg, golden light"), ph); ph.append(c, h2, p, go, no, tap, dot); document.body.append(side); const h = hatch(c, id, { eggs: kind }); h2.textContent = h.name;
    all.push((t) => { h.draw(t); const n = ease((t - AT.name) / .5); h2.style.opacity = p.style.opacity = n; h2.style.transform = `translateY(${(1 - n) * 22}px)`; go.style.opacity = no.style.opacity = ease((t - AT.name - .5) / .5); go.style.transform = `translateY(${(1 - ease((t - AT.name - .5) / .5)) * 30}px)`; tap.style.opacity = ease((t - .7) / .4) * (1 - ease((t - AT.taps[2]) / .3)); const x = Math.max(...AT.taps.map((a) => (t >= a - .1 ? -Math.abs(t - a) : -9))), k = x > -.45 ? -x : 9; dot.style.opacity = k > .45 ? 0 : 1 - k / .45; dot.style.transform = `scale(${.6 + k * 1.5})`; });
  }
  window.H = { draw: (t) => all.forEach((f) => f(t)), END: AT.END };
  H.draw(0);
}
document.title = "ready";
