/* Jump Lab's side of "send a jump to your coach" (the owner, 2026-11-20 and 2026-12-01; drawing design/coach-clip.html,
   approved 2026-12-13 with "Typed replies too"). SECURITY.md section 7.

   - Send to your coach: a sheet that says exactly what the coach will see and never see, and warns about other people in
     the background, before the one tap that sends. Nothing is sent by itself.
   - Before the video leaves the phone, its location and filming time are taken out of the file (jump/strip.js).
   - Your jumps says which were sent, to whom, and when each is deleted, with Delete from coach.
   - The coach's note: their drawing on the frame they paused on, up to 3 cues, Got it, Add to tonight's plan, and a typed
     reply to that coach about that clip (280 characters). ⋯ holds Report and Delete.
   Text from anyone goes on the page as text only. */

import { clipCall, upload, say, ringSweep } from "./api.js";
import { makeStage, controls, paintStrokes } from "./view.js";
import { stripClip, WHY } from "../jump/strip.js";
import { bodiesIn } from "../jump/best.js";
import { drawSkeleton } from "../jump/draw.js";
import { openLog } from "../practice/log.js";
import { skillForJump } from "../celebrate/stamps.js";
import { syncSoon } from "../account/auto.js";
import { stamp } from "../account/stamps.js";
import { thing, goIcon } from "../frame/icons.js";
import { askFirst } from "../frame/ask.js";

const JUMPS = { waltz: "Waltz jump", "toe-loop": "Toe loop", salchow: "Salchow", loop: "Loop", flip: "Flip", lutz: "Lutz", axel: "Axel", other: "Another jump" };
const LEVELS = { 1: "single", 2: "double", 3: "triple", 4: "quad" };
const OUTCOMES = { landed: "Landed", "two-footed": "Two footed", "stepped-out": "Stepped out", "under-rotated": "Under rotated", popped: "Popped", fell: "Fell" };
const REPLY_MAX = 280;
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, run) => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", run);
  return b;
};
const longDay = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
const shortDay = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const whenSent = (iso) => (sameDay(iso, Date.now()) ? "today" : new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }));
export const jumpName = (c) => JUMPS[c.jump] || "Jump";
const av = (name) => {
  const a = el("span", "sf-av", String(name || "?").slice(0, 1).toUpperCase());
  a.style.setProperty("--c", "#e6a477");
  return a;
};

/* ---------- what this skater sent, by jump ---------- */

let sent = { clips: [], notes: [] }, coaches = null, listed = false; // listed: whether the last ask for the list was answered
/* Every copy of a jump, newest first: with two, only the older was shown, and deleting it left the coach the other (bug hunt, 2026-12-26). */
const copiesOf = (j) => (j?.syncId ? sent.clips.filter((c) => c.jump_ref === j.syncId) : []);

/* Fetches the list and the linked coaches. Resolves to true when this skater can send at all. */
export async function loadSent() {
  const [list, co] = await Promise.all([clipCall("list"), coaches ? Promise.resolve({ ok: true, coaches }) : clipCall("coaches")]);
  listed = Boolean(list?.ok);
  if (listed) sent = { clips: list.clips || [], notes: list.notes || [] };
  if (co?.ok) coaches = co.coaches || [];
  return Boolean(coaches?.length);
}
export const canSend = () => Boolean(coaches?.length);
export const wasSent = (j) => copiesOf(j).length > 0;

/* The jump's own id, which the clip is kept under so its row can find it. One saved before sync ids gets one now. */
async function refOf(record) {
  if (!record.syncId) {
    try {
      record.syncId = await (await import("../jump/history.js")).syncIdOf(record.id);
    } catch {}
    record.syncId ||= crypto.randomUUID();
  }
  return record.syncId;
}

/* What a row in Your jumps gets: a line saying where it went, and buttons. j: the saved jump; getFile() resolves to its
   clip if the phone kept one. */
