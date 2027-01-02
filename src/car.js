// The player's car: licensed body (carmodel.js) + dynamics (physics.js) + live street reflections, contact shadow, tyre smoke.
import * as THREE from 'three';
import { helmOf } from './driver.js';
import { createCarPhysics, DRIVES, HANDLING } from './physics.js';
import { bikeKit, createStance } from './bikes.js';
import { BELT_LENGTH, BELT_X, ROAD_WHEELS, beltAt } from './oddities.js';
import { FLEET, KIN, PAINT_KEY, coupePicture, plateFor, plateNow, playerMaterials, streetGeometry } from './fleet.js';

for (const id in KIN) HANDLING[id] ||= { ...DRIVES[KIN[id]], mass: FLEET[id].tune.mass };      // the city cars drive like their nearest relative
const DEEPEST = .3, AXLES = ['FrontL', 'FrontR', 'RearL', 'RearR'];
const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

function blob() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const d = g.createImageData(128, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
    const u = Math.max(0, Math.abs(x / 127 - .5) * 2 - .52) / .48, v = Math.max(0, Math.abs(y / 255 - .5) * 2 - .68) / .32;
    d.data[(y * 128 + x) * 4 + 3] = 215 * Math.pow(Math.max(0, 1 - Math.hypot(u, v)), 1.7);
  }
  g.putImageData(d, 0, 0);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, toneMapped: false, color: 0 }));
  m.position.y = .02; m.renderOrder = 3; return m;
}

function makeSmoke() {
  const N = 48, pos = new Float32Array(N * 3), data = new Float32Array(N * 2), life = new Float32Array(N), vel = new Float32Array(N * 3); let next = 0, due = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('d', new THREE.BufferAttribute(data, 2));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 700 } },
    vertexShader: 'attribute vec2 d;varying float a;uniform float h;void main(){a=d.y;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=d.x*h/-p.z;}',
    fragmentShader: 'varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;float k=smoothstep(1.,0.,r);gl_FragColor=vec4(.74,.68,.62,a*k*k);}' });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 6; pts.userData.idle = () => !life.some((v) => v > 0);
  return { pts, update(dt, amount, x, y, z) {
    due += dt * amount * 60;
    while (due > 1) { due--; const i = next = (next + 1) % N; life[i] = 1; pos[i * 3] = x[i % 2]; pos[i * 3 + 1] = y + .1; pos[i * 3 + 2] = z[i % 2]; for (let k = 0; k < 3; k++) vel[i * 3 + k] = (Math.random() - .5) * 1.4; vel[i * 3 + 1] = .7 + Math.random() * .6; }
    for (let i = 0; i < N; i++) { if (life[i] <= 0) { data[i * 2 + 1] = 0; continue; } life[i] -= dt * .8; for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt; data[i * 2] = .5 + (1 - life[i]) * 2.2; data[i * 2 + 1] = Math.max(0, life[i]) * .3; }
    g.attributes.position.needsUpdate = g.attributes.d.needsUpdate = true;
  } };
}

