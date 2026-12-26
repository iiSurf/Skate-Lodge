/* The Club page (the owner's choices and approved drawings: design/clubs.html, 2026-11-30, and design/club-channels.jpg,
   2026-12-22): your clubs, the roster (usernames, roles and titles), invites as a code and a QR, joining by code, a
   new club's own screens (design/start-a-club.jpg, 0058), and for the president: titles, one link for the whole club and who asked to join with it, how the club signs
   its posts, handing the club over, and its history. The database decides everything (0015_clubs.sql, 0055, 0056); names go
   on the page as text only. */

import { isWide, WIDE } from "./frame/side.js";
import { icon } from "./frame/icons.js";
import { gameCall, myProfile, autoSync } from "./account/auto.js";
import { ringSweep } from "./coachclip/api.js";
import { openPersonMenu } from "./safety/menu.js";
import { joinFromHash, clubLink, keepClubCode, waitingClubCode, forgetClubCode, CODE } from "./friends/code.js";
import { headOf } from "./pond/heads.js";
import { ask as askServer } from "./messages/api.js";
import { logoOf, shrink } from "./messages/pictures.js";
import { needWhy, explainNeed } from "./account/need.js";
import { pwCodeForm, spaced } from "./account/pwcode.js";
import { ringPush } from "./push.js";
import { onlyFor } from "./friends/same.js";
import { drawLife, clearLife } from "./team/doors.js";
import { placeInTime } from "./team/model.js";
import { todayISO, onNewDay, whenClear, wholeYears } from "./util.js";
import { drawRooms, clearRooms } from "./club/rooms.js";
import { drawChallenge, clearChallenge } from "./challenge/club.js";
import { clubNames, called, beside, inFull, NAME_NOTE, YOUNG_NOTE, NAME_NO, firstWord } from "./club/names.js";

const $ = (id) => document.getElementById(id);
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

