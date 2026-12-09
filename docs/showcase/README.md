# Showcase capture notes

All screenshots and the animated gameplay replay in the main README were captured from the supplied `dist/index.html` in headless Chromium at a 430 × 900 viewport. The renderer selected Canvas2D compatibility mode; WebGL2 was unavailable even with the software-rendering flags. No gameplay source was altered for capture. For the GIF, the browser's animation callback was stepped deterministically and the four recorded level-1 tap actions were applied at their verified ticks. The resulting score was 31, with three stars. The GIF is downsampled and palette-quantized for GitHub.

The cover combines the supplied underwater texture with a real Water Lab screenshot; the player journey, object studies, and architecture graphic are editorial compositions, not additional gameplay features. The object illustration strip uses the six supplied WebP tool art files. All gameplay screenshots are compatibility mode and are not evidence of WebGL2 visual quality or mobile performance.

`capture.json` records the fresh browser capture environment. Engine checks were independently re-run (`npm run test:revision2`) and passed 11 levels, 33 stars, 44 replay runs. See the root `TEST_REPORT.md` for the supplied verification report and limitations.

Design direction: game-first presentation, real gameplay proof, and a clear engine architecture. All showcase assets are sourced from the supplied project or captured from its runnable build.

Run `npm run build:offline` before opening `dist/index.html` to include the current capture hook. For repeatable gameplay captures, the standalone client exposes `window.__ripple.playReplay(levelIndex, actions)`. It starts an unlocked level and applies `{ tick, k, x, z }` input records from the verified files in `scripts/solutions/` on the simulation's fixed-step clock. Level indexes are zero-based; level 1-2 is index `1` and demonstrates the merge mechanic.

To assemble a vertical promo from two real gameplay recordings, run `npm run promo:assemble -- <level-1.mp4> <level-2.mp4> <output.mp4>`. The script trims the captures to the key interactions, adds Vietnamese captions and an original procedural music bed, and exports a 1080 × 1920 H.264 video. FFmpeg must be installed and available on `PATH` (or supplied through `FFMPEG_PATH`).

