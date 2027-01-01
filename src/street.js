// Everything that makes a street look used: parked cars, scanned street furniture, signs, wires, litter.
// All furniture shares one texture sheet and is one BatchedMesh; parked cars are a second; every flat print (signs, posters, litter) is a third.
// Nothing here moves. When the camera has gone a couple of metres the lists are looked over again: what is near is shown, and in which detail.
import { hasPics, pic } from './pics.js';
import { bytes } from './bytes.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { streetLevels, streetMaterial, contactShadow, FLEET } from './fleet.js';

const PI = Math.PI, KERB = .05, WALK = 4.4;
const LIM = {   // metres: how far things are drawn, where detail drops, and how near they must be to throw a shadow
  laptop: { small: 75, big: 190, print: 80, litter: 34, shade: 60, near: 13, mid: 42, car: 220, cast: 30, density: 1 },
  phone: { small: 38, big: 85, print: 42, litter: 14, shade: 30, near: 3.2, mid: 10, car: 95, cast: 11, density: .72 },
};
// fleet types by district, and how full the kerb is
const PARKED = {
  Meridian: [.62, ['wedge', 'gt', 'suv', 'sedan', 'muscle', 'suv', 'gt']], Saltgate: [.58, ['classic', 'van', 'rally', 'pickup', 'suv', 'muscle']], 'Customs Green': [.6, ['gt', 'suv', 'classic', 'wedge', 'muscle']],
  'Palmetto Mile': [.52, ['roadster', 'suv', 'wedge', 'muscle', 'classic', 'gt']], Ropeyard: [.44, ['van', 'pickup', 'muscle', 'rally', 'pickup']], 'Upper Calder': [.46, ['classic', 'suv', 'pickup', 'sedan', 'rally']],
};
const COAT = ['#d9d6cd', '#cfccc4', '#e2dfd8', '#a9abaa', '#8b8f92', '#26292c', '#1e2226', '#b8301c', '#8a1a18', '#1f4f86', '#1a6f8a', '#2f5a3e', '#d99a1c', '#e8c21c', '#d8641c', '#4fa39a', '#5b3a76', '#0f2a4a', '#c0b08c', '#6f9a3a'];
const FIRST = ['PEARL', 'TANNERY', 'HERON', 'CUTTER', 'MAGNOLIA', 'CALDER', 'ANCHOR', 'LARKSPUR', 'QUARRY', 'SALTMARSH', 'BRINE'], CROSS = ['NORTH LIGHT', 'ORCHARD', 'CHAPEL', 'EXCHANGE', 'FERRYMAN', 'NETMAKER', 'CUSTOMS', 'PALMETTO'];
const CAFE = [['THE LOW BOAT', '#23474d', '#f1e3c4'], ['CAFE MARISMA', '#8c3f2c', '#f5e8d2'], ['TIN CUP', '#e6d5ab', '#2f3a35'], ['HALF MOON BAR', '#1f2b3a', '#e8c987'], ['SALT & RYE', '#efe6d6', '#8c4a34'], ['DOCK 9 COFFEE', '#33453a', '#ecdcb8']];
const SHOP = [['KEYS CUT', '#d8b24a', '#2a241c'], ['PAWN', '#7b2f27', '#f3e4c8'], ['TAILOR', '#e9e1d0', '#2b3a46'], ['BAIT & ICE', '#2f6f86', '#f4efe2'], ['LAUNDRY', '#dfe7e4', '#2f6b74'], ['BARBER', '#f0e8da', '#a33b2c'], ['RADIO REPAIR', '#3b3f3a', '#e9d9a4'], ['BAKERY', '#caa06a', '#3a2417'], ['PHARMACY', '#e8ede4', '#2e6b48'], ['ROOMS', '#26343c', '#f0c77a']];
const POSTER = [['REGATTA', 'SATURDAY', '#2c5a68', '#f0dcae'], ['BRASS NIGHT', 'PIER HALL', '#a4432e', '#f7e7c6'], ['FISH FRY', 'ST. ODO\'S', '#e4c46c', '#3a2a1c'], ['LOST CAT', 'ASK AT ROOMS', '#ece6d8', '#2b2b2b'], ['VOTE MARLOW', 'HARBOUR WARD', '#dfe3e0', '#234a72'], ['TIDE TABLES', 'IN HERE', '#f2ead6', '#3a6b66'], ['BOXING', 'FRIDAY 8 PM', '#1f1d1c', '#e2b04a'], ['ROOM TO LET', 'TOP FLOOR', '#efe9da', '#7a2f2a']];
const MENU = [['TODAY', 'gumbo 9', 'fried okra 5', 'iced tea 3'], ['BREAKFAST', 'eggs & grits 7', 'coffee 2', 'pie 4'], ['OYSTERS', 'half dozen 11', 'dozen 19', 'cold beer 4'], ['COFFEE', 'black 2', 'milk 3', 'iced 3']];

function rngFrom(seed) {
  let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (a1, b) => a1 + (b - a1) * f(); f.i = (a1, b) => Math.floor(a1 + (b - a1 + 1) * f()); f.pick = (L) => L[Math.floor(f() * L.length)]; return f;
}

