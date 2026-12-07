/* After a new version of the site goes live, the phone's kept copy of the app (sw.js) switches to it while a page may be
   loading: that page can get some new files and some old ones, and then it stops with an error such as "does not
   provide an export named" (seen on the live planner, 2026-12-06). This notices that one kind of error and, once the
   new version has taken over, loads the page again, so the skater sees it working instead of half drawn.

   A plain script, not a module, loaded before every page's own scripts, so it is still running when they fail. Only
   for the errors of files not matching each other, and at most once a minute, so a real mistake in the code can't
   make a page reload over and over. Nothing is lost by the reload: the page stopped before it could show anything. */
(function () {
  if (!("serviceWorker" in navigator)) return;
  var KEY = "skatelodge.fresh.v1";
  var MISMATCH = /export named|binding name|Importing a module script failed|module script/i;
  var switched = false;
  var waiting = false;

  navigator.serviceWorker.addEventListener("controllerchange", function () {
    switched = true;
    if (waiting) again();
  });

  function again() {
    try {
      var last = Number(sessionStorage.getItem(KEY)) || 0;
      if (Date.now() - last < 60000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch (e) {
      return;
    }
    location.reload();
  }

  function broke() {
    if (waiting) return;
    waiting = true;
    if (switched) return again();
    /* The new version may not have taken over yet: ask whether one is coming, and wait for it. */
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return;
      if (reg.installing || reg.waiting) return;
      return reg.update().then(function () {
        if (!reg.installing && !reg.waiting && !switched) waiting = false;
      });
    }).catch(function () {});
  }

  window.addEventListener("error", function (e) {
    if (MISMATCH.test(String((e && e.message) || ""))) broke();
  });
  window.addEventListener("unhandledrejection", function (e) {
    var msg = String((e && e.reason && e.reason.message) || "");
    if (MISMATCH.test(msg)) broke();
  });
})();
