/* My skates (the owner, 2026-12-09; the look is design/new-look-more-gear.jpg, the owner's yes 2026-12-24): the time on the
   blades you skate in as the page's one big number, the blade itself on the ice under it, one button, and a row for each
   part: sharpenings, boot work, notes on fit and your boots. On a phone each opens on its own; a computer shows them all. All of it is the skater's own, kept on this phone and in their account if they
   have one; the time is counted from their ice sessions (model.js). Built with DOM calls, never HTML strings.

   Boot work (heat-molded or punched out) and notes on fit complete the skate bench (ROADMAP; 0037).

   /skates#setup opens set up, #sharpened opens I got them sharpened for the pair you skate in; #sharpenings, #bootwork,
   #fit and #myboots open those parts. */

import * as S from "./skates/model.js";
import { readSkates, writeSkates, readLog, addIceTime } from "./skates/store.js";
import { bladePicture } from "./skates/blade.js";
import { el, btn, link, counter, longDay, sheet, choices, kindCards, BOOT_INK } from "./skates/ui.js";
import { clearOnChange } from "./formmsg.js";
import { icon } from "./frame/icons.js";
import { isWide, WIDE } from "./frame/side.js";
import { onNewDay } from "./util.js";

const $ = (id) => document.getElementById(id);
for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));
/* A day as it stands at the start of a row: its month, and its number under it. */
const dateMark = (day) => {
  const m = el("span", "lk-date"), at = new Date(`${day}T12:00:00`);
  m.append(el("small", null, at.toLocaleDateString("en-US", { month: "short" })), String(at.getDate()));
  m.setAttribute("aria-hidden", "true"); // the row's words say it
  return m;
};
/* When another part opens, the focus goes to its name, so VoiceOver doesn't start again from the top. */
const focusHeading = (id) => {
  const h = $(id);
  if (!h) return;
  h.focus({ preventScroll: true });
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const num = (input, max) => Math.max(0, Math.min(max, Math.round(Number(input.value)) || 0));
const pairName = (skates, p) => {
  const boots = S.bootsOn(skates, p.id)?.name;
  return [p.blades || `${S.KIND_NAMES[p.kind]} blades`, boots].filter(Boolean).join(" · ");
};
/* "Glacier Pro blades", or "Classic blades" when they have no name; never "blades blades". */
const bladeWords = (p) => (p.blades ? (/\bblades?$/i.test(p.blades) ? p.blades : `${p.blades} blades`) : `${S.KIND_NAMES[p.kind]} blades`);
const monthWords = (ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

let skates = readSkates();
let sessions = readLog().sessions;
/* Your skates as kept now. Every change is made to these, not to the copy drawn: another tab, or Home, may have changed
   them since (sweep 3, 2026-12-23). */
function latest() {
  skates = readSkates();
  sessions = readLog().sessions;
  return skates;
}
function save(next) {
  if (!writeSkates(next)) {
    alertBox("This browser isn't saving anything. Are you in a private window?");
    return false;
  }
  skates = readSkates();
  draw();
  return true;
}
function alertBox(text) {
  const { d, in_ } = sheet("That wasn't saved", text);
  in_.append(btn("OK", "btn", () => d.close()));
  d.showModal();
}

/* ---------- Set up your skates (draft 11 and page A) ---------- */

let kind = "classic", color = "white", limit = 25;

function setupForm() {
  const first = !skates.pairs.length;
  if (!(limit > 0)) limit = 25;
  $("su-cancel").hidden = first;
  const pickKind = (k) => {
    kind = k;
    kindCards($("kinds"), kind, pickKind);
  };
  pickKind(kind);
  const colours = choices("Boot color", S.COLORS.map((c) => [c, S.COLOR_NAMES[c]]), color, (c) => (color = c));
  colours.g.id = "su-colors";
  colours.g.removeAttribute("aria-label");
  colours.g.setAttribute("aria-labelledby", "color-l");
  $("su-colors").replaceWith(colours.g);
  limitChips($("su-limits"), limit, (h) => (limit = h), "limit-l");
}

/* Sharpen every: 20, 25, 30 or 35 hours, or another number from 10 to 60. A number outside that is NaN, and Save says so:
   typing 100 used to keep the 10 passed on the way (2026-12-26). */
const LIMIT_SAYS = "Sharpen every 10 to 60 hours.";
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
  const typed = () => {
    const h = Math.round(Number(other.value));
    onPick(h >= 10 && h <= 60 ? h : NaN);
  };
  other.addEventListener("input", typed);
  const c = choices("Sharpen every", [...S.LIMIT_HOURS.map((h) => [h, `${h} h`]), ["other", "Other"]], known ? value : "other", (v) => {
    other.hidden = v !== "other";
    if (v !== "other") return onPick(v);
    typed();
    other.focus();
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
  latest();
  if (skates.pairs.length >= S.MAX.pairs) return ($("su-msg").textContent = `You can keep ${S.MAX.pairs} pairs at most.`);
  if (!(limit > 0)) return ($("su-msg").textContent = LIMIT_SAYS);
  const id = uid();
  const next = S.addPair(skates, {
    id, bootId: uid(), kind,
    blades: $("su-blades").value.trim().slice(0, S.MAX.name), boots: $("su-boots").value.trim().slice(0, S.MAX.name), color,
    bladeMin: Math.min(S.MAX.bladeMin, num($("su-bh"), 100) * 60 + num($("su-bm"), 59)),
    bootMin: Math.min(S.MAX.bootMin, num($("su-oh"), 5000) * 60 + num($("su-om"), 59)),
    limitHours: limit,
  });
  if (!next.pairs.some((p) => p.id === id)) return ($("su-msg").textContent = "These skates couldn't be saved.");
  $("setup").reset();
  $("su-msg").textContent = "";
  if (location.hash) history.replaceState(null, "", location.pathname);
  save(next);
  scrollTo({ top: 0 });
});
$("su-cancel").addEventListener("click", home);
$("add-pair").addEventListener("click", () => {
  location.hash = "setup";
});

/* ---------- the pair you skate in, on the ice at the top, and the others ---------- */

/* Each part's name in the address, none of them an id on the page, so a browser doesn't scroll to it by itself. */
const HERO = { sharpenings: "Sharpenings", bootwork: "Boot work", fit: "Notes on fit", myboots: "My boots" };
let heroIs = "";
/* The number, the gold line, "of 20 hours", how sharp they are, and the blade. */
function drawHero(p) {
  const v = S.pairView(skates, p, sessions), due = v.state === "due", { h, m } = S.hmParts(v.min);
  const is = JSON.stringify([bladeWords(p), p.kind, p.limitMin, v.min, v.pct, v.state]);
  if (heroIs === is) return; // so a look at the account doesn't play the blade's fill again
  heroIs = is;
  const n = el("p", "skt-n"), bar = el("span", "skt-bar"), row = el("div", "skt-of");
  n.append(String(h), el("small", null, "h"), String(m), el("small", null, "m"));
  n.setAttribute("role", "img");
  n.setAttribute("aria-label", `${S.hm(v.min)} on ${bladeWords(p)}`);
  bar.style.setProperty("--p", `${Math.min(100, v.pct)}%`);
  bar.dataset.s = v.state;
  bar.setAttribute("aria-hidden", "true");
  const tag = el("span", "skt-tag", S.STATE_WORDS[v.state]);
  tag.dataset.s = v.state;
  row.append(el("span", null, due && v.over ? `${S.hm(v.over)} over ${Math.round(p.limitMin / 60)} hours` : `of ${Math.round(p.limitMin / 60)} hours`), tag);
  const words = el("div", "skt-words");
  words.append(n, bar, row);
  $("sk-hero").replaceChildren(words, bladePicture(p.kind, due ? 100 : v.pct, { due }));
}
function drawDo(p) {
  const due = S.pairView(skates, p, sessions).state === "due", b = btn("", "btn", () => openSharpen(p.id)), t = btn("", "btn btn--card skt-wide", openIceTime);
  b.append(icon("spark"), "I got them sharpened");
  t.append(icon("plus"), "Add ice time");
  $("sk-do").replaceChildren(b, ...(due ? [link("Find a skate shop", "btn btn--warn sk-wide", "/shops")] : []), t);
}
/* Another pair of yours: its name opens it to change, and one tap makes it the pair you skate in. */
function pairRow(p) {
  const v = S.pairView(skates, p, sessions), row = el("div", "lk-ln"), open = btn("", "lk-words skt-open", () => openChange(p)), pic = el("img", "skt-mini");
  pic.src = `/img/blades/${p.kind}-side.webp`;
  pic.alt = "";
  open.append(el("b", null, p.blades || S.bootsOn(skates, p.id)?.name || S.KIND_NAMES[p.kind]), el("small", null, `${S.hm(v.min)} · ${S.STATE_WORDS[v.state]}`));
  row.append(pic, open, btn("I skate in these", "lk-pill lk-pill--soft", () => save(S.setCurrent(latest(), p.id))));
  return row;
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
    save(S.sharpen(latest(), id, { id: uid(), min: minNow(id), shop: where.value.trim().slice(0, S.MAX.shop), hollow: hollow.value }));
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
  const msg = el("p", "sk-msg");
  msg.setAttribute("role", "alert");
  limitChips(holder, lim, (h) => ((lim = h), (msg.textContent = "")), "ch-limit-l");
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    if (!(lim > 0)) return (msg.textContent = LIMIT_SAYS);
    latest();
    const now = skates.pairs.find((x) => x.id === p.id);
    save(S.editPair(skates, p.id, { kind: k, blades: name.value.trim().slice(0, S.MAX.name), limitMin: Math.max(10, Math.min(60, lim)) * 60 }, now ? S.bladeMinutes(skates, now, sessions) : null));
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
      confirmSheet("Remove this pair?", "Its boots stay on your shelf and its sharpenings stay in the list. Sessions you skated in them keep their minutes.", "Remove it", () => save(S.removePair(latest(), p.id)));
    }),
  );
  in_.append(msg, acts, more);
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
    save(S.newBlades(latest(), p.id, { kind: k, blades: name.value.trim().slice(0, S.MAX.name), bladeMin: Math.min(S.MAX.bladeMin, num(h, 100) * 60 + num(m, 59)) }));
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
  const { d, in_ } = sheet("Add ice time", "Time on the ice you didn't track with New ice session. It's added to these blades.");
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
    /* A day before these blades' count started is kept, and isn't blade time. */
    const now = readSkates(), pair = now.pairs.find((p) => p.id === id), cut = pair && S.bladeCut(now, pair);
    $("time-msg").textContent = `Added ${S.hm(r.session.minutes)} on ${dayWords(r.session.date)}. ${!cut || S.after(r.session, cut) ? "It's in Sessions too."
      : `That was before ${cut.sharpened ? "the last sharpening" : "you set these up"}, so the blades stay the same.`}`;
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

