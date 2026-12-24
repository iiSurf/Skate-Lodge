/* Sweep 23 (2026-12-17): coach clips on the page, end to end. The real send sheet, the skater's clip sheet, the replay and
   the coach's page (public/js/coachclip/*.js) run on a made-up page (tests/sweep2-23-harness.mjs), and every fetch is
   answered by the real server code (server/clips.js) over its local store, as tools/dev.mjs does. Tests named "BUG:" fail
   on purpose until the finding is fixed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import {
  HOOKS, STUBS, PUBLIC, tick, until, makeDocument, makeWindow, makeServer, savedJump, FACTS, POINTS, buttons, buttonNamed, dialogs, videosInPage,
} from "./sweep2-23-harness.mjs";

register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: STUBS });

let loads = 0;
async function skaterPage() {
  makeDocument();
  makeWindow();
  const server = makeServer();
  const send = await import(new URL(`js/coachclip/send.js?t=${++loads}`, PUBLIC).href);
  return { server, send };
}
const COACH_IDS = new Set([...readFileSync(new URL("coach.html", PUBLIC), "utf8").matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
async function coachPage(server) {
  const doc = makeDocument({ ids: COACH_IDS });
  makeWindow({ pathname: "/coach" });
  for (const id of ["cc-inbox", "cc-watch"]) doc.getElementById(id).hidden = true;
  globalThis.fetch = server.fetch || globalThis.fetch;
  await import(new URL(`js/coachclip/coach.js?t=${++loads}`, PUBLIC).href);
  const $ = (id) => doc.getElementById(id);
  await until(() => !$("cc-inbox").hidden, "the coach's inbox");
  return $;
}
const SEND = /^Send to rowan_edges$/;
const sendSheet = async (send, record) => {
  await send.openSendSheet(record, async () => null);
  const dialog = dialogs().at(-1);
  await until(() => buttonNamed(dialog, SEND), "the send sheet");
  return dialog;
};
const sentFor = async (server, ref) => (await server.as("glidepenguin", { do: "list" })).clips.filter((c) => c.jump_ref === ref);

/* ---------- passing guards ---------- */

