// SPLASH - what the sea does when somebody goes into it or bursts out of it: a crown of water, a column, a hole that closes, rings of foam and waves, a trail of bubbles below, and water that streams and drips off afterwards.
// Spray, loose drops and running ripples belong to the ground system (touch.js and its pools in debris.js; main.js hands it over with use()). Only what that has no shape for is drawn here: the crown, the hole with its foam, bubbles.
// Five meshes, made once. The size of everything comes from the speed.
import * as THREE from 'three';
const T = { slow: 3, fast: 90, crown: 1.15, disc: 4.2, stream: 1.1, drip: 5, dry: 11 };      // m/s for the smallest and biggest splash; seconds: crown, foam on the water, water streaming off, dripping, and until the shine is dry
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, R = (a, b) => a + Math.random() * (b - a);
const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}';

export function createSplash({ scene, city, puff, noise, tone, mobile = false }) {
  // a wall of water standing in a ring. u.x round it, u.y from the surface to the rim; a: 0..1 through its life; tall and wide in metres; jet: 1 for the thin column that shoots up when the hole closes
  const sheetGeo = new THREE.PlaneGeometry(1, 1, mobile ? 40 : 64, 9), discGeo = new THREE.RingGeometry(.02, 1, mobile ? 28 : 40, 9).rotateX(-Math.PI / 2);
  const sheet = () => { const m = new THREE.Mesh(sheetGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { a: { value: 0 }, tall: { value: 1 }, wide: { value: 1 }, jet: { value: 0 }, seed: { value: 0 }, day: { value: 1 } },
    vertexShader: `uniform float a,tall,wide,jet,seed;varying vec2 u;varying float lift;${NOISE}
      void main(){u=vec2(position.x+.5,position.y+.5);float w=u.x*6.2832,s=n(vec2(cos(w),sin(w))*2.6+seed),f=n(vec2(cos(w),sin(w))*7.+seed*2.),up=a*(1.-a)*4.;
      float H=tall*up*mix(.55+.45*s+.55*pow(f,3.)*u.y,1.,jet),r=mix(wide*(.35+.9*sqrt(a))*(1.+u.y*u.y*.42*(1.+f*.5)),wide*.16*(1.-u.y*.75)*(1.+f*.4),jet);lift=u.y;
      vec3 p=vec3(cos(w)*r,H*u.y-(1.-jet)*.25,sin(w)*r);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float a,seed,jet,day;varying vec2 u;varying float lift;${NOISE}
      void main(){float w=u.x*6.2832;vec2 q=vec2(cos(w),sin(w));float g=n(vec2(u.x*46.,u.y*7.-a*9.)+seed)*.6+n(vec2(u.x*110.,u.y*15.-a*16.)+seed)*.4,hole=smoothstep(lift*.62+a*.42,lift*.62+a*.42+.16,g+.22);
      float k=hole*(1.-smoothstep(.62,1.,a))*mix(.5+.4*lift,.8,jet);vec3 c=mix(vec3(.30,.62,.60),vec3(.93,.98,.98),smoothstep(.2,.9,g+lift*.4));gl_FragColor=vec4(c*mix(.34,1.,day),k);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); m.visible = false; m.frustumCulled = false; m.renderOrder = 6; m.name = 'splash'; scene.add(m); return { m, t: 9, dur: 1, U: m.material.uniforms }; };
  // the water around it: a dark hole that closes, and torn foam
  const flat = () => { const m = new THREE.Mesh(discGeo.clone(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, uniforms: { a: { value: 0 }, size: { value: 1 }, hole: { value: 1 }, seed: { value: 0 }, day: { value: 1 } }, vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p;uniform float a,size,hole,seed,day;${NOISE}
      void main(){float r=length(p)*size,A=a*${T.disc.toFixed(1)};vec2 q=p*size;float g=n(q*1.3+seed)*.55+n(q*3.7-seed)*.45,o=hole*(1.-smoothstep(.16,.62,A)),pit=o*smoothstep(hole*1.25,hole*.5,r)*step(.01,o);
            float foam=smoothstep(.42,.70,g+.34*exp(-r*r/(hole*hole*(2.+A*7.)))-A*.075)*smoothstep(hole*(2.1+A*1.4),hole*.4,r);
      float fade=1.-smoothstep(.45,1.,a),k=clamp(foam*.9,0.,1.)*fade*smoothstep(1.,.86,length(p));vec3 c=mix(vec3(.90,.97,.96)*mix(.34,1.,day),vec3(.004,.05,.06),pit);gl_FragColor=vec4(c,max(k*(1.-pit),pit*.82));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); m.visible = false; m.frustumCulled = false; m.renderOrder = 3; m.name = 'splash-rings'; scene.add(m); return { m, t: 9, dur: T.disc, U: m.material.uniforms, at: m.geometry.attributes.position }; };
  const crowns = [sheet(), sheet()], jets = [sheet()], discs = [flat(), flat()]; let nc = 0, nd = 0, wait = 0, day = 1, wet = 0, off = 9, tick = 0, hum = 0; const late = { x: 0, z: 0, s: 0 };
  const few = (n) => Math.round(n * (mobile ? .5 : 1));
  function crown(o, x, z, tall, wide, dur, jet = 0) { o.t = 0; o.dur = dur; o.m.position.set(x, city.waveAt(x, z), z); o.U.tall.value = tall; o.U.wide.value = wide; o.U.jet.value = jet; o.U.seed.value = R(0, 50); }
  function rings(x, z, size, hole) { const o = discs[nd = (nd + 1) % 2]; o.t = 0; o.m.position.set(x, city.waveAt(x, z), z); o.U.size.value = size; o.U.hole.value = hole; o.U.seed.value = R(0, 50); o.m.scale.set(size, 1, size); }
  const size = (V) => smooth(T.slow, T.fast, V) ** .7;
let pool = null; const hit = { x: 0, y: 0, z: 0, kind: 'land', power: 1, size: 1, dir: null, on: 'water' };
  const drop = (x, y, z, vx, vy, vz, s) => pool?.grain(3, x, y, z, vx, vy, vz, s, 2.2);
  function spray(x, z, n, out, up, k) {
    if (!pool) return; const y = city.waveAt(x, z); hit.x = x; hit.y = y; hit.z = z; hit.power = 1 + up * .35; hit.size = 1 + k; pool.touch?.touch(hit); pool.mark('water', 'ring', x, z, 2.5 + up * .5);
    for (let i = 0; i < few(n); i++) { const a = R(0, 6.283), q = R(.5, 1); drop(x + Math.cos(a) * k, y + .1, z + Math.sin(a) * k, Math.cos(a) * out * q, up * R(.45, 1), Math.sin(a) * out * q, R(.03, .09)); }
  }
  return {
    /** the pools of debris.js, with touch.js on top */ use(debris) { pool = debris; },
    get wet() { return wet; },
    /** into the water at V m/s; steep 0..1: straight down or skimming in */
    enter(x, z, V, steep) {
      const s = size(V), w = 1 + s * 2.6; wet = 1; off = 9; crown(crowns[nc = (nc + 1) % 2], x, z, (1 + s * 8) * (.45 + .55 * steep), w, T.crown * (.75 + s * .6)); rings(x, z, 7 + s * 17, w * .8); spray(x, z, 14 + s * 46, 2 + s * 9, 3 + s * 15, w * .5); late.x = x; late.z = z; late.s = s * (.4 + .6 * steep); wait = .34 + s * .2;
      noise('lowpass', 900 + s * 2600, 160, .6 + s * .9, .25 + s * .4, .5); noise('highpass', 2600, 1200, .5 + s * .8, .05 + s * .12, .5); tone('sine', 120 - s * 50, 34, .3 + s * .5, .14 + s * .5);
    },
    /** out of it: everything goes up instead of out */
    leave(x, z, V, vx, vz) {
      const s = size(V), w = .8 + s * 1.7, y = city.waveAt(x, z); wet = 1; off = 0; wait = 0; crown(crowns[nc = (nc + 1) % 2], x, z, 1.4 + s * 9, w, T.crown * (.8 + s * .45)); rings(x, z, 6 + s * 13, w * .7); spray(x, z, 12 + s * 34, 1 + s * 4, 4 + s * 17, w * .35);
      for (let i = 0; i < few(10 + s * 26); i++) pool?.dust(x + R(-.4, .4), y + R(0, .8), z + R(-.4, .4), .3, R(.7, 1.7), R(.6, 1.2), V * R(.12, .45), .5, vx * R(.1, .5), vz * R(.1, .5), 'steam');      // drawn up behind
      noise('bandpass', 500, 2600 + s * 1800, .45 + s * .5, .16 + s * .32, .6); noise('lowpass', 1600, 300, .7 + s * .6, .14 + s * .22, .5); tone('sine', 60, 130 + s * 60, .28, .1 + s * .22);
    },
    /** every frame. me: { x, y, z, vx, vy, vz, deep, on }, spots(i, out): hands and boots, for the drops; light 0..1 */
    update(dt, me, spots, out, light = 1) {
      day = light; for (const o of crowns) step(o, dt); step(jets[0], dt); for (const o of discs) { step(o, dt); if (o.m.visible) { const S = o.U.size.value, p = o.m.position; for (let i = 0; i < o.at.count; i++) o.at.setY(i, city.waveAt(p.x + o.at.getX(i) * S, p.z + o.at.getZ(i) * S) - p.y + .05); o.at.needsUpdate = true; } }
      if (wait > 0 && (wait -= dt) <= 0 && late.s > .08) { const s = late.s; crown(jets[0], late.x, late.z, 2 + s * 12, 1.4 + s * 2.6, .9 + s * .5, 1); spray(late.x, late.z, 6 + s * 14, 1 + s * 1.5, 6 + s * 13, .2); noise('lowpass', 700, 200, .5, .1 + s * .22, .7); }      // the hole shuts and throws up a column
      if (!me.on) { wet = 0; return; } const sp = Math.hypot(me.vx, me.vy, me.vz);
      if (me.deep) { wet = 1; off = 9; tick -= dt * (14 + Math.min(sp, 60) * 2.2) * (mobile ? .5 : 1); while (tick < 0) { tick++; const q = Math.random() * dt, big = Math.random() < .12; puff(me.x - me.vx * q + R(-.35, .35), me.y + R(.1, 1.6) - me.vy * q, me.z - me.vz * q + R(-.35, .35), { life: R(.8, 2.2), vx: me.vx * .12 + R(-.5, .5), vy: R(.7, 2.2), vz: me.vz * .12 + R(-.5, .5), s0: big ? .14 : .04, s1: big ? .36 : .14, r: .72, g: .95, b: 1, a: .6, drag: 1.2 }); } if ((hum -= dt) < 0) { hum = R(.25, .7); tone('sine', R(240, 420), R(500, 900), .08, .02); } return; }
      off += dt; if (wet > 0) wet = Math.max(0, wet - dt / T.dry * (1 + Math.min(sp, 120) * .02)); if (off > T.drip) return;
      const run = 1 - smooth(.2, T.stream, off); tick -= dt * (run * 70 + 11 * (1 - off / T.drip)) * (mobile ? .55 : 1); while (tick < 0) { tick++; spots((Math.random() * 4) | 0, out); drop(out.x + R(-.12, .12), out.y + R(-.1, .5) * run, out.z + R(-.12, .12), me.vx * .55 + R(-.4, .4), me.vy * .5 - R(0, .8), me.vz * .55 + R(-.4, .4), run > .1 ? R(.02, .05) : R(.012, .024)); } if (off > T.stream && (hum -= dt) < 0) { hum = R(.12, .5); tone('sine', R(900, 1700), R(500, 800), .05, .018); }
    },
    dispose() { for (const o of [...crowns, ...jets, ...discs]) { o.m.removeFromParent(); o.m.material.dispose(); } for (const o of discs) o.m.geometry.dispose(); sheetGeo.dispose(); discGeo.dispose(); },
    meshes: [...crowns, ...jets, ...discs].map((o) => o.m),
  };
  function step(o, dt) { if (o.t >= 1) { o.m.visible = false; return; } o.t += dt / o.dur; o.U.a.value = Math.min(1, o.t); o.U.day.value = day; o.m.visible = o.t < 1; }
}
