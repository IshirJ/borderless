// The machines no body table can describe: a chopped hot rod, a single-seat racer, a three-wheeled bubble, a kart and the tank.
// Car space as everywhere: +Z forward, +X the driver's left, y = 0 the road. Built from the mesh bag in fleet.js, in the same levels (player, near, mid, far, caster).
import { bag, ring } from './fleet.js';

const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, TAU = Math.PI * 2;
const C = { dark: '#101215', seal: '#08090b', tyre: '#262524', white: '#e8e6e0', steel: '#7b8188', chrome: '#c3c8ce', head: '#e8eef4', tail: '#8c0f08', glass: '#0a1013', carbon: '#17191c', gold: '#e2a52c', orange: '#f07a1c' };
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), both = (f) => { f(1); f(-1); };

// wheels r: front, rb: back (radius), w, wb (width), x, xb (half track), f, b (axles), rim [spokes, colour, share of the tyre], white: whitewalls
export const ODD = {
  rod: { name: 'Copperhead', cls: 'hot rod', value: 68000, seats: 2, size: [1.96, 1.36, 4.1], mass: 1080, wheels: { r: .32, rb: .43, w: .17, wb: .38, x: .76, xb: .79, f: 1.42, b: -1.28 }, rim: [5, '#c3c8ce', .6], eye: [.27, 1.12, -.56], steerAt: [.27, .80, -.28], pipe: .72 },
  formula: { name: 'Monsoon', cls: 'single-seat racer', value: 310000, seats: 1, size: [1.98, 1.06, 5.0], mass: 760, wheels: { r: .345, rb: .355, w: .32, wb: .42, x: .81, xb: .77, f: 1.62, b: -1.52 }, rim: [9, '#23262a', .62], eye: [0, .86, -.12], steerAt: [0, .67, .07], pipe: .4, open: true, helm: .13, helmet: '#e2a52c' },
  squall: { name: 'Squall', cls: 'vintage single-seater', value: 142000, seats: 1, size: [1.72, 1.12, 4.0], mass: 610, wheels: { r: .325, rb: .345, w: .19, wb: .26, x: .73, xb: .71, f: 1.40, b: -1.22 }, rim: [16, '#c3c8ce', .68], eye: [0, .93, -.2], steerAt: [0, .70, .02], pipe: .4, open: true, helm: .15, helmet: '#e8e6e0' },
  kart: { name: 'Skipjack', cls: 'go-kart', value: 3800, seats: 1, size: [1.34, .98, 1.86], mass: 172, wheels: { r: .13, rb: .14, w: .13, wb: .21, x: .56, xb: .555, f: .54, b: -.51 }, rim: [0, '#c9a44a', .5], eye: [0, .84, -.36], steerAt: [0, .51, -.2], pipe: .3, open: true, helm: .15, helmet: '#c22418' },
  bubble: { name: 'Guppy', cls: 'three-wheeler', value: 12500, seats: 2, size: [1.5, 1.42, 2.9], mass: 420, wheels: { r: .25, rb: .25, w: .14, wb: .16, x: .61, xb: 0, f: .78, b: -.98 }, rim: [0, '#d3d7da', .58], eye: [.23, 1.10, -.2], steerAt: [.23, .80, .08], pipe: .4, helm: .17, white: true },
  tank: { name: 'Bulwark', cls: 'tank', value: 950000, seats: 1, size: [3.3, 2.5, 6.6], mass: 38000, wheels: { r: .36, w: .5, x: 1.33, f: 2.05, b: -2.05 }, eye: [0, 2.62, -.1], pipe: .9, tracks: true, turretAt: [0, 1.52, -.15], muzzle: [0, .36, 4.35] },
};
const quality = (l) => (l === 'player' ? { n: PHONE ? 14 : 28, t: PHONE ? 6 : 10, near: true, player: true } : l === 'near' ? { n: 16, t: 7, near: true } : l === 'mid' ? { n: 10, t: 5 } : { n: 7, t: 3, far: true });
const lathe = (G, key, color, c, pts, seg, s = 1) => G.grid(key, color, pts.map(([x, r]) => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * TAU; return [c[0] + x * s, c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r * s]; })));
// rings along z: [z, y, half width, half height, squareness]; pushed in from the back to the front
const hull = (G, key, color, list, n, caps = true) => G.loft(key, color, [...list].sort((a, b) => a[0] - b[0]).map(([z, y, w, h, q = 2.6]) => ring([0, y, z], [w, 0, 0], [0, h, 0], q, n)), caps);
// a hull with its top open between z0 and z1 above the height `cut`, closed towards the cabin at both ends and lined inside
const shaped = (list, z) => { const L = [...list].sort((a, b) => a[0] - b[0]); let i = 1; while (i < L.length - 1 && z > L[i][0]) i++; const a = L[i - 1], b = L[i], f = (z - a[0]) / (b[0] - a[0]); return [z, ...[1, 2, 3, 4].map((k) => (a[k] ?? 2.6) + ((b[k] ?? 2.6) - (a[k] ?? 2.6)) * f)]; };
function openHull(G, key, color, list, n, z0, z1, cut, lining) {
  const A = shaped(list, z0), B = shaped(list, z1), mid = [A, ...[...list].filter((q) => q[0] > z0 + .02 && q[0] < z1 - .02).sort((a, b) => a[0] - b[0]), B]; hull(G, key, color, [...list.filter((q) => q[0] < z0 - .02), A], n); hull(G, key, color, [...list.filter((q) => q[0] > z1 + .02), B], n);
  const rows = (k) => mid.map(([z, y, w, h, q = 2.6]) => { const t = Math.asin(Math.min(1, Math.max(0, (cut - y) / h)) ** (q / 2)); return Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - t + (Math.PI + 2 * t) * i / n, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** (2 / q) * w * k, y + Math.sign(s) * Math.abs(s) ** (2 / q) * h * (s < 0 ? k : 1), z]; }); });
  G.grid(key, color, rows(1)); if (lining) G.grid('trim', lining, rows(.965).reverse());
}
const plate = (G, key, color, pts, h) => { const up = pts.map(([x, y, z]) => [x, y + h, z]), m = pts.length; for (let i = 1; i < m - 1; i++) { G.patch(key, color, up[0], up[i], up[i + 1], up[i + 1]); G.patch(key, color, pts[0], pts[i + 1], pts[i], pts[i]); } for (let i = 0; i < m; i++) { const j = (i + 1) % m; G.patch(key, color, pts[i], pts[j], up[j], up[i]); } };      // pts anticlockwise from above
const foil = (G, key, color, y, z, w, c, n, tilt = .12) => G.loft(key, color, steps(-w, w, 4).map((x) => ring([x, y, z], [0, .014, 0], [0, c / 2 * Math.sin(tilt), c / 2 * Math.cos(tilt)], 2.4, n)));

