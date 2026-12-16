  // ---------- Pause ----------
  function setPause(on) {
    if (on && (G.state === 'dead' || G.state === 'won' || G.shop)) return;
    G.paused = on; ui.pauseEl.hidden = !on; keys.clear(); document.body.classList.toggle('paused', on); narratePause(on);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function togglePause() { setPause(!G.paused); }
  document.getElementById('pausebtn').addEventListener('click', togglePause);
  document.getElementById('resumebtn').addEventListener('click', () => setPause(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden && !G.menu) setPause(true); });
  window.addEventListener('blur', () => { if (!G.menu) setPause(true); });
