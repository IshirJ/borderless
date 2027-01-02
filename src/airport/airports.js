// AIRPORTS - the airports of the ten cities come to life when you come near one (data: assets/airports, made by tools/build-airports.mjs from the open map).
// Far from every airport this costs one distance test twice a second. Only one airport stands at a time.
import * as THREE from 'three';
import { AIRPORTS } from './index.js';
import { within } from './plan.js';
import { createTraffic } from './traffic.js';
import { buildScenery, materials } from './build.js';
import { createHall } from './hall.js';
import { airliner, lightPlane, VEHICLES, LIVERIES, bag } from './shapes.js';
import { CITIES, WIDE } from '../cities.js';
import { frame } from '../wide.js';

/** the player's own airliner, for craft.js */
export const AIRCRAFT = { airliner: { kind: 'plane', name: 'Meridian airliner', v: 68, top: 150, push: 4.8, roll: .7, pitch: .42, span: 17, nose: 19, eye: [.55, 4.9, 17.2], cam: [56, 13], jet: true, heavy: true, look: 5, reach: 18 } };
export const airlinerModel = (mats) => () => { const body = new THREE.Group(), m = new THREE.Mesh(airliner(LIVERIES[0]), mats.paint); m.castShadow = true; body.add(m); return { body, burn: [] }; };

