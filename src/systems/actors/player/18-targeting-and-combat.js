  // ---------- Targets: the Warden and the royals share one interface ----------
  const WARDEN = { get pos() { return boss.position; }, radius: 1.3, hitY: 2.6, markY: 6.3, isWarden: true };
  function isLiveTarget(t, realm, inMoat) {
    if (t.isWarden) return inMoat && HITTABLE.includes(B.state);
    if (t.isEye) return inMoat && UB.on && t.alive;
    if (!t.alive) return false;
    if (t.isCreep) return t.realm === realm && flatDist(t.pos, player.position) < (t.ai === 'godling' || t.mythic ? 40 : 26);
    if (t.isRaider) return t.g.visible && flatDist(t.pos, player.position) < 40;
    return t.field ? t.g.visible && flatDist(t.pos, player.position) < 30 : inMoat && t.active;
  }
  function liveTargets() {
    const out = [];
    const rk = realmKey(), inMoat = G.world === 'moat';
    const add = t => { if (isLiveTarget(t, rk, inMoat)) out.push(t); };
    add(WARDEN);
    royals.forEach(add);
    raiders.forEach(add);
    creeps.forEach(add);
    if (inMoat) out.push(...ubTargets());
    return out;
  }
  function nearestTarget(list, from) {
    let best = null, bd = Infinity;
    list.forEach(t => { const d = flatDist(from, t.pos); if (d < bd) { bd = d; best = t; } });
    return best;
  }
  function lockTarget() {
    if (G.target && isLiveTarget(G.target, realmKey(), G.world === 'moat')) return G.target;
    const live = liveTargets();
    if (!live.length) return null;
    const bosses = live.filter(t => !t.isCreep && !(t.field && !G.royalHunt && !(t.provoked > 0)));
    G.target = nearestTarget(bosses.length ? bosses : live, player.position);
    return G.target;
  }
  function damageEnemy(t, dmg, poiseDmg, heavy) { if (t.isEye) damageEye(t, dmg, poiseDmg, heavy); else if (t.isWarden) damageBoss(dmg, poiseDmg, heavy); else if (t.isCreep) damageCreep(t, dmg, poiseDmg, heavy); else if (t.isRaider) damageRaider(t, dmg, poiseDmg, heavy); else damageRoyal(t, dmg, poiseDmg, heavy); }

  // Moves the player, sliding along walls and refusing ledges taller than a step
  // What the hero stands on at (x, z): the walkable height, the top of a solid she can get onto, or null for a wall.
  // Only the moat's solids have heights (solidTop); other worlds' solids stay walls.
  function heroGround(x, z) {
    const h = groundAt(x, z);
    if (h < 50) return h;
    return G.world === 'moat' ? solidTop(x, z) : null;
  }
  // Obstacles only block up to their height: she steps up 0.6 m, gets onto anything her feet clear in a jump, and
  // steps off any edge, which starts a fall (P.jh is her height above P.y, the ground under her)
  function movePlayer(dx, dz) {
    const p = player.position, feet = P.y + Math.max(0, P.jh);
    const ok = (x, z) => { const h = heroGround(x, z); return h !== null && h <= feet + 0.6 ? h : null; };
    const go = h => {
      if (P.jh <= 0 && h >= P.y - 0.6) { P.y = h; return; }
      if (P.jh <= 0) {
        const mv = moveInput(); P.airFrom = P.airPeak = P.y; P.airHits = 0; P.plunge = false;
        P.jdir = mv.lengthSq() > 0 ? mv.normalize().multiplyScalar(6.8 * PR.speed) : new THREE.Vector3();
      }
      P.jh = Math.max(0, feet - h); P.y = h;
      if (P.jh > 0 && P.jv === 0) P.jv = -0.01;
    };
    let h = ok(p.x + dx, p.z + dz);
    if (h !== null) { p.x += dx; p.z += dz; go(h); return; }
    h = ok(p.x + dx, p.z); if (h !== null) { p.x += dx; go(h); return; }
    h = ok(p.x, p.z + dz); if (h !== null) { p.z += dz; go(h); }
  }
  // A melee hit or a plunge on a creep that hasn't noticed her: double damage, 1.5x on a mythic or godling.
  // The hit wakes it, and each creep can be caught off guard once every 30 s (a creep walking home is unaware too).
  function sneakMult(t) {
    if (!t.isCreep || t.aware || !t.alive || t.sneakGuard > uTime.value) return 1;
    t.aware = true; t.sneakGuard = uTime.value + 30;
    floatText('SNEAK ATTACK', t.pos.clone().add(new THREE.Vector3(0, 2.6, 0)), 'word', '#c8a9ff');
    return t.mythic || t.ai === 'godling' ? 1.5 : 2;
  }
  // Seen from below? Creeps don't notice her up high, or while she drops from a height
  const heroAloft = () => (P.jh > 0 ? P.airFrom : P.y) >= 2;
  // On a beast the four skill keys use its powers: Y mp3, U mp1, I mp4, O mp2
  const MOUNT_SLOT_OF = { throw: 'mp3', cast: 'mp1', volley: 'mp4', leap: 'mp2' };
  function tryBuffered() {
    if (!P.buffer) return;
    if (P.mount && MOUNT_SLOT_OF[P.buffer]) P.buffer = MOUNT_SLOT_OF[P.buffer];
    const name = P.buffer, follow = rollFollow(name) || slideFollow(name);
    if (follow) {
      if (P.act) { P.act = null; pBody.rotation.x = 0; pBody.position.y = 0; }
      P.rollWin = 0; if (startAct(follow)) P.buffer = null;
      return;
    }
    if (P.act === null) {
      if (name === 'drink' && P.flasks <= 0) { P.buffer = null; return; }
      const say = (t, c) => { P.buffer = null; floatText(t, player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), 'word', c || '#4a7bff'); };
      if (name === 'cast' && P.mana < boltCost()) return say('not enough mana');
      if (name === 'throw' && (P.cd.z > 0 || P.st < 6)) { P.buffer = null; return; }
      if (name === 'volley') { if (PR.level < 3) return say('Arc Volley unlocks at level 3', '#ffd36a'); if (P.cd.v > 0) { P.buffer = null; return; } if (P.mana < 50) return say('not enough mana'); }
      if (isMp(name)) { if (!P.mount) { P.buffer = null; return; } const pw = MOUNT_POWERS[P.mount.type][name]; if (P.cd[name] > 0) { P.buffer = null; return; } if (P.mana < pw.mana) return say('not enough mana'); }
      if (name === 'spin') { if (PR.level < SPIN_LV) return say(`Blade Spin unlocks at level ${SPIN_LV}`, '#ffd36a'); if (P.mount) return say('Not while riding', '#ffd36a'); if (P.cd.h > 0) { P.buffer = null; return; } if (P.mana < SPIN_MANA) return say('not enough mana'); }
      if (name === 'slide' && (P.mount || P.st < 4)) { P.buffer = null; return; }
      if (name === 'hook') { if (PR.level < HOOK_LV) return say(`Moonhook unlocks at level ${HOOK_LV}`, '#ffd36a'); if (P.mount) return say('Not while riding', '#ffd36a'); if (P.cd.g > 0) { P.buffer = null; return; } if (P.mana < HOOK_MANA) return say('not enough mana'); }
      if (name === 'leap') { if (!PR.warden) return say("Beat the Warden to learn this", '#ffd36a'); if (P.cd.x > 0) { P.buffer = null; return; } if (P.mana < 25) return say('not enough mana'); }
      if (name !== 'light') P.combo = 0;
      if (startAct(name)) P.buffer = null;
    } else if (P.act === 'light' && name === 'light' && P.combo < 2 && P.actT > P.actDur * 0.55) {
      P.combo++; P.act = null; startAct('light'); P.buffer = null;
    } else if (P.act === 'light' && name === 'roll' && P.actT > P.actDur * 0.5) {
      P.act = null; startAct('roll'); P.buffer = null;
    } else if (P.act === 'gore' && (name === 'light' || name === 'heavy') && P.actT > P.actDur * 0.6) {
      P.act = null; startAct(name); P.buffer = null;
    }
  }

  function playerStrike(dmg, poiseDmg, range, arc, heavy) {
    liveTargets().forEach(t => {
      if (Math.abs(t.pos.y - player.position.y) > 2.5) return;
      const d = flatDist(player.position, t.pos);
      const ang = Math.abs(angDiff(P.facing, yawTo(player.position, t.pos)));
      if (d > range + t.radius || ang > arc / 2) return;
      strike(t, dmg * PR.dmg * (G.env.dmg || 1) * sneakMult(t), poiseDmg, heavy); gearOnHit(dmg * PR.dmg);
    });
  }
  function damageBoss(dmg, poiseDmg, heavy) {
    const dmgOut = Math.round(dmg * (0.9 + Math.random() * 0.2) * (B.state === 'stagger' ? 1.5 : 1) * (P.buffDmg > 0 ? 1.5 : 1));
    B.hp = Math.max(0, B.hp - dmgOut);
    B.flash = 1;
    G.hitstop = heavy ? 0.11 : 0.06; G.shake = Math.max(G.shake, heavy ? 0.35 : 0.15);
    const hp = boss.position.clone().add(new THREE.Vector3(0, 2.6, 0));
    burst(hp.x, hp.y, hp.z, heavy ? 26 : 14, heavy ? 7 : 5);
    floatText(String(dmgOut), hp, heavy || B.state === 'stagger' || P.buffDmg > 0 ? 'big' : '', P.buffDmg > 0 ? '#ff3b3b' : null);
    sfx(heavy ? 'heavyhit' : 'hit');
    if (B.state !== 'stagger') {
      B.poise -= poiseDmg;
      if (B.poise <= 0) staggerBoss(1.8, 'STAGGERED');
    }
    if (B.hp <= 0) killBoss();
  }

  function staggerBoss(dur, word) {
    B.state = 'stagger'; B.t = 0; B.dur = dur; B.atk = null; B.poise = 100; hideTele();
    floatText(word, boss.position.clone().add(new THREE.Vector3(0, 5.2, 0)), 'word');
  }

  // Returns true if the hit connected
  function hitPlayer(dmg, src, kbStrength, parryable, attacker) {
    if (G.state === 'dead' || G.state === 'won' || G.state === 'intro' || G.shop) return false;
    dmg *= (attacker && attacker.isCreep) ? attacker.mult * G.env.creepDmg * (attacker.rallyT > 0 ? 1.35 : 1) * (attacker.maimT > 0 ? 0.6 : 1) : (attacker && attacker.pow) ? attacker.pow : G.dmgMult;
    dmg *= DIFF().taken; // Gentle difficulty softens every hit (core/15b-difficulty)
    // Blade Spin: 40% less damage, no flinch, no knockback
    const spin = heroUnstoppable();
    if (spin) dmg *= 0.6;
    if (P.iframe > 0) {
      // A perfect dodge: the hit would have landed mid-roll. Flow follows.
      if (P.act === 'roll' && !P.flowed) {
        P.flowed = true; P.flow = FLOW_TIME + relicBonus('flow'); P.st = Math.min(P.stMax, P.st + 15);
        sfx('flow'); burst(player.position.x, player.position.y + 1, player.position.z, 16, 4);
        floatText('FLOW', player.position.clone().add(new THREE.Vector3(0, 2.6, 0)), 'word', '#bff6ff');
      } else floatText('dodged', player.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 'word');
      return false;
    }
    P.calm = 0;
    const facingSrc = Math.abs(angDiff(P.facing, yawTo(player.position, src))) < 1.9;
    if (P.block && facingSrc) {
      if (parryable && P.blockT < 0.2) {
        G.parries++; sfx('parry'); G.hitstop = 0.14; G.shake = 0.3;
        const at = player.position.clone().add(fwdOf(P.facing).multiplyScalar(0.7)).setY(1.2);
        burst(at.x, at.y, at.z, 30, 8);
        floatText('PARRY', player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), 'word');
        P.riposte = RIPOSTE_TIME;
        if (relicHas('ward')) { P.mana = Math.min(P.manaMax, P.mana + 25); P.st = P.stMax; floatText('Wardstone', player.position.clone().add(new THREE.Vector3(0, 2.9, 0)), 'word', '#bff6ff'); }
        if (attacker && attacker.isCreep) { attacker.stun = 1.3; attacker.atk = null; attacker.tele.hide(); }
        else if (attacker && attacker.isRaider) { attacker.state = 'rest'; attacker.t = 0; attacker.tele.hide(); }
        else if (attacker && attacker.isEye) eyeParried();
        else if (attacker) staggerRoyal(attacker, 1.3, 'STUNNED'); else staggerBoss(1.3, 'STUNNED');
        return false;
      }
      sfx('clang'); G.shake = Math.max(G.shake, 0.15);
      P.st -= dmg * 1.3; P.stDelay = 0.8;
      if (P.st < 0) {
        P.st = 0; P.block = false;
        floatText('guard broken', player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), 'word');
        dmg = Math.round(dmg * 0.6);
      } else {
        dmg = Math.round(dmg * 0.2);
        const at = player.position.clone().add(fwdOf(P.facing).multiplyScalar(0.6)).setY(1.1);
        burst(at.x, at.y, at.z, 10, 4);
        kbStrength *= 0.4;
      }
    } else if (spin) { sfx('clang'); G.shake = Math.max(G.shake, 0.2); }
    else {
      sfx('hurt');
      P.act = 'hurt'; P.actT = 0; P.actDur = 0.4; P.combo = 0;
      ui.flash.style.opacity = '1'; setTimeout(() => { ui.flash.style.opacity = '0'; }, 120);
      G.shake = Math.max(G.shake, 0.45); G.hitstop = 0.07;
    }
    if (dmg > 0 && P.armor > 0) {
      const absorbed = Math.min(P.armor, dmg);
      P.armor -= absorbed; dmg -= absorbed;
      floatText(`-${Math.round(absorbed)} armour`, player.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 'word', '#3af0ff');
    }
    if (dmg > 0) {
      dmg = Math.round(dmg);
      P.hp = Math.max(0, P.hp - dmg); G.hitsTaken++;
      floatText(String(dmg), player.position.clone().add(new THREE.Vector3(0, 2, 0)), 'hurt');
    }
    const away = new THREE.Vector3(player.position.x - src.x, 0, player.position.z - src.z);
    if (away.lengthSq() < 1e-4) away.copy(fwdOf(P.facing)).negate();
    P.kb.copy(away.normalize().multiplyScalar(spin ? 0 : kbStrength));
    if (P.hp <= 0) { if (G.realm === 'spirit') forceReturn(); else killPlayer(); }
    return true;
  }
