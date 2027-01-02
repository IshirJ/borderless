// HEIGHTS - everything up and down on foot: ladders, falling, the parachute, and swimming under water.
// The body is carried by moves.js; this file adds the ways to move and the poses for them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = {
  safe: 4.5, perMetre: 10, tumble: 7.5, waterSafe: 22,                 // metres you can drop without harm, then the harm for each metre more
  fallFrom: 9, terminal: 44, steer: 9,
  open: 7, auto: 46, glide: 8.5, sink: 3.3, fastGlide: 13, fastSink: 6, slowGlide: 4.2, slowSink: 2.1, turn: 0.95,
  climb: 1.55, climbFast: 2.5, down: 2.3, rung: 0.3, off: 0.17, over: 1.0,
  air: 30, low: 8, drown: 9, swim: 1.9, swimFast: 3.1, fog: 62,
};
// x, z of the wall's foot, the way it faces, roof height, top of the parapet, how far trim stands out. Each spot was measured against the real walls: clear ground below, nothing in the way above.
const LADDERS = [[200.4, 114.6, -1, 0, 12.8, 12.85, .12], [293.5, 135.6, 0, 1, 12.49, 12.49, .12], [285.7, -19, 0, 1, 10.21, 10.21, .12], [-177.42, -19.4, 0, 1, 11.02, 12.14, .18], [-193.31, -79.4, -1, 0, 11.02, 12.09, .18], [-321.4, 41.6, 0, 1, 11.02, 12.33, .18], [-285.21, -80.6, 0, -1, 14.42, 15.17, .18], [-347.4, -118.4, 0, 1, 17.82, 19.01, .18], [309.77, -145.6, 0, 1, 14.42, 15.46, .18], [-212.1, -271.3, -1, 0, 14.42, 15.33, .18], [-128.32, -349.4, 0, 1, 11.02, 12.06, .18]];
// the phone's city has fewer and other buildings, so its ladders were measured there
const PHONE = [[200.4, 114.6, -1, 0, 10.07, 9.65, .12], [293.5, 135.6, 0, 1, 9.99, 9.6, .12], [285.7, -19, 0, 1, 12.23, 11.87, .12], [-321.4, 41.6, 0, 1, 15.02, 14.75, .18], [-285.21, -80.6, 0, -1, 14.42, 15.82, .18], [-347.4, -118.4, 0, 1, 11.02, 12.24, .18]];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt)), R = (a, b) => a + Math.random() * (b - a);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mirror = (a) => a.map((v, i) => (i % 3 === 0 ? -v : v));

