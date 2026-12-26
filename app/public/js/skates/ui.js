/* Small pieces Home and My skates both draw with: elements, buttons, the big hours-and-minutes counter, and a sheet that
   rises from the bottom. DOM calls only, never HTML strings. */

import { hm, hmParts, KINDS, KIND_NAMES, KIND_WORDS } from "./model.js";

export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
export const btn = (text, cls, onClick) => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
};
export const link = (text, cls, href) => {
  const a = el("a", cls, text);
  a.href = href;
  return a;
};

/* "11h 32m", with small letters. */
export function counter(min) {
  const { h, m } = hmParts(min);
  const n = el("p", "sk-num");
  n.append(String(h), el("small", null, "h"), String(m).padStart(2, "0"), el("small", null, "m"));
  n.setAttribute("aria-label", hm(min));
  return n;
}

export const longDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });

/* A sheet at the bottom of the screen with a heading; its body is in_. It removes itself when closed. */
export function sheet(title, sub) {
  const d = el("dialog", "sg-dlg");
  const in_ = el("div", "sg");
  d.setAttribute("aria-label", title);
  /* The heading takes the focus, so a phone doesn't open its keyboard on the first field. */
  const h = el("h2", null, title);
  h.tabIndex = -1;
  h.autofocus = true;
  in_.append(h);
  if (sub) in_.append(el("p", "sg-sub", sub));
  d.append(in_);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => e.target === d && d.close());
  document.body.append(d);
  return { d, in_ };
}

/* A row of choices where one is picked (chips, read out as radio buttons). Returns the group and a way to read it. */
export function choices(label, options, value, onPick) {
  const g = el("div", "cluster");
  g.setAttribute("role", "radiogroup");
  g.setAttribute("aria-label", label);
  let now = value;
  const paint = () => {
    for (const b of g.children) {
      const on = b.dataset.v === String(now);
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    }
  };
  for (const [v, text] of options) {
    const b = btn(text, "chip", () => {
      now = v;
      paint();
      onPick?.(v);
    });
    b.setAttribute("role", "radio");
    b.dataset.v = String(v);
    g.append(b);
  }
  /* Arrow keys move along, as radio buttons do. */
  g.addEventListener("keydown", (e) => {
    /* In a box to type in, the arrows are the box's own. */
    if (e.target.tagName === "INPUT") return;
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const list = [...g.children];
    const i = (list.findIndex((b) => b.dataset.v === String(now)) + step + list.length) % list.length;
    list[i].click();
    list[i].focus();
  });
  paint();
  return { g, value: () => now };
}

/* Boot colours for the shelf: the boot and its laces. */
export const BOOT_INK = {
  white: ["#ffffff", "#13807a"],
  black: ["#2b2f3a", "#e9edf3"],
  tan: ["#f2e6d6", "#b9520c"],
  navy: ["#3a4266", "#ffffff"],
  lilac: ["#ddd2f5", "#5b3fa0"],
  teal: ["#c4ece5", "#0b5d57"],
};

/* Which blades: one card per kind with its picture, read out as radio buttons (My skates' Set up your skates, and the
   first-day setup's step 2). */
export function kindCards(box, value, onPick) {
  box.replaceChildren();
  for (const k of KINDS) {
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
    b.append(tick, pic, el("b", null, KIND_NAMES[k]), el("span", null, KIND_WORDS[k]));
    box.append(b);
  }
  box.onkeydown = (e) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const next = KINDS[(KINDS.indexOf(value) + 1) % KINDS.length];
    onPick(next);
    box.querySelector('[aria-checked="true"]')?.focus();
  };
}
