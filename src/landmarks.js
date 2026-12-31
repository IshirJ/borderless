// LANDMARKS - the buildings everybody knows, modelled by hand and set down where they really stand (latitude and longitude from the map).
// One merged shape and one material per city, so each costs a single draw. Plain outlines from the map underneath are kept as walls you can bump into.
import * as THREE from 'three';
import { CITIES } from './cities.js';

const BOX = { london: [51.4985, -0.13, 51.5165, -0.073], dubai: [25.184, 55.26, 25.206, 55.286], singapore: [1.2745, 103.845, 1.2965, 103.868], hongkong: [22.276, 114.15, 22.3, 114.179], bangalore: [12.966, 77.586, 12.986, 77.612] };
const STONE = '#b9a47c', GOLD = '#c9a227', WHITE = '#e8e6df', STEEL = '#8d969c', GLASS = '#4d6472', DARK = '#2a2d30', LEAD = '#7d868a', BLUE = '#4f7fa6';

function kit() {
  const P = [], N = [], C = [], I = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), n3 = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color(), base = new THREE.Matrix4();
  const add = (g, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)).premultiply(base); n3.getNormalMatrix(m); c.set(col); const k = P.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b); } if (g.index) for (const i of g.index.array) I.push(i + k); else for (let i = 0; i < p.count; i++) I.push(i + k); g.dispose(); };
  const K = {
    at(x, y, z, h = 0) { base.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h), new THREE.Vector3(1, 1, 1)); return K; },
    /** a block standing on y */ box: (w, h, d, col, x = 0, y = 0, z = 0, ry = 0) => add(new THREE.BoxGeometry(w, h, d), col, x, y + h / 2, z, 0, ry), cyl: (r0, r1, h, col, x = 0, y = 0, z = 0, s = 20) => add(new THREE.CylinderGeometry(r1, r0, h, s), col, x, y + h / 2, z),
    /** a four-sided roof or spire */ spire: (w, h, col, x = 0, y = 0, z = 0, w1 = 0) => add(new THREE.CylinderGeometry(w1 * .7071, w * .7071, h, 4, 1).rotateY(Math.PI / 4), col, x, y + h / 2, z),
    lathe: (pts, col, x = 0, y = 0, z = 0, s = 28) => add(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), s), col, x, y, z), ring: (R, r, col, x, y, z, rx = 0, ry = 0, s = 72) => add(new THREE.TorusGeometry(R, r, 6, s), col, x, y, z, rx, ry),
    ball: (r, col, x, y, z, s = 12) => add(new THREE.SphereGeometry(r, s, s * .7 | 0), col, x, y, z),
    /** a straight bar between two points */ rod(a, b, r, col, s = 5) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B); if (L < .01) return; const g = new THREE.CylinderGeometry(r, r, L, s, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); add(g, col); },
    /** an outline pushed upwards */ slab(pts, h, col, y = 0) { const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, -b))); add(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), col, 0, y, 0); },
    raw(tri, col) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.computeVertexNormals(); add(g, col); },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere(); return g; },
  };
  return K;
}

/** a big wheel that stands across its own axle; R radius, y hub height */
function wheel(K, R, y, pods, col, podCol, legs) {
  for (const o of [-1.6, 1.6]) K.ring(R, .45, col, 0, y, o); K.ring(R - 3, .3, col, 0, y, 0); K.rod([0, y, -9], [0, y, 9], 1.6, col, 10);
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); K.rod([0, y, i % 2 ? 5 : -5], [s * (R - 3), y + c * (R - 3), 0], .07, '#c9d0d4', 3); K.rod([s * R, y + c * R, i % 2 ? 1.6 : -1.6], [s * (R - 3), y + c * (R - 3), 0], .16, col, 3); }
  for (let i = 0; i < pods; i++) { const a = i / pods * Math.PI * 2; K.ball(2.3, podCol, Math.sin(a) * (R + 3), y + Math.cos(a) * (R + 3), 0, 10); } legs();
}
function clockTower(K, w, h, col, roof, face = true) {
  K.box(w, h * .60, w, col); for (const x of [-1, 1]) for (const z of [-1, 1]) K.box(w * .16, h * .62, w * .16, col, x * w * .47, 0, z * w * .47); for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) { K.box(.25, h * .56, .3, '#8a7752', i * w * .15, 1, s * w * .5); K.box(.3, h * .56, .25, '#8a7752', s * w * .5, 1, i * w * .15); }
  K.box(w * 1.16, h * .115, w * 1.16, col, 0, h * .60); if (face) for (const [x, z, r] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) { K.at2(x * w * .585, h * .657, z * w * .585, r, () => { K.disc(w * .43, GOLD, 0); K.disc(w * .39, '#f3efe0', .06); K.hand(w * .32, .28, 1.1); K.hand(w * .22, .4, -.7); }); }
  K.box(w * .98, h * .055, w * .98, '#8a7752', 0, h * .715); K.spire(w * 1.12, h * .085, roof, 0, h * .77, 0, w * .62); K.box(w * .56, h * .03, w * .56, GOLD, 0, h * .855); K.spire(w * .62, h * .10, roof, 0, h * .885); K.rod([0, h * .97, 0], [0, h * 1.01, 0], .18, GOLD);
}

