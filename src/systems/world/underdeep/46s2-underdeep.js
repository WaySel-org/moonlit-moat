  // ---------- The Underdeep: the hydras' world, under the Veil (side world) ----------
  // Opened by the Ninefold side story (46s-ninefold.js): step into the drowned moon in the moat lake. No shard and no
  // story boss yet. A dark sea floor with the moon's reflection lying on it, nine grey neck-pillars holding up the
  // undersides of the worlds, Saltmarrow's anchor chain hanging from the moat above, and the Pearl Bed.
  // First mission, The Upside-Down Moon: cross the drowned moon to the cracked green pillar. Later missions (the Pearl
  // Bed, the Brood War, the Pillar Walk, the Three Unseen, and Lerna as a raid) build on this world.
  WNAME.underdeep = 'The Underdeep';
  SHARD.underdeep = 'the sea that remembers';
  UNLOCK_HINT.underdeep = '';
  WORLD_ENV.underdeep = { name: 'The Underdeep', hor: [0.03, 0.08, 0.11], zen: [0.005, 0.01, 0.02], moon: 0xcfe0ff, aur: 0, fog: 0.03, fogCol: 0x07121a, embers: 0 };
  let udSeed = 9090;
  const udRand = () => (udSeed = (udSeed * 16807) % 2147483647, (udSeed - 1) / 2147483646);
  const udW = makeWorld('underdeep', {
    name: 'The Underdeep',
    boss: V3(0, 0), objPts: [],
    objCol: '#cfe0ff', objWord: 'Remembered', mapBg: 'rgba(8,18,26,0.7)', mapSolid: 'rgba(110,120,130,0.85)',
    task: 'walk across the drowned moon to the cracked pillar beyond it',
    intro: 'A black sea under every world. The moon lies on its floor, upside down. Nothing here fades.',
    bossName: 'Lerna', bossLine: '',
    paint: (g, w, h) => {
      g.fillStyle = '#0a1218'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) { g.fillStyle = udRand() < 0.6 ? 'rgba(60,90,100,.35)' : 'rgba(2,4,6,.6)'; g.fillRect(udRand() * w, udRand() * h, 2, 2); }
    }
  });
  udW.objLook = () => {};
  const UD = { pillars: [], fish: [], chain: null, pearlBed: V3(-30, 12), first: null, moonC: V3(0, 0) };
  {
    const W = udW, grp = W.group;
    // The moon, lying on the sea floor, upside down and cracked the mirrored way
    const moon = new THREE.Mesh(new THREE.CircleGeometry(12, 64).rotateX(-Math.PI / 2), bas(0xdfe8ff, { transparent: true, opacity: 0.55, depthWrite: false })); moon.position.y = 0.03; grp.add(moon);
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 25).rotateX(-Math.PI / 2), bas(0x05080c)); crack.position.y = 0.05; crack.rotation.y = 0.5; grp.add(crack);
    const halo = new THREE.Mesh(new THREE.RingGeometry(12.5, 15, 64).rotateX(-Math.PI / 2), bas(0x7fa8d0, { transparent: true, opacity: 0.18, depthWrite: false })); halo.position.y = 0.04; grp.add(halo);
    UD.moonHalo = halo;
    // The undersides of the worlds, hanging overhead, with roots hanging down from them
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(Math.PI / 2), bas(0x0b1016, { side: THREE.DoubleSide })); ceil.position.y = 34; grp.add(ceil);
    const rootM = lam(0x1a1a16);
    for (let i = 0; i < 46; i++) { const x = -64 + udRand() * 128, z = -64 + udRand() * 128, l = 3 + udRand() * 9; const r = new THREE.Mesh(new THREE.ConeGeometry(0.15 + udRand() * 0.25, l, 4), rootM); r.rotation.x = Math.PI; r.position.set(x, 34 - l / 2, z); grp.add(r); }
    // Nine pillars, ridged like necks. Three are cracked where the broods came up.
    const pillarM = lam(0x5a6068, { flatShading: true }), ridgeM = lam(0x454a50, { flatShading: true });
    const CRACKED = { 4: 0x9aff4a, 1: 0xff9a2e, 7: 0x8fe6ff };
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU, x = Math.sin(a) * 40, z = Math.cos(a) * 40;
      const g = new THREE.Group(); g.position.set(x, 0, z); grp.add(g);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.9, 34, 10), pillarM); col.position.y = 17; g.add(col);
      for (let y = 1.5; y < 33; y += 2.6) { const r = new THREE.Mesh(new THREE.TorusGeometry(2.5 - y * 0.008, 0.28, 4, 16), ridgeM); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
      let seam = null;
      if (CRACKED[i] !== undefined) {
        seam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 22, 0.35), bas(CRACKED[i], { transparent: true, opacity: 0.6, depthWrite: false }));
        const f = Math.atan2(-x, -z); seam.position.set(Math.sin(f) * 2.55, 11, Math.cos(f) * 2.55); seam.rotation.z = 0.08; g.add(seam);
      }
      W.circles.push([x, z, 3.0]);
      UD.pillars.push({ g, seam, p: g.position });
    }
    UD.first = UD.pillars[4];
    // Saltmarrow's anchor chain, hanging down from the bottom of the moat lake, still swinging
    const chain = new THREE.Group(); chain.position.set(8, 34, 14); grp.add(chain);
    const linkM = lam(0x4a4038);
    for (let k = 0; k < 30; k++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 4, 10), linkM); l.position.y = -0.7 - k * 0.85; l.rotation.y = k % 2 ? Math.PI / 2 : 0; chain.add(l); }
    const anchor = new THREE.Group(); anchor.position.y = -27; chain.add(anchor);
    box(0.3, 3, 0.3, 0, -1.5, 0, linkM, anchor); box(2.4, 0.3, 0.3, 0, -0.4, 0, linkM, anchor);
    [-1, 1].forEach(s => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1, 4), linkM); f.position.set(s * 1.1, -3.1, 0); f.rotation.z = s * 2.4; anchor.add(f); });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.16, 4, 16, Math.PI), linkM); arc.position.y = -3; arc.rotation.z = Math.PI; anchor.add(arc);
    UD.chain = chain;
    // The Pearl Bed: everything that sank, kept and faintly glowing
    const bedM = lam(0x1a2228);
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.5, 0.5, 14), bedM); mound.position.set(UD.pearlBed.x, 0.25, UD.pearlBed.z); grp.add(mound);
    const pearlCols = [0x9aff4a, 0xff9a2e, 0x8fe6ff, 0xe6eeff, 0xc8a0ff];
    for (let i = 0; i < 40; i++) { const a = udRand() * TAU, r = udRand() * 4.2; sph(0.12 + udRand() * 0.14, bas(pearlCols[i % 5]), grp, UD.pearlBed.x + Math.cos(a) * r, 0.55, UD.pearlBed.z + Math.sin(a) * r); }
    W.circles.push([UD.pearlBed.x, UD.pearlBed.z, 3.6]);
    // Memories hang in the water like pale fish
    const fishM = bas(0xcfe0ff, { transparent: true, opacity: 0.55, depthWrite: false });
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 4), fishM); m.scale.set(0.6, 0.6, 2.2); grp.add(m);
      UD.fish.push({ m, cx: -40 + udRand() * 80, cz: -40 + udRand() * 80, r: 4 + udRand() * 10, y: 2 + udRand() * 6, sp: 0.1 + udRand() * 0.2, ph: udRand() * TAU });
    }
    tag(moon, 1);
  }
  udW.anim = (real, tt) => {
    UD.chain.rotation.z = Math.sin(tt * 0.35) * 0.04; UD.chain.rotation.x = Math.sin(tt * 0.27 + 1) * 0.03;
    UD.moonHalo.material.opacity = 0.14 + 0.08 * Math.sin(tt * 0.8);
    UD.fish.forEach(f => { const a = f.ph + tt * f.sp; f.m.position.set(f.cx + Math.cos(a) * f.r, f.y + Math.sin(tt * 0.7 + f.ph) * 0.4, f.cz + Math.sin(a) * f.r); f.m.rotation.y = -a; });
    UD.pillars.forEach((p, i) => { if (p.seam) p.seam.material.opacity = 0.45 + 0.2 * Math.sin(tt * 1.2 + i); });
  };

  // ----- mission 1: The Upside-Down Moon -----
  function udText() {
    const S = nf();
    if (!S.m1) return `The Underdeep: ${udW.task}.${S.m1moon ? '' : ' Look up as you cross.'}`;
    return 'The Underdeep: the sea remembers. More of it is still rising: the Pearl Bed, the Brood War, the pillars, and Lerna.';
  }
  function udPearlBed() {
    const S = nf();
    showTip('The Pearl Bed', S.bed ? 'Hatchlings sleep among the pearls. None of them has a name yet.' : ['Everything that sank, in every world, is kept here.', 'A bell. A coin. A wedding ribbon. A name scratched on a scale.', 'Hatchlings sleep among the pearls. None of them has a name yet.'], 8);
    if (!S.bed) { S.bed = 1; sfx('relic'); saveGame(); }
  }
  WORLD_TICKS.push(dt => {
    try { if (!wavePool.underdeep) wavePool.underdeep = []; } catch (e) { /* not built yet */ }
    if (G.world !== 'underdeep') return;
    // No waves, raids, events or rift storms in the deep: it is quiet down here
    G.eventClock = 0; G.waveClock = 0; G.raidClock = 0; G.stormClock = 0;
    const S = nf(), pp = player.position;
    if (!S.m1moon && Math.hypot(pp.x - UD.moonC.x, pp.z - UD.moonC.z) < 6) {
      S.m1moon = 1;
      showTip('The drowned moon', ['Overhead, the bottom of the moat lake.', 'An anchor chain hangs out of it, still swinging. It never touched bottom.'], 8);
    }
    if (!S.m1 && flatDist(pp, UD.first.p) < 6) {
      S.m1 = 1;
      const m = tierMult(worldTier());
      reward(500 * m, 300 * m, pp.clone().add(new THREE.Vector3(0, 3.4, 0)));
      sfx('relic'); burst(UD.first.p.x, 6, UD.first.p.z, 40, 6);
      showBanner('The first pillar', 'Grey and ridged like a neck, and warm to the touch. Far above, a world is standing on it.', 'title'); bannerTimer = 6;
      after(6.5, () => showTip('The Underdeep', ['Nine pillars. Three are cracked where the broods came up.', 'The Pearl Bed glows to the west.'], 8));
      saveGame();
    }
  });

  // Objective text and the World Gate list
  const udChapterBase = chapterText;
  chapterText = function (w) { return w === 'underdeep' ? udText() : udChapterBase.apply(this, arguments); };
  const udRenderBase = renderWorlds;
  renderWorlds = function () {
    udRenderBase.apply(this, arguments);
    const S = nf(), open = G.story.unlocked.underdeep, here = G.world === 'underdeep';
    const pearls = NF_BROODS.filter(b => S.pearls[b] >= 1).length;
    if (!open && !pearls) return;
    const sub = open ? (S.m1 ? 'Side world: the sea that remembers' : 'Side world: cross the drowned moon') : `Sealed. Opens from the moat lake. Wound-pearls ${pearls}/3, set ${NF_BROODS.filter(b => S.pearls[b] === 2).length}/3`;
    worldList.insertAdjacentHTML('beforeend', `<button type="button" class="shopbtn" data-w="underdeep"${here || !open ? ' disabled' : ''}><span>${WNAME.underdeep}<small>${sub}</small></span><span class="gold">${here ? 'You are here' : open ? 'Travel' : 'Sealed'}</span></button>`);
  };
