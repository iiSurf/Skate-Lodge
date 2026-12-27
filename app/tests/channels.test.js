/* Channels like Slack (0056): the photo cleaner, the box's buttons, links and @s, and the code that waits for a sign-in. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanJpeg } from "../server/picture.js";
import { atNames } from "../server/messages.js";
import { atPart } from "../public/js/messages/atname.js";
import { readPlace, linkOf, linkWords, piecesOf, blocksOf, toggleList, nextLine, putIn, inList, rowsOf } from "../public/js/messages/model.js";
import { shortSign } from "../public/js/messages/pictures.js";
import { keepClubCode, waitingClubCode, forgetClubCode, CLUB_WAIT } from "../public/js/friends/code.js";
import { PHONE_KEYS, TAB_KEYS } from "../public/js/account/clear.js";

const seg = (kind, bytes) => Buffer.concat([Buffer.from([0xff, kind, (bytes.length + 2) >> 8, (bytes.length + 2) & 255]), Buffer.from(bytes)]);
const SOI = Buffer.from([0xff, 0xd8]), EOI = Buffer.from([0xff, 0xd9]);
const dqt = seg(0xdb, [0, ...Array(64).fill(1)]), dht = seg(0xc4, [0, 1, ...Array(15).fill(0), 5]);
const sof = (w = 40, h = 30, kind = 0xc0, n = 1) => seg(kind, [8, h >> 8, h & 255, w >> 8, w & 255, n, ...Array.from({ length: n }, (_, i) => [i + 1, 0x11, 0]).flat()]);
const sos = seg(0xda, [1, 1, 0, 0, 63, 0]), data = Buffer.from([1, 2, 0xff, 0x00, 3, 0xff, 0xd0, 4]);
const plain = Buffer.concat([SOI, dqt, sof(), dht, sos, data, EOI]);

test("a photo keeps only the picture: no place, notes, thumbnail or anything stuck on the end", () => {
  const secret = Buffer.from("Exif\0\0GPS 47.65,-122.30 my phone");
  const dirty = Buffer.concat([SOI, seg(0xe0, Buffer.from("JFIF\0")), seg(0xe1, secret), dqt, seg(0xfe, secret), sof(), seg(0xe2, secret), dht, sos, data, EOI, Buffer.from("<script>GPS</script>"), secret]);
  const out = cleanJpeg(dirty);
  assert.deepEqual(out, plain);
  assert.ok(!out.includes("GPS") && !out.includes("script"));
  assert.deepEqual(cleanJpeg(out), out);
});
test("anything that isn't exactly a plain JPEG is refused", () => {
  const bad = {
    png: Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), Buffer.alloc(200)]), svg: Buffer.from(`<svg onload="x()">${" ".repeat(200)}</svg>`), empty: Buffer.alloc(0),
    "no end": plain.subarray(0, plain.length - 2), "cut short": plain.subarray(0, 120), "too wide": Buffer.concat([SOI, dqt, sof(5000), dht, sos, data, EOI]),
    "no size": Buffer.concat([SOI, dqt, dht, sos, data, EOI]), "two sizes": Buffer.concat([SOI, dqt, sof(), sof(), dht, sos, data, EOI]), "zero wide": Buffer.concat([SOI, dqt, sof(0), dht, sos, data, EOI]),
    "no picture": Buffer.concat([SOI, dqt, sof(), dht, EOI]), "words in a table": Buffer.concat([SOI, seg(0xdb, [0, ...Array(64).fill(1), 71, 80, 83]), sof(), dht, sos, data, EOI]),
    "a table nothing uses": Buffer.concat([SOI, dqt, seg(0xdb, [15, ...Array(64).fill(65)]), sof(), dht, sos, data, EOI]),
    "a kind we don't know": Buffer.concat([SOI, dqt, sof(), seg(0xcc, [1, 2]), dht, sos, data, EOI]), "a piece past the end": Buffer.concat([SOI, dqt, sof(), dht, Buffer.from([0xff, 0xda, 0xff, 0xff]), data, EOI]),
  };
  for (const [name, b] of Object.entries(bad)) assert.equal(cleanJpeg(b), null, name);
  assert.equal(cleanJpeg(plain, { bytes: 100 }), null, "too big");
  assert.equal(cleanJpeg("not bytes"), null);
  /* Any single byte changed never throws. */
  for (let i = 0; i < plain.length; i++) for (const v of [0, 0xff, 0xd9]) {
    const b = Buffer.from(plain);
    b[i] = v;
    assert.doesNotThrow(() => cleanJpeg(b));
  }
});