const DATA = new Map(), fetchAirport = (id) => DATA.get(id) || DATA.set(id, fetch(new URL(`../../assets/airports/${id}.json`, import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => { DATA.delete(id); return null; })).get(id);
/** the plan is drawn up beside the game (planworker.js): at the great airports it takes a good part of a second */
let W = null, asked = 0; const waiting = new Map();
function drawUp(data, id) {
  if (!W) { W = new Worker(new URL('./planworker.js', import.meta.url), { type: 'module' }); W.onmessage = ({ data: { n, pl } }) => { waiting.get(n)?.(pl); waiting.delete(n); }; W.onerror = () => { for (const f of waiting.values()) f(null); waiting.clear(); W = null; }; }
  return new Promise((ok) => { waiting.set(++asked, ok); W.postMessage({ n: asked, data, id }); });
}
const inCity = (a, city) => WIDE[a.city] === WIDE[city];

/** for the wide city (wide.js): what stands on airports of this city within a square, in that city's flat metres. rings: halls and hangars this module builds
 *  itself, so the map puts no plain house there; strips: [ax, az, bx, bz, half width], runways, where no house may touch; fields: [x, z, reach], where the map's runways must not be streets for the traffic */
export async function keepOut(city, [x0, z0, x1, z1]) {
  const F = frame(city), rings = [], fields = [], strips = [];
  for (const a of AIRPORTS) { if (!inCity(a, city)) continue; const [x, z] = F.to(a.lat, a.lon); if (x + a.r < x0 || x - a.r > x1 || z + a.r < z0 || z - a.r > z1) continue; const d = await fetchAirport(a.id); if (!d) continue; fields.push([x, z, a.r]); for (const t of [...d.terminals, ...d.hangars]) rings.push(t.p.map((v, i) => v + (i & 1 ? z : x)));
    // runways, a little wider and longer than they are: the building data finds houses in the paint on them
    for (const r of d.runways) { const n = r.p.length, [ax, az, bx, bz] = [r.p[0], r.p[1], r.p[n - 2], r.p[n - 1]], L = Math.hypot(bx - ax, bz - az) || 1, u = (bx - ax) / L * 90, v = (bz - az) / L * 90; strips.push([x + ax - u, z + az - v, x + bx + u, z + bz + v, Math.max(18, Math.min(60, r.w || 45)) / 2 + 22]); } }
  return { rings, fields, strips };
}

export function createAirports({ scene, city, craft, mobile }) {
  const REACH = mobile ? 1500 : 3000, M = materials(), rest = () => new Promise((ok) => setTimeout(ok, 0));
  let site = null, loading = false, timer = 0, off = false;
  const planeMats = { paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .15 }) };
  const game = () => globalThis.window?.__game;
  /* the inside of the great hall: made when you are close, let go when you have walked or flown away */
  const NEAR = mobile ? 90 : 140; let living = false;
  function hallFor(S, cam) {
    if (!S.spot) return;
    const p = game()?.player?.state, [u, v] = [S.spot.x + S.spot.nx * S.spot.D / 2, S.spot.z + S.spot.nz * S.spot.D / 2], d = Math.hypot(cam.x - S.x - u, cam.z - S.z - v) + Math.max(0, cam.y - 40);
    if (!S.hall) { if (d > NEAR || living) return; living = true;
      createHall({ S, spot: S.spot, top: S.top, id: S.a.id, M, mobile, night: M.night, rest }).then((H) => { if (site !== S || S.x !== H.sx || S.z !== H.sz) return H.dispose(); S.hall = H; S.group.add(H.group); scene.add(H.people); S.hallGrid = grid(H.walls); }).catch((e) => console.warn('hall', e.message)).finally(() => { living = false; }); }
    else if (d > NEAR + 70) { S.hall.dispose(); S.hall = null; S.hallGrid = null; }
  }
  const where = (a) => { const W = game()?.metro?.wide; if (!W?.id || !W.on || !inCity(a, W.id)) return null; const o = W.away ? W.ZONE : CITIES[W.id], [x, z] = frame(W.id).to(a.lat, a.lon); return [o.x + x, o.z + z]; };

  /* ---------------------------------------------------------- solid things: walls, roofs, planes */
  const CELL = 24, key = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);
  function grid(walls) { const g = new Map(); for (const w of walls) for (let i = Math.floor(Math.min(w[0], w[2]) / CELL - .1); i <= Math.floor(Math.max(w[0], w[2]) / CELL + .1); i++) for (let j = Math.floor(Math.min(w[1], w[3]) / CELL - .1); j <= Math.floor(Math.max(w[1], w[3]) / CELL + .1); j++) { const k = i * 8192 + j; let l = g.get(k); if (!l) g.set(k, l = []); l.push(w); } return g; }
  function shove(h, x0, z0, r, ax, az, bx, bz, thick) { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((h.x - ax) * dx + (h.z - az) * dz) / L)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(h.x - px, h.z - pz), need = r + thick; if (d >= need || d < 1e-4) return; h.nx = (h.x - px) / d; h.nz = (h.z - pz) / d; h.x = px + h.nx * need; h.z = pz + h.nz * need; h.hit = true; }
  const was = { resolveCircle: city.resolveCircle, roofAt: city.roofAt };
  city.resolveCircle = (x, z, r) => {
    const h = was.resolveCircle(x, z, r); if (!site) return h; const lx = h.x - site.x, lz = h.z - site.z; if (Math.abs(lx) > site.R || Math.abs(lz) > site.R) return h;
    const p = game()?.player?.state, high = p && p.y > 3 && Math.hypot(p.x - x, p.z - z) < 30 ? p.y : 0;
    const q = { x: lx, z: lz, hit: h.hit, nx: h.nx, nz: h.nz };
    for (const G of [site.grid, site.hallGrid]) { const l = G?.get(key(lx, lz)); if (l) for (let pass = 0; pass < 2; pass++) for (const w of l) if (high < w[4]) shove(q, x, z, r, w[0], w[1], w[2], w[3], .2); }
    if (high < 6) for (const c of site.bodies) { if (Math.abs(c.x - q.x) > 45 || Math.abs(c.z - q.z) > 45) continue; const s = Math.sin(c.h), k = Math.cos(c.h), n = site.pl.size.len * .44; shove(q, x, z, r, c.x - s * n, c.z - k * n, c.x + s * n, c.z + k * n, site.pl.kind === 'jet' ? 2 : .8); }
    h.x = q.x + site.x; h.z = q.z + site.z; h.hit = q.hit; h.nx = q.nx; h.nz = q.nz; return h;
  };
  /** under the great hall's roof: the street animals stay out (wildlife.js) */
  city.indoors = (x, z) => !!site && site.blocks.some((b) => b.hall && within(b.P, x - site.x, z - site.z));
  city.roofAt = (x, z) => {
    const y = was.roofAt(x, z); if (!site) return y; const lx = x - site.x, lz = z - site.z; if (Math.abs(lx) > site.R || Math.abs(lz) > site.R) return y; let top = y;
    for (const b of site.blocks) { if (b.top <= top || lx < b.x0 || lx > b.x1 || lz < b.z0 || lz > b.z1 || !within(b.P, lx, lz)) continue; if (b.hall) { const g = game(); if (g && g.game.mode !== 'craft' && g.player.state.y < 5) continue; } top = b.top; }
    return top;
  };

  /* ---------------------------------------------------------- standing one up */
  async function load(a) {
    loading = true;
    try {
      const data = await fetchAirport(a.id); if (!data) return; await rest();
      const t0 = performance.now(), pl = await drawUp(data, a.id); if (!pl) return; await rest();
      const traffic = createTraffic(pl); await rest();
      // a few minutes of its day are played before you see it, so that it is already busy
      for (let i = 0; i < 12; i++) { traffic.update(5); traffic.events.length = 0; await rest(); }
      const built = await buildScenery(pl, M, { mobile, rest }), group = built.group, Z = pl.size;
      /* planes: one shape a livery, all of a livery in one go */
      const geo = pl.kind === 'jet' ? airliner : lightPlane, liv = LIVERIES.map((L) => { const g = geo(L), m = new THREE.InstancedMesh(g, planeMats.paint, 40); m.frustumCulled = false; m.castShadow = !mobile; m.count = 0; group.add(m); return m; });
      // the ones that only stand there; one stand is kept for yours
      const spare = pl.statics.slice(), mine = spare.length ? spare.shift() : null, parked = spare.filter((_, i) => (i * 7 + a.id.length) % 10 < 7).slice(0, mobile ? 10 : 22).map((s, i) => ({ x: s.x - Math.sin(s.h) * Z.len / 2, z: s.z - Math.cos(s.h) * Z.len / 2, h: s.h, y: 0, pitch: 0, livery: (i * 3 + 1) % 5 }));
      /* service vehicles */
      const veh = {}; for (const k in VEHICLES) { const m = new THREE.InstancedMesh(VEHICLES[k](), M.solid, 16); m.frustumCulled = false; m.count = 0; group.add(m); veh[k] = m; }
      /* jet bridges */
      const bridges = [], fixed = bag();
      if (pl.kind === 'jet') for (const s of pl.stands.concat(pl.statics)) {
        const k = Math.cos(s.h), n = Math.sin(s.h), at = (f, l) => [s.x + n * f + k * l, s.z + k * f - n * l], D = at(-6.5, 2.3), P = at(-2.5, 12); let bd = 60, W = null;
        for (const t of pl.terminals) for (let i = 0, j = t.P.length - 1; i < t.P.length; j = i++) { const A = t.P[j], B = t.P[i], dx = B[0] - A[0], dz = B[1] - A[1], u = Math.max(0, Math.min(1, ((P[0] - A[0]) * dx + (P[1] - A[1]) * dz) / (dx * dx + dz * dz || 1))), q = [A[0] + dx * u, A[1] + dz * u], d = Math.hypot(P[0] - q[0], P[1] - q[1]); if (d < bd) { bd = d; W = q; } }
        if (!W) continue; const L = Math.hypot(P[0] - W[0], P[1] - W[1]); if (L > .5) { const ry = Math.atan2(P[0] - W[0], P[1] - W[1]); fixed.box('#d3d8dd', 3, 2.6, L, (W[0] + P[0]) / 2, 4.9, (W[1] + P[1]) / 2, ry); fixed.box('#2b4760', 3.04, .8, L - .6, (W[0] + P[0]) / 2, 5.2, (W[1] + P[1]) / 2, ry); }
        fixed.tube('#aeb4ba', 1.9, 1.9, 2.8, P[0], 4.9, P[1], 12); fixed.tube('#6f767e', .5, .5, 3.6, P[0], 1.8, P[1], 8); bridges.push({ s, P, D, k: 0 });
      }
      const fg = fixed.done(); if (fg) { const m = new THREE.Mesh(fg, M.solid); m.receiveShadow = true; group.add(m); }
      let arm = null; if (bridges.length) { const b = bag(); b.box('#c3c9cf', 2.7, 2.4, 1, 0, 0, .5); b.box('#2b4760', 2.74, .7, .9, 0, .25, .5); arm = new THREE.InstancedMesh(b.done(), M.solid, bridges.length); arm.frustumCulled = false; group.add(arm); }
      /* solid */
      const blocks = built.blocks.map((b) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of b.P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { ...b, x0, z0, x1, z1 }; });
      const here = where(a); if (!here) { dispose({ group }); return; }
      group.position.set(here[0], 0, here[1]);
      const g = game(); if (g?.renderer?.compileAsync) await g.renderer.compileAsync(group, g.camera, scene).catch(() => {});
      scene.add(group);
      const S = { a, pl, traffic, group, x: here[0], z: here[1], R: a.r + 400, grid: grid(built.walls), blocks, bodies: [], liv, veh, bridges, arm, parked, own: [], doors: built.doors, spot: built.spot, top: built.main?.top, hall: null, hallGrid: null, ms: Math.round(performance.now() - t0), t: 0 };
      // what you can take: the airliner at its stand, a propeller plane and a helicopter beside the field
      if (mine) S.own.push({ type: pl.kind === 'jet' ? 'airliner' : 'prop', x: mine.x - Math.sin(mine.h) * Z.len / 2, z: mine.z - Math.cos(mine.h) * Z.len / 2, h: mine.h });
      const s2 = spare.find((s, i) => (i * 7 + a.id.length) % 10 >= 7) || null; if (s2) S.own.push({ type: 'prop', x: s2.x - Math.sin(s2.h) * 5, z: s2.z - Math.cos(s2.h) * 5, h: s2.h });
      { const t = pl.tower; S.own.push({ type: 'heli', x: t[0] + 14, z: t[1] + 14, h: 0 }); }
      for (const o of S.own) o.c = craft.add(o.type, o.x + S.x, o.z + S.z, o.h);
      site = S; frameOf(S, 0);
    } finally { loading = false; }
  }
  function dispose(S) { S.hall?.dispose(); S.hall = null; scene.remove(S.group); S.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); if (o.userData.own) { o.material.map?.dispose(); o.material.dispose(); } }); }
  function drop() { if (!site) return; for (const o of site.own) craft.remove(o.c); dispose(site); site = null; }

  /* ---------------------------------------------------------- once a frame */
  const O = new THREE.Object3D(); O.rotation.order = 'YXZ';
  const put = (m, x, y, z, h, pitch = 0, sz = 1) => { if (m.count >= m.instanceMatrix.count) return; O.position.set(x, y, z); O.rotation.set(-pitch, h, 0); O.scale.set(1, 1, sz); O.updateMatrix(); m.setMatrixAt(m.count++, O.matrix); };
  const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  /** vehicles beside a plane: where each waits and where it works, in metres forward and left of the plane's middle */
  function vehicles(S, c) {
    const Z = S.pl.size, V = S.veh, jet = S.pl.kind === 'jet', s = Math.sin(c.h), k = Math.cos(c.h), at = (f, l) => [c.x + s * f + k * l, c.z + k * f - s * l];
    const go = (m, from, to, q, h1) => { const a = at(...from), b = at(...to), e = ease(q), moving = e > 0 && e < 1; put(m, lerp(a[0], b[0], e), 0, lerp(a[1], b[1], e), moving ? Math.atan2(b[0] - a[0], b[1] - a[1]) : c.h + h1); };
    if (c.state === 'parked') {
      const since = c.served * 25, k1 = Math.min(since / 6, c.t < 7 ? (c.t - 1) / 6 : 1); if (k1 < 0) { if (jet) put(V.tug, ...[at(Z.len / 2 + 4, 0)].flatMap(([x, z]) => [x, 0, z]), c.h + Math.PI); return; }
      if (jet) { put(V.tug, ...[at(Z.len / 2 + 4, 0)].flatMap(([x, z]) => [x, 0, z]), c.h + Math.PI); go(V.fuel, [Z.len / 2 + 8, -21], [-3, -12.5], k1, 0); go(V.baggage, [Z.len / 2 + 10, -15], [7, -6.5], k1, Math.PI); go(V.catering, [Z.len / 2 + 6, -25], [-10, -6], k1, Math.PI / 2); }
      else go(V.fuel, [10, -12], [1, -8], k1, Math.PI / 2);
      if (jet && since < 20) go(V.bus, [Z.len / 2 + 14, 22], [Z.len / 2 - 2, 13], since / 5, Math.PI);
    } else if (jet && c.state === 'push') put(V.tug, ...[at(Z.len / 2 + 4, 0)].flatMap(([x, z]) => [x, 0, z]), c.h + Math.PI);
    else if (jet && c.state === 'taxiout' && c.t > 0) { const q = 1 - c.t / 3; go(V.tug, [Z.len / 2 + 4, 0], [Z.len / 2 + 4, -22], q, Math.PI); }
  }
  function frameOf(S, dt) {
    S.traffic.update(dt);
    for (const m of S.liv) m.count = 0; for (const k in S.veh) S.veh[k].count = 0;
    S.bodies.length = 0;
    for (const c of S.traffic.planes) { if (c.state === 'away') continue; put(S.liv[c.livery], c.x, c.y, c.z, c.h, c.pitch); if (c.y < 4) S.bodies.push(c); vehicles(S, c); }
    for (const c of S.parked) { put(S.liv[c.livery], c.x, c.y, c.z, c.h); S.bodies.push(c); }
    for (const m of S.liv) m.instanceMatrix.needsUpdate = true; for (const k in S.veh) S.veh[k].instanceMatrix.needsUpdate = true;
    if (S.arm) { S.arm.count = 0; for (const b of S.bridges) { const c = b.s.plane; const want = (c && c.state === 'parked' && c.t > 5 && c.served > .06) || S.parked.length && S.pl.statics.includes(b.s) && S.parked.some((p) => Math.hypot(p.x - b.s.x, p.z - b.s.z) < S.pl.size.len) ? 1 : 0; b.k = dt ? b.k + Math.max(-dt / 4, Math.min(dt / 4, want - b.k)) : want;
        const dx = b.D[0] - b.P[0], dz = b.D[1] - b.P[1], L = Math.hypot(dx, dz); put(S.arm, b.P[0], 4.8, b.P[1], Math.atan2(dx, dz), 0, 2.2 + (L - 2.2) * ease(b.k)); } S.arm.instanceMatrix.needsUpdate = true; }
  }
  /** you and whatever you left lying about: planes wait */
  function obstacles(S) {
    const g = game(), o = S.traffic.obstacles; o.length = 0; if (!g) return;
    const add = (x, y, z, r) => { const lx = x - S.x, lz = z - S.z; if (Math.abs(lx) < S.R + 2000 && Math.abs(lz) < S.R + 2000) o.push({ x: lx, y, z: lz, r }); };
    const m = g.game.mode === 'car' ? g.car.state : g.game.mode === 'craft' ? craft.active?.state : g.player.state; if (m) add(m.x, m.y || 0, m.z, g.game.mode === 'foot' ? .5 : 3);
    for (const q of craft.list) { if (q === craft.active || q.gone > 0) continue; const h = S.own.find((p) => p.c === q); if (h && Math.hypot(q.state.x - S.x - h.x, q.state.z - S.z - h.z) < 6) continue; add(q.state.x, q.state.y, q.state.z, 4); }
  }
  /** the gulf and ZONE show the same city: when you are carried over, the airport goes along */
  function follow(S) {
    const here = where(S.a); if (!here) return false; const dx = here[0] - S.x, dz = here[1] - S.z; if (!dx && !dz) return true;
    S.x = here[0]; S.z = here[1]; S.group.position.set(S.x, 0, S.z);
    // the people stand in the world's own metres: they are made anew where the hall now lies
    S.hall?.dispose(); S.hall = null; S.hallGrid = null;
    for (const { c } of S.own) { c.home.x += dx; c.home.z += dz; if (c !== craft.active) { c.state.x += dx; c.state.z += dz; c.object3D.position.x += dx; c.object3D.position.z += dz; } }
    return true;
  }
  const api = {
    get site() { return site; }, get busy() { return loading; }, set off(v) { off = v; if (v) drop(); },
    /** the airport nearest a spot in the world, if its city is the one around you: [{...entry, x, z, d}] */
    near(x, z) { return AIRPORTS.map((a) => { const h = where(a); return h && { ...a, x: h[0], z: h[1], d: Math.hypot(h[0] - x, h[1] - z) }; }).filter(Boolean).sort((p, q) => p.d - q.d); },
    update(dt, cam) {
      if (off) return;
      if (site) { if (!follow(site)) drop(); else { obstacles(site); frameOf(site, dt); M.lights.uniforms.uK.value = game()?.weather?.state.night || 0; M.lights.uniforms.uH.value = (game()?.camera.userData.lines || 700); M.night.value = M.lights.uniforms.uK.value;
        if (site.hall) site.hall.update(dt, game().camera, game().player.state); hallFor(site, cam); } }
      if ((timer -= dt) > 0) return; timer = .5;
      if (site && Math.hypot(site.x - cam.x, site.z - cam.z) > site.a.r + REACH + 700) drop();
      if (loading) return;
      let best = null, bd = REACH; for (const a of AIRPORTS) { const h = where(a); if (!h) continue; const d = Math.hypot(h[0] - cam.x, h[1] - cam.z) - a.r; if (d < bd) { bd = d; best = a; } }
      if (best && best.id !== site?.a.id && (!site || bd < Math.hypot(site.x - cam.x, site.z - cam.z) - site.a.r - 300)) { drop(); load(best); }
    },
  };
  return api;
}
