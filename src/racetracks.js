// RACETRACKS - the ground plan of the race island: three circuits, the paddock, the coast and the start of the 500 km straight.
// Pure numbers, no drawing: raceisland.js asks it where the ground is, racers.js where the best line runs, racebuild.js what to draw.
// Along a circuit: s = metres from the start line, d = metres to the side (+ left, as in physics.js).
export const ISLE = { x: 7000, z: 2400, half: 1290, name: 'Halcyon Island' };
export const STRAIGHT = { x0: ISLE.x + 400, z: ISLE.z, half: 12, rail: 17, land: 62, total: 500000, period: 2000, free: 4000 };      // free: this far out nothing of the island can be seen any more, so from here on the road repeats
const STEP = 3, CELL = 10, N = 268, X0 = ISLE.x - 1340, Z0 = ISLE.z - 1340, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// corners as [x, z, radius], in order of travel, from the middle of the island. start: metres along the first straight. pit: side of the garages, 1 left, -1 right
const PLANS = {
  ring: { name: 'Halcyon Ring', kind: 'super', note: 'Wide, flowing, barely a slow corner', half: 7.5, start: 700, pit: -1, gate: 158, rows: [-128, 140], tarmac: .35, laps: 3,
    pts: [[-800, -205, 120], [700, -205, 190], [1060, -470, 170], [860, -830, 150], [480, -640, 260], [180, -1050, 170], [-250, -1040, 190], [-300, -560, 170], [-660, -520, 170], [-690, -960, 120], [-1060, -900, 120], [-1050, -420, 170]] },
  cinder: { name: 'Cinder Hill', kind: 'sports', note: 'Narrow, twisting, up the hill and down again', half: 5.6, start: 260, pit: -1, gate: -128, rows: [-110, 118], tarmac: 0, laps: 3,
    pts: [[-160, 222, 46], [-900, 222, 52], [-1080, 400, 60], [-790, 470, 26], [-1060, 700, 34], [-1050, 1020, 70], [-760, 1080, 48], [-770, 700, 40], [-560, 560, 60], [-560, 1000, 30], [-420, 1010, 24], [-330, 760, 40], [-130, 1010, 34], [-70, 700, 44], [-330, 520, 32], [-90, 420, 40]],
    rise: [[0, 0], [.14, 0], [.24, 5], [.33, 13], [.43, 21], [.52, 17], [.58, 22], [.66, 12], [.73, 9], [.80, 14], [.88, 6], [.94, 0], [1, 0]] },
  apex: { name: 'Lagoon Grand Circuit', kind: 'formula', note: 'Long straights, heavy braking, wide roads', half: 8.4, start: 330, pit: 1, gate: -152, rows: [-130, 136], tarmac: 1, laps: 4,
    pts: [[190, 232, 60], [1050, 232, 44], [1070, 420, 60], [820, 470, 60], [860, 640, 50], [1085, 690, 60], [1050, 1060, 80], [700, 1075, 60], [660, 800, 50], [530, 780, 40], [490, 1060, 46], [90, 1070, 70], [110, 760, 70], [330, 640, 60], [330, 480, 46], [90, 440, 60]] },
};
export const ORDER = ['ring', 'cinder', 'apex'];

