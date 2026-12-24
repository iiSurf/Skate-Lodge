/* Holds the room of tonight's plan, the log's lines and your skills until practice.js draws them, so Practice doesn't move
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
  var btn = function (words, cls) {
    return el("button", "btn btn--small" + (cls || ""), words);
  };
  var input = function (cls) {
    var n = el("input", cls);
    if (cls === "num") n.type = "number";
    return n;
  };
  var stars = function (small) {
    return el("div", small ? "stars stars--small" : "stars", [1, 2, 3, 4, 5].map(function () { return el("button", "star", "★"); }));
  };
  var times = function (n, make) {
    return Array.apply(null, { length: n }).map(make);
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
  var isJump = function (it) {
    if (it.target) return it.target.of > 0;
    return /jump|hop$|loop|flip|lutz|salchow|axel|-sal-|-stag-/.test(it.skillId);
  };

  try {
    var log = read("skatelodge.practice.v1");
    var items = list(log.plan && log.plan.items).filter(function (it) { return it && typeof it.skillId === "string"; });
    fill("plan-list", items.length ? items.map(function (it) {
      var name = el("div", "stack0", [el("strong", "", words(it.skillId)), el("span", "note", (it.skillId === "pre-free-skate.fi-open-mohawk" ? "Basic 6" : words(it.skillId.split(".")[0])) + " · Learn to Skate USA")]);
      list(it.cues).forEach(function (c) { name.appendChild(el("span", "cc-plan-cue", String(c))); });
      if (list(it.cues).length && it.coach) name.appendChild(el("span", "note", "Cues from " + it.coach));
      var target = isJump(it) ? [el("span", "note", "Target: land"), input("num"), el("span", "note", "of"), input("num")] : [el("span", "note", "Target:"), stars(true)];
      return el("article", "planrow", [
        el("div", "planrow-head", [name, el("div", "cluster", [btn("↑", " btn--plain"), btn("↓", " btn--plain"), btn("Remove", " btn--plain")])]),
        el("div", "cluster target", target),
        btn("▶ See how it's done", " btn--plain"),
      ]);
    }) : [el("p", "note", "Nothing planned yet. Add the skills you want to work on tonight.")]);

    fill("log-list", items.length ? items.map(function (it) {
      var tries = function () {
        return el("div", "tries", times(6, function () { return el("div", "tryline", [el("span", "", "Landed"), btn("−", " btn--plain"), el("output", "count", "0"), btn("+")]); }));
      };
      return el("article", "logrow", [el("h3", "", words(it.skillId)), isJump(it) ? tries() : stars(), el("p", "note", "Not rated yet."), input("lognote")]);
    }) : [el("p", "note", "Add skills to tonight's plan first, then log them here after you skate.")]);

    var seen = {};
    list(log.sessions).forEach(function (s) {
      list(s && s.entries).forEach(function (e) { if (e && e.skillId) seen[e.skillId] = true; });
    });
    var skills = Object.keys(seen);
    fill("skills", skills.length ? skills.map(function (id) {
      return el("div", "skillrow", [el("strong", "", words(id)), el("span", "note", "1 session · last: solid")]);
    }) : [el("p", "note", "Your skills appear here once you log a session.")]);
  } catch (e) {
    /* a log that can't be read: nothing is held */
  }

  /* practice.js shows your level or hides it, once: either way its room isn't held any more. No answer at all counts too. */
  var root = document.documentElement;
  var letGo = function (names) {
    root.setAttribute("data-room", (root.getAttribute("data-room") || "").split(" ").filter(function (x) { return names.indexOf(x) < 0; }).join(" "));
  };
  if (typeof MutationObserver !== "function") return letGo(["in", "bell"]);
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
    if (!progress && (progress = $("progress"))) new MutationObserver(function (_, me) {
      me.disconnect();
      letGo(["in"]);
    }).observe(progress, { attributes: true, attributeFilter: ["hidden"] });
  });
  var progress = null;
  watch.observe(root, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", function () { watch.disconnect(); });
  setTimeout(function () { letGo(["in", "bell"]); }, 10000);
})();
