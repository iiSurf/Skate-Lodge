/* The account page: sign in, make an account (open to anyone 13 and over while the "signups" switch is on, with a code or an invite
   while it's off; without one, on /start#me), two-step sign-in for every account, then the username and age question, a forgotten password (which
   asks for the code too), sync (asking first before a phone's own log goes into an account), sign out (here, everywhere,
   or clearing this phone), download everything, delete the account (with the code again), and (the owner only) invites.
   Passwords go from here straight to Supabase; our own server never sees one. */

import { todayISO } from "./util.js";
import { getClient } from "./account/client.js";
import { breachCount, passwordProblem } from "./account/breach.js";
import { syncNow, whenIdle, lastSync, pushAllowed, localCounts, allRows, startedFresh, noSignal } from "./account/sync.js";
import { wipe, setUpWipe } from "./account/wipe.js";
import { autoSync } from "./account/auto.js";
import { resetSide } from "./frame/side.js";
import { somethingWaiting } from "./account/waiting.js";
import { CHANGED } from "./frame/cloud.js";
import { rememberNotNow, forgetAllNotNow, asksEachSignIn, setAskEachSignIn, signedInAgain, moveInStep, moveInWhat, QUIET_WORDS } from "./account/movein.js";
import { ageFirst, isYoung } from "./account/age.js";
import { signOutAndClear, clearWords, forgetClub } from "./account/clear.js";
import { pushSupport, pushState, turnOn, turnOff, ringPush, forgetEverywhere, keepOnlyThisPhone, renewAlerts } from "./push.js";
import { draw as drawCoaches } from "./account/coaches.js";
import { drawChoices } from "./friends/choices.js";
import { topOf, titled, toHome, drawYou, forgetYou, showLearned } from "./account/home.js";
import { needWhy, showNeed } from "./account/need.js";
import { iconOf, iconWords } from "./account/icon.js";
import { ringSweep } from "./coachclip/api.js";
import { trouble } from "./account/trouble.js";
import { waitingClubCode, keepClubCode, CODE } from "./friends/code.js";
import { waitingStart, forgetStart } from "./start/name.js";
import { cleaned, isCode, OWN, NOT_A_CODE, codesText, passOf, stepsOf, PASTE, pasteFor, cardFor } from "./account/codes.js";
import { askFirst } from "./frame/ask.js";

const $ = (id) => document.getElementById(id);
/* "Loading…" stays until the first part shows: on a slow signal the page was blank in between (sweep 7, 2026-12-28). */
const show = (id, on = true) => {
  $(id).hidden = !on;
  if (on && SCREENS.includes(id)) $("loading").hidden = true;
};
const say = (id, text) => ($(id).textContent = text);
const SCREENS = ["off", "out", "newpw", "lost", "gone", "mail", "setup", "code", "profile", "keep", "paste", "codes-card", "codes", "pick", "reset", "home", "ac-card", "in", "movein", "owner", "install", "leave", "paused", "blocked", "sharing", "alerts", "seen", "landed", "go-who", "phone-data", "my-coaches"];
/* What a signed-in skater's page is made of. It stays on the screen while the same skater's sign-in is looked at again, as
   it is each time the app comes back, so the page doesn't blink or jump to its top. */
const KEEP = ["pick", "keep", "paste", "codes-card", "codes", "home", "ac-card", "in", "owner", "install", "leave", "blocked", "sharing", "alerts", "seen", "landed", "go-who", "my-coaches"];
const bare = () => KEEP.forEach((id) => show(id, false));

/* Set only by the library's own event when a new-password code or link is used here, never by the address. */
let recovering = false;
/* Waiting for the code in one of our emails: { kind: "signup", "recovery", or null when the skater only says they have one }.
   A code rather than a link (2026-12-22): mail services that open every link to check it use the link up, and a link tapped
   in Mail opens in Safari, not in the app on the Home Screen that asked for it. */
let mailing = null;
/* The account whose new password is still to be set, in this tab only: phones often reload a page after a visit to the
   authenticator, and the emailed code is used up by then. */
const NEWPW = "skatelodge.newpw";
/* Whether Skate Lodge has an email sender (EMAIL.md). Without one, a forgotten password takes a code from the club's president
   instead (the owner, 2026-12-22; ACCOUNTS.md), and nobody is told to wait for an email that won't come. */
const EMAILS = false;
/* The account that has just chosen its username, in this tab only: it's asked once whether it wants a club (drawPick). */
const PICK = "skatelodge.clubpick";
function keepPick(id) {
  try {
    id ? sessionStorage.setItem(PICK, id) : sessionStorage.removeItem(PICK);
  } catch {}
}
const pickingFor = (id) => {
  try {
    return sessionStorage.getItem(PICK) === id;
  } catch {
    return false;
  }
};
let forgot = false; // the "New password" card is open, signed out
let lost = false; // "Lost your authenticator?" is open, after the password
let gone = false; // "Lost your codes?", from either of those
let saving = false;
let fresh = false; // "Change my password": the authenticator's code is asked for again
function setRecovering(id) {
  recovering = Boolean(id);
  if (!id) fresh = false;
  try {
    id ? sessionStorage.setItem(NEWPW, id) : sessionStorage.removeItem(NEWPW);
  } catch {}
}
const recoveringFor = (id) => {
  try {
    return sessionStorage.getItem(NEWPW) === id;
  } catch {
    return false;
  }
};
let signupsOpen = false;
let setupFactor = null;
let askedByTap = false; // the skater opened the move-in question with Sync now (askMoveIn)
let drawing = Promise.resolve();
/* The account on screen, and its profile: set for a paused account too, and cleared on signing out, so a paused account
   deleting itself leaves its own "Not now" behind, never the last account's (bug hunt, 2026-12-04). */
let me = null;

/* Signed in on this phone, and the account can't be reached: the words other pages use (account/need.js), with Try
   again, on the card that otherwise says accounts aren't switched on. The You page said that, or showed the username
   form, to a skater signed in with no signal (bug hunt, 2026-12-04). */
const away = () => showNeed("away", $("off"));

/* A friend's or club's code waiting in this tab goes with the account on any sign-out, so the next person to sign in here
   isn't joined with it (the separate review, 2026-12-04). "Sign out and clear this phone" did this already. */
function forgetWaitingCodes() {
  forgot = false;
  mailing = null; // and the wait for an emailed code
  forgetStart(); // and a club half started
  keepPick(null);
  try {
    for (const k of ["skatelodge.friendcode.v1", "skatelodge.clubcode.v1"]) sessionStorage.removeItem(k);
    sessionStorage.removeItem("skatelodge.startclub.sent");
    localStorage.removeItem("skatelodge.clubcode.v1");
  } catch {}
  forgetCodes();
  settling = null; // the next account here begins its own first sync
}

/* The first draw reads the sign-in itself, and the library then says it twice more (SIGNED_IN, then INITIAL_SESSION), which drew
   and synced everything again: 76 calls to the database for one look at the page, now 35 (2026-12-27). INITIAL_SESSION is its last
   word about opening; anything after it draws. */
let opening = true;
const soon = (ms) => new Promise((go) => setTimeout(go, ms));
const sb = await getClient();
if (!sb) {
  show("loading", false);
  if (needWhy() === "away") away();
  else show("off"), noAccount();
  show("look");
  show("season-card");
  show("first-day-card");
} else {
  /* The library's advice: don't call it again from inside this callback; hand the work on instead. */
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") setRecovering(session?.user?.id);
    if (event === "USER_UPDATED" && !saving) setRecovering(null); // the new password was set in another tab
    if (event === "SIGNED_OUT") {
      setupFactor = null;
      keepSetup(null);
      askedByTap = false;
      me = null;
      forgetWaitingCodes();
    }
    const again = opening && (event === "SIGNED_IN" || event === "INITIAL_SESSION");
    if (event === "INITIAL_SESSION") opening = false;
    if (event !== "TOKEN_REFRESHED" && !again) setTimeout(render, 0);
    /* Signed in or out in this tab: the cloud beside You looks again (no storage event reaches the same tab). */
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "MFA_CHALLENGE_VERIFIED") setTimeout(() => dispatchEvent(new Event(CHANGED)), 0);
  });
  /* The Look card waits for the first account card, so the page settles once instead of moving down under a finger: a
     tap meant for a look landed in the password box (simulator test, 2026-12-05). */
  render().finally(() => {
    opening = false;
    show("look");
    show("season-card");
    show("first-day-card");
    tryAgain();
  });
}

/* A slow moment at the database: tried twice more by itself, one after the other, as those two extra draws used to. */
async function tryAgain() {
  for (const ms of [1500, 5000]) {
    if ($("off").hidden) return;
    await soon(ms);
    await drawing;
    if (!$("off").hidden) await render();
  }
}
/* And a card whose own answer didn't come: only that one is asked for again, twice at most. */
const onceMore = (left, again) => left > 0 && soon(2500).then(again);

/* No one signed in: the lines that need no account. */
function noAccount() {
  document.body.classList.add("ac-none");
  for (const id of ["home", "phone-data", "install"]) show(id);
  atHome();
}
/* Not offered in the copy that's already on the Home Screen or in the Dock. */
function atHome() {
  const there = Boolean(navigator.standalone || matchMedia("(display-mode: standalone)").matches);
  show("install", !there);
  show("go-install", !there);
  $("install-show").onclick = () => import("./addhome.js").then((m) => m.showAdd({ from: "steps" })).catch(() => {});
}