const yearOf = (day) => (day.slice(0, 4) === S.dayOf().slice(0, 4) ? "" : day.slice(0, 4));
const gone = (label, run) => {
  const x = btn("×", "sk-x", run);
  x.setAttribute("aria-label", label);
  return x;
};
/* A part with nothing in it yet: its own small object and one short line. */
function noneYet(what, words) {
  const box = el("div", "sk-none"), pic = el("span", "jelly");
  pic.dataset.c = pic.dataset.pic = what;
  pic.setAttribute("aria-hidden", "true");
  box.append(pic, el("p", "note", words));
  return box;
}
function drawSharpenings() {
  const list = $("sharps");
  const all = [...skates.sharpenings].reverse();
  $("sharps-box").hidden = !skates.pairs.length;
  list.replaceChildren();
  if (!all.length) list.append(noneYet("skates", "None yet. Your next one shows here."));
  for (const s of all) {
    const row = el("div", "lk-ln"), words = el("span", "lk-words");
    const pair = skates.pairs.find((p) => p.id === s.pairId);
    const which = skates.pairs.length > 1 || !pair ? (pair ? pair.blades || S.KIND_NAMES[pair.kind] : "a pair you removed") : "";
    words.append(el("span", "sr", `${dayWords(s.day)}: `), el("b", null, s.shop || `After ${S.hm(s.min)}`), el("small", null, [s.shop && `After ${S.hm(s.min)}`, which, yearOf(s.day)].filter(Boolean).join(" · ")));
    row.append(dateMark(s.day), words, el("span", "lk-end is-mute", s.hollow ? `${s.hollow}″` : ""), gone(`Remove the sharpening on ${dayWords(s.day)}`, () => confirmSheet("Remove this sharpening?", `${dayWords(s.day)}. The time since the sharpening before it counts again.`, "Remove it", () => save(S.removeSharpening(latest(), s.id)))));
    list.append(row);
  }
  const avg = S.averageAtSharpening(skates);
  $("sharps-avg").textContent = avg ? `Every ${S.hm(avg)}` : "";
  $("row-sharps").textContent = all.length ? `${all.length}, last on ${dayWords(all[0].day)}` : "None yet";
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
  $("boots").hidden = !rows.length && !skates.pairs.length;
  $("boots-total").textContent = rows.length ? `${S.hm(total)} in skates` : "";
  $("row-boots").textContent = rows.length ? `${rows.length === 1 ? "1 pair" : `${rows.length} pairs`}, ${S.hm(total)}` : "None yet";
  $("new-boots").hidden = !skates.pairs.length;
  if (!rows.length) return $("shelf").replaceChildren(noneYet("skates", "None yet. Add the boots you skate in."));
  $("shelf").replaceChildren(...rows.map((r) => {
    const b = btn("", `sk-pair${r.on ? " sk-pair--now" : ""}`, () => openBoot(r.boot));
    const words = el("span", "sk-pair-words");
    const name = r.boot.name || "Boots";
    const to = r.on ? "today" : monthWords(r.boot.until.day.slice(0, 7));
    const from = monthWords(r.boot.from);
    words.append(el("b", null, r.on ? `${name} · now` : name), el("span", null, from === to ? from : `${from} to ${to}`), counter(r.min));
    b.setAttribute("aria-label", `${name}${r.on ? ", the boots on now" : ""}: ${S.hm(r.min)}. Change their name or color.`);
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
  const colours = choices("Color", S.COLORS.map((x) => [x, S.COLOR_NAMES[x]]), c, (x) => (c = x));
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    save(S.editBoot(latest(), boot.id, { name: name.value.trim().slice(0, S.MAX.name), color: c }));
    d.close();
  }));
  in_.append(nl, el("p", "sk-q", "Color"), colours.g, acts);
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
    lab.append(el("span", null, "Which blades are they on?"), sel);
    in_.append(lab);
  }
  const name = el("input");
  name.type = "text";
  name.maxLength = S.MAX.name;
  name.placeholder = "The name on them";
  const nl = el("label", "field");
  nl.append(el("span", null, "Boots (optional)"), name);
  const colours = choices("Color", S.COLORS.map((x) => [x, S.COLOR_NAMES[x]]), c, (x) => (c = x));
  const acts = el("div", "sk-row2");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    save(S.newBoots(latest(), pairId, { id: uid(), name: name.value.trim().slice(0, S.MAX.name), color: c }));
    d.close();
  }));
  in_.append(nl, el("p", "sk-q", "Color"), colours.g, acts);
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
  if (!all.length) list.append(noneYet("skates", "None yet. Add when your boots are heat molded or punched out."));
  for (const w of all) {
    const row = el("div", "lk-ln"), words = el("span", "lk-words");
    words.append(el("span", "sr", `${dayWords(w.day)}: `), el("b", null, S.WORK_NAMES[w.kind]), el("small", null, [S.SIDE_NAMES[w.side], w.who, onWhich(w), yearOf(w.day)].filter(Boolean).join(" · ")));
    row.append(dateMark(w.day), words, gone(`Remove ${S.WORK_NAMES[w.kind].toLowerCase()} on ${dayWords(w.day)}`, () => confirmSheet("Remove this?", `${S.WORK_NAMES[w.kind]}, ${dayWords(w.day)}.`, "Remove it", () => save(S.removeWork(latest(), w.id)))));
    list.append(row);
  }
  const last = all[0];
  $("row-work").textContent = last ? `${S.WORK_NAMES[last.kind]} in ${new Date(`${last.day}T12:00:00`).toLocaleDateString("en-US", { month: "long", ...(last.day.slice(0, 4) === S.dayOf().slice(0, 4) ? {} : { year: "numeric" }) })}` : "None yet";
}

