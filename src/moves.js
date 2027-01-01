// MOVES - what the body can do besides walk: crouch, slide, dodge, block, take cover, quiet takedowns.
// main.js asks here first for keys and prompts; player.mover carries the body, player.layers pose it.
import * as THREE from 'three';
import { FLEET } from './fleet.js';

const T = {
  slide: { from: 3.6, dist: 4.8, time: 0.85, rest: 0.5 },
  dodge: { dist: 2.5, time: 0.42, safe: 0.36, rest: 0.25 },
  block: { left: 0.14, perfect: 0.24 },
  cover: { reach: 1.35, gap: 0.3, speed: 1.35, lean: 0.34, tall: 1.75, leave: 0.22 },
  takedown: { reach: 1.7, time: 1.5, close: 0.22, let: 1.12 },
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));

/* arm poses: hand from its shoulder, elbow direction, fingers, thumb; x = left, y = up, z = forward */
const mirror = (a) => a.map((v, i) => (i % 3 === 0 ? -v : v));
const BLOCK_R = [0.05, 0.07, 0.25, -0.5, -1, 0.1, 0.3, 0.92, 0.1, 0.85, -0.2, -0.3], BLOCK_L = mirror([0.09, 0.0, 0.2, -0.5, -1, 0.1, 0.3, 0.92, 0.1, 0.85, -0.2, -0.3]);
const BAT_R = [0.1, 0.02, 0.36, -0.7, -0.9, 0, 0.15, 0.25, 0.95, 1, 0.12, -0.05], BAT_L = [-0.02, 0.05, 0.4, 0.7, -0.9, 0, 0, 0.9, 0.3, -0.9, 0, 0.3];
const READY_R = [0.04, -0.2, 0.2, -0.75, -1, -0.15, 0.12, 0.98, 0.16, 0.5, -0.1, 0.8], WALL_L = [0.13, -0.42, -0.02, 0.5, -0.2, -0.8, 0.1, -1, 0.05, 0.2, 0.05, 1];
const HUG_R = [0.2, 0.05, 0.34, -0.9, -0.5, 0, 0.95, 0.15, -0.2, 0, 0.9, 0.2], HUG_L = [-0.05, 0.12, 0.3, 0.6, -0.8, 0, -0.35, 0.75, 0.45, 0.2, 0.3, -0.9];
const CLUTCH_R = [0.14, 0.07, 0.17, -0.6, -0.9, 0.1, 0.7, 0.6, -0.1, 0.2, 0.3, -0.9], CLUTCH_L = mirror(CLUTCH_R);

