# Handoff: Cut per-frame draw cost (culling, lake reflection, shadow casters)

- **Date:** 2026-12-20
- **Role:** Gatewright
- **Issue / PR:** opened with this branch
- **Branch:** claude/project-thread-b41vup

## What I changed

- **Skinned models are frustum culled again.** `core/00-model-loader.js` adds `skinBounds(o)`, which every model setup now calls in place of `o.frustumCulled = false` (hero, Warden, Nyxara, Vesthra, Cinderwing, raid dragons, mounts, crawler, gravebelly, shambler, godlings, Oni, Minotaur, hydra, Rot Sovereign). Three r128 culls a skinned mesh by its raw geometry sphere, which ignores the skeleton and is about 100x off on the Mixamo rigs. `skinBounds` measures the sphere once from the skinned rest pose (400 vertices through `boneTransform`) and grows it by `SKIN_REACH` = 3.2. The geometry is shared by clones, so it runs once per model. The wisp cage (not skinned) culls normally too.
- **The lake reflection renders only the lake's window.** `world/moat/12-water.js` adds `lakeWindow(camera)`: the screen rectangle of the lake's rim, padded for ripples. The loop (`core/53-loop.js`) gives the mirror camera a matching `setViewOffset`, renders into the bottom-left corner of `reflRT` at the same texel density, and the water shader maps into that corner (`uWin`, `uFill`). The mirror camera now culls everything the lake cannot show, and fills fewer pixels. Resolution is unchanged (half).
- **Shadow casters whose shadow cannot reach the screen skip the shadow pass.** `render/56-graphics.js` keeps the casters it tags at start (`CASTERS`) and `skinBounds` keeps the model ones (`MODEL_CASTERS`). Each frame, before the main render, `cullCasters` tests the caster's sphere, the sphere halfway along its shadow and at the shadow's tip (the low moon throws a shadow `height / MOON_DIR.y` long) against the camera frustum, and sets `castShadow` to match. Hidden objects are skipped.

Behaviour changes to call out: none intended. The reflection, shadows and models should look the same.

## How I tested it

Headless Chromium (SwiftShader), 1280x720, Enhanced graphics, Raw view, seeded `Math.random`, wrapping `renderer.render` and `shadowMap.render` to count draw calls and triangles per pass. Free play, game paused for the count. Spawn view (the lake is in view, so the reflection runs):

| Pass | Before calls | After calls | Before triangles | After triangles |
|---|---|---|---|---|
| Lake reflection | 582 | 208 | 312k | 212k |
| Main scene | 543 | 540 | 311k | 221k |
| Shadow map | 366 | 218 | 217k | 124k |
| **Frame total** | **1,496** | **971** | **839k** | **557k** |

During a wave (`startWave()`), the totals went from about 1,530 calls and 1.33M triangles to about 985 calls and 0.6M to 0.75M triangles (creep positions vary run to run).

- Culling safety: for every model GLB, played every clip at 17 points and measured how far animated vertices reach past the rest-pose sphere. Worst was 2.8x (hydra rage heads on `lunge`), hero 2.4x on `hookthrow`; hence 3.2. In game, walked the hero round the lake through a wave for 40 s and checked every visible skinned mesh every frame: 2,664 checks, 1,956 culled, 0 culled while any of its vertices was on screen, 0 shadows dropped while the shadow could reach the screen.
- Screenshot diff, before and after, same spot: the reflection, shadows and models match; the only differences are grass sway and ripple timing.
- Cost of the caster check: about 0.13 ms a frame on the slow test CPU (4,700 tagged casters, most of them in hidden worlds and skipped).
- `python3 tools/build.py` passes at 419.5 KB gzip of the 420 KB budget (+1.1 KB).
- I could not measure frame time on a real GPU. SwiftShader timings are not meaningful.

## What is left

- Frame time on real hardware is unmeasured. Use the app preview with `#debug` and compare before and after.
- `SKIN_REACH` is one number for every model. A per-model value (most need 1.3 to 2.2) would cull tighter.
- What still fills the reflection: the grass (about 61k triangles, never culled) and skinned models near the lake. Skinned reflections are visible (the Warden at the gate shows in the water), so I did not drop them.
- The moat is about 1,170 separate meshes and 264 materials; merging static props by material is the next big cut in draw calls, for every pass.
- Reflection resolution and update rate are unchanged. Dropping to a third of the resolution is an option to try on a real GPU.
- ASCII and Split views (the gameplay mask passes) benefit from the culling but were not counted separately.

## Notes for the next agent

`THREE.PerspectiveCamera.setViewOffset()` also sets `aspect = fullWidth / fullHeight`, so pass the real aspect as `fullWidth`. A model mesh that sets `castShadow` after `skinBounds(o)` is not in `MODEL_CASTERS`, so set `castShadow` first.
