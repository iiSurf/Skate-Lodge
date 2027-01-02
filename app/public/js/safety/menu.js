/* "Block or report", for every avatar a skater can see (the owner approved the drawing, 2026-11-30,
   design/block-report.html). openPersonMenu(username, opener) opens a sheet from the bottom with Block and Report.
   Everything goes to the database (0012_block_report.sql), which answers the same whether or not the name exists.
   Text only: names and notes are never put on the page as markup. */

import { gameCall } from "../account/auto.js";
import { ringSweep } from "../coachclip/api.js";
import { icon as drawn } from "../frame/icons.js";

const REASONS = [
  ["under-13", "Seems under 13"],
  ["unkind", "Unkind or bullying"],
  ["pretending", "Pretending to be someone"],
  ["other", "Something else"],
];
/* Offered only where the skater's name shows: on a friend's profile (0051). */
const NAME_REASON = ["name", "A bad skater name"];

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, onClick) => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
};

/* extras: actions the page adds above Block and Report, e.g. Remove friend: [{ label, sub, icon, run, sure }], where form fills the
   sheet with the page's own, go opens another page, sure
   ({ title, words, yes }) asks once more first, and run()
   resolves to the words to show when it's done (or null if it didn't go through). onDone(what): called when the sheet
   closes after anything went through ("block", "report" or "extra"), so the page can redraw: a blocked person stayed on
   the list with live buttons (bug hunt, 2026-12-04). open: "block" or "report" goes straight to that, for a page that
   shows its own Block and Report buttons (the rink map's tap-a-rink sheet, drawn that way, 2026-12-12). also ({ label, run }):
   one more thing offered after a block or a report, and an extra's after, the same after that one: a coach's video can still
   be reported once it's off the card (0066). */