test("who was @'d: whole names, not email addresses, ten at most", () => {
  assert.deepEqual(atNames("Hi @Glide_Owl, @toe_pixel! @glide_owl"), ["glide_owl", "toe_pixel"]);
  assert.deepEqual(atNames("a@example.com x@y_z @ab @this_name_is_far_too_long_x https://a.example/@someone"), []);
  assert.equal(atNames(Array.from({ length: 30 }, (_, i) => `@name_${i}`).join(" ")).length, 10);
});

test("links: https only, shown as where they really go", () => {
  for (const bad of ["http://a.example", "javascript:alert(1)", "https://bank.example@evil.example/", "https://user:pw@evil.example", "https://localhost/x", "https://127.0.0.1/", "https://[::1]/", "https://a.example:8443/", "data:text/html,x", "not a link", `https://a.example/${"x".repeat(1200)}`]) assert.equal(linkOf(bad), null, bad);
  assert.equal(linkOf("https://mosscreekrink.example/times").host, "mosscreekrink.example");
  assert.match(linkWords(linkOf("https://\u0430pple.example/")), /^xn--/);
  assert.deepEqual(piecesOf("See https://a.example/x, ok").map((p) => p.link?.href || p.text), ["See ", "https://a.example/x", ", ok"]);
  assert.deepEqual(piecesOf("(https://a.example/Axel_(jump))").map((p) => p.link?.href || p.text), ["(", "https://a.example/Axel_(jump)", ")"]);
  assert.ok(linkWords(linkOf("https://accounts.example.com.signin-check-your-account.evil.example/a/long/way/down")).startsWith("accounts.example.com.signin-check-your-account.evil.example/"));
  assert.deepEqual(piecesOf("https://good.example@evil.example/"), [{ text: "https://good.example@evil.example/" }]);
});
test("an @ is marked only when it reached someone, and yours is yours", () => {
  assert.deepEqual(piecesOf("@glide_owl and @nobody_x, me@glide_owl", ["glide_owl"], "glide_owl"), [{ at: "glide_owl", you: true }, { text: " and @nobody_x, me@glide_owl" }]);
  assert.deepEqual(piecesOf("<b>hi</b>"), [{ text: "<b>hi</b>" }]);
});
test("lists: bullets and dashes at the start of a line", () => {
  assert.deepEqual(blocksOf("For Saturday:\n• Speaker\n- Cones\nThanks\n\nbye"), [{ list: false, lines: ["For Saturday:"] }, { list: true, lines: ["Speaker", "Cones"] }, { list: false, lines: ["Thanks", "", "bye"] }]);
  assert.deepEqual(blocksOf("-5 degrees"), [{ list: false, lines: ["-5 degrees"] }]);
});
test("the list button, and Return inside a list", () => {
  let x = toggleList("milk\neggs", 0, 9);
  assert.deepEqual(x, { text: "• milk\n• eggs", at: 13 });
  assert.deepEqual(toggleList(x.text, 0, 13), { text: "milk\neggs", at: 9 });
  assert.deepEqual(toggleList("\nabc", 0), { text: "• \nabc", at: 2 });
  assert.deepEqual(toggleList("", 0), { text: "• ", at: 2 });
  assert.deepEqual(nextLine("• milk", 6), { text: "• milk\n• ", at: 9 });
  assert.deepEqual(nextLine("• milk\n• ", 9), { text: "• milk\n", at: 7 });
  assert.equal(nextLine("milk", 4), null);
  assert.ok(inList("a\n• b", 5) && !inList("a\n• b", 1));
});
test("the name after an @, and putting it in", () => {
  assert.equal(atPart("hi @to", 6), "to");
  assert.equal(atPart("hi @", 4), "");
  for (const t of ["a@to", "hi @to, x", "hi", "https://a.example/@to"]) assert.equal(atPart(t, t.length), null, t);
  assert.deepEqual(putIn("hi @to", 3, 6, "@toe_pixel "), { text: "hi @toe_pixel ", at: 14 });
  assert.deepEqual(putIn("hi", 2, 2, "@"), { text: "hi @", at: 4 });
});
test("a post from the club never tucks under another; #n= is a new channel", () => {
  const at = new Date().toISOString();
  assert.deepEqual(rowsOf([{ at, from: null, official: true }, { at, from: null, official: true }]).filter((r) => r.m).map((r) => r.next), [false, false]);
  assert.deepEqual(readPlace("#n=3"), { make: 3 });
  assert.deepEqual(readPlace("#n=0"), {});
  assert.equal(shortSign("Moss Creek Skating Club"), "MCSC");
});

