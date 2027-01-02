// Street life: traffic on the whole road graph, parked cars, cars sent on errands, pedestrians.
// Every car of one type and detail level is one instanced mesh; each frame only those in view are packed into them.
import * as THREE from 'three';
import { FLEET, KIN, streetLevels, streetMaterial, streetGeometry, streetSteps, plateNow } from './fleet.js';
import { isBike } from './bikes.js';
import { createMetroLife } from './metrolife.js';
import { createCloseup, plateFor } from './closecars.js';

const PAINT = ['#e8c21c', '#1b1f24', '#c4301a', '#1a6f8a', '#e9e7e2', '#24405e', '#e0701a', '#2f6a4a', '#8f9aa3', '#5a1019', '#4fb0a8', '#0f2a6a', '#101214', '#a83a1e', '#c7a13a', '#5b3a86', '#c4c8ca', '#7aa63a'];
const LIVERY = { taxi: '#f0b51e', police: '#14171b', medic: '#eceae2', tank: '#59603f', formula: '#e0401a', kart: '#1f8fa0', squall: '#1d5a3a', lumen: '#dfe6e8', undertow: '#e06a1a', petrel: '#2f6fb0', rod: '#7a1a10', bus: '#e6e1d2', cab: '#0c0d0f', nycab: '#f0b51e', hkcab: '#a8161b', sgcab: '#1b4c93', dxbcab: '#e6dcc4', minibus: '#ece3c4', school: '#f2a516', fire: '#b3160f', parcel: '#e8e4d8' };
const MIX = ['wedge', 'suv', 'roadster', 'moto', 'muscle', 'taxi', 'gt', 'classic', 'van', 'rally', 'hyper', 'desert', 'moto', 'police', 'coupe', 'scooter', 'sedan', 'bus', 'rod', 'truck', 'pickup'];
// one of a kind: always to be found at their own place, even after you have used one up
const RARE = [['tank', -176, 548, Math.PI / 2, 'army'], ['formula', 112, 157.9, Math.PI / 2], ['bubble', -118, 157.9, Math.PI / 2], ['kart', 86, 157.6, Math.PI / 2], ['medic', -240.2, 6, 0], ['bus', 150, 157.6, Math.PI / 2]];
// metres and seconds
const T = { traffic: 17, trafficPhone: 14, spawned: 8, ave: { x: 14, z: 150 }, halfRoad: 7, halfAvenue: 9, lane: 1.9, laneAvenue: 2.3,
  accel: 2.4, brake: 7.5, comfort: 2.8, turnRight: 4.4, turnLeft: 5.6, far: 200, spawnMin: 60, spawnMax: 175, giveUp: 14 };
const ARMOUR = [.012, .17];      // what is left of a bullet and of a rocket: about six rockets
const BIKE_PAINT = ['#c4381c', '#1f6f78', '#e2a52c', '#20242a', '#d9d4c6', '#2f5d8a', '#4d7a4a'];
const BIKES = [['moto', -158, 157.4, 2.2], ['moto', -160, 157.4, 2.2], ['bicycle', -166, 161, 1.5], ['bicycle', -167.5, 162, 1.3], ['bicycle', -40, 161, 1.6], ['moto', 30, 157.6, 2.2], ['bicycle', 90, 161, 1.5], ['moto', -252, -48, .9], ['bicycle', -238, -40, .1], ['moto', 190, 157.6, 2.2], ['bicycle', 20, 74, 0], ['moto', 22, 40, .9], ['scooter', -148, 157.4, 2.2], ['scooter', 8, 157.4, 2.2], ['scooter', -238, -52, .1]];
// people on foot: how far in from the kerb they walk, how far round the player they live, and how they react
const W = { inset: [2.7, 3.5, 1.9], side: 0.4, near: 14, keep: 90, inView: 60, run: 4.2, fighters: 4, waitMax: 9, standMax: 14 };
const METRO = { room: 230, roomPhone: 125, walkers: 42, walkersPhone: 16, looks: 18 };      // the real cities: how many cars can be drawn at once, and how many people there are

