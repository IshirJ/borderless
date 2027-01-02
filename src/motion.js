// MOTION - how a powered body moves between ground and air without a snap. The suit, the heroes and anyone else with a poser use the same one.
// Three layers, each frame:
//   1. the pose asked for: arms, legs, back and how low the hips are, every number on a critically damped spring, so speed never jumps;
//   2. bones: whenever the pose underneath changes all at once (walking to flying, flying to landing), the difference is kept as an offset with the speed the bone already had, and let go smoothly. This can start again halfway through itself;
//   3. feet: on the ground they stay where they landed, then step under the body; the knees and hips take up the fall.
import * as THREE from 'three';
const T = {
  rate: { Spine: 9, Spine1: 9, Spine2: 9, Neck: 9, Head: 9, Clavicle: 7.5, UpperArm: 7, Forearm: 7, Hand: 7.5, Thigh: 11, Calf: 11, Foot: 12, Toe0: 12 }, root: 9,      // how fast each bone lets go of the old pose (1/s): legs first, arms last
  fastest: 15, jerk: 13, watch: 1.2,                  // fastest speed carried over (rad/s); a change of speed in one frame that counts as a jump; for how long after a switch jumps are looked for (s)
  sink: 9, deepest: .4, shallow: .07, least: 8.5,    // most fall speed the legs take (m/s), hip travel for a hard and a soft landing (m), slowest recovery (1/s)
  heave: 620, soft: 230, swing: 26,                                         // how quickly an arm can gather speed (rad/s2): ten degrees more in each frame at 60; and its top speed (rad/s)
  step: .3, stepAt: [.2, .4], lift: .055,             // after landing on the spot each foot steps under the body: how long, when, how high
};
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** one critically damped spring step, exact for any frame time. s = { x, v } */
export function spring(s, to, w, dt) { const y = s.x - to, j = (s.v + w * y) * dt, e = Math.exp(-w * dt); s.x = to + (y + j) * e; s.v = (s.v - w * j) * e; return s.x; }
/** the same for a list of numbers: S = { x: [], v: [] } */
export function springs(S, to, w, dt) { const e = Math.exp(-w * dt), X = S.x, U = S.v; for (let i = 0; i < X.length; i++) { const y = X[i] - to[i], j = (U[i] + w * y) * dt; X[i] = to[i] + (y + j) * e; U[i] = (U[i] - w * j) * e; } return X; }
export const row = (n) => ({ x: new Float32Array(n), v: new Float32Array(n) });
// a joint near full stretch turns very fast for a tiny move of the hand or foot, so reach eases off before it gets there
const reach = (o, i, full, a0 = .9, a1 = .985) => { const d = Math.hypot(o[i], o[i + 1], o[i + 2]), from = full * a0, most = full * a1; if (d <= from) return; const k = (from + (most - from) * (1 - Math.exp(-(d - from) / (most - from)))) / d; o[i] *= k; o[i + 1] *= k; o[i + 2] *= k; };
const log = (q, out) => { const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z), a = 2 * Math.atan2(l, q.w * s), k = l > 1e-7 ? a / l * s : 2 * s; return out.set(q.x * k, q.y * k, q.z * k); }, exp = (v, out) => { const a = v.length(), k = a > 1e-7 ? Math.sin(a / 2) / a : .5; return out.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2)); };

/** A building can appear around somebody who flies faster than a city is built. free() carries them out the short way, through the roof or the wall, in a few frames: true while that lasts */
export function createWayOut(city) {
  let to = null, tick = 0;
  return { free(dt, p, v) {
    if (!to) { const r = city.roofAt(p.x, p.z); if (!(r > 2.5 && p.y < r - 1.8) || !city.wayOut) return false; to = city.wayOut(p.x, p.z, p.y); tick = 0; if (!to) return false; to.roof = to.up < to.d * 1.5 ? p.y + to.up + .1 : 0; }
    const go = Math.max(60, to.roof ? to.up / .3 : to.d / .3) * dt; let done;
    if (to.roof) { p.y = Math.min(to.roof, p.y + go); v.y = Math.max(v.y, 1); done = p.y >= to.roof; } else { const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), k = d > go ? go / d : 1; p.x += dx * k; p.z += dz * k; done = k === 1; if (done && v.x * dx + v.z * dz < 0) { v.x *= .2; v.z *= .2; } }
    if (done || ++tick > 90) to = null; return true;
  } };
}

