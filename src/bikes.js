// Two wheels: the Sandpiper motorbike and the Boardwalk bicycle, how they lean and lift, and how somebody sits on them.
// Bike space is car space: +Z forward, +X left, y = 0 the road, x = 0 the middle of the bike. Built from the same mesh bag as the cars.
import * as THREE from 'three';
import { BIKE, isBike } from './bikespec.js';
import { bag, ring, streetGeometry } from './fleet.js';

const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, TAU = Math.PI * 2;
const C = { black: '#121316', seal: '#08090b', tyre: '#262524', frame: '#3a3e44', engine: '#5b6067', steel: '#c3c8ce', gold: '#c99a3a', seat: '#1a1a1c', head: '#e8eef4', tail: '#8c0f08', amber: '#d9700c', mirror: '#76899a', tan: '#8a5a34', cream: '#e6dcc4' };
export { BIKE, isBike };

const level = (l) => (l === 'player' ? (PHONE ? { s: 14, t: 6, fine: false, close: true } : { s: 30, t: 9, fine: true, close: true }) : l === 'near' ? { s: 11, t: 4, fine: false, close: false } : { s: 7, t: 3, fine: false, close: false, far: true });
// a turned shape about the axle: pts are [x, radius]
const lathe = (G, key, color, c, pts, seg) => G.grid(key, color, pts.map(([x, rad]) => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * TAU; return [c[0] + x, c[1] + Math.cos(a) * rad, c[2] + Math.sin(a) * rad]; })));
// rings along the bike, each [z, y, half width, half height, squareness]
const hull = (G, key, color, list, n, caps = true) => G.loft(key, color, list.map(([z, y, w, h, q = 2.6]) => ring([0, y, z], [w, 0, 0], [0, h, 0], q, n)), caps);
const ball = (G, key, color, c, r, n) => G.loft(key, color, [-.98, -.7, -.25, .25, .7, .98].map((t) => { const k = Math.sqrt(1 - t * t); return ring([c[0], c[1], c[2] + t * r[2]], [r[0] * k, 0, 0], [0, r[1] * k, 0], 2, n); }));
const mirror2 = (f) => { f(1); f(-1); };

function motoWheel(G, c, back, L) {
  const r = BIKE.moto.r, hw = BIKE.moto.w[back ? 1 : 0] / 2, ri = r * .7, s = L.s;
  if (L.far) { lathe(G, 'trim', C.tyre, c, [[-hw * .5, ri], [-hw, r * .88], [0, r], [hw, r * .88], [hw * .5, ri]], s); lathe(G, 'rim', C.frame, c, [[.02, ri], [.03, .02]], s); lathe(G, 'rim', C.frame, c, [[-.03, .02], [-.02, ri]], s); return; }
  // the crown of a motorbike tyre is round, so it has as much rubber on the road leaning as upright
  lathe(G, 'tyre', C.tyre, c, [-1, -.96, -.8, -.5, 0, .5, .8, .96, 1].map((t) => [t * hw, ri + .006 + (r - ri - .006) * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6))]), s);
  if (L.fine) for (let k = 0; k < 26; k++) mirror2((m) => { const a = k / 26 * TAU + (m > 0 ? .12 : 0), P = (t, o) => { const q = ri + .006 + (r - ri - .006) * Math.sqrt(1 - Math.abs(t) ** 2.6) + .0008; return [c[0] + t * hw * m, c[1] + Math.cos(a + o) * q, c[2] + Math.sin(a + o) * q]; }; const A = [P(.12, 0), P(.45, .06), P(.78, .1)], B = [P(.12, .022), P(.45, .082), P(.78, .118)]; G.grid('trim', C.seal, m > 0 ? [B, A] : [A, B]); });
  lathe(G, 'rim', '#2a2d31', c, [[-hw * .72, ri + .012], [-hw * .7, ri - .014], [-hw * .3, ri - .026], [hw * .3, ri - .026], [hw * .7, ri - .014], [hw * .72, ri + .012]].reverse(), s);
  lathe(G, 'rim', '#2a2d31', c, [[-hw * .72, ri + .012], [-hw * .7, ri - .014], [-hw * .3, ri - .026], [hw * .3, ri - .026], [hw * .7, ri - .014], [hw * .72, ri + .012]], s);
  for (let k = 0; k < 5; k++) for (const o of L.close ? [-.13, .13] : [0]) {
    const a = k / 5 * TAU, at = (q, w, t, off) => { const b = a + off, co = Math.cos(b), si = Math.sin(b); return ring([c[0], c[1] + co * q, c[2] + si * q], [t, 0, 0], [0, -si * w, co * w], 4, L.close ? 8 : 4); };
    G.loft('rim', '#2f3338', [at(.035, .016, .022, o * .3), at(ri * .55, .010, .014, o * .8), at(ri - .02, .013, .018, o)], false);
  }
  lathe(G, 'rim', C.steel, c, [[-.06, .001], [-.06, .03], [.06, .03], [.06, .001]], 12);
  const disc = (x, q) => { lathe(G, 'rim', '#8d9399', c, [[x - .004, q * .62], [x - .004, q], [x + .004, q], [x + .004, q * .62]], s); if (L.fine) for (let k = 0; k < 18; k++) { const a = k / 18 * TAU, u = q * (k % 2 ? .75 : .9), X = x + Math.sign(x) * .0046; G.loft('trim', C.seal, [ring([c[0] + X, c[1] + Math.cos(a) * u, c[2] + Math.sin(a) * u], [0, .006, 0], [0, 0, .006 * Math.sign(x)], 2, 6), ring([c[0] + X, c[1] + Math.cos(a) * u, c[2] + Math.sin(a) * u], [0, .0002, 0], [0, 0, .0002 * Math.sign(x)], 2, 6)], false); } };
  if (!back) mirror2((m) => disc(m * .066, .15)); else { disc(-.07, .11); lathe(G, 'rim', C.gold, c, [[.066, .06], [.066, .1], [.074, .1], [.074, .06]], s); }
}
function cycleWheel(G, c, back, L) {
  const r = BIKE.bicycle.r, hw = .0185, ri = r - .035, s = L.far ? 10 : L.fine ? 48 : 16;
  lathe(G, 'tyre', L.far ? C.tyre : C.cream, c, [[-hw * .6, ri], [-hw, ri + .016]], s); lathe(G, 'trim', C.tyre, c, [[-hw, ri + .016], [-hw * .6, r - .003], [0, r], [hw * .6, r - .003], [hw, ri + .016]], s); lathe(G, 'tyre', L.far ? C.tyre : C.cream, c, [[hw, ri + .016], [hw * .6, ri]], s);
  lathe(G, 'rim', C.steel, c, [[-.012, ri + .002], [-.009, ri - .014], [.009, ri - .014], [.012, ri + .002]].reverse(), s); lathe(G, 'rim', C.steel, c, [[-.012, ri + .002], [-.009, ri - .014], [.009, ri - .014], [.012, ri + .002]], s);
  if (L.far) return;
  const n = L.fine ? 28 : L.close ? 16 : 8; for (let k = 0; k < n; k++) { const a = k / n * TAU, b = a + (k % 4 < 2 ? .5 : -.5), x = k % 2 ? .024 : -.024; G.tube('rim', C.steel, [[c[0] + x, c[1] + Math.cos(b) * .022, c[2] + Math.sin(b) * .022], [c[0], c[1] + Math.cos(a) * (ri - .01), c[2] + Math.sin(a) * (ri - .01)]], L.close ? .0013 : .0022, 3); }
  lathe(G, 'rim', C.steel, c, [[-.045, .001], [-.045, .012], [-.026, .026], [.026, .026], [.045, .012], [.045, .001]], 10);
  if (back) lathe(G, 'rim', '#6d7278', c, [[-.036, .02], [-.036, .042], [-.032, .042], [-.032, .02]], 14);
}

