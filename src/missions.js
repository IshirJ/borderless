// The story: five jobs for a failing cab firm, built from a handful of step types with checkpoints and instant retry.
import * as THREE from 'three';
import { createPedestrian } from './people.js';
import { beacon, kerbside } from './jobs.js';
import { MISSIONS } from './story.js';

const T = {
  startReach: 4.5, startSpeed: 6, stopSpeed: 4, spawnAt: 70, strayed: 130,
  chaseWake: 40, catchReach: 9, catchTime: 5, chaseRun: 150, pinned: 5, lost: 170, rounds: 48,
};

// Places are wishes: each one snaps to the nearest clear stretch of road when the game starts.
const AT = {
  rank: [-250, -8], mile: [-190, 150], bank: [40, 68], yard: [272, -92], saltgate: [-334, -90], station: [-78, 68],
  chapel: [-246, -258], meridian: [14, -170], cannery: [346, -8], ropeyard: [346, -258], vanFrom: [98, -8], vanTo: [-334, -338],
  lot: [346, 68], pier: [-100, 150], upper: [188, -338],
};

// d: drive or walk there · p: deliver by car · s: take a vehicle · t: fare · c: chase · f: shootout · e: lose the police
const STORY = [
  { id: 'float', title: 'The Float', pay: 1200, start: 'rank',
    brief: 'Dilys Marr runs Marr Cabs: two cabs, one of which starts. "The float goes to the bank before Stagg\'s lads remember it is Friday. Meet me on the Mile."',
    outro: '"Lovely. That is rent on the office and most of a kettle."',
    steps: [
      { k: 'd', at: 'mile', text: 'Meet Dilys on Palmetto Mile' },
      { k: 'p', at: 'bank', text: 'Take the float to the bank', slack: 16, car: true, careful: true },
    ] },
  { id: 'repo', title: 'Repossession', pay: 2200, start: 'rank',
    brief: '"Corwin Stagg has taken my good cab against a loan I paid in March. It is in his yard in Ropeyard. Take it back. Gently, it is the only one with a heater."',
    outro: '"You scratched it less than he did. Come by in the morning, you are on the rota."',
    steps: [
      { k: 's', at: 'yard', car: 'taxi', text: 'Take back the cab from Stagg\'s yard' },
      { k: 'p', at: 'rank', text: 'Get the cab home in one piece', slack: 22, car: 'taxi', careful: true },
    ] },
  { id: 'meter', title: 'Meter Running', pay: 3000, start: 'saltgate',
    brief: '"Two bookings. A man going to chapel, and Nettle, who does Stagg\'s bookkeeping and talks when nervous. Drive well. Listen better."',
    outro: '"So the second set of books leaves in a bread van. Of course it does."',
    steps: [
      { k: 's', at: 'rank', car: 'taxi', text: 'Get in the cab at the rank' },
      { k: 't', from: 'station', at: 'chapel', text: 'Fare one: to the chapel', who: 5, slack: 18 },
      { k: 't', from: 'meridian', at: 'cannery', text: 'Fare two: Nettle, to the cannery', who: 2, slack: 18 },
    ] },
  { id: 'bread', title: 'Daily Bread', pay: 5000, start: 'station',
    brief: '"A Stagg bread van. No bread in it. Catch it, sit on its bumper until it gives up, then ask his lads for the ledger. They will say no."',
    outro: '"Half a ledger. The other half is at his lot by the water. Sleep first."',
    steps: [
      { k: 'd', at: 'vanFrom', text: 'Find the bread van', radius: 45 },
      { k: 'c', from: 'vanFrom', at: 'vanTo', type: 'van', speed: 13, text: 'Stay on the van until it stops' },
      { k: 'f', at: 'vanTo', count: 3, arms: ['bat', 'pistol', 'bat'], text: 'See off Stagg\'s lads' },
    ] },
  { id: 'lowwater', title: 'Low Water', pay: 9000, start: 'mile',
    brief: '"Tonight the tide is out and so is Stagg. His lot is not empty. Get the other half, lose whoever the neighbours ring, and bring it to me by the pier."',
    outro: '"Paid in full, with interest, in his own handwriting. Marr Cabs is yours to drive whenever you like."',
    steps: [
      { k: 'd', at: 'lot', text: 'Drive to Stagg\'s lot', radius: 28 },
      { k: 'f', at: 'lot', count: 5, arms: ['pistol', 'bat', 'pistol', 'smg', 'pistol'], text: 'Clear the lot and take the ledger' },
      { k: 'e', level: 2, text: 'Lose the police' },
      { k: 'p', at: 'pier', text: 'Bring the ledger to Dilys by the pier', slack: 26, car: true },
    ] },
];

