/* The demo video's timeline: 120 seconds exactly. Each part shows one filmed scene (record.mjs) from `from` to `to`
   seconds of its clip, stretched or squeezed to fill `start` to `end` of the video, with its caption beside the phone.
   render.mjs calls setup(frames) once, then draw(t) for every frame. */
"use strict";

const LENGTH = 120;
const PARTS = [
  { scene: "firstday", from: 0.3, to: 10.3, start: 6, end: 13, k: "Start in a minute", t: "Pick your rinks, skates and skills.", b: "Three quick steps, and Home is ready for tonight." },
  { scene: "firstday", from: 11.4, to: 17.4, start: 13, end: 19, k: "Every week", t: "Your week, celebrated.", b: "A lantern for every week you showed up. A light week stays kind too." },
  { scene: "ice", from: 0.2, to: 5.1, start: 19, end: 25, k: "Rink schedules", t: "Every rink's ice, one page.", b: "Twelve rinks around Puget Sound: freestyle, public skate, stick and puck. A ping when your session moves." },
  { scene: "warmup", from: 0.3, to: 5.3, start: 25, end: 30, k: "Warm-up", t: "Step on the ice ready.", b: "A timed warm-up off the ice, one move at a time." },
  { scene: "session", from: 0.3, to: 12.6, start: 30, end: 42, k: "Log your session", t: "Tap in. Skate. Tap out.", b: "It counts your time on the ice. Then tap what you landed, and step into the kiss and cry." },
  { scene: "sessions", from: 0, to: 3.9, start: 42, end: 46, k: "Sessions", t: "Watch your season add up.", b: "Every session and every hour on the ice, week by week." },
  { scene: "jumplab", from: 0, to: 6.5, start: 46, end: 53, k: "Jump Lab", t: "Film a jump. Count its turns.", b: "Your phone tracks the body at 60 frames a second, and a landed jump gets its own card." },
  { scene: "cards", from: 0, to: 8.2, start: 53, end: 60, k: "Skill cards", t: "Learn it step by step.", b: "124 skills, from your very first glide to the Axel, shown by our own 3-D skater." },
  { scene: "programs", from: 0.3, to: 20.0, start: 60, end: 72, k: "Program planner", t: "Draw your program with a finger.", b: "Sketch your path on the rink, then place each jump and spin." },
  { scene: "music", from: 0.3, to: 12.4, start: 72, end: 78, k: "Music room", t: "Run it with your music.", b: "A countdown, then your music from the top. Count every clean run-through." },
  { scene: "journal", from: 0.3, to: 13.4, start: 78, end: 85, k: "Journal", t: "Remember what worked.", b: "Mark how each element went and leave a note for next time. Only you read it." },
  { scene: "skates", from: 0, to: 3.2, start: 85, end: 89, k: "Blade time", t: "Know when to sharpen.", b: "Every session fills your blades, and Skate Lodge tells you when they're due." },
  { scene: "shops", from: 0, to: 3.5, start: 89, end: 93, k: "Skate shops", t: "Sharpening near your rinks.", b: "Shops that sharpen figure skates, sorted by where you skate." },
  { scene: "map", from: 0, to: 4.5, start: 93, end: 99, k: "Rink map", t: "Who's at the rink tonight?", b: "Only friends you approve, only while you share, and it ends by itself." },
  { scene: "looks", from: 0, to: 8.6, start: 99, end: 107, k: "Make it yours", t: "Fifteen looks.", b: "From Night ice to Neon, the whole app changes with you." },
];
const WALL = ["Rink schedules", "Session alerts", "First-day setup", "Warm-ups", "Practice log", "Kiss and cry", "Week sheets", "Season sheets",
  "Jump Lab", "Send a jump to your coach", "124 skill cards", "Program planner", "Music room", "Journal", "Blade time", "Skate shops",
  "Punch cards", "Aches and rest", "Rink passport", "XP and badges", "Clubs", "Coaches", "Friends", "Rink map", "Fifteen looks", "Block and report"];

const $ = (s) => document.querySelector(s);
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const out = (x) => 1 - Math.pow(1 - clamp(x), 3);
let FRAMES = {};

/* The frame of a clip showing at clip time ct: the last one painted at or before it. */
function frameAt(scene, ct) {
  const f = FRAMES[scene];
  let lo = 0, hi = f.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (f[mid].t <= ct) lo = mid; else hi = mid - 1;
  }
  return `/work/scenes/${scene}/${f[lo].file}`;
}
const srcAt = (p, t) => frameAt(p.scene, p.from + ((t - p.start) / (p.end - p.start)) * (p.to - p.from));

function setup(frames) {
  FRAMES = frames;
  $("#wall").replaceChildren(...WALL.map((w) => Object.assign(document.createElement("li"), { textContent: w })));
}

