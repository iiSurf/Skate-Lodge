/* My skates (the owner, 2026-12-09: draft 11 for picking the blade, and pages A, B and C of the first round).
   Set up your skates, each pair with its blade and the time on it, I got them sharpened, every sharpening, and the shelf
   of every pair of boots you've worn. All of it is the skater's own, kept on this phone and in their account if they
   have one; the time is counted from their ice sessions (model.js). Built with DOM calls, never HTML strings.

   Boot work (heat-moulded or punched out) and notes on fit complete the skate bench (ROADMAP; 0037).

   /skates#setup opens set up, #sharpened opens I got them sharpened for the pair you skate in, #boots goes to the shelf. */

import * as S from "./skates/model.js";
import { readSkates, writeSkates, readLog, addIceTime } from "./skates/store.js";
import { bladePicture } from "./skates/blade.js";
import { el, btn, link, counter, longDay, sheet, choices, BOOT_INK } from "./skates/ui.js";
import { clearOnChange } from "./formmsg.js";

const $ = (id) => document.getElementById(id);
/* A drawn mark beside a list row: seen, not read aloud (the row's words say it). */
const mark = (text) => {
  const m = el("span", "sk-dot", text);
  m.setAttribute("aria-hidden", "true");
  return m;
};
/* The form closes after Save or Cancel, and Another pair opens it: the focus goes to the heading of what is on screen
   now, so VoiceOver doesn't start again from the top. */
