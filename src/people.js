// BORDERLESS: scanned-quality people (Microsoft Rocketbox, MIT) driven by motion capture.
// Captured gait first, then layers on top of it in this order: overlap springs, upper-body action (IK),
// inertialized state changes, leg IK (foot lock and stride warp). A ragdoll replaces the lot when knocked down.
import { hasPics, pic } from './pics.js';
import { bytes } from './bytes.js';
import * as THREE from 'three';
import { shrink } from './lean.js';
import { smallNormals } from './optimize.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const frac = (v) => v - Math.floor(v);

const WALK = 1.6, SPRINT = 5.5, READY = 2.9, GRAVITY = 15, JUMP_V = Math.sqrt(2 * GRAVITY * 1.1), RADIUS = 0.35;
const PEDS = ['ped0', 'ped1', 'ped2'];                 // the bodies the police, gang and clerk outfits are cut for
const STILL = ['phone', 'talk', 'listen', 'look'];      // captured things to do while standing, on top of the plain idle
const TUNE = {
  windUp: 0.07, hang: 0.6, hangV: 1.4,                 // jump: how long the legs fold on the way up (s), gravity share and speed band at the apex
  drain: 9, refill: 6, winded: 0.2,                    // stamina (s to empty, s to fill, share needed to sprint again)
  vaultMin: 0.15, vaultMax: 1.2, vaultFrom: 2.5,       // obstacle height (m) and speed needed to vault
  comboGap: 0.45, guard: 1.6,                          // s to chain the next punch, s the fists stay up
  getUpAfter: 2.4, getUp: 1.25, inert: 16,             // ragdoll (s) and inertialization decay rate
  lockMax: 0.34, warpMin: 0.75, warpMax: 1.3,          // foot lock reach (m) and stride warp limits
};
const GAITS = ['walk', 'run', 'sprint'], SIDES = ['L', 'R'];
const HOLDS = ['none', 'bat', 'pistol', 'smg', 'shotgun', 'rifle', 'grenade', 'molotov', 'sniper', 'launcher'];
// two-handed guns: how far ahead of the grip the other hand sits, and how hard each gun kicks
const LONG = { smg: { fore: 0.17 }, shotgun: { fore: 0.24 }, rifle: { fore: 0.24 }, sniper: { fore: 0.24 }, launcher: { fore: 0.21 } }, KICK = { smg: 9, rifle: 11, pistol: 17, shotgun: 30, grenade: 20, molotov: 20, sniper: 34, launcher: 26 };
// upper-body poses as numbers, so telling them apart every frame builds no strings
const K = { free: 0, up: 7, aimPistol: 8, aimLong: 9, batReady: 10, guard: 11, lowLong: 12, cocked: 13, punch: 14, vault: 20, air: 40, gettingUp: 80, restart: -1 };

/* ---------- loading ---------- */
export async function loadPeople(base = './assets/people/', { mobile = false } = {}) {
  const gltf = new GLTFLoader(), tl = new THREE.TextureLoader();
  const res = await fetch(base + 'people.json');
  if (!res.ok) throw new Error('people.json: ' + res.status);
  const meta = await res.json();
  const tex = async (file, srgb, cutout) => {
    if (hasPics()) try { return await pic(file.split('.')[0], { srgb }); } catch (e) { console.warn(file, e?.message || e); }      // hair is stored with its colour already multiplied in
    const t = await tl.loadAsync(base + file); if (mobile) shrink(t, srgb ? 512 : 256);
    t.premultiplyAlpha = !!cutout;                       // no dark fringe from the empty pixels between hairs
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const anims = {};
  await Promise.all(Object.keys(meta.clips).map(async (sex) => { anims[sex] = (await gltf.parseAsync(await bytes(`${base}anim_${sex}.glb`), base)).animations; }));

  const models = {};
  await Promise.all(Object.entries(meta.people).map(async ([id, p]) => {
    const [g, bc, bn, hc, hn, bm, hm, op] = await Promise.all([
      bytes(base + id + '.glb').then((b) => gltf.parseAsync(b, base)),
      tex(id + '_body_color.jpg', true), tex(id + '_body_normal.jpg'),
      tex(id + '_head_color.jpg', true), tex(id + '_head_normal.jpg'),
      tex(id + '_body_mask.jpg'), tex(id + '_head_mask.jpg'),
      p.opacity ? tex(id + '_opacity.png', true, true) : null,
    ]);
    const maps = { body: { map: bc, normalMap: bn, mask: bm }, head: { map: hc, normalMap: hn, mask: hm }, opacity: op && { map: op } };
    // positions are stored packed: this takes a point of the mesh to metres above the ground, standing straight
    p.tones.hem = HEM[id]; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isSkinnedMesh) p.tones.rest ||= new THREE.Matrix4().multiplyMatrices(o.skeleton.bones[0].matrixWorld, o.skeleton.boneInverses[0]).multiply(o.bindMatrix); });
    const mats = suit(maps, p.tones);
    g.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const part = maps[o.material.name] ? o.material.name : 'body';
      o.material = mats[part]; o.userData.part = part;
      // baked with the body: how much open sky each point sees, and how far a hair stands off the scalp
      const c = o.geometry.attributes.color; if (c) { o.geometry.deleteAttribute('color'); o.geometry.setAttribute('shade', c); }
      o.castShadow = o.receiveShadow = true;
    });
    joinParts(g.scene);
    if (op && !p.tones.wrap) roundHair(g.scene);
    // clips: keep only tracks this skeleton has, and fit the pelvis height to this body
    const bones = new Set(); g.scene.traverse((o) => bones.add(o.name));
    const info = meta.clips[p.sex], fit = p.hip / info.idle.hip, clips = {};
    for (const src of anims[p.sex]) {
      const tracks = src.tracks.filter((t) => bones.has(t.name.split('.')[0])).map((t) => {
        if (!t.name.endsWith('.position')) return t;
        const c = t.clone(); for (let i = 0; i < c.values.length; i++) c.values[i] *= fit; return c;
      });
      clips[src.name] = new THREE.AnimationClip(src.name, src.duration, tracks);
    }
    const stride = {};
    for (const k of Object.keys(info)) stride[k] = info[k].stride * p.scale * 100 * fit;
    models[id] = { scene: g.scene, clips, info, stride, meta: p, maps };
  }));
  return (loaded.people = { models, meta });
}
/** the people of this page once they are loaded, for parts of the world that dress their own (src/doubles.js) */
export const loaded = { people: null };

/* ---------- what people are made of ----------
   One shader patch on the standard material, in three parts (body, head, hair). It changes how direct light lands:
   skin scatters it and goes red where it turns away, cloth has a soft fuzz at the edges, hair has two highlights along the strands. */
const srgb = (c) => new THREE.Color(c);
let detailTex = null;
// two tiling reliefs in one small texture: red/green a woven cloth, blue/alpha skin pores
function detail() {
  if (detailTex) return detailTex;
  const n = 128, h = [new Float32Array(n * n), new Float32Array(n * n)], out = new Uint8Array(n * n * 4);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const thread = Array.from({ length: 64 }, () => 0.75 + rnd() * 0.5);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // a 2/1 twill: rounded threads with a diagonal step
    const a = (x + y) / 8, b = (x - y) / 4;
    h[0][y * n + x] = Math.abs(Math.sin(a * Math.PI)) * thread[Math.floor(a) % 16 * 2] * 0.9 + Math.sin(b * Math.PI) * 0.25 + rnd() * 0.25;
  }
  for (let k = 0; k < 900; k++) {
    const cx = rnd() * n, cy = rnd() * n, rad = 1.2 + rnd() * 2.2, d = 0.4 + rnd() * 0.6;
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) h[1][((Math.floor(cy) + y + n) % n) * n + (Math.floor(cx) + x + n) % n] -= d * Math.exp(-(x * x + y * y) / (rad * rad));
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 2; k++) {
    const H = h[k], dx = H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n], dy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x];
    out[(y * n + x) * 4 + k * 2] = clamp(128 - dx * 70, 0, 255); out[(y * n + x) * 4 + k * 2 + 1] = clamp(128 - dy * 70, 0, 255);
  }
  detailTex = new THREE.DataTexture(out, n, n); detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.magFilter = THREE.LinearFilter; detailTex.minFilter = THREE.LinearMipmapLinearFilter; detailTex.generateMipmaps = true; detailTex.anisotropy = 4; detailTex.needsUpdate = true;
  return detailTex;
}

// how high above the ground each body's top ends and its trousers begin, standing straight (metres)
const HEM = { ped0: 0.94, ped1: 0.96, ped2: 0.88, ped3: 0.89, ped4: 0.955, ped5: 1.02, ped6: 0.41, ped7: 0.95, ped8: 0.95, ped9: 1.02, ped10: 0.95 };
const HEAD_GLSL = /* glsl */`
uniform sampler2D pMask, pDetail; uniform vec3 pTop, pLegs, pTone, pHair; uniform vec4 pDye; uniform float pHem; varying vec2 vShade; varying vec2 vRest;
float pSkin = 0.0, pCloth = 0.0, pStrand = 0.0, pEye = 0.0, pThin = 0.0, pNoise = 0.0; vec3 pGeoN, pLift = vec3( 0.0 );
`;
const LIGHT_GLSL = /* glsl */`
// light that has passed the edge of a shadow has travelled through skin: the green and blue are gone first
vec3 pShade( float s ) { return mix( vec3( s ), pow( vec3( s ), vec3( 0.8, 1.0, 1.08 ) ), pSkin ); }
void RE_Direct_Person( const in IncidentLight light, const in vec3 gp, const in vec3 N, const in vec3 V, const in vec3 cc, const in PhysicalMaterial material, inout ReflectedLight r ) {
  float raw = dot( N, light.direction ), nl = saturate( raw ), nv = saturate( dot( N, V ) );
  vec3 L = light.direction, H = normalize( L + V );
  // each colour spreads a different distance; red reads the smooth surface, blue the bumpy one
  vec3 soft = vec3( mix( raw, dot( pGeoN, L ), 0.7 ), mix( raw, dot( pGeoN, L ), 0.3 ), raw );
  vec3 w = pSkin * vShade.x * vShade.x * vec3( 0.17, 0.08, 0.05 ) + pCloth * 0.06 + pStrand * 0.3;
  vec3 spread = saturate( ( mix( vec3( raw ), soft, pSkin ) + w ) / ( ( 1.0 + w ) * ( 1.0 + w * 0.6 ) ) );
  vec3 F = F_Schlick( material.specularColor, material.specularF90, saturate( dot( V, H ) ) );
  r.directDiffuse += light.color * spread * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
  // sun through the ears
  float through = saturate( dot( V, - L ) * 0.6 + 0.4 ) * saturate( 0.35 - raw );
  r.directDiffuse += light.color * pThin * through * vec3( 0.13, 0.03, 0.012 );
  if ( pStrand > 0.01 ) {
    vec3 up = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz, T = normalize( up - N * dot( N, up ) + vec3( 1e-3, 0.0, 0.0 ) );
    vec3 T1 = normalize( T + N * ( 0.08 + pNoise * 0.2 ) ), T2 = normalize( T + N * ( - 0.14 + pNoise * 0.3 ) );
    float a = dot( T1, H ), b = dot( T2, H ), lit = smoothstep( - 0.15, 0.45, raw );
    float one = pow( max( 1.0 - a * a, 0.0 ), 55.0 ), two = pow( max( 1.0 - b * b, 0.0 ), 14.0 );
    vec3 dye = sqrt( max( material.diffuseColor, vec3( 0.0 ) ) );
    r.directSpecular += pStrand * light.color * lit * ( one * 0.018 + two * 0.04 * dye );
    // loose hairs glow when the sun is behind the head
    r.directSpecular += pStrand * light.color * dye * pow( saturate( dot( V, - L ) ), 5.0 ) * pow( 1.0 - nv, 2.0 ) * 0.16;
  }
  float gloss = 1.0 - pStrand;
  if ( gloss > 0.01 && nl > 0.0 ) {
    vec3 s = BRDF_GGX( L, V, N, material );
    if ( pSkin > 0.3 ) { PhysicalMaterial oil = material; oil.roughness = material.roughness * 0.55; s = mix( s, BRDF_GGX( L, V, N, oil ), 0.22 ); }
    r.directSpecular += light.color * nl * s * gloss;
  }
  r.directDiffuse += pCloth * light.color * saturate( raw + 0.25 ) * pow( 1.0 - nv, 3.0 ) * ( material.diffuseContribution * 0.22 + 0.012 );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Person
`;
// four-colour field camouflage, original pattern: soft blobs in two sizes. The same recipe paints the vests and helmets (camoAt below).
const CAMO_GLSL = /* glsl */`
  uniform float pCamo;
  float cHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float cNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( cHash( i ), cHash( i + vec2( 1, 0 ) ), f.x ), mix( cHash( i + vec2( 0, 1 ) ), cHash( i + 1.0 ), f.x ), f.y ); }
  vec3 camo( vec2 p ) { float a = cNoise( p ) * 0.7 + cNoise( p * 2.7 + 9.0 ) * 0.3, b = cNoise( p * 1.3 + 31.0 ) * 0.65 + cNoise( p * 3.4 + 5.0 ) * 0.35, c = cNoise( p * 1.9 + 77.0 ) * 0.6 + cNoise( p * 4.3 ) * 0.4;
    vec3 k = vec3( 0.150, 0.155, 0.080 ); k = mix( k, vec3( 0.290, 0.245, 0.140 ), smoothstep( 0.56, 0.585, a ) ); k = mix( k, vec3( 0.062, 0.080, 0.036 ), smoothstep( 0.55, 0.575, b ) ); return mix( k, vec3( 0.040, 0.030, 0.019 ), smoothstep( 0.63, 0.65, c ) ); }
`;
const DYE_GLSL = /* glsl */`
  { float l = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, pTop * clamp( pow( l / pDye.z, 0.8 ), 0.25, 1.7 ), pm.g * pDye.x );
    diffuseColor.rgb = mix( diffuseColor.rgb, pLegs * clamp( pow( l / pDye.w, 0.8 ), 0.25, 1.7 ), pm.b * pDye.y );
    if ( pCamo > 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, camo( vMapUv * 26.0 ) * clamp( pow( l / mix( pDye.w, pDye.z, step( pm.b, pm.g ) ), 0.8 ), 0.45, 1.35 ), max( pm.g, pm.b ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), pTone, pm.r ); }`;
