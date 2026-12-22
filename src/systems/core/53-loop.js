  // ---------- Loop ----------
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const reflectionFrustum = new THREE.Frustum(), viewProjection = new THREE.Matrix4();
  let camBase = 0, camPull = 1; // camera height track and pull-in fraction (1 = full distance)
  const label = $('#label'), proj = new THREE.Vector3();
  let last = performance.now(), nextFish = 1.5, lastSplash = 0, walk = 0, first = true;

  function project(v) {
    proj.copy(v).project(camera);
    return { x: (proj.x + 1) / 2 * window.innerWidth, y: (1 - proj.y) / 2 * window.innerHeight, ok: proj.z < 1 && Math.abs(proj.x) < 1.2 && Math.abs(proj.y) < 1.2 };
  }

  function stepGame(real) {
    let dt = real;
    worldTick(real);
    if (G.hitstop > 0) { G.hitstop -= real; dt = 0; }
    else if (G.slow > 0) { G.slow -= real; dt = real * 0.3; }
    uTime.value += dt;
    const t = uTime.value;

    const pr = updatePlayer(dt);
    updateStatus(dt); updateRend(dt);
    const inMoat = G.world === 'moat';
    if (inMoat) { updateBoss(dt); wardenModelUpdate(dt); updatePods(dt); }
    updateBolts(dt);
    royals.forEach(r => updateRoyal(r, dt)); ubPoseBrides(); nyxaraModelUpdate(dt); vesthraModelUpdate(dt); updateShots(dt);
    if (inMoat) { updateDragon(dt); cinderwingModelUpdate(dt); }
    updateFireworks(dt);
    updatePatches(dt);
    creeps.forEach(c => updateCreep(c, dt)); WORLD_TICKS.forEach(f => f(dt)); crawlerModelUpdate(dt); wispCageUpdate(dt); gravebellyUpdate(dt); shamblerUpdate(dt); godlingModelUpdate(dt); rotModelUpdate(dt); oniModelUpdate(dt); minotaurModelUpdate(dt); hydraModelUpdate(dt);
    updateCreepShots(dt);
    if (inMoat) updateChests(dt);
    updateLoot(dt); updateRelics(dt, real);
    updateFxRings(dt);
    if (inMoat) updateTraps(dt);
    if (inMoat) updatePuzzles(dt);
    updateSwooshes(dt);
    if (inMoat) { updateBeasts(dt); mountModelUpdate(dt); if (!G.storm) updateHunt(dt); }
    if (inMoat && !G.storm && G.state === 'interlude' && !(G.royalLull > 0) && !UB.on && !EN.on && player.position.y > ROOF.y - 0.5 && Math.abs(player.position.z) > 20) startRoyal();
    updateWorlds(dt, real); updateAscension(dt, real); updateMythics(dt, real);
    if (G.wardenDown) wards.forEach(w => { if (w.visible) { w.material.opacity -= real * 0.6; if (w.material.opacity <= 0) w.visible = false; } });
    else wards.forEach(w => { w.material.opacity = 0.55 + 0.2 * Math.sin(t * 6); });

    // Shockwaves
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i]; w.r += dt * 8.5;
      w.m.scale.setScalar(w.r); w.m.material.opacity = 0.9 * (1 - w.r / 16);
      const pd = flatDist(player.position, w.m.position);
      if (!w.hit && Math.abs(pd - w.r) < 0.55) { w.hit = hitPlayer(14, w.m.position, 7, false) || P.iframe > 0; }
      if (w.r > 16) { scene.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); }
    }

    // Sparks
    if (sparks.visible) {
      sparks.visible = false;
      for (let i = 0; i < SP; i++) {
        if (spLife[i] <= 0) continue;
        spLife[i] -= dt;
        if (spLife[i] <= 0) { spPos[i * 3 + 1] = -999; continue; }
        sparks.visible = true;
        spVel[i * 3 + 1] -= 14 * dt;
        spPos[i * 3] += spVel[i * 3] * dt; spPos[i * 3 + 1] = Math.max(0.03, spPos[i * 3 + 1] + spVel[i * 3 + 1] * dt); spPos[i * 3 + 2] += spVel[i * 3 + 2] * dt;
      }
      if (sparks.visible) spGeo.attributes.position.needsUpdate = true;
    }

    // Ripples
    const inLake = pr.dl < LAKE.r - 0.2;
    if ((pr.moving || P.act === 'roll') && pr.dl < LAKE.r + 1.4 && P.y < 1 && t - lastSplash > (inLake ? 0.28 : 0.4)) {
      lastSplash = t;
      if (inLake) spawnDrop(player.position.x, player.position.z, 1);
      else {
        const dx = player.position.x - LAKE.x, dz = player.position.z - LAKE.z;
        spawnDrop(LAKE.x + dx / pr.dl * (LAKE.r - 0.4), LAKE.z + dz / pr.dl * (LAKE.r - 0.4), 0.8);
      }
    }
    if (t > nextFish) { nextFish = t + (reduce ? 4 : 1.2 + Math.random() * 1.8); const a = Math.random() * TAU, rr = Math.random() * (LAKE.r - 1.5); spawnDrop(LAKE.x + Math.cos(a) * rr, LAKE.z + Math.sin(a) * rr, 0.6); }
  }

  // Adaptive resolution. Over each 2 s of frames: slower than 50 fps drops the drawing resolution a step (to 0.75 at
  // least); faster than 57 fps for dprNeed windows in a row raises it a step (to the starting value). A raise that is too
  // slow within 4.5 s doubles dprNeed, so a device on the edge settles instead of flickering. Stalls over 250 ms are skipped.
  let dprN = 0, dprT = 0, dprFast = 0, dprNeed = 3, dprUp = -1e9;
  function adaptDpr(ms, now) {
    if (ms > 250) { dprN = dprT = 0; return; }
    dprN++; dprT += ms;
    if (dprT < 2000) return;
    const avg = dprT / dprN;
    dprN = dprT = 0;
    let to = DPR;
    if (avg > 20) {
      dprFast = 0; to = Math.max(0.75, DPR - 0.25);
      if (now - dprUp < 4500) dprNeed = Math.min(dprNeed * 2, 48);
    } else if (avg > 17.5) dprFast = 0;
    else if (++dprFast >= dprNeed) { dprFast = 0; to = Math.min(DPR_MAX, DPR + 0.25); if (to > DPR) dprUp = now; }
    if (to !== DPR) setDpr(to);
  }

  function frame(now) {
    // Schedule the next frame first, so one bad frame can never stop the game
    requestAnimationFrame(frame);
    adaptDpr(now - last, now);
    const real = Math.min(0.05, (now - last) / 1000); last = now;
    // A zero delta still lets contact checks resolve. Keep simulation out of paused/menu frames.
    if (!G.shop && !G.paused && !G.menu) stepGame(real);
    const t = uTime.value;

    torches.forEach(tc => { const k = 0.85 + 0.15 * Math.sin(t * 13 + tc.phase) * Math.sin(t * 7.3 + tc.phase * 2); tc.light.intensity = 2.2 * k; tc.flame.scale.set(1, k, 1); });
    grassU.uTorchI.value = 0.9 + 0.1 * Math.sin(t * 11);
    lantern.getWorldPosition(grassU.uLantern.value);
    for (let i = 0; i < FF; i++) {
      const b = ffBase[i];
      ffPos[i * 3] = b[0] + Math.sin(t * 0.5 + b[3]) * 1.2; ffPos[i * 3 + 1] = b[1] + Math.sin(t * 1.3 + b[3] * 2) * 0.35; ffPos[i * 3 + 2] = b[2] + Math.cos(t * 0.4 + b[3]) * 1.2;
    }
    ffGeo.attributes.position.needsUpdate = true;

    // Camera: free while exploring, locked onto the Warden in a fight
    const camTarget = G.lock ? lockTarget() : null;
    if (camTarget) {
      const want = Math.atan2(-(camTarget.pos.x - player.position.x), -(camTarget.pos.z - player.position.z));
      yaw += angDiff(yaw, want) * (1 - Math.pow(0.02, real));
    }
    const cf = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const inFight = G.state !== 'explore';
    // Height follows her body on its own, slower track: it holds level through a jump, eases up onto what she
    // climbs and down after her when she drops below it, instead of snapping to the ground under her
    const body = (P.act === 'leap' ? P.leapY : P.y + Math.max(0, P.jh)) + (P.mount ? 1 : 0);
    const levelY = P.jh > 0 && P.act !== 'leap' ? Math.min(camBase, body) : body;
    camBase = first ? levelY : camBase + (levelY - camBase) * (1 - Math.pow(levelY < camBase ? 0.004 : 0.03, real));
    const back = inFight ? 9.5 : 8, up = inFight ? 8.2 : 7.2;
    // Pull-in: walk the line from her head to where the camera wants to be; the first spot where a solid stands
    // taller than the line is where the camera must stay in front of. Snaps in fast, eases back out slowly.
    const head = player.position.clone().setY(body + 1.5), ideal = player.position.clone().addScaledVector(cf, -back).setY(camBase + up);
    let clear = 1;
    for (let i = 1; i <= 16; i++) {
      const t = i / 16, x = head.x + (ideal.x - head.x) * t, z = head.z + (ideal.z - head.z) * t, y = head.y + (ideal.y - head.y) * t;
      const g = groundAt(x, z), top = g < 50 ? g : G.world === 'moat' ? solidTop(x, z) : null;
      if (top === null || top > y - 0.4) { clear = Math.max(0.22, (i - 1.5) / 16); break; }
    }
    camPull = first ? clear : camPull + (clear - camPull) * (1 - Math.pow(clear < camPull ? 1e-7 : 0.25, real));
    const wantPos = head.clone().lerp(ideal, camPull).add(new THREE.Vector3(0, (1 - camPull) * 1.5, 0));
    const wantLook = player.position.clone().addScaledVector(cf, 3.5 * camPull).setY(camBase + 1.2 + (body - camBase) * 0.5);
    // Story glances (Season 1): turn the view up toward the moon for a moment
    // Free look: the player dragged the view up toward the sky; it eases down once she moves or fights
    if (pitch > 0) {
      if (inFight || moveInput().lengthSq() > 0.01) pitch = Math.max(0, pitch - real * 0.8);
      const e = 0.12 + 0.75 * pitch, up = camPos.clone().add(cf.clone().multiplyScalar(Math.cos(e) * 20)).add(new THREE.Vector3(0, Math.sin(e) * 20, 0));
      wantLook.lerp(up, Math.min(1, pitch * 1.4));
    }
    const gz = seasonGaze();
    // Aim a little under the moon so it sits above the centre banner
    if (gz > 0) wantLook.lerp(camPos.clone().add(moon.position.clone().setY(moon.position.y - 45).sub(camPos).normalize().multiplyScalar(20)), gz);
    const k = first ? 1 : 1 - Math.pow(0.0004, real);
    camPos.lerp(wantPos, k); camLook.lerp(wantLook, k); first = false;
    seasonCutCam(camPos, camLook); endingCutCam(camPos, camLook);
    // Shake: G.shake is trauma (0..1) that decays; the camera moves trauma squared times smooth noise (a few
    // incommensurate sines per axis) plus a small roll, instead of a fresh random jolt every frame
    G.shake = Math.max(0, G.shake - real * 1.8);
    const sh = reduce ? 0 : G.shake * G.shake, ns = performance.now() / 1000;
    const wob = (a, b, c) => (Math.sin(ns * a) + Math.sin(ns * b + 1.7) * 0.6 + Math.sin(ns * c + 4.1) * 0.3) / 1.9;
    camera.position.copy(camPos).add(new THREE.Vector3(wob(31, 47, 71), wob(37, 53, 67), wob(29, 43, 79)).multiplyScalar(sh * 0.45));
    camera.lookAt(camLook);
    if (sh) camera.rotateZ(wob(23, 41, 61) * sh * 0.05);
    // Fade any tree standing between the camera and the hero
    {
      const ax = camera.position.x, az = camera.position.z, bx = player.position.x, bz = player.position.z;
      const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1;
      trees.forEach(tr => {
        let want = 1;
        if (Math.abs(tr.x - bx) < 16 && Math.abs(tr.z - bz) < 16) {
          const t = ((tr.x - ax) * dx + (tr.z - az) * dz) / len2;
          if (t > 0.05 && t < 1.05) { const px = ax + dx * t - tr.x, pz = az + dz * t - tr.z; if (px * px + pz * pz < 7.5) want = 0.15; }
        }
        tr.fade += (want - tr.fade) * Math.min(1, real * 8);
        tr.lm.opacity = tr.fade; tr.lm.depthWrite = tr.fade > 0.95;
      });
    }
    sky.position.copy(camera.position);
    // Three still updates hidden branches in updateMatrixWorld(). The renderer skips them.
    scene.updateWorldMatrix(false, false);
    for (const child of scene.children) {
      if (child.visible) child.updateMatrixWorld(true);
    }

    // Reflect the scene only when the main camera can see the water.
    if (S.reflect && G.world === 'moat' && water.visible && Math.hypot(player.position.x - LAKE.x, player.position.z - LAKE.z) < 45) {
      camera.updateMatrixWorld();
      reflectionFrustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (reflectionFrustum.intersectsObject(water)) {
        mirrorCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
        mirrorCam.lookAt(camLook.x, -camLook.y, camLook.z);
        // Render only the lake's window. In the mirror image the window is flipped: screen rows v0..v1 from the
        // bottom are rows v0..v1 from the top. It goes into the bottom-left corner of reflRT at the same density.
        const win = lakeWindow(camera), ww = win.z - win.x, wh = win.w - win.y;
        const asp = camera.aspect;   // setViewOffset() also sets the aspect to fullWidth / fullHeight
        mirrorCam.setViewOffset(asp, 1, win.x * asp, win.y, ww * asp, wh);
        const rw = Math.max(1, Math.ceil(reflRT.width * ww)), rh = Math.max(1, Math.ceil(reflRT.height * wh));
        reflRT.viewport.set(0, 0, rw, rh);
        waterU.uWin.value.set(win.x, 1 - win.w, ww, wh);
        waterU.uFill.value.set(rw / reflRT.width, rh / reflRT.height, (rw - 0.5) / reflRT.width, (rh - 0.5) / reflRT.height);
        water.visible = false;
        try {
          sky.position.copy(mirrorCam.position);
          sky.updateMatrixWorld();
          renderer.setRenderTarget(reflRT); renderer.render(scene, mirrorCam);
        } finally {
          water.visible = true;
          sky.position.copy(camera.position);
          sky.updateMatrixWorld();
        }
      }
    }
    // Only ASCII and Split sample the gameplay mask.
    if (S.mode !== 2) {
      markDynamic();
      try {
        scene.overrideMaterial = maskFriend; camera.layers.set(1);
        renderer.setRenderTarget(maskRT); renderer.render(scene, camera);
        renderer.autoClear = false; scene.overrideMaterial = maskFoe; camera.layers.set(2);
        renderer.render(scene, camera);
        if (hasSkinnedMask) { scene.overrideMaterial = maskSkinned; camera.layers.set(3); renderer.render(scene, camera); }
      } finally {
        renderer.autoClear = true; scene.overrideMaterial = null; camera.layers.set(0);
      }
    }
    gfxBeforeScene();
    renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
    gfxAfterScene();
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);

    // HTML layer
    const lp = project(player.position.clone().setY(2.15));
    label.hidden = !lp.ok || G.state !== 'explore';
    if (!label.hidden) label.style.transform = `translate(${lp.x}px, ${lp.y}px) translate(-50%, -100%)`;
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = nums[i]; n.t += real; n.pos.y += real * 1.1;
      const sp = project(n.pos);
      n.el.style.opacity = String(1 - Math.max(0, (n.t - 0.6) / 0.4));
      n.el.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -50%)`;
      if (n.t > 1 || !sp.ok) { n.el.remove(); nums.splice(i, 1); }
    }
    if (G.state !== 'explore') {
      ui.bfill.style.width = (B.hp / B.max * 100) + '%'; ui.bghost.style.width = (B.hp / B.max * 100) + '%';
      ui.pfill.style.width = (B.state === 'stagger' ? 0 : B.poise) + '%';
      setHudText(ui.btag, B.state === 'stagger' ? 'Staggered' : G.hunt ? `Hunting \u00b7 ${Math.ceil(Math.max(0, G.hunt.t))}s` : (B.phase === 2 ? 'Enraged' : ''));
    }
    const hpPct = P.hp / P.max * 100, mPct = P.mana / P.manaMax;
    ui.coilFill.style.strokeDashoffset = String(100 - hpPct);
    ui.pbars.classList.toggle('low', hpPct > 0 && hpPct < 30);
    ui.arRing.style.strokeDasharray = `${P.armor / P.armorMax * 100} 100`;
    ui.orbFill.setAttribute('y', String(68 - 16 * mPct)); ui.orbFill.setAttribute('height', String(16 * mPct));
    ui.sfill.style.width = (Math.max(0, P.st) / P.stMax * 100) + '%';
    setHudText(ui.hnum, String(Math.ceil(P.hp))); setHudText(ui.anum, String(Math.ceil(P.armor))); setHudText(ui.mnum, String(Math.floor(P.mana)));
    setHudText(ui.flasks, '◆'.repeat(Math.max(0, P.flasks)) + '◇'.repeat(Math.max(0, PR.flaskMax - P.flasks)));
    if (!ui.royalbars.hidden) {
      royals.forEach((r, i) => {
        const w = (r.hp / r.max * 100) + '%', b = ui.rb[i];
        b.fill.style.width = w; b.ghost.style.width = w;
        setHudText(b.tag, !r.alive ? 'Fallen' : r.state === 'stagger' ? 'Staggered' : (r.enraged ? 'Enraged' : ''));
        b.row.classList.toggle('dead', !r.alive);
      });
    }
    updateHud(real); updateSeason(real);
    const mark = G.lock ? lockTarget() : null;
    ui.lockmark.hidden = !mark;
    if (mark) {
      const mp = project(mark.pos.clone().setY(mark.pos.y + mark.markY));
      ui.lockmark.hidden = !mp.ok;
      ui.lockmark.style.transform = `translate(${mp.x}px, ${mp.y}px) translate(-50%, -100%)`;
    }
    const chips = (P.buffDmg > 0 ? `<span class="chip red">Damage ${Math.ceil(P.buffDmg)}s</span>` : '') + (P.buffAgi > 0 ? `<span class="chip yellow">Agility ${Math.ceil(P.buffAgi)}s</span>` : '')
      + (P.flow > 0 ? `<span class="chip cyan">Flow ${P.flow.toFixed(1)}s</span>` : '') + (P.riposte > 0 ? `<span class="chip orange">Riposte ${P.riposte.toFixed(1)}s</span>` : '');
    if (chips !== ui.chipsHTML) { ui.chips.innerHTML = chips; ui.chipsHTML = chips; }
    if (bannerTimer > 0) { bannerTimer -= real; if (bannerTimer <= 0 && ui.banner.className === 'title') ui.banner.hidden = true; }
  }
  requestAnimationFrame(frame);
