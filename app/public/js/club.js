/* The Club page (the owner's choices and approved drawing, 2026-11-30, design/clubs.html): your clubs, the roster
   (usernames and roles only), invites as a code and a QR, joining by code, asking for a new club, and for the president: handing the club over, and its history.
   The database decides everything (0015_clubs.sql); names go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { ringSweep } from "./coachclip/api.js";
import { openPersonMenu } from "./safety/menu.js";
import { joinFromHash, CODE } from "./friends/code.js";
import { needWhy, explainNeed } from "./account/need.js";

const $ = (id) => document.getElementById(id);
const PENDING = "skatelodge.clubcode.v1";
/* The database's word for the president is still "admin" (0055). One to a club (the owner, 2026-12-22). */
const ROLE = { admin: "President", coach: "Coach", skater: "Skater" };
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, onClick, label) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
};
const day = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/* An invite scanned from a QR arrives after # (never sent to a server): only an exact code is taken, kept in this tab. */
const fromLink = joinFromHash(location.hash);
if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
try {
  if (fromLink) sessionStorage.setItem(PENDING, fromLink);
} catch {}

let clubs = [], current = null;

async function start() {
  const mine = await gameCall("my_clubs");
  $("loading").hidden = true;
  if (!mine || mine.error) {
    const why = needWhy({ failed: Boolean(mine?.error) });
    /* An invite scanned while signed out waits in this tab: say so, and signing in comes back here (account.js) to
       finish (bug hunt, 2026-12-04). */
    let waiting = null;
    try {
      waiting = sessionStorage.getItem(PENDING);
    } catch {}
    if (why === "account" && waiting && CODE.test(waiting)) {
      $("need-h").textContent = "Sign in to join the club";
      $("need-p").textContent = "Your invite is waiting. Sign in, and you'll come back here to finish joining.";
    }
    return explainNeed({ failed: Boolean(mine?.error) });
  }
  let code = null;
  try {
    code = sessionStorage.getItem(PENDING);
    sessionStorage.removeItem(PENDING);
  } catch {}
  if (code && CODE.test(code)) return join(code);
  show(mine);
}

function show(mine) {
  clubs = mine.clubs || [];
  $("page").hidden = false;
  if (mine.asked) {
    $("ask-msg").textContent = mine.asked.status === "pending"
      ? `You asked for "${mine.asked.name}". Skate Lodge will look at it soon.`
      : `"${mine.asked.name}" wasn't approved. You can ask again.`;
  }
  $("club-tabs").replaceChildren(...(clubs.length > 1 ? clubs.map((c) => {
    const b = button(c.name, "btn btn--plain btn--small", () => open(c.id));
    b.dataset.id = c.id;
    return b;
  }) : []));
  $("leave-row").hidden = !clubs.length;
  if (clubs.length) open(current && clubs.some((c) => c.id === current) ? current : clubs[0].id);
  else {
    $("club-h").textContent = "Club";
    $("roster").hidden = $("invite").hidden = $("history").hidden = true;
  }
}

async function open(id) {
  current = id;
  for (const b of $("club-tabs").children) b.setAttribute("aria-pressed", String(+b.dataset.id === id));
  const r = await gameCall("club_roster", { p_club: id });
  if (!r?.ok) return;
  $("club-h").textContent = r.name;
  document.title = `Skate Lodge: ${r.name}`;
  $("roster").hidden = false;
  $("roster-n").textContent = `· ${r.members.length}`;
  $("roster-list").replaceChildren(...r.members.map((m) => member(m, r.role)));
  $("coach-link").hidden = !["coach", "admin"].includes(r.role);
  const can = r.role === "admin" ? ["skater", "coach"] : r.role === "coach" ? ["skater"] : [];
  $("invite").hidden = !can.length;
  $("invite-h").textContent = `Invite to ${r.name}`;
  $("invite-btns").replaceChildren(...can.map((role) => button(`As a ${role}`, "btn btn--plain btn--small", (e) => invite(role, r.role, e.currentTarget))));
  $("history").hidden = !r.history;
  $("history-list").replaceChildren(...(r.history || []).map((h) => el("li", null, `${day(h.at)} · ${h.actor} ${h.action}`)));
}

