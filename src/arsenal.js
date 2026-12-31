// ARSENAL - the heavier things: a molotov that leaves the ground burning, a rocket, and the view through a rifle scope.
// combat.js decides when a shot goes off and hands it over through combat.launch.
import * as THREE from 'three';
import { weaponMesh } from './people.js';

const T = {
  bottles: 3, throwMax: 26, patches: 5, patch: 2.7, burnFor: 9, harm: 15, own: 7, tick: 0.3, carIn: 1.1,
  rockets: 3, rocket: 62, rocketLife: 4,
  zoom: 11, near: 24, sway: 0.0026, steady: 0.0009,
};
const R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createArsenal({ scene, combat, blast, player, life, city, ground, audio, mobile, camera, game, car, aimState, moves, suit, craft, say, places }) {
  const P = player.state, far = [0, -500, 0];
  /* ---------- bottles */
  const bottles = Array.from({ length: T.bottles }, () => { const m = weaponMesh('molotov'); m.position.set(...far); scene.add(m); return { m, t: 0, on: false, vx: 0, vy: 0, vz: 0 }; });
  const glowTex = (() => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 70; i++) { const a = R(0, 6.3), r = Math.sqrt(Math.random()) * 42, s = R(8, 22), x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, G = g.createRadialGradient(x, y, 0, x, y, s); G.addColorStop(0, `rgba(255,${R(110, 190) | 0},50,.34)`); G.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = G; g.fillRect(0, 0, 128, 128); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const patches = Array.from({ length: T.patches }, () => { const m = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 })); m.position.set(...far); m.renderOrder = 3; scene.add(m); return { m, on: false, x: 0, y: 0, z: 0, t: 0, due: 0, tick: 0, car: null, carT: 0 }; });
  let nextPatch = 0, nextBottle = 0, nextRocket = 0;
  function light(x, y, z, mate = false) {      // the ground here burns for a while
    const p = patches[nextPatch]; nextPatch = (nextPatch + 1) % patches.length; Object.assign(p, { on: true, mate, x, y, z, t: T.burnFor, due: 0, tick: 0, car: null, carT: 0 }); p.m.position.set(x, y + 0.03, z); p.m.rotation.y = R(0, 6.3);
    blast.scorch(x, y, z, 5.4); audio.glass?.(); audio.impact(0.6); life.scare(x, z, 35); combat.alert();
    for (let i = 0; i < (mobile ? 12 : 20); i++) { const a = R(0, 6.3), s = R(1, 5); blast.puff(x, y + 0.3, z, { life: R(0.35, 0.8), vx: Math.cos(a) * s, vy: R(1, 3.5), vz: Math.sin(a) * s, s0: R(0.5, 0.9), s1: R(1.2, 2.2), heat: R(0.9, 1.2) }); }
  }
  const dir = new THREE.Vector3(), at = new THREE.Vector3(), to = new THREE.Vector3();
  function lob(from, target, mate = false) {
    const b = bottles[nextBottle]; nextBottle = (nextBottle + 1) % bottles.length; const dx = target.x - from.x, dz = target.z - from.z, d0 = Math.hypot(dx, dz) || 1, d = clamp(d0, 2.5, T.throwMax), t = 0.35 + d / 19, y0 = from.y + 0.2, yt = d0 > T.throwMax ? ground.heightAt(from.x + dx / d0 * d, from.z + dz / d0 * d) : target.y;
    b.on = true; b.mate = mate; b.t = 6; b.m.position.set(from.x, y0, from.z); b.vx = dx / d0 * d / t; b.vz = dz / d0 * d / t; b.vy = (yt - y0) / t + 4.9 * t; if (!mate) player.punch(); audio.punch?.();
  }
  function flyBottles(dt) {
    for (const b of bottles) {
      if (!b.on) continue; const p = b.m.position; b.t -= dt; const len = Math.hypot(b.vx, b.vy, b.vz) * dt; dir.set(b.vx, b.vy, b.vz).normalize(); at.copy(p);
      const h = combat.cast(at, dir, Math.max(0.42, len)); p.addScaledVector(dir, Math.min(len, h.t)); b.vy -= 9.8 * dt; b.m.rotation.x += dt * 11; b.m.rotation.z += dt * 2;
      if (Math.random() < dt * 45) blast.puff(p.x, p.y + 0.1, p.z, { life: 0.3, vx: b.vx * 0.3, vy: 0.6, vz: b.vz * 0.3, s0: 0.22, s1: 0.4, heat: 1.1 });
      const g = ground.heightAt(p.x, p.z);
      if (p.y < g + 0.08 || (h.kind && h.t <= len + 0.02) || b.t < 0) { b.on = false; const back = h.kind === 'wall' || h.kind === 'car' ? 0.35 : 0, x = p.x - dir.x * back, z = p.z - dir.z * back; let y = ground.heightAt(x, z); const roof = ground.roofAt?.(x, z) || 0; if (roof > 2.5 && p.y > roof - 0.6) y = roof; b.m.position.set(...far); if (city.isWater(x, z) && y < 0) { for (let i = 0; i < 6; i++) craft?.puff(x, -0.3, z, 1, 1); } else light(x, y, z, b.mate); }
    }
  }
  function burn(dt) {
    for (const p of patches) {
      if (!p.on) continue; p.t -= dt; if (p.t <= 0) { p.on = false; p.m.position.set(...far); continue; }
      const k = Math.min(1, p.t / 2.2) * Math.min(1, (T.burnFor - p.t) / 0.35 + 0.3), r = T.patch * (0.7 + 0.3 * k); p.m.scale.setScalar(r * 2.5); p.m.material.opacity = k * R(0.45, 0.6);
      p.due += dt * (mobile ? 22 : 44) * k; while (p.due > 1) { p.due--; const a = R(0, 6.3), q = Math.sqrt(Math.random()) * r * 0.85, hot = Math.random() < 0.82; blast.puff(p.x + Math.cos(a) * q, p.y + R(0.12, 0.3), p.z + Math.sin(a) * q, hot ? { life: R(0.5, 0.95), vy: R(1.1, 2.8) * (1.25 - q / r * 0.7), s0: R(0.6, 1), s1: R(0.8, 1.5), heat: R(0.95, 1.25) } : { life: R(1.4, 2.4), vx: R(-0.2, 0.4), vy: R(1.2, 2), s0: 0.6, s1: R(1.6, 2.6), heat: 0.1 }); }
      p.tick -= dt; if (p.tick > 0) continue; p.tick = T.tick; const r2 = r * r;
      for (let i = 0; i < life.walkers.length; i++) { const w = life.walkers[i]; if (w.dead || w.w.dead) continue; const dx = w.x - p.x, dz = w.z - p.z, d2 = dx * dx + dz * dz; if (d2 < r2 && Math.abs((w.y || 0) - p.y) < 2) { const d = Math.sqrt(d2) || 1; combat.hurtWalker(i, T.harm, dx / d * 0.4, dz / d * 0.4, false); } }
      for (const a of combat.actors) if (a.active && a.alive && !(p.mate && a.kind === 'crew')) { const dx = a.x - p.x, dz = a.z - p.z, d2 = dx * dx + dz * dz; if (d2 < r2 && Math.abs(a.y - p.y) < 2) { const d = Math.sqrt(d2) || 1; combat.hurtActor(a, T.harm * (a.kind === 'crew' ? 0.3 : 1), dx / d * 0.4, dz / d * 0.4, false); } }
      if (!p.mate && game.mode === 'foot' && !suit.on && (P.x - p.x) ** 2 + (P.z - p.z) ** 2 < r2 && Math.abs(P.y - p.y) < 1.5) combat.hurt(T.own, p.x, p.z);
      let c = null; for (const q of life.cars) if (!q.wreck && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r + 1.3) ** 2) { c = q; break; }
      if (c) { p.carT = p.car === c ? p.carT + T.tick : 0; p.car = c; if (p.carT > T.carIn) { blast.ignite(c); p.carT = -99; } }
      else if (!p.own && (car.state.x - p.x) ** 2 + (car.state.z - p.z) ** 2 < (r + 1.2) ** 2) { p.carT += T.tick; if (p.carT > T.carIn * 2) { blast.ignite(null, car); p.carT = -99; } }
    }
  }

  /* ---------- rockets */
  const shell = (() => { const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color: '#4c5238', roughness: 0.6 }), dark = new THREE.MeshStandardMaterial({ color: '#23251f', roughness: 0.7, side: THREE.DoubleSide }); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 12).rotateX(Math.PI / 2), body), new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 12).rotateX(Math.PI / 2).translate(0, 0, 0.34), dark)); for (let i = 0; i < 4; i++) g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.12).translate(0.08, 0, 0).rotateX(Math.PI / 2).rotateZ(i * Math.PI / 2).translate(0, 0, -0.22), dark)); return g; })();
  const rockets = Array.from({ length: T.rockets }, () => { const m = shell.clone(); m.position.set(...far); scene.add(m); return { m, on: false, t: 0, v: 0, d: new THREE.Vector3(), due: 0 }; });
  function rocket(from, d, mate = false, aim = null) { const r = rockets[nextRocket]; nextRocket = (nextRocket + 1) % rockets.length; r.on = true; r.mate = mate; r.aim = aim; r.t = T.rocketLife; r.v = 22; r.d.copy(d); r.due = 0; r.m.position.copy(from); r.m.quaternion.setFromUnitVectors(dir.set(0, 0, 1), d);
    for (let i = 0; i < 9; i++) blast.puff(from.x - d.x * 1.3, from.y - d.y, from.z - d.z * 1.3, { life: R(0.5, 1.3), vx: -d.x * R(2, 7) + R(-0.6, 0.6), vy: R(0, 0.8), vz: -d.z * R(2, 7) + R(-0.6, 0.6), s0: 0.35, s1: R(1, 1.9), heat: i < 3 ? 1 : 0.05 }); }
  // does this step pass through a parked boat or aircraft? Its own size, measured once: a rocket must not go off beside a small one
  const inv = new THREE.Matrix4(), ray = new THREE.Ray(), hitAt = new THREE.Vector3();
  function through(k, from, d, len) {
    const o = k.object3D; if (!o) return -1; o.updateMatrixWorld(); inv.copy(o.matrixWorld).invert(); if (!k.bulk) { k.bulk = new THREE.Box3(); const b = new THREE.Box3(), m = new THREE.Matrix4(); o.traverseVisible((q) => { if (!q.isMesh || !q.geometry) return; q.geometry.boundingBox || q.geometry.computeBoundingBox(); k.bulk.union(b.copy(q.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, q.matrixWorld))); }); }
    ray.origin.copy(from).applyMatrix4(inv); ray.direction.copy(d).transformDirection(inv); if (k.bulk.containsPoint(ray.origin)) return 0; if (!ray.intersectBox(k.bulk, hitAt)) return -1; const t = hitAt.distanceTo(ray.origin); return t <= len ? t : -1;
  }
  function flyRockets(dt) {
    for (const r of rockets) {
      if (!r.on) continue; r.t -= dt; r.v = Math.min(T.rocket, r.v + dt * 150); const p = r.m.position, len = r.v * dt; at.copy(p); if (r.aim) { const q = r.aim; if (!q.alive) r.aim = null; else { to.set(q.x - p.x, q.y + 1.15 - p.y, q.z - p.z); const w = to.length(), t = w / r.v; to.x += (q.vx || 0) * t; to.y += (q.vy || 0) * t; to.z += (q.vz || 0) * t; r.d.lerp(to.normalize(), Math.min(1, dt * 7)).normalize(); r.m.quaternion.setFromUnitVectors(dir.set(0, 0, 1), r.d); } } const h = combat.cast(at, r.d, Math.max(0.42, len)), hit = h.kind && h.t <= len; let c = hit ? h.car : null, boom = hit || r.t <= 0; const go = hit ? h.t : len; p.addScaledVector(r.d, go);
      r.due += go; while (r.due > 0.55) { r.due -= 0.55; blast.puff(p.x - r.d.x * r.due, p.y - r.d.y * r.due, p.z - r.d.z * r.due, Math.random() < 0.45 ? { life: 0.16, vy: 0.1, s0: 0.3, s1: 0.5, heat: 1.2 } : { life: R(0.8, 1.5), vy: 0.2, s0: 0.3, s1: R(0.8, 1.3), heat: 0 }); }
      if (!boom && craft?.list) for (const k of craft.list) { if (k.gone > 0 || k === craft.active || (k.state.x - at.x) ** 2 + (k.state.z - at.z) ** 2 > 1600) continue; const t = through(k, at, r.d, go); if (t >= 0) { p.copy(at).addScaledVector(r.d, t); boom = true; break; } }
      if (p.y < -0.2 && city.isWater(p.x, p.z)) boom = true;
      if (boom) { r.on = false; const x = p.x - r.d.x * 0.3, y = p.y, z = p.z - r.d.z * 0.3; p.set(...far); if (hit && h.kind === 'craft') combat.others.hurt(h.thing, 190, r.d); if (c && !c.wreck && life.cars.includes(c)) blast.blowUp({ car: c, mate: r.mate }); blast.explode(x, z, { by: c, y, mate: r.mate }); }
    }
  }
  combat.launch = (kind, from, d) => (places()?.inside ? (combat.give(kind, 1), say('Not in here.')) : kind === 'launcher' ? rocket(from, d) : lob(from, d));

  /* ---------- the scope: the eye goes to the glass, the world comes closer */
  const glass = typeof document === 'undefined' ? null : document.createElement('div'); let k = 0, held = 0, zoom = T.zoom, on = false, clock = 0, kick = 0;
  if (glass) { glass.id = 'scope'; const css = document.createElement('style'); css.textContent = `#scope{position:fixed;inset:0;z-index:0;display:none;pointer-events:none;background:radial-gradient(circle at 50% 50%,transparent 0,transparent min(41vh,41vw),rgba(4,5,6,.55) min(42.4vh,42.4vw),#040506 min(44vh,44vw))}#scope.on{display:block}
    #scope::before,#scope::after{content:"";position:absolute;left:50%;top:50%;translate:-50% -50%}#scope::before{width:min(84vh,84vw);height:1.5px;background:linear-gradient(90deg,#0b0c0e 0 33%,rgba(11,12,14,.75) 33% 48.6%,transparent 48.6% 51.4%,rgba(11,12,14,.75) 51.4% 67%,#0b0c0e 67%)}#scope::after{height:min(84vh,84vw);width:1.5px;background:linear-gradient(#0b0c0e 0 33%,rgba(11,12,14,.75) 33% 48.6%,transparent 48.6% 51.4%,rgba(11,12,14,.75) 51.4% 67%,#0b0c0e 67%)}
    #scope i{position:absolute;left:50%;top:50%;width:4px;height:4px;border-radius:9px;translate:-50% -50%;background:#e2401f;box-shadow:0 0 5px #e2401f}body.scoped #cross,body.scoped #top,body.scoped #keys,body.scoped #say{opacity:0}body.scoped #bottom,body.scoped #moves{z-index:3}`; document.head.append(css); glass.append(document.createElement('i')); document.body.append(glass); }
  function sight(dt) {
    const want = game.mode === 'foot' && !suit.on && aimState.held && combat.WEAPONS[combat.state.weapon].scope && !combat.state.dead && !P.down && !P.swim && !(moves.inCover && moves.cover.peek < 0.8) && (!moves.mode || moves.inCover) && !combat.reloading;
    k = clamp(k + (want ? dt : -dt) / 0.16, 0, 1); held = want && k >= 1 ? 0.2 : held - dt; const now = want ? k >= 1 : on && held > 0; kick *= Math.exp(-dt * 6);
    if (now !== on) { on = now; glass?.classList.toggle('on', on); document.body.classList.toggle('scoped', on); player.setVisible(!on && game.view === 'third'); api.cut = true; if (on) { zoom = T.zoom; audio.click?.(); } } combat.scoped = on;
  }
  /** after the normal camera: true when the scope has taken it */
  function view(dt) {
    if (!on) { if (api.cut) { api.cut = false; return 'cut'; } return ''; } clock += dt; const s = P.speed > 0.3 ? T.sway * 3 : player.low > 0.5 ? T.steady : T.sway, y = game.yaw + Math.sin(clock * 0.9) * s + Math.sin(clock * 2.3) * s * 0.3, q = game.pitch + Math.sin(clock * 1.35 + 1) * s * 0.8, cp = Math.cos(q);
    camera.position.set(P.x + Math.sin(game.yaw) * 0.3, P.y + player.eyeHeight + 0.02, P.z + Math.cos(game.yaw) * 0.3); camera.lookAt(camera.position.x + Math.sin(y) * cp, camera.position.y - Math.sin(q), camera.position.z + Math.cos(y) * cp); camera.fov = zoom; camera.updateProjectionMatrix(); return 'on';
  }
  addEventListener('wheel', (e) => { if (on) zoom = clamp(zoom + Math.sign(e.deltaY) * 3, 5, T.near); }, { passive: true });

  const api = { bottles, patches, rockets, light, view, /** for the crew: spares you and them */ mate(kind, from, to, aim) { if (kind === 'launcher') rocket(from, to, true, aim); else lob(from, to, true); }, cut: false, get scoped() { return on; }, get look() { return on ? zoom / 58 : 1; },
    update(dt) { sight(dt); flyBottles(dt); burn(dt); flyRockets(dt); },
    clear() { for (const p of patches) { p.on = false; p.m.position.set(...far); } for (const b of [...bottles, ...rockets]) { b.on = false; b.m.position.set(...far); } } };
  return api;
}