// the licensed coupe keeps its merged meshes; its lamps are cut into left and right so one side can break
function coupeKit(model) {
  const lamps = [];
  for (const mesh of [...model.body.children]) {
    const name = Object.keys(model.mats).find((k) => model.mats[k] === mesh.material) || '';
    if (!/Headlight|Brakelight/.test(name)) continue;
    const g = mesh.geometry, P = g.attributes.position, I = g.index, halves = [[], []];
    for (let t = 0; t < I.count; t += 3) { const x = P.getX(I.getX(t)) + P.getX(I.getX(t + 1)) + P.getX(I.getX(t + 2)); halves[x > 0 ? 0 : 1].push(I.getX(t), I.getX(t + 1), I.getX(t + 2)); }
    halves.forEach((list, side) => {
      if (!list.length) return;
      const part = new THREE.BufferGeometry(); for (const k in g.attributes) part.setAttribute(k, g.attributes[k]); part.setIndex(list);
      const m = new THREE.Mesh(part, mesh.material); m.receiveShadow = true; model.body.add(m); lamps.push({ mesh: m, mat: mesh.material, front: /Head/.test(name), side: side ? -1 : 1 });
    });
    model.body.remove(mesh);
  }
  // the asset is not cut into panels: these are taken out of its skin by where they sit
  for (const m of model.body.children) { const k = Object.keys(model.mats).find((q) => model.mats[q] === m.material) || '';
    if (/Glass/.test(k)) carve(m, (c, n) => (Math.abs(c.x) > .92 && c.y > .88 ? '' : pane(c, n)));
    else if (/Paint|Mirror/.test(k)) carve(m, (c, n) => (Math.abs(c.x) > .925 && c.y > .885 && c.z > -.05 && c.z < .3 ? (c.x > 0 ? 'mirrorL' : 'mirrorR') : /Mirror/.test(k) ? '' : /Paint 1/.test(k) && c.z > 1.12 && c.z < 1.86 && Math.abs(c.x) < .62 && c.y > .55 && n.y > .5 ? 'bonnet' : /Paint 1/.test(k) && c.z > 1.8 && c.y < .56 ? 'bumperF' : /Paint 2/.test(k) && c.z < -1.94 ? 'bumperR' : '')); }
  { const tub = new THREE.Mesh(new THREE.BoxGeometry(1.24, .3, .74).translate(0, .42, 1.48), new THREE.MeshStandardMaterial({ color: '#141517', roughness: .8 })), block = new THREE.Mesh(new THREE.BoxGeometry(.5, .16, .44).translate(0, .6, 1.46), model.mats['Rim fleet'] || tub.material), beam = new THREE.Mesh(new THREE.BoxGeometry(1.5, .3, .1).translate(0, .36, 1.78), tub.material); tub.name = 'under'; for (const m of [tub, block, beam]) { m.visible = false; model.body.add(m); } model.body.userData.under = [tub, block, beam]; }
  const wheels = AXLES.map((k) => { const w = model.wheels[k]; return { pivot: w.pivot, spin: w.spin, y: w.pivot.position.y }; });
  return { body: model.body, extra: [model.steer, model.shadow], wheels, lamps, helm: helmOf(model.steer, model.turn, { axis: 'y' }), turn: (a) => { model.turn.rotation.y = -a; }, eye: [model.driverX, .99, .3], length: model.size.z, width: 2.0, blob: [1, 1], axle: { x: .95, back: -1.55, pipe: -1.1, pipeY: .85 } };
}

// Pieces that can break or come off stay inside the merged meshes as runs of their index list, so a whole car costs no extra draws.
// Taking one off folds its run to nothing and shows the same triangles as a mesh of their own.
function runs(mesh, list) {      // list: [part name or '', index array]
  const all = [], parts = {}; for (const [n, a] of list) { if (n) parts[n] = [all.length, a.length]; for (const v of a) all.push(v); }
  mesh.geometry.setIndex(all); mesh.userData.parts = parts;
}
function carve(mesh, pick) {      // pick(centre, normal) names the part a triangle belongs to
  const g = mesh.geometry, P = g.attributes.position, I = g.index, by = new Map([['', []]]), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let t = 0; t < I.count; t += 3) { const i = I.getX(t), j = I.getX(t + 1), k = I.getX(t + 2); a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, j); c.fromBufferAttribute(P, k); m.copy(a).add(b).add(c).divideScalar(3); n.copy(b).sub(a).cross(c.sub(a)).normalize(); const w = pick(m, n) || ''; if (!by.has(w)) by.set(w, []); by.get(w).push(i, j, k); }
  runs(mesh, [...by]);
}
const pane = (m, n) => (Math.abs(n.x) > .62 ? (m.x > 0 ? 'glassL' : 'glassR') : m.z > 0 ? 'glassF' : 'glassB');
// meshes of one material built as key@part become one mesh
function gather(geo) {
  const by = {}; for (const key in geo) { const [k, part = ''] = key.split('@'); (by[k] ||= []).push([part, geo[key]]); }
  for (const k in by) { const L = by[k]; if (L.length === 1 && !L[0][0]) { by[k] = [L[0][1], null]; continue; }
    const G = new THREE.BufferGeometry(), list = []; let n = 0; for (const [part, g] of L) { list.push([part, Array.from(g.index.array, (i) => i + n)]); n += g.attributes.position.count; }
    for (const at in L[0][1].attributes) { const s = L[0][1].attributes[at].itemSize, A = new Float32Array(n * s); let o = 0; for (const [, g] of L) { A.set(g.attributes[at].array, o); o += g.attributes[at].array.length; } G.setAttribute(at, new THREE.BufferAttribute(A, s)); } by[k] = [G, list]; }
  return by;
}

