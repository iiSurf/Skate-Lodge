/* The skill card (the owner approved the drawing, 2026-12-01, design/skill-card.html): /skill#id=<skill>. The skater
   does the skill with play/pause, a slider and slow motion; drag to turn the camera; the edge in use glows on the blade
   and is named. The path from above moves with it; drills are ticked on this phone. Every card is open to every skater (the
   owner, 2026-12-23) and says so when no coach has checked it. Coach videos play on the card, beside the skater in a wide
   window. /skill alone lists every card. Text goes on the page as text only. */

import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { quick } from "./skill/quick.js";
import { skater, pose } from "./skill/skater.js";
import { loadModel, softSkater, poseSoft } from "./skill/soft.js";
import { looksReady } from "./skill/looks.js";
import { myOutfit, localWorn } from "./skill/outfit.js";
import { poseOf, poseOn } from "./skill/poses.js";
import { CARDS, cardFromHash } from "./skill/cards.js";
import { matesOn, mateOutfit, middle, roomFor } from "./skill/mates.js";
import { gameCall, autoSync, syncSoon } from "./account/auto.js";
import { shownToMe, whenShown, secondsOf, thumb } from "./coachclip/shown.js";
import { loadVideos, videosFor, videoButtons, videoFrame, videoLink } from "./videos.js";
import { loadSkills } from "./practice/skills.js";
import { levelPicker } from "./practice/picker.js";
import { nameOf, skillPic } from "./home/tiles.js";
import { playIcon } from "./frame/icons.js";
import { readFirstDay, DEFAULT_LEVEL } from "./firstday/model.js";
import { cardHref } from "./skill/link.js";
import { skillFacts, halves } from "./skill/facts.js";
import { yourPictures } from "./skill/pictures.js";
import { stillOf } from "./skill/scenes.js";
import { jumpForSkill } from "./celebrate/stamps.js";
import { cleanLog } from "./practice/log.js";
import { stamp } from "./account/stamps.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

let card = null, id = null;
// The skater's own colours (My skater on the profile): this phone's copy at once, the account's once it answers.
let outfit = localWorn();

/* The skater's shapes (skill/soft.js; on every card since 2026-12-22). null: they couldn't be had, so the plain skater in
   skill/skater.js is drawn. */
let model = null;
const makeSkater = (opts, wears = outfit) => (model ? softSkater(model, wears, opts) : skater(wears, opts));
const put = (p, q) => (p.soft ? poseSoft(p, q) : pose(p, q));

/* ---------- the coaches' videos ---------- */

/* Nothing from YouTube is on the page until one is picked. Beside Practice's list the player isn't allowed, so a tap opens
   this skill's own page there. */
async function videos() {
  const mine = id, all = await loadVideos(), list = videosFor(all, mine);
  if (mine !== id) return;
  $("p-video").hidden = false;
  $("videos-count").textContent = list.length ? String(list.length) : "";
  $("videos-list").replaceChildren();
  $("videos-note").textContent = !all ? "The coach videos couldn't be loaded. Check your connection and open this card again."
    : !list.length ? "No coach video for this skill yet." : "Made by these coaches, not by Skate Lodge. Your own coach comes first.";
  if (list.length) $("videos-list").replaceChildren(videoButtons(list, (v) => {
    if (beside) return void (location.href = `${cardHref(id)}&at=videos`);
    $("video-box").replaceChildren(videoFrame(v), videoLink(v));
    $("video-box").hidden = false;
    $("video-box").scrollIntoView({ block: "nearest" });
  }));
}

/* ---------- their own coach's video, above the others (0066; design/coach-shows.jpg) ---------- */

