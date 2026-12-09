# Test report — RIPPLE Chapter 01

Environment: Node 20 headless for logic; Chromium headless shell (SwiftShader software WebGL, 390×844) for visual/UI smoke tests.
No physical phone was available, so **real-device frame rate was not measured** (software GL ran the game and the video recording,
but its fps says nothing about a phone GPU).

## 1. Solution verification (`npx tsx scripts/verify.ts`)
Every level has a recorded action list found by a look-ahead solver that simulates on cloned deterministic worlds. Each list is
replayed from scratch against the shipped level data; the replayed score must equal the recorded one and the 3-star conditions must hold.

| Level | Name | Min | Verified score | Stars | Actions | Notes |
|---|---|---|---|---|---|---|
| 1-1 | First Ripple | 20 | 35 | ★★★ | 4 | combo ×3 |
| 1-2 | Two Become One | 30 | 50 | ★★★ | 5 | combo ×4 (see caveat) |
| 1-3 | Swap Meet | 20 | 42 | ★★★ | 8 | 1 merge, 1 swap, nothing lost |
| 1-4 | Right Size | 40 | 84 | ★★★ | 11 | colour swap fixes the oversize ball |
| 1-5 | Calm Corner | 40 | 73 | ★★★ | 5 | 1 merge, coins kept |
| 1-6 | Chain Reaction | 50 | 102 | ★★★ | 8 | 2 merges → tier 3 |
| 1-7 | Fish Run | 100 | 169 | ★★★ | 9 | nothing lost |
| 1-8 | Hop Hop | 40 | 71 | ★★★ | 9 | combo ×3, nothing lost |
| 1-9 | Gather & Scatter | 50 | 102 | ★★★ | 8 | 2 merges, swap, nothing lost |
| 1-10 | Stillwater | 70 | 140 | ★★★ | 9 | combo ×6, nothing lost |

Raw output: `docs/solution-verification.json`; solutions: `scripts/solutions/*.json`. Result: **all 10 levels verified at 3 stars**.

## 2. Stress / determinism (`npx tsx scripts/stress.ts`) — STRESS OK
Per level: 12 random actions/second (taps plus object drops) until the level ends, then the same action list is replayed under
60 fps, 30 fps, 10 fps and a hitchy mixed pattern (144/60/11 fps frames). Checked:
* identical final score, tick count and statistics in all four frame patterns (frame-rate independence);
* no NaN / duplicate body ids; speed never above the 6 u/s cap (no tunnelling at the fixed tick);
* ball conservation `alive = initial − merges − captured − lost` (no duplicate merges, no vanished balls, no double capture);
* random spamming scores ≈ 0 and loses most balls — spam is not a winning strategy, aimed taps are.

## 3. Visual / UI smoke tests (Chromium, `docs/screenshots/`)
Home with interactive pond, level map, briefing with 3 star conditions + loadout, HUD (score bar with star markers, timer ring, live
star chips, tool tray), wave propagation after a tap, capture, result with stars / unlock card, finale with bomb + fish + rings.
No console errors or page errors in the final run. Bugs found and fixed during these runs: hole-colour uniform crash on level load,
invalid SVG path on the level map, blocky cloud reflections (hash function), milky shallow water (colour/absorption retune).
Emoji glyphs show as empty boxes in the screenshots only because the headless browser has no emoji font.

## 4. Balance findings from solver playtests
* Raw 1/3/7/15/31 scoring let combos out-score merges → rebalanced (see README).
* Raw wave force produced almost no net push (the trailing trough pulled balls back); a wave-momentum term (∝ amplitude²,
  along propagation) plus a soft acceleration cap gives readable pushes: an L1 ball moves ≈ 2 units for a tap 1.5 u away,
  ≈ 1 u at 2.5 u, ≈ 0.6 u at 4 u; an L4 ball about 40 % of that.
* Object strengths tuned with `scripts/calib.ts` (bomb ring reduced, fish speed 2.0 u/s for 2.6 s, crater amplitude −0.6).

## 5. Known limitations (honest list)
* The solver is greedy and short-sighted, so stored solutions are short (4–11 actions) and thresholds are anchored to what it
  could verify. A skilled human can very likely beat the 3-star thresholds with more elaborate plans — expect levels to be
  on the easy side for experts; thresholds are plain data and easy to tighten.
* Level 1-2 is meant to teach merging (four L1 → L3 is worth 80), but the solver never found a merge route there; the verified
  3-star line is the combo route (50). The merge route is plausible but **unproven**.
* No human playtesting, no physical-device performance data, no audio listening tests (sound is synthesised; levels were set by ear-free design).
* Frog/fish/bowling/duck/sponge behaviours were verified by calibration scripts and the stress test, but only bomb + fish + rings were
  inspected visually.
* The three reference repositories could not be cloned in the sandbox; only their published techniques were used (see `SOURCES.md`).
* Service worker / PWA manifest are not included: the build is a single self-contained `index.html`, which already works offline.
