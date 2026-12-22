  // ---------- Scenes: short in-engine cutscenes played from a script (Loremaster) ----------
  // A scene is data, so a new one is a script rather than new code:
  //   len    seconds
  //   shots  [t0, t1, from, to, look0, look1]: the camera eases from -> to; a null look aims just under the moon
  //   lines  [t0, t1, who, text]: the letterbox caption ('' who for narration)
  //   cues   [t, fn]: fired once each, in order, while the scene plays (not when it is skipped)
  //   start(), tick(t, real), end(skipped): optional; end() must leave the world as if the scene had played
  //   once   an id: the scene plays once per save (G.story.prog.seen)
  // Every scene can be skipped (Enter, Space, Esc or a tap) and pauses with the game.
  const SC = { on: null, t: 0, cue: 0, cp: new THREE.Vector3(), cl: new THREE.Vector3() };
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
    if (S.once) { const p = G.story.prog; (p.seen = p.seen || {})[S.once] = 1; }
    if (S.end) S.end(!!skipped);
  }
  function skipScene() { endScene(true); }
  // Called by the camera in core/53-loop: during a scene its shot replaces the follow camera
  function sceneCam(cp, cl) { if (SC.on) { cp.copy(SC.cp); cl.copy(SC.cl); } }

  function updateScene(real) {
    const S = SC.on; if (!S) return;
    keys.clear(); P.iframe = Math.max(P.iframe, 0.5);
    if (G.paused) return;
    const t = SC.t += Math.max(0, real), sh = S.shots;
    const s = sh.find(x => t < x[1]) || sh[sh.length - 1], k = scEase(clamp((t - s[0]) / (s[1] - s[0]), 0, 1));
    SC.cp.copy(s[2]).lerp(s[3], k);
    SC.cl.copy(s[4] || moonAim()).lerp(s[5] || moonAim(), k);
    const cues = S.cues || [];
    while (SC.cue < cues.length && t >= cues[SC.cue][0]) cues[SC.cue++][1]();
    if (S.tick) S.tick(t, real);
    if (SC.on !== S) return; // a cue or tick ended it
    const line = S.lines.find(l => t >= l[0] && t < l[1]);
    scWho.textContent = line ? line[2] : ''; scLine.textContent = line ? line[3] : '';
    if (t >= S.len) endScene(false);
  }
