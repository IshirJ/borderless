// rocks.js - rocks carved out of a small voxel grid, skinned with surface nets, then simplified by quadric edge collapse.
// makeRock() takes tens of ms: make a handful of variants at load and instance them. Origin is on the ground, with the bottom slightly buried.
import * as THREE from 'three';

const rngOf = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const mix = (a, b, t) => a + (b - a) * t, sm = (t) => t * t * (3 - 2 * t);
function noise3(seed) { const h = (x, y, z) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed + 7, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  return (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), p = (a, b) => mix(h(i, j + a, k + b), h(i + 1, j + a, k + b), u); return mix(mix(p(0, 0), p(1, 0), v), mix(p(0, 1), p(1, 1), v), w) * 2 - 1; }; }

export function makeRock({ seed = 1, size = 2, detail = 'near' } = {}) {
  const R = rngOf(seed), N = noise3(seed), E = [0.46, 0.30 + R() * 0.10, 0.34 + R() * 0.10], n = 22, span = 1.3, cell = span / n;

  /* ---- density, in units of the rock's width: positive inside */
  const planes = Array.from({ length: 11 }, (_, i) => { const a = (i / 11 + R() * 0.12) * Math.PI * 2, y = i % 3 === 0 ? 0.55 + R() * 0.4 : (R() - 0.35) * 0.7, s = Math.sqrt(Math.max(0, 1 - y * y)), v = [Math.cos(a) * s, y, Math.sin(a) * s]; return [...v, Math.hypot(v[0] * E[0], v[1] * E[1], v[2] * E[2]) * (0.58 + R() * 0.24)]; });
  const tilt = (R() - 0.5) * 0.9, beds = 9 + R() * 5;
  const density = (x, y, z) => {
    let d = 1.2 * (1.22 - Math.hypot(x / E[0], y / E[1], z / E[2]));
    for (const p of planes) d = Math.min(d, p[3] - (x * p[0] + y * p[1] + z * p[2]));                       // clean breaks
    d += N(x * 3.2, y * 3.2, z * 3.2) * 0.022 + N(x * 7.5, y * 7.5, z * 7.5) * 0.010;                       // lumps, then grain
    const bed = Math.abs(((y + x * tilt * 0.4 + N(x * 2, y * 2, z * 2) * 0.05) * beds % 1 + 1) % 1 - 0.5) * 2; d -= Math.max(0, 0.32 - bed) * 0.035;      // softer layers wash out
    const crack = Math.abs(N(x * 2.3 + 9, y * 1.4, z * 2.3)); d -= Math.max(0, 0.10 - crack) * 0.42;        // joints
    return d;
  };

  /* ---- surface nets */
  const g = n + 1, F = new Float32Array(g * g * g), id = (i, j, k) => (k * g + j) * g + i, w = (i) => (i / n - 0.5) * span;
  for (let k = 0; k < g; k++) for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) F[id(i, j, k)] = i && j && k && i < n && j < n && k < n ? density(w(i), w(j), w(k)) : -1;
  const cv = new Int32Array(n * n * n).fill(-1), V = [], tri = [], ci = (i, j, k) => (k * n + j) * n + i;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    const edge = (a, b, c0, d, e, f) => { const p = F[id(i + a, j + b, k + c0)], q = F[id(i + d, j + e, k + f)]; if (p > 0 === q > 0) return; const t = p / (p - q); sx += a + (d - a) * t; sy += b + (e - b) * t; sz += c0 + (f - c0) * t; c++; };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    if (c) { cv[ci(i, j, k)] = V.length; V.push([w(i) + sx / c * cell, w(j) + sy / c * cell, w(k) + sz / c * cell]); }
  }
  const quad = (a, b, c, d, flip) => { if (flip) tri.push([a, c, b], [a, d, c]); else tri.push([a, b, c], [a, c, d]); };
  for (let k = 1; k < n; k++) for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    const p = F[id(i, j, k)] > 0;
    if (p !== F[id(i + 1, j, k)] > 0) quad(cv[ci(i, j - 1, k - 1)], cv[ci(i, j, k - 1)], cv[ci(i, j, k)], cv[ci(i, j - 1, k)], !p);
    if (p !== F[id(i, j + 1, k)] > 0) quad(cv[ci(i - 1, j, k - 1)], cv[ci(i - 1, j, k)], cv[ci(i, j, k)], cv[ci(i, j, k - 1)], !p);
    if (p !== F[id(i, j, k + 1)] > 0) quad(cv[ci(i - 1, j - 1, k)], cv[ci(i, j - 1, k)], cv[ci(i, j, k)], cv[ci(i - 1, j, k)], !p);
  }
  // keep only the biggest piece: erosion can cut crumbs loose
  { const up = V.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (const t of tri) { up[find(t[0])] = find(t[1]); up[find(t[1])] = find(t[2]); } const c = new Map(); for (const t of tri) { const r = find(t[0]); c.set(r, (c.get(r) || 0) + 1); } const best = [...c].sort((a, b) => b[1] - a[1])[0][0]; for (let i = tri.length - 1; i >= 0; i--) if (find(tri[i][0]) !== best) tri.splice(i, 1); }

  const T = simplify(V, tri, detail === 'far' ? 112 : 860);

  /* ---- scale to size, sit it in the ground, smooth normals */
  const used = new Map(), pos = [], idx = []; let lo = 1e9, wide = 0;
  for (const t of T) for (const v of t) { lo = Math.min(lo, V[v][1]); wide = Math.max(wide, Math.abs(V[v][0]) * 2, Math.abs(V[v][2]) * 2); }
  const S = size / wide, drop = lo * S + size * 0.07;
  for (const t of T) for (const v of t) { if (!used.has(v)) { used.set(v, pos.length / 3); pos.push(V[v][0] * S, V[v][1] * S - drop, V[v][2] * S); } idx.push(used.get(v)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox(); return geo;
}

/* Quadric edge collapse. Collapses the cheapest edges first, in rounds, and refuses any that would fold or pinch the surface. */
function simplify(V, tri, target) {
  const Q = V.map(() => new Float64Array(10)), quadric = (q, a, b, c, d, k) => { q[0] += a * a * k; q[1] += a * b * k; q[2] += a * c * k; q[3] += a * d * k; q[4] += b * b * k; q[5] += b * c * k; q[6] += b * d * k; q[7] += c * c * k; q[8] += c * d * k; q[9] += d * d * k; };
  const cross = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  for (const t of tri) { const [a, b, c] = t.map((i) => V[i]), m = cross(a, b, c), l = Math.hypot(...m) || 1e-12, x = m[0] / l, y = m[1] / l, z = m[2] / l, d = -(x * a[0] + y * a[1] + z * a[2]); for (const i of t) quadric(Q[i], x, y, z, d, l); }
  const err = (q, p) => { const [x, y, z] = p; return q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]; };
  let T = tri;
  for (let round = 0; round < 60 && T.length > target; round++) {
    const at = new Map(), near = new Map(), put = (m, k, v) => { let s = m.get(k); if (!s) m.set(k, s = new Set()); s.add(v); };
    T.forEach((t, i) => { for (let k = 0; k < 3; k++) { put(at, t[k], i); put(near, t[k], t[(k + 1) % 3]); put(near, t[k], t[(k + 2) % 3]); } });
    const E = [], q = new Float64Array(10);
    for (const [a, s] of near) for (const b of s) if (a < b) { for (let i = 0; i < 10; i++) q[i] = Q[a][i] + Q[b][i]; const m = [0, 1, 2].map((i) => (V[a][i] + V[b][i]) / 2); let p = m, e = err(q, m); for (const c of [V[a], V[b]]) { const r = err(q, c); if (r < e) { e = r; p = c; } } E.push([e + 1e-7 * ((V[a][0] - V[b][0]) ** 2 + (V[a][1] - V[b][1]) ** 2 + (V[a][2] - V[b][2]) ** 2), a, b, p]); }
    E.sort((x, y) => x[0] - y[0]);
    const locked = new Set(), dead = new Set(), to = new Map(); let left = T.length, tried = 0; const limit = Math.max(24, E.length * 0.25);
    for (const [, a, b, p] of E) {
      if (left <= target || ++tried > limit && to.size) break; if (locked.has(a) || locked.has(b)) continue;
      let shared = 0; for (const v of near.get(a)) if (near.get(b).has(v)) shared++; if (shared !== 2) continue;
      let ok = true; for (const v of [a, b]) for (const i of at.get(v)) { const t = T[i]; if (t.includes(a) && t.includes(b)) continue; const o = t.map((k) => V[k]), n = t.map((k) => k === v ? p : V[k]), c0 = cross(...o), c1 = cross(...n), l0 = Math.hypot(...c0), l1 = Math.hypot(...c1); if (l1 < 1e-9 || c0[0] * c1[0] + c0[1] * c1[1] + c0[2] * c1[2] < 0.25 * l0 * l1) { ok = false; break; } }
      if (!ok) continue;
      for (const v of near.get(a)) locked.add(v); for (const v of near.get(b)) locked.add(v); locked.add(a).add(b);
      for (const i of at.get(a)) if (T[i].includes(b)) dead.add(i);
      V[a] = [...p]; for (let i = 0; i < 10; i++) Q[a][i] += Q[b][i]; to.set(b, a); left -= 2;
    }
    if (!to.size) break;
    T = T.filter((_, i) => !dead.has(i)).map((t) => t.map((v) => to.has(v) ? to.get(v) : v));
  }
  return T;
}

