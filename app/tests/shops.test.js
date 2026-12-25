/* Skate shops and the timed session's save (the owner, 2026-12-09): shops sorted by your rinks and never the phone's
   location, nothing from a suggestion beyond its own facts, and a timed session that Log today carries on with so its
   minutes count once. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { CERTS, cleanShop, sortShops, filterShops, myRinks, milesWords, roadMiles, driveWords, dollars, sharpenedHere, siteOk, nameOk, NEAR_MI } from "../public/js/shops/logic.js";
import { SHOPS } from "../public/js/shops/list.js";
import { clipAt } from "../public/js/skates/blade.js";

const RINKS = new Map([
  ["kent", { id: "kent", name: "Kent Valley Ice Centre", lat: 47.39, lng: -122.26 }],
  ["kraken", { id: "kraken", name: "Kraken Community Iceplex", lat: 47.706, lng: -122.323 }],
  ["bremerton", { id: "bremerton", name: "Bremerton Ice Center", lat: 47.593, lng: -122.69 }],
]);
const IDS = new Set(RINKS.keys());

test("a shop from the database keeps only its own facts, and a suggestion never has a place of its own", () => {
  const s = cleanShop({ id: "s-12", name: " Edge Test ", rink: "kent", atRink: false, services: ["sharpening", "tattoos", "fitting"], site: "https://edge.example.com/sharp",
    city: "My street", lat: 47.4, lng: -122.2, by: "someone", sharpen: { prices: [[1, "cheap!"]] }, all: [["Free", 1]], phone: "206-555-0100", email: "me@example.com", person: "Me", address: "12 Elm St", book: true, texts: true, far: true, cert: "shaping" }, IDS);
  assert.deepEqual(s, { id: "s-12", name: "Edge Test", rink: "kent", atRink: false, services: ["sharpening", "fitting"], site: "https://edge.example.com/sharp", listed: false, city: "", lat: null, lng: null, sharpen: null, all: [], address: "", phone: "", email: "", person: "", book: false, texts: false, far: false, cert: null }, "a skater can't set a price either");
  for (const bad of [
    { id: "s-1", name: "x", rink: "kent", services: ["sharpening"] },
    { id: "s-1", name: "Fine", rink: "nowhere", services: ["sharpening"] },
    { id: "s-1", name: "Fine", rink: "kent", services: ["tattoos"] },
    { id: "1", name: "Fine", rink: "kent", services: ["sharpening"] },
    { id: "s-1", name: "Bad\u0007name", rink: "kent", services: ["sharpening"] },
    null, "shop",
  ]) assert.equal(cleanShop(bad, IDS), null, JSON.stringify(bad));
  for (const link of ["http://edge.example.com", "javascript:alert(1)", "https://edge.example.com/?a=b", "https://user@edge.example.com", "https://EDGE.example.com", "//edge.example.com"]) {
    assert.equal(siteOk(link), false, link);
    assert.equal(cleanShop({ id: "s-2", name: "Fine", rink: "kent", services: ["sharpening"], site: link }, IDS).site, null, link);
  }
});

test("shops are sorted by the rinks you skate at, nearest first; with none of yours, by name", () => {
  const shops = [
    cleanShop({ id: "l-far", name: "Bremerton Shop", rink: "bremerton", atRink: true, services: ["sharpening"] }, IDS),
    cleanShop({ id: "l-in", name: "Zed At Kent", rink: "kent", atRink: true, services: ["fitting"] }, IDS),
    cleanShop({ id: "l-own", name: "Own Place", rink: "kent", atRink: false, city: "Kent", lat: 47.42, lng: -122.25, services: ["sharpening"] }, IDS),
  ];
  const sorted = sortShops(shops, RINKS, ["kent"]);
  assert.deepEqual(sorted.map((s) => s.id), ["l-in", "l-own", "l-far"]);
  assert.equal(sorted[0].mi, 0, "inside your rink");
  assert.ok(sorted[1].mi > 1 && sorted[1].mi < 3, `${sorted[1].mi}`);
  assert.ok(sorted[2].mi > NEAR_MI && !sorted[2].near, "Bremerton is across the water");
  assert.deepEqual(filterShops(sorted, "near", true).map((s) => s.id), ["l-in", "l-own"]);
  assert.deepEqual(filterShops(sorted, "fitting", true).map((s) => s.id), ["l-in"]);
  assert.deepEqual(filterShops(sorted, "all", true).length, 3);
  assert.deepEqual(sortShops(shops, RINKS, []).map((s) => s.name), ["Bremerton Shop", "Own Place", "Zed At Kent"]);
  assert.equal(filterShops(sortShops(shops, RINKS, []), "near", false).length, 3, "with no rinks yet, near shows them all");
  assert.equal(milesWords(0), "");
  assert.equal(milesWords(2.14), "2.1 mi");
  assert.equal(milesWords(23.6), "24 mi");
});

test("the drive is about right by road, goes round the Sound, and says so only to the nearest 5 minutes", () => {
  const all = JSON.parse(readFileSync(new URL("../data/rinks.json", import.meta.url), "utf8")).rinks, at = (id) => all.find((r) => r.id === id);
  const mi = (a, b) => roadMiles(at(a), at(b));
  assert.ok(mi("lynnwood", "olympicview") < 3, "two miles up the road");
  assert.ok(mi("kent", "kraken") > 22 && mi("kent", "kraken") < 32, String(mi("kent", "kraken")));
  assert.ok(mi("bremerton", "kraken") > 55, "not 16 miles across the water");
  assert.ok(mi("bremerton", "tacoma-twin") > 28 && mi("bremerton", "tacoma-twin") < 42);
  assert.equal(mi("kent", "bremerton"), mi("bremerton", "kent"));
  assert.deepEqual([0, 0.2, 1.9, 14, 26, 52.4].map(driveWords), ["", "", "5 min", "20 min", "30 min", "1 h"]);
  assert.equal(driveWords(70), "1 h 20 min");
  const spokane = roadMiles(at("kent"), SHOPS.find((s) => s.id === "l-northwest-skates"));
  assert.ok(spokane > 260 && spokane < 300, String(spokane));
  assert.match(driveWords(spokane), /^4 h /, "across the state, mostly on the highway");
  assert.equal(driveWords(null), "");
  assert.deepEqual([14.5, 14.93, 16].map(dollars), ["$14.50", "$14.93", "$16"]);
});

test("a price is whole, a phone and an email work, and nothing on a card is cut short", () => {
  const all = SHOPS.map((s) => [s, cleanShop(s, new Set([s.rink]))]);
  assert.equal(all.length, 8);
  for (const [raw, s] of all) {
    assert.deepEqual(s.sharpen, raw.sharpen ? { prices: raw.sharpen.prices, time: raw.sharpen.time || null, more: raw.sharpen.more || "" } : null, s.name);
    assert.deepEqual(s.all, (raw.all || []).map(([w, d, plus]) => [w, d, plus || ""]), s.name);
    for (const k of ["phone", "email", "person", "address"]) assert.equal(s[k], raw[k] || "", `${s.name}: ${k}`);
    assert.ok(s.phone, `${s.name}: a phone number`);
    /* The big price is on the whole list too. */
    for (const [d] of s.sharpen?.prices || []) assert.ok(s.all.some(([, n]) => n === d) || s.all.some(([, n, plus]) => plus && s.all[0][1] + n === d), `${s.name}: ${d}`);
  }
  const by = new Map(all.map(([, s]) => [s.id, s]));
  assert.deepEqual([...by.values()].filter((s) => s.cert).map((s) => s.id), ["l-icelink", "l-northwest-skates"], "only shops Skates U.S. lists as certified have the badge");
  assert.equal(CERTS.shaping.words, "Skates U.S. Shaping Certified");
  const bad = cleanShop({ ...SHOPS[0], sharpen: { prices: [["14", "x"], [-1, "x"], [9, ""]], time: ["soon"], more: 5 }, all: [["x", "1"], ["", 2], 3], phone: "253-850-2400;ext=1", email: "a@b.com?bcc=x@y.com", cert: "toString" }, new Set(["kent"]));
  assert.deepEqual([bad.sharpen, bad.all, bad.phone, bad.email, bad.cert], [{ prices: [], time: null, more: "" }, [], "", "", null]);
  const src = readFileSync(new URL("../public/js/shops.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /web search|From their site/i, "the owner, 2026-12-24: no line about where it was seen");
});