export function historyBits(j, getFile) {
  const copies = copiesOf(j), bits = [];
  for (const c of copies) {
    const pill = el("span", `cc-pill${c.note ? " cc-pill--note" : ""}`, c.note ? `A note from ${c.coach}` : `Sent to ${c.coach} · deletes ${shortDay(c.deletes_at)}`);
    bits.push(pill, button(`${c.note ? "See the note" : c.linked === false ? "See or delete" : "Watch or delete"}${copies.length > 1 ? `, ${c.coach}` : ""}`, "btn btn--plain btn--small", () => openClip(c.id)));
  }
  if (!copies.length && canSend() && bodiesIn(j) >= 10) {
    bits.push(button("Send to your coach", "btn btn--plain btn--small", () => openSendSheet(j, getFile)));
  }
  return bits;
}

/* The same line, for a jump's tile, or "" for one that was never sent. */
export function sentWords(j) {
  const copies = copiesOf(j), c = copies.find((x) => x.note) || copies[0];
  return !c ? "" : c.note ? `A note from ${c.coach}` : `Sent to ${c.coach}`;
}
/* Coaches' notes on clips they still have, newest first: a line each, with a 1 on the ones not answered yet
   (design/new-look-more-train.jpg and -desk.jpg). */
export function coachLines() {
  const notes = sent.clips.filter((c) => c.note).sort((a, b) => (a.note.at < b.note.at ? 1 : -1)), one = new Set(notes.map((c) => c.coach)).size === 1;
  return notes.map((c) => {
    const b = button("", "lk-ln", () => openClip(c.id)), words = el("span", "lk-words"), who = el("b"), end = el("span", "lk-end"), mark = thing("coach", { small: true });
    who.append(el("span", "jl-narrow", one ? "From your coach" : `From ${c.coach}`), el("span", "jl-wide", c.coach));
    words.append(who, el("small", null, c.note.cues?.length ? `“${c.note.cues[0]}”` : jumpName(c)));
    if (c.note.answer) end.append(goIcon());
    else end.append(el("span", "lk-pill", "1"), el("span", "sr", " not answered yet"));
    b.append(mark, words, end);
    return b;
  });
}

/* Notes whose clip is gone stay with the skater. And a clip whose jump is no longer in Your jumps (deleted here, while the
   coach still has it) is listed with its own button, so it can always be watched or deleted (sweep 2, 2026-12-22).
   jumps: the saved jumps the list shows. */
export function keptNotes(box, jumps = []) {
  if (!box) return;
  const refs = new Set(jumps.map((j) => j.syncId).filter(Boolean));
  const loose = sent.clips.filter((c) => !refs.has(c.jump_ref)).map((c) => {
    const card = el("article", "card stack cc-kept");
    card.append(el("p", "cc-lab", `${jumpName(c)} · still with ${c.coach}`));
    card.append(el("p", "note", `Sent ${whenSent(c.sent_at)}, but it doesn't match a jump in Your jumps on this device. Your coach's copy is deleted ${shortDay(c.deletes_at)}, or sooner if you delete it.`));
    card.append(button(c.linked === false ? "See or delete" : "Watch or delete", "btn btn--plain btn--small", () => openClip(c.id)));
    return card;
  });
  box.replaceChildren(...loose, ...sent.notes.map((n) => {
    const card = el("article", "card stack cc-kept");
    card.append(el("p", "cc-lab", `${jumpName(n)} · a note from ${n.gone ? "a past coach" : n.coach}`));
    card.append(frameFromPose(n.pose, n.drawing));
    if (n.cues?.length) card.append(cueList(n.cues));
    card.append(el("p", "note", "The clip was deleted; the note stays with you."));
    return card;
  }));
  box.hidden = !loose.length && !sent.notes.length;
}

/* ---------- the sheet: Send to your coach ---------- */

/* The last send of a jump whose answer was lost or didn't say, by the jump's id: { id, coach, kind }, with id null when even
   the start had no answer. Kept while the page is open, so the next Send, in this sheet or a new one, finds out about that
   one first and never sends it twice (sweep 3, 2026-12-23). */
const unchecked = new Map();
/* An answer that says nothing about the clip itself. */
const noWord = (x) => !x?.why || ["signal", "server", "signin"].includes(x.why);

