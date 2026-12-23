/* Draws design/first-day-club.jpg: "Here for a club?" on the first page of the first-day setup, two ways. It draws on the real page, from
   the local server, with made-up rinks. Usage: node design/messages/first-day-club.mjs */
import { createRequire } from "node:module"; import { spawn } from "node:child_process"; import { fileURLToPath } from "node:url";
const R = fileURLToPath(new URL("../../", import.meta.url)), { chromium } = createRequire(R + "demo/package.json")("playwright");
const s = spawn("node", ["tools/dev.mjs", "9019"], { cwd: R + "app", env: { PATH: process.env.PATH, HOME: process.env.HOME }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch(), two = `<div class="q-two"><a class="btn">Start a club</a><a class="btn btn--plain">I have a code</a></div>`;
const css = `.q-two{display:grid;grid-template-columns:1fr 1fr;gap:9px}.q-two .btn{min-height:44px;padding:8px;justify-content:center;text-align:center;font-size:.98rem;white-space:nowrap}
.q-card{display:grid;gap:10px;padding:14px 15px}.q-card b,.q-row b{font-size:1.05rem}.q-row{display:flex;align-items:center;justify-content:space-between;padding:13px 15px}.q-row.is-open{display:grid;grid-template-columns:1fr auto;gap:11px}.q-row.is-open .q-two{grid-column:1/-1}.q-chev{font-size:1.4rem;font-weight:800;line-height:1;color:var(--blue-deep)}`;
const A = `<section class="card q-card"><b>Here for a club?</b>${two}</section>`, row = (open) => `<section class="card q-row ${open ? "is-open" : ""}"><b>Here for a club?</b><span class="q-chev">${open ? "⌄" : "›"}</span>${open ? two : ""}</section>`;
const shot = async (html) => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block", reducedMotion: "reduce" })).newPage();
  await p.goto("http://127.0.0.1:9019/first-day");
  await p.waitForSelector(".fd-rink");
  await p.evaluate(([html, css]) => {
    const names = ["Moss Creek Ice", "Harbor Rink", "Old Pond Arena", "Glide Center", "North Pines Ice"];
    document.querySelectorAll(".fd-rink").forEach((r, i) => (names[i] ? (r.querySelector("b").textContent = names[i]) : r.remove()));
    const st = new CSSStyleSheet(); st.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, st];
    document.getElementById("fd-q").insertAdjacentHTML("beforebegin", html);
  }, [html, css]);
  await p.waitForTimeout(400);
  return (await p.screenshot()).toString("base64");
};
const pics = await Promise.all([A, row(false), row(true)].map(shot)), names = ["A. Both buttons, right away", "B. One quiet line", "B, after a tap"];
const p = await b.newPage({ viewport: { width: 1290, height: 500 }, deviceScaleFactor: 1.6 });
await p.setContent(`<body style="margin:0;padding:26px 30px 34px;background:#dfe6f0;font:600 15px ui-rounded,system-ui,sans-serif;color:#1b2145"><h1 style="margin:0;font-size:27px">Here for a club?</h1><p style="margin:6px 0 20px;color:#56618a">A drawing to judge, 2026-12-22. The first page a brand-new visitor sees. Not the app: the rinks are made up.</p><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:26px">${pics.map((x, i) => `<div><p style="margin:0 0 10px;font-weight:800;font-size:17px">${names[i]}</p><img style="width:100%;box-sizing:border-box;border:8px solid #12203f;border-radius:44px;display:block" src="data:image/png;base64,${x}"></div>`).join("")}</div></body>`);
await p.waitForTimeout(300);
await p.screenshot({ path: R + "design/first-day-club.jpg", type: "jpeg", quality: 88, fullPage: true });
await b.close(); s.kill();
