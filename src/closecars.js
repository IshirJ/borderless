// The cars within a few metres of you. The same full model you get when you drive one - cabin, lamps with a bowl behind the lens, panel gaps, plates - packed into two meshes:
// everything solid, and the glass. Built a few milliseconds at a time when one of its kind comes into the neighbourhood, and given back when it has not been needed for long.
import * as THREE from 'three';
import { BYTES, FLEET, bag, plateFor, ring, streetMaterial } from './fleet.js';
import { letGo } from './lean.js';
import { BIKE } from './bikespec.js';
import { NEAR_MODELS, loadNear } from './nearmodels.js';

const S16 = 32767 / 8, V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0);
const at = (x, y, z, tilt = 0) => new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromAxisAngle(X, tilt), ONE);

/* somebody at the wheel: cut off where the door hides them */
const WEAR = [['#33475a', '#8c5a3c', '#1b1410'], ['#d9d4c6', '#c48a63', '#3a2415'], ['#6b2f2a', '#5a3a28', '#0f0d0c'], ['#2c2f33', '#dba983', '#6b4a2a'], ['#47614e', '#7a4c33', '#17110d']];
function driver(id, eye, hand, R, helmet) {
  const G = bag(), [cloth, skin, hair] = WEAR[(id.length * 7 + id.charCodeAt(1)) % WEAR.length], [x, y, z] = eye, hx = x, hy = y - .015, hz = z - .09, n = 14;
  const stack = (key, col, L, cx, cz, k = n) => G.loft(key, col, L.map(([h, a, b, o = 0]) => ring([cx, h, cz + o], [a, 0, 0], [0, 0, -b], 2.3, k)));
  const neck = hy - .13, sh = neck - .07, low = sh - .46;
  stack('trim', cloth, [[low, .16, .12, .05], [low + .18, .165, .125, .02], [sh - .14, .19, .125, -.015], [sh - .03, .2, .1, -.03], [sh + .025, .14, .075, -.03], [sh + .055, .07, .062, -.02]], hx, hz);
  if (helmet) stack('livery', helmet, [[hy - .13, .07, .08], [hy - .1, .115, .135], [hy, .135, .155], [hy + .08, .115, .135], [hy + .135, .05, .07]], hx, hz);
  else {
    stack('trim', skin, [[sh + .03, .058, .06, -.015], [neck + .03, .052, .058, -.01]], hx, hz);
    stack('trim', skin, [[hy - .125, .032, .035, .035], [hy - .105, .052, .068, .022], [hy - .06, .067, .088, .008], [hy, .074, .096, 0], [hy + .06, .072, .094, -.004], [hy + .11, .045, .06, -.008]], hx, hz);
    stack('trim', hair, [[hy - .045, .07, .05, -.05], [hy + .0, .079, .082, -.026], [hy + .055, .08, .1, -.008], [hy + .1, .064, .08, -.008], [hy + .128, .026, .034, -.01]], hx, hz);
    G.loft('trim', skin, [ring([hx, hy - .035, hz + .09], [.016, 0, 0], [0, .02, 0], 2, 8), ring([hx, hy - .03, hz + .112], [.008, 0, 0], [0, .009, 0], 2, 8)]); for (const s of [-1, 1]) { G.box('trim', '#0d0e10', hx + s * .032, hy + .006, hz + .096, .046, .03, .01); G.box('trim', skin, hx + s * .076, hy - .015, hz - .002, .012, .05, .032); }
    G.box('trim', '#0d0e10', hx, hy + .012, hz + .1, .11, .007, .007);
  }
  for (const s of [-1, 1]) { const a = [hx + s * .185, sh - .03, hz - .03], h = [hand[0] + s * R * .93, hand[1] + .05, hand[2] - .01], e = [hx + s * .25, (a[1] + h[1]) / 2 - .13, (a[2] + h[2]) / 2 - .02], m = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k); G.tube('trim', cloth, [a, m(a, e, .6), e, m(e, h, .35), m(e, h, .82)], .046, 8); G.tube('trim', skin, [m(e, h, .8), h, [h[0] - s * .02, h[1] + .03, h[2] + .02]], .032, 8); const t = [hx + s * .1, low + .03, hz + .05], k = [hx + s * .13, low + .1, hz + .5]; G.tube('trim', '#22252b', [t, k, [k[0], k[1] - .3, k[2] + .22]], .075, 8); }
  return G.finish();
}

