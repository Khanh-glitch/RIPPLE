<div align="center">
  <img src="docs/showcase/cover.jpg" alt="RIPPLE — Stillwater. A quiet surface. Endless reactions. Game artwork and Water Lab capture." width="100%" />
  <h1>RIPPLE · Stillwater</h1>
  <p><strong>A tactile physics puzzle about making waves, not moving pieces.</strong></p>
  <p>Touch the water. Watch the reaction. Find the solution.</p>
  <p>
    <a href="#play"><strong>PLAY THE GAME</strong></a> &nbsp;·&nbsp;
    <a href="#the-water-is-your-controller">GAMEPLAY</a> &nbsp;·&nbsp;
    <a href="#under-the-surface">TECHNOLOGY</a> &nbsp;·&nbsp;
    <a href="#verification">VERIFICATION</a>
  </p>
  <p><sub>CHAPTER 01 &nbsp; / &nbsp; REVISION 02 &nbsp; / &nbsp; MOBILE-FIRST WEB GAME</sub></p>
</div>

| **11 puzzles** | **7 tools** | **33 stars** | **1 HTML file** |
| :---: | :---: | :---: | :---: |
| Stillwater campaign | Physics toybox | Cumulative objectives | Offline standalone build |

---

## The water is your controller

<table>
  <tr>
    <td width="36%" valign="top" align="center">
      <img src="docs/showcase/first-ripple.gif" alt="Actual scripted replay of First Ripple: three coral balls captured, 31 points and three stars." width="244" />
      <br/><sub>01 / First Ripple · recorded from the game</sub>
    </td>
    <td width="64%" valign="top">
      <h3>Every touch changes the board.</h3>
      <p>There is no direct ball control. A tap sends a wave across the surface; its slopes push the floating balls, and each collision becomes part of the puzzle.</p>
      <p><strong>01 — Make a wave.</strong> Tap inside the illuminated interaction contour to send objects moving. The contour is not a wall.</p>
      <p><strong>02 — Change the outcome.</strong> Merge equal-colour, equal-tier balls into a higher-value ball. Different colours exchange on contact.</p>
      <p><strong>03 — Bank the right ball.</strong> Guide balls into matching-colour holes that can accommodate their size. Earn stars through score, merges, combos, tool assists and other objectives.</p>
      <p><em>The challenge is to think through the movement before the next ripple reaches it.</em></p>
      <p><sub>Animated capture: a deterministic replay of level 1 through the standalone Canvas2D renderer (31 points, three stars).</sub></p>
    </td>
  </tr>
</table>

## Chapter 01 — Stillwater

<img src="docs/showcase/journey.jpg" alt="Three in-game screens: home, chapter selection, and pre-level briefing." width="100%" />

Eleven hand-authored puzzles introduce the rules gradually: from a first wave, to merging, colour swaps, size constraints, and increasingly deliberate tool use. A three-star finish asks for more than simply passing a level. Six puzzles require specific tool assists for their third star.

| First Ripple | Two Become One | Stillwater |
| :--- | :--- | :--- |
| Learn how waves move balls. | Turn two small balls into one valuable tier-2 ball. | Combine the chapter's mechanics in a four-colour finale. |

The standalone client includes chapter selection, level briefings, loadouts, pause/retry, local progress, Vietnamese and English UI, audio controls, and a free-play Water Lab. Later chapters (Breeze, Undertow, Deep Freeze) are locked future directions, not playable content in this revision.

## Seven ways to disturb the water

<img src="docs/showcase/objects.jpg" alt="Six original supplied tool illustrations: pebble, rubber duck, sponge, water bomb, toy frog, bowling ball." width="100%" />

A fresh coin budget in each campaign level turns the toys into tactical choices. Unlock them as you progress, equip a loadout, or experiment freely in Water Lab.

| Tool | Coins | What it does |
| :--- | :---: | :--- |
| Pebble | 1 | Narrow, precise push; can strike a ball directly. |
| Rubber duck | 2 | Drifting bumper that deflects balls. |
| Sponge | 3 | Absorbs nearby waves for 14 seconds. |
| Water bomb | 4 | Drifts, then bursts after a two-second fuse. |
| Toy fish | 4 | Swims toward the nearest ball and shoves it. |
| Toy frog | 4 | Hops three times, creating a wave with each landing. |
| Bowling ball | 5 | Creates a crater that gathers balls before its rebound scatters them. |

> **Water Lab** gives you all seven tools without campaign restrictions. All seven tools, including the fish, use model-derived previews in the standalone game.
> Hold a tool in the tray and drag it over the water to aim; release when the marker lights up to let the toy fall into that spot. You can still select a tool and tap the water to place it.

---

## Under the surface

<img src="docs/showcase/architecture.png" alt="Tap or drop input enters a shared 60 Hz simulation with a 96 by 186 heightfield. WebGL2 and Canvas2D read the same world." width="100%" />

The central design decision is to separate **simulation from presentation**. The CPU water heightfield drives gameplay and is also the source for rendering; the standalone client does not maintain a second, unrelated physics approximation for its fallback mode.

