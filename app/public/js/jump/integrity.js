/* The body-tracking model is only used if its SHA-256 matches the file Skate Lodge ships (public/vendor/mediapipe-1.2.3/).
   tests/vendor.test.js pins the same hash, so a changed file fails CI as well as being refused on the phone. */

export const MODEL_SHA256 = "4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad";

export async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* Resolves to the bytes as a Uint8Array if they match, and throws if they don't. */
export async function checkedModel(buffer, expected = MODEL_SHA256) {
  if ((await sha256Hex(buffer)) !== expected) throw new Error("The body-tracking model isn't the one Skate Lodge ships, so it wasn't used.");
  return new Uint8Array(buffer);
}
