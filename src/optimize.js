// Render less: split city-wide meshes into map cells so the camera and each shadow cascade can cull what they cannot see.
import * as THREE from 'three';
const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), col = new THREE.Color();
const SMALL = 9; // metres: props smaller than this are dropped at distance

// Detail by distance, with nothing to swap and no memory of its own: a cell's triangles are put in order, thickest first, and each frame only those
// that would be at least about a pixel thick from here are drawn. Railings, sills and window edges far away cost nothing; up close all of it is there.
const THICK = [0, .03, .05, .07, .09, .12, .15, .19, .24, .3, .37, .45, .55, .7, .9, 1.2, 1.6];      // metres; steps[i] = how many index entries are at least THICK[i] thick
const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), pn = new THREE.Vector3();
export function byThickness(idx, pos) {
  const bins = THICK.map(() => []);
  for (let i = 0; i < idx.length; i += 3) {
    pa.fromBufferAttribute(pos, idx[i]); pb.fromBufferAttribute(pos, idx[i + 1]); pc.fromBufferAttribute(pos, idx[i + 2]);
    const long = Math.max(pa.distanceTo(pb), pb.distanceTo(pc), pc.distanceTo(pa)), twice = pn.crossVectors(pb.sub(pa), pc.sub(pa)).length(), t = long > 0 ? twice / long : 0;
    let b = THICK.length - 1; while (b > 0 && t < THICK[b]) b--; bins[b].push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const out = [], steps = new Array(THICK.length); for (let b = THICK.length - 1; b >= 0; b--) { for (const v of bins[b]) out.push(v); steps[b] = out.length; }
  return { idx: out, steps };
}
/** how much of a cell to draw when things thinner than `least` metres cannot be seen */
export function drawThick(g, steps, least) { let b = 0; while (b < THICK.length - 1 && THICK[b + 1] <= least) b++; if (g.drawRange.count !== steps[b]) g.setDrawRange(0, steps[b]); }

// A cell that holds next to nothing costs as much to start drawing as a full one. Where cells come out nearly empty they are made larger.
const roomy = (cell, tris, cells, most) => cell * Math.min(most, tris / cells < 400 ? 3 : tris / cells < 1500 ? 2 : 1);
export function chunkWorld(group, { cell = 240, propRange = 420 } = {}) {
  // one material used by coloured and plain copies makes three.js look its shader up again at every switch: plain ones get a white tint, which changes nothing
  const tinted = new Set(); for (const m of group.children) if (m.isInstancedMesh && m.instanceColor) tinted.add(m.material);
  for (const m of group.children) if (m.isInstancedMesh && !m.instanceColor && tinted.has(m.material)) for (let i = 0; i < m.count; i++) m.setColorAt(i, col.setRGB(1, 1, 1));
  const ranged = [], thinned = [], where = {};                       // where[name][i] = [mesh, index] after splitting
  for (const mesh of [...group.children]) {
    if (!mesh.isMesh || mesh.name === 'water') continue;
    const g = mesh.geometry;
    if (mesh.isInstancedMesh) {
      const at = where[mesh.name] = new Array(mesh.count);
      if (mesh.count < 12) { for (let i = 0; i < mesh.count; i++) at[i] = [mesh, i]; continue; }
      const sort = (size) => { const cells = new Map(); for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m4); v.setFromMatrixPosition(m4); const k = Math.floor(v.x / size) + ',' + Math.floor(v.z / size); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); } return cells; };
      let cells = sort(cell); { const size = roomy(cell, mesh.count * (g.index ? g.index.count : g.attributes.position.count) / 3, cells.size, 3); if (size > cell) cells = sort(size); }
      g.computeBoundingSphere();
      for (const ids of cells.values()) {
        const c = new THREE.InstancedMesh(g, mesh.material, ids.length);
        ids.forEach((id, n) => { at[id] = [c, n]; mesh.getMatrixAt(id, m4); c.setMatrixAt(n, m4); if (mesh.instanceColor) { mesh.getColorAt(id, col); c.setColorAt(n, col); } });
        copy(mesh, c); c.computeBoundingSphere(); group.add(c);
        if (g.boundingSphere.radius < SMALL) ranged.push(c);
      }
      group.remove(mesh); mesh.dispose();
    } else {
      const pos = g.attributes.position, n = g.index ? g.index.count : pos.count;
      if (n < 6000) continue;
      const at = g.index ? (i) => g.index.getX(i) : (i) => i, sort = (size) => { const cells = new Map();
        for (let i = 0; i < n; i += 3) {
          const a = at(i), b = at(i + 1), c = at(i + 2), k = Math.floor((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3 / size) + ',' + Math.floor((pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 / size);
          if (!cells.has(k)) cells.set(k, []); cells.get(k).push(a, b, c);
        } return cells; };
      let cells = sort(cell); { const size = roomy(cell, n / 3, cells.size, 3); if (size > cell) cells = sort(size); }
      if (cells.size < 2 || cells.size > 120) continue;
      for (const idx of cells.values()) {
        const p = new THREE.BufferGeometry();          // shares vertex data, owns only its index list
        for (const k in g.attributes) p.setAttribute(k, g.attributes[k]);
        const plain = mesh.name === 'ground', order = plain ? null : byThickness(idx, pos); p.setIndex(order ? order.idx : idx);
        const box = new THREE.Box3(); for (const i of idx) box.expandByPoint(v.fromBufferAttribute(pos, i));
        p.boundingBox = box; p.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        const c = new THREE.Mesh(p, mesh.material); copy(mesh, c); group.add(c); if (order && order.steps[THICK.length - 1] < idx.length) thinned.push([c, order.steps]);
      }
      group.remove(mesh);
    }
  }
  group.userData.where = where;
  // pixel: how many metres one screen pixel covers at one metre away
  return function cull(cam, pixel = 0) {
    for (const [c, steps] of thinned) drawThick(c.geometry, steps, pixel * c.geometry.boundingBox.distanceToPoint(cam));
    for (const c of ranged) c.visible = c.boundingSphere.center.distanceTo(cam) - c.boundingSphere.radius < propRange;
  };
}
function copy(a, b) { b.name = a.name; b.castShadow = a.castShadow; b.receiveShadow = a.receiveShadow; b.renderOrder = a.renderOrder; b.matrixAutoUpdate = false; b.matrix.copy(a.matrix); b.customDepthMaterial = a.customDepthMaterial; }

