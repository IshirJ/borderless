// Weapons, health, the armed people (enemies and officers share one body pool), cash drops and shot effects.
// Stylised on purpose: people flinch, fall and drop cash. No blood.
import * as THREE from 'three';
import { createPedestrian } from './people.js';

export const WEAPONS = {
  fists:  { name: 'Fists', melee: true, damage: [10, 12, 22], reach: 1.5, rate: 0.36 },
  bat:    { name: 'Bat', melee: true, damage: [26, 26, 34], reach: 2.0, rate: 0.62 },
  pistol: { name: 'Pistol', damage: 26, rate: 0.26, mag: 12, reload: 1.1, spread: 0.008, bloom: 0.012, range: 80, kick: 0.022, auto: false },
  smg:    { name: 'SMG', damage: 11, rate: 0.085, mag: 30, reload: 1.6, spread: 0.018, bloom: 0.006, range: 60, kick: 0.010, auto: true },
  shotgun: { name: 'Shotgun', look: 'shotgun', damage: 13, pellets: 8, rate: 0.85, mag: 6, reload: 2.2, spread: 0.045, bloom: 0.004, range: 32, kick: 0.05, auto: false },
  rifle:  { name: 'Rifle', look: 'rifle', damage: 24, rate: 0.115, mag: 30, reload: 1.9, spread: 0.007, bloom: 0.007, range: 120, kick: 0.016, auto: true },
  grenade: { name: 'Grenade', look: 'grenade', thrown: true, damage: 0, rate: 1.1, mag: 1, reload: 0.5, spread: 0, bloom: 0, range: 40, kick: 0, auto: false },
  molotov: { name: 'Molotov', look: 'molotov', thrown: true, damage: 0, rate: 1.1, mag: 1, reload: 0.6, spread: 0, bloom: 0, range: 40, kick: 0, auto: false },
  sniper: { name: 'Sniper', look: 'sniper', scope: true, damage: 130, rate: 1.35, mag: 5, reload: 2.6, spread: 0.0004, hip: 0.05, bloom: 0, range: 260, kick: 0.03, auto: false },
  launcher: { name: 'Launcher', look: 'launcher', rocket: true, damage: 0, rate: 1.2, mag: 1, reload: 2.4, spread: 0.002, bloom: 0, range: 220, kick: 0.05, auto: false },
};
const LOADED = Object.keys(WEAPONS).filter((k) => !WEAPONS[k].melee), rounds = () => Object.fromEntries(LOADED.map((k) => [k, 0]));
const T = {
  regenWait: 4, regenRate: 5, regenTo: 50,
  comboWindow: 0.9, lockRange: 35, lockCone: 1.05, runAim: 0.28,      // runAim: how long the gun stays up after a shot on the run (s)
  maxEnemies: 10, maxOfficers: 6, maxCrew: 3, maxArmy: 8, bodyTime: 7,
  personR: 0.32, personH: 1.8, carHit: 0.4,
  // incoming fire: never more than one hit per gap, so a crowd of shooters stays survivable
  hitGap: 0.28, firstAim: 0.9,
  foe: { pistol: { every: 1.25, damage: 8, range: 28 }, smg: { every: 0.5, damage: 4, range: 24 }, bat: { every: 1.3, damage: 11, range: 1.7 }, fists: { every: 1.0, damage: 6, range: 1.4 }, rifle: { every: 0.6, damage: 6, range: 46 }, sniper: { every: 2.6, damage: 22, range: 62 }, shotgun: { every: 1.7, damage: 12, range: 17 } },
  // what your own people do to whoever they shoot at
  crew: { pistol: 29, smg: 16, shotgun: 68, rifle: 30, sniper: 130, bat: 34, fists: 16 }, crewAim: { near: .94, fall: .007, least: .4, pace: .55, reach: 1.6 },
};
const SIZES = { sedan: [1.85, 1.45, 4.6], van: [2.0, 2.2, 5.0], suv: [2.0, 1.85, 4.7], muscle: [1.95, 1.35, 4.8], taxi: [1.85, 1.55, 4.6], police: [1.9, 1.55, 4.7], pickup: [2.0, 1.85, 5.2], coupe: [1.9, 1.3, 4.3] };
const T_HOLE = 10;      // s a bullet hole stays; it shrinks away in the last one
const POOL = { tracer: 24, flash: 8, chip: 96, hole: 64, cash: 16 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createCombat(scene, { world, life = null, player, audio = null, camera = null, say = () => {}, people = null,
  makePedestrian = createPedestrian, random = Math.random, touch = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false } = {}) {
  const state = { hp: 100, armour: 0, weapon: 'fists', ammo: rounds(), mag: 0, owned: ['fists'], dead: false };
  const mags = rounds();
  const ctx = { mode: 'foot', x: 0, z: 0, yaw: 0, pitch: 0, car: null };
  let held = false, queued = false, cool = 0, reloadT = 0, bloom = 0, aimT = 0, upT = 0, combo = 0, comboT = 0, swingT = -1, swingDamage = 0;
  let calmT = 99, hitT = 0, lockT = 0, shotCrimeT = 0, scareT = 0, time = 0, pspeed = 0, px = 0, pz = 0, placed = false;
  const lock = { x: 0, y: 0, z: 0 };

  const v = () => new THREE.Vector3();
  const O = v(), D = v(), M = v(), P = v(), E = v(), tmp = v(), N = v(), S = v(), up = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const hit = { t: 0, kind: '', i: -1, actor: null, nx: 0, ny: 1, nz: 0 };

  const groundY = (x, z) => world.heightAt?.(x, z) ?? 0;

  /* ------------------------------------------------------------ effects */
  function pool(n, geo, mat, name) {
    const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.name = name; mesh.frustumCulled = false; mesh.visible = false; mesh.count = n;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) mesh.setMatrixAt(i, zero);
    scene.add(mesh);
    const items = []; for (let i = 0; i < n; i++) items.push({ on: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, len: 0, value: 0, q: new THREE.Quaternion() });
    return { mesh, items, next: 0, live: 0, zero, take() { const k = this.next; this.next = (k + 1) % n; const it = items[k]; if (!it.on) this.live++; it.on = true; this.mesh.visible = true; return it; },
      drop(i) { if (!items[i].on) return; items[i].on = false; this.live--; mesh.setMatrixAt(i, zero); mesh.instanceMatrix.needsUpdate = true; if (!this.live) mesh.visible = false; },
      put(i, x, y, z, rot, sx, sy, sz) { mesh.setMatrixAt(i, m4.compose(P.set(x, y, z), rot, S.set(sx, sy, sz))); mesh.instanceMatrix.needsUpdate = true; } };
  }
  const glow = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false });
  const tracers = pool(POOL.tracer, new THREE.BoxGeometry(0.022, 0.022, 1).translate(0, 0, 0.5), glow('#ffd27a'), 'tracers');
  // a flat five-point star, turned to the camera
  // a small soft bloom with a hot centre
  const soft = new THREE.DataTexture(new Uint8Array(32 * 32 * 4), 32, 32); for (let i = 0; i < 1024; i++) { const r = Math.hypot((i % 32) / 15.5 - 1, (i >> 5) / 15.5 - 1), k = Math.max(0, 1 - r) ** 2.2; soft.image.data.set([255, 200 + 55 * k, 130 + 125 * k, 255 * Math.min(1, k * 1.5)], i * 4); } soft.needsUpdate = true;
  const flare = glow('#ffd9a0'); flare.map = soft; flare.transparent = true; flare.depthWrite = false;
  const flashes = pool(POOL.flash, new THREE.PlaneGeometry(0.42, 0.42), flare, 'muzzle-flash');
  const chips = pool(POOL.chip, new THREE.TetrahedronGeometry(0.035), new THREE.MeshBasicMaterial({ color: '#cbbfa8' }), 'chips');
  const holes = pool(POOL.hole, new THREE.CircleGeometry(0.045, 8), new THREE.MeshBasicMaterial({ color: '#141210', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 'bullet-holes');
  const cash = pool(POOL.cash, new THREE.BoxGeometry(0.26, 0.07, 0.15), new THREE.MeshBasicMaterial({ color: '#6fbf73' }), 'cash');

  function tracer(from, to) {
    const it = tracers.take(), dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, len = Math.hypot(dx, dy, dz) || 1;
    it.t = 0.07; it.q.setFromUnitVectors(Z, tmp.set(dx / len, dy / len, dz / len));
    tracers.put(tracers.items.indexOf(it), from.x, from.y, from.z, it.q, 1, 1, len);
  }
  function flash(at) {
    const it = flashes.take(); it.t = 0.05; it.x = at.x; it.y = at.y; it.z = at.z;
    if (camera) it.q.copy(camera.quaternion); else it.q.identity();
    flashes.put(flashes.items.indexOf(it), at.x, at.y, at.z, it.q, 1, 1, 1);
  }
  function burst(x, y, z, nx, ny, nz, n) {
    for (let i = 0; i < n; i++) { const c = chips.take(); c.t = 0.35 + random() * 0.3; c.x = x; c.y = y; c.z = z; c.vx = nx * 2 + (random() - 0.5) * 3; c.vy = ny * 2 + random() * 2; c.vz = nz * 2 + (random() - 0.5) * 3; }
  }
  function hole(x, y, z, nx, ny, nz) {
    const it = holes.take(); it.t = T_HOLE; it.x = x + nx * .012; it.y = y + ny * .012; it.z = z + nz * .012; it.q.setFromUnitVectors(Z, N.set(nx, ny, nz).normalize());
    holes.put(holes.items.indexOf(it), x + nx * 0.012, y + ny * 0.012, z + nz * 0.012, it.q, 1, 1, 1);
    api.onWall?.(x, y, z, nx, ny, nz, 1);
  }
  function dropCash(x, z, value) {
    const it = cash.take(); it.x = x; it.z = z; it.y = groundY(x, z) + 0.18; it.value = Math.max(1, Math.round(value)); it.t = 30;
  }

  /* ------------------------------------------------------------ people */
  const actors = [], enemies = [];
  function spawnActor({ kind = 'enemy', outfit = 'gang', x = 0, z = 0, hp = 60, weapon = 'pistol', who = null }) {
    const cap = { police: T.maxOfficers, crew: T.maxCrew, army: T.maxArmy }[kind] ?? T.maxEnemies;
    let used = 0, a = null;
    for (const o of actors) { if (o.kind !== kind) continue; if (o.active) used++; else if (!a && o.outfit === outfit && o.who === who) a = o; }
    if (used >= cap) { let o = null; for (const q of actors) if (q.kind === kind && q.active && !q.alive && q.deadT < T.bodyTime - 3 && q.outfit === outfit && q.who === who && (!o || q.deadT < o.deadT)) o = q; if (!o) return null; release(o); a = o; }      // full: whoever has been lying there longest makes room
    if (!a) {
      const w = makePedestrian(people, actors.length, who ? { who } : { outfit }); scene.add(w.object3D);
      a = { kind, outfit, who, w, active: false, gen: 0, x: 0, y: 0, z: 0, h: 0, hp: 0, maxHp: 0, weapon: '', alive: false, speed: 0, cool: 0, aim: 0, deadT: 0, cash: 0, side: 1, sideT: 0, tx: 0, tz: 0 };
      actors.push(a);
    }
    a.w.revive?.(); a.w.object3D.rotation.set(0, 0, 0); a.w.object3D.visible = true; a.w.hold?.(weapon === 'fists' ? 'none' : weapon);
    Object.assign(a, { active: true, alive: true, x, z, y: groundY(x, z), h: random() * 6.28, hp, maxHp: hp, weapon, speed: 0, cool: 0, aim: 0, deadT: 0, sideT: 0, hurtT: 0, limp: false, fly: null, own: false, held: false, saw: false, side: random() < 0.5 ? -1 : 1, cash: 20 + Math.floor(random() * 60) });
    a.gen++;
    a.w.setPose(x, z, a.h); a.w.object3D.position.y = a.y;
    return a;
  }
  function release(a) {
    if (!a.active) return;
    a.active = a.alive = false; a.w.object3D.visible = false;
  }
  function face(a, x, z) { a.h = Math.atan2(x - a.x, z - a.z); }
  // walk towards a point; when a wall stops you, slide along it for a moment
  function moveActor(a, x, z, speed, dt) {
    if (!a.alive || a.w.down || a.held) return;
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
    if (a.hurtT > 0) { a.hurtT -= dt; speed *= 0.15; } else if (a.limp) speed *= 0.55;
    if (d < 0.2 || speed <= 0) return;
    let h = Math.atan2(dx, dz);
    if (api.nav && d > 3 && !sight(a.x, a.z, x, z)) { const p = api.nav.steer(a, x, z, dt); if (p) { h = Math.atan2(p.x - a.x, p.z - a.z); a.sideT = 0; } }      // round the block, not into the wall
    if (a.sideT > 0) { a.sideT -= dt; h += a.side * 1.5; }
    const step = Math.min(d, speed * dt), nx = a.x + Math.sin(h) * step, nz = a.z + Math.cos(h) * step;
    const r = world.resolveCircle(nx, nz, 0.3);
    const gx = r.x, gz = r.z;
    if (world.isWater?.(gx, gz)) { a.sideT = 0.8; return; }
    if (Math.hypot(gx - a.x, gz - a.z) < step * 0.5 && a.sideT <= 0) { a.sideT = 0.9; a.side = -a.side; }
    a.x = gx; a.z = gz; a.h = h; a.speed = speed;
  }

  // one armed person against another: your crew and whoever they are fighting
  function duel(a, t, dt, clear) {
    const f = T.foe[a.weapon] || T.foe.pistol, dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz), crew = a.kind === 'crew';
    if (!a.alive || a.w.down || !t.active || !t.alive || !clear || d > f.range * (crew ? T.crewAim.reach : 1)) { a.aim = 0; a.w.aim?.(false, 0); return; }
    if (!a.own) face(a, t.x, t.z);
    const gun = !WEAPONS[a.weapon]?.melee; if (gun) a.w.aim?.(true, 0);
    a.aim += dt; a.cool -= dt;
    if (a.aim < (gun ? (crew ? 0.3 : T.firstAim) : 0.25) || a.cool > 0) return;
    a.cool = f.every * (crew ? T.crewAim.pace : 1) * (0.8 + random() * 0.5); const h = Math.atan2(dx, dz), ux = dx / (d || 1), uz = dz / (d || 1), harm = crew ? T.crew[a.weapon] ?? 12 : f.damage;
    if (!gun) { a.w.punch?.(); audio?.punch?.(); damageActor(t, harm, ux, uz, false, a); return; }
    a.w.recoil?.(); M.set(a.x + Math.sin(h) * 0.45, a.y + 1.4, a.z + Math.cos(h) * 0.45); if (!a.own) a.w.muzzle?.(M);
    const lands = random() < (crew ? clamp(T.crewAim.near - d * (a.weapon === 'sniper' ? 0.001 : T.crewAim.fall), T.crewAim.least, 1) : clamp(0.5 - d * 0.013, 0.1, 0.62) * (1 - 0.6 * (t.low || 0)));      // ducked behind something: harder to hit
    E.set(t.x, t.y + 1.15, t.z); if (!lands) { E.x += (random() - 0.5) * 2.2; E.y += random() - 0.4; E.z += (random() - 0.5) * 2.2; }
    tracer(M, E); flash(M); audio?.shot?.(a.weapon, Math.hypot(ctx.x - a.x, ctx.z - a.z));
    if (lands) { burst(E.x, E.y, E.z, 0, 0.5, 0, 3); if (t.mark) t.hit(harm, ux, uz); else damageActor(t, a.weapon === 'shotgun' ? harm * clamp(1.25 - d / 32, 0.4, 1) : harm, ux, uz, false, a); } else burst(E.x, groundY(E.x, E.z) + 0.03, E.z, 0, 1, 0, 3);
  }

  // an enemy or officer pulls the trigger (or swings) at the player, or at one of the crew when they are the nearer trouble
  function fireAt(a, dt, clear) {
    if (a.held) return;
    const other = api.aimFor(a, clear); if (other) return duel(a, other, dt, true);
    const f = T.foe[a.weapon] || T.foe.pistol, dx = ctx.x - a.x, dz = ctx.z - a.z, d = Math.hypot(dx, dz);
    if (state.dead || !a.alive || a.w.down || !clear || ctx.alt > 25 || d > f.range) { a.aim = 0; a.w.aim?.(false, 0); return; }
    face(a, ctx.x, ctx.z);
    const gun = !WEAPONS[a.weapon]?.melee;
    if (gun) a.w.aim?.(true, 0);
    a.aim += dt; a.cool -= dt;
    if (a.aim < (gun ? T.firstAim : 0.25) || a.cool > 0) return;
    a.cool = f.every * (0.8 + random() * 0.5);
    if (!gun) {
      a.w.punch?.(); audio?.punch?.();
      if (ctx.mode !== 'car') { const k = api.parry(a, a.x, a.z); if (k > 0) incoming(f.damage * k, a.x, a.z); }
      return;
    }
    a.w.recoil?.();
    M.set(a.x + Math.sin(a.h) * 0.45, a.y + 1.4, a.z + Math.cos(a.h) * 0.45); a.w.muzzle?.(M);
    // far, fast or in a car: harder to hit
    const chance = clamp(0.55 - d * 0.014 - pspeed * 0.04, 0.06, 0.5) * api.guard(a.x, a.z);
    const lands = random() < chance;
    E.set(ctx.x, playerY() + 1.15 - 0.45 * (player?.low || 0), ctx.z);
    if (!lands) { E.x += (random() < 0.5 ? -1 : 1) * (0.6 + random()); E.y += random() - 0.4; E.z += (random() - 0.5) * 1.6; }
    tracer(M, E); flash(M); audio?.shot?.(a.weapon, Math.hypot(ctx.x - a.x, ctx.z - a.z));
    if (lands) incoming(f.damage * (ctx.mode === 'car' ? T.carHit : 1), a.x, a.z);
    else burst(E.x, groundY(E.x, E.z) + 0.03, E.z, 0, 1, 0, 3);
  }
  function incoming(amount, x, z) { if (hitT > 0) return; hitT = T.hitGap; hurt(amount, x, z); }

  function damageActor(a, amount, dx, dz, heavy, by = null) {
    if (!a.alive || a.own) return false;
    a.hp -= amount; a.foe = by; a.saw = true; const mine = by?.kind === 'crew';
    if (a.kind === 'crew') {      // your people go down, they do not die; crew.js decides what happens next
      a.aim = 0; a.calm = 0; audio?.grunt?.(Math.hypot(a.x - ctx.x, a.z - ctx.z));
      if (a.hp <= 0) { a.alive = false; a.deadT = 1e9; a.w.ragdoll?.(dx * 2.5, 1.2, dz * 2.5); a.w.die?.(); api.onDown(a); return true; }
      if (heavy) a.w.ragdoll?.(dx * 3, 1.5, dz * 3); else a.w.flinch?.(dx, dz);
      return false;
    }
    if (a.kind === 'army') api.onSoldier(a, by);
    if (a.hp <= 0) {
      a.alive = false; a.deadT = T.bodyTime;
      if (a.w.ragdoll) a.w.ragdoll(dx * 3.5, 2, dz * 3.5); else a.w.object3D.rotation.x = -1.5;
      a.w.die?.();
      if (a.kind === 'enemy') dropCash(a.x + dx * 0.8, a.z + dz * 0.8, a.cash);
      if (a.kind === 'police' || a.kind === 'army') api.onCrime('copkill', a.x, a.z); else if (!mine) api.onCrime(a.kind === 'enemy' ? 'foe' : 'kill', a.x, a.z);      // gang members who came for you: two stars at most
      return true;
    }
    if (heavy) a.w.ragdoll?.(dx * 3, 1.5, dz * 3); else { a.w.flinch?.(dx, dz); a.hurtT = 0.55; a.limp = a.hp < a.maxHp * 0.6; if (random() < 0.22) a.w.ragdoll?.(dx * 2.2, 0.8, dz * 2.2); }
    audio?.grunt?.(Math.hypot(a.x - ctx.x, a.z - ctx.z)); a.aim = 0; a.cool = Math.max(a.cool, 0.9);
    if (a.kind === 'police' || a.kind === 'army') api.onCrime('assault', a.x, a.z);
    return false;
  }
  function walkerUp(k) { return k.w.object3D.visible !== false && !k.w.down && !k.w.dead && !(k.hp <= 0); }
  function damageWalker(i, amount, dx, dz, heavy) {
    const k = life.walkers[i];
    k.hp = (k.hp ?? 40) - amount;
    const dead = k.hp <= 0;
    if (dead || heavy) { if (life.knock) life.knock(i, dx * 3.5, dz * 3.5); else k.w.ragdoll?.(dx * 3.5, 2, dz * 3.5); } else { k.w.flinch?.(dx, dz); if (random() < 0.35) { if (life.knock) life.knock(i, dx * 2.4, dz * 2.4); else k.w.ragdoll?.(dx * 2.4, 1, dz * 2.4); } }
    audio?.grunt?.(Math.hypot(k.x - ctx.x, k.z - ctx.z));
    if (dead) { k.w.die?.(); dropCash(k.x + dx * 0.8, k.z + dz * 0.8, k.cash ?? 10 + random() * 40); k.cash = 0; }
    api.onCrime(dead ? 'kill' : 'assault', k.x, k.z);
    return dead;
  }

  /* ------------------------------------------------------------ rays */
  // something solid at this height? You can shoot over a low wall, and over a roof once you stand on it
  function wallAt(x, y, z, r) {
    const c = world.resolveCircle(x, z, r); if (!c.hit) return null;
    const low = world.lowAt?.(x, z); if (low > 0) return y > groundY(x, z) + low ? null : c;
    const roof = world.roofAt?.(x, z) || 0; return (roof > 2.5 ? y > roof : y > 25) ? null : c;
  }
  // can someone at (x0,z0) see (x1,z1)? Low walls and benches do not block the view.
  function sight(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz);
    if (d < 1.2) return true;
    const n = Math.ceil((d - 1.2) / 0.9);
    for (let i = 0; i <= n; i++) {
      const t = (0.6 + (d - 1.2) * (n ? i / n : 0)) / d, x = x0 + dx * t, z = z0 + dz * t;
      if (world.resolveCircle(x, z, 0.25).hit && !(world.lowAt?.(x, z) > 0)) return false;
    }
    return true;
  }
  // entry distance of the ray into an upright person, or -1
  function rayPerson(o, d, x, y, z, max) {
    const ox = o.x - x, oz = o.z - z, a = d.x * d.x + d.z * d.z;
    let t0 = 0, t1 = max;
    if (a > 1e-8) {
      const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - T.personR * T.personR, disc = b * b - a * c;
      if (disc < 0) return -1;
      const s = Math.sqrt(disc); t0 = Math.max(t0, (-b - s) / a); t1 = Math.min(t1, (-b + s) / a);
    } else if (ox * ox + oz * oz > T.personR * T.personR) return -1;
    if (Math.abs(d.y) > 1e-8) {
      const a0 = (y - o.y) / d.y, a1 = (y + T.personH - o.y) / d.y;
      t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
    } else if (o.y < y || o.y > y + T.personH) return -1;
    return t0 <= t1 ? t0 : -1;
  }
  // oriented box; writes the face normal into hit when it is the nearest so far
  function rayCar(o, d, c, max) {
    const cx = c.x ?? c.state?.x, cz = c.z ?? c.state?.z, h = c.h ?? c.state?.h ?? 0;
    if ((o.x - cx) ** 2 + (o.z - cz) ** 2 > (max + 4) ** 2) return -1;
    const size = SIZES[c.type] || SIZES.coupe, s = Math.sin(h), k = Math.cos(h), y = groundY(cx, cz);
    const ox = o.x - cx, oz = o.z - cz;
    const lox = ox * k - oz * s, loz = ox * s + oz * k, ldx = d.x * k - d.z * s, ldz = d.x * s + d.z * k;
    let t0 = 0, t1 = max, axis = 1, sign = 1;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? lox : i === 1 ? o.y - y : loz, r = i === 0 ? ldx : i === 1 ? d.y : ldz;
      const lo = i === 0 ? -size[0] / 2 : i === 1 ? 0.25 : -size[2] / 2, hi = i === 0 ? size[0] / 2 : i === 1 ? size[1] : size[2] / 2;
      if (Math.abs(r) < 1e-8) { if (p < lo || p > hi) return -1; continue; }
      const a = (lo - p) / r, b = (hi - p) / r, near = Math.min(a, b);
      if (near > t0) { t0 = near; axis = i; sign = r > 0 ? -1 : 1; }
      t1 = Math.min(t1, Math.max(a, b));
      if (t0 > t1) return -1;
    }
    hit.nx = axis === 0 ? k * sign : axis === 2 ? s * sign : 0; hit.ny = axis === 1 ? sign : 0; hit.nz = axis === 0 ? -s * sign : axis === 2 ? k * sign : 0;
    return t0;
  }
  // nearest thing along the ray: city, ground, car or person
  function cast(o, d, max) {
    hit.t = max; hit.kind = ''; hit.thing = null; hit.car = null; hit.i = -1; hit.actor = null; hit.nx = -d.x; hit.ny = -d.y; hit.nz = -d.z;
    const STEP = 0.4;
    let prev = 0;
    for (let t = STEP; t <= max; t += STEP) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= groundY(x, z)) {
        let lo = prev, hi = t; for (let k = 0; k < 5; k++) { const mid = (lo + hi) / 2; if (o.y + d.y * mid <= groundY(o.x + d.x * mid, o.z + d.z * mid)) hi = mid; else lo = mid; }
        hit.t = hi; hit.kind = 'ground'; hit.nx = 0; hit.ny = 1; hit.nz = 0; break;
      }
      // swept: the wide circle touches anything between two steps, then the gap is walked finely, so a thin wall or fence cannot be stepped over
      let r = wallAt(x, y, z, 0.05); if (!r && wallAt(x, y, z, 0.24)) for (let q = prev + 0.05; q < t && !r; q += 0.05) { r = wallAt(o.x + d.x * q, o.y + d.y * q, o.z + d.z * q, 0.03); if (r) t = q; }
      if (r) {
        {
          const nx = r.nx, nz = r.nz;
          let lo = prev, hi = t; for (let k = 0; k < 5; k++) { const mid = (lo + hi) / 2; if (world.resolveCircle(o.x + d.x * mid, o.z + d.z * mid, 0.01).hit) hi = mid; else lo = mid; }
          hit.t = lo; hit.kind = 'wall'; hit.nx = nx; hit.ny = 0; hit.nz = nz; break;
        }
      }
      prev = t;
    }
    if (ctx.inside) return hit;      // in a room the street outside is out of reach
    const cars = life?.cars;
    if (cars) for (let i = 0; i < cars.length; i++) { const t = rayCar(o, d, cars[i], hit.t); if (t >= 0 && t < hit.t) { hit.t = t; hit.kind = 'car'; hit.car = cars[i]; } }
    if (ctx.mode !== 'car' && ctx.car) { const t = rayCar(o, d, ctx.car.state ?? ctx.car, hit.t); if (t >= 0 && t < hit.t) { hit.t = t; hit.kind = 'car'; } }
    for (const c of api.extraCars) { const t = rayCar(o, d, c, hit.t); if (t >= 0 && t < hit.t) { hit.t = t; hit.kind = 'car'; } }
    const walkers = life?.walkers;
    if (walkers) for (let i = 0; i < walkers.length; i++) { const k = walkers[i]; if (!walkerUp(k)) continue; const t = rayPerson(o, d, k.x, groundY(k.x, k.z), k.z, hit.t); if (t >= 0 && t < hit.t) { hit.t = t; hit.kind = 'walker'; hit.i = i; } }
    for (const a of actors) { if (!a.active || !a.alive || a.w.down || a.kind === 'crew') continue; const t = rayPerson(o, d, a.x, a.y, a.z, hit.t); if (t >= 0 && t < hit.t) { hit.t = t; hit.kind = 'actor'; hit.actor = a; } }
    const q = api.others?.ray(o, d, hit.t); if (q) { hit.t = q.t; hit.kind = 'craft'; hit.thing = q.thing; }      // aircraft and boats
    return hit;
  }

  /* ------------------------------------------------------------ player */
  const playerY = () => player?.state?.y ?? groundY(ctx.x, ctx.z);
  // touch: the nearest visible person in front, armed ones first
  function findTarget() {
    let best = 1e9, found = false;
    const consider = (x, y, z, weight) => {
      const dx = x - ctx.x, dz = z - ctx.z, d = Math.hypot(dx, dz);
      if (d > T.lockRange || d * weight >= best) return;
      if (Math.abs(wrap(Math.atan2(dx, dz) - ctx.yaw)) > T.lockCone) return;
      if (!sight(ctx.x, ctx.z, x, z)) return;
      best = d * weight; lock.x = x; lock.y = y + 1.2; lock.z = z; found = true;
    };
    for (const a of actors) if (a.active && a.alive && !a.w.down && a.kind !== 'crew' && !(a.kind === 'army' && a.calm)) consider(a.x, a.y, a.z, 0.4);
    const walkers = life?.walkers; if (walkers) for (const k of walkers) if (walkerUp(k)) consider(k.x, groundY(k.x, k.z), k.z, 1);
    // enemy aircraft and boats: from further away. Pointing at one beats the people in front of you
    if (api.others) for (const q of api.others.list()) { if (!q.foe || q.down) continue; const dx = q.x - ctx.x, dz = q.z - ctx.z, d = Math.hypot(dx, dz); const off = Math.abs(wrap(Math.atan2(dx, dz) - ctx.yaw)), up = Math.abs(Math.atan2(q.y - playerY() - 1.5, d) + ctx.pitch); if (d > 115 || off > .5 || (found && (off > .25 || up > .3))) continue; const k = d * (.004 + off); if (k >= best) continue; best = k; lock.x = q.x; lock.y = q.y; lock.z = q.z; found = true; }
    api.target = found ? lock : null;
  }
  function turnPlayer(h) {
    if (ctx.mode === 'car' || !player?.state) return;
    if (player.face) return player.face(h);      // within a few frames, not in one
    player.state.h = h; if (player.object3D) player.object3D.rotation.y = h;
  }
  const blindSpread = 0.075;
  function shoot(w) {
    const kind = state.weapon;
    mags[kind]--; state.mag = mags[kind]; cool = w.rate; aimT = player?.state?.run ? T.runAim : 1.2;
    const y = playerY();
    const heading = api.target ? Math.atan2(api.target.x - ctx.x, api.target.z - ctx.z) : ctx.yaw;
    const blind = api.blind; if (!blind && !(player?.state?.speed > 0.4)) turnPlayer(heading);      // on the move the chest turns to the shot and the legs go on where they were going
    M.set(ctx.x + Math.sin(heading) * 0.55, y + 1.42, ctx.z + Math.cos(heading) * 0.55); player?.muzzle?.(M);
    // where the player means to hit
    if (api.target) E.set(api.target.x, api.target.y, api.target.z);
    else {
      if (camera) {
        camera.getWorldDirection(D); O.copy(camera.position);
        // start level with the player so nothing behind them is hit
        O.addScaledVector(D, Math.max(0, tmp.set(ctx.x - O.x, y + 1.5 - O.y, ctx.z - O.z).dot(D)) + 0.4);
      } else { const c = Math.cos(ctx.pitch); D.set(Math.sin(ctx.yaw) * c, -Math.sin(ctx.pitch), Math.cos(ctx.yaw) * c); O.set(ctx.x, y + 1.5, ctx.z); }
      const t = cast(O, D, w.range).t; E.copy(O).addScaledVector(D, t + 0.05);
    }
    if (w.thrown) { player?.punch && kind !== 'grenade' && player.recoil?.(); if (kind === 'molotov' && api.launch) api.launch(kind, M, E); else lob(E); return; }
    D.subVectors(E, M); const reach = D.length(); D.divideScalar(reach || 1);
    const s = (w.scope && !api.scoped ? w.hip : w.spread) + bloom + (blind ? blindSpread : 0); aim0.copy(D);
    if (w.rocket) { flash(M); player?.recoil?.(); audio?.explosion?.(70); api.onRecoil(w.kick, 0); api.onCrime('shot', ctx.x, ctx.z); life?.scare?.(ctx.x, ctx.z, 40); alert(); D.x += (random() - 0.5) * 2 * s; D.y += (random() - 0.5) * 2 * s; D.z += (random() - 0.5) * 2 * s; api.launch?.(kind, M, D.normalize()); return; }
    for (let pellet = w.pellets || 1; pellet > 0; pellet--) {
    D.copy(aim0);
    D.x += (random() - 0.5) * 2 * s; D.y += (random() - 0.5) * 2 * s; D.z += (random() - 0.5) * 2 * s; D.normalize();
    bloom = Math.min(bloom + w.bloom, w.bloom * 6);
    const h = cast(M, D, w.range);
    // a muzzle already past a wall must not shoot through it
    if (!blind && !(player?.state?.y > 3) && !sight(ctx.x, ctx.z, M.x, M.z)) { h.t = 0; h.kind = 'wall'; }
    E.copy(M).addScaledVector(D, h.t);
    tracer(M, E); if (pellet === 1) { flash(M); player?.recoil?.(); audio?.shot?.(kind, 0); api.onRecoil(w.kick, (random() - 0.5) * w.kick * 0.5); }
    if (shotCrimeT <= 0) { shotCrimeT = 0.6; api.onCrime('shot', ctx.x, ctx.z); }
    if (scareT <= 0) { scareT = 0.5; life?.scare?.(ctx.x, ctx.z, 40); alert(); }
    const flat = Math.hypot(D.x, D.z) || 1, kx = D.x / flat, kz = D.z / flat;
    if (h.kind === 'actor') marker(damageActor(h.actor, w.damage, kx, kz, false), E);
    else if (h.kind === 'walker') marker(damageWalker(h.i, w.damage, kx, kz, false), E);
    else if (h.kind === 'craft') { burst(E.x, E.y, E.z, -D.x, -D.y, -D.z, 4); api.others.hurt(h.thing, w.damage || 20, D); api.onHitMarker(h.thing.down); }
    else if (h.kind) {
      burst(E.x, E.y, E.z, h.nx, h.ny, h.nz, 5);
      if (h.car) api.onCarHit(h.car, w.damage || 20);
      if (h.kind !== 'car') hole(E.x, E.y, E.z, h.nx, h.ny, h.nz);
    }
    }
  }
  /** one round from a gun on a boat or aircraft */
  function round(from, dir, range, damage) {
    const h = cast(from, dir, range); E.copy(from).addScaledVector(dir, h.t); tracer(from, E); const f = Math.hypot(dir.x, dir.z) || 1, kx = dir.x / f, kz = dir.z / f;
    if (shotCrimeT <= 0) { shotCrimeT = 0.6; api.onCrime('shot', ctx.x, ctx.z); } if (scareT <= 0) { scareT = 0.5; life?.scare?.(E.x, E.z, 40); alert(); }
    if (h.kind === 'actor') marker(damageActor(h.actor, damage, kx, kz, true), E); else if (h.kind === 'walker') marker(damageWalker(h.i, damage, kx, kz, true), E);
    else if (h.kind === 'craft') { burst(E.x, E.y, E.z, -dir.x, -dir.y, -dir.z, 4); api.others.hurt(h.thing, damage, dir); api.onHitMarker(h.thing.down); }
    else if (h.kind) { burst(E.x, E.y, E.z, h.nx, h.ny, h.nz, 5); if (h.car) api.onCarHit(h.car, damage); else hole(E.x, E.y, E.z, h.nx, h.ny, h.nz); }
    return h;
  }
  // a shot tells every enemy in earshot where you are
  function alert() { for (const a of actors) if (a.active && !a.saw && Math.hypot(a.x - ctx.x, a.z - ctx.z) < 45) a.saw = true; }
  // grenades: an arc to where you aim, two bounces, then the fuse runs out
  const aim0 = new THREE.Vector3(), bombs = [], bombGeo = new THREE.SphereGeometry(0.055, 12, 10), bombMat = new THREE.MeshStandardMaterial({ color: '#3b4530', roughness: 0.55, metalness: 0.4 });
  function lob(to) {
    const dx = to.x - M.x, dz = to.z - M.z, far = Math.hypot(dx, dz) || 1, d = clamp(far, 4, 34), v = Math.sqrt(9.8 * d) * 0.98, m = new THREE.Mesh(bombGeo, bombMat); m.castShadow = true; m.position.copy(M); m.position.y += 0.25; scene.add(m);
    bombs.push({ m, vx: dx / far * v * 0.72, vy: v * 0.68, vz: dz / far * v * 0.72, t: 2.1 }); player?.recoil?.(); audio?.punch?.(); aimT = 0.3;
  }
  /** a round from your crew's grenade launcher: spares you and them */
  function toss(from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.max(3, Math.hypot(dx, dz)), t = 0.5 + d / 24, m = new THREE.Mesh(bombGeo, bombMat); m.position.copy(from); scene.add(m); bombs.push({ m, vx: dx / t, vy: ((to.y || 0) - from.y) / t + 4.9 * t, vz: dz / t, t: t + 0.12, mate: true });
  }
  function flyBombs(dt) {
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i], p = b.m.position; b.t -= dt; b.vy -= 9.8 * dt; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt; b.m.rotation.x += dt * 9;
      const r = p.y < 6 ? world.resolveCircle(p.x, p.z, 0.08) : null; if (r?.hit) { p.x = r.x; p.z = r.z; const k = b.vx * r.nx + b.vz * r.nz; b.vx = (b.vx - 1.6 * k * r.nx) * 0.6; b.vz = (b.vz - 1.6 * k * r.nz) * 0.6; }
      const g = groundY(p.x, p.z) + 0.055; if (p.y < g) { p.y = g; b.vy = Math.abs(b.vy) > 1 ? -b.vy * 0.35 : 0; b.vx *= 0.6; b.vz *= 0.6; }
      if (b.t <= 0) { scene.remove(b.m); bombs.splice(i, 1); api.onBoom(p.x, p.z, b.mate); }
    }
  }

  function marker(killed, at) { burst(at.x, at.y, at.z, 0, 0.5, 0, 3); api.onHitMarker(killed); }
  function swing(w) {
    const r = player?.punch?.();
    cool = w.rate; aimT = 0;
    combo = comboT > 0 ? (combo + 1) % 3 : 0; comboT = T.comboWindow;
    swingDamage = w.damage[combo]; swingT = r?.hitAt ?? 0.18;
    turnPlayer(api.target ? Math.atan2(api.target.x - ctx.x, api.target.z - ctx.z) : ctx.yaw);
    audio?.punch?.();
  }
  function land() {
    const w = WEAPONS[state.weapon]; if (!w.melee) return;
    const h = ctx.mode === 'car' ? ctx.yaw : player?.state?.h ?? ctx.yaw;
    let best = w.reach, actor = null, wi = -1;
    const near = (x, z) => { const dx = x - ctx.x, dz = z - ctx.z, d = Math.hypot(dx, dz); return d < best && (d < 0.4 || Math.abs(wrap(Math.atan2(dx, dz) - h)) < 1.2) ? d : -1; };
    for (const a of actors) { if (!a.active || !a.alive || a.w.down || a.kind === 'crew') continue; const d = near(a.x, a.z); if (d >= 0) { best = d; actor = a; wi = -1; } }
    const walkers = life?.walkers; if (walkers) for (let i = 0; i < walkers.length; i++) { if (!walkerUp(walkers[i])) continue; const d = near(walkers[i].x, walkers[i].z); if (d >= 0) { best = d; wi = i; actor = null; } }
    if (!actor && wi < 0) return;
    const x = actor ? actor.x : walkers[wi].x, z = actor ? actor.z : walkers[wi].z, d = Math.hypot(x - ctx.x, z - ctx.z) || 1;
    const dx = (x - ctx.x) / d, dz = (z - ctx.z) / d, heavy = combo === 2;
    E.set(x - dx * 0.2, groundY(x, z) + 1.35, z - dz * 0.2);
    marker(actor ? damageActor(actor, swingDamage, dx, dz, heavy) : damageWalker(wi, swingDamage, dx, dz, heavy), E);
  }

  function select(kind) {
    if (!WEAPONS[kind] || !state.owned.includes(kind)) return false;
    state.weapon = kind; reloadT = 0; bloom = 0; queued = false; swingT = -1;
    state.mag = mags[kind] ?? 0;
    const shape = WEAPONS[kind].look || kind; player?.hold?.(kind === 'fists' || shape === 'none' ? 'none' : player.holds?.includes(shape) || !WEAPONS[kind].look ? shape : 'smg');
    return true;
  }
  function reload() {
    const w = WEAPONS[state.weapon];
    if (w.melee || reloadT > 0 || mags[state.weapon] >= w.mag || state.ammo[state.weapon] <= 0 || state.dead) return false;
    reloadT = w.reload; audio?.reload?.();
    return true;
  }
  function trigger(down) { if (touch && WEAPONS[state.weapon].scope) { if (!down && held) queued = true; held = !!down; return; }      // on a phone you hold to look through the scope and let go to fire
    if (down && !held) queued = true; held = !!down; }
  // for shops and pickups: own the weapon and add rounds
  function give(kind, rounds = 0) {
    if (!WEAPONS[kind]) return;
    if (!state.owned.includes(kind)) state.owned.push(kind);
    if (!WEAPONS[kind].melee) {
      state.ammo[kind] += rounds;
      const n = Math.min(WEAPONS[kind].mag - mags[kind], state.ammo[kind]); mags[kind] += n; state.ammo[kind] -= n;
      if (state.weapon === kind) state.mag = mags[kind];
    }
  }

  function hurt(amount, fromX = ctx.x, fromZ = ctx.z) {
    if (state.dead || !(amount > 0)) return;
    const soaked = Math.min(state.armour, amount);
    state.armour -= soaked; state.hp = Math.max(0, state.hp - (amount - soaked)); calmT = 0;
    const dx = ctx.x - fromX, dz = ctx.z - fromZ, d = Math.hypot(dx, dz) || 1;
    if (state.hp <= 0) {
      state.dead = true; held = queued = false; reloadT = 0; swingT = -1;
      if (ctx.mode !== 'car') { player?.ragdoll?.(dx / d * 3, 2, dz / d * 3); player?.die?.(); }
      api.onDeath();
    } else if (ctx.mode !== 'car') player?.flinch?.(dx / d, dz / d);
    api.onHurt(amount, fromX, fromZ);
  }
  function heal(n) { if (!state.dead && n > 0) state.hp = Math.min(100, state.hp + n); }
  function revive() { state.dead = false; state.hp = 100; calmT = 99; placed = false; player?.revive?.(); }

  /** quietly from behind: they are out before anyone hears. target: { a: an armed person } or { i: a walker } */
  function takeDown({ a = null, i = -1 }, dx, dz) {
    if (a) {
      if (!a.active) return false; a.own = a.held = false; if (!a.alive) return false; a.hp = 0; a.alive = false; a.deadT = T.bodyTime * 2; a.w.aim?.(false, 0); a.w.ragdoll?.(dx * 0.7, 0.1, dz * 0.7); a.w.die?.();
      if (a.kind === 'enemy') dropCash(a.x + dz * 0.8, a.z - dx * 0.8, a.cash); if (a.kind !== 'enemy') api.onCrime('assault', a.x, a.z); return true;
    }
    const k = life?.walkers?.[i]; if (!k || k.dead) return false; k.hp = 0; if (life.knock) life.knock(i, dx * 0.3, dz * 0.3); else k.w.ragdoll?.(dx, 0.1, dz); k.w.die?.(); k.dead = true;
    dropCash(k.x + dz * 0.8, k.z - dx * 0.8, k.cash ?? 20); k.cash = 0; api.onCrime('assault', k.x, k.z); return true;
  }
  /** a blow from a passer-by goes through the same block and dodge as any other */
  function struck(amount, x, z) { const k = api.parry(null, x, z); if (k > 0) hurt(amount * k, x, z); }

  // life.onHit: the player's car struck pedestrian i
  function runOver(i, speed) {
    const k = life?.walkers?.[i]; if (!k || k.hp <= 0) return;
    const push = 1 + Math.abs(speed) / 6, h = ctx.car?.state?.h ?? ctx.car?.h ?? ctx.yaw;
    damageWalker(i, Math.abs(speed) * 3, Math.sin(h) * push, Math.cos(h) * push, true);
  }

  function spawnEnemy({ x, z, outfit = 'gang', weapon = 'pistol', hp = 60 }) {
    const a = spawnActor({ kind: 'enemy', outfit, x, z, hp, weapon });
    if (!a) return null;
    const gen = a.gen;
    const handle = {
      actor: a, gen,
      get alive() { return a.gen === gen && a.active && a.alive; },
      get x() { return a.x; }, get z() { return a.z; },
      remove() { if (a.gen === gen) release(a); const i = enemies.indexOf(handle); if (i >= 0) enemies.splice(i, 1); },
    };
    enemies.push(handle);
    return handle;
  }

  function enemyMind(a, dt) {
    const dx = ctx.x - a.x, dz = ctx.z - a.z, d = Math.hypot(dx, dz);
    if (d > 70 || state.dead || a.held) { a.w.aim?.(false, 0); return; }
    const gun = !WEAPONS[a.weapon]?.melee;
    a.look = (a.look ?? 0) - dt;
    if (a.look <= 0) { a.look = 0.3 + random() * 0.1; a.clear = sight(a.x, a.z, ctx.x, ctx.z); }
    // crouched, out of their view or far enough off, you go unnoticed until they turn, get hurt or hear a shot
    if (!a.saw) { if (api.stealth && !(a.clear && d < 16 && (d < 1.1 || Math.cos(Math.atan2(dx, dz) - a.h) > 0.3))) { a.w.aim?.(false, 0); return; } a.saw = true; }
    if (a.hp < a.maxHp * 0.3) { a.w.aim?.(false, 0); moveActor(a, a.x - dx, a.z - dz, 4.2, dt); return; }   // badly hurt: run
    const far = gun ? 15 : 1.3, near = gun ? 6 : 0;
    if (d > far || !a.clear) moveActor(a, ctx.x, ctx.z, d > 8 ? 3.6 : 1.8, dt);
    else if (d < near) moveActor(a, a.x - dx, a.z - dz, 1.4, dt);
    fireAt(a, dt, a.clear);
  }

  /* ------------------------------------------------------------ update */
  function update(dt, c) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1); time += dt;
    if (c) {
      ctx.mode = c.mode; ctx.alt = c.alt || 0; ctx.yaw = c.yaw || 0; ctx.pitch = c.pitch || 0; ctx.car = c.car || null; ctx.inside = !!c.inside;
      if (Number.isFinite(c.x) && Number.isFinite(c.z)) { ctx.x = c.x; ctx.z = c.z; }
    }
    if (placed) pspeed += (Math.min(60, Math.hypot(ctx.x - px, ctx.z - pz) / dt) - pspeed) * Math.min(1, dt * 8);
    px = ctx.x; pz = ctx.z; placed = true;
    calmT += dt; hitT -= dt; shotCrimeT -= dt; scareT -= dt; cool -= dt; comboT -= dt;
    bloom *= Math.exp(-dt * 5);
    if (!state.dead && calmT > T.regenWait && state.hp < T.regenTo) state.hp = Math.min(T.regenTo, state.hp + T.regenRate * dt);

    const w = WEAPONS[state.weapon] || WEAPONS.fists;
    const able = !state.dead && (ctx.mode === 'foot' ? !player?.state?.down : ctx.mode === 'car' && (state.weapon === 'smg' || state.weapon === 'pistol'));      // one-handed guns also work from a car window
    lockT -= dt;
    if (!touch || !able || api.scoped || w.scope) api.target = null;
    else if (lockT <= 0) { lockT = 0.15; findTarget(); }

    if (reloadT > 0) {
      reloadT -= dt;
      if (reloadT <= 0 && !w.melee) { const k = state.weapon, n = Math.min(w.mag - mags[k], state.ammo[k]); mags[k] += n; state.ammo[k] -= n; }
    }
    if (swingT >= 0) { swingT -= dt; if (swingT < 0) land(); }
    if (able && api.wait && !w.melee) { if (!held) queued = queued && api.wait !== 'no'; }      // in cover the arm has to come up first
    else if (able && cool <= 0 && (queued || (held && !w.scope && (w.auto || w.melee)))) {
      const low = !w.melee && upT < 0.03 && reloadT <= 0 && !api.blind && !!player?.muzzle;      // the gun is still down: two frames to bring it up, then the shot, so it never leaves from the hip
      if (low) aimT = Math.max(aimT, T.runAim);
      else if (w.melee) swing(w);
      else if (reloadT <= 0) {
        if (mags[state.weapon] > 0) shoot(w);
        else if (!reload()) { audio?.click?.(); cool = 0.3; say('Out of ammo.'); }
      }
      queued = low;
    } else if (!able) queued = false;
    if (!w.melee && reloadT <= 0 && mags[state.weapon] === 0 && state.ammo[state.weapon] > 0 && cool <= 0 && able) reload();
    state.mag = mags[state.weapon] ?? 0;

    flyBombs(dt);
    aimT -= dt;
    const run = !!player?.state?.run; if (run && !held) aimT = Math.min(aimT, T.runAim);
    // somebody in the sights raises the gun only while you are not running: a target near you must never hold you at a walk
    const up = !w.melee && able && !api.blind && !api.wait && (held || aimT > 0 || (!!api.target && !run)); upT = up ? upT + dt : 0;
    if (!w.melee) player?.aim?.(up, ctx.pitch, api.target ? Math.atan2(api.target.x - ctx.x, api.target.z - ctx.z) : null);
    else player?.aim?.(false, 0);

    for (let i = enemies.length - 1; i >= 0; i--) { const e = enemies[i]; if (e.actor.gen !== e.gen || !e.actor.active) enemies.splice(i, 1); else if (e.actor.alive && !ctx.inside) enemyMind(e.actor, dt); }
    for (const a of actors) {
      if (!a.active || a.own) continue;      // 'own': someone else poses this one (in a seat, at home)
      a.w.object3D.visible = !ctx.inside; if (ctx.inside) continue;
      if (!a.alive) { a.deadT -= dt; if (a.deadT <= 0) { release(a); continue; } }
      const cs = ctx.car?.state;      // a moving car knocks armed people down as well
      if (cs && a.alive && a.kind !== 'crew' && !a.w.down && Math.abs(cs.speed) > 2.5) {
        const ex = a.x - cs.x, ez = a.z - cs.z, sn = Math.sin(cs.h), cn = Math.cos(cs.h), v = Math.abs(cs.speed), way = Math.sign(cs.speed) * (1 + v / 6);
        if (Math.abs(ex * sn + ez * cn) < 2.5 && Math.abs(ex * cn - ez * sn) < 1.2) damageActor(a, v * 4, sn * way, cn * way, true);
      }
      if (a.w.down || !a.alive) { a.x = a.w.object3D.position.x; a.z = a.w.object3D.position.z; a.w.update(dt, 0); }
      else {
        a.y = a.fly ?? groundY(a.x, a.z); a.w.setPose(a.x, a.z, a.h); a.w.object3D.position.y = a.y;
        if ((a.x - ctx.x) ** 2 + (a.z - ctx.z) ** 2 < 8100) a.w.update(dt, a.speed, (a.x - ctx.x) ** 2 + (a.z - ctx.z) ** 2 > 625);
      }
      a.speed = 0;
    }

    if (holes.live) for (let i = 0; i < POOL.hole; i++) { const it = holes.items[i]; if (!it.on) continue; if ((it.t -= dt) <= 0) holes.drop(i); else if (it.t < 1) holes.put(i, it.x, it.y, it.z, it.q, it.t, it.t, 1); }
    for (let i = 0; i < POOL.tracer; i++) { const it = tracers.items[i]; if (it.on && (it.t -= dt) <= 0) tracers.drop(i); }
    for (let i = 0; i < POOL.flash; i++) { const it = flashes.items[i]; if (it.on && (it.t -= dt) <= 0) flashes.drop(i); }
    for (let i = 0; i < POOL.chip; i++) {
      const it = chips.items[i]; if (!it.on) continue;
      if ((it.t -= dt) <= 0) { chips.drop(i); continue; }
      it.vy -= 12 * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
      chips.put(i, it.x, it.y, it.z, q.setFromAxisAngle(up, it.t * 20), 1, 1, 1);
    }
    for (let i = 0; i < POOL.cash; i++) {
      const it = cash.items[i]; if (!it.on) continue;
      if ((it.t -= dt) <= 0) { cash.drop(i); continue; }
      if (ctx.mode === 'foot' && !state.dead && (it.x - ctx.x) ** 2 + (it.z - ctx.z) ** 2 < 1.2) { cash.drop(i); audio?.cash?.(); api.onCash(it.value); continue; }
      cash.put(i, it.x, it.y + Math.sin(time * 3 + i) * 0.04, it.z, q.setFromAxisAngle(up, time * 2 + i), 1, 1, 1);
    }
  }

  const serialize = () => ({ hp: state.hp, armour: state.armour, weapon: state.weapon, owned: [...state.owned], ammo: { ...state.ammo }, mags: { ...mags } });
  function restore(o) {
    if (!o) return;
    const n = (x, d, max = 9999) => (Number.isFinite(x) ? clamp(x, 0, max) : d);
    state.hp = n(o.hp, 100, 100) || 100; state.armour = n(o.armour, 0, 100); state.dead = false;
    state.owned = ['fists', ...(o.owned || []).filter((k) => WEAPONS[k] && k !== 'fists')];
    for (const k of LOADED) { state.ammo[k] = n(o.ammo?.[k], 0); mags[k] = n(o.mags?.[k], 0, WEAPONS[k].mag); }
    select(state.owned.includes(o.weapon) ? o.weapon : 'fists');
  }

  const api = {
    nav: null, state, enemies, actors, sizes: SIZES, target: null, extraCars: [], effects: { tracers, flashes, chips, holes, cash },
    select, trigger, reload, give, hurt, heal, takeDown, struck, alert, wallAt,
    // moves.js and arsenal.js fill these: hit chance through cover, share of a blow that gets past a block, crouched and quiet, firing round a corner, arm not up yet, eye at the scope
    mags, longGun: () => !!WEAPONS[state.weapon]?.look && !WEAPONS[state.weapon].thrown || state.weapon === 'smg', guard: () => 1, parry: () => 1, stealth: false, blind: false, wait: false, scoped: false, launch: null, get wants() { return held || queued; }, unqueue() { queued = false; }, revive, runOver, spawnEnemy, update, serialize, restore,
    // shared with police.js
    toss, round, spawnActor, release, moveActor, face, fireAt, duel, WEAPONS,
    trace: (p, q) => { tracer(p, q); flash(p); }, others: null, aimFor: () => null, onDown: () => {}, onSoldier: () => {}, sight, cast,
    onCrime: () => {}, onCash: () => {}, onHitMarker: () => {}, onBoom: () => {}, onCarHit: () => {}, cast, get reloading() { return reloadT > 0; }, hurtWalker: (i, n, dx, dz, heavy = true) => damageWalker(i, n, dx, dz, heavy), hurtActor: (a, n, dx, dz, heavy = true) => damageActor(a, n, dx, dz, heavy), onHurt: () => {}, onDeath: () => {}, onRecoil: () => {},
  };
  return api;
}
