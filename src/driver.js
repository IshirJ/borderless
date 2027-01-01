// WHO SITS IN THE CAR, seen from outside. The head goes where the driving camera is, the back leans as far as the roof asks for, the feet find the floor:
// so one body fits every cabin. At the wheel: both hands on the rim, passing it through in a long bend, eyes into the turn, shoulders against the pull,
// and a look over the shoulder when reversing. Everybody is posed in a level car and then moved with the real one, so they roll over with it too.
import * as THREE from 'three';
import { FLEET } from './fleet.js';

const T = { grab: .62, pull: 9, look: 1.5, most: .8, lean: .12, head: .10, back: .07, hip: .17, recline: .95, leg: .80 };      // grab: how far a hand rides with the rim before it takes a new hold · head, back: the neck joint below and behind the eyes · hip: least height of the hip above the floor
// what each cabin asks for. floor: metres above the road · small: body scale · shift: pedals moved to the middle, away from the wheel arch · low: head held lower than the eyes ask · pedals: how far forward the feet may go · sway: how much of the lean there is room for · drop: how much lower the eyes are in the back · bench: passengers sit behind a driver in the middle: half the gap between them, then up and along from the driver's eyes
const FIT = { saloon: { floor: .3 }, hatch: { floor: .3 }, ev: { floor: .3 }, lux: { floor: .46 }, cab: { floor: .3 }, nycab: { floor: .3 }, hkcab: { floor: .3 }, sgcab: { floor: .3 }, dxbcab: { floor: .3 }, minibus: { floor: .7 }, school: { floor: .92 }, parcel: { floor: .535 }, fire: { floor: .86 }, lorry: { floor: .86 }, coupe: { floor: .2, small: .95, low: .035 }, sedan: { floor: .3 }, muscle: { floor: .3 }, taxi: { floor: .3 }, police: { floor: .3, low: .05 }, van: { floor: .53 }, suv: { floor: .46 }, rally: { floor: .46 }, pickup: { floor: .44 }, desert: { floor: .86 }, classic: { floor: .28 }, gt: { floor: .28 }, roadster: { floor: .28 }, wedge: { floor: .22, feet: -.03, shift: -.1, small: .96, low: .02 }, hyper: { floor: .2, feet: -.03, shift: -.1, small: .96, low: .02 }, truck: { floor: .86 }, bus: { floor: .8 }, medic: { floor: .66 }, rod: { floor: .42, small: .9, pedals: .06, feet: -.05, elbow: 0, sway: .3 }, bubble: { floor: .34 }, lumen: { floor: .22, feet: -.03, shift: -.1, small: .96 }, undertow: { floor: .2, feet: -.03, shift: -.1, small: .95, low: .02 }, petrel: { floor: .28, small: .97 }, squall: { floor: .27, feet: -.05, elbow: .1, pedals: 1.2, sway: .3 }, kart: { floor: .085, feet: .06, elbow: .5, pedals: .5, small: .94 }, formula: { floor: .27, feet: -.05, elbow: .1, pedals: 1.3, sway: .25 } , rick: { floor: .4, small: .9, pedals: .9, elbow: .15, sway: .4, bench: [.27, -.01, -.84] }, decker: { floor: 1 } }, PLAIN = {};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** the steering wheel of a kit as the hands need it: frame it hangs in, middle, the directions left and up in its plane, radius, and which way it turns */
export function helmOf(steer, turn, { R = 0, at = .2, axis = 'z' } = {}) {
  const L = new THREE.Vector3(1, 0, 0), U = new THREE.Vector3(0, 1, 0), mid = new THREE.Vector3(0, 0, at); let sense = 1;
  if (axis === 'y') {      // the licensed coupe: its wheel lies in the plane across its own column
    const q = steer.quaternion.clone().invert(), box = new THREE.Box3(), v = new THREE.Vector3(); for (const m of turn.children) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); } box.getCenter(mid); box.getSize(v);
    R = Math.max(v.x, v.z) / 2 * .95; L.applyQuaternion(q).setY(0).normalize(); U.applyQuaternion(q).setY(0); U.addScaledVector(L, -U.dot(L)).normalize(); sense = Math.sign(new THREE.Vector3(0, 1, 0).cross(L).dot(U)) || 1; }
  return { steer, turn, axis, R, mid, L, U, sense, get angle() { return turn.rotation[axis] * sense; } };
}