/* An invite scanned from a QR arrives after # (never sent to a server): only an exact code is taken (friends/code.js). */
const fromLink = joinFromHash(location.hash);
const justMade = +(/^#ready=([1-9][0-9]{0,14})$/.exec(location.hash)?.[1] || 0); // from Start a club
const itsClub = +(/^#challenge=([1-9][0-9]{0,14})$/.exec(location.hash)?.[1] || 0), toChallenge = location.hash === "#challenge" || itsClub > 0; // from Home, with which club, and the Wardrobe
if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
if (fromLink) keepClubCode(fromLink);

let clubs = [], current = null, club = null; // club: the open one, as club_roster answered
/* Every form and button here is for the club it was drawn for: another may open while an answer is on its way (sweep,
   2026-12-23). An answer that comes after says whose it is, and never opens its club over the newer one. */
const about = ({ id, name }, words) => (club?.id === id ? words : `${name}: ${words}`);
const reopen = (id) => (current === id ? open(id) : null);
onlyFor("Club", () => {
  $("club-over").textContent = "";
  $("club-logo").replaceChildren();
  $("club-faces").replaceChildren();
  forgetClubCode();
});

async function start() {
  const mine = await gameCall("my_clubs");
  $("loading").hidden = true;
  if (!mine || mine.error) {
    const why = needWhy({ failed: Boolean(mine?.error) });
    /* An invite scanned while signed out waits in this tab: say so, and signing in comes back here (account.js) to
       finish (bug hunt, 2026-12-04). */
    if (why === "account" && waitingClubCode()) {
      $("need-h").textContent = "Join your club";
      $("need-p").textContent = "The club's code is ready. Make an account, or sign in if you have one, and you'll come straight back here.";
    }
    return explainNeed({ failed: Boolean(mine?.error) });
  }
  if (justMade && mine.clubs?.some((c) => c.id === justMade)) {
    current = justMade;
    history.replaceState(null, "", `${location.pathname}#ready`);
    return show(mine);
  }
  const kept = waitingClubCode();
  if (kept) return meet(kept.code, kept.here);
  if (mine.clubs?.some((c) => c.id === itsClub)) current = itsClub;
  if (toChallenge && mine.clubs?.length) history.replaceState(null, "", `${location.pathname}#challenge`);
  show(mine);
}

function show(mine) {
  clubs = mine.clubs || [];
  $("page").hidden = false;
  if (mine.asked) {
    $("ask-msg").textContent = mine.asked.status === "pending"
      ? `You asked for "${mine.asked.name}". Skate Lodge will look at it soon.`
      : `"${mine.asked.name}" wasn't approved. You can start again.`;
  }
  $("club-tabs").replaceChildren(...(clubs.length > 1 ? clubs.map((c) => {
    const b = button(c.name, "btn btn--plain btn--small", () => open(c.id));
    b.dataset.id = c.id;
    return b;
  }) : []));
  const paused = mine.paused || [];
  $("paused").hidden = !paused.length;
  $("paused").replaceChildren(...paused.map((c) => {
    const row = el("div", "stack"), msg = el("p", "note");
    msg.setAttribute("role", "status");
    row.append(el("p", null, `${c.name} is paused while Skate Lodge looks into something.`), button("Leave this club", "btn btn--plain btn--small", async () => {
      if (!confirm(`Leave ${c.name}? Any coaching there ends too.`)) return;
      const r = await gameCall("leave_club", { p_club: c.id });
      if (!r?.ok) return (msg.textContent = r?.why ? "A president can't leave while others are in the club." : "That didn't go through. Try again in a minute.");
      ringSweep();
      row.remove();
      $("paused").hidden = !$("paused").children.length;
    }, `Leave ${c.name}`), msg);
    return row;
  }));
  $("waiting").hidden = !mine.waiting?.length;
  $("waiting").textContent = mine.waiting?.length ? `You asked to join ${mine.waiting.join(" and ")}. Its president will look at it soon.` : "";
  $("leave-row").hidden = !clubs.length;
  if (clubs.length) open(current && clubs.some((c) => c.id === current) ? current : clubs[0].id);
  else noClub();
}
function noClub() {
  club = null;
  $("roster").hidden = $("run").hidden = $("history").hidden = $("my-name").hidden = true;
  clearLife();
  clearRooms();
  drawTop();
  clearChallenge();
  $("go-asks").hidden = true;
  /* Nothing of a club you've left stays beside the list. */
  for (const s of shelf ? [shelf.asks, shelf.link] : []) (s.hidden = true), s.replaceChildren();
  drawnLink = null;
  view();
}

/* A wide window (design/desktop/7-club.jpg, 2026-12-22): find a member, and who asked to join and the link beside the list,
   each doing what its own screen does on a phone. */
/* The first ten, those with a title first; everyone on a tap. A club of 53 made this page six screens longer (2026-12-26). */
const SOME = 10;
let allShown = false;
let shelf = null, onNow = new Set(), drawnLink = null;
function shelves() {
  const right = isWide() && document.querySelector("#page > .cols-right");
  if (!right) return null;
  if (!shelf) {
    const find = el("input", "cl-find"), said = el("p", "note"), card = () => el("section", "card stack");
    find.type = "search";
    find.placeholder = "Find a member";
    find.maxLength = 40;
    find.autocomplete = "off";
    find.setAttribute("aria-label", "Find a member");
    find.addEventListener("input", siftMembers);
    $("roster").querySelector("h2").after(find);
    const heads = el("div", "cw-heads");
    heads.setAttribute("aria-hidden", "true");
    heads.append(el("span", null, "Skater"), el("span", null, "Username and title"));
    $("roster-list").before(heads);
    said.setAttribute("role", "status");
    shelf = { find, said, asks: card(), link: card() };
    gameCall("my_friends").then((r) => {
      onNow = new Set((r?.friends || []).filter((f) => f.on?.step === "now").map((f) => f.username));
      if (onNow.size && club) drawRoster();
      siftMembers();
    }).catch(() => {});
  }
  if (!shelf.asks.isConnected) right.prepend(shelf.said, shelf.asks, shelf.link);
  return shelf;
}
function siftMembers() {
  const typed = shelf && isWide() ? shelf.find.value.trim().toLowerCase() : "";
  const rows = [...$("roster-list").children], some = !typed && !allShown && rows.length > SOME + 3;
  rows.forEach((r, i) => (r.hidden = typed ? !r.textContent.toLowerCase().includes(typed) : some && i >= SOME));
  $("roster-all").hidden = !some;
  $("roster-all").textContent = `See all ${rows.length}`;
}
const cardHead = (title, act) => {
  const d = el("div", "hw-head");
  d.append(el("h2", null, title), ...[act].filter(Boolean));
  return d;
};
function drawShelves() {
  const s = shelves();
  if (!s || !club) return;
  siftMembers();
  const { id, name } = club, asks = club.asks || [];
  const answer = async (yes, no, from) => {
    from.disabled = true;
    const r = await gameCall("decide_asks", { p_club: id, p_yes: yes, p_no: no });
    from.disabled = false;
    s.said.textContent = about({ id, name }, !r?.ok ? "That didn't go through. Try again in a minute." : yes.length ? `${r.n} ${r.n === 1 ? "person is" : "people are"} in the club now.` : "Done. They aren't told.");
    if (!r?.ok || current !== id) return;
    await open(id);
    (s.asks.querySelector("button") || $("club-h")).focus({ preventScroll: true });
  };
  s.asks.hidden = !asks.length;
  s.asks.replaceChildren(cardHead(`Asked to join · ${asks.length}`, asks.length > 1 ? button("Let all in", "linkish", (e) => answer(asks.map((p) => p.username), [], e.currentTarget)) : null), ...asks.map((p) => {
    const row = el("div", "cw-ask");
    const name = club.held.asks.get(p.username), who = el("b", null, name || p.username), call = name ? `${name} (${p.username})` : p.username;
    if (name) who.append(el("small", null, p.username));
    row.append(headOf(p), who, button("No", "btn btn--plain btn--small", (e) => answer([], [p.username], e.currentTarget), `Say no to ${call}`), button("Let in", "btn btn--small", (e) => answer([p.username], [], e.currentTarget), `Let ${p.username} in`));
    return row;
  }), el("p", "note", "Only let in people you know. They aren't told if you say no."));
  const l = club.link;
  s.link.hidden = club.role !== "admin";
  if (!s.link.hidden && drawnLink !== `${id} ${l?.code} ${l?.used}`) {
    drawnLink = `${id} ${l?.code} ${l?.used}`;
    if (!l) s.link.replaceChildren(el("h2", null, "Invite everyone"), el("p", "note", "One link for the whole club."), button("Make the link", "btn btn--small", () => (location.hash = "#invite")));
    else {
      const canvas = linkCode(), box = el("div", "cw-link"), words = el("div", "stack"), msg = el("p", "note");
      msg.setAttribute("role", "status");
      const copy = shareRow(l.code, "Copy link", msg).querySelector("button");
      copy.className = "btn btn--small";
      words.append(el("p", "note", `One link for the whole club.${l.used == null ? "" : ` ${l.used} of ${l.most} have used it.`}`), copy, msg);
      box.append(canvas, words);
      s.link.replaceChildren(el("h2", null, "Invite everyone"), box);
      import("./friends/qr.js").then(({ drawCode }) => drawCode(canvas, l.code, "club")).catch(() => {});
    }
  }
}
if (typeof matchMedia === "function") matchMedia(WIDE).addEventListener?.("change", () => setTimeout(drawShelves));

/* Drawn again with someone's keyboard or screen reader in it: they stay on the same button, or at the heading when it's gone. They
   were sent to the top of the page (2026-12-26). */
function inPlace(box, heading, draw) {
  const on = box.contains(document.activeElement) ? document.activeElement : null, says = (b) => b.getAttribute("aria-label") || b.textContent;
  draw();
  if (on) ([...box.querySelectorAll("a, button")].find((b) => says(b) === says(on)) || heading).focus({ preventScroll: true });
}
const markTab = () => [...$("club-tabs").children].forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.id === current)));
async function open(id) {
  current = id;
  markTab();
  const [r, held] = await Promise.all([gameCall("club_roster", { p_club: id }), clubNames(id, { fresh: true })]);
  if (current !== id) return;
  $("roster-msg").textContent = $("leave-msg").textContent = "";
  if (!r?.ok) {
    if (club?.id === id) return;
    /* It didn't come: the tab goes back to the club still on the screen, unless that one was left (sweep, 2026-12-23). */
    const stays = club && clubs.some((c) => c.id === club.id);
    if (stays) {
      current = club.id;
      markTab();
    } else noClub();
    /* No signal, and no club to show: that, and Try again. It was a club page with no club, still offering to leave it (2026-12-26). */
    if (!stays && r?.error) return ($("page").hidden = true), void explainNeed({ failed: true });
    $(stays ? "roster-msg" : "leave-msg").textContent = `${clubs.find((c) => c.id === id)?.name || "That club"} couldn't be opened. Try again in a minute.`;
    return;
  }
  /* Words about the last club don't stay under this one's name. */
  if (club && club.id !== id) {
    remake = false;
    for (const n of [$("invite-msg"), $("asks-msg"), shelf?.said]) if (n) n.textContent = "";
  }
  club = { ...r, id, held };
  document.title = `Skate Lodge: ${r.name}`;
  $("roster").hidden = false;
  $("roster-n").textContent = `· ${r.members.length}`;
  inPlace($("roster-list"), $("roster-h"), drawRoster);
  drawMyName();
  $("coach-link").hidden = !["coach", "admin"].includes(r.role);
  const can = r.role === "admin" ? ["skater", "coach"] : r.role === "coach" ? ["skater"] : [];
  $("run").hidden = !can.length;
  $("go-check").hidden = r.role !== "admin" || (r.checked !== false && r.grown !== false);
  $("go-asks").hidden = !r.asks?.length;
  $("asks-n").textContent = r.asks?.length ? `${r.asks.length} ${r.asks.length === 1 ? "person" : "people"}` : "";
  $("go-sign").hidden = r.role !== "admin";
  inPlace($("invite-btns"), $("club-h"), () => $("invite-btns").replaceChildren(...can.map((role) => button(`As a ${role}`, "btn btn--plain btn--small", (e) => invite(id, role, r.role, e.currentTarget)))));
  $("history").hidden = !r.history;
  $("history-list").replaceChildren(...(r.history || []).map((h) => el("li", null, `${day(h.at)} · ${h.actor} ${h.action}`)));
  drawShelves();
  drawTop();
  drawLife(id, () => current === id, r.members.length);
  drawRooms(id, () => current === id);
  /* No challenge here (it's switched off, or not in the database yet): its address shows the club. */
  challengeOf(id);
  view();
}
const challengeOf = (id) => drawChallenge(id, () => current === id, { none: () => at === "challenge" && (history.replaceState(null, "", location.pathname), view()) });

