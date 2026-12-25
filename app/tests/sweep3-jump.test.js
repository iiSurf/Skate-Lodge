/* Sweep 3 (2026-12-23): the fixes to Jump Lab, coach clips, the music room, the program planner and the journal (SWEEP.md:
   A5, A10, B6, B18, C6, C10, C11, D13, D16). The real page code on the made-up browser of tests/sweep2-23-harness.mjs;
   each test fails without its fix. Every name and clip is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { HOOKS, STUBS, PUBLIC, tick, until, El, Video, makeDocument, makeWindow, makeServer, madeUpPose, savedJump, buttonNamed, dialogs } from "./sweep2-23-harness.mjs";

const once = (s, a, b) => (assert.ok(s.includes(a), a), s.replace(a, b));
register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: {
  ...STUBS,
  auto: STUBS.auto + `
    export const forgetProgram = () => {};
    export const forgetPage = (id) => (globalThis.__forgotPages ||= []).push(id);`,
  /* The tracker as in the harness, but it can be held half-way, and each step says which frame the clip was on. */
  tracker: once(STUBS.tracker, "const frames = [];", "T().tracks = (T().tracks || 0) + 1; if (T().gate) await T().gate; const frames = [];"),
} });
register("data:text/javascript," + encodeURIComponent(`
  const as = (s) => ({ url: "data:text/javascript," + encodeURIComponent(s), shortCircuit: true });
  export async function resolve(specifier, context, next) {
    if (specifier.includes("?real")) return { url: specifier, format: "module", shortCircuit: true };
    if (specifier === "/vendor/mediapipe-1.2.3/vision_bundle.mjs") return as(\`
      export const FilesetResolver = { forVisionTasks: async () => ({}) };
      export class PoseLandmarker { static POSE_CONNECTIONS = []; static createFromOptions(...a) { return globalThis.__create(...a); } }\`);
    const r = await next(specifier, context);
    if (r.url.endsWith("/js/jump/integrity.js") && (context.parentURL || "").includes("tracker.js?real")) return as("export const checkedModel = async (b) => new Uint8Array(b);");
    return r;
  }`), import.meta.url);

let loads = 0;
El.prototype.querySelectorAll ||= () => [];
const fresh = (path) => import(new URL(`${path}?s3=${++loads}`, PUBLIC).href);

/* ---------- a made-up IndexedDB: keys as in a browser, and a write that is refused undoes its whole step ---------- */

function madeUpIndexedDB() {
  const dbs = new Map(), log = [];
  const kids = (k) => JSON.stringify(k), copy = (v) => (v instanceof Blob || v === undefined ? v : structuredClone(v));
  const idb = {
    log, refuse: null,
    stores: (name) => dbs.get(name),
    open(name) {
      const req = {};
      setTimeout(() => {
        const isNew = !dbs.has(name);
        if (isNew) dbs.set(name, new Map());
        const stores = dbs.get(name);
        req.result = {
          objectStoreNames: { contains: (n) => stores.has(n) },
          createObjectStore: (n, o = {}) => void stores.set(n, { rows: new Map(), next: 1, ...o }),
          close() {},
          transaction(names) {
            const list = [names].flat(), before = new Map(list.map((n) => [n, new Map(stores.get(n).rows)])), tx = { error: null };
            let open = 0, over = false;
            const settle = () => setTimeout(() => !over && !open && ((over = true), tx.oncomplete?.()), 0);
            const ask = (work) => {
              const r = {};
              open++;
              setTimeout(() => {
                open--;
                try {
                  r.result = work();
                } catch (err) {
                  r.error = err;
                  over = true;
                  for (const [n, rows] of before) stores.get(n).rows = rows;
                  r.onerror?.({ target: r });
                  tx.onerror?.({ target: r }); // tx.error is still null here, as in Chromium
                  tx.error = err;
                  return tx.onabort?.({ target: tx });
                }
                r.onsuccess?.({ target: r });
                settle();
              }, 0);
              return r;
            };
            tx.objectStore = (n) => {
              assert.ok(list.includes(n), `${n} is part of the step`);
              const s = stores.get(n);
              const put = (v, k) => {
                if (idb.refuse) throw idb.refuse;
                const id = k ?? (s.keyPath ? v[s.keyPath] : undefined) ?? s.next++;
                s.rows.set(kids(id), { k: id, v: copy(s.keyPath ? { ...v, [s.keyPath]: id } : v) });
                return id;
              };
              const within = (range) => [...s.rows.values()].filter((x) => !range || (Array.isArray(x.k) && x.k[0] === range.head));
              return {
                add: (v, k) => ask(() => put(v, k)), put: (v, k) => ask(() => put(v, k)),
                get: (k) => ask(() => (log.push(`get ${n}`), copy(s.rows.get(kids(k))?.v))),
                getAll: (range) => ask(() => (log.push(`getAll ${n}`), within(range).map((x) => copy(x.v)))),
                getAllKeys: () => ask(() => [...s.rows.values()].map((x) => x.k)),
                delete: (k) => ask(() => void s.rows.delete(kids(k))), clear: () => ask(() => void s.rows.clear()), count: () => ask(() => s.rows.size),
                openCursor: () => ask(() => null),
              };
            };
            settle();
            return tx;
          },
        };
        if (isNew) req.onupgradeneeded?.();
        req.onsuccess?.();
      }, 0);
      return req;
    },
  };
  globalThis.IDBKeyRange = { bound: (a) => ({ head: a[0] }) };
  return (globalThis.indexedDB = idb);
}

