// RACE ISLAND - an island of its own in the gulf: three circuits, a straight of 500 km and the house where one car at a time stands on show.
// racetracks.js knows the ground, racebuild.js draws it, racers.js runs laps and rivals, racemenu.js is the garage and the read-outs. This file ties them to the game.
//
// The straight is really 500 km by the counter, but no picture can be drawn that far from the origin without shaking. So past the first
// kilometres the road repeats every 2 km: car, camera, trails and smoke are moved back by exactly one period in the same instant, and
// `shift` remembers how far. The physics never notices: it keeps its own exact place, `off` metres further on than what is drawn.
// Above about 300 km/h the physics holds a pace at which every car is steady (tyres and springs were never meant for more), and the road
// runs under it faster by `S.gain`. The true speed is worked out here by the game's own rule: no limit, the throttle always pushes.
import * as THREE from 'three';
import { ISLE, STRAIGHT, createPlan, smooth } from './racetracks.js';
import { buildIsland } from './racebuild.js';
import { clock, createRacing, statsOf } from './racers.js';
import { FLEET } from './fleet.js';
import { createRaceMenu } from './racemenu.js';
import { createPads } from './racepads.js';
import { createCrowd, loadCrowd } from './crowd.js';
import { createDoubles } from './doubles.js';
import { createFireworks } from './fireworks.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), X0 = STRAIGHT.x0, ZS = STRAIGHT.z, ASSIST = [45, 85];