let duo = null, coachShows = [], opened = 0;
const coachHere = () => ($("p-coach").hidden = !coachShows.length);
const shutCoach = () => {
  opened++;
  duo?.close();
  duo = null;
  $("coach-duo").replaceChildren();
};
/* One line until Watch is tapped: who, when, and how long. */
async function fromCoach() {
  const mine = id;
  coachShows = (await shownToMe()).filter((s) => s.skill === mine);
  if (mine !== id) return;
  coachHere();
  if (!coachShows.length) return;
  coachLine(coachShows[0]);
  if (location.hash.endsWith("&at=videos") && !beside) await openShown(coachShows[0]);
}
function coachLine(show) {
  $("coach-sub").textContent = `${show.coach}, ${whenShown(show.at).replace(/^on /, "")}, ${secondsOf(show.seconds)}`;
  $("coach-face").replaceChildren(thumb(show));
  const dots = $("coach-dots"), watch = $("coach-watch");
  dots.setAttribute("aria-label", `More about ${show.coach}'s video: hide or report it`);
  dots.onclick = () => coachMenu(show, dots);
  watch.textContent = duo ? "Close" : "Watch";
  watch.setAttribute("aria-label", duo ? `Close ${show.coach}'s video` : `Watch ${show.coach}'s video`);
  watch.setAttribute("aria-expanded", String(Boolean(duo)));
  watch.onclick = () => (duo ? (shutCoach(), $("coach-more").replaceChildren(), coachLine(show)) : openShown(show));
}
async function openShown(show) {
  shutCoach();
  const mine = ++opened;
  coachLine(show);
  $("coach-duo").replaceChildren(el("p", "note", "Opening…"));
  $("coach-more").replaceChildren(...coachShows.filter((s) => s !== show).map((s) => {
    const row = el("div", "cs-row"), what = el("span"), b = el("button", "btn btn--plain btn--small", "Watch");
    what.append(el("b", null, s.coach), el("small", null, `${secondsOf(s.seconds)} · ${whenShown(s.at).replace(/^on /, "")}`));
    b.type = "button";
    b.setAttribute("aria-label", `Watch ${s.coach}'s video, shown ${whenShown(s.at)}`);
    b.addEventListener("click", () => openShown(s));
    row.append(thumb(s), what, b);
    return row;
  }));
  const [{ makeDuo, cueChips }, r, { worn }] = await Promise.all([import("./coachclip/duo.js"), gameCall("show_detail", { p_id: show.id }), myOutfit(gameCall)]);
  if (mine !== opened) return; // another was opened, or it was closed, meanwhile
  if (!r?.ok) return $("coach-duo").replaceChildren(el("p", "note", r?.error || !r ? "It couldn't be opened. Check your signal and open this card again." : "This video isn't there any more."));
  duo = makeDuo(show, { moves: r.moves, outfit: worn, whose: `${show.coach}'s video` });
  $("coach-duo").replaceChildren(duo.el, ...(show.cues?.length ? [el("p", "cc-lab", "Watch for"), cueChips(show.cues)] : []),
    el("p", "note", `Only the students ${show.coach} chose can see this video.`));
  coachLine(show);
}
async function coachMenu(show, dots) {
  const { openPersonMenu } = await import("./safety/menu.js");
  const gone = () => {
    coachShows = coachShows.filter((s) => s !== show);
    shutCoach();
    $("coach-more").replaceChildren();
    coachHere();
    if (coachShows.length) coachLine(coachShows[0]);
  };
  let ended = false;
  const end = (words) => ((ended = true), words);
  const report = { label: "Report this video", sub: "Skate Lodge looks at it, and it's off your card.", icon: "flag", run: async () => ((await gameCall("report_show", { p_id: show.id }))?.ok ? end("Thanks for telling us. Skate Lodge will look at it, and it's off your card. Your coach isn't told.") : null) };
  /* Off the card first, or the coach blocked first: it can still be reported right there. */
  const also = { label: "Report the video too", run: report.run };
  openPersonMenu(show.coach, dots, [
    { label: "Hide this video", sub: "It's taken off your card.", icon: "eye", run: async () => ((await gameCall("show_hide", { p_id: show.id }))?.ok ? end("It's off your card.") : null), after: also },
    report,
  ], { also, onDone: (what) => {
    if (what === "block") coachShows = coachShows.filter((s) => s.coach !== show.coach);
    if (ended || what === "block") gone();
  } });
}