const focusHeading = (id) => {
  const h = $(id);
  if (!h) return;
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const num = (input, max) => Math.max(0, Math.min(max, Math.round(Number(input.value)) || 0));
const limitWords = (pair) => `${Math.round(pair.limitMin / 60)} h`;
const pairName = (skates, p) => {
  const boots = S.bootsOn(skates, p.id)?.name;
  return [p.blades || `${S.KIND_NAMES[p.kind]} blades`, boots].filter(Boolean).join(" · ");
};
/* "Glacier Pro blades", or "Classic blades" when they have no name; never "blades blades". */
const bladeWords = (p) => (p.blades ? (/\bblades?$/i.test(p.blades) ? p.blades : `${p.blades} blades`) : `${S.KIND_NAMES[p.kind]} blades`);
const monthWords = (ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

let skates = readSkates();
let sessions = readLog().sessions;
function save(next) {
  if (!writeSkates(next)) {
    alertBox("This browser isn't letting anything be kept (a private window does this).");
    return false;
  }
  skates = readSkates();
  draw();
  return true;
}
function alertBox(text) {
  const { d, in_ } = sheet("That wasn't kept", text);
  in_.append(btn("OK", "btn", () => d.close()));
  d.showModal();
}

/* ---------- Set up your skates (draft 11 and page A) ---------- */

let kind = "classic", color = "white", limit = 25;

function kindCards(box, value, onPick) {
  box.replaceChildren();
  for (const k of S.KINDS) {
    /* Drawn again on a tap: the focus stays on the kind just chosen (the screen-reader pass, 2026-12-13). */
    const b = btn("", "sk-kind", () => {
      onPick(k);
      box.querySelector('[aria-checked="true"]')?.focus();
    });
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", k === value ? "true" : "false");
    b.tabIndex = k === value ? 0 : -1;
    const pic = el("img", "sk-kind-pic");
    pic.src = `/img/blades/${k}-side.webp`;
    pic.alt = "";
    pic.decoding = "async";
    const tick = el("span", "sk-tick", k === value ? "✓" : "");
    tick.setAttribute("aria-hidden", "true"); // the radio itself says it's chosen
    b.append(tick, pic, el("b", null, S.KIND_NAMES[k]), el("span", null, S.KIND_WORDS[k]));
    box.append(b);
  }
  box.onkeydown = (e) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const next = S.KINDS[(S.KINDS.indexOf(value) + 1) % S.KINDS.length];
    onPick(next);
    box.querySelector('[aria-checked="true"]')?.focus();
  };
}

function setupForm() {
  const first = !skates.pairs.length;
  $("setup-h").textContent = first ? "Set up your skates" : "Another pair";
  $("su-cancel").hidden = first;
  const pickKind = (k) => {
    kind = k;
    kindCards($("kinds"), kind, pickKind);
  };
  pickKind(kind);
  const colours = choices("Boot colour", S.COLORS.map((c) => [c, S.COLOR_NAMES[c]]), color, (c) => (color = c));
  colours.g.id = "su-colors";
  colours.g.removeAttribute("aria-label");
  colours.g.setAttribute("aria-labelledby", "color-l");
  $("su-colors").replaceWith(colours.g);
  limitChips($("su-limits"), limit, (h) => (limit = h), "limit-l");
}

/* Sharpen every: 20, 25, 30 or 35 hours, or another number from 10 to 60. */
function limitChips(box, value, onPick, labelledBy) {
  const known = S.LIMIT_HOURS.includes(value);
  const other = el("input", "sk-other");
  other.type = "number";
  other.inputMode = "numeric";
  other.min = "10";
  other.max = "60";
  other.value = known ? "" : String(value);
  other.placeholder = "h";
  other.setAttribute("aria-label", "Hours, from 10 to 60");
  other.hidden = known;
  other.addEventListener("input", () => {
    const h = Math.round(Number(other.value));
    if (h >= 10 && h <= 60) onPick(h);
  });
  const c = choices("Sharpen every", [...S.LIMIT_HOURS.map((h) => [h, `${h} h`]), ["other", "Other"]], known ? value : "other", (v) => {
    other.hidden = v !== "other";
    if (v === "other") other.focus();
    else onPick(v);
  });
  c.g.append(other);
  c.g.id = box.id;
  if (labelledBy) {
    c.g.removeAttribute("aria-label");
    c.g.setAttribute("aria-labelledby", labelledBy);
  }
  box.replaceWith(c.g);
  return c;
}

clearOnChange($("setup"), $("su-msg"));
$("setup").addEventListener("submit", (e) => {
  e.preventDefault();
  if (skates.pairs.length >= S.MAX.pairs) return ($("su-msg").textContent = `There's room for ${S.MAX.pairs} pairs.`);
  const id = uid();
  const next = S.addPair(skates, {
    id, bootId: uid(), kind,
    blades: $("su-blades").value.trim().slice(0, S.MAX.name), boots: $("su-boots").value.trim().slice(0, S.MAX.name), color,
    bladeMin: Math.min(S.MAX.bladeMin, num($("su-bh"), 100) * 60 + num($("su-bm"), 59)),
    bootMin: Math.min(S.MAX.bootMin, num($("su-oh"), 5000) * 60 + num($("su-om"), 59)),
    limitHours: limit,
  });
  if (!next.pairs.some((p) => p.id === id)) return ($("su-msg").textContent = "These skates couldn't be kept.");
  $("setup").reset();
  $("su-msg").textContent = "";
  if (location.hash) history.replaceState(null, "", location.pathname);
  save(next);
  scrollTo({ top: 0 });
  focusHeading("sk-title");
});
$("su-cancel").addEventListener("click", () => {
  if (location.hash) history.replaceState(null, "", location.pathname);
  draw();
  focusHeading("sk-title");
});
$("add-pair").addEventListener("click", () => {
  history.replaceState(null, "", "#setup");
  draw();
  $("setup").scrollIntoView({ block: "start" });
  focusHeading("setup-h");
});

/* ---------- each pair (page B) ---------- */

function pairCard(p) {
  const v = S.pairView(skates, p, sessions);
  const due = v.state === "due";
  const card = el("section", `sk-card ${due ? "sk-ember" : "sk-studio"}`);
  card.setAttribute("aria-label", pairName(skates, p));
  const top = el("div", "sk-split");
  top.append(el("p", `sk-eb${due ? " sk-eb--due" : ""}`, bladeWords(p)), el("span", `sk-chip sk-chip--${v.state}`, S.STATE_WORDS[v.state]));
  card.append(top);
  const boots = S.bootsOn(skates, p.id)?.name;
  if (skates.pairs.length > 1 || boots) card.append(el("p", "sk-dim sk-left", [boots && `In ${boots}`, p.id === skates.current && skates.pairs.length > 1 && "The pair you skate in"].filter(Boolean).join(" · ")));
  card.append(bladePicture(p.kind, due ? 100 : v.pct, { due }));
  const row = el("div", "sk-split sk-end");
  const dim = el("span", "sk-dim", due ? (v.over ? `${S.hm(v.over)} over · ` : "At your limit · ") : `of ${limitWords(p)} · `);
  dim.append(btn(due ? `limit ${limitWords(p)}` : "change", "sk-textbtn", () => openChange(p)));
  dim.lastChild.setAttribute("aria-label", `Change these skates (sharpen every ${limitWords(p)})`);
  row.append(counter(v.min), dim);
  card.append(row);
  const acts = el("div", skates.pairs.length > 1 && p.id !== skates.current ? "sk-row2" : "sk-stack");
  acts.append(btn("I got them sharpened", "btn sk-line", () => openSharpen(p.id)));
  if (p.id !== skates.current) acts.append(btn("I skate in these", "btn btn--plain", () => save(S.setCurrent(skates, p.id))));
  card.append(acts);
  if (due) card.append(link("Find a skate shop", "btn btn--warn sk-wide", "/shops"));
  return card;
}

/* I got them sharpened: the count starts again from 0. Where and the hollow are optional. */
function openSharpen(pairId) {
  const pair = skates.pairs.find((p) => p.id === pairId) || S.currentPair(skates);
  if (!pair) return;
  let id = pair.id;
  const minNow = (pid) => S.bladeMinutes(skates, skates.pairs.find((p) => p.id === pid), sessions);
  const { d, in_ } = sheet("I got them sharpened", `${S.hm(minNow(id))} on them. The count starts again from 0.`);
  if (skates.pairs.length > 1) {
    const lab = el("label", "field");
    const sel = el("select");
    for (const p of skates.pairs) {
      const o = el("option", null, pairName(skates, p));
      o.value = p.id;
      sel.append(o);
    }
    sel.value = id;
    sel.addEventListener("change", () => {
      id = sel.value;
      in_.querySelector(".sg-sub").textContent = `${S.hm(minNow(id))} on them. The count starts again from 0.`;
    });
    lab.append(el("span", null, "Which skates"), sel);
    in_.append(lab);
  }
  const where = el("input");
  where.type = "text";
  where.maxLength = S.MAX.shop;
  where.autocomplete = "off";
  where.placeholder = "The shop or rink (optional)";
  const last = skates.sharpenings.at(-1)?.shop;
  if (last) where.value = last;
  const wl = el("label", "field");
  wl.append(el("span", null, "Where"), where);
  const hollow = el("select");
  hollow.append(Object.assign(el("option", null, "I don't know"), { value: "" }));
  for (const h of S.HOLLOWS) hollow.append(Object.assign(el("option", null, `${h}″`), { value: h }));
  const lastHollow = skates.sharpenings.filter((s) => s.pairId === id).at(-1)?.hollow;
  if (lastHollow) hollow.value = lastHollow;
  const hl = el("label", "field");
  hl.append(el("span", null, "Hollow (optional)"), hollow);
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    save(S.sharpen(skates, id, { id: uid(), min: minNow(id), shop: where.value.trim().slice(0, S.MAX.shop), hollow: hollow.value }));
    d.close();
  }));
  in_.append(wl, hl, el("p", "note", "The hollow is the curve ground into the blade. The shop's ticket or your sharpener can tell you."), acts);
  d.showModal();
}