/* ---------- C6, D13: the store ---------- */

const realStore = () => import(new URL(`js/jump/history.js?real=${++loads}`, PUBLIC).href);
const bare = ({ id, ...j }) => j;

test("C6: heads come without points, newest first, and are read without the jumps once made; getJump has the points", async () => {
  const idb = madeUpIndexedDB(), h = await realStore();
  const a = await h.saveJump(bare(savedJump(1, { savedAt: "2026-12-01T10:00:00.000Z" })), null);
  const b = await h.saveJump(bare(savedJump(2, { savedAt: "2026-12-02T10:00:00.000Z" })), new Blob(["clip"]));
  idb.log.length = 0;
  const heads = await h.listJumpHeads();
  assert.deepEqual(heads.map((j) => j.id), [b, a]);
  assert.ok(heads.every((j) => !("points" in j) && j.bodyFrames === 80 && j.syncId));
  assert.equal(heads[0].hasClip, true);
  assert.deepEqual(idb.log, ["getAll clips"], "no jump's points were read");
  assert.equal((await h.getJump(a)).points.frames.length, 80);
  assert.equal(await h.getJump(999), null);
  assert.equal((await h.listJumps())[0].points.frames.length, 80, "listJumps still gives everything");
  assert.equal(await (await h.getClip(b)).text(), "clip");
});

test("C6: jumps saved before there were heads come through whole, and one older code deleted leaves nothing behind", async () => {
  const idb = madeUpIndexedDB(), h = await realStore();
  const a = await h.saveJump(bare(savedJump(1)), null), b = await h.saveJump(bare(savedJump(2)), null);
  const clips = idb.stores("skate-lodge-jumplab").get("clips").rows, jumps = idb.stores("skate-lodge-jumplab").get("jumps").rows;
  clips.clear(); // as older code left it
  assert.deepEqual((await h.listJumpHeads()).map((j) => j.id).sort(), [a, b]);
  assert.equal(clips.size, 2, "made once, and kept");
  jumps.delete(String(a)); // older code, in a tab still open
  assert.deepEqual((await h.listJumpHeads()).map((j) => j.id), [b]);
  assert.equal(clips.size, 1);
});

test("C6: a head put back keeps the jump's points; a deleted jump, and all of them, take their heads along", async () => {
  const idb = madeUpIndexedDB(), h = await realStore();
  const a = await h.saveJump(bare(savedJump(1)), null), b = await h.saveJump(bare(savedJump(2)), null);
  const [head] = (await h.listJumpHeads()).filter((j) => j.id === a);
  assert.equal(await h.putJump({ ...head, note: "from a sync" }), true);
  const whole = await h.getJump(a);
  assert.equal(whole.note, "from a sync");
  assert.equal(whole.points.frames.length, 80, "the points are still there");
  assert.equal("bodyFrames" in whole, false);
  assert.equal((await h.listJumpHeads()).find((j) => j.id === a).note, "from a sync", "the head follows");
  const clips = idb.stores("skate-lodge-jumplab").get("clips").rows;
  await h.deleteJump(a);
  assert.equal(await h.putJump(head), false, "a deleted jump isn't put back");
  assert.equal(clips.size, 1);
  await h.deleteAll();
  assert.equal(clips.size, 0);
  assert.equal(idb.stores("skate-lodge-jumplab").get("jumps").rows.size, 0, String(b));
});