/* Starting a club: the same two cards, as steps 2 and 3 of 3 (design/start-a-club.jpg). step 0: the page as always. */
let stepShown = 0;
function clubStep(step) {
  if (step === stepShown) return;
  stepShown = step;
  document.body.classList.toggle("ac-starting", step > 0);
  show("ac-steps", step > 0);
  show("ac-over", step > 0);
  show("pf-club", step > 0);
  titled(step === 2 ? "Keep it safe" : step === 3 ? "Your name here" : "Profile");
  say("ac-over", step ? `Start a club · ${step} of 3` : "");
  $("ac-steps").setAttribute("aria-label", `Step ${step} of 3`);
  $("ac-steps").lastElementChild.classList.toggle("is-on", step === 3);
  $("setup-p").dataset.usual ||= $("setup-p").textContent;
  say("setup-p", step ? "Scan this with an authenticator app, or tap to open one on this device. It keeps your club yours even if someone learns your password." : $("setup-p").dataset.usual);
  say("setup-go", step ? "Next" : "Turn it on");
  say("pf-go", step ? "Open my club" : "Save");
}

/* One screen at a time, drawn one after another (sign-in events can arrive close together). */
function render() {
  resetSide(); // the side menu says who is signed in
  drawing = drawing.then(draw, draw);
  const done = () => show("loading", false);
  drawing.then(done, done);
  return drawing;
}

async function draw() {
  const { data, error: sessionError } = await sb.auth.getSession();
  const user = data.session?.user;
  const same = Boolean(user) && me?.user?.id === user.id && !me.profile.closed_at && !mailing && !fresh && !recovering;
  for (const id of SCREENS) if (!same || !KEEP.includes(id)) show(id, false);
  if (!same) forgetYou();
  if (!same && (mailing || sessionError)) topOf("band"); // the rest set their own below: twice made the page jump
  document.body.classList.remove("ac-none");
  clubStep(0);
  /* Someone signed in or out in another tab since the code was asked for: that wait is over, or its code would swap the account. */
  if (mailing && !sessionError && (user?.id || null) !== mailing.user) mailing = null;
  if (mailing && !(sessionError && !user)) {
    show("mail");
    return;
  }
  if (user) forgot = false;
  if (forgot) return gone ? showGone() : (topOf("up", "New password", "fit"), show("newpw"));
  if (!user && !sessionError) import("./skill/pictures.js").then((m) => m.dropOthers()).catch(() => {});
  if (!user) {
    me = null;
    /* The sign-in's access ran out and couldn't be renewed for want of signal: the library keeps the sign-in and
       answers with an error, which isn't "signed out". */
    if (sessionError && needWhy({ failed: true }) === "away") return away();
    setRecovering(null);
    /* A link from our email opened in a different browser from the one that asked for it: its code only works there. */
    const url = new URL(location.href);
    if (url.searchParams.has("code")) {
      url.searchParams.delete("code");
      history.replaceState(history.state, "", url.pathname + url.search);
      say("in-msg", "That link only works in the browser where you asked for it. If you were confirming your email, it's confirmed: sign in. To set a new password, ask for a new link here.");
    }
    noAccount();
    prepareSignUp(); // the invite box shows until it answers: waiting for it left the page blank on slow Wi-Fi (sweep 4, 2026-12-25)
    topOf($("tab-up").getAttribute("aria-selected") === "true" ? "up" : "in");
    show("out");
    return bringCode();
  }
  /* aal1: the password only. aal2: the password and the code. Nothing in the account opens before aal2. */
  const { data: level, error: levelError } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (levelError && needWhy({ failed: true }) === "away") return bare(), topOf("band"), away();
  if (level?.currentLevel !== "aal2" || recovering || recoveringFor(user.id)) bare(), toHome(), topOf("band");
  if (fresh && level?.currentLevel === "aal2") return askCode();
  if (level?.nextLevel === "aal2") keepSetup(null); // it's set up, so its key is kept nowhere here
  if (level?.currentLevel !== "aal2") {
    if (level?.nextLevel === "aal2") return askCode();
    if (waitingStart(user.id, { email: user.email })) clubStep(2);
    return startSetup();
  }
  if (!recovering && recoveringFor(user.id)) recovering = true;
  if (recovering) {
    show("reset");
    return $("reset-password").focus();
  }
  /* A profile that couldn't be fetched isn't a missing one: the page came back on screen with no signal and showed
     "Choose your username" to a skater who has one (bug hunt, 2026-12-04). */
  const { data: profile, error: profileError } = await sb.from("profiles").select("username, age_band, closed_at").eq("id", user.id).maybeSingle();
  if (profileError) return bare(), topOf("band"), away();
  if (!profile || profile.closed_at) bare(), toHome(), topOf("band");
  if (!profile) {
    if (waitingStart(user.id, { email: user.email })) clubStep(3);
    show("profile");
    return $("pf-name").focus();
  }
  /* Paused by the owner after a report: nothing in the account opens, but signing out and deleting still work. */
  if (profile.closed_at) {
    me = { user, profile };
    show("paused");
    $("download").hidden = true;
    show("home");
    show("go-codes", false);
    document.body.classList.add("ac-shut");
    return show("leave");
  }
  document.body.classList.remove("ac-shut");
  $("download").hidden = false;
  await signedIn(user, profile);
}

/* ---------- tabs ---------- */

/* "New here": an account on its own, or the form for a code. Only the form while "signups" is on (the testing project). */
let hasCode = false;
function newHere() {
  const at = isYoung() ? "up-young" : signupsOpen || hasCode ? "form-up" : "up-pick";
  for (const id of ["up-young", "up-pick", "form-up"]) show(id, id === at);
  $("tab-up").setAttribute("aria-controls", at);
}
function withCode() {
  hasCode = true;
  if ($("tab-up").getAttribute("aria-selected") === "true") newHere();
}
$("up-has").addEventListener("click", () => {
  withCode();
  $("up-age").querySelector("input").focus();
});

for (const [tab, other] of [["tab-in", "tab-up"], ["tab-up", "tab-in"]]) {
  $(tab).addEventListener("click", () => {
    $(tab).setAttribute("aria-selected", "true");
    $(other).setAttribute("aria-selected", "false");
    const up = tab === "tab-up";
    topOf(up ? "up" : "in");
    show("form-in", !up);
    if (up) newHere();
    else for (const id of ["up-young", "up-pick", "form-up"]) show(id, false);
    if (up) import("./frame/visits.js").then((m) => m.countStep("signup")).catch(() => {});
  });
}

/* ---------- the age, asked first (account/age.js) ---------- */

const ageAsked = ageFirst({
  form: $("form-up"), more: $("up-more"), button: $("up-go"), words: "Make my account", refuse: showYoung,
  opened: () => (signupsOpen || $("up-code").value ? $("up-email") : $("up-code")).focus(),
});
function showYoung() {
  say("up-msg", "");
  $("form-up").reset();
  show("form-up", false);
  show("up-young");
  $("up-young-h").focus();
}


/* ---------- signing in ---------- */

$("form-in").addEventListener("submit", async (e) => {
  e.preventDefault();
  say("in-msg", "Signing in…");
  const { error } = await sb.auth.signInWithPassword({ email: $("in-email").value.trim(), password: $("in-password").value });
  $("in-password").value = "";
  /* The same words whether the email has no account, the password is wrong, or the email isn't confirmed yet. */
  say("in-msg", error ? trouble(error) || "That email and password don't match an account, or the email isn't confirmed yet." : "");
  if (!error) render();
});

$("forgot").addEventListener("click", async () => {
  const email = $("in-email").value.trim();
  if (!EMAILS) {
    forgot = true;
    for (const id of ["np-code", "np-password"]) $(id).value = "";
    $("np-email").value = email;
    say("np-msg", "");
    gone = false;
    await render();
    return $("ac-h").focus();
  }
  if (!email) return say("in-msg", "Type your email above first.");
  if (!(await sendReset(email))) return say("in-msg", "Can't reach Skate Lodge right now. Check your signal and try again.");
  say("in-msg", "");
  askMail("recovery", email);
});

/* ---------- a forgotten password, with a recovery code (0100) or one from the club's president (0057) ---------- */

$("np-out").addEventListener("click", () => {
  forgot = false;
  $("np-password").value = "";
  render();
});
let changing = false; // saving: "Not now" waits, so nothing changes unseen
$("form-newpw").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (changing) return;
  const email = $("np-email").value.trim().toLowerCase(), code = cleaned($("np-code").value), password = $("np-password").value;
  if (!isCode(code)) return say("np-msg", NOT_A_CODE);
  const weak = passwordProblem(password, { email });
  if (weak) return say("np-msg", weak);
  changing = $("np-out").disabled = true;
  try {
    say("np-msg", "Checking your password hasn't turned up in a data breach…");
    const seen = await breachCount(password);
    if (seen === null) return say("np-msg", "The password check isn't available right now. Try again in a minute.");
    if (seen > 0) return say("np-msg", "That password has turned up in known data breaches. Choose another.");
    say("np-msg", "Saving…");
    const { data, error } = await sb.rpc("use_password_code", { p_email: email, p_code: code, p_password: password });
    if (error) return say("np-msg", "Can't reach Skate Lodge right now. Check your signal and try again.");
    /* A code works once, so if an earlier answer was lost on the way, a second try is refused though the password is saved.
       Signing in with it tells. */
    const { error: no } = await sb.auth.signInWithPassword({ email, password });
    if (data !== true && no) return say("np-msg", "That didn't work. Check the email and the code. Each code works once. A recovery code can set one new password a day, and a president's code lasts a day.");
    $("np-password").value = $("np-code").value = "";
    forgot = false;
    if (no) $("in-email").value = email;
    await render();
    if (no) say("in-msg", "Your new password is saved. Sign in with it.");
  } finally {
    changing = $("np-out").disabled = false;
  }
});

