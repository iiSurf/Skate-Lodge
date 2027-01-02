/* A member's own photo inside their club (0091; design/club-photos.jpg, the owner, 2026-12-26): 18 and over, only this club,
   behind the photos switch, which is off. What the server locks and opens, where a picture sits when it's cropped, who is
   shown with a photo, and that nothing of it is ever kept on the phone. Every name is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { act, lock, unlock, messageKeys } from "../server/messages.js";
import { place } from "../public/js/team/photo.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const A = "10000000-0000-4000-8000-000000000001", B = "10000000-0000-4000-8000-000000000002";
const env = { SUPABASE_URL: "https://example.test", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SUPABASE_SECRET_KEY: "sb_secret_x", MESSAGES_KEY: `1:${randomBytes(32).toString("base64url")}` };
async function withDb(answers, run) {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => {
    const name = String(url).split("/").pop(), args = JSON.parse(init.body), a = answers[name];
    calls.push({ name, args });
    return new Response(JSON.stringify(typeof a === "function" ? a(args) : a ?? null));
  };
  try {
    return { out: await run(), calls };
  } finally {
    globalThis.fetch = real;
  }
}
const seg = (kind, bytes) => Buffer.concat([Buffer.from([0xff, kind, (bytes.length + 2) >> 8, (bytes.length + 2) & 255]), Buffer.from(bytes)]);
const SOI = Buffer.from([0xff, 0xd8]), EOI = Buffer.from([0xff, 0xd9]), dqt = seg(0xdb, [0, ...Array(64).fill(1)]), dht = seg(0xc4, [0, 1, ...Array(15).fill(0), 5]);
const sof = (w, h) => seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), sos = seg(0xda, [1, 1, 0, 0, 63, 0]);
const jpeg = (w = 320, h = 320, extra = [], data = Buffer.from([1, 2, 3])) => Buffer.concat([SOI, ...extra, dqt, sof(w, h), dht, sos, data, EOI]);
const putUp = (photo, more = {}) => act(env, "a.b.c", { do: "set-face", club: 7, id: A, photo: photo.toString("base64"), ...more });

test("a photo is cleaned, then locked for this club and this photo, before the database sees it", async () => {
  const gps = seg(0xe1, Buffer.from("Exif\0\0GPS 47.65,-122.30"));
  const { out, calls } = await withDb({ set_club_photo: { ok: true } }, () => putUp(jpeg(320, 320, [gps])));
  assert.equal(out.ok, true);
  const { args } = calls.find((c) => c.name === "set_club_photo"), keys = messageKeys(env);
  assert.deepEqual([args.p_club, args.p_id], [7, A]);
  assert.ok(!JSON.stringify(args).includes(jpeg().toString("base64")), "locked");
  const answers = (club, id) => ({ read_club_photos: { ok: true, photos: [{ id, club, body: args.p_body }] } });
  const got = await withDb(answers(7, A), () => act(env, "a.b.c", { do: "faces", ids: [A] }));
  assert.deepEqual(Buffer.from(got.out.photos[A], "base64"), jpeg(), "where it was taken is gone");
  for (const [club, id] of [[8, A], [7, B]]) assert.deepEqual((await withDb(answers(club, id), () => act(env, "a.b.c", { do: "faces", ids: [id] }))).out.photos, {}, "moved to another club or photo, it doesn't open");
  assert.equal(unlock(keys, 7, A, args.p_body), null, "nor as a message");
});

test("too wide, too big, or not a photo: the database is never asked", async () => {
  for (const [name, bad] of [["wide", jpeg(321, 320)], ["tall", jpeg(320, 321)], ["big", jpeg(320, 320, [], Buffer.alloc(61000, 1))], ["not one", Buffer.from("<svg onload=x>".repeat(20))]]) {
    const { calls } = await withDb({ set_club_photo: { ok: true } }, () => putUp(bad).then((r) => assert.notEqual(r.ok, true, name), () => null));
    assert.equal(calls.length, 0, name);
  }
  for (const more of [{ club: "7; drop" }, { club: -1 }, { id: "x" }]) assert.equal((await withDb({}, () => putUp(jpeg(), more).catch(() => null))).calls.length, 0);
});

test("the database's no is passed on as it is, and only ids are asked for, twelve at most", async () => {
  for (const why of ["photos", "age", "waiting", "limit"]) assert.deepEqual((await withDb({ set_club_photo: { ok: false, why } }, () => putUp(jpeg()))).out, { ok: false, why });
  for (const ids of [null, "x", [], ["x"], Array(13).fill(A), [{ id: A }]]) {
    const { calls } = await withDb({}, () => act(env, "a.b.c", { do: "faces", ids }).catch(() => null));
    assert.equal(calls.length, 0, JSON.stringify(ids)?.slice(0, 30));
  }
  assert.deepEqual((await withDb({ read_club_photos: { ok: false } }, () => act(env, "a.b.c", { do: "faces", ids: [A] }))).out, { ok: false });
  assert.equal((await withDb({ owner_club_photo: { ok: false } }, () => act(env, "a.b.c", { do: "reported-face", id: A }))).out.ok, false);
});

test("cropping never leaves a gap at an edge, wherever it's pushed", () => {
  for (const [w, h] of [[4000, 3000], [3000, 4000], [500, 500], [10, 4000]]) for (const zoom of [1, 1.7, 4]) for (const at of [[0, 0], [1, 1], [0.5, 0.42], [-9, 9]]) {
    const p = place(w, h, 320, zoom, at);
    assert.ok(p.x <= 1e-6 && p.y <= 1e-6 && p.x + p.w >= 320 - 1e-6 && p.y + p.h >= 320 - 1e-6, `${w}x${h} at ${zoom}, ${at}`);
    assert.ok(Math.abs(p.w / p.h - w / h) < 1e-6 * (w / h), "never stretched");
  }
  const again = place(4000, 3000, 640, 2, place(4000, 3000, 320, 2, [0.1, 0.9]).at);
  assert.deepEqual(again.at.map((v) => v.toFixed(6)), place(4000, 3000, 320, 2, [0.1, 0.9]).at.map((v) => v.toFixed(6)), "the same spot at any size");
});

test("a photo is never kept on the phone, and never shown outside a club", () => {
  for (const f of ["public/js/club/faces.js", "public/js/team/photo.js", "public/js/team/board.js"]) assert.doesNotMatch(read(f), /localStorage|sessionStorage|indexedDB|caches\b|innerHTML/, f);
  /* Who may lay one over a skater: the club's own pages, and a club's channels, which hand over the club's names. */
  const uses = [];
  const walk = (dir) => readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).forEach((d) => (d.isDirectory() ? walk(`${dir}${d.name}/`) : d.name.endsWith(".js") && /from "[./]*club\/faces\.js"/.test(read(dir + d.name)) && uses.push(dir + d.name)));
  walk("public/js/");
  assert.deepEqual(uses.sort(), ["public/js/club.js", "public/js/messages.js", "public/js/messages/channel.js", "public/js/messages/mention.js", "public/js/messages/person.js", "public/js/team.js", "public/js/team/board.js", "public/js/team/more.js", "public/js/team/photo.js"]);
  const js = read("public/js/messages.js");
  assert.doesNotMatch(js, /clubHead\([^()]*(\([^()]*\))?[^()]*, mate/, "a chat between two people shows their skaters");
});

