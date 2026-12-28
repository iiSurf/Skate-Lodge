/* Recovery codes (the owner, 2026-12-28; ACCOUNTS.md, "Recovery codes"; the look: design/recovery-codes.jpg): the shapes of a code,
   what is copied, and the punch pass they're drawn on. What a code does is decided by the database (0100). */

import { CODE } from "../friends/code.js";

/* One of a skater's own eight: 12 of the same 32 letters and numbers. A president's is 10, as before. */
export const OWN = /^[A-HJ-NP-Z2-9]{12}$/;
export const cleaned = (text) => String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const isCode = (code) => OWN.test(code) || CODE.test(code);
export const inFours = (code) => code.replace(/(.{4})(?=.)/g, "$1-");
export const NOT_A_CODE = "A recovery code is 12 letters and numbers. One from your president is 10.";

/* What is copied, or saved to a file: never the email or the username, so a found copy doesn't say whose it is. */
export const codesText = (codes) => ["Skate Lodge recovery codes", "Each one works once.", ...codes.map(inFours)].join("\n");

/* Which steps to show first. Everything but Android has Apple's, which is on a Mac too. */
export const pasteFor = (agent = "") => (/android/i.test(agent) ? "android" : "apple");
export const PASTE = {
  apple: { steps: [["Open ", "Passwords"], ["Choose ", "Skate Lodge", ", then ", "Edit"], ["Paste in ", "Notes"]], box: "Notes" },
  android: { steps: [["Open ", "Google Password Manager"], ["Choose ", "Skate Lodge", ", then ", "Edit"], ["Paste in ", "Note"]], box: "Note" },
};

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
/* Every other piece in bold. */
export function stepsOf(list) {
  const ol = el("ol", "rc-steps");
  ol.append(...list.map((parts) => {
    const li = el("li");
    li.append(...parts.map((t, i) => (i % 2 ? el("b", null, t) : t)).filter(Boolean));
    return li;
  }));
  return ol;
}

/* The pass: the codes themselves, once; later only holes, punched where one was used. */
export function passOf({ codes = null, used = [], left = 8 }) {
  const pass = el("div", `rc-pass${codes ? "" : " rc-pass--holes"}`), head = el("div", "rc-head"), list = el("ol");
  head.append(el("i", "rc-blade"), el("b", null, "Skate Lodge"), el("em", null, codes ? "8 codes" : `${left} left`));
  for (let i = 1; i <= 8; i++) {
    const li = el("li", !codes && used.includes(i) ? "is-used" : null);
    li.append(el("small", null, String(i)), codes ? el("code", null, inFours(codes[i - 1])) : el("i", "rc-hole"));
    list.append(li);
  }
  if (!codes) list.setAttribute("aria-hidden", "true"); // "6 left" says it
  pass.append(head, list);
  return pass;
}

/* The card at the top of Profile, or null. later: what this skater said "Not now" to on this device. */
export function cardFor(s, later = "") {
  if (!s || s.none) return null;
  if (s.ask) {
    if (!s.must && later === "ask") return null;
    return { what: "ask", title: "Save your recovery codes", text: "They're how you get back in if you lose your password or your phone.", go: "Get my codes", no: s.must ? "" : "Not now" };
  }
  if (s.left <= 2) {
    const what = `low${s.left}`;
    return later === what ? null : { what, title: s.left === 0 ? "No recovery codes left" : `${s.left} recovery ${s.left === 1 ? "code" : "codes"} left`, text: "Make a new set before you need one.", go: "Make new codes", no: "Not now" };
  }
  return s.find ? { what: "find", title: "Can you still find your recovery codes?", text: "They're in your password app, in the notes for Skate Lodge.", go: "Yes, I can", no: "No, make new ones" } : null;
}
