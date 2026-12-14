// Films Skate Lodge for the demo video: the real app, served by tools/dev.mjs on this computer with made-up data only
// (no account, no real person's clip, no real skater's name). Each scene is a list of taps on an iPhone-sized screen,
// caught frame by frame from the browser's own screen stream, with a small circle drawn where each tap lands.
//   node record.mjs            every scene, into .work/scenes/<name>/
//   node record.mjs ice home   only these scenes
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SCENES } from "./scenes.mjs";
import { axelPoints } from "./jump.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const APP = fileURLToPath(new URL("../app/", import.meta.url));
const WORK = HERE + ".work/";
const PORT = 8797;
export const URL0 = `http://127.0.0.1:${PORT}`;

/* Made-up rink times for this week (tools/demo.mjs writes them to app/.data, which Git ignores). */
execFileSync(process.execPath, ["tools/demo.mjs"], { cwd: APP, stdio: "ignore" });

/* The local server with no settings at all: the local store, never Supabase. --clips only turns on the /__demo/ pages;
   no scene ever asks for /__clips/. */
const env = { ...process.env };
for (const k of Object.keys(env)) if (/^SUPABASE_|^GOOGLE_|^VAPID_|^DOPPLER_/.test(k)) delete env[k];
const server = spawn(process.execPath, ["tools/dev.mjs", String(PORT), "--clips"], { cwd: APP, env, stdio: "ignore" });
process.on("exit", () => server.kill());
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(URL0 + "/")).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}

const browser = await chromium.launch();
/* One phone for every scene, so what one scene saves (skates, a program, the log) is there for the next. bypassCSP only
   lets this script add its tap circles; the app's own pages are unchanged. */
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  bypassCSP: true,
  locale: "en-US",
  timezoneId: "America/Los_Angeles",
  colorScheme: "light",
  reducedMotion: "no-preference",
});

/* The demo-only skill card page (skater.html), served beside the app so it can load the app's own skater code. */
await ctx.route(`${URL0}/__demo/skater*`, (route) => route.fulfill({ path: HERE + "skater.html", contentType: "text/html; charset=utf-8" }));

const only = process.argv.slice(2);
let failed = false;
await seed();
for (const s of SCENES) {
  /* Every scene plays, so each finds what the ones before it saved; only the chosen ones are filmed again. */
  const filming = !only.length || only.includes(s.name);
  const dir = `${WORK}scenes/${s.name}/`;
  if (filming) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.log(`  [${s.name}] page error: ${e.message}`));
  if (s.path) await page.goto(URL0 + s.path, { waitUntil: "networkidle" }).catch(() => {});
  await helpers(page).ready();
  if (s.before) await s.before(page, helpers(page));
  const play = () =>
    s.run(page, helpers(page)).catch(async (e) => {
      console.log(`  [${s.name}] stopped: ${e.message.split("\n")[0]}`);
      await helpers(page).dump();
      failed = true;
    });
  if (filming) {
    const frames = await film(page, dir, play);
    writeFileSync(dir + "frames.json", JSON.stringify(frames));
    console.log(`${s.name}: ${frames.length} frames, ${frames.at(-1)?.t.toFixed(1)} s`);
  } else await play();
  await page.close();
}
await browser.close();
server.kill();
process.exit(failed ? 1 : 0);

/* Made-up history on the phone before filming: three weeks of practice at two rinks, and Jump Lab's saved jumps, with the
   made-up Axel of jump.mjs landed last. Every date counts back from today, so the video always shows a recent week. */