const BUILD = {
  london(K, at) {
    // the wheel on the South Bank, its legs leaning back over the promenade
    at(51.50333, -.11972, 1.42, 0); wheel(K, 60, 68, 32, WHITE, '#bcd3de', () => { for (const s of [-1, 1]) K.rod([s * 20, 0, 34], [0, 68, 8], 1.5, WHITE, 10); for (const s of [-1, 1]) K.rod([s * 6, 0, 62], [0, 66, 9], .22, STEEL, 4); });
    at(51.50071, -.12455, .12); clockTower(K, 12.2, 96, STONE, '#56605c');
    // the two towers over the Thames, the walk between them and the hanging side spans
    const A = at.xz(51.50585, -.07514), B = at.xz(51.50518, -.0756), dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), h = Math.atan2(dx, dz); K.at((A[0] + B[0]) / 2, 0, (A[1] + B[1]) / 2, h);
    for (const s of [-1, 1]) { const z = s * L / 2; K.box(20, 9, 26, '#9a927f', 0, -5, z); K.box(17, 40, 15, '#a99d83', 0, 4, z); for (const a of [-1, 1]) for (const b of [-1, 1]) { K.cyl(2.2, 2.2, 48, '#b4a98f', a * 8.4, 4, z + b * 7.4, 8); K.cyl(2.5, .05, 9, '#5b6a72', a * 8.4, 52, z + b * 7.4, 8); } K.spire(15, 17, '#5b6a72', 0, 44, z, 3); K.rod([0, 60, z], [0, 66, z], .2, GOLD); for (const y of [16, 26, 36]) for (const f of [-1, 1]) for (const o of [-4, 0, 4]) { K.box(1.9, 5.5, .4, '#3b4750', o, y, z + f * 7.6); } }
    for (const x of [-5.5, 5.5]) { K.box(3, 3.6, L - 14, BLUE, x, 40, 0); for (let i = -6; i <= 6; i++) K.box(3.3, .35, .4, WHITE, x, 41.6, i * (L - 16) / 13); }
    for (const s of [-1, 1]) for (const x of [-7.6, 7.6]) { let last = null; for (let i = 0; i <= 14; i++) { const t = i / 14, p = [x, 10 + 30 * (1 - t) ** 2, s * (L / 2 + 8 + t * 78)]; if (last) K.rod(last, p, .5, BLUE, 5); K.rod([x, 8.4, p[2]], p, .16, WHITE, 4); last = p; } }
    // the great dome
    at(51.51385, -.09835, .2); K.box(38, 30, 150, '#cfc7b2', 0, 0, 0); K.box(75, 30, 36, '#cfc7b2', 0, 0, 0); K.cyl(21, 21, 16, '#d6cfbb', 0, 28, 0, 32); for (let i = 0; i < 32; i++) { const a = i / 32 * 6.2832; K.cyl(.8, .8, 13, '#e2dcca', Math.sin(a) * 21.6, 40, Math.cos(a) * 21.6, 6); } K.cyl(17.5, 17.5, 15, '#c9c1ab', 0, 40, 0, 32); K.cyl(23, 23, 1.6, '#ddd6c3', 0, 53.5, 0, 32); K.cyl(17, 16.6, 8, '#cbc3ae', 0, 55, 0, 32); K.lathe([[16.8, 0], [16.6, 5], [15.2, 11], [12.3, 16.5], [8, 20.6], [3, 22.6]], LEAD, 0, 63, 0, 40); K.cyl(3.2, 2.8, 12, '#d6cfbb', 0, 85, 0, 12); K.ball(1.7, GOLD, 0, 99, 0); K.rod([0, 100, 0], [0, 111, 0], .3, GOLD); K.rod([-2, 107, 0], [2, 107, 0], .3, GOLD); for (const x of [-15, 15]) { K.box(11, 44, 11, '#cfc7b2', x, 0, 72); K.cyl(4.6, 3.6, 12, '#d9d2be', x, 44, 72, 12); K.lathe([[4, 0], [3.4, 4], [1.4, 7], [0, 9]], LEAD, x, 56, 72, 12); }
    // the round glass tower with its spiral
    at(51.51447, -.08032, 0); const G = []; for (let i = 0; i <= 24; i++) { const t = i / 24; G.push([24.8 * Math.sqrt(Math.max(0, 1 - ((t - .38) / .63) ** 2 * (t > .38 ? .985 : .55))) + .25, t * 180]); } K.lathe(G, '#3f5964', 0, 0, 0, 36); for (let s = 0; s < 12; s++) for (const d of [1, -1]) { let last = null; for (let i = 0; i <= 24; i++) { const a = s / 12 * 6.2832 + d * i * .13, p = [Math.sin(a) * (G[i][0] + .12), G[i][1], Math.cos(a) * (G[i][0] + .12)]; if (last) K.rod(last, p, d > 0 ? .5 : .3, d > 0 ? '#1f2b31' : '#c4ced2', 3); last = p; } }
    return ['Elizabeth Tower', [[51.50346, -.11964, 22, 2], [51.51385, -.09835, 58], [51.50558, -.07529, 30], [51.50071, -.12455, 9], [51.51447, -.08032, 27], [51.50585, -.07514, 9], [51.50518, -.0756, 9]]];
  },
  dubai(K, at) {
    // the tallest tower: three wings that step back in a spiral round a core
    at(25.19719, 55.27415, .35); const steps = 26; for (let i = 0; i < steps; i++) { const y0 = i * 22.5, w = i % 3; for (let k = 0; k < 3; k++) { const n = Math.floor((i + (k - w + 3) % 3) / 3), len = 44 - n * 4.7; if (len < 6) continue; const a = k * 2.0944, half = 9.5 - n * .45, mid = len / 2; K.box(half * 2, 22.5, len, i % 2 ? '#8fa3ae' : '#879ba7', Math.sin(a) * mid, y0, Math.cos(a) * mid, a); K.cyl(half, half, 22.5, '#9db0ba', Math.sin(a) * len, y0, Math.cos(a) * len, 14); if (i % 7 === 6) { K.box(half * 2 + .5, 5, len + .5, '#55646d', Math.sin(a) * mid, y0 + 17, Math.cos(a) * mid, a); } } } K.cyl(12, 9, 585, '#93a6b1', 0, 0, 0, 18); K.cyl(8, 5.5, 60, '#a5b6bf', 0, 585, 0, 14); K.cyl(4.6, 3, 60, '#b4c2c9', 0, 645, 0, 12); K.cyl(2.4, 1.2, 70, '#c5d0d5', 0, 705, 0, 10); K.cyl(1, .3, 53, '#d5dde0', 0, 775, 0, 8);
    // the opera house, a dhow with a glass prow
    at(25.19562, 55.27197, .9); K.slab([[-24, -44], [24, -44], [27, 10], [16, 40], [0, 54], [-16, 40], [-27, 10]], 26, '#5d737e'); K.slab([[-27, -48], [27, -48], [31, 10], [19, 44], [0, 62], [-19, 44], [-31, 10]], 3, WHITE, 26); K.slab([[-16, -30], [16, -30], [14, 14], [0, 26], [-14, 14]], 14, '#c9c2b2', 29);
    return ['Burj', [[25.19719, 55.27415, 62], [25.19562, 55.27197, 50]]];
  },
  singapore(K, at) {
    // three leaning towers with a ship of a garden across the top
    const T = [[1.2827, 103.86024], [1.28368, 103.86071], [1.28459, 103.86102]].map((t) => at.xz(...t)), dx = T[2][0] - T[0][0], dz = T[2][1] - T[0][1], h = Math.atan2(dx, dz), L = Math.hypot(dx, dz); K.at(T[1][0], 0, T[1][1], h);
    for (const z of [-L / 2, 0, L / 2]) for (const s of [-1, 1]) for (let i = 0; i < 24; i++) { const t = i / 24, o = s * (s > 0 ? 5.5 + 15 * Math.max(0, 1 - t * 1.9) ** 1.6 : 5.5), y = i * 8.04; K.box(10.6, 7.2, 62, s > 0 ? '#5b7583' : '#d9d8d0', o, y, z); K.box(11.4, .85, 63, WHITE, o, y + 7.2, z); }
    const S = []; for (let i = 0; i <= 30; i++) { const t = i / 30; S.push([19 * Math.sin(Math.PI * Math.min(1, Math.max(0, .06 + t * .9))) ** .5, (t - .46) * 340]); } K.slab([...S.map(([a, b]) => [a, b]), ...S.slice().reverse().map(([a, b]) => [-a, b])], 6, '#dcdcd6', 194); K.slab([...S.map(([a, b]) => [a * .86, b * .97]), ...S.slice().reverse().map(([a, b]) => [-a * .86, b * .97])], 1.2, '#4b6b3a', 200); K.box(8, .4, 146, '#4aa3b5', -11, 201.1, 10); for (let i = 0; i < 26; i++) { const z = -140 + i * 11; K.rod([6, 201, z], [6, 207, z], .2, '#6b5537'); K.ball(2.4, '#3f6b34', 6, 208, z, 7); }
    at(1.28611, 103.85923, 0); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, H = 26 + 30 * (.5 + .5 * Math.cos(a - .8)), W = 6.5; let last = null; for (let k = 0; k <= 8; k++) { const t = k / 8, r = 9 + 31 * t ** .8, y = 6 + H * t ** 1.7, w = W * (.55 + .75 * t), s = Math.sin(a), c = Math.cos(a), l = [s * r + c * w, y, c * r - s * w], q = [s * r - c * w, y, c * r + s * w]; if (last) { K.raw([last[0], last[1], l, l, last[1], q], WHITE); K.raw([last[0], l, last[1], l, q, last[1]], '#cfd3d3'); } last = [l, q]; } } K.cyl(12, 10, 7, WHITE, 0, 0, 0, 20);
    at(1.28941, 103.8632, .7); wheel(K, 75, 90, 28, WHITE, '#a9c3cf', () => { for (const s of [-1, 1]) for (const z of [-1, 1]) K.rod([s * 34, 0, z * 16], [0, 90, z * 9], 1.3, WHITE, 8); K.cyl(34, 34, 14, '#c9ced0', 0, 0, 0, 30); });
    // the supertrees and the two glass gardens beside them
    const g = at.xz(1.28198, 103.86388); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = i ? 14 + i * 4.6 : 0, H = 28 + (i * 37 % 23), x = g[0] + Math.sin(a) * r, z = g[1] + Math.cos(a) * r; K.at(x, 0, z, a); K.lathe([[2.6, 0], [1.9, H * .3], [1.7, H * .7], [2.6, H * .84]], i % 2 ? '#5d3f63' : '#4a5d3c', 0, 0, 0, 14); for (let k = 0; k < 22; k++) { const b = k / 22 * 6.2832, R = H * .36; K.rod([Math.sin(b) * 1.8, H * .66, Math.cos(b) * 1.8], [Math.sin(b) * R * .5, H * .87, Math.cos(b) * R * .5], .13, '#8d5a86', 3); K.rod([Math.sin(b) * R * .5, H * .87, Math.cos(b) * R * .5], [Math.sin(b + .14) * R, H, Math.cos(b + .14) * R], .11, '#a8729e', 3); } K.ring(H * .36, .16, '#a8729e', 0, H, 0, Math.PI / 2, 0, 30); K.ring(H * .2, .14, '#8d5a86', 0, H * .88, 0, Math.PI / 2, 0, 24); }
    for (const [la, lo, R, Hh] of [[1.28447, 103.86478, 60, 38], [1.28385, 103.86606, 42, 56]]) { at(la, lo, .9); const D = []; for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI / 2; D.push([Math.cos(t) * R + .05, Math.sin(t) * Hh]); } K.lathe(D, '#86a9b5', 0, 0, 0, 30); for (let k = 0; k < 15; k++) { const a = k / 15 * Math.PI, pts = []; for (let j = 0; j <= 14; j++) { const t = j / 14 * Math.PI; pts.push([Math.cos(t) * Math.sin(a) * (R + .4), Math.sin(t) * (Hh + .4), Math.cos(t) * Math.cos(a) * (R + .4)]); } for (let j = 1; j < pts.length; j++) K.rod(pts[j - 1], pts[j], .4, WHITE, 4); } }
    // the lion fish at the mouth of the bay
    at(1.28680, 103.85450, 1.6); K.cyl(3.4, 3, 1.2, '#cfcabd', 0, 0, 0, 16); K.lathe([[2.2, 0], [1.9, 2], [1.3, 4], [1.4, 5.2]], WHITE, 0, 1.2, 0, 14); K.ball(1.7, WHITE, 0, 7.4, .2); K.ball(2, '#dedbd1', 0, 7.3, -.5); K.ball(.9, WHITE, 0, 7, 1.6); for (let i = 1; i < 9; i++) K.ball(.22 + i * .03, '#dff0f4', 0, 7 - i * i * .1, 2 + i * 1.1, 6);
    return ['Bay', [[1.28611, 103.85923, 45], [1.2827, 103.86024, 24], [1.28368, 103.86071, 24], [1.28459, 103.86102, 24], [1.28403, 103.86077, 30], [1.28198, 103.86388, 92], [1.28447, 103.86478, 45], [1.28385, 103.86606, 40], [1.28941, 103.8632, 40, 14]]];
  },
  hongkong(K, at) {
    // the tower of folded triangles: four prisms that end one after another
    at(22.27933, 114.16153, .5); const w = 26, H = [130, 195, 250, 305], c4 = [[-w, -w], [w, -w], [w, w], [-w, w]]; for (let k = 0; k < 4; k++) { const a = c4[k], b = c4[(k + 1) % 4], h = H[k], lift = 42; const A0 = [a[0], 0, a[1]], B0 = [b[0], 0, b[1]], A1 = [a[0], h - lift, a[1]], B1 = [b[0], h - lift, b[1]], O1 = [0, h, 0], O0 = [0, 0, 0]; K.raw([A0, A1, B0, B0, A1, B1], '#5e7886'); K.raw([A1, O1, B1], '#7d97a5'); for (const [p, q, r, s] of [[A0, O0, A1, O1], [O0, B0, O1, B1]]) K.raw([p, q, r, q, s, r], '#6b8593'); for (let y = 0; y < h - lift - 1; y += 52) { const t = Math.min(y + 52, h - lift); K.rod([a[0], y, a[1]], [b[0], t, b[1]], .8, WHITE, 4); K.rod([b[0], y, b[1]], [a[0], t, a[1]], .8, WHITE, 4); K.rod([a[0], t, a[1]], [b[0], t, b[1]], .7, WHITE, 4); } K.rod(A0, A1, .9, WHITE, 4); K.rod(A1, O1, .8, WHITE, 4); K.rod(B1, O1, .8, WHITE, 4); } for (const x of [-4, 4]) K.rod([x, 290, 0], [x, 367, 0], .55, WHITE, 6);
    // the crown of claws on the tallest tower of Central
    at(22.28529, 114.15928, .4); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832, r = 24; K.rod([Math.sin(a) * (r + 2), 396, Math.cos(a) * (r + 2)], [Math.sin(a) * (r - 3), 416 + 6 * Math.abs(Math.cos(a * 2)), Math.cos(a) * (r - 3)], .75, '#cfd6d8', 4); }
    at(22.2936, 114.16953, .1); clockTower(K, 7, 44, '#a4553c', '#d9d2c2');
    at(22.28545, 114.16172, .4); wheel(K, 27, 32, 42, WHITE, '#dfe6e8', () => { for (const s of [-1, 1]) for (const z of [-1, 1]) K.rod([s * 14, 0, z * 9], [0, 32, z * 8], .8, WHITE, 8); });
    // the winged roof on the water
    at(22.28215, 114.17315, .15); for (let k = 0; k < 3; k++) { const W = 62 - k * 13, y = 22 + k * 9, g = []; for (let i = 0; i < 16; i++) { const a = -1.2 + 2.4 * i / 16, b = -1.2 + 2.4 * (i + 1) / 16, f = (t) => [Math.sin(t) * W, y + 10 * Math.cos(t * 1.3), -Math.cos(t) * W * .8 + 20], A = f(a), B = f(b), O = [0, y + 13, 28]; g.push(A, O, B, A, B, O); } K.raw(g, '#cfd2cf'); } K.slab([[-52, -20], [52, -20], [44, 40], [-44, 40]], 22, '#6d8793');
    return ['Harbour', [[22.27933, 114.16153, 38], [22.2936, 114.16953, 8], [22.28545, 114.16172, 24, 3]]];
  },
  bangalore(K, at) {
    // the seat of the state government: granite, pillars, a dome with the lions on top
    at(12.97966, 77.59073, 1.12); const g = '#c9bda6', d = '#a89a80'; K.box(150, 26, 62, g); K.box(156, 2, 68, d, 0, 26); K.box(50, 34, 78, g); K.box(54, 2, 82, d, 0, 34); for (let i = 0; i < 12; i++) K.cyl(1.3, 1.15, 19, WHITE, -22 + i * 4, 6, 42, 12); K.box(50, 2.4, 10, d, 0, 25, 41); for (let i = 0; i < 12; i++) K.box(48 - i * .6, .5, 22 - i * 1.6, d, 0, i * .5, 46 + 7 - i * .8); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (const y of [3, 9.5, 16]) K.box(2.6, 4.4, .5, '#4a4436', s * (30 + i * 5), y, 31.1);
    K.cyl(12, 12, 9, g, 0, 36, 0, 24); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; K.cyl(.7, .7, 8, WHITE, Math.sin(a) * 12.4, 36, Math.cos(a) * 12.4, 8); } K.lathe([[13, 0], [12.6, 4], [10.4, 9], [6.4, 12.6], [1.4, 14.4]], '#b8ab93', 0, 45, 0, 30); K.cyl(1.5, 1.2, 3, g, 0, 59, 0, 10); K.ball(1.2, GOLD, 0, 63, 0); for (const x of [-70, 70]) for (const z of [-26, 26]) { K.cyl(5, 5, 5, g, x, 28, z, 16); K.lathe([[5.6, 0], [5.2, 2.4], [3.4, 5], [.5, 6.6]], '#b8ab93', x, 33, z, 18); }
    // the red courts across the road
    at(12.97787, 77.59262, 1.12); K.box(120, 15, 24, '#9c3b2c'); K.box(124, 1.2, 28, WHITE, 0, 15); for (let i = 0; i < 26; i++) for (const s of [-1, 1]) K.cyl(.75, .7, 13, WHITE, -57 + i * 4.56, 1, s * 13.4, 8); K.raw([[-14, 16, 14.5], [14, 16, 14.5], [0, 23, 14.5]], '#b24a38'); K.box(28, 6, 26, '#9c3b2c', 0, 16);
    // the tower that looks like another city's
    at(12.97292, 77.5959, .9); K.box(34, 60, 34, '#c4b79c'); K.box(27, 34, 27, '#c9bda4', 0, 60); K.box(19, 18, 19, '#cfc4ad', 0, 94); K.spire(19, 10, '#6d7f7a', 0, 112, 0, 5); K.rod([0, 120, 0], [0, 130, 0], .5, STEEL); for (const [w, y0, h] of [[34, 4, 54], [27, 62, 30], [19, 95, 15]]) for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) { K.box(w * .055, h, .5, '#3b4b52', i * w * .125, y0, s * w * .5); K.box(.5, h, w * .055, '#3b4b52', s * w * .5, y0, i * w * .125); }
    return ['Vidhana', [[12.97966, 77.59073, 140], [12.97787, 77.59262, 62], [12.97292, 77.5959, 22]]];
  },
};

