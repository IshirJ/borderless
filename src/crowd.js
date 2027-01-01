// CROWD - thousands of light people for the race island. assets/crowd.bin (tools/build-crowd.mjs) holds six real bodies thinned to about 1000 and 230 triangles
// and the movements they know, written down as joints. Everything they do is worked out on the graphics chip: each person is 44 bytes that only change when
// somebody else comes near. Who is drawn: the nearest few hundred; past `reach` the painted rows of the stands take over (racebuild.js).
import * as THREE from 'three';
import { bytes } from './bytes.js';

const TUNE = { near: [100, 34], nearPhone: [70, 22], far: 1000, farPhone: 620, reach: 130, reachPhone: 110, cell: 32, every: .16 };
const CLIPS = ['idle', 'walk', 'talk', 'listen', 'phone', 'sit', 'sitclap', 'cheer', 'clap', 'wave', 'film', 'flag', 'work'], NO = Object.fromEntries(CLIPS.map((n, i) => [n, i]));
const TOPS = ['#c23b28', '#e8e2d4', '#24506e', '#e2a52a', '#2c2f33', '#7c9a86', '#d77b57', '#f4f1ea', '#5b3a56', '#1f6b62', '#8fb4c9', '#b8433a', '#3c4a6b', '#d9c7a0', '#45603f', '#111316'], LEGS = ['#2b3444', '#1c1e22', '#3d5068', '#6b6254', '#a8977a', '#454a50', '#7d8894', '#23303f'];
const C = new THREE.Color(), dye = (h) => { C.set(h); return [C.r, C.g, C.b].map((v) => Math.round(Math.sqrt(v) * 255)); }, TOP = TOPS.map(dye), LEG = LEGS.map(dye);

const VERT = (far) => `
  attribute vec4 iP, iG, iL, iM; attribute vec4 aB, aC; uniform highp sampler2D uPose; uniform vec4 uClip[${CLIPS.length}]; uniform vec4 uMe; uniform vec2 uT; uniform float uPush; uniform vec4 uBody; varying vec3 vDye; varying float vWarm;
  mat3x4 joint(int k, int r){ return mat3x4(texelFetch(uPose,ivec2(k*3,r),0),texelFetch(uPose,ivec2(k*3+1,r),0),texelFetch(uPose,ivec2(k*3+2,r),0)); }
  mat3x4 skin(int r){ mat3x4 m=joint(int(aB.x*255.+.5),r)*aB.z; if(aB.z<.995) m+=joint(int(aB.y*255.+.5),r)*(1.-aB.z); return m; }
  mat3x4 clip(float id, float t){ vec4 c=uClip[int(id+.5)]; float f=c.w>.5?fract(t)*c.y:(1.-abs(fract(t*.5)*2.-1.))*(c.y-1.), a=floor(f); int r=int(c.x+uBody.x+.5);
    ${far ? 'return skin(r+int(min(a,c.y-1.)));' : 'float b=c.w>.5?mod(a+1.,c.y):min(a+1.,c.y-1.); return skin(r+int(a))*(1.-(f-a))+skin(r+int(b))*(f-a);'} }
  void person(inout vec3 P, inout vec3 N){
    vec4 me=iP; float kind=iL.w*255., wild=iM.w*255., e=0., L=length(iG.xy), t, h=me.w, r=iG.w; vec4 c; vec3 at=me.xyz;
    if(iG.z>0.){ float s=mod(uT.x*iG.z+r*2.*L,2.*L); vec2 d=iG.xy/L; at.xz+=d*(s<L?s:2.*L-s); h=atan(d.x,d.y)+3.14159*(smoothstep(L-.5,L+.5,s)+smoothstep(2.*L-.5,2.*L,s)); t=uT.x*iG.z/uBody.z+r*7.; }
    else { c=uClip[int(kind+.5)]; t=uT.x/c.z*(.88+.24*r)+r*13.; }
    mat3x4 m=clip(kind,t);
    if(wild>.5){ vec2 q=uMe.xz-at.xz; float far=length(q), R=uMe.w*(.55+.9*r); e=max(R>0.?1.-smoothstep(R*.72,R,far):0.,smoothstep(r*.8,r*.8+.15,uT.y)*step(far,220.)); if(e>.002){ vec4 c2=uClip[int(wild+.5)]; m=m*(1.-e)+clip(wild,uT.x/c2.z*(.85+.3*r)+r*5.)*e; float a=atan(q.x,q.y)-h; a=atan(sin(a),cos(a)); h+=clamp(a,-.75,.75)*e; if(kind>4.5&&kind<6.5) at.xz+=vec2(sin(iP.w),cos(iP.w))*.26*e; } }
    // nobody is run over: they get out of the way of whatever you drive
    if(uPush>0.&&(kind<4.5||kind>6.5)){ vec2 q=at.xz-uMe.xz; float d=length(q); if(d<uPush&&abs(at.y-uMe.y)<3.) at.xz+=q/max(d,.01)*(uPush-d)*smoothstep(0.,.8,uPush-d+.4); }
    vec4 p=vec4(P,1.); P=vec3(dot(m[0],p),dot(m[1],p),dot(m[2],p)); vec4 n=vec4(N,0.); N=vec3(dot(m[0],n),dot(m[1],n),dot(m[2],n)); float s=sin(h), k=cos(h), z=.94+.12*fract(r*17.); mat3 T=mat3(k,0.,-s,0.,1.,0.,s,0.,k); P=T*(P*z)+at; N=normalize(T*N);
    float g=aC.w*3.; vec3 b=aC.rgb*aC.rgb, top=iL.rgb*iL.rgb, leg=iM.rgb*iM.rgb; float tone=fract(r*29.); vDye=g<.5?b*mix(vec3(1.05),vec3(.50,.40,.36),smoothstep(.55,1.,tone)):g<1.5?b*2.*top:g<2.5?b*2.*leg:b*mix(vec3(.5),vec3(1.5,1.2,.9),fract(r*41.)); vWarm=g<.5?1.:0.;
  }`;

