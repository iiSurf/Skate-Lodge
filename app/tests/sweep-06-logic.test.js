import { test } from "node:test";
import assert from "node:assert/strict";
import * as P from "../public/js/program/plan.js";
import * as C from "../public/js/music/clean.js";
import * as M from "../public/js/music/model.js";
import * as J from "../public/js/journal/model.js";
import { programRow } from "../public/js/account/records.js";

test("BUG: an event date that is not on the calendar is kept and sent, and the account refuses the program every time", () => {
  const p = P.cleanProgram({ id: "a", name: "x", eventDate: "2026-02-30" });
  assert.equal(p.eventDate, "", "runs and journal days already refuse 30 February; the program's event date should too");
  assert.equal(programRow(p).event_date, null);
});

test("a path with NaN, Infinity or one point is never kept; an empty or one-point stroke changes nothing", () => {
  assert.deepEqual(P.cleanProgram({ id: "a", path: [[1, 1], [NaN, 2], [Infinity, 3]] }).path, []);
  assert.deepEqual(P.editPath([[0, 0], [50, 50]], [[1, 1]]).path, [[0, 0], [50, 50]]);
  assert.deepEqual(P.movePoint([[0, 0], [5, 5]], 0, NaN, 3), [[0, 0], [5, 5]]);
  assert.deepEqual(P.movePoint([[0, 0], [5, 5]], 1, 999, -9), [[0, 0], [200, 0]].slice(0, 1).concat([[200, 0]]));
});

test("music: speeds and countdowns outside the offered lists fall back; files over 50 MB or empty are refused", () => {
  assert.equal(C.cleanMusic({ speed: 10, countdown: 99 }).speed, 100);
  assert.equal(C.cleanMusic({ speed: 10, countdown: 99 }).countdown, 10);
  assert.ok(M.fileProblem({ name: "a.mp3", type: "audio/mpeg", size: M.MAX_FILE + 1 }));
  assert.ok(M.fileProblem({ name: "a.mp3", type: "audio/mpeg", size: 0 }));
  assert.ok(M.fileProblem({ name: "a.pdf", type: "application/pdf", size: 5 }));
  assert.equal(M.fileProblem({ name: "a.m4a", type: "", size: 5 }), "");
});

test("journal: marks over 30 and bad ids are dropped, words lose control characters", () => {
  const marks = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`e${i}`, "good"]));
  const pg = J.cleanPage({ program: "p", day: "2026-12-01", marks: { ...marks, "bad id": "good", z: "weird" }, words: "a\u0000b\r\nc", next: "x\ny" });
  assert.equal(Object.keys(pg.marks).length, 30);
  assert.equal(pg.words, "ab\nc");
  assert.equal(pg.next, "x y");
  assert.equal(J.cleanPage({ program: "p", day: "2026-02-30" }), null);
});
