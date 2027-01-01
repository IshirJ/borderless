// CREWWAR - what makes the crew count in a big fight: one list of everything hostile, sorted by how dangerous it is to you, and their own car, helicopter
// and boat for when you leave the ground they stand on. crew.js decides what each of them does with it.
import * as THREE from 'three';

const T = {
  look: .2, reach: 62, far: 150, cars: 60,
  worth: { shooter: 12, close: 14, tank: 44, air: 34, boat: 34, van: 6 }, focus: 7, crowd: 13, gap: 3.4,
  car: { type: 'suv', wait: 1.6, from: 38, to: 115, gap: 13, top: 40, lost: 135, off: 24, eye: [.4, .98, .2] },
  heli: { side: 17, up: 5, back: 12, top: 105, pull: 26, lost: 420, gun: 95 }, boat: { side: 13, back: 9, top: 31, lost: 190 }, leave: 7,
};
const clamp = THREE.MathUtils.clamp, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), R = (a, b) => a + Math.random() * (b - a);

/** g: the shared modules; me: where you are; list: the crew; hostile(actor); up(m): on their feet */
export function createCrewWar(g, me, list, { hostile, up, mobile = false }) {
  const { city, life, combat, police, craft, scene } = g, marks = [], o3 = new THREE.Vector3(), d3 = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ'); let lookT = 0, given = null, givenT = 0;

  /* ---------- everything that can be fought */
  const down = { down: false };
  function mark(o, kind) { return (o.crewMark ||= { mark: true, kind, o, w: down, active: true, alive: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hp: 1, r: 1.6, crewed: true, rocketT: -9, hit(n, ux, uz) { if (this.kind === 'air' || this.kind === 'boat') g.war?.hurt(o, n * .55, { x: ux, y: 0, z: uz }); else if (this.kind !== 'tank') g.blast?.shotCar(o, n * .8, true); } }); }
  let clock = 0;
  function scan() {
    for (const q of marks) if (q.mark) q.fresh = false; marks.length = 0; for (const a of combat.actors) if (hostile(a) && Math.hypot(a.x - me.x, a.z - me.z) < T.reach + 25) marks.push(a);
    if (police.level < 2 && !me.hot) return;
    const crewed = new Map(); for (const s of police.slots || []) if (s.on) crewed.set(s.car, s.crew > 0 || !s.stopped);
    for (const k of combat.extraCars || []) { if (k.alive === false || k.wrecked || !k.car) continue; const d = Math.hypot(k.x - me.x, k.z - me.z); if (d > (k.type === 'tank' ? T.far : T.cars)) continue; const q = mark(k, k.type === 'tank' ? 'tank' : 'car'); q.x = k.x; q.z = k.z; q.y = city.heightAt(k.x, k.z) - (q.kind === 'tank' ? -.2 : .25); q.vx = Math.sin(k.h) * k.v; q.vz = Math.cos(k.h) * k.v; q.hp = 90; q.crewed = q.kind === 'tank' || (crewed.get(k) ?? !!k.full); q.heavy = k.type === 'van'; q.active = q.alive = q.fresh = true; q.handle = k; marks.push(q); }
    for (const w of g.war?.list?.() || []) { if (!w.foe || w.down || w.c?.type === 'fighter' && Math.hypot(w.x - me.x, w.z - me.z) > 95) continue; if (Math.hypot(w.x - me.x, w.z - me.z) > T.far) continue; const q = mark(w, w.c?.S.kind === 'boat' ? 'boat' : 'air'); q.x = w.x; q.y = w.y - 1.15; q.z = w.z; q.vx = w.vx || 0; q.vy = w.vy || 0; q.vz = w.vz || 0; q.r = Math.max(2, w.r); q.hp = w.hp; q.fast = w.c?.type === 'fighter'; q.active = q.alive = q.fresh = true; marks.push(q); }
  }
  const live = (f) => !!f && (f.mark ? f.fresh && f.alive && !(f.handle && (f.handle.alive === false || f.handle.wrecked)) && !f.o.down : hostile(f)), heavy = (f) => !!f?.mark && f.kind !== 'car';
  const seen = new WeakMap();
  /** a clear line from somebody (standing on the ground, a roof or in the air) to a target */
  function sees(a, f, high = false) {
    if (!high && (a.y || 0) < city.heightAt(a.x, a.z) + 1 && !(f.mark && f.kind === 'air')) return combat.sight(a.x, a.z, f.x, f.z);
    o3.set(a.x, a.y + 1.5, a.z); d3.set(f.x, f.y + 1.15, f.z).sub(o3); let d = d3.length(); d3.divideScalar(d || 1); const skip = a.own ? Math.min(2.6, d * .5) : 0; o3.addScaledVector(d3, skip); d -= skip; const h = combat.cast(o3, d3, d); return !h.kind || h.actor === f || h.kind === 'actor' || h.kind === 'craft' || h.kind === 'walker' || h.t > d - (f.r || .9) - 1.4;      // from a seat: start outside their own vehicle
  }
  /** the best target for one of them: danger to you first, then what the others are on, then what is near */
  function pick(m, reach, high = false) {
    let best = null, bs = 1e9; const a = m.a, rocket = m.heavyT <= 0, hold = (g.crew?.order === 'hold');
    for (const f of marks) {
      const d = Math.hypot(f.x - a.x, f.z - a.z), dm = Math.hypot(f.x - me.x, f.z - me.z); if (f.mark ? d > T.far : Math.min(d, dm) > reach && f !== given) continue; let s = d * .6 + dm * .45;
      if (f.mark) {
        if (f.kind === 'tank') { if (!rocket) continue; s -= T.worth.tank; } else if (f.kind === 'air' || f.kind === 'boat') { if (f.fast && !rocket) continue; s += rocket ? -T.worth.air : 12; if (!rocket && d > 85) continue; }
        else { s += f.crewed ? 12 - (f.heavy && rocket ? T.worth.van * 3 : 0) : 34; if (dm < 6.5 || d < 6) continue; }
        if (rocket && clock - f.rocketT < T.gap) s += 40;
      } else {
        if (f.aim > 0 && !f.tgt) s -= T.worth.shooter; if (dm < 9) s -= T.worth.close; if (f.tgt === a) s -= 6; if (f.weapon === 'rifle') s -= 3; s -= (1 - f.hp / (f.maxHp || 100)) * 8;
      }
      let n = 0; for (const q of list) if (q !== m && q.foe === f) n++; s += n === 1 ? (f.mark && !heavy(f) ? 2 : -T.focus * .5) : n > 1 ? (f.hp > 150 ? 3 : T.crowd) : 0; if (f === m.foe) s -= 6; if (f === given) s -= 60; if (f === m.avoid && m.avoidT > 0) s += 90; if (hold && !f.mark && dm > 40) s += 15;
      if (s - 16 > bs) continue; const c = sees(a, f, high); if (!c) s += f.mark ? 60 : m.blind > .7 && f !== given ? 50 : 16; if (s < bs) { bs = s; best = f; pick.clear = c; }
    }
    return best;
  }
  /** "attack my target": what you are looking at */
  function point() {
    const h = g.view(); let best = null, bs = .5; scan(); for (const f of marks) { const d = Math.hypot(f.x - me.x, f.z - me.z); if (d < 1) continue; const s = Math.abs(wrap(Math.atan2(f.x - me.x, f.z - me.z) - h)) + d * .002; if (s < bs) { bs = s; best = f; } } given = best; givenT = 40; return best;
  }

  /* ---------- their own wheels, rotor and hull */
  const ride = { kind: '', phase: 'off', k: null, c: null, x: 0, y: 0, z: 0, h: 0, vx: 0, vy: 0, vz: 0, v: 0, t: 0, away: 0, lost: 0, gift: false }, own = {}; let need = 0, paint = null;
  const nodeNear = (near, far, behind) => { let b = null, bs = 1e9; for (const p of city.nodes || []) { const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz); if (d < near || d > far) continue; const front = Math.cos(wrap(Math.atan2(dx, dz) - g.view())); const s = d + (front > .3 ? 60 : 0) + (behind && dx * me.vx + dz * me.vz > 0 ? 40 : 0) + R(0, 12); if (s < bs) { bs = s; b = p; } } return b; };
  // so nobody takes it for the police: the word on both sides and a green light
  function badge(c) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#6fe0b0'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#0d2b2a'; x.font = '800 46px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CREW', 128, 34);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .35, roughness: .5 }); for (const s of [1, -1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .48), m); q.rotation.y = s * Math.PI / 2; q.position.set(s * 1.12, 1.05, .1); c.object3D.add(q); }
    const l = new THREE.Mesh(new THREE.SphereGeometry(.15, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 7, 2.6) })); l.position.set(0, .5, -1); c.object3D.add(l);
  }
  function machine(type) {
    let c = own[type]; if (c) return c; c = own[type] = craft.add(type, 0, -4000, 0); craft.list.splice(craft.list.indexOf(c), 1); c.object3D.traverse((q) => { if (q.isMesh && q.name === 'paint') { if (!paint) { paint = q.material.clone(); paint.color.set('#6fb0b4'); } q.material = paint; } }); if (type === 'heli') badge(c); for (const k of c.cones) k.visible = false; for (const [r] of c.spin) if (r.userData.disc) r.userData.disc.visible = true; c.object3D.visible = false; return c;
  }
  function start(kind, gift = false) {
    if (ride.kind === kind && ride.phase !== 'away') return true; if (ride.kind) stop(true);
    if (kind === 'car') { const p = nodeNear(T.car.from, T.car.to, me.speed > 3); if (!p || !life?.spawnCar) return false; const k = life.spawnCar({ type: T.car.type, x: p.x, z: p.z, h: Math.atan2(me.x - p.x, me.z - p.z) }); if (!k) return false; k.bold?.(); k.car.color = '#2f5d62'; ride.k = k; ride.x = k.x; ride.z = k.z; }
    else {
      const c = ride.c = machine(kind === 'heli' ? 'heli' : 'speedboat'), back = kind === 'heli' ? me.h + Math.PI : 0; let x = me.x + Math.sin(back) * 60, z = me.z + Math.cos(back) * 60, y = Math.max(me.y + 12, 30);
      if (kind === 'boat') { let ok = false; for (let i = 0; i < 40 && !ok; i++) { const a = me.h + Math.PI + R(-1, 1) * (.4 + i * .08), d = R(24, 60); x = me.x + Math.sin(a) * d; z = me.z + Math.cos(a) * d; ok = wet(x, z); } if (!ok) return false; y = 0; }
      else y = Math.max(y, roof(x, z) + 14); Object.assign(ride, { x, y, z, h: Math.atan2(me.x - x, me.z - z), vx: me.vx, vy: 0, vz: me.vz, v: me.speed }); c.object3D.visible = true;
    }
    ride.kind = kind; ride.phase = 'on'; ride.t = ride.lost = ride.idle = 0; ride.there = ride.asked = ride.done = false; ride.gift = gift; return true;
  }
  const roof = (x, z) => city.roofAt?.(x, z) || 0, wet = (x, z) => { if (!city.isWater(x, z) || city.heightAt(x, z) > -1.1) return false; for (let i = 0; i < 4; i++) { const a = i * 1.571; if (!city.isWater(x + Math.sin(a) * 4, z + Math.cos(a) * 4)) return false; } return true; };
  /** they are done with it: the car stays where it is until you are gone, the others leave */
  function stop(now = false) { if (!ride.kind) return; if (ride.kind === 'car') { const k = ride.k; if (k) { k.drive?.(k.x, k.z, 0); if (now && k.alive && Math.hypot(k.x - me.x, k.z - me.z) > 30) k.remove?.(); else if (k.alive !== false) left.push(k); } ride.k = null; ride.kind = ''; ride.phase = 'off'; } else if (ride.gift && ride.kind === 'boat' && !now) {      // yours now: it joins the boats you can board, and the one given before comes back to them
      const c = ride.c; own.speedboat = given2 && given2 !== craft.active ? given2 : null; if (own.speedboat) { craft.list.splice(craft.list.indexOf(given2), 1); given2.object3D.visible = false; } given2 = c; c.home = { x: ride.x, z: ride.z, h: ride.h }; craft.park(c); c.gone = 0; craft.list.push(c); ride.kind = ''; ride.phase = 'off';
    } else if (now) { ride.c.object3D.visible = false; ride.kind = ''; ride.phase = 'off'; } else { ride.phase = 'away'; ride.away = 0; } }
  const left = []; let given2 = null;
  function tidy() { for (let i = left.length - 1; i >= 0; i--) { const k = left[i]; if (k.alive === false || k.wrecked) left.splice(i, 1); else if (Math.hypot(k.x - me.x, k.z - me.z) > 120) { k.remove(); left.splice(i, 1); } } }
  function drive(dt) {
    const k = ride.k; if (!k || k.alive === false || k.wrecked) { ride.k = null; ride.kind = ''; ride.phase = 'off'; return; } ride.x = k.x; ride.z = k.z; ride.h = k.h; ride.y = city.heightAt(k.x, k.z); ride.v = k.v; const d = Math.hypot(k.x - me.x, k.z - me.z); ride.slow = ride.v < 1 && !ride.there && !ride.gift ? (ride.slow || 0) + dt : 0; ride.lost = d > T.car.lost || ride.slow > 5 && d > 30 && me.mode !== 'foot' && Math.cos(wrap(Math.atan2(k.x - me.x, k.z - me.z) - g.view())) < .3 ? ride.lost + dt : 0;
    if (ride.lost > 1.5) { const p = nodeNear(T.car.from + 12, T.car.to, true); if (p) { k.remove(); ride.k = null; ride.kind = ''; start('car', ride.gift); } return; }
    if ((ride.t -= dt) > 0) return; ride.t = .4; const near = ride.gift ? 10 : T.car.gap; if (d < near && me.speed < 3 || ride.gift && k.arrived && d < 45 && ride.asked) { k.drive(k.x, k.z, 0); ride.there = true; return; } ride.there = false; ride.asked = true; const lead = Math.min(2, me.speed * .05); k.drive(me.x + me.vx * lead, me.z + me.vz * lead, clamp(me.speed + (d - T.car.gap) * .8, 6, T.car.top));
  }
  const flyer = { x: 0, z: 0 };
  function fly(dt) {
    const c = ride.c, H = T.heli, s = Math.sin(me.h), k = Math.cos(me.h), away = ride.phase === 'away'; if (away && (ride.away += dt) > T.leave) { c.object3D.visible = false; ride.kind = ''; ride.phase = 'off'; return; }
    const side = ride.side ||= 1; flyer.x = me.x + k * H.side * side - s * H.back; flyer.z = me.z - s * H.side * side - k * H.back; if (away) { flyer.x = ride.x + (ride.x - me.x || 1) * 3; flyer.z = ride.z + (ride.z - me.z || 1) * 3; }
    const high = Math.max(away ? 80 : me.y + H.up, roof(ride.x + ride.vx * .8, ride.z + ride.vz * .8) + 10, roof(ride.x, ride.z) + 10, roof(flyer.x, flyer.z) + 9, 12), dx = flyer.x - ride.x, dz = flyer.z - ride.z, d = Math.hypot(dx, dz) || 1, v = Math.min(H.top, d * .9), A = H.pull * dt, wx = dx / d * v + (away ? 0 : me.vx), wz = dz / d * v + (away ? 0 : me.vz), w = Math.hypot(wx, wz), q = w > H.top ? H.top / w : 1;
    const ax = clamp(wx * q - ride.vx, -A, A), az = clamp(wz * q - ride.vz, -A, A); ride.vx += ax; ride.vz += az; ride.vy += (clamp((high - ride.y) * 1.3, -14, 24) - ride.vy) * Math.min(1, dt * 3); ride.x += ride.vx * dt; ride.y += ride.vy * dt; ride.z += ride.vz * dt; ride.v = Math.hypot(ride.vx, ride.vz);
    if (!away && Math.hypot(ride.x - me.x, ride.z - me.z) > H.lost) { ride.x = me.x - s * 110; ride.z = me.z - k * 110; ride.y = Math.max(me.y, roof(ride.x, ride.z) + 14); ride.vx = me.vx; ride.vz = me.vz; }
    const face = ride.v > 9 ? Math.atan2(ride.vx, ride.vz) : me.h, o = wrap(face - ride.h); ride.h += o * Math.min(1, dt * 2.2); const sn = Math.sin(ride.h), cs = Math.cos(ride.h); ride.P = (ride.P || 0) + (clamp((ax * sn + az * cs) / Math.max(dt, .001) * .013 + ride.v * .0016, -.3, .4) - (ride.P || 0)) * Math.min(1, dt * 3); ride.R = (ride.R || 0) + (clamp(-o * .5, -.4, .4) - (ride.R || 0)) * Math.min(1, dt * 3);
    put(c); for (const [r, axis, w2] of c.spin) r.rotation[axis] += dt * 34 * w2;
  }
  function sail(dt) {
    const c = ride.c, B = T.boat, s = Math.sin(me.h), k = Math.cos(me.h), away = ride.phase === 'away'; if (away && (ride.away += dt) > T.leave * 2) { c.object3D.visible = false; ride.kind = ''; ride.phase = 'off'; return; }
    flyer.x = me.x + k * B.side - s * B.back; flyer.z = me.z - s * B.side - k * B.back; if (!wet(flyer.x, flyer.z)) { flyer.x = me.x - k * B.side - s * B.back; flyer.z = me.z + s * B.side - k * B.back; } if (away) { flyer.x = ride.x * 2 - me.x; flyer.z = ride.z * 2 - me.z; }
    const dx = flyer.x - ride.x, dz = flyer.z - ride.z, d = Math.hypot(dx, dz) || 1; let o = d > 4 ? wrap(Math.atan2(dx, dz) - ride.h) : wrap(me.h - ride.h), want = clamp(me.speed * .9 + (d - 3) * .7, 0, B.top) * (Math.abs(o) > 1.2 ? .5 : 1); const ahead = (w) => wet(ride.x + Math.sin(ride.h + w) * (7 + ride.v), ride.z + Math.cos(ride.h + w) * (7 + ride.v)); if (!ahead(0)) { o = ahead(.8) ? 1 : ahead(-.8) ? -1 : 1.5; want = 6; }
    ride.h += clamp(o * 1.8, -1.3, 1.3) * dt; ride.v += clamp(want - ride.v, -9 * dt, 9 * dt); const sn = Math.sin(ride.h), cs = Math.cos(ride.h), nx = ride.x + sn * ride.v * dt, nz = ride.z + cs * ride.v * dt; if (wet(nx, nz)) { ride.x = nx; ride.z = nz; } else ride.v *= .5; ride.vx = sn * ride.v; ride.vz = cs * ride.v;
    ride.lost = Math.hypot(ride.x - me.x, ride.z - me.z) > B.lost ? ride.lost + dt : 0; if (ride.lost > 1) { stop(true); return; } const w = city.waveAt(ride.x, ride.z), f = city.waveAt(ride.x + sn * 3, ride.z + cs * 3); ride.y += (w - ride.y) * Math.min(1, dt * 5); ride.P = -Math.atan2(f - w, 3) * .5 - ride.v * .004; ride.R = clamp(o, -1, 1) * -.1; put(c); if (ride.v > 4 && Math.random() < dt * 30) craft.puff(ride.x - sn * 3.2, -.3, ride.z - cs * 3.2, 1, 2);
  }
  function put(c) { c.state.x = ride.x; c.state.y = ride.y; c.state.z = ride.z; c.state.h = ride.h; c.object3D.position.set(ride.x, ride.y, ride.z); c.object3D.quaternion.setFromEuler(e.set(ride.P || 0, ride.h, ride.R || 0)); }
  const SEAT = { car: null, heli: [[-.4, 1.6, .95], [.4, 1.6, .95], [.42, 1.6, .1]], boat: [[.48, 1.46, -.95], [-.48, 1.46, -.95], [0, 1.44, -1.75]] }, v3 = new THREE.Vector3();
  /** put somebody in their own car, helicopter or boat */
  function sit(m, n, turn, dt) {
    const a = m.a, w = a.w; if (ride.kind === 'car') { const E = T.car.eye; v3.set(n === 0 ? E[0] : n === 1 ? -E[0] : .4, E[1], E[2] - (n > 1 ? .88 : .04)); } else v3.fromArray(SEAT[ride.kind][n]); v3.y -= 1.17; v3.applyEuler(e.set(ride.kind === 'car' ? 0 : ride.P || 0, ride.h, ride.kind === 'car' ? 0 : ride.R || 0));
    const y = ride.y + v3.y; a.x = ride.x + v3.x; a.z = ride.z + v3.z; a.y = y - .1; w.setPose(a.x, a.z, ride.h + turn); w.object3D.position.y = y; w.sit?.(1); w.update(dt, 0); w.object3D.position.y = y; w.object3D.visible = true;
  }
  /** which vehicle they need now, if any: '' when they can keep up as they are */
  function wants(dt, seats) {
    const wetNow = me.mode === 'craft' && craft.active?.S.kind === 'boat', air = me.mode === 'craft' && !wetNow || me.flying && (me.high > 14 || me.speed > 16); let kind = air ? 'heli' : wetNow ? 'boat' : me.mode === 'car' && seats ? 'car' : ''; need = kind && kind === want ? need + dt : 0; want = kind; return kind && need > (kind === 'car' ? T.car.wait : .8) ? kind : '';
  }
  let want = '';
  function update(dt) {
    clock += dt; if ((lookT -= dt) <= 0) { lookT = T.look; scan(); } if (given && ((givenT -= dt) <= 0 || !live(given))) given = null; if (ride.kind === 'car') drive(dt); else if (ride.kind === 'heli') fly(dt); else if (ride.kind === 'boat') sail(dt); if (left.length) tidy();
  }
  return { T, marks, scan, pick, live, heavy, sees, point, ride, start, stop, sit, wants, update, get given() { return given; }, set given(v) { given = v; }, get clock() { return clock; } };
}