export async function openSendSheet(record, getFile) {
  const dialog = el("dialog", "bell-sheet cc-sheet");
  dialog.setAttribute("aria-labelledby", "cc-send-h");
  const inn = el("div", "bell-in");
  dialog.append(inn);
  document.body.append(dialog);
  /* While a send is on its way the sheet stays, with its choices as they are; once it went it can only close (sweep 2,
     2026-12-22: a second tap sent the same jump twice, and a tap outside hid what happened). */
  let sending = false, went = false;
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("cancel", (e) => sending && e.preventDefault());
  dialog.addEventListener("click", (e) => e.target === dialog && !sending && dialog.close());
  const h = el("h2", "cc-h", "Send to your coach");
  h.id = "cc-send-h";
  inn.append(el("div", "bell-grab"), h, el("p", "note", "Getting your clip ready on this device…"));
  dialog.showModal();

  await loadSent();
  /* A row's jump comes without its body points (jump/history.js): they are read now that it may be sent. */
  if (!record.points) {
    const whole = await import("../jump/history.js").then((h) => h.getJump(record.id)).catch(() => null);
    if (!whole) {
      const ok = button("Close", "btn btn--plain", () => dialog.close());
      return inn.replaceChildren(el("div", "bell-grab"), h, el("p", "note", "This jump couldn't be read on this device. It may have been deleted."), ok);
    }
    record = whole;
  }
  /* Sent from another device since this page was opened: said, never sent twice by surprise (bug hunt, 2026-12-26). */
  if (wasSent(record) && !unchecked.has(record.syncId)) {
    const c = copiesOf(record)[0];
    onChange?.();
    return inn.replaceChildren(el("div", "bell-grab"), h, el("p", null, `You already sent this jump. ${c.coach} can watch it until ${shortDay(c.deletes_at)}, unless you delete it.`),
      button("Watch or delete", "btn", () => (dialog.close(), openClip(c.id))), button("Close", "btn btn--plain", () => dialog.close()));
  }
  const file = await getFile?.().catch(() => null);
  const stripped = file ? await stripClip(file) : { ok: false, why: "none" };
  let coach = coaches?.[0]?.username || null, kind = stripped.ok ? "video" : "skeleton";

  /* focus: the choice just made. The sheet is drawn again, so its new button takes the focus. */
  const draw = (focus = null) => {
    if (sending || went) return;
    const keys = new Map();
    const kids = [el("div", "bell-grab"), h];
    if (!coaches?.length) {
      kids.push(el("p", null, "You aren't linked with a coach yet. A coach's invite from your club links you."));
      kids.push(button("Close", "btn btn--plain", () => dialog.close()));
      return inn.replaceChildren(...kids);
    }
    const list = el("div", "cc-coaches");
    list.setAttribute("role", "radiogroup");
    list.setAttribute("aria-label", "Coach");
    for (const c of coaches) {
      const b = button("", `cc-who${c.username === coach ? " is-on" : ""}`, () => !sending && !went && ((coach = c.username), draw(`coach ${c.username}`)));
      keys.set(`coach ${c.username}`, b);
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(c.username === coach));
      const words = el("span", "cc-who-words");
      words.append(el("b", null, c.username), el("span", null, `Your coach${c.club ? ` at ${c.club}` : ""}`));
      b.append(av(c.username), words, el("i", null, c.username === coach ? "✓" : ""));
      list.append(b);
    }
    const seg = el("div", "seg cc-seg");
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", "What to send");
    for (const [k, t] of [["video", "Video and skeleton"], ["skeleton", "Skeleton only"]]) {
      const b = button(t, null, () => !sending && !went && ((kind = k), draw(`kind ${k}`)));
      keys.set(`kind ${k}`, b);
      b.setAttribute("aria-pressed", String(kind === k));
      if (k === "video" && !stripped.ok) b.disabled = true;
      seg.append(b);
    }
    const sees = el("ul", "cc-sees");
    const secs = stripped.ok ? Math.max(1, Math.round(stripped.seconds)) : null;
    sees.append(
      el("li", null, kind === "video" ? `This clip, ${secs} ${secs === 1 ? "second" : "seconds"}, with your skeleton` : "Your moving skeleton from this jump. No video leaves your device"),
      el("li", null, `${jumpName(record)}${record.jump === "waltz" ? "" : `, ${LEVELS[record.level]}`}, ${OUTCOMES[record.outcome] || "not said"}, and what Jump Lab measured`),
      el("li", "no", "Never your rink, the time, or your other jumps"),
    );
    const warn = el("div", "cc-warn");
    const look = el("p");
    look.append(el("b", null, "Look before you send: "), "is anyone else in the background? Only send clips of you.");
    warn.append(look, el("p", null, `Only ${coach} can watch it, for 30 days. Delete it sooner, or unlink, and it's gone. Skate Lodge doesn't let anyone download it, but a screen can always be filmed.`));
    if (!stripped.ok && file) warn.append(el("p", null, `The video can't go: ${WHY[stripped.why] || "it couldn't be read."} The skeleton can.`));
    if (!file) warn.append(el("p", null, "This device didn't keep the clip, so only the skeleton can be sent."));
    const msg = el("p", "note");
    msg.setAttribute("aria-live", "polite");
    const go = button(`Send to ${coach}`, "btn", async () => {
      if (go.disabled) return;
      go.disabled = not.disabled = sending = true;
      msg.textContent = "Sending…";
      const fail = (why) => {
        msg.textContent = say(why);
        go.disabled = not.disabled = sending = false;
      };
      const ref = await refOf(record);
      const arrived = () => {
        msg.textContent = `Sent to ${coach}.`;
        went = true;
        not.disabled = sending = false;
        not.textContent = "Close";
        onChange?.();
        setTimeout(() => dialog.open && dialog.close(), 900);
      };
      /* The last send as the list has it now: the clip, undefined when it isn't there, or null when the list can't be read. */
      const landed = async (last) => {
        await loadSent();
        if (!listed) return null;
        return sent.clips.find((c) => (last.id ? c.id === last.id : c.jump_ref === ref && c.coach === last.coach && c.kind === last.kind));
      };
      /* It arrived, but as something else or with another coach than chosen now. That is said before anything more goes, and
         deleting it is the skater's own tap (the separate review, 2026-12-23). */
      const already = (c) => {
        msg.replaceChildren(
          `${c.kind === "video" ? "Your video and skeleton" : "Your skeleton, with no video,"} already arrived: ${c.coach} can watch until ${shortDay(c.deletes_at)}, unless you delete it. Tap Send to ${kind === "video" ? "send the video and skeleton" : "send the skeleton only"} to ${coach} too. `,
          button("Watch or delete", "btn btn--plain btn--small", () => (msg.replaceChildren(), openClip(c.id))),
        );
        go.disabled = not.disabled = sending = false;
        onChange?.();
      };
      /* It went, whether or not the list can be asked for now. */
      const wentAs = async (id) => {
        unchecked.delete(ref);
        const now = Date.now();
        sent.clips.unshift({ id, kind, coach, mine: true, jump: record.jump, level: record.level, jump_ref: ref, sent_at: new Date(now).toISOString(), deletes_at: new Date(now + 30 * 86400e3).toISOString(), note: null, replies: [], linked: true });
        arrived();
        await loadSent();
        onChange?.();
      };
      const last = unchecked.get(ref);
      if (last) {
        const same = last.coach === coach && last.kind === kind;
        let got = await landed(last);
        if (got === null) return fail("signal");
        /* It isn't in the list, so nobody can watch it, but the file may be waiting to be checked. It's asked about again,
           and sent anew only once it's gone or refused; one meant for another coach, or as something else, is taken back. */
        if (!got && last.id) {
          msg.textContent = "Checking it arrived safely…";
          const again = await clipCall(same ? "done" : "delete", { id: last.id });
          if (same && again?.ok) return wentAs(last.id);
          if (!again?.ok && noWord(again) && (same || again?.why)) return fail(again?.why);
          /* "Gone" is also said of one that was checked a moment ago. */
          if (same) got = await landed(last);
          if (got === null) return fail("signal");
        }
        unchecked.delete(ref);
        if (got) return same ? arrived() : already(got);
        msg.textContent = "Sending…";
      }
      const m = record.measured || {};
      const found = record.points?.frames?.length ? Math.round((100 * record.points.frames.filter(Boolean).length) / record.points.frames.length) : null;
      const r = await clipCall("start", {
        coach, kind, bytes: stripped.bytes, seconds: stripped.seconds, fps: stripped.fps ?? m.fps,
        facts: { jump: record.jump, level: record.level, outcome: record.outcome, turnsLow: m.turnsLow, turnsHigh: m.turnsHigh, clear: m.clear, rough: m.rough, bodyPct: found, jumpRef: ref },
        points: record.points,
      });
      if (!r?.ok) {
        if (noWord(r) && r?.why !== "signin") unchecked.set(ref, { id: null, coach, kind });
        return fail(r?.why);
      }
      if (kind === "video") {
        const ok = await upload(r.upload, stripped.blob, (f) => (msg.textContent = `Sending… ${Math.round(f * 100)}%`));
        if (!ok) {
          clipCall("delete", { id: r.id });
          return fail("missing");
        }
        msg.textContent = "Checking it arrived safely…";
        const done = await clipCall("done", { id: r.id });
        if (!done?.ok) {
          if (noWord(done)) unchecked.set(ref, { id: r.id, coach, kind });
          return fail(done?.why);
        }
      }
      await wentAs(r.id);
    });
    const not = button("Not now", "btn btn--plain", () => dialog.close());
    const acts = el("div", "cc-acts");
    acts.append(not, go);
    kids.push(list, seg, el("p", "cc-lab", `${coach} will see`), sees, warn, msg, acts);
    inn.replaceChildren(...kids);
    keys.get(focus)?.focus({ preventScroll: true });
  };
  draw();
}