function wheel(G, O, c, s, back, Q) {
  const W = O.wheels, r = back ? W.rb : W.r, hw = (back ? W.wb : W.w) / 2, [spokes, color, share] = O.rim, ri = r * share, seg = Q.far ? 8 : Q.n + 4, L = (key, col, pts) => lathe(G, key, col, c, pts, seg, s);
  if (Q.far) { L('trim', C.tyre, [[-hw, .03], [-hw, r], [hw, r], [hw, ri]]); L('rim', color, [[hw, ri], [hw - .02, .02]]); return; }
  L(Q.player ? 'tyre' : 'trim', C.tyre, [[-hw, .03], [-hw, r - .04], [-hw * .86, r - .006], [-hw * .4, r], [hw * .4, r], [hw * .86, r - .006], [hw, r - .04], [hw - .006, ri + .01]]);
  if (O.white) L('trim', '#efece2', [[hw + .002, r - .045], [hw + .002, ri + .015]]);
  else if (O === ODD.formula) L('trim', C.gold, [[hw + .002, r - .05], [hw + .002, r - .068]]);
  L('rim', C.chrome, [[hw - .006, ri + .01], [hw + .006, ri], [hw - .03, ri - .02]]);
  if (!spokes) { L('rim', color, [[hw - .03, ri - .02], [hw - .01, ri * .7], [hw + .02, ri * .3], [hw + .024, .003]]); return; }
  L('trim', C.dark, [[hw - .03, ri - .02], [hw - .1, ri - .04], [hw - .1, .004]]); L('rim', C.steel, [[hw - .092, ri * .82], [hw - .092, ri * .4]]);
  for (let k = 0; k < spokes; k++) { const a = k / spokes * TAU, w = spokes > 6 ? .14 : .26, P = (q, o, dx) => [c[0] + (hw - .02 + dx) * s, c[1] + Math.cos(a + o) * q, c[2] + Math.sin(a + o) * q * s]; G.patch('rim', color, P(ri * .15, -w * 1.8, .01), P(ri - .01, -w * .7, -.006), P(ri - .01, w * .7, -.006), P(ri * .15, w * 1.8, .01)); }
  L('rim', C.chrome, [[hw - .015, ri * .26], [hw + .02, ri * .2], [hw + .026, .003]]);
}
function dials(G, x, y, z, r) { for (const [cell, d] of [['rspeed', 1], ['rtach', -1]]) { const cx = x + d * r * 1.15; G.decal('glow', cell, [[-1, -1], [-1, 1]].map(([, v]) => [[cx + r, y + v * r, z], [cx - r, y + v * r, z]])); G.tube('rim', C.chrome, ring([cx, y, z - .004], [r, 0, 0], [0, r, 0], 2, PHONE ? 14 : 28), .005, 5); } }
function helm(R, grip, color, Q) { const G = bag(), at = .2; G.tube('trim', grip, Array.from({ length: Q.n + 9 }, (_, i) => { const a = i / (Q.n + 8) * TAU; return [Math.cos(a) * R, Math.sin(a) * R, at]; }), .013, Q.t); for (const a of [0, Math.PI, -Math.PI / 2]) G.tube('rim', color, [[Math.cos(a) * .02, Math.sin(a) * .02, at + .01], [Math.cos(a) * R, Math.sin(a) * R, at]], .009, 5); G.loft('rim', color, [ring([0, 0, at - .02], [.035, 0, 0], [0, .035, 0], 2, 16), ring([0, 0, at + .03], [.03, 0, 0], [0, .03, 0], 2, 16)]); G.tube('trim', C.dark, [[0, 0, at + .02], [0, 0, at + .12]], .03, 8); return G.finish(); }
const seat = (G, x, y, z, w, color, trim, n) => { const pad = (yy, zz, a, b) => ring([x, yy, zz], [a, 0, 0], [0, 0, -b], 4, n); G.loft('trim', color, [pad(y, z + .2, w * .48, .24), pad(y + .1, z + .2, w * .5, .26), pad(y + .14, z + .2, w * .42, .2)]); G.loft('trim', color, [pad(y + .06, z - .02, w * .47, .08), pad(y + .34, z - .1, w * .5, .08), pad(y + .56, z - .17, w * .4, .05)]); both((s) => G.tube('trim', trim, [[x + s * w * .44, y + .14, z + .02], [x + s * w * .46, y + .34, z - .06], [x + s * w * .36, y + .54, z - .14]], .022, 6)); };
// the helmet for the car you wear one in: about its own middle, put on the driver's head by driver.js
function helmet(color) { const G = bag(false, true), n = 16; G.loft('livery', color, [-.98, -.7, -.25, .25, .7, .98].map((t) => { const k = Math.sqrt(1 - t * t); return ring([0, 0, t * .16], [.132 * k, 0, 0], [0, .15 * k, 0], 2, n); })); G.grid('glass', C.glass, [-.4, .1, .5].map((v) => [1.1, .55, 0, -.55, -1.1].map((u) => [Math.sin(u) * Math.cos(v) * .138, .01 + Math.sin(v) * .135, Math.cos(u) * Math.cos(v) * .167])).reverse()); return G.finish(); }