$("np-lost").addEventListener("click", () => openGone(true));

/* ---------- no codes, and a lost authenticator (design/recovery-codes.jpg, 6, and -president.jpg, 7) ---------- */

function showGone() {
  topOf("up", "No codes?", "short");
  show("gone");
}
async function openGone(on) {
  gone = on;
  await render();
  $("ac-h").focus();
}
$("gone-have").addEventListener("click", () => openGone(false));
$("lost-gone").addEventListener("click", () => openGone(true));
async function openLost(on) {
  lost = on;
  gone = false;
  for (const id of ["lost-code", "lost-password"]) $(id).value = "";
  $("lost-email").value = (on && (await sb.auth.getSession()).data.session?.user?.email) || "";
  say("lost-msg", "");
  await render();
  $("ac-h").focus();
}
$("code-lost").addEventListener("click", () => openLost(true));
$("lost-out").addEventListener("click", () => openLost(false));
const LOST_NO = {
  password: "Choose a password of at least 10 characters.",
  same: "Choose a new password, not the one you have now.",
  code: "That code didn't work. Each one works once, and a president's code lasts a day.",
};
$("form-lost").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (changing) return;
  const code = cleaned($("lost-code").value), password = $("lost-password").value;
  if (!isCode(code)) return say("lost-msg", NOT_A_CODE);
  const { data: now } = await sb.auth.getSession(), email = now.session?.user?.email || "";
  const weak = passwordProblem(password, { email });
  if (weak) return say("lost-msg", weak);
  changing = $("lost-out").disabled = $("lost-gone").disabled = true;
  try {
    say("lost-msg", "Checking your password hasn't turned up in a data breach…");
    const seen = await breachCount(password);
    if (seen === null) return say("lost-msg", "The password check isn't available right now. Try again in a minute.");
    if (seen > 0) return say("lost-msg", "That password has turned up in known data breaches. Choose another.");
    say("lost-msg", "Saving…");
    const { data, error } = await sb.rpc("swap_authenticator", { p_code: code, p_password: password });
    if (!error && data?.why === "again") return say("lost-msg", "First sign out, and sign in again with your password. Then tap Lost your authenticator?");
    if (!error && data?.why === "both") return say("lost-msg", OWN.test(code)
      ? "A recovery code already changed your password, so another one can't replace your authenticator. Ask your club's president for a code."
      : "A code made for you already changed your password, so another one can't replace your authenticator. Use one of your own recovery codes.");
    if (!error && !data?.ok) return say("lost-msg", LOST_NO[data?.why] || LOST_NO.code);
    /* Done, or the answer was lost on the way: signing in with the new password tells which. Every sign-in was ended, this one too. */
    const { error: no } = await sb.auth.signInWithPassword({ email, password });
    if (error && no) return say("lost-msg", "Can't reach Skate Lodge right now. Check your signal and try again.");
    $("lost-password").value = $("lost-code").value = "";
    lost = gone = false;
    setRecovering(null);
    if (no) {
      await sb.auth.signOut({ scope: "local" });
      $("in-email").value = email;
    }
    await render();
    if (no) say("in-msg", "Your new password is saved. Sign in with it to set up a new authenticator.");
  } finally {
    changing = $("lost-out").disabled = $("lost-gone").disabled = false;
  }
});

/* ---------- the code in our emails ---------- */

/* True only for no signal. Anything else Supabase says is kept to ourselves, or it would tell which emails have accounts:
   it only tries to send to those, so its own "couldn't send" (a 500, which the library names the same as no signal) does. */
const unsent = (error) => error?.name === "AuthRetryableFetchError" && !error.status;
const sendReset = async (email) => !unsent((await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/account` }))?.error);

function askMail(kind, email = "", fixed = false) {
  const m = (mailing = { kind, user: me?.user?.id || null });
  $("mail-email").value = email;
  $("mail-email").readOnly = fixed;
  $("mail-code").value = "";
  say("mail-h", kind ? "Check your email" : "Your code from the email");
  say("mail-why", kind === "signup" ? "We sent a 6 digit code to prove this email is yours. It works for an hour. Next, you'll set up two step sign in and choose your username."
    : kind === "recovery" ? "If that email has an account, a 6 digit code to set a new password is on its way. It works for an hour. After it, you'll need the code from your authenticator app too."
    : "Type the email it was sent to, and the 6 digit code in it.");
  say("mail-msg", "");
  show("mail-again", Boolean(kind));
  $("mail-out").disabled = false;
  waitToSend(m);
  render().then(() => $(email ? "mail-code" : "mail-email").focus());
}

/* One email a minute to one person is Supabase's own limit. */
function waitToSend(m) {
  const b = $("mail-again");
  b.disabled = true;
  setTimeout(() => m === mailing && (b.disabled = false), 60000);
}

$("have-code").addEventListener("click", () => askMail(null, $("in-email").value.trim()));
$("mail-out").addEventListener("click", () => {
  mailing = null;
  render();
});
$("mail-again").addEventListener("click", async () => {
  const b = $("mail-again"), m = mailing, email = $("mail-email").value.trim();
  if (!email || !m) return;
  b.disabled = true;
  $("mail-code").focus();
  const sent = m.kind === "recovery" ? await sendReset(email)
    : !unsent((await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${location.origin}/account` } }))?.error);
  if (m !== mailing) return;
  say("mail-msg", sent ? "Asked again. If a new email arrives, use the code in that one." : "Can't reach Skate Lodge right now. Check your signal and try again.");
  if (sent) waitToSend(m);
  else b.disabled = false;
});

$("form-mail").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!mailing || mailing.busy) return;
  const m = mailing, email = $("mail-email").value.trim().toLowerCase(), token = $("mail-code").value.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return say("mail-msg", "Type the 6 digits in the email.");
  m.busy = $("mail-out").disabled = true; // "Not now" would leave them half signed in
  say("mail-msg", "Checking…");
  let error = null;
  for (const type of m.kind ? [m.kind] : ["recovery", "signup"]) {
    ({ error } = await sb.auth.verifyOtp({ email, token, type }));
    if (!error || unsent(error)) break;
  }
  m.busy = $("mail-out").disabled = false;
  if (m !== mailing) return;
  $("mail-code").value = "";
  if (error) return say("mail-msg", unsent(error) ? "Can't reach Skate Lodge right now. Check your signal and try again." : "That code didn't work, or it has run out. Only the newest one works.");
  mailing = null;
  render();
});

/* ---------- two-step sign-in ---------- */

/* The key waiting to be finished, in this tab only and only until it is: phones often reload a page after a visit to the
   authenticator, and a new key made then left the one just saved there useless (sweep 4, 2026-12-25). */
const SETUP = "skatelodge.setup";
function keepSetup(k) {
  try {
    k ? sessionStorage.setItem(SETUP, JSON.stringify(k)) : sessionStorage.removeItem(SETUP);
  } catch {}
}
const keptSetup = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SETUP) || "null");
  } catch {
    return null;
  }
};

let settingUp = false;
async function startSetup() {
  show("setup");
  if (setupFactor || settingUp) return;
  settingUp = true;
  const go = $("setup-go"), usual = go.textContent === "Try again" ? go.dataset.usual || "Turn it on" : go.textContent;
  $("setup-code").disabled = go.disabled = true;
  say("setup-msg", "Getting your code ready…");
  try {
    const no = (error) => {
      /* No key, so nothing to type yet: the button asks again. */
      go.dataset.usual = usual;
      say("setup-go", "Try again");
      say("setup-msg", trouble(error) || "Two step sign in couldn't be set up right now. Try again in a minute.");
    };
    const user = (await sb.auth.getSession()).data.session?.user?.id;
    const { data: list, error: down } = await sb.auth.mfa.listFactors();
    if (down) return no(down);
    const waiting = (list?.all || []).filter((f) => f.status !== "verified"), kept = keptSetup();
    if (kept && kept.user === user && waiting.some((f) => f.id === kept.id)) drawSetup(kept);
    else {
      /* A setup that was started and never finished is cleared first, so only one is ever waiting. */
      for (const f of waiting) await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", issuer: "Skate Lodge", friendlyName: `Skate Lodge ${Date.now()}` });
      if (error) return no(error);
      const made = { user, id: data.id, totp: { uri: data.totp.uri, qr_code: data.totp.qr_code, secret: data.totp.secret } };
      keepSetup(made);
      drawSetup(made, waiting.length > 0);
    }
    say("setup-go", usual);
    $("setup-code").disabled = false;
  } finally {
    settingUp = go.disabled = false;
  }
}
function drawSetup(data, again = false) {
  setupFactor = data.id;
  /* On this phone, the authenticator app opens with the key already in it. */
  const uri = String(data.totp.uri || "");
  show("setup-open", uri.startsWith("otpauth://totp/"));
  if (uri.startsWith("otpauth://totp/")) $("setup-open").href = uri;
  /* The QR code comes as an SVG picture; it's re-encoded so a # inside it can't cut the picture short. */
  const qr = String(data.totp.qr_code || "");
  const svg = qr.replace(/^data:image\/svg\+xml;[^,]*,/, "");
  $("setup-qr").src = svg.startsWith("<svg") || svg.startsWith("<?xml") ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : "";
  say("setup-secret", String(data.totp.secret || "").replace(/(.{4})(?=.)/g, "$1 "));
  say("setup-msg", again ? "This is a new key. If you already added Skate Lodge to your authenticator, delete that one and add this." : "");
}

