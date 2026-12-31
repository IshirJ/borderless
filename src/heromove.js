// HEROMOVE - how heroes and villains get about: great jumps, flight, gliding, rope swings, running up walls and over water, all on one body with one set of springs (motion.js), so nothing ever snaps.
// The same mover drives the player's own body and the stand-in body of a villain you fight; whoever uses it hands in the same controls the player has.
import * as THREE from 'three';
import { createMotion, spring } from './motion.js';
import { POSE as SUIT } from './suit.js';
const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), R = (a, b) => a + Math.random() * (b - a);
const RUN = 5.5, STROLL = 1.6, WIND = .2;      // running and walking speed of a person (m/s), and how long the knees bend before a leap (s)

// poses: hands and feet from the shoulders and hips in metres (x out, y up, z ahead), elbow side, fingers, palm; the same numbers the suit uses
const POSE = {
  hover: SUIT.hover, fly: SUIT.fly, brake: SUIT.brake, leap: SUIT.leap, crouch: SUIT.crouch, prep: SUIT.prep, hero: { l: [.46, .02, -.36, .2, -.3, -1, .75, .1, -.6, .2, -.9, .3], r: [-.05, -.60, .10, -.8, .2, -.3, .05, -.95, .2, .7, 0, .7], legL: [.13, -.24, .30, -.3], legR: [-.12, -.20, -.38, .5], spine: .86, lean: .42, drop: .62, head: 1.5, grip: 1 }, carry: SUIT.carry, throw: SUIT.throw,
  spread: { l: [.50, -.10, -.06, .3, -.5, -.9, .95, -.1, .2, 0, .2, .98], legL: [.06, -.78, -.08, .9], legR: [-.05, -.77, -.12, .95], head: .8, grip: 0 },          // arms wide, held up by the wind
  glide: { l: [.46, .10, -.10, .3, -.6, -.7, .95, .3, 0, 0, -.2, .98], legL: [.09, -.70, -.16, .7], legR: [-.09, -.68, -.12, .7], head: .5, grip: .3 },            // coat held open like a wing
  fall: { l: [.44, .02, .10, .5, -.6, -.7, .7, .6, .3, -.5, .1, .8], legL: [.10, -.62, .20, .05], legR: [-.09, -.72, -.02, .25], head: .2, grip: .2, spine: .1 },
  swing: { l: [.06, .60, .10, .8, .2, -.3, -.1, 1, .1, -.9, 0, .3], r: [-.30, -.42, -.14, -.6, 0, -.9, -.4, -.8, .1, .3, .05, .95], legL: [.05, -.66, .30, .2], legR: [-.06, -.72, .12, .6], head: .5, grip: .9 },
  climb: { l: [.16, .42, .34, .8, -.5, -.2, 0, 1, .15, -.2, .1, -1], r: [-.18, .08, .40, -.8, -.6, 0, 0, 1, .15, .2, .1, -1], legL: [.12, -.42, .36, -.1], legR: [-.12, -.70, .16, .1], head: -.2, grip: .5 },
  climb2: { l: [.18, .08, .40, .8, -.6, 0, 0, 1, .15, -.2, .1, -1], r: [-.16, .42, .34, -.8, -.5, -.2, 0, 1, .15, .2, .1, -1], legL: [.12, -.70, .16, .1], legR: [-.12, -.42, .36, -.1], head: -.2, grip: .5 },
  dive: { l: [.18, .20, .50, .8, -.4, -.2, .1, .5, .85, -.4, -.8, .4], legL: [.07, -.60, -.10, .5], legR: [-.07, -.66, -.04, .5], head: .8, grip: 1 },                  // both fists down
  raise: { l: [.34, .46, .10, .9, -.1, -.3, .2, .95, .1, -.5, .1, .85], legL: [.13, -.79, .03, 0], legR: [-.13, -.79, -.02, 0], spine: -.16, head: -.3, grip: 0 },      // both hands high: calling something down
  push: { l: [.12, -.02, .54, .9, -.6, 0, 0, .95, .2, -1, 0, 0], spine: .14, head: 0, grip: 0 },                                                                      // both palms out
  slam: { l: [.16, -.42, .42, .9, -.1, -.2, .1, -.6, .8, -.3, .3, .9], spine: .5, head: -.3, grip: 1 },
  low: { l: [.30, -.30, .30, .7, -.4, -.6, .2, -.3, .9, 0, -1, 0], spine: .3, head: -.2, grip: 0 },                                                                    // reaching down to the ground
  hug: { l: [-.10, -.20, .30, .8, -.7, .1, -.9, .1, .3, 0, .1, -1], spine: .12, head: -.1, grip: .6 },
  wide: { l: [.52, .10, .12, .4, -.7, -.5, .8, .3, .5, 0, -.3, .95], spine: -.12, head: -.15, grip: .15 },                                                             // chest open: a shout, a pull
  shrug: { l: [.40, -.10, .22, .6, -.8, -.3, .6, .4, .7, -.3, .8, .4], spine: -.05, head: -.1, grip: .1 },
};
for (const k in POSE) { const p = POSE[k]; p.r ||= p.l.map((v, i) => (i % 3 ? v : -v)); }

