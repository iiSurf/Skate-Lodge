/* A friend's own page, drawn into Friends: their skater out on the ice, their numbers and trophies, and the two of you (sharing
   rinks, since when). Their card and their profile in one (design/new-look-rest-talk.jpg, the owner's yes 2026-12-23). A clubmate
   who isn't a friend has one too, with less on it. The database decides who may look and what they see (friend_card,
   friend_profile); names go on the page as text only. Nothing here is kept once the page is closed but the drawing of a skater in those
   clothes, with no name, which goes at sign-out (skill/pictures.js). */
import { gameCall } from "../account/auto.js";
import { openPersonMenu } from "../safety/menu.js";
import { onWords } from "../account/online.js";
import { dressedAs, DEFAULT } from "../skill/outfit.js";
import { picturesIn } from "../skill/pictures.js";
import { trophyImg } from "../game/badges.js";
import { icon, thing } from "../frame/icons.js";
import { SHELF, JUMPS, cardFor } from "../jump/tiles.js";
import { moving } from "../skill/moving.js";
import { cardHref } from "../skill/link.js";
import { drawShowMine } from "./jumps.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const act = (kind, words, to, cls = "btn") => {
  const a = el(to ? "a" : "button", cls);
  if (to) a.href = to;
  else a.type = "button";
  a.append(icon(kind), el("span", null, words));
  return a;
};
const row = (what, words, sub, tag = "div") => {
  const r = el(tag, "lk-ln"), w = el("span", "lk-words");
  w.append(el("b", null, words));
  if (sub) w.append(el("small", null, sub));
  r.append(thing(what, { small: true, color: what === "heart" ? "friends" : what }), w);
  return r;
};

/* Asked once for each friend while the page is open: the database counts how often a profile is looked at. */
const seen = new Map();
export async function lookUp(name) {
  const card = gameCall("friend_card", { p_username: name }).catch(() => ({ error: "x" }));
  const kept = seen.get(name), look = () => {
    const asked = gameCall("friend_profile", { p_username: name }).catch(() => ({ error: "x" }));
    seen.set(name, asked);
    asked.then((p) => p?.ok || seen.get(name) !== asked || seen.delete(name));
    return asked;
  };
  const whole = kept || look();
  const c = await card;
  if (c?.ok) return { ok: true, c, whole };
  let p = await whole;
  /* Kept from when they were a friend, and the card says they aren't now: what the database says today counts (the separate
     review, 2026-12-24). */
  if (kept && p?.since && c?.ok === false) p = await look();
  /* A clubmate, or a friend whose card didn't come: what their profile gives. */
  if (p?.ok) return { ok: true, c: { username: p.username, outfit: p.outfit, wearing: p.wearing, level: p.level, since: p.since, skater_name: p.skater_name, can_message: p.can_message }, whole: Promise.resolve(p) };
  return { ok: false, gone: c?.ok === false && p?.ok === false && p.why !== "limit", limit: p?.why === "limit" };
}
export const forget = () => seen.clear();

/* Whether they're on, under their name; friends.js says it again each minute. */
export function drawOn(on) {
  const words = onWords(on);
  $("fr-tag").textContent = words || "";
  $("fr-tag").hidden = !words;
  $("fr-tag").classList.toggle("is-on", on?.step === "now");
}