// the part that does not steer
function motoFrame(G, L) {
  const { s, t, far, fine, close } = L, st = BIKE.moto.stem, n = far ? 6 : fine ? 22 : close ? 12 : 9;
  // tank: broad knees-out shoulders falling to a narrow waist, with a crease down each side
  hull(G, 'paint', '#ffffff', [[.40, .90, .055, .04], [.36, .91, .10, .085, 3], [.24, .915, .165, .115, 3.2], [.08, .905, .175, .115, 3], [-.05, .875, .135, .085, 2.8], [-.14, .845, .10, .05, 2.4]], n);
  mirror2((m) => { const P = (y, z, x) => [m * x, y, z], a = [P(.86, .40, .10), P(.90, .22, .172), P(.82, .06, .15)], b = [P(.60, .47, .165), P(.62, .30, .185), P(.70, .12, .14)]; G.grid('paint', '#ffffff', m > 0 ? [b.slice().reverse(), a.slice().reverse()] : [b, a]); if (!far) G.grid('trim', C.black, m > 0 ? [b.map((p) => [p[0] - .01, p[1], p[2]]), a.map((p) => [p[0] - .01, p[1], p[2]])] : [b.map((p) => [p[0] + .01, p[1], p[2]]).reverse(), a.map((p) => [p[0] + .01, p[1], p[2]]).reverse()]); });      // radiator shrouds
  // seat with a step up for a passenger, and a sharp tail
  hull(G, 'trim', C.seat, [[-.08, .83, .075, .03], [-.14, .835, .105, .045, 3], [-.30, .83, .155, .045, 3.4], [-.42, .845, .15, .05, 3.4], [-.47, .885, .125, .05, 3], [-.66, .905, .115, .04, 3], [-.74, .91, .07, .025]], n);
  hull(G, 'paint', '#ffffff', [[-.18, .775, .10, .04], [-.40, .785, .125, .05, 3], [-.66, .85, .105, .045, 3], [-.86, .925, .055, .028, 3], [-.90, .935, .04, .016, 3]], n);
  G.box('tail_l', C.tail, .022, .918, -.896, .044, .026, .03); G.box('tail_r', C.tail, -.022, .918, -.896, .044, .026, .03);
  // engine: crankcase, sloped cylinder with cooling fins, covers
  hull(G, 'rim', C.engine, far ? [[.24, .40, .12, .10, 4], [-.22, .42, .12, .12, 4]] : [[.27, .41, .07, .06, 3], [.23, .41, .125, .105, 4], [.05, .40, .145, .13, 4], [-.18, .43, .14, .13, 4], [-.25, .44, .08, .08, 3]], n);
  if (far) G.box('rim', C.engine, 0, .62, .14, .24, .3, .24); else {
    for (let k = 0; k < (fine ? 9 : 5); k++) { const f = k / (fine ? 8 : 4); G.box(k % 2 ? 'trim' : 'rim', k % 2 ? C.black : '#7b8188', 0, .535 + f * .2, .12 + f * .06, .25 - (k % 2) * .03, fine ? .017 : .03, .2, -.28); }
    G.box('trim', C.black, 0, .765, .19, .2, .04, .18, -.28);
    mirror2((m) => { lathe(G, 'rim', '#8a9097', [m * .145, .40, -.02], m > 0 ? [[0, .085], [.018, .08], [.026, .06], [.026, .002]] : [[-.026, .002], [-.026, .06], [-.018, .08], [0, .085]], fine ? 24 : 9); });
    G.box('trim', '#0c0d0f', 0, .60, .385, .27, .24, .035, .18); if (fine) for (let k = 0; k < 9; k++) G.box('rim', '#3c4147', 0, .5 + k * .024, .40 + k * .0045, .24, .004, .012, .18);
  }
  // frame: two spars from the steering head to the pivot, rails under the seat, the arm that holds the back wheel
  mirror2((m) => {
    G.tube('rim', '#a7372a', [[m * .035, st[1] - .05, st[2] - .02], [m * .125, .76, .18], [m * .12, .60, -.12], [m * .105, .42, -.27]], far ? .02 : .026, t);
    if (!far) { G.tube('trim', C.frame, [[m * .11, .70, -.06], [m * .10, .77, -.40], [m * .06, .86, -.74]], .013, t); G.tube('trim', C.frame, [[m * .105, .46, -.25], [m * .10, .76, -.44]], .011, t); }
    G.tube('rim', C.frame, [[m * .085, .42, -.25], [m * .108, .36, -.45], [m * .108, .31, BIKE.moto.rear - .03]], far ? .02 : .024, t);
    if (!far) { G.tube('rim', C.steel, [[m * .11, .37, -.26], [m * .27, .375, -.265]], .011, t); G.tube('trim', C.seal, [[m * .17, .381, -.264], [m * .275, .384, -.266]], .016, t); G.loft('rim', C.engine, [ring([m * .115, .43, -.27], [0, 0, .045], [0, .07, 0], 3, 8), ring([m * .125, .43, -.27], [0, 0, .035], [0, .06, 0], 3, 8)].map((r) => (m > 0 ? r.slice().reverse() : r)).map((r) => r)); }
  });
  if (!far) {
    G.tube('trim', C.seal, [[.10, .455, -.2], [.115, .41, BIKE.moto.rear]], .008, 4); G.tube('trim', C.seal, [[.10, .345, -.2], [.115, .215, BIKE.moto.rear]], .008, 4);      // chain
    G.tube('rim', '#c23a20', Array.from({ length: fine ? 60 : 14 }, (_, i, A) => { const f = i / (fine ? 59 : 13), a = f * TAU * (fine ? 6 : 3); return [Math.cos(a) * .032, .5 + f * .22, -.3 - f * .02 + Math.sin(a) * .032]; }), .006, fine ? 5 : 3);
    if (!L.who) G.tube('trim', C.black, [[-.06, .27, -.02], [.17, .02, -.10], [.20, .014, -.13]].map(([x, y, z]) => [Math.abs(x) + .05, y + .02, z]), .010, 5);
  }
  // exhaust: header down past the crankcase, silencer up the right side
  G.tube('rim', '#b09a7c', far ? [[-.09, .62, .26], [-.13, .26, .16], [-.14, .30, -.30]] : [[-.06, .64, .27], [-.08, .55, .345], [-.10, .38, .33], [-.12, .27, .18], [-.13, .255, -.08], [-.145, .32, -.34]], .022, t);
  G.loft(far ? 'rim' : 'rim', '#9ba1a8', [[-.33, .325, .028], [-.38, .345, .048], [-.70, .50, .055], [-.76, .53, .05], [-.775, .537, .03]].map(([z, y, q]) => ring([-.165, y, z], [-q, 0, 0], [0, q * .92, q * .38], 2.6, far ? 5 : fine ? 18 : 8)));
  if (!far) { lathe(G, 'trim', C.seal, [-.165, .54, -.785], [[-.001, .002], [0, .022]], 8); G.box('trim', C.black, -.165, .40, -.5, .118, .012, .2, -.44); }
  // plate, its bracket, indicators
  G.box('trim', C.black, 0, .78, -.90, .05, .22, .02, .45); G.box('trim', close ? C.seal : '#e8e3d2', 0, .655, -.965, .2, .13, .01, .25);
  if (close) { const P = (x, v) => [x, .655 + v * Math.cos(.25) + .0, -.972 + v * Math.sin(.25) * 1]; G.decal('plate', 'plate', [[P(.095, -.05), P(-.095, -.05)], [P(.095, .05), P(-.095, .05)]]); }
  if (!far) mirror2((m) => { G.tube('trim', C.black, [[0, .80, -.88], [m * .13, .81, -.89]], .006, 4); ball(G, 'trim', C.amber, [m * .145, .81, -.89], [.026, .017, .024], close ? 10 : 5); });
}
// everything that turns with the bars, wheel left out
function motoFork(G, L) {
  const { t, far, fine, close } = L, st = BIKE.moto.stem, ax = BIKE.moto.axle, at = (f, x, oz = 0) => [x, st[1] + .07 + (ax[1] - st[1] - .07) * f, st[2] - .033 + (ax[2] - st[2] + .033) * f + oz];
  mirror2((m) => { if (far) { G.tube('rim', C.gold, [at(0, m * .1), at(1, m * .1)], .024, t); return; }
    G.tube('rim', C.gold, [at(-.02, m * .105), at(.62, m * .105)], .024, t + 2); G.tube('trim', C.black, [at(.60, m * .105), at(1.03, m * .105)], .029, t + 2); G.tube('rim', C.steel, [at(.55, m * .105), at(.66, m * .105)], .0205, t);
    G.box('rim', '#3a3f45', m * .085, ax[1] + .10, ax[2] - .125, .04, .10, .055, .6); });
  if (!far) for (const f of [0, .24]) { const p = at(f, 0); G.box('rim', '#22252a', 0, p[1], p[2], .27, .035, .07, -.42); }
  // bars, grips, levers, mirrors
  const g = BIKE.moto.grip, bar = [[g[0] + .05, g[1] - .003, g[2] - .03], [g[0] - .07, g[1] + .005, g[2] + .035], [.13, st[1] + .125, st[2] - .06], [0, st[1] + .115, st[2] - .045]];
  G.tube('trim', C.black, [...bar, ...bar.slice(0, 3).reverse().map(([x, y, z]) => [-x, y, z])], .012, t);
  mirror2((m) => {
    G.tube('trim', C.seal, [[m * (g[0] + .055), g[1] - .003, g[2] - .032], [m * (g[0] - .065), g[1] + .004, g[2] + .032]], far ? .018 : .0175, t + 1); if (far) return;
    G.tube('rim', C.steel, [[m * (g[0] - .09), g[1], g[2] + .085], [m * (g[0] - .01), g[1] - .008, g[2] + .075], [m * (g[0] + .05), g[1] - .012, g[2] + .035]], .006, 4); G.box('trim', C.black, m * (g[0] - .1), g[1] + .012, g[2] + .06, .05, .045, .05);
    G.tube('trim', C.black, [[m * (g[0] - .1), g[1] + .03, g[2] + .05], [m * (g[0] - .06), g[1] + .15, g[2] + .06], [m * (g[0] + .01), g[1] + .2, g[2] + .045]], .006, 4);
    const M = [m * (g[0] + .04), g[1] + .215, g[2] + .045], R = (dz, a, b) => ring([M[0], M[1], M[2] + dz], [a, 0, 0], [0, b, 0], 3, close ? 14 : 6); G.loft('trim', C.black, [R(-.008, .07, .038), R(.012, .064, .033), R(.03, .02, .012)]); G.loft('rim', C.mirror, [R(-.0095, .002, .001), R(-.009, .063, .032)], false);
    G.tube('trim', C.black, [[m * .1, st[1] - .1, st[2] + .07], [m * .17, st[1] - .1, st[2] + .08]], .006, 4); ball(G, 'trim', C.amber, [m * .185, st[1] - .1, st[2] + .08], [.026, .017, .024], close ? 10 : 5);
  });
  // lamp with its eyebrow of light, a small painted screen, the dash
  const lz = st[2] + .14, ly = st[1] - .045, n = far ? 6 : fine ? 24 : 10, R = (z, w, h, y = ly) => ring([0, y, z], [w, 0, 0], [0, h, 0], 2.8, n);
  G.loft('trim', C.black, [R(lz - .10, .045, .05), R(lz - .03, .088, .085), R(lz + .015, .092, .088)], false);
  if (close) { G.loft('rim', C.steel, [R(lz + .015, .092, .088), R(lz + .012, .082, .078), R(lz - .03, .05, .05), R(lz - .035, .004, .004)], false); G.loft('head_l', C.head, [ring([.0, ly + .012, lz - .012], [.05, 0, 0], [0, .03, 0], 3, n), ring([0, ly + .012, lz - .004], [.004, 0, 0], [0, .003, 0], 3, n)], false); const q = Array.from({ length: 9 }, (_, i) => (i / 8 - .5) * 2.2); G.tube('head_r', C.head, q.map((a) => [-Math.sin(a) * .078, ly - Math.cos(a) * .072, lz + .012]), .005, 5); G.loft('glass', '#0a1013', [R(lz + .016, .088, .084), R(lz + .03, .06, .058), R(lz + .035, .003, .003)], false); }
  else G.loft('head_l', C.head, [R(lz + .015, .092, .088), R(lz + .02, .004, .004)], false);
  { const top = [[-.115, ly + .055, lz - .02], [-.075, ly + .105, lz + .012], [0, ly + .115, lz + .022], [.075, ly + .105, lz + .012], [.115, ly + .055, lz - .02]], up = top.map(([x, y, z]) => [x * .72, y + .13 - Math.abs(x) * .35, z - .10]); G.grid('paint', '#ffffff', [top.slice().reverse(), up.slice().reverse()].map((r) => r.slice().reverse())); G.grid('trim', C.black, [top.slice().reverse(), up.slice().reverse()].map((r) => r.map((p) => [p[0], p[1] - .004, p[2] - .008]))); }
  if (!far) { const dy = st[1] + .155, dz = st[2] + .02; G.box('trim', C.black, 0, dy, dz + .012, .2, .11, .022, .75); if (close) { const P = (x, v) => [x, dy + .008 + v * Math.cos(.75), dz - .004 + v * Math.sin(.75)]; G.decal('glow', 'sport', [[P(.09, -.042), P(-.09, -.042)], [P(.09, .042), P(-.09, .042)]]); } }
  // mudguard hugging the tyre
  { const m = far ? 4 : 11, q = BIKE.moto.r + .022, arc = (k, w, x) => { const a = -.75 + k / m * 1.75; return [x * w, ax[1] + Math.cos(a) * (q - Math.abs(x) * .022), ax[2] - Math.sin(a) * (q - Math.abs(x) * .022)]; }; const rows = Array.from({ length: m + 1 }, (_, k) => [-1, -.8, 0, .8, 1].map((x) => arc(k, .062 + (k > 1 && k < m - 1 ? .012 : 0), x))); G.grid('paint', '#ffffff', rows.map((r) => r.slice().reverse())); G.grid('trim', C.black, rows.map((r) => r.map((p) => [p[0] * .96, p[1] - .004, p[2]]))); }
}

