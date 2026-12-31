// AIR MODELS: the shapes of every boat and aircraft. Fuselages are smooth skins stretched over cross sections, with the windows cut out of
// the paint so you look through real glass into a real cockpit. Each craft has a light version for the distance. All designs are original.
// Axes: +z forward, +x left, y up; the ground (or the waterline) is y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smallNormals } from './optimize.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const pw = (v, p) => Math.sign(v) * Math.abs(v) ** p;
// parts of each craft's picture: the skin has the top 70 %, wings and fins share the rest
const R = { top: [0, .15, .55, .145], under: [0, 0, .55, .145], tail: [.56, 0, .2, .145], fin: [.56, .15, .2, .145], finR: [.77, .15, .2, .145], white: [.82, .03, .12, .08] };
const BLANK = [R.white[0] + .06, R.white[1] + .04];

/* ------------------------------------------------------------ cross sections: [z, middle y, half width, height above, height below, squareness above, below] */
function skin(stations) {
  const S = stations.map((s) => [s[0], s[1], s[2], s[3], s[4] ?? s[3], s[5] ?? 2, s[6] ?? s[5] ?? 2]), n = S.length;
  // smooth but never overshooting (Fritsch-Carlson)
  const T = S.map((_, i) => S[0].map((_, k) => { if (!i || i === n - 1) { const a = i ? i - 1 : 0; return S[a + 1][k] - S[a][k]; } const a = S[i][k] - S[i - 1][k], b = S[i + 1][k] - S[i][k]; return a * b <= 0 ? 0 : 2 * a * b / (a + b); }));
  const at = (t) => { const i = clamp(Math.floor(t), 0, n - 2), f = t - i, f2 = f * f, f3 = f2 * f; return S[i].map((v, k) => (2 * f3 - 3 * f2 + 1) * v + (f3 - 2 * f2 + f) * T[i][k] + (3 * f2 - 2 * f3) * S[i + 1][k] + (f3 - f2) * T[i + 1][k]); };
  const up = S[n - 1][0] > S[0][0], tz = (z) => { let a = 0, b = n - 1; for (let k = 0; k < 26; k++) { const m = (a + b) / 2; (at(m)[0] < z) === up ? a = m : b = m; } return (a + b) / 2; };
  const point = (s, a, out = 0) => { const c = Math.cos(a), q = Math.sin(a), e = q >= 0 ? s[5] : s[6]; return [pw(c, 2 / e) * (s[2] + out), s[1] + pw(q, 2 / e) * ((q >= 0 ? s[3] : s[4]) + out), s[0]]; };
  return { n, at, tz, point, z0: Math.min(S[0][0], S[n - 1][0]), z1: Math.max(S[0][0], S[n - 1][0]), S,
    // the angle round the section at a height, or at a distance from the middle seen from above
    angY(z, y, side) { const s = at(tz(z)), d = y - s[1], h = d >= 0 ? s[3] : s[4], e = d >= 0 ? s[5] : s[6], a = Math.asin(clamp(Math.abs(d / h), 0, 1) ** (e / 2)) * Math.sign(d); return side > 0 ? a : PI - a; },
    angX(z, x) { const s = at(tz(z)); return Math.acos(clamp(pw(clamp(x / s[2], -1, 1), s[5] / 2), -1, 1)); } };
}
const vOf = (a) => { let v = (a + PI / 2) / TAU; v -= Math.floor(v); return v; };

/* ------------------------------------------------------------ builder: everything ends up in one piece per material */
function kit(near) {
  const parts = {}, Q = (hi, lo) => (near ? hi : lo);
  function add(key, g, color = '#ffffff', keep = false) {
    const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    const tex = key === 'paint' || key === 'dash';
    if (tex && !keep) { const u = new Float32Array(n * 2), w = new Float32Array(n * 2).fill(.25); for (let i = 0; i < n; i++) u.set(BLANK, i * 2); if (key === 'paint') g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); if (key === 'paint') g.setAttribute('uv1', new THREE.BufferAttribute(w, 2)); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...(tex ? ['uv'] : []), ...(key === 'paint' ? ['uv1'] : [])].includes(k)) g.deleteAttribute(k);
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    if (!near && key !== 'paint') key = key === 'glass' || key === 'dash' ? 'dark' : 'rough';
    (parts[key] ||= []).push(g); return g;
  }
  const K = {
    near, parts,
    /** a grid of points; wrap = its columns close on themselves. Smooth normals from the neighbours. */
    sheet(key, color, rows, wrap, { uv, flip = false } = {}) {
      const r = rows.length, c = rows[0].length, P = new Float32Array(r * c * 3), N = new Float32Array(r * c * 3), I = [], A = new V3(), B = new V3(), O = new V3();
      rows.forEach((l, j) => l.forEach((p, i) => P.set(p, (j * c + i) * 3)));
      const g = (j, i, v) => v.fromArray(P, (j * c + i) * 3), face = (a, b, d) => { const x = [a, b, d].map((k) => new V3().fromArray(P, k * 3)); O.copy(x[1].sub(x[0]).cross(x[2].sub(x[0]))); for (const k of [a, b, d]) for (let q = 0; q < 3; q++) N[k * 3 + q] += O.getComponent(q); void A; void B; void g; };
      for (let j = 0; j < r - 1; j++) for (let i = 0; i < c - 1; i++) { const a = j * c + i, b = a + 1, d = a + c, e = d + 1, t = flip ? [[a, d, b], [b, d, e]] : [[a, b, d], [b, e, d]]; for (const q of t) { I.push(...q); face(...q); } }
      if (wrap) for (let j = 0; j < r; j++) for (let q = 0; q < 3; q++) { const a = (j * c) * 3 + q, b = (j * c + c - 1) * 3 + q; N[a] = N[b] = N[a] + N[b]; }
      for (const j of [0, r - 1]) { let d = 0; for (let i = 1; i < c; i++) d += Math.hypot(P[(j * c + i) * 3] - P[j * c * 3], P[(j * c + i) * 3 + 1] - P[j * c * 3 + 1], P[(j * c + i) * 3 + 2] - P[j * c * 3 + 2]); if (d < .02 * c) { const s = [0, 0, 0]; for (let i = 0; i < c; i++) for (let q = 0; q < 3; q++) s[q] += N[(j * c + i) * 3 + q]; for (let i = 0; i < c; i++) N.set(s, (j * c + i) * 3); } }
      for (let i = 0; i < r * c; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setIndex(I);
      if (uv) { G.setAttribute('uv', new THREE.Float32BufferAttribute(uv.a, 2)); G.setAttribute('uv1', new THREE.Float32BufferAttribute(uv.b, 2)); } return add(key, G, color, !!uv);
    },
    /** stretch a skin; z: only this stretch of it, arc: only these angles, out: thicker or thinner, map: use the craft's own picture */
    loft(key, color, B, { seg = 48, sub = 7, z, arc, out = 0, map = false, move = [0, 0, 0], cap = 0, seams = true } = {}) {
      if (Array.isArray(B)) B = skin(B); seg = Q(seg, 14); sub = Q(sub, 1.4);
      const t0 = z ? B.tz(z[0]) : 0, t1 = z ? B.tz(z[1]) : B.n - 1, n = Math.max(1, Math.round(Math.abs(t1 - t0) * sub)), rows = [], ua = [], ub = [], a0 = arc ? arc[0] : -PI / 2, a1 = arc ? arc[1] : PI * 1.5;
      for (let j = 0; j <= n; j++) { const s = B.at(lerp(t0, t1, j / n)), row = []; let run = 0, last; for (let i = 0; i <= seg; i++) { const a = lerp(a0, a1, i / seg), p = B.point(s, a, out); if (last) run += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; row.push([p[0] + move[0], p[1] + move[1], p[2] + move[2]]); ua.push((s[0] - B.z0) / (B.z1 - B.z0), .3 + .7 * clamp((a + PI / 2) / TAU, .0005, .9995)); ub.push(seams ? s[0] / 1.6 : .25, seams ? run / 1.6 : .25); } rows.push(row); }
      const back = B.S[B.n - 1][0] < B.S[0][0]; this.sheet(key, color, rows, !arc, { uv: map ? { a: ua, b: ub } : key === 'paint' ? { a: ua.map((_, i) => BLANK[i % 2]), b: ub } : null, flip: back });
      for (const e of [1, 2]) if (cap & e) { const l = e === 1 ? rows[0] : rows[rows.length - 1], y = l.reduce((q, p) => q + p[1], 0) / l.length; this.sheet(key, color, [l, l.map((p) => [move[0], y, p[2]])], false, { flip: (e === 1) !== back, uv: key === 'paint' ? { a: l.concat(l).flatMap(() => BLANK), b: l.concat(l).flatMap(() => [.25, .25]) } : null }); }
      return B;
    },
    /** turned on a lathe along z: [z, radius] */
    turn(key, color, x, y, prof, seg = 32, squash = 1) { seg = Q(seg, 10); this.sheet(key, color, prof.map(([z, r]) => Array.from({ length: seg + 1 }, (_, i) => [x + Math.cos(i / seg * TAU) * r, y + Math.sin(i / seg * TAU) * r * squash, z])), true, { flip: false, uv: key === 'paint' ? { a: prof.flatMap(() => Array.from({ length: seg + 1 }, () => BLANK).flat()), b: prof.flatMap(([z]) => Array.from({ length: seg + 1 }, (_, i) => [z / 1.6, i / seg * 2]).flat()) } : null }); },
    /** a real aerofoil through sections [x, y, z of the leading edge, chord, thickness]; up = a fin. Root fillet and rounded tip included. */
    wing(key, color, sec, { up = false, top, under, steps = 16, fillet = 0, twist = 0 } = {}) {
      steps = Q(steps, 2); const M = Q(13, 4), prof = []; const th = (x) => 5 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4);
      for (let i = 0; i <= M; i++) { const x = (1 - Math.cos(i / M * PI)) / 2; prof.push([x, th(x), .055 * x * (1 - x)]); }
      const len = sec.length - 1, rows = [[], []], uv = [[[], []], [[], []]], T = []; for (let i = 0; i <= steps * len; i++) T.push(i / steps); if (near) T.push(len + .012, len + .02, len + .024);
      let span = 0; const last = new V3(), cur = new V3();
      T.forEach((t, k) => { const over = Math.max(0, t - len) / .024, i = Math.min(len - 1, Math.floor(t)), f = Math.min(1, t - i), s = sec[i].map((v, q) => lerp(v, sec[i + 1][q], f)), g = fillet * Math.exp(-t * 9 * len), round = Math.sqrt(Math.max(0, 1 - over * over)), dir = [0, 1].map((q) => sec[len][q] - sec[len - 1][q]), dl = Math.hypot(...dir) || 1;
        const [x, y, z, c, h] = [s[0] + dir[0] / dl * over * s[4] * .5, s[1] + dir[1] / dl * over * s[4] * .5, s[2] + g * s[3] * .12, s[3] * (1 + g * .16), s[4] * (1 + g * 1.4) * round]; cur.set(x, y, z); if (k) span += cur.distanceTo(last); last.copy(cur); const tw = twist * t / len;
        for (const q of [0, 1]) { const e = q ? -1 : 1; rows[q].push(prof.map(([a, b, m]) => { const o = (b * e * h) + (up ? 0 : m * h * 1.2), dz = -a * c; return up ? [x + o, y, z + dz] : [x, y + o * Math.cos(tw) + dz * Math.sin(tw), z + dz * Math.cos(tw) - o * Math.sin(tw)]; }));
          const r = q ? under || top : top; for (const [a] of prof) { uv[q][0].push(r ? r[0] + r[2] * clamp(t / len, .003, .997) : BLANK[0], r ? r[1] + r[3] * (1 - clamp(a, .01, .99)) : BLANK[1]); uv[q][1].push(span / 1.6 + .11, a * c / 1.6 + .07); } } });
      const right = up ? sec[len][1] > sec[0][1] : sec[len][0] > sec[0][0]; for (const q of [0, 1]) this.sheet(key, color, rows[q], false, { flip: (q === 1) !== (up ? right : !right) !== true ? true : false, uv: key === 'paint' ? { a: uv[q][0], b: uv[q][1] } : null });
    },
    box(key, color, x, y, z, w, h, d, r = .02, rx = 0, ry = 0, rz = 0) { const g = near && r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); return add(key, g, color); },
    tube(key, color, a, b, r, r2 = r, seg = 14) { const A = new V3(...a), B = new V3(...b), g = new THREE.CylinderGeometry(r2, r, A.distanceTo(B), Q(seg, 5)); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return add(key, g, color); },
    pipe(key, color, pts, r, n = 28, seg = 10) { return add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)), false, 'catmullrom', .3), Q(n, 6), r, Q(seg, 4)), color); },
    ball(key, color, x, y, z, r, sx = 1, sy = 1, sz = 1) { return add(key, new THREE.SphereGeometry(r, Q(r < .06 ? 10 : 18, 6), Q(r < .06 ? 7 : 12, 4)).scale(sx, sy, sz).translate(x, y, z), color); },
    /** tyre with a rounded tread and grooves, a dished alloy rim, brake disc */
    wheel(x, y, z, r, w = .16) {
      const p = [[-.5, .56], [-.52, .7], [-.5, .86], [-.4, .96], [-.24, .995], [-.2, .965], [-.16, 1], [-.03, 1], [0, .97], [.03, 1], [.16, 1], [.2, .965], [.24, .995], [.4, .96], [.5, .86], [.52, .7], [.5, .56]], spin = (key, col, q, s) => { const n = Q(s, 10); this.sheet(key, col, q.map(([a, b]) => Array.from({ length: n + 1 }, (_, i) => [x + a * w, y + Math.cos(i / n * TAU) * b * r, z + Math.sin(i / n * TAU) * b * r])), true, { flip: false }); };
      spin('rough', '#141414', near ? p : [p[0], p[4], p[12], p[16]], 26); for (const s of [-1, 1]) { const q = [[.46, .57], [.36, .5], [.2, .44], [.16, .2], [.34, .16], [.36, 0]]; spin('metal', '#b9bdc0', s > 0 ? [...q] : q.map(([a, b]) => [-a, b]).reverse(), 18); }
      if (near) for (let i = 0; i < 6; i++) for (const s of [-1, 1]) this.box('rough', '#2a2c2e', x + s * w * .2, y + Math.cos(i / 6 * TAU) * r * .31, z + Math.sin(i / 6 * TAU) * r * .31, r * .1, r * .1, r * .1, 0);
    },
    /** oleo leg: outer cylinder, bright piston, scissor link, brake line */
    leg(top, foot, r) { const a = new V3(...top), b = new V3(...foot), m = a.clone().lerp(b, .55); this.tube('rough', '#c9ccca', top, m.toArray(), r * 1.35); this.tube('metal', '#e4e8ea', m.toArray(), foot, r * .85); if (!near) return; const k = m.clone().lerp(b, .5); k.z -= r * 3.4; this.tube('rough', '#8d9294', [m.x, m.y, m.z - r], k.toArray(), r * .32); this.tube('rough', '#8d9294', k.toArray(), [b.x, b.y, b.z - r * .6], r * .32); this.pipe('rough', '#17181a', [[a.x, a.y, a.z + r * 1.4], [m.x, m.y, m.z + r * 1.9], [b.x, b.y, b.z + r * 1.2]], r * .16, 12, 6); },
    seat(x, y, z, { color = '#3a3128', w = .46, back = .72, head = true, tilt = .16 } = {}) { if (!near) return; this.box('rough', color, x, y, z, w, .13, .46, .05, -.06); this.box('rough', color, x, y + back / 2, z - .26, w, back, .12, .05, -tilt); for (const s of [-1, 1]) this.box('rough', color, x + s * w * .42, y + back * .42, z - .2, .07, back * .7, .1, .03, -tilt); if (head) this.box('rough', color, x, y + back + .1, z - .33, w * .5, .16, .09, .04, -tilt); this.box('rough', '#1a1b1c', x, y - .14, z - .02, w * .7, .16, .36, .01); for (const s of [-1, 1]) this.box('rough', '#15171a', x + s * .11, y + back * .48, z - .185, .04, back * .8, .012, .004, -tilt); },
    /** instrument panel facing the pilot: gauges and screens from the shared picture; cell 0-3 */
    dash(x, y, z, w, h, cell = 0, rx = -.25) { if (!near) return; this.box('rough', '#1b1c1e', x, y, z + .05, w + .06, h + .06, .09, .03, rx); const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) + 3 - cell) / 4); g.rotateY(PI); g.rotateX(rx); g.translate(x, y + .003, z); add('dash', g, '#ffffff', true); },
    stick(x, y, z, h = .42) { if (!near) return; this.pipe('rough', '#1c1d1f', [[x, y, z + .06], [x, y + h * .5, z + .03], [x, y + h, z - .03]], .014, 10, 8); this.ball('rough', '#1c1d1f', x, y + h, z - .03, .032, .8, 1.7, 1); this.ball('lamp', '#8a1206', x, y + h + .045, z - .045, .008); this.turn('rough', '#26282a', x, y, [[z + .06, .001], [z + .06, .001]], 6); },
    yoke(x, y, z) { if (!near) return; this.tube('metal', '#9a9ea0', [x, y, z + .2], [x, y, z], .016); this.pipe('rough', '#16171a', [[x - .15, y + .1, z - .02], [x - .15, y - .02, z], [x - .06, y - .06, z], [x + .06, y - .06, z], [x + .15, y - .02, z], [x + .15, y + .1, z - .02]], .017, 22, 8); },
    light(x, y, z, color, r = .045) { this.ball('lamp', color, x, y, z, r, 1, .7, 1.4); },
    text: null,
  };
  return K;
}