export function createLandmarks() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .08 }); mat.name = 'landmarks';
  return { mat, has: (id) => !!BUILD[id],
    /** the shape for one city, in world places, and the map buildings it stands in for: x, z, reach, and how tall they may still be to bump into (0: as they are) */
    build(id) {
      const B = BOX[id], S = CITIES[id], la = (B[0] + B[2]) / 2, lo = (B[1] + B[3]) / 2, kx = 111320 * Math.cos(la * Math.PI / 180), kz = 110950, K = kit(), xz = (a, o) => [(o - lo) * kx + S.x, -(a - la) * kz + S.z];
      // little helpers for things that hang on a wall: they need a frame of their own
      let hx = 0, hz = 0, hh = 0, hy = 0; const at = (a, o, h = 0, y = 0) => { [hx, hz] = xz(a, o); hh = h; hy = y; K.at(hx, y, hz, h); }; at.xz = xz;
      K.at2 = (x, y, z, r, f) => { const s = Math.sin(hh), c = Math.cos(hh); K.at(hx + x * c + z * s, hy + y, hz - x * s + z * c, hh + r); f(); K.at(hx, hy, hz, hh); };
      K.disc = (r, col, z) => { const n = 28, T = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; T.push([0, 0, z], [Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(b) * r, Math.sin(b) * r, z]); } K.raw(T, col); }; K.hand = (l, w, a) => K.rod([0, 0, .15], [Math.sin(a) * l, Math.cos(a) * l, .15], w * .6, DARK, 4);
      const [, clear] = BUILD[id](K, at), geo = K.done(); return { geo, clear: clear.map(([a, o, r, top = 0]) => [...xz(a, o), r, top]) };
    } };
}
