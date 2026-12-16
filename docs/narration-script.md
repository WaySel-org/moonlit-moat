# Moonlit Moat narration script: Season 1, The Broken Wedding

Record each line as its own clip and save it in `assets/voice/` with the **file name** shown (`.m4a`, `.mp3`, `.ogg` or `.wav` all work). Rebuild with `python3 tools/build.py` and the game plays a clip wherever its line comes up. A line with no clip stays silent, and its subtitle still shows, so you can record in any order.

**Recording tips**
- Phone voice memos are fine. Find a quiet room with soft furnishings, and keep the phone about a hand's width from your mouth.
- Leave half a second of silence before and after each line, then trim the rest.
- Keep each clip under the time shown where there is one. Those lines play over the opening cutscene, so they need to finish before the next subtitle appears.
- You can voice everyone yourself, or hand the bride and Warden lines to someone else.

## 1. The opening: the Moon Wedding (cutscene)

Plays once at the start of Story mode. Each line plays as its subtitle appears.

| File name | Who | Fit in | Line | Direction |
|---|---|---|---|---|
| `wedding-1` | Narrator | 5.5 s | Every hundred years, two queens of the moat are wed under a full moon. | Slow, like the start of an old tale. |
| `wedding-2` | Nyxara | 3 s | Under this moon, I keep you. | Soft, tender, a vow. |
| `wedding-3` | Vesthra | 3 s | Under this moon, I keep you. | Lower and steadier than Nyxara. |
| `wedding-4` | Narrator | 4.5 s | At the vows, the moon broke in two. | Drop your voice and let it land. |
| `wedding-5` | Narrator | 4.5 s | And the brides turned on the one sworn to guard them. | Quiet and grim. |
| `wedding-after` | Narrator | | Something looks out of the broken moon. Find out what broke it; the brides are already hunting you. | The hook: urgent, under the breath. |

## 2. The brides break through (after each queen falls)

Each time a bride is beaten, the real queen speaks one line and then is gone again. The lines go in order and start over after the fourth.

| File name | Who | Line |
|---|---|---|
| `lucid-empress-1` | Nyxara | Wanderer... run. |
| `lucid-empress-2` | Nyxara | It looks out through my eyes. Do not look up. |
| `lucid-empress-3` | Nyxara | I remember the vows. I do not remember the end. |
| `lucid-empress-4` | Nyxara | Your name. I almost had it. |
| `lucid-gorgon-1` | Vesthra | My guests. Are they still safe? |
| `lucid-gorgon-2` | Vesthra | Stone does not fade. Remember that. |
| `lucid-gorgon-3` | Vesthra | Something is wearing my face. |
| `lucid-gorgon-4` | Vesthra | Tell the dragon the party is over. |

Direction: these are the real queens surfacing for a moment, so make them breathless and frightened, not villainous.

## 3. The end of Season 1 (the brides fall on the throne)

| File name | Who | Line | Direction |
|---|---|---|---|
| `s1-end-1` | Narrator | The dark half of the moon opens, and something inside it looks at you. | Slow and uneasy. |
| `s1-end-2` | The Warden | You should not have come back. | Deep and heavy, called up from the gate. |

## 4. The Binding

| File name | Who | Line |
|---|---|---|
| `binding-start` | Narrator | The Eye will not come down on its own. Raise the moon banner at all five landmarks in the wildlands. Beside each one a rift to Ashfall hangs open, and the dead pour out of it to guard the banner. Solve the landmark's puzzle, hold its ring while the dead come for you, and the raised banner seals the rift. |
| `binding-done` | Narrator, then the Warden | Five threads of moonlight pull the Eye out of the dark half and down into a body of bone and chain, over the meadow south of the lake. At the shore the Warden plants his sword and takes hold of the threads: "She told me she would come home. Go. I will hold it." |

## 5. The Unblinking (the final fight)

| File name | Who | Line | Direction |
|---|---|---|---|
| `unblinking-start` | Narrator | The Vessel comes down out of the sky on five threads of moonlight, and the Eye inside it opens. | Dread. |
| `unblinking-vesthra-free` | Vesthra | Stone does not fade. Let me hold it still for you. | Free at last: strong, not afraid. |
| `unblinking-nyxara-free` | Nyxara | Sister. I remember now. Run at it, not away. | Free at last, and urgent. |
| `unblinking-end` | Narrator | The Eye is closed, the Warden has kept his gate, and the brides have finished their vows. But the moon has cracked again, and someone in the Veil is holding what was left of the Eye. The worlds drift on: tiers rise, the queens return, rifts still open. Keep going. | Relief first, then a sting at "cracked again". |

## Adding a line later

Put the clip in `assets/voice/<id>.m4a` and call `narrate('<id>')` beside the story banner in code (see `src/systems/core/14b-narrator.js`). Keep this file in step so the next recording session has the full script.
