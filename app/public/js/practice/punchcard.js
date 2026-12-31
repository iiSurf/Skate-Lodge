/* The punch card on the page: the "Punch cards and passes" card on Practice, and the one-tap "Used one punch" offered
   after a session at a rink with a card (Practice's Save, and Home's End session). Reading and writing the phone's copy,
   each change noted for the account (stamps.js) and synced a moment later (records.js, 0040). DOM calls only, never
   HTML strings: the rink names come from the rink list, text from outside. */

import { PUNCH_KEY, KINDS, MAX_CARDS, MAX_PUNCHES, cleanPunch, addCard, removeCard, punch, status, statusWords, warnings, punchable, money, parsePrice, longDay, realDay, punchCSV } from "./punch.js";
import { rinkList } from "../place.js";
import { stamp } from "../account/stamps.js";
import { clearOnChange } from "../formmsg.js";
import { askFirst } from "../frame/ask.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, onClick, label) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/* ---------- the phone's copy ---------- */

export function readPunch() {
  try {
    return cleanPunch(JSON.parse(localStorage.getItem(PUNCH_KEY) || "null"));
  } catch {
    return cleanPunch(null);
  }
}
/* Keeps it, notes the change for the account, and syncs a moment later. False when the browser keeps nothing. */
export function writePunch(next, onChanged) {
  try {
    localStorage.setItem(PUNCH_KEY, JSON.stringify(cleanPunch(next)));
  } catch {
    return false;
  }
  stamp("punch");
  import("../account/auto.js").then((m) => m.syncSoon(onChanged ? { onChanged } : undefined)).catch(() => {});
  return true;
}

let names = new Map();
export const rinkName = (id) => names.get(id) || "a rink no longer listed";
async function loadRinks() {
  try {
    names = new Map((await rinkList()).map((r) => [r.id, r.name]));
  } catch {}
  return names;
}

/* ---------- "Used one punch" after a session ---------- */

/* Into box: one button for each card at this rink that can take a punch, or nothing. After the tap, a line with what's left. */
export async function offerPunch(box, rink, onPunched) {
  box.replaceChildren();
  box.hidden = true;
  if (!rink?.id) return;
  const cards = punchable(readPunch(), rink.id, today());
  if (!cards.length) return;
  if (!names.size) await loadRinks();
  const where = names.get(rink.id) || rink.name || rinkName(rink.id);
  for (const c of cards) {
    const s = status(c, today());
    box.append(button(`Used one punch (${s.left} left)`, "btn btn--small", () => {
      const next = punch(readPunch(), c.id, 1);
      if (!writePunch(next)) return;
      const after = next.cards.find((x) => x.id === c.id);
      const line = el("p", "note", `Punched your card at ${where}. ${after ? statusWords(after, today()) : ""}`.trim());
      line.setAttribute("role", "status");
      box.replaceChildren(line);
      onPunched?.();
    }, `Used one punch from your card at ${where}, ${s.left} left`));
  }
  box.prepend(el("p", "note", `You have a punch card at ${where}.`));
  box.hidden = false;
}

/* The same offer in Home's After skating sheet (the owner, 2026-12-13): "Used one punch" is a choice there, kept until
   Save, so Back uses nothing. Into box, for the rink chosen; returns how to use the punches chosen, once. */
export async function punchChoice(box, rink) {
  const picked = new Set();
  box.replaceChildren();
  box.hidden = true;
  const use = () => {
    let data = readPunch();
    for (const id of picked) data = punch(data, id, 1);
    return picked.size ? writePunch(data) : true;
  };
  if (!rink?.id) return use;
  const cards = punchable(readPunch(), rink.id, today());
  if (!cards.length) return use;
  if (!names.size) await loadRinks();
  const where = names.get(rink.id) || rink.name || rinkName(rink.id);
  box.append(el("p", "note", `You have a punch card at ${where}.`));
  for (const c of cards) {
    const s = status(c, today());
    const b = button(`Used one punch (${s.left} left)`, "btn af-punch", () => {
      const on = !picked.has(c.id);
      if (on) picked.add(c.id);
      else picked.delete(c.id);
      b.setAttribute("aria-pressed", String(on));
    }, `Used one punch from your card at ${where}, ${s.left} left`);
    b.setAttribute("aria-pressed", "false");
    box.append(b);
  }
  box.hidden = false;
  return use;
}

/* ---------- the card on Practice ---------- */

const keyed = (c, what, b) => ((b.dataset.key = `${c.id}|${what}`), b);

/* Every change is made to the cards kept now, not to the copy drawn: another tab, or Home's End session, may have used a
   punch since (sweep 3, 2026-12-23). */
