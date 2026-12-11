# Chapter 02 — BREEZE (levels 12–20)

Branch: `feature/chapter-02-breeze` (from `main`). Chapter 01 is untouched: `node scripts/sim-check.mjs regress`
replays all 11 original levels on the original engine (`origin/main`) and on this branch with the same seeded input and
compares a hash of every body, the score and the heightfield. **All 11 are bit-identical.**

## The idea: one water, a new physical state

The original surface is a damped 2-D wave equation on a CPU heightfield that is both simulated *and* rendered
(refraction, caustics from the field Laplacian, Fresnel sky, glints, foam). Breeze does not add a second water.
It adds **air**, and the air acts on that same field.

| Layer | What it is | Where |
| --- | --- | --- |
| Wind field | Base flow (keyed speed/direction) + travelling gust fronts (sharp leading edge, long tail, optional lane) + streams (regions with their own direction) + advected turbulence + wind shadow behind rocks, islets, reed beds and light toys + fetch (distance since the last obstruction). Sampled on a 64×82 grid. | `src/engine/wind.ts` |
| Wave growth | A periodic directional capillary–gravity pressure pattern (energy ∝ k^-1.45, cos² spreading, two patterns blended) slides at the grid's own wave speed so it pumps *free* waves (Miles-style resonance). Forcing ∝ (U−0.7)·(1−e^(−F/4.2)). Free waves then propagate, reflect off rocks, are absorbed by reeds, interfere with the player's ripples and decay. Gales leave whitewater. | `Water.windStep` |
| Sub-grid roughness | The same wind texture drives three capillary trains below the grid resolution, "cat's-paw" patches that travel with the air and are born in gusts, a roughness-dependent specular lobe, extra glints, caustics that flicker with the ripple Laplacian, and spindrift streaks in gales. With `uWindOn = 0` the shader output is unchanged. | `fragWater` |
| Bodies | Windage = area/mass per kind: balls lose sail with tier (`1/m^0.6`), a free duck is a sail, a pebble and bowling ball barely care. Fish and frogs drift. Toys in flight relax toward the local air velocity at a rate set by their own air drag, and **the aiming reticle uses the same function**, so what you see is the bent trajectory. | `World.windPush`, `predictLanding` |
| Landscape | Rocks and islets reflect waves and block bodies; reed beds absorb waves, block bodies and shelter. Shoreline reeds, grass and lily pads are springs with per-blade stiffness driven by the live wind (lag, overshoot, settle). Leaves, petals and seeds are advected by the same field, more in the air than on the water, and pushed by the live wave slope. | `src/render/nature.ts` |
| Air → UI/audio | A wind chip (compass + forecast ribbon where a level offers one) and a synthesised wind bed (three noise bands, leaf flutter LFO, rumble in gales, panned to the gust front, ducked in the lee), gust whooshes, parachute flaps, and chimes on finale gusts. No recordings, nothing to license. | `Hud.tsx`, `audio.ts` |

Everything is data: a level supplies `wind`, `terrain`, `gifts`, `finale`; a later chapter (currents, ice) can reuse
the same field, the same texture and the same terrain without a second engine.

## Level design notes

Each level has one reason to exist, then turns the previous idea over (PvZ: implicit tutorial → escalation →
recontextualisation → counterplay).

| # | Name | Reason | Turn |
| - | ---- | ------ | ---- |
| 12 | First Breath | The wind is born from your first ripple (fetch grows across the lake from a reed belt). It carries the balls home: 1★ for nothing, 2–3★ for merging with the wind. | — |
| 13 | Against the Wind | The same gift reversed. A looped lull/gust schedule with a forecast ribbon; merged balls resist, a duck breaks the wind behind it. | gift → cost |
| 14 | Gone with the Wind | One gust, seven answers: light toys curve, pebbles fly true; the dotted reticle is wind-aware. | trajectories |
| 15 | Catch the Breeze | Mini-game. Toys parachute in on swinging canopies (shadow on the water, real pendulum). Tap a canopy to puff it away from your finger (free, rate-limited). Wind direction swings, positions are seeded per run, the toy set is fixed so 3★ is always possible. | resources arrive |
| 16 | Wind Shadow | Holes sit in the lee; balls pile on the windward face of the rock and must be slid round its flank. Reed beds absorb waves. 3★ asks for banks from a shadow. | terrain as tactic |
| 17 | Crosswind | Three air lanes (east / still / west) form a loop; the still lane is where you change direction. | lanes |
| 18 | A Gentle Push | A light breeze through a winding two-lobed pond; every toy does a little and the wind does the rest. | combination |
| 19 | Waiting for Wind | Calm lake; four scheduled gusts each in its own lane. Park, then wait; a rushed ripple wastes a gust. Forecast ribbon plus the visible front. | patience |
| 20 | Wind Symphony | Four movements (stillness, breeze, gale, release) with a cross-stream in the lower lobe, a rock and a reed bed; chimes on gust peaks; when the last ball is banked the lake exhales (wind fades, result delayed 3.4 s). | finale |

## Verification (`scripts/`)

* `node scripts/sim-check.mjs regress` — original 11 levels bit-identical to `origin/main`.
* `node scripts/sim-check.mjs waves [gains]` — sustained-wind wave field (mean slope 0.014 → 0.081 from light air to gale, foam only in gales, ~0.85 ms/tick extra).
  *Calibration note:* resonant forcing accumulates; an earlier calibration measured a fading wind and over-drove the surface
  (water blew up). The sweep now keeps the level "live" and the forcing runs every second tick at double weight.
* `node scripts/sim-check.mjs bot` — greedy tap-only bot, several seeds per level (see results below).
* Evidence screenshots from the real game in `docs/evidence/` (headless Chromium + SwiftShader; compare `l16-calm.png`
  with `l16-wind.png`: same level, same tick, same camera).

## Third-party review

No new third-party code, models, fonts or recordings were added. Algorithms (not code) studied: Phillips/JONSWAP
spectra and Miles–Phillips wind–wave growth; fetch-limited growth; Gerstner/capillary shading as used in real-time
ocean rendering; boundary-layer wind shadows; PvZ-style level pacing. The pink-noise generator uses Paul Kellet's
public economy filter coefficients. The existing licences (WebGL Water, WaterThreeJS, Clearwater, Three.js, fflate,
Fredoka, the CC0 recordings) are unchanged — see `THIRD_PARTY_NOTICES.md`.