test("D13: a save the browser refuses says why, even while the step's own error is still empty", async () => {
  const idb = madeUpIndexedDB(), h = await realStore();
  idb.refuse = new DOMException("full", "QuotaExceededError");
  await assert.rejects(h.saveJump(bare(savedJump(1)), null), (e) => e?.name === "QuotaExceededError");
});

/* ---------- Jump Lab's page ---------- */

const IDS = new Set([...readFileSync(new URL("jumplab.html", PUBLIC), "utf8").matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const listeners = {};
async function jumpLab({ jumps = [] } = {}) {
  const lists = {
    "[data-speed]": ["1", "0.25"].map((s) => Object.assign(new El("button"), { dataset: { speed: s } })),
    "[data-outcome]": ["landed", "fell"].map((o) => Object.assign(new El("button"), { dataset: { outcome: o } })),
  };
  const doc = makeDocument({ ids: IDS, lists });
  makeWindow();
  globalThis.addEventListener = (t, fn) => (listeners[t] = fn);
  globalThis.fetch = async () => { throw new TypeError("no signal"); };
  for (const id of ["step-find", "step-who", "step-replay", "step-result", "step-save", "status", "history-clear", "send-coach", "cc-kept"]) doc.getElementById(id).hidden = true;
  globalThis.__jl = { tracker: { pose: (k) => madeUpPose(k) }, history: { jumps, clips: new Map(), next: jumps.length + 1 }, forgot: [] };
  await fresh("js/jumplab.js");
  await tick(30);
  return (id) => doc.getElementById(id);
}
const box = (type, ...parts) => {
  const body = Buffer.concat(parts), head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
const u32 = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, k) => b.writeUInt32BE(x, 4 * k)); return b; };
/* A made-up 4-second clip at 60 frames a second, which the send sheet and the server both accept. */
function clipFile() {
  const hdlr = Buffer.alloc(24), picture = Buffer.from("PICTURE-BYTES-".repeat(40));
  hdlr.write("vide", 8, "latin1");
  const stbl = box("stbl", box("stsd", u32(0, 1), box("hvc1", Buffer.alloc(78))), box("stts", u32(0, 1, 240, 10)), box("stsc", u32(0, 1, 1, 1, 1)), box("stsz", u32(0, picture.length, 1)), box("stco", u32(0, 1, 24)));
  const moov = box("moov", box("mvhd", u32(0, 0, 0, 600), Buffer.alloc(84)), box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", box("mdhd", u32(0, 0, 0, 600), Buffer.alloc(8)), box("hdlr", hdlr), box("minf", stbl))));
  return Object.assign(new Blob([box("ftyp", Buffer.from("qt  ", "latin1"), Buffer.alloc(4)), box("mdat", picture), moov]), { name: "clip.mov", lastModified: Date.now() - 86400000 });
}
async function openClip($) {
  $("file").files = [clipFile()];
  await $("file").dispatch("change");
  await until(() => !$("step-find").hidden, "step 2");
}
async function find($, at) {
  $("find-at").value = String(at);
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
}
const tap = ($) => $("who-canvas").dispatch("click", { clientX: 50, clientY: 55 });
async function trackOne($, at = 0) {
  await openClip($);
  await find($, at);
  await tap($);
  await until(() => !$("step-save").hidden, "the result");
}

test("B6: while the tracker reads the clip, Start here and the slider wait, and only one tracking runs", async () => {
  const $ = await jumpLab();
  await openClip($);
  await find($, 0);
  let go;
  globalThis.__jl.tracker.gate = new Promise((r) => (go = r));
  const run = tap($);
  await until(() => globalThis.__jl.tracker.tracks === 1, "tracking");
  assert.equal($("find-go").disabled, true);
  assert.equal($("find-at").disabled, true);
  $("find-at").value = "120";
  await $("find-go").dispatch("click"); // even a tap that gets through
  go();
  await run;
  assert.equal(globalThis.__jl.tracker.tracks, 1);
  assert.equal(Number($("replay-at").min), 0, "the replay covers the frames that were tracked");
  assert.equal($("find-go").disabled, false);
  assert.equal($("find-at").disabled, false);
});

test("B6: Start here after a result drops it: nothing measured from the old start can be replayed or saved", async () => {
  const $ = await jumpLab();
  await trackOne($);
  await find($, 60);
  for (const id of ["step-replay", "step-result", "step-save"]) assert.equal($(id).hidden, true, id);
  await tap($);
  await until(() => !$("step-save").hidden, "the new result");
  assert.ok(Number($("replay-at").min) > 0, "the new one starts where it was asked to");
});

test("B18: Jump Lab's Play after the clip ran out starts over in one tap", async () => {
  const $ = await jumpLab();
  await trackOne($);
  const v = $("video"), last = Number($("replay-at").max);
  await $("replay-play").click();
  assert.equal($("replay-play").textContent, "Pause");
  v.t = v.duration; // the file ends before the last frame counted
  await v.dispatch("ended");
  await tick(80);
  assert.equal($("replay-play").textContent, "Play", "not left on Pause");
  assert.equal(Number($("replay-at").value), last);
  await $("replay-play").click();
  assert.equal($("replay-play").textContent, "Pause");
  assert.ok(v.currentTime < 0.05, "from the start");
});

test("D13: Jump Lab says something when a save is refused with no reason, and names a full device", async () => {
  const $ = await jumpLab();
  await trackOne($);
  $("save-jump").value = "loop";
  $("save-level").value = "1";
  await document.querySelectorAll("[data-outcome]")[0].click();
  for (const [err, said] of [[null, /couldn't be saved: \w+/], [new DOMException("x", "QuotaExceededError"), /this device is out of room/]]) {
    Object.defineProperty(globalThis.__jl.history, "next", { configurable: true, get() { throw err; } });
    await $("save-form").dispatch("submit");
    await tick(10);
    assert.match($("save-msg").textContent, said);
  }
});

test("C6: Your jumps is drawn from heads, and a jump's card reads its points when tapped", async () => {
  const $ = await jumpLab({ jumps: [savedJump(1)] });
  location.hash = $("history").children[0].children[0].href;
  await listeners.hashchange();
  await until(() => $("saved").children[1]?.children.length, "the jump's own page");
  const card = buttonNamed($("saved").children[1], /Milestone card/);
  assert.ok(card, "a head says a body was found");
  await card.click();
  $("ghost-pick").value = "1";
  await $("ghost-pick").dispatch("change");
  assert.match($("ghost-note").textContent, /^Gold: your best/);
});

/* ---------- B18: the coach's clip ---------- */

test("B18: a coach clip plays again from the start in one tap, and never sits on Pause at its end", async () => {
  makeDocument();
  makeWindow();
  class Clip extends Video {
    load() { this.readyState = 2; setTimeout(() => ["loadedmetadata", "loadeddata", "canplay"].forEach((t) => this.dispatch(t)), 1); }
  }
  document.createElement = (t) => (t === "video" ? new Clip() : new El(t));
  const { makeStage } = await fresh("js/coachclip/view.js");
  const stage = await makeStage({ kind: "video", points: { w: 100, h: 100, fps: 60, from: 0, frames: Array(60).fill(null) } }, { getUrl: async () => "blob:x" });
  const v = document.body.find((n) => n instanceof Clip) || stage.el.find((n) => n instanceof Clip);
  let on = false;
  stage.onPlay = (x) => (on = x);
  v.duration = 0.98;
  await stage.seek(57);
  await stage.play(1);
  v.t = v.duration;
  await v.dispatch("ended");
  await tick(20);
  assert.equal(on, false, "the end puts the button back on Play");
  assert.equal(stage.at, stage.last);
  await stage.play(1);
  assert.equal(on, true);
  assert.ok(v.currentTime < 0.05, "the video itself is back at the start before it plays");
  v.frameCallback(0, { mediaTime: 3 / 60 });
  assert.equal(stage.at, 3);
  assert.equal(on, true, "still playing");
  v.frameCallback(0, { mediaTime: stage.last / 60 }); // frames before it may have been skipped
  assert.deepEqual([on, stage.at], [false, stage.last], "it stops on the last frame, so the next Play starts over");
});

/* ---------- sending: a clip that arrived but wasn't checked ---------- */

async function videoSheet(record) {
  makeDocument();
  makeWindow();
  const server = makeServer();
  let puts = 0;
  globalThis.XMLHttpRequest = class {
    upload = {};
    open(_m, url) { this.url = url; }
    setRequestHeader() {}
    async send(blob) {
      puts++;
      const path = server.clips.allowed(new URL(this.url, "http://local").searchParams, "put");
      this.status = await server.clips.put(path, Readable.from([Buffer.from(await blob.arrayBuffer())]));
      this.onload();
      this.onloadend();
    }
  };
  const send = await fresh("js/coachclip/send.js");
  const open = async () => {
    await send.openSendSheet(record, async () => clipFile());
    const d = dialogs().at(-1);
    await until(() => buttonNamed(d, /^Send to rowan_edges$/), "the sheet");
    return d;
  };
  return { server, open, puts: () => puts, tap: (d) => buttonNamed(d, /^Send to rowan_edges$/).click() };
}

test("a clip the server couldn't check yet is asked about again, never uploaded twice, even from a new sheet", async () => {
  const w = await videoSheet(savedJump(1, { syncId: "later" }));
  try {
    const d = await w.open();
    w.server.override.done = () => ({ ok: false, why: "server" });
    await w.tap(d);
    assert.match(d.allText, /didn't go through/);
    await w.tap(d);
    assert.deepEqual([w.server.count("start"), w.puts(), w.server.count("done")], [1, 1, 2], "asked again, not sent again");
    d.close();
    await tick(5);
    const again = await w.open();
    delete w.server.override.done;
    await w.tap(again);
    assert.match(again.allText, /Sent to rowan_edges\./);
    assert.deepEqual([w.server.count("start"), w.puts()], [1, 1]);
    const ids = new Set(w.server.calls.filter((c) => c.do === "done").map((c) => c.body.id));
    assert.equal(ids.size, 1);
    assert.equal((await w.server.as("glidepenguin", { do: "list" })).clips.length, 1);
  } finally {
    w.server.done();
  }
});

test("a clip that is gone when asked about again is sent anew", async () => {
  const w = await videoSheet(savedJump(1, { syncId: "gone" }));
  try {
    const d = await w.open();
    w.server.override.done = () => ({ ok: false, why: "server" });
    await w.tap(d);
    delete w.server.override.done;
    await w.server.as("glidepenguin", { do: "delete", id: w.server.calls.find((c) => c.do === "done").body.id });
    await w.tap(d);
    assert.match(d.allText, /Sent to rowan_edges\./);
    assert.deepEqual([w.server.count("start"), w.puts()], [2, 2]);
    assert.equal((await w.server.as("glidepenguin", { do: "list" })).clips.length, 1);
  } finally {
    w.server.done();
  }
});

/* A send that arrives, but whose answer to `what` never does. */
const loseAnswer = (w, what) => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const r = await real(url, init);
    if (!String(init?.body).includes(`"do":"${what}"`)) return r;
    globalThis.fetch = real;
    throw new TypeError("the connection dropped");
  };
};
const listOf = async (w) => (await w.server.as("glidepenguin", { do: "list" })).clips.map((c) => `${c.coach} ${c.kind}`).sort();

test("a clip that arrived stays when its answer was lost and another coach is picked: it's said, and never deleted", async () => {
  const w = await videoSheet(savedJump(1, { syncId: "two-coaches" }));
  try {
    w.server.override.coaches = () => ({ ok: true, coaches: [{ username: "rowan_edges" }, { username: "sam_stranger" }] });
    const d = await w.open();
    loseAnswer(w, "done");
    await w.tap(d);
    assert.match(d.allText, /No signal/);
    await buttonNamed(d, /sam_stranger.*Your coach/).click();
    await buttonNamed(d, /^Send to sam_stranger$/).click();
    assert.equal(w.server.count("delete"), 0);
    assert.deepEqual(await listOf(w), ["rowan_edges video"]);
    assert.match(d.allText, /video and skeleton already arrived: rowan_edges can watch/);
    assert.doesNotMatch(d.allText, /Sent to/);
    await buttonNamed(d, /^Send to sam_stranger$/).click();
    assert.equal(w.server.calls.filter((c) => c.do === "start").at(-1).body.coach, "sam_stranger", "the next tap sends to the coach picked");
    assert.equal(w.server.count("delete"), 0);
  } finally {
    w.server.done();
  }
});

test("a video that arrived is never called sent as Skeleton only: the page says so, offers the way to delete it, and sends the skeleton at the next tap", async () => {
  const w = await videoSheet(savedJump(1, { syncId: "two-kinds" }));
  try {
    const d = await w.open();
    loseAnswer(w, "done");
    await w.tap(d);
    await buttonNamed(d, /^Skeleton only$/).click();
    await w.tap(d);
    assert.doesNotMatch(d.allText, /Sent to/);
    assert.match(d.allText, /Your video and skeleton already arrived: rowan_edges can watch/);
    assert.equal(w.server.count("start"), 1, "nothing more was sent yet");
    assert.ok(buttonNamed(d, /^Watch or delete$/));
    assert.equal(w.server.count("delete"), 0);
    await w.tap(d);
    assert.match(d.allText, /Sent to rowan_edges\./);
    assert.deepEqual(await listOf(w), ["rowan_edges skeleton", "rowan_edges video"]);
    assert.equal(w.server.count("delete"), 0);
  } finally {
    w.server.done();
  }
});

test("a clip not in the list, so never checked, is taken back before the jump goes as something else", async () => {
  const w = await videoSheet(savedJump(1, { syncId: "taken-back" }));
  try {
    const d = await w.open();
    w.server.override.done = () => ({ ok: false, why: "server" });
    await w.tap(d);
    await buttonNamed(d, /^Skeleton only$/).click();
    await w.tap(d);
    assert.match(d.allText, /Sent to rowan_edges\./);
    assert.equal(w.server.count("delete"), 1);
    assert.deepEqual(await listOf(w), ["rowan_edges skeleton"]);
  } finally {
    w.server.done();
  }
});

/* ---------- C11: the tracking code is read once ---------- */

test("C11: MediaPipe is handed the tracking code already downloaded, and a start that fails is told, not waited for", async () => {
  const empty = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]); // the smallest WebAssembly module
  const fetched = [];
  globalThis.fetch = async (path) => (fetched.push(path), new Response(empty));
  let handed = null;
  globalThis.__create = async () => {
    const m = globalThis.Module;
    assert.equal(typeof m?.instantiateWasm, "function", "MediaPipe would read the file a second time");
    handed = await new Promise((r) => m.instantiateWasm({}, r));
    return { close() {} };
  };
  const { loadTracker } = await import(new URL("js/jump/tracker.js?real=1", PUBLIC).href);
  await loadTracker();
  assert.ok(handed.exports ?? handed.instance?.exports, "a started module");
  assert.equal(fetched.filter((p) => p.endsWith(".wasm")).length, 1);
  assert.equal(globalThis.Module, undefined, "nothing left behind");

  globalThis.__create = () => new Promise(() => globalThis.Module.instantiateWasm({}, () => { throw new Error("no memory"); }));
  const second = await import(new URL("js/jump/tracker.js?real=2", PUBLIC).href);
  await assert.rejects(second.loadTracker(), /no memory/);
});

