// HOLD - hands on the world: pick up, carry and throw light street things, sit on benches, say hello or pick a quarrel.
// street.js owns the things themselves; here they leave its batch for a pooled mesh, and go back when you are far away.
import * as THREE from 'three';

const T = {
  pick: { reach: 1.5, down: 0.34, up: 0.42 }, toss: { speed: 11.5, lift: 1.1, wind: 0.17, time: 0.5 },
  loose: { pool: 8, home: 170, damage: 1.7 }, seat: { reach: 1.25, y: 0.445, time: 0.85, back: -0.1 },
  talk: { reach: 4.2, wait: 0.65, stay: 2.6, wave: 1.5, memory: 25 },
};
// what is light enough for two hands: width between the hands, height, depth (metres)
const LIGHT = { bag: [0.44, 0.5, 0.4], crate: [0.5, 0.25, 0.4], carton: [0.4, 0.34, 0.52], chair: [0.54, 0.8, 0.56], tyre: [0.6, 0.24, 0.6] };
const NAMES = { bag: 'bag', crate: 'crate', carton: 'box', chair: 'chair', tyre: 'tyre' };
const SAY = {
  hello: ['Morning.', 'Hey there.', 'Nice day for it.', 'All right?', 'Good to see you.'],
  back: ['Hello, you.', 'Hey. Mind the gulls.', 'And to you.', 'Do I know you? Hello anyway.', 'Afternoon.', 'Lovely light today, isn\'t it?'],
  rude: ['Watch where you\'re going.', 'What are you looking at?', 'Nice shirt. Was it free?', 'Move along.', 'You walk like a deckchair.'],
  cross: ['Excuse me?', 'Say that again.', 'Charming.', 'Who raised you?', 'I have had a long day. Don\'t.'],
  fight: ['Right. That\'s it.', 'You asked for this.'], run: ['Leave me alone!', 'I\'m going. I\'m going!'],
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
/* arm poses: hand from its shoulder, elbow direction, fingers, thumb; x = left, y = up, z = forward */
const mirror = (a) => a.map((v, i) => (i % 3 === 0 ? -v : v));
const KNEE_R = [0.03, -0.41, 0.27, -0.7, -0.3, -0.5, 0.1, -0.35, 1, 1, 0.1, 0], KNEE_L = mirror(KNEE_R);
const WAVE_R = [-0.2, 0.3, 0.16, -1, -0.6, 0.1, 0, 1, 0.05, 1, 0, 0.1], WAVE_L = mirror(WAVE_R);
const POINT_R = [0.05, 0.0, 0.5, -0.6, -1, 0, 0.05, 0.1, 1, 0.5, 0.8, 0], POINT_L = mirror(POINT_R);

const OUT_R = [0.0, 0.06, 0.5, -0.6, -1, 0, 0.1, 0.1, 1, 0.7, 0.7, 0], OUT_L = mirror(OUT_R);

export function createHold(g) {
  const { scene, player, city, street, moves, combat, life, game, audio, say, chatter, craft, mobile } = g, P = player.state, M = moves.M, mv = moves.mv;
  const k = { reach: 0, out: 0, sit: 0 }, v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), q1 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);

  /* ---------- the things: a small pool of bodies that stand in for the ones in the street */
  const things = [], loose = [], spare = [];      // things: every light item; loose: the ones away from their place
  const blank = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  for (let i = 0; i < T.loose.pool; i++) { const root = new THREE.Group(), mesh = new THREE.Mesh(blank); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); root.visible = false; root.name = 'loose thing'; scene.add(root); spare.push({ root, mesh, it: null, state: '', v: new THREE.Vector3(), spin: new THREE.Vector3(), t: 0, half: 0.2, hit: false }); }
  const ready = Promise.resolve(street.ready).then(() => { for (const p of city.props || []) { const o = p.street?.pose; if (o && LIGHT[o.t] && p.street.geometry) things.push({ o, p, size: LIGHT[o.t].map((v) => v * o.s) }); }
    // one of each look goes on the pool now, so the warm-up draws it and nothing is prepared on first use
    const seen = new Set(); let i = 0; for (const it of things) { const m = it.p.street.material; if (seen.has(m) || i >= spare.length) continue; seen.add(m); spare[i].mesh.geometry = it.p.street.geometry; spare[i++].mesh.material = m; } });
  let held = null, was = 'fists', near = null;
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, grip = new THREE.Vector3(), gripQ = new THREE.Quaternion();

  function home(b) { const it = b.it; b.root.visible = false; b.it = null; b.state = ''; loose.splice(loose.indexOf(b), 1); spare.push(b); it.out = false; if (it.p.box) it.p.box.dead = false; it.p.street.show(); }
  function take(it) {      // out of the street, into a body of its own
    if (!spare.length) { const far = loose.filter((b) => b.state === 'rest').sort((a, b) => b.root.position.distanceToSquared(player.object3D.position) - a.root.position.distanceToSquared(player.object3D.position))[0]; if (!far) return null; home(far); }
    const b = spare.pop(), o = it.o; b.it = it; it.out = true; b.half = it.size[1] / 2; b.mesh.geometry = it.p.street.geometry; b.mesh.material = it.p.street.material; b.mesh.scale.setScalar(o.s); b.mesh.position.set(0, -b.half, 0);
    b.root.position.set(o.x, o.y + b.half, o.z); b.root.rotation.set(0, o.h, 0); b.root.visible = true; b.state = 'rest'; if (it.p.box) it.p.box.dead = true; it.p.street.hide(); loose.push(b); return b;
  }
  const spot = { b: null, it: null, x: 0, y: 0, z: 0 };
  function findThing() {
    if (held || !moves.free() || !P.grounded || P.swim || g.places()?.inside) return null; let bd = T.pick.reach, got = null; const fx = Math.sin(P.h), fz = Math.cos(P.h);
    const see = (x, y, z, r) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1e-3, s = d - r; if (Math.abs(y - P.y) > 0.9 || s > bd || (d > 0.6 && (dx * fx + dz * fz) / d < 0.1)) return false; bd = s; spot.x = x; spot.y = y; spot.z = z; got = spot; return true; };
    for (const it of things) if (!it.out && !it.o.gone && !it.p.box?.dead && see(it.o.x, it.o.y, it.o.z, it.size[0] / 2)) { spot.it = it; spot.b = null; }
    for (const b of loose) if (b.state === 'rest' && see(b.root.position.x, b.root.position.y - b.half, b.root.position.z, 0.25)) { spot.b = b; spot.it = b.it; }
    return got;
  }
  function pick() {
    const s = findThing(); if (!s) return false; const b = s.b || take(s.it); if (!b) return false; held = b; b.state = 'lift'; from.p.copy(b.root.position); from.q.copy(b.root.quaternion);
    was = combat.state.weapon; if (was !== 'fists') combat.select('fists'); moves.guard(false); M.mode = 'lift'; M.t = 0; M.low = false; return true;
  }
  moves.movers.lift = (dt, ctl, yaw, world, A) => {
    M.t += dt; P.speed = 0; A.vx = A.vz = 0; A.hang = 0; P.y = A.gy = world.heightAt(P.x, P.z); const h = Math.atan2(from.p.x - P.x, from.p.z - P.z), d = Math.hypot(from.p.x - P.x, from.p.z - P.z), want = held ? held.it.size[2] / 2 + 0.3 : 0.5;
    P.h = wrap(P.h + wrap(h - P.h) * (1 - Math.exp(-12 * dt))); if (Math.abs(d - want) > 0.03 && M.t < T.pick.down) { const s = clamp(d - want, -1.6 * dt, 2.4 * dt), c = world.resolveCircle(P.x + Math.sin(h) * s, P.z + Math.cos(h) * s, 0.3); P.x = c.x; P.z = c.z; }
    if (held && held.state === 'lift' && M.t >= T.pick.down) { held.state = 'held'; audio.footstep?.('stone', false); g.buzz?.(10); }
    if (M.t >= T.pick.down + T.pick.up) M.mode = '';
  };
  function back() { if (was !== 'fists' && combat.state.weapon === 'fists' && combat.state.owned.includes(was)) combat.select(was); was = 'fists'; }
  function letGo(speed = 0) {      // out of the hands: a throw, or just down in front of the feet
    const b = held; if (!b) return; held = null; b.state = 'fly'; b.t = 0; b.hit = speed <= 0; const h = speed ? game.yaw : P.h, up = speed ? clamp(-game.pitch * 0.9, -0.35, 0.8) : 0;
    b.v.set(Math.sin(h) * Math.cos(up) * speed, speed ? T.toss.lift + Math.sin(up) * speed : 0, Math.cos(h) * Math.cos(up) * speed); if (speed) { b.v.x += Math.sin(P.h) * P.speed * 0.6; b.v.z += Math.cos(P.h) * P.speed * 0.6; b.spin.set(Math.cos(h) * 5, 1.4, -Math.sin(h) * 5); } else { b.spin.set(0, 0, 0); b.v.set(Math.sin(h) * 0.6, 0, Math.cos(h) * 0.6); }
    back();
  }
  let tossT = -1;
  function toss() { if (!held || tossT >= 0 || M.mode) return !!held; tossT = 0; P.h = game.yaw; audio.grunt?.(4); return true; }
  function drop() { if (!held || tossT >= 0) return; letGo(0); }

  function fly(b, dt) {
    const p = b.root.position, x0 = p.x, z0 = p.z; b.t += dt; b.v.y -= 9.8 * dt; p.addScaledVector(b.v, dt); const s = b.spin.length(); if (s > 0.01) b.root.quaternion.premultiply(q1.setFromAxisAngle(v1.copy(b.spin).divideScalar(s), s * dt)); const v = Math.hypot(b.v.x, b.v.z);
    if (!b.hit && v > 3) {
      const nx = b.v.x / v, nz = b.v.z / v, hurt = Math.round(v * T.loose.damage);
      for (let i = 0; i < life.walkers.length && !b.hit; i++) { const w = life.walkers[i]; if (w.dead || w.down > 0 || w.idle || p.y > 2.05 || (w.x - p.x) ** 2 + (w.z - p.z) ** 2 > 0.36) continue; b.hit = true; combat.hurtWalker(i, hurt, nx, nz); combat.onCrime?.('hit'); }
      for (const a of combat.actors) if (!b.hit && a.active && a.alive && !a.w.down && a.kind !== 'crew' && p.y - a.y < 2 && p.y > a.y - 0.2 && (a.x - p.x) ** 2 + (a.z - p.z) ** 2 < 0.4) { b.hit = true; combat.hurtActor(a, hurt, nx, nz); }
      if (b.hit) { audio.impact(0.5); b.v.x *= -0.15; b.v.z *= -0.15; b.spin.multiplyScalar(0.4); }
    }
    const roof = p.y > 3 && city.roofAt ? city.roofAt(p.x, p.z) : 0;
    if (p.y < 3 || roof > p.y) { const c = p.y < 1.4 ? moves.resolve(p.x, p.z, 0.22) : city.resolveCircle(p.x, p.z, 0.22); if (c.hit) { const n = b.v.x * c.nx + b.v.z * c.nz; if (n < 0) { b.v.x -= 1.35 * n * c.nx; b.v.z -= 1.35 * n * c.nz; b.spin.multiplyScalar(0.5); if (n < -2) { audio.impact(Math.min(0.6, -n / 14)); craft?.puff(p.x, p.y, p.z, 0.3, 0.6); } } p.x = c.x; p.z = c.z; if (roof > p.y && city.resolveCircle(p.x, p.z, 0.1).hit) { p.x = x0; p.z = z0; b.v.x = b.v.z = 0; } } }
    const gy = Math.max(city.heightAt(p.x, p.z), roof && roof < p.y + 0.6 ? roof : -99); if (city.isWater(p.x, p.z) && p.y < 0) { craft?.puff(p.x, 0.1, p.z, 0.5, 0.8); b.state = 'sunk'; b.t = 0; b.v.set(0, -0.7, 0); return; }
    if (p.y - b.half <= gy) { p.y = gy + b.half; if (b.v.y < -1.6) { audio.impact(Math.min(0.5, -b.v.y / 16)); craft?.puff(p.x, gy + 0.05, p.z, 0.25, 0.6); b.v.y *= -0.28; b.v.x *= 0.62; b.v.z *= 0.62; b.spin.multiplyScalar(0.55); } else { b.v.y = 0; b.v.x *= Math.exp(-6 * dt); b.v.z *= Math.exp(-6 * dt); b.spin.multiplyScalar(Math.exp(-9 * dt)); level(b, dt); if (v < 0.25 && b.up) { b.state = 'rest'; } } }
  }
  function level(b, dt) { v1.set(0, 0, 1).applyQuaternion(b.root.quaternion); q1.setFromAxisAngle(Y, Math.atan2(v1.x, v1.z)); b.root.quaternion.slerp(q1, 1 - Math.exp(-11 * dt)); b.up = b.root.quaternion.angleTo(q1) < 0.03; if (b.up) b.root.quaternion.copy(q1); }

  /* ---------- benches */
  const benches = [], seat = { x: 0, z: 0, y: 0, h: 0, sx: 0, sz: 0, fx: 0, fz: 0, fh: 0, out: false };
  { const where = city.group.userData.where?.bench || [], m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), f = new THREE.Vector3();
    for (const b of city.props || []) if (b.kind === 'bench' && b.parts?.length) { const at = where[b.parts[0][1]]; if (!at) continue; at[0].getMatrixAt(at[1], m); m.decompose(p, q, s); f.set(0, 0, 1).applyQuaternion(q); benches.push({ x: p.x, y: p.y, z: p.z, h: Math.atan2(f.x, f.z), s: s.x, half: 0.5, box: b.box }); }
    for (const o of street.items) if (o.t === 'bench') benches.push({ x: o.x, y: o.y, z: o.z, h: o.h, s: o.s, half: 0.75, box: o.box, o }); }
  function findSeat() {
    if (held || !moves.free() || !P.grounded || P.swim || g.places()?.inside || moves.fightNear()) return null; let got = null, bd = 9;
    for (const b of benches) { const dx = P.x - b.x, dz = P.z - b.z; if (dx * dx + dz * dz > 7 || b.box?.dead || b.o?.gone || Math.abs(P.y - b.y) > 0.5) continue; const s = Math.sin(b.h), c = Math.cos(b.h), lx = dx * c - dz * s, lz = dx * s + dz * c, side = clamp(lx, -b.half * b.s, b.half * b.s), d = Math.hypot(lx - side, lz); if (d > T.seat.reach || lz < 0.1 || d > bd) continue; bd = d; got = seat; seat.h = b.h; seat.y = b.y + T.seat.y * b.s; seat.x = b.x + c * side; seat.z = b.z - s * side; seat.b = b; }
    if (got) for (const c of life.cars) if (!c.lost && Math.abs(c.v || 0) < 3 && (c.x - P.x) ** 2 + (c.z - P.z) ** 2 < 5) return null;      // F means the car then
    return got;
  }
  function sit() { if (M.mode === 'sit') { rise(); return true; } if (!findSeat()) return false; const s = Math.sin(seat.h), c = Math.cos(seat.h); M.mode = 'sit'; M.t = 0; M.low = false; seat.out = false; seat.fx = P.x; seat.fz = P.z; seat.sx = seat.x + s * 0.56; seat.sz = seat.z + c * 0.56; seat.u = 0; return true; }
  function rise() { if (!seat.out) { seat.out = true; } }
  moves.movers.sit = (dt, ctl, yaw, world, A) => {      // walk to the front edge, turn round, sit back; the same backwards to get up
    M.t += dt; seat.u = clamp(seat.u + (seat.out ? -dt * 1.5 : dt) / T.seat.time, 0, 1); if (seat.u >= 1 && (mv.amt > 0.45 || seat.b.box?.dead)) rise();
    const s = Math.sin(seat.h), c = Math.cos(seat.h), a = seat.out ? 1 : smooth(0, 0.45, seat.u), b = smooth(0.4, 1, seat.u), bx = seat.x + s * T.seat.back, bz = seat.z + c * T.seat.back, x = seat.sx + (bx - seat.sx) * b, z = seat.sz + (bz - seat.sz) * b; P.x = seat.fx + (x - seat.fx) * a; P.z = seat.fz + (z - seat.fz) * a; P.y = A.gy = seat.b.y;
    P.h = wrap(P.h + wrap(seat.h - P.h) * (1 - Math.exp(-11 * dt))); P.speed = 0; A.vx = A.vz = 0; A.hang = 0; k.sit = b; if (!seat.out && seat.u < 1) game.yaw += wrap(seat.h - game.yaw) * (1 - Math.exp(-4 * dt));      // and look out from the bench
    if (!seat.out && a < 1) A.phase = (A.phase + dt * 0.9) % 1;
    if (seat.out && seat.u <= 0) { M.mode = ''; k.sit = 0; }
  };

  /* ---------- people */
  const met = new Map(), talk = { w: null, i: -1, t: -1, rude: false, arm: 1 }; let clock = 0;
  const pickLine = (L) => L[Math.random() * L.length | 0];
  function findPerson() {
    if (!moves.free() || P.swim || g.places()?.inside || moves.fightNear()) return -1; let bd = T.talk.reach, got = -1; const fx = Math.sin(P.h), fz = Math.cos(P.h);
    for (let i = 0; i < life.walkers.length; i++) { const w = life.walkers[i]; if (w.dead || w.down > 0 || w.idle || w.mode !== 'walk' || !w.w.object3D.visible) continue; const dx = w.x - P.x, dz = w.z - P.z, d = Math.hypot(dx, dz) || 1e-3; if (d > bd || Math.abs(P.y) > 1 || (d > 1 && (dx * fx + dz * fz) / d < 0.25)) continue; bd = d; got = i; }
    return got;
  }
  let waveT = 0; const answer = (dt, o) => { const e = smooth(0, 0.3, waveT) * smooth(1.5, 1.15, waveT); o.bend('Head', 1, 0, 0, 0.12 * e); if (e > 0.003) { o.armTo(1, WAVE_R, e); o.bend('R_Forearm', 0, 0, 1, Math.sin(waveT * 13) * 0.24 * e); } };
  function speak(rude) {
    if (talk.t >= 0) return true; const i = findPerson(); if (i < 0) return false; const w = life.walkers[i]; talk.w = w; talk.i = i; talk.t = 0; talk.rude = rude; talk.told = false; talk.arm = held || combat.longGun() ? -1 : combat.state.weapon === 'fists' ? 1 : 0;
    w.stand = Math.max(w.stand || 0, T.talk.stay); chatter.tell({ get x() { return P.x; }, get z() { return P.z; } }, pickLine(rude ? SAY.rude : SAY.hello), 1.2); return true;
  }
  function converse(dt) {
    if (talk.t < 0) return; const w = talk.w, was = talk.t; talk.t += dt; const ok = !w.dead && !(w.down > 0) && w.mode === 'walk', dx = w.x - P.x, dz = w.z - P.z, d = Math.hypot(dx, dz) || 1;
    if (ok) { w.h = wrap(w.h + wrap(Math.atan2(-dx, -dz) - w.h) * (1 - Math.exp(-7 * dt))); if (P.speed < 0.5 && !M.mode) P.h = wrap(P.h + wrap(Math.atan2(dx, dz) - P.h) * (1 - Math.exp(-8 * dt))); }
    if (ok && was < T.talk.wait && talk.t >= T.talk.wait) {
      const old = met.get(w), mad = talk.rude ? (old && clock - old.t < T.talk.memory ? old.n : 0) + 1 : 0; met.set(w, { n: mad, t: clock });
      if (!mad) { waveT = 0; w.w.poser = answer; talk.waves = true; chatter.tell(w, chatter.news() || pickLine(SAY.back)); }
      else if (mad < 2) chatter.tell(w, pickLine(SAY.cross));
      else if (w.fighter) { chatter.tell(w, pickLine(SAY.fight)); w.trail.length = 0; w.trail.push({ x: w.x, z: w.z }); w.mode = 'fight'; w.fight = 9; w.run = 0; w.stand = 0; w.punchT = 0.6; w.hitT = -1; }
      else { chatter.tell(w, pickLine(SAY.run)); w.trail.length = 0; w.trail.push({ x: w.x, z: w.z }); w.mode = 'flee'; w.run = 5; w.h = Math.atan2(dx / d, dz / d); w.stand = 0; w.fight = 0; }
    }
    if (talk.waves) { waveT += dt; if (waveT > 1.5 || !ok) { w.w.poser = null; talk.waves = false; } }
    if (talk.t > 2.3 || !ok) { if (talk.waves) { w.w.poser = null; talk.waves = false; } talk.t = -1; }
  }

  /* ---------- poses */
  const oldPosed = moves.g.posed, oldReset = moves.g.onReset;
  moves.g.posed = () => Math.max(k.sit, oldPosed?.() || 0); moves.g.holding = () => !!held;
  moves.g.onReset = (m) => { oldReset?.(m); if (m === 'sit') k.sit = 0; if (held) { tossT = -1; letGo(0); } };
  moves.g.onStrike = () => toss();
  moves.layers.push((dt, o) => {
    k.reach = ease(k.reach, M.mode === 'lift' && M.t < T.pick.down ? 1 : 0, M.mode === 'lift' ? 13 : 9, dt); k.out = held ? 0 : Math.max(0, k.out - dt * 2.6); if (tossT >= 0) tossT += dt;
    if (k.sit > 0.003) {      // hips on the seat, back against the rest, feet flat on the ground
      const e = k.sit, y = seat.y - seat.b.y; o.drop(0, -(0.93 - y - 0.1) * e, 0); o.bend('Pelvis', 1, 0, 0, -0.12 * e); o.bend('Spine', 1, 0, 0, (-0.04 + Math.sin(Math.PI * e) * 0.5) * e); o.bend('Neck', 1, 0, 0, 0.1 * e); const look = clamp(wrap(game.yaw - P.h), -1, 1) * e; o.bend('Neck', 0, 1, 0, look * 0.35); o.bend('Head', 0, 1, 0, look * 0.4);
      const f = 0.42 - T.seat.back * 0; o.foot(0, o.at(0.12, 0.09, f + 0.06 - (1 - e) * 0.36, v1), 0, smooth(0, 0.35, e), 0.2); o.foot(1, o.at(-0.12, 0.09, f - 0.02 - (1 - e) * 0.36, v1), 0, smooth(0, 0.35, e), 0.2);
      if (!combat.longGun() && talk.t < 0) { o.armTo(1, KNEE_R, e); o.armTo(0, KNEE_L, e); }
    }
    if (k.out > 0.003) { const e = smooth(0, 0.8, k.out); o.bend('Spine', 1, 0, 0, 0.22 * e); o.armTo(1, OUT_R, e); o.armTo(0, OUT_L, e); }      // the arms follow the throw and come down
    if (held) carry(dt, o);
    const w = talk.t >= 0 && !M.mode ? smooth(0, 0.25, talk.t) * smooth(T.talk.wave, T.talk.wave - 0.35, talk.t) : 0;
    if (w > 0.003) { const i = talk.arm; o.bend('Head', 1, 0, 0, Math.sin(talk.t * 5) * 0.1 * w); if (i >= 0 && !talk.rude) { o.armTo(i, i ? WAVE_R : WAVE_L, w); o.bend(i ? 'R_Forearm' : 'L_Forearm', 0, 0, 1, Math.sin(talk.t * 13) * 0.24 * w); } else if (i >= 0) { o.bend('Spine1', 1, 0, 0, 0.12 * w); o.armTo(i, i ? POINT_R : POINT_L, w); o.bend(i ? 'R_Forearm' : 'L_Forearm', 1, 0, 0, Math.max(0, Math.sin(talk.t * 11)) * -0.2 * w); } }
  });
  function carry(dt, o) {
    const b = held, S = b.it.size, u = M.mode === 'lift' ? smooth(T.pick.down, T.pick.down + T.pick.up, M.t) : 1, w = tossT < 0 ? 0 : smooth(0, T.toss.wind, tossT), low = player.low;
    o.bend('Spine', 1, 0, 0, 0.3 * k.reach - 0.07 * u + (tossT >= 0 ? -0.2 * w : 0)); if (tossT >= 0) o.bend('Spine1', 1, 0, 0, -0.14 * w);
    // against the belly; for a throw it goes up beside the head first
    const hz = S[2] / 2 + 0.2; o.at(0, (1.06 - 0.42 * low) + w * 0.62, hz - w * 0.12, grip); o.at(0, 0, 1, v1).sub(o.at(0, 0, 0, v2)); gripQ.setFromAxisAngle(Y, Math.atan2(v1.x, v1.z)); if (w) gripQ.multiply(q1.setFromAxisAngle(v3.set(1, 0, 0), -0.7 * w));
    const p = b.root.position; if (u < 1) { p.lerpVectors(from.p, grip, u); p.y += Math.sin(Math.PI * u) * 0.06; b.root.quaternion.slerpQuaternions(from.q, gripQ, u); } else { p.copy(grip); b.root.quaternion.copy(gripQ); }
    // a palm on each side, a little below the middle, fingers forward and under
    const e = M.mode === 'lift' ? smooth(0, T.pick.down * 0.9, M.t) : 1, dy = -Math.min(0.1, S[1] * 0.25), bx = o.left.x, bz = o.left.z;
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, r = S[0] / 2 + 0.035; v1.set(p.x + bx * s * r - o.fwd.x * 0.1, p.y + dy, p.z + bz * s * r - o.fwd.z * 0.1); v2.set(bx * s * 0.8, -0.8, bz * s * 0.8).addScaledVector(o.fwd, -0.35); v3.copy(o.fwd); v3.x -= bx * s * 0.15; v3.z -= bz * s * 0.15; v3.y = -0.3; v4.set(0, 1, 0).addScaledVector(o.fwd, 0.3); o.hand(i, v1, e, v2, v3, v4); }
    if (tossT >= T.toss.wind) { tossT = -1; letGo(T.toss.speed); k.out = 1; }
  }

  /* ---------- the frame */
  /** while the controls are read: bending down for something uses the crouch */
  function before(dt, I) { if (M.mode === 'lift' && M.t < T.pick.down + 0.12) I.crouch = Math.max(I.crouch || 0, 0.9); if (held) I.sprint = false; }
  let slow = 0, seatNear = false, person = -1;
  function update(dt) {
    clock += dt; if (held && (!moves.foot() || P.swim || (M.mode && M.mode !== 'lift' && M.mode !== 'dodge') || combat.state.weapon !== 'fists')) { tossT = -1; if (combat.state.weapon !== 'fists') was = 'fists'; letGo(0); if (M.mode === 'lift') M.mode = ''; }
    for (let i = loose.length - 1; i >= 0; i--) { const b = loose[i]; if (b.state === 'fly') fly(b, Math.min(dt, 0.04)); else if (b.state === 'sunk') { b.t += dt; b.root.position.y -= dt * 0.7; if (b.t > 3) b.root.visible = false; } if (b !== held && b.state !== 'fly' && (b.root.position.x - P.x) ** 2 + (b.root.position.z - P.z) ** 2 > T.loose.home ** 2 && (b.it.o.x - P.x) ** 2 + (b.it.o.z - P.z) ** 2 > T.loose.home ** 2) home(b); }
    if (M.mode !== 'sit' && k.sit > 0) k.sit = Math.max(0, k.sit - dt * 3); converse(dt); slow -= dt; if (slow > 0) return; slow = 0.12; near = findThing() ? NAMES[spot.it.o.t] : null; seatNear = !!findSeat(); person = findPerson();
  }

  moves.actors.push(() => M.mode === 'sit' || seatNear ? sit() : false); moves.jumps.push(() => { if (M.mode !== 'sit') return false; rise(); return true; });
  moves.prompts.push(() => (M.mode === 'sit' ? 'Stand up' : seatNear ? 'Sit down' : null));
  moves.keysOf.push((c) => {
    if (c === 'KeyG') { if (held) { drop(); return true; } return pick(); }
    if (c === 'KeyY') { speak(false); return true; } if (c === 'KeyU') { speak(true); return true; } return false;
  });
  moves.button({ id: 'pick', key: 'G', label: () => (held ? 'Drop' : 'Pick up'), show: () => held || near, down: () => moves.key('KeyG') });
  moves.button({ id: 'toss', key: 'Click', label: 'Throw', show: () => held && !M.mode, down: toss });
  moves.button({ id: 'greet', key: 'Y', label: 'Greet', show: () => person >= 0 && !held && !M.low, down: () => moves.key('KeyY') });
  moves.button({ id: 'provoke', key: 'U', label: 'Provoke', show: () => person >= 0 && !held && !M.low, down: () => moves.key('KeyU') });
  return { T, k, things, loose, benches, ready, before, update, pick, drop, toss, sit, speak, get held() { return held; }, get near() { return near; }, eye(t) { t.y -= 0.42 * k.sit; } };
}
