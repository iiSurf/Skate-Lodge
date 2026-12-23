/* Photos and club logos on the page. A picture chosen here is drawn again, small, before it leaves the phone, so its place,
   time and phone never go with it; the server makes its own clean copy too (server/picture.js). One shown here comes
   through our own server as a plain JPEG and is only ever a picture on the page. */

/* A picture file as a small JPEG, in base64: at most `side` along its longest edge, or on a white square. */
export async function shrink(file, { side = 1280, square = false, most = 420000 } = {}) {
  if (!file || !/^image\//.test(file.type) || file.size > 40e6) throw new Error("not a picture");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error("not a picture");
    const c = document.createElement("canvas"), ctx = c.getContext("2d");
    for (const [scale, quality] of [[1, 0.82], [1, 0.65], [0.7, 0.65], [0.5, 0.6]]) {
      const k = Math.min(1, (side * scale) / Math.max(w, h)), dw = Math.max(1, Math.round(w * k)), dh = Math.max(1, Math.round(h * k));
      c.width = square ? side : dw;
      c.height = square ? side : dh;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      if (square) {
        const fit = side / Math.max(w, h);
        ctx.drawImage(img, (side - w * fit) / 2, (side - h * fit) / 2, w * fit, h * fit);
      } else ctx.drawImage(img, 0, 0, dw, dh);
      const blob = await new Promise((done) => c.toBlob(done, "image/jpeg", quality));
      if (blob && blob.type === "image/jpeg" && blob.size <= most) return base64(new Uint8Array(await blob.arrayBuffer()));
    }
    throw new Error("too big");
  } finally {
    URL.revokeObjectURL(url);
  }
}
function base64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
export const pictureUrl = (b64) => URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/jpeg" }));

/* A club's logo, or its short name in a navy square until there is one. get() fetches the picture once for each club and
   the time its logo was set. */
const logos = new Map();
export function logoOf(sign, key, get, cls = "") {
  const box = document.createElement("span");
  box.className = `cl-logo ${cls}`.trim();
  box.setAttribute("aria-hidden", "true");
  box.textContent = shortSign(sign?.name);
  if (sign?.logo) {
    const k = `${key} ${sign.logo}`;
    if (!logos.has(k)) logos.set(k, Promise.resolve(get()).then((r) => (r?.ok && r.jpeg ? pictureUrl(r.jpeg) : null)).catch(() => null).then((u) => (u || logos.delete(k), u)));
    logos.get(k).then((u) => {
      if (!u) return;
      const i = new Image();
      i.alt = "";
      i.src = u;
      box.replaceChildren(i);
    });
  }
  return box;
}
/* "MCSC" as it is; "Moss Creek Skating Club" as MCSC. */
export function shortSign(name) {
  const n = String(name || "").trim();
  return n.length <= 5 ? n : n.split(/[\s-]+/).filter(Boolean).slice(0, 4).map((w) => w[0].toUpperCase()).join("");
}