/* ---------- one closed line out of corners and radii: straight, arc, straight, with the change of bend eased in and out */
function trace(P) {
  const n = P.length, out = [], cut = [];
  for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz), turn = Math.acos(clamp((ux * vx + uz * vz) / lu / lv, -1, 1)); cut.push({ b, ux: ux / lu, uz: uz / lu, vx: vx / lv, vz: vz / lv, turn, t: b[2] * Math.tan(turn / 2), lu, lv }); }
  for (let i = 0; i < n; i++) { const q = cut[i], r = cut[(i + 1) % n], k = (q.t + r.t) / q.lv; if (k > .98) { q.k = Math.min(q.k || 1, .98 / k); r.k = Math.min(r.k || 1, .98 / k); } }
  const line = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.round(L)); for (let k = 0; k < m; k++) out.push([x0 + (x1 - x0) * k / m, z0 + (z1 - z0) * k / m]); };
  for (let i = 0; i < n; i++) { const q = cut[i], r = cut[(i + 1) % n], t = q.t * (q.k || 1), R = q.b[2] * (q.k || 1), side = Math.sign(q.ux * q.vz - q.uz * q.vx), ax = q.b[0] - q.ux * t, az = q.b[1] - q.uz * t, cx = ax - q.uz * side * R, cz = az + q.ux * side * R, m = Math.max(2, Math.round(R * q.turn));
    for (let k = 0; k < m; k++) { const a = q.turn * k / m * side, dx = ax - cx, dz = az - cz; out.push([cx + dx * Math.cos(a) - dz * Math.sin(a), cz + dx * Math.sin(a) + dz * Math.cos(a)]); }
    const t2 = r.t * (r.k || 1); line(q.b[0] + q.vx * t, q.b[1] + q.vz * t, r.b[0] - r.ux * t2, r.b[1] - r.uz * t2); }
  let Q = out; for (let pass = 0; pass < 3; pass++) { const w = 9, m = Q.length, B = new Array(m); let sx = 0, sz = 0; for (let k = -w; k <= w; k++) { const p = Q[(k + m) % m]; sx += p[0]; sz += p[1]; } for (let i = 0; i < m; i++) { B[i] = [sx / (2 * w + 1), sz / (2 * w + 1)]; const p = Q[(i + w + 1) % m], o = Q[(i - w + m) % m]; sx += p[0] - o[0]; sz += p[1] - o[1]; } Q = B; }
  return Q;
}
function even(Q, start) {      // the same line in equal steps, beginning at the start line
  const m = Q.length, at = [0]; for (let i = 0; i < m; i++) { const a = Q[i], b = Q[(i + 1) % m]; at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = at[m], n = Math.round(L / STEP), ds = L / n, X = new Float64Array(n), Z = new Float64Array(n); let k = 0;
  for (let i = 0; i < n; i++) { const s = (start + i * ds) % L; if (!i || s < ds) k = 0; while (at[k + 1] < s) k++; const f = (s - at[k]) / (at[k + 1] - at[k] || 1), a = Q[k], b = Q[(k + 1) % m]; X[i] = ISLE.x + a[0] + (b[0] - a[0]) * f; Z[i] = ISLE.z + a[1] + (b[1] - a[1]) * f; }
  return { L, n, ds, X, Z };
}
const blur = (A, w, times = 1) => { const n = A.length; for (let t = 0; t < times; t++) { const B = A.slice(); let s = 0; for (let k = -w; k <= w; k++) s += B[(k + n * 4) % n]; for (let i = 0; i < n; i++) { A[i] = s / (2 * w + 1); s += B[(i + w + 1) % n] - B[(i - w + n * 4) % n]; } } return A; };
const least = (A, w) => { const n = A.length, B = A.slice(); for (let i = 0; i < n; i++) for (let k = -w; k <= w; k++) A[i] = Math.min(A[i], B[(i + k + n * 4) % n]); return A; };
const most = (A, back, on) => { const n = A.length, B = A.slice(); for (let i = 0; i < n; i++) for (let k = -on; k <= back; k++) A[i] = Math.max(A[i], B[(i + k + n * 4) % n]); return A; };      // back: metres before it, on: after it

/** the line that bends least inside the road: small steps down the slope of its total bending */
async function bestLine(T, room, breath) {
  const every = 3, m = Math.floor(T.n / every), x = new Float64Array(m), z = new Float64Array(m), o = new Float64Array(m), v = new Float64Array(m), nx = new Float64Array(m), nz = new Float64Array(m), px = new Float64Array(m), pz = new Float64Array(m), ex = new Float64Array(m), ez = new Float64Array(m), at = (i) => (i + m) % m;
  for (let i = 0; i < m; i++) { const k = i * every; x[i] = T.X[k]; z[i] = T.Z[k]; nx[i] = T.C[k]; nz[i] = -T.S[k]; }
  for (let it = 0; it < 1500; it++) { if (!(it & 15)) await breath();
    for (let i = 0; i < m; i++) { px[i] = x[i] + nx[i] * o[i]; pz[i] = z[i] + nz[i] * o[i]; }
    for (let i = 0; i < m; i++) { const a = at(i - 1), b = at(i + 1); ex[i] = px[a] - 2 * px[i] + px[b]; ez[i] = pz[a] - 2 * pz[i] + pz[b]; }
    for (let i = 0; i < m; i++) { const a = at(i - 1), b = at(i + 1), g = (ex[a] - 2 * ex[i] + ex[b]) * nx[i] + (ez[a] - 2 * ez[i] + ez[b]) * nz[i]; v[i] = v[i] * .97 - g * .055; const w = o[i] + v[i]; o[i] = clamp(w, -room, room); if (w !== o[i]) v[i] = 0; }
  }
  const O = new Float64Array(T.n); for (let i = 0; i < T.n; i++) { const f = Math.min(i / every, m - 1e-6), k = Math.floor(f); O[i] = mix(o[k], o[at(k + 1)], f - k); } return blur(O, 3, 2);
}

async function circuit(id, breath) {
  const plan = PLANS[id], Q = trace(plan.pts); await breath();
  const T = { id, ...plan, ...even(Q, plan.start) }, n = T.n, W = plan.half; delete T.pts;
  T.S = new Float64Array(n); T.C = new Float64Array(n); T.K = new Float64Array(n); T.Y = new Float64Array(n);      // sine and cosine of the heading, bend (+ left), height
  for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n, dx = T.X[b] - T.X[a], dz = T.Z[b] - T.Z[a], l = Math.hypot(dx, dz); T.S[i] = dx / l; T.C[i] = dz / l; }
  for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; T.K[i] = Math.asin(clamp(T.S[b] * T.C[a] - T.C[b] * T.S[a], -1, 1)) / (2 * T.ds); } blur(T.K, 2, 2);
  if (plan.rise) { const R = plan.rise; for (let i = 0; i < n; i++) { const f = i / n; let k = 0; while (R[k + 1][0] < f) k++; const t = (f - R[k][0]) / (R[k + 1][0] - R[k][0]); T.Y[i] = mix(R[k][1], R[k + 1][1], t * t * (3 - 2 * t)); } blur(T.Y, 12, 3); for (let i = 0; i < n; i++) if (i * T.ds < 190 || (n - i) * T.ds < 190) T.Y[i] *= smooth(120, 190, Math.min(i, n - i) * T.ds); blur(T.Y, 6, 2); }
  await breath(); T.line = await bestLine(T, W - 1.7, breath); return T;
}

