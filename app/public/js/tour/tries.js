/* The ten small things to try (design/tour-try.jpg, the owner's yes 2026-12-24), each its own little make-believe page: the
   people, times and rinks in them are made up, and nothing done here reaches the skater's log, their account or anyone
   else. Each gives the words beside it, the words for when it's done, and build(stage, { tell, done }): tell changes the
   words, done ends it. DOM calls only. */

import { el, button, pic, svg, stillNow } from "./bits.js";
import { yourPictures, picturesIn, yourFace } from "../skill/pictures.js";
import { localWorn, SET, nameOf } from "../skill/outfit.js";
import { icon, thing } from "../frame/icons.js";

const head = (text, small) => {
  const h = el("p", "pv-h", text);
  if (small) h.append(el("small", null, small));
  return h;
};
const friend = (letter, color) => {
  const f = el("span", "pv-who", letter);
  f.dataset.b = color;
  return f;
};
const you = () => {
  const f = el("span", "pv-who"), img = pic();
  f.append(img);
  yourFace(img);
  return f;
};
const row = (...parts) => {
  const r = el("div", "pv-row");
  r.append(...parts);
  return r;
};
const words = (b, small) => {
  const w = el("span", "lk-words");
  w.append(el("b", null, b));
  if (small) w.append(el("small", null, small));
  return w;
};
const later = (stage, ms, f) => setTimeout(() => stage.isConnected && f(), ms);

