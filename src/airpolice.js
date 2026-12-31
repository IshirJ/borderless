// AIRPOLICE - from four stars: a helicopter that hunts with a searchlight, and the armour worn by the units that come with it.
// The light is what sees you, not the machine: outrun it, get under a roof or behind a tall wall and it has to search again.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = { cruise: 46, accel: 15, orbit: 24, high: 30, clear: 12, start: 260, light: 6.5, follow: 15, sweep: 22, reach: 95, hold: .35, hp: 260, away: 45, rumble: 150 };
const NEED = 4, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

export function createAirPolice({ scene, city, craft, combat, camera, say, audio, night = () => 0 }) {
  let unit = null, state = 'off', x = 0, y = 0, z = 0, vx = 0, vz = 0, h = 0, turn = 0, spin = 0, hp = T.hp, rest = 0, mag = 0, gun = '', seeT = 0, sees = false, sweep = 0, smoke = 0, clock = 0, blink = 0;
  const lamp = { x: 0, z: 0, y: 0 }, q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  function build() {
    // borrows the harbour helicopter's shape in police paint; taken off the list so nobody can board it from the map
    const c = craft.add('heli', 0, -4000, 0); craft.list.splice(craft.list.indexOf(c), 1);
    const navy = new THREE.MeshStandardMaterial({ color: '#18233c', roughness: .38, metalness: .35 }); c.object3D.traverse((m) => { if (m.isMesh && m.name === 'paint') m.material = navy; });
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = '#18233c'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#e8edf2'; g.fillRect(0, 0, 512, 8); g.fillRect(0, 88, 512, 8); g.font = '800 58px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CALDER POLICE', 256, 51, 480);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const side = (s) => new THREE.PlaneGeometry(2.5, .46).rotateY(s * Math.PI / 2).translate(s * 1.1, 1.05, .1);
    c.object3D.add(new THREE.Mesh(mergeGeometries([side(1), side(-1)]), new THREE.MeshStandardMaterial({ map: t, roughness: .5 })));
    // the beam: a cone that fades towards the ground, and the pool of light it makes
    const fade = 'varying float k;varying vec2 u;', beam = new THREE.Mesh(new THREE.CylinderGeometry(.25, 1, 1, 28, 1, true).translate(0, -.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { p: { value: .1 } }, vertexShader: fade + 'varying float f;void main(){k=-position.y;vec3 n=normalize(normalMatrix*normal);vec4 v=modelViewMatrix*vec4(position,1.);f=abs(dot(n,normalize(v.xyz)));gl_Position=projectionMatrix*v;}', fragmentShader: 'uniform float p;varying float k;varying float f;void main(){gl_FragColor=vec4(vec3(.86,.93,1.)*p*pow(1.-k*.8,1.6)*f*f,1.);}' }));
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 10, 10).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16, uniforms: { p: { value: .3 } }, vertexShader: 'varying vec2 u;void main(){u=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float p;varying vec2 u;void main(){float r=length(u);gl_FragColor=vec4(vec3(.9,.95,1.)*p*(smoothstep(1.,.82,r)*.75+smoothstep(.9,0.,r)*.4),1.);}' }));
    beam.frustumCulled = false; beam.renderOrder = 8; pool.renderOrder = 6; scene.add(beam, pool); beam.visible = pool.visible = false;
    const red = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, .5, .3) })); red.position.set(0, .55, -1); c.object3D.add(red); c.object3D.visible = false;
    unit = { c, beam, pool, red };
  }
  // roofs between the machine and a point on the ground hide it
  function blocked(tx, ty, tz) { for (let i = 1; i < 14; i++) { const k = i / 14; if (city.roofAt(lerp(tx, x, k), lerp(tz, z, k)) > lerp(ty, y, k) + .3) return true; } return city.roofAt(tx, tz) > ty + 1.2; }
  function begin(last) { if (!unit) build(); const r = Math.random() * 6.28; x = last.x + Math.sin(r) * T.start; z = last.z + Math.cos(r) * T.start; y = 70; vx = vz = 0; hp = T.hp; lamp.x = last.x; lamp.z = last.z; state = 'hunt'; seeT = 0; sees = false; spin = 1; mag = combat.state.mag; }
  function off() { state = 'off'; sees = false; if (unit) { unit.c.object3D.visible = unit.beam.visible = unit.pool.visible = false; } }
  function hurt(n) { if (state !== 'hunt') return; hp -= n; if (hp <= 0) { state = 'fall'; vy = 0; whirl = Math.random() < .5 ? -2.4 : 2.4; rest = T.away; sees = false; say('The police helicopter is going down.', 'good'); audio?.explosion?.(60); } }
  let vy = 0, whirl = 0;
  function fall(dt) {
    vy -= 8 * dt; x += vx * dt; z += vz * dt; y += vy * dt; h += whirl * dt; const c = unit.c; unit.beam.visible = unit.pool.visible = false; c.object3D.position.set(x, y, z); c.object3D.quaternion.setFromEuler(e.set(.35, h, Math.sin(clock * 3) * .4)); for (const [r, axis, w] of c.spin) r.rotation[axis] += dt * 20 * w; if ((smoke += dt) > .05) { smoke = 0; craft.puff(x, y + 1.6, z, .1, 2.4); }
    const roof = city.roofAt(x, z), g = roof > 2.5 ? roof : city.isWater(x, z) ? -.4 : city.heightAt(x, z); if (y <= g + .5) { api.onWreck(x, Math.max(0, y), z); off(); }
  }
  // your own shots: is the machine under the crosshair when the gun fires?
  function shots() { const s = combat.state, fired = s.weapon === gun && s.mag < mag; gun = s.weapon; mag = s.mag; if (!fired || !camera) return; camera.getWorldDirection(a); b.set(x - camera.position.x, y + 1.4 - camera.position.y, z - camera.position.z); const d = b.dot(a); if (d > 0 && d < 170 && b.addScaledVector(a, -d).length() < 2.6) { hurt(s.weapon === 'rifle' ? 24 : s.weapon === 'shotgun' ? 14 : 13); combat.onHitMarker(false); } }

  function update(dt, level, last, me) {
    clock += dt; rest -= dt;
    if (state === 'off') { if (level >= NEED && rest <= 0) begin(last); else return; }
    if (state === 'fall') return fall(dt);
    if (level < NEED && state === 'hunt') { state = 'leave'; sees = false; }
    // where to be: circling over the last sighting, above the roofs; or away over the sea
    let tx, tz, ty; turn += dt * .32; const alt = me.alt || 0;
    if (state === 'hunt') { tx = last.x + Math.sin(turn) * T.orbit; tz = last.z + Math.cos(turn) * T.orbit; ty = Math.max(T.high, city.roofAt(x + vx, z + vz) + T.clear, city.roofAt(tx, tz) + T.clear, city.roofAt(x, z) + T.clear, alt + 14); }
    else { tx = x + (x - last.x || 1) * 4; tz = z + (z - last.z || 1) * 4; ty = 95; if (Math.hypot(x - me.x, z - me.z) > 420) return off(); }
    let dx = tx - x, dz = tz - z; const d = Math.hypot(dx, dz) || 1, v = Math.min(T.cruise, d * .7), ax = clamp(dx / d * v - vx, -T.accel * dt, T.accel * dt), az = clamp(dz / d * v - vz, -T.accel * dt, T.accel * dt);
    vx += ax; vz += az; x += vx * dt; z += vz * dt; y += clamp(ty - y, -9 * dt, 14 * dt);
    const face = Math.hypot(vx, vz) > 14 ? Math.atan2(vx, vz) : Math.atan2(last.x - x, last.z - z), o = Math.atan2(Math.sin(face - h), Math.cos(face - h)); h += o * Math.min(1, dt * 1.6);
    const s = Math.sin(h), k = Math.cos(h), c = unit.c, st = c.state; st.x = x; st.y = y; st.z = z; st.h = h; c.object3D.visible = true; c.object3D.position.set(x, y, z);
    c.object3D.quaternion.setFromEuler(e.set(clamp((vx * s + vz * k) * .011, -.3, .35), h, clamp(-o * .35 + (vx * k - vz * s) * -.01, -.35, .35)));
    for (const [r, axis, w] of c.spin) { r.rotation[axis] += dt * 34 * w; r.userData.disc.visible = true; } unit.red.visible = (blink += dt) % 1 < .12;
    if (hp < T.hp * .5 && (smoke += dt) > .09) { smoke = 0; craft.puff(x, y + 1.8, z, .12, 1.5); }
    if (!combat.others) shots();
    // the light: chases you while it has you, sweeps the area when it does not
    const lit = state === 'hunt' && Math.hypot(x - lamp.x, z - lamp.z) < T.reach; let gx, gz, speed = T.follow;
    if (sees) { gx = me.x; gz = me.z; } else { sweep += dt; const r = 5 + 9 * (.5 + .5 * Math.sin(sweep * .37)); gx = last.x + Math.sin(sweep * .9) * r; gz = last.z + Math.cos(sweep * .9) * r; speed = T.sweep; }
    dx = gx - lamp.x; dz = gz - lamp.z; const g = Math.hypot(dx, dz) || 1, go = Math.min(g, speed * dt); lamp.x += dx / g * go; lamp.z += dz / g * go;
    const py = alt > 3 ? alt : city.heightAt(me.x, me.z), on = lit && Math.hypot(me.x - lamp.x, me.z - lamp.z) < T.light && !blocked(me.x, py + 1, me.z);
    seeT = on ? Math.min(T.hold * 2, seeT + dt) : Math.max(0, seeT - dt * .8); sees = seeT > (sees ? .02 : T.hold);
    const roof = city.roofAt(lamp.x, lamp.z), gy = Math.max(roof > 2.5 ? roof : 0, city.isWater(lamp.x, lamp.z) ? -.4 : city.heightAt(lamp.x, lamp.z)); lamp.y += (gy - lamp.y) * Math.min(1, dt * 12);
    unit.beam.visible = unit.pool.visible = lit; if (lit) {
      const n = night(), px = x + s * 2.2, pz = z + k * 2.2, pyy = y + .5; a.set(lamp.x - px, lamp.y - pyy, lamp.z - pz); const L = a.length(); q.setFromUnitVectors(b.set(0, -1, 0), a.divideScalar(L));
      unit.beam.position.set(px, pyy, pz); unit.beam.quaternion.copy(q); unit.beam.scale.set(T.light * .95, L, T.light * .95); unit.beam.material.uniforms.p.value = lerp(.16, .09, n); unit.pool.position.set(lamp.x, lamp.y + .12, lamp.z); unit.pool.scale.setScalar(T.light); unit.pool.material.uniforms.p.value = lerp(.24, .04, n);
    }
  }

  /* ---------- armour for the units: a vest at four stars, vest, shoulders and a closed helmet at five */
  let plates = null; const inv = new THREE.Matrix4(), m = new THREE.Matrix4();
  const tone = (g, c) => { const n = g.attributes.position.count, C = new THREE.Color(c), v = new Float32Array(n * 3); for (let i = 0; i < n; i++) v.set([C.r, C.g, C.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(v, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  function kit() {
    const box = (w, hh, d, X, Y, Z, c, r = 0) => tone(new THREE.BoxGeometry(w, hh, d, 2, 2, 1).rotateX(r).translate(X, Y, Z), c), ball = (r, X, Y, Z, sx, sy, sz, c, top = Math.PI) => tone(new THREE.SphereGeometry(r, 16, 10, 0, 6.2832, 0, top).scale(sx, sy, sz).translate(X, Y, Z), c), K = '#15181c', G = '#2a2f36';
    const tube = (r0, r1, hh, Y, c) => tone(new THREE.CylinderGeometry(r0, r1, hh, 18, 1, true).scale(1, 1, .74).translate(0, Y, 0), c);
    const vest = [tube(.168, .176, .3, -.09, K), tube(.13, .168, .07, .095, K), tube(.18, .18, .05, -.2, G), box(.08, .11, .035, -.1, -.13, .125, G), box(.08, .11, .035, 0, -.13, .14, G), box(.08, .11, .035, .1, -.13, .125, G), box(.17, .045, .012, 0, .02, .132, '#cfd6de'), box(.2, .05, .012, 0, .02, -.132, '#cfd6de')];
    const big = [...vest, ball(.075, -.19, .06, -.01, 1, .8, 1.15, G), ball(.075, .19, .06, -.01, 1, .8, 1.15, G), tube(.085, .12, .08, .16, K)];
    const hat = [ball(.15, 0, .07, 0, .95, 1.02, 1.12, K, 1.75), box(.24, .12, .03, 0, .04, .145, '#0c1a22'), box(.27, .03, .05, 0, .11, .14, G), box(.2, .09, .1, 0, -.045, .09, K)];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .15 }); return { vest: mergeGeometries(vest), big: mergeGeometries(big), hat: mergeGeometries(hat), mat };
  }
  // fixed to a bone in the pose the body has right now, so it needs no knowledge of how the skeleton is built
  function pin(actor, bone, mesh, dy) { const o = actor.w.object3D; bone.getWorldPosition(a); m.makeRotationY(o.rotation.y).setPosition(a.x, a.y + dy, a.z); inv.copy(bone.matrixWorld).invert().multiply(m); inv.decompose(mesh.position, mesh.quaternion, mesh.scale); bone.add(mesh); }
  function dress(actor, level) {
    const J = actor.w.joints; if (!J?.Bip01_Head) return; let A = actor.armour3D;
    if (!A) { if (!level) return; plates ||= kit(); A = actor.armour3D = { vest: new THREE.Mesh(plates.vest, plates.mat), hat: new THREE.Mesh(plates.hat, plates.mat) }; A.vest.castShadow = true; actor.w.object3D.updateMatrixWorld(true); pin(actor, J.Bip01_Spine2 || J.Bip01_Spine1 || J.Bip01_Spine, A.vest, .04); pin(actor, J.Bip01_Head, A.hat, .04); }
    A.vest.visible = level >= 4; A.hat.visible = level >= 5; A.vest.geometry = level >= 5 ? plates.big : plates.vest;
  }
  const api = { onWreck() {}, update, dress, hurt, off, lamp, get h() { return h; }, get sees() { return sees && state === 'hunt'; }, get state() { return state; }, get x() { return x; }, get y() { return y; }, get z() { return z; }, get hp() { return hp; }, get unit() { return unit; } };
  return api;
}
