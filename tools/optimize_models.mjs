#!/usr/bin/env node
// Shrink the character models in assets/ in place, so players download less.
//
//     npm ci && npm run models            # every GLB that has not been optimized yet
//     npm run models -- assets/x/y.glb    # just these files
//
// Run it once on every new or re-exported GLB before committing it. A file that already carries
// KHR_mesh_quantization is skipped, so running it twice changes nothing. The untouched export stays in git
// history and in the character-design workspace.
//
// What it does, in order:
//   dedup, resample, weld    lossless: drop duplicate data and redundant animation keyframes, merge equal vertices
//   simplify                 only meshes over MAX_TRIS triangles, down to TARGET_TRIS (most models already sit at 30k)
//   textures                 re-encode as JPEG, at most TEXTURE_PX square
//   quantize                 KHR_mesh_quantization: 16-bit UVs, 8-bit normals and weights (positions stay float)
//   reorder, prune           vertex order for the GPU cache and better gzip, then drop anything unused
//
// Everything it writes loads in the vendored three.js r128 GLTFLoader with no decoder, no WebAssembly and no
// change to the Content-Security-Policy. The build then gzips each GLB and the game unpacks it with the
// browser's own DecompressionStream (core/00-model-loader.js).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, resample, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const MAX_TRIS = 40000;     // meshes above this are simplified ...
const TARGET_TRIS = 30000;  // ... down to this, the size every other model was exported at
const TEXTURE_PX = 1024;    // the ASCII pass samples about one texel per character cell, so 2048 is never seen
const JPEG_QUALITY = 85;

const glbs = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? glbs(join(dir, e.name)) : e.name.endsWith('.glb') ? [join(dir, e.name)] : []);
const triangles = doc => doc.getRoot().listMeshes().flatMap(m => m.listPrimitives())
  .reduce((n, p) => n + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0);
const mb = n => (n / 1e6).toFixed(2) + ' MB';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const files = process.argv.length > 2 ? process.argv.slice(2).map(f => resolve(f)) : glbs(join(ROOT, 'assets'));

let before = 0, after = 0;
for (const file of files.sort()) {
  const name = relative(ROOT, file);
  const doc = await io.read(file);
  if (doc.getRoot().listExtensionsUsed().some(e => e.extensionName === 'KHR_mesh_quantization')) {
    console.log(`${name}: already optimized, skipped`); continue;
  }
  const size = statSync(file).size, tris = triangles(doc);
  const steps = [dedup(), resample(), weld()];
  if (tris > MAX_TRIS) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: TARGET_TRIS / tris, error: 0.01 }));
  steps.push(
    textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [TEXTURE_PX, TEXTURE_PX], quality: JPEG_QUALITY }),
    // POSITION stays float: quantizing it moves each mesh into a -1..1 box and the scale into the skin, and game
    // code reads raw vertex positions in the model's own units (the Cinderwing's snout, shadow sizing in 56-graphics).
    quantize({ pattern: /^(NORMAL|TEXCOORD_\d+|JOINTS_\d+|WEIGHTS_\d+)$/, quantizeNormal: 8, quantizeTexcoord: 16 }),
    reorder({ encoder: MeshoptEncoder }),
    prune(),
  );
  await doc.transform(...steps);
  await io.write(file, doc);
  const out = statSync(file).size;
  before += size; after += out;
  console.log(`${name}: ${mb(size)} -> ${mb(out)}, ${Math.round(tris)} -> ${Math.round(triangles(doc))} triangles`);
}
if (before) console.log(`total ${mb(before)} -> ${mb(after)}`);