/* Change a pair: the blade you see, its name, and when to sharpen; new blades; or remove the pair. */
function openChange(p) {
  let k = p.kind, lim = Math.round(p.limitMin / 60);
  const { d, in_ } = sheet("Change these skates");
  const kinds = el("div", "sk-opts sk-opts--small");
  kinds.setAttribute("role", "radiogroup");
  kinds.setAttribute("aria-label", "Which blades are on them");
  const pick = (x) => {
    k = x;
    kindCards(kinds, k, pick);
  };
  pick(k);
  const name = el("input");
  name.type = "text";
  name.maxLength = S.MAX.name;
  name.value = p.blades;
  name.placeholder = "The name on them";
  const nl = el("label", "field");
  nl.append(el("span", null, "Blades (optional)"), name);
  const ll = el("div", "field");
  const lh = el("span", null, "Sharpen every");
  lh.id = "ch-limit-l";
  const holder = el("div");
  holder.id = "ch-limits";
  ll.append(lh, holder);
  in_.append(kinds, nl, ll);
  limitChips(holder, lim, (h) => (lim = h), "ch-limit-l");
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    save(S.editPair(skates, p.id, { kind: k, blades: name.value.trim().slice(0, S.MAX.name), limitMin: Math.max(10, Math.min(60, lim)) * 60 }));
    d.close();
  }));
  const more = el("div", "sk-stack sk-more");
  more.append(
    btn("New blades on these boots", "btn btn--plain", () => {
      d.close();
      openNewBlades(p);
    }),
    btn("Remove this pair", "btn btn--plain sk-danger", () => {
      d.close();
      confirmSheet("Remove this pair?", "Its boots stay on your shelf and its sharpenings stay in the list. Sessions you skated in them keep their minutes.", "Remove it", () => save(S.removePair(skates, p.id)));
    }),
  );
  in_.append(acts, more);
  d.showModal();
}

