// trees.js - trees grown by space colonization: twigs reach for points of light, then thickness flows back down to the trunk.
// growTree() is slow-ish (tens of ms): call it once per variant at load, then draw each variant with InstancedMesh.
import * as THREE from 'three';

const rngOf = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// all lengths are fractions of the tree's height
const SHAPE = {
  round: { base: 0.30, rx: 0.34, points: 420, trunk: 0.021, card: 0.115, hang: 0.00, fine: 1 },
  wide:  { base: 0.34, rx: 0.56, points: 520, trunk: 0.027, card: 0.130, hang: 0.03, fine: 1.1 },
  tall:  { base: 0.14, rx: 0.18, points: 620, trunk: 0.017, card: 0.082, hang: -0.02, fine: 0.62 },
};
const BUDGET = { near: { wood: 2500, total: 5900 }, far: { wood: 150, total: 480 } };
const PIPE = 2.3;

export function growTree({ seed = 1, height = 8, crown = 'round', detail = 'near' } = {}) {
  const K = SHAPE[crown] || SHAPE.round, R = rngOf(seed), far = detail === 'far', H = height;

  /* ---- 1. points of light inside the crown (unit space: height = 1) */
  const cy = (K.base + 1) / 2, ry = (1 - K.base) / 2, lobes = Array.from({ length: 6 }, () => [R() * TAU, (R() - 0.5) * 1.4, 0.72 + R() * 0.4]);
  const pts = [];
  while (pts.length < K.points * 3) {
    const u = R() * 2 - 1, a = R() * TAU, r = Math.cbrt(0.12 + 0.88 * R()), s = Math.sqrt(1 - u * u);
    let k = 0.86; for (const [la, lu, lr] of lobes) k = Math.max(k, lr * (1 - 0.55 * Math.hypot(Math.atan2(Math.sin(a - la), Math.cos(a - la)), (u - lu) * 1.3)));   // lumpy outline
    const flat = crown === 'wide' && u < 0 ? 0.55 : 1, rx = K.rx * r * s * Math.min(k, 1.05);
    pts.push(Math.cos(a) * rx, cy + ry * u * r * flat, Math.sin(a) * rx);
  }

  /* ---- 2. grow towards them */
  const step = 0.026 * Math.min(1, K.fine * 1.15), reach = 0.24 * K.fine, kill = 0.050 * K.fine;
  const X = [0], Y = [0], Z = [0], P = [-1], DX = [0], DY = [1], DZ = [0], kids = [0];
  const add = (p, dx, dy, dz, len) => { X.push(X[p] + dx * len); Y.push(Y[p] + dy * len); Z.push(Z[p] + dz * len); P.push(p); DX.push(dx); DY.push(dy); DZ.push(dz); kids.push(0); kids[p]++; return X.length - 1; };
  { const lean = R() * TAU, amt = 0.05 + R() * 0.08; let n = 0, dx = Math.cos(lean) * amt, dz = Math.sin(lean) * amt;
    while (Y[n] < K.base + 0.05) { dx = dx * 0.93 + (R() - 0.5) * 0.09; dz = dz * 0.93 + (R() - 0.5) * 0.09; const l = Math.hypot(dx, 1, dz); n = add(n, dx / l, 1 / l, dz / l, step); } }
  const N = pts.length / 3, close = new Int32Array(N).fill(-1), cd = new Float64Array(N).fill(1e9), alive = new Uint8Array(N).fill(1);
  const consider = (from) => { for (let i = 0; i < N; i++) { if (!alive[i]) continue; for (let n = from; n < X.length; n++) { const d = (pts[i * 3] - X[n]) ** 2 + (pts[i * 3 + 1] - Y[n]) ** 2 + (pts[i * 3 + 2] - Z[n]) ** 2; if (d < cd[i]) { cd[i] = d; close[i] = n; } } if (cd[i] < kill * kill) alive[i] = 0; } };
  consider(0);
  let free = Math.max(0.45, reach * 2.2);                                    // the first pull may come from further away
  for (let it = 0; it < 90 && X.length < 2600; it++) {
    const pull = new Map();
    for (let i = 0; i < N; i++) { if (!alive[i] || cd[i] > free * free) continue; const n = close[i], l = Math.sqrt(cd[i]) || 1; let v = pull.get(n); if (!v) pull.set(n, v = [0, 0, 0]); v[0] += (pts[i * 3] - X[n]) / l; v[1] += (pts[i * 3 + 1] - Y[n]) / l; v[2] += (pts[i * 3 + 2] - Z[n]) / l; }
    if (!pull.size) break;
    const from = X.length;
    for (const [n, v] of pull) {
      if (kids[n] > 3) continue;
      const l = Math.hypot(v[0], v[1], v[2]); if (l < 1e-4) continue;
      let dx = v[0] / l + DX[n] * 0.55 + (R() - 0.5) * 0.28, dy = v[1] / l + DY[n] * 0.55 - K.hang * 6 * Math.hypot(X[n], Z[n]) + (R() - 0.5) * 0.2, dz = v[2] / l + DZ[n] * 0.55 + (R() - 0.5) * 0.28;
      const m = Math.hypot(dx, dy, dz) || 1; dx /= m; dy /= m; dz /= m;
      let same = false; if (kids[n]) for (let c = n + 1; c < from; c++) if (P[c] === n && DX[c] * dx + DY[c] * dy + DZ[c] * dz > 0.93) { same = true; break; }
      if (!same) add(n, dx, dy, dz, step);
    }
    if (X.length === from) break;
    consider(from); if (it > 6) free = reach;
  }

  /* ---- 3. pipe model: parent^2.3 = sum of children^2.3 */
  const M = X.length, A = new Float64Array(M), heavy = new Int32Array(M).fill(-1);
  for (let n = M - 1; n >= 0; n--) { if (!kids[n]) A[n] = 1; if (P[n] >= 0) { A[P[n]] += A[n]; if (heavy[P[n]] < 0 || A[n] > A[heavy[P[n]]]) heavy[P[n]] = n; } }
  const unit = K.trunk / A[0] ** (1 / PIPE), rad = (n) => Math.max(0.0011, unit * A[n] ** (1 / PIPE));
  const flare = (n) => 1 + 0.75 * Math.exp(-Y[n] / 0.022);

  /* ---- 4. wood: follow the thickest child, start a new tube at every fork */
  const chains = [], todo = [0];
  while (todo.length) { let n = todo.pop(); const c = P[n] >= 0 ? [P[n]] : []; while (n >= 0) { c.push(n); for (let k = n + 1; k < M && kids[n] > 1; k++) if (P[k] === n && k !== heavy[n]) todo.push(k); n = heavy[n]; } if (c.length > 1) chains.push(c); }
  chains.sort((a, b) => A[b[1]] - A[a[1]]);
  const B = BUDGET[far ? 'far' : 'near'], wp = [], wn = [], wu = [], ww = [], wi = []; let wtris = 0;
  const T = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), prev = new THREE.Vector3();
  const sway = (x, y, z) => clamp(y, 0, 1) ** 2 * (0.35 + Math.hypot(x, z));
  for (const c of chains) {
    const r0 = rad(c[1]), sides = far ? (r0 > K.trunk * 0.6 ? 5 : 3) : r0 > K.trunk * 0.7 ? 10 : r0 > K.trunk * 0.3 ? 6 : r0 > K.trunk * 0.14 ? 4 : 3;
    const skip = far ? (r0 > K.trunk * 0.6 ? 5 : 7) : r0 > K.trunk * 0.4 ? 2 : 4, ids = [];
    for (let i = 0; i < c.length; i++) if (i === 0 || i === c.length - 1 || i % skip === 0 || (!far && c === chains[0] && i < 4)) ids.push(i);
    const cost = (ids.length - 1) * sides * 2; if (wtris + cost > B.wood) continue; wtris += cost;
    const base = wp.length / 3, around = Math.max(1, Math.round(r0 * H * 5)); let run = 0; side.set(0, 0, 0);
    ids.forEach((i, q) => {
      const n = c[i], a = c[ids[Math.max(0, q - 1)]], b = c[ids[Math.min(ids.length - 1, q + 1)]];
      T.set(X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]).normalize();
      if (q === 0) { side.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0); } else run += Math.hypot(X[n] - prev.x, Y[n] - prev.y, Z[n] - prev.z) * H;
      side.addScaledVector(T, -side.dot(T)).normalize(); up.crossVectors(T, side); prev.set(X[n], Y[n], Z[n]);
      const r = (i === 0 ? Math.min(rad(n), r0 * 1.15) : i === c.length - 1 ? rad(n) * 0.5 : rad(n)) * flare(n);
      for (let s = 0; s <= sides; s++) { const t = s / sides * TAU, co = Math.cos(t), si = Math.sin(t), root = 1 + (flare(n) - 1) * 0.35 * Math.sin(t * 5 + seed);
        const nx = side.x * co + up.x * si, ny = side.y * co + up.y * si, nz = side.z * co + up.z * si;
        wp.push((X[n] + nx * r * root) * H, (Y[n] + ny * r * root) * H - (n === 0 ? 0.08 : 0), (Z[n] + nz * r * root) * H); wn.push(nx, ny, nz); wu.push(s / sides * around, run * 0.8); ww.push(sway(X[n], Y[n], Z[n]), 0); }
      if (q) for (let s = 0; s < sides; s++) { const a0 = base + (q - 1) * (sides + 1) + s, b0 = a0 + sides + 1; wi.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
    });
  }

  /* ---- 5. crossed leaf cards on the twigs */
  const twig = [];                                           // twigs = whatever feeds only a few tips
  for (let n = 1; n < M; n++) if (A[n] <= 5 && Y[n] > K.base * 0.8) twig.push(n);
  for (let i = twig.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [twig[i], twig[j]] = [twig[j], twig[i]]; }
  twig.sort((a, b) => (kids[a] ? 1 : 0) - (kids[b] ? 1 : 0));                     // tips first
  const count = Math.min(Math.floor((B.total - wtris) / 4), far ? 82 : 820), lp = [], ln = [], lu = [], lc = [], lw = [], li = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), ax = new THREE.Vector3(), ay = new THREE.Vector3(), nn = new THREE.Vector3(), spread = far ? Math.max(1, Math.floor(twig.length / count)) : 1;
  for (let k = 0; k < count && twig.length; k++) {
    const n = twig[(k * spread) % twig.length], again = k * spread >= twig.length, size = K.card * (far ? 2.15 : 1) * (0.72 + R() * 0.56) * (again ? 0.85 : 1);
    const jx = (R() - 0.5) * size * (again ? 1.1 : 0.4), jy = (R() - 0.5) * size * 0.4, jz = (R() - 0.5) * size * (again ? 1.1 : 0.4);
    const x = X[n] + DX[n] * size * 0.3 + jx, y = Y[n] + DY[n] * size * 0.3 + jy, z = Z[n] + DZ[n] * size * 0.3 + jz;
    // shade: deep inside and low down is darker; each cluster has its own green
    const ox = x / K.rx, oy = (y - cy) / ry, oz = z / K.rx, depth = clamp(Math.hypot(ox, oy, oz), 0, 1.1), ao = (0.42 + 0.58 * sstep(0.25, 0.95, depth)) * (0.80 + 0.20 * sstep(-0.9, 0.5, oy)), tone = 0.86 + R() * 0.28, warm = R();
    const col = [ao * tone * (0.92 + warm * 0.26), ao * tone, ao * tone * (0.98 - warm * 0.22)], flutter = R() * TAU, bend = sway(x, y, z), turn = R() * TAU, roll = R() * TAU;
    for (let f = 0; f < 2; f++) {
      e.set((R() - 0.5) * 1.0 + 0.15, turn + f * Math.PI / 2, (R() - 0.5) * 0.7); q.setFromEuler(e);
      const cr = Math.cos(roll), sr = Math.sin(roll); ax.set(cr, sr, 0).applyQuaternion(q); ay.set(-sr, cr, 0).applyQuaternion(q);
      const b = lp.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const a = (u - 0.5) * size, c = (v - 0.5) * size, px = x + ax.x * a + ay.x * c, py = y + ax.y * a + ay.y * c, pz = z + ax.z * a + ay.z * c;
        nn.set(px / K.rx, (py - cy) / ry * 0.9 + 0.25, pz / K.rx).normalize();                         // normals point out of the crown, so it shades as one soft mass
        lp.push(px * H, py * H, pz * H); ln.push(nn.x, nn.y, nn.z); lu.push(u, v); lc.push(...col); lw.push(bend, flutter + (u + v) * 0.9 + 0.001);
      }
      li.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const geo = (p, n, u, w, i, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aWind', new THREE.Float32BufferAttribute(w, 2)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(i); g.computeBoundingSphere(); g.computeBoundingBox(); return g; };
  return { wood: geo(wp, wn, wu, ww, wi), leaves: geo(lp, ln, lu, lw, li, lc) };
}

/* ------------------------------------------------------------------ pictures, drawn in code */
function tileNoise(n, seed) { const R = rngOf(seed), g = Float32Array.from({ length: n * n }, () => R()); return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), at = (i, j) => g[(((j % n) + n) % n) * n + ((i % n) + n) % n]; return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v; }; }

