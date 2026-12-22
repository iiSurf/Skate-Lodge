/* Sweep 2, slice 21: the security of coach clips outside the database (api/coach-clip.js, server/clips.js, jump/strip.js).
   Tests that start with "BUG:" are expected to FAIL until the code is fixed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, readTop, boxes } from "../public/js/jump/strip.js";
import { supabaseClips, act, checkStored, Refused } from "../server/clips.js";
import handler from "../api/coach-clip.js";

const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
/* A clean clip (already scrubbed: no dates, no udta/meta), 60 fps, 4 s, with extra boxes put in the places given. */
function cleanClip({ inMoov = [], inTrak = [], inMdia = [] } = {}) {
  const scale = 600, frames = 240, delta = 10;
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(scale, 12);
  const mdhd = Buffer.alloc(24);
  mdhd.writeUInt32BE(scale, 12);
  const hdlr = Buffer.alloc(24);
  hdlr.write("vide", 8, "latin1");
  const stts = Buffer.alloc(16);
  stts.writeUInt32BE(1, 4);
  stts.writeUInt32BE(frames, 8);
  stts.writeUInt32BE(delta, 12);
  const stsd = box("stsd", Buffer.from([0, 0, 0, 0, 0, 0, 0, 1]), box("hvc1", Buffer.alloc(78)));
  const trak = box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", box("mdhd", mdhd), box("hdlr", hdlr), box("minf", box("stbl", stsd, box("stts", stts))), ...inMdia), ...inTrak);
  return Buffer.concat([box("ftyp", Buffer.from("qt  "), Buffer.alloc(4)), box("mdat", Buffer.from("PICTURE-BYTES-".repeat(40))), box("moov", box("mvhd", mvhd), trak, ...inMoov)]);
}
const memory = (buf) => ({ read: async (a, b) => ({ bytes: new Uint8Array(buf.subarray(a, Math.min(b, buf.length))), total: buf.length }) });
const judged = async (buf) => {
  const found = await readTop(async (a, b) => new Uint8Array(buf.subarray(a, b)), buf.length);
  return judge(found);
};

test("control: the clean made-up clip passes", async () => {
  assert.equal((await judged(cleanClip())).ok, true);
});

test("BUG: a place or a time hidden in a box the scrub does not know (moov-level uuid, or udta inside mdia) is accepted", async () => {
  const where = Buffer.from("lat=47.6205 lon=-122.3493 filmed 2026-12-13T10:15:00-08:00");
  const cases = {
    "moov > uuid": cleanClip({ inMoov: [box("uuid", Buffer.alloc(16), where)] }),
    "moov > unknown box": cleanClip({ inMoov: [box("GPS ", where)] }),
    "trak > uuid": cleanClip({ inTrak: [box("uuid", Buffer.alloc(16), where)] }),
    "mdia > udta > (c)day": cleanClip({ inMdia: [box("udta", box("©day", where))] }),
  };
  const passed = [];
  for (const [name, buf] of Object.entries(cases)) if ((await judged(buf)).ok) passed.push(name);
  assert.deepEqual(passed, [], `the server marked these clips ready although the phone-side scrub does not blank them: ${passed.join(", ")}`);
});

test("BUG: the server's check of a hostile file costs a bounded, small number of Storage reads", async () => {
  /* A file of an ftyp and 62 tiny unknown boxes is refused at the first unknown box in principle, yet readTop reads all 64
     headers one by one, each a Storage request made with the server's secret key. "done" has no rate limit, so one skater
     can repeat it. */
  const buf = Buffer.concat([box("ftyp", Buffer.from("isom"), Buffer.alloc(4)), ...Array.from({ length: 62 }, () => box("junk")), box("mdat")]);
  let reads = 0;
  const clips = { read: async (p, a, b) => (reads++, { bytes: new Uint8Array(buf.subarray(a, Math.min(b, buf.length))), total: buf.length }) };
  const out = await checkStored(clips, "a".repeat(8) + "-aaaa-aaaa-aaaa-" + "a".repeat(12) + "/" + "b".repeat(8) + "-bbbb-bbbb-bbbb-" + "b".repeat(12) + ".mp4");
  assert.equal(out.ok, false);
  assert.ok(reads <= 8, `${reads} Storage reads to refuse a file that is wrong at its second box`);
});

