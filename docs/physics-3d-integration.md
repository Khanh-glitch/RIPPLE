# RIPPLE native-main gameplay parity

This update is a presentation-only port for the production standalone game at `ff93778d75ef7ffe005aae66dbf9e4e5c2465ded`.

- UI direction: `ripple-physics-game-development.zip`, SHA-256 `7bc3f707ef97cf0f116dcdceb3b21a383baa7eaff21fd9bc670abd2b93158e1d`. Only the portrait typography, colors, rubber/glass controls, and heads-up presentation are applied to the original DOM. The donor's state controller, camera and controls are not shipped.
- Models: `implement-3d-in-ripple (1).zip`, SHA-256 `2a0fa926ede4c57819ffa2401a725c43a2e87143cc14da2cf0bf1d06a2f1c23f`. The seven actual meshes are packed from their model source. The original renderer still calls the same object draw hook with its physics-derived position, radius, yaw and clipping. The fallback and tray use views rasterized from the same geometry.

`npm run build:offline` still invokes `node scripts/build-offline.cjs`. `npm run build` uses the same entry; `npm run dev` builds it and serves a preview. The production artifact is `dist/index.html`. The original standalone player has just one new presentation-only assignment for the timer ring. Its world creation, actions/conditions, input mapping, frame loop, visibility handling, objectives, level/Water Lab routes, sound dispatch and save keys match the original.

## Verification

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build:offline
npm run test:revision2
git show ff93778:dist/index.html > old-main.html
# With Playwright and Chromium:
node scripts/verify-native-parity.mjs old-main.html dist/index.html qa-native-parity
```

The browser comparison drove the original buttons and canvas pointer input across all 11 puzzles and all seven sandbox tools, including hold/move/up, ignored gameplay keys, pause, objectives, quick restart, hiding the page, refill and settings. Its virtual-frame runs produce 119 equal snapshots, 162 equal world events, 65 identical input calls and 6,219 matching advance calls at each of the desktop and mobile viewports. The separate real-frame test checks actual touch, 2-coin duck placement, seven previews, WebGL2 and a forced Canvas2D fallback, all offline. Real device frame-rate was not measured. Headless engine replay passes 44 runs and earns all 33 stars.

- Desktop trace SHA-256: `9d9134958ae97c0f583de5c207b434f05ef7f79c2d6143c16107a32b745c3855`.
- Mobile trace SHA-256: `861e9559d0e2ca1c04ea5dd5cc4d123478f186afe656f53410ef0bd2c1ca2220`.
- Baseline offline HTML SHA-256: `7d104c711213e4bc52a476938636be9e7d7b342e6052b1c17e61ba0fb499690a`.
- Candidate offline HTML SHA-256: `535b8cef454b820963bf40883d443ced1d544e18e1203fd4ff95fedd8be3d7e7`.

