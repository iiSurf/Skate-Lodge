/* Skate shops (page E, the owner's pick, 2026-12-09). The shops the app lists itself (shops/list.js) and the ones
   skaters suggested and a second skater confirmed (0031), nearest your rinks first. Suggest a shop is made of choices and
   short fields the server checks; it shows once someone else at that rink confirms it, and every shop has This is wrong.
   Built with DOM calls, never HTML strings. A shop's link opens its own site, and nothing from it comes back here. */

import { SHOPS } from "./shops/list.js";
import { SERVICES, CERTS, cleanShop, sortShops, filterShops, myRinks, milesWords, driveWords, dollars, sharpenedHere, siteOk, nameOk } from "./shops/logic.js";
import { STARS_KEY, cleanStars, withStar, starredFirst } from "./shops/stars.js";
import { el, btn, sheet, choices } from "./skates/ui.js";
import { readSkates, readLog } from "./skates/store.js";
import { getClient } from "./account/client.js";
import { gameCall, signedInAs, autoSync, syncSoon } from "./account/auto.js";
import { stamp } from "./account/stamps.js";
import { icon, thing } from "./frame/icons.js";

const $ = (id) => document.getElementById(id);
const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};

let rinks = new Map(), live = [], hidden = new Set(), waiting = [], filter = "near", noRinks = false;

