// WAR - the whole army at five stars: gunships, jets, tanks and patrol boats beside the trucks of soldiers (army.js), and the rule that
// anything in the air or on the water can be shot: it smokes, then falls or sinks. Machines are the ones from craft.js in army paint.
// Fair on purpose: every heavy weapon shows itself before it lands, and a roof over your head hides you from the air.
import * as THREE from 'three';

const T = {
  gunships: 2, gunshipsPhone: 1, first: 7, again: 38, orbit: 46, high: 24, cruise: 44, see: 120, burst: 1.3, pause: 2.3, bullet: 4, rockets: 11, rocketFly: 1.1,
  jetFirst: 16, jetEvery: 26, jetSpeed: 118, bombs: 4, tanks: 2, tanksPhone: 1, tankFirst: 10, tankAgain: 45, tankSee: 85, shell: 5.2,
  boats: 2, boatFirst: 5, boatAgain: 30, boatSpeed: 19,
  hp: { heli: 260, fighter: 150, bizjet: 200, prop: 90, balloon: 60, quad: 60, drone: 12, speedboat: 130, jetski: 60, raceboat: 150, patrol: 380, yacht: 620, ship: 1500 }, back: 40,
};
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, R = (a, b) => a + Math.random() * (b - a), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createWar({ scene, city, craft, combat, police, blast, life, audio = null, camera = null, say = () => {}, mobile = false, ruin = () => null, cannon = () => null }) {
  const all = [], units = [], falling = [], shells = [], me = { x: 0, y: 0, z: 0, vx: 0, vz: 0, mode: 'foot', wet: false, inside: false }, a = new THREE.Vector3(), b = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ'), spare = {}, olive = {};
  let level = 0, hot = 0, clock = 0, gunT = 0, jetT = 0, tankT = 0, boatT = 0, sees = false, told = {}, hitT = 0, busy = false;

  /* ---------- anything that can be shot down or sunk */
  const wide = (c) => c.S.kind === 'boat' ? c.S.W * .62 : c.S.float ? 7.4 : c.type === 'fighter' || c.type === 'bizjet' ? 2.5 : Math.max(.45, 2.1 * (c.S.size ?? 1)), long = (c) => (c.S.kind === 'boat' ? c.S.L : c.S.float ? 0 : (c.S.nose || 2) * 1.8);
  const lift = (c) => (c.S.kind === 'boat' ? c.S.W * .3 : c.S.float ? 14 : c.type === 'drone' ? .15 : 1.5 * (c.S.size ?? 1));
  const things = new Map();
  function thing(c, foe = false) { let q = things.get(c); if (!q) { const hp = T.hp[c.type] ?? 200; things.set(c, q = { c, foe, name: c.S.name, hp, max: hp, r: wide(c), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, smoke: 0, down: false, hurt: null }); } q.foe = foe; return q; }
  function refresh() {
    all.length = 0; for (const c of craft.list) if (!(c.gone > 0) && c !== craft.active && Math.abs(c.state.x - me.x) < 260 && Math.abs(c.state.z - me.z) < 260) all.push(thing(c));
    for (const q of units) if (!q.down) all.push(q); const A = police.air; if (A?.state === 'hunt') { const q = spare.air ||= { name: 'Police helicopter', foe: true, r: 2.3, hp: 1, max: 1, air: true }; q.hp = A.hp; q.x = A.x; q.y = A.y + 1.4; q.z = A.z; q.len = 4; q.h = A.h || 0; all.push(q); }
    for (const q of all) if (q.c) { const s = q.c.state; q.x = s.x; q.y = s.y + lift(q.c); q.z = s.z; q.h = s.h; q.len = long(q.c); if (q.c.v && !q.unit) { q.vx = q.c.v.x; q.vy = q.c.v.y; q.vz = q.c.v.z; } }
    return all;
  }
  // machines by the box round their real shape, a little generous; the police helicopter by a row of balls
  const inv = new THREE.Matrix4(), local = new THREE.Ray(), at3 = new THREE.Vector3();
  function box3(q, o, d) {
    const O = q.c.object3D; O.updateMatrixWorld(); inv.copy(O.matrixWorld).invert(); if (!q.c.shape) { const S = q.c.shape = new THREE.Box3(), t = new THREE.Box3(), m = new THREE.Matrix4(); O.traverseVisible((k) => { if (!k.isMesh || !k.geometry || k.material?.blending === THREE.AdditiveBlending) return; k.geometry.boundingBox || k.geometry.computeBoundingBox(); S.union(t.copy(k.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, k.matrixWorld))); }); S.expandByScalar(q.unit ? .5 : .12); }
    local.origin.copy(o).applyMatrix4(inv); local.direction.copy(d).transformDirection(inv); return q.c.shape.containsPoint(local.origin) ? 0 : local.intersectBox(q.c.shape, at3) ? at3.distanceTo(local.origin) : 1e9;
  }
  function ray(o, d, max) {
    let best = max, hit = null; for (const q of all) { if (q.down) continue; if (q.c) { const t = box3(q, o, d); if (t < best) { best = t; hit = q; } continue; } const n = q.len > q.r * 2 ? Math.min(7, Math.ceil(q.len / q.r / 1.6)) : 1, s = Math.sin(q.h || 0), k = Math.cos(q.h || 0);
      for (let i = 0; i < n; i++) { const w = n > 1 ? (i / (n - 1) - .5) * (q.len - q.r) : 0, x = q.x + s * w - o.x, y = q.y - o.y, z = q.z + k * w - o.z, t = x * d.x + y * d.y + z * d.z, m = x * x + y * y + z * z - t * t; if (t < 0 || m > q.r * q.r) continue; const at = Math.max(0, t - Math.sqrt(q.r * q.r - m)); if (at < best) { best = at; hit = q; } } }
    return hit ? { t: best, thing: hit } : null;
  }
  function hurt(q, n, dir = null) {
    if (!q || q.down) return false; if (n >= 60 && (q.air || q.c?.type === 'heli' || q.c?.type === 'fighter')) n *= 3;      // a missile or a blast that reaches an aircraft ends it; bullets have to work for it
    if (q.air) { police.air.hurt(n); return police.air.state !== 'hunt'; }
    q.hp -= n; if (q.c && !q.foe && n > 5) police.crime?.('shot', me.x, me.z); if (q.hp > 0) return false; kill(q, dir); return true;
  }
  function kill(q, dir) {
    q.down = true; const c = q.c, s = c.state, boat = c.S.kind === 'boat', up = s.y - floor(s.x, s.z); c.gone = 1e6; c.object3D.visible = true; q.t = 0; q.spin = R(1.2, 2.6) * (Math.random() < .5 ? -1 : 1); q.vx = (q.vx || 0) + (dir?.x || 0) * 3; q.vz = (q.vz || 0) + (dir?.z || 0) * 3; q.vy = q.vy || 0;
    say(q.foe ? { heli: 'Gunship down.', fighter: 'Jet down.', patrol: 'Patrol boat sunk.' }[c.type] || 'Got it.' : `${c.S.name}: destroyed.`, 'good'); if (q.foe) combat.onHitMarker(true); if (!boat && up < 2.5 || boat) blast.explode(s.x, s.z, { y: s.y + 1 }); if (!boat && up < 2.5) end(q); else { if (!boat) audio?.explosion?.(Math.hypot(s.x - me.x, s.z - me.z)); falling.push(q); }
  }
  const floor = (x, z) => (city.isWater(x, z) ? city.waveAt(x, z) : Math.max(city.heightAt(x, z), city.roofAt(x, z) > 2.5 ? city.roofAt(x, z) : -99));
  function end(q) { const c = q.c; c.object3D.visible = false; const i = falling.indexOf(q); if (i >= 0) falling.splice(i, 1); if (q.unit) { const j = units.indexOf(q); if (j >= 0) units.splice(j, 1); give(c); } else { c.gone = T.back; } things.delete(c); }
  function fall(q, dt) {
    const c = q.c, s = c.state; q.t += dt; q.smoke += dt; const boat = c.S.kind === 'boat';
    if (boat) { const w = city.waveAt(s.x, s.z), k = Math.min(1, q.t / (c.S.L > 20 ? 14 : 6)); s.y = w - k * k * (c.S.L * .22 + 2.5); c.object3D.position.set(s.x, s.y, s.z); c.object3D.quaternion.setFromEuler(e.set(-k * .55, s.h, k * .3 * Math.sign(q.spin))); if (q.smoke > .12) { q.smoke = 0; const p = R(-.4, .4) * c.S.L; craft.puff(s.x + Math.sin(s.h) * p, w + .4, s.z + Math.cos(s.h) * p, Math.random() < .5 ? .1 : .95, 3); } if (k >= 1) end(q); return; }
    q.vy -= (c.S.float ? 2.2 : 8.5) * dt; q.vx *= Math.exp(-.15 * dt); q.vz *= Math.exp(-.15 * dt); s.x += q.vx * dt; s.y += q.vy * dt; s.z += q.vz * dt; s.h += q.spin * dt; c.object3D.position.set(s.x, s.y, s.z); c.object3D.quaternion.setFromEuler(e.set(Math.min(.9, q.t * .4), s.h, Math.sin(q.t * 2.1) * .5));
    if (q.smoke > .05) { q.smoke = 0; blast.puff(s.x, s.y + 1.5, s.z, { life: 1.6, vy: 1, s0: .8, s1: 2.6, heat: 0 }); blast.puff(s.x, s.y + 1.2, s.z, { life: .35, vy: .6, s0: .7, s1: 1.2, heat: 1 }); }
    if (s.y <= floor(s.x, s.z) + .4 || q.t > 20) { if (city.isWater(s.x, s.z)) for (let i = 0; i < 24; i++) craft.puff(s.x, .2, s.z, 1, 10); else ruin()?.hit?.({ x: s.x, y: s.y + 1, z: s.z, kind: 'blast', power: 2.2 }); blast.explode(s.x, s.z, { y: Math.max(0, s.y) + .5 }); end(q); }
  }
  // explosions reach machines too
  const burst = blast.explode; blast.explode = (x, z, o = {}) => { const y = o.y ?? o.at ?? city.heightAt(x, z), own = busy; if (!own) { busy = true; refresh(); for (const q of [...all]) { if (q.down) continue; const s = Math.sin(q.h || 0), k = Math.cos(q.h || 0), w = clamp((x - q.x) * s + (z - q.z) * k, -(q.len || 0) / 2, (q.len || 0) / 2), d = Math.hypot(x - q.x - s * w, y - q.y, z - q.z - k * w) - q.r; if (d < 6) hurt(q, 130 * (1 - Math.max(0, d) / 7)); } busy = false; } return burst(x, z, o); };

  /* ---------- the units */
  function paint(o) { o.traverse((m) => { if (m.isMesh && m.name === 'paint') { m.material = olive[m.material.uuid] ||= new THREE.MeshStandardMaterial({ color: '#4b523c', roughness: .72, metalness: .15 }); } }); }
  function take(type) { const pool = spare[type] ||= []; let c = pool.pop(); if (!c) { c = craft.add(type, 0, -4000, 0); craft.list.splice(craft.list.indexOf(c), 1); if (type !== 'fighter') paint(c.object3D); } c.gone = 0; c.object3D.visible = true; for (const k of c.cones) k.visible = type === 'fighter'; for (const [r] of c.spin) r.userData.disc.visible = true; return c; }
  function give(c) { c.object3D.visible = false; (spare[c.type] ||= []).push(c); }
  function enlist(type, x, y, z, h) { const c = take(type); Object.assign(c.state, { x, y, z, h }); const q = thing(c, true); Object.assign(q, { unit: true, x, y, z, h, vx: 0, vy: 0, vz: 0, t: 0, fire: R(1, 2.5), rounds: 0, rocket: R(4, 8), turn: R(0, 6.28), see: 0, lookT: 0, leave: false }); units.push(q); return q; }
  function dismiss(q) { const i = units.indexOf(q); if (i >= 0) units.splice(i, 1); things.delete(q.c); give(q.c); }
  /** nothing solid between two points */
  function clear(x0, y0, z0, x1, y1, z1) { const L = Math.hypot(x1 - x0, z1 - z0), n = clamp(Math.ceil(L / 5), 4, 24); for (let i = 1; i < n; i++) { const k = i / n; if (city.roofAt(lerp(x0, x1, k), lerp(z0, z1, k)) > lerp(y0, y1, k) + .2) return false; } return !me.inside && city.roofAt(x1, z1) < y1 + .5; }
  function trace(x, y, z, tx, ty, tz) { a.set(x, y, z); b.set(tx, ty, tz); combat.trace?.(a, b); }
  function gun(q, dt, x, y, z, far) {
    q.fire -= dt; if (q.fire <= 0 && q.see > .5 && far < T.see) { q.rounds = Math.round(T.burst / .085); q.fire = T.pause + T.burst + R(0, 1.2); }
    if (q.rounds <= 0 || (q.due = (q.due || 0) - dt) > 0) return; q.due = .085; q.rounds--; const v = Math.hypot(me.vx, me.vz), miss = clamp(.7 + v * .13 + far * .018, .7, 6), ox = R(-miss, miss), oz = R(-miss, miss), gy = floor(me.x + ox, me.z + oz);
    trace(x, y, z, me.x + ox, Math.max(gy, me.y + .9 + R(-.6, .6)), me.z + oz); if (q.rounds % 3 === 0) audio?.shot?.('rifle', far * .7); if (Math.hypot(ox, oz) < .85 && clock > hitT) { hitT = clock + .22; combat.hurt(T.bullet * (me.mode === 'foot' ? 1 : .55), x, z); } else if (q.rounds % 4 === 0) blast.puff(me.x + ox, gy + .1, me.z + oz, { life: .4, vy: 1.4, s0: .2, s1: .7, heat: 0 });
  }
  function send(x, y, z, tx, tz, fly, own = null) { shells.push({ x, y, z, x0: x, y0: y, z0: z, tx, ty: floor(tx, tz) + .3, tz, t: 0, fly, own, due: 0 }); }

  function gunship(q, dt) {
    const c = q.c, s = c.state; q.turn += dt * .3; const L = police.lastSeen, X = sees ? me.x : L.x, Z = sees ? me.z : L.z; let tx = X + Math.sin(q.turn) * T.orbit, tz = Z + Math.cos(q.turn) * T.orbit, ty = Math.max(T.high, city.roofAt(s.x + q.vx, s.z + q.vz) + 11, city.roofAt(tx, tz) + 11, city.roofAt(s.x, s.z) + 11, me.y + 12);
    if (q.leave) { tx = s.x + (s.x - me.x || 1) * 4; tz = s.z + (s.z - me.z || 1) * 4; ty = 90; if (Math.hypot(s.x - me.x, s.z - me.z) > 330) return dismiss(q); }
    const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz) || 1, v = Math.min(T.cruise, d * .8), A = 15 * dt; q.vx += clamp(dx / d * v - q.vx, -A, A); q.vz += clamp(dz / d * v - q.vz, -A, A); q.vy = clamp((ty - s.y) * 1.2, -8, 13); s.x += q.vx * dt; s.z += q.vz * dt; s.y += q.vy * dt;
    const far = Math.hypot(me.x - s.x, me.z - s.z), face = far > 150 || q.leave ? Math.atan2(q.vx, q.vz) : Math.atan2(X - s.x, Z - s.z), o = wrap(face - s.h); s.h += o * Math.min(1, dt * 2); const sn = Math.sin(s.h), k = Math.cos(s.h);
    c.object3D.position.set(s.x, s.y, s.z); c.object3D.quaternion.setFromEuler(e.set(clamp((q.vx * sn + q.vz * k) * .012 + .08, -.3, .35), s.h, clamp(-o * .4 - (q.vx * k - q.vz * sn) * .012, -.4, .4))); for (const [r, ax, w] of c.spin) r.rotation[ax] += dt * 34 * w;
    q.lookT -= dt; if (q.lookT <= 0) { q.lookT = .2; q.can = far < T.see && clear(s.x, s.y + .5, s.z, me.x, me.y + 1.4, me.z); } q.see = q.can ? Math.min(1.5, q.see + dt) : Math.max(0, q.see - dt * 2); if (q.leave) return;
    const nx = s.x + sn * 2.6, nz = s.z + k * 2.6; gun(q, dt, nx, s.y + .5, nz, far); q.rocket -= dt; if (q.rocket <= 0 && q.see > .8) { q.rocket = T.rockets + R(0, 5); for (const w of [-1, 1]) send(s.x + k * w * 1.6, s.y + .6, s.z - sn * w * 1.6, me.x + me.vx * T.rocketFly * .8 + R(-7, 7), me.z + me.vz * T.rocketFly * .8 + R(-7, 7), T.rocketFly + (w + 1) * .15, q); audio?.explosion?.(75); }
    if (q.hp < q.max * .5 && (q.smoke += dt) > .09) { q.smoke = 0; craft.puff(s.x, s.y + 1.8, s.z, .1, 1.6); }
  }
  // a pass: in a straight line over you, a row of bombs across your path, then out over the sea
  function jet(q, dt) {
    const c = q.c, s = c.state; q.t += dt; s.x += q.vx * dt; s.z += q.vz * dt; const ty = Math.max(48, city.roofAt(s.x + q.vx * .6, s.z + q.vz * .6) + 18, city.roofAt(s.x, s.z) + 14) + (q.t > q.over + 1 ? (q.t - q.over - 1) * 24 : 0); q.vy = clamp((ty - s.y) * 1.6, -26, 60); s.y += q.vy * dt; c.object3D.position.set(s.x, s.y, s.z); c.object3D.quaternion.setFromEuler(e.set(-Math.atan2(q.vy, T.jetSpeed), s.h, q.t > q.over ? Math.min(.9, (q.t - q.over) * .6) : 0)); for (const f of c.cones) f.scale.set(1, 1, 3.4 * R(.85, 1.15));
    if (!q.dropped && q.t > q.over - 1.25) { q.dropped = true; if (!me.inside) { const n = T.bombs, sn = Math.sin(s.h), k = Math.cos(s.h), side = R(5.5, 9) * (Math.random() < .5 ? -1 : 1), px = me.x + me.vx * 1.2, pz = me.z + me.vz * 1.2; for (let i = 0; i < n; i++) { const w = (i - (n - 1) / 2) * 11; send(s.x, s.y, s.z, px + sn * w + k * side, pz + k * w - sn * side, 1.15 + i * .13, q); } } }
    if (!q.roar && Math.hypot(s.x - me.x, s.z - me.z) < 170) { q.roar = true; audio?.explosion?.(95); } if (q.t > q.over + 5) dismiss(q);
  }
  function patrol(q, dt) {
    const c = q.c, s = c.state, far = Math.hypot(me.x - s.x, me.z - s.z); let h = q.leave ? s.h : Math.atan2(me.x - s.x, me.z - s.z); q.t += dt;
    // behind a pier and getting nowhere: turn away, find open water, come again from there
    q.markT = (q.markT || 0) + dt; if (q.markT > 3) { if (q.mx !== undefined && Math.hypot(s.x - q.mx, s.z - q.mz) < 4 && far > 40 && !q.leave && !(q.away > 0)) { q.away = 5 + Math.random() * 4; q.ah = h + Math.PI + (Math.random() < .5 ? -1 : 1) * (.5 + Math.random() * .7); q.way = 0; } q.markT = 0; q.mx = s.x; q.mz = s.z; } if (q.away > 0) { q.away -= dt; h = q.ah; }
    let o = wrap(h - s.h), want = q.leave ? T.boatSpeed : far > 24 ? T.boatSpeed : 4; const probe = (d) => { const w = s.h + d; for (const r of [10, 20, 32]) if (!city.isWater(s.x + Math.sin(w) * r, s.z + Math.cos(w) * r) || city.heightAt(s.x + Math.sin(w) * r, s.z + Math.cos(w) * r) > -1) return false; return true; };
    if (!probe(0)) { q.way ||= probe(.7) || probe(1.4) ? 1 : -1; o = q.way * 1; want = far < 30 ? 2 : 6; } else if (Math.abs(o) < .5) q.way = 0; s.h += clamp(o, -1, 1) * dt * .9; q.v = (q.v || 0) + clamp(want - (q.v || 0), -7 * dt, 5 * dt); const sn = Math.sin(s.h), k = Math.cos(s.h), nx = s.x + sn * q.v * dt, nz = s.z + k * q.v * dt; if (city.isWater(nx + sn * 6, nz + k * 6) && city.heightAt(nx + sn * 6, nz + k * 6) < -.8) { s.x = nx; s.z = nz; } else q.v = -4; q.vx = sn * q.v; q.vz = k * q.v;
    const w = city.waveAt(s.x, s.z), f = city.waveAt(s.x + sn * 4, s.z + k * 4), r = city.waveAt(s.x - sn * 4, s.z - k * 4); s.y += (w - s.y) * Math.min(1, dt * 4); c.object3D.position.set(s.x, s.y, s.z); c.object3D.quaternion.setFromEuler(e.set(-Math.atan2(f - r, 8) - q.v * .004, s.h, clamp(o, -1, 1) * -.08)); if (q.v > 4 && Math.random() < dt * 40) craft.puff(s.x - sn * 5.5 + R(-1, 1), -.3, s.z - k * 5.5 + R(-1, 1), 1, 2.4);
    q.lookT -= dt; if (q.lookT <= 0) { q.lookT = .25; q.can = far < 95 && clear(s.x, s.y + 3, s.z, me.x, me.y + 1.2, me.z); } q.see = q.can ? Math.min(1.5, q.see + dt) : Math.max(0, q.see - dt * 2); if (q.leave) { q.gone = (q.gone || 0) + dt; if (far > 190 || q.gone > 22 && far > 45 || q.gone > 50) dismiss(q); return; } q.gone = 0; gun(q, dt, s.x + sn * 4, s.y + 2.6, s.z + k * 4, far); if (far > 260) dismiss(q);
  }
  // tanks are cars of the street: life.js drives them, this only gives them somewhere to go and a gun
  const tanks = []; function endTank(t) { const i = combat.extraCars.indexOf(t.k); if (i >= 0) combat.extraCars.splice(i, 1); t.k.remove?.(); tanks.splice(tanks.indexOf(t), 1); }
  function tank(t, dt) {
    const k = t.k, far = Math.hypot(k.x - me.x, k.z - me.z); if (k.alive === false || k.wrecked) { const i = combat.extraCars.indexOf(k); if (i >= 0) combat.extraCars.splice(i, 1); tanks.splice(tanks.indexOf(t), 1); tankT = T.tankAgain; return; } if (far > 200 || level < 5 && far > 70) return endTank(t); if (level < 5) return k.drive?.(k.x, k.z, 0);
    t.lookT -= dt; if (t.lookT <= 0) { t.lookT = .3; t.can = far < T.tankSee && clear(k.x, 2.6, k.z, me.x, me.y + 1.3, me.z); } const L = police.lastSeen; if (t.can && far < 45) k.drive?.(k.x, k.z, 0); else k.drive?.(L.x, L.z, 11);
    // the shell goes where the barrel points, so each shot is aimed beside you by as much as you are moving
    const gun = cannon(); t.fire -= t.can ? dt : dt * .3; if (!t.can || !gun) { if (t.aiming) { t.aiming = false; k.rest?.(); } return; }
    if (!t.aiming || t.fire > .8) { const m = 2.2 + far * .04 + Math.hypot(me.vx, me.vz) * .2; t.aiming = true; if ((t.shift = (t.shift || 0) - dt) <= 0) { t.shift = 1.2; t.ox = R(-m, m); t.oz = R(-m, m); } }
    k.aim?.(me.x + me.vx * .4 + t.ox, me.y + .8, me.z + me.vz * .4 + t.oz); if (t.fire <= 0 && k.aimed) { t.fire = T.shell + R(0, 2); gun.fireFrom(k); }
  }

  /* ---------- your own guns: anything you fly or sail has some; army machines also carry homing missiles */
  const mine = [], fwd = new THREE.Vector3(), from = new THREE.Vector3(), aim = new THREE.Vector3(), marks = []; let gunDue = 0, side = 1, lock = null, lockT = 0, missileT = 0, box = null;
  function marksAround() { marks.length = 0; for (const q of all) if (q.foe && !q.down) marks.push(q); for (const k of combat.extraCars) if (k.alive !== false) { const q = k.mark ||= { r: 1.6, foe: true, car: k }; q.x = k.x; q.y = city.heightAt(k.x, k.z) + 1; q.z = k.z; marks.push(q); } for (const p of combat.actors) if (p.active && p.alive && !p.w.down && p.kind !== 'crew' && !(p.kind === 'army' && p.calm)) { const q = p.mark ||= { r: .5, foe: true, man: p }; q.x = p.x; q.y = p.y + 1; q.z = p.z; marks.push(q); } return marks; }
  function mounted(dt, c) {
    const s = c.state, boat = c.S.kind === 'boat', reach = c.S.army ? 260 : 170, cone = boat ? .75 : c.S.kind === 'plane' ? .2 : .42; fwd.set(0, 0, 1).applyQuaternion(c.object3D.quaternion); if (boat && camera) { camera.getWorldDirection(a); fwd.set(a.x, Math.max(-.08, a.y + .1), a.z).normalize(); }
    from.set(s.x, s.y + (boat ? c.S.W * .55 + .6 : lift(c) * .5), s.z).addScaledVector(fwd, boat ? 1.5 : Math.min(5, long(c) / 2 + .6)); let best = null, bd = cone; for (const q of marksAround()) { aim.set(q.x - from.x, q.y - from.y, q.z - from.z); const d = aim.length(); if (d > reach || d < 3) continue; const w = Math.acos(clamp(aim.dot(fwd) / d, -1, 1)); const k = q === lock ? w * .5 : w; if (k < bd) { bd = k; best = q; } }
    lockT = best && best === lock ? lockT + dt : 0; lock = best; gunDue -= dt; missileT -= dt; if (!war.trigger) return;
    if (gunDue <= 0) { gunDue = .075; side = -side; const w = boat ? .25 : Math.min(2.2, wide(c) * .7), sn = Math.sin(s.h), k = Math.cos(s.h); from.x += k * w * side; from.z -= sn * w * side; aim.copy(fwd); if (lock) { const d = Math.hypot(lock.x - from.x, lock.y - from.y, lock.z - from.z); aim.set(lock.x + (lock.vx || 0) * d / 900 - from.x, lock.y - from.y, lock.z + (lock.vz || 0) * d / 900 - from.z).normalize(); } const m = .006; aim.x += R(-m, m); aim.y += R(-m, m); aim.z += R(-m, m); combat.trace?.(from, from); combat.round(from, aim, reach, c.S.army ? 26 : 15); if (side > 0) audio?.shot?.('rifle', 6); }
    if (c.S.army || c.type === 'patrol') if (lock && !lock.man && lockT > .7 && missileT <= 0) { missileT = 2.2; mine.push({ x: s.x, y: s.y + .4, z: s.z, vx: fwd.x * 60 + (c.v?.x || 0), vy: fwd.y * 60, vz: fwd.z * 60 + (c.v?.z || 0), q: lock, t: 0, due: 0 }); audio?.explosion?.(70); say('Missile away.', 'good'); }
  }
  function flyMine(dt) { for (let i = mine.length - 1; i >= 0; i--) { const m = mine[i], q = m.q, v = Math.min(230, 90 + m.t * 160); m.t += dt; a.set(m.vx, m.vy, m.vz).normalize(); b.set(q.x - m.x, q.y - m.y, q.z - m.z); const d = b.length(); b.divideScalar(d || 1); if (!q.down) a.lerp(b, Math.min(1, dt * (3 + m.t * 6))).normalize(); m.vx = a.x * v; m.vy = a.y * v; m.vz = a.z * v; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    if ((m.due -= dt) <= 0) { m.due = .02; blast.puff(m.x, m.y, m.z, { life: .8, vy: .1, s0: .3, s1: 1.1, heat: 0 }); blast.puff(m.x, m.y, m.z, { life: .12, vy: 0, s0: .4, s1: .5, heat: 1.6 }); } if (d < v * dt + 2.5 || m.t > 6 || m.y < floor(m.x, m.z)) { mine.splice(i, 1); if (d < 12 && !q.car) hurt(q, 170, a); if (d < 12 && q.car) combat.onCarHit(q.car, 170); blast.explode(m.x, m.z, { y: Math.max(.5, m.y) }); } } }
  function showLock(on) { if (!on || !lock || !camera) { if (box) box.hidden = true; return; } if (!box) { box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border:2px solid #ffb347;border-radius:6px;pointer-events:none;z-index:4;will-change:transform'; document.body.append(box); } a.set(lock.x, lock.y, lock.z).project(camera); box.hidden = a.z > 1; box.style.transform = `translate(${(a.x + 1) / 2 * innerWidth}px,${(1 - a.y) / 2 * innerHeight}px) rotate(${lockT > .7 ? 45 : 0}deg)`; }

  /* ---------- who comes, and when */
  const once = (k, text) => { if (told[k]) return; told[k] = 1; say(text, 'bad'); }, count = (type) => units.reduce((n, q) => n + (q.c.type === type), 0);
  const afar = (d) => { const r = R(0, 6.28); return [me.x + Math.sin(r) * d, me.z + Math.cos(r) * d]; };
  function muster(dt) {
    hot += dt; gunT -= dt; jetT -= dt; tankT -= dt; boatT -= dt;
    if (count('heli') < (mobile ? T.gunshipsPhone : T.gunships) && gunT <= 0) { const [x, z] = afar(230); enlist('heli', x, 70, z, Math.atan2(me.x - x, me.z - z)); gunT = T.again * .5; once('gun', 'Army gunship. Find a roof, or shoot it down.'); }
    if (jetT <= 0 && !count('fighter')) { jetT = T.jetEvery + R(0, 9); if (!me.inside) { const h = R(0, 6.28), D = 520, q = enlist('fighter', me.x - Math.sin(h) * D, 90, me.z - Math.cos(h) * D, h); q.vx = Math.sin(h) * T.jetSpeed; q.vz = Math.cos(h) * T.jetSpeed; q.over = D / T.jetSpeed; q.dropped = q.roar = false; once('jet', 'Jets. Keep moving.'); } }
    if (life?.spawnCar && life.tanks !== false && !me.wet && tanks.length < (mobile ? T.tanksPhone : T.tanks) && tankT <= 0 && me.y < 30) { tankT = 9; let best = null, n = 0; for (const p of city.nodes || life.nodes || []) { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d > 75 && d < 160 && Math.random() * ++n < 1) best = p; } const k = best && war.tankType && life.spawnCar({ type: war.tankType, x: best.x, z: best.z, h: Math.atan2(me.x - best.x, me.z - best.z) }); if (k) { combat.extraCars.push(k); tanks.push({ k, fire: 4, lookT: 0, can: false }); once('tank', 'Tanks on the street. Rockets hurt them, bullets do not.'); } }
    if (me.wet && boatT <= 0 && count('patrol') < (mobile ? 1 : T.boats)) { boatT = 6; for (let i = 0; i < 16; i++) { const [x, z] = afar(R(90, 140)); if (city.isWater(x, z) && city.heightAt(x, z) < -1.4 && !city.resolveCircle(x, z, 5).hit) { enlist('patrol', x, -.5, z, Math.atan2(me.x - x, me.z - z)); once('boat', 'Navy patrol boats behind you.'); boatT = T.boatAgain * .4; break; } } }
  }
  const copter = { lookT: 0, can: false, see: 0, fire: 1.5, rounds: 0 };
  const war = {
    trigger: false, get lock() { return lock; }, mine, all, units, tanks, tankType: 'tank', ray, hurt, refresh, list: () => all, get sees() { return sees; },
    begin() { hot = 0; gunT = T.first; jetT = T.jetFirst; tankT = T.tankFirst; boatT = T.boatFirst; told = {}; },
    clear() { for (const q of [...units]) dismiss(q); for (const t of [...tanks]) endTank(t); for (const q of [...falling]) end(q); shells.length = mine.length = 0; lock = null; sees = false; level = 0; },
    update(dt, ctx) {
      if (!(dt > 0)) return; dt = Math.min(dt, .1); clock += dt; const jump = Math.hypot(ctx.x - me.x, ctx.z - me.z) > 20; if (!jump) { const k = Math.min(1, dt * 6); me.vx += ((ctx.x - me.x) / dt - me.vx) * k; me.vz += ((ctx.z - me.z) / dt - me.vz) * k; } else me.vx = me.vz = 0;
      me.x = ctx.x; me.z = ctx.z; me.y = ctx.y ?? 0; me.mode = ctx.mode; me.inside = !!ctx.inside; me.wet = city.isWater(me.x, me.z) && me.y < 4; const L = ctx.dead ? 0 : police.level; if (L >= 5 && level < 5) war.begin(); level = L;
      if (level >= 5) { for (const q of units) q.leave = false; muster(dt); } else for (const q of units) q.leave = true;
      for (const q of [...units]) if (!q.down) (q.c.type === 'heli' ? gunship : q.c.type === 'fighter' ? jet : patrol)(q, dt); for (const t of [...tanks]) tank(t, dt); for (const q of [...falling]) fall(q, dt);
      { const A = police.air; if (A?.state === 'hunt' && level >= 4) { const q = copter, far = Math.hypot(me.x - A.x, me.z - A.z); q.lookT -= dt; if (q.lookT <= 0) { q.lookT = .2; q.can = far < T.see && clear(A.x, A.y + .5, A.z, me.x, me.y + 1.4, me.z); } q.see = q.can ? Math.min(1.5, q.see + dt) : Math.max(0, q.see - dt * 2); if (!ctx.dead) gun(q, dt, A.x + Math.cos(A.h || 0) * 1.3, A.y + 1, A.z - Math.sin(A.h || 0) * 1.3, far); } }      // a marksman in the door of the police helicopter
      sees = units.some((q) => !q.down && !q.leave && q.see > .3) || tanks.some((t) => t.can);
      for (let i = shells.length - 1; i >= 0; i--) { const p = shells[i]; p.t += dt; const k = Math.min(1, p.t / p.fly); p.x = lerp(p.x0, p.tx, k); p.z = lerp(p.z0, p.tz, k); p.y = lerp(p.y0, p.ty, k * k); if ((p.due -= dt) <= 0) { p.due = .03; blast.puff(p.x, p.y, p.z, { life: .5, vy: .2, s0: .25, s1: .8, heat: Math.random() < .3 ? 1.2 : 0 }); } if (k >= 1) { shells.splice(i, 1); busy = true; blast.explode(p.tx, p.tz, { y: p.ty, mate: true }); busy = false; } }
      refresh(); const c = craft.active, armed = c && !c.S.remote && !me.inside && !ctx.dead; if (armed) mounted(dt, c); else { lock = null; war.trigger = false; } flyMine(dt); showLock(armed);
    },
  };
  combat.others = war; return war;
}