$("form-setup").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!setupFactor) return startSetup();
  const code = $("setup-code").value.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return say("setup-msg", "Type the 6 digits your authenticator app shows.");
  say("setup-msg", "Checking…");
  const { data, error } = await sb.auth.mfa.challengeAndVerify({ factorId: setupFactor, code });
  $("setup-code").value = "";
  if (error) return say("setup-msg", trouble(error) || "That code didn't work. The code changes every 30 seconds: type the newest one.");
  setupFactor = null;
  keepSetup(null);
  justSet = true;
  /* Two-step sign-in set up again on an account that had it: this is its sign-in too. */
  signedInAgain(data?.user?.id);
  say("setup-msg", "");
  render();
});

function askCode() {
  if (lost && gone) return showGone();
  if (lost) return topOf("up", "Get back in", "fit"), show("lost");
  topOf("in", "Your code");
  say("code-why", recovering ? "Before you set a new password, type the 6 digit code from your authenticator app." : wantCodes ? "Before you get new recovery codes, type the 6 digit code from your authenticator app." : "");
  $("code-out").textContent = fresh ? "Not now" : "Sign out";
  show("code");
  $("code-input").focus();
}

$("form-code").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("code-input").value.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return say("code-msg", "Type the 6 digits your authenticator app shows.");
  say("code-msg", "Checking…");
  const { data: list, error: down } = await sb.auth.mfa.listFactors();
  if (down) return say("code-msg", trouble(down) || "Can't reach Skate Lodge right now. Check your signal and try again.");
  const factor = list?.totp?.[0];
  if (!factor) return render();
  const { data, error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  $("code-input").value = "";
  if (error) return say("code-msg", trouble(error) || "That code didn't work. The code changes every 30 seconds: type the newest one.");
  say("code-msg", "");
  fresh = false;
  /* Signed in: with "Ask at every sign-in" on, a "Not now" from before is forgotten, so the log is asked about again.
     The user is the one this code was accepted for, from the answer itself. */
  signedInAgain(data?.user?.id);
  render();
});

for (const id of ["setup-out", "code-out", "pf-out"]) {
  $(id).addEventListener("click", async () => {
    if (id === "code-out" && fresh) {
      setRecovering(null);
      wantCodes = false;
      skipCodes = true;
      $("code-input").value = "";
      say("code-msg", "");
      return render();
    }
    setupFactor = null;
    await sb.auth.signOut({ scope: "local" });
    render();
  });
}

/* ---------- making an account ---------- */

/* A club's link opened before having an account: its code is filled in, on the "Make an account" side, once. */
let brought = false;
function bringCode() {
  /* Home's "I have a club's code". */
  if (location.hash === "#code") {
    history.replaceState(history.state, "", location.pathname + location.search);
    withCode();
    $("tab-up").click();
    if ($("up-age").offsetParent) $("up-age").querySelector("input").focus();
  }
  const { code } = waitingClubCode() || {};
  if (brought || !code) return;
  brought = true;
  $("up-code").value = `${code.slice(0, 5)}-${code.slice(5)}`;
  withCode();
  $("tab-up").click();
}

/* The invite box shows only while sign-ups are closed. The database decides either way. */
async function prepareSignUp(left = 2) {
  const { data, error } = await sb.rpc("signups_open");
  if (error) onceMore(left, () => !$("out").hidden && !signupsOpen && prepareSignUp(left - 1));
  if (left < 2 && (document.activeElement === $("up-code") || $("up-code").value)) return; // never taken away from under someone typing a code
  signupsOpen = !error && data === true;
  show("up-invite", !signupsOpen);
  if ($("tab-up").getAttribute("aria-selected") === "true") newHere();
  $("up-code").required = !signupsOpen;
}

