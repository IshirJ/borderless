// AIRPORT PLAN - from the map outlines of one airport (assets/airports/<id>.json) to everything the traffic needs: which runway end is which, one joined
// net of taxiways and runways, stands where a plane can stand without blocking a lane, and a route to and from each. No three.js: tools/air-sim.mjs runs it.
export const SIZES = {      // span and length in metres; r: the wheels' clearance to something parked
  jet: { span: 34, len: 38, taxi: 20, accel: 2.6, lift: 68, land: 66 },
  light: { span: 11, len: 9, taxi: 9, accel: 2.4, lift: 32, land: 30 },
};
export const hashOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const rand = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pts = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
/** how far a point lies from the piece a-b */
export function segD(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz; const t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
function cross(a, b, c, d) { const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; }
export const segSeg = (a, b, c, d) => (cross(a, b, c, d) ? 0 : Math.min(segD(a[0], a[1], c, d), segD(b[0], b[1], c, d), segD(c[0], c[1], a, b), segD(d[0], d[1], a, b)));
export function within(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
export const areaOf = (P) => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return a / 2; };
export const middle = (P) => P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]);
const edgeD = (P, x, z) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) d = Math.min(d, segD(x, z, P[j], P[i])); return d; };
const bearing = (dx, dz) => (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;

/** the two numbers painted on a runway: at end a (read by somebody landing towards b) and at end b */
function numbers(a, b, ref) {
  const parts = String(ref).split(/[\/-]/).map((s) => s.trim()).filter((s) => /^\d{1,2}[LRC]?$/.test(s)), of = (B) => { const near = (s) => { const d = Math.abs((parseInt(s, 10) * 10 - B + 540) % 360 - 180); return d; }; if (parts.length === 2) return near(parts[0]) < near(parts[1]) ? parts[0] : parts[1]; return String(((Math.round(B / 10) + 35) % 36) + 1); };
  const B = bearing(b[0] - a[0], b[1] - a[1]); return [of(B).padStart(2, '0'), of((B + 180) % 360).padStart(2, '0')];
}

class Net {
  constructor() { this.x = []; this.z = []; this.adj = []; this.blocked = new Map(); this.keys = new Map(); }
  node(x, z, join = 1.6) { const k = (a, b) => a * 65536 + b, i = Math.round(x / 2), j = Math.round(z / 2); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of this.keys.get(k(i + a, j + b)) || []) if (Math.hypot(this.x[n] - x, this.z[n] - z) <= join) return n;
    const n = this.x.push(x) - 1; this.z.push(z); this.adj.push([]); let l = this.keys.get(k(i, j)); if (!l) this.keys.set(k(i, j), l = []); l.push(n); return n; }
  link(a, b, cost = 1, ref = '') { if (a === b || this.adj[a].some((e) => e.to === b)) return; const L = Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]), id = this.edges = (this.edges || 0) + 1; this.adj[a].push({ to: b, L: L * cost, id, ref }); this.adj[b].push({ to: a, L: L * cost, id, ref }); }
  at(n) { return [this.x[n], this.z[n]]; }
  /** shortest way from node a to node b that no stand stands in */
  route(a, b) {
    const n = this.x.length, D = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), heap = [[0, a]]; D[a] = 0;
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
    while (heap.length) { const [d, u] = pop(); if (u === b) break; if (d > D[u]) continue; for (const e of this.adj[u]) { if (this.blocked.get(e.id)) continue; const v = d + e.L; if (v < D[e.to]) { D[e.to] = v; from[e.to] = u; push([v, e.to]); } } }
    if (D[b] === Infinity) return null; const out = []; for (let u = b; u >= 0; u = from[u]) out.push(this.at(u)); return out.reverse();
  }
  parts() { const seen = new Int32Array(this.x.length).fill(-1), groups = []; for (let i = 0; i < this.x.length; i++) { if (seen[i] >= 0) continue; const g = [i]; seen[i] = groups.length; for (let k = 0; k < g.length; k++) for (const e of this.adj[g[k]]) if (seen[e.to] < 0) { seen[e.to] = groups.length; g.push(e.to); } groups.push(g); } return groups; }
}

