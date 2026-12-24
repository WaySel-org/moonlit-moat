# Handoff: the Creep and Frost Hydra models

- **Date:** 2026-12-17
- **Role:** Bestiary Keeper
- **Issue / PR:** see the PR for branch `claude/hydra-frost-creep-models`
- **Branch:** claude/hydra-frost-creep-models

## What I changed
- `assets/mythics/hydra-creep.glb` (2.21 MB, lazy): the Mire Mother. Low (2 m), long and crocodilian, with five
  thick necks fanned out and two hidden rage heads. It has the same 8 clips as Fire. Its `lunge` is the Mudslide
  belly slide.
- `assets/mythics/hydra-frost.glb` (2.65 MB, lazy): the Rime Bloom, with broad ice-petal frills. Same 8 clips. Its
  `lunge` is the Comet Charge S-wave skim.
- `actors/creeps/25l-hydra-glb.js`:
  - One `HY_KINDS` entry per brood (asset, scale, trunk offset, mouth offsets, night lift, walk speed, ability ->
    clip map), and one loaded template per asset.
  - Frost's Comet Charge has no `dash` flag, so its cue marks the skim start (`kact.hyDash = 0.65`).
  - **Bug fix for all broods, Fire included:** head bones are now looked up by the glTF loader's spelling
    (`THREE.PropertyBinding.sanitizeNodeName`: `head1.L` -> `head1L`). Before this fix, only the crown's
    `c.heads` followed the model, and the other six heads shot from the hidden block figure's spots.
- `tools/build.py`: the lazy assets `hydraCreep` and `hydraFrost`.

## How I tested it
- `python3 tools/build.py`: first load 418.0 KB of 420 KB.
- Played the local `dist/` served with the prod headers (CSP), using dist-only test hooks. For both broods:
  - lazy load
  - walk
  - all 7 heads following the mouths
  - the sprint clip (Mudslide or Comet Charge)
  - rage, with the rage heads shown
  - hurt
  - death and the slain banner
- Re-checked Fire: it loads, and all 7 of its heads now follow.
- The only console errors were `ERR_CONNECTION_RESET`s on unrelated GLBs, from the single-threaded local test
  server.

## What is left
- Not merged and not deployed: this waits on Wasay's go.
- These tuning numbers were set from the model's measurements, not from long play: `scale`, `trunk`, `mouth`,
  `lift` and `walk` per brood. Re-check after a few real fights, especially Creep's `lift` (night readability) and
  Frost's `walk`.
- One of each brood can be awake at a time (one template per asset). That matches the Ninefold's one-at-a-time
  waking.

## Notes for the next agent
- The modelling logs, with every command and gate, are in the character folder (`moonlit-characters/hydra/models/README.md`,
  `hydra/game/README.md`). They also list what did not carry over from Fire:
  - Frost's necks were rooted over the hips. `neck_shear.py` fixed that.
  - Frost's frills join each side's head pair. `rig_hydra.py --pairs` handles that.
  - Creep's legs and belly needed `--leg-h` / `--back-span`.
  - Creep and Frost heads face forward, which needs `--face-out 0.3`.
  - Creep's snouts came out short. `snout_stretch.py` fixed that.
- Bone names with dots: any new glue that looks bones up by name must use the sanitized name.