async function seed() {
  const page = await ctx.newPage();
  await page.goto(URL0 + "/practice", { waitUntil: "networkidle" });
  const pts = axelPoints();
  await page.evaluate(async (pts) => {
    const day = (back) => {
      const d = new Date(Date.now() - back * 86400000);
      return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(d);
    };
    const kent = { id: "kent", name: "Kent Valley Ice Centre" }, brem = { id: "bremerton", name: "Bremerton Ice Center" };
    const T = (o) => Object.fromEntries(["landed", "two-footed", "stepped-out", "under-rotated", "popped", "fell"].map((k) => [k, o[k] || 0]));
    const line = (skillId, tries, stars = 0) => ({ skillId, tries: tries ? T(tries) : null, stars, target: null, note: "" });
    const W = "pre-free-skate.waltz-jump", S = "pre-free-skate.one-foot-upright-spin", M = "pre-free-skate.mazurka";
    const plan = [
      [20, kent, 60, [line(W, { fell: 3, "two-footed": 3, landed: 1 }), line(S, null, 2)]],
      [18, brem, 75, [line(W, { "two-footed": 4, landed: 2 }), line(S, null, 2), line(M, { landed: 3, "stepped-out": 2 })]],
      [15, kent, 60, [line(W, { "two-footed": 2, "stepped-out": 2, landed: 3 }), line(S, null, 3)]],
      [13, kent, 45, [line(W, { landed: 4, "two-footed": 2 }), line(M, { landed: 5, "stepped-out": 1 })]],
      [11, brem, 90, [line(W, { landed: 5, fell: 1 }), line(S, null, 3), line(M, { landed: 6 })]],
      [8, kent, 60, [line(W, { landed: 6, "two-footed": 1 }), line(S, null, 4)]],
      [6, kent, 75, [line(W, { landed: 6, "stepped-out": 1 }), line(S, null, 4), line(M, { landed: 7 })]],
      [4, brem, 60, [line(W, { landed: 7, fell: 1 }), line(S, null, 4)]],
      [2, kent, 90, [line(W, { landed: 8 }), line(S, null, 5), line(M, { landed: 8 })]],
      [1, kent, 60, [line(W, { landed: 8, "two-footed": 1 }), line(S, null, 4)]],
    ];
    const sessions = plan.map(([back, rink, minutes, entries], k) => {
      const date = day(back), start = new Date(`${date}T18:30:00-08:00`);
      return { id: `demo-${k}`, date, savedAt: new Date(start.getTime() + (minutes + 20) * 60000).toISOString(), minutes, rink, note: "", entries, skates: "", timed: true, startedAt: start.toISOString(), endedAt: new Date(start.getTime() + minutes * 60000).toISOString() };
    });
    localStorage.setItem("skatelodge.practice.v1", JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions }));
    localStorage.setItem("skatelodge.lastRink.v1", JSON.stringify(kent));
    const { deleteAll, saveJump } = await import("/js/jump/history.js");
    await deleteAll();
    const none = { fps: 60, rough: false, turnsLow: null, turnsHigh: null, turns: null, clear: null, share: null, msPerFrame: null };
    const blank = { w: 1080, h: 1920, fps: 60, from: 0, frames: [] };
    const at = (back, hm) => `${day(back)}T${hm}`;
    await saveJump({ savedAt: new Date(at(8, "19:05")).toISOString(), jump: "axel", level: 1, tried: 1.5, outcome: "two-footed", note: "", when: at(8, "19:05"), rink: kent, measured: none, points: blank }, null);
    await saveJump({ savedAt: new Date(at(4, "19:20")).toISOString(), jump: "axel", level: 1, tried: 1.5, outcome: "under-rotated", note: "", when: at(4, "19:20"), rink: brem, measured: none, points: blank }, null);
    await saveJump({ savedAt: new Date(at(1, "19:42")).toISOString(), jump: "axel", level: 1, tried: 1.5, outcome: "landed", note: "Finally!", when: at(1, "19:42"), rink: kent, measured: { fps: 60, rough: false, turnsLow: 1.5, turnsHigh: 2.5, turns: 1.9, clear: true, share: 0.5, msPerFrame: null }, points: pts }, null);
  }, pts);
  await page.close();
}

/* Catches every frame the page paints while `run` plays, each with its time from the start. */
async function film(page, dir, run) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  let t0 = null, n = 0;
  const writes = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    if (t0 === null) t0 = metadata.timestamp;
    const file = `${String(n++).padStart(5, "0")}.jpg`;
    frames.push({ file, t: metadata.timestamp - t0 });
    writes.push(Promise.resolve(writeFileSync(dir + file, Buffer.from(data, "base64"))));
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
  /* A still first frame even if nothing moves at the start. */
  await page.evaluate(() => document.body.classList.toggle("demo-nudge"));
  await page.waitForTimeout(300);
  await run();
  await page.waitForTimeout(400);
  await cdp.send("Page.stopScreencast");
  await Promise.all(writes);
  await cdp.detach();
  return frames;
}

