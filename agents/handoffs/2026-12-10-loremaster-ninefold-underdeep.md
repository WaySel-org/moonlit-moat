# Handoff: the Ninefold side story and the Underdeep (2026-12-10)

**Branch:** `ninefold/underdeep-unlock`, built on `bestiary-keeper/ninefold-hydra-broods` (PR #71) merged with `main`.
It needs #71: the three broods are what the chain is built on.

## What is in
- `src/systems/world/underdeep/46s-ninefold.js`: the side story's unlock chain.
  - Seven found memories (scale-stones) in the moat, the Veil, Ashfall, Neon Verge and Veyra.
  - Brood lines (wake, signature, rage, fall), shown as a tip and over the hydra's head.
  - Wound-pearls: each brood drops one the first time it falls.
  - Nail-stones: Ashfall churchyard (green), Neon Verge west streets (gold), the moat lake shore on an Aurora night (blue).
  - The Choir of Wounds in the Veil: strike three heads on the lake so all are lit at once (6 s each).
  - The drowned moon in the lake, which opens the Underdeep.
- `src/systems/world/underdeep/46s2-underdeep.js`: the Underdeep as a side world (no shard), with mission 1, The Upside-Down
  Moon, the Pearl Bed, and an entry in the World Gate list.
- Shared code touched: `ui/28-hud.js` gains an `it.kind === 'nine'` prompt. The file wraps `wakeMythic`, `mythicDied`,
  `playerStrike`, `nearestInteract`, `interact`, `chapterText`, `renderWorlds` and the hydra kits' `rage` and signature,
  always calling the original first.
- State: `G.story.prog.ninefold`, saved with the story. A new game clears it.

## Tested (in `#debug` free play, with saving blocked)
Every step end to end: memory pick-up, all four brood lines, the pearl drop and pick-up, all three placings (including the
Aurora gate), the Choir, the gate, mission 1, the Pearl Bed prompt, and travel through the World Gate list. No console errors.
Build: 417.8 KB of the 420 KB first-load budget.

## Not done
- A full run at normal speed. The Choir's 6 s window on foot needs a real try.
- Missions 2 to 6 and the Lerna raid (design in `moonlit-characters/hydra/LORE.md`).
- Pearls on the ground are not saved: if you leave before picking one up, the brood drops it again next time.
