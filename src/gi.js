// GI - bounced light for the whole city, worked out once on a computer (tools/bake-gi.js) and saved as one small 3D texture.
// Consoles trace rays for this every frame. Here a point only looks up what the bake found, which costs three texture reads.
// Everything that moves is lit by it too, so a person in an alley is dark and one by a sunny wall picks up its colour.
import { bytes } from './bytes.js';
import * as THREE from 'three';

export const GRID = { x: [-456, 456], y: [0, 48], z: [-456, 216], n: [76, 8, 56] };      // 12 x 6 x 12 m cells
const MAGIC = 0x4c544749;

/** Swap three.js's seven-read lookup for a three-read one, and let the result replace the open-sky light instead of adding to it. */
export function patchGI(chunks, live = true) {
  chunks.lightprobes_pars_fragment = chunks.lightprobes_pars_fragment.replace(/vec4 s0 =[\s\S]*?return max\( result, vec3\( 0\.0 \) \);/, live ? `
    nz += 2.0; uvZBase /= 3.0 * nz;
    vec4 a = textureLod( probesSH, vec3( uvw.xy, uvZBase ), 0.0 ), b = textureLod( probesSH, vec3( uvw.xy, uvZBase + 1.0 / 3.0 ), 0.0 ), c = textureLod( probesSH, vec3( uvw.xy, uvZBase + 2.0 / 3.0 ), 0.0 );
    vec3 e = vec3( a.x, b.x, c.x ), n = worldNormal;
    vec3 k = vec3( dot( a.yzw, n ), dot( b.yzw, n ), dot( c.yzw, n ) );
    // the softer curve keeps the shaded side of things from going black
    return max( e + k, e * 0.12 );` : '$&').replace('float atlasDepth  = 7.0 * paddedSlices;', live ? '' : '$&');
  if (!live) return;
  // three.js moves the point half a cell along the surface before asking if it is inside. Close to the street that put anything facing slightly down
  // outside the grid, and it lost all bounced light in hard-edged patches. The point itself decides; the lookup is clamped anyway.
  const was = chunks.lightprobes_pars_fragment; chunks.lightprobes_pars_fragment = was.replace('vec3 samplePos = worldPos + worldNormal * spacing * 0.5 * step( 1.5, probesResolution );', 'vec3 samplePos = vec3( worldPos.x, max( worldPos.y, probesMin.y ), worldPos.z );');
  if (was === chunks.lightprobes_pars_fragment) console.warn('gi: three.js changed its light grid test');
  chunks.lights_fragment_begin = chunks.lights_fragment_begin.replace(/if \( probeGrid == UNROLLED_LOOP_INDEX \) irradiance \+= (getLightProbeGridIrradiance\([^;]*?\)) \* probesIntensity\[ i \];/,
    `if ( probeGrid == UNROLLED_LOOP_INDEX ) { giLight = $1 * 1.4 * probesIntensity[ i ]; vec3 edge = min( probeWorldPos - probesMin[ i ], probesMax[ i ] - probeWorldPos ); giMix = step( 0.001, probesIntensity[ i ] ) * smoothstep( 0.0, 14.0, min( edge.x, edge.z ) ) * smoothstep( 0.0, 10.0, edge.y + step( probeWorldPos.y, 20.0 ) * 10.0 ); }`)
    .replace('int probeGrid = - 1;', 'int probeGrid = - 1; vec3 giLight = vec3( 0.0 ); float giMix = 0.0;');
  chunks.lights_fragment_maps = chunks.lights_fragment_maps
    .replace('irradiance += getIBLIrradiance( geometryNormal );', `
      #if NUM_LIGHT_PROBE_GRIDS > 0
        vec3 openSky = irradiance + getIBLIrradiance( geometryNormal );
        irradiance = mix( openSky, giLight, giMix );
        // a place that sees little sky must not mirror the whole sky either
        float skySeen = mix( 1.0, clamp( dot( giLight, vec3( 0.3, 0.6, 0.1 ) ) / max( dot( openSky, vec3( 0.3, 0.6, 0.1 ) ), 1e-3 ), 0.12, 1.15 ), giMix );
      #else
        irradiance += getIBLIrradiance( geometryNormal );
      #endif`)
    .replace('radiance += iblRadiance;', `
      #if NUM_LIGHT_PROBE_GRIDS > 0 && defined( STANDARD )
        iblRadiance *= mix( skySeen, 1.0, 0.25 );
      #endif
      radiance += iblRadiance;`);
}

class Grid extends THREE.Light {
  constructor(texture) {
    super(0xffffff, 1); this.isLightProbeGrid = true; this.texture = texture; this.priority = 0; this.resolution = new THREE.Vector3(...GRID.n);
    this.boundingBox = new THREE.Box3(new THREE.Vector3(GRID.x[0], GRID.y[0], GRID.z[0]), new THREE.Vector3(GRID.x[1], GRID.y[1], GRID.z[1]));
  }
}
/** The saved light, or null when the file is missing: the game then falls back to plain sky light. */
export async function loadGI(url) {
  try {
    const buf = await bytes(url), h = new Uint32Array(buf, 0, 4), [nx, ny, nz] = GRID.n; if (h[0] !== MAGIC || h[1] !== nx || h[2] !== ny || h[3] !== nz) return null;
    const t = new THREE.Data3DTexture(new Uint16Array(buf, 16), nx, ny, 3 * (nz + 2)); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 2; t.needsUpdate = true;
    return new Grid(t);
  } catch (e) { return null; }
}