function openNewBlades(p) {
  let k = p.kind;
  const { d, in_ } = sheet("New blades", "The count starts again from the time on them now. Your boots and their hours stay the same.");
  const kinds = el("div", "sk-opts sk-opts--small");
  kinds.setAttribute("role", "radiogroup");
  kinds.setAttribute("aria-label", "Which blades");
  const pick = (x) => {
    k = x;
    kindCards(kinds, k, pick);
  };
  pick(k);
  const name = el("input");
  name.type = "text";
  name.maxLength = S.MAX.name;
  name.placeholder = "The name on them";
  const nl = el("label", "field");
  nl.append(el("span", null, "Blades (optional)"), name);
  const [time, h, m] = hmInputs("Time on them now", 100);
  in_.append(kinds, nl, time);
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    save(S.newBlades(skates, p.id, { kind: k, blades: name.value.trim().slice(0, S.MAX.name), bladeMin: Math.min(S.MAX.bladeMin, num(h, 100) * 60 + num(m, 59)) }));
    d.close();
  }));
  in_.append(acts);
  d.showModal();
}

function hmInputs(legend, maxH) {
  const f = el("fieldset", "sk-hm");
  f.append(el("legend", null, legend));
  const make = (max, word, label) => {
    const l = el("label");
    const i = el("input");
    i.type = "number";
    i.inputMode = "numeric";
    i.min = "0";
    i.max = String(max);
    i.value = "0";
    i.setAttribute("aria-label", label);
    l.append(i, el("span", null, word));
    f.append(l);
    return i;
  };
  return [f, make(maxH, "h", "Hours"), make(59, "m", "Minutes")];
}

