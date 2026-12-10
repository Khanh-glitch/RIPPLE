<p align="center">
  <a href="https://ripple-five-xi.vercel.app/"><img src="docs/showcase/portrait/cover.webp" width="100%" alt="RIPPLE: Stillwater. A golden rubber duck over a rippling pond, with a capture of the portrait game." /></a>
</p>

<p align="center"><strong>Touch the water. Let the wave do the work.</strong></p>
<p align="center">
  <a href="https://ripple-five-xi.vercel.app/"><strong>Play in your browser</strong></a>
</p>
<p align="center"><sub>11 HANDCRAFTED PUZZLES &nbsp;·&nbsp; 7 TOYS &nbsp;·&nbsp; FREE-PLAY WATER LAB</sub></p>

## One drop changes the board

You never steer a ball directly. **Tap the water** to send a wave across the pond. Equal colors and tiers merge into more valuable balls; different colors swap on contact. Read the next collision, then guide the balls into the matching holes.

<p><img src="docs/showcase/portrait/drop.webp" width="100%" alt="Three aligned gameplay frames show the same toy held over the aim ring, falling from that position, and contacting the water directly on target." /></p>

**Grab a toy → aim with the ring → release.** The held toy stays clear of your finger. Its reticle, 3D preview and release share one aim point, and the first falling frame preserves the last visible pose, even if release arrives between animation frames. Prefer two taps? Pick the toy first, then tap the water to place it. Toys can land in outer water beyond the buoys. Release over the interface or beyond the simulated water to cancel without spending coins. Held toys use perspective scaling, real mesh pitch and roll, and a shadow on the water. They accelerate toward contact, briefly dip into the surface, then rock back into their floating pose.

## Solve the pond, or just make waves

<p><img src="docs/showcase/portrait/ponds.webp" width="100%" alt="Current gameplay: a visible tier-two merge and capture combo in Stillwater, alongside the seven-tool tray and floating 3D models in Water Lab." /></p>

**Stillwater** is an 11-puzzle chapter. Chase stars by hitting score, merge, timing or tool-assist goals. Each level’s coin budget makes it matter where and when you spend a toy.

**Water Lab** gives you all seven tools from the start. Float a rubber duck to redirect a ball, soak up a wave with the sponge, or gather a cluster with the bowling ball. **Thử đồ / Try toys** opens seven short, playable experiments with targets drawn on the water. All seven toys are rendered as meshes in WebGL2; the Canvas2D fallback uses images baked from those models. Fish and frog sprite poses use the same articulated joints as the native meshes.

**Headphones on:** soft plops and actual water ambience sit under the pond, with separate sounds for each toy and layered cues for merges, captures and chains. [ASMR mix and recording credits](docs/sfx-asmr.md).

## Read the pond

The red and white buoy line physically rebounds balls, with a visible rope connecting its floats. Each float follows the local water height and slope through a damped spring; impacts compress it and tug the neighboring tether before it settles. Waves pass through it. Taps and toys work across the visible pond, including outer water; only interface controls cancel a drop. New players begin in a short playable pond: tap to capture, merge two balls, then bounce a ball off a duck. A pulsing touch cue and spatial path teach each action; actual captures, merges and contact advance the lesson. Skip with **Play now / Chơi ngay**, retry freely, or replay from **Guide / Cách chơi** without losing the current puzzle.

Tool functions are shown through the water and the toys. A sponge gets wetter and plumper as it absorbs wave energy, compresses when squeezed, then recovers. Its surroundings become still while absorbing and reopen during release. Bowling sinks into a smooth refracted trough; small water flecks converge with the balls before the surface eases back. Fish articulate their tail and paired fins; beat amplitude and cadence rise smoothly under actual motor or body-contact load, with a stronger wake behind the tail. Frogs lower and tuck their legs, kick their hind feet backward, travel through an arced flight, reach forward to land and briefly compress into the water. The three water pulses still occur at the actual landings. Ducks use damped buoyancy sampled under the hull: waves produce heave and lean, real collision impulses rock the body and fade out, and quiet water leaves it still. A submerged stern tether holds the anchored duck; releasing it drops the cord away while the duck drifts and slowly turns with the actual water-driven velocity. Reanchoring keeps the current position and heading. Water bombs start still, then develop a tighter soft-body tremor and slight pressure bulge near the end of their fuse. Detonation breaks into uneven water sheets, ballistic drops and short-lived foam. Only balls hit by the real blast gain the stronger wake. A genuinely primed neighbor jolts away from the source, brightens briefly at its knot and pops after the existing chain delay; no connecting line or lightning badge is drawn. There are no persistent range circles, force arrows, gauges or combo cards over active toys.