/* Heat-molded or punched out: what, which boot, the day (today, or earlier), and who did it (optional). */
function openWork() {
  let id = skates.current || skates.pairs[0]?.id, kind = "heat", side = "both";
  if (!id) return;
  const { d, in_ } = sheet("Boot work", "On the boots you skate in now.");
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || date.value > today || date.value < "2000-01-02") return (msg.textContent = "Pick today or an earlier day.");
    if (!S.workRoom(latest(), id)) return (msg.textContent = `You can keep ${S.MAX.workPerPair} for each pair. Remove an old one to add this.`);
    const next = S.addWork(skates, id, { id: uid(), kind, side, day: date.value, who: who.value });
    if (next === skates) return (msg.textContent = "This couldn't be saved.");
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
  if (!all.length) list.append(noneYet("journal", "None yet. Add where they rub, pinch or lift."));
  for (const n of all) {
    const row = el("div", "lk-ln"), open = btn("", "sk-li-btn", () => openNote(n)), which = onWhich(n);
    /* Always the words as typed, as text. */
    open.append(el("span", "sk-note-words", n.text), el("span", null, [which, yearOf(n.day)].filter(Boolean).join(" · ")));
    open.setAttribute("aria-label", `Note from ${dayWords(n.day)}: ${n.text}. Change it.`);
    row.append(dateMark(n.day), open, gone(`Delete the note from ${dayWords(n.day)}`, () => confirmSheet("Delete this note?", `From ${dayWords(n.day)}. It can't be brought back.`, "Delete it", () => save(S.removeNote(latest(), n.id)))));
    list.append(row);
  }
  $("row-notes").textContent = all[0]?.text || "None yet";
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
    if (!note && !S.noteRoom(latest(), id)) return (msg.textContent = `You can keep ${S.MAX.notesPerPair} notes for each pair. Delete an old one to add this.`);
    const next = note ? S.editNote(latest(), note.id, box.value) : S.addNote(skates, id, { id: uid(), text: box.value });
    if (next === skates) return (msg.textContent = "This note couldn't be saved.");
    save(next);
    d.close();
  }));
  in_.append(box, count, msg, acts);
  d.showModal();
}

