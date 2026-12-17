  // ---------- The Ninefold hydras: modelled, animated mythics (assets/mythics/hydra-{fire,creep,frost}.glb) ----------
  // Five heads on fanned necks, two more hidden in the shoulder buds. One rig and one set of clip names for all three
  // broods, hand-rigged and keyed in Blender (moonlit-characters/hydra). Each brood's model loads the first time that
  // brood wakes; the block figure fights until it arrives and stays if it fails to load. hydraModelUpdate(), called
  // right after the creeps update, maps its state to a clip. Visual only: the brain and the kit keep timing and damage.
  //  - The old single 'hydra' and 'hydra-fire' wear the Fire model (the Crowned Hunger); 'hydra-creep' the Mire Mother,
  //    'hydra-frost' the Rime Bloom. Each brood's "lunge" clip is its own sprint: Fire's rearing crash, Creep's
  //    Mudslide belly slide, Frost's Comet Charge skim.
  //  - The kit's abilities are wrapped once, so each one cues its clip: barrages (and the Crown) roar, the
  //    multi-bite strikes, the sprint holds its wind-up pose and plays through on the dash. Rage plays the burst and
  //    shows the two rage heads, which stay hidden until then.
  //  - The block figure's heads (c.heads, used for every shot) follow the model's mouths each frame.
  //  - A hit plays the flinch; it lies where it falls for HY_CORPSE seconds. Its material becomes c.mat (hit flash).
  // Per brood: asset, scale (model metres -> world at the mythic's size), trunk (model metres from the rig origin
  // forward to the middle of the trunk), mouth (along each head bone to its mouth), lift (paint brightness at night),
  // walk (world speed one walk cycle covers at rate 1), clips (what each kit ability cues; '' keeps the current clip).
  const HY_FIRE = { asset: 'hydraFire', name: 'Fire', scale: 0.9, trunk: 2.5, mouth: [0.19, 0.19, 0.24, 0.19, 0.19, 0.15, 0.15], lift: 1.9, walk: 1.1, clips: ['roar', '', 'roar'] };
  const HY_KINDS = {
    hydra: Object.assign({}, HY_FIRE, { clips: ['roar', 'strike'] }),
    'hydra-fire': HY_FIRE,
    // The Mire Mother: 2 m tall and 6.8 m long, low and wide; its sprint is the Mudslide
    'hydra-creep': { asset: 'hydraCreep', name: 'Creep', scale: 1.0, trunk: 2.5, mouth: [0.13, 0.13, 0.16, 0.13, 0.13, 0.08, 0.08], lift: 1.6, walk: 0.9, clips: ['roar', '', 'roar'] },
    // The Rime Bloom: the Comet Charge has no dash flag, so its cue marks where the skim starts (0.65 s)
    'hydra-frost': { asset: 'hydraFrost', name: 'Frost', scale: 0.85, trunk: 2.0, mouth: [0.19, 0.19, 0.24, 0.19, 0.19, 0.15, 0.15], lift: 1.2, walk: 1.2, clips: ['roar', 'comet', 'roar'] }
  };
  const HY_HEADS = ['head2.R', 'head1.R', 'head0', 'head1.L', 'head2.L', 'head3.R', 'head3.L'];   // c.heads order
  // (the glTF loader drops the dots from node names, so look bones up by the loader's spelling: head1.L -> head1L)
  const HY_CORPSE = 3.5;
  const HY_LOOPS = new Set(['idle', 'walk']);
  const HY_REAR = 14 / 30, HY_CRASH = 20 / 30;   // lunge: wound up by frame 14, the sprint itself starts at frame 20
  const hyTemplates = {};   // asset -> { g, used, requested }

  // Each kit ability tells the model what to play. Abilities that only mark the ground or glow keep the current clip.
  function hyWrapKit(type) {
    const K = typeof MYTH_KITS !== 'undefined' && MYTH_KITS[type];
    if (!K || K.hyWrapped) return;
    K.hyWrapped = true;
    const cue = (f, clip) => function (c, ...rest) {
      const r = f.call(this, c, ...rest);
      if (clip === 'comet') { if (c.kact && !('dash' in c.kact)) c.kact.hyDash = 0.65; }   // sprinting, not the fallback
      else if (c.model && c.model.hy) c.model.cue = clip;
      return r;
    };
    const clips = HY_KINDS[type].clips;
    if (K.abil) K.abil = K.abil.map((f, i) => (clips[i] ? cue(f, clips[i]) : f));
    if (K.rageAbil) K.rageAbil = cue(K.rageAbil, 'roar');
    if (K.rage) K.rage = cue(K.rage, 'rage');
  }

  function setupHydra(c, kind, tpl) {
    const root = tpl.g.scene;
    root.scale.setScalar(kind.scale);
    root.position.z = -kind.trunk * kind.scale;
    let mat = null;
    const bones = {}, rage = [];
    root.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const map = o.material.map || o.material.emissiveMap;   // the projected paint ships on the emissive slot
        if (map) { map.encoding = THREE.LinearEncoding; map.needsUpdate = true; }
        // Soot and umber read as a black cut-out at night: the colour lifts the paint (emissive stays free for the hit flash)
        if (!mat) { mat = new THREE.MeshLambertMaterial({ map, skinning: true, emissive: 0x000000 }); mat.color.setScalar(kind.lift); }
        o.material = mat;
        if (/^rage/.test(o.name)) rage.push(o);
      }
      if (o.isBone) bones[o.name] = o;
    });
    tag(root, 2);   // hostile in the gameplay mask, like the block figure
    c.body.visible = false;   // the block body, necks and heads stay for the brain and the kit, unseen
    c.g.add(root);
    if (mat) c.mat = mat;
    const M = { hy: true, kind, root, rage, heads: HY_HEADS.map(n => bones[THREE.PropertyBinding.sanitizeNodeName(n)] || null), mixer: new THREE.AnimationMixer(root),
      actions: {}, cur: null, clip: '', cue: null, alive: c.alive, corpseT: 0, actT: 0, flash: 0, hurtT: 0,
      kact: null, dash: false, lastPos: c.pos.clone(), vx: 0, vz: 0 };
    tpl.g.animations.forEach(k => { M.actions[k.name] = M.mixer.clipAction(k); });
    c.model = M;
    hyWrapKit(c.type);
    hyRage(c, M);
    hyPlay(M, 'idle', 1, true);
  }

  function hyPlay(M, name, rate, restart, at) {
    const next = M.actions[name] || M.actions.idle;
    if (!next) return;
    next.timeScale = rate;
    if (next === M.cur && !restart) return;
    next.reset();
    if (at) next.time = at;
    if (HY_LOOPS.has(name)) next.setLoop(THREE.LoopRepeat, Infinity);
    else { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; }
    if (M.cur && M.cur !== next) next.crossFadeFrom(M.cur, name === 'dead' ? 0.1 : 0.2, false);
    next.play();
    M.cur = next; M.clip = name;
  }

  // The rage heads show once the kit has raised the two hidden necks (necks 5 and 6)
  function hyRage(c, M) { const on = !!(c.necks && c.necks[5] && c.necks[5].visible); M.rage.forEach(m => { m.visible = on; }); }

  // Move the block figure's heads onto the model's mouths, so shots and bursts come from the right place
  const _hv = new THREE.Vector3();
  function hyHeads(c, M) {
    if (!c.heads) return;
    c.g.updateMatrixWorld(true);
    M.heads.forEach((b, i) => {
      const h = c.heads[i];
      if (!b || !h || !h.parent) return;
      b.localToWorld(_hv.set(0, M.kind.mouth[i], 0));
      h.parent.worldToLocal(_hv);
      h.position.copy(_hv);
    });
  }

  function hydraModelUpdate(dt) {
    creeps.forEach(c => {
      const kind = HY_KINDS[c.type];
      if (!kind) return;
      const tpl = hyTemplates[kind.asset] || (hyTemplates[kind.asset] = { g: null, used: false, requested: false });
      if (!tpl.g) {
        if (c.alive && !tpl.requested) { tpl.requested = true; loadModel(kind.asset, g => { tpl.g = g; }, `The ${kind.name} Hydra model did not load; keeping the block figure`); }
        return;
      }
      if (!c.model) {
        if (tpl.used) return;   // one model per brood, one of each brood awake at a time
        tpl.used = true; setupHydra(c, kind, tpl);
      }
      const M = c.model;
      // Died this frame (hp ran out, not a reset): keep the body up for the fall
      if (M.alive && !c.alive && c.hp <= 0) { M.corpseT = HY_CORPSE; c.g.visible = true; hyPlay(M, 'dead', 1.2, true); }
      if (!M.alive && c.alive) { M.corpseT = 0; M.lastPos.copy(c.pos); M.vx = M.vz = 0; M.cue = null; M.actT = 0; hyPlay(M, 'idle', 1, true); }
      M.alive = c.alive;
      hyRage(c, M);
      if (!c.alive) {
        if (M.corpseT > 0) {
          M.corpseT -= dt; M.mixer.update(dt);
          c.flash = Math.max(0, c.flash - dt * 6);
          if (c.mat && c.mat.emissive) c.mat.emissive.setRGB(c.flash, c.flash * 0.8, c.flash * 0.6);
          if (M.corpseT <= 0) c.g.visible = false;
        }
        return;
      }
      if (!c.g.visible) return;
      c.body.rotation.x = 0;   // the kit leans the block body for its wind-ups; the clips carry that now
      // Its velocity, smoothed, in its own frame
      let sx = (c.pos.x - M.lastPos.x) / Math.max(dt, 1e-3), sz = (c.pos.z - M.lastPos.z) / Math.max(dt, 1e-3);
      if (Math.hypot(sx, sz) > 40) sx = sz = 0;
      if (dt > 0) { const k = Math.min(1, dt * 8); M.vx += (sx - M.vx) * k; M.vz += (sz - M.vz) * k; }
      M.lastPos.copy(c.pos);
      const sp = Math.hypot(M.vx, M.vz), ahead = M.vx * Math.sin(c.facing) + M.vz * Math.cos(c.facing);
      if (c.flash > M.flash + 0.3) M.hurtT = 0.45;
      M.flash = c.flash; M.hurtT = Math.max(0, M.hurtT - dt);
      // The sprint (a kit action with a dash, or Frost's comet): hold the wind-up, play the sprint as it goes
      const K = c.kact;
      if (K && ('dash' in K || K.hyDash)) {
        const go = 'dash' in K ? K.dash : K.t >= K.hyDash;
        if (K !== M.kact) { M.dash = false; hyPlay(M, 'lunge', 0.6, true); M.actT = 9; M.cue = null; }
        if (go && !M.dash) { M.dash = true; hyPlay(M, 'lunge', 1.3, true, HY_CRASH); }
        else if (!go && M.clip === 'lunge' && M.cur.time > HY_REAR) M.cur.time = HY_REAR;   // hold the rear until it goes
      } else if (M.actT > 3) M.actT = 0;   // the sprint ended (or was broken)
      M.kact = K;
      if (M.cue) {
        const cue = M.cue; M.cue = null;
        if (cue === 'rage') { hyPlay(M, 'rage', 1, true); M.actT = 44 / 30; }
        else if (cue === 'roar') { hyPlay(M, 'roar', 1, true); M.actT = 60 / 30; }
        else if (cue === 'strike') { hyPlay(M, 'strike', 1, true); M.actT = 54 / 30; }
      }
      M.actT = Math.max(0, M.actT - dt);
      if (M.actT > 0) { /* the ability plays through */ }
      else if (c.stun > 0 || M.hurtT > 0) hyPlay(M, 'hurt', 1, M.clip !== 'hurt');
      else if (sp > 0.4) hyPlay(M, 'walk', (ahead < 0 ? -1 : 1) * clamp(sp / M.kind.walk, 0.7, 2.5), false);
      else hyPlay(M, 'idle', 1, false);
      M.mixer.update(dt);
      hyHeads(c, M);
    });
  }
