// CRAFT: boats, planes, a jet and a helicopter you can board, plus the airfield they live on.
// Boats float on the drawn waves (five buoyancy points). Planes fly on lift, drag, thrust and stall. The helicopter tilts its rotor to move.
// Axes match the cars: +z forward, +x left, heading h turns about y. All designs are original.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smallNormals } from './optimize.js';
import { AIR, AIR_BLOCKS } from './world.js';
import { airModels } from './airmodels.js';
import { MORE, MORE_HOMES, moreModels } from './airmore.js';
import { createAirports, AIRCRAFT, airlinerModel } from './airport/airports.js';
import { createPorts, BOATS, boatModels } from './ports/ports.js';

const G = 9.81, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const V3 = THREE.Vector3;

/* ------------------------------------------------------------ shapes */
function kit() {
  const parts = {};
  const add = (key, g, color) => {
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); const o = g.index ? g.toNonIndexed() : g; (parts[key] ||= []).push(o); return o;
  };
  return {
    geo: add,
    // rings: [z, y, half width, half height, squareness]
    loft(key, color, rings, seg = 24) {
      const P = [], I = [];
      for (const [z, y, w, h, n = 2] of rings) for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push(Math.sign(c) * Math.abs(c) ** (2 / n) * w, y + Math.sign(s) * Math.abs(s) ** (2 / n) * h, z); }
      for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, a = r * seg + i, b = r * seg + j, c = a + seg, d = b + seg; rings[0][0] < rings[1][0] ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return add(key, g, color);
    },
    // a tapered aerofoil from root to tip: [x, y, z of the leading edge, chord, thickness]; upright = a fin
    wing(key, color, root, tip, upright = false) {
      const prof = [[0, 0], [.04, .55], [.2, 1], [.5, .8], [1, .04], [1, -.04], [.5, -.45], [.2, -.55], [.04, -.4]], P = [], I = [], n = prof.length;
      for (const [x, y, z, c, t] of [root, tip]) for (const [a, b] of prof) upright ? P.push(x + b * t, y, z - a * c) : P.push(x, y + b * t, z - a * c);
      const flip = upright ? tip[1] > root[1] : tip[0] < root[0];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; flip ? I.push(i, i + n, j, j, i + n, j + n) : I.push(i, j, i + n, j, j + n, i + n); }
      for (let i = 1; i < n - 1; i++) flip ? I.push(n, n + i + 1, n + i) : I.push(n, n + i, n + i + 1);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const flat = g.toNonIndexed(); flat.computeVertexNormals(); return add(key, flat, color);
    },
    box(key, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); return add(key, g, color); },
    tube(key, color, a, b, r, r2 = r, seg = 10) {
      const A = new V3(...a), B = new V3(...b), g = new THREE.CylinderGeometry(r2, r, A.distanceTo(B), seg);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return add(key, g, color);
    },
    wheel(x, y, z, r) { this.tube('rough', '#151515', [x - .09, y, z], [x + .09, y, z], r, r, 16); this.tube('paint', '#9a9fa5', [x - .1, y, z], [x + .1, y, z], r * .5, r * .5, 12); },
    done(mats) { const o = new THREE.Group(); for (const k in parts) { const m = new THREE.Mesh(smallNormals(mergeGeometries(parts[k])), mats[k]); m.castShadow = k !== 'glass'; m.receiveShadow = true; o.add(m); } return o; },
  };
}

// v: cruise m/s, top m/s, push: thrust m/s2, roll and pitch: rates rad/s
const SPEC = {
  speedboat: { kind: 'boat', sit: .2, name: 'Speedboat', L: 6.6, W: 2.3, power: 7.5, top: 27, eye: [.5, 1.85, -.95], cam: [9, 3.2] },
  jetski: { kind: 'boat', sit: .13, name: 'Jet ski', L: 2.9, W: 1.1, power: 9, top: 25, eye: [0, 1.75, -.4], cam: [6, 2.4], open: true },
  patrol: { kind: 'boat', name: 'Navy patrol boat', L: 11.5, W: 3.8, power: 5, top: 22, eye: [.5, 3.0, .9], cam: [16, 5.6] },
  prop: { kind: 'plane', name: 'Skipper propeller plane', v: 40, top: 74, push: 5.2, roll: 1.7, pitch: .8, span: 5.4, nose: 3.3, eye: [0, 2.12, .35], cam: [13, 3.6] },
  bizjet: { kind: 'plane', name: 'Calder private jet', v: 62, top: 135, push: 7, roll: 1.3, pitch: .6, span: 7, nose: 6.9, eye: [.3, 2.35, 4.7], cam: [21, 5.2], jet: true },
  fighter: { kind: 'plane', name: 'Kestrel fighter jet', v: 72, top: 210, push: 17, roll: 3.2, pitch: 1.15, span: 5, nose: 8, eye: [0, 2.68, 2.5], cam: [19, 4.6], jet: true, army: true },
  ...MORE,
  ...AIRCRAFT,
  ...BOATS,
  heli: { kind: 'heli', name: 'Harbour helicopter', nose: 2.7, span: 1.2, eye: [.4, 1.95, 1.0], cam: [14, 4] },
};
const Y = AIR.y, HOMES = [
  ['speedboat', -76, 268, 0], ['jetski', -108, 262, 0], ['speedboat', 60, 262, .3], ['jetski', -150, 246, .2], ['patrol', -180, 408, Math.PI / 2],
  ['heli', -66, 184, Math.PI], ['heli', 180, 530, Math.PI], ['prop', -40, 528, Math.PI], ['prop', 0, 528, Math.PI], ['bizjet', 80, 526, Math.PI], ['fighter', -150, 526, Math.PI], ['fighter', -185, 526, Math.PI],
];

