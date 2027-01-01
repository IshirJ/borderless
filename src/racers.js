// RACERS - laps, rivals, ghosts and records. Time is taken between frames, so a lap does not depend on the frame rate.
import * as THREE from 'three';
import { FLEET, streetGeometry } from './fleet.js'; import { RACE_FLEET } from './racefleet.js';
import { HANDLING, SPECIAL, createCarPhysics } from './physics.js';
import { STRAIGHT, hash, pace, smooth } from './racetracks.js';

const G = 9.81, TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), SPLITS = 48, RATE = .1;
export const clock = (t) => (t === null || t === undefined || !Number.isFinite(t) ? '--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`);

/* ---------- the cars that belong here: one list, read from the fleet, so new ones appear by themselves */
export const CLASSES = { super: 'Supercars', sports: 'Sports cars', formula: 'Open wheel', kart: 'Karts', other: 'Everything else' };
const GROUP = { supercar: 'super', sports: 'sports', single: 'formula', kart: 'kart' }, KNOWN = new Map(RACE_FLEET.map((r) => [FLEET[r.id], GROUP[r.group]]));
const classOf = (F) => { const c = F.cls.toLowerCase(); return KNOWN.get(F) || (/saloon|sedan|taxi|police|van|truck/.test(c) ? 'other' : /kart/.test(c) ? 'kart' : /single|formula|open.?wheel/.test(c) ? 'formula' : /super|hyper|prototype/.test(c) ? 'super' : /sport|tour|muscle|rally|rod|coup|roadster|track/.test(c) ? 'sports' : 'other'); };
export const garage = () => Object.entries(FLEET).filter(([, F]) => !F.bike).map(([id, F]) => ({ id, name: F.name, cls: F.cls, kind: classOf(F) })).sort((a, b) => Object.keys(CLASSES).indexOf(a.kind) - Object.keys(CLASSES).indexOf(b.kind) || a.name.localeCompare(b.name));
const known = {};
/** what a car can do. The sprint is driven once, unseen, with the real physics */
export function statsOf(type) {
  if (known[type]) return known[type]; const T = HANDLING[type] || SPECIAL[type] || HANDLING.coupe, power = T.torque * T.redline * TAU / 60 * .80;      // watts
  return known[type] = { table: T, power, hp: Math.round(power / 745.7 / 10) * 10, top: Math.round(T.top * 3.6), grip: T.grip, mass: T.mass, _t: 0, get sprint() { if (this._t) return this._t; const F = FLEET[type], W = F?.wheels, p = createCarPhysics({ type, ...(F && { halfL: F.size.z / 2, halfW: F.size.x / 2 }), ...(W && { front: W.f, rear: W.b, track: W.x * 2, wheelRadius: W.r }) }), go = { throttle: 1, steer: 0, handbrake: false }; p.reset(0, 0, 0); let t = 0; for (; t < 40 && p.state.speed < 100 / 3.6; t += 1 / 60) p.step(1 / 60, go, null); return this._t = t; },
    pace: { grip: T.grip * 1.02, brake: Math.min(T.brake * .92, T.grip * 1.12), pull: Math.min(T.grip * G * (T.front > .2 && T.front < .8 ? 1 : .68), power / T.mass / 9), power: power * .82 / T.mass, drag: .6 * T.cda / T.mass, down: .3 / (T.mass * G), top: T.top } };
}

export function createRacing({ plan, built, car, life, say, audio, scene, S, mobile }) {
  const save = { cars: {}, laps: {}, last: '' }, st = car.state, Q = { T: null, i: 0, j: 0, f: 0, s: 0, d: 0 }; let session = null, auto = false, V = null, ghost = null;
  const mine = (type = car.type) => save.cars[type] ||= {};

  /* ---------- the straight: a run begins whenever you pull away from rest */
  const MARKS = [['t100', 100 / 3.6], ['t200', 200 / 3.6], ['t300', 300 / 3.6]], LONG = [['quarter', 402.336], ['mile', 1609.344]];
  const run = { live: false, t: 0, d: 0, top: 0, v: 0, t100: 0, t200: 0, t300: 0, quarter: 0, mile: 0, fresh: '', reset() { Object.assign(run, { live: false, t: 0, d: 0, top: 0, v: 0, t100: 0, t200: 0, t300: 0, quarter: 0, mile: 0, was: S.driven }); }, was: 0 };
  function best(key, v, more = false) { const M = mine(); if (M[key] === undefined || (more ? v > M[key] : v < M[key])) { M[key] = v; run.fresh = key; return true; } return false; }
  function straight(dt) {
    const dd = S.driven - run.was, v = Math.max(Math.abs(st.speed), dd / dt < 3 ? 0 : dd / dt * .5); run.was = S.driven;
    if (v < .4) { if (run.live && run.d > 30) run.live = false; if (!run.live) { run.t = run.d = 0; run.v = v; return; } } if (!run.live) { run.live = true; run.t = run.d = run.top = run.t100 = run.t200 = run.t300 = run.quarter = run.mile = 0; run.v = 0; }
    const t0 = run.t, d0 = run.d; run.t += dt; run.d += dd; if (v > run.top) { run.top = v; best('top', v * 3.6, true); } best('far', S.at / 1000, true);
    for (const [k, w] of MARKS) if (!run[k] && v >= w) { run[k] = t0 + dt * (w - run.v) / Math.max(1e-6, v - run.v); best(k, run[k]); } for (const [k, w] of LONG) if (!run[k] && run.d >= w) { run[k] = t0 + dt * (w - d0) / Math.max(1e-6, dd); best(k, run[k]); } run.v = v;
  }

  /* ---------- a lap */
  const rivals = [], traffic = [], COATS = ['#c23b28', '#e2a52a', '#1f5f8a', '#e8e2d4', '#2f6b4f', '#5a3a6a'];
  const choice = (kind) => { const own = classOf(FLEET[car.type]), all = garage().filter((c) => c.kind !== 'other' && c.kind !== 'kart'), same = all.filter((c) => c.kind === own || c.kind === kind); return same.length ? same : all; };

  /* ---------- company: other cars come only when you ask for them, and go when you say so. On a circuit they lap ahead of you, on the straight they drive beside you */
  const lanes = [], beside = []; let gone = 0;
  function company(on) {
    if (!on) { const had = rivals.length + lanes.length; if (session?.kind === 'open') stop(); clearLanes(); if (had) say('The track is yours again.'); return false; }
    if (S.on) { clearLanes(); const pick = choice('super'), dir = S.look; for (let k = 0; k < 4; k++) { const id = pick[Math.floor(hash(k + 3, S.at) * pick.length) % pick.length].id, at = clamp(S.at + dir * (24 + k * 17), 30, STRAIGHT.total - 30), h = life.spawnCar({ type: id, x: 0, z: 0, h: 0 }); if (!h) continue; const o = h.car || h; o.color = COATS[k]; o.moving = false; o.path = null; const r = { h, c: o, at, z: [-8, 8, -4, 4][k], lane: [-8, 8, -4, 4][k], v: Math.abs(st.speed) * .9, w: 0, k, t: k * 2.1, px: null }; r.px = Object.create(o, { x: { get: () => o.x + S.off, set() {} }, loose: { value: null, writable: true } }); lanes.push(r); beside.push(r.px); } placeLanes(0); say('Rivals are on the road. Send them away whenever you like.'); return lanes.length > 0; }
    const P = plan(), q = P.on(st.x, st.z, Q); if (!q.T || Math.abs(q.d) > 45) return false; const T = q.T, s0 = q.s, i0 = q.i; stop(); const me = statsOf(car.type); V = pace(T, me.pace);
    session = { T, id: T.id, kind: 'open', type: car.type, laps: 0, lap: 1, t: 0, total: 0, s: s0, prog: s0 - T.L, phase: 'run', goT: 99, warm: true, wait: 0, lit: 0, hold: 0, sector: 0, sect: [], splits: new Float32Array(SPLITS + 1), delta: null, last: null, times: [], off: 0, wrong: 0, place: 0, of: 0, rec: [], recT: 0, result: null, idx: i0, away: 0 };
    const pick = choice(T.kind); for (let k = 0; k < 5; k++) { const c = pick[Math.floor(hash(k + 2, T.L + s0) * pick.length) % pick.length], ahead = 45 + k * 30, d = (k & 1 ? -1 : 1) * T.half * .3, p = P.spot(T, s0 + ahead, d), h = life.spawnCar({ type: c.id, x: p.x, z: p.z, h: p.h }); if (!h) continue; const o = h.car || h; o.color = COATS[k]; o.moving = false; o.path = null; o.lift = p.y; rivals.push(rival(k, h, o, (s0 + ahead) % T.L, session.prog + ahead, d, p.i, T, c.id, me)); rivals[rivals.length - 1].v = 14; traffic.push(o); }
    say('Rivals are on the track. Send them away whenever you like.'); return rivals.length > 0;
  }
  const rival = (k, h, o, s, prog, d, i, T, id, me) => ({ h, c: o, name: NAMES[k], s, prog, d, v: 0, w: 0, yaw: 0, spin: 0, skill: .915 - k * .014, bias: (hash(k, 4) - .5) * 1.2, V: pace(T, { ...statsOf(id).pace, ...level(statsOf(id).pace, me.pace) }), P: statsOf(id).pace, done: 0, react: .12 + hash(k, 9) * .3, idx: i, pass: 0, acc: 0, late: 0 });
  function clearLanes() { for (const r of lanes) r.h.remove(); lanes.length = beside.length = 0; }
  /** the ones beside you on the straight: each keeps to a lane, at about your speed whatever it is, some quicker, some slower, and makes room */
  function placeLanes(dt) {
    const dir = S.look, me = Math.abs(st.speed), y = st.z - STRAIGHT.z; for (const r of lanes) {
      const L = r.px.loose; if (L) { r.v = Math.max(0, (L.vx || 0) * dir); r.w = L.vz || 0; r.px.loose = null; } r.t += dt; let gap = (r.at - S.at) * dir; if (Math.abs(gap) > 700) { gap = gap > 0 ? 320 : -320; r.at = S.at + dir * gap; r.v = me; }
      const want = Math.max(24, me) * (1 + .05 * Math.sin(r.t * .23 + r.k * 1.9) - clamp((gap - 30) / 420, -.3, .3)); r.v += clamp(want - r.v, -(9 + r.v * .1) * dt, (7 + r.v * .09) * dt); r.at = clamp(r.at + dir * r.v * dt, 20, STRAIGHT.total - 20); gap = (r.at - S.at) * dir; let aim = r.lane; if (Math.abs(gap) < 9 + Math.max(0, r.v - me) * 1.2 && Math.abs(y - r.z) < 3.4) { aim = r.z > y ? y + 4 : y - 4; if (Math.abs(aim) > 10) aim = y - Math.sign(aim) * 4; if (gap < 0 && gap > -12) r.v = Math.min(r.v, me - .5); }
      r.w += clamp(clamp((aim - r.z) * 1.1, -4, 4) - r.w, -9 * dt, 9 * dt); r.z = clamp(r.z + r.w * dt, -10.6, 10.6); const c = r.c; c.x = STRAIGHT.x0 + r.at - S.shift; c.z = STRAIGHT.z + r.z; c.h = dir * Math.PI / 2 - dir * Math.atan2(r.w, Math.max(r.v, 8)) ; c.v = r.v; c.lift = plan().height(c.x, c.z); c.moving = false; c.braking = false; }
  }
  /** kind: 'time' (alone, with your ghost) or 'race' (rivals, a number of laps) */
  function start(id, kind = 'time') {
    stop(); const T = plan().byId[id], n = kind === 'race' ? 5 : 0, type = car.type, me = statsOf(type); V = pace(T, me.pace); plan().shut.T = T;
    session = { T, id, kind, type, laps: kind === 'race' ? T.laps : 0, lap: 1, t: 0, total: 0, s: 0, prog: 0, phase: 'lights', wait: 1.2, lit: 0, hold: .5 + Math.random() * 1.1, sector: 0, sect: [], splits: new Float32Array(SPLITS + 1), delta: null, last: null, times: [], off: 0, wrong: 0, place: n + 1, of: n + 1, rec: [], recT: 0, result: null, idx: 0 };
    const spot = (k) => { const s = -(4 + 8 * k) - 2.5, q = plan().spot(T, s, (k % 2 < .5 ? 1 : -1) * T.half * .42); q.s = s; return q; }, p = spot(n); car.setPose(p.x, p.z, p.h); session.s = p.s; session.prog = p.s; session.idx = p.i;
    if (n) { const kind0 = classOf(FLEET[type]), all = garage().filter((c) => c.kind !== 'other' && c.kind !== 'kart'), same = all.filter((c) => c.kind === kind0 || c.kind === T.kind), pick = same.length ? same : all, coats = COATS;
      for (let k = 0; k < n; k++) { const c = pick[Math.floor(hash(k + 1, T.L) * pick.length) % pick.length], q = spot(k), h = life.spawnCar({ type: c.id, x: q.x, z: q.z, h: q.h }); if (!h) continue; const o = h.car || h; o.color = coats[k]; o.moving = false; o.path = null; o.v = 0; o.lift = q.y;
        rivals.push(rival(k, h, o, q.s, q.s, (k % 2 < .5 ? 1 : -1) * T.half * .42, q.i, T, c.id, me)); traffic.push(o); } session.of = rivals.length + 1; session.place = session.of; }
    showGhost(); lights(0); return p;
  }
  // rivals in another class of car are brought near your own, so it is a race and not a parade
  const level = (a, b) => ({ grip: a.grip * .35 + b.grip * .65, brake: a.brake * .35 + b.brake * .65, power: a.power * .35 + b.power * .65, pull: a.pull * .35 + b.pull * .65, top: a.top * .35 + b.top * .65 });
  const NAMES = ['Okonkwo', 'Varga', 'Lindqvist', 'Tamura', 'Baptista', 'Rourke'];
  function stop() { clearLanes(); for (const r of rivals) r.h.remove(); rivals.length = traffic.length = 0; if (session) { lights(-1); plan().shut.T = null; } session = null; ghost && (ghost.mesh.visible = false); }

  const RED = [6, .12, .06], GREEN = [.2, 5, .8], OFF = [.03, .03, .032];
  function lights(k) { const T = session?.T, m = T && built()?.lights[T.id]; if (!m) return; const a = m.geometry.attributes.color; if (m.userData.k === k) return; m.userData.k = k; if (!m.userData.f) { m.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(a.count * 3), 3)); m.userData.f = true; } const A = m.geometry.attributes.color; for (let i = 0; i < A.count; i++) { const pair = Math.floor(i / 8), c = k === 9 ? GREEN : pair < k ? RED : OFF; A.setXYZ(i, c[0], c[1], c[2]); } A.needsUpdate = true; }

  /* ---------- ghosts: the best lap on each circuit, ten places a second, kept small */
  const key = (id) => 'lowtide.ghost.' + id, pack = (a) => { const u = new Uint8Array(Int16Array.from(a).buffer); let t = ''; for (let i = 0; i < u.length; i++) t += String.fromCharCode(u[i]); return btoa(t); }, unpack = (b) => { const t = atob(b), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Int16Array(u.buffer); };
  function showGhost() {
    if (ghost) { ghost.mesh.removeFromParent(); ghost.mesh.geometry.dispose(); ghost.mesh.material.dispose(); ghost = null; } if (!session || session.kind !== 'time') return; let o = null; try { o = JSON.parse(localStorage.getItem(key(session.id))); } catch { /* none */ } if (!o || !FLEET[o.car]) return;
    const geo = streetGeometry(Object.entries((FLEET[o.car].build?.('far') || FLEET.gt.build('far')).geo)), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#7fe3ea', transparent: true, opacity: .26, depthWrite: false })); m.name = 'race ghost'; m.visible = false; m.renderOrder = 5; scene.add(m); ghost = { mesh: m, p: unpack(o.p), t: o.t, car: o.car, splits: o.splits };
  }
  function moveGhost() { if (!ghost) return; const s = session, k = s.t / RATE, i = Math.floor(k), n = ghost.p.length / 3 - 1, on = s.phase === 'run' && i < n; ghost.mesh.visible = on; if (!on) return; const p = ghost.p, f = k - i, a = i * 3, b = a + 3, x = (p[a] + (p[b] - p[a]) * f) / 20 + 7000, z = (p[a + 1] + (p[b + 1] - p[a + 1]) * f) / 20 + 2400, h0 = p[a + 2] / 5000, dh = Math.atan2(Math.sin(p[b + 2] / 5000 - h0), Math.cos(p[b + 2] / 5000 - h0)); ghost.mesh.position.set(x, plan().height(x, z), z); ghost.mesh.rotation.y = h0 + dh * f; const near = Math.hypot(x - st.x, z - st.z); ghost.mesh.material.opacity = .26 * smooth(2.5, 9, near); }

  function finishLap(t) {
    const s = session, L = save.laps[s.id] ||= {}, rec = L[s.type], all = Object.values(L).reduce((a, b) => Math.min(a, b.t), 1e9); s.last = t; s.times.push(t); s.sect.push(t); const legs = [s.sect[0], s.sect[1] - s.sect[0], t - s.sect[1]];
    s.better = !rec || t < rec.t; if (s.better) L[s.type] = { t, legs }; if (t < all) { try { localStorage.setItem(key(s.id), JSON.stringify({ t, car: s.type, p: pack(s.rec), splits: Array.from(s.splits) })); } catch { /* no room: play on */ } if (s.kind === 'time') { showGhost(); } } save.last = s.id; onSave(); audio.click?.();
    say(s.better ? `Best lap: ${clock(t)}` : `Lap: ${clock(t)}`, s.better ? 'good' : ''); s.sector = 0; s.sect = []; s.rec = []; s.recT = 0; s.splits = new Float32Array(SPLITS + 1); s.delta = null;
  }
  let onSave = () => {};

  function update(dt, x, z, inCar) {
    if (S.on && inCar) { if (session) stop(); straight(dt); if (lanes.length) { placeLanes(dt); gone = 0; } return false; } if (lanes.length && (gone += dt) > 3) clearLanes(); if (!session) { run.live = false; return false; }
    const s = session, T = s.T, P = plan(); if (!inCar || Math.abs(x - 7000) > 1400 || Math.abs(z - 2400) > 1400) { stop(); return false; }
    if (s.phase === 'lights') {
      if ((s.wait -= dt) > 0) return true; if (s.lit < 5) { s.lit++; s.wait = .85; lights(s.lit); audio.click?.(); if (s.lit === 5) s.wait = s.hold + .85; return true; }
      s.phase = 'run'; lights(9); audio.door?.(true); say('Go', 'good'); s.goT = 0; s.t = 0; return false;
    }
    s.goT += dt; if (s.goT > 3 && s.goT - dt <= 3) lights(0);
    P.along(T, st.x, st.z, s.idx, 14, Q); if (Math.abs(Q.d) > 45) P.along(T, st.x, st.z, Q.i, T.n >> 1, Q); s.idx = Q.i;
    let ds = Q.s - s.s; ds -= Math.round(ds / T.L) * T.L; const was = s.prog; s.prog += ds; s.s = Q.s; s.t += dt; if (s.phase === 'run') s.total += dt; const forward = Math.sin(st.h) * T.S[Q.i] + Math.cos(st.h) * T.C[Q.i]; s.wrong = forward < -.3 && st.speed > 3 ? s.wrong + dt : 0; s.off = Math.abs(Q.d) > T.half + 1.6 ? s.off + dt : 0; s.d = Q.d;
    if (s.kind === 'open') { s.away = Math.abs(Q.d) > 60 ? s.away + dt : 0; if (s.away > 6) { stop(); say('You left the track. The rivals went home.'); return false; } }
    const base = (s.lap - 1) * T.L, cross = (at) => was < at && s.prog >= at ? s.t - dt * (s.prog - at) / Math.max(1e-6, ds) : -1;
    if (s.warm) { const t = cross(0); if (t >= 0) { s.warm = false; s.t -= t; s.rec = []; s.recT = 0; } }
    else if (s.phase === 'run') {
      while (s.recT <= s.t && s.rec.length < 12000) { s.rec.push(Math.round((st.x - 7000) * 20), Math.round((st.z - 2400) * 20), Math.round(Math.atan2(Math.sin(st.h), Math.cos(st.h)) * 5000)); s.recT += RATE; }
      const k = Math.floor((s.prog - base) / T.L * SPLITS); if (k > 0 && k <= SPLITS && !s.splits[k]) { const t = cross(base + k * T.L / SPLITS); s.splits[k] = t > 0 ? t : s.t; if (ghost?.splits?.[k]) s.delta = s.splits[k] - ghost.splits[k]; }
      if (s.sector < 2) { const t = cross(base + T.L * (s.sector + 1) / 3); if (t > 0) { s.sect.push(t); s.sector++; } }
      else { const t = cross(base + T.L); if (t > 0) { const over = s.t - t; finishLap(t); s.t = over; s.lap++; if (s.laps && s.lap > s.laps) { s.phase = 'done'; s.result = table(s.total - over); s.after = 0; } } }
    } else if ((s.after += dt) > 1.6 && !s.shown) { s.shown = true; api.onResult?.(s.result, s); }
    for (let i = 0; i < rivals.length; i++) drive(rivals[i], dt, T, s); if (rivals.length) { let p = 1; for (const r of rivals) if (r.prog > s.prog) p++; if (s.phase === 'run') s.place = p; } moveGhost(); return false;
  }
  function table(mineT) { const s = session, end = s.laps * s.T.L, rows = rivals.map((r) => ({ name: r.name, car: FLEET[r.c.type]?.name || '', t: r.done || mineT + Math.max(.05, (end - r.prog) / Math.max(22, r.V.time ? s.T.L / r.V.time * r.skill : 40)) })); rows.push({ name: 'You', me: true, car: FLEET[s.type].name, t: mineT }); rows.sort((a, b) => a.t - b.t); s.place = rows.findIndex((r) => r.me) + 1; return rows; }

  /* ---------- a rival: follows the best line at the speed its car can hold, looks for room to pass, gives you room beside it, and takes knocks */
  function drive(r, dt, T, s) {
    const P = plan(), c = r.c, n = T.n, L = c.loose; if (L) { const S0 = T.S[r.idx], C0 = T.C[r.idx]; P.along(T, c.x, c.z, r.idx, 8, Q); let d = Q.s - r.s; d -= Math.round(d / T.L) * T.L; r.prog += d; r.s = Q.s; r.d = Q.d; r.v = Math.max(0, L.vx * S0 + L.vz * C0); r.w = clamp(L.vx * C0 - L.vz * S0, -9, 9); r.spin = clamp(L.r, -2, 2); c.loose = null; }
    if (s.goT < r.react) return; const f = ((r.s % T.L) + T.L) % T.L / T.ds, i = Math.floor(f) % n, j = (i + 1) % n, k = f - Math.floor(f); r.idx = i; const gap = s.prog - r.prog, band = s.phase === 'run' ? clamp(gap / 300, -.06, .07) : -.12; let want = (r.V.V[i] + (r.V.V[j] - r.V.V[i]) * k) * (r.skill + band), aim = T.line[i] + (T.line[j] - T.line[i]) * k + r.bias, room = T.half - 1.25;
    const look = 7 + r.v * .55; let near = null, nd = look; const see = (prog, d, v) => { let q = prog - r.prog; q -= Math.round(q / T.L) * T.L; if (q > -5.2 && q < 5.2 && Math.abs(d - r.d) < 3.1) aim = d > r.d ? Math.min(aim, d - 2.5) : Math.max(aim, d + 2.5); if (q > 4.4 && q < nd && Math.abs(d - r.d) < 2.15) { nd = q; near = seen; seen.d = d; seen.v = v; } };
    for (const o of rivals) if (o !== r) see(o.prog, o.d, o.v); see(s.prog, s.d ?? 0, st.speed);
    if (near && near.v < want) { if (r.pass === 0) r.pass = near.d > aim - .2 ? -1 : 1; aim = near.d + r.pass * 2.7; if (Math.abs(aim) > room) { r.pass = -r.pass; aim = near.d + r.pass * 2.7; } if (nd < 9 + (r.v - near.v) * 1.1) want = Math.min(want, near.v + (nd - 6) * .9); r.late = 1; } else if ((r.late -= dt) < 0) r.pass = 0;
    aim = clamp(aim, -room, room); if (Math.abs(r.d) > T.half) want = Math.min(want, 28);
    const pull = Math.min(r.P.pull, r.P.power / Math.max(r.v, 5)) * 1.05, a = clamp((want - r.v) * 4, -r.P.brake * G, pull); r.v = Math.max(0, r.v + a * dt); r.acc += (a - r.acc) * Math.min(1, dt * 7);
    const side = clamp((aim - r.d) * 1.5, -1, 1) * Math.min(5.5, .6 + r.v * .11); r.w += clamp(side - r.w, -9 * dt, 9 * dt); r.d += r.w * dt; const wall = P.pick(T.B[r.d > 0 ? 0 : 1], { i, j, f: k }) - 1.4; if (Math.abs(r.d) > wall) { r.d = Math.sign(r.d) * wall; r.w *= -.2; r.v *= .985; }
    const step = r.v * dt / Math.max(.5, 1 - T.K[i] * r.d); r.s += step; r.prog += step; if (r.s >= T.L) r.s -= T.L; if (!r.done && r.prog >= (s.laps || 99) * T.L) r.done = s.total;
    r.spin += (-r.yaw * 14 - r.spin * 5) * dt; r.yaw = clamp(r.yaw + r.spin * dt, -.9, .9);
    const q = P.spot(T, r.s, r.d), y = P.height(q.x, q.z), y2 = P.height(q.x + Math.sin(q.h) * 1.4, q.z + Math.cos(q.h) * 1.4), lat = r.v * r.v * T.K[i]; c.x = q.x; c.z = q.z; c.h = q.h + r.yaw + Math.atan2(r.w, Math.max(r.v, 6)); c.v = r.v; c.lift = y; c.sag ||= [0, 0]; c.sag[0] = clamp(lat * .0025, -.05, .05); c.sag[1] = clamp(-r.acc * .0025, -.03, .03) - Math.atan((y2 - y) / 1.4); c.moving = false; c.braking = a < -3;
  }
  const seen = { d: 0, v: 0 };

  /* ---------- a plain driver for the tests and for watching: aims at a point ahead on the best line */
  function pilot(c) {
    const s = session; if (!s || s.phase === 'lights') return; const T = s.T, P = plan(); P.along(T, st.x, st.z, s.idx, 14, Q); const v = Math.max(st.speed, 0), ahead = 7 + v * .34, k = Math.round((Q.s + ahead) / T.ds) % T.n, x = T.X[k] + T.C[k] * T.line[k], z = T.Z[k] - T.S[k] * T.line[k], e = Math.atan2(Math.sin(Math.atan2(x - st.x, z - st.z) - st.h), Math.cos(Math.atan2(x - st.x, z - st.z) - st.h)), i = Math.round((Q.s + v * .12) / T.ds) % T.n, want = V.V[i] * .93;
    c.steer = clamp(-e * (3.2 + 30 / (8 + v)), -1, 1); c.throttle = v < want ? clamp((want - v) * .6, .1, 1) : clamp((want - v) * .35, -1, 0); c.handbrake = false; c.boost = false; s.stuck = Math.abs(st.speed) < 1.5 && s.t > 3 ? (s.stuck || 0) + 1 : 0; if (s.stuck > 150) { s.stuck = 0; rescue(); }
  }
  /** back on the road where you left it */
  function rescue() { const s = session; if (!s || s.phase === 'lights') return null; const q = plan().spot(s.T, s.s, 0); car.setPose(q.x, q.z, q.h); return q; }
  const api = { start, stop, company, lanes, /** another car under you while rivals lap: the lap starts afresh */ changed() { if (session?.kind === 'open') { session.type = car.type; V = pace(session.T, statsOf(car.type).pace); session.warm = true; session.prog = session.s - session.T.L; session.lap = 1; session.sect = []; session.sector = 0; session.splits.fill(0); session.delta = null; } }, get open() { return session?.kind === 'open'; }, get busy() { return !!session && session.kind !== 'open'; }, get withCompany() { return lanes.length > 0 || session?.kind === 'open'; }, get beside() { return lanes.length ? beside : null; }, update, pilot, rescue, run, save, statsOf, rivals, get ghost() { return ghost; }, get session() { return session; }, get active() { return !!session; }, get held() { return session?.phase === 'lights'; }, get traffic() { return traffic.length ? traffic : null; }, get auto() { return auto; }, set auto(v) { auto = !!v; }, set onSave(f) { onSave = f; },
    restore(o) { if (o && typeof o === 'object') { Object.assign(save.cars, o.cars); Object.assign(save.laps, o.laps); save.last = o.last || ''; save.car = o.car; } }, onResult: null, clearGhost(id) { try { localStorage.removeItem(key(id)); } catch { /* same */ } } };
  return api;
}
export const LENGTH = STRAIGHT.total;
