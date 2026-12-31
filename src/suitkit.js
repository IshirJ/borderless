// SUITKIT - small things the flight suit carries: the Petrel, a winged drone that unfolds from its back, and the made-up names the scan reads out.
import * as THREE from 'three';

const FIRST = ['Ada', 'Bram', 'Celia', 'Dov', 'Esme', 'Farid', 'Greta', 'Hollis', 'Ines', 'Joss', 'Kaya', 'Lorne', 'Mina', 'Nico', 'Oona', 'Pilar', 'Quill', 'Rosa', 'Sami', 'Tove', 'Uma', 'Viggo', 'Wren', 'Yusuf'], LAST = ['Amory', 'Bexley', 'Calloway', 'Drift', 'Eastman', 'Fennick', 'Garrow', 'Hythe', 'Ivers', 'Jessop', 'Kettle', 'Larkin', 'Moreau', 'Nyland', 'Osei', 'Pryor', 'Quay', 'Rourke', 'Salter', 'Tamsin', 'Vance', 'Whitlow'];
const JOB = ['dock hand', 'nurse', 'line cook', 'surveyor', 'student', 'tour guide', 'welder', 'teacher', 'fishmonger', 'clerk', 'plumber', 'barber', 'crane driver', 'baker', 'lifeguard', 'electrician'];
/** always the same name for the same passer-by; nobody real */
export const nameOf = (i) => `${FIRST[(i * 7 + 3) % FIRST.length]} ${LAST[(i * 13 + 5) % LAST.length]}`;
export const jobOf = (i) => JOB[(i * 5 + 2) % JOB.length];

/** one small mesh with colours in its corners: body, swept wings, twin fans and a lit eye. `flap(k)` folds or spreads the wings */
export function buildPetrel() {
  const P = [], N = [], C = [], side = [], col = new THREE.Color();
  const add = (g, hex, s = 0) => { const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); col.set(hex); for (let i = 0; i < q.attributes.position.count; i++) { P.push(...q.attributes.position.array.slice(i * 3, i * 3 + 3)); N.push(...q.attributes.normal.array.slice(i * 3, i * 3 + 3)); C.push(col.r, col.g, col.b); side.push(s); } };
  const wedge = (pts, d) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 1 }).rotateX(Math.PI / 2);
  add(new THREE.CapsuleGeometry(.075, .3, 4, 10).rotateX(Math.PI / 2).scale(1.15, .8, 1), '#0e5a58'); add(new THREE.ConeGeometry(.06, .2, 8).rotateX(Math.PI / 2).translate(0, -.01, .3), '#c4703c'); add(new THREE.BoxGeometry(.05, .02, .3).translate(0, .07, -.04), '#c4703c'); add(new THREE.SphereGeometry(.03, 10, 8).translate(0, .025, .235), '#bffff4'); add(new THREE.CylinderGeometry(.014, .014, .3, 8).rotateX(Math.PI / 2).translate(0, -.075, .12), '#2b3036');
  for (const s of [1, -1]) { const w = wedge([[.05, .13], [.34, .02], [.62, -.2], [.58, -.24], [.3, -.12], [.05, -.13]].map(([x, y]) => [x * s, y]), .018); add(w, '#123f40', s); add(wedge([[.36, -.02], [.62, -.2], [.58, -.235], [.34, -.1]].map(([x, y]) => [x * s, y]), .024), '#c4703c', s); add(new THREE.TorusGeometry(.085, .014, 6, 18).rotateX(Math.PI / 2).translate(s * .235, 0, -.035), '#5a6664', s); add(wedge([[.02, -.2], [.17, -.33], [.13, -.35], [.02, -.27]].map(([x, y]) => [x * s, y]), .012), '#0e5a58', s * .4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(side, 1));
  const U = { uFold: { value: 1 } }, m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .8, roughness: .34 }); m.onBeforeCompile = (sh) => { sh.uniforms.uFold = U.uFold; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float wing; uniform float uFold;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float a=wing*uFold, c=cos(a), s=sin(a); transformed.xy=mat2(c,s,-s,c)*transformed.xy; }'); }; m.customProgramCacheKey = () => 'petrel';
  const mesh = new THREE.Mesh(g, m); mesh.name = 'petrel'; mesh.castShadow = true; mesh.visible = false; mesh.frustumCulled = false; return { mesh, fold: (k) => { U.uFold.value = k; } };
}