export function createCraft({ scene, city, mobile }) {
  const mats = {
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .12 }), rough: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .06, metalness: .5 }), blur: new THREE.MeshBasicMaterial({ color: '#20242a', transparent: true, opacity: .16, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }),
    burn: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.6, .9), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  buildField(scene, mats); mats.cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: THREE.DoubleSide }); const MODELS = { ...airModels(mobile), ...moreModels(kit, mats), airliner: airlinerModel(mats), ...boatModels(mats) };
  let made = 0, airports = null, ports = null;
  const f = new V3(), l = new V3(), u = new V3(), t = new V3(), t2 = new V3(), dq = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), mouse = { x: 0, y: 0 };
  const list = [], add = (type, x, z, h) => {
    const i = made++;
    const S = SPEC[type], M = MODELS[type](), object3D = new THREE.Group(), cones = []; object3D.add(M.body);
    for (const [o] of M.spin || []) object3D.add(o.parent || o);
    for (const [bx, by, bz, r, up = 0] of M.burn || []) { const c = new THREE.Mesh(new THREE.ConeGeometry(r, 1, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.5), mats.burn); c.position.set(bx, by, bz); c.rotation.x = up; c.visible = false; object3D.add(c); cones.push(c); }
    scene.add(object3D);
    const c = { id: i, type, S, object3D, spin: M.spin || [], cones, home: { x, z, h }, state: { x, y: 0, z, h, speed: 0, alt: 0 }, v: new V3(), q: new THREE.Quaternion(), w: new V3(), thr: 0, spool: 0, P: 0, R: 0, dP: 0, dR: 0, air: false, gone: 0, slam: 0, stalled: false };
    list.push(c); park(c); return c;
  }; for (const q of HOMES) add(...q); for (const q of MORE_HOMES) add(...q);
  let active = null, time = 0;

  const water = (x, z) => city.isWater(x, z), ground = (x, z) => (water(x, z) ? city.waveAt(x, z) : city.heightAt(x, z));
  const floor = (x, z, y = 0) => { const r = city.roofAt?.(x, z) || 0; return r > 2.5 && y > r - 1.6 ? r : ground(x, z); };      // a roof counts as ground once you are over it
  function park(c) { const { x, z, h } = c.home; Object.assign(c.state, { x, z, h, y: c.S.kind === 'boat' ? -.6 : city.heightAt(x, z), speed: 0 }); c.v.set(0, 0, 0); c.w.set(0, 0, 0); c.q.setFromAxisAngle(new V3(0, 1, 0), h); c.thr = c.spool = c.P = c.R = c.dP = c.dR = c.gone = 0; c.air = false; c.object3D.visible = true; place(c); }
  function place(c) { c.object3D.position.set(c.state.x, c.state.y - (c.S.sit || 0), c.state.z); if (c.S.kind === 'boat') c.object3D.quaternion.setFromEuler(E.set(-c.P, c.state.h, c.R)); else c.object3D.quaternion.copy(c.q); }
  function axes(c) { f.set(0, 0, 1).applyQuaternion(c.q); l.set(1, 0, 0).applyQuaternion(c.q); u.set(0, 1, 0).applyQuaternion(c.q); }
  // does this point sit inside a building?
  function inside(x, y, z) { if (city.roofAt) { const r = city.roofAt(x, z); return r > 2.5 && y < r - .4; } for (const b of city.occ) if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && y < b[4]) return true; for (const b of AIR_BLOCKS) if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && y < b[4] + Y) return true; return false; }
  function crash(c, wet) { const k = Math.hypot(c.v.x, c.v.y, c.v.z); c.gone = 12; c.object3D.visible = false; for (let i = 0; i < 14; i++) puff(c.state.x, c.state.y + 1, c.state.z, wet ? 1 : .3, 4); api.onCrash(c, k, wet); }

  /* ---------------------------------------------------------- boats */
  const PT = [[0, .42], [0, -.42], [.42, 0], [-.42, 0], [0, 0]];
  function boat(c, dt, I) {
    const s = c.state, S = c.S, sn = Math.sin(s.h), cs = Math.cos(s.h); let F = 0, tp = 0, tr = 0, stern = 0;
    for (let i = 0; i < 5; i++) {
      const px = PT[i][0] * S.W, pz = PT[i][1] * S.L, w = city.waveAt(s.x + sn * pz + cs * px, s.z + cs * pz - sn * px), a = G * clamp(1 + (w - (s.y + pz * c.P + px * c.R)) / .38, 0, 2.6);
      F += a / 5; tp += pz * (a - G) / 5; tr += px * (a - G) / 5; if (i === 1) stern = a;
    }
    let along = c.v.x * sn + c.v.z * cs, side = c.v.x * cs - c.v.z * sn; const plane = clamp(Math.abs(along) / 13, 0, 1);
    c.v.y += (F - G + plane * 1.6 - c.v.y * 2.6) * dt; if (F > G * 1.7 && c.slam <= 0 && plane > .4) { c.slam = .4; api.onSlam(clamp(F / G - 1.5, 0, 1)); } c.slam -= dt;
    c.dP += (tp / (S.L * S.L * .07) + (plane * .1 - c.P) * 3 * plane - c.dP * 2.8) * dt; c.dR += (tr / (S.W * S.W * .09) + I.steer * plane * 3.2 - c.dR * 3) * dt; c.P = clamp(c.P + c.dP * dt, -.5, .5); c.R = clamp(c.R + c.dR * dt, -.6, .6);
    const wet = stern > 1; if (wet) along += (I.throttle > 0 ? I.throttle * S.power : I.throttle * S.power * .5) * dt; if (!(I.free && I.throttle > 0 && along > 0)) along -= along * Math.abs(along) * S.power / S.top ** 2 * dt + along * .06 * dt; else along -= along * .03 * clamp(1 - along / S.top, 0, 1) * dt; side *= Math.exp(-(wet ? 1.7 : .2) * dt);
    c.w.y += (-I.steer * clamp(along / 7, -1, 1) * lerp(1.15, .7, plane) - c.w.y) * (1 - Math.exp(-3 * dt)); s.h += c.w.y * dt;
    const s2 = Math.sin(s.h), c2 = Math.cos(s.h); c.v.x = s2 * along + c2 * side; c.v.z = c2 * along - s2 * side;
    const nx = s.x + c.v.x * dt, nz = s.z + c.v.z * dt; let bad = false; for (const k of [.45, 0, -.45]) if (city.heightAt(nx + s2 * k * S.L, nz + c2 * k * S.L) > -.85) bad = true;
    if (bad) {      // aground: the hull rides along the shore and only loses what goes into it
      let ax = 0, az = 0; for (const k of [.45, 0, -.45]) for (let i = 0; i < 8; i++) { const a = i * .7854, X = Math.cos(a), Z = Math.sin(a), q = S.L * .3 + 1; if (city.heightAt(s.x + s2 * k * S.L + X * q, s.z + c2 * k * S.L + Z * q) > -.85) { ax -= X; az -= Z; } }
      const l = Math.hypot(ax, az); if (l > .01) { ax /= l; az /= l; const n = c.v.x * ax + c.v.z * az; if (n < 0) { c.v.x -= ax * n * 1.12; c.v.z -= az * n * 1.12; if (n < -4) api.onBump(Math.min(.8, -n / 40)); } c.w.y += clamp(s2 * az - c2 * ax, -1, 1) * -clamp(n / 12, -1, 0) * -2.2 * dt * 10; s.x += ax * dt * 1.2; s.z += az * dt * 1.2; }
      else { c.v.x *= -.2; c.v.z *= -.2; }
      const ex = s.x + c.v.x * dt, ez = s.z + c.v.z * dt; let free = true; for (const k of [.45, 0, -.45]) if (city.heightAt(ex + s2 * k * S.L, ez + c2 * k * S.L) > -.85) free = false; if (free) { s.x = ex; s.z = ez; } } else { s.x = nx; s.z = nz; }
    for (const k of [.4, -.4]) { const q = city.resolveCircle(s.x + s2 * k * S.L, s.z + c2 * k * S.L, S.W / 2); if (q.hit) { s.x += q.x - (s.x + s2 * k * S.L); s.z += q.z - (s.z + c2 * k * S.L); const n = c.v.x * q.nx + c.v.z * q.nz; if (n < 0) { c.v.x -= q.nx * n * 1.3; c.v.z -= q.nz * n * 1.3; if (n < -4) api.onBump(-n / 20); } } }
    // other boats are solid: both hulls are rows of circles, the lighter one gives way
    for (const o of list) { if (o === c || o.S.kind !== 'boat' || o.gone > 0) continue; const q = o.state, gap = (S.L + o.S.L) / 2 + 1, dx = q.x - s.x, dz = q.z - s.z; if (dx * dx + dz * dz > gap * gap) continue;
      const so = Math.sin(q.h), co = Math.cos(q.h), n = Math.max(1, Math.round(S.L / S.W) - 1), m = Math.max(1, Math.round(o.S.L / o.S.W) - 1), r = (S.W + o.S.W) * .47, mine = o.S.L * o.S.W / (S.L * S.W + o.S.L * o.S.W); let px = 0, pz = 0, deep = 0;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = (i / n - .5) * (S.L - S.W), b = (j / m - .5) * (o.S.L - o.S.W), x = s.x + s2 * a - q.x - so * b, z = s.z + c2 * a - q.z - co * b, d = Math.hypot(x, z) || .01; if (r - d > deep) { deep = r - d; px = x / d; pz = z / d; } }
      if (!deep) continue; s.x += px * deep * mine; s.z += pz * deep * mine; q.x -= px * deep * (1 - mine); q.z -= pz * deep * (1 - mine); const vn = (c.v.x - o.v.x) * px + (c.v.z - o.v.z) * pz; if (vn < 0) { c.v.x -= px * vn * 1.25 * mine; c.v.z -= pz * vn * 1.25 * mine; o.v.x += px * vn * 1.25 * (1 - mine); o.v.z += pz * vn * 1.25 * (1 - mine); if (vn < -3 && c === active) api.onBump(Math.min(.8, -vn / 20)); } }
    s.y += c.v.y * dt; s.speed = along; s.alt = 0;
    if (c === active && Math.abs(along) > 2.5) { c.due = (c.due || 0) + dt * (16 + plane * 80); while (c.due > 1) { c.due--; const sd = Math.random() < .5 ? 1 : -1; puff(s.x - s2 * S.L * .5 + c2 * sd * S.W * .3, -.35, s.z - c2 * S.L * .5 - s2 * sd * S.W * .3, 1, 1.2 + plane); if (plane > .35) puff(s.x + s2 * S.L * .12 + c2 * sd * S.W * .55, -.2, s.z + c2 * S.L * .12 - s2 * sd * S.W * .55, .9, 1.6 + plane * 1.6, c2 * sd * 3, -s2 * sd * 3); } trail(c, s2, c2, plane); }
  }

  /* --------------------------------------------------------- planes */
  function plane(c, dt, I) {
    const S = c.S, s = c.state, k = G / (.55 * S.v * S.v), stall = S.v * .63; axes(c);
    c.thr = clamp(c.thr + I.throttle * dt * .55, 0, 1); c.spool += (c.thr - c.spool) * Math.min(1, dt * 1.6);
    const V = c.v.length(), fw = c.v.dot(f), up = c.v.dot(u), alpha = V > 3 ? Math.atan2(-up, Math.max(fw, .1)) : 0, auth = clamp((fw / stall) ** 2, 0, 1), bank = Math.atan2(l.y, u.y), gamma = V > 3 ? Math.asin(clamp(c.v.y / V, -1, 1)) : 0;
    const gy = floor(s.x, s.z, s.y), wet = water(s.x, s.z), down = s.y <= gy + .06;
    let CL = clamp(5 * (alpha + .06), -1.1, 1.4); c.stalled = !down && (alpha > .3 || fw < stall * .8); if (alpha > .3) CL *= .55;
    const Vl = Math.min(V, S.top), Q = k * Vl * Vl, cd = I.free && c.thr > .95 ? 0 : S.push / (k * S.top * S.top);
    c.v.addScaledVector(f, S.push * c.spool * (S.jet || I.free ? 1 : clamp(1.25 - fw / S.top * .35, .6, 1.2)) * dt);
    if (V > 1) { t.copy(c.v).divideScalar(V); t2.copy(u).addScaledVector(t, -u.dot(t)).normalize(); c.v.addScaledVector(t2, clamp(Q * CL, -4 * G, 7 * G) * dt); c.v.addScaledVector(t, -Q * (cd + .05 * CL * CL + (I.throttle < 0 && c.thr === 0 ? .05 : 0)) * dt); c.v.addScaledVector(l, -c.v.dot(l) * (1 - Math.exp(-2.2 * auth * dt))); }
    c.v.y -= G * dt;
    const ri = clamp(I.steer + mouse.x, -1, 1), pi = clamp(I.pitch + mouse.y, -1, 1);
    let roll = ri * S.roll * auth, pitch = pi * S.pitch * auth, yaw = 0;
    if (!down) {
      const vv = Math.max(fw, stall * .7); if (Math.abs(ri) < .05 && Math.abs(bank) < 1.4) roll = -bank * .9 * auth;
      if (Math.abs(bank) < 1.3) { const cb = Math.max(.3, Math.cos(bank)); yaw = G * Math.sin(bank) / vv; pitch += Math.min(G * Math.sin(bank) ** 2 / cb / vv, S.pitch * .7); }
      if (Math.abs(pi) < .05 && Math.abs(bank) < 1.3) pitch += clamp(-gamma * .7, -.22, .22) * auth;      // hands off: ease back to level flight
      if (c.stalled) pitch -= .5;
    }
    const e = 1 - Math.exp(-5 * dt); c.w.x += (-pitch - c.w.x) * e; c.w.z += (roll - c.w.z) * e; c.w.y += (-yaw - c.w.y) * e;
    c.q.multiply(dq.setFromEuler(E.set(c.w.x * dt, c.w.y * dt, c.w.z * dt))).normalize();
    s.x += c.v.x * dt; s.y += c.v.y * dt; s.z += c.v.z * dt;
    const ny = floor(s.x, s.z, s.y); axes(c);
    if (s.y <= ny) {
      if (water(s.x, s.z)) { crash(c, true); return; }
      if (c.v.y < -6.5 || Math.abs(Math.atan2(l.y, u.y)) > .5 || f.y < -.3) { crash(c, false); return; }
      if (c.air) { c.air = false; api.onBump(clamp(-c.v.y / 8, .08, .6)); for (let i = 0; i < 6; i++) puff(s.x, ny + .2, s.z, .4, 2); }
      s.y = ny; c.v.y = Math.max(0, c.v.y);
      const h = Math.atan2(f.x, f.z) - ri * clamp(fw / 6, -1, 1) * lerp(.75, .12, clamp(fw / stall, 0, 1)) * dt, th = Math.max(0, Math.asin(clamp(f.y, -1, 1))) * (pi > .05 ? 1 : Math.exp(-2 * dt));
      c.q.setFromEuler(E.set(-Math.min(th, .24), h, 0)); axes(c); c.w.y = c.w.z = 0; if (pi <= .05) c.w.x = 0;
      let a = S.heavy ? (c.v.x * f.x + c.v.z * f.z) / (f.x * f.x + f.z * f.z) : c.v.dot(f);      // a heavy jet keeps its speed as it raises its nose
      const slow = (I.throttle < 0 && c.thr < .05 ? 7 : .25) * dt; a = Math.abs(a) < slow ? 0 : a - Math.sign(a) * slow; if (I.throttle < 0 && c.thr === 0 && a < .5) a = Math.max(-3, a - 2 * dt - slow); const vy = c.v.y; c.v.set(f.x * a, 0, f.z * a); c.v.y = vy;
      const q = city.resolveCircle(s.x + f.x * S.nose * .6, s.z + f.z * S.nose * .6, 1.2); if (q.hit) { if (a > 14) { crash(c, false); return; } s.x -= f.x * a * dt * 2; s.z -= f.z * a * dt * 2; c.v.multiplyScalar(-.2); }
    } else if (s.y > ny + .5) c.air = true;
    if (s.y < 160) for (const [a, b] of [[S.nose, 0], [0, S.span], [0, -S.span], [-S.nose * .7, 0]]) if (inside(s.x + f.x * a + l.x * b, s.y + 1 + f.y * a + l.y * b, s.z + f.z * a + l.z * b)) { crash(c, false); return; }
    s.h = Math.atan2(f.x, f.z); s.speed = c.v.dot(f); s.alt = Math.max(0, s.y - ny);
    if (S.jet && c.air && Math.abs(ri) + Math.abs(pi) > .6 && V > S.v) for (const b of [-1, 1]) puff(s.x + l.x * b * S.span - f.x * 3, s.y + 1.8 + l.y * b * S.span, s.z + l.z * b * S.span - f.z * 3, .7, .5);      // vapour off the wing tips
  }

  /* ----------------------------------------------------- helicopter */
  function heli(c, dt, I) {
    const s = c.state; const Z = c.S.size || 1, A = c.S.agile || 1; c.spool = Math.min(1, c.spool + dt / 2.2 * (c.S.quick || 1)); const ready = c.spool > .85, gy = floor(s.x, s.z, s.y), down = s.y <= gy + .05; let sn = Math.sin(s.h), cs = Math.cos(s.h), along = c.v.x * sn + c.v.z * cs, side = c.v.x * cs - c.v.z * sn;
    const wantP = down ? 0 : Math.abs(I.fwd) > .05 ? I.fwd * .42 : clamp(-along * .035, -.26, .26), wantR = down ? 0 : clamp(I.steer * (.1 + Math.abs(along) * .012), -.5, .5);
    c.P += (wantP - c.P) * (1 - Math.exp(-2.6 * A * dt)); c.R += (wantR - c.R) * (1 - Math.exp(-3 * A * dt)); c.w.y += ((down ? 0 : -I.steer * lerp(1.25, .75, clamp(along / 45, 0, 1))) - c.w.y) * (1 - Math.exp(-3 * dt)); s.h += c.w.y * dt; sn = Math.sin(s.h); cs = Math.cos(s.h);
    along += (Math.tan(c.P) * G - along * .068 * (I.free && I.fwd > .3 && along > 20 ? .12 : 1)) * dt; side *= Math.exp(-1.1 * dt); if (down) { along *= Math.exp(-5 * dt); side = 0; }
    const lift = ready ? (I.up > 0 ? I.up * 11 : Math.max(I.up * 8, -1.4 - Math.max(0, s.y - gy) * .7)) : -3;      // the air cushion under the rotor slows you near the ground
     c.v.y += (lift - c.v.y) * (1 - Math.exp(-1.7 * dt)); if (down && lift <= 0) c.v.y = Math.min(0, c.v.y); c.v.x = sn * along + cs * side; c.v.z = cs * along - sn * side;
    const px = s.x, pz = s.z; s.x += c.v.x * dt; s.z += c.v.z * dt; s.y += c.v.y * dt; c.q.setFromEuler(E.set(c.P, s.h, c.R)); axes(c);
    for (const [a, b] of [[3 * Z, 0], [-6 * Z, 0], [0, 4.6 * Z], [0, -4.6 * Z]]) if (inside(s.x + f.x * a + l.x * b, s.y + (a > 0 ? 1 : 2.6) * Z, s.z + f.z * a + l.z * b)) { if (Math.hypot(along, side) > 9) { crash(c, false); return; } s.x = px; s.z = pz; c.v.x *= -.4; c.v.z *= -.4; api.onBump(.2); break; }
    let ny = floor(s.x, s.z, s.y); for (const [a, b] of [[1.6, 1], [1.6, -1], [-1.6, 1], [-1.6, -1]]) ny = Math.max(ny, floor(s.x + (f.x * a + l.x * b) * Z, s.z + (f.z * a + l.z * b) * Z, s.y));      // the skids rest on the highest thing under them
    if (s.y <= ny) { if (c.v.y < -11 || Math.abs(along) > 34) { crash(c, false); return; } if (c.air) { c.air = false; api.onBump(.12); } s.y = ny; c.v.y = Math.max(0, c.v.y); c.P *= .8; c.R *= .8; } else if (s.y > ny + .4) c.air = true;
    s.speed = along; s.alt = Math.max(0, s.y - ny); if (s.alt < 9 * Z && ready && Math.random() < dt * 26 * Z) { const a = Math.random() * 6.3; puff(s.x + Math.sin(a) * 4, ny + .2, s.z + Math.cos(a) * 4, water(s.x, s.z) ? .9 : .35, 2, Math.sin(a) * 6, Math.cos(a) * 6); }
  }

  /* ------------------------------------------------ hot air balloon */
  // heat lifts it, cooling lets it sink, the wind carries it (faster the higher you are); leaning on the ropes steers a little
  function balloon(c, dt, I) {
    const s = c.state, gy = floor(s.x, s.z, s.y), down = s.y <= gy + .05, mine = c === active; c.spool += ((I.up > 0 ? 1 : 0) - c.spool) * Math.min(1, dt * 8); c.thr = clamp(c.thr + (I.up > 0 ? .42 : I.up < 0 ? -.5 : (.5 - c.thr) * .25 - .012) * dt, 0, 1);
    const rise = (c.thr - .5) * 15; c.v.y += (rise - c.v.y) * (1 - Math.exp(-.9 * dt)); if (down && rise < .4) { c.v.x *= Math.exp(-4 * dt); c.v.z *= Math.exp(-4 * dt); c.v.y = Math.min(0, c.v.y); }
    else { const sn = Math.sin(s.h), cs = Math.cos(s.h), W = Math.min(1, s.alt / 60), wx = Math.sin(time * .021 + 1) * 3.2 * W, wz = Math.cos(time * .017) * 3.2 * W, F = mine ? I.fwd * 9 : 0, e = 1 - Math.exp(-.7 * dt); c.v.x += (wx + sn * F - c.v.x) * e; c.v.z += (wz + cs * F - c.v.z) * e; }
    c.w.y += ((down ? 0 : -I.steer * .55) - c.w.y) * (1 - Math.exp(-1.6 * dt)); s.h += c.w.y * dt; const px = s.x, pz = s.z; s.x += c.v.x * dt; s.z += c.v.z * dt; s.y += c.v.y * dt;
    let hit = false; for (const [r, y] of [[.8, .6], [5.2, 9], [7.3, 14], [4.5, 20]]) for (let i = 0; i < 6; i++) if (inside(s.x + Math.cos(i * 1.047) * r, s.y + y, s.z + Math.sin(i * 1.047) * r)) hit = true;
    if (hit) { s.x = px; s.z = pz; c.v.x *= -.45; c.v.z *= -.45; c.dR += .3; if (mine) api.onBump(.12); }
    // the basket swings under the envelope
    c.dP += (-c.P * 5 - c.dP * 1.1 + c.v.length() * .012) * dt; c.dR += (-c.R * 5 - c.dR * 1.1) * dt; c.P = clamp(c.P + c.dP * dt, -.2, .2); c.R = clamp(c.R + c.dR * dt, -.2, .2); c.q.setFromEuler(E.set(c.P, s.h, c.R)); axes(c);
    const ny = floor(s.x, s.z, s.y); if (s.y <= ny) { if (c.air) { c.air = false; api.onBump(clamp(-c.v.y / 14, .05, .4)); } s.y = ny; c.v.y = Math.max(0, c.v.y); } else if (s.y > ny + .4) c.air = true; s.speed = c.v.x * f.x + c.v.z * f.z; s.alt = Math.max(0, s.y - ny);
  }

  /* -------------------------------------------------- spray and wake */
  const N = mobile ? 160 : 420, pos = new Float32Array(N * 3), dat = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), pg = new THREE.BufferGeometry(); let next = 0;
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('d', new THREE.BufferAttribute(dat, 3));
  const cloud = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 700 } }, vertexShader: 'attribute vec3 d;varying vec2 a;uniform float h;void main(){a=d.yz;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;a.x*=smoothstep(2.5,7.,-p.z);gl_PointSize=min(d.x*h/-p.z,110.);}', fragmentShader: 'varying vec2 a;void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float g=.5+.25*sin(p.x*9.+a.x*17.)+.25*sin(p.y*11.-a.x*13.);float k=smoothstep(1.,0.,r+g*.3);k*=k;gl_FragColor=vec4(mix(vec3(.5,.43,.36),vec3(.95,.97,.98),a.y),a.x*k);}' })); cloud.frustumCulled = false; cloud.renderOrder = 7; cloud.userData.idle = () => !life.some((v) => v > 0); scene.add(cloud);
  function puff(x, y, z, white, power, vx = 0, vz = 0) { const i = next = (next + 1) % N; life[i] = 1; pos.set([x, y, z], i * 3); vel.set([vx + (Math.random() - .5) * power, Math.random() * power, vz + (Math.random() - .5) * power], i * 3); dat[i * 3 + 2] = white; }
  const TR = 90, tp = new Float32Array(TR * 2 * 3), ta = new Float32Array(TR * 2), te = Float32Array.from({ length: TR * 2 }, (_, i) => i % 2 * 2 - 1), tg = new THREE.BufferGeometry(), TI = []; for (let i = 0; i < TR - 1; i++) TI.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('a', new THREE.BufferAttribute(ta, 1)); tg.setAttribute('e', new THREE.BufferAttribute(te, 1)); tg.setIndex(TI);
  const wake = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute float a,e;varying float k,s;varying vec3 w;void main(){k=a;s=e;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float k,s;varying vec3 w;float h(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){float g=n(w.xz*2.1)*.6+n(w.xz*6.3)*.4,b=abs(s);float band=smoothstep(1.,.86,b)*(.35+.9*smoothstep(.45,.85,b)+.5*smoothstep(.4,0.,b));gl_FragColor=vec4(.86,.93,.94,k*1.5*band*smoothstep(.38,.72,g));}' })); wake.frustumCulled = false; wake.renderOrder = 3; scene.add(wake);
  const crumbs = []; let crumbT = 0;
  function trail(c, sn, cs, k) { const now = { x: c.state.x - sn * c.S.L * .36, z: c.state.z - cs * c.S.L * .36, sn, cs, w: c.S.W * .3, k, t: time }; if (time - crumbT < .07 && crumbs.length) { crumbs[0] = now; return; } crumbT = time; crumbs.unshift(now); if (crumbs.length > TR) crumbs.pop(); }
  function drawSpray(dt) {
    for (let i = 0; i < N; i++) { if (life[i] <= 0) { dat[i * 3 + 1] = 0; continue; } life[i] -= dt * 1.25; vel[i * 3 + 1] -= 3.2 * dt; for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt; dat[i * 3] = dat[i * 3 + 2] > .5 ? .16 + (1 - life[i]) * .55 : .5 + (1 - life[i]) * 2; dat[i * 3 + 1] = Math.max(0, life[i]) * .34; }
    pg.attributes.position.needsUpdate = pg.attributes.d.needsUpdate = true;
    for (let i = 0; i < TR; i++) { const b = crumbs[i], a = b ? time - b.t : 9, w = b ? b.w + a * .55 : 0; for (const s of [0, 1]) { const o = (i * 2 + s) * 3, q = b || crumbs[crumbs.length - 1]; if (!q) continue; tp[o] = q.x + q.cs * (s ? w : -w); tp[o + 2] = q.z - q.sn * (s ? w : -w); tp[o + 1] = b ? city.waveAt(tp[o], tp[o + 2]) + .05 : -5; ta[i * 2 + s] = b ? Math.max(0, .5 * (1 - a / 6)) * (.4 + b.k * .6) * (i ? 1 : 0) : 0; } }
    wake.visible = crumbs.length > 1; if (wake.visible) { tg.attributes.position.needsUpdate = tg.attributes.a.needsUpdate = true; if (time - crumbs[0].t > 6) crumbs.length = 0; }
  }

  const calm = { throttle: 0, steer: 0, pitch: 0, fwd: 0, up: 0 };
  const api = {
    list, add, mouse, spec: SPEC, puff, park, get airports() { return airports; }, get ports() { return ports; },
    remove(c) { if (c === active) return; const i = list.indexOf(c); if (i < 0) return; list.splice(i, 1); scene.remove(c.object3D); c.object3D.traverse((o) => o.geometry?.dispose()); }, onCrash() {}, onBump() {}, onSlam() {},
    get active() { return active; },
    near(x, y, z) { let best = null, bd = 1e9; for (const c of list) { if (c.gone > 0) continue; const d = Math.hypot(c.state.x - x, c.state.z - z), r = c.S.reach || (c.S.kind === 'boat' ? 4.4 + c.S.L * .35 : 4.5 + (c.S.nose || 0) * .4); if (d < r && d < bd && Math.abs(c.state.y - y) < 4) { bd = d; best = c; } } return best; },
    board(c) { active = c; mouse.x = mouse.y = 0; crumbs.length = 0; }, leave() { const c = active; active = null; if (c && c.S.kind !== 'boat') c.thr = 0; return c; },
    update(dt, I, cam) {
      time += dt; mouse.x *= Math.exp(-4 * dt); mouse.y *= Math.exp(-4 * dt);
      for (const c of list) {
        if (c.gone > 0) { if ((c.gone -= dt) <= 0) park(c); continue; }
        const mine = c === active, d = Math.hypot(c.state.x - cam.x, c.state.z - cam.z); c.object3D.visible = d < 900 && !(mine && api.hideOwn); if (!mine && d > 350 && !c.air) continue;
        const J = mine ? I : calm, n = Math.max(1, Math.ceil(dt / .0168));
        if (c.S.kind === 'boat') for (let i = 0; i < n; i++) boat(c, dt / n, J);
        else if (mine || c.air || Math.abs(c.state.speed) > .1) for (let i = 0; i < n && !c.gone; i++) (c.S.float ? balloon : c.S.kind === 'plane' ? plane : heli)(c, dt / n, J);
        else c.spool = Math.max(0, c.spool - dt * .3);
        if (!c.spin.length && !c.cones.length) { place(c); continue; } const sp = c.S.kind === 'heli' ? c.spool : mine ? .35 + c.spool * .65 : c.spool; for (const [o, a, k] of c.spin) { o.rotation[a] += dt * sp * 34 * k; o.userData.disc.visible = sp > .3; }
        for (const b of c.cones) { b.visible = c.spool > .6; b.scale.set(1, 1, (c.spool - .5) * (c.S.army ? 7 : 2.4) * (.85 + Math.random() * .3)); }
        place(c);
      }
      airports.update(dt, cam); ports.update(dt, cam);
      drawSpray(dt);
    },
    // chase camera that leans into turns, or the pilot's own eyes
    camera(cam, pos, dt, look, pitch, first, snap) {
      const c = active, S = c.S, s = c.state; let h = s.h + look; if (S.kind !== 'boat') axes(c);
      if (first) { t.fromArray(S.eye).applyQuaternion(c.object3D.quaternion); cam.position.set(s.x + t.x, s.y + t.y, s.z + t.z); cam.quaternion.copy(c.object3D.quaternion).multiply(dq.setFromEuler(E.set(pitch, Math.PI + look, 0))); return 74; }
      const v = Math.abs(s.speed), dist = S.cam[0] + clamp(v / 90, 0, 1) * 5; let fy = 0; if (S.kind === 'plane' && c.air) { fy = clamp(f.y, -.95, .95); if (Math.hypot(f.x, f.z) < .2) h = c.camH ?? h; } c.camH = h - look; const ch = Math.sqrt(1 - fy * fy);
      t.set(s.x - Math.sin(h) * dist * ch, s.y + S.cam[1] + pitch * 12 - fy * dist, s.z - Math.cos(h) * dist * ch); t.y = Math.max(t.y, floor(t.x, t.z) + 1); if (S.kind !== 'boat' && s.alt < 60 && inside(t.x, t.y, t.z)) t.lerp(t2.set(s.x, s.y + 3, s.z), .6);
      if (snap || pos.distanceTo(t) > 90) pos.copy(t); pos.lerp(t, 1 - Math.exp(-dt * (6 + v * .16))); cam.position.copy(pos);
      cam.lookAt(s.x + Math.sin(s.h) * 4 * ch, s.y + (S.look ?? S.cam[1] * .42) + fy * 4, s.z + Math.cos(s.h) * 4 * ch); const b = S.kind === 'plane' ? Math.atan2(l.y, u.y) : c.R; c.lean = (c.lean || 0) + (clamp(b, -1.2, 1.2) * .32 - (c.lean || 0)) * (1 - Math.exp(-4 * dt)); cam.rotateZ(-c.lean * Math.cos(look));
      return 62 + clamp(v / 110, 0, 1) * 16;
    },
  };
  airports = createAirports({ scene, city, craft: api, mobile });
  ports = createPorts({ scene, city, craft: api, mobile });
  return api;
}

