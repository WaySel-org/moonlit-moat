  // ---------- ASCII post-process pass ----------
  const RAMP = " .:-=+*#%", EDGE = "|-/\\";
  const sceneRT = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: true });
  // Gameplay mask: red = you and friendly things, green = enemies and danger. Drawn through walls.
  const maskRT = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  const postU = {
    tScene: { value: sceneRT.texture }, tMask: { value: maskRT.texture }, tAtlas: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
    uCell: { value: 8 }, uCount: { value: RAMP.length }, uTotal: { value: RAMP.length + EDGE.length },
    uMode: { value: S.mode }, uPal: { value: 0 }, uEdges: { value: 1 }, uGain: { value: S.gain }, uLine: { value: DPR }, uSpirit: { value: 0 }, uEye: { value: 0 }, uTime
  };
  const postMat = new THREE.ShaderMaterial({
    uniforms: postU, depthTest: false, depthWrite: false,
    vertexShader: `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tScene; uniform sampler2D tMask; uniform sampler2D tAtlas; uniform sampler2D tBloom; uniform float uBloom; uniform vec2 uRes;
      uniform float uCell, uCount, uTotal, uMode, uPal, uEdges, uGain, uLine, uSpirit, uEye, uTime;
      float L(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
      // Enhanced raw view: glow, a filmic curve, a touch more colour and a soft vignette
      vec3 grade(vec3 c, vec2 fc){
        if (uBloom < 0.5) return c;
        c += min(texture2D(tBloom, fc / uRes).rgb * 0.6, vec3(0.45));
        c *= 1.18; c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
        float l = L(c); c = mix(vec3(l), c, 1.12);
        vec2 v = fc / uRes - 0.5; c *= 1.0 - 0.38 * pow(length(v) * 1.35, 2.4);
        return c;
      }
      vec3 cellCol(vec2 ci){
        vec2 b = ci * uCell; float q = uCell * 0.25;
        return 0.25 * (texture2D(tScene, (b + vec2(q, q)) / uRes).rgb + texture2D(tScene, (b + vec2(3.0*q, q)) / uRes).rgb
                     + texture2D(tScene, (b + vec2(q, 3.0*q)) / uRes).rgb + texture2D(tScene, (b + vec2(3.0*q, 3.0*q)) / uRes).rgb);
      }
      // The eye's night (Season 1): a red shade over the world, not a new light. Colours keep their shape; blues and
      // greens dim toward the eye's red, the edges of the screen darken, and heroes and enemies (imp) are left alone
      vec3 eyeTone(vec3 c, vec2 fc, float imp){
        vec3 shade = c * vec3(1.0, 0.62, 0.52);
        vec2 v = fc / uRes - 0.5; shade *= 1.0 - 0.35 * smoothstep(0.25, 0.75, length(v) * 1.3);
        return mix(c, shade, uEye * 0.75 * (1.0 - imp));
      }
      float impAt(vec2 fc){ vec2 mk = texture2D(tMask, fc / uRes).rg; return max(step(0.5, mk.r), step(0.5, mk.g)); }
      float cellL(vec2 ci){ return L(texture2D(tScene, (ci + 0.5) * uCell / uRes).rgb) * uGain; }
      void main(){
        vec2 fc = gl_FragCoord.xy;
        float splitX = uRes.x * 0.5;
        if (uMode > 0.5 && uMode < 1.5 && abs(fc.x - splitX) < uLine) { gl_FragColor = vec4(0.94, 0.9, 0.76, 1.0); return; }
        if (uMode > 1.5 || (uMode > 0.5 && fc.x < splitX)) { vec3 rc = grade(texture2D(tScene, fc / uRes).rgb, fc); if (uEye > 0.001) rc = eyeTone(rc, fc, impAt(fc)); gl_FragColor = vec4(rc, 1.0); return; }
        vec2 ci = floor(fc / uCell);
        // In the spirit realm the world sways like a dream; gameplay stays put
        vec2 wfc = fc + uSpirit * vec2(sin(fc.y * 0.018 + uTime * 1.3) * 12.0, cos(fc.x * 0.014 + uTime * 0.9) * 8.0) * (uRes.y / 900.0);
        vec2 cw = floor(wfc / uCell);
        vec3 col = cellCol(cw);
        float lum = clamp(pow(L(col) * uGain, 0.8), 0.0, 1.0);
        // Gameplay objects stay bright and dense; the world recedes into dim, sparse glyphs
        vec2 mk = texture2D(tMask, (ci + 0.5) * uCell / uRes).rg;
        float friend = step(0.5, mk.r), foe = step(0.5, mk.g), imp = max(friend, foe);
        float lumE = lum * 0.6; lumE = lumE < 0.1 ? 0.0 : lumE;
        float lv = mix(lumE, max(lum, 0.62), imp);
        float g = floor(lv * (uCount - 1.0) + 0.5);
        if (imp < 0.5) g = min(g, uCount - 4.0);
        if (uEdges > 0.5 && lv > 0.06) {
          float tl = cellL(cw + vec2(-1.0, 1.0)), t = cellL(cw + vec2(0.0, 1.0)), tr = cellL(cw + vec2(1.0, 1.0));
          float l = cellL(cw + vec2(-1.0, 0.0)), r = cellL(cw + vec2(1.0, 0.0));
          float bl = cellL(cw + vec2(-1.0, -1.0)), b = cellL(cw + vec2(0.0, -1.0)), br = cellL(cw + vec2(1.0, -1.0));
          float gx = (tr + 2.0*r + br) - (tl + 2.0*l + bl);
          float gy = (tl + 2.0*t + tr) - (bl + 2.0*b + br);
          if (length(vec2(gx, gy)) > (imp > 0.5 ? 0.6 : 1.6)) {
            float a = mod(atan(gy, gx) + 3.14159265, 3.14159265);
            float e = (a < 0.3927 || a > 2.7489) ? 0.0 : (a < 1.1781 ? 3.0 : (a < 1.9635 ? 1.0 : 2.0));
            g = uCount + e;
          }
        }
        vec2 local = fract(fc / uCell);
        float m = texture2D(tAtlas, vec2((g + local.x) / uTotal, local.y)).r;
        float mx = max(col.r, max(col.g, col.b));
        vec3 hue = col / max(mx, 0.004);
        vec3 tint;
        if (uPal < 0.5) {
          vec3 env = mix(vec3(0.58, 0.6, 0.56), vec3(0.62, 0.6, 0.95), uSpirit) * (0.3 + 0.7 * lv);
          vec3 fr = mix(vec3(1.0, 0.95, 0.84), hue, 0.3);
          vec3 fo = mix(vec3(1.0, 0.42, 0.3), vec3(0.98, 0.45, 1.0), uSpirit);
          tint = imp < 0.5 ? env : (foe > 0.5 ? fo : fr);
        } else if (uPal < 1.5) {
          tint = mix(vec3(1.0), hue, 0.85) * (0.35 + 0.9 * lv) * (imp > 0.5 ? 1.15 : 0.7);
        } else if (uPal < 2.5) {
          tint = vec3(0.35, 1.0, 0.55) * (0.25 + lv) * (imp > 0.5 ? 1.2 : 0.6);
        } else {
          tint = vec3(1.0, 0.72, 0.3) * (0.25 + lv) * (imp > 0.5 ? 1.2 : 0.6);
        }
        vec3 bg = uPal < 0.5 ? vec3(0.03, 0.033, 0.035) : vec3(0.012, 0.018, 0.022);
        bg = mix(bg, vec3(0.06, 0.035, 0.11), uSpirit);
        float pulse = 0.5 + 0.5 * sin(uTime * 1.8);
        bg += vec3(0.16, 0.05, 0.26) * uSpirit * smoothstep(0.25, 0.75, length(fc / uRes - 0.5) * 1.4) * (0.55 + 0.45 * pulse);
        // Falling code rain over the scenery, only in the spirit realm
        vec3 rain = vec3(0.0);
        if (uSpirit > 0.01 && imp < 0.5) {
          float rows = uRes.y / uCell, seed = fract(sin(ci.x * 91.7) * 43758.5);
          float head = fract(uTime * (3.0 + seed * 8.0) / rows + seed * 7.0);
          float d = head - (1.0 - (ci.y + 0.5) / rows); if (d < 0.0) d += 1.0;
          float trail = (d < 0.2 && seed > 0.22) ? 1.0 - d / 0.2 : 0.0;
          if (trail > 0.0) {
            float rg = 1.0 + floor(fract(sin(dot(ci, vec2(12.9898, 78.233)) + floor(uTime * 8.0)) * 43758.5) * (uCount - 2.0));
            float rm = texture2D(tAtlas, vec2((rg + local.x) / uTotal, local.y)).r;
            rain = vec3(0.55, 0.95, 1.0) * rm * trail * 0.5 * uSpirit;
          }
        }
        vec3 oc = bg + tint * m + rain; if (uEye > 0.001) oc = eyeTone(oc, fc, imp);
        gl_FragColor = vec4(oc, 1.0);
      }`
  });
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  quad.frustumCulled = false;
  postScene.add(quad);

  function buildAtlas() {
    const s = Math.max(4, Math.round(S.cell * DPR));
    const chars = RAMP + EDGE;
    const c = document.createElement('canvas'); c.width = s * chars.length; c.height = s;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${s}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
    for (let i = 0; i < chars.length; i++) g.fillText(chars[i], i * s + s / 2, s / 2 + s * 0.04);
    const t = new THREE.CanvasTexture(c);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false;
    if (postU.tAtlas.value) postU.tAtlas.value.dispose();
    postU.tAtlas.value = t;
    postU.uCell.value = s;
  }
  buildAtlas();
  if (document.fonts && document.fonts.load) {
    Promise.race([document.fonts.load('600 16px "IBM Plex Mono"'), new Promise(r => setTimeout(r, 2500))]).then(buildAtlas, () => {});
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = mirrorCam.aspect = w / h;
    camera.updateProjectionMatrix(); mirrorCam.updateProjectionMatrix();
    sizeTargets();
  }
  // The glyph pass always fills the canvas. The scene, mask and reflection behind it follow the render scale RS,
  // and every shader reads them by 0..1 position, so a smaller scene just reads softer.
  function sizeTargets() {
    const fw = Math.floor(window.innerWidth * DPR), fh = Math.floor(window.innerHeight * DPR);
    const bw = Math.max(2, Math.floor(fw * RS)), bh = Math.max(2, Math.floor(fh * RS));
    sceneRT.setSize(bw, bh);
    maskRT.setSize(Math.max(2, bw >> 1), Math.max(2, bh >> 1));
    reflRT.setSize(Math.max(2, bw >> 1), Math.max(2, bh >> 1));
    postU.uRes.value.set(fw, fh);
    waterU.uRes.value.set(bw, bh); // the water draws into the scene target and reads the reflection by pixel
  }
  window.addEventListener('resize', resize);
  resize();