/* ---------- the program planner, the music room and the journal ---------- */

const KEY = "skatelodge.programs.v1";
const prog = (id, name, more = {}) => ({ id, name, kind: "free", lengthSec: 100, path: [[20, 20], [100, 50]], elements: [{ id: "e1", name: "Loop", type: "jump", codes: [], x: 100, y: 50, at: null, dur: 3 }], moments: [], updated: "2026-12-01T00:00:00.000Z", ...more });
/* A page with its own history: pushState, and back() as a browser does it. */
async function page(path, { programs, hash = "", keep = false } = {}) {
  makeDocument();
  const kept = keep && globalThis.localStorage, idb = keep && globalThis.indexedDB;
  makeWindow({ pathname: "/" + path });
  if (kept) (globalThis.localStorage = kept), (globalThis.indexedDB = idb);
  else madeUpIndexedDB(), localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs }));
  const on = {}, past = [];
  globalThis.addEventListener = (t, f) => (on[t] ||= []).push(f);
  document.addEventListener = () => {};
  document.title = "";
  globalThis.scrollTo = () => {};
  location.hash = hash;
  globalThis.history = { pushState: (_a, _b, h) => (past.push(location.hash), (location.hash = String(h).startsWith("#") ? h : "")), replaceState: (_a, _b, h) => (location.hash = h) };
  globalThis.Audio = class extends El {
    paused = true;
    load() {}
    pause() { this.paused = true; }
    play() { return (this.paused = false), Promise.resolve(); }
    set src(v) { this.duration = globalThis.__songLength ?? 90; setTimeout(() => this.onloadedmetadata?.(), 1); }
  };
  await fresh(`js/${path}.js`);
  await tick(60);
  const fire = async (type, ev = {}) => { for (const f of on[type] || []) await f(ev); await tick(60); };
  const main = document.getElementById("main");
  return {
    fire, main,
    act: async (act, data = {}) => {
      const b = { dataset: { act, ...data }, disabled: false, parentElement: new El(), closest: () => null };
      await main.dispatch("click", { target: { closest: (q) => (q === "[data-act]" ? b : null) } });
      await tick(30);
    },
    back: async () => ((location.hash = past.pop()), fire("popstate")),
    stored: () => JSON.parse(localStorage.getItem(KEY)).programs,
  };
}

