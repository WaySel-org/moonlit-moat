# Game smoke test

Loads the built game in headless Chromium and fails on anything a player would hit first: a script error, a console
error (CSP violations included), a missing file, a mode picker that will not start, a game that draws nothing, or a hero
who will not move. It also records frame numbers so the rendering work can be compared commit to commit.

```bash
python3 tools/build.py
cd tests/smoke && npm ci && npx playwright install chromium
node smoke.mjs                 # options: --dist <dir> --out <dir> --frames 40 --boot-timeout 90000
```

Output goes to `tests/smoke/out/`: `smoke-result.json` and `smoke.png`. In CI the same table lands in the job summary
and both files are uploaded as the `game-smoke` artifact.

## What it records

| Number | Meaning |
|---|---|
| Draw calls per frame | WebGL draw calls across every pass (shadows, lake reflection, main, ASCII). Stable run to run. |
| Triangles per frame | Triangles submitted per frame, all passes. |
| Script time per frame | Time spent inside `requestAnimationFrame` callbacks (game logic plus GL command submission). |
| Frame interval | Time between frames. CI has no GPU, so Chromium renders with SwiftShader on the CPU: about 2 fps. Compare between commits only. |
| Load / debug hook ready | `load` event, and wall time until `window.MM_DEBUG` exists. |

Only the pass/fail checks gate CI today. Frame numbers are recorded, not gated.

## How it works

- Serves `dist/` with `deploy/headers.json` (minus HSTS and `upgrade-insecure-requests`, which need HTTPS), so a CSP break fails here.
- Opens `/#debug` (`src/systems/core/54-debug.js`) and picks Free play with key `2` (`core/55-save.js`).
- Counts draw calls by wrapping the WebGL draw methods before the game loads; no game code changes.