/* The band: the club's logo beside its name, and three faces from its list. Only what this member's list already shows. */
let marked = null;
function drawTop() {
  const mark = $("club-logo"), faces = $("club-faces");
  $("club-top").classList.toggle("is-club", Boolean(club) && !at);
  mark.hidden = faces.hidden = !club || Boolean(at);
  if (!club) return void ((marked = null), mark.replaceChildren(), faces.replaceChildren());
  const { id, name, short, logo: set, members } = club, few = members.filter((m) => !m.me).slice(0, 3), is = JSON.stringify([id, short, set, few]);
  if (marked === is) return;
  marked = is;
  mark.replaceChildren(logoOf({ name: short || name, logo: set }, id, () => askServer("logo", { club: id }), "cl-logo--big"));
  faces.replaceChildren(...few.map((m) => headOf(m)));
}
/* The Team tile: down to the list on this page. */
$("doors").addEventListener("click", (e) => {
  if (!e.target.closest('a[href="#roster"]')) return;
  e.preventDefault();
  $("roster").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  $("roster-h").focus({ preventScroll: true });
});

/* ---------- the club's other screens: #challenge for everyone in it; #ready, #check, #invite, #asks, #sign ---------- */

const PLACES = { challenge: "Club challenge", ready: "Your club is ready", check: "Club", invite: "Invite people", asks: "Asked to join", sign: "Club" };
let at = null;
function view() {
  const want = location.hash.slice(1), can = club && (want === "challenge" || club.role === "admin" || (club.role === "coach" && want === "invite"));
  const was = at;
  at = PLACES[want] && can ? want : null;
  if (!at && location.hash) history.replaceState(null, "", location.pathname);
  for (const v of Object.keys(PLACES)) $(v).hidden = v !== at;
  $("page").hidden = Boolean(at);
  document.body.classList.toggle("ch-on", at === "challenge");
  $("club-back").hidden = !at;
  $("club-over").hidden = !at;
  $("club-today").hidden = Boolean(at) || Boolean(club);
  drawTop();
  $("club-over").textContent = club?.name || "";
  $("club-h").textContent = at === "asks" ? `Asked to join · ${club.asks?.length || 0}` : at ? PLACES[at] : wholeYears(club?.name || "Club");
  $("club-h").closest(".cl-top")?.classList.toggle("is-long", !at && (club?.name || "").length > 12);
  if (at === "ready") drawReady();
  if (at === "check") drawCheck();
  if (at === "invite") drawLink();
  if (at === "asks") drawAsks();
  if (at === "sign") drawSign(was !== "sign");
  if (was !== at) {
    window.scrollTo(0, 0);
    if (at) $("club-h").focus({ preventScroll: true });
  }
}
window.addEventListener("hashchange", (e) => {
  /* A club link opened while this page is already showing. The listener under this one would put the old club's name back. */
  const code = joinFromHash(location.hash);
  if (!code) return;
  e.stopImmediatePropagation();
  history.replaceState(null, "", location.pathname);
  for (const v of Object.keys(PLACES)) $(v).hidden = true;
  at = null;
  $("club-back").hidden = $("club-over").hidden = true;
  $("club-today").hidden = false;
  $("club-h").textContent = "Club";
  $("joined").hidden = true;
  keepClubCode(code);
  if ($("need").hidden) meet(code);
});
/* One of these opened from the club is one page further on, so the arrow goes back over it; the phone's Back needed two presses
   (2026-12-26). */
let further = false, goingBack = false;
window.addEventListener("hashchange", () => {
  if (!$("joined").hidden || !$("meet").hidden) return;
  const was = at, left = goingBack;
  goingBack = false;
  view();
  if (at !== was) further = Boolean(at) && !was;
  if (left && current) open(current);
});
$("club-back").addEventListener("click", (e) => {
  e.preventDefault();
  if (further) return (goingBack = true), history.back();
  history.replaceState(null, "", location.pathname);
  view();
  open(current);
});

