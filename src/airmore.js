// MORE CRAFT: motor yacht, coastal ship, offshore race boat, hot air balloon, ride-on quadcopter and a camera drone. Original designs.
// Axes: +z forward, +x left, y up; the waterline (or the ground) is y = 0. K is the shape kit from craft.js; mats are its shared materials.
import * as THREE from 'three';
const PI = Math.PI, TAU = PI * 2, lerp = (a, b, t) => a + (b - a) * t;

export const MORE = {
  raceboat: { kind: 'boat', name: 'Marlin offshore racer', L: 11.6, W: 2.7, power: 15, top: 48, eye: [0, 2.0, -1.6], cam: [13, 4.2] },
  yacht: { kind: 'boat', name: 'Lady Calder motor yacht', L: 27, W: 6.6, power: 3.4, top: 18, eye: [0, 7.1, 2.4], cam: [34, 11], look: 4 },
  ship: { kind: 'boat', name: 'Tern coastal ship', L: 46, W: 9.4, power: 1.5, top: 12, eye: [0, 11.6, -11.2], cam: [58, 19], look: 6 },
  balloon: { kind: 'heli', float: true, name: 'Hot air balloon', nose: 1, span: 1, size: .8, eye: [0, 1.75, .3], cam: [30, 7], look: 8.5 },
  quad: { kind: 'heli', name: 'Gannet ride-on quadcopter', nose: 1.3, span: 1.6, size: .42, quick: 3, agile: 1.7, eye: [0, 1.5, .1], cam: [7.5, 2.6] },
  drone: { kind: 'heli', remote: true, name: 'Camera drone', nose: .3, span: .3, size: .1, quick: 5, agile: 2.1, eye: [0, .1, .24], cam: [2.6, .9] },
};
// parked where [type, x, z, heading]
export const MORE_HOMES = [['raceboat', 14, 424, PI / 2], ['yacht', -78, 424, PI / 2], ['ship', -25, 420, PI / 2], ['balloon', -24, 196, 0], ['quad', -46, 176, PI], ['drone', -8, 184, 0]];