| Technology | Role in RIPPLE |
| :--- | :--- |
| **TypeScript** | Shared world, collision and merge rules, scoring, level data, progression and audio. |
| **Fixed-step simulation** | 60 Hz world update with a 96 × 186 damped wave grid and absorbing edges. |
| **WebGL2 / GLSL** | Native standalone renderer: procedural meshes, refraction, curvature shading, foam and shadows. Implemented; execution is not verified in the available browser environment. |
| **Canvas2D** | Compatibility renderer with CPU refraction and illustrated 2D toys. Tested and used for the captures here. |
| **Web Audio API** | Procedural sound effects and ambience. |
| **React 19 · Three.js · Vite · Tailwind CSS 4** | Retained alternative web client and UI stack; not required by the recommended standalone build. This client has not been rebuilt or browser-tested in this environment. |

<details>
<summary><strong>Engine and source map</strong></summary>

```text
src/game/            Shared simulation and gameplay rules
  water.ts           Wave heightfield, gradients, foam and absorption
  world.ts           Bodies, contacts, scoring, tools and objectives
  defs.ts            Tool catalogue, score tiers and level schema
  levels.ts          Chapter 01 puzzle data and later chapter stubs
  save.ts            Unlocks, loadouts and local progression
  audio.ts           Procedural audio

offline/             Recommended standalone client
  player.js          Input, HUD, screens and render loop
  renderer.js        WebGL2 and Canvas2D render paths
  style.css          Mobile-first presentation

src/render/          Retained Three.js rendering path
src/ui/              Retained React UI
src/art/             Supplied water bed and object illustrations
dist/index.html      Self-contained offline playable build
scripts/solutions/   Verified deterministic level input records
```

</details>

### The physics is part of the design

- Equal-tier merging increases value nonlinearly: **10 → 30 → 80 → 200 → 480** points. Combo bonuses are capped at 10% to preserve the incentive to merge.
- Water is simulated with a damped heightfield, rather than full three-dimensional fluid dynamics. The underwater bed is refracted texture art, not a physically modelled lake bed.
- A tool assist is a capture within eight seconds of contact with the tool or its marked area, not a complete causal attribution system.

## Verification

| **11 / 11** | **33 / 33** | **44** |
| :---: | :---: | :---: |
| Levels solved | Stars verified | Deterministic replay runs |

Each level's solution was executed under four frame schedules: 60 fps, 30 fps, 10 fps, and mixed/hitch. Results, tick counts, scores, stats and unresolved-ball counts match across the schedules. The engine verification was re-run for this showcase and passed.

```bash
npm run test:revision2
```

The standalone browser was tested in headless Chromium using the Canvas2D fallback; this showcase also captured a full scripted three-star replay of level 1. These results demonstrate reproducible game rules, **not** measured device frame rates, human playtests, or exhaustive QA. The native WebGL2 path, original React/Three.js build, real mobile hardware, browser-restart persistence, and commercial art readiness remain unverified.

[Full test report](TEST_REPORT.md) · [Machine-readable results](docs/revision2-verification.json) · [Verified input records](scripts/solutions/) · [Browser capture notes](docs/showcase/README.md)

---

## Play

**Recommended — no install or build step.**

1. [Download the standalone HTML](https://raw.githubusercontent.com/Khanh-glitch/RIPPLE/main/dist/index.html) (save the file, rather than viewing raw source).
2. Open it in a current desktop Chrome or Edge browser.
3. If local HTML is restricted, download/clone the repository and serve it locally:

```bash
git clone https://github.com/Khanh-glitch/RIPPLE.git
cd RIPPLE
python -m http.server 8000
```

Open `http://localhost:8000/dist/`. Touch or click the water to play. Hardware acceleration enables WebGL2 where supported; the game automatically falls back to Canvas2D if that renderer cannot start. See Settings for the active renderer. On phones, use a browser rather than a file-preview app.

<details>
<summary><strong>Build from source / developer setup</strong></summary>

Install Node.js (22 recommended) and npm, then:

```bash
npm ci
npm run build:offline
npm run test:revision2
```

Open `dist/index.html`. The offline builder and verifier also support globally installed TypeScript, so those commands do not require the full dependency tree if TypeScript is already available.

The retained Vite client can be started with `npm run dev` or built with `npm run build`; its separate build remains unverified for this revision.

</details>

## Sources & status

RIPPLE Stillwater is a playable revision of two supplied physics-puzzle prototypes. It combines the shared B simulation with supplied A illustrations and a custom standalone client. See [Sources & asset provenance](SOURCES.md), [original project notes](docs/original-b/), and [preserved third-party notices](licenses-from-A/). The repository does not include a new project-wide open-source license. Redistribution rights for supplied artwork should be confirmed before commercial distribution.

<div align="center">
  <br/>
  <p><em>Calm water. Clever taps.</em></p>
  <sub>RIPPLE &nbsp;·&nbsp; STILLWATER &nbsp;·&nbsp; CHAPTER 01</sub>
</div>
