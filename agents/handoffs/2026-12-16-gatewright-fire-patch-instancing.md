# Handoff: Ground fire drawn as two instanced meshes

- **Date:** 2026-12-16
- **Role:** Gatewright
- **Issue / PR:** opened with this branch
- **Branch:** gatewright/fire-trail-perf

## What I changed

- `render/22-fireworks.js`: ground fire patches (the Ashwing Wyrm's trail, Ember Heart rolls, drake breath, Warden's Leap dive, Cinderwing's fire) no longer get a mesh and a material each. Every patch is one instance in one of two shared `InstancedMesh` layers, `patchFriend` and `patchFoe`. A per-instance `aFade` attribute carries the fade and flicker. `clearPatches()` replaces the three copies of the remove-and-dispose loop.
- Live patches are capped at 96; the oldest gives way.
- Friendly patches that bite on the same frame share one `liveTargets()` scan.
- `render/36-gameplay-mask.js`: the two layers are tagged once instead of tagging each patch every frame.
- `world/43-world-system.js`, `actors/bosses/21-cinderwing.js`: use `clearPatches()`.

Behaviour changes to call out: a patch now expires before its last-frame damage rather than after it (one frame). The fire layers draw after other transparent surfaces (`renderOrder = 1`). Past 96 live patches the oldest disappears early. Damage, radius, lifetime and look are otherwise unchanged.

## How I tested it

- `python3 tools/build.py` passes at 418.3 KB gzip of the 420 KB budget.
- Stepped the frame loop by hand in the app preview with `#debug`, alternating blocks with and without fire to cancel drift. 90 patches: before, +124 draw calls and about +3 ms of frame time; after, +2 draw calls and no measurable time.
- Ran a full Ashwing Wyrm raid with the hero standing in the trail: two strafes, burning applied, no exceptions.
- Checked the cap (200 requested, 96 live), expiry, Raw view, and the ASCII view's friendly and hostile mask colours.

## What is left

- I could not reproduce a full freeze from the fire trail on a Mac. Patches were a small cost there, so if a Windows laptop still freezes during the wyrm's fire, the cause is elsewhere. The first suspect is the one-off shader compile when the raid dragon's model first appears.
- Measured in the opening view: about 1.47 million triangles in the main pass and the same again in the lake reflection, at roughly 510 and 550 draw calls. That, not the fire, is where the frame goes.
- The preview pane throttles the GPU when hidden and produces random 200 to 600 ms stalls with or without fire. Do not read those as game hitches.

## Notes for the next agent

`p.m` on a patch is now a plain `{ position }` holder, not a mesh. Anything new that needs a ground decal in bulk can copy the layer pattern. Mire pools in `46k-myth-kits.js` still use six pooled meshes and were left alone.
