# iPhone 8 Safari / Crosswind follow-up

Later investigation reproduced the reported whole-page green screen as an
uncaught briefing UI exception, with the WebGL context still healthy. See
`level-17-entry-root-cause.md` for the reproduction and actual entry-path fix.
The GPU-only tests below bypassed that briefing and did not cover the failure.

User report after 9693a0a: background frame rate remains lower than before
Chapter 2; entering level 17 (Crosswind) produces a green screen requiring a
page reload. Earlier desktop checks did not reproduce this device failure.

## Frame pacing regression

The fence was inserted after a frame but only explicitly flushed once the
queue filled. Pending submission could therefore be mistaken for an overloaded
GPU, causing avoidable frame deferrals. A foreground, equal-resolution test
with 120 rAF callbacks produced 120 frames before Chapter 2, 93 on 9693a0a,
and 113 when the fence was submitted immediately. GPU work and pixel density
were held constant. The queue now flushes each new fence asynchronously;
there is no blocking GPU wait. Chapter 2's arbitrary two-frame limit is also
removed: all scenes use the same bounded three-frame queue and three texture
pairs. No resolution, geometry, particles, shading terms or simulation rates
have been reduced.

After warmup, a 300-callback comparison against the actual pre-Chapter-2
renderer (5388241), at 640×960, measured 113.52 submitted fps before versus
116.03 after. A later 180-callback run measured 47.23 versus 68.71 fps under
different host load. These are desktop pacing checks, not predicted iPhone
frame rates; substantial GPU/host clock variation remains. The old renderer's
adaptive-resolution controller is not run: both cases retain full configured
pixel density.

## Safari format and numeric correctness

The optional float-filter path trusted `OES_texture_float_linear`. WebKit
explicitly documents that some iOS 16 releases advertised this extension even
though RGBA32F filtering was unsupported:

- https://bugs.webkit.org/show_bug.cgi?id=252359
- https://bugs.webkit.org/show_bug.cgi?id=247240#c6

A four-pixel RGBA8 readback now verifies actual interpolation of signed
RGBA32F values before selecting that path. If unavailable or incorrect, the
renderer uses its original four-fetch, full-precision interpolation. There is
no user-agent exception or reduced-precision texture substitution. Probe
resources are deleted immediately and the check runs only during GPU setup
and context restoration. Both a missing extension and an advertised-but-
nonfiltering implementation were injected and correctly rejected in testing.

Simulation texture samplers previously inherited GLSL's low default sampler
precision. Wave gradients and Crosswind's signed 3.4-unit streams must not
depend on that limited precision range. Water/wind samplers are now explicitly
highp. Crosswind's zero-wind lane also skips the capillary calculations when
both wind roughness and whitecaps are mathematically zero. Direction division
has a positive denominator even if the shader compiler speculates across
lanes. Visible wind shading remains the same.

These are concrete compatibility/numeric defects, but a physical iPhone 8 was
not available. They have not been proven to be the complete cause of that
phone's green screen. Do not describe this as a verified iPhone crash fix.

## Checks

- TypeScript, Vite standalone production build, randomized tile/fence checks,
  and whitespace checks pass. Engine code is unchanged from the prior verified
  20-level simulation regression run.
- Hardware filtering probe: genuine filtering accepted; injected nearest
  filtering despite extension advertisement rejected; unavailable extension
  rejected. All tests leave zero GL errors.
- Forced manual interpolation, level 17 at entry: only seven RGBA8 channels
  differ by 1/255 out of 1,000,500 against 9693a0a.
- Forced manual interpolation after 360 physics ticks, levels 1, 11, 12, 17,
  20: first two images identical; remaining images differ by at most 1/255 in
  52, 89 and 58 channels respectively out of 2,457,600. These comparisons cover
  the WebGL buffer; Canvas2D scenery and DOM are separate.
- Twelve repeated Crosswind entries, 120 live rAF/physics iterations each,
  with manual interpolation, taps and intro effects: no context losses or GL
  errors. Queue stayed bounded at three and storage at three texture pairs.
  This runs the relevant fallback on Intel hardware, not Apple's GPU driver.
- A physical-device Safari validation and long thermal soak remain pending.

## Reproduce

Use the foreground Chrome Vite tab; other visible game tabs can compete for
GPU time. To compare pacing: prepare `5388241` using
`node scripts/prepare-gpu-baseline.mjs 5388241`, then run
`await (await import('/scripts/pacing-check.mjs')).checkPacing()` in the page.
To exercise capability failures and repeated level-17 entry:
`await (await import('/scripts/safari-check.mjs')).checkSafariPaths()`.
For image comparisons, prepare baseline `9693a0a`, then call
`checkGpu({levels:[16],forceManual:true,ticks:0,samples:20})` from the existing
`scripts/gpu-check.mjs`. Raw results are in `ios-safari-followup.json`.