/* ---------- the bake: a tiny cube picture at every grid point, turned into light from each direction */
export async function bakeGI({ renderer, scene, sky, sun, inside, onProgress = () => {} }) {
  const { LightProbeGridWebGL } = await import('three/addons/lighting/LightProbeGridWebGL.js'), [nx, ny, nz] = GRID.n, size = [GRID.x, GRID.y, GRID.z].map(([a, b]) => b - a), total = nx * ny * nz;
  // in strips: the addon keeps one texture row per point, and a texture can only be 16384 rows tall
  const STRIP = 14, strips = [], dz = size[2] / nz;
  for (let z = 0; z < nz; z += STRIP) { const n = Math.min(STRIP, nz - z), g = new LightProbeGridWebGL(size[0], size[1], n * dz, nx, ny, n); g.position.set((GRID.x[0] + GRID.x[1]) / 2, (GRID.y[0] + GRID.y[1]) / 2, GRID.z[0] + (z + n / 2) * dz); strips.push({ g, z, n }); }
  sky.onBeforeRender = (r, s, cam) => { sky.matrixWorld.makeScale(.06, .06, .06).setPosition(cam.matrixWorld.elements[12], cam.matrixWorld.elements[13], cam.matrixWorld.elements[14]); };      // bring the sky inside the short view distance
  sun.shadow.mapSize.setScalar(8192); scene.updateMatrixWorld(true);
  const step = nx * 7; let did = 0;
  for (const { g, n } of strips) { const all = nx * ny * n; for (let i = 0; i < all; i += step) { const count = Math.min(step, all - i); g.bake(renderer, scene, { cubemapSize: 16, near: .15, far: 300, start: i, count }); renderer.getContext().finish(); onProgress((did += count) / total); await new Promise((ok) => setTimeout(ok)); } }
  // read the picture back, slice by slice
  const out = new THREE.WebGLRenderTarget(nx, ny, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: null }, z: { value: 0 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform highp sampler3D t;uniform int z;void main(){gl_FragColor=texelFetch(t,ivec3(gl_FragCoord.xy,z),0);}', depthTest: false })); quad.frustumCulled = false; const s = new THREE.Scene(); s.add(quad);
  const one = new Float32Array(nx * ny * 4);
  for (const k of strips) { const D = 7 * (k.n + 2); k.raw = new Float32Array(nx * ny * D * 4); quad.material.uniforms.t.value = k.g.texture; for (let z = 0; z < D; z++) { quad.material.uniforms.z.value = z; renderer.setRenderTarget(out); renderer.render(s, cam); renderer.readRenderTargetPixels(out, 0, 0, nx, ny, one); k.raw.set(one, z * nx * ny * 4); } k.g.dispose(); } renderer.setRenderTarget(null);
  // keep the average and the direction (12 numbers a point), as light received by a surface facing that way
  const P = new Float32Array(total * 12), at = (x, y, z) => (z * ny + y) * nx + x, bad = new Uint8Array(total), S = (v, x, y, z, c) => { const k = strips[Math.floor(z / STRIP)]; return k.raw[(((v * (k.n + 2) + z - k.z + 1) * ny + y) * nx + x) * 4 + c]; };
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const o = at(x, y, z), q = o * 12, coef = (i) => S(i >> 2, x, y, z, i & 3); for (let c = 0; c < 3; c++) { P[q + c * 4] = coef(c) * .886227; P[q + c * 4 + 1] = coef(9 + c) * 1.023328; P[q + c * 4 + 2] = coef(3 + c) * 1.023328; P[q + c * 4 + 3] = coef(6 + c) * 1.023328; }
    if (inside(GRID.x[0] + (x + .5) * size[0] / nx, GRID.y[0] + (y + .5) * size[1] / ny, GRID.z[0] + (z + .5) * size[2] / nz)) bad[o] = 1;
  }
  // points buried in a building know nothing: borrow from the nearest ones outside, so walls do not leak light or dark
  let left = bad.reduce((a, b) => a + b, 0); const buried = left;
  for (let pass = 0; left && pass < 12; pass++) { const fix = []; for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const o = at(x, y, z); if (!bad[o]) continue; const sum = new Float32Array(12); let n = 0; for (const [a, b, c, w] of [[1, 0, 0, 1], [-1, 0, 0, 1], [0, 0, 1, 1], [0, 0, -1, 1], [0, 1, 0, .25]]) { const X = x + a, Y = y + b, Z = z + c; if (X < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; const p = at(X, Y, Z); if (bad[p]) continue; for (let i = 0; i < 12; i++) sum[i] += P[p * 12 + i] * w; n += w; } if (n) fix.push([o, sum.map((v) => v / n)]); } for (const [o, v] of fix) { P.set(v, o * 12); bad[o] = 0; left--; } }
  const file = new ArrayBuffer(16 + nx * ny * 3 * (nz + 2) * 8), H = new Uint16Array(file, 16); new Uint32Array(file, 0, 4).set([MAGIC, nx, ny, nz]); let peak = 0;
  for (let c = 0; c < 3; c++) for (let z = -1; z <= nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const q = at(x, y, Math.min(nz - 1, Math.max(0, z))) * 12 + c * 4, o = (((c * (nz + 2) + z + 1) * ny + y) * nx + x) * 4; for (let i = 0; i < 4; i++) { const v = P[q + i]; peak = Math.max(peak, v); H[o + i] = THREE.DataUtils.toHalfFloat(Math.max(-60000, Math.min(60000, v))); } }
  if (!(peak > .5)) throw new Error('the bake came out black, nothing saved');
  return { file, buried, peak };
}
