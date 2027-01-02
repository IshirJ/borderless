// SMOOTH - what keeps the frames even. docs/SMOOTH.md says why each part is here.
import * as THREE from 'three';

/** two objects with the same answer are drawn by the same shaders: what three.js looks at when it picks one, apart from the lights */
export function shaderKind(o) {
  const g = o.geometry?.attributes || {}, m = o.geometry?.morphAttributes || {};
  return [].concat(o.material).map((q) => q.uuid).join() + o.type + !!o.isSkinnedMesh + !!o.isInstancedMesh + !!o.isBatchedMesh + !!o.castShadow + !!o.receiveShadow + !!o.instanceColor + !!o.instancingColor + (o.customDepthMaterial?.uuid || '') + Object.keys(g).sort().join() + (g.color?.itemSize || 0) + (m.position?.length || 0);
}

/** The sun has two shadow pictures: the ground round you and the ground beyond. The far one covers four times the area, holds most of the work and changes slowly:
    what stands still stays right in an old one, so it is drawn every third frame; at once after a jump or a quick turn. Returns turn(camera), called once a frame before drawing; turn(null) draws both. */
export function shareShadow(sun) {
  const s = sun.shadow, both = s.updateMatrices, count = s.getViewportCount, keep = new THREE.Matrix4(), edge = new THREE.Vector4(), at = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(), d = new THREE.Vector3(); let full = true, age = 0;
  s.getViewportCount = function () { return full ? count.call(s) : 1; };
  s.updateMatrices = function (light, camera) { if (full) return both.call(s, light, camera); keep.copy(s._matrices[1]); edge.copy(s._cascadeData[1]); both.call(s, light, camera); s._matrices[1].copy(keep); s._cascadeData[1].copy(edge); };
  return (camera) => {
    const map = s.map; if (!map) return; if (camera) camera.getWorldDirection(d);
    full = !camera || ++age > 2 || at.distanceToSquared(camera.position) > 36 || d.dot(dir) < .9985;
    if (full) { age = 0; if (camera) { at.copy(camera.position); dir.copy(d); } else at.x = 1e9; }
    map.scissorTest = !full; map.scissor.set(0, 0, full ? map.width : map.width / 2, map.height);      // only the near half is wiped
  };
}

/** Cities, rooms and charts are built in many small steps with a rest in between: setTimeout(f, 0). Several steps could still fall between two frames.
    While you play, those rests are handed out here, after each frame is drawn, until the time left in it is used up: at least one a frame, never a pile. */
export function createSlices() {
  const real = globalThis.setTimeout.bind(globalThis), queue = [], post = new MessageChannel(); let on = false, seen = 0, until = 0, ran = 0, head = 0, watching = false, awake = false; const wake = () => { if (!awake) { awake = true; post.port2.postMessage(0); } };
  const one = () => { const [f, a] = queue[head++]; if (head === queue.length) queue.length = head = 0; ran++; f(...a); };
  post.port1.onmessage = () => { awake = false; if (!queue.length || (ran && performance.now() >= until)) return; try { one(); } finally { if (queue.length) wake(); } };
  // nobody is drawing (a hidden page, a test that steps by hand): carry on as before
  const watch = () => { if (!queue.length) { watching = false; return; } if (performance.now() - seen > 120) { ran = 0; until = performance.now() + 30; wake(); } real(watch, 60); };
  globalThis.setTimeout = (f, ms, ...a) => { if (!on || ms > 0 || typeof f !== 'function' || performance.now() - seen > 120) return real(f, ms, ...a); queue.push([f, a]); if (performance.now() < until) wake();      // work that waited for a file or a picture goes on in the same frame
    if (!watching) { watching = true; real(watch, 60); } return 0; };
  /** t0: when this frame began; least: ms it may take even if the frame is already full */
  return { start() { on = true; }, get waiting() { return queue.length - head; }, after(t0, least = 2) { seen = performance.now(); ran = 0; until = Math.max(seen + least, Math.min(t0 + 13, seen + 10)); if (queue.length) wake(); } };
}

