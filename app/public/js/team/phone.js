/* The club's calendar on a phone's own calendar: a link it follows, one per member and club, and one date by itself. */
import { gameCall } from "../account/auto.js";
import { el, button, sheetOf } from "../messages/el.js";
import { no } from "./model.js";
import { note, said, askFirst } from "./parts.js";
import { clubIcs } from "./ics.js";

export async function phoneSheet(t, opener) {
  opener.disabled = true;
  const r = await gameCall("calendar_link", { p_club: t.club }).catch(() => null);
  opener.disabled = false;
  if (!r?.ok) return t.say(no(r?.why));
  const s = sheetOf(opener, "On your phone's calendar"), msg = said();
  const heading = el("h2", "ms-more", "On your phone's calendar");
  /* Looking makes nothing: a link exists only once it's asked for, and not again after it's turned off. */
  const offer = () => {
    const box = el("div", "stack");
    s.fill(heading, box);
    const make = button("Make my link", "btn sf-wide", async () => {
      make.disabled = true;
      const x = await gameCall("calendar_link", { p_club: t.club, p_new: false }).catch(() => null);
      make.disabled = false;
      if (!x?.ok) return void (msg.textContent = no(x?.why));
      msg.textContent = "";
      draw(x.key);
    });
    box.append(note(`Your own calendar can follow ${t.name}'s events, fundraisers and order deadlines. When one moves, your calendar follows.`),
      note("For that we make a private link, just for you. Anyone who has it can see the club's name, and what's on, when and where, but never who signed up. You can turn it off any time."), make, msg);
  };
  const draw = (key) => {
    const at = `${location.host}/api/club-dates?k=${key}`, link = (text, href, cls) => {
      const a = el("a", cls, text);
      a.href = href;
      return a;
    };
    const google = link("Google Calendar", `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${at}`)}`, "btn btn--plain sf-wide");
    google.target = "_blank";
    google.rel = "noopener noreferrer";
    const change = (what, args, ask, then) => async (e) => {
      const b = e.currentTarget;
      if (!(await askFirst(b, ...ask))) return;
      b.disabled = true;
      const x = await gameCall(what, args).catch(() => null);
      b.disabled = false;
      if (x?.ok) then(x);
      else msg.textContent = no(x?.why);
    };
    const pair = el("div", "sf-btns");
    pair.append(button("Make a new link", "btn btn--plain", change("calendar_link", { p_club: t.club, p_new: true }, ["Make a new link?", "The old one stops, so these events leave any calendar using it. Then add the new one.", "Make a new link"], (x) => (draw(x.key), (msg.textContent = "Here's your new link. The old one has stopped.")))),
      button("Turn it off", "btn btn--plain", change("stop_calendar_link", { p_club: t.club }, ["Turn your link off?", "These events leave any calendar using it.", "Turn it off"], () => (s.close(), t.say("Your calendar link is off.")))));
    const box = el("div", "stack");
    s.fill(heading, box);
    box.append(
      note(`Add it once, and ${t.name}'s events, fundraisers and order deadlines show up there. When one moves, your calendar follows.`),
      link("Apple Calendar", `webcal://${at}`, "btn sf-wide"), google,
      button("Copy the link", "btn btn--plain sf-wide", async () => {
        try {
          await navigator.clipboard.writeText(`https://${at}`);
          msg.textContent = "Copied. In your calendar app, add a subscribed calendar and paste it.";
        } catch {
          msg.textContent = "Your browser didn't allow copying. Use one of the buttons above.";
        }
      }), msg,
      note("Your calendar app decides when to check for changes: often every few hours, but a day or more with Google. Add Google Calendar on a computer where you're signed in to Google, and it's on your phone too. For a change today, look here."),
      note("This link is yours alone. Anyone who has it can see the club's name, and what's on, when and where, but never who signed up. It stops if you leave the club."), pair);
    box.querySelector("a").focus();
  };
  if (r.key) draw(r.key);
  else offer();
}

/* One date by itself: a copy, which doesn't follow changes. */
export const oneDate = (d) => button("Add just this to my calendar", "btn btn--plain sf-wide", () => {
  const a = el("a"), url = URL.createObjectURL(new Blob([clubIcs(null, [d])], { type: "text/calendar" }));
  a.href = url;
  a.download = `${d.title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "date"}.ics`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
