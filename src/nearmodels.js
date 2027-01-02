// Near forms made from openly licensed models (docs/CREDITS-models.md, built by tools/near-models.mjs): a body, its glass and wheels that turn,
// all from one atlas. closecars.js asks for them by id and still supplies the people. Each is a handful of instanced draws.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// paint: the atlas marks its paintwork (alpha one half), which takes the vehicle's own colour, the same one the far form has
export const NEAR_MODELS = { nycab: { url: 'assets/near/nycab.glb' }, moto: { url: 'assets/near/moto.glb', paint: .6 }, scooter: { url: 'assets/near/scooter.glb', paint: 1 } };
const M = new THREE.Matrix4(), R = new THREE.Matrix4(), T = new THREE.Matrix4(), col = new THREE.Color();

// a phone gets the colour atlas at half size
function halve(t) {
  const i = t.image; if (!i || i.width <= 1024) return;
  const c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); i.close?.(); t.image = c; t.needsUpdate = true;
}

export async function loadNear(scene, id, { mobile, room }) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const g = (await loader.loadAsync(NEAR_MODELS[id].url)).scene, parts = []; g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh) return; const glass = o.material.transparent, wheel = /^wheel/.test(o.name) ? o.name.slice(6) : '';
    const paint = NEAR_MODELS[id].paint;
    if (paint && !glass) { o.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `if ( diffuseColor.a < .75 ) diffuseColor.rgb = mix( diffuseColor.rgb * .4, diffuseColor.rgb * vColor.rgb, ${paint.toFixed(2)} );\ndiffuseColor.a = 1.;`); }; o.material.customProgramCacheKey = () => 'near paint ' + paint; }
    o.material.envMapIntensity = .7; if (glass) o.material.depthWrite = false; 
    // a phone takes the colour atlas alone, at half size: the relief and roughness maps cost it frames (hitch-test)
    if (mobile) { const m = o.material; for (const k of ['normalMap', 'aoMap', 'roughnessMap', 'metalnessMap']) m[k] = null; m.roughness = .42; m.metalness = .12; if (m.map) halve(m.map); }
    o.geometry.computeBoundingBox(); const c = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).getCenter(new THREE.Vector3());
    const m = new THREE.InstancedMesh(o.geometry, o.material, room); m.name = 'traffic near model'; m.frustumCulled = false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < room; i++) m.setColorAt(i, col.set('#fff')); m.count = 0; m.visible = false; if (glass) m.renderOrder = 5; scene.add(m);
    parts.push({ m, own: o.matrixWorld.clone(), wheel, c });
  });
  return {
    tris: parts.reduce((s, p) => s + p.m.geometry.index.count / 3, 0), meshes: parts.map((p) => p.m),
    draw(n, matrix, roll, steer, worn, colour) {
      if (NEAR_MODELS[id].paint) col.set(colour); else col.setScalar(1); col.multiplyScalar(1 - Math.min(.7, worn) * .7);
      for (const p of parts) {
        M.copy(matrix);
        if (p.wheel) { M.multiply(T.makeTranslation(p.c.x, p.c.y, p.c.z)); if (p.wheel[0] === 'f') M.multiply(R.makeRotationY(steer)); M.multiply(R.makeRotationX(roll)).multiply(T.makeTranslation(-p.c.x, -p.c.y, -p.c.z)); }
        p.m.setMatrixAt(n, M.multiply(p.own)); p.m.setColorAt(n, col);
      }
    },
    finish(n, frozen) { for (const { m } of parts) { m.count = n; m.visible = n > 0; if (n && !frozen) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } } },
    dispose() { for (const { m } of parts) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); } },
  };
}