/* The database's order: the president, then titles, then everyone else, who are by the name that shows. */
function drawRoster() {
  const { members, role, held } = club, rest = (m) => m.role === "skater" && !m.title;
  const list = [...members.filter((m) => !rest(m)), ...members.filter(rest).sort((a, b) => called(held, a.username).localeCompare(called(held, b.username), undefined, { sensitivity: "base" }))];
  $("roster-list").replaceChildren(...list.map((m) => member(m, role)));
  siftMembers();
}
$("roster-all").addEventListener("click", () => {
  allShown = true;
  const next = $("roster-list").children[SOME];
  siftMembers();
  next?.querySelector("button, a")?.focus({ preventScroll: true });
});
function member(m, myRole) {
  const { id, name, held } = club; // the club this row is of, whichever tab is tapped later
  const row = el("div", "sf-person"), av = headOf(m, onNow.has(m.username)), full = inFull(held, m.username), small = beside(held, m.username);
  const who = el(m.me ? "span" : "a", "sf-who fr-link", called(held, m.username));
  if (!m.me) who.href = `/friends#u=${encodeURIComponent(m.username)}`;
  const sub = el("span", null, "");
  const pill = m.title && m.role !== "admin" ? el("span", "cl-role cl-role--title", m.title) : el("span", `cl-role cl-role--${m.role}`, ROLE[m.role] || m.role);
  sub.append([small, m.me && "You"].filter(Boolean).join(" · "), " ", pill, ...(m.title && m.role === "coach" ? [document.createTextNode(" · Coach")] : []), ...(m.my_coach ? [document.createTextNode(" · your coach")] : []));
  who.append(sub);
  row.append(av, who);
  if (!m.me) {
    const extras = myRole === "admin" ? [{
      label: "Title and jobs", sub: "A title like Treasurer, and who helps run fundraisers, hours and orders.", icon: "pen", form: (kit) => titleForm(m, kit, { id, name }),
    }, {
      label: "Help with a forgotten password", sub: "Makes a code for them to set a new one.", icon: "key", form: () => pwCodeForm(m.username, id),
    }, {
      label: "Remove from the club", sub: "Their coaching here ends too.", icon: "minus",
      sure: { title: `Remove ${full} from ${name}?`, words: "Their coaching there ends too. The club's link won't let them back in, only an invite of their own.", yes: "Remove" },
      run: async () => {
        const r = await gameCall("remove_member", { p_club: id, p_username: m.username });
        if (!r?.ok) return null;
        ringSweep(); // their coaching here ends, and any clips sent within it
        reopen(id);
        return `${full} is no longer in ${name}.`;
      },
    }, {
      label: "Make them the president", sub: "They run the club, and you stop.", icon: "star",
      sure: { title: `Make ${full} the president of ${name}?`, words: "They'll run the club: invites, titles, posts as the club and members. You stay in it, but only they can give it back.", yes: "Make them president" },
      run: async () => {
        const r = await gameCall("hand_over_club", { p_club: id, p_username: m.username });
        return r?.ok ? `${full} is the president of ${name} now.` : null;
      },
    }] : [];
    const dots = button("⋯", "btn btn--plain btn--small", () => openPersonMenu(m.username, dots, extras, { onDone: () => open(current), note: extras.length ? "They aren't told if you remove, block or report them." : null }), `More for ${full}`);
    row.append(dots);
  }
  return row;
}

/* Their title in this club, given only by the president (0056). */
/* The executive board's positions (the owner, 2026-12-26), voted in each year. Picking one checks its jobs, which the
   president can still change; a title on its own never gives a job (0060). Any other title can be typed. */
export const POSITIONS = { "VP of Internal Affairs": [], "VP of Operations": [], Treasurer: [], "Co-Fundraiser": ["purchaser"], "Social Media Chair": [], "Activities Chair": [], "Recreational Team Chair": [] };
const TITLE_NO = {
  title: "Use 2 to 24 letters, numbers and spaces.",
  kept: "That title is taken: only the club's president can be called President.",
  word: "Choose different words for that title.",
  limit: "That's the most for today. Try again tomorrow.",
};
function titleForm(m, { close, did }, { id, name }) {
  const f = el("form", "stack"), label = el("label", "field"), box = el("input"), picks = el("div", "cl-picks"), msg = el("p", "note"), lock = el("label", "cl-set"), tick = el("input"), words = el("span", null, "Can make locked channels"), save = el("button", "btn sf-wide", "Save");
  box.type = "text";
  box.maxLength = 24;
  box.autocomplete = "off";
  box.value = m.title || "";
  label.append(el("span", null, `Their title in ${name}`), box);
  const mark = () => [...picks.children].forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === box.value.trim())));
  let ours = []; // the boxes a position checked here: another position takes those back, never one that was already checked
  const takeBack = () => ours.splice(0).forEach((i) => (i.checked = false));
  picks.append(...Object.keys(POSITIONS).map((t) => button(t, null, () => {
    box.value = t;
    mark();
    takeBack();
    ours = [tick, ...jobs.filter((j) => j.k === "board" || POSITIONS[t].includes(j.k)).map((j) => j.i)].filter((i) => !i.checked);
    for (const i of ours) i.checked = true;
  })));
  box.addEventListener("input", mark);
  mark();
  words.append(el("small", null, "For the people who help run the club"));
  /* The jobs (0060; design/club-life.jpg, screen 15): not offered while the database has no word of them. */
  const jobs = "board" in m ? [["board", "Executive board", "Make fundraisers, approve hours"], ["purchaser", "Team purchaser", "Run team orders, move deadlines"], ["on_team", "Competition team", "Has hours to do each quarter"]].map(([k, text, sub]) => {
    const l = el("label", "cl-set"), w = el("span", null, text), i = el("input");
    w.append(el("small", null, sub));
    i.type = "checkbox";
    i.checked = Boolean(m[k]);
    l.append(w, i);
    return { k, l, i };
  }) : [], job = (k) => jobs.find((j) => j.k === k)?.i.checked, who = el("div", "tm-job");
  who.append(headOf(m), ...(m.title ? [el("span", "cl-role cl-role--title", m.title)] : []));
  tick.type = "checkbox";
  tick.checked = Boolean(m.can_lock);
  lock.append(words, tick);
  msg.setAttribute("role", "status");
  save.type = "submit";
  const send = async (title, can, from) => {
    from.disabled = true;
    let r = (title.trim() || null) === (m.title || null) && can === Boolean(m.can_lock) ? { ok: true } : await gameCall("set_title", { p_club: id, p_username: m.username, p_title: title, p_can_lock: can });
    if (r?.ok) [m.title, m.can_lock] = [title.trim() || null, can];
    if (r?.ok && jobs.some((j) => j.i.checked !== Boolean(m[j.k]))) r = await gameCall("set_jobs", { p_club: id, p_username: m.username, p_board: job("board"), p_purchaser: job("purchaser"), p_team: job("on_team") });
    from.disabled = false;
    if (!r?.ok) return (msg.textContent = TITLE_NO[r?.why] || "That didn't go through. Try again in a minute.");
    did();
  };
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    send(box.value, tick.checked, save);
  });
  f.append(who, label, picks, ...jobs.map((j) => j.l), lock, ...(jobs.length ? [el("p", "note", "Picking a position checks its boxes. The boxes are what give someone the job, so change them if you need to.")] : []), msg, save);
  if (m.title) f.append(button("Take the title away", "btn btn--plain sf-wide", (e) => (takeBack(), send("", tick.checked, e.currentTarget))));
  f.append(button("Cancel", "btn btn--plain sf-wide", close));
  return [f];
}

/* ---------- my own name in the club (0064) ---------- */

