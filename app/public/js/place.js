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

export async function rinkList() {
  let rinks = read(LIST) || [];
  try {
    const res = await fetch("/api/week");
    if (res.ok) {
      const d = await res.json();
      rinks = (d.rinks || []).map((r) => cleanPlace({ id: r.id, name: r.name })).filter(Boolean);
      write(LIST, rinks);
    }
  } catch {
    /* offline: the kept list */
  }
  return rinks;
}

/* Fills a <select> and the "another rink" text box next to it, and selects the last place used. */
export async function fillPlaces(select, other) {
  const rinks = await rinkList(), last = cleanPlace(read(LAST));
  select.replaceChildren(new Option("Not at a rink", ""), ...rinks.map((r) => new Option(r.name, r.id)), new Option("Another rink…", "other"));
  if (last && rinks.some((r) => r.id === last.id)) select.value = last.id;
  else if (last) {
    select.value = "other";
    other.value = last.name;
  }
  const sync = () => (other.hidden = select.value !== "other");
  select.addEventListener("change", sync);
  sync();
  return rinks;
}

/* The chosen place, remembered for next time. */
export function chosenPlace(select, other) {
  let place = null;
  if (select.value === "other") place = cleanPlace({ id: "other", name: other.value });
  else if (select.value) place = cleanPlace({ id: select.value, name: select.selectedOptions[0]?.textContent });
  write(LAST, place);
  return place;
}

/* After a check-in: the practice log's rink is that rink (the log fills itself in, Decided 2026-11-29). */
export function rememberPlace(place) {
  const p = cleanPlace(place);
  if (p) write(LAST, p);
  return p;
}