function fleetKit(id, mats) {
  const F = FLEET[id], built = F.build('player'), W = F.wheels, lamps = [];
  const meshes = (geo, into, lampList) => {
    for (const key in geo) {
      const kind = key.split('_')[0], m = new THREE.Mesh(geo[key], mats[kind]); m.receiveShadow = true; if (kind === 'glass') m.renderOrder = 5; else if (kind === 'decal' || kind === 'glow' || kind === 'plate') m.renderOrder = 4; into.add(m);
      if (lampList && (kind === 'head' || kind === 'tail')) lampList.push({ mesh: m, mat: mats[kind], front: kind === 'head', side: key.endsWith('_l') ? 1 : -1 });
    }
    return into;
  };
  const whole = gather(built.geo), body = meshes(Object.fromEntries(Object.entries(whole).map(([k, v]) => [k, v[0]])), new THREE.Group(), lamps), steer = new THREE.Group(), turn = meshes(built.steer || {}, new THREE.Group());
  Object.values(whole).forEach(([, list], i) => { if (list) runs(body.children[i], list); }); for (const m of body.children) if (m.material === mats.glass) carve(m, pane);
  steer.position.set(F.eye[0], F.eye[1] - .36, F.eye[2] + .46); steer.rotation.x = .32; steer.add(turn); if (built.steerAt) steer.position.fromArray(built.steerAt);
  const cast = streetGeometry(Object.entries(F.build('caster').geo)); cast.translate(0, -.7, 0).scale(.955, .95, .975).translate(0, .69, 0);   // a little inside the skin, so the coarse shape does not shade the fine one
  const shadow = new THREE.Mesh(cast, shadowOnly); shadow.castShadow = true;
  const wheels = AXLES.map((k, i) => {
    const pivot = new THREE.Group(), spin = meshes(built.wheel[i > 1 && built.wheel[2] ? 2 + (i & 1) : i & 1], new THREE.Group()); pivot.add(spin); meshes(built.brake[i & 1], pivot); pivot.position.set((i & 1 ? -1 : 1) * (i > 1 && W.xb !== undefined ? W.xb : W.x), W.r, i < 2 ? W.f : W.b); if (i > 1 && W.rb) pivot.position.y = W.rb;
    return { pivot, spin, y: pivot.position.y };
  });
  // the speed needle turns about its pin: 240 km/h over three quarters of a turn
  const N = built.needle; let needle = null; if (N) { needle = new THREE.Mesh(new THREE.BoxGeometry(.0034, N.r, .002).translate(0, N.r * .42, 0), mats.needle); needle.position.fromArray(N.at); body.add(needle); }
  const dial = (v) => { if (needle) needle.rotation.z = (Math.min(1, Math.abs(v) * 3.6 / 240) * 1.5 - .75) * Math.PI; };
  // a wing on two struts: flush at rest, up with speed, tipped forward as an air brake
  let wing = null; if (built.wing) { wing = meshes(built.wing, new THREE.Group()); wing.position.set(0, built.wingAt[0], built.wingAt[1]); wing.rotation.order = 'XYZ'; const strut = new THREE.Mesh(new THREE.BoxGeometry(.03, .5, .07).translate(0, -.25, 0), mats.rim); for (const s of [-1, 1]) { const q = strut.clone(); q.position.x = s * .42; wing.add(q); } wing.userData.y = built.wingAt[0]; body.userData.wing = wing; }
  // whoever sits in the open: seen only while the car is driven
  let head = null; if (built.driver) { head = meshes(built.driver, new THREE.Group()); body.userData.driver = head; }
  const more = built.turret ? tankKit(built, F, mats, meshes) : null;
  return { body, wing, head, ...(more || {}), extra: [steer, shadow, ...(wing ? [wing] : []), ...(head ? [head] : []), ...(more ? more.parts : [])], wheels, lamps, dial, helm: built.steerR ? helmOf(steer, turn, { R: built.steerR }) : null, turn: (a) => { turn.rotation.z = a; }, eye: F.eye, tall: F.size.y, length: F.size.z, width: F.size.x - .04, blob: [F.size.x / 2.0, F.size.z / 4.6], axle: { x: W.x, back: W.b, pipe: F.size.z / 2 - .7, pipeY: id === 'van' ? 1.1 : .95 } };
}