$("add-work").addEventListener("click", openWork);
$("add-note").addEventListener("click", () => openNote());

/* ---------- the page ---------- */

/* What shows: "home", "setup", or one part of it by its name in the address. A computer has room for every part at once. */
let view = "", opened = false;
function where() {
  if (!skates.pairs.length || location.hash === "#setup") return "setup";
  const at = location.hash.slice(1);
  return HERO[at] && !isWide() ? at : "home";
}
function draw() {
  latest();
  const any = skates.pairs.length > 0, to = where(), moved = view && to !== view, p = S.currentPair(skates) || skates.pairs[0];
  view = to;
  document.body.dataset.view = to;
  $("sk-title").textContent = to === "home" ? "My skates" : to === "setup" ? (any ? "Another pair" : "Set up your skates") : HERO[to];
  $("sk-back").hidden = to === "home" || !any;
  $("sk-top").classList.toggle("rk-band", to !== "home");
  $("sk-top").classList.toggle("rk-std", to === "home");
  $("setup").hidden = to !== "setup";
  if (to === "setup") setupForm();
  $("sk-hero").hidden = to !== "home";
  for (const id of ["sk-do", "sk-rows", "more"]) $(id).hidden = to !== "home";
  if (any) {
    drawHero(p);
    drawDo(p);
    $("pairs").replaceChildren(...skates.pairs.filter((x) => x.id !== p.id).map(pairRow));
    $("row-change").textContent = [pairName(skates, p), `every ${Math.round(p.limitMin / 60)} hours`].join(", ");
  }
  drawSharpenings();
  drawShelf();
  drawWork();
  drawNotes();
  if (!moved) return;
  $("time-msg").textContent = "";
  scrollTo({ top: 0 });
  focusHeading("sk-title");
}
$("sk-change").addEventListener("click", () => openChange(S.currentPair(skates) || skates.pairs[0]));
/* Back to the page: a step back when a tap here opened this part, so the phone's own Back doesn't open it again. */
function home() {
  if (opened) return history.back();
  history.replaceState(null, "", location.pathname);
  draw();
}
$("sk-back").addEventListener("click", (e) => {
  e.preventDefault();
  home();
});

draw();
if (location.hash === "#sharpened" && skates.pairs.length) {
  history.replaceState(null, "", location.pathname);
  openSharpen(S.currentPair(skates)?.id || skates.pairs[0].id);
}
addEventListener("hashchange", () => {
  opened = Boolean(location.hash);
  draw();
});
matchMedia(WIDE).addEventListener?.("change", draw);
/* Changed in another tab, or brought down from the account: the page follows. */
addEventListener("storage", (e) => {
  if (e.key === null || /^skatelodge\.(skates|practice)\.v1$/.test(e.key)) draw();
});
/* Back can show the page as it was left, and not every browser says what changed in between (sweep 3, 2026-12-23). What
   is typed in the form or an open sheet stays. */
addEventListener("pageshow", (e) => e.persisted && draw());
/* Days in another year are written with it, so the page left open over New Year is drawn again. */
onNewDay(() => draw());
import("./account/auto.js").then((m) => m.autoSync({ onChanged: draw })).catch(() => {});
