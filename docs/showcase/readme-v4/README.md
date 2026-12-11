# README showcase · Stillwater & Breeze

Fresh captures of RIPPLE at `d2eee34bb5de2c4f39736656c5160a70bd3b8ea8`.
This set replaces the README's older runtime screenshots while retaining its original logo,
cream/teal/coral palette, phone cover and editorial section treatment.

## What is real gameplay

- Nine published motion loops: merge/capture, fish, frog, bomb chain, bowling/sponge,
  sailboat, windbreak, drift anchor and parachutes.
- A separate 1080 × 640 garden still shows the integrated rocks, islet, timber, reeds,
  lily pads and lotus. It is a composed Water Lab scene using the actual terrain and renderer.
- Stillwater, Breeze, Water Lab and chapter-map images retain the actual interface.
  The chapter map is scrolled to Breeze; save progress is preseeded to make every scene accessible.
- The cover combines the original logo, newly captured native water and a newly captured
  390 × 844 phone viewport (recorded at DPR 2). The phone frame and cover typography are presentation.
- Closeups use staged toy placements, real drop/aim/use/tap/puff actions and a tighter camera.
  Physics, meshes, materials, water optics and toy behavior are unchanged.
- Source sequences advance the 60 Hz world three ticks per frame: 64 captures at 20 fps.
  `finish()` is used only for capture readback, never added to the game's frame loop.
  The event log in [capture.json](capture.json) records the actual merges, capture, three hops,
  three explosions, two anchor hooks/release and parachute puff.

## Exports and accessibility

README loops are WebP, 12 fps, generally 600 × 400 (the lead gameplay loop is 720 × 480),
with a short final hold. Lossless full-size WebP stills are selected by
`prefers-reduced-motion: reduce`. The garden is static to keep the page's download size down.
Cover and section headers have compact variants, and meaningful images have descriptive alt text.
All published assets live beside this file; the README does not depend on images hosted in an old commit.

These encoding settings apply to documentation media only. No game quality or simulation setting
was changed for this update. Silent loops are visual demonstrations; they do not represent audio recordings.

## Reproduce

Use Node.js 22+, FFmpeg with `libwebp`/`libwebp_anim`, and Playwright with a Chromium browser.
Start `npm run dev`. The optional environment variables are:

- `RIPPLE_PLAYWRIGHT_MODULE`: absolute path to an existing Playwright ESM entry point.
- `RIPPLE_TEST_CHROMIUM_EXECUTABLE`: installed Chromium/Chrome executable.
- `RIPPLE_CAPTURE_URL`: Vite URL; default `http://127.0.0.1:5173`.
- `RIPPLE_CAPTURE_DIR`: output folder for source PNGs; default `../readme-capture`.

```sh
node scripts/showcase-capture.mjs
node scripts/showcase-export.mjs
```

Capture a single closeup with `node scripts/showcase-capture.mjs sail`.
Capture UI stills only with `node scripts/showcase-capture.mjs stills`.
`RIPPLE_CAPTURE_STILLS=map` restricts that pass to the chapter map.
Export just one sequence with `node scripts/showcase-export.mjs motion sail`;
`design` exports the UI stills, cover and section assets.

The exporter reads the original brand mark, button, architecture diagram template and
Be Vietnam Pro font from Git object `6b86b122244390388681da6b79deaac6f9143132`.
Its font licence remains at `docs/showcase/readme-v3/authoring/BeVietnamPro-OFL.txt`
in that archived revision. A shallow checkout may need to fetch the archived revision first.
The source PNG sequences remain outside the repository.

## Review

Local Markdown render checks cover 1200 px and 390 px viewports, media decoding,
internal section anchors and horizontal overflow. These are documentation checks,
not device-performance benchmarks or a pixel-identical rendering of GitHub's UI.
