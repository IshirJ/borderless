// Life in the real cities: the street graph the traffic follows, its lights, kerbs full of parked cars, and the pavements.
// life.js owns the pools of cars and people; this file only tells them where to be while you are in New York, Miami or Los Angeles.
// Everything about a street is worked out once and kept, so a frame costs a few lookups per car.
import { CITIES, driveSide } from './cities.js';
import * as THREE from 'three';

const T = { guests: 18, guestsPhone: 7, parked: 150, parkedPhone: 84, parkedR: 150, parkedRPhone: 118, real: 42, spawnMin: 92, spawnMax: 185, far: 200, comfort: 2.8, giveUp: 40,
  green: [16, 12], amber: 3, allRed: 2, zebra: 5.4, bay: 2.35, places: 108, poles: 230, polesPhone: 130 };
const CYCLE = T.green[0] + T.green[1] + 2 * (T.amber + T.allRed);
const MIX = {
  nyc: ['taxi', 'gt', 'taxi', 'suv', 'moto', 'taxi', 'wedge', 'bus', 'suv', 'taxi', 'sedan', 'van', 'taxi', 'police', 'muscle', 'medic', 'hyper', 'truck', 'classic'],
  miami: ['wedge', 'roadster', 'suv', 'scooter', 'muscle', 'classic', 'coupe', 'hyper', 'desert', 'taxi', 'gt', 'sedan', 'muscle', 'van', 'police', 'bus', 'rod'],
  la: ['suv', 'roadster', 'gt', 'desert', 'moto', 'muscle', 'classic', 'wedge', 'suv', 'van', 'rod', 'pickup', 'police', 'rally', 'hyper', 'taxi', 'medic'],
};
const KERB = { nyc: ['gt', 'suv', 'moto', 'bicycle', 'muscle', 'van', 'wedge', 'sedan', 'taxi', 'classic', 'rally', 'scooter'], miami: ['suv', 'roadster', 'scooter', 'bicycle', 'wedge', 'muscle', 'coupe', 'classic', 'desert', 'hyper', 'gt', 'bubble'], la: ['classic', 'roadster', 'suv', 'moto', 'pickup', 'bicycle', 'rod', 'wedge', 'muscle', 'van', 'gt', 'rally', 'desert'] };
const FULL = {}, CROWD = {}; for (const id in CITIES) { const c = CITIES[id]; FULL[id] = c.full; CROWD[id] = c.crowd; if (c.mix) { MIX[id] = c.mix; KERB[id] = c.kerb; } }
// the everyday cars of each place, in about the share you meet them there
Object.assign(MIX, {
  nyc: ['nycab', 'saloon', 'nycab', 'parcel', 'suv', 'nycab', 'bus', 'ev', 'nycab', 'moto', 'saloon', 'nycab', 'police', 'school', 'van', 'nycab', 'lux', 'fire', 'medic', 'muscle', 'truck'],
  midtown: ['nycab', 'nycab', 'saloon', 'bus', 'nycab', 'parcel', 'lux', 'nycab', 'ev', 'nycab', 'fire', 'suv', 'nycab', 'police', 'medic', 'nycab', 'gt', 'school', 'truck'],
  miami: ['roadster', 'wedge', 'saloon', 'lux', 'muscle', 'scooter', 'roadster', 'classic', 'hyper', 'ev', 'nycab', 'gt', 'suv', 'coupe', 'police', 'bus', 'rod', 'school'],
  beach: ['roadster', 'classic', 'wedge', 'roadster', 'lux', 'scooter', 'gt', 'nycab', 'hyper', 'saloon', 'coupe', 'police', 'roadster', 'bus', 'classic', 'medic'],
  la: ['ev', 'pickup', 'suv', 'ev', 'roadster', 'saloon', 'lux', 'pickup', 'moto', 'desert', 'ev', 'classic', 'muscle', 'police', 'parcel', 'bus', 'wedge', 'fire', 'school'],
  london: ['cab', 'decker', 'hatch', 'cab', 'saloon', 'van', 'decker', 'cab', 'hatch', 'ev', 'cab', 'moto', 'decker', 'lux', 'police', 'cab', 'medic', 'hatch', 'parcel'],
  dubai: ['lux', 'hyper', 'dxbcab', 'lux', 'wedge', 'suv', 'dxbcab', 'gt', 'lux', 'saloon', 'desert', 'coupe', 'dxbcab', 'police', 'lux', 'bus', 'undertow', 'medic'],
  singapore: ['sgcab', 'saloon', 'decker', 'sgcab', 'hatch', 'lux', 'moto', 'sgcab', 'decker', 'saloon', 'van', 'sgcab', 'minibus', 'scooter', 'ev', 'police', 'truck', 'medic'],
  hongkong: ['hkcab', 'hkcab', 'decker', 'minibus', 'hkcab', 'saloon', 'decker', 'hkcab', 'minibus', 'van', 'lux', 'hkcab', 'moto', 'decker', 'truck', 'police', 'hkcab', 'medic', 'ev'],
  bangalore: ['rick', 'moto', 'scooter', 'rick', 'hatch', 'moto', 'rick', 'bus', 'scooter', 'hatch', 'rick', 'lorry', 'scooter', 'moto', 'hatch', 'rick', 'minibus', 'scooter', 'rick', 'suv', 'moto', 'police', 'medic'] });
Object.assign(KERB, {
  nyc: ['saloon', 'suv', 'parcel', 'ev', 'bicycle', 'saloon', 'lux', 'moto', 'van', 'muscle', 'nycab', 'hatch'], midtown: ['saloon', 'parcel', 'suv', 'nycab', 'lux', 'bicycle', 'van', 'ev', 'moto', 'saloon'],
  miami: ['roadster', 'saloon', 'suv', 'wedge', 'lux', 'scooter', 'muscle', 'ev', 'classic', 'bicycle', 'coupe', 'hyper'], beach: ['classic', 'roadster', 'scooter', 'saloon', 'gt', 'lux', 'bicycle', 'wedge', 'coupe', 'roadster'],
  la: ['ev', 'pickup', 'suv', 'saloon', 'classic', 'roadster', 'ev', 'moto', 'lux', 'pickup', 'bicycle', 'hatch', 'muscle'], london: ['hatch', 'saloon', 'bicycle', 'hatch', 'ev', 'lux', 'van', 'bubble', 'hatch', 'moto', 'saloon', 'scooter'],
  dubai: ['lux', 'saloon', 'hyper', 'lux', 'gt', 'suv', 'wedge', 'ev', 'desert', 'lux'], singapore: ['saloon', 'hatch', 'lux', 'scooter', 'ev', 'saloon', 'moto', 'bicycle', 'van', 'hatch'], hongkong: ['saloon', 'van', 'hatch', 'moto', 'lux', 'hkcab', 'saloon', 'scooter', 'minibus', 'ev'],
  bangalore: ['scooter', 'moto', 'hatch', 'scooter', 'rick', 'moto', 'hatch', 'scooter', 'bicycle', 'hatch', 'moto', 'suv'] });
/** every kind a city needs, so that they can be made before you arrive */
export const kindsOf = (id) => [...new Set([...(MIX[id] || []), ...(KERB[id] || [])])];
// what taxis and buses wear in each city
const TOWN = { nyc: { bus: '#dfe5ea' }, midtown: { bus: '#dfe5ea' }, miami: { bus: '#e9ebe6', taxi: '#e7c21a' }, beach: { bus: '#dfeee8', taxi: '#e7c21a' }, la: { bus: '#c9581c', taxi: '#e0b322' }, london: { taxi: '#0c0d0f', decker: '#a3141a' }, dubai: { taxi: '#e6dcc4', bus: '#a81f24' }, singapore: { taxi: '#1b4c93', bus: '#3c8a3a', decker: '#3c8a3a' }, hongkong: { taxi: '#a8161b', decker: '#b01c20', bus: '#e2c21e' }, bangalore: { taxi: '#eceae2', bus: '#2a61a6', rick: '#1c6b38' } };
Object.assign(TOWN.hongkong, { minibus: '#ece3c4' }); Object.assign(TOWN.singapore, { minibus: '#eceae4' });
const PAINTS = { london: ['#15171a', '#3a4046', '#b9bdc1', '#e4e4e0', '#1c2c44', '#5a1418', '#1f3a2c'], dubai: ['#f0efea', '#f0efea', '#0f1012', '#c9c4b8', '#8e8f92', '#d8b35a', '#a01218'], bangalore: ['#eceae4', '#c9ccce', '#8c1a1c', '#eceae4', '#3b4046', '#1e3f78', '#a8a196'], singapore: ['#e9e9e6', '#16181b', '#9da2a6', '#2b3f66', '#7a1519', '#c8ccd0'], hongkong: ['#eceae6', '#101114', '#9fa3a8', '#eceae6', '#26344a', '#c9a24a'], beach: ['#8fd0cf', '#f2c6c4', '#f3ead2', '#e8553c', '#f2d04a', '#ffffff', '#5fa8c8'] };
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const rest = () => new Promise((ok) => setTimeout(ok, 0)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), FAST = /motor|trunk|link/, OFF = /pedestrian|service|living/;
const key = (x, z, s) => Math.floor(x / s) * 65536 + Math.floor(z / s);

