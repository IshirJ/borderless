// AMBIENT - the small life of a street: gulls over the water, pigeons that burst off the pavement, paper the wind carries,
// paint and posters on the walls, and machines for cash and cold drinks. Everything is made round the player and reused.
import * as THREE from 'three';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), W = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), HID = new THREE.Matrix4().makeTranslation(0, -400, 0);
const WORDS = ['TIDE', 'KALO', 'NOVA', 'RUE 9', 'ZEPH', 'MOTH'], BILLS = [['THE LOW NOTES', 'one night only', '#c8402c', '#f6e7c8'], ['LOST PARROT', 'answers to Duke', '#f2ecdc', '#26262a'], ['NIGHT MARKET', 'every Friday', '#1f3d4a', '#ffd070'], ['VOTE NOBODY', 'he listens', '#e8e2d0', '#a02c24'], ['ROOFTOP FILMS', 'bring a chair', '#40264f', '#f3b8d0'], ['ROOM TO LET', 'no drummers', '#e9d44a', '#23201a']];

export function createAmbient(g, { mobile }) {
  const { scene, city, say, audio } = g, sets = {}, last = { x: 1e9, z: 1e9 }; let t = 0, ready = false;
  const NB = mobile ? 14 : 26, NL = mobile ? 14 : 34, NW = mobile ? 26 : 56, NM = mobile ? 6 : 12;

  /* ------------------------------------------------ walls: paint, posters, machines */
  const key = (x, z) => Math.floor(x / 24) * 65536 + Math.floor(z / 24);
  /** called once per town with every wall that stands on a street; the doors have taken their places already */
  function walls(id, L, slot) {
    const G = sets[id] = new Map(), put = (o) => { const k = key(o.x, o.z); if (!G.has(k)) G.set(k, []); G.get(k).push(o); }; let run = 0;
    for (const w of L) {
      const r = hash(w.x, w.z); if (w.L < 4 || w.rd > 8) continue; run += w.L; const free = w.segs && w.segs.filter((q) => (q.g < 2 || q.g === 24) && q.b - q.a > 3.4).sort((p, q) => q.b - q.a - p.b + p.a)[0]; if (w.segs && !free) continue; const glass = !w.segs && w.b.h > 9 && (w.b.st?.[1] ?? .37) > .22, kind = run > 210 ? 'machine' : !glass && r < .5 ? 'paint' : glass && r < .17 ? 'shut' : r < .45 ? 'bill' : null;      // paint only on bare walls: shop windows get posters
      if (!kind) continue;
      if (kind === 'shut') {      // a closed shop: the shutter fills one window bay exactly
        const n = Math.max(1, Math.floor(w.L / 4.8 + .5)), cw = w.L / n, k0 = Math.floor(hash(w.z, w.x) * n); for (let i = 0; i < n; i++) { const o = ((k0 + i) % n + .5) * cw - w.L / 2; if (w.used.some((u) => Math.abs(u - o) < cw / 2 + .75)) continue; w.used.push(o); put({ x: w.x + w.tx * o, z: w.z + w.tz * o, nx: w.nx, nz: w.nz, h: w.h, kind, c: 12 + Math.floor(r * 997) % 6, w: cw * .93, hh: 2.8, y: .44 }); break; } continue; }
      const t0 = free ? (free.a + free.b) / 2 - w.L / 2 : (hash(w.z, w.x) - .5) * (w.L - 3), a = slot(w, t0, kind === 'paint' ? 3.6 : 2.4); if (a === null || (free && (a + w.L / 2 < free.a + 1.2 || a + w.L / 2 > free.b - 1.2))) continue; w.used.push(a); const at = (o) => ({ x: w.x + w.tx * o, z: w.z + w.tz * o, nx: w.nx, nz: w.nz, h: w.h });
      if (kind === 'machine') { run = 0; put({ ...at(a), kind, cash: r < .5, taken: 0 }); }
      else if (kind === 'paint') put({ ...at(a), kind, c: Math.floor(r * 997) % 6, w: 3.1, hh: 1.5, y: .35 + r });
      else for (let i = 0, n = 1 + Math.floor(r * 37) % 3; i < n; i++) put({ ...at(a + (i - (n - 1) / 2) * .74), kind, c: 6 + (Math.floor(r * 997) + i * 2) % 6, w: .66, hh: .96, y: 1.05 + hash(i, r) * .12, tilt: (hash(r, i) - .5) * .06 });
    }
  }
  const drop = (id) => { delete sets[id]; last.x = 1e9; };
  let quad = null, box = null, spots = [];
  function atlas() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 2048; const q = c.getContext('2d'); q.textAlign = 'center'; q.textBaseline = 'middle';
    const INK = ['#e8483a', '#2fb5c9', '#f2c230', '#8c55c8', '#5bbf5a', '#ef7fb0'];
    for (let j = 0; j < 12; j++) { const i = j % 6, x = i % 2 * 512, y = Math.floor(i / 2) * 256 + (j > 5 ? 1024 : 0); q.save(); q.beginPath(); q.rect(x, y, 512, 256); q.clip();
      if (j > 5) { q.fillStyle = ['#70767a', '#5d6a63', '#7c746a'][i % 3]; q.fillRect(x, y, 512, 256); for (let k = 0; k < 256; k += 10) { q.fillStyle = 'rgba(0,0,0,.30)'; q.fillRect(x, y + k, 512, 2); q.fillStyle = 'rgba(255,255,255,.13)'; q.fillRect(x, y + k + 3, 512, 2); } q.fillStyle = '#3a3e41'; q.fillRect(x, y + 244, 512, 12); q.fillRect(x, y, 7, 256); q.fillRect(x + 505, y, 7, 256); if (i === 4) { q.restore(); continue; } } q.translate(x + 256, y + 132); q.rotate(-.05 + (i % 3) * .04);
      for (let k = 0; k < 90; k++) { q.fillStyle = INK[(i + k % 2 * 2) % 6]; q.globalAlpha = .25; q.beginPath(); q.arc(rnd(-215, 215), rnd(-80, 80), rnd(1, 7), 0, TAU); q.fill(); } q.globalAlpha = 1; q.font = '900 150px Impact, Arial Black, sans-serif'; q.lineJoin = 'round';
      const s = WORDS[i]; [...s].forEach((ch, k) => { const n = s.length, X = (k - (n - 1) / 2) * 400 / n, Y = k % 2 ? 9 : -9; q.save(); q.translate(X, Y); q.rotate((k % 2 ? 1 : -1) * .09); q.scale(1.18, 1); q.strokeStyle = '#15151a'; q.lineWidth = 26; q.strokeText(ch, 7, 8); q.strokeStyle = '#f4f1e8'; q.lineWidth = 12; q.strokeText(ch, 0, 0); const gr = q.createLinearGradient(0, -70, 0, 70); gr.addColorStop(0, INK[i]); gr.addColorStop(1, INK[(i + 2) % 6]); q.fillStyle = gr; q.fillText(ch, 0, 0); q.restore(); });
      q.strokeStyle = INK[i]; q.lineWidth = 3; for (let k = 0; k < 7; k++) { const X = rnd(-190, 190); q.beginPath(); q.moveTo(X, 50); q.lineTo(X, 50 + rnd(15, 65)); q.stroke(); } q.restore(); }
    BILLS.forEach(([a, b, bg, fg], i) => { const x = i % 6 * 170, y = 768; q.fillStyle = bg; q.fillRect(x + 3, y + 3, 164, 250); q.fillStyle = fg; if (i % 2) { q.beginPath(); q.arc(x + 85, y + 92, 48, 0, TAU); q.fill(); q.fillStyle = bg; q.beginPath(); q.arc(x + 98, y + 84, 34, 0, TAU); q.fill(); } else for (let k = 0; k < 6; k++) q.fillRect(x + 26 + k * 20, y + 128 - 90 * hash(i, k), 13, 90 * hash(i, k)); q.fillStyle = fg; q.font = '800 25px Arial Narrow, Arial, sans-serif'; a.split(' ').slice(0, 1).forEach((s) => q.fillText(s, x + 85, y + 164, 150)); q.fillText(a.split(' ').slice(1).join(' '), x + 85, y + 191, 150); q.font = '500 16px Georgia, serif'; q.fillText(b, x + 85, y + 222, 150); q.globalAlpha = .16; q.fillStyle = '#5c4a30'; for (let k = 0; k < 8; k++) q.fillRect(x + 3 + rnd(0, 150), y + 3, rnd(1, 9), 250); q.globalAlpha = 1; });
    const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 4; return T;
  }
  function make() {
    ready = true; const G = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < NW; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); for (const [n, s] of [['position', 3], ['normal', 3], ['uv', 2]]) G.setAttribute(n, new THREE.BufferAttribute(new Float32Array(NW * 4 * s), s)); G.setIndex(ix);
    quad = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: atlas(), transparent: true, alphaTest: .12, roughness: .85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); quad.receiveShadow = true;
    const parts = (L) => { const P = [], N = [], C = [], I = []; for (const [x, y, z, w, h, d, c] of L) { const b = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), o = P.length / 3; P.push(...b.attributes.position.array); N.push(...b.attributes.normal.array); for (let i = 0; i < 24; i++) C.push(...c); I.push(...[...b.index.array].map((i) => i + o)); b.dispose(); } const B = new THREE.BufferGeometry(); for (const [n, a] of [['position', P], ['normal', N], ['color', C]]) B.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); B.setIndex(I); return B; };
    const K = [.035, .04, .045], S = [.42, .44, .45], lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 }); lamp.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += max(vColor.rgb - 1., 0.) * .5;'); };      // colours over 1 are lit panels
    const cans = []; for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) cans.push([-.29 + k * .12, .74 + r * .27, .395, .075, .17, .03, [[1.5, .12, .08], [.1, .5, 1.5], [1.4, 1.0, .1], [.15, 1.3, .3]][(r + k) % 4]]);
    box = { cash: new THREE.InstancedMesh(parts([[0, 0, .24, .86, 1.75, .48, [.05, .13, .24]], [0, 1.75, .27, .92, .3, .54, [.07, .22, .42]], [0, 1.8, .545, .7, .18, .02, [1.6, 1.7, 1.9]], [0, 1.16, .485, .5, .38, .02, [.35, 1.5, 1.7]], [0, .92, .54, .5, .05, .16, S], [-.13, .95, .6, .2, .03, .06, K], [.22, 1.0, .49, .12, .02, .03, [.2, 1.6, .4]], [0, .7, .49, .34, .05, .03, K]]), lamp, NM),
      drink: new THREE.InstancedMesh(parts([[0, 0, .19, .96, 1.9, .38, [.36, .03, .03]], [-.06, .66, .383, .72, 1.12, .01, [1.25, 1.3, 1.32]], [.39, .9, .385, .12, .5, .02, K], [.39, 1.3, .4, .07, .05, .02, [.3, 1.6, .5]], [0, .18, .385, .6, .22, .02, K], ...cans]), lamp, NM) };
    for (const m of [quad, box.cash, box.drink]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'street extras'; m.castShadow = m !== quad; m.receiveShadow = true; scene.add(m); }
  }
  function lay(px, pz) {
    const L = [], R = mobile ? 2 : 4, a0 = Math.floor(px / 24), c0 = Math.floor(pz / 24); for (const id in sets) for (let a = a0 - R; a <= a0 + R; a++) for (let c = c0 - R; c <= c0 + R; c++) for (const o of sets[id].get(a * 65536 + c) || []) { o.q = (o.x - px) ** 2 + (o.z - pz) ** 2; L.push(o); } L.sort((a, b) => a.q - b.q);
    const D = L.filter((o) => o.kind !== 'machine').slice(0, NW), P = quad.geometry.attributes.position, N = quad.geometry.attributes.normal, U = quad.geometry.attributes.uv; quad.geometry.setDrawRange(0, D.length * 6);
    D.forEach((o, i) => { const tx = o.nz, tz = -o.nx, s = Math.sin(o.tilt || 0), [u0, v0, uw, vh] = o.c < 6 ? [o.c % 2 / 2, 1 - (Math.floor(o.c / 2) + 1) / 8, .5, .125] : o.c < 12 ? [(o.c - 6) * 170 / 1024, .5, 170 / 1024, .125] : [o.c % 2 / 2, .5 - (Math.floor((o.c - 12) / 2) + 1) / 8, .5, .125]; [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([a, b], k) => { const A = a * o.w / 2 - (b - .5) * o.hh * s, y = o.y + b * o.hh + a * o.w / 2 * s; P.setXYZ(i * 4 + k, o.x + tx * A + o.nx * .05, y, o.z + tz * A + o.nz * .05); N.setXYZ(i * 4 + k, o.nx, 0, o.nz); U.setXY(i * 4 + k, u0 + (a + 1) / 2 * uw, v0 + b * vh); }); }); P.needsUpdate = N.needsUpdate = U.needsUpdate = true;
    spots = L.filter((o) => o.kind === 'machine'); for (const [m, cash] of [[box.cash, true], [box.drink, false]]) { const S = spots.filter((o) => o.cash === cash).slice(0, NM); S.forEach((o, i) => m.setMatrixAt(i, M.compose(V.set(o.x + o.nx * .02, city.heightAt(o.x + o.nx, o.z + o.nz), o.z + o.nz * .02), Q.setFromAxisAngle(UP, o.h), ONE))); m.count = S.length; m.instanceMatrix.needsUpdate = true; }
  }
  /** the machine you stand at, if any */
  function machine(x, z) { for (const o of spots) if (Math.hypot(o.x + o.nx * .8 - x, o.z + o.nz * .8 - z) < 1.05) return o; return null; }
  const prompt = (x, z) => { const o = machine(x, z); return !o ? null : o.cash ? (o.taken > t ? 'Out of order' : 'Break open the cash machine') : 'Cold drink, $2'; };
  function use(x, z) {
    const o = machine(x, z); if (!o) return false; const J = g.jobs;
    if (!o.cash) { if (!J?.spend(2)) say('Two dollars. You do not have two dollars.'); else { g.heal?.(25); audio?.click?.(); say('Cold, sweet, gone in four seconds. You feel better.'); } return true; }
    if (o.taken > t) { say('It is still wrapped in police tape.'); return true; } o.taken = t + 600; const n = 120 + Math.floor(Math.random() * 380); J?.earn(n); g.crime?.(1, o.x, o.z); audio?.click?.(); say(`The front gives way. $${n}, and an alarm.`, 'good'); return true;
  }

  /* ------------------------------------------------ birds */
  const birds = Array.from({ length: NB }, (_, i) => ({ gull: i % 5 < 2, on: false, x: 0, y: 0, z: 0, h: 0, ph: Math.random() * TAU, fly: 0, vx: 0, vy: 0, vz: 0, cx: 0, cz: 0, R: 20, wait: Math.random() * 3 })); let bodyM = null, wingM = null, home = null;
  function hatch() {
    const b = new THREE.SphereGeometry(1, 7, 5).scale(.055, .055, .15), h = new THREE.SphereGeometry(1, 6, 4).scale(.035, .038, .045).translate(0, .06, .13), tail = new THREE.BoxGeometry(.07, .012, .11).translate(0, .005, -.17), P = [], N = [], C = [], I = []; for (const [q, c] of [[b, 1], [h, .72], [tail, .5]]) { const o = P.length / 3; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) C.push(c, c, c); I.push(...[...q.index.array].map((i) => i + o)); q.dispose(); }
    const G = new THREE.BufferGeometry(); for (const [n, a] of [['position', P], ['normal', N], ['color', C]]) G.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); G.setIndex(I);
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .07, .17, .01, .05, .33, 0, -.04, .16, 0, -.07, 0, 0, -.06], 3)); wing.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, .9, .9, .9, .35, .35, .35, .75, .75, .75, 1, 1, 1], 3)); wing.setIndex([0, 1, 4, 1, 3, 4, 1, 2, 3]); wing.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }); bodyM = new THREE.InstancedMesh(G, mat, NB); wingM = new THREE.InstancedMesh(wing, mat, NB * 2); const c = new THREE.Color(); birds.forEach((o, i) => { c.set(o.gull ? '#f0f1ee' : ['#7d8590', '#6a6f7a', '#8f8d8a', '#54565e'][i % 4]); bodyM.setColorAt(i, c); wingM.setColorAt(i * 2, c); wingM.setColorAt(i * 2 + 1, c); });
    for (const m of [bodyM, wingM]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'birds'; m.castShadow = !mobile; scene.add(m); }
  }
  const pave = (x, z) => city.surfaceAt(x, z) === 'stone' && !city.resolveCircle(x, z, .5).hit;
  function seat(b, px, pz) {      // out of sight or far off, then back into the picture
    if (b.gull) { for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, d = rnd(30, 120), x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d; if (city.isWater(x, z) || city.surfaceAt(x, z) === 'sand') { Object.assign(b, { on: true, cx: x, cz: z, R: rnd(9, 30), y: rnd(9, 26), fly: 1, h: Math.random() * TAU, k: Math.random() < .5 ? 1 : -1 }); return; } } b.wait = 4; return; }
    if (!home || Math.hypot(home.x - px, home.z - pz) > 75 || home.scared > t) { home = null; for (let i = 0; i < 9 && !home; i++) { const a = Math.random() * TAU, d = rnd(16, 42), x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d; if (pave(x, z)) home = { x, z, scared: 0 }; } if (!home) { b.wait = 2; return; } }
    const x = home.x + rnd(-2.6, 2.6), z = home.z + rnd(-2.6, 2.6); if (!pave(x, z)) { b.wait = .3; return; } Object.assign(b, { on: true, x, z, y: city.heightAt(x, z), h: Math.random() * TAU, fly: 0, hop: rnd(0, 3) });
  }
  function flock(dt, px, pz, py, speed) {
    if (!bodyM) hatch(); let scare = null; if (home && !(home.scared > t)) { const d = Math.hypot(home.x - px, home.z - pz); if (d < 3.6 + speed * .55 && py < 8) scare = [px, pz]; else for (const c of g.life?.cars || []) if (Math.hypot(c.x - home.x, c.z - home.z) < 4) { scare = [c.x, c.z]; break; } }
    if (scare) { home.scared = t + 14; audio?.flap?.(); }
    for (let i = 0; i < NB; i++) { const b = birds[i]; if (!b.on) { bodyM.setMatrixAt(i, HID); wingM.setMatrixAt(i * 2, HID); wingM.setMatrixAt(i * 2 + 1, HID); if ((b.wait -= dt) < 0) { b.wait = rnd(.4, 2); seat(b, px, pz); } continue; }
      let flap = 0, pitch = 0, roll = 0, s = b.gull ? 2.1 : 1; if (b.gull) { b.h += b.k * dt * 7.5 / b.R; b.x = b.cx + Math.sin(b.h) * b.R; b.z = b.cz + Math.cos(b.h) * b.R; const y = b.y + Math.sin(t * .5 + b.ph) * 1.6, beat = Math.sin(t * .23 + b.ph * 3) > .25; flap = beat ? Math.sin(t * 11 + b.ph) * .55 : .16 + Math.sin(t * 2 + b.ph) * .05; roll = -b.k * .35; if (Math.hypot(b.cx - px, b.cz - pz) > 190) b.on = false; M.compose(V.set(b.x, y, b.z), Q.setFromEuler(E.set(0, b.h + b.k * Math.PI / 2, roll, 'YXZ')), ONE.setScalar(s)); }
      else { if (scare && !b.fly) { b.fly = .001; const a = Math.atan2(b.x - scare[0], b.z - scare[1]) + rnd(-.7, .7), v = rnd(4.5, 7.5); b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; b.vy = rnd(3.2, 5.4); b.h = a; }
        if (b.fly) { b.fly += dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.vy = Math.max(.6, b.vy - dt * .9); flap = Math.sin(t * 34 + b.ph) * .95; pitch = -.35; if (b.fly > 6) b.on = false; } else { if ((b.hop -= dt) < 0) { b.hop = rnd(.5, 3.4); b.h += rnd(-1.4, 1.4); b.go = Math.random() < .6 ? .7 : 0; } if (b.go > 0) { b.go -= dt; const x = b.x + Math.sin(b.h) * dt * .42, z = b.z + Math.cos(b.h) * dt * .42; if (pave(x, z)) { b.x = x; b.z = z; } } else pitch = Math.max(0, Math.sin(t * 5 + b.ph)) * .75; if (Math.hypot(b.x - px, b.z - pz) > 80) b.on = false; }
        M.compose(V.set(b.x, b.y + .1, b.z), Q.setFromEuler(E.set(pitch, b.h, 0, 'YXZ')), ONE.setScalar(s)); }
      bodyM.setMatrixAt(i, M); const folded = !b.gull && !b.fly; for (const k of [0, 1]) { E.set(0, folded ? (k ? -1.32 : 1.32) : 0, k ? Math.PI - flap : flap, 'ZYX'); W.makeRotationFromEuler(E); if (k) { W.makeRotationZ(-flap).scale(V.set(-1, 1, 1)); if (folded) W.makeRotationY(-1.4).scale(V.set(-1, 1, 1)); } else { W.makeRotationZ(flap); if (folded) W.makeRotationY(1.4); } W.setPosition(k ? -.035 : .035, .03, folded ? .02 : 0); wingM.setMatrixAt(i * 2 + k, W.premultiply(M)); } }
    ONE.setScalar(1); bodyM.instanceMatrix.needsUpdate = wingM.instanceMatrix.needsUpdate = true;
  }

  /* ------------------------------------------------ paper on the wind */
  const bits = Array.from({ length: NL }, () => ({ x: 0, y: -400, z: 0, vx: 0, vy: 0, vz: 0, r: 0, s: 0, f: 0, on: false, rest: 0 })); let litter = null, gust = 0, wa = Math.random() * TAU;
  function blow(dt, px, pz, wx, wz) {
    if (!litter) { const G = new THREE.PlaneGeometry(.2, .28, 2, 2).rotateX(-Math.PI / 2), P = G.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, ((i * 7) % 5) * .012); G.computeVertexNormals(); litter = new THREE.InstancedMesh(G, new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide }), NL); const c = new THREE.Color(); for (let i = 0; i < NL; i++) litter.setColorAt(i, c.set(['#d9d5c8', '#c9c0a4', '#e6e4de', '#9b7a4e', '#7e8f5a', '#c8b48a'][i % 6])); litter.frustumCulled = false; litter.matrixAutoUpdate = false; litter.name = 'litter'; litter.receiveShadow = true; scene.add(litter); }
    wa += Math.sin(t * .07) * dt * .06; gust = Math.max(0, Math.sin(t * .31) * Math.sin(t * .83 + 1) * 1.7 - .25); const gx = Math.sin(wa) * gust * 5.5, gz = Math.cos(wa) * gust * 5.5; const cars = (g.life?.cars || []).filter((c) => Math.hypot(c.x - px, c.z - pz) < 40 && Math.abs(c.v ?? c.speed ?? 0) > 4);
    for (let i = 0; i < NL; i++) { const b = bits[i]; if (!b.on || Math.hypot(b.x - px, b.z - pz) > 34) { const a = Math.random() * TAU, d = b.on ? rnd(24, 32) : rnd(5, 32), x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d, s = city.surfaceAt(x, z); b.on = (s === 'stone' || s === 'asphalt') && !city.resolveCircle(x, z, .3).hit; if (!b.on) { litter.setMatrixAt(i, HID); b.x = 1e6; continue; } b.x = x; b.z = z; b.y = city.heightAt(x, z) + .02; b.vx = b.vy = b.vz = 0; b.r = Math.random() * TAU; b.w = rnd(.5, 1.3); }
      const y0 = city.heightAt(b.x, b.z) + .018; let ax = gx * b.w, az = gz * b.w, lift = gust * b.w * 2.4 * Math.max(0, Math.sin(t * 1.7 + i * 2.1)); const push = (x, z, v, R) => { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz); if (d < R && v > 3) { const k = (1 - d / R) * Math.min(v, 30) * .5; ax += dx / (d + .3) * k; az += dz / (d + .3) * k; lift += k * .8; } }; push(px, pz, Math.hypot(wx, wz), 3.2); for (const c of cars) push(c.x, c.z, Math.abs(c.v ?? c.speed), 3.4);
      const air = b.y > y0 + .04, e = Math.min(1, dt * (air ? 1.6 : 2.4)), slow = Math.hypot(ax, az) < 1.1 && !air; b.vx += ((slow ? 0 : ax) - b.vx) * e; b.vz += ((slow ? 0 : az) - b.vz) * e; b.vy += (lift * 2.2 - 2.3) * dt; b.vy = Math.max(-1.1, Math.min(3, b.vy)); const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt; if (Math.abs(b.vx) + Math.abs(b.vz) > .02) { if (city.resolveCircle(nx, nz, .12).hit) { b.vx *= -.2; b.vz *= -.2; } else { b.x = nx; b.z = nz; } } b.y += b.vy * dt; if (b.y < y0) { b.y = y0; b.vy = Math.max(0, b.vy); } const v = Math.hypot(b.vx, b.vz); b.r += v * dt * .9; b.f = air ? b.f + dt * (2 + v * 1.6) : b.f * Math.max(0, 1 - dt * 6);
      litter.setMatrixAt(i, M.compose(V.set(b.x, b.y, b.z), Q.setFromEuler(E.set(Math.sin(b.f) * 1.2, b.r, Math.cos(b.f * .7) * (air ? .9 : 0), 'YXZ')), ONE)); }
    litter.instanceMatrix.needsUpdate = true;
  }

  function update(dt, x, y, z, vx, vz, on) {
    t += dt; if (ready) for (const m of [quad, box.cash, box.drink]) m.visible = on && y < 70; if (bodyM) bodyM.visible = wingM.visible = on; if (litter) litter.visible = on && y < 25; if (!on) return;
    if (y < 70 && Object.keys(sets).length && Math.hypot(x - last.x, z - last.z) > 9) { if (!ready) make(); last.x = x; last.z = z; lay(x, z); }
    if (y < 120) flock(dt, x, z, y, Math.hypot(vx, vz)); if (y < 25) blow(dt, x, z, vx, vz);
  }
  return { walls, drop, update, prompt, use, birds, bits, sets, get spots() { return spots; }, get time() { return t; } };
}
