// MY CREW - three people you can call. They walk with you, ride with you, shoot back, take cover, go down and get up again.
// Their bodies come from the same pool as everyone who can fight (combat.js); this file is only what they decide to do.
import * as THREE from 'three';
import { createPedestrian } from './people.js';
import { createDriver } from './driver.js';
import { OUTFITS, cut, sling } from './crewkit.js';
import { createCrewWar } from './crewwar.js';

const T = {
  warp: 45, warpCar: 60, gap: 2.4, reach: 27, attackReach: 45, board: 26, boardTime: 4.5,
  downTime: 28, reviveReach: 1.7, reviveTime: 1.8, away: 60, regenWait: 4, regen: 10, hp: 160, hold: 0.55,
  // specials: seconds between uses, nearest and furthest target, how far friends and passers-by must be from where it lands
  special: { sniper: { rest: 3, near: 17, far: 62 }, launcher: { rest: 15, near: 13, far: 48, clear: 9.5 }, grenade: { rest: 9, near: 9, far: 32, clear: 9.5 }, molotov: { rest: 13, near: 6, far: 20, clear: 4.2 } },
  hop: { far: 26, from: 12, rest: 0.35 }, perch: { from: 4, to: 24, low: 3.2, high: 14 }, save: 9,
  heavy: { expert: 5, rest: 10 }, burst: 5, breath: 0.4, aid: 38, aidTime: 1.4, bar: 6, choose: 0.9,
};
export const MAINS = ['rifle', 'smg', 'shotgun', 'pistol'], SPECIALS = ['sniper', 'launcher', 'grenade', 'molotov'];
export const CREW = [
  { id: 'odile', name: 'Odile Vance', first: 'Odile', role: 'Sharpshooter. Keeps count.', fit: { outfit: 'coat', main: 'smg', special: 'sniper' },
    look: { key: 'odile', body: 'ped4', top: '#b9b2a0', jacket: '#48533f', legs: '#2c3138', boots: '#3a2a1e', size: [1, 1] },
    lines: { call: ['On my way. Two minutes, or less.', 'Already had my boots on.'], here: ['Where to?', 'I counted four exits. You?'], hold: ['I will be right here.'], follow: ['Behind you.'], attack: ['Picking one.', 'On it.'], special: ['Hold still.'], roof: ['Going up. Better view.'], save: ['Stay with me. I am coming.'], saved: ['Up. You owe me a coffee.'], fight: ['Left side!', 'I see them.', 'That one is mine.'], down: ['I am hit. Give me a hand.'], up: ['Fine. I am fine. Go.'], car: ['Drive like it is yours.'], full: ['No seat? We bring our own.'], home: ['Kettle is on.', 'You left the light on again.'], bye: ['Call me.'], back: ['Doctor says I am boring. Good to go.'], none: ['Nobody to shoot. Shame.'] } },
  { id: 'bram', name: 'Bram Okafor', first: 'Bram', role: 'Heavy. Goes first.', fit: { outfit: 'plate', main: 'shotgun', special: 'launcher' },
    look: { key: 'bram', body: 'ped1', knit: '#7d2f22', boots: '#3b2b1d', gloves: '#2a2420', size: [1.04, 1.07] },
    lines: { call: ['Say no more.', 'Finishing my sandwich. Coming.'], here: ['Big fella is here.', 'What are we lifting?'], hold: ['Rooted. Like a bollard.'], follow: ['Right behind.'], attack: ['Finally.', 'Make some room!'], special: ['Mind your ears!', 'Big one going out!'], roof: ['Up I go.'], save: ['Hold on, boss!'], saved: ['There. Good as new. Nearly.'], fight: ['Heads down!', 'Come here, you.', 'Loading!'], down: ['Ow. That was my good knee.'], up: ['Strong hands, boss. Thanks.'], car: ['I need the front. Legs.'], full: ['I do not fold that small. I will drive.'], home: ['I fixed your shelf. Mostly.', 'That sofa and me are close now.'], bye: ['I am off to eat.'], back: ['Good as new. Bit stiff.'], none: ['All quiet. I hate quiet.'] } },
  { id: 'teo', name: 'Teo Linde', first: 'Teo', role: 'Grenadier. Talks fast, shoots faster.', fit: { outfit: 'field', main: 'rifle', special: 'grenade' },
    look: { key: 'teo', body: 'ped10', top: '#d9d2c0', jacket: '#28545a', closed: true, cap: '#c9a54a', size: [1, 0.98] },
    lines: { call: ['Yes! Where? Never mind, I see you.', 'Coming, coming, coming.'], here: ['Hi. Hello. Ready.', 'I ran the whole way.'], hold: ['Standing still. My worst skill.'], follow: ['Lead on.'], attack: ['Oh, good!', 'Going, going!'], special: ['Special delivery!', 'Catch!'], roof: ['Up, up, up.'], save: ['No, no, no. Coming!'], saved: ['Do not do that again. Please.'], fight: ['Reloading! No, wait, I am not.', 'Behind the wall!', 'Too close, too close!'], down: ['Not the jacket. Anyone?'], up: ['I owe you one. Two, maybe.'], car: ['I pick the station.'], full: ['I will bring mine, then.'], home: ['Can I keep my bike in here?', 'I am winning against the TV.'], bye: ['Later!'], back: ['They let me out early. I talked a lot.'], none: ['Attack who? The pigeons?'] } },
];
const SEATS = { moto: 0, bicycle: 0, coupe: 1, muscle: 1, van: 1, pickup: 1, wedge: 1, hyper: 1, gt: 1, roadster: 1, classic: 1, rod: 1, bubble: 1, desert: 1, medic: 1, truck: 1, formula: 0, squall: 0, kart: 0, lumen: 1, undertow: 1, petrel: 1, scooter: 0, tank: 0, rick: 2, decker: 1, parcel: 1, fire: 1, lorry: 1 };      // passengers; everything else takes three
const SLOTS = [[-1.35, -1.2], [1.4, -1.5], [-1.9, -2.7]];
const THICK = { coat: 0.055, plate: 0.13, field: 0.13, street: 0.03 }, JET = [0.13, -0.42, -0.16, 0.3, 0, -1, 0.1, -1, 0.1, 0, 0.2, 1], ROPE = [0.02, 0.5, 0.18, -0.6, -0.4, 0.3, 0, 1, 0.15, 1, 0, 0];
const UP = new THREE.Vector3(0, 1, 0), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createCrew(g, jobs, { random = Math.random } = {}) {
  const { scene, city, life, car, player, combat, police, audio } = g, say = (...a) => g.say?.(...a);
  const me = { x: 0, z: 0, y: 0, h: 0, speed: 0, mode: 'foot', px: 0, pz: 0, vx: 0, vz: 0, was: 'foot', inside: null }, trail = [], v = new THREE.Vector3();
  const list = CREW.map((c, i) => ({ ...c, i, fit: { ...c.fit }, weapon: c.fit.main, geared: false, special: 4 + i * 2, heavyT: 2 + i * 2, shots: 0, aid: null, helper: null, aidT: 0, act: null, hop: null, hopT: 0, roof: false, air: 0, low: 0, on: false, a: null, gen: 0, state: 'off', hp: T.hp, backT: 0, h: 0, look: c.look, tx: 0, tz: 0, seeT: 0, path: null, foe: null, foeT: 0, coverT: 0, cx: 0, cz: 0, cover: false, drawn: false, seat: -1, boardT: 0, downT: 0, helpT: 0, stuckT: 0, lx: 0, lz: 0, sayT: 0, said: {}, hush: 0, hx: 0, hz: 0, home: null }));
  const W = createCrewWar(g, me, list, { hostile: (a) => hostile(a), up: (m) => up(m), mobile: g.mobile });
  let order = 'follow', bubbleT = 0, bubbleFor = null, pressT = -1, longDone = false, hotT = 0, time = 0, idleT = 20;

  /* ---------- speech: one small label at a time, above whoever is talking */
  const el = document.createElement('div'); el.id = 'crewsay'; el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;left:0;top:0;max-width:240px;padding:6px 12px;border-radius:12px;background:rgba(20,23,27,.78);color:#f3ece0;font-size:14px;font-weight:500;line-height:1.3;text-align:center;opacity:0;transition:opacity .2s ease-out;pointer-events:none;z-index:2';
  document.body.append(el);
  function talk(m, what, { force = false } = {}) {
    if (!force && (bubbleT > 0.8 || m.hush > 0)) return; const L = m.lines[what]; if (!L) return;
    const n = m.said[what] = ((m.said[what] ?? -1) + 1) % L.length; bubble(m, L[n], m.first); m.hush = 5;
  }
  function bubble(at, text, name) { bubbleFor = at; bubbleT = 2.9; el.replaceChildren(); if (name) { const b = document.createElement('b'); b.textContent = name + '  '; b.style.color = '#ffb27a'; el.append(b); } el.append(text); }
  function drawBubble(dt, camera) {
    if (!bubbleFor) return; bubbleT -= dt; const p = bubbleFor.a?.w.object3D.position ?? bubbleFor.pos, hidden = bubbleFor.a && (!bubbleFor.a.active || !bubbleFor.a.w.object3D.visible);
    if (bubbleT <= 0 || !p || hidden) { el.style.opacity = 0; if (bubbleT <= 0) bubbleFor = null; return; }
    v.set(p.x, p.y + (bubbleFor.state === 'home' || bubbleFor.state === 'ride' ? 1.75 : 2.05), p.z).project(camera);
    if (v.z > 1 || Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.92) { el.style.opacity = 0; return; }
    el.style.opacity = 1; el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
  }

  /* ---------- clothes and weapons */
  function dress(m) {      // only once they have been called: until then nothing of this exists
    const w = m.a?.w; if (!w?.kit || !m.geared) return; const o = m.fit.outfit; m.size = w.kit('outfit', m.id + o, o === 'street' ? null : cut(o, m.id)); arm(m); boost(m);
  }
  function arm(m) {      // the one not in the hands hangs on the back
    const w = m.a?.w; if (!w?.kit || !m.geared) return; const big = m.fit.special === 'sniper' || m.fit.special === 'launcher', other = big && m.weapon === m.fit.main ? m.fit.special : m.fit.main, key = other + m.fit.outfit; if (m.hung !== key || !w.slung) { sling(w, other, THICK[m.fit.outfit]); m.hung = key; }
    if (w.slung) w.slung.visible = m.state !== 'ride' && m.state !== 'home' && !(m.drawn && other === m.weapon);
  }
  function boost(m) { const w = m.a?.w; if (!w?.kit || !m.geared) return; const on = !!g.suit?.on; if (on && !w.worn.boost) m.extra = w.kit('boost', m.id + 'boost', cut('boost', m.id)); if (w.worn.boost) w.worn.boost.mesh.visible = on; m.boosted = on; }
  function wield(m, k) { if (m.weapon === k) return; m.weapon = k; if (m.a) { m.a.weapon = k; if (m.drawn) { m.a.w.hold?.(k); tube(m); } m.a.aim = 0; } arm(m); }
  /** from the Crew page: { outfit, main, special } */
  function equip(id, o) {
    const m = list.find((q) => q.id === id); if (!m) return false; if (OUTFITS[o.outfit]) m.fit.outfit = o.outfit; if (MAINS.includes(o.main)) m.fit.main = o.main; if (SPECIALS.includes(o.special)) m.fit.special = o.special;
    m.act = null; m.weapon = m.fit.main; if (m.a) { m.a.weapon = m.weapon; if (m.drawn) { m.a.w.hold?.(m.weapon); tube(m); } } dress(m); jobs.store?.(); return true;
  }

  /* ---------- through the air: a jump on the jets, or up a line to a roof */
  const roofAt = (x, z) => (city.roofAt ? city.roofAt(x, z) : 0), hv = new THREE.Vector3(), hd = new THREE.Vector3(); // made at the start, so the loading warm-up has seen the material
  const dark = new THREE.MeshStandardMaterial({ color: '#25272b', roughness: 0.42, metalness: 0.75 }), tubeGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.27, 12).rotateX(Math.PI / 2), lineGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0), ropes = g.scene.isScene ? list.map(() => { const r = new THREE.Mesh(lineGeo, dark); r.visible = false; g.scene.add(r); return r; }) : null;
  // a grenadier's gun has a fat barrel under the thin one
  function tube(m) { const hand = m.a?.w.joints?.Bip01_R_Hand, gun = hand && m.weapon !== 'pistol' && hand.children.find((c) => c.visible && !c.isBone && c !== m.tube); m.tube ||= new THREE.Mesh(tubeGeo, dark); if (gun && m.fit.special === 'grenade' && m.weapon === m.fit.main) { m.tube.position.set(0, -0.012, m.weapon === 'smg' ? 0.2 : 0.4); gun.add(m.tube); } else m.tube.removeFromParent(); }
  const flat = (x, z, y) => Math.abs(roofAt(x + 0.8, z) - y) < 0.4 && Math.abs(roofAt(x - 0.8, z) - y) < 0.4 && Math.abs(roofAt(x, z + 0.8) - y) < 0.4 && Math.abs(roofAt(x, z - 0.8) - y) < 0.4;
  function hop(m, x, y, z, rope = false) {
    const a = m.a, y0 = a.y, d = Math.hypot(x - a.x, z - a.z); let top = Math.max(y0, y); if (!rope) for (let i = 1; i < 10; i++) top = Math.max(top, roofAt(a.x + (x - a.x) * i / 10, a.z + (z - a.z) * i / 10));
    m.hop = { t: 0, T: rope ? 0.35 + Math.hypot(d, y - y0) / 11 : 0.55 + d / 26 + (top - Math.max(y0, y)) * 0.03, x0: a.x, y0, z0: a.z, x, y, z, top: top + (rope ? 0 : 1.6 + d * 0.13), rope }; a.fly = y0; a.aim = 0; a.w.aim?.(false, 0); a.w.crouch?.(0); m.low = 0; a.h = m.h = Math.atan2(x - a.x, z - a.z); m.act = null; if (!rope) { audio?.jump?.(); jets(a, 8); } else audio?.click?.();
  }
  function jets(a, n) { for (let i = 0; i < n; i++) g.blast?.puff(a.x + (random() - 0.5) * 0.4, a.y + 0.2, a.z + (random() - 0.5) * 0.4, { life: 0.3 + random() * 0.25, vx: (random() - 0.5) * 2, vy: -2 - random() * 2, vz: (random() - 0.5) * 2, s0: 0.22, s1: 0.6, heat: 1.1 }); }
  function pose(m) { return (dt, o) => {
    const e = m.air; if (e < 0.004) return; const h = m.hop, u = h ? h.t / h.T : 1, up = h?.rope; o.bend('Spine', 1, 0, 0, (up ? -0.12 : 0.24 - 0.3 * u) * e); o.leg(0, 0.03, up ? -0.66 : -0.7, up ? 0.28 : 0.2, 0.5, e); o.leg(1, -0.03, -0.8, up ? 0.1 : -0.26, 0.8, e);
    if (up) o.armTo(1, ROPE, e); else if (!m.drawn) { o.armTo(0, JET, e); o.armTo(1, JET.map((v, i) => (i % 3 ? v : -v)), e); }
  }; }
  function flyOn(m, dt) {
    const a = m.a, h = m.hop; h.t += dt; const u = clamp(h.t / h.T, 0, 1), k = h.rope ? clamp((h.t - 0.3) / (h.T - 0.3), 0, 1) : u, s = h.rope ? k * k * (3 - 2 * k) : k; a.x = h.x0 + (h.x - h.x0) * s; a.z = h.z0 + (h.z - h.z0) * s;
    if (h.rope) a.fly = h.y0 + (h.y - h.y0) * Math.min(1, s * 1.08) + Math.sin(Math.PI * s) * 0.3; else { const c = 2 * h.top - (h.y0 + h.y) / 2; a.fly = (1 - u) * (1 - u) * h.y0 + 2 * u * (1 - u) * c + u * u * h.y; if (random() < dt * (u < 0.35 || u > 0.8 ? 60 : 14)) jets(a, 1); }
    a.w.under = u < 0.5 ? h.y0 : h.y; m.lx = a.x; m.lz = a.z; m.stuckT = 0;
    if (h.rope && ropes) { const r = ropes[m.i]; r.visible = u < 0.96; hv.set(a.x, a.fly + 1.75, a.z); hd.set(h.y > h.y0 ? h.x : h.x0, Math.max(h.y, h.y0) + 0.1, h.y > h.y0 ? h.z : h.z0).sub(hv); const L = Math.max(0.1, hd.length()); r.position.copy(hv); r.quaternion.setFromUnitVectors(UP, hd.divideScalar(L)); r.scale.set(1, h.y > h.y0 ? L * clamp(h.t / 0.25, 0, 1) : L, 1); }
    if (u >= 1) { if (ropes) ropes[m.i].visible = false; const low = city.heightAt(h.x, h.z); m.roof = h.y > low + 1; a.fly = m.roof ? h.y : null; a.w.under = undefined; m.hop = null; m.hopT = T.hop.rest + random() * 0.3; audio?.land?.(0.4); if (!h.rope) jets(a, 5); }
  }
  // the nearest wall with a flat roof above it and a clear shot from its edge
  function perch(m, f, you = me) {
    // they will walk up to about 15 m from you: the shot has to be there then as well
    const a = m.a, fm = Math.hypot(you.x - f.x, you.z - f.z), go1 = fm > 15 ? (fm - 15) / fm : 0, soon = { x: f.x + (you.x - f.x) * go1, y: f.y, z: f.z + (you.z - f.z) * go1 }; let best = null, bs = 1e9; for (let i = 0; i < 24; i++) { const t = i / 24 * 6.283, s = Math.sin(t), c = Math.cos(t);
      for (let r = 2; r < T.perch.to; r += 0.75) { const x = a.x + s * r, z = a.z + c * r, y = roofAt(x, z); if (y < 2.5) { if (city.isWater(x, z)) break; continue; } if (r < T.perch.from || y < T.perch.low || y > T.perch.high) break; for (const e of [0.9, 0.5, 1.4, 2.2]) { const px = x + s * e, pz = z + c * e, py = roofAt(px, pz); if (Math.abs(py - y) > 0.5 || [[s, c], [c, -s], [-c, s]].some((q) => Math.abs(roofAt(px + q[0] * 0.8, pz + q[1] * 0.8) - py) > 0.5) || list.some((q) => q !== m && q.roof && q.a && Math.hypot(q.a.x - px, q.a.z - pz) < 3)) continue;
          const d = Math.hypot(f.x - px, f.z - pz); if (d < 9 || d > 58 || Math.hypot(soon.x - px, soon.z - pz) < 9) continue; const k = r + Math.abs(py - 7) * 0.8 + d * 0.1; if (k < bs && lineTo(px, py, pz, f) && (go1 === 0 || lineTo(px, py, pz, soon))) { bs = k; best = [px, py, pz]; break; } } break; } }
    return best;
  }
  const lf = new THREE.Vector3(), ld = new THREE.Vector3();
  /** a true line from a height to a target: walls, roofs and people who are not the target block it */
  function lineTo(x, y, z, f) { lf.set(x, y + 1.5, z); ld.set(f.x, (f.y || 0) + 1.1, f.z).sub(lf); const d = ld.length(); ld.divideScalar(d); const h = combat.cast(lf, ld, d); return !h.kind || h.actor === f || h.t > d - 0.9 || h.kind === 'actor'; }

  /* ---------- never each other, never you, never somebody passing by */
  function friendInLine(m, f, wide = 0.55) {
    const a = m.a, dx = f.x - a.x, dz = f.z - a.z, d = Math.hypot(dx, dz) || 1; const near = (x, z) => { const t = ((x - a.x) * dx + (z - a.z) * dz) / d; return t > 0.2 && t < d && Math.abs((x - a.x) * dz - (z - a.z) * dx) / d < wide; };
    if (m.roof) return false; if (me.mode === 'foot' && !me.flying && near(me.x, me.z)) return 1; for (const q of list) if (q !== m && up(q) && !q.roof && !q.hop && q.state !== 'ride' && near(q.a.x, q.a.z)) return m.blockT > 0.8 ? 0 : 2; return 0;
  }
  function safeAt(x, z, r) { if (Math.hypot(me.x - x, me.z - z) < r) return false; for (const q of list) if (q.a?.active && Math.hypot(q.a.x - x, q.a.z - z) < r) return false; for (const w of life?.walkers || []) if (!w.dead && !w.idle && Math.hypot(w.x - x, w.z - z) < r * 0.8) return false; return true; }
  function crowd(f) { let n = 0; for (const o of combat.actors) if (hostile(o) && Math.hypot(o.x - f.x, o.z - f.z) < 6) n++; return n; }
  // is this the moment for the special?
  function chance(m, f) {
    const k = m.fit.special, S = T.special[k], a = m.a; if (!S || m.special > 0 || m.act) return false; const d = Math.hypot(f.x - a.x, f.z - a.z); if (d < S.near || d > S.far) return false;
    if (k === 'sniper') return m.clear && !friendInLine(m, f); if (!safeAt(f.x, f.z, S.clear)) return false; if (friendInLine(m, f, 1.3)) return false;
    if (k === 'launcher') return m.clear && (crowd(f) > 1 || f.hp > 70 || random() < 0.35); if (k === 'grenade') return crowd(f) > 1 || !m.clear || random() < 0.3; return m.clear;
  }
  // a rocket for a tank, a helicopter or a boat: any of them carries one, the heavy has more
  function rocketFor(m, f) { if (!f.mark || !(W.heavy(f) || f.heavy) || m.heavyT > 0 || !m.clear || W.clock - f.rocketT < W.T.gap) return false; const d = Math.hypot(f.x - m.a.x, f.z - m.a.z); return d > 9 && d < 125 && blastOk(m, f); }
  function blastOk(m, f) { if (f.kind === 'air' && f.y > 9) return true; return safeAt(f.x, f.z, 6.5) && !friendInLine(m, f, 1); }
  function sent(m, f) { f.rocketT = W.clock; m.heavyT = (m.fit.special === 'launcher' ? T.heavy.expert : T.heavy.rest) * (0.9 + random() * 0.3); m.used = (m.used || 0) + 1; }
  function begin(m, f, k = m.fit.special) { if (W.heavy(f) || f.heavy) f.rocketT = W.clock; m.act = { k, big: W.heavy(f) || !!f.heavy && k !== m.fit.special, t: 0, f, done: false, gun: k === 'grenade' && m.fit.main !== 'pistol' }; m.low = 0; if (!m.act.gun) wield(m, k); }
  function special(m, dt) {      // raise it, let go, put it away
    const s = m.act, a = m.a, f = s.f; s.t += dt; a.h = Math.atan2(f.x - a.x, f.z - a.z); const thrown = s.k === 'molotov' || (s.k === 'grenade' && !s.gun), ready = thrown ? 0.45 : 0.7; a.w.aim?.(!thrown, 0.02);
    if (!s.done && s.t >= ready) {
      s.done = true; const S = T.special[s.k]; if (W.live(f) && (s.big ? blastOk(m, f) : safeAt(f.x, f.z, S.clear) && !friendInLine(m, f, 1.3))) {
        const si = Math.sin(a.h), c = Math.cos(a.h); hv.set(a.x + si * 0.6, a.y + 1.5, a.z + c * 0.6); if (s.k === 'launcher') { hd.set(f.x, f.y + (f.mark ? 1.15 : 0.9), f.z).sub(hv).normalize(); g.arsenal?.mate('launcher', hv, hd, f.mark ? f : null); a.w.recoil?.(); } else if (s.k === 'grenade') { if (s.gun) a.w.recoil?.(); else a.w.punch?.(); combat.toss(hv, f); } else { a.w.punch?.(); g.arsenal?.mate('molotov', hv, hd.set(f.x, f.y, f.z)); }
        audio?.shot?.(s.k === 'launcher' ? 'shotgun' : 'pistol', Math.hypot(me.x - a.x, me.z - a.z)); if (s.big) sent(m, f); else { m.special = S.rest * (0.85 + random() * 0.4); m.used = (m.used || 0) + 1; } talk(m, 'special');
      } else m.special = 2;
    }
    if (s.t > ready + 0.45) { m.act = null; wield(m, m.fit.main); }
  }

  /* ---------- bodies */
  function body(m, x, z) {
    if (m.a && m.a.active && m.a.gen === m.gen) return m.a;
    const a = combat.spawnActor({ kind: 'crew', outfit: m.id, who: m.look, x, z, hp: T.hp, weapon: m.weapon }); if (!a) return null; a.fly = null; m.hop = null; m.roof = false; m.act = null; m.air = 0; a.w.under = undefined;
    m.a = a; m.gen = a.gen; a.hp = m.hp = Math.max(40, m.hp); a.mate = m; a.w.hold?.('none'); a.w.sit?.(0); m.drawn = false; m.h = a.h; m.foe = null; m.cover = false; m.lx = x; m.lz = z; m.stuckT = 0; const w0 = a.w, own = w0.kit ? pose(m) : null; w0.poser = (dt, o) => { if (m.state === 'ride' && m.a?.w === w0 && m.seat > 0) wheel.passenger(o, m.seat); own?.(dt, o); }; dress(m); return a;
  }
  function drop(m) { if (m.aid) { m.aid.helper = null; m.aid = null; } if (m.a) { m.a.w.sit?.(0); if (m.state === 'ride') wheel.free(m.a.w); m.a.w.poser = null; m.a.own = false; if (m.a.gen === m.gen) combat.release(m.a); m.a = null; } }
  const up = (m) => m.a && m.a.active && m.a.alive;
  function draw(m, on) { if (m.drawn === on || !m.a) return; m.drawn = on; m.a.w.hold?.(on ? m.weapon : 'none'); if (on) tube(m); arm(m); if (!on) { m.low = 0; m.a.w.crouch?.(0); } if (!on) m.a.w.aim?.(false, 0); }

  // somewhere close that the camera is not looking at
  const spot = { x: 0, z: 0 };
  function outOfView(near = 9, far = 17) {
    const back = g.view() + Math.PI; let best = null, bs = 1e9;
    for (let i = 0; i < 26; i++) {
      const a = back + (random() - 0.5) * (i < 14 ? 1.7 : 3.4), d = near + random() * (far - near), x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d;
      if (city.isWater(x, z) || city.resolveCircle(x, z, 0.55).hit || Math.abs(city.heightAt(x, z) - city.heightAt(me.x, me.z)) > 1.5) continue;
      const open = combat.sight(x, z, me.x, me.z), s = Math.abs(wrap(a - back)) + (open ? 0 : 0.7) + random() * 0.2; if (s < bs) { bs = s; best = [x, z]; }
    }
    if (!best) return false; spot.x = best[0]; spot.z = best[1]; return true;
  }

  /* ---------- orders */
    function call(id) {
    const L = id ? list.filter((m) => m.id === id) : list; let n = 0, busy = null;
    for (const m of L) { if (m.on) continue; if (m.backT > 0) { busy = m; continue; } m.on = m.geared = true; m.state = 'coming'; m.wait = 0.6 + n * 0.7; m.hush = 0; n++; }
    if (n) { audio?.phone?.(); const F = L.filter((m) => m.on && m.state === 'coming'); bubbleT = 0; say(n > 1 ? 'The crew is on the way.' : `${F[0].first}: "${F[0].lines.call[(F[0].said.call = ((F[0].said.call ?? -1) + 1) % 2)]}"`, 'good'); }
    else if (busy) say(`${busy.first} is still at the clinic. ${Math.ceil(busy.backT)} s.`);
    jobs.store?.(); return n;
  }
  function dismiss(id) {
    let n = 0; for (const m of list) { if (!m.on || (id && m.id !== id)) continue; n++; m.on = false; if (up(m) && m.state !== 'ride' && m.state !== 'own' && m.state !== 'home') { talk(m, 'bye', { force: n === 1 }); m.state = 'leaving'; m.leaveT = 9; draw(m, false); } else if (m.state !== 'home') { drop(m); m.state = 'off'; } }
    if (n) say(id ? `${list.find((m) => m.id === id).first} is heading home.` : 'The crew is heading home.'); jobs.store?.(); return n;
  }
  const NAMES = { follow: 'Follow me', attack: 'Attack my target', hold: 'Defend here', ride: 'Bring a vehicle' }, WHAT = { tank: 'the tank', air: 'the helicopter', boat: 'the boat', car: 'that car' };
  function setOrder(o) {
    if (!NAMES[o]) return; if (o === 'ride') return bring();
    const target = o === 'attack' ? W.point() : null; if (o !== 'attack') W.given = null; order = o; const L = list.filter((m) => m.on && up(m)); for (const m of L) { m.hx = m.a.x; m.hz = m.a.z; m.foeT = 0; m.coverT = 0; }
    const s = L[Math.floor(random() * L.length)]; if (s) { const none = o === 'attack' && !target && !L.some((m) => findFoe(m, T.attackReach)); s.hush = 0; bubbleT = 0; talk(s, none ? 'none' : o); }
    say(target ? `Crew: take out ${target.mark ? WHAT[target.kind] : 'that one'}.` : `Crew: ${o === 'attack' ? 'attack' : NAMES[o].toLowerCase()}.`); jobs.store?.();
  }
  function tap() { if (!list.some((m) => m.on)) { if (me.inside && me.inside.kind !== 'safehouse') return say('Step outside first.'); return call(); } openBar(); }
  function bring() {      // the nearest one fetches it; the others stay with you
    if (me.inside) return say('Step outside first.'); if (me.mode !== 'foot' || me.flying) return say('Stand somewhere first, then ask for a vehicle.'); const L = list.filter((m) => m.on && up(m) && m.state === 'with' && !m.a.w.down && !m.hop); if (!L.length) return say('Nobody is free to fetch one.');
    const m = L.sort((p, q) => (p === savior) - (q === savior) || q.i - p.i)[0]; if (!W.start(me.wet ? 'boat' : 'car', true)) return say('No way to get one here.'); m.hush = 0; bubbleT = 0; bubble(m, 'Give me a moment.', m.first); m.fetch = 1.4; say(`${m.first} is fetching ${me.wet ? 'a boat' : 'a car'}.`, 'good');
  }
  /* ---------- four orders in a row under the top buttons: tap one, or step through them with B */
  const bar = document.createElement('div'), KEYS = Object.keys(NAMES); let barT = 0, at = 0, pickT = 0; bar.id = 'crewBar'; bar.hidden = true; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Orders for the crew');
  { const css = document.createElement('style'); css.textContent = `#crewBar{position:fixed;z-index:6;right:calc(var(--sr) + 228px);top:calc(var(--st) + 56px);display:grid;grid-template-columns:repeat(2,minmax(128px,auto));gap:8px}#crewBar[hidden]{display:none}#crewBar button{min-height:48px;padding:0 16px;border-radius:999px;background:rgba(20,23,27,.86);color:#f3ece0;font-size:14px;font-weight:600;border:2px solid transparent;touch-action:manipulation}#crewBar button.now{color:#ffb27a}#crewBar button.at{border-color:#ffb27a}@media (orientation:portrait){#crewBar{right:var(--sr);top:calc(var(--st) + 184px)}}.menu #crewBar{display:none}`; document.head.append(css); }
  for (const k of KEYS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = NAMES[k]; b.dataset.order = k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); }); b.addEventListener('click', () => { closeBar(); setOrder(k); }); bar.append(b); } document.body.append(bar);
  function openBar() { const thumb = g.mobile && !document.body.hasAttribute('data-pad'); if (barT > 0) { if (thumb) return closeBar(); at = (at + 1) % KEYS.length; pickT = T.choose; } else { at = thumb ? -1 : KEYS.indexOf(order); if (!thumb) { at = (at + 1) % KEYS.length; pickT = T.choose; } bar.hidden = false; } barT = T.bar; [...bar.children].forEach((b, i) => { b.classList.toggle('now', KEYS[i] === order); b.classList.toggle('at', i === at); }); audio?.click?.(); }
  function closeBar() { barT = pickT = 0; bar.hidden = true; }
  function tendBar(dt) { if (barT <= 0) return; if (pickT > 0 && (pickT -= dt) <= 0) { const k = KEYS[at]; closeBar(); setOrder(k); return; } if ((barT -= dt) <= 0) closeBar(); }
  function press() { pressT = 0; longDone = false; } function release() { if (pressT >= 0 && !longDone) tap(); pressT = -1; } function cancel() { pressT = -1; }

  /* ---------- who to shoot at */
  const hostile = (a) => a.active && a.alive && !a.w.down && a.kind !== 'crew' && (a.kind === 'enemy' ? !a.passive : a.kind === 'police' ? police.level >= 2 : !a.calm);
  function findFoe(m, reach) { return m.a ? W.pick(m, reach) : null; }
  // the other side picks: you, or one of yours when that one is nearer or is the one shooting at them
  combat.aimFor = (a) => {
    a.tgtT = (a.tgtT ?? 0) - 1 / 60; if (a.tgtT <= 0 || (a.tgt && !a.tgt.alive)) {
      a.tgtT = 0.5 + random() * 0.6; a.tgt = null; let bd = Math.hypot(me.x - a.x, me.z - a.z) * (me.mode === 'foot' ? 0.7 : 1.2);
      for (const m of list) { const o = m.a; if (!m.on || !up(m) || o.own || o.w.down) continue; const d = Math.hypot(o.x - a.x, o.z - a.z) * (a.foe === o ? 0.55 : 1); if (d < bd && d < 40 && combat.sight(a.x, a.z, o.x, o.z)) { bd = d; a.tgt = o; } }
    }
    return a.tgt;
  };
  combat.onDown = (a) => { const m = a.mate; if (!m) return; m.hop = null; m.act = null; m.a.fly = null; if (m.a.w.under !== undefined) m.a.w.under = undefined; m.roof = false; m.state = 'down'; m.downT = T.downTime; m.helpT = 0; m.hush = 0; m.foe = null; bubbleT = 0; talk(m, 'down'); say(`${m.first} is down. Stand close to help.`, 'bad'); };
  function hospital(m) { drop(m); m.state = 'off'; m.on = false; m.backT = T.away; m.hp = T.hp; say(`${m.first} was taken to the clinic. Back in a minute.`, 'bad'); }

  // a place with something solid beside it, a view of the target and room to breathe
  function findCover(m, f) {
    let best = -1e9; const a = m.a, want = m.fit.special === 'sniper' ? 24 : m.weapon === 'shotgun' ? 7 : m.weapon === 'smg' ? 11 : 15, cx = order === 'hold' ? m.hx : order === 'attack' ? a.x : me.x, cz = order === 'hold' ? m.hz : order === 'attack' ? a.z : me.z, leash = order === 'hold' ? 5 : order === 'attack' ? 30 : 17;
    m.cx = a.x; m.cz = a.z; m.cover = false;
    for (let i = 0; i < 14; i++) {
      const t = random() * 6.283, r = i ? 1.5 + random() * 7 : 0, x = a.x + Math.sin(t) * r, z = a.z + Math.cos(t) * r; if (city.isWater(x, z) || Math.hypot(x - cx, z - cz) > leash || combat_(x, z, 0.4)) continue;
      const d = Math.hypot(f.x - x, f.z - z), near = combat_(x, z, 1.1) || nearCar(x, z); let s = (near ? 5 : 0) - Math.abs(d - want) * 0.5 - r * 0.25; if (!combat.sight(x, z, f.x, f.z)) s -= 7;
      for (const q of list) if (q !== m && up(q) && Math.hypot((q.cover ? q.cx : q.a.x) - x, (q.cover ? q.cz : q.a.z) - z) < 1.8) s -= 4; if (Math.hypot(x - me.x, z - me.z) < 1.4) s -= 5;
      // one goes at them from the front, the others from the sides
      if (order !== 'hold' && !f.mark) { const o = wrap(Math.atan2(x - f.x, z - f.z) - Math.atan2(me.x - f.x, me.z - f.z)), side = m.i === 1 ? 0 : m.i ? -1 : 1; s += side ? 3.5 * clamp(o * side, 0, 1) : -2 * Math.abs(o); }
      const fx = x - me.x, fz = z - me.z, ah = fx * Math.sin(g.view()) + fz * Math.cos(g.view()); if (ah > 0 && Math.abs(fx * Math.cos(g.view()) - fz * Math.sin(g.view())) < 1.2) s -= 6;      // out of your line of fire
      if (s > best) { best = s; m.cx = x; m.cz = z; m.cover = near; }
    }
  }
  const combat_ = (x, z, r) => city.resolveCircle(x, z, r).hit;
  function nearCar(x, z) { for (const c of life?.cars || []) { const d = Math.hypot(c.x - x, c.z - z); if (d > 1.5 && d < 3) return true; } return false; }

  /* ---------- walking */
  function go(m, x, z, speed, dt) {
    const a = m.a; let tx = x, tz = z; m.seeT -= dt;
    if (Math.hypot(x - a.x, z - a.z) > 2) {
      if (m.seeT <= 0) {      // no straight line? then the way you walked
        m.seeT = 0.25 + random() * 0.1; m.path = null;
        if (!combat.sight(a.x, a.z, x, z)) for (let i = trail.length - 1; i >= 0; i--) { const p = trail[i]; if (Math.hypot(p.x - a.x, p.z - a.z) < 26 && combat.sight(a.x, a.z, p.x, p.z)) { m.path = p; break; } }
      }
      if (m.path) { tx = m.path.x; tz = m.path.z; if (Math.hypot(tx - a.x, tz - a.z) < 0.6) m.seeT = 0; }
    }
    a.limp = false; combat.moveActor(a, tx, tz, speed, dt);
  }
  // out of doorways, and never exactly where you are
  function clearSpot(p) {
    for (const d of city.doors || []) { const dx = p.x - d.x, dz = p.z - d.z, k = Math.hypot(dx, dz); if (k > 2.6) continue; const sx = Math.cos(d.h), sz = -Math.sin(d.h), side = dx * sx + dz * sz < 0 ? -1 : 1; p.x = d.x + sx * side * 2.7 + Math.sin(d.h) * 1.2; p.z = d.z + sz * side * 2.7 + Math.cos(d.h) * 1.2; }
    return p;
  }
  const P = { x: 0, z: 0 };
  function follow(m, dt, n) {
    const a = m.a, s = SLOTS[n] || SLOTS[2], sn = Math.sin(me.h), cs = Math.cos(me.h); P.x = me.x + s[0] * cs + s[1] * sn; P.z = me.z - s[0] * sn + s[1] * cs;
    if (combat_(P.x, P.z, 0.3) || city.isWater(P.x, P.z)) { P.x = me.x - sn * (1.2 + n * 0.9); P.z = me.z - cs * (1.2 + n * 0.9); } clearSpot(P);
    const d = Math.hypot(P.x - a.x, P.z - a.z), dm = Math.hypot(me.x - a.x, me.z - a.z);
    if (me.speed > 0.6) m.settled = false; else if (d < 0.7) m.settled = true;
    if (m.settled && dm < 5 && dm > 0.9) { const t = Math.atan2(me.x - a.x, me.z - a.z) + (n - 1) * 0.5; a.h = t; return; }
    if (d < 0.25) return;
    go(m, P.x, P.z, d > 9 ? 7.4 : clamp(me.speed * 0.98 + (d - 0.5) * 1.3, 1.1, 7.2), dt);
  }
  function spread(m, dt) {
    const a = m.a; for (const q of list) if (q.i > m.i && up(q) && !q.a.own) { const dx = q.a.x - a.x, dz = q.a.z - a.z, d = Math.hypot(dx, dz); if (d < 0.75) { const k = (0.75 - d) * 4 * dt, ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0; shift(a, -ux * k, -uz * k); shift(q.a, ux * k, uz * k); } }
    if (me.mode === 'foot') { const dx = a.x - me.x, dz = a.z - me.z, d = Math.hypot(dx, dz); if (d < 0.8) { const k = (0.8 - d) * 6 * dt, sx = Math.cos(me.h), sz = -Math.sin(me.h), side = dx * sx + dz * sz < 0 ? -1 : 1; shift(a, (d > 0.1 ? dx / d : 0) * k + sx * side * k, (d > 0.1 ? dz / d : 0) * k + sz * side * k); } }
  }
  function clearLane(m, dt) {      // you are shooting: nobody stands in front of you
    if (me.mode !== 'foot' || me.flying) return; const a = m.a, h = g.view(), s = Math.sin(h), c = Math.cos(h), dx = a.x - me.x, dz = a.z - me.z, on = dx * s + dz * c, off = dx * c - dz * s; if (Math.abs(off) > 1 || (on < 0 ? on < -5.5 || g.game.view !== 'third' : on < 0.2 || on > 22 || hotT <= 0)) return;      // in front of your gun, or between you and the camera
    const k = (off < 0 ? -1 : 1) * dt * 3.2; shift(a, c * k, -s * k); if (Math.hypot(m.cx - a.x, m.cz - a.z) < 1.5) { m.cx = a.x; m.cz = a.z; }
  }
  function shift(a, x, z) { const r = city.resolveCircle(a.x + x, a.z + z, 0.3); if (!city.isWater(r.x, r.z)) { a.x = r.x; a.z = r.z; } }

  /* ---------- the car: seats, and somebody at the wheel when seen from outside */
  let double = null, doubleKey = '';
  const wheel = createDriver(car);
  function driver(show, dt = 0) {
    if (!show) { if (double) double.object3D.visible = false; return; }
    const fit = g.places?.outfitLook?.() || {}, key = JSON.stringify(fit) + (g.places?.coat || '');
    if (!double || key !== doubleKey) { if (double) scene.remove(double.object3D); doubleKey = key; double = createPedestrian(g.people, 0, { who: { ...fit, body: 'player', top: g.places?.coat || fit.top } }); scene.add(double.object3D); double.sit?.(1); double.poser = wheel.pose; }
    double.object3D.visible = true; wheel.put(double, 0, 0, dt);
  }
  const seatY = () => city.heightAt(car.state.x, car.state.z);
  function board(m) { const n = SEATS[car.type] ?? 3, used = new Set(list.filter((q) => q.state === 'ride').map((q) => q.seat)); for (let i = 1; i <= n; i++) if (!used.has(i)) { m.seat = i; m.state = 'ride'; m.act = null; wield(m, m.fit.main); m.low = 0; m.a.w.crouch?.(0); arm(m); m.a.own = true; m.a.w.aim?.(false, 0); draw(m, false); audio?.door?.(true); return true; } return false; }
  function alight(m, n) {
    const h = car.state.h, side = m.seat === 1 || m.seat === 3 ? -1 : 1, z = m.seat > 1 ? -0.8 : 0.2, x = side * (1.75 + (side > 0 && me.mode === 'foot' ? 0.5 : 0)), s = Math.sin(h), c = Math.cos(h), r = city.resolveCircle(car.state.x + x * c + z * s, car.state.z - x * s + z * c, 0.35);
    const a = m.a; a.own = false; a.w.sit?.(0); wheel.free(a.w); a.x = r.x; a.z = r.z; a.h = m.h = h; m.seat = -1; m.state = 'with'; wield(m, m.fit.main); arm(m); m.lx = a.x; m.lz = a.z; m.settled = false; if (city.isWater(a.x, a.z) && outOfView()) { a.x = spot.x; a.z = spot.z; }
  }

  /* ---------- at home: everyone is about the house, called or not */
  let atHome = false;
  function homeIn(H) {
    atHome = true; let i = 0; for (const m of list) { if (m.backT > 0 || m.state === 'down') continue; const s = H.hang[(i++ + homeShift) % H.hang.length]; if (!body(m, me.x, me.z)) continue; m.a.own = true; draw(m, false); m.state = 'home'; arm(m); if (m.a.w.worn?.boost) m.a.w.worn.boost.mesh.visible = m.boosted = false; m.home = s; m.seat = -1; const w = m.a.w; w.sit?.(s.sit ? 1 : 0); m.a.x = H.x + s.x; m.a.z = H.z + s.z; w.setPose(m.a.x, m.a.z, s.h); w.object3D.position.y = H.floor + (s.y || 0); m.h = s.h; m.homeT = 2 + random() * 6; }
    homeShift = (homeShift + 1) % 3;
  }
  let homeShift = 0;
  function homeOut() { atHome = false; for (const m of list) if (m.state === 'home') { const w = m.a?.w; w?.sit?.(0); if (m.a) m.a.own = false; if (m.on) { m.state = 'with'; arm(m); if (outOfView(4, 9) && m.a) { m.a.x = spot.x; m.a.z = spot.z; } } else { drop(m); m.state = 'off'; } } }
  function homeTick(m, H, dt) {
    const w = m.a.w, s = m.home, d = Math.hypot(me.x - m.a.x, me.z - m.a.z); let h = s.h; if (!s.sit && d < 2.6) h = Math.atan2(me.x - m.a.x, me.z - m.a.z); m.h += wrap(h - m.h) * Math.min(1, dt * 4);
    w.setPose(m.a.x, m.a.z, m.h); w.object3D.position.y = H.floor + (s.y || 0); w.object3D.visible = true; w.update(dt, 0); w.object3D.position.y = H.floor + (s.y || 0); m.hp = T.hp; m.a.hp = T.hp;
    m.homeT -= dt; if (m.homeT <= 0 && d < 4.5) { m.homeT = 14 + random() * 14; m.hush = 0; talk(m, 'home'); }
  }

  /** fire, in bursts: a few rounds, a breath (behind cover), again */
  function shoot(m, f, dt, clear, cover) { const a = m.a, c = a.cool; combat.duel(a, f, dt, clear); if (a.cool > c && ++m.shots >= T.burst) { m.shots = 0; a.cool += cover ? T.breath : T.breath * 0.4; } }
  /** one of yours is down: go there, kneel, get them up */
  function helping(m, dt) {
    const q = m.aid, a = m.a; if (!q.a?.active || q.state !== 'down' || q.a.w.object3D.visible === false) { m.aid = null; m.busy = false; return; } const d = Math.hypot(q.a.x - a.x, q.a.z - a.z); if (d > 1.2) { m.aidT = 0; go(m, q.a.x, q.a.z, 6.8, dt); if (m.foe && m.clear) { draw(m, true); shoot(m, m.foe, dt, !friendInLine(m, m.foe), false); } else a.w.aim?.(false, 0); return; }
    a.w.aim?.(false, 0); a.h = Math.atan2(q.a.x - a.x, q.a.z - a.z); m.low += (1 - m.low) * (1 - Math.exp(-dt * 8)); a.w.crouch?.(m.low); m.busy = true; if ((m.aidT += dt) > T.aidTime) { m.aid = q.helper = null; m.busy = false; m.revived = (m.revived || 0) + 1; rise(q); }
  }
  function rise(m) { const a = m.a; a.alive = true; a.hp = m.hp = 90; a.deadT = 0; a.w.rise?.(); m.state = 'with'; m.on = true; m.hush = 0; bubbleT = 0; talk(m, 'up'); m.foe = null; m.drawn = true; m.lx = a.x; m.lz = a.z; }
  function sendHelp(m) { if (m.helper) { const q = m.helper; if (q.aid === m && up(q) && !q.a.w.down && q.on) return; if (q.aid === m) q.aid = null; m.helper = null; } let b = null, bd = T.aid; for (const q of list) { if (q === m || q.aid || q === savior || !q.on || q.state !== 'with' || !up(q) || q.a.w.down || q.hop || q.act || q.roof) continue; const d = Math.hypot(q.a.x - m.a.x, q.a.z - m.a.z); if (d < bd) { bd = d; b = q; } } if (b) { b.aid = m; b.aidT = 0; m.helper = b; } }

  /* ---------- in a vehicle: yours, or the one they bring */
  function gunner(m, dt, heading, high) {      // picks, turns, fires; returns the way they face against the vehicle
    const a = m.a; m.foeT -= dt; m.heavyT -= dt; if (m.foe && !W.live(m.foe)) { m.foe = null; m.foeT = 0; } if (m.foeT <= 0) { m.foeT = 0.3 + random() * 0.1; m.foe = W.pick(m, T.attackReach + 25, high); m.clear = !!m.foe && W.pick.clear; } const f = m.foe; let turn = 0;
    if (f) { wield(m, 'rifle'); draw(m, true); hotT = 4; turn = clamp(wrap(Math.atan2(f.x - a.x, f.z - a.z) - heading), -1.25, 1.25); if (rocketFor(m, f)) { hv.set(a.x, a.y + 1.9, a.z); hd.set(f.x, f.y + 1.15, f.z).sub(hv).normalize(); hv.addScaledVector(hd, 2.4); g.arsenal?.mate('launcher', hv, hd, f); audio?.shot?.('shotgun', Math.hypot(me.x - a.x, me.z - a.z)); sent(m, f); a.lastShot = undefined; } } else { draw(m, false); a.w.aim?.(false, 0); }
    m.turn = (m.turn || 0) + (turn - (m.turn || 0)) * Math.min(1, dt * 6); return f;
  }
  function own(m) {      // into their own vehicle, wherever it is now
    if (!m.a || !m.a.active || m.a.gen !== m.gen) { if (!body(m, W.ride.x, W.ride.z)) return false; } const used = new Set(list.filter((q) => q.state === 'own').map((q) => q.seat)); m.seat = [0, 1, 2].find((n) => !used.has(n)); m.state = 'own'; m.act = m.hop = m.aid = null; m.roof = false; m.a.fly = null; m.a.w.under = undefined; m.low = 0; m.a.w.crouch?.(0); m.a.own = true; m.a.w.aim?.(false, 0); draw(m, false); m.foeT = random() * 0.2; return true;
  }
  function out(m, near = false) {      // and out of it again: beside the car, down a line from the helicopter, ashore from the boat
    const a = m.a, k = W.ride.kind; a.own = false; a.w.sit?.(0); m.seat = -1; m.state = 'with'; wield(m, m.fit.main); m.settled = false; m.turn = 0; arm(m); const air = k === 'heli'; if (air) { a.fly = a.y; const p = landing(m) || foot(m); if (p) { hop(m, p[0], p.length > 2 ? p[1] : city.heightAt(p[0], p[1]), p[p.length - 1], true); return; } }
    a.fly = null; const s = Math.sin(W.ride.h), c = Math.cos(W.ride.h), side = m.i % 2 ? 1.8 : -1.8, q = city.resolveCircle(a.x + c * side, a.z - s * side, 0.35); a.x = q.x; a.z = q.z; if ((k !== 'car' || near || city.isWater(a.x, a.z)) && outOfView()) { a.x = spot.x; a.z = spot.z; } a.y = city.heightAt(a.x, a.z); m.lx = a.x; m.lz = a.z;
  }
  function riding(m, dt) {
    const Q = W.ride; if (!Q.kind || Q.phase === 'away') { out(m, true); return; } const d = Math.hypot(Q.x - me.x, Q.z - me.z), foot0 = me.mode === 'foot' && !me.flying;
    if (Q.gift) { if (Q.there || d < 9 && Q.v < 2) { Q.done = true; out(m); return; } } else if (foot0 && (Q.kind === 'car' ? (d < T.board || Q.slow > 3) && Q.v < 3 : Q.kind === 'heli' ? d < 48 && Q.v < 30 : !me.wet)) { out(m); return; }
    else if (me.mode === 'car' && Q.kind === 'heli' && me.speed < 3 && d < 48) { out(m); return; }
    const f = gunner(m, dt, Q.h, Q.kind === 'heli'); W.sit(m, m.seat, m.turn || 0, dt); if (f) combat.duel(m.a, f, dt, m.clear);
  }

  /* ---------- one member, one frame */
  function mind(m, n, dt) {
    const a = m.a; if (!a || !a.active) { m.a = null; return; }
    m.foeT -= dt; if (m.foe && !W.live(m.foe)) { m.foe = null; m.foeT = Math.min(m.foeT, 0.08); } if (m.foeT <= 0) { m.foeT = 0.25 + random() * 0.12; const f = findFoe(m, order === 'attack' ? T.attackReach + 15 : T.attackReach); if (f && !m.foe) { m.coverT = 0; if (hotT <= 0) talk(m, 'fight'); } m.foe = f; if (f) m.clear = W.pick.clear; }
    const f = m.foe; a.calm = (a.calm ?? 0) + dt; m.hp = a.hp; if (a.calm > T.regenWait && a.hp < T.hp) a.hp = Math.min(T.hp, a.hp + T.regen * dt);
    const dm = Math.hypot(me.x - a.x, me.z - a.z), suited = !!g.suit?.on; m.special -= dt; m.heavyT -= dt; m.hopT -= dt; m.avoidT = (m.avoidT || 0) - dt; a.low = m.low; if (suited !== !!m.boosted) boost(m);
    if (m.act) { special(m, dt); hotT = 4; return; }
    if (m.fetch > 0) { m.fetch -= dt; if (W.ride.gift && m.fetch <= 0) { own(m); return; } if (W.ride.gift) { go(m, W.ride.x, W.ride.z, 5.5, dt); return; } }
    if (m.aid) return helping(m, dt);
    if (m.roof && f) m.clear = m.foeT > 0.3 ? lineTo(a.x, a.y, a.z, f) : m.clear;
    // left behind while you fly: jump after you, over the roofs if need be
    if (suited && order !== 'hold' && m.hopT <= 0 && (dm > T.hop.from || Math.abs((me.y || 0) - a.y) > 3 && !me.flying) && !(f && m.clear && dm < 30)) { const to = landing(m); if (to) { hop(m, ...to); return; } }
    if (m.roof) {      // up there: shoot, and come down when it is over, too close or getting hot
      const d = f ? Math.hypot(f.x - a.x, f.z - a.z) : 0; if (f && m.fit.special === 'sniper') wield(m, 'sniper'); m.roofT = f && m.clear && a.hp > T.hp * 0.35 && dm < 60 ? 0 : (m.roofT || 0) + dt; if (f) { hotT = 4; draw(m, true); if (rocketFor(m, f)) { begin(m, f, 'launcher'); return; } combat.duel(a, f, dt, m.clear); if (m.clear) a.h = Math.atan2(f.x - a.x, f.z - a.z); } else { a.w.aim?.(false, 0); }
      if (m.roofT > 1.6 && !(suited && dm < T.hop.from) && m.hopT <= 0) { const p = foot(m); if (p) { m.roofT = 0; m.perchT = 9; wield(m, m.fit.main); hop(m, p[0], city.heightAt(p[0], p[1]), p[1], !suited); } } return;
    }
    if (f && !f.mark && order !== 'attack' && m.fit.special === 'sniper' && m.hopT <= 0 && (m.perchT = (m.perchT || 0) - dt) <= 0) { m.perchT = 2.5; const p = order === 'hold' ? null : perch(m, f); if (p) { draw(m, true); talk(m, 'roof'); hop(m, ...p, !suited); return; } }
    if (f && rocketFor(m, f)) { draw(m, true); begin(m, f, 'launcher'); return; }
    if (f && !(f.mark && f.kind !== 'car') && chance(m, f)) { if (m.fit.special === 'sniper') { if (m.weapon !== 'sniper') { draw(m, true); wield(m, 'sniper'); m.special = 0.5; } } else { draw(m, true); begin(m, f); return; } }
    if (m.weapon === 'sniper' && (!f || Math.hypot(f.x - a.x, f.z - a.z) < T.special.sniper.near - 3)) { wield(m, m.fit.main); m.special = T.special.sniper.rest; }
    if (f && m.weapon !== 'sniper') { const d = Math.hypot(f.x - a.x, f.z - a.z), short = m.fit.main === 'shotgun' ? 25 : m.fit.main === 'smg' ? 36 : 0; if (short) wield(m, d > short + (m.weapon === 'pistol' ? -2 : 1) ? 'pistol' : m.fit.main); }      // too far for this one: the pistol reaches further
    if (f && !(order !== 'hold' && order !== 'attack' && dm > 24)) {
      hotT = 4; draw(m, true); m.settled = false; if (random() < dt * 0.12) talk(m, 'fight');
      m.coverT -= dt; if (m.coverT <= 0) { m.coverT = 2.2 + random() * 1.6; findCover(m, f); }
      const d = Math.hypot(f.x - a.x, f.z - a.z), dc = Math.hypot(m.cx - a.x, m.cz - a.z);
      if (order === 'attack' && (d > 22 || !m.clear)) go(m, f.x, f.z, 5, dt); else if (dc > 0.4) go(m, m.cx, m.cz, 4.4, dt); else if (!m.clear && order !== 'hold') go(m, f.x, f.z, 3, dt);
      const line = friendInLine(m, f); m.blockT = line ? (m.blockT || 0) + dt : Math.max(0, (m.blockT || 0) - dt * 0.4); if ((line === 1 || W.heavy(f)) && m.blockT > 1.2) { m.foeT = 0; m.avoid = f; m.avoidT = 2; } m.blind = m.clear ? 0 : (m.blind || 0) + dt; if ((line || m.blind > 1.1) && a.speed < 0.1) { const s = (m.i % 2 ? 1 : -1) * ((m.blockT + m.blind) % 2.6 > 1.3 ? -1 : 1), t = Math.atan2(f.x - a.x, f.z - a.z) + s * 1.57; go(m, a.x + Math.sin(t) * 2, a.z + Math.cos(t) * 2, 2.6, dt); m.coverT = Math.min(m.coverT, 0.6); }      // somebody in the way: hold fire and step aside
      shoot(m, f, dt, m.clear && !line, m.cover && dc < 0.6); if (a.speed < 0.1 && m.clear) a.h = Math.atan2(f.x - a.x, f.z - a.z);
      const duck = m.cover && dc < 0.6 && a.speed < 0.1 && a.cool > 0.45 ? 1 : 0; m.low += (duck - m.low) * (1 - Math.exp(-dt * 9)); a.w.crouch?.(m.low);      // behind something: up to shoot, down again
    } else {
      if (m.low > 0.01) { m.low *= Math.exp(-dt * 9); a.w.crouch?.(m.low); }
      if (!f || !m.clear) { if (hotT <= 0) draw(m, false); a.aim = 0; a.w.aim?.(false, 0); }
      if (order === 'hold') { if (Math.hypot(m.hx - a.x, m.hz - a.z) > 0.8) go(m, m.hx, m.hz, 2.4, dt); }
      else follow(m, dt, n);
      if (f && m.clear) { hotT = 4; draw(m, true); shoot(m, f, dt, !friendInLine(m, f), false); }      // catching up, and shooting on the way
    }
    spread(m, dt); clearLane(m, dt);
    // hopelessly behind: arrive from somewhere you are not looking
    if (order !== 'hold' || dm > 160) { m.stuckT += dt; if (Math.hypot(a.x - m.lx, a.z - m.lz) > 1 || dm < 7) { m.lx = a.x; m.lz = a.z; m.stuckT = 0; } if ((dm > (suited ? 130 : T.warp) || (m.stuckT > 4 && dm > 9)) && outOfView()) { a.x = m.lx = spot.x; a.z = m.lz = spot.z; m.stuckT = 0; m.seeT = 0; if (order === 'hold') order = 'follow'; if (suited) { a.y = city.heightAt(a.x, a.z) + 22; hop(m, a.x, a.y - 22, a.z); } } }
  }
  // where a jump should end: near you, on the roof you stand on if it is flat, never in water or a wall
  function landing(m) {
    const a = m.a, d = Math.hypot(me.x - a.x, me.z - a.z), dir = Math.atan2(me.x - a.x, me.z - a.z), far = Math.min(T.hop.far, Math.max(0, d - 4 - m.i * 1.6)), want = me.flying ? 0 : me.y || 0; let best = null, bs = 1e9;
    for (let i = 0; i < 18; i++) { const t = dir + (random() - 0.5) * (i < 6 ? 0.3 : 1.6), r = far * (i < 6 ? 1 : 0.5 + random() * 0.6) + (d < 6 ? 2 + random() * 3 : 0), x = a.x + Math.sin(t) * r, z = a.z + Math.cos(t) * r, top = roofAt(x, z); let y; if (top > 2.5) { if (top > a.y + 34 || !flat(x, z, top)) continue; y = top; } else { if (city.isWater(x, z) || city.resolveCircle(x, z, 0.5).hit) continue; y = city.heightAt(x, z); }
      if (list.some((q) => q !== m && q.a?.active && Math.hypot((q.hop ? q.hop.x : q.a.x) - x, (q.hop ? q.hop.z : q.a.z) - z) < 1.4) || (!me.flying && Math.hypot(me.x - x, me.z - z) < 1.6)) continue; const left = Math.hypot(me.x - x, me.z - z); if (left > d - 1 && Math.abs(want - y) > Math.abs(want - a.y) - 1) continue; const s = left + Math.abs(want - y) * (d < 20 ? 1.4 : 0.2); if (s < bs) { bs = s; best = [x, y, z]; } }
    return best;
  }
  function foot(m) { const a = m.a; for (let r = 2; r < 26; r += 0.8) for (let i = 0; i < 12; i++) { const t = Math.atan2(me.x - a.x, me.z - a.z) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.52, x = a.x + Math.sin(t) * r, z = a.z + Math.cos(t) * r; if (roofAt(x, z) < 2.5 && !city.isWater(x, z) && !city.resolveCircle(x, z, 0.6).hit) return [x, z]; } return null; }

  /* ---------- you are down: whoever is nearest comes and pulls you up */
  let saveT = 0, savior = null, helpT = 0;
  function saving(dt) {
    if (me.inside || me.mode !== 'foot') return false; if (!savior) { let bd = 40; for (const m of list) if (m.on && m.state === 'with' && up(m) && !m.a.w.down && !m.hop) { const d = Math.hypot(m.a.x - me.x, m.a.z - me.z); if (d < bd) { bd = d; savior = m; } } if (!savior) return false; saveT = helpT = 0; savior.act = null; savior.hush = 0; bubbleT = 0; talk(savior, 'save', { force: true }); say(`${savior.first} is coming for you.`, 'good'); }
    saveT += dt; if (saveT > T.save || !up(savior) || savior.a.w.down) { savior = null; return false; } return true;
  }
  function save(m, dt) {
    const a = m.a, p = g.player.object3D.position, d = Math.hypot(me.x - a.x, me.z - a.z); if (m.roof) { if (!m.hop) { const q = foot(m); if (q) hop(m, q[0], city.heightAt(q[0], q[1]), q[1], !m.boosted); } return; } draw(m, false); a.w.aim?.(false, 0); if (d > 1.15) { go(m, me.x, me.z, 7, dt); return; } a.h = Math.atan2(me.x - a.x, me.z - a.z); m.low += (1 - m.low) * (1 - Math.exp(-dt * 8)); a.w.crouch?.(m.low); helpT += dt;
    if (helpT > 1.1) { savior = null; combat.revive(); combat.state.hp = 60; g.player.revive?.(); m.saved = (m.saved || 0) + 1; bubbleT = 0; talk(m, 'saved', { force: true }); say(`${m.first} got you back on your feet.`, 'good'); }
  }

  function update(dt, ctx, camera) {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.1); time += dt; bubbleT = Math.max(0, bubbleT); hotT -= dt;
    police.backup = list.reduce((n, m) => n + (m.on && m.state !== 'home'), 0);
    if (pressT >= 0 && !longDone && (pressT += dt) > T.hold) { longDone = true; if (list.some((m) => m.on)) dismiss(); }
    const jump = Math.hypot(ctx.x - me.px, ctx.z - me.pz); me.x = ctx.x; me.z = ctx.z; me.mode = ctx.mode; me.inside = g.places.inside; me.y = g.player.state.y; me.flying = !!g.flying(); if (ctx.mode === 'craft' && g.craft?.active) me.y = g.craft.active.state.y; me.high = me.y - city.heightAt(ctx.x, ctx.z); me.wet = city.isWater(ctx.x, ctx.z); me.hot = hotT > 0; if (!ctx.dead) savior = null;
    const vx = (ctx.x - me.px) / dt, vz = (ctx.z - me.pz) / dt; if (jump < 3) { const k = Math.min(1, dt * 7); me.vx += (vx - me.vx) * k; me.vz += (vz - me.vz) * k; } else me.vx = me.vz = 0; me.px = ctx.x; me.pz = ctx.z; me.speed = Math.hypot(me.vx, me.vz); if (me.speed > 0.7) me.h += wrap(Math.atan2(me.vx, me.vz) - me.h) * Math.min(1, dt * 4);
    if (jump > 20) trail.length = 0; const last = trail[trail.length - 1]; if (me.mode === 'foot' && !me.inside && (!last || Math.hypot(last.x - me.x, last.z - me.z) > 1.2)) { trail.push({ x: me.x, z: me.z }); if (trail.length > 70) trail.shift(); }
    for (const m of list) { m.hush -= dt; if (m.backT > 0 && (m.backT -= dt) <= 0) { m.backT = 0; say(`${m.first} is out of the clinic. "${m.lines.back[0]}"`, 'good'); } }
    drawBubble(dt, camera);

    if (me.inside) {
      driver(false); const H = g.places.home;
      if (H) { if (!atHome) homeIn(H); for (const m of list) if (m.state === 'home' && m.a) homeTick(m, H, dt); else if (!m.a && m.backT <= 0 && m.on) { atHome = false; } }
      return;
    }
    if (atHome) homeOut();
    W.update(dt); tendBar(dt); const Q = W.ride;

    const inCar = me.mode === 'car', craft = me.mode === 'craft', high = !inCar && !craft && !g.suit?.on && g.player.state.y - city.heightAt(me.x, me.z) > 4;
    if (inCar && me.was !== 'car') { let left = SEATS[car.type] ?? 3, told = false; for (const m of list) if (m.on && up(m) && (m.state === 'with' || m.state === 'coming')) { if (Math.hypot(m.a.x - me.x, m.a.z - me.z) < T.board && order !== 'hold' && left-- > 0) { m.state = 'board'; m.boardT = 0; } else if (left <= 0 && !told && order !== 'hold') { told = true; talk(m, 'full', { force: true }); } } }
    if (!inCar && me.was === 'car') { let n = 0; for (const m of list) if (m.state === 'ride') alight(m, n++); else if (m.state === 'board') m.state = 'with'; }
    me.was = me.mode; driver(inCar && !car.bike && g.game.view === 'third' && !ctx.dead && Math.abs(camera.position.x - car.state.x) < 40 && car.type !== 'tank', dt);

    // somebody has no seat, or you are off the ground: they bring their own
    const seated = SEATS[car.type] ?? 3, short = list.some((m) => m.on && m.state !== 'ride' && m.state !== 'down' && m.state !== 'leaving' && m.backT <= 0) && (seated < list.filter((m) => m.on).length || me.speed > 5), call0 = order !== 'hold' && !ctx.dead ? W.wants(dt, short) : ''; if (call0 && !(Q.gift && Q.phase === 'on' && call0 === 'car') && (Q.kind !== call0 || Q.phase === 'away')) W.start(call0);
    if (Q.kind && Q.phase === 'on' && !list.some((m) => m.state === 'own') && (Q.done || !call0 && W.clock > (Q.idle ||= W.clock + 3))) { if (Q.done) { say(Q.kind === 'boat' ? 'Your boat is here.' : 'Your ride is here.', 'good'); Q.done = false; } Q.idle = 0; W.stop(); } else if (list.some((m) => m.state === 'own')) Q.idle = 0;
    let n = 0;
    for (const m of list) {
      if (m.state === 'leaving') { const a = m.a; if (!up(m) || (m.leaveT -= dt) <= 0 || Math.hypot(a.x - me.x, a.z - me.z) > 40) { drop(m); m.state = 'off'; continue; } a.w.aim?.(false, 0); const t = Math.atan2(a.x - me.x, a.z - me.z); go(m, a.x + Math.sin(t) * 5, a.z + Math.cos(t) * 5, 3.4, dt); smoothTurn(m, dt); continue; }
      if (m.state === 'down') {
        const a = m.a; if (!a?.active) { hospital(m); continue; } m.downT -= dt; sendHelp(m); const near = !inCar && !craft && Math.hypot(a.x - me.x, a.z - me.z) < T.reviveReach; m.helpT = near ? m.helpT + dt : Math.max(0, m.helpT - dt * 2);
        if (m.helpT > T.reviveTime) { if (m.helper) m.helper.aid = m.helper = null; rise(m); }
        else if (m.downT <= 0 || Math.hypot(a.x - me.x, a.z - me.z) > 120) hospital(m); continue;
      }
      if (!m.on) continue; n++;
      if (m.state === 'own') { if (m.a?.active) riding(m, dt); else m.state = 'coming'; continue; }
      if (Q.phase === 'on' && Q.kind && !Q.gift && m.state !== 'ride' && (call0 === Q.kind || craft) && !(m.a?.w.down)) { const a = m.a, away = !a?.active || Math.hypot(a.x - me.x, a.z - me.z) > 20 || Math.hypot(Q.x - a.x, Q.z - a.z) < (Q.kind === 'car' && !(m.walkT > 5) ? 4 : 14) || craft; if (away && own(m)) { m.walkT = 0; riding(m, dt); continue; } if (Q.kind === 'car' && a && up(m) && m.state === 'with' && !m.hop && !m.roof && !a.w.down && Math.hypot(Q.x - a.x, Q.z - a.z) < 60) { m.walkT = (m.walkT || 0) + dt; a.w.aim?.(false, 0); go(m, Q.x, Q.z, 6.5, dt); smoothTurn(m, dt); continue; } }      // something in the way for five seconds: they get in from where they are
      if (craft || high && !up(m)) { if (m.a && m.state !== 'down') { drop(m); } m.state = 'coming'; m.wait = 1.2 + n * 0.6; continue; }
      if (m.state === 'ride') { if (!inCar) { alight(m, n); continue; } const a = m.a; if (!a?.active) { m.state = 'coming'; m.wait = 2; continue; }
        const f = gunner(m, dt, car.state.h, false);
        a.w.object3D.visible = true; wheel.put(a.w, m.seat, m.turn, dt); a.x = a.w.object3D.position.x; a.z = a.w.object3D.position.z; a.y = seatY() - 0.35; if (f) combat.duel(a, f, dt, m.clear); continue; }
      if (!m.a || !m.a.active) {      // on the way: they turn up a moment later, from out of sight
        m.state = 'coming'; m.wait = (m.wait ?? 0) - dt; if (m.wait > 0) continue; if (inCar && me.speed > 3) continue;
        if (!outOfView()) { m.wait = 0.7; continue; } if (!body(m, spot.x, spot.z)) { m.wait = 2; continue; } m.a.h = m.h = Math.atan2(me.x - spot.x, me.z - spot.z); m.arrive = true; m.state = 'with'; if (inCar) { m.state = 'board'; m.boardT = 0; } continue;
      }
      if (m.state === 'coming') m.state = 'with';
      const a = m.a; if (a.w.down) { a.calm = 0; a.fly = null; m.hop = null; m.roof = false; m.act = null; continue; }
      m.air += ((m.hop ? 1 : 0) - m.air) * (1 - Math.exp(-dt * 10)); if (m.hop) { flyOn(m, dt); continue; } if (savior === m && ctx.dead) { save(m, dt); smoothTurn(m, dt); continue; }
      if (m.state === 'board' && m.roof) { const q = foot(m); if (q) hop(m, q[0], city.heightAt(q[0], q[1]), q[1], !m.boosted); continue; }
      if (m.state === 'board') {
        m.boardT += dt; const side = -1, s = Math.sin(car.state.h), c = Math.cos(car.state.h), dx = car.state.x + side * 1.6 * c, dz = car.state.z - side * 1.6 * s, d = Math.hypot(dx - a.x, dz - a.z), dc = Math.hypot(car.state.x - a.x, car.state.z - a.z); draw(m, false); a.w.aim?.(false, 0);
        if (d < 1 || dc < 2.1 || (m.boardT > 2 && dc < 3.4) || (m.boardT > T.boardTime && dc < T.board) || (me.speed > 4 && dc < 9)) { if (board(m)) { if (random() < 0.6) talk(m, 'car'); } else { m.state = 'with'; } continue; }
        if (me.speed > 6) { m.state = 'with'; continue; } go(m, dx, dz, 6.5, dt); smoothTurn(m, dt); continue;
      }
      if (inCar && order !== 'hold') {      // no seat, or left behind: wait where the camera is not, join again when you stop
        const dc = Math.hypot(a.x - me.x, a.z - me.z); if (dc > T.warpCar) { drop(m); m.state = 'coming'; m.wait = 2; continue; }
        const free = (SEATS[car.type] ?? 3) - list.filter((q) => q.state === 'ride' || q.state === 'board').length; if (free > 0 && me.speed < 2 && dc < T.board) { m.state = 'board'; m.boardT = 0; }
      }
      mind(m, n - 1, dt); smoothTurn(m, dt); if (m.arrive && m.a && Math.hypot(a.x - me.x, a.z - me.z) < 6) { m.arrive = false; talk(m, 'here'); }
    }
    idleT -= dt; if (idleT <= 0) idleT = 40 + random() * 30;
  }
  function smoothTurn(m, dt) { const a = m.a; if (!a) return; m.h += wrap(a.h - m.h) * (1 - Math.exp(-dt * (m.foe ? 18 : 9))); a.h = m.h; }

  jobs.extra('crew', () => ({ on: list.filter((m) => m.on).map((m) => m.id), order, fits: Object.fromEntries(list.map((m) => [m.id, m.fit])), away: Object.fromEntries(list.filter((m) => m.backT > 0).map((m) => [m.id, Math.ceil(m.backT)])) }), (o) => {
    if (!o || typeof o !== 'object') return; if (NAMES[o.order]) order = o.order === 'hold' ? 'follow' : o.order;
    for (const m of list) { const f = o.fits?.[m.id]; if (f) { if (OUTFITS[f.outfit]) m.fit.outfit = f.outfit; if (MAINS.includes(f.main)) m.fit.main = f.main; if (SPECIALS.includes(f.special)) m.fit.special = f.special; m.weapon = m.fit.main; } const b = o.away?.[m.id]; m.backT = Number.isFinite(b) ? clamp(b, 0, T.away) : 0; if (Array.isArray(o.on) && o.on.includes(m.id) && !m.backT) { m.on = m.geared = true; m.state = 'coming'; m.wait = 1.5 + m.i * 0.6; } }
  });
  return { list, equip, saving, wheel, get double() { return double; }, /** passengers a type takes */ seats: (type) => SEATS[type] ?? 3, outfits: OUTFITS, mains: MAINS, specials: SPECIALS, /** memory the outfits take */ get bytes() { return list.reduce((t, m) => t + (m.size || 0) + (m.extra || 0), 0); }, hop, perch, war: W, call, dismiss, setOrder, tap, press, release, cancel, update, bubble, bubbleHide() { bubbleT = 0; el.style.opacity = 0; }, get order() { return order; }, get count() { return list.filter((m) => m.on).length; }, orders: NAMES, get text() { return bubbleFor ? el.textContent : ''; },
    status: (m) => (m.backT > 0 ? `At the clinic, ${Math.ceil(m.backT)} s` : m.state === 'down' ? 'Down. Go and help.' : !m.on ? 'At home' : m.state === 'ride' ? 'In the car' : m.state === 'own' ? { car: 'In their own car', heli: 'In their helicopter', boat: 'In their boat' }[W.ride.kind] || 'With you' : m.state === 'coming' ? 'On the way' : `With you, ${Math.round(clamp((m.a?.hp ?? m.hp) / T.hp, 0, 1) * 100)}%`) };
}