// the Clementine scooter: a step-through shell, fat round haunches, a lamp in the bars
function scootWheel(G, c, back, L) {
  const r = BIKE.scooter.r, hw = BIKE.scooter.w[back ? 1 : 0] / 2, ri = r * .64, s = L.far ? 8 : L.fine ? 32 : 14;
  lathe(G, L.far ? 'trim' : 'tyre', C.tyre, c, [-1, -.94, -.7, 0, .7, .94, 1].map((t) => [t * hw, ri + (r - ri) * Math.sqrt(Math.max(.05, 1 - Math.abs(t) ** 3))]), s);
  // a pressed alloy rim either side: bright lip, dark well, five spokes' worth of metal round the hub
  mirror2((m) => { const band = (key, col, pts) => { const P = pts.map(([x, q]) => [x * m, q]); lathe(G, key, col, c, m > 0 ? P : P.reverse(), s); };
    if (L.far) { band('rim', '#80858b', [[hw * .9, ri + .01], [hw * .7, .002]]); return; }
    band('rim', C.steel, [[hw * .86, ri + .012], [hw * .96, ri + .004], [hw * .9, ri - .012]]); band('trim', C.seal, [[hw * .9, ri - .012], [hw * .45, ri - .02], [hw * .45, ri * .34]]); band('rim', C.engine, [[hw * .45, ri * .34], [hw * .8, ri * .3], [hw * .86, ri * .14], [hw * .9, .002]]);
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + (back ? .3 : 0), at = (q, w, x) => ring([c[0] + m * hw * x, c[1] + Math.cos(a) * q, c[2] + Math.sin(a) * q], [.007, 0, 0], [0, -Math.sin(a) * w, Math.cos(a) * w], 4, 8); G.loft('rim', '#9ba1a8', [at(ri * .28, .022, .7), at(ri * .65, .013, .62), at(ri - .012, .02, .82)], false); } });
}
function scootFrame(G, L) {
  const { t, far, fine, close } = L, R = BIKE.scooter.rear, n = far ? 7 : fine ? 26 : close ? 14 : 10, W = '#ffffff';
  // haunches, the flat floor between the feet, and the shield in front of the knees
  hull(G, 'paint', W, [[-.02, .50, .10, .16, 3], [-.10, .53, .15, .19, 3], [-.30, .54, .20, .20, 2.6], [-.56, .52, .225, .20, 2.4], [-.76, .52, .16, .16, 2.4], [-.88, .52, .06, .07, 2.2]], n);
  hull(G, 'paint', W, [[.36, .30, .15, .045, 5], [.30, .275, .19, .04, 5], [-.02, .27, .19, .04, 5], [-.10, .30, .16, .06, 4]], n); G.box('trim', C.seal, 0, .318, .13, .32, .012, .34); if (!far) for (const x of [-.12, -.06, 0, .06, .12]) G.box('rim', C.steel, x, .326, .13, .012, .008, .32);
  { const lv = far ? [0, .5, 1] : [0, .12, .3, .55, .8, .94, 1], q = far ? [-1, 0, 1] : [-1, -.8, -.4, 0, .4, .8, 1], P = (v, u, o) => { const w = .19 + Math.sin(Math.min(1, v * 1.15) * Math.PI) * .09 - (v > .9 ? (v - .9) * .9 : 0); return [u * w, .29 + v * .60, .33 + v * .11 + (1 - u * u) * .055 - Math.max(0, .2 - v) * .2 + o]; }; const f = lv.map((v) => q.map((u) => P(v, u, .012))), b = lv.map((v) => q.map((u) => P(v, u, -.012))); G.grid('paint', W, f); G.grid('paint', C.cream, b.map((r) => r.slice().reverse()));
    if (!far) { G.tube('rim', C.steel, [...lv.map((v) => P(v, 1, 0)), ...q.slice(1, -1).reverse().map((u) => P(1, u, 0)), ...lv.slice().reverse().map((v) => P(v, -1, 0))], .009, t); G.tube('rim', C.steel, [[0, .42, .43], [0, .62, .472], [0, .80, .50]], .008, 4); } }
  // seat for two, with piping
  hull(G, 'trim', C.tan, [[.02, .765, .08, .025], [-.02, .775, .12, .045, 3], [-.16, .775, .14, .05, 3.4], [-.34, .785, .145, .05, 3.4], [-.40, .805, .14, .05, 3.2], [-.60, .80, .13, .045, 3], [-.70, .79, .07, .025]], n); if (!far) mirror2((m) => G.tube('trim', C.cream, [[m * .115, .745, 0], [m * .143, .745, -.18], [m * .148, .755, -.36], [m * .132, .77, -.6]], .006, 4));
  if (!far) { mirror2((m) => { for (let k = 0; k < (fine ? 6 : 3); k++) G.box('trim', C.seal, m * .213, .60 - k * .028, -.42 - k * .012, .02, .010, .16 - k * .012); G.tube('rim', C.steel, [[m * .19, .42, -.10], [m * .238, .40, -.32], [m * .245, .42, -.58], [m * .14, .43, -.86]], .010, t); });
    for (const x of [-.09, 0, .09]) G.tube('rim', C.steel, [[x, .80, -.70], [x, .82, -.96]], .006, 4); G.tube('rim', C.steel, [[-.12, .82, -.96], [.12, .82, -.96]], .008, 5); G.tube('rim', C.steel, [[-.12, .30, -.2], [-.17, .22, -.45], [-.17, .25, -.80]], .026, t + 2); lathe(G, 'rim', C.engine, [.085, BIKE.scooter.r + .02, R + .1], [[0, .001], [0, .13], [.05, .12], [.07, .06], [.07, .001]].reverse().map(([x, q]) => [x, q]).reverse(), fine ? 24 : 10); }
  ball(G, 'tail_l', C.tail, [.035, .60, -.86], [.03, .035, .035], close ? 12 : 6); ball(G, 'tail_r', C.tail, [-.035, .60, -.86], [.03, .035, .035], close ? 12 : 6); if (!far) mirror2((m) => ball(G, 'trim', C.amber, [m * .15, .60, -.76], [.028, .028, .04], close ? 10 : 5));
  G.box('trim', C.black, 0, .455, -.90, .05, .1, .02, .2); G.box('trim', close ? C.seal : '#e8e3d2', 0, .42, -.925, .2, .13, .01, .2); if (close) { const P = (x, v) => [x, .42 + v, -.932 + v * .2]; G.decal('plate', 'plate', [[P(.095, -.055), P(-.095, -.055)], [P(.095, .055), P(-.095, .055)]]); }
}
function scootFork(G, L) {
  const { t, far, fine, close } = L, S = BIKE.scooter, st = S.stem, ax = S.axle, g = S.grip, n = far ? 6 : fine ? 22 : 10;
  G.tube('rim', C.steel, [[0, st[1] + .08, st[2] - .03], [.06, .52, .545], [.065, ax[1], ax[2]]], .022, t); G.loft('paint', '#ffffff', [[-.20, .30, .045, .03], [-.12, .43, .075, .06], [.02, .49, .085, .06], [.14, .42, .075, .05], [.21, .30, .04, .03]].map(([z, y, w, h]) => ring([0, y - .02, ax[2] + z], [w, 0, 0], [0, h, 0], 3, n)));
  hull(G, 'paint', '#ffffff', [[st[2] - .10, st[1] + .10, .06, .03], [st[2] - .04, st[1] + .11, .12, .055, 2.6], [st[2] + .05, st[1] + .10, .105, .08, 2.3], [st[2] + .11, st[1] + .10, .088, .082, 2]], n);
  { const z = st[2] + .11, y = st[1] + .10, R = (o, k) => ring([0, y, z + o], [.085 * k, 0, 0], [0, .08 * k, 0], 2, n); G.loft('rim', C.steel, [R(-.01, 1.04), R(.014, 1.06), R(.016, .92)], false); G.loft('head_l', C.head, [R(.012, .93), R(.03, .5), R(.034, .02)], false); }
  mirror2((m) => { G.tube('paint', '#ffffff', [[m * .08, st[1] + .11, st[2] - .03], [m * (g[0] - .06), g[1] + .004, g[2] + .03]], .024, t); G.tube('trim', C.tan, [[m * (g[0] - .07), g[1] + .004, g[2] + .035], [m * (g[0] + .055), g[1] - .003, g[2] - .025]], .019, t + 1); if (far) return; G.tube('rim', C.steel, [[m * (g[0] - .06), g[1], g[2] + .08], [m * (g[0] + .05), g[1] - .012, g[2] + .03]], .006, 4);
    G.tube('rim', C.steel, [[m * .15, st[1] + .12, st[2] - .03], [m * .24, st[1] + .27, st[2] - .02]], .005, 4); const M = [m * .25, st[1] + .29, st[2] - .02], R = (dz, k) => ring([M[0], M[1], M[2] + dz], [.052 * k, 0, 0], [0, .052 * k, 0], 2, close ? 18 : 7); G.loft('rim', C.steel, [R(-.004, 1), R(.014, .8), R(.022, .1)]); G.loft('rim', C.mirror, [R(-.0055, .02), R(-.005, .92)], false); });
  if (close) { const P = (x, v) => [x, st[1] + .165 + v * .35, st[2] - .045 + v]; G.decal('glow', 'rspeed', [[P(.045, -.04), P(-.045, -.04)], [P(.045, .04), P(-.045, .04)]]); }
}

