// LIVING HALL - what is inside the great hall of an airport: check-in with its queues and bag belt, security lanes, a carousel, shops and a café, gates with
// seats, signs, and people who walk, wait and sit (the light people of crowd.js). It is made when you come near the hall and let go again when you leave.
// All of it is laid out in one strip behind a door: u runs across, v runs in from the door. People and names are invented.
import * as THREE from 'three';
import { bag } from './shapes.js';
import { within } from './plan.js';
import { createCrowd, loadCrowd } from '../crowd.js';

const COMMON = { desk: '#dfe2e4', seat: '#2f4057', frame: '#9aa1a8', ink: ['#15202c', '#ffd23a'], tops: ['#2f4a6b', '#7a2f2a', '#d8d2c4', '#2c2f33', '#5c7a66', '#c98a3a', '#8796a8', '#46355a'] };
/* one line a city: floor (and its joints), accent, seats, names over the shops, what grows or hangs there */
export const STYLES = {
  blr: { floor: '#c9ad8e', line: '#a8876a', accent: '#a4612f', seat: '#3f6b45', desk: '#b98d5c', ink: ['#23412c', '#f7e9c6'], ceil: 'slats', plant: 'banana', feature: 'greenwall', shops: ['KAAPI CORNER', 'SILK LANE', 'SPICE & SANDAL'], cafe: 'TIFFIN ROOM', tops: ['#c2362b', '#e8a123', '#1f7a6d', '#f1ead8', '#7c2a5a', '#2c5a9a', '#4d7a32', '#d9663a'] },
  dxb: { floor: '#e4d8bd', line: '#b99a4a', accent: '#b99a4a', seat: '#6a4a36', desk: '#efe6d2', ink: ['#2b2117', '#f0cd76'], ceil: 'gold', plant: 'palm', feature: 'fountain', shops: ['OASIS DUTY FREE', 'GOLD SOUK', 'DATE HOUSE'], cafe: 'QAHWA LOUNGE', tops: ['#f2efe6', '#f2efe6', '#17181b', '#17181b', '#6b5a45', '#2f4a6b', '#8a2f3a', '#c9b98f'] },
  sin: { floor: '#6f928a', line: '#5a7d76', accent: '#c4527a', seat: '#7b3d5c', desk: '#e9ecea', ink: ['#103a36', '#eafaf3'], ceil: 'leaves', plant: 'orchid', feature: 'garden', shops: ['ORCHID ATRIUM', 'LITTLE RED DOT', 'PANDAN BAKE'], cafe: 'KOPI & TOAST', tops: ['#f4f4f0', '#d8486a', '#2a8a8a', '#26282c', '#e9c23a', '#6a8f4a', '#3f5f9f', '#b8b2a6'] },
  lhr: { floor: '#b4b7bb', line: '#8f949b', accent: '#b3262d', seat: '#22305a', desk: '#d7dbe0', ink: ['#f3c21a', '#15171a'], ceil: 'ribs', plant: 'box', feature: 'clock', shops: ['PAPER & PAGES', 'RAINCOAT CO.', 'THE TEA TIN'], cafe: 'THE COPPER KETTLE', tops: ['#1f2a44', '#3a3d42', '#6b6f73', '#8a1f26', '#c7b48a', '#33513f', '#d9d6cf', '#17181b'] },
  jfk: { floor: '#c7beb0', line: '#93897b', accent: '#d2552b', seat: '#1e1f24', desk: '#c9ccd0', ink: ['#101114', '#ffffff'], ceil: 'steel', plant: 'box', feature: 'clock', shops: ['SKYLINE GIFTS', 'NEWS 24', 'UPTOWN DENIM'], cafe: 'BAGEL STOP DINER', tops: ['#17181b', '#17181b', '#d2552b', '#e8c32a', '#2f5fa8', '#6f7378', '#e7e3da', '#3e5a3c'] },
  plain: { floor: '#d2cec4', line: '#b1ada3', accent: '#1f7c8a', seat: '#33465c', desk: '#e2dfd6', ink: ['#17324a', '#ffffff'], ceil: 'ribs', plant: 'box', feature: 'clock', shops: ['TRAVEL MART', 'BOOK NOOK', 'SUN & SAND'], cafe: 'GATE CAFÉ', tops: COMMON.tops },
};
export const styleOf = (id) => STYLES[id === 'lga' || id === 'ewr' ? 'jfk' : id] || STYLES.plain;

/** where in the hall it all goes: the door with the most room behind it. side: a point on the field, so that the gates lie towards the planes. null: no room */
export function strip(P, doors, field) {
  let best = null, score = 0;
  for (const d of doors) {
    const nx = d.nx, nz = d.nz, rx = -nz, rz = nx, at = (u, v) => within(P, d.x + rx * u + nx * v, d.z + rz * u + nz * v);
    const clear = (v, w) => { for (let u = -w; u <= w; u += 4) if (!at(u, v)) return false; return true; };
    for (const half of [34, 27, 21, 16, 12]) {
      let D = 0; while (D < 74 && clear(D + 3, half + 1)) D += 2; if (D < 24) continue;
      // a door on the road side is better: the field is then ahead of you
      const toField = (field[0] - d.x) * nx + (field[1] - d.z) * nz > 0, s = Math.min(D, 66) ** 1.3 * half * (toField ? 1.6 : 1);
      if (s > score) { score = s; best = { x: d.x, z: d.z, nx, nz, rx, rz, half, D }; }
    }
  }
  return best;
}

