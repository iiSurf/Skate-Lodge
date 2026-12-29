/* Holds the room of tonight's plan until practice.js draws it, so Practice doesn't move
   as it fills in (sweep 3, 2026-12-23: a phone's page moved by 0.2 of its screen). Unseen stand-ins are built from the log
   this browser keeps, out of the same classes, so each is as tall as the real one at any width; practice.js replaces what
   is in each box, which takes them away. Signed in, your level and Off the ice hold their own room (css/app.css) until the
   account answers.

   A plain script in the head, so it runs before the page is first drawn. It only reads, and only what it
   needs: a wrong guess moves the page a little, as before, and no more. tests/sweep3-ice.test.js checks its guesses. */
(function () {
  var $ = function (id) {
    return document.getElementById(id);
  };
  var read = function (key) {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") || {};
    } catch (e) {
      return {};
    }
  };
  var list = function (v) {
    return Array.isArray(v) ? v : [];
  };
  /* el("div", "stack", "words" or [more parts]) */
  var el = function (tag, cls, inside) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (typeof inside === "string") n.textContent = inside;
    else list(inside).forEach(function (x) { n.appendChild(x); });
    return n;
  };
  /* What waits for its box: the page is still being read when this runs. */
  var held = {};
  var fill = function (id, parts) {
    held[id] = parts;
  };
  /* "pre-free-skate.waltz-jump": the level and the skill, near enough to their names in length. */
  var words = function (id) {
    return String(id).split(".").pop().replace(/-/g, " ").replace(/\bfwd\b/, "forward").replace(/\bbkwd\b/, "backward");
  };

  try {
    var log = read("skatelodge.practice.v1");
    var items = list(log.plan && log.plan.items).filter(function (it) { return it && typeof it.skillId === "string"; });
    if (items.length) document.documentElement.setAttribute("data-room", (document.documentElement.getAttribute("data-room") || "") + " pane");
    fill("plan-list", items.length ? items.map(function (it) {
      var name = el("span", "lk-words", [el("b", "", words(it.skillId)), el("small", "", "New tonight")]);
      if (list(it.cues).length) name.appendChild(el("small", "pl-cues", (it.coach || "") + ": " + it.cues.join(", ")));
      return el("span", "lk-ln pl-ln", [el("span", "sk-pic"), name]);
    }) : [el("div", "pl-none", [el("span", "sk-pic"), el("h3", "", "What are you working on?"), el("button", "btn", "Pick skills")])]);
  } catch (e) {
    /* a log that can't be read: nothing is held */
  }

  /* practice.js shows your level or hides it, once: either way its room isn't held any more. No answer at all counts too. */
  var root = document.documentElement;
  var letGo = function (names) {
    root.setAttribute("data-room", (root.getAttribute("data-room") || "").split(" ").filter(function (x) { return names.indexOf(x) < 0; }).join(" "));
  };
  if (typeof MutationObserver !== "function") return letGo(["in", "bell", "pane"]);
  /* Each box is filled the moment it's read, before it can be drawn empty. */
  var watch = new MutationObserver(function () {
    Object.keys(held).forEach(function (id) {
      var box = $(id);
      if (!box) return;
      if (!box.firstChild) held[id].forEach(function (n) {
        n.classList.add("pr-room");
        n.setAttribute("aria-hidden", "true");
        box.appendChild(n);
      });
      delete held[id];
    });
    /* The first skill opens beside the plan on a computer, or nothing does: said once, either way. */
    if (!pane && (pane = $("pane"))) new MutationObserver(function (_, me) {
      me.disconnect();
      letGo(["pane"]);
    }).observe(pane, { attributes: true, attributeFilter: ["hidden"] });
    if (!progress && (progress = $("progress"))) new MutationObserver(function (_, me) {
      me.disconnect();
      letGo(["in"]);
    }).observe(progress, { attributes: true, attributeFilter: ["hidden"] });
  });
  var progress = null, pane = null;
  watch.observe(root, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", function () { watch.disconnect(); });
  setTimeout(function () { letGo(["in", "bell", "pane"]); }, 10000);
})();