/* + Add ice time: the minutes, which skates, and the day (today unless changed). Saved as a session of its own. */
function openIceTime() {
  let id = skates.current || skates.pairs[0]?.id;
  if (!id) return;
  const { d, in_ } = sheet("Add ice time", "Time on the ice that New ice session didn't count. It's added to these blades.");
  pairPicker(in_, id, (v) => (id = v));
  const [f, h, m] = hmInputs("Time on the ice", 10);
  const today = S.dayOf();
  const date = el("input");
  date.type = "date";
  date.min = "2000-01-02";
  date.max = today;
  date.value = today;
  const dl = el("label", "field");
  dl.append(el("span", null, "Which day"), date);
  const msg = el("p", "sk-msg");
  msg.setAttribute("role", "alert");
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Add it", "btn", () => {
    const r = addIceTime({ day: date.value, minutes: num(h, 10) * 60 + num(m, 59), pairId: id });
    if (r.error) return (msg.textContent = r.error);
    d.close();
    draw();
    $("time-msg").textContent = `Added ${S.hm(r.session.minutes)} on ${dayWords(r.session.date)}. It's in Sessions too.`;
  }));
  in_.append(f, dl, msg, acts);
  d.showModal();
}
$("add-time").addEventListener("click", openIceTime);

function confirmSheet(title, sub, yes, onYes) {
  const { d, in_ } = sheet(title, sub);
  const acts = el("div", "sk-row2");
  acts.append(btn("Keep it", "btn btn--plain", () => d.close()), btn(yes, "btn btn--warn", () => {
    onYes();
    d.close();
  }));
  in_.append(acts);
  d.showModal();
}

/* ---------- sharpenings ---------- */

function drawSharpenings() {
  const list = $("sharps");
  const all = [...skates.sharpenings].reverse();
  $("sharps-box").hidden = !skates.pairs.length;
  list.replaceChildren();
  if (!all.length) list.append(el("p", "note sk-none", "None yet. When you get them sharpened, tap I got them sharpened and it's listed here."));
  for (const s of all) {
    const row = el("div", "sk-li");
    const words = el("span");
    const pair = skates.pairs.find((p) => p.id === s.pairId);
    const which = skates.pairs.length > 1 || !pair ? ` · ${pair ? pair.blades || S.KIND_NAMES[pair.kind] : "a pair you removed"}` : "";
    words.append(el("b", null, longDay(s.day)), el("span", null, [`at ${S.hm(s.min)}`, s.shop].filter(Boolean).join(" · ") + which));
    const right = el("span", "sk-li-r", s.hollow ? `${s.hollow}″` : "");
    const x = btn("×", "sk-x", () => confirmSheet("Remove this sharpening?", `${longDay(s.day)}. The time since the one before it counts again.`, "Remove it", () => save(S.removeSharpening(skates, s.id))));
    x.setAttribute("aria-label", `Remove the sharpening on ${longDay(s.day)}`);
    row.append(mark("✦"), words, right, x);
    list.append(row);
  }
  const avg = S.averageAtSharpening(skates);
  $("sharps-avg").textContent = avg ? `Every ${S.hm(avg)} on average. Where and the hollow are optional.` : "";
}

/* ---------- the shelf of boots (page C) ---------- */

function bootPicture(color) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 300 238");
  svg.setAttribute("aria-hidden", "true");
  const [boot, lace] = BOOT_INK[color] || BOOT_INK.white;
  svg.style.setProperty("--boot", boot);
  svg.style.setProperty("--lace", lace);
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#sk-skate");
  svg.append(use);
  return svg;
}

function drawShelf() {
  const { rows, total } = S.bootShelf(skates, sessions);
  $("boots").hidden = !rows.length;
  $("boots-total").textContent = S.hm(total);
  $("new-boots").hidden = !skates.pairs.length;
  $("shelf").replaceChildren(...rows.map((r) => {
    const b = btn("", `sk-pair${r.on ? " sk-pair--now" : ""}`, () => openBoot(r.boot));
    const words = el("span", "sk-pair-words");
    const name = r.boot.name || "Boots";
    const to = r.on ? "today" : monthWords(r.boot.until.day.slice(0, 7));
    const from = monthWords(r.boot.from);
    words.append(el("b", null, r.on ? `${name} · now` : name), el("span", null, from === to ? from : `${from} to ${to}`), counter(r.min));
    b.setAttribute("aria-label", `${name}${r.on ? ", the boots on now" : ""}: ${S.hm(r.min)}. Change their name or colour.`);
    b.append(bootPicture(r.boot.color), words);
    return b;
  }));
}

