// The tank's own business: a turret that follows your view, the cannon, and cars that end up underneath. The model is in oddities.js, how it drives in physics.js.
import * as THREE from 'three';
import { FLEET } from './fleet.js';

const T = { slew: 1.5, reload: 1.5, speed: 150, reach: 170, near: 9, squash: .34 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createTank({ scene, car, player, city, life, blast, audio, fx, say = () => {} }) {
  const N = 4, shells = new THREE.InstancedMesh(new THREE.SphereGeometry(.11, 8, 6).scale(1, 1, 5), new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }), N), flash = new THREE.Mesh(new THREE.IcosahedronGeometry(.6, 1), new THREE.MeshBasicMaterial({ color: '#ffc676', transparent: true, opacity: .9, depthWrite: false, toneMapped: false }));
  shells.name = 'tank shell'; flash.name = 'tank flash'; shells.visible = flash.visible = false; shells.frustumCulled = flash.frustumCulled = false; scene.add(shells, flash);
  let held = false, wait = 0, yaw = 0, on = false, left = 0, right = 0, h0 = 0, lit = 0, next = 0; const D = new THREE.Object3D(), v = new THREE.Vector3(), M = { x: 0, y: 0, z: 0 };
  const live = Array.from({ length: N }, () => ({ on: false, p: new THREE.Vector3(), d: new THREE.Vector3(), far: 0, by: null }));
  const api = { get ready() { return wait <= 0; }, get yaw() { return yaw; }, get active() { return on; }, shots: 0, crushed: 0, trigger(x) { held = !!x; }, update, fireFrom, muzzle };

  function launch(p, d, by) {
    const S = live[next = (next + 1) % N]; S.on = true; S.p.copy(p); S.d.copy(d).normalize(); S.far = 0; S.by = by; flash.position.copy(p); flash.scale.setScalar(1.6); flash.visible = true; lit = .09; life.scare(p.x, p.z, 45);
    const away = Math.hypot(p.x - (by ? player.state.x : p.x), p.z - (by ? player.state.z : p.z)); audio.explosion?.(6 + away); fx.shake = Math.max(fx.shake, .8 - away / 60);
  }
  function fire(aim, pitch) {
    const kit = car.kit; wait = T.reload; api.shots++; kit.turret.updateWorldMatrix(true, false); v.fromArray(kit.muzzle); kit.turret.localToWorld(v);
    // the barrel points where you look, low enough to meet the ground somewhere in front
    const y = clamp(.045 - pitch * .55, -.35, .3), a = car.state.h + yaw; D.position.set(Math.sin(a) * Math.cos(y), Math.sin(y), Math.cos(a) * Math.cos(y)); launch(v, D.position, null); kit.recoil = .42;
  }
  /** where the end of the barrel of a street tank is, and which way it points. t: what life.spawnCar gave you, or the car itself */
  function muzzle(t) {
    const c = t?.car || t, O = FLEET.tank.odd, h = c.h, a = h + (c.turret || 0), x = c.x + Math.sin(h) * O.turretAt[2] + Math.sin(a) * O.muzzle[2], z = c.z + Math.cos(h) * O.turretAt[2] + Math.cos(a) * O.muzzle[2], y = city.heightAt(c.x, c.z) + (c.lift || 0) + O.turretAt[1] + O.muzzle[1];
    const up = c.aim ? clamp(Math.atan2(c.aim.y - y, Math.hypot(c.aim.x - x, c.aim.z - z)), -.3, .45) : 0; return { x, y, z, dir: { x: Math.sin(a) * Math.cos(up), y: Math.sin(up), z: Math.cos(a) * Math.cos(up) } };
  }
  /** a street tank shoots along its barrel: flash, sound, shell and blast. Gives back where from, or null if it is a wreck. How often is up to whoever commands it */
  function fireFrom(t) { const c = t?.car || t; if (!c || c.wreck || c.type !== 'tank') return null; const m = muzzle(c); launch(m, m.dir, c); return m; }
  function fly(S, dt) {      // in short steps, so nothing is thinner than one
    const { p, d, by } = S, P = player.state, own = car.state;
    for (let go = Math.min(T.speed * dt, 12); go > 0; go -= .8) {
      const s = Math.min(.8, go); p.addScaledVector(d, s); d.y -= .0016 * s; S.far += s; let hit = S.far > T.reach || p.y <= city.heightAt(p.x, p.z) + .1;
      if (!hit && city.resolveCircle(p.x, p.z, .15).hit && p.y < Math.max(3.2, city.roofAt?.(p.x, p.z) || 0)) hit = true;
      if (!hit && p.y < 3) for (const c of life.cars) if (c !== by && Math.abs(c.x - p.x) < 5 && Math.abs(c.z - p.z) < 5 && Math.hypot(c.x - p.x, c.z - p.z) < c.len * .42 && p.y < c.tall + .3) { hit = true; break; }
      if (!hit && by && (Math.hypot(P.x - p.x, P.z - p.z) < 1 && Math.abs(p.y - (P.y || 0) - 1) < 1.3 || p.y < (car.kit.tall || 1.4) + .3 && Math.hypot(own.x - p.x, own.z - p.z) < car.length * .42)) hit = true;
      if (hit) { S.on = false; blast.explode(p.x - d.x * .4, p.z - d.z * .4, { by, y: p.y, foe: !!by }); return; }
    }
  }
  function update(dt, driving, view, pitch) {
    let n = 0; for (const S of live) { if (S.on) fly(S, dt); if (S.on) { D.position.copy(S.p); D.lookAt(v.copy(S.p).add(S.d)); D.updateMatrix(); shells.setMatrixAt(n++, D.matrix); } } shells.count = n; shells.visible = n > 0; if (n) shells.instanceMatrix.needsUpdate = true; if (lit > 0 && (lit -= dt) <= 0) flash.visible = false; wait = Math.max(0, wait - dt);
    for (const c of life.cars) if (c.crushed) { c.crushed = false; if (c.squash) continue; life.crush(c, T.squash); api.crushed++; if (Math.hypot(c.x - player.state.x, c.z - player.state.z) < 40) { audio.impact(1); audio.glass?.(); fx.shake = Math.max(fx.shake, .5); } }
    const kit = car.kit; life.heavy = kit.turret && driving && Math.abs(car.state.speed) > .4 ? car.state : null; if (!kit.turret) { on = held = false; return; }
    const s = car.state; if (!on) { on = true; yaw = 0; h0 = s.h; }
    const turn = wrap(s.h - h0); h0 = s.h; left += s.speed * dt - turn * 1.33; right += s.speed * dt + turn * 1.33; kit.roll(left, right);
    if (driving) { yaw = wrap(yaw - turn * .85); const want = wrap(view - s.h), gap = wrap(want - yaw); yaw = wrap(yaw + clamp(gap, -T.slew * dt, T.slew * dt)); if (held && wait <= 0) fire(view, pitch); } else held = false;
    kit.recoil = (kit.recoil || 0) * Math.exp(-dt * 5); kit.turret.rotation.y = yaw; kit.turret.position.z = kit.turretZ - Math.cos(yaw) * kit.recoil * .3; kit.turret.position.x = -Math.sin(yaw) * kit.recoil * .3;
  }
  return api;
}