export function openPersonMenu(username, opener, extras = [], { onDone = null, open = null, skaterName = null, note: about = null, also = null } = {}) {
  const name = String(username || "").slice(0, 20);
  const dialog = el("dialog", "bell-sheet sf-sheet");
  dialog.setAttribute("aria-labelledby", "sf-title");
  const sheet = el("div", "bell-in");
  dialog.append(sheet);
  const close = () => dialog.close();
  dialog.addEventListener("click", (e) => e.target === dialog && close());
  let changed = null, busy = false;
  /* Closed while the answer was on its way: the page hears now, or a blocked person stayed on it (bug hunt, 2026-12-26). */
  const went = (what) => {
    changed = what;
    if (!dialog.open && onDone) onDone(what);
  };
  dialog.addEventListener("close", () => {
    dialog.remove();
    opener?.focus();
    if (changed && onDone) onDone(changed);
  });

  const page = (...children) => {
    sheet.replaceChildren(el("div", "bell-grab"), ...children);
    sheet.querySelector("button, input, textarea")?.focus();
  };
  const title = (text) => {
    const h = el("h2", "sf-title", text);
    h.id = "sf-title";
    return h;
  };
  const option = (icon, kind, head, sub, onClick) => {
    const b = button("", "sf-opt", onClick);
    const i = el("span", `sf-ic sf-ic--${kind}`);
    i.append(drawn(icon));
    i.setAttribute("aria-hidden", "true");
    const words = el("span", "sf-words");
    words.append(el("b", null, head), el("span", null, sub));
    b.append(i, words);
    return b;
  };
  const done = (text) =>
    page(el("div", "sf-done-tick", "✓"), title("Thanks for telling us"), el("p", "note sf-center", text), ...more(also), button("Done", "btn sf-wide", close));
  const more = (x) => (x ? [button(x.label, "btn btn--plain sf-wide", () => act(x))] : []);
  /* A page's own form in the same sheet, e.g. a club title: form({ close, did }) gives what goes in it. */
  const formOf = (x) => page(title(name), ...x.form({ close, did: () => ((changed = "extra"), close()) }));
  const failed = (r) =>
    r?.why === "limit" ? "That's the most for today. Try again tomorrow." : "That didn't go through. Try again in a minute.";

  /* 1. Block or report. */
  const start = () =>
    page(
      title(name),
      el("p", "note", about || (extras.length ? "They aren't told about any of these." : "They aren't told about either of these.")),
      ...extras.map((x) => option(x.icon || "minus", "block", x.label, x.sub || "", () => (x.go ? location.assign(x.go) : x.form ? formOf(x) : x.sure ? sure(x) : act(x)))),
      option("block", "block", "Block", "They can't see you, find you or ask to be friends.", blockIt),
      option("flag", "report", "Report", "Skate Lodge looks at it. You can block too.", report),
      button("Cancel", "btn btn--plain sf-wide", close)
    );

  async function act(x) {
    if (busy) return; // a second tap was refused, and said the first hadn't worked
    busy = true;
    const said = await Promise.resolve(x.run()).finally(() => (busy = false));
    if (said && changed !== "block") went("extra");
    page(title(name), el("p", "note", said || "That didn't go through. Try again in a minute."), ...(said ? more(x.after) : []), button("Done", "btn sf-wide", close));
  }
  /* An action that can't be taken back asks once more. */
  const sure = (x) => {
    const yes = button(x.sure.yes, "btn sf-wide", () => {
      yes.disabled = true;
      act(x);
    });
    page(title(x.sure.title), el("p", "note", x.sure.words), yes, button("Cancel", "btn btn--plain sf-wide", close));
  };

  async function blockIt() {
    const r = await gameCall("block_user", { p_username: name });
    if (!r?.ok) return page(title(name), el("p", "note", failed(r)), button("Done", "btn sf-wide", close));
    /* A block ends a coach link both ways, and with it any clips sent between them: their files go now. */
    ringSweep();
    went("block");
    done(`${name} is blocked. They aren't told. You can unblock them on your account page.`);
  }

  /* 2. Report: a reason, an optional note, and "block them too". */
  function report() {
    const form = el("form", "stack");
    const set = el("fieldset", "sf-reasons");
    set.append(el("legend", "note", "What's wrong?"));
    for (const [value, label] of skaterName ? [NAME_REASON, ...REASONS] : REASONS) {
      const l = el("label", "sf-reason");
      const r = el("input");
      r.type = "radio";
      r.name = "sf-reason";
      r.value = value;
      r.required = true;
      l.append(r, el("span", null, label));
      set.append(l);
    }
    const note = el("textarea", "sf-note");
    note.maxLength = 200;
    note.rows = 2;
    note.placeholder = "Anything to add? (optional)";
    note.setAttribute("aria-label", "A note, only Skate Lodge reads it");
    const count = el("p", "note sf-count", "0 / 200 · only Skate Lodge reads this");
    note.addEventListener("input", () => (count.textContent = `${note.value.length} / 200 · only Skate Lodge reads this`));
    const also = el("label", "check");
    const box = el("input");
    box.type = "checkbox";
    box.checked = true;
    also.append(box, document.createTextNode(` Block ${name} too`));
    const msg = el("p", "note");
    msg.setAttribute("aria-live", "polite");
    const send = el("button", "btn", "Send report");
    send.type = "submit";
    const row = el("div", "sf-btns");
    row.append(button("Cancel", "btn btn--plain", close), send);
    form.append(set, note, count, also, msg, row);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const reason = form.querySelector('input[name="sf-reason"]:checked')?.value;
      if (!reason) return (msg.textContent = "Choose what's wrong.");
      send.disabled = true;
      const r = await gameCall("report_account", { p_username: name, p_reason: reason, p_note: note.value.slice(0, 200), p_block: box.checked });
      send.disabled = false;
      if (!r?.ok) return (msg.textContent = failed(r));
      went(box.checked ? "block" : "report");
      if (box.checked) ringSweep();
      done(`Your report went to Skate Lodge${box.checked ? `, and ${name} is blocked` : ""}. They aren't told${box.checked ? " either. You can unblock them on your account page" : ""}.`);
    });
    page(title(`Report ${name}`), form);
  }

  document.body.append(dialog);
  if (open === "report") report();
  else start();
  dialog.showModal();
  if (open === "block") blockIt();
  return dialog;
}

/* The ⋯ at the end of someone's row. name: what the list calls them. given(): the menu's extras and the rest, as it is when it's tapped. */
export function personDots(username, name, given = () => []) {
  const b = button("", "sf-dots", () => openPersonMenu(username, b, ...given()));
  b.setAttribute("aria-label", `More for ${name}: block or report`);
  b.append(drawn("dots"));
  return b;
}
/* A row that can't hold a button itself (a label, a link), with the ⋯ beside it. */
export function withDots(row, dots) {
  const d = el("div", "sf-with");
  d.append(row, ...(dots ? [dots] : []));
  return d;
}
