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
