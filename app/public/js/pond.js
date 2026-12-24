/* The pond (the owner's approved drawing, 2026-12-22, design/friends-pond-chat.jpg): /pond is your own, with the stickers
   friends left; /pond#u=name is a friend's, with their skater, yours beside them, and six stickers to leave one of. The
   username goes after #, so it never reaches a server log. The database decides who may visit (0052_friends_online.sql).
   They needn't be there: you see the pond as they left it. Names go on the page as text only. */
import { gameCall } from "./account/auto.js";
import { explainNeed } from "./account/need.js";
import { dressedAs, localWorn, localName, myOutfit, DEFAULT } from "./skill/outfit.js";
import { STICKERS, stickerOf, layStickers } from "./pond/stickers.js";
import { isWide, WIDE } from "./frame/side.js";
import { icon } from "./frame/icons.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const link = (text, href, ic, cls = "pd-btn") => {
  const a = el("a", cls);
  a.href = href;
  a.append(icon(ic), text);
  return a;
};
const skating = (name) => {
  $("pd-sub").textContent = name ? `${name} is skating` : "";
  $("pd-sub").hidden = !name;
};
const friend = /^#u=([a-z0-9_]{3,20})$/.exec(location.hash)?.[1] || null;
const figures = () => import("./pond/figures.js");
const wearing = localWorn();

async function visit() {
  $("pd-back").hidden = false;
  $("pd-h").textContent = "A friend's pond";
  const r = await gameCall("visit_pond", { p_username: friend });
  if (!r || r.error) return explainNeed({ failed: Boolean(r?.error) });
  if (!r.ok) return ($("nope").hidden = false);
  document.body.dataset.at = "friend";
  skating(r.skater_name);
  $("pd-h").textContent = `${r.username}'s pond`;
  document.title = `Skate Lodge: ${r.username}'s pond`;
  const theirs = r.skater_name ? `${r.skater_name}, ${r.username}'s skater,` : `${r.username}'s skater`;
  $("figs").setAttribute("aria-label", `${theirs} on their pond, with yours beside them`);
  let ids = Array.isArray(r.stickers) ? r.stickers : [];
  layStickers($("ice"), ids);
  figures().then(async (m) => {
    const { poseOf } = await import("./skill/poses.js");
    const view = m.pondView($("figs"), [
      { outfit: dressedAs(r.outfit, r.wearing) || { ...DEFAULT }, x: 0.56, z: 0, still: poseOf("glideL"), turn: -0.55 },
      { outfit: wearing, x: -0.62, z: 0.3, rx: 0.2, rz: 0.14, from: 0.6, rest: 0.75 },
    ], isWide() ? { far: 6.6, look: 1.3, eye: 1.75 } : { far: 9.4, look: 1.62, eye: 2.5 });
    const mine = await myOutfit(gameCall);
    if (JSON.stringify(mine.worn) !== JSON.stringify(wearing)) view.dress(1, mine.worn);
  }).catch(() => {});

  let today = r.mine_today;
  const row = $("leave-row");
  const mark = () => row.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === today)));
  let busy = false;
  row.replaceChildren(...STICKERS.map(([id, picture, name]) => {
    const b = el("button", null, picture);
    b.type = "button";
    b.dataset.id = id;
    b.setAttribute("aria-label", `Leave ${name}`);
    b.addEventListener("click", async () => {
      if (busy) return;
      busy = true;
      const a = await gameCall("leave_sticker", { p_username: r.username, p_sticker: id });
      busy = false;
      if (!a?.ok) return ($("leave-msg").textContent = a?.why === "limit" ? "That's the most stickers for today. Come back tomorrow." : "That didn't go through. Try again in a minute.");
      const swapped = today && today !== id;
      /* The day's earlier sticker goes; the new one lands in the first place. */
      if (today) ids = ids.filter((x, i) => i !== ids.indexOf(today));
      today = id;
      ids = [id, ...ids].slice(0, 12);
      $("ice").classList.remove("pd-new");
      layStickers($("ice"), ids);
      void $("ice").offsetWidth;
      $("ice").classList.add("pd-new");
      mark();
      $("leave-msg").textContent = swapped ? `Changed to ${name}. You can leave one a day, so it replaced the other.` : `You left ${name}. ${r.username} will see it on their pond.`;
    });
    return b;
  }));
  mark();
  $("leave").hidden = $("leave-msg").hidden = false;
  $("go-more").replaceChildren(link(`${r.username}'s card`, `/friends#u=${r.username}`, "user", "pd-btn pd-btn--card"), link("Your pond", "/pond", "home", "pd-btn pd-btn--card"));
  $("go-more").hidden = false;
}

/* A sticker's day, "2026-12-22", is all the page is told. */
const when = (d) => {
  const at = new Date(`${d}T12:00:00`), days = Math.round((new Date().setHours(12, 0, 0, 0) - at) / 864e5);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : at.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};
async function stickers() {
  const r = await gameCall("my_pond");
  if (!r || r.error) return; // no account, or no signal: the pond alone
  const list = (r.stickers || []).filter((s) => stickerOf(s.sticker));
  layStickers($("ice"), list.map((s) => s.sticker));
  $("mine-list").replaceChildren(...list.map((s) => {
    const li = el("li"), words = el("span");
    const em = el("span", "pd-em", stickerOf(s.sticker)[1]);
    em.setAttribute("aria-hidden", "true");
    words.append(el("b", null, s.from), el("small", null, `Left ${stickerOf(s.sticker)[2]}`));
    li.append(em, words, el("span", "pd-when", when(s.day)));
    return li;
  }));
  $("mine-msg").textContent = list.length ? "" : "None yet. When a friend visits, their sticker lands here.";
  $("mine-list").hidden = $("sweep").hidden = !list.length;
  $("mine").hidden = false;
}
async function own() {
  skating(localName());
  $("go").replaceChildren(link("Wardrobe", "/wardrobe", "shirt"), link("Visit", "/friends", "people", "pd-btn pd-btn--card"));
  figures().then(async (m) => {
    const view = m.pondView($("figs"), [{ outfit: wearing, x: 0, z: 0.1, rx: 0.62, rz: 0.32, from: 0.7, rest: 0.75 }], isWide() ? { far: 6.2, look: 1.2, eye: 1.7 } : { far: 8.6, look: 1.42, eye: 2.4 });
    const mine = await myOutfit(gameCall);
    if (mine.canName) skating(mine.name);
    if (JSON.stringify(mine.worn) !== JSON.stringify(wearing)) view.dress(0, mine.worn);
  }).catch(() => {});
  $("sweep").addEventListener("click", async () => {
    const r = await gameCall("sweep_pond");
    if (!r?.ok) return ($("mine-msg").textContent = "That didn't go through. Try again in a minute.");
    await stickers();
    $("mine-msg").focus();
  });
  await stickers();
}

/* The whole valley across a wide window (home/scene.js). */
const spread = () => isWide() && !$("pond").querySelector(".v-wide") && import("./home/scene.js").then((m) => $("pond").prepend(m.scene(1148, 520))).catch(() => {});
spread();
if (typeof matchMedia === "function") matchMedia(WIDE).addEventListener?.("change", spread);

addEventListener("hashchange", () => location.reload());
/* Back to a page the phone kept whole: asked again, so someone who signed out leaves nothing behind. */
addEventListener("pageshow", (e) => e.persisted && location.reload());
if (friend) visit();
else own();
