// CONTRACTS - twelve side missions, one for each kind of work: hit, escort, tail, destroy, collect, rescue, defend, stealth,
// long shot, vigilante, air and sea. They run on the engine in missions.js (cards, checkpoints, retry) and are open from the start.
import * as THREE from 'three';
import { createPedestrian } from './people.js';

// name: [x, z] snaps to the road; a third entry means exactly there
export const PLACES = {
  c_hit: [-330, 40], c_escort: [98, -110], c_tail: [14, -330], c_destroy: [270, 90], c_collect: [-334, 150], c_rescue: [-246, -330], c_defend: [98, 68], c_stealth: [420, 68], c_shot: [-222, 150], c_vigil: [14, 40], c_air: [-78, 150], c_sea: [40, 150],
  pike: [-205, -48, 1], vanA: [98, -170], vanB: [-334, 68], mark: [14, -338], markEnd: [346, -92], orchard: [-380, -246, 1], clinic: [-78, 68], park: [98, 26, 1], ledger: [322, 206, 1],
  perch: [-140, 190, 1], shoot: [-224, 191, 1], bay: [37.4, 73.3, 1], pad: [-66, 184, 1], pier: [-76, 268, 1], bales: [10, 330, 1],
};
const D3 = [[284, 174, 1.57], [340, 172, 1.57], [404, 174, 1.57]];

