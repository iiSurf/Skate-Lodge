/* Any emoji as a reaction (the owner, 2026-12-26): the 7th button after the six. On a phone it opens the phone's own keyboard, which
   holds every emoji there is; a page can't turn that keyboard to its emoji by itself, so the sheet says which key does. On a
   computer they are all laid out to pick from. The database checks it is one emoji and nothing else (0095). */
import { el, button } from "./el.js";

const TONE = "\u{1F3FB}-\u{1F3FF}", SIGN = `\\p{Extended_Pictographic}(?:\\uFE0F|[${TONE}])?`;
const ONE = new RegExp(`\\p{Regional_Indicator}{2}|[0-9#*]\\uFE0F?\\u20E3|\\u{1F3F4}[\\u{E0061}-\\u{E007A}]+\\u{E007F}|${SIGN}(?:\\u200D${SIGN})*`, "u");
/* The first emoji in what was typed, whole, or "". */
export const firstEmoji = (text) => ONE.exec(String(text ?? ""))?.[0] || "";

/* The database keeps an emoji without U+FE0F, so one picture is one reaction. Put back to draw it: without it some phones draw ☀ as a black sign. */
export const drawn = (e) => String(e).replaceAll("\uFE0F", "").replace(new RegExp(`(?!\\p{Emoji_Presentation})\\p{Emoji}(?![${TONE}])`, "gu"), "$&\uFE0F");

/* The groups a phone's keyboard has, by where they sit in Unicode. What fits none of them is under Things. */
const GROUPS = [
  ["Smileys", [[0x1f600, 0x1f644], [0x1f910, 0x1f917], [0x1f920, 0x1f925], [0x1f927, 0x1f92f], [0x1f970, 0x1f976], [0x1f978, 0x1f97a], [0x1f9d0], [0x1fae0, 0x1faea], [0x1f479, 0x1f47b], [0x1f47d, 0x1f480], [0x1f4a9]]],
  ["Hearts", [[0x2763, 0x2764], [0x1f48b], [0x1f48c], [0x1f493, 0x1f49f], [0x1f90d, 0x1f90e], [0x1f5a4], [0x1f9e1], [0x1fa75, 0x1fa77], [0x1f4a2, 0x1f4a6], [0x1f4ab, 0x1f4af]]],
  ["Hands and people", [[0x261d], [0x270a, 0x270d], [0x1f440, 0x1f450], [0x1f464, 0x1f478], [0x1f47c], [0x1f481, 0x1f483], [0x1f485, 0x1f487], [0x1f4aa], [0x1f574, 0x1f575], [0x1f57a], [0x1f590], [0x1f596], [0x1f645, 0x1f647], [0x1f64b, 0x1f64f], [0x1f90c], [0x1f90f], [0x1f918, 0x1f91f], [0x1f926], [0x1f930, 0x1f937], [0x1f977], [0x1f9b4, 0x1f9b9], [0x1f9bb], [0x1f9cd, 0x1f9cf], [0x1f9d1, 0x1f9df], [0x1fac0, 0x1fac8], [0x1faf0, 0x1faf8]]],
  ["Skating and sports", [[0x26f7, 0x26f9], [0x26bd, 0x26be], [0x1f380, 0x1f393], [0x1f396, 0x1f397], [0x1f399, 0x1f39b], [0x1f39e, 0x1f3d3], [0x1f6f7], [0x1f938, 0x1f945], [0x1f947, 0x1f94f], [0x1fa70], [0x1fa80, 0x1fa81], [0x1fa84, 0x1fa87], [0x1faa9]]],
  ["Animals and nature", [[0x2600, 0x2604], [0x2614], [0x2618], [0x26a1], [0x26c4, 0x26c5], [0x26c8], [0x2744], [0x2b50], [0x1f300, 0x1f321], [0x1f324, 0x1f32c], [0x1f330, 0x1f344], [0x1f400, 0x1f43f], [0x1f490], [0x1f525], [0x1f980, 0x1f9ae], [0x1fab0, 0x1fabf], [0x1face, 0x1facf]]],
  ["Food", [[0x2615], [0x1f32d, 0x1f32f], [0x1f345, 0x1f37f], [0x1f950, 0x1f96f], [0x1f9c0, 0x1f9cb], [0x1fad0, 0x1fadc], [0x1f382]]],
  ["Travel", [[0x2693], [0x2708], [0x26ea], [0x26f0, 0x26f5], [0x26fa], [0x26fd], [0x1f3d4, 0x1f3f0], [0x1f5fa, 0x1f5ff], [0x1f680, 0x1f6fc]]],
];
let all = null;
export function allEmoji() {
  if (all) return all;
  const shows = /^\p{Emoji_Presentation}$/u, is = /^\p{Emoji}$/u, tone = new RegExp(`^[${TONE}]$`, "u"), flagLetter = /^\p{Regional_Indicator}$/u, used = new Set();
  const take = (from, to = from) => {
    const out = [];
    for (let c = from; c <= to; c++) {
      const s = String.fromCodePoint(c);
      if (used.has(c) || c === 0x1f595 || !is.test(s) || tone.test(s) || flagLetter.test(s)) continue; // the middle finger is refused by the database
      used.add(c);
      out.push(shows.test(s) ? s : `${s}\uFE0F`);
    }
    return out;
  };
  all = GROUPS.map(([name, ranges]) => [name, ranges.flatMap((r) => take(...r))]);
  all.push(["Things and signs", [...take(0x203c, 0x3299), ...take(0x1f000, 0x1faff)]]);
  let flags = [];
  try {
    const known = new RegExp("^\\p{RGI_Emoji_Flag_Sequence}$", "v"), letters = Array.from({ length: 26 }, (_, i) => String.fromCodePoint(0x1f1e6 + i));
    flags = letters.flatMap((a) => letters.map((b) => a + b)).filter((f) => known.test(f));
  } catch {} // an older browser: no flags here, the box above still takes one
  if (flags.length) all.push(["Flags", flags]);
  return all;
}

