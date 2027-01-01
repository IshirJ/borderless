// Wanted levels 1 to 5: patrol cars, guns, roadblocks, then a helicopter with armed units (airpolice.js), then armoured vans. The police only know where you were last seen, so breaking line of sight always works.
const T = {
  maxCars: 4, maxOfficers: 6,
  cars: [0, 1, 3, 4, 4, 4], speed: [0, 14, 20, 28, 29, 27], escape: [0, 12, 18, 25, 30, 36], grace: 18,
  heat: { assault: 10, shot: 6, foe: 15, kill: 30, copkill: 60, explosion: 30, collapse: 90 }, floor: { copkill: 60, kill: 30, explosion: 30, collapse: 130 }, levelAt: [0, 1, 30, 60, 130, 220],
  witness: 30, officerSight: 45, carSight: 55,
  firstCar: 5, nextCar: 4, spawnMin: 75, spawnMax: 150, drop: 190,
  arrestReach: 2.3, arrestCarReach: 3.4, arrestSpeed: 1.6, arrestTime: 2.5,
  dismount: 18, blockEvery: 20,
  // who comes, by stars: each star brings heavier weapons and more armour. Two sorts per level, so a crew is mixed
  unit: { 1: [{ hp: 80, weapon: 'pistol' }], 2: [{ hp: 85, weapon: 'pistol' }, { hp: 95, weapon: 'shotgun' }], 3: [{ hp: 105, weapon: 'smg', armour: 4 }, { hp: 115, weapon: 'shotgun', armour: 4 }], 4: [{ hp: 130, weapon: 'rifle', armour: 4 }, { hp: 145, weapon: 'smg', armour: 5 }], 5: [{ hp: 180, weapon: 'rifle', armour: 5 }, { hp: 210, weapon: 'shotgun', armour: 5 }] },
  backup: { next: 0.6, quit: 0.5, crew: 3, min: 50, max: 95 },      // with your crew beside you they send more, and faster
  vanHp: 520, vanPaint: '#262c33', bays: 3, bayNear: 150, bayGone: 200,
};