function barkMaps(S = 256) {
  const a = tileNoise(8, 11), b = tileNoise(16, 12), c = tileNoise(64, 13), h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, bend = (a(u * 8, v * 8) - 0.5) * 1.3, plates = Math.abs(((u * 7 + bend + b(u * 16, v * 16) * 0.5) % 1 + 1) % 1 - 0.5) * 2, breaks = Math.abs(b(u * 16 + 5, v * 16) * 2 - 1);
    h[y * S + x] = sstep(0.08, 0.62, plates) * (0.72 + 0.28 * sstep(0.04, 0.3, breaks)) * 0.8 + c(u * 64, v * 64) * 0.2;
  }
  const at = (x, y) => h[((y + S) % S) * S + (x + S) % S], N = new Uint8Array(S * S * 4), C = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, dx = (at(x - 1, y) - at(x + 1, y)) * 2.4, dy = (at(x, y - 1) - at(x, y + 1)) * 2.4, l = Math.hypot(dx, dy, 1), t = at(x, y), g = a(x / S * 8 + 3, y / S * 8);
    N[i] = (dx / l * 0.5 + 0.5) * 255; N[i + 1] = (dy / l * 0.5 + 0.5) * 255; N[i + 2] = (1 / l * 0.5 + 0.5) * 255; N[i + 3] = 255;
    C[i] = 58 + t * 92 + g * 12; C[i + 1] = 47 + t * 80 + g * 16; C[i + 2] = 38 + t * 66 + g * 8; C[i + 3] = 255; }
  const tex = (d, srgb) => { const m = new THREE.DataTexture(d, S, S); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.magFilter = THREE.LinearFilter; m.minFilter = THREE.LinearMipmapLinearFilter; m.generateMipmaps = true; m.anisotropy = 4; if (srgb) m.colorSpace = THREE.SRGBColorSpace; m.needsUpdate = true; return m; };
  return { map: tex(C, true), normal: tex(N, false) };
}