/* ---------- a line you can ask "where am I after s metres": corners rounded, headings blended */
function polyline(P) {
  const n = P.length, X = new Float32Array(n), Z = new Float32Array(n), D = new Float32Array(n), U = new Float32Array(n), V = new Float32Array(n);
  for (let i = 0; i < n; i++) { X[i] = P[i][0]; Z[i] = P[i][1]; if (i) D[i] = D[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); }
  for (let i = 0; i < n; i++) { let u = 0, v = 0; for (const [a, b] of [[i - 1, i], [i, i + 1]]) if (a >= 0 && b < n) { const l = Math.hypot(X[b] - X[a], Z[b] - Z[a]) || 1; u += (X[b] - X[a]) / l; v += (Z[b] - Z[a]) / l; } const l = Math.hypot(u, v) || 1; U[i] = u / l; V[i] = v / l; }
  return { X, Z, D, U, V, n, L: D[n - 1] };
}
function at(p, s, O) {
  let a = 0, b = p.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (p.D[m] <= s) a = m; else b = m; }
  const l = p.D[b] - p.D[a], t = l > 1e-5 ? (s - p.D[a]) / l : 0, k = t < 0 ? 0 : t > 1 ? 1 : t;
  O.x = p.X[a] + (p.X[b] - p.X[a]) * t; O.z = p.Z[a] + (p.Z[b] - p.Z[a]) * t;
  const u = p.U[a] + (p.U[b] - p.U[a]) * k, v = p.V[a] + (p.V[b] - p.V[a]) * k, q = Math.hypot(u, v) || 1; O.dx = u / q; O.dz = v / q; return O;
}
// the part of centre line P from t0 to L-t1, `off` metres to the right of travel, corners rounded
function shifted(P, off, t0, t1) {
  const c = []; let d = 0; const D = [0]; for (let i = 1; i < P.length; i++) D.push(d += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const cut = (s) => { let i = 1; while (i < P.length - 1 && D[i] < s) i++; const k = (s - D[i - 1]) / (D[i] - D[i - 1] || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]; };
  c.push(cut(t0)); for (let i = 1; i < P.length - 1; i++) if (D[i] > t0 + .8 && D[i] < d - t1 - .8) c.push(P[i]); c.push(cut(d - t1));
  const dir = []; for (let i = 1; i < c.length; i++) { const l = Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]) || 1; dir.push([(c[i][0] - c[i - 1][0]) / l, (c[i][1] - c[i - 1][1]) / l]); }
  const o = c.map((p, i) => { const a = dir[i - 1] || dir[i], b = dir[i] || a, u = a[0] + b[0], v = a[1] + b[1], k = 2 / Math.max(.8, u * u + v * v); return [p[0] - v * k * off, p[1] + u * k * off]; });
  const out = [o[0]];
  for (let i = 1; i < o.length - 1; i++) { const p = o[i], a = o[i - 1], b = o[i + 1], u = Math.hypot(p[0] - a[0], p[1] - a[1]), v = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(7, u * .45, v * .45);
    if (dir[i - 1][0] * dir[i][0] + dir[i - 1][1] * dir[i][1] > .995 || r < .3) { out.push(p); continue; }
    const x0 = p[0] - (p[0] - a[0]) / u * r, z0 = p[1] - (p[1] - a[1]) / u * r, x1 = p[0] + (b[0] - p[0]) / v * r, z1 = p[1] + (b[1] - p[1]) / v * r;
    for (let k = 0; k <= 5; k++) { const t = k / 5, s = 1 - t; out.push([s * s * x0 + 2 * s * t * p[0] + t * t * x1, s * s * z0 + 2 * s * t * p[1] + t * t * z1]); } }
  out.push(o[o.length - 1]); return out;
}