/** Sharpness that follows the graphics chip. It drops a little after a tenth of a second of late frames, not after a whole second of them, and only if the picture
    is what was late: our own slow code is not helped by fewer pixels. Below the sharpness it starts with, it climbs back after a second of calm; above it, or near a height that failed twice, after four.
    On the way back a late frame only costs part of the calm, so a loading burst is soon made up. A height it could not hold twice is shut for a while, so it does not go up and down.
    calm (phones): a chip that is late even at the lowest sharpness, or gets too warm, is given an even 30 a second with good sharpness instead of 35 to 55 jumping about:
    skip(now) then says which screen beats to leave out. done: was the last picture finished by the beat that was left out? When nearly all are, for long enough, it goes back to 60. */
export function createPace({ min, max, start, apply, calm: phone = false, done = null }) {
  let k = start, usual = 8, failed = 0, shut = 0, late = 0, calm = 0, rest = 0, raised = 99, lid = max, lidT = 0, held = false, forget = 0, beat = 1 / 60, quick = 0, even = 0, low = 0; const set = (v) => { k = Math.min(max, Math.max(min, v)); apply(k); }, quickly = () => k < start - .01 && !(shut && k >= shut - .16);      // shut: a height that failed twice
  let steady = false, drawn = 0, hard = 0, room = 0, need = 8, since = 0;      // hard: how long it has been late at the bottom, room: seconds in which 60 would have been held, need: how many of them it takes
  const slow = () => { steady = true; beat = 1 / 30; lid = Math.min(max, start); late = low = hard = room = even = 0; need = since < 60 ? Math.min(120, need * 2) : 8; since = 0; set(start); };
  return {
    get scale() { return k; }, get beat() { return beat; }, get steady() { return steady; }, hold(v) { held = false; set(v); held = true; steady = false; beat = 1 / 60; },
    /** now: the time of this screen beat. true: leave it out */
    skip(now) {
      if (!steady || held) { drawn = now; return false; } if (now - drawn > 25) { drawn = now; return false; }
      if (done) { if (done()) { room += 1 / 30; if (room > need) { steady = false; beat = 1 / 60; lid = k; lidT = 20; late = calm = since = 0; } } else room = Math.max(0, room - .5); } return true;
    },
    /** raw: seconds since the last frame, own: ms of our code in it. Returns true if it is at its lowest and still late */
    tick(raw, own) {
      if (held || raw > .12 || raw <= 0) return false; rest -= raw; raised += raw; since += raw; if ((lidT -= raw) < 0) lid = steady ? Math.min(max, start) : max; if ((forget -= raw) < 0) failed = shut = 0;
      quick = raw < .0215 ? quick + 1 : 0; even = raw > .03 && raw < .037 ? even + 1 : 0; if (beat > .03 && quick > 30) { beat = 1 / 60; steady = false; }
      if (raw > beat * 1.29) {      // our code: far longer in it than usual, or most of the frame. Safari counts part of the drawing as our time, so long lateness still counts in the end
        const ours = own >= 12 && (own >= raw * 650 || own > usual * 1.5 + 4); late += ours ? .15 : 1; calm = ours || quickly() ? Math.max(0, calm - (ours ? .1 : 1)) : 0; if (k <= min + .01) hard += raw; }
      else { usual += (own - usual) * .02; calm += raw; late = Math.max(0, late - .075); hard = Math.max(0, hard - raw * .15); }      // one late frame in fourteen is already too many
      if (phone && !steady && hard > 1.5) { slow(); return false; }
      if (late >= 5 && rest <= 0) { late = 0; rest = .6;
        if (k <= min + .01) { if (even > 45 && beat < .03) { if (phone) slow(); else { beat = 1 / 30; lid = max; low = 0; set(start); } return false; } return ++low > 6; }      // fewer pixels did not help and every frame for a second and a half came at an even 30: the device is saving power. Give the sharpness back and keep to that beat. A few late frames are no proof: that used to bring back the full sharpness, and with it a real 30
        if (raised < 12) { if (Math.abs(k - failed) < .03) { lid = k - .05; lidT = 90; shut = k; } failed = k; forget = 150; } raised = 99; set(k - .15); }
      else if (calm > (quickly() ? 1.2 : 4) && k < lid - .01) { calm = 0; raised = 0; low = 0; set(Math.min(lid, k + .05)); }
      return false;
    },
  };
}

