/* The Profile page's top, before the page is first drawn: it was drawn small, then grew into the
   night rink and pushed the page down by almost a whole screen (2026-12-28). account.js still decides; this only starts
   where it will end up, as js/home/room.js does for Home. A plain script right after the top, so it runs first. It only reads. */
(function () {
  try {
    if (/^#(v=|app-icon)/.test(location.hash)) return; // one of the page's parts, with a small top of its own
    var kept = Object.keys(localStorage).find(function (key) { return /^sb-[a-z0-9]+-auth-token$/.test(key); });
    if (kept) {
      /* Signed in: your own top, or the one for the authenticator's code when only the password was given (aal1). */
      var held = JSON.parse(localStorage.getItem(kept)), pass = held.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      if (JSON.parse(atob(pass)).aal === "aal2") document.body.dataset.top = "you";
      else if ((held.user.factors || []).some(function (f) { return f.status === "verified"; })) {
        document.body.dataset.top = "in";
        document.getElementById("ac-h").textContent = "Your code";
      }
      return;
    }
    /* With a club's code, it opens on "New here" (account.js, bringCode). */
    var up = location.hash === "#code" || Boolean(sessionStorage.getItem("skatelodge.clubcode.v1") || localStorage.getItem("skatelodge.clubcode.v1"));
    document.body.dataset.top = up ? "up" : "in";
    document.getElementById("ac-h").textContent = up ? "New here?" : "Back to the ice"; // account/home.js, TOPS
  } catch (e) {
    /* no storage: as drawn */
  }
})();