function cycleFrame(G, L) {
  const { t, far, fine, close } = L, st = BIKE.bicycle.stem, R = BIKE.bicycle.rear, b = BIKE.bicycle.crank, seat = [0, .80, -.205], q = (r) => (far ? r * 1.25 : r);
  const low = [0, st[1] - .13, st[2] + .045], top = [0, st[1] - .02, st[2] + .008];
  G.tube('paint', '#ffffff', [low, b], q(.0175), t); G.tube('paint', '#ffffff', [top, [0, .745, -.19]], q(.0145), t); G.tube('paint', '#ffffff', [b, seat], q(.0155), t); G.tube('paint', '#ffffff', [[0, st[1] + .035, st[2] - .013], [0, st[1] - .16, st[2] + .057]], q(.02), t);
  mirror2((m) => { G.tube('paint', '#ffffff', [[m * .025, b[1], b[2] - .02], [m * .055, BIKE.bicycle.r, R]], q(.009), t); G.tube('paint', '#ffffff', [[m * .014, .755, -.195], [m * .055, BIKE.bicycle.r, R]], q(.008), t); });
  // sprung leather saddle on its post
  G.tube('rim', C.steel, [[0, .74, -.19], [0, .885, -.235]], .0125, t);
  hull(G, 'trim', C.tan, [[-.02, .925, .012, .010], [-.05, .925, .024, .018], [-.16, .925, .034, .022], [-.25, .93, .075, .026, 2.4], [-.31, .935, .088, .026, 2.4], [-.345, .932, .06, .016]], far ? 6 : fine ? 18 : 9);
  if (!far) mirror2((m) => G.tube('rim', C.steel, Array.from({ length: fine ? 30 : 8 }, (_, i, A) => { const f = i / (fine ? 29 : 7), a = f * TAU * (fine ? 4 : 1); return [m * .045 + Math.cos(a) * .014, .875 + f * .04, -.30 + Math.sin(a) * .014]; }), .0025, 3));
  // mudguards, chain guard, rack, stand, lamp and reflector
  const guard = (c, a0, a1, key) => { const m = far ? 5 : 14, r = BIKE.bicycle.r + .018, rows = Array.from({ length: m + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / m; return [-1, 0, 1].map((x) => [x * .027, c[1] + Math.cos(a) * (r - Math.abs(x) * .010), c[2] - Math.sin(a) * (r - Math.abs(x) * .010)]); }); G.grid(key, '#ffffff', rows.map((q) => q.slice().reverse())); G.grid('trim', C.black, rows.map((q) => q.map((p) => [p[0] * .95, p[1] - .003, p[2]]))); };
  guard([0, BIKE.bicycle.r, R], -.35, 1.95, 'paint');
  G.box('trim', C.black, -.045, b[1] + .055, (b[2] + R) / 2, .008, .05, .40, -.13);
  if (!far) {
    G.tube('trim', C.seal, [[-.04, b[1] + .095, b[2]], [-.036, BIKE.bicycle.r + .042, R]], .004, 3); G.tube('trim', C.seal, [[-.04, b[1] - .095, b[2]], [-.036, BIKE.bicycle.r - .042, R]], .004, 3);
    for (const x of [-.055, 0, .055]) G.tube('rim', C.steel, [[x, .735, -.30], [x, .735, -.68]], .005, 4); for (const z of [-.32, -.5, -.67]) G.tube('rim', C.steel, [[-.058, .735, z], [.058, .735, z]], .005, 4); mirror2((m) => G.tube('rim', C.steel, [[m * .055, .735, -.6], [m * .058, BIKE.bicycle.r, R]], .0045, 4));
    G.tube('rim', C.steel, [[.03, .27, -.12], [.15, .02, -.18]], .008, 5);
  }
  G.box('tail_l', C.tail, 0, .69, -.705, .05, .035, .02);
}
function cycleFork(G, L) {
  const { t, far, fine, close } = L, st = BIKE.bicycle.stem, ax = BIKE.bicycle.axle, g = BIKE.bicycle.grip, q = far ? 1.3 : 1;
  mirror2((m) => G.tube('paint', '#ffffff', [[m * .012, st[1] - .16, st[2] + .058], [m * .045, st[1] - .20, st[2] + .075], [m * .05, ax[1] + .15, ax[2] - .065], [m * .05, ax[1], ax[2]]], .0105 * q, t));
  G.tube('rim', C.steel, [[0, st[1] + .02, st[2] - .006], [0, st[1] + .14, st[2] - .05], [0, st[1] + .155, st[2] + .0]], .0125, t);
  const bar = [[g[0] + .055, g[1] - .012, g[2] - .055], [g[0] - .03, g[1] + .004, g[2] + .03], [.19, st[1] + .185, st[2] - .10], [.10, st[1] + .165, st[2] - .02], [0, st[1] + .155, st[2]]];
  G.tube('rim', C.steel, [...bar, ...bar.slice(0, 4).reverse().map(([x, y, z]) => [-x, y, z])], .0105 * q, t);
  mirror2((m) => { G.tube('trim', C.tan, [[m * (g[0] + .06), g[1] - .013, g[2] - .06], [m * (g[0] - .02), g[1] + .003, g[2] + .02]], .0165, t + 1); if (!far) G.tube('rim', C.steel, [[m * (g[0] - .05), g[1] - .01, g[2] + .055], [m * (g[0] + .02), g[1] - .035, g[2] + .02]], .004, 4); });
  if (!far) ball(G, 'rim', C.steel, [.13, st[1] + .195, st[2] - .05], [.024, .017, .024], close ? 12 : 6);      // bell
  // wire basket
  const bz = st[2] + .22, by = st[1] + .02, w = .165, d = .12, h = .19, taper = .84;
  if (far) { G.box('trim', C.tan, 0, by - .02, bz, w * 1.8, h * .85, d * 1.8); } else {
    const P = (x, y, z) => [x * w * (y ? 1 : taper), by - h / 2 + y * h, bz + z * d * (y ? 1 : taper)], N = close ? 9 : 5;
    for (const y of fine ? [0, .25, .5, .75, 1] : [0, .5, 1]) { const k = taper + (1 - taper) * y, c = [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1]].map(([a, b]) => [a * w * k, by - h / 2 + y * h, bz + b * d * k]); for (let i = 0; i < 4; i++) G.tube(y === 1 ? 'trim' : 'trim', C.tan, [c[i], c[i + 1]], y === 1 ? .007 : .004, 4); }
    for (let i = 0; i <= N; i++) { const x = i / N * 2 - 1; for (const s of [-1, 1]) G.tube('trim', C.tan, [P(x, 0, s), P(x, 1, s)], .0032, 3); G.tube('trim', C.tan, [P(x, 0, -1), P(x, 0, 1)], .0032, 3); if (i % 2) for (const s of [-1, 1]) G.tube('trim', C.tan, [P(s, 0, x), P(s, 1, x)], .0032, 3); }
  }
  { const z = st[2] + .10, y = st[1] - .16, n = close ? 16 : 6; if (!far) { G.loft('rim', C.steel, [[-.05, .012], [-.03, .034], [.012, .042]].map(([o, r]) => ring([0, y, z + o], [r, 0, 0], [0, r, 0], 2, n)), false); G.loft('head_l', C.head, [ring([0, y, z + .012], [.04, 0, 0], [0, .04, 0], 2, n), ring([0, y, z + .02], [.002, 0, 0], [0, .002, 0], 2, n)], false); } }
  { const m = far ? 4 : 12, r = BIKE.bicycle.r + .018, rows = Array.from({ length: m + 1 }, (_, k) => { const a = -.55 + 1.9 * k / m; return [-1, 0, 1].map((x) => [x * .027, ax[1] + Math.cos(a) * (r - Math.abs(x) * .010), ax[2] - Math.sin(a) * (r - Math.abs(x) * .010)]); }); G.grid('paint', '#ffffff', rows.map((p) => p.slice().reverse())); G.grid('trim', C.black, rows.map((p) => p.map((v) => [v[0] * .95, v[1] - .003, v[2]]))); }
}
// cranks and pedals about the bottom bracket, left pedal forward at rest
function cycleCrank(G, L, at = [0, 0, 0]) {
  const A = BIKE.bicycle.arm, P = (x, y, z) => [at[0] + x, at[1] + y, at[2] + z];
  if (!L.far) lathe(G, 'rim', '#8d9399', at, [[-.044, .03], [-.044, .092], [-.040, .092], [-.040, .03]], L.fine ? 32 : 12);
  mirror2((m) => { G.tube('rim', C.steel, [P(0, 0, 0), P(m * .06, 0, 0), P(m * .075, 0, m * A)], .009, L.t); if (!L.far) G.box('trim', C.black, at[0] + m * .125, at[1], at[2] + m * A, .085, .022, .07); });
}

