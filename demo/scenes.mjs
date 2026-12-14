// The scenes of the demo video, in order. Each opens a page of the real app and taps through it as a skater would.
// Every rink time, name and number on screen is made up (tools/demo.mjs and the made-up demo pages in tools/demo/).

const role = (page, r, name, exact = false) => page.getByRole(r, { name, exact }).first();
/* A button by the words on it. */
const btn = (page, text, n = 0) => page.locator("button", { hasText: text }).nth(n);

export const SCENES = [
  {
    name: "firstday",
    path: "/first-day",
    async run(page, h) {
      await h.wait(900);
      await h.tap(role(page, "button", "Freestyle"), { after: 350 });
      await h.tap(page.getByRole("button", { name: "Public skate" }).nth(1), { after: 350 });
      await h.tap(page.getByRole("button", { name: "Freestyle" }).nth(2), { after: 500 });
      await h.tap("#fd-next", { after: 900 });
      await h.tap(btn(page, "About 5 h"), { after: 600 });
      await h.tap(btn(page, "Next: tonight"), { after: 900 });
      await h.tap(btn(page, "Waltz jump"), { after: 300 });
      await h.tap(btn(page, "One-foot upright spin"), { after: 300 });
      await h.tap(btn(page, "Mazurka"), { after: 600 });
      await h.tap("#fd-next", { after: 1200 });
      /* Home opens with the week sheet, as it does on the first visit of a new week. */
      await h.wait(4200);
      await h.tap(btn(page, "Done"), { after: 900 });
    },
  },
  {
    name: "home",
    path: "/home",
    async run(page, h) {
      await h.wait(900);
      await h.scroll(380, 1200);
      await h.scroll(-380, 900);
    },
  },
  {
    name: "ice",
    path: "/",
    async run(page, h) {
      /* The page's own note that these times are made up is said once, for the whole video, by the video itself. */
      await h.css("p.banner{display:none!important}");
      await h.wait(900);
      await h.tap(role(page, "button", "All ice"), { after: 900 });
      await h.scroll(450, 1200);
      await h.tap(role(page, "button", "My ice"), { after: 1200 });
    },
  },
  {
    name: "warmup",
    path: "/warmup",
    async run(page, h) {
      await h.wait(600);
      await h.tap(role(page, "button", "Start Quick warm-up"), { after: 3500 });
      await h.dump();
    },
  },
  {
    name: "session",
    path: "/home",
    async before(page) {
      /* An evening session: the phone's clock is set to 6:30 pm and moved on an hour while the skater is on the ice. */
      const d = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
      await page.clock.install({ time: new Date(`${d}T18:30:00-08:00`) });
      await page.reload({ waitUntil: "networkidle" });
    },
    async run(page, h) {
      await h.ready();
      await h.wait(600);
      await h.tap(btn(page, "New ice session"), { after: 1200 });
      await page.clock.fastForward("01:02:00");
      await h.wait(900);
      await h.tap(btn(page, "End session"), { after: 1200 });
      const sheet = page.locator("dialog[open]").last();
      for (let k = 0; k < 3; k++) await h.tap(sheet.getByRole("button", { name: "One more landed waltz jump" }), { after: 350 });
      await h.tap(sheet.getByRole("radio", { name: "4 stars: Solid" }).first(), { after: 400 });
      await h.tap(sheet.getByRole("radio", { name: "5 stars: Consistent" }).nth(1), { after: 500 });
      await h.tap(sheet.getByRole("button", { name: "Save", exact: true }), { after: 3800 });
      await h.dump();
    },
  },
  {
    name: "sessions",
    path: "/sessions",
    async run(page, h) {
      await h.wait(900);
      await h.scroll(500, 1300);
      await h.tap(btn(page, "Year"), { after: 1200 });
    },
  },
  {
    name: "jumplab",
    path: "/jumplab",
    async run(page, h) {
      await h.wait(800);
      await h.scrollTo(btn(page, "Milestone card"));
      await h.tap(btn(page, "Milestone card"), { after: 3500 });
      await h.dump();
    },
  },
  {
    name: "cards",
    path: "/__demo/skater",
    async run(page, h) {
      await h.wait(7500);
    },
  },
  {
    name: "programs",
    path: "/programs",
    async run(page, h) {
      await h.wait(600);
      await h.tap(btn(page, "Free skate"), { after: 300 });
      await h.type("#new-name", "Snow Waltz");
      await h.tap(btn(page, "Start drawing"), { after: 1000 });
      await h.tap(btn(page, "Draw path"), { after: 500 });
      const rink = await page.locator("svg[aria-label^='The rink']").first().boundingBox();
      const P = (u, v) => [rink.x + u * rink.width, rink.y + v * rink.height];
      /* A serpentine from one end of the rink to the other and a big curve back, as a skater might draw a free skate. */
      const pts = [];
      for (let k = 0; k <= 70; k++) {
        const u = k / 70;
        pts.push(P(0.12 + 0.76 * u, 0.5 + 0.3 * Math.sin(u * Math.PI * 3)));
      }
      for (let k = 1; k <= 40; k++) {
        const a = (k / 40) * Math.PI;
        pts.push(P(0.5 + 0.38 * Math.cos(a), 0.5 + 0.36 * Math.sin(a) * -1 + 0.0));
      }
      await h.drag(pts, { stepMs: 16 });
      await h.wait(700);
      for (const [name, u, v] of [["Waltz jump", 0.3, 0.25], ["Toe loop", 0.62, 0.72], ["Salchow", 0.82, 0.3]]) {
        await h.tap(btn(page, "Add element"), { after: 700 });
        await h.tap(page.locator("button", { hasText: name }).first(), { after: 600 });
        await h.dump();
        const [x, y] = P(u, v);
        await h.tapAt(x, y, { after: 700 });
      }
      await h.dump();
    },
  },
  {
    name: "music",
    path: "/music",
    async run(page, h) {
      await h.wait(700);
      /* A made-up tune (record.mjs makes it with ffmpeg), chosen as the program's music. */
      await page.getByLabel("Choose file for Snow Waltz").setInputFiles(new URL("./.work/snow-waltz.wav", import.meta.url).pathname);
      await h.wait(2200);
      await h.tap(btn(page, "5 s"), { after: 400 });
      await h.tap(btn(page, "Start run-through"), { after: 7500 });
      await h.dump();
    },
  },
  {
    name: "journal",
    path: "/journal",
    async run(page, h) {
      await h.wait(700);
      await h.tap(page.getByRole("link", { name: /Snow Waltz/ }), { after: 1000 });
      await h.tap(btn(page, "Great"), { after: 500 });
      await h.tap(page.locator("button", { hasText: /^Good$/ }).nth(1), { after: 350 });
      await h.tap(page.locator("button", { hasText: /^Good$/ }).nth(2), { after: 350 });
      await h.tap(page.locator("button", { hasText: /^Shaky$/ }).nth(2), { after: 600 });
      await h.tap(btn(page, "Next: write about it"), { after: 900 });
      await h.dump();
      await h.type(page.locator("textarea").first(), "Landed the Salchow in the run-through! Keep the spin centred.", { after: 900 });
    },
  },
  {
    name: "skates",
    path: "/skates",
    async run(page, h) {
      await h.wait(1200);
      await h.scroll(520, 1500);
      await h.tap("#add-time", { after: 1200 });
      await h.dump();
    },
  },
  {
    name: "shops",
    path: "/shops",
    async run(page, h) {
      await h.wait(900);
      await h.tap(btn(page, "Sharpening"), { after: 900 });
      await h.tap(btn(page, "All"), { after: 1200 });
    },
  },
  {
    name: "map",
    path: "/__demo/map",
    async run(page, h) {
      await h.wait(1200);
      await h.tap("#as-list", { after: 1600 });
      await h.tap("#as-map", { after: 1000 });
    },
  },
  {
    name: "looks",
    path: "/home",
    async run(page, h) {
      /* The same switch the Look picker makes: the page's theme, kept on the phone. */
      for (const look of ["nightice", "sunrise", "pixel", "evergreen", "candy", "neon", "snowglobe", "aurora"]) {
        await page.evaluate((look) => {
          localStorage.setItem("skatelodge.look.v1", look);
          document.documentElement.setAttribute("data-theme", look);
        }, look);
        await h.wait(1000);
      }
    },
  },
];
