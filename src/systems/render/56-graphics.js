  // ---------- Graphics: shadows, glow and grading (Enhanced mode) ----------
  // Enhanced is the default. Every lit surface is physically based (see the Lambert swap in core/00), the moon casts
  // soft shadows that follow the hero, bright things bloom, and the Raw view gets filmic grading and a vignette.
  // Classic keeps the original flat look for slower tablets. The choice is per browser and reloads the page.
  const GFX_HIGH = GFX === 'high';
  let TORCHES = [];
  const CASTERS = [];
  // Light from the moon you can see, low behind the castle, so shadows stretch toward the camera
  const MOON_DIR = new THREE.Vector3(moon.position.x * 0.004, 0.62, -1).normalize();
  if (GFX_HIGH) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
    moonLight.castShadow = true; moonLight.intensity = 1.25; moonLight.color.setHex(0xb8ccff);
    moonLight.shadow.mapSize.set(matchMedia('(pointer: coarse)').matches ? 1024 : 2048, matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
    Object.assign(moonLight.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 160 });
    moonLight.shadow.camera.updateProjectionMatrix();
    moonLight.shadow.bias = -0.0006; moonLight.shadow.normalBias = 0.04;
    scene.add(moonLight.target);
    scene.children.forEach(o => { if (o.isHemisphereLight) o.intensity = 0.3; });
    // Everything solid casts and receives shadows; glows, decals, water, sky and huge ground planes don't cast
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const m = o.material, solid = m && m.isMeshStandardMaterial && !m.transparent;
      const geo = o.geometry; if (geo && !geo.boundingBox) geo.computeBoundingBox();
      const bb = geo && geo.boundingBox, size = bb ? bb.getSize(new THREE.Vector3()) : null;
      const flat = size && Math.min(size.x, size.y, size.z) < 0.05, huge = size && Math.max(size.x, size.z) > 60;
      o.castShadow = !!solid && !flat && !huge;
      o.receiveShadow = !!(m && m.isMeshStandardMaterial);
      if (o.castShadow) CASTERS.push(o);
    });
    // The castle stone picks up relief from its own brick texture
    // Two flickering torches at the castle gate: warm light against the cold moon
    TORCHES = [-3.4, 3.4].map(x => {
      const l = new THREE.PointLight(0xff9440, 1.6, 16, 2); l.position.set(x, 3.4, -16.8); moatGroup.add(l);
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd08a })); f.position.copy(l.position); moatGroup.add(f);
      return { l, f, ph: Math.random() * 10 };
    });
    if (stone.map) { stone.bumpMap = stone.map; stone.bumpScale = 0.06; stone.roughness = 0.95; stone.needsUpdate = true; }
  }

  // Bloom: bright parts of the frame, blurred at quarter size, added back in the post pass
  const bloomA = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false }), bloomB = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  const blurU = { tSrc: { value: null }, uDir: { value: new THREE.Vector2() }, uBright: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
  const blurScene = new THREE.Scene();
  blurScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: blurU, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tSrc; uniform vec2 uDir, uRes; uniform float uBright; varying vec2 vUv;
      vec3 tap(vec2 uv){ vec3 c = texture2D(tSrc, uv).rgb; if (uBright > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.72, 1.0, l) * 0.8; } return c; }
      void main(){
        vec2 d = uDir / uRes; vec3 s = tap(vUv) * 0.227;
        s += (tap(vUv + d * 1.38) + tap(vUv - d * 1.38)) * 0.316;
        s += (tap(vUv + d * 3.23) + tap(vUv - d * 3.23)) * 0.07;
        gl_FragColor = vec4(s, 1.0);
      }`
  })));
  postU.tBloom = { value: bloomB.texture }; postU.uBloom = { value: GFX_HIGH ? 1 : 0 };
  function blurPass(src, dst, dx, dy, bright) {
    blurU.tSrc.value = src.texture; blurU.uDir.value.set(dx, dy); blurU.uBright.value = bright;
    renderer.setRenderTarget(dst); renderer.render(blurScene, postCam);
  }
  // A caster whose shadow cannot reach the screen skips the shadow pass. The low moon throws a shadow up to
  // (top height / MOON_DIR.y) from its caster, away from the moon, so test the caster's sphere, that sphere moved to
  // the shadow's tip, and the point halfway. The pass culls only by the light's 76 m box, which the view covers in part.
  const viewFr = new THREE.Frustum(), viewPM = new THREE.Matrix4(), castS = new THREE.Sphere();
  function cullCasters(list) {
    next: for (const o of list) {
      for (let q = o; q; q = q.parent) if (!q.visible) continue next;   // hidden worlds, pooled models
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      castS.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      const reach = Math.max(0, castS.center.y + castS.radius) / MOON_DIR.y * 0.5;
      let on = viewFr.intersectsSphere(castS);
      for (let k = 0; k < 2 && !on; k++) { castS.center.addScaledVector(MOON_DIR, -reach); on = viewFr.intersectsSphere(castS); }
      o.castShadow = on;
    }
  }
  // Called from the loop around the main scene render
  function gfxBeforeScene() {
    if (!GFX_HIGH) return;
    moonLight.position.copy(player.position).addScaledVector(MOON_DIR, 70);
    moonLight.target.position.copy(player.position);
    // Reflection and the mask already used this frame's scene matrices.
    moonLight.updateMatrixWorld();
    moonLight.target.updateMatrixWorld();
    // On a thinned level the map and its matrix are redrawn together every other frame, so they always agree.
    // Casters only matter on a frame that redraws the map, so the off-screen ones are dropped then.
    if (shadowDirty || QUAL.frame % QUAL.shEvery === 0) {
      renderer.shadowMap.needsUpdate = true; shadowDirty = false;
      camera.updateMatrixWorld();
      viewFr.setFromProjectionMatrix(viewPM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      cullCasters(CASTERS); cullCasters(MODEL_CASTERS);
    }
    const t = uTime.value;
    TORCHES.forEach(o => {
      const k = 0.85 + Math.sin(t * 13 + o.ph) * 0.08 + Math.sin(t * 7.3 + o.ph) * 0.07;
      o.l.intensity = 1.6 * k;
      o.f.scale.setScalar(k);
      o.f.updateMatrixWorld();
    });
  }
  function gfxAfterScene() {
    if (!GFX_HIGH || S.mode === 0) return; // Only Raw and the Raw half of Split sample bloom.
    const w = Math.max(1, sceneRT.width >> 2), h = Math.max(1, sceneRT.height >> 2);
    if (w !== blurU.uRes.value.x || h !== blurU.uRes.value.y) {
      bloomA.setSize(w, h); bloomB.setSize(w, h); blurU.uRes.value.set(w, h);
    }
    blurPass(sceneRT, bloomA, 1, 0, 1); blurPass(bloomA, bloomB, 0, 1, 0);
    blurPass(bloomB, bloomA, 2, 0, 0); blurPass(bloomA, bloomB, 0, 2, 0);
  }

  // ---------- Automatic quality ----------
  // The game watches its own frame time and walks down this ladder while frames run long, then back up once they
  // have been smooth for a while. Resolution goes first because it costs the least to look at; shadows and the
  // lake reflection are thinned after that. Classic has no shadows, so only rs and refl matter there.
  // rs: scene resolution, shEvery: redraw shadows every n frames, shHalf: half-size shadow map,
  // refl: redraw the reflection every n frames (0 turns it off).
  const QUAL_LADDER = [
    { rs: 1, shEvery: 1, shHalf: false, refl: 1 },
    { rs: 0.85, shEvery: 1, shHalf: false, refl: 1 },
    { rs: 0.7, shEvery: 2, shHalf: false, refl: 1 },
    { rs: 0.7, shEvery: 2, shHalf: true, refl: 2 },
    { rs: 0.6, shEvery: 2, shHalf: true, refl: 0 },
    { rs: 0.5, shEvery: 2, shHalf: true, refl: 0 }
  ];
  const SHADOW_SIZE = matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
  const QUAL_START = GPU_TIER === 2 ? 0 : 2; // integrated chips start lighter and earn their way up
  const SLOW_MS = 21, SMOOTH_MS = 17.6, HITCH_MS = 80, WINDOW_MS = 1500;
  let shadowDirty = false;
  let autoQ = (() => { try { return localStorage.getItem('moonlit-moat.autoq') !== 'off'; } catch (e) { return true; } })();
  const gov = { sum: 0, n: 0, hitches: 0, span: 0, holdUntil: 5000, slow: 0, smooth: 0, upWait: 12000, lastUp: -1e9, anchor: null, lockUntil: 0, lockFor: 180000, avg: 0, tipped: false };
  function gfxSetLevel(level) {
    level = clamp(level | 0, 0, QUAL_LADDER.length - 1);
    const q = QUAL_LADDER[level];
    QUAL.level = level; QUAL.shEvery = q.shEvery; QUAL.refl = q.refl;
    waterU.uOn.value = S.reflect && q.refl ? 1 : 0;
    if (q.rs !== RS) { RS = uRS.value = q.rs; sizeTargets(); }
    if (GFX_HIGH && q.shHalf !== QUAL.shHalf) {
      const n = q.shHalf ? SHADOW_SIZE >> 1 : SHADOW_SIZE;
      moonLight.shadow.mapSize.set(n, n);
      if (moonLight.shadow.map) { moonLight.shadow.map.dispose(); moonLight.shadow.map = null; }
    }
    QUAL.shHalf = q.shHalf;
    shadowDirty = true;
    gov.sum = gov.n = gov.hitches = gov.span = 0; gov.slow = 0; gov.smooth = 0;
    gov.holdUntil = performance.now() + 600; // let the new sizes settle before judging them
  }
  function gfxQuality() { return { level: QUAL.level, start: QUAL_START, rs: RS, shEvery: QUAL.shEvery, shHalf: QUAL.shHalf, refl: QUAL.refl, auto: autoQ, avgMs: +gov.avg.toFixed(1), gpu: GPU_NAME, tier: GPU_TIER, gfx: GFX, lockedFor: Math.max(0, Math.round((gov.lockUntil - performance.now()) / 1000)) }; }
  // Called once per frame with the time since the last one, in milliseconds.
  function gfxGovern(ms) {
    QUAL.frame++;
    const nowMs = performance.now();
    // A hidden tab, a menu or a long stall says nothing about how fast the scene draws.
    if (!autoQ || document.hidden || G.paused || G.menu || G.shop || !(ms > 0) || ms > 250 || nowMs < gov.holdUntil) { gov.sum = gov.n = gov.hitches = gov.span = 0; return; }
    gov.span += ms;
    // One-off hitches (a model arriving, a shader compiling) are counted, not averaged in.
    if (ms > HITCH_MS) gov.hitches++; else { gov.sum += ms; gov.n++; }
    if (gov.span < WINDOW_MS) return;
    // If most of the window was hitches, that is the frame rate, not a hitch.
    const avg = gov.hitches > gov.n ? HITCH_MS : gov.sum / Math.max(1, gov.n);
    gov.avg = avg; gov.sum = gov.n = gov.hitches = gov.span = 0;
    if (avg > SLOW_MS) {
      gov.smooth = 0;
      if (nowMs < gov.lockUntil || ++gov.slow < 2) return;
      // Two levels down with nothing gained means the frame rate is capped somewhere else (a 30 Hz screen, power
      // saving, a busy processor). Give the detail back and leave it alone for a while, longer each time.
      if (gov.anchor && QUAL.level >= gov.anchor.level + 2) {
        if (avg > gov.anchor.avg * 0.9) {
          const back = gov.anchor.level; gov.anchor = null;
          gov.lockUntil = nowMs + gov.lockFor; gov.lockFor = Math.min(gov.lockFor * 2, 1800000);
          gfxSetLevel(back);
          return;
        }
        gov.anchor = { level: QUAL.level, avg };
      }
      if (QUAL.level >= QUAL_LADDER.length - 1) {
        if (GFX_HIGH && !gov.tipped && avg > 28) { gov.tipped = true; showTip('Running slow', ['Detail is already as low as Enhanced goes.', 'Classic, under Graphics in the Renderer panel, is faster.'], 9); }
        gov.slow = 0;
        return;
      }
      if (!gov.anchor) gov.anchor = { level: QUAL.level, avg };
      // A step up that had to be undone straight away should wait longer before it is tried again.
      if (nowMs - gov.lastUp < 20000) gov.upWait = Math.min(gov.upWait * 2, 240000);
      gfxSetLevel(QUAL.level + 1);
    } else if (avg < SMOOTH_MS) {
      gov.slow = 0; gov.anchor = null; gov.smooth += WINDOW_MS;
      if (QUAL.level > 0 && gov.smooth >= gov.upWait) { gov.lastUp = nowMs; gfxSetLevel(QUAL.level - 1); }
    } else { gov.slow = 0; gov.smooth = 0; }
  }
  gfxSetLevel(autoQ ? QUAL_START : 0);
  gov.holdUntil = performance.now() + 5000; // the first seconds are loading, not play
  {
    const box = $('#autoq');
    box.checked = autoQ;
    box.addEventListener('change', () => {
      autoQ = box.checked;
      try { localStorage.setItem('moonlit-moat.autoq', autoQ ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
      gov.anchor = null; gov.lockUntil = 0;
      gfxSetLevel(autoQ ? QUAL_START : 0);
    });
  }

  // The Enhanced / Classic switch in the renderer panel
  document.querySelectorAll('#gfxseg button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.g === GFX));
    b.addEventListener('click', () => {
      if (b.dataset.g === GFX) return;
      try { localStorage.setItem('moonlit-moat.gfx', b.dataset.g); } catch (e) { return; }
      saveGame(); location.reload();
    });
  });
