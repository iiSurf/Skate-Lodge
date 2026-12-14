/* A form's message clears when its fields change (Punch cards: "Choose the rink." stayed after picking a rink,
   simulator run, 2026-12-13). The same goes for Make your own (warm-up) and Set up your skates. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clearOnChange } from "../public/js/formmsg.js";

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");

function fakeBox() {
  const on = {};
  return { on, addEventListener: (type, fn, capture) => ((on[type] = fn), assert.equal(capture, true, `${type} listens on the way down`)) };
}

test("changing a field, picking from a list or tapping a choice clears the message", () => {
  for (const type of ["input", "change"]) {
    const box = fakeBox(), msg = { textContent: "Choose the rink." };
    clearOnChange(box, msg);
    box.on[type]({ target: {} });
    assert.equal(msg.textContent, "");
  }
  const box = fakeBox(), msg = { textContent: "Choose the rink." };
  clearOnChange(box, msg);
  box.on.click({ target: { closest: () => null } });
  assert.equal(msg.textContent, "Choose the rink.", "a tap on the words around the form leaves it");
  box.on.click({ target: { closest: () => ({}) } });
  assert.equal(msg.textContent, "", "a tap on a button or a choice clears it");
});

test("the three forms with a message use it", () => {
  assert.match(read("js/practice/punchcard.js"), /clearOnChange\(\$\("pc-add"\), \$\("pc-msg"\)\)/);
  assert.match(read("js/warmup.js"), /clearOnChange\(\$\("make"\), \$\("mk-msg"\)\)/);
  assert.match(read("js/skates.js"), /clearOnChange\(\$\("setup"\), \$\("su-msg"\)\)/);
});