/** Has the graphics chip finished the last picture? mark() after drawing, done() when the page has its next turn */
export function createFence(renderer) {
  const gl = renderer.getContext(); let f = null;
  return { mark() { if (f) gl.deleteSync(f); f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }, done: () => !!f && gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED };
}

/** A person has eighty bones, and three.js asks each of them, three times a frame, whether it is something to draw. Bones are marked unseen unless something hangs on them;
    the skin still follows them. Returns look(scene): call it now and then, it finds people who have joined since. */
export function quietBones() {
  const add = THREE.Object3D.prototype.add, solid = (o) => !o.isBone || o.children.some(solid), mark = (b) => { let any = false; for (const c of b.children) any = (c.isBone ? mark(c) : true) || any; b.visible = any; return any; };
  THREE.Bone.prototype.add = function (...a) { add.apply(this, a); if (a.some((o) => o && solid(o))) for (let q = this; q?.isBone; q = q.parent) q.visible = true; return this; };
  const find = (o) => { for (const c of o.children) if (c.isBone) mark(c); else if (c.children.length) find(c); };
  return (scene, skip) => { for (const o of scene.children) if (o !== skip && o.children.length) find(o); };
}

/** What stands behind the big buildings. Round the camera there are 256 directions; for each one, and for a few distances, this keeps how steeply the roofs there rise.
    Something further away whose top stays under that line, all the way across, cannot be seen. look(eye, lists): lists of buildings { P: outline, lo, h, x0.. }. hides(box or sphere) */
export function createHorizon() {
  const N = 256, RING = [20, 35, 55, 80, 120, 180, 260, 400], R = RING.length, up = new Float32Array(N * R), K = N / (Math.PI * 2); let ex = 0, ey = 0, ez = 0, n = 0, near = [], nx = 1e9, nz = 0, sum = -1;
  const build = (b) => {
    if (b.lo > 1 || b.h < 7 || b.down || b.g?.gone || b.g?.sup || b.g?.cutAt || b.box?.dead) return; const P = b.P, cx = (b.x0 + b.x1) / 2 - ex, cz = (b.z0 + b.z1) / 2 - ez, r = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2, d0 = Math.hypot(cx, cz); if (d0 - r > 300 || d0 < r + .5) return;
    const a0 = Math.atan2(cz, cx); let lo = 9, hi = -9, far = 0;
    for (let i = 0; i < P.length; i++) { const x = P[i].x - ex, z = (P[i].y ?? P[i].z) - ez; let a = Math.atan2(z, x) - a0; if (a > Math.PI) a -= 6.2831853; else if (a < -Math.PI) a += 6.2831853; if (a < lo) lo = a; if (a > hi) hi = a; const d = x * x + z * z; if (d > far) far = d; }
    far = Math.sqrt(far); let ring = 0; while (ring < R && RING[ring] < far) ring++; if (ring === R) return; const rise = (b.h - .6 - ey) / far, from = Math.ceil((lo + a0) * K + .15), to = Math.floor((hi + a0) * K - .15);      // only directions it fills from side to side
    for (let i = from; i < to; i++) { const q = ((i % N) + N) % N * R + ring; if (up[q] < rise) up[q] = rise; } n++;
  };
  return {
    get count() { return n; },
    look(eye, lists) { ex = eye.x; ey = eye.y; ez = eye.z; n = 0; up.fill(-9); let all = 0; for (const L of lists) all += L.length;
      // a big city has thousands of parts: the ones in reach are picked again every 25 m
      if (all !== sum || (ex - nx) ** 2 + (ez - nz) ** 2 > 625) { sum = all; nx = ex; nz = ez; near.length = 0; const take = (b) => { if (b.lo <= 1 && b.h >= 7 && Math.hypot((b.x0 + b.x1) / 2 - ex, (b.z0 + b.z1) / 2 - ez) - Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 < 325) near.push(b); }; for (const L of lists) for (const b of L) if (b.parts) b.parts.forEach(take); else if (b.i !== undefined) take(b); }      // a city building without a number has a landmark in its place
      for (const b of near) build(b); for (let i = 0; i < N * R; i += R) for (let k = 1; k < R; k++) if (up[i + k] < up[i + k - 1]) up[i + k] = up[i + k - 1]; },
    hides(box, s) {
      const x = s.center.x - ex, z = s.center.z - ez, r = box ? Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2 : s.radius, bx = box ? (box.min.x + box.max.x) / 2 - ex : x, bz = box ? (box.min.z + box.max.z) / 2 - ez : z, d = Math.hypot(bx, bz), near = d - r; if (near < RING[0]) return false;
      const top = (box ? box.max.y : s.center.y + s.radius) - ey, rise = top / (top > 0 ? near : d + r); let ring = R - 1; while (RING[ring] > near) ring--;
      const a = Math.atan2(bz, bx), w = Math.asin(Math.min(1, r / d)), from = Math.floor((a - w) * K), to = Math.ceil((a + w) * K); for (let i = from; i < to; i++) if (up[((i % N) + N) % N * R + ring] <= rise) return false; return true;
    },
  };
}