test("BUG: free boxes (blank padding) double the reads: 62 padding boxes cost 124 sequential Storage reads", async () => {
  const buf = Buffer.concat([box("ftyp", Buffer.from("isom"), Buffer.alloc(4)), ...Array.from({ length: 62 }, () => box("free", Buffer.alloc(8))), box("mdat")]);
  let reads = 0;
  const clips = { read: async (p, a, b) => (reads++, { bytes: new Uint8Array(buf.subarray(a, Math.min(b, buf.length))), total: buf.length }) };
  await checkStored(clips, "a".repeat(8) + "-aaaa-aaaa-aaaa-" + "a".repeat(12) + "/" + "b".repeat(8) + "-bbbb-bbbb-bbbb-" + "b".repeat(12) + ".mp4");
  assert.ok(reads <= 30, `${reads} Storage reads`);
});

test("hostile sizes in boxes give an answer, not a hang or a crash", async () => {
  const mk = (...parts) => Buffer.concat(parts);
  const huge = Buffer.alloc(8);
  huge.writeUInt32BE(0xffffffff, 0);
  huge.write("moov", 4, "latin1");
  const big64 = Buffer.alloc(16);
  big64.writeUInt32BE(1, 0);
  big64.write("moov", 4, "latin1");
  big64.writeUInt32BE(0xffffffff, 8);
  big64.writeUInt32BE(0xffffffff, 12);
  const zero = Buffer.alloc(8);
  zero.write("mdat", 4, "latin1"); // size 0: to the end
  for (const buf of [mk(box("ftyp", Buffer.from("isom"), Buffer.alloc(4)), huge), mk(box("ftyp", Buffer.from("isom"), Buffer.alloc(4)), big64), mk(box("ftyp", Buffer.from("isom"), Buffer.alloc(4)), zero), Buffer.alloc(64), Buffer.from("not a video at all, just words")]) {
    const t = Date.now();
    const v = await judged(buf).catch(() => ({ ok: false }));
    assert.equal(v.ok, false);
    assert.ok(Date.now() - t < 500);
  }
  /* a moov bigger than the 8 MB cap is refused unread */
  const body = Buffer.alloc(9 * 1024 * 1024);
  const bigMoov = box("moov", body);
  const buf = Buffer.concat([box("ftyp", Buffer.from("isom"), Buffer.alloc(4)), box("mdat"), bigMoov]);
  assert.equal((await judged(buf).catch(() => ({ ok: false }))).ok, false);
});

test("a moov full of tiny boxes is judged quickly (no quadratic work)", async () => {
  const traks = Buffer.concat(Array.from({ length: 19000 }, () => box("trak")));
  const buf = Buffer.concat([box("ftyp", Buffer.from("isom"), Buffer.alloc(4)), box("mdat"), box("moov", box("mvhd", Buffer.alloc(100)), traks)]);
  const t = Date.now();
  const v = await judged(buf);
  assert.equal(v.ok, false);
  assert.ok(Date.now() - t < 2000);
});

test("a file with its location left in is refused, wherever the standard puts it", async () => {
  const bad = cleanClip({ inMoov: [box("udta", box("©xyz", Buffer.from("+47.6205-122.3493/")))] });
  assert.equal((await judged(bad)).ok, false);
  const bad2 = cleanClip({ inMoov: [box("meta", box("keys", Buffer.from("mdtacom.apple.quicktime.location.ISO6709")))] });
  assert.equal((await judged(bad2)).ok, false);
});

/* ---------- the API ---------- */
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SUPABASE_SECRET_KEY: "sb_secret_x" };
function fakeRes() {
  const r = { statusCode: 0, headers: {}, body: "", setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
  return r;
}
async function withFetch(fn, impl) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => (calls.push({ url: String(url), init }), impl(String(url), init));
  const saved = { ...process.env };
  Object.assign(process.env, env);
  try {
    return await fn(calls);
  } finally {
    globalThis.fetch = real;
    for (const k of Object.keys(env)) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
  }
}
const jsonRes = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

test("a stranger repeating \"sweep\" costs at most one database call per server copy per 10 seconds, and no sign-in is read", async () => {
  await withFetch(async (calls) => {
    for (let i = 0; i < 5; i++) {
      const res = fakeRes();
      await handler({ method: "POST", headers: {}, body: { do: "sweep" }, url: "/api/coach-clip" }, res);
      assert.equal(res.statusCode, 200);
    }
    assert.ok(calls.filter((c) => c.url.endsWith("/rpc/claim_job")).length <= 1);
    assert.ok(calls.length <= 3, `${calls.length} calls`);
  }, (u) => (u.endsWith("/rpc/claim_job") ? jsonRes(true) : jsonRes([])));
});