export async function loadCrowd() {
  const B = await bytes('./assets/crowd.bin'), n = new DataView(B).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(B, 4, n))), at = 4 + n, arr = (T, [o, l]) => new T(B, at + o, l); return { head, arr };
}

/** group: where they are drawn. night: { value }. Give people with add(), then finish() */
export function createCrowd({ group, mobile, night, data }) {
  const { head, arr } = data, own = [], U = { uPose: { value: null }, uClip: { value: CLIPS.map((n) => new THREE.Vector4(...head.clips[n])) }, uMe: { value: new THREE.Vector4(0, 0, 0, 0) }, uT: { value: new THREE.Vector2() }, uPush: { value: 0 }, uNight: night }, BODIES = head.bodies, NB = BODIES.length;
  { const t = new THREE.DataTexture(arr(Uint16Array, head.pose), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.image = { data: arr(Uint16Array, head.pose), width: head.bones * 3, height: head.frames * NB }; t.needsUpdate = true; U.uPose.value = t; own.push(t); }
  const [nearMax, nearR] = mobile ? TUNE.nearPhone : TUNE.near, farMax = mobile ? TUNE.farPhone : TUNE.far; let reach = mobile ? TUNE.reachPhone : TUNE.reach;
  const patch = (mat, far, body, depth) => { const uBody = { value: new THREE.Vector4(body * head.frames, 0, head.stride[BODIES[body].id], 0) }; mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, { uBody });
    s.vertexShader = s.vertexShader.replace('void main() {', VERT(far) + '\nvoid main() { vec3 pP=position, pN=normal; person(pP,pN);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=pN;').replace('#include <begin_vertex>', 'vec3 transformed=pP;');
    if (!depth) s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vDye; varying float vWarm; uniform float uNight;\nvoid main() {').replace('#include <color_fragment>', 'diffuseColor.rgb=vDye;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vDye*vec3(1.,.9,.76)*uNight*.34;'); }; mat.customProgramCacheKey = () => 'crowd' + far + depth; own.push(mat); return mat; };
  const sets = [0, 1].map((lv) => BODIES.map((b, i) => {
    const L = b.levels[lv], g = new THREE.InstancedBufferGeometry(), cap = lv ? Math.ceil(farMax / NB * 1.6) : Math.ceil(nearMax / NB * 1.6);
    g.setAttribute('position', new THREE.BufferAttribute(arr(Int16Array, L.pos), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(arr(Int8Array, L.nor), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(arr(Uint8Array, L.col), 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(arr(Uint8Array, L.bw), 4, true)); g.setIndex(new THREE.BufferAttribute(arr(Uint16Array, L.ix), 1));
    const iP = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), iG = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), iL = new THREE.InstancedBufferAttribute(new Uint8Array(cap * 4), 4, true), iM = new THREE.InstancedBufferAttribute(new Uint8Array(cap * 4), 4, true), A = { iP, iG, iL, iM }; for (const k in A) { A[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A[k]); } g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: .88, metalness: 0, side: THREE.DoubleSide }), lv, i, false)); m.name = 'race people'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; if (!lv) { m.castShadow = true; m.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), lv, i, true); } m.visible = false; group.add(m); return { m, g, cap, n: 0, ...A };
  }));

  /* everybody, by squares of the ground */
  let N = 0, F = new Float32Array(4096 * 8), K = new Uint8Array(4096 * 8), BD = new Uint8Array(4096); const cells = new Map(), rolling = new Map(), cellOf = (x, z) => (Math.floor(x / TUNE.cell) + 4096) * 8192 + Math.floor(z / TUNE.cell) + 4096; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** do: what they do; wild: what they do when you come close ('' = nothing); go: [dx, dz, speed] for somebody who walks there and back; top, legs: colours; roll: metres after which this person stands again and again along x (the straight) */
  function add(x, y, z, h, { act = 'idle', wild = '', go = null, top = null, legs = null, body = -1, roll = 0 } = {}) {
    if (N * 8 >= F.length) { const f = new Float32Array(F.length * 2); f.set(F); F = f; const k = new Uint8Array(K.length * 2); k.set(K); K = k; const b = new Uint8Array(BD.length * 2); b.set(BD); BD = b; }
    const i = N++, a = i * 8; F[a] = x; F[a + 1] = y; F[a + 2] = z; F[a + 3] = h; if (go) { F[a + 4] = go[0]; F[a + 5] = go[1]; F[a + 6] = go[2]; act = 'walk'; } F[a + 7] = rnd(); K.set(top ? dye(top) : TOP[Math.floor(rnd() * TOP.length)], a); K[a + 3] = NO[act]; K.set(legs ? dye(legs) : LEG[Math.floor(rnd() * LEG.length)], a + 4); K[a + 7] = wild ? NO[wild] : 0; BD[i] = body >= 0 ? body : Math.floor(rnd() * NB);
    const map = roll ? rolling : cells, put = (k) => { let l = map.get(k); if (!l) map.set(k, l = []); l.push(i); }; if (go) { const n = Math.ceil(Math.hypot(go[0], go[1]) / TUNE.cell), s = new Set(); for (let q = 0; q <= n; q++) s.add(cellOf(x + go[0] * q / n, z + go[1] * q / n)); for (const k of s) put(k); } else put(cellOf(x, z)); return i;
  }
  const TC = new THREE.Color(), LC = new THREE.Color(), seen = { stamp: null, now: 1 }, P = { x: 0, z: 0, d: 0 }, hidden = new Set();
  function where(i, t) { const a = i * 8; P.x = F[a]; P.z = F[a + 2]; const v = F[a + 6]; if (v) { const L = Math.hypot(F[a + 4], F[a + 5]), s = (t * v + F[a + 7] * 2 * L) % (2 * L), q = (s < L ? s : 2 * L - s) / L; P.x += F[a + 4] * q; P.z += F[a + 5] * q; } return P; }
  let time = 0, due = 0, cheer = 0, lx = 1e9, lz = 0, full = 1, drawn = 0; const fwd = new THREE.Vector3();
  function give(S, i, off) { if (S.n >= S.cap) return false; const k = S.n++ * 4, a = i * 8; for (let q = 0; q < 4; q++) { S.iP.array[k + q] = F[a + q]; S.iG.array[k + q] = F[a + 4 + q]; S.iL.array[k + q] = K[a + q]; S.iM.array[k + q] = K[a + 4 + q]; } S.iP.array[k] += off; return true; }
  /** who is worth drawing from here */
  function choose(camera) {
    const cx = camera.position.x, cz = camera.position.z; camera.getWorldDirection(fwd); const fl = Math.hypot(fwd.x, fwd.z) || 1, fx = fwd.x / fl, fz = fwd.z / fl, tilt = fl < .7, wide = Math.cos(Math.min(1.5, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + .22)), R = reach * full, c = TUNE.cell; for (const l of sets) for (const S of l) S.n = 0; if (!seen.stamp || seen.stamp.length < N) seen.stamp = new Uint32Array(N); seen.now++; let n = 0, close = 0;
    const look = (l, off) => { for (let j = 0; j < l.length; j++) { const i = l[j]; if (seen.stamp[i] === seen.now && !off || hidden.has(i)) continue; where(i, time); const dx = P.x + off - cx, dz = P.z - cz, d = Math.hypot(dx, dz); if (d > R) continue; if (d > 9 && !tilt && (dx * fx + dz * fz) / d < wide) continue; if (!off) seen.stamp[i] = seen.now; if (d < nearR && close < nearMax && give(sets[0][BD[i]], i, off)) close++; else if (give(sets[1][BD[i]], i, off)) n++; } };
    // rings of squares, the nearest first
    const A = Math.floor(cx / c), B = Math.floor(cz / c), m = Math.ceil(R / c); for (let r = 0; r <= m && n < farMax; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += Math.abs(a) === r ? 1 : Math.max(1, 2 * r)) { const X = (A + a + .5) * c - cx, Z = (B + b + .5) * c - cz, d = Math.hypot(X, Z); if (r > 1 && !tilt && (X * fx + Z * fz + c) / (d + c) < wide - .25) continue; const k = (A + a + 4096) * 8192 + B + b + 4096, l = cells.get(k); if (l) look(l, 0); }
    if (api.period) for (const l of rolling.values()) { const x0 = F[l[0] * 8]; for (let k = Math.max(0, Math.ceil((cx - R - x0) / api.period)); x0 + k * api.period < cx + R + c; k++) look(l, k * api.period); }
    if (n >= farMax * .98) full = Math.max(.3, full * .93); else if (n < farMax * .8) full = Math.min(1, full * 1.03); drawn = n + close;
    for (const l of sets) for (const S of l) { S.m.visible = S.n > 0; S.g.instanceCount = S.n; if (S.n) for (const q of ['iP', 'iG', 'iL', 'iM']) { S[q].clearUpdateRanges(); S[q].addUpdateRange(0, S.n * 4); S[q].needsUpdate = true; } }
  }
  /** me: where you are; loud: metres from which they notice you */
  function update(dt, camera, x, y, z, loud, push = 0) {
    U.uPush.value = push;
    time += dt; cheer = Math.max(0, cheer - dt); U.uT.value.set(time % 7200, Math.min(1, cheer / 2)); U.uMe.value.set(x, y, z, loud); const p = camera.position; if ((due -= dt) < 0 || (p.x - lx) ** 2 + (p.z - lz) ** 2 > 36) { due = TUNE.every; lx = p.x; lz = p.z; choose(camera); }
  }
  const api = { add, update, where: (i) => where(i, time), hide(i, on) { if (on) hidden.add(i); else hidden.delete(i); due = 0; }, cheer(s = 8) { cheer = Math.max(cheer, s); }, period: 0, U, get reach() { return reach * full; }, get count() { return N; }, get drawn() { return drawn; }, get near() { return sets[0].reduce((t, S) => t + S.n, 0); }, person: (i) => ({ x: F[i * 8], y: F[i * 8 + 1], z: F[i * 8 + 2], h: F[i * 8 + 3], act: CLIPS[K[i * 8 + 3]], wild: K[i * 8 + 7] ? CLIPS[K[i * 8 + 7]] : '', body: BODIES[BD[i]].id, walks: F[i * 8 + 6] > 0 }),
    colours(i) { const a = i * 8, f = (k, o) => o.setRGB((K[k] / 255) ** 2, (K[k + 1] / 255) ** 2, (K[k + 2] / 255) ** 2); f(a, TC); f(a + 4, LC); return { top: TC, legs: LC }; }, pace: (i) => F[i * 8 + 6], tall: (i) => .94 + .12 * ((F[i * 8 + 7] * 17) % 1),
    /** how far somebody has been stirred by you, 0 to 1: the same sum as in the shader */
    excite(i) { const a = i * 8; if (!K[a + 7]) return 0; where(i, time); const m = U.uMe.value, r = F[a + 7], far = Math.hypot(m.x - P.x, m.z - P.z), R = m.w * (.55 + .9 * r), sm = (x, y, v) => { const t = Math.min(1, Math.max(0, (v - x) / (y - x || 1e-6))); return t * t * (3 - 2 * t); }; return Math.max(R ? 1 - sm(R * .72, R, far) : 0, far < 220 ? sm(r * .8, r * .8 + .15, U.uT.value.y) : 0); },
    heading(i, e) { const a = i * 8, v = F[a + 6]; where(i, time); let h = F[a + 3]; if (v) { const L = Math.hypot(F[a + 4], F[a + 5]), s = (time * v + F[a + 7] * 2 * L) % (2 * L), sm = (x, y, q) => { const t = Math.min(1, Math.max(0, (q - x) / (y - x))); return t * t * (3 - 2 * t); }; return Math.atan2(F[a + 4], F[a + 5]) + Math.PI * (sm(L - .5, L + .5, s) + sm(2 * L - .5, 2 * L, s)); } if (e > .002) { let d = Math.atan2(U.uMe.value.x - P.x, U.uMe.value.z - P.z) - h; d = Math.atan2(Math.sin(d), Math.cos(d)); h += Math.max(-.75, Math.min(.75, d)) * e; } return h; },
    /** people standing or sitting within r of a place */
    around(x, z, r, out) { out.length = 0; const c = TUNE.cell; for (let a = Math.floor((x - r) / c); a <= (x + r) / c; a++) for (let b = Math.floor((z - r) / c); b <= (z + r) / c; b++) { const l = cells.get((a + 4096) * 8192 + b + 4096); if (l) for (const i of l) { where(i, time); const d = Math.hypot(P.x - x, P.z - z); if (d < r) out.push([d, i]); } } return out; },
    dispose() { for (const l of sets) for (const S of l) { S.m.removeFromParent(); S.g.dispose(); } for (const o of own) o.dispose(); } };
  return api;
}
