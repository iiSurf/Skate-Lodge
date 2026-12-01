/* Test-only (tools/demo, served by tools/dev.mjs --clips on this computer, never deployed): a row with a ⋯ button that
   opens the real Block or report sheet for a typed username. */
import { openPersonMenu } from "/js/safety/menu.js";

const $ = (id) => document.getElementById(id);
$("who").addEventListener("input", () => {
  const n = $("who").value.trim().toLowerCase();
  $("name").textContent = n || "Type a username";
  $("av").textContent = (n[0] || "?").toUpperCase();
});
$("dots").addEventListener("click", () => {
  const n = $("who").value.trim().toLowerCase();
  if (n) openPersonMenu(n, $("dots"));
});