/* ---------------------------------------------------------------- the hot rod: engine in the open, roof cut down to a slot, fat rear tyres */
function rod(G, Q, O) {
  const { n, t, near, far } = Q, W = O.wheels;
  both((s) => G.tube('trim', C.dark, [[s * .24, .36, 1.62], [s * .3, .36, .3], [s * .34, .36, -.7], [s * .3, .52, -1.3], [s * .26, .52, -1.85]], .045, t));
  // grille shell and the thin hood that joins it to the cowl
  hull(G, 'paint', '#ffffff', [[1.44, .70, .235, .32, 3.4], [1.52, .70, .25, .335, 3.2], [1.585, .69, .225, .31, 3]], n); hull(G, 'trim', C.seal, [[1.586, .67, .19, .265, 3], [1.592, .67, .185, .26, 3]], n);
  if (!far) { for (const x of steps(-.15, .15, near ? 8 : 4)) G.box('rim', C.chrome, x, .67, 1.6, .012, .5 - Math.abs(x) * .6, .02); G.tube('rim', C.chrome, ring([0, .69, 1.585], [.228, 0, 0], [0, .313, 0], 3, n), .014, 5); }
  { const top = (z, k) => { const f = (1.46 - z) / 1.16, w = .235 + .2 * f; return steps(-1, 1, far ? 2 : 6).map((u) => [-u * w * k, .985 + .06 * f - .06 * Math.abs(u) ** 2.4, z]); }; G.grid('paint', '#ffffff', [top(1.28, 1), top(1.5, 1)]); G.grid('paint', '#ffffff', [top(.28, 1), top(.44, 1)]); }
  // the engine: block, heads, blower with its scoop, eight pipes sweeping into two
  G.box('rim', C.steel, 0, .60, .86, .34, .34, .74); if (!far) both((s) => { G.box('rim', C.chrome, s * .19, .80, .86, .17, .1, .72); G.box('trim', '#a8321f', s * .2, .855, .86, .13, .03, .66); for (const k of [0, 1, 2, 3]) { const z = .58 + k * .185; G.tube('rim', C.chrome, [[s * .26, .72, z], [s * .4, .68, z - .02], [s * .47, .5, z - .12], [s * .5, .40, z - .28]], .028, t); if (near) G.tube('trim', '#e2a52c', [[s * .2, .88, z], [s * .12, .96, z - .05], [0, .94, .46]], .008, 4); } });
  G.tube('rim', C.chrome, [[.52, .40, .72], [.54, .38, .2], [.56, .36, -.62], [.62, .36, -.86]], far ? .05 : .056, t + 2); G.tube('rim', C.chrome, [[-.52, .40, .72], [-.54, .38, .2], [-.56, .36, -.62], [-.62, .36, -.86]], far ? .05 : .056, t + 2);
  G.box('rim', '#a9aeb5', 0, .98, .86, .26, .17, .46); if (!far) for (const z of steps(.68, 1.04, 5)) G.box('trim', C.dark, 0, .985, z, .27, .15, .018); hull(G, 'rim', C.chrome, [[.66, 1.16, .16, .055, 4], [.86, 1.17, .17, .075, 4], [1.0, 1.18, .175, .085, 4]], n); hull(G, 'trim', '#a8321f', [[1.002, 1.18, .155, .066, 4], [1.006, 1.18, .15, .06, 4]], n);
  if (near) { lathe(G, 'rim', C.chrome, [0, .60, 1.27], [[-.01, .05], [.01, .05]], 12); G.tube('trim', C.seal, ring([0, .8, 1.25], [.1, 0, 0], [0, .2, 0], 2.4, 20), .012, 4); }
  // body tub: cowl, doors, and a tail that falls like a drop
  const tub = [[.34, .70, .45, .33, 4], [.22, .70, .5, .345, 4.4], [-.4, .70, .58, .35, 4.6], [-.95, .71, .585, .35, 4], [-1.35, .74, .5, .31, 3.2], [-1.68, .74, .38, .235, 2.8], [-1.92, .72, .2, .13, 2.4], [-1.96, .72, .1, .06, 2.2]]; if (Q.player) openHull(G, 'paint', '#ffffff', tub, n + 8, -1.12, .2, 1.0, '#7a2a18'); else hull(G, 'paint', '#ffffff', tub, n + 8);
  // chopped cabin: pillars and roof in one skin, slots for windows
  const roofY = 1.33, belt = 1.02, zz = [.2, -.02, -.22, -.62, -.95, -1.12, -1.38], top = [belt + .02, 1.2, roofY - .01, roofY, roofY - .015, 1.26, belt + .02], half = [.46, .465, .47, .475, .47, .455, .4], ro = [.44, .42, .41, .415, .41, .4, .38];
  const rows = zz.map((z, i) => { const h = top[i] - belt, w = half[i], r = ro[i], c = Math.min(.09, h * .5); return [[w + .06, belt - .03, z], [w + .03, belt + Math.min(.03, h * .2), z], [r + .035, top[i] - c - .01, z], [r, top[i] - c * .3, z], [r - .09, top[i], z], [0, top[i] + .018, z]].concat([[r - .09, top[i], z], [r, top[i] - c * .3, z], [r + .035, top[i] - c - .01, z], [w + .03, belt + Math.min(.03, h * .2), z], [w + .06, belt - .03, z]].map(([x, y, q]) => [-x, y, q])); });
  const cell = (j, k) => { const h = k < 5 ? k : 9 - k; if (h === 1 && j > 0 && j < 5 && j !== 3) return 'glass'; if (h === 4 && (j === 0 || j === 1 || j === 5)) return 'glass'; return 'paint'; };
  for (let j = 0; j < zz.length - 1; j++) for (let k = 0; k < 10; k++) { const key = cell(j, k); G.grid(key === 'glass' ? key : 'trim', key === 'glass' ? C.glass : '#e6dcc4', [[rows[j + 1][k], rows[j + 1][k + 1]], [rows[j][k], rows[j][k + 1]]]); }
  if (Q.player) for (let j = 0; j < zz.length - 1; j++) for (let k = 0; k < 10; k++) if (cell(j, k) !== 'glass') { const inn = (p) => [p[0] * .985, p[1] - .012, p[2]]; G.grid('trim', '#3a1a12', [[rows[j][k], rows[j][k + 1]].map(inn), [rows[j + 1][k], rows[j + 1][k + 1]].map(inn)]); }
  // flames from the cowl along the doors
  if (!far) both((s) => { const flank = (z, y) => { let i = 1; while (i < tub.length - 1 && z < tub[i][0]) i++; const a = tub[i - 1], b = tub[i], f = (a[0] - z) / (a[0] - b[0]), w = a[2] + (b[2] - a[2]) * f, h = a[3] + (b[3] - a[3]) * f, cy = a[1] + (b[1] - a[1]) * f, q = a[4]; return [s * (w * (1 - Math.min(.98, Math.abs((y - cy) / h)) ** q) ** (1 / q) + .006), y, z]; };
    for (const [y, L, h, lift] of [[.92, 1.05, .1, 0], [.8, .72, .11, .015], [.68, 1.2, .12, -.02], [.55, .6, .09, .01]]) for (const [col, k] of [[C.orange, 1], [C.gold, .55]]) { const N = near ? 9 : 4, q = steps(0, 1, N).map((u) => { const z = .33 - u * L * (k < 1 ? .8 : 1), w = h * k * (1 - u) ** .8 * .5, c = y + Math.sin(u * 3.6) * .035 + lift * u; const P = (v) => { const p = flank(z, v); p[0] += s * (k < 1 ? .004 : 0); return p; }; return [P(c - w), P(c + w + .001)]; }); G.grid('trim', col, s > 0 ? q.reverse() : q); } });
  // axles, lamps, plate
  if (!far) { G.tube('rim', C.chrome, [[-W.x, W.r, W.f], [-.4, .3, W.f + .03], [.4, .3, W.f + .03], [W.x, W.r, W.f]], .028, t); both((s) => G.tube('rim', C.chrome, [[s * .3, .4, .4], [s * .56, .32, W.f]], .018, t)); lathe(G, 'rim', C.steel, [0, W.rb, W.b], [[-.72, .001], [-.72, .05], [-.14, .06], [-.1, .13], [.1, .13], [.14, .06], [.72, .05], [.72, .001]], near ? 14 : 7); }
  both((s) => { const at = (z, k) => ring([s * .4, .82, z], [.095 * k, 0, 0], [0, .095 * k, 0], 2, n); G.loft('rim', C.chrome, [at(1.3, .1), at(1.36, .75), at(1.46, 1)], false); G.loft(s > 0 ? 'head_l' : 'head_r', C.head, [at(1.45, .94), at(1.475, .5), at(1.48, .02)], false); if (!far) G.tube('rim', C.chrome, [[s * .24, .62, 1.42], [s * .4, .74, 1.4]], .016, t); const b = (z, k) => ring([s * .3, .66, z], [-.05 * k, 0, 0], [0, .05 * k, 0], 2, far ? 6 : 14); G.loft(s > 0 ? 'tail_l' : 'tail_r', C.tail, [b(-1.8, 1), b(-1.9, .9), b(-1.92, .02)], false); });
  if (!far) { G.box('trim', C.seal, 0, .48, -1.93, .43, .23, .015); if (Q.player) G.decal('decal', 'plate_any', [[[-.2, .38, -1.94], [.2, .38, -1.94]], [[-.2, .58, -1.94], [.2, .58, -1.94]]]); else G.box('trim', C.white, 0, .48, -1.94, .4, .2, .006); }
  if (Q.player) { G.patch('trim', '#141110', [-.45, .42, .2], [.45, .42, .2], [.45, .42, -1.1], [-.45, .42, -1.1]); G.loft('paint', '#ffffff', [ring([0, .9, .14], [.44, 0, 0], [0, .09, 0], 6, n), ring([0, .9, .08], [.44, 0, 0], [0, .085, 0], 6, n)].reverse()); dials(G, .27, .905, .074, .05); G.tube('rim', C.chrome, [[-.42, .84, .07], [.42, .84, .07]], .006, 5); for (const x of [.27, -.27]) seat(G, x, .46, -.62, .46, '#7a2a18', '#e8dcc0', n); G.tube('rim', C.chrome, [[0, .42, -.2], [.01, .74, -.28]], .009, 6); G.loft('trim', '#f4efe0', [ring([.01, .75, -.28], [.024, 0, 0], [0, 0, -.024], 2, 12), ring([.01, .8, -.285], [.018, 0, 0], [0, 0, -.018], 2, 12)]); G.tube('rim', C.chrome, [[-.08, 1.27, -.12], [.08, 1.27, -.12]], .018, 6); }
}

