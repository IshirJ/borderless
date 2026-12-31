// NAV - people on foot find their way round buildings with Recast Navigation (github.com/recastnavigation, MIT), using a walk map built once by tools/bake-nav.js.
// Without the file or WebAssembly everything still works: they walk straight at you, as before.
import { bytes } from './bytes.js';
export async function createNav(city, url = './assets/light/walk.bin') {
  try {
    const [core, wasm, file] = await Promise.all([import('../vendor/recast/core.mjs'), import('../vendor/recast/recast-navigation.wasm.js'), bytes(url)]);
    const data = new Uint8Array(file);
    await core.init(() => wasm.default({ locateFile: (f) => new URL('../vendor/recast/' + f, import.meta.url).href }));
    const { navMesh } = core.importNavMesh(data), query = new core.NavMeshQuery(navMesh), box = { x: 3, y: 4, z: 3 };
    const at = (x, z) => ({ x, y: city.heightAt(x, z), z });
    function path(x0, z0, x1, z1) { const r = query.computePath(at(x0, z0), at(x1, z1), { halfExtents: box }); return r.success ? r.path : []; }
    /** the next point to walk to for someone who wants to reach (x, z); asks for a new route about once a second */
    function steer(who, x, z, dt) {
      const n = who.nav ||= { t: 0, path: [], i: 0 }; n.t -= dt;
      if (n.t <= 0) { n.t = .8 + Math.random() * .5; n.path = path(who.x, who.z, x, z); n.i = 1; }
      while (n.i < n.path.length - 1 && Math.hypot(n.path[n.i].x - who.x, n.path[n.i].z - who.z) < .7) n.i++;
      return n.path[n.i] || null;
    }
    return { path, steer };
  } catch (e) { console.warn('walk map not available', e.message); return null; }
}
