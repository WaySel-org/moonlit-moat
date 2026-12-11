# Handoff: Automatic quality for slow GPUs

- **Date:** 2026-12-11
- **Role:** Gatewright
- **Issue / PR:** not opened yet
- **Branch:** gatewright/auto-quality

## What I changed

- `core/00-bootstrap.js`: the renderer is created before the graphics choice so the game can read the GPU name. With no saved choice, a software renderer or an old Intel "HD Graphics" chip now starts in Classic. A saved Enhanced or Classic choice always wins. Adds the render scale `RS`, the shared `QUAL` state, and a wrapper so every `PointsMaterial` shrinks with the render scale.
- `render/56-graphics.js`: the governor. It averages frame time over 1.5 second windows and walks a six-step ladder: scene resolution 100% to 50%, shadows redrawn every other frame, a half-size shadow map, then the lake reflection every other frame and off. It steps back up after 12 seconds of smooth frames, and waits longer each time a step up has to be undone.
- `render/13-ascii-pass.js`: `sizeTargets()` sizes the scene, mask and reflection targets from `RS`. The canvas and the glyph pass stay at full size.
- `core/53-loop.js`, `ui/51-renderer-controls.js`: the loop feeds the governor and honours the thinned reflection.
- `src/index.html`: a "Lower detail when frames run slow" checkbox in the Renderer panel (on by default, saved as `moonlit-moat.autoq`).
- `core/54-debug.js`: `gfxQuality()`, `gfxSetLevel(n)` and `gfxGovern(ms)` on `MM_DEBUG`.

Behaviour changes to call out: integrated and mobile GPUs start at ladder step 2 (70% scene resolution, shadows every other frame) and climb if frames are smooth. Old Intel chips and software renderers default to Classic. Other GPUs start exactly as before.

## How I tested it

- `python3 tools/build.py` passed at 412.1 KB gzip of the 420 KB budget.
- In the app preview with `#debug`: no console errors in Raw and ASCII at steps 0 and 5; fireflies and fireworks keep their size at 50% scale.
- Drove `gfxGovern` with synthetic frame times on a fake clock: steps down when slow, settles when frames recover, steps up after sustained smooth frames, drops back and holds when the step up was too much, ignores isolated hitches, stops at the floor and shows the Classic tip once.
- Capped frame rate (30 ms at every step): two steps down, no gain, detail restored and governor locked for 180 seconds.
- Checked the GPU name rules against sample Windows strings (Intel UHD, old Intel HD, Iris Xe, AMD integrated, NVIDIA, SwiftShader, Microsoft Basic Render Driver, Firefox's generic Intel name).

## What is left

- Nothing here was measured on a Windows laptop. The preview pane caps at about 30 FPS, so it cannot show a real gain. The thresholds (21 ms slow, 17.6 ms smooth) and the ladder need a pass on target hardware.
- The triangle load is unchanged: no lower-detail models, and the shadow, mask and reflection passes still draw full meshes.
- Shader compile hitches on first sight are unchanged.

## Notes for the next agent

Point sprites are sized from the canvas by three r128, so anything drawn with its own `gl_PointSize` must multiply by `uRS`. Shaders that read `gl_FragCoord` inside the scene pass must divide by the scene target size (`waterU.uRes`), not `postU.uRes`. Firefox hides the real Intel model, so it never defaults to Classic by name.
