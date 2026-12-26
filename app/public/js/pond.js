/* The pond (the owner's approved drawings, 2026-12-22, and design/pond-new.jpg, 2026-12-24): /pond is your own, with your skater
   standing the way you picked, friends' ponds to visit and the stickers they left; /pond#u=name is a friend's, with their
   skater and blade buddy, yours beside them, and the stickers you have, to leave one of. The username goes after #, so it never reaches a server
   log. The database decides who may visit (0052_friends_online.sql). They needn't be there: you see the pond as they left
   it. Names go on the page as text only. */
import { gameCall } from "./account/auto.js";
import { explainNeed } from "./account/need.js";
import { storedSession } from "./frame/cloud.js";
import { dressedAs, localWorn, localName, myOutfit, saveLocal, clean, holding, DEFAULT } from "./skill/outfit.js";
import { standOf, standFor, withLook, STANDS } from "./skill/lookbook.js";
import { picturesIn, picturesFor, dropOthers } from "./skill/pictures.js";
import { yoursToLeave, stickerOf, layStickers } from "./pond/stickers.js";
import { onRank } from "./account/online.js";
import { isBuddy } from "./buddy/list.js";
import { toyOf } from "./toy/list.js";
import { isWide, WIDE } from "./frame/side.js";
import { icon } from "./frame/icons.js";
import { onNewDay, once } from "./util.js";
import { onlyFor } from "./friends/same.js";
import { todayIn } from "./schedule.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const link = (text, href, ic, cls = "pd-btn pd-btn--card") => {
  const a = el("a", cls);
  a.href = href;
  a.append(icon(ic), text);
  return a;
};
const skating = (...names) => {
  const said = names.filter(Boolean);
  $("pd-sub").textContent = said.length ? `${said.join(" and ")} ${said.length > 1 ? "are" : "is"} skating` : "";
  $("pd-sub").hidden = !said.length;
};
for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));
const friend = /^#u=([a-z0-9_]{3,20})$/.exec(location.hash)?.[1] || null;
const figures = () => import("./pond/figures.js");
const wearing = holding(localWorn());
const buddyOf = (id) => (isBuddy(id) ? id : null);
const plate = (m) => (isWide() || innerWidth >= 600 ? m.PLATES.wide : m.PLATES.page);
/* A window made wide or narrow has the other picture of the lake behind it. */
if (typeof matchMedia === "function") for (const q of [WIDE, "(min-width: 600px)"]) matchMedia(q).addEventListener?.("change", () => location.reload());

async function visit() {
  $("pd-back").href = "/pond";
  $("pd-back").querySelector(".sr").textContent = "Your pond";
  const extras = gameCall("my_extras").catch(() => null);
  $("pd-h").textContent = "A friend's pond";
  const r = await gameCall("visit_pond", { p_username: friend });
  if (!r || r.error) return explainNeed({ failed: Boolean(r?.error) });
  if (!r.ok) return ($("nope").hidden = false);
  document.body.dataset.at = "friend";
  /* Yours by the account, never a name typed on this phone by someone else (bug hunt, 2026-12-26). */
  skating(r.skater_name);
  const asked = myOutfit(gameCall);
  asked.then((got) => r.skater_name && got.canName && skating(r.skater_name, got.name)).catch(() => {});
  $("pd-h").textContent = `${r.username}'s pond`;
  document.title = `Skate Lodge: ${r.username}'s pond`;
  const theirs = r.skater_name ? `${r.skater_name}, ${r.username}'s skater,` : `${r.username}'s skater`;
  $("figs").setAttribute("aria-label", `${theirs} on their pond, with yours beside them`);
  let ids = Array.isArray(r.stickers) ? r.stickers : [];
  layStickers($("ice"), ids);
  figures().then(async (m) => {
    const at = plate(m), their = holding(dressedAs(r.outfit, r.wearing) || { ...DEFAULT }, toyOf(r.toy));
    const view = m.pondView($("figs"), [{ outfit: wearing, at: at.you, stand: standOf(wearing) }, { outfit: their, at: at.friend, stand: standFor(r.username, their), buddy: buddyOf(r.buddy) }], at);
    extras.then((x) => view.pet(0, buddyOf(x?.buddy)));
    if (toyOf(r.giant)) view.giant(toyOf(r.giant)); // the one a really big week won them
    const got = await asked, mine = holding(got.worn, got.toy);
    if (JSON.stringify(mine) !== JSON.stringify(wearing)) {
      view.dress(0, mine);
      view.stand(0, standOf(mine));
    }
  }).catch(() => {});

  let today = r.mine_today;
  const row = $("leave-row");
  const mark = () => row.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === today)));
  let busy = false;
  /* The six everyone has, and the packs you've unlocked on the level road. */
  row.replaceChildren(...yoursToLeave((await extras)?.packs).map(([id, picture, name]) => {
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
      $("leave-msg").textContent = swapped ? `Changed to ${name}. One a day.` : `You left ${name}.`;
    });
    return b;
  }));
  mark();
  /* One a day, by the rinks' day as the database counts it: tomorrow's doesn't take today's away (the sweep, 2026-12-25). */
  onNewDay(() => {
    if (busy) return false;
    today = null;
    mark();
    $("leave-msg").textContent = "";
  }, () => todayIn("America/Los_Angeles"));
  $("leave").hidden = false;
  $("go-more").replaceChildren(link("Message", `/messages#u=${r.username}`, "bubble"), link("Your pond", "/pond", "home"));
  $("go-more").hidden = false;
}

