# Development archive

This branch keeps RIPPLE's verification scripts, recorded solutions, research, capture assets, original React/Three client and procedural asset authoring pipeline. It was split from `main` at `f67abfe` before the runtime directory cleanup.

The current game lives on `main`. This archive keeps the old paths so its historical checks and asset generators remain reproducible; it is not a second production runtime.

- `docs/`: research, verification results, screenshots and showcase material.
- `scripts/verify-*`, `scripts/solutions/`: game and browser checks and recorded inputs.
- `scripts/build-asmr.cjs`: audio authoring pipeline.
- `scripts/pack-native-models.ts`, `src/render/models.ts`: procedural geometry and animation baking.
- `src/App.tsx`, `src/ui/`, `src/render/engine.ts`: previous React/Three client.

Use this branch's original README for its build and verification commands. To export the native runtime assets after rebuilding `dist/index.html`:

```sh
node scripts/export-runtime-assets.cjs dist/index.html ../runtime-assets
```

Copy the resulting `toys.json` and `stillwater.webp` into `src/assets/` on `main`, then rebuild there. Tests and reports belong on this branch; keep only shipped runtime code, assets, build/serve essentials and required notices on `main`.

## Checking the current runtime

`runtime-review/` contains the cleanup verification and portable bundle comparisons for the new `main` layout. See its README to compare the archived baseline against a build from `main`, without adding tools or reports to `main`.
