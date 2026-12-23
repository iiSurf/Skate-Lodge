/* The celebration for a first: confetti, the card arriving with its stamps, the jump replaying on it, and ways to keep it.
   Built here so Jump Lab and the practice log share it. Everything happens on the phone. */

import { drawCard, INTRO_MS, W, cardHeight } from "./card.js";
import { confetti, reducedMotion } from "./confetti.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/* The frames the skeleton loops through on the card: from a little before takeoff to a little after landing. */
function loopRange(m) {
  if (!m) return null;
  const pad = 18, from = Math.max(0, (m.from ?? m.peak - 30) - pad), to = Math.min(m.frames.length - 1, (m.to ?? m.peak + 30) + pad);
  return { from, to };
}

function frameFor(m, range, t) {
  if (!m || !range || t === Infinity || reducedMotion()) return null;
  const into = t - 500;
  if (into < 0) return m.peak;
  /* Half speed: 30 of the clip's frames a second, then a short pause at the top of the jump. */
  const len = range.to - range.from + 1, cycle = len + 24, k = Math.floor((into / 1000) * 30) % cycle;
  return k < len ? range.from + k : m.peak;
}

export function canRecord() {
  const c = document.createElement("canvas");
  return typeof c.captureStream === "function" && typeof window.MediaRecorder === "function" && !!videoType();
}
function videoType() {
  for (const t of ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"]) if (window.MediaRecorder?.isTypeSupported?.(t)) return t;
  return null;
}

/* The share sheet where the phone has one (on an iPhone: Save Image or Save Video), or else a download. */
export async function keep(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (err) {
      if (err.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob), a = el("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "downloaded";
}

/* Records the card's celebration as a short video by playing it onto a canvas the phone is recording. */
async function recordAnimation(card, m, range) {
  const canvas = el("canvas", "offstage");
  canvas.width = W;
  canvas.height = card.H;
  document.body.append(canvas);
  const type = videoType(), stream = canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((resolve) => (rec.onstop = resolve));
  const length = INTRO_MS(card.stamps.length) + 1800;
  /* The first frame is drawn before recording starts, so the video's thumbnail is the card, not black. */
  drawCard(canvas, card, 0);
  rec.start();
  const start = performance.now();
  await new Promise((resolve) => {
    const step = (now) => {
      const t = now - start;
      drawCard(canvas, card, Math.min(t, length), frameFor(m, range, t));
      if (t < length) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
  rec.stop();
  await done;
  canvas.remove();
  return new Blob(chunks, { type: type.split(";")[0] });
}

/* card: see card.js. lines: which optional lines exist ({ when, rink, stamps }). photo: () => Promise<image|null> or null,
   when a picture of the moment can be shown. name: the saved file's name, without an ending. */
export function celebrate({ card, photo = null, name = "skate-lodge-milestone", heading = "You did it!" }) {
  const dialog = el("dialog", "cele");
  dialog.setAttribute("aria-label", `${card.label}: ${card.title}`);
  const sky = el("canvas", "cele-confetti");
  sky.setAttribute("aria-hidden", "true");

  /* Full screen: the heading and a close button on top, the card filling the middle, and a frosted strip at the bottom
     with what goes on the card and the ways to keep it. */
  const top = el("div", "cele-top");
  const head = el("p", "cele-head", heading);
  const close = el("button", "cele-close", "✕");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  top.append(head, close);

  const stage = el("div", "cele-stage");
  const pic = el("canvas", "cele-card");
  pic.setAttribute("role", "img");
  pic.setAttribute("aria-label", [card.label, card.title, card.when, card.rink && `at ${card.rink}`, ...card.stamps.map((s) => `${s.big} ${s.small}`)].filter(Boolean).join(". "));
  stage.append(pic);

  /* What goes on the picture: everything by default; each can be left off one picture with a tap. */
  const shown = { when: true, rink: true, stamps: true, photo: false };
  const sheet = el("div", "cele-sheet");
  const chips = el("div", "cele-chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "On your card");
  const photoNote = el("p", "cele-note", "Check that nobody else is in the picture before you share it.");
  photoNote.hidden = true;
  /* While the video is being made, what goes on the card can't change: the video is made from the card as it was at
     the tap, so a line left off then would still be on it (bug hunt, 2026-12-04). */
  let making = false;
  const chipButtons = [];
  const toggle = (key, label, on) => {
    const b = el("button", "cele-chip", label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(on));
    chipButtons.push(b);
    b.addEventListener("click", async () => {
      if (making) return;
      shown[key] = !shown[key];
      b.setAttribute("aria-pressed", String(shown[key]));
      if (key === "photo") {
        current.photo = shown.photo && photo ? await photo() : null;
        photoNote.hidden = !shown.photo;
      }
      refresh();
    });
    chips.append(b);
  };
  if (card.when) toggle("when", "Date and time", true);
  if (card.rink) toggle("rink", "Rink", true);
  if (card.stamps.length) toggle("stamps", "Stamps", true);
  if (photo) toggle("photo", "Video picture", false);

  const msg = el("p", "cele-note");
  msg.setAttribute("aria-live", "polite");
  const acts = el("div", "cele-acts");
  const savePic = el("button", "btn", "Save picture");
  savePic.type = "button";
  acts.append(savePic);
  let saveVid = null;
  if (canRecord()) {
    saveVid = el("button", "btn btn--glass", "Save the animation");
    saveVid.type = "button";
    acts.append(saveVid);
  }
  sheet.append(chips, photoNote, msg, acts);
  dialog.append(sky, top, stage, sheet);
  document.body.append(dialog);

  const current = { ...card, photo: null, H: cardHeight(window.innerWidth, window.innerHeight) };
  const view = () => ({ ...current, when: shown.when ? current.when : null, rink: shown.rink ? current.rink : null, stamps: shown.stamps ? current.stamps : [], photo: shown.photo ? current.photo : null });
  const m = card.moment, range = loopRange(m);
  let start = performance.now(), raf = 0, stopConfetti = () => {};
  const still = reducedMotion();
  const tick = (now) => {
    const t = still ? Infinity : now - start;
    drawCard(pic, view(), t, frameFor(m, range, t));
    if (!still) raf = requestAnimationFrame(tick);
  };
  /* Anything that changes the card throws away a video already made, and the button goes back to making one. */
  function refresh() {
    if (still) tick(0);
    if (saveVid) {
      video = null;
      saveVid.textContent = "Save the animation";
      saveVid.className = "btn btn--glass";
    }
  }

  savePic.addEventListener("click", async () => {
    const out = el("canvas");
    drawCard(out, view(), Infinity);
    const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
    if (!blob) return (msg.textContent = "The picture couldn't be made.");
    const how = await keep(blob, `${name}.png`);
    msg.textContent = how === "shared" ? "Saved." : how === "downloaded" ? "Saved to your downloads." : "";
  });
  /* Two taps: the first records the video (a few seconds); the second saves it. Phones only open the share sheet straight
     after a tap, and recording takes longer than that allows. */
  let video = null;
  saveVid?.addEventListener("click", async () => {
    if (video) {
      const how = await keep(video, `${name}.${video.type.includes("mp4") ? "mp4" : "webm"}`);
      msg.textContent = how === "shared" ? "Saved." : how === "downloaded" ? "Saved to your downloads." : "";
      return;
    }
    saveVid.disabled = true;
    making = true;
    for (const b of chipButtons) b.disabled = true;
    msg.textContent = "Making the video. It takes a few seconds…";
    try {
      video = await recordAnimation(view(), m, range);
      saveVid.textContent = "Save the video";
      saveVid.className = "btn";
      msg.textContent = "Your video is ready.";
    } catch (err) {
      msg.textContent = "The video couldn't be made on this device: " + err.message;
    }
    making = false;
    for (const b of chipButtons) b.disabled = false;
    saveVid.disabled = false;
  });

  return new Promise((resolve) => {
    const finish = () => {
      cancelAnimationFrame(raf);
      stopConfetti();
      dialog.remove();
      resolve();
    };
    close.addEventListener("click", () => dialog.close());
    /* The card is drawn at the screen's shape, so it fills the stage; it is sized again if the phone turns. refresh()
       throws away a video made at the old shape and puts the button back to "Save the animation". This set video to
       null before refresh(), so the button kept saying "Save the video" (bug hunt, 2026-12-04). */
    const onResize = () => {
      current.H = cardHeight(window.innerWidth, window.innerHeight);
      refresh();
    };
    window.addEventListener("resize", onResize);
    dialog.addEventListener("close", () => window.removeEventListener("resize", onResize));
    dialog.addEventListener("close", finish);
    /* Safari colours its own bars from the page, so the page turns navy while the celebration is open. */
    document.documentElement.classList.add("celebrating");
    const theme = document.querySelector('meta[name="theme-color"]'), before = theme?.content;
    if (theme) theme.content = "#0b1d3d";
    dialog.addEventListener("close", () => {
      document.documentElement.classList.remove("celebrating");
      if (theme && before) theme.content = before;
    });
    dialog.showModal();
    start = performance.now();
    stopConfetti = confetti(sky);
    raf = requestAnimationFrame(tick);
  });
}