/* A pair of boots on the shelf: its name and colour. */
function openBoot(boot) {
  let c = boot.color;
  const { d, in_ } = sheet(boot.name || "Boots");
  const name = el("input");
  name.type = "text";
  name.maxLength = S.MAX.name;
  name.value = boot.name;
  name.placeholder = "The name on them";
  const nl = el("label", "field");
  nl.append(el("span", null, "Name"), name);
  const colours = choices("Colour", S.COLORS.map((x) => [x, S.COLOR_NAMES[x]]), c, (x) => (c = x));
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    save(S.editBoot(skates, boot.id, { name: name.value.trim().slice(0, S.MAX.name), color: c }));
    d.close();
  }));
  in_.append(nl, el("p", "sk-q", "Colour"), colours.g, acts);
  d.showModal();
}

$("new-boots").addEventListener("click", () => {
  let c = "white", pairId = skates.current;
  const { d, in_ } = sheet("New boots", "They start at 0, and the pair you had moves down the shelf. Your blades keep their time.");
  if (skates.pairs.length > 1) {
    const lab = el("label", "field");
    const sel = el("select");
    for (const p of skates.pairs) {
      const o = el("option", null, pairName(skates, p));
      o.value = p.id;
      sel.append(o);
    }
    sel.value = pairId;
    sel.addEventListener("change", () => (pairId = sel.value));
    lab.append(el("span", null, "On which blades"), sel);
    in_.append(lab);
  }
  const name = el("input");
  name.type = "text";
  name.maxLength = S.MAX.name;
  name.placeholder = "The name on them";
  const nl = el("label", "field");
  nl.append(el("span", null, "Boots (optional)"), name);
  const colours = choices("Colour", S.COLORS.map((x) => [x, S.COLOR_NAMES[x]]), c, (x) => (c = x));
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    save(S.newBoots(skates, pairId, { id: uid(), name: name.value.trim().slice(0, S.MAX.name), color: c }));
    d.close();
  }));
  in_.append(nl, el("p", "sk-q", "Colour"), colours.g, acts);
  d.showModal();
});

/* ---------- boot work and notes on fit (the skate bench's last two parts) ---------- */

/* "December 5", with the year when it isn't this one. */
const dayWords = (day) => (day.slice(0, 4) === S.dayOf().slice(0, 4) ? longDay(day) : new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }));

/* Which skates a piece of boot work or a note is on, when it isn't plain: a pair you removed, boots now on the shelf,
   or the pair's name when there are several. */
function onWhich(x) {
  const pair = skates.pairs.find((p) => p.id === x.pairId);
  if (!pair) return "a pair you removed";
  const now = S.bootsOn(skates, pair.id);
  if (x.bootId && now && x.bootId !== now.id) {
    const was = skates.boots.find((b) => b.id === x.bootId);
    return was?.name ? `${was.name}, on the shelf` : "boots now on the shelf";
  }
  return skates.pairs.length > 1 ? pairName(skates, pair) : "";
}

/* Which skates, in a sheet, when there are several. */
function pairPicker(in_, value, onPick) {
  if (skates.pairs.length < 2) return;
  const lab = el("label", "field");
  const sel = el("select");
  for (const p of skates.pairs) {
    const o = el("option", null, pairName(skates, p));
    o.value = p.id;
    sel.append(o);
  }
  sel.value = value;
  sel.addEventListener("change", () => onPick(sel.value));
  lab.append(el("span", null, "Which skates"), sel);
  in_.append(lab);
}