/* still(): the friend on the screen is still this one. gone(what): blocked, or no longer friends. */
export function drawMate({ c, whole }, { still, gone }) {
  const name = c.username, friend = Boolean(c.since);
  $("fr-h").textContent = name;
  $("fr-h").dataset.long = name.length > 15 ? "2" : name.length > 10 ? "1" : "";
  const sub = (title) => {
    const words = [c.skater_name, title].filter(Boolean).join(" · ");
    $("fr-sub").textContent = words;
    $("fr-sub").hidden = !words;
  };
  sub(null);
  drawOn(c.on);
  const pic = $("fr-you-pic");
  pic.classList.remove("is-in");
  picturesIn("mate", [{ img: pic, id: "out-1", outfit: dressedAs(c.outfit, c.wearing) || { ...DEFAULT } }]).catch(() => {});

  const more = $("fr-more");
  more.replaceChildren(icon("dots"));
  more.setAttribute("aria-label", `More for ${name}`);
  /* Remove friend only for a friend: a clubmate was offered it, and told "…is no longer your friend" though they never were. */
  const extras = friend ? [{ label: "Remove friend", sub: "They aren't told.", icon: "minus",
    run: async () => ((await gameCall("remove_friend", { p_username: name }))?.ok ? `${name} is no longer your friend.` : null) }] : [];
  more.onclick = () => openPersonMenu(name, more, extras, { skaterName: c.skater_name, onDone: (what) => {
    if (what === "report") return;
    seen.delete(name);
    gone(what);
  } });

  const say = (t) => ($("mate-msg").textContent = t);
  say("");
  if (friend) {
    $("mate-acts").replaceChildren(act("bubble", "Message", `/messages#u=${encodeURIComponent(name)}`), act("skate", "Visit pond", `/pond#u=${encodeURIComponent(name)}`, "btn btn--card"));
  } else {
    const b = act("plus", c.can_message ? "Add friend" : "Add as a friend"); // two buttons side by side: one line each
    b.addEventListener("click", async () => {
      b.disabled = true;
      const r = await gameCall("ask_friend", { p_username: name }).catch(() => null);
      if (r?.ok) return say(`If ${name} takes requests, they'll see yours.`);
      b.disabled = false;
      say(r?.why === "limit" ? "That's the most requests for today. Try again tomorrow." : "That didn't go through. Try again in a minute.");
    });
    if (c.can_message) b.classList.add("btn--card");
    $("mate-acts").replaceChildren(...(c.can_message ? [act("bubble", "Message", `/messages#u=${encodeURIComponent(name)}`)] : []), b);
  }

  const nums = (list) => {
    $("mate-nums").replaceChildren(...list.filter(([n]) => n != null).map(([n, words]) => {
      const d = el("div");
      d.append(el("b", null, String(n)), el("small", null, words));
      return d;
    }));
    $("mate-nums").hidden = !$("mate-nums").firstChild;
  };
  nums([[c.level, "level"]]);
  $("mate-cups").hidden = true;
  drawJumps([]);

  const since = friend ? row("heart", `Friends since ${new Date(c.since).toLocaleDateString(undefined, { month: "long", day: "numeric", ...(new Date(c.since).getFullYear() !== new Date().getFullYear() && { year: "numeric" }) })}`) : null;
  $("mate-more").replaceChildren(...(since ? [since] : []));
  $("mate-more").hidden = !since;
  if (friend) drawShare(name, { still, say });

  whole.then((p) => {
    if (!p?.ok || !still()) return;
    sub(p.title);
    nums([[p.level ?? c.level, "level"], [p.badge_count ?? 0, p.badge_count === 1 ? "trophy" : "trophies"], [p.stamps ?? 0, p.stamps === 1 ? "rink" : "rinks"]]);
    const cups = (p.badges || []).slice(0, 4);
    $("mate-cups").replaceChildren(...cups.map((id) => trophyImg(id, "")));
    $("mate-cups").setAttribute("aria-label", `${cups.length} of ${name}'s trophies`);
    $("mate-cups").hidden = !cups.length;
    const jumps = SHELF.filter((k) => Array.isArray(p.jumps) && p.jumps.includes(k));
    drawJumps(jumps, dressedAs(p.outfit, p.wearing) || { ...DEFAULT });
    if (friend) drawShowMine($("mate-more"), { still, say, row, theirs: jumps.length > 0 });
  });
}

/* ---------- the jumps they've landed in Jump Lab (0073): names only, and only once they turned it on ---------- */

let playing = [];
function drawJumps(jumps, outfit) {
  for (const p of playing.splice(0)) p?.stop();
  const pics = [];
  $("mate-jumps-in").replaceChildren(...jumps.map((k, i) => {
    const li = el("li"), a = el("a"), pic = el("span", "sk-pic"), c = el("canvas");
    a.href = cardHref(cardFor(k));
    pic.dataset.t = String([0, 4, 1, 3, 2][i % 5]);
    c.setAttribute("aria-hidden", "true");
    pic.append(c);
    a.append(pic, el("b", null, JUMPS[k]));
    li.append(a);
    pics.push([c, { card: cardFor(k), off: (i * 0.29) % 1 }]);
    return li;
  }));
  $("mate-jumps").hidden = !jumps.length;
  if (!globalThis.caches) return;
  for (const [c, o] of pics) moving(c, { ...o, outfit, light: "day", shelf: "mate-jumps" }).then((p) => (c.isConnected ? playing.push(p) : p?.stop())).catch(() => {});
}

/* ---------- sharing rinks (0036): a second yes, both ways, ended by either without the other being told ---------- */

const SAID = { limit: "That's the most requests for today. Try again tomorrow." };
async function drawShare(name, { still, say }) {
  const sh = await gameCall("my_rink_sharing").catch(() => null);
  /* Only while the rink map is switched on, and only for friends: everything else is decided by the database. */
  if (!sh || sh.error || sh.on !== true || !still()) return;
  const has = (k) => (sh[k] || []).some((p) => p.username === name);
  const at = has("sharing") ? "yes" : has("asked_me") ? "asked" : has("i_asked") ? "waiting" : "no";
  const r = row("map", "Share rinks", { yes: "You both said yes", asked: "They asked you. You'd see each other on the rink map", waiting: "Waiting for them to say yes", no: "On the rink map, only if you both say yes" }[at], "label");
  const s = el("input", "lk-switch");
  s.type = "checkbox";
  s.setAttribute("role", "switch");
  s.checked = at === "yes" || at === "waiting";
  s.addEventListener("change", async () => {
    s.disabled = true;
    const [fn, args, said] = !s.checked ? ["end_rink_share", {}, at === "yes" ? `You no longer share rinks with ${name}. They aren't told.` : `Your request to ${name} is canceled.`]
      : at === "asked" ? ["answer_rink_share", { p_yes: true }, `You and ${name} see each other on the rink map while you both share.`]
      : ["ask_rink_share", {}, `${name} will see your request. Sharing starts when they say yes.`];
    const a = await gameCall(fn, { p_username: name, ...args }).catch(() => null);
    if (!still()) return;
    say(a?.ok ? said : SAID[a?.why] || "That didn't go through. Try again in a minute.");
    await drawShare(name, { still, say });
    $("mate-more").querySelector('[data-k="rinks"] .lk-switch')?.focus();
  });
  r.append(s);
  r.dataset.k = "rinks";
  $("mate-more").querySelector('[data-k="rinks"]')?.remove();
  $("mate-more").prepend(r);
  $("mate-more").hidden = false;
}