export const CONTRACTS = [
  { id: 'hit', title: 'A Word with Pike', kind: 'Hit', pay: 2600, start: 'c_hit',
    brief: 'Hollis Pike sold the same boat to nine families. He takes the air on the square with two friends. He runs when he is frightened, so do not let him.',
    outro: 'Nine families sleep a little better. The boat never existed.', steps: [{ k: 'hit', at: 'pike', guards: 2, arms: ['pistol', 'bat'], hp: 90, text: 'Find Pike on the square and stop him' }, { k: 'd', at: 'c_hit', text: 'Get back to where you started' }],
    fails: { lost: 'Pike got away. He is selling the boat again already.' } },
  { id: 'escort', title: 'Slow Freight', kind: 'Escort', pay: 3600, start: 'c_escort',
    brief: 'One van, one nervous driver and a dialysis machine the clinic has waited a year for. Someone has paid for it not to arrive. Stay close.',
    outro: 'Delivered, plugged in, humming. The driver would like a sit down.', steps: [{ k: 'escort', from: 'vanA', at: 'vanB', car: 'van', speed: 11, ambush: [.3, .68], count: 3, arms: ['pistol', 'bat', 'pistol'], text: 'Keep the van safe' }],
    fails: { wrecked: 'The van is finished, and so is the machine.', lost: 'You left the van on its own.' } },
  { id: 'tail', title: 'Two Cars Back', kind: 'Tail', pay: 2400, start: 'c_tail',
    brief: 'A grey saloon leaves in a minute. We only want to know where it goes. Not too close, not too far, and leave the horn alone.',
    outro: 'An empty garage with a new lock. Interesting.', steps: [{ k: 'tail', from: 'mark', at: 'markEnd', car: 'sedan', speed: 11, min: 17, max: 95, text: 'Follow the saloon, two cars back' }],
    fails: { seen: 'He saw you. He waved, even.', lost: 'You lost the saloon.' } },
  { id: 'destroy', title: 'Damp Powder', kind: 'Destroy', pay: 3800, start: 'c_destroy',
    brief: 'Three vans of bad fireworks on the quay, due at the harbour fair on Saturday. Burn them there, where only gulls will mind. Grenades are in the bag.',
    outro: 'Loud, bright and over water. As fireworks should be.', steps: [{ k: 'destroy', spots: D3, at: 'c_destroy', time: 150, text: 'Blow up the vans on the quay' }],
    fails: { late: 'The drivers came back and took the vans away.', stolen: 'You were meant to burn it, not borrow it.' } },
  { id: 'collect', title: 'What the Tide Brought', kind: 'Collect', pay: 1800, start: 'c_collect',
    brief: 'A crate of clock parts went over the side last night and the tide has spread it along Lantern Beach. Pick it up before the tide wants it back.',
    outro: 'All seven, only slightly crusty. The town clock will be right twice a day again.', steps: [{ k: 'collect', at: 'c_collect', area: [-400, 172, -262, 200], count: 7, time: 100, text: 'Pick up the parcels on the beach' }],
    fails: { late: 'The tide took the rest.' } },
  { id: 'rescue', title: 'The Wrong Gardener', kind: 'Rescue', pay: 4200, start: 'c_rescue',
    brief: 'Three men took the gardener at the orchard for somebody important. They will notice their mistake soon. Get him out first.',
    outro: 'He asks if anyone watered the lemons.', steps: [{ k: 'rescue', at: 'orchard', count: 3, arms: ['pistol', 'bat', 'pistol'], who: 7, time: 170, text: 'Free the gardener at the orchard' }, { k: 'p', at: 'clinic', text: 'Drive him to the clinic', slack: 34, car: true, careful: true }],
    fails: { late: 'They moved him. You were too slow.', wrecked: 'He would rather have stayed with the kidnappers.' } },
  { id: 'defend', title: 'Hold the Green', kind: 'Defend', pay: 4600, start: 'c_defend',
    brief: 'The allotment society keeps its prize money under the bandstand. A crew is coming for it in three waves. The society has a rake. You have more.',
    outro: 'The bandstand stands. So do the marrows.', steps: [{ k: 'defend', at: 'park', waves: [3, 3, 4], arms: ['bat', 'pistol', 'bat', 'pistol'], text: 'Hold the green' }],
    fails: { taken: 'They got the box. The marrows saw everything.', lost: 'You walked off and left it.' } },
  { id: 'stealth', title: 'Quiet on the Quay', kind: 'Stealth', pay: 4400, start: 'c_stealth',
    brief: 'A ledger sits between the containers on the quay, with three men walking round it. Go in on foot, take it, walk out. They must not see or hear you.',
    outro: 'They are still guarding the empty crate. Leave them to it.', steps: [{ k: 'sneak', at: 'ledger', out: 46, text: 'Take the ledger without being seen', patrol: [[[282, 179], [400, 179]], [[300, 204], [300, 177], [336, 177], [336, 204]], [[356, 206], [398, 206]]] }],
    fails: { seen: 'They saw you. The ledger went into the sea.', heard: 'Half the harbour heard that.' } },
  { id: 'longshot', title: 'Long Shot', kind: 'Long shot', pay: 5200, start: 'c_shot',
    brief: 'A hired gun paces the beach every evening. Eighty metres away there is a clear line across the sand. Hold your breath and make the first one count.',
    outro: 'One shot. The gulls barely looked up.', steps: [{ k: 'shot', from: 'perch', at: 'shoot', walk: 14, time: 60, misses: 3, text: 'Take the shot from the mark on the beach' }, { k: 'd', at: 'c_shot', text: 'Walk away' }],
    fails: { lost: 'He heard you miss and ran for it.', late: 'He finished his walk and went home.' } },
  { id: 'vigil', title: 'Neighbourhood Watch', kind: 'Vigilante', pay: 3400, start: 'c_vigil',
    brief: 'The police are short of drivers and long on parked cars. Borrow one from the bays and stop two joyriders. Ram them until they give up.',
    outro: 'Two cars back with their owners. Nobody has noticed the patrol car yet.', steps: [{ k: 's', at: 'bay', car: 'police', text: 'Borrow a police car from the station bays' }, { k: 'ram', at: 'c_vigil', count: 2, types: ['muscle', 'coupe'], speed: 14, hits: 3, time: 200, text: 'Ram the joyriders until they stop' }],
    fails: { late: 'They are home in bed by now.', lost: 'They outran you.' } },
  { id: 'air', title: 'Falling Bread', kind: 'By air', pay: 4000, start: 'c_air',
    brief: 'Four roofs in town have not had a delivery since the lifts broke. Take the harbour helicopter and fly low over each. Under forty metres, or it bounces.',
    outro: 'Four roofs, four loaves, one dented pigeon.', steps: [{ k: 'air', craft: 'heli', at: 'pad', drops: [[-120, 20], [60, -50], [230, -40], [98, 28]], alt: 58, near: 17, time: 230, text: 'Fly low over the marks' }],
    fails: { late: 'The bread went stale in the air.' } },
  { id: 'sea', title: 'Loose Cargo', kind: 'By sea', pay: 3800, start: 'c_sea',
    brief: 'A freighter lost five bales off the pier and the coastguard starts at the hour. Take the speedboat, gather them, bring them in to the pier.',
    outro: 'Wool, it turns out. Extremely wet wool.', steps: [{ k: 'collect', at: 'pier', area: [-160, 290, 150, 385], count: 5, time: 190, sea: true, text: 'Gather the bales with a boat' }, { k: 'sail', at: 'pier', near: 17, time: 80, text: 'Bring them in to the pier' }],
    fails: { late: 'The coastguard got there first.' } },
];

