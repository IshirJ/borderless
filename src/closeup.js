// CLOSEUP - buildings within arm's reach are really built. From afar a wall is one flat sheet and facade.js paints its windows with depth; within about fifty metres
// that sheet is lifted like a curtain (metro.js, uLa/uLb) and the same wall stands there in full: openings cut out, reveals, sashes, glazing bars, sills, cornices,
// railings. It is painted by the same shader from the same numbers, so the change cannot be seen. What the far picture never had (pipes, lamps, handles, brackets,
// air conditioners) fades in on top. Everything is made in small steps and let go again when you leave.
import * as THREE from 'three';
import { List } from './pack.js';
import { dressWall } from './closekit.js';
import { furnishRoom, loadFigures } from './closeroom.js';

export const MOST = 48;      // walls lifted at once
const fr = (v) => v - Math.floor(v), half = (v) => THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(v)), f32 = Math.fround;
export const h1 = (x, y) => { let a = fr(f32(x * .1031)), b = fr(f32(y * .1030)); const d = a * (b + 33.33) + b * (a + 33.33); a = f32(a + d); b = f32(b + d); return fr(f32((a + b) * a)); };

/** the same sums as at the top of WALL in facade.js: how a wall is divided, and how deep its parts lie. gc: what its ground floor is; ground: this is the lowest storey */
export function bayOf(st, sd, fh, layer, gc, L, H, ground) {
  const h2 = fr(sd * 7.31), h3 = fr(sd * 13.7), h4 = fr(sd * 23.1), aloft = gc === 31 || gc === 21, gh = aloft || (gc === 0 && H <= 9) || (gc === 20 && H <= 9) ? 0 : Math.min(4.6, H), curtain = st < .5;
  const B = { st, sd, layer, gc, L, H, h2, h3, h4, gh, curtain, pk: 1, pw: 0, bk: 1, bh: 0, sill: 0, hoodW: 0, hoodH: 0, cor: 0, rail: 0, rz: .1, dp: .2, mun: [1, 2] }; let bw = 3, W = [.26, .74, .26, .80];
  if (curtain) { bw = 1.5; W = [.03, .97, .06 + (h3 >= .5 ? .2 : 0), .995]; B.dp = .03; B.pw = h2 < .7 ? .07 : 0; B.bh = h2 > .35 ? .14 : 0; if (h4 > .72) { B.pk = 4; B.pw = .55; B.rz = .35; } B.mun = [1, 1]; }
  else if (st < 1.5) { bw = 2.5 + sd * .9; B.rz = .07; B.sill = .1; B.hoodH = .2; B.hoodW = .14; if (h2 > .45) { B.pk = h4 > .5 ? 2 : 3; B.pw = .62; B.rz = .13; } if (h3 > .3) { B.bk = h3 > .6 ? 4 : 3; B.bh = .24; } if (layer < 5.5 && h4 > .45) W = [.2, .8, .22, .84]; B.cor = H > 12 ? .55 : 0; }
  else if (st < 2.5) { bw = h2 < .5 ? 1.45 : 1.8; W = [.03, .97, .36, .9]; B.rz = .24; B.dp = .16; B.bh = fh * .62; B.pk = 5; B.pw = h3 > .4 ? .6 : 0; B.mun = [1, 1]; }
  else if (st < 3.5) { bw = 3.9 + h2; W = [.1, .9, .02, .76]; B.rz = 1.25; B.dp = .06; B.bh = .24; B.pw = .24; B.pk = h3 > .5 ? 1 : 2; B.rail = 1.02; B.mun = [3, 1]; }
  else if (st < 4.5) { bw = 5.6; W = [.05, .95, .34, .92]; B.dp = .9; B.bh = .3; B.pw = .5; }
  else if (st < 5.5) { bw = 2.1 + h2 * 1.1; W = [.2, .8, .2, .88]; B.rz = .55; B.dp = .05; B.bh = .52; B.pw = .46; B.mun = [1, 1]; }
  else if (st < 6.5) { bw = 2.1 + h2 * .5; W = [.2, .8, .27, .9]; B.rz = .3; B.dp = .1; B.pw = bw * .36; B.cor = 1.2; if (h3 > .5) { B.bk = 12; B.bh = .7; } }
  else if (st < 7.5) { bw = 2.7 + h2 * .9; W = [.14, .86, .3, .8]; B.rz = .42; B.dp = .06; B.hoodH = .09; B.hoodW = .16; B.bh = h3 > .5 ? .16 : 0; B.pw = h4 > .55 ? .3 : 0; B.mun = [h2 > .5 ? 3 : 4, 1]; }
  else if (st < 8.5) { bw = 2.9 + h2 * .8; W = [.14, .86, .28, .76]; B.rz = .45; B.dp = .08; B.hoodH = .14; B.hoodW = 9; B.mun = [2, 4]; B.cor = .5; }
  else if (st < 9.5) { bw = 2.35 + h2 * .4; W = [.27, .73, .2, .82]; B.rz = .03; B.dp = .15; B.sill = .07; B.hoodH = layer > 6.5 ? .26 : .16; B.hoodW = .02; B.mun = [3, 4]; B.bk = 20; B.cor = .35; }
  else if (st < 10.5) { bw = 2.15 + h2 * .5; W = [.09, .91, .13, .89]; B.rz = .22; B.dp = .16; B.pw = .24; B.bh = .38; B.cor = .8; B.mun = [2, 2]; }
  else { bw = 2.9 + h2 * .7; W = [.19, .81, .31, .8]; B.rz = .03; B.dp = .14; B.hoodH = .11; B.hoodW = .3; B.bh = .16; B.mun = [3, 1]; }
  let blank = L < 1.9; B.n = Math.max(1, Math.floor(L / bw + .5)); B.cw = L / B.n; B.base = gh; B.rows = Math.floor((H - gh - .55) / fh + .02);
  if (ground) { B.base = 0; B.rows = 1; fh = gh; W[2] = .27; W[3] = .74; if (st > 2.5 && st < 8.5 && st !== 6) { B.rz = .1; B.dp = .16; B.bh = 0; B.rail = 0; B.hoodH = .15; B.hoodW = .1; W[0] = .25; W[1] = .75; } if (curtain) { W[2] = .05; W[3] = .9; } if (gc === 0) blank = true; if (st === 2) B.bh = 0; }
  B.fh = fh; B.blank = blank || B.rows < 1; B.top = B.blank ? -9 : B.base + B.rows * fh; if (B.blank) { B.sill = B.hoodH = 0; if (st > 2.5) B.bh = B.pw = 0; } if (ground) B.pw = Math.min(B.pw, .5); B.w0 = W[0] * B.cw; B.w1 = W[1] * B.cw; B.y0 = W[2] * fh; B.y1 = W[3] * fh; return B;
}
/** the front of a shop, lobby or house door: the same sums as in the shop half of WALL */
export function frontOfSeg(g, W0, seed, gh) {
  const q0 = Math.floor(seed * 256 + .5), kn = q0 - Math.floor(q0 / 32) * 32, pil = Math.min(.24, W0 * .06), F = { kind: g, kn, W: W0, top: gh - .34, bot: gh - 1.18, x0: pil, x1: W0 - pil, dz: g === 4 ? .14 : g === 2 ? .34 : .26, oB: g === 2 || g === 4 || g === 3 ? .03 : kn > 24 ? .06 : .38, shop: g > 4.5 }; F.oT = g === 2 ? 2.95 : g === 3 ? gh - .5 : g === 4 ? Math.min(2.95, gh - 1) : F.bot - .1;
  if (g === 2) { const k = Math.min(.95, W0 * .5 - .15); F.x0 = W0 / 2 - k; F.x1 = W0 / 2 + k; } F.door = (F.shop || g === 3) && W0 > 3; F.n = Math.max(1, Math.floor((F.x1 - F.x0 - (F.door ? 1.18 : 0)) / 2.1 + .5)); return F;
}