/* Under the name: the coach's homework on this skill, or its level. */
async function about() {
  const [game, lists] = await Promise.all([gameCall("my_coaching"), loadSkills().catch(() => null)]);
  const level = lists?.skills.get(id)?.level;
  /* The newest one still to do, or else the newest done. The account gives the last four weeks, newest first. */
  const mine = Array.isArray(game?.homework) ? game.homework.filter((x) => x?.skill === id) : [];
  const h = mine.find((x) => !x.done) || mine[0];
  const day = h && new Date(`${h.week}T12:00:00`);
  const when = h?.done ? ", done" : h && Date.now() - day > 7 * 864e5 ? `, week of ${day.toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : "";
  const goal = h?.target_landed ? `: land ${h.target_landed} of ${h.target_of}` : h?.target_stars ? `: ${h.target_stars} stars` : "";
  const words = [level, h && `homework${h.gone ? "" : ` from ${h.coach}`}${goal}${when}`, card.checked && `checked by ${card.checked.by}`].filter(Boolean).join(" · ");
  if (words) $("sk-sub").textContent = words;
}

/* /skill on its own, or a skill with no card: every card, by level. */
async function every(wanted) {
  $("none").hidden = false;
  $("sk-show").hidden = true;
  $("sk-title").textContent = "Skill cards";
  $("sk-sub").textContent = "";
  document.title = "Skate Lodge: skill cards";
  $("none-h").hidden = !wanted;
  if (wanted) $("none-h").textContent = "There's no card for that skill";
  const [lists, mine] = await Promise.all([loadSkills().catch(() => null), shownToMe()]);
  $("loading").hidden = true; // not before the list is here, or the page's last lines show first and are pushed away
  if (!lists) {
    $("none-p").hidden = false;
    return ($("none-p").textContent = "The skill lists couldn't be loaded. Check your connection and reload.");
  }
  /* A level's skills as pictures, each opening its card. */
  const grid = (box, ids, at = "") => {
    const tiles = ids.map((id, i) => {
      const a = el("a", "sk-one"), s = lists.skills.get(id), p = skillPic(id, i);
      a.href = `${cardHref(id)}${at}`;
      a.setAttribute("aria-label", s.name);
      a.append(p.pic, el("b", null, nameOf(s, id)));
      return { a, ...p };
    });
    box.replaceChildren(...tiles.map((t) => t.a));
    yourPictures(tiles);
  };
  /* What their coaches have shown them comes first. */
  const shown = [...new Set(mine.map((s) => s.skill))].filter((s) => lists.skills.has(s)), from = [];
  if (shown.length) {
    const box = el("div", "sk-grid");
    grid(box, shown, "&at=videos");
    from.push(el("h2", "lk-h", "From your coach"), box);
  }
  const all = el("div", "sk-grid"), at = levelPicker(lists.levels, readFirstDay().level || DEFAULT_LEVEL, (l) => grid(all, l.skillIds));
  grid(all, at.level().skillIds);
  $("levels").replaceChildren(...from, at.box, all);
}

/* ---------- the numbers, and you beside your skater ---------- */

let you = null, youTurn = 0, heads = [];
/* Your sessions, with the one being written. */
function mySessions() {
  try {
    const kept = JSON.parse(localStorage.getItem("skatelodge.practice.v1") || "null"), now = JSON.parse(localStorage.getItem("skatelodge.practice.v1.draft") || "null");
    const all = cleanLog(kept).sessions, draft = now && cleanLog({ schema: 1, sessions: [now] }).sessions[0];
    return draft ? [...all.filter((s) => s.id !== draft.id), draft] : all;
  } catch {
    return [];
  }
}
function numbers() {
  const facts = skillFacts(id, mySessions(), heads);
  $("facts").hidden = !facts.length;
  $("facts").replaceChildren(...facts.map((f) => {
    const box = el("div");
    box.append(el("b", null, f.big), el("small", null, f.small));
    return box;
  }));
}
/* A jump always has its place beside your skater: yours, or a way to film it. Jump Lab measures jumps only. */
async function yours() {
  const mine = id, turn = ++youTurn, jump = jumpForSkill(id);
  you?.close();
  you = null;
  $("sk-you").hidden = !jump;
  $("you-none").hidden = true;
  $("you-canvas").hidden = true;
  fitStage();
  if (globalThis.indexedDB) {
    const all = await import("./jump/history.js").then((m) => m.listJumpHeads()).catch(() => []);
    if (mine !== id || turn !== youTurn) return;
    heads = all;
  }
  numbers();
  if (!jump) return;
  const c = $("you-canvas");
  c.hidden = false;
  const got = globalThis.indexedDB ? await import("./skill/you.js").then((m) => m.openYou(c, mine, CARDS[mine])).catch(() => null) : null;
  if (mine !== id || turn !== youTurn) return got?.close();
  you = got;
  c.hidden = !you;
  $("you-none").hidden = Boolean(you);
  you?.show(now);
}

/* ---------- opening a skill ---------- */

/* beside: next to Practice's list on a computer, where the numbers, the coach and the videos are all it has. */
let beside = false, ready = null;
const dressed = () => (ready ||= Promise.all([myOutfit(gameCall).then((o) => looksReady(o.worn).then(() => o)), loadModel()]).then(([o, m]) => ((outfit = o.worn), (model = m))));

async function start() {
  id = cardFromHash(location.hash);
  if (!id) return every(location.hash.length > 1);
  await open();
  if (location.hash.endsWith("&at=videos")) {
    await Promise.resolve();
    ($("p-coach").hidden ? $("p-video") : $("p-coach")).scrollIntoView?.({ block: "start" });
  }
}
async function open() {
  const mine = id;
  card = CARDS[id];
  $("sk-title").textContent = card.name;
  $("sk-sub").textContent = "";
  $("unchecked").hidden = !!card.checked;
  if (!beside) document.title = `Skate Lodge: ${card.name}`;
  shutCoach();
  $("coach-more").replaceChildren();
  $("p-coach").hidden = true;
  videos();
  fromCoach();
  about();
  await dressed();
  if (mine !== id) return;
  $("loading").hidden = true;
  $("page").hidden = false;
  /* It opens on the moment its picture shows; the first Play starts from the beginning. */
  now = stillOf(id)[0];
  fresh = true;
  stage();
  yours();
  if (beside) return;
  rink();
  mistakes();
  drills();
}
/* Practice, on a computer: the skill picked in the list. */
export async function openBeside(next) {
  beside = true;
  if (!Object.hasOwn(CARDS, next)) return;
  /* Shown again after the log: it may have been sized while hidden, and more was landed. */
  if (next === id) return void (fitStage(), numbers());
  id = next;
  await open();
}

/* ---------- the skater ---------- */

const poseAt = (t) => poseOn(card, t);
const stepAt = (t) => [...card.steps].reverse().find((s) => t >= s[0]);
let now = 0, fresh = false;
let drawFrame = () => {}, fitStage = () => {}, newPath = null, yaw = 0.95, pitch = 0.12, space = { wide: 0, spots: [] };

/* Made once; another skill only changes the path on the ice and the steps. */
function stage() {
  if (!newPath) build();
  newPath();
  /* Seen from the side its picture is (skill/pictures.js), until it's turned by hand. */
  yaw = poseAt(now).q.root.ry - stillOf(id)[1];
  /* A team is seen from higher up, so nobody hides behind anyone. */
  pitch = space.wide > 1.4 ? 0.45 : 0.12;
  fitStage();
  controls();
  drawFrame();
}
function build() {
  const canvas = $("stage");
  const r = quick(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
  r.setPixelRatio(Math.min(2, devicePixelRatio));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  /* Hidden, the canvas has no width of its own: it keeps the size it had, and is sized again when its tab shows. It went
     to 360, and stayed blurry (sweep 3, 2026-12-23). */
  let wide = 0, high = 0;
  const fit = () => {
    const w = canvas.clientWidth || wide || 360, h = canvas.clientHeight || high || Math.round(w * 1.27);
    if (w === wide && h === high) return;
    wide = w;
    high = h;
    r.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  /* The colour behind is the box's own (skill.css). */
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.4));
  const key = new THREE.DirectionalLight(0xfff3e6, 2.0);
  key.position.set(2.5, 4.5, 3.5);
  s.add(key);
  const ice = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.25, transparent: true, opacity: 0.55 }));
  ice.rotation.x = -Math.PI / 2;
  s.add(ice);
  // The path on the ice beside the skater, in the edges' colours. The 3-D path runs along z; the overhead x becomes x.
  // The tracing on the ice, in its own colours: outside blue, inside coral, flat navy, the air dashed, toe picks as dots.
  const COL = { out: 0x2a7fc1, in: 0xc8402f, flat: 0x0e2347, air: 0x51677f, pick: 0x0e2347 };
  const path = new THREE.Object3D();
  s.add(path);
  const p = makeSkater({ edges: true });
  let others = [];
  newPath = () => {
    for (const o of [...path.children]) (o.geometry.dispose(), o.material.dispose(), path.remove(o));
    for (const o of others) s.remove(o.root);
    others = (card.mates || []).map((_, i) => makeSkater({}, mateOutfit(i, outfit)));
    for (const o of others) s.add(o.root);
    space = roomFor(card);
    /* Off the ice: a wooden floor, and no blades. */
    ice.material.color.set(card.floor ? 0xe9d6b8 : 0xf4f9ff);
    p.root.traverse((o) => { if (o.userData.mat === "steel" || o.userData.mat === "blade") o.visible = !card.floor; });
    for (const [kind, pts] of card.path) {
      const m = new THREE.MeshBasicMaterial({ color: COL[kind] });
      if (kind === "pick") {
        for (const [x, z] of pts) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), m); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.004, z); path.add(d); }
        continue;
      }
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0.003, z)));
      if (kind === "air") {
        for (let i = 0; i < 10; i += 2) path.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(curve.getPoint(i / 10), curve.getPoint((i + 1) / 10)), 2, 0.01, 6), m));
      } else path.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(20, pts.length * 3), 0.012, 6), m));
    }
  };
  s.add(p.root);
  const edges = { l: [], r: [] };
  for (const side of ["l", "r"]) p[side + "ft"].traverse((o) => o.userData.edge && edges[side].push(o));
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  // Drag to turn the camera around the skater (left and right, up and down).
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY, yaw, pitch]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    yaw = drag[2] - (e.clientX - drag[0]) * 0.01;
    pitch = Math.max(-0.05, Math.min(1.2, drag[3] + (e.clientY - drag[1]) * 0.006));
    drawFrame();
  });
  canvas.addEventListener("pointerup", () => (drag = null));
  canvas.addEventListener("pointercancel", () => (drag = null));
  drawFrame = () => {
    const { q, x, z } = poseAt(now);
    put(p, q);
    p.root.position.x = x;
    p.root.position.z = z;
    if (card.floor) p.root.position.y -= 0.05; // no blades under the boots
    const st = stepAt(now);
    for (const side of ["l", "r"]) for (const m of edges[side]) m.visible = !!st[3] && st[3].includes(side) && m.userData.edge === st[2];
    // The new skater has a bigger head and hat, and wide arms need room in a narrow picture: a step back for each.
    const d = ((p.soft ? 5 : 4.4) + space.wide * 2.1) * Math.max(0.94, Math.min(1.35, 0.8 / camera.aspect)), cy = (p.soft ? 0.98 : 0.92) + (q.root.y || 0);
    /* The others on the card, and the camera on the middle of them all (skill/mates.js). */
    const all = matesOn(card, now), [mx, mz] = middle({ x, z }, all);
    all.forEach((m, i) => (put(others[i], m.q), others[i].root.position.setX(m.x).setZ(m.z)));
    camera.position.set(mx + Math.sin(yaw) * Math.cos(pitch) * d, cy + Math.sin(pitch) * d, mz + Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(mx, cy, mz);
    r.render(s, camera);
    words(st);
    you?.show(now);
  };
  fit();
  fitStage = () => { fit(); drawFrame(); };
  addEventListener("resize", fitStage);
}

let lastStep = null;
function words(st) {
  $("edge").textContent = st[4] || "";
  $("edge").classList.toggle("is-in", st[2] === "in");
  $("edge").classList.toggle("is-flat", !st[2]);
  // Turns since the take-off (a jump) or since the spin began, in halves.
  $("turns").hidden = true;
  if (card.turns) {
    const from = poseAt(card.turnFrom || 0).q.root.ry;
    const turned = Math.max(0, Math.round(((poseAt(now).q.root.ry - from) / (2 * Math.PI)) * 2) / 2);
    $("turns").hidden = !turned;
    $("turns").textContent = `${halves(turned)} turn${turned === 1 || turned === 0.5 ? "" : "s"}`;
  }
  for (const n of ["slide", "scrub"]) document.getElementById(n)?.style?.setProperty?.("--at", now.toFixed(4));
  if (st !== lastStep) {
    lastStep = st;
    $("cue-h").textContent = st[6] || st[1];
    $("cue").textContent = st[5];
    // A step that only changes the foot or edge has no button of its own: the button of the step it belongs to stays lit
    // (bug hunt, 2026-12-04).
    for (const b of $("steps").children) {
      if (b.dataset.t === String(st[7] ?? st[0])) {
        b.setAttribute("aria-current", "step");
        // A long sequence scrolls its step bar sideways: keep the current step in view without moving the page.
        const bar = $("steps");
        if (bar.scrollWidth > bar.clientWidth) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2;
      } else b.removeAttribute("aria-current");
    }
  }
  dot();
}

/* The buttons are heard once, whichever skill is open. */
let heard = false, halt = () => {};
function controls() {
  $("steps").replaceChildren(...card.steps.filter((st) => st[7] == null).map((st) => {
    const b = el("button", null, st[1]);
    b.type = "button";
    b.dataset.t = String(st[0]);
    b.addEventListener("click", () => goTo(st[0] + 0.001));
    return b;
  }));
  $("scrub").value = String(Math.round(now * 1000));
  lastStep = null;
  halt();
  if (heard) return;
  heard = true;
  const scrub = $("scrub"), play = $("play"), speed = $("speed");
  const SPEEDS = [["1×", 1, "full"], ["½×", 0.5, "half"], ["¼×", 0.25, "quarter"]];
  let sp = 1, playing = false, last = 0;
  /* A screen reader hears the speed in words ("Speed: half"), not "one half times". */
  const showSpeed = () => {
    speed.textContent = SPEEDS[sp][0];
    speed.setAttribute("aria-label", `Speed: ${SPEEDS[sp][2]}`);
  };
  showSpeed();
  speed.addEventListener("click", () => { sp = (sp + 1) % SPEEDS.length; showSpeed(); });
  scrub.addEventListener("input", () => (halt(), go(scrub.value / 1000, true)));
  const stop = () => { playing = false; play.replaceChildren(playIcon()); play.setAttribute("aria-label", "Play"); };
  halt = () => playing && stop();
  play.addEventListener("click", () => {
    if (reduce) {
      // With Reduce Motion, Play steps to the next step instead of moving.
      const next = fresh ? [0] : card.steps.find((st) => st[0] > now + 0.002);
      return go(next ? next[0] + 0.001 : 0);
    }
    if (playing) return stop();
    playing = true;
    play.replaceChildren(playIcon(true));
    play.setAttribute("aria-label", "Pause");
    if (now >= 0.999 || fresh) now = 0;
    fresh = false;
    last = performance.now();
    const tick = (t) => {
      if (!playing) return;
      // The first frame's clock can be a little before the tap: never step back below the start (2026-12-22).
      now = Math.min(1, now + (Math.max(0, t - last) / 2600) * SPEEDS[sp][1]);
      last = t;
      scrub.value = String(Math.round(now * 1000));
      drawFrame();
      if (now >= 1) return stop();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
function go(t, fromSlider) {
  fresh = false;
  now = Math.max(0, Math.min(1, t));
  if (!fromSlider) $("scrub").value = String(Math.round(now * 1000));
  drawFrame();
}
const goTo = (t) => (halt(), go(t));

/* ---------- right and wrong ---------- */

function mistakes() {
  // Many cards have no right-and-wrong pictures: none is shown, and the drills still are (bug hunt, 2026-12-04).
  $("mistakes").replaceChildren(...(card.mistakes || []).map(([title, text, good, bad]) => {
    const box = el("section", "card stack");
    const why = el("div", "sk-why");
    for (const [[label, change, view], cls, mark] of [[good, "sk-ok", "✓"], [bad, "sk-bad", "✕"]]) {
      const f = el("figure", cls);
      const c = el("canvas");
      c.width = 300;
      c.height = 360;
      c.setAttribute("role", "img");
      c.setAttribute("aria-label", label);
      /* The mark says right or wrong in words to a screen reader, which would read "✕" as "multiplication". */
      const cap = el("figcaption");
      const m = el("span", null, `${mark} `);
      m.setAttribute("aria-hidden", "true");
      cap.append(m, el("span", "sr", cls === "sk-ok" ? "Right: " : "Wrong: "), label);
      f.append(c, cap);
      why.append(f);
      still(c, change, view);
    }
    box.append(el("h2", null, title), why, el("p", "note", text));
    return box;
  }));
}
function still(c, change, view) {
  const r = quick(new THREE.WebGLRenderer({ canvas: c, antialias: true }));
  const s = new THREE.Scene();
  s.background = new THREE.Color(0xffffff);
  s.add(new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 4, 3);
  s.add(key);
  const ice = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshStandardMaterial({ color: 0xeaf4fb }));
  ice.rotation.x = -Math.PI / 2;
  s.add(ice);
  const p = makeSkater();
  const q = poseOf(change);
  put(p, { ...q, root: { y: (q.root || {}).y || 0, ry: 0 } });
  s.add(p.root);
  const cam = new THREE.PerspectiveCamera(30, c.width / c.height, 0.05, 50);
  // From the side by default; "back" from a little behind; "front" face on, for pictures about the arms.
  const back = view === "back";
  if (view === "front") cam.position.set(0.5, 1.15, 4.6);
  else cam.position.set(4.6, back ? 1.05 : 1.15, back ? -0.6 : 0.4);
  cam.lookAt(0, back ? 0.85 : 1.0, 0);
  r.render(s, cam);
}

/* ---------- from above ---------- */

let rinkReady = null;
function rink() {
  $("p-ice").hidden = Boolean(card.floor);
  if (card.floor) return;
  const c = $("rink"), x = c.getContext("2d"), w = c.width, h = c.height;
  // Fit the whole tracing (at least 5 m each way) on the page, the skater travelling up the page.
  const pts = card.path.flatMap(([, p]) => p).concat(card.labels.map(([, a, b]) => [a, b]), space.spots);
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const span = Math.max(5, Math.max(...xs) - Math.min(...xs) + 2.4, Math.max(...zs) - Math.min(...zs) + 1.2);
  const k = Math.min(w, h) / span;
  // Seen from above with the skater travelling up the page, +x (the skater's left, as in the 3-D skater) is on the
  // left of the page. It was drawn on the right, a mirror image (bug hunt, 2026-12-04).
  const P = (a, b) => [w / 2 - (a - cx) * k, h / 2 - (b - cz) * k];
  const COL = { out: "#2a7fc1", in: "#c8402f", flat: "#0e2347", air: "#51677f", pick: "#0e2347" };
  rinkReady = () => {
    x.fillStyle = "#eef5fb";
    x.fillRect(0, 0, w, h);
    x.strokeStyle = "#c9d8e4";
    x.lineWidth = 3;
    x.beginPath();
    x.roundRect(14, 14, w - 28, h - 28, 90);
    x.stroke();
    x.lineCap = "round";
    x.lineJoin = "round";
    for (const [kind, p] of card.path) {
      x.fillStyle = x.strokeStyle = COL[kind];
      if (kind === "pick") {
        for (const [a, b] of p) { const [u, v] = P(a, b); x.beginPath(); x.arc(u, v, 10, 0, Math.PI * 2); x.fill(); }
        continue;
      }
      x.setLineDash(kind === "air" ? [14, 12] : []);
      x.lineWidth = 8;
      x.beginPath();
      const curve = new THREE.CatmullRomCurve3(p.map(([a, b]) => new THREE.Vector3(a, b, 0)));
      curve.getPoints(Math.max(30, p.length * 2)).forEach((q, i) => { const [u, v] = P(q.x, q.y); i ? x.lineTo(u, v) : x.moveTo(u, v); });
      x.stroke();
    }
    x.setLineDash([]);
    x.font = "800 22px system-ui, sans-serif";
    x.fillStyle = "#0e2347";
    // Each label ends at its point, so it sits on the same side of the tracing as before the drawing was turned the
    // right way round (bug hunt, 2026-12-04).
    for (const [t, a, b] of card.labels) { const [u, v] = P(a, b), tw = x.measureText(t).width; x.fillText(t, Math.max(20, Math.min(u - tw, w - 20 - tw)), v); }
    // The others, then the dot: where the skater is now.
    x.fillStyle = "#8fa3c4";
    for (const m of matesOn(card, now)) { const [u, v] = P(m.x, m.z); x.beginPath(); x.arc(u, v, 11, 0, Math.PI * 2); x.fill(); }
    const at = poseAt(now);
    const [u, v] = P(at.x, at.z);
    x.fillStyle = "#f4c04e";
    x.strokeStyle = "#0e2347";
    x.lineWidth = 4;
    x.beginPath();
    x.arc(u, v, 14, 0, Math.PI * 2);
    x.fill();
    x.stroke();
  };
  rinkReady();
}
function dot() {
  rinkReady?.();
}

/* ---------- drills, ticked on this phone ---------- */

function drills() {
  const KEY = `skatelodge.drills.v1.${id}`;
  let done = [], kept = true;
  const read = () => {
    let v = [];
    try {
      v = JSON.parse(localStorage.getItem(KEY) || "[]");
    } catch {}
    /* Only the drill numbers this card has: anything else kept under the key ({}, null, 5) stopped the card from opening
       (sweep, 2026-12-13). */
    done = Array.isArray(v) ? v.filter((x) => Number.isInteger(x) && x >= 0 && x < card.drills.length) : [];
  };
  read();
  $("drills").replaceChildren(...card.drills.map(([title, sub, where], i) => {
    const row = el("label", "sk-drill");
    const box = el("input");
    box.type = "checkbox";
    box.checked = done.includes(i);
    box.addEventListener("change", () => {
      if (kept) read(); // one ticked in another tab since stays ticked
      done = box.checked ? [...new Set([...done, i])] : done.filter((x) => x !== i);
      try {
        localStorage.setItem(KEY, JSON.stringify(done));
        kept = true;
        stamp(`drills:${id}`);
        syncSoon();
      } catch {
        kept = false;
      }
    });
    const words = el("span", null, title);
    words.append(el("small", null, sub));
    row.append(box, words, el("span", "sk-where", where === "off" ? "Off ice" : "On ice"));
    return row;
  }));
}

/* On the skill's own page. Practice opens a skill itself (openBeside). */
if (location.pathname !== "/practice") {
  addEventListener("hashchange", () => location.reload());
  start();
  /* Drills ticked on another phone come down (account/records.js), and the list is drawn again. */
  autoSync({ onChanged: () => card?.drills && document.getElementById("drills") && drills() });
}
