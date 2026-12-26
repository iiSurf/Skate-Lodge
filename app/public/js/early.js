/* A tap that comes before the page's own scripts have run is kept and done once they have (the owner's iPhone simulator
   check, 2026-12-13: the first tap right after a page appeared did nothing). The page's buttons are drawn before its
   modules have attached what they do; a tap in that moment used to do nothing, or, on a button in a form, send the form
   the browser's own way. Now the tap is held, and once the page's scripts have all run (DOMContentLoaded, which waits for
   the module scripts) the same button is pressed again, if it's still on the page.

   A plain script, loaded before the page's modules on every page, so it's listening before anything can be tapped.
   Only buttons, only the last tap, only real taps (never one made by a script), and only before the page is ready;
   links work on their own and are left alone. */
/* A browser told to block all of a site's data throws when its storage is even asked for, and most pages stopped there. They get
   one that is empty and keeps nothing instead, so everything opens, and says it isn't saving (2026-12-26). */
(function () {
  if (typeof window === "undefined") return;
  ["localStorage", "sessionStorage"].forEach(function (name) {
    try {
      window[name].getItem("");
    } catch (e) {
      var none = Object.create({ key: function () { return null; }, getItem: function () { return null; }, removeItem: function () {}, clear: function () {}, setItem: function () { throw new Error("Nothing is kept here."); } });
      Object.defineProperty(none, "length", { value: 0 });
      try {
        Object.defineProperty(window, name, { value: none, configurable: true });
      } catch (x) {
        /* the page does what it can */
      }
    }
  });
})();

(function () {
  var ready = false;
  var held = null;
  document.addEventListener(
    "click",
    function (e) {
      if (ready || !e.isTrusted) return;
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b || b.disabled) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      held = b;
    },
    true,
  );
  document.addEventListener("DOMContentLoaded", function () {
    /* After every other DOMContentLoaded listener, so a page that attaches its buttons there is ready too. */
    setTimeout(function () {
      ready = true;
      var b = held;
      held = null;
      if (b && b.isConnected && !b.disabled) b.click();
    }, 0);
  });
})();

/* Android's Chrome offers a one tap install whenever it likes, often before anything is listening. The offer is kept for
   "Put it on my phone" (js/addhome.js), and Chrome's own strip along the bottom stays away. */
(function () {
  if (typeof window === "undefined" || !/Android/.test(navigator.userAgent || "")) return;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    window.skateLodgeInstall = e;
  });
})();