/* ---------- one sent clip: its status, the note, and the answer ---------- */

let onChange = null;
export const whenChanged = (f) => (onChange = f);

function cueList(cues) {
  const ol = el("ol", "cc-cues");
  for (const c of cues) ol.append(el("li", null, c));
  return ol;
}

/* The frame the coach drew on, from its skeleton only (once the clip is gone). */
function frameFromPose(pose, drawing) {
  const box = el("div", "cc-stage");
  const c = el("canvas");
  box.append(c);
  requestAnimationFrame(() => {
    const w = box.clientWidth || 300, h = Math.round(w * 0.6), dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.style.width = w + "px";
    c.style.height = h + "px";
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext("2d");
    g.fillStyle = "#dfe8f1";
    g.fillRect(0, 0, c.width, c.height);
    if (Array.isArray(pose)) drawSkeleton(g, pose, ([x, y]) => [x * c.width, y * c.height], { width: 3 });
    paintStrokes(g, drawing, c.width, c.height);
  });
  return box;
}

export async function openClip(id) {
  const dialog = el("dialog", "bell-sheet cc-sheet cc-sheet--tall");
  dialog.setAttribute("aria-labelledby", "cc-clip-h");
  const inn = el("div", "bell-in");
  dialog.append(inn);
  document.body.append(dialog);
  let stage = null, closed = false;
  dialog.addEventListener("close", () => ((closed = true), stage?.close(), dialog.remove()));
  /* A replay that finishes opening after the sheet was closed is put away at once. */
  const keep = (made) => (closed && made ? (made.close(), null) : made);
  dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
  inn.append(el("div", "bell-grab"), el("p", "note", "Opening…"));
  dialog.showModal();

  const r = await clipCall("detail", { id });
  if (closed) return;
  if (!r?.ok) {
    /* A coach who can't take clips just now can't see it, and nor can this page; but it's still kept, so it can still be
       deleted (sweep 2, 2026-12-22). A dropped connection isn't a deleted clip either. */
    const kept = sent.clips.find((x) => x.id === id && x.linked === false);
    const msg = el("p", "note");
    msg.setAttribute("aria-live", "polite");
    const words = r?.why ? say(r.why) : kept ? `${kept.coach} can't watch your clips right now, and you can't replay this one either. It's deleted on ${shortDay(kept.deletes_at)}, or you can delete it now.` : "This clip has been deleted.";
    const acts = el("div", "cc-acts");
    acts.append(button("Close", "btn btn--plain", () => dialog.close()));
    if (kept) acts.append(button(`Delete from ${kept.coach}`, "btn btn--plain cc-del", (e) => removeClip(kept, msg, dialog, e.currentTarget)));
    inn.replaceChildren(el("div", "bell-grab"), el("p", null, words), msg, acts);
    return;
  }
  const c = r.clip;
  const h = el("h2", "cc-h", `${jumpName(c)}, ${whenSent(c.sent_at)}`);
  h.id = "cc-clip-h";
  const kids = [el("div", "bell-grab"), h];
  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");

  if (c.note) {
    /* Screen 5: the coach's drawing over the frame they paused on, the cues, and choices for an answer. */
    stage = keep(await makeStage(c, { getUrl: c.kind === "video" ? async () => (await clipCall("watch", { id }))?.url : null, label: () => `${c.coach} drew on ${((c.note.frame + 0.5) / (c.points?.fps || 60)).toFixed(2)} s` }).catch(() => null));
    if (closed) return;
    if (stage) {
      stage.setStrokes(c.note.drawing || []);
      kids.push(stage.el);
    } else kids.push(frameFromPose(c.note.pose, c.note.drawing));
    const from = el("div", "cc-from");
    const words = el("span", "cc-who-words");
    words.append(el("b", null, c.coach), el("span", null, `Your coach · ${whenSent(c.note.at)}`));
    const dots = button("⋯", "btn btn--plain btn--small cc-dots", () => noteMenu(c, dots, msg, dialog));
    dots.setAttribute("aria-label", "More: report or delete");
    from.append(av(c.coach), words, dots);
    kids.push(from);
    if (c.note.cues?.length) kids.push(cueList(c.note.cues));
    const got = button("Got it", "btn btn--plain", async () => {
      const a = await clipCall("answer", { note: c.note.id, answer: "got-it" });
      msg.textContent = a?.ok ? `${c.coach} sees that you've got it.` : say(a?.why);
    });
    const plan = button("Add to tonight's plan", "btn", async () => {
      const added = addToPlan(c, c.note.cues || []);
      const a = await clipCall("answer", { note: c.note.id, answer: "plan" });
      msg.textContent = PLAN_SAID[added];
      if (!a?.ok) msg.textContent += " " + say(a?.why);
    });
    const acts = el("div", "cc-acts");
    acts.append(got, plan);
    kids.push(acts, msg, replyBox(c, msg), el("p", "note", `This is your coach's note, not Skate Lodge's. The clip is deleted on ${shortDay(c.deletes_at)}; the note stays with you.`));
  } else {
    /* Screen 2: who has it, until when, Watch it, Delete from coach. */
    const card = el("div", "stack");
    const p = el("p");
    p.append(`${c.coach} can watch this until `, el("b", null, longDay(c.deletes_at)), ". They haven't sent a note yet.");
    card.append(p);
    const holder = el("div", "stack");
    const watch = button("Watch it", "btn cc-line", async () => {
      watch.disabled = true;
      stage = keep(await makeStage(c, { getUrl: c.kind === "video" ? async () => (await clipCall("watch", { id }))?.url : null }).catch((e) => {
        msg.textContent = e.message;
        return null;
      }));
      if (!stage) return (watch.disabled = false);
      holder.replaceChildren(stage.el, controls(stage));
      stage.fit();
    });
    const del = button(`Delete from ${c.coach}`, "btn btn--plain cc-del", (e) => removeClip(c, msg, dialog, e.currentTarget));
    const acts = el("div", "cc-acts");
    acts.append(watch, del);
    card.append(acts, holder, el("p", "note", `Unlinking ${c.coach} deletes every clip you've sent them.`));
    kids.push(card, msg);
  }
  inn.replaceChildren(...kids);
  stage?.fit();
  if (stage && c.note) await stage.seek(c.note.frame);
}

