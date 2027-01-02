// FAR GROUND - the land beyond the squares of the wide city that are loaded. The sea is drawn everywhere under that city, so without this every runway and street
// ran out into water a kilometre or two away. One flat sheet, coloured from a small picture of the city (assets/farground, tools/build-farground.mjs):
// nothing is drawn where that picture has water, where a loaded square lies, or in the built middle. Map (c) OpenStreetMap contributors, ODbL.
import * as THREE from 'three';
import { FAR, CELL } from './farindex.js';

const MOST = 20, OUT = 40000;
const pictures = new Map();
const picture = (id) => pictures.get(id) || pictures.set(id, fetch(new URL(`../assets/farground/${id}.bin.gz`, import.meta.url)).then(async (r) => { if (!r.ok) throw new Error('far ground'); let b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return b; }).catch(() => { pictures.delete(id); return null; })).get(id);

export function createFarGround() {
  const U = { uMap: { value: null }, uMask: { value: new THREE.Vector4() }, uCut: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uCuts: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vC; uniform sampler2D uMap; uniform vec4 uMask; uniform vec4 uCut[${MOST}]; uniform int uCuts;\nfloat farHash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }\nfloat farNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(farHash(i),farHash(i+vec2(1,0)),f.x),mix(farHash(i+vec2(0,1)),farHash(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `for(int i=0;i<uCuts;i++){ vec4 c=uCut[i]; if(vC.x>c.x&&vC.x<c.z&&vC.y>c.y&&vC.y<c.w) discard; }
      float k=texture2D(uMap,(vC-uMask.xy)/uMask.zw).r; if(k<.25) discard;
      float h=farNoise(vC/70.)*.6+farNoise(vC/23.)*.4, far=clamp(max(fwidth(vC.x),fwidth(vC.y))/30.,0.,1.);
      vec3 town=vec3(.185,.17,.145), green=vec3(.075,.108,.038); diffuseColor.rgb=mix(town,green,smoothstep(.6,.9,k))*mix(.72+.56*h,1.,far);`);
  };
  mat.customProgramCacheKey = () => 'far-ground';
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(geo, mat); mesh.name = 'wide far ground'; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.renderOrder = .5;
  let id = null, core = null;
  return {
    mesh,
    /** the city you are in now: its built middle is cut = [x0, z0, x1, z1]; at: where the zone's own middle lies */
    async begin(city, middle, x, z) {
      id = city; core = middle; mesh.visible = false; const F = FAR[city]; if (!F) return; const [x0, z0, w, h] = F, b = await picture(city); if (id !== city || !b || b.length !== w * h) return;
      U.uMap.value?.dispose(); const t = new THREE.DataTexture(b, w, h, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; U.uMap.value = t; U.uMask.value.set(x0, z0, w * CELL, h * CELL);
      // the sheet lies well past the picture; beyond it the picture's edge goes on
      const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) < 0 ? x0 - OUT : x0 + w * CELL + OUT, 0, P.getZ(i) < 0 ? z0 - OUT : z0 + h * CELL + OUT); P.needsUpdate = true;
      mesh.position.set(x, -.05, z); mesh.updateMatrix(); mesh.updateMatrixWorld(true); mesh.visible = true; this.cut([]);
    },
    /** the squares that have their own ground: [x0, z0, x1, z1] each */
    cut(boxes) { let n = 0; for (const b of [core, ...boxes]) if (b && n < MOST) U.uCut.value[n++].fromArray(b); U.uCuts.value = n; },
    end() { id = null; mesh.visible = false; U.uMap.value?.dispose(); U.uMap.value = null; },
  };
}
