// FX - spark and ember effects played by Effekseer (github.com/effekseer/Effekseer, MIT). Loaded after the start; the game is complete without it.
export async function createFx(renderer) {
  try {
    if (!globalThis.effekseer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../vendor/effekseer/effekseer.min.js', import.meta.url).href; s.onload = ok; s.onerror = () => no(new Error('script')); document.head.append(s); });
    await new Promise((ok, no) => effekseer.initRuntime(new URL('../vendor/effekseer/effekseer.wasm', import.meta.url).href, ok, no));
    const x = effekseer.createContext(); x.init(renderer.getContext(), { instanceMaxCount: 2000, squareMaxCount: 4000 }); x.setRestorationOfStatesFlag(false); renderer.resetState();
    const load = (name) => new Promise((ok) => { const e = x.loadEffect(new URL(`../assets/fx/${name}.efkefc`, import.meta.url).href, 1, () => ok(e), () => ok(null)); });
    const [sparks, embers] = await Promise.all([load('sparks'), load('embers')]); renderer.resetState(); const kinds = { sparks, embers }, live = []; let owed = 0;
    return {
      kinds,
      play(kind, px, py, pz, size = 1, life = 3) { const e = kinds[kind]; if (!e) return null; if (live.length > 10) live.shift().h.stop(); const h = x.play(e, px, py, pz); if (!h) return null; h.setScale(size, size, size); live.push({ h, t: life }); return h; },
      update(dt) { owed += dt; for (let i = live.length - 1; i >= 0; i--) { live[i].t -= dt; if (live[i].t < 0) { live[i].h.stopRoot(); if (live[i].t < -2 || !live[i].h.exists) live.splice(i, 1); } } },
      /** called right after the scene is drawn, while its picture and depth are still bound */
      draw(camera) { if (!live.length) { owed = 0; return; } x.update(owed * 60); owed = 0; x.setProjectionMatrix(camera.projectionMatrix.elements); x.setCameraMatrix(camera.matrixWorldInverse.elements); x.draw(); renderer.resetState(); },
      get playing() { return live.length; },
    };
  } catch (e) { console.warn('Effekseer is not available', e?.message || e); return null; }
}