/* fewer triangles for the small, dark and hidden bits of the licensed coupe: corners within a few millimetres that face the same way become one */
function thin(g, cell, facing) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index, seen = new Map(), to = new Uint32Array(P.count), out = []; const r = (v) => Math.round(v / cell);
  for (let i = 0; i < P.count; i++) { const k = `${r(P.getX(i))},${r(P.getY(i))},${r(P.getZ(i))}${facing ? `,${Math.round(N.getX(i))},${Math.round(N.getY(i))},${Math.round(N.getZ(i))}` : ''}`, had = seen.get(k); if (had === undefined) seen.set(k, i); to[i] = had ?? i; }
  for (let i = 0; i < I.count; i += 3) { const a = to[I.getX(i)], b = to[I.getX(i + 1)], c = to[I.getX(i + 2)]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(out); return o;
}

/** a list of [kind, geometry, where, part, colour, how far out its pivot is]; yields while it works */
function* partsOf(id, model, made) {
  const rider = id.endsWith('+'), name = rider ? id.slice(0, -1) : id, F = FLEET[name], P = [], W = F.wheels, put = (geo, where, part, px = 0) => { for (const k in geo || {}) P.push([k, geo[k], where, part, null, px]); };
  if (name === 'coupe') {
    for (const m of model.body.children) { const n = (Object.keys(model.mats).find((k) => model.mats[k] === m.material) || ''); if (m.material.map?.isCanvasTexture) { m.geometry.computeBoundingBox(); if (m.geometry.boundingBox.max.z < -1.5) P.push(['plate', m.geometry, null, 0, '#ffffff', 0]); continue; }
      if (!m.visible || /^(Mechanical|Floormat|Hardware|Panel)/.test(n) || m.material.map?.isCanvasTexture) continue; P.push([/Paint 1/.test(n) ? 'paint' : /Glass/.test(n) ? 'glass' : /Head/.test(n) ? 'head' : /Brake/.test(n) ? 'tail' : /Mirror|Rim/.test(n) ? 'rim' : 'trim', m.geometry, null, 0, /Glass/.test(n) ? '#0a1013' : /Paint 1/.test(n) ? '#ffffff' : m.material.color, 0]); }
    for (const k in model.wheels) { const w = model.wheels[k], where = at(w.pivot.position.x, w.pivot.position.y, w.pivot.position.z); for (const [g, part] of [[w.pivot.children[0], w.front ? 1 : 2], [w.pivot.children[1], 0]]) for (const m of g.children) { const n = Object.keys(model.mats).find((q) => model.mats[q] === m.material) || ''; P.push([/Rim|Disc/.test(n) ? 'rim' : /Tire/.test(n) ? 'tyre' : 'trim', m.geometry, where, part, /Tire/.test(n) ? '#262524' : m.material.color, w.x]); } }
    model.steer.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(model.steer.matrix); for (const m of model.turn.children) P.push(['trim', m.geometry, inv, 0, m.material.color, 0]);
    yield; const e = [model.driverX, .99, .3]; put(driver(name, e, model.steer.position.toArray(), .17), null, 3);
    for (const q of P) if (q[0] !== 'paint' && q[0] !== 'glass' && q[3] !== 3 && q[1].index.count > 2400) { q[1] = thin(q[1], .018, q[0] !== 'trim'); yield; } return P;
  }
  // a downloaded near form brings the whole vehicle: only the people are ours
  if (made) { if (F.bike) { if (rider) { const G = F.build('player+').geo; put(Object.fromEntries(Object.entries(G).filter(([k]) => k.endsWith('_rider'))), null, 0); yield; } } else { const sp = [F.eye[0], F.eye[1] - .36, F.eye[2] + .36]; put(driver(name, F.eye, [sp[0], sp[1] - .04, sp[2] + .04], .18), null, 3); } return P; }
  let B; if (F.steps) B = yield* F.steps(); else { B = F.build(rider ? 'player+' : 'player'); yield; }
  put(B.geo, null, 0); if (F.bike) { const S = BIKE[name]; put(B.fork, at(...S.stem), 0); put(B.wheel[0], at(...S.axle), 1); put(B.wheel[1], at(0, S.r, S.rear), 2); if (B.crank) put(B.crank, at(...S.crank), 0); return P; }
  const xf = W.x, xb = W.xb ?? W.x, rb = W.rb || W.r;
  [[xf, W.r, W.f, 0, 1], [-xf, W.r, W.f, 1, 1], [xb, rb, W.b, B.wheel[2] ? 2 : 0, 2], [-xb, rb, W.b, B.wheel[2] ? 3 : 1, 2]].forEach(([x, y, z, k, part], i) => { const where = at(x, y, z); put(B.wheel[k], where, part, Math.abs(x)); put(B.brake?.[i & 1], where, 0); });
  const sp = B.steerAt || [F.eye[0], F.eye[1] - .36, F.eye[2] + .46]; put(B.steer, at(...sp, .32), 0); if (B.wing) put(B.wing, at(0, B.wingAt[0], B.wingAt[1]), 0);
  yield; if (!F.odd?.tracks) put(driver(name, F.eye, [sp[0], sp[1] - .06, sp[2] + .19], B.steerR || .17, F.odd?.helmet), null, 3);
  return P;
}