export function createHeights(g) {
  const { scene, player, city, moves, game, combat, audio, say, craft, suit, mobile, world, buzz, cash } = g, P = player.state, M = moves.M, A = player.motion;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  const k = { ladder: 0, fall: 0, chute: 0, dive: 0 }, inside = () => !!g.places()?.inside, sea = (x, z) => (city.isWater(x, z) ? city.waveAt?.(x, z) ?? 0 : -99);
  const floor = () => { if (inside()) return P.y; const r = city.roofAt(P.x, P.z), h = city.isWater(P.x, P.z) ? 0 : city.heightAt(P.x, P.z); return r > 2.5 && P.y > r - 1.3 ? Math.max(r, h) : h; };
  const stow = (on) => { if (suit.on) return; player.hold(on ? 'none' : combat.WEAPONS[combat.state.weapon]?.look || 'none'); if (combat.state.weapon === 'bat' && !on) player.hold('bat'); if (on) combat.trigger(false); };
  let peak = 0;

  /* ---------- ladders */
  const ladders = (mobile ? PHONE : LADDERS).map(([x, z, nx, nz, roof, top, out]) => ({ x, z, nx, nz, roof, top, d: out + T.off, base: 0 }))
    // only where there is room to stand, a wall behind and the roof at that height
    .filter((L) => !city.resolveCircle(L.x + L.nx * 0.9, L.z + L.nz * 0.9, 0.3).hit && city.resolveCircle(L.x - L.nx * 0.35, L.z - L.nz * 0.35, 0.1).hit && Math.abs(city.roofAt(L.x - L.nx * 1.3, L.z - L.nz * 1.3) - L.roof) < 0.3);
  {
    const parts = [], box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const L of ladders) {
      L.base = city.heightAt(L.x + L.nx * 0.6, L.z + L.nz * 0.6); L.h = Math.atan2(-L.nx, -L.nz); const H = L.top - L.base, list = []; for (const s of [-0.22, 0.22]) { list.push(box(0.035, H + 1.05, 0.055, s, (H + 1.05) / 2, 0), box(0.035, 0.055, 0.46, s, H + 1.03, 0.2), box(0.035, L.top - L.roof + 1.05, 0.055, s, H + 1.05 - (L.top - L.roof + 1.05) / 2, 0.42)); for (let y = 1.1; y < H; y += 2.6) list.push(box(0.03, 0.05, L.d, s, y, L.d / 2)); }
      for (let y = T.rung; y < H + 0.02; y += T.rung) { const r = new THREE.CylinderGeometry(0.014, 0.014, 0.44, 7).rotateZ(Math.PI / 2).translate(0, y, 0); list.push(r); }
      const one = mergeGeometries(list.map((o) => o.toNonIndexed())); one.applyMatrix4(m.compose(v1.set(L.x + L.nx * L.d, L.base, L.z + L.nz * L.d), q.setFromAxisAngle(up, L.h), v2.set(1, 1, 1))); parts.push(one);
    }
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: '#8a7a5c', roughness: 0.55, metalness: 0.55 })); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'ladders'; scene.add(mesh);
  }
  let on = null, over = 0, dirUp = true; const from = { x: 0, z: 0, h: 0, t: 0 };
  function nearLadder() {
    if (!moves.free() || !P.grounded || P.swim || inside()) return null;
    for (const L of ladders) { const dx = P.x - L.x, dz = P.z - L.z; if (dx * dx + dz * dz > 9) continue; const out = dx * L.nx + dz * L.nz, side = Math.abs(dx * L.nz - dz * L.nx); if (P.y < L.base + 1 && side < 0.75 && out > 0 && out < 1.6) return L; if (Math.abs(P.y - L.roof) < 1.5 && side < 1.1 && out > -2.6 && out < 0.2) return L; }
    return null;
  }
  function mount() { const L = nearLadder(); if (!L) return false; on = L; M.mode = 'ladder'; M.t = 0; M.low = false; M.block = false; from.x = P.x; from.z = P.z; from.h = P.h; from.y = P.y; dirUp = P.y < L.base + 1; over = dirUp ? 0 : T.over; stow(true); player.grip?.([1, 1]); buzz(10); return true; }
  function letGo() { if (M.mode === 'ladder') M.mode = ''; on = null; stow(false); player.grip?.(null); }
  moves.movers.ladder = (dt, ctl, yaw, w, A) => {
    const L = on, D = L.d + 0.37, lx = L.x + L.nx * D, lz = L.z + L.nz * D, H = L.top - 0.35; M.t += dt; A.hang = 0; P.speed = 0; A.vx = A.vz = 0; P.grounded = true; P.vy = 0; M.v = 0;
    if (over > 0) {      // over the edge: up between the rails and down on the roof, or the same thing backwards
      over = Math.max(0, over - dt); const u = dirUp ? 1 - over / T.over : over / T.over, up = smooth(0, 0.6, u), inn = smooth(0.3, 0.95, u), rx = L.x - L.nx * 1.3, rz = L.z - L.nz * 1.3, b = dirUp ? 1 : smooth(0, 0.3, 1 - over / T.over), top = L.top + 0.05, y = u < 0.6 ? H + (top - H) * up : top + (L.roof - top) * smooth(0.7, 1, u);
      const x = lx + (rx - lx) * inn, z = lz + (rz - lz) * inn; P.x = from.x + (x - from.x) * b; P.z = from.z + (z - from.z) * b; P.y = from.y + (y - from.y) * b; P.h = wrap(P.h + wrap(L.h - P.h) * (1 - Math.exp(-14 * dt))); A.gy = u > 0.6 ? P.y : P.y - 1; A.phase = (A.phase + dt * 1.1) % 1;
      if (over <= 0) { if (dirUp) { P.y = A.gy = L.roof; peak = P.y; letGo(); } else { P.y = H; from.t = 1; } } return;
    }
    const u = smooth(0, 0.3, M.t), fast = ctl.sprint, go = clamp(ctl.moveZ || 0, -1, 1); if (dirUp && M.t < 0.35) { P.x = from.x + (lx - from.x) * u; P.z = from.z + (lz - from.z) * u; P.h = wrap(from.h + wrap(L.h - from.h) * u); } else { P.x = lx; P.z = lz; P.h = ease(P.h, P.h + wrap(L.h - P.h), 14, dt); }
    const v = Math.abs(go) < 0.15 ? 0 : go > 0 ? (fast ? T.climbFast : T.climb) : -T.down * (fast ? 1.5 : 1); M.v = v; const was = Math.floor((P.y - L.base) / T.rung); P.y += v * dt; if (Math.floor((P.y - L.base) / T.rung) !== was) audio.footstep?.('metal', false); A.gy = L.base; peak = P.y;
    if (P.y >= H && v > 0) { over = T.over; dirUp = true; from.x = lx; from.z = lz; from.y = H; P.y = H; } else if (P.y <= L.base) { P.y = A.gy = L.base; if (v < 0) letGo(); }
  };
  moves.layers.push((dt, o) => {      // hands and feet go rung by rung, opposite sides together
    k.ladder = ease(k.ladder, M.mode === 'ladder' ? 1 : 0, 13, dt); const e = k.ladder; if (e < 0.003 || !on) return; const L = on, y = P.y - L.base, edge = over > 0 ? (dirUp ? 1 - smooth(0.35, 0.75, 1 - over / T.over) : smooth(0.4, 0.8, 1 - over / T.over)) : 1, w = e * edge; if (w < 0.003) return;
    const tx = L.nz, tz = -L.nx, px = L.x + L.nx * L.d, pz = L.z + L.nz * L.d; o.drop(L.nx * 0, -0.03 * w, 0); o.bend('Spine', 1, 0, 0, 0.08 * w); o.bend('Head', 1, 0, 0, (M.v < 0 ? 0.35 : -0.25) * w);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, a = y / 0.6 + (i ? 0.5 : 0), n = Math.floor(a), f = a - n, m = smooth(0.5, 1, f), lift = Math.sin(Math.PI * clamp((f - 0.5) * 2, 0, 1)) * 0.07; let hy = 0.6 * (n + m) + (i ? 1.5 : 1.8), rail = L.base + hy > L.top + 0.1, side = -s * (rail ? 0.22 : 0.14);
      v1.set(px + tx * side + L.nx * (0.075 + lift), L.base + hy - 0.05, pz + tz * side + L.nz * (0.075 + lift)); v2.set(-tx * s * 0.9, -0.8, -tz * s * 0.9).addScaledVector(v3.set(L.nx, 0, L.nz), 0.5); v3.set(-L.nx * 0.65, 0.75, -L.nz * 0.65); v4.set(tx * s, 0.1, tz * s); if (rail) { v3.set(-L.nx * 0.95, 0.25, -L.nz * 0.95); v4.set(tx * s * 0.2, 1, tz * s * 0.2); } o.hand(i, v1, w, v2, v3, v4);
      const af = y / 0.6 + (i ? 0 : 0.5), nf = Math.floor(af), ff = af - nf, mf = smooth(0.5, 1, ff), lf = Math.sin(Math.PI * clamp((ff - 0.5) * 2, 0, 1)) * 0.09, fy = 0.6 * (nf + mf) + (i ? 0.3 : 0), sf = -s * 0.12; v1.set(px + tx * sf + L.nx * (0.13 + lf), L.base + Math.max(0.0, fy) + 0.1, pz + tz * sf + L.nz * (0.13 + lf)); o.foot(i, v1, 0.12, w, 0.55);
    }
  });
  moves.prompts.push(() => { const L = nearLadder(); return L ? (P.y < L.base + 1 ? 'Climb up' : 'Climb down') : M.mode === 'ladder' && !over ? 'Let go' : null; });
  moves.actors.push(() => { if (M.mode === 'ladder') { if (!over) { const L = on; letGo(); P.grounded = false; P.vy = 0; A.vx = L.nx * 1.2; A.vz = L.nz * 1.2; peak = P.y; } return true; } return mount(); });

  /* ---------- falling and the parachute */
  const canopy = new THREE.Group(), wing = (() => {      // seven cells of cloth filled by the wind, arched from tip to tip
    const cells = 7, per = 5, U = cells * per, V = 8, pos = [], col = [], idx = [], C = ['#2f9aa2', '#fff6e2', '#f0873a'].map((c) => new THREE.Color(c)); const at = (i, j, side) => { const u = i / U * 2 - 1, v = j / V, a = u * 0.82, bulge = Math.pow(Math.abs(Math.sin(Math.PI * i / per)), 0.7), t = Math.sin(Math.PI * Math.pow(v, 0.62)) * (side ? 0.26 + 0.1 * bulge : -0.05 - 0.05 * bulge), r = 4.6 + t, taper = 1 - 0.16 * u * u; return [Math.sin(a) * r, Math.cos(a) * r - 4.6 - 0.12 * Math.pow(v, 2), (0.5 - v) * 2.5 * taper + 0.1]; };
    for (const side of [1, 0]) { const n = pos.length / 3; for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { pos.push(...at(i, j, side)); const c = C[[0, 1, 0, 2, 0, 1, 0][clamp(Math.floor((i - 0.01) / per), 0, cells - 1)]] , sh = (0.72 + 0.28 * Math.pow(Math.abs(Math.sin(Math.PI * i / per)), 0.5)) * (side ? 1 : 0.88); col.push(c.r * sh, c.g * sh, c.b * sh); } for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = n + i * (V + 1) + j, b = a + V + 1; idx.push(...(side ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1])); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }); cloth.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .38;'); };      // thin cloth lets daylight through
    const m = new THREE.Mesh(geo, cloth); m.castShadow = true;
    const L = []; for (let i = 0; i <= cells; i++) for (const j of [1, 4, 7]) { const p = at(i * per, j, 0), s = i < cells / 2 ? -1 : 1; L.push(...p, s * 0.17, -4.12, j === 7 ? -0.08 : 0.05); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); canopy.add(m, new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#cfc8b8' }))); canopy.position.set(0, -400, 0); canopy.name = 'parachute'; scene.add(canopy); return m; })();
  let open = 0, spare = 0, bank = 0, pitch = 0, swing = 0, glide = 0, sink = 0, auto = false, drop = 0;
  function openChute() { if (M.mode !== 'fall' && !(!P.grounded && !P.swim && !M.mode)) return false; if (P.y - floor() < T.open) { return false; } M.mode = 'chute'; M.t = 0; M.low = M.block = false; auto = false; open = 0.04; spare = 0; bank = pitch = 0; sink = -P.vy; glide = Math.min(9, Math.hypot(A.vx, A.vz)); stow(true); player.grip?.([1, 1]); audio.whoosh?.(); audio.land?.(0.7); buzz(30); return true; }
  function closeChute() { if (M.mode === 'chute') M.mode = ''; spare = 1; stow(false); player.grip?.(null); }
  /** stepping out of an aircraft: fall free, and the canopy opens by itself if you forget it */
  function bail(vx = 0, vz = 0) { M.mode = 'fall'; M.t = 0; M.low = false; P.grounded = false; P.vy = -1; A.vx = clamp(vx, -30, 30); A.vz = clamp(vz, -30, 30); auto = true; peak = P.y; stow(true); if (P.y - floor() < T.auto + 4) openChute(); }
  moves.movers.fall = (dt, ctl, yaw, w, A) => {
    M.t += dt; const s = moves.mv, alt = P.y - floor(); P.vy = Math.max(-T.terminal, P.vy - (15 - 15 * Math.min(1, (P.vy / T.terminal) ** 2)) * dt); A.vx = ease(A.vx, s.x * T.steer, 0.9, dt); A.vz = ease(A.vz, s.z * T.steer, 0.9, dt); travel(dt, w); P.y += P.vy * dt; P.grounded = false; A.hang = 1;
    if (Math.hypot(A.vx, A.vz) > 1.5) P.h = wrap(P.h + wrap(Math.atan2(A.vx, A.vz) - P.h) * (1 - Math.exp(-2.5 * dt))); A.fpTo = alt > 14 && M.t > 0.7 ? 1.3 - 0.35 * (ctl.moveZ < 0 ? -ctl.moveZ : 0) : 0.15; A.frTo = clamp(-(ctl.moveX || 0) * 0.35, -0.4, 0.4);
    if (auto && alt < T.auto) { openChute(); return; } settle(w, A);
  };
  function travel(dt, w) { const x = P.x + A.vx * dt, z = P.z + A.vz * dt, c = w.resolveCircle(x, z, 0.4); if (c.hit) { const n = A.vx * c.nx + A.vz * c.nz; if (n < 0) { A.vx -= c.nx * n; A.vz -= c.nz * n; } } P.x = c.x; P.z = c.z; P.speed = Math.hypot(A.vx, A.vz); }
  function settle(w, A) {      // the ground, a roof or the sea
    const wet = city.isWater(P.x, P.z) && !(w.heightAt(P.x, P.z) > 1), y = wet ? sea(P.x, P.z) - 1 : w.heightAt(P.x, P.z); A.gy = Math.min(y, P.y); if (P.y > y) return false;
    if (M.mode === 'chute') closeChute(); else stow(false); M.mode = ''; if (wet) { P.grounded = false; return true; } drop = -P.vy; P.y = A.gy = y; P.landed = true; P.grounded = true; A.dipV = clamp(P.vy * 0.4, -4, 0); A.dipK = 90; P.vy = 0; return true;
  }
  moves.movers.chute = (dt, ctl, yaw, w, A) => {
    M.t += dt; open = Math.min(1, open + dt / 0.75); const z = clamp(ctl.moveZ || 0, -1, 1), x = clamp(ctl.moveX || 0, -1, 1), full = smooth(0.2, 1, open), wantG = z > 0 ? T.glide + (T.fastGlide - T.glide) * z : T.glide + (T.glide - T.slowGlide) * z, wantS = z > 0 ? T.sink + (T.fastSink - T.sink) * z : T.sink + (T.sink - T.slowSink) * z;
    glide = ease(glide, wantG * full, 1.1, dt); sink = sink > wantS + 1 ? ease(sink, wantS, 7 * full + 0.5, dt) : ease(sink, wantS, 1.6, dt); const turn = -x * T.turn * full; P.h = wrap(P.h + turn * dt); if (!mobile || Math.abs(x) > 0.2) game.yaw = wrap(game.yaw + turn * dt * 0.9); bank = ease(bank, -x * 0.42 * full, 2.2, dt); pitch = ease(pitch, z * 0.16 - 0.1 * (1 - full), 2, dt); swing += dt;
    A.vx = Math.sin(P.h) * glide; A.vz = Math.cos(P.h) * glide; travel(dt, w); if (P.speed < glide * 0.5) glide *= 0.92; P.vy = -sink; P.y -= sink * dt; P.grounded = false; A.hang = 0; A.fpTo = pitch + Math.sin(swing * 1.3) * 0.035 - 0.05; A.frTo = -bank * 0.8 + Math.sin(swing * 0.9) * 0.03; peak = P.y - floor() < 40 ? Math.min(peak, P.y) : P.y; peak = P.y;
    settle(w, A);
  };
  const FALL_R = [-0.44, 0.2, 0.16, -0.3, -0.2, -1, -0.45, 0.65, 0.6, 0.5, 0, 0.7], FALL_L = mirror(FALL_R), buf = new Array(12);
  const tip = (a, p) => { const c = Math.cos(p), s = Math.sin(p); for (let i = 0; i < 12; i += 3) { buf[i] = a[i]; buf[i + 1] = a[i + 1] * c - a[i + 2] * s; buf[i + 2] = a[i + 1] * s + a[i + 2] * c; } return buf; };
  moves.layers.push((dt, o) => {
    k.fall = ease(k.fall, M.mode === 'fall' ? 1 : 0, 6, dt); k.chute = ease(k.chute, M.mode === 'chute' ? 1 : 0, 6, dt); const f = k.fall * smooth(0.2, 1, A.fp), c = k.chute;
    if (f > 0.003) { const n = Math.sin(performance.now() * 0.011) * 0.05; o.bend('Spine1', 1, 0, 0, -0.28 * f); o.bend('Head', 1, 0, 0, -0.5 * f); o.armTo(0, tip(FALL_L, A.fp), f); o.armTo(1, tip(FALL_R, A.fp), f); for (const [t, l, s] of LEGS) { o.bend(t, 1, 0, 0, (0.25 + n * s) * f); o.bend(t, 0, 1, 0, 0.3 * s * f); o.bend(l, 1, 0, 0, (0.75 - n) * f); } }
    if (c > 0.003) {
      o.bend('Head', 1, 0, 0, 0.12 * c); const pull = clamp(game.pullX || 0, -1, 1);
      for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, down = Math.max(0, pull * -s) * 0.32 + (game.pullZ < 0 ? 0.3 : 0); v1.set(s * 0.3, 2.02 - down, 0.12); canopy.localToWorld(v1.set(s * 0.27, -4.6 + 1.98 - 0.95 - down - 0.05 + 0.0, 0.08)); v2.copy(o.left).multiplyScalar(s * 0.9).addScaledVector(o.fwd, 0.35); v2.y -= 0.5; v3.set(-o.left.x * s * 0.15, 1, -o.left.z * s * 0.15).addScaledVector(o.fwd, 0.15); v4.copy(o.left).multiplyScalar(-s * 0.5).addScaledVector(o.fwd, -0.8); o.hand(i, v1, c, v2, v3, v4); const sw = Math.sin(swing * 1.3 + i) * 0.05; o.bend(LEGS[i][0], 1, 0, 0, (-0.42 + sw) * c); o.bend(LEGS[i][1], 1, 0, 0, (0.55 + sw) * c); }
    }
  });
  const LEGS = [['L_Thigh', 'L_Calf', 1], ['R_Thigh', 'R_Calf', -1]];
  function fly(dt) {      // the cloth itself
    if (M.mode === 'chute') { const e = smooth(0, 1, open), wob = 1 + Math.sin(swing * 9) * 0.012; canopy.position.set(P.x, P.y + 5.55, P.z); canopy.rotation.set(pitch * 0.9 + Math.sin(swing * 1.3) * 0.02, P.h, -bank, 'YXZ'); canopy.scale.set((0.12 + 0.88 * e * e) * wob, 1, 0.35 + 0.65 * e); wing.scale.y = 0.4 + 0.6 * e; }
    else if (spare > 0) { spare = Math.max(0, spare - dt / 1.1); const e = 1 - spare; canopy.position.x += Math.sin(P.h) * dt * 4; canopy.position.z += Math.cos(P.h) * dt * 4; canopy.position.y = Math.max(floor() + 0.15, canopy.position.y - dt * (2 + e * 9)); canopy.rotation.x += dt * 0.7; canopy.scale.set(1 - e * 0.5, 1 - e * 0.94, 1 - e * 0.3); if (!spare) canopy.position.y = -400; }
  }
  const canOpen = () => (M.mode === 'fall' || (!P.grounded && !P.swim && !M.mode && P.vy < -1.5)) && P.y - floor() > T.open && !inside() && !suit.on && moves.foot();
  moves.prompts.unshift(() => (canOpen() ? 'Open parachute' : M.mode === 'chute' ? 'Cut away' : null));
  moves.actors.unshift(() => { if (canOpen()) return openChute(); if (M.mode === 'chute') { if (P.y - floor() > 5) say('Too high to cut away.'); else { closeChute(); P.grounded = false; peak = P.y; } return true; } return false; });
  moves.jumps.push(() => canOpen() && openChute());
  /** main.js calls this the moment the feet touch: true when it hurt */
  function landed() {
    const d = peak - P.y; peak = P.y; api.last = d; if (inside() || P.swim || suit.on || d <= T.safe) return false; const harm = (d - T.safe) * T.perMetre, x = P.x, z = P.z; audio.impact?.(Math.min(1, d / 12)); buzz(60);
    if (d > T.tumble) player.ragdoll(A.vx * 0.6, -1, A.vz * 0.6); combat.hurt(harm, x, z); if (!combat.state.dead) say(d > T.tumble ? 'That was too high. Use the parachute.' : 'Bad landing.', 'bad'); return true;
  }

  /* ---------- under water */
  let air = T.air, rise = false, gasp = 0, bubble = 0, stroke = 0; const dv = new THREE.Vector3();
  g.moves.g.onDive = () => { if (M.mode || !P.swim) return M.mode === 'dive' ? (rise = true) : false; if (sea(P.x, P.z) - city.heightAt(P.x, P.z) < 2) { say('Too shallow to dive.'); return true; } M.mode = 'dive'; M.t = 0; rise = false; A.fp = A.prone * 1.38; A.fr = 0; A.free = 1; P.y += Math.cos(A.fp) - 1; A.prone = 0; dv.set(A.vx, -1.6, A.vz); stow(true); audio.splash?.(); for (let i = 0; i < 6; i++) craft.puff(P.x + R(-0.5, 0.5), -0.3, P.z + R(-0.5, 0.5), 1, 1.4); return true; };
  moves.keysOf.push((c) => { if (c === 'KeyC' && M.mode === 'dive') { rise = !rise; return true; } return false; });
  moves.movers.dive = (dt, ctl, yaw, w, A) => {
    M.t += dt; const top = sea(P.x, P.z), bed = city.heightAt(P.x, P.z), cp = Math.cos(game.pitch), z = clamp(ctl.moveZ || 0, -1, 1), x = clamp(ctl.moveX || 0, -1, 1), V = ctl.sprint ? T.swimFast : T.swim, s = Math.sin(yaw), c = Math.cos(yaw), up = (M.jump0 || rise ? 1 : 0); if (z < -0.1 || Math.abs(x) > 0.5) rise = rise && !(z < -0.1);
    let tx = (s * cp * z - c * x) * V, tz = (c * cp * z + s * x) * V, ty = -Math.sin(game.pitch) * z * V + up * 2.1; if (M.t < 0.7 && !up) ty = Math.min(ty, -1.5); dv.x = ease(dv.x, tx, 2.6, dt); dv.y = ease(dv.y, ty, 2.6, dt); dv.z = ease(dv.z, tz, 2.6, dt);
    const nx = P.x + dv.x * dt, nz = P.z + dv.z * dt, q = w.resolveCircle(nx, nz, 0.4), nb = city.heightAt(q.x, q.z); if (city.isWater(q.x, q.z) && nb < P.y + 0.9) { P.x = q.x; P.z = q.z; } else { dv.x *= 0.3; dv.z *= 0.3; } P.y = Math.max(P.y + dv.y * dt, city.heightAt(P.x, P.z) - 0.5); P.grounded = false; P.vy = 0; P.speed = 0; P.swim = true; A.vx = dv.x; A.vz = dv.z; A.hang = 0; A.gy = P.y - 1; peak = P.y;
    const flat = Math.hypot(dv.x, dv.z), sp = Math.hypot(flat, dv.y); if (flat > 0.25) P.h = wrap(P.h + wrap(Math.atan2(dv.x, dv.z) - P.h) * (1 - Math.exp(-4 * dt))); A.fpTo = sp < 0.35 ? 0.35 : clamp(Math.PI / 2 - Math.atan2(dv.y, Math.max(0.15, flat)), 0.15, 2.7); A.frTo = 0; stroke += dt * (0.5 + sp * 0.42);
    air = Math.max(0, air - dt); if (air < T.low && !gasp) { gasp = 1; say('Low on air. Come up.', 'bad'); } if (air <= 0) { combat.hurt(T.drown * dt); if (combat.state.dead) { M.mode = ''; A.free = 0; } }
    bubble -= dt; if (bubble < 0 && P.y + 1 < top - 0.6) { bubble = R(0.12, 0.5); bubbles(); }
    if (P.y >= top - 1.35 && dv.y > -0.2 && M.t > 0.9) { M.mode = ''; const pr = clamp(A.fp / 1.38, 0, 1) * smooth(0.3, 1.2, flat); P.y = P.y + 1 - Math.cos(1.38 * pr); A.prone = pr; A.free = 0; A.fp = A.fr = 0; P.grounded = true; stow(false); audio.splash?.(); if (air < T.low) audio.grunt?.(4); gasp = 0; rise = false; for (let i = 0; i < 5; i++) craft.puff(P.x + R(-0.4, 0.4), -0.3, P.z + R(-0.4, 0.4), 1, 1.1); }
    if (top < -50) { M.mode = ''; A.free = 0; stow(false); }
  };
  // two arm poses of a breast stroke, from the shoulder of someone standing: reaching, and pulled back
  const REACH_R = [0.08, 0.5, 0.14, -0.6, 0, 0.6, 0.12, 1, 0.1, 0.8, -0.2, 0.5], PULL_R = [-0.36, 0.1, 0.24, -0.6, -0.5, -0.4, -0.3, 0.6, 0.7, 0.4, 0.6, -0.4], BACK_R = [-0.1, -0.48, 0.06, -0.7, 0, -0.6, 0, -1, 0.15, 0.6, 0, 0.8], mix = new Array(12), side = new Array(12);
  moves.layers.push((dt, o) => {
    k.dive = ease(k.dive, M.mode === 'dive' ? 1 : 0, M.mode === 'dive' ? 6 : 12, dt); const e = k.dive; if (e < 0.003) return; const f = stroke - Math.floor(stroke), kick = Math.sin(stroke * 18) * 0.3, a = f < 0.3 ? smooth(0, 0.3, f) : f < 0.62 ? 1 + smooth(0.3, 0.62, f) : 2 * (1 - smooth(0.68, 1, f)), p = a < 1 ? REACH_R : PULL_R, q = a < 1 ? PULL_R : BACK_R, t = a < 1 ? a : a - 1, still = 1 - smooth(0.2, 0.9, Math.hypot(dv.x, dv.y, dv.z));
    for (let i = 0; i < 12; i++) { const m = p[i] + (q[i] - p[i]) * t; mix[i] = m + (PULL_R[i] - m) * still * 0.8; side[i] = i % 3 === 0 ? -mix[i] : mix[i]; } o.bend('Head', 1, 0, 0, -0.55 * e * (1 - still)); o.bend('Spine1', 1, 0, 0, -0.1 * e); o.armTo(1, tip(mix, A.fp), e); o.armTo(0, tip(side, A.fp), e);
    const amp = 0.35 + 0.65 * (1 - still); o.bend('L_Thigh', 1, 0, 0, kick * amp * e); o.bend('R_Thigh', 1, 0, 0, -kick * amp * e); o.bend('L_Calf', 1, 0, 0, (0.22 + Math.max(0, -kick) * 0.9) * amp * e); o.bend('R_Calf', 1, 0, 0, (0.22 + Math.max(0, kick) * 0.9) * amp * e); o.bend('L_Foot', 1, 0, 0, 0.9 * e); o.bend('R_Foot', 1, 0, 0, 0.9 * e);
  });
  // bubbles: a handful of points that rise and vanish at the surface
  const NB = 40, bp = new Float32Array(NB * 3).fill(-500), bg = new THREE.BufferGeometry(), bv = new Float32Array(NB); let nb = 0; bg.setAttribute('position', new THREE.BufferAttribute(bp, 3).setUsage(THREE.DynamicDrawUsage));
  const dot = document.createElement('canvas'); { dot.width = dot.height = 32; const c = dot.getContext('2d'), G = c.createRadialGradient(13, 12, 1, 16, 16, 15); G.addColorStop(0, 'rgba(255,255,255,.95)'); G.addColorStop(0.35, 'rgba(220,245,250,.28)'); G.addColorStop(0.85, 'rgba(230,250,255,.6)'); G.addColorStop(1, 'rgba(230,250,255,0)'); c.fillStyle = G; c.fillRect(0, 0, 32, 32); }
  const beads = new THREE.Points(bg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), size: 0.075, transparent: true, depthWrite: false })); beads.frustumCulled = false; beads.name = 'bubbles'; beads.userData.idle = () => { for (let i = 1; i < bp.length; i += 3) if (bp[i] > -400) return false; return true; }; scene.add(beads);
  function bubbles() { player.joints.Bip01_Head.getWorldPosition(v1); for (let i = 0; i < 4; i++) { const q = nb = (nb + 1) % NB; bp[q * 3] = v1.x + R(-0.08, 0.08); bp[q * 3 + 1] = v1.y + R(0, 0.15); bp[q * 3 + 2] = v1.z + R(-0.08, 0.08); bv[q] = R(0.5, 1); } }
  function float(dt) { let any = false; for (let i = 0; i < NB; i++) { if (bp[i * 3 + 1] < -400) continue; any = true; bp[i * 3 + 1] += bv[i] * dt; bp[i * 3] += Math.sin(performance.now() * 0.006 + i) * dt * 0.15; if (bp[i * 3 + 1] > -0.15) bp[i * 3 + 1] = -500; } if (any) bg.attributes.position.needsUpdate = true; }

  // the surface seen from below: a bright moving ceiling, only there while your eye is under it
  const roofCv = document.createElement('canvas'); { roofCv.width = roofCv.height = 256; const c = roofCv.getContext('2d'); c.fillStyle = '#3d9aa6'; c.fillRect(0, 0, 256, 256); c.lineCap = 'round'; for (let n = 0; n < 150; n++) { const x = R(0, 256), y = R(0, 256), a = R(-0.5, 0.5), l = R(8, 34), w = R(1.5, 6); c.strokeStyle = `rgba(${n % 3 ? '205,245,240' : '20,92,112'},${R(0.12, 0.4)})`; c.lineWidth = w; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { c.beginPath(); c.moveTo(x + ox - l * Math.cos(a), y + oy - l * Math.sin(a)); c.quadraticCurveTo(x + ox, y + oy + 7, x + ox + l * Math.cos(a), y + oy + l * Math.sin(a)); c.stroke(); } } }
  const roofMap = new THREE.CanvasTexture(roofCv); roofMap.colorSpace = THREE.SRGBColorSpace; roofMap.wrapS = roofMap.wrapT = THREE.RepeatWrapping; roofMap.repeat.set(70, 70); const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: roofMap })); ceiling.visible = false; ceiling.name = 'surface from below'; scene.add(ceiling); const murk = new THREE.Color('#4f9aa3');
  // something down there worth the breath: strongboxes lost off the boats
  const boxes = []; { const spots = []; for (let r = 0; r < 400 && spots.length < 8; r++) { const x = -230 + (r * 97.3) % 460, z = 232 + (r * 41.7) % 130, y = city.heightAt(x, z); if (city.isWater(x, z) && y < -3.2 && y > -12 && !city.resolveCircle(x, z, 1.4).hit && !(city.roofAt(x, z) > 1) && spots.every((s) => Math.hypot(s[0] - x, s[2] - z) > 42)) spots.push([x, y, z]); }
    const G = mergeGeometries([new THREE.BoxGeometry(0.62, 0.34, 0.42).translate(0, 0.17, 0), new THREE.CylinderGeometry(0.21, 0.21, 0.62, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.34, 0)].map((q) => q.toNonIndexed())), mat = new THREE.MeshStandardMaterial({ color: '#c79a3c', roughness: 0.4, metalness: 0.6, emissive: '#7a5210', emissiveIntensity: 0.9 });
    for (const [x, y, z] of spots) { const m = new THREE.Mesh(G, mat); m.position.set(x, y - 0.05, z); m.rotation.set(R(-0.15, 0.15), R(0, 6), R(-0.15, 0.15)); scene.add(m); boxes.push(m); } }

  /* ---------- the air bar, the tint, the buttons */
  const bar = document.createElement('div'); bar.className = 'bar'; bar.id = 'air'; bar.append(document.createElement('i')); document.getElementById('body')?.append(bar); const tint = document.createElement('div'); tint.id = 'deep';
  { const css = document.createElement('style'); css.textContent = '#air{display:none}#air.on{display:block}#air i{background:#7fd0e8}#air.low i{background:var(--accent)}#deep{position:fixed;inset:0;pointer-events:none;display:none;mix-blend-mode:multiply;background:radial-gradient(ellipse at 50% 30%,#c4eeec,#6fc0c6 55%,#3d8398)}#deep.on{display:block}'; document.head.append(css); const view = document.getElementById('view'); view ? view.after(tint) : document.body.append(tint); }
  let barOn = false, barLow = false, wetEye = false;
  moves.button({ id: 'dive', key: 'C', label: () => (M.mode === 'dive' ? 'Come up' : 'Dive'), show: () => M.mode === 'dive' || (P.swim && !M.mode && sea(P.x, P.z) - city.heightAt(P.x, P.z) > 2), lit: () => rise && M.mode === 'dive', down: () => moves.key('KeyC') });
  moves.button({ id: 'chute', key: 'Space', label: 'Parachute', show: canOpen, down: () => openChute() });
  moves.g.posed = () => Math.max(k.ladder, k.dive, k.fall, k.chute);
  moves.g.onReset = (m) => { if (m === 'ladder') letGo(); if (m === 'chute') { closeChute(); M.mode = ''; } if (m === 'dive' || m === 'fall') stow(false); if (m) { A.free = 0; A.fp = A.fr = A.hang = 0; } };

  const api = { ladders, boxes, k, openChute, closeChute, bail, landed, last: 0, get peak() { return peak; }, get air() { return air; }, set air(v) { air = v; }, canopy, T, nearLadder, get open() { return M.mode === 'chute'; },
    /** before the body moves */
    before(dt, I) {
      game.pullX = I.moveX; game.pullZ = I.moveZ; if (P.grounded || P.swim || suit.on) peak = P.y; else peak = Math.max(peak, P.y);
      if (moves.free() && !P.grounded && !P.swim && P.vy < -6 && !inside() && P.y - floor() > T.fallFrom) { M.mode = 'fall'; M.t = 0; M.low = false; auto = false; stow(true); }
      if (M.mode === 'fall' || M.mode === 'chute' || M.mode === 'dive') { A.free = 1; A.fp = ease(A.fp, A.fpTo || 0, M.mode === 'dive' ? 3.5 : 3, dt); A.fr = ease(A.fr, A.frTo || 0, 3, dt); } else if (A.free) { A.fp = ease(A.fp, 0, 14, dt); A.fr = ease(A.fr, 0, 14, dt); if (Math.abs(A.fp) + Math.abs(A.fr) < 0.01) { A.free = 0; A.fp = A.fr = 0; } }
      if (M.mode !== 'dive') { air = Math.min(T.air, air + dt * 9); if (air > T.low) gasp = 0; }
    },
    update(dt) {
      fly(dt); float(dt); const show = air < T.air - 0.05; if (show !== barOn) { barOn = show; bar.classList.toggle('on', show); } if (show) bar.firstChild.style.transform = `scaleX(${(air / T.air).toFixed(3)})`; const lo = air < T.low; if (lo !== barLow) { barLow = lo; bar.classList.toggle('low', lo); }
      if (M.mode === 'dive') for (const b of boxes) if (b.visible && (b.position.x - P.x) ** 2 + (b.position.z - P.z) ** 2 + (b.position.y - P.y - 0.8) ** 2 < 2.6) { b.visible = false; cash(250); }
    },
    /** after the weather has set the fog: how far you see below the surface */
    after(cam) { const wet = cam.y < -0.15 && !inside() && !suit.on && game.mode === 'foot' && city.isWater(cam.x, cam.z); if (wet !== wetEye) { wetEye = wet; tint.classList.toggle('on', wet); ceiling.visible = wet; } if (!wet) return; if (scene.fog) { scene.fog.far = Math.min(scene.fog.far, T.fog); scene.fog.color.lerp(murk, 0.85); } ceiling.position.set(cam.x, Math.max(-0.12, cam.y + 0.3), cam.z); const t = performance.now() * 0.00002; roofMap.offset.set((cam.x / 10 + t * 3) % 1, (cam.z / -10 + t * 2) % 1); },
    eye(t) { t.y -= 0.35 * k.dive + 0.3 * k.fall; },
  };
  return api;
}
