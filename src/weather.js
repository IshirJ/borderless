// WEATHER - the hour of the day, cloud, rain, storm and mist, and what a great speed does to the air around you.
// Every fogged material already receives fogColor and fogNear, so those two carry the news to all of them at once:
//   fogColor = colour of the air, fogNear = whole part: how strongly the sun glows in it (percent), fraction: how wet the ground is.
import * as THREE from 'three';

// hour, sun colour, sun, light from the sky on flat ground, colour of the air, sun glow in the air, exposure.
// A grey card at noon is four parts sun to one part sky (five times as bright in the sun as in the shade), under full cloud about one and a half times
const DAY = [
  [0, '#8fb0ff', .44, .048, [.016, .024, .050], 0, 1.7], [4.8, '#8fb0ff', .44, .048, [.016, .024, .050], 0, 1.7], [6.3, '#ff9f78', 2.4, .30, [.60, .50, .60], .6, 1.25],
  [8.2, '#ffe2c0', 6.4, .85, [1, 1.01, 1.03], .7, .9], [12.5, '#fff3e0', 8, 1.37, [.92, 1.05, 1.18], .25, .78], [16, '#ffe9cc', 7.4, .86, [.96, 1.02, 1.08], .6, .9], [17.4, '#ffd6ab', 6.8, .55, [1, 1, 1], 1, 1.1],
  [18.6, '#ffb070', 5, .42, [.86, .74, .74], 1, 1.2], [19.5, '#ff7d52', 1.7, .19, [.42, .28, .40], .8, 1.4], [20.6, '#8fb0ff', .44, .048, [.016, .024, .050], 0, 1.7], [24, '#8fb0ff', .44, .048, [.016, .024, .050], 0, 1.7],
].map((k) => { const c = new THREE.Color(k[1]); return [k[0], c.r, c.g, c.b, k[2], k[3], ...k[4], k[5], k[6]]; });
// hour, height of the sun above the horizon in degrees. Before 5 and after half past 20 it is the moon
const HIGH = [[0, 40], [4.8, 40], [5.4, 3], [6.3, 8], [8.2, 26], [12.5, 49], [16, 30], [17.4, 15.3], [18.6, 8], [19.5, 4], [20.05, 4], [20.6, 40], [24, 40]];
/** degrees: how high it stands and which way (measured from +x towards +z). At golden hour it stands where the city was first lit from; it comes round about five degrees an hour */
export function sunAt(hour, out = {}) {
  let i = 1; while (i < HIGH.length - 1 && HIGH[i][0] < hour) i++; const [a, p] = HIGH[i - 1], [b, q] = HIGH[i];
  out.high = p + (q - p) * Math.min(1, Math.max(0, (hour - a) / (b - a)));
  const east = 131 - (17.4 - 5.4) * 5.3; out.round = hour > 20.05 || hour < 4.8 ? 142 : hour < 5.4 ? 142 + (east - 142) * (hour - 4.8) / .6 : 131 - (17.4 - hour) * 5.3;
  return out;
}
/** light each photographed sky sheds on flat ground (the golden hour's, the day's), measured from the files with the sun left out */
export const SKY_LIGHT = [.639, 1.508];
export const SKIES = { clear: { cloud: 0, rain: 0, mist: 0 }, cloudy: { cloud: .75, rain: 0, mist: .15 }, rain: { cloud: .92, rain: .6, mist: .35 }, storm: { cloud: 1, rain: 1, mist: .5 }, mist: { cloud: .6, rain: 0, mist: 1 } };
export const HOURS = { auto: ['Moves on', null], golden: ['Golden hour', 17.4], noon: ['Noon', 12.5], dusk: ['Dusk', 19.4], night: ['Night', 23], dawn: ['Dawn', 6.4] };
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** call before any material is compiled: rain darkens what faces up and leaves mirrors of water in the dips */
export function patchWet(chunks) {
  chunks.lights_physical_fragment = `#ifdef USE_FOG
  { float wet=fract(fogNear); if(wet>.01){ vec3 wN=(vec4(normal,0.)*viewMatrix).xyz, wP=cameraPosition+(vec4(vFogP,0.)*viewMatrix).xyz; float up=smoothstep(.55,.97,wN.y);
    vec2 q=wP.xz*.21, i=floor(q), f=fract(q); f=f*f*(3.-2.*f);
    #define WH(o) fract(sin(dot(i+o,vec2(127.1,311.7)))*43758.5453)
    float n=mix(mix(WH(vec2(0.)),WH(vec2(1.,0.)),f.x),mix(WH(vec2(0.,1.)),WH(vec2(1.)),f.x),f.y), pud=smoothstep(.80-wet*.42,.92-wet*.42,n)*up;
    diffuseColor.rgb*=mix(1.,.58,wet*mix(.35,1.,up)*(1.-metalnessFactor)); roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.34),wet*mix(.4,1.,up)); roughnessFactor=mix(roughnessFactor,.045,pud*min(1.,wet*1.6)); normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,pud*.93)); } }
  #endif
  ` + chunks.lights_physical_fragment;
}