/* ------------------------------------------------------------ parts built in code, on the plain cell of the sheet */
const PLAIN = [.9375, .9375], LEAF = [.00195, .87695, .1211];                       // the leaf cell: u, v, size
function maker() {
  const P = [], N = [], U = [], C = [], I = [], c = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const v = (p, nr, uv, col, k = 1) => { P.push(...p); N.push(...nr); U.push(...(uv || PLAIN)); c.set(col); C.push(c.r * k, c.g * k, c.b * k); return P.length / 3 - 1; };
  const face = (pts, col, uvs, k = 1) => { a.set(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]); b.set(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]); n.crossVectors(a, b).normalize(); const i = pts.map((p, q) => v(p, [n.x, n.y, n.z], uvs?.[q], col, k)); for (let q = 1; q + 1 < i.length; q++) I.push(i[0], i[q], i[q + 1]); };
  const box = (x, y, z, w, h, d, col) => { const X = [x - w / 2, x + w / 2], Y = [y, y + h], Z = [z - d / 2, z + d / 2], p = (i, j, k) => [X[i], Y[j], Z[k]];
    face([p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], col); face([p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0)], col); face([p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1)], col); face([p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], col); face([p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)], col); face([p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], col); };
  // round bar between two points, smooth sides
  const bar = (p, q, r0, r1, col, seg = 7, cap = true) => { a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(); b.set(0, 1, 0); if (Math.abs(a.y) > .9) b.set(1, 0, 0); const s = b.clone().cross(a).normalize(), t = a.clone().cross(s), base = P.length / 3;
    for (let i = 0; i <= seg; i++) { const g = i / seg * PI * 2, x = s.x * Math.cos(g) + t.x * Math.sin(g), y = s.y * Math.cos(g) + t.y * Math.sin(g), z = s.z * Math.cos(g) + t.z * Math.sin(g); v([p[0] + x * r0, p[1] + y * r0, p[2] + z * r0], [x, y, z], null, col); v([q[0] + x * r1, q[1] + y * r1, q[2] + z * r1], [x, y, z], null, col); }
    for (let i = 0; i < seg; i++) { const k = base + i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    if (cap) face(Array.from({ length: seg }, (_, i) => { const g = i / seg * PI * 2; return [q[0] + (s.x * Math.cos(g) + t.x * Math.sin(g)) * r1, q[1] + (s.y * Math.cos(g) + t.y * Math.sin(g)) * r1, q[2] + (s.z * Math.cos(g) + t.z * Math.sin(g)) * r1]; }), col); };
  // one leaf, cut to the outline of the leaf in the picture so it needs no transparency
  const OUT = [[.235, .03], [.33, .2], [.4, .42], [.36, .57], [.232, .42], [.1, .57], [.05, .44], [.12, .2]];
  const leaf = (x, y, z, turn, rise, size, k) => { const ct = Math.cos(turn), st = Math.sin(turn), cr = Math.cos(rise), sr = Math.sin(rise), pt = ([u, w]) => { const s = (u - .232) * 2.1 * size, l = (.42 - w) * 2.1 * size, sag = -.5 * l * Math.abs(l) / size + Math.abs(s) * .35, f = l * cr - sag * sr, h = l * sr + sag * cr; return [x + st * f + ct * s, y + h, z + ct * f - st * s]; };
    const uv = OUT.map(([u, w]) => [LEAF[0] + u * LEAF[2], LEAF[1] + w * LEAF[2]]), p = OUT.map(pt), nr = [st * -sr * .6, .9, ct * -sr * .6], i = p.map((q, j) => v(q, nr, uv[j], '#ffffff', k)); for (let j = 0; j < 8; j++) if (j !== 4 && (j + 1) % 8 !== 4) I.push(i[4], i[j], i[(j + 1) % 8]); };
  const done = () => { const g = new THREE.BufferGeometry(); for (const [k, L, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(L, s)); g.setIndex(I); g.computeBoundingBox(); g.computeBoundingSphere(); return g; };
  return { v, face, box, bar, leaf, done, I };
}
const make = (f) => { const m = maker(); f(m); return m.done(); };
function builtParts() {
  const STEEL = '#8b8f8e', DARK = '#33383a', WOOD = '#6b5846', out = {};
  const bush = (n, seed, w, d, y, size) => make((m) => { const r = rngFrom(seed); for (let i = 0; i < n; i++) { const t = r() * PI * 2, e = r(); m.leaf(r.r(-w, w), y + e * .3, r.r(-d, d), t, r.r(-.2, 1.1) * (.4 + e), size * r.r(.7, 1.25), .62 + e * .5); } });
  out.bush = [bush(46, 3, .5, .13, .4, .24), bush(24, 3, .5, .13, .4, .32), bush(10, 3, .46, .1, .42, .5)];
  out.shrub = [bush(60, 8, .2, .2, .1, .3), bush(26, 8, .2, .2, .12, .42), bush(10, 8, .16, .16, .15, .62)];
  const tub = (seg) => make((m) => { m.bar([0, 0, 0], [0, .42, 0], .2, .27, '#a5694c', seg, false); m.bar([0, .36, 0], [0, .43, 0], .29, .29, '#b17555', seg, false); m.bar([0, .3, 0], [0, .38, 0], .26, .26, '#3d3025', seg); }); out.tub = [tub(14), tub(7)];
  const post = (h, r, seg) => make((m) => { m.bar([0, 0, 0], [0, h, 0], r, r, STEEL, seg); m.bar([0, 0, 0], [0, .06, 0], r * 2.2, r * 1.6, DARK, seg); });
  out.post = [post(2.75, .032, 8), post(2.75, .032, 4)]; out.signpost = [post(3.25, .04, 8), post(3.25, .04, 4)];
  const meter = (seg) => make((m) => { m.bar([0, 0, 0], [0, 1.08, 0], .034, .034, STEEL, seg); m.box(0, 1.06, 0, .15, .2, .11, '#565d60'); m.bar([0, 1.25, -.055], [0, 1.25, .055], .078, .078, '#565d60', seg + 3); m.bar([0, 1.25, .05], [0, 1.25, .06], .058, .058, '#c9d0cd', seg + 3); m.box(0, 1.1, .057, .05, .06, .006, '#1b1d1e'); }); out.meter = [meter(8), meter(4)];
  const news = (fine) => make((m) => { const W = '#ffffff'; m.box(0, .34, 0, .48, .72, .4, W); m.box(0, 1.05, .03, .5, .04, .46, W); for (const s of [-1, 1]) for (const q of [-1, 1]) m.box(s * .19, 0, q * .15, .045, .35, .045, DARK); if (!fine) return; m.box(0, .62, .203, .39, .36, .012, '#15191b'); m.box(0, .5, .21, .42, .025, .03, '#9da2a1'); m.box(.15, .4, .206, .1, .12, .02, '#9da2a1'); }); out.news = [news(true), news(false)];
  const sol = (seg, ribs) => make((m) => { m.bar([0, 0, 0], [0, 2.62, 0], .024, .022, '#8d7455', ribs ? 7 : 4, false); m.bar([0, 0, 0], [0, .07, 0], .27, .24, '#6d6a64', seg); m.bar([0, 2.6, 0], [0, 2.7, 0], .035, .01, '#8d7455', 5);
    const q = (i, r, y) => { const g = (i + .5) / seg * PI * 2; return [Math.cos(g) * r, y, Math.sin(g) * r]; };
    for (let i = 0; i < seg; i++) { const k = i % 2 ? .82 : 1; m.face([q(i, 1.28, 2.13), [0, 2.63, 0], q(i + 1, 1.28, 2.13)], '#ffffff', null, k); m.face([q(i, 1.28, 1.97), q(i, 1.28, 2.13), q(i + 1, 1.28, 2.13), q(i + 1, 1.28, 1.97)], '#ffffff', null, k * .95); m.face([q(i, 1.26, 2.12), q(i + 1, 1.26, 2.12), [0, 2.6, 0]], '#ffffff', null, .5); if (ribs) m.bar([0, 1.98, 0], q(i, .72, 2.32), .008, .008, '#8d7455', 3, false); } }); out.parasol = [sol(8, true), sol(8, false)];
  // canvas awning, 3.5 m wide, hung from y = 0, falling 0.62 over 1.45 m
  const awn = (n) => make((m) => { const W = 3.5, O = 1.45, D = -.62; for (let i = 0; i < n; i++) { const x0 = -W / 2 + W * i / n, x1 = x0 + W / n, k = i % 2 ? .62 : 1; m.face([[x0, D, O], [x1, D, O], [x1, 0, .03], [x0, 0, .03]], '#ffffff', null, k); m.face([[x0, D - .2, O], [x1, D - .2, O], [x1, D, O], [x0, D, O]], '#ffffff', null, k * .96); } m.face([[W / 2, D - .01, O], [-W / 2, D - .01, O], [-W / 2, -.02, .03], [W / 2, -.02, .03]], '#ffffff', null, .45);
    for (const s of [-1, 1]) { m.face(s > 0 ? [[W / 2, D, O], [W / 2, D, .03], [W / 2, 0, .03]] : [[-W / 2, D, .03], [-W / 2, D, O], [-W / 2, 0, .03]], '#ffffff', null, .85); m.bar([s * W / 2, D, O], [s * W / 2, D - .1, .03], .014, .014, DARK, 4, false); } }); out.awning = [awn(14), awn(7)];
  // timber pole: 8.6 m, cross arm along x
  const pole = (seg, fine, can) => make((m) => { m.bar([0, -.05, 0], [0, 8.6, 0], .15, .1, WOOD, seg); m.box(0, 7.9, .12, 2.2, .11, .09, '#5d4c3d'); m.box(0, 7.2, .12, 1.4, .1, .08, '#5d4c3d');
    for (const x of [-.95, -.45, .45, .95]) m.bar([x, 8, .12], [x, 8.17, .12], .035, .028, '#7d918c', fine ? 6 : 3);
    if (fine) { for (const s of [-1, 1]) m.bar([s * .6, 7.9, .15], [0, 7.45, .12], .015, .015, DARK, 4, false); for (let y = 2.6; y < 6.8; y += .45) m.bar([0, y, 0], [(Math.round(y / .45) % 2 ? .26 : -.26), y + .02, 0], .011, .011, DARK, 4); m.box(0, 1.55, .14, .16, .26, .03, '#c9b46a'); }
    if (can) { m.bar([0, 6.05, .42], [0, 6.95, .42], .24, .24, '#8d9491', seg + 3); m.box(0, 6.2, .2, .1, .6, .14, DARK); m.bar([.1, 6.95, .42], [.1, 7.12, .42], .03, .02, '#5a4438', 4); } });
  out.pole = [pole(9, true, false), pole(5, false, false)]; out.polecan = [pole(9, true, true), pole(5, false, true)];
  // sign board that sticks out from a wall: bracket at the wall, board along +z
  const blade = make((m) => { m.box(0, .36, .48, .03, .03, .96, DARK); m.box(0, -.35, .56, .06, .7, .8, '#3b3c3a'); m.box(0, .3, .04, .1, .16, .06, DARK); }); out.blade = [blade, blade];
  const dish = (n) => make((m) => { const c = '#c9c6bd', q = (i, r, z) => { const g = i / n * PI * 2; return [Math.cos(g) * r, Math.sin(g) * r + .3, z]; }; for (let i = 0; i < n; i++) { m.face([[0, .3, .2], q(i, .22, .22), q(i + 1, .22, .22)], c); m.face([q(i, .22, .22), q(i, .38, .3), q(i + 1, .38, .3), q(i + 1, .22, .22)], c); } m.bar([0, 0, 0], [0, .3, .2], .02, .02, STEEL, 4); m.bar([0, .02, .25], [0, .28, .62], .01, .01, STEEL, 4); m.box(0, .25, .62, .06, .07, .08, DARK); }); out.dish = [dish(12), dish(6)];
  // a town bicycle leaning a little, along x
  const bike = (seg, tube) => make((m) => { const F = '#ffffff', R = .33, wheel = (x) => { for (let i = 0; i < seg; i++) { const g = i / seg * PI * 2, h = (i + 1) / seg * PI * 2; m.bar([x + Math.cos(g) * R, R + Math.sin(g) * R, 0], [x + Math.cos(h) * R, R + Math.sin(h) * R, 0], .017, .017, '#222120', tube, false); if (i % 2 === 0) m.bar([x, R, 0], [x + Math.cos(g) * R, R + Math.sin(g) * R, 0], .0025, .0025, '#9a9c9b', 3, false); } m.bar([x, R, -.05], [x, R, .05], .02, .02, STEEL, 5); };
    wheel(-.52); wheel(.52); const A = [-.52, R, 0], B = [-.06, .29, 0], S = [-.2, .82, 0], H = [.36, .8, 0], T = [.33, .66, 0], X = [.52, R, 0]; for (const [p, q] of [[A, B], [B, S], [S, A], [S, H], [B, T], [H, X]]) m.bar(p, q, .016, .016, F, tube, false);
    m.bar([-.2, .82, 0], [-.23, .94, 0], .012, .012, STEEL, 4); m.box(-.25, .93, 0, .25, .05, .13, '#2b2320'); m.bar(H, [.33, .98, 0], .013, .013, STEEL, 4); m.bar([.33, .98, -.27], [.33, .98, .27], .012, .012, STEEL, 4); m.box(-.06, .19, .09, .03, .16, .03, STEEL); m.box(-.06, .34, -.09, .03, .06, .03, STEEL); m.bar([-.06, .29, -.03], [-.06, .29, .03], .08, .08, STEEL, 9); m.box(-.55, .72, 0, .4, .02, .14, DARK); }); out.bike = [bike(18, 5), bike(9, 3)];
  return out;
}

let kit = null;
/** the shared sheet, its material and every shape in its detail levels: geo[name] = [near, middle, far] */
export function loadKit(mobile = false, base = './assets/street/') {
  if (kit) return kit;
  return kit = (async () => {
    const L = new THREE.TextureLoader(), tail = mobile ? '_phone.jpg' : '.jpg';
    const sheet = async (k) => { if (hasPics()) try { return await pic('street_' + k, { srgb: k === 'd', repeat: false }); } catch (e) { console.warn('street sheet', e?.message || e); } return L.loadAsync(`${base}sheet_${k}${tail}`); };
    const [d, n, a, glb] = await Promise.all([...['d', 'n', 'a'].map(sheet), bytes(base + 'street.glb').then((b) => new GLTFLoader().parseAsync(b, base))]);
    d.colorSpace = THREE.SRGBColorSpace; for (const t of [d, n, a]) { t.flipY = false; t.anisotropy = 4; }
    const material = new THREE.MeshStandardMaterial({ map: d, normalMap: n, roughnessMap: a, metalnessMap: a, aoMap: a, roughness: 1, metalness: .4, vertexColors: true, side: THREE.DoubleSide });
    material.normalScale.set(1, 1); material.name = 'street sheet';
    const geo = builtParts(); glb.scene.updateMatrixWorld(true);
    glb.scene.traverse((o) => { if (!o.isMesh) return; const [name, l] = o.name.split('_'), g = new THREE.BufferGeometry(), src = o.geometry;
      for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const A = src.attributes[k], f = new Float32Array(A.count * s); for (let i = 0; i < A.count; i++) for (let c = 0; c < s; c++) f[i * s + c] = A.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, s)); }
      g.applyMatrix4(o.matrixWorld); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); g.setIndex(src.index); g.computeBoundingBox(); g.computeBoundingSphere(); (geo[name] || (geo[name] = []))[+l] = g; });
    geo.crate[2] = geo.crate[1]; geo.planter[2] = geo.planter[1];          // their lightest cut loses the shape
    return { geo, material };
  })();
}