test("A5: Undo after the browser's Back never puts one program over another", async () => {
  const p = await page("programs", { programs: [prog("prog-a", "Alpha"), prog("prog-b", "Bravo")] });
  await p.act("open", { id: "prog-a" });
  await p.act("home");
  await p.act("open", { id: "prog-b" });
  await p.act("clear-path");
  await p.back();
  await p.back();
  assert.match(location.hash, /prog-a/);
  await p.act("undo");
  assert.deepEqual(p.stored().map((x) => `${x.id} ${x.name}`), ["prog-a Alpha", "prog-b Bravo"]);
  /* And within one program Undo still works, and leaves its run-throughs counted meanwhile alone. */
  await p.act("clear-path");
  await p.act("undo");
  assert.equal(p.stored()[0].path.length, 2);
});

test("programs: a page the browser kept shows, and builds on, what the music room saved meanwhile", async () => {
  const p = await page("programs", { programs: [prog("prog-a", "Alpha")], hash: "#p=prog-a" });
  const now = p.stored();
  now[0].elements[0].at = 42;
  localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs: now }));
  await p.fire("pageshow", { persisted: true }); // no storage event, as a browser may not send one
  await p.act("clear-path");
  assert.equal(p.stored()[0].elements[0].at, 42);
});

test("D16: the music room adds its change to the programs as they are now, not to its older list", async () => {
  const m = await page("music", { programs: [prog("prog-a", "Alpha"), prog("prog-b", "Bravo")], hash: "#p=prog-a" });
  const now = m.stored();
  now[0].elements[0].at = 42;
  now[1].name = "Bravo, renamed";
  localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs: now }));
  /* As while music plays: the page hasn't followed the other tab. */
  const set = { dataset: { set: "countdown", v: "5" } };
  await m.main.dispatch("click", { target: { closest: (q) => (q === "[data-set]" ? set : null) } });
  const [a, b] = m.stored();
  assert.equal(a.elements[0].at, 42);
  assert.equal(b.name, "Bravo, renamed");
  /* Deleted in the other tab: it isn't brought back. */
  localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs: [now[1]] }));
  await m.main.dispatch("click", { target: { closest: (q) => (q === "[data-set]" ? set : null) } });
  assert.deepEqual(m.stored().map((x) => x.id), ["prog-b"]);
});