/** what stands beside the road, once every circuit is known: how far the ground belongs to it, where the barrier runs, what the run-off is made of */
async function sides(T, all, breath) {
  const n = T.n, W = T.half; T.E = [0, 0]; T.B = [0, 0]; T.G = [0, 0]; T.P = [0, 0]; T.R = [0, 0];      // for [left, right]: ground, barrier, gravel, tarmac, kerb
  for (let j = 0; j < 2; j++) { const sd = j ? -1 : 1;
    const E = new Float64Array(n), out = new Float64Array(n), inn = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      if (!(i & 31)) await breath(); const k = T.K[i] * sd; let e = 40; if (i & 1) { E[i] = Math.min(E[i - 1], k > 1e-4 ? .82 / k : 40); out[i] = clamp((-k - .0022) * 95, 0, 1); inn[i] = clamp((k - .0035) * 160, 0, 1); continue; } if (k > 1e-4) e = Math.min(e, .82 / k); const nx = T.C[i] * sd, nz = -T.S[i] * sd;
      for (const U of all) for (let q = 0; q < U.n; q += 4) { if (U === T) { const g = Math.abs(q - i), a = Math.min(g, n - g) * T.ds; if (a < 70) continue; } const dx = U.X[q] - T.X[i], dz = U.Z[q] - T.Z[i], d2 = dx * dx + dz * dz; if (d2 > 7000) continue; const l = Math.sqrt(d2); if ((dx * nx + dz * nz) / l > .35) e = Math.min(e, l * .485); }
      E[i] = e; out[i] = clamp((-k - .0022) * 95, 0, 1); inn[i] = clamp((k - .0035) * 160, 0, 1);
    }
    least(E, 6); blur(E, 5, 2); const m = (v) => Math.round(v / T.ds), run = most(out.slice(), m(35), m(55)); blur(run, 6, 2);
    const kerb = most(inn.slice(), m(6), m(8)), exit = out.slice(); for (let i = 0; i < n; i++) if (out[i] > 0) exit[i] = Math.max(out[(i + m(26)) % n] < .02 ? 1 : 0, out[(i - m(18) + n) % n] < .02 ? .8 : 0) * Math.min(1, out[i] * 6); most(exit, m(6), m(22));
    const B = new Float64Array(n), G = new Float64Array(n), P = new Float64Array(n), R = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      B[i] = Math.min(E[i] - 2.5, W + 8 + run[i] * 19); const room = B[i] - W - 5.5, s = i * T.ds > T.L / 2 ? i * T.ds - T.L : i * T.ds;
      P[i] = run[i] > .25 ? Math.min(room, room * T.tarmac * smooth(.25, .6, run[i])) : 0; G[i] = run[i] > .2 && room - P[i] > 2 ? (room - P[i]) * smooth(.2, .5, run[i]) : 0; R[i] = Math.min(1, Math.max(kerb[i], exit[i]));
      if (sd === T.pit) { const a = T.rows[0] - 22, b = T.rows[1] + 22, p = Math.min(smooth(a - 70, a, s), 1 - smooth(b, b + 70, s)); B[i] = mix(B[i], W + 18, p); P[i] = Math.max(P[i], p > .02 ? (W + 18 - W) * p : 0); G[i] *= 1 - smooth(0, .1, p); E[i] = Math.max(E[i], (W + 24) * p); if (p > .1) R[i] = 0; }
    }
    blur(B, 3, 2); blur(R, 1, 1); T.E[j] = E; T.B[j] = B; T.G[j] = G; T.P[j] = P; T.R[j] = R;
  }
}