export function plan(A, id) {
  const R = rand(hashOf(id));
  const terminals = A.terminals.map((t) => ({ P: pts(t.p), h: t.h })).filter((t) => t.P.length > 2), hangars = A.hangars.map((t) => ({ P: pts(t.p), h: t.h })).filter((t) => t.P.length > 2), aprons = A.aprons.map(pts);
  const runways = A.runways.map((r) => { const P = pts(r.p), a = P[0], b = P.at(-1), len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, len, w: Math.max(18, Math.min(60, r.w)), ux: (b[0] - a[0]) / len, uz: (b[1] - a[1]) / len, no: numbers(a, b, r.ref) }; }).filter((r) => r.len > 300).sort((p, q) => q.len - p.len);
  if (!runways.length) return null;
  const kind = runways[0].len < 1550 || (!terminals.length && A.stands.length < 4) ? 'light' : 'jet', Z = SIZES[kind];
  /* ---------- one net of lanes ---------- */
  const net = new Net(), taxi = A.taxi.map((t) => ({ P: pts(t.p), ref: t.ref }));
  // a strip with no lanes on the map (a grass field) gets one beside it
  if (!taxi.length) { const r = runways[0], at = (f, o) => [r.a[0] + r.ux * r.len * f - r.uz * o, r.a[1] + r.uz * r.len * f + r.ux * o]; taxi.push({ P: [at(.3, 0), at(.34, 45), at(.42, 45), at(.5, 45), at(.58, 45), at(.66, 45), at(.7, 0)], ref: 'A' }); }
  for (const t of taxi) { let was = net.node(...t.P[0]); for (let i = 1; i < t.P.length; i++) { const p = t.P[i - 1], q = t.P[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 90)); for (let k = 1; k <= n; k++) { const now = net.node(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n); net.link(was, now, 1, t.ref); was = now; } } }
  // along each runway: its two ends and every lane that reaches it
  const onRunway = [];
  for (const r of runways) {
    const hits = []; for (let i = 0; i < net.x.length; i++) { const t = (net.x[i] - r.a[0]) * r.ux + (net.z[i] - r.a[1]) * r.uz, o = Math.abs((net.x[i] - r.a[0]) * r.uz - (net.z[i] - r.a[1]) * r.ux); if (t > -40 && t < r.len + 40 && o < r.w / 2 + 12 && !onRunway.includes(i)) hits.push([Math.max(0, Math.min(r.len, t)), i]); }
    r.nodes = []; const put = (t) => net.node(r.a[0] + r.ux * t, r.a[1] + r.uz * t, .8); const A0 = put(0), B0 = put(r.len), list = [[0, A0], [r.len, B0]];
    for (const [t, i] of hits) { const n = put(t); net.link(n, i, 1.05); list.push([t, n]); }
    for (let t = 150; t < r.len; t += 150) list.push([t, put(t)]);
    list.sort((p, q) => p[0] - q[0]); for (let i = 1; i < list.length; i++) net.link(list[i - 1][1], list[i][1], 2.6); r.nodes = list; r.n0 = A0; r.n1 = B0; onRunway.push(...list.map((q) => q[1]));
  }
  // pieces that do not quite meet are joined where they come nearest
  for (let pass = 0; pass < 3; pass++) { const g = net.parts().sort((a, b) => b.length - a.length); if (g.length < 2) break; const main = g[0];
    for (const part of g.slice(1)) { let bd = [70, 140, 400][pass], a = -1, b = -1; const ends = part.length > 60 ? part.filter((n) => net.adj[n].length < 2).concat(part.slice(0, 20)) : part; for (const i of ends) for (const j of main) { const d = Math.hypot(net.x[i] - net.x[j], net.z[i] - net.z[j]); if (d < bd) { bd = d; a = i; b = j; } } if (a >= 0) { net.link(a, b, 1.2); for (const n of part) main.push(n); } } }
  /* ---------- where planes may stand ---------- */
  const big = terminals.map((t, i) => ({ i, a: Math.abs(areaOf(t.P)), c: middle(t.P) })).sort((a, b) => b.a - a.a);
  const main = big[0] ? big[0].c : A.tower || (aprons.length ? middle(aprons.slice().sort((a, b) => Math.abs(areaOf(b)) - Math.abs(areaOf(a)))[0]) : runways[0].a);
  const solid = [...terminals, ...hangars];
  const nearSolid = (x, z, r) => solid.some((s) => within(s.P, x, z) || edgeD(s.P, x, z) < r);
  const nearRun = (x, z) => Math.min(...runways.map((r) => segD(x, z, r.a, r.b) - r.w / 2));
  const nearNet = (x, z) => { let bd = 1e9, b = -1; for (let i = 0; i < net.x.length; i++) { const d = Math.hypot(net.x[i] - x, net.z[i] - z); if (d < bd) { bd = d; b = i; } } return [bd, b]; };
  const outward = (x, z) => { let bd = 1e9, q = null; for (const t of terminals) for (let i = 0, j = t.P.length - 1; i < t.P.length; j = i++) { const a = t.P[j], b = t.P[i], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)), px = a[0] + dx * k, pz = a[1] + dz * k, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; let nx = -dz, nz = dx; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (within(t.P, px + nx * 2, pz + nz * 2)) { nx = -nx; nz = -nz; } q = { d, px, pz, nx, nz }; } } return q; };
  const cand = [], add = (x, z, h, rank, ref = '') => cand.push({ x, z, h, rank: rank + Math.hypot(x - main[0], z - main[1]), ref });      // x, z: where the nose stops; h: the way it points
  for (const s of A.stands) {
    const P = pts(s.p);
    if (P.length > 1) { let a = P[0], b = P.at(-1); const da = nearNet(...a)[0], db = nearNet(...b)[0]; const Q = da > db ? P.slice().reverse() : P; a = Q.at(-2); b = Q.at(-1); add(b[0], b[1], Math.atan2(b[0] - a[0], b[1] - a[1]), 0, s.ref); continue; }
    const [x, z] = P[0], o = outward(x, z);
    if (s.gate && o && o.d < 25) add(o.px + o.nx * 15, o.pz + o.nz * 15, Math.atan2(-o.nx, -o.nz), 20, s.ref);
    else if (o && o.d < 150) add(x, z, Math.atan2(o.px - x, o.pz - z), 40, s.ref);
    else { const [d, n] = nearNet(x, z); if (d > 3) add(x, z, Math.atan2(x - net.x[n], z - net.z[n]), 60, s.ref); }
  }
  // along the terminal walls, noses in
  for (const t of terminals) for (let i = 0, j = t.P.length - 1; i < t.P.length; j = i++) { const a = t.P[j], b = t.P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < Z.span) continue; let nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; if (within(t.P, (a[0] + b[0]) / 2 + nx * 2, (a[1] + b[1]) / 2 + nz * 2)) { nx = -nx; nz = -nz; }
    const n = Math.floor(L / (Z.span + 12)); for (let k = 0; k < n; k++) { const u = (k + .5) / n, x = a[0] + (b[0] - a[0]) * u + nx * 16, z = a[1] + (b[1] - a[1]) * u + nz * 16; add(x, z, Math.atan2(-nx, -nz), 120); } }
  // and out on the aprons, facing away from the nearest lane
  for (const P of aprons) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const S = Z.span + 12; if ((x1 - x0) * (z1 - z0) > 4e6) continue;
    for (let x = x0 + S / 2; x < x1; x += S) for (let z = z0 + S / 2; z < z1; z += S) { if (!within(P, x, z)) continue; const [d, n] = nearNet(x, z); if (d > 180 || d < Z.span * .8) continue; const h = Math.atan2(x - net.x[n], z - net.z[n]); add(x + Math.sin(h) * Z.len / 2, z + Math.cos(h) * Z.len / 2, h, 400); } }
  // a field with neither: a row beside the lanes (or beside the runway)
  if (cand.length < 3 || kind === 'light') { const src = taxi.length ? taxi.flatMap((t) => t.P) : [runways[0].a, runways[0].b]; for (const p of src) for (const s of [1, -1]) { const r = runways[0], x = p[0] - r.uz * s * 55, z = p[1] + r.ux * s * 55; add(x, z, Math.atan2(x - p[0], z - p[1]), 800); } }
  cand.sort((a, b) => a.rank - b.rank);
  /* ---------- the runways in use ---------- */
  // of the long runways, the one by the terminals: the taxi is short and something is always in sight
  const from = (r) => segD(main[0], main[1], r.a, r.b), long = runways.filter((r) => r.len >= Math.min(1700, runways[0].len * .8)).sort((p, q) => from(p) - from(q));
  const land = long[0], twin = long.find((r) => r !== land && r.len > land.len * .7 && Math.abs(r.ux * land.ux + r.uz * land.uz) > .97 && segSeg(r.a, r.b, land.a, land.b) > Z.span * 3), dep = twin || land;
  const flip = R() < .5, dir = (r) => { const same = r.ux * land.ux + r.uz * land.uz >= 0, f = flip === same; return f ? { r, a: r.b, b: r.a, len: r.len, ux: -r.ux, uz: -r.uz, start: r.n1, nodes: r.nodes.map(([t, n]) => [r.len - t, n]).reverse() } : { r, a: r.a, b: r.b, len: r.len, ux: r.ux, uz: r.uz, start: r.n0, nodes: r.nodes }; };
  const L = dir(land), D = dir(dep);
  const exits = L.nodes.filter(([t]) => t > L.len * .45).map(([, n]) => n);      // leave the runway past its middle
  /* ---------- keep the stands that leave every lane free ---------- */
  const stands = [], statics = [], axis = (s) => [[s.x, s.z], [s.x - Math.sin(s.h) * Z.len, s.z - Math.cos(s.h) * Z.len]], clear = Z.span / 2 + 6;
  const edges = []; for (let i = 0; i < net.adj.length; i++) for (const e of net.adj[i]) if (e.to > i) edges.push([e.id, net.at(i), net.at(e.to)]);
  const shadow = (s) => { const [p, q] = axis(s), hit = []; for (const [k, a, b] of edges) if (Math.abs(a[0] - p[0]) < 400 && Math.abs(a[1] - p[1]) < 400 && near(a, b, s)) hit.push(k); return hit; };
  const block = (hit, n) => { for (const k of hit) net.blocked.set(k, (net.blocked.get(k) || 0) + n); };
  const pathClear = (P, s) => { for (let i = 1; i < P.length; i++) if (near(P[i - 1], P[i], s)) return false; return true; };
  /** would a plane going from a to b brush one parked at s: its body, or its wings */
  function near(a, b, s) { const [p, q] = axis(s); if (segSeg(a, b, p, q) < clear) return true; const k = Math.cos(s.h), n = Math.sin(s.h), x = s.x - n * Z.len * .56, z = s.z - k * Z.len * .56, w = Z.span / 2; return segSeg(a, b, [x + k * w, z - n * w], [x - k * w, z + n * w]) < w + 4; }
  const ways = (s) => {
    let inn = null, best = null; for (const n of exits.length ? exits : [L.nodes.at(-1)[1]]) { const w = net.route(n, s.node); if (w) { const len = w.reduce((v, p, i) => (i ? v + Math.hypot(p[0] - w[i - 1][0], p[1] - w[i - 1][1]) : 0), 0) + Math.hypot(w[0][0] - L.a[0], w[0][1] - L.a[1]) * .3; if (!inn || len < best) { inn = w; best = len; } } if (inn && exits.indexOf(n) > 8) break; }
    const out = inn && net.route(s.node, D.start); return out ? { inn, out } : null;
  };
  const WANT = kind === 'jet' ? 12 : 6; let tried = 0;
  for (const c of cand) {
    if (stands.length + statics.length >= (kind === 'jet' ? 34 : 14) || tried > 260) break;
    const sx = Math.sin(c.h), cz = Math.cos(c.h), mid = [c.x - sx * Z.len / 2, c.z - cz * Z.len / 2];
    if ([...stands, ...statics].some((o) => Math.hypot(o.x - Math.sin(o.h) * Z.len / 2 - mid[0], o.z - Math.cos(o.h) * Z.len / 2 - mid[1]) < Z.span + 8)) continue;
    const wing = Z.span / 2, body = [[c.x - sx * 2, c.z - cz * 2], mid, [c.x - sx * Z.len, c.z - cz * Z.len], [mid[0] + cz * wing, mid[1] - sx * wing], [mid[0] - cz * wing, mid[1] + sx * wing]];
    if (body.some(([x, z], i) => nearSolid(x, z, i ? 3 : 1))) continue;
    if (body.some(([x, z]) => nearRun(x, z) < (kind === 'jet' ? 75 : 30))) continue;
    tried++;
    // the way in: from the lanes, straight up to the nose wheel from behind
    const back = [c.x - sx * (Z.len + 14), c.z - cz * (Z.len + 14)]; let node = -1, bd = kind === 'jet' ? 240 : 180;
    for (let i = 0; i < net.x.length; i++) { const dx = net.x[i] - back[0], dz = net.z[i] - back[1], d = Math.hypot(dx, dz) + Math.max(0, dx * sx + dz * cz) * 2; if (d < bd && !onRunway.includes(i)) { bd = d; node = i; } }
    if (node < 0) continue; const n = net.at(node);
    if (solid.some((s) => s.P.some((p, i) => segSeg(n, back, s.P[(i + 1) % s.P.length], p) < 3))) continue;
    const s = { x: c.x, z: c.z, h: c.h, ref: c.ref, node, lead: [n, back, [c.x, c.z]] };
    const mine = (o) => o.lead.every((p, i) => !i || pathClear([o.lead[i - 1], p], s));
    // nobody else may be in my way in, and I may not be in theirs
    if (!stands.every(mine) || ![...stands, ...statics].every((o) => pathClear(s.lead, o))) { continue; }
    const hit = shadow(s); let active = stands.length < WANT;
    block(hit, 1);
    const moved = []; let ok = true;
    for (const o of stands) { if (pathClear(o.inn, s) && pathClear(o.out, s)) continue; const w = ways(o); if (!w) { ok = false; break; } moved.push([o, w]); }
    if (!ok) { block(hit, -1); continue; }
    const w = active ? ways(s) : null;
    if (active && !w) active = false;
    if (!active && stands.length === 0 && cand.length > 8) { block(hit, -1); continue; }
    for (const [o, q] of moved) Object.assign(o, q);
    if (active) { Object.assign(s, w); stands.push(s); } else statics.push(s);
  }
  // the tower and the main hall
  const tower = A.tower || [main[0] + 90, main[1] + 60];
  return { id, name: A.name, code: A.code, kind, size: Z, net, runways, land: L, dep: D, taxi, aprons, terminals, hangars, stands, statics, tower, main: big[0]?.i ?? -1, centre: main };
}
