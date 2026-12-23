  // ---------- Scenes: short in-engine cutscenes played from a script (Loremaster) ----------
  // A scene is data, so a new one is a script rather than new code:
  //   len    seconds
  //   shots  [t0, t1, from, to, look0, look1, lens]: the camera eases from -> to; a null look aims just under the moon.
//          Back-to-back shots that don't share a position are cuts. lens (optional): { fov: n or [from, to] in degrees
//          (58 is the game's own; 24-35 reads as a long lens, 70+ as wide), ease: 'lin' for a steady move,
//          sway: metres of slow handheld drift }
  //   lines  [t0, t1, who, text]: the letterbox caption ('' who for narration)
  //   cues   [t, fn]: fired once each, in order, while the scene plays (not when it is skipped)
  //   start(), tick(t, real), end(skipped): optional; end() must leave the world as if the scene had played
  //   once   an id: the scene plays once per save (G.story.prog.seen)
  // Every scene can be skipped (Enter, Space, Esc or a tap) and pauses with the game.
  const SC = { on: null, t: 0, cue: 0, cp: new THREE.Vector3(), cl: new THREE.Vector3(), fov: 58 };
  const SC_FOV = camera.fov;
  const scEl = document.createElement('div'); scEl.id = 'cutscene'; scEl.hidden = true;
  scEl.innerHTML = '<div class="bar top"></div><div class="bar bottom"><div class="who"></div><div class="line"></div></div><div class="skip">Enter or tap to skip</div><div class="flash"></div>';
  document.body.appendChild(scEl);
  const scWho = scEl.querySelector('.who'), scLine = scEl.querySelector('.line'), scFlash = scEl.querySelector('.flash');
  scEl.addEventListener('pointerdown', ev => { ev.preventDefault(); skipScene(); });
  const pv = (x, y, z) => new THREE.Vector3(x, y, z);
  const scEase = s => s * s * (3 - 2 * s);
  const moonAim = () => moon.position.clone().setY(moon.position.y - 4);
  const sceneSeen = id => !!(G.story.prog.seen || {})[id];
  const sceneOn = () => !!SC.on;
  const sceneTime = () => SC.on ? +SC.t.toFixed(1) : -1;
  const sceneFlash = o => { scFlash.style.opacity = String(Math.max(0, o)); };

  function playScene(S) {
    if (SC.on || (S.once && sceneSeen(S.once))) return false;
    SC.on = S; SC.t = 0; SC.cue = 0; G.cutscene = true;
    scEl.hidden = false; document.body.classList.add('cutscene'); ui.banner.hidden = true; sceneFlash(0);
    scWho.textContent = scLine.textContent = '';
    if (S.start) S.start();
    return true;
  }
  function endScene(skipped) {
    const S = SC.on; if (!S) return;
    SC.on = null; G.cutscene = false;
    scEl.hidden = true; document.body.classList.remove('cutscene'); sceneFlash(0);
    setLens(SC_FOV);
    if (S.once) { const p = G.story.prog; (p.seen = p.seen || {})[S.once] = 1; }
    if (S.end) S.end(!!skipped);
  }
  function skipScene() { endScene(true); }
  // The lake's mirror camera must share the lens, or the reflection slides out of place
  function setLens(f) {
    if (camera.fov === f) return;
    camera.fov = mirrorCam.fov = f; camera.updateProjectionMatrix(); mirrorCam.updateProjectionMatrix();
  }
  // Called by the camera in core/53-loop: during a scene its shot replaces the follow camera
  function sceneCam(cp, cl) { if (SC.on) { cp.copy(SC.cp); cl.copy(SC.cl); setLens(SC.fov); } }

  function updateScene(real) {
    const S = SC.on; if (!S) return;
    keys.clear(); P.iframe = Math.max(P.iframe, 0.5);
    if (G.paused) return;
    const t = SC.t += Math.max(0, real), sh = S.shots;
    const s = sh.find(x => t < x[1]) || sh[sh.length - 1], o = s[6] || {}, u = clamp((t - s[0]) / (s[1] - s[0]), 0, 1);
    const k = o.ease === 'lin' ? u : scEase(u), f = o.fov || SC_FOV;
    SC.cp.copy(s[2]).lerp(s[3], k);
    SC.cl.copy(s[4] || moonAim()).lerp(s[5] || moonAim(), k);
    if (o.sway) SC.cp.add(pv(Math.sin(t * 0.9) * o.sway, Math.sin(t * 1.3 + 1) * o.sway * 0.6, Math.cos(t * 0.7) * o.sway));
    SC.fov = Array.isArray(f) ? f[0] + (f[1] - f[0]) * k : f;
    const cues = S.cues || [];
    while (SC.cue < cues.length && t >= cues[SC.cue][0]) cues[SC.cue++][1]();
    if (S.tick) S.tick(t, real);
    if (SC.on !== S) return; // a cue or tick ended it
    const line = S.lines.find(l => t >= l[0] && t < l[1]);
    scWho.textContent = line ? line[2] : ''; scLine.textContent = line ? line[3] : '';
    if (t >= S.len) endScene(false);
  }