/* A typed reply: only to this coach, only about this clip, 280 characters, checked by the database for blocked words. */
function replyBox(c, msg) {
  const box = el("div", "stack cc-reply");
  const list = el("div", "stack");
  for (const r of c.replies || []) list.append(el("p", "cc-said", r.body));
  const label = el("label", "field");
  const t = el("textarea", "cc-text");
  t.maxLength = REPLY_MAX;
  t.rows = 2;
  t.autocomplete = "off";
  label.append(el("span", null, `Reply to ${c.coach}`), t);
  const count = el("span", "note", `0 / ${REPLY_MAX}`);
  t.addEventListener("input", () => (count.textContent = `${t.value.length} / ${REPLY_MAX}`));
  const go = button(`Send to ${c.coach}`, "btn btn--small", async () => {
    const body = t.value.trim();
    if (!body || go.disabled) return;
    go.disabled = true;
    const r = await clipCall("reply", { id: c.id, body });
    go.disabled = false;
    if (!r?.ok) return (msg.textContent = say(r?.why));
    list.append(el("p", "cc-said", body));
    t.value = "";
    count.textContent = `0 / ${REPLY_MAX}`;
    msg.textContent = `Sent to ${c.coach}. Only ${c.coach} sees it, and it's deleted with the clip.`;
  });
  const row = el("div", "cluster");
  row.append(count, go);
  if (c.replies?.length >= 5) (t.disabled = go.disabled = true), (count.textContent = "5 replies on this clip, the most for one.");
  box.append(list, label, row);
  return box;
}

