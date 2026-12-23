/* After a new version of the site goes live, the phone's kept copy of the app (sw.js) switches to it while a page may be
   loading: that page can get some new files and some old ones, and then it stops with an error such as "does not
   provide an export named" (seen on the live planner, 2026-12-06). This notices that one kind of error and, once the
   new version has taken over, loads the page again, so the skater sees it working instead of half drawn.

   iPhone Safari also keeps a tab's scripts and styles in memory and uses them again without asking the kept copy or the
   site, even after a reload (found in the iPhone simulator, 2026-12-23: Club stayed on "Loading" after an update). Asking
   for each one again with fetch() makes it forget them. So that's done as soon as a new version takes over, for the next
   page this tab opens, and again before loading a page that broke.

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
    else forget();
  });

  /* Asks again for every script and style of ours this page used. Never waits more than 4 seconds. */
  function forget() {
    var seen = {};
    try {
      performance.getEntriesByType("resource").forEach(function (r) {
        seen[r.name] = 1;
      });
      document.querySelectorAll('link[rel="modulepreload"], link[rel="stylesheet"], script[src]').forEach(function (n) {
        seen[n.href || n.src] = 1;
      });
    } catch (e) {}
    var all = Object.keys(seen).filter(function (u) {
      return u.indexOf(location.origin + "/") === 0 && /\/(js|css)\/[^?#]+\.(js|css)$/.test(u);
    });
    return Promise.race([
      Promise.all(all.map(function (u) {
        return fetch(u, { cache: "reload" }).then(function (res) {
          return res.arrayBuffer();
        }).catch(function () {});
      })),
      new Promise(function (done) {
        setTimeout(done, 4000);
      }),
    ]);
  }

  /* The old files are always forgotten; loading again by itself is what's limited. */
  function again() {
    var may = false;
    try {
      var last = Number(sessionStorage.getItem(KEY)) || 0;
      may = Date.now() - last >= 60000;
      if (may) sessionStorage.setItem(KEY, String(Date.now()));
    } catch (e) {}
    forget().then(function () {
      if (may) location.reload();
    });
  }

  function broke() {
    if (waiting) return;
    waiting = true;
    if (switched) return again();
    /* The new version may not have taken over yet: ask whether one is coming, and wait for it. When none is, the old
       files are the ones this tab remembers. */
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return;
      if (reg.installing || reg.waiting) return;
      return reg.update().then(function () {
        if (!reg.installing && !reg.waiting) again();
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
