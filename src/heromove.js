// HEROMOVE - how heroes and villains get about: they all leap, fly, land, swim and run, each in their own way (heroways.js), on one body with one set of springs (motion.js), so nothing ever snaps.
// The same mover drives the player's own body and the stand-in body of a villain you fight; whoever uses it hands in the same controls the player has.
import * as THREE from 'three';
import { createMotion, spring } from './motion.js';
import { POSE as SUIT, LANDING as KNEEL } from './suit.js';
import { WAYS, LANDINGS, sample, numbers, WIDE, SPINE, HEAD, GRIP, TWIST, SIDE, ROLL, PITCH, HEAVE } from './heroways.js';
const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const RUN = 5.5, STROLL = 1.6, WIND = .2, CADENCE = 1.3;      // running and walking speed of a person (m/s), how long the knees bend before a leap (s), how much quicker than a person the legs may go
const FASTEST = { Thigh: 34, Calf: 36, Foot: 36, UpperArm: 21, Forearm: 24, Hand: 24, Clavicle: 12, Spine: 9, Spine1: 9, Spine2: 9, Neck: 10, Head: 12 };      // no joint turns faster than this, whatever is asked of it (rad/s)

// poses: hands and feet from the shoulders and hips in metres (x out, y up, z ahead), elbow side, fingers, thumb; the same numbers the suit uses
const POSE = {
  brake: SUIT.brake, leap: SUIT.leap, crouch: SUIT.crouch, prep: SUIT.prep, carry: SUIT.carry,
  climb: { l: [.16, .42, .34, .8, -.5, -.2, 0, 1, .15, -.2, .1, -1], r: [-.18, .08, .40, -.8, -.6, 0, 0, 1, .15, .2, .1, -1], legL: [.12, -.42, .36, -.1], legR: [-.12, -.70, .16, .1], head: -.2, grip: .5 },
  climb2: { l: [.18, .08, .40, .8, -.6, 0, 0, 1, .15, -.2, .1, -1], r: [-.16, .42, .34, -.8, -.5, -.2, 0, 1, .15, .2, .1, -1], legL: [.12, -.70, .16, .1], legR: [-.12, -.42, .36, -.1], head: -.2, grip: .5 },
  dive: { l: [.18, .20, .50, .8, -.4, -.2, .1, .5, .85, -.4, -.8, .4], legL: [.07, -.60, -.10, .5], legR: [-.07, -.66, -.04, .5], head: .8, grip: 1 },                  // both fists down
  raise: { l: [.34, .46, .10, .9, -.1, -.3, .2, .95, .1, -.5, .1, .85], spine: -.16, head: -.3, grip: 0 },      // both hands high: calling something down
  gather: { l: [.13, -.26, .30, .9, -.2, -.4, -.4, .1, .9, 0, .9, .2], spine: .14, head: .1, grip: .6 },          // everything drawn in to the chest, before it goes out
  push: { l: [.12, -.02, .54, .9, -.6, 0, 0, .95, .2, -1, 0, 0], spine: .14, head: 0, grip: 0 },                                                                      // both palms out
  drawn: { l: [.20, -.16, .06, .8, -.2, -.8, -.1, .8, .6, -.8, .2, 0], spine: -.10, head: 0, grip: .1 },        // palms at the shoulders, ready to push
  slam: { l: [.16, -.42, .42, .9, -.1, -.2, .1, -.6, .8, -.3, .3, .9], spine: .5, head: -.3, grip: 1 },
  over: { l: [.16, .40, -.02, .9, .2, .2, -.1, .9, -.3, -.3, .2, .9], spine: -.20, head: -.1, grip: 1 },          // both fists above the head
  low: { l: [.30, -.30, .30, .7, -.4, -.6, .2, -.3, .9, 0, -1, 0], spine: .3, head: -.2, grip: 0 },                                                                    // reaching down to the ground
  hug: { l: [-.10, -.20, .30, .8, -.7, .1, -.9, .1, .3, 0, .1, -1], spine: .12, head: -.1, grip: .6 },
  wide: { l: [.52, .10, .12, .4, -.7, -.5, .8, .3, .5, 0, -.3, .95], spine: -.12, head: -.15, grip: .15 },                                                             // chest open: a shout, a pull
  shrug: { l: [.40, -.10, .22, .6, -.8, -.3, .6, .4, .7, -.3, .8, .4], spine: -.05, head: -.1, grip: .1 },
  cockR: { l: [.14, -.04, .46, .8, -.5, -.2, 0, .5, .85, -.7, .5, .1], r: [-.22, .10, -.24, -.8, -.2, -.5, .1, .8, .3, .6, 0, .7], spine: -.08, twist: -.55, side: -.08, grip: .8 },      // arm back behind the ear, the other one pointing ahead
  hurlR: { l: [.26, -.34, -.10, .7, 0, -.8, 0, -.8, .4, -.6, 0, .6], r: [-.02, .04, .54, -.8, -.3, 0, .1, .2, .95, .6, -.7, 0], spine: .30, twist: .45, side: .06, grip: .1 },
  afterR: { l: [.28, -.36, -.16, .7, 0, -.8, 0, -.8, .4, -.6, 0, .6], r: [.14, -.38, .28, -.9, -.2, -.1, .5, -.7, .4, .3, -.3, .9], spine: .38, twist: .55, side: .05, grip: .2 },
  hookR: { l: [.18, -.14, .36, .8, -.4, -.3, 0, .6, .7, -.7, .4, 0], r: [-.50, -.06, -.16, -.4, -.5, -.7, -.9, 0, -.2, 0, .9, .3], spine: .02, twist: -.70, grip: 1 },
};
for (const a of ['cock', 'hurl', 'after', 'hook']) { const p = POSE[a + 'R'], f = (q) => q.map((v, i) => (i % 3 ? v : -v)); POSE[a + 'L'] = { ...p, l: f(p.r), r: f(p.l), twist: -p.twist, side: -(p.side || 0) }; }
for (const k in POSE) { const p = POSE[k]; p.r ||= p.l.map((v, i) => (i % 3 ? v : -v)); p.n = numbers(p); }
/** what the arms do over the length of a power: [from when (share of it), pose, how quickly it is reached (1/s)]. Every blow is drawn back first and swings on afterwards. aim: from then on the arm follows the sight */
const MOVES = {
  throw: { keys: [[0, 'cock', 26], [.26, 'hurl', 30], [.52, 'after', 13]], step: 1 }, punch: { keys: [[0, 'cock', 34], [.24, 'aim', 36], [.66, 'after', 12]], step: 1 }, swing: { keys: [[0, 'hook', 26], [.22, 'aim', 26], [.60, 'after', 14]], step: 1 },
  push: { keys: [[0, 'drawn', 26], [.2, 'push', 28]], step: 1 }, slam: { keys: [[0, 'over', 26], [.3, 'slam', 30]], step: 1 }, raise: { keys: [[0, 'gather', 24], [.16, 'raise', 15]] }, wide: { keys: [[0, 'gather', 22], [.14, 'wide', 16]], step: 1 }, hug: { keys: [[0, 'wide', 20], [.24, 'hug', 20]] },
  low: { keys: [[0, 'raise', 18], [.26, 'low', 20]], step: 1 }, charge: { keys: [[0, 'gather', 12], [.6, 'shrug', 12]] },
};
const FIGHT = [.13, .085, .17, 0, -.15, .10, -.21, .35];      // one foot ahead, one behind: what a blow is struck from