Tap a duck to release or pin its anchor, squeeze a charged sponge, or trigger a bomb early. Tap a fish or frog, then tap the water to set its direction or remaining route. These controls cost no additional coins. A short trajectory cue remains while aiming; actual effects follow the simulation clock, freeze on pause and reduce decorative particles under reduced motion.

## Toys with a purpose

| Toy | Role | Player decision |
|---|---|---|
| Pebble · 1 coin | Precise strike on one ball, small side wave | Aim close behind the intended ball |
| Duck · 2 | Elastic bumper with a switchable anchor | Unpin, move by waves, then pin for a bank shot |
| Sponge · 3 | Stores wave energy and brakes balls for 18s | Squeeze stored energy; its brake briefly opens during release |
| Bomb · 4 | Wide blast, automatic after 2s or triggered by touch | Choose the blast moment; neighboring bombs chain-react |
| Fish · 4 | Steerable 6-second motor, catches balls ahead | Set the thrust direction to transport a heavy ball |
| Frog · 4 | Three pulses along a player-defined route | Redirect the remaining hops to arrange collisions |
| Bowling · 5 | Gather and damp a cluster for 1s, then settle | Choose the convergence point for a merge or later blast |

Fish and frogs do not inspect colors or pick matching holes. Their initial heading follows nearby geometry; the player can redirect them. [Research, design decisions and seven experiments](docs/object-design.md).

## Run locally

**No build required:** [save the standalone HTML](https://raw.githubusercontent.com/Khanh-glitch/RIPPLE/main/dist/index.html) and open it in a browser. If your browser blocks local files, serve the checkout with `python -m http.server 8000` and open `http://localhost:8000/dist/`. Progress is stored locally in the browser.

<details>
<summary><strong>Build, test, and look under the surface</strong></summary>

```bash
npm ci
npm run build:offline
npm run test:revision2
node scripts/verify-buoys-tools.cjs
node scripts/verify-guide.mjs
node scripts/verify-full-pond.mjs
node scripts/verify-object-roles.cjs
node scripts/verify-role-view.mjs
node scripts/verify-tool-research.cjs
node scripts/verify-tool-signals.cjs
node scripts/verify-natural-water.cjs
node scripts/verify-natural-motion.mjs
node scripts/verify-creature-motion.cjs
node scripts/verify-creature-view.mjs
node scripts/verify-duck-motion.cjs
node scripts/verify-duck-view.mjs
node scripts/verify-bomb-motion.cjs
node scripts/verify-bomb-view.mjs
node scripts/verify-visual-functions.mjs
node scripts/verify-research-ui.mjs
```

Browser checks use Playwright: install its Chromium browser once with `npx playwright install chromium`, or point `RIPPLE_CHROME` at an existing Chrome installation.

Use Node.js 22 or later. Open `dist/index.html` for the self-contained build, or use `npm run dev` for a local preview.

The TypeScript simulation advances at **60 Hz**. A **160 × 320** damped heightfield drives the ball motion and both drawing paths: the native **WebGL2** renderer and a **Canvas2D** fallback. Web Audio plays **31 embedded assets**, including the real-water bed, without fetching anything at runtime.


Rendering now batches all buoys and rope segments into one instanced draw, reuses water/camera caches, and loads lossless articulated sprite atlases only on the Canvas2D path. Simulation resolution, mesh geometry, artwork, animation frames and effects are preserved. See [performance verification](docs/performance-verification.json) for work counts and pixel/physics parity; wall-clock timings under background load are not device FPS claims.

The repeatable engine suite verifies **44 replays across 11 levels** under four frame schedules, earning all **33 available stars**. These checks cover rules and progression, not device performance.

[Engine test output](docs/revision2-verification.json) · [Verified inputs](scripts/solutions/) · [3D renderer notes](docs/physics-3d-integration.md) · [Current capture notes](docs/showcase/portrait/README.md)

</details>

---

<sub>RIPPLE · CHAPTER 01 / STILLWATER &nbsp;·&nbsp; <a href="SOURCES.md">Source &amp; asset provenance</a> &nbsp;·&nbsp; <a href="docs/sfx-asmr.md">Sound credits</a></sub>