/* What typing it means, with a line more for someone under 18. */
let young = false;
/* Under 18, what the club will see is shown as it's typed: nothing can tell a surname that was typed first. */
function nameNote(which) {
  const at = $(`${which}-note`), sees = $(`${which}-sees`), box = $(which === "my-name" ? "my-name-in" : which);
  at.textContent = NAME_NOTE;
  sees.hidden = true;
  myProfile().then((p) => {
    young = Boolean(p) && p.age_band !== "18+";
    if (!young) return;
    at.textContent = `${NAME_NOTE} ${YOUNG_NOTE}`;
    box.oninput = () => {
      const w = firstWord(box.value);
      sees.hidden = !w;
      sees.textContent = w ? `The club will see: ${w}` : "";
    };
    box.oninput();
  }).catch(() => {});
}
function badName(box, msg, why) {
  msg.textContent = NAME_NO[why] || "That didn't go through. Try again in a minute.";
  box.focus();
}
let renaming = null; // the club whose name is being changed
function drawMyName() {
  const { id, name, held } = club, ask = held.mine === null, form = $("my-name"), was = form.dataset.club;
  if (renaming !== id) renaming = null;
  $("rename").hidden = !held.mine;
  form.hidden = !ask && renaming !== id;
  if (form.hidden) return;
  form.dataset.club = id;
  $("my-name-h").textContent = ask ? "What's your name?" : "Change my name";
  $("my-name-for").textContent = clubs.length > 1 ? `Your name in ${name}` : "Your name in this club";
  $("my-name-no").hidden = ask;
  if (was !== String(id)) {
    $("my-name-in").value = held.mine || "";
    $("my-name-msg").textContent = "";
    nameNote("my-name");
  }
}
function closeMyName() {
  renaming = null;
  delete $("my-name").dataset.club;
  drawMyName();
}
$("rename").addEventListener("click", () => {
  renaming = club.id;
  drawMyName();
  $("my-name").scrollIntoView({ block: "center" });
  $("my-name-in").focus();
});
$("my-name-no").addEventListener("click", () => {
  closeMyName();
  $("rename").focus();
});
$("my-name").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { id, name } = club, save = $("my-name").querySelector('[type="submit"]'), typed = $("my-name-in").value.trim();
  if (!typed) return badName($("my-name-in"), $("my-name-msg"), "empty");
  save.disabled = true;
  const r = await gameCall("set_club_name", { p_club: id, p_name: typed }).catch(() => null);
  save.disabled = false;
  if (!r?.ok) return club?.id === id ? badName($("my-name-in"), $("my-name-msg"), r?.why) : null;
  if (current !== id) return;
  delete $("my-name").dataset.club;
  renaming = null;
  await open(id);
  if (club?.id !== id) return;
  $("roster-msg").textContent = `You now show as ${young ? firstWord(r.name) : r.name} in ${name}.`;
  $("rename").focus({ preventScroll: true });
});

/* ---------- one link for the whole club ---------- */

