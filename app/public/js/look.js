/* The look (colour theme) chosen on this phone, put on the page before it is drawn so it never flashes the wrong colours.
   A plain script, not a module, so it runs first; the site's rules allow no script inside the page itself. Only a name
   from this list is used. Aurora is the default (the owner, 2026-12-05: "make aurora the defualt"). Frost, the default
   before it, is gone (the owner, 2026-12-06), so a phone that kept "frost" gets Aurora. The picker is on the You page (js/account/look.js). The browser's own bar takes the page's colour too. */
(function () {
  var THEMES = ["aurora", "cabin", "sunrise", "snowglobe", "evergreen", "bold", "iceberry", "purplegold", "seattle", "nightice", "journal", "pixel", "rinklines", "candy", "neon"];
  var BAR = { aurora: "#070920", cabin: "#2a0d08", sunrise: "#481552", snowglobe: "#34379e", evergreen: "#04180f", bold: "#0a1f9c", iceberry: "#063a5a", purplegold: "#160538", seattle: "#0a2b2d", nightice: "#020614", journal: "#1b4f6c", pixel: "#0b0d2a", rinklines: "#0b3f92", candy: "#5a24a4", neon: "#0a0222" };
  var theme = "aurora";
  try {
    var saved = localStorage.getItem("skatelodge.look.v1");
    if (THEMES.indexOf(saved) !== -1) theme = saved;
  } catch (e) {}
  document.documentElement.setAttribute("data-theme", theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", BAR[theme]);
  /* A phone in dark mode may darken a page by itself, which turns every look muddy. Each page says "only light"; the
     three dark looks say "only dark" (js/account/look.js does the same when a look is picked). */
  var scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme && (theme === "nightice" || theme === "pixel" || theme === "neon")) scheme.setAttribute("content", "only dark");

  /* The app icon chosen on this phone (the owner, 2026-12-11; the picker is in Look, js/account/icon.js). A phone takes
     the icon these links name at the moment Skate Lodge is added to its Home Screen, so every page names the chosen one.
     Only a name from this list is used, and the default (icon 7 in Night ice) is already what the page names.
     The manifest link is written here and not in the page: a Mac's Safari reads the manifest the moment it meets the link,
     before any script can change it, so a computer's Dock always got the default icon (the owner found it, 2026-12-23;
     tried in Safari's own engine). */
  var ICONS = ["smoke-night", "smoke-seattle", "roof-night", "roof-seattle", "rink-night", "rink-seattle", "snow-night", "snow-seattle", "uwfs"];
  var icon = null;
  try {
    var picked = localStorage.getItem("skatelodge.icon.v1");
    if (ICONS.indexOf(picked) > 0) icon = picked;
  } catch (e) {}
  var manifest = document.createElement("link");
  manifest.setAttribute("rel", "manifest");
  manifest.setAttribute("href", icon ? "/icons/" + icon + ".webmanifest" : "/manifest.webmanifest");
  document.head.appendChild(manifest);
  if (icon) {
    var point = function (rel, href) {
      var link = document.querySelector('link[rel="' + rel + '"]');
      if (link) link.setAttribute("href", href);
    };
    point("apple-touch-icon", "/icons/" + icon + "-180.png");
    point("icon", "/icons/" + icon + ".svg");
  }
})();