export function helpers(page) {
  const wait = (ms) => page.waitForTimeout(ms);
  /* A soft white circle where a finger touches, gone in half a second. */
  const ring = (x, y) =>
    page.evaluate(([x, y]) => {
      const d = document.createElement("div");
      d.className = "demo-tap";
      d.style.left = `${x}px`;
      d.style.top = `${y}px`;
      document.body.append(d);
      setTimeout(() => d.remove(), 700);
    }, [x, y]);
  const h = {
    wait,
    async ready() {
      await page.addStyleTag({
        content: `.demo-tap{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.5);border:3px solid rgba(15,30,70,.55);box-shadow:0 0 0 2px rgba(255,255,255,.7);pointer-events:none;z-index:2147483647;animation:demo-tap .7s ease-out forwards}
@keyframes demo-tap{0%{transform:scale(.4);opacity:1}100%{transform:scale(1.4);opacity:0}}
.demo-hide{display:none!important}`,
      }).catch(() => {});
      await wait(500);
    },
    /* Moves to the thing, shows the touch, taps it. */
    async tap(target, { after = 700 } = {}) {
      const loc = typeof target === "string" ? page.locator(target).first() : target;
      /* Brought to the middle when near an edge, so the floating bottom bar never covers it. */
      await loc.evaluate((e) => {
        const r = e.getBoundingClientRect();
        if (r.top < 90 || r.bottom > innerHeight - 120) e.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      await wait(250);
      const box = await loc.boundingBox();
      if (!box) throw new Error(`nothing to tap: ${target}`);
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await ring(x, y);
      await wait(180);
      await page.touchscreen.tap(x, y);
      await wait(after);
    },
    async tapAt(x, y, { after = 700 } = {}) {
      await ring(x, y);
      await wait(180);
      await page.touchscreen.tap(x, y);
      await wait(after);
    },
    async type(target, text, { after = 400 } = {}) {
      const loc = typeof target === "string" ? page.locator(target).first() : target;
      await h.tap(loc, { after: 200 });
      await loc.fill("");
      await loc.pressSequentially(text, { delay: 70 });
      await wait(after);
    },
    /* A smooth scroll, as a thumb would. */
    async scroll(dy, ms = 900) {
      await page.evaluate(([dy]) => window.scrollBy({ top: dy, behavior: "smooth" }), [dy]);
      await wait(ms);
    },
    async scrollTo(target, ms = 900, block = "center") {
      const loc = typeof target === "string" ? page.locator(target).first() : target;
      await loc.evaluate((e, block) => e.scrollIntoView({ behavior: "smooth", block }), block);
      await wait(ms);
    },
    async go(path, ms = 700) {
      await page.goto(URL0 + path, { waitUntil: "networkidle" }).catch(() => {});
      await h.ready();
      await wait(ms);
    },
    /* A finger dragged through the points (page coordinates), for drawing on the rink. */
    async drag(points, { stepMs = 16 } = {}) {
      const [x0, y0] = points[0];
      await ring(x0, y0);
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      for (const [x, y] of points.slice(1)) {
        await page.mouse.move(x, y, { steps: 2 });
        await wait(stepMs);
      }
      await page.mouse.up();
    },
    /* For writing scenes: the buttons on screen now. */
    dump: () => page.$$eval("button, a, select, input, textarea, canvas, svg[role]", (els) => els.filter((e) => e.getClientRects().length).map((e) => `${e.tagName[0]}${e.id ? "#" + e.id : ""}:${(e.getAttribute("aria-label") || e.textContent || e.value || "").trim().replace(/\s+/g, " ").slice(0, 36)}`).join(" | ")).then((t) => console.log("   dump:", t)),
    css: (content) => page.addStyleTag({ content }),
    hide: (sel) => page.evaluate((sel) => document.querySelectorAll(sel).forEach((e) => e.classList.add("demo-hide")), sel),
  };
  return h;
}
