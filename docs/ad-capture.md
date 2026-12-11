# RIPPLE / 1080p footage capture

This workflow records the native game renderer and actual simulation. It does
not modify the production game, alter persistent saves, or require access to a
player profile. Capture output defaults to a sibling directory, outside Git.

1. Run the app: npm ci, then npm run dev -- --host 127.0.0.1 --port 5187.
2. On Node 22.18+ with FFmpeg on PATH, make Playwright available separately.
3. Run node scripts/ad-capture.mjs. Optional environment variables:
   RIPPLE_PLAYWRIGHT_MODULE (absolute path to Playwright index.mjs),
   RIPPLE_CHROME (absolute Chrome binary path), RIPPLE_CAPTURE_DIR, and
   RIPPLE_CAPTURE_URL (local game URL).
4. Run node scripts/ad-audio.mjs to produce separate MP4s with stereo
   in-game sample cues placed on actual event frames. It uses no music or
   raw audio output. The gift and puff have separately synthesized cues,
   not a claim of browser audio loopback.

Optional named arguments: 01-one-tap-two-balls, 02-drag-aim-release,
03-three-bomb-chain, 04-sailing-breeze, 05-sky-regatta and 06-frog-skip.
Pass --runtime to separately observe the normal Start route for a Stillwater
and a Breeze stage in real time. The capture proof's 30 fps is an offline
output cadence, not a benchmark for live gameplay.

The setup of the closest clean plates uses capture-only camera and lab fixtures
to make real mechanics legible. A native HUD plate proves actual tray picking,
ballistic release, and landing. The gift/chute shot uses the real level
scheduled spawn and HUD. The journal records simulation events, frames
submitted, and GL status so editors can distinguish footage of a mechanism
from a staged angle.

Do not put recorded frames, videos, or extracted audio in Git.

## Mobile portrait rushes

Use `node scripts/ad-capture.mjs --portrait` for separate 9:16 source takes.
The browser emulates a 540 × 960 touch viewport at DPR 2, and the first
frame must pass a 1080 × 1920 device-pixel and drawing-buffer check. The
portrait path preserves the real HUD, stage, and tray, and adds only capture
safe-area insets. It neither crops nor reuses 16:9 footage. The tray, merge,
and bomb input uses the game’s own touch/pointer handlers. The held-to-land
capture compares the predicted marker against the actual world touchdown.

Portrait rushes run 6.2–7.5 seconds without editorial cuts, with room to trim
around the action. The game’s original camera and render code still draw the
scene. Lab placements, a few auxiliary local drops of spray, and less
global bomb shake are offline direction, not a gameplay patch. A new browser
profile and output tree are used for each capture; production is untouched.

Put `RIPPLE_CAPTURE_DIR` at the same portrait output path when running audio
conforming. Set `RIPPLE_SOFTWARE_GL=1` to explicitly use SwiftShader where
available; it requires a compatible Chrome that ships the graphics library.
The real-time fence queue is drained only when recording; every recorded draw
is completed before screenshot. This is not a real-time physical-phone FPS
benchmark. Run live probes separately; do not infer device FPS from the MP4.

## HUD-free cinematic portrait rushes

Start the isolated camera server with `node scripts/ad-cinema-vite.mjs`.
It listens only on loopback (default 5210). In another terminal, set
`RIPPLE_CAPTURE_URL=http://127.0.0.1:5210` and run
`node scripts/ad-capture.mjs --cinema` plus the desired take identifiers.
Keep `RIPPLE_CAPTURE_DIR` consistent when conforming audio.

This profile uses a true 9:16 draw, not the mobile HUD profile or a crop.
The temporary Vite transform projects actual meshes, droplets and foliage
through a camera with shot-specific yaw, tilt and perspective. The water
fragment shader uses the inverse camera ray on the pond plane and derives
its view direction from the optical center. The bed is anchored to the world
and rolls into deeper water before the source texture’s edge. It shares the
same water field, mesh assets, surface response and collision simulation as
the game. Only the predicted landing ring can appear during the duck hold;
no scores, debug labels or application UI appear.

For specifically staged angles the capture harness drives the ordinary
local hold/release/prime actions in process, optionally adds a few droplets,
and damps camera shake. It does not modify source under src, runtime's
standard Vite configuration, game physics, saves, or any public deployment.
Never commit any of the video, browser caches, or generated JPGs.

The cinema playlist contains eight core rushes across Stillwater and Breeze.
Use 07-bowling-and-sponge for the staged gather/charge/release and
08-windbreak-shelter for the gust-deflection comparison. In the latter,
measurements use two fixed water coordinates on the sheltered and exposed
sides. The scene borrows Level 13 terrain and stages the wind timing rather
than claiming unedited campaign play. Run 09-duck-bank-and-pocket explicitly
for the additional native rebound angle; it does not replace the default
Duck take. Each capture server uses a separate dependency cache keyed to
its loopback port for parallel scratch-only render jobs.
