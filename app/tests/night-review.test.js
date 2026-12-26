/* The separate review of the night's own changes (2026-12-26). Each failed before its fix. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { swList } from "../tools/sw-files.mjs";
import { makeDocument, makeWindow, tick, El } from "./sweep2-23-harness.mjs";

test("Find asks again for the skills and rinks that didn't load, also when it was closed before the answer came", async () => {
  for (const closeFirst of [false, true]) {
    makeWindow(), makeDocument();
    document.querySelector ||= () => null;
    El.prototype.querySelectorAll ||= () => [];
    let up = false, asks = 0;
    globalThis.fetch = async () => {
      asks++;
      await tick(50);
      if (!up) throw new TypeError("no signal");
      return { ok: true, status: 200, json: async () => ({ rinks: [], sources: [], sessions: [] }) };
    };
    const { openFind } = await import(`../public/js/frame/find.js?review=${closeFirst}`), opening = openFind(null), d = document.body.children.at(-1);
    if (closeFirst) await tick(5), d.close();
    await opening;
    if (!closeFirst) d.close();
    await tick(20);
    up = true;
    const before = asks;
    await openFind(null);
    assert.ok(asks > before, closeFirst ? "closed first" : "closed after");
  }
});

test("a second copy iCloud made of a file never reaches phones: the list refuses it, and so does Vercel's build", () => {
  const dir = mkdtempSync(join(tmpdir(), "lodge-")), pub = join(dir, "public");
  try {
    mkdirSync(join(pub, "js"), { recursive: true });
    writeFileSync(join(dir, "vercel.json"), "{}");
    writeFileSync(join(pub, "js/a.js"), "1");
    assert.equal(swList(pub).version.length, 12);
    writeFileSync(join(pub, "js/a 2.js"), "1");
    assert.throws(() => swList(pub), /a 2\.js/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the skill lists are read once however many parts of a page ask, and again after a time they didn't load", async () => {
  let up = false, asks = 0;
  globalThis.fetch = async (u) => {
    asks++;
    if (!up) throw new TypeError("no signal");
    return { json: async () => (u.endsWith("index.json") ? { lists: [{ file: "a.json" }] } : { id: "a", program: "A", group: "G", levels: [{ id: "one", name: "One", skills: [{ id: "a.b", name: "B", cat: "jump" }] }] }) };
  };
  const { loadSkills } = await import("../public/js/practice/skills.js?once");
  await assert.rejects(loadSkills());
  up = true;
  asks = 0;
  const [x, y] = await Promise.all([loadSkills(), loadSkills()]);
  assert.equal(asks, 2);
  assert.equal(x, y);
  assert.equal((await loadSkills()).skills.get("a.b").name, "B");
  assert.equal(asks, 2);
});