/* Fills a sheet's box. done(emoji) once one is picked. Called right inside the tap, or an iPhone keeps its keyboard down. */
export function pickAny(box, { back, done }) {
  const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const field = el("input", "ms-emoji"), HOW = mouse ? "Pick one, or type it here." : "Tap the smiley key on your keyboard, then pick one.", note = el("p", "note", HOW);
  field.type = "text";
  field.autocomplete = "off";
  field.spellcheck = false;
  field.setAttribute("autocorrect", "off");
  field.setAttribute("autocapitalize", "off");
  field.setAttribute("aria-label", "Your emoji");
  field.placeholder = "🙂";
  note.setAttribute("role", "status");
  let over = false;
  const pick = (e) => {
    if (over) return;
    over = true;
    done(e);
  };
  field.addEventListener("input", () => {
    const e = firstEmoji(field.value);
    if (e) return pick(e);
    if (!field.value.trim()) return;
    field.value = "";
    note.textContent = mouse ? "Only an emoji goes here." : "Only an emoji goes here. Tap the smiley key on your keyboard.";
  });
  const top = el("div", "ms-emoji-top");
  top.append(button("Back", "btn btn--plain btn--small", back), el("h2", "ms-more", "Any emoji"));
  const line = el("div", "ms-emoji-line");
  line.append(field, note);
  box.replaceChildren(el("div", "bell-grab"), top, line);
  if (mouse) {
    const grid = el("div", "ms-emojis");
    for (const [name, list] of allEmoji()) {
      const g = el("div", "ms-emojis-g");
      g.setAttribute("role", "group");
      g.setAttribute("aria-label", name);
      for (const e of list) {
        const b = el("button", null, e);
        b.type = "button";
        g.append(b);
      }
      grid.append(el("h3", null, name), g);
    }
    grid.addEventListener("click", (e) => e.target.matches("button") && pick(e.target.textContent));
    box.append(grid);
  }
  field.focus();
}
