/* The look (colour theme) chosen on this phone, put on the page before it is drawn so it never flashes the wrong colours.
   A plain script, not a module, so it runs first; the site's rules allow no script inside the page itself. Only a name
   from this list is used. Aurora is the default (the owner, 2026-12-05: "make aurora the defualt"). Frost, the default
   before it, is gone (the owner, 2026-12-06), so a phone that kept "frost" gets Aurora. The picker is on the You page (js/account/look.js). The browser's own bar takes the page's colour too. */
(function () {
  var THEMES = ["aurora", "cabin", "sunrise", "snowglobe", "evergreen", "bold", "iceberry", "purplegold", "seattle", "nightice", "journal"];
  var BAR = { aurora: "#12736e", cabin: "#f8f1e6", sunrise: "#fff3ec", snowglobe: "#eeecfa", evergreen: "#eef4ee", bold: "#f7f8fb", iceberry: "#0f3b57", purplegold: "#f5f1fb", seattle: "#eef6f3", nightice: "#0d1530", journal: "#fbf6ea" };
  var theme = "aurora";
  try {
    var saved = localStorage.getItem("skatelodge.look.v1");
    if (THEMES.indexOf(saved) !== -1) theme = saved;
  } catch (e) {}
  document.documentElement.setAttribute("data-theme", theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", BAR[theme]);
})();