/* ---------------------------------------------------------------- the single-seater */
function formula(G, Q, O) {
  const { n, t, near, far } = Q, W = O.wheels, P = '#ffffff';
  hull(G, 'paint', P, [[2.36, .26, .05, .035, 2.4], [2.2, .28, .095, .06, 2.6], [1.7, .37, .16, .11, 3], [1.1, .44, .23, .17, 3.4], [.55, .46, .3, .21, 3.6]], n, true); hull(G, 'paint', P, [[.56, .46, .3, .21, 3.6], [.3, .44, .33, .2, 3.8], [-.34, .43, .35, .22, 3.8], [-.5, .46, .34, .25, 3.4]], n + 4, false);
  // the opening the driver sits in, padded all round, and the loop over it
  G.tube('trim', C.seal, [[.2, .66, .45], [.27, .66, .15], [.27, .68, -.25], [.2, .72, -.42]], .05, t); G.tube('trim', C.seal, [[-.2, .66, .45], [-.27, .66, .15], [-.27, .68, -.25], [-.2, .72, -.42]], .05, t); G.patch('trim', '#0b0c0e', [-.26, .66, -.4], [-.24, .655, .4], [.24, .655, .4], [.26, .66, -.4]);
  if (!far) { G.tube('trim', C.carbon, [[.24, .7, -.42], [.27, .93, -.3], [.22, .98, .12], [0, .97, .5], [-.22, .98, .12], [-.27, .93, -.3], [-.24, .7, -.42]], .026, t); G.tube('trim', C.carbon, [[0, .97, .5], [0, .64, .68]], .022, t); }
  // intake over the head and the cover that tapers to the gearbox
  hull(G, 'paint', P, [[-.42, .80, .15, .22, 2.6], [-.6, .78, .19, .24, 2.6], [-1.0, .66, .21, .25, 2.6], [-1.5, .52, .13, .17, 2.6], [-1.98, .42, .07, .09, 2.6]], n); if (!far) { hull(G, 'trim', C.seal, [[-.419, .88, .095, .09, 2.4], [-.414, .88, .09, .085, 2.4]], n); G.grid('paint', P, [[[.006, .9, -.8], [.006, .98, -.9]], [[.006, .52, -1.7], [.006, .84, -1.7]]]); G.grid('paint', P, [[[-.006, .52, -1.7], [-.006, .84, -1.7]], [[-.006, .9, -.8], [-.006, .98, -.9]]]); }
  both((s) => { G.loft('paint', P, [[-1.36, .36, .14, .1], [-.9, .39, .24, .17], [-.2, .42, .27, .2], [.12, .43, .25, .18], [.22, .43, .22, .15]].map(([z, y, w, h]) => ring([s * (.3 + w), y, z], [w, 0, 0], [0, h, 0], 4, n))); if (!far) { G.loft('trim', C.seal, [ring([s * .52, .43, .222], [.18, 0, 0], [0, .11, 0], 4, n), ring([s * .52, .43, .226], [.17, 0, 0], [0, .1, 0], 4, n)]); for (let k = 0; k < (near ? 5 : 2); k++) G.box('trim', C.seal, s * .56, .59 - k * .012, -.35 - k * .1, .2, .012, .045, .5); G.grid('trim', C.gold, (s > 0 ? (q) => q : (q) => q.reverse())([[-1.0, .4, .54], [-.5, .45, .565], [.1, .47, .57]].map(([z, y, w]) => [[s * (.3 + w - .002), y - .04, z], [s * (.3 + w + .006), y, z]]))); } });
  plate(G, 'trim', C.carbon, [[-.78, .1, .5], [-.3, .1, .75], [.3, .1, .75], [.78, .1, .5], [.8, .1, -1.1], [.4, .1, -1.75], [-.4, .1, -1.75], [-.8, .1, -1.1]], .02);
  // wings
  foil(G, 'paint', P, .14, 2.32, .96, .3, n, -.06); foil(G, 'trim', C.carbon, .22, 2.17, .94, .2, n, .3); both((s) => { G.box('paint', P, s * .97, .21, 2.24, .02, .24, .5); if (!far) G.box('rim', C.steel, s * .09, .2, 2.3, .02, .1, .14); });
  foil(G, 'paint', P, .93, -2.12, .52, .3, n, .22); foil(G, 'trim', C.carbon, 1.0, -2.3, .52, .16, n, .55); both((s) => { G.box('trim', C.carbon, s * .53, .76, -2.16, .018, .56, .52); }); G.box('trim', C.carbon, 0, .66, -2.06, .03, .5, .2, .2); if (!far) foil(G, 'trim', C.carbon, .5, -2.12, .5, .14, n, .2);
  G.box('tail_l', C.tail, .03, .4, -2.06, .06, .09, .03); G.box('tail_r', C.tail, -.03, .4, -2.06, .06, .09, .03);
  if (!far) both((s) => { for (const [z, a, y0, x0] of [[W.f, W.x - .1, .3, .14], [W.b, W.xb - .12, .3, .1]]) for (const [dz, dy] of [[.2, .06], [-.2, .06], [.16, .2], [-.16, .2]]) G.tube('trim', C.carbon, [[s * x0, y0 + dy, z + dz], [s * a, y0 + dy * .8 - .02, z]], .012, near ? 6 : 4); });
  if (near) both((s) => { G.box('trim', C.carbon, s * .42, .79, .42, .16, .06, .05); G.tube('trim', C.carbon, [[s * .26, .66, .36], [s * .4, .77, .42]], .008, 4); });
  if (near) { G.box('trim', C.white, 0, .5, 1.55, .15, .012, .26, .16); }
  if (Q.player) { G.box('trim', C.carbon, 0, .62, .43, .3, .1, .04, .3); const p = (x, v) => [x, .625 + v, .405 + v * .3]; G.decal('glow', 'sport', [[p(.1, -.035), p(-.1, -.035)], [p(.1, .035), p(-.1, .035)]]); }
}

