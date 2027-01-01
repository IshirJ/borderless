// BORDERLESS car physics. Pure JS, fixed 120 Hz with interpolation, no allocations per substep.
// Frame: heading h, forward=(sin h,cos h), left=(cos h,-sin h). Origin = centre of gravity, ground level at rest.
// Outputs: steer = front wheel angle (rad, + left; input steer +1 = right). pitch + = nose down, roll + = left side up
// (apply as rotation.x / rotation.z, order 'YXZ'). y = body heave incl. terrain. speed = forward m/s, signed.
// wheels [FL,FR,RL,RR]: spin (rad), compression (m from static, + = up into the arch), drop (m, tyre contact height minus y),
// slip (1 = grip limit), load (N). gear -1 = reverse; shifting = true while the clutch is open; air = seconds off the ground.
// world: heightAt, surfaceAt?, isWater?, resolveCircle. With world.traffic (array of cars {x,z,h,v,len,wid,type}) and
// world.walls (resolveCircle without cars), other cars are bodies with mass: a struck one gets c.loose and coast() moves it.

const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);      // Math.hypot is many times slower and makes garbage; this runs hundreds of times a second
const H = 1 / 120, G = 9.81, TAU = Math.PI * 2, KERB = 0.05;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => a - TAU * Math.round(a / TAU);
const PK = 1.45, PB = 1.9, tyre = (s) => Math.sin(PK * Math.atan(PB * s)); // simplified Pacejka, s = slip / peak slip; sliding keeps 76 %
const KAPPA = 0.1, ALPHA = 0.13, RELAX = 0.35;      // peak slip ratio, peak slip angle (rad), relaxation length (m)
// torque against rpm / redline, 0..1 in sevenths
const CURVE = { sport: [.55, .7, .85, .96, 1, .97, .88, .74], v8: [.78, .92, 1, 1, .96, .88, .76, .6], diesel: [.6, .95, 1, 1, .92, .8, .66, .5], road: [.6, .78, .92, 1, 1, .95, .85, .7],
  turbo: [.34, .5, .92, 1, 1, .96, .84, .68], race: [.35, .5, .68, .84, .95, 1, .99, .9], electric: [1, 1, 1, .84, .69, .58, .49, .42], kart: [.7, .9, 1, 1, .95, .85, .7, .5] };