/* ---------- the island */
export async function createPlan(breath = async () => {}) {
  const list = [], first = []; for (const id of ORDER) { list.push(await circuit(id, breath)); await breath(); } let total = 0; for (const T of list) { first.push(total); total += T.n; } for (const T of list) { await sides(T, list, breath); await breath(); }
  // which piece of road is nearest, for every 10 m of the island
  const near = new Int16Array(N * N).fill(-1), dist = new Float32Array(N * N).fill(1e9), REACH = 70;
  for (let t = 0; t < list.length; t++) { const T = list[t]; for (let i = 0; i < T.n; i++) { if (!(i & 63)) await breath(); const cx = (T.X[i] - X0) / CELL, cz = (T.Z[i] - Z0) / CELL, r = REACH / CELL; for (let b = Math.max(0, Math.ceil(cz - r)); b <= Math.min(N - 1, cz + r); b++) for (let a = Math.max(0, Math.ceil(cx - r)); a <= Math.min(N - 1, cx + r); a++) { const d = (a - cx) ** 2 + (b - cz) ** 2, k = b * N + a; if (d < dist[k]) { dist[k] = d; near[k] = first[t] + i; } } } }
  /** nearest road: Q.T the circuit (null = none near), i and f where between two samples, s, d */
  const Q = { T: null, i: 0, j: 0, f: 0, s: 0, d: 0 };
  function on(x, z, q = Q) {
    q.T = null; const a = Math.round((x - X0) / CELL), b = Math.round((z - Z0) / CELL); if (a < 0 || b < 0 || a >= N || b >= N) return q; const id = near[b * N + a]; if (id < 0) return q;
    const t = id >= first[2] ? 2 : id >= first[1] ? 1 : 0; return along(list[t], x, z, id - first[t], 5, q);
  }
  /** the same for one circuit, looking only around sample i: for whoever drives on it */
  function along(T, x, z, i, w, q = Q) {
    const n = T.n; let bd = 1e18, bi = i; for (let k = i - w; k <= i + w; k++) { const m = (k + n) % n, dx = x - T.X[m], dz = z - T.Z[m], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = m; } }
    let f = ((x - T.X[bi]) * T.S[bi] + (z - T.Z[bi]) * T.C[bi]) / T.ds, i0 = bi; if (f < 0) { i0 = (bi + n - 1) % n; f += 1; } f = clamp(f, 0, 1); const j = (i0 + 1) % n, S = mix(T.S[i0], T.S[j], f), C = mix(T.C[i0], T.C[j], f), px = mix(T.X[i0], T.X[j], f), pz = mix(T.Z[i0], T.Z[j], f);
    q.T = T; q.i = i0; q.j = j; q.f = f; q.s = (i0 + f) * T.ds; q.d = (x - px) * C - (z - pz) * S; return q;
  }
  const pick = (A, q) => mix(A[q.i], A[q.j], q.f);

  /* coast: a rounded square with an uneven edge. Metres inland, less than nothing on the beach */
  function inland(x, z) {
    const u = x - ISLE.x, v = z - ISLE.z, r = Math.hypot(u, v), strip = u > 300 ? STRAIGHT.land - Math.abs(v) : -999; if (r < 1) return 1000; const a = Math.atan2(v, u);
    return Math.max(edge(a) - r, strip, deck(u, v) ? 40 : -999);
  }
  /* what is built out over the water: the quay and its jetties, from the middle of the island [x0, z0, x1, z1] */
  const decks = [[-1222, -118, -1120, 112], ...[-86, 0, 84].map((z) => [-1300, z - 2.6, -1221, z + 2.6])];
  function deck(u, v) { if (u > -1119) return false; for (const r of decks) if (u > r[0] && u < r[2] && v > r[1] && v < r[3]) return true; return false; }
  function edge(a) { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return 1192 / Math.pow(c ** 10 + s ** 10, .1) + 12 * Math.sin(a * 7 + 1) + 8 * Math.sin(a * 17) + 5 * Math.sin(a * 31 + 2); }

  /* the hill: a grid of heights drawn from the road that climbs it */
  const H = { x0: ISLE.x - 1190, z0: ISLE.z + 120, c: 11, w: 108, h: 98 }; H.y = new Float32Array(H.w * H.h);
  { const T = list[1]; for (let b = 0; b < H.h; b++) { await breath(); for (let a = 0; a < H.w; a++) { const x = H.x0 + a * H.c, z = H.z0 + b * H.c; let sw = 0, sy = 0; for (let i = 0; i < T.n; i += 5) { const d = (T.X[i] - x) ** 2 + (T.Z[i] - z) ** 2, w = 1 / (d * d + 2e4); sw += w; sy += w * T.Y[i]; }
    const wild = (Math.sin(x * .021 + 1) * Math.sin(z * .017) + .6 * Math.sin(x * .047 + z * .031)) * 2.4 + 1.5, rim = Math.min(smooth(0, 50, inland(x, z) - 12), smooth(H.x0 + (H.w - 1) * H.c, H.x0 + (H.w - 9) * H.c, x), smooth(H.z0 + 60, H.z0 + 190, z)); H.y[b * H.w + a] = Math.max(0, sy / sw + wild) * rim; } } }
  function hill(x, z) { const a = (x - H.x0) / H.c, b = (z - H.z0) / H.c, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= H.w - 1 || j >= H.h - 1) return 0; const f = a - i, g = b - j, k = j * H.w + i, y = H.y; return (y[k] * (1 - f) + y[k + 1] * f) * (1 - g) + (y[k + H.w] * (1 - f) + y[k + H.w + 1] * f) * g; }
  function height(x, z) {
    const e = inland(x, z); if (e < 0) return -5 * smooth(0, 60, -e); if (x > ISLE.x || z < H.z0) return 0; const y = hill(x, z), q = on(x, z); if (!q.T || q.T !== list[1]) return y;
    const w = q.T.half + 2.5, side = q.d > 0 ? 0 : 1, a = Math.abs(q.d), far = Math.max(w + 2, pick(q.T.E[side], q)); return a > far ? y : mix(pick(q.T.Y, q), y, smooth(w, far, a));
  }

  /* paved ground away from the circuits: the paddock and the roads to the three pit lanes. [x0, z0, x1, z1] */
  const paved = [[-420, -92, 430, 92]], gates = [], town = [[-1121, -15, -419, 15], [-812, -76, -728, 76], decks[0]];      // town: the boulevard to the sea, its square, the quay
  for (const T of list) { const i = ((Math.round(T.gate / T.ds) % T.n) + T.n) % T.n, o = (T.half + 18) * T.pit, x = T.X[i] + T.C[i] * o - ISLE.x, z = T.Z[i] - T.S[i] * o - ISLE.z; T.gateAt = i; gates.push({ T, x: x + ISLE.x, z: z + ISLE.z }); paved.push([x - 7, Math.min(z, Math.sign(z) * 80) - 1, x + 7, Math.max(z, Math.sign(z) * 80) + 1]); }
  paved.push(...town); const inTown = (u, v) => u > -1230 && u < -424 && Math.abs(v) < (u < -900 ? 150 : 168);
  const isPaved = (x, z) => { const u = x - ISLE.x, v = z - ISLE.z; for (const r of paved) if (u > r[0] && u < r[2] && v > r[1] && v < r[3]) return true; return deck(u, v); };
  const gateNear = (q) => { const g = Math.abs(q.i - q.T.gateAt); return Math.sign(q.d) === q.T.pit && Math.min(g, q.T.n - g) * q.T.ds < 7.5; };
  const straightAt = (x, z) => x > STRAIGHT.x0 && Math.abs(z - STRAIGHT.z) < STRAIGHT.land;
  function surface(x, z) {
    if (inland(x, z) < -4.5) return 'water'; if (x > STRAIGHT.x0 - 30 && Math.abs(z - STRAIGHT.z) < STRAIGHT.rail) return 'asphalt'; if (isPaved(x, z)) return 'asphalt';
    const q = on(x, z); if (q.T) { const a = Math.abs(q.d), W = q.T.half, j = q.d > 0 ? 0 : 1; if (a < W) return 'asphalt'; if (a < W + 1.35 && pick(q.T.R[j], q) > .4) return 'stone'; if (a < W + 1.2) return pick(q.T.P[j], q) > .5 ? 'asphalt' : 'grass'; const p = pick(q.T.P[j], q); if (a < W + p) return 'asphalt'; const g = pick(q.T.G[j], q), g0 = W + Math.max(p, 3.2); if (g > 1 && a > g0 && a < g0 + g) return 'sand'; }
    return inland(x, z) < 26 || (x > ISLE.x + 1180) ? 'sand' : 'grass';
  }

  /* things that stand: boxes at any angle */
  const boxes = [], cells = new Map(), key = (a, b) => a * 4096 + b;
  function box(x, z, hx, hz, h = 0, tall = 3) { const b = { x, z, hx, hz, s: Math.sin(h), c: Math.cos(h), tall }; boxes.push(b); const r = Math.hypot(hx, hz) + 1, a0 = Math.floor((x - r - X0) / 24), a1 = Math.floor((x + r - X0) / 24), b0 = Math.floor((z - r - Z0) / 24), b1 = Math.floor((z + r - Z0) / 24); for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) { const k = key(i, j); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(b); } return b; }
  const shut = { T: null };      // the circuit being raced on: its rail lets nobody out, and its gate is closed
  const hit = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
  function resolve(x, z, r) {
    hit.x = x; hit.z = z; hit.hit = false; hit.nx = hit.nz = 0;
    if (x > STRAIGHT.x0 + 40 && Math.abs(z - STRAIGHT.z) < STRAIGHT.land) { const v = z - STRAIGHT.z, a = Math.abs(v), gap = a - STRAIGHT.rail; if (Math.abs(gap) < r + .15) { const s = Math.sign(v) * (gap < 0 ? -1 : 1); hit.hit = true; hit.nz = s; hit.z = STRAIGHT.z + Math.sign(v) * (STRAIGHT.rail + (gap < 0 ? -1 : 1) * (r + .151)); } return hit; }
    const q = on(x, z); if (q.T) { const a = Math.abs(q.d), B = pick(q.T.B[q.d > 0 ? 0 : 1], q), gap = a - B; const inn = q.T === shut.T; if (inn ? gap > -r - .3 : Math.abs(gap) < r + .3 && !gateNear(q)) { const s = Math.sign(q.d) * (gap < 0 || inn ? -1 : 1), m = inn ? Math.min(gap + r + .301, 2) : r + .301 - Math.abs(gap), S = mix(q.T.S[q.i], q.T.S[q.j], q.f), C = mix(q.T.C[q.i], q.T.C[q.j], q.f); hit.hit = true; hit.nx = C * s; hit.nz = -S * s; hit.x += hit.nx * m; hit.z += hit.nz * m; } }
    const l = cells.get(key(Math.floor((hit.x - X0) / 24), Math.floor((hit.z - Z0) / 24)));
    if (l) for (let i = 0; i < l.length; i++) { const b = l[i], dx = hit.x - b.x, dz = hit.z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, cu = clamp(u, -b.hx, b.hx), cv = clamp(v, -b.hz, b.hz); let eu = u - cu, ev = v - cv, d = Math.hypot(eu, ev), m; if (d >= r) continue;
      if (d > 1e-5) { eu /= d; ev /= d; m = r - d; } else { const pu = b.hx - Math.abs(u), pv = b.hz - Math.abs(v); if (pu < pv) { eu = Math.sign(u) || 1; ev = 0; m = pu + r; } else { ev = Math.sign(v) || 1; eu = 0; m = pv + r; } }
      hit.hit = true; hit.nx = eu * b.c + ev * b.s; hit.nz = -eu * b.s + ev * b.c; hit.x += hit.nx * (m + .001); hit.z += hit.nz * (m + .001); }
    return hit;
  }
  const roof = (x, z) => { const l = cells.get(key(Math.floor((x - X0) / 24), Math.floor((z - Z0) / 24))); let y = 0; if (l) for (const b of l) { const dx = x - b.x, dz = z - b.z; if (b.tall > y && Math.abs(dx * b.c - dz * b.s) < b.hx && Math.abs(dx * b.s + dz * b.c) < b.hz) y = b.tall; } return y; };
  const holds = (x, z) => Math.abs(x - ISLE.x) < ISLE.half + 60 && Math.abs(z - ISLE.z) < ISLE.half + 60 || (x > ISLE.x && x < STRAIGHT.x0 + 24000 && Math.abs(z - STRAIGHT.z) < STRAIGHT.land + 75);
  /** a place on a circuit: { x, z, h, y } */
  function spot(T, s, d = 0) { const k = (((s / T.ds) % T.n) + T.n) % T.n, i = Math.floor(k) % T.n, j = (i + 1) % T.n, f = k - Math.floor(k), S = mix(T.S[i], T.S[j], f), C = mix(T.C[i], T.C[j], f); return { x: mix(T.X[i], T.X[j], f) + C * d, z: mix(T.Z[i], T.Z[j], f) - S * d, h: Math.atan2(S, C), y: mix(T.Y[i], T.Y[j], f), i }; }
  return { list, shut, byId: Object.fromEntries(list.map((T) => [T.id, T])), on, along, pick, inland, edge, height, hill, H, surface, resolve, roof, box, boxes, paved, decks, inTown, isPaved, gates, straightAt, holds, spot, get bytes() { return near.byteLength + H.y.byteLength; } };
}