const picker = (text, options, value) => {
  const row = el("label", "cl-set"), s = el("select");
  s.append(...options.map(([v, t]) => new Option(t, v, false, v === value)));
  row.append(el("span", null, text), s);
  return [row, s];
};
let remake = false; // the president is choosing again, with a link already made
async function drawLink() {
  const box = $("link");
  box.hidden = club.role !== "admin";
  if (box.hidden) return;
  const msg = el("p", "note"), { id } = club;
  msg.setAttribute("role", "status");
  const act = async (b, name, args) => {
    b.disabled = true;
    const r = await gameCall(name, { p_club: id, ...args });
    b.disabled = false;
    if (!r?.ok) return (msg.textContent = r?.why === "limit" ? "That's the most for today. Try again tomorrow." : "That didn't go through. Try again in a minute.");
    if (current !== id) return;
    remake = false;
    await open(id);
    $("club-h").focus({ preventScroll: true });
  };
  const l = club.link;
  if (!l || remake) {
    const c = el("section", "card"), [d, days] = picker("Works for", [[1, "1 day"], [7, "7 days"], [14, "14 days"], [30, "30 days"]], 14), [m, most] = picker("How many can join", [10, 25, 60, 100, 200].map((n) => [n, String(n)]), 60);
    const a = el("label", "cl-set"), yes = el("input");
    yes.type = "checkbox";
    yes.checked = true;
    a.append(el("span", null, "I say yes to each person"), yes);
    const h = el("h2", null, "Invite everyone");
    c.append(h, d, m, a);
    const make = button(l ? "Make a new link" : "Make the link", "btn sf-wide", () => act(make, "make_club_link", { p_days: +days.value, p_most: +most.value, p_ask: yes.checked }));
    const warn = el("p", "note", "One link for the whole club: paste it in your group chat, or one email.");
    yes.addEventListener("change", () => (warn.textContent = yes.checked ? "One link for the whole club: paste it in your group chat, or one email." : "Anyone who gets this link joins right away and sees the members' names, even if someone else passed it on to them."));
    box.replaceChildren(c, warn, msg, make, ...(l ? [el("p", "note", "The link you have now stops working."), button("Keep the one I have", "btn btn--plain sf-wide", () => ((remake = false), drawLink()))] : []));
    return;
  }
  const url = clubLink(l.code), c = el("section", "card stack fr-code"), canvas = linkCode(), row = shareRow(l.code, "Copy", msg), set = el("section", "card");
  c.append(el("h2", "sr", "The club's link"), canvas, el("p", "cl-link", url.replace(/^https?:\/\//, "")), el("p", "note sf-center", "Or type this code when making an account, or on the Club page:"), el("p", "cl-code", spaced(l.code)), row, msg);
  const line = (a, b) => {
    const p = el("p", "cl-set");
    p.append(el("span", null, a), el("span", null, b));
    return p;
  };
  set.append(line("Works until", new Date(l.until).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })), l.used == null ? line("How many can join", String(l.most)) : line("Used by", `${l.used} of ${l.most}`), line("I say yes to each person", l.ask ? "Yes" : "No, they join right away"));
  const off = button("Turn this link off", "btn btn--plain sf-wide", () => act(off, "end_club_link"));
  box.replaceChildren(c, set, button("Make a different link", "btn btn--plain sf-wide", () => ((remake = true), drawLink())), off);
  const { drawCode } = await import("./friends/qr.js");
  drawCode(canvas, l.code, "club");
}

function linkCode() {
  const canvas = el("canvas", "fr-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "The club's link as a QR code");
  return canvas;
}
function shareRow(code, copy, msg) {
  const url = clubLink(code), row = el("div", "sf-btns"), { name } = club;
  row.append(button(copy, "btn btn--plain", async () => {
    msg.textContent = (await navigator.clipboard?.writeText(url).then(() => true, () => false)) ? "Copied. Paste it in your club's group chat." : `This device didn't let the page copy. Here it is: ${url.replace(/^https?:\/\//, "")}`;
  }), ...(navigator.share ? [button("Share", "btn", () => navigator.share({ title: name, text: `Join ${name} on Skate Lodge`, url }).catch(() => {}))] : []));
  return row;
}

/* ---------- a new club: ready to share, and what waits for Skate Lodge's check ---------- */

async function drawReady() {
  if (Number.isSafeInteger(club.general)) $("ready-hello").href = `/messages#c=${club.general}`;
  (setup ||= setupStep()).then((step) => {
    $("ready-setup").hidden = !step;
    if (step) $("ready-setup").href = `/first-day#${step}`;
  });
  const l = club.link, box = $("ready-link");
  if (!l) return box.replaceChildren(el("p", "note", "Your link has run out."), button("Make a new one", "btn sf-wide", () => (location.hash = "#invite")));
  const canvas = linkCode(), msg = el("p", "note");
  msg.setAttribute("role", "status");
  box.replaceChildren(el("h2", "sr", "Share the club's link"), canvas, el("p", "cl-code cl-code--box", spaced(l.code)), shareRow(l.code, "Copy link", msg), msg);
  const { drawCode } = await import("./friends/qr.js");
  drawCode(canvas, l.code, "club");
}
let drawnCheck = null; // whose web page is in the box
function drawCheck() {
  const line = (mark, text, small) => {
    const li = el("li"), i = el("i", mark === "✓" ? "cl-tick" : "cl-tick cl-tick--wait"), b = el("b", null, text);
    i.append(mark === "✓" ? mark : icon("sessions"));
    i.setAttribute("aria-hidden", "true");
    if (small) b.append(el("small", null, small));
    li.append(i, b);
    return li;
  };
  $("works-now").replaceChildren(line("✓", "Members, titles and channels"), line("✓", "Your link and code"), ...(club.checked ? [line("✓", "Locked channels")] : []));
  $("works-h").textContent = club.checked ? "Once four people have joined" : "After Skate Lodge checks your club";
  $("works-later").replaceChildren(line("later", "Members under 18", club.checked ? null : "And four people have joined"), ...(club.checked ? [] : [line("later", "Locked channels")]));
  $("page-form").hidden = Boolean(club.checked);
  if (drawnCheck !== club.id) {
    drawnCheck = club.id;
    $("page-url").value = (club.page || "").replace(/^https:\/\//, "");
    $("page-msg").textContent = "";
  }
}
$("ready").querySelector('a[href="/club"]').addEventListener("click", (e) => {
  e.preventDefault();
  history.replaceState(null, "", location.pathname);
  view();
});
$("page-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const b = $("page-form").querySelector("button"), { id, name } = club;
  b.disabled = true;
  const r = await gameCall("set_club_page", { p_club: id, p_page: $("page-url").value });
  b.disabled = false;
  if (r?.ok && club?.id === id) club.page = r.page;
  $("page-msg").textContent = about({ id, name }, r?.ok ? "Sent. Skate Lodge will look at it." : r?.why === "page" ? "That doesn't look like a web page. Try it like this: yourclub.org" : r?.why === "limit" ? "That's the most for today. Try again tomorrow." : "That didn't go through. Try again in a minute.");
});

/* ---------- who asked to join ---------- */

let asksFor = null; // whose list it is: someone may have asked two clubs
function drawAsks() {
  const had = new Map(asksFor === club.id ? [...$("asks-list").querySelectorAll("input")].map((i) => [i.value, i.checked]) : []);
  asksFor = club.id;
  const since = (t) => {
    const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
    return n <= 0 ? "asked today" : n === 1 ? "asked yesterday" : `asked ${n} days ago`;
  };
  $("asks-list").replaceChildren(...(club.asks || []).map((p) => {
    const l = el("label", "cl-ask"), i = el("input"), name = club.held.asks.get(p.username), who = el("span", "sf-who", name || p.username);
    i.type = "checkbox";
    i.value = p.username;
    i.checked = had.get(p.username) ?? true;
    i.addEventListener("change", asksWords);
    who.append(el("span", null, `${name ? p.username : "No name given"} · ${since(p.at)}`));
    l.append(headOf(p), who, i);
    return l;
  }));
  $("asks-list").hidden = !club.asks?.length;
  if (!club.asks?.length) $("asks-msg").textContent ||= "Nobody is waiting.";
  asksWords();
}
const ticked = (on) => [...$("asks-list").querySelectorAll("input")].filter((i) => i.checked === on).map((i) => i.value);
function asksWords() {
  const yes = ticked(true).length, no = ticked(false).length;
  $("asks-yes").hidden = !yes;
  $("asks-yes").textContent = no || yes === 1 ? `Let ${yes} in` : `Let all ${yes} in`;
  $("asks-no").hidden = !no;
  $("asks-no").textContent = `Say no to ${no === 1 ? "the 1" : `the ${no}`} unchecked`;
}
async function decide(yes, no, from) {
  const { id, name } = club;
  from.disabled = true;
  const r = await gameCall("decide_asks", { p_club: id, p_yes: yes, p_no: no });
  from.disabled = false;
  $("asks-msg").textContent = about({ id, name }, !r?.ok ? "That didn't go through. Try again in a minute." : yes.length ? `${r.n} ${r.n === 1 ? "person is" : "people are"} in the club now.` : "Done. They aren't told.");
  if (!r?.ok || current !== id) return;
  await open(id);
  $("club-h").focus({ preventScroll: true });
}
$("asks").addEventListener("submit", (e) => {
  e.preventDefault();
  const yes = ticked(true);
  if (yes.length) decide(yes, [], $("asks-yes"));
});
$("asks-no").addEventListener("click", () => decide([], ticked(false), $("asks-no")));

/* ---------- how the club signs its posts ---------- */

let logos = 0; // a number for each picture picked, so the preview never shows an older one
let logo = null; // null: as it is; "": taken away; otherwise the new one
let signFor = null; // the club the form is for
function drawSign(fresh) {
  if (fresh || signFor?.id !== club.id) {
    signFor = { id: club.id, name: club.name };
    logo = null;
    $("sign-short").value = club.short || "";
    $("sign-msg").textContent = "";
  }
  const name = $("sign-short").value.trim() || club.name, has = logo === null ? club.logo : logo;
  $("sign-logo").replaceChildren(logo ? logoOf({ name, logo: logos }, "new", async () => ({ ok: true, jpeg: logo }), "cl-logo--big") : logoOf({ name, logo: has || null }, club.id, () => askServer("logo", { club: club.id }), "cl-logo--big"));
  $("sign-off").hidden = !has;
}
$("sign-short").addEventListener("input", () => drawSign(false));
$("sign-pick").addEventListener("click", () => $("sign-file").click());
$("sign-off").addEventListener("click", () => {
  logo = "";
  drawSign(false);
  $("sign-pick").focus();
});
$("sign-file").addEventListener("change", async () => {
  const [file] = $("sign-file").files;
  $("sign-file").value = "";
  if (!file) return;
  const form = signFor;
  try {
    const picked = await shrink(file, { side: 256, square: true, most: 60000 });
    if (signFor !== form) return;
    logo = picked;
    logos++;
    $("sign-msg").textContent = "Tap Save to use it.";
  } catch {
    if (signFor !== form) return;
    $("sign-msg").textContent = "That picture couldn't be opened. Try another one.";
  }
  drawSign(false);
});
$("sign").addEventListener("submit", async (e) => {
  e.preventDefault();
  const b = $("sign-save"), form = signFor;
  b.disabled = true;
  const r = await askServer("sign", { club: form.id, short: $("sign-short").value, logo });
  b.disabled = false;
  if (!r?.ok) return ($("sign-msg").textContent = about(form, { short: "Short names are 2 to 12 letters, numbers and spaces.", word: "Choose a different short name.", photo: "That picture couldn't be used. Try another one.", limit: "That's the most for today. Try again tomorrow." }[r?.why] || "That didn't go through. Try again in a minute."));
  if (signFor === form) logo = null;
  $("sign-msg").textContent = about(form, "Saved.");
  reopen(form.id);
});

/* ---------- invites for one person ---------- */

/* One invite per tap: a double tap made two live codes and stacked two sheets (bug hunt, 2026-12-04). */
let inviting = false;
async function invite(id, role, myRole, opener) {
  const { name } = club;
  if (inviting) return;
  inviting = true;
  if (opener) opener.disabled = true;
  const r = await gameCall("make_club_invite", { p_club: id, p_role: role }).finally(() => {
    inviting = false;
    if (opener) opener.disabled = false;
  });
  if (!r?.ok) return ($("invite-msg").textContent = about({ id, name }, r?.why || "That didn't go through. Try again in a minute."));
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
  const note = role === "skater" && myRole === "coach" ? `They'll be your student when they join ${name}.` : `They join ${name} when they use it.`;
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

/* The first-day setup, for someone whose code took them past it (firstday/model.js). Read from this device once the account's
   records have had a moment to come down, so someone with it all on another phone isn't asked. */
async function setupStep() {
  try {
    const [{ afterJoining, readFirstDay }, { doneNow }] = await Promise.all([import("./firstday/model.js"), import("./home/firstday.js"), Promise.race([autoSync().catch(() => {}), new Promise((r) => setTimeout(r, 2500))])]);
    return afterJoining(readFirstDay(), doneNow());
  } catch {
    return null;
  }
}
let setup = null; // asked for while the join card is read, so it's here once it's needed
let offered = false;
/* "Not now" to the setup is kept, so Home doesn't open it a moment later (the separate review, 2026-12-23). */
function notNow() {
  if (offered) import("./firstday/model.js").then((m) => m.writeFirstDay({ notNow: true })).catch(() => {});
  offered = false;
}
async function offerSetup() {
  const step = await (setup ||= setupStep());
  offered = Boolean(step);
  $("joined-setup").hidden = $("joined-next").hidden = !step;
  $("joined-ok").classList.toggle("btn--plain", Boolean(step));
  if (step) $("joined-setup").href = `/first-day#${step}`;
  if (!$("joined").hidden) (step ? $("joined-setup") : $("joined-ok")).focus();
}

/* A code from a link, or typed. The club's own link shows whose it is first, and joining is a tap; an invite for one
   person joins at once, unless it waited here through a sign-in in another tab (here is false), which asks first too. */
async function meet(code, here = true) {
  $("club-h").textContent = "Join a club";
  const r = await gameCall("see_club_link", { p_code: code });
  $("meet-msg").textContent = "";
  /* No answer, or too many tries: the code is kept, and nothing says it's dead. */
  if (!r || r.error || r.why === "limit") return waits(r, () => meet(code, here));
  if (!r.ok && here) return join(code);
  /* The code is kept until it's used, dead, or turned down: a phone that reloaded the page before Join was tapped lost
     the club (sweep 4, 2026-12-25). */
  if (r?.ok && r.in) {
    forgetClubCode();
    current = r.id;
    const mine = await gameCall("my_clubs");
    $("meet").hidden = true; // "Can't reach your account" had stayed above the club
    return mine && !mine.error ? show(mine) : explainNeed({ failed: true });
  }
  setup ||= setupStep();
  $("page").hidden = true;
  $("meet").hidden = false;
  $("meet-real").hidden = !(r?.ok && r.checked);
  $("meet-wait").hidden = !r?.wait;
  $("meet-yes").hidden = false;
  $("meet-logo").replaceChildren(...(r?.ok ? [logoOf({ name: r.sign, logo: r.logo }, r.id, () => askServer("logo", { club: r.id, code }), "cl-logo--big")] : []));
  $("meet-h").textContent = r?.ok ? r.club : "You have a club invite";
  $("meet-p").textContent = r?.ok ? "You'll join as a skater." : "Members see your username, never your email or age.";
  $("meet-as").hidden = !r?.ok || Boolean(r.wait);
  if (!$("meet-as").hidden) nameNote("meet-name");
  if (r?.wait) return notYet(r, code);
  $("meet-yes").textContent = r?.ok && r.ask ? "Ask to join" : "Join";
  $("meet-yes").onclick = async () => {
    if (!r?.ok) return ($("meet").hidden = true), join(code);
    const name = $("meet-name").value.trim();
    if (!name) return badName($("meet-name"), $("meet-msg"), "empty");
    $("meet-yes").disabled = true;
    const j = await gameCall("use_club_link", { p_code: code, p_name: name });
    $("meet-yes").disabled = false;
    if (j?.why === "young") return meet(code, here);
    if (j?.why === "name") return badName($("meet-name"), $("meet-msg"), "name");
    if (j?.ok || j?.why === "code") forgetClubCode();
    if (!j?.ok) return ($("meet-msg").textContent = j?.why === "limit" ? "That's the most tries for today." : j?.why === "code" ? "This link doesn't work any more. Ask the club for a new one." : "That didn't go through. Try again in a minute.");
    $("meet").hidden = true;
    $("joined").hidden = false;
    joinedId = j.joined ? j.id : null;
    $("joined-title").textContent = j.joined ? `You're in ${j.club}` : `You asked to join ${j.club}`;
    $("joined-note").textContent = j.joined ? "As a skater." : "Its president will look at it soon. The club shows here once you're in.";
    $("joined-ok").textContent = j.joined ? "See your club" : "Not now";
    await offerSetup();
    if ($("joined-setup").hidden && !j.joined) $("joined-ok").textContent = "OK";
  };
  $("meet-h").tabIndex = -1;
  $("meet-h").focus();
}
$("meet-name").addEventListener("keydown", (e) => e.key === "Enter" && !e.isComposing && !$("meet-yes").disabled && $("meet-yes").click());
function waits(r, again) {
  $("page").hidden = $("meet-real").hidden = $("meet-wait").hidden = $("meet-as").hidden = true;
  $("meet").hidden = $("meet-yes").hidden = false;
  $("meet-logo").replaceChildren();
  $("meet-h").textContent = "Your invite is waiting";
  $("meet-p").textContent = r?.why === "limit" ? "That's the most tries for today. Open the link again tomorrow." : "Can't reach your account right now. Check your signal and try again.";
  $("meet-yes").textContent = "Try again";
  $("meet-yes").disabled = false;
  /* Once at a time: a second tap used the same invite again and said it didn't work, over "You're in". */
  $("meet-yes").onclick = async () => {
    $("meet-yes").disabled = true;
    try {
      await again();
    } finally {
      $("meet-yes").disabled = false;
    }
  };
}
/* Someone under 18, at a club Skate Lodge hasn't checked. Nobody in the club is told (0058). */
function notYet(r, code) {
  $("meet-p").textContent = r.checked ? "This club is new. You can ask to join once a few more people have." : "This club is new. You can ask to join once Skate Lodge has checked it's real.";
  const told = async () => {
    $("meet-yes").hidden = true;
    $("meet-msg").textContent = "We'll tell you here when it's ready. Look for the bell.";
    const step = await (setup ||= setupStep());
    if (!step || $("meet").hidden) return;
    offered = true;
    $("meet-yes").hidden = false;
    $("meet-yes").textContent = "Next: set up your skating";
    $("meet-yes").onclick = () => (location.href = `/first-day#${step}`);
  };
  $("meet-yes").textContent = "Tell me when it's ready";
  $("meet-yes").onclick = async () => {
    $("meet-yes").disabled = true;
    const w = await gameCall("wait_for_club", { p_code: code });
    $("meet-yes").disabled = false;
    if (!w?.ok) return ($("meet-msg").textContent = w?.why === "limit" ? "That's the most tries for today." : "That didn't go through. Try again in a minute.");
    forgetClubCode();
    ringPush(); // the owner hears that someone waits, never who
    told();
  };
  if (r.waiting) forgetClubCode(), told();
  $("meet-h").tabIndex = -1;
  $("meet-h").focus();
}
$("meet-no").addEventListener("click", async () => {
  notNow();
  forgetClubCode();
  $("meet").hidden = $("meet-wait").hidden = true;
  const mine = await gameCall("my_clubs");
  if (!mine || mine.error) return explainNeed({ failed: Boolean(mine?.error) });
  show(mine);
});

/* The club the invite joined, by the id use_club_invite answers: two clubs may share a name (sweep, 2026-12-13). */
let joinedId = null;
async function join(code, again = false) {
  const r = await gameCall("use_club_invite", { p_code: code }).catch(() => null);
  /* No answer: the code is kept, and nothing says it's dead (sweep, 2026-12-23). */
  if (!r || r.error) {
    keepClubCode(code);
    return waits(null, () => (($("meet").hidden = true), join(code, true)));
  }
  forgetClubCode();
  $("page").hidden = $("meet").hidden = true;
  $("joined").hidden = false;
  $("joined-ok").textContent = "See your club";
  joinedId = r?.ok ? r.id ?? null : null;
  if (r?.ok) {
    $("joined-title").textContent = `You're in ${r.club}`;
    $("joined-note").textContent = r.coach
      ? `With ${r.coach} as your coach. They can't see any of your practice until you turn it on in your account.`
      : r.role === "admin" ? "You're its president." : `As a ${r.role}.`;
  } else {
    $("joined-title").textContent = "That invite didn't work";
    $("joined-note").textContent = r?.why === "young" ? "This club is new, and Skate Lodge hasn't checked it yet. Keep the code and try it again in a few days." : r?.why === "limit" ? "That's the most tries for today." : again ? "It may have worked just before you lost signal. See your club to check. If you aren't in it, ask for a new one." : "Invites work once, for 7 days. Ask for a new one.";
  }
  $("joined-setup").hidden = $("joined-next").hidden = true;
  $("joined-ok").classList.remove("btn--plain");
  $("joined-ok").focus();
  if (r?.ok) await offerSetup();
}
/* "See your club" opens the club just joined, not the one open before (bug hunt, 2026-12-04). With no signal now, it
   says so: a null answer hid the whole page. */
$("joined-ok").addEventListener("click", async () => {
  if ($("joined-ok").textContent === "Not now") notNow();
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
  meet(code);
});

/* ---------- leaving ---------- */

/* One request at a time: a second tap on the way out was refused, and said "You couldn't leave" after leaving. */
let leaving = false;
$("leave").addEventListener("click", async () => {
  if (leaving) return;
  const c = clubs.find((x) => x.id === (club?.id ?? current)); // the one on the screen
  if (!c || !confirm(`Leave ${c.name}? Any coaching there ends too.`)) return;
  /* Refused (the president, while others are still in the club: second look, 2026-12-05): say why, and stay. */
  leaving = true;
  let r = null;
  try {
    r = await gameCall("leave_club", { p_club: c.id });
  } finally {
    leaving = false;
  }
  if (!r || r.error || r.ok === false) {
    $("leave-msg").textContent = about(c, r?.why || (r?.error ? "Couldn't reach your account. Try again in a minute." : "You couldn't leave the club right now."));
    return;
  }
  ringSweep(); // coaching in the club ends, and any clips sent within it
  $("leave-msg").textContent = "";
  if (current === c.id) current = null;
  const mine = await gameCall("my_clubs");
  if (!mine || mine.error) {
    $("page").hidden = true;
    return explainNeed({ failed: Boolean(mine?.error) });
  }
  show(mine);
});

start();
/* Left open overnight: "Tomorrow", "Closes today" (by the club's own day), "asked today" (by this device's) and the challenge
   move on. */
onNewDay(() => {
  if (!club) return;
  if (at === "asks") drawAsks();
  const { id } = club;
  whenClear().then(() => current === id && challengeOf(id));
  return drawLife(id, () => current === id, club.members.length, { again: true });
}, () => `${todayISO()} ${placeInTime(Date.now()).day}`);
