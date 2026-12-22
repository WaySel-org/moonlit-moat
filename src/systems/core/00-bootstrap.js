  if (!window.THREE) { document.body.insertAdjacentHTML('beforeend', '<div id="err">The 3D library did not load. Reload the page to try again.</div>'); return; }
  const $ = s => document.querySelector(s);
  // Graphics quality: 'high' (Enhanced, default) or 'low' (Classic). Enhanced turns every Lambert surface into a
  // physically based one before anything is built; render/56-graphics.js adds shadows, bloom and grading.
  const GFX = (() => { try { return localStorage.getItem('moonlit-moat.gfx') || 'high'; } catch (e) { return 'high'; } })();
  if (GFX === 'high') {
    const Std = THREE.MeshStandardMaterial;
    THREE.MeshLambertMaterial = function (p) {
      const o = Object.assign({}, p); ['combine', 'reflectivity', 'refractionRatio', 'flatShading'].forEach(k => delete o[k]);
      return new Std(Object.assign({ roughness: 0.86, metalness: 0 }, o));
    };
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S = { mode: 2, pal: 0, cell: 4, gain: 2.6, edges: true, reflect: true, sound: true };
  let DPR = Math.min(window.devicePixelRatio || 1, 1.5);   // drawing resolution; the loop lowers it when frames run slow
  const DPR_MAX = DPR;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { document.body.insertAdjacentHTML('beforeend', '<div id="err">This browser could not start WebGL, which the demo needs.</div>'); return; }
  renderer.setPixelRatio(DPR);
  $('#stage').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.autoUpdate = false; // The frame loop shares one world-matrix update across scene passes.
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);
  const mirrorCam = new THREE.PerspectiveCamera(58, 1, 0.1, 900);

  let seed = 11;
  const sr = () => (seed = (seed * 16807) % 2147483647, (seed - 1) / 2147483646);

  function canvasTex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (rep) t.repeat.set(rep[0], rep[1]);
    return t;
  }
