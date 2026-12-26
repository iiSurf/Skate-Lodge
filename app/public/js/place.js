/* Picking where something happened: one of the rinks on the rink page, another rink typed by the skater, or not at a rink.
   The list and the last choice are kept on this phone, so it works without a connection. Nothing is sent anywhere. */

const LIST = "skatelodge.rinks.v1", LAST = "skatelodge.lastRink.v1";

const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "null");
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const clean = (s, n) => (typeof s === "string" ? s.replace(/[\u0000-\u001f]/g, "").trim().slice(0, n) : "");

/* A place as stored: { id, name } with limits, or null. */
export function cleanPlace(p) {
  if (!p || typeof p !== "object") return null;
  const name = clean(p.name, 80);
  return name ? { id: clean(p.id, 40) || "other", name } : null;
}

const keptList = () => {
  const l = read(LIST);
  return Array.isArray(l) ? l.map(cleanPlace).filter(Boolean) : [];
};

/* The place used last on this phone. */
export const lastPlace = () => cleanPlace(read(LAST));

/* Asked for once by a page, however many of its parts show the rinks; again if it didn't load. */
let asked = null;
export function rinkList() {
  asked ||= (async () => {
    try {
      const res = await fetch("/api/week");
      if (res.ok) {
        const d = await res.json(), rinks = (d.rinks || []).map((r) => cleanPlace({ id: r.id, name: r.name })).filter(Boolean);
        write(LIST, rinks);
        return rinks;
      }
    } catch {
      /* offline: the kept list */
    }
    asked = null;
    return keptList();
  })();
  return asked;
}

/* Puts the list in the <select> with a place chosen: one of the rinks, "Another rink…" with its name, or "Not at a rink". */
function put(select, other, rinks, place) {
  /* A remembered rink missing from the list (none kept yet) is offered as itself, so it keeps its id. */
  const list = place && place.id !== "other" && !rinks.some((r) => r.id === place.id) ? [...rinks, place] : rinks;
  select.replaceChildren(new Option("Not at a rink", ""), ...list.map((r) => new Option(r.name, r.id)), new Option("Another rink…", "other"));
  if (place && list.some((r) => r.id === place.id)) select.value = place.id;
  else if (place) {
    select.value = "other";
    other.value = place.name;
  } else select.value = "";
}

const current = (select, other) =>
  select.value === "other" ? cleanPlace({ id: "other", name: other.value }) : select.value ? cleanPlace({ id: select.value, name: [...select.options].find((o) => o.value === select.value)?.textContent }) : null;

/* Fills a <select> and the "another rink" text box next to it, and selects the last place used. It fills at once from the
   list kept on this phone, then again when the fresh list comes: before, the box stayed empty until the rink page
   answered, and a session saved on a slow connection had no rink and wiped the one remembered from the check-in (bug
   hunt, 2026-12-04). A choice the skater makes meanwhile is kept. start: the place to begin on, when it isn't simply the
   last one used (Practice, carrying on with a timed session that has its own). */
export async function fillPlaces(select, other, start = lastPlace) {
  let touched = false;
  const sync = () => (other.hidden = select.value !== "other");
  select.addEventListener("change", () => ((touched = true), sync()));
  other.addEventListener?.("input", () => (touched = true));
  put(select, other, keptList(), start());
  sync();
  const rinks = await rinkList();
  put(select, other, rinks, touched ? current(select, other) : start());
  sync();
  return rinks;
}

/* The chosen place, remembered for next time. Before the box is filled at all, it is the place remembered, untouched. */
export function chosenPlace(select, other) {
  if (!select.options || !select.options.length) return cleanPlace(read(LAST));
  const place = current(select, other);
  write(LAST, place);
  return place;
}

/* After a check-in: the practice log's rink is that rink (the log fills itself in, Decided 2026-11-29). */
export function rememberPlace(place) {
  const p = cleanPlace(place);
  if (p) write(LAST, p);
  return p;
}

/* A session's own place in the box, for changing it later (Sessions, Edit): from the list kept on this phone, without
   asking the rink page, and without changing the place remembered for next time. */
export function fillPlacesFor(select, other, place) {
  put(select, other, keptList(), cleanPlace(place));
  const sync = () => (other.hidden = select.value !== "other");
  select.addEventListener("change", sync);
  sync();
}
/* Shows a place in a box already filled by fillPlaces, when the session it belongs to changed elsewhere. */
export function showPlace(select, other, place) {
  put(select, other, keptList(), cleanPlace(place));
  other.hidden = select.value !== "other";
}
export const placeIn = (select, other) => current(select, other);
