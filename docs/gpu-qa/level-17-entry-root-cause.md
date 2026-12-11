# Level 17 green screen: actual entry-path failure

## Reproduction and cause

Baseline: `86325f09ed05b7b4a5c7732dedde79b55ea54457`, including its committed
standalone `dist/index.html`. With normal campaign progress unlocking level
17, use the actual UI: Home → Levels → 17. Before pressing Start, the entire
game disappears and the page shows only the teal background.

This was reproduced in Chromium and WebKit/JavaScriptCore. On both engines,
after clicking level 17:

| Observation | Value |
| --- | --- |
| Children of `#root` | 0 |
| Remaining canvas elements | 0 |
| Page background | `rgb(6, 48, 58)` |
| Retained WebGL context lost | false |
| WebGL error | 0 (`NO_ERROR`) |
| Browser process crash | none |

Chromium exception: `TypeError: Cannot read properties of undefined (reading 'name')`.
WebKit exception: `TypeError: undefined is not an object (evaluating 'Kt[y].name')`
(the identifier is minified). The unminified stack points to the
`missing.map(k => game.lt(OBJECTS[k].name))` expression in `Brief`.

The chapter introduced an `assist` goal whose `kind` can be `"wind"`. The
briefing treated **every** `assist` goal as an equippable toy and hid the type
mismatch with `any` and `as ObjKind`. Wind can never be selected in a loadout,
so it always entered the missing-toys list. Rendering the equip reminder then
dereferenced `OBJECTS.wind.name`. There is no wind object in the toy catalogue.
React's uncaught render error removed the whole app, including the HUD and
both canvases. This explains the reported screen and need to reload without
a GPU context-loss notification.

Level 12 already has a wind goal, but no equippable toys; its toybox/reminder
branch is not rendered. Level 17 is the first wind-goal level with a nonempty
toybox. Levels 18–20 share the invalid requirement path. Earlier graphics
checks called `playCurrent()` or rendered worlds directly, bypassing the
briefing and therefore missing this failure. Earlier GPU investigations are
not evidence that this entry-path exception was resolved.

## Fix

The briefing now narrows each `Cond` before collecting its toy requirement.
Object-use goals and **toy** assist goals remain equippable requirements;
wind assist goals remain visible in the star objectives and never enter the
toy catalogue lookup. The required list is explicitly `ObjKind[]`, with no
type assertion. Goal-label formatting also takes the actual `Cond` union
instead of `any`, so catalogue lookups must follow type narrowing.

There are no changes to shaders, render resolution, meshes, effects, assets,
wind, physics, scores, star requirements or save format. No error boundary,
reload loop, device exception or visual downgrade masks the invalid data.

## Regression checks

`scripts/brief-ui-check.mjs` runs against the built standalone game, seeds
unlocked progress only in isolated test browser storage, and clicks real
buttons. It checks level 17 first, then every level, in Vietnamese and English,
on Chromium and WebKit at a 375×667 CSS viewport and DPR 2. Each case follows:

`map → brief → play → pause → map`

The same test fails on the baseline at level 17 with the observations above.
The fixed build must retain both canvases, render wind objectives, omit wind
from equip reminders, and emit no uncaught errors or browser crashes. Level
13 additionally unequips the duck and checks that a genuine toy requirement
still produces its reminder. Every route checks the retained context for
loss/errors. Chromium passed all 40 routes (20 levels × two languages).
WebKit route details are recorded in `brief-ui-webkit-results.json` and the
combined validation summary in `brief-ui-results.json`.

TypeScript and the Vite production build are also checked. GPU, simulation,
audio and asset source files are unchanged, so the visual-quality constraint
does not depend on an approximate image comparison.

## Run

With Playwright and its Chromium/WebKit browsers installed, build the game,
start `npm run preview`, then run `node scripts/brief-ui-check.mjs`.
`RIPPLE_TEST_OUTPUT` optionally writes the JSON results;
`RIPPLE_TEST_URL` selects another served build. For existing browser/tool
installations, `RIPPLE_PLAYWRIGHT_MODULE` accepts a module path and
`RIPPLE_TEST_CHROMIUM_EXECUTABLE` / `RIPPLE_TEST_WEBKIT_EXECUTABLE` accept browser
paths. `RIPPLE_TEST_BROWSERS=webkit` selects a single engine.

WebKit here runs on Windows, not on the physical iPhone 8. The verified cause
is the cross-browser JavaScript exception and complete UI unmount, rather
than a claim about Apple's GPU driver. This entry exception reproduces the
reported whole-page green screen independently of GPU capability.
