# Handoff: Fire trail no longer freezes the game; ground fire instanced

- **Date:** 2026-12-16
- **Role:** Gatewright
- **Issue / PR:** opened with this branch
- **Branch:** gatewright/fire-trail-perf

## What I changed

- **The freeze (2026-12-20).** `render/22-fireworks.js`: the hero's fire patches no longer trigger hit-stop or screen shake when they damage an enemy. `damageCreep` and the boss damage functions set `G.hitstop` on every hit, and the loop zeroes the game step while it is above zero. A trail of patches bites many times a second, so the freeze-frames chained and the game crawled or stood still. `updatePatches` now saves `G.hitstop` and `G.shake` around the fire's `damageEnemy` calls and restores them.
- `render/22-fireworks.js`: ground fire patches (the Ashwing Wyrm's trail, Ember Heart rolls, drake breath, Warden's Leap dive, Cinderwing's fire) no longer get a mesh and a material each. Every patch is one instance in one of two shared `InstancedMesh` layers, `patchFriend` and `patchFoe`. A per-instance `aFade` attribute carries the fade and flicker. `clearPatches()` replaces the three copies of the remove-and-dispose loop.
- Live patches are capped at 96; the oldest gives way.
- Friendly patches that bite on the same frame share one `liveTargets()` scan.
- `render/36-gameplay-mask.js`: the two layers are tagged once instead of tagging each patch every frame.
- `world/43-world-system.js`, `actors/bosses/21-cinderwing.js`: use `clearPatches()`.

Behaviour changes to call out: a patch now expires before its last-frame damage rather than after it (one frame). The fire layers draw after other transparent surfaces (`renderOrder = 1`). Past 96 live patches the oldest disappears early. Damage, radius, lifetime and look are otherwise unchanged.

## How I tested it

- The freeze: stepped frames with an Ember Heart style trail (nine patches a second) laid over six moat creeps. Before the fix about a third of all frames were frozen and game time ran at about 65% speed, at 60, 30 and 20 FPS alike. After it, frozen frames and game speed match the same crowd with no fire (97%). Fire still damages and kills, and a sword strike still gives its freeze-frame.
- `python3 tools/build.py` passes at 418.4 KB gzip of the 420 KB budget.
- Stepped the frame loop by hand in the app preview with `#debug`, alternating blocks with and without fire to cancel drift. 90 patches: before, +124 draw calls and about +3 ms of frame time; after, +2 draw calls and no measurable time.
- Ran a full Ashwing Wyrm raid with the hero standing in the trail: two strafes, burning applied, no exceptions.
- Checked the cap (200 requested, 96 live), expiry, Raw view, and the ASCII view's friendly and hostile mask colours.

## What is left

- Other damage over time on enemies (anything that calls `damageEnemy` on a timer) has the same hit-stop problem if it ticks often. I only changed the fire patches.
- The freeze was worst on bosses, whose damage functions set a longer hit-stop (0.04 to 0.06 s) than creeps (0.03 s). I measured creeps only.
- Measured in the opening view: about 1.47 million triangles in the main pass and the same again in the lake reflection, at roughly 510 and 550 draw calls. That, not the fire, is where the frame goes.
- The preview pane throttles the GPU when hidden and produces random 200 to 600 ms stalls with or without fire. Do not read those as game hitches.

## Notes for the next agent

`p.m` on a patch is now a plain `{ position }` holder, not a mesh. Anything new that needs a ground decal in bulk can copy the layer pattern. Mire pools in `46k-myth-kits.js` still use six pooled meshes and were left alone.
