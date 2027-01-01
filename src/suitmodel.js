// SUITMODEL - forge(): the tools that cut plates and cloth round the player's own skeleton (heromodels.js uses them too), and buildSuit(): the Breakwater suit itself, a fitted undersuit and about two hundred bevelled plates, modelled in centimetres round the player's own skeleton and drawn as one skinned mesh.
// Design space: x = the wearer's left, y = up from the sole, z = forward, zero under the pelvis. The left half is modelled, the right half is its mirror.
import * as THREE from 'three';

const V3 = THREE.Vector3, V = (x, y, z) => new V3(x, y, z), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const RAD = Math.PI / 180;
// colour, metalness, roughness, clear coat, glow
const BASE = {
  main: ['#285f73', .86, .26, 1, 0], deep: ['#173c4a', .86, .29, 1, 0], pale: ['#cdd3d2', .7, .26, .8, 0], gun: ['#69737a', .97, .33, 0, 0], dark: ['#1b1f22', .7, .5, 0, 0],
  mark: ['#e4701c', .15, .4, 1, 0], under: ['#14181b', .1, .72, 0, 0], glass: ['#0a1a22', .9, .07, 1, 0], glow: ['#8fe9ff', 0, .5, 0, 1],
};
/** the finishes of the Breakwater suit: only what differs from the first coat; eye is the light of the visor */
export const FINISHES = {
  tidewater: { name: 'Deep teal and copper', eye: [1.5, .82, .26], main: ['#0c5257', .9, .2, 1, 0], deep: ['#07292e', .9, .24, 1, 0], pale: ['#bd6636', 1, .2, .7, 0], gun: ['#56645f', .97, .33, 0, 0], mark: ['#e9b98c', 1, .24, .6, 0], glow: ['#ffc070', 0, .5, 0, 1] },
  seaglass: { name: 'Basalt and sea-glass', eye: [.5, 1.35, .8], main: ['#2f3a38', .8, .34, .7, 0], deep: ['#1a2221', .8, .4, .5, 0], pale: ['#7fc4a2', .55, .16, 1, 0], gun: ['#46504c', .97, .36, 0, 0], mark: ['#d8efc9', .4, .2, 1, 0], glow: ['#b4ffcf', 0, .5, 0, 1] },
  lifeboat: { name: 'Lifeboat yellow and cream', eye: [.4, 1.1, 1.2], main: ['#e07f14', .5, .24, 1, 0], deep: ['#17324a', .8, .26, 1, 0], pale: ['#efe6d2', .2, .26, 1, 0], gun: ['#7d8890', .97, .3, 0, 0], mark: ['#17324a', .4, .35, 1, 0], glow: ['#b8f4ff', 0, .5, 0, 1] },
  nightfish: { name: 'Plum and pewter', eye: [.75, 1.4, .3], main: ['#3d1c44', .88, .2, 1, 0], deep: ['#1d0f24', .85, .24, 1, 0], pale: ['#a7a39a', 1, .28, .4, 0], gun: ['#57525a', .97, .32, 0, 0], mark: ['#cfe07a', .3, .3, 1, 0], glow: ['#dcff8a', 0, .5, 0, 1] },
  original: { name: 'First coat, harbour blue', eye: [.35, 1.05, 1.35] },
};
const HUES = Object.keys(BASE);
const DET = { none: 0, seam: 1, vent: 2, weave: 3, rib: 4, crest: 5, glass: 6, plain: 7 };

