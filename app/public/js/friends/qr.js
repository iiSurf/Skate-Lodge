/* Friend codes as QR pictures (the owner, 2026-11-30): a code is a link the other phone's own Camera scans. Only our
   own link goes into the picture, and only after both parts are checked: the code against its exact pattern, and the
   address against our own site's. It is drawn onto a canvas with renderTo2dContext(); the library's functions that
   build HTML are never used (a test checks). */

import qrcode from "/vendor/qrcode-generator-2.0.4/qrcode.mjs";
import { friendLink, clubLink } from "./code.js";

export { CODE, friendLink, codeFromHash, clubLink, joinFromHash } from "./code.js";

/* Draws the code onto a canvas, with the white margin QR readers need, sized for a sharp picture on a phone. */
export function drawCode(canvas, code, kind = "friend") {
  const q = qrcode(0, "M");
  q.addData(kind === "club" ? clubLink(code) : friendLink(code), "Byte");
  q.make();
  const cells = q.getModuleCount(), cell = 8, margin = 4 * cell;
  canvas.width = canvas.height = cells * cell + margin * 2;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(margin, margin);
  q.renderTo2dContext(ctx, cell);
  return canvas;
}