test("your rinks come from Ice, your sessions and the last rink picked; nothing asks where the phone is", () => {
  assert.deepEqual(myRinks({ myIce: ["kraken|freestyle", "nowhere|public"], sessions: [{ rink: { id: "kent" } }, { rink: null }], last: { id: "kent" } }, RINKS), ["kraken", "kent"]);
  assert.deepEqual(myRinks({}, RINKS), []);
  for (const f of ["js/shops.js", "js/shops/logic.js"]) {
    const src = readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /geolocation|getCurrentPosition|watchPosition/, f);
  }
});

test("you sharpened here last, read loosely from what you typed", () => {
  const shop = { name: "Edgewise Skate Works" };
  assert.ok(sharpenedHere(shop, "edgewise skate works"));
  assert.ok(sharpenedHere(shop, "Edgewise"));
  assert.ok(!sharpenedHere(shop, "Ed"));
  assert.ok(!sharpenedHere(shop, ""));
  assert.ok(!sharpenedHere(shop, "North Rink Pro Shop"));
});

test("the app's own list: each shop cleans to itself, is a business with its own site, and is where it says it is", () => {
  const ids = new Set();
  for (const s of SHOPS) {
    const rinks = new Set([s.rink]);
    const clean = cleanShop(s, rinks);
    assert.ok(clean, s.name);
    assert.ok(clean.listed && !ids.has(s.id), s.id);
    ids.add(s.id);
    assert.ok(siteOk(s.site), `${s.name}: its own site`);
    assert.match(s.checked, /^2026-\d\d-\d\d$/, `${s.name}: when its site and terms were read`);
    assert.ok(siteOk(s.terms) || s.terms === "none", `${s.name}: its terms, or "none" when it has none`);
    /* A business's own phone and email (the owner, 2026-12-24). An address only for one with a place of its own, for Directions. */
    if (s.atRink) assert.ok(!("address" in s), `${s.name}: Directions uses the rink's address`);
    if (s.atRink) assert.equal(s.lat ?? null, null, `${s.name}: a shop inside a rink is where the rink is`);
  }
});

