// RIGID - real rigid bodies from Jolt Physics (github.com/jrouwe/JoltPhysics, MIT): knocked-over street objects that tumble, roll and pile up, and cars thrown by explosions.
// Loaded after the game has started. Until it is ready, or without WebAssembly, the simple built-in motion is used instead.
import * as THREE from 'three';

const STILL = 0, MOVING = 1, MAX = 48, FIELD = 512, STEP = 2;

export async function createRigid(city) {
  try {
    const { default: init } = await import('../vendor/jolt/jolt-physics.wasm.js');
    const J = await init({ locateFile: (f) => new URL('../vendor/jolt/' + f, import.meta.url).href });
    const settings = new J.JoltSettings(); settings.mMaxWorkerThreads = 0; settings.mMaxBodies = 1024; settings.mMaxBodyPairs = 2048; settings.mMaxContactConstraints = 2048;
    const pairs = new J.ObjectLayerPairFilterTable(2); pairs.EnableCollision(STILL, MOVING); pairs.EnableCollision(MOVING, MOVING);
    const broad = new J.BroadPhaseLayerInterfaceTable(2, 2); broad.MapObjectToBroadPhaseLayer(STILL, new J.BroadPhaseLayer(0)); broad.MapObjectToBroadPhaseLayer(MOVING, new J.BroadPhaseLayer(1));
    settings.mObjectLayerPairFilter = pairs; settings.mBroadPhaseLayerInterface = broad; settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(broad, 2, pairs, 2);
    const jolt = new J.JoltInterface(settings); J.destroy(settings); const bodies = jolt.GetPhysicsSystem().GetBodyInterface();
    const v = new J.Vec3(), r = new J.RVec3(), q = new J.Quat(0, 0, 0, 1);
    function body(half, x, y, z, rot, motion, layer) {
      const shape = new J.BoxShape(v.Set(...half) ?? v, Math.min(.04, ...half.map((h) => h * .5))); r.Set(x, y, z); q.Set(rot.x, rot.y, rot.z, rot.w);
      const s = new J.BodyCreationSettings(shape, r, q, motion, layer); return s;
    }
    const make = (s, awake) => { const b = bodies.CreateBody(s); J.destroy(s); bodies.AddBody(b.GetID(), awake ? J.EActivation_Activate : J.EActivation_DontActivate); return b; };
    const drop = (b) => { const id = b.GetID(); bodies.RemoveBody(id); bodies.DestroyBody(id); };

    // the ground, kerbs and beach as one height field, filled a few rows at a time
    { const h = new Float32Array(FIELD * FIELD), x0 = -FIELD * STEP / 2, z0 = x0 - 100; for (let j = 0; j < FIELD; j++) { for (let i = 0; i < FIELD; i++) h[j * FIELD + i] = city.heightAt(x0 + i * STEP, z0 + j * STEP); if (j % 24 === 23) await new Promise((ok) => setTimeout(ok)); }
      const s = new J.HeightFieldShapeSettings(); s.mOffset.Set(x0, 0, z0); s.mScale.Set(STEP, 1, STEP); s.mSampleCount = FIELD; s.mHeightSamples.resize(FIELD * FIELD); new Float32Array(J.HEAPF32.buffer, J.getPointer(s.mHeightSamples.data()), FIELD * FIELD).set(h);
      const made = s.Create(); r.Set(0, 0, 0); q.Set(0, 0, 0, 1); const c = new J.BodyCreationSettings(made.Get(), r, q, J.EMotionType_Static, STILL); c.mFriction = .8; make(c, false); }

    // walls near anything that moves, added when needed and dropped again
    const walls = new Map(), live = []; let carBody = null, clock = 0, carry = 0; const up = { x: 0, y: 0, z: 0, w: 1 };
    function wallsNear(x, z, reach = 12) { for (const b of city.boxes) { if (b.dead) continue; if (Math.abs(b.cx - x) > b.hx + reach || Math.abs(b.cz - z) > b.hz + reach) continue; const w = walls.get(b); if (w) { w.t = clock; continue; } if (walls.size > 400) return; const s = body([Math.max(.06, b.hx), 5, Math.max(.06, b.hz)], b.cx, 5, b.cz, up, J.EMotionType_Static, STILL); s.mFriction = .6; walls.set(b, { b: make(s, false), t: clock }); } }

    /** size: full size of the box. middle: where its centre is, relative to the thing's own origin. onPose(position, quaternion) is called while it moves. */
    function add({ size, middle, pos, quat, vel, spin = [0, 0, 0], density = 120, life = 14, onPose, onRest = () => {} }) {
      if (live.length >= MAX) remove(live[0]);
      const c = middle.clone().applyQuaternion(quat).add(pos), s = body(size.map((n) => Math.max(.05, n / 2)), c.x, c.y, c.z, quat, J.EMotionType_Dynamic, MOVING);
      s.mFriction = .55; s.mRestitution = .22; s.mAngularDamping = .25; s.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; s.mMassPropertiesOverride.mMass = Math.max(2, size[0] * size[1] * size[2] * density); s.mMotionQuality = J.EMotionQuality_LinearCast;
      wallsNear(c.x, c.z); const b = make(s, true); v.Set(...vel); bodies.SetLinearVelocity(b.GetID(), v); v.Set(...spin); bodies.SetAngularVelocity(b.GetID(), v);
      const o = { b, middle, life, onPose, onRest, still: 0, mass: Math.max(2, size[0] * size[1] * size[2] * density) }; live.push(o); return o;
    }
    function remove(o) { const i = live.indexOf(o); if (i < 0) return; live.splice(i, 1); drop(o.b); o.onRest(); }
    /** throw everything near (x, z) outwards */
    function push(x, z, power = 14, reach = 10) { for (const o of live) { const p = o.b.GetPosition(), dx = p.GetX() - x, dz = p.GetZ() - z, d = Math.hypot(dx, dz) || 1; if (d > reach) continue; const k = power * (1 - d / reach) * o.mass; v.Set(dx / d * k, k * .8, dz / d * k); bodies.AddImpulse(o.b.GetID(), v); } }
    const P = new THREE.Vector3(), Q = new THREE.Quaternion(), T = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    function update(dt, car) {
      if (!live.length) { if (carBody) { drop(carBody); carBody = null; } if (walls.size) { for (const w of walls.values()) drop(w.b); walls.clear(); } return; }
      clock += dt; carry = Math.min(.1, carry + dt);
      if (car) { Q.setFromAxisAngle(Y, car.h); if (!carBody) { const s = body([.92, .55, 2.15], car.x, .85, car.z, Q, J.EMotionType_Kinematic, MOVING); s.mFriction = .4; carBody = make(s, true); } r.Set(car.x, (car.y || 0) + .85, car.z); q.Set(Q.x, Q.y, Q.z, Q.w); bodies.MoveKinematic(carBody.GetID(), r, q, Math.max(dt, .008)); }
      while (carry >= 1 / 60) { carry -= 1 / 60; jolt.Step(1 / 60, 1); }
      for (let i = live.length - 1; i >= 0; i--) {
        const o = live[i], p = o.b.GetPosition(), u = o.b.GetRotation(); Q.set(u.GetX(), u.GetY(), u.GetZ(), u.GetW()); P.set(p.GetX(), p.GetY(), p.GetZ()); wallsNear(P.x, P.z, 7);
        o.onPose(P.sub(T.copy(o.middle).applyQuaternion(Q)), Q); o.life -= dt; o.still = o.b.IsActive() ? 0 : o.still + dt; if (o.life <= 0 || P.y < -6) remove(o);
      }
      for (const [k, w] of walls) if (clock - w.t > 3 || k.dead) { drop(w.b); walls.delete(k); }
    }
    return { add, remove, push, update, get count() { return live.length; } };
  } catch (e) { console.warn('Jolt is not available', e?.message || e); return null; }
}