$("form-up").addEventListener("submit", async (e) => {
  e.preventDefault();
  /* The age first. Under 13, nothing is sent, and this device remembers the answer. */
  const age = ageAsked();
  if (!age) return;
  const code = signupsOpen ? "" : $("up-code").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const email = $("up-email").value.trim().toLowerCase(), password = $("up-password").value;
  if ($("up-email2").value.trim().toLowerCase() !== email) return say("up-msg", "The two emails aren't the same. Check them.");
  const weak = passwordProblem(password, { email });
  if (weak) return say("up-msg", weak);
  if (!signupsOpen) {
    say("up-msg", "Checking your invite…");
    const { data: problem, error: checkError } = await sb.rpc("check_invite", { p_code: code, p_email: email });
    if (checkError) return say("up-msg", "That couldn't be checked right now. Try again in a minute.");
    if (problem) return say("up-msg", problem);
  }
  say("up-msg", "Checking your password hasn't turned up in a data breach…");
  const seen = await breachCount(password);
  if (seen === null) return say("up-msg", "The password check isn't available right now. Try again in a minute.");
  if (seen > 0) return say("up-msg", `That password has turned up in ${seen.toLocaleString()} known data breaches, so it's easy to guess. Choose another.`);
  say("up-msg", "Making your account…");
  /* Kept before asking, in case the answer is lost: the club's own page finishes joining, once two-step sign-in and a username
     are done. */
  if (CODE.test(code)) keepClubCode(code);
  const data = { age_band: age, ...(code ? { invite: code } : {}) };
  const { data: made, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/account`, data } });
  $("up-password").value = "";
  /* The same words for every refusal. */
  if (error) return say("up-msg", unsent(error) ? "The answer didn't come back. Check your signal, then try signing in with this email and password: your account may already be made." : error.status === 429 ? trouble(error, true) : trouble(error, true) ? "Can't reach Skate Lodge right now. Wait a minute, then try signing in with this email and password: your account may already be made." : "That didn't work. If you already have an account, sign in instead. If not, check the code and the email.");
  say("up-msg", "");
  if (made?.session) return render();
  askMail("signup", email);
});

/* ---------- the username and age question, once, after two-step sign-in ---------- */

$("form-profile").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("pf-name").value.trim().toLowerCase();
  say("pf-msg", "Saving…");
  const whose = (await sb.auth.getSession()).data.session?.user?.id;
  /* The age group comes from the sign-up, in the database; the page doesn't send one. */
  const { data: problem, error } = await sb.rpc("create_my_profile", { p_username: name, p_age_band: null });
  if (error || problem) {
    /* Saved the last time, and only the answer was lost: they go on (sweep 4, 2026-12-25). */
    const { data: got } = await sb.from("profiles").select("username").eq("id", whose ?? "").maybeSingle().then((r) => r, () => ({}));
    if (got?.username) return say("pf-msg", ""), keepPick(whose), render();
    return say("pf-msg", problem || "That couldn't be saved right now. Try again in a minute.");
  }
  say("pf-msg", "");
  keepPick(whose);
  render();
});

/* ---------- a club, or none: once, right after the username (the owner, 2026-12-28) ---------- */

/* The first sync of a new account, begun while the question is read, so the answer isn't waited on and leaving without one
   (Home, in the bar) still leaves an account that syncs. A log from before the account waits for a yes: "ask". */
let settling = null;
async function settle(id) {
  const next = moveInStep({ user: id, lastUser: lastSync()?.user || null, counts: await localCounts(), asked: false });
  if (next.step === "sync") await firstSync();
  return next.step;
}
function drawPick() {
  topOf("band");
  settling ||= settle(me.user.id).catch(() => "ask");
  if (!$("pick").hidden) return; // still here from before (KEEP): a code being typed stays
  pickCode(false);
  show("pick");
  $("pick-h").focus();
}
function pickCode(on) {
  show("pick-two", !on);
  show("pick-p", !on);
  show("form-pick", on);
  say("pick-h", on ? "Join a club" : "Skate with a club?");
  say("pick-msg", "");
}
$("pick-join").addEventListener("click", () => {
  pickCode(true);
  $("pick-code").focus();
});
$("pick-back").addEventListener("click", () => {
  pickCode(false);
  $("pick-join").focus();
});
$("pick-start").addEventListener("click", () => keepPick(null));
/* The Club page shows whose code it is, and asks to join. */
$("form-pick").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("pick-code").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!CODE.test(code)) return say("pick-msg", "A club's code is 10 letters and numbers.");
  say("pick-msg", "One moment…");
  await Promise.race([settling, soon(4000)]);
  keepPick(null);
  location.href = `/club#join=${code}`;
});
/* On to the first of the three first steps that's still empty: "Make an account" is on step 1, so on a phone they already count as
   shown and Home wouldn't open them (firstday/model.js, afterJoining). A log kept on this device from before the account is asked about first, here. */
$("pick-no").addEventListener("click", async () => {
  $("pick-no").disabled = true;
  try {
    say("pick-msg", "One moment…");
    const [how, { afterJoining, readFirstDay }, { doneNow }] = await Promise.all([Promise.race([settling, soon(4000)]), import("./firstday/model.js"), import("./home/firstday.js")]);
    keepPick(null);
    if (how && how !== "sync") return void render();
    const step = afterJoining(readFirstDay(), doneNow());
    location.href = step ? `/first-day#${step}` : "/home";
  } catch {
    keepPick(null);
    location.href = "/home"; // a part of the page didn't load
  } finally {
    $("pick-no").disabled = false;
  }
});

/* ---------- recovery codes (0100; account/codes.js): right after the username, and from Profile ---------- */

/* The set on the screen, in memory only: { user, set, codes, copied }. */
let made = null;
let wantCodes = false; // asked for from Profile
let skipCodes = false; // "Not now", or they couldn't be made: not again until the page is opened again
let justSet = false; // an authenticator was just set up here, so a set is due now
let codesAre = null; // what the database last said about this skater's set
/* Which set was copied and not yet said to be in the password app: its number, never its codes. Phones often reload a page after a visit
   to another app, and a new set made then would leave the one just pasted there useless. */
const CODESET = "skatelodge.codeset.v1", LATER = "skatelodge.codes.later.v1";
const keptFor = (key, id) => {
  try {
    const k = JSON.parse(localStorage.getItem(key) || "null");
    return k?.user === id ? k.is : null;
  } catch {
    return null;
  }
};
function keepFor(key, id, is) {
  try {
    is ? localStorage.setItem(key, JSON.stringify({ user: id, is })) : localStorage.removeItem(key);
  } catch {}
}
function forgetCodes() {
  made = codesAre = null;
  wantCodes = skipCodes = justSet = lost = gone = false;
  keepFor(CODESET);
  $("keep-pass").replaceChildren();
}
/* Asking also tells the database that they're here with their own authenticator, so a password set with a code before is theirs. */
const codesStatus = () => Promise.resolve(sb.rpc("recovery_status")).then(({ data, error }) => (error ? null : data), () => null);

/* True while a codes screen is up. A new account sees it before anything else is asked; anyone else only when they ask for it. */
async function codesStep(user, status) {
  if (made && made.user !== user.id) made = null;
  const due = pickingFor(user.id) || justSet || Boolean(waitingStart(user.id, { email: user.email })), waiting = keptFor(CODESET, user.id);
  if (!made && !waiting && !wantCodes) {
    if (skipCodes || !due || !(await status)?.ask) return false;
  }
  if (pickingFor(user.id)) settling ||= settle(user.id).catch(() => "ask");
  if (!made && !waiting) {
    const { data, error } = await sb.rpc("make_recovery_codes");
    if (data?.why === "code") {
      fresh = wantCodes = true;
      bare();
      toHome();
      askCode();
      return true;
    }
    if (error || !data?.ok) {
      if (wantCodes) codesSaid = data?.why === "limit" ? "You've made the most sets for today. Try again tomorrow." : "New codes couldn't be made right now. Try again in a minute.";
      wantCodes = false;
      skipCodes = true;
      return false;
    }
    made = { user: user.id, set: data.set, codes: data.codes, copied: false };
  }
  showCodes(made && !made.copied ? "keep" : "paste", !due && !codesAre?.must);
  return true;
}
let codesSaid = ""; // why a set asked for from Profile couldn't be made
function showCodes(which, canWait) {
  toHome();
  for (const id of KEEP) if (id !== which) show(id, false);
  topOf("up", which === "keep" ? "Keep these" : "Paste them", "short");
  if (!$(which).hidden) return; // drawn again as the app comes back: it stays as it was
  if (which === "keep") {
    $("keep-pass").replaceChildren(passOf({ codes: made.codes }));
    show("keep-done", false);
    show("keep-later", canWait);
    say("keep-msg", "");
  } else {
    $("keep-pass").replaceChildren();
    pasteSteps(pasteFor(navigator.userAgent));
    say("paste-again", made ? "Copy again" : "Start again with new codes");
    say("paste-msg", "");
  }
  show(which);
  scrollTo(0, 0);
  $("ac-h").focus({ preventScroll: true });
}
function pasteSteps(app) {
  for (const b of document.querySelectorAll("[data-paste]")) b.setAttribute("aria-pressed", String(b.dataset.paste === app));
  $("paste-steps").replaceChildren(stepsOf(PASTE[app].steps));
  say("paste-box", PASTE[app].box);
}
for (const b of document.querySelectorAll("[data-paste]")) b.addEventListener("click", () => pasteSteps(b.dataset.paste));
const copyCodes = async () => Boolean(made) && Boolean(await navigator.clipboard?.writeText(codesText(made.codes)).then(() => true, () => false));

$("keep-copy").addEventListener("click", async () => {
  if (!(await copyCodes())) {
    show("keep-done");
    return say("keep-msg", "This device didn't let the page copy. Save a file, or write them down.");
  }
  if (!made) return;
  made.copied = true;
  keepFor(CODESET, made.user, made.set);
  showCodes("paste");
});
$("keep-file").addEventListener("click", () => {
  if (!made) return;
  const url = URL.createObjectURL(new Blob([codesText(made.codes) + "\n"], { type: "text/plain" })), a = document.createElement("a");
  a.href = url;
  a.download = "skate-lodge-recovery-codes.txt";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  show("keep-done");
  say("keep-msg", "Keep the file somewhere only you can open.");
});
$("paste-again").addEventListener("click", async () => {
  if (made) return say("paste-msg", (await copyCodes()) ? "Copied." : "This device didn't let the page copy.");
  startCodes();
});
/* The set before this one works until here. */
async function codesIn(msg) {
  const id = me?.user?.id, set = made?.set || keptFor(CODESET, id);
  if (!set) return render();
  for (const b of ["paste-done", "keep-done"]) $(b).disabled = true;
  say(msg, "One moment…");
  const { data, error } = await Promise.resolve(sb.rpc("recovery_saved", { p_set: set })).catch((e) => ({ error: e }));
  for (const b of ["paste-done", "keep-done"]) $(b).disabled = false;
  if (error) return say(msg, "Can't reach Skate Lodge right now. Check your signal and try again.");
  if (data !== true) {
    say(msg, "These were replaced by a newer set. Start again, and delete these from your password app.");
    made = null;
    keepFor(CODESET);
    return say("paste-again", "Start again with new codes");
  }
  made = null;
  wantCodes = justSet = false;
  keepFor(CODESET);
  keepFor(LATER);
  $("keep-pass").replaceChildren();
  render();
}
$("paste-done").addEventListener("click", () => codesIn("paste-msg"));
$("keep-done").addEventListener("click", () => codesIn("keep-msg"));
$("keep-later").addEventListener("click", () => {
  made = null;
  wantCodes = false;
  skipCodes = true;
  $("keep-pass").replaceChildren();
  if (codesAre?.ask) keepFor(LATER, me?.user?.id, "ask");
  render();
});
function startCodes() {
  made = null;
  keepFor(CODESET);
  wantCodes = true;
  skipCodes = false;
  for (const id of ["keep", "paste"]) show(id, false);
  render();
}

/* Profile's line, the part it opens, and the one card at the top. */
async function drawCodes(status, left = 2) {
  const who = me?.user?.id, s = await status;
  if (!isStill(who) || !$("keep").hidden || !$("paste").hidden) return;
  if (!s) onceMore(left, () => isStill(who) && drawCodes(codesStatus(), left - 1));
  codesAre = s;
  const on = Boolean(s) && !s.none;
  show("go-codes", on);
  show("codes", on);
  const card = cardFor(s, keptFor(LATER, who) || "");
  show("codes-card", Boolean(card));
  if (card) {
    for (const [id, words] of [["cc-h", card.title], ["cc-p", card.text], ["cc-go", card.go], ["cc-no", card.no]]) say(id, words);
    show("cc-no", Boolean(card.no));
    $("cc-go").onclick = card.what === "find" ? () => foundCodes() : startCodes;
    $("cc-no").onclick = card.what === "find" ? startCodes : () => {
      keepFor(LATER, who, card.what);
      show("codes-card", false);
      $("ac-h").focus({ preventScroll: true });
    };
  }
  if (!on) return;
  say("v-codes", s.ask ? "Not saved" : `${s.left} left`);
  $("rc-pass").replaceChildren(...(s.ask ? [] : [passOf({ used: s.used, left: s.left })]));
  say("rc-says", s.ask ? "They're how you get back in if you lose your password or your phone." : "Each code works once.");
  for (const id of ["rc-check", "rc-ends"]) show(id, !s.ask);
  if (s.ask) show("form-check", false);
  say("rc-new", s.ask ? "Get my codes" : "Make new codes");
  if (codesSaid) say("rc-msg", codesSaid), (location.hash = "#v=codes"), (codesSaid = "");
}
async function foundCodes() {
  const { error } = await Promise.resolve(sb.rpc("check_recovery_code")).catch((e) => ({ error: e }));
  if (!error) show("codes-card", false);
}
$("rc-new").addEventListener("click", startCodes);
$("rc-check").addEventListener("click", () => {
  show("rc-check", false);
  show("form-check");
  say("rc-msg", "");
  $("rc-code").focus();
});
$("form-check").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = cleaned($("rc-code").value);
  if (!OWN.test(code)) return say("rc-msg", "A recovery code is 12 letters and numbers.");
  say("rc-msg", "Checking…");
  const { data, error } = await Promise.resolve(sb.rpc("check_recovery_code", { p_code: code })).catch((err) => ({ error: err }));
  if (error) return say("rc-msg", "Can't reach Skate Lodge right now. Check your signal and try again.");
  if (!data?.ok) return say("rc-msg", data?.why === "limit" ? "That's the most checks for today. Try again tomorrow." : "That one doesn't work. It may be used, or from an older set.");
  $("rc-code").value = "";
  show("form-check", false);
  show("rc-check");
  say("rc-msg", "That one works. It wasn't used up.");
  if (codesAre?.find) codesAre.find = false, show("codes-card", false);
});

