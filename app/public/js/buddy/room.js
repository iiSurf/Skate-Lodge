/* The Buddies tab (design/trophies-buddies.jpg, the owner's yes 2026-12-24): your skater on their pond with the buddy who's
   with them, and all 24 blade buddies: yours in color, the ones to come as shadows with how they're earned, and an egg for one
   that's waiting to hatch. A tap on one of yours and they skate with you; another and they rest. The sheet for trails and
   moves is here too. Whose is whose comes from the server (my_extras). DOM calls only. */
import { IDS, NAMES, levelOf, howTo, picOf, EGG_PIC } from "./list.js";
import { TRAILS, trailArt, artOf, drawMine, picture } from "../game/gifts.js";
import { REWARDS } from "../game/rewards.js";
import { el, button } from "../messages/el.js";
import { standOf } from "../skill/lookbook.js";

/* Yours first as they came, then the ones to come by level; one from something you do stands after the levels so far. */
export function inLine(mine, level) {
  const has = new Set(mine.map((b) => b.id)), place = (id) => levelOf(id) || level + 6.5;
  return [...mine.map((b) => b.id).filter((id) => NAMES[id]), ...IDS.filter((id) => !has.has(id)).sort((a, b) => place(a) - place(b))];
}

/* box: the tab. x: my_extras. outfit: what your skater wears. on: { egg(id, button), pick(kind, id), locked(id, button) }. */
export function drawBuddies(box, x, { outfit, egg, pick, locked }) {
  const mine = new Map(x.buddies.map((b) => [b.id, b])), pond = el("section", "bd-pond"), words = el("div"), you = el("span", "bd-you"), img = el("img"), said = el("p", "sr"), h = el("div", "bd-h"), grid = el("ul", "bd-all"), waiting = x.buddies.find((b) => !b.hatched);
  said.setAttribute("role", "status");
  img.alt = "";
  you.append(img);
  you.dataset.stand = standOf(outfit);
  words.append(el("small", null, x.buddy ? "Skating with you" : waiting ? "A new buddy is waiting" : x.buddies.length ? "Skating alone" : "Your first buddy"), el("h2", null, x.buddy ? NAMES[x.buddy] : waiting ? "Tap the egg" : x.buddies.length ? "Pick a buddy" : `Comes at level ${levelOf("penguin")}`));
  pond.append(words, you);
  if (x.buddy) pond.append(picture(picOf(x.buddy), "bd-pet"));
  else if (waiting) pond.append(picture(EGG_PIC, "bd-pet"));
  h.append(el("h2", null, "Your buddies"), el("b", null, `${x.buddies.length} of ${IDS.length}`));
  grid.append(...inLine(x.buddies, x.level).map((id) => {
    const b = mine.get(id), li = el("li"), c = el("button", `bd${b ? (b.hatched ? "" : " is-egg") : " is-no"}`), pic = el("span", "bd-pic"), on = x.buddy === id;
    c.type = "button";
    c.dataset.id = id;
    pic.append(picture(b && !b.hatched ? EGG_PIC : picOf(id)));
    pic.firstChild.loading = "lazy";
    c.append(pic);
    if (!b) {
      c.append(el("small", null, howTo(id)));
      c.setAttribute("aria-label", `${NAMES[id]}: ${howTo(id)}`);
      c.addEventListener("click", () => locked(id, c));
    } else if (!b.hatched) {
      c.append(el("b", null, "New buddy"), el("small", null, "Tap to hatch"));
      c.addEventListener("click", () => egg(id, c));
    } else {
      c.append(el("b", null, NAMES[id]), el("small", null, on ? "With you" : ""));
      c.setAttribute("aria-pressed", String(on));
      c.addEventListener("click", async () => {
        c.disabled = true;
        const ok = await pick("buddy", on ? null : id);
        if (!ok) (c.disabled = false), (said.textContent = "That didn't go through. Try again in a minute.");
      });
    }
    li.append(c);
    return li;
  }));
  box.replaceChildren(pond, h, grid, said);
  import("../skill/pictures.js").then((m) => m.picturesFor([{ img, id: `pond-${you.dataset.stand}` }], outfit)).catch(() => {});
}

/* Trails and moves: all of them in one sheet, yours to pick from and the rest with their level. */
export function openPicks(kind, x, { outfit, pick, opener, again }) {
  const all = REWARDS.filter((r) => r.kind === kind), title = kind === "trail" ? "Ice trails" : "Moves", d = el("dialog", "tr-sheet"), in_ = el("div", "tr-sheet-in"), h = el("h2", null, title), said = el("p", "note"), list = el("ul", "tr-picks"), mine = [];
  d.setAttribute("aria-label", title);
  said.setAttribute("role", "status");
  h.tabIndex = -1;
  list.append(...all.map((r) => {
    const li = el("li"), has = r.level <= x.level || x[`${kind}s`].includes(r.value), b = el("button", `bd${has ? "" : " is-no"}`), pic = el("span", "bd-pic"), name = kind === "trail" ? TRAILS[r.value][0] : r.name.replace(/^Move: /, "");
    b.type = "button";
    b.dataset.id = r.value;
    b.disabled = !has;
    pic.append(kind === "trail" ? trailArt(r.value) : artOf(r, outfit, mine));
    b.append(pic, el("b", null, name), el("small", null, has ? "" : `Level ${r.level}`));
    b.addEventListener("click", async () => {
      const want = x[kind] === r.value ? null : r.value;
      if (!(await pick(kind, want))) return (said.textContent = "That didn't go through. Try again in a minute.");
      x[kind] = want;
      said.textContent = want ? `${name}, on Home.` : "Put away.";
      mark();
    });
    li.append(b);
    return li;
  }));
  const mark = () => {
    for (const b of list.querySelectorAll("button:not([disabled])")) {
      const on = x[kind] === b.dataset.id;
      b.setAttribute("aria-pressed", String(on));
      b.lastChild.textContent = on ? "Picked" : "";
    }
  };
  mark();
  in_.append(h, el("p", null, kind === "trail" ? "The line your blades leave on Home." : "Your skater does the one you pick on Home."), list, said, button("Done", "btn", () => d.close()));
  d.append(in_);
  d.addEventListener("click", (e) => e.target === d && d.close());
  d.addEventListener("close", () => {
    d.remove();
    /* Picking one draws the tile again, so the focus goes to the new one. */
    (opener?.isConnected ? opener : again && document.querySelector(`#got [data-kind="${again}"]`))?.focus({ preventScroll: true });
  });
  document.body.append(d);
  d.showModal();
  h.focus();
  drawMine(mine);
}
