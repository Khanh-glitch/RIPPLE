# RIPPLE — Chapter 01: Stillwater

Mobile-first, one-finger, offline real-time physics puzzle. Tap the water, make waves, merge / colour-swap balls and
roll them into rubber rings of the right size. Top-down 3D, portrait, no walls: the Active Zone is marked by a
buoy line and a shallow sand-bar; everything beyond it is Outer Water where balls may drift out — and come back.

## Run
```bash
npm install
npm run dev        # http://localhost:5173  (open on a phone-sized viewport)
npm run build      # -> dist/index.html (single self-contained file; works offline, even from file://)
```
Dev / QA tooling (headless, no browser needed):
```bash
npx tsx scripts/verify.ts   # deterministically replays the stored solution of every level; asserts 3 stars
npx tsx scripts/stress.ts   # spam stress test + invariants + determinism + frame-rate independence
npx tsx scripts/solve.ts 1-5 70 30 36 13 mytag   # look-ahead solver: <level> <horizon> <interval> <cands> <seed> <tag>
npx tsx scripts/calib.ts    # tap-strength calibration table
```

## How to play
* **Tap** inside the buoys: a radial wave (fixed strength, unlimited, free). Balls are pushed *away* from the tap;
  closer taps push harder (wave momentum ∝ amplitude²), heavy balls move less.
* Same colour + same tier touching → **merge** (tier+1, bigger, worth more). Different colours touching → **swap colours**
  (once per contact). Same colour, different tier → plain bounce.
* Rings have a colour and a size: right colour + fits → **banked** (score, coins). Fits but wrong colour → **lost**.
  Too big → rides on the rubber rim, cannot enter. No attraction from afar (only a gentle slope inside the rim).
* **Objects** cost coins that exist only inside a level (budget + 1 coin per tier of every correct capture). Pick a loadout
  before the level (3 → 4 → 5 slots as you progress), arm an object in the tray, tap the water to drop it.
* Timer starts on your first touch. At time-out the sea *settles* (≤5 s) so a running chain reaction is never cut off.
  If every ball is outside the zone a 6 s "adrift" grace lets waves bring them back before the level ends.

## Objects (distinct physical behaviour)
| Object | Cost | Behaviour |
|---|---|---|
| Pebble | 1 | narrow, sharp plop + direct bonk on whatever it lands on |
| Rubber Duck | 2 | floats all level; light floating bumper, drifts with waves |
| Sponge | 3 | absorbs waves around it for 14 s → calm pocket |
| Water Bomb | 4 | floats & drifts; after 2 s big ring + radial blast |
| Toy Fish | 4 | swims 2.6 s at the nearest ball (aim = where you drop it) and shoves it along the line |
| Toy Frog | 4 | 3 hops toward nearest ball, each landing is a wave pulse |
| Bowling Ball | 5 | digs a crater (balls slide in) then the rebound ring throws them out |

## Architecture
```
src/game/defs.ts    tiers, colours, scoring, object catalogue, level/zone schema (zone SDF), star conditions
src/game/water.ts   96x186 damped wave-equation heightfield (CPU), sponge border (no tank walls), bumps, absorb masks
src/game/world.ts   deterministic fixed-step (60 Hz) rules: forces, drag, collisions, merge/swap/capture, objects, end rules
src/game/levels.ts  Chapter 01 data (10 levels) + placeholder chapters 02-04; `mods` hook for wind/current etc.
src/render/         three.js: water ShaderMaterial (refraction, Fresnel, absorption, caustics, foam), PBR toys, particles
src/game/audio.ts   procedural WebAudio SFX + ambience (no assets)
src/ui + App.tsx    Home, level map, briefing/loadout, HUD, pause, result/unlock, settings, local save (localStorage)
scripts/            solver, verifier, stress test, calibration
```
Key design points
* **One source of truth for water**: the same heightfield drives the shader (uploaded as a half-float texture each
  frame) and the physics. Waves push bodies (slope force + wave-momentum term); moving/colliding/sinking bodies and
  captured balls write bumps back into the field (two-way coupling). Sponges damp the field.
* **Determinism / fixed timestep**: world advances in 1/60 s ticks from an accumulator; speed cap (6 u/s) keeps per-tick
  travel < ¼ of the smallest contact distance, so no tunnelling. Contacts use enter-events with hysteresis → a merge or swap
  fires once per contact; pairs are processed in id order; merges resolve before captures in a tick (no merge/capture race);
  consumed balls are flagged so a ball can never merge twice. Merge cool-down 0.2 s makes chains readable.
* **Data-driven**: zones are SDF primitives (circle / rounded box, smooth union), levels list balls/holes/budget/objects/stars;
  star rules are composable conditions (`score`, `tier`, `combo`, `noloss`, `budget`, `merges`, `swaps`, `time`, `clear`);
  `mods` (`current`, `wind`) already feed body forces for future chapters.
* **Performance**: fixed ~17.8k-cell CPU grid (~0.3 ms/tick), single full-screen water pass, ≤32 bodies in the shader, pooled
  particles/rings, instanced buoys, adaptive pixel ratio (Auto/High/Low in Settings).

## Balance notes
Score(L) = 10, 30, 80, 200, 480, … (≈×2.5/tier). The starter 2^L−1 curve was rejected after solver tests: with 1,3,7 the
combo bonus made banking four L1s (1+2+3+4) beat merging them into an L3 (7). Now merging two L(n) always beats banking
both (+50%, +33%, +25%, +20%) and the combo bonus (+15 % of base per chain step, max +60 %) never overturns it.

Credits & licences: see `SOURCES.md`. Test results: `TEST_REPORT.md`. Screenshots: `docs/screenshots/`. Recording: `docs/gameplay-recording.webm`.