export function createRaceIsland({ scene, maps, kits, mobile }) {
  try { const q = document.createElement('canvas').getContext('2d'); for (const w of [700, 800]) { q.font = w + ' 40px "Avenir Next Condensed","Arial Narrow",system-ui,sans-serif'; q.measureText('HALCYON'); } } catch { /* no page: nothing to draw on */ }      // the signs' letters are looked up now, behind the loading screen, not while you play
  let plan = null, built = null, busy = null, g = null, car = null, racing = null, menu = null, city = null, asked = false, nightWas = -1;
  const night = { value: 0 }, turnOf = { t: 0 }, breath = () => { const now = performance.now(); if (now - turnOf.t < (going ? 24 : 2.5)) return Promise.resolve(); return new Promise((r) => { const go = () => { if (!r) return; turnOf.t = performance.now(); r(); r = null; }; if (going || !globalThis.requestAnimationFrame) setTimeout(go, 0); else { requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 120); } }); },      // while you play it gets one short turn a frame; when you asked to go there it may hurry
    slabs = [];
  const S = { on: false, shift: 0, off: 0, at: 0, driven: 0, look: 1, v: 0, gain: 1 }, carry = new THREE.Vector3(); let hop = 0, wide = 0, crowd = null, doubles = null, sky = null, pads = null, party = 0, showAt = 70, roar = 0, doneWas = false;
  for (let x = X0 + 25; x < X0 + STRAIGHT.free + 4 * STRAIGHT.period + 2000; x += 50) for (const e of [-1, 1]) slabs.push(x, 7.6, ZS + e * 14.6);

  /* ---------- the ground, for everybody who asks the city */
  function join(c) {
    city = c; const was = {}; for (const k of ['heightAt', 'surfaceAt', 'resolveCircle', 'isWater', 'districtAt', 'lowAt', 'roofAt']) was[k] = c[k];
    const mine = (x, z) => plan !== null && plan.holds(x, z);
    c.heightAt = (x, z) => (mine(x, z) ? plan.height(x, z) : was.heightAt(x, z)); c.surfaceAt = (x, z) => (mine(x, z) ? plan.surface(x, z) : was.surfaceAt(x, z));
    c.resolveCircle = (x, z, r) => { if (!mine(x, z)) return was.resolveCircle(x, z, r); const q = plan.resolve(x, z, r); return { x: q.x, z: q.z, hit: q.hit, nx: q.nx, nz: q.nz }; };
    c.isWater = (x, z) => (mine(x, z) ? plan.inland(x, z) < -7 : was.isWater(x, z)); c.lowAt = (x, z) => (mine(x, z) ? 0 : was.lowAt ? was.lowAt(x, z) : 0); c.roofAt = (x, z) => (mine(x, z) ? plan.roof(x, z) : was.roofAt ? was.roofAt(x, z) : 0);
    c.districtAt = (x, z) => { if (!mine(x, z)) return was.districtAt(x, z); if (S.on) return 'The 500'; const q = plan.on(x, z); return q.T && Math.abs(q.d) < 34 ? q.T.name : plan.inland(x, z) > -20 ? ISLE.name : was.districtAt(x, z); };
  }

  /* ---------- built when wanted, given back when far away */
  function load() {
    asked = true; if (built) return Promise.resolve(built);
    return busy ||= (async () => {
      plan ||= await createPlan(breath); const [b, people] = await Promise.all([buildIsland({ plan, maps, kits, mobile, night, breath }), loadCrowd().catch((e) => (console.warn('crowd', e), null))]); if (!asked) { b.dispose(); busy = null; return null; }
      await populate(b, people); if (!asked) { empty(); b.dispose(); busy = null; return null; }
      built = b; nightWas = -1; dusk(); b.straight.group.visible = true; b.straight.set(0, 0, 1, night.value); scene.add(b.group); b.group.updateMatrixWorld(true); b.group.visible = false;
      if (g) { try { await Promise.race([g.prepare(b.group), new Promise((r) => setTimeout(r, 6000))]); } catch { /* it compiles when first seen */ } g.weather?.addLamps(b.lamps); g.weather?.addLamps(slabs); } b.group.visible = true; busy = null; return b;
    })();
  }
  /** people, pads and fireworks, a little at a time */
  async function populate(b, people) {
    b.pads.put(pads ? pads.list.map(stand) : []); await breath(); sky = createFireworks({ group: b.group, mobile, sound: (d) => { const d2 = d * .7 + 60; if (d2 < 650) g?.audio.explosion?.(d2); } }); if (!people) return;
    crowd = createCrowd({ group: b.group, mobile, night, data: people }); let t = performance.now(); for (const [x, y, z, h, o] of b.folk) { crowd.add(x, y, z, h, o); if (performance.now() - t > 4) { await breath(); t = performance.now(); } } b.folk.length = 0;
    // along the straight: a few at every pad, more at the start
    const R = STRAIGHT.rail + 1.4, h = (k, j) => { const q = Math.sin(k * 12.9898 + j * 78.233) * 43758.5453; return q - Math.floor(q); }; crowd.period = 1000; for (let k = 0; k < 26; k++) { const e = k % 3 ? 1 : -1; crowd.add(X0 + 500 + (h(k, 1) - .5) * 46, .02, ZS + e * (R + h(k, 2) * 2.4), e > 0 ? Math.PI : 0, { act: ['idle', 'talk', 'film', 'clap', 'listen'][k % 5], wild: ['cheer', 'wave', 'clap', 'film'][k % 4], roll: 1000 }); } for (let k = 0; k < 70; k++) { const e = k & 1 ? 1 : -1; crowd.add(X0 + 46 + h(k, 3) * 130, .02, ZS + e * (R + h(k, 4) * 3), e > 0 ? Math.PI : 0, { act: ['idle', 'talk', 'film', 'clap', 'phone'][k % 5], wild: ['cheer', 'wave', 'clap', 'cheer'][k % 4] }); }
    await breath(); doubles = createDoubles({ group: b.group, crowd, mobile }); while (doubles?.more()) { await new Promise((r) => setTimeout(r, 40)); if (!asked) return; }
  }
  const nrm = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  /** how a pad lies on the ground: the post on the side of the barrier, the plate along the slope */
  function stand(p) { const a = 1.6, hx = plan.height(p.x + a, p.z) - plan.height(p.x - a, p.z), hz = plan.height(p.x, p.z + a) - plan.height(p.x, p.z - a); nrm.set(-hx, 2 * a, -hz).normalize(); return { x: p.x, y: p.y + .02, z: p.z, h: p.h + (p.sd > 0 ? 0 : Math.PI), tilt: new THREE.Quaternion().setFromUnitVectors(UP, nrm) }; }
  function empty() { doubles?.dispose(); crowd?.dispose(); sky?.dispose(); doubles = crowd = sky = null; }
  function drop() { asked = false; if (!built) return; pads?.close(); pads?.giveBack(); empty(); racing?.stop(); menu?.close(); g?.weather?.dropLamps(built.lamps); g?.weather?.dropLamps(slabs); built.dispose(); built = null; home(); }
  const away = (x, z) => Math.max(0, Math.hypot(Math.max(0, Math.abs(x - ISLE.x) - ISLE.half), Math.max(0, Math.abs(z - ISLE.z) - ISLE.half)));
  /** v: how fast you go by (m/s). At speed it is only built when you are all but there, not for everybody who flies past */
  function near(x, z, v = 0) { if (S.on || menu?.open || pads?.open || pads?.lent && g.craft?.active === pads.lent && away(x, z) < 6000) return; const d = away(x, z), r = mobile ? 900 : 2200; if (d < r && (v < 70 || d < 500)) { if (!built && !busy) load(); } else if (d > r + (mobile ? 700 : 1800) && (built || busy) && !going) drop(); }
  let going = false;
  function dusk() { const n = g?.weather?.state.night || 0; if (Math.abs(n - nightWas) > .004) { nightWas = n; built.setNight(n); } }

  /* ---------- the straight: who is on it, and the move back by whole periods */
  const onRoad = (x, z) => x > X0 - 70 && Math.abs(z - ZS) < STRAIGHT.land + 20 && (x > ISLE.x + ISLE.half - 60 || Math.abs(z - ZS) < STRAIGHT.rail + 2);
  function home() { S.shift = 0; S.on = false; }
  const R = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
  const under = {      // the world as the physics sees it: its own place is `off` further on than what is drawn
    w: null, traffic: undefined, walls: undefined,
    heightAt: (x, z) => under.w.heightAt(x - S.off, z), surfaceAt: (x, z) => under.w.surfaceAt(x - S.off, z), isWater: (x, z) => under.w.isWater(x - S.off, z),
    resolveCircle: (x, z, r) => { const q = S.on ? plan.resolve(x - S.off, z, r) : under.w.resolveCircle(x - S.off, z, r); R.x = q.x + S.off; R.z = q.z; R.hit = q.hit; R.nx = q.nx; R.nz = q.nz; return R; },
  }, walls = (x, z, r) => plan.resolve(x, z, r);

  /** steering that stays calm at any speed. From 160 km/h on, the wheel sets how fast you drift to the side; let go and the car runs straight. Near the rail it will not go further. */
  function helm(c) {
    const s = car.state, v = Math.abs(s.speed) / S.gain, k = smooth(ASSIST[0], ASSIST[1], v / S.pace * 92); if (!k || s.speed < 0) return; const east = Math.sin(s.h) > 0 ? 1 : -1, e = wrap(s.h - east * Math.PI / 2); if (Math.abs(e) > .6) return;
    const side = (ZS - s.z) * east, room = 11.6, most = Math.min(15, 4 + v * .06);      // side: metres left of the middle, as the car sees it
    let want = -clamp(c.steer, -1, 1) * most; if (Math.abs(c.steer) < .06) want = Math.abs(side) > 9 ? -side * .25 : 0; want = clamp(want, -(side + room) * 1.3, (room - side) * 1.3);
    const H = statsOf(car.type).table, L = 2.8, turn = 3.2 * (want / v - e), lock = Math.min(.58, L * 9.81 * H.grip * 1.077 / (v * v) + .075) * H.steer, q = clamp(-turn * L / v / lock, -1, 1); c.steer += ((Math.abs(q) < .5 ? q / (.65 + .35 * Math.abs(q)) : q) - c.steer) * k;
  }

  const homeward = (d) => 20 + Math.sqrt(36 * Math.max(0, d - 260));      // coming home: slowed in time for the paddock
  /** the true speed for this frame; the pedals the physics gets only hold its own pace */
  function haste(dt, c, T, v0) {
    let U = Math.max(S.v, v0 * S.gain); const thr = c.handbrake ? -1 : c.throttle, air = Math.min(16, .6 * T.cda * U * U / T.mass), s = car.state, d = s.x - X0; U += dt * (thr > 0 ? 5 * thr + (c.boost ? 9 : 0) : thr * T.brake * 9.81 - air - .3);
    if (Math.sin(s.h) < 0 && !S.shift) U = Math.min(U, homeward(d));
    if (thr <= 0 && U < S.pace + 2) { S.v = 0; return 0; } if (U > S.pace) { c.throttle = clamp((S.pace + .5 - v0) * .5, 0, 1); c.boost = false; c.handbrake = false; } return Math.max(U, 0);
  }

  function wire(game) {
    g = game; for (const k of ['craft', 'board', 'rider']) if (!(k in g)) Object.defineProperty(g, k, { get: () => globalThis.window?.__game?.[k], enumerable: false });      // until main.js hands them over
    car = g.car; const step = car.update, pose = car.setPose; if (built) { g.weather?.addLamps(built.lamps); g.weather?.addLamps(slabs); }
    car.setPose = (x, z, h) => { const s = car.state; if (S.shift && !(onRoad(x, z) && Math.hypot(x - s.x, z - s.z) < 60)) S.shift = 0; S.off = 0; S.gain = 1; S.v = 0; car.smoke.position.x = 0; carry.set(0, 0, 0); pose(x, z, h); };
    car.update = (dt, c, w) => {
      const s = car.state; carry.set(0, 0, 0); if (!plan || !(S.off || plan.holds(s.x, s.z))) { S.on = false; return step(dt, c, w); }
      const x0 = s.x, z0 = s.z; S.on = onRoad(s.x, s.z); under.w = w; const rivals = racing.traffic; under.traffic = (S.on ? S.gain === 1 && racing.beside : rivals) || undefined; under.walls = under.traffic ? walls : undefined;
      const T = statsOf(car.type).table; S.pace = clamp(T.top * .95, 42, 92); let U = 0, v0 = 0; if (S.on) { helm(c); v0 = s.speed / S.gain; if (Math.sin(s.h) < 0 && !S.shift && v0 > 24 && v0 > homeward(s.x - X0)) { c.throttle = -1; c.boost = false; } if (S.gain > 1 || v0 >= S.pace) U = haste(dt, c, T, v0); } else if (racing.busy) { c.free = false; c.boost = false; } if (racing.auto) racing.pilot(c);
      s.x += S.off; const px = s.x; step(dt, c, under);
      if (U) { const v1 = s.speed; if (v1 < v0 - 2.5) U *= Math.max(0, v1 / v0); S.v = U = Math.max(U, v1); S.gain = v1 > 5 ? U / v1 : 1; if (S.gain < 1.0005 || U <= S.pace) { S.gain = 1; S.v = 0; } S.off -= (s.x - px) * (S.gain - 1); s.speed = v1 * S.gain; } else S.gain = 1;
      s.x -= S.off; if (!car.held) car.object3D.position.x = s.x;
      const dx = s.x - x0, dz = s.z - z0, v = Math.abs(s.speed); let back = 0;
      if (S.on) {
        const d = s.x - X0, P = STRAIGHT.period, far = STRAIGHT.free + P; S.driven += Math.hypot(dx, dz);
        if (d > far && (v > 25 || d > far + 2 * P)) back = -P * Math.max(1, Math.floor((d - STRAIGHT.free) / P)); else if (S.shift > 0 && d < STRAIGHT.free - 100) back = Math.min(P, S.shift);
        if (back) { S.shift -= back; S.off -= back; s.x += back; car.object3D.position.x += back; car.smoke.position.x = -S.off; hop += back; g.player.state.x = s.x; g.weather?.shift(back); g.look?.shift(back); g.camera.position.x += back; }
        S.at = s.x - X0 + S.shift; S.look = Math.sin(s.h) > 0 ? 1 : -1;
      }
      const lag = 1 - Math.min(1, 36 / Math.max(v, 1)); carry.set(dx * lag + back, 0, dz * lag);      // the camera follows with a fixed lag, however fast you go
    };
    racing = createRacing({ ...g, plan: () => plan, built: () => built, night, scene, S, mobile }); menu = createRaceMenu({ ...g, race: api, racing, plan: () => plan, built: () => built, S, mobile });
    pads = createPads({ g, plan: () => plan, racing, S, home, swap: (id) => menu.swap(id), park: () => { const h = built.house; if (racing.active || racing.lanes.length) racing.stop(); S.on = false; car.setPose(h.x + 30, h.z + 26, Math.PI / 2); } }); if (built && !built.padsPut) built.pads.put(pads.list.map(stand));
    g.jobs.extra?.('race', () => racing.save, (o) => racing.restore(o));
  }

  /* ---------- once a frame, while the world runs. at: who the player is just now */
  function update(dt, x, z, inCar) {
    if (!built) { racing?.stop(); return false; } dusk();
    if (!S.on || !inCar) S.on = onRoad(x, z) && (S.shift > 0 || x > X0 - 70); if (S.shift && (!onRoad(x, z) || !inCar && x - X0 < STRAIGHT.free - 100)) home();
    const here = away(x, z) < 1500 || S.on, d = x - X0; built.group.visible = here || away(x, z) < 4500; built.isle.visible = S.shift === 0 && d < 3600;
    const v = inCar ? Math.abs(car.state.speed) : 0; built.straight.set(clamp(d, 0, 1e9) + S.shift, S.shift, S.on ? S.look : 1, night.value); wide = S.on ? smooth(55, 420, v) * 22 : 0;
    const held = racing.update(dt, x, z, inCar); menu.update(dt, x, z, inCar, here); pads.update(dt, x, z, here && !menu.open); if (here) liven(dt, x, z, inCar, v); return held;
  }

  /** everything that moves by itself: people, flags, screens, fireworks */
  function liven(dt, x, z, inCar, v) {
    const cam = g.camera, y = inCar ? plan.height(x, z) : g.craft?.active ? g.craft.active.state.y : g.player.state.y || 0, n = night.value, s = racing.session; built.wind.time.value = (built.wind.time.value + dt) % 3600; built.fleet.position.y = Math.sin(built.wind.time.value * .9) * .05; built.fleet.updateMatrix(); built.fleet.updateMatrixWorld(true);
    if (crowd) { const me = inCar || g.craft?.active; doubles?.update(dt, cam); crowd.update(dt, cam, x, y, z, y > 60 ? 0 : me ? 26 + Math.min(44, v * .8) : 13, inCar ? 2.1 : 0); built.reach.value = crowd.reach * .97; if ((roar -= dt) < 0 && v > 22 && !S.on) { roar = 5 + Math.random() * 4; let k = 0; crowd.around(x, z, 26, near_); for (const q of near_) if (crowd.person(q[1]).wild) k++; if (k > 9) g.audio.play?.('crowd', { level: Math.min(.5, .12 + k * .006), rate: 1.28, cut: 3.2, wet: .3 }); } }
    const done = s?.phase === 'done'; if (done && !doneWas && s.kind === 'race' && s.place === 1) { const q = plan.spot(s.T, 30, -s.T.pit * 190); sky?.show(q.x, q.z, 26); crowd?.cheer(26); g.audio.play?.('crowd', { level: .6, rate: 1.3, cut: 6, wet: .3 }); } doneWas = done;
    if (n > .6 && (showAt -= dt) < 0) { showAt = 110 + Math.random() * 120; if (Math.abs(x - ISLE.x) < 1500) sky?.show(ISLE.x - 1000 + Math.random() * 300, ISLE.z + (Math.random() - .5) * 200, 16); } if (sky) sky.update(dt, cam.position.x, cam.position.y, cam.position.z, innerHeight * (cam.userData.lines ? cam.userData.lines / innerHeight : 1) * .9);
    built.screen?.update(dt, x, z, () => { const T = s?.T || plan.on(x, z).T || plan.byId.ring, L = Object.entries(racing.save.laps[T.id] || {}).sort((a, b) => a[1].t - b[1].t)[0], dots = racing.rivals.map((r) => ({ x: r.c.x, z: r.c.z })); if (inCar) dots.push({ x, z, me: true }); return { T, dots, title: T.name.toUpperCase(), big: s && s.phase !== 'done' ? (s.kind === 'race' ? `P${s.place}  LAP ${Math.min(s.lap, s.laps)}/${s.laps}` : s.warm ? 'OPEN TRACK' : clock(s.t)) : done ? 'FINISH' : 'OPEN TRACK', small: L ? ['Best lap ' + clock(L[1].t), FLEET[L[0]]?.name || ''] : ['No lap yet', 'Who is first?'] }; });
  }
  const near_ = [];
  /** the circuit you are on, when you drive there freely */
  const here_ = () => { const q = plan?.on(car.state.x, car.state.z); return q?.T && Math.abs(q.d) < q.T.half + 16 && Math.abs(car.state.x - ISLE.x) < 1300 ? q.T : null; };

  /* ---------- places to be */
  /** put the car on the straight, `from` metres from the start line */
  function toStraight(from = 0) {
    from = clamp(from, 0, STRAIGHT.total - 1000); const D = from <= STRAIGHT.free ? from : STRAIGHT.free + (from - STRAIGHT.free) % STRAIGHT.period; racing.stop(); seen(); S.shift = 0; car.setPose(X0 + D - (from ? 0 : 5), ZS + 2, Math.PI / 2); S.shift = from - D; S.off = 0; S.on = true; S.at = from - (from ? 0 : 5); S.driven = 0; S.look = 1; g.place({ x: car.state.x, z: car.state.z, h: Math.PI / 2, inCar: true }); racing.run.reset(); return S;
  }
  function turnRound() { if (!S.on) return; const s = car.state, k = S.shift; car.setPose(s.x, s.z, s.h > 0 && Math.sin(s.h) > 0 ? -Math.PI / 2 : Math.PI / 2); S.shift = k; g.place({ x: s.x, z: s.z, h: s.h, inCar: true }); racing.run.reset(); }
  const seen = () => { built.group.visible = built.isle.visible = true; };      // the menu holds the world still, so nobody else would switch it on
  function toHouse() { seen(); pads?.giveBack(); const h = built.house; racing.stop(); S.shift = 0; S.on = false; car.setPose(h.x, h.z, .5); g.place({ x: h.x, z: h.z, h: .5, inCar: true }); }
  /** from anywhere in the world */
  function go(then = null) {
    if (!g.canTravel()) return Promise.resolve(false); going = true; g.say('Heading for ' + ISLE.name + '.');
    return load().then((b) => new Promise((ok) => { if (!b) { going = false; return ok(false); } g.hop(() => { g.leaveAll(); toHouse(); going = false; if (then) then(); else menu.show('cars'); ok(true); }); })).catch((e) => { going = false; console.warn('race island', e); g.say('The island did not load.', 'bad'); return false; });
  }
  function begin(id, kind) { seen(); pads?.giveBack(); S.shift = 0; S.on = false; const p = racing.start(id, kind); g.place({ x: p.x, z: p.z, h: p.h, inCar: true }); g.mended(); return p; }
  function rescue() { const q = racing.rescue(); if (q) { g.place({ x: q.x, z: q.z, h: q.h, inCar: true }); g.mended(); } }
  /** for the maps: the island, its roads and the first kilometres of the straight */
  let drawn = null;
  function chart(c, X, Y, s, reach, m) {
    if (m && Math.abs(m.z - ISLE.z) > 1300 + reach || m && m.x < ISLE.x - 1300 - reach) return; if (!drawn || (plan && !drawn.full)) { drawn = { full: !!plan, land: new Path2D(), roads: [], yard: new Path2D() }; drawn.land.roundRect(-1200, -1200, 2400, 2400, 260); drawn.yard.rect(-420, -92, 850, 184); if (plan) for (const T of plan.list) { const q = new Path2D(); for (let i = 0; i < T.n; i += 4) q.lineTo(T.X[i] - ISLE.x, T.Z[i] - ISLE.z); q.closePath(); drawn.roads.push(q); } }
    c.save(); c.translate(X(ISLE.x), Y(ISLE.z)); c.scale(s, s); c.fillStyle = '#c9b48a'; c.fillRect(1100, -62, 7000, 124); c.fill(drawn.land); c.fillStyle = '#5f7a45'; c.save(); c.scale(.97, .97); c.fill(drawn.land); c.restore(); c.fillStyle = '#8d9094'; c.fill(drawn.yard); c.lineJoin = 'round'; for (const q of drawn.roads) { c.lineWidth = Math.max(18, (m ? 0 : 2.5) / s); c.strokeStyle = '#e9e2d3'; c.stroke(q); } c.fillRect(400, -12, 7700, 24); c.fillRect(-1121, -15, 702, 30); if (pads && m) { c.fillStyle = '#ff6a45'; for (const p of pads.list) { c.beginPath(); c.arc(p.x - ISLE.x, p.z - ISLE.z, Math.max(5, 3 / s), 0, 7); c.fill(); } } c.restore();
  }
  const api = { join, begin, chart, rescue, load, drop, near, wire, update, go, toStraight, toHouse, turnRound, S, carry, takeHop() { const h = hop; hop = 0; return h; }, get wide() { return wide; }, here: here_, get open() { return !!menu?.open || !!pads?.open; }, get pads() { return pads; }, get crowd() { return crowd; }, get doubles() { return doubles; }, get sky() { return sky; }, get held() { return !!racing?.held; }, get active() { return !!racing?.active; },
    get fast() { return S.on; }, get soft() { return plan && car && plan.holds(car.state.x, car.state.z) ? .25 : 1; }, view(camera, dt) { menu?.view(camera, dt); }, get plan() { return plan; }, get built() { return built; }, get racing() { return racing; }, get menu() { return menu; }, get busy() { return !!busy; },
    pins: () => [{ kind: 'race', x: ISLE.x - 60, z: ISLE.z, name: ISLE.name }], ride: () => ({ name: ISLE.name, note: 'Three circuits, the 500 km straight, the car house', go: 'Go there', run: () => go() }) };
  return api;
}