/** how fast each metre of a circuit can be driven. car: { grip (g sideways), brake (g), pull (m/s2 from rest), power (W per kg), drag (1/m), down (extra grip per m/s squared), top } */
export function pace(T, car, line = T.line) {
  const n = T.n, G = 9.81, V = new Float64Array(n), X = new Float64Array(n), Z = new Float64Array(n), ds = new Float64Array(n), K = new Float64Array(n), at = (i) => (i + n) % n;
  for (let i = 0; i < n; i++) { X[i] = T.X[i] + T.C[i] * line[i]; Z[i] = T.Z[i] - T.S[i] * line[i]; }
  for (let i = 0; i < n; i++) { const a = at(i - 3), b = at(i + 3), ux = X[i] - X[a], uz = Z[i] - Z[a], vx = X[b] - X[i], vz = Z[b] - Z[i], lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); K[i] = Math.abs(Math.asin(clamp((vx * uz - vz * ux) / lu / lv, -1, 1))) / ((lu + lv) / 2); ds[i] = Math.hypot(X[at(i + 1)] - X[i], Z[at(i + 1)] - Z[i]); } blur(K, 2, 1);
  for (let i = 0; i < n; i++) { const k = K[i] - car.down * car.grip * G; V[i] = Math.min(car.top, k > 1e-5 ? Math.sqrt(car.grip * G / k) : car.top); }
  const spare = (v, i) => Math.sqrt(Math.max(.04, 1 - Math.min(1, (v * v * K[i] / (car.grip * G * (1 + car.down * v * v))) ** 2)));
  for (let r = 0; r < 2; r++) for (let i = n - 1; i >= 0; i--) { const b = at(i + 1), v = V[b]; V[i] = Math.min(V[i], Math.sqrt(v * v + 2 * ds[i] * (car.brake * G * (1 + car.down * v * v) * spare(v, b) + car.drag * v * v))); }
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const b = at(i + 1), v = Math.max(V[i], 5), a = Math.min(car.pull * spare(v, i), car.power / v) - car.drag * v * v; V[b] = Math.min(V[b], Math.sqrt(Math.max(9, v * v + 2 * ds[i] * a))); }
  let time = 0; for (let i = 0; i < n; i++) time += ds[i] / V[i]; return { V, time };
}