test("the Reports page opens a reported photo only when asked, and offers the law's steps", () => {
  const js = read("public/js/review.js"), one = js.slice(js.indexOf("async function loadFaces"), js.indexOf("/* New clubs wait here"));
  assert.match(one, /open\.addEventListener\("click"[\s\S]*ask\("reported-face"/);
  assert.match(one, /lawSteps\("photo", \(\) => gameCall\("owner_keep_club_photo"/);
  assert.match(one, /if \(!\(await askFirst\(b, \.\.\.sure\)\)\) return;/);
  assert.match(read("public/review.html"), /id="faces" hidden/);
});

test("anyone's photo can be reported by a clubmate and taken down by the president, wherever their menu opens", async () => {
  for (const f of ["public/js/club.js", "public/js/messages/person.js", "public/js/messages/channel.js", "public/js/team/board.js", "public/js/team/more.js"]) assert.match(read(f), /photoActs\(\{ club/, f);
  const js = read("public/js/club/faces.js");
  assert.match(js, /gameCall\("report_club_photo", \{ p_id: id \}\)/);
  assert.match(js, /\.\.\.\(president \? \[\{ label: "Take down their photo"/);
  assert.match(js, /r\.hidden === false \? "Your report went to Skate Lodge\. They looked at this photo before/);
  assert.match(js, /new IntersectionObserver/, "a photo is asked for once its place is on the screen");
});

test("Your picture says what is true: a photo that is up, one that is hidden, and one that is on its way", () => {
  const js = read("public/js/team/photo.js");
  assert.match(js, /option\(Boolean\(id\), "My photo"/, "up, even when it can't be shown here");
  assert.match(js, /use\.disabled = cancel\.disabled = true/, "no Cancel that doesn't cancel");
  assert.match(js, /t\.held === NO_NAMES && \(await t\.fresh\(\)\) === NO_NAMES\) return t\.trouble\(\)/);
  assert.match(js, /held\.hidden \? WHY\.hidden/);
  assert.match(read("public/js/account.js"), /if \(!r\?\.ok\) throw new Error\("photos"\)/);
  assert.match(read("public/js/messages.js"), /Object\.keys\(people\), \[\.\.\.\(held\.photos\?\.ids \|\| \[\]\)\]\]\)/, "a channel's faces are drawn again when a photo goes");
});

/* The last look, 2026-12-26. Each was seen in a browser too. */
test("what a page says after a block, a lost answer or Back is true", () => {
  const m = read("public/js/messages.js"), dress = m.slice(m.indexOf("function dress()"), m.indexOf("const whoReads"));
  assert.ok(dress.indexOf("const some = ") < dress.indexOf("const sign = ") && /sign = JSON\.stringify\(\[[^\n]*some\.map\(\(p\) => p\.username\)/.test(dress), "someone blocked who shows as their skater leaves the top too");
  assert.match(m, /if \(block\.checked && chat\?\.club_id\) clubNames\(chat\.club_id, \{ fresh: true \}\), everyone\(true\);/);
  assert.doesNotMatch(m, /names = roster = null; \/\//);
  assert.match(read("public/js/team/photo.js"), /if \(unsure\) await t\.fresh\(\);\n\s*t\.redraw\(\);/);
  assert.match(read("public/js/team.js"), /!to \|\| to === "\/club" \? \(at\.club \? `\/club#roster=\$\{at\.club\}`/);
  assert.match(read("public/js/club.js"), /e\.persisted && \$\("meet"\)\.hidden && \$\("joined"\)\.hidden && \(current \?/);
});

test("only 18 and over add a picture anywhere in a club, and whoever is refused is told why (0092)", () => {
  const sql = read("supabase/migrations/0092_photos_18_and_over.sql");
  assert.equal(sql.match(/'why', 'age'/g).length, 3);
  assert.match(sql, /club_checked\(c\.club_id\) and public\.is_adult\(me\),/);
  for (const f of ["js/messages/model.js", "js/team/model.js", "js/club.js"]) assert.match(read(`public/${f}`), /age: "Only members of 18 or over can add a (photo|picture)\."/, f);
  /* A refused logo doesn't keep the short name from being saved. */
  assert.match(read("public/js/club.js"), /r\?\.why === "age" && signFor === form && logo\) \{\s*logo = null;/);
});

test("placing a photo: it's never so tall that \"Use this photo\" starts under the bottom bar", () => {
  assert.match(read("public/css/board.css"), /\.bd-crop \{[^}]*width: min\(100%, 420px, max\(240px, 100svh - 414px\)\)/);
});
