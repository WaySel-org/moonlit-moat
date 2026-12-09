  // ---------- The Ninefold: the hydras' side story and the way into the Underdeep ----------
  // A side story beside the seasons, open as soon as the three broods are in the game. It is told only through the
  // world: shed scales with one-line memories, the broods' own lines, a pearl each brood leaves when it falls, three
  // nail-stones in three worlds, a puzzle in the Veil over the moat lake, and a gate in the lake's reflected moon.
  //  1. Found memories: scale-stones in the moat, Ashfall, Neon Verge, Veyra and the Veil (walk over one to read it).
  //  2. Slay each brood once (Creeping Mist wakes the Creep, Ember Storm the Fire, Aurora the Frost). Each leaves a
  //     wound-pearl the first time it falls.
  //  3. The three tellings: set each pearl in its nail-stone (green: Ashfall's churchyard; gold: Neon Verge, west
  //     streets; blue: the moat lake shore, on an Aurora night only). Each plays the line its brood remembers.
  //  4. The Choir of Wounds: in the Veil, three heads of light stand on the moat lake. Strike all three so they are lit
  //     together (each stays lit 6 s), and Lerna speaks.
  //  5. The drowned moon: back among the living, the moon's reflection lies upside down in the lake. Step in from the
  //     shore and the Underdeep opens as a side world with its own World Gate entry.
  // State lives in G.story.prog.ninefold, so it saves with the story and a new game clears it.
  // Lore and the full design: lore/vault/ninefold.md (private) and moonlit-characters/hydra/LORE.md.
  const NF_BROODS = ['creep', 'fire', 'frost'];
  const NF_COL = { creep: 0x9aff4a, fire: 0xff9a2e, frost: 0x8fe6ff };
  const NF_HEX = { creep: '#9aff4a', fire: '#ffb43a', frost: '#8fe6ff' };
  const NF_PEARL = { creep: 'green', fire: 'gold', frost: 'blue' };
  const nf = () => {
    const p = G.story.prog;
    if (!p.ninefold || typeof p.ninefold !== 'object') p.ninefold = {};
    const s = p.ninefold;
    if (!Array.isArray(s.scales)) s.scales = [];
    if (!s.pearls) s.pearls = { creep: 0, fire: 0, frost: 0 }; // 0 none, 1 carried, 2 set in its nail-stone
    s.choir = s.choir || 0; s.open = s.open || 0; s.m1 = s.m1 || 0;
    return s;
  };
  const nfBroodOf = c => c && c.myth && c.myth.brood && typeof c.type === 'string' && c.type.startsWith('hydra-') ? c.type.slice(6) : null;
  const nfPlaced = () => NF_BROODS.every(b => nf().pearls[b] === 2);
  const nfAbove = (h) => player.position.clone().add(new THREE.Vector3(0, h || 2.8, 0));
  function nfSpot(W, x, z) {
    // Nudge a spot outward in a spiral until it stands on open, flat ground
    const ok = (x, z) => W ? W.ground(x, z) === 0 : groundAt(x, z) === 0;
    for (let r = 0; r < 14; r += 0.75) for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (ok(px, pz)) return V3(px, pz);
    }
    return V3(x, z);
  }

  // ----- the broods' own lines (spoken once per waking, shown as a tip so they can be read mid-fight) -----
  const NF_LINES = {
    creep: { wake: 'We were here before the water had a name.', sig: 'Little ones. Wake. There is a blade here.', rage: 'Cut, then. The mud remembers every cut.', fall: 'Take what we held. Carry it where the graves drink.' },
    fire: { wake: 'Kneel. The crown has never been cut.', sig: 'Who taught you where we heal?', rage: 'Two more. You bring us gifts, little blade.', fall: 'Under the towers. There was a furnace there. We were the furnace.' },
    frost: { wake: 'Shh.', sig: 'Stand still. Everything is lovely when it is still.', rage: 'You woke the others. They were dreaming.', fall: 'Down through the ice. The fisherman knew.' }
  };
  function nfSay(c, what) {
    const b = nfBroodOf(c); if (!b) return;
    c.nfSaid = c.nfSaid || {};
    if (c.nfSaid[what]) return;
    c.nfSaid[what] = true;
    const line = NF_LINES[b][what];
    floatText(`“${line}”`, c.pos.clone().add(new THREE.Vector3(0, (CREEP_BAR_H[c.type] || 3) + 1.6, 0)), 'word', NF_HEX[b]);
    showTip(c.myth.name, `“${line}”`, 5);
  }
  // Wake: the brood that just rose speaks a moment after its banner
  const nfWakeBase = wakeMythic;
  wakeMythic = function () {
    const ok = nfWakeBase.apply(this, arguments);
    if (ok) mythics.forEach(c => { if (c.alive && nfBroodOf(c) && c.lastWoke === uTime.value) { c.nfSaid = {}; after(1.6, () => { if (c.alive) nfSay(c, 'wake'); }); } });
    return ok;
  };
  // Rage and signature: wrap the brood kits
  NF_BROODS.forEach(b => {
    const K = MYTH_KITS['hydra-' + b]; if (!K) return;
    const rage = K.rage; K.rage = c => { rage(c); nfSay(c, 'rage'); };
    if (b !== 'fire' && K.abil[2]) { const sig = K.abil[2]; K.abil[2] = c => { sig(c); nfSay(c, 'sig'); }; }
  });
  mythics.forEach(c => {
    if (c.type !== 'hydra-fire' || !c.onHeavy) return;
    const heavy = c.onHeavy;
    c.onHeavy = c2 => { const glowing = c2.seamT > 0; heavy(c2); if (glowing) nfSay(c2, 'sig'); };
  });

  // ----- wound-pearls: dropped by a brood the first time it falls -----
  const nfPearlGeo = new THREE.SphereGeometry(0.32, 12, 8);
  const nfDrops = [];
  function nfDropPearl(b, at) {
    if (nfDrops.some(d => d.b === b)) return;
    const g = new THREE.Group(); g.position.set(at.x, 0, at.z); moatGroup.add(g);
    const m = new THREE.Mesh(nfPearlGeo, bas(NF_COL[b])); m.position.y = 0.9; g.add(m);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 32).rotateX(-Math.PI / 2), bas(NF_COL[b], { transparent: true, opacity: 0.5, depthWrite: false })); ring.position.y = 0.05; g.add(ring);
    tag(m, 1); tag(ring, 1);
    nfDrops.push({ b, g, m, ring });
  }
  const nfDiedBase = mythicDied;
  mythicDied = function (c) {
    nfDiedBase.apply(this, arguments);
    const b = nfBroodOf(c); if (!b) return;
    const line = NF_LINES[b].fall, S = nf();
    if (S.pearls[b] === 0) {
      nfDropPearl(b, c.pos);
      showBanner(`${c.myth.name} is slain`, `“${line}” A ${NF_PEARL[b]} pearl lies where it fell.`, 'title'); bannerTimer = 5.5;
    } else showTip(c.myth.name, `“${line}”`, 5);
  };
  const NF_PEARL_FACTS = ['Hydras do not sleep. They take turns.', 'Every head has a name. None of them is the hydra’s.', 'It hums when you hold it near water.'];
  function nfTakePearl(d) {
    const S = nf(); S.pearls[d.b] = Math.max(S.pearls[d.b], 1);
    moatGroup.remove(d.g); nfDrops.splice(nfDrops.indexOf(d), 1);
    sfx('relic'); burst(d.g.position.x, 1, d.g.position.z, 26, 4);
    const n = NF_BROODS.filter(b => S.pearls[b] >= 1).length;
    const where = { creep: 'Ashfall’s churchyard', fire: 'the streets of Neon Verge', frost: 'the moat lake shore, under an Aurora' }[d.b];
    showTip(`Wound-pearl (${NF_PEARL[d.b]})`, ['It is warm, and it is remembering something.', NF_PEARL_FACTS[(n - 1) % 3], `It pulls toward ${where}. Look for a grey stump ridged like a neck.`], 9);
    saveGame();
  }

  // ----- nail-stones: the tops of Lerna's necks, where each brood came up -----
  const NF_TELLING = {
    creep: 'The fire bit her first. We held on. We are still holding on.',
    fire: 'The frost went still and let them cut her. The crown alone fought.',
    frost: 'The mud would not move. The fire would not stop. Only we were quiet while she wept.'
  };
  const nfStoneM = lam(0x6a6e72, { flatShading: true }), nfRidgeM = lam(0x50555a, { flatShading: true });
  function nfBuildStone(parent, p, b) {
    const g = new THREE.Group(); g.position.copy(p); parent.add(g);
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 1.5, 9), nfStoneM); stump.position.y = 0.75; g.add(stump);
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.86 + i * 0.06, 0.09, 4, 14), nfRidgeM); r.rotation.x = Math.PI / 2; r.position.y = 0.35 + i * 0.42; g.add(r); }
    const cup = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 16), nfRidgeM); cup.rotation.x = Math.PI / 2; cup.position.y = 1.52; g.add(cup);
    const pearl = new THREE.Mesh(nfPearlGeo, bas(NF_COL[b])); pearl.position.y = 1.7; pearl.visible = false; g.add(pearl);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.08), bas(NF_COL[b], { transparent: true, opacity: 0.25, depthWrite: false })); seam.position.set(0, 0.8, 0.98); g.add(seam);
    tag(stump, 1);
    return { b, g, p, pearl, seam };
  }
  const nfStones = {};

  // ----- scale-stones: shed scales, still warm, each holding one line -----
  const nfScaleGeo = new THREE.CircleGeometry(0.42, 6).rotateX(-Math.PI / 2);
  const nfScales = [];
  function nfAddScale(id, world, p, line, spiritOnly) {
    const parent = world === 'moat' ? moatGroup : WORLDS[world].group;
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); parent.add(g);
    const m = new THREE.Mesh(nfScaleGeo, bas(spiritOnly ? 0xc8a0ff : 0xbfe8c8)); m.position.y = 0.06; m.rotation.y = Math.random() * TAU; g.add(m);
    const glint = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), bas(0xffffff)); glint.position.y = 0.55; g.add(glint);
    tag(m, 1); tag(glint, 1);
    nfScales.push({ id, world, p: g.position, g, glint, line, spiritOnly });
  }

  // Places, built once every world exists
  {
    const ash = WORLDS.ash, neonW = WORLDS.neon, veyraW = WORLDS.veyra;
    nfStones.creep = nfBuildStone(ash.group, nfSpot(ash, ash.boss.x + 11, ash.boss.z + 3), 'creep');
    nfStones.fire = nfBuildStone(neonW.group, nfSpot(neonW, -40, -50), 'fire');
    nfStones.frost = nfBuildStone(moatGroup, nfSpot(null, 4.5, 6.4), 'frost');
    ash.circles.push([nfStones.creep.p.x, nfStones.creep.p.z, 1.05]);
    neonW.circles.push([nfStones.fire.p.x, nfStones.fire.p.z, 1.05]);

    nfAddScale('ice', 'moat', nfSpot(null, 10.4, -1.5), 'A fisherman’s note: “The ice breathes at night. I stopped fishing there.”');
    nfAddScale('shore', 'moat', nfSpot(null, -9.5, 3.5), 'There is a moon in the lake. It is upside down, and its crack runs the wrong way.');
    nfAddScale('anchor', 'moat', nfSpot(null, -6.5, -12.5), 'Saltmarrow’s anchor never touched bottom.');
    nfAddScale('veil', 'moat', V3(LAKE.x - 3, LAKE.z + 2), 'The dead sink here, and fade. Further down, nothing fades.', true);
    nfAddScale('graves', 'ash', nfSpot(ash, ash.boss.x - 10, ash.boss.z + 4), 'We bury them in the wet ground. Something under it hums to them.');
    nfAddScale('furnace', 'neon', nfSpot(neonW, -40, -36), 'Before the towers there was a warm hole here, and the old ones left it gifts.');
    nfAddScale('sunken', 'veyra', nfSpot(veyraW, -30, 30), 'A sunken stone: “Before the moon, one sea. In the sea, one mother. Nine minds. One heart.”');
  }

  // ----- the Choir of Wounds: three heads of light on the lake, in the Veil -----
  const NF_BLAME = { creep: 'The fire.', fire: 'The frost.', frost: 'The mud.' };
  const nfChoir = NF_BROODS.map((b, i) => {
    const a = Math.PI / 2 + i / 3 * TAU, x = LAKE.x + Math.cos(a) * 6, z = LAKE.z + Math.sin(a) * 6;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.visible = false; moatGroup.add(g);
    const dim = bas(NF_COL[b], { transparent: true, opacity: 0.3, depthWrite: false });
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 3.4, 6), dim); neck.position.y = 1.7; neck.rotation.z = 0.12; g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), dim); head.scale.set(1, 0.8, 1.5); head.position.set(-0.2, 3.5, 0.2); g.add(head);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.15, 32).rotateX(-Math.PI / 2), dim); ring.position.y = 0.05; g.add(ring);
    tag(neck, 1); tag(head, 1);
    return { b, g, p: g.position, mat: dim, lit: 0 };
  });
  const NF_LIT = 6;
  const nfChoirLive = () => G.world === 'moat' && G.realm === 'spirit' && nfPlaced() && !nf().choir;
  const nfStrikeBase = playerStrike;
  playerStrike = function (dmg, poise, range, arc, heavy) {
    nfStrikeBase(dmg, poise, range, arc, heavy);
    if (!nfChoirLive() || G.state === 'dead') return;
    nfChoir.forEach(h => {
      if (flatDist(player.position, h.p) > range + 1.4 || h.lit > 0) return;
      h.lit = NF_LIT; sfx('relic'); burst(h.p.x, 3.4, h.p.z, 18, 4);
      floatText('It sings', h.p.clone().add(new THREE.Vector3(0, 4.6, 0)), 'word', NF_HEX[h.b]);
    });
    if (nfChoir.every(h => h.lit > 0)) nfChoirSolved();
  };
  function nfChoirSolved() {
    const S = nf(); S.choir = 1;
    nfChoir.forEach(h => { h.g.visible = false; burst(h.p.x, 3, h.p.z, 40, 6); });
    G.shake = Math.max(G.shake, 0.4); sfx('bossintro', 'hydra-frost');
    showBanner('The Choir of Wounds', '“No one cut me. I let go, so there would be a floor to stand on.”', 'title'); bannerTimer = 7;
    after(7.5, () => showTip('Lerna', ['“They will not believe it. Come and see.”', 'Leave the Veil and look into the lake.'], 8));
    const m = tierMult(worldTier()); reward(400 * m, 250 * m, nfAbove(3.4));
    saveGame();
  }

  // ----- the drowned moon: the gate in the lake -----
  const nfMoon = new THREE.Group(); nfMoon.position.set(LAKE.x, 0.03, LAKE.z); nfMoon.visible = false; moatGroup.add(nfMoon);
  {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40).rotateX(-Math.PI / 2), bas(0xe6eeff, { transparent: true, opacity: 0.75, depthWrite: false })); nfMoon.add(disc);
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 7.2).rotateX(-Math.PI / 2), bas(0x05070c)); crack.position.y = 0.01; crack.rotation.y = -0.5; nfMoon.add(crack);
    const halo = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.4, 48).rotateX(-Math.PI / 2), bas(0x9fc8ff, { transparent: true, opacity: 0.25, depthWrite: false })); nfMoon.add(halo);
    tag(disc, 1); nfMoon.userData.halo = halo;
  }
  function nfEnterUnderdeep() {
    const why = travelBlock();
    if (why) { floatText(why, nfAbove(), 'word', '#ffd36a'); return; }
    const S = nf(), first = !S.open;
    S.open = 1; G.story.unlocked.underdeep = true;
    enterWorld('underdeep', G.lastPos.underdeep || spawnOf('underdeep'), 'gate');
    if (first) { showBanner('THE UNDERDEEP', 'the sea that remembers', 'title'); bannerTimer = 5; after(5.5, () => showTip('The Ninefold', '“The Small One with the moon. Let her pass.”', 6)); }
    saveGame();
  }

  // ----- interaction: E at a nail-stone, the drowned moon or the Pearl Bed -----
  function nfInteract() {
    if (G.state === 'dead' || P.mount || P.y > 1) return null;
    const S = nf();
    // The drowned moon comes first: the frost nail-stone stands on the same shore
    if (G.world === 'moat' && G.realm === 'material' && S.choir) {
      const d = Math.hypot(player.position.x - LAKE.x, player.position.z - LAKE.z);
      if (d < LAKE.r + 1.8) return { kind: 'nine', label: `${keyLabel('KeyE')} · Step into the drowned moon`, act: nfEnterUnderdeep };
    }
    for (const b of NF_BROODS) {
      const st = nfStones[b], w = b === 'creep' ? 'ash' : b === 'fire' ? 'neon' : 'moat';
      if (G.world !== w || (w === 'moat' && G.realm !== 'material') || flatDist(player.position, st.p) > 2.6) continue;
      if (S.pearls[b] === 2) return { kind: 'nine', label: `The ${NF_PEARL[b]} pearl rests in the stone`, act: () => showTip('Nail-stone', `“${NF_TELLING[b]}”`, 6) };
      if (S.pearls[b] === 1) {
        if (b === 'frost' && G.env.name !== 'Aurora') return { kind: 'nine', label: 'The ice is closed here. It opens on an Aurora night.', act: () => {} };
        return { kind: 'nine', label: `${keyLabel('KeyE')} · Set the ${NF_PEARL[b]} pearl in the stone`, act: () => nfPlace(b) };
      }
      return { kind: 'nine', label: 'A grey stump, ridged like a neck. Its cup is empty.', act: () => {} };
    }
    if (G.world === 'underdeep' && flatDist(player.position, UD.pearlBed) < 4) return { kind: 'nine', label: `${keyLabel('KeyE')} · Touch the Pearl Bed`, act: udPearlBed };
    return null;
  }
  function nfPlace(b) {
    const S = nf(); if (S.pearls[b] !== 1) return;
    S.pearls[b] = 2; const st = nfStones[b];
    st.pearl.visible = true; st.seam.material.opacity = 0.9;
    sfx('relic'); burst(st.p.x, 1.8, st.p.z, 30, 5); G.shake = Math.max(G.shake, 0.2);
    const n = NF_BROODS.filter(x => S.pearls[x] === 2).length;
    showBanner(`The ${b === 'creep' ? 'Creep' : b === 'fire' ? 'Fire' : 'Frost'} brood remembers`, `“${NF_TELLING[b]}”`, 'title'); bannerTimer = 6;
    if (n === 3) after(6.5, () => showTip('Three tellings', ['Three broods, three culprits. Each is sure.', 'In the Veil, something is waiting on the moat lake.'], 9));
    else after(6.5, () => showTip('Nail-stone', `${n} of 3 pearls set. The others blame someone else.`, 5));
    saveGame();
  }
  const nfNearBase = nearestInteract;
  nearestInteract = function () {
    if (!G.shop) { const it = nfInteract(); if (it) return it; }
    return nfNearBase.apply(this, arguments);
  };
  const nfActBase = interact;
  interact = function () {
    if (!G.shop) { const it = nearestInteract(); if (it && it.kind === 'nine') { it.act(); return; } }
    return nfActBase.apply(this, arguments);
  };

  // ----- per-frame -----
  WORLD_TICKS.push(dt => {
    const S = nf(), tt = uTime.value, pp = player.position;
    // Saved state shown in the world
    NF_BROODS.forEach(b => { const st = nfStones[b], on = S.pearls[b] === 2; st.pearl.visible = on; st.seam.material.opacity = on ? 0.6 + 0.3 * Math.sin(tt * 2) : 0.25; if (on) st.pearl.position.y = 1.7 + Math.sin(tt * 1.6) * 0.05; });
    // Pearls on the ground
    for (let i = nfDrops.length - 1; i >= 0; i--) {
      const d = nfDrops[i]; d.m.position.y = 0.9 + Math.sin(tt * 2 + i) * 0.12; d.ring.material.opacity = 0.35 + 0.2 * Math.sin(tt * 3);
      if (G.world === 'moat' && G.realm === 'material' && G.state !== 'dead' && flatDist(pp, d.g.position) < 1.6) nfTakePearl(d);
    }
    // Scale-stones
    nfScales.forEach(s => {
      const taken = S.scales.includes(s.id), here = !taken && G.world === s.world && (!s.spiritOnly ? G.realm !== 'spirit' || s.world !== 'moat' : G.realm === 'spirit');
      s.g.visible = here; if (!here) return;
      s.glint.position.y = 0.55 + Math.sin(tt * 2.4 + s.p.x) * 0.1; s.glint.rotation.y += dt * 2;
      if (G.state !== 'dead' && flatDist(pp, s.p) < 1.3) {
        S.scales.push(s.id); sfx('relic'); burst(s.p.x, 0.6, s.p.z, 12, 3);
        showTip(`Found memory (${S.scales.length}/${nfScales.length})`, s.line, 7);
        saveGame();
      }
    });
    // The choir
    const live = nfChoirLive();
    nfChoir.forEach(h => {
      h.g.visible = live; if (!live) { h.lit = 0; return; }
      const was = h.lit; h.lit = Math.max(0, h.lit - dt);
      h.mat.opacity = h.lit > 0 ? 0.65 + 0.25 * Math.sin(tt * 8) : 0.22 + 0.08 * Math.sin(tt * 2 + h.p.x);
      if (was > 0 && h.lit === 0) floatText(NF_BLAME[h.b], h.p.clone().add(new THREE.Vector3(0, 4.6, 0)), 'word', NF_HEX[h.b]);
    });
    if (live && !S.choirHint && Math.hypot(pp.x - LAKE.x, pp.z - LAKE.z) < LAKE.r + 4) {
      S.choirHint = 1; showTip('The Choir of Wounds', ['Three heads of light stand on the lake. Each sings only while the others are silent.', 'Strike them so all three sing at once.'], 8);
    }
    // The drowned moon
    nfMoon.visible = !!S.choir && G.realm === 'material';
    if (nfMoon.visible) { nfMoon.rotation.y += dt * 0.05; nfMoon.userData.halo.material.opacity = 0.18 + 0.1 * Math.sin(tt * 1.5); }
  });

  if (location.hash === '#debug') window.MM_NF = { nf, nfDropPearl, nfPlace, nfChoir, nfChoirSolved, nfEnterUnderdeep, nfStones, nfScales };