// the turret turns on its ring; the track shoes run round the belt and the road wheels turn with them, each side at its own speed
function tankKit(built, F, mats, meshes) {
  const turret = meshes(built.turret, new THREE.Group()), parts = [turret], N = Math.round(BELT_LENGTH / .2), D = new THREE.Object3D(), at = [0, 0, 0], tracks = []; turret.position.fromArray(built.turretAt);
  for (const s of [1, -1]) { const many = (geo, n) => Object.entries(geo).map(([k, g]) => { const m = new THREE.InstancedMesh(g, mats[k.split('_')[0]], n); m.frustumCulled = false; m.receiveShadow = true; parts.push(m); return m; }); tracks.push({ s, links: many(s > 0 ? built.link : Object.fromEntries(Object.entries(built.link)), N), roads: many(built.roads[s > 0 ? 0 : 1], 6), run: NaN }); }
  const roll = (left, right) => { for (const t of tracks) { const run = t.s > 0 ? left : right; if (run === t.run) continue; t.run = run;
    for (let i = 0; i < N; i++) { beltAt(-run + i * BELT_LENGTH / N, at); D.position.set(t.s * BELT_X, at[1], at[0]); D.rotation.set(at[2] + Math.PI, 0, 0); D.updateMatrix(); for (const m of t.links) m.setMatrixAt(i, D.matrix); } for (const m of t.links) m.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 6; i++) { D.position.set(t.s * BELT_X, .37, ROAD_WHEELS[i]); D.rotation.set(run / .33, 0, 0); D.updateMatrix(); for (const m of t.roads) m.setMatrixAt(i, D.matrix); } for (const m of t.roads) m.instanceMatrix.needsUpdate = true; } };
  roll(0, 0); return { turret, turretZ: built.turretAt[2], roll, parts, muzzle: F.odd.muzzle };
}

