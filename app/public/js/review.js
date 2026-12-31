/* The owner's review page (the owner approved the drawing, 2026-11-30): every account with open reports, and every
   paused one, from the database's review_reports(), which answers only the owner. Counts and reasons, never who
   reported. Text only: names and notes never go on the page as markup. */

import { pwCodeForm } from "./account/pwcode.js";
import { gameCall } from "./account/auto.js";
import { goIcon } from "./frame/icons.js";
import { showNeed, needWhy } from "./account/need.js";
import { ask } from "./messages/api.js";
import { pictureUrl } from "./messages/pictures.js";
import { loadSkills } from "./practice/skills.js";
import { askFirst } from "./frame/ask.js";

const $ = (id) => document.getElementById(id);
const REASON = { "under-13": "Seems under 13", unkind: "Unkind or bullying", pretending: "Pretending to be someone", name: "A bad skater name", other: "Something else" };
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
/* A full time is shown on the phone's own calendar; a bare date (YYYY-MM-DD) as that day. */
const day = (d) => {
  if (!d) return "";
  const s = String(d);
  return (s.length > 10 ? new Date(s) : new Date(`${s}T12:00:00`)).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

let counts = {}; // how many reports about each account hold messages (0054)

async function load() {
  /* The counts are asked for only once the owner's list has answered: anyone else is refused once, not twice (2026-12-28). */
  const v = await gameCall("review_reports"), held = Array.isArray(v?.accounts) ? await gameCall("reported_message_counts").catch(() => null) : null;
  counts = held && !held.error ? held : {};
  $("loading").hidden = true;
  if (!v || v.error || !Array.isArray(v.accounts)) return void showNeed(needWhy()); // a non-owner's call fails too, so only no signal says "away"
  $("pw").hidden = false; // the owner's only: anyone who opened this address saw the form, though the database refuses them (2026-12-26)
  const open = v.accounts.filter((a) => !a.paused).length;
  $("summary").hidden = false;
  $("summary").replaceChildren(el("b", null, String(open)), `${open === 1 ? "account" : "accounts"} with open reports`);
  $("accounts").replaceChildren(...v.accounts.map(card));
  $("done").hidden = !v.done?.length;
  $("done-list").replaceChildren(...(v.done || []).map((d) => el("li", null, `${day(d.at)} · ${d.action.replace("new-password", "password")} ${d.username}`)));
  return true;
}

function card(a) {
  const c = el("section", `card stack sf-acct${a.skaters >= 3 && !a.paused ? " is-hot" : ""}`);
  const top = el("div", "sf-person");
  const av = el("span", "sf-av", String(a.username || "?").slice(0, 1).toUpperCase());
  if (/^#[0-9a-f]{6}$/.test(a.colour || "")) av.style.setProperty("--c", a.colour);
  const who = el("span", "sf-who", a.username);
  const band = a.age_band === "18+" ? "18 and over" : "13 to 17";
  who.append(el("span", null, a.paused ? `${band} · paused ${day(a.paused)}, deleted ${day(a.deleted_on)}` : `${band} · account since ${day(a.since)}`));
  const pill = a.paused
    ? el("span", "sf-pill sf-pill--b", "Paused")
    : el("span", `sf-pill ${a.skaters >= 3 ? "sf-pill--c" : "sf-pill--g"}`, `${a.skaters} ${a.skaters === 1 ? "skater" : "skaters"}`);
  top.append(av, who, pill);
  c.append(top);

  const reasons = Object.entries(a.reasons || {});
  if (reasons.length) {
    const row = el("div", "sf-reasons-row");
    for (const [k, n] of reasons) row.append(el("span", `sf-pill ${k === "under-13" ? "sf-pill--g" : k === "other" ? "sf-pill--b" : "sf-pill--c"}`, `${REASON[k] || k} × ${n}`));
    c.append(row);
  }
  for (const note of a.notes || []) c.append(el("p", "sf-quote", `"${note}"`));
  if (a.skater_names?.length) c.append(el("p", "sf-quote", `Skater names reported: ${a.skater_names.join(", ")}`));
  if (a.skater_names?.length) c.append(el("p", "note", a.skater_name ? `Its name now: ${a.skater_name}` : "It has no name now."));
  if (a.first) c.append(el("p", "note", `First report ${day(a.first)} · newest ${day(a.newest)}`));

  if (counts[a.username]) c.append(reported(a.username, counts[a.username]));

  const acts = el("div", "cluster");
  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");
  const act = (label, cls, fn, sure) => {
    const b = el("button", `btn btn--small ${cls}`, label);
    b.type = "button";
    b.addEventListener("click", async () => {
      if (!(await askFirst(b, ...sure))) return;
      b.disabled = true;
      const r = await gameCall(fn, { p_username: a.username });
      if (!r?.ok) {
        b.disabled = false;
        return (msg.textContent = "That didn't go through. Try again in a minute.");
      }
      load();
    });
    return b;
  };
  /* "Seems under 13" deletes at once, paused or not: a paused card offered only Reopen, which clears the reports, so the
     account waited 30 days (bug hunt, 2026-12-04). delete_under_13 works on a paused account too. */
  const under13 = () => act("Delete now (under 13)", "btn--warn", "delete_under_13", [`Delete ${a.username} and everything in it now?`, "This can't be undone.", "Delete now"]);
  if (a.skater_name) acts.append(act("Take the name down", "", "take_down_skater_name", [`Take down the skater name ${a.skater_name}?`, `${a.username} can choose another. The reports stay until you dismiss them.`, "Take it down"]));
  if (a.paused) {
    if (a.reasons?.["under-13"]) acts.append(under13());
    acts.append(act("Reopen", "btn--plain", "reopen_account", [`Reopen ${a.username}?`, "Their reports are cleared.", "Reopen"]));
  } else {
    if (a.reasons?.["under-13"]) acts.append(under13());
    acts.append(act("Pause account", "", "close_account", [`Pause ${a.username}?`, "Nothing in it works until you reopen it, and it's deleted in 30 days.", "Pause"]));
    acts.append(act("Dismiss", "btn--plain", "dismiss_reports", [`Dismiss the reports about ${a.username}?`, "Their notes are deleted.", "Dismiss"]));
  }
  c.append(acts, msg);
  return c;
}

/* Only what was reported, opened by the server, and each opening written down first (MESSAGES.md). */
function reported(username, n) {
  const box = el("div", "stack"), b = el("button", "btn btn--plain btn--small", `Open the reported ${n === 1 ? "message" : `messages (${n} reports)`}`), note = el("p", "note", "Each time you open them is written down.");
  b.type = "button";
  note.setAttribute("role", "status");
  b.addEventListener("click", async () => {
    b.disabled = true;
    const r = await ask("reported", { username });
    b.disabled = false;
    if (!r.ok) return (note.textContent = "They couldn't be opened. Try again in a minute.");
    const said = (m) => (m.broken ? "(can't be opened)" : `${m.words || ""}${m.deleted ? " (deleted)" : ""}`);
    box.replaceChildren(...r.reports.map((items) => {
      const q = el("div", "sf-quote");
      for (const m of items) {
        const p = el("p", null, `${m.from}, ${new Date(m.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}: ${said(m)}${m.forwarded ? ` [forwarded from ${m.forwarded.from}: ${said(m.forwarded)}]` : ""}`);
        if (m.official) p.append(" [posted as the club]");
        if (m.picked) p.prepend(el("b", null, "Reported · "));
        q.append(p, ...[m.photo && photo(m.id), m.forwarded?.photo && photo(m.forwarded.photo_id || m.forwarded.id)].filter(Boolean));
      }
      return q;
    }), note);
    note.textContent = "Opened, and written down.";
  });
  box.append(b, note);
  return box;
}

/* A reported photo stays closed until it's asked for. The law's part (MESSAGES.md): if it looks like a child is being
   sexually abused or exploited, it must be reported to NCMEC, and kept for a year. */
function photo(id) {
  const box = el("div", "stack"), note = el("p", "note", "Opening it is written down."), open = el("button", "btn btn--plain btn--small", "Open the photo"), steps = el("details"), keep = el("button", "btn btn--plain btn--small", "Keep a locked copy for a year");
  open.type = "button";
  note.setAttribute("role", "status");
  open.addEventListener("click", async () => {
    open.disabled = true;
    const r = await ask("reported-photo", { id });
    open.disabled = false;
    if (!r.ok || !r.jpeg) return (note.textContent = "It couldn't be opened. It may be deleted already.");
    const i = new Image(), url = pictureUrl(r.jpeg);
    i.alt = "The reported photo";
    i.className = "rv-photo";
    i.src = url;
    i.addEventListener("load", () => URL.revokeObjectURL(url));
    open.replaceWith(i);
    note.textContent = "Opened, and written down.";
  });
  box.append(open, lawSteps("photo", () => gameCall("owner_keep_photo", { p_id: id }), note), note);
  return box;
}

/* What the law asks for, and the locked copy kept for it: the same for a photo and for a coach's video. */
function lawSteps(what, keepIt, note) {
  const steps = el("details"), keep = el("button", "btn btn--plain btn--small", "Keep a locked copy"), go = el("a", null, "report.cybertip.org");
  keep.type = "button";
  go.href = "https://report.cybertip.org";
  go.target = "_blank";
  go.rel = "noopener noreferrer";
  const p = el("p", "note", "Don't save it to this device, share it or send it to anyone. First keep the locked copy with the button below. Then report it right away at ");
  p.append(go, " (or 1-800-843-5678). The law asks for the report as soon as possible, and for the copy to be kept for a year. After that, pause the account.");
  steps.append(el("summary", null, "If it shows a child being abused or exploited"), p, keep);
  keep.addEventListener("click", async () => {
    if (!(await askFirst(keep, `Keep a locked copy of this ${what} for a year?`, "Do this only for a report to NCMEC.", "Keep a locked copy"))) return;
    keep.disabled = true;
    const r = await keepIt();
    keep.disabled = Boolean(r?.ok);
    note.textContent = r?.ok ? "Kept, locked, for a year. Now report it." : "It couldn't be kept. Try again in a minute.";
  });
  return steps;
}

/* Coaches' own videos that a student reported (0066). Each stays closed until it's asked for, which is written down. */
let openStages = [];
async function loadShows() {
  const list = await gameCall("owner_shows");
  if (!Array.isArray(list)) return;
  for (const x of openStages) x.close();
  openStages = [];
  $("shows").hidden = !list.length;
  const skills = list.length ? await loadSkills().catch(() => null) : null;
  $("shows-list").replaceChildren(...list.map((s) => {
    const box = el("div", "stack rv-show"), note = el("p", "note", "Opening it is written down."), open = el("button", "btn btn--plain btn--small", "Open the video"), acts = el("div", "cluster");
    open.type = "button";
    note.setAttribute("role", "status");
    const n = Number(s.reports) || 1, who = el("p", null);
    who.append(el("b", null, `${s.coach} · ${skills?.skills.get(s.skill)?.name || s.skill}`), el("br"), el("span", "note", [
      `reported ${n === 1 ? "once" : `${n} times`}, ${day(s.reported)}`, s.gone && !s.kept && "the coach deleted it, or their account", s.kept ? "off every card, and a locked copy is kept for a year" : s.gone && s.until && `gone for good ${day(s.until)}`].filter(Boolean).join(" · ")));
    open.addEventListener("click", async () => {
      open.disabled = true;
      note.textContent = "Opening…";
      try {
        const [{ clipCall }, { makeStage, controls }] = await Promise.all([import("./coachclip/api.js"), import("./coachclip/view.js")]);
        let still = null;
        const stage = await makeStage({ kind: "video", points: { w: 9, h: 16, fps: 30, from: 0, frames: [] } }, { getUrl: async () => { const r = await clipCall("show-reported", { id: s.id }); still = r?.still; return r?.url; } });
        openStages.push(stage);
        stage.setBones(false);
        const c = controls(stage);
        c.querySelector(".chip")?.remove();
        open.replaceWith(stage.el, c);
        /* The small picture a student sees before the video plays comes from the coach's phone on its own: look at both. */
        if (typeof still === "string" && /^[A-Za-z0-9+/=]+$/.test(still)) {
          const pic = Object.assign(new Image(), { alt: "The small picture shown before it plays", className: "rv-still", src: `data:image/jpeg;base64,${still}` });
          c.after(el("p", "note", "The small picture students see before it plays:"), pic);
        }
        stage.fit();
        await stage.seek(0);
        note.textContent = "Opened, and written down.";
      } catch {
        open.disabled = false;
        note.textContent = "It couldn't be opened. It may be deleted already.";
      }
    });
    const act = (label, sure, del) => {
      const b = el("button", "btn btn--plain btn--small", label);
      b.type = "button";
      b.addEventListener("click", async () => {
        if (!(await askFirst(b, ...sure))) return;
        const r = await gameCall("owner_show_done", { p_id: s.id, p_delete: del });
        if (r?.ok) return loadShows();
        note.textContent = "That didn't go through. Try again in a minute.";
      });
      return b;
    };
    if (!s.gone) acts.append(act("Nothing wrong with it", ["Close the reports on this video?", `${s.coach}'s other students keep it.`, "Close them"], false));
    if (!s.kept) acts.append(act("Delete it", s.gone ? ["Delete this video for good now?", null, "Delete it"] : ["Take this video from every student's card?", `${s.coach} isn't told why.`, "Take it away"], true));
    box.append(who, open, acts, lawSteps("video", () => gameCall("owner_keep_show", { p_id: s.id }).then((r) => (r?.ok && acts.remove(), r)), note), note);
    return box;
  }));
}

/* A member's own photo that someone in their club reported (0091). It's hidden from everyone until this is decided, and stays
   closed here until it's asked for, which is written down. */
async function loadFaces() {
  const list = await gameCall("owner_club_photos").catch(() => null);
  if (!Array.isArray(list)) return;
  $("faces").hidden = !list.length;
  $("faces-list").replaceChildren(...list.map((f) => {
    const box = el("div", "stack rv-show"), who = el("p", null), note = el("p", "note", "Opening it is written down."), open = el("button", "btn btn--plain btn--small", "Open the photo"), acts = el("div", "cluster");
    who.append(el("b", null, f.username), el("br"), el("span", "note", `${f.club} · reported ${day(f.at)}`));
    note.setAttribute("role", "status");
    open.type = "button";
    open.addEventListener("click", async () => {
      open.disabled = true;
      const r = await ask("reported-face", { id: f.id }).catch(() => null);
      open.disabled = false;
      if (!r?.ok || !r.jpeg) return (note.textContent = "It couldn't be opened. It may be deleted already.");
      const i = new Image(), url = pictureUrl(r.jpeg);
      i.alt = "The reported photo";
      i.className = "rv-photo";
      i.src = url;
      i.addEventListener("load", () => URL.revokeObjectURL(url));
      open.replaceWith(i);
      note.textContent = "Opened, and written down.";
    });
    const act = (label, sure, down) => {
      const b = el("button", "btn btn--plain btn--small", label);
      b.type = "button";
      b.addEventListener("click", async () => {
        if (!(await askFirst(b, ...sure))) return;
        b.disabled = true;
        const r = await gameCall("owner_club_photo_done", { p_id: f.id, p_down: down }).catch(() => null);
        if (r?.ok) return loadFaces();
        b.disabled = false;
        note.textContent = "That didn't go through. Try again in a minute.";
      });
      return b;
    };
    acts.append(act("Nothing wrong with it", [`Show this photo to ${f.club} again?`, null, "Show it"], false), act("Take it down", ["Take this photo down?", `${f.username} can put up another.`, "Take it down"], true));
    box.append(who, open, acts, lawSteps("photo", () => gameCall("owner_keep_club_photo", { p_id: f.id }), note), note);
    return box;
  }));
}

/* New clubs wait here for a yes (SECURITY.md: a new club and its first president are approved by the owner). */
async function loadClubs() {
  const list = await gameCall("club_requests");
  if (!Array.isArray(list)) return;
  $("club-reqs").hidden = !list.length;
  $("club-req-list").replaceChildren(...list.map((c) => {
    const row = el("div", "sf-person");
    const who = el("span", "sf-who", c.name);
    who.append(el("span", null, `asked by ${c.by} · ${day(c.at)}`));
    const act = (label, cls, yes) => {
      const b = el("button", `btn btn--small ${cls}`, label);
      b.type = "button";
      b.addEventListener("click", async () => {
        if (!(await askFirst(b, ...(yes ? [`Approve ${c.name}?`, `${c.by} becomes its president.`, "Approve"] : [`Decline ${c.name}?`, null, "Decline"])))) return;
        const r = await gameCall("decide_club", { p_id: c.id, p_yes: yes });
        if (r?.why === "taken") alert(TAKEN);
        if (yes && r?.ok) await askSets(b, c);
        loadClubs();
        loadPresidents();
      });
      return b;
    };
    row.append(who, act("Approve", "", true), act("Decline", "btn--plain", false));
    return row;
  }));
}

/* Every club, who runs it, and the owner's two tools for it (the owner, 2026-12-22; 0055). */
async function loadPresidents() {
  const list = await gameCall("owner_clubs").catch(() => null);
  if (!Array.isArray(list)) return;
  drawNew(list.filter((c) => c.checked === false));
  const known = list.filter((c) => c.checked !== false);
  $("clubs").hidden = !known.length;
  $("clubs-list").replaceChildren(...known.map((c) => {
    const box = el("div", "stack rv-club"), who = el("span", "sf-who", c.name), msg = el("p", "note"), form = el("form", "fr-inrow"), name = el("input"), go = el("button", "btn btn--small", "Make president");
    who.append(el("span", null, `${c.president ? `President: ${c.president}` : "No president"} · ${c.members} ${c.members === 1 ? "member" : "members"}${c.paused ? " · Paused" : ""}`));
    msg.setAttribute("role", "status");
    const toggle = (words, now, what, sure = null) => {
      const line = el("label", "check"), on = el("input");
      on.type = "checkbox";
      on.checked = Boolean(now);
      line.append(on, el("span", null, words));
      on.addEventListener("change", async () => {
        if (on.checked && sure && !(await askFirst(on, ...sure))) return (on.checked = false);
        on.disabled = true;
        const r = await gameCall(what, { p_club: c.id, p_on: on.checked }).catch(() => null);
        on.disabled = false;
        if (!r?.ok) on.checked = !on.checked;
        msg.textContent = r?.ok ? "Saved." : "That didn't go through. Try again in a minute.";
      });
      return line;
    };
    const line = toggle("Skaters under 18 can join and chat before it has four members", c.open_small, "owner_small_club", [`Open ${c.name} to skaters under 18 before it has four members?`, "An adult and someone under 18 could then be the only two in it.", "Open it"]);
    const sets = toggle("Its members can wear all ten UW Figure Skating outfits at any level", c.all_sets, "owner_club_sets");
    name.type = "text";
    name.maxLength = 20;
    name.required = true;
    name.autocomplete = "off";
    name.setAttribute("autocapitalize", "none");
    name.placeholder = "Member's username";
    name.setAttribute("aria-label", `A new president for ${c.name}: a member's username`);
    go.type = "submit";
    go.setAttribute("aria-label", `Make president of ${c.name}`);
    form.append(name, go);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const n = name.value.trim();
      if (!n || !(await askFirst(go, `Make ${n} the president of ${c.name}?`, c.president ? `${c.president} stops being president.` : null, "Make president"))) return;
      go.disabled = true;
      const r = await gameCall("owner_name_president", { p_club: c.id, p_username: n }).catch(() => null);
      go.disabled = false;
      if (r?.ok) return loadPresidents();
      msg.textContent = r && !r.error ? c.members ? "That didn't work. They have to be a member of the club already." : "That didn't work. Check the username." : "That didn't go through. Try again in a minute.";
    });
    const row = el("div", "sf-btns");
    row.append(clubButton(c, "owner_pause_club", !c.paused, c.paused ? "Undo pause" : "Pause", "btn btn--plain btn--small", msg), clubButton(c, "owner_check_club", false, "Not checked after all", "btn btn--plain btn--small", msg));
    box.append(who, line, sets, form, row, msg);
    return box;
  }));
}

