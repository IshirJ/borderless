// FORCE - what a power does back to the one who uses it, and to loose things near it: recoil, lift off the ground, skids, and props knocked over by distance.
// Walls and ground are damaged by the building helper through its hooks (hit for walls, ground for soil, road and water); both may be missing.
import { FLEET } from './fleet.js';
const F = { reach: 5.5, grip: 11, air: .6, most: 26, lift: 10.5 };      // metres at which the ground still pushes back, braking of a skid (m/s2), drag of it in the air, fastest skid (m/s), lift from a full blast straight down (m/s)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createForce({ player, city, props = null }) {
  const P = player.state, skid = { x: 0, z: 0 }, blow = { x: 0, y: 0, z: 0, dir: { x: 0, y: 0, z: 0 }, kind: '', power: 0, radius: 0 }, car = { state: { x: 0, z: 0, h: 0, speed: 0 } }, out = { loss: 0, force: 0 };
  const api = {
    ruin: null, last: '',
    targets: null,      // aircraft and boats that can be shot down, set from outside: list(), ray(o, d, max), hurt(thing, amount, dir)
    /** how easily a car is thrown: 1 for an ordinary one, less for a heavy one */
    heft: (c) => clamp(1500 / (FLEET[c.type]?.mass || 1500), .3, 1.4),
    /** is this point the ground or the sea, rather than a wall? */
    low(x, y, z) { const roof = city.roofAt(x, z); return !(roof > 2.5) && y < city.heightAt(x, z) + .45 || city.isWater(x, z) && y < .4; },
    /** something struck here; dir is the way it was going */
    struck(x, y, z, dir, kind, power, radius) {
      const low = api.low(x, y, z); api.last = low ? 'ground' : 'hit'; const R = api.ruin; if (!R) return low;
      blow.x = x; blow.y = y; blow.z = z; blow.dir.x = dir.x; blow.dir.y = dir.y; blow.dir.z = dir.z; blow.kind = kind; blow.power = power; blow.radius = radius; low ? R.ground?.(blow) : R.hit?.(blow); return low;
    },
    /** push the user the other way. v is their flying speed when they fly, else they skid or are lifted */
    recoil(d, n, v = null) {
      if (v) { v.x -= d.x * n; v.y -= d.y * n; v.z -= d.z * n; return; } skid.x -= d.x * n; skid.z -= d.z * n; const s = Math.hypot(skid.x, skid.z); if (s > F.most) { skid.x *= F.most / s; skid.z *= F.most / s; }
      if (-d.y * n > 2) { P.vy = Math.max(P.vy, 0) - d.y * n; P.grounded = false; }
    },
    /** firing at the ground from close by: the nearer, the harder it throws you up. Returns the lift in m/s */
    bounce(p, d, power, v = null) {
      if (d.y > -.25) return 0; const near = 1 - Math.hypot(p.x - P.x, p.y - P.y - 1, p.z - P.z) / F.reach; if (near <= 0) return 0; const up = F.lift * power * near * -d.y; if (v) v.y += up; else if (up > 1.2) { P.vy = Math.min(16, Math.max(P.vy, 0) + up); P.grounded = false; } return up;
    },
    /** knock over the street furniture around a point */
    litter(x, z, radius, speed) {
      if (!props) return; const S = car.state; for (let r = 0; r < radius; r += 2.4) for (let i = 0, n = r ? 6 + r * 1.5 | 0 : 6; i < n; i++) { S.h = i / n * 6.283; S.x = x + Math.sin(S.h) * r; S.z = z + Math.cos(S.h) * r; S.speed = speed * (1 - r / radius); props.strike(car, out); }
    },
    /** keep the way you were going when your feet touch down */
    carry(x, z) { skid.x = x; skid.z = z; },
    stop() { skid.x = skid.z = 0; }, get speed() { return Math.hypot(skid.x, skid.z); }, skid,
    update(dt) {
      const s = Math.hypot(skid.x, skid.z); if (s < .05) { skid.x = skid.z = 0; return; }
      const n = Math.max(1, Math.ceil(s * dt / .4)), h = dt / n; for (let i = 0; i < n; i++) { const x = P.x + skid.x * h, z = P.z + skid.z * h, roof = city.roofAt(x, z); if (roof > 2.5 && P.y < roof - .6 || Math.abs(city.heightAt(x, z) - city.heightAt(P.x, P.z)) > 1.2 && P.y < 3) { skid.x = skid.z = 0; return; } const q = P.y < 2.4 ? city.resolveCircle(x, z, .45) : null; if (q?.hit) { P.x = q.x; P.z = q.z; const d = skid.x * q.nx + skid.z * q.nz; if (d < 0) { skid.x -= q.nx * d; skid.z -= q.nz * d; } } else { P.x = x; P.z = z; } }
      const k = P.grounded ? Math.max(0, s - F.grip * dt) / s : Math.exp(-F.air * dt); skid.x *= k; skid.z *= k;
    },
  };
  return api;
}