/** everything needed to cut armour or a costume round the player's skeleton; seal() turns it into one skinned mesh and lets the building arrays go */
export function forge(player, paints = BASE) {
  const joints = player.joints, bone = (n) => joints['Bip01_' + n]; let host = null; player.object3D.traverse((o) => { if (o.isSkinnedMesh && (!host || o.skeleton.bones.length > host.skeleton.bones.length)) host = o; });
  const sk = host.skeleton, restM = (n) => new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(bone(n))]).invert(), at = (n) => V().setFromMatrixPosition(restM(n));
  const up = at('Head').sub(at('Pelvis')).normalize(), left = at('L_UpperArm').sub(at('R_UpperArm')); left.addScaledVector(up, -left.dot(up)).normalize(); const front = V().crossVectors(left, up), cm = at('Head').distanceTo(at('L_Foot')) / 150;
  const O = at('Pelvis'); O.addScaledVector(up, Math.min(at('L_Toe0').dot(up), at('R_Toe0').dot(up)) - O.dot(up)); const D2B = new THREE.Matrix4().makeBasis(left.clone().multiplyScalar(cm), up.clone().multiplyScalar(cm), front.clone().multiplyScalar(cm)).setPosition(O), B2D = D2B.clone().invert();
  const J = (n) => at(n).applyMatrix4(B2D);      // a joint in design space

  /* ---- bones: the player's own, plus a few of ours for the parts that move by themselves ---- */
  const bones = [], inverses = [], slot = new Map(), extra = {};
  function use(n) { if (!slot.has(n)) { slot.set(n, bones.length); bones.push(bone(n)); inverses.push(sk.boneInverses[sk.bones.indexOf(bone(n))]); } return slot.get(n); }
  /** a new bone at `pos` (design space) under `parent`; follow = [bone, share]: turns with that bone by a share of its bend, so a knee or shoulder cap sits half way */
  function own(name, parent, pos, follow = null) {
    const b = new THREE.Bone(), pm = restM(parent), w = new THREE.Matrix4().copy(D2B).setPosition(pos.clone().applyMatrix4(D2B)), local = pm.clone().invert().multiply(w); local.decompose(b.position, b.quaternion, b.scale); b.name = 'suit_' + name; bone(parent).add(b);
    b.userData.p0 = b.position.clone(); b.userData.q0 = b.quaternion.clone(); slot.set(name, bones.length); bones.push(b); inverses.push(w.clone().invert()); extra[name] = b;
    if (follow) { const [n, share] = follow, src = bone(n), rest0 = pm.clone().invert().multiply(restM(n)), r0 = new THREE.Quaternion().setFromRotationMatrix(rest0).invert(), one = new THREE.Quaternion(), q = new THREE.Quaternion(), base = b.updateMatrixWorld;
      const settle = () => { q.copy(src.quaternion).multiply(r0); one.identity().slerp(q, share); b.quaternion.copy(one).multiply(b.userData.q0); };
      b.updateMatrixWorld = function (f) { settle(); this.matrixWorldNeedsUpdate = true; base.call(this, f); }; b.userData.settle = settle; }
    return b;
  }
  const mirror = (p) => V(-p.x, p.y, p.z);

  /* ---- mesh store ---- */
  let S = { pos: [], nor: [], hue: [], p: [], d: [], c: [], v: [], si: [], sw: [], idx: [], n: 0 }, stats = { plates: 0 }, lockAt = []; let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  /** hard edges stay hard: corners sharper than `crease` get their own normals */
  function emit(vs, fs, { paint = 'main', det = 'none', bone: bn, weights = null, order = .5, crease = 24, from = null, mirrored = false }) {
    const hue = HUES.indexOf(paint), r = rnd(), armed = /Fore|Hand|Finger|Elb/.test(bn) ? 1 : 0, P = vs.map((v) => (mirrored ? mirror(v.p) : v.p)), F = mirrored ? fs.map(([a, b, c]) => [a, c, b]) : fs, N = [], a = V(), b = V(), cosC = Math.cos(crease * RAD), by = P.map(() => []);
    F.forEach((f, i) => { const n = V().crossVectors(a.subVectors(P[f[1]], P[f[0]]), b.subVectors(P[f[2]], P[f[0]])), L = n.length(); N.push({ n: L > 1e-9 ? n.clone().divideScalar(L) : V(), w: L }); for (const k of f) by[k].push(i); });
    const c = V(); for (const p of P) c.add(p); c.divideScalar(P.length || 1); const dir = from ? from.clone() : c.clone().sub(V(0, clamp(c.y, 30, 160), 0)).normalize(); if (mirrored && from) dir.x *= -1; if (dir.lengthSq() < .1) dir.set(0, 0, 1); const cb = c.clone().applyMatrix4(D2B), db = dir.transformDirection(D2B), n = V(), q = V(), memo = new Map(), ids = [];
    for (let fi = 0; fi < F.length; fi++) { if (N[fi].w < 1e-9) { ids.push(null); continue; } ids.push(F[fi].map((k) => {
      n.set(0, 0, 0); for (const j of by[k]) if (N[j].n.dot(N[fi].n) > cosC) n.addScaledVector(N[j].n, N[j].w); n.normalize(); const key = `${k},${Math.round(n.x * 50)},${Math.round(n.y * 50)},${Math.round(n.z * 50)}`; if (memo.has(key)) return memo.get(key);
      const o = vs[k]; q.copy(P[k]).applyMatrix4(D2B); S.pos.push(q.x, q.y, q.z); q.copy(n).transformDirection(D2B); S.nor.push(q.x, q.y, q.z); S.hue.push(hue); S.p.push(...(o.uv || [9, 9, 18, 18])); S.d.push(DET[det], order, r, armed); S.c.push(cb.x, cb.y, cb.z); S.v.push(db.x, db.y, db.z);
      const w = weights ? weights(P[k]) : [[bn, 1]]; for (let i = 0; i < 4; i++) { S.si.push(w[i] ? idOf(w[i][0]) : 0); S.sw.push(w[i] ? w[i][1] : 0); } memo.set(key, S.n); return S.n++; })); }
    for (const t of ids) if (t) S.idx.push(...t); stats.plates++; if (order >= 0) lockAt.push(order, idOf(bn), cb.x, cb.y, cb.z);
  }
  const idOf = (n) => (slot.has(n) ? slot.get(n) : use(n)), side = (n, s) => (n[0] === '*' ? s + n.slice(1) : n);
  const both = (vs, fs, o) => { if (o.bone[0] === '*') { emit(vs, fs, { ...o, bone: side(o.bone, 'L') }); emit(vs, fs, { ...o, bone: side(o.bone, 'R'), mirrored: true }); } else { emit(vs, fs, o); if (o.twin) emit(vs, fs, { ...o, mirrored: true }); } };

  /* ---- a body part as a smooth tube: rows of [t, lateral, medial, front, back] ---- */
  function tube(A, B, rows, { n = 2.3, lat = V(1, 0, 0), abs = false } = {}) {
    const ax = B.clone().sub(A), len = abs ? 1 : ax.length(); ax.normalize(); const e1 = lat.clone().addScaledVector(ax, -lat.dot(ax)).normalize(), e2 = V().crossVectors(e1, ax).normalize(); if (e2.z < 0) e2.negate();
    const k = rows.length, val = (t, c) => { let i = 0; while (i < k - 2 && t > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h), z = rows[Math.max(0, i - 1)], y = rows[Math.min(k - 1, i + 2)], m0 = (b[c] - z[c]) / (b[0] - z[0]) * h, m1 = (y[c] - a[c]) / (y[0] - a[0]) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * m1; };
    const base = (a, t, o) => { const s = Math.sin(a), c = Math.cos(a), w = (x) => Math.sign(x) * Math.abs(x) ** (2 / n), x = w(s) * Math.max(.05, val(t, s > 0 ? 1 : 2)), z = w(c) * Math.max(.05, val(t, c > 0 ? 3 : 4)) + (rows[0].length > 5 ? val(t, 5) : 0); return o.copy(A).addScaledVector(ax, abs ? t - A.dot(ax) : t * len).addScaledVector(e1, x).addScaledVector(e2, z); };
    const p1 = V(), p2 = V(), p3 = V(), p4 = V(), mid = V(), dt = abs ? .3 : .3 / len;
    return { len, ax, e1, e2, at(deg, t, off = 0) { const a = deg * RAD, p = base(a, t, V()); if (!off) return p; base(a + .02, t, p1); base(a - .02, t, p2); base(a, t + dt, p3); base(a, t - dt, p4); const nn = p1.sub(p2).cross(p3.sub(p4)).normalize(); mid.copy(e1).multiplyScalar(Math.sin(a)).addScaledVector(e2, Math.cos(a)); if (nn.dot(mid) < -.05 || (nn.lengthSq() < .5)) nn.negate(); if (nn.lengthSq() < .5) nn.copy(mid); return p.addScaledVector(nn, off); } };
  }
  /** a bevelled plate on a tube. L and R: the side edges as [height 0..1, degrees]; T and B: how far the top and bottom edges move at u; c: cut corners in cm (bottom left, bottom right, top left, top right) */
  function plate(tb, o) {
    const { t0, t1, a0 = 0, a1 = 0, L = [[0, a0], [1, a0]], R = [[0, a1], [1, a1]], T = () => 0, B = () => 0, off = 1.4, bev = .32, crown = 0, ridge = 0, c = [0, 0, 0, 0], lift = 0 } = o, th = o.th ?? off + .35;
    const line = (K, v) => { let i = 0; while (i < K.length - 2 && v > K[i + 1][0]) i++; return mix(K[i][1], K[i + 1][1], clamp((v - K[i][0]) / (K[i + 1][0] - K[i][0]))); };
    const am = (line(L, .5) + line(R, .5)) / 2, H = tb.at(am, t0, off).distanceTo(tb.at(am, t1, off)); let W = 0; { const l = line(L, .5), r = line(R, .5); let q = tb.at(l, (t0 + t1) / 2, off); for (let i = 1; i <= 8; i++) { const p = tb.at(mix(l, r, i / 8), (t0 + t1) / 2, off); W += p.distanceTo(q); q = p; } }
    const deg = Math.abs(line(R, .5) - line(L, .5)) / W, sgn = Math.sign(line(R, .5) - line(L, .5)) || 1, cut = (v, bottom, top) => Math.max(0, bottom - v * H, top - (1 - v) * H) * deg * sgn;
    let nu = o.nu ?? clamp(Math.ceil(Math.max(W / 3.2, deg * W / 15)), 1, 12); if (ridge && nu % 2) nu++; const nv = o.nv ?? clamp(Math.ceil(H / 4.2), 1, 9), vs0 = new Set([0, 1]); for (let i = 1; i < nv; i++) vs0.add(i / nv); for (const q of c) if (q) { vs0.add(clamp(q / H, 0, .5)); } if (c[2] || c[3]) for (const q of c.slice(2)) if (q) vs0.add(clamp(1 - q / H, .5, 1)); for (const K of [L, R]) for (const [v] of K) vs0.add(v);
    const vv = [...vs0].sort((a, b) => a - b).filter((v, i, A) => !i || v - A[i - 1] > .015), nr = vv.length, bu = Math.min(.3, bev / W), bv = Math.min(.3, bev / H);
    const point = (u, v, e) => tb.at(mix(line(L, v) + cut(v, c[0], c[2]), line(R, v) - cut(v, c[1], c[3]), u), mix(t0, t1, v) + T(u) * v + B(u) * (1 - v), e), vs = [], fs = [], uv = (u, v) => [u * W, v * H, W, H];
    const grid = []; for (let j = 0; j < nr; j++) for (let i = 0; i <= nu; i++) { const u = mix(bu, 1 - bu, i / nu), v = mix(bv, 1 - bv, vv[j]); grid.push(vs.length); vs.push({ p: point(u, v, off + crown * Math.sin(Math.PI * u) * Math.sin(Math.PI * (.12 + .76 * v)) + ridge * (1 - Math.abs(2 * u - 1)) + lift * v), uv: uv(u, v) }); }
    const w = nu + 1; for (let j = 0; j < nr - 1; j++) for (let i = 0; i < nu; i++) { const q = j * w + i; fs.push([q, q + 1, q + w], [q + 1, q + w + 1, q + w]); }
    const rim = []; for (let i = 0; i < nu; i++) rim.push([i, 0]); for (let j = 0; j < nr - 1; j++) rim.push([nu, j]); for (let i = nu; i > 0; i--) rim.push([i, nr - 1]); for (let j = nr - 1; j > 0; j--) rim.push([0, j]);
    const r1 = vs.length; for (const [i, j] of rim) { const u = i / nu, v = vv[j], e = ridge * (1 - Math.abs(2 * u - 1)) + lift * v; vs.push({ p: point(u, v, off - bev + e), uv: uv(u, v) }, { p: point(u, v, off - th), uv: [-.6, -.6, W, H] }); }
    for (let k = 0; k < rim.length; k++) { const n = (k + 1) % rim.length, a = r1 + k * 2, b = r1 + n * 2, ga = rim[k][1] * w + rim[k][0], gb = rim[n][1] * w + rim[n][0]; fs.push([ga, a, gb], [gb, a, b], [a, a + 1, b], [b, a + 1, b + 1]); }
    const f = fs[(Math.floor((nr - 1) / 2) * nu) * 2], n = V().crossVectors(V().subVectors(vs[f[1]].p, vs[f[0]].p), V().subVectors(vs[f[2]].p, vs[f[0]].p)), out = tb.at(am, (t0 + t1) / 2, 2).sub(tb.at(am, (t0 + t1) / 2, 0)); if (n.dot(out) < 0) for (const t of fs) { const x = t[1]; t[1] = t[2]; t[2] = x; }
    both(vs, fs, { det: 'seam', from: out.normalize(), ...o });
  }
  /** a short bevelled cylinder: pivots, nozzles, bolts */
  function disc(C, axis, r, h, o = {}) {
    const n = o.sides ?? 12, x = V(0, 1, 0).cross(axis); if (x.lengthSq() < .05) x.set(1, 0, 0).cross(axis); x.normalize(); const y = V().crossVectors(axis, x), vs = [], fs = [], b = Math.min(.3, r * .25), rings = o.bowl ? [[r, 0], [r, h - b], [r - b, h], [r * .74, h], [r * .62, h - o.bowl]] : [[r, 0], [r, h - b], [r - b, h]];
    for (const [q, z] of rings) for (let i = 0; i < n; i++) { const a = (i + .5) / n * 2 * Math.PI; vs.push({ p: C.clone().addScaledVector(axis, z).addScaledVector(x, Math.cos(a) * q * (o.oval || 1)).addScaledVector(y, Math.sin(a) * q), uv: [z === h ? .25 : .02, 9, 18, 18] }); }
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = k * n; fs.push([a + i, a + j, a + n + i], [a + j, a + n + j, a + n + i]); } const m = vs.length, z = rings[rings.length - 1][1]; if (!o.open) { vs.push({ p: C.clone().addScaledVector(axis, z) }); for (let i = 0; i < n; i++) fs.push([m - n + i, m - n + (i + 1) % n, m]); }
    both(vs, fs, { paint: 'gun', det: 'none', from: axis.clone(), ...o });
  }
  /** a tapered block with bevelled edges; X, Y, Z are half sizes as vectors, taper shrinks the +Y end */
  function block(C, X, Y, Z, o = {}) {
    const vs = [], fs = [], tp = o.taper ?? 1, tz = o.taperZ ?? tp, b = o.bev ?? .22, lx = X.length(), ly = Y.length(), lz = Z.length(), P = (x, y, z) => C.clone().addScaledVector(X, x * (y > 0 ? tp : 1)).addScaledVector(Y, y).addScaledVector(Z, z * (y > 0 ? tz : 1)).addScaledVector(Z, y > 0 ? (o.shear || 0) : 0);
    const F = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]], bx = 1 - b / lx, by = 1 - b / ly, bz = 1 - b / lz, id = {}; const L = [bx, by, bz];
    const vert = (s, k) => { const key = s.join() + k; if (!(key in id)) { id[key] = vs.length; const q = s.map((v, i) => v * (i === k ? 1 : L[i])); vs.push({ p: P(...q), uv: [.5, 9, 18, 18] }); } return id[key]; }, quad = (a, b2, c, d) => fs.push([a, b2, c], [a, c, d]);
    for (let k = 0; k < 3; k++) for (const g of [1, -1]) { const u = (k + 1) % 3, w = (k + 2) % 3, s = (p, q) => { const r = [0, 0, 0]; r[k] = g; r[u] = p; r[w] = q; return vert(r, k); }; quad(s(-1, -1), s(1, -1), s(1, 1), s(-1, 1)); }
    for (let k = 0; k < 3; k++) { const u = (k + 1) % 3, w = (k + 2) % 3; for (const p of [1, -1]) for (const q of [1, -1]) { const s = (e, face) => { const r = [0, 0, 0]; r[k] = e; r[u] = p; r[w] = q; return vert(r, face); }; quad(s(-1, u), s(1, u), s(1, w), s(-1, w)); } }
    for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) fs.push([vert([x, y, z], 0), vert([x, y, z], 1), vert([x, y, z], 2)]);
    const a = V(), n = V(), m = V(); for (const t of fs) { n.crossVectors(a.subVectors(vs[t[1]].p, vs[t[0]].p), m.subVectors(vs[t[2]].p, vs[t[0]].p)); m.copy(vs[t[0]].p).add(vs[t[1]].p).add(vs[t[2]].p).divideScalar(3).sub(C); if (n.dot(m) < 0) { const x = t[1]; t[1] = t[2]; t[2] = x; } }
    both(vs, fs, { paint: 'gun', det: 'none', crease: 20, ...o });
  }
  /** the ball inside a joint, so a deep bend never opens a hole behind its pad */
  function ball(C, rad, o) { const vs = [], fs = [], n = 14, m = 9; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = j / m * Math.PI; vs.push({ p: V(Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)).multiplyScalar(rad * (j % 2 ? 1 : .965)).add(C), uv: [i / n * 20, j / m * 20, 20, 20] }); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; if (j) fs.push([a, b, b + n]); if (j < m - 1) fs.push([a, b + n, a + n]); } both(vs, fs, { paint: 'gun', det: 'none', order: .02, crease: 12, from: V(1, 0, 0), ...o }); }
  /** the soft layer: a closed tube whose skin is shared between bones */
  function skin(tb, t0, t1, rows, cols, weights, o = {}) {
    const vs = [], fs = [], L = tb.len === 1 ? 1 : tb.len; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const t = mix(t0, t1, j / rows), a = i / cols * 360 - 180; vs.push({ p: tb.at(a, t, o.off || 0), uv: [i / cols * 40, (t - t0) * L, 40, 90] }); }
    const w = cols + 1; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = j * w + i; fs.push([q, q + 1, q + w], [q + 1, q + w + 1, q + w]); }
    const f = fs[Math.floor(rows / 2) * cols * 2 + 1], n = V().crossVectors(V().subVectors(vs[f[1]].p, vs[f[0]].p), V().subVectors(vs[f[2]].p, vs[f[0]].p)), c = tb.at(-180 + 180 / cols, (t0 + t1) / 2, 2).sub(tb.at(-180 + 180 / cols, (t0 + t1) / 2, 0)); if (n.dot(c) < 0) for (const t of fs) { const x = t[1]; t[1] = t[2]; t[2] = x; }
    const go = (s, mir) => emit(vs, fs, { paint: 'under', det: 'weave', order: -1, crease: 180, ...o, mirrored: mir, bone: 'Pelvis', weights: (p) => weights(mir ? mirror(p) : p).map(([b, x]) => [side(b, s), x]) }); go('L', false); if (o.pair) go('R', true);
  }

  const share = (tb, A, up2, a, b, c, d, r0 = .1, r1 = .1) => (p) => { const t = p.clone().sub(A).dot(tb.ax) / tb.len, w0 = up2 ? .5 * smooth(r0, -r0, t) : 0, w1 = .5 * smooth(1 - r1, 1 + r1, t); const L = [[a, 1 - w0 - w1]]; if (w0) L.push([b, w0]); if (w1) L.push([c, w1]); return L; };
  /* ======================================================================== mesh and material */
  function seal(name) {
  // packed small: a phone holds this twice, once for the script and once for the graphics chip
  const g = new THREE.BufferGeometry(), n = S.n, set = (k, a) => g.setAttribute(k, a), flat = (T, size, from, step, scale) => { const o = new T(n * size); for (let i = 0; i < n; i++) for (let j = 0; j < step; j++) o[i * size + j] = Math.round(from[i * step + j] * scale); return new THREE.BufferAttribute(o, size, true); };
  set('position', new THREE.BufferAttribute(new Float32Array(S.pos), 3)); set('aC', new THREE.BufferAttribute(new Float32Array(S.c), 3)); set('normal', flat(Int16Array, 4, S.nor, 3, 32767)); set('aV', flat(Int8Array, 4, S.v, 3, 127)); set('aP', new THREE.Float16BufferAttribute(S.p, 4)); set('aD', new THREE.Float16BufferAttribute(S.d, 4));
  { const w = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { let sum = 0, big = 0; for (let j = 0; j < 4; j++) { const q = w[i * 4 + j] = Math.round(S.sw[i * 4 + j] * 65535); sum += q; if (q > w[i * 4 + big]) big = j; } w[i * 4 + big] += 65535 - sum; } set('skinWeight', new THREE.BufferAttribute(w, 4, true)); }      // must add up to exactly one: the world is kilometres wide
  set('skinIndex', new THREE.BufferAttribute(new Uint8Array(S.si), 4)); g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(S.idx) : new Uint16Array(S.idx), 1)); set('color', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); set('aM', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true));
  const hue = new Uint8Array(S.hue), tris = S.idx.length / 3, locks = new Float32Array(lockAt); S = null; lockAt.length = 0;
  const U = { uK: { value: 0 }, uBig: { value: 0 }, uGlow: { value: 1 }, uTime: { value: 0 }, uHot: { value: 0 }, uHide: { value: 0 }, uVeil: { value: 0 }, uWet: { value: 0 }, uEye: { value: new THREE.Color(.35, 1.05, 1.35) }, uUp: { value: up.clone() }, uMid: { value: V(0, 92, 0).applyMatrix4(D2B) }, uHeart: { value: V(0, 134, 10).applyMatrix4(D2B) } };
  /** new colours on the same metal */
  function repaint(over = {}) { const c = new THREE.Color(), col = g.attributes.color, m = g.attributes.aM, T = HUES.map((k) => { const [hex, me, ro, cc, gl] = over[k] || paints[k] || BASE[k]; c.set(hex); return [Math.sqrt(c.r) * 255, Math.sqrt(c.g) * 255, Math.sqrt(c.b) * 255, 255, me * 255, ro * 255, cc * 255, gl * 255].map(Math.round); }); for (let i = 0; i < n; i++) { const t = T[hue[i]]; for (let j = 0; j < 4; j++) { col.array[i * 4 + j] = t[j]; m.array[i * 4 + j] = t[4 + j]; } } col.needsUpdate = m.needsUpdate = true; if (over.eye) U.uEye.value.setRGB(...over.eye); }
  repaint(paints);
  // How a piece arrives (uK runs 0 to 1, each piece has its own turn): a fast curve in from anywhere round the wearer, a beat a hand's width off the body to line up, then it drives home. The face closes from close by. Orders above 1.5 are the outer armour, moved by uBig.
  const VERT = `attribute vec4 aM, aP, aD; attribute vec3 aC, aV; uniform float uK, uBig, uTime, uHide; uniform vec3 uUp, uMid; varying vec4 vM, vP; varying vec3 vD, vB; varying float vLock;
    vec3 spin(vec3 q, vec3 ax, float a){ float c=cos(a); return q*c+cross(ax,q)*sin(a)+ax*dot(ax,q)*(1.-c); }
    vec3 fly(vec3 p, out float lock){ lock=0.; if(aD.y<0.) return p; float big=step(1.4,aD.y), k=mix(uK,uBig,big), o=aD.y-1.5*big, s=o*.8, u=clamp((k-s)/.17,0.,1.); if(u<=0.) return aC; if(u>=1.&&k-s>.4) return p;
      lock=smoothstep(.9,1.,u)*exp(-max(0.,k-s-.17)*24.)*step(k,.9999); float r=1.-min(u/.64,1.), gap=1.-smoothstep(.76,.97,u), face=smoothstep(.885,.9,o)*(1.-big); r*=r*(1.-.82*face);
      vec3 q=spin(p-aC,normalize(aV.yzx+vec3(.2,.1,.3)),r*(3.+aD.z*5.)+gap*.12*(1.-face))*(1.-r*.5), c=aC-uMid; c+=normalize(aV+vec3(sin(aD.z*40.),cos(aD.z*27.),sin(aD.z*61.))*.45)*(r*175.+gap*mix(8.,4.,face)); c=spin(c,uUp,r*(aD.z>.5?2.4:-2.4)); return uMid+c+q; }`;
  const patch = (m, full) => { m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U, full ? {} : { uHide: { value: 0 } }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\n vM=aM; vP=aP; vD=aD.xyz; vB=position; transformed=fly(position,vLock); if(uHide>.5&&aD.w<.5) transformed=vec3(0.);').replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR_ALPHA\n vColor.rgb*=vColor.rgb;\n#endif');
    if (full) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vM, vP; varying vec3 vD, vB; varying float vLock; uniform float uGlow, uTime, uHot, uK, uVeil, uWet; uniform vec3 uEye, uHeart; float skinEdge=0.;
      float h1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float line(float d, float w, float a){ return 1.-smoothstep(w,w+a,abs(d)); }
      // x: height (groove negative), y: how dark, z: bolt
      vec3 detail(vec4 p, float k, float a){ vec2 e=min(p.xy,p.zw-p.xy); float d=min(e.x,e.y); vec3 o=vec3(0.); float fade=1.-smoothstep(.25,.9,a);
        if(k>.5&&k<1.5||k>4.5&&k<5.5){ float g=line(d-1.25,.05,a); vec2 c=e-vec2(2.1); float b=length(c), hs=step(6.,min(p.z,p.w));
          float cut=line(p.y-p.w*(.34+.3*vD.z),.05,a)*step(1.25,e.x)*step(8.,p.w); g=max(g*step(4.,min(p.z,p.w)),cut);
          o=vec3(-g,g,0.); float bolt=(1.-smoothstep(.42,.42+a,b))*hs; o.x+=bolt*(.6-line(c.x,.07,a)); o.y=max(o.y,(line(b-.5,.08,a))*hs); o.z=bolt; }
        else if(k>1.5&&k<2.5){ float in1=smoothstep(1.,1.+a,d), s=fract(p.y/1.5), v=smoothstep(0.,.12+a*.6,s)*(1.-smoothstep(.5,.62+a*.6,s)); o=vec3((v-.8)*in1*1.4,(1.-v)*in1,0.); }
        else if(k>3.5&&k<4.5){ float s=abs(fract(p.y/1.1)-.5)*2.; o=vec3(s,(1.-s)*.5,0.); }
        else if(k>2.5&&k<3.5){ vec2 q=vec2(p.x*1.5,p.y*1.5); q.x+=step(1.,mod(floor(q.y),2.))*.5; vec2 f=abs(fract(q)-.5); float s=max(f.x*1.4,f.y+f.x*.6); o=vec3(-smoothstep(.36,.5,s)*.8,smoothstep(.36,.5,s)*.7,0.); }
        return o*fade; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if(vD.y<0.){ float rd=distance(vB,uHeart)/165.+(h1(floor(vB*.45))-.5)*.05, reach=uK*6.2; if(rd>reach) discard; skinEdge=(1.-smoothstep(0.,.07,reach-rd))*step(uK,.5); }      // the soft layer spreads from the heart outwards
      if(uVeil>0.&&h1(floor(vec3(gl_FragCoord.xy*.5,1.)))<uVeil) discard;
      float px=max(length(fwidth(vP.xy)),.004), dE=min(min(vP.x,vP.z-vP.x),min(vP.y,vP.w-vP.y)); vec3 det=detail(vP,vD.x,px); float grain=n3(vB*.9), fine=n3(vB*3.7+7.), hard=step(.5,vD.x)*step(vD.x,2.5)+step(4.5,vD.x)*step(vD.x,5.5)+step(6.5,vD.x), solid=1.-step(2.5,vD.x)*step(vD.x,4.5);
      float wear=(1.-smoothstep(.06,.34,dE+(fine-.4)*.55+(grain-.3)*.75))*solid*step(-.3,vP.x)*step(.05,vM.x)*(1.-vM.w)*step(vD.x,5.9), pit=smoothstep(.86,.9,n3(vB*2.1+31.))*smoothstep(.55,.7,grain)*hard; wear=clamp(wear+pit*.6,0.,1.)*(1.-smoothstep(.5,1.4,px));
      float deep=smoothstep(0.,-.5,vP.x), grime=smoothstep(.35,.85,grain)*(1.-smoothstep(0.,2.4,dE))*.4; diffuseColor.rgb*=(1.-deep*.75)*(1.-det.y*.72)*(1.-grime)*(.93+.14*vD.z); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.31,.32),max(wear*.8,det.z*.8));
      if(vD.x>4.5&&vD.x<5.5){ vec2 q=(vP.xy-vec2(vP.z*.5,vP.w*.80)); float w=0.; for(int i=0;i<3;i++){ float y=q.y+float(i)*1.05-sin(q.x*1.5+float(i)*.9)*.32; w=max(w,line(y,.17,px)*step(abs(q.x),3.2-float(i)*.55)); } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.82,.8),w*.9*(1.-wear)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(vM.y*(.85+.4*grain)+grime*.5+det.y*.3,.42,wear),.05,1.);').replace('#include <metalnessmap_fragment>', 'roughnessFactor*=1.-.25*step(.5,vM.z)*(fine-.5)*(1.-smoothstep(.2,.8,px)); float metalnessFactor=mix(vM.x,1.,max(wear,det.z))*(1.-deep*.6); { float run=smoothstep(.25,.75,fine+vB.y*.002), w=uWet*mix(run,1.,uWet); roughnessFactor=mix(roughnessFactor,.07,w*.8); diffuseColor.rgb*=1.-.28*w; }')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1), H=(det.x*.07-wear*.03)*.01; vec3 gr=sign(dt)*(dFdx(H)*r1+dFdy(H)*r2); normal=normalize(abs(dt)*normal-gr); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat=vM.z*(1.-wear)*(1.-deep)*(1.-det.y*.6); material.clearcoatRoughness=.04+grain*.07+grime*.3;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance+=vColor.rgb*vM.w*uGlow*(1.5+uHot*5.)+uEye*(vLock*.9+skinEdge*2.2);
      if(vD.x>5.5&&vD.x<6.5){ float b=line(vP.y-.4,.09,px)+line(vP.w-vP.y-.4,.03,px)*.5; b*=smoothstep(0.,3.,min(vP.x,vP.z-vP.x)); totalEmissiveRadiance+=uEye*b*uGlow*1.5+uEye*.045*uGlow*smoothstep(.1,.9,vP.y/vP.w); }`); }; m.customProgramCacheKey = () => 'suit' + full; return m; };
  const material = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 1, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.45 }), true), depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), false);
  const mesh = new THREE.SkinnedMesh(g, material); mesh.name = name; mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false;  mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
  for (const n in extra) extra[n].userData?.settle?.();

  /** a point fixed to a bone: { b, p } in the bone's own space, from design space */
  const spot = (bn, c, n) => { const b = extra[bn]?.isBone ? extra[bn] : bone(bn), inv = inverses[idOf(bn)], M = new THREE.Matrix4().multiplyMatrices(inv, D2B); return { b, p: c.clone().applyMatrix4(M), n: n.clone().transformDirection(M) }; };
  const pair = (bn, e) => [spot('L_' + bn, e.c, e.n), spot('R_' + bn, mirror(e.c), mirror(e.n))];
  const inv = new THREE.Matrix4();
  /** where the pieces that lock between two moments of the change are right now, in the world: fn(point) for each */
  function locked(k0, k1, out, fn, shift = 0) { for (let i = 0; i < locks.length; i += 5) { const o = locks[i]; if ((o >= 1.4) !== (shift > 0)) continue; const k = (o - shift) * .8 + .165; if (k <= k0 || k > k1) continue; const b = bones[locks[i + 1]]; fn(out.set(locks[i + 2], locks[i + 3], locks[i + 4]).applyMatrix4(inv.multiplyMatrices(b.matrixWorld, inverses[locks[i + 1]]))); } }
  /** gone for good: the graphics memory, and our bones on the player's skeleton */
  function dispose() { mesh.removeFromParent(); g.dispose(); material.dispose(); depth.dispose(); mesh.skeleton.dispose(); for (const n in extra) if (extra[n].isBone) extra[n].removeFromParent(); }
  return { mesh, U, spot, pair, repaint, locked, dispose, stats: { plates: stats.plates, triangles: tris, vertices: n } };
  }
  return { J, V, own, plate, disc, block, ball, skin, tube, both, emit, share, extra, mirror, seal, body: null, bones };
}

/** the wearer's own shape as smooth tubes, with the soft layer already on it. fat: how much wider than the suit's */
export function frame(K, { fat = 1, limbs = fat, det = 'weave', paint = 'under' } = {}) {
  const { J, skin: skin0, tube: tube0, share } = K, wide = (rows, k, abs) => (k === 1 ? rows : rows.map((r) => r.map((x, i) => (i > 0 && i < 5 && !(abs && r[0] > 149) ? x * k : x)))), tube = (A, B, rows, o = {}) => tube0(A, B, wide(rows, o.abs ? fat : limbs, o.abs), o), skin = (tb, t0, t1, r, c, w, o = {}) => skin0(tb, t0, t1, r, c, w, { det, paint, ...o });
  const sh = J('L_UpperArm'), el = J('L_Forearm'), wr = J('L_Hand'), hp = J('L_Thigh'), kn = J('L_Calf'), an = J('L_Foot'), toe = J('L_Toe0'), hd = J('Head'), nk = J('Neck');
  const torso = tube(V(0, 0, 0), V(0, 1, 0), [
    [74, 7, 7, 7, 8, -.5], [79, 13, 13, 9.4, 11, -.5], [86, 16, 16, 10.6, 12.4, -.6], [93, 16.2, 16.2, 10.4, 12, -.6], [100, 14, 14, 9.8, 10.4, -.6], [107, 12, 12, 9.2, 9.4, -.8], [114, 12.8, 12.8, 9.9, 10, -1.1], [122, 15.4, 15.4, 11.4, 11.6, -1.5], [131, 17.8, 17.8, 12.6, 12.8, -2], [139, 18.8, 18.8, 12, 13, -2.4], [145.5, 17.6, 17.6, 9.4, 11.6, -2.6], [150, 11.5, 11.5, 7, 8.6, -2.4], [154, 6.8, 6.8, 6.4, 6.6, -1.8], [165, 6, 6, 6, 6.4, -1]], { abs: true, n: 2.5 });
  const chain = [['Pelvis', -99], ['Spine', J('Spine').y], ['Spine1', J('Spine1').y], ['Spine2', J('Spine2').y], ['Neck', nk.y], ['Head', hd.y]];
  skin(torso, 74.5, 163, 26, 26, (p) => { let i = 0; while (i < chain.length - 1 && p.y > (i < chain.length - 1 ? chain[i + 1][1] : 1e9)) i++; const out = {}, put = (n, w) => { out[n] = (out[n] || 0) + w; }, w0 = i ? .5 * smooth(6, 0, p.y - chain[i][1]) : 0, w1 = i < chain.length - 1 ? .5 * smooth(6, 0, chain[i + 1][1] - p.y) : 0; put(chain[i][0], 1 - w0 - w1); if (w0) put(chain[i - 1][0], w0); if (w1) put(chain[i + 1][0], w1);
    const leg = smooth(90, 77, p.y) * smooth(1, 9, Math.abs(p.x)) * .75; const L = Object.entries(out).map(([n, w]) => [n, w * (1 - leg)]); if (leg) L.push([p.x > 0 ? 'L_Thigh' : 'R_Thigh', leg]); return L.filter((e) => e[1] > .001).slice(0, 4); });
  const arm = tube(sh, el, [[-.22, 3.5, 3, 3.5, 3.5], [-.1, 6, 4.6, 5.8, 5.8], [.06, 7, 5.2, 6.6, 6.6], [.3, 6.4, 5, 6.3, 6.3], [.6, 5.5, 4.8, 5.6, 5.6], [.9, 4.7, 4.4, 4.7, 4.9], [1.05, 4.2, 4.1, 4.2, 4.5]], { lat: V(.7, .7, 0) });
  const fore = tube(el, wr, [[-.06, 4.2, 4.1, 4.2, 4.5], [.1, 5.2, 4.7, 5.1, 5.2], [.3, 5.5, 4.9, 5.4, 5.3], [.6, 4.6, 4.3, 4.7, 4.6], [.88, 3.5, 3.2, 3.8, 3.7], [1.05, 2.8, 2.6, 3.6, 3.5]], { lat: V(.7, .7, 0) });
  const thigh = tube(hp, kn, [[-.12, 8.4, 7, 8.6, 9], [.02, 9.4, 7.4, 9.4, 9.8], [.2, 9.4, 7.2, 9.4, 9.4], [.5, 8.3, 6.6, 8.7, 8.3], [.8, 6.7, 5.9, 7, 6.6], [1.04, 5.6, 5.5, 5.9, 5.6]], { lat: V(1, 0, 0) });
  const calf = tube(kn, an, [[-.05, 5.6, 5.5, 5.9, 5.6], [.1, 5.7, 5.5, 5.5, 6.2], [.28, 6, 5.6, 5.1, 7.4], [.45, 5.6, 5.2, 4.9, 7], [.7, 4.3, 4.1, 4.4, 5], [.9, 3.8, 3.7, 4, 4.2], [1.06, 4, 3.9, 4.2, 4.4]], { lat: V(1, 0, 0) });
  skin(arm, -.2, 1, 9, 14, share(arm, sh, true, '*_UpperArm', '*_Clavicle', '*_Forearm', '', .18, .12), { pair: true }); skin(fore, 0, 1.02, 7, 14, share(fore, el, true, '*_Forearm', '*_UpperArm', '*_Hand', '', .12, .08), { pair: true });
  skin(thigh, -.1, 1, 11, 16, share(thigh, hp, true, '*_Thigh', 'Pelvis', '*_Calf', '', .16, .1), { pair: true }); skin(calf, 0, 1.04, 9, 16, share(calf, kn, true, '*_Calf', '*_Thigh', '*_Foot', '', .1, .08), { pair: true });

  return { torso, arm, fore, thigh, calf, sh, el, wr, hp, kn, an, toe, hd, nk };
}
export function buildSuit(player, { mobile = false, finish = 'tidewater' } = {}) {
  const K = forge(player), { J, own, plate, disc, block, ball, skin, tube, both, emit, extra, mirror } = K;

  const { torso, arm, fore, thigh, calf, sh, el, wr, hp, kn, an, toe, hd, nk } = frame(K);

  /* ======================================================================== chest and back */
  const mid = (o) => o, two = (o) => ({ twin: true, ...o });
  // the breastplate: two swept halves, a raised keel between them, a collar above and a split lower edge
  plate(torso, two({ bone: 'Spine2', order: .42, t0: 128.5, t1: 146, L: [[0, 20], [.35, 9], [1, 13]], R: [[0, 58], [.4, 69], [.8, 60], [1, 44]], off: 2.9, crown: .7, ridge: .9, c: [1.5, 3, 1.5, 2], B: (u) => 5.2 * u * u - .4 }));
  plate(torso, mid({ bone: 'Spine2', order: .47, t0: 121.5, t1: 147, L: [[0, -5], [.3, -15], [.5, -7.5], [1, -12]], R: [[0, 5], [.3, 15], [.5, 7.5], [1, 12]], off: 3.5, ridge: 1.3, paint: 'pale', c: [1, 1, 2, 2], nu: 4 }));
  plate(torso, two({ bone: 'Spine2', order: .4, t0: 122.6, t1: 130, L: [[0, 17], [1, 19]], R: [[0, 60], [1, 74]], off: 2.2, crown: .4, paint: 'deep', c: [2, 1.5, 0, 0], B: (u) => 4 * u * u }));
  plate(torso, two({ bone: 'Spine2', order: .39, t0: 127.5, t1: 139.5, a0: 74, a1: 108, off: 1.3, paint: 'gun', det: 'vent', c: [2, 1, 1, 1] }));
  plate(torso, two({ bone: 'Spine2', order: .45, t0: 145.2, t1: 151, L: [[0, 10], [1, 14]], R: [[0, 66], [1, 74]], off: 2.4, paint: 'pale', c: [.8, 1.5, .8, .8], det: 'plain' }));
  plate(torso, two({ bone: 'Spine2', order: .44, t0: 143.5, t1: 151.4, L: [[0, 74], [1, 78]], R: [[0, 150], [1, 158]], off: 2.2, paint: 'main', c: [1.5, 1, 1, 1] }));
  // the light: a wide low chevron cut into the breastplate, a wave crest rather than a lamp
  for (const [y, w, o] of [[137.6, 38, 4.75], [135.2, 30, 4.75]]) plate(torso, two({ bone: 'Spine2', order: .5, t0: y, t1: y + .85, L: [[0, 16.5], [1, 15]], R: [[0, 16 + w * .72], [1, 18 + w * .72]], T: (u) => 3 * u, B: (u) => 3 * u, off: o, th: 1.4, bev: .1, paint: 'glow', det: 'none', nv: 1, crown: .35, c: [0, .4, 0, .4] }));
  // ribs and stomach: narrow overlapping bands that slide over each other when the back bends
  for (let i = 0; i < 4; i++) { const y = 101.8 + i * 5.2, b = y > 112 ? 'Spine1' : 'Spine', o = 1.15 + i * .12; plate(torso, mid({ bone: b, order: .3 + i * .02, t0: y, t1: y + 5, L: [[0, -25 + i], [1, -30 + i]], R: [[0, 25 - i], [1, 30 - i]], off: o + .35, ridge: .5, paint: i % 2 ? 'gun' : 'dark', det: 'plain', c: [1, 1, .6, .6], B: (u) => -1.1 * (1 - Math.abs(2 * u - 1)), T: (u) => -1.1 * (1 - Math.abs(2 * u - 1)) }));
    plate(torso, two({ bone: b, order: .31 + i * .02, t0: y + .5, t1: y + 5.3, L: [[0, 29 - i], [1, 34 - i]], R: [[0, 84], [1, 88]], off: o, paint: i === 3 ? 'main' : 'deep', det: 'plain', c: [.8, .8, .8, .8], B: (u) => 1.6 * u, T: (u) => 1.6 * u }));
    plate(torso, two({ bone: b, order: .3 + i * .02, t0: y + .6, t1: y + 5.4, a0: 91, a1: 160, off: o - .1, paint: 'dark', det: 'plain', c: [.8, .8, .8, .8], B: (u) => 1.6 * (1 - u), T: (u) => 1.6 * (1 - u) })); }
  // spine column
  for (let i = 0; i < 8; i++) { const y = 100.4 + i * 5.6, b = y > 128 ? 'Spine2' : y > 113 ? 'Spine1' : 'Spine'; plate(torso, mid({ bone: b, order: .28 + i * .015, t0: y, t1: y + 5.1, L: [[0, 172], [.6, 167], [1, 171]], R: [[0, 188], [.6, 193], [1, 189]], off: 2.1, ridge: .7, paint: i === 7 ? 'mark' : 'gun', det: 'none', c: [.8, .8, .8, .8], nu: 2, nv: 1 })); }
  plate(torso, two({ bone: 'Spine2', order: .4, t0: 122.6, t1: 143, L: [[0, 104], [1, 112]], R: [[0, 162], [.5, 166], [1, 164]], off: 1.9, crown: .8, c: [3, 1, 2, 1] }));
  // back flaps: two pairs hinged at their upper edge, over the lift jets
  for (const [n, y0, y1, a0, a1, o] of [['FlapA', 131.5, 143.5, 118, 157, 3.5], ['FlapB', 119.5, 130.6, 122, 160, 3.1]]) { const pos = torso.at((a0 + a1) / 2, y1, o - .8); for (const s of ['L_', 'R_']) own(s + n, 'Spine2', s === 'L_' ? pos : mirror(pos)); plate(torso, { bone: '*_' + n, order: .55, t0: y0, t1: y1, L: [[0, a0 + 6], [.5, a0], [1, a0 + 2]], R: [[0, a1 - 5], [1, a1]], off: o, th: 1.1, crown: .5, paint: n === 'FlapA' ? 'pale' : 'main', c: [2, 1.6, .8, .8] });
    disc(torso.at((a0 + a1) / 2, mix(y0, y1, .45), .9), torso.at((a0 + a1) / 2, mix(y0, y1, .45), 2).sub(torso.at((a0 + a1) / 2, mix(y0, y1, .45), 0)).normalize(), 3, 1.5, { bone: 'Spine2', twin: true, order: .38, bowl: 1.1, paint: 'gun', sides: 14 }); }
  /* belt, hips */
  for (const [a0, a1, p] of [[-24, 24, 'pale'], [27, 82, 'main'], [85, 140, 'main'], [143, 217, 'pale']]) plate(torso, (Math.abs(a0) === 24 || a0 === 143 ? mid : two)({ bone: 'Pelvis', order: .24, t0: 94.8, t1: 101, a0, a1, off: 2, paint: p, det: p === 'pale' ? 'plain' : 'seam', c: [1.2, 1.2, .8, .8], ridge: a0 === -24 ? .8 : 0 }));
  plate(torso, mid({ bone: 'Pelvis', order: .22, t0: 77, t1: 94.4, L: [[0, -9], [.4, -14], [1, -25]], R: [[0, 9], [.4, 14], [1, 25]], off: 1.7, ridge: .9, paint: 'deep', c: [1.5, 1.5, 1, 1] })); plate(torso, mid({ bone: 'Pelvis', order: .22, t0: 78, t1: 94.4, L: [[0, 172], [1, 160]], R: [[0, 188], [1, 200]], off: 1.5, paint: 'deep', c: [1.5, 1.5, 1, 1] }));
  { const pos = V(hp.x, hp.y + 3, hp.z); own('L_Hip', 'Pelvis', pos, ['L_Thigh', .55]); own('R_Hip', 'Pelvis', mirror(pos), ['R_Thigh', .55]); }
  plate(thigh, { bone: '*_Hip', order: .23, t0: .0, t1: .2, L: [[0, -22], [1, -30]], R: [[0, 44], [1, 58]], off: 1.2, crown: .5, paint: 'gun', det: 'plain', c: [1, 1, 1.5, 1.5], B: (u) => -.05 * u });
  plate(torso, { bone: '*_Hip', order: .26, t0: 82, t1: 94.2, L: [[0, 50], [1, 38]], R: [[0, 100], [1, 112]], off: 3, crown: .6, c: [3, 3, 1, 1], paint: 'main' }); plate(torso, { bone: '*_Hip', order: .27, t0: 85, t1: 93, L: [[0, 66], [1, 60]], R: [[0, 90], [1, 95]], off: 3.9, th: 1.3, paint: 'pale', det: 'plain', c: [2, 2, .8, .8] }); plate(torso, { bone: '*_Hip', order: .25, t0: 80, t1: 94, L: [[0, 118], [1, 116]], R: [[0, 158], [1, 157]], off: 1.7, crown: .7, c: [3, 2, 1, 1], paint: 'deep' });

  /* ======================================================================== arms */
  own('L_Pad', 'L_Clavicle', sh, ['L_UpperArm', .5]); own('R_Pad', 'R_Clavicle', mirror(sh), ['R_UpperArm', .5]);
  const dome = tube(sh, el, [[-.42, .6, .6, .6, .6], [-.39, 4.4, 3, 4.4, 4.4], [-.29, 8.8, 5.4, 7.8, 7.8], [-.1, 11.4, 6.4, 9.6, 9.6], [.1, 11.6, 6.4, 9.9, 9.9], [.3, 9.9, 5.8, 8.6, 8.6], [.5, 8, 5.4, 7.2, 7.2]], { lat: V(.7, .7, 0), n: 2.4 });
  plate(dome, { bone: '*_Pad', order: .62, t0: -.33, t1: .13, L: [[0, 24], [.5, 0], [1, 12]], R: [[0, 156], [.5, 180], [1, 168]], off: .5, th: 1.9, crown: .4, c: [0, 0, 2.5, 2.5], det: 'crest', nu: 9, nv: 6, T: (u) => .07 * (1 - Math.abs(2 * u - 1)) }); plate(dome, { bone: '*_Pad', order: .66, t0: -.29, t1: .0, L: [[0, 58], [1, 64]], R: [[0, 122], [1, 116]], off: 1.7, th: 1.4, ridge: .5, paint: 'pale', det: 'plain', c: [1, 1, 2, 2], nu: 6, nv: 4 }); skin(dome, -.415, .3, 7, 14, () => [['*_Pad', 1]], { pair: true, paint: 'deep', det: 'none', order: .57, off: -1.3 });
  plate(dome, { bone: '*_UpperArm', order: .58, t0: .13, t1: .34, L: [[0, 10], [1, 22]], R: [[0, 170], [1, 158]], off: -.5, th: 1.8, paint: 'deep', det: 'plain', c: [.5, .5, 2, 2], nu: 9, T: (u) => .06 * (1 - Math.abs(2 * u - 1)) });
  plate(dome, { bone: '*_UpperArm', order: .6, t0: .33, t1: .37, L: [[0, 40], [1, 42]], R: [[0, 140], [1, 138]], off: -.6, th: 1.6, paint: 'mark', det: 'none', nu: 7, nv: 1, T: (u) => .05 * (1 - Math.abs(2 * u - 1)), B: (u) => .05 * (1 - Math.abs(2 * u - 1)) });
  plate(arm, { bone: '*_UpperArm', order: .54, t0: .38, t1: .82, a0: 28, a1: 152, off: 1.35, crown: .5, c: [1.5, 1.5, 2, 2] }); plate(arm, { bone: '*_UpperArm', order: .53, t0: .3, t1: .8, a0: 158, a1: 232, off: .8, paint: 'gun', det: 'vent', c: [1, 1, 1, 1] }); plate(arm, { bone: '*_UpperArm', order: .53, t0: .3, t1: .8, a0: -52, a1: 22, off: .9, paint: 'gun', c: [1, 1, 1, 1] });
  own('L_Elb', 'L_UpperArm', el, ['L_Forearm', .5]); own('R_Elb', 'R_UpperArm', mirror(el), ['R_Forearm', .5]);
  plate(fore, { bone: '*_Elb', order: .56, t0: -.2, t1: .16, L: [[0, 142], [.5, 122], [1, 140]], R: [[0, 218], [.5, 238], [1, 220]], off: 1.7, ridge: 1.2, crown: 1, paint: 'pale', c: [1.5, 1.5, 1.5, 1.5], nv: 4, nu: 4 });
  const pin = (tb, t, a, r, h, b, o) => { const p = tb.at(a, t, 0), n = tb.at(a, t, 1).sub(p).normalize(); disc(p, n, r, h, { bone: b, order: .5, ...o }); if (h > 1.4) disc(p.clone().addScaledVector(n, h - .1), n, r * .45, .35, { bone: b, order: .52, sides: 6, paint: 'mark' }); };
  ball(el, 4.75, { bone: '*_Elb' }); pin(fore, 0, 55, 2.9, 1.9, '*_Elb'); pin(fore, 0, -80, 2.7, 1.3, '*_Elb');
  // gauntlets: wide at the cuff, with a blade-like outer fin and a raised emitter housing
  plate(fore, { bone: '*_Forearm', order: .68, t0: .13, t1: .9, L: [[0, 48], [.5, 34], [1, 40]], R: [[0, 128], [.5, 146], [1, 140]], off: 2, lift: .8, crown: .7, c: [2.5, 2.5, 1.5, 1.5], nu: 6 }); plate(fore, { bone: '*_Forearm', order: .72, t0: .3, t1: .82, L: [[0, 78], [1, 66]], R: [[0, 102], [1, 114]], off: 3.5, th: 1.2, lift: .5, ridge: .5, paint: 'pale', det: 'plain', c: [1, 1, 1, 1] });
  plate(fore, { bone: '*_Forearm', order: .67, t0: .16, t1: .88, L: [[0, 150], [1, 146]], R: [[0, 222], [1, 226]], off: 1.6, lift: .8, paint: 'deep', c: [1.5, 1.5, 1, 1] }); plate(fore, { bone: '*_Forearm', order: .67, t0: .16, t1: .88, L: [[0, 230], [1, 232]], R: [[0, 306], [1, 304]], off: 1.2, lift: 1, paint: 'gun', c: [1.5, 1.5, 1, 1] }); plate(fore, { bone: '*_Forearm', order: .67, t0: .16, t1: .88, L: [[0, -50], [1, -50]], R: [[0, 42], [1, 34]], off: 1.6, lift: .8, paint: 'deep', det: 'vent', c: [1.5, 1.5, 1, 1] });
  for (const [a0, a1] of [[6, 86], [94, 174], [186, 266], [274, 354]]) plate(fore, { bone: '*_Forearm', order: .7, t0: .9, t1: 1.0, a0, a1, off: 2.6, th: 2.4, paint: 'mark', det: 'none', nv: 1, c: [.3, .3, .5, .5] });
  /* gloves */
  { const f2 = J('L_Finger2'), th0 = J('L_Finger0'), fd = f2.clone().sub(wr).normalize(), tdir = th0.clone().sub(wr); tdir.addScaledVector(fd, -tdir.dot(fd)).normalize(); const palm = V().crossVectors(fd, tdir).normalize(), len = f2.distanceTo(wr), at2 = (f, t, p) => wr.clone().addScaledVector(fd, f).addScaledVector(tdir, t).addScaledVector(palm, p), X = (k) => tdir.clone().multiplyScalar(k), Y = (k) => fd.clone().multiplyScalar(k), Z = (k) => palm.clone().multiplyScalar(k), bn = '*_Hand';
    block(at2(len * .5, .3, .1), X(3.7), Y(len * .5 + .3), Z(1.5), { bone: bn, paint: 'dark', order: .04, taper: 1.08, taperZ: .85 }); block(at2(len * .42, .2, -1.7), X(3.3), Y(len * .36), Z(.75), { bone: bn, paint: 'main', order: .74, taper: 1.08, bev: .3 }); block(at2(len * .4, .2, -2.5), X(1.5), Y(len * .26), Z(.4), { bone: bn, paint: 'pale', order: .75, taper: .7 }); block(at2(len * .93, .2, -1.35), X(3.9), Y(1), Z(1), { bone: bn, paint: 'gun', order: .74 });
    disc(at2(len * .47, .2, 1.4), palm, 2.5, .8, { bone: bn, order: .76, bowl: .45, sides: 6, paint: 'gun' }); disc(at2(len * .47, .2, 1.55), palm, 1.6, .3, { bone: bn, order: .77, sides: 6, paint: 'glow' }); extra.palm = { c: at2(len * .47, .2, 2.4), n: palm };
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) { const n = `L_Finger${i}${k || ''}`, a = J(n), b = k < 2 ? J(`L_Finger${i}${k + 1}`) : a.clone().add(a.clone().sub(J(`L_Finger${i}1`)).multiplyScalar(.95)), y = b.clone().sub(a), l = y.length(); if (l < .3) continue; y.divideScalar(l); const z = palm.clone().addScaledVector(y, -palm.dot(y)).normalize(), x = V().crossVectors(y, z), r = (i ? .92 : 1.12) - k * .08; block(a.clone().addScaledVector(y, l * .5), x.multiplyScalar(r), y.clone().multiplyScalar(l * .5 + .22), z.clone().multiplyScalar(r), { bone: '*' + n.slice(1), paint: k === 1 ? 'gun' : 'dark', order: .04, bev: .24, taper: .92 }); if (k < 2) block(a.clone().addScaledVector(y, l * .5).addScaledVector(z, -r), x.clone().multiplyScalar(.78), y.clone().multiplyScalar(l * .36), z.clone().multiplyScalar(.32), { bone: '*' + n.slice(1), paint: 'main', order: .75, bev: .14, taper: .85 }); } }

  /* ======================================================================== legs */
  plate(thigh, { bone: '*_Thigh', order: .16, t0: .2, t1: .83, L: [[0, -26], [.4, -34], [1, -30]], R: [[0, 56], [.5, 62], [1, 44]], off: 1.7, crown: 1, c: [3, 2, 2, 2.5], T: (u) => .05 * Math.abs(2 * u - 1) - .02 }); plate(thigh, { bone: '*_Thigh', order: .2, t0: .3, t1: .74, L: [[0, -6], [.5, -16], [1, -8]], R: [[0, 24], [.5, 34], [1, 18]], off: 2.9, th: 1.4, ridge: .8, paint: 'pale', det: 'plain', c: [2, 2, 1.5, 1.5] });
  plate(thigh, { bone: '*_Thigh', order: .15, t0: .22, t1: .84, L: [[0, 62], [.5, 68], [1, 52]], R: [[0, 128], [1, 122]], off: 1.5, crown: .5, paint: 'deep', c: [2, 2, 2, 2] }); plate(thigh, { bone: '*_Thigh', order: .19, t0: .5, t1: .56, a0: 72, a1: 118, off: 2.1, th: 1, paint: 'mark', det: 'none', nv: 1, B: (u) => .05 * u, T: (u) => .05 * u, c: [.4, .4, .4, .4] });
  plate(thigh, { bone: '*_Thigh', order: .14, t0: .2, t1: .8, L: [[0, 134], [1, 128]], R: [[0, 214], [1, 224]], off: 1.1, crown: .5, paint: 'gun', c: [2, 2, 2, 2] }); plate(thigh, { bone: '*_Thigh', order: .14, t0: .28, t1: .8, L: [[0, 222], [1, 231]], R: [[0, 318], [1, 322]], off: .55, paint: 'dark', det: 'plain', c: [2, 2, 1, 1] });
  own('L_Kne', 'L_Thigh', kn, ['L_Calf', .5]); own('R_Kne', 'R_Thigh', mirror(kn), ['R_Calf', .5]);
  plate(calf, { bone: '*_Kne', order: .18, t0: -.17, t1: .15, L: [[0, -30], [.45, -58], [1, -26]], R: [[0, 30], [.45, 58], [1, 26]], off: 2.3, ridge: 1, crown: 1.2, paint: 'pale', c: [1.5, 1.5, 2, 2], nu: 6, nv: 5 }); plate(thigh, { bone: '*_Thigh', order: .17, t0: .8, t1: .93, L: [[0, -40], [1, -46]], R: [[0, 40], [1, 46]], off: 1.2, paint: 'gun', det: 'plain', c: [.6, .6, .6, .6] });
  ball(kn, 6.2, { bone: '*_Kne' }); pin(calf, .0, 90, 3.3, 2.1, '*_Kne'); pin(calf, 0, -90, 3, .9, '*_Kne');
  const shin = (u) => .07 * Math.abs(2 * u - 1);
  plate(calf, { bone: '*_Calf', order: .1, t0: .15, t1: .9, L: [[0, -38], [.3, -52], [1, -46]], R: [[0, 38], [.3, 52], [1, 46]], off: 1.8, ridge: 1.3, crown: .3, c: [1, 1, 2, 2], nu: 6, B: (u) => -shin(u) }); plate(calf, { bone: '*_Calf', order: .13, t0: .24, t1: .62, L: [[0, -13], [1, -7]], R: [[0, 13], [1, 7]], off: 3.7, th: 1.8, ridge: .5, paint: 'pale', det: 'plain', nu: 2, c: [1, 1, .6, .6] });
  plate(calf, { bone: '*_Calf', order: .09, t0: .15, t1: .72, L: [[0, 46], [.3, 58], [1, 54]], R: [[0, 122], [1, 128]], off: 1.5, crown: .5, paint: 'deep', c: [2, 2, 2, 2] }); plate(calf, { bone: '*_Calf', order: .09, t0: .17, t1: .72, L: [[0, 238], [1, 232]], R: [[0, 314], [.3, 302], [1, 306]], off: 1, paint: 'gun', c: [2, 2, 2, 2] }); plate(calf, { bone: '*_Calf', order: .1, t0: .16, t1: .66, L: [[0, 130], [1, 136]], R: [[0, 230], [1, 224]], off: 1.6, crown: .9, det: 'vent', c: [2.5, 2.5, 2, 2] });
  { const flare = tube(kn, an, [[.6, 5.2, 5, 5, 6], [.78, 5.9, 5.4, 5.8, 6.8], [.95, 6.2, 5.6, 6.6, 7.4], [1.04, 6, 5.5, 6.6, 7.4]], { lat: V(1, 0, 0) }); for (const [a0, a1, p] of [[48, 134, 'main'], [138, 222, 'pale'], [226, 312, 'gun']]) plate(flare, { bone: '*_Calf', order: .08, t0: .7, t1: .97, L: [[0, a0], [1, a0]], R: [[0, a1], [1, a1]], off: .7, th: 2.6, paint: p, c: [1.5, 1.5, .8, .8], T: (u) => -.05 * Math.abs(2 * u - 1) }); }
  /* boots: built along the line from heel to toe */
  { const fd = toe.clone().sub(an).setY(0).normalize(), lat = V(fd.z, 0, -fd.x), heel = V(an.x, 4.6, an.z).addScaledVector(fd, -7.5), tip = heel.clone().addScaledVector(fd, 29.5);
    // tube() measures 'front' towards +z; for a boot that direction is up
    const fix = tube(heel, tip, [[-.01, 2.6, 2.6, 3.4, 3.8], [.06, 4, 3.9, 5.4, 4.5], [.2, 4.6, 4.5, 6.4, 4.6], [.36, 4.8, 4.6, 5.6, 4.6], [.55, 5.1, 4.7, 3.4, 4.6], [.72, 5.2, 4.7, 1.8, 4.6], [.88, 4.5, 4.2, .7, 4.5], [.97, 3.4, 3.2, .1, 4.2], [1, 2.4, 2.3, .05, 3.8]], { lat, n: 3 }); const flip = fix.e2.y < 0, A = (a) => (flip ? 180 - a : a), rot = { ...fix, at: (a, t, o) => fix.at(A(a), t, o) };
    const sk2 = { paint: 'dark', det: 'none', order: .02, crease: 40, pair: true }; skin(rot, 0, 1, 10, 16, (p) => { const t = p.clone().sub(heel).dot(fd) / 29.5; const w = smooth(.66, .8, t); return w > .001 ? [['*_Foot', 1 - w], ['*_Toe0', w]] : [['*_Foot', 1]]; }, sk2);
    plate(rot, { bone: '*_Foot', order: .04, t0: .3, t1: .7, L: [[0, -62], [1, -58]], R: [[0, 62], [1, 58]], off: 1.1, ridge: .8, paint: 'main', c: [1, 1, 1, 1], nu: 6 }); plate(rot, { bone: '*_Toe0', order: .05, t0: .73, t1: .985, L: [[0, -74], [1, -60]], R: [[0, 74], [1, 60]], off: 1.0, crown: .3, paint: 'pale', det: 'plain', c: [.5, .5, 1, 1], nu: 6 }); plate(rot, { bone: '*_Foot', order: .03, t0: .02, t1: .4, L: [[0, 40], [1, 66]], R: [[0, 118], [1, 118]], off: 1, paint: 'deep', c: [1.5, 1, 1, 1] }); plate(rot, { bone: '*_Foot', order: .03, t0: .02, t1: .4, L: [[0, -118], [1, -118]], R: [[0, -40], [1, -66]], off: 1, paint: 'deep', c: [1.5, 1, 1, 1] });
    plate(rot, { bone: '*_Foot', order: .06, t0: .42, t1: .7, a0: 66, a1: 116, off: .8, paint: 'gun', c: [.6, .6, .6, .6] }); plate(rot, { bone: '*_Foot', order: .06, t0: .42, t1: .7, a0: -116, a1: -66, off: .8, paint: 'gun', c: [.6, .6, .6, .6] });
    const dn = V(0, -1, 0), s0 = heel.clone().addScaledVector(fd, 6.5).setY(.1); block(heel.clone().addScaledVector(fd, 24).setY(2), lat.clone().multiplyScalar(4.7), fd.clone().multiplyScalar(4.9), V(0, 1.95, 0), { bone: '*_Toe0', paint: 'dark', order: .02, taper: .74, taperZ: .8, bev: .5 }); block(V(an.x, .75, an.z).addScaledVector(fd, 1.5), lat.clone().multiplyScalar(4.6), fd.clone().multiplyScalar(8.6), V(0, .75, 0), { bone: '*_Foot', paint: 'gun', order: .01, taper: 1.05 }); disc(s0, dn, 3.1, 1.2, { bone: '*_Foot', bowl: .8, order: .02, sides: 14 }); disc(s0.clone().setY(-.25), dn, 1.9, .3, { bone: '*_Foot', paint: 'glow', order: .02, sides: 14 });
    // heel spoiler
    block(V(an.x, 9.5, an.z).addScaledVector(fd, -8.6), lat.clone().multiplyScalar(1.1), V(0, 3.6, 0).addScaledVector(fd, -1.1), fd.clone().multiplyScalar(1), { bone: '*_Calf', paint: 'mark', order: .12, taper: .6 }); extra.boot = { c: s0.clone().setY(-.9), n: V(0, -.86, .5).normalize() }; }

  /* ======================================================================== helmet: a swept prow, one wraparound visor, cheek guards and two low fins */
  const hz = hd.z + .4, head = tube(V(0, 0, 0), V(0, 1, 0), [[153.5, 4.6, 4.6, 6.4, 4.5, hz - .5], [156, 6.2, 6.2, 9.6, 6.2, hz - .3], [160, 7.4, 7.4, 11.2, 8.8, hz], [164.5, 8.1, 8.1, 11.6, 10.6, hz], [169, 8.5, 8.5, 11.4, 11.8, hz], [173.5, 8.5, 8.5, 10.6, 12.2, hz], [177.5, 7.6, 7.6, 8.4, 11, hz], [180.6, 5.6, 5.6, 5.4, 8.2, hz], [182.4, 3, 3, 2.6, 4.6, hz], [183, .3, .3, .3, .4, hz]], { abs: true, n: 2.15 }), hm = 'Head', H = (o) => ({ bone: hm, order: .86, ...o });
  { const vs = [], fs = [], rows = 14, cols = 24; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) vs.push({ p: head.at(i / cols * 360 - 180, mix(154, 182.99, j / rows), 0) }); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = j * (cols + 1) + i; fs.push([q, q + 1, q + cols + 1], [q + 1, q + cols + 2, q + cols + 1]); } emit(vs, fs, { paint: 'dark', bone: hm, order: .84, crease: 180 }); }
  const sweep = (k) => (u) => k * Math.abs(2 * u - 1) ** 1.4;
  plate(head, H({ order: .97, t0: 166.2, t1: 171.6, L: [[0, -74], [.5, -84], [1, -80]], R: [[0, 74], [.5, 84], [1, 80]], off: .75, th: 1.2, bev: .25, ridge: .7, paint: 'glass', det: 'glass', T: sweep(2.6), B: sweep(3.6), nu: 14, nv: 3, c: [0, 0, 0, 0] }));
  plate(head, H({ order: .95, t0: 171.9, t1: 180.6, L: [[0, -62], [1, -40]], R: [[0, 62], [1, 40]], off: 1.35, ridge: .9, B: sweep(2.4), T: (u) => 1.1 * (1 - Math.abs(2 * u - 1)), nu: 8, c: [1, 1, 1.5, 1.5] })); plate(head, H({ order: .96, t0: 172.6, t1: 182.3, L: [[0, -4], [.5, -9], [1, -20]], R: [[0, 4], [.5, 9], [1, 20]], off: 2.5, th: 1.6, ridge: .8, paint: 'pale', det: 'none', nu: 2 }));
  plate(head, two(H({ order: .9, t0: 173.4, t1: 181.4, L: [[0, 66], [1, 52]], R: [[0, 136], [1, 148]], off: 1.1, B: (u) => 2.2 - 3.4 * u, paint: 'main', c: [1, 1.5, 1, 1] }))); plate(head, H({ order: .88, t0: 172.4, t1: 182.2, L: [[0, 141], [1, 140]], R: [[0, 219], [1, 220]], off: 1.4, ridge: .8, paint: 'main', nu: 4, c: [2, 2, 1, 1] })); plate(head, H({ order: .93, t0: 174, t1: 182.6, a0: 172, a1: 188, off: 2.6, th: 1.4, paint: 'pale', det: 'none', nu: 2, c: [.5, .5, .5, .5] }));
  plate(head, H({ order: .85, t0: 180, t1: 182.96, a0: -179.9, a1: 179.9, off: .9, th: 1.2, bev: .1, paint: 'deep', det: 'none', nu: 16, nv: 2 }));
  plate(head, H({ order: .87, t0: 158, t1: 171.9, L: [[0, 128], [1, 134]], R: [[0, 232], [1, 226]], off: 1.2, paint: 'deep', c: [2, 2, 1, 1] })); plate(head, two(H({ order: .89, t0: 158.6, t1: 172.6, L: [[0, 84], [.6, 88], [1, 80]], R: [[0, 126], [1, 132]], off: 1.3, paint: 'gun', c: [2, 2, 1, 1], det: 'vent' })));
  // jaw: a pointed prow with a split centre, and cheek guards swept up to the ears
  plate(head, H({ order: .92, t0: 154.6, t1: 165.7, L: [[0, -20], [.5, -26], [1, -15]], R: [[0, 20], [.5, 26], [1, 15]], off: 1.7, ridge: 1.9, paint: 'pale', c: [2, 2, .8, .8], nu: 4 })); plate(head, two(H({ order: .91, t0: 155.4, t1: 166, L: [[0, 25], [.5, 30], [1, 18]], R: [[0, 62], [.5, 80], [1, 76]], off: 1.5, crown: .8, paint: 'main', B: (u) => 4 * u, T: (u) => 3.2 * u ** 1.4, c: [1.5, 2, .8, 1] }))); for (let i = 0; i < 3; i++) plate(head, two(H({ order: .94, t0: 157.6 + i * 1.9, t1: 158.5 + i * 1.9, a0: 6.5, a1: 15 + i, off: 3.2 - i * .02, th: 1.2, bev: .1, paint: 'dark', det: 'none', nv: 1, nu: 1, B: (u) => 1.2 * u, T: (u) => 1.2 * u })));
  { const p = head.at(96, 168.5, 0); disc(p, V(1, 0, 0), 3.2, 2.2, { bone: hm, twin: true, order: .9, sides: 8, bowl: .5 }); block(p.clone().add(V(2.1, 3.2, -4.6)), V(.38, 0, 0), V(0, 4, -4.2), V(0, 1.6, 1.2), { bone: hm, twin: true, order: .95, paint: 'pale', taper: .8, taperZ: .35, bev: .14 }); block(p.clone().add(V(2.35, 0, 0)), V(.2, 0, 0), V(0, .35, 0), V(0, 0, 1.5), { bone: hm, twin: true, order: .96, paint: 'glow', bev: .08 }); }
  /* collar */
  { const cl = tube(V(0, 0, 0), V(0, 1, 0), [[148, 11, 11, 7.6, 9.4, -2.2], [152, 8.6, 8.6, 8, 8.6, -1.8], [156.5, 8.2, 8.2, 8, 8.8, -1.2], [158, 8.1, 8.1, 8, 8.8, -1.2]], { abs: true }); for (const [a0, a1, p] of [[32, 98, 'gun'], [102, 176, 'gun']]) plate(cl, two({ bone: 'Spine2', order: .8, t0: 149.6, t1: 155.4, a0, a1, off: .8, th: 1.7, paint: p, det: 'plain', T: (u) => (a0 < 90 ? 1.4 * u : 1.4), c: [.6, .6, 1, 1] })); for (let i = 0; i < 3; i++) plate(torso, { bone: 'Neck', order: .79, t0: 152.6 + i * 1.7, t1: 154 + i * 1.7, a0: -178, a1: 178, off: 1 - i * .1, th: 1, bev: .2, paint: 'dark', det: 'none', nv: 1, nu: 16 }); }
  /* missile racks: they rise out of the back of the shoulders */
  { const c = V(13.2, 147.5, -11.2), pod = 'Pod'; own('L_Pod', 'Spine2', c); own('R_Pod', 'Spine2', mirror(c)); block(c.clone().add(V(0, .4, 0)), V(4.6, 0, 0), V(0, 0, 5), V(0, 2.4, 0), { bone: '*_' + pod, paint: 'deep', order: .64, bev: .5, taper: .96 }); block(c.clone().add(V(0, 2.9, -.2)), V(3.6, 0, 0), V(0, 0, 4), V(0, .5, 0), { bone: '*_' + pod, paint: 'pale', order: .65, taper: .8 }); for (let i = 0; i < 6; i++) disc(c.clone().add(V(-2.9 + (i % 3) * 2.9, -.7 + (i > 2 ? 2.2 : 0), 4.8)), V(0, 0, 1), 1.05, .5, { bone: '*_' + pod, order: .66, bowl: .9, sides: 8, paint: 'gun' }); extra.pod = { c: c.clone().add(V(0, .4, 5.6)), n: V(0, 0, 1) }; }

  /* ======================================================================== the storm hull: thick outer plates over the suit, like a breakwater's own blocks. Orders above 1.5 stay unseen until uBig brings them in */
  { const B = (n) => 1.5 + n, big = (o) => ({ det: 'seam', bev: .7, ...o });
    plate(torso, two(big({ bone: 'Spine2', order: B(.3), t0: 126, t1: 147.5, L: [[0, 22], [.5, 13], [1, 17]], R: [[0, 66], [.5, 78], [1, 58]], off: 7.6, th: 4.4, crown: 1.2, c: [4, 4, 2.5, 4], paint: 'deep' }))); plate(torso, mid(big({ bone: 'Spine2', order: B(.36), t0: 118, t1: 128, L: [[0, -14], [1, -30]], R: [[0, 14], [1, 30]], off: 6.6, th: 3.6, ridge: 1.6, c: [2, 2, 1, 1], paint: 'pale' })));
    plate(torso, mid(big({ bone: 'Spine2', order: B(.42), t0: 121, t1: 149, L: [[0, 132], [1, 126]], R: [[0, 228], [1, 234]], off: 9, th: 5, crown: 1.4, nu: 8, c: [5, 5, 4, 4], paint: 'deep', det: 'vent' }))); plate(torso, two(big({ bone: 'Spine2', order: B(.6), t0: 147, t1: 155.5, a0: 34, a1: 150, off: 6.5, th: 2.6, lift: 2.2, c: [1, 1, 3, 3], paint: 'gun' })));
    plate(torso, mid(big({ bone: 'Pelvis', order: B(.2), t0: 80, t1: 97, L: [[0, -14], [1, -34]], R: [[0, 14], [1, 34]], off: 5.4, th: 3, ridge: 1.2, c: [3, 3, 1.5, 1.5], paint: 'gun' }))); plate(torso, { bone: '*_Hip', ...big({ order: B(.22), t0: 74, t1: 96, L: [[0, 48], [1, 38]], R: [[0, 118], [1, 124]], off: 7, th: 3.6, crown: 1, c: [5, 5, 2, 2], paint: 'main' }) });
    plate(dome, { bone: '*_Pad', ...big({ order: B(.7), t0: -.36, t1: .22, L: [[0, 14], [.5, -6], [1, 6]], R: [[0, 166], [.5, 186], [1, 174]], off: 5.4, th: 5.2, crown: 1.4, c: [2, 2, 5, 5], nu: 9, nv: 6 }) }); plate(dome, { bone: '*_Pad', ...big({ order: B(.76), t0: -.2, t1: .1, L: [[0, 62], [1, 66]], R: [[0, 118], [1, 114]], off: 7.6, th: 2.4, paint: 'mark', det: 'none', c: [1.5, 1.5, 1.5, 1.5], nu: 5, nv: 3 }) });
    for (const [a0, a1, p] of [[30, 150, 'main'], [156, 234, 'deep'], [240, 384, 'deep']]) plate(fore, { bone: '*_Forearm', ...big({ order: B(.5 + a0 / 1500), t0: .12, t1: 1.02, a0, a1, off: 5.2, th: 3.4, lift: 1.4, c: [3, 3, 2, 2], paint: p }) });
    plate(thigh, { bone: '*_Thigh', ...big({ order: B(.14), t0: .16, t1: .8, L: [[0, -30], [1, -26]], R: [[0, 74], [1, 62]], off: 5, th: 3, crown: 1, c: [4, 4, 3, 3], paint: 'main' }) }); plate(calf, { bone: '*_Kne', ...big({ order: B(.12), t0: -.16, t1: .15, L: [[0, -36], [1, -30]], R: [[0, 36], [1, 30]], off: 5.4, th: 2.6, ridge: 1.6, c: [2, 2, 2, 2], paint: 'pale' }) });
    plate(calf, { bone: '*_Calf', ...big({ order: B(.06), t0: .17, t1: .98, L: [[0, -56], [1, -70]], R: [[0, 56], [1, 70]], off: 5, th: 3.2, ridge: 1.8, lift: -1, c: [2, 2, 3, 3], nu: 6, paint: 'deep' }) }); plate(calf, { bone: '*_Calf', ...big({ order: B(.08), t0: .3, t1: .94, L: [[0, 74], [1, 84]], R: [[0, 286], [1, 276]], off: 4.6, th: 3, crown: 1.2, c: [3, 3, 2, 2], nu: 8, paint: 'gun' }) });
    plate(head, H(big({ order: B(.86), t0: 172.4, t1: 179, L: [[0, -78], [1, -66]], R: [[0, 78], [1, 66]], off: 3.6, th: 1.8, ridge: 1.2, B: sweep(2.4), nu: 10, c: [1.5, 1.5, 2, 2], paint: 'main' }))); }

  const { mesh, U, spot, pair: pt } = K.made = K.seal('breakwater-suit'); K.made.repaint(FINISHES[finish]);
  const spots = { palm: pt('Hand', extra.palm), boot: pt('Foot', extra.boot), pod: pt('Pod', extra.pod), chest: [spot('Spine2', V(0, 136, 16), V(0, 0, 1))], back: [spot('Spine2', V(9, 127, -16), V(.2, -.75, -.6).normalize()), spot('Spine2', V(-9, 127, -16), V(-.2, -.75, -.6).normalize())] };
  // moving parts
  const q = new THREE.Quaternion(), ax = V(1, 0, 0), move = { flap: 0, pod: 0 };
  function pose() { for (const [s, g2] of [['L_', 1], ['R_', -1]]) { for (const [n, a] of [['FlapA', .75], ['FlapB', .55]]) { const b = extra[s + n]; b.quaternion.copy(b.userData.q0).multiply(q.setFromAxisAngle(ax, move.flap * a)); } const p = extra[s + 'Pod']; p.position.copy(p.userData.p0).add(V(-g2 * 0, move.pod * 8.5, move.pod * 2).applyQuaternion(p.userData.q0).multiply(p.scale)); } }
  pose();
  return { ...K.made, spots, move, pose, extra, mobile };
}
