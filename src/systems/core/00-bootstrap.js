  if (!window.THREE) { document.body.insertAdjacentHTML('beforeend', '<div id="err">The 3D library did not load. Reload the page to try again.</div>'); return; }
  const $ = s => document.querySelector(s);
  // Graphics quality: 'high' (Enhanced, default) or 'low' (Classic). Enhanced turns every Lambert surface into a
  // physically based one before anything is built; render/56-graphics.js adds shadows, bloom and grading.
  // With no saved choice, a software renderer or an old integrated chip starts in Classic (see GPU_TIER below).
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { document.body.insertAdjacentHTML('beforeend', '<div id="err">This browser could not start WebGL, which the demo needs.</div>'); return; }
  renderer.setPixelRatio(DPR);
  $('#stage').appendChild(renderer.domElement);
  // What the browser says it draws with. 0: software or an old integrated chip, 1: integrated or mobile, 2: the rest.
  // Firefox reports many Intel chips under one old name, so it never lands in 0 on the name alone.
  const GPU_NAME = (() => {
    try {
      const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    } catch (e) { return ''; }
  })();
  const GPU_TIER = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(GPU_NAME) ? 0
    : /intel/i.test(GPU_NAME) && /\bHD Graphics/i.test(GPU_NAME) && !/firefox/i.test(navigator.userAgent) ? 0
    : /intel|vega|radeon(\(tm\))? graphics|radeon r\d|mali|adreno|powervr/i.test(GPU_NAME) ? 1 : 2;
  const GFX = (() => {
    let pick = '';
    try { pick = localStorage.getItem('moonlit-moat.gfx') || ''; } catch (e) { /* private mode: fall through */ }
    return pick === 'high' || pick === 'low' ? pick : GPU_TIER === 0 ? 'low' : 'high';
  })();
  // Automatic quality (render/56-graphics.js) moves these while the game runs. RS scales the 3D scene's resolution
  // under a full-size glyph pass; shEvery and refl thin out the shadow and lake-reflection passes.
  let RS = 1;
  // Three sizes point sprites from the canvas, not from the target they are drawn into, so on a smaller scene
  // they would swell. Every PointsMaterial shrinks with the render scale instead.
  const uRS = { value: 1 };
  {
    const Pts = THREE.PointsMaterial;
    THREE.PointsMaterial = function (p) {
      const m = new Pts(p);
      m.onBeforeCompile = sh => { sh.uniforms.uRS = uRS; sh.vertexShader = 'uniform float uRS;\n' + sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * uRS;'); };
      return m;
    };
  }
  const QUAL = { level: 0, shEvery: 1, shHalf: false, refl: 1, frame: 0 };
  if (GFX === 'high') {
    const Std = THREE.MeshStandardMaterial;
    THREE.MeshLambertMaterial = function (p) {
      const o = Object.assign({}, p); ['combine', 'reflectivity', 'refractionRatio', 'flatShading'].forEach(k => delete o[k]);
      return new Std(Object.assign({ roughness: 0.86, metalness: 0 }, o));
    };
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S = { mode: 2, pal: 0, cell: 4, gain: 2.6, edges: true, reflect: true, sound: true };
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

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
