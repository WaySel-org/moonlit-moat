# Handoff: Adaptive resolution

- **Date:** 2026-12-22
- **Role:** Gatewright
- **Issue / PR:** opened with this branch
- **Branch:** claude/adaptive-resolution

## What I changed

- `core/00-bootstrap.js`: `DPR` is now `let`, and `DPR_MAX` keeps the starting value (the device ratio, capped at 1.5).
- `render/13-ascii-pass.js`: `setDpr(v)` sets the renderer's pixel ratio and the ASCII line width, resizes every render target, and rebuilds the glyph atlas so ASCII cells keep their on-screen size.
- `core/53-loop.js`: `adaptDpr()` runs at the top of each frame. Over each 2 s of frames:
  - Slower than 50 fps (average frame over 20 ms) drops the drawing resolution by 0.25, down to 0.75 at least.
  - Faster than 57 fps for `dprNeed` windows in a row raises it by 0.25, up to `DPR_MAX`. `dprNeed` starts at 3.
  - A raise followed by a drop within 4.5 s doubles `dprNeed` (up to 48), so a device on the edge settles instead of flickering.
  - Frames over 250 ms (tab switches, preview stalls) are skipped.

Behaviour change to call out: on a device that can't hold 50 fps, the picture gets softer until it can. A device that holds 50 fps never changes.

## Why resolution

Measured on Wasay's MacBook (A18 Pro, Chrome, battery in Low Power Mode, frame cap off) on main after PR 79. Switching off one thing at a time:

| Scene | Main | Resolution 1.0 | Shadows off | Reflection off | Bloom off |
|---|---|---|---|---|---|
| Lake | 96 fps | 131 fps | 121 fps | 112 fps | 101 fps |
| Wave | 84 fps | 108 fps | 98 fps | 99 fps | 86 fps |

That Mac holds 96 fps, so it never drops resolution. The gain is for slower devices.

## How I tested it

In headless Chromium at 400x240 with device scale 1.5, I faked the frame timestamps:
- 33 fps stepped the canvas down from 600 to 300 px wide (1.5 to 0.75).
- 62 fps climbed it back a step every 3 windows.
- No console errors.

`python3 tools/build.py` passes at 419.8 KB of 420 KB.

## What is left

- Not tried on a phone or a slow laptop, where it matters.
- Shadows are the next cost (about 25 fps by the lake). PCF instead of PCF soft, a 1024 map, or a ladder step that turns shadows off below the lowest resolution would cut it, but each changes the look.
- Loading stalls under 250 ms can drop a step at start. Fast machines climb back within about 6 s a step.
