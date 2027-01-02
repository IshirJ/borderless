// AIRPORT SCENERY - what stands still: paved ground, runway paint and numbers, lights, taxiway signs, terminals (the main one a glass hall you walk in),
// jet bridge stubs, tower and hangars. Everything in metres about the airport's middle. The look of each city's great airport is one line in LOOKS.
import * as THREE from 'three';
import { bag } from './shapes.js';
import { within, areaOf, middle, segSeg } from './plan.js';

/* one line an airport: what makes it its own from the air and from the road */
export const LOOKS = {
  jfk: { style: 'wing', roof: '#e7e3da', trim: '#a8453a', tower: 'goblet', h: 17 },
  lax: { style: 'arches', roof: '#d9d6cc', trim: '#e9e6dc', tower: 'drum', h: 14 },
  mia: { style: 'comb', roof: '#e8eef0', trim: '#0f8f9c', tower: 'drum', h: 14 },
  lhr: { style: 'wave', roof: '#c9ced4', trim: '#5b6672', tower: 'needle', h: 19 },
  dxb: { style: 'ribbon', roof: '#d8d2bd', trim: '#b99a4a', tower: 'sail', h: 18 },
  sin: { style: 'dome', roof: '#b9d3d6', trim: '#4e7d54', tower: 'needle', h: 16 },
  hkg: { style: 'gull', roof: '#dfe3e6', trim: '#7f8b95', tower: 'goblet', h: 18 },
  blr: { style: 'garden', roof: '#b98d58', trim: '#3f7a43', tower: 'drum', h: 16 },
};
const PLAIN = { style: 'flat', roof: '#b9bdc2', trim: '#6a737c', tower: 'drum', h: 10 };
const DOOR = 7, CH = '0123456789LCRABDEFGHJKMNPQSTUVWXYZ→←';

