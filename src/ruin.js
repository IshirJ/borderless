// RUIN - every building in the four cities can be hurt and brought down, and is whole again once nobody is looking.
// A wound is a few numbers the wall shader reads (ruinshader.js): hole, cut, burn, soot. A falling building is the real building, moved by its own shader.
// What flies off is debris.js, plus a few wall panels here. Everything is made at the start: nothing is loaded or compiled at the first hit.
import * as THREE from 'three';
import { RU, KIND, MAX, GONE } from './ruinshader.js';
import { GRIT } from './debris.js';
import { createTouch } from './touch.js';

// size: how wide the wound is (m, at power 1) · hurt: what it takes from the building · reach: how far from the centre walls are looked for · many: how many walls one hit can mark
const LOOK = {
  blast: { size: 2.9, hurt: 45, reach: 7, many: 3, stones: 40, glass: 60, dust: 7, burn: 14 }, missile: { size: 3.3, hurt: 60, reach: 5, many: 2, stones: 50, glass: 70, dust: 9, burn: 22 },
  beam: { size: .34, hurt: 45, reach: 2.5, many: 1, stones: 0, glass: 2, dust: 0, burn: 0, flow: 1 }, punch: { size: 1.7, hurt: 14, reach: 2, many: 1, stones: 14, glass: 26, dust: 3, burn: 0 },
  slam: { size: 3.0, hurt: 34, reach: 6, many: 2, stones: 34, glass: 60, dust: 7, burn: 0 }, car: { size: 2.3, hurt: 24, reach: 3.2, many: 1, stones: 28, glass: 50, dust: 5, burn: 0 },
  lightning: { size: 3.4, hurt: 18, reach: 5, many: 1, stones: 5, glass: 70, dust: 1, burn: 0 }, fire: { size: 2.4, hurt: 6, reach: 4, many: 1, stones: 0, glass: 14, dust: 0, burn: 45, flow: 1 },
  bullet: { size: .1, hurt: .25, reach: 1.2, many: 1, stones: 0, glass: 5, dust: 0, burn: 0 }, pane: { size: 1.2, hurt: 0, reach: 1, many: 1, stones: 0, glass: 0, dust: 0, burn: 0 }, sonic: { size: 45, hurt: 2, reach: 45, many: 1, stones: 0, glass: 0, dust: 0, burn: 0 },
  water: { size: 3.2, hurt: 4, reach: 4, many: 1, stones: 0, glass: 14, dust: 0, burn: 0, flow: 1 }, crack: { size: 3.4, hurt: 0, reach: 9, many: 1, stones: 2, glass: 14, dust: 1, burn: 0 },
};
const T = { falls: true, recs: 40, away: 120, wait: 6, tall: 55, topAt: .5, spill: 3.6, gravity: 9.81, panels: 10, panelsPhone: 6, chips: 64, chipsPhone: 36, grid: 30, gridPhone: 22 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, R = (a, b) => a + Math.random() * (b - a);
const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };

