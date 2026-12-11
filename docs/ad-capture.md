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