async function noteMenu(c, opener, msg, dialog) {
  /* Loaded when used: Jump Lab doesn't need Block and Report until the skater opens ⋯ on a note. */
  const { openPersonMenu } = await import("../safety/menu.js");
  openPersonMenu(c.coach, opener, [
    {
      label: "Report this note", sub: "Skate Lodge looks at it. Your coach isn't told.", icon: "flag",
      run: async () => {
        const r = await clipCall("report-note", { note: c.note.id });
        return r?.ok ? "Thanks for telling us. Your coach isn't told." : null;
      },
    },
    {
      label: `Delete from ${c.coach}`, sub: "The clip and your replies are deleted right away. The note stays with you.", icon: "bin",
      run: async () => {
        const r = await clipCall("delete", { id: c.id });
        if (r?.ok) {
          await loadSent();
          onChange?.();
          setTimeout(() => dialog.open && dialog.close(), 600);
        }
        return r?.ok ? "Deleted." : null;
      },
    },
  ], { onDone: (what) => what === "block" && (ringSweep(), loadSent().then(() => onChange?.()), dialog.close()) });
}

async function removeClip(c, msg, dialog, opener) {
  if (!(await askFirst(opener, `Delete this clip from ${c.coach}?`, "It's deleted right away, with your replies. This can't be undone.", "Delete"))) return;
  const r = await clipCall("delete", { id: c.id });
  if (!r?.ok) return (msg.textContent = say(r?.why));
  await loadSent();
  onChange?.();
  dialog.close();
}