export function createMoves(g) {
  const { scene, player, city, life, combat, audio, say, game, car, camera, mobile, suit } = g;
  const P = player.state, k = { slide: 0, dodge: 0, block: 0, cover: 0, blind: 0, lean: 0, grab: 0 }, layers = [], movers = {}, buttons = [];
  const M = { mode: '', t: 0, low: false, block: false, rest: 0, aiming: false, since: 9 };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
  const foot = () => game.mode === 'foot' && !suit.on && !P.down && !combat.state.dead, free = () => foot() && !M.mode;
  const buzz = (n) => g.buzz?.(n), melee = () => !!combat.WEAPONS[combat.state.weapon]?.melee;

  /* ---------- what is solid for a person: the city and everything parked or standing in it */
  const push = { x: 0, z: 0, hit: false, nx: 0, nz: 0, car: null };
  function boxPush(x, z, r, cx, cz, h, w, l) {
    const dx = x - cx, dz = z - cz; if (dx * dx + dz * dz > (l / 2 + r + 0.6) ** 2) return false;
    const s = Math.sin(h), c = Math.cos(h), lx = dx * c - dz * s, lz = dx * s + dz * c, R = 0.18, qx = Math.abs(lx) - w / 2 + R, qz = Math.abs(lz) - l / 2 + R; if (qx > R + r || qz > R + r) return false;
    const sx = lx < 0 ? -1 : 1, sz = lz < 0 ? -1 : 1; let d, ax = 0, az = 0; if (qx > 0 && qz > 0) { d = Math.hypot(qx, qz) || 1; ax = sx * qx / d; az = sz * qz / d; } else if (qx > qz) { d = qx; ax = sx; } else { d = qz; az = sz; }
    const pen = R + r - d; if (pen <= 1e-5) return false;
    push.nx = ax * c + az * s; push.nz = az * c - ax * s; push.x = x + push.nx * (pen + 1e-4); push.z = z + push.nz * (pen + 1e-4); push.hit = true; return true;
  }
  const carSize = (c) => FLEET[c.type]?.size;
  function carAt(x, z, r) {
    const s = car.state; if (!g.places()?.carAway && Math.abs(s.speed) < 2 && game.mode === 'foot') { const z0 = carSize(car); if (boxPush(x, z, r, s.x, s.z, s.h, z0?.x || 1.9, z0?.z || 4.4)) { push.car = car; return push; } }
    for (let i = 0; i < life.cars.length; i++) { const c = life.cars[i]; if (c.lost || Math.abs(c.v || 0) > 1.5 || c.lift > 0.4) continue; if (boxPush(x, z, r, c.x, c.z, c.h, c.wid || 1.9, c.len || 4.5)) { push.car = c; return push; } }
    return null;
  }
  /** the city's own answer, or a standing car when nothing else is in the way */
  function resolve(x, z, r) { const c = city.resolveCircle(x, z, r); if (c.hit) return c; return (P.y < 1.2 && carAt(x, z, r)) || c; }

  /* ---------- crouch, slide */
  function crouch(on = !M.low) { M.low = !!on; if (!on && M.mode === 'cover' && !cover.tall) leaveCover(); }
  function slide() { M.mode = 'slide'; M.t = 0; M.v = P.speed; M.dx = Math.sin(P.h); M.dz = Math.cos(P.h); M.hit = null; audio.land?.(0.5); buzz(12); }
  movers.slide = (dt, ctl, yaw, world, A) => {
    const S = T.slide, was = M.t; M.t += dt; const at = (t) => 1 - (1 - clamp(t / S.time, 0, 1)) ** 2.1, d = (at(M.t) - at(was)) * S.dist, c = world.resolveCircle(P.x + M.dx * d, P.z + M.dz * d, 0.35), wet = world.isWater(c.x, c.z), drop = world.heightAt(c.x, c.z) - P.y;
    const got = (c.x - P.x) * M.dx + (c.z - P.z) * M.dz; if (!wet && drop < 0.5) { P.x = c.x; P.z = c.z; }
    P.y = Math.max(world.heightAt(P.x, P.z), P.y - 9 * dt); A.gy = P.y; P.speed = d / dt; A.vx = M.dx * P.speed; A.vz = M.dz * P.speed; A.hang = 0;
    if (Math.random() < dt * 40) g.dust?.(P.x + M.dx * 0.4, P.y + 0.05, P.z + M.dz * 0.4);
    for (let i = 0; i < life.walkers.length; i++) { const w = life.walkers[i]; if (w.down > 0 || w.dead || (w.x - P.x) ** 2 + (w.z - P.z) ** 2 > 0.7) continue; combat.hurtWalker(i, 8, M.dx, M.dz); audio.impact(0.4); }
    for (const a of combat.actors) if (a.active && a.alive && !a.w.down && a.kind !== 'crew' && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 0.8) { combat.hurtActor(a, 12, M.dx, M.dz); audio.impact(0.4); }
    if (M.t >= S.time || got < d * 0.4 || wet || drop < -0.6) { M.mode = ''; M.low = true; M.rest = S.rest; A.vx *= 0.4; A.vz *= 0.4; }
  };
  layers.push((dt, o) => {      // on the hip: one leg out in front, the other folded, a hand on the ground behind
    const e = k.slide; if (e < 0.003) return;
    o.drop(0, -0.6 * e, -0.12 * e); o.bend('Pelvis', 1, 0, 0, -0.35 * e); o.bend('Pelvis', 0, 0, 1, 0.16 * e); o.bend('Spine1', 1, 0, 0, -0.1 * e); o.bend('Neck', 1, 0, 0, 0.25 * e);
    o.foot(1, o.at(-0.1, 0.11, 0.78, v1), -0.55, e, 0.1); o.foot(0, o.at(0.2, 0.1, 0.2, v1), 0.25, e, 1.3);
    o.at(0.42, 0.07, -0.42, v1); v2.copy(o.left).multiplyScalar(0.7).addScaledVector(o.fwd, -0.6); v3.copy(o.left).multiplyScalar(0.5).addScaledVector(o.fwd, -0.8); v3.y -= 0.35; v4.copy(o.fwd).multiplyScalar(0.8).addScaledVector(o.left, 0.4);
    if (!combat.longGun()) o.hand(0, v1, e, v2, v3, v4);
  });

  /* ---------- dodge and block */
  const mv = { x: 0, z: 0, amt: 0 };      // where the stick or the keys point, in the world
  function dodge() {
    if (!free() && M.mode !== 'cover') return; if (M.rest > 0 || !P.grounded || P.swim) return; if (M.mode === 'cover') leaveCover(true);
    const y = game.yaw; let x = mv.x, z = mv.z; if (mv.amt < 0.2) { x = -Math.sin(M.block || M.aiming ? y : P.h); z = -Math.cos(M.block || M.aiming ? y : P.h); }
    const l = Math.hypot(x, z) || 1; M.mode = 'dodge'; M.t = 0; M.dx = x / l; M.dz = z / l; audio.jump?.(); buzz(10);
  }
  movers.dodge = (dt, ctl, yaw, world, A) => {
    const D = T.dodge, was = M.t; M.t += dt; const at = (t) => smooth(-0.12, D.time, t), d = (at(M.t) - at(was)) * D.dist, c = world.resolveCircle(P.x + M.dx * d, P.z + M.dz * d, 0.35);
    if (!world.isWater(c.x, c.z)) { P.x = c.x; P.z = c.z; } P.y = Math.max(world.heightAt(P.x, P.z), P.y - 9 * dt); A.gy = P.y; const u = clamp(M.t / D.time, 0, 1); P.y += Math.sin(Math.PI * u) * 0.12; A.hang = u < 0.6 ? 0.7 : 0; P.speed = 0; A.vx = M.dx * 2; A.vz = M.dz * 2;
    if (M.t >= D.time) { M.mode = ''; M.rest = D.rest; A.hang = 0; P.y = A.gy; A.dipV = -0.8; A.dipK = 190; }
  };
  layers.push((dt, o) => {
    if (k.dodge > 0.003) { const e = k.dodge, f = (M.dx || 0) * o.fwd.x + (M.dz || 0) * o.fwd.z, l = (M.dx || 0) * o.left.x + (M.dz || 0) * o.left.z; o.bend('Spine', 1, 0, 0, 0.32 * e * (f < -0.3 ? 1 : 0.5)); o.bend('Spine1', 0, 0, 1, -0.4 * l * e); o.bend('Head', 0, 0, 1, 0.25 * l * e); }
    if (k.block > 0.003) { const e = k.block, bat = combat.state.weapon === 'bat'; o.bend('Spine1', 1, 0, 0, 0.16 * e); o.bend('Head', 1, 0, 0, 0.14 * e); o.armTo(1, bat ? BAT_R : BLOCK_R, e); o.armTo(0, bat ? BAT_L : BLOCK_L, e); }
  });
  combat.parry = (a, x, z) => {      // what part of a blow gets through
    if (M.mode === 'dodge' && M.t < T.dodge.safe) { M.dodged = (M.dodged || 0) + 1; return 0; }
    if (!M.block || !melee()) return 1; const d = Math.hypot(x - P.x, z - P.z) || 1; if (((x - P.x) * Math.sin(P.h) + (z - P.z) * Math.cos(P.h)) / d < 0.1) return 1;
    audio.impact(0.3); player.flinch((P.x - x) / d * 0.5, (P.z - z) / d * 0.5); buzz(15); M.blocked = (M.blocked || 0) + 1;
    if (M.since < T.block.perfect) { if (a) { a.w.flinch?.((a.x - P.x) / d, (a.z - P.z) / d); a.cool = 1.8; a.hurtT = 0.8; } return 0; }
    return T.block.left;
  };
  function guard(on) { on = !!on && foot() && melee() && M.mode !== 'cover' && !g.holding?.(); if (on && !M.block) M.since = 0; M.block = on; }

  /* ---------- cover */
  const cover = { x: 0, z: 0, nx: 0, nz: 0, tall: false, top: 1.2, side: 1, peek: 0, ox: 0, oz: 0, edge: [0, 0], car: null, away: 0, told: 0 };
  const behind = (x, z, nx, nz) => resolve(x - nx * (T.cover.gap + 0.12), z - nz * (T.cover.gap + 0.12), 0.06).hit;
  function topOf(x, z, hitCar) {      // how high the thing at this point is
    if (hitCar) return clamp((carSize(hitCar)?.y || 1.35) - 0.05, 0.9, 1.6); const low = city.lowAt?.(x, z); if (low > 0) return low;
    for (const c of g.street?.cars || []) if ((c.x - x) ** 2 + (c.z - z) ** 2 < 7) return 1.35;
    return 3;
  }
  // look around the body, first where it faces: the nearest side of something wide enough to hide behind
  function findCover(out) {
    if (!free() || !P.grounded || P.swim || P.y > 0.9 || g.places()?.inside) return null;
    let best = null, bd = 1e9; const h0 = P.h;
    for (let i = 0; i < 12; i++) {
      const a = h0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.524, sx = Math.sin(a), sz = Math.cos(a);
      for (let d = 0.35; d <= T.cover.reach; d += 0.2) {
        push.car = null; const c = resolve(P.x + sx * d, P.z + sz * d, 0.12); if (!c.hit) continue; const by = push.hit && c === push ? push.car : null, nx = c.nx, nz = c.nz, score = d + Math.abs(wrap(a - h0)) * 0.22; if (score >= bd) break;
                const x = c.x + nx * (T.cover.gap - 0.12), z = c.z + nz * (T.cover.gap - 0.12), tx = nz, tz = -nx; if (resolve(x, z, 0.24).hit) break;
        const wide = behind(x + tx * 0.3, z + tz * 0.3, nx, nz) || behind(x - tx * 0.3, z - tz * 0.3, nx, nz); if (!behind(x, z, nx, nz) || !wide) break;
        const top = topOf(x - nx * 0.55, z - nz * 0.55, by); if (top < 0.6) break;
        bd = score; best = out; out.x = x; out.z = z; out.nx = nx; out.nz = nz; out.top = top; out.car = by; break;
      }
    }
    return best;
  }
  const probe = { x: 0, z: 0, nx: 0, nz: 0, top: 0, car: null };
  function takeCover() {
    const c = findCover(probe); if (!c) { if (!P.swim) say('Nothing to hide behind here.'); return false; }
    Object.assign(cover, c); cover.tall = c.top > T.cover.tall; cover.peek = 0; cover.away = 0; cover.side = (Math.sin(game.yaw) * c.nz - Math.cos(game.yaw) * c.nx) >= 0 ? 1 : -1; cover.fx = P.x; cover.fz = P.z; cover.in = 0; M.mode = 'cover'; M.t = 0; M.block = false; audio.footstep?.('stone', false); buzz(10); return true;
  }
  function leaveCover(quick) { if (M.mode !== 'cover') return; M.mode = ''; combat.blind = combat.wait = false; if (!cover.tall && !quick) M.low = M.low && true; }
  // along the wall: + is the wall's own left as you stand with your back to it
  const edgeAt = (s) => { for (let d = 0.1; d <= 0.75; d += 0.08) if (!behind(cover.x + cover.nz * s * d, cover.z - cover.nx * s * d, cover.nx, cover.nz)) return d; return 0; };
  movers.cover = (dt, ctl, yaw, world, A) => {
    const C = cover, tx = C.nz, tz = -C.nx; M.t += dt; C.in = Math.min(1, C.in + dt * 5);
    if (C.car && C.car !== car && Math.abs(C.car.v || 0) > 1.5) { leaveCover(); return; }
    const along = mv.x * tx + mv.z * tz, out = mv.x * C.nx + mv.z * C.nz, armed = !melee(); let v = 0; A.back = 1;
    C.away = out > 0.55 && Math.abs(along) < 0.8 && !M.aiming ? C.away + dt : 0; if (C.away > T.cover.leave || ctl.sprint && mv.amt > 0.3 && out > 0.2) { M.low = false; leaveCover(); return; }
    if (Math.abs(along) > 0.3 && !M.aiming && !combat.wants) {
      const s = Math.sign(along); C.side = s; const d = s * T.cover.speed * Math.min(1, Math.abs(along)) * dt, x = C.x + tx * d, z = C.z + tz * d;
      if (behind(x + tx * s * 0.1, z + tz * s * 0.1, C.nx, C.nz) && !resolve(x, z, 0.2).hit) { C.x = x; C.z = z; v = Math.abs(d) / dt; }
    }
    C.edge[0] = edgeAt(-1); C.edge[1] = edgeAt(1);
    // where the camera looks decides which corner to use
    const lookAlong = Math.sin(yaw) * tx + Math.cos(yaw) * tz, past = Math.sin(yaw) * C.nx + Math.cos(yaw) * C.nz < 0.35, want = Math.abs(lookAlong) > 0.12 ? Math.sign(lookAlong) : C.side; let s = C.edge[want > 0 ? 1 : 0] ? want : C.edge[want > 0 ? 0 : 1] ? -want : 0;
    const can = !C.tall || s !== 0 || !past, peek = M.aiming && armed && can; if (!M.aiming || !peek) { if (s) C.ps = s; }
    if (M.aiming && armed && !can && C.told <= 0) { say('Move to a corner to look round it.'); C.told = 6; } C.told -= dt;
    if (peek && C.peek < 0.05) { C.ps = s || C.side; const e = C.edge[C.ps > 0 ? 1 : 0]; if (C.tall && past) { C.ox = tx * C.ps * (e + 0.33); C.oz = tz * C.ps * (e + 0.33); } else { C.ox = C.nx * 0.16; C.oz = C.nz * 0.16; } }
    C.peek = ease(C.peek, peek ? 1 : 0, 10, dt); C.up = peek;
    // round the corner blind: only the arm shows
    const blind = armed && !M.aiming && C.peek < 0.3 && !combat.WEAPONS[combat.state.weapon].thrown, ask = blind && combat.wants; if (ask) C.blindT = 0.9; else C.blindT = (C.blindT || 0) - dt;
    if (blind && ask && C.tall && past && !s) { combat.wait = 'no'; combat.unqueue(); if (C.told <= 0) { say('Move to a corner to shoot round it.'); C.told = 6; } C.blindT = 0; }
    else { combat.blind = blind && C.blindT > 0; combat.wait = blind ? k.blind < 0.86 : M.aiming && C.peek < 0.8; } C.bs = s || C.side;
    const u = smooth(0, 1, C.in), px = C.x + C.ox * C.peek, pz = C.z + C.oz * C.peek; P.x = C.fx + (px - C.fx) * u; P.z = C.fz + (pz - C.fz) * u; P.y = A.gy = world.heightAt(P.x, P.z); P.speed = v; A.vx = A.vz = 0; A.hang = 0;
    // back to the wall; shuffling along it the body turns a little to where it goes
    const h = peek ? yaw : Math.atan2(C.nx, C.nz) + (v > 0.1 ? Math.sign(along) * (C.tall ? 0.9 : 1.1) : combat.blind ? C.bs * 0.35 : 0); P.h = wrap(P.h + wrap(h - P.h) * (1 - Math.exp(-(peek ? 16 : 11) * dt)));
    if (v > 0) { const before = Math.floor(A.phase * 2), next = A.phase + v * dt / A.stride; if (Math.floor(next * 2) !== before) P.step++; A.phase = next - Math.floor(next); }
  };
  const dir = new THREE.Vector3();
  layers.push((dt, o) => {
    const e = k.cover * (1 - cover.peek), C = cover; if (e < 0.003 || M.mode !== 'cover') return; const calm = e * (1 - k.blind), gun = combat.state.weapon, small = gun === 'pistol';
    const look = clamp(wrap(game.yaw - P.h), -1.25, 1.25) * e; o.bend('Neck', 0, 1, 0, look * 0.45); o.bend('Head', 0, 1, 0, look * 0.45);
    if (C.tall) { o.bend('Spine', 1, 0, 0, -0.05 * e); if (P.speed < 0.1) o.armTo(0, WALL_L, combat.longGun() ? 0 : calm * 0.9); if (small) o.armTo(1, READY_R, calm); }
    else if (small) o.armTo(1, READY_R, calm);
    if (k.blind > 0.003) {      // the gun arm goes round the corner, or over the top
      const b = k.blind; dir.set(Math.sin(game.yaw), 0, Math.cos(game.yaw)); if (camera) { camera.getWorldDirection(v5); dir.y = clamp(v5.y, -0.35, 0.35); } dir.normalize();
      if (C.tall) { const s = C.bs, r = C.edge[s > 0 ? 1 : 0] + 0.2; v1.set(C.x + C.nz * s * r + C.nx * 0.02, P.y + 1.42, C.z - C.nx * s * r + C.nz * 0.02); v2.set(C.nx, -0.7, C.nz); }
      else { v1.set(C.x - C.nx * 0.06 + C.nz * -0.12, P.y + C.top + 0.17, C.z - C.nz * 0.06 - C.nx * -0.12); v2.set(C.nx * 0.8 - C.nz * 0.6, 0.1, C.nz * 0.8 + C.nx * 0.6); }
      v4.set(0, 1, 0).addScaledVector(dir, -dir.y).normalize(); o.hand(1, v1, b, v2, dir, v4);
    }
  });
  combat.guard = (x, z) => {
    if (M.mode === 'dodge' && M.t < T.dodge.safe) return 0; const d = Math.hypot(x - P.x, z - P.z) || 1;
    if (M.mode === 'cover' && ((x - P.x) * cover.nx + (z - P.z) * cover.nz) / d < 0.1) return cover.peek > 0.5 ? 0.7 : combat.blind ? 0.12 : 0;
    return 1 - 0.35 * player.low * (d > 4 ? 1 : 0);
  };

  /* ---------- quietly, from behind */
  const target = { a: null, i: -1, w: null, x: 0, z: 0, h: 0 };
  function victim(out) {
    if (!M.low || !free() || g.holding?.()) return null; let bd = T.takedown.reach, got = null; const fx = Math.sin(P.h), fz = Math.cos(P.h);
    const see = (x, z, h, a, i, w) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1e-3; if (d > bd || (d > 0.5 && (dx * fx + dz * fz) / d < 0.3) || (dx * Math.sin(h) + dz * Math.cos(h)) / d < 0.45) return; bd = d; got = out; out.a = a; out.i = i; out.w = w; out.x = x; out.z = z; out.h = h; };
    for (const a of combat.actors) if (a.active && a.alive && !a.own && !a.w.down && a.kind !== 'crew' && Math.abs(a.y - P.y) < 0.8) see(a.x, a.z, a.h, a, -1, a.w);
    for (let i = 0; i < life.walkers.length; i++) { const w = life.walkers[i]; if (!w.dead && !(w.down > 0) && !w.idle && w.w.object3D.visible && w.mode !== 'fight') see(w.x, w.z, w.h, null, i, w.w); }
    return got;
  }
  const cand = { a: null, i: -1, w: null, x: 0, z: 0, h: 0 }; let struggle = 0;
  const held = (dt, o) => {      // the one being held: pulled back, hands at the arm round the neck
    const e = k.grab; o.bend('Spine', 1, 0, 0, -0.2 * e); o.bend('Neck', 1, 0, 0, -0.14 * e); o.bend('Spine1', 0, 0, 1, Math.sin(struggle * 17) * 0.05 * e); o.drop(0, -0.05 * e, 0); o.armTo(1, CLUTCH_R, e); o.armTo(0, CLUTCH_L, e);
  };
  function takedown() {
    const v = victim(target); if (!v) return false; M.mode = 'takedown'; M.t = 0; M.fx = P.x; M.fz = P.z; struggle = 0; v.w.poser = held; player.hold('none'); if (v.a) { v.a.own = v.a.held = true; v.a.w.aim?.(false, 0); } audio.grunt?.(6); buzz(20); return true;
  }
  function letGo(done) {
    const v = target; if (!v.w) return; v.w.poser = null; player.hold(combat.WEAPONS[combat.state.weapon]?.look || 'none'); if (v.a) v.a.own = v.a.held = false; if (done) { combat.takeDown(v, Math.cos(v.h) * 0.9, -Math.sin(v.h) * 0.9); audio.land?.(0.4); M.downs = (M.downs || 0) + 1; } v.w = null;
  }
  movers.takedown = (dt, ctl, yaw, world, A) => {
    const D = T.takedown, v = target; M.t += dt; struggle += dt; const sx = Math.sin(v.h), sz = Math.cos(v.h), u = smooth(0, D.close, M.t), back = 0.36 + smooth(D.let, D.time, M.t) * 0.35;
    P.x = M.fx + (v.x - sx * back - M.fx) * u; P.z = M.fz + (v.z - sz * back - M.fz) * u; P.y = A.gy = world.heightAt(P.x, P.z); P.h = wrap(P.h + wrap(v.h - P.h) * (1 - Math.exp(-14 * dt))); P.speed = 0; A.vx = A.vz = 0; A.hang = 0;
    if (v.w && M.t < D.let) { if (v.a) { const a = v.a; a.x = v.x; a.z = v.z; a.h = v.h; a.aim = 0; a.w.setPose(v.x, v.z, v.h); a.w.object3D.position.y = a.y; a.w.update(dt, 0); } else { const w = life.walkers[v.i]; w.x = v.x; w.z = v.z; w.h = v.h; w.mode = 'walk'; w.stand = 0.5; w.run = 0; } }
    if (v.w && M.t >= D.let) letGo(true);
    if (M.t >= D.time) { M.mode = ''; M.low = true; }
  };
  layers.push((dt, o) => { const e = k.grab; if (e < 0.003) return; o.bend('Spine', 1, 0, 0, -0.06 * e); o.bend('Spine2', 0, 1, 0, 0.25 * e); o.armTo(1, HUG_R, e); o.armTo(0, HUG_L, e); });

  /* ---------- the frame */
  function lowWant() { if (M.mode === 'cover') return cover.tall ? (M.low && !cover.up ? 0.85 : 0) : cover.up ? 0 : 1; if (M.mode === 'slide') return 0.2; if (M.mode === 'dodge') return 0.35; if (M.mode === 'takedown') return M.t > T.takedown.let ? 0.7 : 0.05; return M.low ? 1 : 0; }
  /** called while the controls are read, before the body moves */
  function input(I, dt, aiming) {
    M.aiming = !!aiming; const sy = Math.sin(game.yaw), cy = Math.cos(game.yaw), l = Math.max(1, Math.hypot(I.moveX, I.moveZ)); mv.x = (sy * I.moveZ - cy * I.moveX) / l; mv.z = (cy * I.moveZ + sy * I.moveX) / l; mv.amt = Math.min(1, Math.hypot(I.moveX, I.moveZ));
    if (!foot()) { reset(); I.crouch = 0; return; }
    if (M.low && !M.mode && (I.sprint && mv.amt > 0.5 || P.swim)) M.low = false;
    if (I.jump && !M.jump0) { if (jumps.some((f) => f())) M.ate = true; else if (M.block || M.zed) { dodge(); M.ate = true; } else if (M.low && !M.mode) { M.low = false; M.ate = true; } else if (M.mode === 'cover') { leaveCover(); M.low = false; M.ate = true; } } M.jump0 = I.jump; if (!I.jump) M.ate = false; if (M.ate || M.mode) I.jump = false;
    I.crouch = lowWant(); I.slow = M.block; if (M.block) I.sprint = false;
  }
  function mover(dt, ctl, yaw, world, A) {
    if (P.down || suit.on) { if (M.mode) reset(); return false; }
    M.rest -= dt; M.since += dt; A.posed = Math.max(k.slide, g.posed?.() || 0);
    if (M.block && !M.mode && mv.amt < 0.1) P.h = wrap(P.h + wrap(game.yaw - P.h) * (1 - Math.exp(-10 * dt)));
    const f = movers[M.mode]; if (!f) return false; f(dt, ctl, yaw, world, A); return true;
  }
  function weights(dt) {
    k.slide = ease(k.slide, M.mode === 'slide' ? 1 : 0, M.mode === 'slide' ? 60 : 9, dt); k.dodge = ease(k.dodge, M.mode === 'dodge' ? 1 : 0, M.mode === 'dodge' ? 60 : 14, dt); k.block = ease(k.block, M.block && M.mode !== 'dodge' ? 1 : 0, 18, dt); k.cover = ease(k.cover, M.mode === 'cover' ? 1 : 0, 10, dt); k.blind = ease(k.blind, M.mode === 'cover' && combat.blind ? 1 : 0, combat.blind ? 15 : 9, dt);
    k.grab = ease(k.grab, M.mode === 'takedown' && M.t < T.takedown.let ? 1 : 0, 13, dt);
  }
  player.mover = mover; player.layers.push((dt, o) => { weights(dt); for (let i = 0; i < layers.length; i++) layers[i](dt, o); });
  function reset() { if (M.mode === 'takedown') letGo(false); g.onReset?.(M.mode); M.mode = ''; M.low = M.block = false; M.jump0 = false; combat.blind = combat.wait = combat.stealth = false; }

  let slowT = 0, prompt = null;
  function update(dt, live) {
    if (!foot() && (M.mode || M.low || M.block)) reset(); if (M.mode !== 'cover' && (combat.blind || combat.wait)) combat.blind = combat.wait = false;
    combat.stealth = foot() && player.low > 0.5; slowT -= dt; if (slowT > 0) return; slowT = 0.1;
    prompt = foot() && victim(cand) ? 'Take down' : null; for (const f of prompts) prompt ||= f(); drawPad(live);
  }

  /* ---------- keys, buttons */
  const prompts = [], actors = [], jumps = [];
  function key(code) {
    if (!foot()) return false;
    if (code === 'KeyC') { if (P.swim) return g.onDive?.() || true; if (M.mode === 'cover') { if (cover.tall) M.low = !M.low; } else if (free() && P.grounded && P.speed > T.slide.from && M.rest <= 0) slide(); else if (free()) crouch(); return true; }
    if (code === 'KeyX') { if (M.mode === 'cover') { leaveCover(); M.low = false; } else if (free()) takeCover(); return true; }
    if (code === 'KeyZ') { M.zed = true; if (melee() && !g.holding?.()) guard(true); else dodge(); return true; }
    for (const a of keysOf) if (a(code)) return true;
    return false;
  }
  const keysOf = [];
  function keyUp(code) { if (code === 'KeyZ') { M.zed = false; guard(false); } }
  /** F: true when the move took it */
  function act() { if (!foot()) return false; if (takedown()) return true; for (const a of actors) if (a()) return true; return false; }
  function strike() { if (foot() && g.onStrike?.()) return true; return foot() && melee() && M.low && !M.mode ? takedown() : false; }      // a click with bare hands from behind does the same

  const pad = document.createElement('div'); pad.id = 'moves'; pad.className = 'hud';
  { const css = document.createElement('style'); css.textContent = `#moves{left:calc(var(--sl) + 144px);bottom:var(--sb);display:none;gap:8px;z-index:2;align-items:flex-end;max-width:calc(100vw - var(--sl) - var(--sr) - 420px);flex-wrap:wrap-reverse}[data-mode=foot]:not([data-suit]) #moves{display:flex}
      #moves button{display:none;height:56px;min-width:56px;padding:0 8px;border-radius:999px;font-size:13px;font-weight:600;place-items:center}#moves button.show{display:grid}#moves button.lit{background:rgba(243,236,224,.82);color:var(--bg)}#moves button.down{background:rgba(243,236,224,.3)}#moves kbd{display:none}
      @media (pointer:fine){#moves{left:auto;right:var(--sr);bottom:var(--sb);max-width:46vw;justify-content:flex-end}#moves button{height:32px;min-width:0;grid-auto-flow:column;gap:8px;padding:0 12px 0 6px;pointer-events:none}#moves button.plain{display:none}#moves kbd{display:block;font:600 12px/20px var(--mono);min-width:20px;text-align:center;border-radius:6px;background:rgba(243,236,224,.2);padding:0 4px}}
      @media (pointer:coarse) and (orientation:portrait){#moves{left:var(--sl);bottom:calc(var(--sb) + 216px);max-width:200px}#moves button{height:48px;min-width:48px}}.menu #moves{opacity:0}`; document.head.append(css); document.body.append(pad); }
  /** { id, key, label: text or function, show(), lit(), down(), up(), plain: no reminder on a laptop } */
  function button(b) { const el = b.el = document.createElement('button'), kb = document.createElement('kbd'), sp = document.createElement('span'); el.className = 'glass' + (b.plain ? ' plain' : ''); kb.textContent = b.key; el.append(kb, sp); el.dataset.id = b.id; b.span = sp; b.on = false; b.text = '';
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('down'); audio.start?.(); b.down(); slowT = 0; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(n, () => { if (el.classList.contains('down')) { el.classList.remove('down'); b.up?.(); } }); pad.append(el); buttons.push(b); return b; }
  function drawPad() {
    const ok = foot() && game.started; for (const b of buttons) { const on = ok && !!b.show(); if (on !== b.on) { b.on = on; b.el.classList.toggle('show', on); } if (!on) continue; const t = typeof b.label === 'string' ? b.label : b.label(); if (t !== b.text) { b.text = t; b.span.textContent = t; b.el.setAttribute('aria-label', t); } const l = !!b.lit?.(); if (l !== b.was) { b.was = l; b.el.classList.toggle('lit', l); } }
  }
  const onLand = () => P.grounded && !P.swim;
  button({ id: 'crouch', key: 'C', plain: true, label: () => (P.speed > T.slide.from ? 'Slide' : M.low ? 'Stand' : 'Crouch'), show: () => onLand() && (!M.mode || (M.mode === 'cover' && cover.tall)), lit: () => M.low, down: () => key('KeyC') });
  button({ id: 'cover', key: 'X', label: () => (M.mode === 'cover' ? 'Leave' : 'Cover'), show: () => M.mode === 'cover' || (onLand() && findCover(probe) && (!melee() || M.low || combat.state.hp < 100 || g.danger?.())), lit: () => M.mode === 'cover', down: () => key('KeyX') });
  if (mobile) button({ id: 'peek', key: '', plain: true, label: 'Peek', show: () => M.mode === 'cover' && !melee(), down: () => { g.aim(true); }, up: () => g.aim(false) });
  button({ id: 'block', key: 'Z', label: 'Block', show: () => onLand() && !M.mode && melee() && fightNear(), lit: () => M.block, down: () => key('KeyZ'), up: () => keyUp('KeyZ') });
  button({ id: 'dodge', key: 'Space', label: 'Dodge', show: () => onLand() && (M.block || (g.danger?.() && !M.low && !M.mode && (mobile || M.block))), down: () => dodge() });
  function fightNear() { for (const a of combat.actors) if (a.active && a.alive && a.kind !== 'crew' && !a.calm && (a.x - P.x) ** 2 + (a.z - P.z) ** 2 < 36) return true; for (const w of life.walkers) if (w.mode === 'fight' && (w.x - P.x) ** 2 + (w.z - P.z) ** 2 < 36) return true; return false; }

  const setPose = player.setPose; player.setPose = (...a) => { if (M.mode) reset(); return setPose(...a); };      // moved by something else: whatever we were doing is over
  const api = { g, jumps, M, k, T, cover, mv, layers, movers, keysOf, prompts, actors, button, key, keyUp, act, strike, input, update, resolve, crouch, slide, dodge, guard, takeCover, leaveCover, takedown, reset, foot, free, fightNear, findCover, carAt,
    get prompt() { return foot() ? prompt : null; }, get mode() { return M.mode; }, get inCover() { return M.mode === 'cover'; },
    /** the camera's anchor: lower when the body is, further out round a corner */
    eye(t) { t.y -= player.low * 0.46 + k.slide * 0.62; if (M.mode === 'cover' && cover.peek < 1) { const e = k.cover * (1 - cover.peek); t.x += cover.nx * 0.3 * e; t.z += cover.nz * 0.3 * e; } },
  };
  return api;
}
