// PORTS AND WATER - ferries and local boats on the real routes, container quays with cranes and ships, marinas with moored boats.
// Data: assets/ports/<city>.json (tools/build-ports.mjs, from the open map). Only what is near you exists; away from water it costs a distance test twice a second.
import * as THREE from 'three';
import { createSail, at } from './sail.js';
import { KINDS, CITY_BOATS, shape } from './fleet.js';
import { bag } from '../airport/shapes.js';
import { within, segD } from '../airport/plan.js';
import { CITIES, WIDE } from '../cities.js';
import { frame } from '../wide.js';

/** the boats you can take: specs for craft.js (power sets how hard they pull) */
export const BOATS = Object.fromEntries(Object.entries(KINDS).filter(([, k]) => k.eye).map(([id, k]) => ['port_' + id, { kind: 'boat', name: k.name, L: k.len, W: k.beam, power: k.power, top: k.speed * 2, eye: k.eye, cam: k.cam, reach: k.len / 2 + 8, look: k.len > 20 ? 5 : undefined }]));
export const boatModels = (mats) => Object.fromEntries(Object.entries(KINDS).filter(([, k]) => k.eye).map(([id]) => ['port_' + id, () => { const body = new THREE.Group(), m = new THREE.Mesh(shape(id).clone(), mats.paint); m.castShadow = true; body.add(m); return { body, burn: [] }; }]));