/* ---------- your own ---------- */

/* A sticker's day, "2026-12-22", is all the page is told. */
const when = (d) => {
  const at = new Date(`${d}T12:00:00`), days = Math.round((new Date().setHours(12, 0, 0, 0) - at) / 864e5);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : at.toLocaleDateString(undefined, { month: "long", day: "numeric" });
};
async function stickers() {
  const r = await gameCall("my_pond");
  if (!r || r.error) return !r?.error; // no account, or no signal: the pond alone
  const list = (r.stickers || []).filter((s) => stickerOf(s.sticker));
  layStickers($("ice"), list.map((s) => s.sticker));
  giant = toyOf(r.giant);
  if (giant) document.body.dataset.giant = "on", view?.giant(giant); // friends' stickers make room (css/pond.css)
  $("mine-list").replaceChildren(...list.map((s) => {
    const li = el("li"), em = el("span", "pd-em", stickerOf(s.sticker)[1]);
    em.setAttribute("aria-hidden", "true");
    li.append(em, el("b", null, s.from), el("span", "sr", ` left ${stickerOf(s.sticker)[2]} ${when(s.day)}`));
    return li;
  }));
  $("mine-msg").textContent = list.length ? "" : "None yet. When a friend visits, their sticker lands here.";
  $("mine-list").hidden = $("sweep").hidden = !list.length;
  $("mine").hidden = false;
}

/* Friends' ponds, whoever is on first: each a small picture of the lake with their skater on it. */
async function ponds() {
  const d = await gameCall("my_friends").catch(() => null);
  if (d === null) dropOthers().catch(() => {}); // signed out: nobody else's skater stays on this device
  if (!d || d.error || !Array.isArray(d.friends)) return;
  const all = [...d.friends].sort((a, b) => onRank(a.on) - onRank(b.on) || a.username.localeCompare(b.username)).slice(0, 24), list = [];
  $("visit-list").replaceChildren(...all.map((p) => {
    const li = el("li"), a = el("a", "pd-pond"), box = el("span", "pd-pic"), img = el("img"), outfit = holding(dressedAs(p.outfit, p.wearing) || { ...DEFAULT }, toyOf(p.toy)), now = p.on?.step === "now";
    img.alt = "";
    img.decoding = "async";
    box.dataset.stand = standFor(p.username, outfit);
    if (outfit.toy) box.dataset.toy = outfit.toy;
    list.push({ img, id: `pond-${box.dataset.stand}`, outfit });
    box.append(img);
    if (now) box.append(el("i", "pd-on"));
    a.href = `/pond#u=${p.username}`;
    a.append(box, el("b", null, p.username));
    if (now) a.append(el("span", "sr", ", online now"));
    li.append(a);
    return li;
  }));
  if (!all.length) {
    const li = el("li"), a = el("a", "pd-pond"), box = el("span", "pd-pic pd-add");
    box.append(icon("plus"));
    a.href = "/friends";
    a.append(box, el("b", null, "Add a friend"));
    li.append(a);
    $("visit-list").append(li);
  }
  $("visit").hidden = false;
  picturesIn("ponds", list).catch(() => {});
}
/* The address changes from your pond to a friend's without leaving the page. */
addEventListener("hashchange", () => location.reload());

/* ---------- how you stand ---------- */

