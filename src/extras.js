// EXTRAS - things to find and do in the street: pickups lying around, and street races against other drivers.
import * as THREE from 'three';
import { beacon } from './jobs.js';

/* ---------- pickups: walk over them */
const KINDS = { health: ['First aid', '#e9e4da', '#c2281c'], armour: ['Body armour', '#2f3b46', '#7fa6c4'], pistol: ['24 pistol rounds', '#3c4030', '#c98a1e'], smg: ['SMG', '#24272b', '#c98a1e'], shotgun: ['Shotgun', '#3a2a1c', '#c98a1e'], rifle: ['Rifle', '#2b3028', '#c98a1e'], grenade: ['3 grenades', '#3d4a2e', '#d6b23a'], bat: ['Bat', '#6b4a2c', '#d8c7a4'], molotov: ['3 molotovs', '#4a2a18', '#e8b13a'], sniper: ['Sniper rifle', '#33352a', '#c98a1e'], launcher: ['Launcher', '#3a4030', '#d6b23a'] };
export function createPickups({ scene, city, jobs, combat, audio, say, tasks }) {
  const L = [], order = ['health', 'pistol', 'armour', 'smg', 'health', 'grenade', 'shotgun', 'pistol', 'health', 'rifle', 'armour', 'bat'], stops = jobs.stops, home = city.house || city.spawn.player;
  const face = (kind) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), [, base, ink] = KINDS[kind]; g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.strokeRect(3, 3, 122, 122); g.fillStyle = ink; if (kind === 'health') { g.fillRect(52, 26, 24, 76); g.fillRect(26, 52, 76, 24); } else { g.fillRect(14, 48, 100, 6); g.fillRect(14, 78, 100, 4); g.font = '700 22px system-ui'; g.textAlign = 'center'; g.fillText(kind.toUpperCase(), 64, 74); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const ring = new THREE.RingGeometry(.42, .52, 40).rotateX(-Math.PI / 2), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, .6), transparent: true, opacity: .75, depthWrite: false });
  const box = new THREE.BoxGeometry(.42, .2, .28), mats = {}, used = [];
  function put(kind, x, z) { const q = city.resolveCircle(x, z, .5); if (q.hit && Math.hypot(q.x - x, q.z - z) > 3) return; const g = new THREE.Group(), m = new THREE.Mesh(box, mats[kind] ||= new THREE.MeshStandardMaterial({ map: face(kind), roughness: .7 })); m.position.y = .11; m.castShadow = true; const r = new THREE.Mesh(ring, glow); r.position.y = .03; g.add(m, r); g.position.set(q.x, city.heightAt(q.x, q.z) + .02, q.z); g.rotation.y = (x * 7) % 6; scene.add(g); L.push({ kind, g, x: q.x, z: q.z, off: 0 }); }
  put('shotgun', home.x + 5, home.z + 1.5);
  // spread out: each next one goes to the free corner furthest from the ones already placed
  for (const kind of order) { let best = null, bd = -1; for (const p of stops) { let d = Math.hypot(p.x - home.x, p.z - home.z) * .8; for (const u of used) d = Math.min(d, Math.hypot(p.x - u.x, p.z - u.z)); if (d > bd) { bd = d; best = p; } } if (!best) break; used.push(best); put(kind, best.x + 5.5, best.z + 3); }
  function take(k) { const s = combat.state; if (k === 'health') { if (s.hp >= 100) return false; combat.heal(100); } else if (k === 'armour') { if (s.armour >= 100) return false; s.armour = 100; } else combat.give(k, { pistol: 24, smg: 60, shotgun: 16, rifle: 60, grenade: 3, bat: 0, molotov: 3, sniper: 15, launcher: 3 }[k]); return true; }
  return { list: L, put, update(dt, x, z, foot) { for (const p of L) { const d2 = (p.x - x) ** 2 + (p.z - z) ** 2; if (p.off > 0) { p.off -= dt; continue; } p.g.visible = d2 < 8100; if (foot && d2 < 1.1 && take(p.kind)) { p.off = 120; p.g.visible = false; audio.cash(); say(`Picked up: ${KINDS[p.kind][0]}.`, 'good'); tasks.add('finds'); } } } };
}