// somebody in the saddle, for bikes in traffic: helmet, jacket, gloves, boots
// a limb or any soft tube: a smooth line through the points, its thickness changing along the way
function limb(G, key, color, pts, rad, n) {
  const P = [], R = [], mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f), cut = .22;
  pts.forEach((p, i) => { if (!i || i === pts.length - 1) { P.push(p); R.push(rad[i]); return; }      // joints are rounded off, not mitred
    const a = mix(p, pts[i - 1], cut), b = mix(p, pts[i + 1], cut); P.push(a, mix(mix(a, p, .5), mix(p, b, .5), .5), b); R.push(rad[i] * 1.04, rad[i] * 1.06, rad[i] * 1.04); });
  const rows = P.map((p, i) => { const q = P[Math.min(i + 1, P.length - 1)], o = P[Math.max(i - 1, 0)], d = q.map((v, k) => v - o[k]), l = Math.hypot(...d) || 1, D = d.map((v) => v / l), ref = Math.abs(D[0]) > .9 ? [0, 0, 1] : [1, 0, 0];
    const u = [D[1] * ref[2] - D[2] * ref[1], D[2] * ref[0] - D[0] * ref[2], D[0] * ref[1] - D[1] * ref[0]], k = Math.hypot(...u) || 1, U = u.map((v) => v / k), V = [D[1] * U[2] - D[2] * U[1], D[2] * U[0] - D[0] * U[2], D[0] * U[1] - D[1] * U[0]];
    return ring(p, U.map((v) => v * R[i]), V.map((v) => v * R[i]), 2.2, n); });
  G.loft(key, color, rows);
}
// somebody on it: jacket, trousers, shoes, gloves and a helmet with its visor
function dummy(G, id, L) {
  const S = BIKE[id], n = L.far ? 5 : L.fine ? 20 : L.close ? 12 : 8, J = '#33495c', T = '#262930', SKIN = '#8d5f42', SHELL = id === 'moto' ? '#14161a' : id === 'scooter' ? '#7c1d18' : '#2d5a86', SHOE = '#1b1917', hip = [0, S.hip[1] - .02, S.hip[2]], sh = [0, hip[1] + .47, hip[2] + .20 + S.lean * .22];
  G.loft('trim', J, [[-.02, .125, .09], [.08, .158, .112], [.22, .14, .098], [.42, .145, .105], [.64, .18, .122], [.82, .197, .12], [.95, .19, .098], [1.04, .13, .08], [1.1, .062, .062]].map(([f, a, b]) => ring([0, hip[1] + (sh[1] - hip[1]) * f, hip[2] + (sh[2] - hip[2]) * f], [a, 0, 0], [0, b * .38, -b], 2.5, n + 4)));
  if (!L.far) G.box('trim', '#1a1a1c', 0, hip[1] + .045, hip[2] + .008, .29, .04, .2);      // belt
  const hd = [0, sh[1] + .215, sh[2] + .065];
  limb(G, 'trim', SKIN, [[0, sh[1] + .04, sh[2] + .012], [0, hd[1] - .07, hd[2] - .012]], [.05, .052], n);
  { const shell = [[-.118, .075, .09, -.012], [-.085, .112, .13, -.006], [-.03, .13, .15, 0], [.03, .132, .152, -.004], [.085, .115, .135, -.012], [.125, .08, .098, -.018], [.15, .03, .04, -.02]];
    G.loft('livery', SHELL, shell.map(([y, a, b, o]) => ring([hd[0], hd[1] + y, hd[2] + o], [a, 0, 0], [0, 0, -b], 2.15, n + 6)));
    // the visor stands just proud of the shell, round the front from temple to temple
    const rows = [-.05, -.012, .028, .062].map((y) => { let i = 0; while (i < shell.length - 2 && y > shell[i + 1][0]) i++; const A = shell[i], B = shell[i + 1], f = (y - A[0]) / (B[0] - A[0]), a = A[1] + (B[1] - A[1]) * f + .005, b = A[2] + (B[2] - A[2]) * f + .006, o = A[3] + (B[3] - A[3]) * f;
      return Array.from({ length: 11 }, (_, k) => { const u = (k / 10 - .5) * 2.3, c = Math.cos(u), q = Math.sin(u); return [hd[0] + Math.sign(q) * Math.abs(q) ** (2 / 2.15) * a, hd[1] + y, hd[2] + o + Math.abs(c) ** (2 / 2.15) * b]; }).reverse(); });
    G.grid('livery', '#06090d', rows);      // dark and glossy: a clear one showed a bare egg behind it
    for (const m of [-1, 1]) G.tube('trim', '#d8d4ca', shell.slice(1, -1).map(([y, a, , o]) => [hd[0] + m * (a * .45), hd[1] + y + .008, hd[2] + o - shell.find((q) => q[0] === y)[2] * .89]), .007, 4);
    if (!L.far) { for (const r of [rows[0], rows[rows.length - 1]]) G.tube('trim', '#14151a', r, .0055, 4); G.box('trim', '#14151a', hd[0], hd[1] - .088, hd[2] + .122, .07, .018, .02); mirror2((m) => G.loft('rim', '#6d7278', [ring([hd[0] + m * .128, hd[1] + .01, hd[2] + .045], [0, .018, 0], [0, 0, .018 * m], 2, 10), ring([hd[0] + m * .137, hd[1] + .01, hd[2] + .045], [0, .012, 0], [0, 0, .012 * m], 2, 10)])); }
  }
  mirror2((m) => { const g = [m * S.grip[0], S.grip[1] + .025, S.grip[2] - .035], a = [m * .165, sh[1] - .035, sh[2] - .01], e = [m * (S.grip[0] + .015), (a[1] + g[1]) / 2 - .085, (a[2] + g[2]) / 2 - .06];
    limb(G, 'trim', J, [a, e, [g[0], g[1] + .004, g[2] - .055]], [.062, .046, .033], n);
    limb(G, 'trim', '#17181a', [[g[0], g[1] + .004, g[2] - .06], [g[0] + m * .008, g[1] + .008, g[2] - .005], [g[0] + m * .012, g[1] - .024, g[2] + .036]], [.034, .04, .022], n);
    const f = [m * S.peg[0], S.peg[1], S.peg[2] + (S.crank ? m * .1 : 0)], h = [m * .085, hip[1] + .005, hip[2] + .01], k = [m * (S.peg[0] + .005), (h[1] + f[1]) / 2 + .10, (h[2] + f[2]) / 2 + .31];
    limb(G, 'trim', T, [h, k, [f[0], f[1] + .055, f[2] + .005]], [.086, .063, .046], n);
    G.loft('trim', SHOE, [[-.075, .03, .035, 0], [-.045, .05, .055, .005], [.04, .052, .045, -.008], [.13, .05, .033, -.018], [.175, .025, .018, -.028]].map(([z, w, hh, y]) => ring([f[0], f[1] - .002 + y, f[2] + z], [w, 0, 0], [0, hh, 0], 2.8, n))); });
}

