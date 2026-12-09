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

**Grab a toy → aim with the ring → release.** The toy falls from where you were holding it. Prefer two taps? Pick the toy first, then tap the water to place it. Drop outside a valid area to cancel without spending coins.

## Solve the pond, or just make waves

<p><img src="docs/showcase/portrait/ponds.webp" width="100%" alt="Current gameplay: a visible tier-two merge and capture combo in Stillwater, alongside the seven-tool tray and floating 3D models in Water Lab." /></p>

**Stillwater** is an 11-puzzle chapter. Chase stars by hitting score, merge, timing or tool-assist goals. Each level’s coin budget makes it matter where and when you spend a toy.

**Water Lab** gives you all seven tools from the start. Float a rubber duck to redirect a ball, soak up a wave with the sponge, or drop a bowling ball and see what the rebound does. All seven toys are rendered as meshes in WebGL2; the Canvas2D fallback uses images baked from those models.

**Headphones on:** soft plops and actual water ambience sit under the pond, with separate sounds for each toy and layered cues for merges, captures and chains. [ASMR mix and recording credits](docs/sfx-asmr.md).

## Run locally

**No build required:** [save the standalone HTML](https://raw.githubusercontent.com/Khanh-glitch/RIPPLE/main/dist/index.html) and open it in a browser. If your browser blocks local files, serve the checkout with `python -m http.server 8000` and open `http://localhost:8000/dist/`. Progress is stored locally in the browser.

<details>
<summary><strong>Build, test, and look under the surface</strong></summary>

```bash
npm ci
npm run build:offline
npm run test:revision2
```

Use Node.js 22 or later. Open `dist/index.html` for the self-contained build, or use `npm run dev` for a local preview.

The TypeScript simulation advances at **60 Hz**. A **96 × 186** damped heightfield drives the ball motion and both drawing paths: the native **WebGL2** renderer and a **Canvas2D** fallback. Web Audio plays **31 embedded assets**, including the real-water bed, without fetching anything at runtime.

The repeatable engine suite verifies **44 replays across 11 levels** under four frame schedules, earning all **33 available stars**. These checks cover rules and progression, not device performance.

[Engine test output](docs/revision2-verification.json) · [Verified inputs](scripts/solutions/) · [3D renderer notes](docs/physics-3d-integration.md) · [Current capture notes](docs/showcase/portrait/README.md)

</details>

---

<sub>RIPPLE · CHAPTER 01 / STILLWATER &nbsp;·&nbsp; <a href="SOURCES.md">Source &amp; asset provenance</a> &nbsp;·&nbsp; <a href="docs/sfx-asmr.md">Sound credits</a></sub>