export function createDriver(car) {
  const A = new Float32Array(12), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), H = new THREE.Vector3(), P = new THREE.Vector3(), I = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), level = new THREE.Matrix4(), flat = new THREE.Matrix4(), M = new THREE.Matrix4(), grip = [0, 0];
  let look = 0, lean = 0, back = 0, nod = 0, kit = null, height = 0;
  const local = (v) => v.applyMatrix4(flat);      // from the level car to its own measures

  // where the eyes of seat n are: 0 at the wheel, 1 beside, 2 and 3 behind
  function eyes(seat, out) { const e = car.eye, k = FIT[car.type] || PLAIN; if (seat && k.bench) return out.set(seat === 1 ? k.bench[0] : -k.bench[0], e.y + k.bench[1], e.z + k.bench[2]); return out.set(seat === 0 ? e.x : seat === 1 ? -e.x : seat === 2 ? .40 : -.40, e.y - (seat > 1 ? k.drop ?? .06 : 0), e.z - (seat > 1 ? .84 : 0)); }
  /** fold a body into seat n: back, height, place and legs */
  function sit(tools, seat) {
    const k = FIT[car.type] || PLAIN, floor = k.floor ?? car.eye.y - .84; eyes(seat, P); const headY = P.y - T.head - (k.low || 0), headZ = P.z - T.back;
    local(tools.joint('Head', V)); local(tools.joint('L_Thigh', W)); const tall = V.y - W.y, room = headY - floor - T.hip, a = clamp(Math.acos(clamp(room / tall, 0, 1)), .16, T.recline);
    tools.bend('Pelvis', 1, 0, 0, -a * .45); tools.bend('Spine', 1, 0, 0, -a * .55); tools.bend('Neck', 1, 0, 0, a * .55); tools.bend('Head', 1, 0, 0, a * .4);
    local(tools.joint('Head', V)); tools.drop(P.x - V.x, headY - V.y, headZ - V.z);
    for (let i = 0; i < 2; i++) {      // heels on the floor, as far forward as the legs and the bulkhead let them
      local(tools.joint((i ? 'R' : 'L') + '_Thigh', V)); const s = i ? -1 : 1, down = Math.max(.0, V.y - floor - .10), far = Math.sqrt(Math.max(.05, (T.leg * (k.small ?? 1)) ** 2 - down * down)) * .97, most = seat > 1 ? .48 : (k.pedals ?? (FLEET[car.type]?.toe ?? P.z + 1.2) - .24) - V.z, press = seat === 0 && i ? clamp(car.state.longG, -.6, .6) * .03 : 0;
      tools.leg(i, s * (k.feet ?? .02) + (k.shift || 0) * Math.sign(P.x), Math.min(floor + .10 - V.y, .22), Math.min(far, most) + press - .03, down < .2 ? -.5 : -.1, 1); }
  }
  function pose(dt, tools) {
    const k = car.kit, h = k.helm, S = car.state, ease = (r) => 1 - Math.exp(-dt * r); if (kit !== k) { kit = k; grip[0] = grip[1] = look = lean = back = 0; }
    Q.copy(tools.begin()).invert();
    back += ((S.speed < -.6 ? 1 : 0) - back) * ease(5); look += (clamp(S.steer * T.look, -T.most, T.most) * (1 - back) - back * 1.05 - look) * ease(7); lean += (clamp(S.lateralG, -1.2, 1.2) * T.lean * (FIT[car.type]?.sway ?? 1) - lean) * ease(5); nod += (clamp(-S.longG, -1, 1) * .05 - nod) * ease(6);
    tools.bend('Spine', 0, 0, 1, lean * .5); tools.bend('Spine1', 0, 0, 1, lean * .4); tools.bend('Spine1', 1, 0, 0, nod); if (back > .01) tools.bend('Spine1', 0, 1, 0, -back * .3);
    sit(tools, 0);
    tools.bend('Neck', 0, 1, 0, look * .4); tools.bend('Head', 0, 1, 0, look * .55); tools.bend('Head', 0, 0, 1, -lean * .6); tools.bend('Head', 1, 0, 0, nod);
    tools.joint('Head', V); height = local(V).y;
    if (!h) return; h.steer.updateMatrix(); const a = h.angle;
    for (let i = 0; i < 2; i++) {
      // the hand rides with the rim, lets go when it has come too far and takes the rim again nearer to where it started; never both at once
      const m = i ? -1 : 1, ph = i ? .5 : 0, want = Math.round(a / (T.grab * 2) + ph * .5) * T.grab * 2 - ph * T.grab; grip[i] += (want - grip[i]) * ease(T.pull);
      const off = Math.min(1, Math.abs(want - grip[i]) * 1.6), f = (i ? Math.PI - .18 : .18) + a - grip[i], c = Math.cos(f), s = Math.sin(f), r = h.R + .012 + off * .03;
      V.copy(h.mid).addScaledVector(h.L, c * r).addScaledVector(h.U, s * r).applyMatrix4(h.steer.matrix); V.z -= .075 + off * .05;      // the palm lies on the near side of the rim
      V.applyMatrix4(level); tools.joint((i ? 'R' : 'L') + '_UpperArm', H); V.sub(H).applyQuaternion(Q);
      A[0] = V.x; A[1] = V.y; A[2] = V.z; A[3] = m * ((FIT[car.type] || PLAIN).elbow ?? .35); A[4] = -1; A[5] = -.15; A[6] = -m * .42; A[7] = .12; A[8] = .9; A[9] = -m * .35; A[10] = .92; A[11] = -.05; tools.arm(i, A);
    }
    // a helmet worn by whoever drives the racer goes where the head goes
    if (k.head && !k.turret) { local(tools.joint('Head', V)); k.head.visible = true; k.head.position.set(V.x, V.y + .075, V.z + .03); k.head.rotation.set(nod, look, 0, 'YXZ'); }
  }
  /** seat a body for this frame. turn: how far a passenger has turned round to shoot */
  function put(w, seat, turn, dt) {
    const S = car.state, o = w.object3D, y = car.object3D.position.y, small = FIT[car.type]?.small ?? 1; car.sprung.updateWorldMatrix(true, false);
    level.compose(P.set(S.x, y, S.z), Q.setFromAxisAngle(UP, S.h), I); flat.copy(level).invert();
    eyes(seat, V).applyMatrix4(level); o.rotation.set(0, 0, 0); w.setPose(V.x, V.z, S.h + turn); o.position.y = y + car.eye.y - 1.62; w.sit?.(1); if (o.scale.y !== small) o.scale.setScalar(small);
    w.update(Math.max(dt, 1e-4), 0);
    o.updateMatrix(); M.copy(car.sprung.matrixWorld).multiply(flat).multiply(o.matrix); M.decompose(o.position, o.quaternion, V); o.updateMatrixWorld(true);
  }
  /** back on their own feet */
  const free = (w) => { w.object3D.rotation.set(0, w.object3D.rotation.y, 0); w.object3D.scale.setScalar(1); };
  return { pose, put, free, passenger(tools, seat) { tools.begin(); sit(tools, seat); }, get look() { return look; }, get lean() { return lean; }, /** where the neck really is above the road, for tests */ get height() { return height; }, grip };
}