/* ---------------------------------------------------------------- the bubble: two seats under one dome, one wheel behind */
// the old racer: a cigar on wire wheels, no wings, the engine behind the driver with its pipes in the open
function squall(G, Q, O) {
  const { n, t, near, far } = Q, W = O.wheels, P = '#ffffff', shell = [[1.96, .44, .15, .13, 2], [1.82, .445, .19, .165, 2], [1.4, .455, .245, .205, 2.1], [.9, .47, .285, .24, 2.3], [.42, .48, .31, .265, 2.5], [-.1, .485, .325, .275, 2.6], [-.5, .485, .325, .275, 2.5], [-1.0, .475, .285, .24, 2.2], [-1.5, .455, .2, .17, 2], [-1.8, .44, .13, .11, 2]];
  if (Q.player) openHull(G, 'paint', P, shell, n + 6, -.56, .3, .665, '#17181a'); else { hull(G, 'paint', P, shell, n + 4); G.patch('trim', '#0b0c0e', [-.2, .757, -.5], [-.2, .752, .22], [.2, .752, .22], [.2, .757, -.5]); }
  hull(G, 'trim', C.seal, [[1.961, .44, .125, .105, 2], [1.955, .44, .12, .1, 2]], n); if (!far) G.tube('rim', C.chrome, ring([0, .44, 1.96], [.14, 0, 0], [0, .12, 0], 2, n), .012, 5);
  // the padded rim, a low screen round the front of it, a hoop behind the head and a fairing after that
  const rim = (k) => [[k * .235, .672, .24], [k * .275, .672, -.05], [k * .27, .69, -.35], [k * .2, .72, -.54]]; both((s) => G.tube('trim', '#3a2015', rim(s), .024, t)); G.tube('trim', '#3a2015', [[.2, .72, -.54], [0, .745, -.57], [-.2, .72, -.54]], .024, t);
  if (!far) { const g = [0, .17].map((h) => steps(-1, 1, near ? 10 : 5).map((u) => [-Math.sin(u * 1.25) * (.26 - h * .15), .69 + h * (1 - .35 * u * u), .10 + Math.cos(u * 1.25) * (.24 - h * .5)])); G.grid('glass', C.glass, g); G.tube('rim', C.chrome, g[1], .006, 4); }
  hull(G, 'paint', P, [[-.56, .74, .15, .12, 2.2], [-.8, .72, .15, .13, 2.2], [-1.2, .63, .11, .1, 2.2], [-1.5, .54, .05, .06, 2]], n); G.tube('rim', C.steel, [[.17, .72, -.6], [.15, .98, -.6], [0, 1.05, -.6], [-.15, .98, -.6], [-.17, .72, -.6]], .02, t);
  // a pale stripe over the nose, and four pipes a side running into one
  if (!far) { const r = [-.06, .06].map((x) => shell.slice(0, 5).map(([z, y, w, h, q]) => [x, y + h * (1 - Math.abs(x / w) ** q) ** (1 / q) + .004, z])); G.grid('trim', C.white, [r[1], r[0]]); }
  both((s) => { G.tube('rim', C.chrome, [[s * .34, .53, -.62], [s * .37, .5, -1.0], [s * .3, .47, -1.6], [s * .26, .46, -2.0]], .034, t); if (!far) for (let k = 0; k < (near ? 4 : 2); k++) G.tube('rim', C.chrome, [[s * .24, .6, -.66 - k * .13], [s * .34, .58, -.68 - k * .13], [s * .365, .51, -.76 - k * .13]], .02, near ? 6 : 4);
    if (!far) for (const [z, a, x0] of [[W.f, W.x - .06, .2], [W.b, W.xb - .08, .2]]) { for (const [dz, dy] of [[.17, .1], [-.17, .1], [.15, -.09], [-.15, -.09]]) G.tube('rim', C.steel, [[s * x0, .45 + dy, z + dz], [s * a, .335 + dy * .75, z]], .011, near ? 6 : 4); if (near) G.tube('trim', C.orange, [[s * .18, .55, z + .05], [s * (a - .06), .3, z + .03]], .024, 6); }
    G.loft('rim', C.chrome, [[0, 1], [.03, .8], [.05, .1]].map(([d, k]) => ring([s * .39, .8, .22 + d], [.045 * k, 0, 0], [0, .045 * k, 0], 2, far ? 5 : 12))); if (!far) G.tube('rim', C.steel, [[s * .26, .69, .2], [s * .39, .8, .22]], .007, 4); });
  G.box('tail_l', C.tail, .035, .53, -1.79, .05, .04, .03); G.box('tail_r', C.tail, -.035, .53, -1.79, .05, .04, .03);
  if (Q.player) { G.patch('trim', '#17181a', [-.22, .27, 1.3], [.22, .27, 1.3], [.22, .27, -.5], [-.22, .27, -.5]); G.box('paint', P, 0, .655, .27, .46, .13, .02); dials(G, 0, .655, .257, .045); seat(G, 0, .3, -.32, .44, '#5a2f1c', '#3a2015', n + 4); }
}
// the kart: a bent tube frame, a tray, a bucket and a motor beside it. Nothing has springs
function kart(G, Q, O) {
  const { n, t, near, far } = Q, W = O.wheels, P = '#ffffff', y = .085;
  both((s) => { G.tube('trim', C.steel, [[s * .2, y, .84], [s * .27, y, .56], [s * .3, y, .1], [s * .33, y, -.5], [s * .3, y, -.78]], .016, t); if (!far) G.tube('trim', C.steel, [[s * .29, y, .24], [s * .43, y + .01, .5]], .014, t); });
  plate(G, 'trim', '#23262a', [[-.35, y - .02, -.6], [.35, y - .02, -.6], [.35, y - .02, .62], [-.35, y - .02, .62]], .012); plate(G, 'trim', '#23262a', [[-.35, y - .02, .62], [.35, y - .02, .62], [.24, y - .02, .86], [-.24, y - .02, .86]], .012);
  // nose, the shield before the wheel, side boxes and the bar at the back
  G.loft('paint', P, steps(1, -1, far ? 4 : 10).map((u) => { const w = 1 - Math.abs(u) ** 3 * .45; return ring([u * .56, .135, .86 - u * u * .17], [0, 0, .1 * w], [0, .062 * w, 0], 2.6, n); }));
  { const f = (k, x, yy, z) => [k * x, yy, z], rows = [[.13, .15, .80], [.14, .3, .60], [.115, .43, .40]].map(([x, yy, z]) => steps(-1, 1, 4).map((u) => f(u, -x, yy + .025 * (1 - u * u), z))); G.grid('paint', P, rows.map((r) => [...r].reverse())); G.grid('trim', C.dark, rows.map((r) => r.map(([a, b, c]) => [a, b - .008, c - .004]))); if (!far) { const q = (x, v) => [x, .3 + v * .055 + .035, .60 - v * .085 + .008]; G.patch('trim', C.white, q(-.075, -.6), q(.075, -.6), q(.075, .7), q(-.075, .7)); } }
  both((s) => { G.loft('paint', P, [[-.3, .7], [-.26, 1], [.18, 1], [.3, .6]].map(([z, k]) => ring([s * .5, .135, z], [.115 * k, 0, 0], [0, .06 * k, 0], 4, n))); if (!far) G.tube('rim', C.chrome, [[s * .31, y, -.2], [s * .42, .13, -.2]], .012, 5); });
  G.tube('trim', C.dark, [[-.6, .2, -.72], [-.5, .2, -.84], [.5, .2, -.84], [.6, .2, -.72]], .035, t);
  // axle and steering arms
  G.tube('rim', C.steel, [[-W.xb, W.rb, W.b], [W.xb, W.rb, W.b]], .018, t); if (!far) both((s) => { G.tube('rim', C.steel, [[s * .42, .13, W.f], [s * W.x, W.r, W.f]], .014, 6); G.tube('rim', C.steel, [[0, .12, .36], [s * .44, .125, .44]], .008, 4); });
  // the bucket
  const cup = (yy, z, a, b) => ring([0, yy, z], [a, 0, 0], [0, 0, -b], 3, n); G.loft('trim', '#141517', [cup(.10, -.38, .15, .17), cup(.15, -.38, .19, .2), cup(.17, -.37, .15, .15)]); { const back = [[.14, .2, -.50], [.3, .215, -.60], [.46, .2, -.67], [.55, .14, -.7]].map(([yy, w, z]) => steps(-1, 1, far ? 2 : 8).map((u) => [-u * w, yy, z + .13 * u * u])); G.grid('trim', '#1d1f22', back); G.grid('trim', '#141517', back.map((r) => r.map(([a, b, c]) => [a, b, c - .02])).reverse()); }
  // motor on the right with its fins and pipe, chain guard, tank between the knees
  if (far) G.box('trim', C.steel, -.4, .24, -.42, .2, .24, .24); else { G.box('trim', C.steel, -.39, .19, -.4, .2, .16, .22); for (let k = 0; k < (near ? 5 : 3); k++) G.box('rim', C.steel, -.39, .29 + k * .025, -.4, .17, .01, .17); G.box('paint', P, -.39, .29 + (near ? .13 : .08), -.4, .11, .03, .11); G.tube('rim', C.chrome, [[-.39, .3, -.5], [-.41, .28, -.62], [-.34, .26, -.72], [-.05, .25, -.76]], .032, t); G.tube('rim', C.chrome, [[-.05, .25, -.76], [.12, .25, -.76]], .02, t); G.loft('trim', C.seal, [ring([-.39, .27, -.26], [.05, 0, 0], [0, .05, 0], 2, n), ring([-.39, .27, -.19], [.045, 0, 0], [0, .045, 0], 2, n)].reverse()); G.box('trim', C.dark, -.27, .16, -.46, .02, .12, .24); }
  G.loft('trim', '#d8d4c6', [cup(.1, .13, .07, .1), cup(.2, .13, .07, .1), cup(.215, .13, .03, .04)]);
  G.box('tail_l', C.tail, .3, .2, -.88, .07, .025, .012); G.box('tail_r', C.tail, -.3, .2, -.88, .07, .025, .012);
  if (!far) { G.tube('rim', C.steel, [[0, .11, .4], [0, .46, -.06]], .013, 6); both((s) => G.tube('rim', C.steel, [[s * .14, .09, .54], [s * .14, .2, .57]], .01, 5)); }
}
function bubble(G, Q, O) {
  const { n, t, near, far } = Q, W = O.wheels, P = '#ffffff';
  const shell = [[1.36, .52, .2, .1, 2.2], [1.28, .52, .4, .2, 2.4], [1.06, .53, .56, .29, 2.7], [.7, .55, .66, .335, 3], [.1, .56, .7, .35, 3.2], [-.5, .56, .64, .34, 3], [-1.0, .56, .46, .29, 2.6], [-1.34, .56, .24, .18, 2.4], [-1.46, .56, .08, .07, 2.2]]; if (Q.player) openHull(G, 'paint', P, shell, n + 6, -.72, .62, .812, '#cfc3a8'); else hull(G, 'paint', P, shell, n + 6);
  // dome
  { const N = far ? 5 : near ? 12 : 7, M = far ? 8 : n + 4, rows = steps(.02, .5, N).map((v) => { const a = v * Math.PI, r = Math.cos(a), y = .80 + Math.sin(a) * .58; return Array.from({ length: M + 1 }, (_, i) => { const u = i / M * TAU; return [Math.sin(u) * .59 * r, y, -.02 + Math.cos(u) * (Math.cos(u) > 0 ? .86 : .8) * r]; }); }); G.grid('glass', C.glass, rows); const h = steps(0, 1, far ? 10 : 30).map((u) => [Math.sin(u * TAU) * .6, .81, -.02 + Math.cos(u * TAU) * (Math.cos(u * TAU) > 0 ? .87 : .81)]); G.tube('rim', C.chrome, h, .022, t); if (!far) G.tube('rim', C.chrome, steps(0, 1, near ? 14 : 7).map((u) => { const a = u * Math.PI; return [Math.cos(a) * .59, .80 + Math.sin(a) * .585, -.1]; }), .014, t); }
  // pods over the front wheels, and a skirt over the one behind
  both((s) => { G.loft('paint', P, [[.36, .3, .05, .1], [.5, .34, .1, .17], [.78, .37, .115, .2], [1.02, .35, .1, .17], [1.13, .32, .05, .09]].map(([z, y, w, h]) => ring([s * W.x, y + .08, z], [w, 0, 0], [0, h, 0], 2.6, n))); const at = (z, k) => ring([s * .4, .62, z], [.085 * k, 0, 0], [0, .085 * k, 0], 2, n); G.loft('rim', C.chrome, [at(1.12, .8), at(1.27, 1.06), at(1.285, 1)], false); G.loft(s > 0 ? 'head_l' : 'head_r', C.head, [at(1.28, .95), at(1.31, .5), at(1.318, .02)], false);
    const b = (z, k) => ring([s * .2, .62, z], [-.045 * k, 0, 0], [0, .06 * k, 0], 2, far ? 6 : 14); G.loft(s > 0 ? 'tail_l' : 'tail_r', C.tail, [b(-1.3, 1), b(-1.4, .9), b(-1.43, .02)], false);
    if (!far) { G.tube('rim', C.chrome, [[s * .1, .4, 1.38], [s * .3, .4, 1.33], [s * .48, .42, 1.2]], .024, t); G.tube('rim', C.chrome, [[s * .675, .6, .5], [s * .712, .6, .1], [s * .66, .6, -.5], [s * .48, .6, -1.0]], .012, t); G.tube('trim', C.seal, [[s * .705, .3, .42], [s * .715, .56, .42], [s * .67, .8, .4]], .005, 3); G.box('rim', C.chrome, s * .72, .7, .3, .02, .02, .1); const m = [s * .74, .92, .5], M = (dz, k) => ring([m[0], m[1], m[2] + dz], [.055 * k, 0, 0], [0, .055 * k, 0], 2, near ? 14 : 7); G.loft('rim', C.chrome, [M(0, 1), M(.03, .8), M(.05, .1)]); G.tube('rim', C.chrome, [[s * .62, .8, .48], m], .008, 4); } });
  // a fin down the back, a rack with a surfboard short enough to fit
  G.loft('paint', P, [[-.86, .84, .012, .02], [-1.1, .86, .02, .1], [-1.4, .86, .02, .2], [-1.5, .9, .01, .16]].reverse().map(([z, y, w, h]) => ring([0, y, z], [w, 0, 0], [0, h, 0], 2.6, far ? 6 : 10)));
  if (!far) { G.box('trim', C.seal, 0, .44, -1.44, .3, .15, .012); G.box('trim', C.white, 0, .44, -1.448, .28, .13, .006); G.tube('rim', C.chrome, [[.26, .3, -1.2], [.26, .3, -1.46]], .025, t); for (let k = 0; k < (near ? 5 : 2); k++) both((s) => G.box('trim', C.seal, s * .3, .79 - k * .05, -1.02 - k * .055, .18, .012, .03, .9)); }
  if (Q.player) { G.patch('trim', '#cfc3a8', [-.5, .34, .8], [.5, .34, .8], [.5, .34, -.7], [-.5, .34, -.7]); G.loft('paint', P, [ring([0, .78, .62], [.52, 0, 0], [0, .07, 0], 6, n), ring([0, .78, .55], [.52, 0, 0], [0, .065, 0], 6, n)].reverse()); dials(G, .23, .785, .545, .05); seat(G, 0, .36, -.3, .98, '#d9512c', '#f0e6cc', n + 6); const c = ring([-.25, .785, .543], [.05, 0, 0], [0, .05, 0], 2, 16); G.tube('rim', C.chrome, c, .005, 5); }
}

