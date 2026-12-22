  // ---------- How to play: shown once before the first game in this browser, and from the picker and Pause ----------
  // It explains the screen (what each corner holds) and the controls by their full names, so nobody has to find them
  // by pressing keys. Touch players see the touch buttons instead of the keys.
  const guideEl = $('#guide');
  let guideDone = null, guideWasMenu = false;
  function openGuide(then) {
    guideDone = then || null; guideWasMenu = !!G.menu;
    guideEl.classList.toggle('touch', document.body.classList.contains('touch'));
    G.menu = true; keys.clear(); guideEl.hidden = false; $('#guideclose').focus();
  }
  function closeGuide() {
    if (guideEl.hidden) return;
    guideEl.hidden = true; keys.clear();
    try { localStorage.setItem('moonlit-moat.guided', '1'); } catch (e) { /* private mode */ }
    const then = guideDone; guideDone = null;
    G.menu = guideWasMenu;
    if (then) then();
  }
  const guideSeen = () => { try { return localStorage.getItem('moonlit-moat.guided') === '1'; } catch (e) { return true; } };
  $('#guideclose').addEventListener('click', closeGuide);
  window.addEventListener('keydown', ev => {
    if (guideEl.hidden) return;
    if (ev.code === 'Enter' || ev.code === 'Escape' || ev.code === 'Space') { ev.preventDefault(); closeGuide(); }
    ev.stopImmediatePropagation();
  }, true);
  $('#guidebtn').addEventListener('click', () => openGuide());