export const TRIES = {
  landed: {
    say: ["Tap Landed", "One more makes five."],
    done: "Five landed!",
    build(stage, { tell, done }) {
      let n = 4;
      const img = pic("pv-skater"), big = el("p", "pv-big"), num = el("b", null, "4"), two = el("div", "pv-two");
      big.setAttribute("role", "status");
      big.append(num, el("span", null, "of 5"));
      two.append(button("Fell", "btn btn--card", () => tell("Falls count too", "Now tap Landed.")), button("Landed", "btn", () => {
        if (n === 5) return;
        num.textContent = String(++n);
        big.classList.add("is-pop");
        later(stage, 700, done);
      }));
      stage.append(head("Waltz jump"), img, big, two);
      yourPictures([{ img, id: "pre-free-skate.waltz-jump" }]);
    },
  },

  star: {
    say: ["Star one", "Pick the ice you'd skate."],
    done: "Starred!",
    build(stage, { tell, done }) {
      const list = el("div", "lk-card pv-list"), note = el("div", "pv-note");
      note.setAttribute("role", "status");
      const times = [["5:30", "5:45", "Public skate"], ["6:45", "7:00", "Freestyle"], ["8:15", "8:30", "Open ice"]];
      const rows = times.map(([at, moved, kind]) => {
        const b = button("", "lk-ln pv-ice", () => {
          if (list.dataset.on) return;
          list.dataset.on = "1";
          b.setAttribute("aria-pressed", "true");
          tell("We'll tell you", "If it moves, you hear about it.");
          later(stage, 900, () => {
            note.append(thing("bell", { small: true, color: "ice" }), words("Your ice moved", `${at} is now ${moved} pm`));
            note.classList.add("is-in");
          });
          later(stage, 3200, done);
        }), t = el("span", "pv-t", at), s = el("span", "pv-star");
        b.setAttribute("aria-pressed", "false");
        b.setAttribute("aria-label", `Star ${at} pm, ${kind}`);
        t.append(el("small", null, " pm"));
        s.append(icon("star"));
        b.append(t, words(kind, "Your rink"), s);
        return b;
      });
      list.append(...rows);
      stage.append(note, head("Tonight"), list);
    },
  },

  takeoff: {
    say: ["Drag the dot", "Stop as the blade leaves the ice."],
    done: "Found it!",
    build(stage, { tell, done }) {
      const AT = [4, 12, 20, 28, 34, 40, 48, 56, 64, 74, 86], RIGHT = [3, 4], film = el("div", "pv-film"), bar = el("input", "pv-range"), marks = el("div", "pv-marks");
      const imgs = AT.map(() => pic("pv-frame"));
      let timer = 0, over = false;
      film.append(...imgs);
      marks.append(...AT.map(() => el("i")));
      Object.assign(bar, { type: "range", min: 0, max: AT.length - 1, step: 1, value: 0 });
      bar.setAttribute("aria-label", "Move through the jump");
      const look = () => {
        const n = Number(bar.value);
        imgs.forEach((x, i) => x.classList.toggle("on", i === n));
        [...marks.children].forEach((x, i) => x.classList.toggle("on", i <= n));
        bar.setAttribute("aria-valuetext", `Moment ${n + 1} of ${AT.length}${RIGHT.includes(n) ? ", the takeoff" : n > RIGHT[1] ? ", in the air or after" : ", still gliding"}`);
        clearTimeout(timer);
        film.classList.toggle("is-right", RIGHT.includes(n));
        if (over) return;
        if (RIGHT.includes(n)) {
          tell("That's the takeoff", "Jump Lab counts from here.");
          timer = later(stage, 1300, () => {
            over = true;
            done();
          });
        } else if (n > RIGHT[1]) tell("A little too far", "Go back until the blade touches.");
        else tell(...TRIES.takeoff.say);
      };
      bar.addEventListener("input", look);
      stage.append(head("Waltz jump"), film, marks, bar);
      look();
      yourPictures(imgs.map((img, i) => ({ img, id: `jump-${String(AT[i]).padStart(2, "0")}` })));
    },
  },

  friend: {
    say: ["Pick a reply", "It sends in one tap."],
    done: "Sent!",
    build(stage, { done }) {
      const chat = el("div", "pv-chat"), said = el("div", "pv-said"), pick = el("div", "pv-chips"), from = el("div", "pv-from");
      chat.setAttribute("role", "log");
      said.append(el("b", null, "mossy_axel"), el("p", null, "Rink at 8?"));
      from.append(friend("M", "mint"), said);
      chat.append(from);
      pick.append(...["On my way", "See you there", "Not tonight"].map((t) => button(t, "btn btn--card", () => {
        if (!pick.isConnected) return;
        pick.remove();
        const row = el("div", "pv-from is-mine"), mine = el("div", "pv-said");
        mine.append(el("b", null, "You"), el("p", null, t));
        row.append(you(), mine);
        chat.append(row);
        later(stage, 900, () => mine.append(el("span", "pv-react", t === "Not tonight" ? "👍" : "🎉")));
        later(stage, 2000, done);
      })));
      stage.append(chat, pick);
    },
  },

  bake: {
    say: ["Pick a time", "Your club sees who's on."],
    done: "You're in!",
    build(stage, { tell, done }) {
      const list = el("div", "lk-card pv-list"), hours = el("div", "lk-card pv-hours"), n = el("b", null, "4"), bar = el("span", "pv-meter"), fill = el("i");
      const spots = [["10 to 11", ["S", "lilac"]], ["11 to 12", null], ["12 to 1", null]].map(([at, taken]) => {
        const slot = el("span", "pv-slot"), r = row(words(at), slot);
        if (taken) slot.append(friend(...taken));
        else slot.append(button("Take it", "btn btn--small", () => {
          if (list.dataset.on) return;
          list.dataset.on = "1";
          slot.replaceChildren(you());
          for (const b of list.querySelectorAll("button")) b.disabled = true;
          n.textContent = "5";
          fill.classList.add("on");
          tell("One more hour", "Hours add up toward the quarter's goal.");
          later(stage, 2400, done);
        }));
        return r;
      });
      list.append(...spots);
      const said = el("p", "pv-count");
      said.setAttribute("role", "status");
      said.append(n, el("span", null, "of 10 hours"));
      bar.append(fill);
      hours.append(said, bar);
      stage.append(head("Bake sale", "Saturday"), list, hours);
    },
  },

  dress: {
    say: ["Pick a jacket", "Everyone sees it on your pond."],
    done: "Looking good!",
    build(stage, { tell, done }) {
      const img = pic("pv-skater pv-skater--big"), colors = el("div", "pv-colors"), ok = button("I like it", "btn", () => done(now));
      const { set: _, ...mine } = localWorn();
      let now = mine;
      const draw = () => picturesIn("try", [{ img, id: "front", outfit: now }]);
      const five = ["#7b4fc8", "#e98fb5", "#2a7fc1", "#1f7a4f", "#c8402f"].filter((c) => SET.includes(c)).map((c) => {
        const b = button("", "pv-color", () => {
          now = { ...mine, jacket: c };
          for (const x of five) x.setAttribute("aria-pressed", String(x === b));
          ok.hidden = false;
          tell("Nice one", "Try another, or keep it.");
          draw();
        });
        b.style.setProperty("--c", c);
        b.setAttribute("aria-label", nameOf("jacket", c));
        b.setAttribute("aria-pressed", "false");
        return b;
      });
      ok.hidden = true;
      colors.append(...five);
      stage.append(img, colors, ok);
      draw();
    },
  },

  session: {
    say: ["Tap Start", "As you step on the ice."],
    done: (n) => `${n} ${n === 1 ? "minute" : "minutes"}!`,
    build(stage, { tell, done }) {
      let n = 0, timer = 0, on = false;
      const img = pic("pv-skater"), clock = el("p", "pv-big"), num = el("b", null, "0"), b = button("Start", "btn", () => {
        if (on) {
          clearInterval(timer);
          return done(Math.max(1, n));
        }
        on = true;
        b.textContent = "End";
        tell("You're skating", "Tap End when you're off the ice.");
        clock.classList.add("is-on");
        timer = setInterval(() => {
          if (!stage.isConnected || n >= 60) return clearInterval(timer);
          num.textContent = String(++n);
        }, 70);
      });
      clock.append(num, el("span", null, "min"));
      stage.append(head("On the ice", "A minute goes by in a blink here"), img, clock, b);
      yourPictures([{ img, id: "tile-2" }]);
    },
  },

  move: {
    say: ["Tap Go", "Five seconds, big slow circles."],
    done: "Warmed up!",
    build(stage, { tell, done }) {
      let left = 5;
      const ring = el("div", "pv-ring"), img = pic("pv-skater"), num = el("b", null, "5"), arc = svg("circle", { class: "pv-arc", cx: 50, cy: 50, r: 46, pathLength: 100 }), b = button("Go", "btn", () => {
        b.hidden = true;
        ring.classList.add("is-on");
        tell("Along with me", "Both arms, all the way round.");
        const tick = () => {
          num.textContent = String(--left);
          if (left) later(stage, 1000, tick);
          else later(stage, 400, done);
        };
        later(stage, 1000, tick);
      });
      ring.append(svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, svg("circle", { class: "pv-track", cx: 50, cy: 50, r: 46 }), arc), img);
      num.className = "pv-left";
      num.setAttribute("role", "timer");
      stage.append(head("Arm circles"), ring, num, b);
      yourPictures([{ img, id: "warm-arm-circles" }]);
    },
  },

  stamp: {
    say: ["Tap the page", "At a real rink, you check in there."],
    done: "Stamped!",
    build(stage, { tell, done }) {
      const page = button("", "pv-page", () => {
        if (page.dataset.on) return;
        page.dataset.on = "1";
        page.setAttribute("aria-label", "Stamped");
        page.append(seal());
        tell("That one's yours", "One stamp for every rink you skate.");
        later(stage, 1900, done);
      });
      page.setAttribute("aria-label", "Stamp this page");
      page.append(el("span", "pv-spot", "Your rink"));
      stage.append(head("Passport"), page);
    },
  },

  here: {
    say: ["Tap I'm here", "Only friends you both said yes to."],
    done: "On the map!",
    build(stage, { tell, done }) {
      const map = el("div", "pv-map"), pin = el("span", "pv-pin"), b = button("I'm here", "btn", () => {
        b.hidden = true;
        pin.append(you());
        pin.classList.add("is-in");
        tell("Friends can see you", "It turns itself off.");
        later(stage, 2400, done);
      });
      const other = el("span", "pv-pin pv-pin--two is-in");
      other.append(friend("L", "rose"));
      map.append(svg("svg", { viewBox: "0 0 300 220", "aria-hidden": "true" },
        svg("rect", { x: 34, y: 40, width: 232, height: 140, rx: 68, class: "pv-ice1" }), svg("path", { d: "M150 40v140", class: "pv-red" }), svg("circle", { cx: 150, cy: 110, r: 24, class: "pv-blue" }), svg("path", { d: "M104 40v140M196 40v140", class: "pv-blue" })), other, pin);
      stage.append(head("Your rink", "larkloop is here"), map, b);
    },
  },
};

/* A round stamp of the lodge's own, for the pretend page. */
function seal() {
  const s = svg("svg", { class: `pv-seal${stillNow() ? "" : " is-new"}`, viewBox: "0 0 200 200", "aria-hidden": "true" });
  const text = (y, size, t) => Object.assign(svg("text", { x: 100, y, "text-anchor": "middle", "font-size": size }), { textContent: t });
  s.append(svg("circle", { cx: 100, cy: 100, r: 92, class: "pv-s1" }), svg("circle", { cx: 100, cy: 100, r: 78, class: "pv-s2" }), svg("path", { d: "M58 104 100 66l42 38M70 96v32h60V96M92 128v-20h16v20", class: "pv-s3" }), text(56, 15, "SKATE LODGE"), text(156, 14, "FIRST VISIT"));
  return s;
}