test("a skeleton-only send goes end to end, and the jump's row then says where it went with Watch or delete", async () => {
  const { server, send } = await skaterPage();
  try {
    const record = savedJump(1, { syncId: "ok-1" });
    assert.equal(await send.loadSent(), true, "glidepenguin is linked with rowan_edges");
    assert.deepEqual(send.historyBits(record, async () => null).map((b) => b.textContent), ["Send to your coach"]);
    const dialog = await sendSheet(send, record);
    assert.match(dialog.allText, /Your moving skeleton from this jump\. No video leaves your device/);
    assert.match(dialog.allText, /This device didn't keep the clip, so only the skeleton can be sent\./);
    await buttonNamed(dialog, SEND).click();
    assert.match(dialog.allText, /Sent to rowan_edges\./);
    assert.equal((await sentFor(server, "ok-1")).length, 1);
    const bits = send.historyBits(record, async () => null);
    assert.match(bits[0].textContent, /^Sent to rowan_edges · deletes /);
    assert.equal(bits[1].textContent, "Watch or delete");
  } finally {
    server.done();
  }
});

test("the coach's note, its cues and the skater's reply reach the other side as text, and the reply goes only after a note", async () => {
  const { server, send } = await skaterPage();
  try {
    const s = await server.as("glidepenguin", { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS("note-1"), points: POINTS });
    assert.equal((await server.as("rowan_edges", { do: "note", id: s.id, frame: 12, drawing: [{ pen: "gold", pts: [[0.1, 0.1], [0.4, 0.5]] }], cues: ["Look up", "<b>arms</b> & legs"] })).ok, true);
    await send.loadSent();
    await send.openClip(s.id);
    const dialog = dialogs().at(-1);
    await until(() => buttonNamed(dialog, /^Got it$/), "the note");
    assert.match(dialog.allText, /<b>arms<\/b> & legs/, "the cue is shown as the words typed");
    const t = dialog.find((n) => n.tagName === "TEXTAREA");
    t.value = "<img src=x onerror=alert(1)> thanks";
    await buttonNamed(dialog, /^Send to rowan_edges$/).click();
    const seen = await server.as("rowan_edges", { do: "detail", id: s.id });
    assert.equal(seen.clip.replies[0].body, "<img src=x onerror=alert(1)> thanks");
  } finally {
    server.done();
  }
});

/* ---------- the send sheet ---------- */

test("BUG: 23-a a tap on the coach (or on Skeleton only) while a send is on its way draws a fresh, live Send button, and a second tap sends the same jump twice", async () => {
  const { server, send } = await skaterPage();
  try {
    const dialog = await sendSheet(send, savedJump(1, { syncId: "twice" }));
    server.delay.start = 40;
    const first = buttonNamed(dialog, SEND).click();
    await tick(5);
    assert.match(dialog.allText, /Sending…/);
    /* The skater taps their coach's name, the only one, to check who it goes to. */
    await dialog.find((n) => n.attrs.role === "radio").click();
    const second = buttonNamed(dialog, SEND).click();
    await Promise.all([first, second]);
    assert.equal(server.count("start"), 1, `"start" was asked ${server.count("start")} times; ${(await sentFor(server, "twice")).length} clips of this one jump are now with the coach`);
  } finally {
    server.done();
  }
});

test("BUG: 23-i a tap outside the sheet while it is sending closes it (Not now is off then), and the send goes on with nothing said", async () => {
  const { server, send } = await skaterPage();
  try {
    const dialog = await sendSheet(send, savedJump(1, { syncId: "dismissed" }));
    server.delay.start = 40;
    const going = buttonNamed(dialog, SEND).click();
    await tick(5);
    assert.equal(buttonNamed(dialog, /^Not now$/).disabled, true, "Not now can't be pressed while sending");
    await dialog.dispatch("click"); // the backdrop
    await going;
    await tick(5);
    const sent = (await sentFor(server, "dismissed")).length;
    assert.ok(dialog.open || sent === 0, `the sheet closed mid-send (open: ${dialog.open}) and the clip still went (${sent} sent), with no word on the page`);
  } finally {
    server.done();
  }
});

test("BUG: 23-h tapping a coach or a kind in the send sheet draws the sheet again and drops the focus to the page", async () => {
  const { server, send } = await skaterPage();
  try {
    const dialog = await sendSheet(send, savedJump(1, { syncId: "focus" }));
    const radio = dialog.find((n) => n.attrs.role === "radio");
    radio.focus();
    await radio.click();
    const now = document.activeElement;
    assert.ok(now !== document.body && dialog.contains(now), `after the tap the focus is on <${now.tagName.toLowerCase()}>, outside the sheet (VoiceOver starts the page again)`);
  } finally {
    server.done();
  }
});

test("BUG: 23-e a jump saved before sync ids (no syncId) can be sent, but its row never finds the clip: it keeps offering Send to your coach", async () => {
  const { server, send } = await skaterPage();
  try {
    const record = savedJump(1);
    delete record.syncId;
    const dialog = await sendSheet(send, record);
    await buttonNamed(dialog, SEND).click();
    assert.match(dialog.allText, /Sent to rowan_edges\./);
    const bits = send.historyBits(record, async () => null).map((b) => b.textContent);
    assert.ok(!bits.includes("Send to your coach"), `the row still says ${JSON.stringify(bits)} after the clip went; it can't be watched or deleted from here`);
  } finally {
    server.done();
  }
});

/* ---------- the skater's clip sheet ---------- */

test("BUG: 23-b a clip whose coach can't take clips now (paused, or no longer a coach in the club) says it has been deleted, and can't be deleted", async () => {
  const { server, send } = await skaterPage();
  try {
    /* my_clips lists every clip the skater sent, with linked: clip_pair(coach, student) (0044). clip_detail and
       clip_access refuse while the pair doesn't stand; clip_delete does not (supabase/tests/sweep2_23_clip_unlinked.sql). */
    const id = "11111111-1111-4111-8111-111111111111";
    server.override.list = () => ({
      ok: true, notes: [],
      clips: [{ id, kind: "skeleton", coach: "rowan_edges", student: "glidepenguin", mine: true, jump: "salchow", level: 1, jump_ref: "paused-1", sent_at: new Date().toISOString(), deletes_at: new Date(Date.now() + 25 * 86400e3).toISOString(), note: null, replies: [], linked: false }],
    });
    server.override.detail = () => ({ ok: false });
    let deleted = 0;
    server.override.delete = () => ((deleted += 1), { ok: true });
    await send.loadSent();
    const bits = send.historyBits(savedJump(1, { syncId: "paused-1" }), async () => null);
    await bits[1].click();
    const dialog = dialogs().at(-1);
    await until(() => /deleted/.test(dialog.allText), "the sheet");
    const offers = [...bits, ...buttons(dialog)].map((b) => b.textContent);
    assert.ok(offers.some((t) => /Delete/.test(t)), `the row says "${bits[0].textContent}", the sheet says "${dialog.allText}", and the only buttons are ${JSON.stringify(offers)}: the clip is still kept until its day, with no way to delete it short of unlinking`);
  } finally {
    server.done();
  }
});

test("BUG: 23-g closing the clip sheet while Watch it is still opening leaves the hidden video (and its watch link) in the page", async () => {
  const { server, send } = await skaterPage();
  try {
    const id = "22222222-2222-4222-8222-222222222222";
    server.override.detail = () => ({ ok: true, clip: { id, kind: "video", coach: "rowan_edges", student: "glidepenguin", mine: true, jump: "salchow", level: 1, sent_at: new Date().toISOString(), deletes_at: new Date(Date.now() + 25 * 86400e3).toISOString(), points: POINTS, note: null, replies: [] } });
    server.override.watch = () => ({ ok: true, url: "https://abc.supabase.co/storage/v1/object/sign/coach-clips/x.mp4?token=t", seconds: 120 });
    server.delay.watch = 30;
    await send.openClip(id);
    const dialog = dialogs().at(-1);
    await until(() => buttonNamed(dialog, /^Watch it$/), "the clip sheet");
    const opening = buttonNamed(dialog, /^Watch it$/).click();
    await tick(5);
    dialog.close(); // Escape, or a swipe down
    await opening;
    await tick(20);
    assert.equal(videosInPage().length, 0, `${videosInPage().length} hidden <video> left in the page, src ${videosInPage()[0]?.src}`);
  } finally {
    server.done();
  }
});

test("BUG: 23-g a replay that can't open (the clip was deleted a moment ago) leaves its hidden video in the page, one more each tap", async () => {
  makeDocument();
  makeWindow();
  const { makeStage } = await import(new URL("js/coachclip/view.js", PUBLIC).href);
  for (let k = 0; k < 2; k++) await assert.rejects(makeStage({ kind: "video", points: POINTS }, { getUrl: async () => null }), /can't be watched now/);
  assert.equal(videosInPage().length, 0, `${videosInPage().length} <video> elements left behind after two failed opens`);
});

/* ---------- the coach's page ---------- */

/* A jump sent to the coach is a picture to tap, with the student's name and the jump under it. */
const jumpSent = ($, jump = "") => $("cc-inbox-list").find((n) => n.tagName === "BUTTON" && n.allText.includes("glidepenguin") && n.allText.includes(jump));
async function coachWithClips(server, jumps) {
  const ids = [];
  for (const [ref, jump] of jumps) ids.push((await server.as("glidepenguin", { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS(ref, jump), points: POINTS })).id);
  return ids;
}

test("BUG: 23-c the coach's Send back stays live for 1.5 s after a note went: a second tap sends it again, using up a change and making a second cue card", async () => {
  const server = makeServer();
  try {
    await coachWithClips(server, [["c-1", "salchow"]]);
    const $ = await coachPage(server);
    await jumpSent($).click();
    await buttonNamed($("cc-watch"), /^Write cues$/).click();
    await buttonNamed($("cc-watch"), /^Look up$/).click();
    const back = buttonNamed($("cc-watch"), /^Send back to glidepenguin$/);
    await back.click();
    assert.match($("cc-watch").allText, /Sent to glidepenguin\./);
    await back.click(); // a double tap, or a second tap because nothing seemed to happen
    assert.equal(server.count("note"), 1, `the note was sent ${server.count("note")} times`);
  } finally {
    server.done();
  }
});

test("BUG: 23-d the coach taps Watch on one clip, then on another: the slower answer wins, so the first clip shows under the second tap", async () => {
  const server = makeServer();
  try {
    const [salchow] = await coachWithClips(server, [["d-1", "salchow"], ["d-2", "waltz"]]);
    server.delay.detail = (b) => (b.id === salchow ? 60 : 0);
    const $ = await coachPage(server);
    const watch = (jump) => jumpSent($, jump);
    const first = watch("Salchow").click();
    await tick(5);
    await watch("Waltz jump").click();
    await first;
    await tick(10);
    const shown = $("cc-watch").find((n) => n.tagName === "H2")?.textContent;
    assert.equal(shown, "Waltz jump", `the coach tapped Waltz jump last; the page shows ${shown}`);
  } finally {
    server.done();
  }
});

test("BUG: 23-j three picked cues plus the coach's own words go as four, and the database refuses the note", async () => {
  const server = makeServer();
  try {
    await coachWithClips(server, [["j-1", "salchow"]]);
    const $ = await coachPage(server);
    await jumpSent($).click();
    await buttonNamed($("cc-watch"), /^Write cues$/).click();
    for (const p of [/^Knees bent on landing$/, /^Arms in fast$/, /^Look up$/]) await buttonNamed($("cc-watch"), p).click();
    const own = $("cc-watch").find((n) => n.tagName === "INPUT" && n.attrs["aria-label"] === "Or your own words");
    own.value = "Push from the toe";
    await own.dispatch("input");
    const count = $("cc-watch").find((n) => n.tagName === "P" && /of 3 cues/.test(n.textContent))?.textContent;
    await buttonNamed($("cc-watch"), /^Send back to glidepenguin$/).click();
    const sent = server.calls.filter((c) => c.do === "note").map((c) => c.body.cues.length);
    assert.ok(sent.every((n) => n <= 3), `the page said "${count}" and sent ${JSON.stringify(sent)} cues; the answer: "${$("cc-watch").find((n) => n.attrs["aria-live"] === "polite")?.textContent}"`);
  } finally {
    server.done();
  }
});

test("BUG: 23-h the coach's Draw on it / Write cues draws the note screen and drops the focus to the page", async () => {
  const server = makeServer();
  try {
    await coachWithClips(server, [["h-1", "salchow"]]);
    const $ = await coachPage(server);
    await jumpSent($).click();
    const write = buttonNamed($("cc-watch"), /^Write cues$/);
    write.focus();
    await write.click();
    const now = document.activeElement;
    assert.ok(now !== document.body && $("cc-watch").contains(now), `the focus is on <${now.tagName.toLowerCase()}> after Write cues`);
  } finally {
    server.done();
  }
});

/* ---------- what each side is told ---------- */

test("BUG: 23-l Got it tells the skater \"rowan_edges sees that you've got it\", but nothing on the coach's page ever shows the answer", async () => {
  const { server, send } = await skaterPage();
  try {
    const s = await server.as("glidepenguin", { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS("l-1"), points: POINTS });
    await server.as("rowan_edges", { do: "note", id: s.id, frame: 12, drawing: [], cues: ["Look up"] });
    await send.loadSent();
    await send.openClip(s.id);
    const dialog = dialogs().at(-1);
    await until(() => buttonNamed(dialog, /^Got it$/), "the note");
    await buttonNamed(dialog, /^Got it$/).click();
    assert.match(dialog.allText, /rowan_edges sees that you've got it\./);
    assert.equal((await server.as("rowan_edges", { do: "detail", id: s.id })).clip.note.answer, "got-it", "the answer is kept and sent to the coach's page");
    const $ = await coachPage(server);
    const inbox = $("cc-inbox-list").allText;
    await jumpSent($).click();
    const shown = `${inbox} | ${$("cc-watch").allText}`;
    assert.match(shown, /got it/i, `the coach's inbox and replay say: ${shown}`);
  } finally {
    server.done();
  }
});

test("BUG: 23-m Add to tonight's plan with a full plan (30 skills) says the jump \"isn't in the skill lists\"", async () => {
  const { server, send } = await skaterPage();
  try {
    localStorage.setItem("skatelodge.practice.v1", JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: Array.from({ length: 30 }, (_, k) => ({ skillId: `basic-${k}`, target: null })) }, sessions: [] }));
    const s = await server.as("glidepenguin", { do: "start", coach: "rowan_edges", kind: "skeleton", facts: { ...FACTS("m-1"), jump: "waltz" }, points: POINTS });
    await server.as("rowan_edges", { do: "note", id: s.id, frame: 12, drawing: [], cues: ["Look up"] });
    await send.loadSent();
    await send.openClip(s.id);
    const dialog = dialogs().at(-1);
    await until(() => buttonNamed(dialog, /^Add to tonight's plan$/), "the note");
    await buttonNamed(dialog, /^Add to tonight's plan$/).click();
    const said = dialog.find((n) => n.attrs["aria-live"] === "polite").textContent;
    assert.doesNotMatch(said, /isn't in the skill lists/, `a waltz jump is in the lists; the plan was only full. It said: ${said}`);
  } finally {
    server.done();
  }
});

/* ---------- the separate review's findings (2026-12-22) ---------- */

test("a send whose answer was lost isn't sent again: the list is asked first, and the sheet then says it went", async () => {
  const { server, send } = await skaterPage();
  try {
    const dialog = await sendSheet(send, savedJump(1, { syncId: "lost" }));
    const real = globalThis.fetch;
    let lose = true;
    globalThis.fetch = async (url, init) => {
      const r = await real(url, init);
      if (lose && /"do":"start"/.test(String(init?.body))) throw ((lose = false), new TypeError("the connection dropped"));
      return r;
    };
    await buttonNamed(dialog, SEND).click();
    assert.match(dialog.allText, /No signal/);
    await buttonNamed(dialog, SEND).click();
    assert.match(dialog.allText, /Sent to rowan_edges\./);
    globalThis.fetch = real;
    assert.equal((await sentFor(server, "lost")).length, 1);
  } finally {
    server.done();
  }
});

test("after a good send the jump isn't offered again, even when the list can't be asked for", async () => {
  const { server, send } = await skaterPage();
  try {
    const record = savedJump(1, { syncId: "nolist" }), dialog = await sendSheet(send, record);
    server.override.list = () => ({ ok: false, why: "server" });
    await buttonNamed(dialog, SEND).click();
    assert.equal(send.wasSent(record), true);
    assert.match(send.historyBits(record, async () => null)[0].textContent, /^Sent to rowan_edges/);
  } finally {
    server.done();
  }
});