const CLOSE = [.23, .37, .53, .7, .87, 1.08], WIDE = [.25, .43, .63, .84, 1.1], TAXI = [.29, .53, .8, 1.12], ONE = [1.06], DIRECT = [1.12], CLOSER = [.3, .43, .56, .7, .84, .97, 1.1];   // speed at the red line in each gear, as a share of top
// mass kg · torque Nm · top m/s · grip (lateral g on dry asphalt, about) · rear: rear tyre share · brake: pedal limit in g · front: share of drive to the front
// cg m · spring: 1 = 32 kN/m at 1420 kg · lean: extra body movement seen · hold: stability help · traction: 1 = no wheelspin · cda: drag · shift s
// aero: downforce, N per (m/s)² · tail: share of the downforce on the rear axle · quick: how fast the wheel is turned (1 = as a road car)
export const HANDLING = {
  coupe:  { mass: 1420, torque: 590, curve: 'sport',  redline: 7500, gears: CLOSE, shift: .12, top: 69.4, front: 0,   grip: .99,  rear: 1.06, brake: 1.4,  cg: .46, spring: 1.1,  lean: .8,  hold: 2.8, traction: .9,  steer: 1.05, cda: .66, aero: .6 },
  sedan:  { mass: 1500, torque: 300, curve: 'road',   redline: 6500, gears: CLOSE, shift: .2,  top: 55,   front: 1,   grip: .92,  rear: 1.07, brake: 1.18, cg: .54, spring: .9,   lean: 1.2, hold: 3.2, traction: .95, steer: 1,    cda: .7 },
  van:    { mass: 2350, torque: 470, curve: 'diesel', redline: 4600, gears: WIDE,  shift: .32, top: 43,   front: 0,   grip: .82,  rear: 1.1,  brake: 1.05, cg: .82, spring: .85,  lean: 1.1, hold: 4,   traction: 1,   steer: .92,  cda: 1.25, aero: 0, quick: .75},
  suv:    { mass: 2150, torque: 445, curve: 'road',   redline: 6200, gears: CLOSE, shift: .22, top: 54,   front: .45, grip: .87,  rear: 1.07, brake: 1.13, cg: .7,  spring: .8,   lean: 1.5, hold: 3.6, traction: 1,   steer: .95,  cda: 1, aero: .1, quick: 0.9 },
  muscle: { mass: 1720, torque: 660, curve: 'v8',     redline: 6400, gears: WIDE,  shift: .2,  top: 67,   front: 0,   grip: .96,  rear: 1.04,    brake: 1.26, cg: .5,  spring: .85,  lean: 1.3, hold: 2.6, traction: .62, steer: .98,  cda: .8 },
  taxi:   { mass: 1650, torque: 275, curve: 'road',   redline: 5800, gears: TAXI,  shift: .3,  top: 48,   front: 0,   grip: .88,  rear: 1.06, brake: 1.14, cg: .62, spring: .7,   lean: 1.7, hold: 3.2, traction: .9,  steer: 1.1,  cda: .85, quick: 0.9 },
  police: { mass: 1850, torque: 470, curve: 'v8',     redline: 6400, gears: CLOSE, shift: .16, top: 64,   front: .35, grip: .98,  rear: 1.06, brake: 1.35, cg: .5,  spring: 1.2,  lean: .9,  hold: 2.8, traction: .95, steer: 1.05, cda: .75 },
  pickup: { mass: 2050, torque: 440, curve: 'v8',     redline: 5400, gears: WIDE,  shift: .28, top: 50,   front: 0,   grip: .84,  rear: 1.07, brake: 1.09, cg: .72, spring: 1,    lean: 1.2, hold: 3.6,  traction: .75, steer: .94,  cda: 1.1 },
  wedge:  { mass: 1390, torque: 690, curve: 'sport',  redline: 8600, gears: CLOSE, shift: .08, top: 88,   front: 0,   grip: 1.12, rear: 1.07, brake: 1.5,  cg: .4,  spring: 1.6,  lean: .75, hold: 2.8, traction: .92, steer: 1.05, cda: .62, aero: 1.2, quick: 1.2 },
  hyper:  { mass: 1480, torque: 980, curve: 'turbo',  redline: 8200, gears: CLOSE, shift: .06, top: 105,  front: .35, grip: 1.2,  rear: 1.08, brake: 1.6,  cg: .4,  spring: 1.7,  lean: .75, hold: 3,   traction: .97, steer: 1.02, cda: .6, aero: 1.5, quick: 1.25 },
  gt:     { mass: 1640, torque: 700, curve: 'v8',     redline: 7000, gears: CLOSE, shift: .13, top: 82,   front: 0,   grip: 1.03, rear: 1.07, brake: 1.42, cg: .46, spring: 1.1,  lean: .9,  hold: 3,   traction: .88, steer: 1,    cda: .64, aero: .35 },
  roadster: { mass: 1310, torque: 430, curve: 'sport', redline: 7600, gears: CLOSE, shift: .12, top: 68,  front: 0,   grip: 1.02, rear: 1.07, brake: 1.36, cg: .44, spring: 1,    lean: 1,   hold: 2.8, traction: .9,  steer: 1.06, cda: .72 },
  rally:  { mass: 1260, torque: 460, curve: 'turbo',   redline: 7600, gears: CLOSE, shift: .09, top: 62,   front: .5,  grip: 1,    rear: 1.03, brake: 1.35, cg: .52, spring: .95,  lean: 1.1, hold: 2.3, traction: .9,  steer: 1.12, cda: .8, aero: .5, quick: 1.2 },
  desert: { mass: 2150, torque: 700, curve: 'v8',     redline: 6600, gears: WIDE,  shift: .2,  top: 56,   front: .5,  grip: .85,  rear: 1.07, brake: 1.12, cg: .78, spring: .7,   lean: 1.5, hold: 3.4, traction: .9,  steer: 1.16,    cda: 1.1, aero: 0, quick: 1.05},
  classic: { mass: 1700, torque: 480, curve: 'v8',    redline: 5200, gears: WIDE,  shift: .3,  top: 54,   front: 0,   grip: .84,  rear: 1.07, brake: 1.08, cg: .56, spring: .62,  lean: 1.7, hold: 3,   traction: .75, steer: .95,  cda: .85, quick: 0.8 },
  rod:    { mass: 1080, torque: 560, curve: 'v8',     redline: 6800, gears: WIDE,  shift: .16, top: 70,   front: 0,   grip: .93,  rear: 1.12, brake: 1.15, cg: .48, spring: 1.3,  lean: .9,  hold: 3, traction: .7,  steer: 1,    cda: .8 },
  medic:  { mass: 2700, torque: 620, curve: 'diesel', redline: 4800, gears: WIDE,  shift: .26, top: 46,   front: 0,   grip: .84,  rear: 1.1,  brake: 1.08, cg: .82, spring: .85,  lean: 1.3, hold: 4,   traction: 1,   steer: .95,  cda: 1.2, quick: 0.85 },
  // for the race island, and one for the car park
  lumen:    { mass: 1890, torque: 1640, curve: 'electric', redline: 14000, gears: ONE, shift: 0, top: 80, front: .42, grip: 1.12, rear: 1.06, brake: 1.5, cg: .34, spring: 1.6, lean: .7, hold: 3.2, traction: 1, steer: 1, cda: .58, aero: .5, quick: 1.15 },
  undertow: { mass: 1120, torque: 520, curve: 'race', redline: 9000, gears: CLOSER, shift: .05, top: 84, front: 0, grip: 1.2, rear: 1.09, brake: 1.7, cg: .36, spring: 2.2, lean: .5, hold: 3, traction: .92, steer: 1.08, cda: .9, aero: 2.2, tail: .56, quick: 1.4 },
  petrel:   { mass: 1180, torque: 265, curve: 'race', redline: 8200, gears: CLOSE, shift: .14, top: 65, front: 0, grip: 1, rear: 1.04, brake: 1.36, cg: .45, spring: 1.1, lean: 1, hold: 2.2, traction: .88, steer: 1.14, cda: .66, quick: 1.25 },
};
// two wheels ride on the same chassis, narrow and low so it never rolls: the lean you see is worked out in bikes.js. legs: no engine to push past its top speed
const BIKES = {
  moto:    { mass: 275, torque: 96, curve: 'sport', redline: 10500, gears: CLOSE, shift: .09, top: 62, front: 0, grip: 1.12, rear: 1.1, brake: 1.12, cg: .07, flywheel: .004, spring: 1.2, lean: .3, hold: 5, traction: 1, steer: 1.05, cda: .5, quick: 1.3 },
  scooter: { mass: 190, torque: 24, curve: 'road', redline: 8200, gears: WIDE, shift: .12, top: 27, front: 0, grip: .98, rear: 1.1, brake: .95, cg: .06, flywheel: .002, spring: 1, lean: .3, hold: 5.5, traction: 1, steer: 1.1, cda: .5 },
  bicycle: { mass: 96, torque: 1.15, curve: 'road', redline: 6000, gears: CLOSE, shift: .15, top: 9.5, front: 0, grip: .85, rear: 1.1, brake: .75, cg: .05, flywheel: .0002, spring: 1.6, lean: .2, hold: 6, traction: 1, steer: 1, cda: .5, legs: true },
};
// the ones no ordinary car test fits. tracks: turns on the spot and rolls over cars
export const SPECIAL = {
  formula: { mass: 760,  torque: 520, curve: 'race',  redline: 12500, gears: CLOSER, shift: .04, top: 96,  front: 0,  grip: 1.55, rear: 1.1,  brake: 2,    cg: .3,   spring: 3,    lean: .35, hold: 8,   traction: 1, steer: 1.05, cda: .9, aero: 3.6, tail: .56, quick: 1.7 },
  squall:  { mass: 610,  torque: 235, curve: 'race',  redline: 9500, gears: CLOSE, shift: .11, top: 74,  front: 0,  grip: 1.26, rear: 1.05, brake: 1.6,  cg: .3,   spring: 1.7,  lean: .7,  hold: 2.6, traction: .86, steer: 1.12, cda: .55, aero: .25, quick: 1.35 },
  kart:    { mass: 172,  torque: 44,  curve: 'kart',   redline: 11000, gears: DIRECT, shift: 0,  top: 32,  front: 0,  grip: 1.42, rear: .93, brake: 1.15, cg: .2,   flywheel: .003, quick: 2.4, spring: 9, lean: .06, hold: 1.6, traction: .8, steer: 1.5, cda: .42, aero: 0 },
  bubble:  { mass: 420,  torque: 74,  curve: 'road',   redline: 7200,  gears: WIDE,  shift: .2,  top: 31,  front: 1,  grip: .8,   rear: 1.12, brake: .95,  cg: .34,  spring: .7,   lean: 2.4, hold: 5,   traction: 1,   steer: 1.2,  cda: .6 },
  truck:   { mass: 7200, torque: 1050, curve: 'diesel', redline: 3400, gears: WIDE,  shift: .5,  top: 34,  front: 0,  grip: .7,   rear: 1.12, brake: .9,   cg: .8,   spring: .9,   lean: 1.1, hold: 5,   traction: 1,   steer: .95,  cda: 3, aero: 0, quick: 0.62 },
  bus:     { mass: 9800, torque: 1250, curve: 'diesel', redline: 3000, gears: WIDE,  shift: .6,  top: 30,  front: 0,  grip: .68,  rear: 1.14, brake: .85,  cg: .8,   spring: .9,   lean: 1.2, hold: 6,   traction: 1,   steer: 1.1,  cda: 3.4, aero: 0, quick: 0.6 },
  decker:  { mass: 12400, torque: 1400, curve: 'diesel', redline: 2800, gears: WIDE,  shift: .6,  top: 24,  front: 0,  grip: .66,  rear: 1.14, brake: .85,  cg: .82,  spring: .9,   lean: 1.5, hold: 6,   traction: 1,   steer: 1.1,  cda: 4.2, aero: 0, quick: 0.55 },
  rick:    { mass: 410,  torque: 34,  curve: 'road',   redline: 6000,  gears: WIDE,  shift: .25, top: 17,  front: 0,  grip: .74,  rear: 1.12, brake: .85,  cg: .36,  spring: .7,   lean: 2.6, hold: 5,   traction: 1,   steer: 1.3,  cda: .9 },
  tank:    { mass: 38000, torque: 9800, curve: 'diesel', redline: 2800, gears: WIDE, shift: .5,  top: 19,  front: .5, grip: .9,   rear: 1.05, brake: .8,   cg: .7,   spring: 1.1,  lean: 1.6, hold: 6,   traction: 1,   steer: 1,    cda: 4, tracks: true, quick: 0.6 },
};
export const DRIVES = { ...HANDLING, ...SPECIAL, ...BIKES };
const tableOf = (type) => HANDLING[type] || SPECIAL[type] || BIKES[type] || HANDLING.coupe;
// grip, rolling drag (N per wheel per m/s, and constant), roughness (m), raised by a kerb
const SURF = { asphalt: [1, 0, 0, 0, 0], stone: [.95, 0, 0, .003, KERB], wood: [.8, 4, 0, .006, KERB], grass: [.6, 14, 90, .016, KERB], sand: [.52, 20, 150, .014, 0], water: [.4, 260, 500, .01, 0] };
const turnInertia = (m, l, w) => m * (l * l + w * w) / 12 * .88;

