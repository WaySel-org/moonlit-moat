# Handoff: game smoke test in CI

- **Date:** 2026-12-20
- **Role:** Veilwarden
- **Issue / PR:** none yet
- **Branch:** claude/project-thread-nx0wrz

## What I changed
- `tests/smoke/smoke.mjs`: headless Chromium smoke test (Playwright 1.63.0, pinned in `package.json` and `package-lock.json`).
- `.github/workflows/ci.yml`: new `game-smoke` job after `validate`, using the built `dist` artifact.
- `tests/smoke/README.md`: how to run it and what each number means.
- `.gitignore`: ignores `tests/smoke/node_modules/` and `tests/smoke/out/`.

## How I tested it
- Passes on `main` at 15b4e97 (after PR #79, draw cost) in a Linux container with SwiftShader (about 45 s).
- Fails with exit 1 when a `console.error` is planted in the built game.
- Baseline at 1280x720, Free play, opening view, after PR #79: about 960 draw calls and 646K triangles per frame
  (688K max), 10 ms script time per frame, 383 ms frame interval (CPU renderer).
  Before PR #79 (b218e96): 1,402 draw calls, 1.02M triangles (1.38M max), 14 ms script time, 500 ms interval.
- Not yet run on GitHub Actions: CI only triggers on pull requests and pushes to `main`.

## What is left
- Frame numbers are recorded, not gated. Once a few CI runs show the spread, gate draw calls (the stable one) with a ceiling.
- `performance.mark('mm:*')` from `docs/instant-delivery.md` does not exist yet; when it lands, record those marks here.
- Only the moat opening view at one viewport. Phone and tablet sizes and Story mode are not covered.

## Notes for the next agent
- Draw calls include shadow and reflection passes, so they are higher than the ~510 main-pass figure in earlier handoffs.
- Frame interval on SwiftShader is dominated by the ASCII pass ReadPixels stall; do not read it as device performance.