const DATA = new Map(), fetchCity = (k) => DATA.get(k) || DATA.set(k, fetch(new URL(`../../assets/ports/${k}.json`, import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => { DATA.delete(k); return null; })).get(k);
export const cityKey = (id) => Object.keys(WIDE).find((k) => WIDE[k] === WIDE[id]);

export function createPorts({ scene, city, craft, mobile }) {
  const REACH = mobile ? 1300 : 2600, MOST = mobile ? 7 : 14;
  const group = new THREE.Group(); group.name = 'ports'; scene.add(group); group.visible = false;
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .12 }), solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
  const wakeMat = new THREE.MeshBasicMaterial({ color: '#dfeef2', transparent: true, opacity: .34, depthWrite: false, vertexColors: false, alphaMap: fade(), side: THREE.DoubleSide, forceSinglePass: true });
  function fade() { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d'), G = g.createLinearGradient(0, 0, 0, 128); G.addColorStop(0, '#000'); G.addColorStop(1, '#fff'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128); g.fillStyle = G; for (let i = 0; i < 12; i++) { g.globalAlpha = .18 + (i % 3) * .1; g.beginPath(); g.moveTo(32, 128); g.lineTo(2 + i * 3, 0); g.lineTo(8 + i * 5, 0); g.fill(); } const t = new THREE.CanvasTexture(cv); return t; }
  const wakeGeo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, 1.8, 0, -1, -1.8, 0, -1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; })();
  const game = () => globalThis.window?.__game;
  let key = null, data = null, loading = false, timer = 0, ox = 0, oz = 0, off = false, t = 0;
  let sail = null, fleet = {}, wakes = null; const ports = new Map(), marinas = new Map(), lakes = new Map(), lines = new Map();
  const O = new THREE.Object3D(); O.rotation.order = 'YXZ';
  /** a point of the file (degrees x 1e5) in this city's flat metres */
  let F = null; const xz = (la, lo) => F.to(la / 1e5, lo / 1e5), ring = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push(xz(f[i], f[i + 1])); return o; };
  const wet = (x, z) => city.isWater(x + ox, z + oz);
  const origin = () => { const W = game()?.metro?.wide; if (!W?.id || !W.on) return null; return { id: W.id, o: W.away ? W.ZONE : CITIES[W.id] }; };

  /* ---------------------------------------------------------- solid things, in local metres: circles, and decks you can walk on */
  const circles = new Map(), ck = (x, z) => Math.floor(x / 40) * 8192 + Math.floor(z / 40), decks = [];
  function solid(owner, x, z, r, top) { const k = ck(x, z); let l = circles.get(k); if (!l) circles.set(k, l = []); const c = { x, z, r, top, owner, k }; l.push(c); owner.circles.push(c); }
  function unsolid(owner) { for (const c of owner.circles) { const l = circles.get(c.k), i = l?.indexOf(c); if (i >= 0) l.splice(i, 1); } owner.circles.length = 0; }
  const deckAt = (x, z) => { for (const d of decks) { const dx = x - d.x, dz = z - d.z, f = dx * d.s + dz * d.c, l = dx * d.c - dz * d.s; if (f >= 0 && f <= d.len && Math.abs(l) <= d.w / 2) return d; } return null; };
  const was = { heightAt: city.heightAt, isWater: city.isWater, surfaceAt: city.surfaceAt, resolveCircle: city.resolveCircle };
  city.heightAt = (x, z) => { const y = was.heightAt(x, z); return y < 0 && decks.length && deckAt(x - ox, z - oz) ? 0 : y; };
  city.isWater = (x, z) => was.isWater(x, z) && !(decks.length && deckAt(x - ox, z - oz));
  city.surfaceAt = (x, z) => (decks.length && deckAt(x - ox, z - oz) ? 'stone' : was.surfaceAt(x, z));
  city.resolveCircle = (x, z, r) => {
    const h = was.resolveCircle(x, z, r); if (!group.visible) return h; const p = game()?.player?.state, high = p && p.y > 3 && Math.hypot(p.x - x, p.z - z) < 30 ? p.y : 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = circles.get(ck(h.x - ox + i * 40, h.z - oz + j * 40)); if (l) for (const c of l) { if (high > c.top) continue; const dx = h.x - ox - c.x, dz = h.z - oz - c.z, d = Math.hypot(dx, dz), need = r + c.r; if (d >= need || d < .001) continue; h.nx = dx / d; h.nz = dz / d; h.x = c.x + ox + h.nx * need; h.z = c.z + oz + h.nz * need; h.hit = true; } }
    // and the boats themselves, berthed or crossing: a stick along the keel
    if (sail && high < 6) for (const b of sail.boats) { if (b.craft) continue; const dx = h.x - ox - b.x, dz = h.z - oz - b.z; if (Math.abs(dx) > b.half + 4 || Math.abs(dz) > b.half + 4) continue; const s = Math.sin(b.h), k = Math.cos(b.h), half = b.half - b.kind.beam / 2, f = Math.max(-half, Math.min(half, dx * s + dz * k)), px = dx - s * f, pz = dz - k * f, d = Math.hypot(px, pz), need = r + b.kind.beam / 2; if (d < need && d > .001) { h.nx = px / d; h.nz = pz / d; h.x += h.nx * (need - d); h.z += h.nz * (need - d); h.hit = true; } }
    return h;
  };

  /* ---------------------------------------------------------- ferries and boats */
  function fleetMesh(kind) { return fleet[kind] ||= (() => { const m = new THREE.InstancedMesh(shape(kind), paint, MOST + 4); m.frustumCulled = false; m.castShadow = !mobile; m.count = 0; group.add(m); return m; })(); }
  /** the stretch of a route that is on open water, and at most 2.6 km from its first quay */
  function stretch(P) {
    const L = { P, S: [0] }; for (let i = 1; i < P.length; i++) L.S.push(L.S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = L.S.at(-1), out = [];
    for (let s = 0; ; s += 12) { const u = Math.min(s, len, 2600), p = at(L, u); out.push([p[0], p[1]]); if (u >= len || u >= 2600) break; } return out;
  }
  /** pull the two ends back until there is water all round the berth */
  function berthed(P, k) { const R = k.len / 2 + 1, afloat = (p, q) => { const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1; for (const f of [-R, -R / 2, 0, R / 2, R]) for (const l of [-k.beam / 2 - 1, 0, k.beam / 2 + 1]) if (!wet(p[0] + dx / L * f - dz / L * l, p[1] + dz / L * f + dx / L * l)) return false; return true; };
    let a = 0, b = P.length - 1; while (a < b && !afloat(P[a], P[a + 1])) a++; while (b > a && !afloat(P[b], P[b - 1])) b--; return b - a > 6 ? P.slice(a, b + 1) : null; }
  function addLine(i, R) {
    if (lines.has(i)) return; const dry = (P) => { let n = 0; for (const p of P) if (!wet(p[0], p[1])) n++; return n / P.length; };
    const names = CITY_BOATS[key], long = R.m > 900, kind = key === 'dubai' && R.m > 900 ? 'dhow' : names[long ? i % names.length : Math.min(1, i % names.length)], K = KINDS[kind];
    let P = stretch(ring(R.p)); if (P.length < 8) return; P = berthed(P, K); if (!P || dry(P) > .06) return;
    const L = { circles: [], boats: [], piers: [] }; const two = R.m > 700 && !mobile;
    for (const side of two ? [1, -1] : [0]) { const Q = side ? P.map((p, n) => { const a = P[Math.max(0, n - 1)], b = P[Math.min(P.length - 1, n + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, o = side * (K.beam / 2 + 5); return [p[0] - dz / l * o, p[1] + dx / l * o]; }) : P; const boat = sail.add(Q, K, { name: kind, route: i }); if (boat) { L.boats.push(boat); boat.s = 0; if (side < 0) { boat.s = boat.way.len; boat.dir = -1; const e = boat.all.at(-1); boat.x = e[0]; boat.z = e[1]; } } }
    if (!L.boats.length) return;
    // a landing stage at each end: from the berth back to the shore
    for (const b of L.boats) for (const [end, sgn] of [[0, -1], [b.way.len, 1]]) {
      const p = at(b.way, end), q = at(b.way, end - sgn * 14), dx = p[0] - q[0], dz = p[1] - q[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; let reach = 0; for (let d = b.half + 1; d < b.half + 40; d += 2) if (!wet(p[0] + ux * d, p[1] + uz * d)) { reach = d; break; }
      const len = reach ? reach - b.half - 1.5 + 2 : 10, x = p[0] + ux * (b.half + 1.5), z = p[1] + uz * (b.half + 1.5);
      L.piers.push({ x, z, s: ux, c: uz, len, w: 5 });
    }
    const g = bag(); for (const d of L.piers) { const ry = Math.atan2(d.s, d.c), mx = d.x + d.s * d.len / 2, mz = d.z + d.c * d.len / 2; g.box('#8d8578', d.w, .35, d.len, mx, -.18, mz, ry); for (let f = .5; f < d.len; f += 4) for (const s of [1, -1]) g.tube('#4a4034', .18, .18, 2.2, d.x + d.s * f + d.c * s * 2.3, -.5, d.z + d.c * f - d.s * s * 2.3, 6);
      for (const s of [1, -1]) g.box('#d9dde0', .08, .08, d.len - 1, mx + d.c * s * 2.4, .95, mz - d.s * s * 2.4, ry); g.box('#2f6f74', 3.4, .15, 4, d.x + d.s * (d.len - 3), 2.7, d.z + d.c * (d.len - 3), ry); for (const s of [1, -1]) g.tube('#55585c', .08, .08, 2.7, d.x + d.s * (d.len - 3) + d.c * s * 1.6, 1.35, d.z + d.c * (d.len - 3) - d.s * s * 1.6, 6); }
    L.mesh = new THREE.Mesh(g.done(), solidMat); L.mesh.receiveShadow = true; group.add(L.mesh); decks.push(...L.piers); lines.set(i, L);
  }
  function dropLine(i) { const L = lines.get(i); for (const b of L.boats) { untake(b); sail.remove(b); } for (const d of L.piers) { const k = decks.indexOf(d); if (k >= 0) decks.splice(k, 1); } group.remove(L.mesh); L.mesh.geometry.dispose(); lines.delete(i); }

  /* ------------------------------------------------ taking one: the boat at the stage next to you becomes a craft you can board */
  function untake(b) { if (b.craft && b.craft !== craft.active) { craft.remove(b.craft); b.craft = null; b.held = false; } }
  function offer() {
    const g = game(); if (!g) return; const p = g.player.state;
    for (const b of sail.boats) {
      if (b.craft) { if (b.craft === craft.active) { b.taken = true; } else if (b.taken) { /* you left it: it stays where you left it until you are gone */ if (Math.hypot(b.craft.state.x - p.x, b.craft.state.z - p.z) > 120) { craft.remove(b.craft); b.craft = null; b.taken = b.held = false; b.t = 20; } } else if (Math.hypot(b.x + ox - p.x, b.z + oz - p.z) > b.half + 26 || g.game.mode !== 'foot') untake(b); }
      else if (!b.claim && g.game.mode === 'foot' && Math.hypot(b.x + ox - p.x, b.z + oz - p.z) < b.half + 20) { b.craft = craft.add('port_' + b.name, b.x + ox, b.z + oz, b.h); b.held = true; }
    }
  }

  /* ---------------------------------------------------------- container quays */
  function quays(P) {
    const out = []; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 70) continue; let nx = -dz / L, nz = dx / L; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (within(P, m[0] + nx * 3, m[1] + nz * 3)) { nx = -nx; nz = -nz; }
      // step out until the water: the map's line is rarely exactly the edge of the quay
      let d = null; for (let k = -25; k <= 45; k += 5) if ([.25, .5, .75].every((u) => wet(a[0] + dx * u + nx * (k + 6), a[1] + dz * u + nz * (k + 6)) && !wet(a[0] + dx * u + nx * (k - 14), a[1] + dz * u + nz * (k - 14)))) { d = k; break; }
      if (d !== null) out.push({ x: a[0] + nx * d, z: a[1] + nz * d, ux: dx / L, uz: dz / L, nx, nz, L }); }
    return out.sort((a, b) => b.L - a.L);
  }
  const COLOURS = ['#a4432f', '#2f5f8a', '#3f7a58', '#c98a2b', '#6b6f75', '#d9d6cc', '#7a4a8a'];
  let boxGeo = null;
  function crane(g, x, z, ux, uz, nx, nz, colour) {      // a quay gantry: four legs astride the rail, a boom out over the ship
    const at2 = (f, o) => [x + ux * f + nx * o, z + uz * f + nz * o], ry = Math.atan2(ux, uz), b = (c, w, h, d, f, y, o) => { const p = at2(f, o); g.box(c, w, h, d, p[0], y, p[1], ry); };
    for (const f of [-9, 9]) for (const o of [-3, -19]) b(colour, 1.4, 34, 1.4, f, 17, o); for (const f of [-9, 9]) b(colour, 1.2, 1.6, 17, f, 22, -11), b(colour, 1.6, 2, 1.2, f, 35, -11); for (const o of [-3, -19]) b(colour, 1, 1.4, 19, 0, 34, o);
    b(colour, 62, 2, 2.2, -2.6, 37, 8); b(colour, 62, 2, 2.2, 2.6, 37, 8); b('#e9eaec', 7, 5, 8, 0, 40.5, -14); b(colour, 1, 14, 1, -2.6, 45, -8); b(colour, 1, 14, 1, 2.6, 45, -8); b('#1d2c3c', 3, 2.4, 2.6, 0, 34.6, 14); b('#55585c', .15, 11, .15, -1, 30, 22); b('#55585c', .15, 11, .15, 1, 30, 22); b('#c7492f', 6.4, 1, 2.8, 0, 24.4, 22);
  }
  // boxes turned along the quay; ry is about y, and the box geometry is long along its x
  function buildPort(i, R) {
    const P = ring(R.p), Q = quays(P).slice(0, mobile ? 2 : 4), M = { circles: [], mesh: [], carriers: [] }; ports.set(i, M); if (!Q.length) return;
    const g = bag(), stacks = [], MAX = mobile ? 500 : 1600, owner = M;
    for (let qi = 0; qi < Q.length; qi++) {
      const q = Q[qi], at2 = (f, o) => [q.x + q.ux * f + q.nx * o, q.z + q.uz * f + q.nz * o], ry = Math.atan2(q.ux, q.uz), len = Math.min(q.L, 520), start = (q.L - len) / 2;
      const bar = (c, w, h, o, y) => { const p = at2(start + len / 2, o); g.box(c, w, h, len, p[0], y, p[1], ry); };
      bar('#8f918c', 34, .5, -16, -.2); bar('#3a3f45', 1.2, 2.2, .6, -1); bar('#d9b02a', .4, .1, -.8, .08); for (const o of [-3, -19]) bar('#55585c', .35, .12, o, .1);
      for (let f = start + 6; f < start + len; f += 12) { const p = at2(f, 1.4); g.tube('#141414', .9, .9, .6, p[0], -.6, p[1], 8, 'x'); }
      const ship = len > 190 && [30, 60, 90].every((o) => wet(...at2(start + len / 2, o)));
      for (let f = start + 40, n = 0; f < start + len - 30 && n < (mobile ? 3 : 5); f += 85, n++) { const p = at2(f, 0); crane(g, p[0], p[1], q.ux, q.uz, q.nx, q.nz, ['#c9442f', '#2f6fb0', '#d8a21c'][(i + qi) % 3]); for (const df of [-9, 9]) for (const o of [-3, -19]) { const s = at2(f + df, o); solid(owner, s[0], s[1], 1.2, 36); } }
      if (ship) { const p = at2(start + len / 2, 14.5), s = Math.min(1, (len - 20) / 150); const m = new THREE.Mesh(shape('cargo'), paint); m.position.set(p[0], -.6, p[1]); m.rotation.y = ry; m.scale.setScalar(s); group.add(m); M.mesh.push(m); m.userData.shared = true; for (let f = -66 * s; f <= 66 * s; f += 10) { const c = at2(start + len / 2 + f, 14.5); solid(owner, c[0], c[1], 12 * s, 14 * s); } }
      // the yard behind: stacks in long blocks with lanes between them
      for (let o = -40; o > -150; o -= 9) for (let f = start + 8; f < start + len - 14; f += 13) { if (Math.floor((f - start) / 13) % 7 === 6 || stacks.length >= MAX * (qi + 1) / Q.length) continue; const p = at2(f + 6, o); if (!within(P, p[0], p[1]) && !within(P, p[0] + q.nx * 20, p[1] + q.nz * 20)) continue; if (wet(...p) || wet(...at2(f, o)) || wet(...at2(f + 12, o))) continue;
        const h = 1 + Math.floor(Math.abs(Math.sin(f * 12.9898 + o * 78.233) * 43758.5453) % 1 * (mobile ? 3 : 4)); for (let k = 0; k < h; k++) stacks.push([p[0], 1.3 + k * 2.6, p[1], ry, COLOURS[Math.abs(Math.floor(f / 13) + k * 3 + Math.floor(o / 9)) % 7]]); for (const d of [-3.5, 3.5]) { const c = at2(f + 6 + d, o); solid(owner, c[0], c[1], 2, h * 2.6); } }
      M.carriers.push({ q, start: start + 10, len: len - 20, f: qi * 37, dir: 1 });
    }
    // tugs lie off the first quay, and ships wait further out
    const q = Q[0], far = (f, o) => [q.x + q.ux * f + q.nx * o, q.z + q.uz * f + q.nz * o];
    const moor = (kind, x, z, h, s = 1) => { const k = KINDS[kind]; if (![-k.len / 2 * s, 0, k.len / 2 * s].every((d) => wet(x + Math.sin(h) * d, z + Math.cos(h) * d))) return; const m = new THREE.Mesh(shape(kind), paint); m.position.set(x, -.6, z); m.rotation.y = h; m.scale.setScalar(s); m.userData.shared = true; group.add(m); M.mesh.push(m); const n = Math.ceil(k.len * s / k.beam); for (let j = 0; j < n; j++) { const d = (j / (n - 1 || 1) - .5) * (k.len - k.beam) * s; solid(owner, x + Math.sin(h) * d, z + Math.cos(h) * d, k.beam / 2 * s, 8); } };
    for (const [f, o] of [[15, 12], [q.L - 20, 12]]) moor('tug', ...far(f, o), Math.atan2(q.ux, q.uz));
    for (let n = 0, j = 0; n < (mobile ? 1 : 2) && j < 12; j++) { const p = far(q.L * ((j * .37) % 1), 260 + j * 45); if ([-90, 0, 90].every((d) => wet(p[0] + q.ux * d, p[1] + q.uz * d) && wet(p[0] + q.nx * d, p[1] + q.nz * d))) { moor('cargo', ...p, Math.atan2(q.ux, q.uz) + .25); n++; } }
    const built = g.done(); if (built) { const m = new THREE.Mesh(built, solidMat); m.castShadow = !mobile; m.receiveShadow = true; group.add(m); M.mesh.push(m); }
    if (stacks.length) { boxGeo ||= (() => { const b = bag(); b.box('#ffffff', 2.45, 2.55, 12.1); for (let z = -5.2; z <= 5.3; z += 1.3) b.box('#b9b9b9', 2.52, 2.4, .16, 0, 0, z); return b.done(); })(); const m = new THREE.InstancedMesh(boxGeo, solidMat, stacks.length), C = new THREE.Color(); stacks.forEach(([x, y, z, ry, c], k) => { O.position.set(x, y, z); O.rotation.set(0, ry, 0); O.scale.set(1, 1, 1); O.updateMatrix(); m.setMatrixAt(k, O.matrix); m.setColorAt(k, C.set(c)); }); m.computeBoundingSphere(); m.castShadow = !mobile; group.add(m); M.mesh.push(m); M.stacks = stacks.length;
      const carr = bag(); for (const s of [1, -1]) for (const z of [-2.6, 2.6]) { carr.box('#d8a21c', .5, 6.4, .5, s * 1.8, 3.5, z); carr.tube('#141414', .7, .7, .5, s * 1.8, .7, z, 10, 'x'); } carr.box('#d8a21c', 4.2, .7, 6, 0, 6.8, 0); carr.box('#1d2c3c', 1.6, 1.4, 1.4, 1.2, 7.8, 2.4); carr.box('#2f5f8a', 2.45, 2.55, 6, 0, 3.6, 0); M.cm = new THREE.InstancedMesh(carr.done(), solidMat, Q.length); M.cm.frustumCulled = false; group.add(M.cm); M.mesh.push(M.cm); }
  }
  function dropGroup(map, i) { const M = map.get(i); unsolid(M); for (const m of M.mesh) { group.remove(m); if (!m.userData.shared) { if (m.isInstancedMesh) { m.dispose(); if (m.geometry !== boxGeo && !m.userData.keep) m.geometry.dispose(); } else m.geometry.dispose(); } } map.delete(i); }

  /* ---------------------------------------------------------- marinas and lakes */
  function buildMarina(i, R, map = marinas, kind = 'yacht') {
    const P = ring(R.p), M = { circles: [], mesh: [] }; map.set(i, M); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const K = KINDS[kind], spots = [], MAX = mobile ? 18 : 55, dx = K.len + 5, dz = K.beam + 2.5;
    // a lake of rowing boats is left mostly open; a marina is full
    const every = kind === 'row' ? 5 : 1; let n = 0;
    for (let x = x0 + dx / 2; x < x1 && spots.length < MAX; x += dx * every) for (let z = z0 + dz / 2; z < z1 && spots.length < MAX; z += dz * (every > 1 ? 3 : 1)) { n++; if (!within(P, x, z) || [-1, 0, 1].some((s) => !wet(x + s * K.len / 2, z)) || !wet(x, z + K.beam) || !wet(x, z - K.beam)) continue; spots.push([x, z, Math.PI / 2 + (n % 2) * Math.PI + (kind === 'row' ? n : 0)]); }
    if (!spots.length) return;
    const m = new THREE.InstancedMesh(shape(kind), paint, spots.length); m.userData.keep = true; spots.forEach(([x, z, h], k) => { O.position.set(x, -.6, z); O.rotation.set(0, h, 0); O.scale.setScalar(.85 + (k % 5) * .08); O.updateMatrix(); m.setMatrixAt(k, O.matrix); solid(M, x, z, K.beam / 2, 2); }); m.computeBoundingSphere(); group.add(m); M.mesh.push(m); M.n = spots.length;
    // finger pontoons
    const g = bag(); for (const [x, z] of spots) g.box('#9b927f', K.len + 2, .2, .8, x, -.45, z + dz / 2); if (kind !== 'row') { const geo = g.done(), pm = new THREE.Mesh(geo, solidMat); group.add(pm); M.mesh.push(pm); }
  }

  /* ---------------------------------------------------------- what is near */
  /** is the ground of this spot there yet: the built middle, or a square of the map that has arrived */
  function loaded(x, z) { const W = game().metro.wide, c = CITIES[W.id]; if (city.districtAt && Math.abs(x) < F.X && Math.abs(z) < F.Z) return !!c; for (const T of W.tiles.values()) if (T.land && x >= T.b[0] && x < T.b[2] && z >= T.b[1] && z < T.b[3]) return true; return false; }
  /** nearest distance from a spot to anything of a flat list of [lat, lon] */
  const gap = (f, x, z) => { let d = 1e9; for (let i = 0; i < f.length; i += 2) { const p = xz(f[i], f[i + 1]); d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); } return d; };
  function scan(x, z) {
    // routes
    const want = []; data.routes.forEach((R, i) => { const d = gap(R.p, x, z); if (lines.has(i)) { if (d > REACH + 600) dropLine(i); } else if (d < REACH) want.push([d, i, R]); });
    want.sort((a, b) => a[0] - b[0]); for (const [, i, R] of want) { if (sail.boats.length >= MOST) break; const p = xz(R.p[0], R.p[1]); if (loaded(...p)) { addLine(i, R); break; } }
    // quays, marinas, lakes: one a turn, so that building never piles up
    const one = (list, map, reach, most, build) => { let best = -1, bd = reach; list.forEach((R, i) => { const d = gap(R.p, x, z); if (map.has(i)) { if (d > reach + 500) dropGroup(map, i); } else if (d < bd && loaded(...xz(R.p[0], R.p[1]))) { bd = d; best = i; } }); if (best >= 0 && map.size < most) { build(best, list[best]); return true; } return false; };
    if (one(data.ports, ports, REACH * .8, mobile ? 2 : 4, buildPort)) return;
    if (one(data.marinas, marinas, REACH * .5, mobile ? 2 : 4, (i, R) => buildMarina(i, R))) return;
    one(data.lakes, lakes, REACH, 2, (i, R) => buildMarina(i, R, lakes, 'row'));
  }
  function clear() { for (const i of [...lines.keys()]) dropLine(i); for (const m of [ports, marinas, lakes]) for (const i of [...m.keys()]) dropGroup(m, i); for (const k in fleet) { group.remove(fleet[k]); fleet[k].dispose(); } fleet = {}; if (wakes) { group.remove(wakes); wakes.dispose(); wakes = null; } sail = null; data = null; key = null; group.visible = false; }

  function draw(dt) {
    t += dt; for (const k in fleet) fleet[k].count = 0; wakes.count = 0;
    for (const b of sail.boats) {
      if (b.craft && (b.taken || b.craft === craft.active)) continue;
      const bob = Math.sin(t * 1.3 + b.id) * .05, y = -.6 + bob;
      if (!b.craft) { const m = fleetMesh(b.name); O.position.set(b.x, y, b.z); O.rotation.set(Math.sin(t * .9 + b.id) * .006, b.h + (b.dir < 0 && b.name === 'star' && !b.claim ? 0 : 0), Math.sin(t * 1.1 + b.id) * .012); O.scale.set(1, 1, 1); O.updateMatrix(); if (m.count < m.instanceMatrix.count) m.setMatrixAt(m.count++, O.matrix); }
      if (b.v > 1 && wakes.count < wakes.instanceMatrix.count) { const s = Math.sin(b.h), c = Math.cos(b.h); O.position.set(b.x - s * b.half * .95, -.52, b.z - c * b.half * .95); O.rotation.set(0, b.h, 0); O.scale.set(b.kind.beam * .75, 1, b.half + b.v * 6); O.updateMatrix(); wakes.setMatrixAt(wakes.count++, O.matrix); if (Math.random() < dt * b.v * 2.5) craft.puff(b.x + ox + s * b.half, -.5, b.z + oz + c * b.half, 1, 1.6); }
      // berthed or crossing, it is solid
    }
    for (const k in fleet) fleet[k].instanceMatrix.needsUpdate = true; wakes.instanceMatrix.needsUpdate = true;
    for (const M of ports.values()) if (M.cm) { M.carriers.forEach((c, i) => { c.f += dt * 4 * c.dir; if (c.f > c.len) c.dir = -1; if (c.f < 0) c.dir = 1; const q = c.q; O.position.set(q.x + q.ux * (c.start + c.f) - q.nx * 27, 0, q.z + q.uz * (c.start + c.f) - q.nz * 27); O.rotation.set(0, Math.atan2(q.ux, q.uz) + (c.dir < 0 ? Math.PI : 0), 0); O.scale.set(1, 1, 1); O.updateMatrix(); M.cm.setMatrixAt(i, O.matrix); }); M.cm.instanceMatrix.needsUpdate = true; }
  }
  /** boats keep off you and off what you sail */
  function obstacles() {
    const g = game(), o = sail.obstacles; o.length = 0;
    for (const q of craft.list) if (q.S.kind === 'boat' && !q.gone && !sail.boats.some((b) => b.craft === q && !b.taken)) { const x = q.state.x - ox, z = q.state.z - oz; if (Math.abs(x) < 60000) o.push({ x, z, r: q.S.L * .45 }); }
    if (g && g.game.mode === 'foot' && was.isWater(g.player.state.x, g.player.state.z)) o.push({ x: g.player.state.x - ox, z: g.player.state.z - oz, r: 1 });
  }

  const api = {
    get sail() { return sail; }, get key() { return key; }, set off(v) { off = v; if (v) clear(); }, stats: () => ({ city: key, boats: sail?.boats.length || 0, lines: lines.size, ports: [...ports.values()].filter((p) => p.mesh.length).length, marinas: [...marinas.values()].reduce((s, m) => s + (m.n || 0), 0), lakes: lakes.size, stacks: [...ports.values()].reduce((s, m) => s + (m.stacks || 0), 0), circles: [...circles.values()].reduce((s, l) => s + l.length, 0) }),
    /** where things are, for tests and pictures: world coordinates */
    where() { return { ports: [...ports].map(([i, M]) => M.carriers[0] && { i, x: M.carriers[0].q.x + ox, z: M.carriers[0].q.z + oz, nx: M.carriers[0].q.nx, nz: M.carriers[0].q.nz, ux: M.carriers[0].q.ux, uz: M.carriers[0].q.uz }).filter(Boolean), boats: (sail?.boats || []).map((b) => ({ x: b.x + ox, z: b.z + oz, h: b.h, name: b.name, v: b.v, len: b.kind.len })) }; },
    update(dt, cam) {
      if (off) return;
      const here = origin();
      if (data) {
        if (!here || cityKey(here.id) !== key) { clear(); return; }
        const dx = here.o.x - ox, dz = here.o.z - oz; if (dx || dz) { ox = here.o.x; oz = here.o.z; group.position.set(ox, 0, oz); for (const b of sail.boats) if (b.craft && b.craft !== craft.active) { b.craft.state.x += dx; b.craft.state.z += dz; b.craft.home.x += dx; b.craft.home.z += dz; } }
        obstacles(); sail.update(dt); draw(dt);
      }
      if ((timer -= dt) > 0) return; timer = .5;
      if (!here) return;
      if (!data) { if (loading) return; loading = true; const k = cityKey(here.id); fetchCity(k).then((d) => { loading = false; const now = origin(); if (!d || !now || cityKey(now.id) !== k || data) return; key = k; data = d; F = frame(now.id); ox = now.o.x; oz = now.o.z; group.position.set(ox, 0, oz); group.visible = true; sail = createSail(); wakes = new THREE.InstancedMesh(wakeGeo, wakeMat, 24); wakes.frustumCulled = false; wakes.count = 0; group.add(wakes); }); return; }
      // the world you walk and drive on (life.solid) took its own copy of these when it was made: give it the ones that know the landing stages
      const w = game()?.world; if (w && w.heightAt !== city.heightAt) { w.heightAt = city.heightAt; w.isWater = city.isWater; w.surfaceAt = city.surfaceAt; }
      scan(cam.x - ox, cam.z - oz); offer();
    },
  };
  return api;
}
