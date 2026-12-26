/* Your picture in this club (design/club-photos.jpg; the owner, 2026-12-26): your own photo, or your skater. 18 and over only, seen
   only by this club, and gone when you leave. Moved and made bigger here, then drawn again small before it leaves the
   phone, so where and when it was taken never goes with it; the server makes its own clean copy too (server/picture.js). */
import { headOf } from "../pond/heads.js";
import { icon } from "../frame/icons.js";
import { ask } from "../messages/api.js";
import { el, button, hidden } from "../messages/el.js";
import { gameCall } from "../account/auto.js";
import { note, said } from "./parts.js";
import { photoUrl, layPhoto } from "../club/faces.js";
import { beams } from "./board.js";
import { no } from "./model.js";

const SIDE = 320, MOST = 60000;
const WHY = { age: "Photos are for members of 18 or over.", waiting: "Your last photo was reported. Once Skate Lodge has looked at it, you can put up another.", photos: "Photos are switched off for now." };

/* Where the picture sits in a square of `box`, zoomed: never a gap at an edge. at: the middle, from 0 to 1 across the picture. */
export function place(w, h, box, zoom, at) {
  const k = (box / Math.min(w, h)) * zoom, W = w * k, H = h * k, hold = (v, size) => Math.min(1 - box / 2 / size, Math.max(box / 2 / size, v));
  const x = hold(at[0], W), y = hold(at[1], H);
  return { at: [x, y], x: box / 2 - x * W, y: box / 2 - y * H, w: W, h: H };
}

