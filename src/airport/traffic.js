// AIRPORT TRAFFIC - planes that land, taxi to a gate, are served, push back and take off in turn. No three.js.
// One rule keeps them apart and can never lock up: a plane starts to move (cleared to land, or to push back) only when the WHOLE of its way is free of
// every other moving plane's way; what it has passed it gives back. A plane that moves never needs anything more, so it always finishes.
import { hashOf, rand, segD } from './plan.js';

const APPROACH = 1700, CLIMB = 2600, SLOPE = .052, STEP = 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function path(P) { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, S, len: S.at(-1) }; }
function at(L, s, out) {
  const { P, S } = L; let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; }
  const t = (s - S[a]) / (S[b] - S[a] || 1); out[0] = P[a][0] + (P[b][0] - P[a][0]) * t; out[1] = P[a][1] + (P[b][1] - P[a][1]) * t; return out;
}
const along = (a, u, d) => [a[0] + u[0] * d, a[1] + u[1] * d];

export function createTraffic(pl, { seed = 1 } = {}) {
  const R = rand(hashOf(pl.id) ^ seed), Z = pl.size, sep = Z.span + 5, L = pl.land, D = pl.dep, lu = [L.ux, L.uz], du = [D.ux, D.uz], p0 = [0, 0], p1 = [0, 0], events = [];
  const planes = [], obstacles = [];
  /* what is claimed: points along a way, each with how far along it lies */
  const cells = new Map(), ck = (x, z) => Math.floor(x / sep) * 100003 + Math.floor(z / sep);
  function samples(way, from, to) { const o = []; for (let s = from; ; s += STEP) { const q = Math.min(s, to), p = at(way, q, [0, 0]); o.push({ x: p[0], z: p[1], s: q }); if (s >= to) return o; } }
  function free(list, me) { for (const q of list) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = cells.get(ck(q.x + i * sep, q.z + j * sep)); if (l) for (const o of l) if (o.by !== me && (o.x - q.x) ** 2 + (o.z - q.z) ** 2 < sep * sep) return false; } return true; }
  function claim(c, list) { c.claim = list; c.freed = 0; for (const q of list) { q.by = c.id; const k = ck(q.x, q.z); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(q); q.k = k; } }
  function release(c, upto) { const C = c.claim; while (C && c.freed < C.length && C[c.freed].s < upto) { const q = C[c.freed++], l = cells.get(q.k), i = l.indexOf(q); if (i >= 0) l.splice(i, 1); if (!l.length) cells.delete(q.k); } }

  /* ---------- the ways ---------- */
  const td = L.len * .1, rwy = (r, t) => along(r.a, [r.ux, r.uz], t);
  function arrival(stand) {
    const inn = stand.inn, first = inn[0], tf = (first[0] - L.a[0]) * L.ux + (first[1] - L.a[1]) * L.uz;      // where it leaves the runway
    const P = [along(L.a, lu, -APPROACH), rwy(L, td)]; if (tf > td + 60) P.push(rwy(L, tf)); else P.push(rwy(L, Math.min(L.len - 30, td + 500)), rwy(L, tf));
    P.push(...inn.slice(1), ...stand.lead.slice(1)); return path(P);
  }
  function departure(stand) {
    const back = stand.lead.slice().reverse(), out = stand.out, P = [...back, ...out.slice(1)];
    P.push(rwy(D, D.len), along(D.a, du, D.len + CLIMB));
    const W = path(P); W.push = path(back).len; W.line = W.len - CLIMB - D.len;
    // it waits short of the runway until the runway is its own
    W.hold = W.line; const p = [0, 0]; for (let s = W.push + 6; s < W.line; s += STEP / 2) { at(W, s, p); if (segD(p[0], p[1], D.r.a, D.r.b) < sep + 10) { W.hold = s; break; } }
    return W;      // push: how far it is pushed; line: where the take-off roll starts
  }
  for (const s of pl.stands) { s.arrive = arrival(s); s.leave = departure(s); s.plane = null; s.heldBy = null; }

  /* ---------- the planes ---------- */
  function fresh(id) { return { id, x: 0, y: 0, z: 0, h: 0, pitch: 0, v: 0, s: 0, state: 'away', stand: null, way: null, claim: null, freed: 0, t: 0, livery: Math.floor(R() * 5), waited: 0 }; }
  function park(c, s) { c.state = 'parked'; c.stand = s; s.plane = c; s.heldBy = c; c.x = s.x - Math.sin(s.h) * Z.len / 2; c.z = s.z - Math.cos(s.h) * Z.len / 2; c.y = 0; c.h = s.h; c.v = 0; c.pitch = 0; c.way = null; }
  const n = pl.stands.length, full = Math.max(1, Math.ceil(n * .6));
  for (let i = 0; i < Math.min(n + 3, 14); i++) { const c = fresh(i + 1); planes.push(c); if (i < full && pl.stands[i]) { park(c, pl.stands[i]); c.t = 6 + R() * 22 + i * 14; c.served = .35 + R() * .5; } else c.t = 3 + (i - full) * 30 + R() * 10; }

  const holding = () => planes.some((q) => (q.state === 'push' || q.state === 'taxiout') && !q.cleared);
  let last = '';
  function tryLand(c) {
    if (last === 'in' && planes.some((q) => q.state === 'parked' && q.waited > 8)) return false;      // departures and arrivals take turns
    if (planes.some((q) => q.state === 'taxiout' && q.held)) return false;      // somebody stands waiting for the runway
    const s = pl.stands.filter((q) => !q.heldBy).sort(() => R() - .5)[0]; if (!s) return false;
    const W = s.arrive, list = samples(W, APPROACH, W.len);      // the runway from the threshold, and every metre to the gate
    const th = at(W, APPROACH, p0); for (let d = STEP; d <= 120; d += STEP) list.unshift({ x: th[0] - L.ux * d, z: th[1] - L.uz * d, s: APPROACH });
    const end = [L.a[0] + L.ux * L.len, L.a[1] + L.uz * L.len], tail = samples(path([rwy(L, td), end]), 0, Math.hypot(end[0] - rwy(L, td)[0], end[1] - rwy(L, td)[1])); for (const q of tail) { q.s = APPROACH + L.len * .75; list.push(q); }      // the rest of the runway stays shut until it is well off it
    list.sort((a, b) => a.s - b.s);
    if (!free(list, c.id)) return false;
    claim(c, list); last = 'in'; c.waited = 0; c.state = 'approach'; c.way = W; c.s = 0; c.v = Z.land; c.stand = s; s.heldBy = c; events.push(['inbound', c]); return true;
  }
  function tryPush(c) {
    const s = c.stand, W = s.leave, list = samples(W, 0, W.hold);
    if (holding() || (last === 'out' && planes.some((q) => q.state === 'away' && q.waited > 8))) return false;      // one at a time on its way to the runway
    if (!free(list, c.id)) return false;
    last = 'out'; c.cleared = false; c.held = false;
    claim(c, list); c.waited = 0; c.state = 'push'; c.way = W; c.s = 0; c.v = 0; events.push(['push', c]); return true;
  }

  /** anything in the way that is not ours: you, on foot or flying low */
  function blocked(c) {
    for (const o of obstacles) for (let d = 8; d <= 56; d += 12) { at(c.way, Math.min(c.way.len, c.s + d), p0); if (Math.hypot(p0[0] - o.x, p0[1] - o.z) < Z.span / 2 + 6 + (o.r || 0)) return true; }
    return false;
  }
  const turn = (a, b, k) => a + clamp(Math.atan2(Math.sin(b - a), Math.cos(b - a)), -k, k);
  function face(c, dt, back) { const W = c.way; at(W, Math.max(0, c.s - 7), p0); at(W, Math.min(W.len, c.s + 7), p1); const a = back ? p0 : p1, b = back ? p1 : p0, dx = a[0] - b[0], dz = a[1] - b[1]; if (dx || dz) c.h = turn(c.h, Math.atan2(dx, dz), dt * (c.v > 20 ? 2 : .9)); }
  function place(c) { at(c.way, c.s, p0); c.x = p0[0]; c.z = p0[1]; }
  /** how sharp the way bends just ahead */
  function bend(c) { const W = c.way; at(W, Math.max(0, c.s), p0); at(W, Math.min(W.len, c.s + 14), p1); const a = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]); at(W, Math.min(W.len, c.s + 34), p0); const b = Math.atan2(p0[0] - p1[0], p0[1] - p1[1]); return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); }

  function step(c, dt) {
    const S = c.state;
    if (S === 'away') { if ((c.t -= dt) <= 0 && n) { if (!tryLand(c)) { c.t = 2 + R() * 2; c.waited += 1; } } return; }
    if (S === 'parked') { c.t -= dt; c.served = Math.min(1, (c.served || 0) + dt / 25); if (c.t <= 0 && c.served >= 1) { if (!tryPush(c)) { c.t = 1 + R(); c.waited += 1; } } return; }
    const W = c.way;
    if (S === 'approach') {
      const left = APPROACH - c.s;
      if (left > 500 && obstacles.some((o) => { const t = (o.x - L.a[0]) * L.ux + (o.z - L.a[1]) * L.uz, q = Math.abs((o.x - L.a[0]) * L.uz - (o.z - L.a[1]) * L.ux); return (o.y || 0) < 30 && t > -150 && t < L.len && q < 35; })) { release(c, Infinity); c.stand.heldBy = null; c.stand = null; c.state = 'away'; c.t = 25; c.way = null; events.push(['goaround', c]); return; }
      c.s += c.v * dt; place(c); face(c, dt); const over = (APPROACH + td) - c.s; c.y = Math.max(0, over * SLOPE); if (over < 70 && over > 0) c.y = Math.max(0, over * SLOPE * over / 70 * .7 + c.y * .3); c.pitch = over < 90 ? .08 : -.015;
      if (over <= 0) { c.state = 'roll'; c.y = 0; events.push(['touchdown', c]); }
      return;
    }
    if (S === 'roll' || S === 'taxiin') {
      const exit = W.S[2] ?? W.len, want = S === 'roll' ? Math.sqrt(Z.taxi * Z.taxi + 2 * 1.9 * Math.max(0, exit - c.s)) : (bend(c) > .5 ? Z.taxi * .55 : Z.taxi), stop = Math.sqrt(Math.max(0, 2 * 1.1 * (W.len - c.s))) + .3;
      let v = Math.min(want, stop); if (blocked(c)) v = 0;
      c.v = v < c.v ? Math.max(v, c.v - 4 * dt) : Math.min(v, c.v + 1.4 * dt); c.s = Math.min(W.len, c.s + c.v * dt); place(c); face(c, dt); c.pitch += (0 - c.pitch) * Math.min(1, dt * 1.5);
      release(c, c.s - Z.len);
      // the point followed is the nose wheel until it stops: the middle of the plane lags half a length behind it
      if (S === 'roll' && c.s > exit + 5) c.state = 'taxiin';
      if (W.len - c.s < Z.len * .5) { const k = 1 - (W.len - c.s) / (Z.len * .5); at(W, Math.max(0, c.s - Z.len / 2 * k), p0); c.x = p0[0]; c.z = p0[1]; }
      if (W.len - c.s < .15) { release(c, Infinity); const s = c.stand; park(c, s); c.t = 15 + R() * 30; c.served = 0; events.push(['docked', c]); }
      return;
    }
    if (S === 'push') {
      c.v = blocked(c) && false ? 0 : Math.min(4, c.v + 1 * dt); c.s += c.v * dt; at(W, Math.min(W.len, c.s), p0); const k = Math.min(1, c.s / Z.len); at(W, c.s + Z.len / 2 * (1 - k), p1); c.x = p1[0]; c.z = p1[1];
      if (c.stand) { at(W, Math.max(0, c.s - 7), p0); at(W, c.s + 7, p1); if (c.s < W.push - 4) c.h = turn(c.h, Math.atan2(p0[0] - p1[0], p0[1] - p1[1]), dt * .7); }
      if (c.s >= W.push) { c.state = 'taxiout'; c.v = 0; c.t = 3; c.stand.plane = null; c.stand.heldBy = null; c.left = c.stand; c.stand = null; }
      return;
    }
    if (S === 'taxiout') {
      if ((c.t -= dt) > 0) return;      // the tug is unhooked
      const want = bend(c) > .5 ? Z.taxi * .55 : Z.taxi; let v = blocked(c) ? 0 : want;
      if (!c.cleared) {
        if (c.s > W.hold - 45) { const list = samples(W, W.hold, W.line + D.len); if (free(list, c.id)) { const mine = c.claim.slice(c.freed); release(c, Infinity); claim(c, mine.concat(list)); c.cleared = true; c.held = false; } }
        if (!c.cleared) { v = Math.min(v, Math.sqrt(Math.max(0, 2 * 2.5 * (W.hold - 2 - c.s)))); if (c.s > W.hold - 4) c.held = true; }
      } if (c.s > W.line - 30) v = Math.min(v, 5);
      c.v = v < c.v ? Math.max(v, c.v - 4 * dt) : Math.min(v, c.v + 1.4 * dt); c.s += c.v * dt; place(c); face(c, dt); release(c, c.s - Z.len);
      if (c.s >= W.line + 2) { c.state = 'lineup'; c.t = 4; c.v = 0; }
      return;
    }
    if (S === 'lineup') { face(c, dt * 2); c.h = turn(c.h, Math.atan2(D.ux, D.uz), dt); if ((c.t -= dt) <= 0) { c.state = 'takeoff'; events.push(['takeoff', c]); } return; }
    if (S === 'takeoff') {
      c.v = Math.min(Z.lift * 1.35, c.v + Z.accel * dt); c.s += c.v * dt; place(c); face(c, dt); const over = c.v - Z.lift;
      if (over > 0 || c.y > 0) { c.pitch = Math.min(.2, c.pitch + dt * .09); c.y += c.v * Math.max(0, c.pitch - .04) * dt; }
      release(c, c.y > 25 ? c.s - Z.len : Math.min(c.s - Z.len, W.line));      // the runway stays shut until it is well off the ground
      if (c.s >= W.len - 1) { release(c, Infinity); c.state = 'away'; c.way = null; c.t = 8 + R() * 16; c.livery = Math.floor(R() * 5); events.push(['gone', c]); }
    }
  }

  return {
    planes, obstacles, plan: pl, size: Z, sep, events,
    /** dt in seconds; long steps are cut up */
    update(dt) { for (let left = dt; left > 1e-6; left -= .25) { const q = Math.min(.25, left); for (const c of planes) step(c, q); } if (events.length > 60) events.splice(0, events.length - 60); },
    visible: (c) => c.state !== 'away',
  };
}