/* Add to tonight's plan: the jump's skill, with the coach's cues as its lines (practice/log.js keeps them). Says how it
   went: "added", "unlisted" (a jump with no skill), "full" (30 skills), or "unkept" (the phone keeps nothing). */
const PLAN_SAID = {
  added: "Added to tonight's plan on Practice, with the cues.",
  unlisted: "This jump isn't in the skill lists, so add it to your plan yourself. The cues are under From your coach on Practice.",
  full: "Tonight's plan holds 30 skills, and it's full. Take one off on Practice, then add this. The cues are under From your coach there.",
  unkept: "This browser isn't saving the plan. Are you in a private window? The cues are under From your coach on Practice.",
};
const PRACTICE = "skatelodge.practice.v1";
export function addToPlan(c, cues) {
  const skill = skillForJump(c.jump, c.level);
  if (!skill) return "unlisted";
  const log = openLog(PRACTICE);
  let it = log.plan.items.find((x) => x.skillId === skill);
  if (!it) {
    if (log.plan.items.length >= 30) return "full";
    it = { skillId: skill, target: null };
    log.plan.items.push(it);
  }
  it.cues = cues.slice(0, 3);
  it.coach = c.coach;
  try {
    localStorage.setItem(PRACTICE, JSON.stringify(log));
  } catch {
    return "unkept";
  }
  stamp("plan"); // changed now, so an older plan on another device doesn't win
  syncSoon();
  return "added";
}
