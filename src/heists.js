// HEISTS - taking what is not yours: the armoured truck, the jeweller, houses at night, and one bank in three parts.
import * as THREE from 'three';
import { piece } from './rooms.js';

const TRUCK = { first: 150, min: 240, max: 480, doors: 90, bags: 4, bag: [900, 1900], life: 420, speed: 9, boxHp: 4000, guards: 2 };
const JEWEL = { time: 35, take: [650, 1500], cases: 6, level: 3 }, HOUSE = { dark: .45, level: 2 };
const BANK = { drill: 40, nerve: 14, grab: 70, pile: 2600, piles: 6, cut: .3 };
const usd = (n) => '$' + Math.round(n).toLocaleString('en-US'), between = ([a, b]) => Math.round((a + Math.random() * (b - a)) / 10) * 10;
const GUN = (g) => ['pistol', 'smg', 'shotgun', 'rifle'].includes(g.combat.state.weapon);

export function createHeists(K) {
  const { g, jobs, places, missions, rooms, crime, say, site, loot, me, DAY } = K, { city, life, scene } = g, cool = crime.cool = {};
  const wanted = (n) => { if (g.police && g.police.level < n) g.police.set(n); };

  /* ------------------------------------------------------------ the armoured truck */
  const truck = { active: false, x: 0, z: 0, state: 'off', doors: 0, bags: [], got: 0, start, stop, get car() { return car; } };
  let car = null, entry = null, shell = null, wait = TRUCK.first, age = 0, hp = 0, open = 0, driveT = 0, guards = [], out = 0, sent = 0;
  function buildShell() {
    const G = new THREE.Group(), S = (c, r = .5, m = .5) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), steel = S('#4d5c56'), dark = S('#20262a', .6), band = S('#d8a13a', .6, .1), add = (w, h, d, x, y, z, mat, p = G) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
    add(2.24, 1.95, 3.1, 0, 1.5, -1.12, steel); add(2.3, .16, 3.14, 0, 1.1, -1.12, band); add(2.34, .14, 3.2, 0, 2.5, -1.12, dark); add(2.36, .3, .2, 0, .5, -2.72, dark); add(.5, .22, .5, 0, 2.66, -.6, dark); add(2.06, 1.78, .06, 0, 1.5, -2.69, S('#0a0d0f', 1, 0)); for (const y of [1, 1.7]) add(1.9, .05, .04, 0, y, -2.73, band);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#4d5c56'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#f0e6cc'; x.font = '700 58px Georgia, serif'; x.textAlign = 'center'; x.fillText('TALLOW VAULTS', 256, 60, 480); x.font = '600 30px system-ui'; x.fillText('YOUR MONEY, MOVED', 256, 104, 480); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const mat = new THREE.MeshStandardMaterial({ map: t, roughness: .6 });
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .65), mat); m.rotation.y = s * Math.PI / 2; m.position.set(s * 1.126, 1.86, -1.12); G.add(m); }
    G.leaves = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 1.08, 1.5, -2.8); add(1.04, 1.8, .08, -s * .53, 0, 0, steel, p); add(.08, .5, .1, -s * .92, 0, -.06, band, p); G.add(p); return { p, s }; }); G.visible = false; scene.add(G); return G;
  }
  function start(x, z) {
    if (truck.active) return true; let at = null, bd = 1e9; for (const p of jobs.stops) { const d = Math.abs(Math.hypot(p.x - (x ?? me.x), p.z - (z ?? me.z)) - (x === undefined ? 170 : 0)); if (d < bd) { bd = d; at = p; } }
    const ns = city.surfaceAt(at.x, at.z + 6) === 'asphalt' && city.surfaceAt(at.x, at.z - 6) === 'asphalt'; car = life.spawnCar({ type: 'van', x: at.x, z: at.z, h: ns ? 0 : Math.PI / 2 }); if (!car) return false; entry = life.cars.find((c) => c.spawned === car); entry.color = '#4d5c56'; entry.hp = hp = TRUCK.boxHp;
    shell ||= buildShell(); shell.visible = true; Object.assign(truck, { active: true, state: 'drive', doors: TRUCK.doors, got: 0 }); age = open = driveT = out = sent = 0; put(); say(`An armoured truck is out in ${city.districtAt(car.x, car.z)}. It is on the map.`); return true;
  }
  function put() { truck.x = car.x; truck.z = car.z; shell.position.set(car.x, city.heightAt(car.x, car.z), car.z); shell.rotation.y = car.h; for (const l of shell.leaves) l.p.rotation.y = -l.s * open * 1.9; }
  function stop() { for (const b of truck.bags) loot.free(b.i); truck.bags.length = 0; for (const e of guards) e.remove(); guards = []; if (car?.alive) car.remove(); if (shell) shell.visible = false; car = entry = null; truck.active = false; truck.state = 'off'; wait = TRUCK.min + Math.random() * (TRUCK.max - TRUCK.min); }
  function truckUpdate(dt) {
    if (!truck.active) { if (missions.active || g.police?.level || places.inside || me.alt > 20 || Math.abs(me.x) > 460 || me.z > 400) return; if ((wait -= dt) <= 0 && !start()) wait = 20; return; }
    age += dt; const d = Math.hypot(truck.x - me.x, truck.z - me.z); if (missions.active && truck.state === 'drive') return stop();
    if (car.alive === false) { if (truck.state !== 'gone') { say('The truck locks itself. There is nothing to get now.', 'bad'); } return stop(); }
    const lost = hp - (entry.hp ?? TRUCK.boxHp); entry.hp = hp = TRUCK.boxHp;      // the cab is bulletproof; only the back doors give
    if (lost > 0 && truck.doors > 0) { const behind = (me.x - car.x) * Math.sin(car.h) + (me.z - car.z) * Math.cos(car.h) < -1.5; if (behind || lost > 45) truck.doors -= lost; else if (!sent) say('Armour. Try the back doors.'); if (truck.state === 'drive') { truck.state = 'stopped'; car.drive(car.x, car.z, 0); say('The guards are getting out.', 'bad'); } }
    if (truck.state === 'drive') { if ((driveT -= dt) <= 0 || car.arrived) { driveT = 40; let to = null, bs = -1; for (let i = 0; i < 5; i++) { const q = jobs.stops[Math.random() * jobs.stops.length | 0], k = Math.hypot(q.x - car.x, q.z - car.z); if (k > bs) { bs = k; to = q; } } car.drive(to.x, to.z, TRUCK.speed); } if (age > TRUCK.life) return stop(); }
    else { if (sent < TRUCK.guards && (out -= dt) <= 0) { out = .7; const s = sent ? 1 : -1, p = city.resolveCircle(car.x + Math.cos(car.h) * 2.4 * s + Math.sin(car.h) * 1.6, car.z - Math.sin(car.h) * 2.4 * s + Math.cos(car.h) * 1.6, .5), e = g.combat.spawnEnemy({ x: p.x, z: p.z, outfit: 'police', weapon: 'pistol', hp: 80 }); if (e) { guards.push(e); } sent++; }
      if (truck.doors <= 0) open = Math.min(1, open + dt * 2.5); }
    if (truck.doors <= 0 && truck.state !== 'open') { truck.state = 'open'; g.audio?.explosion?.(12); g.props?.burst(car.x - Math.sin(car.h) * 2.8, 1.5, car.z - Math.cos(car.h) * 2.8, 18, 5); say('The doors are open. Grab the bags.', 'good'); wanted(3); for (let i = 0; i < TRUCK.bags; i++) { const b = 3.7 + (i % 2) * 1.1, s = (i - 1.5) * .8, p = city.resolveCircle(car.x - Math.sin(car.h) * b + Math.cos(car.h) * s, car.z - Math.cos(car.h) * b - Math.sin(car.h) * s, .3); truck.bags.push({ x: p.x, z: p.z, n: between(TRUCK.bag), i: loot.put(p.x, city.heightAt(p.x, p.z), p.z, '#b7a06a', 1) }); } }
    for (let k = truck.bags.length - 1; k >= 0; k--) { const b = truck.bags[k]; if (me.mode === 'foot' && Math.hypot(b.x - me.x, b.z - me.z) < 1.5) { loot.free(b.i); truck.bags.splice(k, 1); truck.got += b.n; jobs.earn(b.n); g.audio?.cash?.(); say(truck.bags.length ? `${usd(b.n)}. ${truck.bags.length} left.` : `${usd(b.n)}. That is all of it, ${usd(truck.got)}. Now get away.`, 'good'); } }
    put(); shell.visible = d < 260 && !places.inside; if (truck.state !== 'drive' && d > 170) stop();
  }

  /* ------------------------------------------------------------ rooms */
  const lampRow = (z, y, W, c = '#ffe2b0', p = 1.1) => [-W / 4, W / 4].map((x) => [x, y, z, c, p, 4.5]);
  const bed = (B, x, z, c) => { B.box(x, 0, z, 1.7, .32, 2.2, '#4a3222'); B.box(x, .32, z, 1.6, .24, 2.1, '#e9e2d2'); B.box(x, .54, z - .35, 1.64, .08, 1.45, c); for (const s of [-.38, .38]) B.box(x + s, .56, z + .75, .6, .14, .38, '#f6f1e4'); B.box(x, 0, z + 1.12, 1.8, 1.1, .1, '#3a2619'); B.solid(x, z, 1.7, 2.3, .6); };
  function homeRoom(id) {
    const big = id === 'house', W = big ? 13 : 8, D = big ? 11 : 8, wall = big ? '#c9b892' : '#8fa6ae', rug = big ? '#7a3428' : '#2c4a63';
    return { W, D, H: big ? 3.6 : 3, lamps: [[-W / 3, 2.4, D / 4, '#ffd9a0', 1.5, 3.2], [W / 3, 2.4, -D / 5, '#ffe6c0', 1.5, 3.4], [0, 2.7, 0, '#fff0d8', .8, 6]],
      build(B) {
        B.shell(wall, big ? '#5f4a34' : '#54707c', '#7a5638', '#86603f', '#efe9dc', .8); B.box(0, .005, -.2, W * .42, .02, D * .36, rug); B.box(0, .012, -.2, W * .38, .02, D * .31, '#d8c79f'); B.box(0, .02, -.2, W * .35, .02, D * .28, rug);
        bed(B, -W / 2 + 1.4, D / 2 - 1.5, big ? '#8a3b2c' : '#2f6b7a'); B.box(-W / 2 + 2.65, 0, D / 2 - .5, .5, .5, .5, '#4a3222'); B.box(-W / 2 + 2.65, .5, D / 2 - .5, .1, .3, .1, '#c9a25a'); B.box(-W / 2 + 2.65, .8, D / 2 - .5, .34, .26, .34, '#ffe2a8', 1.15);
        B.box(W / 2 - .6, 0, -.3, .9, .42, 2.3, '#5a6a4a'); B.box(W / 2 - .2, .42, -.3, .24, .5, 2.3, '#66774f'); for (const s of [-1.2, 1.2]) B.box(W / 2 - .6, .3, -.3 + s, .9, .36, .2, '#66774f'); B.solid(W / 2 - .6, -.3, 1, 2.6, .6); B.box(W / 2 - 2.2, 0, -.3, .7, .38, 1.2, '#4a3222'); B.solid(W / 2 - 2.2, -.3, .7, 1.2, .4);
        B.box(W / 2 - 1, 0, D / 2 - .3, 1.8, 1.1, .5, '#4a3222'); B.box(W / 2 - 1, 1.1, D / 2 - .16, 1.5, .85, .08, '#10161a'); B.box(W / 2 - 1, 1.15, D / 2 - .21, 1.4, .75, .02, '#24506a', .9); B.solid(W / 2 - 1, D / 2 - .3, 1.8, .6, 1.1);
        B.box(.2, 1.3, D / 2 - .05, 1.5, 1, .06, '#c9a25a'); B.box(.2, 1.38, D / 2 - .1, 1.34, .84, .03, '#3f7f8a', .7); B.box(.2, 1.38, D / 2 - .12, 1.34, .3, .02, '#d9b676', .7);
        B.box(-W / 2 + .08, .95, -.6, .1, 1.5, 1.9, '#efe9dc'); B.box(-W / 2 + .14, 1.05, -.6, .04, 1.3, 1.7, big ? '#1b2b44' : '#8fc4dc', big ? .6 : 1); B.box(-W / 2 + .35, 0, -D / 2 + 1.1, .3, 2, 1.4, '#6a4a30'); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) B.box(-W / 2 + .5, .2 + i * .46, -D / 2 + .58 + j * .2, .06, .3 + (j * 7 % 3) * .03, .13, ['#8a3b2c', '#2f6b7a', '#c9a25a', '#4a6b3a', '#d8cdb8'][(i * 3 + j) % 5]); B.solid(-W / 2 + .35, -D / 2 + 1.1, .4, 1.5);
        if (big) { B.box(2.6, 0, 3, 2.2, .06, 1.1, '#4a3222'); B.box(2.6, .7, 3, 2.3, .08, 1.2, '#6a4a30'); for (const [a, b] of [[-1, -.45], [1, -.45], [-1, .45], [1, .45]]) B.box(2.6 + a, 0, 3 + b, .1, .7, .1, '#4a3222'); B.solid(2.6, 3, 2.3, 1.2, .8); }
      }, spots: [{ id: 'bed', x: -W / 2 + 2.6, z: D / 2 - 1.6, r: 1.1 }, { id: 'garage', x: W / 2 - 1.6, z: -D / 2 + 1, r: 1.3 }] };
  }

  /* ---------- houses at night: be quick or be quiet */
  const ITEMS = [['silver', 'the silver', 2.6, 3, 420], ['paint', 'the painting', .2, 4.3, 900], ['set', 'the television', 5.5, 4.2, 350], ['box', 'the jewel box', -3.85, 4.6, 780], ['radio', 'the old radio', 4.3, -.3, 260]];
  let job = null;      // whatever is being robbed right now: { kind, id, take, t, noise, up }
  const carry = (how) => { const j = job; job = null; if (!j) return; if (how === 'eject') { if (j.take) say('You dropped all of it.', 'bad'); return; } if (j.take) { jobs.earn(j.take); g.audio?.cash?.(); say(`Got away with ${usd(j.take)}.`, 'good'); places.onRob?.(); } if (j.up) wanted(j.up); jobs.store(); };
  { const R = homeRoom('house'), build = R.build, props3d = {}; const near = (s) => ({ id: s[0], x: s[2] + (s[0] === 'set' ? -.3 : 0), z: s[3] - (s[0] === 'silver' ? 1 : s[0] === 'radio' ? 1 : .9), r: 1.15, off: false, s });
    rooms.add('villa', { ...R, name: 'Somebody\'s house', lamps: [[-4.4, 2.2, 3, '#6f8fd0', .7, 4], [4, 2.2, -2, '#5a78b8', .6, 5], [-3.8, 1.1, 5, '#ffcf8a', .9, 1.4]], spots: ITEMS.map(near),
      build(B, G) { build(B); const add = (id, m, x, y, z) => { m.position.set(x, y, z); G.add(m); props3d[id] = m; }; add('silver', piece(.7, .22, .3, '#cfd8e0', .8), 2.6, .89, 3); add('paint', piece(1.5, 1, .06, '#a8743a', .5), .2, 1.8, 5.33); add('set', piece(1.5, .85, .1, '#1a2430', .8), 5.5, 1.53, 5.2); add('box', piece(.3, .16, .2, '#a03a4a', .8), -4.05, .58, 5); add('radio', piece(.5, .28, .26, '#8a5a34', .6), 4.3, .52, -.3); },
      onEnter(r) { job = { kind: 'house', id: r.id, take: 0, noise: 0, up: 0 }; for (const s of r.S.spots) s.off = false; for (const k in props3d) props3d[k].visible = true; say('Somebody is asleep upstairs. Walk, do not run.'); },
      onLeave(r, how) { if (job) cool[job.door] = DAY; carry(how); },
      update(dt) { if (!job) return; job.door ||= rooms.inside?.door.id; if (job.up) return; job.noise = Math.max(0, Math.min(1.05, job.noise + (me.speed > 3.2 ? .42 : me.speed > .3 ? .012 : -.05) * dt)); if (job.noise >= .99) { job.up = HOUSE.level; g.audio?.alarm?.(); say('"Who is there? I am calling the police!" Get out.', 'bad'); } },
      busy: () => false, exit: () => (job?.take ? `Leave with ${usd(job.take)}` : 'Leave'), prompt: (s) => (job?.up ? null : `Take ${s.s[1]} · noise ${Math.round((job?.noise || 0) * 100)}%`),
      use(s) { if (!job || job.up) return; s.off = true; props3d[s.id].visible = false; job.take += s.s[4]; job.noise = Math.min(1.05, job.noise + .13); g.audio?.door?.(true); say(`${usd(s.s[4])} in the bag.`, 'good'); } }); }
  for (const [id, name, at, color] of [['villa1', 'Number Nine', [-340, -300], '#6b5a3a'], ['villa2', 'Tern House', [330, -300], '#3a5a6b']]) site({ id, kind: 'heist', name, at, color, label: () => (cool[id] > 0 ? 'They have changed the locks' : g.night < HOUSE.dark ? 'Locked. Come back at night' : missions.active ? 'Not during a job' : 'Break in'), use() { if (cool[id] > 0 || g.night < HOUSE.dark || missions.active) return; if (g.police?.level) return say('Not with the police on your heels.', 'bad'); rooms.enter('villa', this); } });

  /* ---------- the jeweller: six cases, one alarm */
  { const cases = []; for (let i = 0; i < JEWEL.cases; i++) cases.push([(i % 2 ? 1 : -1) * 2.6, -1.9 + Math.floor(i / 2) * 2.1]);
    rooms.add('jewel', { name: 'Sable & Finch', W: 9, D: 9, H: 3.3, keeper: { x: 0, z: 3.7 }, people: [{ look: 1, outfit: 'clerk', x: 0, z: 3.7, h: Math.PI }], lamps: [[-2.6, 2.7, -1, '#ffe9c4', 1.5, 3], [2.6, 2.7, -1, '#ffe9c4', 1.5, 3], [0, 2.6, 2.8, '#ffd9a0', 1.4, 3]], spots: cases.map(([x, z], i) => ({ id: 'case' + i, i, x: x * .62, z, r: 1.05, off: false })),
      build(B, G) {
        B.shell('#2f4a4a', '#1d3030', '#d8cfc0', '#4a4238', '#efe6d4', .9); B.box(0, .01, -.6, 1.5, .02, 6, '#7a2f38'); this.glass = []; this.gems = [];
        cases.forEach(([x, z], i) => { B.box(x, 0, z, 1.1, .82, 1.3, '#4a2f22'); B.box(x, .82, z, 1.16, .05, 1.36, '#c9a25a'); B.box(x, .87, z, 1, .03, 1.2, '#1d1a26'); B.solid(x, z, 1.15, 1.35, 1.1); const gm = new THREE.Group(); for (let k = 0; k < 8; k++) { const p = piece(.09, .07, .09, ['#ffe08a', '#bff0ff', '#ff9ab0', '#b8ffcf'][k % 4], 1.6); p.position.set(x - .3 + (k % 4) * .2, .94, z - .3 + Math.floor(k / 4) * .5); p.rotation.y = k; gm.add(p); } G.add(gm); this.gems.push(gm); const gl = new THREE.Mesh(new THREE.BoxGeometry(1.06, .3, 1.26), new THREE.MeshBasicMaterial({ color: '#bfe4ee', transparent: true, opacity: .22, depthWrite: false })); gl.position.set(x, 1.05, z); G.add(gl); this.glass.push(gl); });
        B.box(0, 0, 3, 3.4, 1.05, .6, '#4a2f22'); B.box(0, 1.05, 3, 3.6, .06, .76, '#c9a25a'); B.solid(0, 3, 3.5, .7); for (const s of [-3.3, 3.3]) { B.box(s, 1.2, 4.35, 1.6, 1.3, .1, '#c9a25a'); B.box(s, 1.28, 4.28, 1.44, 1.14, .04, '#16302f', .8); } B.box(0, 2.3, 4.4, 3, .5, .06, '#c9a25a', .8);
      },
      onEnter(r) { job = { kind: 'jewel', take: 0, t: -1, up: 0, lock: false }; for (const s of r.S.spots) s.off = false; r.S.glass.forEach((m) => { m.visible = true; }); r.S.gems.forEach((m) => { m.visible = true; }); r.people[0].hands?.(false); },
      onLeave(r, how) { if (job?.t >= 0) { cool.jewel = DAY; job.up = JEWEL.level; } carry(how); },
      update(dt) { if (!job || job.t < 0 || job.lock) return; job.t -= dt; job.pause = Math.max(0, (job.pause || 0) - dt); if (job.t <= 0) { job.t = 0; job.lock = true; say('Steel shutters come down over the cases. Get out.', 'bad'); } },
      busy: () => job?.t > 0, exit: () => (job?.take ? `Leave with ${usd(job.take)}${job.lock ? '' : ` · ${Math.ceil(job.t)} s`}` : 'Leave'),
      prompt: (s) => (!job || job.lock ? 'Shuttered' : g.combat.state.weapon === 'fists' ? 'Bring something to smash it with' : `Smash the case${job.t >= 0 ? ` · ${Math.ceil(job.t)} s` : ''}`),
      use(s) { if (!job || job.lock || job.pause > 0 || g.combat.state.weapon === 'fists') return; const S = rooms.specs.jewel; if (job.t < 0) { job.t = JEWEL.time; g.audio?.alarm?.(); rooms.room.people[0].hands?.(true); say(`The alarm is ringing. ${JEWEL.time} seconds until the shutters.`, 'bad'); } job.pause = 1.3; s.off = true; S.glass[s.i].visible = S.gems[s.i].visible = false; const n = between(JEWEL.take); job.take += n; g.audio?.impact?.(.7); say(`${usd(n)} of it.`, 'good'); } });
    site({ id: 'jewel', kind: 'heist', name: 'Sable & Finch', at: [64, -161], color: '#1d4040', label: () => (cool.jewel > 0 ? 'Closed for repairs' : 'Enter Sable & Finch'), use() { if (cool.jewel > 0 || missions.active) return say(missions.active ? 'Not during a job.' : 'Closed until tomorrow.', 'bad'); if (g.police?.level) return say('Not with the police on your heels.', 'bad'); rooms.enter('jewel', this); } }); }

  /* ------------------------------------------------------------ the bank */
  const bank = { stage: 'idle', seen: new Set(), drill: 0, nerve: BANK.nerve, grab: BANK.grab, alarm: false, piles: 0, take: 0 };
  let door3 = null, stacks = [], vaultSolid = null; const LOOK = { cam: 'the camera', panel: 'the alarm panel', gate: 'the vault door' };
  rooms.add('bank', { name: 'Calder Mutual', W: 14, D: 17, H: 4.2, keeper: { x: -1.4, z: .9 }, people: [{ look: 0, outfit: 'clerk', x: -1.4, z: .9, h: Math.PI }, { look: 2, outfit: 'clerk', x: -4.4, z: .9, h: Math.PI }],
    lamps: [[-3.5, 3.6, -4, '#fff0d2', 1.6, 4.5], [3.5, 3.6, -4, '#fff0d2', 1.6, 4.5], [0, 3.5, 2.2, '#ffe6bd', 1.5, 4], [0, 3.2, 6.6, '#cfe6ff', 1.6, 2.6]],
    spots: [{ id: 'cam', x: -5.6, z: -5.2, r: 1.5 }, { id: 'panel', x: 6, z: -1.6, r: 1.4 }, { id: 'gate', x: 0, z: 3.4, r: 1.5 }, ...Array.from({ length: BANK.piles }, (_, i) => ({ id: 'pile' + i, i, x: (i % 3 - 1) * 1.7, z: 5.9 + Math.floor(i / 3) * 1.1, r: 1.05, off: true }))],
    build(B, G) {
      B.shell('#d6c8a6', '#6a4a30', '#cfc6b4', '#8a8274', '#f3ecda', 1); for (const x of [-4.6, 4.6]) for (const z of [-5, -1.6]) { B.box(x, 0, z, .7, .3, .7, '#8a7a5a'); B.box(x, .3, z, .5, 3.5, .5, '#e4dac2'); B.box(x, 3.8, z, .8, .4, .8, '#8a7a5a'); B.solid(x, z, .6, .6); }
      B.box(-1.4, 0, 0, 11.2, 1.05, .7, '#5a3a24'); B.box(-1.4, 1.05, 0, 11.4, .07, .9, '#2f4a40'); B.solid(-1.4, 0, 11.3, .8); for (let i = 0; i < 7; i++) B.box(-6.6 + i * 1.72, 1.12, -.1, .06, 1.1, .06, '#c9a25a'); B.box(-1.4, 2.2, -.1, 11, .08, .1, '#c9a25a');
      for (const s of [-1, 1]) { B.box(s * 4.55, 0, 4.6, 4.9, 4.2, .4, '#b9ab8a'); B.solid(s * 4.55, 4.6, 4.9, .5); B.box(s * 2.2, 0, 4.58, .3, 3.1, .5, '#7d868a'); } B.box(0, 2.9, 4.6, 4.3, 1.3, .4, '#b9ab8a'); B.box(0, 2.72, 4.58, 4.3, .24, .5, '#7d868a');
      for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) { B.box(-4.4 + i * .8, .3 + j * .55, 8.35, .74, .49, .12, (i + j) % 2 ? '#8d979c' : '#7f898e'); B.box(-4.4 + i * .8, .5 + j * .55, 8.27, .14, .05, .04, '#d8b878'); } for (let i = 0; i < 2; i++) { B.box(0, .62, 6.5 + i * 1.1, 4.6, .06, .55, '#59646a'); B.solid(0, 6.5 + i * 1.1, 4.6, .55, .7); for (const s of [-2.2, 2.2]) B.box(s, 0, 6.5 + i * 1.1, .08, .62, .5, '#59646a'); }
      B.box(-6.7, 3.1, -5.8, .3, .2, .5, '#22282c'); B.box(-6.54, 3.14, -5.52, .1, .1, .08, '#ff4a3a', 1.2); B.box(6.9, 1.2, -1.6, .12, .7, .5, '#39444a'); B.box(6.82, 1.6, -1.6, .04, .16, .3, '#7dffb0', 1); for (const s of [-1, 1]) { B.box(s * 2.4, 0, -4.4, 1.6, .45, .6, '#2f5a50'); B.solid(s * 2.4, -4.4, 1.6, .6, .5); } B.box(0, .01, -4, 2, .02, 7, '#7a2f38');
      door3 = new THREE.Group(); const slab = piece(4, 2.7, .35, '#8d989e', .85); slab.position.set(-2, 1.35, 0); const wheel = new THREE.Mesh(new THREE.TorusGeometry(.42, .06, 8, 24), new THREE.MeshBasicMaterial({ color: '#caa45a' })); wheel.position.set(-2, 1.4, -.28); const hub = piece(.9, .12, .12, '#d8b878', .9); hub.position.set(-2, 1.4, -.28); door3.add(slab, wheel, hub); door3.position.set(2, .02, 4.55); G.add(door3); B.solid(0, 4.55, 4, .5); vaultSolid = B.solids[B.solids.length - 1];
      for (let i = 0; i < BANK.piles; i++) { const m = new THREE.Group(); for (let k = 0; k < 5; k++) { const p = piece(.34, .11, .2, k % 2 ? '#7fae74' : '#93bf86', .85); p.position.set((k % 2) * .36 - .18, .74 + Math.floor(k / 2) * .115, 0); m.add(p); } m.position.set((i % 3 - 1) * 1.7, 0, 6.5 + Math.floor(i / 3) * 1.1); G.add(m); stacks.push(m); }
    },
    onEnter(r) { for (const w of r.people) w.hands?.(false); dressBank(); }, onLeave() { },
    update() { if (door3) door3.rotation.y += ((vaultSolid.off ? -1.75 : 0) - door3.rotation.y) * .06; },
    busy: () => bank.stage === 'hold', idle: () => (bank.stage !== 'hold' || bank.alarm ? null : me.aiming ? 'Keep aiming at the clerks' : GUN(g) ? 'Aim at the clerks' : 'Take out a gun'), exit: () => (bank.take ? `Leave with ${usd(bank.take)}` : 'Leave'), mayLeave: () => true,
    prompt(s) { if (s.i !== undefined) return bank.stage === 'open' ? 'Take the money' : null; if (bank.stage === 'scout') return bank.seen.has(s.id) ? null : `Study ${LOOK[s.id]}`; if (bank.stage === 'drill' && s.id === 'gate') return 'Set the drill'; return null; },
    use(s) {
      if (s.i !== undefined) { s.off = true; stacks[s.i].visible = false; bank.piles++; bank.take += BANK.pile; g.audio?.cash?.(); say(`${usd(bank.take)} so far.`, 'good'); return; }
      if (bank.stage === 'scout') { bank.seen.add(s.id); g.audio?.click?.(); say({ cam: 'One camera, and it is pointed at the plants.', panel: 'The alarm is a button. Somebody has to press it.', gate: 'Old steel. A good drill, forty seconds.' }[s.id], 'good'); return; }
      if (bank.stage === 'drill' && s.id === 'gate') { bank.stage = 'hold'; g.audio?.impact?.(.5); say('Drilling. Keep a gun on the clerks, or one of them presses the button.', 'bad'); }
    } });
  function dressBank() { const S = rooms.specs.bank; for (const s of S.spots) if (s.i !== undefined) s.off = bank.stage !== 'open'; for (const m of stacks) m.visible = true; if (vaultSolid) vaultSolid.off = bank.stage === 'open'; }
  const bankSite = site({ id: 'bank', kind: 'heist', name: 'Calder Mutual', at: [-40, -50], color: '#5a3a24', label: () => (bank.stage === 'idle' ? 'Calder Mutual. Closed for lunch' : 'Enter Calder Mutual'), use() { if (bank.stage === 'idle') return say('Closed for lunch. It is a long lunch. Ask around about the bank job.'); if (g.police?.level) return say('Not with the police on your heels.', 'bad'); rooms.enter('bank', this); } });
  const B0 = bankSite || { x: -40, z: -50 };

  const missionsList = [
    { id: 'bank1', title: 'The Mutual: Look', pay: 1000, start: 'h_start', brief: 'Calder Mutual has one guard, on Tuesdays. Today is not Tuesday. Go in, look at three things and walk out again. Touch nothing.', outro: 'One camera, one button, one old door. Now we need tools.', steps: [{ k: 'scout', at: 'h_bank', text: 'Look round Calder Mutual' }] },
    { id: 'bank2', title: 'The Mutual: Kit', pay: 1500, needs: 'bank1', start: 'h_start', brief: 'A drill from a crew in Ropeyard who are not using it, and a fast car that nobody will miss. Bring both to the lock-up.', outro: 'Drill, bags, a car that starts. That is more than most crews have.', steps: [{ k: 'f', at: 'h_drill', count: 3, arms: ['bat', 'pistol', 'bat'], text: 'Take the drill from the crew in Ropeyard' }, { k: 's', at: 'h_car', car: 'muscle', text: 'Steal the getaway car' }, { k: 'p', at: 'h_lock', text: 'Bring it to the lock-up', slack: 34, car: 'muscle', careful: true }], fails: { late: 'The lock-up closed. We try again.', wrecked: 'It was meant to be a getaway car.' } },
    { id: 'bank3', title: 'The Mutual: Job', pay: 10900, needs: 'bank2', start: 'h_start', brief: 'In, drill, bags, out. Forty seconds for the door. Keep a gun on the clerks. Every armed officer in town will come, and a helicopter. Then we split it.', outro: () => bank.report, settle, steps: [{ k: 'vault', at: 'h_bank', text: 'Go into Calder Mutual' }, { k: 'e', level: 4, text: 'Lose the police' }, { k: 'd', at: 'h_lock', text: 'Take the money to the lock-up' }], fails: { dead: 'You went down, and the money with you.', empty: 'You walked out with nothing.' } } ];
  // the crew is paid from the take, and so is whatever the alarm cost
  function settle() { const crew = Math.round(bank.take * BANK.cut), hurt = bank.alarm ? Math.round(bank.take * .1) : 0, mine = bank.take - crew - hurt; bank.report = `Taken ${usd(bank.take)}. The crew's share ${usd(crew)}.${hurt ? ` Dye packs ruined ${usd(hurt)}.` : ' Not a note marked.'} Yours: ${usd(mine)}.`; bank.stage = 'idle'; return mine; }

  const steps = (E) => ({
    scout: { begin() { bank.stage = 'scout'; bank.seen.clear(); }, run(dt, s) { E.mark(places.inside ? E.me : B0, places.inside ? (bank.seen.size < 3 ? 'Study the camera, the alarm and the vault' : 'Leave') : s.text); E.view.progress = bank.seen.size / 3; if (!places.inside && !rooms.pending && bank.seen.size === 3) E.advance(); }, clean() { if (bank.stage === 'scout') { bank.stage = 'idle'; if (rooms.inside?.kind === 'bank') rooms.drop(); } } },
    vault: {
      begin() { Object.assign(bank, { stage: 'drill', drill: 0, nerve: BANK.nerve, grab: BANK.grab, alarm: false, piles: 0, take: 0 }); dressBank(); const s = g.combat.state; if (!s.owned.includes('pistol') || (s.ammo.pistol || 0) < 24) g.combat.give('pistol', 48); if (!GUN(g)) g.combat.select('pistol'); },
      run(dt, s) {
        const inB = rooms.inside?.kind === 'bank'; E.mark(inB ? E.me : B0, s.text);
        if (inB) {
          const aim = GUN(g) && E.me.aiming && (rooms.aimedAt({ x: -1.4, z: .9 }, .5) || rooms.aimedAt({ x: -4.4, z: .9 }, .5)); if (bank.stage === 'drill') { E.view.text = 'Go round the counter and set the drill on the vault'; return; }
          if (bank.stage === 'hold') { for (const w of rooms.room.people) w.hands?.(true); bank.drill += dt; bank.nerve = aim ? Math.min(BANK.nerve, bank.nerve + dt * 5) : bank.nerve - dt; E.view.text = bank.alarm ? 'The alarm is ringing. Wait for the drill' : bank.nerve < 6 ? 'Aim at the clerks' : 'Drilling. Watch the clerks'; E.view.time = Math.max(0, BANK.drill - bank.drill); E.view.progress = bank.drill / BANK.drill; if (bank.nerve <= 0 && !bank.alarm) { bank.alarm = true; g.audio?.alarm?.(); bank.grab = BANK.grab * .5; say('A clerk pressed the button. You will have less time.', 'bad'); } if (bank.drill >= BANK.drill) { bank.stage = 'open'; dressBank(); g.audio?.impact?.(1); say('The vault is open. Fill the bags.', 'good'); } return; }
          if (bank.stage === 'open') { bank.grab -= dt; E.view.time = Math.max(0, bank.grab); E.view.progress = bank.piles / BANK.piles; E.view.text = bank.piles >= BANK.piles ? 'That is all of it. Get out' : bank.grab > 0 ? 'Take the money and get out' : 'They are outside. Leave now'; if (bank.grab <= -20) { E.fail('They came in before you came out.', 'late'); } return; }
        }
        if (!inB && !rooms.pending && bank.stage === 'open') { if (!bank.take) return E.fail('You walked out with nothing.', 'empty'); say('Four stars. Lose them all, helicopter too.', 'bad'); E.advance(); } else if (!inB && !rooms.pending && bank.stage === 'hold') E.fail('You left the drill, and the job.', 'lost');
      },
      clean() { if (rooms.inside?.kind === 'bank') rooms.drop(); if (bank.stage !== 'open' || !bank.take) bank.stage = 'idle'; } } });

  return { truck, bank, missions: missionsList, steps, homeRoom, cool, get job() { return job; }, at: { h_start: [-78, -170], h_bank: [B0.x, B0.z, 1], h_drill: [270, 30], h_car: [98, -258], h_lock: [-164, -120] },
    update(dt) { for (const k in cool) if (cool[k] > 0) cool[k] = Math.max(0, cool[k] - dt); truckUpdate(dt); } };
}
