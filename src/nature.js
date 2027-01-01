// NATURE - full trees and rocks near the camera only. The city keeps its light versions for distance; whatever comes close is swapped for a detailed one in the same place.
import * as THREE from 'three';
import { growTree, treeMaterials, clearLens } from './trees.js';
import { makeRock } from './rocks.js';

const zero = new THREE.Matrix4().makeScale(0, 0, 0), hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

export function createNature({ scene, city, mobile }) {
  const where = city.group.userData.where, group = new THREE.Group(); group.name = 'nature'; scene.add(group);
  const NEAR = mobile ? 13 : 24, FAR = mobile ? 48 : 95, ROCK = mobile ? 0 : 26, mats = treeMaterials(), _clear = [mats.wood || mats.bark, mats.leaves].forEach((m) => m?.isMaterial && clearLens(m)), sets = [], things = [], touched = new Set();
  function inst(geo, mat, cap, name, tint) { const m = new THREE.InstancedMesh(geo, mat, cap); m.name = name; m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tint) m.setColorAt(0, new THREE.Color(1, 1, 1)); m.visible = false; group.add(m); return m; }

  // two seeds of the street crowns, one wide crown for open ground
  const KINDS = [['round', 3], ['round', 8], ['tall', 5], ['wide', 4]].map(([crown, seed]) => {
    const near = growTree({ seed, height: 7, crown, detail: 'near' }), far = growTree({ seed, height: 7, crown, detail: 'far' });
    return { near: [inst(near.wood, mats.wood, 40, 'tree near'), inst(near.leaves, mats.leaves, 40, 'tree near')], far: [inst(far.wood, mats.wood, 220, 'tree mid'), inst(far.leaves, mats.leaves, 220, 'tree mid')] };
  });
  sets.push(...KINDS.flatMap((k) => [k.near, k.far]));
  (where.treeT || []).forEach((at, i) => {
    const m = new THREE.Matrix4(); at[0].getMatrixAt(at[1], m); const x = m.elements[12], z = m.elements[14], open = !near4(x, z);
    things.push({ x, y: m.elements[13] + 3.5, z, r: 5, m, base: [at, where.treeC[i]], levels: [[NEAR, KINDS[pick(i, open)].near], [FAR, KINDS[pick(i, open)].far]], on: -1 });
  });
  function near4(x, z) { for (const b of city.boxes) if (!b.dead && b.hx > 2 && b.hz > 2 && Math.abs(b.cx - x) < b.hx + 5 && Math.abs(b.cz - z) < b.hz + 5) return true; return false; }
  function pick(i, open) { const h = hash(i + 1); return open ? (h < .6 ? 3 : 0) : h < .4 ? 0 : h < .75 ? 1 : 2; }

  if (ROCK) for (let v = 0; where['rock' + v]; v++) {
    const list = where['rock' + v], g = makeRock({ seed: v + 1, size: 1.8, detail: 'near' }).translate(0, -.7, 0), near = [inst(g, list[0][0].material, 60, 'rock near', true)]; sets.push(near);
    for (const at of list) { const m = new THREE.Matrix4(), c = new THREE.Color(1, 1, 1); at[0].getMatrixAt(at[1], m); if (at[0].instanceColor) at[0].getColorAt(at[1], c); things.push({ x: m.elements[12], y: m.elements[13], z: m.elements[14], r: 3.5, m, c, base: [at], levels: [[ROCK, near]], on: -1 }); }
  }

  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere();
  /** trees of a city that has just been built: groves = [{ x, z, r, list: [[x, z, scale, turn], ...], base: [[mesh, first index], ...] }]; they turn into full trees as you come near. leave(id) forgets them */
  const groves = new Map(), turnQ = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P0 = new THREE.Vector3(), S0 = new THREE.Vector3();
  function adopt(id, L) { groves.set(id, L.map((g) => ({ x: g.x, z: g.z, r: g.r, live: false, things: g.list.map(([x, z, k, h], i) => { const q = pick(i * 7 + Math.round(x), g.open), lv = KINDS[q]; return { x, y: 3.5 * k, z, r: 5 * k, k, h, m: null, base: g.base.map(([m, o]) => [m, o + i]), levels: [[NEAR, lv.near], [FAR, lv.far]], on: -1 }; }) }))); }
  const leave = (id) => groves.delete(id);
  const own = (t) => (t.m ||= new THREE.Matrix4().compose(P0.set(t.x, 0, t.z), turnQ.setFromAxisAngle(UP, t.h), S0.set(t.k, t.k, t.k)));
  const walk = [];
  function update(dt, camera) {
    mats.leaves.userData.uTime.value += dt;
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const s of sets) s[0].count = 0;
    const cx = camera.position.x, cz = camera.position.z; let tinted = false;
    walk.length = 0; walk.push(things); for (const L of groves.values()) for (const g of L) { const close = Math.hypot(g.x - cx, g.z - cz) - g.r < FAR + 4; if (close || g.live) walk.push(g.things); g.live = close; }
    for (const list of walk) for (const t of list) {
      const dx = t.x - cx, dz = t.z - cz, d = Math.sqrt(dx * dx + dz * dz); let on = -1;
      for (let l = 0; l < t.levels.length; l++) if (d < t.levels[l][0] + (t.on === l ? 2 : 0)) { on = l; break; }      // 2 m of slack, so nothing flickers on the line
      let set = on < 0 ? null : t.levels[on][1]; if (on >= 0) own(t); if (set && set[0].count >= set[0].instanceMatrix.count) { on = -1; set = null; }
      if ((on < 0) !== (t.on < 0)) for (const [mesh, i] of t.base) { mesh.setMatrixAt(i, on < 0 ? t.m : zero); touched.add(mesh); }
      t.on = on; if (!set || (d > 32 && !frustum.intersectsSphere(ball.set(ball.center.set(t.x, t.y, t.z), t.r)))) continue;      // out of view, but close ones still throw a shadow into it
      const n = set[0].count++; for (const m of set) m.setMatrixAt(n, t.m); if (t.c) { set[0].setColorAt(n, t.c); tinted = true; }
    }
    for (const s of sets) { const n = s[0].count; for (const m of s) { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; if (tinted && m.instanceColor) m.instanceColor.needsUpdate = true; } } }
    for (const m of touched) m.instanceMatrix.needsUpdate = true; touched.clear();
  }
  return { update, adopt, leave, group, get counts() { return things.reduce((o, t) => { if (t.on >= 0) o[t.on]++; return o; }, [0, 0]); } };
}