/* ------------------------------------------------------------ the airfield: a reclaimed island with a runway, joined to the quay by a causeway */
function buildField(scene, mats) {
  const K = kit(), { x0, z0, x1, z1, y, cx0, cx1, cz } = AIR, mid = 470, box = (c, ax, ay, az, w, h, d, r = 0) => K.box('rough', c, ax, ay + h / 2, az, w, h, d, 0, r);
  const top = new THREE.Group(), noise = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = 205 + Math.random() * 50; im.data.set([v, v, v, 255], i * 4); } g.putImageData(im, 0, 0); g.globalAlpha = .1; for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 40, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const ground = (color, ax, az, bx, bz, h, order) => { const g = new THREE.PlaneGeometry(bx - ax, bz - az).rotateX(-Math.PI / 2).translate((ax + bx) / 2, h, (az + bz) / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 9, p.getZ(i) / 9); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, map: noise, roughness: .95, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 4 })); m.receiveShadow = true; top.add(m); return m; };
  ground('#6f7f52', x0, z0, x1, z1, y - .01, 0); ground('#4a4c4f', x0 + 15, mid - 20, x1 - 15, mid + 20, y + .01, 1); ground('#77766f', x0 + 15, 502, x1 - 60, 548, y + .01, 1); for (const x of [-200, 20, 230, 390]) ground('#5b5c5d', x - 9, mid + 19, x + 9, 503, y + .012, 2); ground('#5b5c5d', cx0, cz, cx1, mid - 19, y + .012, 2); ground('#5b5c5d', cx0, mid + 19, cx1, 503, y + .012, 2);
  for (const [c, ax, az, w, d] of [['#8a8375', (x0 + x1) / 2, z0, x1 - x0, 1.2], ['#8a8375', (x0 + x1) / 2, z1, x1 - x0, 1.2], ['#8a8375', x0, (z0 + z1) / 2, 1.2, z1 - z0], ['#8a8375', x1, (z0 + z1) / 2, 1.2, z1 - z0]]) box(c, ax, -9, az, w, 9 + y + .0, d);
  // paint
  const P = kit(), line = (ax, az, w, d, c = '#efeee8') => P.box('mark', c, ax, y + .03, az, w, .02, d); for (let x = x0 + 60; x < x1 - 60; x += 26) line(x, mid, 14, .5); for (const e of [x0 + 24, x1 - 24]) for (let i = -4; i <= 4; i++) if (i) line(e, mid + i * 3.8, 14, 1.8); for (const e of [x0 + 75, x1 - 75]) for (const s of [-7, 7]) line(e, mid + s, 24, 4); line((x0 + x1) / 2, mid - 18.6, x1 - x0 - 34, .35); line((x0 + x1) / 2, mid + 18.6, x1 - x0 - 34, .35); line(100, 508, 620, .25, '#e2b53a');
  for (const [px, pz] of [[180, 530], [-66, 184]]) { const py = pz < 300 ? AIR.pad.y : y; P.box('mark', '#efeee8', px - 2, py + .03, pz, .8, .02, 6); P.box('mark', '#efeee8', px + 2, py + .03, pz, .8, .02, 6); P.box('mark', '#efeee8', px, py + .03, pz, 4, .02, .8); }
  const lights = kit(); for (let x = x0 + 20; x < x1 - 15; x += 30) for (const s of [-20.6, 20.6]) lights.box('lamp', '#ffffff', x, y + .22, mid + s, .22, .3, .22);
  // causeway: a ramp from the quay, then level
  const seg = []; for (let z = 237; z < cz; z += 8) { const a = AIR.ramp(z), b = AIR.ramp(Math.min(cz, z + 8)); seg.push([z, a, Math.min(cz, z + 8), b]); }
  for (const [za, a, zb, b] of seg) { const len = zb - za, an = -Math.atan2(b - a, len), cx = (cx0 + cx1) / 2; K.box('rough', '#59595a', cx, (a + b) / 2 - .3, (za + zb) / 2, cx1 - cx0, .6, len + .08, an); for (const s of [cx0 + .15, cx1 - .15]) K.box('rough', '#b9b3a5', s, (a + b) / 2 + .4, (za + zb) / 2, .3, .8, len + .08, an); P.box('mark', '#efeee8', cx, (a + b) / 2 + .02, za + 2.5, .2, .02, 4, an); if (Math.round(za) % 24 < 8) for (const s of [cx0 + 2, cx1 - 2]) K.tube('rough', '#8a857a', [s, -9, za], [s, a - .3, za], .55); }
  // buildings
  for (const [ax, az, bx, bz, h, kind] of AIR_BLOCKS) {
    const w = bx - ax, d = bz - az, mx = (ax + bx) / 2, mz = (az + bz) / 2, army = kind === 'army', c = army ? '#5c6350' : '#b9bdb9';
    const at = (g, x, h, z, ry = 0) => g.rotateY(ry).translate(x, h, z), prism = (key, col, r0, r1, y0, y1, n = 8) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, n, 1).toNonIndexed(); g.computeVertexNormals(); return K.geo(key, at(g, mx, (y0 + y1) / 2, mz, PI8), col); }, PI8 = Math.PI / 8;
    if (kind === 'tower') {      // an eight-sided shaft with fins, a gallery and a cab whose glass leans out over the field
      const t = y + h; prism('rough', '#d9d3c5', 3.1, 2.3, y, t - 5.6); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, g = new THREE.BoxGeometry(.3, h - 6, .5); K.geo('rough', g.translate(0, y + (h - 6) / 2, 2.55).rotateX(-.012).rotateY(a).translate(mx, 0, mz), '#b9b2a2'); } for (let q = y + 4; q < t - 7; q += 3.4) K.box('glass', '#20343b', mx, q, mz - 2.72, .9, 1.5, .1);
      prism('rough', '#c9c2b2', 2.4, w * .56, t - 6.6, t - 5.4); prism('rough', '#8d9291', w * .62, w * .62, t - 5.4, t - 5.15); prism('glass', '#17272d', w * .46, w * .57, t - 5.1, t - 2.1); prism('rough', '#e4dfd2', w * .64, w * .62, t - 2.1, t - 1.7); prism('rough', '#6c7272', w * .5, w * .3, t - 1.7, t - 1.1);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + PI8 * 2, a2 = a + Math.PI / 4, R0 = w * .465, R1 = w * .575, R2 = w * .61, p = (q, r, hh) => [mx + Math.sin(q + PI8 - PI8) * r, hh, mz + Math.cos(q) * r]; K.tube('rough', '#d9d3c5', p(a - PI8, R0, t - 5.1), p(a - PI8, R1, t - 2.1), .07, .07, 6); for (const hh of [.5, 1]) K.tube('rough', '#a9aeac', p(a - PI8, R2, t - 5.15 + hh), p(a2 - PI8, R2, t - 5.15 + hh), .03, .03, 6); K.tube('rough', '#a9aeac', p(a - PI8, R2, t - 5.15), p(a - PI8, R2, t - 4.15), .03, .03, 6); }
      K.tube('rough', '#b04a35', [mx, t - 1.2, mz], [mx, t + 5, mz], .08, .03); for (const [dx, l] of [[1, 2.6], [-1.1, 1.9]]) K.tube('rough', '#d8d4c8', [mx + dx, t - 1.3, mz + .6], [mx + dx, t - 1.3 + l, mz + .6], .035, .015, 6); K.geo('rough', new THREE.SphereGeometry(.75, 20, 14).translate(mx - .3, t - .5, mz - 1), '#efece4'); continue;
    }
    if (kind === 'terminal') {      // a long hall under one curved roof that sweeps out over the apron, on leaning columns
      const sh = new THREE.Shape(), F = az - 6, Bk = bz + 1.2, hi = (q) => y + h + 1.2 * Math.sin((q - F) / (Bk - F) * Math.PI * .9 + .3) - .5; for (let i = 0; i <= 24; i++) { const q = lerp(F, Bk, i / 24); i ? sh.lineTo(-q, hi(q) + .22) : sh.moveTo(-q, hi(q) + .05); } for (let i = 24; i >= 0; i--) { const q = lerp(F, Bk, i / 24); sh.lineTo(-q, hi(q) - .22 * Math.min(1, i / 3)); }
      K.geo('rough', new THREE.ExtrudeGeometry(sh, { depth: w + 5, bevelEnabled: false }).translate(0, 0, -(w + 5) / 2).rotateY(Math.PI / 2).translate(mx, 0, 0), '#e9e4d8'); K.box('rough', '#8f3a2a', mx, hi(F) + .02, F - .04, w + 5, .32, .14);
      box('#e6e0d2', mx, y, mz + .6, w, h - .6, d - 1.2); K.box('glass', '#1f3942', mx, y + (h - 1.2) / 2 + .3, az + .3, w - 1.5, h - 1.6, .3); box('#7a756a', mx, y, az + .1, w, .4, .8);
      for (let x = ax + .8; x <= bx - .7; x += 2.4) K.box('rough', '#d8d3c6', x, y + (h - 1) / 2 + .3, az + .1, .09, h - 1.4, .22); for (const q of [2.9, 5.2]) K.box('rough', '#d8d3c6', mx, y + q, az + .1, w - 1.5, .12, .2); for (let x = ax + 4; x <= bx - 3.5; x += 9) for (const s of [-1, 1]) K.tube('rough', '#f0ece2', [x, y, F + 1.6], [x + s * 1.5, hi(F + 2.2) - .2, F + 2.4], .17, .11, 14);
      for (let x = ax + 8; x < bx - 6; x += 18) { box('#c9c4b6', x, y, F + 4.2, 3.4, 2.9, 3.2); K.box('glass', '#1f3942', x, y + 1.4, F + 2.55, 2.4, 2.3, .1); box('#8f3a2a', x, y + 2.9, F + 4, 4, .22, 4); } for (let x = ax + 5; x < bx - 4; x += 7) { box('#a9aca8', x, y + h + .3, bz - 2.4, 2.2, 1.1, 1.6); K.tube('rough', '#3c4143', [x, y + h + 1.4, bz - 2.4], [x, y + h + 1.5, bz - 2.4], .55, .55, 16); } continue;
    }
    // hangar: a ribbed barrel roof, tall sliding doors on a rail, a window band in the gable
    const g = new THREE.CylinderGeometry(w / 2, w / 2, d, 40, 1, false, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); g.scale(1, (h - 4) / (w / 2), 1); g.translate(mx, y + 4, mz); K.geo('rough', g, c); const arc = (q, r) => [mx + Math.cos(q) * (w / 2 + r), y + 4 + Math.sin(q) * (h - 4 + r)];
    for (let z = az + .4; z <= bz - .3; z += 1.9) for (let i = 0; i < 18; i++) { const [xa, ya] = arc(i / 18 * Math.PI, .05), [xb, yb] = arc((i + 1) / 18 * Math.PI, .05); K.tube('rough', army ? '#4d5443' : '#a3a8a6', [xa, ya, z], [xb, yb, z], .09, .09, 5); } for (let i = 0; i < 24; i++) { const [xa, ya] = arc(i / 24 * Math.PI, .02), [xb, yb] = arc((i + 1) / 24 * Math.PI, .02); K.tube('rough', army ? '#3d4336' : '#7d8486', [xa, ya, az - .1], [xb, yb, az - .1], .22, .22, 6); }
    box(c, mx, y, mz, w, 4, d); const dh = Math.min(h - 3.2, 6.4), dc = army ? '#454b3c' : '#7f8a8e'; for (let x = ax + 2, i = 0; x < bx - 1.5; x += 2, i++) { const f = i % 4 < 2 ? .15 : .3; box(dc, x + .5, y, az - f, 1.96, dh, .12); for (const q of [-.7, -.23, .23, .7]) box(army ? '#3b4133' : '#6d787c', x + .5 + q, y, az - f - .08, .07, dh, .06); K.box('glass', '#22363d', x + .5, y + dh - 1.1, az - f - .07, 1.3, .7, .06); }
    box('#3a3e3f', mx, y + dh, az - .28, w - 1, .34, .5); box('#c9a227', ax + 1.1, y, az - .3, .16, 1.1, .16); box('#c9a227', bx - 1.1, y, az - .3, .16, 1.1, .16); for (const q of [.25, .5, .75]) { K.tube('rough', '#2c3032', [ax + w * q, y + dh + .9, az - .1], [ax + w * q, y + dh + .8, az - .9], .05, .05, 8); K.tube('rough', '#d8d4c8', [ax + w * q, y + dh + .82, az - .9], [ax + w * q, y + dh + .6, az - .95], .1, .26, 14); }
    for (const q of [.3, .7]) K.tube('rough', '#8b918f', [mx, y + h - .1, az + d * q], [mx, y + h + .8, az + d * q], .5, .5, 16);
  }
  // the military end: fence, sandbags, crates, a radar
  for (const [ax, az, bx, bz] of [[-245, 501, -245, 578], [-245, 578, -108, 578], [-108, 578, -108, 520]]) { const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 4); for (let i = 0; i <= n; i++) K.tube('rough', '#6b7069', [lerp(ax, bx, i / n), y, lerp(az, bz, i / n)], [lerp(ax, bx, i / n), y + 2.8, lerp(az, bz, i / n)], .05, .05, 6); for (const h of [.4, 1.2, 2, 2.75]) K.tube('rough', '#6b7069', [ax, y + h, az], [bx, y + h, bz], .025, .025, 5); }
  for (let i = 0; i < 26; i++) box(i % 3 ? '#8b7f5e' : '#7c7153', -112 + (i % 13) * .02, y + (i > 12 ? .3 : 0), 508 + (i % 13) * .9, .5, .3, .86); for (let i = 0; i < 9; i++) box('#59603f', -232 + (i % 3) * 2.4, y + (i > 5 ? 1.2 : 0), 566 + (i % 2) * 2, 2, 1.2, 1.4); K.tube('rough', '#6b7069', [-120, y, 570], [-120, y + 9, 570], .3); K.box('rough', '#8b918a', -120, y + 9.6, 570, 6, 2, .3, -.3);
  K.tube('rough', '#d8d4c8', [150, y, 500], [150, y + 6, 500], .07); K.loft('rough', '#e2672f', [[-2.2, 0, .16, .16], [0, 0, .42, .42]], 12).applyMatrix4(new THREE.Matrix4().makeRotationY(.7).setPosition(150, y + 5.8, 500));
  { const p = AIR.pad; box('#8f8b80', (p.x0 + p.x1) / 2, p.y - 1.6, (p.z0 + p.z1) / 2, p.x1 - p.x0, 1.6, p.z1 - p.z0); }
  const M = { ...mats, mark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 }), lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 1.8) }) };
  const o = K.done(mats), pm = P.done(M), lm = lights.done(M); for (const m of [...pm.children, ...lm.children]) m.castShadow = false; top.add(o, pm, lm); top.name = 'airfield'; scene.add(top); top.traverse((n) => { n.matrixAutoUpdate = false; n.updateMatrix(); });
}
