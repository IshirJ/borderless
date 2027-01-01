// METRO - real districts of New York, Miami and Los Angeles. Streets, footprints and heights (c) OpenStreetMap contributors (ODbL),
// packed by tools/build-metro.mjs. The real cities are thousands of kilometres apart; here they face each other across one gulf, joined by bridges.
import { clearLens } from './trees.js';
import * as THREE from 'three';

import { letGo } from './lean.js';
import { ruinPatch, ruinDepth, ruinTwin } from './ruinshader.js';
import { store, flatten, squeeze, open as unpack, build as buildGeo } from './pack.js';
import { CITIES, driveSide } from './cities.js';
import { createLandmarks } from './landmarks.js';
import { WALL, WALL_PARS, STYLE, GROUND as G0, wordSheet } from './facade.js';
import { createMasonry, look } from './masonry.js';
import { frontsOf, classOf } from './fronts.js';
import { boxes, addBox, packBoxes, openBoxes } from './boxes.js';
import { dressStreets } from './setdress.js';
import { harbour } from './harbour.js';
import { createCloseup, MOST } from './closeup.js';
import { createSteam } from './steam.js';
import { createStreetSigns, cornersOf } from './streetsigns.js';
export const SITES = CITIES;
// bridges: from, to, width, height at each end, rise in the middle
const DECKS = [[450, 577, 450, 1032, 16, 1.4, 0, 10], [-1218, 2252, -693, 2612, 18, 0, 0, 9], [1293, 1713, 1695, 1713, 18, 0, 0, 9], [1104, 1674.6, 1164, 1686, 14, 0, 0, .6]].map(([x0, z0, x1, z1, w, y0, y1, rise]) => ({ x0, z0, x1, z1, w, y0, y1, rise, L: Math.hypot(x1 - x0, z1 - z0) }));
const CELL = 24, CHUNK = 260, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
// building a city gives way to the game: full() says when this step has had its few milliseconds and it is time to rest
let since = 0; const rest = () => new Promise((ok) => setTimeout(() => { since = performance.now(); ok(); }, 0)), full = () => performance.now() - since > 4, pause = async () => { if (full()) await rest(); };

const NOISE = `float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
  float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3)*.08; }
  uniform highp sampler2DArray uD, uN; uniform float uNight;
  vec3 scan(vec2 p, float l){ return texture(uD,vec3(p,l)).rgb/max(textureLod(uD,vec3(.5,.5,l),9.).rgb,.02); }`;

const LAND = `
  { vec2 p=vWp.xz; vec4 g=(texture2D(uG,vUvG)*255.-128.)/6.; if(g.a<0.) discard; float rd=g.r+(vn(p*1.3)-.5)*.06, px=max(length(fwidth(p)),.001), nearK=1.-smoothstep(.04,.35,px), big=fbm(p*.045), mid=fbm(p*.31), ro=.92; vec3 c, nt=vec3(0.,0.,1.); vec2 q=mat2(.8,.6,-.6,.8)*p;
    if(rd<0.){ vec3 a=mix(scan(p/3.2,0.),scan(q/5.1,1.),smoothstep(.45,.62,mid)); c=vec3(.082,.080,.079)*mix(vec3(1.),a,nearK*.85+.15)*(.74+.5*big);
      float wheel=smoothstep(.8,.2,abs(fract((-rd)/3.3)-.5)*2.); c*=1.-.10*wheel; float pat=step(.74,vn(floor(p*.17)+.5+floor(q*.09)*3.)); c*=1.-.22*pat*(1.-smoothstep(.3,1.5,px));
      float cr=abs(vn(p*.55+vn(p*1.7)*1.3)-.5), cr2=abs(vn(q*.21+9.+vn(q*.9))-.5); c*=1.-.55*smoothstep(.012,.0,cr)*nearK*step(.42,big); c*=1.-.60*smoothstep(.010,.004,cr2)*nearK;       // cracks and tar lines
      float oil=smoothstep(.70,.86,vn(p*.9+31.)); c*=1.-.35*oil; ro=mix(.90,.55,oil*.6); float gut=smoothstep(-.55,-.05,rd); c*=1.-.38*gut; float wet=smoothstep(.60,.72,fbm(p*.12+50.))*smoothstep(-2.6,-.3,rd); c*=1.-.5*wet; ro=mix(ro,.06,wet); nt=mix(texture(uN,vec3(p/3.2,0.)).xyz*2.-1.,vec3(0.,0.,1.),wet); }
    else if(g.g<0.&&rd>.25){ float m=vn(p*.5)*.6+vn(p*3.)*.4; c=mix(vec3(.060,.095,.026),vec3(.13,.125,.050),smoothstep(.45,.85,big+m*.25))*mix(vec3(1.),scan(p/2.2,4.),nearK); c=mix(c,vec3(.17,.125,.085)*scan(p/3.,3.),smoothstep(-.5,-.05,g.g+(m-.5)*.5)); nt=texture(uN,vec3(p/2.2,4.)).xyz*2.-1.; }
    else if(g.b<0.){ float soak=1.-smoothstep(1.,6.5,g.a+(vn(p*.16)-.5)*4.+(vn(p*.9)-.5)*.8), line=smoothstep(.55,.0,abs(g.a-6.8+(vn(p*.16)-.5)*4.))*step(.45,vn(p*2.3)); c=vec3(.50,.42,.30)*scan(p/3.4,3.)*(.85+.25*big)*mix(1.,.46,soak)*(1.-.5*line*nearK); ro=mix(ro,.22,soak*soak); nt=mix(texture(uN,vec3(p/3.4,3.)).xyz*2.-1.,vec3(0.,0.,1.),soak*.85); }      // wet near the water, a line of weed where the last wave stopped
    else { float walk=1.-smoothstep(4.6,4.7,rd); vec2 s=fract(p/1.52); float j=min(min(s.x,1.-s.x),min(s.y,1.-s.y))*1.52, joint=(1.-smoothstep(.008,.02+px,j))*nearK, tn=h1(floor(p/1.52)); vec3 slab=vec3(.33,.315,.29)*(.86+.2*tn)*mix(vec3(1.),scan(p/3.,2.),nearK*.7), lot=mix(vec3(.24,.23,.215),vec3(.12,.118,.115),step(.55,vn(p*.028+3.)))*mix(vec3(1.),scan(q/3.,1.),nearK*.8);
      c=mix(lot,slab*(1.-.45*joint),walk)*(.76+.42*big); float gum=smoothstep(.10,.05,length(fract(p*1.1)-vec2(h1(floor(p*1.1)),h1(floor(p*1.1)+7.))*.8-.1))*step(.55,h1(floor(p*1.1)+3.)); c*=1.-.45*gum*nearK*walk; c*=1.-.25*smoothstep(.5,.8,mid); nt=texture(uN,vec3(p/3.,2.)).xyz*2.-1.;
      float kerb=1.-smoothstep(.17,.17+px,rd); c=mix(c,vec3(.40,.385,.36)*(.8+.3*mid),kerb); c*=1.-.35*(1.-smoothstep(.0,.05+px,abs(rd-.19))); }
    vec3 nn=normalize(vec3(nt.x*.7*nearK,1.,-nt.y*.7*nearK)); aoK=.8; diffuseColor.rgb=c; roughnessFactor=ro; metalnessFactor=0.; normal=normalize((viewMatrix*vec4(nn,0.)).xyz); }`;