/* The rinks, with where they are, from the week the Ice page shows. */
async function loadRinks() {
  /* No day is asked for: the server knows the rinks' own week. This device's Monday can be a day behind it (Hawaii on a
     Sunday night), and last week is refused (sweep 3, 2026-12-23). */
  const res = await fetch("/api/week", { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(String(res.status));
  const w = await res.json();
  for (const r of Array.isArray(w.rinks) ? w.rinks : []) {
    if (r && typeof r.id === "string" && typeof r.name === "string") rinks.set(r.id, { id: r.id, name: r.name, city: r.city || "", address: typeof r.address === "string" ? r.address : "", lat: Number(r.lat), lng: Number(r.lng) });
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

/* The link says where it goes: the site's own name stands beside it, before anyone taps it. */
const hostOf = (shop) => new URL(shop.site).hostname.replace(/^www\./, "");
function siteLink(shop) {
  const a = el("a", "sh-site", shop.book ? "Book" : "Their site");
  a.href = shop.site;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", shop.book ? `Book with ${shop.name} on its own site, ${hostOf(shop)}, in a new tab` : `${shop.name}'s own site, ${hostOf(shop)}, for its hours and prices, in a new tab`);
  return a;
}
function whereWords(shop) {
  const rink = rinks.get(shop.rink)?.name || "", far = milesWords(shop.mi).replace(" ", "\u00a0");
  const at = shop.atRink ? rink && `At ${rink}` : [shop.city, rink && !shop.far && `near ${rink}`].filter(Boolean).join(", ");
  return [at, far].filter(Boolean).join(" · ");
}
/* What it costs, how long it takes, and the drive, as big numbers (the owner, 2026-12-24). The drive opens Directions in the
   skater's own map, which knows where they are and the traffic; this page never does. */
const fact = (tag, big, small) => {
  const n = el(tag, "sh-fact");
  n.append(el("b", null, big), el("small", null, small));
  return n;
};
function drive(shop) {
  const rink = rinks.get(shop.rink), to = shop.atRink ? rink?.address : shop.address ? shop.address : shop.listed ? `${shop.name}, ${shop.city || rink?.city || ""}, WA` : "", min = driveWords(shop.mi).replace(/(\d) (h|min)/g, "$1\u00a0$2");
  if (!to) return min ? fact("span", min, "drive") : null;
  const a = shop.mi === null ? fact("a", "Go", "Directions") : fact("a", min || "Your rink", min ? "drive there" : "Directions");
  a.href = `https://maps.apple.com/?daddr=${encodeURIComponent(to)}`;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", `${min ? `About ${min} by car from ${rinks.get(shop.nearRink)?.name || "your rink"}, with no traffic. ` : ""}Directions to ${shop.name} in Maps, in a new tab`);
  return a;
}
function facts(shop) {
  const s = shop.sharpen, row = el("div", "sh-facts"), out = [row];
  row.append(...(s?.prices || []).map(([d, w]) => fact("span", dollars(d), w)), ...(s?.time ? [fact("span", ...s.time)] : []), ...[drive(shop)].filter(Boolean));
  if (s?.more) out.push(el("p", "sh-more", s.more));
  if (shop.all.length) out.push(allPrices(shop));
  else if (shop.listed && shop.services.includes("sharpening")) out.push(el("p", "sh-more", "No price yet: ask them."));
  return row.children.length ? out : out.slice(1);
}
/* Every price the shop gives, folded away until it's asked for. */
function allPrices(shop) {
  const d = el("details", "sh-all"), sum = el("summary", null, "All prices"), list = el("ul");
  sum.append(icon("open"));
  list.append(...shop.all.map(([what, n, plus]) => {
    const li = el("li");
    li.append(el("span", null, what), el("b", null, plus ? `${dollars(n)} ${plus}` : dollars(n)));
    return li;
  }));
  d.append(sum, list);
  return d;
}
/* Who to ask for, the phone and the email, each one tap (the owner, 2026-12-24). */
function reach(shop) {
  const row = el("div", "sh-reach");
  const line = (ic, words, href, label) => {
    const a = el(href ? "a" : "p", "sh-line");
    const said = el("span"), [name, host] = words.split("@");
    said.append(name, ...(host ? [document.createElement("wbr"), `@${host}`] : [])); // a long email breaks at its @
    a.append(icon(ic), said);
    if (href) (a.href = href), a.setAttribute("aria-label", label);
    return a;
  };
  if (shop.person) row.append(line("user", `Ask for ${shop.person}`));
  if (shop.phone) {
    const to = `+1${shop.phone.replaceAll("-", "")}`;
    row.append(shop.texts ? line("bubble", `Text ${shop.phone}`, `sms:${to}`, `Text ${shop.name}, ${shop.phone}`) : line("phone", shop.phone, `tel:${to}`, `Call ${shop.name}, ${shop.phone}`));
  }
  if (shop.email) row.append(line("mail", shop.email, `mailto:${shop.email}`, `Email ${shop.name}, ${shop.email}`));
  return row.children.length ? [row] : [];
}
/* A certification's badge. It opens the list kept by whoever gives it, so anyone can check. */
function badge(shop) {
  const c = CERTS[shop.cert];
  if (!c) return [];
  const a = el("a", "sh-badge");
  a.append(icon("seal"), el("span", null, c.words));
  a.href = c.list;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", `${c.words}: ${shop.name} is ${c.means}. Opens their own list, in a new tab`);
  return [a];
}
/* What they do in a few words, and under it the site the button opens. */
function does(shop) {
  const row = el("div", "sh-does"), words = el("span", null, shop.services.map((s, i) => (i ? SERVICES[s].toLowerCase() : SERVICES[s])).join(", "));
  if (shop.site) words.append(el("small", null, hostOf(shop)));
  row.append(words);
  if (shop.site) row.append(siteLink(shop));
  return row;
}
const HUES = ["ice", "map", "music", "passport", "coach"];
function head(shop, i, more) {
  const top = el("div", "sh-top"), j = thing("skates", { color: HUES[i % HUES.length] }), words = el("div");
  words.append(el("h3", null, shop.name), el("p", "sh-where", whereWords(shop)), ...more.map((t) => el("p", "sh-where", t)));
  top.append(j, words);
  return top;
}

/* A star puts the shop at the top of the page, here and on the skater's other devices. */
const stars = () => cleanStars(read(STARS_KEY));
function starButton(shop) {
  const on = stars().includes(shop.id), b = btn("", "sh-star", () => {
    try {
      localStorage.setItem(STARS_KEY, JSON.stringify(withStar(stars(), shop.id, !on)));
    } catch {
      return; // nothing can be kept here
    }
    stamp("shopstars");
    syncSoon();
    draw();
    /* The page goes along with the shop, to its new place. */
    const now = document.querySelector(`.sh-star[data-id="${shop.id}"]`);
    (now || document.querySelector(".sh-star"))?.focus({ preventScroll: true }); // a far shop goes from Near me with its star
    now?.closest(".sh-card").scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
  b.dataset.id = shop.id;
  b.setAttribute("aria-pressed", String(on));
  b.setAttribute("aria-label", `Star ${shop.name}`);
  b.append(icon("star"));
  return b;
}

function shopCard(shop, lastShop, i) {
  const card = el("article", "lk-card sh-card");
  const top = head(shop, i, [sharpenedHere(shop, lastShop) && "You sharpened here last", !shop.listed && "Suggested by skaters"].filter(Boolean));
  top.append(starButton(shop));
  if (signedInAs()) {
    const wrong = btn("", "sh-wrong", () => reportSheet(shop));
    wrong.setAttribute("aria-label", `Something's wrong with ${shop.name}`);
    wrong.append(icon("dots"));
    top.append(wrong);
  }
  card.append(top, ...badge(shop), ...facts(shop), ...reach(shop), does(shop));
  return card;
}

/* The rinks a shop may name. When they couldn't be loaded the app's own shops still show, with no distances (2026-12-26). */
const rinkIds = () => new Set(noRinks ? [...SHOPS, ...live, ...waiting].map((s) => s.rink) : rinks.keys());
function draw() {
  const ids = rinkIds();
  const all = [...SHOPS, ...live].map((s) => cleanShop(s, ids)).filter(Boolean).filter((s) => !hidden.has(s.id));
  const yours = mine();
  const sorted = sortShops(all, rinks, yours);
  const shown = filterShops(sorted, filter, yours.length > 0);
  const lastShop = readSkates().sharpenings.at(-1)?.shop || "";
  $("sh-n").textContent = String(shown.length);
  $("sh-what").textContent = filter === "sharpening" ? (shown.length === 1 ? "sharpens skates" : "sharpen skates") : filter === "fitting" ? (shown.length === 1 ? "fits boots" : "fit boots") : filter === "near" && yours.length ? "near your rinks" : shown.length === 1 ? "shop" : "shops";
  $("sh-rinks").replaceChildren();
  $("sh-suggest").hidden = noRinks;
  if (noRinks) {
    const again = btn("Try again", "linkish", () => ((again.disabled = true), loadRinks().then(() => (noRinks = false), () => {}).then(draw)));
    $("sh-rinks").append("The rinks couldn't be loaded, so nothing is by distance. ", again);
  } else if (!yours.length) {
    const a = el("a", null, "Pick your rinks in Ice");
    a.href = "/";
    $("sh-rinks").append(a, " to see the nearest first.");
  }
  $("sh-list").replaceChildren(...starredFirst(sorted, shown, stars(), filter).map((s, i) => shopCard(s, lastShop, i)));
  if (!$("sh-list").children.length) $("sh-list").append(el("p", "lk-card sk-none note", all.length ? "None here yet. Try All, or suggest one you know." : "No shops yet. Suggest one you know."));
  drawWaiting();
}

function drawWaiting() {
  const ids = rinkIds();
  const list = waiting.map((w) => ({ ...cleanShop(w, ids), mine: w.mine === true })).filter((w) => w.id);
  $("sh-waiting-box").hidden = !list.length;
  $("sh-waiting").replaceChildren(...list.map((w, i) => {
    const card = el("article", "lk-card sh-card");
    const acts = el("div", "sk-row2");
    if (w.mine) acts.append(btn("Take it back", "btn btn--plain", () => answer("report_shop", { p_id: w.id }, "You took it back.")));
    else acts.append(btn("No", "btn btn--plain", () => answer("report_shop", { p_id: w.id }, { declined: "Turned down.", counted: "Counted. It's turned down once another skater says so too." })), btn("Yes, it's right", "btn", () => answer("confirm_shop", { p_id: w.id }, "Thanks: it's on the list now.")));
    card.append(head(w, i, w.mine ? ["Yours, waiting for a second skater to agree"] : []), does(w), acts);
    return card;
  }));
}

/* Sends a choice to the server, says what happened (by what the server did, when it can do more than one thing), and
   draws the page again. */
/* One at a time for each shop: a double tap sent it twice, and the second answer covered the thank you (the sweep, 2026-12-25). */
const deciding = new Set();
async function answer(name, args, done) {
  if (deciding.has(args.p_id)) return;
  deciding.add(args.p_id);
  const r = await gameCall(name, args).catch(() => null);
  const words = typeof done === "string" ? done : done[r?.done] || "Thanks.";
  say(r && r.ok ? words : r?.why || "That didn't go through. Try again in a minute.");
  await Promise.all([loadLive(), loadWaiting()]).catch(() => {});
  deciding.delete(args.p_id);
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
  const { d, in_ } = sheet("Is this wrong?", `${shop.name}: closed, doesn't do what it says, or isn't a skate shop. It's hidden once 3 skaters from ${rinks.get(shop.rink)?.name || "this rink"} say so, or a coach.`);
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
    const { d, in_ } = sheet("Suggest a shop", "You need an account to suggest a shop, so a second skater can check it. You can make one on the Profile page.");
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
  const where = choices("Where is it?", [["in", "Inside the rink"], ["near", "Its own shop nearby"]], "in", (v) => (atRink = v === "in"));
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
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Suggest it", "btn", async (e) => {
    const go = e.currentTarget;
    const link = site.value.trim();
    if (name.value.trim().length < 2) return (msg.textContent = "Give the shop's name.");
    if (!nameOk(name.value.trim())) return (msg.textContent = "Just the shop's name: no street address.");
    if (!picked.size) return (msg.textContent = "Pick at least one thing they do.");
    if (link && !siteOk(link)) return (msg.textContent = "The link must start with https:// and be the shop's own page, with nothing after a ?.");
    go.disabled = true; // tapped twice, it said the shop was already waiting
    const r = await gameCall("suggest_shop", { p_name: name.value.trim().slice(0, 60), p_rink: rink.value, p_at_rink: atRink, p_services: [...picked], p_site: link || null }).catch(() => null);
    go.disabled = false;
    if (!r || !r.ok) return (msg.textContent = r?.why || "That didn't go through. Try again in a minute.");
    d.close();
    say("Thanks. It shows once a second skater at that rink says it's right.");
    await loadWaiting();
    draw();
  }));
  in_.append(nl, rl, el("p", "sk-q", "Where is it?"), where.g, el("p", "sk-q", "What they do"), does, sl,
    el("p", "note", "No home addresses or phone numbers. A skate tech without a shop is listed by the rink where skaters drop off skates."), msg, acts);
  d.showModal();
});

/* ---------- the filters and the start ---------- */

const f = choices("Show", [["near", "Near me"], ["sharpening", "Sharpening"], ["fitting", "Fitting"], ["all", "All"]], filter, (v) => {
  filter = v;
  draw();
});
f.g.id = "sh-filters";
f.g.className = "sh-chips";
$("sh-filters").replaceWith(f.g);

(async () => {
  try {
    /* The app's own list shows once the rinks are here; what skaters added joins it when it comes. */
    const more = Promise.all([loadLive(), loadWaiting().catch(() => {})]);
    await loadRinks();
    const all = await Promise.race([more, new Promise((go) => setTimeout(go, 0))]);
    if (!all) more.then(draw);
  } catch {
    noRinks = true;
  }
  $("loading").remove();
  draw();
  if (noRinks) return f.g.querySelector('[data-v="all"]').click();
  /* None near your rinks: every shop, not a big nought. */
  if (filter === "near" && $("sh-n").textContent === "0") f.g.querySelector('[data-v="all"]').click();
})();

/* Stars made on another device. */
if (signedInAs()) autoSync({ onChanged: draw });