/** style: { run, leap: [up, ahead], fly: { cruise, top, push, pose }, glide, wall, surf, swing, gravity, stoop }
 *  on: { leave(v), touch({ down, slam, wet }), step(), wall(p, n, v), splash(v) } */
export function createMover({ body, city, style, force = null, on = {}, world = null }) {
  const P = body.state, motion = createMotion(body), v = new V3(), want = new V3(), t = new V3(), f = new V3(), r = new V3(), lag = new V3(), lagV = new V3(), S = () => ({ x: 0, v: 0 });
  const s = { pitch: S(), roll: S(), turn: S(), speed: S(), near: S(), air: S(), rise: S(), brake: S(), dive: S(), glide: S(), swing: S(), climb: S() };
  let air = false, clock = 0, wind = 0, vy0 = 0, ahead0 = 0, lead = 0, foot = 0, diving = false, gliding = false, climbing = 0, climbPhase = 0, pending = null, thrust = 0, wasJump = false, slamT = 0, dash = null;
  const wallN = new V3(), rope = { on: false, p: new V3(), L: 0, t: 0 }, act = { name: '', t: 0, rate: 14, w: 1, aim: false, d: new V3(0, 0, 1), side: 0, legs: false }, fl = { y: 0, wet: false, sea: 0 };
  const hold = { heightAt: () => hold.y, y: 0, isWater: () => false, resolveCircle: (x, z) => ({ x, z, hit: false }) }, go = { moveX: 0, moveZ: 0, sprint: false }, ctl = {};
  function floor(x, y, z) { const roof = city.roofAt(x, z); fl.wet = false; if (roof > 2.5 && y > roof - 1.8) { fl.y = roof; return fl; } fl.y = city.heightAt(x, z); if (city.isWater(x, z)) { fl.wet = true; fl.sea = city.waveAt(x, z); if (style.surf && Math.hypot(v.x, v.z) > 6) { fl.wet = false; fl.y = Math.max(fl.y, fl.sea); } } return fl; }

  /** off the ground now, already moving */
  function lift(vx, vy, vz) { if (!air) { motion.jolt(P.grounded ? 1.15 : 1); const q = motion.tilt.rotation; s.pitch.x = q.x; s.roll.x = q.z; for (const k of ['turn', 'brake', 'near', 'dive', 'glide', 'swing', 'climb']) s[k].x = s[k].v = 0; s.pitch.v = s.roll.v = 0; s.speed.x = Math.hypot(vx, vz); s.speed.v = 0; } air = true; pending = null; wind = 0; diving = gliding = false; climbing = 0; v.set(vx, vy, vz); lagV.copy(v); s.rise.x = 1; s.rise.v = 0; on.leave?.(v); }
  /** bend the knees, then go. ahead: extra speed the way it faces */
  function jump(up, ahead = 0) { if (air) return lift(v.x, up, v.z); if (wind) return; if (!P.grounded && !P.swim) return lift(Math.sin(P.h) * P.speed, up, Math.cos(P.h) * P.speed); wind = 1e-4; vy0 = up; ahead0 = ahead; foot = Math.floor(body.phase * 2); }
  function winding(dt) { if (!wind) return; wind += dt; const run = P.speed > 1.2, now = Math.floor(body.phase * 2); if (run ? wind > .1 && (now !== foot || wind > .26) : wind > WIND) { lead = run ? (now ? 1 : -1) : 0; const sp = Math.max(P.speed, speedNow) + ahead0; lift(Math.sin(P.h) * sp, vy0, Math.cos(P.h) * sp); } else if (!run) foot = now; }
  let speedNow = 0;

  /** one frame. I: the player's controls. True always: the mover does the moving */
  function move(dt, I, yaw, pitch, world2) {
    world = world2 || world; clock += dt; slamT = Math.max(0, slamT - dt); if (act.t > 0) act.t -= dt; const press = I.jump && !wasJump; wasJump = !!I.jump;
    if (dash) { dash.t -= dt; if (dash.t <= 0) dash = null; }
    if (pending) return settle(dt, I, yaw); if (air) return fly(dt, I, yaw, pitch, press); return ground(dt, I, yaw, press);
  }
  function ground(dt, I, yaw, press) {
    spring(s.air, 0, 7, dt); if (press && !P.swim) jump(style.leap[0], I.sprint || P.speed > 3 ? style.leap[1] : 0); else if (press && style.fly) { const w = city.waveAt(P.x, P.z); P.y = Math.max(P.y, w - .4); lift(0, 7, 0); return fly(dt, I, yaw, 0, false); } winding(dt); if (air) return fly(dt, I, yaw, 0, false);
    Object.assign(ctl, I); ctl.jump = false; const fast = style.run && I.sprint && Math.hypot(I.moveX, I.moveZ) > .3 && !P.swim, k = fast ? style.run : 1, legs = 1 + (Math.min(k, 6) - 1) * .32; if (act.t > 0 && act.root) { ctl.moveX = ctl.moveZ = 0; }
    // very fast runners keep moving over water and are carried on past what their legs do
    const over = style.surf && speedNow > 7 && city.isWater(P.x, P.z), W = over ? surf : world; body.update(Math.min(.1, dt * legs), ctl, yaw, W); const max = fast ? RUN * k : 0; speedNow += ((fast ? max : P.speed) - speedNow) * (1 - Math.exp(-(fast ? 1.6 : 3.4) * dt)); const more = speedNow - P.speed * legs;
    if (more > .3 && !P.swim) slide(Math.sin(P.h) * more * dt, Math.cos(P.h) * more * dt, yaw, I); if (dash) slide(dash.x * dt, dash.z * dt, yaw, I);
    if (P.swim) speedNow = P.speed; if (!P.grounded && !P.swim && !wind && P.vy < -3) { const sp = Math.max(P.speed, speedNow); lift(Math.sin(P.h) * sp, P.vy, Math.cos(P.h) * sp); s.rise.x = 0; } v.set(Math.sin(P.h) * speedNow, 0, Math.cos(P.h) * speedNow); return true;
  }
  const surf = { heightAt: (x, z) => (city.isWater(x, z) ? city.waveAt(x, z) : (world || city).heightAt(x, z)), isWater: () => false, resolveCircle: (...a) => city.resolveCircle(...a), waveAt: (x, z) => city.waveAt(x, z) };
  /** move a body that is on the ground, stopping at walls; a wall runner goes up instead */
  function slide(dx, dz, yaw, I) {
    const L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / .4)); for (let i = 0; i < n; i++) { const x = P.x + dx / n, z = P.z + dz / n, roof = city.roofAt(x, z); if (roof > 2.5 && P.y < roof - .6) { if (style.wall && I.moveZ > .2 && speedNow > 5) { climbOn(x, z); return; } speedNow *= .3; dash = null; return; } const g = city.isWater(x, z) && style.surf ? city.waveAt(x, z) : city.heightAt(x, z); if (g > P.y + .9) { speedNow *= .3; return; } if (city.isWater(x, z) && !style.surf && !city.isWater(P.x, P.z)) { speedNow = Math.min(speedNow, 5); } const q = P.y < 2.4 ? city.resolveCircle(x, z, .45) : null; if (q?.hit) { P.x = q.x; P.z = q.z; const d = (dx * q.nx + dz * q.nz) / (L || 1); if (d < -.6) { speedNow *= .5; on.wall?.(P, q, L); return; } } else { P.x = x; P.z = z; } if (P.grounded && Math.abs(g - P.y) < .9) P.y = g; else if (P.grounded && g < P.y - .9) { const sp = speedNow; lift(Math.sin(P.h) * sp, 1.5, Math.cos(P.h) * sp); return; } }
  }
  function climbOn(x, z) { const a = city.roofAt(x, P.z) > P.y + .6, b = city.roofAt(P.x, z) > P.y + .6; wallN.set(a ? Math.sign(P.x - x) : 0, 0, b || !a ? Math.sign(P.z - z) : 0).normalize(); if (!air) lift(0, style.wall, 0); climbing = .25; s.rise.x = 0; }

  function fly(dt, I, yaw, pitch, press) {
    const F = style.fly, cp = Math.cos(pitch), V = v.length(), boost = !!I.sprint; f.set(Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp); r.set(-Math.cos(yaw), 0, Math.sin(yaw)); const g0 = floor(P.x, P.y, P.z), alt = P.y - (g0.wet ? g0.sea : g0.y); let brake = 0;
    if (rope.on && (press || rope.t > 6)) { rope.on = false; v.y = Math.max(v.y, 0) + 7; v.addScaledVector(want.set(Math.sin(yaw), 0, Math.cos(yaw)), 5); s.rise.x = 1; press = false; }
    if (dash) { v.set(dash.x, Math.max(dash.y, v.y * .5), dash.z); }
    else if (climbing > 0) {      // up the wall for as long as you push into it
      climbing -= dt; const push = I.moveZ > .15; v.x += (-wallN.x * 1.5 - v.x) * .3; v.z += (-wallN.z * 1.5 - v.z) * .3; v.y += ((push ? style.wall : -1.5) - v.y) * (1 - Math.exp(-8 * dt)); climbPhase += dt * Math.abs(v.y) * .55; if (press) { climbing = 0; v.set(wallN.x * 9, 9, wallN.z * 9); s.rise.x = 1; } else { const inside = city.roofAt(P.x - wallN.x * 1.1, P.z - wallN.z * 1.1); if (inside > P.y - .2 && inside > 2.5) climbing = .2; else { climbing = 0; v.set(-wallN.x * 6, 6.5, -wallN.z * 6); s.rise.x = 1; } }
    } else if (F && !diving) {
      want.set(0, 0, 0).addScaledVector(f, I.moveZ).addScaledVector(r, I.moveX); want.y += I.up || 0; const n = want.length(); if (n > 1) want.divideScalar(n); const go2 = boost && n > .1; thrust += ((go2 ? 1 : .3 + Math.min(1, n) * .3) - thrust) * (1 - Math.exp(-6 * dt));
      if (go2) { t.copy(want).normalize(); const along = Math.max(v.dot(t), 0); v.lerp(t.multiplyScalar(Math.max(along, V * .985)), 1 - Math.exp(-2.6 * dt)); v.addScaledVector(want.normalize(), F.push * dt); const cap = F.top; if (V > cap) v.multiplyScalar(Math.exp(-(V - cap) * .12 * dt)); } else { want.multiplyScalar(Math.max(F.cruise, n > .1 ? V * .9 : 0)); const e = 1 - .8 * clamp(s.near.x); want.x *= e; want.z *= e; v.lerp(want, 1 - Math.exp(-(n > .1 ? 2.4 : 1.8) * dt)); }
      if (I.up < 0 && !boost && alt < 12) v.y = Math.max(v.y, -2.7 - alt * 1.7); brake = n < .1 && V > 9 ? 1 : 0;
    } else {      // thrown, not flying: weight pulls, the air can be leaned on a little
      const G = style.gravity || 17; v.y -= G * dt * (Math.abs(v.y) < 2.5 ? .8 : 1); want.set(Math.sin(yaw) * I.moveZ + r.x * I.moveX, 0, Math.cos(yaw) * I.moveZ + r.z * I.moveX); const fs = Math.hypot(v.x, v.z), n = Math.min(1, want.length()); if (n > .1 && !diving) { want.normalize(); const top = Math.max(fs, 9); v.x += (want.x * top - v.x) * (1 - Math.exp(-1.5 * dt)); v.z += (want.z * top - v.z) * (1 - Math.exp(-1.5 * dt)); }
      gliding = !!style.glide && !!I.jump && v.y < 2 && !rope.on && !diving; if (gliding) { v.y += (Math.max(-style.glide, -style.glide - (pitch > .1 ? pitch * 16 : 0)) - v.y) * (1 - Math.exp(-3.5 * dt)); const w2 = Math.max(12, fs) + (pitch > .1 ? pitch * 14 * dt : 0); t.set(Math.sin(yaw), 0, Math.cos(yaw)); v.x += (t.x * w2 - v.x) * (1 - Math.exp(-1.6 * dt)); v.z += (t.z * w2 - v.z) * (1 - Math.exp(-1.6 * dt)); }
      if (diving) { v.x *= Math.exp(-1.2 * dt); v.z *= Math.exp(-1.2 * dt); v.y = Math.max(v.y - 70 * dt, -70); }
      if (rope.on) { rope.t += dt; t.set(rope.p.x - P.x, rope.p.y - P.y - 1.6, rope.p.z - P.z); const d = t.length(); t.divideScalar(d || 1); rope.L = Math.max(6, rope.L - dt * 3.5); if (d > rope.L) { const out = -v.dot(t); if (out > 0) v.addScaledVector(t, out); v.addScaledVector(t, Math.min(9, (d - rope.L) * 5) * dt * 6); } want.set(Math.sin(yaw), 0, Math.cos(yaw)); v.addScaledVector(want, 7 * dt * (I.moveZ > 0 ? 1.6 : .7)); if (V > 38) v.multiplyScalar(Math.exp(-dt)); if (P.y > rope.p.y - 2) { rope.on = false; s.rise.x = 1; } }
    }
    // about to touch down: judged before contact
    const flat0 = Math.hypot(v.x, v.z), when = v.y < -.8 && !g0.wet && climbing <= 0 && !rope.on ? alt / -v.y : 9; spring(s.near, 1 - (diving ? smooth(.3, .8, when) : smooth(.2, .7, when)), diving ? 16 : 11, dt); if (F && s.near.x > .1 && flat0 > 5.5 && !diving && !boost) { const e = Math.exp(-(flat0 > 12 ? 7 : 3.2) * s.near.x * dt); v.x *= e; v.z *= e; }
    const steps = Math.max(1, Math.ceil(v.length() * dt / 1.2)), h = dt / steps; for (let i = 0; i < steps; i++) {
      const x = P.x + v.x * h, z = P.z + v.z * h; let y = P.y + v.y * h; const roof = city.roofAt(x, z);
      if (roof > 2.5 && y < roof - 1.6 && y > -1) {      // a wall
        const a = city.roofAt(x, P.z), b = city.roofAt(P.x, z), hitX = a > 2.5 && y < a - 1.6, hitZ = b > 2.5 && y < b - 1.6, sp = v.length(); if (style.wall && I.moveZ > .15 && climbing <= 0 && !rope.on) { climbOn(x, z); on.wall?.(P, wallN, sp); P.y = y; break; } if (climbing <= 0 && sp > 14) on.wall?.(P, wallN.set(hitX ? -Math.sign(v.x) : 0, 0, hitZ ? -Math.sign(v.z) : 0), sp); if (dash) dash = null; if (hitX || !hitZ) v.x *= -.1; else P.x = x; if (hitZ || !hitX) v.z *= -.1; else P.z = z; P.y = y; continue;
      }
      P.x = x; P.z = z; const g = floor(x, y, z); if (y < 2.4 && !g.wet) { const q = city.resolveCircle(x, z, .45); if (q.hit) { P.x = q.x; P.z = q.z; const d = v.x * q.nx + v.z * q.nz; if (d < 0) { v.x -= q.nx * d * 1.1; v.z -= q.nz * d * 1.1; } } }
      if (g.wet && y < g.sea - .35 && v.y < 0) { if (F && !diving) { y = g.sea - .3; v.y = Math.max(v.y * -.2, 1); } else { P.y = Math.max(g.y, g.sea - .5); on.splash?.(Math.abs(v.y)); if (diving) on.touch?.({ down: -v.y, slam: true, wet: true }); down0(true); return true; } }
      if (!g.wet && y <= g.y + .02 && v.y <= .5) { const flat = Math.hypot(v.x, v.z), down = -v.y; if (!F || diving || down > 15 || flat < 14 && down > .3) { pending = { down, slam: diving }; P.y = g.y; break; } y = g.y + .02; v.y = Math.max(.5, -v.y * .15); }
      P.y = y;
    }
    body3(dt, I, yaw, brake); return true;
  }
  /** the body: turned, tipped and banked along the way it goes */
  function body3(dt, I, yaw, brake) {
    const flat = Math.hypot(v.x, v.z), sp = v.length(), F = style.fly, ahead = v.x * Math.sin(yaw) + v.z * Math.cos(yaw), aiming = act.t > 0 && act.aim, to = climbing > 0 ? Math.atan2(-wallN.x, -wallN.z) : aiming ? Math.atan2(act.d.x, act.d.z) : flat > 4 && (ahead > 0 || !F) ? Math.atan2(v.x, v.z) : yaw, dh = wrap(to - P.h); s.turn.x = -dh; spring(s.turn, 0, climbing > 0 || aiming ? 13 : 8, dt); P.h = to + s.turn.x;
    spring(s.speed, flat, 7, dt); const near = clamp(s.near.x), br = clamp(spring(s.brake, brake, 9, dt)), dv = clamp(spring(s.dive, diving && v.y < -8 && near < .5 ? 1 : 0, 12, dt)), gl = clamp(spring(s.glide, gliding ? 1 : 0, 8, dt)), sw = clamp(spring(s.swing, rope.on ? 1 : 0, 10, dt)); spring(s.climb, climbing > 0 ? 1 : 0, 12, dt); spring(s.air, 1, 7, dt); const cl = clamp(s.climb.x);
    let pit; if (F) { const lie = smooth(3, F.lie || 30, Math.hypot(s.speed.x, v.y)) * (1 - br) * (1 - near); pit = clamp(Math.atan2(flat * (ahead < -2 ? -.4 : 1), Math.max(v.y, -sp * .8) + .001), -.5, 1.9) * lie * (F.flat ?? .95) - br * .45 * (1 - near); } else pit = clamp(flat * .012, 0, .3) * (1 - near) + gl * .75; pit = mix(pit, 2.2, dv); if (sw > .01) { t.set(rope.p.x - P.x, 0, rope.p.z - P.z); const fwd = t.x * Math.sin(P.h) + t.z * Math.cos(P.h); pit = mix(pit, clamp(Math.atan2(fwd, Math.max(4, rope.p.y - P.y)), -.8, .8), sw); } pit = mix(pit, -.05, cl) - near * (1 - dv) * .16;
    spring(s.pitch, pit, dv > .3 ? 14 : 7.5, dt); spring(s.roll, clamp(-dh * 1.8 + (I.moveX || 0) * .4, -1, 1) * (1 - near) * (1 - cl), 7, dt);
    { const c = Math.cos(P.h), n = Math.sin(P.h), d = Math.max(dt, .001), ax = (v.x - lagV.x) / d, ay = (v.y - lagV.y) / d, az = (v.z - lagV.z) / d, q = 1 - Math.exp(-7 * dt), m = .0026; lag.x += (clamp((ax * c - az * n) * m, -.18, .18) - lag.x) * q; lag.y += (clamp(ay * m, -.18, .18) - lag.y) * q; lag.z += (clamp((ax * n + az * c) * m, -.18, .18) - lag.z) * q; lagV.copy(v); }
    P.speed = 0; P.vy = v.y; P.grounded = false; P.swim = false; body.float(dt, s.pitch.x, s.roll.x); P.v = sp; speedNow = flat;
  }
  /** touch down: a flying frame first, then the legs take over at the speed it comes in with */
  function settle(dt, I, yaw) {
    const { down, slam } = pending, sp = Math.hypot(v.x, v.z), x = P.x, y = P.y, z = P.z, h = P.h, on2 = !slam && sp > .9; pending = null; air = diving = gliding = false; body.setPose(x, z, h, y);
    if (on2) { const q = body.poser; body.poser = null; hold.y = y; go.sprint = sp > STROLL; go.moveZ = Math.min(1, sp / (go.sprint ? RUN : STROLL)); const a = Math.atan2(v.x, v.z), n = Math.ceil(Math.min(sp, RUN) / 1.6) + 2; for (let i = 0; i < n; i++) body.update(.1, go, a, hold); for (let i = 0, was = Math.floor(body.phase * 2); i < 8 && Math.floor(body.phase * 2) === was; i++) body.update(.04, go, a, hold); body.poser = q; P.x = x; P.y = y; P.z = z; P.h = h; }
    P.vy = 0; P.grounded = true; speedNow = on2 ? sp : 0; if (sp > RUN && !style.run) force?.carry(v.x * (1 - RUN / sp), v.z * (1 - RUN / sp)); motion.contact(down, on2); v.set(0, 0, 0); if (slam || down > 16) slamT = slam ? .9 : .5; on.touch?.({ down, slam, wet: false }); return ground(dt, I, yaw, false);
  }
  function down0(wet) { air = diving = gliding = false; climbing = 0; rope.on = false; dash = null; motion.jolt(); body.setPose(P.x, P.z, P.h, P.y); P.grounded = false; P.vy = wet ? -.5 : Math.min(0, v.y); v.set(0, 0, 0); speedNow = 0; }

  /* the pose: the way of moving first, then whatever the power asks of the arms */
  const A = [new Float32Array(12), new Float32Array(12)], L = new Float32Array(8), one = [new Float32Array(12), new Float32Array(12)], G = { arm: [null, null], armW: [0, 0], armRate: [10, 10], leg: null, legRate: 12, back: 0, side: 0, head: 0, chest: 0, drop: 0, dropRate: 12, lag: null, grip: [.35, .35], ground: true, steady: [false, false], fly: false }, M = { back: 0, head: 0, grip: 0 }, dq = new THREE.Quaternion(), bd = new V3(), bf = new V3(), bt = new V3();
  function lay(name, k, first) { if (k < .002 && !first) return; const p = POSE[name], q = first ? 1 : clamp(k); for (let j = 0; j < 12; j++) { A[0][j] += (p.l[j] - A[0][j]) * q; A[1][j] += (p.r[j] - A[1][j]) * q; } if (p.legL) for (let j = 0; j < 4; j++) { L[j] += (p.legL[j] - L[j]) * q; L[j + 4] += (p.legR[j] - L[j + 4]) * q; } M.back += ((p.spine || 0) - M.back) * q; M.head += ((p.head ?? 0) - M.head) * q; M.grip += (p.grip - M.grip) * q; }
  function pose(dt, B) {
    G.arm[0] = G.arm[1] = G.leg = G.lag = null; G.back = style.stoop || 0; G.side = G.chest = G.drop = 0; G.head = -(style.stoop || 0) * .6; G.grip[0] = G.grip[1] = .35; G.steady[0] = G.steady[1] = false; G.ground = !air && P.grounded && !P.swim; G.fly = air; G.armW[0] = G.armW[1] = 1; G.armRate[0] = G.armRate[1] = 10; G.legRate = 12;
    if (air) {
      const near = clamp(s.near.x), rise = clamp(spring(s.rise, 0, style.fly ? 5.5 : 3.6, dt)), dv = clamp(s.dive.x), F = style.fly; if (F) { lay(F.rest || 'hover', 1, true); lay(F.pose || 'fly', smooth(3, F.lie || 30, Math.hypot(s.speed.x, v.y))); lay('brake', clamp(s.brake.x)); } else lay('fall', 1, true); lay('glide', clamp(s.glide.x)); lay('leap', rise * (1 - near)); if (lead && rise > .01) { const q = rise * rise, o = lead > 0 ? 0 : 4; L[o + 1] += .28 * q; L[o + 2] += .32 * q; L[o + 3] -= .6 * q; L[(o ? 0 : 4) + 2] -= .2 * q; } lay('swing', clamp(s.swing.x)); { const c = clamp(s.climb.x), w = .5 + .5 * Math.sin(climbPhase * 3.1416); lay('climb', c); lay('climb2', c * smooth(.2, .8, w)); } lay('dive', dv); lay('prep', near * (1 - dv));
      G.arm[0] = A[0]; G.arm[1] = A[1]; G.leg = L; G.back += M.back; const look = clamp(s.pitch.x, -.4, 1.5) * -.8; G.head += look * .75; G.chest = look * .25; G.lag = lag; G.grip[0] = G.grip[1] = M.grip;
    } else {
      lag.multiplyScalar(Math.exp(-6 * dt)); let n = '', w = 1; if (wind) { const run = P.speed > 1.2; n = 'crouch'; w = run ? .55 : .9; G.drop = run ? .1 : .24; G.dropRate = 18; G.back += .14; } else if (slamT > .3) { n = 'hero'; G.drop = .34; } else if (motion.sink.x > .1) { n = 'prep'; w = clamp(motion.sink.x / .26, .25, 1); }
      if (n) { const p = POSE[n]; G.arm[0] = p.l; G.arm[1] = p.r; G.armW[0] = G.armW[1] = w; G.grip[0] = G.grip[1] = p.grip; }
    }
    if (act.t > 0 && act.name) { const p = POSE[act.name]; if (p) { G.arm[0] = p.l; G.arm[1] = p.r; G.armW[0] = G.armW[1] = act.w; G.armRate[0] = G.armRate[1] = act.rate; G.grip[0] = G.grip[1] = p.grip; if (!air || !act.legs) { G.back += (p.spine || 0) * act.w; G.head += (p.head || 0); } if (act.drop && !air) { G.drop = Math.max(G.drop, act.drop); G.dropRate = 14; } } }
    if (act.t > 0 && act.aim) for (let i = 0; i < 2; i++) {      // that arm points at the target
      if (act.side !== 2 && act.side !== i) continue; const q = i ? -1 : 1, X = one[i]; if (!G.steady[0] && !G.steady[1]) dq.copy(B.begin()).invert(); bd.copy(act.d).applyQuaternion(dq); X[0] = bd.x * .53 + q * .02; X[1] = bd.y * .53 - .02; X[2] = bd.z * .53; X[3] = q * .8; X[4] = -1 + .9 * Math.abs(bd.y); X[5] = -.1 - .8 * Math.max(0, bd.y); bf.set(0, 1, 0).addScaledVector(bd, -bd.y); if (bf.lengthSq() < .05) bf.set(0, 0, -1); bf.normalize(); bt.crossVectors(bd, bf).multiplyScalar(q); if (act.fist) { bt.copy(bf); bf.copy(bd); } bf.toArray(X, 6); bt.toArray(X, 9); G.arm[i] = X; G.armW[i] = 1; G.armRate[i] = 20; G.steady[i] = true; G.grip[i] = act.fist ? 1 : 0;
    }
    motion.pose(dt, B, G);
  }
  return {
    motion, v, act, rope, style, poses: POSE, move, pose, jump, lift, P, get air() { return clamp(s.air.x); }, get flying() { return air; }, get speed() { return air ? v.length() : Math.max(P.speed, speedNow); }, get pace() { return speedNow; }, set pace(x) { speedNow = x; }, get pitch() { return s.pitch.x; }, get climbing() { return climbing > 0; }, get gliding() { return gliding; }, get diving() { return diving; }, get winding() { return wind > 0; }, get thrust() { return air ? (style.fly ? thrust : .3) : 0; }, get alt() { const g = floor(P.x, P.y, P.z); return air ? P.y - (g.wet ? g.sea : g.y) : 0; },
    /** a power takes the arms for a while: name of a pose, and whether an arm follows the aim */
    gesture(name, dur, o = {}) { act.name = name; act.t = dur; act.rate = o.rate || 14; act.w = o.w ?? 1; act.aim = !!o.d; if (o.d) act.d.copy(o.d); act.side = o.side ?? 1; act.fist = !!o.fist; act.drop = o.drop || 0; act.root = !!o.root; act.legs = false; },
    /** come straight down */
    dive() { if (!air) return false; diving = true; gliding = false; rope.on = false; climbing = 0; v.y = Math.min(v.y, -14); return true; },
    dash(d, speed, dur) { dash = { x: d.x * speed, y: air ? d.y * speed : 0, z: d.z * speed, t: dur }; },
    swing(p) { if (!air) return false; rope.on = true; rope.t = 0; rope.p.copy(p); rope.L = Math.max(7, Math.hypot(p.x - P.x, p.y - P.y - 1.6, p.z - P.z) * .92); climbing = 0; return true; },
    /** back to a plain body, standing or falling where it is */
    stop() { wind = 0; act.t = 0; dash = null; if (air) down0(false); }, reset() { motion.reset(); air = false; pending = null; wind = 0; rope.on = false; dash = null; climbing = 0; speedNow = 0; act.t = 0; v.set(0, 0, 0); for (const k in s) s[k].x = s[k].v = 0; },
  };
}
