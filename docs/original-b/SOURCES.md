# Sources, references & licences

Repositories inspected first (all licence-checked on their GitHub pages; all MIT):

| Source | Licence | What was used |
|---|---|---|
| [evanw/webgl-water](https://github.com/evanw/webgl-water) | MIT (Evan Wallace) | Technique only: heightfield wave equation with velocity/average-neighbour update, normals from the field, caustics from surface curvature. Re-implemented (CPU simulation so gameplay can read it; no code copied). |
| [Aureliengmz/clearwater](https://github.com/Aureliengmz/clearwater) | MIT (Aurélien) | Technique only: Beer–Lambert absorption, Schlick Fresnel, refracted seabed lookup, adaptive resolution. Its FFT ocean / float render-target approach was **not** adopted: gameplay needs CPU-readable waves and mobile-safe half-float textures. |
| [skywalkerqqq/water-three-js](https://github.com/skywalkerqqq/water-three-js) | MIT (skywalkerqqq) | Technique only: Fresnel + sun glint shading structure, procedural sky/caustics ideas, procedural-audio approach. |

Because only techniques were taken (no source files), no third-party source is vendored; credit is given as courtesy.
These repositories could not be cloned/run in the sandbox environment, so their pages/READMEs were reviewed instead.

Runtime dependencies
* three.js (MIT) — rendering, PMREM environment, PBR materials.
* React 19, Vite, Tailwind CSS 4 (MIT).
* Fredoka variable font via `@fontsource-variable/fredoka` (SIL OFL 1.1) — bundled, works offline.

Assets: none external. All 3D toys are procedural geometry; the seabed, sky and caustics are shader code; all audio is
synthesised live with WebAudio; decals are drawn to canvas at runtime; emoji in the UI come from the user's system font.

Design references (principles only, nothing copied): Plants vs. Zombies (loadout + finite in-level resource +
progressive unlock), Suika/2048-style merge puzzles (tiered merge value), casual physics puzzlers (anticipation,
near-miss motivation, one-input onboarding).
