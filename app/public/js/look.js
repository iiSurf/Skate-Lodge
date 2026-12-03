/* The look (colour theme) chosen on this phone, put on the page before it is drawn so it never flashes the wrong colours.
   A plain script, not a module, so it runs first; the site's rules allow no script inside the page itself. Only a name
   from this list is used, and Frost is the default (the owner, 2026-12-03). The theme picker comes with the Look page. */
(function () {
  var THEMES = ["frost", "cabin"];
  var theme = "frost";
  try {
    var saved = localStorage.getItem("skatelodge.look.v1");
    if (THEMES.indexOf(saved) !== -1) theme = saved;
  } catch (e) {}
  document.documentElement.setAttribute("data-theme", theme);
})();
