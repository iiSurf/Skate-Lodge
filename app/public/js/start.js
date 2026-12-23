/* Start a club (design/start-a-club.jpg, approved by the owner 2026-12-22; CLUBS.md). With an account: the club's name and a tap.
   Without one: the club and you on one page, then two-step sign-in and a username on the account page, and back here to
   open the club. The database decides everything (0058_start_a_club.sql).

   Cloudflare's robot check is fetched only here, and only for someone with no account; every other page refuses outside code
   (vercel.json). */

import { getClient } from "./account/client.js";
import { gameCall } from "./account/auto.js";
import { breachCount, passwordProblem } from "./account/breach.js";
import { bornFrom, thirteen } from "./account/age.js";
import { needWhy, explainNeed } from "./account/need.js";
import { keepStart, waitingStart, forgetStart, CLUB_NAME, tidyName } from "./start/name.js";
import { ringPush } from "./push.js";

const $ = (id) => document.getElementById(id);
const say = (id, text) => ($(id).textContent = text);
const YOUNG = "skatelodge.young.v1"; // the same answer the account page keeps

const NO = {
  off: "Starting a club is switched off for now. Try again another day.",
  name: "Use 2 to 60 letters and numbers. Spaces and ' & . - are fine too.",
  word: "Choose a different name.",
  taken: "A club with that name is already here. Ask its president for the link.",
  limit: "That's the most for today. Try again tomorrow.",
  many: "Skate Lodge needs to check the clubs you've started first.",
};

let sb = null;
async function begin() {
  sb = await getClient();
  const { data } = sb ? await sb.auth.getSession() : { data: null };
  const user = data?.session?.user;
  $("loading").hidden = true;
  if (!sb || (!user && needWhy() === "away")) return explainNeed({ failed: true });
  if (!user) return signedOut();
  const mine = await gameCall("my_clubs");
  if (mine?.error) return explainNeed({ failed: true });
  /* Signed in, but the code or the username is still to do: the account page has both. */
  if (!mine) return needWhy({ failed: false }) === "away" ? explainNeed({ failed: true }) : location.replace("/account");
  $("form-start").hidden = false;
  const name = waitingStart(user.id);
  if (!name) return $("st-name").focus();
  forgetStart();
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
  if (!r?.ok) return say("st-msg", NO[r?.why] || "That didn't go through. Look on your Club page before you try again.");
  ringPush(); // the owner's phone, if alerts are on
  if (r.id) return location.replace(`/club#ready=${r.id}`);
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

const isYoung = () => {
  try {
    return localStorage.getItem(YOUNG) === "1";
  } catch {
    return false;
  }
};
function tooYoung() {
  try {
    localStorage.setItem(YOUNG, "1");
  } catch {}
  $("nu-password").value = "";
  $("form-new").hidden = $("steps").hidden = true;
  $("young").hidden = false;
}

let config = {}, widget = null, robot = null; // robot: Cloudflare's pass, good once and for 5 minutes
async function signedOut() {
  config = await fetch("/api/config").then((r) => r.json()).catch(() => ({}));
  if (isYoung()) return tooYoung();
  if (!config.robotKey) return ($("closed").hidden = false);
  say("st-over", "Start a club · 1 of 3");
  $("st-over").hidden = false;
  $("st-today").hidden = true;
  say("st-h", "Your club and you");
  $("steps").hidden = $("form-new").hidden = false;
  drawRobot();
}

function drawRobot() {
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  s.onload = () => {
    if (!window.turnstile) return s.onerror();
    say("robot-msg", "");
    widget = window.turnstile.render("#robot", {
      sitekey: config.robotKey, action: "start-club", size: "flexible", theme: "light",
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

function checkAge() {
  const born = bornFrom($("nu-month").value, $("nu-year").value);
  if (born && !thirteen(born)) tooYoung();
}
$("nu-month").addEventListener("change", checkAge);
$("nu-year").addEventListener("input", () => $("nu-year").value.trim().length === 4 && checkAge());

let ticket = null; // kept for another try if only the last step fails
$("form-new").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("nu-go").disabled) return;
  const born = bornFrom($("nu-month").value, $("nu-year").value), name = tidyName($("nu-club").value);
  if (!born) return say("nu-msg", "Type the month and year you were born.");
  if (!thirteen(born)) return tooYoung();
  if (!CLUB_NAME.test(name)) return say("nu-msg", NO.name);
  const email = $("nu-email").value.trim().toLowerCase(), password = $("nu-password").value;
  if ($("nu-email2").value.trim().toLowerCase() !== email) return say("nu-msg", "The two emails aren't the same. Check them.");
  const weak = passwordProblem(password, { email });
  if (weak) return say("nu-msg", weak);
  if (!robot && !ticket) return say("nu-msg", "Wait for the robot check to finish, then tap Next.");
  $("nu-go").disabled = true;
  try {
    say("nu-msg", "Checking your password hasn't turned up in a data breach…");
    const seen = await breachCount(password);
    if (seen === null) return say("nu-msg", "The password check isn't available right now. Try again in a minute.");
    if (seen > 0) return say("nu-msg", `That password has turned up in ${seen.toLocaleString()} known data breaches, so it's easy to guess. Choose another.`);
    say("nu-msg", "Making your account…");
    if (!ticket) {
      const got = await fetch("/api/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: robot }) }).then((r) => r.json()).catch(() => null);
      freshRobot();
      if (!got?.ok) return say("nu-msg", got?.why === "robot" ? "The robot check ran out. It's running again: wait for it, then tap Next." : got?.why === "full" || got?.why === "off" ? "No more clubs can start today. Try again tomorrow." : "That didn't go through. Try again in a minute.");
      ticket = got.ticket;
    }
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { birth_year: String(born.y), birth_month: String(born.m), invite: ticket } } });
    if (error) {
      const lost = error.name === "AuthRetryableFetchError" && !error.status;
      if (!lost) ticket = null;
      return say("nu-msg", lost ? "The answer didn't come back. Check your signal, then try signing in on the Profile page: your account may be made." : "That didn't work. If you already have an account, sign in on the Profile page, then start your club from there.");
    }
    keepStart(name, data?.user?.id);
    $("nu-password").value = "";
    location.replace("/account");
  } finally {
    $("nu-go").disabled = false;
  }
});

begin();
