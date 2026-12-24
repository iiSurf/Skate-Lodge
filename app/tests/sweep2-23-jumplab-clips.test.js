/* Sweep 23 (2026-12-17): Jump Lab's side of coach clips, on the real page code (public/js/jumplab.js and coachclip/send.js)
   in the made-up browser of tests/sweep2-23-harness.mjs, with the tracker, history store and sync as in
   tests/hunt-jumplab.test.js, and every clip ask answered by the real server code over its local store. Tests named
   "BUG:" fail on purpose until the finding is fixed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { HOOKS, STUBS, PUBLIC, tick, until, El, makeDocument, makeWindow, makeServer, madeUpPose, savedJump, FACTS, buttons, buttonNamed, dialogs } from "./sweep2-23-harness.mjs";

register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: STUBS });

const IDS = new Set([...readFileSync(new URL("jumplab.html", PUBLIC), "utf8").matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
let loads = 0;
async function openPage({ jumps = [] } = {}) {
  const lists = {
    "[data-speed]": ["1", "0.5", "0.25", "0.125"].map((s) => Object.assign(new El("button"), { dataset: { speed: s } })),
    "[data-outcome]": ["landed", "two-footed", "stepped-out", "under-rotated", "popped", "fell"].map((o) => Object.assign(new El("button"), { dataset: { outcome: o } })),
  };
  const doc = makeDocument({ ids: IDS, lists });
  makeWindow();
  globalThis.addEventListener = (t, fn) => (listeners[t] = fn);
  for (const id of ["step-find", "step-who", "step-replay", "step-result", "step-save", "status", "status-slow", "status-bar", "history-clear", "save-when-note", "send-coach", "cc-kept"]) doc.getElementById(id).hidden = true;
  globalThis.__jl = { tracker: { pose: (k) => madeUpPose(k) }, history: { jumps: jumps.map((j) => ({ ...j })), clips: new Map(), next: Math.max(0, ...jumps.map((j) => j.id)) + 1 }, forgot: [] };
  await import(new URL(`js/jumplab.js?page=${++loads}`, PUBLIC).href);
  await tick(30);
  return (id) => doc.getElementById(id);
}

/* A clip the page can open: an MP4 header whose timing table says 60 frames a second (no picture, so only the skeleton can go). */
function clipFile() {
  const box = (type, ...parts) => {
    const body = Buffer.concat(parts), head = Buffer.alloc(8);
    head.writeUInt32BE(8 + body.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, body]);
  };
  const hdlr = Buffer.alloc(24); hdlr.write("vide", 8, "latin1");
  const mdhd = Buffer.alloc(24); mdhd.writeUInt32BE(600, 12);
  const stts = Buffer.alloc(16); stts.writeUInt32BE(1, 4); stts.writeUInt32BE(600, 8); stts.writeUInt32BE(10, 12);
  const moov = box("moov", box("trak", box("mdia", box("hdlr", hdlr), box("mdhd", mdhd), box("minf", box("stbl", box("stts", stts))))));
  return Object.assign(new Blob([box("ftyp", Buffer.alloc(8)), moov]), { name: "clip.mov", lastModified: Date.now() - 86400000 });
}

async function trackAndSave($) {
  $("file").files = [clipFile()];
  await $("file").dispatch("change");
  await until(() => !$("step-find").hidden, "step 2");
  $("find-at").value = "0";
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
  await $("who-canvas").dispatch("click", { clientX: 50, clientY: 55 });
  await until(() => !$("step-save").hidden, "the save step");
  $("save-jump").value = "salchow";
  $("save-level").value = "1";
  await document.querySelectorAll("[data-outcome]").find((b) => b.dataset.outcome === "landed").click();
  $("save-when").value = "2026-12-10T18:00";
  await $("save-form").dispatch("submit");
  await tick(20);
}
/* A tap on a jump's picture opens it, with what was sent beside its replay (2026-12-24). */
const listeners = {};
async function openRow($, li) {
  location.hash = li.children[0].href;
  await listeners.hashchange();
  await until(() => $("saved").children[1]?.children.length, "the jump's own page");
  return $("saved").children[1];
}
const sendFromSheet = async () => {
  const dialog = dialogs().at(-1);
  await until(() => buttonNamed(dialog, /^Send to rowan_edges$/), "the send sheet");
  await buttonNamed(dialog, /^Send to rowan_edges$/).click();
  assert.match(dialog.allText, /Sent to rowan_edges\./);
  await tick(950); // the sheet closes itself
};

test("Coach from the save step: the jump goes, and its row in Your jumps then says so", async () => {
  const server = makeServer();
  try {
    const $ = await openPage();
    await trackAndSave($);
    assert.equal($("send-coach").hidden, false, "linked with a coach, so Coach stands beside Save");
    await $("send-coach").click();
    await sendFromSheet();
    const { clips } = await server.as("glidepenguin", { do: "list" });
    assert.equal(clips.length, 1);
    assert.equal(clips[0].kind, "skeleton");
    await until(() => /Sent to rowan_edges/.test($("history").allText), "the row's pill");
  } finally {
    server.done();
  }
});

test("BUG: 23-k after a send from the save step, Send to your coach stays there, and a second tap sends the same jump again", async () => {
  const server = makeServer();
  try {
    const $ = await openPage();
    await trackAndSave($);
    await $("send-coach").click();
    await sendFromSheet();
    const shown = !$("send-coach").hidden;
    if (shown) {
      await $("send-coach").click();
      await sendFromSheet();
    }
    const { clips } = await server.as("glidepenguin", { do: "list" });
    assert.equal(clips.length, 1, `Send to your coach still showing after the send: ${shown}; clips of this one jump with the coach: ${clips.length} (each counts against 5 a day and 20 kept)`);
  } finally {
    server.done();
  }
});

test("BUG: 23-f deleting a jump that was sent leaves its clip with the coach, and the page no longer offers any way to delete it", async () => {
  const server = makeServer();
  try {
    assert.equal((await server.as("glidepenguin", { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS("s1"), points: savedJump(1).points })).ok, true);
    const $ = await openPage({ jumps: [savedJump(1, { syncId: "s1" })] });
    await until(() => /Sent to rowan_edges/.test($("history").allText), "the sent row");
    const side = await openRow($, $("history").children[0]);
    await until(() => buttonNamed(side, /^Watch or delete$/), "its own way to the clip");
    await buttonNamed(side, /^Delete$/).click();
    await tick(20);
    const left = (await server.as("glidepenguin", { do: "list" })).clips.length;
    const offers = [...buttons($("history")), ...buttons($("cc-kept"))].map((b) => b.textContent).filter((t) => /Watch or delete|Delete from/.test(t));
    assert.ok(left === 0 || offers.length > 0, `the jump is gone from Your jumps, ${left} clip of it is still with rowan_edges for up to 30 days, and the page offers ${JSON.stringify(offers)}`);
  } finally {
    server.done();
  }
});
