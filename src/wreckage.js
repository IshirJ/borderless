// What happens to a car besides dents: glass and lamps that break, tyres that go flat, bonnet, boot, bumpers and mirrors that come loose and fall off,
// rolling over and being rolled back, floating and sinking, and getting into one that is locked.
// Car space: +Z forward, +X left. Works on the car you drive (car.js); street cars carry the same facts as bits (life.harm) and are drawn from them.
import * as THREE from 'three';
import { FLEET, HURT } from './fleet.js';

const T = { floats: 7, hotwire: 1.6, slide: .5, alarm: 13, locked: .62, keep: 40 };
const FLAP = { bonnet: { most: 1.05, sign: -1 }, boot: { most: 1.15, sign: 1 } }, HANG = { bumperF: 1, bumperR: -1 };
const UP = new THREE.Vector3(0, 1, 0), clamp = THREE.MathUtils.clamp;

export function createWreckage({ scene, car, life, city, player, combat, props, audio, say, rigid, camera, onOut, onCrime, onSunk, buzz = () => {}, shake = () => {} }) {
  const S = car.state, V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), F = car.materials;
  let bits = 0, flat = 0, clock = 0;
  const parts = {};      // name -> { s: 'ajar' | 'hanging' | 'gone', a: angle, v: its speed, t }
  const crack = new THREE.MeshLambertMaterial({ color: '#eef3f5', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }), hitAt = { value: new THREE.Vector3(.3, 1, 0) };
  crack.onBeforeCompile = (s) => { s.uniforms.hitAt = hitAt; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform vec3 hitAt;\nfloat h1( float n ) { return fract( sin( n * 91.7 ) * 4375.5 ); }')
      .replace('#include <opaque_fragment>', `vec2 q = vP.xy - hitAt.xy; float r = length( q ), a = ( atan( q.y, q.x ) / 6.2832 + .5 ) * 13., k = floor( a + .22 * sin( r * 17. ) ), w = fract( a + .22 * sin( r * 17. ) ) - .5 - ( h1( k ) - .5 ) * .5;
        float spoke = smoothstep( .012, .003, abs( w ) * r * .48 ) * step( r, .25 + h1( k + 3. ) * .75 ), ring = 0.; for ( int i = 1; i < 5; i++ ) ring += smoothstep( .006, .001, abs( r - float( i * i ) * .022 - .012 * h1( k + float( i ) ) ) ) * step( .3, h1( k * 3. + float( i ) ) );
        diffuseColor.a = clamp( spoke * .75 + ring * .6 + smoothstep( .05, .0, r ) * .8, 0., .9 );
        #include <opaque_fragment>`); };
  // one tiny out-of-sight patch keeps the crack and lining shaders in the scene, so the first knock compiles nothing
  const seedGeo = new THREE.BufferGeometry(); seedGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -90, 0, .01, -90, 0, 0, -90, .01], 3)); seedGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  for (const m of [crack, F.under, F.broken]) { const k = new THREE.Mesh(seedGeo, m); k.name = 'seed'; k.frustumCulled = false; scene.add(k); }
  const cracked = new THREE.Mesh(seedGeo, crack); cracked.renderOrder = 6; cracked.visible = false; cracked.frustumCulled = false;
  const shards = {}; for (const n of ['glassL', 'glassR', 'glassB']) { const m = new THREE.Mesh(seedGeo, F.glass); m.renderOrder = 5; m.visible = false; m.frustumCulled = false; shards[n] = m; }
  const fallen = [];      // pieces lying in the street
  const world = (x, y, z, out = V) => car.sprung.localToWorld(out.set(x, y, z));

  /* ---------- glass, lamps, tyres */
  // jagged teeth left round the frame: one triangle on every open edge of the pane, its point leaning in
  function teeth(piece) {
    const g = piece.children[0].geometry, P = g.attributes.position, I = g.index.array, id = new Map(), at = (i) => { const k = Math.round(P.getX(i) * 500) + ',' + Math.round(P.getY(i) * 500) + ',' + Math.round(P.getZ(i) * 500); if (!id.has(k)) id.set(k, i); return id.get(k); }, edges = new Map();
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = at(I[t + e]), b = at(I[t + (e + 1) % 3]); if (a === b) continue; const k = Math.min(a, b) + '|' + Math.max(a, b); edges.set(k, edges.has(k) ? null : [a, b]); }
    const c = piece.userData.box.getCenter(new THREE.Vector3()), out = [], nor = [], A = new THREE.Vector3(), B = new THREE.Vector3();
    for (const e of edges.values()) { if (!e) continue; A.fromBufferAttribute(P, e[0]); B.fromBufferAttribute(P, e[1]); const L = A.distanceTo(B), n = Math.max(1, Math.round(L / .09)); for (let i = 0; i < n; i++) { const p = A.clone().lerp(B, i / n), q = A.clone().lerp(B, (i + 1) / n), m = p.clone().lerp(q, .2 + Math.random() * .6), d = c.clone().sub(m).normalize().multiplyScalar(.02 + Math.random() ** 2 * .13); m.add(d); for (const v of [p, q, m]) { out.push(v.x, v.y, v.z); nor.push(Math.sign(c.x) || 0, .2, 1); } } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return G;
  }
  const spray = (x, y, z, n = 16, v = 3) => { world(x, y, z); props.burst(V.x, V.y, V.z, n, v); };
  function smash(bit, loud = true) {      // one of HURT; true when it was whole before
    if (bits & bit || car.bike && bit < 16) return false; const name = Object.keys(HURT).find((k) => HURT[k] === bit); bits |= bit; const w = car.width / 2, l = car.length / 2;
    if (bit < 8) { const G = car.takeOff(name); if (G) { shards[name].geometry = teeth(G); shards[name].visible = true; car.sprung.add(shards[name]); if (loud) { const c = G.userData.box.getCenter(W); spray(c.x, c.y, c.z, 34, 3.4); } } }
    else if (bit === 8) { const m = car.kit.body.children.find((q) => q.userData.parts?.glassF); if (m) { const r = m.userData.parts.glassF, g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, m.geometry.attributes[k]); g.setIndex(new THREE.BufferAttribute(m.geometry.index.array.slice(r[0], r[0] + r[1]), 1)); cracked.geometry = g; cracked.visible = true; car.sprung.add(cracked); const b = FLEET[car.type].size.y; hitAt.value.set((Math.random() - .5) * w, b * .82, 0); } }
    else { const front = bit < 64, side = bit === 16 || bit === 64 ? 1 : -1; car.lamp(front, side); if (loud) spray(side * w * .7, .7, (front ? 1 : -1) * l, 12, 2.4); }
    if (loud) glassy(bit < 16 ? 1 : .5); return true;
  }
  const glassy = (k = 1) => audio.glass(k);
  function puncture(i, loud = true) { if (flat >> i & 1) return false; flat |= 1 << i; car.flats[i] = 1; if (car.bike) { car.flats[i ^ 1] = 1; flat |= 1 << (i ^ 1); } if (loud) { audio.land(.9); const f = FLEET[car.type].wheels; spray((i & 1 ? -1 : 1) * .8, .3, i < 2 ? f?.f ?? 1.25 : f?.b ?? -1.5, 10, 2); } return true; }

  /* ---------- pieces that work loose */
  function ajar(name, v = 4) {      // bonnet or boot springs up
    if (parts[name] || car.bike) return false; const G = car.takeOff(name); if (!G) return false; const b = G.userData.box, k = FLAP[name];
    G.userData.hinge = [0, b.max.y - .01, name === 'bonnet' ? b.min.z : b.max.z]; parts[name] = { s: 'ajar', G, a: .06, v, rest: .12, t: 0 }; car.sprung.add(G); swing(parts[name], k.sign); return true;
  }
  function swing(p, sign) { const [, y, z] = p.G.userData.hinge, a = p.a * sign, s = Math.sin(a), c = Math.cos(a); p.G.rotation.set(a, 0, 0); p.G.position.set(0, y - (y * c - z * s), z - (y * s + z * c)); }
  function hang(name, side = 1) { if (parts[name] || car.bike) return false; const G = car.takeOff(name); if (!G) return false; parts[name] = { s: 'hanging', G, side, a: 0, v: 0, t: 0 }; car.sprung.add(G); return true; }
  // let go of it: from here it is a loose thing in the street
  function drop(name, kick = 1) {
    let p = parts[name]; if (p?.s === 'gone' || car.bike) return false; const G = p?.G || car.takeOff(name); if (!G) return false; if (!G.parent) car.sprung.add(G); parts[name] = { s: 'gone', G };
    G.updateWorldMatrix(true, false); const pos = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(); G.matrixWorld.decompose(pos, q, one); scene.add(G); G.position.copy(pos); G.quaternion.copy(q);
    const b = G.userData.box, size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3()), s = Math.sin(S.h), c = Math.cos(S.h), out = name === 'mirrorL' ? 1 : name === 'mirrorR' ? -1 : 0, r = () => Math.random() - .5, vel = [s * S.speed * .7 + c * out * 2 + r() * 2 * kick, 1.2 + (name === 'bonnet' ? 3.5 : 1) * kick * Math.min(1.4, .4 + Math.abs(S.speed) / 20), c * S.speed * .7 - s * out * 2 + r() * 2 * kick];
    const it = { G, t: 0, type: car.type, vel: new THREE.Vector3(...vel), spin: new THREE.Vector3(r() * 5, r() * 3, r() * 5), mid, h: size.y, still: false }; fallen.push(it); const R = rigid();
    if (R) { it.body = R.add({ size: [size.x, Math.max(.06, size.y), Math.max(.06, size.z)], middle: mid, pos, quat: q, vel, spin: it.spin.toArray(), density: 90, life: 16, onPose: (P, k) => { G.position.copy(P); G.quaternion.copy(k); }, onRest: () => { it.still = true; it.body = null; } }); }
    return true;
  }
  function clearFallen(it) { const i = fallen.indexOf(it); if (i >= 0) fallen.splice(i, 1); if (it.body) rigid()?.remove(it.body); it.G.removeFromParent(); }
  // before car.js puts the pieces back into the body, whatever is still lying about goes
  function fresh() {
    bits = flat = 0; car.flats.fill(0); cracked.visible = false; for (const k in shards) shards[k].visible = false; for (const it of [...fallen]) if (it.G.parent === car.sprung || it.type === car.type) clearFallen(it);
    for (const k in parts) { parts[k].G.rotation.set(0, 0, 0); parts[k].G.position.set(0, 0, 0); delete parts[k]; } turned = null; tumble = null; sea = null; car.held = false; wire = 0;
  }
  const facts = () => { const p = {}; for (const k in parts) p[k] = parts[k].s; return { dirt: car.dirt, hurt: bits, flat, parts: Object.keys(p).length ? p : null }; };
  function apply(h) { car.dirt = h?.dirt ?? .08 + Math.random() ** 2 * .5; if (!h) return; for (const k in HURT) if (h.hurt & HURT[k]) smash(HURT[k], false); for (let i = 0; i < 4; i++) if (h.flat >> i & 1) puncture(i, false); for (const k in h.parts || {}) { if (h.parts[k] === 'gone') { const G = car.takeOff(k); if (G) parts[k] = { s: 'gone', G }; } else if (FLAP[k]) ajar(k, 0); else hang(k); } }

  /* ---------- knocks: cx, cz where on the car, v how hard in m/s */
  function knock(x, z, v) {
    if (v < 5 || car.bike) return; const w = car.width / 2, l = car.length / 2, end = Math.abs(z) / l >= Math.abs(x) / w - .1, side = x > 0 ? 1 : -1, r = Math.random, more = (k) => r() < k;
    if (end) { const f = z > 0, b = f ? 'bumperF' : 'bumperR', lid = f ? 'bonnet' : 'boot';
      if (v > 5.5) smash(side > 0 ? (f ? 16 : 64) : f ? 32 : 128); if (v > 10) smash(side > 0 ? (f ? 32 : 128) : f ? 16 : 64);
      if (parts[b]?.s === 'hanging') drop(b); else if (v > 13) drop(b, 1.4); else if (v > 7) hang(b, side);
      if (parts[lid]?.s === 'ajar' && v > 9) drop(lid, 1.3); else if (v > 9) ajar(lid, 3 + v * .2);
      if (v > 11) smash(f ? 8 : 4); if (v > 16) { drop('mirrorL'); drop('mirrorR'); smash(side > 0 ? 1 : 2); }
    } else { if (v > 6) drop(side > 0 ? 'mirrorL' : 'mirrorR'); if (v > 7) smash(side > 0 ? 1 : 2); if (v > 12 && more(.5)) puncture(side > 0 ? (z > 0 ? 0 : 2) : z > 0 ? 1 : 3); if (v > 13) smash(4);
      if (v > (FLEET[car.type].size.y > 1.7 ? 15 : 21)) roll(side, v); }
  }

  /* ---------- bullets: where on a car did this one land? */
  const hitCar = { side: 0, x: 0, y: 0, z: 0 };
  function ray(o, d, c, wid, tall, len) {      // the box of a car, in its own space; the near face it enters by
    const s = Math.sin(c.h), k = Math.cos(c.h), dx = o.x - c.x, dz = o.z - c.z, ox = dx * k - dz * s, oz = dx * s + dz * k, vx = d.x * k - d.z * s, vz = d.x * s + d.z * k; let t0 = 0, t1 = 120, face = 0;
    for (const [p, v, lo, hi, n] of [[ox, vx, -wid / 2, wid / 2, 1], [o.y - (c.y || 0), d.y, 0, tall, 2], [oz, vz, -len / 2, len / 2, 3]]) { if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) return -1; continue; } let a = (lo - p) / v, b = (hi - p) / v; if (a > b) [a, b] = [b, a]; if (a > t0) { t0 = a; face = n; } t1 = Math.min(t1, b); if (t0 > t1) return -1; }
    hitCar.side = face; hitCar.x = ox + vx * t0; hitCar.y = o.y - (c.y || 0) + d.y * t0; hitCar.z = oz + vz * t0; return t0;
  }
  function what(type, wid, tall, len) {      // -> { bit } or { wheel } from hitCar
    const f = FLEET[type].wheels, R = (f?.r || .36) + .06, { x, y, z, side } = hitCar, a = f?.f ?? 1.25, b = f?.b ?? -1.55, left = x > 0, near = Math.abs(z - a) < R ? 0 : Math.abs(z - b) < R ? 2 : -1;
    if (y < R * 1.9 && near >= 0 && (side === 1 || y < R)) return { wheel: near + (left ? 0 : 1) }; if (side === 3 && y < .42 && Math.abs(x) > wid / 2 - .32) return { wheel: (z > 0 ? 0 : 2) + (left ? 0 : 1) };
    if (FLEET[type].bike) return null; if (y > tall * .6) return { bit: side === 1 ? (left ? 1 : 2) : z > 0 ? 8 : 4 };
    if (side === 3 && y > tall * .3 && Math.abs(x) > wid * .2) return { bit: z > 0 ? (left ? 16 : 32) : left ? 64 : 128 }; return null;
  }
  /** a shot has just been fired by the player: follow it to the first car */
  function fired() {
    camera.getWorldDirection(W); V.copy(camera.position); if (combat.target) { W.set(combat.target.x - player.state.x, 0, combat.target.z - player.state.z).normalize(); }
    V.addScaledVector(W, Math.max(0, (player.state.x - V.x) * W.x + (player.state.y + 1.4 - V.y) * W.y + (player.state.z - V.z) * W.z) + .3); shot(V, W);
  }
  function shot(o, d, mineToo = true) {
    let best = 120, who = null, hit = null; const wall = combat.cast ? combat.cast(o, d, 90) : null, far = wall ? wall.t + .4 : 90;
    for (const c of life.cars) { if (c.wreck || Math.hypot(c.x - o.x, c.z - o.z) > 90) continue; const t = ray(o, d, c, c.wid, c.tall, c.len); if (t >= 0 && t < best && t < far) { best = t; who = c; hit = what(c.type, c.wid, c.tall, c.len); } }
    if (mineToo && !car.held) { const F_ = FLEET[car.type].size, t = ray(o, d, S, car.width, F_.y, car.length); if (t >= 0 && t < best && t < far) { who = car; hit = what(car.type, car.width, F_.y, car.length); } }
    if (!who || !hit) return who; if (who === car) { if (hit.bit) smash(hit.bit); else puncture(hit.wheel); return who; }
    if (hit.bit ? who.hurt & hit.bit : who.flat >> hit.wheel & 1) return who; life.harm(who, hit.bit || 0, hit.wheel === undefined ? 0 : 1 << hit.wheel);
    if (hit.bit) glassy(.6); else audio.land(.9); props.burst(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best, hit.bit ? 20 : 8, 2.6); return who;
  }
  /** somebody shot at you while you were driving */
  function peppered() { const r = Math.random(); if (r < .3) smash([1, 2, 4, 8, 64, 128][Math.random() * 6 | 0]); else if (r < .36) puncture(Math.random() * 4 | 0); }

  /* ---------- over on its roof, and back */
  let tumble = null, turned = null;      // tumble: rolling now. turned: lying wrong way up { q, y, k: how far it has been rocked back }
  const place = (P, q) => { S.x = P.x; S.z = P.z; S.y = P.y; car.object3D.position.copy(P); car.object3D.quaternion.copy(q); car.sprung.rotation.set(0, 0, 0); };
  /** side: which side the blow came from. The car keeps its speed and its pose, is thrown up and over, and lands on its corners: worked out here every step, so it never jumps from one pose to another */
  function roll(side = 1, v = 12) {
    if (tumble || turned || sea) return; const size = FLEET[car.type].size, way = -side; car.held = true;
    tumble = { t: 0, left: 0, still: 0, w: car.width / 2, hh: size.y * .48, a: S.roll || 0, va: -way * clamp(v * .2, 2.4, 4.6), x: S.x, z: S.z, h: S.h, y: (S.y || 0) + size.y * .48, vy: clamp(1.4 + v * .11, 2, 4), side: way * clamp(v * .26, 2, 6), run: clamp(S.speed, -26, 26), q: new THREE.Quaternion(), pos: new THREE.Vector3(), loud: 0 };
    shake(.8); audio.impact(.9); smash(side > 0 ? 1 : 2, false); drop(side > 0 ? 'mirrorL' : 'mirrorR');
  }
  const HZ = 1 / 240;
  function tumbling(dt) {
    const T = tumble, sn = Math.sin(T.h), cs = Math.cos(T.h), I = (T.w * T.w + T.hh * T.hh) / 3 * 1.15; T.t += dt; T.left = Math.min(T.left + dt, .1); T.loud -= dt;
    for (; T.left >= HZ; T.left -= HZ) {
      T.vy -= 9.81 * HZ; T.a += T.va * HZ; T.y += T.vy * HZ; T.x += (sn * T.run + cs * T.side) * HZ; T.z += (cs * T.run - sn * T.side) * HZ;
      const g = city.heightAt(T.x, T.z), ca = Math.cos(T.a), sa = Math.sin(T.a); let deep = 0, touch = 0;
      for (let k = 0; k < 4; k++) { const px = k & 1 ? T.w : -T.w, py = k & 2 ? T.hh : -T.hh, rx = px * ca - py * sa, ry = px * sa + py * ca, d = g - (T.y + ry); if (d <= 0) continue; deep = Math.max(deep, d); touch++;
        const vn = T.vy + T.va * rx; if (vn >= 0) continue; const jn = -(vn < -1.2 ? 1.18 : 1) * vn / (1 + rx * rx / I); T.vy += jn; T.va += jn * rx / I;
        const vt = T.side - T.va * ry, jt = clamp(-vt / (1 + ry * ry / I), -.55 * jn, .55 * jn); T.side += jt; T.va -= jt * ry / I;
        if (vn < -2 && T.loud <= 0) { T.loud = .18; const k_ = clamp(-vn / 7, .2, 1); audio.impact(k_); shake(k_ * .7); if (Math.cos(T.a) < .3) { smash(8, false); smash(T.va > 0 ? 1 : 2, false); } } }
      if (touch) { T.y += deep * .25; const slow = 5.5 * HZ; T.run -= clamp(T.run, -slow, slow); T.va *= 1 - 1.1 * HZ; }
    }
    const w = city.resolveCircle(T.x, T.z, T.w + .3); if (w?.hit) { const dx = w.x - T.x, dz = w.z - T.z, L = Math.hypot(dx, dz) || 1, give = Math.min(1, .22 / L); T.x += dx * give; T.z += dz * give; const nx = dx / L, nz = dz / L, vx = sn * T.run + cs * T.side, vz = cs * T.run - sn * T.side, into = vx * nx + vz * nz; if (into < 0) { T.run -= 1.2 * into * (sn * nx + cs * nz); T.side -= 1.2 * into * (cs * nx - sn * nz); } }
    T.q.setFromAxisAngle(UP, T.h).multiply(Q.setFromAxisAngle(W.set(0, 0, 1), T.a)); T.pos.set(0, -T.hh, 0).applyQuaternion(T.q); T.pos.x += T.x; T.pos.y += T.y; T.pos.z += T.z; place(T.pos, T.q); S.speed = T.run;
    T.still = Math.abs(T.va) < .2 && Math.abs(T.vy) < .3 ? T.still + dt : 0; if (T.still < .25 && T.t < 9) return;      // at rest: on its wheels, on its side or on its roof
    const up = Math.cos(T.a) > .985; tumble = null; if (up) { car.held = false; car.setPose(T.x, T.z, T.h); S.speed = 0; } else { S.speed = 0; turned = { q: T.q.clone(), y: S.y - city.heightAt(T.x, T.z), k: 0, t: 0 }; }
  }
  // turning about the edge it lies on: k 0 (on its roof) to 1 (on its wheels)
  function right(dt, push) {
    turned.k = clamp(turned.k + push * dt, 0, 1); const e = turned.k * turned.k * (3 - 2 * turned.k); E.set(0, S.h, 0); if (!turned.to) { W.set(0, 0, 1).applyQuaternion(turned.q); turned.h = Math.atan2(W.x, W.z); turned.to = new THREE.Quaternion().setFromAxisAngle(UP, turned.h); }
    Q.copy(turned.q).slerp(turned.to, e); V.set(S.x, city.heightAt(S.x, S.z) + turned.y * (1 - e) + Math.sin(e * Math.PI) * .5, S.z); place(V, Q);
    if (turned.k >= 1) { const h = turned.h; turned = null; car.held = false; car.setPose(S.x, S.z, h); audio.land(1); audio.impact(.5); shake(.5); }
  }

  /* ---------- in the sea */
  let sea = null;
  const deep = (x, z) => city.isWater(x, z) && city.heightAt(x, z) < -Math.min(1.35, FLEET[car.type].size.y * .72);
  function swim(dt, input, driving) {
    const top = city.waveAt(S.x, S.z), size = FLEET[car.type].size, tall = size.y, late = Math.max(0, sea.t - sea.last); sea.t += dt; const s = Math.sin(S.h), c = Math.cos(S.h);
    if (!late) { const go = driving ? input.throttle * 1.6 : 0; sea.v += (go - sea.v) * Math.min(1, dt * .9); S.h -= (driving ? input.steer : 0) * dt * .25 * clamp(sea.v, -1, 1); } else sea.v *= 1 - dt;
    const nx = S.x + s * sea.v * dt, nz = S.z + c * sea.v * dt, q = city.resolveCircle(nx, nz, .9); S.x = q.x; S.z = q.z; S.speed = sea.v;
    const float = top - tall * .34 - Math.min(1, sea.t / sea.last) * tall * .22, bed = Math.min(-tall - .7, city.heightAt(S.x, S.z)); sea.y += ((late ? Math.max(bed, float - late * .55 - late * late * .05) : float) - sea.y) * Math.min(1, dt * (sea.t < 1 ? 4 : 2.2)); S.y = sea.y;
    const nose = Math.min(.55, sea.t * .02 + late * .12) * (sea.y <= bed + .1 ? .3 : 1); car.object3D.position.set(S.x, S.y, S.z); car.object3D.rotation.set(0, S.h, 0); car.sprung.rotation.set(nose + Math.sin(sea.t * 1.3) * .03, 0, Math.sin(sea.t * .9) * .04 + (car.bike ? .9 : 0));
    if ((sea.due -= dt) < 0) { sea.due = late ? .12 : .5; props.burst(S.x + s * car.length * .4, top, S.z + c * car.length * .4, late ? 6 : 3, 1.6); }
    if (driving && (sea.y + tall * .8 < top || car.bike)) { say('It is going down. You swam out.', 'bad'); onOut(true); }
    if (!sea.gone && sea.y + tall < top - .1) { sea.gone = true; onSunk(); }
    if (!sea.gone && !late && !deep(S.x, S.z)) { const h = S.h, x = S.x, z = S.z; sea = null; car.held = false; car.sprung.rotation.set(0, 0, 0); car.setPose(x, z, h); }
  }

  /* ---------- locked doors, the alarm and the wires under the dash */
  let wire = 0, alarm = 0, beep = 0, slide = 0, seat = 0, ring_ = null;
  const locked = (c) => !!c && !c.moving && !c.left && !c.bike && !c.spawned && !(c.hurt & 3) && ((Math.sin(c.x * 12.9 + c.z * 78.2) * 43758.5) % 1 + 1) % 1 < T.locked;
  /** you are at this car's door: side +1 is the driver's. Returns true if it had to be broken into */
  function enter(c, side) { const was = locked(c); if (was) { life.harm(c, side > 0 ? 1 : 2, 0); } return was; }
  /** just got in: broke says the glass is all over the seat */
  function seated(side, broke) {
    if (car.bike) { slide = 0; return; } if (side < 0) { slide = T.slide; seat = car.kit.eye[0]; }
    if (broke) { wire = T.hotwire; alarm = T.alarm; beep = 0; ring_ = null; glassy(1); spray(side * car.width / 2, FLEET[car.type].size.y * .75, .2, 34, 3.2); say('Alarm! Give it a second to start.', 'bad'); onCrime(S.x, S.z); }
  }

  /** O: the lid you are standing at, or the bonnet from the seat */
  function lid(onFoot) {
    if (car.bike) return false; let name = 'bonnet'; if (onFoot) { const dx = player.state.x - S.x, dz = player.state.z - S.z, f = dx * Math.sin(S.h) + dz * Math.cos(S.h), l = Math.abs(dx * Math.cos(S.h) - dz * Math.sin(S.h)); if (Math.abs(f) > car.length / 2 + 1.6 || l > 1.8 || Math.abs(f) < car.length * .22) return false; name = f > 0 ? 'bonnet' : 'boot'; }
    const p = parts[name]; if (p?.s === 'gone') return false; if (p) { if (p.rest > .6) { p.shut = !p.torn; p.rest = 0; } else { p.rest = FLAP[name].most * .9; p.shut = false; } } else { if (!ajar(name, 0)) return false; parts[name].rest = FLAP[name].most * .9; parts[name].kind = true; } audio.door(true); return true;
  }

  car.onHit = knock; car.onFresh = fresh; car.onMoved = () => { if (tumble || turned || sea) { tumble = turned = sea = null; car.held = false; car.object3D.rotation.set(0, S.h, 0); } };
  // furniture and cars give way without a wall being touched: car.js still dents, and tells here
  car.onKnock = (x, z, f) => { if (f > .45 && Math.random() < f) knock(x, z, 4 + f * 7); };

  function update(dt, { driving, input }) {
    clock += dt; const v = Math.abs(S.speed);
    for (const n in parts) { const p = parts[n]; if (p.s === 'gone') continue; p.t += dt;
      if (p.s === 'ajar') { const k = FLAP[n], wind = n === 'bonnet' ? clamp((v - 9) / 16, 0, 1) : 0, want = Math.max(p.rest, wind * k.most) + (v > 4 && !p.shut ? Math.sin(clock * 17) * .03 * Math.min(1, v / 14) : 0); p.v += ((want - p.a) * 60 - p.v * 7) * dt; p.a += p.v * dt; if (p.a < 0) { p.a = 0; p.v = Math.abs(p.v) * .3; } if (p.a > k.most) { p.a = k.most; p.v *= -.3; } swing(p, k.sign);
        if (p.shut && p.a < .02 && Math.abs(p.v) < .4) { car.putBack(n); p.G.rotation.set(0, 0, 0); p.G.position.set(0, 0, 0); delete parts[n]; audio.door(false); continue; }
        if (n === 'bonnet' && v > 27 && !p.shut && (p.flap = (p.flap || 0) + dt) > 1.1) { drop(n, 1.6); audio.impact(.5); } }
      else { const s = HANG[n], drag = Math.min(1, p.t * 3); p.a = .13 * drag + Math.abs(Math.sin(clock * 21)) * Math.min(.025, v * .002); const b = p.G.userData.box, y = (b.min.y + b.max.y) / 2, z = s > 0 ? b.max.z : b.min.z, e = p.side * car.width * .4; p.G.rotation.set(0, 0, p.side * p.a); p.G.position.set(-Math.sin(p.G.rotation.z) * -y, (1 - Math.cos(p.a)) * y - Math.sin(p.a) * Math.abs(e) * 1.05, s * .02);
        if (v > 3) { p.run = (p.run || 0) + v * dt; if ((p.due = (p.due || 0) - dt) < 0) { p.due = .09; world(-e, .06, z); props.burst(V.x, .05, V.z, 2, 2); } if (p.run > 130) drop(n, .6); } } }
    for (let i = fallen.length - 1; i >= 0; i--) { const it = fallen[i]; it.t += dt; if (!it.body && !it.still) { it.vel.y -= 9.8 * dt; it.G.position.addScaledVector(it.vel, dt); E.set(it.spin.x * dt, it.spin.y * dt, it.spin.z * dt); it.G.quaternion.multiply(Q2.setFromEuler(E)); W.copy(it.mid).applyQuaternion(it.G.quaternion).add(it.G.position); const g = city.heightAt(W.x, W.z) + .08; if (W.y < g) { it.G.position.y += g - W.y; it.vel.multiplyScalar(.45); it.vel.y = Math.abs(it.vel.y); it.spin.multiplyScalar(.5); if (it.vel.length() < .5) it.still = true; } } if (it.t > T.keep && it.G.position.distanceTo(camera.position) > 45) clearFallen(it); }
    if (tumble) tumbling(dt);
    else if (turned) { turned.t += dt; const push = turned.helped || driving && turned.t > 1.3 ? .8 : driving ? (Math.abs(input.steer) > .3 ? .55 : -.5) : 0; if (push) right(dt, push); }
    else if (sea) swim(dt, input, driving);
    else if (!car.held && deep(S.x, S.z)) { sea = { t: 0, v: S.speed * .5, y: S.y || 0, due: 0, last: car.bike ? .3 : T.floats * clamp(FLEET[car.type].size.y / 1.6, .8, 1.4) }; car.held = true; props.burst(S.x, .2, S.z, 40, 6); audio.land(1); if (driving && !car.bike) say('Afloat, but not for long. Get out or paddle for the shore.', 'bad'); }
    if (wire > 0) { input.throttle = 0; wire -= dt; if (wire <= 0) { audio.door(true); audio.click(); } }
    if (alarm > 0) { alarm -= dt; beep -= dt; if (beep <= 0) { beep = 1.65; if (Math.hypot(S.x - camera.position.x, S.z - camera.position.z) < 60) audio.alarm(); } car.setLights(alarm > 0 ? Math.sin(clock * 12) > 0 : driving); }
    if (slide > 0) { slide = Math.max(0, slide - dt); const k = slide / T.slide, e = k * k * (3 - 2 * k); car.eye.x = seat * (1 - 2 * e); }
  }
  return { update, smash, puncture, drop, ajar, hang, lid, fired, shot, peppered, knock, roll, enter, seated, locked, facts, apply, fallen, parts,
    get hurt() { return bits; }, get flat() { return flat; }, get turned() { return turned; }, get tumbling() { return !!tumble; }, get afloat() { return sea; }, get wiring() { return wire > 0; }, get alarm() { return alarm > 0; }, get sliding() { return slide > 0; },
    help() { if (turned) turned.helped = true; }, silence() { alarm = 0; } };
}