/** The still parts of a city are asked about once per frame here, for the view and both shadow pictures together; three.js then only walks past what can matter.
    show(groups, camera, reach): before drawing. hide(): gives the groups all their parts back. What the view does not show may still throw a shadow into it, so shadows have a list of their own. */
export function createViewList(renderer, horizon) {
  const F = new THREE.Frustum(), pv = new THREE.Matrix4(), open = [], lists = new Map(), map = renderer.shadowMap, cast = map.render, box = new THREE.Box3(), still = (o) => { if (o.__still === undefined) { const e = o.matrixWorld.elements; o.__still = !o.matrixAutoUpdate && e[0] === 1 && e[5] === 1 && e[10] === 1 && !e[12] && !e[13] && !e[14] && !e[1] && !e[2]; } return o.__still; };
  // the shapes that only throw the shadows of cars and bikes paint nothing: they are kept on a layer the view does not draw, and brought out for the shadow pictures
  const ghosts = []; let sought = 0;
  map.render = function (...a) {
    if (ghosts.length < 2 && map.autoUpdate && sought-- <= 0) { sought = 120; ghosts.length = 0; for (const o of a[1].children) if (o.name === 'traffic shadow' || o.name === 'bike shadow') { o.layers.set(31); ghosts.push(o); } }
    for (let i = 0; i < open.length; i += 4) open[i].children = open[i + 3]; for (const o of ghosts) o.layers.set(0); for (const o of api.aside) o.layers.set(0);
    try { cast.apply(map, a); } finally { for (const o of ghosts) o.layers.set(31); for (const o of api.aside) o.layers.set(31); for (let i = 0; i < open.length; i += 4) open[i].children = open[i + 2]; } };
  // With four points a pixel Apple's chips work out the paint of a wall even where another one stands before it. Walls that have a bare twin (material.userData.first) are drawn bare first
  const fronts = new WeakMap(), front = (o, m) => { let d = fronts.get(o); if (!d || d.geometry !== o.geometry) { d = new THREE.Mesh(o.geometry, m); d.name = 'first'; d.matrixAutoUpdate = d.matrixWorldAutoUpdate = d.frustumCulled = false; d.renderOrder = -5; fronts.set(o, d); } d.matrixWorld = o.matrixWorld; d.material = m; d.layers.mask = o.layers.mask; return d; };
  const api = {
    hidden: 0, seen: 0, occlude: true, aside: [],      // aside: left out of the view for this frame, but not of the shadows (createFewer)
    show(groups, camera, reach) {
      F.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const at = camera.position; api.hidden = api.seen = 0;
      for (const g of groups) { let L = lists.get(g); if (!L) lists.set(g, L = [[], []]); const [V, S] = L; V.length = S.length = 0;
        for (const o of g.children) { if (!o.visible) continue; if (o.isMesh && o.frustumCulled && !o.children.length && still(o)) { const s = o.boundingSphere || o.geometry.boundingSphere; if (s) {
          if (o.castShadow && s.center.distanceToSquared(at) < (reach + s.radius) ** 2) S.push(o);
          if (F.intersectsSphere(s)) { const b = o.isInstancedMesh ? o.boundingBox : o.geometry.boundingBox; if (b && !F.intersectsBox(b)) continue; if (api.occlude && horizon.hides(b, s)) api.hidden++; else { api.seen++; V.push(o); } } continue; } } V.push(o); S.push(o); }
        for (let i = 0, n = V.length; i < n; i++) { const o = V[i], m = o.material?.userData?.first; if (m) V.push(front(o, m)); }
        open.push(g, g.children, V, S); g.children = V; }
    },
    hide() { for (let i = 0; i < open.length; i += 4) open[i].children = open[i + 1]; open.length = 0; },
  }; return api;
}

