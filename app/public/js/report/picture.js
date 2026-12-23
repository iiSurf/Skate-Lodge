/* The report card as one picture to keep or send, drawn on this phone. No times and no rinks in it: a picture gets
   passed on, and when and where someone skates is only theirs to see. */

import { keep } from "../celebrate/celebrate.js";
import { hm } from "../sessions/model.js";

export async function saveReportPicture(card, week, skillName) {
  const rows = card.skills.slice(0, 8);
  const needs = card.needs.slice(0, 4), picks = card.next.picked.slice(0, 5);
  const lines = rows.length + (needs.length ? needs.length + 1.6 : 0) + (picks.length ? picks.length + 1.6 : 0);
  const c = document.createElement("canvas"), W = 1080, H = Math.round(620 + lines * 74);
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  const font = (px, w = 700) => (x.font = `${w} ${px}px Nunito, system-ui, sans-serif`);
  x.fillStyle = "#eef3fb";
  x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, W, 260);
  g.addColorStop(0, "#157f76");
  g.addColorStop(0.6, "#2f64b0");
  g.addColorStop(1, "#6845b8");
  x.fillStyle = g;
  x.fillRect(0, 0, W, 250);
  x.fillStyle = "#fff";
  font(34);
  x.fillText("Skate Lodge · my week on the ice", 60, 95);
  font(58, 900);
  x.fillText(week.span, 60, 180, W - 120);
  [[String(card.count), card.count === 1 ? "session" : "sessions"], [hm(card.minutes), "on the ice"], [String(card.skills.length), card.skills.length === 1 ? "skill" : "skills"]].forEach(([n, t], i) => {
    x.textAlign = "center";
    x.fillStyle = "#13284a";
    font(64, 900);
    x.fillText(n, 200 + i * 340, 355);
    x.fillStyle = "#4a5a78";
    font(32);
    x.fillText(t, 200 + i * 340, 402);
  });
  let y = 490;
  const head = (t) => {
    x.textAlign = "left";
    x.fillStyle = "#13284a";
    font(42, 900);
    x.fillText(t, 60, y);
    y += 74;
  };
  const line = (a, b, color = "#4a5a78") => {
    x.textAlign = "left";
    x.fillStyle = "#13284a";
    font(36);
    x.fillText(a, 60, y, 560);
    x.textAlign = "right";
    x.fillStyle = color;
    font(34);
    if (b) x.fillText(b, W - 60, y, 400);
    y += 74;
  };
  head("What I worked on");
  for (const k of rows) line(skillName(k.skillId), [k.tries ? `${k.landed} of ${k.tries} landed` : "", k.stars ? "★".repeat(k.stars) + "☆".repeat(5 - k.stars) : ""].filter(Boolean).join("  "), k.up ? "#157f76" : undefined);
  if (needs.length) {
    y += 30;
    head("Still working on");
    for (const k of needs) line(skillName(k.skillId), k.why);
  }
  if (picks.length) {
    y += 30;
    head("Next");
    for (const id of picks) line(skillName(id), "");
  }
  const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
  if (!blob) return "The picture couldn't be made.";
  const how = await keep(blob, `skate-lodge-week-${week.start}.png`);
  return how === "shared" ? "Saved. Times and rinks are left out of it." : how === "downloaded" ? "Saved to your downloads. Times and rinks are left out of it." : "";
}
