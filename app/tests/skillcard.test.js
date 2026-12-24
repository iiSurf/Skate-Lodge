/* One skill card for every skater (the owner, 2026-12-23: "it is for the skater as well so they can view the 3-D model,
   watch the skating video from a youtube coach or from what a figure skating coach sends to the skater all on one card"). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { CARDS, cardFromHash } from "../public/js/skill/cards.js";
import { cardHref } from "../public/js/skill/link.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const listed = readdirSync(new URL("../public/data/skills/", import.meta.url)).filter((f) => f !== "index.json")
  .flatMap((f) => JSON.parse(read(`public/data/skills/${f}`)).levels.flatMap((l) => l.skills.map((s) => s.id)));

test("every skill in the lists has a card, and its link opens that card", () => {
  assert.ok(listed.length >= 132);
  for (const id of listed) {
    assert.ok(Object.hasOwn(CARDS, id), id);
    assert.equal(cardFromHash(cardHref(id).slice("/skill".length)), id);
  }
});

test("nobody is asked who they are to see a card, and it says when no coach has checked it", () => {
  const js = read("public/js/skill.js"), html = read("public/skill.html");
  assert.doesNotMatch(js, /am_i_owner|my_clubs|"waiting"/);
  assert.match(js, /\$\("unchecked"\)\.hidden = !!card\.checked;/);
  assert.match(html, /id="unchecked" hidden>[^<]*a coach hasn't checked it yet/);
  assert.doesNotMatch(html, /role="tab/, "one page to scroll since the new look, so it's always there");
  assert.doesNotMatch(html, /waiting for a coach|hasn't filmed/, "nothing promised that isn't built");
});

test("YouTube's player: only on the skill page, only its privacy-enhanced address, boxed in, and only after a tap", () => {
  const rules = JSON.parse(read("vercel.json")).headers.map((h) => [h.source, h.headers.find((x) => x.key === "Content-Security-Policy")?.value]).filter(([, v]) => v);
  const [usual] = rules.filter(([s]) => s === "/(.*)").map(([, v]) => v), [skill] = rules.filter(([s]) => s === "/skill").map(([, v]) => v);
  assert.equal(skill.replace(" frame-src https://www.youtube-nocookie.com;", ""), usual, "the usual rule with that one address added");
  assert.deepEqual(rules.filter(([, v]) => /youtube|ytimg/.test(v)).map(([s]) => s), ["/skill"]);
  const js = read("public/js/videos.js");
  assert.equal((js.match(/youtube-nocookie\.com/g) || []).length, 1);
  assert.match(js, /setAttribute\("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"\)/);
  assert.match(js, /setAttribute\("allow", "encrypted-media; fullscreen; picture-in-picture"\)/, "no camera, microphone or place");
  assert.doesNotMatch(js.replace(/\/\*[\s\S]*?\*\//g, ""), /autoplay/, "an iPhone's player gets stuck when asked to start by itself");
  assert.match(read("public/js/skill.js"), /if \(beside\) return void \(location\.href = `\$\{cardHref\(id\)\}&at=videos`\);/, "beside Practice's list no player is made: it isn't allowed there");
  for (const [f, code] of [["skill.html", read("public/skill.html")], ["skill.js", read("public/js/skill.js")]]) assert.doesNotMatch(code, /<iframe|youtube\.com/, f);
  assert.equal((read("public/js/skill.js").match(/videoFrame\(/g) || []).length, 1, "made in one place: the tap");
  assert.match(read("public/js/skill.js"), /videoButtons\(list, \(v\) => \{\s*if \(beside\)[^\n]*\s*\$\("video-box"\)\.replaceChildren\(videoFrame\(v\), videoLink\(v\)\);/);
});