test("music: a page the browser kept reads the programs again when it comes back", async () => {
  const m = await page("music", { programs: [prog("prog-a", "Alpha")], hash: "#p=prog-a" });
  localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs: [prog("prog-a", "Alpha the second")] }));
  await m.fire("pageshow", { persisted: true });
  assert.match(m.main.innerHTML + document.getElementById("mr-title").textContent + document.title, /Alpha the second/);
});

const song = (size = 5e6) => ({ name: "long.mp3", type: "audio/mpeg", size, arrayBuffer: async () => new ArrayBuffer(8) });
test("C10: a file longer than 10 minutes is refused in plain words before it is decoded, in both rooms", async () => {
  let decoded = 0, closed = 0;
  const Ctx = class {
    decodeAudioData() { return decoded++, Promise.reject(new Error("no")); }
    close() { return closed++, Promise.resolve(); }
  };
  try {
    globalThis.__songLength = 1450;
    const p = await page("programs", { programs: [prog("prog-a", "Alpha")], hash: "#p=prog-a&v=timeline" });
    globalThis.AudioContext = Ctx;
    await p.main.dispatch("change", { target: { id: "pg-music", dataset: {}, files: [song()] } });
    await tick(30);
    assert.match(document.getElementById("pg-music-msg").textContent, /24:10 long.*10 minutes at most/);
    const m = await page("music", { programs: [prog("prog-a", "Alpha")], hash: "#p=prog-a" });
    await m.main.dispatch("change", { target: { dataset: { file: "prog-a" }, files: [song()] } });
    await tick(30);
    assert.match(m.main.innerHTML, /24:10 long/);
    assert.equal(decoded, 0);
    assert.equal(m.stored()[0].music?.file?.sec || 0, 0, "and nothing was kept");
    /* One of a fair length is decoded, and what it was decoded with is closed even when that fails. */
    globalThis.__songLength = 90;
    await m.main.dispatch("change", { target: { dataset: { file: "prog-a" }, files: [song()] } });
    await tick(60);
    assert.deepEqual([decoded, closed], [1, 1]);
  } finally {
    delete globalThis.__songLength;
    delete globalThis.AudioContext;
  }
});