export function createCar(model) {
  const object3D = new THREE.Group(), sprung = new THREE.Group(), phys = createCarPhysics(), state = phys.state, shade = blob();
  object3D.add(sprung, shade);
  const M = model.mats, F = playerMaterials(M.Glass);
  for (const k in M) if (/Paint 1/.test(k)) { M[k].onBeforeCompile = F.paint.onBeforeCompile; M[k].customProgramCacheKey = F.paint.customProgramCacheKey; }   // same flake, lacquer and dust as the rest
  { const m = new THREE.Mesh(coupePicture('sport', [.158, .7, .988], [-.176, .7, .988], [.138, .775, 1.03], [-.156, .775, 1.03]), F.glow); m.renderOrder = 4; model.body.add(m);
    const plate = new THREE.Mesh(coupePicture('plate', [.2, .45, -2.19], [-.2, .45, -2.19], [.2, .65, -2.19], [-.2, .65, -2.19]), F.plate); plate.renderOrder = 4; model.body.add(plate); }
  Object.assign(M, { [PAINT_KEY]: F.paint, 'Rim fleet': F.rim, 'Livery fleet': F.livery, 'Headlight fleet': F.head, 'Brakelight fleet': F.tail });   // so paint, reflections and lamps treat them like the coupe's
  const recent = [], kits = { coupe: coupeKit(model) }, eye = new THREE.Vector3();
  const stance = createStance(); let rider = null, ridden = false, kit = null, type = '', ail = 0, lights = false, siren = false, clock = 0, seen = 0, horn = false;
  const hx = [0, 0], hz = [0, 0], fume = makeSmoke(), smoke = makeSmoke(), sx = [0, 0], sz = [0, 0];
  const find = (re) => Object.keys(M).filter((k) => re.test(k)).map((k) => M[k]), head = find(/Headlight/), tail = find(/Brakelight/);

  function apply(braking) {
    if (!api?.held) { object3D.position.set(state.x, state.y || 0, state.z); object3D.rotation.set(0, state.h, 0); }
    if (kit.bike) stance.apply(sprung, kit, state); else sprung.rotation.set(state.pitch, 0, state.roll); shade.position.y = .02 + Math.min(...state.wheels.map((w) => w.drop || 0));   // tyres and shadow stay on the road while the body moves
    shade.visible = !state.air || state.air < .15;
    if (!kit.bike) for (let i = 0; i < 4; i++) { const w = kit.wheels[i], s = state.wheels[i]; w.pivot.position.y = w.y + THREE.MathUtils.clamp(s.drop || 0, -.16, .13); w.pivot.rotation.y = i < 2 ? state.steer : 0; w.spin.rotation.x = s.spin; }
    kit.dial?.(state.speed); if (kit.wing) { const w = kit.wing, up = THREE.MathUtils.clamp((Math.abs(state.speed) - 14) / 14, 0, 1), brake = braking && Math.abs(state.speed) > 12 ? 1 : 0; w.userData.k = (w.userData.k || 0) + (Math.max(up, brake) - (w.userData.k || 0)) * .08; w.userData.b = (w.userData.b || 0) + (brake - (w.userData.b || 0)) * .16; w.position.y = w.userData.y + w.userData.k * .17; w.rotation.x = w.userData.k * .14 + w.userData.b * .75; }
    kit.turn(-state.steer * 5);                   // about 14:1 rack
    for (const m of head) m.emissiveIntensity = lights ? 5 : .3;
    for (const m of tail) m.emissiveIntensity = braking ? 7 : lights ? 1.8 : .25;
    const phase = Math.sin(clock * 13) > 0; F.red.emissiveIntensity = siren && phase ? 7 : .15; F.blue.emissiveIntensity = siren && !phase ? 7 : .15;
  }

  /* ---------- damage: move vertices, keep the originals so repair() can put them back */
  function keep(g) {
    if (g.userData.orig) return;
    const P = g.attributes.position, N = g.attributes.normal, n = new Float32Array(N.count * 3);
    for (let i = 0; i < N.count; i++) { n[i * 3] = N.getX(i); n[i * 3 + 1] = N.getY(i); n[i * 3 + 2] = N.getZ(i); }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.userData.orig = P.array.slice(); g.userData.norm = n.slice();
  }
  // force 0..1; the point is in car space (+x left, +z forward)
  const away = new Set();
  // the piece as a mesh group of its own, in car space; made once per car type and piece
  function piece(name) {
    kit.pieces ||= {}; if (kit.pieces[name] !== undefined) return kit.pieces[name];
    const G = new THREE.Group(), box = new THREE.Box3(), v = new THREE.Vector3(); let n = 0;
    for (const m of kit.body.children) { const r = m.userData.parts?.[name]; if (!r) continue; keep(m.geometry); const g = new THREE.BufferGeometry(), idx = m.geometry.index.array.slice(r[0], r[0] + r[1]); for (const k in m.geometry.attributes) g.setAttribute(k, m.geometry.attributes[k]); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.userData.base = m;
      for (const i of idx) box.expandByPoint(v.fromBufferAttribute(g.attributes.position, i)); n++; const q = new THREE.Mesh(g, m.material); q.renderOrder = m.renderOrder; q.frustumCulled = false; q.castShadow = !/glass/.test(name); G.add(q); if (m.material === F.paint || m.material === F.livery || /Paint 1/.test(m.material.name)) { const u = new THREE.Mesh(g, F.under); u.frustumCulled = false; G.add(u); } }
    G.userData.box = box; return kit.pieces[name] = n ? G : null;
  }
  function takeOff(name) { if (away.has(name)) return null; const G = piece(name); if (!G) return null; away.add(name); for (const m of kit.body.children) { const r = m.userData.parts?.[name]; if (r) { m.geometry.index.array.fill(0, r[0], r[0] + r[1]); m.geometry.index.needsUpdate = true; } } if (kit.body.userData.under && /bonnet|bumperF/.test(name)) for (const m of kit.body.userData.under) m.visible = true; return G; }
  function putBack(name) { if (!away.delete(name)) return; for (const q of kit.pieces[name].children) { const m = q.geometry.userData.base, r = m.userData.parts[name]; m.geometry.index.array.set(q.geometry.index.array, r[0]); m.geometry.index.needsUpdate = true; } kit.pieces[name].removeFromParent(); if (kit.body.userData.under) for (const m of kit.body.userData.under) m.visible = away.has('bonnet') || away.has('bumperF'); }
  function lamp(front, side, broken = true) { let hit = false; for (const l of kit.lamps) if (l.front === front && (l.side === side || !side)) { if (broken && l.mesh.material !== F.broken) hit = true; l.mesh.material = broken ? F.broken : l.mat; } return hit; }
  function dent(localX, localZ, force = .5) {
    if (kit.bike) force *= .35; if (kit.turret) force *= .2;
    const hw = kit.width / 2, hl = kit.length / 2, f = THREE.MathUtils.clamp(force, 0, 1); if (f <= 0) return;
    const cx = THREE.MathUtils.clamp(localX, -hw, hw), cz = THREE.MathUtils.clamp(localZ, -hl, hl), cy = .74, R = .55 + f * .65, depth = .09 + f * .2;
    const endOn = Math.abs(cz) / hl >= Math.abs(cx) / hw, dx = endOn ? -cx / hw * .25 : -Math.sign(cx), dz = endOn ? -Math.sign(cz) : -cz / hl * .25;
    const done = new Set();
    for (const mesh of kit.body.children) {
      const g = mesh.geometry, P = g.attributes.position; if (done.has(P)) continue; done.add(P);
      let touched = false;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), d = Math.hypot(x - cx, (y - cy) * .8, z - cz); if (d >= R) continue;
        if (!touched) { keep(g); touched = true; }
        const o = g.userData.orig, k = (1 - d / R) ** 1.4, ripple = .7 + .3 * Math.sin(x * 19 + y * 13) * Math.sin(z * 17 + y * 11), move = depth * k * ripple;   // by position, so shared edges stay together
        let nx = x + dx * move, ny = y - move * .3 * Math.sin(x * 9 + z * 7), nz = z + dz * move;
        const ex = nx - o[i * 3], ey = ny - o[i * 3 + 1], ez = nz - o[i * 3 + 2], e = Math.hypot(ex, ey, ez);
        if (e > DEEPEST) { nx = o[i * 3] + ex / e * DEEPEST; ny = o[i * 3 + 1] + ey / e * DEEPEST; nz = o[i * 3 + 2] + ez / e * DEEPEST; }
        P.setXYZ(i, nx, ny, nz);
      }
      if (!touched) continue;
      P.needsUpdate = true;
    }
    // fresh normals only where the metal actually moved
    const fresh = new THREE.BufferGeometry(), seenAttr = new Set();
    for (const mesh of kit.body.children) {
      const g = mesh.geometry, P = g.attributes.position, o = g.userData.orig; if (!o || seenAttr.has(P)) continue; seenAttr.add(P);
      fresh.setAttribute('position', P); fresh.setIndex(g.index); fresh.deleteAttribute('normal'); fresh.computeVertexNormals();
      const N = g.attributes.normal, n = fresh.attributes.normal;
      for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i) - o[i * 3], P.getY(i) - o[i * 3 + 1], P.getZ(i) - o[i * 3 + 2]) > .012 && (n.getX(i) || n.getY(i) || n.getZ(i))) N.setXYZ(i, n.getX(i), n.getY(i), n.getZ(i));
      N.needsUpdate = true;
    }
    if (f > .25 && Math.abs(cz) > hl - .7) for (const l of kit.lamps) if (l.front === cz > 0 && (l.side * cx > -.25 || f > .7)) l.mesh.material = F.broken;
    api?.onKnock?.(cx, cz, f);
  }
  function repair() {
    for (const name of [...away]) putBack(name);
    for (const mesh of kit.body.children) { const g = mesh.geometry; if (!g.userData.orig) continue; g.attributes.position.array.set(g.userData.orig); g.attributes.normal.array.set(g.userData.norm); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; }
    for (const l of kit.lamps) l.mesh.material = l.mat;
  }

  function setType(id) {
    if (!FLEET[id]) id = 'coupe'; { const k = plateNow.next; plateNow.next = undefined; plateNow.set(k ?? plateFor('', id, id.length)); }
    if (id === type) { repair(); api?.onFresh?.(); return; }
    if (kit) { repair(); sprung.remove(kit.body, ...kit.extra); for (const w of kit.wheels) object3D.remove(w.pivot); }
    type = id; kit = kits[id] || (kits[id] = FLEET[id].bike ? bikeKit(id, F) : fleetKit(id, F)); repair();
    // four cars you drove are kept ready; the one before that gives its memory back
    if (id !== 'coupe') { const i = recent.indexOf(id); if (i >= 0) recent.splice(i, 1); recent.push(id); if (recent.length > 4) { const old = kits[recent[0]]; delete kits[recent.shift()]; for (const o of [old.body, ...old.extra, ...old.wheels.map((w) => w.pivot), ...Object.values(old.pieces || {})]) o?.traverse((m) => { m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); }); } }
    sprung.add(kit.body, ...kit.extra); for (const w of kit.wheels) object3D.add(w.pivot);
    shade.scale.set(kit.blob[0], 1, kit.blob[1]); eye.fromArray(kit.eye); siren = false; sprung.position.set(0, 0, 0); sprung.rotation.order = kit.bike ? 'ZXY' : 'XYZ'; stance.reset();
    const W = FLEET[id].wheels;
    phys.tune({ type: id, halfL: kit.length / 2, halfW: kit.width / 2, ...(W && { front: W.f, rear: W.b, track: (W.x || W.xb) * 2, wheelRadius: W.r }) });   // how each type drives: HANDLING in physics.js
    phys.reset(state.x, state.z, state.h); seen = state.hits; apply(false); api?.onFresh?.();
  }

  // Real reflections: the street around the car is rendered into a small cube, one face per frame, then filtered for the paint.
  let cube = null, cam = null, pm = null, face = 0, env = null, wait = 0;
  const glassOf = (renderer, size, far) => { if (!cube) { cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false }); cam = new THREE.CubeCamera(.6, far, cube); cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); pm = new THREE.PMREMGenerator(renderer); } };
  function reflect(renderer, scene, hide, size, far = 420) {
    glassOf(renderer, size, far); if (wait-- > 0) return;
    if (face === 0) { cam.position.set(state.x, 1.15, state.z); cam.updateMatrixWorld(true); }
    const vis = object3D.visible, seat = rider?.visible, auto = renderer.shadowMap.autoUpdate, rt = renderer.getRenderTarget(), tm = renderer.toneMapping;
    object3D.visible = false; if (rider) rider.visible = false; for (const o of hide) if (o) o.__v = o.visible, o.visible = false;
    renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(cube, face); renderer.clear(); renderer.render(scene, cam.children[face]);
    renderer.setRenderTarget(rt); renderer.toneMapping = tm; renderer.shadowMap.autoUpdate = auto;
    object3D.visible = vis; if (rider) rider.visible = seat; for (const o of hide) if (o) o.visible = o.__v;
    if (++face === 6) {
      face = 0; wait = Math.abs(state.speed) > .5 ? (size < 200 ? 14 : 4) : 40;
      env = pm.fromCubemap(cube.texture, env);      // same target every time: no new graphics memory while driving
      for (const k in M) { if (/Paint|Glass|Rim|Mirror|Livery/.test(k)) { M[k].envMap = env.texture; M[k].envMapIntensity = 1; } }
    }
  }
  /** behind the loading screen: whatever shows now is drawn once into the reflection as well. To the graphics chip that is another kind of picture, and it prepares every material for it anew: half a second in the first street of a city */
  function mirror(renderer, scene, size, far) {
    glassOf(renderer, size, far); const auto = renderer.shadowMap.autoUpdate, rt = renderer.getRenderTarget(), tm = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
    try { renderer.setRenderTarget(cube, 0); renderer.render(scene, cam.children[0]); } finally { renderer.setRenderTarget(rt); renderer.toneMapping = tm; renderer.shadowMap.autoUpdate = auto; face = 0; }
  }
  // dirt comes with the metres, twenty times faster off the road; wading rinses it off, rain slowly
  function soil(dt, world) {
    const at = world?.surfaceAt?.(state.x, state.z), wet = world?.isWater?.(state.x, state.z), v = Math.abs(state.speed), g = F.grime; if (wet) { g.value = Math.max(0, g.value - dt * (.12 + v * .03)); return; }
    if (v > .5 && !state.air) { const off = at === 'sand' || at === 'grass' || at === 'soil' || at === 'dirt'; if (off || g.value < .4) g.value = Math.min(1, g.value + v * dt * (off ? 1 / 900 : 1 / 14000)); }
    if (api.rain > .1) g.value = Math.max(0, g.value - dt * .006 * api.rain);
  }
  let api = null; setType('coupe');
  return api = {
    object3D, sprung, stance, state, get kit() { return kit; }, get bike() { return !!kit.bike; }, set rider(o) { rider = o; ridden = !!o; }, set driven(on) { if (kit.head && !on) kit.head.visible = false; },
    /** road dirt, 0 washed .. 1 filthy */ get dirt() { return F.grime.value; }, set dirt(v) { F.grime.value = THREE.MathUtils.clamp(v, 0, 1); }, rain: 0,
    fall(side = 1) { if (kit.bike) stance.reset(1, side); }, get fallen() { return !!(kit.bike && stance.down); }, stand() { stance.reset(); },
    reflect, mirror, eye, setType, dent, repair() { repair(); F.grime.value = 0; api.onFresh?.(); }, takeOff, putBack, lamp, flats: phys.flats, materials: F,
    onHit: null, onKnock: null, onFresh: null, onMoved: null, held: false,      // held: something else moves the body for now (tumbling, or afloat)
    get type() { return type; }, get length() { return kit.length; }, get width() { return kit.width; },
    get horn() { return horn; }, set horn(v) { horn = !!v; },
    siren(on) { siren = !!on && (type === 'police' || type === 'medic'); apply(false); }, get sirenOn() { return siren; },
    update(dt, c, world) {
      clock += dt; if (!api.held) phys.step(dt, c, world); soil(dt, world); if (kit.bike) stance.update(dt, state, c, kit, ridden); const sh = Math.sin(state.h), ch = Math.cos(state.h), A = kit.axle;
      if (state.hits !== seen) { seen = state.hits; api.onHit?.(state.impact.x, state.impact.z, state.impact.speed); dent(state.impact.x, state.impact.z, Math.min(1, (state.impact.speed - 2) / 14)); }
      for (let i = 0; i < 2; i++) { const s = i ? A.x : -A.x; sx[i] = state.x + sh * A.back + ch * s; sz[i] = state.z + ch * A.back - sh * s; }
      smoke.update(dt, Math.max(0, (state.slide || 0) - .25), sx, state.y || 0, sz);
      hx[0] = hx[1] = state.x + sh * A.pipe; hz[0] = hz[1] = state.z + ch * A.pipe; fume.update(dt, ail * .45, hx, A.pipeY, hz);
      apply(c.throttle < -.05 && state.speed > .5 || c.handbrake && Math.abs(state.speed) > .5);
    },
    setPose(x, z, h) { api.onMoved?.(); phys.reset(x, z, h); stance.reset(); apply(false); },
    doorPosition() { const s = Math.sin(state.h), c = Math.cos(state.h), o = kit.width / 2 + .65; return new THREE.Vector3(state.x + c * o, 0, state.z - s * o); },
    // running into street furniture dents the end that met it
    bump(loss) { if (loss > 1) dent((Math.random() - .5) * 1.2, Math.sign(state.speed || 1) * kit.length / 2, (loss - .8) / 6); phys.bump(loss); },
    paint(c) { for (const k in M) if (/Paint 1/.test(k)) M[k].color.set(c); const dark = Math.max(M[PAINT_KEY].color.r, M[PAINT_KEY].color.g, M[PAINT_KEY].color.b) < .03; F.livery.color.set(dark ? '#1a1816' : '#ffffff'); }, get color() { for (const k in M) if (/Paint 1/.test(k)) return '#' + M[k].color.getHexString(); },
    setLights(on) { lights = !!on; apply(false); },
    set ail(v) { ail = v; }, smoke: new THREE.Group().add(smoke.pts, fume.pts),
  };
}