/** Phones: leaves out of the view what cannot be seen in it, before three.js gets ready to draw it. An iPhone keeps about a hundred ways of drawing (shader, corners, blending) ready;
    a frame that needs more prepares all of them again, six milliseconds on an M1 (docs/SMOOTH.md). Pools of a few things (doors, birds, litter, cars far off) are never
    culled by three.js, since their things move: here each one is asked. Small things inside others are left out where they are under five points wide, and empty clouds of dust always.
    before(): in front of every picture. after(): puts them back */
export function createFewer(scene, camera, aside, deep, horizon) {
  const F = new THREE.Frustum(), pv = new THREE.Matrix4(), pools = [], small = [], folk = [], flats = [], clouds = [], bare = [], S = new THREE.Sphere(), M = new THREE.Matrix4(), HUGE = 1e6; let wait = 0;
  const seek = () => { pools.length = small.length = folk.length = flats.length = clouds.length = bare.length = 0;
    const pool = (o) => { if (o.isInstancedMesh && !o.frustumCulled && !o.isSkinnedMesh) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < HUGE) pools.push(o); } };
    const walk = (o) => { if (o.isSkinnedMesh) { if (o.bindMode !== 'detached') folk.push(o); } else if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) { if (o.material.colorWrite === false && o.castShadow) bare.push(o); else if (o.frustumCulled) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < 40) small.push(o); } } for (const q of o.children) walk(q); };
    for (const o of scene.children) { if (o.isPoints) { if (o.userData.idle) clouds.push(o); } else if (o.isMesh) pool(o); else if (!deep.includes(o) && !o.isLight) { walk(o); for (const q of o.children) if (q.isPoints && q.userData.idle) clouds.push(q); } }
    for (const g of deep) for (const o of g.children) if (o.name === 'metro outline') flats.push(o); else if (o.isMesh) pool(o); else if (/^(street|nature)$/.test(o.name)) for (const q of o.children) if (q.isMesh) pool(q); };
  const away = (o) => { if (o.visible && o.layers.mask === 1) { o.layers.set(31); aside.push(o); } };
  const api = {
    on: true, get count() { return aside.length; },
    before() {
      if (!api.on) return; if (--wait < 0) { wait = 90; seek(); } F.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const at = camera.position, wide = Math.tan(camera.fov * Math.PI / 360), tiny = .0045 * wide / .5;
      for (const o of clouds) if (o.userData.idle()) away(o); for (const o of bare) away(o);
      for (const o of small) { if (!o.visible) continue; const e = o.matrixWorld.elements, r = o.geometry.boundingSphere.radius, d = (e[12] - at.x) ** 2 + (e[13] - at.y) ** 2 + (e[14] - at.z) ** 2; if (d < 900) continue; if (r * r < d * tiny * tiny) { away(o); continue; } S.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (F.intersectsSphere(S) && horizon.hides(null, S)) away(o); }
      for (const o of folk) { if (!o.visible) continue; const e = o.matrixWorld.elements; S.center.set(e[12], e[13] + .9, e[14]); S.radius = 1.5; if (S.center.distanceToSquared(at) > 400 && horizon.hides(null, S)) away(o); }
      if (at.y < 12) for (const o of flats) { const s = o.geometry.boundingSphere; if (s && s.center.distanceTo(at) - s.radius > 400) away(o); }
      for (const o of pools) { const n = o.count; if (!o.visible || !n || n > 64) continue; const b = o.geometry.boundingSphere; let any = false; for (let i = 0; i < n && !any; i++) { o.getMatrixAt(i, M); S.copy(b).applyMatrix4(M); S.radius *= 1.15; S.radius += .1; if (o.matrixWorld.elements[12] || o.matrixWorld.elements[14]) S.applyMatrix4(o.matrixWorld); any = S.radius > S.center.distanceTo(at) * tiny * .4 && F.intersectsSphere(S) && !horizon.hides(null, S); } if (!any) away(o); }
    },
    after() { for (const o of aside) o.layers.set(0); aside.length = 0; },
  }; return api;
}
