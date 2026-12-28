/* A code to let someone back in when their own recovery codes are lost (the owner, 2026-12-22 and 2026-12-28; 0057, 0100): made by their
   club's president, or by the owner. The look: design/recovery-codes-president.jpg. It isn't enough to get in: they also need their
   email and their own authenticator, or their password. */

import { gameCall } from "./auto.js";
import { stepsOf } from "./codes.js";

export const spaced = (code) => `${code.slice(0, 5)}-${code.slice(5)}`;

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/* What goes in the sheet or on the page: the three steps, then the code once it's made. name: what the club calls them. */
export function pwCodeForm(username, club, name = username) {
  const box = el("div", "stack"), msg = el("p", "note"), place = el("div", "stack"), make = el("button", "btn sf-wide", "Make the code");
  msg.setAttribute("role", "status");
  make.type = "button";
  make.addEventListener("click", async () => {
    make.disabled = true;
    msg.textContent = "";
    const r = await gameCall("make_password_code", { p_username: username, p_club: club }).catch(() => null);
    make.disabled = false;
    if (!r?.ok) {
      return (msg.textContent = r?.why === "twostep" ? `${name} has no authenticator set up right now, so a code can't be made. They can sign in with their password and set one up.`
        : r?.why === "unchecked" ? "This works once Skate Lodge has checked your club."
        : r?.why === "limit" ? "That's the most codes for today." : r && !r.error ? "That can't be done for this person." : "That didn't go through. Try again in a minute.");
    }
    const one = el("div", "rc-one"), copy = el("button", "btn sf-wide", "Copy");
    one.append(el("small", null, `${name}'s code`), el("code", null, spaced(r.code)));
    copy.type = "button";
    copy.addEventListener("click", async () => {
      msg.textContent = (await navigator.clipboard?.writeText(spaced(r.code)).then(() => true, () => false)) ? "Copied." : "This device didn't let the page copy. Hold the code to copy it.";
    });
    msg.textContent = "It isn't shown again.";
    place.replaceChildren(one, copy);
    copy.focus();
  });
  place.append(make);
  box.append(
    stepsOf([
      ["", `Be sure it's ${name}.`, " In person or by voice."],
      ["", `Give ${name} the code.`, " It works once, until this time tomorrow."],
      ["", `${name} signs in with it`, ", under Forgot your password? or Lost your authenticator?, and saves new codes."],
    ]),
    place, msg,
    el("p", "note rc-mid", `It doesn't let you into ${name}'s account. ${name}'s inbox will say it was made. Under 18? Include a parent.`)
  );
  return [box];
}