test("the database keeps the same list of the app's own shops, each at the same rink, so a report is checked against it", () => {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const seeds = readdirSync(dir).filter((f) => f.endsWith(".sql")).flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/insert into public\.listed_shops \(id, rink_id\) values([\s\S]*?);/g)].map((m) => m[1]));
  assert.equal(seeds.length, 2, "0031 and 0078 fill listed_shops");
  const rows = seeds.flatMap((x) => [...x.matchAll(/\('(l-[a-z0-9-]+)', '([a-z0-9-]+)'\)/g)]).map((m) => `${m[1]} ${m[2]}`).sort();
  assert.deepEqual(rows, SHOPS.map((s) => `${s.id} ${s.rink}`).sort());
});

test("a shop's link must end in a name, and a shop's name can't be a street address or hide characters", () => {
  for (const ok of ["https://kentvalleyicecentre.net/pro-shop/", "https://edge.example.co.uk", "https://a-b.example.com/Services"]) assert.ok(siteOk(ok), ok);
  for (const bad of ["https://10.0.0.1/sharp", "https://127.0.0.1", "https://example.c0m", "https://localhost"]) assert.equal(siteOk(bad), false, bad);
  for (const ok of ["Kent Valley pro shop", "Rink 2 Pro Shop", "Breakaway Hockey Company", "Edges & Co."]) assert.ok(nameOk(ok), ok);
  for (const bad of ["Kims garage 12 Elm St", "Edges 400 Main Street", "Shop at 16929 Highway 99", "Good \u202eemaN", "Good\u200bName", "x", "A".repeat(61)]) {
    assert.equal(nameOk(bad), false, JSON.stringify(bad));
  }
});

