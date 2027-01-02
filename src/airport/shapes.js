// AIRPORT SHAPES - a small kit (coloured pieces joined into one) and everything that moves: airliners in invented liveries, light planes, service vehicles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = new THREE.Color();
export function bag() {
  const parts = [];
  const add = (g, color) => {
    const o = g.index ? g.toNonIndexed() : g; if (o !== g) g.dispose(); o.deleteAttribute('uv'); C.set(color); const n = o.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!o.attributes.normal) o.computeVertexNormals(); parts.push(o); return o;
  };
  return {
    add,
    box: (color, w, h, d, x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); return add(g.translate(x, y, z), color); },
    tube: (color, r0, r1, len, x, y, z, seg = 10, axis = 'y') => { const g = new THREE.CylinderGeometry(r1, r0, len, seg); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(-Math.PI / 2); return add(g.translate(x, y, z), color); },
    /** a flat piece with thickness: outline in (x, z), at height y */
    slab: (color, P, y, t) => { const s = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); return add(g.rotateX(-Math.PI / 2).translate(0, y, 0), color); },
    done() { if (!parts.length) return null; const g = mergeGeometries(parts); for (const p of parts) p.dispose(); parts.length = 0; g.computeBoundingSphere(); return g; },
  };
}

/* ------------------------------------------------------------ airliners: nose at +z, wheels on the ground, middle at the origin */
export const LIVERIES = [
  { name: 'Meridian', tail: '#14468c', line: '#14468c', emblem: '#f2c14e', body: '#f1f3f4' },
  { name: 'Saffron Wing', tail: '#e4701e', line: '#7a1f3d', emblem: '#fff1d6', body: '#f4f1ea' },
  { name: 'Tern Atlantic', tail: '#0f7d79', line: '#0f7d79', emblem: '#ffffff', body: '#eef2f2' },
  { name: 'Halcyon', tail: '#2f6b35', line: '#b8982f', emblem: '#f4e9b5', body: '#f3f3ee' },
  { name: 'Vesper', tail: '#3b2a6b', line: '#c2355f', emblem: '#ffd9e4', body: '#dfe3ea' },
];
export function airliner(L) {
  const b = bag(), R = 2.05, Y = 3.9;
  const body = new THREE.LatheGeometry([[.02, -19], [.55, -17.6], [1.35, -14], [R, -9], [R, 13.5], [1.75, 16], [1.05, 17.9], [.35, 18.8], [.01, 19]].map(([r, y]) => new THREE.Vector2(r, y)), 18);
  body.rotateX(Math.PI / 2); const p = body.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < -9) p.setY(i, p.getY(i) + (-9 - p.getZ(i)) * .11);      // the tail sweeps up
  body.computeVertexNormals(); b.add(body.translate(0, Y, 0), L.body);
  for (const s of [1, -1]) {
    b.box(L.line, .06, .34, 25, s * (R - .005), Y - .22, 2);
    for (let z = -8; z <= 12; z += 1.05) b.box('#1d2a38', .08, .42, .34, s * R * .985, Y + .38, z);
    b.box('#5a6470', .08, 1.9, .9, s * R * .97, Y, 12.4);      // the front doors
    b.slab('#c7cbd0', [[s * 1.6, 3.2], [s * 17, -5.4], [s * 17, -7.4], [s * 7, -4.4], [s * 1.6, -4]], Y - 1.15, .34);
    b.box(L.tail, .2, 1.5, 1.6, s * 17, Y - .35, -6.5);      // winglet
    b.tube(L.tail, 1.05, 1.15, 3.6, s * 6.2, Y - 2.05, .6, 14, 'z'); b.tube('#22262b', .88, .88, .3, s * 6.2, Y - 2.05, 2.42, 14, 'z'); b.tube('#b9bfc6', 1.18, 1.18, .35, s * 6.2, Y - 2.05, 2.3, 14, 'z'); b.box('#c7cbd0', .25, .9, 2, s * 6.2, Y - 1.3, .2);
    b.slab('#c7cbd0', [[s * .6, -13.6], [s * 6.6, -17.6], [s * 6.6, -18.9], [s * .6, -17.6]], Y + .9, .22);
    b.tube('#3a3f45', .16, .16, 2, s * 2.6, 1.3, -1.6, 8); for (const dz of [-.55, .55]) b.tube('#141414', .62, .62, .55, s * 2.6, .62, -1.6 + dz, 12, 'x');
  }
  b.box('#121c28', 2.5, .55, .5, 0, Y + .85, 16.9); b.box('#121c28', 1.7, .5, .5, 0, Y + .75, 17.6);
  b.tube('#3a3f45', .13, .13, 2, 0, 1.25, 13.6, 8); b.tube('#141414', .42, .42, .6, 0, .42, 13.6, 12, 'x');
  const fin = new THREE.Shape([[-11.5, 0], [-17.2, 6.9], [-19.3, 6.9], [-18.2, 0]].map(([z, y]) => new THREE.Vector2(z, y)));
  b.add(new THREE.ExtrudeGeometry(fin, { depth: .36, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(.18, Y + 1.7, 0), L.tail);
  for (const s of [1, -1]) { const d = new THREE.CircleGeometry(1.25, 18).rotateY(s * Math.PI / 2).translate(s * .2, Y + 5.2, -16.7); b.add(d, L.emblem); const e = new THREE.CircleGeometry(.65, 14).rotateY(s * Math.PI / 2).translate(s * .22, Y + 5, -16.9); b.add(e, L.tail); }
  return b.done();
}
export function lightPlane(L) {
  const b = bag();
  const body = new THREE.LatheGeometry([[.02, -4.6], [.2, -4], [.55, -1.6], [.7, .6], [.62, 2], [.4, 3.4], [.01, 3.9]].map(([r, y]) => new THREE.Vector2(r, y)), 12); body.rotateX(Math.PI / 2); b.add(body.translate(0, 1.35, 0), L.body);
  b.slab(L.body, [[-5.5, 1.1], [5.5, 1.1], [5.5, -.2], [-5.5, -.2]], 2.2, .14); b.slab(L.tail, [[-1.9, -3.6], [1.9, -3.6], [1.9, -4.3], [-1.9, -4.3]], 1.5, .1);
  const fin = new THREE.Shape([[-3.3, 0], [-4.2, 1.5], [-4.8, 1.5], [-4.5, 0]].map(([z, y]) => new THREE.Vector2(z, y))); b.add(new THREE.ExtrudeGeometry(fin, { depth: .1, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(.05, 1.5, 0), L.tail);
  b.box('#1d2a38', 1.1, .42, 1.4, 0, 1.85, 1); for (const s of [1, -1]) { b.box(L.line, .05, .18, 5, s * .66, 1.25, 0); b.tube('#9a9fa5', .05, .05, 1.2, s * .7, .75, .5, 6); b.tube('#141414', .32, .32, .22, s * 1, .32, .5, 12, 'x'); b.tube('#9a9fa5', .05, .05, 1.5, s * 1.3, 1.75, .45, 6); }
  b.tube('#141414', .25, .25, .18, 0, .25, 2.8, 10, 'x'); b.tube('#9a9fa5', .04, .04, .8, 0, .65, 2.8, 6); b.box('#26292e', .12, 1.9, .06, 0, 1.35, 3.95); b.tube(L.tail, .22, .02, .45, 0, 1.35, 4.05, 10, 'z');
  return b.done();
}

/* ------------------------------------------------------------ service vehicles: front at +z */
const wheels = (b, x, zs, r = .45) => { for (const z of zs) for (const s of [1, -1]) b.tube('#141414', r, r, .34, s * x, r, z, 10, 'x'); };
export const VEHICLES = {
  tug() { const b = bag(); b.box('#d8b21f', 2.5, .9, 4.6, 0, .95, 0); b.box('#d8b21f', 1.6, .8, 1.3, 0, 1.75, -1.2); b.box('#1d2a38', 1.65, .45, 1.32, 0, 1.9, -1.2); b.box('#e8822a', .3, .22, .3, 0, 2.27, -1.2); wheels(b, 1.2, [1.5, -1.5], .55); return b.done(); },
  fuel() { const b = bag(); b.box('#e9ecef', 2.4, 1.9, 2, 0, 1.6, 2.5); b.box('#1d2a38', 2.42, .7, .9, 0, 2.1, 3.1); b.tube('#c9ced4', 1.15, 1.15, 4.8, 0, 1.95, -1.1, 14, 'z'); b.box('#2b7a55', 2.34, .22, 4.6, 0, 1.75, -1.1); b.box('#3a3f45', 2, .35, 7.2, 0, .85, 0); wheels(b, 1.1, [2.5, -1, -2.6], .55); return b.done(); },
  baggage() { const b = bag(); b.box('#2f6fb0', 1.5, .8, 2.4, 0, .85, 3.3); b.box('#2f6fb0', 1.4, .9, .15, 0, 1.6, 2.4); wheels(b, .75, [4, 2.6], .35);
    for (const [z, k] of [[.6, 0], [-1.9, 1], [-4.4, 2]]) { b.box('#55606b', 1.7, .18, 2, 0, .65, z); for (let i = 0; i < 4; i++) b.box(['#7a3b2e', '#28435f', '#4b4f55', '#6a5a2c'][(i + k) % 4], .72, .45 + (i % 2) * .2, .85, (i % 2 ? .4 : -.4), 1, z + (i > 1 ? .48 : -.48)); b.box('#33383e', .1, .1, .55, 0, .65, z + 1.2); wheels(b, .8, [z], .3); } return b.done(); },
  catering() { const b = bag(); b.box('#e9ecef', 2.4, 1.7, 1.8, 0, 1.5, 2.6); b.box('#1d2a38', 2.42, .6, .8, 0, 1.9, 3.15); b.box('#f4f4f2', 2.5, 2.1, 4.4, 0, 3.5, -.9); b.box('#c7492f', 2.52, .3, 4.42, 0, 3.4, -.9); for (const s of [1, -1]) { b.box('#55606b', .14, 2.4, .2, s * .8, 1.7, -.9); b.box('#55606b', .1, .14, 3, s * .8, 1.7, -.9); } b.box('#3a3f45', 2, .3, 6.6, 0, .85, 0); wheels(b, 1.1, [2.6, -2.2], .5); return b.done(); },
  bus() { const b = bag(); b.box('#e6e9ec', 2.9, 2.2, 10, 0, 1.75, 0); b.box('#1d2a38', 2.93, .9, 9.2, 0, 2.15, 0); b.box('#0f7d79', 2.95, .3, 10.02, 0, 1.15, 0); wheels(b, 1.3, [3.4, -3.4], .52); return b.done(); },
};
