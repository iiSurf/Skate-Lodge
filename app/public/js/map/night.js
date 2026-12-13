/* The rink map is drawn in Night ice whatever look the skater picked (the owner approved style D in Night ice,
   design/rink-map-final.html, 2026-12-12), so its contrast is measured once. A plain script after look.js, so the page is
   never drawn in another look first. The skater's own choice stays as it is for every other page. */
(function () {
  document.documentElement.setAttribute("data-theme", "nightice");
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", "#0d1530");
})();