export function mountPunch() {
  let data = readPunch();
  let kind = "punch";
  const save = (next) => {
    if (!writePunch(next, reload)) return ($("punch-msg").textContent = "This browser isn't saving this. Are you in a private window?");
    data = readPunch();
    draw();
  };
  /* The button just used is drawn again, so the focus goes to the new one, or to the one now in its place (2026-12-26). */
  function draw() {
    const all = () => [...$("punch-list").querySelectorAll("button")], from = all(), n = from.indexOf(document.activeElement), key = from[n]?.dataset.key;
    cards();
    if (n < 0) return;
    const now = all();
    (now.find((b) => b.dataset.key === key) || now[Math.min(n, now.length - 1)] || $("pc-add")?.querySelector("summary"))?.focus({ preventScroll: true });
  }
  function cards() {
    const now = today();
    const warn = warnings(data, now, rinkName);
    $("punch-warn").replaceChildren(...warn.map((w) => el("p", "note warn", w)));
    $("punch-acts").hidden = !data.cards.length;
    $("punch-list").replaceChildren(...(data.cards.length ? [...data.cards].reverse().map((c) => {
      const s = status(c, now);
      const row = el("div", "pc-row"), left = el("div", "lk-words"), top = el("div", "pc-top");
      const kindName = c.kind === "pass" ? "Pass" : `Punch card, ${c.punches}`;
      left.append(el("b", null, rinkName(c.rink).replace(/^./, (x) => x.toUpperCase())), el("small", null, kindName));
      top.append(left);
      if (c.kind === "punch" && !s.done) top.append(el("span", "pc-left", String(s.left)));
      row.append(top, el("span", s.warn ? "note warn" : "note", statusWords(c, now)));
      row.append(el("span", "note", `Bought ${longDay(c.bought, now)}${c.price != null ? ` · ${money(c.price)}` : ""}`));
      const acts = el("div", "cluster");
      if (c.kind === "punch" && !s.done) acts.append(keyed(c, "use", button("Used one punch", "btn btn--small", () => save(punch(readPunch(), c.id, 1)), `Used one punch at ${rinkName(c.rink)}`)));
      if (c.kind === "punch" && c.used > 0 && !s.expired) acts.append(keyed(c, "undo", button("Undo a punch", "btn btn--plain btn--small", () => save(punch(readPunch(), c.id, -1)), `Undo a punch at ${rinkName(c.rink)}`)));
      acts.append(keyed(c, "remove", button("Remove", "btn btn--plain btn--small", async (e) => {
        if (!(await askFirst(e.currentTarget, `Remove this ${c.kind === "pass" ? "pass" : "punch card"} at ${rinkName(c.rink)}?`, "It's removed here and from your account.", "Remove"))) return;
        save(removeCard(readPunch(), c.id));
        $("punch-msg").textContent = "Removed.";
      }, `Remove the card at ${rinkName(c.rink)}`)));
      row.append(acts);
      return row;
    }) : []));
  }
  function reload() {
    data = readPunch();
    draw();
  }

  /* The page was left open overnight: "3 days left" is 2 now, and the form's own "today" moves on, unless the form is open
     and may be half filled in. */
  let formDay = today();
  function newDay() {
    const box = $("pc-bought"), now = today();
    if (box.value === formDay && !$("pc-add").open) box.value = now;
    box.max = formDay = now;
    reload();
  }

  /* The form to add one. */
  const showKind = () => {
    for (const b of $("pc-kinds").children) b.setAttribute("aria-pressed", String(b.dataset.k === kind));
    $("pc-punches-l").hidden = kind !== "punch";
    $("pc-until-word").textContent = kind === "pass" ? "Good until" : "Good until (optional)";
  };
  $("pc-kinds").replaceChildren(...KINDS.map(([k, t]) => {
    const b = button(t, "chip", () => ((kind = k), showKind()));
    b.dataset.k = k;
    return b;
  }));
  showKind();
  $("pc-bought").value = $("pc-bought").max = formDay;
  const fillRinks = () => {
    const keep = $("pc-rink").value;
    $("pc-rink").replaceChildren(new Option("Choose a rink", ""), ...[...names].map(([id, name]) => new Option(name, id)));
    if (names.has(keep)) $("pc-rink").value = keep;
  };
  clearOnChange($("pc-add"), $("pc-msg"));
  $("pc-save").addEventListener("click", () => {
    const msg = (t) => ($("pc-msg").textContent = t);
    const rink = $("pc-rink").value;
    if (!names.has(rink)) return msg("Choose the rink.");
    const bought = $("pc-bought").value;
    if (!realDay(bought) || bought > today()) return msg("Check the day you bought it.");
    const until = $("pc-until").value;
    if (until && !realDay(until)) return msg("Check the last day.");
    if (kind === "pass" && !until) return msg("A pass needs its last day.");
    if (until && until < bought) return msg("The last day is before the day you bought it.");
    const punches = Math.round(Number($("pc-punches").value));
    if (kind === "punch" && !(punches >= 1 && punches <= MAX_PUNCHES)) return msg(`A punch card has 1 to ${MAX_PUNCHES} punches.`);
    const price = parsePrice($("pc-price").value);
    if (price === undefined) return msg("Write the price as a number, like 120 or 12.50, up to $10,000.");
    const now = readPunch();
    if (now.cards.length >= MAX_CARDS) return msg(`You can keep ${MAX_CARDS} cards. Remove an old one first.`);
    const card = { id: uid(), rink, kind, punches: kind === "punch" ? punches : 0, used: 0, until, bought, price };
    save(addCard(now, card));
    msg("");
    $("punch-msg").textContent = "Added.";
    $("pc-until").value = "";
    $("pc-price").value = "";
    $("pc-add").open = false;
  });
  $("punch-csv").addEventListener("click", () => {
    if (!data.cards.length) return ($("punch-msg").textContent = "Nothing to download yet.");
    const url = URL.createObjectURL(new Blob([punchCSV(data, rinkName)], { type: "text/csv" })), a = el("a");
    a.href = url;
    a.download = `skate-lodge-punch-cards-${today()}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    $("punch-msg").textContent = "Downloaded.";
  });
  addEventListener("storage", (e) => e.key === PUNCH_KEY && reload());

  draw();
  loadRinks().then(() => (fillRinks(), draw()));
  return { reload, newDay };
}