const M4 = new THREE.Matrix4(), moved = (geo, x, y, z, tag) => { const o = {}; for (const k in geo) o[k + tag] = geo[k].applyMatrix4(M4.makeTranslation(x, y, z)); return o; };
export const buildBike = (id) => (l = 'near') => {
  const S = BIKE[id], who = l.endsWith('+'), lv = Object.assign(level(who ? l.slice(0, -1) : l), { who }), one = (f, ...a) => { const G = bag(false, lv.close); f(G, ...a); return G.finish(); }, [frame, fork, wheel] = id === 'moto' ? [motoFrame, motoFork, motoWheel] : id === 'scooter' ? [scootFrame, scootFork, scootWheel] : [cycleFrame, cycleFork, cycleWheel];
  if (l === 'player') return { geo: one(frame, lv), fork: moved(one(fork, lv), -S.stem[0], -S.stem[1], -S.stem[2], ''), wheel: [one(wheel, [0, 0, 0], false, lv), one(wheel, [0, 0, 0], true, lv)], crank: S.crank ? one(cycleCrank, lv) : null };
  if (l === 'player+') { const o = buildBike(id)('player'), G = bag(false, true); dummy(G, id, { ...lv, far: false }); o.geo = { ...o.geo, ...Object.fromEntries(Object.entries(G.finish()).map(([k, g]) => [k + '_rider', g])) }; return o; }
  const G = bag(false, true); frame(G, lv); fork(G, lv); wheel(G, S.axle, false, lv); wheel(G, [0, S.r, S.rear], true, lv); if (S.crank) cycleCrank(G, lv, S.crank); if (who) dummy(G, id, lv); return { geo: G.finish() };
};