export function createMetro({ scene, mobile, maps, leaf = null, palm = null }) {
  const group = new THREE.Group(); group.name = 'metro'; group.matrixAutoUpdate = false; scene.add(group);
  const cities = {}, shared = { uNight: { value: 0 }, uT: { value: wordSheet() }, uD: { value: maps.wall[0] }, uN: { value: maps.wall[1] }, uLa: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uLb: { value: Array.from({ length: MOST }, () => new THREE.Vector2()) }, uLn: { value: 0 }, uLc: { value: new THREE.Vector3() } }, sharedG = { uNight: shared.uNight, uD: { value: maps.ground[0] }, uN: { value: maps.ground[1] } };
  const LIFT = `if(uLn>0&&abs(normal.y)<.5&&distance(transformed.xz,uLc.xy)<uLc.z){ vec2 nL=normalize(normal.xz), tL=vec2(-nL.y,nL.x), qL=transformed.xz+tL*(aF.x<.01?.06:aF.x>aF.z-.01?-.06:0.); for(int i=0;i<uLn;i++){ vec4 a=uLa[i]; vec2 d=qL-a.xy; if(dot(nL,a.zw)>.999&&abs(dot(d,a.zw))<.05&&abs(dot(d,tL))<uLb[i].x+.02){ float y=max(transformed.y,uLb[i].y); liftL=y-transformed.y; transformed.y=y; break; } } }`;      // the sheet of a wall that stands there in full (closeup.js) begins above it
  function surface(kind, code, uniforms, ruin = false, near = false) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: kind === 'wall', roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp, vWn; ${kind === 'wall' ? 'attribute vec4 aF, aS; varying vec4 vF; flat varying vec4 vS;' + (near ? 'attribute vec4 aN; flat varying vec2 vN; varying float vD;' : `uniform vec4 uLa[${MOST}]; uniform vec2 uLb[${MOST}]; uniform int uLn; uniform vec3 uLc;`) : 'varying vec2 vUvG;'}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${kind === 'wall' ? 'float liftL=0.;' + (near ? 'vN=aN.xy; vD=aN.z/64.;' : LIFT) : ''}/*ru-v*/vWp=(modelMatrix*vec4(transformed,1.)).xyz; vWn=mat3(modelMatrix)*normal; ${kind === 'wall' ? 'vF=aF; vF.y+=liftL; vS=aS;' : 'vUvG=uv;'}`); if (near) s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', '#ifdef USE_SHADOWMAP\nworldPosition.xyz+=normal*max(0.,vD+.01);\n#endif\n#include <shadowmap_vertex>');      // what lies back in the wall is lit as the face of the wall is; the shader knows the shade of its own opening
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vWp, vWn; ${kind === 'wall' ? 'varying vec4 vF; flat varying vec4 vS;' + (near ? (near > 1 ? '\n#define PANE' : '') + '\n#define NEAR\nflat varying vec2 vN; varying float vD;' : '') : 'varying vec2 vUvG; uniform sampler2D uG;'}\n${NOISE}\n${kind === 'wall' ? WALL_PARS : ''}float aoK=1.;\nvoid main() {`)
        .replace('#include <normal_fragment_maps>', code).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${kind === 'wall' ? 'reflectedLight.directDiffuse*=sunK; reflectedLight.directSpecular*=sunK;' : ''}reflectedLight.indirectDiffuse*=aoK; reflectedLight.indirectSpecular*=aoK;`);
      if (ruin) ruinPatch(s, { mobile, id: 'floor(color.a*255.+.5)', full: { '/*ru-0*/': 'ruCut(vWp);\n', '/*ru-1*/': 'ruF=vec3(vS.z,vRq.y-v+gh,vRq.y-v); ruM=layer>5.5&&layer<7.5?1.:0.; ruG=Rg; ruP=Rp; ruE=Re; ', '/*ru-3*/': 'ruin(vRq,-V,N0,px,c,nn,ro,me,em,aoK,.28); ' } });
    };
    m.customProgramCacheKey = () => 'metro-' + kind + ruin + near; return m;
  }
  const wallMat = surface('wall', WALL, shared), paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), quayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 });
  const nearMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .15 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#8a8478', emissive: '#ffb062', emissiveIntensity: .15, roughness: .4 }), bulbGeo = new THREE.BoxGeometry(.24, .05, .62).translate(0, 8.34, 2.4);
  // the same walls and street fronts, able to show damage (ruin.js puts them on the blocks that need it)
  const ID = 'floor(color.a*255.+.5)', HEAD = 'attribute vec4 color;', twins = [[wallMat, surface('wall', WALL, shared, true), ruinDepth({ mobile, id: ID, head: HEAD })], [nearMat, ruinTwin(nearMat, { mobile, id: ID }), null]]; twins[1][2] = twins[0][2];
  const marks = createLandmarks(shared.uNight), signs = createStreetSigns({ group, mobile }), steam = createSteam({ group }); const poleMat = new THREE.MeshStandardMaterial({ color: '#3b4145', roughness: .5, metalness: .6 });

  // a tree from afar: a few leafy lumps on a trunk, 170 triangles; near you nature.js puts a full one in its place
  const farLeaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), tint = new THREE.Color(); let farGeo = null;
  function farTree() {
    if (farGeo) return farGeo; const P = [], N = [], C = [], lump = (x, y, z, r, s) => { const g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let a = p.getX(i), b = p.getY(i), c = p.getZ(i); const k = .82 + .36 * hash(Math.round(a * 9) + s * 31, Math.round(b * 9) + Math.round(c * 9) * 7), l = Math.hypot(a, b, c); P.push(x + a * k, y + b * k * .8, z + c * k); N.push(a / l, b / l, c / l); const t = .55 + .5 * (b / r * .5 + .5); C.push(.075 * t, .135 * t, .034 * t); } g.dispose(); };
    lump(0, 5.1, 0, 2.3, 1); lump(.9, 4.2, .7, 1.7, 2); const g = new THREE.CylinderGeometry(.1, .2, 3.4, 5, 1, true).toNonIndexed().translate(0, 1.7, 0), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(.07, .05, .035); }
    farGeo = new THREE.BufferGeometry(); farGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); farGeo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); farGeo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return farGeo;
  }

  /* --------------------------------------------------------------- geometry store */
  const free = (g) => (mobile ? letGo(g) : g);
  const finish = (b, mat, cast) => { const m = new THREE.Mesh(free(b), mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; return m; };
  const meshOf = (g, mat, cast) => finish(buildGeo(flatten(g)), mat, cast);
  const R = mobile ? { wall: 230, paint: 300, near: 90 } : /[?&]best/.test(globalThis.location?.search || '') ? { wall: 560, paint: 600, near: 210 } : { wall: 380, paint: 430, near: 170 };
  /** an outline without its small steps */
  function plain(P, tol) { if (P.length < 5) return P; let Q = P.slice(); for (let again = true; again && Q.length > 4;) { again = false; let bi = -1, bd = tol; for (let i = 0; i < Q.length; i++) { const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length], L = Math.hypot(c.x - a.x, c.y - a.y) || 1e-6, d = Math.abs((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / L; if (d < bd) { bd = d; bi = i; } } if (bi >= 0) { Q.splice(bi, 1); again = true; } } return Q; }
  const close = createCloseup({ mobile, U: shared, wallMat: surface('wall', WALL, shared, false, 1), glassMat: Object.assign(surface('wall', WALL, shared, false, 2), { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), within: (P, x, z) => within(P, x, z), hash, rest, full, free: letGo });
  let num = 0;      // the number of the building being put up: every corner carries it, so one building can be moved or hidden inside a whole block
  function wall(g, ax, az, bx, bz, y0, y1, base, H, col, st) {
    const L = Math.hypot(bx - ax, bz - az); if (L < .05) return; const nx = (bz - az) / L, nz = -(bx - ax) / L, k = g.p.length / 3;
    g.k.push(num, num, num, num); g.p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az); const [c0, c1, c2] = col, [s0, s1, s2, s3] = st; g.n.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz); g.c.push(c0, c1, c2, c0, c1, c2, c0, c1, c2, c0, c1, c2); g.s.push(s0, s1, s2, s3, s0, s1, s2, s3, s0, s1, s2, s3, s0, s1, s2, s3); g.f.push(0, y0 - base, L, H, L, y0 - base, L, H, L, y1 - base, L, H, 0, y1 - base, L, H); g.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  function roof(g, P, y, col, st, peak = 0, c = null) {
    const k = g.p.length / 3; if (peak && c) { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y), nx = (b.y - a.y) / L, nz = -(b.x - a.x) / L, q = g.p.length / 3; g.p.push(a.x, y, a.y, b.x, y, b.y, c[0], y + peak, c[1]); g.k.push(num, num, num); for (let j = 0; j < 3; j++) { g.n.push(nx * .6, .8, nz * .6); g.c.push(...col); g.s.push(...st); g.f.push(j * L / 2, 0, L, 1); } g.i.push(q, q + 2, q + 1); } return; }
    const T = THREE.ShapeUtils.triangulateShape(P, []); for (const p of P) { g.k.push(num); g.p.push(p.x, y, p.y); g.n.push(0, 1, 0); g.c.push(...col); g.s.push(...st); g.f.push(p.x, p.y, 1, 1); }
    for (const [a, b, d] of T) { const A = P[a], B = P[b], D = P[d], up = (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) < 0; g.i.push(k + a, k + (up ? b : d), k + (up ? d : b)); }
  }
  function block(g, x, z, w, d, h, y, rot, col, st) { const s = Math.sin(rot), c = Math.cos(rot), P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => new THREE.Vector2(x + (a * c - b * s) / 2, z + (a * s + b * c) / 2)); for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; wall(g, a.x, a.y, b.x, b.y, y, y + h, y, h, col, st); } roof(g, P, y + h, col, st); }
  function flat(g, ax, az, bx, bz, w, y, col, y2 = y) { const L = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / L * w / 2, nz = -(bx - ax) / L * w / 2, k = g.p.length / 3; g.p.push(ax + nx, y, az + nz, bx + nx, y2, bz + nz, bx - nx, y2, bz - nz, ax - nx, y, az - nz); for (let i = 0; i < 4; i++) { g.n.push(0, 1, 0); g.c.push(...col); } g.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }

  const colour = new THREE.Color(), rgb = (h) => { colour.set(h); return [colour.r, colour.g, colour.b]; };
  const TONES = { nyc: ['#8d4f3c', '#a5735a', '#b79a7c', '#c9b799', '#8a7a6a', '#6f4436', '#b0a79a', '#d2c6b0'], miami: ['#efe6d8', '#f1d9c6', '#d9e4e0', '#f3e7c4', '#e7c7bb', '#cfdbe2', '#f5f1ea', '#dcd3c4'], la: ['#cbb79a', '#d9c9ac', '#b79f86', '#e2d7c3', '#a98a72', '#c4bcb0', '#e8dcc6', '#9c6b54'] }; TONES.midtown = TONES.nyc;
  function styleOf(id, b, i, lo = b[2] / 10, root = i) {      // parts of one house share a dress
    const [, H, , tint, mat, year, use, , levels] = b, h = H / 10, r = hash(root, 3), r2 = hash(root, 9), T = CITIES[id].tones || TONES[id], [hex, st, layer, fh] = look(id, { h, H: h - lo, mat, year, use, levels, tint }, r, r2, lo);
    let c = rgb(hex || T[Math.floor(r2 * 8)]); if (tint) { const m = (c[0] + c[1] + c[2]) / 3; c = c.map((v) => m + (v - m) * .55); } if (!hex) { const m = (c[0] + c[1] + c[2]) / 3; c = c.map((v) => m + (v - m) * .74); } const l = Math.max(...c); if (l > .76) c = c.map((v) => v * .76 / l); if (l < .06) c = c.map((v) => v + .06); return [c, [st, Math.floor(hash(i, 17) * 256) / 256, fh, layer]];
  }

  /* small things: a turned box anywhere, and what stands on pavements and hangs on walls */
  const tops = new WeakMap();      // the boxes that stand on the roofs of a block
  const SIDE = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, -1, 1, -1, 1, 1, -1, 1, 1, 1, -1, 1, 1], PT = new Float64Array(24), FACE = [4, 7, 6, 5, 0, 1, 0, 0, 1, 2, 3, 0, -1, 0, 3, 2, 6, 7, 0, 0, 1, 1, 0, 4, 5, 0, 0, -1, 2, 1, 5, 6, 1, 0, 0, 0, 3, 7, 4, -1, 0, 0];      // corners; then each face: its corners and where it looks
  function bit(g, x, y, z, w, h, d, r, c, tilt = 0) {      // tilt: how far the front edge drops
    if (g.b) { addBox(g.b, x, y, z, w, h, d, r, c, tilt, num); return; }
    const s = Math.sin(r), k = Math.cos(r); for (let v = 0; v < 8; v++) { const a = SIDE[v * 3], b = SIDE[v * 3 + 1], e = SIDE[v * 3 + 2]; PT[v * 3] = x + (k * a * w + s * e * d) / 2; PT[v * 3 + 1] = y + b * h - (e > 0 ? tilt : 0); PT[v * 3 + 2] = z + (-s * a * w + k * e * d) / 2; }
    let q = g.p.length / 3, op = g.p.more(72), on = g.n.more(72), oc = g.c.more(72), ok = g.k.more(24), oi = g.i.more(36); const p = g.p.a, N = g.n.a, K = g.c.a, B = g.k.a, I = g.i.a;
    for (let f = 0; f < 6; f++) { const n0 = FACE[f * 7 + 4], n2 = FACE[f * 7 + 6], m = f === 1 ? .5 : 1, nx = Math.round((n0 * k + n2 * s) * 127), ny = FACE[f * 7 + 5] * 127, nz = Math.round((-n0 * s + n2 * k) * 127), cr = Math.min(255, Math.round(c[0] * m * 255)), cg = Math.min(255, Math.round(c[1] * m * 255)), cb = Math.min(255, Math.round(c[2] * m * 255));
      for (let v = 0; v < 4; v++) { const t = FACE[f * 7 + v] * 3; B[ok++] = num; p[op++] = PT[t]; p[op++] = PT[t + 1]; p[op++] = PT[t + 2]; N[on++] = nx; N[on++] = ny; N[on++] = nz; K[oc++] = cr; K[oc++] = cg; K[oc++] = cb; }
      I[oi++] = q; I[oi++] = q + 1; I[oi++] = q + 2; I[oi++] = q; I[oi++] = q + 2; I[oi++] = q + 3; q += 4; }
  }
  const AWN = ['#7b1f1c', '#1d4a3a', '#22385c', '#6d5a2c', '#2c2c2e', '#7a3f1b'].map((h) => new THREE.Color(h)).map((c) => [c.r, c.g, c.b]), IRON = [.045, .048, .05];
  async function furnish(C, D, chunk, order, done) {
    C.doorSites = []; const nyc = C.id === 'nyc' || C.id === 'midtown';
    for (const i of order) { if (full()) await rest(); const b = C.blds[i]; num = b.g.id; if (b.lo > 1 || b.h < 7 || C.hidden.has(i)) { await done(i); continue; } const P = b.P, st = D.buildings[i][4];
      for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length], L = Math.hypot(q.x - p.x, q.y - p.y); if (L < 6) continue; const tx = (q.x - p.x) / L, tz = (q.y - p.y) / L, nx = tz, nz = -tx, mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2, ox = mx + nx * 3, oz = mz + nz * 3, rd = road(C, ox, oz); if (rd < .2 || rd > 9 || sea(C, ox, oz) < 1) continue; const h = Math.atan2(nx, nz), g = chunk(mx, mz).near, r = hash(i, k + 60);
        if (b.h > 9 && L > 8) C.doorSites.push({ x: mx, z: mz, nx, nz, tx, tz, h, L, b, rd });
        // awnings over some of the shops
        const F = C.facing.get(i * 1024 + k); if (F) for (const s of F.segs) if (/^(5|6|7|11|12|15)$/.test(s.g) && hash(s.a + i, k) > .5) { const o = (s.a + s.b) / 2 - L / 2, w = s.b - s.a, col = AWN[Math.floor(hash(k, s.b) * 97) % 6]; { bit(g, mx + tx * o + nx * .75, 3.35, mz + tz * o + nz * .75, w * .86, .05, 1.5, h, col, .7); bit(g, mx + tx * o + nx * 1.5, 2.56, mz + tz * o + nz * 1.5, w * .86, .13, .03, h, col); s.awn = col; } }
        // iron fire escapes down the fronts of low brick houses
        if (nyc && b.h > 11 && b.h < 34 && r < .3 && L < 40) { const fh = 3.6, o = (hash(i, k + 5) - .5) * (L - 5), cx = mx + tx * o + nx * .62, cz = mz + tz * o + nz * .62; for (let y = 4.6 + fh, f = 0; y < b.h - 2; y += fh, f++) { bit(g, cx, y, cz, 3.6, .06, 1.1, h, IRON); for (const hh of [.5, 1]) bit(g, cx + nx * .53, y + hh, cz + nz * .53, 3.6, .035, .035, h, IRON); for (const e of [-1.78, 1.78]) { bit(g, cx + tx * e, y + .5, cz + tz * e, .035, .035, 1.1, h, IRON); bit(g, cx + tx * e, y + 1, cz + tz * e, .035, .035, 1.1, h, IRON); bit(g, cx + tx * e + nx * .53, y, cz + tz * e + nz * .53, .045, 1.04, .045, h, IRON); } for (let s = 0; s < 6; s++) { const u = (s + .5) / 6, e = (f % 2 ? 1 : -1) * (1.5 - u * 2.6); bit(g, cx + tx * e + nx * .12, y - fh + u * fh, cz + tz * e + nz * .12, .34, .035, .5, h, IRON); } } }
        if (st !== 1 && b.h > 14 && r > .3) for (let y = 8, f = 0; y < Math.min(b.h - 3, 40); y += 3.6, f++) for (let e = 0; e < L / 9; e++) if (hash(i + e * 7, f + k) > .72) { const o = (hash(i + e, f) - .5) * (L - 2); bit(g, mx + tx * o + nx * .22, y, mz + tz * o + nz * .22, .62, .42, .5, h, [.42, .42, .40]); }      // window air conditioners
      } num = 0; await done(i); }
  }
  /** every wall that stands on a street: where doors can be */
  async function wallsOf(C) {
    const out = []; for (let i = 0; i < C.blds.length; i++) { if (full()) await rest(); const b = C.blds[i]; if (b.lo > 1 || b.h < 4 || C.hidden.has(i)) continue; const P = b.P;
      for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length], L = Math.hypot(q.x - p.x, q.y - p.y); if (L < 3.4) continue; const tx = (q.x - p.x) / L, tz = (q.y - p.y) / L, nx = tz, nz = -tx, x = (p.x + q.x) / 2, z = (p.y + q.y) / 2, rd = road(C, x + nx * 3, z + nz * 3); if (rd < .2 || rd > 12 || sea(C, x + nx * 3, z + nz * 3) < 1 || solidAt(C, x + nx * 1.2, z + nz * 1.2, .36)) continue; out.push({ x, z, nx, nz, tx, tz, h: Math.atan2(nx, nz), L, b, rd, i, k }); } }
    return out;
  }
  const chunk0 = (C) => C.chunkOf, mason = createMasonry({ wall, roof, block, hash, box: (g, x, z, w, d, h, y, rot, c) => bit(tops.get(g) || g, x, y, z, w, h, d, -rot, c), within: (P, x, z) => within(P, x, z), edge: (P, x, z) => edge(P, x, z), plain }); mason.num = () => num;
  async function street(C, chunk) {
    // what stands on the pavements and hangs on the fronts: setdress.js
    const P2 = (x, z) => new THREE.Vector2(x, z); await dressStreets(C, { pause, bit, chunk, hash, road: (x, z) => road(C, x, z), sea: (x, z) => sea(C, x, z), solid: (x, z, r) => solidAt(C, x, z, r), sign(w, t, y, out, hh, wide, r, script) { // a sign on an arm, seen from both ways along the street. Its rows of words are the shops upstairs
      const x = w.x + w.tx * t, z = w.z + w.tz * t, o0 = Math.max(.25, out - wide), a = P2(x + w.nx * o0, z + w.nz * o0), b = P2(x + w.nx * (o0 + wide), z + w.nz * (o0 + wide)), g = chunk(x, z).wall, st = [STYLE.neon, Math.floor(r * 256) / 256, [7, 6, 14, 15, 10, 9, 5, 8, 11, 12][Math.floor(r * 1000) % 10], script], k = .07; for (const [p, q, s] of [[a, b, 1], [b, a, -1]]) wall(g, p.x + w.tx * k * s, p.y + w.tz * k * s, q.x + w.tx * k * s, q.y + w.tz * k * s, y, y + hh, y, hh, [1, 1, 1], st); } });
    // places you can go into: a shop, a second one, an armourer and a flat of your own, each with a real door on a real street
    const names = ['store', 'weapons', 'store', 'safehouse'].map((k, i) => [k, CITIES[C.id].shops[i]]), used = []; C.doors = [];
    const c0 = streetNearIn(C, C.at.x, C.at.z) || C.at; names.forEach(([kind, name], n) => { let best = null, bd = 1e9; for (const s of C.doorSites) { if (s.rd > 7 || s.L > 60) continue; let d = Math.abs(Math.hypot(s.x - c0.x, s.z - c0.z) - 45 - n * 85); for (const u of used) if (Math.hypot(u.x - s.x, u.z - s.z) < 60) d += 500; if (solidAt(C, s.x + s.nx * 1.5, s.z + s.nz * 1.5, .6)) d += 900; if (d < bd) { bd = d; best = s; } } if (!best) return; used.push(best); entrance(C, best, name, kind, n); });
  }
  function entrance(C, s, name, kind, n) {
    const g = chunk0(C)(s.x, s.z).near, { x, z, nx, nz, tx, tz, h } = s, at = (a, o) => [x + tx * a + nx * o, z + tz * a + nz * o], T = [.05, .055, .06], leaf = kind === 'safehouse' ? [.16, .07, .035] : kind === 'weapons' ? [.07, .09, .07] : [.03, .12, .09], B = (a, y, o, w, hh, d, c) => { const [px, pz] = at(a, o); bit(g, px, y, pz, w, hh, d, h, c); };
    B(0, 0, .16, 2.7, 3.3, .30, [.30, .285, .26]); B(0, .06, .33, 1.24, 2.35, .10, leaf); for (const e of [-1, 1]) B(e * .84, 0, .36, .24, 2.75, .18, T); B(0, 2.6, .36, 1.9, .18, .2, T); B(0, 0, .75, 2.2, .08, 1.0, [.32, .31, .29]);  B(0, .35, .39, .8, .62, .03, leaf.map((v) => v * .6)); B(0, 1.25, .39, .8, .85, .03, [.04, .05, .055]);
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const q = c.getContext('2d'); q.fillStyle = ['#13241f', '#1b1b1d', '#2a1512', '#14202e'][n % 4]; q.fillRect(0, 0, 512, 96); q.strokeStyle = '#d9c79a'; q.lineWidth = 4; q.strokeRect(7, 7, 498, 82); q.fillStyle = '#f0e4c4'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '700 46px Georgia, serif'; q.fillText(name, 256, 51, 470); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.BoxGeometry(3.4, .64, .12), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffe6bd', emissiveIntensity: .5, roughness: .5 })), [mx, mz] = at(0, .48); m.position.set(mx, 3.05, mz); m.rotation.y = h; m.castShadow = true; m.userData.reach = 260; m.updateMatrix(); m.matrixAutoUpdate = false; m.geometry.computeBoundingSphere(); m.userData.at = [mx, mz]; C.group.add(m);
    close.entrance(C, s, leaf);
    const [dx, dz] = at(0, 1.2), [lx, lz] = at(0, 1.1); (C.lampPts ||= []).push(lx, 3.3, lz); C.doors.push({ id: `${C.id}-${kind}-${n}`, kind, name, x: dx, z: dz, h });
  }
  const streetNearIn = (C, x, z) => { let b = null, bd = 1e9; for (const R of C.roads) { if (R.w < 9 || /motor|trunk|link|pedestrian|service/.test(R.kind)) continue; for (const [a, c] of R.P) { const d = Math.hypot(a - x, c - z); if (d < bd) { bd = d; b = { x: a, z: c }; } } } return b; };
  /** part of a wall, a..b metres from its start. own: a front of its own, which counts from zero */
  function panel(g, p, q, L, a, b, y0, y1, H, col, st, own) { const X = (t) => p.x + (q.x - p.x) * t / L, Z = (t) => p.y + (q.y - p.y) * t / L, n = g.f.length; wall(g, X(a), Z(a), X(b), Z(b), y0, y1, 0, H, col, st); if (!own && g.f.length > n) for (let i = 0; i < 4; i++) { g.f.a[n + i * 4] = i === 1 || i === 2 ? b : a; g.f.a[n + i * 4 + 2] = L; } }
  const gunzip = async (path) => { const res = await fetch(path); if (!res.ok) throw new Error(path + ' ' + res.status); return new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }; let extra = null;
  /* --------------------------------------------------------------- one city */
  // the files of the city after this one are fetched while this one is going up
  let early = {}; const fetchCity = (id) => (early[id] ||= Promise.all([gunzip(`./assets/metro/${id}.bin`), fetch(`./assets/metro/${id}.places.json`).then((r) => r.json()).catch(() => [])])), ahead = (id) => { if (!early[id]) { early = {}; fetchCity(id).catch(() => { delete early[id]; }); } };
  async function build(id) {
    const began = performance.now();
    const at = SITES[id]; extra ||= JSON.parse(new TextDecoder().decode(await gunzip('./assets/metro/extra.bin'))); const X9 = extra[id];
    const [raw, places] = await fetchCity(id).finally(() => { delete early[id]; }), len = new DataView(raw.buffer).getUint32(0, true), D = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len))), field = raw.slice(4 + len), [W, Hh, M] = D.map, [X, Z] = D.half;
    const C = { id, name: D.name, at, X, Z, W, H: Hh, M, field, group: new THREE.Group(), grid: new Map(), blds: [], roads: [], ready: false, chunks: [], x0: at.x - X, x1: at.x + X, z0: at.z - Z, z1: at.z + Z }; C.group.matrixAutoUpdate = false; group.add(C.group);
    const wx = (v) => v / 10 + at.x, wz = (v) => v / 10 + at.z, stores = new Map(), chunk = (x, z) => { const k = Math.floor((x - at.x) / CHUNK) + ',' + Math.floor((z - at.z) / CHUNK); let s = stores.get(k); if (!s) stores.set(k, s = { wall: store(), shell: store(), paint: store(), near: { b: boxes() }, top: { b: boxes() }, trees: [], grove: [], lamps: [] }, tops.set(s.wall, s.top)); return s; };
    for (let i = 0; i < W * Hh * 4; i += 4) field[i + 3] = Math.max(field[i + 3], Math.min(255, 256 - field[i] + 9));      // every street carries its own ground, so a road over water is a causeway and never a gap
    C.chunkOf = chunk; C.parts = [];
    // each part of a block is squeezed as soon as it is finished and then waits; update() opens the ones near you. The plain shells are always there
    const KIND = { wall: [wallMat, true, R.wall], paint: [paintMat, false, R.paint], near: [nearMat, true, R.near], top: [nearMat, true, R.wall] };
    // squeezing goes on beside the building, a few parts at a time: waiting for each one took three quarters of the time
    const press = new Set(), beside = async (job) => { const p = job.finally(() => press.delete(p)); p.catch(() => {}); press.add(p); while (press.size > 6) await Promise.race(press); }, tuck = async (q) => { await beside(squeeze(q).catch(() => q)); return q; };
    const flush = async (s, k) => { let shell = null; if (k === 'wall' && s.shell.i.length) { shell = meshOf(s.shell, wallMat, false); shell.name = 'metro shell'; C.group.add(shell); } if (s[k].b ? s[k].b.n : s[k].i.length) { const [mat, cast, reach] = KIND[k]; const part = { k, mat, cast, reach, shell, q: null, mesh: null, busy: false }; C.parts.push(part); if (s[k].b) await beside(packBoxes(s[k].b).then((q) => { part.q = q; })); else part.q = await tuck(flatten(s[k])); } };
    // buildings are worked through block by block, so only one block is ever held in full
    const mid = (b) => { let x = 0, z = 0, n = b[0].length / 2; for (let k = 0; k < n; k++) { x += b[0][k * 2] / n; z += b[0][k * 2 + 1] / n; } return chunk(wx(x), wz(z)); }, home = D.buildings.map(mid), blocks = new Map(); home.forEach((s, i) => { let l = blocks.get(s); if (!l) blocks.set(s, l = []); l.push(i); }); const order = [...blocks.values()].flat(), last = new Set([...blocks.values()].map((l) => l[l.length - 1]));
    // ground picture and one flat sheet that shows it; water is cut out of it
    const tex = new THREE.DataTexture(field, W, Hh); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;  C.ground = tex;
    const gm = surface('ground', LAND, { ...sharedG, uG: { value: tex } }), gg = new THREE.PlaneGeometry(2 * X, 2 * Z, 8, 8).rotateX(-Math.PI / 2), uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); gg.translate(at.x, 0, at.z); const land = new THREE.Mesh(gg, gm); land.receiveShadow = true; land.matrixAutoUpdate = false; land.name = 'metro ground'; C.group.add(land); if (under[id]) under[id].covered = true;
    // buildings
    C.hidden = new Set();      // the famous ones are modelled by hand: the plain blocks where they stand are left out of the picture, but still stop you
    const famous = marks.has(id) ? marks.build(id) : null, hidden = C.hidden; if (famous) { const m = new THREE.Mesh(famous.geo, marks.mat); m.name = 'metro landmarks'; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; C.group.add(m); }
    await rest(); C.groups = houses(D.buildings, wx, wz, C); if (famous) C.blds.forEach((b, i) => { for (const [x, z, R, top] of famous.clear) if (Math.hypot(b.cx - x, b.cz - z) < R) { hidden.add(i); if (top && b.h > top) { if (b.lo >= top) b.lo = b.h = top; else b.h = top; } } });
    await rest(); C.places = places;
    D.buildings.forEach((b, i) => { b[6] = +X9.use[i] || 0; b[8] = X9.fl.charCodeAt(i) - 33; const B = C.blds[i], root = B.g.parts[0].i; B.use = b[6]; B.cls = classOf(B.use, B.g.h, hash(root, 91), id); if (B.cls === 'home') b[6] = 1; B.look = styleOf(id, b, i, b[2] / 10, root); });
    await rest(); for (const B of C.blds) for (let a = Math.floor(B.x0 / CELL); a <= Math.floor(B.x1 / CELL); a++) for (let c = Math.floor(B.z0 / CELL); c <= Math.floor(B.z1 / CELL); c++) { const k = a * 65536 + c; let l = C.grid.get(k); if (!l) C.grid.set(k, l = []); l.push(B); }
    C.faces = C.walls = await wallsOf(C); await rest(); C.tenants = frontsOf(id, C.walls, C.places, at, hash, (b) => b.look[1], (x, z) => !solidAt(C, x, z, .36) && sea(C, x, z) > .5); const facing = C.facing = new Map(C.walls.map((w) => [w.i * 1024 + w.k, w])), shopped = new Set(C.walls.filter((w) => w.shops).map((w) => w.i)); await rest();
    for (const i of order) { if (full()) await rest();
      const b = D.buildings[i], P = []; for (let k = 0; k < b[0].length; k += 2) P.push(new THREE.Vector2(wx(b[0][k]), wz(b[0][k + 1]))); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, cx = 0, cz = 0; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.y); z1 = Math.max(z1, p.y); cx += p.x / P.length; cz += p.y / P.length; }
      const B = C.blds[i], h = b[1] / 10, lo = Math.min(b[2] / 10, B.lo), [col, st] = B.look, cell = chunk(cx, cz), g = cell.wall, H = h - lo, span = Math.min(x1 - x0, z1 - z0); num = B.g.id; B.col = colour.setRGB(...col).getHex(); B.st = st; B.look = null;
      if (hidden.has(i)) { if (last.has(i)) await flush(home[i], 'wall'); continue; }
      const flatRoof = !b[7], lip = B.lip = flatRoof && span > 4.5 ? .9 : 0, home_ = B.cls === 'home', aloft = lo > 1, code = aloft ? (home_ ? 21 : 31) : shopped.has(i) ? 30 : home_ ? 20 : B.cls === 'office' ? 3 : 24, base = aloft ? code : home_ ? 20 : 0, S1 = [st[0], st[1], st[2], st[3] + 16 * base], O = plain(P, span > 30 ? 2.2 : 1.1), S2 = [st[0], st[1], st[2], st[3] + 16 * code];
      for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; const w = aloft ? null : facing.get(i * 1024 + k), L = Math.hypot(q.x - p.x, q.y - p.y);
        if (aloft || (!w && H <= 9)) wall(g, p.x, p.y, q.x, q.y, lo, h + lip, lo, H + lip, col, S1);
        else { const low = H <= 9, up = H + lip, sh = low && w.shops, y1 = low && !sh ? 3.3 : Math.min(4.6, up), at9 = (g9, sd) => [st[0], sd ?? st[1], st[2], st[3] + 16 * g9], segs = w ? w.segs : [{ a: 0, b: L, g: home_ ? 1 : B.cls === 'shed' ? 0 : 24 }]; 
          for (const s of segs) { const own = s.g > 1 && s.g < 20; if (low && !sh && !own) { panel(g, p, q, L, s.a, s.b, 0, up, up, col, S1, false); continue; } panel(g, p, q, L, s.a, s.b, 0, y1, up, col, at9(s.g, s.g > 2 ? s.seed : undefined), own); if (low && !sh) panel(g, p, q, L, s.a, s.b, y1, up, up, col, S1, false); }
          if (!low) wall(g, p.x, p.y, q.x, q.y, y1, up, 0, up, col, S1); else if (sh && up > y1 + .05) { const room = up - 4.6 - .55; wall(g, p.x, p.y, q.x, q.y, y1, up, 0, up, col, [st[0], st[1], room > 2 ? room * .998 : 3, st[3] + 16 * (home_ ? 22 : 23)]); } }
        if (lip) wall(g, q.x, q.y, p.x, p.y, h, h + lip, h, lip, col, [STYLE.trim, st[1], 0, 0]); }
      const rc = [.20, .195, .185].map((v) => v * (.6 + hash(i, 5) * .9)), rs = [-1, st[1], 0, 0], peak = clamp(span * (b[7] === 2 ? .5 : .28), 1.5, 24), tile = b[7] === 2 ? [[.18, .30, .27], [STYLE.metal, st[1], 0, 0]] : [id === 'la' || id === 'beach' || id === 'bangalore' ? [.34, .13, .07] : [.13, .115, .105], [STYLE.tiles, st[1], 0, 0]];
      if (b[7]) roof(g, P, h, ...tile, peak, [cx, cz]);
      if (h > 5) { for (let k = 0; k < O.length; k++) { const p = O[k], q = O[(k + 1) % O.length]; wall(cell.shell, p.x, p.y, q.x, q.y, lo, h + lip, lo, H + lip, col, S2); } if (b[7]) roof(cell.shell, O, h, ...tile, peak, [cx, cz]); }
      const rot = Math.atan2(P[1].y - P[0].y, P[1].x - P[0].x), topped = mason.top(g, h > 5 ? cell.shell : store(), { P, O, h, H, lo, st: st[0], sd: st[1], col, id, i, span, area: B.area, cx, cz, flatRoof }); if (flatRoof && !topped) { roof(g, P, h, rc, rs); if (h > 5) roof(cell.shell, O, h, rc, rs); if (span > 7) mason.clutter(g, { P, h, id, i, span, area: B.area, x0, x1, z0, z1, cx, cz, col, rot }); }
      if (last.has(i)) await flush(home[i], 'wall');
    } num = 0;
    await furnish(C, D, chunk, order, () => {}); await rest();
    // streets: lane paint, stop lines, zebra crossings, lamps; kept clear of the junctions
    const segs = new Map(), put = (s) => { for (let a = Math.floor((Math.min(s.ax, s.bx) - 14) / 30); a <= Math.floor((Math.max(s.ax, s.bx) + 14) / 30); a++) for (let c = Math.floor((Math.min(s.az, s.bz) - 14) / 30); c <= Math.floor((Math.max(s.az, s.bz) + 14) / 30); c++) { const k = a * 65536 + c; let l = segs.get(k); if (!l) segs.set(k, l = []); l.push(s); } };
    D.roads.forEach((r, ri) => { const P = []; for (let k = 0; k < r[0].length; k += 2) P.push([wx(r[0][k]), wz(r[0][k + 1])]); const R = { id: ri, P, w: r[1] / 10, kind: r[2], one: !!r[3], name: r[4], len: 0 }; for (let k = 1; k < P.length; k++) { const [ax, az] = P[k - 1], [bx, bz] = P[k], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue; R.len += L; put({ ax, az, bx, bz, L, dx: (bx - ax) / L, dz: (bz - az) / L, r: R }); } C.roads.push(R); }); C.segs = segs; C.english = X9.en; C.corners = cornersOf(C, { road: (x, z) => road(C, x, z), sea: (x, z) => sea(C, x, z), solid: (x, z, r) => solidAt(C, x, z, r), english: X9.en });
    const crossed = (x, z, dx, dz, me) => { const l = segs.get(Math.floor(x / 30) * 65536 + Math.floor(z / 30)); if (!l) return 0; for (const s of l) { if (s.r === me || s.r.w < 6.5 || s.r.kind === 'pedestrian' || Math.abs(s.dx * dx + s.dz * dz) > .8) continue; const t = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 0, s.L), d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t); if (d < s.r.w / 2 + 5.2) return d < s.r.w / 2 + 1.2 ? 2 : 1; } return 0; };
    const WHITE = [.62, .61, .57], YELLOW = [.60, .42, .08]; let lampSide = 1;
    for (const R of C.roads) {
      if (R.w < 6.5 || R.kind === 'pedestrian') continue; const left = driveSide(id) < 0, lanes = Math.max(1, Math.round((R.w - 1.6) / 3.3)); let run = 0, was = 1, lampAt = 12;
      for (let k = 1; k < R.P.length; k++) { const [ax, az] = R.P[k - 1], [bx, bz] = R.P[k], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx, big = R.w > 8.5;
        for (let s = 0; s < L; s += 3) { const e = Math.min(L, s + 3), x = ax + dx * (s + e) / 2, z = az + dz * (s + e) / 2, hit = crossed(x, z, dx, dz, R), g = chunk(x, z), dash = Math.floor((run + s) / 3) % 3 === 0;
          const strip = (o, w, c, a = s, b = e) => flat(g.paint, ax + dx * a + nx * o, az + dz * a + nz * o, ax + dx * b + nx * o, az + dz * b + nz * o, w, .025, c.map((v) => v * (.72 + .3 * hash(x, o))));
          if (!hit) { for (let l = 1; l < lanes; l++) { const o = -R.w / 2 + .8 + l * (R.w - 1.6) / lanes, mid = !R.one && Math.abs(l - lanes / 2) < .3; if (mid) { if (left) strip(o, .15, WHITE); else { strip(o - .13, .11, YELLOW); strip(o + .13, .11, YELLOW); } } else if (dash) strip(o, .13, WHITE); } if (/motor|trunk/.test(R.kind)) { strip(-R.w / 2 + .5, .14, WHITE); strip(R.w / 2 - .5, .14, WHITE); } if (!R.one && lanes % 2 && lanes > 1 && dash) strip(0, .12, left ? WHITE : YELLOW); }
          if (hit === 1 && big && !/motor|trunk|link/.test(R.kind)) { for (let o = -R.w / 2 + .7; o < R.w / 2 - .4; o += 1.1) strip(o, .55, WHITE, s + .1, Math.min(e, s + 2.9)); if (!was) flat(g.paint, ax + dx * (s - .8) - nx * R.w / 2, az + dz * (s - .8) - nz * R.w / 2, ax + dx * (s - .8) + nx * R.w / 2, az + dz * (s - .8) + nz * R.w / 2, .4, .026, WHITE); }
          was = hit; if (!hit && run + s > lampAt) { lampAt += 34; lampSide = -lampSide; const o = (R.w / 2 + .7) * lampSide, lx = x + nx * o, lz = z + nz * o; if (sea(C, lx, lz) > .6 && road(C, lx, lz) > .3) { g.lamps.push(lx, lz, Math.atan2(-nx * lampSide, -nz * lampSide)); (C.lampPts ||= []).push(lx - nx * lampSide * 2.4, 8.3, lz - nz * lampSide * 2.4); } } }
        run += L; }
      if (full()) await rest();
    }
    // parks and squares: trees in loose groves with lawns between them, as thick as the city grows them
    { const step = CITIES[id].leaf ? 10.5 : 15, most = mobile ? 4200 : 7000, L = []; let n = 0; for (let z = C.z0 + 8; z < C.z1 - 8; z += step) { await pause(); for (let x = C.x0 + 8; x < C.x1 - 8; x += step) { const a = hash(x * .7, z * .3), b = hash(z * .9, x * .4), px = x + (a - .5) * step * .9, pz = z + (b - .5) * step * .9; if (read(C, px, pz, 1) > -2.2 || road(C, px, pz) < 2.5 || sea(C, px, pz) < 4) continue; const lawn = Math.sin(px * .023 + 1.7) * Math.sin(pz * .019 + .6) + .45 * Math.sin(px * .061 + pz * .047); if (lawn > .42 || solidAt(C, px, pz, 2.5)) continue; L.push([px, pz]); } } const keep = Math.min(1, most / (L.length || 1)); for (const [x, z] of L) if (hash(x * 1.3, z * 2.1) < keep) { chunk(x, z).grove.push([x, z, .85 + hash(x * 3, z) * .75, hash(x, z) * 6.28]); n++; } C.parkTrees = n; }
    for (const [x, z] of D.trees) { const px = x + at.x, pz = z + at.z; if (road(C, px, pz) > .4 && sea(C, px, pz) > .5) chunk(px, pz).trees.push(px, pz); }
    // LA and Miami have few mapped street trees: palms stand along their wider streets
    if (CITIES[id].line) for (const R of C.roads) if (R.w > 9 && !/motor|trunk|link/.test(R.kind)) { let run = 5; for (let k = 1; k < R.P.length; k++) { const [ax, az] = R.P[k - 1], [bx, bz] = R.P[k], L = Math.hypot(bx - ax, bz - az); for (; run < L; run += 17) for (const s of [-1, 1]) { const x = ax + (bx - ax) * run / L + (bz - az) / L * (R.w / 2 + 1.5) * s, z = az + (bz - az) * run / L - (bx - ax) / L * (R.w / 2 + 1.5) * s; if (road(C, x, z) > 1 && sea(C, x, z) > 1 && hash(x, z) > .3 && !solidAt(C, x, z, 1)) chunk(x, z).trees.push(x, z); } run -= L; } }
    await rest(); await street(C, chunk); await rest(); C.port = await harbour(C, { pause, data: X9, sea: (x, z) => sea(C, x, z), read: (x, z, k) => read(C, x, z, k), hash, mobile }); if (C.port) for (const m of C.port.meshes) { m.matrixAutoUpdate = false; C.group.add(m); } await rest(); await quay(C); await rest();
    const kit = treeKit(CITIES[id].leaf ? leaf : palm, !CITIES[id].leaf), lampGeo = lamp(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const [, s] of stores) { for (const k in KIND) await flush(s, k);
      const many = (geo, mat, list, step, scale, cast, reach) => { const n = list.length / step, m = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { const x = list[i * step], z = list[i * step + 1], k = scale(x, z); m4.compose(v.set(x, 0, z), q4.setFromAxisAngle(Y, step === 3 ? list[i * step + 2] : hash(x, z) * 6.28), sc.set(k, k, k)); m.setMatrixAt(i, m4); } m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.computeBoundingSphere(); m.userData.reach = reach; C.group.add(m); };
      if (s.grove.length) { const G = s.grove, m = new THREE.InstancedMesh(farTree(), farLeaf, G.length); let x0 = 0, z0 = 0; G.forEach(([x, z, k, h], i) => { m4.compose(v.set(x, 0, z), q4.setFromAxisAngle(Y, h), sc.set(k, k, k)); m.setMatrixAt(i, m4); const t = .8 + hash(z, x) * .4; m.setColorAt(i, tint.setRGB(t * (.9 + hash(x, 3) * .25), t, t * .9)); x0 += x / G.length; z0 += z / G.length; }); m.castShadow = !mobile; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'park trees'; m.computeBoundingSphere(); m.userData.reach = mobile ? 240 : 420; C.group.add(m); (C.groves ||= []).push({ x: x0, z: z0, r: Math.max(...G.map(([x, z]) => Math.hypot(x - x0, z - z0))), list: G, base: [[m, 0]], open: true }); }
      if (s.trees.length && kit) for (const [geo, mat] of kit) many(geo, clearLens(mat), s.trees, 2, (x, z) => (CITIES[id].leaf ? .75 : .8) + hash(x * 3, z) * .55, true, mobile ? 260 : 380); if (s.lamps.length) { many(lampGeo, poleMat, s.lamps, 3, () => 1, true, mobile ? 200 : 420); many(bulbGeo, bulbMat, s.lamps, 3, () => 1, false, mobile ? 300 : 900); } await rest(); }
    C.chunkOf = C.facing = null; await chart(C); C.lamps = C.lampPts || []; C.group.updateMatrixWorld(true); await Promise.all(press); pace = pace * .4 + (performance.now() - began) / HEFT[id] * .6; for (let h; h = api.hold?.();) { if (h === 'drop') { cities[id] = C; drop(id); return null; } await new Promise((ok) => setTimeout(ok, 50)); } C.ready = true; C.born = performance.now(); cities[id] = C; net = null; C.doorSites = null; world?.doors?.push(...C.doors); api.onCity(C); if (C.groves) api.nature?.adopt(id, C.groves); rest().then(graph); return C;      // the street map too, before anyone asks the way
  }
  /** footprints first, all at once: parts that stand on each other are one house, and every house gets a number none of its neighbours has */
  function houses(L, wx, wz, C) {
    const at = new Map(), S = 32, cells = (b, pad, f) => { for (let a = Math.floor((b.x0 - pad) / S); a <= Math.floor((b.x1 + pad) / S); a++) for (let c = Math.floor((b.z0 - pad) / S); c <= Math.floor((b.z1 + pad) / S); c++) f(a * 65536 + c); };
    C.blds = L.map((d) => { const P = []; for (let k = 0; k < d[0].length; k += 2) P.push(new THREE.Vector2(wx(d[0][k]), wz(d[0][k + 1]))); const b = { P, h: d[1] / 10, lo: d[2] / 10, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, cx: 0, cz: 0, area: 0, g: null }; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x); b.z0 = Math.min(b.z0, p.y); b.z1 = Math.max(b.z1, p.y); b.cx += p.x / P.length; b.cz += p.y / P.length; b.area += (p.x * q.y - q.x * p.y) / 2; }); b.area = Math.abs(b.area); return b; }); C.blds.forEach((b, i) => { b.i = i; });
    const up = C.blds.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; C.blds.forEach((b, i) => cells(b, 0, (k) => { let l = at.get(k); if (!l) at.set(k, l = []); l.push(i); }));
    C.blds.forEach((b, i) => { for (const j of at.get(Math.floor(b.cx / S) * 65536 + Math.floor(b.cz / S)) || []) { const o = C.blds[j]; if (j !== i && b.cx > o.x0 && b.cx < o.x1 && b.cz > o.z0 && b.cz < o.z1 && within(o.P, b.cx, b.cz)) up[root(i)] = root(j); } });
    const G = new Map(); C.blds.forEach((b, i) => { const r = root(i); let g = G.get(r); if (!g) G.set(r, g = { id: 0, parts: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, h: 0, area: 0 }); g.parts.push(b); b.g = g; for (const k of ['x0', 'z0']) g[k] = Math.min(g[k], b[k]); for (const k of ['x1', 'z1', 'h']) g[k] = Math.max(g[k], b[k]); g.area = Math.max(g.area, b.area); });
    // the map has pieces that hang in the air because what carries them is missing: let those down to the ground (not bridges between towers, and not over a street)
    for (const b of C.blds) { if (b.lo < 2.5 || b.lo > 40) continue; let held = false; for (const j of at.get(Math.floor(b.cx / S) * 65536 + Math.floor(b.cz / S)) || []) { const o = C.blds[j]; if (o !== b && o.lo < b.lo && o.h > b.lo - 2.5 && (within(o.P, b.cx, b.cz) || within(b.P, o.cx, o.cz))) { held = true; break; } } if (!held && road(C, b.cx, b.cz) > 1) b.lo = 0; }
    const near = new Map(); for (const g of G.values()) { const used = new Set(); cells(g, 5, (k) => { for (const o of near.get(k) || []) if (o.x0 < g.x1 + 9 && o.x1 > g.x0 - 9 && o.z0 < g.z1 + 9 && o.z1 > g.z0 - 9) used.add(o.id); }); let n = 1; while (used.has(n) && n < 254) n++; g.id = n; cells(g, 5, (k) => { let l = near.get(k); if (!l) near.set(k, l = []); l.push(g); }); } return [...G.values()];
  }
  // Port Calder's own buildings in these walls: style, seed, floor height, texture
  const SKIN = { glass: [0, .37, 3.8, 1], metal: [0, .37, 3.8, 1], band: [2, .37, 3.6, 1], hotel: [3, .37, 3.2, 1], brick: [1, .37, 3.5, 6] }, dressOf = (b) => (b.st ? { col: colour.setHex(b.col).toArray(), st: b.st } : { col: b.tint || rgb('#c4b8a4'), st: SKIN[b.skin] || [1, .37, 3.5, 1] });
  /** the part of a house above a height as one loose shape, for a top that falls off. Built round its own middle, in the same material */
  function shape(parts, from, ox, oz) {
    const g = store(); num = 0;
    for (const b of parts) { if (b.h < from + 1) continue; const lo = Math.max(from, b.lo), { col, st } = dressOf(b), base = b.lo - from - (b.lo > 3 ? 4.6 : 0), P = b.P.map((p) => new THREE.Vector2(p.x - ox, p.y - oz)), H = b.h - from - base;
      for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; wall(g, p.x, p.y, q.x, q.y, lo - from, b.h - from, base, H, col, st); } roof(g, P, b.h - from, [.2, .195, .185], [-1, .4, 0, 0]); const i0 = g.i.length, n0 = g.n.length; roof(g, P, lo - from + .3, [.24, .22, .2], [-1, .7, 0, 0]); for (let i = i0; i < g.i.length; i += 3) { const t = g.i.a[i]; g.i.a[i] = g.i.a[i + 1]; g.i.a[i + 1] = t; } for (let i = n0 + 1; i < g.n.length; i += 3) g.n.a[i] = -127; }
    return buildGeo(flatten(g));
  }
  const within = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > z) !== (P[j].y > z) && x < (P[j].x - P[i].x) * (z - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
  const edge = (P, x, z) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j].x, az = P[j].y, bx = P[i].x - ax, bz = P[i].y - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1); d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return d; };
  function read(C, x, z, k) { const u = clamp((x - C.x0) / C.M - .5, 0, C.W - 1.001), v = clamp((z - C.z0) / C.M - .5, 0, C.H - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = (j * C.W + i) * 4 + k, F = C.field; return (((F[q] * (1 - a) + F[q + 4] * a) * (1 - b) + (F[q + C.W * 4] * (1 - a) + F[q + C.W * 4 + 4] * a) * b) - 128) / 6; }
  const road = (C, x, z) => read(C, x, z, 0), sea = (C, x, z) => read(C, x, z, 3);
  const nearB = (C, x, z) => C.grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL));
  const solidAt = (C, x, z, r) => { const l = nearB(C, x, z); return !!l && l.some((b) => !b.down && b.lo < 3 && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && (within(b.P, x, z) || edge(b.P, x, z) < r)); };
  // the sea wall: where land meets water, and around the cut edges of the map
  async function quay(C) {
    const g = store(), top = [.36, .345, .32], low = [.10, .105, .09], s = 2, at = (i, j) => (i < 0 || j < 0 || i * s >= C.W || j * s >= C.H ? -1 : (C.field[(j * s * C.W + i * s) * 4 + 3] - 128) / 6), nx = Math.ceil(C.W / s), nz = Math.ceil(C.H / s);
    const side = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az); if (L < .01) return; const k = g.p.length / 3, n = [(bz - az) / L, 0, -(bx - ax) / L]; for (const [y, c] of [[0, top], [-.7, [.22, .21, .19]], [-7, low]]) { g.p.push(ax, y, az, bx, y, bz); g.n.push(...n, ...n); g.c.push(...c, ...c); } for (const o of [0, 2]) g.i.push(k + o, k + o + 1, k + o + 3, k + o, k + o + 3, k + o + 2); };
    // a beach has no wall: wet sand runs on under the water. Every corner looks out to sea by itself, so neighbours share their edges
    const foot = (x, z) => { const e = 3; let dx = sea(C, x - e, z) - sea(C, x + e, z), dz = sea(C, x, z - e) - sea(C, x, z + e); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let n = 0; for (const d of [2.5, 5]) n += read(C, x - dx * d, z - dz * d, 2) < 0 && read(C, x - dx * d, z - dz * d, 1) >= 0; return [dx, dz, x > C.x0 + 4 && x < C.x1 - 4 && z > C.z0 + 4 && z < C.z1 - 4 ? n / 2 : 0]; };
    const SLOPE = [[-5, -.05, [.225, .19, .137]], [-1, -.06, [.225, .19, .137]], [2.2, -.26, [.215, .18, .13]], [6, -.85, [.19, .165, .12]], [15, -3.2, [.12, .12, .10]], [24, -7, low]];
    const beach = (ax, az, bx, bz) => { if (Math.hypot(bx - ax, bz - az) < .01) return false; const A = foot(ax, az), B = foot(bx, bz); if (!A[2] && !B[2]) return false; const k = g.p.length / 3, up = (bx - ax) * (A[1] + B[1]) - (bz - az) * (A[0] + B[0]) < 0; for (const [d, y, c] of SLOPE) { g.p.push(ax + A[0] * d * A[2], y, az + A[1] * d * A[2], bx + B[0] * d * B[2], y, bz + B[1] * d * B[2]); g.n.push(A[0] * .12, .99, A[1] * .12, B[0] * .12, .99, B[1] * .12); g.c.push(...c, ...c); } for (let o = 0; o < SLOPE.length * 2 - 2; o += 2) for (const t of [[0, 1, 3], [0, 3, 2]]) g.i.push(...(up ? t : [t[0], t[2], t[1]]).map((v) => k + o + v)); return true; };
    const X = (i) => clamp(C.x0 + (i * s + .5) * C.M, C.x0, C.x1), Zz = (j) => clamp(C.z0 + (j * s + .5) * C.M, C.z0, C.z1), mix = (a, b, p, q) => { const t = clamp(a / (a - b), 0, 1); return p + (q - p) * t; };
    for (let j = -1; j < nz; j++) { await pause(); for (let i = -1; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), k = (a > 0) | (b > 0) << 1 | (c > 0) << 2 | (d > 0) << 3; if (!k || k === 15) continue; const x0 = X(i), x1 = X(i + 1), z0 = Zz(j), z1 = Zz(j + 1), n = [mix(a, b, x0, x1), z0], e = [x1, mix(b, c, z0, z1)], so = [mix(d, c, x0, x1), z1], w = [x0, mix(a, d, z0, z1)], S = { 1: [n, w], 2: [e, n], 3: [e, w], 4: [so, e], 5: [n, w, so, e], 6: [so, n], 7: [so, w], 8: [w, so], 9: [n, so], 10: [e, n, w, so], 11: [e, so], 12: [w, e], 13: [n, e], 14: [w, n] }[k]; for (let q = 0; q < S.length; q += 2) if (!beach(...S[q], ...S[q + 1])) { side(...S[q], ...S[q + 1]); side(...S[q + 1], ...S[q]); } } }
    const m = meshOf(g, quayMat, false); m.name = 'metro quay'; C.group.add(m);
  }
  /* the same city seen from above, for the phone and the round map */
  async function chart(C) {
    const cv = document.createElement('canvas'); cv.width = C.W; cv.height = C.H; const g = cv.getContext('2d'), im = g.createImageData(C.W, C.H), F = C.field, D = im.data;
    for (let i = 0; i < C.W * C.H; i++) { if (i % 20000 === 0) await pause(); const o = i * 4, c = F[o + 3] < 128 ? [38, 78, 92] : F[o] < 129 ? [104, 106, 110] : F[o + 1] < 128 ? [62, 84, 56] : F[o + 2] < 128 ? [176, 154, 112] : [58, 57, 54]; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255; }
    g.putImageData(im, 0, 0); await rest(); g.setTransform(1 / C.M, 0, 0, 1 / C.M, -C.x0 / C.M, -C.z0 / C.M);
    let n = 0; for (const b of C.blds) { if (++n % 100 === 0) await pause(); const v = Math.round(30 + Math.min(1, b.h / 180) * 46); g.fillStyle = `rgb(${v},${v},${v + 3})`; g.beginPath(); b.P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.fill(); } C.plan = cv;
  }
  /* one street graph for all the cities and the bridges between them */
  let net = null, netFor = 0;
  function graph() {
    const n = list().length; if (net && netFor === n) return net; netFor = n; const N = [], at = new Map(), node = (x, z) => { const k = Math.round(x * 2) + ',' + Math.round(z * 2); let i = at.get(k); if (i === undefined) { at.set(k, i = N.length); N.push({ x, z, to: [] }); } return i; }, tie = (a, b, w) => { const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z) * w; N[a].to.push([b, d]); N[b].to.push([a, d]); };
    for (const C of list()) for (const R of C.roads) { const w = R.kind === 'pedestrian' ? 4 : R.w < 6 ? 2 : /motor|trunk/.test(R.kind) ? .8 : 1; const inn = ([x, z]) => x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1; for (let i = 1; i < R.P.length; i++) if (inn(R.P[i - 1]) && inn(R.P[i])) tie(node(...R.P[i - 1]), node(...R.P[i]), w); }
    // only the connected streets of each city count: a cut-off alley at the edge of the map is no way anywhere
    const part = new Int32Array(N.length).fill(-1), size = []; for (let i = 0; i < N.length; i++) { if (part[i] >= 0) continue; const s = [i]; part[i] = size.length; let c = 0; while (s.length) { const j = s.pop(); c++; for (const [q] of N[j].to) if (part[q] < 0) { part[q] = size.length; s.push(q); } } size.push(c); }
    const best = {}; for (let i = 0; i < N.length; i++) { const C = siteAt(N[i].x, N[i].z); if (C && !(size[part[i]] <= size[best[C.id]])) best[C.id] = part[i]; } const good = new Set(Object.values(best)); for (let i = 0; i < N.length; i++) N[i].on = good.has(part[i]);
    // pieces the map file cut apart (a causeway, a freeway) are joined where they come closest
    const loose = new Map(); for (let i = 0; i < N.length; i++) if (!N[i].on && size[part[i]] > 11) { if (!loose.has(part[i])) loose.set(part[i], []); loose.get(part[i]).push(i); }
    for (const L of loose.values()) { let bd = 90 * 90, a = -1, b = -1; const x0 = Math.min(...L.map((i) => N[i].x)) - 90, x1 = Math.max(...L.map((i) => N[i].x)) + 90; for (let j = 0; j < N.length; j++) { const q = N[j]; if (!good.has(part[j]) || q.x < x0 || q.x > x1) continue; for (const i of L) { const d = (N[i].x - q.x) ** 2 + (N[i].z - q.z) ** 2; if (d < bd) { bd = d; a = i; b = j; } } } if (a >= 0) { tie(a, b, 1.2); for (const i of L) N[i].on = true; } }
    const street = N.length; for (const d of DECKS) { const a = node(d.x0, d.z0), b = node(d.x1, d.z1); tie(a, b, 1); for (const q of [a, b]) { const own = siteAt(N[q].x, N[q].z); let best = -1, bd = 1500; if (own) for (let i = 0; i < street; i++) { if (siteAt(N[i].x, N[i].z) !== own) continue; const e = Math.hypot(N[i].x - N[q].x, N[i].z - N[q].z); if (e < bd && N[i].on) { bd = e; best = i; } } N[q].on = true; if (best >= 0) tie(q, best, 1); } }
    return net = N;
  }
  function route(x0, z0, x1, z1) {
    const N = graph(), near = (x, z) => { let b = -1, bd = 1e9; for (let i = 0; i < N.length; i++) { const d = (N[i].x - x) ** 2 + (N[i].z - z) ** 2; if (d < bd && N[i].on) { bd = d; b = i; } } return b; }, a = near(x0, z0), b = near(x1, z1); if (a < 0) return [];
    const G = new Float64Array(N.length).fill(1e12), from = new Int32Array(N.length).fill(-1), heap = [[0, a]], T = N[b]; G[a] = 0;
    const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; }, pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return r; };
    while (heap.length) { const [, i] = pop(); if (i === b) break; for (const [j, d] of N[i].to) { const g = G[i] + d; if (g < G[j] - 1e-6) { G[j] = g; from[j] = i; push([g + Math.hypot(N[j].x - T.x, N[j].z - T.z) * .8, j]); } } }
    if (from[b] < 0 && a !== b) return []; const out = []; for (let i = b; i >= 0; i = from[i]) out.push({ x: N[i].x, z: N[i].z }); return out.reverse();
  }
  function lamp() { const parts = [new THREE.CylinderGeometry(.06, .10, 8.2, 8).translate(0, 4.1, 0), new THREE.CylinderGeometry(.17, .2, .9, 8).translate(0, .45, 0), new THREE.CylinderGeometry(.04, .05, 2.4, 6).rotateX(Math.PI / 2 - .12).translate(0, 8.3, 1.1), new THREE.BoxGeometry(.3, .12, .75).translate(0, 8.42, 2.4)]; return join(parts); }
  function join(L) { const g = new THREE.BufferGeometry(), P = [], N = [], I = []; for (const q of L) { const k = P.length / 3; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (const i of q.index.array) I.push(i + k); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; }
  function treeKit(src) { return src; }

  /* --------------------------------------------------------------- bridges */
  const lerp3 = (a, b, t, k) => a + (b - a) * (t * k + t * t * (1 - k));
  function bridges() {
    const g = store(), p = store();
    for (const d of DECKS) { const n = 40, dx = (d.x1 - d.x0) / d.L, dz = (d.z1 - d.z0) / d.L, nx = dz, nz = -dx, y = (t) => d.y0 + (d.y1 - d.y0) * t + d.rise * (1 - Math.cos(t * Math.PI * 2)) / 2, at = (t, o) => [d.x0 + (d.x1 - d.x0) * t + nx * o, d.z0 + (d.z1 - d.z0) * t + nz * o];
      const quad = (S, A, ya, B, yb, C2, yc, D2, yd, col) => { const k = S.p.length / 3, u = new THREE.Vector3(B[0] - A[0], yb - ya, B[1] - A[1]), v = new THREE.Vector3(D2[0] - A[0], yd - ya, D2[1] - A[1]), N = v.cross(u).normalize(); S.p.push(A[0], ya, A[1], B[0], yb, B[1], C2[0], yc, C2[1], D2[0], yd, D2[1]); for (let i = 0; i < 4; i++) { S.n.push(N.x, N.y, N.z); S.c.push(...col); } S.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }, h = d.w / 2;
      for (let i = 0; i < n; i++) { const t = i / n, s = (i + 1) / n, a = y(t) + .02, b = y(s) + .02, dark = [.085, .083, .08], con = [.34, .33, .31]; quad(g, at(t, h), a, at(s, h), b, at(s, -h), b, at(t, -h), a, dark); quad(g, at(t, -h), a - 1.5, at(s, -h), b - 1.5, at(s, h), b - 1.5, at(t, h), a - 1.5, con.map((v) => v * .6));
        for (const e of [-1, 1]) { const o = h * e, q = (h - .35) * e, F = (A, ya, B, yb, C2, yc, D2, yd) => (e > 0 ? quad(g, A, ya, B, yb, C2, yc, D2, yd, con) : quad(g, D2, yd, C2, yc, B, yb, A, ya, con)); F(at(t, o), a - 1.5, at(s, o), b - 1.5, at(s, o), b + 1, at(t, o), a + 1); F(at(t, o), a + 1, at(s, o), b + 1, at(s, q), b + 1, at(t, q), a + 1); F(at(t, q), a + 1, at(s, q), b + 1, at(s, q), b, at(t, q), a); }
        for (const o of [-.14, .14]) quad(p, at(t, o + .06), a + .02, at(s, o + .06), b + .02, at(s, o - .06), b + .02, at(t, o - .06), a + .02, [.60, .42, .08]); for (const o of [-h + 1, h - 1]) quad(p, at(t, o + .07), a + .02, at(s, o + .07), b + .02, at(s, o - .07), b + .02, at(t, o - .07), a + .02, [.62, .61, .57]); if (i % 2) for (const o of [-h / 2, h / 2]) quad(p, at(t, o + .07), a + .02, at((t + s) / 2, o + .07), (a + b) / 2 + .02, at((t + s) / 2, o - .07), (a + b) / 2 + .02, at(t, o - .07), a + .02, [.62, .61, .57]);
        if (i % 5 === 2) for (const o of [-h * .55, h * .55]) { const c = at(t, o), r = 1.1; for (let k = 0; k < 8; k++) { const A = [c[0] + Math.cos(k * .7854) * r, c[1] + Math.sin(k * .7854) * r], B = [c[0] + Math.cos(k * .7854 + .7854) * r, c[1] + Math.sin(k * .7854 + .7854) * r]; quad(g, A, -8, B, -8, B, a - 1.4, A, a - 1.4, con.map((v) => v * .8)); } } } }
    // towers and cables: granite with pointed arches toward New York, slim white pylons toward the airfield and Los Angeles
    DECKS.slice(0, 3).forEach((d, di) => { const dx = (d.x1 - d.x0) / d.L, dz = (d.z1 - d.z0) / d.L, r = Math.atan2(dx, dz), Y = (t) => d.y0 + (d.y1 - d.y0) * t + d.rise * (1 - Math.cos(t * Math.PI * 2)) / 2, P = (t, o) => [d.x0 + (d.x1 - d.x0) * t + dz * o, d.z0 + (d.z1 - d.z0) * t - dx * o], stone = [.36, .29, .22], white = [.62, .62, .60], H = di === 1 ? 52 : 44, T = [.27, .73], hw = d.w / 2 + 1.3;
      const rod = (A, B, w, c) => { const l = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1e-3, up = [0, w, 0], sd = [(B[2] - A[2]) / l * w, 0, -(B[0] - A[0]) / l * w]; for (const [e, n] of [[up, [sd[0] / w, 0, sd[2] / w]], [sd, [0, 1, 0]]]) for (const f of [1, -1]) { const k = g.p.length / 3; for (const [Q, m] of [[A, -f], [B, -f], [B, f], [A, f]]) { g.p.push(Q[0] + e[0] * m, Q[1] + e[1] * m, Q[2] + e[2] * m); g.n.push(n[0] * f, n[1] * f, n[2] * f); g.c.push(...c); } g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } };
      for (const t of T) { if (di === 1) { for (const o of [-hw - 1, 0, hw + 1]) { if (o === 0) { const [x, z] = P(t, 0); bit(g, x, Y(t) + 7, z, 2.6, H - 9 - Y(t) + 3, 5.4, r, stone); continue; } const [x, z] = P(t, o); bit(g, x, -8, z, 3.6, H + 8, 6.4, r, stone); bit(g, x, H - 14, z, 4.2, 1, 7, r, stone.map((v) => v * 1.15)); } for (const o of [-1, 1]) for (let i = 0; i < 9; i++) { const u = i / 9, w = (hw - .3) * .5 * (1 - Math.sqrt(1 - u * u)) + .3; for (const e of [-1, 1]) { const [x, z] = P(t, o * (hw + .4) / 2 + e * ((hw - .4) / 2 - w / 2)); bit(g, x, Y(t) + 15 + i * 1.7, z, w, 1.72, 5.2, r, stone.map((v) => v * .95)); } } const [x, z] = P(t, 0); bit(g, x, H - 6, z, hw * 2 + 5.6, 6, 6.2, r, stone); bit(g, x, H, z, hw * 2 + 7, 1.4, 7.4, r, stone.map((v) => v * 1.15)); }
        else for (const o of [-hw, hw]) { const [x, z] = P(t, o); bit(g, x, -8, z, 1.7, H + 8, 2.6, r, white); if (o > 0) { const [a, b] = P(t, 0); bit(g, a, H * .72, b, hw * 2, 1.6, 1.8, r, white); } } }
      const N2 = 44; for (const o of [-hw + .4, hw - .4]) { const cy = (t) => { if (t < T[0]) return lerp3(Y(0) + 1.2, H - 1, t / T[0], .55); if (t > T[1]) return lerp3(Y(1) + 1.2, H - 1, (1 - t) / (1 - T[1]), .55); const u = (t - .5) / (T[1] - .5); return Y(.5) + 4 + (H - 1 - Y(.5) - 4) * u * u; }; for (let i = 0; i < N2; i++) { const a = i / N2, b = (i + 1) / N2, A = P(a, o), B = P(b, o); rod([A[0], cy(a), A[1]], [B[0], cy(b), B[1]], .17, di === 1 ? [.12, .12, .12] : white); if (i) rod([A[0], Y(a) + 1, A[1]], [A[0] + .01, cy(a), A[1] + .01], .045, di === 1 ? [.14, .14, .14] : white); } } });
    for (const [s, m, c] of [[g, quayMat, true], [p, paintMat, false]]) { const o = meshOf(s, m, c); o.name = 'metro bridge'; group.add(o); o.updateMatrixWorld(); }
  }
  bridges();

  /* --------------------------------------------------------------- what the rest of the game asks */
  const list = () => Object.values(cities), siteAt = (x, z) => { if (z < 700) return null; for (const id in cities) { const C = cities[id]; if (x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1) return C; } return null; };
  function deckAt(x, z, pad = 0) { for (const d of DECKS) { const dx = (d.x1 - d.x0) / d.L, dz = (d.z1 - d.z0) / d.L, t = ((x - d.x0) * dx + (z - d.z0) * dz) / d.L, o = (x - d.x0) * dz - (z - d.z0) * dx; if (t >= 0 && t <= 1 && Math.abs(o) <= d.w / 2 + pad) return { d, t, o, nx: dz, nz: -dx, y: d.y0 + (d.y1 - d.y0) * t + d.rise * (1 - Math.cos(t * Math.PI * 2)) / 2 }; } return null; }
  const hit = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
  /** wrap the first city's answers so every module sees one continuous world */
  let world = null;
  function join2(city) {
    world = city;
    const was = { heightAt: city.heightAt, resolveCircle: city.resolveCircle, surfaceAt: city.surfaceAt, isWater: city.isWater, districtAt: city.districtAt, lowAt: city.lowAt, roofAt: city.roofAt, waveAt: city.waveAt };
    const height = (x, z) => { const y = level(x, z); return api.heap ? Math.max(y, api.heap(x, z)) : y; }, level = (x, z) => { if (z < 570) return was.heightAt(x, z); const k = deckAt(x, z); if (k) return k.y; const C = siteAt(x, z); if (C) return sea(C, x, z) > 0 || C.port?.on(x, z) ? 0 : -9; const O = z > 700 && plainAt(x, z); return O ? (sea(O, x, z) > 0 ? 0 : -9) : was.heightAt(x, z); };
    Object.assign(city, {
      /** inside a building at this height? the nearest way out: { x, z, d: metres to it, up: metres to the roof }, or null when nothing is around you */
      wayOut(x, z, y) { const solid = (a, b) => { const r = city.roofAt(a, b); return r > 2.5 && y < r - 1.8; }; if (!solid(x, z)) return null; const up = city.roofAt(x, z) - y; for (let r = 1; r < 140; r += r < 12 ? 1 : 3) for (let i = 0; i < 16; i++) { const a = i * .3927, s = Math.sin(a), c = Math.cos(a); if (!solid(x + s * r, z + c * r) && !solid(x + s * (r + .8), z + c * (r + .8))) return { x: x + s * (r + .6), z: z + c * (r + .6), d: r + .6, up }; } return { x, z, d: 1e9, up }; },
      heightAt: height, isWater: (x, z) => (z < 570 ? was.isWater(x, z) : height(x, z) < -.6),
      surfaceAt(x, z) { if (z < 570) return was.surfaceAt(x, z); if (deckAt(x, z)) return 'asphalt'; const C = siteAt(x, z) || (z > 700 && plainAt(x, z)); if (!C) return was.surfaceAt(x, z); if (sea(C, x, z) <= 0) return C.port?.on(x, z) ? 'stone' : 'water'; return road(C, x, z) < 0 ? 'asphalt' : read(C, x, z, 1) < 0 ? 'grass' : read(C, x, z, 2) < 0 ? 'sand' : 'stone'; },
      districtAt(x, z) { const C = siteAt(x, z) || (z > 700 && plainAt(x, z)); return C ? C.name : deckAt(x, z) ? 'Gulf Bridge' : was.districtAt(x, z); }, lowAt: (x, z) => (siteAt(x, z) ? 0 : was.lowAt(x, z)),
      roofAt(x, z) { const C = siteAt(x, z); if (!C) { const y = was.roofAt(x, z); return api.lid ? Math.min(y, api.lid(x, z)) : y; } const l = nearB(C, x, z); let y = 0; if (l) for (const b of l) if ((b.top ?? b.h) > y && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && within(b.P, x, z)) y = b.top ?? b.h; return y > 0 && api.lid ? Math.min(y, api.lid(x, z)) : y; },
      resolveCircle(x, z, r) {
        if (z < 570) return was.resolveCircle(x, z, r); const k = deckAt(x, z, 1.2);
        if (k && k.t > .012 && k.t < .988) { const lim = k.d.w / 2 - .4 - r; hit.hit = Math.abs(k.o) > lim; const s = Math.sign(k.o); hit.nx = -s * k.nx; hit.nz = -s * k.nz; const m = hit.hit ? Math.abs(k.o) - lim : 0; hit.x = x + hit.nx * m; hit.z = z + hit.nz * m; if (!hit.hit) hit.nx = hit.nz = 0; return hit; }
        const C = siteAt(x, z); if (!C) return was.resolveCircle(x, z, r); hit.x = x; hit.z = z; hit.hit = false; hit.nx = hit.nz = 0;
        for (let pass = 0; pass < 2; pass++) { let any = false; const seen = new Set(); for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const l = nearB(C, hit.x + ox, hit.z + oz); if (l) for (const b of l) seen.add(b); }
          for (const b of seen) { if (b.down || b.lo > 2.6 || hit.x < b.x0 - r || hit.x > b.x1 + r || hit.z < b.z0 - r || hit.z > b.z1 + r) continue; const P = b.P; let bd = 1e9, qx = 0, qz = 0, ex = 0, ez = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j].x, az = P[j].y, dx = P[i].x - ax, dz = P[i].y - az, L2 = dx * dx + dz * dz; if (L2 < 1e-6) continue; const t = clamp(((hit.x - ax) * dx + (hit.z - az) * dz) / L2, 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(hit.x - px, hit.z - pz); if (d < bd) { bd = d; qx = px; qz = pz; const L = Math.sqrt(L2); ex = dz / L; ez = -dx / L; } }
            const inn = within(P, hit.x, hit.z); if (!inn && bd >= r) continue; let nx = ex, nz = ez; if (!inn && bd > 1e-4) { nx = (hit.x - qx) / bd; nz = (hit.z - qz) / bd; } hit.x = qx + nx * (r + .001); hit.z = qz + nz * (r + .001); hit.nx = nx; hit.nz = nz; hit.hit = any = true; }
          if (!any) break; }
        const M = C.port?.near(hit.x, hit.z); if (M) for (const m of M) { const dx = hit.x - m.x, dz = hit.z - m.z, d = Math.hypot(dx, dz); if (d < m.r + r && d > .01 && !C.port.on(x, z)) { hit.nx = dx / d; hit.nz = dz / d; hit.x = m.x + hit.nx * (m.r + r); hit.z = m.z + hit.nz * (m.r + r); hit.hit = true; } }      // boats at their moorings
        return hit; },
    });
  }
  /** a spot in the middle of a real street, facing along it */
  function streetNear(x, z, far = 400, wide = 8) { let best = null, bd = far; for (const C of list()) for (const R of C.roads) { if (R.w < wide || /motor|trunk|link|pedestrian|service/.test(R.kind)) continue; for (let k = 1; k < R.P.length; k++) { const [ax, az] = R.P[k - 1], [bx, bz] = R.P[k], L = Math.hypot(bx - ax, bz - az); if (L < 12) continue; const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (L * L), .2, .8), px = ax + (bx - ax) * t, pz = az + (bz - az) * t, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { x: px, z: pz, h: Math.atan2(bx - ax, bz - az), road: R.name, w: R.w, city: C.id }; } } } return best; }
  /** the name of the street you are on ('' in a park, on the water or between cities), for the display. Cheap: looks at the few pieces of road around you */
  function streetName(x, z) { const C = siteAt(x, z); if (!C?.segs) return ''; let b = '', bd = 1e9; const X = Math.floor(x / 30), Z = Math.floor(z / 30), look = (i, j, most) => { for (const s of C.segs.get(i * 65536 + j) || []) { if (!s.r.name) continue; const t = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 0, s.L), d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t) - s.r.w / 2; if (d < bd && d < most) { bd = d; b = s.r.name; } } };
    look(X, Z, 9); if (!b) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) look(X + i, Z + j, 30); return C.english[b] || b; }      // on a square or a quay: the nearest street
  const HALF = { nyc: [1010, 1221], miami: [1005, 1276], la: [1015, 1110], london: [1975, 999], dubai: [1310, 1221], singapore: [1280, 1221], hongkong: [1494, 1332], bangalore: [1411, 1110], midtown: [1181, 1332], beach: [928, 1554] };
  // how much there is to build in each (megabytes of map), and how long a megabyte takes on this device, learned from every city built
  const HEFT = { nyc: 1.51, miami: .75, la: .89, london: 2.32, dubai: 1.34, singapore: 1.32, hongkong: 1.45, bangalore: 1.58, midtown: 1.18, beach: .72 }; let pace = 2000;
  const gapTo = (id, x, z) => Math.hypot(Math.max(0, Math.abs(x - SITES[id].x) - HALF[id][0]), Math.max(0, Math.abs(z - SITES[id].z) - HALF[id][1]));
  /** everything a city holds goes back: shapes, pictures, doors. It is built again when you return */
  function drop(id) {
    const C = cities[id]; if (!C || C.parts.some((p) => p.busy)) return false; const own = new Set([marks.mat, wallMat, paintMat, nearMat, quayMat, poleMat, bulbMat]); for (const set of twins) for (const m of set) if (m) own.add(m);
    group.remove(C.group); C.group.traverse((o) => { if (o.isInstancedMesh) { o.dispose(); if (o.name === 'metro boats') o.geometry.dispose(); return; } if (o.geometry) o.geometry.dispose(); const m = o.material; if (m && !own.has(m) && (o.name === 'metro ground' || m.map?.isCanvasTexture)) { m.map?.dispose(); m.dispose(); } });
    api.nature?.leave(id); C.ground?.dispose(); if (world?.doors) for (const d of C.doors || []) { const i = world.doors.indexOf(d); if (i >= 0) world.doors.splice(i, 1); }
    C.gone = true; close.drop(C); C.parts.length = 0; delete cities[id]; if (under[id]) under[id].covered = false; delete asked[id]; net = null; signs.forget(); api.onDrop(id, C); return true;
  }
  let queue = Promise.resolve(); const asked = {};
  const load = (id) => (asked[id] ||= (queue = queue.then(() => build(id)).catch((e) => { console.error('metro', id, e.stack || e); return null; })));
  /** one of everything a city brings that Port Calder has not, to be drawn once behind the loading screen; take it away again after (the ground's material stays: with it would go its shader) */
  function samples() {
    const S = new THREE.Group(), t = new THREE.DataTexture(new Uint8Array([200, 200, 200, 200]), 1, 1); t.needsUpdate = true; const put = (m, cast) => { m.castShadow = cast; m.receiveShadow = true; S.add(m); return m; }, one = (geo, mat, cast) => { const m = put(new THREE.InstancedMesh(geo, mat, 1), cast); m.setMatrixAt(0, new THREE.Matrix4()); };
    const land = put(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), surface('ground', LAND, { ...sharedG, uG: { value: t } })), false); for (const kit of [leaf, palm]) for (const [geo, mat] of kit || []) one(geo, clearLens(mat), true); const post = lamp(); one(post, poleMat, true); one(bulbGeo, bulbMat, false); signs.ready(); const near = close.samples(); S.add(...near.L);
    group.add(S); return () => { group.remove(S); near.free(); S.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); land.geometry.dispose(); t.dispose(); post.dispose(); };
  }
  /* the land of every city at an eighth of the detail, there from the first moment: seen, and solid, so nobody can arrive before the ground does */
  const under = {}; const outlined = gunzip('./assets/metro/outline.bin').then((raw) => {
    const len = new DataView(raw.buffer).getUint32(0, true), D = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len)));
    for (const id in D) { if (!SITES[id]) continue; const q = D[id], at = SITES[id], [X, Z] = q.half, o = 4 + len + q.at, field = raw.slice(o, o + q.w * q.h * 4), tex = new THREE.DataTexture(field, q.w, q.h); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
      const g = new THREE.PlaneGeometry(2 * X, 2 * Z).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * q.fit[0], (1 - uv.getY(i)) * q.fit[1]); g.translate(at.x, 0, at.z); const land = new THREE.Mesh(g, surface('ground', LAND, { ...sharedG, uG: { value: tex } })); land.receiveShadow = true; land.matrixAutoUpdate = false; land.name = 'metro outline'; land.visible = false; group.add(land);
      under[id] = { W: q.w, H: q.h, M: q.m, field, x0: at.x - X, x1: at.x + X, z0: at.z - Z, z1: at.z + Z, land, covered: false, name: at.name }; }
  }).catch((e) => console.error('outline', e));
  const plainAt = (x, z) => { for (const id in under) { const O = under[id]; if (x > O.x0 && x < O.x1 && z > O.z0 && z < O.z1) return O; } return null; };
  let tick = 0;
  /* blocks open as you come near and close behind you, one or two at a time */
  let opening = 0; const away = (p, x, z) => Math.hypot(p.q.c[0] - x, p.q.c[2] - z) - p.q.r;
  function show(C, p) { if (p.mesh || p.busy) return p.busy; opening++; return p.busy = (p.q.box ? openBoxes : unpack)(p.q).then((g) => { const m = p.mesh = finish(g, p.mat, p.cast); m.name = 'metro ' + p.k; m.updateMatrixWorld(true); C.group.add(m); if (p.shell) p.shell.visible = false; api.onShow(m); }).catch((e) => console.error('metro part', e)).finally(() => { opening--; p.busy = false; }); }
  function hide(C, p) { C.group.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh = null; if (p.shell) p.shell.visible = true; }
  /** everything near a spot, now: for arriving somewhere at once */
  const settle = (x, z) => Promise.all(list().flatMap((C) => C.parts.filter((p) => !p.mesh && away(p, x, z) < p.reach).map((p) => show(C, p))));
  function stream(cam) {
    const high = Math.max(0, cam.y - 120); let best = null, bd = 1e9, bc = null;
    for (const id in cities) { const C = cities[id]; for (const p of C.parts) { const d = away(p, cam.x, cam.z) + (p.k === 'near' ? high * 2 : high * .5); if (p.mesh) { if (d > p.reach + 90) hide(C, p); else p.mesh.visible = d < p.reach + (p.k === 'wall' ? 90 : 0); } else if (!p.busy && d < p.reach + 40 && d - (p.k === 'wall' ? 60 : 0) < bd) { bd = d - (p.k === 'wall' ? 60 : 0); best = p; bc = C; } } }
    if (best && opening < 2) show(bc, best);
  }
  function update(cam) {
    if (tick % 4 === 1) stream(cam); if (tick % 4 === 3) close.update(cities, cam, performance.now()); if (tick % 12 === 5) signs.update(cities, cam.x, cam.z, cam.y); if (tick % 24 === 7) steam.choose(cities, cam.x, cam.z); steam.update(cam, performance.now() / 1000); if (tick++ % 12) return; const y = cam.y;
    for (const id in under) { const O = under[id]; O.land.visible = !O.covered && Math.hypot(Math.max(O.x0 - cam.x, 0, cam.x - O.x1), Math.max(O.z0 - cam.z, 0, cam.z - O.z1)) < scene.fog.far + 120; }
    for (const id in cities) { const C = cities[id], dx = Math.max(C.x0 - cam.x, 0, cam.x - C.x1), dz = Math.max(C.z0 - cam.z, 0, cam.z - C.z1), d = Math.hypot(dx, dz); C.group.visible = d < scene.fog.far + 120; if (!C.group.visible) continue; for (const o of C.group.children) { const R = o.userData.reach; if (R) { if (o.userData.at) { o.visible = Math.hypot(o.userData.at[0] - cam.x, o.userData.at[1] - cam.z) < R; continue; } const s = o.boundingSphere || o.geometry.boundingSphere; o.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < R && y < R * 1.2; } } }
  }
  const api = { /** 'wait' while there is no room yet for a city that is done, 'drop' when it is not needed after all */ hold: null, heap: null, lid: null, onShow() {}, twins, wallMat, shape, dressOf, cellOf: (x, z) => { const C = siteAt(x, z); return C && nearB(C, x, z); }, get night() { return shared.uNight.value; }, within, onCity() {}, onDrop() {}, setNight(n) { shared.uNight.value = n; bulbMat.emissiveIntensity = .15 + n * 9; }, group, cities, close, route, graph, load, settle, /** the city you are heading for is built, one far behind you is let go. keep: how far away that is */ near(x, z, keep = 1500) {
    let last = null; for (const id in cities) if (!last || cities[id].born > cities[last].born) last = id;
    for (const id in cities) if (gapTo(id, x, z) > keep && (id !== last || performance.now() - cities[id].born > 25000)) drop(id);      // just built: you may be on your way there
    if (z > 420) for (const id in SITES) if (!asked[id] && gapTo(id, x, z) < 900) { load(id); return id; } return null; }, /** a city that belongs within sight of here but is not built or asked for yet */ outlined, wants(x, z, within = 900) { if (z > 420) for (const id in SITES) if (!asked[id] && gapTo(id, x, z) < within) return id; return null; }, drop, samples, ahead, /** how long a city takes to build here, ms */ takes: (id) => HEFT[id] * pace, /** every city not asked for yet within reach of a spot, with its distance */ missing(x, z, within) { const L = []; if (z > 420) for (const id in SITES) if (!asked[id]) { const d = gapTo(id, x, z); if (d < within) L.push([id, d]); } return L; }, loadAll: () => Promise.all(['nyc', 'miami', 'la'].map(load)), join: join2, update, streetNear, streetName, /** every corner with a street sign */ signs: (id) => cities[id]?.corners || [], docks: (id) => cities[id]?.port?.spots || [], siteAt, deckAt, decks: DECKS, set kit(k) { leaf = k.leaf; palm = k.palm; } };
  return api;
}
