/* Practice for a club, on Home (0102; design/practice-leaderboard.jpg, the owner's yes 2026-12-30): check in at the rink, check
   out there when you're done, and then choose whether this skate counts. Where you are is worked out on this phone and never sent,
   only which rink (passport/checkin.js). Nothing goes to a club until you tap Count it. Forgot to check out? Fill in when you
   stopped, until 11:59 that night, and the board sees it was filled in. */
import { gameCall } from "../account/auto.js";
import { countsPractice, noPractice } from "../account/practice.js";
import { readClock } from "../skates/store.js";
import { el, btn, link, sheet } from "../skates/ui.js";
import { icon } from "../frame/icons.js";
import { rinkPlaces, rinkHere, whereAmI, howFar } from "../passport/checkin.js";
import { hAndM, timeOf, iceWords, MEDAL, medalPic } from "../team/practice/words.js";
import { bigTime, stepper } from "../team/practice/pieces.js";
import { termWord } from "../team/model.js";

let now = null, box = null, turn = 0; // now: the account's answer { on, open }
const open = () => (now?.on ? now.open : null), minutes = (o, until = Date.now()) => Math.floor((until - Date.parse(o.came)) / 60000);
export async function draw(where = box) {
  box = where;
  const mine = ++turn;
  if (!box) return;
  if (!now) {
    const r = await gameCall("practice_now").catch(() => null);
    if (mine !== turn) return;
    if (!r?.ok) return; // no signal: asked again next time
    if (!r.on) return noPractice(), (box.hidden = true);
    now = r;
  }
  show();
}
const again = async () => ((now = null), draw());
function show() {
  const o = open(), clock = readClock();
  box.hidden = !countsPractice() || (!o && !clock);
  if (box.hidden) return;
  const c = el("section", "lk-card hm-prac"), w = el("span", "lk-words"), say = (a, b) => w.append(el("b", null, a), el("small", null, b)), msg = el("p", "note");
  msg.setAttribute("role", "status");
  let act;
  if (!o) {
    say("Skating for your club?", "Check in at the rink so it can count");
    act = btn("Check in", "lk-pill", () => checkIn(act, msg));
  } else if (!o.went) {
    say(`Practice at ${o.rink_name}`, clock ? `Since ${timeOf(o.came)}. Check out before you leave` : `Since ${timeOf(o.came)}. Forgot to finish?`);
    act = btn("Finish", "lk-pill", () => finish(act));
  } else {
    say(`${hAndM(minutes(o, Date.parse(o.went)))} at ${o.rink_name}`, "Count this as practice?");
    act = btn("Choose", "lk-pill", () => finish(act));
  }
  const line = el("div", "lk-ln"), j = el("span", "jelly jelly--s");
  j.dataset.c = "practice";
  j.setAttribute("aria-hidden", "true");
  j.append(icon(o ? "clock" : "pin"));
  line.append(j, w, act);
  c.append(line, msg);
  box.replaceChildren(c);
}

/* Which rink this phone is at, or why it can't be told, in words. */
async function here() {
  let at;
  try {
    at = await whereAmI();
  } catch (e) {
    return { say: e?.code === 1 ? "Location is off for this site. Allow it for Safari in Settings, Privacy & Security, Location Services, then try again." : "Your location couldn't be found just now. Try again near the rink's door." };
  }
  const r = rinkHere(await rinkPlaces(), at);
  if (r.ok) return { rink: r.rink };
  return { say: r.why === "rough" ? "Your location is too rough right now. Try again in a moment." : r.why === "far" ? `You're not at a rink on the list. The nearest is ${r.nearest.name}, ${howFar(r.metres)} away.` : "The rink list isn't available right now. Try again in a minute." };
}
async function checkIn(from, msg) {
  from.disabled = true;
  msg.textContent = "Finding your rink. Your location stays on this device.";
  const at = await here(), r = at.rink && (await gameCall("practice_in", { p_rink: at.rink.id }).catch(() => null));
  from.disabled = false;
  if (!r?.ok) return void (msg.textContent = at.say || r?.said || (r?.why === "limit" ? "That's the most for today. Try again tomorrow." : "That didn't go through. Try again in a minute."));
  now = { on: true, open: r.open };
  show();
  box.querySelector("button")?.focus({ preventScroll: true });
}
/* The Passport's check in is the same one: a skate begins there too. */
export async function alsoHere(rink) {
  const r = await gameCall("practice_in", { p_rink: rink }).catch(() => null);
  return Boolean(r?.ok);
}