/* ---------------------------------------------------------------- the tank */
const LINK = .2, BELT = [[2.62, .86], [2.86, .74], [2.86, .56], [2.55, .24], [2.05, .03], [-2.05, .03], [-2.6, .22], [-2.92, .52], [-2.92, .72], [-2.62, .88]];
function tank(G, Q) {
  const { n, t, near, far } = Q, P = '#ffffff';
  // hull: a wedge at the front, flat deck, vertical stern
  const side = [[3.0, .62], [2.86, .86], [1.55, 1.5], [-2.85, 1.5], [-3.02, 1.1], [-2.9, .46], [2.7, .42]], w = 1.02, m = side.length;
  both((s) => { const c = [0, .95]; for (let i = 0; i < m; i++) { const a = side[i], b = side[(i + 1) % m], A = [s * w, a[1], a[0]], B = [s * w, b[1], b[0]], K = [s * w, c[1], c[0]]; if (s < 0) G.patch('paint', P, K, A, B, B); else G.patch('paint', P, K, B, A, A); } });
  for (let i = 0; i < m; i++) { const a = side[i], b = side[(i + 1) % m]; G.patch('paint', P, [-w, a[1], a[0]], [w, a[1], a[0]], [w, b[1], b[0]], [-w, b[1], b[0]]); }
  // fenders and skirts: five armoured plates a side
  both((s) => { G.box('paint', P, s * 1.33, 1.3, -.1, .66, .06, 5.7); G.box('paint', P, s * 1.33, 1.17, 2.86, .66, .05, .5, .55); for (let k = 0; k < 5; k++) { const z = 2.1 - k * 1.07; G.box('paint', P, s * 1.64, 1.0, z, .05, .58, 1.03); if (near) for (const q of [-.4, .4]) lathe(G, 'rim', C.steel, [s * 1.668, 1.2, z + q], s > 0 ? [[0, .025], [.012, .02], [.012, .001]] : [[-.012, .001], [-.012, .02], [0, .025]], 8); } });
  // tracks: a belt of links round road wheels, sprocket and idler
  const L = [...BELT, BELT[0]]; both((s) => { const x = s * 1.33, hw = .25;
    const outer = L.map(([z, y]) => [z, y]), inner = L.map(([z, y]) => [z * .975, .47 + (y - .47) * .84]); const strip = (A, flip) => { const r = [A.map(([z, y]) => [x - hw, y, z]), A.map(([z, y]) => [x + hw, y, z])]; G.grid('trim', '#2a2927', flip ? r.reverse() : r); }; strip(outer, false); strip(inner, true); for (const e of [-1, 1]) { const r = [outer.map(([z, y]) => [x + e * hw, y, z]), inner.map(([z, y]) => [x + e * hw, y, z])]; G.grid('trim', '#34322e', e > 0 ? r : r.reverse()); }
    if (!far && !Q.player) for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(d / (near ? LINK : LINK * 2.2))), an = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let j = 0; j < k; j++) { const f = (j + .5) / k, z = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; G.box('trim', '#1b1a19', x, y, z, .54, .045, .07, -an + (Math.cos(an) < 0 ? Math.PI : 0)); } }
    const disc = (z, y, r) => { lathe(G, 'trim', '#1d1c1b', [x, y, z], [[-.2, r * .7], [-.2, r], [.2, r], [.2, r * .74]], far ? 7 : near ? 20 : 10, s); lathe(G, 'paint', P, [x, y, z], [[.2, r * .74], [.14, r * .6], [.17, r * .3], [.24, r * .22], [.24, .002]], far ? 7 : near ? 20 : 10, s); }; if (!Q.player) for (const z of far ? [2.05, .7, -.7, -2.05] : [2.05, 1.23, .41, -.41, -1.23, -2.05]) disc(z, .37, .33); disc(2.58, .62, .27); disc(-2.62, .6, .29); });
  if (!far) { // hatches, lamps, tow hooks, engine deck, stowage
    G.loft('paint', P, [ring([.42, 1.51, 1.1], [.3, 0, 0], [0, 0, -.26], 5, n), ring([.42, 1.56, 1.1], [.28, 0, 0], [0, 0, -.24], 5, n)]); for (let k = 0; k < (near ? 9 : 4); k++) G.box('trim', C.dark, 0, 1.515, -1.9 - k * (near ? .1 : .22), 1.5, .03, .055, .5);
    both((s) => { const at = (z, k) => ring([s * .82, 1.18, z], [.09 * k, 0, 0], [0, .09 * k, 0], 2, near ? 14 : 8); G.loft('paint', P, [at(2.18, .8), at(2.36, 1.1)], false); G.loft(s > 0 ? 'head_l' : 'head_r', C.head, [at(2.34, 1), at(2.37, .5), at(2.375, .02)], false); G.tube('paint', P, [[s * .7, 1.08, 2.42], [s * .7, 1.34, 2.36], [s * .94, 1.34, 2.36], [s * .94, 1.08, 2.42]], .016, t); G.tube('rim', C.steel, [[s * .5, .7, 2.98], [s * .5, .66, 3.12], [s * .5, .56, 3.1], [s * .5, .56, 2.92]], .03, t); G.box(s > 0 ? 'tail_l' : 'tail_r', C.tail, s * .84, 1.3, -2.97, .14, .07, .04); G.box('trim', '#4a4a34', s * 1.33, 1.42, -1.6, .5, .2, .8); G.box('trim', '#5b4a2c', s * 1.33, 1.38, .9, .1, .06, 1.3); });
    G.tube('rim', C.steel, [[-.8, 1.0, -3.0], [-.4, .9, -3.05], [.4, .9, -3.05], [.8, 1.0, -3.0]], .025, t); G.tube('rim', '#8b9095', [[.6, 1.2, -2.98], [.6, 1.2, -3.12]], .08, t + 2);
    both((s) => G.box('trim', C.white, s * 1.669, 1.02, -.04, .004, .26, .5)); }
}
function turret(Q, at = [0, 0, 0]) {
  const G = bag(false, Q.player), { n, t, near, far } = Q, P = '#ffffff', o = (p) => p.map((v, i) => v + at[i]);
  // angular: a six-sided plan, wider at the bottom, with a long bustle
  const plan = [[1.05, 1.3], [-1.05, 1.3], [-1.3, .1], [-1.05, -1.75], [1.05, -1.75], [1.3, .1]], low = plan.map(([x, z]) => o([x * .92, 0, z])), mid = plan.map(([x, z]) => o([x, .3, z])), top = plan.map(([x, z]) => o([x * .74, .72, z > 1 ? .62 : z * .9]));
  for (const [A, B] of [[low, mid], [mid, top]]) for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; G.patch('paint', P, A[j], A[i], B[i], B[j]); } for (let i = 1; i < 5; i++) { G.patch('paint', P, top[0], top[i + 1], top[i], top[i]); G.patch('trim', C.dark, low[0], low[i], low[i + 1], low[i + 1]); }
  // gun: mantlet, sleeve, bore evacuator, muzzle brake
  const tube = (z, r) => ring(o([0, .36, z]), [r, 0, 0], [0, r, 0], 2, far ? 7 : near ? 18 : 10); G.box('paint', P, ...o([0, .36, 1.2]), .8, .46, .5); G.loft('paint', P, [tube(1.3, .15), tube(1.7, .13), tube(1.74, .095), tube(2.6, .09), tube(2.62, .125), tube(3.05, .125), tube(3.07, .085), tube(4.05, .078), tube(4.07, .115), tube(4.35, .115)], false); G.loft('trim', C.seal, [tube(4.35, .115), tube(4.352, .062), tube(4.2, .055), tube(4.19, .002)], false);
  if (!far) { const c = (x, z, r, h, key = 'paint', col = P) => G.loft(key, col, [ring(o([x, .7, z]), [r, 0, 0], [0, 0, -r], 2, near ? 20 : 10), ring(o([x, .7 + h, z]), [r, 0, 0], [0, 0, -r], 2, near ? 20 : 10), ring(o([x, .73 + h, z]), [r * .85, 0, 0], [0, 0, -r * .85], 2, near ? 20 : 10)]); c(.42, -.5, .3, .14); c(-.42, -.35, .27, .05); if (near) for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; G.box('glass', C.glass, ...o([.42 + Math.sin(a) * .31, .78, -.5 + Math.cos(a) * .31]), .1, .05, .03); }
    G.box('trim', C.dark, ...o([-.42, .92, .02]), .07, .09, .5); G.tube('trim', C.dark, [o([-.42, .93, .2]), o([-.42, .93, .85])], .02, t); G.box('trim', '#4a4a34', ...o([-.42, .9, -.1]), .16, .14, .2);
    both((s) => { for (let k = 0; k < 4; k++) G.tube('trim', C.dark, [o([s * (1.02 - k * .02), .42, .3 - k * .13]), o([s * (1.24 - k * .02), .54, .38 - k * .13])], .042, t); }); G.box('trim', '#4a4a34', ...o([0, .4, -1.98]), 1.9, .36, .4); G.tube('trim', C.dark, [o([.8, .7, -1.3]), o([.8, 2.3, -1.6])], .008, 4); G.tube('trim', C.dark, [o([-.8, .7, -1.3]), o([-.8, 1.9, -1.5])], .008, 4); both((s) => G.box('livery', C.gold, ...o([s * .99, .45, -.8]), .05, .16, .3)); }
  return G;
}
function roadWheel(Q, s) { const G = bag(), r = .33; lathe(G, 'trim', '#1d1c1b', [0, 0, 0], [[-.2, r * .7], [-.2, r], [.2, r], [.2, r * .74]], Q.n, s); lathe(G, 'paint', '#ffffff', [0, 0, 0], [[.2, r * .74], [.14, r * .6], [.17, r * .3], [.24, r * .22], [.24, .002]], Q.n, s); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; G.box('trim', C.dark, s * .165, Math.cos(a) * r * .5, Math.sin(a) * r * .5, .02, .05, .05); } return G.finish(); }