function drawWork() {
  const list = $("work");
  const all = S.workNewest(skates);
  $("work-box").hidden = !skates.pairs.length;
  list.replaceChildren();
  if (!all.length) list.append(el("p", "note sk-none", "None yet. When your boots are heat-moulded or punched out, add it here with the day."));
  for (const w of all) {
    const row = el("div", "sk-li");
    const words = el("span");
    const what = [S.WORK_NAMES[w.kind], S.SIDE_NAMES[w.side].toLowerCase(), w.who, onWhich(w)].filter(Boolean).join(" · ");
    words.append(el("b", null, dayWords(w.day)), el("span", null, what));
    const x = btn("×", "sk-x", () => confirmSheet("Remove this?", `${S.WORK_NAMES[w.kind]}, ${dayWords(w.day)}.`, "Remove it", () => save(S.removeWork(skates, w.id))));
    x.setAttribute("aria-label", `Remove ${S.WORK_NAMES[w.kind].toLowerCase()} on ${dayWords(w.day)}`);
    row.append(mark(w.kind === "heat" ? "≋" : "◎"), words, el("span", "sk-li-r"), x);
    list.append(row);
  }
}

/* Heat-moulded or punched out: what, which boot, the day (today, or earlier), and who did it (optional). */
function openWork() {
  let id = skates.current || skates.pairs[0]?.id, kind = "heat", side = "both";
  if (!id) return;
  const { d, in_ } = sheet("Heat-moulded or punched out", "For the boots on your skates now.");
  pairPicker(in_, id, (v) => (id = v));
  const kinds = choices("What was done", S.WORK_KINDS.map((k) => [k, S.WORK_NAMES[k]]), kind, (k) => (kind = k));
  const sides = choices("Which boot", S.SIDES.map((x) => [x, S.SIDE_NAMES[x]]), side, (x) => (side = x));
  const today = S.dayOf();
  const date = el("input");
  date.type = "date";
  date.min = "2000-01-02";
  date.max = today;
  date.value = today;
  const dl = el("label", "field");
  dl.append(el("span", null, "When"), date);
  /* Who did it: typed, or one of the shops already typed here (sharpenings and boot work), newest first. */
  const who = el("input");
  who.type = "text";
  who.maxLength = S.MAX.shop;
  who.autocomplete = "off";
  who.placeholder = "The shop or fitter (optional)";
  const known = el("datalist");
  known.id = "sk-who-list";
  const names = [...new Set([...skates.work.slice().sort((a, b) => (a.at < b.at ? 1 : -1)).map((w) => w.who), ...[...skates.sharpenings].reverse().map((s) => s.shop)].filter(Boolean))].slice(0, 12);
  for (const n of names) {
    const o = el("option");
    o.value = n;
    known.append(o);
  }
  who.setAttribute("list", known.id);
  const wl = el("label", "field");
  wl.append(el("span", null, "Who did it"), who, known);
  const msg = el("p", "sk-msg");
  msg.setAttribute("role", "alert");
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || date.value > today || date.value < "2000-01-02") return (msg.textContent = "Pick a day up to today.");
    if (!S.workRoom(skates, id)) return (msg.textContent = `There's room for ${S.MAX.workPerPair} on a pair. Remove an old one to add this.`);
    const next = S.addWork(skates, id, { id: uid(), kind, side, day: date.value, who: who.value });
    if (next === skates) return (msg.textContent = "This couldn't be kept.");
    save(next);
    d.close();
  }));
  in_.append(el("p", "sk-q", "What was done"), kinds.g, el("p", "sk-q", "Which boot"), sides.g, dl, wl, msg, acts);
  d.showModal();
}

