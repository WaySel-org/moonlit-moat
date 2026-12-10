# Handoff: the Ninefold, three hydra broods

- **Date:** 2026-12-09
- **Role:** Bestiary Keeper
- **Issue / PR:** see the PR for branch `bestiary-keeper/ninefold-hydra-broods`
- **Branch:** bestiary-keeper/ninefold-hydra-broods

## What I changed
- `actors/creeps/25c-mythics.js`: the single Hydra is now three broods, `hydra-creep`, `hydra-fire`, `hydra-frost`
  (`HYDRA_BROODS`: palette, size, health/speed/damage multipliers, waking environment, lore line). One block figure,
  recoloured per brood (Fire: bone crown on the centre head; Frost: a frill behind every head). `hydraWanted()` keeps one
  brood awake at a time and picks it from the environment; `G.hydraSlain` prefers unslain broods when the environment
  picks none.
- `actors/bosses/46k-myth-kits.js`: the three kits (`MYTH_KITS['hydra-creep' | 'hydra-fire' | 'hydra-frost']`) and their
  helpers (`hyd*`): barrage with coil, the sprint, mire pools, brood sacs and hatchlings, Miasma, Molten Seams, Crown of
  Fire, Comet Charge, Frozen Garden, Whiteout. `mkShot` takes an `onHit`; a kit may name a `rageAbil` that fires on
  enrage and then joins its pool.
- `actors/creeps/25-creeps.js`: godlings walk at `c.speed`; a mythic's `myth.dmg` multiplies its damage (and so its
  bounty, which follows `c.mult`); creep shots run `onHit`; `damageCreep` calls `c.onHeavy` on a heavy blow.
- `core/14-sound.js`: the brood ids share the Hydra's voice and sting.
- `content/characters/mythics/hydra-{creep,fire,frost}.json` replace `hydra.json`.

## How I tested it
Build green, first load 408.8 KB of 420 KB. Played under `deploy/headers.json` headers with `#debug`: each environment
wakes its brood, only one brood at a time, every ability fires with the right status, Regrowth measured at 1.2%/s,
2.4%/s while seams glow, 0 when closed or Rended; sacs hatch at 6 s, die to a hit, and sacs, hatchlings and pools vanish
with the Mother. No console errors.

## What is left
- Numbers are first-pass: play a real tier-4 run and tune.
- World tier 4 is always Aurora, so the Frost Hydra is always the first met. Wasay may want Fire first.
- The Fire Hydra's GLB is being built on its own branch; it should key off `type === 'hydra-fire'` and can reuse
  `c.necks`/`c.heads` (heads 5 and 6 are the rage heads, head 2 is the crown).

## Notes for the next agent
Design source of truth is `~/Claude Docs/moonlit-characters/hydra/RACE.md` (abilities, numbers and why).