/* ------------------------------------------------------------------ material: one small texture, projected from three sides in world space */
function stoneMap(S = 256) {
  const R = rngOf(5), layer = (n) => { const g = Float32Array.from({ length: n * n }, () => R()); return (u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = sm(x - i), b = sm(y - j), at = (p, q) => g[(q % n) * n + p % n]; return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b); }; };
  const L = [layer(6), layer(14), layer(32), layer(80), layer(9)], h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, pit = layer2(L[2](u, v)), crack = Math.abs(L[4](u, v) * 2 - 1); h[y * S + x] = L[0](u, v) * 0.34 + L[1](u, v) * 0.26 + L[2](u, v) * 0.14 + L[3](u, v) * 0.10 - pit * 0.2 - Math.max(0, 0.035 - crack) * 1.6 * L[1](u + 0.37, v) + 0.08; }
  function layer2(v) { return Math.max(0, 0.3 - v) * 2.4; }
  const at = (x, y) => h[((y + S) % S) * S + (x + S) % S], d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; d[i] = 127.5 + Math.max(-1, Math.min(1, (at(x - 1, y) - at(x + 1, y)) * 3.4)) * 127; d[i + 1] = 127.5 + Math.max(-1, Math.min(1, (at(x, y - 1) - at(x, y + 1)) * 3.4)) * 127; d[i + 2] = Math.max(0, Math.min(255, at(x, y) * 255)); d[i + 3] = L[1](x / S, y / S) * 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** base: the height that counts as the ground at the foot of the rocks */
