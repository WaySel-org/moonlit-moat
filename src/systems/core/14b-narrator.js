  // ---------- Narrator: the story read aloud from recorded clips ----------
  // narrate(id) plays assets/voice/<id>.mp3 (or .m4a, .ogg, .wav), which tools/build.py ships lazily as
  // MM_ASSETS.voice, so the clips sit outside the first-load budget and come from our own origin. The script, with
  // every id, is docs/narration-script.md. A line with no recording yet stays silent; its subtitle still shows.
  // o.queue plays after what is already speaking instead of cutting it off. The Renderer panel's "Story narration"
  // box turns it off; the choice is remembered in this browser.
  const NARR = { on: true, q: [], a: null };
  try { NARR.on = localStorage.getItem('moonlit-moat.narrate') !== '0'; } catch (e) { /* storage blocked */ }
  const voiceUrl = id => ((window.MM_ASSETS || {}).voice || {})[id];
  function narrNext() {
    const id = NARR.q.shift();
    if (!id) { NARR.a = null; return; }
    const a = NARR.a = new Audio(voiceUrl(id));
    a.onended = a.onerror = narrNext;
    if (!G.paused) a.play().catch(narrNext);
  }
  function narrate(id, o) {
    if (!NARR.on || !voiceUrl(id)) return;
    if (!(o && o.queue)) stopNarration();
    NARR.q.push(id); if (!NARR.a) narrNext();
  }
  function stopNarration() {
    NARR.q.length = 0;
    if (NARR.a) { NARR.a.onended = NARR.a.onerror = null; NARR.a.pause(); NARR.a = null; }
  }
  function narratePause(on) { if (NARR.a) { if (on) NARR.a.pause(); else NARR.a.play().catch(narrNext); } }
  $('#narrate').checked = NARR.on;
  $('#narrate').addEventListener('change', ev => {
    NARR.on = ev.target.checked; if (!NARR.on) stopNarration();
    try { localStorage.setItem('moonlit-moat.narrate', NARR.on ? '1' : '0'); } catch (e) { /* private mode */ }
  });