export function moreModels(kit, mats) {
  // a hull: sections from stern (z0) to bow (z1), flared, with a pointed raked stem and a deck
  function hull(K, { L, W, deck, bow, draft, fine = 1.7, colors: [side, stripe, bottom], deckColor, n = 40 }) {
    const at = (t) => { const w = W / 2 * (t < .45 ? lerp(.9, 1, t / .45) : Math.max(0, 1 - ((t - .45) / .55) ** fine)), y = deck + (bow - deck) * Math.max(0, (t - .3) / .7) ** 2, z = -L / 2 + L * t; return [w, y, z]; };
    const ring = (t) => { const [w, y, z] = at(t), rake = Math.max(0, (t - .7) / .3) ** 2 * L * .05, low = Math.max(.02, w * (t > .6 ? lerp(.86, .35, (t - .6) / .4) : .86)); return [[0, -draft * (1 - Math.max(0, t - .8) * 3), z - rake * 1.6], [low * .78, -draft * .45, z - rake * 1.3], [low, .06, z - rake], [lerp(low, w, .3), .06 + (y - .06) * .22, z - rake * .75], [w, y - .18, z], [w, y, z]]; };
    const strips = [[0, 2, bottom], [2, 3, stripe], [3, 5, side]];
    for (const [a, b, color] of strips) for (const s of [1, -1]) { const P = [], I = [], m = b - a + 1; for (let i = 0; i <= n; i++) for (const p of ring(i / n).slice(a, b + 1)) P.push(p[0] * s, p[1], p[2]); for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const q = i * m + j; s > 0 ? I.push(q, q + 1, q + m, q + 1, q + m + 1, q + m) : I.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); } mesh(K, 'paint', color, P, I); }
    { const P = [], I = []; for (let i = 0; i <= n; i++) { const [w, y, z] = at(i / n); P.push(w - .02, y - .06, z, -w + .02, y - .06, z); if (i < n) { const q = i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } mesh(K, 'rough', deckColor, P, I.map((_, i) => I[i - i % 3 + [0, 2, 1][i % 3]])); }
    { const R = ring(0), P = [], I = []; for (const s of [1, -1]) for (const p of R) P.push(p[0] * s, p[1], p[2]); const m = R.length; for (let i = 0; i < m - 1; i++) I.push(i, i + m, i + 1, i + 1, i + m, i + m + 1); mesh(K, 'paint', side, P, I); }
    // rubbing strake
    for (const s of [1, -1]) for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n); K.tube('rough', '#20262a', [s * a[0], a[1] - .06, a[2]], [s * b[0], b[1] - .06, b[2]], .05, .05, 6); }
    return at;
  }
  function mesh(K, key, color, P, I) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return K.geo(key, g, color); }
  // a deck house: square at the back, rounded at the front, edges softened
  function tier(K, key, color, y0, y1, z0, z1, w, { nose = .5, bevel = .08, back = .15 } = {}) {
    const s = new THREE.Shape(), f = (z1 - z0) * nose, h = w / 2, b = Math.min(back, h * .5);
    s.moveTo(-h + b, -z0); s.lineTo(h - b, -z0); s.quadraticCurveTo(h, -z0, h, -z0 - b); s.lineTo(h, -(z1 - f)); s.bezierCurveTo(h, -(z1 - f * .35), h * .62, -z1, 0, -z1); s.bezierCurveTo(-h * .62, -z1, -h, -(z1 - f * .35), -h, -(z1 - f)); s.lineTo(-h, -z0 - b); s.quadraticCurveTo(-h, -z0, -h + b, -z0);
    const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 14 }); g.rotateX(-PI / 2); g.translate(0, y0 + bevel, 0); return K.geo(key, g, color);
  }
  function rail(K, pts, h = 1, step = 1.4, color = '#d5dadd') {
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(d / step)); for (const k of [h, h * .55]) K.tube('paint', color, [a[0], a[1] + k, a[2]], [b[0], b[1] + k, b[2]], .022, .022, 6); for (let j = 0; j < n; j++) { const t = j / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); K.tube('paint', color, [x, y, z], [x, y + h, z], .018, .018, 6); } }
  }
  function rotor(r, y, blades = 2, tint = '#15181b') {
    const o = new THREE.Group(), K = kit(); for (let i = 0; i < blades; i++) { const a = i / blades * TAU; K.box('rough', tint, Math.cos(a) * r * .5, 0, -Math.sin(a) * r * .5, r, r * .022, r * .1, .16, a, 0); } K.tube('rough', tint, [0, -r * .06, 0], [0, r * .07, 0], r * .07, r * .05, 12);
    o.add(K.done(mats)); const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-PI / 2), mats.blur); disc.visible = false; o.add(disc); o.userData.disc = disc; o.position.y = y; return o;
  }

  return {
    raceboat() {
      const K = kit(), at = hull(K, { L: 11.6, W: 2.7, deck: .95, bow: 1.15, draft: .5, fine: 2.3, colors: ['#f3a712', '#101820', '#e9ecee'], deckColor: '#f3a712' });
      K.loft('paint', '#101820', [[5.2, 1.08, .02, .02], [4.4, 1.12, .34, .12, 2.4], [2.6, 1.16, .72, .26, 2.6], [.9, 1.2, .92, .4, 2.8], [.4, 1.2, .9, .4, 2.8]], 40);
      K.loft('glass', '#27404a', [[1.9, 1.34, .3, .1], [1.2, 1.5, .62, .28, 2.4], [.3, 1.62, .76, .4, 2.6], [-.5, 1.62, .78, .44, 2.6], [-.7, 1.55, .74, .4, 2.6]], 36);
      for (const x of [.42, -.42]) { K.box('rough', '#1b1e21', x, 1.12, -1.5, .62, .2, .66); K.box('rough', '#1b1e21', x, 1.52, -1.86, .62, .8, .18, -.16); K.box('rough', '#f3a712', x, 1.62, -1.76, .1, .6, .04, -.16); }
      K.loft('paint', '#101820', [[-2.1, 1.1, .8, .3, 3], [-2.6, 1.22, .98, .42, 3.4], [-4.8, 1.2, 1.0, .4, 3.4], [-5.5, 1.08, .92, .26, 3]], 36); for (const x of [.5, 0, -.5]) for (let i = 0; i < 6; i++) K.box('rough', '#050607', x, 1.61, -3 - i * .32, .34, .03, .12, .3);
      for (const s of [1, -1]) { K.wing('paint', '#f3a712', [s * 1.0, 1.4, -4.7, .7, .06], [s * 1.12, 2.55, -5.2, .5, .05], true); for (const x of [.3, .62]) K.tube('paint', '#b9bfc3', [s * x, .55, -5.75], [s * x, .5, -6.15], .1, .12, 16); }
      K.wing('paint', '#101820', [1.14, 2.52, -5.1, .62, .05], [-1.14, 2.52, -5.1, .62, .05]);
      for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const p = at(.22 + i * .07), q = at(.255 + i * .07); K.tube('paint', '#ffffff', [s * (p[0] + .012), .62, p[2]], [s * (q[0] + .012), .74, q[2]], .035, .035, 6); }
      K.box('rough', '#0f1214', 0, 1.42, -.98, 1.3, .34, .24, -.4); K.geo('rough', new THREE.TorusGeometry(.17, .022, 8, 26).rotateX(-.5).translate(.42, 1.52, -1.14), '#0b0c0d');
      return { body: K.done(mats) };
    },
    yacht() {
      const K = kit(), W = '#f4f2ec', G = '#1c2b33', T = '#b98d5b', at = hull(K, { L: 27, W: 6.6, deck: 2.1, bow: 3.3, draft: 1.3, fine: 2, colors: [W, '#16324a', '#7a2a22'], deckColor: T });
      for (const s of [1, -1]) { for (let i = 0; i < 9; i++) { const p = at(.2 + i * .065), q = at(.235 + i * .065); K.tube('glass', G, [s * (p[0] * .985 + .03), p[1] - .85, p[2]], [s * (q[0] * .985 + .03), q[1] - .85, q[2]], .2, .2, 10); } }
      tier(K, 'paint', W, 2.05, 2.55, -9.6, 7.8, 5.5, { nose: .5 }); tier(K, 'glass', G, 2.5, 3.75, -8.6, 7.2, 5.3, { nose: .55 }); tier(K, 'paint', W, 3.7, 4.05, -10.6, 7.3, 5.9, { nose: .52, bevel: .14 });
      tier(K, 'glass', G, 4.0, 5.2, -5.6, 5.0, 4.6, { nose: .5 }); tier(K, 'paint', W, 5.15, 5.45, -7.4, 5.2, 5.2, { nose: .5, bevel: .13 }); tier(K, 'paint', W, 5.42, 5.95, -4.4, 3.7, 4.3, { nose: .45 }); tier(K, 'glass', G, 5.9, 6.5, 1.6, 3.6, 3.9, { nose: .8, bevel: .03 });
      for (const s of [1, -1]) for (let i = 0; i < 6; i++) { K.box('paint', W, s * 2.66, 3.12, -7.6 + i * 1.9, .06, 1.2, .16); if (i < 5) K.box('paint', W, s * 2.31, 4.6, -4.8 + i * 1.4, .06, 1.1, .12); }
      for (const s of [1, -1]) { K.loft('paint', W, [[-3.6, 6.4, .1, .5, 3], [-2.9, 6.6, .13, .72, 3], [-2.1, 6.4, .1, .5, 3]].map(([z, y, w, h, n]) => [z, y, w, h, n]), 20).translate(s * 2.0, 0, 0); } tier(K, 'paint', W, 7.0, 7.22, -4.2, -1.4, 4.5, { nose: .3, bevel: .09 });
      K.geo('paint', new THREE.SphereGeometry(.42, 24, 16).translate(.95, 7.6, -2.8), '#fbfaf6'); K.geo('paint', new THREE.SphereGeometry(.42, 24, 16).translate(-.95, 7.6, -2.8), '#fbfaf6'); K.tube('paint', W, [0, 7.2, -2.6], [0, 8.6, -2.9], .07, .04); K.box('paint', '#e3e5e2', 0, 7.75, -2.55, 1.6, .12, .2);
      // aft deck: table, sofas, steps and a bathing platform
      K.box('rough', T, 0, .42, -13.9, 5.2, .1, 1.5); for (const s of [1, -1]) for (let i = 0; i < 6; i++) K.box('rough', T, s * 2.2, .55 + i * .28, -13.3 + i * .3, 1.1, .08, .34);
      const sofa = (x, y, z, w, d, back = -1) => { K.box('rough', '#e8e1d2', x, y + .24, z, w, .42, d); K.box('rough', '#d9cfba', x, y + .62, z + back * d * .42, w, .42, d * .2); }; sofa(0, 2.08, -11.9, 3.8, .9); K.box('rough', T, 0, 2.6, -10.7, 1.9, .06, .9); K.tube('paint', '#aeb4b8', [0, 2.1, -10.7], [0, 2.6, -10.7], .08); sofa(1.1, 5.45, -5.6, 1.7, .9); sofa(-1.1, 5.45, -5.6, 1.7, .9);
      for (const x of [1.25, 0, -1.25]) { K.box('rough', '#efe9dc', x, 2.98, 8.3, 1.0, .18, 2.0, .05); K.box('rough', '#23506e', x, 3.1, 7.5, .9, .12, .4); }
      const edge = (t0, t1, n, off) => (s) => Array.from({ length: n + 1 }, (_, i) => { const p = at(lerp(t0, t1, i / n)); return [s * Math.max(0, p[0] - off), p[1], p[2]]; }); for (const s of [1, -1]) rail(K, edge(.5, .985, 9, .14)(s), .95, 1.3); for (const s of [1, -1]) rail(K, [[s * 2.7, 4.05, -10.3], [s * 2.7, 4.05, -5.8]], .9); rail(K, [[-2.7, 4.05, -10.3], [2.7, 4.05, -10.3]], .9); for (const s of [1, -1]) rail(K, [[s * 2.4, 5.45, -7.1], [s * 2.4, 5.45, -4.6]], .85);
      K.tube('paint', '#d5dadd', [0, 2.1, -13.2], [0, 4.2, -13.7], .03, .02); K.box('rough', '#0c5c6e', .5, 3.85, -13.62, .95, .55, .02);
      return { body: K.done(mats) };
    },
    ship() {
      const K = kit(), W = '#e9e4d6', at = hull(K, { L: 46, W: 9.4, deck: 3.4, bow: 5.6, draft: 2.6, fine: 2.6, colors: ['#1d4a55', '#e9e4d6', '#8a2f22'], deckColor: '#6d3a2c' });
      // hold, hatches and stacked boxes
      K.box('rough', '#384247', 0, 3.75, 3.6, 7.2, .8, 23); const C = ['#b5432c', '#1f6f7a', '#d79a2b', '#e4dfd1', '#4b5f3a', '#7a3b52']; let k = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let h = 0; h < 2 - (r + c * 2) % 3 % 2; h++) { const x = (c - 1) * 2.45, y = 5.45 + h * 2.55, z = -4.2 + r * 6.6, col = C[k++ % 6]; K.box('rough', col, x, y, z, 2.36, 2.5, 6.05); for (let i = -9; i <= 9; i++) for (const s of [1, -1]) if (c === 0 && s < 0 || c === 2 && s > 0) K.box('rough', col, x + s * 1.2, y, z + i * .31, .07, 2.3, .13); for (const e of [-3.05, 3.05]) for (const q of [-.4, .4]) K.tube('paint', '#c9ccca', [x + q, y - 1.1, z + e], [x + q, y + 1.1, z + e], .03, .03, 6); }
      // bridge at the back
      tier(K, 'paint', W, 3.3, 6.2, -20.6, -9.6, 7.8, { nose: .08, bevel: .1 }); tier(K, 'paint', W, 6.15, 8.7, -19.4, -10.2, 7.0, { nose: .08, bevel: .1 }); tier(K, 'paint', W, 8.6, 10.7, -17.4, -10.4, 6.2, { nose: .1, bevel: .08 }); tier(K, 'glass', '#22343c', 10.6, 12.0, -16.8, -9.9, 6.6, { nose: .12, bevel: .05 }); tier(K, 'paint', W, 11.95, 12.3, -17.4, -9.6, 7.2, { nose: .1, bevel: .12 }); K.box('paint', W, 0, 10.55, -11, 9.3, .18, 2.0);
      for (const s of [1, -1]) { for (let i = 0; i < 6; i++) { K.box('glass', '#22343c', s * 3.91, 5.0, -19.4 + i * 1.7, .06, .75, .75); if (i < 5) K.box('glass', '#22343c', s * 3.51, 7.6, -18.4 + i * 1.7, .06, .75, .75); } for (let i = 0; i < 5; i++) K.box('paint', W, s * 3.31, 11.3, -16 + i * 1.35, .05, 1.3, .12);
        // lifeboats on their arms
        K.loft('paint', '#e2622a', [[-16.6, 9.2, .05, .1], [-16.1, 9.2, .55, .55, 2.4], [-13.8, 9.2, .62, .62, 2.6], [-12.4, 9.2, .5, .5, 2.4], [-11.9, 9.2, .05, .1]], 24).translate(s * 4.0, 0, 0); for (const z of [-15.6, -12.9]) K.tube('paint', '#c9ccca', [s * 3.3, 8.7, z], [s * 4.1, 10.3, z], .07, .06); }
      for (let i = -3; i <= 3; i++) if (i % 2) K.box('glass', '#22343c', i * .9, 7.6, -10.08, .8, .75, .05); K.loft('paint', '#1d4a55', [[0, 0, 1.0, 1.3, 3], [2.6, 0, .9, 1.15, 3]].map(([z, y, w, h, n]) => [z, y, w, h, n]), 28).rotateX(-PI / 2).translate(0, 12.2, -15.6); K.box('paint', '#e9b949', 0, 13.6, -15.6, 1.95, .5, 2.5);
      K.tube('paint', '#d9d3c3', [0, 12.2, -12.6], [0, 16.6, -12.8], .14, .06); K.box('paint', '#e3e5e2', 0, 15.0, -12.4, 2.6, .16, .26); K.tube('paint', '#d79a2b', [0, 4.4, 16.6], [0, 11.2, 16.6], .26, .16); K.tube('paint', '#d79a2b', [0, 10.4, 16.6], [0, 6.6, 9.4], .16, .1); K.tube('rough', '#1a1c1e', [0, 11.1, 16.6], [0, 6.7, 9.5], .025, .025, 6);
      for (const s of [1, -1]) { rail(K, Array.from({ length: 13 }, (_, i) => { const p = at(lerp(.05, .985, i / 12)); return [s * Math.max(0, p[0] - .2), p[1], p[2]]; }), 1.05, 1.8, '#cfd3cf'); K.box('rough', '#15181a', s * 4.0, 4.0, 17.2, .7, 1.2, .3, .2, s * -.5); for (const z of [-21, 18]) for (const o of [0, .7]) K.tube('rough', '#1b1e20', [s * 2.6, 3.4 + (z > 0 ? 1.2 : 0), z + o], [s * 2.6, 4.1 + (z > 0 ? 1.2 : 0), z + o], .16, .2, 12); }
      return { body: K.done(mats) };
    },
    balloon() {
      const K = kit(), N = 20, C = ['#d9452b', '#f2b134', '#f3ead6', '#157a86'], P = [[.62, 3.1], [1.5, 4.5], [3.0, 6.6], [4.9, 9.0], [6.5, 11.6], [7.3, 14.2], [7.15, 16.7], [6.1, 18.9], [4.2, 20.6], [1.9, 21.6], [.02, 21.85]].map(([r, y]) => new THREE.Vector2(r, y)), curve = new THREE.SplineCurve(P).getPoints(38);
      for (let i = 0; i < N; i++) for (const [a, b, c] of [[0, 13, C[3]], [13, 26, C[i % 2 ? 0 : 2]], [26, 38, C[i % 2 ? 1 : 0]]]) { const pts = curve.slice(a, b + 1).map((p) => p.clone()); const g = new THREE.LatheGeometry(pts, 6, i / N * TAU, TAU / N), p = g.attributes.position; for (let v = 0; v < p.count; v++) { const an = Math.atan2(p.getX(v), p.getZ(v)), k = ((an / TAU * N) % 1 + 1) % 1, puff = 1 + Math.sin(k * PI) * .035; p.setX(v, p.getX(v) * puff); p.setZ(v, p.getZ(v) * puff); } g.computeVertexNormals(); K.geo('rough', g, c); }
      const w = '#a8743e', d = '#7d5229'; for (let r = 0; r < 9; r++) for (const [x, z, a, b] of [[.72, 0, .07, 1.5], [-.72, 0, .07, 1.5], [0, .72, 1.5, .07], [0, -.72, 1.5, .07]]) K.box('rough', r % 2 ? w : d, x, .12 + r * .115, z, a + (r % 2) * .014, .11, b + (r % 2) * .014); K.box('rough', d, 0, .05, 0, 1.44, .08, 1.44);
      for (const [a, b] of [[[.74, .74], [.74, -.74]], [[.74, -.74], [-.74, -.74]], [[-.74, -.74], [-.74, .74]], [[-.74, .74], [.74, .74]]]) K.tube('rough', '#4a2d18', [a[0], 1.16, a[1]], [b[0], 1.16, b[1]], .055, .055, 12);
      for (const x of [.7, -.7]) for (const z of [.7, -.7]) { K.tube('paint', '#c9cdd0', [x, 1.1, z], [x * .5, 2.35, z * .5], .025, .02); K.tube('rough', '#2a2c2e', [x * .5, 2.35, z * .5], [x * .85, 3.2, z * .85], .012, .012, 5); K.tube('rough', '#e3ddcf', [x * .72, .1, z * .72], [x * .72, .95, z * .72], .13, .13, 16); }
      for (const s of [.2, -.2]) { K.tube('paint', '#c9cdd0', [s, 2.2, 0], [s, 2.52, 0], .13, .15, 20); K.tube('rough', '#1c1e20', [s, 2.0, 0], [s, 2.2, 0], .05, .05); } K.box('paint', '#c9cdd0', 0, 2.3, 0, .8, .04, .04); K.box('paint', '#c9cdd0', 0, 2.3, 0, .04, .04, .8);
      const body = K.done({ ...mats, rough: mats.cloth }); return { body, burn: [[.2, 2.5, 0, .16, PI / 2], [-.2, 2.5, 0, .16, PI / 2]] };
    },
    quad() {
      const K = kit(), a = '#e8562a', k = '#1a1d20', g = '#c5cacd', spin = [];
      K.loft('paint', a, [[1.35, .62, .03, .03], [1.15, .66, .22, .12, 2.4], [.7, .74, .36, .2, 2.6], [.2, .76, .38, .22, 2.8], [-.6, .74, .34, .22, 2.8], [-1.05, .74, .22, .15, 2.4], [-1.25, .76, .03, .03]], 32); K.loft('rough', k, [[.2, .98, .14, .05], [.05, 1.0, .2, .09, 2.8], [-.6, 1.02, .22, .1, 2.8], [-.85, 1.1, .18, .12, 2.6], [-.95, 1.12, .03, .03]], 28);
      K.loft('glass', '#2a4650', [[.95, .95, .05, .02], [.75, 1.08, .2, .13], [.5, 1.2, .22, .16], [.38, 1.24, .2, .14]], 24); K.tube('rough', k, [.36, 1.16, .36], [-.36, 1.16, .36], .02, .02); for (const s of [1, -1]) K.tube('rough', '#0c0d0e', [s * .24, 1.16, .36], [s * .4, 1.14, .32], .028, .028, 12);
      for (const x of [1, -1]) for (const z of [1, -1]) { const X = x * 1.35, Z = z * 1.3; K.tube('paint', g, [x * .28, .7, z * .55], [X, .82, Z], .065, .045, 14); K.tube('rough', k, [X, .7, Z], [X, .98, Z], .1, .09, 20); K.geo('paint', new THREE.TorusGeometry(.92, .035, 10, 56).rotateX(PI / 2).translate(X, 1.0, Z), a); for (let i = 0; i < 4; i++) { const q = i * PI / 2 + .5; K.tube('paint', g, [X, .86, Z], [X + Math.cos(q) * .92, 1.0, Z + Math.sin(q) * .92], .014, .014, 6); } const r = rotor(.86, 1.02); r.position.set(X, 1.03, Z); spin.push([r, 'y', x * z * 1.6]); }
      for (const s of [1, -1]) { K.tube('rough', k, [s * .5, .06, .95], [s * .5, .06, -.95], .04, .04); for (const z of [.6, -.6]) K.tube('paint', g, [s * .26, .62, z], [s * .5, .08, z * 1.15], .028, .028); K.box('rough', k, s * .5, .54, .1, .26, .03, .4); K.tube('rough', k, [s * .28, .6, .1], [s * .42, .54, .1], .025, .025); } K.geo('glass', new THREE.SphereGeometry(.09, 16, 12).translate(0, .66, 1.3), '#fff2cf');
      return { body: K.done(mats), spin };
    },
    drone() {
      const K = kit(), k = '#2a2e32', g = '#dfe3e5', spin = [];
      K.loft('paint', g, [[.2, .15, .02, .015], [.17, .155, .06, .035, 2.6], [0, .16, .075, .045, 3], [-.16, .155, .06, .035, 2.6], [-.19, .15, .02, .015]], 24); K.box('rough', k, 0, .2, -.03, .07, .015, .18); K.geo('rough', new THREE.SphereGeometry(.04, 18, 14).translate(0, .095, .15), k); K.geo('glass', new THREE.SphereGeometry(.024, 14, 10).translate(0, .095, .178), '#10202a');
      for (const x of [1, -1]) for (const z of [1, -1]) { K.tube('paint', g, [x * .05, .16, z * .08], [x * .22, .17, z * .19], .014, .011, 10); K.tube('rough', k, [x * .22, .15, z * .19], [x * .22, .2, z * .19], .022, .02, 14); K.tube('rough', k, [x * .22, .15, z * .19], [x * .23, .0, z * .2], .008, .006, 8); K.geo('paint', new THREE.SphereGeometry(.009, 8, 6).translate(x * .22, .145, z * .205), z > 0 ? '#e23b22' : '#2fd06a'); const r = rotor(.13, .21); r.position.set(x * .22, .21, z * .19); spin.push([r, 'y', x * z * 2]); }
      return { body: K.done(mats), spin };
    },
  };
}