test("no sign-in: every step but sweep is refused before anything is asked of Supabase", async () => {
  await withFetch(async (calls) => {
    for (const what of ["coaches", "start", "done", "list", "inbox", "detail", "watch", "delete", "note", "answer", "reply", "report-note", "report-reply", "nothing"]) {
      const res = fakeRes();
      await handler({ method: "POST", headers: {}, body: { do: what, id: "11111111-1111-4111-8111-111111111111" }, url: "/api/coach-clip" }, res);
      assert.equal(res.statusCode, 401, what);
      assert.equal(res.headers["cache-control"], "no-store");
    }
    assert.equal(calls.length, 0);
  }, () => jsonRes({}));
});

test("a sign-in that is not a token never reaches Supabase, and nothing about it is echoed", async () => {
  await withFetch(async (calls) => {
    for (const auth of ["Bearer sb_secret_x", "Bearer a.b", "Bearer a.b.c\r\nx-evil: 1", "Bearer a b c", "Basic abc"]) {
      const res = fakeRes();
      await handler({ method: "POST", headers: { authorization: auth }, body: { do: "list" }, url: "/api/coach-clip" }, res);
      assert.equal(res.statusCode, 401, auth);
      assert.doesNotMatch(res.body, /evil|sb_secret/);
    }
    assert.equal(calls.length, 0);
  }, () => jsonRes({}));
});

test("an upload link can only be made for a path of the clip shape, and only one that Storage answers inside our bucket", async () => {
  await withFetch(async () => {
    const sb = supabaseClips(env);
    for (const bad of ["../x.mp4", "a/b.mp4", "11111111-1111-4111-8111-111111111111/../../../x.mp4", "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.mp4?x=1", "x".repeat(36) + "/" + "y".repeat(36) + ".mp4"]) {
      await assert.rejects(() => sb.signUpload(bad), /clip path/, bad);
      await assert.rejects(() => sb.signView(bad), /clip path/, bad);
    }
  }, () => jsonRes({ url: "/object/upload/sign/coach-clips/x" }));
  await withFetch(async () => {
    const sb = supabaseClips(env);
    const p = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.mp4";
    await assert.rejects(() => sb.signUpload(p), /no address/);
    await assert.rejects(() => sb.signView(p), /no address/);
  }, () => jsonRes({ url: "https://evil.example/x", signedURL: "//evil.example/x" }));
});

test("a body bigger than 1.5 MB is refused unread, by its length or by counting", async () => {
  await withFetch(async (calls) => {
    const res = fakeRes();
    await handler({ method: "POST", headers: { "content-length": String(2 * 1024 * 1024) }, body: {}, url: "/api/coach-clip" }, res);
    assert.equal(res.statusCode, 413);
    const { Readable } = await import("node:stream");
    const res2 = fakeRes();
    const stream = Readable.from([Buffer.alloc(1024 * 1024), Buffer.alloc(1024 * 1024)]);
    stream.method = "POST";
    stream.headers = {};
    stream.url = "/api/coach-clip";
    await handler(stream, res2);
    assert.equal(res2.statusCode, 413);
    assert.equal(calls.length, 0);
  }, () => jsonRes({}));
});

test("errors on the server say the kind of step only (no path, link, token or response text in the log)", async () => {
  const lines = [];
  const real = console.log;
  console.log = (...a) => lines.push(a.join(" "));
  try {
    await withFetch(async () => {
      const res = fakeRes();
      await handler({ method: "POST", headers: { authorization: "Bearer aaa.bbb.ccc" }, body: { do: "list" }, url: "/api/coach-clip" }, res);
      assert.equal(res.statusCode, 500);
      assert.deepEqual(JSON.parse(res.body), { ok: false, why: "server" });
    }, () => new Response("<html>11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.mp4 secret</html>", { status: 200 }));
  } finally {
    console.log = real;
  }
  assert.ok(lines.length >= 1);
  assert.doesNotMatch(lines.join("\n"), /\.mp4|11111111|secret/, lines.join("\n"));
});