/* ---------------------------------------------------------------- lists of corners, in the measure of one wall: u along it, v up, o out of it */
const SIDES = [[0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
class Sheet {      // what the wall shader paints
  constructor(w) { this.w = w; this.c = new List(); this.tone = null; this.p = new List(); this.n = []; this.f = new List(); this.a = new List(Int8Array); this.s = new List(); this.i = new List(Uint16Array); this.parts = []; this.S = [0, 0, 0, 0]; this.u0 = 0; this.L = 1; this.H = 1; this.v0 = 0; }
  /** the wall, or the front, that the next surfaces belong to */
  on(S, u0, L, H) { this.raw = S; this.S = S.map((v) => THREE.DataUtils.toHalfFloat(v)); this.u0 = u0; this.L = L; this.H = H; }
  quad(P, lay, side, dep) { const { w } = this; if (this.p.n > 180000) this.cut(); const k = this.p.n / 3, rgb = this.tone || w.rgb; for (let j = 0; j < 4; j++) { this.c.push(rgb[0], rgb[1], rgb[2]); const [u, v, o] = P[j], t = u - w.L / 2; this.p.push(w.x + w.tx * t + w.nx * o, v, w.z + w.tz * t + w.nz * o); this.f.push(u - this.u0, v, this.L, this.H); this.a.push(lay, side, Math.max(-127, Math.min(127, Math.round((dep === undefined ? -o : dep) * 64))), 0); this.s.push(...this.S); }
    const [a, b, c] = P, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], N = SIDES[side], d = (e[1] * g[2] - e[2] * g[1]) * N[0] + (e[2] * g[0] - e[0] * g[2]) * N[1] + (e[0] * g[1] - e[1] * g[0]) * N[2]; if (d < 0) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  front(u0, u1, v0, v1, o, lay) { if (u1 - u0 < .001 || v1 - v0 < .001) return; this.quad([[u0, v0, o], [u1, v0, o], [u1, v1, o], [u0, v1, o]], lay, 0); }
  /** a block standing out from o0 to o1; ends: which of left, right, top and bottom can be seen */
  block(u0, u1, v0, v1, o0, o1, lay, side = lay, ends = 15) {
    if (u1 - u0 < .001 || v1 - v0 < .001) return; this.front(u0, u1, v0, v1, o1, lay); if (ends & 1) this.quad([[u0, v0, o0], [u0, v0, o1], [u0, v1, o1], [u0, v1, o0]], side, 2); if (ends & 2) this.quad([[u1, v0, o1], [u1, v0, o0], [u1, v1, o0], [u1, v1, o1]], side, 1); if (ends & 4) this.quad([[u0, v1, o1], [u1, v1, o1], [u1, v1, o0], [u0, v1, o0]], side, 3); if (ends & 8) this.quad([[u0, v0, o0], [u1, v0, o0], [u1, v0, o1], [u0, v0, o1]], side, 4); }
  /** the four sides of an opening, seen from outside */
  reveal(u0, u1, v0, v1, o0, o1, lay) { this.quad([[u0, v0, o0], [u0, v1, o0], [u0, v1, o1], [u0, v0, o1]], lay, 1); this.quad([[u1, v0, o0], [u1, v1, o0], [u1, v1, o1], [u1, v0, o1]], lay, 2); this.quad([[u0, v1, o0], [u1, v1, o0], [u1, v1, o1], [u0, v1, o1]], lay, 4); this.quad([[u0, v0, o0], [u1, v0, o0], [u1, v0, o1], [u0, v0, o1]], lay, 3); }
  cut() { if (!this.p.n) return; const g = new THREE.BufferGeometry(), nv = this.p.n / 3, n = new Int8Array(nv * 4), c = new Uint8Array(nv * 4), { w } = this; for (let k = 0; k < nv; k++) { n[k * 4] = Math.round(w.nx * 127); n[k * 4 + 2] = Math.round(w.nz * 127); c[k * 4] = this.c.a[k * 3] * 255; c[k * 4 + 1] = this.c.a[k * 3 + 1] * 255; c[k * 4 + 2] = this.c.a[k * 3 + 2] * 255; c[k * 4 + 3] = w.b.g.id; }
    g.setAttribute('position', new THREE.BufferAttribute(this.p.a.slice(0, nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aF', new THREE.BufferAttribute(this.f.a.slice(0, nv * 4), 4)); g.setAttribute('aN', new THREE.BufferAttribute(this.a.a.slice(0, nv * 4), 4));
    const h = Uint16Array.from(this.s.view()); g.setAttribute('aS', new THREE.BufferAttribute(typeof Float16Array === 'function' ? new Float16Array(h.buffer) : Float32Array.from(h, THREE.DataUtils.fromHalfFloat), 4)); g.setIndex(new THREE.BufferAttribute(this.i.a.slice(0, this.i.n), 1)); g.computeBoundingSphere(); this.parts.push(g); for (const k of ['p', 'c', 'f', 'a', 's', 'i']) this[k].length = 0; }
}
/** things the far picture does not have: round, turned and bent shapes with their own colour. mat: 0-.49 rough to smooth paint, .5-.98 metal, 1 glows at night */
export class Kit {
  constructor(w) { this.w = w; this.p = new List(); this.n = new List(Int8Array); this.c = new List(Uint8Array); this.i = new List(Uint32Array); this.col = [0, 0, 0, 0]; }
  paint(c, mat = .2) { this.col = [c[0] * 255, c[1] * 255, c[2] * 255, mat * 255].map((v) => Math.max(0, Math.min(255, Math.round(v)))); return this; }
  at(u, v, o, a, b, c) { const { w } = this, t = u - w.L / 2, k = this.p.n / 3; this.p.push(w.x + w.tx * t + w.nx * o, v, w.z + w.tz * t + w.nz * o); this.n.push(Math.round((w.tx * a + w.nx * c) * 127), Math.round(b * 127), Math.round((w.tz * a + w.nz * c) * 127), 0); this.c.push(...this.col); return k; }
  /** a flat piece with any number of corners, all looking the way of N */
  poly(P, N) { const l = Math.hypot(...N) || 1, k = this.p.n / 3; for (const q of P) this.at(q[0], q[1], q[2], N[0] / l, N[1] / l, N[2] / l); const [a, b, c] = P, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], d = (e[1] * g[2] - e[2] * g[1]) * N[0] + (e[2] * g[0] - e[0] * g[2]) * N[1] + (e[0] * g[1] - e[1] * g[0]) * N[2]; for (let j = 1; j < P.length - 1; j++) if (d < 0) this.i.push(k, k + j, k + j + 1); else this.i.push(k, k + j + 1, k + j); }
  box(u, v, o, w, h, d, skip = 0) { const a = u - w / 2, b = u + w / 2, t = v + h, e = o + d; this.poly([[a, v, e], [b, v, e], [b, t, e], [a, t, e]], [0, 0, 1]); this.poly([[a, v, o], [a, v, e], [a, t, e], [a, t, o]], [-1, 0, 0]); this.poly([[b, v, o], [b, v, e], [b, t, e], [b, t, o]], [1, 0, 0]); if (!(skip & 1)) this.poly([[a, t, o], [b, t, o], [b, t, e], [a, t, e]], [0, 1, 0]); if (!(skip & 2)) this.poly([[a, v, o], [b, v, o], [b, v, e], [a, v, e]], [0, -1, 0]); if (skip & 4) this.poly([[a, v, o], [b, v, o], [b, t, o], [a, t, o]], [0, 0, -1]); return this; }
  /** a moulding: its section [[o, v], ...] from the top down, drawn out from u0 to u1 */
  run(u0, u1, S) { for (let j = 0; j < S.length - 1; j++) { const [o0, v0] = S[j], [o1, v1] = S[j + 1], a = v0 - v1, b = o1 - o0; if (Math.hypot(a, b) > .0005) this.poly([[u0, v0, o0], [u1, v0, o0], [u1, v1, o1], [u0, v1, o1]], [0, b, a]); } const back = S[0][0] < S[S.length - 1][0] ? S[0][0] : S[S.length - 1][0], P = [...S, [back, S[S.length - 1][1]]].map(([o, v]) => [v, o]); for (const [u, s] of [[u0, -1], [u1, 1]]) { const c = P[P.length - 1]; for (let j = 0; j < P.length - 2; j++) this.poly([[u, c[0], c[1]], [u, P[j][0], P[j][1]], [u, P[j + 1][0], P[j + 1][1]]], [s, 0, 0]); } return this; }
  /** a pipe through the points [u, v, o] */
  tube(P, r, n = 6, caps = true) {
    let was = -1; for (let j = 0; j < P.length; j++) { const a = P[Math.max(0, j - 1)], b = P[Math.min(P.length - 1, j + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l; const x = Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0], e = cross(d, x), m = Math.hypot(...e); e[0] /= m; e[1] /= m; e[2] /= m; const f = cross(d, e), rr = typeof r === 'number' ? r : r[j], k = this.p.n / 3;
      for (let i = 0; i < n; i++) { const t = i / n * 6.2832, c = Math.cos(t), s = Math.sin(t), q = [e[0] * c + f[0] * s, e[1] * c + f[1] * s, e[2] * c + f[2] * s]; this.at(P[j][0] + q[0] * rr, P[j][1] + q[1] * rr, P[j][2] + q[2] * rr, ...q); }
      if (was >= 0) for (let i = 0; i < n; i++) { const i2 = (i + 1) % n; this.i.push(was + i, k + i, k + i2, was + i, k + i2, was + i2); } was = k;
      if (caps && (j === 0 || j === P.length - 1)) { const s = j ? 1 : -1, C = []; for (let i = 0; i < n; i++) { const t = i / n * 6.2832, c = Math.cos(t), z = Math.sin(t); C.push([P[j][0] + (e[0] * c + f[0] * z) * rr, P[j][1] + (e[1] * c + f[1] * z) * rr, P[j][2] + (e[2] * c + f[2] * z) * rr]); } this.poly(C, [d[0] * s, d[1] * s, d[2] * s]); } } return this; }
  /** something turned on an upright axis: [[radius, v], ...] from the foot up. part: how much of the circle, from where */
  lathe(u, v, o, S, n = 8, from = 0, part = 1) { let was = -1; const m = part < 1 ? n + 1 : n; for (let j = 0; j < S.length; j++) { const k = this.p.n / 3, a = S[Math.max(0, j - 1)], b = S[Math.min(S.length - 1, j + 1)], nr = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nr, ny) || 1; for (let i = 0; i < m; i++) { const t = from + i / n * 6.2832 * part, c = Math.cos(t), s = Math.sin(t); this.at(u + c * S[j][0], v + S[j][1], o + s * S[j][0], c * nr / l, ny / l, s * nr / l); } if (was >= 0) for (let i = 0; i < n; i++) { const i2 = part < 1 ? i + 1 : (i + 1) % n; this.i.push(was + i, k + i, k + i2, was + i, k + i2, was + i2); } was = k; } return this; }
  geometry() { const nv = this.p.n / 3; if (!nv) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p.a.slice(0, nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.a.slice(0, nv * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(this.c.a.slice(0, nv * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(nv > 65535 ? this.i.a.slice(0, this.i.n) : Uint16Array.from(this.i.view()), 1)); g.computeBoundingSphere(); return g; }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** nothing is put where another wall already stands: gaps [[from, to, height], ...] */
function gap(q, L) {
  const inside = (u, v) => L.some(([a, b, h]) => u > a && u < b && v < h);
  if (q.quad) { const put = q.quad.bind(q), cutOne = (P, lay, side, dep, k) => { if (k === L.length) return put(P, lay, side, dep); const [a, b, h] = L[k]; let lo = 1e9, hi = -1e9, v = 0; for (const p of P) { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); v += p[1] / 4; } if (v > h || hi <= a || lo >= b) return cutOne(P, lay, side, dep, k + 1); if (lo < a) cutOne(P.map((p) => [Math.min(p[0], a), p[1], p[2]]), lay, side, dep, k + 1); if (hi > b) cutOne(P.map((p) => [Math.max(p[0], b), p[1], p[2]]), lay, side, dep, k + 1); }; q.quad = (P, lay, side, dep) => cutOne(P, lay, side, dep, 0); return; }
  const poly = q.poly.bind(q), tube = q.tube.bind(q), lathe = q.lathe.bind(q), run = q.run.bind(q); q.poly = (P, N) => { let u = 0, v = 0; for (const p of P) { u += p[0] / P.length; v += p[1] / P.length; } if (!inside(u, v)) poly(P, N); }; q.tube = (P, ...r) => (inside(P[0][0], P[0][1]) && inside(P[P.length - 1][0], P[P.length - 1][1]) ? q : tube(P, ...r)); q.lathe = (u, v, ...r) => (inside(u, v) ? q : lathe(u, v, ...r));
  q.run = (u0, u1, S) => { const v = S[0][1]; let P = [[u0, u1]]; for (const [a, b, h] of L) if (v < h) P = P.flatMap(([c, d]) => [[c, Math.min(d, a)], [Math.max(c, b), d]].filter(([e, f]) => f - e > .02)); for (const [c, d] of P) run(c, d, S); return q; };
}

/* ---------------------------------------------------------------- one wall */
const P1 = 1, P2 = 2, WL = 3, RV = 4, GL = 5, FR = 6;
/** storeys r0..r1 of a wall with bays, from v0 to v1 */
function* bays(S, B, v0, v1, r0, r1, ua = 0, ub = B.L) {
  const { rz, dp, cw, fh, base, w0, w1, y0, y1, mun, curtain } = B, back = -rz, glass = -rz - dp, e = .004, X = (u) => Math.max(ua, Math.min(ub, u)), F = curtain ? .035 : .055, blank = B.blank || r1 <= r0;
  if (blank) S.front(ua, ub, v0, v1, back, WL);
  else { S.front(ua, ub, v0, base + r0 * fh + y0, back, WL); for (let r = r0; r < r1; r++) { const f = base + r * fh; if (r > r0) S.front(ua, ub, f - fh + y1 - e, f + y0 + e, back, WL); } S.front(ua, ub, base + (r1 - 1) * fh + y1, v1, back, WL); }
  // the ends, so that nobody looks behind the wall, and a lid where the flat picture goes on
  S.quad([[ua, v0, back], [ua, v1, back], [ua, v1, 0], [ua, v0, 0]], P2, 1); S.quad([[ub, v0, back], [ub, v1, back], [ub, v1, 0], [ub, v0, 0]], P2, 2); S.quad([[ua, v1, back], [ub, v1, back], [ub, v1, 0], [ua, v1, 0]], WL, 4); if (v0 > .1) S.quad([[ua, v0, back], [ub, v0, back], [ub, v0, 0], [ua, v0, 0]], WL, 3);
  const endw = Math.min(.16, rz * .6); if (B.pw < .1 && rz > .05) for (const [a, b] of [[ua, ua + endw], [ub - endw, ub]]) S.block(a, b, v0, v1, back, 0, WL, WL, 3);
  if (B.pw > 0) for (let k = 0; k * B.pk * cw <= B.L + .01; k++) { const c = k * B.pk * cw, a = X(c - B.pw / 2), b = X(c + B.pw / 2); S.block(a, b, v0, v1, back, 0, P1, P2, 3); }
  if (B.cor > 0 && v1 > B.H - .01) S.block(ua, ub, B.H - B.cor, v1, back, 0, P1, P2, 8);
  if (B.bh > 0) for (let k = 0; k * B.bk <= B.rows + .01; k++) { const c = base + k * B.bk * fh, a = Math.max(v0, c - B.bh / 2), b = Math.min(v1, c + B.bh / 2); if (c + B.bh / 2 < v0 || c - B.bh / 2 > v1 || b - a < .02) continue; S.block(ua, ub, a, b, back, 0, P1, P2, 12); }
  if (blank) return;
  for (let r = r0; r < r1; r++) { const f = base + r * fh, a = f + y0, b = f + y1;
    for (let k = 0; k < B.n; k++) { const u = k * cw, c = u + w0, d = u + w1, prev = k ? u - cw + w1 : ua, mid = (c + d) / 2, hw = (d - c) / 2; if (!(k & 7)) yield;
      S.front(prev, c, a, b, back, WL); if (k === B.n - 1) S.front(d, ub, a, b, back, WL);
      S.reveal(c, d, a, b, back, glass - .02, RV); S.front(c, d, a, b, glass, GL);
      // the frame stands a little before the pane, its bars a little less; the upper sash of an English or New York window lies in front of the lower one
      const sash = !curtain && mun[1] > 1 && B.st !== 8, D = curtain ? .02 : Math.min(.055, dp * .5 + .01), bar = (o, u0, u1, a0, a1, d2, side) => S.block(u0, u1, a0, a1, o, o + d2, FR, FR, side);
      bar(glass, c, c + F, a, b, D, 2); bar(glass, d - F, d, a, b, D, 1); bar(glass, c + F, d - F, a, a + F, D, 4); bar(glass, c + F, d - F, b - F, b, D, 8);
      if (!curtain) { const tb = .018 + (mun[0] < 1.5 ? .012 : 0), W = d - c, h = b - a; for (let m = 1; m < mun[0]; m++) bar(glass, c + W * m / mun[0] - tb, c + W * m / mun[0] + tb, a + F, b - F, D * .6, 3); for (let m = 1; m < mun[1]; m++) { const y = a + h * m / mun[1], rail = sash && m * 2 === mun[1]; bar(glass, c + F, d - F, y - tb * (rail ? 1.6 : 1.3), y + tb * (rail ? 1.6 : 1.3), rail ? D * 1.25 : D * .58, 12); } if (B.st === 2) bar(glass, c + F, d - F, a + h * .74, a + h * .74 + .05, D, 12); }
      if (B.sill > 0) { S.block(mid - hw - B.sill, mid + hw + B.sill, a - .10, a, back, .035, P1, P2); S.quad([[c, a, .035], [d, a, .035], [d, a + .012, glass], [c, a + .012, glass]], P2, 3); }
      if (B.hoodH > 0 && B.hoodW < 5) S.block(mid - hw - B.hoodW, mid + hw + B.hoodW, b, b + B.hoodH, back, .03, P1, P2);
    }
    if (B.hoodW > 5) S.block(ua, ub, b, b + B.hoodH, back, .06, P1, P2); yield; }
}
/** a shop, a lobby, a house door or a shutter */
function front(S, F, u0, gh) {
  if (S.panes) S.panes.on(S.raw, S.u0, S.L, S.H);
  const { W, x0, x1, oB, oT, dz } = F, A = (u) => u0 + u, e = .01; S.front(A(0), A(x0), 0, gh, 0, 10); S.front(A(x1), A(W), 0, gh, 0, 10); S.front(A(x0), A(x1), oT, gh, 0, 10);
  const d0 = x0 + .12, d1 = x0 + 1.18, O = F.door && oB > .1 ? [[d0, d1, .03], [d1, x1, oB]] : [[x0, x1, F.door ? .03 : oB]];
  if (F.door && oB > .1) { S.front(A(x0), A(d0), 0, oT, 0, 10); S.front(A(d1), A(x1), 0, oB, 0, 10); S.front(A(d0), A(d1), 0, .03, 0, 10); } else S.front(A(x0), A(x1), 0, O[0][2], 0, 10);
  for (const [a, b, c] of O) { S.reveal(A(a), A(b), c, oT, 0, -dz - .03, 13); if (F.kind === 2 || F.kind === 4) { S.front(A(a), A(b), c, oT, -dz, 11); continue; } (S.panes && F.deep ? S.panes : S).front(A(a), A(b), c, oT, -dz, 11); }
  const bar = (a, b, c, d, t = .06, s = 15) => S.block(A(a), A(b), c, d, -dz, -dz + t, 12, 12, s);
  if (F.kind === 3 || F.shop) { const g0 = F.door ? x0 + 1.24 : x0, n = F.n, gw = (x1 - g0) / n, low = F.door && oB <= .1 ? oB : oB; for (let k = 0; k <= n; k++) { const c = k ? k === n ? x1 - .03 : g0 + k * gw : g0 + .03; bar(c - .03, c + .03, low, oT, .07, 3); } bar(g0, x1, low, low + .09, .09, 4); bar(x0 + (F.door ? .12 : 0), x1, oT - .07, oT, .07, 8); if (F.kind === 3) bar(g0, x1, 2.48, 2.56, .06, 12);
    if (F.door) { const a = F.oB > .1 ? d0 : x0 + .02; bar(a, a + .05, .03, oT, .08, 3); bar(d1 - .05, d1 + .02, .03, oT, .08, 3); bar(a + .05, d1 - .05, 2.2, 2.28, .08, 12); const c = a + .07, d = d1 - .07; bar(c, c + .08, .05, 2.17, .045, 3); bar(d - .08, d, .05, 2.17, .045, 3); bar(c + .08, d - .08, 2.07, 2.17, .045, 8); bar(c + .08, d - .08, .05, .26, .045, 4); } }
  // the board over a shop stands clear of the wall
  if (F.shop) { S.block(A(.05), A(W - .05), F.bot, F.top, 0, .11, 10, 10, 15); S.block(A(0), A(W), F.top, gh, 0, .17, 10, 10, 15); }
  if (F.kind === 2) { const t = .26; S.block(A(x0 - t), A(x0), 0, oT, 0, .07, 10, 10, 3); S.block(A(x1), A(x1 + t), 0, oT, 0, .07, 10, 10, 3); S.block(A(x0 - t), A(x1 + t), oT, oT + .28, 0, .09, 10, 10, 15); }
}
/** everything of one wall, a few storeys up. Returns how high it reaches */
export function* raise(w, S, K, id, storeys, hash, extra) {
  const { b, L } = w, [st, sd, fh0, layer] = b.st, fh = half(fh0), lip = b.lip || 0, H = b.h - b.lo, up = H + lip, home = b.cls === 'home', low = H <= 9, sh = low && w.shops, base = home ? 20 : 0, code = [st, sd, fh0, layer + 16 * base], y1 = low && !sh ? 3.3 : Math.min(4.6, up), zones = []; let top = y1;
  const cutAt = (B) => { const r = Math.min(B.rows, storeys); return r >= B.rows ? [B.rows, up] : [r, B.base + r * B.fh]; };
  if (low && !sh) { const B = bayOf(st, sd, fh, layer, base, L, up, false); S.on(code, 0, L, up); // one sheet from the ground to the roof, with a door let in
    const own = w.segs.filter((s) => s.g > 1 && s.g < 20); if (!own.length) { yield* bays(S, B, 0, up, 0, Math.max(0, B.rows)); } else { let a = 0; for (const s of [...own, { a: L, b: L }]) { if (s.a - a > .05) yield* part(S, B, a, s.a, 0, up, 0, up); if (s.b > s.a) { front(on(S, [st, s.seed, fh0, layer + 16 * s.g], s, up), frontOfSeg(s.g, s.b - s.a, s.seed, y1), s.a, y1); S.on(code, 0, L, up); yield* part(S, B, s.a, s.b, y1, up, 0, up); } a = s.b; } } zones.push(B); top = up; }
  else { const gn = (!low && b.dr?.base) || null, gl = gn ? gn.layer : layer; if (gn) S.tone = gn.col; for (const s of w.segs) { const own = s.g > 1 && s.g < 20; if (own) front(on(S, [st, s.seed ?? sd, fh0, gl + 16 * s.g], s, up), Object.assign(frontOfSeg(s.g, s.b - s.a, s.seed ?? sd, y1), { deep: s.deep }), s.a, y1); else { const B = bayOf(st, sd, fh, gl, s.g, L, up, true); S.on([st, sd, fh0, gl + 16 * s.g], 0, L, up); yield* part(S, B, s.a, s.b, 0, y1, 0, y1); if (B.rz < .2) S.block(s.a, s.b, 0, .5, -B.rz, .035, WL, WL, 7); zones.push(B); } yield; }
    S.tone = null;
    if (up > y1 + .05) { const room = up - 5.15, f2 = low ? (room > 2 ? room * .998 : 3) : fh0, gc = low ? (home ? 22 : 23) : base, B = bayOf(st, sd, half(f2), layer, gc, L, up, false), [r, v] = cutAt(B); S.on(low ? [st, sd, f2, layer + 16 * gc] : code, 0, L, up); yield* bays(S, B, y1, v, 0, Math.max(0, r)); B.cut = v; B.upto = Math.max(0, r); zones.push(B); top = v; } }
  if (extra) yield* dressWall({ w, K, S, id, zones, top, up, y1, hash, fronts: w.segs.filter((s) => s.g > 1 && s.g < 20).map((s) => ({ s, F: Object.assign(frontOfSeg(s.g, s.b - s.a, s.seed ?? sd, y1), { awn: s.awn }) })) });
  return top;
}
const on = (S, code, s, H) => { S.on(code, s.a, s.b - s.a, H); return S; };
/** a piece of a wall with bays, a..b along it and v0..v1 up: what the far picture would show there, cut at the same places */
function* part(S, B, a, b, v0, v1, f0, f1) {
  const rows = Math.max(0, B.rows); if (a < .01 && b > B.L - .01 && v0 === f0 && v1 === f1) { yield* bays(S, B, v0, v1, 0, rows); return; }
  const C = Object.create(S); C.quad = (P, lay, side, dep) => { for (const [i, lo, hi] of [[0, a, b], [1, v0, v1]]) { let p = 1e9, q = -1e9; for (const t of P) { p = Math.min(p, t[i]); q = Math.max(q, t[i]); } if (q < lo || p > hi || (q - p < 1e-6 ? p < lo || q > hi : q <= lo || p >= hi)) return; if (p < lo || q > hi) P = P.map((t) => { t = [...t]; t[i] = Math.max(lo, Math.min(hi, t[i])); return t; }); } S.quad(P, lay, side, dep); };
  yield* bays(C, B, f0, f1, 0, rows); if (a > .01) S.quad([[a, v0, -B.rz], [a, v1, -B.rz], [a, v1, 0], [a, v0, 0]], P2, 1); if (b < B.L - .01) S.quad([[b, v0, -B.rz], [b, v1, -B.rz], [b, v1, 0], [b, v0, 0]], P2, 2); if (v0 > f0) S.quad([[a, v0, -B.rz], [b, v0, -B.rz], [b, v0, 0], [a, v0, 0]], P2, 3);
}

/* ---------------------------------------------------------------- which walls, and when */
export function createCloseup({ mobile, U, wallMat, glassMat, within, hash, rest, full, free }) {
  const kitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }), paneMat = new THREE.MeshStandardMaterial({ color: '#8fa6aa', roughness: .06, metalness: .2, transparent: true, opacity: .30, depthWrite: false, side: THREE.DoubleSide }), FAR = mobile ? 36 : 28, KIT = mobile ? 18 : 16, MANY = mobile ? 24 : 16, storeys = 4, live = new Map(), grids = new WeakMap(); let REACH = FAR, most = MANY, ease = 1;
  /* Other houses of the map reach into some rooms. So a room's depth is drawn in close behind its pane (along the line of sight, which keeps its picture and its own order): whatever stands further in is hidden by the room's back wall */
  const roomFor = (plane) => { const roomMat = new THREE.MeshBasicMaterial({ vertexColors: true });      // rooms are lit by their own lamps and by the window, not by the sun
  roomMat.onBeforeCompile = (s) => { s.uniforms.uNight = U.uNight; s.uniforms.uPlane = { value: plane }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRn; uniform vec4 uPlane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRn=normal;').replace('#include <project_vertex>', `#include <project_vertex>
    { float dc=dot(uPlane.xyz,cameraPosition)-uPlane.w, dp=dot(uPlane.xyz,transformed)-uPlane.w; if(dc>.02&&dp<dc*.8){ vec3 q=mix(cameraPosition,transformed,dc/(dc-dp)); vec4 cq=projectionMatrix*(viewMatrix*vec4(q,1.)); gl_Position.z=mix(cq.z/cq.w,gl_Position.z/gl_Position.w,.08)*gl_Position.w; } }`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRn; uniform float uNight;').replace('#include <color_fragment>', `vec3 rn=normalize(vRn), rv=normalize(cameraPosition); float rg=step(.99,vColor.a), rl=.62+.34*rn.y+.16*abs(rn.x)+.10*abs(rn.z); diffuseColor.rgb=mix(vColor.rgb*rl*(vec3(.16,.18,.20)*(1.-uNight*.97)+vec3(1.,.93,.82)*mix(.40,.52,uNight)),vColor.rgb*mix(1.1,1.7,uNight),rg);`); }; roomMat.customProgramCacheKey = () => 'closeroom'; return roomMat; }, roomMat = roomFor(new THREE.Vector4(0, 0, 1, 0)), IN = mobile ? 20 : 22;
  const uFar = { value: new THREE.Vector2(KIT * .72, KIT) };
  kitMat.onBeforeCompile = (s) => { s.uniforms.uNight = U.uNight; s.uniforms.uFar = uFar; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKp=transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vKp; uniform float uNight; uniform vec2 uFar; float kh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); } float kn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(kh(i),kh(i+vec3(1,0,0)),f.x),mix(kh(i+vec3(0,1,0)),kh(i+vec3(1,1,0)),f.x),f.y),mix(mix(kh(i+vec3(0,0,1)),kh(i+vec3(1,0,1)),f.x),mix(kh(i+vec3(0,1,1)),kh(i+1.),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `float kd=distance(cameraPosition,vKp); { vec2 q=floor(mod(gl_FragCoord.xy,4.)); float b=fract((q.x+q.y*2.3)*.43+q.x*q.y*.27); if(b+.02<smoothstep(uFar.x,uFar.y,kd)*1.02) discard; } float kk=vColor.a, kg=step(.99,kk), kl=kn(vKp*9.)*.6+kn(vKp*47.)*.4; diffuseColor.rgb=vColor.rgb*(.80+.36*kl);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp((kk<.5?.95-kk*1.5:1.15-kk)+(kl-.5)*.25,.08,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kk<.5||kg>.5?0.:.75;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=kg*vColor.rgb*(.25+uNight*3.);'); }; kitMat.customProgramCacheKey = () => 'closekit';
  const gridOf = (C) => { let g = grids.get(C); if (!g) { grids.set(C, g = new Map()); for (const w of C.faces) { const n = Math.max(1, Math.ceil(w.L / 24)), had = new Set(); for (let i = 0; i <= n; i++) { const t = (i / n - .5) * w.L, k = Math.floor((w.x + w.tx * t) / 32) * 65536 + Math.floor((w.z + w.tz * t) / 32); if (had.has(k)) continue; had.add(k); let l = g.get(k); if (!l) g.set(k, l = []); l.push(w); } } } return g; };
  const far = (w, x, y, z) => { const a = x - w.x, c = z - w.z, t = Math.max(0, Math.abs(a * w.tx + c * w.tz) - w.L / 2), o = a * w.nx + c * w.nz; return o < -1.5 ? 1e9 : Math.hypot(t, o, Math.max(0, y - Math.min(w.b.h, 20))); }, broken = (b) => b.down || b.g.hurt > 0 || b.g.gone || b.g.fall, hurt = (w) => { if (broken(w.b)) return true; if (w.with) for (const o of w.with) if (broken(o.b)) return true; return false; };
  /** some houses of the map stand partly in each other, and two of their walls share one plane: the longer wall is built, and of the other what it leaves free */
  function pairs(C, w) { if (w.pair !== undefined) return w.pair; w.pair = 0; const g = gridOf(C); for (const k of [-.5, 0, .5]) for (const o of g.get(Math.floor((w.x + w.tx * k * w.L) / 32) * 65536 + Math.floor((w.z + w.tz * k * w.L) / 32)) || []) { if (o === w || o.nx * w.nx + o.nz * w.nz < .998 || Math.abs((o.x - w.x) * w.nx + (o.z - w.z) * w.nz) > .22) continue; const t = (o.x - w.x) * w.tx + (o.z - w.z) * w.tz, a = Math.max(-w.L / 2, t - o.L / 2), b = Math.min(w.L / 2, t + o.L / 2); if (b - a < .5) continue; if (o.L > w.L || (o.L === w.L && o.i > w.i)) { if (b - a > w.L - .6 && o.b.h > w.b.h - 2) { w.pair = 1; return 1; } (w.gaps ||= []).push([a + w.L / 2, b + w.L / 2, o.b.h]); continue; } if (Math.abs(t) + o.L / 2 < w.L / 2 + .3 && o.b.h < w.b.h + 2) (w.with ||= new Set()).add(o); } return w.pair; }
  function lift() { let n = 0; for (const [w, e] of live) { if (!e.ready || n >= MOST) continue; U.uLa.value[n].set(w.x, w.z, w.nx, w.nz); U.uLb.value[n++].set(w.L / 2, e.top); if (w.with) for (const o of w.with) if (n < MOST) { U.uLa.value[n].set(o.x, o.z, o.nx, o.nz); U.uLb.value[n++].set(o.L / 2, e.top); } } let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { const a = U.uLa.value[i], l = U.uLb.value[i].x; x0 = Math.min(x0, a.x - l); x1 = Math.max(x1, a.x + l); z0 = Math.min(z0, a.y - l); z1 = Math.max(z1, a.y + l); } U.uLc.value.set((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + .5);      // all other walls of the city are done after one look at this
    U.uLn.value = n; }
  function letGo(w) { const e = live.get(w); live.delete(w); e.dead = true; for (const m of e.meshes) { m.parent?.remove(m); m.geometry.dispose(); if (m === e.room) m.material.dispose(); } if (e.ready) lift(); }
  async function build(C, w) {
    const e = { C, meshes: [], ready: false, top: 0, kit: [], panes: [], room: null, dead: false }; live.set(w, e); w.rgb = new THREE.Color().setHex(w.b.col).toArray(); const S = new Sheet(w); S.panes = new Sheet(w); const K = new Kit(w); K.glass = new Kit(w); if (w.gaps) for (const q of [S, S.panes, K, K.glass]) gap(q, w.gaps);
    for (const s of w.segs) s.deep = depth(C, w, s); const it = raise(w, S, K, C.id, storeys, hash, true); for (;;) { if (full()) { await rest(); if (e.dead) return; } const r = it.next(); if (r.done) { e.top = r.value; break; } } await rest(); S.cut(); await rest(); S.panes.cut(); const shapes = K.geometry(); await rest(); const clear = K.glass.geometry(); if (e.dead) return;      // a rest between the larger pieces
    const add = (g, mat, cast, kit) => { if (!g) return; const m = new THREE.Mesh(free(g), mat); m.name = 'metro closeup'; m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; e.meshes.push(m); if (kit) e.kit.push(m); C.group.add(m); m.updateMatrixWorld(true); }; for (const g of S.parts) add(g, wallMat, false, false); for (const g of S.panes.parts) { add(g, wallMat, false, false); e.panes.push(e.meshes[e.meshes.length - 1]); } add(shapes, kitMat, false, true); add(clear, paneMat, false, true); e.ready = true; lift();
  }
  /** the shops of a wall, furnished when you stand before them */
  async function furnish(w, e) {
    e.room = 'busy'; await loadFigures(); const K = new Kit(w); K.glass = K; for (const s of w.segs) { if (e.dead) return; if (!s.deep) continue; const F = frontOfSeg(s.g, s.b - s.a, s.seed ?? w.b.st[1], Math.min(4.6, w.b.h - w.b.lo + (w.b.lip || 0))), it = furnishRoom(K, F, s.a, s.seed ?? 0, s.deep, hash); while (!it.next().done) if (full()) { await rest(); if (e.dead) return; } }
    const g = K.geometry(); if (!g || e.dead) { e.room = 'none'; return; } const m = new THREE.Mesh(free(g), roomFor(new THREE.Vector4(w.nx, 0, w.nz, w.nx * w.x + w.nz * w.z - .32))); m.name = 'metro room'; m.matrixAutoUpdate = false; e.meshes.push(m); e.C.group.add(m); m.updateMatrixWorld(true); e.room = m; for (const p of e.panes) { p.material = glassMat; p.renderOrder = 1; }
  }
  /** how far back there is room behind a front; 0: another house stands before it, its window stays painted */
  function depth(C, w, s) {
    if (!(s.g === 3 || (s.g > 4 && s.g < 17)) || w.gaps?.some(([a, b]) => b > s.a + .05 && a < s.b - .05)) return 0; let deep = 5; const u = (s.a + s.b) / 2 - w.L / 2; while (deep > 2.4 && ![-1, 1].every((q) => { const t = u + q * (s.b - s.a) * .45; return within(w.b.P, w.x + w.tx * t - w.nx * (deep + .2), w.z + w.tz * t - w.nz * (deep + .2)); })) deep -= .5;
    return deep;
  }
  const fits = (w) => w.segs.some((s) => s.deep);
  function emptyRoom(e) { const m = e.room; if (!m?.isMesh) return; m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); e.meshes.splice(e.meshes.indexOf(m), 1); e.room = null; for (const p of e.panes) { p.material = wallMat; p.renderOrder = 0; } }
  let busy = false, lastX = 0, lastY = 0, lastZ = 0, lastT = 0, speed = 0, open = 0;
  /** the walls that belong close to a spot, nearest first */
  function wanted(cities, x, y, z) { const L = []; for (const id in cities) { const C = cities[id]; if (!C.faces || x < C.x0 - 60 || x > C.x1 + 60 || z < C.z0 - 60 || z > C.z1 + 60) continue; const g = gridOf(C), seen = new Set(); for (let a = Math.floor((x - REACH) / 32); a <= Math.floor((x + REACH) / 32); a++) for (let c = Math.floor((z - REACH) / 32); c <= Math.floor((z + REACH) / 32); c++) for (const w of g.get(a * 65536 + c) || []) { if (seen.has(w)) continue; seen.add(w); const d = far(w, x, y, z); if (d < REACH && !hurt(w) && !pairs(C, w)) L.push([d, w, C]); } } return L.sort((p, q) => p[0] - q[0]).slice(0, most); }
  /** one small piece in each of the five materials, to be drawn once behind the loading screen, so that the first wall you walk up to does not have to wait for its shaders */
  function samples() {
    const w = { x: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1, L: 2, rgb: [.5, .5, .5], b: { g: { id: 0 } } }, S = new Sheet(w), K = new Kit(w); S.on([1, .5, 3.5, 0], 0, 2, 6); S.quad([[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]], 3, 0); S.cut(); K.paint([.5, .5, .5], .2).box(1, 0, .2, 1, 1, .2); const a = S.parts[0], b = K.geometry(), L = [[a, wallMat], [a, glassMat], [b, kitMat], [b, paneMat], [b, roomMat]].map(([g, m], i) => { const o = new THREE.Mesh(g, m); o.castShadow = i === 2; o.receiveShadow = i < 4; return o; }); return { L, free() { a.dispose(); b.dispose(); } };
  }
  /** what makes the slab of a door you can enter a door: mouldings, glazing bead, pull, lock, hinges, kick plate, lanterns, a mat. Four to a city, seen from close by only */
  function entrance(C, s, leaf) {
    const K = new Kit({ x: s.x, z: s.z, tx: s.tx, tz: s.tz, nx: s.nx, nz: s.nz, L: 0 }), T = [.05, .055, .06], BR = [.62, .46, .2], STONE = [.34, .325, .30], lite = leaf.map((v) => v * 1.5 + .015), frame = (u0, u1, v0, v1, o, t, c, m) => { K.paint(c, m); K.run(u0, u1, [[o, v1], [o + t, v1 - t * .4], [o + t, v1 - t * 1.4], [o, v1 - t * 2]]); K.run(u0, u1, [[o, v0 + t * 2], [o + t, v0 + t * 1.4], [o + t, v0 + t * .4], [o, v0]]); for (const u of [u0 + t, u1 - t]) K.box(u, v0, o + t / 2, t * 2, v1 - v0, t); };
    K.paint(STONE, .2).run(-1.48, 1.48, [[0, 3.42], [.50, 3.40], [.50, 3.34], [.42, 3.30], [.36, 3.24], [.31, 3.20], [0, 3.20]]); for (const e of [-1, 1]) { K.box(e * 1.16, 0, .33, .36, .32, .07).box(e * 1.16, .32, .32, .32, .05, .05).box(e * 1.16, 2.5, .325, .34, .07, .06); K.paint(BR, .9).box(e * 1.16, 1.98, .345, .09, .24, .03).tube([[e * 1.16, 2.06, .36], [e * 1.16, 2.0, .46], [e * 1.16, 2.1, .48]], .012, 6, false).lathe(e * 1.16, 2.1, .48, [[.02, 0], [.07, .02], [.07, .03]], 9); K.paint([1, .78, .46], 1).lathe(e * 1.16, 2.13, .48, [[.05, 0], [.058, .1], [.045, .17], [.001, .175]], 9); K.paint(BR, .9).lathe(e * 1.16, 2.3, .48, [[.075, 0], [.03, .05], [.012, .08], [.001, .085]], 9); K.paint(STONE, .2); }
    frame(-.44, .44, 1.21, 2.14, .385, .035, lite, .45); frame(-.44, .44, .31, 1.01, .385, .03, lite, .45); K.paint(lite, .45).box(0, 1.25, .415, .025, .85, .02).box(0, 1.66, .415, .8, .025, .02); K.paint(BR, .92).box(0, .09, .39, 1.12, .17, .012).box(-.02, 1.07, .392, .26, .065, .012); K.paint(T, .7).box(-.02, 1.088, .399, .2, .025, .006);
    K.paint(BR, .92).tube([[.51, .96, .385], [.51, .98, .47], [.51, 1.02, .49], [.51, 1.38, .49], [.51, 1.42, .47], [.51, 1.44, .385]], .014, 7, false).box(.51, .92, .386, .055, .56, .012).lathe(.51, .84, .4, [[.001, -.022], [.022, 0], [.001, .022]], 8); for (const v of [.3, 1.2, 2.1]) K.paint(BR, .9).tube([[-.61, v, .4], [-.61, v + .12, .4]], .014, 6, false); K.paint([.05, .045, .04], .1).box(0, .08, .78, 1.1, .02, .6); K.paint(STONE, .2).run(-1.12, 1.12, [[1.22, .085], [1.29, .08], [1.30, .05], [1.25, .035], [1.25, 0]]);
    const g = K.geometry(), m = new THREE.Mesh(free(g), kitMat); m.name = 'metro door'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.reach = KIT + 6; m.userData.at = [s.x, s.z]; C.group.add(m);
  }
  /** a house has just been hit: its flat walls are back at once, for they are what can show the damage */
  function hit(g) { for (const [w] of [...live]) if (w.b.g === g || (w.with && [...w.with].some((o) => o.b.g === g))) letGo(w); }
  return { /** 0..1: how much of this the graphics chip can carry now (main.js, from the sharpness it holds) */ set ease(v) { v = Math.round(Math.min(1, Math.max(0, v)) * 4) / 4; if (v === ease) return; ease = v; REACH = 12 + (FAR - 12) * v; most = Math.round(5 + (MANY - 5) * v); while (live.size > most) { const last = [...live].sort((a, b) => far(b[0], lastX, lastY, lastZ) - far(a[0], lastX, lastY, lastZ))[0]; letGo(last[0]); } }, get ease() { return ease; }, entrance, hit, samples, live, lifted: U.uLn, mats: [wallMat, glassMat, kitMat, paneMat, roomMat], update(cities, cam, now) {
    const dt = now - lastT; if (dt > 0) speed = speed * .7 + Math.hypot(cam.x - lastX, cam.z - lastZ) / dt * 1000 * .3; lastX = cam.x; lastY = cam.y; lastZ = cam.z; lastT = now;
    // the dotted fade is for things coming near as you move; standing still nothing is left half there
    open = Math.max(0, Math.min(60, open + (speed < .6 ? .03 : -.12) * Math.min(100, Math.max(0, dt)))); uFar.value.set(KIT * .72 + open, KIT + open);
    for (const [w, e] of live) { const d = far(w, cam.x, cam.y, cam.z); if (d > REACH + 14 || hurt(w) || e.C.gone) { letGo(w); continue; } for (const m of e.kit) { m.visible = d < KIT; m.castShadow = !mobile && m.material === kitMat && d < KIT * .4; } if (e.room?.isMesh) { e.room.visible = d < IN; if (d > IN + 12) emptyRoom(e); } else if (!e.room && e.ready && d < IN + 2 && !busy && ease > .4 && speed < 20 && fits(w)) { busy = true; furnish(w, e).catch((x) => console.error('closeroom', x.stack || x)).finally(() => { busy = false; }); } }
    if (busy || speed > 24 || cam.y > 24) return; /* nobody looks at door handles from a fast car or from the air */ const L = wanted(cities, cam.x, cam.y, cam.z), next = L.find((q) => !live.has(q[1])); if (!next) return; if (live.size >= most) { let worst = null, wd = next[0] + 6; for (const [w] of live) { const d = far(w, cam.x, cam.y, cam.z); if (d > wd) { wd = d; worst = w; } } if (!worst) return; letGo(worst); } busy = true; build(next[2], next[1]).catch((e) => console.error('closeup', e.stack || e)).finally(() => { busy = false; }); },
  /** everything round a spot, now */ async settle(cities, x, z, y = 2) { while (busy) await rest(); busy = true; try { for (const [, w, C] of wanted(cities, x, y, z)) { if (!live.has(w) && live.size < most) await build(C, w); const e = live.get(w); if (e?.ready && !e.room && far(w, x, y, z) < IN && fits(w)) await furnish(w, e); } } finally { busy = false; } },
  drop(C) { for (const [w, e] of live) if (e.C === C) letGo(w); } };
}
export { Sheet };
