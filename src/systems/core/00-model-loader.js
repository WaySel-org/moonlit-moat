  // Share the same-origin loader script and keep model scenes independent for animation.
  let modelLoader;
  function loadModel(asset, setup, warning) {
    const assets = window.MM_ASSETS;
    if (!assets || !assets[asset] || !assets.gltfLoader) return;
    if (!modelLoader) {
      modelLoader = new Promise((resolve, reject) => {
        const init = () => {
          if (!THREE.GLTFLoader) { reject(new Error('GLTFLoader did not initialize')); return; }
          // Load texture blob URLs through img-src, which allows them under the game's CSP.
          resolve(new THREE.GLTFLoader().register(parser => {
            parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
            return { name: 'mm_img_textures' };
          }));
        };
        if (THREE.GLTFLoader) { init(); return; }
        const script = document.createElement('script');
        script.src = assets.gltfLoader;
        script.onload = init;
        script.onerror = () => reject(new Error('Could not load GLTFLoader'));
        document.head.appendChild(script);
      });
    }
    modelLoader.then(loader => fetchModel(loader, assets[asset])).then(setup).catch(error => console.warn(warning, error));
  }
  // The build writes a gzip copy beside every model (<name>.glb.gz). Static hosts do not compress .glb on the fly,
  // so fetch the copy and unpack it with the browser's own DecompressionStream: no decoder, no WebAssembly, no CSP
  // change. If the copy is missing, or arrives already unpacked, or the browser has no DecompressionStream
  // (Safari before 16.4), or the copy does not parse, fall back to the plain file.
  function fetchModel(loader, url) {
    const plain = () => loader.loadAsync(url);
    if (typeof DecompressionStream !== 'function') return plain();
    return fetch(url + '.gz').then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.arrayBuffer();
    }).then(bytes => {
      const head = new Uint8Array(bytes, 0, 2);
      if (head[0] !== 0x1f || head[1] !== 0x8b) return bytes;
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }).then(bytes => new Promise((resolve, reject) => loader.parse(bytes, url.slice(0, url.lastIndexOf('/') + 1), resolve, reject)))
      .catch(plain);
  }
  // Frustum culling for model meshes. Three r128 culls a skinned mesh by its raw geometry's sphere, which ignores the
  // skeleton (100x off on the Mixamo rigs), so the models used to opt out of culling and drew in every pass from any
  // distance. Instead, measure the sphere once from the skinned rest pose and grow it SKIN_REACH times to cover the
  // clips. Across every clip of every model in assets/ (Dec 2026), no vertex reached past 2.8x the rest sphere.
  const SKIN_REACH = 3.2;
  const skinPoint = new THREE.Vector3();
  const MODEL_CASTERS = [];   // model meshes that cast shadows; render/56-graphics.js drops the off-screen ones each frame
  function skinBounds(o) {
    o.frustumCulled = true;
    if (o.castShadow && !o.userData.caster) { o.userData.caster = true; MODEL_CASTERS.push(o); }
    if (!o.isSkinnedMesh || o.geometry.userData.skinSphere) return;
    let top = o; while (top.parent) top = top.parent;
    top.updateMatrixWorld(true); o.skeleton.update();
    const geo = o.geometry, pos = geo.attributes.position, step = Math.max(1, Math.floor(pos.count / 400)), box = new THREE.Box3();
    // The models store skin weights as normalized bytes (tools/optimize_models.mjs). The shader reads them as 0..1, but
    // r128's boneTransform reads the raw 0..255, so measure with a float copy and put the bytes back.
    const weights = geo.attributes.skinWeight, packed = weights && weights.normalized;
    if (packed) {
      const scale = 1 / ((1 << (weights.array.BYTES_PER_ELEMENT * 8)) - 1), floats = new Float32Array(weights.count * 4);
      for (let i = 0; i < weights.count; i++) {
        floats[i * 4] = weights.getX(i) * scale; floats[i * 4 + 1] = weights.getY(i) * scale;
        floats[i * 4 + 2] = weights.getZ(i) * scale; floats[i * 4 + 3] = weights.getW(i) * scale;
      }
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(floats, 4));
    }
    for (let i = 0; i < pos.count; i += step) box.expandByPoint(o.boneTransform(i, skinPoint.fromBufferAttribute(pos, i)));
    if (packed) geo.setAttribute('skinWeight', weights);
    const s = box.getBoundingSphere(new THREE.Sphere());
    s.radius *= SKIN_REACH;
    o.geometry.boundingSphere = s; o.geometry.userData.skinSphere = true;
  }