STORY.push(...MISSIONS);
const noun = (step) => (step.type === 'van' ? 'van' : 'car');

export function createMissions(g, jobs, { makePedestrian = g.people ? createPedestrian : null } = {}) {
  const { scene, city } = g;
  const say = (...a) => g.say?.(...a);
  const taken = new Set();
  const spot = (name) => {
    const [wx, wz] = AT[name];
    let best = null, bd = 1e9;
    for (const p of jobs.stops) { if (taken.has(p)) continue; const d = Math.hypot(p.x - wx, p.z - wz); if (d < bd) { bd = d; best = p; } }
    if (!best) return { x: wx, z: wz };
    // keep marks clear of the courier depot and the respray shop
    if ([jobs.depot, jobs.shop].some((q) => Math.hypot(q.x - best.x, q.z - best.z) < 8)) { taken.add(best); return spot(name); }
    return best;
  };
  const places = {}; for (const k in AT) places[k] = spot(k);
  const kerbs = {}; for (const m of STORY) for (const s of m.steps) if (s.k === 't') kerbs[s.from] = kerbside(city, places[s.from]);
  const done = new Set(), side = [], kept = new Set();      // side: contracts, open from the start and added by extend()
  jobs.extra('missions', () => ({ done: [...new Set([...done, ...kept])] }), (o) => { done.clear(); for (const id of o?.done || []) if (STORY.some((m) => m.id === id)) done.add(id); else if (typeof id === 'string') kept.add(id); });

  const goal = beacon('#ff5a3c'), offer = beacon('#b48cff'); goal.visible = offer.visible = false; scene.add(goal, offer);
  const cars = [], foes = [], people = new Map(), markers = [];
  const me = { x: 0, z: 0, mode: 'foot', speed: 0, alt: 0, yaw: 0 };
  const view = { text: '', x: 0, y: 0, z: 0, dist: 0, time: null, progress: null };
  const fight = { x: 0, z: 0 }, pins = [{ x: 0, z: 0, kind: '', id: '', title: '' }];
  const pin = (p, kind, id, title) => { Object.assign(pins[0], { x: p.x, z: p.z, kind, id, title }); markers.push(pins[0]); };
  let stopped = null;      // where a chased van actually pulled up
  let mission = null, step = null, index = 0, state = 'idle', card = null, check = null, wasIn = false;
  // per-step working values
  const S = { left: 0, care: 100, held: 0, ran: 0, still: 0, px: 0, pz: 0, awake: false, car: null, path: null, at: 0, stage: 0, spawned: 0, routeT: 0, away: false };

  const next = () => STORY.find((m) => !done.has(m.id)) || null;
  const open = (m) => !done.has(m.id) && (!m.needs || done.has(m.needs));
  const EXT = {};      // step types that live in contracts.js and heists.js: { begin, run, clean }
  const carType = () => g.car?.type;
  const inRightCar = (need) => me.mode === 'car' && (need === true || need === undefined || carType() === undefined || carType() === need);
  const near = (p, r) => Math.hypot(p.x - me.x, p.z - me.z) < r;
  const carX = (c) => c.x ?? c.state?.x ?? 0, carZ = (c) => c.z ?? c.state?.z ?? 0;
  // the road runs along whichever axis stays on tarmac
  const along = (x, z) => (city.surfaceAt(x, z + 6) === 'asphalt' && city.surfaceAt(x, z - 6) === 'asphalt' ? 0 : Math.PI / 2);

  function spawnCar(type, p, h = along(p.x, p.z)) {
    const c = g.life?.spawnCar?.({ type, x: p.x, z: p.z, h });
    if (c) cars.push(c);
    return c || null;
  }
  function person(i) {
    let w = people.get(i);
    if (!w && makePedestrian) { w = makePedestrian(g.people, i); scene.add(w.object3D); people.set(i, w); }
    return w;
  }
  function cleanup() {
    for (const c of cars) c.remove?.(); cars.length = 0;
    for (const e of foes) e.remove(); foes.length = 0;
    for (const w of people.values()) w.object3D.visible = false;
    S.car = null;
    for (const k in EXT) EXT[k].clean?.();
  }

  function placePlayer(c) {
    g.places?.eject?.();
    const h = c.h;
    if (c.type !== undefined && g.car?.type !== undefined && g.car.type !== c.type) g.car.setType?.(c.type);
    g.car?.setPose?.(c.x, c.z, h); g.car?.repair?.();
    const side = { x: c.x + Math.cos(h) * 2.2, z: c.z - Math.sin(h) * 2.2 };
    const out = city.resolveCircle(side.x, side.z, 0.4);
    const px = c.inCar ? c.x : out.x, pz = c.inCar ? c.z : out.z;
    g.player?.setPose?.(px, pz, h);
    me.x = px; me.z = pz; me.speed = 0; me.mode = c.inCar ? 'car' : 'foot';
    g.place?.({ x: px, z: pz, h, inCar: c.inCar });
  }

  function enter(i) {
    index = i; step = mission.steps[i];
    const onRoad = city.surfaceAt(me.x, me.z) === 'asphalt' && !city.resolveCircle(me.x, me.z, 2).hit;
    let p = { x: me.x, z: me.z };
    if (!onRoad) p = jobs.stops.reduce((a, b) => (Math.hypot(b.x - me.x, b.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? b : a), jobs.stops[0] || p);
    check = { i, x: p.x, z: p.z, h: along(p.x, p.z), inCar: me.mode === 'car', type: carType() };
    begin();
  }
  function begin() {
    Object.assign(S, { left: 0, care: 100, held: 0, ran: 0, still: 0, awake: false, car: null, path: null, at: 0, stage: 0, spawned: 0, routeT: 0, away: false });
    const at = places[step.at];
    EXT[step.k]?.begin?.(step);
    if (step.k === 'p') S.left = step.limit = (Math.abs(at.x - me.x) + Math.abs(at.z - me.z)) / 13 + step.slack;
    if (step.k === 'f') {
      const own = g.combat?.state;
      // never send someone into a gunfight with nothing to fire
      if (own && (own.ammo?.pistol ?? 0) + (own.weapon === 'pistol' ? own.mag : 0) < T.rounds) { g.combat.give?.('pistol', T.rounds); say('Dilys left a pistol in the glovebox.'); }
      if (own && own.weapon !== 'smg') g.combat.select?.('pistol');
    }
    if (step.k === 'e') g.police?.set(step.level);
    // the objective must be true from the first frame, not from the next update
    mark(step.k === 'e' ? me : places[step.k === 't' || step.k === 'c' ? step.from : step.at] || me, step.text);
    if (step.k === 'p') view.time = S.left;
    view.dist = Math.hypot(view.x - me.x, view.z - me.z);
    say(step.text);
  }

  /** why: wrecked, late, lost or dead; a job can have its own words for each */
  function fail(reason, why) {
    if (!mission || state !== 'run') return;
    reason = mission.fails?.[why] || reason;
    state = 'failed'; cleanup(); goal.visible = false;
    g.audio?.fail?.();
    card = { kind: 'failed', title: mission.title, body: reason, pay: 0 };
  }
  function pass() {
    const m = mission, pay = m.settle ? m.settle() : m.pay, body = typeof m.outro === 'function' ? m.outro() : m.outro;
    passed = true; cleanup(); passed = false; goal.visible = false; if (!m.again) done.add(m.id); mission = step = null; state = 'idle'; jobs.held = false; wasIn = true;
    jobs.earn(pay); jobs.store(); g.audio?.win?.(); m.onPass?.();
    card = { kind: 'passed', title: m.title, body, pay };
  }
  let passed = false;
  const advance = () => (index + 1 < mission.steps.length ? enter(index + 1) : pass());

  function start(id) {
    // id: a story job or a contract; or a whole mission made on the spot (a bounty)
    const m = typeof id === 'object' ? id : STORY.find((v) => v.id === id) || side.find((v) => v.id === id);
    if (!m || mission || (STORY.includes(m) ? m !== next() : !m.again && !open(m))) return false;
    mission = m; state = 'brief'; stopped = null; offer.visible = false;
    card = { kind: 'brief', title: m.title, body: m.brief, pay: m.pay };
    return true;
  }
  function dismiss() {
    if (state === 'brief') { card = null; state = 'run'; jobs.held = true; enter(0); }
    else if (state === 'failed') cancel();
    else card = null;
  }
  function retry() {
    if (state !== 'failed') return false;
    cleanup(); g.police?.clear?.();
    if (g.combat?.state?.dead) g.combat.revive?.();
    g.combat?.heal?.(100);
    card = null; state = 'run'; jobs.held = true;
    placePlayer(check); step = mission.steps[check.i]; index = check.i; begin();
    return true;
  }
  function cancel() {
    if (!mission) { card = null; return; }
    if (state !== 'brief') { g.police?.clear?.(); if (g.combat?.state?.dead) g.combat.revive?.(); }
    cleanup(); goal.visible = false; mission = step = null; state = 'idle'; card = null; jobs.held = false; wasIn = true;
  }

  /* ------------------------------------------------------------ steps */
  function mark(p, text) { view.x = p.x; view.y = p.y || 0; view.z = p.z; view.text = text; view.time = null; view.progress = null; }

  const RUN = {
    d() {
      const at = places[step.at], r = step.radius || 5;
      mark(at, step.text);
      if (near(at, r) && (step.radius || me.speed < T.stopSpeed)) advance();
    },
    p(dt) {
      const at = places[step.at];
      mark(at, inRightCar(step.car) ? step.text : step.car === 'taxi' ? 'Get back in the cab' : 'Get back in a car');
      S.left -= dt; view.time = Math.max(0, S.left); if (step.careful) view.progress = S.care / 100;
      if (S.left <= 0) return fail('Too slow. Dilys has a word for that and it is not polite.', 'late');
      if (S.care <= 0) return fail(step.car === 'taxi' ? 'The cab is a write-off.' : 'You wrecked the car and everything in it.', 'wrecked');
      if (inRightCar(step.car) && me.speed < T.stopSpeed && near(at, 5)) advance();
    },
    s(dt) {
      const at = places[step.at];
      mark(at, step.text);
      if (!S.car && g.life?.spawnCar) { S.routeT -= dt; if (S.routeT <= 0) { S.routeT = 1; S.car = spawnCar(step.car, at); } }
      // without spawned traffic the step is simply reaching the spot
      if (!g.life?.spawnCar) { if (near(at, 4)) { g.car?.setType?.(step.car); advance(); } return; }
      if (inRightCar(step.car) && near(at, 12)) advance();
    },
    t(dt) {
      const from = places[step.from], at = places[step.at], w = person(step.who);
      if (S.stage === 0) {
        mark(from, inRightCar('taxi') ? 'Pick up your fare' : 'Get back in the cab');
        if (w) { const k = kerbs[step.from]; w.object3D.visible = true; w.setPose(k.x, k.z, k.h); w.update(dt, 0); }
        if (inRightCar('taxi') && me.speed < 2 && near(from, 8)) {
          S.stage = 1; if (w) w.object3D.visible = false;
          S.left = (Math.abs(at.x - me.x) + Math.abs(at.z - me.z)) / 12 + step.slack;
          say('Door shut. Meter running.');
        }
        return;
      }
      mark(at, inRightCar('taxi') ? step.text : 'Get back in the cab');
      S.left -= dt; view.time = Math.max(0, S.left); view.progress = S.care / 100;
      if (S.left <= 0) return fail('Your fare missed it and is telling everyone.', 'late');
      if (S.care <= 0) return fail('Your fare got out, mostly in one piece.', 'wrecked');
      if (inRightCar('taxi') && me.speed < T.stopSpeed && near(at, 5)) advance();
    },
    c(dt) {
      const to = places[step.at];
      // no vehicles to chase yet: the job is to get to where it was going
      if (!g.life?.spawnCar) { mark(to, step.text); if (near(to, 14)) advance(); return; }
      if (!S.car) {
        const from = places[step.from];
        mark(from, step.text);
        S.routeT -= dt; if (S.routeT > 0) return;
        S.routeT = 1; S.car = spawnCar(step.type, from, Math.atan2(to.x - from.x, to.z - from.z));
        if (S.car) { S.px = from.x; S.pz = from.z; S.path = g.life.route?.(from.x, from.z, to.x, to.z) || [to]; S.at = 0; S.routeT = 0; S.car.drive?.(from.x, from.z, 0); }
        return;
      }
      if (S.car.alive === false) {      // you took the van itself: that is a catch
        S.car = null; if (me.mode === 'car' && carType() === step.type) { fight.x = me.x; fight.z = me.z; stopped = fight; say(`The ${noun(step)} is yours.`, 'good'); advance(); } else S.awake = false;
        return;
      }
      const x = carX(S.car), z = carZ(S.car), d = Math.hypot(x - me.x, z - me.z);
      // it has to make a run of it first, unless it is boxed in and cannot
      const moved = Math.hypot(x - S.px, z - S.pz); S.px = x; S.pz = z; S.ran += moved;
      view.x = x; view.y = 0; view.z = z; view.text = step.text; view.time = null; view.progress = Math.min(1, S.held / T.catchTime, Math.max(S.ran / T.chaseRun, S.still / T.pinned));
      if (!S.awake) { if (d < T.chaseWake) { S.awake = true; say(`The ${noun(step)} has seen you.`); } return; }
      if (d > T.lost) return fail(`You lost the ${noun(step)}.`, 'lost');
      if (d < T.catchReach) S.held = Math.min(T.catchTime, S.held + dt); else S.held = Math.max(0, S.held - dt * 0.5);
      S.still = d < T.catchReach && moved < dt ? S.still + dt : 0;
      if (S.held >= T.catchTime && (S.ran >= T.chaseRun || S.still >= T.pinned)) { S.car.drive?.(x, z, 0); fight.x = x; fight.z = z; stopped = fight; say(`The ${noun(step)} gives up.`, 'good'); advance(); return; }
      let p = S.path[S.at] || to;
      while (S.at < S.path.length - 1 && Math.hypot(p.x - x, p.z - z) < 7) p = S.path[++S.at];
      if (S.at >= S.path.length - 1 && Math.hypot(to.x - x, to.z - z) < 7) return fail(`The ${noun(step)} got away.`, 'lost');
      S.car.drive?.(p.x, p.z, S.held > 0.8 ? step.speed * 0.6 : step.speed);
    },
    f(dt) {
      // where the lads actually are: the van may have stopped short
      if (!S.away) { const p = (mission.steps[index - 1]?.k === 'c' && stopped) || places[step.at]; S.away = true; S.ax = p.x; S.az = p.z; }
      view.x = S.ax; view.y = 0; view.z = S.az; view.text = step.text; view.time = null; view.progress = S.spawned / step.count;
      if (!g.combat?.spawnEnemy) { if (Math.hypot(S.ax - me.x, S.az - me.z) < 6) advance(); return; }
      if (S.spawned < step.count && Math.hypot(S.ax - me.x, S.az - me.z) < T.spawnAt) {
        S.routeT -= dt;
        if (S.routeT <= 0) {
          S.routeT = 0.5;
          while (S.spawned < step.count) {
            const a = S.spawned * 2.4 + 0.6, r = 6 + (S.spawned % 3) * 3;
            const p = city.resolveCircle(S.ax + Math.sin(a) * r, S.az + Math.cos(a) * r, 0.5);
            const e = g.combat.spawnEnemy({ x: p.x, z: p.z, outfit: 'gang', weapon: step.arms[S.spawned % step.arms.length], hp: 60 });
            if (!e) break;
            foes.push(e); S.spawned++;
          }
        }
      }
      let alive = 0, bd = 1e9;
      for (const e of foes) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - S.ax, e.z - S.az) > T.strayed) { e.remove(); continue; }   // ran off for good
        alive++;
        const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < bd) { bd = d; view.x = e.x; view.z = e.z; }
      }
      view.progress = (S.spawned - alive) / step.count;
      if (S.spawned >= step.count && !alive) { foes.length = 0; advance(); }
    },
    e() {
      view.x = me.x; view.y = 0; view.z = me.z; view.text = step.text; view.time = null;
      view.progress = g.police?.searching ? 1 - g.police.searching : null;
      if (!g.police || g.police.level === 0) advance();
    },
  };

  function update(dt, ctx) {
    if (ctx) { if (Number.isFinite(ctx.x) && Number.isFinite(ctx.z)) { me.x = ctx.x; me.z = ctx.z; } me.mode = ctx.mode; me.speed = Math.abs(ctx.speed || 0); me.alt = ctx.alt || 0; me.yaw = ctx.yaw || 0; me.aiming = !!ctx.aiming; }
    const t = performance.now() / 1000; goal.children[0].scale.y = offer.children[0].scale.y = 0.92 + Math.sin(t * 2.2) * 0.08;
    markers.length = 0;
    const m = next();
    if (!mission) {
      goal.visible = false; offer.visible = !!m;
      let on = null;
      if (m) { const p = places[m.start]; offer.position.set(p.x, 0, p.z); pin(p, 'start', m.id, m.title); if (near(p, T.startReach)) on = m; }
      // a contract never interrupts a parcel or a taxi fare
      if (jobs.target === undefined || jobs.target === jobs.depot) for (let i = 0; i < side.length && !on; i++) if (near(places[side[i].start], T.startReach) && open(side[i])) on = side[i];
      // latch only once it has opened: a car rolls onto the mark still braking
      if (!on) wasIn = false;
      else if (!wasIn && !card && me.speed < T.startSpeed && me.alt < 3 && !g.police?.level && !g.places?.inside) { wasIn = true; start(on.id); }
      return;
    }
    if (state !== 'run') return;
    if (g.combat?.state?.dead) return fail('You went down.', 'dead');
    (RUN[step.k] || EXT[step.k].run)(Math.min(dt, 0.1), step);
    if (state !== 'run' || !mission) { goal.visible = false; return; }
    view.dist = Math.hypot(view.x - me.x, view.z - me.z);
    goal.visible = step.k !== 'e'; goal.position.set(view.x, view.y, view.z);
    if (goal.visible) pin(view, 'goal', mission.id, view.text);
  }

  const row = (m, on) => ({ id: m.id, title: m.title, pay: m.pay, done: done.has(m.id), unlocked: done.has(m.id) || on, x: places[m.start].x, z: places[m.start].z });
  // more missions and step types: list, places (name: [x, z], a third entry means exactly there), and steps(kit) returning EXT entries
  function extend({ missions = [], at = {}, steps }) {
    for (const k in at) { const [x, z, exact] = at[k]; AT[k] = at[k]; places[k] = exact ? { x, z } : spot(k); }
    for (const m of missions) { side.push(m); if (kept.has(m.id)) done.add(m.id); for (const s of m.steps) if (s.k === 't') kerbs[s.from] = kerbside(city, places[s.from]); }
    if (steps) Object.assign(EXT, steps({ g, jobs, S, me, view, places, cars, foes, mark, near, advance, fail, spawnCar, along, carX, carZ, inRightCar, say, city, get passed() { return passed; }, get check() { return check; } }));
  }

  return {
    extend, get offers() { return mission ? [] : side.filter(open).map((m) => row(m, true)); },
    get active() { return mission ? mission.id : null; },
    // what you can start now comes first
    get list() { const n = next(), L = STORY.map((m) => row(m, m === n)).concat(side.map((m) => row(m, open(m)))), rank = (r) => (r.done ? 2 : r.unlocked ? 0 : 1); return side.length ? L.sort((a, b) => rank(a) - rank(b)) : L; },
    get finished() { return STORY.every((m) => done.has(m.id)); },
    get objective() { return mission && state === 'run' ? view : null; },
    get card() { return card; },
    get step() { return mission && state !== 'brief' ? index : -1; },
    markers, start, retry, cancel, dismiss, update,
    // the Director reports what only it sees
    busted() { fail('Nicked. Dilys is not paying bail.'); },
    damage(force) { if (state === 'run' && step && (step.careful || step.k === 't')) S.care = Math.max(0, S.care - force * 30); },
  };
}