/* Snow: each flake falls and drifts by a rule of t alone. */
const FLAKES = Array.from({ length: 90 }, (_, i) => {
  const r = (n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1) * 1920, y: r(2) * 1080, s: 1 + r(3) * 3.2, v: 18 + r(4) * 40, w: r(5) * 6.28, a: 0.25 + r(6) * 0.55 };
});
function sky(t) {
  const c = $("#sky").getContext("2d");
  c.clearRect(0, 0, 1920, 1080);
  /* two slow aurora bands */
  for (const [k, col, y0] of [[0, "rgba(111,227,211,0.10)", 220], [1, "rgba(155,140,255,0.10)", 330]]) {
    c.beginPath();
    c.moveTo(0, 1080);
    for (let x = 0; x <= 1920; x += 40) c.lineTo(x, y0 + 60 * Math.sin(x / 260 + t * 0.35 + k * 2) + 30 * Math.sin(x / 120 - t * 0.5));
    c.lineTo(1920, 1080);
    c.closePath();
    const g = c.createLinearGradient(0, y0 - 80, 0, y0 + 420);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fill();
  }
  for (const f of FLAKES) {
    const y = (f.y + f.v * t) % 1100 - 10, x = (f.x + 24 * Math.sin(t * 0.6 + f.w) + 1920) % 1920;
    c.beginPath();
    c.arc(x, y, f.s, 0, 6.283);
    c.fillStyle = `rgba(255,255,255,${f.a})`;
    c.fill();
  }
}

function show(el, o, dy = 0, scale = 1) {
  el.style.opacity = String(o);
  el.style.transform = `translateY(${dy}px) scale(${scale})`;
  el.style.visibility = o <= 0.001 ? "hidden" : "visible";
}

/* The caption of part p at video time t: in over 0.6 s, out over the last 0.35 s. Words of the title rise one by one. */
let lastCap = null;
function caption(p, t) {
  const cap = $("#cap");
  if (!p) return show(cap, 0);
  if (lastCap !== p) {
    lastCap = p;
    $("#cap .kicker").textContent = p.k;
    $("#cap .title").replaceChildren(...p.t.split(" ").flatMap((w, i) => [Object.assign(document.createElement("span"), { textContent: w }), document.createTextNode(" ")]));
    $("#cap .body").textContent = p.b;
  }
  const into = t - p.start, left = p.end - t;
  const sameNext = false;
  const fade = sameNext ? 1 : clamp(left / 0.35);
  show(cap, fade);
  show($("#cap .kicker"), out(into / 0.4), 20 * (1 - out(into / 0.4)));
  [...$("#cap .title").children].forEach((s, i) => {
    const k = out((into - 0.1 - i * 0.07) / 0.5);
    s.style.opacity = String(k);
    s.style.transform = `translateY(${40 * (1 - k)}px)`;
  });
  show($("#cap .body"), out((into - 0.45) / 0.6), 16 * (1 - out((into - 0.45) / 0.6)));
}

/* Waits for both screen pictures to be ready before the frame is taken. */
async function setImg(img, src) {
  if (img.getAttribute("src") !== src) {
    img.src = src;
    await img.decode().catch(() => {});
  }
}

async function draw(t) {
  sky(t);
  $("#bar i").style.width = `${(t / LENGTH) * 100}%`;

  /* intro: 0 to 6 s */
  const intro = $("#intro");
  const io = t < 5.2 ? out(t / 0.9) : 1 - ease((t - 5.2) / 0.8);
  show(intro, t < 6 ? io : 0, 0, 0.96 + 0.04 * out(t / 1.2));
  [...intro.children].forEach((c, i) => {
    const k = out((t - 0.15 - i * 0.22) / 0.7);
    c.style.opacity = String(k);
    c.style.transform = `translateY(${30 * (1 - k)}px)`;
  });

  /* the phone and its captions: 6 to 107 s */
  const p = PARTS.find((x) => t >= x.start && t < x.end) || null;
  const phone = $("#phone");
  const pin = out((t - 5.4) / 0.9), pout = 1 - ease((t - 106.4) / 0.6);
  const po = Math.min(pin, pout);
  phone.style.opacity = String(po);
  phone.style.visibility = po <= 0.001 ? "hidden" : "visible";
  phone.style.transform = `translateX(${(1 - pin) * 220 + (1 - pout) * 120}px) translateY(${6 * Math.sin(t * 0.9)}px) rotate(${(1 - pin) * 4}deg)`;
  caption(t >= 6 && t < 107 ? p : null, t);

  if (p) {
    const i = PARTS.indexOf(p), prev = PARTS[i - 1];
    const cross = prev ? clamp((t - p.start) / 0.3) : 1;
    await setImg($("#cur"), srcAt(p, t));
    if (prev && cross < 1) await setImg($("#prev"), srcAt(prev, prev.end - 0.001));
    $("#cur").style.opacity = String(cross);
    $("#prev").style.opacity = cross < 1 ? "1" : "0";
  } else if (t < 6) {
    await setImg($("#cur"), srcAt(PARTS[0], 6));
    $("#cur").style.opacity = "1";
  }

  /* outro: 107 to 120 s */
  const o = $("#outro"), ot = t - 107;
  show(o, ot > 0 ? out(ot / 0.6) : 0);
  if (ot > 0) {
    [...o.querySelectorAll(".big span")].forEach((s, i) => {
      const k = out((ot - 0.2 - i * 0.45) / 0.6);
      s.style.opacity = String(k);
      s.style.transform = `translateY(${40 * (1 - k)}px)`;
    });
    [...o.querySelectorAll("#wall li")].forEach((li, i) => {
      const k = out((ot - 1.8 - i * 0.09) / 0.45);
      li.style.opacity = String(k);
      li.style.transform = `scale(${0.8 + 0.2 * k})`;
    });
    const e = out((ot - 5.6) / 0.8);
    show($("#end"), e, 30 * (1 - e));
  }
  /* the made-up note shows whenever the app does */
  show($("#note"), t >= 6 && t < 107 ? Math.min(out((t - 6) / 0.6), 1 - ease((t - 106.4) / 0.6)) : 0);
}
window.setup = setup;
window.draw = draw;
window.LENGTH = LENGTH;
