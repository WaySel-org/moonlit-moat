  // ---------- Difficulty: Gentle or Normal, chosen at the mode picker or from Pause ----------
  // Gentle is for new players: every hit taken is softened, the Gate Warden has less health, and its hunts come half as
  // often and end sooner. Normal is the game as it always was. One setting per browser, shared by both modes.
  const DIFFS = {
    gentle: { taken: 0.55, wardenHp: 0.7, huntEvery: 360, huntSecs: 30, note: 'Softer hits, a weaker Warden, hunts every 6 minutes.' },
    normal: { taken: 1, wardenHp: 1, huntEvery: 180, huntSecs: 45, note: 'As made: the Warden hunts every 3 minutes.' }
  };
  let diffKey = 'normal';
  try { const d = localStorage.getItem('moonlit-moat.difficulty'); if (DIFFS[d]) diffKey = d; } catch (e) { /* storage blocked */ }
  const DIFF = () => DIFFS[diffKey];
  function setDifficulty(k) {
    if (!DIFFS[k]) return;
    diffKey = k;
    try { localStorage.setItem('moonlit-moat.difficulty', k); } catch (e) { /* private mode */ }
    document.querySelectorAll('.diffseg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.d === k)));
    const n = document.getElementById('diffnote'); if (n) n.textContent = DIFFS[k].note;
  }
  document.querySelectorAll('.diffseg').forEach(seg => seg.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-d]'); if (!b) return;
    setDifficulty(b.dataset.d);
  }));
  setDifficulty(diffKey);