/* ---------- street races */
const RACES = [['Seafront sprint', 900, [[188, 150], [-78, 150], [-78, 68], [98, 68], [98, 150], [270, 150]]], ['Meridian loop', 1600, [[14, -92], [14, -258], [188, -258], [188, -92], [98, -8], [14, -8]]], ['Port Calder circuit', 2800, [[-246, 68], [-246, -170], [-78, -258], [98, -258], [270, -170], [270, 68], [98, 150], [-164, 150]]]];
export function createRaces({ scene, city, life, jobs, missions, say, audio, tasks }) {
  const on = (p) => city.nodes.reduce((a, b) => (Math.hypot(b.x - p[0], b.z - p[1]) < Math.hypot(a.x - p[0], a.z - p[1]) ? b : a));
  const list = RACES.map(([name, pay, pts]) => { const gates = pts.map(on), a = gates[0], s = jobs.stops.reduce((p, q) => (Math.hypot(q.x - a.x, q.z - a.z) < Math.hypot(p.x - a.x, p.z - a.z) ? q : p)); return { name, pay, gates, x: s.x, z: s.z }; });
  const flag = (r) => { const b = beacon('#f3ece0'); b.position.set(r.x, 0, r.z); scene.add(b); return b; }, flags = list.map(flag), gate = beacon('#ffd24a'); gate.scale.setScalar(2.2); gate.visible = false; scene.add(gate);
  let race = null, wait = 0, hold = 0;
  const end = () => { for (const r of race.rivals) r.car.remove(); race = null; gate.visible = false; hold = 6; };
  function begin(r, car) { race = { r, at: 0, count: 3.99, time: 0, rivals: [], place: 1, said: 4 }; const h = car.h, sn = Math.sin(h), cs = Math.cos(h); for (let i = 0; i < 2; i++) { const c = life.spawnCar({ type: i ? 'muscle' : 'coupe', x: car.x - sn * i * 6.5 + cs * 3.1, z: car.z - cs * i * 6.5 - sn * 3.1, h });      // beside you, not behind
 if (c) race.rivals.push({ car: c.bold(), at: 0, v: 19 + i * 2 + r.pay / 1400 }); } say(`${r.name}. First of ${race.rivals.length + 1} wins $${r.pay}.`); }
  return {
    list, add(r) { list.push(r); flags.push(flag(r)); }, get active() { return race; },
    get objective() { if (!race) return null; const g = race.r.gates[race.at]; return { text: race.count > 0 ? `Starting in ${Math.ceil(race.count)}` : `Gate ${race.at + 1} of ${race.r.gates.length}, place ${race.place}`, x: g.x, z: g.z }; },
    stop() { if (race) end(); },
    update(dt, x, z, speed, inCar, car) {
      const busy = missions.active || jobs.job; hold -= dt; flags.forEach((f) => { f.visible = !race && !busy; });
      if (!race) { const r = hold > 0 || busy || !inCar ? null : list.find((q) => Math.hypot(q.x - x, q.z - z) < 5); if (r && Math.abs(speed) < 2) { wait += dt; if (wait > .8) { wait = 0; begin(r, car); } } else wait = 0; return false; }
      const R = race, G = R.r.gates; if (!inCar || missions.active) { say('You left the race.', 'bad'); end(); return false; }
      if (R.count > 0) { R.count -= dt; const n = Math.ceil(R.count); if (n < R.said) { R.said = n; audio.click(); if (n <= 0) { audio.horn(true); setTimeout(() => audio.horn(false), 350); say('Go!', 'good'); } } if (R.count > 0) return true; }      // held on the line
      R.time += dt; const g = G[R.at]; gate.visible = true; gate.position.set(g.x, 0, g.z);
      if (Math.hypot(g.x - x, g.z - z) < 13) { R.at++; audio.click(); if (R.at >= G.length) { const won = R.place === 1, pay = won ? R.r.pay : R.place === 2 ? Math.round(R.r.pay * .25) : 0; if (pay) jobs.earn(pay); won ? audio.win() : audio.fail(); say(won ? `You won. $${pay}` : `Finished ${R.place === 2 ? 'second' : 'third'}.${pay ? ` $${pay}` : ''}`, won ? 'good' : 'bad'); if (won) tasks.add('races'); jobs.store(); end(); return false; } }
      const left = (at, px, pz) => (at >= G.length ? -1e6 : (G.length - at) * 1000 + Math.hypot(G[at].x - px, G[at].z - pz)); let place = 1; const mine = left(R.at, x, z);
      for (const q of R.rivals) { if (!q.car.alive) continue; if (q.at < G.length) { const t = G[q.at]; if (Math.hypot(q.car.x - t.x, q.car.z - t.z) < 12) q.at++; const n = G[Math.min(q.at, G.length - 1)], gap = left(q.at, q.car.x, q.car.z) - mine; q.car.drive(n.x, n.z, q.v * (gap > 90 ? 1.25 : gap < -140 ? .82 : 1), G.slice(q.at + 1, q.at + 4)); } if (left(q.at, q.car.x, q.car.z) < mine) place++; }
      R.place = place; return false;
    },
  };
}