/* ---------- a new password: the email link, then the code, then the password ---------- */

$("form-reset").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pw = $("reset-password").value;
  const { data: me } = await sb.auth.getUser();
  const { data: profile } = me.user ? await sb.from("profiles").select("username").eq("id", me.user.id).maybeSingle() : { data: null };
  const weak = passwordProblem(pw, { email: me.user?.email || "", username: profile?.username || "" });
  if (weak) return say("reset-msg", weak);
  say("reset-msg", "Checking your password hasn't turned up in a data breach…");
  const seen = await breachCount(pw);
  if (seen === null) return say("reset-msg", "The password check isn't available right now. Try again in a minute.");
  if (seen > 0) return say("reset-msg", "That password has turned up in known data breaches. Choose another.");
  saving = true;
  const { error } = await sb.auth.updateUser({ password: pw });
  saving = false;
  $("reset-password").value = "";
  if (error) return say("reset-msg", "That didn't work. Choose a password you haven't used here before, and check your signal.");
  /* Anyone who knew the old password is signed out everywhere else. */
  await keepOnlyThisPhone();
  const { error: still } = (await sb.auth.signOut({ scope: "others" }).catch((error) => ({ error }))) || {};
  say("reset-msg", still ? "Saved, but your other devices may still be signed in. When you have signal, tap Sign out on every device." : "Saved. Every other device has been signed out.");
  setRecovering(null);
  setTimeout(render, still ? 6000 : 1500);
});

$("reset-out").addEventListener("click", () => {
  setRecovering(null);
  $("reset-password").value = "";
  say("reset-msg", "");
  render();
});

/* ---------- signed in ---------- */

async function drawOwner(who, left = 2) {
  const { data: owner, error } = await sb.rpc("am_i_owner");
  if (!isStill(who)) return;
  if (error) onceMore(left, () => isStill(who) && drawOwner(who, left - 1));
  show("owner", owner === true);
}
async function signedIn(user, profile) {
  me = { user, profile };
  lost = gone = false;
  const status = codesStatus();
  if (await codesStep(user, status)) return;
  show("keep", false);
  show("paste", false);
  /* A club half started: its own page opens it. Once in each tab, as below. */
  try {
    if (waitingStart(user.id, { email: user.email }) && !sessionStorage.getItem("skatelodge.startclub.sent")) {
      sessionStorage.setItem("skatelodge.startclub.sent", "1");
      keepPick(null);
      return location.replace("/start");
    }
  } catch {}
  /* A friend code or a club invite scanned before signing in waits in this tab: finish it on its own page. The club's
     waited unseen (bug hunt, 2026-12-04). */
  try {
    if (sessionStorage.getItem("skatelodge.friendcode.v1")) return location.replace("/friends");
    /* Once in each tab, so a Club page that can't load never keeps anyone from their account. */
    const { code } = waitingClubCode() || {};
    if (code && sessionStorage.getItem("skatelodge.clubcode.sent") !== code) {
      sessionStorage.setItem("skatelodge.clubcode.sent", code);
      keepPick(null);
      return location.replace("/club");
    }
  } catch {}
  if (pickingFor(user.id)) return drawPick();
  show("pick", false);
  say("hello", `Hello, ${profile.username}`);
  say("who", `${user.email} · ${profile.age_band === "18+" ? "18 and over" : "13 to 17"} · two step sign in on`);
  topOf("you");
  drawYou(profile.username, { still: () => isStill(user.id), stamps: () => countOf("rink_stamps") });
  drawChoices(() => isStill(user.id));
  showLastSync(user.id);
  drawCoaches();
  /* The one card at the top comes with the rest, not after it, so nothing moves under a finger (sweep 7, 2026-12-28). A slow answer
     isn't waited for. */
  if ($("home").hidden) {
    const card = await Promise.race([status, soon(700)]);
    if (!isStill(user.id)) return;
    if (card) await drawCodes(card, 0);
  }
  $("movein-ask").checked = asksEachSignIn(user.id);
  for (const id of ["home", "ac-card", "in", "leave"]) show(id);
  atHome();
  /* The invite form shows only for the owner; the database refuses anyone else anyway. */
  await drawOwner(user.id);
  drawCodes(status);
  drawBlocked();
  drawSharing();
  drawAlerts();
  if (pushAllowed(lastSync(), user.id)) {
    /* Everything new on this phone goes up, and anything from another device comes down, without a button. */
    autoSync().then(() => {
      showLastSync(user.id);
      showLearned(); // tried on another device
    });
  } else {
    await askMoveIn();
  }
}

/* Before this phone's own log goes into an account for the first time, the skater says yes. A phone with nothing on it
   (no sessions, jumps or plan) just brings the account's log down. After "Not now" it isn't asked again until Sync now
   or, with "Ask at every sign-in" on, the next sign-in (the owner, 2026-12-03). A question Sync now opened stays open
   when the page draws itself again, as it does each time the app comes back on screen (askedByTap, kept at the top). */
async function askMoveIn({ force = false } = {}) {
  const { user, profile } = me;
  if (force) askedByTap = true;
  const n = await localCounts();
  const next = moveInStep({ user: user.id, lastUser: lastSync()?.user || null, counts: n, asked: askedByTap });
  if (next.step === "sync") {
    await firstSync();
    return;
  }
  if (next.step === "quiet") {
    show("movein", false);
    say("sync-msg", QUIET_WORDS);
    $("in").open = true; // Sync now, in sight
    return;
  }
  const { what, them } = moveInWhat(n);
  say("movein-text", next.warn
    ? `This device was used with a different Skate Lodge account. It has ${what}. Move ${them} into your account, ${profile.username}? Only say yes if ${them === "it" ? "it's" : "they're"} yours.`
    : `This device has ${what} from before you signed in. Move ${them} into your account, ${profile.username}?`);
  say("movein-msg", "");
  show("movein");
  say("sync-msg", "Waiting for your answer, at the top.");
  if (force) $("movein").scrollIntoView({ block: "center" });
}

/* What a sync did, in words. A record the account refused (out.skipped: a day it won't take, say) stays on this phone
   only, so the page says so instead of a plain "Synced" (sweep, 2026-12-13). */
function syncedWords(r) {
  const old = r.before ? ` ${r.before === 1 ? "1 record is" : `${r.before} records are`} from before you started fresh, so ${r.before === 1 ? "it stays" : "they stay"} on this device only.` : "";
  const base = (r.fresh ? "You started fresh on another device, so this one cleared its older copy." : `Synced: ${r.up} saved to your account, ${r.down} added to this device.`) + old;
  if (!r.skipped) return base;
  const n = r.skipped === 1 ? "1 record" : `${r.skipped} records`;
  return `${base} ${n} couldn't be saved to your account (the account wouldn't take ${r.skipped === 1 ? "it" : "them"}), so ${r.skipped === 1 ? "it stays" : "they stay"} on this device only.`;
}

/* No signal, on a page opened with some, used to read "Not signed in" (sweep 3, 2026-12-23). */
const stoppedWords = (err) => (noSignal(err) ? "Can't reach your account right now. What's on this device goes there when you have signal." : "Sync stopped: " + err.message);

async function firstSync() {
  try {
    const r = await syncNow(sb, { firstTime: true, onStep: (t) => say("sync-msg", t) });
    say("sync-msg", syncedWords(r));
    show("movein", false);
    askedByTap = false;
    /* The log here is this account's now: no old "Not now" may hide the question from anyone later. */
    forgetAllNotNow();
  } catch (err) {
    say("sync-msg", stoppedWords(err));
  }
}

$("movein-yes").addEventListener("click", async () => {
  $("movein-yes").disabled = true;
  await firstSync();
  $("movein-yes").disabled = false;
});
$("movein-no").addEventListener("click", () => {
  show("movein", false);
  /* Neither the cloud beside You nor this page asks again about a log this account said "Not now" to (account/movein.js). */
  askedByTap = false;
  rememberNotNow(me.user.id);
  say("sync-msg", QUIET_WORDS);
});

$("movein-ask").addEventListener("change", () => {
  if (me?.user?.id) setAskEachSignIn(me.user.id, $("movein-ask").checked);
});

