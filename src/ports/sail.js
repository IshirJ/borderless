// BOATS ON THEIR LINES - ferries and local boats that go back and forth on the real routes. No three.js: tools/port-sim.mjs runs it.
// One rule, the same as at the airports: a boat casts off only when its whole crossing is clear of every other boat under way, and berths are chosen so that
// no boat lies in another's way. So they never touch and never lock up.
const STEP = 8;
export function line(P) { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, S, len: S.at(-1) }; }
export function at(L, s, out = [0, 0]) { const { P, S } = L; let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } const t = Math.max(0, Math.min(1, (s - S[a]) / (S[b] - S[a] || 1))); out[0] = P[a][0] + (P[b][0] - P[a][0]) * t; out[1] = P[a][1] + (P[b][1] - P[a][1]) * t; return out; }

export function createSail() {
  const boats = [], obstacles = [], p = [0, 0], q = [0, 0]; let ids = 0, time = 0;
  const pts = (L, from, to) => { const o = []; for (let s = from; ; s += STEP) { const u = Math.min(s, to), a = at(L, u); o.push([a[0], a[1], u]); if (u >= to) return o; } };
  const clear = (list, r, x, z, R) => list.every(([a, b]) => (a - x) ** 2 + (b - z) ** 2 > (r + R) ** 2);
  /** a new boat on a route, if its two berths lie in nobody's way and its way passes nobody's berth: kind { len, beam, speed } */
  function add(P, kind, extra = {}) {
    const way = line(P); if (way.len < kind.len * 2.5) return null; const r = kind.beam / 2 + 2, all = pts(way, 0, way.len), ends = [all[0], all.at(-1)], half = kind.len / 2;
    for (const o of boats) { const R = o.r; for (const e of o.ends) if (!clear(all, r, e[0], e[1], Math.max(R, o.half) + 3)) return null; for (const e of ends) if (!clear(o.all, R, e[0], e[1], Math.max(r, half) + 3)) return null; for (const e of ends) for (const f of o.ends) if (Math.hypot(e[0] - f[0], e[1] - f[1]) < half + o.half + 4) return null; }
    const b = { id: ++ids, way, all, ends, r: Math.max(r, kind.beam / 2 + 4), half, kind, s: 0, dir: 1, v: 0, t: 2 + (ids * 7 % 23), x: all[0][0], z: all[0][1], h: 0, claim: null, waited: 0, ...extra };
    face(b, 1); b.h = b.want; boats.push(b); return b;
  }
  function face(b) { at(b.way, Math.max(0, b.s - 12), p); at(b.way, Math.min(b.way.len, b.s + 12), q); b.want = Math.atan2((q[0] - p[0]) * b.dir, (q[1] - p[1]) * b.dir); }
  /** what of its crossing is still before a boat under way */
  const ahead = (b) => b.claim.filter((c) => (b.dir > 0 ? c[2] >= b.s - b.half - 6 : c[2] <= b.s + b.half + 6));
  function free(b) {
    for (const o of boats) { if (o === b || !o.claim) continue; const R = Math.max(b.r, b.half * .6) + Math.max(o.r, o.half * .6), other = ahead(o); for (const a of b.all) for (const c of other) if ((a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 < R * R) return false; }
    return true;
  }
  function blocked(b) { for (const o of obstacles) for (let d = b.half * .5; d <= b.half + 30; d += 9) { at(b.way, b.s + d * b.dir, p); if (Math.hypot(p[0] - o.x, p[1] - o.z) < b.kind.beam / 2 + (o.r || 2) + 2) return true; } return false; }
  function step(b, dt) {
    if (!b.claim) {
      face(b); b.h += Math.atan2(Math.sin(b.want - b.h), Math.cos(b.want - b.h)) * Math.min(1, dt * .35);      // turning at the quay
      if ((b.t -= dt) <= 0) { if (!b.held && free(b)) { b.claim = b.all; b.waited = 0; } else { b.t = 1.5; b.waited += 1.5; } }
      return;
    }
    const left = b.dir > 0 ? b.way.len - b.s : b.s, want = blocked(b) ? 0 : Math.min(b.kind.speed, Math.sqrt(Math.max(0, 2 * .7 * left)) + .25);
    b.v = want < b.v ? Math.max(want, b.v - 3 * dt) : Math.min(want, b.v + .8 * dt); b.s += b.v * dt * b.dir; b.s = Math.max(0, Math.min(b.way.len, b.s));
    at(b.way, b.s, p); b.x = p[0]; b.z = p[1]; face(b); b.h += Math.atan2(Math.sin(b.want - b.h), Math.cos(b.want - b.h)) * Math.min(1, dt * 1.2);
    if ((b.dir > 0 ? b.way.len - b.s : b.s) < .3) { b.s = b.dir > 0 ? b.way.len : 0; b.dir = -b.dir; b.claim = null; b.v = 0; b.t = 14 + (b.id * 13 % 17); b.trips = (b.trips || 0) + 1; }
  }
  return { boats, obstacles, add, remove(b) { const i = boats.indexOf(b); if (i >= 0) boats.splice(i, 1); }, update(dt) { time += dt; for (let left = dt; left > 1e-6; left -= .25) { const d = Math.min(.25, left); for (const b of boats) step(b, d); } } };
}
/** do any two boats overlap? each is a stick along its keel */
export function bumps(S, segSeg) {
  const out = [], B = S.boats, stick = (b) => { const s = Math.sin(b.h), c = Math.cos(b.h), d = b.half - b.kind.beam / 2; return [[b.x - s * d, b.z - c * d], [b.x + s * d, b.z + c * d]]; };
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (Math.hypot(a.x - b.x, a.z - b.z) > a.half + b.half) continue; const [p, q] = stick(a), [u, v] = stick(b); if (segSeg(p, q, u, v) < (a.kind.beam + b.kind.beam) / 2) out.push([a.id, b.id, !!a.claim, !!b.claim]); }
  return out;
}