function member(m, myRole) {
  const row = el("div", "sf-person");
  const av = el("span", "sf-av", String(m.username || "?").slice(0, 1).toUpperCase());
  if (/^#[0-9a-f]{6}$/.test(m.colour || "")) av.style.setProperty("--c", m.colour);
  const who = el(m.me ? "span" : "a", "sf-who fr-link", m.username);
  if (!m.me) who.href = `/profile#u=${encodeURIComponent(m.username)}`;
  const sub = el("span", null, "");
  const pill = el("span", `cl-role cl-role--${m.role}`, ROLE[m.role] || m.role);
  sub.append(...(m.me ? [document.createTextNode("You · ")] : []), pill, ...(m.my_coach ? [document.createTextNode(" · your coach")] : []));
  who.append(sub);
  row.append(av, who);
  if (!m.me) {
    const extras = myRole === "admin" ? [{
      label: "Remove from the club", sub: "Their coaching here ends too.", icon: "−",
      run: async () => {
        const r = await gameCall("remove_member", { p_club: current, p_username: m.username });
        if (!r?.ok) return null;
        ringSweep(); // their coaching here ends, and any clips sent within it
        open(current);
        return `${m.username} is no longer in the club.`;
      },
    }, {
      label: "Make them the president", sub: "They run the club, and you stop.", icon: "★",
      sure: { title: `Make ${m.username} the president?`, words: "They'll run the club: invites, channels, announcements and members. You stay in it, but only they can give it back.", yes: "Make them president" },
      run: async () => {
        const r = await gameCall("hand_over_club", { p_club: current, p_username: m.username });
        return r?.ok ? `${m.username} is the president now.` : null;
      },
    }] : [];
    const dots = button("⋯", "btn btn--plain btn--small", () => openPersonMenu(m.username, dots, extras, { onDone: () => open(current), note: extras.length ? "They aren't told if you remove, block or report them." : null }), `More for ${m.username}`);
    row.append(dots);
  }
  return row;
}

/* ---------- invites ---------- */

/* One invite per tap: a double tap made two live codes and stacked two sheets (bug hunt, 2026-12-04). */
let inviting = false;
async function invite(role, myRole, opener) {
  if (inviting) return;
  inviting = true;
  if (opener) opener.disabled = true;
  const r = await gameCall("make_club_invite", { p_club: current, p_role: role }).finally(() => {
    inviting = false;
    if (opener) opener.disabled = false;
  });
  if (!r?.ok) return ($("roster-msg").textContent = r?.why || "That didn't go through. Try again in a minute.");
  const { drawCode } = await import("./friends/qr.js");
  const dialog = el("dialog", "bell-sheet");
  dialog.setAttribute("aria-labelledby", "cl-inv-title");
  const sheet = el("div", "bell-in fr-code");
  const h = el("h2", "sf-title sf-center", `Invite a ${role}`);
  h.id = "cl-inv-title";
  const canvas = el("canvas", "fr-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "The invite as a QR code");
  drawCode(canvas, r.code, "club");
  const shown = `${r.code.slice(0, 5)} · ${r.code.slice(5)}`;
  const note = role === "skater" && myRole === "coach" ? "They'll be your student when they join." : "They join the club when they use it.";
  const done = button("Done", "btn sf-wide", () => dialog.close());
  sheet.append(el("div", "bell-grab"), h, el("p", "note sf-center", note), canvas,
    el("p", "fr-left", `${shown} · works once, for 7 days`),
    el("p", "note sf-center", "Show the code or read it out. They type it on their Club page, or scan it with their Camera."), done);
  dialog.append(sheet);
  dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
  dialog.addEventListener("close", () => {
    dialog.remove();
    opener?.focus();
    open(current);
  });
  document.body.append(dialog);
  dialog.showModal();
  done.focus();
}

/* ---------- joining ---------- */

/* The club the invite joined, by the id use_club_invite answers: two clubs may share a name (sweep, 2026-12-13). */
let joinedId = null;
async function join(code) {
  const r = await gameCall("use_club_invite", { p_code: code });
  $("page").hidden = true;
  $("joined").hidden = false;
  joinedId = r?.ok ? r.id ?? null : null;
  if (r?.ok) {
    $("joined-title").textContent = `You're in ${r.club}`;
    $("joined-note").textContent = r.coach
      ? `With ${r.coach} as your coach. They see nothing of your practice until you turn it on in your account.`
      : r.role === "admin" ? "You're its president." : `As a ${r.role}.`;
  } else {
    $("joined-title").textContent = "That invite didn't work";
    $("joined-note").textContent = r?.why === "limit" ? "That's the most tries for today." : "Invites work once, for 7 days. Ask for a new one.";
  }
  $("joined-ok").focus();
}
/* "See your club" opens the club just joined, not the one open before (bug hunt, 2026-12-04). With no signal now, it
   says so: a null answer hid the whole page. */
$("joined-ok").addEventListener("click", async () => {
  $("joined").hidden = true;
  const mine = await gameCall("my_clubs");
  if (!mine || mine.error) return explainNeed({ failed: Boolean(mine?.error) });
  const joined = (mine.clubs || []).find((c) => joinedId != null && c.id === joinedId);
  if (joined) current = joined.id;
  show(mine);
});
$("join").addEventListener("submit", (e) => {
  e.preventDefault();
  const code = $("join-code").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!CODE.test(code)) return ($("join-msg").textContent = "Invite codes are 10 letters and numbers.");
  $("join-code").value = "";
  join(code);
});

/* ---------- asking for a club, and leaving ---------- */

/* One request per tap: a second tap while the first is on its way sends nothing (as invite() does). */
let asking = false;
$("ask").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (asking) return;
  asking = true;
  const sendBtn = $("ask").querySelector('button[type="submit"]');
  if (sendBtn) sendBtn.disabled = true;
  const r = await gameCall("ask_for_club", { p_name: $("ask-name").value }).finally(() => {
    asking = false;
    if (sendBtn) sendBtn.disabled = false;
  });
  if (!r?.ok) return ($("ask-msg").textContent = r?.why || "That didn't go through. Try again in a minute.");
  $("ask-name").value = "";
  $("ask-msg").textContent = "Sent. Skate Lodge will look at it soon; it shows here once it's approved.";
});
$("leave").addEventListener("click", async () => {
  const c = clubs.find((x) => x.id === current);
  if (!c || !confirm(`Leave ${c.name}? Any coaching there ends too.`)) return;
  /* Refused (the president, while others are still in the club: second look, 2026-12-05): say why, and stay. */
  const r = await gameCall("leave_club", { p_club: current });
  if (!r || r.error || r.ok === false) {
    $("leave-msg").textContent = r?.why || (r?.error ? "Couldn't reach your account. Try again in a minute." : "You couldn't leave the club right now.");
    return;
  }
  ringSweep(); // coaching in the club ends, and any clips sent within it
  $("leave-msg").textContent = "";
  current = null;
  const mine = await gameCall("my_clubs");
  if (!mine || mine.error) {
    $("page").hidden = true;
    return explainNeed({ failed: Boolean(mine?.error) });
  }
  show(mine);
});

start();