function leafMap(S = 512, cut = 0.5) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true }), R = rngOf(77);
  g.translate(S / 2, S / 2); g.lineCap = 'round';
  const leaf = (x, y, a, l, w, shade) => { g.save(); g.translate(x, y); g.rotate(a);
    for (const s of [-1, 1]) { const k = shade * (s > 0 ? 1.1 : 0.9); g.fillStyle = `rgb(${72 * k | 0},${104 * k | 0},${40 * k | 0})`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, s * w, l * 0.7, s * w * 0.9, l, 0); g.closePath(); g.fill(); }
    g.strokeStyle = `rgba(${150 * shade | 0},${168 * shade | 0},${92 * shade | 0},.75)`; g.lineWidth = S * 0.0022; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.94, 0); g.stroke(); g.restore(); };
  for (let layer = 0; layer < 3; layer++) for (let t = 0; t < 9; t++) {
    const a = t / 9 * TAU + layer * 0.7 + (R() - 0.5) * 0.9, L = S * (0.19 + R() * 0.12), px = (R() - 0.5) * S * 0.30, py = (R() - 0.5) * S * 0.30; g.save(); g.translate(px, py); g.strokeStyle = '#3f3a22'; g.lineWidth = S * 0.004; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.stroke();
    for (let k = 1; k <= 5; k++) { const d = L * (0.2 + k * 0.165); for (const s of [-1, 1]) leaf(Math.cos(a) * d, Math.sin(a) * d, a + s * (0.95 - k * 0.09) + (R() - 0.5) * 0.4, S * (0.058 + R() * 0.026), S * 0.0165 * (0.85 + R() * 0.4), 0.62 + layer * 0.17 + R() * 0.24); }
    leaf(Math.cos(a) * L, Math.sin(a) * L, a + (R() - 0.5) * 0.3, S * 0.072, S * 0.018, 0.78 + layer * 0.14); g.restore();
  }
  // hand-made mip chain: colour spreads under the transparent parts (no dark rims) and every level keeps the same leaf coverage (no thinning far away)
  let src = g.getImageData(0, 0, S, S).data, w = S; const levels = [], lvl0 = new Uint8Array(S * S * 4); let covered = 0;
  for (let i = 0; i < S * S; i++) { const a = src[i * 4 + 3]; lvl0[i * 4] = a ? src[i * 4] : 66; lvl0[i * 4 + 1] = a ? src[i * 4 + 1] : 94; lvl0[i * 4 + 2] = a ? src[i * 4 + 2] : 38; lvl0[i * 4 + 3] = a; if (a > cut * 255) covered++; }
  const goal = covered / (S * S); levels.push({ data: lvl0, width: S, height: S }); let last = Float32Array.from(lvl0);
  while (w > 1) { const n = w >> 1, f = new Float32Array(n * n * 4), o = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let r = 0, gg = 0, b = 0, a = 0, W = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((y * 2 + j) * w + x * 2 + i) * 4, m = last[k + 3] + 1; r += last[k] * m; gg += last[k + 1] * m; b += last[k + 2] * m; a += last[k + 3]; W += m; } const k = (y * n + x) * 4; f[k] = r / W; f[k + 1] = gg / W; f[k + 2] = b / W; f[k + 3] = a / 4; }
    let lo = 0.2, hi = 6; for (let t = 0; t < 14; t++) { const m = (lo + hi) / 2; let c = 0; for (let i = 0; i < n * n; i++) if (f[i * 4 + 3] * m > cut * 255) c++; if (c / (n * n) < goal) lo = m; else hi = m; }
    for (let i = 0; i < n * n * 4; i++) o[i] = i % 4 === 3 ? Math.min(255, f[i] * (n < 4 ? 1 : hi)) : f[i];
    levels.push({ data: o, width: n, height: n }); last = f; w = n; }
  const m = new THREE.DataTexture(lvl0, S, S); m.mipmaps = levels; m.generateMipmaps = false; m.magFilter = THREE.LinearFilter; m.minFilter = THREE.LinearMipmapLinearFilter; m.anisotropy = 4; m.colorSpace = THREE.SRGBColorSpace; m.needsUpdate = true; return m;
}