/* End session: a skate that was checked in is finished first. Resolves when that is done, or put off. */
export async function beforeEnd(opener) {
  if (!open()) return;
  await finish(opener);
}
/* One sheet, in two steps: check out, then count it or not. */
function finish(opener) {
  return new Promise((done) => {
    const o = open(), { d, in_ } = sheet(o?.went ? "Count this as practice?" : "Finish practice");
    d.classList.add("pr-dlg");
    d.addEventListener("close", () => (again(), opener?.isConnected && opener.focus({ preventScroll: true }), done()));
    o?.went ? count(d, in_, o) : out(d, in_, o);
    d.showModal();
  });
}
const OUT_NO = { elsewhere: "This isn't the rink you checked in at. Fill in when you stopped instead.", time: "Pick a time after you checked in, and not later than now.", gone: "That skate has closed. You can still ask your board to add it, from My practice hours." };
const title = (in_, text, sub) => in_.replaceChildren(Object.assign(el("h2", null, text), { tabIndex: -1 }), ...(sub ? [el("p", "sg-sub", sub)] : []));
function out(d, in_, o) {
  const msg = el("p", "note"), here_ = btn("Check out", "btn sf-wide", async () => {
    here_.disabled = true;
    msg.textContent = "Finding your rink. Your location stays on this device.";
    const at = await here();
    if (!at.rink) return (here_.disabled = false), void (msg.textContent = at.say);
    send({ p_rink: at.rink.id });
  }), left = btn("I already left", "btn btn--plain sf-wide", () => byHand());
  msg.setAttribute("role", "status");
  const send = async (args) => {
    const r = await gameCall("practice_out", args).catch(() => null);
    if (r?.ok) return (now = { on: true, open: r.open }), count(d, in_, r.open);
    for (const b of in_.querySelectorAll("button")) b.disabled = false;
    if (r?.why === "short") return short(d, in_, o);
    msg.textContent = OUT_NO[r?.why] || "That didn't go through. Try again in a minute.";
  };
  const byHand = () => {
    const most = minutes(o, Math.min(Date.now(), Date.parse(o.until)));
    if (most < 25) return short(d, in_, o);
    const end = (v) => new Date(Date.parse(o.came) + v * 60000).toISOString(), under = el("p", "note"), s = stepper(Math.min(most, 60), { step: 5, min: () => 25, max: () => most, label: "When you stopped", say: (v) => el("b", "pr-mid", timeOf(end(v))), change: (v) => (under.textContent = `${hAndM(v)} on the ice`) });
    title(in_, "When did you stop?", `You checked in at ${o.rink_name} at ${timeOf(o.came)}.`);
    const ok = btn("Use this time", "btn sf-wide", () => ((ok.disabled = true), send({ p_went: end(s.get()) })));
    in_.append(s.box, under, el("p", "note", "Your board sees that this was filled in later. You can do it until 11:59 tonight."), msg, ok);
    in_.querySelector("h2").focus();
  };
  title(in_, "Finish practice", `${o.rink_name}, since ${timeOf(o.came)}. Check out while you're still at the rink.`);
  in_.append(msg, here_, left, btn("Not now", "btn btn--plain sf-wide", () => d.close()));
}
function short(d, in_, o) {
  title(in_, "Not long enough yet", `A skate counts from 25 minutes, and you checked in at ${timeOf(o.came)}.`);
  in_.append(btn("Keep skating", "btn sf-wide", () => d.close()), btn("Don't count this one", "btn btn--plain sf-wide", (e) => drop(d, e.currentTarget)));
  in_.querySelector("h2").focus();
}
async function drop(d, from) {
  from.disabled = true;
  await gameCall("practice_drop").catch(() => null);
  now = null;
  d.close();
}
/* How much of a stay counts, for the clubs it can go to: only the part near skating ice does (practice_judge, 0102). null: not the same
   for each. The button said the whole stay, and then less was counted (the sweep, 2026-12-30). */