export function createMetroLife({ scene, metro, city, mobile, cars, walkers, kit }) {
  const { makeCar, clear, steerSpeed, inView, you, paint, livery } = kit, O = { x: 0, z: 0, dx: 0, dz: 1 };
  const asphalt = (x, z) => city.surfaceAt(x, z) === 'asphalt', nets = {};
  let clock = 0;

  /* ================================================================ the streets of one city */
  // which part of the road is driven and where cars stand: offsets to the right of the direction the map draws the street in
  function layout(e) {
    const { w, one, kind } = e, n = Math.max(1, Math.round((w - 1.6) / 3.3)), lw = (w - 1.6) / n, x = (i) => -w / 2 + .8 + (i + .5) * lw, quiet = /resid|unclass|tert/.test(kind), f = [], b = []; let pr = false, pl = false;
    if (FAST.test(kind)) { if (one) for (let i = 0; i < n; i++) f.push(x(i)); else if (n < 2) { f.push(w / 4); b.push(w / 4); } else for (let i = 0; i < n >> 1; i++) { f.push(x(n - (n >> 1) + i)); b.push(x(n - (n >> 1) + i)); } }
    else if (one) {
      if (n === 1) { pl = w > 5.8; f.push(pl ? T.bay / 2 : 0); }
      else if (n === 2) { if (quiet && w > 7.6) { pl = pr = true; f.push(0); } else if (w > 8.8 && kind !== 'primary' && (e.C.id === 'nyc' || hash((e.name || '').length, e.name?.charCodeAt(0) || 0) > .4)) { pl = true; f.push(x(1)); } else f.push(x(0), x(1)); }      // cars along the left kerb, one lane past them
      else { pl = true; pr = n > 3 || quiet; for (let i = 1; i < (pr ? n - 1 : n); i++) f.push(x(i)); }
    } else if (n < 2) { f.push(w / 4 - .05); b.push(w / 4 - .05); }
    else if (n === 2) { if (quiet && w > 7.9 && w < 9.9) { pr = true; f.push(w / 2 - T.bay - 1.1); b.push(w / 2 - 1.5); } else { f.push(x(1)); b.push(x(1)); } }
    else if (n === 3) { if (quiet) { pl = pr = true; f.push(1.75); b.push(1.75); } else { f.push(x(2)); b.push(x(2)); } }
    else { const h = n >> 1, keep = kind === 'primary' && n < 6 ? 0 : 1; pl = pr = !!keep; for (let i = n - h; i < n - keep; i++) { f.push(x(i)); b.push(x(i)); } }
    if (driveSide(e.C.id) < 0) { const m = (l) => l.forEach((o, i) => { l[i] = -o; }); m(f); m(b); [pr, pl] = [pl, pr]; }      // the whole street in a mirror: lane 0 stays the one by the middle, the last one stays at the kerb
    return Object.assign(e, { f, r: b, pr, pl, speed: /motor|trunk/.test(kind) && !/link/.test(kind) ? 18 : FAST.test(kind) ? 12 : quiet ? 9 : 11.5 });
  }

  async function build(C) {
    /* 1. centre lines. Two streets that cross on the flat without a shared point get one there */
    const roads = C.roads.filter((r) => !OFF.test(r.kind) && r.w > 5), cuts = new Map(), done = new Set(), ck = (r, x, z) => r.id + ':' + x + ',' + z; let t0 = performance.now();
    const breathe = async () => { if (performance.now() - t0 > 7) { await rest(); t0 = performance.now(); } };
    for (const l of C.segs.values()) {
      for (let i = 0; i < l.length; i++) { const s = l[i]; if (OFF.test(s.r.kind) || s.r.w <= 5) continue;
        for (let j = i + 1; j < l.length; j++) { const t = l[j]; if (t.r === s.r || OFF.test(t.r.kind) || t.r.w <= 5) continue; const det = s.dx * t.dz - s.dz * t.dx; if (Math.abs(det) < .2) continue;
          const qx = t.ax - s.ax, qz = t.az - s.az, a = (qx * t.dz - qz * t.dx) / det, b = (qx * s.dz - qz * s.dx) / det; if (a < .7 || b < .7 || a > s.L - .7 || b > t.L - .7) continue;
          const x = s.ax + s.dx * a, z = s.az + s.dz * a, id = ck(s.r, s.ax, s.az) + '|' + ck(t.r, t.ax, t.az), di = ck(t.r, t.ax, t.az) + '|' + ck(s.r, s.ax, s.az); if (done.has(id) || done.has(di)) continue; done.add(id);
          for (const [q, m] of [[s, a], [t, b]]) { const k = ck(q.r, q.ax, q.az); if (!cuts.has(k)) cuts.set(k, []); cuts.get(k).push([m, x, z]); } } }
      await breathe();
    }
    const N = [], ids = new Map(), node = (x, z) => { const k = Math.round(x * 2) + ',' + Math.round(z * 2); let i = ids.get(k); if (i === undefined) { ids.set(k, i = N.length); N.push({ x, z, ends: [], roads: new Set(), K: null }); } return i; };
    const inn = (p) => p[0] > C.x0 + 3 && p[0] < C.x1 - 3 && p[1] > C.z0 + 3 && p[1] < C.z1 - 3, runs = [];
    // out in the wide city a street goes on in the next square: it is followed to this square's edge, and that end is a way out, not a dead end
    const edgeAt = (a, b) => { let t = 1; for (const [k, lo, hi] of [[0, C.x0 + 3.5, C.x1 - 3.5], [1, C.z0 + 3.5, C.z1 - 3.5]]) { if (b[k] > hi) t = Math.min(t, (hi - a[k]) / (b[k] - a[k])); else if (b[k] < lo) t = Math.min(t, (lo - a[k]) / (b[k] - a[k])); } t = Math.max(0, t); const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, i = node(x, z); N[i].cut = true; return [x, z, i]; };
    for (const r of roads) { let run = []; const flush = () => { if (run.length > 1) runs.push({ r, P: run }); run = []; };
      for (let i = 0; i < r.P.length; i++) { const p = r.P[i]; if (!inn(p)) { if (C.wide && i && inn(r.P[i - 1])) run.push(edgeAt(r.P[i - 1], p)); flush(); continue; } if (C.wide && i && !inn(r.P[i - 1])) run.push(edgeAt(p, r.P[i - 1])); if (run.length && Math.hypot(run[run.length - 1][0] - p[0], run[run.length - 1][1] - p[1]) < .3) continue; run.push([p[0], p[1], node(p[0], p[1])]);
        const cut = cuts.get(ck(r, p[0], p[1])); if (cut && i + 1 < r.P.length) for (const [, x, z] of cut.sort((a, b) => a[0] - b[0])) run.push([x, z, node(x, z)]); } flush(); }
    for (const { r, P } of runs) P.forEach((p, i) => { const n = N[p[2]]; n.deg = (n.deg || 0) + (i > 0) + (i < P.length - 1); n.roads.add(r); });
    // the built middle is a hole in its square: a street that stops at its rim goes on in there
    if (C.hole) { const [a, b, c, d] = C.hole; for (const n of N) if (n.deg === 1 && n.x > a - 5 && n.x < c + 5 && n.z > b - 5 && n.z < d + 5 && (n.x < a + 5 || n.x > c - 5 || n.z < b + 5 || n.z > d - 5)) n.cut = true; }
    const edges = [];
    for (const { r, P } of runs) { let s = 0; for (let i = 1; i < P.length; i++) { const n = N[P[i][2]]; if (i < P.length - 1 && n.deg === 2 && n.roads.size === 1) continue; const Q = P.slice(s, i + 1); s = i; let L = 0; for (let k = 1; k < Q.length; k++) L += Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]); if (L < .5 || Q[0][2] === Q[Q.length - 1][2]) continue;
      const e = { id: edges.length, P: Q, L, w: r.w, one: r.one, kind: r.kind, name: r.name, a: Q[0][2], b: Q[Q.length - 1][2], ta: .5, tb: .5, inner: false, lanes: [], slots: null, walk: null, C }; edges.push(e); N[e.a].ends.push([e, 0]); N[e.b].ends.push([e, 1]); } }
    await breathe();

    /* 2. how far each street stands back from the ones it meets; ends that touch become one junction */
    const heading = (e, end) => { const P = e.P, n = P.length, a = end ? P[n - 1] : P[0]; let i = end ? n - 2 : 1, d = 0; for (;;) { const b = P[i]; d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > 7 || i === 0 || i === n - 1) return Math.atan2(b[0] - a[0], b[1] - a[1]); i += end ? -1 : 1; } };
    for (const n of N) for (const [e, q] of n.ends) { const h = heading(e, q); let t = .5; for (const [f, r] of n.ends) { if (f === e && r === q) continue; const d = Math.abs(wrap(heading(f, r) - h)), s = Math.sin(d), c = Math.cos(d); if (n.ends.length < 3 && d > 2.2) continue; if (d < .6) t = Math.max(t, Math.min(24, (e.w + f.w) / 4 / Math.tan(Math.max(.1, d / 2)))); else if (s > .3) t = Math.max(t, Math.min(22, (f.w / 2 + e.w / 2 * Math.max(0, c)) / s)); } if (q) e.tb = t; else e.ta = t; }
    const up = N.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, box = N.map((n) => [n.x, n.z, n.x, n.z]);
    for (const e of [...edges].sort((a, b) => a.L - b.L)) { if (e.L > 34) break; if (e.L > e.ta + e.tb + 8) continue; const a = find(e.a), b = find(e.b); if (a === b) continue; const A = box[a], B = box[b], M = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])]; if (Math.hypot(M[2] - M[0], M[3] - M[1]) > 46) continue; up[b] = a; box[a] = M; }
    const Ks = new Map(); N.forEach((n, i) => { const r = find(i); if (!Ks.has(r)) Ks.set(r, { id: Ks.size, x: 0, z: 0, n: 0, arms: [], inside: [], sig: false, gate: false, off: 0, nb: [] }); const K = Ks.get(r); K.x += n.x; K.z += n.z; K.n++; n.K = K; }); for (const K of Ks.values()) { K.x /= K.n; K.z /= K.n; }
    for (const e of edges) { e.ka = N[e.a].K; e.kb = N[e.b].K; e.inner = e.ka === e.kb && e.L < 60; if (e.inner) continue; const room = e.L - 1.5; if (e.ta + e.tb > room) { const k = Math.max(.05, room / (e.ta + e.tb)); e.ta *= k; e.tb *= k; } layout(e);
      for (const q of [0, 1]) { const K = q ? e.kb : e.ka, n = N[q ? e.b : e.a], h = heading(e, q); K.arms.push({ e, q, h, x: n.x, z: n.z, K, group: 0, right: -1, left: -1, back: 0 }); } e.ka.nb.push([e.kb, e]); e.kb.nb.push([e.ka, e]); }
    const junctions = [...Ks.values()].filter((K) => K.arms.length);
    for (const K of junctions) { K.arms.sort((a, b) => a.h - b.h); K.gate = K.arms.length > 2; const main = K.arms.reduce((a, b) => (b.e.w > a.e.w ? b : a)); let wide = [0, 0]; for (const a of K.arms) { a.group = Math.abs(Math.sin(a.h - main.h)) < .62 ? 0 : 1; if (a.e.w > 8.5 && !/motor|link/.test(a.e.kind)) wide[a.group]++; } K.sig = K.gate && wide[0] > 0 && wide[1] > 0; K.off = hash(K.id, 5) * CYCLE; for (const a of K.arms) a.back = K.gate ? (a.e.w > 8.5 && !FAST.test(a.e.kind) ? T.zebra : 1.2) : 0; }
    await breathe();

    /* 3. lanes, and every way from one lane into the next */
    const lanes = [];
    for (const e of edges) { if (e.inner) continue; const back = [...e.P].reverse();
      for (const [off, P, s0, s1, K, dir] of [[e.f, e.P, e.ta, e.tb, e.kb, 1], [e.r, back, e.tb, e.ta, e.ka, -1]]) { const set = [];
        off.forEach((o, i) => { const p = polyline(shifted(P, o, s0, s1)); let bad = 0, n = 0; for (let s = 0; s <= p.L; s += 9) { at(p, s, O); n++; if (!asphalt(O.x, O.z) || city.resolveCircle(O.x, O.z, 1).hit) bad++; } if (bad > n * .08) return; const l = { id: lanes.length, exit: !!N[dir > 0 ? e.b : e.a].cut, e, dir, i, n: off.length, off: o, p, L: p.L, K, moves: [], arm: K.arms.find((a) => a.e === e && a.q === (dir > 0 ? 1 : 0)), speed: e.speed, set, scc: -1 }; lanes.push(l); set.push(l); e.lanes.push(l); }); }
      await breathe(); }
    const bend = (A, B, turn) => { const pa = A.p, pb = B.p, n = pa.n - 1, x0 = pa.X[n], z0 = pa.Z[n], x3 = pb.X[0], z3 = pb.Z[0], ch = Math.hypot(x3 - x0, z3 - z0), k = ch / (3 * Math.cos(Math.min(Math.abs(turn), 2.9) / 4) ** 2), P = [], m = ch < 3 ? 2 : 12;
      const x1 = x0 + pa.U[n] * k, z1 = z0 + pa.V[n] * k, x2 = x3 - pb.U[0] * k, z2 = z3 - pb.V[0] * k; for (let i = 0; i <= m; i++) { const t = i / m, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; P.push([a * x0 + b * x1 + c * x2 + d * x3, a * z0 + b * z1 + c * z2 + d * z3]); } return polyline(P); };
    let mid = 0; const hand = driveSide(C.id);
    const move = (A, B, turn) => { const p = bend(A, B, turn); let bad = 0; for (let i = 1; i < p.n - 1; i++) if (!asphalt(p.X[i], p.Z[i]) || city.resolveCircle(p.X[i], p.Z[i], .9).hit) bad++; if (bad > 1) return null; const a = Math.abs(turn); return { id: mid++, from: A, to: B, p, L: Math.max(.01, p.L), turn, v: a < .25 ? 30 : a < .7 ? 8.5 : Math.min(8, Math.max(3.6, Math.sqrt(2.6 * p.L / a))), K: A.K, clash: new Map(), odds: a < .5 ? 4 : a > 2.5 ? .02 : turn * hand < 0 ? 1.3 : 1 }; };
    for (const A of lanes) { const n = A.p.n - 1, h = Math.atan2(A.p.U[n], A.p.V[n]);
      for (const loose of [false, true]) { for (const arm of A.K.arms) { const out = arm.q ? -1 : 1, set = arm.e.lanes.filter((l) => l.dir === out); if (!set.length) continue; if (arm.e === A.e && !(loose && A.K.arms.length === 1 && !A.exit)) continue;
          const B0 = set[0], turn = wrap(Math.atan2(B0.p.U[0], B0.p.V[0]) - h); if (Math.abs(turn) > 2.6 && !loose) continue;
          const near = turn * hand; if (!loose && near < -.5 && A.i < A.n - 1) continue; if (!loose && near > .5 && A.i > 0) continue;      // the short turn from the kerb lane, the wide one from the lane by the middle
          const B = near < -.5 ? set[set.length - 1] : near > .5 ? set[0] : set[Math.max(0, set.length - (A.n - A.i))], m = move(A, B, turn); if (m) A.moves.push(m); } if (A.moves.length) break; }
      await breathe(); }
    // only lanes you can leave and come back to
    { let idx = 0, comp = 0; const low = new Int32Array(lanes.length), num = new Int32Array(lanes.length).fill(-1), on = new Uint8Array(lanes.length), S = [], size = [];
      for (const root of lanes) { if (num[root.id] >= 0) continue; const st = [[root, 0]]; num[root.id] = low[root.id] = idx++; S.push(root); on[root.id] = 1;
        while (st.length) { const top = st[st.length - 1], v = top[0]; if (top[1] < v.moves.length) { const w = v.moves[top[1]++].to; if (num[w.id] < 0) { num[w.id] = low[w.id] = idx++; S.push(w); on[w.id] = 1; st.push([w, 0]); } else if (on[w.id]) low[v.id] = Math.min(low[v.id], num[w.id]); }
          else { st.pop(); if (st.length) { const u = st[st.length - 1][0]; low[u.id] = Math.min(low[u.id], low[v.id]); } if (low[v.id] === num[v.id]) { let k = 0, w; do { w = S.pop(); on[w.id] = 0; w.scc = comp; k++; } while (w !== v); size[comp++] = k; } } } }
      // a square is only part of the town: there a lane is also good if it leads to a way out, or on to one that is good
      if (!C.wide) for (const l of lanes) { l.live = size[l.scc] >= 14; l.moves = l.moves.filter((m) => m.to.scc === l.scc); }
      else { for (const l of lanes) l.live = l.exit || size[l.scc] >= 14; for (let more = true; more;) { more = false; for (const l of lanes) if (!l.live && l.moves.some((m) => m.to.live)) l.live = more = true; } for (const l of lanes) l.moves = l.moves.filter((m) => m.to.live); } }
    // one at a time where paths meet: at every junction, and where a street loses a lane
    for (const K of junctions) { K.turns = K.gate; if (K.gate) continue; const M = lanes.filter((l) => l.K === K).flatMap((l) => l.moves); K.turns = M.some((a, i) => M.some((b, j) => j > i && a.from !== b.from && (a.to === b.to || clash(a, b, BIG, BIG))));
      if (K.turns) { for (const a of K.arms) a.back = 4; for (const m of M) { m.sweeps = null; m.clash.clear(); } } }      // at a bend or a merge the line stands back, clear of the swing
    const net = { C, id: C.id, edges, junctions, lanes, near: new Map(), starts: new Map(), spots: [], links: [], places: [], gone: new Set() };
    for (const e of edges) { if (e.inner) continue; const seen = new Set(); for (let i = 1; i < e.P.length; i++) { const [ax, az] = e.P[i - 1], [bx, bz] = e.P[i], L = Math.hypot(bx - ax, bz - az); for (let s = 0; s <= L; s += 25) { const k = key(ax + (bx - ax) * s / (L || 1), az + (bz - az) * s / (L || 1), 80); if (!seen.has(k)) { seen.add(k); if (!net.near.has(k)) net.near.set(k, []); net.near.get(k).push(e); } } } }
    for (const l of lanes) if (l.live) for (let s = 3; s < l.L - l.arm.back - 4; s += 13) { at(l.p, s, O); const k = key(O.x, O.z, 80); if (!net.starts.has(k)) net.starts.set(k, []); net.starts.get(k).push({ l, s, x: O.x, z: O.z }); }
    return net;
  }
  const around = (map, x, z, R, f) => { for (let a = Math.floor((x - R) / 80); a <= Math.floor((x + R) / 80); a++) for (let b = Math.floor((z - R) / 80); b <= Math.floor((z + R) / 80); b++) { const l = map.get(a * 65536 + b); if (l) for (const o of l) f(o); } };

  /* ================================================================ driving */
  // 0 green, 1 amber, 2 red
  function light(K, g) { const u = (clock + K.off) % CYCLE - (g ? T.green[0] + T.amber + T.allRed : 0), G = T.green[g]; return u < 0 ? 2 : u < G ? 0 : u < G + T.amber ? 1 : 2; }
  const redFor = (K, g) => { const u = (clock + K.off) % CYCLE, start = g ? T.green[0] + T.amber + T.allRed : CYCLE; return start - u + (start < u ? CYCLE : 0); };      // seconds until that side goes
  // Do the two ways share road? Bodies, not centre lines: a bus swings wide of its line, and its tail is still in the junction when its middle has left.
  const size = (c) => Math.ceil(c.len) * 2 + (c.wid > 2.2 ? 1 : 0), BIG = { len: 11, wid: 2.5 };
  function sweep(m, k) {      // where a vehicle of that size is, every metre or so, from its place at the line until its tail is out
    let P = (m.sweeps ||= new Map()).get(k); if (P) return P; m.sweeps.set(k, P = []); const len = k >> 1, A = m.from, from = Math.max(0, A.L - A.arm.back - len / 2);
    for (const [p, s0, s1] of [[A.p, from, A.L], [m.p, 0, m.L], [m.to.p, 0, Math.min(m.to.L, len / 2 + 1.5)]]) for (let s = s0, n = Math.max(1, Math.ceil((s1 - s0) / 1.1)), i = 0; i <= n; i++) { at(p, s = s0 + (s1 - s0) * i / n, O); P.push(O.x, O.z, O.dx, O.dz); }
    return P;
  }
  // two rectangles: half length l, half width w, facing (u, v)
  function meet(x, z, u, v, l, w, X, Z, U, V, L, W) {
    const dx = X - x, dz = Z - z, c = Math.abs(u * U + v * V), s = Math.abs(u * V - v * U);
    return Math.abs(dx * u + dz * v) < l + L * c + W * s && Math.abs(dz * u - dx * v) < w + L * s + W * c && Math.abs(dx * U + dz * V) < L + l * c + w * s && Math.abs(dz * U - dx * V) < W + l * s + w * c;
  }
  function clash(a, b, c, o) {
    if (a.from === b.from) return false; if (a.to === b.to) return true; const ka = size(c), kb = size(o), id = (b.id * 64 + ka) * 64 + kb; let v = a.clash.get(id); if (v !== undefined) return v; v = false;
    const p = sweep(a, ka), q = sweep(b, kb), l = (ka >> 1) / 2 + .1, w = ka & 1 ? 1.25 : 1.08, L = (kb >> 1) / 2 + .1, W = kb & 1 ? 1.25 : 1.08, far = (l + L + 1.5) ** 2;
    for (let i = 0; i < p.length && !v; i += 4) for (let j = 0; j < q.length; j += 4) if ((p[i] - q[j]) ** 2 + (p[i + 1] - q[j + 1]) ** 2 < far && meet(p[i], p[i + 1], p[i + 2], p[i + 3], l, w, q[j], q[j + 1], q[j + 2], q[j + 3], L, W)) { v = true; break; }
    a.clash.set(id, v); return v;
  }
  // somebody standing, or all but, where I would swing through
  function inTheWay(c, m) {
    let p = null; for (const o of cars) { if (o === c || !o.lane || o.v > 2.5 || o.hold === m.K || o.was === m.K || o.lane === c.lane) continue; p ||= sweep(m, size(c)); const u = Math.sin(o.h), v = Math.cos(o.h);
      for (let i = 0; i < p.length; i += 4) if ((p[i] - o.x) ** 2 + (p[i + 1] - o.z) ** 2 < 100 && meet(p[i], p[i + 1], p[i + 2], p[i + 3], c.len / 2, c.wid / 2, o.x, o.z, u, v, o.len / 2, o.wid / 2)) { inTheWay.who = o; return true; } }
    return false;
  }
  const leave = (K, c) => { const i = K.inside.indexOf(c); if (i >= 0) K.inside.splice(i, 1); };
  function release(c) { if (c.hold) leave(c.hold, c); if (c.was) leave(c.was, c); c.hold = c.was = null; c.lane = c.move = null; c.side = c.dodge = 0; }
  function choose(c) { let sum = 0, pick = null; for (const m of c.lane.moves) { sum += m.odds; if (Math.random() * sum < m.odds) pick = m; } c.move = pick; }
  // metres off the lane after d more metres: out to c.dodge while something is in the way, then back
  const to = (a, b, k) => (a < b ? Math.min(b, a + k) : Math.max(b, a - k));
  function swing(c, d) { if (!c.dodge) return to(c.side, 0, d * .28); const h = Math.max(0, c.past), k = to(c.side, c.dodge, Math.min(d, h) * c.rate); return d > h ? to(k, 0, (d - h) * .28) : k; }
  function pathAt(c, d) {
    let s = c.s + d; const m = c.move;
    if (!c.turning) { if (s <= c.lane.L || !m) at(c.lane.p, s, O); else { s -= c.lane.L; if (s <= m.L) at(m.p, s, O); else at(m.to.p, s - m.L, O); } } else if (s <= m.L) at(m.p, s, O); else at(m.to.p, s - m.L, O);
    if (c.side || c.dodge) { const k = d <= 0 ? c.side : swing(c, d); O.x -= O.dz * k; O.z += O.dx * k; } return O;
  }
  // somebody right beside, on the side you are moving to: hold your line until they are past
  function beside(c, k) { const dk = k - c.side; if (Math.abs(dk) < 1e-4) return false; pathAt(c, 0); const dx = O.dx, dz = O.dz; for (let i = -1; i < cars.length; i++) { const o = i < 0 ? you : cars[i]; if (o === c || o.slot) continue; const X = o.x - c.x, Z = o.z - c.z; if (X * X + Z * Z > 90) continue; const lat = -X * dz + Z * dx; if (lat * dk > 0 && Math.abs(lat) - Math.abs(dk) < (c.wid + (o.wid || 1.9)) / 2 + .3 && Math.abs(X * dx + Z * dz) < (c.len + (o.len || 4.6)) / 2 + .5) return true; } return false; }
  function put(c, dt = 0) { pathAt(c, 0); c.x = O.x; c.z = O.z; const h = Math.atan2(O.dx, O.dz) + (c.side || c.dodge ? Math.atan((c.side - swing(c, 1)) / 1) : 0); c.h = dt ? c.h + wrap(h - c.h) * Math.min(1, dt * (c.side || c.dodge || c.settle > 0 ? 2 + c.v : 30)) : h; }
  function room(c, m) {
    let free = 1e9, due = 0; const B = m.to;
    for (let i = 0; i < cars.length; i++) { const o = cars[i]; if (o === c || !o.lane) continue; if (o.lane === B && !o.turning) free = Math.min(free, o.s - o.len / 2 + (o.v > 3 ? o.v * 1.5 : 0)); else if (o.move && o.move.to === B && (o.turning || o.hold === m.K)) due += o.len + 2.2; }
    if ((you.x - B.p.X[0]) ** 2 + (you.z - B.p.Z[0]) ** 2 < 16) return false;
    return free - due > c.len + 2.4;
  }
  // it stands where I have to pass and is waiting for me: it backs off a little, or neither of us ever moves
  const giveWay = (o) => { if (o.lane && !o.turning && !o.hold && o.v < .3 && !(o.back > 0)) o.back = 3; };
  function enter(c, d) {
    const m = c.move, K = m.K; c.red = false;
    if (K.sig) { const s = light(K, c.lane.arm.group); if (s === 2 || (s === 1 && d > c.v * c.v / 9)) { c.red = true; return false; } }
    for (let i = 0; i < K.inside.length; i++) { const o = K.inside[i]; if (o !== c && o.move) { const om = o.hold === K ? o.move : o.last; if (om && clash(m, om, c, o)) return false; } }
    if (!room(c, m)) return false; if (inTheWay(c, m)) { if (c.stuck > 5) giveWay(inTheWay.who); return false; } K.inside.push(c); c.hold = K; return true;
  }
  // round a wreck or an empty car: into the lane beside it, if that is free
  function sidestep(c, b) {
    if (!c.turning) for (const l of c.lane.set) { if (Math.abs(l.i - c.lane.i) !== 1 || !l.live) continue; const s = Math.min(l.L - 1, c.s * l.L / c.lane.L); at(l.p, s, O); const x = O.x, z = O.z, dx = O.dx, dz = O.dz; let ok = true;
      for (let i = -1; i < cars.length && ok; i++) { const o = i < 0 ? you : cars[i]; if (o === c || o.slot) continue; const f = (o.x - x) * dx + (o.z - z) * dz, r = Math.abs(-(o.x - x) * dz + (o.z - z) * dx); if ((r < 2.4 || (o.lane === l && o.side)) && f > -12 - Math.max(0, (o.v || 0) - c.v) * 1.6 && f < 20) ok = false; }      // a lane somebody is already moving into is taken too
      if (!ok) continue; if (c.hold) { leave(c.hold, c); c.hold = null; } c.side = c.lane.off - l.off; c.lane = l; c.s = s; choose(c); return; }
    // no lane to spare: swing past it if the road is wide enough and nobody is coming
    let D = -1, bd = 25, right = 0, dh = 0; for (let d = 0; d < 32; d++) { pathAt(c, d); const q = (O.x - b.x) ** 2 + (O.z - b.z) ** 2; if (q < bd) { bd = q; D = d; right = -(b.x - O.x) * O.dz + (b.z - O.z) * O.dx; dh = b.h - Math.atan2(O.dx, O.dz); } } if (D < 0) return;
    const sn = Math.abs(Math.sin(dh)), cs = Math.abs(Math.cos(dh)), wide = sn * b.len / 2 + cs * b.wid / 2 + c.wid / 2 + .45, long = sn * b.wid / 2 + cs * b.len / 2 + c.len / 2;
    for (const k of right > 0 ? [right - wide, right + wide] : [right + wide, right - wide]) { const lead = D - long - .2, rate = Math.max(.2, Math.abs(k) / Math.max(.1, lead)); if (Math.abs(k) > 4.2 || rate > .55) continue; let ok = true;
      for (let d = Math.max(0, lead - 4); d < D + long + 4 && ok; d += 2) { pathAt(c, d); const x = O.x - O.dz * k, z = O.z + O.dx * k; for (const e of [-1.1, 1.1]) if (!asphalt(x - O.dz * e, z + O.dx * e)) ok = false;
        for (let i = 0; i < cars.length && ok; i++) { const o = cars[i]; if (o === c || o === b) continue; const reach = o.moving && Math.cos(o.h - c.h) < 0 ? 5 + o.v * 3.5 : 3.4; if ((o.x - x) ** 2 + (o.z - z) ** 2 < reach * reach && (reach > 3.4 || Math.abs(-(o.x - x) * O.dz + (o.z - z) * O.dx) < 2.2)) ok = false; } }
      if (ok) { c.dodge = k; c.rate = rate; c.past = D + long - c.len * .2; return; } }
  }
  // too close to swing out: reverse a little first, if there is room behind
  function backUp(c, dt) {
    const step = Math.min(1.6 * dt, c.s - .05); if (step <= 0 || c.side || c.dodge) return false; const s = Math.sin(c.h), k = Math.cos(c.h), bx = c.x - s * (c.len / 2 + 1.2), bz = c.z - k * (c.len / 2 + 1.2);
    for (let i = -1; i < cars.length; i++) { const o = i < 0 ? you : cars[i]; if (o === c || (o.x - bx) ** 2 + (o.z - bz) ** 2 > 30) continue; const f = Math.sin(o.h), g = Math.cos(o.h), q = o.len / 2 - 1; for (let e = -1; e <= 1; e++) if ((o.x + f * q * e - bx) ** 2 + (o.z + g * q * e - bz) ** 2 < 4.6) return false; }
    for (const w of walkers) if ((w.x - bx) ** 2 + (w.z - bz) ** 2 < 3) return false;
    c.s -= step; c.back -= step; c.v = 0; c.stuck += dt; put(c, dt); return c.back > 0;
  }
  // off the edge of the square: straight on, and once nobody sees it (or 60 m on) it turns up somewhere else
  function driveOut(c, dt) {
    const l = c.lane, gap = clear(c, Math.min(52, c.len / 2 + 5 + c.v * c.v / 6.5)); let want = l.speed * c.want / 11; if (gap < 99) want = Math.min(want, Math.sqrt(2 * 3.2 * Math.max(0, gap - 1.6))); if (c.hit > 0) want = 0;
    steerSpeed(c, want, dt); c.s += Math.min(c.v * dt, gap < 99 ? Math.max(0, gap - .4) : 1e9); if (c.was && c.s > c.len / 2 + 1) { leave(c.was, c); c.was = null; } put(c, dt); c.stuck = c.v < .3 ? c.stuck + dt : 0;
    if (c.s > l.L && (c.s > l.L + 60 || !inView(c.x, c.z)) && !respawn(c, lastX, lastZ)) { release(c); c.lost = true; c.x = c.z = 1e5; }
  }
  function drive(c, dt) {
    if (!c.move) { choose(c); if (!c.move) { if (c.lane.exit) driveOut(c, dt); else { c.v = 0; c.stuck = 99; } return; } }
    const la = c.lane, m = c.move, K = m.K, panic = c.panic > 0; let want = la.speed * c.want / 11 * (panic ? 1.6 : 1) * (c.flat ? .5 : 1), hard = 1e9; c.red = false;
    if (c.turning) want = Math.min(want, m.v, m.to.speed);
    else { const rem = la.L - c.s; want = Math.min(want, Math.sqrt(m.v * m.v + 2 * T.comfort * Math.max(0, rem)));
      if (K.turns && !c.hold) { let d = rem - la.arm.back - c.len / 2; if (d < -1) d = rem - .3; if (d < c.v * c.v / (2 * T.comfort) + 5 && enter(c, Math.max(0, d))) { /* ours */ } else { want = Math.min(want, Math.sqrt(2 * T.comfort * Math.max(0, d - .15))); hard = Math.max(0, d); } } }
    let gap = clear(c, Math.min(52, c.len / 2 + 5 + c.v * c.v / 6.5));
    // whoever left my lane just ahead of me to go another way is still in front until their tail is past the fork
    for (const o of cars) if (o !== c && o.turning && o.lane === la && o.move !== m && o.s < o.len + 3) { const d = o.s - (c.turning ? c.s : c.s - la.L); if (d > 0) gap = Math.min(gap, d - (c.len + o.len) / 2); }
    if (gap < 99) { want = Math.min(want, Math.sqrt(2 * 3.2 * Math.max(0, gap - 1.6))); hard = Math.min(hard, Math.max(0, gap - .4)); const b = clear.what; if (b && !c.side && !c.dodge && (gap > 4 ? frame % 5 === 0 : c.stuck > 2 && frame % 40 === 0) && (b.wreck || b.left || (b === you && !(you.going > .5)))) { sidestep(c, b); if (!c.dodge && !c.side && c.stuck > 3) c.back = 6; } }
    if (c.back > 0) { if (backUp(c, dt)) return; c.back = 0; }
    if ((c.hold || c.was) && c.stuck > 2 && gap < 1.6 && clear.what) giveWay(clear.what);
    if (c.hit > 0) want = 0; if (c.dodge) want = Math.min(want, 5.5);
    steerSpeed(c, want, dt); const step = Math.min(c.v * dt, hard); if (step < c.v * dt * .5) c.v = Math.min(c.v, 1); c.s += step;
    if (c.side || c.dodge) { const k = swing(c, step); if (!beside(c, k)) c.side = k; if (c.dodge && (c.past -= step) <= 0) c.dodge = 0; c.settle = .8; } else if (c.settle > 0) c.settle -= dt;
    if (!c.turning && c.s >= c.lane.L) { if (c.move.K.turns && !c.hold) c.s = c.lane.L; else { c.s -= c.lane.L; c.turning = true; } }
    if (c.turning && c.s >= c.move.L) { c.s -= c.move.L; if (c.was) leave(c.was, c); c.was = c.hold; c.hold = null; c.last = c.move; c.lane = c.move.to; c.turning = false; choose(c); }
    if (c.was && !c.turning && c.s > c.len / 2 + 1) { leave(c.was, c); c.was = null; }
    put(c, dt); c.stuck = c.v < .3 && !c.red ? c.stuck + dt : 0;
  }
  /** drop a car on a street near the player: never in view, unless you have only just arrived */
  let starts = [], fresh = false, vx = 0, vz = 0;
  function respawn(c, px, pz) {
    if (!net || !starts.length) return false;
    const min = fresh ? 16 : T.spawnMin, speed = Math.hypot(vx, vz);
    for (let q = 0; q < (fresh ? 60 : 9); q++) {
      const S = starts[Math.random() * starts.length | 0], d = Math.hypot(S.x - px, S.z - pz); if (d < min || d > T.spawnMax || (fresh && d > 60 && q < 30)) continue;
      if (!fresh && inView(S.x, S.z) && (q < 6 || d < 140)) continue; if (speed > 9 && q < 6 && (S.x - px) * vx + (S.z - pz) * vz < 0) continue;      // when you are fast they are needed ahead
      let ok = (you.x - S.x) ** 2 + (you.z - S.z) ** 2 > 120; for (let i = 0; i < cars.length && ok; i++) { const o = cars[i]; if (o !== c && o.moving && (o.x - S.x) ** 2 + (o.z - S.z) ** 2 < 150) ok = false; else if (o !== c && !o.moving && (o.x - S.x) ** 2 + (o.z - S.z) ** 2 < 9) ok = false; } if (!ok) continue;
      kit.release(c); c.lane = S.l; c.s = S.s; c.turning = false; c.last = null; choose(c); Object.assign(c, { moving: true, v: 5, stuck: 0, wait: 0, panic: 0, hit: 0, left: false, lost: false, settle: 0, side: 0, dodge: 0, back: 0, pose: null, lift: 0 }); dress(c); put(c); return true;
    }
    return false;
  }
  const dress = (c) => { if (c.town === net.id) return; c.town = net.id; if (!c.guest) c.was_ ||= [c.type, c.color]; const M = MIX[net.id], t = M[(c.no = c.no ?? cars.indexOf(c)) % M.length]; kit.setType(c, t, coat(net.id, t, (c.no * 5 + 2))); }, coat = (id, t, n) => { const L = PAINTS[id] || paint; return TOWN[id]?.[t] || livery[t] || L[n % L.length]; };

  /* ================================================================ cars at the kerb */
  function slotsOf(e) {
    if (e.slots) return e.slots; const out = e.slots = [], id = net.id; if (e.L < 24) return out;
    for (const side of [1, -1]) { if (!(side > 0 ? e.pr : e.pl)) continue; const p = polyline(shifted(e.P, side * (e.w / 2 - 1.28), e.ta, e.tb)), pad = (K) => (K.gate ? T.zebra + 4.5 : 3.5);
      for (let s = pad(e.ka), i = 0; s < p.L - pad(e.kb); s += 6.1 + hash(e.id, i) * .9, i++) { if (hash(e.id * 3 + side, i + .5) > FULL[id] * (mobile ? .8 : 1)) continue; at(p, s, O); const { x, z, dx, dz } = O;
        if (!asphalt(x, z) || !asphalt(x + dx * 2.4, z + dz * 2.4) || !asphalt(x - dx * 2.4, z - dz * 2.4) || city.resolveCircle(x, z, 1.4).hit || onOther(e, x, z)) continue;
        const r = hash(i + 7, e.id), K = KERB[id], type = K[Math.floor(r * K.length)], flip = side * driveSide(id) < 0 && !e.one; out.push({ x, z, h: Math.atan2(dx, dz) + (flip ? Math.PI : 0) + (hash(i, e.id) - .5) * .03 + (type === 'moto' || type === 'bicycle' || type === 'scooter' ? .75 : 0), type, color: coat(id, type, Math.floor(hash(e.id, i * 3) * 997)), car: null, gone: false }); } }
    return out;
  }
  function onOther(e, x, z) { const l = net.C.segs.get(key(x, z, 30)); if (!l) return false; for (const s of l) { if (s.r.w <= 5 || OFF.test(s.r.kind)) continue; const t = Math.max(0, Math.min(s.L, (x - s.ax) * s.dx + (z - s.az) * s.dz)), d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t); if (d < s.r.w / 2 - 1.6) return true; } return false; }
  const still = [], spare = [], wanted = [], CAP = mobile ? T.parkedPhone : T.parked, REACH = mobile ? T.parkedRPhone : T.parkedR;
  const drop = (c) => { if (c.slot) c.slot.car = null; c.slot = null; if (spare.length < 60) spare.push(c); };
  function kerbs(px, pz) {
    wanted.length = 0; const seen = new Set();
    around(net.near, px, pz, REACH + 20, (e) => { if (seen.has(e)) return; seen.add(e); for (const s of slotsOf(e)) { s.d = Math.hypot(s.x - px, s.z - pz); if (s.d < REACH && !s.gone) wanted.push(s); } });
    for (const s of net.gone) if (Math.hypot(s.x - px, s.z - pz) > 260) { s.gone = false; net.gone.delete(s); }
    wanted.sort((a, b) => a.d - b.d); if (wanted.length > CAP) wanted.length = CAP; const keep = new Set(wanted);
    for (let i = still.length - 1; i >= 0; i--) if (!keep.has(still[i].slot)) { drop(still[i]); still[i] = still[still.length - 1]; still.pop(); }
    for (const s of wanted) if (!s.car && (s.x - you.x) ** 2 + (s.z - you.z) ** 2 > 36 && !cars.some((o) => (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 25)) { const c = spare.pop() || makeCar(s.type, s.color); kit.setType(c, s.type, s.color); Object.assign(c, { x: s.x, z: s.z, h: s.h, v: 0, moving: false, left: false, extra: false, wreck: false, hp: undefined, pose: null, lift: 0, hit: 0, lod: 1, slot: s }); s.car = c; still.push(c); }
  }
  // the ones close to you are real cars: solid, for the taking, and they burn. The rest are only drawn.
  function wake(px, pz) {
    for (let i = still.length - 1; i >= 0; i--) { const c = still[i]; if ((c.x - px) ** 2 + (c.z - pz) ** 2 < T.real ** 2) { still[i] = still[still.length - 1]; still.pop(); cars.push(c); } }
    for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (!c.slot) continue; const s = c.slot; if (c.left || c.wreck || c.moving || c.hp !== undefined) { s.gone = true; s.car = null; c.slot = null; c.extra = true; c.left = true; net.gone.add(s); } else if ((c.x - px) ** 2 + (c.z - pz) ** 2 > (T.real + 14) ** 2) { cars.splice(i, 1); still.push(c); } }
  }

  /* ================================================================ pavements, in the shape life.js walks on */
  const free = (x, z, r) => !city.resolveCircle(x, z, r).hit && !city.isWater(x, z);
  function clearWay(ax, az, bx, bz, road) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / .6)); for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (!free(x, z, .3) || (!road && asphalt(x, z))) return false; } return true; }
  const spot = (x, z) => net.spots.push({ x, z, links: [] }) - 1;
  function link(a, b, pts, cross, arm = null) { const id = net.links.push({ a, b, pts, cross, arm, places: [] }) - 1; net.spots[a].links.push(id); net.spots[b].links.push(id); if (!cross) for (let i = 0; i + 1 < pts.length; i++) net.links[id].places.push({ x: (pts[i].x + pts[i + 1].x) / 2, z: (pts[i].z + pts[i + 1].z) / 2, link: id, i }); return id; }
  function pave(e) {
    e.walk = []; if (/motor|trunk|link/.test(e.kind) || e.L < 12) return; const [A, B] = [e.ka.arms.find((a) => a.e === e && a.q === 0), e.kb.arms.find((a) => a.e === e && a.q === 1)], s0 = Math.min(e.ta + (e.ka.gate ? 3.2 : 0), e.L * .4), s1 = Math.min(e.tb + (e.kb.gate ? 3.2 : 0), e.L * .4);
    for (const side of [1, -1]) { const p = polyline(shifted(e.P, side * e.w / 2, s0, s1)), n = Math.max(2, Math.round(p.L / 3)); let run = [];
      const flush = (end) => { if (run.length > 2) { const a = spot(run[0].x, run[0].z), b = spot(run[run.length - 1].x, run[run.length - 1].z); e.walk.push(link(a, b, run, false)); if (run[0].i === 0) A[side > 0 ? 'right' : 'left'] = a; if (end) B[side > 0 ? 'left' : 'right'] = b; } run = []; };
      for (let i = 0; i <= n; i++) { at(p, p.L * i / n, O); const { x, z, dx, dz } = O; let q = null; for (const o of [2.3, 1.7, 3.1, 1.2, 4]) { const X = x - dz * side * o, Z = z + dx * side * o; if (!asphalt(X, Z) && free(X, Z, .42)) { q = { x: X, z: Z, i }; break; } }
        const last = run[run.length - 1]; if (!q) { flush(false); continue; } if (last && !clearWay(last.x, last.z, q.x, q.z, false)) flush(false); run.push(q); } flush(true); }
    for (const K of [e.ka, e.kb]) if (!K.paved && K.arms.every((a) => a.e.walk)) { K.paved = true; const n = K.arms.length;
      K.arms.forEach((a, i) => { if (K.gate && a.left >= 0 && a.right >= 0 && a.e.w < 27) { const p = net.spots[a.left], q = net.spots[a.right]; if (Math.hypot(p.x - q.x, p.z - q.z) < a.e.w + 12 && clearWay(p.x, p.z, q.x, q.z, true)) link(a.left, a.right, [{ x: p.x, z: p.z }, { x: q.x, z: q.z }], true, a); }
        const b = K.arms[(i + 1) % n]; if (n > 1 && a.left >= 0 && b.right >= 0 && a.left !== b.right) { const p = net.spots[a.left], q = net.spots[b.right]; for (const k of [0, 2, 4, -1.5]) { let mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2; const l = Math.hypot(mx - K.x, mz - K.z) || 1; mx += (mx - K.x) / l * k; mz += (mz - K.z) / l * k; if (clearWay(p.x, p.z, mx, mz, false) && clearWay(mx, mz, q.x, q.z, false)) { link(a.left, b.right, [{ x: p.x, z: p.z }, { x: mx, z: mz }, { x: q.x, z: q.z }], false); break; } } } }); }
  }
  const todo = [];
  function pavements(px, pz) {
    todo.length = 0; around(net.near, px, pz, T.places + 40, (e) => { if (!e.walk && !todo.includes(e)) todo.push(e); }); gather(px, pz);
  }
  let crowd = 0;
  function gather(px, pz) {
    const L = net.places; L.length = 0; const seen = new Set();
    around(net.near, px, pz, T.places, (e) => { if (!e.walk) return; for (const id of e.walk) if (!seen.has(id)) { seen.add(id); for (const P of net.links[id].places) if ((P.x - px) ** 2 + (P.z - pz) ** 2 < T.places ** 2) L.push(P); } });
    // more people where the buildings are taller
    let mass = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const l = net.C.grid.get(key(px + a * 24, pz + b * 24, 24)); if (l) for (const o of l) mass += Math.min(150, o.h); }
    crowd = Math.round(walkers.length * CROWD[net.id] * Math.min(1, .5 + mass / 5000));
  }

  /* ================================================================ signal poles */
  const MAX = mobile ? 70 : 160, poleGeo = (() => { const P = [], N = [], I = [], add = (g) => { const k = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (const i of g.index.array) I.push(i + k); }, box = (w, h, d, x, y, z) => add(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
    // faces +z; the arm reaches towards +x, over the road
    add(new THREE.CylinderGeometry(.08, .12, 5.9, 8).translate(0, 2.95, 0)); add(new THREE.CylinderGeometry(.2, .24, .5, 8).translate(0, .25, 0)); add(new THREE.CylinderGeometry(.05, .07, 4.6, 6).rotateZ(Math.PI / 2).translate(2.3, 5.75, 0));
    for (const [x, y] of [[4.3, 5.3], [0, 3.1]]) { box(.36, 1.08, .26, x, y, .2); box(.56, 1.28, .03, x, y, .1); for (const k of [-1, 0, 1]) box(.27, .03, .2, x, y + k * .33 + .145, .42); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; })();
  const inst = (geo, mat, n, name) => { const m = new THREE.InstancedMesh(geo, mat, n); m.name = name; m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); return m; };
  const poles = inst(poleGeo, new THREE.MeshStandardMaterial({ color: '#2a2c26', roughness: .6, metalness: .3 }), MAX, 'metro signal'); poles.castShadow = !mobile; poles.receiveShadow = true;
  const dull = inst(new THREE.CircleGeometry(.115, 12), new THREE.MeshBasicMaterial({ color: '#0b0c0b' }), MAX * 6, 'metro signal glass'), lit = inst(new THREE.CircleGeometry(.125, 12), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), MAX * 2, 'metro signal light');
  const HUE = ['#35ffa0', '#ffb52e', '#ff3a26'].map((c) => new THREE.Color(c)), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), shown = [];
  for (let i = 0; i < MAX * 2; i++) lit.setColorAt(i, HUE[2]);
  function stand(a) {      // where this street's pole goes: the kerb on the driver's right, just before the junction
    const e = a.e, enters = e.lanes.some((l) => l.arm === a); if (!enters) return null; const P = a.q ? [...e.P].reverse() : e.P, t = a.q ? e.tb : e.ta;
    for (const s of [t + .6, t + 1.8, t + 5.6, t + 7.5]) for (const o of [.7, 1.2, 1.8]) { if (s > e.L * .6) break; const p = polyline(shifted(P, -e.w / 2 - o, Math.min(s, e.L - 1), .1)); const x = p.X[0], z = p.Z[0]; if (!asphalt(x, z) && free(x, z, .3)) return { x, z, h: Math.atan2(p.U[0], p.V[0]), K: a.K, g: a.group, was: -1 }; }
    return null;
  }
  const lampAt = (S, x, y, z) => { const s = Math.sin(S.h), c = Math.cos(S.h); return v3.set(S.x + c * x + s * z, y, S.z - s * x + c * z); };
  function signals(px, pz) {
    shown.length = 0; const R = mobile ? T.polesPhone : T.poles; for (const K of net.junctions) { if (!K.sig || Math.abs(K.x - px) > R || Math.abs(K.z - pz) > R) continue; K.poles ||= K.arms.map(stand).filter(Boolean); for (const S of K.poles) if (shown.length < MAX) { S.was = -1; shown.push(S); } }
    shown.forEach((S, i) => { q4.setFromAxisAngle(UP, S.h); poles.setMatrixAt(i, m4.compose(v3.set(S.x, 0, S.z), q4, one)); let k = i * 6; for (const [x, y] of [[4.3, 5.3], [0, 3.1]]) for (const j of [1, 0, -1]) dull.setMatrixAt(k++, m4.compose(lampAt(S, x, y + j * .33, .335), q4, one)); });
    poles.count = shown.length; dull.count = shown.length * 6; lit.count = shown.length * 2; for (const m of [poles, dull, lit]) { m.visible = shown.length > 0; m.instanceMatrix.needsUpdate = true; } glow();
  }
  function glow() {
    let any = false; for (let i = 0; i < shown.length; i++) { const S = shown[i], s = light(S.K, S.g); if (s === S.was) continue; S.was = s; any = true; q4.setFromAxisAngle(UP, S.h); let k = i * 2; for (let j = 0; j < 2; j++) { lit.setColorAt(k, HUE[s]); lit.setMatrixAt(k++, m4.compose(lampAt(S, j ? 0 : 4.3, (j ? 3.1 : 5.3) + (s - 1) * .33, .345), q4, one)); } }
    if (any) { lit.instanceMatrix.needsUpdate = true; lit.instanceColor.needsUpdate = true; }
  }

  /* ================================================================ routes for cars on an errand */
  function nearestStreet(x, z) { let best = null, bd = 1e9; const N = netAt(x, z); if (!N) return null; for (const R of [60, 200, 500]) { around(N.near, x, z, R, (e) => { if (/motor/.test(e.kind) || !e.lanes.length) return; let s = 0; for (let i = 1; i < e.P.length; i++) { const [ax, az] = e.P[i - 1], [bx, bz] = e.P[i], L = Math.hypot(bx - ax, bz - az), t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (L * L))), qx = ax + (bx - ax) * t, qz = az + (bz - az) * t, d = (qx - x) ** 2 + (qz - z) ** 2; if (d < bd) { bd = d; best = { e, i, x: qx, z: qz, s: s + L * t }; } s += L; } }); if (best) break; } return best; }
  const netAt = (x, z) => { const C = metro.siteAt(x, z); return C ? nets[C.id]?.edges ? nets[C.id] : null : null; };
  const offsetOn = (e, dir) => (dir > 0 ? e.f[0] ?? 0 : e.r.length ? e.r[0] : -(e.f[0] ?? 0));
  function route(x0, z0, x1, z1) {
    const S = nearestStreet(x0, z0), E = nearestStreet(x1, z1); if (!S || !E || S.e.C !== E.e.C) return null; const pt = (p, e, d) => ({ x: p[0], z: p[1], off: offsetOn(e, d) });
    if (S.e === E.e) { const d = E.s >= S.s ? 1 : -1, out = [pt([S.x, S.z], S.e, d)]; for (let i = d > 0 ? S.i : S.i - 1; d > 0 ? i < E.i : i >= E.i; i += d) out.push(pt(S.e.P[i], S.e, d)); out.push(pt([E.x, E.z], E.e, d)); return out; }
    const G = new Map(), from = new Map(), open = [], goal = new Map(), h = (K) => Math.hypot(K.x - x1, K.z - z1) * .9, push = (K, g, prev) => { if (g < (G.get(K) ?? 1e12)) { G.set(K, g); from.set(K, prev); open.push([g + h(K), K, g]); } };
    push(S.e.ka, S.s, null); push(S.e.kb, S.e.L - S.s, null); goal.set(E.e.ka, E.s); goal.set(E.e.kb, E.e.L - E.s); let end = null, best = 1e12;
    for (let guard = 0; open.length && guard < 3000; guard++) { let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i; const [f, K, g] = open[k]; open[k] = open[open.length - 1]; open.pop(); if (f >= best) break; if (g > G.get(K)) continue; if (goal.has(K) && g + goal.get(K) < best) { best = g + goal.get(K); end = K; } for (const [J, e] of K.nb) if (e.lanes.length) push(J, g + e.L * (e.one && e.ka !== K ? 1.5 : 1), [K, e]); }
    if (!end) return null; const out = [], tail = []; { const d = end === E.e.ka ? 1 : -1; tail.push(pt([E.x, E.z], E.e, d)); for (let i = d > 0 ? E.i - 1 : E.i; d > 0 ? i >= 0 : i < E.e.P.length; i -= d) tail.push(pt(E.e.P[i], E.e, d)); }
    let K = end; for (;;) { const p = from.get(K); if (!p) break; const [J, e] = p, d = e.ka === J && e.kb === K ? 1 : -1, P = d > 0 ? [...e.P].reverse() : e.P; for (const q of P) tail.push(pt(q, e, d)); K = J; }
    { const d = K === S.e.kb ? 1 : -1; for (let i = d > 0 ? S.e.P.length - 1 : 0; d > 0 ? i >= S.i : i < S.i; i -= d) tail.push(pt(S.e.P[i], S.e, d)); tail.push(pt([S.x, S.z], S.e, d)); }
    tail.reverse(); for (const p of tail) { const q = out[out.length - 1]; if (!q || Math.hypot(p.x - q.x, p.z - q.z) > .6) out.push(p); } return out;
  }
  /** the nearest bit of open lane for a car that has to appear about here, not right beside you */
  function snap(x, z, px, pz) { let best = null, bd = 1e12; const N = netAt(x, z); if (!N) return null; around(N.starts, x, z, 160, (S) => { const d = (S.x - x) ** 2 + (S.z - z) ** 2; if (d < bd && (S.x - px) ** 2 + (S.z - pz) ** 2 > 45 * 45 && !cars.some((o) => (o.x - S.x) ** 2 + (o.z - S.z) ** 2 < 49)) { bd = d; best = S; } }); if (best) at(best.l.p, best.s, O); return best && { x: O.x, z: O.z, h: Math.atan2(O.dx, O.dz) }; }

  /* ================================================================ once a frame */
  let net = null, ox = 1e9, oz = 1e9, lx = 1e9, lz = 1e9, sx = 1e9, sz = 1e9, frame = 0, lastX = 0, lastZ = 0; const guests = [];
  function leaveTown() {      // back over the water: the borrowed cars go, the first city's own return to its streets
    for (const c of guests) { const i = cars.indexOf(c); if (i >= 0 && c.guest) { kit.release(c); cars.splice(i, 1); } } guests.length = 0;
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].slot) { drop(cars[i]); cars.splice(i, 1); }
    for (const c of still) drop(c); still.length = 0; shown.length = 0; for (const m of [poles, dull, lit]) { m.count = 0; m.visible = false; }
    for (const c of cars) if (c.lane) { kit.release(c); c.town = null; c.lost = true; c.x = c.z = 1e5; } for (const c of cars) if (c.last || c.lane || c.move) { c.last = c.lane = c.move = c.was = c.hold = null; }      // a car that remembers its last street keeps that whole city in memory
  }
  const gap = (C, x, z) => Math.hypot(Math.max(C.x0 - x, 0, x - C.x1), Math.max(C.z0 - z, 0, z - C.z1));
  function update(dt, px, pz) {
    clock += dt; frame++; fresh = false; lastX = px; lastZ = pz;
    if (mobile && frame % 60 === 0) for (const id in nets) if (nets[id] !== net && !nets[id].wait && gap(nets[id].C, px, pz) > 700) delete nets[id];      // phones keep the traffic of one city
    for (const id in metro.cities) if (metro.cities[id].ready && !nets[id] && (!mobile || gap(metro.cities[id], px, pz) < 500)) { nets[id] = { wait: true }; build(metro.cities[id]).then((n) => { nets[id] = n; if (!net || gap(n.C, lastX, lastZ) < 600) kit.prepare?.(kindsOf(id)); }, (e) => console.error('metro life', id, e)); }
    for (const id in nets) if (nets[id].C?.gone && nets[id] !== net) delete nets[id];
    let N = null; if (pz > 560) for (const id in nets) { const C = nets[id].edges && nets[id].C; if (C && px > C.x0 - 110 && px < C.x1 + 110 && pz > C.z0 - 110 && pz < C.z1 + 110 && (!N || metro.siteAt(px, pz) === C)) N = nets[id]; }
    const jump = Math.hypot(px - lx, pz - lz) > 70; if (dt > 0) { const k = Math.min(1, dt * 3); if (jump) vx = vz = 0; else { vx += ((px - lx) / dt - vx) * k; vz += ((pz - lz) / dt - vz) * k; } } lx = px; lz = pz;
    const moved = N !== net; if (moved) { if (net) leaveTown(); net = N; if (N) kit.prepare?.(kindsOf(N.id)); ox = sx = 1e9; for (const c of cars) c.town = c.town || null; }
    if (!net) return false;
    fresh = jump || moved;
    if (fresh || Math.hypot(px - ox, pz - oz) > 10) { ox = px; oz = pz; starts.length = 0; around(net.starts, px, pz, T.spawnMax, (S) => { const d = (S.x - px) ** 2 + (S.z - pz) ** 2; if (d < T.spawnMax ** 2) starts.push(S); }); kerbs(px, pz); pavements(px, pz); wake(px, pz); }
    if (fresh || Math.hypot(px - sx, pz - sz) > 40) { sx = px; sz = pz; signals(px, pz); } else glow();
    if (todo.length) { const t = performance.now(), lim = fresh ? 400 : 1.5; let any = false; while (todo.length && performance.now() - t < lim) { pave(todo.shift()); any = true; } if (any && (fresh || !todo.length || frame % 30 === 0)) gather(px, pz); }
    if (frame % 6 === 0) wake(px, pz);
    for (let i = guests.length - 1; i >= 0; i--) if (!guests[i].guest || !cars.includes(guests[i])) guests.splice(i, 1);
    const G = mobile ? T.guestsPhone : T.guests; for (let k = 0; guests.length < G && k < (fresh ? G : 1); k++) { const c = makeCar('sedan', '#888888'); c.want = 9.5 + (guests.length * 37 % 10) * .4; c.guest = true; c.no = guests.length + 30; if (!respawn(c, px, pz)) break; guests.push(c); cars.push(c); }
    if (fresh) for (const c of cars) if (!c.slot && !c.guest && !c.spawned && !c.extra && (c.moving || c.lane) && Math.hypot(c.x - px, c.z - pz) > T.spawnMax) respawn(c, px, pz);
    return true;
  }
  return { update, respawn, drive, pathAt, release, route, snap, light, redFor, still, nets, T, get net() { return net; }, get fresh() { return fresh; }, get crowd() { return crowd; }, get shown() { return shown; }, siteAt: metro.siteAt };
}
