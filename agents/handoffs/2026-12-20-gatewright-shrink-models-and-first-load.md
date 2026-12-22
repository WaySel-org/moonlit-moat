# Handoff: shrink the models and the first load

- **Date:** 2026-12-20
- **Role:** Gatewright (build, model loader), with the Bestiary Keeper's models re-encoded
- **Issue / PR:** none yet
- **Branch:** claude/project-thread-45jugi

## What I changed
- `tools/optimize_models.mjs` (new, dev only, `npm run models`): re-encodes every GLB in `assets/` in place.
  Lossless dedup, keyframe resample and weld; meshes over 40k triangles simplified to 30k (Minotaur, Nyxara, Oni,
  Vesthra, Godlings); textures re-encoded as JPEG at most 1024 px; `KHR_mesh_quantization` for normals (8 bit),
  UVs (16 bit) and skin weights. Positions stay float on purpose: game code reads raw vertex positions
  (`21b-cinderwing-glb.js` snout search, `56-graphics.js` shadow sizing). Skips files already quantized.
- All 18 GLBs re-encoded: 47.65 MB -> 23.05 MB raw, 14.09 MB gzip.
- `core/00-model-loader.js`: fetches `<model>.glb.gz` (the build already wrote it) and unpacks it with the browser's
  `DecompressionStream`, then `GLTFLoader.parse`. Falls back to the plain `.glb` if the API is missing, the fetch
  fails or the bytes do not parse. Reason: Vercel only compresses an allowlist of MIME types and `.glb` is not on it.
- `core/00-model-loader.js` `skinBounds` (from PR #79): the weights are now normalized bytes, and r128's
  `boneTransform` reads them raw (0..255), which made every culling sphere about 255x too big. It now measures with
  a float copy. Sphere radii match the original models within 2% (SKIN_REACH 3.2 covers 2.8 measured).
- `tools/build.py`: minifies `game.js` and the GLTFLoader with the pinned esbuild when `node_modules` has it
  (plan from `docs/instant-delivery.md` section 1). Without it the build warns and ships unminified, still under budget.
- `package.json` + lockfile: dev-only tools (gltf-transform, meshoptimizer, sharp, esbuild). Nothing ships.

## How I tested it
- `python3 tools/build.py`: first load 377.8 KB gzip of 420 after merging PR #79 (main alone: 419.5). Without esbuild it stays near the budget, so keep esbuild installed.
- Rendered all 18 models old vs new in three r128 mid-animation: same bounds, same look, clips play.
- Played free play in headless Chromium behind the real CSP: hero and 7 other models load from `.glb.gz`, no console
  errors. Same with `DecompressionStream` removed: falls back to plain `.glb`, no errors.
- Not tested: real phones, Safari, and the Vercel response headers for `.glb` (the session could not reach the site).

## What is left
- CI now runs `npm ci --ignore-scripts` before the build, so it minifies. The Docker build stage (python:alpine, no
  network) still builds unminified, which is 420.0 KB, right at the budget: the next feature will fail the container
  job until the Veilwarden gives that stage node and `npm ci` (plan in `docs/instant-delivery.md` section 1).
- `EXT_meshopt_compression` would save about 12% more over the wire but needs `'wasm-unsafe-eval'` in the CSP.
- Bigger first-load wins: lazy world construction and slim three.js (`docs/instant-delivery.md` sections 2 and 5).

## Notes for the next agent
- New or re-exported GLB: run `npm ci && npm run models -- assets/<path>.glb` before committing it.
- Do not quantize POSITION without first changing the code that reads vertex positions.
