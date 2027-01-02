// BLAST - burning engines and exploding cars: fire, smoke, a flash, a scorched road, and what the blast does to people and cars nearby.
import * as THREE from 'three';

const T = { carHp: 130, burn: 5.5, reach: 9, kill: 4.2, harm: 120, pool: 280, phonePool: 160, marks: 8 };

const LIFT = [-.15, -1.6, .5, -.9, -.3];      // hot smoke rises; dust hangs, sand and soil sink, spray drifts
export function createBlast({ scene, city, life, combat, police, props, audio, mobile = false, sunDir }) {
  const N = mobile ? T.phonePool : T.pool, geo = new THREE.InstancedBufferGeometry(), Q = new THREE.PlaneGeometry(1, 1);
  geo.index = Q.index; geo.setAttribute('position', Q.attributes.position);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), info = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  at.setUsage(THREE.DynamicDrawUsage); info.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('at', at); geo.setAttribute('info', info);      // info: size, turn, age 0..1, heat (below 0: dust. -0.x of broken walls, -1.x sand, -2.x steam and spray, -3.x soil, -4.x brick)
  const day = { value: 1 }, mat = new THREE.ShaderMaterial({ uniforms: { day },
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 at; attribute vec4 info; varying vec2 v; varying vec4 f; varying float side;
      void main(){ v=position.xy*2.; f=info; float c=cos(info.y), s=sin(info.y); vec4 p=viewMatrix*vec4(at,1.); vec2 q=mat2(c,s,-s,c)*position.xy*info.x; p.xy+=q; p.z+=info.x*.25; side=q.y/max(info.x,.01); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float day; varying vec2 v; varying vec4 f; varying float side;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), r=fract(p); r=r*r*(3.-2.*r); return mix(mix(h(i),h(i+vec2(1,0)),r.x),mix(h(i+vec2(0,1)),h(i+1.),r.x),r.y); }
      void main(){ vec2 p=v*1.7+f.y*7.; float t=n(p)*.55+n(p*2.3+f.z*2.)*.3+n(p*5.1-f.z*3.)*.15, r=length(v);
        float body=smoothstep(1.,.15,r+(t-.5)*1.1), fade=smoothstep(0.,.08,f.z)*(1.-smoothstep(.45,1.,f.z));
        float heat=max(f.w,0.)*(1.-smoothstep(.05,.62,f.z))*smoothstep(.25,.85,body*.7+t*.5);
        vec3 fire=mix(vec3(2.6,.35,.03),vec3(16.,8.5,2.6),smoothstep(.35,.95,heat))*heat*body*1.6;
        float a=body*fade*.72*(1.-heat*.8);
        vec3 smoke=mix(vec3(.035,.034,.036),vec3(.30,.22,.16),clamp(side*.9+.35,0.,1.)*(.35+.65*t))*(1.+heat*3.); if(f.w<-.01){ float b=floor(-f.w), lit=clamp(side*1.1+.45,0.,1.)*(.4+.6*t); vec3 lo=b<.5?vec3(.16,.145,.125):b<1.5?vec3(.37,.27,.17):b<2.5?vec3(.42,.46,.49):b<3.5?vec3(.05,.036,.024):vec3(.17,.075,.045), hi=b<.5?vec3(.66,.57,.46):b<1.5?vec3(1.06,.82,.55):b<2.5?vec3(.95,.98,1.):b<3.5?vec3(.24,.17,.11):vec3(.66,.34,.22); smoke=mix(lo,hi,lit)*mix(.10,1.,day); a=body*fade*fract(-f.w); }
        gl_FragColor=vec4(smoke*a+fire*fade,a); }`,
  });
  const cloud = new THREE.Mesh(geo, mat); cloud.frustumCulled = false; cloud.renderOrder = 7; cloud.visible = false; cloud.name = 'blast'; scene.add(cloud);
  const P = Array.from({ length: N }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, turn: 0, spin: 0, heat: 0 })); let next = 0;
  const R = (a, b) => a + Math.random() * (b - a);
  function puff(x, y, z, o) { Object.assign(P[next = (next + 1) % N], { t: 0, life: 1, x, y, z, vx: 0, vy: 1, vz: 0, s0: .6, s1: 2, turn: R(0, 6.3), spin: R(-.6, .6), heat: 0 }, o); }

  // scorched road
  const tex = (() => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    for (let i = 0; i < 260; i++) { const a = R(0, 6.3), r = Math.pow(Math.random(), .6) * 92, s = R(8, 34), G = g.createRadialGradient(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 0, 128 + Math.cos(a) * r, 128 + Math.sin(a) * r, s), k = .22 * (1 - r / 125); G.addColorStop(0, `rgba(8,7,6,${k})`); G.addColorStop(1, 'rgba(8,7,6,0)'); g.fillStyle = G; g.fillRect(0, 0, 256, 256); }
    return new THREE.CanvasTexture(c); })();
  const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }), T.marks);
  marks.count = 0; marks.frustumCulled = false; marks.renderOrder = 2; scene.add(marks); let nextMark = 0; const m4 = new THREE.Matrix4();

  const burning = [];          // { car | own: true, t }
  const api = { rigid: null, onBoom: () => {}, onPlayer: () => {}, onShake: () => {}, shotCar, ignite, explode, blowUp, update, clear, burning, puff, scorch, day, ruin: null, wind: null, crime: (k, x, z) => combat.onCrime(k, x, z), harm };
  const where = (b) => (b.own ? b.own.state : b.car);

  function shotCar(c, damage, mate = false, foe = false) { if (c && !life.cars.includes(c)) { const k = life.cars.find((q) => q.spawned === c); if (!k && c.drive) return; c = k || c; } if (!c || c.wreck || c.wrecked) return; if (c.armour) damage *= damage < 60 ? c.armour[0] : c.armour[1]; c.hp = (c.hp ?? T.carHp) - damage; if (c.hp <= 0) ignite(c, null, mate, foe); }
  /** a street car, or { own: car } for the one you drive */
  function ignite(c, own = null, mate = false, foe = false) { if (burning.some((b) => (own ? b.own : b.car === c))) return; burning.push({ car: c, own, mate, foe, t: T.burn, due: 0 }); if (c) { c.panic = 9; } }

  /** everyone and every car within r of a spot: falling masonry */
  function harm(x, z, r, n) {
    life.walkers.forEach((w, i) => { const dx = w.x - x, dz = w.z - z, d = Math.hypot(dx, dz) || 1; if (d < r) combat.hurtWalker(i, n * (1.2 - d / r), dx / d, dz / d); });
    for (const a of combat.actors) if (a.active && a.alive) { const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz) || 1; if (d < r) combat.hurtActor(a, n * (1.2 - d / r), dx / d, dz / d); }
    for (const c of life.cars) if (!c.wreck && Math.hypot(c.x - x, c.z - z) < r) shotCar(c, n); const p = api.player; if (p && !(p.y > city.heightAt(p.x, p.z) + 14)) { const d = Math.hypot(p.x - x, p.z - z); if (d < r) api.onPlayer(n * .6 * (1.2 - d / r) * (p.inCar ? .4 : 1), x, z); }
  }
  function scorch(x, y, z, s) { m4.makeScale(s, 1, s).setPosition(x, y + .02, z); marks.setMatrixAt(nextMark, m4); nextMark = (nextMark + 1) % T.marks; marks.count = Math.min(T.marks, marks.count + 1); marks.instanceMatrix.needsUpdate = true; }
  /** y: where in the air or on a roof it went off; the ground when left out */
  function explode(x, z, { by = null, player = null, at = null, y: at0 = at ?? undefined, mate = false, foe = false } = {}) {
    const low = city.heightAt(x, z), y = at0 === undefined ? low : Math.max(low, at0 - .4), up = Math.max(0, y - low), k = mobile ? .6 : 1;
    for (let i = 0; i < 26 * k; i++) { const a = R(0, 6.3), s = R(1, 7); puff(x + Math.cos(a) * .6, y + R(.4, 1.6), z + Math.sin(a) * .6, { life: R(.5, 1.1), vx: Math.cos(a) * s, vy: R(2, 8), vz: Math.sin(a) * s, s0: R(1.2, 2.2), s1: R(3.5, 6), heat: R(.9, 1.25) }); }
    for (let i = 0; i < 24 * k; i++) { const a = R(0, 6.3), s = R(.4, 3); puff(x, y + R(.8, 2), z, { life: R(2.2, 4.8), vx: Math.cos(a) * s, vy: R(2, 5.5), vz: Math.sin(a) * s, s0: R(1.5, 2.6), s1: R(5, 9), heat: R(0, .35) }); }
    props.burst(x, y + .8, z, mobile ? 30 : 60, 13);
    if (up < 1.2 && !api.ruin) scorch(x, low, z, R(6.5, 8));
    const p = player || api.player, away = p ? Math.hypot(p.x - x, p.z - z, (p.y || 0) - y) : 99;
    api.onBoom(x, y, z); api.rigid?.push(x, z); audio.explosion?.(away); api.onShake(Math.max(0, 1.3 - away / 45));
    // what the other side's shot or fire does to people is never put down to you
    const told = combat.onCrime, army = combat.onSoldier; if (foe) combat.onCrime = combat.onSoldier = () => {};
    const force = (q) => Math.max(0, 1 - Math.max(0, Math.hypot(q, up) - 1.5) / (T.reach - 1.5));
    life.walkers.forEach((w, i) => { const dx = w.x - x, dz = w.z - z, d = Math.hypot(dx, dz, up) || 1, f = force(d); if (f > 0) combat.hurtWalker(i, f * T.harm, dx / d * (1 + f), dz / d * (1 + f)); });
    for (const a of combat.actors) if (a.active && a.alive && !(mate && a.kind === 'crew')) { const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz, up) || 1, f = force(d); if (f > 0) combat.hurtActor(a, f * T.harm, dx / d * (1 + f), dz / d * (1 + f)); }
    if (p && !mate && force(away) > 0) api.onPlayer(force(away) * (p.inCar ? 45 : T.harm), x, z);
    for (const c of life.cars) if (c !== by && !c.wreck) { const d = Math.hypot(c.x - x, c.z - z, up); if (d < T.reach) shotCar(c, force(d) * 150, false, foe); }      // chain reactions, but only close by
    if (foe) { combat.onCrime = told; combat.onSoldier = army; }
    life.scare(x, z, 60); if (!mate && !foe) combat.onCrime('explosion', x, z);      // foe: fired by the other side, so not your crime
    api.ruin?.hit({ x, y: y + 1.3, z, kind: 'blast', power: .8 });
  }
  function blowUp(b) {
    if (b.own) { api.onOwn?.(); explode(b.own.state.x, b.own.state.z, { by: null }); return; }
    const c = b.car, { x, z } = c; if (life.wreck) life.wreck(c); explode(x, z, { by: c, mate: b.mate, foe: b.foe });
    if (api.rigid && c.wid) {      // the wreck leaves the ground, turns over and comes down where it may
      const Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.h), spin = (R(-1, 1) < 0 ? -1 : 1) * (c.armour ? .15 : 1), hop = c.armour ? .3 : 1;
      api.rigid.add({ size: [c.wid, c.tall, c.len], middle: new THREE.Vector3(0, c.tall / 2, 0), pos: new THREE.Vector3(x, city.heightAt(x, z) + .15, z), quat: Q, vel: [R(-1.5, 1.5) * hop, R(6.5, 8.5) * hop, R(-1.5, 1.5) * hop], spin: [Math.sin(c.h) * spin * R(1.5, 3.4), R(-.8, .8), Math.cos(c.h) * spin * R(1.5, 3.4)], density: 70, life: 9,
        onPose: (P, q) => { if (!c.wreck) return; c.x = P.x; c.z = P.z; c.lift = P.y; (c.pose ||= new THREE.Quaternion()).copy(q); } });
    }
  }

  let clock = 0;
  const me = { x: 0, z: 0, y: 0, inCar: false };
  function update(dt, px, pz, inCar, py = 0) {
    api.player = me; me.x = px; me.z = pz; me.y = py; me.inCar = inCar; clock += dt;
    for (let i = burning.length - 1; i >= 0; i--) {
      const b = burning[i]; b.t -= dt; b.due += dt * (mobile ? 9 : 16);
      if (b.car && !life.cars.includes(b.car)) { burning.splice(i, 1); continue; }
      const s = where(b), long = 1.55, fx = s.x + Math.sin(s.h) * long, fz = s.z + Math.cos(s.h) * long, y = city.heightAt(fx, fz), grow = 1 - b.t / T.burn;
      while (b.due > 1) { b.due--; const hot = Math.random() < .6; puff(fx + R(-.45, .45), y + R(.75, 1), fz + R(-.45, .45), hot ? { life: R(.45, .8), vy: R(1.2, 2.4), s0: R(.4, .7), s1: R(.7, 1.3) * (.6 + grow), heat: R(.8, 1.15) } : { life: R(1.6, 2.8), vx: R(-.2, .5), vy: R(1.6, 2.6), s0: .6, s1: R(2, 3.4), heat: .1 }); }
      if (b.t <= 0) { burning.splice(i, 1); blowUp(b); }
    }
    for (const c of life.cars) if (c.wreck && (c.smoulder = (c.smoulder ?? 25) - dt) > 0 && (c.x - px) ** 2 + (c.z - pz) ** 2 < 6400 && Math.random() < dt * 5) puff(c.x + R(-.6, .6), city.heightAt(c.x, c.z) + 1, c.z + R(-.6, .6), { life: R(2.5, 4), vx: .4, vy: R(1.2, 2), s0: .7, s1: R(2.5, 4), heat: Math.random() < .3 ? .5 : 0 });
    let n = 0;
    for (const q of P) {
      if (q.t >= 1) continue; q.t += dt / q.life; if (q.t >= 1) continue;
      const drag = Math.exp(-dt * 2.2); q.vx *= drag; q.vz *= drag; q.vy = q.vy * drag + dt * (q.heat > -.01 ? 2.6 : LIFT[Math.min(4, Math.floor(-q.heat))]); const air = api.wind ? Math.min(1, q.t * 1.6) * .8 : 0; q.x += (q.vx + (air && api.wind.x * air)) * dt; q.y += q.vy * dt; q.z += (q.vz + (air && api.wind.z * air)) * dt; q.turn += q.spin * dt;
      at.setXYZ(n, q.x, q.y, q.z); info.setXYZW(n++, q.s0 + (q.s1 - q.s0) * Math.sqrt(q.t), q.turn, q.t, q.heat);
    }
    geo.instanceCount = n; cloud.visible = n > 0; if (n) at.needsUpdate = info.needsUpdate = true;
  }
  function clear() { burning.length = 0; for (const q of P) q.t = 1; }
  return api;
}
