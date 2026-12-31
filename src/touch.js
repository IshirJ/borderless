// TOUCH - what the ground does when something touches it or blows at it: feet, tyres, tracks, sliding bodies, dropped things, and everything that hovers.
// touch.feel(x, z, y) says what is there. touch.touch({...}) is one contact. touch.hover({...}) is called every frame by whatever blows downwards.
// Loose bits and dust go into the pools of debris.js. A hover is drawn by the graphics chip alone: a handful of numbers per frame make thousands of grains
// spiral outwards, so it costs the script almost nothing and swells and fades without a jump.
import * as THREE from 'three';
import { NOISE } from './ruinshader.js';

const T = { slots: 2, cells: 32, scan: 170, scanPhone: 110, grains: 1100, grainsPhone: 420, haze: 96, hazePhone: 40, scraps: 26, scrapsPhone: 12, tufts: 1500, tuftsPhone: 520, traces: 420, tracesPhone: 190, far: 90, rise: 2.6, fall: 1.25, sea: -.6 };
// code: what the shaders call it · grain, n: what flies up and how much · puff, dust: its cloud and how thick · up: how high it jumps · keep: seconds a print stays (0: none)
export const FEEL = {
  asphalt: { code: 0, grain: 'grit', n: .25, puff: 'dust', dust: .16, up: .7, keep: 0 }, stone: { code: 1, grain: 'grit', n: .3, puff: 'dust', dust: .2, up: .7, keep: 0 },
  sand: { code: 2, grain: 'sand', n: 1, puff: 'sand', dust: .42, up: 1, keep: 95 }, wet: { code: 3, grain: 'mud', n: .55, puff: null, dust: 0, up: .8, keep: 60 },
  grass: { code: 4, grain: 'leaf', n: .22, puff: null, dust: 0, up: .8, keep: 16 }, soil: { code: 5, grain: 'soil', n: .8, puff: 'soil', dust: .3, up: .9, keep: 90 },
  wood: { code: 6, grain: 'grit', n: .08, puff: 'dust', dust: .06, up: .5, keep: 0 }, metal: { code: 7, grain: 'grit', n: .1, puff: null, dust: 0, up: .5, keep: 0 },
  gravel: { code: 8, grain: 'grit', n: .8, puff: 'dust', dust: .22, up: .9, keep: 0 }, shallow: { code: 9, grain: 'drop', n: 2.1, puff: 'steam', dust: .34, up: 1.7, keep: 0 },
  water: { code: 10, grain: 'drop', n: 2.2, puff: 'steam', dust: .34, up: 1.7, keep: 0 }, puddle: { code: 11, grain: 'drop', n: 1.3, puff: null, dust: 0, up: 1, keep: 0 },
};
const NONE = 12, COARSE = { wet: 'sand', shallow: 'water', soil: 'grass', gravel: 'stone', puddle: 'asphalt' };
// how a contact behaves · n: grains · v: their speed · dust: clouds · back: thrown behind you (1) or all round (0) · ring: a circle of dust · every: seconds between two of them when it goes on and on · big: size of the bits and clouds next to a foot's
const HOW = {
  step: { n: 5, v: 1, dust: .5, back: .5 }, run: { n: 11, v: 1.9, dust: 1, back: .8 }, crouch: { n: 2, v: .5, dust: .15, back: .3 }, crawl: { n: 3, v: .5, dust: .3, back: .3, every: .3 },
  land: { n: 22, v: 2.4, dust: 7, back: 0, ring: 1 }, slide: { n: 6, v: 2.4, dust: 1, back: -.5, every: .05 }, drop: { n: 8, v: 1.5, dust: 1.2, back: 0 },
  roll: { n: 3, v: 2.2, dust: .7, back: .9, every: .06, big: 1.7 }, spin: { n: 7, v: 5, dust: 1.3, back: 1, every: .04, big: 2.3 }, brake: { n: 5, v: 3, dust: 1.1, back: -.6, every: .05, big: 2 }, drift: { n: 7, v: 4, dust: 1.4, back: .4, every: .05, big: 2.3 }, track: { n: 5, v: 2.6, dust: 1.3, back: .8, every: .06, big: 2.4 },
};
const STRIKE = { blast: 1, missile: 1, beam: 1, slam: 1, punch: 1, car: 1, lightning: 1, fire: 1, bullet: 1, water: 1, sonic: 1 };      // these belong to debris.ground
const R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const FIELD = `uniform sampler2D uF; uniform vec4 uA[2], uB[2], uC[2], uD[2], uW[2]; uniform float uT, uDay; uniform vec2 uWind;
// A place x z, reach, strength · B its speed x z, blow m/s, cell size · C swirl, size, pit, - · D blown to one side x z · W water height and slope
float tH(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec3 tH3(float a, float b){ return vec3(tH(vec2(a,b)),tH(vec2(b+7.3,a+1.7)),tH(vec2(a+3.1,b+19.9))); }
vec2 cellAt(vec2 w, int s){ ivec2 i=ivec2(mod(floor(w/uB[s].w),${T.cells}.)); return texelFetch(uF,i+ivec2(0,${T.cells}*s),0).rg; }
float landAt(vec2 w, int s){ vec2 q=w/uB[s].w-.5, i=floor(q), f=q-i; float c=uB[s].w; vec2 o=(i+.5)*c; return mix(mix(cellAt(o,s).r,cellAt(o+vec2(c,0.),s).r,f.x),mix(cellAt(o+vec2(0.,c),s).r,cellAt(o+c,s).r,f.x),f.y); }
bool wetAt(int m){ return m==9||m==10; }
float topAt(vec2 w, int s, int m){ return wetAt(m)?uW[s].x+dot(w-uA[s].xy,uW[s].yz):landAt(w,s); }
// the way outwards: straight, turning, slower the further it is. a: seconds since it was picked up. Gives place xz, distance, and the flow there
vec4 goes(int s, float th, float r0, float v, float a, out vec2 flow){ float k=1.15, d=(1.-exp(-k*a))/k, r=r0+v*d, w=th+uC[s].x*log(r/r0+.0001); vec2 o=vec2(cos(w),sin(w)); flow=normalize(o+vec2(-o.y,o.x)*uC[s].x+uD[s].xy*1.5); return vec4(uA[s].xy-uB[s].xy*a+o*r+uD[s].xy*v*d*1.4+uWind*a*.22*min(1.,a),r,w); }
float armed(float x, float loose, float born){ float n=5., k=floor(x*n), f=fract(x*n)-.5; return (k+.5+f*mix(.30,1.,loose))/n*6.28318+born*.55+sin(k*2.4)*.35; }
vec3 dustOf(int m, float lit){ return m==2?mix(vec3(.40,.285,.175),vec3(1.32,1.05,.76),lit):m==3?mix(vec3(.24,.18,.12),vec3(.78,.62,.45),lit):m==4?mix(vec3(.12,.12,.06),vec3(.42,.41,.24),lit):m==5?mix(vec3(.06,.042,.028),vec3(.27,.19,.12),lit):m>=9?mix(vec3(.42,.47,.50),vec3(.95,.98,1.),lit):mix(vec3(.24,.22,.19),vec3(.85,.77,.66),lit); }
`;
const FADE = 'float seen(vec4 v){ return 1.-smoothstep(70.,110.,-v.z); }';