function showLastSync(userId) {
  const last = lastSync();
  if (!last || last.user !== userId) return say("sync-msg", "Not synced on this device yet.");
  const min = Math.round((Date.now() - new Date(last.at)) / 60000), at = min < 1 ? "just now" : min < 60 ? `${min} min ago`
    : new Date(last.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  /* "Everything" only when it is: something may still be on its way, or be what the account wouldn't take. */
  say("sync-msg", somethingWaiting() ? `Saved ${at}. Newer changes are still on their way.` : Number(last.only) ? `Saved ${at}, but ${last.only === 1 ? "1 record is" : `${last.only} records are`} only on this device.` : `Everything saved, ${at}`);
}

$("sync").addEventListener("click", async () => {
  $("sync").disabled = true;
  try {
    const r = await syncNow(sb, { onStep: (t) => say("sync-msg", t) });
    if (r.ask) await askMoveIn({ force: true });
    else say("sync-msg", syncedWords(r));
  } catch (err) {
    say("sync-msg", stoppedWords(err));
  }
  $("sync").disabled = false;
});

$("change-password").addEventListener("click", async () => {
  const { data } = await sb.auth.getUser();
  if (!data.user?.email) return;
  if (!EMAILS) {
    /* A fresh code from the authenticator first, so an unlocked phone left on a bench isn't enough. */
    recovering = fresh = true; // in memory only: a reload ends it, never skips the code
    return render();
  }
  if (!(await sendReset(data.user.email))) return say("leave-msg", "Can't reach Skate Lodge right now. Check your signal and try again.");
  askMail("recovery", data.user.email, true);
});

$("form-invite").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { data, error } = await sb.rpc("make_invite", { p_email: $("invite-email").value.trim(), p_days: 14 });
  say("invite-msg", error ? "That invite couldn't be made." : `Invite code: ${data}. Give it to them with the email it's for. It works once, for 14 days.`);
});

$("signout").addEventListener("click", async () => {
  /* This phone stops getting this account's alerts (the separate review, 2026-12-02). */
  await turnOff().catch(() => {});
  forgetClub();
  await sb.auth.signOut({ scope: "local" });
  render();
});
$("signout-all").addEventListener("click", async () => {
  await forgetEverywhere();
  forgetClub();
  /* Without signal the library keeps this sign-in, and nothing said so (sweep 3, 2026-12-23). */
  const { error } = (await sb.auth.signOut({ scope: "global" }).catch((e) => ({ error: e }))) || {};
  await render();
  if (error && me) say("leave-msg", "That didn't go through, so you're still signed in here and on your other devices. Try again when you have signal.");
});

/* This phone's own parts, for clearing it (account/clear.js). */
function phoneParts() {
  let tab = null;
  try {
    tab = sessionStorage;
  } catch {}
  return {
    storage: localStorage, tab,
    deleteJumps: async () => (await import("./jump/history.js")).deleteAll(),
    deleteMusic: async () => (await import("./music/store.js")).dropAllMusic(),
    deleteJournal: async () => (await import("./journal/store.js")).dropAllPages(),
  };
}

$("signout-clear").addEventListener("click", async () => {
  /* "They stay in your account" only when this phone's log was moved in; otherwise they're gone for good. */
  const movedIn = pushAllowed(lastSync(), me?.user?.id);
  /* What the account wouldn't take, or that is from before a fresh start, is only here (sweep 3, 2026-12-23). */
  const onlyHere = () => (movedIn && Number(lastSync()?.only)) || 0, told = onlyHere();
  const gone = (n) => `${n === 1 ? "1 record isn't" : `${n} records aren't`} in your account, only on this device, so ${n === 1 ? "it'll" : "they'll"} be gone for good.`;
  const what = told ? `Your practice log, Jump Lab results and journal are removed from this device. ${gone(told)} The rest stays in your account. Clips kept only on this device, and your program music, are deleted too.`
    : movedIn ? "Your practice log, Jump Lab results and journal are removed from this device. They stay in your account. Clips kept only on this device, and your program music, are deleted too."
      : "The practice log, Jump Lab results and journal on this device are removed. They haven't been moved into your account, so they'll be gone for good. Clips and your program music are deleted too.";
  if (!(await askFirst($("signout-clear"), "Sign out and clear this device?", what, "Sign out and clear"))) return;
  /* It says what was left, never "cleared" when something wasn't (the separate review, 2026-12-03). Saves still on their
     way to the account go first; if they can't, nothing is removed. */
  const result = await signOutAndClear({
    sendFirst: async () => {
      if (!movedIn || !somethingWaiting()) return true;
      await autoSync();
      return !somethingWaiting();
    },
    /* That sync may have found more the account won't take, which the first question didn't say. */
    stillClear: () => onlyHere() <= told || askFirst($("signout-clear"), "Sign out and clear this device anyway?", gone(onlyHere()), "Clear it anyway"),
    signOut: async () => {
      /* A sync already running (this page starts one each time it draws) finishes first: it used to write the
         account's log and jumps back onto the phone after it said "cleared" (bug hunt, 2026-12-04). And none starts
         while the alerts are turned off and the sign-out happens (the separate review, 2026-12-04). */
      await whenIdle(async () => {
        await turnOff().catch(() => {});
        await sb.auth.signOut({ scope: "local" });
      });
    },
    signedIn: async () => Boolean((await sb.auth.getSession()).data.session),
    ...phoneParts(),
  });
  await render();
  say(result.signedOut ? "in-msg" : "leave-msg", clearWords(result));
});

/* Everything kept in the account, as one file (privacy.html, "Taking it with you"): the tables the account may read, and
   what is read only through the database's own functions: friends and requests, clubs, coaching (coaches, what each
   may see, homework and cue cards, and a coach's own students), blocks, picks and "Count me", Double XP, the inbox
   with its schedule alerts, and the reports this skater sent that are still open (0021's my_reports). The file held the
   tables only (bug hunt, 2026-12-04). */
const DOWNLOAD_TABLES = ["profiles", "practice_plans", "practice_sessions", "practice_entries", "jump_results", "rink_stamps", "office_logs", "weekly_goals", "reported_sessions", "inbox_read", "programs", "journal_pages", "ice_picks", "my_ice_choices", "skill_drills", "phone_settings", "skates", "aches", "punch_cards", "warmups", "first_day", "fresh_starts", "week_picks", "shop_stars", "password_notices", "club_waits"];
/* The order each table is read in, by what makes a row one of a kind: pages of 1,000 without an order can miss a row or
   hold it twice (sweep 3, 2026-12-23). The rest are one row a skater. */
const DOWNLOAD_ORDER = { practice_sessions: ["id"], practice_entries: ["session_id", "position"], jump_results: ["id"], rink_stamps: ["rink_id"], office_logs: ["id"], weekly_goals: ["from_week"], reported_sessions: ["session_id"], inbox_read: ["key"], programs: ["id"], journal_pages: ["program_id", "day"], skill_drills: ["skill_id"], password_notices: ["id"], club_waits: ["club_id"] };
const DOWNLOAD_CALLS = [["pages_opened", "my_pages_opened"], ["online_and_pond", "my_online_kept"], ["friends", "my_friends"], ["clubs", "my_clubs"], ["coaching", "my_coaching"], ["students", "my_students"], ["blocks", "my_blocks"], ["picks", "my_ice"], ["ice_moved", "my_ice_moves"], ["double_xp", "my_fresh_ice"], ["extras", "my_extras_kept"], ["stuffed_animals", "my_toys"], ["inbox", "my_inbox"], ["reports", "my_reports"], ["skate_extras", "my_skate_extras"], ["rink_sharing", "my_rink_sharing"], ["coach_clips", "my_coach_clips"], ["here_now", "my_here_now"], ["skater_names", "my_skater_names"], ["club_life", "my_club_life"], ["coach_videos", "my_coach_videos"]];

async function download() {
  const all = { app: "Skate Lodge", exportedAt: new Date().toISOString() };
  for (const t of DOWNLOAD_TABLES) {
    /* The first-day record (0045) when you started fresh (0048) picks for next week (0050) and starred shops (0087), one row each: left out, not failed, on a database
       that doesn't have them yet. */
    if (t === "first_day" || t === "fresh_starts" || t === "week_picks" || t === "shop_stars") {
      const r = await sb.from(t).select("*").range(0, 9);
      if (r.error && (r.error.code === "PGRST205" || r.error.code === "42P01")) continue;
      if (r.error) throw new Error(r.error.message);
      all[t] = r.data;
      continue;
    }
    all[t] = await allRows((a, b) => (DOWNLOAD_ORDER[t] || []).reduce((q, by) => q.order(by), sb.from(t).select("*")).range(a, b));
  }
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  for (const [key, name] of DOWNLOAD_CALLS) {
    const { data, error } = await sb.rpc(name, name === "my_ice" ? { p_from: today, p_to: today } : {});
    /* Past skater names (0051), last on and pond stickers (0052), club life (0060), coaches' videos (0066), pages opened (0070), buddies and minutes (0080), stuffed animals (0083): left out, not failed, on a database that doesn't have them yet. */
    if ((name === "my_skater_names" || name === "my_online_kept" || name === "my_club_life" || name === "my_coach_videos" || name === "my_pages_opened" || name === "my_extras_kept" || name === "my_toys") && error?.code === "PGRST202") continue;
    if (error) throw new Error(error.message);
    /* my_ice answers for the Ice page, with other skaters' counts and suggestions: only this skater's own part. */
    all[key] = name === "my_ice"
      ? { count_me: data?.count_me ?? null, picks: data?.picks ?? [], my_changes_waiting: (data?.waiting || []).filter((c) => c.mine) }
      : data;
    /* When friends were last on, what their skaters wear, their level, their buddy and the stuffed animal they hold: theirs, and not part of your file. */
    if (name === "my_friends" && Array.isArray(data?.friends)) all[key] = { ...data, friends: data.friends.map(({ on, outfit, wearing, level, buddy, toy, ...f }) => f) };
    /* So is what a coach's students wear and practiced, which they can stop showing at any time (0073; the separate review, 2026-12-24). */
    if (name === "my_students" && Array.isArray(data)) all[key] = data.map(({ username, since, club }) => ({ username, since, club }));
  }
  /* Your own photo in a club (0091), the picture itself, unless photos are switched off or someone reported it. */
  const pics = all.club_life?.club_photos || [];
  for (let i = 0; i < pics.length; i += 12) {
    const some = pics.slice(i, i + 12), r = await (await import("./messages/api.js")).ask("faces", { ids: some.map((f) => f.id) });
    if (!r?.ok) throw new Error("photos"); // a file is never quietly short
    for (const f of some) if (r.photos?.[f.id]) f.jpeg_base64 = r.photos[f.id];
  }
  /* What you wrote, unlocked by the server (0054). Other people's messages are theirs. */
  all.messages = await (await import("./messages/api.js")).allMine();
  return all;
}