/* ------------------------------------------------------------ shared pictures */
const pic = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let shared = null;
function common(mobile) {
  if (shared) return shared;
  // metal skin, 1.6 m square: overlapping panels, rows of rivets, slight waves; alpha holds the dark of the gaps
  const N = mobile ? 512 : 1024, H = new Float32Array(N * N), D = new Uint8Array(N * N * 4), xs = [0, .37, .74], ys = [0, .28, .62], gap = 1.5 * N / 1024;
  const near = (v, L) => { let b = 9, s = 1; for (const l of L) for (const o of [-1, 0, 1]) { const d = v - l - o; if (Math.abs(d) < b) { b = Math.abs(d); s = Math.sign(d); } } return [b * N, s]; }, k = N / 1024;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, [dx, sx] = near(u, xs), [dy, sy] = near(v, ys), line = Math.max(Math.exp(-((dx / gap) ** 2)), Math.exp(-((dy / gap) ** 2))); let h = -line * .9 + .12 * Math.sin(u * TAU * 3 + Math.sin(v * TAU * 2)) * Math.sin(v * TAU * 3);
    // rivets sit a finger's width inside the seams
    const row = 12 * k, pitch = 26 * k, rv = (across, along) => { const a = Math.abs(across - row), b = Math.abs(((along * N) % pitch) - pitch / 2), r = Math.hypot(a, b) / (3.1 * k); return r < 1 ? Math.sqrt(1 - r * r) * .5 : 0; }; const riv = Math.max(rv(dx, v), rv(dy, u)); h += riv; void sx; void sy; H[y * N + x] = h; D[(y * N + x) * 4 + 3] = 255 * (1 - Math.min(.85, line * .85 + (riv > 0 && riv < .28 ? .18 : 0)));
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], b = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x], l = 1 / Math.hypot(a * .55, b * .55, 1), i = (y * N + x) * 4; D[i] = (-a * .55 * l * .5 + .5) * 255; D[i + 1] = (-b * .55 * l * .5 + .5) * 255; D[i + 2] = (l * .5 + .5) * 255; }
  const panels = new THREE.DataTexture(D, N, N); Object.assign(panels, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, channel: 1, needsUpdate: true });
  // instruments: 0 round gauges, 1 glass cockpit, 2 fighter screens, 3 boat
  const c = pic(1024, 1024), g = c.getContext('2d'); g.fillStyle = '#131416'; g.fillRect(0, 0, 1024, 1024);
  const gauge = (x, y, r, a, kind = 0) => { g.fillStyle = '#2b2d30'; g.beginPath(); g.arc(x, y, r * 1.12, 0, 7); g.fill(); g.fillStyle = '#050607'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (kind === 1) { g.save(); g.beginPath(); g.arc(x, y, r * .86, 0, 7); g.clip(); g.translate(x, y); g.rotate(a * .15); g.fillStyle = '#3f86b8'; g.fillRect(-r, -r, 2 * r, r); g.fillStyle = '#7a5230'; g.fillRect(-r, 0, 2 * r, r); g.fillStyle = '#fff'; g.fillRect(-r, -1, 2 * r, 2); g.restore(); g.fillStyle = '#ffb02e'; g.fillRect(x - r * .5, y - 2, r, 4); return; }
    g.strokeStyle = g.fillStyle = '#e8e6dc'; for (let i = 0; i < 28; i++) { const q = 2.3 + i / 27 * 4.9, l = i % 3 ? .9 : .8; g.lineWidth = i % 3 ? 1 : 2.2; g.beginPath(); g.moveTo(x + Math.cos(q) * r * .97, y + Math.sin(q) * r * .97); g.lineTo(x + Math.cos(q) * r * l, y + Math.sin(q) * r * l); g.stroke(); } g.strokeStyle = '#3fae5a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r * .93, 3, 4.6); g.stroke(); g.strokeStyle = '#c8391f'; g.beginPath(); g.arc(x, y, r * .93, 6.6, 7.1); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - Math.cos(a) * r * .2, y - Math.sin(a) * r * .2); g.lineTo(x + Math.cos(a) * r * .74, y + Math.sin(a) * r * .74); g.stroke(); };
  const screen = (x, y, w, h, kind) => { g.fillStyle = '#2a2c2f'; g.fillRect(x - 8, y - 8, w + 16, h + 16); g.fillStyle = '#04080a'; g.fillRect(x, y, w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.font = '600 13px ui-monospace,Menlo,monospace'; if (kind === 0) { g.fillStyle = '#2f79ad'; g.fillRect(x, y, w, h * .52); g.fillStyle = '#6b4a2b'; g.fillRect(x, y + h * .52, w, h); g.strokeStyle = '#fff'; g.lineWidth = 2; for (let i = -3; i < 4; i++) { const q = i % 2 ? .07 : .13; g.beginPath(); g.moveTo(x + w * (.5 - q), y + h * (.52 + i * .1)); g.lineTo(x + w * (.5 + q), y + h * (.52 + i * .1)); g.stroke(); } g.fillStyle = 'rgba(5,8,10,.7)'; g.fillRect(x + 6, y + 10, 38, h - 20); g.fillRect(x + w - 44, y + 10, 38, h - 20); g.fillStyle = '#7dff9a'; for (let i = 0; i < 6; i++) { g.fillText(String(180 - i * 10), x + 10, y + 32 + i * h / 7); g.fillText(String(900 - i * 20), x + w - 40, y + 32 + i * h / 7); } }
    else if (kind === 1) { g.strokeStyle = '#36d06b'; g.lineWidth = 1.5; for (const r of [.2, .34, .47]) { g.beginPath(); g.arc(x + w / 2, y + h * .6, w * r, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(x + w / 2, y + h * .6); g.lineTo(x + w * .8, y + h * .1); g.stroke(); g.fillStyle = '#9affb0'; for (const [a, b] of [[.3, .3], [.62, .42], [.7, .7]]) g.fillRect(x + w * a, y + h * b, 7, 7); g.fillText('RNG 20', x + 8, y + 18); }
    else { g.fillStyle = '#17323a'; g.fillRect(x, y, w, h); g.fillStyle = '#c9b98c'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h * .24); g.quadraticCurveTo(x + w * .5, y + h * .46, x, y + h * .3); g.fill(); g.strokeStyle = '#ff5ad0'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + w * .3, y + h); g.lineTo(x + w * .48, y + h * .6); g.lineTo(x + w * .8, y + h * .4); g.stroke(); } g.restore(); g.fillStyle = '#5a5e62'; for (let i = 0; i < 6; i++) g.fillRect(x + w * (i + .3) / 6, y + h + 11, w * .06, 5); };
  const sw = (x, y, n) => { for (let i = 0; i < n; i++) { g.fillStyle = '#34373a'; g.fillRect(x + i * 22, y, 14, 22); g.fillStyle = ['#c9c6bb', '#c9c6bb', '#d9542b', '#54b36a'][i % 4]; g.fillRect(x + i * 22 + 4, y + (i % 3 ? 4 : 11), 6, 7); } };
  for (const [i, x] of [70, 175, 280].entries()) { gauge(330 + x, 70, 42, 1 + i * 2, i === 1 ? 1 : 0); gauge(330 + x, 170, 42, 4 - i, 0); } for (let i = 0; i < 4; i++) { gauge(70 + (i % 2) * 90, 70 + (i >> 1) * 95, 34, i * 1.4); gauge(860 + (i % 2) * 90, 70 + (i >> 1) * 95, 34, i + .5); } sw(260, 224, 22);
  screen(60, 256 + 26, 260, 170, 0); screen(384, 256 + 26, 256, 170, 2); screen(704, 256 + 26, 260, 170, 0); sw(80, 256 + 222, 40);
  screen(70, 512 + 40, 210, 170, 1); screen(400, 512 + 20, 224, 190, 0); screen(744, 512 + 40, 210, 170, 2); gauge(340, 512 + 70, 30, 2); gauge(340, 512 + 150, 30, 4); gauge(684, 512 + 70, 30, 1); gauge(684, 512 + 150, 30, 5); sw(120, 512 + 226, 34);
  gauge(150, 768 + 110, 74, 4.4); gauge(330, 768 + 110, 74, 3); screen(470, 768 + 26, 280, 180, 2); gauge(850, 768 + 70, 42, 2.8); gauge(850, 768 + 176, 42, 5); gauge(950, 768 + 120, 42, 4); sw(470, 768 + 226, 12);
  const dial = new THREE.CanvasTexture(c); dial.colorSpace = THREE.SRGBColorSpace; dial.anisotropy = 8;
  const glass = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .03, metalness: 0, transparent: true, opacity: .3, envMapIntensity: 1.5, specularIntensity: 1, ior: 1.7, side: THREE.FrontSide, depthWrite: false });
  return (shared = { panels, mats: {
    rough: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72 }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .95 }), dark: new THREE.MeshStandardMaterial({ color: '#10181c', roughness: .08, metalness: .3 }), glass,
    lamp: new THREE.MeshBasicMaterial({ vertexColors: true }), dash: new THREE.MeshStandardMaterial({ map: dial, vertexColors: true, roughness: .35, emissive: '#ffffff', emissiveMap: dial, emissiveIntensity: .55 }),
    blur: new THREE.MeshBasicMaterial({ color: '#20242a', transparent: true, opacity: .13, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }) } });
}