export function createTouch({ scene, city, debris, blast = null, props = null, life = null, audio = null, weather = null, mobile = false, renderer = null }) {
  const root = new THREE.Group(); root.name = 'touch'; root.matrixAutoUpdate = false; scene.add(root); let clock = 0, rain = 0, wetK = 0; const cam = new THREE.Vector3(), eye = new THREE.Vector3(0, 0, 1), half = mobile ? .5 : 1;

  /* ---------------------------------------------------------------- what is there */
  const nearSea = (x, z) => city.isWater(x + 4, z) || city.isWater(x - 4, z) || city.isWater(x, z + 4) || city.isWater(x, z - 4), puddleAt = (x, z) => { const a = Math.sin(x * .83 + Math.sin(z * .61) * 1.7) * Math.sin(z * .97 - Math.sin(x * .47) * 1.3); return a > .95 - wetK * .75; };
  /** the material at (x, z) for something at height y. Metal: only car roofs and whatever api.metal(x, z, y) says */
  function feel(x, z, y = 0) {
    if (api.metal?.(x, z, y)) return 'metal'; if (y > 2.4) { const r = city.roofAt ? city.roofAt(x, z) : 0; if (r > 2 && y > r - 1.2) return wetK > .3 && puddleAt(x, z) ? 'puddle' : 'gravel'; }
    const h = city.heightAt(x, z); if (h < T.sea + .02 && city.isWater(x, z)) return h > -1.5 ? 'shallow' : 'water';
    if (y > h + .5 && y < h + 3.2 && life) for (const c of life.cars) if (Math.abs(c.x - x) < 2.4 && Math.abs(c.z - z) < 2.4 && Math.hypot(c.x - x, c.z - z) < 1.3) return 'metal';
    let s = debris.surface(x, z); if (s === 'water') s = 'wet'; if (s === 'sand') return h < -.27 || wetK > .35 || z > 570 && nearSea(x, z) ? 'wet' : 'sand';
    if (s === 'grass') { for (const o of debris.marks) if (o.on && o.kind === 'crater' && o.surf === 'grass' && Math.hypot(o.x - x, o.z - z) < o.r * .6) return 'soil'; return 'grass'; }      // dug up: bare earth
    return (s === 'asphalt' || s === 'stone') && wetK > .25 && puddleAt(x, z) ? 'puddle' : FEEL[s] ? s : 'stone';
  }
  const levelAt = (x, z, y = 0) => { if (y > 2.4 && city.roofAt) { const r = city.roofAt(x, z); if (r > 2 && y > r - 1.2) return r; } return city.isWater(x, z) ? (city.waveAt ? city.waveAt(x, z) : T.sea) : city.heightAt(x, z); };
  const visible = (x, y, z, far = T.far) => { const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = dx * dx + dy * dy + dz * dz; return d < 64 || d < far * far && dx * eye.x + dy * eye.y + dz * eye.z > 0; };

  /* ---------------------------------------------------------------- one contact */
  const flow = {}, out = { surface: '', grains: 0, dust: 0 }, turf = [.07, .05, .03];
  /** kind: step, run, crouch, crawl, land, slide, drop, roll, spin, brake, drift, track, or a strike: blast, beam, slam, bullet ... dir: the way it moves. on: the material, when the caller knows it. id: whose, for things that go on and on */
  function touch({ x, y = 0, z, kind = 'step', power = 1, size = 1, dir = null, on = null, id = '' }) {
    out.surface = ''; out.grains = out.dust = 0; if (!(power > 0) || !Number.isFinite(x + z)) return out; if (STRIKE[kind]) { const g = debris.ground({ x, y, z, dir, kind, power, on }); out.surface = g?.surface || ''; return out; }
    const K = HOW[kind] || HOW.step, name = on || feel(x, z, y), S = FEEL[name] || FEEL.stone; out.surface = name; if (!visible(x, y, z)) return out;
    if (K.every) { const f = id + kind; if (clock - (flow[f] ?? -9) < K.every * (mobile ? 1.8 : 1)) return out; flow[f] = clock; }
    const g = levelAt(x, z, y) + .03, dl = dir ? Math.hypot(dir.x, dir.z) : 0, dx = dl ? dir.x / dl : 0, dz = dl ? dir.z / dl : 0, k = Math.sqrt(power), big = K.big || 1, v = K.v * k * S.up, wet = S.code >= 9;
    let n = K.n * S.n * k * half * (wet ? 1.5 : 1); n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); out.grains = n;
    for (let i = 0; i < n; i++) { const a = R(0, 6.283), q = R(.3, 1) * v, r = R(.03, .16) * size, up = Math.min(6.2, R(.5, 1.25) * v * (wet ? 1.15 : .85)) * (big > 1 ? .8 : 1); debris.grain(GRAINS[S.grain], x + Math.cos(a) * r, g + .02, z + Math.sin(a) * r, Math.cos(a) * q * (K.ring ? 1.2 : .55) - dx * K.back * q, up, Math.sin(a) * q * (K.ring ? 1.2 : .55) - dz * K.back * q, big * (S.grain === 'leaf' ? 1 / big : 1) * (S.grain === 'drop' ? R(.012, .034) * (.7 + .3 * k) : S.grain === 'leaf' ? R(.04, .075) : S.code === 8 ? R(.012, .032) : R(.012, .03) * (.8 + .3 * k)), S.grain === 'leaf' ? 3 : R(1, 2.2)); }
    if (S.code === 8 && (K.n > 9 || Math.random() < .4 * power)) for (let i = 0; i < 1 + (K.ring ? 3 : 0) * half; i++) { const a = R(0, 6.283), s = R(.03, .06); debris.stone(x + Math.cos(a) * .15, g + .04, z + Math.sin(a) * .15, Math.cos(a) * v - dx * K.back * v, R(.5, 1.6) * k, Math.sin(a) * v - dz * K.back * v, s, s * .7, s, PEBBLE, 7); }      // loose stones hop away
    if (S.code === 4 && (K.v > 3 || K.ring) && power > .6) for (let i = 0; i < 2 * half * k; i++) debris.grain(GRAINS.soil, x, g + .03, z, R(-1, 1) * v * .6 - dx * K.back * v, R(.6, 1.2) * v, R(-1, 1) * v * .6 - dz * K.back * v, R(.03, .07), 2);      // turf torn loose
    const dry = 1 - wetK * .95; let c = S.puff ? K.dust * Math.min(1.5, k) * half * (S.puff === 'steam' ? 1.3 : dry) * (S.dust > .1 ? 1 : .4) : 0; c = Math.floor(c) + (Math.random() < c % 1 ? 1 : 0); out.dust = c;
    for (let i = 0; i < c; i++) { const a = K.ring ? i / c * 6.283 + R(-.3, .3) : R(0, 6.283), q = K.ring ? R(1.2, 2.4) * k : R(.1, .5) * k; debris.dust(x + Math.cos(a) * .12 * size, g + .06, z + Math.sin(a) * .12 * size, (.10 * size + .05 * k) * big, R(.3, .55) * size * (.6 + .5 * k) * big, R(.5, 1.1) * (.6 + .4 * big), R(.15, .5) * big, Math.min(.85, S.dust * R(.7, 1.1) * (.55 + .45 * big)), Math.cos(a) * q - dx * K.back * v * .5, Math.sin(a) * q - dz * K.back * v * .5, S.puff); }
    if (wet && S.code < 11 && power > .4 && clock - (flow.ring ?? -9) > .28) { flow.ring = clock; debris.mark('water', 'ring', x, z, .8 + .9 * k * size); }
    if (K.ring && power > 1.5) props?.push?.(x, z, 1.4 * k, 2 * k); return out;
  }
  const PEBBLE = [.30, .29, .27], GRAINS = { grit: 2, drop: 3, sand: 4, soil: 5, leaf: 7, mud: 8 };

  /* ---------------------------------------------------------------- traces: footprints, ruts, rubber, drag marks. One ring of quads laid on the ground */
  const NT = mobile ? T.tracesPhone : T.traces, tg = new THREE.BufferGeometry(), ta = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(NT * 4 * k), k); a.setUsage(THREE.DynamicDrawUsage); tg.setAttribute(n, a); return a; }, tP = ta('position', 3), tA = ta('aA', 4), tB = ta('aB', 4), KINDS = { shoe: 0, boot: 1, tyre: 2, track: 3, drag: 4 };      // aA: along, across (m), kind, surface · aB: born, stays, depth, half width
  { const nrm = new Float32Array(NT * 12), ix = []; for (let i = 0; i < NT * 4; i++) nrm[i * 3 + 1] = 1; for (let i = 0; i < NT; i++) { const q = i * 4; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } tg.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); tg.setIndex(ix); for (let i = 0; i < NT * 4; i++) tP.array[i * 3 + 1] = -500; }
  const tu = { tT: { value: 0 } }, tm = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: .95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); tm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, tu); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aA, aB; varying vec2 vA; flat varying vec2 vK; flat varying vec4 vB; varying vec3 vW; varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=aA.xy; vK=aA.zw; vB=aB; vW=position; vS=vec2(0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vA; flat varying vec2 vK; flat varying vec4 vB; varying vec3 vW; uniform float tT; vec3 tN=vec3(0.,1.,0.); float tG=.12; ${NOISE}
      float oval(vec2 p, vec2 r){ return (length(p/r)-1.)*min(r.x,r.y); }
      // how deep the ground is pressed at p (metres; along, across): 1 = all the way
      float press(vec2 p, int k, float hw, vec2 w){ float n=(ruN(w*31.)-.5)*.012, d;
        if(k<2){ float b=k==1?1.22:1.; p/=b; float side=hw; d=min(oval(p-vec2(.065,.004*side),vec2(.090,.050)),oval(p-vec2(-.085,-.003*side),vec2(.052,.037))); d=min(d,max(abs(p.y)-.024,abs(p.x+.02)-.07))*b; float tread=.945+.055*smoothstep(.25,.45,abs(fract(p.x*(k==1?26.:44.)+p.y*side*8.)-.5)); return smoothstep(.007,-.010,d+n)*tread; }
        float e=hw-abs(p.y); d=smoothstep(-.012,.022,e+n*1.6);
        if(k==2) return d*(.72+.28*smoothstep(.16,.34,abs(fract(p.x*9.+abs(p.y)/hw*1.2)-.5))*smoothstep(.12,.22,abs(p.y)/hw));
        if(k==3) return d*(.45+.55*smoothstep(.20,.32,abs(fract(p.x/.17)-.5)));
        return d*(.55+.45*ruN(vec2(p.x*1.5,p.y*38.)))*smoothstep(0.,.5,e/hw+.12); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; { float age=tT-vB.x, fade=1.-smoothstep(.55,1.,age/vB.y), A=0., px=length(fwidth(vW.xz)); if(fade<=0.) discard; int k=int(vK.x+.5), m=int(vK.y+.5); vec2 p=vA, w=vW.xz; float dp=vB.z, h=press(p,k,vB.w,w), e=.007; vec2 gr=vec2(press(p+vec2(e,0.),k,vB.w,w+vec2(e,0.))-h,press(p+vec2(0.,e),k,vB.w,w+vec2(0.,e))-h)/e; vec2 fx=dFdx(w), fy=dFdy(w), ax=dFdx(p), ay=dFdy(p); float dt=ax.x*ay.y-ax.y*ay.x; vec2 dU=abs(dt)>1e-12?(fx*ay.y-fy*ax.y)/dt:vec2(1.,0.), dV=abs(dt)>1e-12?(fy*ax.x-fx*ay.x)/dt:vec2(0.,1.);
        vec3 c=vec3(.1); float deep=(k<2?.034:.022)*dp*(1.-smoothstep(.006,.03,px)); vec2 sl=(dU*gr.x+dV*gr.y)*deep; float rim=0.;
        if(m==2){ c=vec3(.33,.245,.155)*(.84+.32*ruN(w*60.)); A=h*.66+min(1.,length(gr)*.022)*.40; fade*=1.-.25*smoothstep(0.,vB.y,age); }
        else if(m==3){ c=mix(vec3(.19,.14,.09),vec3(.235,.18,.12),ruN(w*40.)); A=h*.80+min(1.,length(gr)*.02)*.35; float fill=smoothstep(1.5,7.,age)*smoothstep(.35,.85,h+(ruN(w*18.)-.5)*.3)*step(.95,dp)*(k<2?1.:.55*smoothstep(.35,.75,ruN(w*2.3))); c=mix(c,vec3(.10,.115,.12),fill*.8); roughnessFactor=mix(.42,.04,fill); tG=mix(.35,1.,fill); sl*=1.-fill; }
        else if(m==4){ float b=ruN(w*55.); c=k<2||dp<1.?mix(vec3(.030,.040,.012),vec3(.15,.17,.065),b):mix(vec3(.075,.052,.032),vec3(.13,.095,.055),b); A=h*(k<2||dp<1.?.62:.82); sl*=.6; }
        else if(m==5){ c=vec3(.07,.048,.03)*(.8+.5*ruN(w*40.)); A=h*.75; }
        else if(k>=2&&k<4&&dp<=1.01&&dp>0.){ c=k==3?vec3(.30,.28,.25):vec3(.012,.012,.013); A=h*dp*(k==3?.22:.78)*(.62+.38*ruN(vec2(p.x*2.2,p.y*70.))); roughnessFactor=.62; sl=vec2(0.); }      // rubber left on the road
        else { c=vec3(.028,.03,.032); A=(k<2?smoothstep(.2,.6,h):h)*.60*max(0.,-dp)*(.75+.25*ruN(w*30.)); roughnessFactor=.55; tG=.4; sl=vec2(0.); }      // a wet sole or tyre
        A*=fade; if(A<.012) discard; tN=normalize(vec3(sl.x,1.,sl.y)); diffuseColor=vec4(c,min(A,.95)); }`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(tN,0.)).xyz);').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=tG; reflectedLight.indirectSpecular*=tG;'); };
  tm.customProgramCacheKey = () => 'touch-trace'; const traces = new THREE.Mesh(tg, tm); traces.name = 'touch traces'; traces.receiveShadow = true; traces.frustumCulled = false; traces.renderOrder = 1; traces.visible = false; root.add(traces); let nt = 0, tEnd = 0, laid = 0;
  /** corner order: back left, back right, front left, front right, each x z; along: metres where it starts and ends */
  function quad(kind, name, ax, az, bx, bz, cx, cz, dx, dz, u0, u1, w, depth, keep, flat = w, y = 0) { const i = nt = (nt + 1) % NT, q = i * 4, code = FEEL[name].code, k = KINDS[kind], X = [ax, bx, cx, dx], Z = [az, bz, cz, dz]; for (let j = 0; j < 4; j++) { tP.setXYZ(q + j, X[j], levelAt(X[j], Z[j], y) + (code === 2 || code === 3 ? .012 : .06), Z[j]); tA.setXYZW(q + j, j < 2 ? u0 : u1, j % 2 ? w : -w, k, code); tB.setXYZW(q + j, clock, keep, depth, flat); }
    for (const [a, s] of ATT) { if (!wiped) a.addUpdateRange(q * s, 4 * s); a.needsUpdate = true; } traces.visible = true; tEnd = Math.max(tEnd, clock + keep); laid++; }
  const ATT = [[tP, 3], [tA, 4], [tB, 4]]; let wiped = true; traces.onAfterRender = () => { wiped = false; };
  function print(x, z, h, side, name, boot, depth, y) { const S = FEEL[name], wetFoot = !S.keep && damp > 0 && S.code < 9; if (!S.keep && !wetFoot) return false; const L = boot ? .21 : .175, W = boot ? .075 : .062, s = Math.sin(h), c = Math.cos(h); quad(boot ? 'boot' : 'shoe', name, x - s * L + c * -W, z - c * L - s * -W, x - s * L + c * W, z - c * L - s * W, x + s * L + c * -W, z + c * L - s * -W, x + s * L + c * W, z + c * L - s * W, -L, L, W, wetFoot ? -damp : depth, wetFoot ? 20 : S.keep, side, y); return true; }
  let damp = 0;      // how wet the soles are: a few dark prints on dry stone after the sea

  /** feet. Call every frame with the walker's own state { x, y, z, h, step, speed, grounded, vy, swim }. low: 0..1 crouched, mode: 'slide' while sliding. Makes prints, dust, splashes and the sound */
  const F = { step: undefined, air: false, vy: 0, u: 0, sx: null, sz: 0, side: 1 };
  function foot(P, { low = 0, mode = '', boot = false, quiet = false } = {}) {
    if (P.swim) { damp = 1; F.air = false; F.step = P.step; return; } const f = F, fast = P.speed > 3, dirX = Math.sin(P.h), dirZ = Math.cos(P.h); way.x = dirX; way.z = dirZ;
    if (f.air && P.grounded) { const k = clamp(-f.vy / 6, .2, 2.4) * (boot ? 1.5 : 1), on = feel(P.x, P.z, P.y); one.x = P.x; one.y = P.y; one.z = P.z; one.kind = 'land'; one.power = k; one.size = 1.2; one.dir = null; one.on = on; one.id = 'me'; touch(one); wade(on); for (const s of [-1, 1]) print(P.x + dirZ * .12 * s, P.z - dirX * .12 * s, P.h + s * -.12, s, on, boot, 1 + k * .4, P.y); if (!quiet && k > .4) audio?.footstep?.(on, true); }
    f.air = !P.grounded; f.vy = P.vy || 0; if (!P.grounded) { f.sx = null; f.step = P.step; return; }
    if (mode === 'slide') { const on = feel(P.x, P.z, P.y); one.x = P.x; one.y = P.y; one.z = P.z; one.kind = 'slide'; one.power = clamp(P.speed / 4, .4, 1.6); one.size = 1.6; one.dir = way; one.on = on; one.id = 'me'; touch(one); trail(f, 'drag', on, P.x, P.z, dirX, dirZ, .21, 1.1, P.y, .3); f.step = P.step; return; } f.sx = null;
    if (P.step !== f.step) { const first = f.step === undefined; f.step = P.step; if (first || P.speed < .3) return; f.side = -f.side; const s = f.side, on = feel(P.x, P.z, P.y), x = P.x + dirZ * .10 * s + dirX * .12, z = P.z - dirX * .10 * s + dirZ * .12; one.x = x; one.y = P.y; one.z = z; one.kind = low > .5 ? 'crouch' : fast ? 'run' : 'step'; one.power = boot ? 1.5 : 1; one.size = 1; one.dir = way; one.on = on; one.id = 'me'; touch(one); wade(on); print(x, z, P.h - s * .10, s, on, boot, (fast ? 1.35 : 1) * (low > .5 ? .8 : 1), P.y); if (!quiet) audio?.footstep?.(on, fast); }
  }
  const way = { x: 0, y: 0, z: 1 }, one = { x: 0, y: 0, z: 0, kind: '', power: 1, size: 1, dir: null, on: null, id: '' };
  function wade(on) { const c = FEEL[on].code; damp = c === 9 || c === 11 || c === 10 ? 1 : c === 3 ? Math.max(damp, .35) : c === 2 ? 0 : Math.max(0, damp - .09); }
  /** a line that grows behind something: a new piece every `len` metres */
  function trail(o, kind, on, x, z, dx, dz, w, depth, y = 0, len = 1, keep = 0) {
    const S = FEEL[on], hold = keep || S.keep; if (!hold || S.code > 8) { o.sx = null; return; } const lx = x - dz * w, lz = z + dx * w, rx = x + dz * w, rz = z - dx * w; if (o.sx == null || Math.hypot(x - o.sx, z - o.sz) > len * 5 || o.kind !== kind) { o.sx = x; o.sz = z; o.lx = lx; o.lz = lz; o.rx = rx; o.rz = rz; o.u = 0; o.kind = kind; return; }
    const d = Math.hypot(x - o.sx, z - o.sz); if (d < len) return; quad(kind, on, o.lx, o.lz, o.rx, o.rz, lx, lz, rx, rz, o.u, o.u + d, w * 1.12, depth, hold, w, y); o.u += d; o.sx = x; o.sz = z; o.lx = lx; o.lz = lz; o.rx = rx; o.rz = rz;
  }

  /** wheels and tracks. S: { x, y, z, h, speed, slide, wheels }, kit: { axle: { x, back }, bike }. gas, brake: 0..1. type 'tank' runs on tracks */
  // each vehicle keeps its own two lines; whoever has been quiet longest makes room for a new one
  const rigs = Array.from({ length: mobile ? 8 : 16 }, (_, i) => ({ who: null, seen: -9, soaked: 0, a: 'a' + i, b: 'b' + i, lines: [0, 1].map(() => ({ sx: null, sz: 0, u: 0, kind: '' })) }));
  function rigOf(S) { let old = rigs[0]; for (const q of rigs) { if (q.who === S) { if (clock - q.seen > .5) q.lines[0].sx = q.lines[1].sx = null; q.seen = clock; return q; } if (q.seen < old.seen) old = q; } old.who = S; old.seen = clock; old.soaked = 0; old.lines[0].sx = old.lines[1].sx = null; return old; }
  function wheels(S, { axle = null, bike = false, tank = false, gas = 0, brake = 0 } = {}) {
    const rig = rigOf(S), lines = rig.lines, v = S.speed || 0, V = Math.abs(v), slide = S.slide || 0, sh = Math.sin(S.h), ch = Math.cos(S.h), W = S.wheels, off = W && W[2].load <= 0 && W[3].load <= 0; if (V < .4 && slide < .1 || off) { lines[0].sx = lines[1].sx = null; return; }
    const ax = tank ? 1.35 : bike ? 0 : axle?.x ?? .8, back = tank ? -2.6 : axle?.back ?? -1.4, wide = tank ? .28 : bike ? .055 : .12, sg = Math.sign(v) || 1; way.x = sh * sg; way.z = ch * sg;
    for (let i = 0; i < (bike ? 1 : 2); i++) {
      const s = i ? ax : -ax, x = S.x + sh * back + ch * s, z = S.z + ch * back - sh * s, on = feel(x, z, S.y || 0), G = FEEL[on], slip = W ? Math.max(W[2 + i].slip || 0, bike ? W[3].slip || 0 : 0) : 0, spin = gas > .3 && slip > 1.15, stop = brake > .3 && V > 2, kind = tank ? 'track' : slide > .3 ? 'drift' : spin ? 'spin' : stop ? 'brake' : 'roll', hard = kind !== 'roll';
      if (G.code >= 9) rig.soaked = 1; else if (i === 0) rig.soaked = Math.max(0, rig.soaked - V * .0006);
      // rolling on dry road raises nothing worth seeing, on wet road it throws spray
      const loose = G.n > .5 || G.code >= 9, damped = G.code < 2 && wetK > .15, p = damped && !hard ? wetK * clamp((V - 5) / 14, 0, 1.6) : loose ? clamp(V / 9, .12, 2.2) * (hard ? 1.4 : 1) * (tank ? 1.5 : 1) : hard ? (tank ? clamp(V / 8, .2, 1) : .5) : clamp((V - 12) / 40, 0, .3);
      if (p > .05) { one.x = x; one.y = S.y || 0; one.z = z; one.kind = kind; one.power = p; one.size = tank ? 1.8 : bike ? .7 : 1.1; one.dir = way; one.on = damped ? 'puddle' : on; one.id = i ? rig.b : rig.a; touch(one); if (damped && p > .3 && Math.random() < .5) debris.dust(x, .25, z, .2, R(.7, 1.3), R(.4, .8), .5, .14 * p, -way.x * V * .1, -way.z * V * .1, 'steam'); }
      const L = lines[i]; if (G.keep) trail(L, tank ? 'track' : 'tyre', on, x, z, sh, ch, wide, tank ? 1.7 : G.code === 4 ? (hard ? 1.2 : .8) : hard ? 1.5 : 1.1, S.y || 0, V > 12 ? 1.5 : .7);
      else if (G.code < 9 && !damped && (tank || slip > 1.25 || slide > .25)) trail(L, tank ? 'track' : 'tyre', on, x, z, sh, ch, wide, tank ? .8 : clamp(.35 + slide * .5 + (slip - 1) * .2, .3, 1), S.y || 0, .8, 110);
      else if (rig.soaked > .05 && G.code < 9 && !damped) trail(L, 'tyre', on, x, z, sh, ch, wide, -rig.soaked, S.y || 0, 1.2, 14); else L.sx = null;
    }
  }

  /* ---------------------------------------------------------------- hovering: a small map of the ground below, and four sets of things that follow the wind over it */
  const NS = T.slots, CN = T.cells, map = new Float32Array(CN * CN * NS * 2), keyX = new Int32Array(CN * CN * NS).fill(1 << 30), keyZ = new Int32Array(CN * CN * NS).fill(1 << 30), tex = new THREE.DataTexture(map, CN, CN * NS, THREE.RGFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const V4 = () => Array.from({ length: NS }, () => new THREE.Vector4()), U = { uF: { value: tex }, uA: { value: V4() }, uB: { value: V4() }, uC: { value: V4() }, uD: { value: V4() }, uW: { value: V4() }, uT: { value: 0 }, uDay: blast?.day || { value: 1 }, uWind: { value: new THREE.Vector2() }, uTall: { value: 800 } };
  const H = Array.from({ length: NS }, (_, i) => ({ i, who: null, on: false, k: 0, want: 0, x: 0, y: 0, z: 0, g: 0, size: 1, reach: 5, cell: .4, blow: 5, vx: 0, vz: 0, dx: 0, dz: 0, spin: 1, seen: -9, ready: false, at: 0, dug: 0, over: '' })), look = { x: 0, z: 0 };
  const seeds = (n, k) => { const a = new Float32Array(n * NS * k); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; }, slotsOf = (n) => { const a = new Float32Array(n * NS); for (let i = 0; i < a.length; i++) a[i] = Math.floor(i / n); return a; };
  const add = (geo, mat, name, order) => { const m = new (geo.isPoints ? THREE.Points : THREE.Mesh)(geo, mat); m.name = 'touch ' + name; m.frustumCulled = false; m.visible = false; m.renderOrder = order; root.add(m); return m; }, shader = (vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: 'precision highp int; precision highp sampler2D;\n' + FIELD + FADE + vertexShader, fragmentShader: 'precision highp int; precision highp sampler2D;\n' + fragmentShader, ...o });

  // 1. the ground itself: streaks low over it, waves in the grass, rings and a flattened dish on water, a hollow in sand
  const discGeo = (() => { const A = mobile ? 40 : 64, B = mobile ? 9 : 14, p = [], ix = []; for (let s = 0; s < NS; s++) for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) p.push(i / A * 6.28318, j / B, s); for (let s = 0; s < NS; s++) for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const q = s * (B + 1) * (A + 1) + j * (A + 1) + i; ix.push(q, q + A + 1, q + 1, q + 1, q + A + 1, q + A + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; })();
  const disc = add(discGeo, shader(`varying vec2 vP; varying float vF; flat varying int vS; void main(){ int s=int(position.z+.5); vS=s; float lv=uA[s].w; vec2 w=uA[s].xy+vec2(cos(position.x),sin(position.x))*position.y*uA[s].z; vP=w; if(lv<.004){ gl_Position=vec4(2.,2.,2.,1.); return; } int m=int(cellAt(w,s).g+.5); vec4 v=viewMatrix*vec4(w.x,topAt(w,s,m)+(wetAt(m)?.05:.075),w.y,1.); vF=seen(v); gl_Position=projectionMatrix*v; gl_Position.z-=.0006*gl_Position.w; }`,
    `${FIELD} varying vec2 vP; varying float vF; flat varying int vS; float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(tH(i),tH(i+vec2(1,0)),f.x),mix(tH(i+vec2(0,1)),tH(i+1.),f.x),f.y); }
     float nR(vec2 p, float per){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float a=mod(i.x,per), b=mod(i.x+1.,per); return mix(mix(tH(vec2(a,i.y)),tH(vec2(b,i.y)),f.x),mix(tH(vec2(a,i.y+1.)),tH(vec2(b,i.y+1.)),f.x),f.y); }
     void main(){ int s=vS; vec2 o=vP-uA[s].xy-uD[s].xy*0.; float R=uA[s].z, lv=uA[s].w, r=length(o), q=r/R, sw=uC[s].x, sz=max(uC[s].y,.12); if(q>1.) discard; int m=int(cellAt(vP+(vec2(n2(vP*2.3),n2(vP*2.3+9.))-.5)*uB[s].w*1.3,s).g+.5); if(m==${NONE}) discard;
       float th=atan(o.y,o.x), L=log(r/sz+.35), ph=(th-sw*L)/6.28318, V=uB[s].z, go=uT*(1.1+V*.16), edge=1.-smoothstep(.45,1.,q), pit=max(uC[s].z,.1), dish=1.-smoothstep(pit*.55,pit*1.15,r);
       float k1=nR(vec2(ph*26.,L*2.2-go*1.3),26.), k2=nR(vec2(ph*61.,L*3.4-go*2.1),61.), st=smoothstep(.50,.86,k1*.62+k2*.38+.10*lv)*smoothstep(pit*.5,pit*1.3,r); vec3 c=vec3(0.); float A=0.; vec2 dir=o/max(r,.001); float lit=.5-.5*dot(dir,normalize(vec2(.62,.45)));
       if(m==2||m==3||m==5){ float dry=m==3?.45:1.; vec3 pale=dustOf(m,.9), dark=dustOf(m,.12); float rim=exp(-pow((r-pit*1.12)/(pit*.22),2.)); A=min(.9,st*1.05)*dry*edge; c=mix(dark*1.15,pale*1.05,smoothstep(.30,.62,k2*.55+n2(vP*7.-dir*uT*4.)*.45)*.85+.15); float bowl=dish*(1.-.35*smoothstep(.6,0.,r/pit)), b=clamp(bowl*.50+rim*.42,0.,.62)*lv; float ar=.5+.5*cos(5.*(ph*6.28318-uT*.55)+(n2(vP*.9)-.5)*3.2+(k1-.5)*2.4), sh=smoothstep(.30,.95,ar*.75+k2*.35)*smoothstep(pit*.7,pit*1.5,r)*edge*(m==3?.30:.62)*lv; c=mix(dark*.80,c,A/(A+sh*.9+.001)); A=max(A,sh); vec3 bc=mix(dark,pale,clamp(rim>dish?1.-lit:lit*.85,0.,1.)); float rib=smoothstep(.3,.8,nR(vec2(ph*14.,L*5.),14.)); bc*=.86+.25*rib; c=mix(c,bc,b/(b+A+.001)); A=max(A,b); }
       else if(m==4){ float s2=1./sqrt(sz+.4), gust=nR(vec2(ph*9.,r*1.1*s2-uT*(1.1+V*.10)),9.)*.65+nR(vec2(ph*31.,r*3.2*s2-uT*(1.9+V*.16)),31.)*.35, fine=n2(vP*13.)*.6+n2(vP*31.)*.4, k=smoothstep(.34,.70,gust+(fine-.5)*.42); c=mix(vec3(.050,.066,.020),vec3(.27,.30,.125),k*(.55+.75*fine)); A=(.16+.40*abs(k-.45))*edge*(1.-.35*dish); }
       else if(m==9||m==10||m==11){ float s2=1./sqrt(sz+.35), wob=n2(vP*1.7*s2+3.)*5.+n2(vP*4.6*s2-uT*.7)*2.2, brk=nR(vec2(ph*17.,L*2.-go*.7),17.), f=19.*s2, rp=sin(r*f-uT*(10.+V)+wob)*(.25+.95*brk)+sin(r*f*2.3-uT*(16.+V*1.3)+wob*1.7)*.35*k2, sl=rp*edge;
         float fine=n2(vP*9.-dir*uT*3.)*.55+n2(vP*23.-dir*uT*5.)*.45, band=exp(-pow((r-pit*1.45)/(pit*1.05),2.)), foam=smoothstep(.50,.88,k1*.34+k2*.30+fine*.42+.10*lv*band)*(band+.22*edge*smoothstep(pit,pit*2.,r)), wall=exp(-pow((r-pit*(.93+.14*brk))/(pit*.11+.02),2.))*(.25+.75*fine);
         float hi=smoothstep(.10,1.05,sl*(.45+.8*(1.-lit))+.12); c=mix(vec3(.025,.070,.080),vec3(.50,.64,.70),hi*(.55+.6*fine)); A=(.16+.30*abs(sl))*edge; c=mix(c,vec3(.025,.070,.080),dish*.75); A=max(A,dish*.50*lv); float mist=smoothstep(.3,.9,k2*.6+fine*.4)*edge*smoothstep(pit,pit*1.8,r)*.30, fm=clamp(foam*1.15+wall*.8+mist,0.,1.)*(m==11?.45:1.); c=mix(c,vec3(1.02,1.07,1.10),fm); A=max(A,fm*.82); if(m==11) A*=.75; }
       else { float d=m==8?.40:m==6?.16:m==7?.12:.30; c=dustOf(m,.85); A=st*d*edge; }
       gl_FragColor=vec4(c*mix(.12,1.,uDay),A*smoothstep(0.,.35,lv)*vF*.95); if(gl_FragColor.a<.006) discard; }`, { side: THREE.DoubleSide }), 'disc', 2);

  // 2. grains and drops: up, round and out in a turning spiral, and down again
  const NG = mobile ? T.grainsPhone : T.grains, grainGeo = new THREE.BufferGeometry(); grainGeo.isPoints = true; grainGeo.setAttribute('position', new THREE.BufferAttribute(seeds(NG, 3), 3)); grainGeo.setAttribute('b', new THREE.BufferAttribute(seeds(NG, 1), 1)); grainGeo.setAttribute('sl', new THREE.BufferAttribute(slotsOf(NG), 1));
  const dots = add(grainGeo, shader(`attribute float b, sl; uniform float uTall; varying vec4 vC; flat varying int vM; flat varying float vS; void main(){ int s=int(sl+.5); float lv=uA[s].w; gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; if(lv<.01||b>lv*1.1+.04) return; float T0=mix(.75,1.75,position.z)*(1.+.25*uC[s].y*.4), u=uT/T0+position.x*17., n=floor(u), a=fract(u)*T0; vec3 q=tH3(n*1.37+position.y*311.,position.x*173.+b*57.);
      float R=uA[s].z, V=uB[s].z, r0=max(uC[s].z,.12)*(.45+1.5*sqrt(q.y)), v=V*(.35+.75*q.z*q.z+.15*b); vec2 fl; vec2 from=uA[s].xy-uB[s].xy*a+vec2(cos(q.x*6.28318),sin(q.x*6.28318))*r0; int m=int(cellAt(from,s).g+.5); if(m==${NONE}) return; float many=m==2||m==5?1.:m==3?.42:m==4?.0:wetAt(m)?1.:m==11?.6:m==8?.6:m<2?.35:.12; if(fract(b*7.7+position.y)>many) return;
      vec4 g=goes(s,armed(q.x,step(.62,position.y),uT-a),r0,v,a,fl); float y0=topAt(from,s,m), up=(m==2?.95:m==3?.45:wetAt(m)?.60:m==5?.5:m==11?.42:.30)*V*(.35+.8*q.y*b)+.4, y=y0+up*a-4.905*a*a*(m==2?.62:1.); int m2=int(cellAt(g.xy,s).g+.5); if(m2==${NONE}) return; float fl0=topAt(g.xy,s,m2), still=0.; if(y<fl0+.015){ y=fl0+.02; still=1.; if(wetAt(m)||m==11) return; }
      vec4 vv=viewMatrix*vec4(g.x,y,g.y,1.); float size=(m==8?.035:wetAt(m)||m==11?.034:m==2?.030:.034)*(.6+.9*position.y)*(1.+.35*sqrt(uC[s].y)); gl_Position=projectionMatrix*vv; bool pinch=m==2||m==3||m==5; gl_PointSize=pinch?clamp(size*uTall/-vv.z*(3.2+5.*a),3.,34.):clamp(size*uTall/-vv.z,1.6,9.); vM=pinch?m+20:m; vS=position.y*97.+n;  float o=smoothstep(0.,.06,a)*(1.-smoothstep(.72,1.,a/T0))*seen(vv)*smoothstep(0.,.1,lv); vC=vec4((wetAt(m)||m==11?mix(vec3(.55,.63,.66),vec3(1.05),position.z):m==3?vec3(.30,.225,.145):m==5?vec3(.10,.068,.042):m==2?mix(vec3(.24,.17,.10),vec3(.95,.74,.50),position.z*position.z):vec3(.30,.275,.24)*(.6+.8*position.z)),o*(1.-still*.45)); }`,
    'uniform float uDay; varying vec4 vC; flat varying int vM; flat varying float vS; void main(){ vec2 p=gl_PointCoord-.5; float r=length(p); if(r>.5) discard; if(vM>=20){ vec2 q=p*7.+3.5, i=floor(q), h=fract(sin(vec2(dot(i,vec2(12.99,78.23)),dot(i,vec2(39.35,11.14)))+vS)*43758.5); float d=length(fract(q)-.25-.5*h); float o=step(.62+r*.55,fract(h.x*7.3+h.y*3.1))*smoothstep(.27,.15,d); if(o<.05) discard; gl_FragColor=vec4(vC.rgb*mix(.12,1.,uDay)*(.7+.6*h.y),vC.a*o*.9); return; } float w=vM>=9?1.-.45*smoothstep(.1,.45,r):1.; gl_FragColor=vec4(vC.rgb*mix(.12,1.,uDay)*w,vC.a*(vM>=9?.75:.95)); }'), 'grains', 5);

  // 3. haze and streaks: soft clouds that roll outwards, and long thin ones close to the ground, laid along the flow
  const plane = new THREE.PlaneGeometry(1, 1), inst = (n) => { const g = new THREE.InstancedBufferGeometry(); g.index = plane.index; g.setAttribute('position', plane.attributes.position); g.setAttribute('r', new THREE.InstancedBufferAttribute(seeds(n, 4), 4)); g.setAttribute('sl', new THREE.InstancedBufferAttribute(slotsOf(n), 1)); g.instanceCount = n * NS; return g; };
  const NH = mobile ? T.hazePhone : T.haze, haze = add(inst(NH), shader(`attribute vec4 r; attribute float sl; varying vec2 v; varying vec4 f; flat varying int vM; varying float lit; void main(){ int s=int(sl+.5); float lv=uA[s].w; gl_Position=vec4(2.,2.,2.,1.); if(lv<.01||r.w>lv*.8+.3) return; bool thin=r.z<.40; float T0=thin?mix(.6,1.1,r.y):mix(1.2,2.4,r.y), u=uT/T0+r.x*13., n=floor(u), a=fract(u)*T0; vec3 q=tH3(n*2.11+r.y*197.,r.x*91.+r.z*33.);
      float V=uB[s].z, R=uA[s].z, pit=max(uC[s].z,.12), r0=pit*(.8+1.2*q.y), sp=V*(thin?.75+.5*q.z:.42+.3*q.z); vec2 fl; vec2 from=uA[s].xy-uB[s].xy*a+vec2(cos(q.x*6.28318),sin(q.x*6.28318))*r0; int m=int(cellAt(from,s).g+.5); if(m==${NONE}||m==7) return; vec4 g=goes(s,armed(q.x,thin?.55:step(.6,r.x),uT-a),r0,sp,a,fl); int m2=int(cellAt(g.xy,s).g+.5); if(m2==${NONE}) return;
      float thick=m==2?.62:m==3?.12:m==4?.08:m==5?.36:m==9?.30:m==10?.34:m==11?.22:m==8?.22:m==6?.07:.17, sc=sqrt(max(uC[s].y,.15)), e=a/T0, size=thin?0.:(.55+2.1*sqrt(e))*sc*(.8+.6*r.x), y=topAt(g.xy,s,m2)+(thin?.05+.22*r.x*sc:size*.34+(.3+1.5*q.z)*e*e*sc*(m==2||m>=9?1.35:.7)); vec3 c=vec3(g.x,y,g.y); v=position.xy*2.; lit=clamp(position.y*1.6+.5,0.,1.); vec4 vv;
      if(thin){ vec3 d=vec3(fl.x,0.,fl.y), w=normalize(cross(d,c-cameraPosition)); float len=(.5+1.3*r.y)*sc*(.5+V*.10); vv=viewMatrix*vec4(c+d*position.x*len+w*position.y*(.07+.13*r.x)*sc,1.); } else { float t=r.x*6.28+uC[s].x*a*.9; vec2 k=mat2(cos(t),sin(t),-sin(t),cos(t))*position.xy*size; vv=viewMatrix*vec4(c,1.); vv.xy+=k; vv.z+=size*.2; lit=clamp(k.y/max(size,.01)*1.1+.45,0.,1.); }
      f=vec4(r.x*9.,e,thick*(thin?1.3:.62+.36*sc)*seen(vv)*smoothstep(0.,.25,lv)*smoothstep(0.,.14,e)*(1.-smoothstep(.45,1.,e)),thin?1.:0.); vM=m; if(!thin){ float mid=-(viewMatrix*vec4(uA[s].x,c.y,uA[s].y,1.)).z; f.z*=mix(.20,1.,smoothstep(.55,1.02,-vv.z/max(mid,.1)))*smoothstep(.8,4.,-vv.z); }      // clouds between you and the craft stay thin: you must see where you fly
      gl_Position=projectionMatrix*vv; }`,
    `${FIELD} varying vec2 v; varying vec4 f; flat varying int vM; varying float lit; float n2(vec2 p){ vec2 i=floor(p), k=fract(p); k=k*k*(3.-2.*k); return mix(mix(tH(i),tH(i+vec2(1,0)),k.x),mix(tH(i+vec2(0,1)),tH(i+1.),k.x),k.y); }
     void main(){ float A; if(f.w>.5) A=(1.-smoothstep(.0,1.,abs(v.y)))*(1.-smoothstep(.2,1.,abs(v.x)))*(.45+.75*n2(vec2(v.x*3.+f.x,v.y*1.5+f.x))); else { vec2 p=v*1.8+f.x*7.; float t=n2(p)*.6+n2(p*2.6+f.y)*.4; A=smoothstep(1.,.1,length(v)+(t-.5)*1.1); } A*=f.z; if(A<.006) discard; gl_FragColor=vec4(dustOf(vM,lit*(f.w>.5?1.:.85)+.1)*mix(.10,1.,uDay),A); }`), 'haze', 6);

  // 4. light things that tumble along: leaves over grass, paper and leaves on roads, small stones on roofs
  const NL = mobile ? T.scrapsPhone : T.scraps, scraps = add(inst(NL), shader(`attribute vec4 r; attribute float sl; varying vec2 v; varying vec3 c; varying float o; flat varying int kind; void main(){ int s=int(sl+.5); float lv=uA[s].w; gl_Position=vec4(2.,2.,2.,1.); if(lv<.02||r.w>lv*1.2) return; float T0=mix(1.7,3.4,r.y), u=uT/T0+r.x*11., n=floor(u), a=fract(u)*T0; vec3 q=tH3(n*3.7+r.z*211.,r.x*67.); float V=uB[s].z, r0=max(uC[s].z,.15)*(.7+1.8*q.y); vec2 fl; vec2 from=uA[s].xy-uB[s].xy*a+vec2(cos(q.x*6.28318),sin(q.x*6.28318))*r0; int m=int(cellAt(from,s).g+.5); if(m>=9||m==2||m==3||m==7) return; bool grass=m==4||m==5, stone=m==8, paper=!grass&&!stone&&r.z>.55; if(!grass&&!stone&&r.y>.62) return;
      vec4 g=goes(s,q.x*6.28318,r0,V*(stone?.34:.40+.3*q.z),a,fl); int m2=int(cellAt(g.xy,s).g+.5); if(m2==${NONE}) return; float y; if(stone){ float h=abs(sin(a*9.*(1.+r.x)))*.10*exp(-a*.8)*(1.+V*.05); y=h+.02; } else { float up=V*(.20+.25*q.y); y=max(.03,up*a*exp(-a*.9)+.12*sin(a*7.+r.x*30.)*exp(-a*.5)); }
      y+=topAt(g.xy,s,m2); float sz=stone?.045*(.7+.8*r.x):paper?.15+.12*r.x:.055+.045*r.x, t1=(stone?14.:7.)*a*(r.x-.3)+r.y*20., t2=a*5.*(.5+r.z)+r.x*9.; if(m==11) t2=.2; vec3 X=vec3(cos(t1),0.,sin(t1)), Y=normalize(vec3(-sin(t1)*sin(t2),cos(t2),cos(t1)*sin(t2))); vec4 vv=viewMatrix*vec4(vec3(g.x,y,g.y)+X*position.x*sz+Y*position.y*sz*(paper?.75:.6),1.); v=position.xy*2.; kind=paper?1:stone?2:0; float l=.62+.38*abs(Y.x*.5+Y.z*.7);
      c=(paper?mix(vec3(.80,.77,.70),vec3(.62,.60,.56),r.x):stone?vec3(.36,.34,.31):r.x<.6?vec3(.23,.29,.08):vec3(.42,.29,.11))*l; o=smoothstep(0.,.08,a)*(1.-smoothstep(.75,1.,a/T0))*seen(vv)*smoothstep(0.,.12,lv); gl_Position=projectionMatrix*vv; }`,
    'uniform float uDay; varying vec2 v; varying vec3 c; varying float o; flat varying int kind; void main(){ if(kind==0&&abs(v.y)>1.-v.x*v.x) discard; if(kind==2&&dot(v,v)>.8) discard; gl_FragColor=vec4(c*mix(.12,1.,uDay)*(kind==0?1.-.25*smoothstep(.12,.0,abs(v.y)):1.),o); }', { side: THREE.DoubleSide }), 'scraps', 5);

  // 5. grass: tufts that stand still in the world, rise only where it blows, and bend outwards in waves
  const NB = mobile ? T.tuftsPhone : T.tufts, tuftGeo = (() => { const g = new THREE.InstancedBufferGeometry(), p = []; for (let i = 0; i < 4; i++) { const a = i * 1.7 + .4, x = Math.cos(a) * .5, z = Math.sin(a) * .5, w = .11, c = Math.cos(a * 2.3) * w, s = Math.sin(a * 2.3) * w; p.push(x - c, 0, z - s, x + c, 0, z + s, x + c * .1, .72 + i % 2 * .28, z + s * .1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('r', new THREE.InstancedBufferAttribute(seeds(NB, 4), 4)); g.setAttribute('sl', new THREE.InstancedBufferAttribute(slotsOf(NB), 1)); g.instanceCount = NB * NS; return g; })();
  const grass = add(tuftGeo, shader(`attribute vec4 r; attribute float sl; varying vec4 c; void main(){ int s=int(sl+.5); float lv=uA[s].w, S=uA[s].z*1.7; gl_Position=vec4(2.,2.,2.,1.); if(lv<.01) return; vec2 w=(fract(r.xy-uA[s].xy/S)-.5)*S+uA[s].xy, o=w-uA[s].xy; if(int(cellAt(w,s).g+.5)!=4) return; float d=length(o), q=d/uA[s].z, k=1.-smoothstep(.5,.84,q); if(k<=0.) return; float sc=sqrt(uA[s].z/5.), hh=(.13+.10*r.z)*sc*smoothstep(0.,.3,lv*k), wave=.5+.5*sin(d*(4.4/sc)-uT*(6.+uB[s].z*.4)+r.w*1.6), b=clamp(lv*(.45+.75*wave)*(1.25-q),0.,1.35); vec2 dir=normalize(o+vec2(-o.y,o.x)*uC[s].x*.6+.001+uD[s].xy*2.); float y=position.y, a=b*y; vec3 p=vec3(w.x,landAt(w,s)+.04,w.y)+vec3(position.x,0.,position.z)*.20*sc+vec3(dir.x*sin(a)*y,cos(a)*y,dir.y*sin(a)*y)*hh; vec4 vv=viewMatrix*vec4(p,1.); c=vec4(mix(vec3(.05,.065,.02),mix(vec3(.15,.185,.06),vec3(.34,.37,.16),b*.8*r.z+.25*wave),y),seen(vv)); gl_Position=projectionMatrix*vv; }`,
    'uniform float uDay; varying vec4 c; void main(){ if(c.a<.05) discard; gl_FragColor=vec4(c.rgb*mix(.12,1.,uDay),1.); }', { side: THREE.DoubleSide, transparent: false, depthWrite: true }), 'grass', 0);
  const parts = [disc, dots, haze, scraps, grass];

  /** something that blows downwards from (x, y, z): call it every frame, stop calling and it dies away. id: who (any value). power: 1 a flight suit, 4 a helicopter, .15 a small drone.
   *  size: half the width of the jet in metres (suit .5, drone .25, quad .9, helicopter 4.5). vx, vz: how fast it moves. dir: { x, z } when it blows sideways, like a jet engine */
  function hover({ id = 'me', x, y, z, power = 1, size = .5, vx = 0, vz = 0, dir = null }) {
    if (!Number.isFinite(x + y + z)) return 0; const g = levelAt(x, z, y), h = Math.max(0, y - g), top = 2.5 + size * 3.4 + power * 1.6, near = 1 - h / top; if (near <= 0) return 0; let o = null; for (const q of H) if (q.on && q.who === id) o = q; if (!visible(x, y, z, T.far + 20) && !o) return 0;
    if (!o) { for (const q of H) if (!q.on) { o = q; break; } if (!o) { const w = H.reduce((a, b) => (a.k < b.k ? a : b)); if (w.k > .25) return 0; o = w; } o.on = true; o.who = id; o.k = 0; o.ready = false; o.at = 0; o.spin = 1; o.dug = 0; o.vx = vx; o.vz = vz; o.size = -1; }
    if (Math.abs(o.size - size) > .02) { o.size = size; o.reach = 2.4 + size * 4.1; o.cell = o.reach * 2.35 / CN; keyX.fill(1 << 30, o.i * CN * CN, (o.i + 1) * CN * CN); o.ready = false; }
    o.seen = clock; o.x = x; o.y = y; o.z = z; o.g = g; o.vx = clamp(vx, -40, 40); o.vz = clamp(vz, -40, 40); o.dx = dir?.x || 0; o.dz = dir?.z || 0; o.want = clamp(power / (.25 + power * .75), 0, 1.15) * Math.pow(near, .8) * clamp(.35 + .65 * power, 0, 1); o.blow = (2.6 + 4.2 * Math.sqrt(power)) * (.45 + .55 * near); return o.k;
  }
  /** a craft from craft.js, or the suit: hover with the size, power and speed worked out. Call it every frame while it flies */
  const air = { id: '', x: 0, y: 0, z: 0, power: 1, size: 1, vx: 0, vz: 0, dir: null }, aft = { x: 0, z: 0 };
  function craft(c) {
    const S = c.S, s = c.state, k = c.spool ?? 1, Z = S.size || 1; air.id = c; air.x = s.x; air.y = s.y; air.z = s.z; air.vx = c.v?.x || 0; air.vz = c.v?.z || 0; air.dir = null;
    if (S.kind === 'heli') { if (k < .2) return 0; air.size = 4.5 * Math.pow(Z, 1.2); air.power = 4 * Math.pow(Z, 1.35) * k; } else if (S.float) { if (k < .2) return 0; air.size = 1.6; air.power = .5 * k; }
    else if (S.jet) { if (k < .3) return 0; const sn = Math.sin(s.h), cs = Math.cos(s.h); aft.x = -sn; aft.z = -cs; air.dir = aft; air.x -= sn * 9; air.z -= cs * 9; air.y += .8; air.vx = air.vz = 0; air.size = 1.8; air.power = 3 * k; } else return 0; return hover(air);
  }
  function suit(P, thrust = 1, v = null) { F.air = true; F.vy = v ? Math.max(-14, v.y) : -4; air.id = 'suit'; air.x = P.x; air.y = P.y; air.z = P.z; air.power = .8 + thrust; air.size = .5; air.vx = v?.x || 0; air.vz = v?.z || 0; air.dir = null; return hover(air); }
  function survey(o) { // refresh the few cells of the little map that have come into reach
    const c = o.cell, base = o.i * CN * CN, i0 = Math.floor(o.x / c) - CN / 2, j0 = Math.floor(o.z / c) - CN / 2, all = CN * CN; let left = mobile ? T.scanPhone : T.scan, seen = 0, some = false;
    for (; seen < all && left > 0; seen++) { const n = o.at = (o.at + 1) % all, tx = n % CN, tz = (n - tx) / CN, i = i0 + (((tx - i0) % CN) + CN) % CN, j = j0 + (((tz - j0) % CN) + CN) % CN, q = base + n; if (keyX[q] === i && keyZ[q] === j) continue; keyX[q] = i; keyZ[q] = j; left--; some = true; const x = (i + .5) * c, z = (j + .5) * c; let h = city.heightAt(x, z), code; const r = city.roofAt ? city.roofAt(x, z) : 0;
      if (r > 2 && o.y > r - .6) { h = r; code = FEEL[wetK > .3 && puddleAt(x, z) ? 'puddle' : 'gravel'].code; } else if (r > 2 && city.resolveCircle(x, z, .05).hit) code = NONE; else code = o.y > 2.4 && o.g > 2.4 && o.g - h > 2 ? NONE : FEEL[feel(x, z, 0)].code; map[q * 2] = h; map[q * 2 + 1] = code; }
    if (some) tex.needsUpdate = true; if (seen >= all) o.ready = true;
  }
  function blowing(dt) {
    let any = false; for (const o of H) { const a = U.uA.value[o.i]; if (!o.on) { a.w = 0; continue; } if (clock - o.seen > .12) o.want = 0; survey(o); const to = o.ready ? o.want : 0; o.k += (to - o.k) * (1 - Math.exp(-dt * (to > o.k ? T.rise : T.fall) * 1.6)); if (o.want === 0 && o.k < .012) { o.on = false; o.who = null; a.w = 0; continue; } any = true;
      a.set(o.x, o.z, o.reach, o.k); U.uB.value[o.i].set(o.vx, o.vz, o.blow, o.cell); U.uC.value[o.i].set(.85, o.size, .28 + o.size * .8, 0); U.uD.value[o.i].set(o.dx, o.dz, 0, 0); const w = U.uW.value[o.i]; if (city.isWater(o.x, o.z) && city.waveAt) { const e = o.reach * .5, c = city.waveAt(o.x, o.z), l = city.waveAt(o.x - e, o.z), r = city.waveAt(o.x + e, o.z), n = city.waveAt(o.x, o.z - e), s = city.waveAt(o.x, o.z + e); w.set(c + .02, (r - l) / (2 * e), (s - n) / (2 * e), 0); } else w.set(T.sea + .04, 0, 0, 0);
      // it stays over dry sand: a hollow is left behind. Light things nearby are pushed away
      const still = Math.hypot(o.vx, o.vz) < 1.5; o.over = o.k > .1 ? feel(o.x, o.z, o.g > 2.4 ? o.g + .5 : 0) : ''; o.dug = still && o.k > .45 && (o.over === 'sand') ? o.dug + dt : 0; if (o.dug > 1.6) { o.dug = -3; debris.mark('sand', 'crater', o.x, o.z, clamp(.7 + o.size * .9, .6, 4.5), 0); } if (o.k > .35 && (o.nudge = (o.nudge || 0) - dt) < 0) { o.nudge = .25; props?.push?.(o.x, o.z, o.size + 1, 2.2 * o.k * Math.sqrt(o.blow)); } }
    for (const m of parts) m.visible = any; return any;
  }

  function update(dt, camera) {
    clock += dt; camera.getWorldPosition(cam); camera.getWorldDirection(eye); const w = weather?.() || 0; rain = w; wetK = clamp(wetK + (w > .05 ? dt * .05 * w : -dt * .012), 0, 1); if (api.wet != null) wetK = api.wet; tu.tT.value = U.uT.value = clock; U.uWind.value.set(debris.wind.x, debris.wind.z); if (renderer) U.uTall.value = renderer.domElement.height * .9; traces.visible = clock < tEnd; blowing(dt);
  }
  function clear() { for (const o of H) { o.on = false; o.k = 0; o.who = null; } for (const m of parts) m.visible = false; for (let i = 0; i < NT * 4; i++) tP.array[i * 3 + 1] = -500; for (const [a] of ATT) { a.clearUpdateRanges(); a.needsUpdate = true; } wiped = true; tEnd = 0; traces.visible = false; F.sx = null; F.step = undefined; damp = 0; for (const q of rigs) { q.who = null; q.seen = -9; q.soaked = 0; } }
  const api = { feel, touch, hover, craft, suit, foot, wheels, trail, print, update, clear, metal: null, wet: null, FEEL, COARSE, hovers: H, get state() { return { prints: laid, shown: traces.visible, hover: H.map((o) => [o.on, +o.k.toFixed(2), o.over]), damp: +damp.toFixed(2), wet: +wetK.toFixed(2), rain }; } };
  return api;
}