function atlas() {
  const cv = document.createElement('canvas'), n = 8, S = 64; cv.width = cv.height = n * S; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.font = `bold ${S * .92}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...CH].forEach((c, i) => g.fillText(c, (i % n + .5) * S, (Math.floor(i / n) + .54) * S));
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t;
}
function slabs() {      // joints and stains, laid over asphalt and concrete alike
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { const v = 205 + r() * 50 | 0; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(90,90,90,.07)'; g.beginPath(); g.ellipse(r() * 256, r() * 256, 5 + r() * 22, 3 + r() * 10, r() * 3, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(70,70,70,.28)'; for (let i = 0; i < 256; i += 64) { g.fillRect(i, 0, 1.4, 256); g.fillRect(0, i, 256, 1.4); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** what every airport shares */
export function materials() {
  const std = (o) => new THREE.MeshStandardMaterial(o), over = (k) => ({ polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k * 4 });
  const ink = atlas();
  return {
    ground: std({ vertexColors: true, map: slabs(), roughness: .92, ...over(4) }), paint: std({ vertexColors: true, roughness: .7, ...over(8) }),
    ink: std({ vertexColors: true, alphaMap: ink, alphaTest: .45, roughness: .7, ...over(10) }), sign: new THREE.MeshBasicMaterial({ vertexColors: true, alphaMap: ink, alphaTest: .45 }),
    solid: std({ vertexColors: true, roughness: .72, metalness: .05 }), metal: std({ vertexColors: true, roughness: .42, metalness: .35 }),
    glass: std({ color: '#9fc4d6', roughness: .08, metalness: .25, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    glazing: std({ vertexColors: true, roughness: .12, metalness: .65 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    lights: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uK: { value: .25 }, uH: { value: 700 } }, vertexShader: 'attribute vec3 color; varying vec3 vC; uniform float uH, uK; void main(){ vC=color; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp((.35+uK*.75)*uH/-p.z, 1., 16.); }', fragmentShader: 'varying vec3 vC; uniform float uK; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; gl_FragColor=vec4(vC*(1.+uK*2.), (1.-d*d)*(.35+.65*uK)); }' }),
  };
}

export async function buildScenery(pl, M, { mobile, rest }) {
  const group = new THREE.Group(); group.name = 'airport ' + pl.id; const look = LOOKS[pl.id] || PLAIN, Z = pl.size;
  const walls = [], blocks = [];      // walls: [ax, az, bx, bz, top]; blocks: { P, top }: solid from above (roofs, tower)
  const mesh = (g, m, o = {}) => { if (!g) return null; const x = new THREE.Mesh(g, m); x.receiveShadow = o.receive ?? true; x.castShadow = !!o.cast && !mobile; x.matrixAutoUpdate = false; x.updateMatrix(); if (o.order !== undefined) x.renderOrder = o.order; group.add(x); return x; };

  /* ------------------------------------------------------------ flat things: [x, y, z] triangles with a colour, and (for letters) a place in the atlas */
  const flat = () => {
    const P = [], K = [], U = []; const C = new THREE.Color();
    const tri = (a, b, c, col, y, ua, ub, uc) => { C.set(col); let p = [a, b, c], u = [ua, ub, uc]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) { p = [a, c, b]; u = [ua, uc, ub]; } for (let i = 0; i < 3; i++) { P.push(p[i][0], y, p[i][1]); K.push(C.r, C.g, C.b); U.push(...(u[i] || [p[i][0] / 24, p[i][1] / 24])); } };
    const quad = (a, b, c, d, col, y, uv) => { tri(a, b, c, col, y, uv?.[0], uv?.[1], uv?.[2]); tri(a, c, d, col, y, uv?.[0], uv?.[2], uv?.[3]); };
    /** a strip w wide from p to q */
    const strip = (p, q, w, col, y) => { const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L * w / 2, nz = dx / L * w / 2; quad([p[0] + nx, p[1] + nz], [q[0] + nx, q[1] + nz], [q[0] - nx, q[1] - nz], [p[0] - nx, p[1] - nz], col, y); };
    const poly = (ring, col, y) => { const s = ring.map(([x, z]) => new THREE.Vector2(x, z)); for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(s, [])) tri(ring[i], ring[j], ring[k], col, y); };
    /** one letter, upright when read walking along (ux, uz), middle at c */
    const letter = (ch, c, ux, uz, w, h, col, y) => { const i = CH.indexOf(ch); if (i < 0) return; const rx = -uz, rz = ux, at = (r, f) => [c[0] + rx * r + ux * f, c[1] + rz * r + uz * f], u0 = (i % 8) / 8, v1 = 1 - Math.floor(i / 8) / 8, v0 = v1 - 1 / 8; quad(at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2), col, y, [[u0, v0], [u0 + 1 / 8, v0], [u0 + 1 / 8, v1], [u0, v1]]); };
    const done = () => { if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); const n = new Float32Array(P.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.computeBoundingSphere(); return g; };
    return { tri, quad, strip, poly, letter, done };
  };
  const ground = flat(), paint = flat(), ink = flat(), lamps = { p: [], c: [] }, lamp = (x, y, z, c) => { lamps.p.push(x, y, z); C3.set(c); lamps.c.push(C3.r, C3.g, C3.b); }, C3 = new THREE.Color();
  const WHITE = '#e9e9e4', YELLOW = '#d9b02a';
  /* ---------- aprons and lanes ---------- */
  for (const P of pl.aprons) ground.poly(P, '#8f918c', .04);
  for (const s of [...pl.stands, ...pl.statics]) { const k = Math.cos(s.h), n = Math.sin(s.h), w = Z.span / 2 + 2, at = (f, l) => [s.x + n * f + k * l, s.z + k * f - n * l]; ground.quad(at(5, w), at(5, -w), at(-Z.len - 5, -w), at(-Z.len - 5, w), '#95968f', .05);
    paint.strip(at(-Z.len - 12, 0), at(0, 0), .35, YELLOW, .11); paint.strip(at(0, 1.6), at(0, -1.6), .5, YELLOW, .11); paint.strip(at(4.5, w - 1), at(4.5, -w + 1), .25, '#b0382e', .11);
    if (s.ref) [...String(s.ref).toUpperCase().slice(0, 4)].forEach((c, i, l) => paint && ink.letter(c, at(3, (i - (l.length - 1) / 2) * -1.6), n, k, 1.5, 2.2, YELLOW, .12)); }
  const lane = pl.kind === 'jet' ? 20 : 10;
  for (const t of pl.taxi) for (let i = 1; i < t.P.length; i++) { const a = t.P[i - 1], b = t.P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .5) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; ground.strip([a[0] - ux * lane * .3, a[1] - uz * lane * .3], [b[0] + ux * lane * .3, b[1] + uz * lane * .3], lane, '#5c5e60', .06); paint.strip(a, b, .35, YELLOW, .1);
    for (let d = 8; d < L; d += mobile ? 48 : 30) for (const s of [1, -1]) { const x = a[0] + ux * d - uz * s * lane / 2, z = a[1] + uz * d + ux * s * lane / 2; if (!pl.aprons.some((P) => within(P, x, z))) lamp(x, .45, z, '#3566ff'); } }
  /* ---------- runways ---------- */
  for (const r of pl.runways) {
    const { a, b, w, ux, uz, len } = r, at = (f, l) => [a[0] + ux * f - uz * l, a[1] + uz * f + ux * l], rect = (f0, f1, l0, l1, col, y = .12) => paint.quad(at(f0, l0), at(f1, l0), at(f1, l1), at(f0, l1), col, y);
    ground.quad(at(-60, -w / 2 - 7), at(len + 60, -w / 2 - 7), at(len + 60, w / 2 + 7), at(-60, w / 2 + 7), '#6f716e', .07); ground.quad(at(0, -w / 2), at(len, -w / 2), at(len, w / 2), at(0, w / 2), '#3f4244', .08);
    for (const s of [1, -1]) { rect(0, len, s * (w / 2 - 1.6), s * (w / 2 - .7), WHITE); }
    for (let f = 130; f < len - 150; f += 50) rect(f, f + 30, -.45, .45, WHITE);
    for (const end of [0, 1]) {
      const e = (f) => (end ? len - f : f), r2 = (f0, f1, l0, l1) => rect(e(f0), e(f1), l0, l1, WHITE), dx = end ? -ux : ux, dz = end ? -uz : uz;
      const bars = w >= 40 ? 6 : 4; for (let i = 0; i < bars; i++) for (const s of [1, -1]) r2(6, 36, s * (1.8 + i * (w / 2 - 3.5) / bars), s * (1.8 + i * (w / 2 - 3.5) / bars + (w / 2 - 3.5) / bars * .55));
      const no = r.no[end], digits = no.replace(/[LRC]/, ''), side = no.slice(digits.length), H = Math.min(18, w * .42);
      const put = (str, f) => [...str].forEach((c, i) => ink.letter(c, at(e(f), (i - (str.length - 1) / 2) * H * .62 * (end ? -1 : 1)), dx, dz, H * .6, H, WHITE, .13));
      put(digits, side ? 44 + H * 1.5 : 44 + H / 2); if (side) put(side, 44 + H * .4);
      if (len > 1200) { for (const s of [1, -1]) r2(300, 345, s * w * .12, s * w * .3); for (const f of [150, 450, 600]) for (const s of [1, -1]) for (let k = 0; k < (f === 150 ? 3 : 2); k++) r2(f, f + 22, s * (w * .14 + k * 2.4), s * (w * .14 + k * 2.4 + 1.5)); }
      for (let l = -w / 2 + 2; l <= w / 2 - 2; l += 3) { lamp(...[at(e(0), l)].flatMap(([x, z]) => [x, .35, z]), '#35e06a'); }
      if (len > 1200) for (let d = 30; d <= 420; d += 30) { for (const l of d === 300 ? [-12, -8, -4, 0, 4, 8, 12] : [-1.5, 0, 1.5]) { const [x, z] = at(e(-d), l); lamp(x, 1 + d * .004, z, '#fff3d0'); } }
    }
    for (let f = 0; f <= len; f += 50) for (const s of [1, -1]) { const [x, z] = at(f, s * (w / 2 + 1.5)); lamp(x, .4, z, f > len - 600 || f < 600 ? '#ffc04a' : '#fff1c8'); }
  }
  await rest();
  /* ---------- taxiway signs: a board where a lane with a letter meets a runway or another letter ---------- */
  const signs = flat(), solid = bag(), metal = bag(), glow = bag(), glazing = bag(), glass = [];
  const board = (x, z, h, text, dark) => { const w = text.length * .95 + .7, k = Math.cos(h), n = Math.sin(h); metal.box(dark ? '#16181a' : '#e3b51f', w, 1.15, .22, x, 1.15, z, h); for (const s of [-1, 1]) metal.box('#55585c', .1, .6, .1, x + k * s * (w / 2 - .4), .3, z - n * s * (w / 2 - .4));
    for (const face of [1, -1]) [...text].forEach((c, i) => { const o = (i - (text.length - 1) / 2) * .95 * face, px = x + k * o + n * .14 * face, pz = z - n * o + k * .14 * face, ci = CH.indexOf(c); if (ci < 0) return; const u0 = (ci % 8) / 8, v1 = 1 - Math.floor(ci / 8) / 8, v0 = v1 - 1 / 8, q = (a, up) => [px + k * a * face, up, pz - n * a * face], C = new THREE.Color(dark ? '#ffd23a' : '#111315');
      const V = [[q(-.46, .65), [u0, v0]], [q(.46, .65), [u0 + 1 / 8, v0]], [q(.46, 1.65), [u0 + 1 / 8, v1]], [q(-.46, 1.65), [u0, v1]]]; for (const i of [0, 1, 2, 0, 2, 3]) { signs.raw.push(...V[i][0]); signs.uv.push(...V[i][1]); signs.col.push(C.r, C.g, C.b); } }); };
  signs.raw = []; signs.uv = []; signs.col = [];
  { const said = [], seen = (x, z) => said.some(([a, b]) => Math.hypot(a - x, b - z) < 130); let count = 0;
    for (const t of pl.taxi) { const ref = String(t.ref || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3); if (!ref) continue; for (const i of [0, t.P.length - 1]) { const p = t.P[i], q = t.P[i ? i - 1 : 1]; if (!q || count > (mobile ? 50 : 110)) continue; const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / L, uz = (q[1] - p[1]) / L, x = p[0] + ux * 14 - uz * (lane / 2 + 4), z = p[1] + uz * 14 + ux * (lane / 2 + 4); if (seen(x, z) || pl.runways.some((r) => segSeg(r.a, r.b, [x, z], [x, z]) < r.w / 2 + 6)) continue; said.push([x, z]); count++;
      const near = pl.runways.find((r) => segSeg(r.a, r.b, p, p) < r.w / 2 + 5); board(x, z, Math.atan2(ux, uz), near ? `${near.no[0]}-${near.no[1]}`.replace('-', '→') : ref, !near); } } }

  /* ------------------------------------------------------------ buildings */
  const wall = (a, b, top) => walls.push([a[0], a[1], b[0], b[1], top]);
  const edge = (a, b, f) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .4) return; f(L, dx / L, dz / L, Math.atan2(-dz, dx)); };
  const cap = (P, y, color, t = .6) => { try { solid.slab(color, P, y, t); } catch { /* a ring that crosses itself */ } };
  let halls = pl.terminals.map((t, i) => ({ ...t, i, a: Math.abs(areaOf(t.P)) }));
  if (!halls.length) {      // a small field with none drawn: a little clubhouse beside the parked planes
    const s = pl.stands[0] || pl.statics[0]; if (s) { const k = Math.cos(s.h), n = Math.sin(s.h), at = (f, l) => [s.x + n * f + k * l, s.z + k * f - n * l]; halls = [{ i: 0, a: 400, h: 5, P: [at(7, 14), at(7, -14), at(21, -14), at(21, 14)] }]; pl.main = 0; }
  }
  let main = halls.find((t) => t.i === pl.main) || halls.slice().sort((p, q) => q.a - p.a)[0];
  const doors = [];
  for (const T of halls) {
    const P = T.P, isMain = T === main, h = Math.max(4, Math.min(30, T.h || (isMain ? look.h : Math.min(look.h * .7, 5 + Math.sqrt(T.a) * .06))));
    T.top = h;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) edge(P[j], P[i], (L, ux, uz, ry) => {
      const mid = [P[j][0] + ux * L / 2, P[j][1] + uz * L / 2], at = (d, y = 0) => [P[j][0] + ux * d, y, P[j][1] + uz * d];
      const pane = (d0, d1, y0, y1) => { const A = at(d0), B = at(d1); if (isMain) glass.push(A[0], y0, A[2], B[0], y0, B[2], B[0], y1, B[2], A[0], y0, A[2], B[0], y1, B[2], A[0], y1, A[2]); else glazing.box(i % 3 ? '#42617a' : '#4d6d86', d1 - d0, y1 - y0, .25, (A[0] + B[0]) / 2, (y0 + y1) / 2, (A[2] + B[2]) / 2, ry); };
      // doors: one in every long side of the main hall, and more along very long ones
      const gaps = []; if (isMain && L > DOOR + 6) { const n = Math.max(1, Math.floor(L / 55)); for (let k = 0; k < n; k++) gaps.push(L * (k + .5) / n); }
      let from = 0; for (const g of [...gaps, null]) { const to = g === null ? L : g - DOOR / 2; if (to - from > .3) { pane(from, to, .45, h - .8); const A = at(from), B = at(to); solid.box('#6d7178', to - from, .45, .45, (A[0] + B[0]) / 2, .22, (A[2] + B[2]) / 2, ry); wall([A[0], A[2]], [B[0], B[2]], h); }
        if (g !== null) { pane(g - DOOR / 2, g + DOOR / 2, 3.4, h - .8); const C = at(g); metal.box(look.trim, DOOR + .6, .35, 1.6, C[0], 3.3, C[2], ry); glow.box('#fff3da', DOOR - .8, .1, .6, C[0], 3.08, C[2], ry); for (const s of [-1, 1]) { const D = at(g + s * DOOR / 2); metal.box('#3c4148', .25, 3.3, .35, D[0], 1.65, D[2], ry); } const into = within(P, C[0] - uz * 4, C[2] + ux * 4) ? 1 : -1; doors.push({ x: C[0], z: C[2], nx: -uz * into, nz: ux * into, len: L, main: true }); from = g + DOOR / 2; } }
      const step = isMain ? 6 : 12; for (let d = 0; d <= L; d += step) { const C = at(d); if (gaps.some((g) => Math.abs(d - g) < DOOR / 2)) continue; metal.box('#8d949c', .18, h - .6, .35, C[0], h / 2, C[2], ry); }
      metal.box(look.trim, L + .3, .8, .7, mid[0], h - .4, mid[1], ry); if (!mobile && h > 9) metal.box('#8d949c', L, .16, .4, mid[0], h * .55, mid[1], ry);
    });
    cap(P, h, look.roof, .7); blocks.push({ P, top: h + .8, hall: isMain });
    if (!isMain) { const c = middle(P); for (let k = 0; k < 3; k++) solid.box('#8f969e', 3 + k, 1.2, 2.4, c[0] + (k - 1) * 7, h + 1.2, c[1]); }
  }
  await rest();
  if (main) crown(main);
  /** the roof of the great hall and what stands inside it */
  function crown(T) {
    const P = T.P, h = T.top, c = middle(P);
    // the long way of the hall
    let best = 0, ux = 1, uz = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) edge(P[j], P[i], (L, x, z) => { if (L > best) { best = L; ux = x; uz = z; } });
    let f0 = 1e9, f1 = -1e9, l0 = 1e9, l1 = -1e9; for (const [x, z] of P) { const f = (x - c[0]) * ux + (z - c[1]) * uz, l = (x - c[0]) * -uz + (z - c[1]) * ux; f0 = Math.min(f0, f); f1 = Math.max(f1, f); l0 = Math.min(l0, l); l1 = Math.max(l1, l); }
    const F = f1 - f0, W = l1 - l0, ry = Math.atan2(-uz, ux), at = (f, l) => [c[0] + ux * f - uz * l, c[1] + uz * f + ux * l], cf = (f0 + f1) / 2, cl = (l0 + l1) / 2, y = h + .7;
    const inRing = (f, l) => { const [x, z] = at(f, l); return within(P, x, z); };
    /** a rib or shell following a curve across the hall */
    const arc = (f, width, rise, lo, hi, color, th = .6, k = metal) => { const N = 14; for (let i = 0; i < N; i++) { const u = i / N, v = (i + 1) / N, la = lo + (hi - lo) * u, lb = lo + (hi - lo) * v, ya = y + Math.sin(u * Math.PI) * rise, yb = y + Math.sin(v * Math.PI) * rise, m = (la + lb) / 2; if (!inRing(f, m) && !inRing(f + width, m) && !inRing(f - width, m)) continue; const len = Math.hypot(lb - la, yb - ya), g = new THREE.BoxGeometry(width, th, len + .15); g.rotateX(-Math.atan2(yb - ya, lb - la)); g.rotateY(Math.atan2(-uz, ux)); const [x, z] = at(f, m); k.add(g.translate(x, (ya + yb) / 2, z), color); } };
    const s = look.style;
    if (s === 'wave') for (let f = f0 + 8; f < f1; f += 16) { arc(f, 14.5, 7 + Math.sin(f * .045) * 3.5, l0 - 4, l1 + 4, look.roof, .5); for (const l of [l0 - 4, l1 + 4]) { const [x, z] = at(f, l); if (inRing(f, l * .85 + cl * .15)) metal.tube(look.trim, .35, .2, h + 1, x, (h + 1) / 2, z, 6); } }
    else if (s === 'wing') { for (let f = f0 + 6; f < f1; f += 12) { const k = Math.abs((f - cf) / (F / 2)); arc(f, 11.4, 4 + 10 * k * k, l0 - 6, l1 + 6, look.roof, .55); arc(f, .8, 4.6 + 10 * k * k, l0 - 6.5, l1 + 6.5, look.trim, .5); } }
    else if (s === 'gull') for (let f = f0 + 9; f < f1; f += 18) { arc(f, 16.5, 8, l0 - 5, cl, look.roof, .5); arc(f, 16.5, 8, cl, l1 + 5, look.roof, .5); arc(f + 8.4, .8, 8.6, l0 - 5, cl, look.trim, .4); arc(f + 8.4, .8, 8.6, cl, l1 + 5, look.trim, .4); }
    else if (s === 'ribbon') for (let f = f0 + 7; f < f1; f += 14) { const k = (f - f0) / F; arc(f, 12.5, 5 + 7 * Math.sin(k * Math.PI), l0 - 3, l1 + 3, k * 14 % 2 < 1 ? look.roof : '#c9b988', .45); arc(f + 6.6, .7, 6 + 7 * Math.sin(k * Math.PI), l0 - 3.5, l1 + 3.5, look.trim, .4); }
    else if (s === 'dome') {      // a glass dome in a ring of garden, water falling through its eye
      const R = Math.min(W, F) * .42, [x, z] = at(cf, cl); const dome = new THREE.SphereGeometry(R, 28, 10, 0, Math.PI * 2, .24, Math.PI / 2 - .24).scale(1, .55, 1); const d = new THREE.Mesh(dome.translate(x, y, z), M.glass); d.matrixAutoUpdate = false; group.add(d);
      for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, g = new THREE.TorusGeometry(R, .22, 5, 12, Math.PI / 2 - .24).rotateY(-a).scale(1, .55, 1); metal.add(g.translate(x, y, z), '#dfe6e8'); }
      solid.tube(look.trim, R + 3, R + 3, .5, x, y + .1, z, 28); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = R + 1.5, t = new THREE.IcosahedronGeometry(1.4 + (i % 3) * .5, 0); solid.add(t.translate(x + Math.cos(a) * r, y + 1.4, z + Math.sin(a) * r), i % 2 ? '#3d7a3a' : '#57924a'); }
      glow.tube('#bfeaff', 1.1, 2.4, R * .55 + h, x, (R * .55 + h) / 2, z, 14); solid.tube('#5e9db0', 7, 7, .5, x, .25, z, 24); blocks.push({ P: [[x - 3, z - 3], [x + 3, z - 3], [x + 3, z + 3], [x - 3, z + 3]], top: h }); for (let i = 0; i < 4; i++) wall([x + Math.cos(i * 1.571) * 7.2, z + Math.sin(i * 1.571) * 7.2], [x + Math.cos((i + 1) * 1.571) * 7.2, z + Math.sin((i + 1) * 1.571) * 7.2], 1); }
    else if (s === 'arches') {      // four great legs over the forecourt meeting under a glass saucer
      const road = W / 2 + 46, [x, z] = at(cf, l1 + 40); const leg = (a) => { const N = 16, R = 34; for (let i = 0; i < N; i++) { const u = i / N, v = (i + 1) / N, px = (t) => x + Math.cos(a) * R * (1 - t * 2), pz = (t) => z + Math.sin(a) * R * (1 - t * 2), py = (t) => Math.sin(t * Math.PI) * 30; const A = new THREE.Vector3(px(u), py(u), pz(u)), B = new THREE.Vector3(px(v), py(v), pz(v)), g = new THREE.CylinderGeometry(1.2, 1.2, A.distanceTo(B) + .4, 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); metal.add(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), look.trim); } };
      leg(ry + .6); leg(ry - .6 + Math.PI / 2 + Math.PI / 2); metal.tube(look.roof, 7, 12, 3, x, 19, z, 26); glazing.tube('#5c86a0', 12, 12, 3.2, x, 22, z, 26); metal.tube(look.roof, 12.6, 8, 2, x, 24.6, z, 26); metal.tube('#9aa1a8', 2.4, 2.4, 19, x, 9.5, z, 12);
      for (let f = f0 + 10; f < f1; f += 20) arc(f, 17, 3.4, l0, l1, look.roof, .4); wall([x - 2.6, z - 2.6], [x + 2.6, z - 2.6], 20); wall([x + 2.6, z - 2.6], [x + 2.6, z + 2.6], 20); wall([x + 2.6, z + 2.6], [x - 2.6, z + 2.6], 20); wall([x - 2.6, z + 2.6], [x - 2.6, z - 2.6], 20); void road; }
    else if (s === 'comb') for (let f = f0 + 7; f < f1; f += 14) { arc(f, 8, 4, l0 - 2, l1 + 2, look.roof, .4); const [x, z] = at(f + 7, cl); if (inRing(f + 7, cl)) metal.box(look.trim, 1.2, 4.6, W * .8, x, y + 2, z, ry + Math.PI / 2); }
    else if (s === 'garden') { for (let f = f0 + 5; f < f1; f += 10) { arc(f, 2.2, 5 + Math.sin(f * .07) * 2, l0 - 5, l1 + 5, look.roof, .7, solid); arc(f + 5, 4.4, 1.2, l0, l1, look.trim, .5, solid); }
      for (let i = 0; i < 90; i++) { const f = f0 + (i * 37 % 97) / 97 * F, l = l0 + (i * 61 % 89) / 89 * W; if (!inRing(f, l)) continue; const [x, z] = at(f, l); solid.add(new THREE.IcosahedronGeometry(1.1 + (i % 4) * .35, 0).translate(x, y + 1.6, z), i % 3 ? '#3f8a3c' : '#6fa84e'); } }
    else for (let f = f0 + 6; f < f1; f += 12) arc(f, 9, 2, l0, l1, look.roof, .35);
    /* inside: a pale floor, columns, benches, desks, the departures board */
    ground.poly(P, '#d8d4ca', .14);
    let cols = 0; for (let f = f0 + 12; f < f1 - 6; f += 22) for (let l = l0 + 10; l < l1 - 6; l += 20) { if (!inRing(f, l) || !inRing(f + 3, l) || !inRing(f - 3, l) || !inRing(f, l + 3) || !inRing(f, l - 3) || cols > 120) continue; const [x, z] = at(f, l); cols++; metal.tube('#c9ced4', .45, .45, h, x, h / 2, z, 10); wall([x - .45, z], [x + .45, z], h); glow.tube('#fff4dd', 1.4, 1.4, .12, x, h - .2, z, 12); }
    let n = 0; for (let f = f0 + 8; f < f1 - 8 && n < (mobile ? 40 : 90); f += 11) for (const l of [cl - 7, cl + 7]) { if (!inRing(f - 3, l - 2) || !inRing(f + 3, l + 2)) continue; const [x, z] = at(f, l); n++; if (n % 3) { solid.box('#33465c', 6, .14, .7, x, .55, z, ry); solid.box('#33465c', 6, .6, .14, ...[at(f, l + .38)].flatMap(([a, b]) => [a, .9, b]), ry); for (const s of [-2.6, 2.6]) { const [a, b] = at(f + s, l); metal.box('#8d949c', .14, .5, .6, a, .28, b, ry); } const [a, b] = at(f - 3, l), [d, e] = at(f + 3, l); wall([a, b], [d, e], .9); }
      else { solid.box('#e7e4dc', 3.4, 1.15, 1.1, x, .72, z, ry); metal.box(look.trim, 3.5, .1, 1.2, x, 1.34, z, ry); glow.box('#9fd8ff', 1.6, .5, .08, x, 1.75, z, ry); const [a, b] = at(f - 1.7, l), [d, e] = at(f + 1.7, l); wall([a, b], [d, e], 1.3); } }
    // the board hangs where you come in
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#0c1220'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#ffd23a'; g.font = 'bold 30px Arial'; g.fillText('DEPARTURES', 18, 36); g.font = '22px monospace';
    ['New York', 'Miami', 'Los Angeles', 'London', 'Dubai', 'Singapore', 'Hong Kong', 'Bangalore'].filter((_, i) => i < 8).forEach((city, i) => { g.fillStyle = '#e8eef5'; g.fillText(`${String(7 + i).padStart(2, '0')}:${(i * 17) % 60 < 10 ? '0' : ''}${(i * 17) % 60}  ${['MD', 'SW', 'TA', 'HL', 'VS'][i % 5]}${120 + i * 37}  ${city.padEnd(12)} ${String.fromCharCode(65 + i % 3)}${i * 3 + 2}`, 18, 70 + i * 23); });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const bm = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), d = doors.slice().sort((p, q) => q.len - p.len)[0];
    if (d) { const s2 = 1, b = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), bm); b.position.set(d.x + d.nx * s2 * 10, 5.6, d.z + d.nz * s2 * 10); b.rotation.y = Math.atan2(-d.nx * s2, -d.nz * s2); b.userData.own = true; group.add(b); }
  }
  /* ---------- hangars ---------- */
  for (const H of pl.hangars.slice(0, mobile ? 14 : 30)) {
    const P = H.P, c = middle(P), h = Math.max(6, Math.min(24, H.h || 5 + Math.sqrt(Math.abs(areaOf(P))) * .16));
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) edge(P[j], P[i], (L, ux, uz, ry) => { const x = P[j][0] + ux * L / 2, z = P[j][1] + uz * L / 2; solid.box('#aab0b6', L + .2, h * .72, .4, x, h * .36, z, ry); if (L > 14) solid.box('#3a3f46', L * .72, h * .6, .5, x, h * .3, z, ry); wall(P[j], P[i], h); });
    cap(P, h * .72, '#7c848d', h * .06); const q = P.length === 4 ? P : null; if (q) { const a = middle([q[0], q[1]]), b = middle([q[2], q[3]]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]); const v = new THREE.CylinderGeometry(w / 2, w / 2, L, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, h * .56 / w, 1).rotateY(Math.atan2(b[0] - a[0], b[1] - a[1])); metal.add(v.translate(c[0], h * .72, c[1]), '#98a2ac'); }
    blocks.push({ P, top: h });
  }
  /* ---------- the tower ---------- */
  {
    const [x, z] = pl.tower, t = pl.kind === 'jet' ? look.tower : 'small', H = t === 'needle' ? 74 : t === 'small' ? 17 : t === 'sail' ? 62 : 52;
    if (t === 'needle') { solid.tube('#d6d8da', 4.2, 2.6, H, x, H / 2, z, 16); for (let k = 1; k < 4; k++) metal.tube(look.trim, 3.9 - k * .35, 3.9 - k * .35, .5, x, H * k / 4, z, 16); }
    else if (t === 'sail') { solid.tube('#d8cfb8', 4, 3, H, x, H / 2, z, 12); for (let k = 0; k < 18; k++) { const u = k / 18; metal.box('#e8e2cc', 2.2 + Math.sin(u * Math.PI) * 5.5, H / 18, 1.1, x + 3.6 + Math.sin(u * Math.PI) * 2.6, u * H + H / 36, z); } }
    else if (t === 'goblet') { solid.tube('#d9dadc', 3, 2.2, H * .6, x, H * .3, z, 12); solid.tube('#d9dadc', 2.2, 6, H * .4, x, H * .8, z, 16); }
    else solid.tube('#cfd2d6', t === 'small' ? 2 : 3.4, t === 'small' ? 1.7 : 2.9, H, x, H / 2, z, 12);
    const r = t === 'small' ? 3 : 6.4; metal.tube(look.trim, r, r + .6, 1.4, x, H + .7, z, 16); glazing.tube('#355a74', r - .4, r + .7, 3.6, x, H + 3.2, z, 16); metal.tube('#e4e6e8', r + 1.1, r, 1.2, x, H + 5.6, z, 16); metal.tube('#8d949c', .2, .12, 7, x, H + 9.5, z, 6); glow.tube('#ff3a28', .35, .35, .5, x, H + 13.2, z, 8);
    lamp(x, H + 13.5, z, '#ff3a28'); for (let i = 0; i < 4; i++) wall([x + Math.cos(i * 1.571) * 4, z + Math.sin(i * 1.571) * 4], [x + Math.cos((i + 1) * 1.571) * 4, z + Math.sin((i + 1) * 1.571) * 4], H + 6);
    blocks.push({ P: [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], top: H + 7 });
  }
  // a windsock by the landing end
  { const r = pl.land, x = r.a[0] + r.ux * 120 - r.uz * (r.r.w / 2 + 22), z = r.a[1] + r.uz * 120 + r.ux * (r.r.w / 2 + 22); metal.tube('#e9e9e4', .1, .1, 6, x, 3, z, 6); metal.tube('#e8662a', .55, .18, 3, x + 1.5, 6, z, 10, 'x'); }
  await rest();
  mesh(ground.done(), M.ground, { order: -3 }); mesh(paint.done(), M.paint, { order: -2 }); mesh(ink.done(), M.ink, { order: -1 });
  await rest();
  mesh(solid.done(), M.solid, { cast: true }); await rest(); mesh(metal.done(), M.metal, { cast: true }); mesh(glazing.done(), M.glazing); mesh(glow.done(), M.glow, { receive: false });
  if (signs.raw.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(signs.raw, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(signs.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(signs.col, 3)); g.computeVertexNormals(); const m = mesh(g, M.sign, { receive: false }); m.material.side = THREE.DoubleSide; }
  if (glass.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glass, 3)); g.computeVertexNormals(); mesh(g, M.glass, { receive: false }); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lamps.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(lamps.c, 3)); g.computeBoundingSphere(); const pts = new THREE.Points(g, M.lights); pts.matrixAutoUpdate = false; group.add(pts); }
  // colours and normals in bytes: the great airports take 10 MB in place of 18
  group.traverse((o) => { if (!o.geometry || o.isPoints) return; for (const [k, Kind, most] of [['color', Uint8Array, 255], ['normal', Int8Array, 127]]) { const a = o.geometry.attributes[k]; if (!a || !(a.array instanceof Float32Array)) continue; const n = k === 'color' ? 3 : 3, w = 4, out = new Kind(a.count * w); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[i * w + j] = Math.round(Math.max(-1, Math.min(1, a.array[i * 3 + j])) * most); const B = new THREE.InterleavedBuffer(out, w); o.geometry.setAttribute(k, new THREE.InterleavedBufferAttribute(B, 3, 0, true)); } });
  return { group, walls, blocks, doors, main };
}