/* kept: how you stand by the account, or as this page came. picks: the newest tap's number. */
let mine = null, kept = null, picks = 0, view = null, giant = null, saving = Promise.resolve();
async function openPose() {
  const { sheet } = await import("./skates/ui.js"), { d, in_ } = sheet("Pose"), row = el("div", "pd-stands"), msg = el("p", "sg-sub"), list = [];
  const now = () => standOf(mine?.worn || wearing), mark = () => row.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === now())));
  msg.setAttribute("role", "status");
  row.append(...STANDS.map(([id, name]) => {
    const b = el("button", "pd-pond"), box = el("span", "pd-pic"), img = el("img");
    b.type = "button";
    b.dataset.id = id;
    box.dataset.stand = id;
    if ((mine?.worn || wearing).toy) box.dataset.toy = "on";
    img.alt = "";
    box.append(img);
    b.append(box, el("b", null, name));
    b.addEventListener("click", () => pick(id, mark, msg));
    list.push({ img, id: `pond-${id}` });
    return b;
  }));
  in_.append(row, msg);
  mark();
  d.addEventListener("close", () => $("pose").focus({ preventScroll: true }));
  d.showModal();
  picturesFor(list, mine?.worn || wearing).catch(() => {});
}
/* One tap and they stand that way: here at once, and saved behind it, one save after another. */
function pick(id, mark, msg) {
  if (!mine) return;
  const turn = ++picks, put = (o) => {
    const { look, ...rest } = o;
    return { ...rest, look: withLook(look, { stand: id }) };
  };
  const next = (mine = { ...mine, outfit: put(mine.outfit), worn: put(mine.worn) });
  view?.stand(0, id);
  msg.textContent = "";
  mark();
  saving = saving.then(async () => {
    /* On what the account wears by now, so clothes changed on another device since this page opened stay (2026-12-26). */
    const worn = next.canStand ? clean((await gameCall("my_outfit").catch(() => null))?.outfit) : null;
    const want = clean(worn ? put(worn) : next.outfit), r = next.canStand ? await gameCall("set_outfit", { p_outfit: want }).catch(() => null) : { ok: true };
    if (r?.ok && (saveLocal(want) || next.canStand)) return (kept = next), void (turn === picks && (msg.textContent = "Saved."));
    if (turn !== picks) return; // another was tapped since: that one is what counts (sweep 4, 2026-12-25)
    mine = kept;
    view?.stand(0, standOf(mine.worn));
    mark();
    msg.textContent = r?.why || "That didn't save. Try again in a minute.";
  });
}

async function own() {
  if (!storedSession()?.ready) skating(localName());
  $("go").hidden = false;
  figures().then((m) => {
    const at = plate(m);
    view = m.pondView($("figs"), [{ outfit: wearing, at: at.alone, stand: standOf(wearing) }], at);
    dressed();
    if (giant) view.giant(giant);
    gameCall("my_extras").then((x) => view.pet(0, buddyOf(x?.buddy))).catch(() => {});
  }).catch(() => {});
  $("sweep").addEventListener("click", async () => {
    const r = await gameCall("sweep_pond");
    if (!r?.ok) return ($("mine-msg").textContent = "That didn't go through. Try again in a minute.");
    await stickers();
    $("mine-msg").focus();
  });
  $("pose").addEventListener("click", once(openPose));
  const got = myOutfit(gameCall).then((m) => {
    mine = kept = { ...m, worn: holding(m.worn, m.toy) };
    /* Signed in to a database that doesn't know poses yet (before 0076): nothing is offered that it would refuse. */
    /* Nor while the account can't be reached: "Saved." was said, and it wasn't (sweep 4, 2026-12-25). */
    $("pose").hidden = m.signedIn ? !m.canStand : Boolean(storedSession()?.ready);
    $("pose").disabled = false;
    if (m.canName) skating(m.name);
    dressed();
  });
  onNewDay(stickers); // "today" beside a sticker is yesterday now
  await Promise.all([got, stickers(), ponds()]);
}
function dressed() {
  if (!view || !mine || JSON.stringify(mine.worn) === JSON.stringify(wearing)) return;
  view.dress(0, mine.worn);
  view.stand(0, standOf(mine.worn));
}

/* Back to a page the phone kept whole: asked again, so someone who signed out leaves nothing behind. */
addEventListener("pageshow", (e) => e.persisted && location.reload());
/* Someone else signed in in another tab: one tap here changed the new skater's account (2026-12-26). */
onlyFor("Your pond", () => {});
if (friend) visit();
else own();
