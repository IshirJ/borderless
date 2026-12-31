// THE GARRISON - guards at the military end of the airfield, and the squad that comes when the police have had enough.
// Calm: they patrol and stand their posts. Step inside and one tells you to leave; stay and they shoot. Take a jet and the alarm goes.
import * as THREE from 'three';

const ZONE = { x0: -250, x1: -108, z0: 500, z1: 580 }, GATE = { x: -106.6, z: 504 }, HUT = { x: -110.4, z: 497.2, w: 2.4, d: 2.2 };
const T = { wake: 170, sleep: 215, warn: 8, quiet: 9, far: 95, hp: 90, sight: 60, squadAfter: 12, squad: 4, refill: 5, nearShot: 22 };
// where each guard belongs: one place is a post, several are a round
const POSTS = [
  { weapon: 'rifle', at: [[-105.2, 501.6, 1.5]] }, { weapon: 'rifle', at: [[-105.4, 507.2, 1.8]] },
  { weapon: 'rifle', at: [[-138, 512], [-166, 510], [-198, 512], [-198, 538], [-168, 540], [-140, 538]] },
  { weapon: 'rifle', at: [[-200, 522], [-228, 520], [-238, 545], [-222, 560], [-210, 540]] },
  { weapon: 'smg', at: [[-151, 547.2, 3.14]] }, { weapon: 'rifle', at: [[-120, 526], [-121, 556], [-130, 545]] },
];
const DOORS = [[-152, 547], [-188, 547], [-148, 547], [-184, 547]];
const LINES = {
  gate: ['Airfield is that way. Not this way.', 'Nothing to see here. Keep walking.', 'Lost? Turn around, please.'],
  warn: ['Stop there. This is a military area.', 'You. Out. Now.'], last: ['Last warning. Turn around.'],
  hot: ['Shots! Shots!', 'Contact, on the apron!', 'Drop him!'], jet: ['He is in the jet!'], calm: ['Clear. Back to your posts.'], squad: ['Move up! Two by two!'],
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createArmy(g, { random = Math.random } = {}) {
  const { scene, city, life, combat, police, audio, craft } = g, say = (...a) => g.say?.(...a), pick = (L) => L[Math.floor(random() * L.length)];
  const men = [], squad = [], last = { x: GATE.x, z: GATE.z }, me = { x: 0, z: 0, mode: 'foot', alt: 0 };
  let state = 'calm', warnT = 0, told = 0, quiet = 0, awake = false, refillT = 0, gateT = 0, alarmT = 0, level3 = 0, truck = null, truckT = 0, squadT = 0, wasJet = null;
  const inZone = (x, z) => x > ZONE.x0 && x < ZONE.x1 && z > ZONE.z0 && z < ZONE.z1;
  const zoneDist = (x, z) => Math.hypot(Math.max(ZONE.x0 - x, 0, x - ZONE.x1), Math.max(ZONE.z0 - z, 0, z - ZONE.z1));
  const far = (a) => Math.hypot(a.x - me.x, a.z - me.z);

  buildGate();
  /* ---------- the gate: hut, raised boom, sign, lamp. The painted parts are one small mesh */
  function buildGate() {
    const P = [], N = [], C = [], c = new THREE.Color(), y = city.heightAt(HUT.x, HUT.z), group = new THREE.Group(); group.name = 'garrison';
    const add = (geo, colour) => { const q = geo.index ? geo.toNonIndexed() : geo; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); c.set(colour); for (let i = q.attributes.position.count; i > 0; i--) C.push(c.r, c.g, c.b); };
    const box = (x, h, z, w, t, d, colour) => add(new THREE.BoxGeometry(w, t, d).translate(x, y + h + t / 2, z), colour);
    const { x, z, w, d } = HUT, wall = '#59614a';
    box(x, 0, z, w + 0.3, 0.14, d + 0.3, '#8b8878'); box(x, 0.14, z - d / 2 + 0.05, w, 2.35, 0.1, wall); box(x - w / 2 + 0.05, 0.14, z, 0.1, 2.35, d, wall);
    box(x + w / 2 - 0.05, 0.14, z, 0.1, 1, d, wall); box(x + w / 2 - 0.05, 2.15, z, 0.1, 0.34, d, wall); box(x, 0.14, z + d / 2 - 0.05, w, 1, 0.1, wall); box(x, 2.15, z + d / 2 - 0.05, w, 0.34, 0.1, wall);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1]]) box(x + a * (w / 2 - 0.06), 0.14, z + b * (d / 2 - 0.06), 0.14, 2.35, 0.14, '#454c39');
    box(x, 2.49, z, w + 0.7, 0.12, d + 0.7, '#3c4233'); box(x, 2.61, z, w + 0.4, 0.06, d + 0.4, '#4b523e'); box(x + 0.1, 0.9, z - 0.5, 1.7, 0.05, 0.6, '#6e5a3e'); box(x + 0.4, 0.95, z - 0.55, 0.3, 0.22, 0.24, '#23261f');
    // boom, up and out of the way, and the post it rests on
    box(GATE.x, 0, 500, 0.34, 1.05, 0.34, '#d8d3c2'); box(GATE.x, 1.05, 500, 0.26, 0.1, 0.26, '#a8321c'); box(GATE.x, 0, 508.2, 0.16, 0.95, 0.16, '#d8d3c2');
    for (let i = 0; i < 8; i++) { const s = 0.3 + i * 0.85, t = 1.18; add(new THREE.BoxGeometry(0.1, 0.12, 0.85).translate(0, 0, 0.425).rotateX(-t).translate(GATE.x + 0.24, y + 0.95 + Math.sin(t) * s, 500 + Math.cos(t) * s), i % 2 ? '#e9e3d2' : '#b5371d'); }
    // concrete blocks that slow a car down
    for (const [a, b] of [[-103.6, 498.6], [-103.4, 509.8], [-112.5, 499.4]]) { const s = new THREE.CylinderGeometry(0.28, 0.46, 0.85, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 2.6).toNonIndexed(); s.computeVertexNormals(); add(s.translate(a, y + 0.425, b), '#a29c8b'); }
    box(-107.4, 0, 510.6, 0.12, 5.2, 0.12, '#4d5350'); box(-107, 5.1, 510.6, 0.9, 0.1, 0.16, '#4d5350'); box(-106.7, 5.02, 510.6, 0.4, 0.08, 0.2, '#fff0cf');
    box(-106.24, 0, 511.8, 0.05, 2.12, 1.96, '#4d5350');
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); m.castShadow = m.receiveShadow = true; group.add(m);
    group.add(new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 1, d - 0.1).translate(x, y + 1.65, z), new THREE.MeshStandardMaterial({ color: '#20302e', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.42 })));
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 300; const q = cv.getContext('2d'); q.fillStyle = '#e6dfcc'; q.fillRect(0, 0, 512, 300); q.fillStyle = '#a5301a'; q.fillRect(0, 0, 512, 78); q.textAlign = 'center';
    for (const [text, font, at, col] of [['RESTRICTED', 50, 57, '#f2ead8'], ['FORT CALDER', 40, 142, '#23261f'], ['No entry without a pass', 29, 196, '#23261f'], ['Guards are armed', 29, 244, '#23261f']]) { q.fillStyle = col; q.font = `700 ${font}px ui-monospace,Menlo,monospace`; q.fillText(text, 256, at); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.11), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); board.position.set(-106.2, y + 1.5, 511.8); board.rotation.y = Math.PI / 2; group.add(board);
    group.updateMatrixWorld(true); scene.add(group);
    // solid for feet, bullets and cars
    const B = [[x - w / 2, z - d / 2, x + w / 2, z + d / 2], [-103.95, 497.6, -103.25, 499.6], [-103.75, 508.8, -103.05, 510.8], [-112.85, 498.4, -112.15, 500.4], [GATE.x - 0.2, 499.8, GATE.x + 0.2, 500.2], [-107.5, 510.5, -107.3, 510.7], [-106.4, 510.8, -106.1, 512.8]];
    const hit = { x: 0, z: 0, hit: true, nx: 0, nz: 0 };
    for (const o of new Set([city, life?.solid].filter(Boolean))) {
      const f = o.resolveCircle;
      o.resolveCircle = (px, pz, r) => {
        const R = f(px, pz, r); if (px < -114 || px > -102 || pz < 495 || pz > 514) return R;
        for (const b of B) {
          const qx = Math.max(b[0], Math.min(b[2], R.x)), qz = Math.max(b[1], Math.min(b[3], R.z)), dx = R.x - qx, dz = R.z - qz, k = Math.hypot(dx, dz); if (k >= r) continue;
          if (k > 1e-4) { hit.nx = dx / k; hit.nz = dz / k; hit.x = qx + hit.nx * r; hit.z = qz + hit.nz * r; return hit; }
          const L = R.x - b[0], Q = b[2] - R.x, F = R.z - b[1], K = b[3] - R.z, s = Math.min(L, Q, F, K); hit.x = R.x; hit.z = R.z; hit.nx = s === L ? -1 : s === Q ? 1 : 0; hit.nz = hit.nx ? 0 : s === F ? -1 : 1;
          if (hit.nx) hit.x = hit.nx < 0 ? b[0] - r : b[2] + r; else hit.z = hit.nz < 0 ? b[1] - r : b[3] + r; return hit;
        }
        return R;
      };
    }
  }

  /* ---------- people */
  function enlist(L, x, z, weapon, post) { const a = combat.spawnActor({ kind: 'army', outfit: 'army', x, z, hp: T.hp, weapon }); if (!a) return null; const m = { a, gen: a.gen, post, step: 0, waitT: random() * 3, sees: false, lookT: random() * 0.3, h: a.h, roam: 0, gx: x, gz: z, side: 1, shift: false, close: false, gone: 0 }; L.push(m); return m; }
  function clean(L) { for (let i = L.length - 1; i >= 0; i--) if (!L[i].a.active || L[i].a.gen !== L[i].gen) L.splice(i, 1); }
  function dismissAll(L) { clean(L); for (const m of L) combat.release(m.a); L.length = 0; }
  const fit = (m) => m.a.alive && !m.a.w.down;
  const shout = (m, text) => { if (m && far(m.a) < 45) g.bubble?.({ a: m.a, state: '' }, text); };
  const nearest = (L) => { let b = null, bd = 1e9; for (const m of L) if (fit(m) && far(m.a) < bd) { bd = far(m.a); b = m; } return b; };

  function goHot(why) {
    quiet = 0; if (state === 'hot') return; state = 'hot'; refillT = 3; alarmT = 12; last.x = me.x; last.z = me.z; for (const m of men) m.a.calm = false; audio?.alarm?.();
    shout(nearest(men), pick(LINES[why === 'jet' ? 'jet' : 'hot'])); say(why === 'jet' ? 'The alarm is up. They want that jet back.' : 'The guards are shooting. Get off the base.', 'bad');
  }
  combat.onSoldier = (a) => { if (men.some((m) => m.a === a)) goHot('hit'); };

  // walk the round, stand the post
  function patrol(m, dt) {
    const a = m.a, W = m.post.at, p = W[m.step % W.length]; a.w.aim?.(false, 0); a.aim = 0;
    if (Math.hypot(p[0] - a.x, p[1] - a.z) > 0.6) { combat.moveActor(a, p[0], p[1], W.length > 1 ? 1.35 : 1.7, dt); m.h = a.h; return; }
    m.waitT -= dt; if (W.length > 1 && m.waitT <= 0) { m.waitT = 1.5 + random() * 5; m.step++; }
    const h = me.mode !== 'craft' && far(a) < 9 ? Math.atan2(me.x - a.x, me.z - a.z) : p[2] ?? m.h; a.h += wrap(h - a.h) * Math.min(1, dt * 4);
  }
  function fight(m, dt, gx, gz) {
    const a = m.a; m.lookT -= dt; if (m.lookT <= 0) { m.lookT = 0.25 + random() * 0.1; m.sees = far(a) < T.sight && me.alt < 30 && combat.sight(a.x, a.z, me.x, me.z); }
    const mate = combat.aimFor(a); m.roam -= dt;
    if (m.sees || mate) {
      const t = mate || me, k = Math.hypot(t.x - a.x, t.z - a.z) || 1; if (m.roam <= 0) { m.roam = 2 + random() * 2.5; m.side = -m.side; m.shift = random() < 0.55; }
      if (k > 26) combat.moveActor(a, t.x, t.z, 4.4, dt);
      else if (m.shift && k > 7) { const ux = (t.x - a.x) / k, uz = (t.z - a.z) / k; combat.moveActor(a, a.x + uz * m.side * 3 + ux, a.z - ux * m.side * 3 + uz, 2.6, dt); }
      combat.fireAt(a, dt, m.sees); return;
    }
    a.w.aim?.(false, 0); a.aim = 0; if (m.roam <= 0 || Math.hypot(a.x - m.gx, a.z - m.gz) < 1) { m.roam = 3 + random() * 3; m.gx = gx + (random() - 0.5) * 18; m.gz = gz + (random() - 0.5) * 18; }
    combat.moveActor(a, m.gx, m.gz, far(a) > 30 ? 4.6 : 3, dt);
  }

  /* ---------- the base */
  function base(dt) {
    const d = zoneDist(me.x, me.z);
    if (!awake) {
      if (d > T.wake || me.alt > 120) return; awake = true; state = 'calm';
      for (const p of POSTS) { const i = Math.floor(random() * p.at.length), q = p.at[i], m = enlist(men, q[0], q[1], p.weapon, p); if (m) { m.step = i; m.a.calm = true; if (q[2]) m.a.h = m.h = q[2]; } }
    }
    if (d > T.sleep || (me.alt > 160 && state !== 'hot')) { awake = false; dismissAll(men); state = 'calm'; wasJet = null; return; }
    clean(men); const inside = inZone(me.x, me.z) && me.alt < 25, foot = me.mode !== 'craft', jet = craft?.active?.S.army ? craft.active : null, near = nearest(men);
    if (jet && jet !== wasJet && inside) { goHot('jet'); if (police.level < 2) police.set(2); } wasJet = jet;
    if (state === 'calm') {
      gateT -= dt; if (near && gateT <= 0 && !inside && foot && far(near.a) < 9) { gateT = 16; shout(near, pick(LINES.gate)); }
      if (inside && foot && near && far(near.a) < 70) { state = 'warn'; warnT = told = 0; }
    } else if (state === 'warn') {
      warnT += dt;
      if (!told) { told = 1; shout(near, pick(LINES.warn)); say('Military area. Leave now, or they will shoot.', 'bad'); }
      if (told === 1 && warnT > T.warn * 0.6) { told = 2; shout(near, LINES.last[0]); }
      if (!inside || !foot) { state = 'calm'; gateT = 5; if (foot) shout(near, 'Good. Keep going.'); } else if (warnT > T.warn) goHot('stay');
      men.filter(fit).sort((p, q) => far(p.a) - far(q.a)).forEach((m, i) => { m.close = i < 2; });      // the nearest two come over to see you off
    } else {
      const seen = men.some((m) => m.a.alive && m.sees); if (seen) { last.x = me.x; last.z = me.z; }
      quiet = seen && d < T.far ? 0 : quiet + dt * (d > T.far ? 2 : 1); refillT -= dt;
      if (refillT <= 0 && d < 60) { refillT = T.refill; const q = DOORS.filter((p) => Math.hypot(p[0] - me.x, p[1] - me.z) > 18); if (q.length && men.filter((m) => m.a.alive).length < 8) { const p = pick(q); enlist(men, p[0], p[1], random() < 0.3 ? 'smg' : 'rifle', POSTS[2 + Math.floor(random() * 4)]); } }
      if (quiet > T.quiet || combat.state.dead) { state = 'calm'; gateT = 8; shout(near, LINES.calm[0]); if (!combat.state.dead) say('The guards have lost interest.', 'good'); }
    }
    for (const m of men) {
      const a = m.a; a.calm = state !== 'hot'; if (!fit(m)) continue;
      if (state === 'hot') { if (zoneDist(a.x, a.z) > 25 && !m.sees) combat.moveActor(a, m.post.at[0][0], m.post.at[0][1], 3, dt); else fight(m, dt, last.x, last.z); }
      else if (state === 'warn' && m.close) { const k = far(a); if (k > 6 && k < 60) combat.moveActor(a, me.x, me.z, 3.2, dt); else { combat.face(a, me.x, me.z); a.w.aim?.(told > 1, 0); } }
      else patrol(m, dt);
    }
  }

  /* ---------- at the highest wanted level: a truck of soldiers */
  function junction() { let best = null, n = 0; for (const p of city.nodes || []) { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d > 70 && d < 150 && random() * ++n < 1) best = p; } return best; }
  function corner() { for (let i = 0; i < 40; i++) { const a = random() * 6.283, d = 34 + random() * 26, x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d; if (city.isWater(x, z) || city.resolveCircle(x, z, 1).hit || (i < 28 && combat.sight(x, z, me.x, me.z))) continue; return [x, z]; } return null; }
  function unload(x, z, h) {
    for (let i = 0; i < T.squad + (police.level >= 5 ? 2 : 0); i++) { const s = i % 2 ? 1.5 : -1.5, b = -1 - (i >> 1) * 1.3, r = city.resolveCircle(x + Math.cos(h) * s + Math.sin(h) * b, z - Math.sin(h) * s + Math.cos(h) * b, 0.4), m = enlist(squad, r.x, r.z, i === 3 ? 'smg' : 'rifle', null); if (m) m.a.calm = false; }
    shout(squad[0], LINES.squad[0]);
  }
  function endTruck() { if (!truck) return; const i = combat.extraCars.indexOf(truck); if (i >= 0) combat.extraCars.splice(i, 1); truck.remove?.(); truck = null; }
  function hunt(dt) {
    clean(squad); const on = police.level >= 3 && !(awake && zoneDist(me.x, me.z) < 60);
    if (!on) {
      level3 = 0; if (truck && far(truck) > 60) endTruck();
      for (const m of squad) { const a = m.a; a.calm = true; if (!fit(m)) continue; const d = far(a) || 1; a.w.aim?.(false, 0); if (d > 55 || (m.gone += dt) > 25) { combat.release(a); continue; } combat.moveActor(a, a.x + (a.x - me.x) / d * 6, a.z + (a.z - me.z) / d * 6, 2.2, dt); }
      return;
    }
    level3 += dt; squadT -= dt; const full = police.level >= 5; if (level3 < (full ? 4 : T.squadAfter)) return;
    if (!truck && squad.filter((m) => m.a.alive).length < (full || police.backup > 0 ? 3 : 1) && squadT <= 0 && me.alt < 40) {
      squadT = (full ? 13 : 26) * (police.backup > 0 ? .5 : 1); const p = me.mode === 'craft' ? null : junction(); truck = (p && life?.spawnCar?.({ type: 'van', x: p.x, z: p.z, h: Math.atan2(me.x - p.x, me.z - p.z) })) || null;
      if (truck) { const c = life.cars.find((k) => k.spawned === truck); if (c) c.color = '#4a5139'; combat.extraCars.push(truck); truckT = 0; truck.full = true; }
      else { const q = corner(); if (q) unload(q[0], q[1], Math.atan2(me.x - q[0], me.z - q[1])); else squadT = 3; }
      say('The army is coming.', 'bad');
    }
    if (truck) {
      truckT += dt; const d = far(truck);
      if (truck.alive === false) endTruck();
      else if (truck.full) {
        truck.drive(police.lastSeen.x, police.lastSeen.z, 20);
        if ((d < 24 && (me.mode !== 'car' || truck.v < 6)) || (truckT > 14 && d < 60)) { truck.full = false; truck.drive(truck.x, truck.z, 0); unload(truck.x, truck.z, truck.h); } else if (truckT > 24) { endTruck(); squadT = 1; }
      } else if (d > 150) endTruck();
    }
    for (const m of squad) { if (!fit(m)) continue; m.a.calm = false; m.gone = 0; if (far(m.a) > 110) combat.release(m.a); else fight(m, dt, police.lastSeen.x, police.lastSeen.z); }
  }

  function update(dt, ctx) {
    if (!(dt > 0) || ctx.inside) return; dt = Math.min(dt, 0.1); me.x = ctx.x; me.z = ctx.z; me.mode = ctx.mode; me.alt = Math.max(ctx.alt || 0, g.flying?.() ? g.player.state.y : 0);
    if (alarmT > 0) { alarmT -= dt; if (!police.level) audio?.siren?.(alarmT > 0 ? Math.max(0, 0.5 - zoneDist(me.x, me.z) / 300) : 0, 0); }
    base(dt); hunt(dt);
  }
  // a shot on or beside the base is all it takes
  function noise(kind, x, z) { if (awake && (kind === 'shot' || kind === 'explosion') && zoneDist(x, z) < T.nearShot) goHot('shot'); }
  function clear() { endTruck(); dismissAll(squad); level3 = squadT = quiet = 0; if (awake) { state = 'calm'; for (const m of men) m.a.calm = true; } }
  return { update, noise, clear, zone: ZONE, gate: GATE, men, squad, get state() { return state; }, get truck() { return truck; } };
}