const T = { wake: 70, cone: .62, seeAt: 14, hear: 8, bagFoot: 1.7, bagBoat: 7 };

export function contractSteps(K) {
  const { g, S, me, view, places, foes, mark, near, advance, fail, spawnCar, carX, carZ, say, city } = K, combat = () => g.combat, loot = () => g.crime.loot;
  const hyp = Math.hypot, clear = (x, z, r = .6) => !city.resolveCircle(x, z, r).hit && !city.isWater(x, z);
  // a free spot at about this distance, in a direction that is not blocked
  function spotNear(x, z, r, a0) { for (let i = 0; i < 24; i++) { const a = a0 + i * .7, d = r + (i % 5) * 1.6 - 2, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (clear(px, pz) && city.roofAt(px, pz) < 2.5) return { x: px, z: pz }; } return { x, z }; }
  function foe(x, z, weapon, hp = 60) { const p = city.resolveCircle(x, z, .5), e = combat().spawnEnemy({ x: p.x, z: p.z, outfit: 'gang', weapon, hp }); if (e) foes.push(e); return e; }
  const alive = () => { let n = 0; for (const e of foes) if (e.alive) n++; return n; };
  function armed(kind = 'pistol', rounds = 48) { const c = combat(), s = c.state; if ((s.ammo[kind] ?? 0) + (s.weapon === kind ? s.mag : 0) < rounds / 2) c.give(kind, rounds); else if (!s.owned.includes(kind)) c.give(kind, rounds); if (s.weapon === 'fists' || s.weapon === 'bat' || kind !== 'pistol') c.select(kind); }
  // our own bodies: guards who only walk and look, and a person to bring home. Made once, hidden between jobs
  const cast = new Map(); function body(key, i, outfit) { let w = cast.get(key); if (!w) { w = createPedestrian(g.people, i, { outfit }); g.scene.add(w.object3D); cast.set(key, w); } w.revive?.(); w.object3D.visible = true; return w; }
  const hide = () => { for (const w of cast.values()) w.object3D.visible = false; };
  // one small bit of memory per step, rebuilt when the step (re)starts
  let M = {};
  const tick = (dt, step, line) => { S.left -= dt; view.time = Math.max(0, S.left); if (S.left <= 0) { fail(line || 'Too slow.', 'late'); return true; } return false; };
  const bags = []; const dropBags = () => { for (const b of bags) loot().free(b.i); bags.length = 0; };

  // the watchers' view, painted on the ground
  let cones = null; function coneMesh() { const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 0; i <= 14; i++) { const a = -T.cone + i / 14 * T.cone * 2; s.lineTo(Math.sin(a) * T.seeAt, -Math.cos(a) * T.seeAt); } const geo = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffb547', transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }), 3); im.frustumCulled = false; im.renderOrder = 6; im.visible = false; g.scene.add(im); return im; }
  const m4 = new THREE.Matrix4();
  const WEAP = () => g.weapons?.rifle; let steady = null; const unsteady = () => { if (steady !== null && WEAP()) WEAP().spread = steady; steady = null; };

  return {
    // one man with friends; he runs once anything happens
    hit: {
      begin() { M = { t: null, scared: false }; armed(); },
      run(dt, s) {
        const at = places[s.at]; mark(at, s.text); if (!M.t) { if (!near(at, T.wake)) return; M.t = foe(at.x, at.z, 'fists', s.hp); if (!M.t) return; for (let i = 0; i < s.guards; i++) { const p = spotNear(at.x, at.z, 4, i * 3 + 1); foe(p.x, p.z, s.arms[i % s.arms.length]); } return; }
        const t = M.t; if (!t.alive) { say(`${s.name || 'Pike'} is down.`, 'good'); for (const e of foes) if (e !== t && e.alive && hyp(e.x - me.x, e.z - me.z) > 45) e.remove(); return advance(); }
        view.x = t.x; view.z = t.z; const d = hyp(t.x - me.x, t.z - me.z), a = t.actor;
        if (!M.scared && (a.hp < a.maxHp || d < 13 || alive() < foes.length)) { M.scared = true; a.maxHp = a.hp * 5; say(`${s.name || 'Pike'} has seen you. He is running.`, 'bad'); }      // to combat.js he is now badly hurt, and the badly hurt run
        if (M.scared && d > 66 && d < 150) combat().moveActor(a, t.x + (t.x - me.x), t.z + (t.z - me.z), 4.2, dt);
        if (d > 135) return fail('He got away.', 'lost'); view.progress = null;
      },
    },
    escort: {
      begin() { M = { hp: 100, at: 0, total: 1, away: 0, wave: -1, hold: false, go: false, t: 0 }; armed(); },
      run(dt, s) {
        const from = places[s.from], to = places[s.at]; if (!S.car) { mark(from, 'Go to the van'); if ((M.t -= dt) > 0) return; M.t = 1; S.car = spawnCar(s.car, from); if (S.car) { const R = g.life.route(from.x, from.z, to.x, to.z), L = M.path = []; let q = from; M.total = 0; for (const p of R) { M.total += hyp(p.x - q.x, p.z - q.z); L.push(p); q = p; } S.px = from.x; S.pz = from.z; } return; }
        if (S.car.alive === false) return fail('The van is gone.', 'wrecked');
        const x = carX(S.car), z = carZ(S.car), d = hyp(x - me.x, z - me.z); S.ran += hyp(x - S.px, z - S.pz); S.px = x; S.pz = z; mark({ x, z }, M.hold ? 'Protect the van' : M.go ? s.text : 'Go to the van'); view.progress = M.hp / 100;
        if (!M.go) { if (d < 22) { M.go = true; say('"Right behind me, please."'); } return; }
        const n = alive(), due = s.ambush[M.wave + 1];
        if (!M.hold && due !== undefined && S.ran / M.total > due) { M.wave++; M.hold = true; S.car.drive(x, z, 0); say('Ambush. Keep them off the van.', 'bad'); const h = S.car.h ?? 0; for (let i = 0; i < s.count; i++) { const p = spotNear(x, z, 17, h + (i - 1) * .7); foe(p.x, p.z, s.arms[i % s.arms.length]); } return; }
        if (M.hold) { S.car.drive(x, z, 0); let hurt = 0; for (const e of foes) if (e.alive && hyp(e.x - x, e.z - z) < 30) hurt++; M.hp -= hurt * dt * .9; if (!n) { M.hold = false; say('Clear. The van moves on.', 'good'); } } else S.car.drive(to.x, to.z, s.speed);
        if (M.hp <= 0) return fail('The van is finished.', 'wrecked');
        M.away = d > 85 ? M.away + dt : 0; if (M.away > 2) { view.text = 'Get back to the van'; view.time = Math.max(0, 14 - M.away); } if (M.away > 14) return fail('You left the van on its own.', 'lost');
        if (hyp(to.x - x, to.z - z) < 14) { say('The van is home.', 'good'); advance(); }
      },
    },
    tail: {
      begin() { M = { far: 0, go: false, t: 0, still: 0 }; },
      run(dt, s) {
        const from = places[s.from], to = places[s.at]; if (!S.car) { mark(from, 'Find the grey saloon'); if ((M.t -= dt) > 0) return; M.t = 1; S.car = spawnCar(s.car, from); const c = g.life.cars.find((v) => v.spawned && v.spawned === S.car); if (c) c.color = '#8b9094'; return; }
        if (S.car.alive === false) return fail('You took his car. That is not following.', 'seen');
        const x = carX(S.car), z = carZ(S.car), d = hyp(x - me.x, z - me.z); mark({ x, z }, s.text);
        if (!M.go) { if (d < 60) { M.go = true; say('He is moving. Hang back.'); } return; }
        S.car.drive(to.x, to.z, s.speed); const loud = g.car.horn || g.car.sirenOn || g.police.level > 0;
        S.held = Math.max(0, S.held + (d < s.min || (loud && d < 60) ? dt / 2.6 : -dt / 7)); view.progress = Math.min(1, S.held); if (d < s.min + 5) view.text = 'Too close. Drop back'; M.far = d > s.max ? M.far + dt : 0; if (M.far) { view.text = 'Losing him. Catch up'; view.time = Math.max(0, 7 - M.far); }
        if (S.held >= 1) return fail('He saw you.', 'seen'); if (M.far > 7) return fail('You lost him.', 'lost'); if (hyp(to.x - x, to.z - z) < 12) { say('He has parked. Remember the address.', 'good'); advance(); }
      },
    },
    destroy: {
      begin(s) { M = { L: s.spots.map(([x, z, h]) => ({ x, z, h, car: null, c: null, done: false })), t: 0 }; S.left = s.time; const c = combat(); if ((c.state.ammo.grenade || 0) < 5) c.give('grenade', 6); c.select('grenade'); },
      run(dt, s) {
        let left = 0, best = null, bd = 1e9; if ((M.t -= dt) <= 0) { M.t = .5; for (const v of M.L) if (!v.c) { const p = city.resolveCircle(v.x, v.z, 1.4); v.car = spawnCar('van', p, v.h); if (v.car) { v.c = g.life.cars.find((q) => q.spawned === v.car) || null; if (v.c) { v.c.color = '#7b3b30'; v.x = p.x; v.z = p.z; } } } }
        for (const v of M.L) { if (v.done) continue; if (v.c?.wreck) { v.done = true; say('One less.', 'good'); continue; } if (v.car && v.car.alive === false) return fail('You took the van.', 'stolen'); left++; const d = hyp(v.x - me.x, v.z - me.z); if (d < bd) { bd = d; best = v; } }
        if (!left) return advance(); mark(best, s.text); view.progress = 1 - left / M.L.length; tick(dt, s);
      },
      // burnt vans stay to smoke after a win; after a failure they are cleared for the next try
      clean() { if (!M.L) return; if (!K.passed) for (const v of M.L) if (v.c?.wreck) { const i = g.life.cars.indexOf(v.c); if (i >= 0) g.life.cars.splice(i, 1); } M.L = null; },
    },
    collect: {
      begin(s) {
        M = { got: 0 }; S.left = s.time; dropBags(); const [x0, z0, x1, z1] = s.area; let seed = s.count * 7 + 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < s.count; i++) for (let k = 0; k < 40; k++) { const x = x0 + (i + .15 + rnd() * .7) / s.count * (x1 - x0), z = z0 + rnd() * (z1 - z0); if (s.sea ? !(city.isWater(x, z) && city.heightAt(x, z) < -1.6 && city.heightAt(x + 6, z) < -1.6 && city.heightAt(x - 6, z) < -1.6) || city.resolveCircle(x, z, 4).hit : !clear(x, z, 1)) continue; bags.push({ x, z, i: loot().put(x, city.heightAt(x, z), z, s.sea ? '#d8cdb0' : '#b5552f', s.sea ? 2.1 : 1.15) }); break; }
        M.total = bags.length;
      },
      run(dt, s) {
        let best = null, bd = 1e9; for (let k = bags.length - 1; k >= 0; k--) { const b = bags[k], d = hyp(b.x - me.x, b.z - me.z); if (s.sea) loot().move(b.i, b.x, city.waveAt(b.x, b.z) - .15, b.z);
          if (s.sea ? me.mode === 'craft' && me.alt < 1 && d < T.bagBoat : me.mode === 'foot' && d < T.bagFoot) { loot().free(b.i); bags.splice(k, 1); M.got++; g.audio?.cash?.(); say(`${M.got} of ${M.total}.`, 'good'); continue; } if (d < bd) { bd = d; best = b; } }
        if (!bags.length) return advance(); if (s.sea && me.mode !== 'craft') mark(places[s.at], 'Get to a boat at the pier'); else mark(best, me.mode === 'car' ? 'Get out and pick them up' : s.text); if (s.sea && me.mode === 'craft') view.y = -.4; view.progress = M.got / M.total; tick(dt, s);
      },
      clean: dropBags,
    },
    sail: { begin(s) { S.left = s.time; }, run(dt, s) { mark(places[s.at], me.mode === 'craft' ? s.text : 'Get back in a boat'); view.y = -.4; if (me.mode === 'craft' && near(places[s.at], s.near) && me.speed < 9) return advance(); tick(dt, s); } },
    rescue: {
      begin(s) { M = { spawned: 0, w: null, a: null, stage: 0, t: 0 }; S.left = s.time; armed(); },
      run(dt, s) {
        const at = places[s.at]; if (!M.w) { const w = M.w = body('who', s.who), p = city.resolveCircle(at.x, at.z, .5); w.setPose(p.x, p.z, 0); M.a = { alive: true, w, x: p.x, z: p.z, h: 0, side: 1, sideT: 0, hurtT: 0, speed: 0 }; }
        const a = M.a, w = M.w; mark(a, s.text); const d = hyp(a.x - me.x, a.z - me.z);
        if (M.spawned < s.count && d < T.wake && (M.t -= dt) <= 0) { M.t = .4; const p = spotNear(at.x, at.z, 4.5, M.spawned * 2.1); if (foe(p.x, p.z, s.arms[M.spawned % s.arms.length])) M.spawned++; }
        if (M.stage === 0) { w.hands?.(true); w.update(dt, 0); if (tick(dt, s)) return; if (M.spawned < s.count || alive()) { view.progress = (M.spawned - alive()) / s.count; if (M.spawned) for (const e of foes) if (e.alive) { view.x = e.x; view.z = e.z; break; } return; } view.text = 'Untie the gardener'; if (d < 2.6 && me.mode === 'foot') { M.stage = 1; w.hands?.(false); say('"I only do hedges," he says. He is right behind you.', 'good'); } return; }
        // he keeps a few steps behind you and gets in when you do
        view.time = null; view.text = me.mode === 'car' ? 'Let him get in' : d > 14 ? 'Wait for him' : 'Get to a car together'; if (me.mode === 'car' && d < 7 && me.speed < 3) { say('He is in.', 'good'); return advance(); }
        a.speed = 0; if (d > 2.4) combat().moveActor(a, me.x, me.z, d > 7 ? 5 : 2.4, dt); a.y = city.heightAt(a.x, a.z); w.object3D.position.y = a.y; w.setPose(a.x, a.z, a.h); w.update(dt, a.speed); if (me.mode === 'foot') { view.x = me.x; view.z = me.z; } if (d > 120) return fail('You left him behind.', 'lost');
      },
      clean: hide,
    },
    defend: {
      begin() { M = { wave: -1, rest: 5, hp: 100, away: 0, left: 0, t: 0, up: false }; armed('pistol', 72); },
      run(dt, s) {
        const at = places[s.at]; mark(at, s.text); const d = hyp(at.x - me.x, at.z - me.z); if (!M.up) { if (d < 16) { M.up = true; say('Here they come. Stay near the bandstand.'); } return; }
        const n = alive(); if (!n && !M.left) { M.rest -= dt; view.text = M.wave + 1 >= s.waves.length ? 'Done' : 'Next wave'; view.time = Math.max(0, M.rest); if (M.rest <= 0 || M.wave + 1 >= s.waves.length) { if (++M.wave >= s.waves.length) return advance(); M.left = s.waves[M.wave]; M.rest = 6; M.t = 0; say(`Wave ${M.wave + 1} of ${s.waves.length}.`, 'bad'); } }
        if (M.left && (M.t -= dt) <= 0) { M.t = .6; const p = spotNear(at.x, at.z, 33, M.wave * 2.3 + M.left * .5); if (foe(p.x, p.z, s.arms[M.left % s.arms.length], 50)) M.left--; }
        for (const e of foes) if (e.alive && hyp(e.x - at.x, e.z - at.z) < 9) M.hp -= dt * 2; if (n || M.left) { view.progress = M.hp / 100; view.text = `Wave ${M.wave + 1} of ${s.waves.length}. Bandstand`; } if (M.hp <= 0) return fail('They got what they came for.', 'taken');
        M.away = d > 42 ? M.away + dt : 0; if (M.away > 1) { view.text = 'Get back to the green'; view.time = Math.max(0, 10 - M.away); } if (M.away > 10) return fail('You left.', 'lost');
      },
    },
    sneak: {
      begin(s) {
        const at = places[s.at]; dropBags(); M = { got: false, mag: combat().state.mag, gun: combat().state.weapon, G: s.patrol.map((P, i) => { const w = body('g' + i, i, 'gang'), [x, z] = P[0]; w.hold?.('smg'); w.setPose(x, z, 0); return { w, P, k: 1, x, z, h: 0, wait: i * .8, v: 0, sees: false, look: 0 }; }) };
        bags.push({ i: loot().put(at.x, city.heightAt(at.x, at.z), at.z, '#2f5f6a', 1.2) }); cones ||= coneMesh(); cones.visible = true;
      },
      run(dt, s) {
        const at = places[s.at], st = combat().state; mark(at, me.mode === 'car' && near(at, 60) ? 'Go in on foot' : s.text); let seen = 0, best = 99;
        M.G.forEach((q, i) => {
          const [tx, tz] = q.P[q.k], dx = tx - q.x, dz = tz - q.z, d = hyp(dx, dz); if (q.wait > 0) { q.wait -= dt; q.v = 0; q.h += Math.sin(q.wait * 2.4) * dt * .9; } else if (d < .3) { q.k = (q.k + 1) % q.P.length; q.wait = 1.6; } else { const go = Math.min(d, 1.35 * dt), p = city.resolveCircle(q.x + dx / d * go, q.z + dz / d * go, .3), o = Math.atan2(dx, dz) - q.h; q.x = p.x; q.z = p.z; q.v = 1.35; q.h += Math.atan2(Math.sin(o), Math.cos(o)) * Math.min(1, dt * 5); }
          const y = city.heightAt(q.x, q.z); q.w.object3D.position.y = y; q.w.setPose(q.x, q.z, q.h); q.w.update(dt, q.v); cones.setMatrixAt(i, m4.makeRotationY(q.h).setPosition(q.x, y + .06, q.z));
          const mx = me.x - q.x, mz = me.z - q.z, m = hyp(mx, mz), off = Math.atan2(mx, mz) - q.h; best = Math.min(best, m); if ((q.look -= dt) <= 0) { q.look = .15; q.sees = m < T.seeAt && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < T.cone && combat().sight(q.x, q.z, me.x, me.z); }
          if (q.sees) seen = Math.max(seen, 2.3 - m / T.seeAt * 1.5); else if (m < T.hear && me.speed > 4) seen = Math.max(seen, .8); else if (m < 1.8) seen = Math.max(seen, 1.2);
        }); cones.instanceMatrix.needsUpdate = true;
        S.held = Math.max(0, S.held + (seen ? seen : -.35) * dt); view.progress = Math.min(1, S.held); if (seen) view.text = 'They notice something. Hide'; cones.material.color.set(S.held > .4 ? '#ff4a2c' : '#ffb547');
        const shot = st.weapon === M.gun && st.mag < M.mag && near(at, 70); M.gun = st.weapon; M.mag = st.mag; if (shot || (me.mode === 'car' && best < 20) || S.held >= 1) return fail(shot ? 'They heard the shot.' : 'They saw you.', shot || me.mode === 'car' ? 'heard' : 'seen');
        if (!M.got) { if (near(at, 1.8) && me.mode === 'foot') { M.got = true; dropBags(); g.audio?.cash?.(); say('Got the ledger. Now out, the same way.', 'good'); } return; }
        const c = places.c_stealth; view.x = c.x; view.z = c.z; if (!seen) view.text = 'Leave the quay unseen'; if (!near(at, s.out)) advance();
      },
      clean() { dropBags(); hide(); if (cones) cones.visible = false; },
    },
    shot: {
      begin() { M = { t: null, miss: 0, on: false, mag: 0, dir: 1, run: 0 }; unsteady(); },
      run(dt, s) {
        const from = places[s.from], at = places[s.at], c = combat(), st = c.state; if (!M.on) { mark(from, s.text); view.y = city.heightAt(from.x, from.z); if (!near(from, 2.2) || me.mode !== 'foot') return; const t = foe(at.x, at.z, 'fists', 20); if (!t) return; M.t = t; M.on = true; if (!st.owned.includes('rifle') || st.ammo.rifle + (st.weapon === 'rifle' ? st.mag : 0) < 8) c.give('rifle', 12); c.select('rifle'); M.mag = st.mag; S.left = s.time; const R = WEAP(); if (R) { steady = R.spread; R.spread = .0006; } g.look?.(Math.atan2(at.x - from.x, at.z - from.z)); say('Rifle ready. Aim, then fire once.'); return; }
        const t = M.t; if (!t.alive) { unsteady(); say('Clean.', 'good'); return advance(); } mark(t, near(from, 6) ? s.text : 'Get back to the mark'); view.y = t.actor.y; const a = t.actor;
        if (st.weapon === 'rifle' && st.mag < M.mag) { M.miss += M.mag - st.mag; a.hurtT = 0; if (M.miss < s.misses) say(M.miss === 1 ? 'Missed. He is looking round.' : 'Missed again.', 'bad'); } M.mag = st.mag;
        if (M.miss >= s.misses) { if (!M.run) say('He is running.', 'bad'); M.run += dt; c.moveActor(a, a.x + Math.sign(a.x - me.x) * 9, a.z, 5, dt); if (M.run > 7) return fail('He got away.', 'lost'); return; }
        c.moveActor(a, at.x, at.z + M.dir * s.walk / 2, 1.1, dt); if (Math.abs(a.z - at.z - M.dir * s.walk / 2) < .5) M.dir = -M.dir; tick(dt, s);
      },
      clean: unsteady,
    },
    ram: {
      begin(s) { M = { n: 0, hits: 0, cool: 0, t: 0, far: 0 }; S.left = s.time; },
      run(dt, s) {
        mark(me, s.text); if (tick(dt, s)) return; if (!S.car) { M.t -= dt; if (M.t > 0) return; M.t = .5; let p = null, bd = 1e9; for (const q of K.jobs.stops) { const d = Math.abs(hyp(q.x - me.x, q.z - me.z) - 95); if (d < bd) { bd = d; p = q; } } S.car = spawnCar(s.types[M.n % s.types.length], p); M.hits = 0; M.far = 0; if (S.car) say(M.n ? 'Another one, this way.' : 'There is the first one.'); return; }
        const x = carX(S.car), z = carZ(S.car), d = hyp(x - me.x, z - me.z), cop = me.mode === 'car' && g.car.type === 'police'; mark({ x, z }, cop ? s.text : 'Get back in the police car'); view.time = Math.max(0, S.left); view.progress = (M.n + M.hits / s.hits) / s.count; M.cool -= dt;
        if (S.car.alive === false) M.hits = s.hits; else { if ((M.t -= dt) <= 0 || S.car.arrived) { M.t = 9; let to = null, bs = -1; for (let i = 0; i < 6; i++) { const q = K.jobs.stops[Math.random() * K.jobs.stops.length | 0], far = hyp(q.x - me.x, q.z - me.z), v = Math.abs(q.z) < 400 ? -Math.abs(far - 230) + 1000 : 0; if (v > bs) { bs = v; to = q; } } M.to = to; } S.car.drive(M.to.x, M.to.z, s.speed * (1 - M.hits * .18)); }
        if (cop && d < 5.6 && me.speed > 4 && M.cool <= 0) { M.cool = 1.3; M.hits++; g.audio?.impact?.(.6); g.props?.burst(x, .7, z, 14, 5); if (M.hits < s.hits) say(`Hit ${M.hits} of ${s.hits}.`, 'good'); }
        if (M.hits >= s.hits) { S.car.drive?.(x, z, 0); S.car = null; M.t = 1.5; say('That one has stopped.', 'good'); if (++M.n >= s.count) return advance(); return; }
        M.far = d > 260 ? M.far + dt : 0; if (M.far > 9) return fail('They outran you.', 'lost');
      },
    },
    air: {
      begin(s) { M = { n: 0, box: null }; S.left = s.time; for (const c of g.craft.list) if (c.S.kind === s.craft && c.gone > 0) g.craft.park(c); dropBags(); },
      run(dt, s) {
        for (let k = bags.length - 1; k >= 0; k--) { const b = bags[k]; b.v += 9.8 * dt; b.y -= b.v * dt; loot().move(b.i, b.x, b.y, b.z); if (b.y < b.floor) { b.y = b.floor; if (!b.down) { b.down = true; b.life = 5; g.audio?.land?.(.6); } b.v = 0; loot().move(b.i, b.x, b.y, b.z); if ((b.life -= dt) < 0) { loot().free(b.i); bags.splice(k, 1); } } }
        const c = g.craft.active, up = me.mode === 'craft' && c?.S.kind === s.craft; if (tick(dt, s)) return; const left = view.time;
        if (!up) { let h = null, bd = 1e9; for (const q of g.craft.list) if (q.S.kind === s.craft && !q.gone) { const d = hyp(q.state.x - me.x, q.state.z - me.z); if (d < bd) { bd = d; h = q; } } mark(h ? h.state : places[s.at], 'Board the helicopter'); view.y = h ? h.state.y : 0; view.time = left; return; }
        if (M.n >= s.drops.length) return bags.length && !bags.every((b) => b.down) ? undefined : advance();
        const [x, z] = s.drops[M.n], roof = Math.max(0, city.roofAt(x, z)), high = c.state.y - roof; mark({ x, y: roof + .1, z }, high > s.alt ? 'Lower' : s.text); view.time = left; view.progress = M.n / s.drops.length;
        if (hyp(x - me.x, z - me.z) < s.near && high < s.alt && high > 1) { M.n++; bags.push({ x: me.x, y: c.state.y - .5, z: me.z, v: 0, floor: Math.max(city.roofAt(me.x, me.z), city.heightAt(me.x, me.z)), i: loot().put(me.x, c.state.y - .5, me.z, '#c98a3e', 1.4) }); say(`Bread away. ${M.n} of ${s.drops.length}.`, 'good'); }
      },
      clean: dropBags,
    },
  };
}
