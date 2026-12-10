# RIPPLE README / Editorial review

## References

- https://github.com/mike007jd/voxel-musou
- https://github.com/Khanh-glitch/Heroes-Assemble

Both READMEs were read again for this revision. The useful patterns are strong entry imagery, an obvious play/watch action, actual game footage grouped by purpose, concise gallery captions, a consistent hierarchy for titles and links, and expandable technical material. No reference artwork, characters or copy was reused.

## Applied to RIPPLE

- Keep the approved illustrated logo and the original runtime water scene. Retain the sharp 3200 × 2000 / 1800 × 2400 covers without restoring promotional text.
- Give all five chapters consistent responsive typesetting, coral chapter numbers, cream paper, deep teal text, a cyan baseline and a small wave signature.
- Make the three navigation links into a matching set of linked tabs; keep the existing primary play button and explicit source/offline links.
- Replace the tiny toy lineup and always-visible seven-row role table with four native motion demonstrations. Keep full tool interactions in an expandable reference.
- Capture the campaign and laboratory as real interface screenshots, without side bars or captions baked into the game view.
- Keep the engineering diagram, explain concrete implementation decisions, and fold the source map, verification and build details.

## Capture provenance

Runtime source is commit 0a2ae6d3a929bf146604dc391d5fb95b5427e550, unchanged by this README revision. The Lab demonstrations are scripted arrangements in the real World, using real drop, aim and use actions. Fish and frog positions are staged before filming. The camera is tightly framed for visibility; geometry, physics, water and effects are unchanged. Captures run the simulation at 60 Hz and record every four ticks at 900 × 600 native pixels. WebP uses a 67 ms cadence and a short final hold. Each animation has a lossless still selected for reduced motion. The capture log records actual bomb explosions and a sponge squeeze charge of approximately 0.55 following the bowling drop.

Headers are rasterized at double CSS resolution using Be Vietnam Pro SemiBold, which supports Vietnamese glyphs. The bundled font's SIL Open Font License is included. Navigation is native SVG. No new AI imagery was generated.

## Validation

Local README previews at 1120 px and 390 px: every image loaded, no page overflow. Native runtime capture: zero page errors. Publication is followed by a live GitHub check of image loading and in-page links, including reduced-motion still selection. Main receives only README.md; final media, authoring sources and evidence stay in archive/development.