/** style: { run, leap: [up, ahead], fly: { cruise, top, push }, wall, surf, stoop }
 *  on: { leave(v), touch({ down, slam, wet }), step(i), wall(p, n, v), splash(v) } */
export function createMover({ id, body, city, style, on = {}, world = null }) {
  const P = body.state, motion = createMotion(body), v = new V3(), want = new V3(), t = new V3(), f = new V3(), r = new V3(), lag = new V3(), lagV = new V3(), S = () => ({ x: 0, v: 0 }), F = style.fly;
  const way = WAYS[id] || WAYS.beaconreeve, s = {}; for (const k of ['pitch', 'roll', 'turn', 'speed', 'near', 'air', 'rise', 'brake', 'dive', 'climb', 'go', 'fast', 'twist', 'tipP', 'tipR', 'heave', 'load', 'loadR', 'fight', 'idle', 'trot', 'fall']) s[k] = S();
  let air = false, clock = 0, wind = 0, vy0 = 0, ahead0 = 0, lead = 0, foot = 0, diving = false, climbing = 0, climbPhase = 0, pending = null, thrust = 0, wasJump = false, dash = null, home = false, phase = Math.random(), down0 = 0, fightT = 0, speedNow = 0, limp = true, real = 0, falling = false;
  const still = { moveX: 0, moveZ: 0, sprint: false, jump: false, up: 0, weak: true }, wallN = new V3(), act = { name: '', t: 0, dur: 1, rate: 14, w: 1, aim: false, d: new V3(0, 0, 1), side: 0, drop: 0, root: false, fist: false }, arms = [{ t: 0, n: 9 }, { t: 0, n: 9 }], fl = { y: 0, wet: false, sea: 0 }, loop = new Float32Array(WIDE), mixed = new Float32Array(WIDE);
  const hold = { heightAt: () => hold.y, y: 0, isWater: () => false, resolveCircle: (x, z) => ({ x, z, hit: false }) }, go = { moveX: 0, moveZ: 0, sprint: false }, ctl = {}, big = () => body.object3D.scale.y || 1;
  function floor(x, y, z) { const roof = city.roofAt(x, z); fl.wet = false; if (roof > 2.5 && y > roof - 1.8) { fl.y = roof; return fl; } fl.y = city.heightAt(x, z); if (city.isWater(x, z)) { fl.wet = true; fl.sea = city.waveAt(x, z); if (style.surf && Math.hypot(v.x, v.z) > 6) { fl.wet = false; fl.y = Math.max(fl.y, fl.sea); } } return fl; }

  /** off the ground now, already moving */
  function lift(vx, vy, vz) { if (!air) { motion.jolt(P.grounded ? 1.15 : 1); const q = motion.tilt.rotation; s.pitch.x = clamp(q.x, -.5, 1.5); s.roll.x = clamp(q.z, -.6, .6); for (const k of ['turn', 'brake', 'near', 'dive', 'climb', 'go', 'fast', 'load', 'loadR']) s[k].x = s[k].v = 0; s.pitch.v = s.roll.v = 0; s.speed.x = Math.hypot(vx, vz); s.speed.v = 0; if (!down.on) { down.p = null; down.k.x = down.k.v = down.h.x = down.h.v = 0; } } air = true; falling = false; pending = null; wind = 0; diving = home = false; climbing = 0; v.set(vx, vy, vz); lagV.copy(v); s.rise.x = clamp(vy / 7); s.rise.v = 0; on.leave?.(v); }
  /** bend the knees, then go. ahead: extra speed the way it faces */
  function jump(up, ahead = 0) { if (air) return lift(v.x, up, v.z); if (wind) return; if (P.swim) return lift(Math.sin(P.h) * P.speed, up, Math.cos(P.h) * P.speed); if (!P.grounded) return lift(Math.sin(P.h) * P.speed, up, Math.cos(P.h) * P.speed); wind = 1e-4; vy0 = up; ahead0 = ahead; foot = Math.floor(body.phase * 2); }
  function winding(dt) { if (!wind) return; wind += dt; const run = P.speed > 1.2, now = Math.floor(body.phase * 2); if (run ? wind > .1 && (now !== foot || wind > .26) : wind > WIND) { lead = run ? (now ? 1 : -1) : 0; const sp = Math.max(P.speed, speedNow) + ahead0; lift(Math.sin(P.h) * sp, vy0, Math.cos(P.h) * sp); } else if (!run) foot = now; }

  /** one frame. I: the player's controls. True always: the mover does the moving */
  function move(dt, I, yaw, pitch, world2) {
    world = world2 || world; clock += dt; real = dt; if (act.t > 0) act.t -= dt; for (const a of arms) { a.t -= dt; a.n += dt; } fightT -= dt; if (falling) { ctl.weak = true; I = still; } const press = I.jump && !wasJump && !I.weak; wasJump = !!I.jump;
    if (dash) { dash.t -= dt; dash.e += dt; if (dash.t <= 0) dash = null; }
    if (pending) return settle(dt, I, yaw); if (air) return fly(dt, I, yaw, pitch, press); return ground(dt, I, yaw, press);
  }
  function ground(dt, I, yaw, press) {
    spring(s.air, 0, 7, dt); landing(dt, 0, I); if (press && P.swim) { lift(v.x, 8.5, v.z); return fly(dt, I, yaw, 0, false); } if (press) { down.quick = true; down.on = false; jump(style.leap[0], I.sprint || P.speed > 3 ? style.leap[1] : 0); } winding(dt); if (air) return fly(dt, I, yaw, 0, false);
    Object.assign(ctl, I); ctl.jump = false; const size = big(), pushed = Math.hypot(I.moveX, I.moveZ) > .3, fast = !I.weak && style.run && I.sprint && pushed && !P.swim, k = fast ? Math.max(style.run, size) : size, quick = clamp(speedNow / (size * RUN), 1, CADENCE); if (act.t > 0 && act.root) ctl.moveX = ctl.moveZ = 0;
    // the feet set the pace: a tall body covers more ground with the same step. Only the very fast are carried on past what their legs do, over water too
    const over = style.surf && speedNow > 7 && city.isWater(P.x, P.z), W = over ? surf : world; body.update(Math.min(.1, dt * quick), ctl, yaw, W); const own = P.speed * quick * size, aim = fast ? RUN * k : own;
    if (fast) speedNow += (aim - speedNow) * (1 - Math.exp(-(k > 3 ? 1.6 : 4) * dt)); else if (speedNow > own + .4) speedNow = Math.max(own, speedNow - (k > 3 || speedNow > 10 ? 4 + speedNow * 1.9 : 9 + speedNow * 5) * dt); else speedNow = own; if (P.swim) speedNow = P.speed; if (fast) speedNow = Math.max(speedNow, own);
    if (style.run > 4 && !pushed && speedNow > 9 && P.grounded && !down.p) { down.side = 1 - down.side; down.p = LANDINGS.skate[down.side]; down.on = true; down.t = 0; down.quick = false; down.slide = true; }      // from great speed one does not just stop
    const more = speedNow - P.speed * quick; if (more > .02 && !P.swim) slide(Math.sin(P.h) * more * dt, Math.cos(P.h) * more * dt, yaw, I); if (air) return true;
    if (!P.grounded && !P.swim && !wind && !I.weak && P.vy < -3) { const sp = Math.max(P.speed, speedNow); lift(Math.sin(P.h) * sp, P.vy, Math.cos(P.h) * sp); s.rise.x = 0; } else v.set(Math.sin(P.h) * speedNow, 0, Math.cos(P.h) * speedNow); return true;
  }
  const surf = { heightAt: (x, z) => (city.isWater(x, z) ? city.waveAt(x, z) : (world || city).heightAt(x, z)), isWater: () => false, resolveCircle: (...a) => city.resolveCircle(...a), waveAt: (x, z) => city.waveAt(x, z) };
  /** move a body that is on the ground, stopping at walls; a wall runner goes up instead */
  function slide(dx, dz, yaw, I) {
    const L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / .4)); for (let i = 0; i < n; i++) { const x = P.x + dx / n, z = P.z + dz / n, roof = city.roofAt(x, z); if (roof > 2.5 && P.y < roof - .6) { if (style.wall && I.moveZ > .2 && speedNow > 5) { climbOn(x, z); return; } speedNow *= .3; return; } const g = city.isWater(x, z) && style.surf ? city.waveAt(x, z) : city.heightAt(x, z); if (g > P.y + .9) { speedNow *= .3; return; } if (city.isWater(x, z) && !style.surf && !city.isWater(P.x, P.z)) { speedNow = Math.min(speedNow, 5); } const q = P.y < 2.4 ? city.resolveCircle(x, z, .45) : null; if (q?.hit) { P.x = q.x; P.z = q.z; const d = (dx * q.nx + dz * q.nz) / (L || 1); if (d < -.6) { speedNow *= .5; on.wall?.(P, q, L); return; } } else { P.x = x; P.z = z; } if (P.grounded && Math.abs(g - P.y) < .9) P.y = g; else if (P.grounded && g < P.y - .9) { const sp = speedNow; lift(Math.sin(P.h) * sp, 1.5, Math.cos(P.h) * sp); return; } }
  }
  function climbOn(x, z) { const a = city.roofAt(x, P.z) > P.y + .6, b = city.roofAt(P.x, z) > P.y + .6; wallN.set(a ? Math.sign(P.x - x) : 0, 0, b || !a ? Math.sign(P.z - z) : 0).normalize(); if (!air) lift(0, style.wall, 0); climbing = .25; s.rise.x = 0; }

  function fly(dt, I, yaw, pitch, press) {
    const cp = Math.cos(pitch), V = v.length(), boost = !!I.sprint; f.set(Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp); r.set(-Math.cos(yaw), 0, Math.sin(yaw)); const g0 = floor(P.x, P.y, P.z), alt = P.y - (g0.wet ? g0.sea : g0.y); let brake = 0, up = I.up || 0; if (home && (I.jump || up > 0 || alt > 4)) home = false; if (home && !dash) up = -1;
    if (dash) { const e = 1 - Math.exp(-26 * dt), out = smooth(0, .09, dash.t); v.x += (dash.x * (.35 + .65 * out) - v.x) * e; v.z += (dash.z * (.35 + .65 * out) - v.z) * e; v.y += ((home ? clamp((.16 - alt) * 9, -6, 9) : Math.max(dash.y, v.y * .5)) - v.y) * e; }      // a sudden rush still takes a few frames to get going and to end
    else if (climbing > 0) {      // up the wall for as long as you push into it
      climbing -= dt; const push = I.moveZ > .15; v.x += (-wallN.x * 1.5 - v.x) * .3; v.z += (-wallN.z * 1.5 - v.z) * .3; v.y += ((push ? style.wall : -1.5) - v.y) * (1 - Math.exp(-8 * dt)); climbPhase += dt * Math.abs(v.y) * .32; if (press) { climbing = 0; v.set(wallN.x * 9, 9, wallN.z * 9); s.rise.x = 1; } else { const inside = city.roofAt(P.x - wallN.x * 1.1, P.z - wallN.z * 1.1); if (inside > P.y - .2 && inside > 2.5) climbing = .2; else { climbing = 0; v.set(-wallN.x * 6, 6.5, -wallN.z * 6); } }
    } else if (falling) { v.x *= Math.exp(-.8 * dt); v.z *= Math.exp(-.8 * dt); v.y = Math.max(v.y - 16 * dt, -24); thrust = 0; }      // the costume is going: nothing holds you up any more
    else if (!diving) {
      want.set(0, 0, 0).addScaledVector(f, I.moveZ).addScaledVector(r, I.moveX); want.y += up; const n = want.length(); if (n > 1) want.divideScalar(n); const go2 = boost && n > .1; thrust += ((go2 ? 1 : .3 + Math.min(1, n) * .3) - thrust) * (1 - Math.exp(-6 * dt));
      if (go2) { t.copy(want).normalize(); const along = Math.max(v.dot(t), 0); v.lerp(t.multiplyScalar(Math.max(along, V * .985)), 1 - Math.exp(-2.6 * dt)); v.addScaledVector(want.normalize(), F.push * (1 - .5 * clamp(V / F.top)) * dt); const cap = F.top; if (V > cap) v.multiplyScalar(Math.exp(-(V - cap) * .12 * dt)); } else { want.multiplyScalar(Math.max(F.cruise, n > .1 ? V * .9 : 0)); const e = 1 - .8 * clamp(s.near.x); want.x *= e; want.z *= e; v.lerp(want, 1 - Math.exp(-(n > .1 ? 2.4 : 1.8) * dt)); }
      if (up < 0 && !boost && alt < 12) v.y = Math.max(v.y, -2.7 - alt * 1.7); brake = n < .1 && V > 9 ? 1 : 0;
    } else { v.x *= Math.exp(-1.2 * dt); v.z *= Math.exp(-1.2 * dt); v.y = Math.max(v.y - 70 * dt, -70); }
    // about to touch down: judged before contact
    const flat0 = Math.hypot(v.x, v.z), when = v.y < -.8 && !g0.wet && climbing <= 0 && !dash ? alt / -v.y : 9, dip = (up < 0 || falling) && g0.wet; spring(s.near, 1 - (diving ? smooth(.3, .8, when) : smooth(.2, .7, when)), diving ? 16 : 11, dt); if (s.near.x > .1 && flat0 > 5.5 && !diving && !boost) { const e = Math.exp(-(flat0 > 12 ? 7 : 3.2) * s.near.x * dt); v.x *= e; v.z *= e; }
    down0 = -v.y; if (!down.p && !down.on && s.near.x > .03 && when < .75 && !home) pick(I, flat0); landing(dt, clamp(s.near.x), I);
    const n2 = Math.max(1, Math.ceil(v.length() * dt / 1.2)), h = dt / n2; for (let i = 0; i < n2; i++) {
      const x = P.x + v.x * h, z = P.z + v.z * h; let y = P.y + v.y * h; const roof = city.roofAt(x, z);
      if (roof > 2.5 && y < roof - 1.6 && y > -1) {      // a wall
        const a = city.roofAt(x, P.z), b = city.roofAt(P.x, z), hitX = a > 2.5 && y < a - 1.6, hitZ = b > 2.5 && y < b - 1.6, sp = v.length(); if (style.wall && I.moveZ > .15 && climbing <= 0) { climbOn(x, z); on.wall?.(P, wallN, sp); P.y = y; break; } if (climbing <= 0 && sp > 14) on.wall?.(P, wallN.set(hitX ? -Math.sign(v.x) : 0, 0, hitZ ? -Math.sign(v.z) : 0), sp); if (dash) dash = null; if (hitX || !hitZ) v.x *= -.1; else P.x = x; if (hitZ || !hitX) v.z *= -.1; else P.z = z; P.y = y; continue;
      }
      P.x = x; P.z = z; const g = floor(x, y, z); if (y < 2.4 && !g.wet) { const q = city.resolveCircle(x, z, .45); if (q.hit) { P.x = q.x; P.z = q.z; const d = v.x * q.nx + v.z * q.nz; if (d < 0) { v.x -= q.nx * d * 1.1; v.z -= q.nz * d * 1.1; } } }
      if (g.wet && y < g.sea - .35 && v.y < 0) { if (!dip && !diving) { y = g.sea - .3; v.y = Math.max(v.y * -.2, 1); } else if (y < g.sea - .9 || diving) { P.y = Math.max(g.y, y); on.splash?.(Math.abs(v.y)); if (diving) on.touch?.({ down: -v.y, slam: true, wet: true }); ground0(true); return ground(dt, I, yaw, false); } }      // into the water only when you ask for it
      if (!g.wet && y <= g.y + .02 && v.y <= .5) { const flat = Math.hypot(v.x, v.z), fell = -v.y; if (!dash && (diving || fell > 15 || home || flat < 14 && fell > .3)) { pending = { down: fell, slam: diving }; P.y = g.y; break; } y = g.y + .02; v.y = Math.max(.5, -v.y * .15); }
      P.y = y;
    }
    body3(dt, I, yaw, brake); return true;
  }
  /** the body: turned, tipped and banked along the way it goes, each in its own manner */
  function body3(dt, I, yaw, brake) {
    const flat = Math.hypot(v.x, v.z), sp = v.length(), ahead = v.x * Math.sin(yaw) + v.z * Math.cos(yaw), aiming = act.t > 0 && act.aim, along = yaw + wrap(Math.atan2(v.x, v.z) - yaw) * smooth(2.5, 6, flat) * smooth(.05, .6, ahead / (flat + .1)), to = climbing > 0 ? Math.atan2(-wallN.x, -wallN.z) : aiming ? Math.atan2(act.d.x, act.d.z) : along, dh = wrap(to - P.h); s.turn.x = -dh; spring(s.turn, 0, climbing > 0 ? 13 : aiming ? 11 : 8, dt); const h0 = P.h; P.h = to + s.turn.x; const rate = wrap(P.h - h0) / Math.max(dt, .001);
    spring(s.speed, flat, 7, dt); const near = clamp(s.near.x), br = clamp(spring(s.brake, brake, 8, dt)), dv = clamp(spring(s.dive, diving && v.y < -8 && near < .5 ? 1 : 0, 11, dt)); spring(s.climb, climbing > 0 ? 1 : 0, 12, dt); spring(s.air, 1, 7, dt); const cl = clamp(s.climb.x);
    const g = clamp(spring(s.go, dash ? 1 : smooth(2, F.cruise * .7, Math.hypot(s.speed.x, v.y * .7)) * (1 - br), 6, dt)), q = clamp(spring(s.fast, dash ? 1 : smooth(F.cruise * 1.12, F.cruise + (F.top - F.cruise) * .5, sp), 5, dt)), T = way.turns, u = mix(mix(T[0], T[1], g), T[2], q * g), was = phase; phase = (phase + u * dt * (1 - near * .5)) % 1; if (way.steps) for (let i = 0; i < 2; i++) { const at = i ? .6 : .1; if (near < .3 && (was < at && phase >= at || phase < was && at < .2 && phase >= at && was > .5)) on.step?.(i); }
    const back2 = ahead < -2 ? -.5 : 1, A = way.tilt, level = flat / (sp + 2); let pit = mix(A[0], mix(A[1], A[2], q) * back2 * mix(.35, 1, level), g); pit -= clamp(v.y * .012, -.35, .35) * g * (A[2] > 1 ? 1.6 : .6); pit = pit * (1 - near) - br * .36 * (1 - near); pit = mix(pit, 1.9, dv); pit = mix(pit, -.05, cl) - near * (1 - dv) * .12;
    { const c = Math.cos(P.h), n = Math.sin(P.h), d = Math.max(dt, .001), ax = (v.x - lagV.x) / d, ay = (v.y - lagV.y) / d, az = (v.z - lagV.z) / d, e = 1 - Math.exp(-7 * dt), m = .0026, fw = ax * n + az * c, sd = ax * c - az * n; lag.x += (clamp(sd * m, -.16, .16) - lag.x) * e; lag.y += (clamp(ay * m, -.16, .16) - lag.y) * e; lag.z += (clamp(fw * m, -.16, .16) - lag.z) * e; lagV.copy(v);
      if (way.load) for (const [o, to2] of [[s.load, clamp(fw * .018, -.45, .45)], [s.loadR, clamp(-sd * .018, -.4, .4)]]) { o.v += ((to2 - o.x) * 7.3 - o.v * 1.05) * dt; o.x += o.v * dt; } }      // hung from above: it swings after every change, and takes its time to settle
    const free = (1 - near) * (1 - dv) * (1 - cl); spring(s.pitch, pit + (way.load ? s.load.x * free : 0), dv > .3 ? 12 : 6.5, dt); spring(s.roll, (clamp(-rate * .2 * (.4 + g) * way.bank + (I.moveX || 0) * .28 * (.5 + .5 * g), -.95, .95) + (way.load ? s.loadR.x : 0)) * (1 - near) * (1 - cl), 6, dt);
    P.speed = 0; P.vy = v.y; P.grounded = false; P.swim = false; body.float(dt, s.pitch.x + clamp(s.tipP.x, -.8, .8), s.roll.x + clamp(s.tipR.x, -.5, .5)); P.v = sp; speedNow = flat;
  }

  /* how to come down: picked while still in the air, never the same side twice running; on the ground the pose is held, then let go, at once if you want to move */
  const down = { p: null, side: 0, on: false, t: 0, free: 0, quick: false, slide: false, k: S(), h: S(), up: S(), stance: { k: 0, foot: null, knee: -1, back: 0, hand: null, handK: 0, rise: 0, quick: false } }, guard = { k: 0, foot: FIGHT, knee: -1, back: .02, hand: [null, null], handK: 0, rise: .4, quick: false };
  const deep = (d = down.p) => !!d && (d.name === 'slam' || d.name === 'twin' || d.name === 'skid');
  function pick(I, flat) { const push = Math.hypot(I.moveX, I.moveZ) > .2; if (!diving && push && flat > 1.2) return; if (!diving && down0 < 1) return; const L = way.land, name = diving ? (L[2] === 'sumo' ? 'sumo' : down.side ? 'slam' : 'twin') : L[down0 < 3.2 && flat < 7 ? 0 : down0 < 13 ? 1 : 2]; down.side = 1 - down.side; down.p = (LANDINGS[name] || KNEEL[name])[down.side]; down.on = down.slide = false; down.t = 0; }
  function landing(dt, n, I) {
    const d = down, p = d.p; if (!p) return; let to = 0, rate = 15;
    if (air) { to = n; rate = diving ? 20 : 14; if (n < .04 && d.k.x < .05) { d.p = null; d.k.x = d.h.x = 0; return; } }
    else { d.t += dt; const push = I && Math.hypot(I.moveX, I.moveZ) > .2, glide = (p.name === 'skid' || p.name === 'skate') && speedNow > 2; if (push && (!glide || d.t > .25) || wind || !P.grounded || P.swim) { d.quick = true; d.on = false; } if (d.t > p.hold && !glide) d.on = false; to = d.on ? 1 : 0; d.free = d.on ? 0 : d.free + dt; rate = d.on ? (d.slide ? 10 : 20) : d.quick ? mix(5, 15, smooth(.02, .2, d.free)) : 5.5; }
    spring(d.k, to, rate, dt); spring(d.h, air ? to * .9 : to, d.on || air ? rate : d.quick ? 19 : rate * 1.6, dt); spring(d.up, !air && !d.on ? 1 : 0, 20, dt); if (!air && !d.on && d.k.x < .004) { d.p = null; d.k.x = d.k.v = d.h.x = d.h.v = d.up.x = d.up.v = 0; }
    const st = d.stance, tip = Math.abs(s.pitch.x) * (air ? 1 : 0); st.k = clamp(d.k.x) * (1 - smooth(.3, 1.9, tip)); st.handK = clamp(d.h.x) * (1 - smooth(.2, 1.6, tip)); st.rise = clamp(d.up.x); st.foot = p.foot; st.knee = p.knee ? (p.foot[3] ? 0 : 1) : -1; st.hand = p.hand; st.back = p.set; st.quick = deep(p);
  }
  /** touch down: a flying frame first, then the legs take over at the speed it comes in with */
  function settle(dt, I, yaw) {
    const { down: fell, slam } = pending, sp = Math.hypot(v.x, v.z), x = P.x, y = P.y, z = P.z, h = P.h, p = down.p, push = Math.hypot(I.moveX, I.moveZ) > .2, on2 = !slam && sp > .9 && (!p || push); pending = null; if (p) { down.on = true; down.t = 0; down.quick = false; } air = diving = home = falling = false; body.setPose(x, z, h, y);
    if (on2) { const q = body.poser; body.poser = null; hold.y = y; go.sprint = sp > STROLL; go.moveZ = Math.min(1, sp / (go.sprint ? RUN : STROLL)); const a = Math.atan2(v.x, v.z), n = Math.ceil(Math.min(sp, RUN) / 1.6) + 2; for (let i = 0; i < n; i++) body.update(.1, go, a, hold); for (let i = 0, was = Math.floor(body.phase * 2); i < 8 && Math.floor(body.phase * 2) === was; i++) body.update(.04, go, a, hold); body.poser = q; P.x = x; P.y = y; P.z = z; P.h = h; }
    P.vy = 0; P.grounded = true; speedNow = slam ? 0 : sp; motion.contact(fell, on2, p ? p.drop : 0, slam ? 21 : 16); v.set(0, 0, 0); on.touch?.({ down: fell, slam, wet: false }); return ground(dt, I, yaw, false);
  }
  function ground0(wet) { air = diving = home = falling = false; climbing = 0; dash = null; down.p = null; down.k.x = down.k.v = down.h.x = down.h.v = 0; motion.jolt(); body.setPose(P.x, P.z, P.h, P.y); P.grounded = false; P.vy = wet ? Math.max(v.y * .4, -2.5) : Math.min(0, v.y); if (!wet) P.speed = Math.min(RUN, Math.hypot(v.x, v.z)); v.set(0, 0, 0); speedNow = 0; }

  /* the pose: the way of moving first, then whatever the power asks of the arms */
  const one = [new Float32Array(12), new Float32Array(12)], A = [mixed.subarray(0, 12), mixed.subarray(12, 24)], L = mixed.subarray(24, 32), G = { arm: [null, null], armW: [0, 0], armRate: [10, 10], leg: null, legRate: 12, back: 0, side: 0, head: 0, chest: 0, drop: 0, dropRate: 12, lag: null, grip: [.35, .35], ground: true, steady: [false, false], fly: false, stance: null }, dq = new THREE.Quaternion(), bd = new V3(), bf = new V3(), bt = new V3();
  const gait = { l: new Float32Array(12), r: new Float32Array(12), grip: .4 }; const lay = (n, k) => { if (k < .002) return; for (let j = 0; j < WIDE; j++) mixed[j] += (n[j] - mixed[j]) * k; }, upper = (n, k) => { if (k < .002) return; for (let j = 0; j < 24; j++) mixed[j] += (n[j] - mixed[j]) * k; mixed[SPINE] += (n[SPINE] - mixed[SPINE]) * k; mixed[HEAD] += (n[HEAD] - mixed[HEAD]) * k; mixed[GRIP] += (n[GRIP] - mixed[GRIP]) * k; };
  const caps = Object.keys(FASTEST).flatMap((n) => (body.joints['Bip01_' + n] ? [n] : ['L_' + n, 'R_' + n]).map((m) => ({ n: m, b: body.joints['Bip01_' + m], w: FASTEST[n], arm: /Arm|Hand/i.test(n), q: new THREE.Quaternion() }))), at0 = new V3(NaN), c0 = new THREE.Quaternion();
  function pose(dt, B) {
    if (real) dt = real;      // fast legs run on a quicker clock; the springs do not
    G.arm[0] = G.arm[1] = G.leg = G.lag = G.stance = null; G.back = style.stoop || 0; G.side = G.chest = G.drop = 0; G.head = -(style.stoop || 0) * .6; G.grip[0] = G.grip[1] = .35; G.steady[0] = G.steady[1] = false; G.ground = !air && P.grounded && !P.swim; G.fly = air; G.armW[0] = G.armW[1] = 1; G.armRate[0] = G.armRate[1] = 10; G.legRate = 12; let twist = 0, tipP = 0, tipR = 0, heave = 0, quickArm = false;
    if (air) {
      const near = clamp(s.near.x), rise = clamp(spring(s.rise, 0, 4.2, dt)), dv = clamp(s.dive.x), g = clamp(s.go.x), q = clamp(s.fast.x), calm = (1 - near) * (1 - dv) * (1 - clamp(s.climb.x)), live = calm * (1 - rise * .8); sample(way.rest, phase, mixed); if (g > .002) lay(sample(way.go, phase, loop), g); if (q * g > .002) lay(sample(way.fast, phase, loop), q * g);
      lay(POSE.brake.n, clamp(spring(s.fall, falling ? .9 : 0, 7, dt))); lay(POSE.brake.n, clamp(s.brake.x) * (way.steps || way.lines || way.ice ? .3 : .85)); lay(POSE.leap.n, rise * (1 - near)); if (lead && rise > .01) { const e = rise * rise, o = lead > 0 ? 0 : 4; L[o + 1] += .28 * e; L[o + 2] += .32 * e; L[o + 3] -= .6 * e; L[(o ? 0 : 4) + 2] -= .2 * e; } { const c = clamp(s.climb.x), w = .5 + .5 * Math.sin(climbPhase * 3.1416); lay(POSE.climb.n, c); lay(POSE.climb2.n, c * smooth(.2, .8, w)); } lay(POSE.dive.n, dv); lay(POSE.prep.n, near * (1 - dv));
      twist = mixed[TWIST] * live; tipP = mixed[PITCH] * live; tipR = mixed[ROLL] * live; heave = mixed[HEAVE] * live; G.side = mixed[SIDE] * live; const p = down.p, k = down.stance.k; if (p && k > .003) { for (let j = 0; j < 12; j++) { A[0][j] += (p.l[j] - A[0][j]) * k; A[1][j] += (p.r[j] - A[1][j]) * k; } G.stance = down.stance; G.drop = p.drop * k; G.dropRate = 15; G.side += p.side * k; G.back += p.back * k; G.head += p.head * k; }
      G.arm[0] = A[0]; G.arm[1] = A[1]; G.leg = L; G.back += mixed[SPINE]; const look = clamp(s.pitch.x + s.tipP.x, -.5, 1.5) * -.8; G.head += look * .75 + mixed[HEAD] * .5; G.chest = look * .25; G.lag = lag; G.grip[0] = G.grip[1] = mixed[GRIP]; G.armRate[0] = G.armRate[1] = mix(11, way.arm || 10, live); G.legRate = mix(12, way.leg || 12, live); if (p && k > .003) { G.grip[0] = mix(G.grip[0], p.grip[0], k); G.grip[1] = mix(G.grip[1], p.grip[1], k); }
    } else {
      lag.multiplyScalar(Math.exp(-6 * dt)); const sp = P.speed, run = way.run, kr = clamp(spring(s.trot, run && G.ground && speedNow > run.from && !ctl.weak ? 1 : 0, 9, dt)), ki = clamp(spring(s.idle, way.idle && !ctl.weak && G.ground && sp < 2.6 && !wind && !down.p ? 1 : 0, 6, dt)); let n = null, w = 1;
      if (wind) { const fast = sp > 1.2; n = POSE.crouch; w = fast ? .55 : .9; G.drop = fast ? .1 : .24; G.dropRate = 18; G.back += .14; } else if (down.p) { const p = down.p; G.stance = down.stance; if (down.on) { n = p; G.drop = p.drop; G.dropRate = deep(p) ? 21 : down.slide ? 9 : 16; G.back = p.back; G.side = p.side; G.head = p.head; G.armRate[0] = G.armRate[1] = down.slide ? 11 : 19; } else if (down.quick) G.dropRate = 20; } else if (motion.sink.x > .1) { n = POSE.prep; w = clamp(motion.sink.x / .26, .25, 1); } else if (kr > .01 || ki > .01) {      // arms carried in their own manner, and swung with the step all the same
        const g = kr > .5 || !way.idle, m = g ? run : way.idle, amp = (g ? (1 - run.w) * .32 : .13 * smooth(.3, 1.4, sp)) * 1, c = Math.cos(body.phase * 6.2832) * amp; n = gait; gait.grip = m.grip ?? .4; gait.l.set(m.n.subarray(0, 12)); gait.r.set(m.n.subarray(12, 24)); gait.l[2] -= c; gait.r[2] += c; gait.l[1] += Math.abs(c) * .25; gait.r[1] += Math.abs(c) * .25; gait.l[8] -= c; gait.r[8] += c; w = g ? kr : ki; G.back += (run?.back || 0) * kr; const e = mix(6, 24, smooth(.3, 3, sp)); G.armRate[0] = G.armRate[1] = e; }
      if (n) { const a = n.n ? n.n.subarray(0, 12) : n.l, b = n.n ? n.n.subarray(12, 24) : n.r; G.arm[0] = a; G.arm[1] = b; G.armW[0] = G.armW[1] = w; if (Array.isArray(n.grip)) { G.grip[0] = n.grip[0]; G.grip[1] = n.grip[1]; } else G.grip[0] = G.grip[1] = n.grip ?? .4; }
      const want2 = fightT > 0 && G.ground && sp < .5 && !wind && !down.p; spring(s.fight, want2 ? 1 : 0, want2 ? 13 : 8, dt); guard.k = clamp(s.fight.x); if (!G.stance && guard.k > .003) { G.stance = guard; G.drop = Math.max(G.drop, .075 * guard.k); }
    }
    if (act.t > 0 && act.name) {
      const M = MOVES[act.name]; let name = act.name, rate = act.rate, sideName = act.side === 0 ? 'L' : 'R'; if (M) { const u = 1 - act.t / act.dur; for (const k of M.keys) if (u >= k[0]) { name = k[1]; rate = k[2]; } quickArm = rate > 23; } const p = POSE[name] || POSE[name + sideName];
      if (name === 'aim') { twist = (act.side ? 1 : -1) * .5; G.back += .16; arms[act.side].t = Math.max(arms[act.side].t, .05); const q = POSE['hurl' + sideName], o = 1 - act.side; G.arm[o] = o ? q.r : q.l; G.armW[o] = 1; G.armRate[o] = 22; G.grip[o] = .8; } else if (p) { G.arm[0] = p.l; G.arm[1] = p.r; G.armW[0] = G.armW[1] = act.w; G.armRate[0] = G.armRate[1] = rate; G.grip[0] = G.grip[1] = act.fist ? 1 : p.grip; const e = act.w * (air ? .6 : 1); G.back += (p.spine || 0) * e; G.head += (p.head || 0); G.side += (p.side || 0) * e; twist = (p.twist || 0) * e; tipP *= .4; }
      if (act.drop && !air && name !== 'over' && name !== 'raise') { G.drop = Math.max(G.drop, act.drop); G.dropRate = 14; }
    }
    for (let i = 0; i < 2; i++) {      // an arm that points at the target. It stays up between quick shots, and every shot kicks it back a little
      const a = arms[i]; if (a.t <= 0) continue; const q = i ? -1 : 1, X = one[i], u = Math.max(0, a.n - .08) / .045, kick = act.fist ? 0 : .13 * u * Math.exp(1 - u), far = .53 - kick; if (!G.steady[0] && !G.steady[1]) dq.copy(B.begin()).invert(); bd.copy(act.d).applyQuaternion(dq); X[0] = bd.x * far + q * .02; X[1] = bd.y * far - .02 + kick * .5; X[2] = bd.z * far; X[3] = q * .8; X[4] = -1 + .9 * Math.abs(bd.y); X[5] = -.1 - .8 * Math.max(0, bd.y); bf.set(0, 1, 0).addScaledVector(bd, -bd.y); if (bf.lengthSq() < .05) bf.set(0, 0, -1); bf.normalize(); bt.crossVectors(bd, bf).multiplyScalar(q); if (act.fist) { bt.copy(bf); bf.copy(bd); } bf.toArray(X, 6); bt.toArray(X, 9); G.arm[i] = X; G.armW[i] = 1; G.armRate[i] = act.fist ? 34 : 24; G.steady[i] = true; G.grip[i] = act.fist ? 1 : 0; quickArm = true; if (!act.name) twist += q * -.16;
    }
    // the turn of the chest, and the slow rise and fall of the whole body, each on its own spring
    spring(s.tipP, tipP, 12, dt); spring(s.tipR, tipR, 9, dt); spring(s.heave, heave, 10, dt); const tw = spring(s.twist, twist, quickArm ? 20 : 10, dt); if (Math.abs(tw) > .003) { B.begin(); B.bend('Spine', 0, 1, 0, tw * .34); B.bend('Spine1', 0, 1, 0, tw * .34); B.bend('Spine2', 0, 1, 0, tw * .32); B.bend('Neck', 0, 1, 0, -tw * .4); B.bend('Head', 0, 1, 0, -tw * .4); }
    motion.pose(dt, B, G); if (Math.abs(s.heave.x) > .001) { B.begin(); B.drop(0, s.heave.x * big(), 0); }
    // the last word: an arm asked to swing right past its own shoulder would flip round in one frame; here it takes as long as an arm takes
    const far = Math.hypot(P.x - at0.x, P.y - at0.y, P.z - at0.z) < 6 + v.length() * dt * 2; at0.set(P.x, P.y, P.z); let held = false; for (const c of caps) { const most = c.w * (c.arm && quickArm ? 1.35 : 1) * dt, a = c.q.angleTo(c.b.quaternion); if (far && !limp && a > most) { c0.copy(c.b.quaternion); B.bend(c.n, 1, 0, 0, 1e-4); c.b.quaternion.copy(c.q).slerp(c0, most / a); held = true; } c.q.copy(c.b.quaternion); } limp = false; if (held) motion.tilt.updateWorldMatrix(false, true);
  }
  return {
    motion, v, act, style, way, down, poses: POSE, move, pose, jump, lift, P, get air() { return clamp(s.air.x); }, get flying() { return air; }, get speed() { return air ? v.length() : Math.max(P.speed, speedNow); }, get pace() { return speedNow; }, set pace(x) { speedNow = x; }, get pitch() { return s.pitch.x; }, get climbing() { return climbing > 0; }, get diving() { return diving; }, get winding() { return wind > 0; }, get thrust() { return air ? thrust : 0; }, get alt() { const g = floor(P.x, P.y, P.z); return air ? P.y - (g.wet ? g.sea : g.y) : 0; },
    /** where the loop of the flight is (0..1), how far it is from hanging still to being on its way, and how near the ground */
    get phase() { return phase; }, get going() { return clamp(s.go.x); }, get near() { return clamp(s.near.x); }, get rushing() { return !!dash; },
    /** a power takes the arms for a while: name of a move or a pose ('' for only pointing), and whether an arm follows the sight (d) */
    gesture(name, dur, o = {}) { act.name = name; act.t = act.dur = dur; act.rate = o.rate || 14; act.w = o.w ?? 1; act.aim = !!o.d; act.side = o.side ?? 1; act.fist = !!o.fist; act.drop = o.drop || 0; act.root = !!o.root; if (o.d) { act.d.copy(o.d); if (!name) { const a = arms[act.side]; if (a.t < -.1) a.n = 0; else a.n = .03; a.t = Math.max(dur, .5); } } else for (const a of arms) a.t = 0; if (!name || MOVES[name]?.step) fightT = dur + .5; },
    /** come straight down */
    dive() { if (!air) return false; diving = true; climbing = 0; home = false; down.p = null; down.k.x = 0; v.y = Math.min(v.y, -6); return true; },
    /** a rush: from the ground it skims along it and sets you down again */
    dash(d, speed, dur) { if (!air) { const sp = Math.max(speedNow, P.speed); lift(Math.sin(P.h) * sp, .6, Math.cos(P.h) * sp); s.rise.x = 0; home = true; } dash = { x: d.x * speed, y: d.y * speed, z: d.z * speed, t: dur, e: 0 }; },
    /** back to a plain body, standing or falling where it is */
    stop(now = true) { wind = 0; act.t = 0; arms[0].t = arms[1].t = 0; dash = null; if (!air) return; if (now) ground0(false); else { falling = true; diving = false; climbing = 0; } }, reset() { motion.reset(); air = home = diving = falling = false; pending = null; wind = 0; dash = null; climbing = 0; speedNow = 0; act.t = 0; fightT = 0; limp = true; arms[0].t = arms[1].t = 0; down.p = null; down.on = false; v.set(0, 0, 0); lag.set(0, 0, 0); for (const k in s) s[k].x = s[k].v = 0; for (const o of [down.k, down.h, down.up]) o.x = o.v = 0; },
  };
}