test("a club's code waits a day on this phone, and any sign-out forgets it", () => {
  const box = () => ({ m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); }, removeItem(k) { this.m.delete(k); } });
  const tab = box(), phone = box(), code = "ABCDEFGH23";
  keepClubCode("<b>", { tab, phone, now: 0 });
  assert.equal(phone.m.size, 0);
  keepClubCode(code, { tab, phone, now: 1000 });
  assert.deepEqual(waitingClubCode({ tab, phone, now: 2000 }), { code, here: true });
  assert.deepEqual(waitingClubCode({ tab: box(), phone, now: 2000 }), { code, here: false });
  assert.equal(waitingClubCode({ tab: box(), phone, now: 1000 + 86400000 }), null);
  phone.m.set(CLUB_WAIT, "{bad");
  assert.equal(waitingClubCode({ tab: box(), phone }), null);
  forgetClubCode({ tab, phone });
  assert.equal(tab.m.size + phone.m.size, 0);
  assert.equal(waitingClubCode(), null, "no storage at all");
  assert.ok(PHONE_KEYS.includes(CLUB_WAIT) && TAB_KEYS.includes(CLUB_WAIT));
  assert.match(readFileSync(new URL("../public/js/account.js", import.meta.url), "utf8"), /localStorage\.removeItem\("skatelodge\.clubcode\.v1"\)/);
});

test("photos: none between friends on the page, and no page code writes HTML", () => {
  const read = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");
  for (const f of ["messages.js", "club.js", "messages/el.js", "messages/words.js", "messages/channel.js", "messages/pictures.js"]) {
    assert.doesNotMatch(read(f), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, f);
    if (f !== "club.js") assert.doesNotMatch(read(f), /localStorage|sessionStorage|indexedDB/, f);
  }
  assert.match(read("messages.js"), /\$\("ms-photo"\)\.hidden = !\(channel && chat\.photos\)/);
  assert.match(read("messages/words.js"), /rel = "noopener noreferrer"/);
});