/* Asked the moment a club is checked or approved, so its outfits aren't forgotten: the app never goes by a club's name,
   since anyone could type one (0061). */
async function askSets(opener, c) {
  if (!(await askFirst(opener, `Unlock the outfits for ${c.name}?`, "Everyone in it can then wear all ten UW Figure Skating outfits at any level, now and later. You can change this any time under Clubs.", "Unlock them", "Not now"))) return;
  const r = await gameCall("owner_club_sets", { p_club: c.id, p_on: true }).catch(() => null);
  if (!r?.ok) alert("The outfits didn't unlock. Tick the box under Clubs to try again.");
}

const TAKEN = "A checked club already has that name. Only one of them can be checked.";
/* Pause and Checked (0058). The list is drawn again after each. */
function clubButton(c, call, on, text, cls, msg) {
  const b = el("button", cls, text);
  b.type = "button";
  b.setAttribute("aria-label", `${text}: ${c.name}`);
  b.addEventListener("click", async () => {
    if (call === "owner_check_club" && !(await askFirst(b, ...(on ? [`Mark ${c.name} as checked?`, "People under 18 can then ask to join, and its president and coaches can change rink schedules without a second person.", "Mark as checked"] : [`Take the checked mark off ${c.name}?`, "If anyone under 18 is in it, it's paused too. To open it again, check it, then tap Undo pause.", "Take it off"])))) return;
    b.disabled = true;
    const r = await gameCall(call, { p_club: c.id, p_on: on }).catch(() => null);
    b.disabled = false;
    if (r?.ok) {
      if (call === "owner_check_club" && on && !c.all_sets) await askSets(b, c);
      return loadPresidents();
    }
    msg.textContent = r?.why === "taken" ? TAKEN : r?.why === "young" ? "Someone under 18 is in this club, so check it first." : "That didn't go through. Try again in a minute.";
  });
  return b;
}
/* New clubs, those with someone waiting first; the first one open. */
function drawNew(list) {
  list.sort((a, b) => Boolean(a.paused) - Boolean(b.paused) || b.waiting - a.waiting || String(a.at).localeCompare(String(b.at)));
  $("new-clubs").hidden = $("new-clubs-note").hidden = !list.length;
  $("new-clubs-h").textContent = `New clubs · ${list.length}`;
  $("new-clubs-list").replaceChildren(...list.map((c, i) => {
    const box = el("details", "rv-new"), sum = el("summary"), who = el("span", "sf-who", c.name), msg = el("p", "note"), row = el("div", "sf-btns");
    box.open = i === 0;
    msg.setAttribute("role", "status");
    who.append(el("span", null, [`by ${c.by || "someone who left"}`, `${c.members} ${c.members === 1 ? "member" : "members"}`, ...(c.waiting ? [`${c.waiting} waiting`] : []), ...(c.page ? [] : ["no web page yet"]), ...(c.paused ? ["paused"] : [])].join(" · ")));
    sum.append(who, goIcon());
    sum.lastChild.classList.add("rv-more");
    box.append(sum);
    /* The address the president typed, shown whole. Opened only on a tap, by this phone, never by our server. */
    if (/^https:\/\/[^\s]+$/.test(c.page || "")) {
      const a = el("a", "rv-page", `${c.page.replace(/^https:\/\//, "")} ↗`);
      a.href = c.page;
      a.target = "_blank";
      a.rel = "noopener noreferrer nofollow";
      box.append(a);
    }
    row.append(clubButton(c, "owner_pause_club", !c.paused, c.paused ? "Undo pause" : "Pause", "btn btn--plain", msg), clubButton(c, "owner_check_club", true, "Checked ✓", "btn", msg));
    box.append(row, msg);
    return box;
  }));
}

/* A new-password code for anyone who has no president to ask (0057). */
$("pw-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const n = $("pw-name").value.trim().toLowerCase();
  if (n) $("pw-out").replaceChildren(...pwCodeForm(n, null));
});

/* The rest only once the first has answered: for anyone but the owner the database refuses them all. */
if (await load()) loadFaces(), loadClubs(), loadPresidents(), loadShows();
