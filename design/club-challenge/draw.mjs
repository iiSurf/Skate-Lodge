/* The weekly club challenge, drawn on the app's own pages (a drawing, 2026-12-25; nothing here is in the app). The prize is a
   stuffed animal your skater holds (the owner's idea). Used by the agent's picture tool: it opens /club?ch=card, page, toss, hug,
   giant or close, /home?ch=home, /wardrobe?ch=toys or /pond?ch=pond with made-up people, and this puts the drawing in the page. The numbers
   follow the rule in ROADMAP.md: 17 usually skate, so the goal is 3,740. */
import { readFileSync } from "node:fs";
const ART = new URL("./art/", import.meta.url), css = readFileSync(new URL("./challenge.css", import.meta.url), "utf8");
export default async function draw(p) {
  const what = new URL(p.url()).searchParams.get("ch");
  const names = "teddy teddy-stand bunny lamb elephant orca puppy dino moose octopus s-home s-pond s-toss s-hug s-giant s-wardrobe s-wide".split(" ");
  const art = Object.fromEntries(names.map((n) => [n, "data:image/webp;base64," + readFileSync(new URL(n + ".webp", ART)).toString("base64")]));
  await p.evaluate(([what, art, css]) => {
    const sheet = new CSSStyleSheet(); sheet.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const $ = (s) => document.querySelector(s), wide = innerWidth > 999, img = (n, c = "") => `<img class="${c}" src="${art[n]}" alt="">`;
    /* A string of lanterns, one for each skater this week, up to as many as usual or more. */
    const lanterns = (lit, all, W, H = 92, r = 9) => {
      const sag = (t) => 12 + Math.sin(Math.PI * ((t * 3) % 1)) * (H * 0.32), out = [];
      let line = `M0 ${sag(0)}`; for (let i = 1; i <= 90; i++) line += ` L${(i / 90) * W} ${sag(i / 90).toFixed(1)}`;
      for (let i = 0; i < all; i++) { const t = (i + 0.5) / all, x = t * W, y = sag(t), on = i < lit;
        out.push(`${on ? `<circle cx="${x}" cy="${y + 15}" r="${r * 2.6}" fill="url(#glow)"/>` : ""}<path d="M${x} ${y}v6" stroke="#1a1f45" stroke-width="1.6"/><rect x="${x - r * 0.42}" y="${y + 4}" width="${r * 0.84}" height="3.4" rx="1.4" fill="${on ? "#7a3d12" : "#3b4478"}"/><ellipse cx="${x}" cy="${y + 7 + r * 0.95}" rx="${r * 0.82}" ry="${r}" fill="${on ? "url(#lit)" : "rgba(190,205,255,.2)"}" stroke="${on ? "#ffdf8e" : "rgba(210,222,255,.55)"}" stroke-width="1.2"/>${on ? `<ellipse cx="${x}" cy="${y + 7 + r * 0.95}" rx="${r * 0.3}" ry="${r * 0.62}" fill="#fff6d0" opacity=".9"/>` : ""}`); }
      return `<svg class="ch-lan" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><radialGradient id="glow"><stop offset="0" stop-color="#ffc24a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb02e" stop-opacity="0"/></radialGradient><linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd873"/><stop offset="1" stop-color="#ff9a2e"/></linearGradient></defs><path d="${line}" fill="none" stroke="#1a1f45" stroke-width="2"/>${out.join("")}</svg>`;
    };
    const one = (on) => `<svg class="ch-one" viewBox="0 0 26 34" aria-hidden="true"><path d="M13 0v6" stroke="#7a3d12" stroke-width="2"/><rect x="8.500" y="5" width="9" height="4" rx="1.6" fill="#7a3d12"/><ellipse cx="13" cy="20" rx="9.500" ry="11.500" fill="#ffab38" stroke="#ffcf6b" stroke-width="1.500"/><ellipse cx="13" cy="20" rx="3.600" ry="7.500" fill="#fff1bd"/><rect x="9.500" y="30" width="7" height="3" rx="1.300" fill="#7a3d12"/></svg>`;
    const bar = (n) => `<div class="ch-bar"><i data-w="${n}"></i></div>`;
    const rnd = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5; return x - Math.floor(x); };
    const flakes = (n, gold) => Array.from({ length: n }, (_, i) => `<i class="ch-fl${gold ? " is-gold" : ""}" data-x="${rnd(i) * 100}" data-y="${rnd(i + 500) * 60}" data-s="${2 + rnd(i + 900) * 5}"></i>`).join("");
    const main = $("main");
    const put = (html, over) => { const d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; };
    if (what === "card") {
      const card = put(`<a class="ch-card" href="#">${lanterns(14, 17, wide ? 1068 : 358, wide ? 84 : 74, wide ? 9 : 7.4)}
        <div class="ch-in"><div class="ch-l"><p class="ch-k">Club challenge</p><p class="ch-big">62<small>%</small></p><p class="ch-t">Win the teddy bear</p>${wide ? `${bar(62)}<p class="ch-s"><b>1,424 XP</b> to go</p>` : ""}</div>${wide ? `<div class="ch-mid"><div><b>14</b>skated</div><div><b>×1.8</b>boost</div><div><b>3</b>days left</div></div>` : ""}<div class="ch-pic">${img("teddy-stand")}</div></div>
        ${wide ? "" : `<div class="ch-foot">${bar(62)}<p><span><b>14</b> skated</span><span><b>3</b> days left</span></p></div>`}</a>`);
      $(".cl-life").before(card); card.dataset.col = "full";
    }
    const shelf = `<div class="lk-h"><h2>Our stuffed animals</h2><b class="ch-n">3 won</b></div><div class="ch-shelf">${wide ? `<div class="is-next">${img("orca")}<b>Next week</b></div>` : ""}<div>${img("bunny")}<b>Dec 14</b></div><div class="is-gold">${img("lamb")}<b>Giant, Dec 7</b></div><div>${img("elephant")}<b>Nov 30</b></div></div>`;
    if (what === "page") {
      document.body.classList.add("ch-on"); $("#club-h").textContent = "Club challenge"; $("#club-logo").hidden = true; $("#club-faces")?.remove(); $("#club-back").hidden = false; document.querySelector(".top .pn")?.remove();
      const to = `<section class="lk-card ch-to"><div class="ch-row"><p class="ch-xp">1,424<small>XP to go</small></p><p class="ch-days"><b>3</b>days left</p></div>${bar(62)}</section>`;
      const two = `<div class="ch-two"><section class="lk-card"><p class="ch-h">${one()}<b>14</b></p><p class="ch-w">skated this week</p><p class="ch-note"><b>×1.8</b>3 more make it ×2</p></section><section class="lk-card"><p class="ch-h"><span class="ch-ring"></span><b>95</b></p><p class="ch-w">XP from you</p><p class="ch-note is-in"><b>✓</b>You're in</p></section></div>`;
      const prize = `<section class="lk-card ch-prize">${img("teddy")}<div><p class="ch-k">The prize</p><h2>Teddy bear</h2><p>Your skater holds it, hugs it and spins with it. Skate this week to get one.</p></div></section>`;
      main.replaceChildren(put(`<div class="ch-page"><div class="ch-stage">${flakes(26)}${lanterns(14, 17, wide ? 1128 : 390, wide ? 120 : 96, wide ? 12 : 9)}${img("teddy-stand", "ch-hero")}</div><div class="ch-body">${wide ? `<div class="ch-col">${to}${prize}</div><div class="ch-col">${two}</div><div class="ch-all">${shelf}</div>` : `${to}${two}${prize}${shelf}`}</div></div>`));
    }
    const end = (cls, lit, scene, h, sub, btn, more = "") => { document.body.append(put(`<div class="ch-end ${cls}">${cls === "is-close" ? "" : `<div class="ch-scene">${img(scene)}</div>`}<div class="ch-dark"></div>${flakes(26)}${lanterns(lit, Math.max(17, lit), wide ? 1360 : 390, 100, 9)}${cls === "is-close" ? img(scene, "ch-hero") : ""}<div class="ch-say"><h1>${h}</h1><p>${sub}</p>${more}<button type="button" class="btn">${btn}</button></div></div>`)); };
    if (what === "toss") end("is-toss", 21, "s-toss", "We did it!", "21 of us skated. Teddy bears for everyone!", "Pick yours up");
    if (what === "hug") end("is-hug", 21, "s-hug", "It's yours!", "Your skater will hold it on Home.", "Done", `<a class="ch-more" href="#">All your stuffed animals</a>`);
    if (what === "giant") end("is-giant", 26, "s-giant", "Giant!", "26 of us skated. This one sits on your pond.", "Give it a hug");
    if (what === "close") end("is-close", 13, "teddy-stand", "So close", "88% there. Your XP is still yours.", "Let's go", `<div class="ch-next">${img("orca")}<b>This week: an orca</b></div>`);
    const over = (n) => { const box = $(".pn-in"); box.append(put(img(n, "ch-over"))); };
    if (what === "toys") {
      const own = [["teddy", "Teddy bear"], ["bunny", "Floppy bunny"], ["lamb", "Lamb"], ["elephant", "Elephant"], ["moose", "Moose"], ["octopus", "Octopus"], ["puppy", "Puppy"], ["dino", "Dinosaur"]];
      const c = $("#wd-c"); c.style.visibility = "hidden"; c.after(put(img("s-wardrobe", "ch-wear"))); $("#wd-name").textContent = "Teddy bear"; $("#wd-to").hidden = true;
      for (const b of $("#tabs").children) b.setAttribute("aria-pressed", "false"); $("#tabs").append(put('<button type="button" aria-pressed="true">Toys</button>')); $("#wd-wear").textContent = "✓ Holding it"; for (const x of document.querySelectorAll(".wd-sec")) if (!wide) x.classList.remove("is-on");
      $("#clothes")[wide ? "prepend" : "append"](put(`<section class="ch-toys"><h2 class="lk-h">Stuffed animals</h2><div class="ch-tgrid">${own.map(([id, n], i) => `<button type="button" class="${i ? "" : "is-on"}">${img(id)}<b>${n}</b></button>`).join("")}<button type="button"><span class="ch-none"></span><b>None</b></button></div></section>`));
    }
    if (what === "home") for (const x of document.querySelectorAll(".hm-lap")) x.remove();
    if (what === "home") $("#hm-you").style.visibility = "hidden", over(wide ? "s-wide" : "s-home"), $("#hm-msgs").before(put(`<a class="ch-mini" href="#">${img("teddy")}<span><small>Club challenge</small><b>62%</b>${bar(62)}</span><i><b>14</b>skated</i></a>`));
    if (what === "pond") $(".pd-figs").style.visibility = "hidden", over("s-pond");
    for (const i of document.querySelectorAll(".ch-bar i")) i.style.width = i.dataset.w + "%";
    for (const i of document.querySelectorAll(".ch-fl")) Object.assign(i.style, { left: i.dataset.x + "%", top: i.dataset.y + "%", width: i.dataset.s + "px", height: i.dataset.s + "px" });
    scrollTo(0, 0);
  }, [what, art, css]);
  await p.waitForTimeout(700);
}