/* ------------------------------------------------------------ two cars meet
   a, b: { x, z, h, vx, vz, r, m, I, hl, hw }. Overlap of two boxes, one contact, momentum shared by mass. */
const HIT = { nx: 0, nz: 0, x: 0, z: 0, speed: 0 };
function meet(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z, reach = a.hl + a.hw + b.hl + b.hw; if (dx * dx + dz * dz > reach * reach) return false;
  const as = Math.sin(a.h), ac = Math.cos(a.h), bs = Math.sin(b.h), bc = Math.cos(b.h);
  const c = Math.abs(as * bs + ac * bc), s = Math.abs(as * bc - ac * bs);
  let best = 1e9, nx = 0, nz = 0;
  for (let i = 0; i < 4; i++) {                       // each car's length and width axis
    const ox = i === 0 ? as : i === 1 ? ac : i === 2 ? bs : bc, oz = i === 0 ? ac : i === 1 ? -as : i === 2 ? bc : -bs, d = dx * ox + dz * oz;
    const own = i < 2 ? a : b, oth = i < 2 ? b : a, along = i % 2 === 0;
    const pen = (along ? own.hl + oth.hl * c + oth.hw * s : own.hw + oth.hl * s + oth.hw * c) - Math.abs(d);
    if (pen <= 0) return false;
    if (pen < best) { best = pen; const k = d < 0 ? -1 : 1; nx = ox * k; nz = oz * k; }
  }
  // contact: middle of the corners that are inside the other car, else the nearest corner
  let n = 0, px = 0, pz = 0;
  for (let q = 0; q < 2; q++) {
    const A = q ? b : a, B = q ? a : b, sA = q ? bs : as, cA = q ? bc : ac, sB = q ? as : bs, cB = q ? ac : bc;
    for (let i = 0; i < 4; i++) {
      const w = i & 1 ? A.hw : -A.hw, l = i < 2 ? A.hl : -A.hl, x = A.x + sA * l + cA * w, z = A.z + cA * l - sA * w, ex = x - B.x, ez = z - B.z;
      if (Math.abs(ex * sB + ez * cB) <= B.hl + .02 && Math.abs(ex * cB - ez * sB) <= B.hw + .02) { n++; px += x; pz += z; }
    }
  }
  if (n) { px /= n; pz /= n; } else { px = (a.x + b.x) / 2; pz = (a.z + b.z) / 2; }
  const share = b.m / (a.m + b.m), push = Math.max(0, best - .005);
  a.x += nx * push * share; a.z += nz * push * share; b.x -= nx * push * (1 - share); b.z -= nz * push * (1 - share);
  const ax = px - a.x, az = pz - a.z, bx = px - b.x, bz = pz - b.z;
  const vn = (a.vx + a.r * az - b.vx - b.r * bz) * nx + (a.vz - a.r * ax - b.vz + b.r * bx) * nz;
  HIT.nx = nx; HIT.nz = nz; HIT.x = px; HIT.z = pz; HIT.speed = Math.max(0, -vn);
  if (vn >= 0) return true;
  const ka = az * nx - ax * nz, kb = bz * nx - bx * nz, j = -(vn < -2 ? 1.12 : 1) * vn / (1 / a.m + 1 / b.m + ka * ka / a.I + kb * kb / b.I);
  a.vx += j * nx / a.m; a.vz += j * nz / a.m; a.r += j * ka / a.I; b.vx -= j * nx / b.m; b.vz -= j * nz / b.m; b.r -= j * kb / b.I;
  const tx = -nz, tz = nx, vt = (a.vx + a.r * az - b.vx - b.r * bz) * tx + (a.vz - a.r * ax - b.vz + b.r * bx) * tz, ta = az * tx - ax * tz, tb = bz * tx - bx * tz;
  const jt = clamp(-vt / (1 / a.m + 1 / b.m + ta * ta / a.I + tb * tb / b.I), -.07 * j, .07 * j);
  a.vx += jt * tx / a.m; a.vz += jt * tz / a.m; a.r += jt * ta / a.I; b.vx -= jt * tx / b.m; b.vz -= jt * tz / b.m; b.r -= jt * tb / b.I;
  a.r = clamp(a.r, -4, 4); b.r = clamp(b.r, -4, 4);
  return true;
}
const body = () => ({ x: 0, z: 0, h: 0, vx: 0, vz: 0, r: 0, m: 1, I: 1, hl: 2.3, hw: 1 });
const me = body(), it = body();
function load_(b, c) {                                // a street car as a body
  b.x = c.x; b.z = c.z; b.h = c.h; b.hl = c.len / 2; b.hw = c.wid / 2; b.m = tableOf(c.type).mass; b.I = turnInertia(b.m, c.len, c.wid);
  const L = c.loose; if (L && !L.back) { b.vx = L.vx; b.vz = L.vz; b.r = L.r; } else { const v = c.v || 0; b.vx = Math.sin(c.h) * v; b.vz = Math.cos(c.h) * v; b.r = 0; }
}
function store_(b, c, knocked) {
  c.x = b.x; c.z = b.z; if (!knocked && !c.loose) return;
  const L = c.loose || (c.loose = { vx: 0, vz: 0, r: 0, t: 0, back: false, tries: 0 });
  L.vx = b.vx; L.vz = b.vz; L.r = b.r; L.t = 0; L.back = false; c.hit = 2.5;
}