/* ------------------------------------------------------------------ materials */
const WIND_PARS = 'attribute vec2 aWind;\nuniform float uTime, uWind;\n';
const WIND = (leaf) => `#include <begin_vertex>
  { vec3 at = vec3(0.);
  #ifdef USE_INSTANCING
    at = instanceMatrix[3].xyz;
  #endif
    float ph = dot(at.xz, vec2(.13, .17)), gust = .6 + .4 * sin(uTime * .37 + ph * .5);
    vec2 push = vec2(sin(uTime * .9 + ph) + .45 * sin(uTime * 2.1 + ph * 1.7), .7 * cos(uTime * .75 + ph * 1.3)) * aWind.x * .11 * gust;
    transformed.xz += push * uWind;
    ${leaf ? 'transformed += normal * sin(uTime * 3.1 + aWind.y * 4. + ph) * .022 * gust * uWind; transformed.y += sin(uTime * 2.3 + aWind.y * 3.) * .014 * uWind;' : ''} }`;

/** what stands right in front of the lens dissolves, so a trunk never hides you. value: metres, 0 in first person */
export const lens = { value: 3 };
export function clearLens(m) {
  if (m.userData.clear) return m; m.userData.clear = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => { was?.call(m, s, r); s.uniforms.uLens = lens; s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uLens;\nvoid main() {\n  if (uLens > 0.) { float nd = length(vViewPosition); if (nd < uLens && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > smoothstep(uLens * .55, uLens, nd)) discard; }`); };
  m.customProgramCacheKey = () => (key ? key() : '') + 'lens'; return m;
}
export function treeMaterials() {
  const uTime = { value: 0 }, uWind = { value: 1 }, bark = barkMaps(), map = leafMap();
  const wood = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normal, roughness: 0.93, metalness: 0 });
  wood.normalScale.set(0.9, 0.9);
  wood.onBeforeCompile = (s) => { s.uniforms.uTime = uTime; s.uniforms.uWind = uWind; s.vertexShader = WIND_PARS + s.vertexShader.replace('#include <begin_vertex>', WIND(false)); };
  wood.customProgramCacheKey = () => 'lt-bark';

  const leaves = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.74, metalness: 0, envMapIntensity: 0.8 });
  leaves.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime; s.uniforms.uWind = uWind; s.vertexShader = WIND_PARS + s.vertexShader.replace('#include <begin_vertex>', WIND(true));
    s.fragmentShader = s.fragmentShader
      // both faces of a card share the crown's outward normal
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // light through the leaf uses the light colour after shadowing, so a tree in a building's shade does not glow
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
          RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
          reflectedLight.directSpecular *= .22;                       // a crown is thousands of small leaves, not one shiny ball
          float away = saturate( .35 - dot( geometryNormal, directLight.direction ) * .65 ), into = pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 2.5 );
          reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor * vec3( 1.25, 1.35, .55 ) ) * ( away * .45 + into * 1.5 );
          reflectedLight.indirectDiffuse += BRDF_Lambert( material.diffuseColor * vec3( 1.2, 1.3, .5 ) ) * into * .9;   // glow that still reaches the shaded side
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Leaf`);
  };
  leaves.defines = { ...leaves.defines, WRAPS: 'true' };
  leaves.customProgramCacheKey = () => 'lt-leaf';
  for (const m of [wood, leaves]) { m.userData.uTime = uTime; m.userData.uWind = uWind; }
  return { wood, leaves };
}