function drawNotes() {
  const list = $("notes");
  const all = S.notesNewest(skates);
  $("notes-box").hidden = !skates.pairs.length;
  list.replaceChildren();
  if (!all.length) list.append(el("p", "note sk-none", "None yet. Where they rub, pinch or lift, and what helped: a line or two to remember."));
  for (const n of all) {
    const row = el("div", "sk-li");
    const open = btn("", "sk-li-btn", () => openNote(n));
    const which = onWhich(n);
    /* Always the words as typed, as text. */
    open.append(el("b", null, dayWords(n.day)), el("span", "sk-note-words", n.text));
    if (which) open.append(el("span", null, which));
    open.setAttribute("aria-label", `Note from ${dayWords(n.day)}: ${n.text}. Change it.`);
    const x = btn("×", "sk-x", () => confirmSheet("Delete this note?", `From ${dayWords(n.day)}. It can't be brought back.`, "Delete it", () => save(S.removeNote(skates, n.id))));
    x.setAttribute("aria-label", `Delete the note from ${dayWords(n.day)}`);
    row.append(mark("✎"), open, el("span", "sk-li-r"), x);
    list.append(row);
  }
}

/* A note on fit: new for a pair, or one already written to change. Up to 280 characters, on one line. */
function openNote(note = null) {
  let id = note ? note.pairId : skates.current || skates.pairs[0]?.id;
  if (!id) return;
  const { d, in_ } = sheet(note ? "Change this note" : "A note on fit", note ? `From ${dayWords(note.day)}.` : "Only you see it.");
  if (!note) pairPicker(in_, id, (v) => (id = v));
  const box = el("textarea", "lognote sk-note-box");
  box.maxLength = S.MAX.note;
  box.rows = 4;
  box.placeholder = "Where they rub, pinch or lift, and what helped";
  box.setAttribute("aria-label", "Your note");
  if (note) box.value = note.text;
  const count = el("p", "sk-count");
  const paint = () => (count.textContent = `${Array.from(box.value).length} / ${S.MAX.note}`);
  box.addEventListener("input", paint);
  paint();
  const msg = el("p", "sk-msg");
  msg.setAttribute("role", "alert");
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    if (!S.shortText(box.value, S.MAX.note)) return (msg.textContent = "Write a few words first.");
    if (!note && !S.noteRoom(skates, id)) return (msg.textContent = `There's room for ${S.MAX.notesPerPair} notes on a pair. Delete an old one to add this.`);
    const next = note ? S.editNote(skates, note.id, box.value) : S.addNote(skates, id, { id: uid(), text: box.value });
    if (next === skates) return (msg.textContent = "This note couldn't be kept.");
    save(next);
    d.close();
  }));
  in_.append(box, count, msg, acts);
  d.showModal();
}

$("add-work").addEventListener("click", openWork);
$("add-note").addEventListener("click", () => openNote());

/* ---------- the page ---------- */

function draw() {
  skates = readSkates();
  sessions = readLog().sessions;
  const any = skates.pairs.length > 0;
  const setup = !any || location.hash === "#setup";
  $("setup").hidden = !setup;
  if (setup) setupForm();
  $("pairs").hidden = !any;
  $("more").hidden = !any || setup;
  $("time-box").hidden = !any || setup;
  $("sk-sub").textContent = any ? "The time on your blades and boots, counted from your ice sessions." : "Count the time on your blades, and know when to sharpen.";
  const order = [...skates.pairs].sort((a, b) => (a.id === skates.current ? -1 : b.id === skates.current ? 1 : 0));
  $("pairs").replaceChildren(...order.map(pairCard));
  drawSharpenings();
  drawShelf();
  drawWork();
  drawNotes();
}

draw();
if (location.hash === "#sharpened" && skates.pairs.length) {
  history.replaceState(null, "", location.pathname);
  openSharpen(skates.current);
} else if (location.hash === "#boots") $("boots").scrollIntoView({ block: "start" });
addEventListener("hashchange", draw);
/* Changed in another tab, or brought down from the account: the page follows. */
addEventListener("storage", (e) => {
  if (e.key === null || /^skatelodge\.(skates|practice)\.v1$/.test(e.key)) draw();
});
import("./account/auto.js").then((m) => m.autoSync({ onChanged: draw })).catch(() => {});