/* A knocked street car slides, spins and stops; then it drives back to its lane. Call once a frame for cars with c.loose.
   walls: resolveCircle of the city. aim(d): the point {x,z,dx,dz} d metres along its way, or null for a parked car.
   Returns true while it owns the car's place; false = it is back on its way (or was parked and may stay there). */
export function coast(c, dt, walls, cars, aim = null) {
  const L = c.loose; if (!L) return false;
  if (L.back && !aim) { c.loose = null; c.v = 0; return true; }      // its errand ended meanwhile
  for (let left = Math.min(dt, .1); left > 1e-6; left -= 1 / 60) {
    const t = Math.min(left, 1 / 60), s = Math.sin(c.h), k = Math.cos(c.h);
    if (!L.back) {
      // tyres: rolls a little along its length (someone is on the brakes), scrubs hard sideways
      let u = L.vx * s + L.vz * k, v = L.vx * k - L.vz * s; const sp = hyp(u, v), spin = Math.abs(L.r);
      const cut = Math.min(1, (5.2 + 2.5 * Math.abs(v) / (sp + .1)) * t / (sp + 1e-6)); u -= u * cut; v -= v * cut;
      v -= clamp(v, -2.4 * t, 2.4 * t);
      L.r -= Math.sign(L.r) * Math.min(spin, (2.2 + spin * .9) * t);
      L.vx = u * s + v * k; L.vz = u * k - v * s;
      c.x += L.vx * t; c.z += L.vz * t; c.h = wrap(c.h + L.r * t);
      if (sp < .15 && spin < .08) { L.vx = L.vz = L.r = 0; L.t += t; if (!aim) { c.loose = null; c.v = 0; return true; } if (L.t > (c.spawned ? .7 : 2.2)) {
        L.back = true; L.t = 0; L.v = 0;
        // carry on from the nearest point of its way, never back against the traffic; shoved right off it, it stays where it is
        let near = 1e9, best = 0; for (let d = 0; d < 60; d += .5) { const p = aim(d), q = hyp(p.x - c.x, p.z - c.z); if (q < near) { near = q; best = d; } }
        const room = Math.max(0, (c.path ? c.path[c.path.length - 1].d : c.L) - .05 - c.s); c.s += Math.min(best, room);
        if (near > 14 || (!c.path && best > room + 4)) { c.loose = null; c.moving = false; c.left = true; c.v = 0; return true; }
      } }
    } else {
      // back to the lane: turn towards a point ahead, creep, then hand over once lined up
      L.t += t; const P0 = aim(0), x0 = P0.x, z0 = P0.z, h0 = Math.atan2(P0.dx, P0.dz), off = hyp(c.x - x0, c.z - z0), P = aim(5.5);
      const turn = wrap(Math.atan2(P.x - c.x, P.z - c.z) - c.h), rev = Math.abs(turn) > 1.9;
      L.v += clamp((rev ? -2 : 3.2) - L.v, -5 * t, 3 * t);
      c.h = wrap(c.h + clamp(turn, -1, 1) * Math.min(1, Math.abs(L.v) / 3) * 1.5 * t); c.x += Math.sin(c.h) * L.v * t; c.z += Math.cos(c.h) * L.v * t; c.v = Math.max(0, L.v);
      const near = off < .5 && Math.abs(wrap(h0 - c.h)) < .25;
      if (near || (L.t > 9 && !c.seen)) { c.loose = null; return false; }
      if ((x0 - c.x) * P0.dx + (z0 - c.z) * P0.dz < 0 && off < 12) c.s = Math.min(c.s + Math.abs(L.v) * t * 1.05, (c.path ? c.path[c.path.length - 1].d : c.L || 1e9) - .01);     // its place on the way moves along with it
      if (L.t > 9) { const e = Math.min(1, t * 1.5); c.x += (x0 - c.x) * e; c.z += (z0 - c.z) * e; c.h = wrap(c.h + wrap(h0 - c.h) * e); }
    }
    // the city, felt at both ends and the middle
    const S = Math.sin(c.h), K = Math.cos(c.h), R = c.wid / 2, far = c.len / 2 - R, I = turnInertia(1, c.len, c.wid);
    for (let e = -1; e <= 1; e++) {
      const ox = S * far * e, oz = K * far * e, q = walls(c.x + ox, c.z + oz, R); if (!q.hit) continue;
      c.x = q.x - ox; c.z = q.z - oz; if (L.back) { L.v *= .8; continue; }
      const rx = ox - q.nx * R, rz = oz - q.nz * R, vn = (L.vx + L.r * rz) * q.nx + (L.vz - L.r * rx) * q.nz; if (vn >= 0) continue;
      const kn = rz * q.nx - rx * q.nz, j = -1.15 * vn / (1 + kn * kn / I); L.vx += j * q.nx; L.vz += j * q.nz; L.r = clamp(L.r + j * kn / I, -4, 4);
    }
    // and the next car along
    load_(it, c);
    if (!L.back && L.vx * L.vx + L.vz * L.vz > .25) for (let i = 0; i < cars.length; i++) {
      const o = cars[i]; if (o === c || Math.abs(o.x - c.x) > 7 || Math.abs(o.z - c.z) > 7) continue;
      load_(me, o); if (meet(me, it)) { store_(me, o, HIT.speed > .5); store_(it, c, true); }
    }
  }
  return true;
}