/* ------------------------------------------------------------- the drawn signs: one small picture for all of them */
function signSheet() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const g = cv.getContext('2d'), uv = [], P = [], seen = new Map(); let n = 0;
  const cell = (text, bg, fg) => { const key = text + bg; let i = seen.get(key); if (i === undefined) { i = n++; seen.set(key, i); const x = (i % 2) * 256, y = Math.floor(i / 2) * 32; g.fillStyle = bg; g.fillRect(x, y, 256, 32); g.fillStyle = fg; g.font = '700 23px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + 128, y + 17, 244); } return i; };
  return {
    /** a board w wide (a eighth as high) whose middle is at (x, y, z), read from the side heading h points to */
    add(text, x, y, z, w, h, bg, fg) { const i = cell(text, bg, fg); if (i >= 32) return; const x0 = (i % 2) / 2, y1 = 1 - Math.floor(i / 2) / 16, y0 = y1 - 1 / 16, k = Math.cos(h) * w / 2, s = -Math.sin(h) * w / 2, t = w / 16, V = [[-1, -t, x0, y0], [1, -t, x0 + .5, y0], [1, t, x0 + .5, y1], [-1, t, x0, y1]]; for (const j of [0, 1, 2, 0, 2, 3]) { const [a, b, u, v] = V[j]; P.push(x + k * a, y + b, z + s * a); uv.push(u, v); } },
    mesh() { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, color: '#dddddd' })); m.userData.own = true; return m; },
  };
}
function departures(airline) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#0c1220'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#ffd23a'; g.font = 'bold 30px Arial'; g.fillText('DEPARTURES', 18, 36); g.font = '22px monospace';
  ['New York', 'Miami', 'Los Angeles', 'London', 'Dubai', 'Singapore', 'Hong Kong', 'Bangalore'].forEach((city, i) => { g.fillStyle = '#e8eef5'; g.fillText(`${String(7 + i).padStart(2, '0')}:${String((i * 17) % 60).padStart(2, '0')}  ${airline[i % airline.length]}${120 + i * 37}  ${city.padEnd(12)} ${'ABC'[i % 3]}${i * 3 + 2}`, 18, 70 + i * 23); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let crowdData = null;

/** S: { group, x, z } of the airport; spot: from strip(); top: height of the hall; M: the airport's materials.
 *  Made in the airport's metres and hung on its group; the people are kept in the world's own metres, as crowd.js needs */
export async function createHall({ S, spot, top, id, M, mobile, night, rest }) {
  const sx = S.x, sz = S.z, L = styleOf(id), O = spot, { half, D } = O, group = new THREE.Group(); group.name = 'living hall';
  const ry = Math.atan2(O.nx, O.nz);      // heading of "further in"
  const at = (u, v) => [O.x + O.rx * u + O.nx * v, O.z + O.rz * u + O.nz * v];
  /** heading of somebody who faces (du, dv) in the strip */
  const face = (du, dv) => Math.atan2(O.rx * du + O.nx * dv, O.rz * du + O.nz * dv);
  const solid = bag(), metal = bag(), glow = bag(), inlay = bag(), walls = [], signs = signSheet(), glassP = [], folk = [], belts = [];
  let seed = 17; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (l) => l[Math.floor(rnd() * l.length)];
  /** a box w across, h up, d deep with its foot at height y */
  const box = (k, col, u, y, v, w, h, d, turn = 0) => { const [x, z] = at(u, v); k.box(col, w, h, d, x, y + h / 2, z, ry + turn); };
  const tube = (k, col, u, y, v, r0, r1, len, seg = 8) => { const [x, z] = at(u, v); k.tube(col, r0, r1, len, x, y + len / 2, z, seg); };
  /** leaves: thin blades turned every way, about (u, y, v) */
  const foliage = (u, y, v, r, many, cols = ['#2f6b35', '#47883c', '#6fa84e'], flat = 1) => { const [x, z] = at(u, v); for (let i = 0; i < many; i++) { const g = new THREE.OctahedronGeometry(.17 + rnd() * .1); g.scale(1, .22, .5); g.rotateX((rnd() - .5) * 1.6); g.rotateY(rnd() * 6.28); const a = rnd() * 6.28, k = Math.sqrt(rnd()) * r; solid.add(g.translate(x + Math.cos(a) * k, y + (rnd() - .5) * r * 1.2 * flat, z + Math.sin(a) * k), pick(cols)); } };
  const wall = (u0, v0, u1, v1, h) => { const a = at(u0, v0), b = at(u1, v1); walls.push([a[0], a[1], b[0], b[1], h]); };
  const block = (u, v, w, d, h) => { wall(u - w / 2, v - d / 2, u + w / 2, v - d / 2, h); wall(u - w / 2, v + d / 2, u + w / 2, v + d / 2, h); wall(u - w / 2, v - d / 2, u - w / 2, v + d / 2, h); wall(u + w / 2, v - d / 2, u + w / 2, v + d / 2, h); };
  /** a sign hung at (u, v), read by whoever looks along (du, dv) from it */
  const sign = (text, u, y, v, w, du = 0, dv = -1, ink = L.ink) => { const [x, z] = at(u, v); signs.add(text, x, y, z, w, face(du, dv), ink[0], ink[1]); };
  const hung = (text, u, v, w, y = 4.2) => { sign(text, u, y, v, w); sign(text, u, y, v + .06, w, 0, 1); box(metal, '#3c4148', u, y - w / 16 - .04, v + .03, w + .1, w / 8 + .08, .04); for (const s of [-.4, .4]) box(metal, '#5d636b', u + s * w, y + w / 16, v + .03, .05, top - y - w / 16, .05); };
  const person = (u, v, du, dv, act = 'idle', o = {}) => folk.push({ u, v, h: face(du, dv) + (rnd() - .5) * .25, act, y: 0, top: pick(L.tops || COMMON.tops), ...o });
  /** somebody who walks from (u, v) by (du, dv) and back */
  const walker = (u, v, du, dv, speed = 1.2) => { const [x, z] = at(u, v), [x1, z1] = at(u + du, v + dv); folk.push({ u, v, h: 0, act: 'walk', y: 0, top: pick(L.tops || COMMON.tops), go: [x1 - x, z1 - z, speed * (.85 + rnd() * .3)] }); };
  const trolley = (u, v) => { box(metal, '#aeb4ba', u, .12, v, .5, .05, .8); box(metal, '#aeb4ba', u, .12, v - .38, .45, .9, .04); box(solid, pick(['#7a3b2e', '#28435f', '#4b4f55', '#6a5a2c']), u, .18, v + .05, .42, .55, .3); };
  const suitcase = (u, v) => { const h = .5 + rnd() * .2; box(solid, pick(['#7a3b2e', '#28435f', '#33363b', '#6a5a2c', '#5b2a45', '#1f5c58']), u, 0, v, .38, h, .22); box(metal, '#6f767e', u, h, v, .2, .18, .03); };
  /** stanchions and tape: a zig-zag to wait in, with people in it */
  const queue = (u, v, w, rows, many) => { for (let r = 0; r <= rows; r++) { const q = v - r * 1.15, s = r % 2 ? .9 : -.9, a = u - w / 2 + (r === 0 || r === rows ? 0 : s), b = u + w / 2 + (r === 0 || r === rows ? 0 : s); for (let x = a; x <= b + .01; x += (b - a) / Math.max(1, Math.round((b - a) / 1.6))) { tube(metal, '#7d848c', x, 0, q, .16, .16, .03); tube(metal, '#c3c9cf', x, 0, q, .03, .03, 1); } box(solid, L.accent, (a + b) / 2, .9, q, b - a, .07, .015); }
    for (let i = 0; i < many; i++) { const r = Math.floor(i / many * rows), k = (i % Math.ceil(many / rows)) / Math.ceil(many / rows), dir = r % 2 ? -1 : 1, x = u + (k - .5) * (w - 1.2) * dir; if (rnd() < .15) continue; person(x, v - r * 1.15 - .58, dir, 0, pick(['idle', 'idle', 'phone', 'talk'])); if (rnd() < .6) suitcase(x - dir * .45, v - r * 1.15 - .58); } };

  /* ---------- the floor of the strip: a runner down the middle, edges, and stones set in it, in this city's colours */
  const lay = (col, u, v, w, d, y = .07, turn = 0) => { const [x, z] = at(u, v), g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2); if (turn) g.rotateY(turn); g.rotateY(ry); inlay.add(g.translate(x, y, z), col); };
  lay(L.line, 0, D / 2, 6.6, D - 2);
  for (const u of [-3.5, 3.5]) lay(L.accent, u, D / 2, .22, D - 2, .072);
  for (let v = 6; v < D - 1; v += 6) { for (const s of [-1, 1]) lay(L.line, s * (half + 3.5) / 2, v, half - 3.5, .14); lay(L.floor, 0, v, 1.1, 1.1, .072, Math.PI / 4); lay(L.accent, 0, v, .42, .42, .074, Math.PI / 4); }
  for (let v = 3; v < D - 1; v += 6) for (let u = 9; u < half - 1; u += 6) for (const s of [-1, 1]) lay(L.line, s * u, v, .6, .6, .07, Math.PI / 4);

  /* ---------- the departures board, high over your head */
  const board = departures(['MD', 'SW', 'TA', 'HL', 'VS']);
  { const y = Math.min(top - .6, 7), v = Math.min(12, D * .2), [x, z] = at(0, v), bm = new THREE.MeshBasicMaterial({ map: board, color: '#dddddd' }), b = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), bm); b.position.set(x, y - 1.3, z); b.rotation.y = ry + Math.PI; b.userData.own = true; group.add(b); box(metal, '#23272d', 0, y - 2.7, v + .08, 5.4, 2.8, .1); for (const s of [-2.3, 2.3]) box(metal, '#5d636b', s, y, v + .08, .07, top - y, .07); }
  await rest();

  /* ---------- check-in: two rows of desks with an aisle between, the bag belt behind them */
  const vc = Math.round(D * .27), letters = 'ABCD';
  let row = 0;
  for (const s of [-1, 1]) {
    const u0 = 4.2, u1 = Math.min(half - 2.5, 20), n = Math.max(2, Math.floor((u1 - u0) / 2.6)), mid = s * (u0 + n * 1.3), w = n * 2.6;
    for (let i = 0; i < n; i++) {
      const u = s * (u0 + i * 2.6 + 1.3);
      box(solid, L.desk, u, 0, vc, 1.75, 1.05, .8); box(metal, L.accent, u, 1.05, vc - .05, 1.85, .07, .95); box(solid, L.accent, u, .55, vc - .41, 1.75, .16, .02);
      box(metal, '#23272d', u + .45, 1.12, vc + .1, .46, .32, .05); box(metal, '#8d949c', u + 1.3, .05, vc + .1, .75, .28, .8);      // the screen, and the scale beside it
      if (rnd() < .55) suitcase(u + 1.3, vc + .1);
      person(u, vc + .8, 0, -1, 'idle', { top: L.accent });
      sign(`${letters[row]}${i + 1}  CHECK-IN`, u, 2.5, vc + 1.05, 1.7);
    }
    box(metal, '#3c4148', mid, 2.25, vc + 1.1, w, .52, .05); for (let i = 0; i <= n; i++) box(metal, '#6f767e', s * (u0 + i * 2.6), 0, vc + 1.1, .1, 2.3, .1);
    // the belt
    box(metal, '#9aa1a8', mid, 0, vc + 1.8, w + 1, .36, .9); box(solid, '#1e2124', mid, .36, vc + 1.8, w + 1, .04, .72); belts.push({ u0: mid - w / 2 - .3, u1: mid + w / 2 + .3, v: vc + 1.8, y: .58, speed: .5 * s, n: Math.max(3, n) });
    block(mid, vc + .9, w, 2.6, 1.3);
    queue(mid, vc - 1.1, w - .6, 2, Math.round(n * (mobile ? 1.8 : 3)));
    hung(s < 0 ? 'CHECK-IN  A' : 'CHECK-IN  B', s * (u0 + 2), vc - 5, 4, 4.4);
    row++;
  }
  await rest();

  /* ---------- security: a glass screen across, and lanes through it */
  const vs = Math.round(D * .5), lanes = half > 20 ? [-9, -3, 3, 9] : [-3.5, 3.5];
  { const edges = [-half, ...lanes.flatMap((u) => [u - 1.5, u + 1.5]), half]; for (let i = 0; i < edges.length; i += 2) { const a = edges[i], b = edges[i + 1]; if (b - a < .3) continue; const A = at(a, vs), B = at(b, vs); glassP.push(A[0], .1, A[1], B[0], .1, B[1], B[0], 2.4, B[1], A[0], .1, A[1], B[0], 2.4, B[1], A[0], 2.4, A[1]); box(metal, '#8d949c', (a + b) / 2, 2.4, vs, b - a, .07, .07); for (let u = a; u <= b + .01; u += Math.max(1.5, (b - a) / Math.max(1, Math.round((b - a) / 2.5)))) box(metal, '#8d949c', u, 0, vs, .07, 2.45, .07); wall(a, vs, b, vs, 2.4); } }
  lanes.forEach((u, i) => {
    // the arch you walk through, the scanner with its belt beside it, trays, two officers
    const a = u + .55, x = u - .75;
    for (const q of [-.5, .5]) box(metal, '#c3c9cf', a + q, 0, vs, .14, 2.2, .45); box(metal, '#c3c9cf', a, 2.2, vs, 1.14, .16, .45); box(glow, '#57e08a', a, 2.26, vs - .24, .3, .06, .02);
    box(solid, '#d9dcdf', x, .75, vs, .95, .75, 1.5); box(solid, '#23272d', x, .8, vs - .76, .7, .45, .03); box(metal, '#9aa1a8', x, 0, vs, .85, .72, 4.6); box(solid, '#1e2124', x, .72, vs, .7, .03, 4.6); box(metal, '#23272d', x - .45, 1.5, vs, .05, .35, .5);
    belts.push({ u: x, v0: vs - 2.2, v1: vs + 2.2, y: .8, speed: .3, n: 4, tray: true });
    block(x, vs, .95, 4.6, 1.5); wall(a - .57, vs - .2, a - .57, vs + .2, 2.3); wall(a + .57, vs - .2, a + .57, vs + .2, 2.3);
    person(x - .75, vs + .6, 1, -.3, 'work', { top: '#1f3a5c' }); person(a + .8, vs + .9, -.6, -1, 'idle', { top: '#1f3a5c' });
    if (u !== lanes[lanes.length >> 1]) for (let q = 0; q < (mobile ? 2 : 4); q++) { if (rnd() < .25) continue; person(a + (rnd() - .5) * .3, vs - 1.4 - q * .95, 0, 1, pick(['idle', 'idle', 'phone'])); if (rnd() < .4) suitcase(a + .4, vs - 1.4 - q * .95); }
    sign(`LANE ${i + 1}`, u, 2.85, vs - .1, 1.6);
  });
  hung('SECURITY  ·  ALL GATES', 0, vs - 1.2, 6, 4.3);
  await rest();

  /* ---------- the carousel: bags going round, people watching for theirs */
  if (half >= 20 && vc - 7 > 7) {
    const u = -(half - 8), v = Math.max(5.5, vc - 12.5), rx = 4.2, rz = 1.5;
    box(metal, '#9aa1a8', u, 0, v, rx * 2, .45, rz * 2); box(solid, '#1e2124', u, .45, v, rx * 2 - .2, .04, rz * 2 - .2); box(metal, '#c3c9cf', u, .45, v, rx * 2 - 2.4, .35, rz * 2 - 2); block(u, v, rx * 2, rz * 2, 1);
    belts.push({ loop: { u, v, a: rx - .65, b: rz - .55 }, y: .68, speed: .35, n: 9 });
    hung('BAGGAGE  1', u, v - rz - .4, 3.2, 3.6);
    for (let i = 0; i < (mobile ? 5 : 10); i++) { const t = i / 10 * Math.PI * 2 + .3, a = u + Math.cos(t) * (rx + .9), b = v + Math.sin(t) * (rz + .9); person(a, b, u - a, v - b, pick(['idle', 'phone', 'idle', 'talk'])); if (i % 3 === 0) trolley(a + .6, b); }
  }

  /* ---------- airside: shops down one side, a café down the other */
  const va = vs + 4, vg = D - 10, room = vg - va - 1;
  if (room > 6) {
    const n = Math.max(1, Math.min(3, Math.floor(room / 6))), len = room / n;
    for (let i = 0; i < n; i++) {
      const v = va + len * (i + .5), u = half - 2.2;
      // back wall, side walls, a lit name over the front, shelves with goods, a counter
      box(solid, '#e9e6df', half - .25, 0, v, .25, 3.6, len - .4); for (const s of [-1, 1]) box(solid, '#d6d2c9', u, 0, v + s * (len / 2 - .2), 3.9, 3.6, .18);
      box(metal, L.accent, half - 4.15, 2.9, v, .12, .8, len - .4); sign(L.shops[i % 3], half - 4.23, 3.3, v, Math.min(len - .8, 5), -1, 0);
      for (const y of [.55, 1.2, 1.85]) { box(metal, '#b9bfc6', half - .65, y, v, .55, .04, len - 1); for (let q = -len / 2 + .8; q < len / 2 - .7; q += .34) box(solid, pick([L.accent, '#d9a03a', '#3a6f9a', '#e9e6df', '#6a8f4a', '#a8433f', '#3b3f46']), half - .65, y + .04, v + q, .24, .16 + rnd() * .28, .2); }
      box(glow, '#fff1d6', half - 2.2, 3.55, v, 3.4, .05, .25);
      box(solid, '#cfc9be', half - 3.2, 0, v - len * .2, .8, 1, 1.8); box(metal, L.accent, half - 3.2, 1, v - len * .2, .9, .06, 1.9);
      person(half - 2.3, v - len * .2, -1, 0, 'idle', { top: L.accent }); person(half - 1.5, v + len * .2, 1, 0, pick(['idle', 'talk'])); if (rnd() < .7) person(half - 3.4, v + len * .22, 1, -.4, 'phone');
      block(half - 3.2, v - len * .2, .8, 1.8, 1.1); wall(half - 4.1, v - len / 2 + .2, half, v - len / 2 + .2, 3.6); wall(half - 4.1, v + len / 2 - .2, half, v + len / 2 - .2, 3.6); wall(half - .4, v - len / 2, half - .4, v + len / 2, 3.6);
    }
    // the café: a counter against the other side and small tables before it
    const u = -(half - 1.6), mid = (va + vg) / 2, w = Math.min(room - 1, 9);
    box(solid, L.desk, u, 0, mid, .9, 1.1, w); box(metal, L.accent, u + .05, 1.1, mid, 1.05, .07, w + .1); box(solid, '#2b2f35', -(half - .25), 0, mid, .25, 3.6, w + 1); box(metal, L.accent, u - .3, 2.9, mid, .12, .75, w);
    sign(L.cafe, u - .22, 3.28, mid, Math.min(w, 6), 1, 0); for (let q = -w / 2 + 1; q < w / 2 - .6; q += 1.7) { box(metal, '#c3c9cf', u, 1.17, mid + q, .4, .42, .5); person(u - .75, mid + q + .6, 1, 0, 'work', { top: '#2b2f35' }); } box(glow, '#ffd9a0', u + .46, .35, mid, .03, .08, w - .4); block(u, mid, .9, w, 1.2);
    for (let v = va + 1.2; v < vg - .6; v += 2.6) for (let c = 0; c < (half > 20 ? 3 : 2); c++) { const a = u + 3 + c * 2.5; tube(metal, '#5d636b', a, 0, v, .05, .05, .72); tube(solid, '#e9e3d6', a, .72, v, .45, .45, .05, 14); tube(metal, '#5d636b', a, 0, v, .25, .25, .03);
      for (const s of [-1, 1]) { box(solid, L.seat, a + s * .82, .42, v, .42, .06, .42); box(solid, L.seat, a + s * 1.02, .48, v, .05, .45, .42); box(metal, '#5d636b', a + s * .82, 0, v, .06, .42, .06); if (rnd() < (mobile ? .4 : .65)) person(a + s * .78, v, -s, 0, 'sit'); if (rnd() < .3) tube(solid, '#f4f1ea', a + s * .18, .77, v + .1, .05, .06, .11); } block(a, v, .9, .9, .9); }
  }
  await rest();

  /* ---------- the gates: rows of seats towards the windows and the planes, two desks with their numbers */
  { const gates = half > 20 ? [-half * .52, 0, half * .52] : [-half * .45, half * .45], many = mobile ? .45 : .6;
    gates.forEach((g, i) => {
      // the door to the aircraft
      for (const s of [-1.1, 1.1]) box(metal, '#5d636b', g + s, 0, D - 1.1, .18, 2.9, .18); box(metal, L.accent, g, 2.5, D - 1.1, 2.4, .55, .2); sign(`GATE ${'ABC'[i]}${i * 3 + 2}`, g, 2.78, D - 1.23, 2.3);
      box(solid, L.desk, g + 2, 0, D - 2.6, 1.1, 1.05, .6); box(metal, L.accent, g + 2, 1.05, D - 2.6, 1.2, .06, .7); box(metal, '#23272d', g + 2, 1.1, D - 2.5, .4, .3, .05); block(g + 2, D - 2.6, 1.1, .6, 1.2); person(g + 2, D - 1.9, -.3, -1, 'idle', { top: L.accent });
      for (let q = 0; q < 3; q++) if (rnd() < .7) person(g + (rnd() - .5) * .3, D - 2.7 - q * .85, 0, 1, pick(['idle', 'phone']));
      // seats either side of the way to the door
      const w = Math.min(4.2, half * .38);
      for (const s of [-1, 1]) for (let r = 0; r < 3; r++) { const v = D - 4.6 - r * 1.9, u = g + s * (1.5 + w / 2); if (v < vs + 3 || Math.abs(u) > half - 5 && r > 1) continue;
        box(metal, COMMON.frame, u, .34, v, w, .07, .1); for (const e of [-w / 2 + .15, w / 2 - .15]) { box(metal, COMMON.frame, u + e, 0, v, .08, .38, .5); }
        for (let k = 0; k < Math.floor(w / .65); k++) { const a = u - w / 2 + .35 + k * .65; box(solid, L.seat, a, .41, v + .02, .55, .07, .5); box(solid, L.seat, a, .5, v - .26, .55, .46, .07, 0); box(metal, COMMON.frame, a + .32, .5, v, .04, .18, .4); if (rnd() < many) person(a, v - .02, 0, 1, 'sit'); else if (rnd() < .2) suitcase(a, v + .1); }
        block(u, v, w, .55, .95); }
    });
    hung('GATES  →  BOARDING', 0, Math.min(D - 14, vs + 13), 5.5, 4.3);
  }

  /* ---------- people on their way */
  for (let i = 0; i < (mobile ? 5 : 12); i++) { const lane = [3.6, vc + 3.6, vc + 4.6, vs + 2][i % 4], s = i % 2 ? 1 : -1; walker(s * (half - 6), lane + rnd() * .8, -s * (half * 2 - 12) * (.6 + rnd() * .4), 0); }
  for (let i = 0; i < (mobile ? 4 : 10); i++) walker((i % 2 ? 2.4 : -2.4) + rnd() * .6, 3 + rnd() * 4, 0, Math.max(6, vs - 10) * (.6 + rnd() * .4), 1);
  for (let i = 0; i < (mobile ? 3 : 8); i++) walker((i % 2 ? 2 : -2) + rnd(), vs + 3, 0, Math.max(5, D - vs - 9), .95);

  /* ---------- what grows and hangs there: this city's own */
  const plant = (u, v) => {
    if (L.plant === 'palm') { tube(solid, '#b99a4a', u, 0, v, .6, .7, .6, 10); tube(solid, '#8a6a42', u, .6, v, .17, .13, 3.4); for (let k = 0; k < 7; k++) { const t = k * .9, [x, z] = at(u + Math.cos(t) * .9, v + Math.sin(t) * .9), g = new THREE.BoxGeometry(.38, .05, 2); g.translate(0, 0, .9); g.rotateX(.35); g.rotateY(Math.atan2(x - at(u, v)[0], z - at(u, v)[1])); solid.add(g.translate(at(u, v)[0], 4.1, at(u, v)[1]), k % 2 ? '#3f7a38' : '#55913f'); } }
    else if (L.plant === 'banana') { tube(solid, '#a4612f', u, 0, v, .45, .6, .6, 10); for (let k = 0; k < 6; k++) { const t = k * 1.1, [x, z] = at(u, v), g = new THREE.BoxGeometry(.5, .04, 1.5); g.translate(0, 0, .7); g.rotateX(-.8 - (k % 3) * .2); g.rotateY(t); solid.add(g.translate(x, .7 + (k % 3) * .35, z), k % 2 ? '#3f8a3c' : '#6fa84e'); } tube(solid, '#5b7a3a', u, .5, v, .08, .05, 1.2); }
    else if (L.plant === 'orchid') { box(solid, '#e9ecea', u, 0, v, 1.4, .55, 1.4); foliage(u, .85, v, .7, 40); foliage(u, 1.15, v, .55, 16, ['#d8486a', '#f2f0e8', '#8a4fb0']); }
    else { box(solid, '#4b5058', u, 0, v, 1.1, .6, 1.1); foliage(u, 1.05, v, .6, 70); }
    block(u, v, 1.2, 1.2, 1.4);
  };
  for (const u of [-half + 2, half - 2]) for (const v of [3, vs - 2.5]) plant(u, v);
  for (const u of [-6, 6]) plant(u, vs + 3.2);
  const cy = Math.min(top - 1.2, 7.8);
  if (L.ceil === 'slats') { for (let v = 4; v < D - 2; v += 2.2) { const w = half * 2 - 4; box(solid, v % 4.4 < 2.2 ? '#b98d58' : '#a47a48', 0, cy + Math.sin(v * .22) * .6, v, w, .12, .55); } for (let i = 0; i < 12; i++) { const u = (i % 4 - 1.5) * half * .45, v = 8 + Math.floor(i / 4) * D * .28; box(metal, '#6a6250', u, cy - 1.6, v, .03, 1.6, .03); tube(solid, '#a4612f', u, cy - 2.05, v, .22, .38, .45); foliage(u, cy - 1.6, v, .6, mobile ? 20 : 36); foliage(u, cy - 2.35, v, .42, mobile ? 8 : 16, undefined, 1.8); } }
  else if (L.ceil === 'gold') { for (let v = 8; v < D - 3; v += 9) for (const u of [-half * .62, half * .62]) { tube(metal, '#c8a54a', u, 0, v, .42, .34, top - .2, 12); tube(metal, '#e4c873', u, cy - .5, v, .34, 1.5, 1.1, 14); block(u, v, .8, .8, top); } for (let v = 6; v < D; v += 7) box(glow, '#ffe2a0', 0, cy + .4, v, half * 1.6, .05, .16); }
  else if (L.ceil === 'leaves') { for (let i = 0; i < (mobile ? 14 : 28); i++) { const u = (i % 2 ? 1 : -1) * (6 + rnd() * (half - 8)), v = 6 + (i + rnd()) / (mobile ? 14 : 28) * (D - 10), y = cy - .6 + rnd() * .9; box(metal, '#5b7a3a', u, y, v, .03, cy + 1.2 - y, .03); foliage(u, y, v, .8, 26); foliage(u, y - .8, v, .3, 8, undefined, 2.4); } for (let v = 9; v < D - 4; v += 12) box(glow, '#dff6ff', 0, cy + 1.2, v, half * 1.4, .05, .4); }
  else if (L.ceil === 'steel') { for (let v = 6; v < D - 2; v += 8) { box(metal, '#3a3f46', 0, cy, v, half * 2, .38, .22); box(metal, '#3a3f46', 0, cy + .9, v, half * 2, .16, .16); for (let u = -half + 2; u < half; u += 4) box(metal, '#3a3f46', u, cy + .3, v, .14, .65, .14); box(glow, '#fff4dd', 0, cy + .25, v + 4, half * 1.5, .04, .2); } }
  else { for (let v = 6; v < D - 2; v += 8) { for (let i = 0; i < 12; i++) { const a = -half + i * half / 6, b = a + half / 6, ya = cy - 1 + Math.sin(i / 12 * Math.PI) * 1.6, yb = cy - 1 + Math.sin((i + 1) / 12 * Math.PI) * 1.6, A = at(a, v), B = at(b, v), g = new THREE.BoxGeometry(Math.hypot(b - a, yb - ya) + .1, .22, .5); g.rotateZ(Math.atan2(yb - ya, b - a)); g.rotateY(Math.atan2(-(B[1] - A[1]), B[0] - A[0])); metal.add(g.translate((A[0] + B[0]) / 2, (ya + yb) / 2, (A[1] + B[1]) / 2), '#e9edf0'); } box(glow, '#fff4dd', 0, cy + .25, v + 4, half * 1.5, .04, .2); } }
  // one thing to remember the hall by, beside the way in
  { const u = Math.min(half - 5, 11), v = Math.max(5, vc - 12);
    if (L.feature === 'greenwall') { box(solid, '#5a4a36', u, 0, v, 7, 4.2, .5); for (let i = 0; i < 11; i++) for (let j = 0; j < 6; j++) foliage(u - 3.1 + i * .62, .45 + j * .68, v - .3, .4, mobile ? 5 : 9, ['#2f6b35', '#47883c', '#6fa84e', '#8ab85a']); block(u, v, 7, .8, 4); sign('NAMMA OORU · WELCOME', u, 4.6, v - .3, 6); }
    else if (L.feature === 'fountain') { tube(solid, '#e4d8bd', u, 0, v, 2.6, 2.6, .5, 20); tube(glow, '#5fc4d8', u, .5, v, 2.3, 2.3, .03, 20); tube(metal, '#c8a54a', u, .5, v, .35, .2, 1.4); tube(glow, '#bfeaff', u, 1.9, v, .06, .5, 1.6, 10); block(u, v, 4.6, 4.6, 1); for (const s of [-3.4, 3.4]) plant(u + s, v); }
    else if (L.feature === 'garden') { tube(solid, '#c9d2cc', u, 0, v, 3, 3, .55, 22); for (let i = 0; i < 20; i++) { const t = i * 2.4, r = .6 + (i % 5) * .45, q = i % 4 === 0; foliage(u + Math.cos(t) * r, .85 + (i % 3) * .2, v + Math.sin(t) * r, .5, mobile ? 10 : 20, q ? ['#d8486a', '#f2f0e8'] : undefined); } tube(solid, '#7a5a3a', u, .5, v, .2, .14, 3); for (let i = 0; i < 9; i++) foliage(u + Math.cos(i * 2.1) * .9, 3.4 + (i % 3) * .45, v + Math.sin(i * 2.1) * .9, .8, mobile ? 14 : 30); tube(glow, '#bfeaff', u + 1.9, .4, v, .25, .12, top - 1, 8); block(u, v, 5.6, 5.6, 1.2); }
    else { tube(metal, '#5d636b', u, 0, v, .12, .12, 3.4); const [x, z] = at(u, v); for (const s of [0, Math.PI]) { const g = new THREE.CylinderGeometry(.85, .85, .12, 24).rotateX(Math.PI / 2); g.rotateY(ry + s); metal.add(g.translate(x, 4.1, z), '#23272d'); } box(glow, '#f4f1e6', u, 3.5, v - .08, 1.2, 1.2, .02); box(solid, '#16181b', u, 4.08, v - .1, .06, .52, .02); box(solid, '#16181b', u + .18, 4.08, v - .1, .42, .06, .02); box(solid, L.accent, u, 0, v, 1.6, .45, 1.6); block(u, v, 1.6, 1.6, 4); } }
  await rest();

  /* ---------- make it */
  const mesh = (g, m) => { if (!g) return; const x = new THREE.Mesh(g, m); x.receiveShadow = true; x.matrixAutoUpdate = false; group.add(x); };
  mesh(inlay.done(), M.paint); mesh(solid.done(), M.solid); mesh(metal.done(), M.metal); mesh(glow.done(), M.glow);
  if (glassP.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glassP, 3)); g.computeVertexNormals(); mesh(g, M.glass); }
  group.add(signs.mesh());
  // what rides the belts: one set of boxes, moved each frame
  const rides = belts.flatMap((b) => Array.from({ length: b.n }, (_, i) => ({ b, k: (i + rnd() * .5) / b.n })));
  const cargo = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .7 }), rides.length); cargo.frustumCulled = false; cargo.userData.own = true; const C = new THREE.Color();
  rides.forEach((r, i) => cargo.setColorAt(i, C.set(r.b.tray ? '#6f7b87' : pick(['#7a3b2e', '#28435f', '#33363b', '#6a5a2c', '#5b2a45'])))); group.add(cargo);
  const o = new THREE.Object3D(); let time = 0;
  const roll = () => { rides.forEach((r, i) => { const b = r.b; let u, v, turn = 0, w = .55, h = .34, d = .38; if (b.loop) { const t = (r.k * 7 + time * b.speed / b.loop.a) % (Math.PI * 2); u = b.loop.u + Math.cos(t) * b.loop.a; v = b.loop.v + Math.sin(t) * b.loop.b; turn = Math.atan2(Math.sin(t) * b.loop.a, Math.cos(t) * b.loop.b); } else if (b.tray) { const k = (r.k + time * b.speed / (b.v1 - b.v0)) % 1; u = b.u; v = b.v0 + (b.v1 - b.v0) * k; w = .48; h = .14; d = .6; } else { const k = ((r.k + time * b.speed / (b.u1 - b.u0)) % 1 + 1) % 1; u = b.u0 + (b.u1 - b.u0) * k; v = b.v; } const [x, z] = at(u, v); o.position.set(x, b.y + h / 2 - .14, z); o.rotation.set(0, ry + turn, 0); o.scale.set(w, h, d); o.updateMatrix(); cargo.setMatrixAt(i, o.matrix); }); cargo.instanceMatrix.needsUpdate = true; };
  roll();
  /* the people */
  crowdData ||= loadCrowd().catch((e) => { crowdData = null; throw e; });
  const data = await crowdData, people = new THREE.Group(); people.name = 'hall people';
  const crowd = createCrowd({ group: people, mobile, night, data });
  for (const f of folk) { const [x, z] = at(f.u, f.v); crowd.add(sx + x, f.y + .06, sz + z, f.h, { act: f.act, go: f.go, top: f.top }); }
  await rest();
  const [cx, cz] = at(0, D / 2);
  return {
    group, people, walls, sx, sz, x: cx, z: cz, count: folk.length, style: L, spot: O, at, face,
    /** camera: the game's; me: where you are, in the world */
    update(dt, camera, me) { time += dt; if (dt) roll(); crowd.update(dt, camera, me.x, me.y || 0, me.z, 0, .75); },
    dispose() { crowd.dispose(); group.removeFromParent(); people.removeFromParent(); board.dispose(); group.traverse((q) => { if (q.isInstancedMesh) q.dispose(); q.geometry?.dispose(); if (q.userData.own) { q.material.map?.dispose(); q.material.dispose(); } }); },
  };
}
