/* Page code from the bug hunt's second pass (2026-12-04), read as text since the pages need a browser. Each check is for
   one bug, and fails without its fix. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const js = (f) => read(`js/${f}`);

test("block or report from ⋯ tells the page, which redraws", () => {
  const menu = js("safety/menu.js");
  assert.match(menu, /export function openPersonMenu\(username, opener, extras = \[\], \{ onDone = null, open = null, skaterName = null, note: about = null, also = null \} = \{\}\)/);
  assert.match(menu, /if \(changed && onDone\) onDone\(changed\);/);
  assert.match(menu, /went\("block"\);\s*done\(`\$\{name\} is blocked\./);
  assert.match(menu, /went\(box\.checked \? "block" : "report"\);/);
  /* A video reported after its coach was blocked: the page still takes everything of that coach's away. */
  assert.match(menu, /if \(said && changed !== "block"\) went\("extra"\);/);
  assert.match(js("friends.js"), /openPersonMenu\(p\.username, b, extras, \{ onDone: refresh \}/);
  assert.match(js("club.js"), /openPersonMenu\(m\.username, dots, extras, \{ onDone: \(\) => open\(current\), note: /);
  assert.match(js("coach.js"), /openPersonMenu\(s\.username, dots, \[\], \{ onDone: \(what\) => \{\s*if \(what !== "block"\) return;\s*students = students\.filter\(\(x\) => x !== s\);\s*lostStudent\(s\.username\);[\s\S]{0,120}show\("home"\);/);
  assert.match(js("friends/mate.js"), /onDone: \(what\) => \{\s*if \(what === "report"\) return;\s*seen\.delete\(name\);\s*gone\(what\);/);
});

test("Friends: a waiting code with no signal says 'away'; a dropped signal after a code says so; teens never see Anyone chosen", () => {
  const f = js("friends.js");
  assert.match(f, /if \(pending\(\) && why !== "away"\) return \(\$\("signin"\)\.hidden = false\);/);
  assert.match(f, /\$\("result-ok"\)\.addEventListener\("click", async \(\) => \{[\s\S]{0,300}if \(!data \|\| data\.error\) return explainNeed/);
  assert.match(js("friends/choices.js"), /const who = !data\.adult && data\.who_may_ask === "anyone" \? "fof" : data\.who_may_ask;\s*for \(const r of document\.querySelectorAll\('input\[name="who"\]'\)\) \{\s*r\.checked = r\.value === who;\s*r\.disabled = !data\.adult && r\.value === "anyone";/);
  assert.doesNotMatch(f, /once clubs are here/);
});

test("Club: one invite per tap, the joined club opens, a dropped signal says so, and a waiting invite is named", () => {
  const c = js("club.js");
  assert.match(c, /if \(inviting\) return;\s*inviting = true;\s*if \(opener\) opener\.disabled = true;/);
  /* By the id the join answered, never the name: two clubs may share a name (sweep, 2026-12-13). */
  assert.match(c, /joinedId = r\?\.ok \? r\.id \?\? null : null;/);
  assert.match(c, /const joined = \(mine\.clubs \|\| \[\]\)\.find\(\(c\) => joinedId != null && c\.id === joinedId\);\s*if \(joined\) current = joined\.id;/);
  assert.match(c, /\$\("joined-ok"\)\.addEventListener\("click", async \(\) => \{[\s\S]{0,200}if \(!mine \|\| mine\.error\) return explainNeed/);
  assert.match(c, /await gameCall\("leave_club"[\s\S]{0,600}if \(!mine \|\| mine\.error\) \{/);
  assert.match(c, /if \(why === "account" && waitingClubCode\(\)\) \{\s*\$\("need-h"\)\.textContent = "Join your club";/);
  assert.match(read("club.html"), /<h2 id="need-h">Clubs need an account<\/h2>/);
  assert.match(js("account.js"), /waitingClubCode\(\)[\s\S]{0,220}return location\.replace\("\/club"\);/, "signing in comes back to Club");
  /* Any sign-out lets go of a waiting code, so the next person to sign in in this tab isn't joined with it (the separate
     review, 2026-12-04). */
  assert.match(js("account.js"), /if \(event === "SIGNED_OUT"\) \{[^}]*forgetWaitingCodes\(\);/);
  assert.match(js("account.js"), /function forgetWaitingCodes\(\) \{[\s\S]{0,160}for \(const k of \["skatelodge\.friendcode\.v1", "skatelodge\.clubcode\.v1"\]\) sessionStorage\.removeItem\(k\);/);
});

test("Coach: targets the log can record, the Pacific week, one send per tap, true words", () => {
  const c = js("coach.js");
  assert.match(c, /const offered = \[\["none", "No target"\], kind === "jumps" \? \["landed", "Number landed"\] : \["stars", "4 stars"\]\];/);
  assert.match(c, /if \(!offered\.some\(\(\[k\]\) => k === target\)\) target = "none";/);
  assert.match(c, /const iso = addDays\(weekKey\(todayIn\("America\/Los_Angeles"\)\), week\);/);
  assert.doesNotMatch(c, /now\.getDay\(\)/);
  assert.match(c, /if \(form\.dataset\.busy\) return;\s*form\.dataset\.busy = "1";/);
  assert.match(c, /once\(\$\("hw"\), async/);
  assert.match(c, /once\(\$\("cue"\), async/);
  assert.doesNotMatch(c, /Added to \$\{student\}'s plan/);
  assert.match(read("coach.html"), /president's invite only adds them to the club\./);
});

test("Profile: Remove friend only for a friend, back to where you came from, an outfit waits with no signal, true words", () => {
  const p = js("friends/mate.js");
  assert.match(p, /friend = Boolean\(c\.since\);/);
  assert.match(p, /const extras = friend \? \[\{ label: "Remove friend"/);
  assert.match(js("friends.js"), /\/club/, "a clubmate opened from Club goes back there");
  assert.match(js("profile.js"), /if \(friendName\) location\.replace\(`\/friends#u=\$\{friendName\}`\);/, "an old link to a friend's profile opens their page");
  assert.match(js("profile.js"), /nameIt\(signedIn, why === "away"\);/);
  assert.match(js("wardrobe.js"), /can = !away && /);
  assert.match(js("wardrobe.js"), /if \(busy \|\| !want\.outfit \|\| away\) return;/);
  assert.match(js("wardrobe.js"), /Friends and clubmates see it\./);
  assert.match(read("profile.html"), /Only your friends and clubmates see your profile/);
  assert.doesNotMatch(read("friends.html"), /shows your username, colour and title, nothing/);
});

test("every page with the top bar has the bell, but the first day's setup and the camera check", () => {
  for (const f of readdirSync(new URL("../public/", import.meta.url)).filter((x) => x.endsWith(".html") && !["first-day.html", "probe.html"].includes(x)))
    assert.match(read(f), /<script type="module" src="\/js\/game\/bell\.js"><\/script>/, f);
});
test("the bell: one sheet per tap, and leaving through Your trophies marks what was shown", () => {
  const b = js("game/bell.js");
  assert.match(b, /if \(opening \|\| document\.querySelector\("\.bell-sheet\[open\]"\)\) return;\s*opening = true;/);
  assert.match(b, /finally \{\s*opening = false;/);
  assert.match(b, /async function leave\(e\) \{[\s\S]{0,200}e\.preventDefault\(\);[\s\S]{0,80}await Promise\.race\(\[markShown\(\),/);
  assert.match(read("review.html"), /<script type="module" src="\/js\/game\/bell\.js"><\/script>/, "the Reports page has the bell too");
});

test("the frame closes open sheets when the page is left, and lights a friend's profile as Friends", () => {
  const f = js("frame.js");
  assert.match(f, /addEventListener\("pagehide", \(\) => document\.querySelectorAll\("dialog\[open\]"\)\.forEach\(\(d\) => d\.close\(\)\)\);/);
  assert.match(f, /activeTab\(location\.pathname \+ location\.hash, favs\)/);
  assert.match(f, /const current = pageForPath\(location\.pathname \+ location\.hash\);/);
});

test("The After skating sheet's Practice link opens on the log, and Home is fresh after Back", () => {
  assert.match(js("home/after.js"), /"\/practice#log"/);
  const p = js("practice.js");
  assert.match(p, /changed\(\);\s*openOnLog\(\);/);
  assert.match(p, /if \(location\.hash !== "#log"\) return;/);
  assert.match(p, /if \(location\.hash !== "#log"\) return;\s*showView\("log"\);/);
  assert.match(js("home.js"), /addEventListener\("pageshow", \(e\) => \{\s*if \(!e\.persisted\) return;\s*worn = localWorn\(\);[^\n]*\s*showBuddy\(\{ fresh: true \}\)[^\n]*\s*start\(\{ fresh: true \}\);/);
});

test("Reports: a paused account that seems under 13 can still be deleted now", () => {
  const r = js("review.js");
  assert.match(r, /if \(a\.paused\) \{\s*if \(a\.reasons\?\.\["under-13"\]\) acts\.append\(under13\(\)\);\s*acts\.append\(act\("Reopen"/);
});

test("You: the coaches card follows sign-in and sign-out; its switches save in the order tapped", () => {
  assert.match(js("account.js"), /const SCREENS = \[[^\]]*"my-coaches"\]/);
  assert.match(js("account.js"), /showLastSync\(user\.id\);\s*drawCoaches\(\);/);
  const c = js("account/coaches.js");
  assert.match(c, /export async function draw\(\)/);
  assert.match(c, /const now = \{ \.\.\.state \};\s*taps\+\+;\s*onTheWay\+\+;\s*queue = queue\.then\(async \(\) => \{/);
  assert.match(c, /p_sessions: now\.sessions/);
});

test("a cue card report at the day's limit says so", () => {
  assert.match(js("from-coach.js"), /r\?\.why === "limit" \? "That's the most reports for today\. Try again tomorrow\."/);
});

test("Trophies: the page moves only when the whole road is opened or closed; past level 50 nothing is promised", () => {
  const t = js("trophies.js");
  assert.match(t, /if \(whole\) you\?\.scrollIntoView\(\{ block: "center" \}\);/, "only once the whole road is open");
  assert.doesNotMatch(t, /Every level from here unlocks something too/);
});

test("the stamp sheet and the privacy page say what is kept and who sees it", () => {
  assert.match(read("passport.html"), /whether you've been on more than one day are kept/);
  const p = read("privacy.html");
  assert.doesNotMatch(p, /14 to 17/);
  assert.doesNotMatch(p, /Who can see it:<\/strong> only you/);
  assert.doesNotMatch(p, /when sharing features come later/);
  for (const h of ["Friends and your profile", "Clubs and coaches", "Shared rink schedules and alerts", "Blocking and reporting"]) assert.match(p, new RegExp(`<summary><h3>${h}</h3></summary>`));
});