export function createLife(scene, model, world, { mobile = false, people = null, makePedestrian = null } = {}) {
  /* ---------- the road graph: two junctions are joined if the ground between them is carriageway */
  const nodes = world.nodes.map((n) => ({ x: n.x, z: n.z, to: [], owner: null }));
  for (const [along, across] of [['x', 'z'], ['z', 'x']]) {
    const lines = new Map(); nodes.forEach((n, i) => { if (!lines.has(n[across])) lines.set(n[across], []); lines.get(n[across]).push(i); });
    for (const L of lines.values()) { L.sort((a, b) => nodes[a][along] - nodes[b][along]);
      for (let k = 1; k < L.length; k++) { const a = nodes[L[k - 1]], b = nodes[L[k]];
        if ([.25, .5, .75].every((t) => world.surfaceAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) === 'asphalt')) { a.to.push(L[k]); b.to.push(L[k - 1]); } } }
  }
  const starts = nodes.map((n, i) => i).filter((i) => nodes[i].to.length);
  const laneOf = (a, b) => (a.z === b.z ? (a.z === T.ave.z ? T.laneAvenue : T.lane) : (a.x === T.ave.x ? T.laneAvenue : T.lane));
  const crossing = (n, dx) => (dx ? (n.x === T.ave.x ? T.halfAvenue : T.halfRoad) : (n.z === T.ave.z ? T.halfAvenue : T.halfRoad));   // half width of the road across your path

  /* ---------- cars */
  const cars = [], n = mobile ? T.trafficPhone : T.traffic, frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 3.4);
  let framed = false;
  const inView = (x, z) => { if (!framed) return false; ball.center.set(x, .8, z); return frustum.intersectsSphere(ball); };
  let need = null;
  function setType(c, type, color) { need?.(type); const F = FLEET[type] || FLEET.coupe; c.type = FLEET[type] ? type : 'coupe'; c.len = F.size.z; c.wid = F.size.x - .04; c.tall = F.size.y; c.color = color; c.bike = isBike(c.type); c.lean = -.2; c.lay = 0; c.squash = c.hurt = c.flat = 0; c.sag = c.parts = null; c.turret = 0; c.aim = null; c.armour = c.type === 'tank' ? ARMOUR : null; }
  function makeCar(type, color) {
    const c = { x: 0, z: 0, h: 0, v: 0, moving: false, hit: 0, want: 11, from: 0, to: 0, next: 0, s: 0, L: 1, Ln: 0, a: new Float64Array(8), b: new Float64Array(8), turning: false, turn: 0, holds: -1, stuck: 0, wait: 0, panic: 0, left: false, spawned: null, path: null, siren: false, seen: false, lod: 1 };
    setType(c, type, color); return c;
  }

  /* cubic curves: a = x0,z0,x1,z1,x2,z2,x3,z3 */
  const O = { x: 0, z: 0, dx: 0, dz: 1 };
  function bez(a, t) {
    const u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
    O.x = k0 * a[0] + k1 * a[2] + k2 * a[4] + k3 * a[6]; O.z = k0 * a[1] + k1 * a[3] + k2 * a[5] + k3 * a[7];
    const dx = u * u * (a[2] - a[0]) + 2 * u * t * (a[4] - a[2]) + t * t * (a[6] - a[4]), dz = u * u * (a[3] - a[1]) + 2 * u * t * (a[5] - a[3]) + t * t * (a[7] - a[5]), l = Math.sqrt(dx * dx + dz * dz) || 1;
    O.dx = dx / l; O.dz = dz / l; return O;
  }
  function line(a, x0, z0, x1, z1) { a[0] = x0; a[1] = z0; a[2] = x0 + (x1 - x0) / 3; a[3] = z0 + (z1 - z0) / 3; a[4] = x0 + (x1 - x0) * 2 / 3; a[5] = z0 + (z1 - z0) * 2 / 3; a[6] = x1; a[7] = z1; return Math.hypot(x1 - x0, z1 - z0); }
  function length(a) { let L = 0, px = a[0], pz = a[1]; for (let i = 1; i <= 12; i++) { bez(a, i / 12); L += Math.sqrt((O.x - px) ** 2 + (O.z - pz) ** 2); px = O.x; pz = O.z; } return L; }
  // a point d metres along the car's own way ahead
  function pathAt(c, d) {
    if (c.lane) return M.pathAt(c, d);
    if (c.path) return onPath(c, c.s + d);
    let s = c.s + d;
    if (s <= c.L) return bez(c.a, s / c.L);
    s -= c.L;
    if (c.Ln > 0) { if (s <= c.Ln) return bez(c.b, s / c.Ln); s -= c.Ln; bez(c.b, 1); } else bez(c.a, 1);
    O.x += O.dx * s; O.z += O.dz * s; return O;
  }

  // the straight from junction c.from to c.to, then the bend that follows it
  function straight(c) {
    const A = nodes[c.from], B = nodes[c.to], dx = Math.sign(B.x - A.x), dz = Math.sign(B.z - A.z), off = laneOf(A, B), rx = -dz, rz = dx;
    const s0 = crossing(A, dx) + 1, s1 = crossing(B, dx) + .5 + c.len / 2;
    c.L = line(c.a, A.x + dx * s0 + rx * off, A.z + dz * s0 + rz * off, B.x - dx * s1 + rx * off, B.z - dz * s1 + rz * off);
    c.turning = false;
    let pick = c.from, count = 0; for (const k of B.to) if (k !== c.from && Math.random() * ++count < 1) pick = k;   // turn back only at a dead end
    c.next = pick;
    const C = nodes[pick], ex = Math.sign(C.x - B.x), ez = Math.sign(C.z - B.z), off2 = laneOf(B, C), qx = -ez, qz = ex, s2 = crossing(B, ex) + 1;
    const x0 = c.a[6], z0 = c.a[7], x3 = B.x + ex * s2 + qx * off2, z3 = B.z + ez * s2 + qz * off2, b = c.b;
    c.turn = dx * ez - dz * ex;                      // +1 right, -1 left, 0 straight on (or back)
    let k1, k2;
    if (c.turn) { const cx = dx ? x3 : x0, cz = dx ? z0 : z3; k1 = Math.hypot(cx - x0, cz - z0) * .55; k2 = Math.hypot(x3 - cx, z3 - cz) * .55; }   // towards where the two lanes cross
    else k1 = k2 = ex === dx && ez === dz ? Math.hypot(x3 - x0, z3 - z0) / 3 : 8;
    b[0] = x0; b[1] = z0; b[2] = x0 + dx * k1; b[3] = z0 + dz * k1; b[4] = x3 - ex * k2; b[5] = z3 - ez * k2; b[6] = x3; b[7] = z3;
    c.Ln = length(b);
  }
  function release(c) { if (c.lane) M.release(c); if (c.holds >= 0 && nodes[c.holds].owner === c) nodes[c.holds].owner = null; c.holds = -1; }
  const place = (c, p) => { c.x = p.x; c.z = p.z; c.h = Math.atan2(p.dx, p.dz); };
  // drop a car somewhere on the graph, out of sight and clear of the others
  let M = null, town = false;                      // the real cities, and whether you are in one
  function respawn(c, px, pz, min, max) { unharm(c);
    if (town) return M.respawn(c, px, pz); if (pz > 700) return false;
    for (let tries = 0; tries < 60; tries++) {
      const from = starts[Math.random() * starts.length | 0], A = nodes[from], to = A.to[Math.random() * A.to.length | 0];
      const B = nodes[to], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, md = Math.hypot(mx - px, mz - pz); if (md > max + 40 || md < min - 40) continue;
      release(c); c.from = from; c.to = to; straight(c); c.s = Math.random() * c.L * .85; place(c, bez(c.a, c.s / c.L));
      const d = Math.hypot(c.x - px, c.z - pz); if (d < min || d > max || (min > 40 && inView(c.x, c.z))) continue;
      if (cars.some((o) => o !== c && (o.x - c.x) ** 2 + (o.z - c.z) ** 2 < 196)) continue;
      Object.assign(c, { moving: true, v: 6, stuck: 0, wait: 0, panic: 0, hit: 0, left: false, lost: false }); if (!MIX.includes(c.type)) { const t = MIX[Math.random() * MIX.length | 0]; setType(c, t, LIVERY[t] || PAINT[Math.random() * PAINT.length | 0]); } if (c.was_) { setType(c, ...c.was_); c.was_ = null; } return true;
    }
    return false;
  }
  const home = world.spawn?.car || { x: 0, z: 150 };
  for (let i = 0; i < n; i++) {
    const type = MIX[i % MIX.length], c = makeCar(type, LIVERY[type] || PAINT[(i * 5 + 2) % PAINT.length]); c.want = 9.5 + (i * 37 % 10) * .4;
    cars.push(c); if (!respawn(c, home.x, home.z, 18, 190)) respawn(c, home.x, home.z, 0, 900);
  }
  // parked at the kerb
  [[-251.8, -38, Math.PI], [-251.8, -60, Math.PI], [-240.2, -72, 0], [-240.2, -22, 0], [-60, 157.9, Math.PI / 2], [-20, 157.9, Math.PI / 2], [64, 157.9, Math.PI / 2], [-190, 157.9, Math.PI / 2]].forEach(([x, z, h], i) => {
    if (world.resolveCircle(x, z, 1.2).hit) return;
    const type = ['gt', 'desert', 'wedge', 'van', 'rod', 'muscle', 'hyper', 'classic'][i], c = makeCar(type, LIVERY[type] || PAINT[(i * 3 + 4) % PAINT.length]); Object.assign(c, { x, z, h }); cars.push(c);
  });
  const rare = RARE.filter(([, x, z]) => !world.resolveCircle(x, z, 1).hit), stock = ([type, x, z, h]) => { const c = makeCar(type, LIVERY[type] || PAINT[10]); Object.assign(c, { x, z, h }); cars.push(c); };
  rare.forEach(stock);
  // bikes: a motorbike or two where people leave them, bicycles against the promenade and outside the shops
  BIKES.forEach(([type, x, z, h], i) => { if (world.resolveCircle(x, z, .5).hit) return; const c = makeCar(type, BIKE_PAINT[i % BIKE_PAINT.length]); Object.assign(c, { x, z, h }); cars.push(c); });

  /* ---------- meshes: two detail levels per type, one shadow shape, one soft contact shade */
  const CAP = cars.length + T.spawned + (mobile ? METRO.roomPhone : METRO.room), street = streetMaterial(), col = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const instanced = (geo, mat, name, count) => { const im = new THREE.InstancedMesh(geo, mat, count); im.name = name; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (geo.attributes.surf) geo.setAttribute('hurt', new THREE.InstancedBufferAttribute(new Float32Array(count), 1)); im.count = 0; im.visible = false; scene.add(im); return im; };
  const types = [...Object.keys(FLEET).filter((id) => !FLEET[id].late), 'moto+', 'scooter+', 'roadster+', 'tank#'], meshes = {}, used = {};      // moto+ has somebody riding it
  const build = (id, made) => {
    meshes[id] = (made || streetLevels(id === 'tank' ? 'tank-' : id, model)).map((geo) => { if (!geo) return null; const im = instanced(geo, street, 'traffic', CAP); im.receiveShadow = true; for (let i = 0; i < CAP; i++) im.setColorAt(i, col.set('#888888')); im.instanceColor.setUsage(THREE.DynamicDrawUsage); return im; });
    used[id] = [0, 0, 0];
  };
  types.forEach((id) => build(id)); 
  // a kind that is not made yet is made in small steps; until then its cars wear the shape of their nearest relative
  const making = new Map(); let chain = Promise.resolve(); need = (id) => { if (!meshes[id] && FLEET[id]?.late) make(id); };
  function make(id, still = () => true) {
    if (meshes[id]) return chain; if (making.has(id)) return making.get(id);
    const job = chain = chain.then(async () => { try { if (meshes[id] || !still() && !inUse(id)) return; const S = streetSteps(id); let r; do { r = S.next(); await new Promise((ok) => setTimeout(ok, 0)); } while (!r.done); types.push(id); build(id, r.value); } catch (e) { console.error('street car', id, e); } finally { making.delete(id); } }); making.set(id, job); return job;
  }
  const standIn = (id) => { need(id); return KIN[id] && meshes[KIN[id]] ? KIN[id] : id === 'rick' ? 'bubble' : id === 'decker' ? 'bus' : id === 'squall' ? 'formula' : 'wedge'; };
  // the kinds of a city are made on the way there, a few milliseconds at a time; those of the last one are given back
  let town_ = []; const inUse = (id) => cars.some((c) => c.type === id) || M?.still?.some((c) => c.type === id);
  async function prepare(ids) {
    town_ = ids; for (const id of Object.keys(meshes)) if (FLEET[id]?.late && !ids.includes(id)) spare(id);
    for (const id of ids) { if (town_ !== ids) return; if (FLEET[id]?.late) await make(id, () => town_.includes(id)); }
  }
  // a late type gives its memory back when the last one is gone
  const spare = (id) => { if (!meshes[id] || !FLEET[id].late || town_.includes(id) || inUse(id)) return; for (const im of meshes[id]) if (im) { scene.remove(im); im.geometry.dispose(); im.dispose(); } delete meshes[id]; delete used[id]; types.splice(types.indexOf(id), 1); };
  const casterSize = FLEET.sedan.size, caster = instanced(streetGeometry(Object.entries(FLEET.sedan.build('caster').geo)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 'traffic shadow', CAP); caster.castShadow = true;
  const thin = instanced(streetGeometry(Object.entries(FLEET.moto.build('far').geo)), caster.material, 'bike shadow', CAP); thin.castShadow = true;
  const blobMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  // darkest under the floor, gone at the bumpers: never a slab with edges
  blobMat.defines = { USE_UV: '' }; blobMat.onBeforeCompile = (m) => { m.fragmentShader = m.fragmentShader.replace('#include <opaque_fragment>', 'vec2 bq = abs(vUv - .5) * 2.; float bd = length(max(bq - vec2(.45, .62), 0.) / vec2(.55, .38)); diffuseColor.a *= pow(max(0., 1. - bd), 1.3) * 1.25;\n#include <opaque_fragment>'); };
  const blobs = instanced(new THREE.PlaneGeometry(2.3, 4.9).rotateX(-Math.PI / 2).translate(0, .02, 0), blobMat, 'traffic contact', CAP); blobs.renderOrder = 3;
  const beacons = ['#ff2014', '#2458ff'].map((c, i) => instanced(new THREE.BoxGeometry(.46, .14, .26).translate(i ? -.42 : .42, 0, -.22), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), 'beacon', CAP));

  /* ---------- pavements: a second graph, two walking lines beside every road and crossings at the junctions */
  let spots = [], links = [];                       // corner points, and the walking lines between them
  const free = (x, z, rad) => !world.resolveCircle(x, z, rad).hit && !world.isWater(x, z);
  const paved = (x, z) => world.surfaceAt?.(x, z) !== 'asphalt';
  // is the straight line clear of walls (and, if asked, off the carriageway)?
  function clearLine(x0, z0, x1, z1, rad = .3, offRoad = false) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / .45));
    for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (!free(x, z, rad) || (offRoad && !paved(x, z))) return false; }
    return true;
  }
  // points along a line, each nudged out of whatever stands on it; null if it cannot be walked
  function trace(A, B, cross) {
    const d = Math.hypot(B.x - A.x, B.z - A.z), n = Math.max(1, Math.ceil(d / 2.5)), pts = [{ x: A.x, z: A.z }];
    for (let i = 1; i < n; i++) { const q = world.resolveCircle(A.x + (B.x - A.x) * i / n, A.z + (B.z - A.z) * i / n, .6); pts.push({ x: q.x, z: q.z }); }
    pts.push({ x: B.x, z: B.z });
    for (let i = 1; i < pts.length; i++) if (!clearLine(pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z, .3, !cross)) return null;
    return pts;
  }
  const corner = nodes.map(() => [null, null, null, null]);
  const which = (sx, sz) => (sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0);
  nodes.forEach((n, i) => {
    if (!n.to.length) return;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const inset of W.inset) {
      const x = n.x + sx * (crossing(n, 1) + inset), z = n.z + sz * (crossing(n, 0) + inset);
      if (!free(x, z, .45) || !paved(x, z)) continue;
      corner[i][which(sx, sz)] = spots.push({ x, z, links: [] }) - 1; break;
    }
  });
  function link(a, b, cross) {
    if (a === null || b === null) return;
    const pts = trace(spots[a], spots[b], cross); if (!pts) return;
    const id = links.push({ a, b, pts, cross }) - 1; spots[a].links.push(id); spots[b].links.push(id);
  }
  nodes.forEach((n, i) => {
    const arm = (dx, dz) => n.to.some((k) => Math.sign(nodes[k].x - n.x) === dx && Math.sign(nodes[k].z - n.z) === dz);
    // round the junction: a side with a road coming in is a crossing, the other sides are plain pavement
    for (const s of [-1, 1]) { link(corner[i][which(s, -1)], corner[i][which(s, 1)], arm(s, 0)); link(corner[i][which(-1, s)], corner[i][which(1, s)], arm(0, s)); }
    for (const k of n.to) {
      const m = nodes[k];
      if (m.x > n.x) for (const s of [-1, 1]) link(corner[i][which(1, s)], corner[k][which(-1, s)], false);
      if (m.z > n.z) for (const s of [-1, 1]) link(corner[i][which(s, 1)], corner[k][which(s, -1)], false);
    }
  });
  // places to appear, and to come back to
  let places = [];
  links.forEach((L, id) => { if (L.cross) return; for (let i = 0; i + 1 < L.pts.length; i++) { const a = L.pts[i], b = L.pts[i + 1]; places.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, link: id, i }); } });

  /* ---------- people */
  const walkers = []; let ground = null, crowd = 1e9;       // the pavements in use now, and how many people are out on them
  let camX = 0, camZ = 0;
  // join a walking line at point i, heading towards one of its ends
  function join(k, id, i, dir) { k.link = id; k.dir = dir; k.at = dir > 0 ? i + 1 : i; k.mode = 'walk'; k.ground = ground; k.idle = false; k.waiting = 0; }
  function respawnWalker(k, px, pz, min, max) {
    for (let tries = 0; tries < 160; tries++) {
      const P = places[Math.random() * places.length | 0]; if (!P) return false;
      const d = Math.hypot(P.x - px, P.z - pz); if (d < min || d > max || (town && Math.random() * d > 26)) continue;      // in the big cities most of them are close by
      if (!(town && M.fresh) && Math.hypot(P.x - camX, P.z - camZ) < (town ? 95 : W.inView) && inView(P.x, P.z)) continue;    // nobody appears before your eyes
      if (walkers.some((o) => o !== k && (o.x - P.x) ** 2 + (o.z - P.z) ** 2 < 9)) continue;
      if (town && tries < 120 && walkers.some((o) => o !== k && o.w.who?.body === k.w.who?.body && (o.x - P.x) ** 2 + (o.z - P.z) ** 2 < 500)) continue;      // no twins side by side
      join(k, P.link, P.i, Math.random() < .5 ? 1 : -1);
      const to = links[P.link].pts[k.at];
      Object.assign(k, { x: P.x, z: P.z, h: Math.atan2(to.x - P.x, to.z - P.z), hp: 100, seenHp: 100, cash: 10 + (Math.random() * 70 | 0), run: 0, down: 0, react: 0, fight: 0, dead: false, stuck: 0, trail: [], casts: undefined,
        stand: Math.random() < .12 ? 3 + Math.random() * (W.standMax - 3) : 0 });
      k.w.revive?.(); k.w.setPose(k.x, k.z, k.h);
      return true;
    }
    return false;
  }
  function addWalker(i) {
    const w = makePedestrian(people, i); scene.add(w.object3D); w.object3D.rotation.order = 'YXZ';
    const k = { w, no: i, x: 1e4, z: 1e4, h: 0, v: 1.0 + (i * 7 % 8) * .1, off: W.side * (.6 + (i % 3) * .2), fighter: i % W.fighters === 1, punchT: 0, hitT: -1 };
    walkers.push(k); return k;
  }
  if (makePedestrian && places.length) for (let i = 0; i < (mobile ? 10 : 18); i++) {
    const k = addWalker(i), home_ = world.spawn?.player || home;
    if (!respawnWalker(k, home_.x, home_.z, 6, 60)) respawnWalker(k, home_.x, home_.z, 0, 2000);
  }

  /* ---------- the player's physics sees the city plus every other car (three circles each) */
  const out = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
  // a tank is not stopped by a car: what gets under it is flattened (tank.js)
  const under = (c) => { if (c.type === 'tank') return false; if (c.squash) return true; const H = api.heavy, dx = c.x - H.x, dz = c.z - H.z, s = Math.sin(H.h), k = Math.cos(H.h), f = Math.abs(dx * s + dz * k), l = Math.abs(dx * k - dz * s); if (f < 5.3 && l < 2.6) c.crushed = true; return true; };
  const solid = { ...world, resolveCircle(x, z, r) {
    const b = world.resolveCircle(x, z, r); if (b.hit) return b;
    for (let i = 0; i < cars.length; i++) { const c = cars[i]; const dx0 = x - c.x, dz0 = z - c.z; if (dx0 * dx0 + dz0 * dz0 > 36) continue; if (api.heavy && under(c)) continue;
      const s = Math.sin(c.h), k = Math.cos(c.h), reach = c.len / 2 - c.wid / 2;
      for (let e = -1; e <= 1; e++) { const dx = x - (c.x + s * reach * e), dz = z - (c.z + k * reach * e), R = r + c.wid / 2, d = Math.hypot(dx, dz); if (d < R && d > 1e-4) { out.hit = true; out.nx = dx / d; out.nz = dz / d; out.x = x + out.nx * (R - d); out.z = z + out.nz * (R - d); c.hit = 2.5; return out; } }
    }
    return b;
  } };

  /* ---------- what is in the way */
  const you = { x: 0, z: 0, h: 0, len: 4.6, wid: 2 }, me = { x: 0, z: 0 };
  let driving = false;
  const near = [];
  // distance from a point to a car's centre line
  // squared, for the many questions a second that only compare: Math.hypot leaves a new number behind every time
  function toCar2(o, x, z) {
    const s = Math.sin(o.h), k = Math.cos(o.h), reach = Math.max(0, o.len / 2 - o.wid / 2), dx = x - o.x, dz = z - o.z, t = Math.max(-reach, Math.min(reach, dx * s + dz * k)), a = dx - s * t, b = dz - k * t;
    return a * a + b * b;
  }
  const toCar = (o, x, z) => Math.sqrt(toCar2(o, x, z));
  // metres of clear road in front of the bumper (99 = all clear)
  function clear(c, reach) {
    near.length = 0; clear.what = null; const R = (reach + 8) ** 2;
    for (let i = 0; i < cars.length; i++) { const o = cars[i]; if (o !== c && (o.x - c.x) ** 2 + (o.z - c.z) ** 2 < R) near.push(o); }
    if ((you.x - c.x) ** 2 + (you.z - c.z) ** 2 < R) near.push(you);
    const onFoot = (me.x - c.x) ** 2 + (me.z - c.z) ** 2 < R;
    let people_ = false; for (let i = 0; i < walkers.length; i++) if ((walkers[i].x - c.x) ** 2 + (walkers[i].z - c.z) ** 2 < R) people_ = true;
    if (!near.length && !onFoot && !people_) return 99;
    for (let d = c.len / 2; d < reach; d += 1.1) {
      const P = pathAt(c, d);
      for (let i = 0; i < near.length; i++) { const o = near[i]; const r = (o.wid + c.wid) / 2 + .1; if (toCar2(o, P.x, P.z) < r * r) { clear.what = o; return d - c.len / 2 - o.wid / 2; } }
      if (onFoot && (me.x - P.x) ** 2 + (me.z - P.z) ** 2 < (c.wid / 2 + .5) ** 2) return d - c.len / 2 - .4;
      if (people_) for (let i = 0; i < walkers.length; i++) { const k = walkers[i]; if ((k.x - P.x) ** 2 + (k.z - P.z) ** 2 < (c.wid / 2 + .4) ** 2) return d - c.len / 2 - .4; }
    }
    return 99;
  }
  // nobody standing where you would come out of the junction
  function roomBeyond(c) {
    const b = c.b, C = nodes[c.next], B = nodes[c.to], ex = Math.sign(C.x - B.x), ez = Math.sign(C.z - B.z);
    for (let i = 0; i <= cars.length; i++) {
      const o = i < cars.length ? cars[i] : you; if (o === c) continue;
      const dx = o.x - b[6], dz = o.z - b[7], f = dx * ex + dz * ez, l = Math.abs(dx * ez - dz * ex);
      if (l < 2.2 && f > -3 && f < c.len / 2 + o.len / 2 + 2.5) return false;
    }
    return true;
  }

  function steerSpeed(c, want, dt) { c.v += THREE.MathUtils.clamp(want - c.v, -T.brake * dt, T.accel * (c.panic > 0 ? 1.8 : 1) * dt); if (c.v < .02 && want <= 0) c.v = 0; }
  function drive(c, dt) {
    const B = nodes[c.to], junction = B.to.length > 2, bend = c.turn > 0 ? T.turnRight : c.turn < 0 ? T.turnLeft : junction ? 8 : c.want;
    let want = c.panic > 0 ? c.want * 1.7 : c.want; if (c.flat) want = Math.min(want, 5);
    if (c.turning) want = Math.min(want, bend);
    else {
      const rem = c.L - c.s;
      want = Math.min(want, Math.sqrt(bend * bend + 2 * T.comfort * Math.max(0, rem)));
      if (junction && c.holds !== c.to) {                     // stop at the line, then go when the junction is yours
        want = Math.min(want, Math.sqrt(2 * T.comfort * Math.max(0, rem - .15)));
        if (rem < 1.4 && c.v < .8) { c.wait += dt; if (c.wait > (c.panic > 0 ? 0 : .5) && !B.owner && roomBeyond(c)) { release(c); B.owner = c; c.holds = c.to; c.wait = 0; } }
      }
    }
    const reach = Math.min(30, c.len / 2 + 5 + c.v * c.v / 7), gap = clear(c, reach);
    if (gap < 99) want = Math.min(want, Math.sqrt(2 * 3.2 * Math.max(0, gap - 1.6)));
    if (c.hit > 0) want = 0;
    steerSpeed(c, want, dt);
    let step = c.v * dt; if (gap < 99) step = Math.min(step, Math.max(0, gap - .4));
    if (!c.turning && junction && c.holds !== c.to) step = Math.min(step, Math.max(0, c.L - c.s));
    c.s += step;
    if (c.s >= c.L) {
      if (!c.turning) { if (junction && c.holds !== c.to) c.s = c.L; else { c.s -= c.L; c.a.set(c.b); c.L = c.Ln; c.Ln = 0; c.turning = true; } }
      else { const rest = c.s - c.L; c.from = c.to; c.to = c.next; straight(c); c.s = rest; }
    }
    if (c.holds >= 0 && c.holds !== c.to && !c.turning && c.s > c.len / 2 + 1) release(c);
    place(c, bez(c.a, Math.min(1, c.s / c.L)));
    c.stuck = c.v < .3 ? c.stuck + dt : 0;
  }

  /* ---------- routes, and cars sent along them */
  function onRoad(x, z) {                    // nearest point of the graph
    let best = 1e18, a = 0, b = 0, px = x, pz = z;
    for (const i of starts) for (const j of nodes[i].to) { if (j < i) continue; const A = nodes[i], B = nodes[j], dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz))), qx = A.x + dx * t, qz = A.z + dz * t, d = (qx - x) ** 2 + (qz - z) ** 2; if (d < best) { best = d; a = i; b = j; px = qx; pz = qz; } }
    return { a, b, x: px, z: pz };
  }
  function route(x0, z0, x1, z1) {
    if (M && z0 > 700 && z1 > 700) { const R = M.route(x0, z0, x1, z1); if (R) return R; }
    const S = onRoad(x0, z0), E = onRoad(x1, z1), ends = [{ x: S.x, z: S.z }];
    if (!(S.a === E.a && S.b === E.b)) {
      const cost = nodes.map(() => 1e9), prev = nodes.map(() => -1), done = new Set(), gap = (i, x, z) => Math.abs(nodes[i].x - x) + Math.abs(nodes[i].z - z);
      cost[S.a] = gap(S.a, S.x, S.z); cost[S.b] = gap(S.b, S.x, S.z);
      for (;;) {
        let u = -1; for (const i of starts) if (!done.has(i) && cost[i] < 1e9 && (u < 0 || cost[i] < cost[u])) u = i;
        if (u < 0 || (done.has(E.a) && done.has(E.b))) break; done.add(u);
        for (const v of nodes[u].to) { const d = cost[u] + gap(v, nodes[u].x, nodes[u].z); if (d < cost[v]) { cost[v] = d; prev[v] = u; } }
      }
      const path = []; for (let i = cost[E.a] + gap(E.a, E.x, E.z) < cost[E.b] + gap(E.b, E.x, E.z) ? E.a : E.b; i >= 0; i = prev[i]) path.push({ x: nodes[i].x, z: nodes[i].z });
      ends.push(...path.reverse());
    }
    ends.push({ x: E.x, z: E.z });
    return ends.filter((p, i) => !i || Math.hypot(p.x - ends[i - 1].x, p.z - ends[i - 1].z) > .5);
  }
  // keep right of the route and round its corners
  function lanePath(c, R) {
    const dir = R.slice(1).map((p, i) => { const l = Math.hypot(p.x - R[i].x, p.z - R[i].z) || 1; return [(p.x - R[i].x) / l, (p.z - R[i].z) / l]; });
    const pts = [{ x: c.x, z: c.z }], L = R.map((p, i) => { const a = dir[i - 1] || dir[i] || [0, 1], b = dir[i] || a, k = Math.abs(a[0] * b[0] + a[1] * b[1]) > .9 ? .5 : 1;
      return { x: p.x - (a[1] + b[1]) * k * (p.off ?? T.lane), z: p.z + (a[0] + b[0]) * k * (p.off ?? T.lane) }; });
    for (let i = 1; i < L.length; i++) {
      const p = L[i], a = L[i - 1], b = L[i + 1];
      if (!b) { pts.push(p); break; }
      const u = Math.hypot(p.x - a.x, p.z - a.z), v = Math.hypot(b.x - p.x, b.z - p.z), r = Math.min(7, u / 2, v / 2);
      const x0 = p.x - (p.x - a.x) / (u || 1) * r, z0 = p.z - (p.z - a.z) / (u || 1) * r, x1 = p.x + (b.x - p.x) / (v || 1) * r, z1 = p.z + (b.z - p.z) / (v || 1) * r;
      for (let k = 0; k <= 6; k++) { const t = k / 6, s = 1 - t; pts.push({ x: s * s * x0 + 2 * s * t * p.x + t * t * x1, z: s * s * z0 + 2 * s * t * p.z + t * t * z1 }); }
    }
    let d = 0; return pts.filter((p, i) => { if (!i) { p.d = 0; return true; } const q = pts[i - 1], l = Math.hypot(p.x - q.x, p.z - q.z); d += l; p.d = d; return true; });
  }
  function onPath(c, s) {
    const P = c.path; let i = 1; while (i < P.length - 1 && P[i].d < s) i++;
    const a = P[i - 1], b = P[i], l = b.d - a.d, t = l > 1e-6 ? Math.max(0, (s - a.d) / l) : 1, dl = Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2) || 1;
    O.x = a.x + (b.x - a.x) * t; O.z = a.z + (b.z - a.z) * t; O.dx = (b.x - a.x) / dl; O.dz = (b.z - a.z) / dl; return O;
  }
  function follow(c, dt) {
    const end = c.path[c.path.length - 1].d, rem = end - c.s;
    pathAt(c, 9); const bendX = O.dx, bendZ = O.dz; pathAt(c, 0); const sharp = 1 - (bendX * O.dx + bendZ * O.dz);
    let want = Math.min(c.want, Math.sqrt(2 * 4 * Math.max(0, rem)), sharp > .1 ? 7 : 99, c.flat ? 6 : 99);
    if (c.bold) { if (c.v < 3) c.pushy = (c.pushy || 0) + dt; else if (c.pushy > 4) c.pushy = 0; else if (c.pushy > .7) c.pushy += dt; }      // a racer does not queue: after a moment it squeezes past
    const gap = c.stuck > 3 || c.pushy > .7 || c.type === 'tank' ? 99 : clear(c, Math.min(30, c.len / 2 + 4 + c.v * c.v / 10));
    if (gap < 99) want = Math.min(want, Math.sqrt(2 * 5 * Math.max(0, gap - 1.4)));
    if (c.hit > 0 && c.v < 3) want = 0;
    steerSpeed(c, want, dt); c.s = Math.min(end, c.s + c.v * dt);
    const P = pathAt(c, 0); c.x = P.x; c.z = P.z;
    if (c.v > .2) { const turn = Math.atan2(P.dx, P.dz) - c.h; c.h += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9); }
    c.stuck = c.v < .3 && rem > 1 ? c.stuck + dt : c.stuck > 3 && c.stuck < 7 ? c.stuck + dt : 0;
    if (rem < .3) { c.path = null; c.moving = false; c.v = 0; }
  }
  function spawnCar({ type = 'police', x, z, h = 0 }) {
    if (cars.filter((c) => c.spawned).length >= T.spawned) return null;
    if (cars.length >= CAP) { let k = -1, bd = 0; for (let i = 0; i < cars.length; i++) { const c = cars[i], d = (c.x - x) ** 2 + (c.z - z) ** 2; if (c.extra && !c.spawned && !c.seen && d > bd) { bd = d; k = i; } } if (k < 0) return null; release(cars[k]); cars.splice(k, 1); }      // full: an abandoned car out of sight makes room
    if (town && (type === 'police' || type === 'tank')) { const q = M.snap(x, z, me.x, me.z); if (q) ({ x, z, h } = q); }
    const c = makeCar(type, LIVERY[type] || PAINT[Math.random() * PAINT.length | 0]); Object.assign(c, { x, z, h }); cars.push(c);
    let goal = null;
    const gone = () => c.spawned !== handle;
    const handle = {
      get x() { return c.x; }, get z() { return c.z; }, get h() { return c.h; }, get v() { return c.v; }, get type() { return c.type; }, get color() { return c.color; },
      get alive() { return !gone(); }, get arrived() { return !c.path; },
      // then: where it goes after that, so it does not brake for a point it only passes. In the real cities the caller's points already follow the streets
      drive(tx, tz, speed = 14, then = []) {
        if (gone()) return handle; c.want = speed;
        if (goal && c.path && Math.hypot(tx - goal.x, tz - goal.z) < 6) return handle;
        const stops = [{ x: c.x, z: c.z }, { x: tx, z: tz }, ...then], R = tz > 700 && then.length ? stops : stops.slice(1).flatMap((p, i) => route(stops[i].x, stops[i].z, p.x, p.z).slice(i ? 1 : 0)); if (R.length < 2) return handle;
        goal = { x: tx, z: tz }; const P = lanePath(c, R); c.s = 0; c.path = P; c.moving = true; return handle;
      },
      bold() { c.bold = true; return handle; }, car: c,
      // a tank: its turret swings towards that point; aimed says when it is there. tank.fireFrom(handle) shoots
      aim(ax, ay, az) { if (!gone()) c.aim = { x: ax, y: ay, z: az }; return handle; }, rest() { c.aim = null; return handle; }, get aimed() { if (!c.aim) return false; const a = Math.atan2(c.aim.x - c.x, c.aim.z - c.z) - c.h - c.turret; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .05; }, get hp() { return c.wreck ? 0 : (c.hp ?? 130) / 130; }, get wrecked() { return !!c.wreck; },
      siren(on) { if (!gone()) c.siren = !!on; return handle; },
      remove() { if (gone()) return; c.spawned = null; const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); },
    };
    c.spawned = handle; return handle;
  }

  /* ---------- taking cars */
  // a car that was only scenery (street.js) becomes one you can take, push and wreck, and goes back when nobody touched it
  let adopted = 0; function adopt(type, color, x, z, h) { if (cars.length > CAP - 12 || adopted) return null; adopted = 1;      // one a frame: a full street at once would be felt
    const c = makeCar(type, color); Object.assign(c, { x, z, h, extra: true }); cars.push(c); return c; }
  function unadopt(c) { const i = cars.indexOf(c); if (i < 0 || c.left || c.moving || c.wreck || c.loose || c.spawned || c.hurt || c.flat || c.pose || c.hp !== undefined) return false; cars.splice(i, 1); return true; }
  /* one car at a time from the race menu: put there, and taken away again wherever it has got to */
  let racing = 0;      // the number of the race car you have taken, 0 when you drive something else
  const race = {
    /** stand a car there; its number, or 0 when the street is full */
    put(type, color, x, z, h, n) { if (cars.length > CAP - 6) return 0; const c = makeCar(type, color); Object.assign(c, { x, z, h, race: n }); cars.push(c); return n; },
    /** take number n away. True when it is gone, 'yours' when it is the one you have taken */
    off(n) { if (racing === n) return 'yours'; const i = cars.findIndex((c) => c.race === n); if (i < 0) return true; const c = cars[i]; release(c); cars.splice(i, 1); spare(c.type); return true; },
    /** the car you had before stands where you left it: hand it back and forget the race car */
    back() { const i = cars.findIndex((c) => c.lent === racing && !c.moving && !c.wreck); racing = 0; if (i < 0) return null; const c = cars[i]; release(c); cars.splice(i, 1); return c; },
    tidy: (type) => spare(type), get mine() { return racing; },
  };
  // how far you are from a car as its door sees it: the side of a bus is as near as the side of a small car
  const gap = (c, x, z) => Math.min(Math.hypot(c.x - x, c.z - z), toCar(c, x, z) - c.wid / 2 + 1.1);
  function nearest(x, z, reach = 3.4) { let b = -1, bd = reach; for (let i = 0; i < cars.length; i++) { const c = cars[i], d = gap(c, x, z); if (d < bd && c.v < 2.5 && !c.wreck) { bd = d; b = i; } } return b; }
  // burnt out: black, still, and nobody's any more; towed once you are far away
  function wreck(c) {
    release(c); const loose = !!c.spawned; c.paint = c.color;
    Object.assign(c, { wreck: true, color: '#0d0c0b', v: 0, moving: false, path: null, siren: false, spawned: null, stuck: 0, left: true, extra: c.extra || loose || !!c.guest || !!c.slot, guest: false, smoulder: 25 });
  }
  // knocked off: the bike goes down on its side and slides to a stop where it is, the rider is somebody from the pool
  function spill(c, by) {
    release(c); const vx = Math.sin(by.h) * by.v * by.d, vz = Math.cos(by.h) * by.v * by.d; let k = null, at = -1; walkers.forEach((w, i) => { if (!w.dead && !w.down && !w.idle && (!k || Math.hypot(w.x - c.x, w.z - c.z) > Math.hypot(k.x - c.x, k.z - c.z))) { k = w; at = i; } });
    Object.assign(c, { moving: false, v: 0, left: true, spawned: null, path: null, lay: vx * Math.cos(c.h) - vz * Math.sin(c.h) > 0 ? -1.38 : 1.38, extra: c.extra || !!c.guest || !!c.spawned, guest: false });
    const q = world.resolveCircle(c.x + vx * .12, c.z + vz * .12, .6); c.x = q.x; c.z = q.z;
    if (k) { const p2 = world.resolveCircle(c.x + vx * .08, c.z + vz * .08, .4); k.x = p2.x; k.z = p2.z; k.ground = ground; k.mode = 'walk'; k.trail.length = 0; k.w.setPose(k.x, k.z, c.h); if (api.onHit) api.onHit(at, by.v * .7); else knock(at, vx * .7, vz * .7); }
  }
  // glass, lamps and tyres of a street car. flat: one bit per wheel, front left first
  function harm(c, hurt, flat, parts = c.parts) { c.hurt = (c.hurt || 0) | hurt; c.flat = (c.flat || 0) | flat; c.parts = parts || null; const f = c.flat, b = (i) => (f >> i) & 1; c.sag = f && !c.bike ? [(b(1) + b(3) - b(0) - b(2)) * -.022, (b(0) + b(1) - b(2) - b(3)) * .012] : null; }
  function crush(c, k) { const paint = c.color; wreck(c); c.paint = c.color = paint; c.squash = k; c.hurt = -1; c.smoulder = 0; }      // flat under a tank
  function unharm(c) { c.dirt = undefined; c.squash = 0; c.hurt = c.flat = 0; c.sag = c.parts = null; }
  // hand over slot i; your old car takes its place where you left it
  function take(i, old) {
    const c = cars[i]; plateNow.next = plateOf(c); const got = { x: c.x, z: c.z, h: c.h, color: c.color, type: c.type, driven: c.moving, lay: c.lay, harm: { dirt: c.dirt, hurt: c.hurt || 0, flat: c.flat || 0, parts: c.parts || null } };
    c.extra = c.extra || !!c.spawned || !!c.guest || !!c.slot; c.guest = false;      // a police or mission car joined the street for good: update() clears it away later
    if (c.moving && walkers.length) {                       // the driver gets out and runs: borrow whoever is furthest off
      let k = null; for (const w of walkers) if (!w.dead && !w.down && !w.idle && (!k || Math.hypot(w.x - c.x, w.z - c.z) > Math.hypot(k.x - c.x, k.z - c.z))) k = w;
      if (k) { const q = world.resolveCircle(c.x + Math.cos(c.h) * 1.9, c.z - Math.sin(c.h) * 1.9, .35); k.x = q.x; k.z = q.z; k.ground = ground; k.mode = 'walk'; flee(k, 9, c.h + 2.4); }
    }
    c.plate = undefined; const n = c.race || 0; c.race = racing; c.lent = n && !racing ? n : 0; racing = n;
    release(c); setType(c, old.type || 'coupe', old.color);
    Object.assign(c, { x: old.x, z: old.z, h: old.h, v: 0, moving: false, left: true, spawned: null, path: null, siren: false, stuck: 0, lay: old.lay || 0, hp: undefined, pose: old.pose || null, lift: old.lift || 0, hurt: 0, flat: 0, sag: null, parts: null }); if (old.harm) { harm(c, old.harm.hurt, old.harm.flat, old.harm.parts); c.dirt = old.harm.dirt; } return got;
  }

  /* ---------- drawing: only the cars the camera (or a reflection in your paint) can see; near ones in full */
  // how fine a car is drawn goes by how tall it stands on the screen, in real pixels: a zoomed view gets the fine one too
  const FINE = 74, SMALL = 17, SHADOW = mobile ? 75 : 150;
  let clock = 0; const ring3 = new THREE.Vector3(), spin3 = new THREE.Quaternion(), tip = new THREE.Quaternion(), Zed = new THREE.Vector3(0, 0, 1), Ecks = new THREE.Vector3(1, 0, 0);
  const close = createCloseup(scene, model, { mobile }), close_ = [], looks = (c) => ((c.bike || c.type === 'roadster') && (c.moving || c.spawned) && !c.wreck && !c.lay && c.type !== 'bicycle' ? c.type + '+' : c.type), plain = (c) => (c.type === 'roadster' ? 'roadster' : looks(c));
  const plateOf = (c) => { if (c.plate === undefined || c.plateT !== c.type) { c.plateT = c.type; c.plate = plateFor(town ? M.net?.id : '', c.type, (c.no = c.no ?? (Math.random() * 99 | 0)) + c.color.charCodeAt(2)); } return c.plate; };
  // the nearest few get the full model; the kinds further up the street are got ready. A car that has it keeps it a little longer, so nobody changes back and forth
  function pickClose(camera, tallness, parked) {
    adopted = 0; close_.length = 0; close.start(); const zoom = Math.max(1, camera.projectionMatrix.elements[5] / 1.9), cx = camera.position.x, cz = camera.position.z, cy = camera.position.y;
    for (const L of parked ? [cars, parked] : [cars]) for (let i = 0; i < L.length; i++) { const c = L[i], dx = c.x - cx, dz = c.z - cz, q = dx * dx + dz * dz + (cy - 1) ** 2; c.close = false; if (q > 4200 || c.wreck || c.squash || c.type === 'tank') { c.was2 = false; continue; } const d = c.cd = Math.max(0, Math.sqrt(q) - c.len * .35) / zoom; if (d > close.near * (c.was2 ? 1.12 : 1)) { c.was2 = false; close.want(plain(c), d); continue; } if (d > 5 && !inView(c.x, c.z)) { close.want(plain(c), d); continue; } close_.push(c); }
    { const px = close.px ?? cx, pz = close.pz ?? cz, v = Math.hypot(cx - px, cz - pz); close.px = cx; close.pz = cz; if (v < 5) close.v = (close.v || 0) * .94 + v * .06; close.most = close.v > .22 ? 2 : close.full; }      // rushing past at 50 km/h and more nobody sees a door handle: two full cars are enough
    close_.sort((a, b) => a.cd - (a.was2 ? 1.5 : 0) - b.cd + (b.was2 ? 1.5 : 0)); for (let i = 0; i < close_.length; i++) { const c = close_[i], on = close.want(plain(c), c.cd) && close.most > 0 && (i < close.most || close.most === close.full && c.cd < close.reach && i < close.room); if (on && !c.was2) c.clear = 0; c.close = c.was2 = on; if (on) c.clear += (Math.min(1, Math.max(0, (1 - c.cd / close.near) * 2.2)) - c.clear) * .1; }
  }
  const send = (a, n) => { if (!n) return; a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };       // only the part in use goes to the graphics card
  function pack(camera) {
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); framed = true;
    for (const id of types) used[id][0] = used[id][1] = used[id][2] = 0; const tallness = camera.projectionMatrix.elements[5] * (camera.userData.lines || 900) * .7;
    let cast = 0, shade = 0, lit = 0, slim = 0;
    pickClose(camera, tallness, town ? M.still : null); const parked = town ? M.still : null, others = cars.length + (parked ? parked.length : 0), all = others + (api.own ? 1 : 0);
    for (let i = 0; i < all && shade < CAP && cast < CAP && slim < CAP; i++) {
      const c = i < cars.length ? cars[i] : i < others ? parked[i - cars.length] : api.own, d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z); ball.center.set(c.x, .9, c.z);
      const seen = d < 25 || frustum.intersectsSphere(ball), throws = d < SHADOW; c.seen = seen && d < 320; if (!seen && !throws) continue;
      p.set(c.x, c.lift || 0, c.z); if (c.pose) q.copy(c.pose); else q.setFromAxisAngle(Y, c.h); if (c.sag && !c.pose) q.multiply(tip.setFromAxisAngle(Zed, c.sag[0])).multiply(tip.setFromAxisAngle(Ecks, c.sag[1])); if (c.bike && !c.pose) { q.multiply(tip.setFromAxisAngle(Zed, c.lay || c.lean)); if (c.lay) p.y += .16; }
      m.compose(p, q, sc.set(c.wid / (casterSize.x - .04), c.tall / casterSize.y, c.len / casterSize.z));
      if (throws) { if (c.bike) { m.compose(p, q, sc.set(1, 1, 1)); thin.setMatrixAt(slim++, m); } else caster.setMatrixAt(cast++, m); }
      if (!seen) continue;
      if (c.bike) m.compose(p.setY(0), q.setFromAxisAngle(Y, c.h), sc.set(.34, 1, .42)); else m.compose(p, q, sc.set(c.wid / 2, 1, c.len / 4.6)); blobs.setMatrixAt(shade++, m);
      if (c.close) { if (c.bike) { p.y = c.lift || 0; if (c.pose) q.copy(c.pose); else { q.multiply(tip.setFromAxisAngle(Zed, c.lay || c.lean)); if (c.lay) p.y += .16; } } m.compose(p, q, sc.set(1, 1, 1)); close.draw(plain(c), c, m, c.clear, plateOf(c), c.turnA || 0); if (c.siren) { m.compose(p.set(c.x, c.tall - .1, c.z), q, sc); beacons[0].setMatrixAt(lit, m); beacons[1].setMatrixAt(lit++, m); } continue; }
      const px = tallness / Math.max(d, 1), slack = c.lod === 2 ? 1.08 : 1; c.lod = px > FINE * (c.lod ? 1.08 : 1) ? 0 : px > SMALL * slack ? 1 : 2;       // a little slack so a car on the line does not flicker
      let look = looks(c); if (!meshes[look]) look = standIn(c.type); const lv = meshes[look][c.lod] ? c.lod : 0, k = used[look][lv]++, im = meshes[look][lv]; if (c.bike) { p.y = c.lift || 0; if (c.pose) q.copy(c.pose); else { q.multiply(tip.setFromAxisAngle(Zed, c.lay || c.lean)); if (c.lay) p.y += .16; } }
      m.compose(p, q, sc.set(1, c.squash || 1, 1)); im.setMatrixAt(k, m); im.setColorAt(k, col.set(c.color)); { const H = im.geometry.attributes.hurt, v = Math.fround((c.hurt || 0) + (c.dirt || 0) * .45); if (H.array[k] !== v) { H.array[k] = v; H.dirty = true; } }
      if (c.type === 'tank') { const n = used['tank#'][c.lod]++, T2 = meshes['tank#'][c.lod]; p.add(ring3.fromArray(FLEET.tank.odd.turretAt).applyQuaternion(q)); m.compose(p, tip.copy(q).multiply(spin3.setFromAxisAngle(Y, c.turret || 0)), sc); T2.setMatrixAt(n, m); T2.setColorAt(n, col); }
      if (c.siren) { m.compose(p.set(c.x, c.tall - .1, c.z), q, sc); beacons[0].setMatrixAt(lit, m); beacons[1].setMatrixAt(lit++, m); }
    }
    for (const id of types) for (let l = 0; l < 3; l++) { const im = meshes[id][l]; if (!im) continue; im.count = used[id][l]; im.visible = im.count > 0; if (im.visible) { send(im.instanceMatrix, im.count * 16); send(im.instanceColor, im.count * 3); if (im.geometry.attributes.hurt.dirty) { im.geometry.attributes.hurt.needsUpdate = true; im.geometry.attributes.hurt.dirty = false; } } }
    close.finish(); caster.count = cast; caster.visible = cast > 0; send(caster.instanceMatrix, cast * 16); thin.count = slim; thin.visible = slim > 0; send(thin.instanceMatrix, slim * 16);
    blobs.count = shade; blobs.visible = shade > 0; send(blobs.instanceMatrix, shade * 16);
    const phase = Math.sin(clock * 13) > 0; beacons.forEach((b, i) => { b.count = lit; b.visible = lit > 0 && phase === !i; b.instanceMatrix.needsUpdate = true; });
    // people beyond a few metres keep their soft contact shadow only
    for (const k of walkers) { const on = (k.x - camera.position.x) ** 2 + (k.z - camera.position.z) ** 2 < (mobile ? 625 : 2500); if (k.casts !== on) { k.casts = on; k.w.object3D.traverse((o) => { if (o.isMesh) o.castShadow = on; }); } }
  }

  /* ---------- people react */
  function knock(i, vx, vz) {
    const k = walkers[i]; if (!k || k.dead) return;
    const speed = Math.hypot(vx, vz); k.hp = Math.max(0, k.hp - Math.max(0, speed - 3) * 8); k.down = 3.4; k.run = 0; k.vx = vx * .6; k.vz = vz * .6; k.h = Math.atan2(-vx, -vz);
    crumb(k);
    k.w.ragdoll?.(vx, 1.6 + speed * .15, vz);
    if (k.hp <= 0) { k.dead = true; k.w.die?.(); }
  }
  // leaving the pavement: remember the way, so the way back never goes through a wall
  function crumb(k) {
    const T_ = k.trail, last = T_[T_.length - 1];
    if (!last) { T_.push({ x: k.x, z: k.z }); return; }
    if ((last.x - k.x) ** 2 + (last.z - k.z) ** 2 < .64) return;
    for (let i = 0; i < T_.length - 4; i++) if ((T_[i].x - k.x) ** 2 + (T_[i].z - k.z) ** 2 < 1 && clearLine(T_[i].x, T_[i].z, k.x, k.z, .25)) { T_.length = i + 1; break; }   // drop loops
    T_.push({ x: k.x, z: k.z });
    if (T_.length > 160) T_.splice(1, 1);
  }
  function flee(k, seconds, h) { if (k.mode === 'walk') { k.trail.length = 0; crumb(k); } k.mode = 'flee'; k.run = seconds; k.h = h; k.stand = 0; k.fight = 0; }
  function scare(x, z, radius = 25) {
    api.alarm = performance.now();
    for (const k of walkers) if (!k.dead && !k.down && !(k.fight > 0) && (k.x - x) ** 2 + (k.z - z) ** 2 < radius * radius) flee(k, 5 + Math.random() * 3, Math.atan2(k.x - x, k.z - z));
    for (const c of cars) if (c.moving && (c.x - x) ** 2 + (c.z - z) ** 2 < radius * radius) c.panic = 9;
  }
  // head for the nearest stretch of pavement in plain sight, else back the way you came
  function goHome(k) {
    let best = null, bd = 30 * 30;
    for (const offRoad of [true, false]) {
      for (const P of places) { const d = (P.x - k.x) ** 2 + (P.z - k.z) ** 2; if (d < bd && clearLine(k.x, k.z, P.x, P.z, .3, offRoad && paved(k.x, k.z))) { bd = d; best = P; } }
      if (best) break;
    }
    k.mode = 'return'; k.goal = best; k.stuck = 0;
  }
  const TURNS = [0, .6, -.6, 1.2, -1.2, 1.9, -1.9, 2.7];
  // one step, sliding along anything solid
  function step(k, x, z) { const q = world.resolveCircle(x, z, .3); if (world.isWater(q.x, q.z)) return false; k.x = q.x; k.z = q.z; return !q.hit; }
  function run(k, v, dt) {
    const look = 1.3, keepOff = paved(k.x, k.z);
    let h = null;
    for (const offRoad of [keepOff, false]) {
      for (const t of TURNS) { const a = k.h + t; if (clearLine(k.x, k.z, k.x + Math.sin(a) * look, k.z + Math.cos(a) * look, .3, offRoad)) { h = a; break; } }
      if (h !== null) break;
    }
    k.h = h ?? k.h + Math.PI;
    step(k, k.x + Math.sin(k.h) * v * dt, k.z + Math.cos(k.h) * v * dt);
    crumb(k);
  }
  // no car on the crossing or about to be
  function safeToCross(k) {
    const L = links[k.link], a = L.pts[0], b = L.pts[L.pts.length - 1];
    if (L.arm?.K.sig && (M.light(L.arm.K, L.arm.group) < 2 || M.redFor(L.arm.K, L.arm.group) < Math.hypot(b.x - a.x, b.z - a.z) / (k.v * 1.25))) return false;      // wait for the lights
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    for (let i = 0; i <= cars.length; i++) {
      const o = i < cars.length ? cars[i] : you;
      const d = Math.hypot(o.x - mx, o.z - mz), v = o.v || 0;
      if (d > 8 + v * 3) continue;
      for (let t = 0; t <= 1; t += .2) if (toCar(o, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) < o.wid / 2 + .7) return false;
      if (v > 1 && (mx - o.x) * Math.sin(o.h) + (mz - o.z) * Math.cos(o.h) > 0 && Math.abs((mx - o.x) * Math.cos(o.h) - (mz - o.z) * Math.sin(o.h)) < 7) return false;
    }
    return true;
  }
  // at the end of a line, pick the next: mostly carry on round the block, sometimes cross
  function turnCorner(k) {
    const L = links[k.link], at = k.dir > 0 ? L.b : L.a, S = spots[at];
    let pick = k.link, total = 0;
    for (const id of S.links) { if (id === k.link) continue; const w = links[id].cross ? .5 : 1; total += w; if (Math.random() * total < w) pick = id; }
    k.link = pick; k.dir = links[pick].a === at ? 1 : -1; k.at = k.dir > 0 ? 1 : links[pick].pts.length - 2;
    k.waiting = links[pick].cross ? .001 : 0;
    if (!links[pick].cross && Math.random() < .08) k.stand = 2 + Math.random() * 8;
  }
  function stroll(k, dt, px, pz) {
    const L = links[k.link];
    if (k.stand > 0) { k.stand -= dt; return 0; }
    if (k.waiting > 0) {
      k.waiting += dt;
      if (k.waiting > (L.arm?.K.sig ? 32 : W.waitMax)) {                       // the road stays busy: go another way
        const at = k.dir > 0 ? L.a : L.b, other = spots[at].links.find((id) => id !== k.link && !links[id].cross);
        if (other !== undefined) { k.link = other; k.dir = links[other].a === at ? 1 : -1; k.at = k.dir > 0 ? 1 : links[other].pts.length - 2; k.waiting = 0; }
        else k.waiting = .001;
        return 0;
      }
      if (k.waiting < .6 || !safeToCross(k)) return 0;
      k.waiting = 0;
    }
    const to = L.pts[k.at], from = L.pts[k.at - k.dir];
    let tx = to.x, tz = to.z;
    // keep to the right, so two people can pass
    if (!L.cross && from) { const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1, ox = tx - dz / l * k.off, oz = tz + dx / l * k.off; if (free(ox, oz, .3) && paved(ox, oz)) { tx = ox; tz = oz; } }
    const dx = tx - k.x, dz = tz - k.z, d = Math.hypot(dx, dz);
    let v = k.v * (L.cross ? 1.2 : 1) * (k.hurry || 1);
    if (d > 1e-3) { const turn = Math.atan2(dx, dz) - k.h; k.h += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9); }
    if (!L.cross && (k.x + Math.sin(k.h) * 1.1 - px) ** 2 + (k.z + Math.cos(k.h) * 1.1 - pz) ** 2 < 1.2) { k.blocked = (k.blocked || 0) + dt; if (k.blocked < 3) return 0; k.dir = -k.dir; k.at += k.dir; k.blocked = 0; return 0; }
    k.blocked = 0;
    const go = Math.min(d, v * dt);
    if (d > 1e-3) step(k, k.x + dx / d * go, k.z + dz / d * go);
    if (d - go < .12) { k.at += k.dir; if (k.at < 0 || k.at >= L.pts.length) turnCorner(k); }
    return v;
  }
  function comeBack(k, dt) {
    const v = 1.5, T_ = k.trail;
    let t = k.goal;
    if (!t) { t = T_[T_.length - 1]; if (!t) { goHome(k); return 0; } }
    const dx = t.x - k.x, dz = t.z - k.z, d = Math.hypot(dx, dz), go = Math.min(d, v * dt);
    if (d > 1e-3) { k.h = Math.atan2(dx, dz); const clean = step(k, k.x + dx / d * go, k.z + dz / d * go); if (!clean) k.stuck += dt; }
    if (d - go < .15) {
      if (k.goal) { const P = k.goal, L = links[P.link], a = L.pts[P.i], b = L.pts[P.i + 1]; join(k, P.link, P.i, (b.x - a.x) * Math.sin(k.h) + (b.z - a.z) * Math.cos(k.h) >= 0 ? 1 : -1); T_.length = 0; }
      else { T_.pop(); if (!T_.length || T_.length % 6 === 0) { const trail = T_.length; goHome(k); if (!k.goal && !trail) { k.mode = 'return'; T_.push({ x: k.x, z: k.z }); } } }
    } else if (k.stuck > 1.5) { if (k.goal) { k.goal = null; k.stuck = 0; } else { T_.pop(); k.stuck = 0; } }
    return v;
  }
  function scrap(k, i, dt, px, pz) {
    const dx = px - k.x, dz = pz - k.z, d = Math.hypot(dx, dz);
    k.fight -= dt; k.h = Math.atan2(dx, dz); k.punchT -= dt;
    if (k.hitT >= 0 && (k.hitT -= dt) < 0 && d < 1.7) api.onFightBack?.(i);
    if (k.fight <= 0 || d > 8 || driving) { flee(k, 3, Math.atan2(-dx, -dz)); return 0; }
    if (d > 1.15) { step(k, k.x + dx / d * Math.min(d - 1.1, 2.2 * dt), k.z + dz / d * Math.min(d - 1.1, 2.2 * dt)); crumb(k); return 2.2; }
    if (k.punchT <= 0) { const hit = k.w.punch?.(); k.punchT = 1 + Math.random() * .7; k.hitT = hit && hit.hitAt < 1 ? hit.hitAt : .18; }
    return 0;
  }
  function walk(k, i, dt, px, pz, cam, threat) {
    // somebody the present streets have no place for waits out of sight
    if (k.idle || k.ground !== ground || (i >= crowd && Math.hypot(k.x - px, k.z - pz) > W.keep)) {
      if (i < crowd && !(k.later > performance.now()) && respawnWalker(k, px, pz, town && M.fresh ? 5 : W.near, W.keep - 5)) k.casts = undefined; else { k.idle = true; k.x = k.z = 1e5; k.w.object3D.visible = false; return; }
    }
    const away = Math.hypot(k.x - px, k.z - pz), d2 = (k.x - cam.x) ** 2 + (k.z - cam.z) ** 2;
    // left behind: move to a pavement near the player, out of sight
    if (away > W.keep && (away > W.keep + 20 || !inView(k.x, k.z)) && (!k.dead || away > 120)) { if (respawnWalker(k, px, pz, W.near, W.keep - 5)) return; }
    const seen = d2 < (mobile ? 5600 : 14400); k.w.object3D.visible = seen;
    if (k.down > 0 || k.dead) {
      k.down -= dt; k.w.update(dt, 0, d2 > 625, world);      // the ragdoll owns the position until they are up again
      k.x = k.w.object3D.position.x; k.z = k.w.object3D.position.z;
      if (k.dead) k.down = 1;
      else if (k.down <= 0 && !k.w.down) {
        k.down = 0; step(k, k.x, k.z); k.seenHp = k.hp;
        if (k.fighter && !driving && Math.hypot(k.x - px, k.z - pz) < 4) { k.mode = 'fight'; k.fight = 7; k.punchT = .4; k.hitT = -1; }
        else { k.mode = 'flee'; k.run = 6; k.h = Math.atan2(k.x - px, k.z - pz); }
      } else if (k.down <= 0) k.down = .1;
      return;
    }
    // punched: one in four squares up, the rest run
    if (k.hp < k.seenHp && !driving && away < 3) {
      if (k.fighter) { if (k.mode === 'walk') { k.trail.length = 0; crumb(k); } k.mode = 'fight'; k.fight = 7; k.run = 0; k.punchT = .5; k.hitT = -1; }
      else flee(k, 6, Math.atan2(k.x - px, k.z - pz));
    }
    k.seenHp = k.hp;
    if (threat && threat.v > 2.5) {
      const dx = k.x - threat.x, dz = k.z - threat.z, s = Math.sin(threat.h) * threat.d, c = Math.cos(threat.h) * threat.d, f = dx * s + dz * c, l = dx * c - dz * s;
      if (f > -2.2 && f < 2.5 && Math.abs(l) < (threat.w || 2) / 2 + .25) { if (api.onHit) api.onHit(i, threat.v); else knock(i, s * threat.v, c * threat.v); return; }
      if (threat.v > 4 && f > 0 && f < 4 + threat.v * .75 && Math.abs(l) < 2.1) { k.react += dt; if (k.react > .28) { const g = l < 0 ? -1 : 1; flee(k, .7, Math.atan2(c * g, -s * g)); } } else k.react = 0;   // jumps clear if there was time to see you
    } else k.react = 0;
    let v = 0;
    if (k.mode === 'flee') { v = W.run; k.run -= dt; run(k, v, dt); if (k.run <= 0) { k.run = 0; goHome(k); } }
    else if (k.mode === 'fight') v = scrap(k, i, dt, px, pz);
    else if (k.mode === 'return') v = comeBack(k, dt);
    else if (k.mode === 'act') v = api.act(k, dt);      // bystanders.js has them
    else v = stroll(k, dt, px, pz);
    if (!seen) return;
    k.w.setPose(k.x, k.z, k.h); k.owed = (k.owed || 0) + dt;
    // far away or behind you, a person is posed every second to fourth frame
    ball.center.set(k.x, .9, k.z); const every = framed && !frustum.intersectsSphere(ball) ? 4 : d2 > 2500 ? 3 : d2 > 625 ? 2 : 1;
    if (k.w.object3D.userData.rest = !!((k.tick = (k.tick || 0) + 1) % every) && every === 4) return;      // nobody sees them and nothing of them moved: main.js leaves the whole body where it is
    if (k.tick % every === 0) { k.w.update(k.owed, v, d2 > 625); k.owed = 0; }
  }

  /** the real cities: the same cars and people, on their streets while you are there */
  let first = null, tick = 0;
  function setMetro(metro) {
    first = ground = { spots, links, places, crowd: walkers.length }; crowd = walkers.length; for (const k of walkers) k.ground = first;
    if (makePedestrian) for (let i = walkers.length; i < (mobile ? METRO.walkersPhone : METRO.walkers); i++) Object.assign(addWalker(i), { idle: true, hp: 100, seenHp: 100, cash: 0, run: 0, down: 0, react: 0, fight: 0, dead: false, stuck: 0, trail: [], mode: 'walk', stand: 0 }).w.object3D.visible = false;
    M = createMetroLife({ scene, metro, city: world, mobile, cars, walkers, kit: { makeCar, setType, clear, steerSpeed, inView, release, you, paint: PAINT, livery: LIVERY, prepare } });
    api.metro = M;
  }

  const api = { /** a city is taken down: nobody may still remember its pavements. One leftover passer-by used to keep a whole city in memory, and a flight past ten cities kept them all */
    forget(C) { for (const k of walkers) if (k.ground?.C === C && k.ground !== ground) k.ground = null; },
    close, /** triangles of one type: close, near, middle, far */ async levels(id) { return [await close.ready(id), ...streetLevels(id, model).map((g) => (g ? g.index.count / 3 : null))]; }, /** your own car, drawn with the traffic while it stands far off */ own: null, setMetro, solid, cars, walkers, nodes, nearest, gap, crush, adopt, unadopt, race, harm, unharm, take, wreck, pack, knock, scare, spawnCar, route, onHit: null, onFightBack: null, act: (k) => { goHome(k); return 0; }, kit: { goHome, step, crumb, clearLine, paved, inView, flee }, pavements: { spots, links },
    update(dt, px, pz, cam, threat) {
      for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (c.extra && !c.spawned && Math.hypot(c.x - px, c.z - pz) > (town ? 230 : 170)) cars.splice(i, 1); }
      if (tick % 120 === 7 && cars.length < CAP - 8) for (const r of rare) if (Math.hypot(r[1] - px, r[2] - pz) > 220 && api.mine !== r[0] && !cars.some((c) => c.type === r[0] && !c.moving && !c.wreck)) stock(r);
      clock += dt; tick++; me.x = px; me.z = pz; camX = cam.x; camZ = cam.z; driving = !!threat && Math.abs(threat.x - px) + Math.abs(threat.z - pz) < .05;
      if (threat) { you.x = threat.x; you.z = threat.z; you.h = threat.h; you.wid = threat.w || 2; you.len = threat.len || 4.6; }
      if (M) {
        you.going = threat ? threat.v : 0; const was = ground; town = M.update(dt, px, pz); if (town && cam.y > 14) me.x = 1e6;      // up on a roof or in the air you are in nobody's way
        const S = town ? M.net : first; if (S !== was) { ({ spots, links, places } = S); ground = S; } crowd = town ? M.crowd : first.crowd;
      }
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i]; if (c.lost) { if (town || i % 4 === (tick & 3)) respawn(c, px, pz, T.spawnMin, T.spawnMax); if (c.lost) continue; } c.hit = Math.max(0, c.hit - dt); c.panic = Math.max(0, c.panic - dt);
        const d2 = (c.x - px) ** 2 + (c.z - pz) ** 2;
        if (c.bike && dt > 0) { const w = c.h - (c.h0 ?? c.h), rate = Math.atan2(Math.sin(w), Math.cos(w)) / dt; c.h0 = c.h; const want = c.moving ? THREE.MathUtils.clamp(-Math.atan(rate * c.v / 9.8) * 1.2, -.7, .7) : -.2; c.lean += (want - c.lean) * Math.min(1, dt * 6); if (c.moving) c.lay = 0; if (c.moving && c.hit > 2.3 && threat?.v > 5 && d2 < 20) spill(c, threat); }
        if (c.type === 'tank' && !c.wreck) { const want = c.aim ? Math.atan2(c.aim.x - c.x, c.aim.z - c.z) - c.h - c.turret : c.moving ? -c.turret : 0, off = Math.atan2(Math.sin(want), Math.cos(want)); c.turret += THREE.MathUtils.clamp(off, -1.1 * dt, 1.1 * dt); if (c.v > 1) for (const e of cars) if (e !== c && !e.squash && !e.armour) { const ex = e.x - c.x, ez = e.z - c.z, s = Math.sin(c.h), k = Math.cos(c.h); if (Math.abs(ex * s + ez * k) < 4.4 && Math.abs(ex * k - ez * s) < 2.2) e.crushed = true; } }
        if (c.v > .05 && d2 < 900) { const F = FLEET[c.type].wheels; c.roll = ((c.roll || 0) + c.v * dt / (F?.r || .35)) % 6.2831853; const w = c.h - (c.h1 ?? c.h), turn = Math.atan2(Math.sin(w), Math.cos(w)) / Math.max(.02, c.v * dt) * (c.len * .58); c.turnA = (c.turnA || 0) + (THREE.MathUtils.clamp(turn, -.6, .6) - (c.turnA || 0)) * Math.min(1, dt * 8); } c.h1 = c.h;
        if (c.path) follow(c, dt);
        else if (c.spawned) continue;
        else if (c.moving) {
          if (c.lane) { M.drive(c, dt); if (d2 > M.T.far ** 2 ? !c.seen : c.stuck > M.T.giveUp && !c.seen && d2 > 1600 || c.stuck > 70 && d2 > 1e4) respawn(c, px, pz); continue; }
          drive(c, dt);
          if (!c.seen && (d2 > T.far * T.far || (c.stuck > T.giveUp && d2 > 1600))) respawn(c, px, pz, T.spawnMin, T.spawnMax);
          else if (c.stuck > 45 && d2 > 4900) respawn(c, px, pz, T.spawnMin, T.spawnMax);
        } else if (c.left && d2 > T.far * T.far && !c.seen) { c.want = 11; if (c.wreck) { c.wreck = false; c.color = c.paint; c.pose = null; c.lift = 0; } c.hp = undefined; respawn(c, px, pz, T.spawnMin, T.spawnMax); }   // towed, then back in traffic
      }
      for (let i = 0; i < walkers.length; i++) walk(walkers[i], i, dt, px, pz, cam, threat);
    } };
  return api;
}