test("the page names a listed shop's id only when reporting it: the rink comes from the database, and every link shows its host", () => {
  const src = readFileSync(new URL("../public/js/shops.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /p_rink:\s*shop\.rink/, "the page doesn't choose the rink a report is checked against");
  assert.match(src, /const hostOf = \(shop\) => new URL\(shop\.site\)\.hostname/);
  assert.match(src, /if \(shop\.site\) words\.append\(el\("small", null, hostOf\(shop\)\)\);[\s\S]{0,60}if \(shop\.site\) row\.append\(siteLink\(shop\)\);/, "its host is beside the link, always");
  assert.match(src, /own site, \$\{hostOf\(shop\)\}/, "and in what a screen reader says");
});

test("the blade's fill is clipped along the slanted edge, from heel to toe", () => {
  const at = (pct) => clipAt("classic", pct).match(/[\d.]+%/g).map(parseFloat);
  const [top10, bottom10] = at(10), [top90, bottom90] = at(90);
  assert.ok(top10 < top90 && bottom10 < bottom90, "it moves toward the toe");
  assert.match(clipAt("frame", 50), /^polygon\(0 0, [\d.]+% 0, [\d.]+% 100%, 0 100%\)$/);
  assert.equal(clipAt("classic", -5), clipAt("classic", 0));
  assert.equal(clipAt("classic", 140), clipAt("classic", 100));
});

/* A phone's storage, for the save below. */
function phone(start = {}) {
  const m = new Map(Object.entries(start).map(([k, v]) => [k, JSON.stringify(v)]));
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  return (k) => JSON.parse(m.get(k) ?? "null");
}

test("End session saves one timed session, and Log today carries on with it instead of counting its minutes again", async () => {
  const { saveTimed, withPair } = await import("../public/js/skates/store.js");
  const draft = { id: "tonight", date: "2026-12-09", minutes: 0, note: "edges", savedAt: "", entries: [{ skillId: "waltz-jump", tries: { landed: 2, fell: 1, twoFooted: 0 }, stars: 0, note: "", target: null }] };
  const get = phone({ "skatelodge.practice.v1": { schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [] }, "skatelodge.practice.v1.draft": draft });
  const r = saveTimed({ day: "2026-12-09", minutes: 62, pairId: "p1", rink: { id: "kent", name: "Kent Valley Ice Centre" } }, new Date("2026-12-09T20:00:00Z"));
  assert.ok(r.session, JSON.stringify(r));
  const log = get("skatelodge.practice.v1");
  assert.equal(log.sessions.length, 1);
  const s = log.sessions[0];
  assert.equal(s.id, "tonight", "tonight's half-written log became this session");
  assert.equal(s.minutes, 62);
  assert.equal(s.skates, "p1");
  assert.equal(s.timed, true);
  assert.equal(s.note, "edges");
  assert.equal(s.entries.length, 1, "what was already logged came along");
  assert.equal(get("skatelodge.practice.v1.draft").id, "tonight", "Log today carries on with the same session");
  /* A second End session the same day is a session of its own (two ice times in a day). */
  const again = saveTimed({ day: "2026-12-09", minutes: 900, pairId: "p1" }, new Date("2026-12-09T23:00:00Z"));
  assert.notEqual(again.session.id, "tonight");
  assert.equal(again.session.minutes, 600, "never more than 600 minutes");
  assert.equal(get("skatelodge.practice.v1").sessions.length, 2);
  /* A session saved in Log today takes the pair you skate in, unless it says. */
  assert.equal(withPair({ skates: "" }, { current: "p2" }).skates, "p2");
  assert.equal(withPair({ skates: "p1" }, { current: "p2" }).skates, "p1");
  delete globalThis.localStorage;
});