const shoe = () => { const G = bag(); G.box('trim', '#1b1a19', 0, 0, 0, .54, .05, .15); G.box('trim', '#3b3934', 0, -.03, 0, .5, .035, .05); for (const x of [-.2, .2]) G.box('rim', C.steel, x, -.01, .08, .06, .05, .06); return G.finish(); };
/** a place on the track belt, s metres along it from the front top: [z, y, slope] */
const LEN = BELT.map((a, i) => { const b = BELT[(i + 1) % BELT.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
export const BELT_LENGTH = LEN.reduce((a, b) => a + b, 0), BELT_X = 1.33, ROAD_WHEELS = [2.05, 1.23, .41, -.41, -1.23, -2.05];
export function beltAt(s, out) { s = ((s % BELT_LENGTH) + BELT_LENGTH) % BELT_LENGTH; let i = 0; while (s > LEN[i] && i < LEN.length - 1) s -= LEN[i++]; const a = BELT[i], b = BELT[(i + 1) % BELT.length], f = s / LEN[i]; out[0] = a[0] + (b[0] - a[0]) * f; out[1] = a[1] + (b[1] - a[1]) * f; out[2] = Math.atan2(b[1] - a[1], -(b[0] - a[0])); return out; }

const BODY = { rod, formula, squall, kart, bubble, tank };
export const buildOdd = (id) => (l = 'near') => {
  const only = /[-#]$/.exec(l)?.[0]; if (only) l = l.slice(0, -1);      // the tank in two pieces: name- is the hull, name# the turret about its own ring
  const O = ODD[id], Q = quality(l); if (only === '#') return { geo: turret(Q).finish() }; const G = bag(false, l === 'player'), W = O.wheels; BODY[id](G, Q, O);
  if (l === 'player') { const w = (s, back) => { const g = bag(); wheel(g, O, [0, 0, 0], s, back, Q); return g.finish(); };
    if (id === 'tank') return { geo: G.finish(), wheel: [{}, {}], roads: [roadWheel(Q, 1), roadWheel(Q, -1)], link: shoe(), brake: [{}, {}], turret: turret(Q).finish(), turretAt: O.turretAt };
    return { geo: G.finish(), wheel: [w(1, false), w(-1, false), w(1, true), id === 'bubble' ? {} : w(-1, true)], brake: [{}, {}], steerAt: O.steerAt, steerR: O.helm || .165, steer: helm(O.helm || .165, id === 'bubble' ? '#efe6cf' : '#17181a', C.chrome, Q), driver: O.helmet ? helmet(O.helmet) : null }; }
  if (id === 'tank' && only) return { geo: G.finish() };
  if (id === 'tank') { const T = turret(Q, O.turretAt).finish(), g = G.finish(); for (const k in T) g[k + '#t'] = T[k]; return { geo: g }; }
  if (l !== 'caster') both((s) => { wheel(G, O, [s * W.x, W.r, W.f], s, false, Q); if (W.xb || s > 0) wheel(G, O, [s * W.xb, W.rb, W.b], s, true, Q); });
  return { geo: G.finish() };
};
