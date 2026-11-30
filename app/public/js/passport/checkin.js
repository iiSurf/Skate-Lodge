/* Check-in: which rink you're at, worked out on this phone (the check-in rule, ROADMAP.md Decided, and LOG.md
   2026-11-29). Location is asked only when the skater taps, once, and the reading never leaves the phone: the only thing
   sent is the rink's id, to the database's check_in. */

/* Within reach of a rink: 250 m from its building, allowing for the phone's own uncertainty up to 100 m more.
   A reading rougher than 500 m is too rough to say. */
export const REACH_M = 250, SLACK_M = 100, ROUGH_M = 500;

const PLACES = "skatelodge.rinkPlaces.v1";

export function metresBetween(a, b) {
  const rad = (d) => (d * Math.PI) / 180, R = 6371000;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* Which rink on the list you're at, from one reading { latitude, longitude, accuracy }.
   { ok: true, rink, metres } or { ok: false, why: "no-fix" | "rough" | "no-rinks" | "far", nearest?, metres?, accuracy? } */
export function rinkHere(rinks, reading) {
  const lat = Number(reading?.latitude), lng = Number(reading?.longitude), acc = Number(reading?.accuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ok: false, why: "no-fix" };
  if (!Number.isFinite(acc) || acc > ROUGH_M) return { ok: false, why: "rough", accuracy: Number.isFinite(acc) ? Math.round(acc) : null };
  const placed = (rinks || []).filter((r) => Number.isFinite(r?.lat) && Number.isFinite(r?.lng));
  if (!placed.length) return { ok: false, why: "no-rinks" };
  let best = null;
  for (const r of placed) {
    const d = metresBetween({ lat, lng }, r);
    if (!best || d < best.d) best = { rink: r, d };
  }
  const metres = Math.round(best.d);
  return best.d <= REACH_M + Math.min(Math.max(acc, 0), SLACK_M) ? { ok: true, rink: best.rink, metres } : { ok: false, why: "far", nearest: best.rink, metres };
}

/* "4.2 miles" or "300 feet", for the nearest rink when you're not at one. */
export function howFar(metres) {
  const miles = metres / 1609.344;
  return miles < 0.2 ? `${Math.round(metres * 3.28084 / 50) * 50} feet` : `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} miles`;
}

/* One reading of where the phone is. Only ever called from the skater's tap. Resolves to { latitude, longitude, accuracy };
   rejects with the browser's error (code 1: not allowed, 2: not found, 3: took too long). */
export function whereAmI({ timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(Object.assign(new Error("No location on this device."), { code: 2 }));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      reject,
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    );
  });
}

/* The rinks with where each one is (public places), kept on the phone for when there's no signal. */
export async function rinkPlaces() {
  const keep = (list) => list
    .filter((r) => r && typeof r.id === "string" && typeof r.name === "string" && Number.isFinite(r.lat) && Number.isFinite(r.lng))
    .map((r) => ({ id: r.id.slice(0, 40), name: r.name.slice(0, 80), lat: r.lat, lng: r.lng }));
  try {
    const res = await fetch("/api/week");
    if (res.ok) {
      const list = keep((await res.json()).rinks || []);
      try {
        localStorage.setItem(PLACES, JSON.stringify(list));
      } catch {}
      return list;
    }
  } catch {}
  try {
    return keep(JSON.parse(localStorage.getItem(PLACES) || "[]"));
  } catch {
    return [];
  }
}

/* Tells the database "I'm at this rink": the rink's id and nothing else. */
export async function checkIn(sb, rinkId) {
  const { data, error } = await sb.rpc("check_in", { p_rink: String(rinkId).slice(0, 40) });
  if (error) throw new Error(error.message);
  return data;
}
