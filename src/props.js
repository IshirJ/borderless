// Breakable street furniture. Costs nothing until hit: then the instance hides and one pooled body falls or flies.
import * as THREE from 'three';
// need = closing speed (m/s) to break, loss = speed the car gives up (m/s), hinge = topples from its base
const KIND = { boll: { need: 3, loss: 1.2, r: .13 }, bench: { need: 4, loss: 1.8, r: .5 }, para: { need: 2, loss: .4, r: .15 }, sig: { need: 7, loss: 3.4, r: .16, hinge: 1 }, lamp: { need: 8, loss: 4.2, r: .18, hinge: 1 },
  light: { need: 1.5, loss: .3, r: .25 }, loose: { need: 2.5, loss: .8, r: .4 }, heavy: { need: 5, loss: 2.6, r: .6 }, post: { need: 4, loss: 1.2, r: .1, hinge: 1 } };   // the last four come from street.js
const POOL = 26, LIFE = 16, BACK = 170;

export function createProps(scene, city) {
  const where = city.group.userData.where, cellSize = 16, grid = new Map(), key = (x, z) => Math.floor(x / cellSize) + ',' + Math.floor(z / cellSize);
  for (const p of city.props) { const k = key(p.x, p.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), broken = [], live = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), ax = new THREE.Vector3();
  // street.js draws its own things: it hides them and lends the shape
  const pool = Array.from({ length: POOL }, () => { const g = new THREE.Group(), m = [new THREE.Mesh(), new THREE.Mesh()]; g.add(...m); g.visible = false; for (const k of m) k.castShadow = true; scene.add(g); return { g, m, t: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3(), base: new THREE.Quaternion() }; });
  let next = 0;

  // sparks and chips
  const N = 90, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), a = new Float32Array(N); let pi = 0;
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('a', new THREE.BufferAttribute(a, 1));
  const chips = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute float a;varying float f;void main(){f=a;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=a>0.?clamp(46./-p.z,1.5,9.):0.;}', fragmentShader: 'varying float f;void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(mix(vec3(.55,.42,.3),vec3(1.,.78,.4),step(.6,f)),min(1.,f*2.));}' }));
  chips.frustumCulled = false; chips.userData.idle = () => !a.some((v) => v > 0); scene.add(chips);
  function burst(x, y, z, n, speed) { for (let i = 0; i < n; i++) { pi = (pi + 1) % N; a[pi] = 1; pos.set([x, y, z], pi * 3); vel.set([(Math.random() - .5) * speed, Math.random() * speed * .6 + 1, (Math.random() - .5) * speed], pi * 3); } }

  const box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
  function smash(p, vx, vz) {
    const K = KIND[p.kind], b = pool[next = (next + 1) % POOL]; if (b.body) { api.rigid.remove(b.body); b.body = null; } p.box.dead = true; p.saved = [];
    b.m[1].visible = false; b.g.visible = true; b.t = LIFE; b.hinge = !!K.hinge; b.fall = 0; b.rate = .5; b.g.quaternion.identity(); b.g.position.set(p.x, 0, p.z);
    p.parts.forEach(([name, i], n) => {
      const [mesh, k] = where[name][i], m = new THREE.Matrix4(); mesh.getMatrixAt(k, m); p.saved.push([mesh, k, m]);
      mesh.setMatrixAt(k, zero); mesh.instanceMatrix.needsUpdate = true;
      const o = b.m[n]; o.geometry = mesh.geometry; o.material = mesh.material; o.visible = !/G$/.test(name);          // lamps and signals go dark
      m.decompose(o.position, o.quaternion, o.scale); o.position.x -= p.x; o.position.z -= p.z;
    });
    if (p.street) { const o = b.m[0], from = p.street.pose; o.visible = !!p.street.geometry; if (o.visible) { o.geometry = p.street.geometry; o.material = p.street.material; } o.position.set(0, from.y, 0); o.rotation.set(from.rx || 0, from.h, 0, 'YXZ'); o.scale.setScalar(from.s); p.street.hide(); }
    const s = Math.hypot(vx, vz) || 1; b.dir = [vx / s, vz / s];
    b.vel.set(vx * .85, 1.5 + s * .13, vz * .85); b.spin.set(vz / s * (2 + s * .2), (Math.random() - .5) * 5, -vx / s * (2 + s * .2));
    b.body = null;
    if (api.rigid && !b.hinge) {      // a real rigid body once Jolt is loaded
      b.g.updateMatrixWorld(true); box.makeEmpty(); for (const k of b.m) if (k.visible) box.expandByObject(k); if (!box.isEmpty()) { box.getSize(size); box.getCenter(mid).sub(b.g.position);
        b.body = api.rigid.add({ size: size.toArray(), middle: mid.clone(), pos: b.g.position, quat: b.g.quaternion, vel: b.vel.toArray(), spin: b.spin.toArray(), life: LIFE + 1, onPose: (P, Q) => { b.g.position.copy(P); b.g.quaternion.copy(Q); } }); } }
    if (!live.includes(b)) live.push(b); broken.push(p); p.jet = p.street?.pose.t === 'hydrant' ? 45 : 0; burst(p.x, .5, p.z, 14, 3 + s * .25);
  }

  let drip = 0;
  const api = {
    rigid: null, /** (x, y, z, strength 0..1): main.js draws the water of a broken hydrant */ spray: null,
    // call before the car moves; returns {loss, force} for what it ran into
    strike(car, out) {
      out.loss = out.force = 0; const S = car.state, sp = Math.abs(S.speed); if (sp < 1.5) return out;
      const s = Math.sin(S.h), c = Math.cos(S.h), d = Math.sign(S.speed), fx = S.x + s * d * 1.7, fz = S.z + c * d * 1.7, cx = Math.floor(fx / cellSize), cz = Math.floor(fz / cellSize);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const L = grid.get((cx + i) + ',' + (cz + j)); if (!L) continue;
        for (const p of L) { if (p.box.dead) continue; const K = KIND[p.kind], dx = p.x - S.x, dz = p.z - S.z, f = (dx * s + dz * c) * d, l = Math.abs(dx * c - dz * s);
          if (l < 1.0 + K.r && f > -2.2 && f < 2.35 + sp * .035 + K.r && sp > K.need) { smash(p, s * S.speed, c * S.speed); out.loss += K.loss; out.force = Math.max(out.force, K.loss / 5); } } }
      return out;
    },
    burst,
    /** a blast or a strong wind at (x, z): light things nearby are thrown away from it */
    push(x, z, r, speed) { const cx = Math.floor(x / cellSize), cz = Math.floor(z / cellSize); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const L = grid.get((cx + i) + ',' + (cz + j)); if (L) for (const p of L) { if (p.box.dead) continue; const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1, v = speed * (1.25 - d / r); if (d < r && v > KIND[p.kind].need) smash(p, dx / d * v, dz / d * v); } } },
    update(dt, px, pz) {
      for (let i = live.length - 1; i >= 0; i--) { const b = live[i]; b.t -= dt; const g = b.g;
        if (b.hinge) { b.rate += Math.sin(Math.max(.12, b.fall)) * 3.2 * dt; b.fall += b.rate * dt; if (b.fall > 1.52) { b.fall = 1.52; b.rate *= -.22; if (Math.abs(b.rate) < .12) b.rate = 0; } g.quaternion.setFromAxisAngle(ax.set(b.dir[1], 0, -b.dir[0]), b.fall); }
        else if (b.body) { /* Jolt moves it */ }
        else { b.vel.y -= 9.81 * dt; g.position.addScaledVector(b.vel, dt); const w = b.spin.length(); if (w > .01) g.quaternion.premultiply(q.setFromAxisAngle(ax.copy(b.spin).divideScalar(w), w * dt));
          const floor = city.heightAt(g.position.x, g.position.z) + .12; if (g.position.y < floor) { g.position.y = floor; b.vel.y = Math.abs(b.vel.y) > 1 ? -b.vel.y * .32 : 0; const k = Math.exp(-dt * 6); b.vel.x *= .8 * k + .15; b.vel.z *= .8 * k + .15; b.spin.multiplyScalar(.62); if (b.vel.lengthSq() < .05) b.spin.set(0, 0, 0); } }
        if (b.t < 1 && b.body) { api.rigid.remove(b.body); b.body = null; }
        if (b.t < 1) g.position.y -= dt * .9;
        if (b.t <= 0) { g.visible = false; live.splice(i, 1); } }
      // a hydrant knocked off its pipe throws water until the pressure falls
      if ((drip -= dt) <= 0) { drip = .05; for (const p of broken) if (p.jet > 0) { p.jet -= .05; if ((p.x - px) ** 2 + (p.z - pz) ** 2 < 6400) api.spray?.(p.x, city.heightAt(p.x, p.z) + .15, p.z, Math.min(1, p.jet / 12)); } }
      // the street is repaired once you are well away
      for (let i = broken.length - 1; i >= 0; i--) { const p = broken[i]; if ((p.x - px) ** 2 + (p.z - pz) ** 2 < BACK * BACK) continue; for (const [mesh, k, m] of p.saved) { mesh.setMatrixAt(k, m); mesh.instanceMatrix.needsUpdate = true; } p.street?.show(); p.box.dead = false; broken.splice(i, 1); }
      let any = false; for (let i = 0; i < N; i++) if (a[i] > 0) { any = true; a[i] -= dt * 1.4; const k = i * 3; vel[k + 1] -= 9.81 * dt; for (let j = 0; j < 3; j++) pos[k + j] += vel[k + j] * dt; if (pos[k + 1] < .04) { pos[k + 1] = .04; vel[k + 1] *= -.3; } }
      if (any) pg.attributes.position.needsUpdate = pg.attributes.a.needsUpdate = true;
    },
    get brokenCount() { return broken.length; },
  };
  return api;
}
