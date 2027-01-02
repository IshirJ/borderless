// Loads the licensed concept car and turns it into a few merged meshes the game can drive.
// "Car Concept" by Khronos Group / Darmstadt Graphics Group, CC-BY 4.0, from a CC0 model by Unity Fan. Changed: repainted, logos and plate removed, simplified.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { smallNormals } from './optimize.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const load = (url) => new Promise((ok, no) => new GLTFLoader().load(url, (g) => ok(g.scene), undefined, no));
const box = new THREE.Box3(), v = new THREE.Vector3();

// the files store quantized (small integer) vertices: unpack before moving them into car space
function floats(g) {
  for (const k in g.attributes) { const a = g.attributes[k]; if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
  return g;
}

function gather(root, toCar, pick) {                    // merge every mesh that pick() accepts, one mesh per material
  const by = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !pick(o)) return;
    const g = floats(o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toCar, o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'uv1'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count;
    for (const k of ['uv', 'uv1']) if (!g.attributes[k]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g);
  });
  return [...by].map(([m, gs]) => { const g = mergeGeometries(gs); smallNormals(g); return [m, g]; });
}
const up = (o, re) => { for (; o; o = o.parent) if (re.test(o.name)) return true; return false; };
const nameOf = (o) => { let s = ''; for (; o; o = o.parent) s += ' ' + o.name; return s; };

function frame(root) {                                  // car space: +Z forward, wheels on y = 0, centred
  root.updateMatrixWorld(true); box.setFromObject(root, true);
  let head = null; root.traverse((o) => { if (!head && /Headlight/.test(o.name)) head = o; });
  const c = box.getCenter(new THREE.Vector3()), h = new THREE.Box3().setFromObject(head).getCenter(v);
  const flip = h.z < c.z;
  return new THREE.Matrix4().makeRotationY(flip ? Math.PI : 0).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
}

export function paintMaterial(color, normalMap = null) {
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.03, normalMap });
  if (normalMap) m.normalScale.setScalar(0.25);
  return m;
}

/** The parts of the cabin differ only in which pictures they have, and each mix is one more shader to keep ready. On a phone the missing ones are filled in with a single
    plain point, which changes nothing in the paint, so that they all share one */
function evenMaps(list) {
  const dot = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; }, flat = dot(128, 128, 255), white = dot(255, 255, 255), tint = white.clone(); tint.colorSpace = THREE.SRGBColorSpace; tint.needsUpdate = true;
  for (const m of list) { if (m.type !== 'MeshStandardMaterial' || m.transparent || m.envMap || m.aoMap?.channel !== 1) continue; m.normalMap ||= flat; if (m.side === THREE.DoubleSide) m.map ||= tint; else { m.roughnessMap ||= white; m.metalnessMap ||= white; } }
}

export async function loadCarModel(base = './assets/', { color = '#c23418', mobile = false } = {}) {
  const [hi, lo, tiny] = await Promise.all([load(base + (mobile ? 'car-phone.glb' : 'car.glb')), load(base + (mobile ? 'traffic-near.glb' : 'traffic.glb')), load(base + 'traffic-far.glb')]);
  const M = frame(hi), glass = new THREE.MeshPhysicalMaterial({ color: '#0b1114', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, clearcoat: 1, side: THREE.DoubleSide });
  const mats = {}; hi.traverse((o) => { if (o.isMesh) mats[o.material.name || 'trim'] = o.material; });
  for (const k in mats) {
    const m = mats[k];
    m.aoMapIntensity = 0.9;
    if (/Paint 1/.test(k)) { const p = paintMaterial(color, m.normalMap); p.normalMap && (p.normalMap = m.normalMap); p.aoMap = m.aoMap; mats[k] = p; }
    else if (/Paint 2/.test(k)) { mats[k] = new THREE.MeshPhysicalMaterial({ color: '#101214', metalness: 0.2, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.12, aoMap: m.aoMap }); }
    else if (/Glass/.test(k)) mats[k] = glass;
    else if (/Interior 3/.test(k)) m.color.set('#7d4a2c');           // saddle leather
    else if (/Dashboard/.test(k)) { m.emissiveMap = null; m.emissive.set('#1a0d04'); }   // the source gauge is a fixed picture reading 0
    else if (/Mirror/.test(k)) { m.metalness = 1; m.roughness = 0.03; m.color.set('#e8eef0'); }
    else if (/Headlight|Brakelight|Signallight/.test(k)) m.emissiveIntensity = 0.2;
  }
  if (mobile) evenMaps(Object.values(mats));
  const real = (m) => mats[m.name || 'trim'] || m;
  const isWheel = (o) => up(o, /^Wheel(Front|Rear)/), isSteer = (o) => up(o, /SteeringCylinder|SteeringWheel/);
  const add = (parts, cast) => { const g = new THREE.Group(); for (const [m, geo] of parts) { const k = new THREE.Mesh(geo, real(m)); k.receiveShadow = true; k.castShadow = cast; if (real(m) === glass) k.renderOrder = 5; g.add(k); } return g; };
  const body = add(gather(hi, M, (o) => !isWheel(o) && !isSteer(o)), false);

  // wheels: spin part and fixed caliper, each centred on its own axle
  const wheels = {};
  for (const id of ['FrontL', 'FrontR', 'RearL', 'RearR']) {
    let tyre = null; hi.traverse((o) => { if (o.name === 'Wheel' + id) tyre = o; });
    // the source parks with its front wheels turned: work in the wheel's own space so every wheel starts straight
    const c = new THREE.Vector3().setFromMatrixPosition(tyre.matrixWorld).applyMatrix4(M);
    const keep = new THREE.Vector3().setFromMatrixScale(tyre.matrixWorld);
    const To = new THREE.Matrix4().extractRotation(M).multiply(new THREE.Matrix4().makeScale(keep.x, keep.y, keep.z)).multiply(tyre.matrixWorld.clone().invert()), inW = (o) => up(o, new RegExp('^Wheel' + id));
    const pivot = new THREE.Group(), spin = add(gather(hi, To, (o) => inW(o) && !/BrakePad/.test(nameOf(o))), false);
    pivot.position.copy(c); pivot.add(spin, add(gather(hi, To, (o) => inW(o) && /BrakePad/.test(nameOf(o))), false));
    wheels[id] = { pivot, spin, front: c.z > 0, x: c.x, r: c.y };
  }
  // steering wheel turns about its own column
  let cyl = null; hi.traverse((o) => { if (o.name === 'InteriorSteeringCylinder') cyl = o; });
  const sm = new THREE.Matrix4().multiplyMatrices(M, cyl.matrixWorld), steer = new THREE.Group(), turn = new THREE.Group();
  sm.decompose(steer.position, steer.quaternion, steer.scale);
  turn.add(...add(gather(hi, sm.clone().invert().multiply(M), isSteer), false).children); steer.add(turn);

  // street versions: near and distant traffic, and one merged shape that casts every car's shadow
  const L = frame(lo), near = gather(lo, L, () => true); tiny.updateMatrixWorld(true);
  const far = gather(tiny, L, () => true).filter(([, g]) => g.index.count > 0), caster = mergeGeometries(far.map((f) => f[1]));
  const shadow = new THREE.Mesh(mergeGeometries(near.map((f) => f[1])), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  shadow.castShadow = true;
  const size = box.setFromObject(body).getSize(new THREE.Vector3());
  return { body, wheels, steer, turn, shadow, near, far, caster, mats, size, driverX: steer.position.x };
}
