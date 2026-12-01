/* "Your coaches" on the account page (the owner's choices and approved drawing, 2026-11-30): for each linked coach, a
   switch for each kind of line they may see (all off at first), saved at once, and Unlink, which ends their access at
   once; the skater keeps the homework and cue cards. The database decides (0015_clubs.sql). */

import { gameCall } from "./auto.js";

const $ = (id) => document.getElementById(id);
const KINDS = [["sessions", "Sessions (date and minutes)"], ["skills", "Skills and ratings"], ["landed", "Landed counts"], ["homework", "Homework progress"], ["notes", "Notes"]];
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

async function draw() {
  const v = await gameCall("my_coaching");
  if (!v || v.error || !v.coaches?.length) return ($("my-coaches").hidden = true);
  $("my-coaches").hidden = false;
  $("my-coaches-list").replaceChildren(...v.coaches.map((c) => {
    const box = el("div", "stack");
    box.append(el("h3", null, `What ${c.username} sees`));
    const state = Object.fromEntries(KINDS.map(([k]) => [k, !!c[k]]));
    for (const [k, label] of KINDS) {
      const row = el("label", "cl-tog");
      const input = el("input");
      input.type = "checkbox";
      input.checked = state[k];
      input.addEventListener("change", async () => {
        state[k] = input.checked;
        const r = await gameCall("set_coach_shares", { p_coach: c.username, p_sessions: state.sessions, p_skills: state.skills, p_landed: state.landed, p_homework: state.homework, p_notes: state.notes });
        $("my-coaches-msg").textContent = r?.ok ? "Saved. It applies at once." : "That didn't save. Try again in a minute.";
      });
      row.append(el("span", null, label), input);
      box.append(row);
    }
    box.append(el("p", "note", "All off until you turn them on. Never a rink, a start time or a session. Your coach sees each day from the next day."));
    const un = el("button", "btn btn--plain btn--small", `Unlink ${c.username}`);
    un.type = "button";
    un.addEventListener("click", async () => {
      if (!confirm(`Unlink ${c.username}? They stop seeing anything at once. You keep their homework and cue cards.`)) return;
      const r = await gameCall("unlink_coach", { p_coach: c.username });
      $("my-coaches-msg").textContent = r?.ok ? `${c.username} is no longer your coach.` : "That didn't go through. Try again in a minute.";
      draw();
    });
    box.append(un);
    return box;
  }));
}

/* The account page draws itself after signing in; wait a moment so the sign-in is ready. */
setTimeout(draw, 1200);