let bed = null;
/** sleep: on to the next morning (or eight hours, by day). Gives the time as text, or null when the clock is held at one hour by the player's choice */
export const sleep = () => bed?.() ?? null;
export function createWeather({ scene, camera, sun, hemi, gi, sky, look, city, metro, life, audio, mobile, aim, store = globalThis.localStorage }) {
  const ask0 = new URLSearchParams(globalThis.location?.search || '');
  const S = { cloud: 0, rain: 0, mist: 0, wet: 0, night: 0, flash: 0, fill: +(ask0.get('nf') ?? .12) }, now = {}, base = { env: +(ask0.get('ei') || 1) }, high = {};
  const read = (k, d) => { try { return store?.getItem(k) || d; } catch { return d; } };
  let pinned = null, hour = 17.4, ask = new URLSearchParams(globalThis.location?.search || ''), timeMode = ask.get('hour') || read('lowtide-hour', 'auto'), skyMode = ask.get('sky') || read('lowtide-sky', 'auto'), kind = 'clear', next = 260, strike = 6, clock = 0, first = true, sound = null; if (!HOURS[timeMode]) timeMode = 'auto'; if (skyMode !== 'auto' && !SKIES[skyMode]) skyMode = 'auto';

  /* rain and, at great speed, the dust and droplets you tear past: one cloud of lines that always surrounds the camera */
  const streaks = (count, colour, box) => {
    const g = new THREE.BufferGeometry(), p = new Float32Array(count * 6), e = new Float32Array(count * 2); for (let i = 0; i < count; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, box: { value: box }, fall: { value: new THREE.Vector3(1.5, -13, .6) }, rel: { value: new THREE.Vector3() }, o: { value: 0 }, near: { value: 1 }, c: { value: new THREE.Color(colour) }, off: { value: new THREE.Vector3() } },
      vertexShader: 'attribute float e;uniform float box,near;uniform vec3 rel,off;varying float a;void main(){vec3 p=(fract(position-(cameraPosition-off)/box)-.5)*box;float r=length(p);a=smoothstep(near,near+1.5,r)*smoothstep(box*.5,box*.3,r)*(1.-e*.75);p+=rel*e;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);}', fragmentShader: 'uniform vec3 c;uniform float o;varying float a;void main(){gl_FragColor=vec4(c,a*o);}' }));
    m.frustumCulled = false; m.renderOrder = 5; m.visible = false; scene.add(m); return m;
  };
  const rain = streaks(mobile ? 2600 : 7000, '#b9c8d6', 26), dust = streaks(mobile ? 500 : 1100, '#dfe6ea', 44);

  /* burning tyre tracks and light trails: ribbons that stay where they were laid */
  function ribbon(n, colour, width) {
    const p = new Float32Array(n * 6), a = new Float32Array(n * 2), I = []; for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); g.setIndex(I);
    const u = { c: { value: new THREE.Color(...colour) }, t: { value: 0 } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'attribute float a;varying float k;varying vec3 w;void main(){k=a;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying float k;varying vec3 w;uniform vec3 c;uniform float t;void main(){float n=.45+.55*sin(w.x*3.1+w.z*2.7+t*19.)*sin(w.x*1.3-w.z*1.9-t*13.)+.25*sin(w.x*11.+w.z*9.);gl_FragColor=vec4(c*n*mix(.35,1.6,k),k*k);}' })); m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m);
    const pts = []; return { lay(x, y, z, sx, sz, k) { pts.unshift([x, y, z, sx * width / 2, sz * width / 2, clock, k]); if (pts.length > n) pts.pop(); }, gap() { if (pts[0]) pts[0][6] = 0; }, shift(dx) { for (const q of pts) q[0] += dx; }, draw(life) { while (pts.length && clock - pts.at(-1)[5] > life) pts.pop(); m.visible = pts.length > 1; if (!m.visible) return; u.t.value = clock; for (let i = 0; i < n; i++) { const q = pts[Math.min(i, pts.length - 1)], k = i < pts.length ? clamp(1 - (clock - q[5]) / life) * q[6] : 0; const j = i * 6; p[j] = q[0] + q[3]; p[j + 1] = p[j + 4] = q[1]; p[j + 2] = q[2] + q[4]; p[j + 3] = q[0] - q[3]; p[j + 5] = q[2] - q[4]; a[i * 2] = a[i * 2 + 1] = k; } g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = true; } };
  }
  const N = mobile ? 60 : 120, fire = [ribbon(N, [3.2, .95, .16], .2), ribbon(N, [3.2, .95, .16], .2)], tail = [ribbon(N, [2.6, .12, .06], .16), ribbon(N, [2.6, .12, .06], .16)]; let laid = new THREE.Vector3(1e9, 0, 0);
  // the cone of vapour and the ring that opens at the speed of sound
  const vapour = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.4, 40, 8, true).rotateX(Math.PI / 2).translate(0, 0, -1.6), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { o: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying vec3 n,v;uniform float o,t;void main(){float e=1.-abs(dot(normalize(n),normalize(v))),s=.7+.3*sin(u.x*90.+sin(u.y*17.-t*40.)*2.);gl_FragColor=vec4(vec3(1.02,1.05,1.1),o*pow(e,1.3)*s*smoothstep(0.,.3,u.y)*smoothstep(1.,.55,u.y));}' })); vapour.visible = false; vapour.renderOrder = 6; scene.add(vapour);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.72, 1, 64), new THREE.MeshBasicMaterial({ color: '#f4f7fa', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, opacity: 0 })); ring.visible = false; scene.add(ring); let over = false;

  /* street lamps: where they all are, and each frame the nearest ones that matter */
  const spots = []; { const v = new THREE.Vector3(), m = new THREE.Matrix4(); for (const [mesh, i] of city.group.userData.where?.lampG || []) { mesh.getMatrixAt(i, m); v.set(0, 6.75, 1.85).applyMatrix4(m); spots.push(v.x, v.y, v.z); } } const post = city.props?.filter((p) => p.kind === 'lamp') || [], owner = spots.length ? Array.from({ length: spots.length / 3 }, (_, i) => post.find((p) => (p.x - spots[i * 3]) ** 2 + (p.z - spots[i * 3 + 2]) ** 2 < 9)) : [], seen = new Set(), LN = look.lamps?.length || 0, near = [], view = new THREE.Vector3(), dir = new THREE.Vector3(); let lampT = 0;
  function light(dt, me) {
    for (const id in metro.cities) if (!seen.has(id) && metro.cities[id].lamps) { seen.add(id); spots.push(...metro.cities[id].lamps); }
    const on = smooth(S.night * 1.0 + S.cloud * .25 - .22, 0, .4); look.lampK = on; if (on < .01 || look.state.inside) { look.lampK = 0; return; }
    if ((lampT -= dt) <= 0) { lampT = .25; near.length = 0; camera.getWorldDirection(dir); const cx = camera.position.x + dir.x * 22, cz = camera.position.z + dir.z * 22; for (let i = 0; i < spots.length; i += 3) { if (owner[i / 3]?.box.dead) continue; const d = (spots[i] - cx) ** 2 + (spots[i + 2] - cz) ** 2; if (d < 12000) near.push([d, i]); } near.sort((a, b) => a[0] - b[0]); near.length = Math.min(near.length, LN); }
    for (let i = 0; i < LN; i++) { const q = look.lamps[i]; if (i < near.length) { const o = near[i][1]; view.set(spots[o], spots[o + 1], spots[o + 2]).applyMatrix4(camera.matrixWorldInverse); q.set(view.x, view.y, view.z, 1); } else q.w = 0; }
    // headlights: your own, then the nearest cars
    const H = look.heads, D = look.headDirs; let n = 0; const add = (x, z, h, y = null) => { if (n >= H.length) return; const s = Math.sin(h), c = Math.cos(h), g = y ?? city.heightAt(x, z); view.set(x + s * 1.7, g + .75, z + c * 1.7).applyMatrix4(camera.matrixWorldInverse); H[n].set(view.x, view.y, view.z, 1); D[n].set(s, -.07, c).normalize().transformDirection(camera.matrixWorldInverse); n++; };
    if (me.car) add(me.car.x, me.car.z, me.car.h); const L = []; for (const c of life.cars) { if (c.wreck || c.parked) continue; const d = (c.x - camera.position.x) ** 2 + (c.z - camera.position.z) ** 2; if (d < 4900) L.push([d, c]); } L.sort((a, b) => a[0] - b[0]); for (const [, c] of L) add(c.x, c.z, c.h ?? Math.atan2(c.dx || 0, c.dz || 1)); for (; n < H.length; n++) H[n].w = 0;
  }
  const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  function voice() {      // rain on everything, thunder far off
    const ctx = audio.ctx, out = audio.out; if (!ctx || !out) return null; const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const play = (type, f, q) => { const s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = 0; s.connect(l).connect(g).connect(out); s.start(); return g.gain; };
    const fake = { hiss: play('highpass', 2600, .4), body: play('bandpass', 620, .5), rush: play('lowpass', 260, .7), set(p, v) { p.setTargetAtTime(v, ctx.currentTime, .3); }, thunder(late, k) { const s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + late; s.buffer = b; s.playbackRate.value = .5; l.type = 'lowpass'; l.frequency.setValueAtTime(900 * k + 120, t); l.frequency.exponentialRampToValueAtTime(60, t + 3.4); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.7 * k, t + .04); for (let i = 1; i < 7; i++) g.gain.linearRampToValueAtTime((.15 + Math.random() * .5) * k * (1 - i / 8), t + i * .42); g.gain.linearRampToValueAtTime(0, t + 3.8); s.connect(l).connect(g).connect(out); s.start(t); s.stop(t + 4); } };
    // the recordings take over once they are loaded: light rain, the downpour, wind past the ears, and real thunder
    let rain = null, pour = null, wind = null; const real = () => { if (rain || !audio.hold) return !!rain; rain = audio.hold('rain', 0); if (!rain) return false; pour = audio.hold('pour', 0); wind = audio.hold('wind', 0); for (const q of [fake.hiss, fake.body, fake.rush]) q.setTargetAtTime(0, ctx.currentTime, .3); return true; };
    return { mix(wet, muff, rush) { if (!real()) { fake.set(fake.hiss, wet * .05 * muff); fake.set(fake.body, wet * .07); fake.set(fake.rush, rush * .5); return; } const t = ctx.currentTime, lp = 1200 + 15000 * muff * muff; rain.g.setTargetAtTime(Math.min(1, wet * 1.6) * .42 * (.5 + muff * .5), t, .3); rain.f.setTargetAtTime(lp, t, .3); pour?.g.setTargetAtTime(Math.max(0, wet - .35) * .85 * (.5 + muff * .5), t, .3); pour?.f.setTargetAtTime(lp, t, .3); wind?.g.setTargetAtTime(rush * .3, t, .3); wind?.r.setTargetAtTime(.7 + rush * .5, t, .5); },
      thunder(late, k) { const near = Math.min(1, k); if (!audio.play?.('thunder', { level: 1.3 * k, delay: late, rate: .8 + near * .25, lp: 500 + near * near * 9000, wet: .3 })) fake.thunder(late, k); else if (k > .8) audio.duck?.(.6); } };
  }

  /** me: { x, y, z, vx, vy, vz, speed, inside, covered, car (its state when driving), flying, focus radius } */
  function update(dt, me) {
    clock += dt; if (pinned !== null) hour = pinned; else if (timeMode === 'auto') hour = (hour + dt / 55) % 24; else { const want = HOURS[timeMode][1]; let d = want - hour; if (d > 12) d -= 24; if (d < -12) d += 24; hour = first ? want : (hour + clamp(d, -dt * 1.6, dt * 1.6) + 24) % 24; }
    if (skyMode !== 'auto') kind = skyMode; else if ((next -= dt) <= 0) { next = 150 + Math.random() * 190; const L = kind === 'clear' ? ['cloudy', 'clear', 'rain', 'mist'] : ['clear', 'clear', 'rain', 'storm']; kind = L[Math.floor(Math.random() * L.length)]; }
    const W = SKIES[kind], e = first ? 1 : 1 - Math.exp(-dt * .35); for (const k of ['cloud', 'rain', 'mist']) S[k] += (W[k] - S[k]) * e; S.wet += (clamp(S.rain * 1.5) - S.wet) * (first ? 1 : 1 - Math.exp(-dt * (S.rain > S.wet ? .22 : .035)));
    let i = 1; while (i < DAY.length - 1 && DAY[i][0] < hour) i++; const A = DAY[i - 1], B = DAY[i], t = clamp((hour - A[0]) / (B[0] - A[0])), K = A.map((a, j) => lerp(a, B[j], t)), c = S.cloud, grey = (K[6] + K[7] + K[8]) / 3; S.night = clamp(1 - K[5] * 1.8);
    if (S.rain > .75) { strike -= dt; if (strike < 0) { strike = 4 + Math.random() * 11; S.flash = 1; const far = .4 + Math.random() * 3; sound?.thunder(far, clamp(1.15 - far / 5)); } } S.flash = Math.max(0, S.flash - dt * (S.flash > .6 ? 7 : 2.2)); const fl = S.flash * (.6 + .4 * Math.sin(clock * 90));
    // how much of the sky is the day's photograph: none under a low sun or the moon
    sunAt(hour, high); const day = hour > 5.4 && hour < 20 ? smooth(high.high, 14, 38) : 0; aim?.(high.high, high.round, day);
    sun.color.setRGB(lerp(K[1], .85, c * .7), lerp(K[2], .92, c * .7), lerp(K[3], 1, c * .7)); sun.intensity = K[4] * Math.max(.03, 1 - 1.15 * c) + fl * 3;
    // sky light: cloud spreads the sun's light over the whole sky, rain takes some of it. No other fill out of doors: shade is what the sky gives it
    const skyE = K[5] * (1 + .3 * c) * (1 - .3 * S.rain); S.envK = 1 / lerp(SKY_LIGHT[0], SKY_LIGHT[1], day); scene.environmentIntensity = base.env * (skyE + fl * .5) * S.envK; hemi.intensity = S.night * S.fill; S.gi = skyE * 1.5;      // fill by night only: the glow a town throws back into its own streets
    const tint = scene.fog.color; tint.setRGB(lerp(K[6], grey * .74, c), lerp(K[7], grey * .80, c), lerp(K[8], grey * .86, c)); if (fl > 0) tint.addScalar?.(fl * .5); const glow = clamp(K[9] * (1 - c), 0, 1.2), dry = me.inside ? 0 : Math.min(.98, S.wet); scene.fog.near = Math.floor(glow * 100) + dry; S.glow = glow; S.reach = 1 - .42 * S.rain - .62 * S.mist * (1 - .5 * S.rain);
    const U = sky.material.uniforms; U.air.value.copy(tint); U.glow.value = glow; U.cloud.value = c; U.night.value = S.night; U.time.value = clock; city.sea.setLight?.(tint, glow, sun.color, sun.intensity / 6.8, c, S.night); metro.setNight?.(S.night);
    look.gain = K[10] * (1 + .12 * c); look.sunOn = clamp(sun.intensity / 3 - .1); look.cloudT = clock; look.cloudK = .62 * clamp(sun.intensity / 3 - .1) * clamp(.35 + c * 2) * (1 - clamp(c * 1.5 - .5)); look.state.glow = glow; look.state.heat = clamp((hour > 9.5 && hour < 18.4 ? 1 : 0) * (1 - c * 1.6) * (1 - S.wet * 2)); light(dt, me);

    // speed: 0 at motorway pace, 1 around 700 km/h
    const v = me.speed, rush = smooth(v, 42, 190), fast = smooth(v, 24, 90); S.rush = rush; look.state.rush = rush; const vel = view.set(me.vx, me.vy, me.vz);
    rain.visible = S.rain > .03 && !me.inside; if (rain.visible) { const u = rain.material.uniforms, f = u.fall.value; u.off.value.addScaledVector(f, dt); for (const k of ['x', 'y', 'z']) u.off.value[k] %= u.box.value; u.rel.value.copy(f).sub(vel).multiplyScalar(-.022); const l = u.rel.value.length(); if (l > 3.2) u.rel.value.multiplyScalar(3.2 / l); u.o.value = .10 + S.rain * .22 * (1 - .55 * S.night) + fl * .3; u.near.value = me.covered ? 2.4 : .6; }
    dust.visible = fast > .02 && !me.inside; if (dust.visible) { const u = dust.material.uniforms; u.rel.value.copy(vel).multiplyScalar(.020 + .012 * rush); const l = u.rel.value.length(); if (l > 9) u.rel.value.multiplyScalar(9 / l); u.o.value = (fast * .16 + rush * .34) * (1 - .6 * S.night); u.near.value = me.covered ? 2.6 : 1.4; }
    if (me.car && Math.abs(me.car.speed) > 30) { const q = me.car, s = Math.sin(q.h), k = Math.cos(q.h); if (Math.hypot(q.x - laid.x, q.z - laid.z) > Math.max(1.6, Math.abs(q.speed) * .022)) { if (Math.hypot(q.x - laid.x, q.z - laid.z) > 40) for (const r of [...fire, ...tail]) r.gap(); laid.set(q.x, 0, q.z); const y = city.heightAt(q.x, q.z), hot = smooth(Math.abs(q.speed), 78, 130), red = Math.max(S.night * .8, .25) * smooth(Math.abs(q.speed), 32, 60); [-1, 1].forEach((o, j) => { if (hot > .02) fire[j].lay(q.x + k * o * .78 - s * 1.5, y + .05, q.z - s * o * .78 - k * 1.5, k, -s, hot); tail[j].lay(q.x + k * o * .66 - s * 2.3, y + .72, q.z - s * o * .66 - k * 2.3, k, -s, red); }); } }
    for (const r of fire) r.draw(.8); for (const r of tail) r.draw(.42);
    const mach = Math.exp(-(((v - 325) / 45) ** 2)); vapour.visible = mach > .04 && !me.inside; if (vapour.visible) { vapour.position.set(me.x, me.y + 1, me.z); vapour.lookAt(me.x + me.vx, me.y + 1 + me.vy, me.z + me.vz); vapour.material.uniforms.o.value = mach * .5; vapour.material.uniforms.t.value = clock; vapour.scale.setScalar(me.big || 1); }
    if (v > 343 && !over) { over = true; ring.visible = true; ring.position.set(me.x, me.y + 1, me.z); ring.lookAt(me.x + me.vx, me.y + 1 + me.vy, me.z + me.vz); ring.userData.t = 0; api.onSonic(); } if (v < 320) over = false; if (ring.visible) { const q = ring.userData.t += dt; ring.scale.setScalar(2 + q * 60); ring.material.opacity = .5 * (1 - q / .8); if (q > .8) ring.visible = false; }
    sound ||= voice(); if (sound) { const muff = me.inside ? .2 : me.covered ? .5 : 1; sound.mix(S.rain, muff, me.inside ? 0 : rush); }
    first = false;
  }
  const save = (k, v) => { try { store?.setItem(k, v); } catch { /* private window */ } };
  /** the world is moved by dx (the endless straight): everything laid in it goes along */
  function shift(dx) { for (const r of [...fire, ...tail]) r.shift(dx); laid.x += dx; dust.material.uniforms.off.value.x += dx; rain.material.uniforms.off.value.x += dx; ring.position.x += dx; }
  const addLamps = (L) => { spots.push(...L); }, dropLamps = (L) => { for (let i = 0; i < spots.length; i += 3) if (spots[i] === L[0] && spots[i + 1] === L[1] && spots[i + 2] === L[2]) { spots.splice(i, L.length); break; } lampT = 0; near.length = 0; };
  bed = () => { if (timeMode !== 'auto') return null; hour = hour > 5 && hour < 15 ? hour + 8 : 7.5; first = true; return `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`; };
  const api = { /** photo mode: hold the clock at an hour of its own, not saved; null and the old hour lets go */ pin(h, back = hour) { pinned = h; hour = h ?? back; }, state: S, update, shift, addLamps, dropLamps, onSonic() {}, get hour() { return hour; }, get kind() { return kind; }, get time() { return timeMode; }, get sky() { return skyMode; },
    setTime(m, now = false) { timeMode = m; save('lowtide-hour', m); if (now) first = true; }, setSky(m, now = false) { skyMode = m; if (m === 'auto') next = 30; save('lowtide-sky', m); if (now) first = true; } };
  return api;
}
