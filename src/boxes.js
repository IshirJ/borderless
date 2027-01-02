// BOXES - railings, stalls, chimneys, washing: a city has hundreds of thousands of small boxes. Each is kept as ten numbers and only becomes a shape when you come close.
import * as THREE from 'three';
import { List } from './pack.js';

const N = 10, can = typeof CompressionStream === 'function', pipe = async (data, S) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(S)).arrayBuffer()), u8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
export const boxes = () => new List();
/** d below zero: a bar so thin that only its face to the street is made (and its top, when it lies), 2 or 4 triangles instead of 10.
 *  x, z: the middle, y: the foot; w along, h up, d deep, turned by r; c: colour; tilt: how far the front edge drops; id: which building it belongs to */
export const addBox = (l, x, y, z, w, h, d, r, c, tilt, id) => l.push(x, y, z, w, h, d, r, u8(c[0]) + u8(c[1]) * 256 + u8(c[2]) * 65536, tilt, id);

/** the list, packed away: { zip, count, c: centre, r: radius } */
export async function packBoxes(l) {
  const a = l.a.slice(0, l.n), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; l.length = 0;
  for (let i = 0; i < a.length; i += N) { const s = Math.hypot(a[i + 3], a[i + 5]) / 2; for (const [k, p, m] of [[0, s, s], [1, a[i + 8], a[i + 4]], [2, s, s]]) { lo[k] = Math.min(lo[k], a[i + k] - p); hi[k] = Math.max(hi[k], a[i + k] + m); } }
  const raw = new Uint8Array(a.buffer); return { box: true, count: a.length / N, raw: can ? null : raw, zip: can ? await pipe(raw, new CompressionStream('deflate-raw')) : null, c: lo.map((v, k) => (v + hi[k]) / 2), r: Math.hypot(...lo.map((v, k) => hi[k] - v)) / 2 };
}

// corners of a unit box, and its faces: four corners, the way it looks, how bright
const P = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], F = [[4, 7, 6, 5, 0, 1, 0], [3, 2, 6, 7, 0, 0, 1], [1, 0, 4, 5, 0, 0, -1], [2, 1, 5, 6, 1, 0, 0], [0, 3, 7, 4, -1, 0, 0], [0, 1, 2, 3, 0, -1, 0]];
export async function openBoxes(q) {
  const raw = q.raw || await pipe(q.zip, new DecompressionStream('deflate-raw')), a = new Float32Array(raw.buffer, raw.byteOffset, q.count * N); let faces = 0; for (let i = 0; i < a.length; i += N) faces += a[i + 5] < 0 ? (a[i + 3] > a[i + 4] ? 2 : 1) : a[i + 1] > .04 ? 6 : 5;      // what stands on the ground has no underside to see
  const nv = faces * 4, p = new Float32Array(nv * 3), n = new Int8Array(nv * 4), c = new Uint8Array(nv * 4), ix = nv > 65535 ? new Uint32Array(faces * 6) : new Uint16Array(faces * 6), X = new Float32Array(24); let v = 0, e = 0;
  for (let i = 0; i < a.length; i += N) { const s = Math.sin(a[i + 6]), k = Math.cos(a[i + 6]), w = a[i + 3] / 2, h = a[i + 4], d = Math.abs(a[i + 5]) / 2, col = a[i + 7], R = col & 255, G = (col >> 8) & 255, B = col >> 16;
    for (let j = 0; j < 8; j++) { const [x, y, z] = P[j]; X[j * 3] = a[i] + k * x * w + s * z * d; X[j * 3 + 1] = a[i + 1] + y * h - (z > 0 ? a[i + 8] : 0); X[j * 3 + 2] = a[i + 2] - s * x * w + k * z * d; }
    const flat = a[i + 5] < 0; for (let f = flat && a[i + 3] <= a[i + 4] ? 1 : 0, m = flat ? 2 : a[i + 1] > .04 ? 6 : 5; f < m; f++) { const q2 = F[f], nx = (q2[4] * k + q2[6] * s) * 127, nz = (q2[6] * k - q2[4] * s) * 127, dim = f === 5 ? .5 : 1; ix[e++] = v; ix[e++] = v + 1; ix[e++] = v + 2; ix[e++] = v; ix[e++] = v + 2; ix[e++] = v + 3;
      for (let j = 0; j < 4; j++, v++) { const o = q2[j] * 3; p[v * 3] = X[o]; p[v * 3 + 1] = X[o + 1]; p[v * 3 + 2] = X[o + 2]; n[v * 4] = nx; n[v * 4 + 1] = q2[5] * 127; n[v * 4 + 2] = nz; c[v * 4] = R * dim; c[v * 4 + 1] = G * dim; c[v * 4 + 2] = B * dim; c[v * 4 + 3] = a[i + 9]; } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...q.c), q.r); return g;
}