test("C10: a file the browser won't open as a song is still decoded when small, and refused when large or too long", async () => {
  const RealAudio = globalThis.Audio;
  let seconds = 95, decoded = 0;
  globalThis.window = globalThis;
  globalThis.Audio = class { load() {} set src(v) { setTimeout(() => this.onerror?.(), 1); } };
  globalThis.AudioContext = class {
    async decodeAudioData() { return decoded++, { duration: seconds, getChannelData: () => new Float32Array(1000).fill(0.5) }; }
    async close() {}
  };
  try {
    const { readMusic } = await fresh("js/music/read.js");
    const got = await readMusic({ ...song(), name: "cut.aac" });
    assert.equal(got.sec, 95);
    assert.equal(got.peaks.length, 200);
    assert.match((await readMusic(song(30e6))).problem, /couldn't read that file as music/);
    assert.equal(decoded, 1, "the large one was never decoded");
    seconds = 1450;
    assert.match((await readMusic(song())).problem, /24:10 long/);
  } finally {
    globalThis.Audio = RealAudio;
    delete globalThis.AudioContext;
  }
});

/* ---------- A10: the journal ---------- */

const JP = [prog("prog-a", "Alpha")];
const JH = "#p=prog-a&v=write&d=2026-12-20";
const PAGE_ID = "prog-a|2026-12-20";
const pagesStore = async () => (await fresh("js/journal/store.js")).journalStore;
const type = async (j, id, v) => {
  const n = document.getElementById(id);
  n.value = v;
  await j.main.dispatch("input", { target: { id } });
};
const settle = () => tick(850); // typing is saved after a short rest
const writeElsewhere = async (more) => (await pagesStore()).update(PAGE_ID, (c) => ({ ...c, ...more, updated: new Date(Date.now() + 1000).toISOString() }));

test("A10: a note on an older kept page never replaces newer words", async () => {
  const j = await page("journal", { programs: JP, hash: JH });
  await type(j, "jn-words", "First words.");
  await settle();
  await writeElsewhere({ words: "First words. A second paragraph.", feel: 4, marks: { e1: "good" } });
  await type(j, "jn-next", "Breathe");
  await settle();
  const kept = await (await pagesStore()).get(PAGE_ID);
  assert.deepEqual([kept.words, kept.next, kept.feel, kept.marks.e1], ["First words. A second paragraph.", "Breathe", 4, "good"]);
  assert.equal(document.getElementById("jn-words").value, kept.words, "the box shows them too");
  await type(j, "jn-words", kept.words + " More.");
  await settle();
  assert.equal((await (await pagesStore()).get(PAGE_ID)).words, "First words. A second paragraph. More.");
});

test("A10: words written in two tabs are both kept; two that don't fit are never cut, and the page says so", async () => {
  const j = await page("journal", { programs: JP, hash: JH });
  await type(j, "jn-words", "Same start.");
  await settle();
  await writeElsewhere({ words: "Same start. From the other tab." });
  await type(j, "jn-words", "Same start. From this one.");
  await settle();
  assert.equal((await (await pagesStore()).get(PAGE_ID)).words, "Same start. From the other tab.\nFrom this one.");
  const long = "a".repeat(1500);
  await writeElsewhere({ words: long });
  await type(j, "jn-words", "b".repeat(1500));
  await settle();
  assert.equal((await (await pagesStore()).get(PAGE_ID)).words, long, "the newer words stay");
  assert.equal(document.getElementById("jn-words").value.length, 1500, "and these stay on the page");
  assert.match(document.getElementById("jn-msg").textContent, /too long to save/);
});

test("A10: coming back to a kept page shows the newer page, and words not saved yet stay", async () => {
  const j = await page("journal", { programs: JP, hash: JH });
  await type(j, "jn-words", "First.");
  await settle();
  await writeElsewhere({ words: "First. Second." });
  document.activeElement.matches = () => false;
  await j.fire("pageshow", { persisted: true });
  assert.match(j.main.innerHTML, /First\. Second\./);
  document.getElementById("jn-words").value = "First. Second."; // as the redrawn box has it
  await writeElsewhere({ next: "Arms" });
  await type(j, "jn-words", "First. Second. Third.");
  await j.fire("pageshow", { persisted: true }); // before the short rest is over
  const kept = await (await pagesStore()).get(PAGE_ID);
  assert.deepEqual([kept.words, kept.next], ["First. Second. Third.", "Arms"]);
});

test("A10: deleting the page still deletes it", async () => {
  const j = await page("journal", { programs: JP, hash: JH });
  await type(j, "jn-words", "First.");
  await settle();
  await j.act("delete");
  await tick(60);
  assert.equal(await (await pagesStore()).get(PAGE_ID), null);
});