// The sun's shadow lookup was a third of every frame on Metal (Mac, iPhone). Reading the map is cheap; the slow part was three.js looping over
// its cascade arrays with a variable index. This version uses fixed indices, one rotation for all samples, and skips surfaces facing away from the sun.
export function cheaperShadows(chunk, taps) {
  const swap = (name, from, to) => { const s = chunk[name], out = s.replace(from, to); if (out === s) console.warn('cheaperShadows: three.js changed, ' + name + ' left as it was'); chunk[name] = out; };
  const at = Array.from({ length: taps }, (_, i) => { const r = Math.sqrt((i + .5) / taps), a = i * 2.399963229728653; return `vec2(${(Math.cos(a) * r).toFixed(5)},${(Math.sin(a) * r).toFixed(5)})`; });
  swap('shadowmap_pars_fragment', /shadow = \(\s*texture\( shadowMap[\s\S]*?\) \* 0\.2;/,
    `float sp = sin( phi ), cp = cos( phi ); mat2 turn = mat2( cp, sp, - sp, cp );
    shadow = ( ${at.map((p) => `texture( shadowMap, vec3( shadowCoord.xy + turn * ${p} * radius, shadowCoord.z ) )`).join(' + ')} ) * ${(1 / taps).toFixed(5)};`);
  swap('shadowmap_pars_fragment', /vec4 shadowWorldPosition = vec4\( vSunShadowWorldPosition[\s\S]*?return shadow;/, `
    vec4 at = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadows[ 0 ].shadowNormalBias, 1.0 );
    float depth = vSunShadowWorldPosition.w, shadow = 1.0; vec4 near = sunShadowCascade[ 0 ], far = sunShadowCascade[ 1 ];
    vec2 size = sunLightShadows[ 0 ].shadowMapSize; float k = sunLightShadows[ 0 ].shadowIntensity, bias = sunLightShadows[ 0 ].shadowBias, soft = sunLightShadows[ 0 ].shadowRadius;
    if ( depth >= far.x && depth < far.y ) shadow = mix( getShadow( shadowMap, size, k, bias, soft, sunShadowMatrix[ 1 ] * at ), 1.0, smoothstep( far.z, far.y, depth ) );
    if ( depth < near.y ) shadow = mix( getShadow( shadowMap, size, k, bias, soft, sunShadowMatrix[ 0 ] * at ), shadow, smoothstep( near.z, near.y, depth ) );
    return shadow;`);
  swap('lights_fragment_begin', /\( directLight\.visible && receiveShadow \) \? getSunShadow/, '( directLight.visible && receiveShadow && ( WRAPS || dot( geometryNormal, directLight.direction ) > 0.0 ) ) ? getSunShadow');
  // skin, cloth and leaves take light from behind too: they set defines.WRAPS = 'true' and always ask for the shadow
  chunk.lights_fragment_begin = '#ifndef WRAPS\n#define WRAPS false\n#endif\n' + chunk.lights_fragment_begin;
}

// Quantized normals: 4 bytes per vertex on the graphics card instead of 12, no visible difference.
export function smallNormals(g) {
  const n = g.attributes.normal; if (!n || !(n.array instanceof Float32Array)) return g;
  const q = new Int8Array(n.count * 4); for (let i = 0; i < n.count; i++) { const x = n.getX(i), y = n.getY(i), z = n.getZ(i), l = Math.hypot(x, y, z) || 1; q[i * 4] = Math.round(x / l * 127); q[i * 4 + 1] = Math.round(y / l * 127); q[i * 4 + 2] = Math.round(z / l * 127); }
  g.setAttribute('normal', new THREE.BufferAttribute(q, 4, true)); return g;
}
// Same for vertex colours: 16 bits a channel keeps dark tones smooth (8 bits would band).
export function smallColors(g) {
  const c = g.attributes.color; if (!c || !(c.array instanceof Float32Array)) return g;
  const q = new Uint16Array(c.count * 4); for (let i = 0; i < c.count; i++) for (let k = 0; k < 4; k++) { const v = k < 3 ? c.getComponent(i, k) : 1; if (v > 1 || v < 0) return g; q[i * 4 + k] = Math.round(v * 65535); }
  g.setAttribute('color', new THREE.BufferAttribute(q, 4, true)); return g;
}
