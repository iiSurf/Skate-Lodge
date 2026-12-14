# The demo video

`skate-lodge-demo.mp4` is a 120-second highlight reel of Skate Lodge (1920 × 1080, 30 frames a second, exactly 3,600 frames), made by scripts Claude Code wrote and ran.

```bash
cd demo
npm install
npm run video
```

How it is made:

1. **`record.mjs`** starts the app's own local server (`app/tools/dev.mjs`) with no settings, so nothing reaches Supabase or any real account. It fills one iPhone-sized browser (Playwright, 390 × 844) with made-up history, then plays each scene in `scenes.mjs`: real taps on the real pages, caught frame by frame from Chromium's screen stream, with a circle where each finger lands.
2. **`render.mjs`** opens `stage.html` and draws every frame of the video from a timeline in `stage.js`: the filmed screens in a phone, and a caption beside each one saying what is shown. ffmpeg joins the frames and checks the length.

Everything on screen is made up: the rink times (`app/tools/demo.mjs`), the practice history, the program and its music (a tune ffmpeg makes), and the rink map's rinks and friends (`app/tools/demo/map.js`). The Axel in Jump Lab is a stick figure built in code (`jump.mjs`), not a filmed person: no real clip is ever used. The skill card scene (`skater.html`) plays a card's own 3-D skater, because the real card page needs an account.
