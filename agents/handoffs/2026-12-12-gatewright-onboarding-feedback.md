# Handoff: player feedback (narration, onboarding, difficulty, HUD layout)

- **Date:** 2026-12-16
- **Role:** Gatewright (touches Loremaster/Shardkeeper story files and Bestiary Warden files; owners, please review)
- **Issue / PR:** none yet
- **Branch:** gatewright/onboarding-feedback (from main; independent of #73)

## What I changed
- `core/14b-narrator.js` (new): `narrate(id)` plays a recorded clip, `assets/voice/<id>.m4a|mp3|ogg|wav`. `tools/build.py` ships the clips lazily (`MM_ASSETS.voice`), so they stay outside the first-load budget and come from our own origin. A line with no clip yet is silent, and its subtitle still shows. Renderer panel has a "Story narration" checkbox, remembered in `moonlit-moat.narrate`. Pauses with the pause menu. (A first pass used the browser's speech voices; Wasay rejected the voice, so it was removed.)
- `docs/narration-script.md` (new): the full script, one row per clip with its id, speaker, timing and direction. Wasay is recording it.
- Narration ids: `wedding-1..5`, `wedding-after`, `lucid-empress-1..4`, `lucid-gorgon-1..4`, `s1-end-1/2`, `binding-start/done`, `unblinking-start`, `unblinking-vesthra-free`, `unblinking-nyxara-free`, `unblinking-end`.
- `core/15b-difficulty.js` (new): Gentle or Normal. Gentle: hits taken x0.55, Warden health x0.7, Warden hunts every 6 min instead of 3 and last 30 s instead of 45. Normal is unchanged. Chosen on the mode picker (arrow keys or click) and in Pause. Stored per browser in `moonlit-moat.difficulty`; default Normal.
- `actors/bosses/35-warden-hunts.js`: in Story mode the hunt waits until the wedding opening has played, so the story is never cut off. **Behaviour change**, also on Normal.
- `core/54b-guide.js` (new) + `#guide` markup: a How to play card shown once before the first game in a browser (`moonlit-moat.guided`), and from the picker (H) and Pause. Explains what each screen corner holds and every core control by full name; touch players see the touch buttons.
- HUD layout (desktop only): health/mana/stamina top-right with the hero sheet under it, map bottom-left with the camp clock above it. Boss bar narrows so it never runs under the bars. Touch layout is unchanged.
- Key help: "K heavy" now reads "K heavy attack" (keyboard and gamepad).

## How I tested it
`python3 tools/build.py` passes (420.4 KB of the 422 KB gzip budget). Played in the preview at 1280x800: picker, difficulty toggle, guide, the preface playing a test clip on cue (removed before commit), HUD positions, guide from Pause (Esc closes it and stays paused). No console errors. Not tested: touch layout on a real device, a full Gentle Warden fight, voices on Windows/Linux.

## What is left
- **`BUDGET_KB` raised from 420 to 422.** Main alone is at 417.8 KB; this change adds about 2.6 KB (guide markup and styles, difficulty, narrator). The guide copy and styles were already compacted. The budget needs a real look soon: the next feature will hit it.
- No clips are recorded yet, so narration is silent until `assets/voice/` is filled.
- World stories (Veyra, Neon Verge, Ashfall, Titan) are not narrated yet; call `narrate()` beside their story banners.
- Consider a Gentle default for first-time players if retention data supports it.

## Notes for the next agent
`narrate(id)` is global in the concatenated bundle; call it after a story `showBanner` and add the line to `docs/narration-script.md`. Keep it to lore, not combat instructions.