/** paint: one picture per craft, with windows cut out, clearcoat, seams from the shared skin, dirt gathering low down */
function paintMaterial(tex, panels, { inner = '#3a3c3d', clear = 1, rough = .32, metal = .1, dirt = .5 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map: tex, vertexColors: true, roughness: rough, metalness: metal, clearcoat: clear, clearcoatRoughness: .08, normalMap: panels, normalScale: new THREE.Vector2(.55, .55), side: THREE.DoubleSide, alphaTest: .5, alphaToCoverage: true }), In = new THREE.Color(inner);
  m.onBeforeCompile = (s) => {
    s.uniforms.uInner = { value: In }; s.vertexShader = 'varying vec3 vOb;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb=position;');
    s.fragmentShader = `varying vec3 vOb; uniform vec3 uInner; float gDirt=0.;
      float dh(vec3 p){ return fract(sin(dot(p,vec3(12.99,78.23,37.7)))*43758.5); } float dn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb*=mix(.42,1.,texture2D(normalMap,vNormalMapUv).a);
        gDirt=${dirt.toFixed(2)}*smoothstep(.42,.85,dn(vOb*vec3(5.,5.,1.3))*.6+dn(vOb*vec3(19.,17.,4.))*.4)*(.35+.65*smoothstep(2.1,.5,vOb.y)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.50,.45,.38)+vec3(.012,.010,.007),gDirt*.7);
        if(!gl_FrontFacing) diffuseColor.rgb=uInner;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=gl_FrontFacing?min(1.,roughnessFactor+gDirt*.5):.9;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=gl_FrontFacing?1.-gDirt*.7:0.;');
  };
  m.customProgramCacheKey = () => 'craft-paint' + dirt; return m;
}

/** draw on a craft's skin in metres. side +1 = left (+x), -1 = right */
function painter(B, mobile, base) {
  const W = mobile ? 1024 : 2048, H = W / 2, c = pic(W, H), g = c.getContext('2d'), X = (z) => (z - B.z0) / (B.z1 - B.z0) * W, Yv = (v) => (1 - (.3 + .7 * v)) * H, px = W / (B.z1 - B.z0);
  g.fillStyle = base; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
  const at = (z, y, s) => { let v = vOf(B.angY(z, y, s)); if (s > 0 && v > .75) v = 0; if (s < 0 && v < .25) v = 1; return [X(z), Yv(v)]; }, top = (z, x) => [X(z), Yv(vOf(B.angX(z, x)))];
  const path = (P, open) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); if (!open) g.closePath(); };
  const dense = (pts, f) => { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; for (let k = 0; k < 10; k++) o.push(f(lerp(a[0], b[0], k / 10), lerp(a[1], b[1], k / 10))); } return o; };
  // cut a hole with a dark rubber seal and a row of fasteners round it
  const cut = (P, seal = .035, col = '#17181a', frame) => { if (frame) { path(P); g.strokeStyle = frame; g.lineWidth = seal * px * 5; g.stroke(); } path(P); g.strokeStyle = col; g.lineWidth = seal * px * 2; g.stroke(); g.save(); path(P); g.globalCompositeOperation = 'destination-out'; g.fill(); g.restore(); };
  const round = (z, y, w, h, r, s) => { const o = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; o.push(at(z + pw(Math.cos(a), r) * w / 2, y + pw(Math.sin(a), r) * h / 2, s)); } return o; };
  return { c, g, W, H, px, at, top, path, dense, cut, round, X, both(f) { f(1); f(-1); },
    window(pts, s, seal, frame) { cut(dense(pts, (z, y) => at(z, y, s)), seal, undefined, frame); }, roof(pts, seal, frame) { cut(dense(pts, top), seal, undefined, frame); },
    oval(z, y, w, h, s, r = .7, frame) { cut(round(z, y, w, h, r, s), .022, '#8d9092', frame); },
    band(col, pts, s) { path(dense(pts, (z, y) => at(z, y, s))); g.fillStyle = col; g.fill(); }, roofBand(col, pts) { path(dense(pts, top)); g.fillStyle = col; g.fill(); },
    seam(pts, s, w = .012, col = 'rgba(15,16,18,.75)') { path(dense(pts, (z, y) => at(z, y, s)).slice(0, -10), true); g.strokeStyle = col; g.lineWidth = Math.max(1, w * px); g.stroke(); },
    door(z, y, w, h, s, r = .35) { path(round(z, y, w, h, r, s)); g.strokeStyle = 'rgba(15,16,18,.8)'; g.lineWidth = Math.max(1.2, .014 * px); g.stroke(); const p = at(z - w * .36, y, s); g.fillStyle = '#2a2c2e'; g.fillRect(p[0] - .06 * px, p[1] - .015 * px, .12 * px, .03 * px); },
    text(str, z, y, s, size, col, font = '700') { const a = at(z, y - size / 2, s), b = at(z, y + size / 2, s), k = Math.abs(a[1] - b[1]) / (size * px); g.save(); g.translate(X(z), (a[1] + b[1]) / 2); g.scale(s > 0 ? -1 : 1, (s > 0 ? 1 : -1) * k); g.font = `${font} ${size * px}px "Helvetica Neue",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(str, 0, 0); g.restore(); },
    /** paint a wing panel; f draws in a box: x = root to tip, y = leading to trailing edge */
    wing(rect, f) { g.save(); const [u, v, w, h] = R[rect]; g.beginPath(); g.rect(u * W, (1 - v - h) * H, w * W, h * H); g.clip(); g.translate(u * W, (1 - v - h) * H); f(g, w * W, h * H); g.restore(); },
    /** lettering on a fin, upright on both sides */
    fin(str, at0, at1, size, col, ratio) { for (const r of ['fin', 'finR']) this.wing(r, (q, w, h) => { q.translate(w * at0, h * at1); r === 'fin' ? q.transform(0, 1, -1, 0, 0, 0) : q.transform(0, -1, -1, 0, 0, 0); q.scale(ratio, 1); q.font = `800 ${size * w}px "Helvetica Neue",Arial,sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = col; q.fillText(str, 0, 0); }); },
    streaks(n, col, len) { for (let i = 0; i < n; i++) { const x = Math.random() * W, y = Math.random() * H * .7, l = (.3 + Math.random()) * len * px, q = g.createLinearGradient(x, 0, x - l, 0); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = q; g.fillRect(x - l, y, l, 1 + Math.random() * .03 * px); g.globalCompositeOperation = 'source-over'; } },
    done() { g.save(); g.fillStyle = '#ffffff'; const [u, v, w, h] = R.white; g.fillRect(u * W, (1 - v - h) * H, w * W, h * H); g.restore(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; } };
}
const flaps = (q, w, h, cuts, hinge = .74, col = 'rgba(12,14,16,.8)') => { q.strokeStyle = col; q.lineWidth = Math.max(1.2, h * .014); for (const [a, b] of cuts) { q.beginPath(); q.moveTo(w * a, h); q.lineTo(w * a, h * hinge); q.lineTo(w * b, h * hinge); q.lineTo(w * b, h); q.stroke(); } q.beginPath(); q.moveTo(0, h * .12); q.lineTo(w, h * .12); q.stroke(); };

/* ------------------------------------------------------------ rotors and propellers */
function rotor(C, axis, n, len, chord, { hub = .16, twist = -.12, color = '#1d2023', tip = '#d8b13a', cone = 0, spinner = null, pitch = .3, start = .12 } = {}) {
  const K = kit(true); for (let i = 0; i < n; i++) {
    const L = kit(true); L.wing('rough', color, [[len * start, 0, chord * .22, chord * .55, .03], [len * .24, 0, chord * .3, chord, .035], [len * .93, 0, chord * .28, chord * .92, .022]], { steps: 4, twist }); L.wing('rough', tip, [[len * .93, 0, chord * .28, chord * .92, .022], [len, 0, chord * .2, chord * .62, .014]], { steps: 3 });
    for (const g of L.parts.rough) { g.rotateX(pitch); g.rotateZ(cone); g.rotateY(i / n * TAU); (K.parts.rough ||= []).push(g); }
    const a = i / n * TAU, c = Math.cos(a), s = -Math.sin(a); K.tube('rough', '#4b5054', [c * hub * .4, 0, s * hub * .4], [c * len * (start + .06), cone * len * start, s * len * (start + .06)], hub * .3, hub * .2); if (axis === 'y') { K.tube('rough', '#8d9296', [c * hub * 1.5 - s * .1, -.02, s * hub * 1.5 + c * .1], [c * hub * .9 - s * .1, -.3, s * hub * .9 + c * .1], .016); K.box('rough', '#2c2f32', c * hub * 1.5, 0, s * hub * 1.5, .16, .1, .12, .02, 0, a); }
  }
  if (axis === 'y') { K.tube('rough', '#5a6064', [0, -.12, 0], [0, .12, 0], hub, hub * .9, 24); K.tube('rough', '#6d7377', [0, -.36, 0], [0, -.3, 0], hub * 1.3, hub * 1.3, 24); K.ball('rough', '#33373a', 0, .12, 0, hub * .8, 1, .5, 1); }
  else if (spinner) { K.tube('rough', '#5a6064', [0, -.06, 0], [0, .05, 0], hub, hub, 20); }
  else K.tube('rough', '#5a6064', [0, -.08, 0], [0, .1, 0], hub, hub * .7, 16);
  let g = mergeGeometries(K.parts.rough); if (axis !== 'y') g.rotateX(PI / 2);
  if (spinner) { const S = kit(true); S.turn('rough', spinner, 0, 0, [[-.06, .2], [.02, .2], [.1, .19], [.2, .155], [.28, .105], [.33, .05], [.35, .001]], 28); g = mergeGeometries([g, ...S.parts.rough]); }
  const o = new THREE.Group(), m = new THREE.Mesh(g, C.mats.rough); m.castShadow = true; o.add(m); const disc = new THREE.Mesh(new THREE.CircleGeometry(len, 48), C.mats.blur); if (axis === 'y') disc.geometry.rotateX(-PI / 2); disc.renderOrder = 6; disc.visible = false; o.add(disc); o.userData.disc = disc; return o;
}

/* ============================================================ the craft */
const HULLS = {
  heli: skin([[2.78, 1.2, .02, .02], [2.7, 1.21, .24, .2, .15], [2.46, 1.25, .5, .43, .3, 2, 2.2], [2.05, 1.33, .74, .72, .45, 2, 2.4], [1.5, 1.42, .93, .98, .58, 2.15, 2.7], [.9, 1.5, 1.01, 1.06, .7, 2.4, 3], [.1, 1.54, 1.03, 1.08, .76, 2.7, 3.2], [-.7, 1.58, 1.0, 1.04, .78, 2.7, 3], [-1.35, 1.7, .82, .9, .78, 2.5, 2.6], [-1.95, 1.9, .54, .6, .6, 2.3, 2.3], [-2.6, 2.04, .32, .37, .38], [-3.5, 2.1, .235, .255, .26], [-5, 2.19, .175, .185, .185], [-6.1, 2.27, .14, .15, .15], [-6.6, 2.32, .1, .11, .1], [-6.75, 2.34, .01, .01]]),
  fighter: skin([[8.15, 1.6, .012, .012], [7.95, 1.605, .05, .045], [7.2, 1.64, .155, .14, .14], [6.2, 1.71, .285, .26, .25], [5.2, 1.78, .405, .38, .35, 2.05, 2.1], [4.4, 1.84, .49, .5, .42, 2.1, 2.3], [3.4, 1.9, .57, .56, .48, 2.2, 2.6], [2.4, 1.93, .64, .57, .53, 2.2, 3], [1.4, 1.95, .7, .64, .56, 2.1, 3.4], [.2, 1.95, .84, .7, .58, 2.1, 3.8], [-1.4, 1.95, .98, .66, .57, 2.3, 4], [-3.2, 1.94, 1.03, .56, .54, 2.7, 4], [-4.8, 1.92, 1.0, .47, .48, 3, 3.6], [-6.0, 1.9, .94, .4, .42, 3, 3.2], [-6.5, 1.89, .9, .36, .38, 3, 3]]),
  bizjet: skin([[7.0, 1.58, .015, .015], [6.93, 1.585, .13, .11, .11], [6.65, 1.61, .29, .245, .24], [6.1, 1.68, .48, .42, .42], [5.5, 1.76, .63, .62, .56], [4.9, 1.83, .74, .82, .67], [4.2, 1.9, .83, .9, .77], [3.2, 1.95, .88, .9, .86], [0, 1.96, .89, .9, .9], [-2.2, 1.97, .88, .89, .88], [-3.6, 2.06, .76, .79, .76], [-4.8, 2.22, .54, .58, .52], [-5.8, 2.38, .3, .34, .29], [-6.6, 2.5, .13, .14, .12], [-6.85, 2.53, .02, .02]]),
  prop: skin([[2.98, 1.36, .3, .27, .3, 2.2, 2.2], [2.9, 1.36, .37, .33, .37, 2.3, 2.3], [2.6, 1.37, .46, .39, .43, 2.6, 2.4], [1.9, 1.4, .53, .43, .47, 2.7, 2.6], [1.35, 1.44, .57, .5, .5, 2.6, 2.8], [.95, 1.48, .59, .74, .54, 2.6, 3], [.45, 1.5, .6, .86, .56, 3, 3.2], [-.3, 1.52, .6, .85, .57, 3, 3.2], [-1.0, 1.55, .54, .74, .54, 2.8, 3], [-1.8, 1.6, .42, .52, .44, 2.5, 2.6], [-2.8, 1.67, .27, .32, .29], [-3.8, 1.74, .15, .17, .16], [-4.35, 1.78, .07, .09, .08], [-4.45, 1.79, .01, .01]]),
  speedboat: skin([[-3.3, .74, 1.13, .16, .92, 6, 1.5], [-2.2, .75, 1.17, .17, .96, 6, 1.45], [-1, .77, 1.19, .18, 1.0, 5, 1.4], [.2, .8, 1.17, .2, 1.0, 4, 1.35], [1.3, .85, 1.03, .22, .96, 3.2, 1.3], [2.2, .92, .78, .22, .86, 2.6, 1.3], [2.9, 1.0, .48, .19, .68, 2.3, 1.35], [3.4, 1.08, .2, .13, .42, 2, 1.5], [3.62, 1.13, .02, .03, .06, 2, 2]]),
  jetski: skin([[-1.42, .4, .5, .14, .46, 5, 1.7], [-.9, .41, .56, .16, .52, 4, 1.6], [-.1, .43, .58, .2, .55, 3.2, 1.5], [.6, .48, .48, .26, .55, 2.6, 1.5], [1.1, .56, .3, .26, .48, 2.2, 1.5], [1.42, .63, .13, .17, .3, 2, 1.7], [1.54, .67, .01, .02]]),
  patrol: skin([[-6, 1.05, 1.82, .26, 1.5, 9, 1.8], [-4, 1.06, 1.9, .27, 1.55, 9, 1.75], [-1, 1.1, 1.94, .28, 1.6, 8, 1.65], [1.6, 1.2, 1.82, .3, 1.65, 6, 1.5], [3.4, 1.36, 1.4, .3, 1.6, 4, 1.4], [4.8, 1.52, .84, .28, 1.4, 3, 1.4], [5.8, 1.68, .32, .2, .95, 2.4, 1.5], [6.25, 1.76, .02, .04, .1, 2, 2]]),
};

const BUILD = {
  /* -------------------------------------------- Harbour helicopter */
  heli: { paint: { inner: '#4a4d4e', dirt: .4 },
    draw(P) {
      const { g } = P, sea = '#16566b', cream = '#efe8d8', rust = '#d5622f'; g.fillStyle = sea; g.fillRect(0, 0, P.W, P.H * .7);
      P.both((s) => { P.band(cream, [[2.7, 1.12], [1.4, .98], [-1.6, 1.36], [-3.2, 1.98], [-6.6, 2.28], [-6.6, 2.2], [-3.2, 1.84], [-1.6, 1.1], [1.4, .76], [2.7, 1.06]], s); P.band(rust, [[2.2, 1.18], [1.2, 1.08], [-1.7, 1.52], [-3.4, 2.04], [-3.4, 2.0], [-1.7, 1.44], [1.2, 1.02], [2.2, 1.13]], s);
        P.door(.62, 1.6, 1.12, 1.52, s); P.door(-.62, 1.66, 1.14, 1.5, s);
        P.window([[1.08, 1.5], [1.02, 2.16], [.9, 2.36], [.14, 2.4], [.14, 1.42], [.9, 1.4]], s, .03); P.window([[-.08, 1.44], [-.08, 2.4], [-.9, 2.36], [-1.12, 2.22], [-1.12, 1.6], [-.98, 1.46]], s, .03);
        P.text('HARBOUR', -3.9, 2.14, s, .19, cream, '800'); P.text('CALDER SEA RESCUE', -.5, 1.16, s, .13, sea, '800'); P.text('H-07', -5.5, 2.24, s, .15, cream, '700'); P.window([[2.5, .99], [2.3, 1.16], [1.78, 1.12], [1.86, .94], [2.24, .92]], s, .02); });
      for (const s of [1, -1]) { P.cut([...P.dense([[2.44, 1.33], [2.2, 1.3], [1.62, 1.34], [1.32, 1.5], [1.22, 2.1]], (z, y) => P.at(z, y, s)).slice(0, -10), ...P.dense([[1.2, .62], [1.2, .05], [2.42, .05]], (z, x) => P.top(z, x * s)).slice(0, -10)], .032); P.roof([[1.0, .1 * s], [1.0, .62 * s], [.2, .66 * s], [.2, .1 * s]], .03); }
      P.wing('fin', (q, w, h) => { q.fillStyle = cream; q.fillRect(0, 0, w, h); q.fillStyle = rust; q.fillRect(w * .78, 0, w * .22, h); }); P.wing('finR', (q, w, h) => { q.fillStyle = cream; q.fillRect(0, 0, w, h); q.fillStyle = rust; q.fillRect(w * .78, 0, w * .22, h); }); P.wing('tail', (q, w, h) => { q.fillStyle = cream; q.fillRect(0, 0, w, h); q.fillStyle = rust; q.fillRect(w * .8, 0, w * .2, h); }); P.streaks(80, 'rgba(20,16,12,.2)', .8);
    },
    make(K, B, C) {
      const sea = '#16566b', cream = '#efe8d8', dk = '#26292d'; K.loft('paint', '#ffffff', B, { map: true, seg: 72, sub: 9 }); K.loft('glass', '#6f8f96', B, { z: [2.6, -1.25], out: -.014, seg: 56, sub: 7 });
      // engine deck: cowling, grilles, twin exhausts
      K.loft('paint', sea, [[.62, 2.6, .05, .05], [.5, 2.62, .28, .16, .2, 2.6], [.1, 2.66, .4, .27, .3, 2.8], [-.7, 2.68, .43, .3, .4, 2.8], [-1.4, 2.62, .37, .26, .4, 2.6], [-2.0, 2.48, .24, .18, .3, 2.4], [-2.5, 2.36, .06, .05]], { seg: 44 });
      for (const s of [-1, 1]) { K.turn('metal', '#7d6f62', s * .3, 2.68, [[-1.2, .1], [-1.6, .115], [-1.95, .12], [-1.97, .11], [-1.9, .1], [-1.4, .09], [-1.4, .001]], 24); if (K.near) for (let i = 0; i < 6; i++) K.box('rough', '#15171a', s * .425, 2.74, -.05 - i * .1, .03, .19, .05, .008, 0, s * .3); }
      K.tube('metal', '#a9afb2', [0, 2.85, 0], [0, 3.2, 0], .065); K.turn; K.tube('rough', dk, [0, 2.86, 0], [0, 2.98, 0], .15, .1, 24);
      // tail: swept fin, stabiliser with end plates, tail rotor guard and gearbox
      K.wing('paint', '#ffffff', [[0, 2.28, -5.75, 1.0, .11], [0, 3.35, -6.4, .62, .06]], { up: true, top: R.fin, under: R.finR, fillet: .8, steps: 10 }); K.wing('paint', '#ffffff', [[0, 2.24, -6.0, .62, .07], [0, 1.66, -6.4, .4, .05]], { up: true, top: R.fin, under: R.finR, steps: 6 });
      for (const s of [-1, 1]) { K.wing('paint', '#ffffff', [[s * .12, 2.17, -4.55, .58, .07], [s * 1.15, 2.17, -4.6, .5, .05]], { top: R.tail, fillet: .6, steps: 8 }); K.wing('paint', '#ffffff', [[s * 1.16, 1.98, -4.5, .5, .035], [s * 1.16, 2.62, -4.75, .36, .03]], { up: true, top: R.fin, under: R.finR, steps: 4 }); }
      K.tube('rough', '#5a6064', [0, 2.35, -6.2], [.2, 2.35, -6.2], .075, .06); K.pipe('rough', dk, [[0, 1.72, -6.55], [0, 1.6, -6.75], [0, 1.66, -6.9]], .018);
      // skids
      for (const s of [-1, 1]) { K.pipe('rough', '#34383c', [[s * 1.16, .06, -1.75], [s * 1.16, .06, 0], [s * 1.16, .06, 1.7], [s * 1.16, .12, 2.1], [s * 1.15, .34, 2.42]], .048, 40, 12); for (const z of [-.85, 1.05]) K.pipe('rough', '#4a4f53', [[s * 1.16, .08, z], [s * 1.08, .36, z], [s * .86, .72, z], [s * .4, .85, z]], .042, 20, 12); K.box('rough', '#1c1e20', s * 1.18, .47, .55, .24, .035, .5, .012); K.tube('rough', '#4a4f53', [s * 1.16, .08, .75], [s * 1.18, .47, .75], .018); K.tube('rough', '#4a4f53', [s * 1.16, .08, .35], [s * 1.18, .47, .35], .018); K.light(s * 1.03, 1.32, .1, s > 0 ? [5, .25, .1] : [.1, 3.5, .7]); }
      if (!K.near) return;
      // cabin
      K.box('rough', '#2f3133', 0, .93, .2, 1.72, .06, 3.1, .01); for (const x of [.4, -.4]) { K.seat(x, 1.12, .78, { color: '#5b4634' }); K.stick(x, .97, 1.22, .5); K.tube('rough', '#1c1d1f', [x - .28, 1.0, .75], [x - .28, 1.22, 1.08], .02); for (const p of [-.09, .09]) K.box('rough', '#3b3e40', x + p, 1.05, 1.72, .08, .14, .03, .01, -.5); } for (const x of [.5, 0, -.5]) K.seat(x, 1.12, -.62, { color: '#5b4634', head: false }); K.box('rough', '#3a3c3e', 0, 1.66, -1.08, 1.5, 1.2, .05, .02);
      K.box('rough', '#1f2123', 0, 1.13, 1.62, .34, .4, .5, .04); K.dash(0, 1.46, 1.66, 1.02, .3, 0, -.12); K.box('rough', '#151618', 0, 1.655, 1.74, 1.16, .04, .3, .02);
      // nose light, wire cutter, wipers, mirrors, aerials, winch
      K.turn('metal', '#c9ced0', 0, .96, [[2.42, .001], [2.42, .08], [2.5, .1], [2.52, .1]], 20); K.ball('lamp', [2.4, 2.1, 1.6], 0, .96, 2.47, .08, 1, 1, .4); K.box('rough', dk, 0, 2.5, 1.35, .02, .24, .16, .005, .5); for (const s of [-1, 1]) K.tube('rough', '#111', [s * .1, 1.42, 2.34], [s * .5, 1.62, 1.98], .009);
      K.pipe('rough', dk, [[.35, .98, 2.28], [.5, .92, 2.55], [.6, .98, 2.72]], .012); K.ball('rough', '#d8d4c8', .6, 1.02, 2.74, .07, 1.3, 1, .5); K.tube('rough', '#dedad0', [0, 2.3, -3.4], [0, 2.72, -3.65], .012, .004); K.wing('rough', '#dedad0', [[0, .84, -.6, .22, .03], [0, .6, -.72, .12, .02]], { up: true, steps: 2 }); K.box('rough', '#c9a227', -1.02, 2.5, .25, .3, .2, .42, .05); K.tube('metal', '#aab0b3', [-1.2, 2.42, .25], [-1.2, 2.16, .25], .008); K.ball('metal', '#b34a2b', -1.2, 2.12, .25, .035); K.light(0, 3.4, -6.7, [5, .4, .2], .035); K.ball('lamp', [4, .3, .15], 0, 3.02, -1.0, .05);
      for (const s of [-1, 1]) { for (const z of [.18, -.95]) K.box('metal', '#b9bdbf', s * 1.03, 1.42, z, .02, .035, .15, .008); }
    },
    spin(C) { const r = rotor(C, 'y', 4, 5.1, .27, { hub: .17, cone: .012, pitch: .06, twist: -.1 }), t = rotor(C, 'z', 3, .66, .13, { hub: .06, pitch: .22, start: .16 }), tail = new THREE.Group(); r.position.set(0, 3.2, 0); t.rotation.y = PI / 2; tail.add(t); tail.position.set(.22, 2.35, -6.2); return [[r, 'y', 1], [t, 'z', 1.8]]; } },

  /* -------------------------------------------- Kestrel fighter */
  fighter: { paint: { inner: '#26292b', clear: .12, rough: .5, metal: .25, dirt: .75 },
    draw(P) {
      const { g, W, H } = P, a = '#77838b', d = '#58646c', n = '#3c464d'; g.fillStyle = a; g.fillRect(0, 0, W, H);
      const cam = (c, k, s0) => { for (let i = 0; i < k; i++) { const x = ((i * .618 + s0) % 1) * W, y = ((i * .377 + s0 * 2) % 1) * H, r = W * (.03 + ((i * 7) % 5) * .012); g.fillStyle = c; g.beginPath(); for (let q = 0; q <= 24; q++) { const t = q / 24 * TAU, w = r * (1 + .35 * Math.sin(t * 3 + i) + .2 * Math.sin(t * 5 + i * 2)); g.lineTo(x + Math.cos(t) * w * 1.5, y + Math.sin(t) * w * .8); } g.fill(); } }; cam(d, 26, .1); cam('#848f95', 14, .43);
      g.fillStyle = n; g.fillRect(P.X(7.15), 0, W, H * .7); g.fillStyle = '#c9cdc9'; g.fillRect(P.X(7.12), 0, W * .002, H * .7); g.fillStyle = '#2b3236'; P.path(P.dense([[4.9, .2], [4.9, -.2], [6.9, -.09], [6.9, .09]], P.top)); g.fill();
      P.roof([[4.35, .02], [4.1, .24], [3.6, .345], [2.2, .37], [1.55, .3], [1.3, .02], [1.3, -.02], [1.55, -.3], [2.2, -.37], [3.6, -.345], [4.1, -.24], [4.35, -.02]], .03, '#2b3236');
      P.both((s) => { P.text('214', 5.35, 1.84, s, .26, '#dfe2dd', '800'); P.text('FORT CALDER', -4.6, 2.1, s, .15, '#2b3236', '800'); P.text('RESCUE', 3.9, 2.12, s, .06, '#e2b53a', '700'); P.text('NO STEP', -.6, 2.42, s, .06, '#2b3236'); P.door(6.0, 1.68, .6, .2, s, .3); P.door(4.8, 1.62, .5, .2, s, .3); P.door(.4, 2.3, .7, .22, s, .3); P.door(-2.4, 2.28, .9, .2, s, .3); P.band('#c9a227', [[4.55, 2.02], [4.42, 2.02], [4.485, 1.92]], s); });
      g.strokeStyle = '#20262a'; g.lineWidth = 2; for (const z of [-5.6, -4.3, -2.9, .9, 3.0]) { g.beginPath(); g.moveTo(P.X(z), 0); g.lineTo(P.X(z), H * .7); g.stroke(); }
      for (const r of ['top', 'under']) P.wing(r, (q, w, h) => { flaps(q, w, h, [[.1, .52], [.56, .93]], .82); q.fillStyle = n; q.fillRect(0, 0, w, h * .035); q.fillRect(w * .965, 0, w * .035, h); q.fillStyle = 'rgba(30,36,40,.5)'; for (let i = 0; i < 5; i++) q.fillRect(w * (.15 + i * .16), h * .3, w * .06, h * .05); });
      for (const r of ['fin', 'finR']) P.wing(r, (q, w, h) => { flaps(q, w, h, [[.12, .8]], .74); q.fillStyle = '#b8472a'; q.fillRect(w * .82, 0, w * .09, h); q.fillStyle = n; q.fillRect(w * .92, 0, w, h); }); P.fin('KESTREL', .66, .45, .068, '#dfe2dd', .75); P.fin('214', .42, .42, .17, '#2b3236', .75); P.streaks(190, 'rgba(18,16,14,.3)', 1.3);
    },
    make(K, B) {
      const a = '#6d7981', d = '#4b565e'; K.loft('paint', '#ffffff', B, { map: true, seg: 72, sub: 8, cap: 2 });
      // bubble canopy on two bows
      const can = skin([[4.62, 2.2, .03, .02, .02], [4.35, 2.23, .2, .13, .05], [3.8, 2.3, .35, .38, .05, 2, 2], [3.2, 2.35, .405, .575, .05, 2.1, 2], [2.5, 2.38, .425, .63, .05, 2.1, 2], [1.8, 2.4, .4, .52, .05, 2.1, 2], [1.2, 2.44, .3, .32, .05, 2, 2], [.7, 2.5, .13, .13, .04, 2, 2]]); K.loft('glass', '#b08f4a', can, { seg: 44, sub: 8, arc: [-.12, PI + .12] });
      if (K.near) for (const z of [3.55, 1.62]) K.loft('rough', '#2b3236', can, { z: [z + .035, z - .035], out: .008, seg: 40, sub: 20, arc: [-.1, PI + .1] }); if (K.near) for (const s of [0, PI]) K.loft('rough', '#2b3236', can, { z: [4.4, .9], out: .012, seg: 3, sub: 8, arc: [s - .16, s + .12] });
      K.loft('paint', a, [[1.5, 2.5, .3, .3, .2], [.9, 2.52, .3, .3, .3], [-.4, 2.46, .27, .26, .4], [-2.4, 2.32, .2, .2, .4], [-4.6, 2.2, .08, .1, .3]], { seg: 28, sub: 6, cap: 1 });
      for (const s of [-1, 1]) {
        // intake: a sharp lip, a duct you can look into, fan face at the end
        const lip = [[-1.9, 1.9, .3, .45, .45, 5], [-.4, 1.89, .37, .47, .47, 6], [1.2, 1.88, .37, .47, .47, 7], [2.35, 1.88, .35, .46, .46, 8], [2.55, 1.88, .335, .445, .445, 8]], In = [[2.55, 1.88, .335, .445, .445, 8], [2.5, 1.88, .3, .41, .41, 8], [1.6, 1.88, .29, .39, .39, 6], [.4, 1.88, .29, .32, .32, 3]]; K.loft('paint', a, lip, { seg: 44, sub: 5, move: [s * .98, 0, 0] });
        { const L = K.near ? In : In.slice(0, 3); K.loft('rough', '#1c2023', L, { seg: 32, sub: 4, move: [s * .98, 0, 0], cap: 2 }); if (K.near) for (let i = 0; i < 14; i++) K.box('rough', '#565c60', s * .98 + Math.cos(i / 14 * TAU) * .17, 1.88 + Math.sin(i / 14 * TAU) * .17, .46, .26, .05, .015, 0, .5, 0, i / 14 * TAU); }
        K.box('rough', d, s * .66, 1.9, 2.3, .05, .8, 1.1, .01, 0, s * .08);
        // cranked wing with a leading edge extension that melts into the body
        K.wing('paint', '#ffffff', [[s * .62, 2.02, 4.1, 8.4, .1], [s * .98, 2.0, 2.35, 7.1, .2], [s * 1.5, 1.98, .75, 5.65, .22], [s * 4.85, 1.9, -3.05, 1.75, .06]], { top: R.top, under: R.under, steps: 9 });
        K.wing('paint', '#ffffff', [[s * .85, 1.88, -4.75, 2.15, .14], [s * 3.05, 1.84, -6.5, .95, .05]], { top: R.tail, fillet: .4, steps: 9 });
        { const x = s * .72; K.wing('paint', '#ffffff', [[x, 2.22, -3.35, 2.5, .16], [x + s * .68, 4.35, -5.55, 1.05, .05]], { up: true, top: s > 0 ? R.fin : R.fin, under: R.finR, fillet: .7, steps: 12 }); }
        // nozzle: petals, a gap, the hot pipe inside
        K.turn('rough', '#3d4347', s * .5, 1.88, [[-5.9, .46], [-6.45, .47], [-6.5, .455]], 40); K.turn('metal', '#6f665e', s * .5, 1.88, [[-6.48, .45], [-6.75, .425], [-7.05, .365], [-7.18, .33], [-7.19, .315], [-7.0, .34], [-6.7, .37], [-6.2, .33], [-5.8, .3]], 48); K.turn('lamp', [.5, .13, .03], s * .5, 1.88, [[-6.1, .3], [-6.05, .001]], 24);
        if (K.near) for (let i = 0; i < 20; i++) { const q = i / 20 * TAU, c = Math.cos(q), e = Math.sin(q); K.tube('rough', '#24282b', [s * .5 + c * .452, 1.88 + e * .452, -6.5], [s * .5 + c * .342, 1.88 + e * .342, -7.17], .011, .007, 6); }
        // stores: pylon, missile with fins, wing-tip rail
        for (const [x, y, z, l] of [[3.0, 1.55, -.7, 2.9], [4.95, 1.9, -2.6, 2.6]]) { K.turn('rough', '#dcdfdb', s * x, y, [[z - l, .001], [z - l, .06], [z - l + .03, .075], [z - .5, .075], [z - .2, .066], [z - .06, .035], [z, .001]], 20); K.turn('rough', '#b8472a', s * x, y, [[z - .8, .077], [z - .72, .077]], 20); if (K.near) for (let i = 0; i < 4; i++) for (const [q, c] of [[z - l + .42, .36], [z - .62, .2]]) { const w = kit(true); w.wing('rough', '#c9ccc8', [[.06, 0, 0, c, .014], [.24, 0, -c * .5, c * .45, .008]], { steps: 2 }); for (const m of w.parts.rough) { m.rotateZ(PI / 4 + i * PI / 2); m.translate(s * x, y, q); (K.parts.rough ||= []).push(m); } } if (x < 4) K.box('paint', d, s * x, y + .19, z - 1.25, .07, .26, 1.5, .02); else K.box('paint', d, s * (x - .06), y, z - 1.3, .12, .06, 2.1, .02); }
        // gear
        K.leg([s * 1.05, 1.5, -1.55], [s * 1.42, .42, -1.6], .062); K.wheel(s * 1.5, .4, -1.6, .4, .2); K.box('paint', a, s * 1.28, 1.05, -1.2, .03, .62, .7, .01, 0, 0, s * .32); K.box('rough', '#d8dad6', s * .92, 1.42, -1.6, .5, .02, 1.0, .01);
        K.light(s * 4.98, 1.96, -3.2, s > 0 ? [5, .25, .1] : [.1, 3.5, .7]); if (K.near) for (const x of [3.6, 4.1, 4.6]) K.tube('rough', '#15181a', [s * x, 1.9, -4.2 - (x - 3.6) * .45], [s * x, 1.9, -4.48 - (x - 3.6) * .45], .006);
      }
      K.leg([0, 1.42, 3.7], [0, .34, 3.82], .055); K.wheel(-.0, .32, 3.82, .32, .17); K.box('paint', a, .24, 1.12, 3.75, .025, .5, .95, .01, 0, 0, -.12); K.box('paint', a, -.24, 1.12, 3.75, .025, .5, .95, .01, 0, 0, .12); K.ball('lamp', [2.2, 2, 1.6], 0, .86, 3.86, .055);
      K.tube('metal', '#c4c9cb', [0, 1.6, 8.1], [0, 1.6, 8.75], .02, .008); K.light(0, 2.32, -4.9, [2.5, 2.4, 2.2], .035);
      if (!K.near) return;
      // cockpit
      K.box('rough', '#1c1f21', 0, 1.78, 2.9, .72, .05, 2.6, .01); for (const s of [-1, 1]) { K.box('rough', '#2a2e30', s * .33, 2.14, 2.75, .16, .2, 1.3, .02); if (K.near) for (let i = 0; i < 5; i++) K.box('lamp', i % 2 ? [.05, .3, .12] : [.35, .2, .04], s * .33, 2.245, 2.4 + i * .13, .07, .006, .06, 0); }
      K.box('rough', '#23282a', 0, 2.2, 1.98, .46, .95, .18, .05, -.2); K.seat(0, 2.0, 2.42, { color: '#41463c', w: .42, back: .62, tilt: .24 }); K.box('rough', '#8c3a22', 0, 2.78, 2.02, .3, .16, .16, .04); K.pipe('rough', '#e2b53a', [[-.06, 2.1, 2.72], [0, 2.2, 2.74], [.06, 2.1, 2.72]], .012, 12, 6);
      K.dash(0, 2.24, 3.42, .62, .3, 2, -.3); K.box('rough', '#15181a', 0, 2.43, 3.56, .68, .05, .4, .03); K.box('rough', '#15181a', 0, 2.47, 3.46, .2, .07, .2, .02); { const g = K.box('glass', '#79c98a', 0, 2.62, 3.44, .2, .22, .006, 0, .42); void g; } for (const s of [-1, 1]) K.tube('rough', '#202427', [s * .1, 2.5, 3.4], [s * .1, 2.72, 3.5], .006);
      K.stick(.24, 2.2, 2.86, .22); K.box('rough', '#17191b', -.3, 2.3, 2.95, .06, .14, .1, .02);
      for (const [x, z] of [[0, 5.0], [0, -1.6]]) K.wing('rough', '#2b3236', [[x, z > 0 ? 2.12 : 2.6, z, .26, .025], [x, z > 0 ? 2.32 : 2.86, z - .14, .13, .015]], { up: true, steps: 2 });
    } },

  /* -------------------------------------------- Calder private jet */
  bizjet: { paint: { inner: '#cfc6b4', dirt: .22, rough: .26 },
    draw(P) {
      const { g, W, H } = P, w = '#f2f0ea', b = '#17384f', gold = '#c39a4e'; g.fillStyle = w; g.fillRect(0, 0, W, H); g.fillStyle = b; g.fillRect(0, H * .7 - H * .7 * .115, W, H * .7 * .115); g.fillRect(0, 0, W, H * .7 * .115);
      P.both((s) => { P.band(b, [[6.7, 1.5], [4.8, 1.5], [-2.4, 1.62], [-4.4, 2.0], [-6.8, 2.52], [-6.8, 2.35], [-4.2, 1.75], [-2.4, 1.2], [4.6, 1.2], [6.7, 1.44]], s); P.band(gold, [[6.8, 1.555], [4.8, 1.555], [-2.4, 1.69], [-4.5, 2.08], [-6.8, 2.6], [-6.8, 2.55], [-4.45, 2.02], [-2.4, 1.64], [4.8, 1.515], [6.8, 1.515]], s);
        for (let i = 0; i < 7; i++) P.oval(2.55 - i * .78, 2.22, .34, .46, s, .62, '#dcdad3'); P.text('CALDER', -3.35, 2.42, s, .2, b, '300'); P.text('PC-218', -5.1, 2.4, s, .15, b, '700'); P.door(-3.4, 2.0, .5, .4, s); P.door(5.9, 1.62, .5, .25, s);
        P.window([[5.62, 2.06], [5.12, 2.12], [4.86, 2.2], [4.78, 2.5], [4.95, 2.53]], s, .028); P.window([[4.76, 2.2], [4.42, 2.24], [4.36, 2.5], [4.7, 2.51]], s, .028); });
      for (const s of [1, -1]) P.cut([...P.dense([[5.74, 2.05], [5.05, 2.56]], (z, y) => P.at(z, y, s)).slice(0, 11), ...P.dense([[5.1, .035], [5.76, .035]], (z, x) => P.top(z, x * s)).slice(0, 11)], .026);
      P.door(3.55, 1.98, .82, 1.46, 1, .3); P.text('EXIT', 3.55, 1.38, 1, .05, '#8b8f90');
      P.wing('top', (q, W2, H2) => { flaps(q, W2, H2, [[.06, .56], [.6, .94]], .74); q.fillStyle = '#c9ccce'; q.fillRect(0, 0, W2, H2 * .07); }); P.wing('under', (q, W2, H2) => { flaps(q, W2, H2, [[.06, .56], [.6, .94]], .74); q.fillStyle = '#c9ccce'; q.fillRect(0, 0, W2, H2 * .07); });
      for (const r of ['fin', 'finR']) P.wing(r, (q, W2, H2) => { q.fillStyle = b; q.fillRect(0, 0, W2, H2); q.strokeStyle = gold; q.lineWidth = H2 * .05; for (let i = 0; i < 3; i++) { q.beginPath(); for (let k = 0; k <= 30; k++) q.lineTo(W2 * (.42 + i * .1 + .035 * Math.sin(k / 30 * TAU * 1.5 + i * .6)), H2 * k / 30); q.stroke(); } flaps(q, W2, H2, [[.1, .9]], .72, 'rgba(0,0,0,.6)'); }); P.wing('tail', (q, W2, H2) => flaps(q, W2, H2, [[.08, .94]], .72)); P.streaks(40, 'rgba(40,36,30,.1)', 1);
    },
    make(K, B) {
      const w = '#f2f0ea', b = '#17384f'; K.loft('paint', '#ffffff', B, { map: true, seg: 64, sub: 5 }); K.loft('glass', '#5f7780', B, { z: [5.85, -2.6], out: -.016, seg: 40, sub: 4 });
      // belly fairing
      K.loft('paint', b, [[2.4, 1.2, .05, .05], [1.9, 1.2, .55, .2, .2, 3], [.5, 1.2, .82, .28, .3, 4], [-1.4, 1.2, .82, .28, .3, 4], [-2.4, 1.24, .5, .2, .16, 3], [-2.9, 1.3, .05, .05]], { seg: 36, sub: 5 });
      for (const s of [-1, 1]) {
        K.wing('paint', '#ffffff', [[s * .55, 1.3, 1.75, 3.15, .34], [s * 2.3, 1.42, .75, 2.2, .24], [s * 6.75, 1.76, -1.35, 1.1, .1]], { top: R.top, under: R.under, fillet: .7, steps: 7 });
        // winglet, curving up out of the wing
        { const n = K.near ? 14 : 4, sec = []; for (let i = 0; i <= n; i++) { const t = i / n, q = ease(Math.min(1, t * 2.2)) * 1.32, r = t < .45 ? t / .45 : 1; const x = 6.75 + (t < .45 ? Math.sin(q) * .3 : .29 + (t - .45) * .32), y = 1.76 + (t < .45 ? (1 - Math.cos(q)) * .32 : .24 + (t - .45) * 1.75); void r; sec.push([s * x, y, -1.35 - t * 1.0, lerp(1.1, .45, t), lerp(.1, .04, t)]); } const M = 9, rows = [[], []]; sec.forEach((q, i) => { const p = sec[Math.max(0, i - 1)], u = sec[Math.min(n, i + 1)], dx = u[0] - p[0], dy = u[1] - p[1], l = Math.hypot(dx, dy), nx = -dy / l * s, ny = dx / l * s; for (const k of [0, 1]) rows[k].push(Array.from({ length: M + 1 }, (_, j) => { const a = j / M, h = Math.sin(Math.sqrt(a) * PI) * .5 * q[4] * (k ? -1 : 1); return [q[0] + nx * h, q[1] + ny * h, q[2] - a * q[3]]; })); }); for (const k of [0, 1]) K.sheet('paint', b, rows[k], false, { flip: (k === 1) === (s > 0) ? false : true, uv: { a: rows[k].flat().flatMap(() => BLANK), b: rows[k].flat().flatMap(() => [.25, .25]) } }); }
        // engine: polished lip, fan, cowl, core exhaust
        const x = s * 1.38, y = 2.66; K.turn('metal', '#dfe4e6', x, y, [[-2.72, .43], [-2.6, .415], [-2.53, .385], [-2.55, .35], [-2.68, .335]], 44); K.turn('paint', w, x, y, [[-4.75, .34], [-4.3, .42], [-3.6, .47], [-3.0, .462], [-2.72, .431]].reverse().reverse(), 44); K.turn('rough', '#2a2d2f', x, y, [[-2.68, .335], [-3.0, .33], [-3.02, .001]].reverse(), 36);
        if (K.near) { for (let i = 0; i < 22; i++) { const q = i / 22 * TAU, g = kit(true); g.box('metal', '#7e868a', .2, 0, 0, .27, .075, .012, 0, .75); for (const m of g.parts.metal) { m.rotateZ(q); m.translate(x, y, -2.93); (K.parts.metal ||= []).push(m); } } K.turn('rough', '#15171a', x, y, [[-2.96, .1], [-2.86, .085], [-2.76, .04], [-2.72, .001]], 20); }
        K.turn('metal', '#8b8279', x, y, [[-5.12, .22], [-5.1, .235], [-4.75, .3], [-4.5, .33]], 36); K.turn('rough', '#1c1d1f', x, y, [[-4.6, .001], [-4.7, .29], [-5.1, .22]].reverse().reverse(), 28); K.turn('metal', '#6f675f', x, y, [[-5.35, .001], [-5.2, .05], [-4.8, .12]], 20); K.wing('paint', w, [[s * .6, 2.55, -2.9, 1.9, .16], [s * 1.05, 2.62, -3.0, 1.7, .13]], { steps: 4 });
        // T-tail
        K.wing('paint', '#ffffff', [[s * .02, 4.62, -5.75, 1.5, .14], [s * 2.45, 4.66, -6.65, .75, .06]], { top: R.tail, steps: 10 });
        K.leg([s * 1.55, 1.28, -.5], [s * 1.62, .42, -.55], .065); for (const o of [-.13, .13]) K.wheel(s * 1.62 + o, .36, -.55, .36, .15); K.box('paint', w, s * 1.92, .92, -.5, .025, .7, .62, .01, 0, 0, s * .06); K.light(s * 7.06, 2.0, -1.65, s > 0 ? [5, .25, .1] : [.1, 3.5, .7]); K.ball('lamp', [2.4, 2.2, 1.8], s * .85, 1.32, 1.72, .06);
      }
      K.wing('paint', '#ffffff', [[0, 2.55, -3.3, 3.2, .24], [0, 3.1, -4.35, 2.35, .19], [0, 4.68, -5.6, 1.6, .13]], { up: true, top: R.fin, under: R.finR, fillet: .5, steps: 9 }); K.loft('paint', w, [[-5.35, 4.66, .02, .02], [-5.6, 4.66, .1, .1], [-6.4, 4.66, .11, .1], [-7.3, 4.66, .04, .04], [-7.4, 4.66, .01, .01]], { seg: 20, sub: 4 });
      K.leg([0, 1.25, 4.72], [0, .32, 4.85], .05); for (const o of [-.1, .1]) K.wheel(o, .3, 4.85, .3, .11); for (const s of [-1, 1]) K.box('paint', b, s * .22, 1.0, 4.85, .02, .42, .9, .01, 0, 0, s * .15); K.light(0, 2.9, -1.2, [5, .4, .2], .05);
      if (!K.near) return;
      // cabin and flight deck
      K.box('rough', '#6d5a48', 0, 1.4, .8, 1.3, .05, 6.4, .01); K.box('rough', '#6d5a48', 0, 1.46, 4.5, 1.0, .05, 1.5, .01); for (const x of [.36, -.36]) { K.seat(x, 1.68, 4.42, { color: '#2e2a27', w: .44, back: .66 }); K.yoke(x * .95, 1.98, 4.98); } K.box('rough', '#26282b', 0, 1.68, 4.72, .22, .3, .8, .03); for (const x of [-.05, .05]) K.box('rough', '#d8d4c8', x, 1.88, 4.7, .03, .12, .05, .01, .3); K.dash(0, 2.0, 5.2, 1.12, .3, 1, -.14); K.box('rough', '#17191b', 0, 2.17, 5.34, 1.12, .04, .3, .02); for (const s of [-1, 1]) { K.box('rough', '#d9cfba', s * .5, 1.92, 3.98, .5, .95, .05, .02); K.box('rough', '#d9cfba', s * .38, 2.45, 3.98, .3, .4, .05, .02); } K.box('rough', '#2b2d30', 0, 2.62, 4.75, .4, .04, .5, .02);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) K.seat(s * .48, 1.64, 2.35 - i * 1.05, { color: '#cdbb9c', w: .5 }); for (const z of [2.0, -.2]) K.box('rough', '#5b3a22', .5, 1.86, z, .5, .04, .34, .015);
      for (const s of [-1, 1]) K.tube('metal', '#c4c9cb', [s * .56, 1.72, 5.9], [s * .7, 1.7, 6.02], .012); K.wing('rough', '#e7e4dc', [[0, 2.84, 1.4, .34, .035], [0, 3.06, 1.2, .18, .02]], { up: true, steps: 2 }); K.wing('rough', '#e7e4dc', [[0, 1.0, .6, .3, .035], [0, .8, .46, .16, .02]], { up: true, steps: 2 }); for (const s of [-1, 1]) K.tube('rough', '#141517', [s * .08, 2.2, 5.62], [s * .3, 2.45, 5.18], .01);
    } },

  /* -------------------------------------------- Skipper propeller plane */
  prop: { paint: { inner: '#a89f8e', dirt: .4, rough: .3 },
    draw(P) {
      const { g, W, H } = P, w = '#f0ebdf', r = '#bb3a20', n = '#1f3a48'; g.fillStyle = w; g.fillRect(0, 0, W, H);
      P.both((s) => { P.band(r, [[2.95, 1.5], [1.4, 1.42], [-1.2, 1.5], [-4.4, 1.86], [-4.4, 1.7], [-1.2, 1.18], [1.4, 1.12], [2.95, 1.3]], s); P.band(n, [[2.95, 1.55], [1.4, 1.485], [-1.2, 1.56], [-4.4, 1.9], [-4.4, 1.875], [-1.2, 1.525], [1.4, 1.445], [2.95, 1.52]], s); P.door(.42, 1.6, .98, 1.2, s); P.window([[.86, 1.68], [.8, 2.05], [.62, 2.2], [-.02, 2.22], [-.02, 1.66]], s, .025); P.window([[-.16, 1.66], [-.16, 2.22], [-.72, 2.17], [-1.0, 2.0], [-1.0, 1.7]], s, .025); P.text('SKIPPER', -2.05, 1.45, s, .17, w, '800'); P.text('PC-40', -3.3, 1.63, s, .13, w, '700'); P.door(2.25, 1.6, .8, .3, s, .3); for (let i = 0; i < 5; i++) P.seam([[1.75 - i * .07, 1.42], [1.71 - i * .07, 1.24]], s, .022); });
      P.cut([...P.dense([[1.5, 1.86], [1.02, 1.74], [.94, 2.05]], (z, y) => P.at(z, y, 1)).slice(0, -10), ...P.dense([[.72, .4], [.72, -.4]], P.top).slice(0, -10), ...P.dense([[.94, 2.05], [1.02, 1.74], [1.5, 1.86]], (z, y) => P.at(z, y, -1)).slice(0, -10)], .03);
      g.fillStyle = '#22282b'; P.path(P.dense([[1.55, .3], [1.55, -.3], [2.9, -.26], [2.9, .26]], P.top)); g.fill();
      for (const k of ['top', 'under']) P.wing(k, (q, a, b) => { q.fillStyle = r; q.fillRect(a * .8, 0, a * .2, b); q.fillStyle = n; q.fillRect(a * .785, 0, a * .012, b); flaps(q, a, b, [[.05, .5], [.53, .95]], .76); if (k === 'top') { q.fillStyle = '#5a6064'; q.beginPath(); q.arc(a * .2, b * .3, b * .05, 0, 7); q.fill(); } }); for (const k of ['fin', 'finR']) P.wing(k, (q, a, b) => { q.fillStyle = r; q.fillRect(0, 0, a, b); q.fillStyle = w; q.fillRect(a * .72, 0, a * .05, b); flaps(q, a, b, [[.05, .92]], .66); }); P.fin('PC-40', .5, .42, .105, w, .7); P.wing('tail', (q, a, b) => { flaps(q, a, b, [[.08, .94]], .62); q.fillStyle = r; q.fillRect(a * .86, 0, a, b); }); P.streaks(60, 'rgba(30,24,18,.2)', .8);
    },
    make(K, B) {
      const w = '#f0ebdf', r = '#bb3a20'; K.loft('paint', '#ffffff', B, { map: true, seg: 64, sub: 8 }); K.loft('glass', '#83a0a6', B, { z: [1.62, -1.15], out: -.012, seg: 48, sub: 7 });
      // nose bowl with cooling inlets and an air scoop
      K.turn('rough', '#15171a', 0, 1.36, [[2.96, .29], [2.97, .001]], 24); for (const s of [-1, 1]) { K.loft('metal', '#c9cdcf', [[2.99, 1.42, .1, .065, .065, 3], [2.93, 1.42, .085, .05, .05, 3]], { seg: 24, sub: 3, move: [s * .22, 0, 0] }); K.pipe('metal', '#7b6e60', [[s * .2, 1.0, 2.15], [s * .22, .86, 2.02], [s * .23, .8, 1.8]], .035, 14, 12); } K.loft('paint', r, [[2.8, .94, .02, .02], [2.72, .94, .13, .09, .09, 3], [2.2, .97, .15, .09, .1, 3], [1.5, 1.0, .02, .02]], { seg: 24, sub: 5 });
      for (const s of [-1, 1]) {
        K.wing('paint', '#ffffff', [[s * .1, 2.38, .92, 1.62, .23], [s * 2.6, 2.44, .9, 1.6, .22], [s * 5.35, 2.52, .76, 1.18, .13]], { top: R.top, under: R.under, steps: 11 });
        // streamlined struts
        for (const [a, b, c] of [[[.54, 1.02, .42], [2.62, 2.36, .5], .12], [[1.35, 1.54, .45], [1.75, 2.36, .1], .05]]) { const A = new V3(s * a[0], a[1], a[2]), L = new V3(s * b[0], b[1], b[2]); K.wing('paint', w, [[A.x, A.y, A.z + c / 2, c * 1.4, c * .4], [L.x, L.y, L.z + c / 2, c * 1.4, c * .4]], { steps: 3 }); }
        K.wing('paint', '#ffffff', [[s * .1, 1.8, -3.35, .98, .1], [s * 1.75, 1.8, -3.55, .62, .05]], { top: R.tail, fillet: .5, steps: 8 });
        // sprung leg, wheel in a spat
        K.pipe('paint', w, [[s * .3, .98, -.2], [s * .7, .82, -.2], [s * 1.12, .42, -.16], [s * 1.2, .32, -.14]], .05, 18, 12); K.wheel(s * 1.25, .3, -.1, .3, .15); K.loft('paint', r, [[.42, .32, .02, .02], [.3, .34, .1, .11, .09, 2.4], [0, .36, .135, .2, .1, 2.6], [-.3, .36, .11, .14, .08, 2.4], [-.62, .36, .03, .04], [-.7, .36, .005, .005]], { seg: 28, sub: 5, move: [s * 1.25, .02, -.08] });
        K.light(s * 5.42, 2.52, .3, s > 0 ? [5, .25, .1] : [.1, 3.5, .7], .04); K.box('metal', '#b9bdbf', s * .61, 1.52, .02, .02, .03, .12, .008);
      }
      K.wing('paint', '#ffffff', [[0, 1.84, -2.5, 1.9, .1], [0, 2.1, -3.15, 1.3, .1], [0, 3.2, -3.8, .78, .06]], { up: true, top: R.fin, under: R.finR, steps: 8 }); K.leg([0, 1.0, 2.3], [0, .3, 2.42], .038); K.wheel(0, .27, 2.42, .27, .13); K.box('rough', '#8d9294', .085, .4, 2.42, .02, .34, .05, .008); K.box('rough', '#8d9294', -.085, .4, 2.42, .02, .34, .05, .008); K.light(0, 3.24, -4.05, [5, .4, .2], .035); K.ball('lamp', [2.3, 2.1, 1.6], 0, 1.17, 2.9, .06, 1, 1, .5);
      if (!K.near) return;
      K.box('rough', '#4a4038', 0, 1.0, .1, 1.0, .04, 2.4, .01); K.seat(0, 1.36, .22, { color: '#7a4a2c', w: .5, back: .66 }); K.seat(0, 1.36, -.68, { color: '#7a4a2c', w: .8, back: .6, head: false }); K.dash(0, 1.7, 1.02, 1.0, .25, 0, -.12); K.box('rough', '#17191b', 0, 1.845, 1.15, 1.06, .035, .26, .015); K.yoke(0, 1.62, .84); K.stick(-.28, 1.45, .9, .1); K.box('rough', '#1c1d1f', 0, 2.2, .82, .3, .06, .03, .01);
      K.tube('rough', '#d8d5cc', [0, 2.6, -.5], [0, 3.0, -.75], .01, .003); K.tube('metal', '#c4c9cb', [2.0, 2.2, 1.05], [2.0, 2.2, 1.3], .01); K.tube('rough', '#8d9294', [2.0, 2.38, .95], [2.0, 2.2, 1.05], .01); K.pipe('metal', '#9aa0a3', [[.62, 1.02, .3], [.8, .85, .3], [.86, .85, .22]], .014, 10, 8);
    },
    spin(C) { const p = rotor(C, 'z', 3, 1.06, .17, { hub: .1, pitch: .5, twist: .35, spinner: '#bb3a20', start: .16 }); p.position.set(0, 1.36, 3.04); return [[p, 'z', 1]]; } },

  /* -------------------------------------------- speedboat */
  speedboat: { paint: { inner: '#d8d1c0', dirt: .18, rough: .22 }, seams: false,
    draw(P) {
      const { g, W, H } = P, w = '#efeadd', r = '#c02f1a', n = '#1b2a33'; g.fillStyle = w; g.fillRect(0, 0, W, H);
      P.both((s) => { P.band(n, [[-3.4, .06], [3.4, .3], [3.5, .5], [-3.4, -.3]], s); P.band(r, [[3.5, 1.06], [2.6, .92], [0, .7], [-3.4, .6], [-3.4, .42], [0, .46], [2.4, .68], [3.4, .94]], s); P.band('#e9b949', [[3.5, 1.09], [2.6, .955], [0, .74], [-3.4, .645], [-3.4, .62], [0, .715], [2.6, .93], [3.5, 1.07]], s); P.text('BORDERLESS 27', -1.7, .52, s, .15, w, '800'); P.text('CG 4471', 2.0, .5, s, .11, n, '700'); });
      P.roof([[1.02, .5], [.7, .86], [-2.75, .92], [-2.75, -.92], [.7, -.86], [1.02, -.5]], .03); g.strokeStyle = '#b8894f'; for (let i = -9; i <= 9; i++) { g.lineWidth = 2; g.beginPath(); for (let k = 0; k <= 12; k++) { const z = lerp(1.3, 3.1, k / 12); g.lineTo(...P.top(z, i * .06 * (1 - k / 16))); } g.stroke(); }
    },
    make(K, B) {
      const w = '#efeadd', tan = '#c9a87c', wood = '#8a5c36'; K.loft('paint', '#ffffff', B, { map: true, seg: 72, sub: 8, cap: 1, seams: false });
      // rubbing strake and rails follow the sheer
      for (const s of [-1, 1]) { const at = (z, up, o) => { const q = B.at(B.tz(z)); return [s * (q[2] + o), q[1] + up, z]; }; K.pipe('rough', '#1a1c1e', Array.from({ length: 12 }, (_, i) => at(-3.3 + i * .61, 0, .005)), .028, 44, 8); K.pipe('metal', '#d5dadd', [at(1.0, .2, -.16), at(1.05, .42, -.16), at(1.8, .45, -.14), at(2.6, .44, -.1), at(3.2, .4, -.06), [s * .02, 1.5, 3.42]], .016, 40, 10); for (const z of [1.7, 2.5]) K.tube('metal', '#d5dadd', at(z, .16, -.14), at(z, .44, -.13), .012); for (const z of [-2.9, 0, 2.9]) K.box('metal', '#d5dadd', ...at(z, .2, -.12), .035, .04, .2, .012); }
      // cockpit
      K.box('rough', wood, 0, .5, -.95, 1.86, .05, 3.9, .01); if (K.near) for (let i = -8; i <= 8; i++) K.box('rough', '#3c281a', i * .11, .528, -.95, .008, .004, 3.8, 0);
      const mk = (x, z) => { K.box('rough', tan, x, .84, z, .56, .16, .54, .06, -.05); K.box('rough', tan, x, 1.16, z - .3, .56, .62, .16, .07, -.18); K.box('rough', '#efe6d2', x, 1.18, z - .21, .34, .5, .06, .03, -.18); K.tube('metal', '#c4c9cb', [x, .52, z], [x, .78, z], .06, .06, 16); K.box('rough', '#7d3a22', x, 1.4, z - .33, .42, .05, .1, .02, -.18); }; mk(.5, -1.0); mk(-.5, -1.0);
      K.box('rough', tan, 0, .78, -2.35, 1.66, .3, .56, .08); K.box('rough', tan, 0, 1.05, -2.64, 1.66, .42, .15, .07, -.12); if (K.near) for (let i = -3; i <= 3; i++) K.box('rough', '#8f7048', i * .235, .935, -2.35, .008, .012, .52, 0);
      K.box('paint', w, .5, .92, .3, .78, .72, .5, .1, .12); K.box('paint', w, -.5, .86, .3, .72, .6, .5, .1, .12); K.dash(.5, 1.22, .03, .62, .2, 3, -.35); K.pipe('rough', '#17181a', Array.from({ length: 21 }, (_, i) => [.5 + Math.cos(i / 20 * TAU) * .17, 1.13 + Math.sin(i / 20 * TAU) * .155, -.13 + Math.sin(i / 20 * TAU) * .07]), .017, 40, 8); for (const a of [.5, 2.6, 4.7]) K.tube('metal', '#c4c9cb', [.5, 1.13, -.1], [.5 + Math.cos(a) * .16, 1.13 + Math.sin(a) * .145, -.13 + Math.sin(a) * .066], .01); K.box('rough', '#1c1d1f', .86, 1.12, -.15, .05, .18, .06, .015, .3);
      // wraparound screen with a frame
      { const n = K.near ? 24 : 6, lo = [], hi = []; for (let i = 0; i <= n; i++) { const a = lerp(-1.25, 1.25, i / n), x = Math.sin(a) * .98, z = .42 + Math.cos(a) * .52; lo.push([x, 1.0 + .02 * Math.cos(a), z]); hi.push([x * .93, 1.46, z - .3]); } K.sheet('glass', '#6f98a0', [lo, hi], false, {}); K.sheet('glass', '#6f98a0', [lo, hi], false, { flip: true }); K.pipe('metal', '#d5dadd', hi, .013, 36, 8); K.pipe('metal', '#d5dadd', lo, .012, 36, 8); }
      K.pipe('metal', '#e2e6e8', [[-1.05, .95, -1.95], [-1.02, 1.7, -2.05], [-.88, 2.1, -2.12], [-.5, 2.2, -2.14], [.5, 2.2, -2.14], [.88, 2.1, -2.12], [1.02, 1.7, -2.05], [1.05, .95, -1.95]], .033, 60, 14); K.light(.12, 2.27, -2.14, [2.6, 2.5, 2.3], .04); K.light(.1, 1.2, 3.42, [5, .25, .1], .03); K.light(-.1, 1.2, 3.42, [.1, 3.5, .7], .03);
      // outboard: cowl, leg, plate, propeller
      K.loft('paint', '#23282d', [[-3.42, 1.18, .05, .05], [-3.46, 1.18, .2, .22, .3, 3], [-3.62, 1.2, .245, .3, .4, 3], [-3.9, 1.2, .245, .3, .4, 3], [-4.12, 1.17, .2, .22, .34, 2.8], [-4.2, 1.15, .03, .03]], { seg: 36, sub: 6 }); K.loft('rough', '#c02f1a', [[-3.5, 1.02, .232, .035, .035, 3], [-3.66, 1.02, .258, .035, .035, 3], [-3.92, 1.02, .258, .035, .035, 3], [-4.1, 1.02, .215, .035, .035, 3]], { seg: 36, sub: 5 }); K.box('rough', '#2b3035', 0, .74, -3.42, .3, .42, .22, .04); K.wing('rough', '#23282d', [[0, .85, -3.52, .5, .22], [0, .1, -3.6, .38, .14], [0, -.5, -3.62, .34, .1]], { up: true, steps: 6 }); K.box('rough', '#23282d', 0, .02, -3.85, .32, .025, .62, .01); K.turn('rough', '#23282d', 0, -.3, [[-4.05, .05], [-3.9, .075], [-3.6, .07], [-3.42, .001]], 18); for (let i = 0; i < 3 && K.near; i++) { const a = i / 3 * TAU; K.box('metal', '#c4c9cb', Math.cos(a) * .12, -.3 + Math.sin(a) * .12, -4.0, .16, .11, .014, .005, 0, .5, a); }
      K.box('rough', wood, .82, .4, -3.55, .6, .04, .44, .01); K.box('rough', wood, -.82, .4, -3.55, .6, .04, .44, .01); if (K.near) { K.pipe('rough', '#e8e2d2', Array.from({ length: 40 }, (_, i) => [Math.cos(i * .6) * (.1 + i * .0012), 1.22 + i * .0012, 2.35 + Math.sin(i * .6) * (.1 + i * .0012)]), .012, 120, 6); K.box('rough', '#a3a8ab', 0, 1.24, 2.9, .1, .09, .3, .02); }
    } },

  /* -------------------------------------------- jet ski */
  jetski: { paint: { inner: '#22282b', dirt: .12, rough: .22 },
    draw(P) { const { g, W, H } = P, t = '#127f86', w = '#f0ebdf', o = '#ee7a2c'; g.fillStyle = t; g.fillRect(0, 0, W, H); P.both((s) => { P.band('#14282d', [[-1.45, .26], [1.5, .56], [1.5, .3], [-1.45, -.1]], s); P.band(o, [[1.5, .66], [.7, .48], [-1.45, .38], [-1.45, .33], [.7, .42], [1.5, .6]], s); P.text('RIPTIDE', -.45, .3, s, .13, w, '900 italic'); P.text('CG 88', .72, .36, s, .07, w); }); g.fillStyle = '#1b2023'; for (const s of [-1, 1]) { P.path(P.dense([[-1.3, .3 * s], [.45, .3 * s], [.35, .5 * s], [-1.3, .5 * s]], P.top)); g.fill(); } },
    make(K, B) {
      const t = '#127f86', w = '#f0ebdf', o = '#ee7a2c', k = '#1a1c1f'; K.loft('paint', '#ffffff', B, { map: true, seg: 64, sub: 8, cap: 1, seams: false });
      for (const s of [-1, 1]) K.pipe('rough', k, Array.from({ length: 9 }, (_, i) => { const z = -1.4 + i * .355, q = B.at(B.tz(z)); return [s * (q[2] + .004), q[1], z]; }), .024, 40, 8);
      // front cowl, seat, bars
      K.loft('paint', w, [[1.4, .72, .02, .02], [1.28, .76, .12, .06, .1], [.95, .82, .24, .14, .2, 2.2], [.55, .88, .3, .2, .32, 2.4], [.2, .9, .27, .2, .36, 2.4], [-.02, .88, .2, .14, .34, 2.4]], { seg: 44, sub: 7, cap: 2, seams: false }); K.loft('paint', o, [[1.22, .85, .02, .01], [1.0, .93, .1, .045, .04], [.62, 1.05, .15, .06, .06], [.38, 1.1, .1, .05, .06]], { seg: 28, sub: 6, seams: false });
      K.loft('rough', k, [[.12, .86, .1, .1], [0, .87, .16, .1, .3, 2.6], [-.5, .84, .2, .12, .32, 2.8], [-.62, .87, .2, .13, .32, 2.8], [-1.0, .9, .2, .12, .3, 2.8], [-1.24, .88, .14, .09, .26, 2.4], [-1.3, .86, .02, .02]], { seg: 40, sub: 7 }); K.loft('rough', o, [[-.02, .9, .165, .035, .02, 2.4], [-.5, .872, .205, .035, .02, 2.6], [-1.0, .93, .205, .035, .02, 2.6], [-1.2, .91, .15, .03, .02, 2.6]], { seg: 24, sub: 6, arc: [.05, .5] }); K.loft('rough', o, [[-.02, .9, .165, .035, .02, 2.4], [-.5, .872, .205, .035, .02, 2.6], [-1.0, .93, .205, .035, .02, 2.6], [-1.2, .91, .15, .03, .02, 2.6]], { seg: 24, sub: 6, arc: [PI - .5, PI - .05] });
      K.tube('rough', k, [0, .98, .36], [0, 1.16, .22], .05, .04); K.pipe('rough', k, [[-.4, 1.14, .1], [-.26, 1.18, .18], [0, 1.18, .22], [.26, 1.18, .18], [.4, 1.14, .1]], .017, 30, 10); for (const s of [-1, 1]) { K.tube('rough', '#0f1011', [s * .27, 1.175, .175], [s * .42, 1.13, .09], .024, .024, 14); K.pipe('metal', '#c4c9cb', [[s * .25, 1.17, .22], [s * .33, 1.14, .23], [s * .41, 1.12, .17]], .007, 12, 6); K.box('rough', k, s * .34, 1.04, .55, .1, .09, .12, .03, 0, s * .3); K.box('metal', '#aeb6ba', s * .345, 1.045, .485, .08, .07, .008, .01, 0, s * .3); K.box('rough', '#2a2f33', s * .42, .62, -.45, .2, .015, 1.5, .005); } K.dash(0, 1.16, .33, .16, .1, 3, -.7);
      K.turn('rough', '#23282b', 0, .22, [[-1.62, .001], [-1.6, .075], [-1.62, .095], [-1.5, .11], [-1.38, .13]], 24); K.pipe('metal', '#d5dadd', [[-.3, .56, -1.42], [-.26, .62, -1.5], [.26, .62, -1.5], [.3, .56, -1.42]], .014, 20, 8); K.ball('lamp', [2, 1.9, 1.7], 0, .8, 1.2, .035, 2, .8, .6); void t;
    } },

  /* -------------------------------------------- navy patrol boat */
  patrol: { paint: { inner: '#454d52', dirt: .6, rough: .5, clear: .15 },
    draw(P) { const { g, W, H } = P, a = '#6c7880'; g.fillStyle = a; g.fillRect(0, 0, W, H); P.both((s) => { P.band('#7a2f22', [[-6, .02], [6.3, .3], [6.3, .1], [-6, -.7]], s); P.band('#1c2226', [[-6, .16], [6.3, .46], [6.3, .3], [-6, .02]], s); P.text('P 31', 3.9, 1.08, s, .62, '#e8eae6', '800'); P.text('FORT CALDER', -3.9, .8, s, .24, '#e8eae6', '700'); for (let i = 0; i < 4; i++) P.oval(1.6 - i * 1.3, .92, .24, .24, s, 1, '#4c565c'); g.strokeStyle = 'rgba(20,24,26,.35)'; g.lineWidth = 2; for (let z = -5.5; z < 5; z += 1.1) { g.beginPath(); for (let k = 0; k <= 8; k++) g.lineTo(...P.at(z, lerp(.2, 1.3, k / 8), s)); g.stroke(); } for (let i = 0; i < 12; i++) { const z = -5 + i * .9, [x, y] = P.at(z, .75, s), l = P.px * .4, q = g.createLinearGradient(0, y, 0, y + (s > 0 ? l : -l)); q.addColorStop(0, 'rgba(110,52,24,.55)'); q.addColorStop(1, 'rgba(110,52,24,0)'); g.fillStyle = q; g.fillRect(x, s > 0 ? y : y - l, P.px * .03, l); } }); g.fillStyle = '#3d464c'; P.path(P.dense([[-5.9, 1.7], [2.2, 1.55], [5.7, .2], [5.7, -.2], [2.2, -1.55], [-5.9, -1.7]], P.top)); g.fill(); },
    make(K, B) {
      const c = '#74818a', d = '#4f5a61', k = '#23282b'; K.loft('paint', '#ffffff', B, { map: true, seg: 72, sub: 9, cap: 1 }); K.loft('glass', '#46616a', B, { z: [2, -3], out: -.03, seg: 40, sub: 3 });
      K.box('rough', '#1d2224', 0, .75, -1.5, 2.9, .85, 7.6, .01);
      // wheelhouse with raked windows all round
      const wh = (key, col, y0, y1, w0, w1, f0, f1, b0, b1) => { const P = [[-w0, y0, b0], [w0, y0, b0], [w0, y0, f0 - .5], [w0 * .62, y0, f0], [-w0 * .62, y0, f0], [-w0, y0, f0 - .5]], T = [[-w1, y1, b1], [w1, y1, b1], [w1, y1, f1 - .45], [w1 * .62, y1, f1], [-w1 * .62, y1, f1], [-w1, y1, f1 - .45]]; for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; this_quad(P[i], P[j], T[i], T[j], key, col); } return [P, T]; };
      const this_quad = (a, b, e, f, key, col) => K.sheet(key, col, [[a, b], [e, f]], false, { flip: true, uv: key === 'paint' ? { a: [...BLANK, ...BLANK, ...BLANK, ...BLANK], b: [0, 0, Math.hypot(a[0] - b[0], a[2] - b[2]) / 1.6, 0, 0, .6, Math.hypot(a[0] - b[0], a[2] - b[2]) / 1.6, .6] } : null });
      wh('paint', c, 1.32, 2.42, 1.32, 1.3, 2.1, 1.95, -1.5, -1.5); wh('glass', '#3d565e', 2.42, 3.12, 1.29, 1.18, 1.94, 1.5, -1.45, -1.42); wh('paint', c, 3.12, 3.3, 1.3, 1.28, 1.72, 1.66, -1.62, -1.6); K.box('paint', d, 0, 3.33, .05, 2.6, .07, 3.5, .03);
      if (K.near) for (const s of [-1, 1]) { for (const z of [-1.44, -.5, .42, 1.42]) K.box('paint', c, s * 1.235, 2.77, z, .05, .74, .07, .01, 0, 0, s * .15); for (const x of [.0, .74]) K.box('paint', c, s * x, 2.77, 1.73, .07, .82, .05, .01, -.55); K.box('rough', k, s * .35, 2.66, 1.85, .015, .4, .015, 0, -.55, 0, .4); }
      K.box('rough', '#2b3033', 0, 1.42, .1, 2.4, .05, 3.2, .01); K.box('rough', '#2b3033', 0, 2.05, 1.3, 2.2, .7, .5, .05); K.dash(.0, 2.5, 1.12, 1.5, .24, 1, -.6); for (const x of [.5, -.5]) { K.seat(x, 2.0, .55, { color: '#23282b', w: .5 }); if (K.near) K.tube('metal', '#aab0b3', [x, 1.44, .5], [x, 1.9, .5], .06); } K.pipe('rough', '#15171a', Array.from({ length: 17 }, (_, i) => [.5 + Math.cos(i / 16 * TAU) * .19, 2.36 + Math.sin(i / 16 * TAU) * .17, .95 + Math.sin(i / 16 * TAU) * .06]), .016, 34, 8);
      // mast: radar bar, domes, lights, aerials
      for (const s of [-1, 1]) { K.pipe('paint', d, [[s * .75, 3.35, -1.2], [s * .6, 4.4, -.95], [s * .28, 5.0, -.8]], .05, 16, 10); K.tube('rough', '#d8dbd8', [s * 1.1, 3.35, -1.3], [s * 1.2, 6.3, -1.6], .014, .004); K.tube('rough', '#d9542b', [s * 1.45, 1.4, -2.6], [s * 1.45, 2.1, -2.6], .0, .0); K.light(s * 1.33, 3.05, 1.2, s > 0 ? [5, .25, .1] : [.1, 3.5, .7], .06); }
      K.box('paint', d, 0, 4.98, -.8, .9, .07, .5, .02); K.tube('paint', d, [0, 5.0, -.8], [0, 5.2, -.8], .1); K.box('rough', '#e3e5e2', 0, 5.28, -.8, 1.55, .13, .2, .05); K.ball('rough', '#e3e5e2', 0, 3.72, -.2, .34, 1, 1.05, 1); K.tube('paint', d, [0, 5.0, -1], [0, 6.0, -1.05], .03, .02); K.light(0, 6.03, -1.05, [2.6, 2.5, 2.3], .05); K.box('lamp', [.1, .4, 2.4], .45, 3.46, 1.2, .5, .12, .16, .04); K.box('lamp', [.1, .4, 2.4], -.45, 3.46, 1.2, .5, .12, .16, .04); K.turn('metal', '#c4c9cb', 0, 3.6, [[1.25, .001], [1.27, .1], [1.45, .14], [1.47, .14]], 20); K.ball('lamp', [2, 1.9, 1.7], 0, 3.6, 1.44, .12, 1, 1, .2);
      // foredeck gun behind a shield
      K.tube('paint', d, [0, 1.6, 3.35], [0, 1.95, 3.35], .32, .26, 24); K.box('paint', c, 0, 2.2, 3.3, .5, .42, .8, .08); K.sheet('paint', c, [[[-.62, 1.9, 3.72], [.62, 1.9, 3.72]], [[-.5, 2.65, 3.5], [.5, 2.65, 3.5]]], false, { flip: true, uv: { a: [...BLANK, ...BLANK, ...BLANK, ...BLANK], b: [0, 0, .8, 0, 0, .5, .8, .5] } }); K.turn('metal', '#4a5054', 0, 2.24, [[3.6, .07], [4.3, .06], [4.35, .035], [5.3, .032], [5.32, .05], [5.5, .05], [5.5, .02]].reverse().reverse(), 18);
      // rails, life rings, raft, exhaust, engine box, fenders
      for (const s of [-1, 1]) { const at = (z, h) => { const q = B.at(B.tz(z)); return [s * (q[2] - .12), q[1] + h, z]; }; for (const h of [.72, 1.05]) K.pipe('metal', '#b9bfc2', [-5.8, -4, -2, 0, 2, 3.6, 5, 5.7].map((z) => at(z, h)), .017, 50, 8); if (K.near) for (let z = -5.7; z < 5.6; z += 1.15) K.tube('metal', '#b9bfc2', at(z, .2), at(z, 1.05), .016, .016, 8); K.pipe('rough', '#1a1c1e', [-5.9, -4, -2, 0, 2, 3.6, 5, 5.9].map((z) => { const q = B.at(B.tz(z)); return [s * (q[2] + .01), q[1] + .02, z]; }), .07, 60, 10); const ring = new THREE.TorusGeometry(.27, .065, K.near ? 12 : 5, K.near ? 32 : 10); ring.rotateY(PI / 2).translate(s * 1.36, 1.95, -.6); const cN = kit(true); void cN; K.pipe('rough', '#dd5a24', Array.from({ length: 21 }, (_, i) => [s * 1.37, 1.95 + Math.cos(i / 20 * TAU) * .27, -.6 + Math.sin(i / 20 * TAU) * .27]), .062, 40, 10); K.turn('rough', '#1c1f21', s * 1.0, .75, [[-6.0, .12], [-6.18, .13], [-6.19, .11], [-6.05, .1], [-6.04, .001]], 20); }
      K.box('paint', d, 0, 1.68, -3.6, 1.9, .62, 1.9, .06); if (K.near) for (let i = 0; i < 6; i++) K.box('rough', k, -.6 + i * .24, 2.0, -3.6, .1, .02, 1.3, .005); K.turn('rough', '#e3e5e2', 0, 2.2, [[-2.62, .001], [-2.6, .2], [-2.55, .24], [-2.05, .24], [-2.0, .2], [-1.98, .001]], 24); K.pipe('metal', '#b9bfc2', [[-1.4, 1.35, -5.6], [-1.4, 2.6, -5.5], [0, 2.8, -5.5], [1.4, 2.6, -5.5], [1.4, 1.35, -5.6]], .035, 40, 12);
    } },
};
const BURN = { bizjet: [[1.38, 2.66, -5.1, .22], [-1.38, 2.66, -5.1, .22]], fighter: [[.5, 1.88, -7.0, .3], [-.5, 1.88, -7.0, .3]] };

/** type -> () => { body, spin, burn }. Shapes and pictures are made once per type and shared by every craft of it. */
export function airModels(mobile) {
  const C = common(mobile), made = {}, out = {};
  function build(type) {
    const D = BUILD[type], B = HULLS[type], P = painter(B, mobile, '#ffffff'); D.draw(P); const paint = paintMaterial(P.done(), C.panels, D.paint), mats = { ...C.mats, paint }, sets = [];
    for (const near of [true, false]) { const K = kit(near); D.make(K, B, C); const set = []; for (const key in K.parts) { const g = mergeGeometries(K.parts[key]); if (!g) { console.error('craft part', type, key); continue; } smallNormals(g); g.computeBoundingSphere(); set.push([key, g, mats[key]]); } sets.push(set); }
    return sets;
  }
  for (const type in BUILD) out[type] = () => {
    const sets = made[type] ||= build(type), body = new THREE.LOD(); body.name = 'craft-' + type;
    sets.forEach((set, i) => { const g = new THREE.Group(); for (const [key, geo, mat] of set) { const m = new THREE.Mesh(geo, mat); m.name = key; m.castShadow = !['glass', 'lamp', 'dash'].includes(key); m.receiveShadow = true; if (key === 'glass') m.renderOrder = 5; g.add(m); } body.addLevel(g, i ? (mobile ? 70 : 120) : 0, .06); });
    return { body, spin: BUILD[type].spin?.(C), burn: BURN[type] };
  };
  return out;
}