export function rockMaterial({ waterline = 0.4, base = 0 } = {}) {
  const uRock = { value: stoneMap() }, uWaterline = { value: waterline }, uBase = { value: base }, m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRock = uRock; s.uniforms.uWaterline = uWaterline; s.uniforms.uBase = uBase;
    s.vertexShader = 'varying vec3 vRockP, vRockN;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 rp = vec4( transformed, 1. ); vec3 rn = normal;
      #ifdef USE_INSTANCING
        rp = instanceMatrix * rp; rn = mat3( instanceMatrix ) * rn;
      #endif
        vRockP = ( modelMatrix * rp ).xyz; vRockN = mat3( modelMatrix ) * rn; }`);
    s.fragmentShader = 'varying vec3 vRockP, vRockN;\nuniform sampler2D uRock; uniform float uWaterline, uBase;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 rN = normalize( vRockN ), rW = pow( abs( rN ), vec3( 5. ) ); rW /= rW.x + rW.y + rW.z;
        vec3 rP = vRockP * .62; vec4 rX = texture2D( uRock, rP.zy ), rY = texture2D( uRock, rP.xz ), rZ = texture2D( uRock, rP.xy );
        float rH = rX.b * rW.x + rY.b * rW.y + rZ.b * rW.z, rA = rX.a * rW.x + rY.a * rW.y + rZ.a * rW.z, rBig = texture2D( uRock, vRockP.xz * .071 + ( vRockP.y - uBase ) * .05 ).a;
        vec3 rock = mix( vec3( .085, .076, .066 ), vec3( .300, .268, .225 ), smoothstep( .10, .70, rH ) );
        rock *= mix( vec3( .82, .88, .95 ), vec3( 1.14, 1.02, .88 ), rBig ) * ( .86 + .28 * rA );
        rock = mix( rock, rock * vec3( 1.22, 1.16, .98 ) + .02, smoothstep( .45, .95, rN.y ) * .55 );                                        // sun-bleached tops
        float edge = ( vRockP.y - uBase ) + ( rA - .5 ) * .34 + ( rBig - .5 ) * .22, wet = 1. - smoothstep( uWaterline - .06, uWaterline + .10, edge );
        rock = mix( rock, rock * vec3( .27, .30, .28 ), wet ); rock = mix( rock, vec3( .040, .052, .026 ), wet * smoothstep( .5, .8, rA ) * .5 * ( 1. - smoothstep( .0, .5, edge ) ) );   // weed in the splash zone
        float sand = smoothstep( .50, .80, rN.y + ( .45 - rH ) * .7 ) * ( 1. - smoothstep( .35, 1.15, ( vRockP.y - uBase ) + ( rA - .5 ) * .6 ) );
        sand = max( sand, ( 1. - smoothstep( .02, .16, ( vRockP.y - uBase ) + ( rA - .5 ) * .12 ) ) * .9 );                                             // drifted against the foot
        diffuseColor.rgb *= mix( rock, vec3( .52, .41, .27 ) * ( .88 + .24 * rA ) * mix( 1., .62, wet ), sand );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( .94 - .16 * rH, .30 + .22 * rH, wet ), mix( .97, .72, wet ), sand );')
      .replace('#include <normal_fragment_maps>', `
        { float k = 1.15 * ( 1. - sand * .75 ); vec2 a = ( rX.rg * 2. - 1. ) * k, b = ( rY.rg * 2. - 1. ) * k, c = ( rZ.rg * 2. - 1. ) * k;
          vec3 wn = normalize( rN + vec3( 0., a.y, a.x ) * rW.x + vec3( b.x, 0., b.y ) * rW.y + vec3( c.x, c.y, 0. ) * rW.z );
          normal = normalize( ( viewMatrix * vec4( wn, 0. ) ).xyz ); }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= .62 + .38 * smoothstep( .05, .5, rH ); reflectedLight.indirectDiffuse *= .7 + .3 * smoothstep( 0., .5, ( vRockP.y - uBase ) );');
  };
  m.customProgramCacheKey = () => 'lt-rock';
  return m;
}