export async function photo(t) {
  const r = await t.call("club_board"), p = r?.people.find((x) => x.me);
  if (!r) return;
  const held = t.held.photos, me = p || (await gameCall("club_roster", { p_club: t.club }).catch(() => null))?.members?.find((x) => x.me);
  if (!held?.can || !me) return t.away();
  const id = held.ids.get(me.username) || null, url = id ? await photoUrl(id) : null, msg = said();
  const face = (withPhoto) => {
    const h = headOf(me);
    if (withPhoto && url) layPhoto(h, url);
    return h;
  };
  const pair = el("div", "bd-pair");
  for (const [words, mine] of [["In your club", true], ["Everywhere else", false]]) {
    const d = el("div", mine ? "is-gold" : null);
    d.append(face(mine), el("b", null, words));
    pair.append(d);
  }
  const file = el("input");
  file.type = "file";
  file.accept = "image/*";
  file.hidden = true;
  const choose = () => file.click();
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    msg.textContent = "";
    const img = await open(f).catch(() => null);
    if (!img) return (msg.textContent = no("photo"));
    crop(t, img, me);
  });
  const option = (on, words, first, run) => {
    const b = button(null, "bd-tile bd-pic2", run);
    b.setAttribute("aria-pressed", String(on));
    b.append(first, el("b", null, words));
    if (on) {
      const ok = hidden("", "bd-ok");
      ok.append(icon("check"));
      b.append(ok);
    }
    return b;
  };
  const empty = hidden("", "bd-add bd-add--big");
  empty.append(icon("photo"));
  const two = el("div", "bd-tiles"), mine = option(Boolean(url), "My photo", url ? face(true) : empty, () => (url ? null : choose())), skater = option(!url, "My skater", face(false), async () => {
    if (!id) return;
    if (await t.save(skater, msg, "drop_club_photo", { p_club: t.club })) await t.fresh(), t.redraw("You show as your skater again.");
  });
  two.append(mine, skater);
  const change = button(null, "btn sf-wide", choose);
  change.append(icon("photo"), url ? " Change photo" : " Add a photo");
  if (held.waiting) change.disabled = mine.disabled = true;
  t.draw({ title: "Your picture", scene: "show", back: "/club", hero: [beams(), pair], left: [el("h2", "bd-h", `In ${t.name}`), two, file, ...(held.waiting ? [note(WHY.waiting)] : []), msg, change, el("p", "note bd-mid", "Only your club sees your photo. It's gone when you leave.")] });
}
async function open(f) {
  if (!/^image\//.test(f.type) || f.size > 40e6) throw new Error("not a picture");
  const url = URL.createObjectURL(f), img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  if (!img.naturalWidth || !img.naturalHeight) throw new Error("not a picture");
  return img;
}

/* Move it with a finger or the arrow keys, and make it bigger with the slider. */
function crop(t, img, me) {
  const view = el("canvas", "bd-crop-pic"), frame = el("div", "bd-crop"), zoom = el("input"), msg = said(), use = button("Use this photo", "btn sf-wide", send), row = el("div", "bd-zoom"), who = el("div", "lk-card bd-who"), small = el("canvas"), words = el("div");
  let at = [0.5, 0.42], big = 1, from = null;
  view.width = view.height = 640;
  small.width = small.height = 128;
  view.tabIndex = 0;
  view.setAttribute("role", "img");
  view.setAttribute("aria-label", "Your photo. Arrow keys move it.");
  zoom.type = "range";
  zoom.min = 1;
  zoom.max = 4;
  zoom.step = 0.02;
  zoom.value = 1;
  zoom.setAttribute("aria-label", "Bigger or smaller");
  const paint = (c, side) => {
    const x = place(img.naturalWidth, img.naturalHeight, side, big, at), g = c.getContext("2d");
    at = x.at;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, side, side);
    g.imageSmoothingQuality = "high";
    g.drawImage(img, x.x, x.y, x.w, x.h);
    return x;
  };
  const draw = () => (paint(view, 640), paint(small, 128));
  const move = (dx, dy) => {
    const x = place(img.naturalWidth, img.naturalHeight, 640, big, at), k = 640 / (view.clientWidth || 640);
    at = [at[0] - (dx * k) / x.w, at[1] - (dy * k) / x.h];
    draw();
  };
  view.addEventListener("pointerdown", (e) => {
    from = [e.clientX, e.clientY];
    view.setPointerCapture?.(e.pointerId);
  });
  view.addEventListener("pointermove", (e) => {
    if (!from) return;
    move(e.clientX - from[0], e.clientY - from[1]);
    from = [e.clientX, e.clientY];
  });
  for (const x of ["pointerup", "pointercancel"]) view.addEventListener(x, () => (from = null));
  view.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key];
    if (by) e.preventDefault(), move(...by);
  });
  zoom.addEventListener("input", () => ((big = Number(zoom.value)), draw()));
  async function send() {
    if (use.disabled) return;
    use.disabled = true;
    msg.textContent = "";
    const c = el("canvas");
    c.width = c.height = SIDE;
    paint(c, SIDE);
    let b64 = null;
    for (const q of [0.86, 0.74, 0.6, 0.45]) {
      const blob = await new Promise((done) => c.toBlob(done, "image/jpeg", q));
      if (blob?.type === "image/jpeg" && blob.size <= MOST) {
        b64 = btoa(Array.from(new Uint8Array(await blob.arrayBuffer()), (x) => String.fromCharCode(x)).join(""));
        break;
      }
    }
    const r = b64 && (await ask("set-face", { club: t.club, id: crypto.randomUUID(), photo: b64 }).catch(() => null));
    use.disabled = false;
    if (!r?.ok) return (msg.textContent = b64 ? WHY[r?.why] || no(r?.why) : no("photo"));
    URL.revokeObjectURL(img.src);
    await t.fresh();
    t.redraw("Your club sees your photo now.");
  }
  frame.append(view, hidden("", "bd-mask"));
  row.append(hidden("–"), zoom, hidden("+"));
  words.append(el("b", null, t.who(me.username)), el("small", null, "How the club sees you"));
  who.append(small, words);
  draw();
  t.draw({ title: "Your photo", scene: "show", back: ["photo"], hero: [beams()], left: [frame, row, who, msg, use, button("Cancel", "btn btn--plain sf-wide", () => t.redraw()), el("p", "note bd-mid", "Where and when it was taken is removed.")] });
  view.focus({ preventScroll: true });
}