export const counted = (clubs) => (clubs.every((c) => c.minutes === clubs[0]?.minutes) ? clubs[0]?.minutes ?? null : null);
function count(d, in_, o) {
  const min = minutes(o, Date.parse(o.went)), free = o.clubs.filter((c) => !c.twice), worth = counted(free), none = free.some((c) => c.ice === "none"), picks = new Map(), msg = el("p", "note");
  msg.setAttribute("role", "status");
  title(in_, "Count this as practice?");
  const n = el("div", "pr-count-top");
  n.append(bigTime(min), el("p", "note", `${o.rink_name}, ${timeOf(o.came)} to ${timeOf(o.went)}`));
  in_.append(n);
  if (!free.length) return void in_.append(el("p", "note", o.clubs.length ? "This time is already counted." : "No club asks for practice right now."), btn("Done", "btn sf-wide", (e) => drop(d, e.currentTarget)));
  if (none) {
    const w = el("div", "pr-warn");
    w.append(icon("cal"), el("p", null, `There was no ice on the schedule then.${o.ice.length ? ` That day had ${iceWords(o.ice)}.` : ""} You can still send it, and the board decides.`));
    in_.append(w);
  }
  if (free.some((c) => c.minutes < min)) in_.append(el("p", "note", worth === null ? "Only the time near skating ice counts, so it can be less than this." : `Only the time near skating ice counts, so that's ${hAndM(worth)} of it.`));
  if (free.length > 1) {
    const l = el("div", "lk-card");
    for (const c of free) {
      const a = el("label", "lk-ln"), i = el("input", "lk-switch"), w = el("span", "lk-words");
      i.type = "checkbox";
      i.checked = true;
      w.append(el("b", null, c.name));
      a.append(w, i);
      picks.set(c.id, i);
      l.append(a);
    }
    in_.append(l);
  }
  const yes = btn(none ? "Send it to the board" : worth === null ? "Count it" : `Count ${hAndM(worth)}`, "btn sf-wide", async () => {
    const clubs = free.map((c) => c.id).filter((id) => !picks.size || picks.get(id).checked);
    if (!clubs.length) return void (msg.textContent = "Pick a club, or keep it to yourself.");
    yes.disabled = true;
    const r = await gameCall("practice_share", { p_clubs: clubs }).catch(() => null);
    if (!r?.ok) return (yes.disabled = false), void (msg.textContent = r?.why === "twice" ? "You already have time for part of that." : r?.why === "gone" ? OUT_NO.gone : "That didn't go through. Try again in a minute.");
    now = null;
    sent(d, in_, r, o);
  });
  in_.append(el("p", "note", free.length > 1 ? "Those boards see it. Nobody else does." : `Only ${free[0].name}'s board sees it.`), msg, yes, btn("Keep it to myself", "btn btn--plain sf-wide", (e) => drop(d, e.currentTarget)));
  in_.querySelector("h2").focus();
}
function sent(d, in_, r, o) {
  const won = r.won.at(-1), waits = r.sent.every((x) => x.state === "waiting"), s = r.sent.find((x) => x.now)?.now, left = s ? Math.max(0, s.goal - s.done) : null, club = r.sent[0].club;
  title(in_, waits ? "Sent to the board" : won ? `${termWord(won.term)} ${MEDAL[won.medal].toLowerCase()}!` : `${hAndM(r.sent[0].minutes)} counted`, waits ? "It counts once they say yes." : r.sent.length > 1 ? null : left ? `${hAndM(left)} to go.` : left === 0 ? "You reached your goal." : `At ${o.rink_name}.`);
  /* Two clubs, two goals: each by its name. */
  if (r.sent.length > 1 && !waits) {
    const l = el("div", "lk-card");
    for (const x of r.sent) {
      const a = el("div", "lk-ln"), w = el("span", "lk-words"), go = x.now ? Math.max(0, x.now.goal - x.now.done) : null;
      w.append(el("b", null, o.clubs.find((c) => c.id === x.club)?.name || "Your club"), el("small", null, x.state === "waiting" ? "Waiting for the board" : go ? `${hAndM(go)} to go` : go === 0 ? "You reached your goal" : "Counted"));
      a.append(w);
      l.append(a);
    }
    in_.append(l);
  }
  if (won) {
    const i = el("img", "pr-medal pr-medal--big");
    i.alt = "";
    i.src = medalPic(won.term, won.medal);
    in_.append(i, link("See your medal", "btn sf-wide", `/team#c=${club}&v=medal`));
  }
  in_.append(btn("Done", won ? "btn btn--plain sf-wide" : "btn sf-wide", () => d.close()));
  in_.querySelector("h2").focus();
}