$("download").addEventListener("click", async () => {
  let all;
  try {
    all = await download();
  } catch {
    return say("leave-msg", "The download couldn't be made right now. Try again in a minute.");
  }
  const blob = new Blob([JSON.stringify(all, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url;
  a.download = `skate-lodge-account-${todayISO()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});

/* ---------- Delete my data (account/wipe.js; the owner, 2026-12-22) ---------- */

const countOf = async (table) => {
  const { count, error } = await sb.from(table).select("*", { count: "exact", head: true });
  return error ? null : count;
};
/* What the account and this phone hold, the larger of the two for what both keep. */
async function wipeCounts(kind) {
  const here = await localCounts();
  if (kind === "phone") return here;
  const [sessions, jumps, stamps, programs, pages] = await Promise.all(["practice_sessions", "jump_results", "rink_stamps", "programs", "journal_pages"].map((t) => countOf(t).catch(() => null)));
  const most = (a, b) => Math.max(a || 0, b || 0);
  return { sessions: most(sessions, here.sessions), jumps: most(jumps, here.jumps), stamps, programs: most(programs, here.programs), pages: most(pages, here.pages) };
}

setUpWipe({
  kinds: () => (me ? "account" : "phone"),
  paused: () => Boolean(me?.profile.closed_at),
  notMine: () => Boolean(me) && !pushAllowed(lastSync(), me.user.id),
  counts: wipeCounts,
  download: () => $("download").click(),
  closed: () => (sb ? render() : location.reload()),
  run: (kind, word, code) => {
    const user = me?.user?.id;
    return wipe({
      kind, word, code, quiet: whenIdle, phone: phoneParts(),
      verify: async (digits) => {
        const { data: list } = await sb.auth.mfa.listFactors();
        const factor = list?.totp?.[0];
        return Boolean(factor) && !(await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: digits })).error;
      },
      remote: async () => {
        const { data, error } = await sb.rpc(kind === "fresh" ? "start_fresh" : "delete_my_account");
        /* The database's own refusals carry a code; without one, no answer came back. */
        if (error?.message === "president") return { ok: false, why: "You're a club's president. On the Club page, make another member the president, or remove the other members. Then delete your account." };
        if (error) return error.code ? { ok: false } : { unsure: true };
        return kind === "fresh" ? data : { ok: true };
      },
      after: async (answer, left) => {
        /* A log this phone couldn't remove is marked as someone else's for the next account here (account/movein.js). */
        if (left.includes("log") && kind === "account") rememberNotNow(user);
        /* Clips sent to or from this account were deleted with it; their files go now. */
        ringSweep();
        if (kind === "fresh") return startedFresh(user, answer.at, left);
        await turnOff().catch(() => {});
        await sb.auth.signOut({ scope: "local" });
      },
    });
  },
});

/* ---------- sharing: "count me" (phase 5), off until the skater turns it on ---------- */

/* Signed out, or another account signed in, while a card's answer was on its way: the card isn't drawn (sweep 3,
   2026-12-23: blocked names showed on the signed-out page). */
const isStill = (who) => Boolean(who) && me?.user?.id === who && !mailing;

async function drawSharing(left = 2) {
  const who = me?.user?.id;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const { data, error } = await sb.rpc("my_ice", { p_from: today, p_to: today });
  if (!isStill(who)) return;
  if (error) onceMore(left, () => isStill(who) && drawSharing(left - 1));
  if (error || !data || typeof data.count_me !== "boolean") return show("sharing", false);
  $("count-me").checked = data.count_me;
  /* Counting starts at 18 (the owner, 2026-12-02); the database refuses it below that too. */
  const adult = data.may_count === true;
  $("count-me").disabled = !adult;
  say("sharing-msg", adult ? "" : "You can be counted once you're 18. You still see the counts, and still get alerts for sessions you pick.");
  show("sharing");
}
$("count-me").addEventListener("change", async (e) => {
  const on = e.target.checked;
  e.target.disabled = true;
  const { data, error } = await sb.rpc("set_count_me", { p_on: on });
  e.target.disabled = false;
  if (error || !data?.ok) {
    e.target.checked = !on;
    return say("sharing-msg", data?.why || "That didn't save. Try again in a minute.");
  }
  say("sharing-msg", on ? "You're counted on sessions you pick. Never by name." : "You're no longer counted.");
});

/* ---------- lock-screen alerts on this phone (0020; the owner chose fixed words, 2026-12-02) ---------- */

async function drawAlerts() {
  const who = me?.user?.id;
  const support = pushSupport();
  if (support === "no") return show("alerts", false);
  if (support === "home-screen") {
    $("push-on").disabled = true;
    say("alerts-msg", `On an iPhone, add Skate Lodge to the Home Screen and open it from there to turn these on: the steps are under "Add to Home Screen" below. It gets the icon chosen in Themes (now ${iconWords(iconOf())}): choose first, since changing it later means deleting it from the Home Screen and adding it again.`);
    return show("alerts");
  }
  /* A push address the phone renewed is saved again first, so the switch shows the truth (second look, 2026-12-05). */
  const renewed = await renewAlerts().catch(() => "later");
  const st = await pushState().catch(() => null);
  if (!isStill(who)) return;
  if (!st || !st.key) return show("alerts", false);
  $("push-on").checked = st.saved;
  $("push-on").disabled = !st.on && !st.saved;
  const ask = renewed === "ask" && st.on && !st.saved;
  say("alerts-msg", !st.on ? "Lock screen alerts are switched off for now." : ask ? "This device renewed its alerts, so they may have stopped. Turn them on again to keep getting them." : "");
  show("alerts");
}
$("push-on").addEventListener("change", async (e) => {
  const on = e.target.checked;
  e.target.disabled = true;
  const r = await (on ? turnOn() : turnOff()).catch(() => ({ ok: false, why: "That didn't work. Try again in a minute." }));
  e.target.disabled = false;
  if (!r.ok) {
    e.target.checked = !on;
    return say("alerts-msg", r.why);
  }
  say("alerts-msg", on ? "On. This device alerts you to every message, and when a session you picked changes." : "Off for this device.");
  if (on) ringPush();
});

/* ---------- blocked accounts: the only list of blocks, and only your own ---------- */

async function drawBlocked(left = 2) {
  const who = me?.user?.id;
  const { data, error } = await sb.rpc("my_blocks");
  if (!isStill(who)) return;
  if (error) onceMore(left, () => isStill(who) && drawBlocked(left - 1));
  if (error || !Array.isArray(data)) return say("v-blocked", ""), show("blocked", false);
  say("v-blocked", data.length ? String(data.length) : "None");
  say("blocked-why", data.length ? "They can't see you, find you or ask to be friends. They aren't told." : "No one. To block someone, tap ⋯ beside their name.");
  $("blocked-list").hidden = !data.length;
  $("blocked-list").replaceChildren(...data.map((b) => {
    const row = document.createElement("div");
    row.className = "lk-ln";
    const av = document.createElement("span");
    av.className = "sf-av";
    av.textContent = String(b.username || "?").slice(0, 1).toUpperCase();
    if (/^#[0-9a-f]{6}$/.test(b.avatar_colour || "")) av.style.setProperty("--c", b.avatar_colour);
    const who = document.createElement("span"), name = document.createElement("b");
    who.className = "lk-words";
    name.textContent = b.username;
    who.append(name);
    const un = document.createElement("button");
    un.type = "button";
    un.className = "lk-pill lk-pill--soft";
    un.textContent = "Unblock";
    un.setAttribute("aria-label", `Unblock ${b.username}`);
    un.addEventListener("click", async () => {
      un.disabled = true;
      const { error: e } = await sb.rpc("unblock_user", { p_username: b.username });
      if (e) {
        un.disabled = false;
        return say("blocked-msg", "That didn't go through. Try again in a minute.");
      }
      say("blocked-msg", `${b.username} is unblocked.`);
      drawBlocked();
    });
    row.append(av, who, un);
    return row;
  }));
  show("blocked");
}
