/* A code for someone who forgot their password (the owner, 2026-12-22; 0057): made by their club's president, or by the owner.
   It isn't enough to get in: they also need their email, and their own authenticator app afterwards. */

import { gameCall } from "./auto.js";

export const spaced = (code) => `${code.slice(0, 5)}-${code.slice(5)}`;

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/* What goes in the sheet: the words, then the code once it's made. */
export function pwCodeForm(username, club) {
  const box = el("div", "stack"), msg = el("p", "note"), make = el("button", "btn sf-wide", "Make a code");
  msg.setAttribute("role", "status");
  make.type = "button";
  make.addEventListener("click", async () => {
    make.disabled = true;
    const r = await gameCall("make_password_code", { p_username: username, p_club: club }).catch(() => null);
    make.disabled = false;
    if (!r?.ok) {
      return (msg.textContent = r?.why === "twostep" ? `${username} has no authenticator set up right now, so a code can't be made. They need to ask Skate Lodge for help.`
        : r?.why === "limit" ? "That's the most codes for today." : r && !r.error ? "That can't be done for this person." : "That didn't go through. Try again in a minute.");
    }
    const code = el("p", "cl-code", spaced(r.code)), copy = el("button", "btn sf-wide", "Copy the code");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      msg.textContent = (await navigator.clipboard?.writeText(spaced(r.code)).then(() => true, () => false)) ? "Copied." : "This device didn't let the page copy. Hold the code to copy it.";
    });
    msg.textContent = `Give it to ${username} yourself, in person if you can. If they're under 18, include a parent. It works once, until this time tomorrow, and it isn't shown again.`;
    box.replaceChildren(code, msg, copy);
    copy.focus();
  });
  box.append(el("p", null, `Only for ${username}, and only if you're sure it's really them asking. They type it under "Forgot your password?" with their email. They still need their own authenticator app to get in, so the code doesn't let you or anyone else into their account. They'll see in their inbox that you made it.`), msg, make);
  return [box];
}
