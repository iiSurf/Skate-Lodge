/* Skate shops (page E, the owner's pick, 2026-12-09). The shops the app lists itself (shops/list.js) and the ones
   skaters suggested and a second skater confirmed (0031), nearest your rinks first. Suggest a shop is made of choices and
   short fields the server checks; it shows once someone else at that rink confirms it, and every shop has This is wrong.
   Built with DOM calls, never HTML strings. A shop's link opens its own site, and nothing from it comes back here. */

import { SHOPS } from "./shops/list.js";
import { SERVICES, cleanShop, sortShops, filterShops, myRinks, milesWords, sharpenedHere, siteOk, nameOk } from "./shops/logic.js";
import { el, btn, sheet, choices } from "./skates/ui.js";
import { readSkates, readLog } from "./skates/store.js";
import { getClient } from "./account/client.js";
import { gameCall, signedInAs } from "./account/auto.js";

const $ = (id) => document.getElementById(id);
const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};

let rinks = new Map(), live = [], hidden = new Set(), waiting = [], filter = "near";

/* The rinks, with where they are, from the week the Ice page shows. */
async function loadRinks() {
  /* No day is asked for: the server knows the rinks' own week. This device's Monday can be a day behind it (Hawaii on a
     Sunday night), and last week is refused (sweep 3, 2026-12-23). */
  const res = await fetch("/api/week", { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(String(res.status));
  const w = await res.json();
  for (const r of Array.isArray(w.rinks) ? w.rinks : []) {
    if (r && typeof r.id === "string" && typeof r.name === "string") rinks.set(r.id, { id: r.id, name: r.name, city: r.city || "", lat: Number(r.lat), lng: Number(r.lng) });
  }
}

/* What skaters added and confirmed, and which of the app's shops were reported away. Anyone can read these. */
async function loadLive() {
  try {
    const sb = await getClient();
    if (!sb) return;
    const { data, error } = await sb.rpc("shops_live");
    if (error || !data) return;
    live = Array.isArray(data.shops) ? data.shops : [];
    hidden = new Set(Array.isArray(data.hidden) ? data.hidden.filter((x) => typeof x === "string") : []);
  } catch {
    /* The app's own list still shows. */
  }
}
async function loadWaiting() {
  if (!signedInAs()) return;
  const data = await gameCall("shops_waiting");
  waiting = Array.isArray(data) ? data : [];
}

function mine() {
  return myRinks({ myIce: read("skatelodge.myice.v1"), sessions: readLog().sessions, last: read("skatelodge.lastRink.v1") }, rinks);
}

/* ---------- the list ---------- */

function tags(shop) {
  const t = el("div", "sh-tags");
  for (const s of shop.services) t.append(el("span", null, SERVICES[s]));
  return t;
}
/* The link says where it goes: the site's own name, shown, before anyone taps it. */
function siteLink(shop) {
  const a = el("a", "sh-site", `${new URL(shop.site).hostname.replace(/^www\./, "")} ›`);
  a.href = shop.site;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", `${shop.name}'s own site, ${new URL(shop.site).hostname}, for its hours and prices, in a new tab`);
  return a;
}
function whereWords(shop) {
  const rink = rinks.get(shop.rink)?.name || "";
  if (shop.atRink) return `At ${rink}`;
  return [shop.city ? `A shop of its own in ${shop.city}` : "A shop of its own", rink && `near ${rink}`].filter(Boolean).join(", ");
}

function shopCard(shop, lastShop) {
  const card = el("article", "card sh-card");
  const top = el("div", "sk-split");
  top.append(el("h3", null, shop.name), el("span", "sh-mi", milesWords(shop.mi)));
  const where = el("p", "note sh-where", whereWords(shop));
  if (sharpenedHere(shop, lastShop)) where.append(el("b", null, " · you sharpened here last"));
  card.append(top, tags(shop), where);
  const row = el("div", "sh-acts");
  if (shop.site) row.append(siteLink(shop));
  if (!shop.listed) row.append(el("span", "sh-by", "Suggested by skaters"));
  if (signedInAs()) row.append(btn("This is wrong", "sh-wrong", () => reportSheet(shop)));
  card.append(row);
  return card;
}

function draw() {
  const ids = new Set(rinks.keys());
  const all = [...SHOPS, ...live].map((s) => cleanShop(s, ids)).filter(Boolean).filter((s) => !hidden.has(s.id));
  const yours = mine();
  const sorted = sortShops(all, rinks, yours);
  const shown = filterShops(sorted, filter, yours.length > 0);
  const lastShop = readSkates().sharpenings.at(-1)?.shop || "";
  $("sh-rinks").replaceChildren();
  if (yours.length) $("sh-rinks").append(`Sorted by your rinks: ${yours.map((id) => rinks.get(id).name).join(", ")}.`);
  else {
    const a = el("a", null, "Choose your rinks in Ice");
    a.href = "/";
    $("sh-rinks").append(a, " and these are sorted by them.");
  }
  $("sh-list").replaceChildren(...shown.map((s) => shopCard(s, lastShop)));
  if (!shown.length) $("sh-list").append(el("p", "card note", all.length ? "None near your rinks yet. Try All, or suggest one you know." : "No shops listed yet. Suggest one you know."));
  drawWaiting();
}

function drawWaiting() {
  const ids = new Set(rinks.keys());
  const list = waiting.map((w) => ({ ...cleanShop(w, ids), mine: w.mine === true })).filter((w) => w.id);
  $("sh-waiting-box").hidden = !list.length;
  $("sh-waiting").replaceChildren(...list.map((w) => {
    const card = el("article", "card sh-card sh-wait");
    const top = el("div", "sk-split");
    top.append(el("h3", null, w.name), el("span", "sk-chip sk-chip--dull", w.mine ? "Yours" : "Waiting"));
    card.append(top, tags(w), el("p", "note sh-where", whereWords(w)));
    const acts = el("div", "sk-row2");
    if (w.mine) acts.append(btn("Take it back", "btn btn--plain", () => answer("report_shop", { p_id: w.id }, "Taken back.")));
    else acts.append(btn("This is wrong", "btn btn--plain", () => answer("report_shop", { p_id: w.id }, { declined: "Turned down.", counted: "Counted. It's turned down once another skater says so too." })), btn("That's right", "btn", () => answer("confirm_shop", { p_id: w.id }, "Thanks: it's on the list now.")));
    card.append(acts);
    if (w.site) card.append(siteLink(w));
    return card;
  }));
}

/* Sends a choice to the server, says what happened (by what the server did, when it can do more than one thing), and
   draws the page again. */
async function answer(name, args, done) {
  const r = await gameCall(name, args);
  const words = typeof done === "string" ? done : done[r?.done] || "Thanks.";
  say(r && r.ok ? words : r?.why || "That didn't go through. Try again in a minute.");
  await Promise.all([loadLive(), loadWaiting()]);
  draw();
}
function say(text) {
  const { d, in_ } = sheet(text);
  in_.append(btn("OK", "btn", () => d.close()));
  d.showModal();
}

/* This is wrong: for a shop that's closed, doesn't do this, or isn't a shop. Hidden once 3 skaters with the rink's
   stamp say so, or a coach or club president. */
function reportSheet(shop) {
  const { d, in_ } = sheet("This is wrong?", `${shop.name}: closed, doesn't do what it says, or isn't a skate shop. It's hidden once 3 skaters from ${rinks.get(shop.rink)?.name || "this rink"} say so, or a coach.`);
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("It's wrong", "btn btn--warn", () => {
    d.close();
    answer("report_shop", { p_id: shop.id }, { counted: "Thanks. It's counted.", hidden: "Thanks. It's hidden now." });
  }));
  in_.append(acts);
  d.showModal();
}

/* ---------- Suggest a shop: choices and short fields, nothing else ---------- */

$("sh-suggest").addEventListener("click", () => {
  if (!signedInAs()) {
    const { d, in_ } = sheet("Suggest a shop", "Suggesting a shop needs an account, so a second skater can check it. You can make one on the Profile page.");
    const a = el("a", "btn", "Go to Profile");
    a.href = "/account";
    in_.append(a, btn("Back", "btn btn--plain", () => d.close()));
    d.showModal();
    return;
  }
  let atRink = true;
  const picked = new Set(["sharpening"]);
  const { d, in_ } = sheet("Suggest a shop", "It shows once a second skater at that rink says it's right.");
  const name = el("input");
  name.type = "text";
  name.maxLength = 60;
  name.autocomplete = "off";
  name.placeholder = "The shop's name";
  const nl = el("label", "field");
  nl.append(el("span", null, "Name"), name);
  const rink = el("select");
  const yours = mine();
  for (const r of [...rinks.values()].sort((a, b) => yours.includes(b.id) - yours.includes(a.id) || a.name.localeCompare(b.name))) {
    const o = el("option", null, r.name);
    o.value = r.id;
    rink.append(o);
  }
  const rl = el("label", "field");
  rl.append(el("span", null, "Rink"), rink);
  const where = choices("Where is it?", [["in", "Inside the rink"], ["near", "A shop of its own near it"]], "in", (v) => (atRink = v === "in"));
  const does = el("div", "cluster");
  does.setAttribute("role", "group");
  does.setAttribute("aria-label", "What they do");
  for (const [id, word] of Object.entries(SERVICES)) {
    const b = btn(word, "chip", () => {
      if (picked.has(id)) picked.delete(id);
      else picked.add(id);
      b.setAttribute("aria-pressed", picked.has(id) ? "true" : "false");
    });
    b.setAttribute("aria-pressed", picked.has(id) ? "true" : "false");
    does.append(b);
  }
  const site = el("input");
  site.type = "url";
  site.maxLength = 200;
  site.autocomplete = "off";
  site.placeholder = "https://";
  const sl = el("label", "field");
  sl.append(el("span", null, "Their own site (optional)"), site);
  const msg = el("p", "sk-msg");
  msg.setAttribute("role", "alert");
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Suggest it", "btn", async () => {
    const link = site.value.trim();
    if (name.value.trim().length < 2) return (msg.textContent = "Give the shop's name.");
    if (!nameOk(name.value.trim())) return (msg.textContent = "Just the shop's name: no street address.");
    if (!picked.size) return (msg.textContent = "Pick at least one thing they do.");
    if (link && !siteOk(link)) return (msg.textContent = "The link must start with https:// and be the shop's own page, with nothing after a ?.");
    const r = await gameCall("suggest_shop", { p_name: name.value.trim().slice(0, 60), p_rink: rink.value, p_at_rink: atRink, p_services: [...picked], p_site: link || null });
    if (!r || !r.ok) return (msg.textContent = r?.why || "That didn't go through. Try again in a minute.");
    d.close();
    say("Thanks. It shows once a second skater at that rink says it's right.");
    await loadWaiting();
    draw();
  }));
  in_.append(nl, rl, el("p", "sk-q", "Where is it?"), where.g, el("p", "sk-q", "What they do"), does, sl,
    el("p", "note", "No home addresses or phone numbers. A skate tech without a shop is listed by the rink where they take skates."), msg, acts);
  d.showModal();
});

/* ---------- the filters and the start ---------- */

const f = choices("Show", [["near", "Near my rinks"], ["all", "All"], ["sharpening", "Sharpening"], ["fitting", "Fitting"]], filter, (v) => {
  filter = v;
  draw();
});
f.g.id = "sh-filters";
$("sh-filters").replaceWith(f.g);

(async () => {
  try {
    /* The app's own list shows once the rinks are here; what skaters added joins it when it comes. */
    const more = Promise.all([loadLive(), loadWaiting().catch(() => {})]);
    await loadRinks();
    const all = await Promise.race([more, new Promise((go) => setTimeout(go, 0))]);
    if (!all) more.then(draw);
  } catch {
    $("loading").textContent = "The rinks couldn't be loaded. Check your signal and try again.";
    return;
  }
  $("loading").remove();
  draw();
})();
