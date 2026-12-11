# Performance investigation against main 218913b

## Causes and changes

The existing renderer traversed every shadow caster, drain, spray ring and
terrain item at every water pixel, even when the shader's own support tests
made their contribution zero. Chapter 2 adds terrain and parachute shadows to
that fullscreen workload. The renderer now conservatively bins these effects
into world-sized screen rectangles, merges rectangles with identical ordered
lists, and scissor-draws the **same shader** with the relevant lists. There is
no lower resolution pass, approximate replacement shading, reduced effect
count, simplified mesh, changed asset or changed simulation frequency.

The same RGBA32F water and RGBA16F wind textures were also overwritten while
previous submitted frames could still be sampling them. That resource hazard
requires the driver to serialize access or copy storage. A bounded ring now
keeps a texture pair for each of the three possible in-flight frames. The
existing asynchronous fences retire work before a pair can be reused. Per-slot
revision tracking survives world changes and is rebuilt after context loss.
This adds about 1.64 MiB of bounded texture storage, independent of play time.

Buoys previously repeated the same mesh/material setup and about twenty GL
uniform calls for every buoy (36–48 buoys in the measured scenes). They now
use one instanced draw with the identical sphere geometry, CPU orientation
matrices, colors, clipping, lighting and wet meniscus. Reusable water uniform
buffers also remove per-frame typed-array churn.

The first wind physics tick synthesized two invariant pressure spectra with
hundreds of thousands of cosine evaluations. A roughly 90 ms simulation spike
was observed on first Chapter 2 entry. This exact synthesis now happens during
the existing loading phase, before the first gameplay frame, and is reused.
The headless solver retains lazy initialization for standalone use.

These are verified sources of excess work and hitches. A spontaneous driver
reset was not reproduced, so this investigation does not establish the cause
of every reported GPU failure or claim to eliminate resets on all devices.

## Validation

Windows Chrome, real Intel Iris Xe through ANGLE/D3D11. Mobile viewport tests
below still use this desktop GPU; they are not physical iPhone/Android tests.

- `npx tsc --noEmit`, Vite production build, and `git diff --check` pass.
- `node scripts/render-check.mjs`: 60 randomized views check exact pixel
  coverage, no rectangle overlaps, and conservative inclusion of all shader
  effect supports; asynchronous fence saturation/retirement checks pass.
- `node scripts/regression-check.mjs`: all 20 levels match main after 1,500
  seeded scripted ticks each. SHA-256 includes every height, velocity,
  gradient, foam and mask cell; all six wind arrays; complete bodies and air
  objects; score, budget, phase, clocks and result. The only engine change is
  moving invariant spectrum preparation out of the gameplay tick.
- A/B images at 640×960, all 20 levels, active water snapshots after 360 ticks:
  15 images match every RGBA8 channel. Five differ in just 1–4 channels out of
  2,457,600, each by 1/255. No visual feature was removed.
- At 1879×2040, measured levels 1, 11, 12, 16 and 20: most differences are 1/255
  in 1–5 channels out of 15,332,640. Level 11 has six differing channels, max
  24/255, at sphere rasterization boundaries from instancing; geometry and
  material inputs are unchanged. Comparisons cover the WebGL image, not DOM
  compositing or the independently animated Canvas2D overlay.
- All nine Chapter 2 levels ran 120 interactive rAF ticks at a 430×932 mobile
  viewport, DPR 3 (unchanged auto ceiling: 645×1398 drawing buffer). No GL
  errors or blocked contexts; queue remained bounded at two pending frames.
- Chapter 2 finale: another 1,200 rAF ticks / 16.20 seconds of taps and repeated
  bombs, up to 284 particles and 11 airborne objects: 866 frames submitted,
  335 deferred, no buffer reallocations, context losses or GL errors. Deferrals
  are the existing backpressure mechanism, not a reduction in image quality.
- A real `WEBGL_lose_context` loss/restoration test paused the gameplay clock,
  retained the same World, restored all three texture pairs, resumed simulation,
  removed the recovery notice and produced no GL error.

GPU query medians at 1879×2040, 8 warmup frames followed by 24 measured frames
per version, alternating A/B order to limit clock/thermal bias:

| Level | Before GPU ms | After GPU ms | Reduction |
| --- | ---: | ---: | ---: |
| 1 | 6.008 | 5.372 | 10.6% |
| 11 | 9.421 | 7.283 | 22.7% |
| 12 | 13.379 | 11.967 | 10.6% |
| 16 | 11.080 | 9.348 | 15.6% |
| 20 | 11.999 | 9.164 | 23.6% |

These are WebGL query timings, not total game frame time or guaranteed phone
FPS. Canvas2D scenery, physics, UI compositing and driver scheduling still cost
time. Integrated-GPU clock variation is substantial; the shorter all-level
portrait timing run contains both wins and regressions and is retained in the
raw evidence rather than presented as a universal speedup. Physical-device
Safari/Android profiling and long thermal soaks remain unverified.

## Reproduce

1. `npm ci`
2. `node scripts/prepare-gpu-baseline.mjs 218913b`
3. `npm run dev`
4. Open the local game in Chrome with WebGL2 hardware acceleration. In its
   console, run `await (await import('/scripts/gpu-check.mjs')).checkGpu()`.
   Options include `{width:1879,height:2040,levels:[0,10,11,15,19],samples:24}`.
   Stop other GPU-heavy work for meaningful timings. The harness stops the
   visible game's rAF loop, warms both contexts, checks GL errors, and reloads
   afterward. Baseline modules are ignored and never bundled into the game.

Raw evidence: `performance-regression.json`. Older `water-shader-ab.json` and
the original GPU QA README describe earlier work, not these measurements.
