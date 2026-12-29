/* Start a club (design/start-a-club.jpg, approved by the owner 2026-12-22; CLUBS.md). With an account: the club's name and a tap.
   Without one: the club and you on one page, then two-step sign-in and a username on the account page, and back here to
   open the club. The database decides everything (0058_start_a_club.sql).

   /start#me is the same without the club: an account of your own (the owner, 2026-12-28; ACCOUNTS.md).

   Cloudflare's robot check is fetched only here, and only for someone with no account; every other page refuses outside code
   (vercel.json). */

import { getClient } from "./account/client.js";
import { gameCall } from "./account/auto.js";
import { breachCount, passwordProblem } from "./account/breach.js";
import { trouble } from "./account/trouble.js";
import { ageFirst, isYoung } from "./account/age.js";
import { needWhy, explainNeed } from "./account/need.js";
import { keepStart, waitingStart, forgetStart, CLUB_NAME, tidyName } from "./start/name.js";
import { ringPush } from "./push.js";

const $ = (id) => document.getElementById(id);
const say = (id, text) => ($(id).textContent = text);
/* "in": the whole night rink with one card on it. "other": a short top, for the steps and for words. */
const view = (v) => (document.body.dataset.view = v);
/* Three skaters on the ice: yours, and two made-up ones. */
const OTHERS = [["st-a", "out-2", { toque: "#1f7a4f", jacket: "#1f7a4f", pants: "#1b1c3a", gloves: "#f4f4f0", skates: "#f4f4f0", skin: "#f0c7a8", hair: "#a0662c" }], ["st-c", "out-0", { toque: "#a03a6a", jacket: "#d9508a", pants: "#3b2f6b", gloves: "#f4c04e", skates: "#f4f4f0", skin: "#7c4e33", hair: "#1e1611" }]];
import("./skill/pictures.js").then((m) => {
  m.yourPictures([{ img: $("st-b"), id: "night-stand" }]);
  m.picturesIn("start", OTHERS.map(([to, id, outfit]) => ({ img: $(to), id, outfit })));
}).catch(() => {});

const NO = {
  off: "Starting a club is switched off for now. Try again another day.",
  name: "Use 2 to 60 letters and numbers. Spaces and ' & . - are fine too.",
  word: "Choose a different name.",
  taken: "A club with that name is already here. Ask its president for the link.",
  limit: "That's the most for today. Try again tomorrow.",
  many: "Skate Lodge needs to check the clubs you've started first.",
};

/* An account and no club. */
const solo = location.hash === "#me";

let sb = null;
async function begin() {
  sb = await getClient();
  const { data } = sb ? await sb.auth.getSession() : { data: null };
  const user = data?.session?.user;
  if (!sb || (!user && needWhy() === "away")) return view("other"), explainNeed({ failed: true });
  if (!user) return signedOut();
  if (solo) return location.replace("/account");
  const mine = await gameCall("my_clubs");
  if (mine?.error) return view("other"), explainNeed({ failed: true });
  /* Signed in, but the code or the username is still to do: the account page has both. */
  if (!mine) return needWhy({ failed: false }) === "away" ? (view("other"), explainNeed({ failed: true })) : location.replace("/account");
  $("form-start").hidden = false;
  const name = waitingStart(user.id, { email: user.email });
  if (!name) return $("st-name").focus();
  /* Its answer was lost, and it went through: there it is. */
  if (mine.clubs?.some((c) => c.name === name) || mine.asked?.name === name) return forgetStart(), location.replace("/club");
  $("st-name").value = name;
  startIt(name);
}

/* ---------- with an account ---------- */

let starting = false;
async function startIt(name) {
  if (starting) return;
  if (!CLUB_NAME.test(name)) return say("st-msg", NO.name);
  starting = $("st-go").disabled = true;
  say("st-msg", "Starting your club…");
  const r = await gameCall("start_club", { p_name: name });
  starting = $("st-go").disabled = false;
  /* Kept for another try only when no answer came. */
  if (r?.ok || r?.why) forgetStart();
  if (!r?.ok) return say("st-msg", NO[r?.why] || "That didn't go through. Look on your Club page before you try again.");
  ringPush(); // the owner's phone, if alerts are on
  if (r.id) return location.replace(`/club#ready=${r.id}`);
  view("other");
  $("form-start").hidden = true;
  $("asked").hidden = false;
  say("asked-h", `You asked for ${r.club}`);
  $("asked-h").focus();
}
$("form-start").addEventListener("submit", (e) => {
  e.preventDefault();
  startIt(tidyName($("st-name").value));
});

/* ---------- without one: the club and you ---------- */

function tooYoung() {
  $("form-new").reset();
  $("form-new").hidden = $("steps").hidden = true;
  $("young").hidden = false;
}

