/* Reading a chosen music file on this device: its length, then its shape (200 numbers). The length comes first, from the
   file's own header: reading the whole of a long file takes about 1 GB of memory, which can close the page (sweep 3,
   2026-12-23). */

import * as P from "../program/plan.js";
import { lengthOf } from "./store.js";

const NOT_MUSIC = "This device couldn't read that file as music. Try an MP3, M4A or WAV.";
/* When the browser can't say how long a file is, one up to this size is read anyway: 10 minutes of a good MP3. Safari can
   read some files (raw .aac, a .caf with no type) that it won't open as a song (the separate review, 2026-12-23). */
const UNKNOWN_MAX = 20e6;

/* { problem } in plain words, or { sec, peaks }, with peaks null when only the length could be read. */
export async function readMusic(file) {
  let sec = await lengthOf(file);
  if (sec === 0 && file.size > UNKNOWN_MAX) return { problem: NOT_MUSIC };
  if (sec === null && file.size > UNKNOWN_MAX) return { problem: "This device couldn't tell how long that file is. Try a smaller one." };
  const tooLong = () => sec > P.LIMITS.lengthMax + 1 && { problem: `That music is ${P.fmtTime(Math.round(sec))} long, and a program's music is ${P.LIMITS.lengthMax / 60} minutes at most. Choose a shorter file.` };
  if (tooLong()) return tooLong();
  let peaks = null, ctx = null;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    sec = buf.duration;
    peaks = P.peaksOf(buf.getChannelData(0));
  } catch {
    /* the length alone will do, if there is one */
  } finally {
    /* Browsers allow a page only a few of these at once, so it's closed after a file that couldn't be read too. */
    ctx?.close?.()?.catch?.(() => {});
  }
  if (tooLong()) return tooLong(); // its length was only known once it was read
  return sec ? { sec, peaks } : { problem: NOT_MUSIC };
}
