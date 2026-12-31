/* "Your coaches" on the account page (the owner's choices and approved drawing, 2026-11-30): for each linked coach, a
   switch for each kind of line they may see (all off at first), saved at once, and Unlink, which ends their access at
   once; the skater keeps the homework and cue cards. The database decides (0015_clubs.sql). */

import { gameCall, signedInAs } from "./auto.js";
import { ringSweep } from "../coachclip/api.js";
import { askFirst } from "../frame/ask.js";

const $ = (id) => document.getElementById(id);
const KINDS = [["sessions", "Sessions (date and minutes)"], ["skills", "Skills and ratings"], ["landed", "Landed counts"], ["homework", "Homework progress"], ["notes", "Notes"]];
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/* An answer read before a switch was saved shows it as it was, and the next tap would send all five from that old copy: something just
   turned off was shared again (bug hunt, 2026-12-26). So one read with a save on its way, or before a tap, is never drawn. */
let onTheWay = 0, taps = 0, redraw = false;
const saved = () => --onTheWay === 0 && redraw && draw();

export async function draw() {
  if (onTheWay) return void (redraw = true);
  redraw = false;
  const who = signedInAs(), before = taps, v = await gameCall("my_coaching");
  /* Signed out while the answer was on its way: never drawn for whoever has the device next (sweep 3, 2026-12-23). */
  if (signedInAs() !== who) return;
  if (taps !== before) return draw();
  /* With a coach, the line opens what they see; with none, the Coach page, where one is added. */
  const any = Boolean(v) && !v.error && v.coaches?.length > 0;
  $("go-coach").setAttribute("href", any ? "#v=coach" : "/coach");
  $("v-coach").textContent = any ? v.coaches.map((c) => c.username).join(", ") : v && !v.error ? "None" : "";
  if (!any) return ($("my-coaches").hidden = true);
  $("my-coaches").hidden = false;
  $("my-coaches-list").replaceChildren(...v.coaches.map((c) => {
    const box = el("div", "stack");
    box.append(el("h3", null, `What ${c.username} sees`));
    const state = Object.fromEntries(KINDS.map(([k]) => [k, !!c[k]]));
    /* One save at a time for each coach, in the order tapped: two quick taps could arrive the other way round and leave
       the older choice saved while the switch showed the newer (bug hunt, 2026-12-04). Each sends the state as it was
       at its own tap, so the last one sent is the last one tapped. */
    let queue = Promise.resolve();
    for (const [k, label] of KINDS) {
      const row = el("label", "cl-tog");
      const input = el("input");
      input.type = "checkbox";
      input.checked = state[k];
      input.addEventListener("change", () => {
        state[k] = input.checked;
        const now = { ...state };
        taps++;
        onTheWay++;
        queue = queue.then(async () => {
          const r = await gameCall("set_coach_shares", { p_coach: c.username, p_sessions: now.sessions, p_skills: now.skills, p_landed: now.landed, p_homework: now.homework, p_notes: now.notes }).catch(() => null);
          /* Not saved: the switches are drawn again from the database, so none shows less sharing than the coach
             really has (sweep, 2026-12-13). */
          if (!r?.ok) redraw = true;
          $("my-coaches-msg").textContent = r?.ok ? "Saved. It starts right away." : "That didn't save. Try again in a minute.";
          saved();
        });
      });
      row.append(el("span", null, label), input);
      box.append(row);
    }
    box.append(el("p", "note", "All off until you turn them on. Never a rink, a start time or a session. Your coach can see each day starting the day after."));
    const un = el("button", "btn btn--plain btn--small", `Unlink ${c.username}`);
    un.type = "button";
    un.addEventListener("click", async () => {
      if (!(await askFirst(un, `Unlink ${c.username}?`, "From then on they can't see anything, and every clip you sent them is deleted. You keep their homework, cue cards and notes.", "Unlink"))) return;
      const r = await gameCall("unlink_coach", { p_coach: c.username });
      /* Unlinking deletes every clip sent to that coach (0044): their files go now. */
      if (r?.ok) ringSweep();
      $("my-coaches-msg").textContent = r?.ok ? `${c.username} is no longer your coach.` : "That didn't go through. Try again in a minute.";
      draw();
    });
    box.append(un);
    return box;
  }));
}

/* The account page draws itself after signing in; wait a moment so the sign-in is ready. account.js draws it again on
   signing in there, and hides it on signing out (SCREENS): it stayed on a shared phone after sign-out, and stayed
   hidden after signing in on the page (bug hunt, 2026-12-04). */
setTimeout(draw, 1200);