let config = {}, widget = null, robot = null; // robot: Cloudflare's pass, good once and for 5 minutes
async function signedOut() {
  view("other");
  config = await fetch("/api/config").then((r) => r.json()).catch(() => ({}));
  if (isYoung()) return tooYoung();
  if (solo) {
    document.title = "Skate Lodge: make an account";
    say("st-h", "Make your account");
    import("./frame/visits.js").then((m) => m.countStep("signup")).catch(() => {});
  }
  if (!config.robotKey) return ($(solo ? "me-closed" : "closed").hidden = false);
  if (solo) {
    $("nu-club-row").hidden = $("nu-club").disabled = true;
    $("nu-have").hidden = true;
    $("me-have").hidden = $("form-new").hidden = false;
    return;
  }
  say("st-over", "Start a club · 1 of 3");
  $("st-over").hidden = false;
  say("st-h", "Your club and you");
  $("steps").hidden = $("form-new").hidden = false;
}

const ACTION = solo ? "new-account" : "start-club"; // the server gives a ticket of this kind only
const GO = solo ? "Make my account" : "Next";
let robotDrawn = false;
function drawRobot() {
  robotDrawn = true;
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  s.onload = () => {
    if (!window.turnstile) return s.onerror();
    say("robot-msg", "");
    widget = window.turnstile.render("#robot", {
      sitekey: config.robotKey, action: ACTION, size: "flexible", theme: "light",
      callback: (t) => (robot = t),
      "expired-callback": () => (robot = null),
      "error-callback": () => {
        robot = null;
        say("robot-msg", "The robot check didn't load. Check your signal, then open this page again.");
        return true;
      },
    });
  };
  s.onerror = () => say("robot-msg", "The robot check didn't load. Check your signal, then open this page again.");
  document.head.append(s);
}
/* A pass works once, so a try that got as far as our server needs a new one. */
function freshRobot() {
  robot = null;
  if (widget != null) window.turnstile.reset(widget);
}

/* The age first, alone (account/age.js). The robot check loads once the rest opens, so Cloudflare sees nobody under 13. */
const ageAsked = ageFirst({
  form: $("form-new"), more: $("nu-more"), button: $("nu-go"), words: GO, refuse: () => (tooYoung(), $("young-h").focus()),
  opened: () => {
    if (!robotDrawn) drawRobot();
    $(solo ? "nu-email" : "nu-club").focus();
  },
});

let ticket = null; // kept for another try if only the last step fails
$("form-new").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("nu-go").disabled) return;
  const age = ageAsked();
  if (!age) return;
  const name = tidyName($("nu-club").value);
  if (!solo && !CLUB_NAME.test(name)) return say("nu-msg", NO.name);
  const email = $("nu-email").value.trim().toLowerCase(), password = $("nu-password").value;
  if ($("nu-email2").value.trim().toLowerCase() !== email) return say("nu-msg", "The two emails aren't the same. Check them.");
  const weak = passwordProblem(password, { email });
  if (weak) return say("nu-msg", weak);
  if (!robot && !ticket) return say("nu-msg", `Wait for the robot check to finish, then tap ${GO}.`);
  $("nu-go").disabled = true;
  try {
    say("nu-msg", "Checking your password hasn't turned up in a data breach…");
    const seen = await breachCount(password);
    if (seen === null) return say("nu-msg", "The password check isn't available right now. Try again in a minute.");
    if (seen > 0) return say("nu-msg", `That password has turned up in ${seen.toLocaleString()} known data breaches, so it's easy to guess. Choose another.`);
    say("nu-msg", "Making your account…");
    if (!ticket) {
      const got = await fetch("/api/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: robot, action: ACTION }) }).then((r) => r.json()).catch(() => null);
      freshRobot();
      if (!got?.ok) return say("nu-msg", got?.why === "robot" ? `The robot check ran out. It's running again: wait for it, then tap ${GO}.` : got?.why === "full" || got?.why === "off" ? solo ? "No more accounts can be made today without a club's code. Try again tomorrow." : "No more clubs can start today. Try again tomorrow." : "That didn't go through. Try again in a minute.");
      ticket = got.ticket;
    }
    if (solo) forgetStart(); // a club given up on earlier, kept for this same email
    else keepStart(name, null, { email });
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { age_band: age, invite: ticket } } });
    if (error) {
      const lost = error.name === "AuthRetryableFetchError" && !error.status;
      if (!trouble(error, true)) ticket = null;
      if (error.status && error.status !== 429 && error.status < 500) forgetStart();
      return say("nu-msg", lost ? "The answer didn't come back. Check your signal, then try signing in on the Profile page: your account may already be made." : error.status === 429 ? trouble(error, true) : trouble(error, true) ? "Can't reach Skate Lodge right now. Wait a minute, then try signing in on the Profile page: your account may already be made." : `That didn't work. If you already have an account, sign in on the Profile page${solo ? "" : ", then start your club from there"}.`);
    }
    if (!solo) keepStart(name, data?.user?.id);
    $("nu-password").value = "";
    location.replace("/account");
  } finally {
    $("nu-go").disabled = false;
  }
});

/* "Loading…" stays until there's something to show: on a slow signal the page was blank (sweep 7, 2026-12-28). */
const ready = () => ($("loading").hidden = true);
begin().then(ready, ready);
