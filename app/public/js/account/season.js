/* "Your season starts in" on You (the owner, 2026-12-13: "Each skater picks", July by default). Kept on this phone and,
   signed in, in the account with the other settings (account/records.js, phone_settings.season_month, 0041), so a new
   phone gets it. Only a month from 1 to 12 is ever stored. */
import { stamp } from "./stamps.js";
import { readMonth, pickMonth } from "../season/open.js";
import { seasonOf } from "../season/model.js";
import { todayISO } from "../util.js";

const menu = document.getElementById("season-month");
const note = document.getElementById("season-note");
const now = () => {
  const s = seasonOf(todayISO(), readMonth());
  return `This season: ${s.span}.`;
};
if (menu) {
  const says = document.getElementById("v-season"), show = () => says && (says.textContent = menu.selectedOptions[0]?.textContent || "");
  menu.value = String(readMonth());
  show();
  const base = note.textContent;
  note.textContent = `${now()} ${base}`;
  menu.addEventListener("change", () => {
    try {
      if (!pickMonth(menu.value)) return;
      stamp("settings");
      show();
      note.textContent = `Saved. ${now()} ${base}`;
      import("./auto.js").then((m) => m.syncSoon()).catch(() => {});
    } catch {
      note.textContent = `This device couldn't save it. ${base}`;
    }
  });
  /* Like the Look card: if the account card never draws, the menu still appears. It needs no account. */
  const card = document.getElementById("season-card");
  if (card?.hidden) setTimeout(() => { card.hidden = false; }, 4000);
}