export function createPolice(scene, { world, life = null, combat, audio = null, say = () => {}, people = null, random = Math.random } = {}) {
  const slots = []; for (let i = 0; i < T.maxCars; i++) slots.push({ car: null, on: false, block: false, crew: 0, routeT: 0, tx: 0, tz: 0, stopped: false, heavy: false });
  const officers = []; for (let i = 0; i < T.maxOfficers; i++) officers.push({ actor: null, gen: 0, sees: false, look: 0, gx: 0, gz: 0, roam: 0 });
  const last = { x: 0, z: 0 }, me = { x: 0, z: 0, vx: 0, vz: 0, speed: 0, mode: 'foot', look: 0 };
  let chase = 0;      // how long they have been after you: a long chase wears them out
  const worn = () => Math.min(1, Math.max(0, (chase - 60) / 90));
  let level = 0, heat = 0, unseen = 0, seen = false, lookT = 0, carT = 0, blockT = 0, arrest = 0, placed = false;

  const cx = (c) => c.x ?? c.state?.x ?? 0, cz = (c) => c.z ?? c.state?.z ?? 0;
  const dist = (x0, z0, x1, z1) => Math.hypot(x1 - x0, z1 - z0);
  const liveOfficers = () => { let n = 0; for (const o of officers) if (o.actor) n++; return n; };
  const liveCars = () => { let n = 0; for (const s of slots) if (s.on) n++; return n; };

  function witnessed(kind, x, z) {
    if (kind === 'copkill' || kind === 'collapse') return true;                 // the officer saw it happen; a falling building the whole town hears
    if (level > 0 && seen) return true;
    for (const o of officers) { const a = o.actor; if (a && a.alive && !a.w.down && dist(a.x, a.z, x, z) < T.officerSight && combat.sight(a.x, a.z, x, z)) return true; }
    for (const s of slots) if (s.on && dist(cx(s.car), cz(s.car), x, z) < T.carSight && combat.sight(cx(s.car), cz(s.car), x, z)) return true;
    const walkers = life?.walkers;
    if (walkers) for (const k of walkers) {
      if (k.w?.down || k.w?.dead || k.hp <= 0 || k.w?.object3D?.visible === false) continue;
      if (dist(k.x, k.z, x, z) < T.witness && combat.sight(k.x, k.z, x, z)) return true;
    }
    return false;
  }
  const levelOf = (h) => { let n = 0; while (n < 5 && h >= T.levelAt[n + 1]) n++; return n; };
  const NEWS = ['', 'Someone called the police. A car is on its way.', 'They are shooting now, and they have shotguns.', 'Roadblocks, vests and submachine guns.', 'Rifles, and a helicopter. Get out of the light.', 'The army is on its way: soldiers, tanks, gunships and jets.'];
  function raise(to) {
    const next = levelOf(to); heat = to;
    if (next > level) { level = next; carT = Math.min(carT, T.firstCar); blockT = 3; rearm(); say(NEWS[next], 'bad'); }
  }
  function crime(kind, x, z) {
    if (!(kind in T.heat) || !witnessed(kind, x, z)) return false;
    let h = Math.max(heat + T.heat[kind], T.floor[kind] ?? 0);
    // hurting or shooting near an officer is violence
    if (kind === 'assault' || kind === 'shot') for (const o of officers) { const a = o.actor; if (a && a.alive && dist(a.x, a.z, x, z) < 30) { h = Math.max(h, T.levelAt[2]); break; } }
    // fists and shots alone never bring the roadblocks. Killing, bombs and falling buildings do, and in the end the army
    if (kind !== 'copkill') chase = Math.max(0, chase - 20);
    if (kind === 'assault' || kind === 'shot' || kind === 'foe') h = heat >= T.levelAt[3] ? heat + T.heat[kind] * .5 : Math.min(h, Math.max(heat, T.levelAt[3] - 1));
    last.x = x; last.z = z; unseen = -T.grace;
    if (level === 0) carT = T.firstCar;
    raise(h);
    return true;
  }

  /* ------------------------------------------------------------ units */
  const spot = { x: 0, z: 0 };
  // a junction near where you were last seen but never on top of you
  function spawnPoint() {
    const nodes = world.nodes, more = api.backup > 0 && level >= 3, near = life?.spawnCar ? (more ? T.backup.min : T.spawnMin) : 45, far = more ? T.backup.max : T.spawnMax;      // on foot they start closer, still out of sight
    let n = 0;
    if (nodes) for (const p of nodes) {
      const d = dist(p.x, p.z, last.x, last.z);
      if (d < near || d > (life?.spawnCar ? far : 75) || dist(p.x, p.z, me.x, me.z) < near) continue;
      if (random() * ++n < 1) { spot.x = p.x; spot.z = p.z; }
    }
    // the first car comes from the station when it is close enough
    const door = world.station?.front, st = door && nodes ? nodes.reduce((a, b) => (dist(b.x, b.z, door.x, door.z) < dist(a.x, a.z, door.x, door.z) ? b : a)) : null; if (level === 1 && life?.spawnCar && st && dist(st.x, st.z, me.x, me.z) < 150 && dist(st.x, st.z, me.x, me.z) > 50) { spot.x = st.x; spot.z = st.z; return true; }
    if (n) return true;
    for (let i = 0; i < 12; i++) {
      const a = random() * 6.283, x = last.x + Math.sin(a) * (near + 15), z = last.z + Math.cos(a) * (near + 15);
      if (dist(x, z, me.x, me.z) >= near && !world.resolveCircle(x, z, 1.5).hit && !world.isWater?.(x, z)) { spot.x = x; spot.z = z; return true; }
    }
    return false;
  }
  function addCar(x, z, h, block, heavy = false) {
    const s = slots.find((v) => !v.on); if (!s) return null;
    // a car standing at the station goes out first, if you are not right beside it
    let car = null; if (!block && !heavy) for (let i = bays.length - 1; i >= 0; i--) { const b = bays[i]; if (b.car?.alive && dist(b.car.x, b.car.z, x, z) < 70 && dist(b.car.x, b.car.z, me.x, me.z) > 45) { car = b.car; b.car = null; x = car.x; z = car.z; break; } }
    car ||= life?.spawnCar?.({ type: heavy ? 'van' : 'police', x, z, h }); if (!car) return null;
    if (heavy) { const c = life.cars?.find((v) => v.spawned === car); if (c) { c.color = T.vanPaint; c.hp = T.vanHp; } }
    s.heavy = heavy; car.siren?.(true);
    combat.extraCars.push(car);   // bullets stop on police cars too
    Object.assign(s, { car, on: true, block, crew: !block && api.backup > 0 && level >= 3 ? T.backup.crew : 2, routeT: 0, stopped: false, tx: x, tz: z });
    return s;
  }
  function removeCar(s) { if (!s.on) return; const i = combat.extraCars.indexOf(s.car); if (i >= 0) combat.extraCars.splice(i, 1); s.car.remove?.(); s.car = null; s.on = s.heavy = false; }
  function abandon(s) { const i = combat.extraCars.indexOf(s.car), c = s.car.car; if (i >= 0) combat.extraCars.splice(i, 1); if (c) { s.car.siren?.(false); s.car.drive?.(c.x, c.z, 0); Object.assign(c, { left: true, extra: true, spawned: null, moving: false, path: null, v: 0 }); } else s.car.remove?.(); s.car = null; s.on = s.heavy = false; s.empty = 0; }
  let sort = 0;
  /** another star: those already here take the heavier weapons out of the car */
  function rearm() { const L = T.unit[level]; if (!L) return; for (const o of officers) { const a = o.actor; if (!a?.alive || a.gen !== o.gen) continue; const U = L[sort++ % L.length]; a.weapon = a.gun = U.weapon; a.hp += Math.max(0, U.hp - 80) * .5; a.armed = false; api.dress?.(a, U.armour || 0); } }
  function addOfficer(x, z) {
    const o = officers.find((v) => !v.actor); if (!o) return false;
    const r = world.resolveCircle(x, z, 0.4);
    const L = T.unit[Math.max(1, level)], U = L[sort++ % L.length], a = combat.spawnActor({ kind: 'police', outfit: 'police', x: r.x, z: r.z, hp: U.hp, weapon: U.weapon });
    if (!a) return false;
    a.gun = U.weapon; api.dress?.(a, U.armour || 0);
    Object.assign(o, { actor: a, gen: a.gen, sees: false, look: 0, gx: last.x, gz: last.z, roam: 0 });
    if (level < 2) a.w.hold?.('none');
    return true;
  }
  function removeOfficer(o) { if (o.actor && o.actor.gen === o.gen) combat.release(o.actor); o.actor = null; }
  function dismount(s) {
    const x = cx(s.car), z = cz(s.car), h = s.car.h ?? s.car.state?.h ?? 0;
    while (s.crew > 0 && liveOfficers() < T.maxOfficers) {
      const side = s.crew === 2 ? 1.6 : -1.6, b = s.crew > 2 ? -1.3 : 0;
      if (!addOfficer(x + Math.cos(h) * side + Math.sin(h) * b, z - Math.sin(h) * side + Math.cos(h) * b)) break;
      s.crew--;
    }
  }

  function dispatch(dt) {
    carT -= dt;
    if (carT > 0) return;
    const more = api.backup > 0 && level >= 3, want = more ? T.maxCars : level >= 3 ? T.cars[level] - 2 : T.cars[level];    // at three, two cars are kept for a roadblock
    let chasing = 0, vans = 0; for (const s of slots) if (s.on && !s.block) { chasing++; if (s.heavy) vans++; }
    if (life?.spawnCar) {
      // the armoured van takes the place of the patrol car furthest from you
      if (level === 5 && !vans && chasing >= want) { let far = null, fd = 30; for (const s of slots) if (s.on && !s.block) { const d = dist(cx(s.car), cz(s.car), me.x, me.z); if (d > fd) { fd = d; far = s; } } if (far) { removeCar(far); chasing--; } }
      if (chasing >= want && !(level === 5 && !vans && chasing < 3)) return;
      if (spawnPoint() && addCar(spot.x, spot.z, Math.atan2(last.x - spot.x, last.z - spot.z), false, level === 5 && !vans)) carT = more ? T.backup.next : T.nextCar; else carT = 1;
    } else {
      // no vehicles yet: send them on foot
      if (liveOfficers() >= Math.min(T.maxOfficers, level * 2)) return;
      if (spawnPoint()) { addOfficer(spot.x, spot.z); addOfficer(spot.x + 1.5, spot.z); }
      carT = T.nextCar;
    }
  }
  function roadblock(dt) {
    if (level < 3 || !life?.spawnCar) return;
    blockT -= dt;
    if (blockT > 0) return;
    blockT = 2;
    if (me.speed < 4 || !world.nodes) return;
    const alongX = Math.abs(me.vx) > Math.abs(me.vz), dir = Math.sign(alongX ? me.vx : me.vz) || 1;
    let best = null, bd = 1e9;
    for (const p of world.nodes) {
      const ahead = (alongX ? p.x - me.x : p.z - me.z) * dir, off = Math.abs(alongX ? p.z - me.z : p.x - me.x);
      if (off < 8 && ahead > 55 && ahead < 140 && ahead < bd) { bd = ahead; best = p; }
    }
    if (!best) return;
    for (const s of slots) if (s.on && s.block) removeCar(s);
    // make room: a chase car gives way to the block
    while (liveCars() > T.maxCars - 2) { const s = slots.find((v) => v.on && !v.block); if (!s) break; removeCar(s); }
    // two cars side by side across the road
    for (const side of [-2.6, 2.6]) {
      const s = addCar(best.x + (alongX ? 0 : side), best.z + (alongX ? side : 0), alongX ? 0 : Math.PI / 2, true);
      if (s) { s.crew = 1; if (liveOfficers() < T.maxOfficers && addOfficer(best.x + (alongX ? dir * 2.5 : side), best.z + (alongX ? side : dir * 2.5))) s.crew = 0; }
    }
    blockT = T.blockEvery;
  }

  function driveCars(dt) {
    for (const s of slots) {
      if (!s.on) continue;
      if (s.car.alive === false) { removeCar(s); continue; }      // someone drove off in it
      const x = cx(s.car), z = cz(s.car), dMe = dist(x, z, me.x, me.z);
      if (dMe > T.drop) { removeCar(s); continue; }
      const dLast = dist(x, z, last.x, last.z);
      // everyone who came in it is gone: the car is left standing and the next one is sent
      if (api.backup > 0 && level >= 3 && s.stopped && !s.crew) { s.empty = (s.empty || 0) + dt; if (s.empty > T.backup.quit && !officers.some((o) => o.actor?.alive && dist(o.actor.x, o.actor.z, x, z) < 14)) { abandon(s); continue; } } else s.empty = 0;
      const near = (seen ? dMe : dLast) < T.dismount && (me.speed < 7 || !seen);
      if (s.block) { if (dMe < 25 && me.speed < 7) dismount(s); continue; }
      // held up in traffic close by: out of the car and on foot
      if (s.px !== undefined && dist(x, z, s.px, s.pz) < .8 * dt * 2) s.stuck = (s.stuck || 0) + dt; else s.stuck = 0; s.px = x; s.pz = z;
      if (near || s.stuck > 4 && s.crew && dMe < 70 && me.speed < 3) {
        if (!s.stopped) { s.stopped = true; s.car.drive?.(x, z, 0); }
        dismount(s);
        continue;
      }
      // an empty car whose crew is on foot stays put until you are gone
      if (s.crew === 0) { if (dMe > 45) s.crew = 2; else continue; }
      s.stopped = false; s.routeT -= dt;
      if (s.routeT <= 0 || dist(x, z, s.tx, s.tz) < 6) {
        s.routeT = 1;
        s.tx = last.x; s.tz = last.z;
        const path = life?.route?.(x, z, last.x, last.z);
        if (path) for (const p of path) if (dist(x, z, p.x, p.z) > 8) { s.tx = p.x; s.tz = p.z; break; }
      }
      s.car.drive?.(s.tx, s.tz, T.speed[level]);
    }
  }

  function officerMinds(dt) {
    const dead = combat.state.dead;
    for (const o of officers) {
      const a = o.actor; if (!a) continue;
      if (!a.active || a.gen !== o.gen) { o.actor = null; continue; }
      if (!a.alive) continue;
      const d = dist(a.x, a.z, me.x, me.z);
      if (d > 80 && !o.sees) { removeOfficer(o); continue; }
      if (level >= 2 && !a.armed) { a.armed = true; a.w.hold?.(a.gun || 'pistol'); } else if (level < 2) a.armed = false;
      if (!o.sees) {
        a.w.aim?.(false, 0); a.aim = 0;
        o.roam -= dt;
        // search the last place you were seen, then poke around it
        if (o.roam <= 0 || dist(a.x, a.z, o.gx, o.gz) < 1) {
          o.roam = 4 + random() * 3;
          const near = dist(a.x, a.z, last.x, last.z) < 6;
          o.gx = last.x + (near ? (random() - 0.5) * 24 : 0); o.gz = last.z + (near ? (random() - 0.5) * 24 : 0);
        }
        combat.moveActor(a, o.gx, o.gz, dist(a.x, a.z, last.x, last.z) > 8 ? 3.4 : 1.4, dt);
        continue;
      }
      if (dead) { a.w.aim?.(false, 0); continue; }
      if (level >= 2) {
        if (d > 14) combat.moveActor(a, me.x, me.z, 3.6, dt);
        combat.fireAt(a, dt, true);
      } else {
        const reach = me.mode === 'car' ? 2.6 : 1.4;
        if (d > reach) combat.moveActor(a, me.x, me.z, d > 7 ? 4.2 : 2, dt);
        combat.face(a, me.x, me.z);
      }
    }
  }

  function look() {
    seen = false;
    for (const o of officers) {
      const a = o.actor; o.sees = false;
      if (!a || !a.alive || a.w.down) continue;
      if (dist(a.x, a.z, me.x, me.z) < T.officerSight && combat.sight(a.x, a.z, me.x, me.z)) { o.sees = true; seen = true; }
    }
    for (const s of slots) if (s.on && dist(cx(s.car), cz(s.car), me.x, me.z) < T.carSight * (1 - worn() * .4) && combat.sight(cx(s.car), cz(s.car), me.x, me.z)) seen = true;
    if (api.air?.sees || api.eyes?.()) seen = true;
    // only updated at the moment of looking, so a stale sighting never gives your position away
    if (seen) { last.x = me.x; last.z = me.z; }
  }

  // patrol cars standing in the station's bays: real cars you can take, there only while you are about
  const bays = Array.from({ length: T.bays }, () => ({ car: null, wait: 0 })); let bayT = 0;
  function tendBays(dt) {
    const B = world.station?.bays; if (!B || !life?.spawnCar || (bayT -= dt) > 0) return; bayT = .5;
    const d = dist(B[0].x, B[0].z, me.x, me.z), short = d > 90 && (api.busy || level > 1);      // the street only has room for so many extra cars
    for (let i = 0; i < T.bays; i++) {
      const b = bays[i], p = B[i]; if (b.car && !b.car.alive) { b.car = null; b.wait = 120; } b.wait -= .5;
      if (b.car) { if (d > T.bayGone || short) { b.car.remove(); b.car = null; } }
      else if (p && !level && !api.busy && b.wait <= 0 && d < T.bayNear && dist(p.x, p.z, me.x, me.z) > 6) b.car = life.spawnCar({ type: 'police', x: p.x, z: p.z, h: p.h });
    }
  }

  function siren() {
    // only what a real car near you would sound like, from the side it is on
    let near = 0, pan = 0;
    for (const s of slots) if (s.on && s.car.alive !== false) { const dx = cx(s.car) - me.x, dz = cz(s.car) - me.z, d = Math.hypot(dx, dz) || 1, k = 1 - d / 130; if (k > near) { near = k; pan = (-dx * Math.cos(me.look) + dz * Math.sin(me.look)) / d * .8; } }
    audio?.siren?.(near, pan);
  }

  function clear() {
    for (const o of officers) removeOfficer(o);
    for (const s of slots) removeCar(s);
    level = heat = unseen = arrest = 0; seen = false;
    audio?.siren?.(0);
  }
  function set(n) {
    n = Math.max(0, Math.min(5, Math.round(n) || 0));
    if (!n) return clear();
    last.x = me.x; last.z = me.z; unseen = -T.grace;
    level = 0; carT = T.firstCar; raise(T.levelAt[n]);
  }

  function update(dt, ctx) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    if (ctx && Number.isFinite(ctx.x) && Number.isFinite(ctx.z)) {
      const vx = placed ? (ctx.x - me.x) / dt : 0, vz = placed ? (ctx.z - me.z) / dt : 0, k = Math.min(1, dt * 8);
      if (vx * vx + vz * vz > 8100) { me.vx = me.vz = 0; } else { me.vx += (vx - me.vx) * k; me.vz += (vz - me.vz) * k; }   // a jump that big is a respawn
      me.x = ctx.x; me.z = ctx.z; me.mode = ctx.mode; me.look = ctx.yaw || 0; me.speed = Math.hypot(me.vx, me.vz); placed = true;
    }
    tendBays(dt); api.air?.update(dt, level, last, me, seen);
    if (!level) { chase = 0; return; }
    chase += dt; lookT -= dt;
    if (lookT <= 0) { lookT = 0.2; look(); }
    if (seen) unseen = 0;
    else {
      unseen += dt;
      if (unseen >= T.escape[level] * (1 - worn() * .5)) { clear(); say('You lost them.', 'good'); audio?.win?.(); api.onEscape(); return; }
    }
    dispatch(dt); roadblock(dt); driveCars(dt); officerMinds(dt); siren();

    // arrest: an officer beside a slow or stationary player
    let held = false;
    if (!combat.state.dead && me.speed < T.arrestSpeed) {
      const reach = me.mode === 'car' ? T.arrestCarReach : T.arrestReach;
      for (const o of officers) { const a = o.actor; if (a && a.alive && !a.w.down && o.sees && dist(a.x, a.z, me.x, me.z) < reach) { held = true; break; } }
    }
    arrest = held ? arrest + dt : Math.max(0, arrest - dt * 1.5);
    if (arrest >= T.arrestTime) { clear(); audio?.fail?.(); api.onBusted(); }
  }

  const api = {
    get level() { return level; },
    get heat() { return heat; },
    get searching() { return level && !seen && unseen > 0 ? Math.max(0, 1 - unseen / T.escape[level]) : 0; },
    get arrest() { return Math.min(1, arrest / T.arrestTime); },
    get seen() { return seen; },
    get cars() { return liveCars(); }, get units() { return slots.filter((s) => s.on).map((s) => s.car); },
    get officers() { return liveOfficers(); },
    lastSeen: last, air: null, dress: null, busy: false, /** how many of your people are out: main reason to send more */ backup: 0, bays, get slots() { return slots; },
    crime, clear, set, update,
    onBusted: () => {}, onEscape: () => {},
  };
  if (combat) combat.onCrime = crime;
  return api;
}
