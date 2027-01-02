// LANDMARKS - the buildings everybody knows, modelled by hand and set down where they really stand (latitude and longitude from the map).
// One merged shape and one material per city, so each costs a single draw. Plain outlines from the map underneath are kept as walls you can bump into.
import * as THREE from 'three';
import { CITIES } from './cities.js';
import { kit, marksMaterial } from './markkit.js';
import { bangalore } from './marks-bangalore.js';
import { hongkong } from './marks-hongkong.js';
import { miami, beach } from './marks-miami.js';
import { singapore } from './marks-singapore.js';
import { dubai } from './marks-dubai.js';
import { la } from './marks-la.js';
import { london } from './marks-london.js';
import { midtown, downtown, granite, BROOKLYN } from './marks-newyork.js';

const BOX = { la: [34.04, -118.262, 34.06, -118.24], miami: [25.762, -80.2, 25.785, -80.18], nyc: [40.700, -74.020, 40.722, -73.996], london: [51.4985, -0.13, 51.5165, -0.073], dubai: [25.184, 55.26, 25.206, 55.286], singapore: [1.2745, 103.845, 1.2965, 103.868], hongkong: [22.276, 114.15, 22.3, 114.179], bangalore: [12.966, 77.586, 12.986, 77.612], midtown: [40.744, -73.996, 40.768, -73.968], beach: [25.7655, -80.145, 25.7935, -80.1265] };
const BUILD = { midtown, nyc: downtown, beach, miami, london, dubai, singapore, hongkong, bangalore, la };

/** a place on the map (latitude, longitude) in the world */
export function spot(id, a, o) { const B = BOX[id], S = CITIES[id], la = (B[0] + B[2]) / 2, lo = (B[1] + B[3]) / 2; return [(o - lo) * 111320 * Math.cos(la * Math.PI / 180) + S.x, -(a - la) * 110950 + S.z]; }
export function createLandmarks(uNight = { value: 0 }, lite = false) {
  const mat = marksMaterial(uNight);
  return { mat, /** the bridge of granite and wire that leads out of New York, and the steel one beside it on a deck of metro.js */ bridge(d = BROOKLYN) { const K = kit(lite); granite(K, d); return K.done(); }, has: (id) => !!BUILD[id],
    /** the shape for one city, in world places. pause: waited for now and then, so the game goes on meanwhile. D: the city's map.
        own: buildings of the map that are drawn here and keep their walls · gone: taken out altogether · walls: [outline, from, to], what stands here instead to bump into and land on */
    async build(id, D, pause = async () => {}) {
      const B = BOX[id], C = CITIES[id], la = (B[0] + B[2]) / 2, lo = (B[1] + B[3]) / 2, kx = 111320 * Math.cos(la * Math.PI / 180), kz = 110950, K = kit(lite), xz = (a, o) => [(o - lo) * kx + C.x, -(a - la) * kz + C.z], own = new Set(), gone = new Set();
      const at = (a, o, h = 0, y = 0) => { const [x, z] = xz(a, o); K.at(x, y, z, h); }; at.xz = xz;
      const near = (R, test) => { const out = [], [X, Z] = K.to(0, 0); D.buildings.forEach((b, i) => { const n = b[0].length / 2; let x = 0, z = 0; for (let k = 0; k < n; k++) { x += b[0][k * 2] / 10 / n; z += b[0][k * 2 + 1] / 10 / n; } if (Math.hypot(x + C.x - X, z + C.z - Z) > R || gone.has(i)) return; const P = []; let area = 0; for (let k = 0; k < n; k++) P.push(K.from(b[0][k * 2] / 10 + C.x, b[0][k * 2 + 1] / 10 + C.z)); for (let k = 0, j = n - 1; k < n; j = k++) area += P[j][0] * P[k][1] - P[k][0] * P[j][1]; const [px, pz] = K.from(x + C.x, z + C.z), q = { i, P, x: px, z: pz, h: b[1] / 10, lo: b[2] / 10, tint: b[3] || undefined, pitch: b[7], turn: Math.sign(area) }; if (!test || test(q)) out.push(q); }); return out; };
      /** the map's own buildings round the place you are at, to be drawn here */ K.map = (R, test) => near(R, test).map((b) => { own.add(b.i); return b; }); /** the same, only to look at; take(b) then makes one of them yours */ K.near = near; K.take = (b) => { own.add(b.i); return b; }; K.clear = (R, test) => { for (const b of near(R, test)) gone.add(b.i); };
      const r = BUILD[id](K, at); let clear = []; if (r.next) { for (;;) { const s = r.next(); if (s.done) break; await pause(K); } } else clear = r[1]; await pause();
      return { geo: K.done(), own, gone, walls: K.stops, clear: clear.map(([a, o, R, top = 0]) => [...xz(a, o), R, top]) };
    } };
}
