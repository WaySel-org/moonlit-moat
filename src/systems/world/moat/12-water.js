  // ---------- Water ----------
  const reflRT = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: true });
  const drops = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0));
  let dropIdx = 0;
  function spawnDrop(x, z, str) { drops[dropIdx].set(x, z, uTime.value, str); dropIdx = (dropIdx + 1) % drops.length; }
  const waterU = { tRefl: { value: reflRT.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uTime, uOn: { value: 1 }, uDrops: { value: drops },
    uWin: { value: new THREE.Vector4(0, 0, 1, 1) }, uFill: { value: new THREE.Vector4(1, 1, 1, 1) } };
  const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 0.05, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tRefl; uniform vec2 uRes; uniform vec4 uFill; uniform float uTime; uniform float uOn; uniform vec4 uDrops[6]; uniform vec4 uWin;
      varying vec3 vW;
      void main(){
        vec2 grad = vec2(cos(vW.x * 1.3 + uTime * 1.1), cos(vW.z * 1.7 - uTime * 0.9)) * 0.006;
        for (int i = 0; i < 6; i++) {
          vec4 d = uDrops[i]; float age = uTime - d.z;
          if (age < 0.0 || age > 4.0) continue;
          vec2 v = vW.xz - d.xy; float r = length(v) + 1e-4;
          float front = age * 2.2;
          float env = exp(-pow((r - front) * 1.4, 2.0)) * (1.0 - age / 4.0) * d.w;
          grad += (v / r) * (-sin((r - front) * 7.0) * env) * 0.05;
        }
        vec2 uv = gl_FragCoord.xy / uRes;
        uv.y = 1.0 - uv.y;
        uv += grad;
        uv = min(clamp((uv - uWin.xy) / uWin.zw, 0.0, 1.0) * uFill.xy, uFill.zw);
        vec3 deep = vec3(0.02, 0.05, 0.07);
        vec3 col = uOn > 0.5 ? mix(deep, texture2D(tRefl, uv).rgb * 0.92, 0.85) : vec3(0.05, 0.11, 0.14);
        col += vec3(0.55, 0.65, 0.72) * smoothstep(0.02, 0.07, length(grad)) * 0.22;
        gl_FragColor = vec4(col, 1.0);
      }`
  }));
  water.position.set(LAKE.x, -0.02, LAKE.z);
  scene.add(water);
  // The reflection renders only the window of the screen the lake covers, so the mirror camera culls whatever the lake
  // cannot show and fills fewer pixels. lakeWindow() returns that window as (u0, v0, u1, v1), 0..1 from the bottom left,
  // padded for the ripples, which push the lookup up to about 0.05 of the screen.
  const lakeRim = Array.from({ length: 16 }, (_, i) => {
    const a = i / 16 * TAU, r = (LAKE.r + 0.05) / Math.cos(Math.PI / 16);
    return new THREE.Vector3(LAKE.x + Math.cos(a) * r, -0.02, LAKE.z + Math.sin(a) * r);
  });
  const rimV = new THREE.Vector3(), lakeWin = new THREE.Vector4();
  function lakeWindow(cam) {
    let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
    for (const p of lakeRim) {
      rimV.copy(p).applyMatrix4(cam.matrixWorldInverse);
      if (rimV.z > -cam.near) return lakeWin.set(0, 0, 1, 1);   // the rim passes behind the camera: keep the whole view
      rimV.applyMatrix4(cam.projectionMatrix);
      x0 = Math.min(x0, rimV.x); x1 = Math.max(x1, rimV.x); y0 = Math.min(y0, rimV.y); y1 = Math.max(y1, rimV.y);
    }
    const c = v => clamp(v * 0.5 + 0.5, 0, 1), pad = 0.12;
    return lakeWin.set(c(x0 - pad), c(y0 - pad), c(x1 + pad), c(y1 + pad));
  }