test("photos in a chat: the whole picture, glass behind an opened one, and one line where one was deleted (the owner, 2026-12-26)", () => {
  const css = readFileSync(new URL("../public/css/messages.css", import.meta.url), "utf8"), js = readFileSync(new URL("../public/js/messages.js", import.meta.url), "utf8");
  assert.match(css, /\.ms-photo\.is-in img \{[^}]*width: auto; height: auto;[^}]*max-height: var\(--ph\)/);
  assert.match(css, /dialog\.ms-big \{[^}]*var\(--glass\)[^}]*backdrop-filter: blur/);
  assert.match(js, /deleted a photo/);
  assert.match(js, /isAdmin = canRemove\(\) && !m\.mine/);
  assert.match(js, /"Report a deleted message"/, "deleting first still never stops a report");
  const words = readFileSync(new URL("../public/js/messages/words.js", import.meta.url), "utf8");
  assert.match(css, /\.ms-big img \{[^}]*width: min\(calc\(100vw - 16px - env\(safe-area-inset-left\)/, "an opened photo fits the screen");
  assert.match(words, /`\$\{i\.naturalWidth\}px`/, "and a small one is never stretched");
  assert.match(words, /"Close the photo"/);
  assert.match(words, /swipeAway\(d, i\)/);
});
test("what the sweep of 2026-12-26 found on the page stays fixed", () => {
  const read = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");
  const js = read("messages.js"), words = read("messages/words.js"), css = readFileSync(new URL("../public/css/messages.css", import.meta.url), "utf8");
  assert.doesNotMatch(js, /\} deleted a message`/, "only a photo's line knows who deleted it, so a message's names its writer and no more");
  for (const s of [js, read("messages/thread.js")]) assert.match(s, /shown\.filter\(\(m\) => !m\.gone\)\.length/, "a deleted photo is no reply");
  assert.match(words, /s\.scrollTop = s\.scrollHeight - rest/, "a chat stays at its end however its photos shrink");
  assert.match(words, /b\.offsetParent && !document\.querySelector\("dialog\[open\]"\)/, "a late photo opens over nothing else, and once");
  assert.match(words, /if \(opener\.offsetParent\) window\.scrollBy\(0, place\(\) - was\)/, "closing a photo gives back the place in the chat");
  assert.match(css, /\.ms-big\.is-zoomed \{ touch-action: auto; overscroll-behavior: auto; \}/, "a zoomed photo can be moved");
  assert.match(js, /now\.thread \|\| now\.side\) && chat && !canRemove\(\)/, "a block leaves its thread, beside the chat too");
  assert.match(words, /place = gap\(\) < 160 \? gap/, "closing a photo at the end of a chat stays at the end, with what came in");
  assert.match(words, /s\.clientWidth !== wide && opener\.scrollIntoView/, "a phone turned while a photo is open still shows that photo after");
  assert.match(read("messages.js"), /addEventListener\("popstate"[^]{0,300}classList\.toggle\("ms-sided", Boolean\(p\.side\)\)/, "Back into a thread beside the chat puts the chat where it was");
  assert.match(read("messages.js"), /if \(!r\?\.ok\) return \(go\.disabled = false\)/, "a report that went through isn't sent again while its block is on the way");
  assert.match(read("team/orders.js"), /inTime\(myProfile\(\), 4000\)/, "a slow answer never keeps the sheet from opening");
  assert.match(css, /\.ms-gone > p \{[^}]*overflow-wrap: anywhere; \}/, "a long name wraps");
  assert.match(css, /dialog\.ms-big \{[^}]*overscroll-behavior: contain/, "the chat stays still behind an opened photo");
});

test("the chat has no bubbles, everyone is at the left, and any emoji comes with who reacted (the owner, 2026-12-26)", () => {
  const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"), js = read("js/messages.js"), css = read("css/messages.css");
  assert.doesNotMatch(js + css + read("css/desktop.css"), /ms-bub|justify-content: flex-end|row-reverse/);
  const main = js.slice(js.indexOf("const main = (from) => {"), js.indexOf("const rest = () => {"));
  assert.match(main, /for \(const \[k, e, n\] of REACTIONS\)[^]+"More emoji"\);[^]+pick\.append\(any\)/, "six, then the one for the rest");
  assert.match(main, /"Copy message"/);
  /* The separate review, 2026-12-26. */
  assert.match(css, /\.ms-w \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/, "a long line of replies never widens the page");
  assert.match(css, /\.ms-re button::after \{ content: ""; position: absolute; inset: 0 /, "a tap on the words is never a reaction");
  assert.match(js, /"who_reacted", \{ p_id: m\.id \}/);
  assert.match(read("css/messages.css"), /\.ms-opts \{[^}]*top: -13px;[^]+\.ms-said:has\(\.ms-url\) \{ max-width: min\(100% - 84px, 640px\)/, "a mouse gets to the buttons in a straight line, and a link keeps clear");
  assert.match(read("js/messages/emoji.js"), /  field\.focus\(\);\n\}\n$/, "the keyboard opens inside the tap itself");
});

test("Back from a thread comes back to its message, and nothing kept for that outlives the chat (the owner, 2026-12-26)", () => {
  const js = readFileSync(new URL("../public/js/messages.js", import.meta.url), "utf8");
  assert.match(js, /if \(out && behind\) \{\n    comeBack\(was\.thread\);/);
  assert.match(js, /refresh\(\{ stay: true \}\)/, "what came in meanwhile doesn't move it");
  assert.match(js, /scrollRestoration = now\.chat && !roomy\(\) \? "manual" : "auto"/, "an iPhone threw it to the top a moment later");
  assert.match(js, /else if \(!out\) behind = null;/, "gone with any other move");
  assert.match(js, /roster = behind = null;/, "gone on signing out");
  assert.match(js, /if \(behind\) behind\.shown = behind\.shown\.filter/, "someone blocked, or a deleted message, isn't brought back");
});

test("a swipe down closes an opened photo when it's far or fast, not when it's a small slip", async () => {
  const { goesAway } = await import("../public/js/messages/words.js");
  assert.ok(goesAway(140, 900) && goesAway(60, 80));
  assert.ok(!goesAway(12, 10) && !goesAway(70, 600) && !goesAway(0, 0));
});
