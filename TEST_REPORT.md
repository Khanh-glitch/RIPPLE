# Revision 2 - verification

## Engine: PASS
`node scripts/verify-revision2.cjs`: 11/11 campaign levels, 3 stars each, 33 total stars. 44 replay runs: 60 fps, 30 fps, 10 fps, mixed/hitch schedule. Same result, tick, score, stats and unresolved count across all four schedules for each level. Checked finite body positions/velocities, nonnegative coins, ball accounting and availability of all replay objects under actual campaign unlock and loadout rules. Six levels require tool assists; seven recorded solutions use tools. Recorded solutions use six distinct tool types; duck remains optional. Four replays end with one unresolved ball permitted by their objective design; these are not no-loss/clear-all proofs.

Reproduction: `node scripts/verify-revision2.cjs`. See `docs/revision2-verification.json`, `docs/revision2-qa/engine-log.txt`, and `scripts/solutions/` for exact actions.

## Standalone browser: PASS for tested Canvas2D path
Chromium headless, viewport 430 x 900, Vietnamese locale. Loaded the generated single HTML via Playwright set_content because file and local URL navigation were restricted in the test environment. Verified home, level brief, gameplay, real pointer input, pause, level map, sandbox object drop (duck added and 2 coins spent), level 1 three-star result using deterministic engine replay, then unlocked level 2. No JavaScript or console errors observed. Screenshots and browser log in `docs/revision2-qa/`.

## Not verified
WebGL2 context unavailable in this browser environment, so native 3D shader execution and visual quality are unverified. The screenshots are fallback mode only. npm dependency install was blocked; original Vite React/Three client was not built. Real-device mobile FPS, thermal limits, audio/haptic behaviour, browser local-file navigation and persistence after browser restart have not been verified. No independent human playtest yet. The 44 replay runs are deterministic solution tests, not 44 human playtests or random spam stress tests.
