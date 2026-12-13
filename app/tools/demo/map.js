/* Test-only (tools/demo, served by tools/dev.mjs --clips on this computer, never deployed): the rink map's real drawing code
   (js/map/view.js and layout.js) with made-up rinks and skaters, for looking at it without an account. Every rink, name and
   number is made up. /__demo/map?mode=none|friends|everyone, and &list or &tap to see the list or the tap sheet. It opens on
   friends, as the app ships ("Friends only for now", the owner, 2026-12-12); mode=everyone is a drawing of what is
   switched off, and says so on the page. */
import { STATUSES, placeRinks, peopleByRink, sessionTag } from "/js/map/layout.js";
import { el, avatar, drawRings, drawChips, drawList, personButton } from "/js/map/view.js";

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const mode = ["none", "friends", "everyone"].includes(q.get("mode")) ? q.get("mode") : "friends";
let RINKS = [
  { id: "harbor", name: "Harbor Point", lat: 47.5, lng: -122.3 },
  { id: "cedar", name: "Cedar Hollow", lat: 47.53, lng: -122.36 },
  { id: "tide", name: "Tidewater", lat: 47.58, lng: -122.24 },
  { id: "ridge", name: "Ridgeback", lat: 47.43, lng: -122.2 },
  { id: "fern", name: "Fern Lake", lat: 47.44, lng: -122.42 },
  { id: "juniper", name: "Juniper Ice", lat: 47.9, lng: -122.3 },
  { id: "north", name: "North Shore", lat: 48.0, lng: -122.2 },
  { id: "bay", name: "Bayview", lat: 47.1, lng: -122.5 },
];
const S = [
  { rinkId: "harbor", date: "2026-12-12", start: "18:00", end: "20:45", kind: "freestyle" },
  { rinkId: "cedar", date: "2026-12-12", start: "18:30", end: "21:00", kind: "freestyle" },
  { rinkId: "tide", date: "2026-12-12", start: "18:00", end: "20:30", kind: "public" },
];
const all = [
  { rink: "harbor", username: "glide_otter", colour: "#ffb86b", status: "together" },
  { rink: "harbor", username: "frost_loop", colour: "#5ee0c1", status: "jumps", friend: true },
  { rink: "cedar", username: "pine_spin", colour: "#b49cff", status: "coach", friend: true },
  { rink: "cedar", username: "lutz_lane", colour: "#ff8fa3", status: "spins" },
  { rink: "cedar", username: "mitten_axel", colour: "#8fd0ff", status: "skating" },
  { rink: "tide", username: "snowbird_k", colour: "#c7e86b", status: "skills" },
  { rink: "juniper", username: "toe_pick_t", colour: "#ffd98a", status: "program" },
];
/* &real: the real rinks (public places) from /api/week, with the made-up skaters moved onto them. */
if (q.has("real")) {
  const d = await (await fetch("/api/week")).json();
  const ids = ["harbor", "cedar", "tide", "ridge", "fern", "juniper", "north", "bay"];
  RINKS = d.rinks.filter((r) => Number.isFinite(r.lat)).map((r) => ({ id: r.id, name: r.name, lat: r.lat, lng: r.lng }));
  const centre = RINKS.find((r) => r.id === "kraken") || RINKS[0];
  RINKS = [centre, ...RINKS.filter((r) => r !== centre)];
  const map = new Map(ids.map((id, i) => [id, RINKS[i]?.id]));
  for (const p of all) p.rink = map.get(p.rink) || p.rink;
  for (const x of S) x.rinkId = map.get(x.rinkId) || x.rinkId;
}
const people = mode === "none" ? [] : mode === "friends" ? all.filter((p) => p.friend) : all;
const byRink = peopleByRink(people);
const placed = placeRinks(RINKS, RINKS[0]);
const here = mode === "none" ? null : RINKS[0].id;
const tags = new Map(RINKS.map((r) => [r.id, sessionTag(S, r.id, { date: "2026-12-12", time: "18:40" })]));

$("rm-eyebrow").textContent = mode === "none" ? "Not sharing" : `Sharing with ${mode === "everyone" ? "everyone" : "friends"} · until 8:45 pm`;
if (mode === "everyone") $("rm-msg").textContent = "Demo only: sharing with everyone is switched off in the app for now.";
$("rm-end").hidden = mode === "none";
if (mode === "none") {
  const b = el("button", "rm-big", "Check in");
  b.type = "button";
  const d = el("div");
  d.append(el("p", "rm-ask", "Check in to see who's here"), b);
  $("rm-hero").append(d);
} else {
  const k = el("div", "rm-k");
  const g = el("span", "rm-g");
  g.append(el("small", null, "You're here"), el("b", null, RINKS[0].name));
  k.append(avatar("#ffd98a", 44), g);
  if (mode === "everyone") {
    const n = el("span", "rm-num", String((byRink.get(RINKS[0].id) || []).length + 1));
    n.append(el("small", null, "here"));
    k.append(n);
  } else k.append(el("span", "rm-side", "Shared with 2 friends"));
  $("rm-hero").append(k);
}
$("rm-rings").append(drawRings({ placed, mode, byRink, tags, here, meColour: "#ffd98a", onRink: tap }));
$("rm-chips").append(...drawChips(placed.far, { mode, byRink, onRink: tap }));
$("rm-list").append(...drawList(placed, { mode, byRink, here, onRink: tap }));
const list = q.has("list");
$("rm-list").hidden = !list;
for (const id of ["rm-rings", "rm-far-label", "rm-chips"]) $(id).hidden = list;
$("rm-title").textContent = list ? "Rinks now" : "Rink map";
document.body.classList.toggle("rm-plain", list);
$("rm-hero").hidden = list && mode !== "none";
$("as-map").setAttribute("aria-pressed", String(!list));
$("as-list").setAttribute("aria-pressed", String(list));

function tap(id, name) {
  const ppl = byRink.get(id) || [];
  const dialog = el("dialog", "bell-sheet rm-sheet");
  const sheet = el("div", "bell-in rm-sheet-in");
  const row = el("div", "rm-people");
  const chosen = el("div", "rm-chosen");
  const pick = (p, b) => {
    for (const x of row.querySelectorAll(".rm-person")) x.setAttribute("aria-pressed", String(x === b));
    const who = el("div", "rm-who");
    who.append(avatar(p.colour, 40), el("b", null, p.username), el("span", "note", STATUSES.find(([v]) => v === p.status)[1]));
    const two = el("div", "rm-two");
    two.append(el("button", "rm-ghost", "Block"), el("button", "rm-ghost rm-ghost--red", "Report"));
    chosen.replaceChildren(who, two);
  };
  row.append(...ppl.map((p) => personButton(p, pick)));
  sheet.append(el("div", "bell-grab"), el("h2", "sf-title", `${name} · ${ppl.length} here`), row, chosen, el("button", "btn btn--plain sf-wide", "Done"));
  dialog.append(sheet);
  document.body.append(dialog);
  dialog.showModal();
  if (ppl.length) pick(ppl[1] || ppl[0], row.querySelectorAll(".rm-person")[ppl[1] ? 1 : 0]);
}
if (q.has("tap")) tap("cedar", "Cedar Hollow");
