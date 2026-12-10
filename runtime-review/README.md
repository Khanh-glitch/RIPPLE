# Runtime layout verification

The shipped game is on main at 0a2ae6d. verification.json records the structure cleanup and the checks performed against f67abfe. The original tools and asset authoring paths elsewhere on this branch are preserved as development history.

From this branch, install its verification dependencies with npm ci. Build the current main checkout separately (npm ci, npm run typecheck, npm run build there). Then run:

```sh
node runtime-review/capture-runtime.mjs dist/index.html runtime-review/work.local/before
node runtime-review/capture-runtime.mjs ../RIPPLE-main/dist/index.html runtime-review/work.local/after
node runtime-review/verify-render-parity.mjs runtime-review/work.local/before runtime-review/work.local/after
node runtime-review/verify-physics-parity.mjs dist/index.html ../RIPPLE-main/dist/index.html
node runtime-review/verify-assets.cjs dist/index.html ../RIPPLE-main/dist/index.html
```

Adjust the path to the main checkout. Point RIPPLE_CHROME at Chrome, or install Playwright Chromium once. work.local is ignored by this branch's existing *.local rule. Canvas snapshots are taken directly from each renderer; UI splash animations use wall-clock time and are kept out of the pixel comparison. Captures synchronously read back pixels, so their raw timing is not a performance benchmark.

The archived dist/index.html is the pre-cleanup baseline. Runtime pixel data, sprite frames, native model packs, audio data and physics are compared independently. The cleanup report also records the existing guide, mouse/touch drag, creature and bomb browser checks and a dependency-free server check.