/** those parts as two packed geometries: [solid, glass] */
function* packed(P) {
  const out = []; let t = 0;
  for (const glass of [false, true]) {
    const L = P.filter(([k]) => (k.split(/[_#@]/)[0] === 'glass') === glass); let nv = 0, ni = 0; for (const [, g] of L) { nv += g.attributes.position.count; ni += g.index.count; } if (!nv) { out.push(null); continue; }
    const pos = new Int16Array(nv * 4), nor = new Int8Array(nv * 4), col = new Uint16Array(nv * 4), surf = new Uint8Array(nv * 4), part = new Uint8Array(nv * 4), uv = new Uint16Array(nv * 2), idx = new (nv < 65536 ? Uint16Array : Uint32Array)(ni), c = new THREE.Color(), R = new THREE.Matrix3(); let v = 0, i = 0;
    for (const [key, g, where, code, color, px] of L) {
      const kind = key.split(/[_#@]/)[0], A = g.attributes, p = A.position, n = A.normal, K = A.color, U = A.uv, s = BYTES[kind] || BYTES.trim, print = kind === 'glow' ? 2 : kind === 'decal' || kind === 'plate' ? 1 : 0, from = v; if (where) R.getNormalMatrix(where); if (color) c.set(color); const cr = [Math.min(1, c.r) * 65535, Math.min(1, c.g) * 65535, Math.min(1, c.b) * 65535];
      for (let k = 0; k < p.count; k++, v++) {
        V.fromBufferAttribute(p, k); if (where) V.applyMatrix4(where); pos[v * 4] = V.x * S16; pos[v * 4 + 1] = V.y * S16; pos[v * 4 + 2] = V.z * S16; V.fromBufferAttribute(n, k); if (where) V.applyMatrix3(R).normalize(); nor[v * 4] = V.x * 127; nor[v * 4 + 1] = V.y * 127; nor[v * 4 + 2] = V.z * 127;
        for (let q = 0; q < 3; q++) col[v * 4 + q] = color ? cr[q] : K ? Math.min(1, K.getComponent(k, q)) * 65535 : 65535; col[v * 4 + 3] = 65535; surf.set(s, v * 4); part[v * 4] = code; part[v * 4 + 1] = print; part[v * 4 + 2] = kind === 'plate' ? 1 : 0; part[v * 4 + 3] = px * 100; if (print && U) { uv[v * 2] = U.getX(k) * 65535; uv[v * 2 + 1] = U.getY(k) * 65535; }
      }
      for (let k = 0; k < g.index.count; k++) idx[i++] = from + g.index.getX(k); if ((t += p.count) > 6000) { t = 0; yield; }
    }
    const G = new THREE.BufferGeometry(), set = (k, a, n, norm) => G.setAttribute(k, new THREE.BufferAttribute(a, n, norm)); set('position', pos, 4, true); set('normal', nor, 4, true); set('color', col, 4, true); set('surf', surf, 4, true); set('part', part, 4, false); set('at', uv, 2, true); G.setIndex(new THREE.BufferAttribute(idx, 1)); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9); out.push(G); yield;
  }
  return out;
}

export function createCloseup(scene, model, { mobile, room }) {
  const MOST = 6, ROOM = MOST + (mobile ? 6 : 10), REACH = mobile ? 10 : 15, KEEP = mobile ? 12 : 16, NEAR = 24,      // how many, the most when they stand within ten metres, kinds kept ready, metres
     mats = [streetMaterial({ close: 'body' }), streetMaterial({ close: 'glass' })], kinds = new Map(), queue = [], col = new THREE.Color(), rest = () => new Promise((ok) => setTimeout(ok, 0)); let busy = false, tick = 0;
  const mesh = (geo, glass) => { const m = new THREE.InstancedMesh(geo, mats[glass], ROOM), I = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }; m.name = 'traffic close'; m.frustumCulled = false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < ROOM; i++) m.setColorAt(i, col); geo.setAttribute('hurt', I(1)); geo.setAttribute('ride', I(4)); geo.setAttribute('axle', I(4)); if (glass) m.renderOrder = 5; m.count = 0; m.visible = false; scene.add(m); return m; };
  // one small stand-in of each, so that their shaders are made behind the loading screen
  for (const glass of [0, 1]) { const G = new THREE.BufferGeometry(), set = (k, A, n, norm) => G.setAttribute(k, new THREE.BufferAttribute(new A(3 * n), n, norm)); set('position', Int16Array, 4, true); set('normal', Int8Array, 4, true); set('color', Uint16Array, 4, true); set('surf', Uint8Array, 4, true); set('part', Uint8Array, 4, false); set('at', Uint16Array, 2, true); G.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1)); mesh(G, glass); }
  async function work() {
    if (busy) return; busy = true;
    while (queue.length) { queue.sort((a, b) => (kinds.get(a)?.d ?? 99) - (kinds.get(b)?.d ?? 99)); const id = queue.shift(), k = kinds.get(id); if (!k || k.ready) continue;
      try { const base = id.replace(/\+$/, ''); let made = null; if (NEAR_MODELS[base]) try { made = await loadNear(scene, base, { mobile, room: ROOM }); } catch (e) { console.warn('near model', base, e); }
        const run = function* () { return yield* packed(yield* partsOf(id, model, made)); }(); let r; for (;;) { r = run.next(); if (r.done) break; await rest(); } k.tris = r.value.reduce((s, g) => s + (g ? g.index.count / 3 : 0), 0); k.meshes = r.value.map((g, i) => g && mesh(mobile ? letGo(g) : g, i)); k.near = made; if (made) k.tris += made.tris; k.ready = true; } catch (e) { console.warn('closeup', id, e); k.bad = true; }
      const old = [...kinds].filter(([, q]) => q.ready && tick - q.used > 240).sort((a, b) => a[1].used - b[1].used); while (kinds.size > KEEP && old.length) { const [n, q] = old.shift(); for (const m of q.meshes) if (m) { scene.remove(m); m.geometry.dispose(); m.dispose(); } q.near?.dispose(); kinds.delete(n); } }
    busy = false;
  }
  const api = {
    most: MOST, full: MOST, room: ROOM, near: NEAR, reach: REACH, kinds,
    /** ask for a kind: true when it can be drawn */
    want(id, d = 0) { let k = kinds.get(id); if (!k) { kinds.set(id, k = { used: tick, meshes: null, ready: false, n: 0, d }); queue.push(id); work(); } k.used = tick; if (d < k.d || !k.ready) k.d = d; return k.ready; },
    start() { tick++; for (const k of kinds.values()) k.n = 0; },
    /** c: a car of life.js. fade 0..1: how clear its glass is */
    draw(id, c, matrix, fade, plate, steer) {
      const k = kinds.get(id), n = k.n++, W = FLEET[c.type].wheels, hurt = Math.fround((c.hurt || 0) + (c.dirt || 0) * .45), A = W || { r: .3, f: 0, b: 0 }; col.set(c.color);
      k.near?.draw(n, matrix, c.roll || 0, steer, hurt, c.color);
      for (const m of k.meshes) { if (!m) continue; m.setMatrixAt(n, matrix); m.setColorAt(n, col); const g = m.geometry.attributes; g.hurt.array[n] = hurt; g.ride.array.set([c.roll || 0, steer, fade, (c.moving || c.spawned ? 1 : 0) + plate * 2], n * 4); g.axle.array.set([A.r, A.f, A.rb || A.r, A.b], n * 4); }
    },
    finish() { for (const k of kinds.values()) k.near?.finish(k.n, api.frozen); for (const k of kinds.values()) if (k.meshes) for (const m of k.meshes) if (m) { m.count = k.n; m.visible = k.n > 0; if (k.n && !api.frozen) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; const g = m.geometry.attributes; g.hurt.needsUpdate = g.ride.needsUpdate = g.axle.needsUpdate = true; } } },
    async ready(id) { api.want(id); while (!kinds.get(id).ready && !kinds.get(id).bad) await rest(); return kinds.get(id).tris; },
  };
  void room; return api;
}
export { plateFor };