/* ------------------------------------------------------------ prints: one picture for every sign, poster and scrap */
function drawPrints() {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), at = {}, r = rngFrom(41);
  const font = (px, w = 700) => `${w} ${px}px "Arial Narrow","Helvetica Neue Condensed","Liberation Sans Narrow",Arial,sans-serif`;
  const fit = (t, x, y, w, px, weight) => { do g.font = font(px--, weight); while (g.measureText(t).width > w && px > 6); g.fillText(t, x, y); };
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const cell = (k, x, y, w, h, f) => { g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(w, h); g.restore(); at[k] = [(x + 1) / S, 1 - (y + h - 1) / S, (w - 2) / S, (h - 2) / S]; };
  const grime = (w, h, n = 60, a = .12) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < .6 ? `rgba(70,52,34,${a * r()})` : `rgba(255,248,230,${a * r()})`; const s = 1 + r() * r() * 14; g.fillRect(r() * w, r() * h, s, s * (.4 + r() * 2)); } };
  [...FIRST.map((n) => n + ' ST'), ...CROSS.map((n) => n + ' AVE')].forEach((t, i) => cell('st' + i, i % 4 * 256, Math.floor(i / 4) * 52, 256, 52, (w, h) => { g.fillStyle = '#23504f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8e2d0'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#f0ead9'; fit(t, w / 2, h / 2 + 2, w - 30, 34); grime(w, h, 40, .16); }));
  [...CAFE, ...SHOP].forEach(([t, bg, fg], i) => cell('sg' + i, i % 8 * 128, 264 + Math.floor(i / 8) * 112, 128, 112, (w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.globalAlpha = .7; g.lineWidth = 2; g.strokeRect(6, 6, w - 12, h - 12); g.globalAlpha = 1; g.fillStyle = fg; const W = t.split(' '), L = W.length > 2 ? [W.slice(0, -1).join(' '), W[W.length - 1]] : W; L.forEach((q, k) => fit(q, w / 2, h / 2 + (k - (L.length - 1) / 2) * 34 + 2, w - 24, L.length > 1 ? 32 : 40)); grime(w, h, 50, .18); }));
  POSTER.forEach(([t, u, bg, fg], i) => cell('po' + i, i * 104, 496, 104, 152, (w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.globalAlpha = .85;
    if (i % 4 === 0) { g.beginPath(); g.moveTo(w * .5, 34); g.lineTo(w * .82, 88); g.lineTo(w * .5, 88); g.fill(); g.fillRect(w * .2, 94, w * .6, 5); } else if (i % 4 === 1) { for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(w * .5, 66, 34 - k * 5, 0, 7); g.globalAlpha = k % 2 ? 1 : .3; g.fill(); } } else if (i % 4 === 2) { g.beginPath(); g.ellipse(w * .47, 66, 30, 14, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(w * .72, 66); g.lineTo(w * .92, 52); g.lineTo(w * .92, 80); g.fill(); } else { g.beginPath(); g.arc(w / 2, 60, 20, 0, 7); g.fill(); g.beginPath(); g.ellipse(w / 2, 104, 32, 22, 0, PI, 0); g.fill(); }
    g.globalAlpha = 1; fit(t, w / 2, 17, w - 14, 24); fit(u, w / 2, h - 20, w - 16, 16, 600); grime(w, h, 70, .22); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(w * r.r(.3, .7), 0, 1, h); }));
  [['P', '2 HOUR', '#efece2', '#1f6b4a'], ['NO', 'STOPPING', '#efece2', '#a8301f'], ['P', 'PERMIT', '#efece2', '#234a72'], ['LOADING', 'ZONE', '#e6c14a', '#2a2620']].forEach(([a, b, bg, fg], i) => cell('pk' + i, 832 + i % 2 * 96, 496 + (i >> 1) * 128, 96, 128, (w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = fg; fit(a, w / 2, h * .4, w - 24, 62); fit(b, w / 2, h * .76, w - 20, 24); grime(w, h, 40, .2); }));
  MENU.forEach((L, i) => cell('me' + i, i * 128, 652, 128, 176, (w, h) => { g.fillStyle = '#26282a'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.05)'; for (let k = 0; k < 9; k++) g.fillRect(r() * w, r() * h, 60, 12); g.fillStyle = '#ece8dc'; g.font = 'italic 700 23px Georgia,serif'; g.fillText(L[0], w / 2, 28); g.fillRect(24, 44, w - 48, 1.5); g.font = 'italic 17px Georgia,serif'; L.slice(1).forEach((t, k) => { g.fillStyle = ['#ecd9a2', '#e9e6dc', '#bcd8d2'][k]; g.fillText(t, w / 2, 72 + k * 32); }); }));
  ['THE CALDER POST', 'GULF LEDGER'].forEach((t, i) => cell('nw' + i, 512 + i * 128, 652, 128, 112, (w, h) => { g.fillStyle = '#ddd6c4'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2826'; fit(t, w / 2, 15, w - 12, 20); g.fillRect(6, 27, w - 12, 1.5); g.fillStyle = '#8b8577'; g.fillRect(8, 34, 62, 44); g.fillStyle = 'rgba(42,40,38,.55)'; for (let k = 0; k < 11; k++) { g.fillRect(76, 35 + k * 6.4, 44 - r() * 10, 2.4); if (k > 6) g.fillRect(8, 42 + k * 6, 60 - r() * 12, 2.4); } }));
  // litter, cut out: papers, cups, leaves, a flattened carton
  for (let i = 0; i < 8; i++) cell('li' + i, i * 96, 832, 96, 96, (w, h) => { g.translate(w / 2, h / 2); const blob = (rx, ry, n, j) => { g.beginPath(); for (let k = 0; k < n; k++) { const a = k / n * PI * 2, q = 1 - r() * j; g.lineTo(Math.cos(a) * rx * q, Math.sin(a) * ry * q); } g.closePath(); g.fill(); };
    if (i < 3) { g.fillStyle = ['#d9d3c4', '#cfc6ae', '#e2dfd6'][i]; blob(38, 30, 7, .3); g.fillStyle = 'rgba(60,50,40,.35)'; for (let k = 0; k < 6; k++) g.fillRect(-22, -14 + k * 5, 40 - r() * 14, 1.6); g.strokeStyle = 'rgba(70,60,48,.4)'; g.beginPath(); g.moveTo(-30, -10); g.lineTo(26, 14); g.stroke(); }
    else if (i === 3) { g.fillStyle = '#e8e4da'; g.beginPath(); g.moveTo(-32, -11); g.lineTo(22, -16); g.lineTo(22, 16); g.lineTo(-32, 11); g.fill(); g.fillStyle = '#9a4a36'; g.fillRect(-14, -13, 20, 26); g.fillStyle = '#cfcabd'; g.beginPath(); g.ellipse(22, 0, 6, 16, 0, 0, 7); g.fill(); }
    else if (i < 7) { for (let k = 0; k < 9; k++) { g.save(); g.translate(r.r(-32, 32), r.r(-32, 32)); g.rotate(r() * 6); g.fillStyle = r.pick(['#8a6a35', '#a5813f', '#6f5a30', '#7f7a3c', '#94552e']); g.beginPath(); g.ellipse(0, 0, 11, 4.6, 0, 0, 7); g.fill(); g.restore(); } }
    else { g.fillStyle = '#a98a5e'; g.fillRect(-40, -26, 80, 52); g.fillStyle = 'rgba(80,58,34,.5)'; g.fillRect(-40, -2, 80, 2); g.fillRect(-14, -26, 2, 52); g.fillRect(14, -26, 2, 52); } });
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.name = 'street prints'; return { map, at };
}

/* ------------------------------------------------------------ what the finished city looks like, read back from its meshes */
function survey(group) {
  const seen = new Set(), walls = [], over = new Set(), key = (x, y, z) => `${Math.floor(x / 1.2)},${Math.floor(y / 1.2)},${Math.floor(z / 1.2)}`;
  const WALL = new Set(['shop', 'old', 'punch', 'band', 'brick', 'hotel', 'plain']);
  for (const m of group.children) {
    if (!m.isMesh || m.isInstancedMesh) continue; const A = m.geometry.attributes.position; if (!A || seen.has(A)) continue; const p = A.array;
    if (m.name === 'solid' || m.name === 'rail') { seen.add(A); for (let i = 0; i < A.count; i++) { const y = p[i * 3 + 1]; if (y > 2 && y < 26) over.add(key(p[i * 3], y, p[i * 3 + 2])); } continue; }
    if (!WALL.has(m.name)) continue; seen.add(A); const U = m.geometry.attributes.uv;
    for (let i = 0; i + 3 < A.count; i++) {              // walls were laid as quads: right foot, left foot, left top, right top
      const a = i * 3, y0 = p[a + 1], y1 = p[a + 7]; if (y1 - y0 < 2 || p[a + 4] !== y0 || p[a + 10] !== y1 || p[a] !== p[a + 9] || p[a + 2] !== p[a + 11] || p[a + 3] !== p[a + 6] || p[a + 5] !== p[a + 8]) continue;
      const dx = p[a] - p[a + 3], dz = p[a + 2] - p[a + 5], L = Math.hypot(dx, dz); if (L > 2.4 && y0 < 30) walls.push({ m: m.name, x: p[a], z: p[a + 2], ux: -dx / L, uz: -dz / L, L, nx: dz / L, nz: -dx / L, y0, y1, u0: U.getX(i), u1: U.getX(i + 1) });
      i += 3;
    }
  }
  return { walls, busy: (x, y, z, r = 1) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) if (over.has(key(x + i * .8, y + j * .8, z + k * .8))) return true; return false; } };
}

export function createStreet({ scene, city, mobile = false, quality = 1, life = null } = {}) {
  const Q = mobile ? LIM.phone : LIM.laptop, dens = Q.density * quality, rng = rngFrom(7781), group = new THREE.Group(); group.name = 'street'; group.matrixAutoUpdate = false; city.group.add(group);
  const items = [], cars = [], prints = [], blobs = [], wires = [], { walls, busy } = survey(city.group);

  /* ---------- solid things: turned boxes on a grid, answered together with the city's own */
  const CS = 8, grid = new Map(), cityCircle = city.resolveCircle, cityLow = city.lowAt, id = (i, j) => (i + 512) * 1024 + j + 512;
  function solid(x, z, w, d, h, tall = 1, r = .06) {
    const b = { x, z, w: w / 2, d: d / 2, s: Math.sin(h), c: Math.cos(h), r: Math.min(r, w / 2, d / 2), tall, dead: false }, R = Math.hypot(w, d) / 2 + .6;
    for (let i = Math.floor((x - R) / CS); i <= Math.floor((x + R) / CS); i++) for (let j = Math.floor((z - R) / CS); j <= Math.floor((z + R) / CS); j++) { const k = id(i, j), L = grid.get(k); L ? L.push(b) : grid.set(k, [b]); }
    return b;
  }
  const push = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
  function mine(x, z, r, minTall = 0) {
    push.hit = false; push.nx = push.nz = 0;
    for (let pass = 0; pass < 3; pass++) {
      let best = 1e-5, bx = 0, bz = 0; const i0 = Math.floor((x - r) / CS), i1 = Math.floor((x + r) / CS), j0 = Math.floor((z - r) / CS), j1 = Math.floor((z + r) / CS);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const L = grid.get(id(i, j)); if (!L) continue;
        for (let k = 0; k < L.length; k++) { const b = L[k]; if (b.dead || b.tall < minTall || (minTall && b.w < .4)) continue; const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, qx = Math.abs(lx) - b.w + b.r, qz = Math.abs(lz) - b.d + b.r; if (qx > b.r + r || qz > b.r + r) continue;
          const sx = lx < 0 ? -1 : 1, sz = lz < 0 ? -1 : 1; let d, ax = 0, az = 0; if (qx > 0 && qz > 0) { d = Math.hypot(qx, qz) || 1; ax = sx * qx / d; az = sz * qz / d; } else if (qx > qz) { d = qx; ax = sx; } else { d = qz; az = sz; }
          const pen = b.r + r - d; if (pen > best) { best = pen; bx = ax * b.c + az * b.s; bz = az * b.c - ax * b.s; } } }
      if (best <= 1e-5) break; x += bx * (best + 1e-4); z += bz * (best + 1e-4); push.hit = true; push.nx += bx; push.nz += bz;
    }
    push.x = x; push.z = z; if (push.hit) { const l = Math.hypot(push.nx, push.nz); if (l > 1e-6) { push.nx /= l; push.nz /= l; } } return push;
  }
  const both = (minTall) => (x, z, r) => { const a = cityCircle(x, z, r), m = mine(a.x, a.z, r, minTall); if (!m.hit) return a; const o = { x: m.x, z: m.z, hit: true, nx: a.hit ? a.nx + m.nx : m.nx, nz: a.hit ? a.nz + m.nz : m.nz }, l = Math.hypot(o.nx, o.nz); if (l > 1e-6) { o.nx /= l; o.nz /= l; } if (a.hit) return o; const b = cityCircle(o.x, o.z, r); if (b.hit) { o.x = b.x; o.z = b.z; } return o; };
  const resolve = city.resolveCircle = both(0), clip = both(1.6);      // clip: for the camera, which looks over low things and past poles
  city.lowAt = (x, z) => { const h = cityLow?.(x, z) || 0; if (h) return h; const L = grid.get(id(Math.floor(x / CS), Math.floor(z / CS))); if (L) for (const b of L) { if (b.dead || b.tall > 1.15 || b.tall < .3) continue; const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.c - dz * b.s) < b.w + .35 && Math.abs(dx * b.s + dz * b.c) < b.d + .35) return b.tall; } return 0; };

  /* ---------- keep-out: doors, the start, job marks */
  const { spawn, nodes } = city, keep = [[spawn.player.x, spawn.player.z, 7], [spawn.car.x, spawn.car.z, 7.5], [-96, 155.6, 7.5], [27, 79, 3]];
  for (const d of city.doors || []) keep.push([d.x, d.z, 3.6], [d.x + Math.sin(d.h) * 4, d.z + Math.cos(d.h) * 4, 3.2]);
  const marks = []; for (const n of nodes) marks.push([n.x + 3.4, n.z + 20], [n.x + 24, n.z + 4]);
  const kept = (x, z, r = 0) => keep.some(([a, b, q]) => (a - x) ** 2 + (b - z) ** 2 < (q + r) ** 2);

  /* ---------- adding one thing */
  // w, d footprint · tall · big: seen from further · brk: breaks when a car hits it · shade: size of the soft patch under it
  const K = {
    hydrant: { w: .3, d: .3, tall: .8, brk: 'post' }, bin: { w: .6, d: .56, tall: .91, brk: 'loose' }, bench: { w: 2.45, d: .66, tall: .87, brk: 'heavy' }, cafe: { w: 1.7, d: .72, tall: .8, brk: 'loose' }, planter: { w: 1.25, d: .46, tall: .75, brk: 'heavy' }, bush: { w: 0, tall: 0 }, shrub: { w: 0, tall: 0 }, tub: { w: .52, d: .52, tall: .6, brk: 'loose' },
    aircon: { w: 0 }, barrier: { w: 1.57, d: .42, tall: 1.1, big: 1 }, boxone: { w: .52, d: .43, tall: 1.12 }, boxtwo: { w: .92, d: .43, tall: 1.12 }, cover: { w: 1.8, d: 4.4, tall: 1.4, big: 1 }, carton: { w: .4, d: .52, tall: .34, brk: 'light' }, bag: { w: .5, d: .44, tall: .5, brk: 'light' }, barrel: { w: .64, d: .64, tall: .93, brk: 'loose' }, crate: { w: .5, d: .4, tall: .25, brk: 'light' },
    chair: { w: .6, d: .6, tall: .8, brk: 'light' }, board: { w: .9, d: .66, tall: 1.3, brk: 'light' }, tyre: { w: .6, d: .6, tall: .3, brk: 'light' }, lamp: { w: 0 }, escape: { w: 0, big: 1 }, post: { w: .1, d: .1, tall: 2.7, brk: 'post' }, signpost: { w: .12, d: .12, tall: 3.2, brk: 'post' }, meter: { w: .14, d: .14, tall: 1.3, brk: 'post' }, news: { w: .5, d: .42, tall: 1.1, brk: 'loose' }, parasol: { w: .12, d: .12, tall: 2.4, brk: 'loose', big: 1 }, awning: { w: 0, big: 1 }, pole: { w: .3, d: .3, tall: 8, big: 1 }, polecan: { w: .3, d: .3, tall: 8, big: 1 }, blade: { w: 0 }, dish: { w: 0 }, bike: { w: 1.6, d: .3, tall: 1, brk: 'light' },
  };
  const add = (t, x, y, z, h = 0, { s = 1, tint = null, rx = 0, block = true, shade = true } = {}) => {
    const k = K[t], o = { t, x, y, z, h, s, tint, rx, big: !!k.big, lod: -1, gone: false, prints: [], ids: null }; items.push(o);
    if (k.w && y < .5) { if (block) { o.box = solid(x, z, k.w * s, k.d * s, h, k.tall * s, Math.min(k.w, k.d) * .3); if (k.brk) o.brk = k.brk; } if (shade) blobs.push({ x, y, z, h, w: k.w * s * 1.5 + .12, d: k.d * s * 1.5 + .12, own: o }); }
    return o;
  };
  const print = (k, x, y, z, h, w, t, own = null, rx = 0, tint = null) => { const o = { k, x, y, z, h, w, t, rx, own, tint, floor: rx !== 0 }; prints.push(o); return o; };
  const litter = (x, z, y = KERB) => print('li' + rng.i(0, 7), x, y + .012, z, rng() * PI * 2, rng.r(.16, .34), rng.r(.16, .34), null, -PI / 2);
  const clear = (x, z, r, pad = 0) => !resolve(x, z, r).hit && !kept(x, z, pad);

  /* ---------- roads: every stretch between two junctions, seen from each kerb */
  const spans = [], hw = (n, alongX) => (alongX ? (n.x === 14 ? 9 : 7) : (n.z === 150 ? 9 : 7));    // half road crossed when travelling along x / along z
  for (const [al, ac] of [['x', 'z'], ['z', 'x']]) { const lines = new Map(); for (const n of nodes) { if (!lines.has(n[ac])) lines.set(n[ac], []); lines.get(n[ac]).push(n); }
    for (const L of lines.values()) { L.sort((a, b) => a[al] - b[al]); for (let k = 1; k < L.length; k++) { const A = L[k - 1], B = L[k]; if (![.25, .5, .75].every((t) => city.surfaceAt(A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t) === 'asphalt')) continue;
      const v = al === 'z', half = v ? (A.x === 14 ? 9 : 7) : (A.z === 150 ? 9 : 7), a = A[al] + hw(A, !v), b = B[al] - hw(B, !v); spans.push({ v, c: A[ac], half, a, b, A, B, place: city.districtAt(v ? A.x + 12 : (a + b) / 2, v ? (a + b) / 2 : A.z - 12) }); } } }
  // side: -1 or 1; t metres along; d metres in from the kerb (negative = in the road). h: facing the road
  const spot = (S, side, t, d) => (S.v ? { x: S.c + side * (S.half + d), z: t, h: -side * PI / 2 } : { x: t, z: S.c + side * (S.half + d), h: side > 0 ? PI : 0 });

  const lived = (life?.cars || []).filter((c) => !c.moving);
  function park() {
    for (const S of spans) for (const side of [-1, 1]) {
      const [fill, types] = PARKED[S.place] || PARKED['Upper Calder'], wide = S.half > 8, len = S.b - S.a - 16, n = Math.max(1, Math.round(len / 12)) * 2, bay = len / n;
      if (S.place === 'Palmetto Mile' && wide && side > 0 && S.c !== 150) continue;
      const way = S.v ? (side < 0 ? 0 : PI) : (side > 0 ? PI / 2 : -PI / 2);           // facing the way that side drives
      let run = rng();
      for (let k = 0; k < n; k++) {
        run = run * .45 + rng() * .55; if (run > fill * (wide ? .72 : 1.02)) continue;       // neighbours tend to be full together
        const type = rng.pick(types), F = FLEET[type].size, t = S.a + 8 + (k + .5) * bay + rng.r(-.3, .3), p = spot(S, side, t, -1.3 + rng.r(-.09, .09)), covered = rng() < .035;
        if (Math.abs(F.z) > bay - .5 && rng() < .5) continue;
        if (marks.some(([mx, mz]) => (S.v ? Math.abs(mx - p.x) < 4.8 && Math.abs(mz - p.z) < 5.9 : Math.abs(mz - p.z) < 4.8 && Math.abs(mx - p.x) < 5.9))) continue;
        if (kept(p.x, p.z, 2.2) || lived.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 6.2)) continue;
        const h = way + rng.r(-.02, .02) + (rng() < .1 ? PI : 0), s = Math.sin(h), c = Math.cos(h); if ([-1.4, 0, 1.4].some((e) => resolve(p.x + s * e, p.z + c * e, .85).hit)) continue;
        if (covered) { add('cover', p.x, 0, p.z, h, { shade: false, tint: rng.pick(['#ffffff', '#d8d2c4', '#c9d4d6']) }); blobs.push({ x: p.x, y: 0, z: p.z, h, w: 2.5, d: 5.1, own: null }); continue; }
        const box = solid(p.x, p.z, F.x - .1, F.z - .06, h, F.y, .35), own = { type, x: p.x, z: p.z, h, box, color: rng.pick(type === 'van' ? COAT.slice(0, 6) : COAT), lod: -1, id: -1, live: null }; cars.push(own);
        blobs.push({ x: p.x, y: 0, z: p.z, h, w: F.x * 1.28, d: F.z * 1.13, own });
        if (rng() < .5) litter(p.x + rng.r(-.8, .8), p.z + rng.r(-2, 2), 0);
      }
    }
  }

  /* ---------- the strip between kerb and walking line */
  const KERBSIDE = {
    Meridian: ['meter', 'meter', 'meter', 'news', 'bin', 'bench', 'boxtwo', 'planter', 'park', 'bike', '', ''], Saltgate: ['bag', 'bin', 'park', 'bench', 'boxone', 'news', 'bike', 'crates', '', '', '', ''], 'Customs Green': ['bench', 'bin', 'news', 'park', 'planter', 'bike', 'boxone', '', '', ''],
    'Palmetto Mile': ['bench', 'bin', 'planter', 'park', 'news', 'bike', 'meter', '', '', ''], Ropeyard: ['barrier', 'barrels', 'tyres', 'crates', 'bag', 'boxtwo', 'park', '', '', '', '', ''], 'Upper Calder': ['bin', 'boxone', 'park', 'bench', 'bag', 'bike', '', '', '', '', ''],
  };
  const NEWS = ['#a33b2c', '#2f5f78', '#c99a3a', '#3f6b52'], BIKE = ['#2f5f6b', '#8c3b2e', '#3a3d3f', '#c9b98f', '#4f6b48'];
  function kerbThing(kind, S, side, t) {
    const p = spot(S, side, t, .72), j = rng.r(-.06, .06), go = (r) => clear(p.x, p.z, r, .4), off = (dt, dd = 0) => spot(S, side, t + dt, .72 + dd), along = S.v ? PI / 2 : 0;
    if (kind === 'meter') { const q = spot(S, side, t, .42); if (clear(q.x, q.z, .3)) add('meter', q.x, KERB, q.z, q.h + PI + j); }
    else if (kind === 'park') { const q = spot(S, side, t, .45); if (!clear(q.x, q.z, .3)) return; const o = add('post', q.x, KERB, q.z, q.h), h = S.v ? 0 : PI / 2, k = 'pk' + (S.place === 'Ropeyard' ? 3 : rng.i(0, 2)); for (const e of [0, PI]) o.prints.push(print(k, q.x + Math.sin(h + e) * .038, 2.42, q.z + Math.cos(h + e) * .038, h + e, .32, .43, o)); }
    else if (kind === 'news') { const n = rng.i(1, 3); if (!go(.35 + n * .22)) return; for (let i = 0; i < n; i++) { const q = off((i - (n - 1) / 2) * .56), h = q.h + PI + rng.r(-.05, .05), o = add('news', q.x, KERB, q.z, h, { tint: rng.pick(NEWS) }); o.prints.push(print('nw' + rng.i(0, 1), q.x + Math.sin(h) * .212, KERB + .8, q.z + Math.cos(h) * .212, h, .36, .31, o)); } litter(p.x + rng.r(-1, 1), p.z + rng.r(-1, 1)); }
    else if (kind === 'bin') { if (!go(.45)) return; add('bin', p.x, KERB, p.z, rng() * 6); if (rng() < .5) { const q = off(.62); if (clear(q.x, q.z, .24)) add('bag', q.x, KERB, q.z, rng() * 6, { s: rng.r(.8, 1) }); } for (let i = 0; i < 3; i++) litter(p.x + rng.r(-.9, .9), p.z + rng.r(-.9, .9)); }
    else if (kind === 'bench') { if (go(1.25)) add('bench', p.x, KERB, p.z, p.h + PI); }
    else if (kind === 'planter') { if (!go(.7)) return; add('planter', p.x, KERB, p.z, p.h); add('bush', p.x, KERB, p.z, p.h + (rng() < .5 ? PI : 0), { tint: rng.pick(['#ffffff', '#dfe6c8', '#c8d2b0']) }); }
    else if (kind === 'boxone' || kind === 'boxtwo') { if (!go(.6)) return; const o = add(kind, p.x, KERB, p.z, p.h + PI, { s: 1.15 }); if (rng() < .5) { const s = kind === 'boxone' ? .31 : .54; for (const e of [-1, 1]) if (rng() < .6) print('po' + rng.i(0, 7), p.x + (S.v ? 0 : e * s), KERB + .72, p.z + (S.v ? e * s : 0), S.v ? (e > 0 ? 0 : PI) : e * PI / 2, .34, .5, o); } }
    else if (kind === 'bike') { if (go(.7)) { add('bike', p.x, KERB, p.z, along + rng.r(-.12, .12), { tint: rng.pick(BIKE), rx: rng.r(-.1, .1) }); } }
    else if (kind === 'bag') { const n = rng.i(2, 5); if (!go(.7)) return; for (let i = 0; i < n; i++) { const q = off(rng.r(-.75, .75), rng.r(-.2, .22)); if (clear(q.x, q.z, .16)) add('bag', q.x, KERB, q.z, rng() * 6, { s: rng.r(.75, 1.1) }); } if (rng() < .6) { const q = off(1.15); if (clear(q.x, q.z, .28)) add('carton', q.x, KERB, q.z, rng() * 6, { s: 1.2 }); } for (let i = 0; i < 4; i++) litter(p.x + rng.r(-1.4, 1.4), p.z + rng.r(-1.4, 1.4)); }
    else if (kind === 'crates') { if (go(.7)) stack(p.x, p.z, p.h, rng.i(2, 4)); }
    else if (kind === 'barrels') { const n = rng.i(1, 3); if (!go(.8)) return; for (let i = 0; i < n; i++) { const q = off((i - (n - 1) / 2) * .72, rng.r(-.08, .08)); add('barrel', q.x, KERB, q.z, rng() * 6, { tint: rng.pick(['#ffffff', '#d7a18a', '#b9c4a8', '#ffffff']) }); } }
    else if (kind === 'tyres') { if (!go(.6)) return; const n = rng.i(2, 4); for (let i = 0; i < n; i++) add('tyre', p.x + rng.r(-.04, .04), KERB + i * .16, p.z + rng.r(-.04, .04), rng() * 6, { block: i === 0, shade: i === 0 }).under = i; }
    else if (kind === 'barrier') { const n = rng.i(1, 3); if (!go(.9 + (n - 1) * .8)) return; for (let i = 0; i < n; i++) { const q = off((i - (n - 1) / 2) * 1.68, rng.r(-.06, .06)); add('barrier', q.x, KERB, q.z, q.h + rng.r(-.05, .05)); } }
  }
  function stack(x, z, h, n) { const tint = () => rng.pick(['#c98f2e', '#b8452f', '#3f7285', '#4b7a55', '#c9c4b6']); let hgt = 0; for (let i = 0; i < n; i++) { add('crate', x + rng.r(-.03, .03), KERB + hgt, z + rng.r(-.03, .03), h + rng.r(-.12, .12), { tint: tint(), block: i === 0, shade: i === 0 }); hgt += .235; } }

  function kerbs() {
    for (const S of spans) for (const side of [-1, 1]) {
      const list = KERBSIDE[S.place] || KERBSIDE['Upper Calder'], sea = S.c === 150 && !S.v && side > 0; if (sea) continue;
      let hyd = S.a + rng.r(14, 30);
      for (let t = S.a + 8; t < S.b - 8; t += rng.r(4.6, 8.2) / dens) { if (t > hyd) { const q = spot(S, side, t, .6); if (clear(q.x, q.z, .35)) { add('hydrant', q.x, KERB, q.z, q.h); hyd = t + rng.r(60, 90); continue; } } const k = rng.pick(list); if (k) kerbThing(k, S, side, t); }
      for (let t = S.a + 4; t < S.b - 4; t += rng.r(2.6, 9)) { const q = spot(S, side, t, rng() < .7 ? rng.r(-.5, -.12) : rng.r(.2, 4)); litter(q.x, q.z, city.surfaceAt(q.x, q.z) === 'asphalt' ? 0 : KERB); }
      const q = spot(S, side, side < 0 ? S.a + 6.6 : S.b - 6.6, .8); if (clear(q.x, q.z, .4)) { add('bin', q.x, KERB, q.z, rng() * 6); litter(q.x + .5, q.z - .4); }
    }
    // street names on the two corners the signals leave free
    for (const n of nodes) { const xi = XS.indexOf(n.x), zi = ZS.indexOf(n.z), a = hw(n, true) + 1.7, b = hw(n, false) + 1.7; if (xi < 0 || zi < 0) continue;
      for (const [sx, sz] of [[1, 1], [-1, -1]]) { const x = n.x + sx * a, z = n.z + sz * b; if (city.surfaceAt(x, z) === 'asphalt' || z > 160 || !clear(x, z, .25)) continue; const o = add('signpost', x, KERB, z, 0);
        for (const [k, h, y] of [['st' + (11 + zi), 0, 3.0], ['st' + xi, PI / 2, 3.22]]) for (const e of [0, PI]) o.prints.push(print(k, x + Math.sin(h + e) * .044, y, z + Math.cos(h + e) * .044, h + e, 1.0, .2, o)); } }
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const XS = [...new Set(nodes.map((n) => n.x))].sort((a, b) => a - b), ZS = [...new Set(nodes.map((n) => n.z))].sort((a, b) => a - b);

  /* ---------- along the buildings */
  function fronts() {
    const CLOTH = ['#b5533c', '#2f6f74', '#d9c79c', '#5c7350', '#c98f3c', '#3d5468'];
    for (const w of walls) {
      const h = Math.atan2(w.nx, w.nz), at = (s, out) => [w.x + w.ux * s + w.nx * out, w.z + w.uz * s + w.nz * out], [mx, mz] = at(w.L / 2, 2.4), here = city.districtAt(mx, mz);
      if (w.m === 'shop' && w.y0 < .2) {
        if (cityCircle(mx, mz, .4).hit || kept(mx, mz)) { if (!kept(mx, mz)) continue; }
        const n = Math.max(1, Math.round(w.L / 4)), bw = w.L / n, u0 = Math.round(w.u0 * 4), street = [3, 4, 5, 6, 7, 8].some((d) => { const q = at(w.L / 2, d); return city.surfaceAt(q[0], q[1]) === 'asphalt'; }), kind = (k) => ((u0 + k) % 4 + 4) % 4;
        // a cafe takes a run of glazed bays
        let from = -1, to = -1, name = 0; if (rng() < (here === 'Meridian' ? .34 : here === 'Ropeyard' ? .1 : .46) && n > 1) { from = rng.i(0, n - 1); to = Math.min(n - 1, from + rng.i(1, 2)); name = rng.i(0, CAFE.length - 1); }
        const cloth = rng.pick(CLOTH);
        for (let k = 0; k < n; k++) {
          const s = (k + .5) * bw, v = kind(k), [cx, cz] = at(s, .62), top = w.y0 + (w.y1 - w.y0) * .755;
          if (kept(cx, cz, .6) || cityCircle(...at(s, 1.4), .3).hit) continue;
          if (k >= from && k <= to) {
            if (!busy(...((q) => [q[0], top - .5, q[1]])(at(s, 1.1)), 1)) { const [ax, az] = at(s, .02); add('awning', ax, top, az, h, { tint: cloth }); }
            if (v !== 1) { if (clear(cx, cz, .42)) add('cafe', cx, KERB, cz, h + (rng() < .5 ? PI : 0) + rng.r(-.06, .06)); }
            else { const [bx, bz] = at(s - bw * .22, .56); if (clear(bx, bz, .3)) { const bh = h + PI / 2 + rng.r(-.2, .2), o = add('board', bx, KERB, bz, bh, { s: .72 }), m = 'me' + rng.i(0, 3); for (const e of [1, -1]) { const q = e > 0 ? bh : bh + PI; o.prints.push(print(m, bx + Math.sin(q) * .145, KERB + .64, bz + Math.cos(q) * .145, q, .5, .74, o, -.245)); } } }
            if (k === from) for (const e of [0, 1]) { const [px, pz] = at(e ? Math.min(w.L - .4, (to + 1) * bw) : Math.max(.4, from * bw), .4); if (clear(px, pz, .3)) { add('tub', px, KERB, pz, rng() * 6); add('shrub', px, KERB + .3, pz, rng() * 6, { s: 1.15 }); } }
            if (k === from) sign('sg' + name, w, at, h, (from + 1) * bw);
            continue;
          }
          if (v === 1) { if (rng() < .7) { const [lx, lz] = at(s + bw * .46, .01); add('lamp', lx, w.y0 + 2.5, lz, h, { s: 1.1 }); } if (rng() < .3) { const [px, pz] = at(s - bw * .3, .42); if (clear(px, pz, .3)) { add('tub', px, KERB, pz, rng() * 6); add('shrub', px, KERB + .3, pz, rng() * 6); } } }
          if (v === 2) {
            if (rng() < .55) for (let i = rng.i(1, 3), q = rng.r(-1.2, -.2); i > 0; i--, q += rng.r(.54, .68)) { const [px, pz] = at(s + q, .035); print('po' + rng.i(0, 7), px, rng.r(1.45, 1.65), pz, h, .5, .73); }
            if (rng() < .6 * dens) { const e = rng() < .5 ? -1 : 1, g = (d, o) => at(s + e * (bw * .3 + d), o), [ax, az] = g(0, .42); if (clear(ax, az, .34)) { const pick = rng(); if (pick < .35) stack(ax, az, h, rng.i(2, 5)); else if (pick < .7) { add('carton', ax, KERB, az, h + rng.r(-.4, .4), { s: 1.3 }); if (rng() < .6) add('carton', ax, KERB + .44, az, h + rng.r(-.6, .6), { s: 1.05, block: false, shade: false }); } else add('bin', ax, KERB, az, rng() * 6); const [bx, bz] = g(.68, .4); if (clear(bx, bz, .2)) add(rng() < .5 ? 'bag' : 'crate', bx, KERB, bz, rng() * 6, { tint: rng() < .5 ? '#c9c4b6' : null }); for (let i = 0; i < 2; i++) litter(...at(s + rng.r(-1.5, 1.5), rng.r(.2, 1.1))); } }
          }
          if (v !== 2 && rng() < .12) { const [px, pz] = at(s, .5); if (clear(px, pz, .5)) { add('planter', px, KERB, pz, h); add('bush', px, KERB, pz, h); } }
          if (street && rng() < .26) sign('sg' + (CAFE.length + rng.i(0, SHOP.length - 1)), w, at, h, (k + 1) * bw);
        }
        if (here === 'Saltgate' || here === 'Upper Calder') if (rng() < .3) { const [px, pz] = at(w.L * rng.r(.2, .8), .42); if (clear(px, pz, .34)) add('chair', px, KERB, pz, h + rng.r(-.5, .5)); }
      } else if (w.m === 'old' && w.y0 < .2) {             // plain ground floor: bills on the piers
        const n = Math.max(1, Math.round(w.L / 3.2)); for (let k = 1; k < n; k++) if (rng() < .3) { const [px, pz] = at(k * w.L / n, .02); if (!cityCircle(px + w.nx, pz + w.nz, .3).hit) print('po' + rng.i(0, 7), px, rng.r(1.5, 1.75), pz, h, .5, .73); }
      }
      if ((w.m === 'old' || w.m === 'brick' || w.m === 'punch') && w.y0 > 3.5 && w.y0 < 6 && !cityCircle(...at(w.L / 2, 1.2), .3).hit) {   // upper floors: cooling units and dishes on the piers between windows
        const bay = w.m === 'old' ? 3.2 : 3.4, fh = w.m === 'old' ? 3.4 : 3.5, n = Math.max(1, Math.round(w.L / bay)), fl = Math.min(5, Math.round((w.y1 - w.y0) / fh)), p = (w.m === 'old' ? .15 : .12) * dens;
        let stair = -1; if (w.m === 'brick' && w.L > 7.5 && fl >= 2 && rng() < .55) { stair = Math.max(1, Math.min(n - 1, Math.round(n * rng.r(.3, .7)))); for (let f = 0; f < fl; f++) { const [x, z] = at(stair * w.L / n, 1.0); add('escape', x, w.y0 + f * fh + .5, z, h, f % 2 ? { tint: '#fffffe' } : {}); } }
        for (let f = 0; f < fl; f++) for (let k = 1; k < n; k++) { if (rng() > p || Math.abs(k - stair) < 2 && stair > 0) continue; const [x, z] = at(k * w.L / n, .2), y = w.y0 + f * fh + rng.r(.7, 1.3); if (busy(...((q) => [q[0], y, q[1]])(at(k * w.L / n, .9)), 1)) continue; if (rng() < .84) add('aircon', x, y, z, h, { s: .84 }); else add('dish', at(k * w.L / n, .02)[0], y, at(k * w.L / n, .02)[1], h); }
      }
    }
  }
  function sign(k, w, at, h, s) { const y = w.y1 + .62; if (s < .5 || s > w.L - .2) return; const q = at(s, .6); if (busy(q[0], y, q[1], 0) || cityCircle(...at(s, 1.2), .3).hit) return; const [x, z] = at(s, .02); add('blade', x, y, z, h); for (const e of [-1, 1]) { const g = at(s, .58), r = h + e * PI / 2; print(k, g[0] + Math.sin(r) * .036, y, g[1] + Math.cos(r) * .036, r, .76, .66); } }

  /* ---------- poles and wires in the older districts */
  function lines() {
    const hang = (a, b, sag, n = 9) => { let p = a; for (let i = 1; i <= n; i++) { const t = i / n, q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]; wires.push(...p, ...q); p = q; } };
    const roads = new Map(); for (const S of spans) { if (!['Saltgate', 'Upper Calder', 'Ropeyard'].includes(S.place) || S.half > 8) continue; const k = S.v + ',' + S.c; if (!roads.has(k)) roads.set(k, []); roads.get(k).push(S); }
    for (const L of roads.values()) {
      const side = rng() < .5 ? -1 : 1; let last = null;
      for (const S of L) { const n = Math.max(2, Math.round((S.b - S.a) / 30));
        for (let i = 0; i < n; i++) { let p = null; for (const e of [0, 1.4, -1.4, 2.8, -2.8]) { const q = spot(S, side, lerp(S.a + 9, S.b - 9, i / (n - 1)) + e, .5); if (clear(q.x, q.z, .32)) { p = q; break; } } if (!p) continue;
          const h = S.v ? 0 : PI / 2; add(rng() < .22 ? 'polecan' : 'pole', p.x, 0, p.z, h, {}); const c = Math.cos(h), s = Math.sin(h), tip = (o, x, y) => [o.x + x * c + .12 * s, y, o.z - x * s + .12 * c];
          if (last && Math.hypot(last.x - p.x, last.z - p.z) < 62) { const D = Math.hypot(last.x - p.x, last.z - p.z), g = D * D / 2600; for (const x of [-.95, -.45, .45, .95]) hang(tip(last, x, 8.17), tip(p, x, 8.17), g); hang(tip(last, -.6, 7.2), tip(p, -.6, 7.2), g * 1.5); hang(tip(last, .6, 7.2), tip(p, .6, 7.2), g * 1.3); }
          last = p;
          for (const far of [false, true]) if (rng() < (far ? .55 : .5)) {              // a service line to a house, on this side or across the road
            const wall = walls.find((w) => w.y0 < .2 && w.y1 > 3.8 && (w.m === 'shop' || w.m === 'old') && Math.abs((S.v ? w.nx : w.nz) - (far ? side : -side)) < .1 && Math.abs((S.v ? w.x : w.z) - (S.c + (far ? -side : side) * (S.half + WALK))) < 1.2 && (() => { const t = S.v ? p.z : p.x, a = S.v ? w.z : w.x, b = a + (S.v ? w.uz : w.ux) * w.L; return t > Math.min(a, b) + .6 && t < Math.max(a, b) - .6; })());
            if (wall) { const e = S.v ? [wall.x + wall.nx * .05, 6.1, p.z + rng.r(-.4, .4)] : [p.x + rng.r(-.4, .4), 6.1, wall.z + wall.nz * .05]; hang(tip(p, 0, 7.0), e, far ? .5 : .12, far ? 9 : 4); } } } }
    }
  }

  /* ---------- the promenade: tables under parasols between the benches, clear of the walking line */
  function seafront() {
    const CLOTH = ['#e9dcc2', '#c65f43', '#3b8288', '#e0b45c'];
    for (let x = -404; x < 250; x += rng.r(13, 24) / dens) {
      if (x > -106 && x < -78 || XS.some((a) => Math.abs(a - x) < 8) || kept(x, 163, 5)) continue; const pick = rng(), z = 164.1;
      if (pick < .55) { const cloth = rng.pick(CLOTH), n = rng.i(2, 4); for (let i = 0; i < n; i++) { const cx = x + i * 3.1; if (!clear(cx, z, .75) || XS.some((a) => Math.abs(a - cx) < 6)) continue; add('cafe', cx, KERB, z, rng() < .5 ? 0 : PI); add('parasol', cx + .05, KERB, z + .5, rng() * 2, { tint: cloth }); if (rng() < .7) litter(cx + rng.r(-1, 1), z - rng.r(.5, 1.2)); } const bx = x - 1.7; if (clear(bx, z - .3, .4)) { const o = add('board', bx, KERB, z - .3, PI / 2 + .3, { s: .72 }), m = 'me' + rng.i(0, 3); for (const e of [0, PI]) { const h = PI / 2 + .3 + e; o.prints.push(print(m, bx + Math.sin(h) * .145, KERB + .64, z - .3 + Math.cos(h) * .145, h, .5, .74, o, -.245)); } } }
      else if (pick < .72) { if (clear(x, 164.7, .5)) add('bin', x, KERB, 164.7, rng() * 6); litter(x + .7, 164.2); }
      else if (pick < .86) { if (clear(x, 164.4, .8)) for (let i = 0; i < 3; i++) if (clear(x + i * .55, 164.4, .3)) add('bike', x + i * .55, KERB, 164.4, PI / 2 + rng.r(-.05, .05), { tint: rng.pick(BIKE), rx: rng.r(-.12, .12) }); }
      else if (clear(x, 164.4, .8)) { add('planter', x, KERB, 164.4, 0); add('bush', x, KERB, 164.4, 0); }
    }
    for (let x = -420; x < 250; x += rng.r(3, 9)) litter(x, rng() < .6 ? rng.r(159.2, 160) : rng.r(163, 165.6));
  }

  lines(); kerbs(); fronts(); seafront(); park();      // parked cars last, so hydrants and posts already stand

  /* ---------- drawing */
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), Sc = new THREE.Vector3(), col = new THREE.Color(), cam = new THREE.Vector3(1e9, 0, 0);
  // parked cars close to you are real ones: for the taking, and they give when hit. Left alone, they turn back into scenery
  const lent = [];
  function lend(x, z, reach) {
    if (!life?.adopt) return;
    for (let i = lent.length - 1; i >= 0; i--) { const o = lent[i], d = Math.hypot(o.x - x, o.z - z); if (d < reach + 12) continue; if (o.live && !life.unadopt(o.live)) o.live = null; if (o.live) { o.live = null; o.gone = o.box.dead = false; tidy = true; lent.splice(i, 1); } else if (d > 260) { o.gone = o.box.dead = false; tidy = true; lent.splice(i, 1); } }
    for (const o of cars) if (!o.gone && Math.abs(o.x - x) < reach && Math.abs(o.z - z) < reach && (o.live = life.adopt(o.type, o.color, o.x, o.z, o.h))) { o.gone = o.box.dead = true; tidy = true; lent.push(o); }
  }
  const pose = (o, sx = o.s, sy = o.s, sz = o.s) => m.compose(P.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.rx || 0, o.h, 0)), Sc.set(sx, sy, sz));
  // a batch whose shadow pass draws only what is close, in its lighter shape
  function batch(list, count, verts, index, material, name) {
    const b = new THREE.BatchedMesh(count, verts, index, material); b.name = name; b.frustumCulled = false; b.sortObjects = false; b.castShadow = b.receiveShadow = true; b.matrixAutoUpdate = false; group.add(b);
    const base = THREE.BatchedMesh.prototype.onBeforeShadow; let held = null;
    b.onBeforeShadow = function (...a) { held = list.on; for (const o of held) { if (o.casts) { if (o.castGeo !== o.geoId) b.setGeometryIdAt(o.id, o.castGeo); } else b.setVisibleAt(o.id, false); } base.apply(this, a); };
    b.onAfterShadow = () => { for (const o of held) { if (o.casts) { if (o.castGeo !== o.geoId) b.setGeometryIdAt(o.id, o.geoId); } else b.setVisibleAt(o.id, true); } };
    return b;
  }
  const sizeOf = (geos) => [...new Set(geos)].reduce((a, g) => [a[0] + g.attributes.position.count, a[1] + g.index.count], [0, 0]);

  let carBatch = null, kitBatch = null, printMesh = null, tidy = true; items.on = []; cars.on = [];
  { // parked cars: ready at once, their shapes are built in code
    const ids = {}, geos = {}; for (const c of cars) geos[c.type] ||= streetLevels(c.type); const [v, i] = sizeOf(Object.values(geos).flat().filter(Boolean));
    if (cars.length) { carBatch = batch(cars, cars.length, v, i, streetMaterial({ parked: true }), 'parked cars'); for (const t in geos) ids[t] = geos[t].map((g) => (g ? carBatch.addGeometry(g) : -1)).map((v, i, A) => (v < 0 ? A[i - 1] : v)); for (const c of cars) { c.ids = ids[c.type]; c.geoId = c.ids[2]; c.id = carBatch.addInstance(c.geoId); c.y = 0; c.s = 1; carBatch.setMatrixAt(c.id, pose(c)); carBatch.setColorAt(c.id, col.set(c.color)); carBatch.setVisibleAt(c.id, false); } }
  }
  const soft = contactShadow(), shade = new THREE.InstancedMesh(soft.geometry, soft.material, Math.max(1, blobs.length)); shade.name = 'street contact'; shade.frustumCulled = false; shade.renderOrder = 3; shade.count = 0; shade.matrixAutoUpdate = false; group.add(shade);
  { const { map, at } = drawPrints(), g = new THREE.PlaneGeometry(1, 1), rect = new THREE.InstancedBufferAttribute(new Float32Array(prints.length * 4), 4); g.setAttribute('rect', rect);
    const mat = new THREE.MeshStandardMaterial({ map, roughness: .72, alphaTest: .5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rect;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = rect.xy + uv * rect.zw;'); }; mat.customProgramCacheKey = () => 'street-print';
    printMesh = new THREE.InstancedMesh(g, mat, Math.max(1, prints.length)); printMesh.name = 'street prints'; printMesh.frustumCulled = false; printMesh.receiveShadow = true; printMesh.count = 0; printMesh.matrixAutoUpdate = false; group.add(printMesh); for (const o of prints) o.r = at[o.k]; }
  if (wires.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const mat = new THREE.LineBasicMaterial({ color: '#1b1a19', transparent: true, depthWrite: false });
    mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vThin;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvThin = clamp( 26. / -mvPosition.z, 0., .9 );'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vThin;'); };   // a line is never thinner than a pixel, so far ones fade instead
    const w = new THREE.LineSegments(g, mat); w.name = 'wires'; w.renderOrder = 4; w.matrixAutoUpdate = false; group.add(w); }

  const LIFT = { bin: 6, crate: 1.8, aircon: 1.6, escape: 1.6, cover: 2.2, tyre: 1.4, planter: 1.35 }, shadeOf = (o) => col.set(o.tint || '#ffffff').multiplyScalar(LIFT[o.t] || 1);     // these scans are darker than the real thing
  const looks = new Map();
  const ready = loadKit(mobile).then(({ geo, material }) => {
    const used = [...new Set(items.map((o) => o.t))], [v, i] = sizeOf(used.flatMap((t) => geo[t])), ids = {}; kitBatch = batch(items, items.length, v, i, material, 'street furniture');
    for (const t of used) { const done = new Map(); ids[t] = geo[t].map((g) => done.get(g) ?? done.set(g, kitBatch.addGeometry(g)).get(g)); }
    for (const o of items) { o.ids = ids[o.t]; o.geo = geo[o.t]; o.geoId = o.ids[o.ids.length - 1]; o.id = kitBatch.addInstance(o.geoId); kitBatch.setMatrixAt(o.id, pose(o)); kitBatch.setColorAt(o.id, shadeOf(o)); kitBatch.setVisibleAt(o.id, false); }
    api.material = (o) => { const k = (o.tint || '') + (LIFT[o.t] || ''); if (!k) return material; if (!looks.has(k)) { const c = material.clone(); c.color.copy(shadeOf(o)); looks.set(k, c); } return looks.get(k); };
    tidy = true;
  }).catch((err) => console.warn('street furniture unavailable', err?.message || err));

  function look(list, b, cx, cz, far, farBig, near, mid) {
    const on = list.on; on.length = 0;
    for (let i = 0; i < list.length; i++) { const o = list[i], dx = o.x - cx, dz = o.z - cz, d = Math.sqrt(dx * dx + dz * dz), slack = o.lod >= 0 ? 2 : 0;
      if (o.gone || d > (o.big ? farBig : far) + slack) { if (o.lod >= 0) { o.lod = -1; b.setVisibleAt(o.id, false); } continue; }
      const want = d < near + (o.lod === 0 ? 1.5 : 0) ? 0 : d < mid + (o.lod === 1 ? 2 : 0) ? 1 : 2, l = Math.min(want, o.ids.length - 1); if (o.lod < 0) b.setVisibleAt(o.id, true); o.lod = want;
      if (o.ids[l] !== o.geoId) { o.geoId = o.ids[l]; b.setGeometryIdAt(o.id, o.geoId); }
      o.casts = d < Q.cast * (o.big || o.type ? 1.6 : 1); o.castGeo = o.ids[o.type ? o.ids.length - 1 : Math.min(o.ids.length - 1, Math.max(1, l))]; on.push(o); }
  }
  const off = (o, c) => { const x = o.x - c.x, z = o.z - c.z; return Math.sqrt(x * x + z * z); };
  function update(dt, camera) {
    const c = camera?.isObject3D ? camera.position : camera; if (!c || (!tidy && (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 < 4)) return; cam.copy(c); tidy = false;
    if (kitBatch) look(items, kitBatch, c.x, c.z, Q.small, Q.big, Q.near, Q.mid); if (carBatch) { const tall = c.isVector3 && camera.isObject3D ? camera.projectionMatrix.elements[5] * (camera.userData.lines || 900) * .7 : 900; look(cars, carBatch, c.x, c.z, Q.car, Q.car, tall / 74, tall / 17); }
    let n = 0; for (const o of blobs) { if (o.own?.gone || off(o, c) > (o.w > 2 ? Q.shade * 2 : Q.shade)) continue; pose(o, o.w, 1, o.d); shade.setMatrixAt(n++, m); } shade.count = n; shade.instanceMatrix.needsUpdate = true;
    n = 0; const rect = printMesh.geometry.attributes.rect; for (const o of prints) { if (o.own?.gone || off(o, c) > (o.floor ? Q.litter : Q.print)) continue; pose(o, o.w, o.t, 1); printMesh.setMatrixAt(n, m); const r = o.r; rect.setXYZW(n++, r[0], r[1], r[2], r[3]); } printMesh.count = n; printMesh.instanceMatrix.needsUpdate = rect.needsUpdate = true;
  }

  // things a car can knock over join the city's breakables (props.js); what stood on them goes too
  for (const o of items) if (o.brk) city.props?.push({ kind: o.brk, x: o.x, z: o.z, box: o.box, parts: [], street: { get geometry() { return o.geo?.[0]; }, get material() { return api.material?.(o); }, pose: o,
    hide() { for (const k of items) if (k === o || (!k.box && Math.hypot(k.x - o.x, k.z - o.z) < .3 && k.y < 3)) { k.gone = true; (o.with ||= []).push(k); } tidy = true; }, show() { for (const k of o.with || []) k.gone = false; o.with = null; tidy = true; } } });

  const api = { group, solid, update, lend, resolve, clip, ready, items, cars, material: null, counts: { items: items.length, cars: cars.length, prints: prints.length, wires: wires.length / 6 } };
  return api;
}
