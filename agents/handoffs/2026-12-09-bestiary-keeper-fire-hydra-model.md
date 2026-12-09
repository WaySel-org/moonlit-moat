# Handoff: the Fire Hydra model

- **Date:** 2026-12-09
- **Role:** Bestiary Keeper
- **Issue / PR:** see the PR for branch `claude/hydra-fire-model-e6a2aa`
- **Branch:** claude/hydra-fire-model-e6a2aa

## What I changed
- `assets/mythics/hydra-fire.glb` (2.45 MB, lazy): the Crowned Hunger, five fanned heads plus two hidden rage heads,
  8 clips (idle, walk, strike, lunge, roar, hurt, dead, rage).
- `actors/creeps/25l-hydra-glb.js`: `hydraModelUpdate()` swaps the block figure for the model on `hydra` and
  `hydra-fire`, maps the kit's abilities to clips (by wrapping `MYTH_KITS[type].abil/rageAbil/rage` once), shows the
  rage heads once necks 5 and 6 are up, and moves `c.heads` onto the model's mouths every frame so shots leave them.
- `core/53-loop.js`: calls it after `minotaurModelUpdate`. `manifest.json`, `tools/build.py`: the file and the lazy asset.

## How I tested it
`python3 tools/build.py` (405.9 KB of 420 KB). Local `dist/` served with the prod headers (CSP): loads with no console
errors; walk, barrage -> roar, multi-bite -> strike, hurt, rage (heads appear), a faked sprint -> lunge, death.
Test hooks were dist-only.

## What is left
- The broods PR (#71) is not merged. Once it is, the glue already keys off `hydra-fire` and maps Crown's Command,
  Rearing Crash, Molten Seams and Crown of Fire. Re-check the Rearing Crash timing in play after #71 lands.
- Creep and Frost broods keep their block figures until they get models on the same rig (see the character folder's
  `hydra/models/README.md` for what they need).

## Notes for the next agent
- Only one hydra model instance exists (`hyTemplate.used`); the broods wake one at a time, so that is enough.
- The paint ships on the GLB's emissive slot; the glue reads `map || emissiveMap`.