const PART_GLSL = {
  body: { map: `vec4 pm = texture2D( pMask, vMapUv );
      { float body = step( pHem - 0.02, vRest.y ) * step( vRest.y, pHem + ( pHem < 0.6 ? 0.9 : 0.22 ) ) * step( vRest.x, 0.17 ); pm.r *= 1.0 - body; float cl = mix( pm.g + pm.b, 1.0, body ), up = max( smoothstep( -1.0, 1.0, ( vRest.y - pHem ) / max( fwidth( vRest.y ), 0.001 ) ), step( 0.26, vRest.x ) * step( 0.7, vRest.y ) ); pm.g = cl * up; pm.b = cl - pm.g; }      // the hem is a line at one height: the painted split between top and trousers is ragged
      ${DYE_GLSL}
      pSkin = pm.r; pCloth = max( pm.g, pm.b );`,
    rough: 'roughnessFactor = mix( mix( 0.55, 0.95, pCloth ), 0.52, pSkin );' },
  head: { map: `vec4 pm = texture2D( pMask, vMapUv ); pEye = pm.b;
      #ifdef P_WRAP
        pCloth = pm.r;
      #else
        pStrand = pm.r;
      #endif
      pSkin = saturate( 1.0 - pm.r * 1.2 - pEye );
      float grey = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
      diffuseColor.rgb *= mix( vec3( 1.0 ), pTone, pSkin ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( grey ), diffuseColor.rgb, 0.75 ) * pHair, pStrand ); diffuseColor.rgb *= 1.0 - 0.45 * pEye;
      vec2 ear = ( vec2( abs( vMapUv.x - 0.5 ), vMapUv.y ) - vec2( 0.25, 0.655 ) ) / vec2( 0.045, 0.08 ); pThin = pSkin * smoothstep( 1.1, 0.5, length( ear ) );`,
    // forehead and nose are oilier than the cheeks
    rough: `{ vec2 z = ( vMapUv - vec2( 0.5, 0.7 ) ) / vec2( 0.055, 0.13 ); float oil = exp( - dot( z, z ) );
      roughnessFactor = mix( 0.6, 0.6 - 0.17 * oil - 0.25 * pm.g, pSkin ); roughnessFactor = mix( roughnessFactor, 0.9, pCloth ); roughnessFactor = mix( roughnessFactor, 0.06, pEye ); }` },
  opacity: { map: `diffuseColor.rgb = min( diffuseColor.rgb / pow( max( diffuseColor.a, 0.03 ), 2.2 ), vec3( 0.62 ) );
      #ifdef P_WRAP
        pCloth = 1.0;
      #else
        pStrand = 1.0; float grey = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
        diffuseColor.rgb = mix( vec3( grey ), diffuseColor.rgb, 0.75 ) * pHair * mix( 0.8, 1.2, vShade.y );
      #endif
      // thin strands would vanish in the smaller mip levels: thicken them with distance
      { vec2 t = fwidth( vMapUv ) * 512.0; diffuseColor.a *= 1.0 + 0.3 * max( 0.0, log2( max( max( t.x, t.y ), 1.0 ) ) ); }`,
    rough: 'roughnessFactor = 0.8;' },
};
// `simple` (people far away) keeps the colours and the baked shade, and drops the rest
function partMaterial(part, map, tones, look, simple) {
  const hair = part === 'opacity', g = PART_GLSL[part];
  const mat = new THREE.MeshStandardMaterial({ map: map.map, normalMap: simple ? null : map.normalMap || null, roughness: 0.9 });
  if (map.normalMap && !simple) mat.normalScale.setScalar(part === 'body' ? 1.35 : 1);
  if (hair) Object.assign(mat, { side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
  mat.defines = { ...mat.defines, P_LIFT: part === 'body' ? '0.1' : '0.36' };      // the neck sits under the head: reading its shadow far out would let the sun through
  if (tones.wrap) mat.defines.P_WRAP = '';
  const u = look.uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { pMask: { value: map.mask || null }, pDetail: { value: detail() } });
    sh.vertexShader = 'attribute vec4 shade; varying vec2 vShade; varying vec2 vRest;\n#ifdef USE_SKINNING\nuniform mat4 pRest;\n#endif\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vShade = shade.xy;\n#ifdef USE_SKINNING\n vec3 rest = ( pRest * vec4( position, 1.0 ) ).xyz; vRest = vec2( abs( rest.x ), rest.y );\n#else\n vRest = vec2( abs( position.x ), position.y );\n#endif');
    let f = HEAD_GLSL + (part === 'body' ? CAMO_GLSL : '') + sh.fragmentShader;
    f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + g.map).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + g.rough);
    // light a hair card the same from either side, like the scalp under it
    if (hair && !tones.wrap) f = f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection; nonPerturbedNormal = normal;');
    if (!simple) {
      f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        pGeoN = nonPerturbedNormal;
        ${hair ? 'pNoise = texture2D( pDetail, vMapUv * 5.0 ).b - 0.5;' : `{ vec4 d = texture2D( pDetail, vMapUv * ${part === 'body' ? '44.0' : '9.0'} ) - 0.502; pNoise = d.b;
          vec2 k = d.rg * pCloth * 0.28 + d.ba * pSkin * ${part === 'body' ? '0.3' : '0.34'}; normal = normalize( normal + tbn[ 0 ] * k.x + tbn[ 1 ] * k.y ); }`}`)
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT_GLSL)
        .replace('#include <shadowmap_pars_fragment>', liftedShadow(THREE.ShaderChunk.shadowmap_pars_fragment))
        .replace('#include <lights_fragment_begin>', scatterShadows(THREE.ShaderChunk.lights_fragment_begin));
    }
    f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor = mix( material.specularColor, vec3( 0.028 ), pSkin ) * ( 1.0 - 0.75 * pCloth ) * ( 1.0 - 0.8 * pStrand ); material.specularColorBlended = material.specularColor;
        material.specularF90 = 1.0 - 0.85 * max( pStrand, pCloth );`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float open = vShade.x * vShade.x * ( 1.5 - 0.5 * vShade.x );
          reflectedLight.indirectDiffuse *= mix( vec3( open ), pow( vec3( open ), vec3( 0.7, 1.0, 1.1 ) ), pSkin );
          reflectedLight.indirectSpecular *= open * open; reflectedLight.directDiffuse *= mix( 1.0, open, 0.4 ); reflectedLight.directSpecular *= mix( 1.0, open, 0.6 ); }`);
    sh.fragmentShader = f;
  };
  mat.defines = { ...mat.defines, WRAPS: 'true' };      // see cheaperShadows in optimize.js
  const key = `person-${part}-${simple ? 'far' : 'near'}${tones.wrap ? '-wrap' : ''}`;
  mat.customProgramCacheKey = () => key;
  if (part === 'body') mat.userData.cloth = true;
  if (part === 'head') mat.userData.skin = true;
  return mat;
}
// Tint the shadow edge on skin. Where the body turns away from the sun its shadow is read a hand's breadth further out, so a person
// standing in the shade of a building gets no glow, and one in the open still does. Plain shadows if three.js changes its code.
function scatterShadows(chunk) {
  return chunk.replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow[^;]*?getSunShadow[^;]*);/g, (_, test) => `
    pLift = transformNormalByInverseViewMatrix( directLight.direction, viewMatrix ) * P_LIFT * ( 1.0 - pCloth ) * smoothstep( 0.12, - 0.12, dot( pGeoN, directLight.direction ) );
    directLight.color *= pShade( ${test.replace(/&& dot\( geometryNormal, directLight\.direction \) > 0\.0/, '')} );`);
}
const liftedShadow = (chunk) => chunk.replace(/vSunShadowWorldPosition\.xyz \+/g, 'vSunShadowWorldPosition.xyz + pLift +');
const WHITE = [1, 1, 1];
// one person's colours: shared by their near and far materials
function makeLook(tones, { top = null, legs = null, hair = WHITE, tan = 1, camo = 0 } = {}) {
  const lum = (c) => Math.max(0.004, c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1), s = tones.skin, fair = lum(s) > 0.25;
  // the scans were lit differently: bring fair skin to one believable colour, leave dark skin nearly as it is
  const want = fair ? [0.52, 0.315, 0.215] : [s[0], s[1] * 1.08, s[2] * 1.2];
  const uniforms = { pHem: { value: tones.hem ?? 0.94 }, pRest: { value: tones.rest || new THREE.Matrix4() }, pCamo: { value: camo }, pTop: { value: srgb(top || '#fff') }, pLegs: { value: srgb(legs || '#fff') }, pHair: { value: new THREE.Color(...hair) },
    pTone: { value: new THREE.Color(...want.map((v, i) => clamp(v / s[i], 0.6, 1.3) * tan)) },
    pDye: { value: new THREE.Vector4(top ? 1 : 0, legs ? 1 : 0, lum(tones.shirt), lum(tones.legs)) } };
  return { uniforms, near: null, far: null };
}
function suit(maps, tones, colours) {
  const look = makeLook(tones, colours), make = (simple) => Object.fromEntries(Object.entries(maps).filter((e) => e[1]).map(([part, m]) => { const mat = partMaterial(part, m, tones, look, simple); mat.userData.dye = look.uniforms; return [part, mat]; }));
  const near = make(false); Object.defineProperty(near, 'look', { value: look }); look.near = near; look.far = make(true);
  return near;
}
// Hair cards are flat sheets: shaded as such they look like strips of plastic. Give them the normals of the round head under them.
function roundHair(scene) {
  let cards = null, head = null; scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.userData.part === 'opacity') cards = o; if (o.userData.part === 'head') head = o; });
  if (!cards || !head) return;
  const box = new THREE.Box3(), v = new THREE.Vector3(), top = new THREE.Vector3(), inv = new THREE.Matrix4().copy(head.matrixWorld).invert(), P = head.geometry.attributes.position;
  let y = -1e9; for (let i = 0; i < P.count; i++) y = Math.max(y, v.fromBufferAttribute(P, i).applyMatrix4(head.matrixWorld).y);
  for (let i = 0; i < P.count; i++) if (v.fromBufferAttribute(P, i).applyMatrix4(head.matrixWorld).y > y - 0.2) box.expandByPoint(v);
  box.getCenter(top); top.y = y - 0.12;
  const pos = cards.geometry.attributes.position, n = new Float32Array(pos.count * 3), c = new THREE.Vector3(), N = head.geometry.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(head.matrixWorld);
  // the scalp near the top of the head, as plain numbers
  const S = [], w = new THREE.Vector3(); for (let i = 0; i < P.count; i += 1) { v.fromBufferAttribute(P, i).applyMatrix4(head.matrixWorld); if (v.y < y - 0.45) continue; w.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); S.push(v.x, v.y, v.z, w.x, w.y, w.z); }
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(cards.matrixWorld);
    c.copy(top); c.y += Math.min(0, v.y - top.y) * 0.85;               // long hair hangs: it faces out, not down
    w.copy(v).sub(c).normalize().multiplyScalar(0.25);
    for (let k = 0; k < S.length; k += 6) {                            // and mostly the way the scalp under it does, so the two shade as one
      const d = (S[k] - v.x) ** 2 + (S[k + 1] - v.y) ** 2 + (S[k + 2] - v.z) ** 2; if (d > 0.0036) continue;
      const e = Math.exp(-d / 0.0005) * 0.5; w.x += S[k + 3] * e; w.y += S[k + 4] * e; w.z += S[k + 5] * e;
    }
    w.normalize().transformDirection(inv).toArray(n, i * 3);
  }
  cards.geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3));
}

// the source files come in up to eleven pieces: one mesh per material means a third of the draw calls
function joinParts(scene) {
  const by = new Map(); scene.traverse((o) => { if (o.isSkinnedMesh) { const k = o.material.uuid + o.skeleton.uuid + o.parent.uuid; if (!by.has(k)) by.set(k, []); by.get(k).push(o); } });
  for (const L of by.values()) {
    if (L.length < 2 || L.some((o) => !o.matrix.equals(L[0].matrix) || !o.bindMatrix.equals(L[0].bindMatrix))) continue;
    const g = mergeGeometries(L.map((o) => o.geometry)); if (!g) continue;
    L[0].geometry = g; for (const o of L.slice(1)) o.removeFromParent();
  }
}

/* ---------- shared maths (scratch objects: nothing here allocates while running) ---------- */
const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const v5 = new THREE.Vector3(), v6 = new THREE.Vector3(), v7 = new THREE.Vector3(), v8 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), q4 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const wpos = (b, out) => out.setFromMatrixPosition(b.matrixWorld);
const wquat = (b, out) => { b.matrixWorld.decompose(v8, out, v7); return out; };
// quaternion whose Y is `up` and whose X is as close to `side` as possible
function basis(out, side, up) {
  v6.copy(up).normalize(); v7.crossVectors(side, v6).normalize(); v8.crossVectors(v6, v7);
  return out.setFromRotationMatrix(m1.makeBasis(v8, v6, v7));
}
// same, from a finger direction and a thumb direction (the two things a hand pose is made of)
function handBasis(out, fingers, thumb) {
  v6.copy(fingers).normalize(); v7.copy(thumb).addScaledVector(v6, -thumb.dot(v6)).normalize(); v8.crossVectors(v6, v7);
  return out.setFromRotationMatrix(m1.makeBasis(v6, v7, v8));
}
// rotation vector (axis * angle) and back
function qLog(q, out) {
  const s = q.w < 0 ? -1 : 1, n = Math.hypot(q.x, q.y, q.z);
  if (n < 1e-7) return out.set(0, 0, 0);
  const k = 2 * Math.atan2(n, q.w * s) / n * s; return out.set(q.x * k, q.y * k, q.z * k);
}
function qExp(v, out) {
  const a = v.length(); if (a < 1e-7) return out.identity();
  const k = Math.sin(a / 2) / a; return out.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2));
}
// damped spring, safe at any step the game can take
function spring(s, target, k, c, dt) {
  for (let t = dt; t > 1e-6; t -= 1 / 90) { const h = Math.min(t, 1 / 90); s.v += ((target - s.x) * k - s.v * c) * h; s.x += s.v * h; }
  return s.x;
}
const newSpring = () => ({ x: 0, v: 0 });

/* ---------- weapons and outfits: plain original shapes, shared between characters ---------- */
let kit = null;
function getKit() {
  if (kit) return kit;
  const metal = new THREE.MeshStandardMaterial({ color: '#25272b', roughness: 0.42, metalness: 0.75 });
  const grip = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.85 });
  const walnut = new THREE.MeshStandardMaterial({ color: '#5b3620', roughness: 0.55 });
  const wood = new THREE.MeshStandardMaterial({ color: '#9c6b3f', roughness: 0.6 });
  const box = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z);
  const tube = (r, l, x, y, z) => new THREE.CylinderGeometry(r, r, l, 8).rotateX(Math.PI / 2).translate(x, y, z);
  const bat = new THREE.LatheGeometry([[0, -0.12], [0.026, -0.12], [0.026, -0.1], [0.015, -0.085], [0.016, 0.12], [0.026, 0.34], [0.034, 0.52], [0.033, 0.66], [0.022, 0.69], [0, 0.695]].map((p) => new THREE.Vector2(p[0], p[1])), 12);
  kit = {
    shotgun: { parts: [
      [mergeGeometries([box(0.036, 0.062, 0.2, 0, 0.052, 0.035), tube(0.0115, 0.56, 0, 0.074, 0.39), tube(0.0125, 0.42, 0, 0.047, 0.32), box(0.016, 0.03, 0.012, 0, 0.06, 0.53), box(0.006, 0.01, 0.006, 0, 0.09, 0.66), box(0.006, 0.006, 0.07, 0, -0.012, 0.035), box(0.006, 0.03, 0.006, 0, 0.004, 0.07)]), metal],
      [mergeGeometries([new THREE.CylinderGeometry(0.023, 0.021, 0.16, 10).rotateX(Math.PI / 2).scale(1, 0.9, 1).translate(0, 0.044, 0.25), box(0.03, 0.044, 0.13, 0, 0.026, -0.11, -0.38), box(0.034, 0.05, 0.16, 0, -0.004, -0.215, -0.2), box(0.034, 0.05, 0.12, 0, -0.034, -0.235, 0.08)]), walnut],
      [box(0.035, 0.098, 0.014, 0, -0.026, -0.3, 0.04), grip]], muzzle: [0, 0.074, 0.68] },
    rifle: { parts: [
      [mergeGeometries([box(0.04, 0.066, 0.25, 0, 0.055, 0.05), tube(0.0095, 0.22, 0, 0.066, 0.43), tube(0.014, 0.05, 0, 0.066, 0.545), box(0.008, 0.034, 0.012, 0, 0.09, 0.4), box(0.02, 0.022, 0.05, 0, 0.1, -0.03)]), metal],
      [mergeGeometries([box(0.044, 0.054, 0.19, 0, 0.056, 0.255), box(0.03, 0.1, 0.044, 0, -0.022, -0.012, 0.22), box(0.026, 0.08, 0.052, 0, -0.005, 0.115, -0.1), box(0.026, 0.07, 0.052, 0, -0.068, 0.129, -0.32), box(0.026, 0.06, 0.05, 0, -0.121, 0.153, -0.54), box(0.022, 0.03, 0.13, 0, 0.066, -0.13), box(0.03, 0.11, 0.07, 0, 0.035, -0.225, 0.08)]), grip]], muzzle: [0, 0.066, 0.575] },
    grenade: { parts: [
      [new THREE.SphereGeometry(0.031, 14, 10).scale(1, 1.22, 1).translate(0, 0.012, 0.012), new THREE.MeshStandardMaterial({ color: '#46513a', roughness: 0.7 })],
      [mergeGeometries([new THREE.CylinderGeometry(0.012, 0.014, 0.022, 10).translate(0, 0.057, 0.012), box(0.012, 0.004, 0.034, 0, 0.069, 0.026), box(0.012, 0.055, 0.004, 0, 0.044, 0.046, -0.12), new THREE.TorusGeometry(0.011, 0.0016, 5, 14).translate(0.02, 0.06, 0.012)]), metal]], muzzle: [0, 0.02, 0.03] },
    molotov: { parts: [
      [new THREE.LatheGeometry([[0, -0.085], [0.03, -0.085], [0.034, -0.078], [0.034, 0.03], [0.028, 0.052], [0.013, 0.078], [0.012, 0.118], [0.015, 0.12], [0.015, 0.13], [0, 0.13]].map((p) => new THREE.Vector2(p[0], p[1])), 14), new THREE.MeshStandardMaterial({ color: '#4a2a10', roughness: 0.18, metalness: 0.1 })],
      [mergeGeometries([new THREE.CylinderGeometry(0.0345, 0.0345, 0.05, 14, 1, true).translate(0, -0.025, 0), new THREE.ConeGeometry(0.014, 0.05, 7).rotateX(2.7).translate(0, 0.14, 0.012), box(0.018, 0.05, 0.004, 0.004, 0.125, 0.02, 0.35)]), new THREE.MeshStandardMaterial({ color: '#c9bda2', roughness: 0.95 })]], muzzle: [0, 0.14, 0.02] },
    sniper: { parts: [
      [mergeGeometries([box(0.038, 0.058, 0.26, 0, 0.056, 0.05), tube(0.0115, 0.5, 0, 0.068, 0.43), tube(0.017, 0.07, 0, 0.068, 0.705), tube(0.0185, 0.2, 0, 0.128, 0.03), tube(0.026, 0.06, 0, 0.128, 0.145), tube(0.023, 0.045, 0, 0.128, -0.085), box(0.014, 0.036, 0.018, 0, 0.1, 0.09), box(0.014, 0.036, 0.018, 0, 0.1, -0.03), box(0.05, 0.01, 0.012, -0.036, 0.062, -0.03), box(0.012, 0.012, 0.16, 0.024, 0.028, 0.34, 0.04), box(0.012, 0.012, 0.16, -0.024, 0.028, 0.34, 0.04), box(0.026, 0.05, 0.07, 0, 0.008, 0.1), box(0.006, 0.006, 0.07, 0, -0.012, 0.035)]), metal],
      [mergeGeometries([box(0.044, 0.044, 0.25, 0, 0.034, 0.24), box(0.032, 0.09, 0.046, 0, -0.02, -0.014, 0.3), box(0.032, 0.05, 0.15, 0, 0.024, -0.12, -0.1), box(0.036, 0.075, 0.15, 0, 0.006, -0.235), box(0.03, 0.022, 0.12, 0, 0.062, -0.2)]), new THREE.MeshStandardMaterial({ color: '#5a5a41', roughness: 0.7 })],
      [box(0.037, 0.09, 0.018, 0, 0.006, -0.318), grip]], muzzle: [0, 0.068, 0.75] },
    launcher: { parts: [      // the tube lies on the shoulder: the grip hangs under it, just ahead of the shoulder
      [mergeGeometries([new THREE.CylinderGeometry(0.052, 0.052, 0.86, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0.135, -0.08), new THREE.TorusGeometry(0.054, 0.007, 8, 18).translate(0, 0.135, 0.35), new THREE.CylinderGeometry(0.074, 0.05, 0.13, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0.135, -0.57), new THREE.TorusGeometry(0.054, 0.006, 8, 18).translate(0, 0.135, 0.02)]), new THREE.MeshStandardMaterial({ color: '#4c5238', roughness: 0.75, side: THREE.DoubleSide })],
      [mergeGeometries([box(0.03, 0.1, 0.044, 0, -0.008, -0.01, 0.2), box(0.034, 0.05, 0.12, 0, 0.065, 0.01), box(0.03, 0.09, 0.04, 0, 0.045, 0.22, 0.1), box(0.05, 0.045, 0.2, 0, 0.066, -0.2), box(0.012, 0.06, 0.09, -0.066, 0.19, 0.06), box(0.008, 0.008, 0.06, 0, 0.012, 0.035)]), grip],
      [new THREE.CircleGeometry(0.05, 16).translate(0, 0.135, 0.3), new THREE.MeshStandardMaterial({ color: '#1a1c16', roughness: 0.9 })]], muzzle: [0, 0.135, 0.4] },
    phone: [smallNormals(new THREE.BoxGeometry(0.009, 0.145, 0.07)), new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.25 })],
    bat: { parts: [[bat, wood]], muzzle: [0, 0.66, 0] },
    pistol: { parts: [[mergeGeometries([box(0.03, 0.036, 0.19, 0, 0.055, 0.05), box(0.026, 0.02, 0.13, 0, 0.028, 0.035)]), metal], [mergeGeometries([box(0.028, 0.1, 0.045, 0, -0.022, -0.012, 0.22), box(0.008, 0.008, 0.05, 0, -0.008, 0.035)]), grip]], muzzle: [0, 0.055, 0.15] },
    smg: { parts: [[mergeGeometries([box(0.046, 0.072, 0.27, 0, 0.055, 0.075), tube(0.013, 0.13, 0, 0.066, 0.27), box(0.012, 0.022, 0.03, 0, 0.1, 0.18), box(0.012, 0.012, 0.17, 0, 0.072, -0.14), box(0.018, 0.085, 0.022, 0, 0.035, -0.22)]), metal], [mergeGeometries([box(0.03, 0.1, 0.044, 0, -0.022, -0.012, 0.22), box(0.026, 0.15, 0.036, 0, -0.045, 0.11, -0.08), box(0.032, 0.05, 0.05, 0, 0.005, 0.2)]), grip]], muzzle: [0, 0.066, 0.34] },
  };
  return kit;
}
export function weaponMesh(kind) {
  const def = getKit()[kind], g = new THREE.Group(); g.name = kind;
  for (const [geo, mat] of def.parts) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); }
  const tip = new THREE.Object3D(); tip.position.fromArray(def.muzzle); g.add(tip); g.userData.tip = tip;
  return g;
}
/* ---------- outfits: clothes-only recolour, and one skinned "gear" mesh (one extra draw call) ---------- */
const OUTFITS = {
  police: { top: '#232f52', legs: '#1b2340' },
  gang: { top: '#34323a', legs: '#2a282c' },
  army: { top: '#5b6148', legs: '#555a43', camo: 1, bodies: ['ped7', 'ped1', 'ped5', 'ped10'] },
  clerk: {},                                              // keeps their own clothes under the waistcoat
};
const RUST = '#9a4520';

// one material for all gear: plain white for the coloured cloth, plus the lettering used on the police back patch
function gearMaterial() {
  const k = getKit(); if (k.gear) return k.gear;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 128);
  c.fillStyle = '#d5dbe4'; c.fillRect(0, 64, 256, 64);
  c.fillStyle = '#121a30'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 40px sans-serif';
  c.fillText('HARBOUR', 128, 81, 236); c.fillText('WATCH', 128, 113, 236);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  // the top right corner is polished, for lenses and buckles
  const rc = document.createElement('canvas'); rc.width = 64; rc.height = 32;
  const q = rc.getContext('2d'); q.fillStyle = '#0f0'; q.fillRect(0, 0, 64, 32); q.fillStyle = '#001a00'; q.fillRect(50, 0, 14, 8); q.fillStyle = '#006a00'; q.fillRect(38, 0, 11, 8);      // and beside it satin, for painted plates
  return (k.gear = new THREE.MeshStandardMaterial({ map, roughnessMap: new THREE.CanvasTexture(rc), vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }));
}

// field gear: the same camouflage as the uniform, with a plain white corner for straps, pouches and boots
function fieldMaterial() {
  const k = getKit(); if (k.field) return k.field;
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'), im = c.createImageData(n, n), fr = (v) => v - Math.floor(v);
  const hash = (x, y) => fr(Math.sin(x * 127.1 + y * 311.7) * 43758.5453), noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = x / 22, q = y / 22, a = noise(p, q) * 0.7 + noise(p * 2.7 + 9, q * 2.7 + 9) * 0.3, b = noise(p * 1.3 + 31, q * 1.3 + 31) * 0.65 + noise(p * 3.4 + 5, q * 3.4 + 5) * 0.35, d = noise(p * 1.9 + 77, q * 1.9 + 77) * 0.6 + noise(p * 4.3, q * 4.3) * 0.4;
    let t = [109, 110, 80]; if (a > 0.57) t = [147, 136, 105]; if (b > 0.56) t = [71, 80, 54]; if (d > 0.64) t = [57, 49, 38]; const w = 0.92 + hash(x, y) * 0.16 - ((x ^ y) & 1) * 0.05;
    if (x > 226 && y < 30) t = [255, 255, 255]; im.data.set([t[0] * w, t[1] * w, t[2] * w, 255], (y * n + x) * 4);
  }
  c.putImageData(im, 0, 0); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return (k.field = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }));
}
const PLAIN = [0.945, 0.945], fold = (t) => { t = Math.abs(t) % 1.7; return t > 0.85 ? 1.7 - t : t; }, camoUV = (p) => [fold(p.at.x * 1.9 + p.at.z * 0.9 + 0.4), fold(p.at.y * 1.7 + p.at.z * 0.6)];

// keep the part of a polygon where f >= 0, cutting edges where it crosses, so hems and necklines come out clean
function clipPoly(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb), w = new Map();
      for (const [j, v] of a.w) w.set(j, v * (1 - t));
      for (const [j, v] of b.w) w.set(j, (w.get(j) || 0) + v * t);
      out.push({ at: a.at.clone().lerp(b.at, t), geo: a.geo.clone().lerp(b.geo, t), n: a.n.clone().lerp(b.n, t).normalize(), trunk: lerp(a.trunk, b.trunk, t), arm: lerp(a.arm, b.arm, t), leg: lerp(a.leg, b.leg, t), hand: lerp(a.hand, b.hand, t), open: lerp(a.open, b.open, t), w });
    }
  }
  return out;
}
// the body's triangles as plain data: bind-pose position in metres, geometry position and welded normal, skin weights
function readBody(mesh) { const s = readSteps(mesh); let q; do q = s.next(); while (!q.done); return q.value; }
function* readSteps(mesh) {      // rests every few hundred points, for clothes that are cut while you walk
  const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, sky = g.attributes.shade;
  const bones = mesh.skeleton.bones, weld = new Map(), verts = [], zone = bones.map(({ name: n }) => (/Spine|Clavicle|Pelvis|Neck|Bip01$/.test(n) ? 1 : /UpperArm|Fore/.test(n) ? 2 : /Thigh|Calf|Foot|Toe/.test(n) ? 3 : /Hand|Finger/.test(n) ? 4 : 0));
  const id = (i) => ((Math.round(pos.getX(i) * 50) + 16384) * 32768 + Math.round(pos.getY(i) * 50) + 16384) * 32768 + Math.round(pos.getZ(i) * 50) + 16384;
  for (let i = 0; i < pos.count; i++) {
    const key = id(i); let n = weld.get(key); if (!n) weld.set(key, n = new THREE.Vector3());
    n.x += nor.getX(i); n.y += nor.getY(i); n.z += nor.getZ(i); if (i % 900 === 899) yield;
  }
  for (let i = 0; i < pos.count; i++) {
    if (i % 250 === 249) yield; const w = new Map(); let trunk = 0, arm = 0, leg = 0, hand = 0;
    for (let j = 0; j < 4; j++) {
      const v = sw.getComponent(i, j), b = si.getComponent(i, j); if (!v) continue;
      w.set(b, (w.get(b) || 0) + v); const n = zone[b]; if (n === 1) trunk += v; else if (n === 2) arm += v; else if (n === 3) leg += v; else if (n === 4) hand += v;
    }
    verts.push({ at: mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld),
      geo: new THREE.Vector3().fromBufferAttribute(pos, i), n: weld.get(id(i)).clone().normalize(), trunk, arm, leg, hand, open: sky ? sky.getX(i) : 1, w });
  }
  // metres per geometry unit
  const a = g.index.getX(0), b = g.index.getX(1), scale = verts[a].at.distanceTo(verts[b].at) / verts[a].geo.distanceTo(verts[b].geo);
  return { verts, index: g.index, scale };
}
// geometry under construction: several coloured pieces that all end up in one skinned mesh
function builder() {
  // written straight into arrays that double in place: a crowd is hundreds of thousands of corners, and a few little lists for each were hundreds of megabytes a phone had to clean up
  let P = new Float32Array(3072), N = new Float32Array(3072), C = new Float32Array(3072), U = new Float32Array(2048), I = new Uint16Array(4096), W = new Float32Array(4096), n0 = 0, last = null; const col = new THREE.Color(), tint = new THREE.Color(), tb = [0, 0, 0, 0], tv = [0, 0, 0, 0];
  const twice = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; }, rank = (v, b) => { if (v > tv[3]) { let j = 3; while (j > 0 && v > tv[j - 1]) { tv[j] = tv[j - 1]; tb[j] = tb[j - 1]; j--; } tv[j] = v; tb[j] = b; } };
  function push(p, n, colour, uv, weights, open = 1) {
    if (n0 * 3 + 3 > P.length) { P = twice(P); N = twice(N); C = twice(C); U = twice(U); I = twice(I); W = twice(W); }
    for (let j = 0; j < 4; j++) { tb[j] = 0; tv[j] = 0; } if (weights.forEach && !Array.isArray(weights)) weights.forEach(rank); else for (const e of weights) rank(e[1], e[0]); const sum = tv[0] + tv[1] + tv[2] + tv[3] || 1, o = n0 * 3, k = n0 * 4; for (let j = 0; j < 4; j++) { I[k + j] = tb[j]; W[k + j] = tv[j] / sum; }
    if (typeof colour !== 'string' || colour !== last) { tint.set(colour); last = typeof colour === 'string' ? colour : null; } col.copy(tint).multiplyScalar(open); P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; N[o] = n.x; N[o + 1] = n.y; N[o + 2] = n.z; C[o] = col.r; C[o + 1] = col.g; C[o + 2] = col.b; U[n0 * 2] = uv ? uv[0] : .5; U[n0 * 2 + 1] = uv ? uv[1] : .75; n0++;
  }
  // copy the body surface inside every `keep` test, lifted off it by `lift` metres
  function patch(...a) { for (const _ of steps(...a)); }
  function* steps(body, keep, lift, colour, uvOf, shaded = false) {      // resting every thousand corners

    const { verts, index, scale } = body, p = new THREE.Vector3();
    const I = index.array; for (let t = 0; t < I.length; t += 3) {
      if (t % 3000 === 2997) yield; const A = verts[I[t]], B = verts[I[t + 1]], C = verts[I[t + 2]]; let out = false; for (let k = 0; k < keep.length && !out; k++) { const f = keep[k]; out = f(A) < 0 && f(B) < 0 && f(C) < 0; } if (out) continue;      // most of a body is not under most pieces
      let poly = [A, B, C];
      for (const f of keep) { if (poly.length < 3) break; poly = clipPoly(poly, f); }
      for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) push(p.copy(v.geo).addScaledVector(v.n, (lift.call ? lift(v) : lift) / scale), v.n, colour, uvOf?.(v), v.w, shaded ? 0.35 + 0.65 * v.open : 1);
    }
  }
  function finish() {
    const g = new THREE.BufferGeometry();
    const put = (name, a, w) => g.setAttribute(name, new THREE.BufferAttribute(a.slice(0, n0 * w), w)); put('position', P, 3); put('normal', N, 3); put('color', C, 3); put('uv', U, 2); put('skinIndex', I, 4); put('skinWeight', W, 4);
    return g;
  }
  return { push, patch, steps, finish };
}

// vests and belts, described in metres on the bind pose
function torsoGear(b, body, B, name) {
  const v = new THREE.Vector3(), y = (n) => wpos(B[n], v).y;
  const waist = y('Bip01_Spine') + 0.035, chest = y('Bip01_Spine2'), neck = y('Bip01_Neck'), cz = wpos(B.Bip01_Spine2, v).z;
  const sh = Math.abs(wpos(B.Bip01_L_UpperArm, v).x);
  const above = (h) => (p) => p.at.y - h, below = (h) => (p) => h - p.at.y, trunk = (p) => p.trunk - 0.35;
  // arm openings: wide under the arm, narrowing over the shoulder
  const arm = (p) => lerp(sh * 0.99, sh * 0.72, smooth(chest - 0.02, chest + 0.12, p.at.y)) - Math.abs(p.at.x);
  const front = (p) => p.at.z - cz, back = (p) => cz - p.at.z;
  // round neck hole around the neck, scooped a little lower in front
  const collar = (p) => Math.max(neck - 0.085 - p.at.y, Math.hypot(p.at.x, (p.at.z - cz - 0.035) * 0.85) - 0.082);
  const base = [trunk, arm, collar, below(neck + 0.02)];
  if (name === 'police') {
    const NAVY = '#10172b', TRIM = '#2b3966';
    b.patch(body, [...base, above(waist + 0.06)], 0.015, NAVY);
    b.patch(body, [trunk, above(waist - 0.005), below(waist + 0.048)], 0.017, '#08090c');        // belt
    // shoulder straps, a shield on the left chest, a name bar on the right, the lettered panel on the back
    for (const s of [-1, 1]) b.patch(body, [...base, above(chest + 0.1), (p) => p.at.x * s - sh * 0.36, (p) => sh * 0.62 - p.at.x * s], 0.022, TRIM);
    b.patch(body, [trunk, front, above(chest - 0.005), below(chest + 0.062), (p) => p.at.x - 0.04, (p) => 0.092 - p.at.x, (p) => (p.at.y - chest + 0.005) - Math.abs(p.at.x - 0.066) * 1.1 + 0.012], 0.023, '#c8b46a');
    b.patch(body, [trunk, front, above(chest + 0.02), below(chest + 0.042), (p) => p.at.x + 0.095, (p) => -0.035 - p.at.x], 0.022, '#d5dbe4');
    const py = chest - 0.045, ph = 0.11, pw = 0.125;
    b.patch(body, [trunk, back, above(py), below(py + ph), (p) => p.at.x + pw, (p) => pw - p.at.x], 0.022, '#ffffff',
      (p) => [clamp((pw - p.at.x) / (2 * pw), 0, 1), clamp((p.at.y - py) / ph, 0, 1) * 0.5]);
  } else {
    const clerk = name === 'clerk', colour = clerk ? '#1f6e52' : RUST, low = chest - (clerk ? 0.02 : 0.06);
    // waistcoat: a V in front; the gang one also hangs open
    const vee = (p) => (p.at.z < cz ? 1 : Math.abs(p.at.x) - (clerk ? 0 : 0.045) - Math.max(0, p.at.y - low) * 0.36);
    b.patch(body, [...base, above(waist - 0.01), vee], 0.015, colour);
    if (clerk) {
      for (let i = 0; i < 3; i++) { const h = waist + 0.035 + i * 0.062; b.patch(body, [trunk, front, above(h), below(h + 0.018), (p) => p.at.x - 0.004, (p) => 0.022 - p.at.x], 0.019, '#e8e2c8'); }
      b.patch(body, [trunk, front, above(chest + 0.015), below(chest + 0.043), (p) => p.at.x - 0.055, (p) => 0.11 - p.at.x], 0.019, '#e8e2c8');   // blank name badge
    }
  }
}

// clothes put on over the body: jacket, trousers, boots, gloves, tie, chest rig. x says which, and in what colour.
function clothes(b, mesh, B, x, uvOf = null) { for (const _ of clothesSteps(b, mesh, B, x, uvOf)); }
// the same, resting between the pieces: people are dressed while you walk (citylooks.js)
function* clothesSteps(b, mesh, B, x, uvOf = null, read = null) {
  const body = read || readBody(mesh), v = new THREE.Vector3(), at = (n) => wpos(B['Bip01_' + n], new THREE.Vector3()), y = (n) => at(n).y;
  const waist = y('Spine') + 0.035, chest = y('Spine2'), neck = y('Neck'), cz = at('Spine2').z, sh = Math.abs(at('L_UpperArm').x), flat = uvOf ? () => PLAIN : null, dark = (c, k = 0.62) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
  const knee = y('L_Calf'), above = (h) => (p) => p.at.y - h, below = (h) => (p) => h - p.at.y, front = (p) => p.at.z - cz, trunk = (p) => p.trunk - 0.35;
  const elbow = at('L_Forearm'), wrist = at('L_Hand').sub(elbow), L2 = wrist.lengthSq(); elbow.x = Math.abs(elbow.x); wrist.x = Math.abs(wrist.x);
  const along = (p) => (Math.abs(p.at.x) < elbow.x - 0.06 ? 0 : ((Math.abs(p.at.x) - elbow.x) * wrist.x + (p.at.y - elbow.y) * wrist.y + (p.at.z - elbow.z) * wrist.z) / L2);
  const ring = (p) => Math.hypot(p.at.x, (p.at.z - cz - 0.035) * 0.85), collar = (p) => Math.max(neck - 0.085 - p.at.y, ring(p) - 0.078);
  // trouser legs hang as a tube from the knee down, and swallow the hem of the shirt at the hip
  const shin = at('L_Calf'), foot = at('L_Foot'), cut = (p) => {
    const y = p.at.y, t = clamp((shin.y - y) / (shin.y - foot.y), -0.3, 1), r = Math.hypot(Math.abs(p.at.x) - Math.abs(lerp(shin.x, foot.x, t)), p.at.z - lerp(shin.z, foot.z, t)), want = lerp(0.084, 0.112, smooth(0.08, knee + 0.05, y));
    return Math.max(0.011 + 0.024 * smooth(waist - 0.02, waist - 0.08, y) * smooth(waist - 0.2, waist - 0.13, y), y < knee + 0.1 ? Math.min(0.06, want - r) : 0);
  };
  yield;
  if (x.trousers) {
    yield* b.steps(body, [(p) => p.leg + p.trunk - 0.4, below(waist + 0.01), above(x.boots ? 0.16 : 0.075)], cut, x.trousers, uvOf, true);
    if (!x.boots) yield* b.steps(body, [(p) => p.leg - 0.5, below(0.105), above(0.075)], 0.017, dark(x.trousers, 0.85), flat, true);
    yield* b.steps(body, [trunk, above(waist - 0.022), below(waist + 0.014)], 0.015, '#1c1712', flat); yield* b.steps(body, [trunk, front, above(waist - 0.024), below(waist + 0.016), (p) => 0.026 - Math.abs(p.at.x)], 0.018, '#9b8f76', flat);
  }
  if (x.boots) { yield* b.steps(body, [(p) => p.leg - 0.5, below(0.215)], (p) => 0.005 + 0.007 * smooth(0.09, 0.19, p.at.y), x.boots, flat, true); yield* b.steps(body, [(p) => p.leg - 0.5, below(0.02)], 0.009, '#14110e', flat); yield* b.steps(body, [(p) => p.leg - 0.5, below(0.222), above(0.2)], 0.015, dark(x.boots), flat); }
  if (x.gloves) yield* b.steps(body, [(p) => p.hand - 0.45], 0.0035, x.gloves, flat, true);
  if (x.tie) { const low = waist + 0.04; yield* b.steps(body, [trunk, front, above(low), below(neck - 0.075), (p) => lerp(0.036, 0.017, clamp((p.at.y - low) / (neck - 0.1 - low), 0, 1)) - Math.abs(p.at.x)], 0.010, x.tie, flat, true); yield* b.steps(body, [trunk, front, above(neck - 0.1), below(neck - 0.066), (p) => 0.021 - Math.abs(p.at.x)], 0.015, dark(x.tie, 0.8), flat); }
  if (x.jacket) {
    const low = chest - (x.lapels ? 0.1 : 0.16), hem = waist - (x.long ? 0.17 : 0.075), cloth = (p) => p.trunk + p.arm + p.leg * (p.at.y > hem - 0.02 ? 1 : 0) - 0.4, cuff = (p) => 0.95 - along(p);
    const gap = x.closed ? () => 1 : (p) => (p.at.z < cz ? 1 : Math.abs(p.at.x) - 0.022 - Math.max(0, p.at.y - low) * (x.lapels ? 0.3 : 0.2) - Math.max(0, low - 0.12 - p.at.y) * 0.16);
    const base = [cloth, cuff, collar, above(hem), below(neck + 0.03), gap], rim = (w) => (p) => w - gap(p);
    const out = (k) => (p) => k + 0.032 * smooth(waist + 0.05, waist - 0.04, p.at.y);      // hangs clear of the shirt under it
    yield* b.steps(body, base, out(0.017), x.jacket, uvOf, true); yield;
    if (!x.plain) yield* b.steps(body, [...base, below(hem + 0.035)], out(0.021), dark(x.jacket, 0.86), uvOf || flat, true); yield; yield* b.steps(body, [...base, (p) => along(p) - 0.84], 0.022, dark(x.jacket, 0.8), uvOf || flat, true); yield;
    yield* b.steps(body, [cloth, collar, (p) => 0.112 - ring(p), above(neck - 0.13), gap], 0.027, dark(x.jacket, x.lapels ? 0.9 : 0.7), uvOf || flat, true);
    yield; if (x.plain) return; if (x.lapels) { yield* b.steps(body, [...base, front, above(low - 0.02), rim(0.05), (p) => 0.05 - Math.abs(p.at.y - (chest + 0.07)) * -0.9 - Math.max(0, 0.02 - gap(p))], 0.023, dark(x.jacket, 0.84), flat, true); for (const h of [low - 0.03, low - 0.12]) yield* b.steps(body, [...base, front, above(h - 0.009), below(h + 0.009), (p) => p.at.x - 0.028, (p) => 0.048 - p.at.x], 0.023, '#14100c', flat); }
    else if (x.closed) yield* b.steps(body, [...base, front, (p) => 0.007 - Math.abs(p.at.x)], out(0.021), '#24201b', flat);
    else yield* b.steps(body, [...base, front, rim(0.012)], out(0.021), dark(x.jacket, 0.55), flat);
    yield; for (const s of [-1, 1]) yield* b.steps(body, [...base, front, above(waist + 0.01), below(waist + 0.018), (p) => p.at.x * s - 0.075, (p) => sh * 0.75 - p.at.x * s], out(0.02), dark(x.jacket, 0.45), flat);      // pocket line
    if (x.stripe) for (const [h0, h1] of [[waist + 0.07, waist + 0.115], [chest + 0.0, chest + 0.045]]) yield* b.steps(body, [...base, above(h0), below(h1), (p) => p.trunk - 0.6], 0.021, x.stripe, flat);
  }
  if (x.vest) rig(b, mesh, B, body, x.vest, uvOf, x.jacket ? 0.012 : 0);
  if (x.pads) for (const s of ['L', 'R']) { const k = at(s + '_Calf'), add = rigid(b, mesh, B, `Bip01_${s}_Calf`); add(pillow(0.125, 0.17, 0.075).translate(k.x, k.y - 0.015, k.z + 0.045), x.pads, PLAIN); add(pillow(0.09, 0.105, 0.05).translate(k.x, k.y - 0.01, k.z + 0.075), dark(x.pads, 0.7), PLAIN); for (const h of [0.045, -0.065]) b.patch(body, [(p) => p.leg - 0.5, (p) => p.at.x * (k.x > 0 ? 1 : -1), above(k.y + h - 0.012), below(k.y + h + 0.012)], 0.0145, dark(x.pads, 0.6), flat); }
}
// a plate carrier: front and back plates, shoulder straps, magazine pouches, radio, belt with a side pouch
function rig(b, mesh, B, body, colour, uvOf, off = 0) {
  const at = (n) => wpos(B['Bip01_' + n], new THREE.Vector3()), waist = at('Spine').y + 0.035, C = at('Spine2'), chest = C.y, neck = at('Neck').y, cz = C.z, sh = Math.abs(at('L_UpperArm').x), flat = uvOf ? () => PLAIN : null, P = uvOf ? PLAIN : null, white = uvOf ? '#ffffff' : colour;
  const dark = (k) => '#' + new THREE.Color(colour).multiplyScalar(k).getHexString(), trunk = (p) => p.trunk - 0.35, above = (h) => (p) => p.at.y - h, below = (h) => (p) => h - p.at.y, wide = (w) => (p) => w - Math.abs(p.at.x);
  const arm = (p) => lerp(sh * 0.9, sh * 0.66, smooth(chest - 0.02, chest + 0.1, p.at.y)) - Math.abs(p.at.x), collar = (p) => Math.max(neck - 0.1 - p.at.y, Math.hypot(p.at.x, (p.at.z - cz - 0.035) * 0.85) - 0.088);
  b.patch(body, [trunk, arm, collar, above(waist + 0.07), below(neck + 0.01)], 0.021 + off, white, uvOf, true);
  b.patch(body, [trunk, arm, above(waist + 0.09), below(waist + 0.15)], 0.027 + off, dark(0.9), flat, true);
  for (const s of [-1, 1]) b.patch(body, [trunk, collar, above(chest + 0.075), (p) => p.at.x * s - sh * 0.36, (p) => sh * 0.63 - p.at.x * s], 0.03 + off, dark(0.75), flat);
  for (let i = 0; i < 3; i++) b.patch(body, [trunk, (p) => p.at.z - cz, above(chest - 0.02 + i * 0.034), below(chest - 0.006 + i * 0.034), wide(sh * 0.52)], 0.026 + off, dark(0.7), flat);      // webbing
  b.patch(body, [trunk, above(waist - 0.03), below(waist + 0.022)], 0.024 + off, dark(0.55), flat);
  let zf = -1e9, zb = 1e9, side = 0; for (const p of body.verts) if (p.trunk > 0.6 && Math.abs(p.at.y - waist - 0.12) < 0.05) { if (Math.abs(p.at.x) < 0.09) { zf = Math.max(zf, p.at.z); zb = Math.min(zb, p.at.z); } side = Math.max(side, Math.abs(p.at.x)); }
  const f = zf + 0.03 + off, mid = rigid(b, mesh, B, 'Bip01_Spine1'), top = rigid(b, mesh, B, 'Bip01_Spine2'), hip = rigid(b, mesh, B, 'Bip01_Pelvis');
  for (const x of [-0.082, 0, 0.082]) { mid(pillow(0.074, 0.125, 0.046, 0.3).rotateY(x * 1.6).translate(x, waist + 0.125, f - Math.abs(x) * 0.16), dark(0.92), P); mid(pillow(0.076, 0.045, 0.05, 0.3).rotateY(x * 1.6).translate(x, waist + 0.172, f + 0.002 - Math.abs(x) * 0.16), dark(0.72), P); }
  top(pillow(0.05, 0.1, 0.034, 0.3).translate(-sh * 0.5, chest + 0.05, f - 0.012), '#23241f', P); top(new THREE.CylinderGeometry(0.004, 0.005, 0.17, 6).translate(-sh * 0.5 - 0.014, chest + 0.17, f - 0.014), '#15150f', P);
  mid(pillow(0.24, 0.27, 0.06, 0.34).translate(0, chest - 0.06, zb - 0.045 - off), dark(0.95), P); mid(pillow(0.17, 0.1, 0.05, 0.34).translate(0, chest - 0.13, zb - 0.085 - off), dark(0.78), P);
  for (const s of [-1, 1]) hip(pillow(0.055, 0.12, 0.11, 0.32).translate(s * (side + 0.026 + off), waist - 0.075, cz - 0.01), dark(0.82), P);
}
// a combat helmet: deeper than a cap, cut up over the ears, with a cloth cover, side rails, a mount in front and chin straps
function helmet(b, mesh, B, fit, uvOf, paint = null) {
  const add = rigid(b, mesh, B, 'Bip01_Head'), S = 40, U = [0, 0.03, 0.18, 0.36, 0.54, 0.7, 0.84, 0.94, 1], P = [], I = [], H = fit.height + 0.034;
  const line = (t) => { const c = Math.cos(t), s = Math.abs(Math.sin(t)); return fit.y0 + 0.012 * Math.max(0, c) - 0.05 * smooth(0.45, 0.95, s) - 0.062 * smooth(0, -0.8, c); };
  for (const u of U) for (let i = 0; i <= S; i++) {
    const t = i / S * Math.PI * 2, q = i / S * fit.SEG, a = Math.floor(q), R = lerp(fit.r[a % fit.SEG], fit.r[(a + 1) % fit.SEG], q - a), even = (R * 0.45 + 0.098 * 0.55), k = Math.pow(Math.max(0, 1 - Math.pow(u, 2.5)), 0.5), flare = u < 0.02 ? 0.006 : 0, r = (even + 0.021) * k + flare;
    P.push(Math.sin(t) * r * 0.94, lerp(line(t), fit.y0 + H, u), fit.cz - 0.004 + Math.cos(t) * r * 1.06);
  }
  for (let j = 0; j + 1 < U.length; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, c = a + S + 1; I.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  add(g, paint || '#ffffff', paint ? SATIN : (x, y, z) => [fold(Math.atan2(x, z - fit.cz) * 0.24 + 0.3), fold(y * 2.3)]);
  const z = fit.cz + fit.r[0] + 0.022, y = fit.y0, w = fit.r[fit.SEG / 4] + 0.017;
  add(pillow(0.036, 0.034, 0.014, 0.3).translate(0, y + 0.045, z), '#1d1e19', PLAIN);
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.006, 0.017, 0.1).translate(s * (w - 0.001), y - 0.012, fit.cz + 0.01), '#23241d', PLAIN);
    const tube = (p, q, r) => { const A = new THREE.Vector3(...p), D = new THREE.Vector3(...q), t = new THREE.CylinderGeometry(r, r, A.distanceTo(D), 5); t.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, D.clone().sub(A).normalize())); const m = A.add(D).multiplyScalar(0.5); return t.translate(m.x, m.y, m.z); };
    add(tube([s * 0.083, y - 0.04, fit.cz + 0.018], [s * 0.064, y - 0.142, fit.cz + 0.046], 0.0048), '#2b2a20', PLAIN); add(tube([s * 0.064, y - 0.142, fit.cz + 0.046], [0, y - 0.198, fit.cz + 0.078], 0.0048), '#2b2a20', PLAIN); add(tube([s * 0.08, y - 0.06, fit.cz - 0.04], [s * 0.064, y - 0.142, fit.cz + 0.046], 0.0042), '#2b2a20', PLAIN); }
}

// skull outline at the cap line, read from the head mesh
function fitHead(head, B) {
  const v = new THREE.Vector3(), base = wpos(B.Bip01_Head, v).y, y0 = base + 0.128, SEG = 32;
  const pts = []; let top = y0, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < head.geometry.attributes.position.count; i++) {
    head.getVertexPosition(i, v).applyMatrix4(head.matrixWorld);
    if (Math.abs(v.x) > 0.16 || v.y < y0 - 0.035) continue;
    pts.push(v.x, v.y, v.z); if (v.y > top) top = v.y;
    if (Math.abs(v.y - y0) < 0.035) { z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
  }
  const cz = (z0 + z1) / 2, rad = new Array(SEG).fill(0);
  for (let i = 0; i < pts.length; i += 3) {
    if (Math.abs(pts[i + 1] - y0) > 0.035) continue;
    const a = (Math.round(Math.atan2(pts[i], pts[i + 2] - cz) / (Math.PI * 2) * SEG) + SEG) % SEG;
    rad[a] = Math.max(rad[a], Math.hypot(pts[i], pts[i + 2] - cz));
  }
  const r = rad.map((_, a) => clamp(Math.max(rad[a], (rad[(a + SEG - 1) % SEG] + rad[(a + 1) % SEG]) / 2) || 0.095, 0.078, 0.118));
  const smoothR = r.map((_, a) => Math.max(r[a], (r[(a + SEG - 2) % SEG] + r[(a + SEG - 1) % SEG] + r[a] + r[(a + 1) % SEG] + r[(a + 2) % SEG]) / 5) + 0.007);
  return { y0, cz, r: smoothR, SEG, height: clamp(top - y0 + 0.01, 0.07, 0.095) };
}
const capLine = (fit, t) => fit.y0 + 0.02 * Math.cos(t);                   // higher on the forehead, lower behind
const capShrink = (u) => Math.sqrt(Math.max(0, 1 - Math.pow(u, 2.6)));       // crown profile, 0 at the band, 1 at the top
// police cap with a curved brim, or (peak = false) a tied bandana
function headGear(b, mesh, B, fit, colour, peak) {
  const bone = mesh.skeleton.bones.indexOf(B.Bip01_Head);
  const toGeo = new THREE.Matrix4().copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse)
    .multiply(B.Bip01_Head.matrixWorld).multiply(mesh.skeleton.boneInverses[bone]).multiply(mesh.bindMatrix).invert();
  const nm = new THREE.Matrix3().getNormalMatrix(toGeo), weights = new Map([[bone, 1]]);
  const tri = (pts, col) => {
    const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).applyMatrix3(nm).normalize();
    for (const p of pts) {
      const out = p.n ? p.n.clone().applyMatrix3(nm).normalize() : n;
      b.push(p.clone().applyMatrix4(toGeo), out, col, null, weights);
    }
  };
  const quad = (a, c, d, e, col) => { tri([a, c, d], col); tri([a, d, e], col); };
  const at = (i, u, grow = 0) => {
    const t = i / fit.SEG * Math.PI * 2, s = capShrink(u), R = fit.r[((i % fit.SEG) + fit.SEG) % fit.SEG] * s + grow;
    const p = new THREE.Vector3(Math.sin(t) * R, capLine(fit, t) + fit.height * u + (fit.y0 - capLine(fit, t)) * u, fit.cz + Math.cos(t) * R);
    p.n = new THREE.Vector3(Math.sin(t) * s, u * 1.3, Math.cos(t) * s).normalize();
    return p;
  };
  const U = [0, 0.22, 0.45, 0.68, 0.86, 1];
  for (let i = 0; i < fit.SEG; i++) {
    for (let j = 0; j + 1 < U.length; j++) quad(at(i, U[j]), at(i + 1, U[j]), at(i + 1, U[j + 1]), at(i, U[j + 1]), colour);
    quad(at(i, 0, 0.003), at(i + 1, 0, 0.003), at(i + 1, 0.2, 0.003), at(i, 0.2, 0.003), peak === 'cap' ? colour : peak === 'knit' ? '#' + new THREE.Color(colour).multiplyScalar(0.75).getHexString() : peak ? '#090c16' : '#7c3416');    // band
  }
  if (peak === 'knit') return;
  if (peak) {
    // brim: longest in the middle, curving down toward the sides and the tip
    const M = 12, half = 1.15;
    const edge = (k, out) => {
      const s = k / M * 2 - 1, t = s * half, i = t / (Math.PI * 2) * fit.SEG;
      const i0 = Math.floor(i), R = lerp(fit.r[(i0 + fit.SEG) % fit.SEG], fit.r[(i0 + 1 + fit.SEG) % fit.SEG], i - i0) + 0.002;
      const len = 0.068 * Math.pow(Math.max(0, 1 - s * s), 0.5) * out;
      return new THREE.Vector3(Math.sin(t) * R + Math.sin(t * 0.35) * len, capLine(fit, t) + 0.004 - 0.011 * out * out - 0.014 * s * s * out, fit.cz + Math.cos(t) * R + Math.cos(t * 0.35) * len);
    };
    for (let k = 0; k < M; k++) for (const [o0, o1] of [[0, 0.55], [0.55, 1]]) quad(edge(k, o0), edge(k + 1, o0), edge(k + 1, o1), edge(k, o1), peak === 'cap' ? colour : '#0b0e19');
    // cap badge
    const f = (x, y) => new THREE.Vector3(x, capLine(fit, 0) + y, fit.cz + fit.r[0] * capShrink(y / fit.height) + 0.006);
    if (peak !== 'cap') quad(f(-0.012, 0.02), f(0.012, 0.02), f(0.012, 0.045), f(-0.012, 0.045), '#c8b46a');
  } else {
    // knot and two short tails at the back
    const y = capLine(fit, Math.PI) + 0.012, z = fit.cz - fit.r[fit.SEG / 2] - 0.012, V = (x, dy, dz) => new THREE.Vector3(x, y + dy, z + dz);
    quad(V(-0.022, 0.014, 0), V(0, 0.022, -0.012), V(0.022, 0.014, 0), V(0, -0.012, -0.008), colour);
    for (const s of [-1, 1]) tri([V(0, 0, 0), V(s * 0.035, -0.055, -0.006), V(s * 0.008, -0.062, -0.01)], colour);
  }
}
// a rigid piece: points in bind-pose metres, moved by one bone
function rigid(b, mesh, B, name) {
  const bone = mesh.skeleton.bones.indexOf(B[name]);
  const toGeo = new THREE.Matrix4().copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(B[name].matrixWorld).multiply(mesh.skeleton.boneInverses[bone]).multiply(mesh.bindMatrix).invert();
  const nm = new THREE.Matrix3().getNormalMatrix(toGeo), weights = new Map([[bone, 1]]), v = new THREE.Vector3(), n = new THREE.Vector3();
  return (geo, colour, uv) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, q = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const t = typeof uv === 'function' ? uv(v.x, v.y, v.z) : uv; b.push(v.applyMatrix4(toGeo), n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(), colour, t, weights); }
  };
}
// a stuffed box: rounded corners, slightly bulging sides
function pillow(w, h, d, e = 0.42) {
  const g = new THREE.SphereGeometry(1, 20, 14), p = g.attributes.position, f = (t) => Math.sign(t) * Math.pow(Math.abs(t), e);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * w / 2, f(p.getY(i)) * h / 2, f(p.getZ(i)) * d / 2);
  g.computeVertexNormals(); return g;
}
const POLISHED = [0.93, 0.94], SATIN = [0.68, 0.94];
function sunglasses(b, mesh, B) {
  const add = rigid(b, mesh, B, 'Bip01_Head'), l = wpos(B.Bip01_LEye, new THREE.Vector3()), r = wpos(B.Bip01_REye, new THREE.Vector3());
  const y = (l.y + r.y) / 2 - 0.002, z = (l.z + r.z) / 2, x = Math.abs(l.x - r.x) / 2 + 0.002, cx = (l.x + r.x) / 2;
  for (const s of [-1, 1]) {
    const lens = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI).scale(0.027, 0.021, 0.007).rotateY(s * 0.16).translate(cx + s * x, y, z + 0.021);
    add(lens, '#0d0c0b', POLISHED);
    add(new THREE.TorusGeometry(1, 0.075, 5, 18).scale(0.0275, 0.0215, 0.02).rotateY(s * 0.16).translate(cx + s * x, y, z + 0.021), '#17120e', POLISHED);
    add(new THREE.BoxGeometry(0.003, 0.006, 0.105).rotateY(s * 0.06).translate(cx + s * (x + 0.031), y + 0.006, z - 0.036), '#17120e', POLISHED);
  }
  add(new THREE.BoxGeometry(0.016, 0.004, 0.004).translate(cx, y + 0.005, z + 0.027), '#17120e', POLISHED);
}
function strap(b, body, ax, ay, bx, by, wide, colour, side) {
  const l = Math.hypot(bx - ax, by - ay), nx = (by - ay) / l, ny = -(bx - ax) / l, off = (p) => (p.at.x - ax) * nx + (p.at.y - ay) * ny;
  b.patch(body, [(p) => p.trunk - 0.3, (p) => wide / 2 - off(p), (p) => wide / 2 + off(p), (p) => ay + 0.06 - p.at.y, (p) => p.at.y - by - 0.008, ...(side ? [side] : [])], 0.012, colour);
}
function shoulderBag(b, mesh, B, colour, read = null) {
  const body = read || readBody(mesh), v = new THREE.Vector3(), hip = wpos(B.Bip01_L_Thigh, v).clone(), neck = wpos(B.Bip01_Neck, v).clone(), sh = Math.abs(wpos(B.Bip01_R_UpperArm, v).x);
  let wide = 0; for (const p of body.verts) if (p.trunk > 0.5 && Math.abs(p.at.y - hip.y - 0.06) < 0.05) wide = Math.max(wide, p.at.x);
  strap(b, body, -sh * 0.62, neck.y - 0.01, wide - 0.01, hip.y + 0.09, 0.03, colour);
  const add = rigid(b, mesh, B, 'Bip01_Pelvis'), x = wide + 0.012, y = hip.y - 0.02, z = hip.z - 0.12;
  add(pillow(0.085, 0.235, 0.3).rotateZ(-0.06).translate(x, y, z), colour);
  add(pillow(0.02, 0.13, 0.29).translate(x + 0.042, y + 0.05, z), colour);          // flap
  add(new THREE.BoxGeometry(0.006, 0.02, 0.026).translate(x + 0.053, y - 0.01, z), '#c9a468', POLISHED);
}
function backpack(b, mesh, B, colour, read = null) {
  const body = read || readBody(mesh), v = new THREE.Vector3(), c = wpos(B.Bip01_Spine2, v).clone(), neck = wpos(B.Bip01_Neck, v).y, sh = Math.abs(wpos(B.Bip01_L_UpperArm, v).x);
  let back = 1e9; for (const p of body.verts) if (p.trunk > 0.6 && Math.abs(p.at.x) < 0.08 && Math.abs(p.at.y - c.y) < 0.1) back = Math.min(back, p.at.z);
  for (const s of [-1, 1]) strap(b, body, s * sh * 0.56, neck - 0.02, s * sh * 0.72, c.y - 0.12, 0.042, '#2a2622');
  const add = rigid(b, mesh, B, 'Bip01_Spine1');
  add(pillow(0.3, 0.42, 0.15).translate(0, c.y - 0.05, back - 0.055), colour);
  add(pillow(0.23, 0.18, 0.06).translate(0, c.y - 0.13, back - 0.135), colour);
  add(pillow(0.27, 0.05, 0.13).translate(0, c.y + 0.145, back - 0.065), '#2a2622');
}
// press hair down inside the crown so none of it comes through the cap
function flattenHair(mesh, B, fit) {
  const g = new THREE.BufferGeometry(), old = mesh.geometry; for (const n in old.attributes) g.setAttribute(n, n === 'position' ? old.attributes[n].clone() : old.attributes[n]); g.setIndex(old.index); for (const q of old.groups) g.addGroup(q.start, q.count, q.materialIndex);      // only the places differ, the rest is shared
  const pos = g.attributes.position, v = new THREE.Vector3(), w = new THREE.Vector3(), bone = mesh.skeleton.bones.indexOf(B.Bip01_Head);
  const inv = new THREE.Matrix4().copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse)
    .multiply(B.Bip01_Head.matrixWorld).multiply(mesh.skeleton.boneInverses[bone]).multiply(mesh.bindMatrix).invert();
  for (let i = 0; i < pos.count; i++) {
    mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
    const t = Math.atan2(v.x, v.z - fit.cz), line = capLine(fit, t);
    if (v.y < line - 0.004 || Math.abs(v.x) > 0.2 || v.y < fit.y0 - 0.04) continue;
    const u = clamp((v.y - line) / (fit.y0 + fit.height - line), 0, 0.93);
    const R = fit.r[(Math.round(t / (Math.PI * 2) * fit.SEG) + fit.SEG) % fit.SEG] * capShrink(u) - 0.007, d = Math.hypot(v.x, v.z - fit.cz);
    w.copy(v);
    if (d > R) { w.x *= R / d; w.z = fit.cz + (v.z - fit.cz) * R / d; }
    w.y = Math.min(v.y, fit.y0 + fit.height - 0.008);
    if (w.distanceToSquared(v) < 1e-8) continue;
    w.applyMatrix4(inv); v.applyMatrix4(inv);
    pos.setXYZ(i, pos.getX(i) + w.x - v.x, pos.getY(i) + w.y - v.y, pos.getZ(i) + w.z - v.z);
  }
  g.computeBoundingSphere();
  return g;
}

// the same shape in a fifth of the memory: corners shared, small numbers stored small
function packGear(g) {
  const m = mergeVertices(g, 1e-5), n = m.attributes.position.count, out = new THREE.BufferGeometry(), small = (name, A, size, k, norm) => { const src = m.attributes[name], a = new A(n * (size === 3 ? 4 : size)), w = size === 3 ? 4 : size; for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) a[i * w + j] = Math.round(src.getComponent(i, j) * k); out.setAttribute(name, new THREE.BufferAttribute(a, w, norm)); };
  out.setAttribute('position', m.attributes.position); out.setAttribute('color', m.attributes.color); small('normal', Int8Array, 3, 127, true); small('uv', Uint16Array, 2, 65535, true); small('skinIndex', Uint8Array, 4, 1, false); small('skinWeight', Uint8Array, 4, 255, true); out.setIndex(n < 65536 ? new THREE.Uint16BufferAttribute(m.index.array, 1) : m.index);
  const W = out.attributes.skinWeight; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < 4; j++) s += W.array[i * 4 + j]; W.array[i * 4] += 255 - s; } return out;
}
export const weigh = (g) => (g ? Object.values(g.attributes).reduce((t, a) => t + a.array.byteLength, 0) + (g.index?.array.byteLength || 0) : 0);
/** the cutting tools, for outfits made elsewhere (crewkit.js) */
export const tailor = { joinParts, readSteps, builder, packGear, clothesSteps, headGear, sunglasses, shoulderBag, backpack, flattenHair, gearMaterial, cloneSkinned, get rigid() { return rigid; }, get pillow() { return pillow; }, get readBody() { return readBody; }, get clothes() { return clothes; }, get strap() { return strap; }, get helmet() { return helmet; }, get fitHead() { return fitHead; }, get wpos() { return wpos; },
  toGeo: (mesh, B, name) => { const bone = mesh.skeleton.bones.indexOf(B[name]); return new THREE.Matrix4().copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(B[name].matrixWorld).multiply(mesh.skeleton.boneInverses[bone]).multiply(mesh.bindMatrix).invert(); }, POLISHED, SATIN };

// called on the untouched bind pose, so positions can be given in plain metres
function dress(body, model, name, extras = null) {
  const B = body.bones, avatar = model.meta.avatar;
  let cloth = null; const heads = [];
  body.object3D.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    if (m.material.userData.cloth) cloth = m; else heads.push(m);
  });
  // the big curly hairstyle would have to be crushed to fit under anything, so that body goes bare-headed
  const army = name === 'army'; if (army) extras = { vest: '#6a6a4c', pads: '#4b4a36', boots: '#4a3b2a', gloves: '#2c2c22', helmet: true };
  const hatted = extras ? !!(extras.cap || extras.knit || extras.helmet) : name !== 'clerk' && avatar !== 'Female_Party_02';
  const vested = !extras && (name !== 'gang' || !hatted);                        // one rust accent: bandana, or waistcoat if no bandana
  const cache = (model.gear ||= {});
  let gear = cache[name];
  if (!gear) {
    const b = builder();
    if (vested) torsoGear(b, readBody(cloth), B, name);
    const hair = [];
    if (hatted) {
      const head = heads.find((m) => m.material.userData.skin), fit = fitHead(head, B);
      if (extras?.helmet) helmet(b, cloth, B, fit); else headGear(b, cloth, B, fit, extras ? extras.cap || extras.knit : name === 'police' ? '#141c36' : RUST, extras ? (extras.cap ? 'cap' : 'knit') : name === 'police');
      for (const m of heads) hair.push(flattenHair(m, B, fit));
    }
    if (extras) clothes(b, cloth, B, extras, army ? camoUV : null);
    if (extras?.glasses) sunglasses(b, cloth, B);
    if (extras?.bag) shoulderBag(b, cloth, B, extras.bag);
    if (extras?.pack) backpack(b, cloth, B, extras.pack);
    gear = cache[name] = { geo: b.finish(), hair };
  }
  heads.forEach((m, i) => { if (gear.hair[i]) m.geometry = gear.hair[i]; });
  const mesh = new THREE.SkinnedMesh(gear.geo, army ? fieldMaterial() : gearMaterial()); mesh.name = 'gear';
  mesh.position.copy(cloth.position); mesh.quaternion.copy(cloth.quaternion); mesh.scale.copy(cloth.scale);
  cloth.parent.add(mesh); mesh.updateMatrixWorld(true);
  mesh.bind(cloth.skeleton, cloth.bindMatrix);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.boundingSphere = (cloth.boundingSphere || (cloth.computeBoundingSphere(), cloth.boundingSphere)).clone();            // same space and size as the body it covers
  return mesh;
}

/* ---------- what the captured gaits do with the feet ---------- */
const N = 64;
// per clip and foot: when the foot is flat on the ground, and how far it travels backwards per cycle
function analyse(model, root, bones, mixer, act) {
  if (model.gait) return model.gait;
  const gait = {};
  for (const k of GAITS) {
    if (!act[k]) continue;
    for (const j in act) act[j].setEffectiveWeight(j === k ? 1 : 0);
    const y = [new Float32Array(N), new Float32Array(N)], z = [new Float32Array(N), new Float32Array(N)];
    for (let i = 0; i < N; i++) {
      act[k].time = frac(i / N + model.info[k].offset) * model.clips[k].duration;
      mixer.update(0); root.updateMatrixWorld(true);
      for (let s = 0; s < 2; s++) { wpos(bones[`Bip01_${SIDES[s]}_Foot`], v1); y[s][i] = v1.y; z[s][i] = v1.z; }
    }
    const down = [new Uint8Array(N), new Uint8Array(N)]; let sum = 0, n = 0;
    for (let s = 0; s < 2; s++) {
      const floor = Math.min(...y[s]);
      for (let i = 0; i < N; i++) {
        const dz = (z[s][(i + 1) % N] - z[s][(i + N - 1) % N]) * N / 2;
        if (y[s][i] < floor + 0.042 && dz < -0.4) { down[s][i] = 1; sum -= dz; n++; }
      }
    }
    gait[k] = { down, travel: n ? sum / n : model.stride[k] };
  }
  for (const j in act) act[j].setEffectiveWeight(j === 'idle' ? 1 : 0);
  mixer.update(0);
  return (model.gait = gait);
}

/* ---------- animated body shared by player and pedestrians ---------- */
// Everyone's contact shade is one instanced mesh: a dark patch under each shoe that fades as the foot lifts, and a wide faint one under the body.
const CROWD = [], SHADES = 3, MAX_SHADES = 64 * SHADES;
let shades = null;
// Pavements are drawn 5 cm above the level the game walks on, and sand a little under it: without this everyone stands ankle deep.
const DRAWN = { stone: 0.052, grass: 0.05, sand: -0.02 };
let terrain = null;
const footing = (o) => (terrain?.surfaceAt && o.position.y > -3 && !(o.position.y > 0.6) ? DRAWN[terrain.surfaceAt(o.position.x, o.position.z)] || 0 : 0);
function contactShade(object3D, body, groundOf) { CROWD.push({ object3D, body, groundOf }); }
function makeShades(scene) {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x - 31.5, y - 31.5) / 31.5, a = Math.max(0, 1 - d); data[(y * n + x) * 4 + 3] = 255 * Math.min(1, a * (1.9 - 0.75 * a)); }
  const map = new THREE.DataTexture(data, n, n); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fade = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHADES), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('fade', fade);
  const mat = new THREE.MeshBasicMaterial({ map, color: '#0a0806', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float fade; varying float vFade;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vFade = fade;');
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vFade;');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_SHADES); mesh.name = 'people-contact'; mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  Object.defineProperty(mesh, 'castShadow', { get: () => false, set() {} });        // a decal must never cast
  // the game refreshes world matrices once a frame, just before drawing: that is the moment everyone's feet are where they will be seen
  mesh.updateMatrixWorld = () => layShades(mesh, scene);
  scene.add(mesh);
  return mesh;
}
function layShades(mesh, scene) {
  const M = mesh.instanceMatrix.array, F = mesh.geometry.attributes.fade.array; let n = 0;
  const put = (x, y, z, wide, long, h, a) => {
    if (a < 0.02 || n >= MAX_SHADES) return; const c = Math.cos(h), s = Math.sin(h), o = n * 16;
    M[o] = c * wide; M[o + 1] = 0; M[o + 2] = -s * wide; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = 1; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = s * long; M[o + 9] = 0; M[o + 10] = c * long; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
    F[n++] = a;
  };
  for (let i = 0; i < CROWD.length; i++) {
    const p = CROWD[i], o = p.object3D; let top = o, on = o.visible; while (on && top.parent) { top = top.parent; on = top.visible; }
    if (!on || top !== scene) continue;
    const y = p.groundOf() + p.body.object3D.position.y + 0.016, f = p.body.feet, hip = wpos(p.body.bones.Bip01_Pelvis, v1), h = Math.max(0, hip.y - y);
    const down = p.body.R.mode === 'sim' || h < 0.6;
    put(hip.x, y, hip.z, down ? 1.0 : 0.78, down ? 1.0 : 0.78, 0, 0.34 * (1 - smooth(1.0, 2.3, h)));
    for (let k = 0; k < 2; k++) {
      const A = wpos(f[k].foot, v2), T = wpos(f[k].toe, v3), dx = T.x - A.x, dz = T.z - A.z, lift = Math.min(A.y - 0.08, T.y) - y;
      put(A.x + dx * 0.5, y + 0.001, A.z + dz * 0.5, 0.24, 0.44, Math.atan2(dx, dz), 0.62 * (1 - smooth(0.03, 0.24, lift)));
    }
  }
  mesh.count = n; mesh.visible = true;
  if (n) { mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.fade.needsUpdate = true; }
}
function shadeScene(object3D) { if (shades || !object3D.parent) return; let top = object3D; while (top.parent) top = top.parent; if (top.isScene) shades = makeShades(top); }

/* ---------- hand poses ----------
   wrist offset from its shoulder, elbow direction, finger direction, thumb direction; x = left, z = forward */
const hp = (x, y, z, px, py, pz, fx, fy, fz, tx, ty, tz) => [x, y, z, px, py, pz, fx, fy, fz, tx, ty, tz];
const mirror = (a) => a.map((v, i) => (i % 3 === 0 ? -v : v));
const GUARD_R = hp(0.11, -0.07, 0.2, -0.45, -1, -0.1, 0.25, 0.9, 0.35, 0.8, -0.1, -0.3), GUARD_L = mirror(GUARD_R);
const JAB = hp(-0.13, 0.06, 0.52, 0.7, -0.6, 0, -0.1, 0.05, 1, -1, 0, -0.1);
const CROSS = hp(0.16, 0.01, 0.5, -0.7, -0.6, 0, 0.12, 0.03, 1, 1, 0, -0.1);
const HOOK_OUT = hp(0.22, 0.0, 0.2, 1, 0.05, -0.3, -0.62, 0.5, 0.5, -0.3, 0.75, -0.2);      // the fist is already half turned
const HOOK = hp(-0.2, 0.08, 0.4, 1, 0.2, -0.05, -1, 0.05, 0.3, 0, 1, 0);
const PISTOL_R = hp(0.15, 0.0, 0.47, -0.5, -1, 0, 0, 0, 1, 0, 1, 0);
const SMG_R = hp(0.1, -0.13, 0.22, -0.8, -0.8, -0.2, 0, 0, 1, 0, 1, 0);
const SMG_LOW = hp(0.08, -0.36, 0.15, -0.8, -0.5, -0.4, 0.5, -0.32, 0.8, 0.1, 1, 0.33);
const LONG_R = hp(0.1, -0.13, 0.25, -0.8, -0.8, -0.2, 0, 0, 1, 0, 1, 0);          // the longer guns: the stock needs the room
const TUBE_R = hp(-0.02, -0.12, 0.19, -0.9, -0.9, 0, 0, 0, 1, 0, 1, 0), TUBE_LOW = hp(0.0, -0.3, 0.2, -0.9, -0.7, -0.2, 0.3, 0.35, 0.88, 0, 1, -0.3);      // the launcher: on the shoulder, or across the chest
// running with a gun: the pistol hand stays low by the ribs and only half follows the stride, a long gun lies across the chest
const PISTOL_RUN = hp(0.06, -0.33, 0.20, -0.75, -0.45, -0.7, -0.22, -0.42, 0.88, 0.12, 0.88, 0.42), LONG_RUN = hp(0.05, -0.31, 0.19, -0.9, -0.35, -0.35, 0.78, 0.30, 0.52, -0.25, 0.92, -0.15);
const COCKED = hp(0.27, 0.13, -0.08, 0.5, -0.6, -0.8, -0.1, 1, -0.25, -1, 0.1, 0.1), THROWN = hp(0.06, 0.02, 0.5, 0.4, -1, 0, 0, -0.25, 1, -1, 0, 0);
const UP_R = hp(-0.14, 0.27, 0.1, -1, -0.5, 0.1, 0, 1, 0.1, 1, 0, 0), UP_L = mirror(UP_R);
const CUP = hp(0.02, -0.04, -0.005, 0.8, -1, 0, -0.55, -0.05, 0.85, -0.1, 1, 0.25);        // offset from the pistol hand
const PALM_DOWN = hp(0, 0, 0, 1, 0.2, -0.3, -0.3, -0.1, 1, -1, 0, -0.2);
// bat: grip point from the base of the neck, then the direction the bat points
const BAT = {
  ready: [-0.14, -0.2, 0.26, -0.35, 0.86, -0.36],
  swings: [
    [[-0.3, -0.1, 0.06, -0.55, 0.35, -0.75], [-0.02, -0.2, 0.44, 0.1, 0.05, 1], [0.25, -0.12, 0.2, 0.8, 0.3, -0.5]],
    [[0.24, -0.06, 0.12, 0.6, 0.5, -0.62], [0.0, -0.22, 0.44, -0.15, 0.05, 1], [-0.27, -0.14, 0.18, -0.8, 0.25, -0.55]],
    [[-0.08, 0.2, 0.08, -0.15, 0.55, -0.82], [-0.03, -0.16, 0.45, 0, 0.1, 1], [0.03, -0.42, 0.34, 0.15, -0.55, 0.82]],
  ],
};
// which shoulder leads each hit (+ = right shoulder drives forward)
const TWIST = [-1, 1, -1], BAT_TWIST = [1, -1, 0.4];
const PUNCH = { fist: { dur: 0.44, hitAt: 0.18 }, bat: { dur: 0.66, hitAt: 0.26 } };
// the player's own blows answer the button: fully drawn back within two frames, home a moment later, and the rest of the time is follow-through
const SWIFT = { fist: { dur: 0.52, hitAt: 0.085 }, bat: { dur: 0.74, hitAt: 0.115 }, draw: 0.03, snap: 115 };
const COCK_R = hp(-0.12, -0.15, -0.08, -0.6, -0.35, -1, 0.3, 0.35, 0.9, 0.8, 0.1, -0.3), COCK_L = mirror(COCK_R);      // the fist back by the ribs, elbow behind

/* ragdoll: joint particles, their ground radius, the rigid links and the soft joint limits */
const P = { pelvis: 0, chest: 1, head: 2, shL: 3, shR: 4, elL: 5, elR: 6, haL: 7, haR: 8, hipL: 9, hipR: 10, knL: 11, knR: 12, ftL: 13, ftR: 14 };
const P_BONE = ['Spine', 'Neck', 'Head', 'L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot'].map((n) => 'Bip01_' + n);
const P_RAD = [0.11, 0.12, 0.11, 0.09, 0.09, 0.055, 0.055, 0.04, 0.04, 0.11, 0.11, 0.075, 0.075, 0.07, 0.07];
const LINKS = [[0, 1], [1, 2], [1, 3], [1, 4], [3, 4], [0, 3], [0, 4], [0, 9], [0, 10], [9, 10], [1, 9], [1, 10], [3, 9], [4, 10], [3, 5], [5, 7], [4, 6], [6, 8], [9, 11], [11, 13], [10, 12], [12, 14]];
// [a, b, smallest allowed distance as a share of the starting limb, limb links that make up that length]
const LIMITS = [[9, 13, 0.5, [18, 19]], [10, 14, 0.5, [20, 21]], [3, 7, 0.4, [14, 15]], [4, 8, 0.4, [16, 17]], [1, 11, 0.55, [0, 18]], [1, 12, 0.55, [0, 20]]];
const APART = [[11, 12, 0.15], [13, 14, 0.15], [5, 0, 0.19], [6, 0, 0.19], [7, 0, 0.17], [8, 0, 0.17], [2, 3, 0.2], [2, 4, 0.2], [2, 0, 0.5]];
// muscles: weak pulls back toward the posture the body had when it was hit
const MUSCLE = [[9, 13], [10, 14], [3, 7], [4, 8], [1, 11], [1, 12], [0, 2], [3, 11], [4, 12]];
const INERT = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'R_Clavicle', 'L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand'].map((n) => 'Bip01_' + n);

/* ---------- animated body shared by player and pedestrians ---------- */
const bounds = new WeakMap();      // measuring moves every corner of the skin by its bones: once for each shape, every later body of it is the same
function createBody(model, object3D, outfit, who = {}) {
  const root = cloneSkinned(model.scene);
  const tilt = new THREE.Group(); tilt.add(root); tilt.rotation.order = 'YXZ';
  object3D.add(tilt);
  const bones = {}, list = [];
  root.updateMatrixWorld(true);      // bounds below are read from the bones' world matrices
  root.traverse((o) => {
    if (o.isBone || o.name.startsWith('Bip01')) { bones[o.name] = o; o.userData = { slot: list.length }; list.push(o); }
    // limbs leave the bind-pose bounds while moving: give culling some slack
    if (o.isSkinnedMesh) { let s = bounds.get(o.geometry); if (!s) { o.computeBoundingSphere(); o.boundingSphere.radius *= 1.4; bounds.set(o.geometry, o.boundingSphere.clone()); } else o.boundingSphere = s.clone(); }
  });
  const B = (n) => bones['Bip01_' + n];
  const hipBone = bones.Bip01;
  if (OUTFITS[outfit]) dress({ object3D: tilt, bones }, model, outfit);
  else if (who.key) dress({ object3D: tilt, bones }, model, 'look-' + who.key, who);
  else if (who.cap || who.glasses || who.bag || who.pack) dress({ object3D: tilt, bones }, model, `kit-${who.cap}-${!!who.glasses}-${who.bag}-${who.pack}`, who);
  // this person's own colours; far away the same colours on a plain material
  const suitOf = suit(model.maps, model.meta.tones, who), look = suitOf.look, skins = [];
  root.traverse((o) => { if (o.isSkinnedMesh && o.userData.part) { o.material = suitOf[o.userData.part]; skins.push(o); } });
  let near = true;
  function detailed(on) { if (on === near) return; near = on; for (const o of skins) o.material = (on ? look.near : look.far)[o.userData.part]; }

  /* hands: which way fingers and thumb point in each hand's own frame, and how the fingers curl */
  const hands = SIDES.map((s) => {
    const hand = B(s + '_Hand'), inv = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
    const at = hand.getWorldPosition(new THREE.Vector3());
    const dir = (n) => B(s + n).getWorldPosition(new THREE.Vector3()).sub(at).applyQuaternion(inv).normalize();
    const f = dir('_Finger2'), th = dir('_Finger0'); th.addScaledVector(f, -th.dot(f)).normalize();
    const palm = new THREE.Vector3().crossVectors(f, th).multiplyScalar(s === 'R' ? -1 : 1);
    const curlAxis = new THREE.Vector3().crossVectors(f, palm).normalize().applyQuaternion(inv.clone().invert());
    const fingers = [];
    hand.traverse((o) => {
      const m = /Finger(\d)(\d?)$/.exec(o.name); if (!m) return;
      const axis = curlAxis.clone().applyQuaternion(o.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
      fingers.push({ b: o, axis, thumb: m[1] === '0', index: m[1] === '1' });
    });
    return { hand, f, th, palm, frame: handBasis(new THREE.Quaternion(), f, th).invert(), fingers, scale: hand.getWorldScale(new THREE.Vector3()).x, items: {}, curl: 0 };
  });

  const mixer = new THREE.AnimationMixer(root);
  const act = {};
  for (const [k, clip] of Object.entries(model.clips)) {
    act[k] = mixer.clipAction(clip); act[k].play(); act[k].setEffectiveWeight(k === 'idle' ? 1 : 0);
    if (GAITS.includes(k)) act[k].timeScale = 0;          // gait clips are driven by distance, not time
  }
  const gait = analyse(model, root, bones, mixer, act);
  let [tall, wide] = who.size || [1, 1]; const resize = (t, w) => { tall = t; wide = w; tilt.scale.set(tall * wide, tall, tall * wide); }; resize(tall, wide);
  const mood = { phone: 0, talk: 0, listen: 0, look: 0 }; let breath = Math.random() * 6;

  /* ----- additive posing: remember what the mixer wrote, because it skips values that did not change ----- */
  const savedQ = list.map(() => new THREE.Quaternion()), savedP = list.map(() => new THREE.Vector3());
  const dirty = new Uint8Array(list.length), dirtyList = new Int16Array(list.length);
  let nDirty = 0;
  function keep(b) {
    const i = b.userData.slot; if (dirty[i]) return;
    dirty[i] = 1; dirtyList[nDirty++] = i; savedQ[i].copy(b.quaternion); savedP[i].copy(b.position);
  }
  function restore() {
    for (let n = 0; n < nDirty; n++) { const i = dirtyList[n]; list[i].quaternion.copy(savedQ[i]); list[i].position.copy(savedP[i]); dirty[i] = 0; }
    nDirty = 0;
  }

  /* ----- bone tools (all in world space) ----- */
  const yawQ = new THREE.Quaternion(), fwd = new THREE.Vector3(), left = new THREE.Vector3();
  const rq = new THREE.Quaternion(), rp = new THREE.Quaternion(), ax = new THREE.Vector3();
  function setWorldQ(b, q) { keep(b); wquat(b.parent, rp).invert(); b.quaternion.copy(rp).multiply(q); b.updateWorldMatrix(false, true); }
  function turn(b, dq) { keep(b); wquat(b.parent, rp); rq.copy(rp).invert().multiply(dq).multiply(rp); b.quaternion.premultiply(rq); b.updateWorldMatrix(false, true); }
  const bq = new THREE.Quaternion();
  // rotate about an axis given in the character's own frame (x = left, z = forward)
  function bend(b, x, y, z, angle) {
    if (!b || Math.abs(angle) < 1e-4) return;
    turn(b, bq.setFromAxisAngle(ax.set(x, y, z).normalize().applyQuaternion(yawQ), angle));
  }
  const a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), aq = new THREE.Quaternion();
  function aimBone(b, child, target) {
    wpos(b, a1); wpos(child, a2).sub(a1).normalize(); a1.subVectors(target, a1).normalize();
    turn(b, aq.setFromUnitVectors(a2, a1));
  }
  const iH = new THREE.Vector3(), iK = new THREE.Vector3(), iA = new THREE.Vector3(), iN = new THREE.Vector3(), iP = new THREE.Vector3(), iT = new THREE.Vector3();
  function twoBone(upper, mid, end, target, pole, bias) {
    wpos(upper, iH); wpos(mid, iK); wpos(end, iA);
    const a = iH.distanceTo(iK), b = iK.distanceTo(iA);
    iN.subVectors(target, iH);
    const d = clamp(iN.length(), Math.abs(a - b) + 0.02, a + b - 0.001); iN.normalize();
    if (pole) iP.copy(pole); else iP.subVectors(iK, iH).addScaledVector(fwd, bias);
    iP.addScaledVector(iN, -iP.dot(iN)); if (iP.lengthSq() < 1e-8) iP.copy(fwd); iP.normalize();
    const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    iT.copy(iH).addScaledVector(iN, a * c).addScaledVector(iP, a * Math.sqrt(1 - c * c));
    aimBone(upper, mid, iT);
    iT.copy(iH).addScaledVector(iN, d);
    aimBone(mid, end, iT);
  }
  function moveHip(dx, dy, dz) {
    keep(hipBone); wpos(hipBone, a1); a1.x += dx; a1.y += dy; a1.z += dz;
    hipBone.parent.worldToLocal(a1); hipBone.position.copy(a1); hipBone.updateWorldMatrix(false, true);
  }

  /* ----- action state ----- */
  const S = {
    hold: 'none', aim: false, pitch: 0, hands: false, guard: 0,
    pT: -1, pI: 0, pBat: false, pQueued: false, pSince: 9,
    rec: newSpring(), flX: newSpring(), flZ: newSpring(), sp: newSpring(), hd: newSpring(), arm: newSpring(), flare: newSpring(),
    px: 0, pz: 0, vx: 0, vz: 0, hy: 0, hvy: 0, fresh: true, key: 0, twist: 0, gs: 0, gv: 0, run: 0, beat: 0,
    vault: 0, reach: 0, foot: 0, lastDt: 1 / 60, swift: false, snap: 0,
  };
  const feet = SIDES.map((s) => ({ thigh: B(s + '_Thigh'), calf: B(s + '_Calf'), foot: B(s + '_Foot'), toe: B(s + '_Toe0'),
    pos: new THREE.Vector3(), q: new THREE.Quaternion(), sq: new THREE.Quaternion(), to: new THREE.Vector3(), lock: false, lx: 0, lz: 0, ox: 0, oz: 0, vx: 0, vz: 0, down: false }));
  const vaultAt = new THREE.Vector3();

  /* ----- inertialization: keep the old pose's offset and speed, and let them die away ----- */
  const inert = INERT.map((n) => ({ b: bones[n], o1: new THREE.Quaternion(), o2: new THREE.Quaternion(), x0: new THREE.Vector3(), v0: new THREE.Vector3(), t: 9 }));
  const iv = new THREE.Vector3(), iq = new THREE.Quaternion(), ie = new THREE.Quaternion();
  function inertialize(dt, key) {
    const changed = key !== S.key && !S.fresh; S.key = key;
    for (let n = 0; n < inert.length; n++) {
      const e = inert[n], b = e.b;
      if (changed) {
        iq.copy(b.quaternion).invert();
        qLog(ie.copy(e.o1).multiply(iq), e.x0);
        qLog(ie.copy(e.o2).multiply(iq), iv);
        e.v0.subVectors(e.x0, iv).divideScalar(S.lastDt).clampLength(0, 12); e.t = 0; S.snap = S.swift && ((key % K.vault >= K.punch && S.pT >= 0) || key === K.aimPistol || key === K.aimLong || key === K.cocked) ? SWIFT.snap : 0;
      }
      if (e.t < 0.6) {
        e.t += dt;
        const w = S.snap || (key % K.vault >= K.punch ? TUNE.inert * 2 : TUNE.inert), k = Math.exp(-w * e.t);
        iv.copy(e.v0).addScaledVector(e.x0, w).multiplyScalar(e.t).add(e.x0).multiplyScalar(k).clampLength(0, 3.1);
        keep(b); b.quaternion.premultiply(qExp(iv, iq));
      }
      if (S.fresh) { e.o1.copy(b.quaternion); e.t = 9; }
      e.o2.copy(e.o1); e.o1.copy(b.quaternion);
    }
    for (let n = 0; n < inert.length; n++) inert[n].b.updateWorldMatrix(false, false);
    hipBone.updateWorldMatrix(false, true);
  }

  /* ----- arms: solve each hand toward a pose ----- */
  const hPose = [new Float32Array(12), new Float32Array(12)], hOn = [false, false];
  const hT = new THREE.Vector3(), hPole = new THREE.Vector3(), hF = new THREE.Vector3(), hTh = new THREE.Vector3(), hQ = new THREE.Quaternion(), frameQ = new THREE.Quaternion(), tmpQ = new THREE.Quaternion();
  const set = (i, a, b, t) => { hOn[i] = true; const o = hPose[i]; for (let j = 0; j < 12; j++) o[j] = b ? a[j] + (b[j] - a[j]) * t : a[j]; };
  function solveArm(i, from) {
    const s = SIDES[i], h = hands[i], o = hPose[i];
    hT.set(o[0], o[1], o[2]).applyQuaternion(frameQ);
    if (from) hT.add(from); else hT.add(wpos(B(s + '_UpperArm'), a2));
    hPole.set(o[3], o[4], o[5]).applyQuaternion(frameQ);
    twoBone(B(s + '_UpperArm'), B(s + '_Forearm'), h.hand, hT, hPole, 0);
    hF.set(o[6], o[7], o[8]).applyQuaternion(frameQ); hTh.set(o[9], o[10], o[11]).applyQuaternion(frameQ);
    handBasis(hQ, hF, hTh).multiply(h.frame);
    setWorldQ(h.hand, hQ);
  }
  const ARM_R = ['R_UpperArm', 'R_Forearm', 'R_Hand'].map(B), partQ = [0, 1, 2].map(() => new THREE.Quaternion());
  const bGrip = new THREE.Vector3(), bDir = new THREE.Vector3(), bF = new THREE.Vector3(), neck = new THREE.Vector3();
  const batNow = new Float32Array(6);
  function batHands() {
    wpos(B('Neck'), neck);
    bDir.set(batNow[3], batNow[4], batNow[5]).normalize();
    for (let i = 1; i >= 0; i--) {
      const h = hands[i], o = hPose[i], s = i ? 1 : -1;   // i = 1 is the right hand
      bF.set(i ? 0.45 : -0.45, -0.1, 0.85); bF.addScaledVector(bDir, -bF.dot(bDir)).normalize();
      bGrip.set(batNow[0], batNow[1], batNow[2]); if (!i) bGrip.addScaledVector(bDir, -0.085);
      bGrip.addScaledVector(bF, -0.07);
      hT.copy(bGrip).applyQuaternion(frameQ).add(neck);
      hPole.set(-0.8 * s, -1, -0.1).applyQuaternion(frameQ);
      twoBone(B(SIDES[i] + '_UpperArm'), B(SIDES[i] + '_Forearm'), h.hand, hT, hPole, 0);
      hF.copy(bF).applyQuaternion(frameQ); hTh.copy(bDir).applyQuaternion(frameQ);
      setWorldQ(h.hand, handBasis(hQ, hF, hTh).multiply(h.frame));
      o[0] = 0;
    }
  }
  const mixBat = (a, b, t) => { for (let j = 0; j < 6; j++) batNow[j] = a[j] + (b[j] - a[j]) * t; };
  // wind up, strike, follow through, come back
  function swing(i, t) {
    const k = BAT.swings[i];
    if (S.swift) { if (t < 0.115) mixBat(k[0], k[1], clamp((t - SWIFT.draw) / 0.085, 0, 1)); else if (t < 0.25) { const u = (t - 0.115) / 0.135; mixBat(k[1], k[2], u * (2 - u)); } else mixBat(k[2], BAT.ready, smooth(0.34, 0.74, t)); return; }
    if (t < 0.17) mixBat(BAT.ready, k[0], smooth(0, 0.16, t));
    else if (t < 0.26) mixBat(k[0], k[1], (t - 0.17) / 0.09);
    else if (t < 0.38) mixBat(k[1], k[2], (t - 0.26) / 0.12);
    else mixBat(k[2], BAT.ready, smooth(0.42, 0.66, t));
  }

  const strike = (t, o, rise, back) => smooth(o, o + rise, t) * (1 - smooth(back, back + 0.17, t)) - 0.22 * Math.sin(Math.PI * clamp((t - o + 0.03) / 0.07, 0, 1));

  // the same for a blow that starts drawn back: -0.6 at once, 1 at the hit, home again slowly
  const swift = (t, o, back) => { const u = smooth(SWIFT.draw + o, 0.085 + o, t); return -0.6 * (1 - u) + u * (1 - smooth(back, back + 0.28, t)); };

  /* upper body: decides what the arms and chest are doing this frame */
  function actions(dt) {
    hOn[0] = hOn[1] = false;
    let key = K.free, hipYaw = 0, chestYaw = 0, shoulder = 0, lean = 0, pitch = 0, batOn = false, support = 0, part = 1, curlL = 0.25, curlR = 0.25;
    if (S.guard > 0) S.guard -= dt;
    if (S.pT < 0) S.pSince += dt;
    else {
      S.pT += dt;
      const def = (S.swift ? SWIFT : PUNCH)[S.pBat ? 'bat' : 'fist'];
      if (S.pQueued && S.pT > def.hitAt + 0.08) { S.pQueued = false; S.pT = 0; S.pI = (S.pI + 1) % 3; }
      else if (S.pT >= def.dur) { S.pT = -1; S.pSince = 0; }
    }
    if (S.hold !== 'none') curlR = 1.0;
    if (S.hands) { key = K.up; set(0, UP_L); set(1, UP_R); curlL = curlR = 0.05; }
    else if (S.pT >= 0) {
      const t = S.pT, i = S.pI; key = K.punch + i;
      if (S.pBat) {
        const s = BAT_TWIST[i], late = 0.09;
        hipYaw = 0.45 * s * strike(t, late, 0.14, 0.4); chestYaw = 0.55 * s * strike(t, late + 0.03, 0.13, 0.42);
        lean = (i === 2 ? 0.35 : 0.08) * strike(t, late + 0.03, 0.14, 0.4);
        if (S.swift) { hipYaw = 0.45 * s * swift(t, 0.01, 0.34); chestYaw = 0.55 * s * swift(t, 0.025, 0.36); lean = (i === 2 ? 0.35 : 0.1) * swift(t, 0.02, 0.32); }
        swing(i, t); batOn = true; curlL = curlR = 1;
      } else {
        const s = TWIST[i];
        // the push starts at the hips and travels out: torso, shoulder, then elbow and fist
        hipYaw = 0.34 * s * strike(t, 0.01, 0.1, 0.22); chestYaw = 0.42 * s * strike(t, 0.04, 0.1, 0.24);
        shoulder = 0.22 * s * strike(t, 0.065, 0.09, 0.25); lean = 0.12 * strike(t, 0.04, 0.12, 0.25);
        const ext = smooth(0.085, 0.18, t) * (1 - smooth(0.22, 0.4, t));
        set(0, GUARD_L); set(1, GUARD_R);
        if (S.swift) {
          hipYaw = 0.36 * s * swift(t, 0, 0.19); chestYaw = 0.46 * s * swift(t, 0.006, 0.21); shoulder = 0.24 * s * swift(t, 0.012, 0.23); lean = 0.15 * swift(t, 0, 0.2);
          const n = i === 1 ? 1 : 0, o = hPose[n], from = i === 2 ? HOOK_OUT : n ? COCK_R : COCK_L, to = i === 2 ? HOOK : n ? CROSS : JAB, home = n ? GUARD_R : GUARD_L, q = smooth(SWIFT.draw, 0.088, t), z = smooth(0.17, 0.48, t);
          for (let j = 0; j < 12; j++) { o[j] = from[j] + (to[j] - from[j]) * q; o[j] += (home[j] - o[j]) * z; }
        } else if (i === 0) set(0, GUARD_L, JAB, ext);
        else if (i === 1) set(1, GUARD_R, CROSS, ext);
        else { set(0, GUARD_L, HOOK_OUT, smooth(-0.02, 0.13, t)); const o = hPose[0], q = smooth(0.08, 0.21, t), z = smooth(0.23, 0.44, t); for (let j = 0; j < 12; j++) { o[j] += (HOOK[j] - o[j]) * q; o[j] += (GUARD_L[j] - o[j]) * z; } }      // one sweep: out, round and home
        curlL = curlR = 1;
      }
    } else if (S.aim || S.guard > 0) {
      if (S.hold === 'pistol') { key = K.aimPistol; pitch = S.pitch; set(1, PISTOL_R); support = 1; curlL = 0.8; }
      else if (LONG[S.hold]) { key = K.aimLong; pitch = S.pitch; set(1, S.hold === 'smg' ? SMG_R : S.hold === 'launcher' ? TUBE_R : LONG_R); support = 2; chestYaw = S.hold === 'launcher' ? 0.1 : 0.22; curlL = 0.8; }
      else if (S.hold === 'grenade' || S.hold === 'molotov') { key = K.cocked; pitch = S.pitch * 0.5; set(1, COCKED, THROWN, clamp(S.rec.x * 2.6, 0, 1)); chestYaw = -0.3 + clamp(S.rec.x * 2, 0, 1) * 0.6; }
      else if (S.hold === 'bat') { key = K.batReady; mixBat(BAT.ready, BAT.ready, 0); batOn = true; chestYaw = -0.15; curlL = curlR = 1; }
      else { key = K.guard; set(0, GUARD_L); set(1, GUARD_R); chestYaw = 0.12; lean = 0.08; curlL = curlR = 1; }
    } else if (LONG[S.hold]) {
      key = K.lowLong; if (S.hold === 'launcher') set(1, TUBE_LOW); else set(1, SMG_LOW, LONG_RUN, S.run); support = 2; curlL = 0.8;
      if (S.run > 0.01) { const o = hPose[1], a = S.beat * 6.2832, e = S.run; o[0] += Math.sin(a) * 0.022 * e; o[1] += Math.cos(a * 2) * 0.016 * e; o[2] += Math.cos(a * 2 + 0.7) * 0.010 * e; o[7] += Math.sin(a) * 0.06 * e; }      // it rides with the shoulders
    } else { key = K.free + HOLDS.indexOf(S.hold); if (S.hold === 'pistol' && S.run > 0.01) { set(1, PISTOL_RUN); part = 0.62 * S.run; } }

    // recoil and flinch ride on top
    const rec = spring(S.rec, 0, 320, 24, dt), flz = spring(S.flZ, 0, 150, 15, dt), flx = spring(S.flX, 0, 150, 15, dt);
    const look = S.aim ? S.pitch : 0;
    bend(B('Spine'), 0, 1, 0, hipYaw);
    bend(B('Spine1'), 0, 1, 0, chestYaw * 0.5 + S.twist * 0.5); bend(B('Spine2'), 0, 1, 0, chestYaw * 0.5 + S.twist * 0.5);
    bend(B('Spine1'), 1, 0, 0, lean + look * 0.22 - rec * 0.05 + flz * 0.5);
    bend(B('Spine2'), 0, 0, 1, -flx * 0.5);
    bend(B('Neck'), 0, 1, 0, -(chestYaw + hipYaw) * 0.8);
    bend(B('Head'), 1, 0, 0, look * 0.4 + flz * 0.5); bend(B('Head'), 0, 0, 1, -flx * 0.4);
    if (shoulder) bend(B((shoulder > 0 ? 'R' : 'L') + '_Clavicle'), 0, 1, 0, shoulder);

    // hands follow the chest, but stay pointed where the character is aiming
    frameQ.setFromAxisAngle(UP, S.twist + (pitch || key === K.aimPistol || key === K.aimLong ? 0 : (chestYaw + hipYaw) * 0.6)).premultiply(yawQ);
    if (pitch) frameQ.multiply(tmpQ.setFromAxisAngle(ax.set(1, 0, 0), pitch));
    if (batOn) batHands();
    else {
      if (hOn[1]) {
        hPose[1][2] -= rec * 0.055; hPose[1][1] += rec * 0.03; hPose[1][7] += rec * 0.35;
        if (part < 1) { for (let j = 0; j < 3; j++) partQ[j].copy(ARM_R[j].quaternion); solveArm(1); for (let j = 0; j < 3; j++) { const b = ARM_R[j]; b.quaternion.copy(partQ[j].slerp(b.quaternion, part)); } ARM_R[0].updateWorldMatrix(false, true); } else solveArm(1);
      } else if (rec > 0.001) bend(B('R_Forearm'), 1, 0, 0, -rec * 0.4);
      if (hOn[0]) solveArm(0);
      if (support) {
        // the free hand is placed from the gun hand, so it cannot drift off the weapon
        const o = hPose[0];
        if (support === 1) o.set(CUP);
        else {
          const g = hPose[1], n = Math.hypot(g[6], g[7], g[8]), d = LONG[S.hold].fore;
          o[0] = g[6] / n * d - 0.01; o[1] = g[7] / n * d - 0.015; o[2] = g[8] / n * d; o[3] = 0.6; o[4] = -1; o[5] = 0;
          o[6] = -0.75; o[7] = 0.25; o[8] = 0.6; o[9] = -0.35; o[10] = 0.2; o[11] = 0.9;
        }
        solveArm(0, wpos(hands[1].hand, neck));
      }
    }
    hands[0].curl = S.grip ? S.grip[0] : curlL; hands[1].curl = S.grip ? S.grip[1] : curlR;
    return key;
  }
  function curlFingers(dt) {
    for (let i = 0; i < 2; i++) {
      const h = hands[i];
      h.now = h.now === undefined || S.fresh ? h.curl : h.now + (h.curl - h.now) * (1 - Math.exp(-18 * dt));
      for (let n = 0; n < h.fingers.length; n++) {
        const f = h.fingers[n];
        const amt = h.now * (f.thumb ? 0.28 : i === 1 && f.index && (S.hold === 'pistol' || LONG[S.hold]) ? 0.6 : 1.15);
        keep(f.b); f.b.quaternion.premultiply(aq.setFromAxisAngle(f.axis, amt));
      }
    }
  }

  /* overlapping action: chest, head and arms lag behind the body and settle on springs */
  function overlap(dt) {
    const x = object3D.position.x, z = object3D.position.z, hy = wpos(hipBone, a1).y - object3D.position.y - tilt.position.y;
    let af = 0, al = 0, ay = 0;
    if (!S.fresh && Math.hypot(x - S.px, z - S.pz) < 1) {
      const vx = (x - S.px) / dt, vz = (z - S.pz) / dt, hvy = (hy - S.hy) / dt;
      const ax0 = (vx - S.vx) / dt, az0 = (vz - S.vz) / dt;
      af = clamp(ax0 * fwd.x + az0 * fwd.z, -14, 14); al = clamp(ax0 * left.x + az0 * left.z, -14, 14);
      ay = clamp((hvy - S.hvy) / dt, -25, 25);
      S.vx = vx; S.vz = vz; S.hvy = hvy;
    } else S.vx = S.vz = S.hvy = 0;
    S.px = x; S.pz = z; S.hy = hy;
    const sp = spring(S.sp, clamp(-af * 0.007, -0.11, 0.11), 130, 11, dt);
    const hd = spring(S.hd, clamp(-af * 0.006 - ay * 0.004, -0.14, 0.14), 170, 11, dt);
    const arm = spring(S.arm, clamp(af * 0.022, -0.35, 0.35), 80, 7, dt);
    const flare = spring(S.flare, clamp(-ay * 0.006 + Math.abs(al) * 0.008, -0.05, 0.18), 90, 8, dt);
    bend(B('Spine1'), 1, 0, 0, sp); bend(B('Spine2'), 0, 0, 1, clamp(al * 0.004, -0.06, 0.06));
    bend(B('Head'), 1, 0, 0, hd);
    for (let i = 0; i < 2; i++) {
      const u = B(SIDES[i] + '_UpperArm'), s = i ? -1 : 1;
      bend(u, 1, 0, 0, arm); bend(u, 0, 0, 1, s * flare);
    }
  }

  /* ----- legs: hip drop, stride warp and foot lock ----- */
  const w = { walk: 0, run: 0, sprint: 0 };
  let g = 0, moving = 0;
  function legs(dt, speed, phase, stride, lite, drop, back = 0, shifting = false, air = 0, aloft = false) {
    let k = 1;
    if (!lite && speed > 0.5) {
      let travel = 0, meta = 0;
      for (let n = 0; n < 3; n++) { const c = GAITS[n]; if (gait[c] && g > 0) { travel += w[c] / g * gait[c].travel; meta += w[c] / g * model.stride[c]; } }
      if (travel > 0) k = lerp(1, clamp(meta / (travel * g), TUNE.warpMin, TUNE.warpMax), smooth(0.5, 1.0, speed));
    }
    const idx = Math.floor(frac(phase) * N) % N;
    let need = 0;
    for (let i = 0; i < 2; i++) {
      const f = feet[i];
      let planted = speed < 0.12 && !aloft;
      if (!planted && !aloft) { let s = 0; for (let n = 0; n < 3; n++) { const c = GAITS[n]; if (gait[c]) s += w[c] * gait[c].down[i][idx]; } planted = s > 0.5 * g; }
      f.to.copy(f.pos);
      if (k !== 1) {
        // lengthen or shorten the step around the hip so the planted foot travels exactly as far as the body
        wpos(f.thigh, a1); const d = (f.to.x - a1.x) * fwd.x + (f.to.z - a1.z) * fwd.z;
        f.to.x += fwd.x * d * (k - 1); f.to.z += fwd.z * d * (k - 1);
      }
      if (lite) { f.lock = false; f.ox = f.oz = 0; f.down = planted; continue; }
      if (S.fresh || shifting) { f.lock = false; if (S.fresh) f.ox = f.oz = f.vx = f.vz = 0; }
      if (planted && !shifting) {
        if (!f.lock && !f.down) { f.lock = true; f.lx = f.to.x + f.ox; f.lz = f.to.z + f.oz; }
        else if (!f.lock && S.fresh) { f.lock = true; f.lx = f.to.x; f.lz = f.to.z; }
      } else f.lock = false;
      if (f.lock && Math.hypot(f.lx - f.to.x, f.lz - f.to.z) > TUNE.lockMax) { f.lock = false; }
      f.down = planted;
      if (f.lock) { const x = f.lx - f.to.x, z = f.lz - f.to.z; if (dt > 0) { f.vx = clamp((x - f.ox) / dt, -7, 7); f.vz = clamp((z - f.oz) / dt, -7, 7); } f.ox = x; f.oz = z; }
      else {
        if (Math.hypot(f.ox, f.oz) > 0.6) f.ox = f.oz = f.vx = f.vz = 0;          // teleported
        // what is left of the lock goes with the speed the foot had, so lifting off is not a jerk
        const r = speed > 0.12 ? 17 : 9, e = Math.exp(-r * dt), jx = (f.vx + r * f.ox) * dt, jz = (f.vz + r * f.oz) * dt; f.ox = (f.ox + jx) * e; f.oz = (f.oz + jz) * e; f.vx = (f.vx - r * jx) * e; f.vz = (f.vz - r * jz) * e;
      }
      f.to.x += f.ox; f.to.z += f.oz;
      // a locked foot the leg cannot reach pulls the hips down a little rather than sliding
      if (f.lock) {
        wpos(f.thigh, a1); wpos(f.calf, a2); wpos(f.foot, iA); const L = (a1.distanceTo(a2) + a2.distanceTo(iA)) * 0.988;
        const hx = Math.hypot(f.to.x - a1.x, f.to.z - a1.z), up = a1.y - drop - f.to.y;
        need = Math.max(need, up - Math.sqrt(Math.max(0, L * L - hx * hx)));
      }
      // at rest, idle breathing is allowed to move the hips, so a foot with no lock needs nothing
    }
    need = clamp(need, 0, 0.14); S.reach = S.fresh ? need : need + (S.reach - need) * Math.exp(-(need > S.reach ? 26 : 5) * dt);
    const total = drop + S.reach;
    const hang = smooth(0.06, 0.85, air); let off = total > 0.002 || k !== 1 || hang > 0;      // coming down the legs reach for the ground, going up they let go of it
    for (let i = 0; i < 2 && !off; i++) if (feet[i].ox || feet[i].oz) off = Math.hypot(feet[i].ox, feet[i].oz) > 0.002;
    if (!off) return;
    if (hang > 0) for (let i = 0; i < 2; i++) { const f = feet[i]; f.to.lerp(wpos(f.foot, iA), hang); f.sq.copy(f.q); f.q.slerp(wquat(f.foot, tmpQ), hang); }
    if (total > 0.002) moveHip(-fwd.x * back, -total, -fwd.z * back);
    for (let i = 0; i < 2; i++) {
      const f = feet[i]; wpos(f.thigh, a1); wpos(f.calf, a2); wpos(f.foot, iA); const L = a1.distanceTo(a2) + a2.distanceTo(iA), d = iA.copy(f.to).sub(a1).length(), from = L * 0.962, most = L * 0.9975;
      if (d > from) f.to.copy(a1).addScaledVector(iA, (from + (most - from) * (1 - Math.exp(-(d - from) / (most - from)))) / d);      // a knee never snaps straight: close to full stretch the leg gives way little by little
      twoBone(f.thigh, f.calf, f.foot, f.to, null, 0.12 + back * 14); setWorldQ(f.foot, f.q); if (hang > 0) f.q.copy(f.sq);
    }
  }

  /* ----- ragdoll ----- */
  let falls = object3D.id;
  const R = {
    ft: [new THREE.Vector3(), new THREE.Vector3()], mode: '', t: 0, dead: false, gy: 0, rest: 0,
    p: P_BONE.map(() => new THREE.Vector3()), o: P_BONE.map(() => new THREE.Vector3()),
    len: LINKS.map(() => 0), mus: MUSCLE.map(() => 0), pb: P_BONE.map((n) => bones[n]),
    q: list.map(() => new THREE.Quaternion()), pos: list.map(() => new THREE.Vector3()),
    hipQ: new THREE.Quaternion(), chestQ: new THREE.Quaternion(), hipB: new THREE.Quaternion(), chestB: new THREE.Quaternion(), at: new THREE.Vector3(), acc: 0,
  };
  const rA = new THREE.Vector3(), rB = new THREE.Vector3(), rF = new THREE.Vector3(), rS = new THREE.Vector3(), rQ = new THREE.Quaternion();
  const snapshot = () => { for (let i = 0; i < list.length; i++) { R.q[i].copy(list[i].quaternion); R.pos[i].copy(list[i].position); } };
  const hipBasis = (out) => basis(out, rS.subVectors(R.p[P.hipL], R.p[P.hipR]), rA.subVectors(R.p[P.chest], R.p[P.pelvis]));
  const chestBasis = (out) => basis(out, rS.subVectors(R.p[P.shL], R.p[P.shR]), rA.subVectors(R.p[P.chest], R.p[P.pelvis]));

  function startRagdoll(vx, vy, vz) {
    const h = 1 / 120;
    if (R.mode === 'sim') { for (let i = 0; i < 15; i++) R.o[i].set(R.o[i].x - vx * h, R.o[i].y - vy * h, R.o[i].z - vz * h); R.t = 0; R.rest = 0; return; }
    object3D.updateWorldMatrix(true, true);
    snapshot(); restore();
    for (let i = 0; i < list.length; i++) { keep(list[i]); list[i].quaternion.copy(R.q[i]); list[i].position.copy(R.pos[i]); }
    object3D.updateWorldMatrix(true, true);
    for (let i = 0; i < 15; i++) {
      wpos(R.pb[i], R.p[i]); if (i === P.head) R.p[i].y += 0.06;
      R.p[i].y = Math.max(R.p[i].y, object3D.position.y + S.foot + P_RAD[i]);
      // the hit lands on the upper body, so it goes over instead of sliding
      const k = i === P.head || i === P.chest || i === P.shL || i === P.shR ? 1.3 : i >= P.knL ? 0.55 : 1;
      R.o[i].set(R.p[i].x - vx * k * h, R.p[i].y - vy * h, R.p[i].z - vz * k * h);
    }
    // a knock with no push still has to fall somewhere
    if (Math.hypot(vx, vz) < 0.5) for (let i = 1; i <= 4; i++) { R.o[i].x += Math.sin(object3D.rotation.y) * 0.9 * h; R.o[i].z += Math.cos(object3D.rotation.y) * 0.9 * h; }
    // the legs give way and the arms fly: without this a standing body topples like a plank
    const seed = ++falls * 2.399;
    object3D.getWorldQuaternion(rQ); rF.set(0, 0, 1).applyQuaternion(rQ); rS.set(1, 0, 0).applyQuaternion(rQ);
    const kick = (i, f, s, up) => { R.o[i].x -= (rF.x * f + rS.x * s) * h; R.o[i].z -= (rF.z * f + rS.z * s) * h; R.o[i].y -= up * h; };
    kick(P.knL, 3.4 + Math.sin(seed), 0.5, 0.4); kick(P.knR, 2.0 - Math.sin(seed), -0.4, 0);
    kick(P.pelvis, -0.8, Math.sin(seed * 1.7) * 0.6, -2.2);
    kick(P.haL, Math.sin(seed * 2.3), 1.6, 1.4 + Math.sin(seed)); kick(P.haR, Math.cos(seed * 1.3), -1.6, 1.4 - Math.sin(seed));
    kick(P.ftL, Math.cos(seed) * 0.8, 0.4, 0.3);
    for (let i = 0; i < LINKS.length; i++) R.len[i] = R.p[LINKS[i][0]].distanceTo(R.p[LINKS[i][1]]);
    for (let i = 0; i < MUSCLE.length; i++) R.mus[i] = R.p[MUSCLE[i][0]].distanceTo(R.p[MUSCLE[i][1]]);
    hipBasis(R.hipB).invert(); chestBasis(R.chestB).invert();
    wquat(hipBone, R.hipQ); wquat(B('Spine1'), R.chestQ);
    R.mode = 'sim'; R.t = 0; R.rest = 0; R.acc = 0; R.gy = object3D.position.y + S.foot;
    S.pT = -1; S.pQueued = false; S.guard = 0; S.aim = false; S.hands = false; S.vault = 0;
  }

  function pull(a, b, want, k, onlyNear) {
    const p = R.p[a], q = R.p[b]; rA.subVectors(q, p);
    const d = rA.length(); if (d < 1e-6 || (onlyNear && d >= want)) return;
    const c = (d - want) / d * 0.5 * k; p.addScaledVector(rA, c); q.addScaledVector(rA, -c);
  }
  // knees only bend forward and elbows only back, measured against the way the hips face
  function hinge(a, j, b, sign) {
    const A = R.p[a], J = R.p[j], C = R.p[b];
    rB.addVectors(A, C).multiplyScalar(0.5); const o = rA.subVectors(J, rB).dot(rF) * sign;
    if (o < 0) { const c = -o * sign * 0.4; J.addScaledVector(rF, c); A.addScaledVector(rF, -c * 0.5); C.addScaledVector(rF, -c * 0.5); }
  }
  function simStep(h, world) {
    const p = R.p;
    let energy = 0;
    for (let i = 0; i < 15; i++) {
      rA.subVectors(p[i], R.o[i]).multiplyScalar(0.995).clampLength(0, 14 * h);
      R.o[i].copy(p[i]); p[i].add(rA); p[i].y -= 11 * h * h;
      energy += rA.lengthSq();
    }
    rF.subVectors(p[P.hipL], p[P.hipR]).cross(rA.subVectors(p[P.chest], p[P.pelvis])).normalize();
    for (let n = 0; n < 8; n++) {
      for (let i = 0; i < MUSCLE.length; i++) pull(MUSCLE[i][0], MUSCLE[i][1], R.mus[i], 0.0012);
      for (let i = 0; i < APART.length; i++) pull(APART[i][0], APART[i][1], APART[i][2], 0.5, true);
      for (let i = 0; i < LIMITS.length; i++) { const L = LIMITS[i]; pull(L[0], L[1], (R.len[L[3][0]] + R.len[L[3][1]]) * L[2], 0.6, true); }
      hinge(P.hipL, P.knL, P.ftL, 1); hinge(P.hipR, P.knR, P.ftR, 1); hinge(P.shL, P.elL, P.haL, -1); hinge(P.shR, P.elR, P.haR, -1);
      for (let i = 0; i < LINKS.length; i++) pull(LINKS[i][0], LINKS[i][1], R.len[i], 1);
      for (let i = 0; i < 15; i++) if (p[i].y < R.gy + P_RAD[i]) p[i].y = R.gy + P_RAD[i];
    }
    for (let i = 0; i < 15; i++) {
      if (p[i].y <= R.gy + P_RAD[i] + 0.004) {          // ground friction, no bounce
        R.o[i].x += (p[i].x - R.o[i].x) * 0.18; R.o[i].z += (p[i].z - R.o[i].z) * 0.18; R.o[i].y = p[i].y;
      }
    }
    if (world) for (let i = 0; i < 3; i++) {
      const c = world.resolveCircle(p[i].x, p[i].z, 0.16);
      if (c && c.hit) { p[i].x = c.x; p[i].z = c.z; R.o[i].x = c.x; R.o[i].z = c.z; }
    }
    R.rest = energy < 15 * (0.12 * h) ** 2 ? R.rest + h : 0;
  }
  function lift(n, r) { const y = wpos(n, rB).y - r; return y < R.gy ? R.gy - y : 0; }
  function floor() {
    let up = Math.max(lift(B('Head'), 0.09), lift(B('Spine'), 0.09), lift(B('Spine2'), 0.09));
    for (let i = 0; i < 2; i++) { const s = SIDES[i]; up = Math.max(up, lift(B(s + '_Hand'), 0.02), lift(B(s + '_Forearm'), 0.03), lift(B(s + '_Calf'), 0.05), lift(B(s + '_Foot'), 0.05), lift(B(s + '_Toe0'), -0.02)); }
    if (up > 0.001) moveHip(0, up, 0);
  }
  const limb = (bone, child, a, b) => aimBone(bone, child, rB.subVectors(R.p[b], R.p[a]).add(wpos(bone, rF)));
  function applyRagdoll() {
    object3D.position.x = R.p[0].x; object3D.position.z = R.p[0].z; object3D.position.y = R.gy - S.foot;
    for (let i = 0; i < list.length; i++) { list[i].quaternion.copy(R.q[i]); list[i].position.copy(R.pos[i]); }
    tilt.rotation.set(0, 0, 0);
    object3D.updateWorldMatrix(true, true);
    setWorldQ(hipBone, hipBasis(rQ).multiply(R.hipB).multiply(R.hipQ));
    wpos(B('Spine'), rB); moveHip(R.p[0].x - rB.x, R.p[0].y - rB.y, R.p[0].z - rB.z);
    setWorldQ(B('Spine1'), chestBasis(rQ).multiply(R.chestB).multiply(R.chestQ));
    limb(B('Neck'), B('Head'), P.chest, P.head);
    for (let i = 0; i < 2; i++) {
      const s = SIDES[i];
      limb(B(s + '_UpperArm'), B(s + '_Forearm'), P.shL + i, P.elL + i); limb(B(s + '_Forearm'), B(s + '_Hand'), P.elL + i, P.haL + i);
      limb(B(s + '_Thigh'), B(s + '_Calf'), P.hipL + i, P.knL + i); limb(B(s + '_Calf'), B(s + '_Foot'), P.knL + i, P.ftL + i);
    }
    floor();
  }
  // stand up where the body came to rest, facing the way it would naturally rise
  function startGetUp() {
    snapshot(); wquat(hipBone, R.hipQ); wpos(hipBone, R.at);
    rS.subVectors(R.p[P.hipL], R.p[P.hipR]); rF.crossVectors(rS, rA.subVectors(R.p[P.chest], R.p[P.pelvis]));
    const faceUp = rF.y > 0 ? -1 : 1;
    rA.subVectors(R.p[P.chest], R.p[P.pelvis]);
    if (Math.hypot(rA.x, rA.z) > 0.08) object3D.rotation.y = Math.atan2(rA.x * faceUp, rA.z * faceUp);
    object3D.position.set(R.p[0].x, R.gy - S.foot, R.p[0].z);
    for (let i = 0; i < 2; i++) wpos(feet[i].foot, R.ft[i]);
    R.mode = 'up'; R.t = 0; S.fresh = true;
  }
  const uq = new THREE.Quaternion(), upHipQ = new THREE.Quaternion(), upAt = new THREE.Vector3();
  const stepAt = [new THREE.Vector3(), new THREE.Vector3()], plantAt = new THREE.Vector3(), upFoot = new THREE.Quaternion();
  function blendUp() {
    const T = TUNE.getUp, k = smooth(0, 0.6 * T, R.t), turnK = smooth(0.12 * T, 0.7 * T, R.t), riseK = smooth(0.25 * T, 0.8 * T, R.t), tuck = smooth(0, 0.45 * T, R.t);
    wquat(hipBone, upHipQ); wpos(hipBone, upAt);
    for (let i = 0; i < 2; i++) wpos(feet[i].foot, stepAt[i]);
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; if (b === hipBone) continue;
      keep(b); b.quaternion.copy(uq.copy(R.q[i]).slerp(b.quaternion, k));
    }
    setWorldQ(hipBone, uq.copy(R.hipQ).slerp(upHipQ, turnK));
    wpos(hipBone, rA);
    moveHip(lerp(R.at.x, upAt.x, tuck) - rA.x, lerp(R.at.y, upAt.y, riseK) - rA.y, lerp(R.at.z, upAt.z, tuck) - rA.z);
    R.gy = object3D.position.y + tilt.position.y;
    const hand = smooth(0, 0.2 * T, R.t) * (1 - smooth(0.45 * T, 0.7 * T, R.t));
    for (let i = 0; i < 2; i++) {
      const f = feet[i], A = SIDES[i] + '_';
      plantAt.copy(R.ft[i]).lerp(stepAt[i], tuck); plantAt.y += Math.sin(Math.PI * tuck) * 0.04;
      wquat(f.foot, upFoot).slerp(f.q, k);
      twoBone(f.thigh, f.calf, f.foot, plantAt, null, 0.4); setWorldQ(f.foot, upFoot);
      if (hand > 0.01) {
        wpos(B(A + 'UpperArm'), a2); wpos(hands[i].hand, plantAt);
        rB.set(a2.x + fwd.x * 0.12, R.gy + 0.04, a2.z + fwd.z * 0.12); plantAt.lerp(rB, hand);
        rB.copy(left).multiplyScalar(i ? -1 : 1).addScaledVector(fwd, -0.6);
        twoBone(B(A + 'UpperArm'), B(A + 'Forearm'), hands[i].hand, plantAt, rB, 0);
      }
    }
    floor();
  }
  function stand() { if (R.mode) restore(); R.mode = ''; R.dead = false; S.fresh = true; }

  /* ----- one frame ----- */
  // m: { speed, phase, air, airSide, fall, dip, crouch, vault, lite, low: how far crouched, posed: how much of the legs somebody else poses }
  function animate(dt, m, world) {
    if (R.mode === 'sim') {
      R.t += dt;
      if (R.dead && R.t > 3 && R.rest > 0.5) return R.stride;          // at rest for good: the pose stays as it is
      R.acc = Math.min(R.acc + dt, 0.1);
      while (R.acc >= 1 / 120) {
        R.acc -= 1 / 120;
        if (world) R.gy = world.heightAt(R.p[0].x, R.p[0].z) + S.foot;
        simStep(1 / 120, world);
      }
      applyRagdoll();
      if (!R.dead && R.t > TUNE.getUpAfter) startGetUp();
      return R.stride;
    }
    let { speed, phase, air, dip, crouch } = m;
    if (R.mode === 'up') {
      R.t += dt; speed = 0; air = 0;
      crouch = 1 - smooth(0.4 * TUNE.getUp, TUNE.getUp, R.t);
    }
    restore();
    if (!m.lite || S.fresh) S.foot = footing(object3D);
    if (!m.free) tilt.position.y += (S.foot - tilt.position.y) * (S.fresh ? 1 : 1 - Math.exp(-14 * dt));
    // in the air the stride fades out, so the jump pose is built on a neutral body
    // the mixture of gaits follows the speed a moment later, so a sudden stop or start never throws the legs from one clip into another
    if (S.fresh) { S.gs = speed; S.gv = 0; } else { const y = S.gs - speed, j = (S.gv + 15 * y) * dt, e = Math.exp(-15 * dt); S.gs = Math.max(0, speed + (y + j) * e); S.gv = (S.gv - 15 * j) * e; } const gs = S.gs;
    moving = smooth(0.05, 0.9, gs); g = moving * (1 - 0.85 * air);
    const run = act.run ? smooth(1.7, 3.0, gs) : 0;
    const spr = act.sprint ? smooth(3.4, 5.2, gs) : 0;
    w.walk = g * (1 - run); w.run = g * run * (1 - spr); w.sprint = g * run * spr;
    let busy = 0;
    for (let n = 0; n < STILL.length; n++) {
      const k = STILL[n], on = m.mood === k && speed < 0.12 && !S.hands && !R.mode ? 1 : 0;
      if (on && !mood[k]) act[k].time = 0;
      mood[k] = clamp(mood[k] + (on ? dt : -dt) * 1.8, 0, 1); const e = mood[k] * mood[k] * (3 - 2 * mood[k]); busy += e; act[k].setEffectiveWeight((1 - g) * e);
    }
    act.idle.setEffectiveWeight((1 - g) * Math.max(0, 1 - busy));
    showPhone(mood.phone > 0.55 || !!m.film);
    let stride = 0;
    for (let n = 0; n < 3; n++) {
      const k = GAITS[n];
      if (!act[k]) continue;
      act[k].setEffectiveWeight(w[k]);
      act[k].time = frac(phase + model.info[k].offset) * model.clips[k].duration;
      stride += (g ? w[k] / g : k === 'walk' ? 1 : 0) * model.stride[k];
    }
    stride *= lerp(0.6, 1, moving);
    stride *= tall; R.stride = stride;
    mixer.update(dt);
    object3D.updateWorldMatrix(true, true);
    wquat(object3D, yawQ); fwd.set(0, 0, 1).applyQuaternion(yawQ); left.set(1, 0, 0).applyQuaternion(yawQ);
    for (let i = 0; i < 2; i++) { wpos(feet[i].foot, feet[i].pos); wquat(feet[i].foot, feet[i].q); }

    if (air > 0.001) {
      for (let i = 0; i < 2; i++) {
        const n = SIDES[i], s = i ? -1 : 1, lead = s === -m.airSide, fall = m.fall;
        bend(B(n + '_Thigh'), 1, 0, 0, air * (lead ? lerp(-0.85, -0.4, fall) : lerp(0.1, -0.15, fall)));
        bend(B(n + '_Calf'), 1, 0, 0, air * (lead ? lerp(1.05, 0.3, fall) : lerp(0.85, 0.5, fall)));
        bend(B(n + '_Foot'), 1, 0, 0, air * 0.15);
        bend(B(n + '_UpperArm'), 0, 0, 1, s * air * lerp(0.3, 0.65, fall));
        bend(B(n + '_UpperArm'), 1, 0, 0, air * (lead ? 0.42 : -0.5) * (1 - 0.7 * fall));
        bend(B(n + '_Forearm'), 1, 0, 0, -air * (lead ? 0.6 : 0.95));
      }
    }
    if (m.sit > 0.001) {      // on a seat: the caller lowers the body to the seat height
      const e = m.sit, calm = S.aim ? 0 : e;
      for (let i = 0; i < 2; i++) { const n = SIDES[i], s = i ? -1 : 1; bend(B(n + '_Thigh'), 1, 0, 0, -1.42 * e); bend(B(n + '_Thigh'), 0, 1, 0, s * 0.13 * e); bend(B(n + '_Calf'), 1, 0, 0, 1.34 * e); bend(B(n + '_UpperArm'), 1, 0, 0, -0.5 * calm); bend(B(n + '_UpperArm'), 0, 0, 1, s * -0.06 * calm); bend(B(n + '_Forearm'), 1, 0, 0, -0.62 * calm); }
      bend(B('Spine'), 1, 0, 0, -0.1 * e); bend(B('Neck'), 1, 0, 0, 0.08 * e);
    }
    const low = m.low || 0;      // crouched: the back folds, the eyes stay up, one foot steps forward (the knees follow from the hip drop below)
    if (low > 0.001) {
      const e = low * (S.aim ? 0.5 : 1), still = low * (1 - moving);
      bend(B('Spine'), 1, 0, 0, 0.42 * e); bend(B('Spine1'), 1, 0, 0, 0.24 * e); bend(B('Neck'), 1, 0, 0, -0.22 * e); bend(B('Head'), 1, 0, 0, -0.34 * e);
      for (let i = 0; i < 2; i++) { const f = feet[i], s = i ? -1 : 1; f.pos.addScaledVector(fwd, (i ? -0.24 : 0.17) * still).addScaledVector(left, s * 0.045 * still); if (i) { f.pos.y += 0.075 * still; f.q.premultiply(tmpQ.setFromAxisAngle(left, 0.62 * still)); } }
    }
    const shifting = Math.abs(low - (S.low || 0)) > 0.002; S.low = low;
    // hips and shoulders turn against each other, read from where the feet actually are
    if (!m.lite && g > 0.01) {
      const d = (feet[0].pos.x - feet[1].pos.x) * fwd.x + (feet[0].pos.z - feet[1].pos.z) * fwd.z;
      const tw = clamp(d / Math.max(stride * 0.5, 0.5), -1, 1) * g * (0.06 + 0.07 * run);
      bend(B('Spine'), 0, 1, 0, -tw * 0.6); bend(B('Spine1'), 0, 1, 0, tw); bend(B('Spine2'), 0, 1, 0, tw * 0.9); bend(B('Neck'), 0, 1, 0, -tw * 1.2);
    }
    // weight of a crouch or landing goes into the chest too
    const drop = Math.max(0, -dip) * 1.3 + crouch * 0.11 + (R.mode === 'up' ? crouch * 0.34 : 0);
    if (drop > 0.002) bend(B('Spine1'), 1, 0, 0, drop * (R.mode === 'up' ? 1.5 : 1.7));
    if (!m.lite && dt > 0) overlap(Math.min(dt, 0.05));
    S.run = smooth(2.3, 4.6, gs) * (1 - air); S.beat = phase;
    const key = actions(dt) + (m.vault > 0 ? K.vault : 0) + (R.mode ? K.gettingUp : 0);
    if (m.vault > 0) {
      const v = m.vault;
      for (let i = 0; i < 2; i++) {
        const n = SIDES[i], s = i ? -1 : 1, t = v * (i ? 1 : 0.85);
        bend(B(n + '_Thigh'), 1, 0, 0, -t * 0.9); bend(B(n + '_Thigh'), 0, 0, 1, s * t * 0.12);
        bend(B(n + '_Calf'), 1, 0, 0, t * 1.1);
      }
      bend(B('Spine1'), 1, 0, 0, v * 0.55);
      frameQ.copy(yawQ); hPose[0].set(PALM_DOWN);
      wpos(B('L_UpperArm'), a1); wpos(hands[0].hand, a2);
      vaultAt.set(a1.x + fwd.x * 0.3 + left.x * 0.08, m.top + 0.06, a1.z + fwd.z * 0.3 + left.z * 0.08).lerp(a2, 1 - v);
      solveArm(0, vaultAt);
    }
    if (!mood.phone && !mood.talk && !mood.listen || key) curlFingers(dt);
    if (!m.lite) {
      breath += dt * (1.5 + 2.2 * (m.puff || 0));
      bend(B('Spine2'), 1, 0, 0, -(0.010 + 0.022 * (m.puff || 0)) * Math.sin(breath));
      const gz = (m.gaze || 0) * (key < K.up ? 1 : 0); if (gz) { bend(B('Neck'), 0, 1, 0, gz * 0.4); bend(B('Head'), 0, 1, 0, gz * 0.5); }
    }
    if (!m.lite && dt >= 0) inertialize(dt, key);

    if (air < 0.85 && m.vault <= 0 && !(m.sit > 0.3) && !(m.posed > 0.5)) legs(dt, speed, phase, stride, m.lite, drop + low * 0.4, low * 0.1, shifting, air, !!m.aloft);
    else { for (let i = 0; i < 2; i++) { const f = feet[i]; f.lock = false; f.down = false; f.ox = f.oz = 0; } if (drop > 0.002) moveHip(0, -drop * 0.5, 0); }

    if (R.mode === 'up') { blendUp(); if (R.t >= TUNE.getUp) R.mode = ''; }
    S.fresh = false; if (dt > 0) S.lastDt = dt;
    return stride;
  }

  // the phone people read: one small box in the left or right hand, whichever the captured clip lifts
  let phone = null;
  function showPhone(on) {
    if (!on) { if (phone) phone.visible = false; return; }
    if (!phone) {
      const h = hands[1]; phone = new THREE.Mesh(getKit().phone[0], getKit().phone[1]); phone.name = 'phone';
      basis(phone.quaternion, h.palm, h.f); phone.position.copy(h.f).multiplyScalar(0.085).addScaledVector(h.palm, 0.03).divideScalar(h.scale); phone.scale.setScalar(1 / h.scale); h.hand.add(phone);
    }
    phone.visible = true;
  }

  /* ----- what the game calls ----- */
  const api = {
    holds: HOLDS,
    hold(kind = 'none') {
      if (!HOLDS.includes(kind)) kind = 'none';
      S.hold = kind;
      const h = hands[1];
      for (const k in h.items) h.items[k].visible = false;
      if (kind === 'none') return;
      let m = h.items[kind];
      if (!m) {
        m = h.items[kind] = weaponMesh(kind);
        const y = h.th, z = h.f;
        // guns point along the fingers; the bat stands up out of the fist along the thumb
        basis(m.quaternion, v5.crossVectors(y, z), y);
        m.position.copy(z).multiplyScalar(0.072).addScaledVector(h.palm, 0.028).addScaledVector(y, kind === 'bat' ? 0 : 0.012).divideScalar(h.scale);
        m.scale.setScalar(1 / h.scale);
        h.hand.add(m);
      }
      m.visible = true;
    },
    give(m) { if (S.given) S.given.removeFromParent(); S.given = m; if (!m) return; const h = hands[1], y = h.th, z = h.f; basis(m.quaternion, v5.crossVectors(y, z), y); m.position.copy(z).multiplyScalar(0.075).addScaledVector(h.palm, 0.03).addScaledVector(y, 0.03).divideScalar(h.scale); m.scale.setScalar(1 / h.scale); h.hand.add(m); },
    punch() {
      if (R.mode || S.hands || S.vault > 0) return { hitAt: Infinity };
      const bat = S.hold === 'bat', def = (S.swift ? SWIFT : PUNCH)[bat ? 'bat' : 'fist'];
      S.guard = TUNE.guard;
      if (S.pT >= 0 && S.pBat === bat) {
        if (S.pT < def.hitAt + 0.08) { S.pQueued = true; return { hitAt: def.hitAt + 0.08 - S.pT + def.hitAt }; }
        S.pI = (S.pI + 1) % 3;
      } else S.pI = S.pSince < TUNE.comboGap && S.pBat === bat ? (S.pI + 1) % 3 : 0;
      S.pT = 0; S.pBat = bat; S.pQueued = false; S.key = K.restart;
      return { hitAt: def.hitAt - (S.swift ? 0.02 : 0) };      // the count starts a frame late
    },
    /** yaw: where the gun points when that is not where the camera looks (null: the camera) */
    aim(on, pitch = 0, yaw) { S.aim = !!on && !R.mode; if (yaw !== undefined) S.ayaw = yaw; S.pitch = clamp(pitch || 0, -0.9, 0.9); },
    recoil() { if (R.mode) return; S.rec.v += KICK[S.hold] || 17; S.guard = Math.max(S.guard, 0.8); },
    flinch(dx = 0, dz = 0) {
      if (R.mode) return;
      const h = object3D.rotation.y, n = Math.hypot(dx, dz) || 1;
      S.flZ.v += (dx * Math.sin(h) + dz * Math.cos(h)) / n * 13; S.flX.v += (dx * Math.cos(h) - dz * Math.sin(h)) / n * 13;
    },
    handsUp(up) { S.hands = !!up && !R.mode; },
    ragdoll(vx = 0, vy = 0, vz = 0) { startRagdoll(vx, vy, vz); },
    die(vx = 0, vy = 0, vz = 0) { if (R.dead) return; if (R.mode !== 'sim') startRagdoll(vx, vy, vz); R.dead = true; },
    revive: stand, rise() { R.dead = false; },      // get up by yourself, from where you lie
    muzzle(out) {
      const m = hands[1].items[S.hold];
      return (m ? m.userData.tip : hands[1].hand).getWorldPosition(out);
    },
  };

  /* tools for a pose laid over the finished frame, in the frame of the (tilted) body: x = left, y = up, z = forward. The flight suit uses these. */
  const invQ = new THREE.Quaternion(), oT = new THREE.Vector3(), oP = new THREE.Vector3(), oF = new THREE.Vector3(), oH = new THREE.Vector3(), oA = new THREE.Vector3(), oB = new THREE.Vector3(), oQ = new THREE.Quaternion();
  const over = {
    begin() { tilt.updateWorldMatrix(true, true); wquat(tilt, yawQ); invQ.copy(yawQ).invert(); fwd.set(0, 0, 1).applyQuaternion(yawQ); left.set(1, 0, 0).applyQuaternion(yawQ); frameQ.copy(yawQ); return yawQ; },
    bend: (n, x, y, z, a) => bend(B(n), x, y, z, a), drop: (x, y, z) => { hT.set(x, y, z).applyQuaternion(yawQ); moveHip(hT.x, hT.y, hT.z); },
    /** where arm i is now, as the same 12 numbers arm() takes: hand from shoulder, elbow direction, fingers, thumb */
    readArm(i, o) { const s = SIDES[i], h = hands[i]; wpos(B(s + '_UpperArm'), a1); wpos(B(s + '_Forearm'), a2); wpos(h.hand, hT); hPole.copy(a2).sub(a1).sub(hF.copy(hT).sub(a1).multiplyScalar(0.5)).applyQuaternion(invQ); hT.sub(a1).applyQuaternion(invQ); wquat(h.hand, hQ); hF.copy(h.f).applyQuaternion(hQ).applyQuaternion(invQ); hTh.copy(h.th).applyQuaternion(hQ).applyQuaternion(invQ); [hT, hPole, hF, hTh].forEach((v, k) => v.toArray(o, k * 3)); return o; },
    arm(i, o) { hPose[i].set(o); solveArm(i); },
    /** the same, but only k of the way from where the arm already is */
    armTo(i, o, k) { if (k < 0.003) return; wpos(B(SIDES[i] + '_UpperArm'), oT); oT.add(hF.set(o[0], o[1], o[2]).applyQuaternion(yawQ)); over.hand(i, oT, k, oP.set(o[3], o[4], o[5]).applyQuaternion(yawQ), oF.set(o[6], o[7], o[8]).applyQuaternion(yawQ), oH.set(o[9], o[10], o[11]).applyQuaternion(yawQ)); },
    /** hand i to a point in the world; pole: which way the elbow goes, f and th: fingers and thumb, all in the world */
    hand(i, at, k, pole, f, th) {
      if (k < 0.003) return; const s = SIDES[i], h = hands[i], u = B(s + '_UpperArm'), e = B(s + '_Forearm');
      wpos(u, a1); wpos(e, a2); wpos(h.hand, hT); hPole.copy(a2).sub(a1).addScaledVector(hF.copy(hT).sub(a1), -0.5).normalize().multiplyScalar(1 - k).addScaledVector(pole, k / (pole.length() || 1));
      wquat(h.hand, oQ); oA.copy(hT).lerp(at, k); twoBone(u, e, h.hand, oA, hPole, 0); handBasis(hQ, f, th).multiply(h.frame); setWorldQ(h.hand, oQ.slerp(hQ, k));
    },
    /** foot i to a point in the world (the ankle), toes turned down by pitch, knee pushed outwards by out */
    foot(i, at, pitch, k, out = 0) {
      if (k < 0.003) return; const f = feet[i]; wpos(f.foot, oA).lerp(at, k); wquat(f.foot, oQ); hQ.copy(f.q).premultiply(tmpQ.setFromAxisAngle(left, pitch));
      hPole.copy(fwd).addScaledVector(left, (i ? -1 : 1) * out); twoBone(f.thigh, f.calf, f.foot, oA, hPole, 0); setWorldQ(f.foot, oQ.slerp(hQ, k));
    },
    /** a point given from the body's own origin, x = left, y = up, z = forward, in the world */
    at(x, y, z, out) { return out.set(x, y, z).applyQuaternion(yawQ).add(tilt.getWorldPosition(oB)); }, joint: (n, out) => wpos(B(n), out), fwd, left,
    /** foot i at (x, y, z) from its hip, toes turned down by pitch; k = how much of it to use */
    leg(i, x, y, z, pitch, k) { const f = feet[i]; wpos(f.foot, iT); wpos(f.thigh, a1); hT.set(x, y, z).applyQuaternion(yawQ).add(a1).lerp(iT, 1 - k); wquat(f.foot, hQ); hQ.premultiply(tmpQ.setFromAxisAngle(left, pitch * k)); hPole.copy(fwd); twoBone(f.thigh, f.calf, f.foot, hT.clone(), null, 0.12 + 0.3 * k); setWorldQ(f.foot, hQ); },
  };
  return { object3D: tilt, bones, mixer, act, animate, actions: api, S, R, stand, feet, look, detail: detailed, over, resize };
}

let viewer = null;                    // whoever people look at: the player
const WALKERS = [];

/* ---------- player ---------- */
export function createPlayer(people) {
  const object3D = new THREE.Group(); object3D.name = 'player';
  const body = createBody(people.models.player, object3D);
  const S = body.S, R = body.R; S.swift = true;
  contactShade(object3D, body, () => A.floor); viewer = object3D;

  const state = { x: 0, y: 0, z: 0, h: 0, vy: 0, grounded: true, speed: 0, landed: false, step: 0, stamina: 1, down: false };
  const A = { phase: 0, vx: 0, vz: 0, air: 0, airV: 0, crouchV: 0, airSide: 1, dip: 0, dipV: 0, dipK: 170, lean: 0, roll: 0, prevSpeed: 0, jumpHeld: false, gy: 0, stride: 1.5,
    wind: -1, crouch: 0, winded: false, prone: 0, low: 0, posed: 0, hang: 0, free: 0, fp: 0, fr: 0, limp: 0, back: 1, face: 0, faceT: 0, vaultT: -1, vaultDur: 0, vaultH: 0, x0: 0, z0: 0, y0: 0, x1: 0, z1: 0, world: null };
  const motion = { speed: 0, phase: 0, air: 0, airSide: 1, fall: 0, dip: 0, crouch: 0, vault: 0, top: 0, lite: false, mood: '', gaze: 0, puff: 0 };
  let idle = 0;
  /* a pale streak behind a fast fist or bat: one small strip, drawn only for the few frames it lasts */
  const streak = { n: 9, t: 9, at: null, mesh: null, pos: new Float32Array(54), col: new Float32Array(54), a: new THREE.Vector3(), b: new THREE.Vector3() };
  function smear(at) {
    if (!streak.mesh) { const g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < streak.n - 1; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(streak.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(streak.col, 3)); streak.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); streak.mesh.frustumCulled = false; streak.mesh.name = 'streak'; }
    streak.at = at; streak.t = 0; streak.first = true;
  }
  function drawSmear(dt) {
    const k = streak; if (!k.at) return; k.t += dt; if (k.t > 0.24 || R.mode || !object3D.parent) { k.at = null; k.mesh.visible = false; return; }
    if (k.mesh.parent !== object3D.parent) object3D.parent.add(k.mesh); k.mesh.visible = object3D.visible; k.at(k.a, k.b); const p = k.pos, f = k.t < SWIFT.draw;
    if (k.first || f) { k.first = false; for (let i = 0; i < k.n; i++) { k.a.toArray(p, i * 6); k.b.toArray(p, i * 6 + 3); } } else { p.copyWithin(6, 0, (k.n - 1) * 6); k.a.toArray(p, 0); k.b.toArray(p, 3); }
    const on = (1 - smooth(0.11, 0.24, k.t)) * 0.17; for (let i = 0; i < k.n; i++) { const c = on * (1 - i / (k.n - 1)) ** 1.5; for (let j = 0; j < 6; j++) k.col[i * 6 + j] = c * (j < 3 ? 1 : 0.5); }
    k.mesh.geometry.attributes.position.needsUpdate = k.mesh.geometry.attributes.color.needsUpdate = true;
  }
  const fistAt = [0, 1].map((i) => { const h = body.bones['Bip01_' + 'LR'[i] + '_Hand'], e = body.bones['Bip01_' + 'LR'[i] + '_Forearm']; return (a, b) => { h.getWorldPosition(a); e.getWorldPosition(b).lerp(a, 0.72); b.y -= 0.04; a.y += 0.05; }; }), batAt = (a, b) => { body.actions.muzzle(a); body.bones.Bip01_R_Hand.getWorldPosition(b).lerp(a, 0.45); };
  const ground = (world, x, z) => (world ? world.heightAt(x, z) : 0);

  // running into something low: find the far side and check there is room to come down
  function tryVault(world) {
    if (!world.lowAt) return false;
    const fx = Math.sin(state.h), fz = Math.cos(state.h);
    const h = world.lowAt(state.x + fx * 0.75, state.z + fz * 0.75);
    if (!(h > TUNE.vaultMin && h < TUNE.vaultMax)) return false;
    let d = 0.95;
    while (d <= 2.6 && world.lowAt(state.x + fx * d, state.z + fz * d) > TUNE.vaultMin) d += 0.2;
    if (d > 2.6) return false;
    d += 0.45;
    const x = state.x + fx * d, z = state.z + fz * d, c = world.resolveCircle(x, z, RADIUS);
    if (world.isWater(x, z) || (c && c.hit && Math.hypot(c.x - x, c.z - z) > 0.12) || Math.abs(world.heightAt(x, z) - state.y) > 0.5) return false;
    A.vaultT = 0; A.vaultH = h; A.x0 = state.x; A.z0 = state.z; A.y0 = state.y; A.x1 = x; A.z1 = z;
    A.vaultDur = d / Math.max(state.speed, 3.5);
    return true;
  }

  function walkable(world, x, z, wetNow, oy) {
    const hy = world.heightAt(x, z);
    if (world.isWater(x, z)) return true;                      // wade in, then swim
    return hy <= state.y + (state.swim ? 1.9 : 0.45);        // hauling out onto a quay or a jetty
  }

  function step(dt, ctl, yaw, world) {
    let mx = clamp(ctl.moveX || 0, -1, 1), mz = clamp(ctl.moveZ || 0, -1, 1);
    const mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; }
    state.run = false;
    const amt = Math.min(1, mag) < 0.08 ? 0 : Math.min(1, mag), sy = Math.sin(yaw), cy = Math.cos(yaw);
    if (A.snap) { state.y = ground(world, state.x, state.z); A.snap = false; }

    A.low += ((ctl.crouch || 0) - A.low) * (1 - Math.exp(-11 * dt)); if (A.low < 0.002) A.low = 0;
    if (api.mover && A.vaultT < 0 && api.mover(dt, ctl, yaw, world, A)) {      // sliding, in cover, on a ladder, under water, hanging from a parachute, sitting: moves.js places the body
      A.air += (A.hang - A.air) * (1 - Math.exp(-14 * dt)); A.wind = -1; A.crouch *= Math.exp(-28 * dt); const e = Math.exp(-8 * dt); A.lean *= e; A.roll *= e; A.prevSpeed = state.speed; A.jumpHeld = !!ctl.jump;
      const tw = S.aim ? clamp(Math.atan2(Math.sin(yaw - state.h), Math.cos(yaw - state.h)), -1.9, 1.9) : 0; S.twist += (tw - S.twist) * (1 - Math.exp(-14 * dt)); return;
    }
    if (A.vaultT >= 0) {
      A.vaultT += dt; const u = Math.min(1, A.vaultT / A.vaultDur);
      const x = lerp(A.x0, A.x1, u), z = lerp(A.z0, A.z1, u), gy = ground(world, x, z);
      A.phase = frac(A.phase + Math.hypot(x - state.x, z - state.z) / A.stride);
      state.x = x; state.z = z; state.y = gy + Math.max(0.15, A.vaultH - 0.28) * Math.pow(Math.sin(Math.PI * u), 0.6);      // the tucked legs make up the rest
      A.gy = gy; A.air += (0.75 - A.air) * (1 - Math.exp(-14 * dt)); state.grounded = false; state.vy = 0; A.jumpHeld = !!ctl.jump;
      if (u >= 1) { A.vaultT = -1; state.grounded = true; state.y = gy; state.landed = true; A.dipV = -0.9; A.dipK = 190; }
      return;
    }

    const look = S.ayaw ?? yaw, sprint = !!ctl.sprint && amt > 0 && !A.winded, jog = sprint && S.aim; state.run = sprint;      // aiming or firing on the run slows you to a jog for as long as it lasts
    if (sprint) { state.stamina = 1; A.winded = false; }      // sprint never runs out
    else if (!sprint) { state.stamina = Math.min(1, state.stamina + dt / TUNE.refill); if (state.stamina > TUNE.winded) A.winded = false; }
    const max = state.swim ? (sprint ? 3 : 1.7) : A.limp > 0 ? 1.2 : ctl.crouch > 0.5 ? 1.25 : ctl.slow ? 0.95 : jog ? (Math.cos(Math.atan2(sy * mz - cy * mx, cy * mz + sy * mx) - look) < -0.25 ? WALK : READY) : sprint ? SPRINT * (state.boost > 0 ? 1.18 : 1) : WALK;
    const tx = amt ? (sy * mz - cy * mx) * max : 0, tz = amt ? (cy * mz + sy * mx) * max : 0;

    const rate = state.grounded ? (amt ? 5.5 : 9) : 1.2, k = 1 - Math.exp(-rate * dt);
    let dvx = (tx - A.vx) * k, dvz = (tz - A.vz) * k;
    const lim = (state.grounded ? 16 : 5) * dt, dl = Math.hypot(dvx, dvz);
    if (dl > lim) { dvx *= lim / dl; dvz *= lim / dl; }
    A.vx += dvx; A.vz += dvz;
    if (!amt && state.grounded && Math.hypot(A.vx, A.vz) < 0.04) A.vx = A.vz = 0;

    /* horizontal move with water, step and collider checks */
    const ox = state.x, oz = state.z, oy = ground(world, ox, oz);
    let nx = ox + A.vx * dt, nz = oz + A.vz * dt;
    if (world) {
      const wetNow = world.isWater(ox, oz);
      if (!walkable(world, nx, nz, wetNow, oy)) { if (walkable(world, nx, oz, wetNow, oy)) nz = oz; else if (walkable(world, ox, nz, wetNow, oy)) nx = ox; else { nx = ox; nz = oz; } }
      const c = world.resolveCircle(nx, nz, RADIUS);
      if (c && c.hit) { nx = c.x; nz = c.z; }
      const rx = (nx - ox) / dt, rz = (nz - oz) / dt, want = Math.hypot(A.vx, A.vz), got = Math.hypot(rx, rz);
      if (got < want - 1e-4) { A.vx = rx; A.vz = rz; }
    }
    state.x = nx; state.z = nz;
    const travelled = Math.hypot(nx - ox, nz - oz);
    state.speed = Math.min(Math.hypot(A.vx, A.vz), travelled / dt + 1e-6);

    /* vertical: you rise on the press; the legs fold and push while you are already on the way up */
    const bed = ground(world, nx, nz), wet = !!(world && world.isWater(nx, nz)), sea = wet ? (world.waveAt ? world.waveAt(nx, nz) : -0.6) : 0, was = state.swim; state.swim = wet && sea - bed > 1.2 && state.y < sea + 0.2;
    A.prone += ((state.swim ? smooth(0.3, 1.2, state.speed) : 0) - A.prone) * (1 - Math.exp(-4 * dt));
    const gy = wet ? Math.max(bed, sea - lerp(1.42, 0.1, A.prone)) : bed; if (state.swim && !was) state.splash = Math.max(1, -state.vy);
    if (state.grounded && !state.swim && ctl.jump && !A.jumpHeld && A.wind < 0) { A.wind = 0; state.vy = JUMP_V * (state.boost > 0 ? 1.12 : 1); state.grounded = false; A.airSide = frac(A.phase) < 0.5 ? -1 : 1; }
    A.jumpHeld = !!ctl.jump;
    if (A.wind >= 0) { A.wind += dt; ease(A, 'crouch', 'crouchV', 1.3, 75, dt); if (A.wind >= TUNE.windUp) A.wind = -1; } else ease(A, 'crouch', 'crouchV', 0, 17, dt);
    if (state.grounded) {
      if (gy < state.y - 0.35) { state.grounded = false; state.vy = 0; } else { state.y += (gy - state.y) * (1 - Math.exp(-25 * dt)); state.vy = 0; }
    }
    if (!state.grounded) {
      // a little less pull near the top gives the jump its hang
      const pull = GRAVITY * (Math.abs(state.vy) < TUNE.hangV ? TUNE.hang : 1);
      state.y += state.vy * dt - 0.5 * pull * dt * dt; state.vy -= pull * dt;
      if (state.y <= gy && state.vy <= 0) {
        const hard = smooth(4, 10, -state.vy);
        A.dipV = clamp(state.vy * (0.36 + 0.16 * hard), -4.2, 0); A.dipK = lerp(190, 80, hard);      // harder falls go deeper and recover slower
        state.landed = true; state.y = gy; state.vy = 0; state.grounded = true;
      }
    }

    /* facing: while aiming the chest follows the camera and the legs follow the movement */
    let turn = 0, want = null;
    A.back = 1;
    if (amt || state.speed > 0.3) want = amt ? Math.atan2(tx, tz) : Math.atan2(A.vx, A.vz);
    if (S.aim) {
      if (want === null) want = look;
      else if (Math.cos(want - look) < -0.25) { want += Math.PI; A.back = -1; }
    }
    let quick = state.grounded ? 11 : 4; if (S.aim && !amt) quick = 17; if (A.faceT > 0) { A.faceT -= dt; want = A.face; quick = 20; A.back = 1; }
    if (want !== null) {
      const d = Math.atan2(Math.sin(want - state.h), Math.cos(want - state.h));
      turn = d * (1 - Math.exp(-quick * dt)); state.h = Math.atan2(Math.sin(state.h + turn), Math.cos(state.h + turn));
    }
    const twist = S.aim || S.guard > 0 && S.hold !== 'none' && S.hold !== 'bat' ? clamp(Math.atan2(Math.sin(look - state.h), Math.cos(look - state.h)), -1.9, 1.9) : 0;
    S.twist += (twist - S.twist) * (1 - Math.exp(-14 * dt));

    /* gait */
    if (state.grounded) {
      const before = Math.floor(A.phase * 2), next = A.phase + A.back * travelled / A.stride;
      if (state.speed > 0.2 && Math.floor(next * 2) !== before) state.step++;
      A.phase = frac(next);
    }
    A.gy = gy;
    ease(A, 'air', 'airV', state.grounded ? 0 : state.vy < -0.5 ? lerp(0.12, 1, smooth(0.04, 0.34, (state.y - gy) / -state.vy)) : 1, state.grounded ? 24 : 17, dt);      // the legs come down to meet the ground a third of a second before it is there
    const acc = (state.speed - A.prevSpeed) / dt; A.prevSpeed = state.speed;
    A.lean += (clamp(acc * 0.018, -0.14, 0.14) - A.lean) * (1 - Math.exp(-8 * dt));
    A.roll += (clamp(-(turn / dt) * state.speed * 0.012, -0.16, 0.16) - A.roll) * (1 - Math.exp(-7 * dt));

    if (state.grounded && world && amt && state.speed > TUNE.vaultFrom && tryVault(world)) A.wind = -1;
  }

  // one number eased towards another without a start or a stop that shows
  function ease(o, x, v, to, rate, dt) { const y = o[x] - to, j = (o[v] + rate * y) * dt, e = Math.exp(-rate * dt); o[x] = to + (y + j) * e; o[v] = (o[v] - rate * j) * e; if (Math.abs(o[x]) < 1e-4 && !to && Math.abs(o[v]) < 1e-3) o[x] = o[v] = 0; }
  function dipSpring(dt) {
    A.dipV += (-A.dip * A.dipK - A.dipV * Math.sqrt(A.dipK) * 1.45) * dt; A.dip = clamp(A.dip + A.dipV * dt, -0.27, 0.03);
  }

  function pose(dt, world) {
    motion.speed = state.speed; motion.phase = A.phase; motion.air = A.air; motion.aloft = !state.grounded; motion.airSide = A.airSide;
    motion.fall = smooth(1.0, -4.5, state.vy); motion.dip = A.dip; motion.crouch = A.crouch;
    motion.vault = A.vaultT >= 0 ? Math.sin(Math.PI * Math.min(1, A.vaultT / A.vaultDur)) : 0;
    motion.low = A.low; motion.posed = A.posed; motion.top = A.y0 + A.vaultH; S.vault = motion.vault; motion.lite = !!A.floating;
    if (R.mode !== 'sim') {
      // the captured run already leans; add only the acceleration and banking
      body.object3D.rotation.set(A.lean * 0.6 + A.prone * 1.38, 0, A.roll * 0.8 + A.prone * Math.sin(A.phase * 6.283) * 0.18); body.object3D.position.z = -0.9 * A.prone; body.object3D.position.x = 0; if (motion.free && !A.free) body.object3D.position.y = 0; motion.free = A.free;
      if (A.free) { body.object3D.rotation.set(A.fp, 0, A.fr); body.object3D.position.set(Math.sin(A.fr), 1 - Math.cos(A.fp) * Math.cos(A.fr), -Math.sin(A.fp) * Math.cos(A.fr)); }
      object3D.position.set(state.x, state.y, state.z); object3D.rotation.y = state.h;
    }
    // standing about: breathe (harder after a sprint), glance around, now and then have a proper look
    idle = state.speed > 0.1 || !state.grounded || R.mode || S.aim || S.guard > 0 || S.hold !== 'none' ? 0 : idle + dt;
    const n = idle % 17; motion.mood = idle > 9 && n > 9 && n < 13.4 ? 'look' : ''; motion.puff += ((1 - state.stamina) - motion.puff) * Math.min(1, dt * 2);
    const glance = idle > 2 && !motion.mood ? Math.sin(idle * 0.9) * Math.sin(idle * 0.37) : 0; motion.gaze += ((Math.abs(glance) > 0.4 ? glance * 0.5 : 0) - motion.gaze) * (1 - Math.exp(-3 * dt));
    A.stride = body.animate(dt, motion, world) || A.stride;
    let lift = state.y - A.gy;
    if (R.mode) {
      state.x = object3D.position.x; state.z = object3D.position.z; state.y = object3D.position.y; state.h = object3D.rotation.y; lift = 0;
    }
    A.floor = object3D.position.y - lift; shadeScene(object3D);
  }
  const halt = () => { A.airV = A.crouchV = 0; A.vx = A.vz = state.speed = state.vy = 0; A.air = A.dip = A.dipV = A.lean = A.roll = A.crouch = A.prevSpeed = 0; A.wind = A.vaultT = -1; A.low = A.posed = A.hang = A.free = A.faceT = 0; state.grounded = true; };

  const act = body.actions;
  // new clothes: a colour for the shirt, or null for the ones you came in
  const dye = body.look.uniforms, model = people.models.player, bareHeads = new Map(); let gear = null, dressed = null, coat = null;
  function paint() { const t = coat || dressed?.top; dye.pDye.value.x = t ? 1 : 0; if (t) dye.pTop.value.set(t); dye.pDye.value.y = dressed?.legs ? 1 : 0; if (dressed?.legs) dye.pLegs.value.set(dressed.legs); }
  let seat = null;
  const stand = () => { const s = seat; if (!s) return; seat = null; motion.sit = 0; A.low = 0; state.x = s.bx; state.z = s.bz; state.y = s.by; state.speed = 0; A.gy = s.by; s.done?.(); };
  // held in one place: on a chair, on a running machine, on a training mat. Any move gets you up.
  function held(dt, c) {
    const s = seat; s.t += dt; if (s.secs && s.t >= s.secs) { s.finish?.(); return stand(); } if (s.t > .4 && (c && (Math.hypot(c.moveX || 0, c.moveZ || 0) > .3 || c.jump))) return stand();
    A.vx = A.vz = 0; state.x = s.x; state.z = s.z; state.h = s.h; state.y = s.y; state.grounded = true; state.vy = 0; state.speed = s.run || 0; motion.sit = s.sit; A.low = s.squat ? .45 - .45 * Math.cos(s.t * 3.4) : 0; A.crouch = 0;
    if (s.run) A.phase = (A.phase + dt * s.run / 2.4) % 1;
  }
  const api = {
    /** stay at x, z (facing h, body at height y): sit: 1 on a seat, run: m/s on the spot, squat, secs then finish(); done() when you get up */
    stay(o) { stand(); seat = { ...o, t: 0, bx: state.x, bz: state.z, by: state.y }; held(0); pose(.001, null); },
    get seated() { return !!seat; }, stand,
    hair(c) { dye.pHair.value.setRGB(c[0], c[1], c[2]); },
    wear(hex) { coat = hex || null; paint(); },
    /** a whole outfit (see WARDROBE), or null for the clothes you came in. Cut once on a spare body standing straight, then worn. */
    outfit(x) {
      dressed = x; if (gear) { gear.removeFromParent(); gear = null; } for (const [m, g] of bareHeads) m.geometry = g; paint(); if (!x?.key) return;
      const name = 'look-' + x.key, fresh = !model.gear?.[name];
      if (fresh) { const root = cloneSkinned(model.scene), hang = new THREE.Group(), bones = {}; hang.add(root); hang.updateMatrixWorld(true); root.traverse((o) => { if (o.isBone || o.name.startsWith('Bip01')) bones[o.name] = o; }); dress({ object3D: hang, bones }, model, name, x); }
      body.object3D.traverse((o) => { if (o.isSkinnedMesh && !o.material.userData.cloth && !bareHeads.has(o)) bareHeads.set(o, o.geometry); });
      gear = dress({ object3D: body.object3D, bones: body.bones }, model, name, x);
    },
    /** while the flight suit is on, its armour replaces the clothes */
    bare(on) { if (gear) gear.visible = !on; }, get gear() { return gear; },
    /** poser(dt, tools): called after every frame's pose to lay another one over it; grip: how far each hand is closed, or null */
    poser: null, grip(g) { S.grip = g; },
    object3D, state, joints: body.bones, get eyeHeight() { return 1.66 - 0.56 * A.low; }, get low() { return A.low; }, get armed() { return S.hold; },
    /** turn to face h within a few frames (a blow, a shot), never in one */
    face(h, t = 0.25) { A.face = h; A.faceT = t; },
    /** mover(dt, controls, yaw, world, A) moves the body instead of walking when it returns true; layers: poses laid over the finished frame, in order */
    mover: null, layers: [], motion: A,
    get phase() { return A.phase; },
    get feet() { return body.feet; },
    get dead() { return R.dead; },
    update(dt, controls, cameraYaw = 0, world = null) {
      dt = Math.min(dt, 0.1); state.landed = false; A.world = world; if (world) terrain = world; if (state.boost > 0) state.boost = Math.max(0, state.boost - dt);
      if (seat && !R.mode && dt > 0) held(dt, controls);
      else if (dt > 0 && !R.mode) {
        const n = Math.ceil(dt / (1 / 60) - 1e-6), ctl = controls || {};
        for (let i = 0; i < n; i++) { step(dt / n, ctl, cameraYaw, world); dipSpring(dt / n); }
      } else if (dt > 0) state.stamina = Math.min(1, state.stamina + dt / TUNE.refill);
      A.floating = false; pose(dt, world); if (!R.mode && dt > 0) for (let i = 0; i < api.layers.length; i++) api.layers[i](dt, body.over); if (api.poser && !R.mode && dt > 0) api.poser(dt, body.over); drawSmear(dt);
      state.down = !!R.mode;
    },
    setPose(x, z, h, y) {
      stand(); body.stand(); halt();
      Object.assign(state, { x, z, h, y: y ?? 0, landed: false, down: false });
      Object.assign(A, { gy: y ?? 0, snap: y === undefined });
      S.twist = 0; S.fresh = true; S.reach = 0;
      pose(0, null);
    },
    setVisible(on) { object3D.visible = !!on; },
    /** carried by something else: stand straight, turned about the hips by pitch and roll */
    float(dt, pitch, roll) {
      A.airV = A.crouchV = 0; A.vx = A.vz = A.air = A.dip = A.dipV = A.lean = A.roll = A.crouch = A.prone = 0; A.wind = A.vaultT = -1; A.gy = state.y - 30; state.landed = false; const h = state.vy; state.vy = 0; state.grounded = true; A.floating = true; pose(dt, null); state.grounded = false; state.vy = h;
      body.object3D.rotation.set(pitch, 0, roll); body.object3D.position.set(0, 1 - Math.cos(pitch) * Math.cos(roll), -Math.sin(pitch) * Math.cos(roll)); if (api.poser && !R.mode && dt > 0) api.poser(dt, body.over); drawSmear(dt);
    },
    holds: HOLDS, hold: act.hold, aim: act.aim, recoil: act.recoil, flinch: act.flinch, muzzle: act.muzzle, hands: act.handsUp,
    punch() { if (A.vaultT >= 0) return { hitAt: Infinity }; const r = act.punch(); if (S.pT === 0) smear(S.pBat ? batAt : fistAt[S.pI === 1 ? 1 : 0]); return r; },
    /** a streak behind a fast hand (0 left, 1 right), for powers that punch */
    smear(i) { smear(fistAt[i]); },
    ragdoll(vx, vy, vz) { halt(); act.ragdoll(vx, vy, vz); state.down = true; },
    die(vx, vy, vz) { halt(); act.die(vx, vy, vz); state.down = true; },
    revive() { body.stand(); halt(); state.down = false; state.stamina = 1; A.winded = false; pose(0, null); },
  };
  pose(0, null);
  return api;
}

// what hangs in the wardrobe at the Net Loft
export const WARDROBE = {
  dock: { key: 'dock', label: 'Dock hand', top: '#c9c0aa', jacket: '#8a4f2a', trousers: '#2b3340', boots: '#4a3524', knit: '#26343d' },
  night: { key: 'night', label: 'Night run', top: '#4a4d52', jacket: '#1d1f23', trousers: '#1b1c20', boots: '#17150f', glasses: true },
  suit: { key: 'suit', label: 'Good suit', top: '#efece4', jacket: '#2c3444', lapels: true, long: true, trousers: '#2c3444', tie: '#8c2f22' },
  beach: { key: 'beach', label: 'Beach day', top: '#e6cf9c', legs: '#2f7a78', cap: '#e9e1cd', glasses: true },
  storm: { key: 'storm', label: 'Storm shell', top: '#3b4a52', jacket: '#d09a1c', closed: true, long: true, stripe: '#d9d6c8', trousers: '#27323a', boots: '#2f4a3d' },
  // sold in the clothes shops
  smart: { key: 'smart', shop: 90, label: 'Smart casual', top: '#dfe3e6', jacket: '#5d6a78', trousers: '#b3a58a', boots: '#4a3524' },
  rain: { key: 'rain', shop: 70, label: 'Rain coat', top: '#3a4348', jacket: '#d4b21f', closed: true, long: true, trousers: '#2b3340', boots: '#17150f' },
  sport: { key: 'sport', shop: 55, label: 'Running kit', top: '#c8433a', legs: '#22252b', cap: '#e9e4d6' },
  linen: { key: 'linen', shop: 65, label: 'Linen set', top: '#efe6d2', legs: '#c2ad8c', glasses: true },
  dress: { key: 'dress', shop: 180, label: 'Evening suit', top: '#f2f0ea', jacket: '#17181d', lapels: true, long: true, trousers: '#17181d', tie: '#1c1d22' },
  field: { key: 'field', label: 'Field kit', top: '#4d5142', vest: '#54533d', trousers: '#5a563f', boots: '#3d3022', gloves: '#25241d', cap: '#4a4a36' },
};

/* ---------- pedestrians ---------- */
// Who walks the streets: a body, what they changed into, what they carry, and how big they are.  Everyone in the first eleven is somebody else.
const CAST = [
  { body: 'ped3', size: [1.0, 1.05] },
  { body: 'ped4', bag: '#7a4a2c', size: [0.99, 1.0] },
  { body: 'ped7', top: '#b8624a', glasses: true, size: [1.02, 1.0] },
  { body: 'ped0', size: [1.0, 0.98] },
  { body: 'ped9', size: [0.97, 1.02] },
  { body: 'ped6', bag: '#3c3a40', size: [1.0, 1.0] },
  { body: 'ped1', pack: '#5d6148', size: [1.03, 1.0] },
  { body: 'ped8', glasses: true, size: [1.0, 1.02] },
  { body: 'ped10', top: '#c9bfa6', cap: '#38536b', size: [1.0, 1.0] },
  { body: 'ped2', size: [1.02, 1.03] },
  { body: 'ped5', size: [0.98, 1.06] },
  { body: 'ped7', legs: '#a8977a', pack: '#7b3b30', size: [0.97, 0.98], hair: [0.36, 0.27, 0.2] },
  { body: 'ped4', top: '#d9c8a4', glasses: true, size: [0.96, 1.03], hair: [0.75, 0.75, 0.8] },
  { body: 'ped10', top: '#6f8f96', legs: '#5a5347', size: [1.04, 1.05], hair: [0.45, 0.42, 0.42] },
  { body: 'ped0', top: '#c98a5e', legs: '#57606e', bag: '#c7b391', size: [1.03, 1.0], hair: [0.42, 0.3, 0.22] },
  { body: 'ped5', top: '#93a9b8', legs: '#4b4a4c', glasses: true, size: [1.03, 0.99] },
  { body: 'ped8', top: '#e0d8c6', bag: '#8a5a3a', size: [0.97, 0.99], hair: [0.7, 0.5, 0.36] },
  { body: 'ped1', top: '#7c7a5e', cap: '#c8b894', size: [0.98, 1.04] },
];
export function createPedestrian(people, index = 0, { outfit, who: own = null } = {}) {
  const i = Math.abs(Math.trunc(index)), uniform = OUTFITS[outfit];
  const object3D = new THREE.Group(); object3D.name = 'pedestrian-' + i;
  const who = own || (outfit ? { body: (uniform?.bodies || PEDS)[i % (uniform?.bodies || PEDS).length], ...uniform } : CAST[i % CAST.length]);
  const body = createBody(people.models[who.body], object3D, outfit, who);
  contactShade(object3D, body, () => me.under ?? object3D.position.y);
  const R = body.R;
  // de-synchronise the crowd
  const me = { object3D, still: 0, seed: 0, mate: null, body }; WALKERS.push(me);
  const seed = frac(i * 0.618034 + 0.13);
  let phase = seed, speed = 0, stride = 1.5;
  body.act.idle.time = seed * body.act.idle.getClip().duration;
  const motion = { speed: 0, phase, air: 0, airSide: 1, fall: 0, dip: 0, crouch: 0, vault: 0, top: 0, lite: false, mood: '', gaze: 0 };
  stride = body.animate(0, motion, null); me.seed = seed;

  // standing people do something: read a message, look about, or talk to whoever stopped beside them
  let next = 0, turn = 0, gaze = 0;
  function live(dt, target, lite) {
    if (target || me.busy || body.S.hold !== 'none') { me.still = 0; motion.mood = ''; me.mate = null; next = 0; }
    else if ((me.still += dt) > next) {
      next = me.still + 1; me.mate = null;
      let best = 2.6 * 2.6; if (me.still > 0.8) for (const o of WALKERS) {
        if (o === me || !o.object3D.visible || o.still < 0.8 || o.object3D.parent !== object3D.parent) continue;
        const d = (o.object3D.position.x - object3D.position.x) ** 2 + (o.object3D.position.z - object3D.position.z) ** 2; if (d < best) { best = d; me.mate = o; }
      }
      const t = performance.now() / 1000;
      if (me.habit && me.habit !== 'talk') { motion.mood = me.still < 0.6 ? '' : me.habit; me.mate = null; if (me.still > 1) next = me.still + 9; }
      else if (me.mate) { motion.mood = (Math.floor(t / 5) + (me.seed > me.mate.seed ? 1 : 0)) % 2 ? 'talk' : 'listen'; }
      else { const k = frac(seed * 7.3 + turn * 0.41); motion.mood = me.still < 1 ? '' : k < 0.5 ? (me.laden ? 'look' : 'phone') : k < 0.75 ? 'look' : ''; if (me.still > 1) next = me.still + 6 + 5 * seed; turn++; }
    }
    if (lite) { motion.gaze = 0; return; }
    // eyes: on a companion, on you when you come close, otherwise a glance now and then
    let want = 0; const pal = me.pal && Math.sin(performance.now() / 1900 + seed * 20) > (speed > 0.3 ? 0.35 : -0.6) ? me.pal : null, at = pal || (me.mate ? me.mate.object3D : viewer && viewer.visible ? viewer : null);
    if (at) {
      const dx = at.position.x - object3D.position.x, dz = at.position.z - object3D.position.z, a = Math.atan2(dx, dz) - object3D.rotation.y, off = Math.atan2(Math.sin(a), Math.cos(a));
      if (me.mate || pal) want = clamp(off, -1.15, 1.15); else if (dx * dx + dz * dz < 16 && Math.abs(off) < 1.3 && motion.mood !== 'phone') want = off * 0.75;
    }
    if (!want && motion.mood !== 'phone') { gaze += dt * (0.16 + 0.1 * seed); const g = Math.sin(gaze * 6.28 + seed * 40) * Math.sin(gaze * 2.7 + seed * 9); want = Math.abs(g) > 0.45 ? g * 0.6 : 0; }
    motion.gaze += (want - motion.gaze) * (1 - Math.exp(-4 * dt));
  }

  const act = body.actions, model = people.models[who.body], worn = {}, plainHeads = new Map(); let spare = null, base = null;
  // a second body standing straight, to cut clothes on; kept only as long as it is needed
  function straight() { if (spare) return spare; const root = cloneSkinned(model.scene), hang = new THREE.Group(), bones = {}, heads = []; let cloth = null; hang.add(root); hang.updateMatrixWorld(true); root.traverse((o) => { if (o.isBone || o.name.startsWith('Bip01')) bones[o.name] = o; if (o.isSkinnedMesh) { if (o.material.userData.cloth) cloth = o; else heads.push(o); } }); setTimeout(() => { spare = null; }, 0); return (spare = { bones, cloth, heads }); }
  /** a layer of gear over (or instead of) the clothes: cut(builder, cloth, bones, heads) makes it once. null takes it off and frees it. Returns bytes. */
  function kit(layer, name, cut) {
    const old = worn[layer]; if (old?.name === name) return old.bytes; if (old) { old.mesh.removeFromParent(); old.mesh.geometry.dispose(); delete worn[layer]; if (layer === 'outfit') for (const [m, g] of plainHeads) m.geometry = g; }
    let cloth = null; object3D.traverse((o) => { if (o.isSkinnedMesh && o.name !== 'gear' && o.material.userData.cloth) cloth = o; if (o.name === 'gear' && !base && !o.userData.kit) base = o; });
    if (!cut) { if (layer === 'outfit' && base) base.visible = true; return 0; }
    const s = straight(), b = builder(), made = cut(b, s.cloth, s.bones, s.heads), geo = packGear(b.finish()), mesh = new THREE.SkinnedMesh(geo, gearMaterial()); let bytes = weigh(geo); mesh.name = 'gear'; mesh.userData.kit = true;
    const mine = []; object3D.traverse((o) => { if (o.isSkinnedMesh && o !== cloth && o.name !== 'gear') mine.push(o); }); if (layer === 'outfit') mine.forEach((m, i) => { if (!plainHeads.has(m)) plainHeads.set(m, m.geometry); m.geometry = s.heads[i].geometry; });      // hair as it grows, not as the street cap pressed it
    if (made?.fit) { const hats = (model.hats ||= s.heads.map((m) => flattenHair(m, s.bones, made.fit))); bytes += hats.reduce((t, g) => t + g.attributes.position.array.byteLength, 0); mine.forEach((m, i) => { if (hats[i]) m.geometry = hats[i]; }); }
    mesh.position.copy(cloth.position); mesh.quaternion.copy(cloth.quaternion); mesh.scale.copy(cloth.scale); cloth.parent.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(cloth.skeleton, cloth.bindMatrix); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = cloth.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.1;
    if (layer === 'outfit' && base) base.visible = false; worn[layer] = { name, mesh, bytes, hat: !!made?.fit }; return bytes;
  }
  return {
    object3D, joints: body.bones, kit, worn, model, look: body.look, resize: body.resize, who,
    /** talk, phone, look or stand: what this one does while standing. null: as it comes */ set habit(h) { if (me.habit !== h) { me.habit = h; next = 0; } }, get habit() { return me.habit || null; }, /** something in the left hand: no phone */ set laden(b) { me.laden = b; }, /** a back bent by the years */ set stoop(a) { me.stoop = a; }, /** who walks beside this one: they look at each other now and then */ set pal(o) { me.pal = o; },
    /** where a bone is on a body standing straight at the origin: its inverse matrix, its place, and how far back the back goes */
    straight(n) { const s = straight(), o = s.bones['Bip01_' + n], p = wpos(o, new THREE.Vector3()); let back = 1e9; const v = new THREE.Vector3(), P = s.cloth.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) { s.cloth.getVertexPosition(i, v).applyMatrix4(s.cloth.matrixWorld); if (Math.abs(v.x) < 0.1 && Math.abs(v.y - p.y) < 0.12) back = Math.min(back, v.z); } return { p, back, inv: new THREE.Matrix4().copy(o.matrixWorld).invert() }; },
    get down() { return !!R.mode; },
    get dead() { return R.dead; },
    get feet() { return body.feet; },
    // while knocked over the body owns its own position: read object3D.position to follow it
    setPose(x, z, h) { if (R.mode) return; object3D.position.x = x; object3D.position.z = z; object3D.rotation.y = h; },
    // world (optional) keeps a knocked-over body out of walls
    update(dt, target = 0, lite = false, world = null) {
      dt = Math.min(Math.max(dt, 0), 0.1);
      speed += (Math.abs(target) - speed) * (1 - Math.exp(-6 * dt));
      if (speed < 0.03 && !target) speed = 0;
      if (R.mode) speed = 0;
      phase = frac(phase + speed * dt / stride);
      motion.speed = speed; motion.phase = phase; motion.lite = lite;
      if (!outfit && !R.mode) live(dt, target, lite);
      body.detail(!lite); shadeScene(object3D);
      stride = body.animate(dt, motion, world) || stride; if (!lite && me.stoop && !R.mode && dt > 0) { body.over.bend('Spine1', 1, 0, 0, me.stoop); body.over.bend('Neck', 1, 0, 0, -me.stoop * 0.6); } if (me.poser && !R.mode && dt > 0) me.poser(dt, body.over);
    },
    set poser(f) { me.poser = f; }, set busy(b) { me.busy = b; }, set film(b) { motion.film = b; }, /** something small in the right hand, standing up along the thumb; null: nothing */ give: act.give, crouch(k) { motion.low = k; }, /** the ground below somebody in the air, for the shade under them */ set under(y) { me.under = y; },
    holds: HOLDS, hold: act.hold, punch: act.punch, aim: act.aim, recoil: act.recoil, flinch: act.flinch, muzzle: act.muzzle, hands: act.handsUp,
    ragdoll: act.ragdoll, die: act.die, revive: act.revive, rise: act.rise, sit(k) { motion.sit = k; },
  };
}
/** the body the walker with this number has */
export const bodyOf = (i) => CAST[Math.abs(Math.trunc(i)) % CAST.length].body;
/** the colours everybody starts with */
export const plainColours = (model, who) => makeLook(model.meta.tones, who).uniforms;