export function createRuin({ scene, city, metro, blast, life, debris, audio = null, props = null, mobile = false, renderer = null, keep = () => [], own = () => [] }) {
  const NS = mobile ? MAX.spotsPhone : MAX.spots, NF = mobile ? MAX.fallsPhone : MAX.falls, twin = new Map(), root = new THREE.Group(); root.name = 'ruin'; root.matrixAutoUpdate = false; scene.add(root);
  let clock = 0, dirty = false, pickT = 0, lookT = 0, busy = 0; const cam = new THREE.Vector3(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere();
  for (const [a, b, d] of [...metro.twins, ...(city.twins || [])]) twin.set(a, [b, d]);
  // one unseen triangle in each of the second materials, so they are ready before the first hit
  { const g = new THREE.BufferGeometry(), f = (n, k, v = 0) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k).fill(v), k)); f('position', 3, -50); f('normal', 3, 1); f('uv', 2); f('color', 4, 1); for (const n of ['aF', 'aR', 'aS']) f(n, 4); for (const [a, [b, d]] of twin) { const m = new THREE.Mesh(g, b); m.name = 'ruin ready'; m.customDepthMaterial = d; m.castShadow = m.receiveShadow = true; m.visible = false; m.frustumCulled = false; root.add(m); } }

  /* ================================================================ pools */
  const touch = debris.touch = createTouch({ scene, city, debris, blast, props, life, audio, weather: () => debris.wetness?.() || 0, mobile, renderer }); debris.feel = touch.feel;
  const { stone, dust: puff, grain: bit, STONE: CONC, RUST } = debris, m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion(), ax = new THREE.Vector3();

  // --- small bullet marks: flat pictures on the wall
  const NM = mobile ? T.chipsPhone : T.chips, chips = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
    vertexShader: 'varying vec3 v; void main(){ v=vec3(position.xy*2.,float(gl_InstanceID)*1.37); gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 v; float h(float x){ return fract(sin(x*91.7)*4375.85); } void main(){ float r=length(v.xy), a=atan(v.y,v.x)*1.273+v.z, i=floor(a), e=.42+.22*mix(h(i),h(i+1.),fract(a))+.10*h(floor(a*3.)); float hole=smoothstep(.17,.10,r), chip=smoothstep(e,e-.06,r), rim=smoothstep(e+.14,e,r)*(1.-chip), k=fract(a*.62+v.z), cr=smoothstep(.06/(r+.2),.0,abs(k-.5)*r)*step(h(floor(a*.62+v.z)),.6)*smoothstep(1.,.5,r); vec3 c=vec3(.5); c=mix(c,vec3(.33),rim); c=mix(c,vec3(.66,.64,.60)*(1.-.4*step(v.x+v.y,-.1)),chip); c=mix(c,vec3(.12),max(cr*.8*(1.-chip),0.)); c=mix(c,vec3(.03),hole); gl_FragColor=vec4(c,1.); }' }), NM); chips.name = 'ruin chips'; chips.count = 0; chips.frustumCulled = false; chips.renderOrder = 3; root.add(chips); let nextM = 0; const chipAt = [];

  // --- pre-cut pieces of wall with windows, in the walls' own material: one mesh, a few corners each
  const NP = mobile ? T.panelsPhone : T.panels, SIDES = 7, VP = SIDES * 6, panGeo = new THREE.BufferGeometry(), pa = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(NP * VP * k), k); a.setUsage(THREE.DynamicDrawUsage); panGeo.setAttribute(n, a); return a; }, pP = pa('position', 3), pN = pa('normal', 3), pC = pa('color', 4), pF = pa('aF', 4), pS = pa('aS', 4);
  { const ix = []; for (let k = 0; k < NP; k++) { const o = k * VP; for (let i = 1; i < SIDES - 1; i++) { ix.push(o, o + i, o + i + 1, o + SIDES, o + SIDES + i + 1, o + SIDES + i); } for (let i = 0; i < SIDES; i++) { const e = o + SIDES * 2 + i * 4; ix.push(e, e + 1, e + 2, e, e + 2, e + 3); } } panGeo.setIndex(ix); }
  const panMesh = new THREE.Mesh(panGeo, metro.wallMat); panMesh.name = 'ruin panels'; panMesh.castShadow = panMesh.receiveShadow = true; panMesh.frustumCulled = false; panMesh.visible = false; root.add(panMesh);
  const panels = Array.from({ length: NP }, () => ({ st: 0, t: 0, heap: -1, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), L: new Float32Array(SIDES * 2), th: .3 })); let nextP = 0;
  function panel(x, y, z, vx, vy, vz, h, D, size, heap = -1) {
    let k = -1; for (let n = 0; n < NP; n++) { nextP = (nextP + 1) % NP; if (!panels[nextP].st) { k = nextP; break; } } if (k < 0) { for (let n = 0; n < NP && k < 0; n++) { nextP = (nextP + 1) % NP; if (panels[nextP].heap < 0 || panels[nextP].heap === heap) k = nextP; } if (k < 0) return; }
    const o = panels[k]; o.st = 1; o.t = 30; o.heap = heap; o.p.set(x, y, z); o.v.set(vx, vy, vz); o.q.setFromAxisAngle(ax.set(0, 1, 0), h); o.w.set(R(-2, 2), R(-.8, .8), R(-2, 2)); const u0 = Math.floor(R(1, 6)) * D.st[2], v0 = 4.6 + Math.floor(R(1, 6)) * D.st[2], grey = [.36, .34, .31];
    for (let i = 0; i < SIDES; i++) { const a = i / SIDES * 6.283 + R(-.25, .25), r = size * R(.72, 1.1); o.L[i * 2] = Math.cos(a) * r * 1.25; o.L[i * 2 + 1] = Math.sin(a) * r; }
    for (let i = 0; i < VP; i++) { const b = k * VP + i, front = i < SIDES, j = front ? i : 0; pC.setXYZW(b, ...(front ? D.col : grey), 0); pF.setXYZW(b, front ? u0 + o.L[j * 2] + 3 : o.L[(i % SIDES) * 2], front ? v0 + o.L[j * 2 + 1] : o.L[(i % SIDES) * 2 + 1], 24, 60); if (front) pS.setXYZW(b, ...D.st); else pS.setXYZW(b, -1, .4, 0, 0); } pC.needsUpdate = pF.needsUpdate = pS.needsUpdate = true; panMesh.visible = true; setPanel(k);
  }
  const nq = new THREE.Vector3(), uq = new THREE.Vector3(), rq = new THREE.Vector3();
  function setPanel(k, s = 1) { const o = panels[k], b0 = k * VP; rq.set(1, 0, 0).applyQuaternion(o.q); uq.set(0, 1, 0).applyQuaternion(o.q); nq.set(0, 0, 1).applyQuaternion(o.q); const P = pP.array, N = pN.array, set = (b, i, z, nx, ny, nz) => { const x = o.L[i * 2] * s, y = o.L[i * 2 + 1] * s; P[b * 3] = o.p.x + rq.x * x + uq.x * y + nq.x * z; P[b * 3 + 1] = o.p.y + rq.y * x + uq.y * y + nq.y * z; P[b * 3 + 2] = o.p.z + rq.z * x + uq.z * y + nq.z * z; N[b * 3] = nx; N[b * 3 + 1] = ny; N[b * 3 + 2] = nz; };
    for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, e = b0 + SIDES * 2 + i * 4, mx = (o.L[i * 2] + o.L[j * 2]) / 2, my = (o.L[i * 2 + 1] + o.L[j * 2 + 1]) / 2, l = Math.hypot(mx, my) || 1, nx = (rq.x * mx + uq.x * my) / l, ny = (rq.y * mx + uq.y * my) / l, nz = (rq.z * mx + uq.z * my) / l; set(b0 + i, i, o.th / 2, nq.x, nq.y, nq.z); set(b0 + SIDES + i, i, -o.th / 2, -nq.x, -nq.y, -nq.z); set(e, i, o.th / 2, nx, ny, nz); set(e + 1, i, -o.th / 2, nx, ny, nz); set(e + 2, j, -o.th / 2, nx, ny, nz); set(e + 3, j, o.th / 2, nx, ny, nz); } pP.needsUpdate = pN.needsUpdate = true; }
  function movePanels(dt) { if (!panMesh.visible) return; let any = false; for (let k = 0; k < NP; k++) { const o = panels[k]; if (!o.st) continue; any = true;
    if (o.st === 1) { o.v.y -= T.gravity * dt; o.p.addScaledVector(o.v, dt); const w = o.w.length(); if (w > .02) o.q.premultiply(q5.setFromAxisAngle(ax.copy(o.w).divideScalar(w), w * dt)); const y = city.heightAt(o.p.x, o.p.z) + .5; if (o.p.y < y) { const hard = -o.v.y; o.p.y = y; o.v.set(o.v.x * .4, 0, o.v.z * .4); if (hard > 3) { for (let i = 0; i < 4; i++) puff(o.p.x + R(-1, 1), y, o.p.z + R(-1, 1), 1, R(2.5, 4), 2, R(-1.5, 1.5), .6); for (let i = 0; i < 5; i++) stone(o.p.x + R(-1, 1), y + .3, o.p.z + R(-1, 1), R(-3, 3), R(1, 4), R(-3, 3), R(.15, .5), R(.12, .3), R(.15, .5), CONC, 20, o.heap); }
          nq.set(0, 0, 1).applyQuaternion(o.q); v3.set(R(-.35, .35), nq.y < 0 ? -1 : 1, R(-.35, .35)).normalize(); o.want = o.want || new THREE.Quaternion(); o.want.setFromUnitVectors(nq, v3).multiply(o.q); o.st = 2; } setPanel(k); }
    else if (o.st === 2) { o.q.slerp(o.want, 1 - Math.exp(-dt * 7)); o.p.y = Math.max(o.p.y - dt * .6, city.heightAt(o.p.x, o.p.z) + .22); setPanel(k); if (o.q.angleTo(o.want) < .02) o.st = 3; }
    else if (o.st === 3) { if (o.heap < 0 && (o.t -= dt) < 0) { o.st = 4; o.t = 1; } } else { o.t -= dt; setPanel(k, Math.max(0, o.t)); if (o.t <= 0) o.st = 0; } } panMesh.visible = any; }
  const BRICK = [.30, .125, .08];
  const toneOf = (b) => (b && (b.layer ?? b.st?.[3]) > 5.5 && (b.layer ?? b.st?.[3]) < 7.5 && (b.st?.[0] ?? 1) === 1 ? BRICK : CONC), mixTone = [0, 0, 0], tone = (b) => { const a = Math.random() < .55 ? toneOf(b) : CONC, k = R(.7, 1.2); mixTone[0] = a[0] * k; mixTone[1] = a[1] * k; mixTone[2] = a[2] * k; return mixTone; };

  /* ================================================================ which wall */
  const W = Array.from({ length: 4 }, () => ({ g: null, b: null, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, d: 0 })), done = new Set(), one = { x: 0, z: 0, nx: 0, nz: 0, d: 0, inn: false };
  function rim(P, x, z) { let bd = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax_ = P[j].x, az = P[j].y, dx = P[i].x - ax_, dz = P[i].y - az, L2 = dx * dx + dz * dz; if (L2 < 1e-6) continue; const t = clamp(((x - ax_) * dx + (z - az) * dz) / L2, 0, 1), px = ax_ + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz); if (d < bd) { const L = Math.sqrt(L2); bd = d; one.x = px; one.z = pz; one.nx = dz / L; one.nz = -dx / L; } } one.d = bd; one.inn = metro.within(P, x, z); return one; }
  function parts(x, z, reach, f) { if (z < 700) { for (const g of city.blds || []) if (x > g.x0 - reach && x < g.x1 + reach && z > g.z0 - reach && z < g.z1 + reach) for (const b of g.parts) f(b); return; }
    done.clear(); const n = Math.ceil(reach / 24); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const l = metro.cellOf(x + i * Math.min(24, reach), z + j * Math.min(24, reach)); if (l) for (const b of l) if (!done.has(b)) { done.add(b); if (x > b.x0 - reach && x < b.x1 + reach && z > b.z0 - reach && z < b.z1 + reach) f(b); } } }
  let nW = 0; const find = { x: 0, y: 0, z: 0, reach: 0, max: 1 };
  function consider(b) {
    if (b.down || b.g.gone) return; const h = b.top ?? b.h, { x, y, z, reach } = find; if (y > h + reach || y < b.lo - reach || h < 2.5) return; const o = rim(b.P, x, z); let nx = o.nx, ny = 0, nz = o.nz, px = o.x, py = clamp(y, b.lo + .4, h - .4), pz = o.z, d;
    if (o.inn && y > h - 1.4 && y - h < o.d) { px = x; py = h; pz = z; nx = nz = 0; ny = 1; d = Math.abs(y - h); } else d = o.inn ? Math.min(o.d * .3, reach * .9) : Math.hypot(o.d, y - py); if (d > reach) return;
    let k = -1; for (let i = 0; i < nW; i++) if (W[i].g === b.g) k = i; if (k >= 0) { if (W[k].d <= d) return; } else if (nW < find.max) k = nW++; else { let w = 0; for (let i = 1; i < nW; i++) if (W[i].d > W[w].d) w = i; if (W[w].d <= d) return; k = w; }
    const w = W[k]; w.g = b.g; w.b = b; w.x = px; w.y = py; w.z = pz; w.nx = nx; w.ny = ny; w.nz = nz; w.d = d;
  }
  function walls(x, y, z, reach, max) { nW = 0; find.x = x; find.y = y; find.z = z; find.reach = reach; find.max = max; parts(x, z, reach, consider); return nW; }

  /* ================================================================ wounds */
  const recs = Array.from({ length: T.recs }, () => ({ on: false, kind: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, r: 1, sx: 0, sy: 0, sz: 0, len: 0, dur: 0, age: 0, last: 0, seed: 0, burn: 0, fire: 0, wet: 0, due: 0, g: null, up: false, score: 0 })), hurt = new Set(); let live = 0;
  const cbrt = Math.cbrt;
  function mark(kind, w, r, burn) {
    const k = KIND[kind]; for (const o of recs) if (o.on && o.kind === k && o.g === w.g && k !== 2 && k !== 6 && Math.hypot(o.x - w.x, o.y - w.y, o.z - w.z) < Math.max(o.r, r) * .62) { const a = r / (o.r + r) * .6; o.x += (w.x - o.x) * a; o.y += (w.y - o.y) * a; o.z += (w.z - o.z) * a; o.r = Math.min(Math.max(LOOK[kind].size * 2.1, r), cbrt(o.r ** 3 + r ** 3 * (LOOK[kind].flow ? .02 : .8))); o.burn = Math.max(o.burn, burn); o.last = clock; o.wet = 1; if (k !== 7 && k !== 10) o.age = Math.min(o.age, .2); dirty = true; return o; }
    let o = null; for (const q of recs) if (!q.on) { o = q; break; } if (!o) { let bs = -1; for (const q of recs) { const s = Math.hypot(q.x - cam.x, q.y - cam.y, q.z - cam.z) + (seen(q.x, q.y, q.z, q.r * 2) ? 0 : 400) - q.r * 8; if (s > bs) { bs = s; o = q; } } live--; }
    Object.assign(o, { on: true, kind: k, x: w.x, y: w.y, z: w.z, nx: w.nx, ny: w.ny, nz: w.nz, r, sx: 0, sy: 0, sz: 0, len: 0, dur: 0, age: 0, last: clock, seed: Math.random(), burn, fire: 0, wet: 1, due: 0, g: w.g, up: false }); live++; hurt.add(w.g); w.g.away = 0; dirty = true; return o;
  }
  const seen = (x, y, z, r) => { ball.center.set(x, y, z); ball.radius = r; return frustum.intersectsSphere(ball); };

  const lastHit = { x: 0, y: 0, z: 0, t: -9, kind: '', p: 0 }, cut = { o: null }, flowT = {};
  /** something strikes at (x, y, z). kind: see LOOK. dir: the way it was going, optional. power: 1 is one rocket (or one punch, one crash). radius: how far it reaches in metres, optional */
  function hit({ x, y = 1.5, z, dir = null, kind = 'blast', power = 1, radius = 0 }) {
    const K = LOOK[kind] || LOOK.blast; if (!LOOK[kind]) kind = 'blast'; if (!(power > 0) || !Number.isFinite(x + y + z)) return null;
    if (kind === 'blast' || kind === 'missile') { if (clock - lastHit.t < .15 && lastHit.p >= power && Math.hypot(x - lastHit.x, y - lastHit.y, z - lastHit.z) < 3.5) return null; Object.assign(lastHit, { x, y, z, t: clock, kind, p: power }); }      // two modules reporting one explosion
    const k = cbrt(power), size = kind === 'sonic' ? radius || K.size * k : radius ? clamp(radius * .42, K.size * .4, K.size * 1.9) : K.size * k, reach = kind === 'sonic' ? size : Math.max(K.reach * k, radius * .8); if (kind === 'bullet') return chip(x, y, z, dir) || (y - floorAt(x, z) < .4 || overCar(x, y, z) ? debris.ground({ x, y, z, dir, kind, power }) : null);
    const g0 = floorAt(x, z), low = y - g0 < (kind === 'blast' || kind === 'missile' ? 1.9 * k : kind === 'slam' ? 1.7 : .4) && !(kind === 'car' || roofed(x, y, z)), gr = low ? debris.ground({ x, y, z, dir, kind, power, radius }) : null;      // on the ground, or close enough to tear it up
    if (kind === 'sonic') return sonic(x, y, z, size, power) || gr;
    if (!walls(x, y, z, reach, K.many)) return gr || (overCar(x, y, z) ? debris.ground({ x, y, z, dir, kind, power, radius }) : null); let dt = 1; if (K.flow) { dt = Math.min(.25, clock - (flowT[kind] ?? -9)); flowT[kind] = clock; }
    let first = null; for (let i = 0; i < nW; i++) { const w = W[i], f = clamp(1.15 - w.d / (reach * 1.05), .25, 1); let r = size * (kind === 'beam' ? 1 : .45 + .55 * f), o;
      if (kind === 'punch' || kind === 'car' || kind === 'slam') w.y = Math.max(w.y, kind === 'punch' ? w.y : r * .55);
      if (kind === 'beam') o = slice(w, r); else o = mark(kind, w, r, K.burn && Math.random() < .3 + power * .6 ? K.burn * R(.7, 1.3) : 0); first ||= o; if (!K.flow || o.due2 === undefined || clock - o.due2 > .22) { o.due2 = clock; burst(kind, K, w, r, f, k, dir); }
      damage(w.g, K.hurt * power * f * dt, w); } return gr || first;
  }
  const floorAt = (x, z) => { const h = city.heightAt(x, z); return h < -.6 && city.isWater(x, z) ? -.6 : h; }, roofed = (x, y, z) => { const h = city.roofAt ? city.roofAt(x, z) : 0; return h > 2 && y > h - 1.5; }, overCar = (x, y, z) => { for (const c of life.cars) if (Math.abs(c.x - x) < 2.4 && Math.abs(c.z - z) < 2.4 && y < city.heightAt(x, z) + 2.4) return true; return false; };
  function slice(w, r) {      // a beam that moves on makes its cut longer; a bend starts a new one
    const o = cut.o; if (o?.on && o.g === w.g && clock - o.last < .35 && Math.hypot(w.nx - o.nx, w.nz - o.nz) < .3) { const dx = w.x - o.x, dy = w.y - o.y, dz = w.z - o.z, L = Math.hypot(dx, dy, dz), off = o.len > 1.2 ? Math.sqrt(Math.max(0, L * L - ((dx * o.sx + dy * o.sy + dz * o.sz) / o.len) ** 2)) : 0;
      if (L < o.len - .5 || off > .45 + o.len * .06 || L - o.len > 7) { const x = o.x + o.sx, y = o.y + o.sy, z = o.z + o.sz, near = Math.hypot(w.x - x, w.y - y, w.z - z) < 7, n = mark('beam', w, r, 0); if (near) { n.x = x; n.y = y; n.z = z; n.sx = w.x - x; n.sy = w.y - y; n.sz = w.z - z; n.len = Math.hypot(n.sx, n.sy, n.sz); n.t0 = clock; } else n.t0 = clock; return cut.o = n; }
      if (L > o.len) { o.sx = dx; o.sy = dy; o.sz = dz; o.len = L; } o.dur = clock - o.t0; o.last = clock; o.age = 0; return o; }
    const n = mark('beam', w, r, 0); n.t0 = clock; return cut.o = n;
  }
  function chip(x, y, z, dir) { if (!walls(x, y, z, 1.2, 1)) return null; const w = W[0], s = R(.2, .38), i = nextM; if (Math.abs(y - w.y) > .9) return null; nextM = (nextM + 1) % NM; ax.set(w.nx, w.ny, w.nz); v3.set(0, 0, 1); q4.setFromUnitVectors(v3, ax); q5.setFromAxisAngle(v3, R(0, 6.3)); q4.multiply(q5); chips.setMatrixAt(i, m4.compose(v3.set(w.x + w.nx * .025, w.y, w.z + w.nz * .025), q4, s3.set(s, s, s))); chips.count = Math.max(chips.count, i + 1); chips.instanceMatrix.needsUpdate = true; chipAt[i] = { g: w.g, t: clock, x: w.x, z: w.z };
    for (let n = 0; n < 7; n++) bit(n < 4 ? 2 : 0, w.x + w.nx * .06, w.y, w.z + w.nz * .06, w.nx * R(1, 4) + R(-1, 1), R(-.5, 2.5), w.nz * R(1, 4) + R(-1, 1), R(.02, .05), R(.5, 1)); mark('pane', w, .5, 0); damage(w.g, LOOK.bullet.hurt, w); return chipAt[i]; }
  function sonic(x, y, z, r, power) { if (!walls(x, y, z, r, 4)) return null; const n = nW, w = W[0]; let near = 0; for (let i = 1; i < n; i++) if (W[i].d < W[near].d) near = i; const g = W[near].g, o = mark('sonic', { ...w, g, x, y, z }, r, 0); o.age = 0; for (let i = 0; i < n; i++) { damage(W[i].g, LOOK.sonic.hurt * power, W[i]); hurt.add(W[i].g); rain(W[i], mobile ? 16 : 34, 7); } audio?.impact?.(.9); return o; }
  // glass coming down the front of a building
  function rain(w, n, wide) { for (let i = 0; i < n; i++) { const a = R(-wide, wide), y = Math.max(1, w.y + R(-wide * .5, wide * .8)); if (y > (w.b.top ?? w.b.h)) continue; const f = R(.8, 3.2); bit(0, w.x - w.nz * a + w.nx * .15, y, w.z + w.nx * a + w.nz * .15, w.nx * f + R(-.6, .6), R(-.5, 1.6), w.nz * f + R(-.6, .6), R(.05, .14), Math.sqrt(y / 4.9) + R(.5, 1.6)); } }

  function burst(kind, K, w, r, f, k, dir) {
    const far = Math.hypot(w.x - cam.x, w.y - cam.y, w.z - cam.z); if (far > 420) return; const half = mobile ? .5 : 1, near = far > 160 ? .4 : 1, n = Math.round(K.stones * f * k * half * near), up = w.ny > .5, tx = -w.nz, tz = w.nx, sp = kind === 'punch' ? .55 : 1;
    for (let i = 0; i < n; i++) { const a = R(0, 6.3), q = Math.sqrt(Math.random()) * r * .62, o = Math.cos(a) * q, v = Math.sin(a) * q, s = Math.min(1, .09 + Math.random() ** 4 * .72 * Math.min(1.4, r / 2.4)), rod = Math.random() < .10, out = R(2.5, 9) * sp; stone(w.x + (up ? o : tx * o) + w.nx * .3, w.y + (up ? .4 : v), w.z + (up ? v : tz * o) + w.nz * .3, w.nx * out + tx * o * 1.6 + R(-1, 1), (up ? R(4, 9) : R(-.5, 5) + v * .9) * sp, w.nz * out + tz * o * 1.6 + R(-1, 1), rod ? .035 : s, rod ? .035 : s * R(.5, .9), rod ? R(.5, 1.3) : s * R(.7, 1.3), rod ? RUST : tone(w.b), R(16, 30)); }
    if (!up && K.glass) rain(w, Math.round(K.glass * f * half * near), Math.max(1.6, r * 1.5));
    for (let i = 0; i < K.stones * .8 * half * near; i++) bit(2, w.x + tx * R(-r, r) * .5, w.y + R(-r, r) * .5, w.z + tz * R(-r, r) * .5, w.nx * R(2, 12) + R(-3, 3), R(-1, 7), w.nz * R(2, 12) + R(-3, 3), R(.03, .08), R(.8, 1.8));
    for (let i = 0; i < K.dust * f * (mobile ? .6 : 1); i++) { const o = R(-r, r) * .5; puff(w.x + tx * o + w.nx * .5, w.y + R(-r, r) * .4, w.z + tz * o + w.nz * .5, r * .35, r * R(1, 1.8), R(1.8, 4), R(-.4, 1.2), .62, w.nx * R(1, 5) + tx * o, w.nz * R(1, 5) + tz * o); }
    if (kind === 'blast' || kind === 'missile') { const b = { life: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, heat: 1 }; for (let i = 0; i < 12 * half; i++) { b.life = R(.35, .85); b.vx = w.nx * R(1, 8) + R(-2, 2); b.vy = R(0, 5); b.vz = w.nz * R(1, 8) + R(-2, 2); b.s0 = r * .4; b.s1 = r * R(.8, 1.5); b.heat = R(.9, 1.25); blast.puff(w.x + w.nx * .4 + tx * R(-1, 1), w.y + R(-1, 1), w.z + w.nz * .4 + tz * R(-1, 1), b); } for (let i = 0; i < 8 * half; i++) { b.life = R(2, 4.5); b.vx = w.nx * R(.5, 2.5); b.vy = R(2, 4.5); b.vz = w.nz * R(.5, 2.5); b.s0 = r * .4; b.s1 = r * R(1.1, 2); b.heat = R(0, .2); blast.puff(w.x + w.nx * .6 + tx * R(-1, 1), w.y + R(0, 1.5), w.z + w.nz * .6 + tz * R(-1, 1), b); } for (let i = 0; i < 26 * half; i++) bit(1, w.x + w.nx * .3, w.y, w.z + w.nz * .3, w.nx * R(2, 14) + R(-6, 6), R(-2, 10), w.nz * R(2, 14) + R(-6, 6), R(.04, .09), R(.5, 1.3)); }
    if (kind === 'beam') { const o = cut.o, ex = o ? o.x + o.sx : w.x, ey = o ? o.y + o.sy : w.y, ez = o ? o.z + o.sz : w.z; for (let i = 0; i < (mobile ? 5 : 11); i++) bit(1, ex + w.nx * .1, ey, ez + w.nz * .1, w.nx * R(1, 6) + R(-2, 2), R(-1, 4), w.nz * R(1, 6) + R(-2, 2), R(.03, .07), R(.5, 1.2)); blast.puff(ex + w.nx * .3, ey, ez + w.nz * .3, { life: R(1, 2), vy: R(.8, 1.8), s0: .3, s1: R(1, 1.8), heat: .15 }); }
    if (kind === 'lightning') for (let i = 0; i < 34 * half; i++) bit(1, w.x + w.nx * .2, w.y, w.z + w.nz * .2, w.nx * R(1, 8) + R(-5, 5), R(-3, 8), w.nz * R(1, 8) + R(-5, 5), R(.04, .08), R(.4, 1));
    if (!K.flow) audio?.impact?.(clamp((kind === 'punch' ? .5 : .9) * (1 - far / 260), .05, 1));
  }

  /* ================================================================ strength and safety */
  const strength = (g) => g.str ||= clamp(24 + 1.9 * Math.sqrt(g.area * g.h), 70, 900);
  function shielded(g) { if (g.safe) return true; const near = (d, r) => { if (d.x < g.x0 - r || d.x > g.x1 + r || d.z < g.z0 - r || d.z > g.z1 + r) return false; for (const b of g.parts) { const o = rim(b.P, d.x, d.z); if (o.inn || o.d < r) return true; } return false; }; for (const d of city.doors || []) if (near(d, 4.5)) return true; for (const d of keep()) if (d && near(d, 4.5)) return true; return false; }
  function damage(g, n, w) {
    g.hurt = (g.hurt || 0) + n; hurt.add(g); const cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2; g.wx = (g.wx || 0) + (w.x - cx) * n; g.wz = (g.wz || 0) + (w.z - cz) * n; g.wy = Math.max(g.wy || 0, w.y); if (!T.falls || g.fall || g.h < 4 || g.area < 20) return;
    const S = strength(g), tall = g.h > T.tall; if (g.hurt < S * (tall && !g.cutAt ? T.topAt : 1)) return; if (shielded(g)) { g.hurt = Math.min(g.hurt, S * .4); g.safeNow = true; return; }
    collapse(g, tall && !g.cutAt ? 'top' : 'all');
  }

  /* ================================================================ collapse */
  const falls = Array.from({ length: NF }, (_, i) => ({ i, on: false, mode: '', g: null, t: 0, drop: 0, v: 0, lean: 0, max: 0, dx: 1, dz: 0, px: 0, pz: 0, cut: GONE, floor: 0, heap: null, roof: null, H: 0, done: false, quiet: 0 }));
  const heaps = Array.from({ length: NF }, (_, i) => makeHeap(i));
  function slotFor(mode) { for (const f of falls) if (!f.on) return f; if (mode === 'shake') return null; for (const f of falls) if (f.mode === 'shake') { f.g.fall = null; f.on = false; return f; } let best = null, bd = 0; for (const f of falls) if (f.done && !inView(f.g)) { const d = Math.hypot(f.g.x0 - cam.x, f.g.z0 - cam.z); if (d > bd) { bd = d; best = f; } } if (best && bd > T.away) { restore(best.g); return best; } return null; }
  function collapse(g, mode = 'all') {
    let f = g.fall || slotFor(mode); if (!f) return false; if (g.fall && !g.fall.done && g.fall.mode !== 'shake') return false; const cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2, L = Math.hypot(g.wx || 0, g.wz || 0); let dx = L > 1 ? g.wx / L : Math.sin(g.id), dz = L > 1 ? g.wz / L : Math.cos(g.id);
    const wide = Math.min(g.x1 - g.x0, g.z1 - g.z0), H = g.cutAt || g.h, slim = H / Math.max(4, wide); Object.assign(f, { on: true, mode, g, t: 0, drop: 0, v: 0, lean: 0, dx, dz, px: cx + dx * wide * .32, pz: cz + dz * wide * .32, cut: g.cutAt || GONE, floor: 0, H, done: false, max: clamp(.05 + slim * .085, .07, .42) }); g.fall = f; hurt.add(g); g.away = 0; dirty = true;
    if (mode === 'shake') return true; busy = Math.max(busy, 12); blast.crime?.('explosion', cx, cz); life.scare?.(cx, cz, 85); audio?.explosion?.(Math.hypot(cx - cam.x, cz - cam.z) * .7 + 12);
    if (mode === 'top') { f.at = clamp(Math.max(g.wy || 0, H * .5), H * .45, H * .8); f.solid = null; }
    // the houses around feel it
    let n = 0; walls(cx, Math.min(12, H * .4), cz, Math.max(g.x1 - g.x0, g.z1 - g.z0) * .5 + 14, 4); const near = []; for (let i = 0; i < nW; i++) if (W[i].g !== g) near.push({ ...W[i] }); for (const w of near) { if (n++ > 1) break; const q = mark('crack', w, R(2.6, 4), 0); q.y = Math.max(3, w.y); rain(w, 14, 5); if (!w.g.fall) collapse(w.g, 'shake'); } return true;
  }
  function ring(f, y, n, size, speed) { const g = f.g; for (let i = 0; i < n; i++) { const b = g.parts[Math.floor(Math.random() * g.parts.length)], P = b.P, k = Math.floor(Math.random() * P.length), p = P[k], q = P[(k + 1) % P.length], t = Math.random(), x = p.x + (q.x - p.x) * t, z = p.y + (q.y - p.y) * t, L = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = (q.y - p.y) / L, nz = -(q.x - p.x) / L; puff(x + nx * 2, y + R(.5, 3) + size * .15, z + nz * 2, size * R(.45, .75), size * R(1.2, 1.9), R(4.5, 9), R(.4, 2.6), .86, nx * speed * R(.7, 1.9), nz * speed * R(.7, 1.9)); } }
  function shed(f, y, n) { const g = f.g; for (let i = 0; i < n; i++) { const b = g.parts[Math.floor(Math.random() * g.parts.length)], P = b.P, k = Math.floor(Math.random() * P.length), p = P[k], q = P[(k + 1) % P.length], t = Math.random(), x = p.x + (q.x - p.x) * t, z = p.y + (q.y - p.y) * t, L = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = (q.y - p.y) / L, nz = -(q.x - p.x) / L, s = R(.3, 1.3), v = R(1.5, 7), big = i === 0 && Math.random() < .8; if (big) panel(x + nx * .6, y + R(2, 6), z + nz * .6, nx * v, R(0, 3), nz * v, Math.atan2(nx, nz), metro.dressOf(b), R(1.3, 2.3), f.i); else stone(x + nx * .5, y + R(0, 5), z + nz * .5, nx * v + R(-1, 1), R(-1, 5), nz * v + R(-1, 1), s, s * R(.25, .6), s * R(.8, 1.6), tone(b), 30, -1); } }
  const away = (g) => Math.hypot(Math.max(g.x0 - cam.x, 0, cam.x - g.x1), Math.max(g.z0 - cam.z, 0, cam.z - g.z1)), shake = (g, k) => { const d = away(g); blast.onShake(k * Math.max(0, 1 - d / 160)); };
  const top0 = (f) => Math.max(0, f.H - f.drop);
  function step(f, dt) {
    const g = f.g, k = mobile ? .5 : 1; f.t += dt; if (f.done) return; dirty = true;
    if (f.mode === 'shake') { f.lean = Math.sin(f.t * 27) * .0035 * Math.max(0, 1 - f.t / 2.6); if (f.t > 2.6) { f.on = false; f.lean = 0; g.fall = null; } return; }
    if (f.mode === 'top') return stepTop(f, dt);
    if (f.t < .9) { f.lean = Math.sin(f.t * 41) * .002 + f.t * .004; if ((f.quiet -= dt) < 0) { f.quiet = .12; ring(f, .5, 2 * k + 1, 4, 3); shed(f, R(2, Math.max(3, f.H * .6)), 2); shake(g, .35); } return; }
    // storey after storey gives way: free fall, held up a little at each floor
    f.v += T.gravity * .62 * dt; const fl = Math.floor(f.drop / 3.6); f.drop += f.v * dt; if (Math.floor(f.drop / 3.6) > fl) { f.v *= .86; f.floor++; if (f.floor % Math.max(1, Math.round(f.H / 36)) === 0) { ring(f, 1.2, Math.round(9 * k), 8 + Math.min(8, f.H * .08), 11); if (f.floor % 2) ring(f, Math.max(3, top0(f) * R(.2, .8)), Math.round(4 * k), 6, 5); shed(f, 3, Math.round(6 * k)); shake(g, .8); audio?.impact?.(clamp(1 - away(g) / 200, .05, 1)); } }
    f.lean = .004 + f.max * smooth(0, f.H * .75, f.drop); const top = Math.max(0, f.H - f.drop);
    for (const b of g.parts) b.top = Math.max(0, Math.min(b.h, f.cut) - f.drop); if (f.roof) f.roof.mesh.position.y = -f.drop, f.roof.mesh.updateMatrixWorld(true);
    if (!f.heap && f.drop > f.H * .34) { f.heap = heaps[f.i]; raise(f.heap, f, false); blast.harm?.(f.px + f.dx * 4, f.pz + f.dz * 4, Math.max(g.x1 - g.x0, g.z1 - g.z0) * .5 + 5, 45); }
    if (f.heap) f.heap.grow = smooth(f.H * .34, f.H * .95, f.drop);
    if (top < 2.2) finish(f);
  }
  function finish(f) {
    const g = f.g, k = mobile ? .5 : 1; f.done = true; f.drop = GONE; g.gone = true; g.str2 = 0; for (const b of g.parts) { b.top = 0; b.down = true; if (b.box) b.box.dead = true; } if (f.roof) { f.roof.on = false; f.roof.mesh.visible = false; f.roof = null; } if (!f.heap) { f.heap = heaps[f.i]; raise(f.heap, f, false); } f.heap.rise = true; f.heap.grow = Math.max(f.heap.grow, .9);
    for (const o of recs) if (o.on && o.g === g && o.kind !== KIND.sonic) { o.on = false; live--; } for (let i = 0; i < chipAt.length; i++) if (chipAt[i]?.g === g) hideChip(i);
    ring(f, 1, Math.round(26 * k), 13, 17); for (let i = 0; i < 16 * k; i++) puff(R(g.x0, g.x1), R(2, 9), R(g.z0, g.z1), 7, R(14, 22), R(7, 12), R(1.5, 5), .88, R(-2, 2), R(-2, 2)); shake(g, 1.2); audio?.explosion?.(away(g) * .6 + 8); scatter(f); blast.harm?.((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2, Math.max(g.x1 - g.x0, g.z1 - g.z0) * .5 + 3, 60); life.scare?.((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2, 85); unstick(g);
  }
  // blocks and slabs lying on and around the heap
  function scatter(f) { const g = f.g, n = Math.round(clamp(g.area / 4, 34, 130) * (mobile ? .5 : 1)); for (let i = 0; i < n; i++) { const b = g.parts[Math.floor(Math.random() * g.parts.length)], x = R(g.x0 - 2.5, g.x1 + 2.5), z = R(g.z0 - 2.5, g.z1 + 2.5), o = rim(b.P, x, z); if (!o.inn && o.d > 3) continue; const slab = Math.random() < .3, rod = Math.random() < .14, s = R(.4, 1.5); stone(x, city.heightAt(x, z) + R(.3, 2.5), z, R(-1, 1), R(-2, 0), R(-1, 1), rod ? .045 : slab ? R(1.4, 3) : s, rod ? .045 : slab ? .26 : s * R(.4, .8), rod ? R(1.4, 3) : slab ? R(1, 2.2) : s * R(.7, 1.3), rod ? RUST : tone(b), 30, f.i); } }

  // the top of a tower: it tips over the weak side, breaks loose and comes down in one piece
  const loose = new THREE.Mesh(new THREE.BufferGeometry(), metro.wallMat); loose.name = 'ruin top'; loose.castShadow = loose.receiveShadow = true; loose.frustumCulled = false; loose.visible = false; root.add(loose); { const g = loose.geometry; for (const [n, k] of [['position', 3], ['normal', 3], ['color', 4], ['aF', 4], ['aS', 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k)); }
  let looseOf = null; const piv = new THREE.Vector3(), lv = new THREE.Vector3();
  function stepTop(f, dt) {
    const g = f.g, k = mobile ? .5 : 1, cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2;
    if (f.t < 1.1) { f.lean = Math.sin(f.t * 33) * .0008; if ((f.quiet -= dt) < 0) { f.quiet = .16; ring(f, f.at, Math.round(3 * k) + 1, 5, 4); shed(f, f.at - 2, 2); shake(g, .3); } return; }
    if (!g.cutAt) {
      g.cutAt = f.cut = f.at; f.lean = 0; ring(f, f.at, Math.round(14 * k), 8, 7); for (const b of g.parts) { if (b.h > f.at) b.top = Math.max(0, f.at - .4); } g.hurt = Math.max(g.hurt, strength(g) * T.topAt); f.roof = heaps[f.i]; raise(f.roof, f, true); for (const o of recs) if (o.on && o.g === g && o.y > f.at + 2 && o.kind !== KIND.sonic) { o.on = false; live--; }
      if (!looseOf) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of g.parts) if (b.h > f.at + 1) { x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); } if (x1 > x0) { looseOf = f; f.ox = (x0 + x1) / 2; f.oz = (z0 + z1) / 2; f.arm = Math.min(x1 - x0, z1 - z0) * .5; f.rad = Math.hypot(x1 - x0, z1 - z0) * .5; f.high = g.h - f.at; f.tip = .02; f.rate = .10; f.free = false; loose.geometry.dispose(); loose.geometry = metro.shape(g.parts, f.at, f.ox, f.oz); loose.visible = true; lv.set(0, 0, 0); piv.set(f.ox + f.dx * f.arm, f.at, f.oz + f.dz * f.arm); } } if (looseOf !== f) { f.done = true; f.mode = 'cut'; shed(f, f.at, Math.round(14 * k)); return; }
    }
    ax.set(f.dz, 0, -f.dx);      // leaning towards (dx, dz)
    if (!f.free) { f.rate += (.10 + Math.sin(f.tip) * 1.35) * dt; f.tip += f.rate * dt; loose.quaternion.setFromAxisAngle(ax, f.tip); loose.position.set(-f.dx * f.arm, 0, -f.dz * f.arm).applyQuaternion(loose.quaternion).add(piv); if ((f.quiet -= dt) < 0) { f.quiet = .14; for (let i = 0; i < 2 + k * 2; i++) puff(piv.x + R(-1, 1) * f.arm, f.at + R(-1, 1), piv.z + R(-1, 1) * f.arm, 2, R(5, 8), R(2.5, 5), R(-1, .5), .66, f.dx * 2, f.dz * 2); shed(f, f.at, 2); } if (f.tip > .62) { f.free = true; const w = f.rate, h = f.high * .5; lv.set(f.dx * w * h * .8 + f.dx * 2.5, -w * f.arm, f.dz * w * h * .8 + f.dz * 2.5); } }
    else { lv.y -= T.gravity * dt; loose.position.addScaledVector(lv, dt); f.tip += Math.min(f.rate, .8) * dt; loose.quaternion.setFromAxisAngle(ax, f.tip); if ((f.quiet -= dt) < 0) { f.quiet = .07; puff(loose.position.x + R(-1, 1) * f.arm, loose.position.y, loose.position.z + R(-1, 1) * f.arm, 2, R(5, 9), R(2, 4), 0, .5); } }
    loose.updateMatrixWorld(true);      // the game only moves the things it knows about
    v3.set(0, f.high * .5, 0).applyQuaternion(loose.quaternion).add(loose.position); const low = v3.y - f.high * .5 * Math.abs(Math.cos(f.tip)) - f.arm * Math.abs(Math.sin(f.tip)) * .6; let hitB = false; if (f.free && (low < 1.5 || (hitB = othersAt(g, v3.x, v3.z, low + 2)))) smashTop(f, v3.x, Math.max(low, 0), v3.z, hitB);
  }
  function othersAt(g, x, z, y) { let r = false; parts(x, z, 1, (b) => { if (b.g !== g && !b.down && (b.top ?? b.h) > y && metro.within(b.P, x, z)) r = true; }); return r; }
  function smashTop(f, x, y, z, onRoof) {
    const g = f.g, k = mobile ? .5 : 1, b = g.parts[g.parts.length - 1], D = metro.dressOf(b); loose.visible = false; looseOf = null; f.done = true; f.mode = 'cut'; busy = Math.max(busy, 10);
    for (let i = 0; i < 36 * k; i++) { const a = R(0, 6.3), q = R(0, f.rad), s = R(8, 20); puff(x + Math.cos(a) * q, y + R(1, 7), z + Math.sin(a) * q, R(4, 7), R(12, 20), R(5, 10), R(.5, 5), .88, Math.cos(a) * s, Math.sin(a) * s); }
    for (let i = 0; i < 90 * k; i++) { const a = R(0, 6.3), q = R(0, f.rad), s = Math.min(2.4, .25 + Math.random() ** 2 * 2.2), v = R(1, 9), rod = Math.random() < .1; stone(x + Math.cos(a) * q, y + R(.5, f.high * .4), z + Math.sin(a) * q, Math.cos(a) * v, R(0, 8), Math.sin(a) * v, rod ? .05 : s, rod ? .05 : s * R(.2, .6), rod ? R(1, 2.6) : s * R(.7, 1.3), rod ? RUST : tone(b), R(28, 45)); } for (let i = 0; i < NP * .7; i++) panel(x + R(-1, 1) * f.rad * .7, y + R(2, f.high * .5), z + R(-1, 1) * f.rad * .7, R(-4, 4), R(0, 5), R(-4, 4), R(0, 6.3), D, R(1.4, 2.4));
    for (let i = 0; i < 120 * k; i++) bit(0, x + R(-1, 1) * f.rad, y + R(1, f.high * .5), z + R(-1, 1) * f.rad, R(-8, 8), R(0, 9), R(-8, 8), R(.06, .16), R(1.5, 3.5));
    blast.onShake(1.4 * Math.max(0, 1 - Math.hypot(x - cam.x, z - cam.z) / 220)); audio?.explosion?.(Math.hypot(x - cam.x, z - cam.z) * .5 + 5); life.scare?.(x, z, 90); if (y < 6) blast.harm?.(x, z, f.rad + 4, 130); props?.burst?.(x, y + 1, z, 40, 12);
    hit({ x, y: y + 3, z, kind: 'slam', power: onRoof ? 5 : 2.5, radius: 12 });
  }

  /* ================================================================ rubble */
  const heapMat = new THREE.MeshStandardMaterial({ roughness: .97, vertexColors: true }); heapMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vH, vHn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=(modelMatrix*vec4(position,1.)).xyz; vHn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vH, vHn;\n${GRIT}
      vec4 rgV(vec3 p){ vec3 i=floor(p), f=fract(p), id=i; float a=9., b=9.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 g=vec3(float(x),float(y),float(z)), k=i+g; vec3 o=g+vec3(rgH(k),rgH(k+7.1),rgH(k+3.7))-f; float d=max(max(abs(o.x),abs(o.y)*1.3),abs(o.z))+.25*length(o); if(d<a){ b=a; a=d; id=k; } else if(d<b) b=d; } return vec4(b-a,id); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec4 rA=rgV(vH*vec3(1.15,2.6,1.15)+rgN(vH*.9)*.8), rB=rgV(vH*vec3(3.7,5.5,3.7)+rA.yzw*.7); float rBig=step(.74,rgH(rA.yzw+2.)); vec3 rId=rBig>.5?rA.yzw:rB.yzw+50.; float rGap=rBig>.5?smoothstep(.0,.13,rA.x):smoothstep(.0,.26,rB.x), rT=rgH(rId+1.), rK=rgH(rId+4.);
      { vec3 a=mix(vec3(dot(vColor.rgb,vec3(.33))),vColor.rgb,.7)*.85, col=rT<.38?vec3(.33,.31,.285):rT<.72?a:rT<.86?vec3(.44,.42,.39):rT<.95?vec3(.23,.20,.18):vec3(.17,.12,.09); float g=rgN(vH*9.), h=rgN(vH*31.); diffuseColor.rgb=col*(.55+.6*rK)*(.75+.3*g+.25*h)*mix(.24,1.,rGap)*(.62+.7*rgN(vH*.8+7.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.37,.33)*(.7+.4*g),smoothstep(.45,.8,rgN(vH*.7+3.))*.55*rGap); }`)
      .replace('#include <normal_fragment_maps>', `{ vec3 t=vec3(rgH(rId+11.),rgH(rId+13.),rgH(rId+17.))-.5; vec3 w=normalize(normalize(vHn)+t*vec3(2.3,.4,2.3)+(vec3(rgN(vH*7.),.5,rgN(vH*7.+9.))-.5)*.5); normal=normalize((viewMatrix*vec4(w,0.)).xyz); }`); };
  heapMat.customProgramCacheKey = () => 'ruin-heap';
  function makeHeap(i) { const n = mobile ? T.gridPhone : T.grid, g = new THREE.BufferGeometry(), N = (n + 1) * (n + 1), ix = []; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const k = a * (n + 1) + b; ix.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); } for (const [k, c] of [['position', 3], ['normal', 3], ['color', 3]]) { const a = new THREE.BufferAttribute(new Float32Array(N * c), c); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.setIndex(ix); const m = new THREE.Mesh(g, null); m.name = 'ruin heap'; m.castShadow = m.receiveShadow = true; m.visible = false; m.frustumCulled = false; root.add(m); queueMicrotask(() => { m.material = heapMat; }); return { i, n, h: new Float32Array(N), mesh: m, on: false, roof: false, x0: 0, z0: 0, sx: 1, sz: 1, base: 0, grow: 1, rise: false }; }
  for (const h of heaps) h.mesh.material = heapMat;
  function raise(H, f, roof) {
    const g = f.g, n = H.n, sp = roof ? 0 : T.spill, L = g.parts.filter((b) => (roof ? b.h > f.at + .5 : b.lo < 3.5)); H.on = true; H.roof = roof; H.grow = roof ? 1 : 0; H.rise = false; H.x0 = Math.min(...L.map((b) => b.x0)) - sp; H.z0 = Math.min(...L.map((b) => b.z0)) - sp; H.sx = (Math.max(...L.map((b) => b.x1)) + sp - H.x0) / n; H.sz = (Math.max(...L.map((b) => b.z1)) + sp - H.z0) / n; H.base = roof ? f.at - 1.6 : 0; const tall = roof ? 1.5 : clamp(1.7 + f.H * .035 + Math.sqrt(g.area) * .05, 2.2, 6.2), P = H.mesh.geometry.attributes.position, A = H.mesh.geometry.attributes.color, t = toneOf(g.parts[0]), D = metro.dressOf(g.parts[0]).col, seed = g.id * 7.3;
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { let x = H.x0 + b * H.sx, z = H.z0 + a * H.sz, sd = -1e9, ex = x, ez = z; for (const q of L) { const o = rim(q.P, x, z), s = o.inn ? o.d : -o.d; if (s > sd) { sd = s; ex = o.x; ez = o.z; } } const k = a * (n + 1) + b; let y; if (roof) { y = sd > 0 ? tall * (.15 + .85 * noise(x * .33 + seed, z * .33)) + (noise(x * 1.1, z * 1.1) - .5) * .5 : -.6; if (sd < 0) { x = ex; z = ez; } y = Math.max(-.6, y); } else { const e = smooth(-sp, 4.2, sd); y = tall * e * (.45 + .75 * noise(x * .19 + seed, z * .19)) + (noise(x * .62, z * .62 + seed) - .5) * 1.1 * Math.min(1, e * 2.2) - .12 * (1 - smooth(0, .12, e)); }
      H.h[k] = y; P.setXYZ(k, x, H.base + y, z); const m = Math.random() < .5 ? t : D; A.setXYZ(k, m[0], m[1], m[2]); }
    P.needsUpdate = A.needsUpdate = true; H.mesh.geometry.computeVertexNormals(); H.mesh.geometry.attributes.normal.needsUpdate = true; H.mesh.position.set(0, 0, 0); H.mesh.scale.y = roof ? 1 : .001; H.mesh.updateMatrixWorld(true); H.mesh.visible = true;
  }
  function heapAt(x, z) { let y = -99; for (const H of heaps) { if (!H.on || H.roof) continue; const u = (x - H.x0) / H.sx, v = (z - H.z0) / H.sz; if (u < 0 || v < 0 || u >= H.n || v >= H.n) continue; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (H.n + 1) + i; y = Math.max(y, ((H.h[k] * (1 - a) + H.h[k + 1] * a) * (1 - b) + (H.h[k + H.n + 1] * (1 - a) + H.h[k + H.n + 2] * a) * b) * H.grow); } return y; }
  /** how high a building in Port Calder still stands here: its roofs are kept in one table that does not know about ruins */
  function lidAt(x, z) { for (const f of falls) { const g = f.g; if (!f.on || !g.home || x < g.x0 - .5 || x > g.x1 + .5 || z < g.z0 - .5 || z > g.z1 + .5) continue; return f.done && f.drop === GONE ? 0 : f.drop || g.cutAt ? Math.max(0, (g.cutAt || g.h) - (f.drop === GONE ? 1e4 : f.drop)) : 1e4; } return 1e4; }

  /* ================================================================ whole again */
  const inView = (g) => seen((g.x0 + g.x1) / 2, g.h / 2, (g.z0 + g.z1) / 2, Math.hypot(g.x1 - g.x0, g.h, g.z1 - g.z0) / 2 + 6);
  function hideChip(i) { m4.makeScale(0, 0, 0); chips.setMatrixAt(i, m4); chips.instanceMatrix.needsUpdate = true; chipAt[i] = null; }
  function restore(g) {
    const f = g.fall; if (f) { if (looseOf === f) { looseOf = null; loose.visible = false; } const H = heaps[f.i]; H.on = false; H.mesh.visible = false; f.on = false; f.heap = f.roof = null; f.done = false; f.drop = 0; f.cut = GONE; debris.free(f.i); for (let k = 0; k < NP; k++) if (panels[k].st && panels[k].heap === f.i) { panels[k].st = 0; setPanel(k, 0); } }
    const was = g.gone; g.fall = null; g.gone = false; g.cutAt = 0; g.hurt = g.wx = g.wz = g.wy = 0; g.safeNow = false; for (const b of g.parts) { b.down = false; b.top = undefined; if (b.box) b.box.dead = false; } for (const o of recs) if (o.on && o.g === g) { o.on = false; live--; } for (let i = 0; i < chipAt.length; i++) if (chipAt[i]?.g === g) hideChip(i); hurt.delete(g); dirty = true; if (was) unstick(g);
  }
  /** nobody and no car is left inside a wall */
  function unstick(g) { const free = (o, r) => { if (!o || o.x < g.x0 - 3 || o.x > g.x1 + 3 || o.z < g.z0 - 3 || o.z > g.z1 + 3) return; let q = city.resolveCircle(o.x, o.z, r); if (!q.hit) return; const x0 = o.x, z0 = o.z; for (let i = 0; i < 4 && q.hit; i++) { o.x = q.x; o.z = q.z; q = city.resolveCircle(o.x, o.z, r); } if (!q.hit) return;
      // wall to wall with the next house: the nearest open ground
      for (let d = 3; d < 90; d += 2.5) for (let a = 0; a < 6.28; a += .52) { const x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d; if (!city.resolveCircle(x, z, r + .3).hit && !city.isWater(x, z)) { o.x = x; o.z = z; return; } } };
      for (const c of life.cars || []) free(c, 1.1); for (const k of life.walkers || []) free(k, .35); for (const o of own()) free(o, 1); }

  /* ================================================================ what the shader is told */
  const home = []; let looked = false; const picks = [];
  function push() {
    dirty = false; let n = 0; picks.length = 0; if (live) for (const o of recs) if (o.on) { o.score = Math.hypot(o.x - cam.x, o.y - cam.y, o.z - cam.z) / (o.r + o.len * .3 + 1) * (seen(o.x + o.sx / 2, o.y + o.sy / 2, o.z + o.sz / 2, o.r * 3.5 + o.len) ? 1 : 4) * (o.up ? .85 : 1); picks.push(o); }
    if (picks.length > NS) picks.sort((a, b) => a.score - b.score); for (const o of picks) { o.up = n < NS; if (o.up) o.at = n++; } RU.uRuN.value = n; feed();
    let m = 0; for (const f of falls) { if (!f.on) continue; const g = f.g; RU.uRfA.value[m].set(g.x0 - 3, g.z0 - 3, g.x1 + 3, g.z1 + 3); RU.uRfB.value[m].set(g.id, f.drop, f.lean, f.cut); RU.uRfC.value[m].set(f.px, f.pz, f.dx, f.dz); m++; } RU.uRfN.value = m; dress();
  }
  function feed() { for (const o of picks) { if (!o.on || !o.up) continue; const i = o.at; RU.uRuA.value[i].set(o.x, o.y, o.z, o.r); RU.uRuB.value[i].set(o.kind, o.age, o.seed, o.kind === 10 ? o.wet : o.fire); RU.uRuC.value[i].set(o.sx, o.sy, o.sz, o.dur); } }
  const REACH = [2.7, 2.7, 9, 2.7, 2.7, 2.7, 2.7, 5.4, 1, 1, 3.4, 2.7];
  function touched(m) { const s = m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere), c = s.center; for (const o of picks) if (o.on && o.up && Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z) < s.radius + o.r * REACH[o.kind] + o.len + .5) return true; for (const f of falls) if (f.on) { const g = f.g, dx = Math.max(g.x0 - c.x, 0, c.x - g.x1), dz = Math.max(g.z0 - c.z, 0, c.z - g.z1); if (Math.hypot(dx, dz) < s.radius + 4) return true; } return false; }
  function wear(m, base) { const on = touched(m), t = twin.get(base); if (on === !!m.userData.worn) return; m.userData.worn = on; m.material = on ? t[0] : base; m.customDepthMaterial = on ? t[1] || undefined : undefined; }
  function dress() { if (!looked) { looked = true; city.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && twin.has(o.material)) home.push([o, o.material]); }); } for (const [m, b] of home) wear(m, b); for (const id in metro.cities) for (const p of metro.cities[id].parts) { if (p.mesh && twin.has(p.mat)) wear(p.mesh, p.mat); if (p.shell) wear(p.shell, metro.wallMat); } }
  metro.onShow = (m) => { if (live || RU.uRfN.value) for (const [base] of twin) if (m.material === base) return wear(m, base); };

  /* ================================================================ every frame */
  function update(dt, camera) {
    clock += dt; camera.updateMatrixWorld(); debris.update(dt, camera); touch.update(dt, camera); cam.copy(camera.position); if (blast.day) blast.day.value = 1 - metro.night * .93; if (!live && !hurt.size && !panMesh.visible) { if (dirty) push(); return; }
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv); RU.uRuD.value.set(metro.night, clock % 1000); busy = Math.max(0, busy - dt);
    for (const f of falls) if (f.on) { step(f, dt); const H = f.heap; if (H) { if (H.rise && H.grow < 1) H.grow = Math.min(1, H.grow + dt * .6); H.mesh.scale.y = Math.max(.001, H.grow); H.mesh.updateMatrixWorld(true); } }
    movePanels(dt);
    for (const o of recs) { if (!o.on) continue; o.age += dt; if (o.kind === 10 && clock - o.last > 14) o.wet = Math.max(.0, o.wet - dt / 60); o.fire = o.burn > 0 ? Math.min(1, o.burn / 6) : 0; if (o.burn > 0) { o.burn -= dt; const d = Math.hypot(o.x - cam.x, o.y - cam.y, o.z - cam.z); if (d < 170 && (o.due -= dt) < 0) { o.due = (mobile ? .22 : .11) * R(.7, 1.3); const s = o.r * .32, a = R(-s, s) * 1.2, hot = Math.random() < .62; fireP.life = hot ? R(.5, .95) : R(2, 3.6); fireP.vx = o.nx * .5; fireP.vz = o.nz * .5; fireP.vy = hot ? R(1.2, 2.6) : R(1.6, 3); fireP.s0 = hot ? .5 : .8; fireP.s1 = hot ? R(.7, 1.4) : R(2.2, 4); fireP.heat = hot ? R(.75, 1.1) * o.fire : .06; blast.puff(o.x - o.nz * a + o.nx * .15, o.y + R(-s, s * .3), o.z + o.nx * a + o.nz * .15, fireP); } } }
    pickT -= dt; if (dirty && (pickT < 0 || falls.some(moving)) || pickT < -.5) { pickT = .1; push(); } else feed();
    // a building nobody can see and that is well away is mended
    lookT -= dt; if (lookT < 0) { lookT = .5; for (const g of hurt) { if (g.fall && !g.fall.done) continue; if (away(g) >= T.away && !inView(g)) { g.away = (g.away || 0) + .5; if (g.away >= T.wait) restore(g); } else g.away = 0; } for (let i = 0; i < chipAt.length; i++) if (chipAt[i] && clock - chipAt[i].t > 90 && !seen(chipAt[i].x, 2, chipAt[i].z, 2)) hideChip(i); }
  }
  const fireP = { life: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, heat: 1 }, moving = (f) => f.on && !f.done;
  function clear() { for (const g of [...hurt]) restore(g); for (const f of falls) if (f.on) restore(f.g); debris.clear(); touch.clear(); for (const o of panels) o.st = 0; panMesh.visible = false; chips.count = nextM = 0; chipAt.length = 0; cut.o = null; push(); }

  metro.heap = (x, z) => (RU.uRfN.value ? heapAt(x, z) : -99); metro.lid = (x, z) => (RU.uRfN.value ? lidAt(x, z) : 1e4);
  const api = { touch, hit, ground: debris.ground, update, clear, collapse, restore, at: (x, y, z, reach = 4) => (walls(x, y, z, reach, 1) ? W[0].g : null), shielded, strength, get state() { return { wounds: live, damaged: hurt.size, falling: falls.filter(moving).length, down: falls.filter((f) => f.on && f.g.gone).length, ...debris.state }; }, recs, falls, heaps, LOOK }; blast.ruin = api; return api;
}