export function createCarPhysics(opts = {}) {
  // one table per car type: tune() may be called again at any time, followed by reset()
  let T, mass, wheelbase, track, cgHeight, R, a, b, halfL, halfW, Iz, Ip, Ir, K, C, ARB, top, curve, omegaRed, ratios, revRatio, muLat;
  const WX = [0, 0, 0, 0], WZ = [0, 0, 0, 0], STATIC = [0, 0, 0, 0], DRIVE = [0, 0, 0, 0], CX = new Array(8).fill(0), CZ = new Array(8).fill(0); let CR = 0.55, light = 1;
  function tune(o = {}) {
    T = tableOf(o.type);
    const { front = 1.25, rear = -1.55 } = o;
    ({ track = 1.62, wheelRadius: R = 0.36, halfL = 2.3, halfW = 0.98 } = o);
    mass = T.mass; cgHeight = T.cg; top = T.top; curve = CURVE[T.curve];
    wheelbase = front - rear; a = front; b = -rear;
    Iz = turnInertia(mass, halfL * 2, halfW * 2); Ip = mass * (halfL * halfL / 3 + .1) * .9; Ir = mass * .5;
    const k = T.spring * mass / 1420; K = 32000 * k; C = 2 * .36 * Math.sqrt(K * mass / 4); ARB = 9000 * k;
    omegaRed = T.redline * TAU / 60; ratios = T.gears.map((g) => omegaRed * R / (g * top)); revRatio = omegaRed * R / 11.5;
    muLat = T.grip * 1.045; CR = Math.min(.55, halfW + .06); light = Math.min(1, mass / 1200);      // a bike is not held back by drag meant for a car
    for (let i = 0; i < 4; i++) {
      WX[i] = (i & 1 ? -1 : 1) * track / 2; WZ[i] = i < 2 ? front : rear; STATIC[i] = mass * G * (i < 2 ? b : a) / wheelbase / 2;
      DRIVE[i] = (i < 2 ? T.front : 1 - T.front) / 2;
    }
    for (let i = 0; i < 8; i++) { CX[i] = (i & 1 ? -1 : 1) * Math.max(0, halfW - CR); CZ[i] = (1 - (i >> 1) * 2 / 3) * (halfL - CR); }    // down both sides, so a post cannot reach the doors
  }
  tune(opts);

  const wheel = () => ({ spin: 0, compression: 0, drop: 0, slip: 0, load: 0 });
  const state = { x: 0, z: 0, h: 0, y: 0, speed: 0, steer: 0, pitch: 0, roll: 0, rpm: 0, redline: T.redline, gear: 1, shifting: false, air: 0, slide: 0, lateralG: 0, longG: 0, wheels: [wheel(), wheel(), wheel(), wheel()], hits: 0, impact: { x: 0, z: 0, speed: 0 }, shove: { index: -1, x: 0, z: 0, ix: 0, iz: 0, spin: 0 } };   // hits counts knocks; impact is the last one, in car space; shove is the last push given to a street car

  // simulation state
  const IDLE = 850;
  let x = 0, z = 0, h = 0, vx = 0, vz = 0, r = 0, y = 0, vy = 0, pitch = 0, vp = 0, roll = 0, vr = 0, nod = 0, vNod = 0, sway = 0, vSway = 0;
  let steerIn = 0, pedal = 0, delta = 0, gear = 1, shift = 0, since = 9, wait = 0, rpm = IDLE, ax = 0, ay = 0, alphaF = 0, alphaR = 0, slide = 0, air = 0, acc = 0, fresh = true, hit = 0;
  const comp = [0, 0, 0, 0], ground = [0, 0, 0, 0], drop = [0, 0, 0, 0], load = STATIC.slice(), slip = [0, 0, 0, 0], spin = [0, 0, 0, 0], omega = [0, 0, 0, 0], surf = [SURF.asphalt, SURF.asphalt, SURF.asphalt, SURF.asphalt];
  const flats = [0, 0, 0, 0]; let wade = false, wet = false;      // 1 = no air in that tyre; wade: water does not stop you (whoever steps the car floats it)
  const P = new Float64Array(20), N = new Float64Array(20); // previous / current pose for interpolation

  function capture(o) {
    o[0] = x; o[1] = z; o[2] = h; o[3] = y; o[4] = pitch + nod; o[5] = roll + sway; o[6] = delta; o[7] = vx * Math.sin(h) + vz * Math.cos(h);
    for (let i = 0; i < 4; i++) { o[8 + i] = spin[i]; o[12 + i] = comp[i]; o[16 + i] = drop[i]; }
  }
  function publish(k) {
    const L = (i) => P[i] + (N[i] - P[i]) * k;
    state.x = L(0); state.z = L(1); state.h = L(2); state.y = L(3); state.pitch = L(4); state.roll = L(5); state.steer = L(6); state.speed = L(7);
    state.rpm = rpm; state.redline = T.redline; state.gear = gear; state.shifting = shift > 0; state.air = air; state.slide = slide; state.lateralG = ay / G; state.longG = ax / G;
    for (let i = 0; i < 4; i++) { const w = state.wheels[i]; w.spin = L(8 + i); w.compression = L(12 + i); w.drop = L(16 + i); w.slip = slip[i]; w.load = load[i]; }
  }
  const torqueAt = (n) => { const i = clamp(n / T.redline, 0, .9999) * 7, k = i | 0; return T.torque * (curve[k] + (curve[k + 1] - curve[k]) * (i - k)); };

  function sampleGround(world, speed) {
    const s = Math.sin(h), c = Math.cos(h), roll_ = fresh ? 9 : Math.max(speed, .5) * H * .3;      // a tyre climbs a step over about its own contact length, not at once
    for (let i = 0; i < 4; i++) {
      const px = x + s * WZ[i] + c * WX[i], pz = z + c * WZ[i] - s * WX[i];
      let g = world && world.heightAt ? Math.max(wade ? -1.7 : -.7, world.heightAt(px, pz)) : 0;
      const S = surf[i] = (world && world.surfaceAt && SURF[world.surfaceAt(px, pz)]) || SURF.asphalt;
      if (g > -.05) g += S[4]; if (flats[i]) g -= Math.min(.09, R * .24);      // rides on the rim
      const amp = 0.003 * Math.min(1, speed / 30) + S[3] * Math.min(1, speed / 9);
      if (amp > 0) g += amp * (Math.sin(px * 2.3 + pz * 1.1) + Math.sin(pz * 3.1 - px * 1.7)) * 0.5;
      ground[i] += clamp(g - ground[i], -9, Math.max(roll_, Math.abs(g - ground[i]) - .06));
    }
  }

  function struck(vn, rx, rz) {                       // remember the knock for dents, sound and shake
    const s = Math.sin(h), c = Math.cos(h);
    if (vn > 3) { const I = state.impact; I.x = rx * c - rz * s; I.z = rx * s + rz * c; I.speed = vn; state.hits++; }
    if (vn > 2.5) hit = Math.max(hit, Math.min(.7, vn * .06));      // tyres do not instantly cancel a knock-induced spin
  }
  function collide(world) { // all touching corners are averaged into one contact, so square hits stay square
    const solid = world.traffic && world.walls ? world.walls : world.resolveCircle;
    if (solid === world.walls && !solid(x, z, halfL + .1).hit) return;       // nothing within reach
    for (let pass = 0; pass < 2; pass++) {
      const s = Math.sin(h), c = Math.cos(h);
      let count = 0, nx = 0, nz = 0, rx = 0, rz = 0, mx = 0, mz = 0;
      for (let i = 0; i < 8; i++) {
        const ox = s * CZ[i] + c * CX[i], oz = c * CZ[i] - s * CX[i], px = x + ox, pz = z + oz, q = solid(px, pz, CR);
        if (!q || !q.hit) continue;
        const dx = q.x - px, dz = q.z - pz;
        count++; nx += q.nx; nz += q.nz; rx += ox - q.nx * CR; rz += oz - q.nz * CR;
        if (Math.abs(dx) > Math.abs(mx)) mx = dx;
        if (Math.abs(dz) > Math.abs(mz)) mz = dz;
      }
      if (!count) return;
      x += mx; z += mz; rx /= count; rz /= count;
      const l = hyp(nx, nz); if (l < 1e-6) return;
      nx /= l; nz /= l;
      const vn = (vx + r * rz) * nx + (vz - r * rx) * nz;
      if (vn >= 0) continue;
      const kn = rz * nx - rx * nz, j = -(vn < -2 ? 1.12 : 1) * vn / (1 / mass + kn * kn / Iz);
      vx += j * nx / mass; vz += j * nz / mass; r += j * kn / Iz;
      const tx = -nz, tz = nx, vt = (vx + r * rz) * tx + (vz - r * rx) * tz, kt = rz * tx - rx * tz;
      const jt = clamp(-vt / (1 / mass + kt * kt / Iz), -0.12 * j, 0.12 * j);
      vx += jt * tx / mass; vz += jt * tz / mass; r = clamp(r + jt * kt / Iz, -3.5, 3.5);
      struck(-vn, rx, rz);
      vp = clamp(vp - vn * (s * nx + c * nz) * -0.03, -1.2, 1.2); vr = clamp(vr - vn * (c * nx - s * nz) * .04, -1.2, 1.2); // the body carries on when the wheels stop
    }
  }
  function crash(cars) {                              // other cars have mass too
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]; if (Math.abs(c.x - x) > 7 || Math.abs(c.z - z) > 7) continue;
      if (T.tracks && (c.squash || c.crushed)) continue; load_(it, c); me.x = x; me.z = z; me.h = h; me.vx = vx; me.vz = vz; me.r = r; me.m = mass; me.I = Iz; me.hl = halfL; me.hw = halfW;
      const ovx = it.vx, ovz = it.vz, or = it.r;
      if (!meet(me, it)) continue;
      if (T.tracks && c.type !== 'tank' && vx * vx + vz * vz > .5) { c.crushed = true; vx *= .94; vz *= .94; vp -= .35; continue; }      // over the top of it
      const dvx = me.vx - vx, dvz = me.vz - vz, s = Math.sin(h), k = Math.cos(h);
      x = me.x; z = me.z; vx = me.vx; vz = me.vz; r = me.r; store_(it, c, HIT.speed > .05);
      if (HIT.speed <= .05) continue;
      struck(HIT.speed * 2 * it.m / (it.m + mass) * .7, HIT.x - x, HIT.z - z);
      vp = clamp(vp - (dvx * s + dvz * k) * .035, -1.2, 1.2); vr = clamp(vr + (dvx * k - dvz * s) * .05, -1.2, 1.2);
      const S = state.shove; S.index = i; S.x = HIT.x; S.z = HIT.z; S.ix = (it.vx - ovx) * it.m; S.iz = (it.vz - ovz) * it.m; S.spin = it.r - or;
    }
  }

  let boost = false, free = false, push = 1;
  function substep(thrIn, steer, hand, world) {
    let s = Math.sin(h), c = Math.cos(h);
    let u = vx * s + vz * c, v = vx * c - vz * s;
    const au = Math.abs(u), speed = hyp(u, v);

    // ---- pedals: a key is 0 or 1, a foot is not. Quick to lift, about a fifth of a second to floor it
    { const off = Math.abs(thrIn) < Math.abs(pedal) || thrIn * pedal < 0; pedal += clamp(thrIn - pedal, -H * (off ? 25 : thrIn < 0 ? 14 : 5.5), H * (off ? 25 : 5.5)); }
    let thr = pedal;
    if (boost && thr > 0 && u > 1 && !air) { const d = 9 * (free ? 1 : clamp(1.4 - u / top, 0, 1)) * H; vx += s * d; vz += c * d; u += d; }      // the boost pushes the body, so it cannot spin the wheels
    if (free && thr > 0 && !air && u > top * .5) { const d = (5 * clamp((u / top - .5) * 2, 0, 1) * thr + .6 * T.cda * u * u / mass) * H; vx += s * d; vz += c * d; u += d; }      // no top speed: past the engine's own limit something keeps pushing, and the air no longer holds you back
    if (world && world.isWater && !wade) {
      const wf = world.isWater(x + s * 2, z + c * 2), wr = world.isWater(x - s * 2, z - c * 2);
      if (wf && thr > 0) thr = 0;
      if (wr && !wf && thr < 0) thr = 0;
      const wet = (wf && u > 0) || (wr && u < 0);
      if (wet && au > 0) { const d = Math.min(au, (7 + 2.5 * au) * H) * Math.sign(u); vx -= s * d; vz -= c * d; u -= d; }
    }

    else if (wet = !!(world && world.isWater && world.isWater(x, z))) { const d = Math.min(au, (.3 + .3 * au) * H) * Math.sign(u); vx -= s * d; vz -= c * d; u -= d; }      // wading

    // ---- steering: fine near the middle, rate limited, less lock with speed, self centring, countersteer help
    const want = steer * (.65 + .35 * Math.abs(steer)), back = Math.abs(want) < Math.abs(steerIn) || want * steerIn < 0, rate = back ? 7 : 4.6 - 1.8 * Math.min(1, au / 35);
    steerIn += clamp(want - steerIn, -H * rate * (T.quick ?? 1), H * rate * (T.quick ?? 1));
    const pressed = 1 + .8 * (T.aero ?? .3) * u * u / (mass * G), lock = Math.min(0.58, wheelbase * G * muLat * pressed * 1.03 / Math.max(u * u, 1) + 0.075) * T.steer;
    const beta = speed > 3 && u > 0 ? Math.atan2(v, u) : 0;
    const catching = Math.sign(beta) * Math.max(0, Math.abs(beta) - 0.05);
    delta = clamp(-steerIn * lock + catching * (hand ? 0.35 : 0.8), -0.62, 0.62);

    // ---- gearbox and engine. Gears follow road speed and how hard you push, so a slide does not make it hunt
    let braking = (u > 0.3 && thr < -0.02) || (u < -0.3 && thr > 0.02);
    if (braking) wait = .16; else if (wait > 0) { wait -= H; if (thr < 0 && speed < .4) braking = true; }      // stops, settles, then reverses
    const forward = braking ? 0 : Math.max(0, thr), point = T.redline * (.56 + .4 * Math.min(1, forward * 1.15)), rpmIn = (g) => au / R * ratios[g - 1] * 60 / TAU;
    if (shift > 0) shift -= H; since += H;
    if (u < -0.3 || (thr < -.02 && !braking && u <= 0.3)) gear = -1;
    else if (gear < 1) { gear = 1; since = 0; }
    else if (shift <= 0 && since > .3) {
      if (gear < ratios.length && rpmIn(gear) > point) { gear++; shift = T.shift; since = 0; }
      else if (gear > 1 && rpmIn(gear - 1) < point * .76) { gear--; shift = T.shift * .7; since = 0; }
    }
    const ratio = gear < 0 ? revRatio : ratios[gear - 1], drive = braking ? 0 : gear < 0 ? Math.max(0, -thr) : forward;
    let turning = 0; for (let i = 0; i < 4; i++) turning += Math.abs(omega[i]) * DRIVE[i];
    const burn = hand && drive > .5, geared = turning * ratio * 60 / TAU, clutch = gear === 1 || gear < 0 ? IDLE + drive * T.redline * .38 : IDLE;      // the clutch slips when pulling away
    const target = shift > 0 ? Math.max(IDLE, au / R * ratio * 60 / TAU) : clamp(Math.max(geared, clutch), IDLE, T.redline);
    rpm += (target - rpm) * Math.min(1, H * (shift > 0 ? 22 : 16));
    let torque = 0;                                    // at the driven wheels together
    if (shift <= 0) {
      if (drive > 0) torque = torqueAt(rpm) * ratio * .88 * drive * (gear < 0 ? -clamp((11 + u) / 3, 0, 1) : clamp((top * (push > 1 ? 1.45 : 1) - u) / 1.5, 0, 1)) * push * (rpm > T.redline * .995 ? .3 : 1);
      else if (!braking && au > .5) torque = -Math.sign(u) * (.08 + .12 * rpm / T.redline) * T.torque * ratio;      // engine braking
    }

    // ---- suspension: heave, pitch, roll on four spring-dampers (load transfer emerges here)
    sampleGround(world, speed);
    const down = (T.aero ?? .3) * u * u, downR = down * (T.tail ?? .5) / 2, downF = down / 2 - downR;
    let Fy = 0, Mp = 0, Mr = 0, touch = 0;
    for (let i = 0; i < 4; i++) {
      const at = y - pitch * WZ[i] + roll * WX[i], gap = ground[i] - at, d = clamp(gap, -.1, .15), prev = comp[i], dv = fresh ? 0 : clamp((d - prev) / H, -3, 3);
      comp[i] = d;
      const o = i ^ 1, od = clamp(ground[o] - (y - pitch * WZ[o] + roll * WX[o]), -.1, .15);
      let F = gap < -.1 ? 0 : STATIC[i] + K * d + C * (dv > 0 ? .8 : 1.25) * dv + ARB * (d - od) + (d > .075 ? K * 7 * (d - .075) : 0);      // soft in bump, firm in rebound, rubber stop at the end
      if (F < 0) F = 0;
      if (F > 0) touch++;
      load[i] = F > 0 ? F + (i < 2 ? downF : downR) : 0; drop[i] = at + d - y;
      const dF = F - STATIC[i];
      Fy += dF; Mp -= dF * WZ[i]; Mr += dF * WX[i];
      if (gap > .15) { y += (gap - .15) * .5; if (vy < 0) vy *= .7; }      // hard ground
    }
    vy += Fy / mass * H; y += vy * H;
    vp += (Mp - mass * ax * cgHeight) / Ip * H; pitch = clamp(pitch + vp * H, -.6, .6);
    vr += (Mr + mass * ay * cgHeight) / Ir * H; roll = clamp(roll + vr * H, -.5, .5);
    if (!touch) { air += H; vp *= 1 - .6 * H; vr *= 1 - 1.5 * H; vp += (.05 - pitch) * 1.2 * H; } else air = 0;
    const planted = touch / 4;
    // what you see: a little more dive, squat and roll than the springs give, with its own slow swing
    const w = 9.5 * Math.sqrt(T.spring); vNod += ((-ax / G * .021 * T.lean - nod) * w * w - 2 * .42 * w * vNod) * H; nod += vNod * H; vSway += ((ay / G * .026 * T.lean - sway) * w * w - 2 * .45 * w * vSway) * H; sway += vSway * H;

    // ---- tyres: slip angle per axle, slip ratio per wheel, one grip budget for both
    const den = Math.max(au, 3), dirU = u >= 0 ? 1 : -1, lag = Math.min(1, Math.max(au, 6) * H / RELAX);
    alphaF += (Math.atan2(v + a * r, den) - delta * clamp(u / 3, -1, 1) - alphaF) * lag; alphaR += (Math.atan2(v - b * r, den) - alphaR) * lag;
    const cd = Math.cos(delta), sd = Math.sin(delta), pedalN = braking ? Math.abs(thr) * T.brake * mass * G : 0, awake = hit > 0 ? .35 : 1;
    let Fu = 0, Fv = 0, Mz = 0;
    for (let i = 0; i < 4; i++) {
      const f = i < 2, Fz = load[i], mu = surf[i][0], soft = clamp(1 - .09 * (Fz / (mass * G / 4) - 1), .8, 1.08), held = hand && !f;
      const base = (flats[i] ? .58 : 1) * T.grip * 1.12 * (f ? 1 : T.rear) * soft * Fz * mu, D = base * awake, Dx = base * (f ? 1.2 : 1.36);
      const al = (f ? alphaF : alphaR) / ALPHA, ul = u - r * WX[i], vr_ = Math.max(Math.abs(ul), 3);
      let fx = 0, fy = 0;
      if (Fz <= 0) { omega[i] += (torque * DRIVE[i] / 6 - omega[i] * .3) * H; omega[i] = clamp(omega[i], -omegaRed / ratio, omegaRed / ratio); slip[i] = 0; }
      else if (held) {                                 // hand brake: the rear steps out but still slows you only gently
        const go = burn ? Math.min(Math.abs(torque) * DRIVE[i] / R, Dx * .62) * Math.sign(torque) : -dirU * .3 * Fz * mu * Math.min(1, au / 1.5);
        fx = go; fy = -D * tyre(al) * .42; slip[i] = au > 2 || burn ? 1.3 : 0;
        omega[i] += ((burn ? ul / R + Math.sign(torque) * 26 : 0) - omega[i]) * Math.min(1, H * 14);
      } else {
        const k1 = (omega[i] * R - ul) / vr_ / KAPPA, over = Math.abs(k1), lateral = Math.min(.97, Math.abs(tyre(al)) * Math.min(1, Math.abs(al))), room = Math.sqrt(1 - lateral * lateral);
        const slack = (1 - T.traction) * Math.max(0, 1 - Math.abs(al)); let Td = torque * DRIVE[i]; const cap = Dx * R * Math.max(.12, room ** 1.5) * (.9 + slack * .8); if (drive > 0) Td = clamp(Td, -cap, cap) * clamp(2.2 + slack * 9 - over, 0, 1);      // traction control, laxer in some cars
        const Tb = pedalN ? Math.min(pedalN * (f ? .64 : .36) / 2 * R, Dx * R * .98 * Math.max(.62, room)) * clamp(2 - over, .15, 1) : 0;      // anti-lock
        // wheel speed, solved implicitly so it is stable at any slip
        const Iw = 1.5 * light + (T.flywheel ?? .05) * ratio * ratio * DRIVE[i], s1 = hyp(k1, al), k0 = Dx * (s1 > 1e-3 ? tyre(s1) / s1 : PK * PB) / KAPPA / vr_, m = Iw / H + R * R * k0;
        let o = (omega[i] * Iw / H + Td + R * k0 * ul) / m; if (Tb) o = Math.sign(o) * Math.max(0, Math.abs(o) - Tb / m);
        omega[i] = clamp(o, -omegaRed * 1.05 / revRatio, 4000);
        const k2 = (omega[i] * R - ul) / vr_ / KAPPA, sl = hyp(k2, al), F = sl > 1e-4 ? tyre(sl) / sl : PK * PB;
        fx = Dx * F * k2; fy = -D * F * al; slip[i] = speed < .5 && drive < .1 ? 0 : sl;
      }
      const fu = f ? fx * cd - fy * sd : fx, fv = f ? fy * cd + fx * sd : fy;
      Fu += fu; Fv += fv; Mz += fv * WZ[i] - fu * WX[i];
      if (Fz > 0) { const sink = -light * (wet ? .08 : 1) * dirU * (surf[i][1] * au + surf[i][2] * Math.min(1, au / 2)); Fu += sink; Mz -= sink * WX[i]; if (flats[i]) { const drag = -dirU * mass * (.32 + .012 * au) * Math.min(1, au / 2); Fu += drag; Mz -= drag * WX[i] * 1.6; } }   // uneven surfaces pull to one side
      spin[i] += (speed < .05 && drive < .02 ? 0 : omega[i]) * H;
    }

    // ---- stability aid: damp yaw beyond what the steering asks; keep drifts bounded. None in the air
    const rmax = 1.12 * G * muLat * pressed / Math.max(au, 4), rT = clamp(u * Math.tan(-steerIn * lock) / wheelbase, -rmax, rmax);
    if (hit > 0) hit -= H;
    else if (au > 2 || (hand && drive > .5)) {
      if (!hand) { if (Math.abs(r) > Math.abs(rT) || r * rT < 0) Mz += (rT - r) * Iz * T.hold * planted; if (Math.abs(beta) > .35) Mz += (beta - Math.sign(beta) * .35) * Iz * 9 * planted; }
      else {
        const rH = clamp(-steerIn * 1.25 + beta * 0.9, -1.5, 1.5) * (au < 4 ? 1.3 : 1); // steer sets drift angle
        Mz += (rH - r) * Iz * 2.2 * planted;
        if (Math.abs(beta) > 0.75) Mz += beta * Iz * 14 * planted;
      }
    }

    if (T.tracks && touch) { Fv = -v * mass * 7; Mz = 0; if (Math.abs(thr) < .02) Fu = -u * mass * 3; const go = -steerIn * (1 - .5 * Math.min(1, au / 12)) * (u < -.5 ? -1 : 1); r += (go - r) * Math.min(1, H * 5); }      // one track faster than the other
    // ---- integrate the chassis
    Fu -= .6 * T.cda * u * au + (150 * light + .012 * mass * G) * clamp(u, -1, 1) * planted;
    let gu = 0, gv = 0;
    if ((speed > 0.3 || drive > 0) && touch) { // slope gravity (parked cars hold)
      gu = -G * clamp((ground[0] + ground[1] - ground[2] - ground[3]) / 2 / wheelbase, -0.3, 0.3) * planted;
      gv = -G * clamp((ground[0] + ground[2] - ground[1] - ground[3]) / 2 / track, -0.3, 0.3) * planted;
      if (Math.abs(ground[0] - ground[2]) < .07 && Math.abs(ground[1] - ground[3]) < .07) gu *= .3;      // a kerb is not a hill
      if (Math.abs(ground[0] - ground[1]) < .07 && Math.abs(ground[2] - ground[3]) < .07) gv *= .3;
      if (speed < 2) gu *= 0.5;
    }
    ax = Fu / mass; ay = Fv / mass;
    let nu = u + (ax + gu) * H, nv = v + (ay + gv) * H;
    if (free && thr > 0 && !air && hit <= 0 && u > top * .7) nu = Math.max(nu, u + 4.5 * thr * H);
    if (braking && u * nu <= 0) { nu = 0; ax = 0; }
    r += Mz / Iz * H;
    vx = nu * s + nv * c; vz = nu * c - nv * s;
    // at speed the move is split, so no wall is thinner than a step
    const moves = Math.ceil(speed * H / .28) || 1;
    for (let i = 0; i < moves; i++) {
      h += r * H / moves; x += vx * H / moves; z += vz * H / moves;
      if (world && world.traffic) crash(world.traffic);
      if (world && world.resolveCircle) collide(world);
    }

    // ---- rest: no creep, no jitter
    if (drive < 0.02 && !(T.tracks && Math.abs(steerIn) > .02) && hyp(vx, vz) < 0.3 && Math.abs(r) < 0.2 && (Math.abs(thr) < 0.02 || braking || hand)) {
      vx = vz = r = ax = ay = alphaF = alphaR = 0; omega.fill(0);
      if (Math.abs(vy) < 0.004) vy = 0;
      if (Math.abs(vp) < 0.002) vp = 0;
      if (Math.abs(vr) < 0.002) vr = 0;
      if (Math.abs(vNod) + Math.abs(nod) < 2e-4) vNod = nod = 0;
      if (Math.abs(vSway) + Math.abs(sway) < 2e-4) vSway = sway = 0;
    }
    const sp = hyp(vx, vz), bt = sp > 4 ? Math.abs(Math.atan2(vx * Math.cos(h) - vz * Math.sin(h), Math.abs(vx * Math.sin(h) + vz * Math.cos(h)))) : 0, rearSlip = Math.max(slip[2], slip[3], T.front > .5 ? Math.max(slip[0], slip[1]) : 0);
    slide = touch && (sp > 4 || drive > .5) ? clamp(Math.max((bt - 0.07) / 0.35, hand && (sp > 4 || burn) ? (burn ? .75 : 0.35) : 0, (rearSlip - 1.25) * 0.7), 0, 1) : 0;
    fresh = false;
  }

  function settle(world) { // place the body on the terrain after reset
    fresh = true; sampleGround(world, 0);
    y = (ground[0] + ground[1]) * b / wheelbase / 2 + (ground[2] + ground[3]) * a / wheelbase / 2;
    pitch = -(ground[0] + ground[1] - ground[2] - ground[3]) / 2 / wheelbase;
    roll = (ground[0] + ground[2] - ground[1] - ground[3]) / 2 / track;
    for (let i = 0; i < 4; i++) drop[i] = ground[i] - y;
  }

  function step(dt, controls, world = null) {
    if (!(dt > 0)) return;
    acc += Math.min(dt, 0.1);
    const thr = clamp(+(controls && controls.throttle) || 0, -1, 1), st = clamp(+(controls && controls.steer) || 0, -1, 1), hand = !!(controls && controls.handbrake); boost = !!(controls && controls.boost); free = !!(controls && controls.free) && !T.legs && !(flats[0] || flats[1] || flats[2] || flats[3]); wade = !!(controls && controls.wade); push = T.legs && controls?.sprint ? 1.7 : 1;
    if (fresh) { settle(world); capture(N); P.set(N); }
    while (acc >= H - 1e-9) { P.set(N); substep(thr, st, hand, world); capture(N); acc -= H; }
    publish(clamp(acc / H, 0, 1));
  }

  // hitting something that gives way: lose some speed, keep going
  function bump(loss) { const v = hyp(vx, vz); if (v < 0.01) return; const k = Math.max(0, v - loss) / v; vx *= k; vz *= k; vp = clamp(vp + loss * 0.05, -1, 1); }

  function reset(px = 0, pz = 0, ph = 0) {
    x = px; z = pz; h = ph;
    vx = vz = r = y = vy = pitch = vp = roll = vr = nod = vNod = sway = vSway = steerIn = pedal = delta = shift = wait = ax = ay = alphaF = alphaR = slide = air = acc = hit = 0;
    gear = 1; since = 9; rpm = IDLE; fresh = true;
    for (let i = 0; i < 4; i++) { comp[i] = slip[i] = spin[i] = omega[i] = drop[i] = ground[i] = 0; load[i] = STATIC[i]; }
    capture(N); P.set(N); publish(1);
  }

  reset(0, 0, 0);
  return { bump, flats, state, step, reset, tune };
}