export function createMotion(player) {
  const P = player.state, J = player.joints, tilt = J.Bip01.parent ? findTilt() : null, hip = J.Bip01, SIDE = ['L', 'R'];
  function findTilt() { let o = J.Bip01; while (o.parent && o.parent !== player.object3D) o = o.parent; return o; }
  // the offsets
  const turn = (b, w, name) => ({ b, w, name, x: new V3(), v: new V3(), was: new Q4(), wasT: new Q4(), vs: new V3(), vt: new V3(), next: 0, live: false }), rows = [turn(tilt, T.root, ''), turn(hip, T.root, '')]; for (const n in T.rate) for (const s of J['Bip01_' + n] ? [''] : ['L_', 'R_']) rows.push(turn(J['Bip01_' + s + n], T.rate[n], s + n));
  const slide = (b) => ({ b, w: T.root, x: new V3(), v: new V3(), was: new V3(), wasT: new V3(), vs: new V3(), next: 0, live: false }), moves = [slide(tilt), slide(hip)];
  const a = new V3(), b = new V3(), c = new V3(), q = new Q4(), q2 = new Q4(), q3 = new Q4(), last = new V3(NaN), tmp = new Float32Array(12);
  let fresh = true, jolted = false, since = 9, wdt = 1 / 60, scale = 1;
  const span = (a0, b0, c0) => { const p = J['Bip01_' + a0].getWorldPosition(new V3()), m = J['Bip01_' + b0].getWorldPosition(new V3()), e = J['Bip01_' + c0].getWorldPosition(new V3()); return (p.distanceTo(m) + m.distanceTo(e)) / (player.object3D.scale.y || 1); }; player.object3D.updateWorldMatrix(true, true); const armFull = span('L_UpperArm', 'L_Forearm', 'L_Hand'), legFull = span('L_Thigh', 'L_Calf', 'L_Foot');
  // a hand turns as one thing (a quaternion on its own spring), never as separate finger and thumb directions
  const palm = [0, 1].map(() => ({ q: new Q4(), v: new V3(), e: new V3() })), m4 = new THREE.Matrix4(), qa = new Q4(), qb = new Q4(), hx = new V3(), hy = new V3(), hz = new V3(), hand = (o, out) => { hz.set(o[6], o[7], o[8]).normalize(); hy.set(o[9], o[10], o[11]).addScaledVector(hz, -(o[9] * hz.x + o[10] * hz.y + o[11] * hz.z)); if (hy.lengthSq() < 1e-6) hy.set(0, 1, 0).addScaledVector(hz, -hz.y); hy.normalize(); hx.crossVectors(hy, hz); return out.setFromRotationMatrix(m4.makeBasis(hx, hy, hz)); };
  function wrist(H, to, w, dt) { const e = log(qb.copy(H.q).multiply(qa.copy(to).invert()), H.e), k = Math.exp(-w * dt); hx.copy(H.v).addScaledVector(e, w).multiplyScalar(dt); e.add(hx).multiplyScalar(k); H.v.addScaledVector(hx, -w).multiplyScalar(k); H.q.copy(exp(e, qb)).multiply(to); }
  // the springs behind the pose
  const arm = [row(12), row(12)], leg = row(8), W = [{ x: 0, v: 0 }, { x: 0, v: 0 }, { x: 0, v: 0 }], back = { x: 0, v: 0 }, side = { x: 0, v: 0 }, head = { x: 0, v: 0 }, chest = { x: 0, v: 0 }, sink = { x: 0, v: 0, w: 12 }, fist = [{ x: .35, v: 0 }, { x: .35, v: 0 }], grip = [.35, .35];
  const feet = [0, 1].map((i) => ({ i, foot: J[`Bip01_${SIDE[i]}_Foot`], hip: J[`Bip01_${SIDE[i]}_Thigh`], o: new V3(), v: new V3(), lock: new V3(), held: false, from: new V3(), t: 0, was: new V3(), F: new V3(), to: new V3(), d: new V3(), sv: new V3(), n: 0, on: false })); let landT = 9, onGround = true, touched = false;

  function offset(e, dt) {      // e.b.quaternion holds the pose asked for; turn it into the one shown
    const Tq = e.b.quaternion; log(q.copy(Tq).multiply(q2.copy(e.wasT).invert()), a).divideScalar(dt); if (!fresh && !jolted && since < T.watch && !e.next && a.distanceTo(e.vt) > T.jerk) e.next = 2;      // something underneath jumped by itself
    if (jolted) e.next = 2; const asked = q3.copy(Tq);
    if (e.next === 2) { exp(b.copy(e.vs).multiplyScalar(dt), q).multiply(e.was); log(q.multiply(q2.copy(Tq).invert()), e.x); e.v.set(0, 0, 0); e.next = 1; e.live = true; }
    else { if (e.next === 1) { e.v.copy(e.vs).sub(a).clampLength(0, T.fastest); e.next = 0; } if (e.live) { const w = e.w * wk, k = Math.exp(-w * dt); b.copy(e.v).addScaledVector(e.x, w).multiplyScalar(dt); e.x.add(b).multiplyScalar(k); e.v.addScaledVector(b, -w).multiplyScalar(k); if (e.x.lengthSq() < 1e-7 && e.v.lengthSq() < 1e-5) { e.live = false; e.x.set(0, 0, 0); } } }
    e.vt.copy(a); e.wasT.copy(asked); return e.live;
  }
  let wk = 1;
  function shift(e, dt) {
    const p = e.b.position; a.copy(p).sub(e.wasT).divideScalar(dt); if (jolted) e.next = 2; c.copy(p); if (e.next === 2) { e.x.copy(e.was).addScaledVector(e.vs, dt).sub(p); e.next = 1; e.live = true; } else { if (e.next === 1) { e.v.copy(e.vs).sub(a); e.next = 0; } if (e.live) { const w = e.w * wk, k = Math.exp(-w * dt); b.copy(e.v).addScaledVector(e.x, w).multiplyScalar(dt); e.x.add(b).multiplyScalar(k); e.v.addScaledVector(b, -w).multiplyScalar(k); if (e.x.lengthSq() < 1e-8 && e.v.lengthSq() < 1e-6) e.live = false; } } e.wasT.copy(c); return e.live;
  }
  const remember = (dt) => { for (const e of rows) { log(q.copy(e.b.quaternion).multiply(q2.copy(e.was).invert()), e.vs).divideScalar(dt).clampLength(0, T.fastest); e.was.copy(e.b.quaternion); } };
  function reset() { fresh = true; jolted = false; for (const e of rows) { e.live = false; e.next = 0; e.x.set(0, 0, 0); e.v.set(0, 0, 0); } for (const e of moves) { e.live = false; e.next = 0; e.x.set(0, 0, 0); } for (const f of feet) { f.o.set(0, 0, 0); f.v.set(0, 0, 0); f.held = false; } sink.x = sink.v = 0; landT = 9; touched = false; }

  const api = {
    arms: arm, weight: W, tilt, sink, feet, get since() { return landT; }, get busy() { return rows.some((e) => e.live) || sink.x > .004; },
    /** the pose underneath is about to change all at once: carry the old one over. quick: more than 1 lets go of it faster */
    jolt(quick = 1) { jolted = true; since = 0; wk = quick; }, reset,
    /** feet meet the ground at `down` m/s: knees and hips take it up. moving: running on, so the feet belong to the run */
    contact(down, moving, to = 0, rate = 14) { const deep = T.shallow + (T.deepest - T.shallow) * smooth(3, 17, down), v0 = Math.min(down, T.sink) * .8; sink.v = Math.max(sink.v, v0); sink.w = Math.max(T.least, v0 / (2.718 * deep)); landT = moving ? 9 : 0; touched = true; api.jolt(moving ? 1.35 : to ? 1.5 : 1); if (to) { sink.v = Math.min(sink.v, Math.max(0, to - sink.x) * rate); sink.w = 7; } },
    /** goal: { arm: [12 numbers or null, same], armW: [0..1, 0..1], armRate: [1/s, 1/s], leg: 8 numbers or null, legRate, back, side, head, chest, drop, dropRate, lag, grip: [0..1, 0..1], ground, rush: [arm, arm] and rushLeg: this one answers a button, so be there within two frames,
     *  stance: null or { k 0..1, foot: [x, height, z, toe] for left and right, knee: which leg kneels or -1, back, hand: [[x, height, z] or null, same], handK 0..1, rise 0..1 }: feet and hands on points of the ground, measured from where the body stands } */
    pose(dt, B, goal) {
      dt = Math.max(dt, 1 / 240); since += dt; landT += dt; const far = Math.hypot(P.x - last.x, P.y - last.y, P.z - last.z); if (!(far < 6 + Math.abs(P.v || 0) * dt * 2)) reset(); last.set(P.x, P.y, P.z); if (!fresh && goal.ground !== onGround && !jolted) api.jolt(); if (goal.ground && !onGround) touched = true; onGround = goal.ground;
      if (!goal.fly) tilt.position.x = tilt.position.y = 0;      // only flight moves these; put them back before adding to them
      B.begin(); scale = player.object3D.scale.y || 1;
      spring(sink, goal.drop || 0, goal.drop > sink.x ? goal.dropRate || 12 : sink.w, dt); if (!goal.drop && sink.x < .01) sink.w = 12;
      const low = Math.max(0, sink.x), st = goal.stance && (goal.stance.k > .003 || goal.stance.handK > .003) ? goal.stance : null, met = touched;
      const s1 = spring(back, (goal.back || 0) + (goal.ground ? low * .95 : 0), st && goal.ground ? 20 : 13, dt), s2 = spring(side, goal.side || 0, 12, dt), h = spring(head, (goal.head || 0) - (goal.ground ? low * .7 : 0), 11, dt), ch = spring(chest, goal.chest || 0, 11, dt);
      if (Math.abs(s1) > .002) { B.bend('Spine', 1, 0, 0, s1 * .36); B.bend('Spine1', 1, 0, 0, s1 * .34); B.bend('Spine2', 1, 0, 0, s1 * .3); } if (Math.abs(s2) > .002) { B.bend('Spine', 0, 0, 1, s2 * .5); B.bend('Spine1', 0, 0, 1, s2 * .5); B.bend('Neck', 0, 0, 1, -s2 * .5); } if (Math.abs(ch) > .002) { B.bend('Spine1', 1, 0, 0, ch * .42); B.bend('Spine2', 1, 0, 0, ch * .58); } if (Math.abs(h) > .002) { B.bend('Neck', 1, 0, 0, h * .45); B.bend('Head', 1, 0, 0, h * .55); }
      // legs, then arms
      { const to = goal.leg, w = W[2]; if (to) { if (w.x < .02) { leg.x.set(to); leg.v.fill(0); } springs(leg, to, goal.rushLeg ? 75 : goal.legRate || 11, dt); } if (goal.rushLeg) { w.x += (1 - w.x) * (1 - Math.exp(-75 * dt)); w.v = 0; } else spring(w, to ? 1 : 0, to ? 16 : 12, dt); const k = clamp(w.x), L = goal.lag; if (k > .004) for (let i = 0; i < 2; i++) { const o = i * 4; tmp[0] = leg.x[o] - (L ? L.x * 1.2 : 0); tmp[1] = leg.x[o + 1] - (L ? L.y * .5 : 0); tmp[2] = leg.x[o + 2] - (L ? L.z * 1.2 : 0); reach(tmp, 0, legFull, .94, .993); B.leg(i, tmp[0] * scale, tmp[1] * scale, tmp[2] * scale, leg.x[o + 3], k); } }
      for (let i = 0; i < 2; i++) { const to = goal.arm[i], A = arm[i], r = goal.armRate[i], w = W[i]; const rush = goal.rush?.[i], K = rush ? 1 - Math.exp(-75 * dt) : 0; if (rush && to) { hand(to, q); if (w.x < .02) { A.x.set(to); palm[i].q.copy(q); } for (let j = 0; j < 12; j++) A.x[j] += (to[j] - A.x[j]) * K; A.v.fill(0); palm[i].q.slerp(q, K); palm[i].v.set(0, 0, 0); w.x += (goal.armW[i] - w.x) * K; w.v = 0; } else if (to) { hand(to, q); if (w.x < .02) { A.x.set(to); A.v.fill(0); palm[i].q.copy(q); palm[i].v.set(0, 0, 0); } springs(A, to, r, dt); wrist(palm[i], q, Math.min(r, 24), dt); } if (!(rush && to)) spring(w, to ? goal.armW[i] : 0, to ? Math.max(goal.steady?.[i] ? 28 : r, 11) : 9, dt); spring(fist[i], goal.grip[i], 20, dt); grip[i] = clamp(fist[i].x); const k = clamp(w.x); if (k < .004) continue; B.readArm(i, tmp); for (let j = 0; j < 3; j++) tmp[j] /= scale; { const pl = Math.hypot(tmp[3], tmp[4], tmp[5]) || 1, pa = (Math.hypot(A.x[3], A.x[4], A.x[5]) || 1) / pl; tmp[3] *= pa; tmp[4] *= pa; tmp[5] *= pa; }      // the elbow's direction counts as much as the one it goes to, or it would flip over in the first frame
        const la = Math.hypot(tmp[0], tmp[1], tmp[2]) || .01, lb = Math.hypot(A.x[0], A.x[1], A.x[2]) || .01, dot = (tmp[0] * A.x[0] + tmp[1] * A.x[1] + tmp[2] * A.x[2]) / la / lb, sw = k * (1 - k) * 4 * Math.max(0, -dot), bow = Math.sin(Math.PI * k) ** 2;
        for (let j = 0; j < 6; j++) tmp[j] = j < 3 ? tmp[j] / la * (1 - k) + A.x[j] / lb * k : tmp[j] + (A.x[j] - tmp[j]) * k; tmp[0] += (i ? -.5 : .5) * sw; tmp[2] += .6 * sw; { const n = (la + (lb - la) * k) * (1 - .2 * bow) / (Math.hypot(tmp[0], tmp[1], tmp[2]) || 1); tmp[0] *= n; tmp[1] *= n; tmp[2] *= n; }      // the hand goes round in an arc, as an arm does, not along a straight line that would fold the elbow at once
        hand(tmp, q).slerp(palm[i].q, k); hz.set(0, 0, 1).applyQuaternion(q).toArray(tmp, 6); hy.set(0, 1, 0).applyQuaternion(q).toArray(tmp, 9); if (goal.lag && !goal.steady?.[i]) { tmp[0] -= goal.lag.x; tmp[1] -= goal.lag.y; tmp[2] -= goal.lag.z; } { const near = .3 * Math.exp(-((tmp[0] ** 2 + tmp[1] ** 2 + tmp[2] ** 2) / .045)); tmp[0] += (i ? -.6 : .6) * near; tmp[2] += .8 * near; } ease(armFull, .9, .985, smooth(0, .6, k));      // a hand swings round the shoulder, never through it. The limit on reach comes in with the pose: all at once it would crack the elbow
        for (let j = 0; j < 3; j++) tmp[j] *= scale; B.arm(i, tmp); }
      player.grip(W[0].x > .05 || W[1].x > .05 ? grip : null);
      // carry over whatever jumped underneath. A tiny bend first, so the body puts these bones back by itself next frame
      let any = false; for (const e of moves) if (shift(e, dt)) any = true; for (const e of rows) if (offset(e, dt)) any = true;
      if (any) { B.drop(0, 0, 0); for (const e of moves) if (e.live) e.b.position.add(e.x); for (const e of rows) if (e.live) { if (e.name) B.bend(e.name, 1, 0, 0, 1.1e-4); q3.copy(e.wasT); e.b.quaternion.copy(exp(e.x, q).multiply(q3)); } tilt.updateWorldMatrix(false, true); }
      if (fresh) for (const e of moves) e.was.copy(e.b.position); for (const e of moves) { e.vs.copy(e.b.position).sub(e.was).divideScalar(dt); e.was.copy(e.b.position); }      // noted before the hips sink: that part has its own spring
      if (low > .002 || st) { B.begin(); B.drop(0, -low * scale, (-low * .12 - (st ? st.k * st.back : 0)) * scale); }      // the hips go down after that: the fall goes on into the knees
      jolted = false; if (goal.ground) plant(dt, B, goal); else for (const f of feet) { f.foot.getWorldPosition(f.was); f.on = false; f.o.set(0, 0, 0); f.v.set(0, 0, 0); f.held = false; }
      if (st && !goal.ground) hang(B, st); if (st) hands(dt, B, st, met, goal); for (const e of elbows) { if (!e.foot) { e.sure = goal.rush?.[e.i] ? 9 : st && goal.ground && st.hand[e.i] ? st.handK * smooth(.03, .2, landT) : 0; e.brisk = goal.armRate?.[e.i] >= 22; } if (e.foot) stride(e, dt, !!st); else if (st) { const w = e.b.quaternion.angleTo(e.q), most = (st.quick ? 19 : 12.5) * dt; if (w > most) e.b.quaternion.copy(q.copy(e.q).slerp(e.b.quaternion, most / w)), e.b.updateWorldMatrix(false, true); } if (!e.foot) glide(e, dt, B); e.q.copy(e.b.quaternion); }      /* the top speed first, then the weight: so an arm also slows down before it stops */ for (const h of palmAt) { h.go.copy(h.was); h.b.getWorldPosition(h.was).sub(last); h.go.sub(h.was).divideScalar(-dt); }
      if (fresh) { for (const e of rows) { e.was.copy(e.b.quaternion); e.vs.set(0, 0, 0); } fresh = false; } remember(dt); wdt = dt;
    },
  };
  // the elbow whips round when the hand passes close to the shoulder: in a landing these joints have a top speed (radians a second)
  /** an arm has weight: it takes a few frames to get going and begins to slow before it arrives. A hand that holds the ground is let be */
  function glide(e, dt, B) {
    const Q = e.b.quaternion; if (fresh) { e.w.set(0, 0, 0); return; } log(q.copy(Q).multiply(q2.copy(e.q).invert()), a).divideScalar(dt);
    const up = (e.brisk ? T.heave : T.soft) * dt * (e.sure > 1 ? 99 : 1 + e.sure)      /* a blow is thrown hard; everything else swings an arm up to speed, so it never starts with a flick */, down = up * 1.35, v = a.length(), r = v / down, most = Math.min(r > 1 ? down * (Math.sqrt(1 + 8 * r) - 1) / 2 : v, e.sure ? 99 : T.swing), cut = v > most + 1e-6; if (cut) a.setLength(most);
    c.copy(a).sub(e.w); const k = a.lengthSq() > e.w.lengthSq() ? up : down, late = c.length() > k; if (late) a.copy(e.w).add(c.setLength(k));
    if (late || cut) { B.bend(e.n, 1, 0, 0, 1.1e-4); Q.copy(exp(b.copy(a).multiplyScalar(dt), q).multiply(e.q)).normalize(); e.b.updateWorldMatrix(false, true); } e.w.copy(a);
  }
  /** a leg in a landing has a top speed (20 rad/s) and cannot reverse in one frame: the walk underneath may swap legs at any moment */
  function stride(e, dt, held) {
    const Q = e.b.quaternion; if (fresh) { e.w.set(0, 0, 0); return; } log(q.copy(Q).multiply(q2.copy(e.q).invert()), a).divideScalar(dt); if (!held) { e.w.copy(a); return; }
    let cut = false; if (a.length() > 20) { a.setLength(20); cut = true; } c.copy(a).sub(e.w); if (c.length() > 1500 * dt) { a.copy(e.w).add(c.setLength(1500 * dt)); cut = true; }
    if (cut) { Q.copy(exp(b.copy(a).multiplyScalar(dt), q).multiply(e.q)).normalize(); e.b.updateWorldMatrix(false, true); } e.w.copy(a);
  }
  const elbows = ['UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot'].flatMap((n) => SIDE.map((s, i) => ({ i, n: `${s}_${n}`, w: new V3(), sure: 0, foot: n === 'Foot' || n === 'Calf' || n === 'Thigh', b: J[`Bip01_${s}_${n}`], q: J[`Bip01_${s}_${n}`].quaternion.clone() })));
  /** the same limit on reach, but only k of it, so that it comes and goes with the stance */
  const ease = (full, a0, a1, k) => { const x = tmp[0], y = tmp[1], z = tmp[2]; reach(tmp, 0, full, a0, a1); tmp[0] = x + (tmp[0] - x) * k; tmp[1] = y + (tmp[1] - y) * k; tmp[2] = z + (tmp[2] - z) * k; };
  // a point of the stance in the world
  const spot = (o, i, yaw, out) => out.set(o[i], 0, o[i + 2]).multiplyScalar(scale).applyQuaternion(yaw).add(last).setY(P.y + o[i + 1] * scale), yawQ = new Q4(), UP = new V3(0, 1, 0), heading = () => yawQ.setFromAxisAngle(UP, P.h), palmAt = [0, 1].map((i) => ({ b: J[`Bip01_${SIDE[i]}_Hand`], s: J[`Bip01_${SIDE[i]}_UpperArm`], was: new V3(), o: new V3(), v: new V3(), go: new V3(), pole: new V3(), had: false }));
  const long1 = (a0, b0) => J['Bip01_' + a0].getWorldPosition(new V3()).distanceTo(J['Bip01_' + b0].getWorldPosition(new V3())) / (player.object3D.scale.y || 1), thigh = long1('L_Thigh', 'L_Calf'), shin = long1('L_Calf', 'L_Foot'), KNEE = .09, hipAt = new V3(), kneeAt = new V3(), footAt = new V3(), footQ = new Q4(), flat = player.feet.map((f) => f.q.clone().premultiply(new Q4().setFromAxisAngle(new V3(0, 1, 0), -P.h))),  shins = SIDE.map((s) => J[`Bip01_${s}_Calf`]);      // KNEE: height of the joint when the knee rests on the ground, armour included
  /** where foot i stands in this stance. For the kneeling leg it is worked out from how high the hips really are, so that the knee just touches */
  function stand(st, i, yaw, out) { if (st.knee !== i) return spot(st.foot, i * 4, yaw, out); feet[i].hip.getWorldPosition(hipAt).sub(last).divideScalar(scale); const h = Math.max(0, hipAt.y - KNEE), left2 = Math.max(0, thigh * thigh - h * h), z = hipAt.applyQuaternion(q2.copy(yaw).invert()).z + Math.sqrt(left2 + .02 * Math.exp(-left2 * left2 / .0018)), dy = st.foot[i * 4 + 1] - KNEE; return out.set(st.foot[i * 4], 0, z - Math.sqrt(shin * shin - dy * dy)).multiplyScalar(scale).applyQuaternion(yaw).add(last).setY(P.y + st.foot[i * 4 + 1] * scale); }
  // which way the knee hinges, seen from the thigh and from the shin, taken from the body as it stands
  const hinge = SIDE.map((s, i) => { const f = feet[i], n = f.foot.getWorldPosition(new V3()).sub(f.hip.getWorldPosition(new V3())).cross(new V3(Math.sin(P.h), 0, Math.cos(P.h))).normalize(); return [f.hip, shins[i]].map((o) => n.clone().applyQuaternion(o.getWorldQuaternion(new Q4()).invert())); }), rn = new V3(), ru = new V3(), rh = new V3(), rq = new Q4(), rw = new Q4();
  /** thigh and shin roll with the plane of the knee. Left alone their roll comes from the walking leg underneath, turned the shortest way: when that leg points almost the other way, it whips round in one frame */
  function roll(f, i, at, pole, k) {
    if (k < .002) return; f.hip.getWorldPosition(ru); rn.copy(at).sub(ru).cross(pole); if (rn.lengthSq() < 1e-5) return; rn.normalize(); f.foot.getWorldQuaternion(rw);
    for (let j = 0; j < 2; j++) { const o = j ? shins[i] : f.hip, next = j ? f.foot : shins[i]; ru.copy(next.position).normalize(); rh.copy(rn).applyQuaternion(o.getWorldQuaternion(rq).invert()); rh.addScaledVector(ru, -rh.dot(ru)); const h = hinge[i][j], x = h.dot(rh), y = rh.dot(hipAt.crossVectors(ru, h)); if (x * x + y * y < 1e-6) continue; const turned = Math.atan2(y, x) * k; o.quaternion.multiply(rq.setFromAxisAngle(ru, turned)); if (!j) next.quaternion.premultiply(rq.invert()); o.updateWorldMatrix(false, true); }
    f.foot.quaternion.copy(f.foot.parent.getWorldQuaternion(rq).invert().multiply(rw)); f.foot.updateWorldMatrix(false, true);
  }
  /** the leg of a stance: knee forwards, foot turned as asked, both by st.k; at 0 it is exactly the leg underneath */
  function brace(B, st, i, at, yaw) {
    const f = feet[i], k = st.k; f.hip.getWorldPosition(hipAt); f.foot.getWorldPosition(footAt); a.copy(at).sub(hipAt).toArray(tmp); ease(legFull * scale, .955, .997, k);
    // which way the knee points: at 0 exactly as in the pose underneath, at half way on straight ahead
    const lie = B.begin(); kneeAt.copy(footAt).sub(hipAt).normalize(); shins[i].getWorldPosition(c).sub(hipAt); c.addScaledVector(kneeAt, -c.dot(kneeAt)); kneeAt.copy(B.fwd); if (c.lengthSq() > 1e-6) { c.normalize().addScaledVector(kneeAt, .03); c.lerp(kneeAt, smooth(0, .5, k)); B.fwd.copy(c); }
    c.fromArray(tmp).add(hipAt).sub(footAt).divideScalar(k).add(footAt); const own = player.feet[i].q; footQ.copy(own); { own.copy(yaw).slerp(lie, smooth(.4, 1.3, yaw.angleTo(lie))).multiply(flat[i]); } B.foot(i, c, st.foot[i * 4 + 3], k); own.copy(footQ); roll(f, i, at, B.fwd, smooth(0, .5, k)); B.fwd.copy(kneeAt); }      // B.foot goes k of the way, so it is asked for that much further; the leg is solved once, from the one underneath, or it would twist
  /** still in the air: the legs already fold towards where they will stand */
  function hang(B, st) { B.begin(); heading(); for (const f of feet) { f.foot.getWorldPosition(f.to); f.to.lerp(stand(st, f.i, yawQ, b), st.k); brace(B, st, f.i, f.to, yawQ); } }
  /** a hand on the ground, from wherever the pose has it; what is left of the last frame in the air is let go smoothly */
  function hands(dt, B, st, met, goal) {
    for (let i = 0; i < 2; i++) { const h = palmAt[i], to = st.hand[i]; if (!to || goal.steady?.[i] || st.handK < .003) { h.o.set(0, 0, 0); h.v.set(0, 0, 0); h.had = false; continue; } q.copy(B.begin()).invert(); heading(); h.b.getWorldPosition(a); spot(to, 0, yawQ, b); h.s.getWorldPosition(c); { const L = armFull * scale * .95, y = c.y - b.y, most = Math.sqrt(Math.max(0, L * L - y * y)), x = b.x - c.x, z = b.z - c.z, d = Math.hypot(x, z); if (d > most) { b.x = c.x + x / d * most; b.z = c.z + z / d * most; } } a.lerp(b, st.handK); if (met) { h.o.copy(h.was).add(last).addScaledVector(h.go, dt).sub(a).clampLength(0, .6); h.v.copy(h.go).clampLength(0, 7); } else if (h.o.lengthSq() > 1e-8) { const w = 21, k = Math.exp(-w * dt); b.copy(h.v).addScaledVector(h.o, w).multiplyScalar(dt); h.o.add(b).multiplyScalar(k); h.v.addScaledVector(b, -w).multiplyScalar(k); }
      a.add(h.o); h.s.getWorldPosition(b); a.sub(b).applyQuaternion(q); B.readArm(i, tmp); c.fromArray(tmp, 3).normalize(); if (h.had) h.pole.lerp(c, 1 - Math.exp(-14 * dt)).normalize(); else h.pole.copy(c); h.had = true; h.pole.toArray(tmp, 3); a.toArray(tmp); ease(armFull * scale, .86, .972, smooth(0, .35, st.handK)); B.arm(i, tmp); }
  }
  /** both feet on the ground: where the walk wants them, plus what is left of where they came down */
  function plant(dt, B, goal) { const low = 0;
    const moving = P.speed > .5, first = touched; touched = false; let need = sink.x > .003; const st = goal.stance && goal.stance.k > .003 ? goal.stance : null; if (st) { need = true; heading(); }
    for (const f of feet) { const F = f.to.copy(player.feet[f.i].to); if (st) { F.lerp(stand(st, f.i, yawQ, b), st.k); F.y += st.rise * 4 * st.k * (1 - st.k) * (st.knee === f.i ? .11 : .10) * scale; } f.foot.getWorldPosition(a);
      f.n = first ? 0 : f.n + 1; if (first) f.fresh = true; else if (f.n > 1) f.fresh = false; b.copy(F).sub(f.F);
      if (f.n === 1 && f.fresh && moving && !f.held && !st) f.v.copy(f.sv).addScaledVector(b, -1 / dt).clampLength(0, 9);      // it came in with the body's speed: hand that over too
      else if (f.n > 1 && since < T.watch * 1.5 && c.copy(b).sub(f.d).length() > 6 * dt) { f.o.sub(c); f.n = 0; }      // the walk itself moved a foot in one go: keep it where it was and let it catch up
      f.d.copy(b); f.F.copy(F); f.on = true;
      if (first) { f.sv.copy(a).sub(f.was).divideScalar(dt); if (f.sv.length() > 14) f.sv.set(0, 0, 0); f.sv.y = 0; f.lock.copy(a); f.o.copy(a).sub(F); f.o.y += low; if (f.o.length() > 1.2) f.o.set(0, 0, 0); f.v.set(0, 0, 0); f.held = !moving && landT < 1 && !st; f.t = 0; }
      if (f.held && moving) { f.held = false; f.v.set(0, 0, 0); }
      if (f.held) { const u = clamp((landT - T.stepAt[f.i] - sink.x * .5) / T.step), k = 1 - u * u * (3 - 2 * u); f.o.x = (f.lock.x - F.x) * k; f.o.z = (f.lock.z - F.z) * k; const small = smooth(.015, .09, Math.hypot(f.lock.x - F.x, f.lock.z - F.z)); f.y0 = first ? f.o.y : f.y0; f.o.y = f.y0 * Math.exp(-22 * landT) * (1 + 22 * landT) + Math.sin(u * Math.PI) * T.lift * small; if (u >= 1) { f.held = false; f.o.set(0, 0, 0); } }
      else if (f.o.lengthSq() > 1e-7) { const w = st ? 15 : 9, k = Math.exp(-w * dt); b.copy(f.v).addScaledVector(f.o, w).multiplyScalar(dt); f.o.add(b).multiplyScalar(k); f.v.addScaledVector(b, -w).multiplyScalar(k); } else f.o.set(0, 0, 0);
      if (f.o.lengthSq() > 1e-6) need = true; }
    if (!need && !rows.some((e) => e.live)) return; const yaw = B.begin(); q.copy(yaw).invert();
    for (const f of feet) { const F = f.to; if (st && st.k > .004) { F.add(f.o); F.y = Math.max(F.y, P.y + .085 * scale); brace(B, st, f.i, F, yawQ); continue; } a.copy(F).add(f.o); a.y = Math.max(a.y, Math.min(F.y, P.y + .095 * scale)); f.hip.getWorldPosition(b); a.sub(b).applyQuaternion(q3.copy(yaw).invert()).toArray(tmp); if (f.o.lengthSq() > 1e-4) reach(tmp, 0, legFull * scale, .955, .997); B.leg(f.i, tmp[0], tmp[1], tmp[2], 0, 1); }
  }
  return api;
}