/** the bike you ride, taken apart: frame, a fork that steers about its own axis, wheels and cranks that turn */
export function bikeKit(id, mats) {
  const S = BIKE[id], built = buildBike(id)('player'), lamps = [], into = (geo, group) => { for (const key in geo) { const kind = key.split('_')[0], m = new THREE.Mesh(geo[key], mats[kind]); m.receiveShadow = true; m.renderOrder = kind === 'glass' ? 5 : kind === 'decal' || kind === 'glow' ? 4 : 0; group.add(m); if (kind === 'head' || kind === 'tail') lamps.push({ mesh: m, mat: mats[kind], front: kind === 'head', side: 1 }); } return group; };
  const body = into(built.geo, new THREE.Group()), fork = into(built.fork, new THREE.Group()), front = into(built.wheel[0], new THREE.Group()), back = into(built.wheel[1], new THREE.Group()), crank = built.crank ? into(built.crank, new THREE.Group()) : null;
  fork.position.fromArray(S.stem); front.position.set(S.axle[0] - S.stem[0], S.axle[1] - S.stem[1], S.axle[2] - S.stem[2]); fork.add(front); back.position.set(0, S.r, S.rear);
  const cast = new THREE.Mesh(streetGeometry(Object.entries(buildBike(id)(PHONE ? 'far' : 'near').geo)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); cast.castShadow = true;
  if (crank) crank.position.fromArray(S.crank);
  const axis = new THREE.Vector3(S.stem[0] - S.axle[0], S.stem[1] - S.axle[1], S.stem[2] - S.axle[2]).normalize();
  return { bike: S, id, body, fork, front, back, crank, axis, extra: [fork, back, cast, ...(crank ? [crank] : [])], wheels: [], lamps, eye: S.eye, length: S.len, width: S.wid, blob: [.3, S.len / 4.9], axle: { x: .02, back: S.rear, pipe: -.7, pipeY: .5 }, turn: () => {} };
}

/** How the bike stands: leaning into the bend, up on the back wheel, or lying on its side. Written into `sprung`, whose order is ZXY so it leans about the line between the tyres. */
const G9 = 9.81, ease = (a, b, k) => a + (b - a) * k;
export function createStance() {
  const s = { lean: 0, lift: 0, down: 0, side: 1, crank: 0, turn: 0, stand: 1 };
  return { ...s, reset(down = 0, side = 1) { Object.assign(this, { lean: down * side * 1.38, lift: 0, down, side, turn: 0 }); },
    update(dt, st, c, kit, ridden) {
      const v = Math.abs(st.speed), S = kit.bike, moto = kit.id === 'moto', slow = v < 1.2 ? 1 - v / 1.2 : 0; this.stand = slow;
      const want = this.down ? this.side * 1.38 : ridden ? THREE.MathUtils.clamp(-Math.atan(st.lateralG * 1.08), -.92, .92) - slow * .075 : -.2;      // on its stand it leans to the left
      this.lean = ease(this.lean, want, 1 - Math.exp(-dt * (this.down ? 7 : ridden ? 9 : 6)));
      // hard on the throttle the front wheel comes up; it stays up while you hold the boost, and drops when you ease off or brake
      const pull = !ridden || this.down || c.throttle < .85 || v < 1.5 || c.handbrake ? 0 : moto ? (c.boost ? .72 : THREE.MathUtils.clamp((st.longG - .42) * 1.15, 0, .5) * THREE.MathUtils.clamp((30 - v) / 8, 0, 1)) : c.sprint && v < 5 ? .12 : 0;
      const dive = ridden && st.longG < -.75 && v > 3 ? -(moto ? .05 : .03) : 0; this.lift = ease(this.lift, pull * (1 - Math.min(1, Math.abs(this.lean) * 1.6)) + dive, 1 - Math.exp(-dt * (pull > this.lift ? 3.4 : 6)));
      this.turn = ease(this.turn, st.steer * (v > 6 ? .55 : 1), 1 - Math.exp(-dt * 12)); if (ridden && c.throttle > .05 && !this.down) this.crank += Math.min(9, 1.5 + st.speed * .95) * dt;
    },
    apply(sprung, kit, st) {
      const S = kit.bike, a = -this.lift, w = st.wheels, z = a <= 0 ? S.rear : S.front, sag = this.down ? 0 : ((w[0].drop + w[1].drop + w[2].drop + w[3].drop) || 0) / 4, tip = Math.sin(Math.abs(this.lean));
      sprung.rotation.set(a + (this.down ? 0 : st.pitch * .5), 0, this.lean); const y = z * Math.sin(a) + sag + (tip > .9 ? (tip - .9) * 1.6 : 0), sz = z - z * Math.cos(a), sl = Math.sin(this.lean), cl = Math.cos(this.lean); sprung.position.set(-sl * y, cl * y, sz);
      kit.fork.quaternion.setFromAxisAngle(kit.axis, this.down ? .5 * this.side : this.turn); kit.front.rotation.x = w[0].spin; kit.back.rotation.x = w[2].spin; if (kit.crank) kit.crank.rotation.x = this.crank;
    } };
}

/** The player in the saddle: hips on the seat, hands on the grips, feet on the pegs or following the pedals, one foot down when stopped. */
// craft you sit astride, in the same terms as a bike. splay: how far the knees go out, rad
const SADDLES = { quad: { hip: [0, 1.23, -.08], grip: [.32, 1.14, .33], peg: [.50, .64, .10], lean: .42, splay: 1.15 }, jetski: { hip: [0, 1.12, -.42], grip: [.345, 1.15, .13], peg: [.42, .74, -.04], lean: .45, splay: .95 },
  speedboat: { x: .5, hip: [.5, .97, -1.0], grip: [.16, 1.15, -.17], peg: [.15, .62, -.22], lean: .06, splay: .12 } };      // x: the seat's place beside the middle line
export function createRider(player) {
  const A = new Float32Array(12), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), J = player.joints, spot = player.state; let car = null, before = null;
  function gap(joint) { W.setFromMatrixPosition(J[joint].matrixWorld); return V.sub(W).applyQuaternion(Q); }      // from that joint to V, in the body's own frame
  function pose(dt, T) {
    const kit = car.kit, S = kit.bike, p = car.stance; Q.copy(T.begin()).invert(); const moto = kit.id === 'moto', low = p.stand * p.stand;
    T.bend('Spine', 1, 0, 0, S.lean * .5 + p.lift * .15); T.bend('Spine1', 1, 0, 0, S.lean * .5); T.bend('Neck', 1, 0, 0, -S.lean * .35); T.bend('Head', 1, 0, 0, -S.lean * .4 + p.lift * .4); T.bend('Head', 0, 0, 1, -p.lean * .55);
    V.fromArray(S.hip); V.x -= p.lean * .05; car.sprung.localToWorld(V); gap('Bip01'); T.drop(V.x, V.y, V.z);
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1; V.set((S.x || 0) + m * S.peg[0], S.peg[1], S.peg[2]);
      if (kit.crank) { const a = p.crank + (i ? Math.PI : 0); V.set(m * (S.peg[0] + .005), S.crank[1] - Math.sin(a) * S.arm + .105, S.crank[2] + Math.cos(a) * S.arm - .07); }
      car.sprung.localToWorld(V); if (!i && low > 0) { W.set(.30, .085, S.hip[2] + .16); car.object3D.localToWorld(W); V.lerp(W, low); }      // the left foot holds the bike up
      gap(`Bip01_${i ? 'R' : 'L'}_Thigh`); T.leg(i, V.x, V.y, V.z, i || !low ? .12 : 0, 1); if (S.splay) { const l = V.length(); T.bend((i ? 'R' : 'L') + '_Thigh', V.x / l, V.y / l, V.z / l, -m * S.splay); }      // a wide machine: the knees swing out round it, the feet stay where they are
      V.set((S.x || 0) + m * S.grip[0], S.grip[1] + .038, S.grip[2] - .062).sub(kit.fork.position); kit.fork.localToWorld(V); gap(`Bip01_${i ? 'R' : 'L'}_UpperArm`);
      A[0] = V.x; A[1] = V.y; A[2] = V.z; A[3] = m * .9; A[4] = -.7; A[5] = -.25; A[6] = -m * .12; A[7] = -.42; A[8] = .9; A[9] = -m * .95; A[10] = 0; A[11] = .1; T.arm(i, A);
    }
  }
  return { saddles: SADDLES, get on() { return !!car; },
    mount(c) { if (car === c) return; if (car) this.dismount(); car = c; player.poser = pose; player.grip([1, 1]); c.rider = player.object3D; },
    /** every frame, for whoever is flying or sailing c (null: nobody). seen: from outside */
    craft(c, dt, seen) {
      const S = c && SADDLES[c.type]; if (!S) { if (car?.flown) this.dismount(); return; }
      if (car?.flown !== c) this.mount({ flown: c, object3D: c.object3D, sprung: c.object3D, state: c.state, stance: { stand: 0, lean: 0, lift: 0, crank: 0 }, kit: { id: c.type, bike: S, fork: { position: new THREE.Vector3(), localToWorld: (v) => c.object3D.localToWorld(v) } } });
      player.setVisible(seen); this.update(dt);
    },
    dismount() { if (!car) return; car.rider = null; car = null; if (player.poser === pose) player.poser = null; player.grip(null); player.object3D.rotation.set(0, spot.h, 0); },
    update(dt) {
      if (player.poser !== pose) player.poser = pose;      // a suit or hero that finishes coming off clears it: then you would stand on the saddle
      const S = car.kit.bike; car.object3D.updateMatrixWorld(true); V.fromArray(S.hip); car.sprung.localToWorld(V); spot.x = V.x; spot.z = V.z; spot.y = V.y - 1; spot.h = car.state.h; spot.speed = 0;
      const f = car.flown ? E.setFromQuaternion(car.sprung.quaternion, 'YXZ') : car.sprung.rotation; player.float(dt, f.x, f.z); } };
}
