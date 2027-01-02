// BORDERLESS — main loop, sky, sun, cameras, input, HUD wiring.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { createWorld, loadWorldTextures, AIR } from './world.js';
import { createCar } from './car.js';
import { loadCarModel } from './carmodel.js';
import { createLife } from './life.js';
import { createProps } from './props.js';
import { createStreet } from './street.js';
import { createJobs } from './jobs.js';
import { loadPeople, createPlayer, createPedestrian } from './people.js';
import { chunkWorld, cheaperShadows } from './optimize.js';
import { createAudio } from './audio.js';
import { FLEET } from './fleet.js';
import { createRider } from './bikes.js';
import { createTidy } from './tidy.js';
import { createWreckage } from './wreckage.js';
import { createCombat, WEAPONS } from './combat.js';
import { createBlast } from './blast.js';
import { createTank } from './tank.js';
import { createRuin } from './ruin.js';
import { createDebris } from './debris.js';
import { createPolice } from './police.js';
import { createPlaces } from './places.js'; import { createLives } from './lives.js'; import { clearLens, lens } from './trees.js'; import { createAmbient } from './ambient.js';
import { createWildlife } from './wildlife.js';
import { createMissions } from './missions.js';
import { createChatter } from './chatter.js';
import { createNature } from './nature.js';
import { createMenu } from './menu.js';
import { createTasks } from './tasks.js';
import { createPickups, createRaces } from './extras.js'; import { createRaceFleet } from './racefleet.js';
import { createRadio } from './radio.js';
import { createMetro, SITES } from './metro.js';
import { CITIES } from './cities.js';
import { createSuit } from './suit.js';
import { createHeroes } from './heroes.js';
import { createCityPlay } from './cityplay.js';
import { createRaceIsland } from './raceisland.js';
import { createWeather, patchWet, HOURS, SKIES } from './weather.js';
import { createLook, patchFog, airOf, airGLSL, followSun, skyLight, SUN } from './look.js'; import { shaderKind, shareShadow, createSlices, createPace, createFence, quietBones, createViewList, createHorizon, createFewer } from './smooth.js';
import { createNav } from './nav.js';
import { createGamepad } from './gamepad.js';
import { createSaveFile } from './savefile.js';
import { createPhoto } from './photo.js';
import { createBystanders } from './bystanders.js';
import { createThumbs } from './thumbs.js';
import { createDrift } from './drift.js';
import { boot, letGo, letGoTexture, settle, smallShadow } from './lean.js';
import { startPics, hasPics, pic } from './pics.js';
import { viaBytes } from './bytes.js';
import { createRigid } from './rigid.js';
import { createFx } from './fx.js';
import { createCraft } from './craft.js';
import { createCrew } from './crew.js';
import { createArmy } from './army.js';
import { createWar } from './war.js';
import { createCrime } from './crime.js';
import { createMoves } from './moves.js';
import { createArsenal } from './arsenal.js';
import { createHeights } from './heights.js';
import { createControls } from './controls.js';
import { createHold } from './hold.js';
import { createLoadout } from './loadout.js';
import { patchGI, loadGI, bakeGI } from './gi.js';

const mobile = matchMedia('(pointer: coarse)').matches;
// a laptop's graphics chip fills five times a phone's pixels: what is far away is drawn a little sooner in its light form. ?best in the link gives the longest distances
const best = new URLSearchParams(location.search).has('best');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);

// ---------- renderer ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: params.has('nofx'), depth: params.has('nofx'), powerPreference: 'high-performance' });
// quality: resolution scales with measured frame time, the HUD stays at native resolution
const lite = mobile && boot.falls > 0 || params.has('lite');      // the phone closed the page last time: start lighter
const native = devicePixelRatio || 1, maxRatio = Math.min(native, lite ? 1.1 : 1.5), minRatio = Math.min(native, mobile ? 1 : .8);
let pixelRatio = Math.min(maxRatio, lite ? 1 : mobile ? 1.3 : 1.15);
const sharp = native > 1 && !params.has('nofx');      // the canvas keeps one size (a computer: the screen's own, a phone: the most it ever draws) and look.js fills it: giving a canvas a new size stops the picture for 40 ms
renderer.setPixelRatio(sharp ? Math.min(native, mobile ? maxRatio : best ? 2 : 1.5) : pixelRatio);
renderer.debug.checkShaderErrors = params.has('auto');      // asking for shader logs stalls the first sight of anything new; only the tests need it
// colour grade inside the tone mapper, so it costs no extra full-screen pass: cool shadows, warm highlights, gentle contrast
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  /vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{\s*return color;\s*\}/,
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = ACESFilmicToneMapping( color );
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c = mix( vec3( l ), c, 0.92 );
    c *= mix( vec3( 0.93, 1.0, 1.09 ), vec3( 1.05, 1.0, 0.92 ), smoothstep( 0.02, 0.55, l ) );
    return clamp( mix( c, c * c * ( 3.0 - 2.0 * c ), 0.22 ), 0.0, 1.0 );
  }` );
renderer.toneMapping = THREE.CustomToneMapping;
renderer.toneMappingExposure = +(params.get('ex') || 1);
renderer.shadowMap.enabled = true;
cheaperShadows(THREE.ShaderChunk, 5);

const sunDir = new THREE.Vector3(-0.62, 0.26, 0.72).normalize();      // golden hour; weather.js moves it with the clock
patchFog(THREE.ShaderChunk, sunDir); if (!params.has('bake')) patchWet(THREE.ShaderChunk); patchGI(THREE.ShaderChunk, !params.has('bake'));
const scene = new THREE.Scene();
const FOG = new THREE.Color('#d3cdbb');
scene.fog = new THREE.Fog('#ffffff', 100,      // colour and near carry the weather, see weather.js
  mobile ? 900 : 1300);
const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 6000);

// ---------- sky + sun: one photographed sky lights the city, fills the reflections and is what you see ----------
const turnFor = (a, u = 0.6377) => a - (u - 0.5) * Math.PI * 2, SKY_TURN = turnFor(Math.atan2(sunDir.z, sunDir.x));   // turn the photo so its sun sits on ours
let loaded = 0; const total = 8;
const tick = (p) => p.then((v) => { $('startLabel').textContent = `Loading ${Math.round(++loaded / total * 90)}%`; return v; });
await startPics(renderer, mobile); const skyPhoto = () => new THREE.TextureLoader().loadAsync('./assets/sky/sky.jpg');
const [skyMap, dayMap, dayHdr, hdr, tex, carModel, people, gi] = await Promise.all([
  tick(hasPics() ? pic('sky', { srgb: true, aniso: 1 }).catch(skyPhoto) : skyPhoto()), tick(new THREE.TextureLoader().loadAsync('./assets/sky/day.jpg')), tick(viaBytes(new HDRLoader(), './assets/sky/day.hdr')), tick(viaBytes(new HDRLoader(), './assets/sky/sky.hdr')),
  tick(loadWorldTextures('./assets/tex/')), tick(loadCarModel('./assets/', { mobile })), tick(loadPeople('./assets/people/', { mobile })), tick(params.has('bake') || params.has('nogi') ? Promise.resolve(null) : loadGI('./assets/light/city.bin'))]);
if (gi) scene.add(gi);
for (const t of [skyMap, dayMap]) { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; }
const DAY_U = 0.5952;      // where the sun stands in the day photograph (the golden one: 0.6377)
const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { disc: { value: 1 }, map: { value: skyMap }, turn: { value: SKY_TURN }, map2: { value: dayMap }, turn2: { value: turnFor(Math.atan2(sunDir.z, sunDir.x), DAY_U) }, dayK: { value: 0 }, haze: { value: FOG }, air: { value: new THREE.Color(1, 1, 1) }, ltSun: { value: SUN }, glow: { value: 1 }, cloud: { value: 0 }, night: { value: 0 }, time: { value: 0 } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform sampler2D map,map2;uniform float turn,turn2,dayK,disc;uniform vec3 haze,air,ltSun;uniform float glow,cloud,night,time;${airGLSL('air', 'glow')}
    float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
    void main(){vec3 n=normalize(d);float a=atan(n.z,n.x)/6.2831853+.5;float row=(.5-asin(clamp(n.y,-1.,1.))/3.14159265)*2048./1088.;
    vec2 q=vec2(a,1.-clamp(row,0.,.94));vec3 c=mix(texture2D(map,q-vec2(turn/6.2831853,0.)).rgb,texture2D(map2,q-vec2(turn2/6.2831853,0.)).rgb,dayK);
    c=c/(1.05-c*.86);      // the photo's highlights get their real strength back
    float s=max(dot(n,ltSun),0.); c=mix(c,vec3(dot(c,vec3(.3,.5,.2))*.55+.22),cloud);
    float day=1.-night; c+=disc*mix(vec3(1.,.72,.42),vec3(1.,.93,.84),dayK)*(pow(s,2600.)*55.+pow(s,90.)*.8)*day*day*(1.-cloud*.97); c*=air*mix(1.,.42,night);
    if(night>.02){ vec3 g=n*210., i=floor(g), f=fract(g)-.5; float r=h3(i), st=step(.9955,r)*smoothstep(.34,.0,length(f-(vec3(h3(i+3.),h3(i+7.),h3(i+11.))-.5)*.5))*(.55+.45*sin(time*(2.+r*900.)+r*40.)); float band=exp(-pow(dot(n,normalize(vec3(.5,.35,-.8)))*3.2,2.))*(.5+.5*h3(floor(n*900.))); c+=night*(1.-cloud)*smoothstep(.02,.3,n.y)*(st*vec3(.85,.92,1.)*.9+band*vec3(.012,.014,.022)); float mo=smoothstep(.99945,.99965,s); c=mix(c,vec3(.95,.97,1.)*1.5*(.75+.25*h3(floor(n*260.))),mo*night*(1.-cloud*.9)); c+=vec3(.05,.07,.11)*pow(s,60.)*night*(1.-cloud*.6); }
    c=mix(airColor(n),c,smoothstep(-.005,.11,n.y));gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    }` }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

const sun = new SunLight('#ffd6ab', 6.8);
sun.position.copy(sunDir);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(mobile ? 1024 : best ? 2048 : 1536);
sun.shadow.camera.far = mobile ? 80 : best ? 170 : 130;
sun.shadow.normalBias = 0.05; sun.shadow.radius = mobile ? 1.4 : 2.5; smallShadow(renderer, sun); const turnShadow = shareShadow(sun), slices = createSlices(), quiet = quietBones(), horizon = createHorizon(), viewList = createViewList(renderer, horizon), still = [], towns = [];
scene.add(sun);
const hemi = new THREE.HemisphereLight('#a9c7ea', '#a07a52', 0);      // rooms only: out of doors all fill is sky light
scene.add(hemi);
// the sun light already does the sun's job: cap it in each photo so it is not counted twice. shift: columns to roll a photo, so that both have the sun in the same place
function skyTarget(pm, t, ground, shift = 0) {
  const a = t.image.data, W = t.image.width, half = t.type === THREE.HalfFloatType, cap = half ? THREE.DataUtils.toHalfFloat(14) : 14;
  for (let i = 0; i < a.length; i++) if (i % 4 < 3 && a[i] > cap) a[i] = cap;
  { // below the horizon the photos show more sky. Put the ground there: warm light from sunlit paving, so walls and overhangs get colour from below
    const H = t.image.height, of = half ? THREE.DataUtils.fromHalfFloat : Number, to = half ? THREE.DataUtils.toHalfFloat : Number;
    for (let y = H >> 1; y < H; y++) { const k = Math.min(1, ((y + .5) / H - .5) * 180 / 9); for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { const i = (y * W + x) * 4 + c; a[i] = to(of(a[i]) * (1 - k) + ground[c] * k); } }
  }
  if (shift) for (let y = 0, row = new a.constructor(W * 4); y < t.image.height; y++) { const o = y * W * 4; row.set(a.subarray(o, o + W * 4)); a.set(row.subarray(0, (W - shift) * 4), o + shift * 4); a.set(row.subarray((W - shift) * 4), o); }
  t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true;
  const out = pm.fromEquirectangular(t); t.dispose(); return out;
}
const pmrem = new THREE.PMREMGenerator(renderer), envSky = skyLight(renderer, skyTarget(pmrem, hdr, [.15, .115, .085]), skyTarget(pmrem, dayHdr, [.40, .35, .28], Math.round((0.6377 - DAY_U) * dayHdr.image.width))); pmrem.dispose();
envSky.set(0); scene.environment = envSky.texture;
scene.environmentRotation.y = params.has('er') ? +params.get('er') : -SKY_TURN; scene.environmentIntensity = +(params.get('ei') || 1.0);

// ---------- world, car, player ----------
// let the start screen paint before the city build blocks the page
await new Promise((ok) => setTimeout(ok, 60));
const city = createWorld(scene, { mobile, tex }); city.sea.setSky(skyMap, SKY_TURN, dayMap, sky.material.uniforms.turn2.value);
// New York, Miami and Los Angeles, across the gulf: joined before anything else asks the city where the ground is
const metro = createMetro({ scene, mobile, maps: city.maps, ...city.kits }); metro.join(city);
const race = createRaceIsland({ scene, maps: city.maps, kits: city.kits, mobile }); race.join(city);      // the race island, further out
followSun(city.group); followSun(metro.group);
/** the sun to a new place: its height and bearing in degrees, and how much of the day's sky there is. Haze, sea, contact shadows and shaders read sunDir and SUN; the sky photo turns with it */
function aimSun(high, round, day) {
  const U = sky.material.uniforms; U.dayK.value = day; envSky.set(day);
  const e = high * Math.PI / 180, a = round * Math.PI / 180, x = Math.cos(e) * Math.cos(a), y = Math.sin(e), z = Math.cos(e) * Math.sin(a);
  if (x * sunDir.x + y * sunDir.y + z * sunDir.z > .9999995) { city.sea.setTurn(U.turn.value, U.turn2.value, day); return; }      // under a twentieth of a degree: not worth new shadow edges
  sunDir.set(x, y, z).toArray(SUN); sun.position.copy(sunDir); sun.updateMatrixWorld();
  const turn = turnFor(a); U.turn.value = turn; U.turn2.value = turnFor(a, DAY_U); city.sea.setTurn(turn, U.turn2.value, day); if (!params.has('er')) scene.environmentRotation.y = -turn;
}
let fine = false;      // tests: draw every triangle whatever the distance
const cullWorld = chunkWorld(city.group, { cell: mobile ? 150 : 120, propRange: mobile ? 220 : best ? 480 : 340 });
const cullView = () => cullWorld(camera.position, fine ? 0 : 1.7 * Math.tan(camera.fov * Math.PI / 360) / renderer.domElement.height);
const nature = params.has('bake') ? null : createNature({ scene, city, mobile }); metro.nature = nature;
const car = createCar(carModel);
const player = createPlayer(people);
const life = createLife(scene, carModel, city, { mobile, people, makePedestrian: createPedestrian }); life.setMetro(metro);
const world = life.solid;            // the city plus every other car
scene.add(car.smoke);
const street = createStreet({ scene, city, mobile, life });
const props = createProps(scene, city); props.spray = (x, y, z, k) => { debris?.burst('splash', x, y, z, { x: 0, y: 1.7, z: 0 }, .16 * k); if (Math.random() < .3) debris?.burst('steam', x, y + 1.5 * k, z, { x: 0, y: .6, z: 0 }, .05); };
const craft = createCraft({ scene, city, mobile });
let sayT = 0;
function say(text, tone = '') { const n = $('say'); n.textContent = text; n.dataset.tone = tone; n.classList.add('show'); clearTimeout(sayT); sayT = setTimeout(() => n.classList.remove('show'), 4200); }
const jobs = createJobs(scene, city, { say, paint: (c) => car.paint(c), car, people, sandbox: params.has('sandbox') });
const IDLE = { throttle: 0, steer: 0, handbrake: true }, struck = { loss: 0, force: 0 }, threat = { x: 0, z: 0, h: 0, v: 0, d: 1 };
let damage = 0;                       // 0 to 100: slows the car and makes it smoke
scene.add(car.object3D, player.object3D);

const saved = window.claude?.hot?.data;
car.setPose(world.spawn.car.x, world.spawn.car.z, world.spawn.car.h);
player.setPose(world.spawn.player.x, world.spawn.player.z, world.spawn.player.h);

// ---------- state ----------
const game = {
  mode: 'foot',          // 'foot' | 'car'
  view: 'third',         // 'third' | 'first'
  yaw: world.spawn.car.h, pitch: 0.12,   // look angles (yaw: forward = (sin,0,cos))
  carLook: 0,            // look offset while driving, eases back to 0
  started: false, time: 0,
};
if (saved && saved.p) {
  try {
    car.setPose(saved.c[0], saved.c[1], saved.c[2]); player.setPose(saved.p[0], saved.p[1], saved.p[2]);
    game.mode = saved.m; game.view = saved.v; game.yaw = saved.y; game.started = true;
  } catch (e) { /* ignore bad snapshot */ }
}
window.claude?.hot?.snapshot?.(() => ({
  c: [car.state.x, car.state.z, car.state.h], p: [player.state.x, player.state.z, player.state.h],
  m: game.mode, v: game.view, y: game.yaw,
}));

// ---------- sound + feedback ----------
const audio = createAudio(), radio = createRadio(() => audio.ctx, () => audio.out); let station = 0, aboard = false;      // the car radio starts with the engine and remembers its station
const fx = { shake: 0, dip: 0, blend: 1, from: new THREE.Vector3(), fromQ: new THREE.Quaternion(), fov: 62, lastSpeed: 0, lastStep: 0 }, feetOn = { low: 0, mode: '', boot: false };

// ---------- fighting and the law ----------
// inside a shop or the safehouse the room replaces the city underfoot
let places = null, missions = null, crew = null, army = null, moves = null, heroes = null;
const here = () => (places?.inside ? places.solid : world);
const ground = { heightAt: (x, z) => (places?.inside ? places.solid : city).heightAt(x, z), resolveCircle: (x, z, r) => (places?.inside ? places.solid : city).resolveCircle(x, z, r), isWater: (x, z) => (places?.inside ? places.solid : city).isWater(x, z), surfaceAt: (x, z) => (places?.inside ? places.solid : city).surfaceAt(x, z), lowAt: (x, z) => (places?.inside ? 0 : city.lowAt(x, z)), roofAt: (x, z) => (places?.inside ? 0 : city.roofAt(x, z)) };
// the player's own footing: a roof holds you once you are on it, and its walls no longer push you out
const onRoof = (x, z) => { const y = player.state.y; if (places?.inside || y < 2) return 0; const r = city.roofAt(x, z); return r > 2.5 && y > r - 1.3 ? r : 0; };
const feet = Object.assign(Object.create(world), { heightAt: (x, z) => onRoof(x, z) || ground.heightAt(x, z), resolveCircle: (x, z, r) => (onRoof(x, z) || (player.state.y > 3 && !places?.inside && city.roofAt(x, z) < player.state.y - 1) ? { x, z, hit: false, nx: 0, nz: 0 } : places?.inside || !moves ? ground.resolveCircle(x, z, r) : moves.resolve(x, z, r)) });
const combat = createCombat(scene, { world: ground, life, player, audio, camera, say, people });
const police = createPolice(scene, { world: city, life, combat, audio, say, people });
const blast = createBlast({ scene, city, life, combat, police, props, audio, mobile });
const debris = createDebris({ scene, city, blast, props, life, mobile, renderer, weather: () => weather?.state.rain }), ruin = createRuin({ scene, city, metro, blast, life, debris, audio, props, mobile, renderer, keep: () => [...(crime?.sites || []), jobs.depot, jobs.shop], own: () => [car.state, player.state] });
for (const [id, F] of Object.entries(FLEET)) combat.sizes[id] = [F.size.x, F.size.y, F.size.z]; blast.ruin = ruin; combat.onWall = (x, y, z, nx, ny, nz, gun) => wallSound(x, y, z) || ruin.hit({ x, y, z, dir: { x: -nx, y: -ny, z: -nz }, kind: 'bullet', power: gun });
let carDead = false, ownPaint = null;
combat.onCarHit = (c, n) => blast.shotCar(c, n);
combat.onBoom = (x, z, mate) => blast.explode(x, z, { mate });
let rigid = null, sparks = null;
if (!params.has('bake')) { createNav(city).then((n) => { combat.nav = n; }); if (!mobile || params.has('jolt')) createRigid(city).then((r) => { rigid = props.rigid = blast.rigid = r; }); }
const tank = createTank({ scene, car, player, city, life, blast, audio, fx, say }), FAST = new Set(['coupe', 'muscle', 'moto', 'wedge', 'hyper', 'gt', 'roadster', 'rally', 'rod', 'formula', 'squall', 'kart', 'lumen', 'undertow', 'petrel']);
blast.onBoom = (x, y, z) => { sparks?.play('sparks', x, y + 1, z, .55, .4); sparks?.play('embers', x, y + .6, z, .5, 5); const s = car.state, dx = x - s.x, dz = z - s.z; if (!carDead && !car.bike && Math.hypot(dx, dz) < 3.2) wreckage.roll(dx * Math.cos(s.h) - dz * Math.sin(s.h) > 0 ? 1 : -1, 14); };
blast.onPlayer = (n, x, z) => { if (game.mode === 'car' && car.type === 'tank') n *= .15; const hp = combat.state.hp; combat.hurt(hp > 12 ? Math.min(n, 65, hp - 10) : n, x, z); };      // one blast alone never kills: it leaves you hurt, with a moment to get away
blast.onShake = (k) => { fx.shake = Math.max(fx.shake, k); if (k > .2) buzz(60); };
blast.onOwn = () => { carDead = true; damage = 100; ownPaint = car.color; car.paint('#0d0c0b'); car.state.speed = 0; for (let i = 0; i < 5; i++) car.dent((Math.random() - .5) * 1.6, (Math.random() - .5) * 4, 1); if (game.mode === 'car') combat.hurt(500, car.state.x, car.state.z); };
function mended() { damage = 0; car.repair(); if (carDead) { carDead = false; car.paint(ownPaint); } for (let i = blast.burning.length - 1; i >= 0; i--) if (blast.burning[i].own) blast.burning.splice(i, 1); }
const aimState = { held: false, k: 0, out: 0 }, ctx = { mode: 'foot', x: 0, z: 0, yaw: 0, pitch: 0, car: null, speed: 0, aiming: false };
let hurtK = 0, crossT = 0, resting = false;
life.onHit = combat.runOver;
const chatter = createChatter(life, camera);
life.onFightBack = (i) => { const k = life.walkers[i]; if (k && game.mode === 'foot') combat.struck(6, k.x, k.z); };
combat.onCash = (n) => { jobs.earn ? jobs.earn(n) : jobs.save.money += n; audio.cash(); say(`$${n}`, 'good'); };
// full health at once, on foot, in the suit or in anything you drive
function healNow() { const s = combat.state; if (!game.started || s.dead || s.hp >= 100) return; combat.heal(100); buzz(20); syncHud(true); }
for (const t of ['pointerdown', 'click']) $('heal').addEventListener(t, (e) => { e.stopPropagation(); e.preventDefault(); if (t === 'pointerdown' || !e.detail) healNow(); });
addEventListener('keydown', (e) => { if (e.code === 'KeyK' && !e.repeat && !sheetOpen()) healNow(); });
// all stars gone at once: police, soldiers and the army go home
function noStars() { if (!police.level) return; police.clear(); army.clear(); war.clear(); life.alarm = -1e9; say('Stars cleared. Nobody is looking for you.', 'good'); buzz(20); syncHud(true); }
for (const t of ['pointerdown', 'click']) $('noStars').addEventListener(t, (e) => { e.stopPropagation(); e.preventDefault(); if (t === 'pointerdown') noStars(); else if (!e.detail) noStars(); });
addEventListener('keydown', (e) => { if (e.code === 'KeyL' && !e.repeat && game.started && !sheetOpen()) noStars(); });
combat.onHitMarker = () => { crossT = .12; };
combat.onHurt = () => { if (game.mode === 'car') wreckage.peppered(); hurtK = 1; fx.shake = Math.max(fx.shake, .3); buzz(20); };
let fired = false, pad = null, photo = null; combat.onRecoil = (p) => { game.pitch -= p; fired = true; pad?.shake(16, .55); };
// glass, tyres, loose panels, rolling over, water, locked doors
const wreckage = createWreckage({ scene, car, life, city, player, combat, props, audio, camera, buzz, say: (t, k) => say(t, k), rigid: () => rigid, shake: (k) => { fx.shake = Math.max(fx.shake, k); },
  onOut: () => toggleCar(), onCrime: (x, z) => combat.onCrime('assault', x, z), onSunk: () => { if (carDead) return; carDead = true; ownPaint = car.color; damage = 100; } });
police.onBusted = () => { if (missions.active) { missions.busted(); police.clear(); } else rest('Arrested', 'station', .1); };
const shared = { carModel, scene, city, life, car, player, combat, police, audio, people, say, mended, craft, camera, props, weapons: WEAPONS, get night() { return weather?.state.night || 0; }, get damage() { return damage; },
  look: (yaw) => { game.yaw = yaw; game.pitch = .12; camInit = false; fx.blend = 1; },
  place: ({ x, z, h, inCar }) => {
    game.mode = inCar ? 'car' : 'foot'; car.setLights(!!inCar); player.setVisible(!inCar && game.view === 'third'); damage = 0; fx.lastSpeed = car.state.speed = 0;
    game.yaw = h; game.pitch = .12; game.carLook = 0; camInit = false; fx.blend = 1;
  } };
places = shared.places = createPlaces(shared, jobs); missions = createMissions(shared, jobs); const crime = createCrime(shared, { jobs, places, missions });
// everyone starts armed; an old save without a gun gets the same pistol
if (!combat.state.owned.includes('pistol') && !places.stash.includes('pistol')) { combat.give('pistol', 48); combat.give('bat'); combat.select('pistol'); }
// ---------- map, tasks, pickups, races ----------
let phone = false, wheel = false, raceHeld = false, topLevel = 0;
const facing = () => (game.mode === 'car' ? car.state.h + game.carLook : game.yaw);
const tasks = createTasks({ jobs, say, audio, where: (k) => (k === 'depot' ? jobs.depot : k === 'respray' ? jobs.shop : k === 'race' ? races.list[0] : (city.doors || []).find((d) => d.kind === k) || null) });
const raceFleet = createRaceFleet({ car, life, inCar: () => game.mode === 'car', fresh: mended }), races = createRaces({ scene, city, life, jobs, missions, say, audio, tasks }), pickups = createPickups({ scene, city, jobs, combat, audio, say, tasks }), cityplay = createCityPlay({ metro, city, craft, jobs, races, pickups });
shared.trophies = () => [...tasks.list.map((t) => ({ id: t.id, title: t.title, note: t.note, done: t.done })).sort((a, b) => (a.id < b.id ? -1 : 1)), { id: 'story', title: 'Last light', note: 'Finish the story.', done: missions.finished }, { id: 'owner', title: 'Landlord', note: 'Buy a home or a business.', done: crime.owns }];
const saveFile = createSaveFile({ jobs, say });
const lives = shared.lives = createLives(shared, { metro, mobile, hour: () => weather?.hour ?? 17.4 }); shared.makePerson = (look) => createPedestrian(people, look); { const was = metro.onCity, off = metro.onDrop; metro.onCity = (C) => { was(C); lives.city(C).catch((e) => console.error('lives', C.id, e)); }; metro.onDrop = (id, C) => { off?.(id, C); lives.forget(id); life.forget(C); }; const ambient = createAmbient({ scene, city, life, jobs, audio, say: (...a) => say(...a), heal: (n) => combat.heal(n), crime: (n, x, z) => combat.onCrime('theft', x, z) }, { mobile }); lives.onWalls = ambient.walls; lives.onForget = ambient.drop; lives.port(world); shared.ambient = ambient; }
const ambient = shared.ambient;
const menu = createMenu({ goTo: async (lat, lon, name) => { if (!canTravel()) return; say('Heading for ' + name + '.'); if (!await metro.wide.goTo(lat, lon)) say('That part of the map did not load. You need the internet the first time.', 'bad'); }, race, heroes: () => heroes, metro, visit, city, life, jobs, missions, combat, police, tasks, say, toggle: togglePhone, loadout: createLoadout({ combat, police, city, say, places: () => places, setWay: (...a) => menu.setWay(...a), close: () => togglePhone() }),
  me: () => { const c = car.state, q = game.mode === 'car' ? c : player.state; return { x: q.x, z: q.z, h: q.h, look: facing(), mode: game.mode, fly: suit.flying, car: { x: c.x, z: c.z } }; },
  crew: () => crew, extraPins: () => [...race.pins(), ...crime.pins(), ...races.list.map((q) => ({ kind: 'race', x: q.x, z: q.z, name: `Race: ${q.name}` })), ...craft.list.filter((c) => !c.gone && c !== craft.active).map((c) => ({ kind: c.S.kind, x: c.state.x, z: c.state.z, name: c.S.name }))],
  rides: () => [
    { name: 'Breakwater flight suit', note: 'Armour that flies. T puts it on or takes it off.', go: suit.on ? 'Take it off' : 'Put it on', run: suitUp },
    ...Object.entries(CITIES).map(([id, c]) => [id, c.name, c.note]).map(([id, name, note]) => ({ name, note, go: 'Go there', run: () => visit(id) })), race.ride(),
    ...craft.list.map((c) => ({ name: c.S.name, note: c.gone ? 'Being replaced' : { boat: 'Boat', plane: c.S.army ? 'Military jet, Fort Calder' : 'Aircraft', heli: c.S.float ? 'Balloon' : c.S.size < 1 ? 'Drone' : 'Helicopter' }[c.S.kind], go: 'Go to it', run: () => travel(c) })),
    ...Object.entries(FLEET).map(([id, F]) => ({ name: F.name, note: F.bike ? 'Two wheels' : `Car, ${F.cls}`, go: 'Bring it here', run: () => bring(id) }))],
  settings: () => [
    { title: 'Photo mode', note: 'The world stops and the camera is yours. Key I.', value: 'Open', run: () => { togglePhone(); photo.open(); } },
    { title: 'Sound', note: 'Engines, sirens, footsteps and the sea.', value: audio.muted ? 'Off' : 'On', run: () => $('mute').click() },
    { title: 'Music', note: 'Off unless you want it.', value: audio.music ? 'On' : 'Off', run: () => { audio.start(); audio.music = !audio.music; } },
    { title: 'Time of day', note: 'Fixed, or let the day move on.', value: HOURS[weather.time][0], run: () => { const L = Object.keys(HOURS); weather.setTime(L[(L.indexOf(weather.time) + 1) % L.length], true); } },
    { title: 'Weather', note: 'Auto changes every few minutes.', value: weather.sky[0].toUpperCase() + weather.sky.slice(1), run: () => { const L = ['auto', ...Object.keys(SKIES)]; weather.setSky(L[(L.indexOf(weather.sky) + 1) % L.length], true); } },
    { title: 'Motion blur', note: 'Smears the world at speed.', value: fxLook.state.blur ? 'On' : 'Off', run: () => { fxLook.state.blur = !fxLook.state.blur; } },
    { title: 'Suit finish', note: 'The metal of the Breakwater flight suit.', value: suit.finishName, run: () => suit.nextFinish() },
    { title: 'Camera', note: 'V switches it while you play.', value: game.view === 'third' ? 'Third person' : 'First person', run: toggleView },
    ...(jobs.sandbox ? [] : [{ title: 'Save now', note: 'The game also saves on its own.', value: '', run: () => say(jobs.store() ? 'Saved.' : 'This browser will not let the game save.') }]), ...saveFile.items(),
    { title: 'Go home', note: 'Wake up at the Net Loft. Not while the police are after you.', value: '', run: () => { togglePhone(); if (police.level || missions.active || places.inside) say('Not right now.', 'bad'); else goHome(); } },
    { title: 'Credits', note: 'Who made the open models, sounds and maps.', value: 'Open', run: () => { location.href = './credits.html'; } },
  ] });
police.onEscape = () => { tasks.add('escapes'); if (topLevel >= 3) tasks.add('bigEscape'); topLevel = 0; };
jobs.onRun = (kind) => tasks.add(kind === 'taxi' ? 'fares' : 'parcels'); places.onRob = () => tasks.add('robberies');
function goHome() { races.stop(); if (game.mode === 'car') toggleCarOut(); const h = city.spawn.player, c = city.spawn.car; player.setPose(h.x, h.z, h.h); if (!carDead) car.setPose(c.x, c.z, c.h); game.yaw = h.h; camInit = false; fx.blend = 1; }
const rider = createRider(player);
function toggleCarOut() { rider.dismount(); car.state.speed = 0; game.mode = 'foot'; car.setLights(false); player.setVisible(game.view === 'third'); }
// hold Q (or the Swap button) for every weapon at once; time slows while it is open
function openWheel(on) {
  if (on && (!game.started || sheetOpen() || resting || wheel || game.mode === 'car')) return; if (on === wheel) return; wheel = on; const w = $('wheel'); w.classList.toggle('on', on);
  if (!on) { if (!mobile && !sheetOpen()) canvas.requestPointerLock?.()?.catch?.(() => {}); return; }
  combat.trigger(false); w.replaceChildren(); const L = Object.keys(WEAPONS); L.forEach((id, i) => { const W = WEAPONS[id], own = combat.state.owned.includes(id), b = document.createElement('button'), n = document.createElement('b'), a = document.createElement('span'), t = i / L.length * 6.2832, tall = innerWidth < innerHeight, rx = Math.min(210, innerWidth / 2 - 48), ry = tall ? Math.min(250, innerHeight / 2 - 90) : Math.min(140, innerHeight / 2 - 40); n.textContent = W.name; a.textContent = !own ? (places.stash.includes(id) ? 'At home' : 'Not owned') : W.melee ? '' : String(combat.state.ammo[id] + (combat.state.weapon === id ? combat.state.mag : combat.mags[id])); b.append(n, a); b.disabled = !own; b.className = id === combat.state.weapon ? 'now' : ''; b.style.transform = `translate(-50%,-50%) translate(${(Math.sin(t) * rx).toFixed(0)}px,${(-Math.cos(t) * ry).toFixed(0)}px)`; b.addEventListener('click', () => { combat.select(id); audio.click(); openWheel(false); }); w.append(b); });
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}
let swapping = false, autoAim = 0;
places.onFade = (swap) => { swapping = true; audio.door(true); $('fadeTitle').textContent = $('fadeText').textContent = ''; $('fade').classList.add('on'); setTimeout(() => { swap(); $('fade').classList.remove('on'); swapping = false; }, calm ? 60 : 420); };

// ---------- one card for briefings, counters and the phone ----------
let sheetKey = '', failT = 0;
function sheetOpen() { return sheetKey !== '' || phone || race.open || photo?.on; }
function button(text, main, act) { const b = document.createElement('button'); b.textContent = text; if (main) b.className = 'main'; b.addEventListener('click', () => { audio.click(); act(); syncSheet(); }); return b; }
function syncSheet() {
  if (places.menu?.title === 'Weapon wall') { places.close(); togglePhone('weapons'); return; }
  const c = missions.card?.kind === 'failed' && failT < 1.4 ? null : missions.card, m = places.menu,      // a beat to see what went wrong
    key = c ? c.kind + c.title : m ? m.title + JSON.stringify(m.items) : '';
  if (key === sheetKey) return;
  const was = sheetKey; sheetKey = key; $('sheet').classList.toggle('on', !!key);  if (c?.kind === 'brief') { film.t = 0; film.on = game.mode === 'foot' && !places.inside && !suit.flying; } else film.on = false; $('sheet').classList.toggle('film', film.on); document.body.toggleAttribute('data-film', film.on);
  if (!key) { if (!mobile && game.started) canvas.requestPointerLock?.()?.catch?.(() => {}); return; }
  if (!was) { releaseAll(); if (document.pointerLockElement === canvas) document.exitPointerLock(); }
  $('rows').replaceChildren(); $('choices').replaceChildren(); $('cardPay').textContent = $('cardBody').textContent = '';
  if (c) {
    $('cardTitle').textContent = c.title; $('cardBody').textContent = c.body; $('cardPay').textContent = c.pay ? (c.kind === 'passed' ? `Paid $${c.pay.toLocaleString('en-US')}` : `Pays $${c.pay.toLocaleString('en-US')}`) : '';
    if (c.kind === 'brief') $('choices').append(button('Start job', true, () => missions.dismiss()), button('Not now', false, () => missions.cancel()));
    else if (c.kind === 'failed') $('choices').append(button('Try again', true, () => missions.retry()), button('Give up', false, () => missions.cancel()));
    else $('choices').append(button('Continue', true, () => missions.dismiss()));
  } else if (m) {
    $('cardTitle').textContent = m.title;
    for (const it of m.items) { const b = button('', false, () => places.choose(it.id)), l = document.createElement('span'), r = document.createElement('span'); l.textContent = it.label; r.textContent = it.price ? '$' + it.price : ''; b.append(l, r); b.disabled = !!it.disabled; $('rows').append(b); }
    $('choices').append(button('Done', true, () => places.close()));
  }
  $('choices').querySelector('.main')?.focus({ preventScroll: true });
}
function togglePhone(tab) {
  if (!phone && (!game.started || resting || swapping || missions.card || places.menu)) return; openWheel(false); phone = !phone; audio.click();
  if (phone) { releaseAll(); if (document.pointerLockElement === canvas) document.exitPointerLock(); menu.show(typeof tab === 'string' ? tab : undefined); } else { menu.hide(); if (!mobile && game.started) canvas.requestPointerLock?.()?.catch?.(() => {}); }
}
// F, E or the big button: doors first, then cars
function act() { if (!game.started || sheetOpen() || swapping || resting || moves.act()) return; if (game.mode === 'foot' && !places.prompt && !places.inside && ambient.use(player.state.x, player.state.z)) { syncHud(true); return; } if (game.mode === 'foot' && (places.prompt || places.inside)) {
    const k = places.inside?.keeper; if (k && /^(Aim at|Keep aiming)/.test(places.prompt || '')) { game.yaw = Math.atan2(k.x - player.state.x, k.z - player.state.z); aimState.held = true; autoAim = .001; return; }      // a thumb cannot hold aim and look, so the button does both
    places.use(); syncSheet(); syncHud(true); } else toggleCar(); }
// knocked out or arrested: fade, pay, wake up somewhere sensible
function rest(title, place, share) {
  if (resting) return; resting = true; combat.trigger(false); aimState.held = false; releaseAll(); audio.fail?.();
  const fee = jobs.sandbox ? 0 : Math.min(1000, Math.round(jobs.save.money * share / 10) * 10);
  $('fadeTitle').textContent = title; $('fadeText').textContent = fee ? `Fees: $${fee}` : 'No charge this time'; $('fade').classList.add('on');
  setTimeout(() => {
    if (jobs.spend) jobs.spend(fee); else jobs.save.money -= fee;
    if (game.mode === 'craft') { craft.leave(); game.mode = 'foot'; }
    if (game.mode === 'car') { car.state.speed = 0; car.setLights(false); game.mode = 'foot'; }      // directly: the game may be paused by now
    player.setVisible(game.view === 'third');
    const p = place === 'station' ? city.station?.front || { x: 27, z: 79, h: 0 } : city.spawn.player, q = city.resolveCircle(p.x, p.z, .5);
    if (carDead) { const c = city.spawn.car; mended(); car.setPose(c.x, c.z, c.h); }
    blast.clear(); ruin.clear(); places.eject(); places.close(); combat.revive(); player.revive?.(); police.clear(); army.clear(); war.clear(); player.setPose(q.x, q.z, p.h); game.yaw = p.h; game.pitch = .12; camInit = false; fx.blend = 1;
    setTimeout(() => { $('fade').classList.remove('on'); resting = false; }, 900);
  }, 1500);
}
function nextWeapon() { const L = Object.keys(WEAPONS).filter((k) => combat.state.owned.includes(k)); combat.select(L[(L.indexOf(combat.state.weapon) + 1) % L.length]); audio.click(); }
const armed = () => !WEAPONS[combat.state.weapon].melee;
function fightHud(dt) {
  document.body.toggleAttribute('data-smg', combat.state.weapon === 'smg' || combat.state.weapon === 'pistol');
  const s = combat.state, W = WEAPONS[s.weapon], bar = (id, v) => { $(id).firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`; };
  bar('hp', s.hp / 100); $('hp').classList.toggle('low', s.hp < 30); $('heal').classList.toggle('on', s.hp < 99.5 && !s.dead); bar('arm', s.armour / 100); $('arm').classList.toggle('none', s.armour <= 0); bar('sta', player.state.stamina ?? 1);
  $('gun').classList.toggle('on', s.weapon !== 'fists' && (game.mode === 'foot' || s.weapon === 'smg')); put('gunName', s.weapon === 'fists' ? '' : W.name); put('gunMag', W.melee ? '' : String(s.mag)); put('gunAmmo', W.melee ? '' : String(s.ammo[s.weapon])); put('fire', suit?.on ? 'Fire' : W.melee ? 'Hit' : W.thrown ? 'Throw' : 'Fire');
  const L = police.level, w = $('wanted'); w.classList.toggle('on', L > 0); w.classList.toggle('hidden-from', police.searching > 0);
  for (let i = 0; i < 5; i++) w.children[i].classList.toggle('lit', i < L);
  put('wantedText', police.arrest > .05 ? 'Move, or be arrested' : police.searching > 0 ? 'Out of sight' : ''); tidy.update(); controls?.update();
}
function surfaceAt(x, z) { return city.surfaceAt(x, z); }
const tidy = createTidy({ game, combat, police, player });
let controls = null;      // the key bar on a computer; made once the suit and the heroes exist
function buzz(ms) { pad?.shake(ms, Math.min(1, ms / 60)); try { navigator.vibrate?.(ms); } catch (e) { /* unsupported on iPhone */ } }
// any view or mode change glides from the current camera instead of cutting
function glide() { fx.from.copy(camera.position); fx.fromQ.copy(camera.quaternion); fx.blend = 0; camInit = false; }

// ---------- input ----------
const keys = new Set();
const drift = createDrift(), input = { moveX: 0, moveZ: 0, sprint: false, jump: false, throttle: 0, steer: 0, handbrake: false };
const touch = { stickX: 0, stickY: 0, gas: false, brake: false, jump: false, hand: false };
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (sheetOpen()) {      // the card owns the keyboard while it is up
    if (e.code === 'Escape' || e.code === 'KeyM') { if (phone) togglePhone(); else if (places.menu) places.close(); syncSheet(); }
    if (phone) return;
    const n = +e.key; if (n > 0) $('rows').querySelectorAll('button')[n - 1]?.click(); return;
  }
  if (game.started && controls?.key(e.code)) return; keys.add(e.code); if (suit.on && suit.key(e.code)) return;      // the suit has its own weapons
  if (heroes.on && heroes.key(e.code)) return; if (game.started && e.code === 'KeyJ') return void heroes.openWheel(); if (heroes.wheelOpen && e.code === 'Escape') return void heroes.openWheel(false);
  if (game.started && moves.key(e.code)) return;
  if (e.code === 'KeyF' || e.code === 'KeyE' || e.code === 'Enter') act();
  if (e.code === 'KeyM') togglePhone();
  if (e.code === 'KeyV') toggleView();
  if (e.code === 'KeyQ' || e.code === 'Tab') { e.preventDefault(); openWheel(!wheel); }
  const slot = /^Digit[0-9]$/.test(e.code) ? (+e.code[5] + 9) % 10 : -1; if (slot >= 0 && Object.keys(WEAPONS)[slot]) { openWheel(false); combat.select(Object.keys(WEAPONS)[slot]); }
  if (e.code === 'KeyR') combat.reload();
  if (e.code === 'KeyG') special(); if (e.code === 'KeyO' && game.started && game.mode !== 'craft' && !places.inside) wreckage.lid(game.mode === 'foot');
  if (e.code === 'KeyN') tune();
  if (e.code === 'KeyT') suitUp();
  if (e.code === 'KeyB' && game.started) crew.press();
  if (e.code === 'KeyH' && game.mode === 'car') { car.horn = true; audio.horn(true); }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys.delete(e.code); moves.keyUp(e.code); if (e.code === 'KeyB') crew.release(); if (e.code === 'KeyH') { car.horn = false; audio.horn(false); } });
function releaseAll() {
  crew?.cancel(); moves?.guard(false);
  suit?.trigger(false, true); suit?.guard(false); heroes?.trigger(false); touch.down = false;
  combat.trigger(false); aimState.held = false; car.horn = false; audio.horn(false);
  keys.clear(); touch.stickX = touch.stickY = 0; touch.gas = touch.brake = touch.jump = touch.hand = touch.fast = false; thumbs?.clear();
  lookId = null; dragging = false; setKnob(0, 0);
  document.querySelectorAll('.down').forEach((b) => b.classList.remove('down'));
}
addEventListener('blur', releaseAll);

function look(dx, dy, LOOK = 0.0024) {   // touch passes its own, faster rate
  if (game.mode === 'craft' && craft.active.S.kind === 'plane' && LOOK < .004) { craft.mouse.x = THREE.MathUtils.clamp(craft.mouse.x + dx * .006, -1, 1); craft.mouse.y = THREE.MathUtils.clamp(craft.mouse.y + dy * .006, -1, 1); return; }
  LOOK *= arsenal.look; if (game.mode !== 'foot') game.carLook = car.type === 'tank' && game.mode === 'car' ? game.carLook - dx * LOOK : THREE.MathUtils.clamp(game.carLook - dx * LOOK, -2.6, 2.6);
  else game.yaw -= dx * LOOK;
  game.pitch = THREE.MathUtils.clamp(game.pitch + dy * LOOK, -1.1, 1.2);
}
// mouse: pointer lock on desktop
canvas.addEventListener('click', () => { if (!mobile && game.started && !sheetOpen() && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
addEventListener('mousedown', (e) => { if (document.pointerLockElement !== canvas) return; if (e.button === 0) pull(true); if (e.button === 2) { if (suit.on) suit.guard(true); else { aimState.held = true; moves.guard(true); } } });
addEventListener('mouseup', (e) => { if (e.button === 0) pull(false); if (e.button === 2) { aimState.held = false; suit.guard(false); moves.guard(false); } });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) look(e.movementX, e.movementY); });
// mouse drag fallback when pointer lock is refused
let dragging = false;
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') dragging = true; });
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', (e) => { if (dragging && e.pointerType === 'mouse' && document.pointerLockElement !== canvas) look(e.movementX, e.movementY); });

// touch: left stick, right-side drag to look
const stick = $('stick'), knob = $('knob');
let lookId = null, lookP = { x: 0, y: 0 };
function setKnob(x, y) { knob.style.transform = `translate(${x * 36}px, ${y * 36}px)`; }
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && lookId === null) { lookId = e.pointerId; lookP.x = e.clientX; lookP.y = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ } } });
addEventListener('pointermove', (e) => { if (e.pointerId === lookId) { look(e.clientX - lookP.x, e.clientY - lookP.y, 0.0052); lookP.x = e.clientX; lookP.y = e.clientY; } });
const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
addEventListener('pointerup', endLook); addEventListener('pointercancel', endLook);
const thumbs = createThumbs({ $, touch, look, stick, onStick: setKnob, state: () => (game.mode === 'foot' ? (suit.on && suit.flying ? 'fly' : 'foot') : game.mode),
  onFire: (on) => { pull(on); if (!moves.inCover) aimState.held = on && armed() && !suit.on; } });
{ const b = $('horn'), set = (v) => (e) => { e.preventDefault(); car.horn = v; audio.horn(v); b.classList.toggle('down', v); }; b.addEventListener('pointerdown', set(true)); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(k, set(false)); }
$('swap').addEventListener('click', () => (game.mode === 'car' ? nextWeapon() : openWheel(!wheel)));
$('gun').addEventListener('click', () => combat.reload());
$('act').addEventListener('click', act);
$('phone').addEventListener('click', () => togglePhone());
$('cam').addEventListener('click', toggleView);
$('start').addEventListener('click', () => {
  const resumed = game.paused; game.paused = false;
  game.started = true; document.body.classList.add('playing');
  audio.start(); audio.resume(); audio.click(); glide(); if (!resumed) game.yaw = player.state.h;
  if (!mobile) canvas.requestPointerLock?.()?.catch?.(() => {});
});
function tune() { if (game.mode !== 'car') return; station = (station + 1) % radio.stations.length; radio.play(station); say('Radio: ' + (radio.name || 'Off')); }
$('suit').addEventListener('click', () => { audio.start(); suitUp(); }); $('tune').addEventListener('click', () => { audio.start(); tune(); }); $('siren').addEventListener('click', () => { audio.start(); special(); });
{ const b = $('crew'); b.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.start(); if (game.started && !sheetOpen()) crew.press(); }); b.addEventListener('pointerup', () => crew.release()); for (const k of ['pointercancel', 'pointerleave']) b.addEventListener(k, () => crew.cancel()); }
$('mute').addEventListener('click', () => { audio.start(); audio.setMuted(!audio.muted); $('mute').classList.toggle('off', audio.muted); $('mute').setAttribute('aria-pressed', audio.muted); });

// Esc releases the mouse on a laptop: treat that as pause
function pause() {
  if (!game.started) return;
  game.started = false; game.paused = true; releaseAll(); audio.suspend(); if (document.pointerLockElement === canvas) document.exitPointerLock();
  $('startLabel').textContent = 'Resume'; document.body.classList.remove('playing');
}
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas && !sheetOpen() && !wheel) pause(); });
addEventListener('keydown', (e) => { if (e.code === 'KeyP' && !sheetOpen()) pause(); });

function readInput() {
  if (resting || swapping || sheetOpen() || combat.state.dead || player.state.down) { keys.clear(); for (const k in input) input[k] = typeof input[k] === 'number' ? 0 : false; if (game.mode === 'car') input.handbrake = true; return; }
  const k = (c) => keys.has(c);
  const kx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  const kz = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
  input.moveX = THREE.MathUtils.clamp(kx + touch.stickX, -1, 1);
  input.moveZ = THREE.MathUtils.clamp(kz - touch.stickY, -1, 1);
  input.sprint = k('ShiftLeft') || k('ShiftRight') || Math.hypot(touch.stickX, touch.stickY) > 0.92;
  input.jump = k('Space') || touch.jump;
  const inCar = game.mode === 'car', up = inCar ? -touch.stickY : 0, push = touch.over && up > .3;      // in a car the stick is a pedal as well
  if (thumbs.locks.size && game.mode === 'foot' && !suit.flying) thumbs.unlock();
  input.throttle = THREE.MathUtils.clamp(kz + (touch.gas ? 1 : 0) - (touch.brake ? 1 : 0) + (touch.gas || touch.brake ? 0 : up > .4 ? 1 : up < -.62 ? -1 : 0), -1, 1);
  input.steer = THREE.MathUtils.clamp(kx + touch.stickX * (inCar && Math.abs(touch.stickY) > .3 ? 1.35 : 1), -1, 1);
  input.handbrake = k('Space') || touch.hand; input.free = input.wade = true; if (inCar) drift.apply(input, input.throttle < -.3 || touch.brake, car.state.speed, 1 / 60); else drift.stop(); if (suit.heavy) input.sprint = false; if (heroes.on) input.up = k('KeyX') || touch.down ? -1 : 0; if (suit.on) { input.up = (input.jump ? 1 : 0) - (k('KeyX') || touch.down ? 1 : 0); if (suit.flying) input.sprint = k('ShiftLeft') || k('ShiftRight') || touch.fast || touch.over; }
  input.pitch = THREE.MathUtils.clamp((k('ArrowDown') ? 1 : 0) - (k('ArrowUp') ? 1 : 0) + touch.stickY, -1, 1);
  if (game.mode === 'craft') {      // W and S are power; in the helicopter they lean it forward and back
    const ws = (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0), pedal = (touch.gas ? 1 : 0) - (touch.brake ? 1 : 0), kind = craft.active.S.kind;
    input.fwd = THREE.MathUtils.clamp(kz - touch.stickY, -1, 1); input.up = (k('Space') || touch.gas ? 1 : 0) - (k('ShiftLeft') || k('ShiftRight') || touch.brake ? 1 : 0);
    if (kind === 'plane') input.throttle = THREE.MathUtils.clamp(ws + pedal, -1, 1);
  }
  moves.input(input, 0, aimState.held && armed());
  const quick = game.mode === 'car' && FAST.has(car.type); input.boost = quick && boost.fuel > 0 && !boost.dry && input.throttle > 0 && (k('ShiftLeft') || k('ShiftRight') || touch.fast || push);
}

// soft fill so the dashboard reads in first person (always in the scene: toggling lights recompiles shaders)
const cabin = new THREE.PointLight('#ffe2c4', 0, 2.2, 1.6);
scene.add(cabin);

// ---------- mode switching ----------
const tmpV = new THREE.Vector3();
// any car within reach: yours, or one from the street
function reachable() {
  const s = car.state, P = player.state, own = life.gap({ x: s.x, z: s.z, h: s.h, len: car.length, wid: car.width }, P.x, P.z), i = life.nearest(P.x, P.z);
  const other = i < 0 ? 99 : life.gap(life.cars[i], P.x, P.z);
  if (carDead || places.carAway || (wreckage.afloat && own > 3.4)) return other < 3.4 ? i : null;
  return own < 4.6 && own <= other ? 'own' : other < 3.4 ? i : own < 4.6 ? 'own' : null;
}
// ---------- boats and aircraft ----------
const boost = { fuel: 1, dry: false };
const nearCraft = () => (game.mode === 'foot' && !places.inside ? craft.near(player.state.x, player.state.y, player.state.z) : null);
function board(c) {
  glide(); audio.door(true); buzz(12); craft.board(c); game.mode = 'craft'; game.carLook = 0; player.setVisible(!!c.S.remote);
  say(c.S.float ? (mobile ? 'Hold Gas for the burner, Brake lets heat out. The wind carries you.' : 'Space burns, Shift lets heat out. The wind carries you; W, A, D lean.') : c.S.remote ? (mobile ? 'You fly it from here. Gas climbs, Brake descends.' : 'You fly it from here. Space climbs, Shift descends. F to put the controls down.') : { boat: mobile ? 'Hold Gas. Steer with the stick.' : 'W and S for power, A and D to steer. F to get off.', plane: mobile ? 'Hold Gas. When fast, pull the stick back to climb.' : 'W for power. When fast, pull up with the down arrow or the mouse. A and D roll. F to jump out.', heli: mobile ? 'Gas climbs, Brake descends. Stick flies.' : 'Space climbs, Shift descends. W, S, A, D fly.' }[c.S.kind]);
}
function alight() {
  const c = craft.active; if (!c) return; if (c.S.remote) return handBack(c); const s = c.state, high = c.S.kind !== 'boat' && s.alt > 6; if (!high && c.S.kind !== 'boat' && Math.abs(s.speed) > 9) return say('Slow down first.');
  glide(); audio.door(false); craft.leave(); rider.craft(null); let x = s.x + Math.cos(s.h) * (c.S.W || 3), z = s.z - Math.sin(s.h) * (c.S.W || 3), roof = city.roofAt(x, z), up = c.S.kind !== 'boat' && s.y > 3 && roof > 2.5 && s.y > roof - 1.6, y = high ? s.y : up ? roof : city.heightAt(x, z);
  if (c.S.kind === 'boat') { let bd = 99; for (let r = 1.5; r < 8 + c.S.L * .4; r += .5) for (let a = 0; a < 6.28; a += .4) { const px = s.x + Math.sin(a) * r, pz = s.z + Math.cos(a) * r; if (r < bd && city.heightAt(px, pz) > -.5 && !city.resolveCircle(px, pz, .4).hit) { bd = r; x = px; z = pz; } } y = bd < 99 ? city.heightAt(x, z) : -1.6; }
  if (!high && !up) { const q = city.resolveCircle(x, z, .4); x = q.x; z = q.z; }
  player.setPose(x, z, s.h, y); game.mode = 'foot'; game.yaw = s.h; game.pitch = .12; player.setVisible(game.view === 'third'); if (high) { heights.bail(Math.sin(s.h) * s.speed, Math.cos(s.h) * s.speed); say(mobile ? 'Falling. Tap Parachute to open it. The stick steers.' : 'Falling. Space opens the parachute. W, A, S, D steer.'); } syncHud(true);
}
// the drone is flown by radio: you never left the ground
function handBack(c) { craft.leave(); if (!c.gone) craft.park(c); const p = player.state; game.mode = 'foot'; game.yaw = p.h; game.pitch = .12; camInit = false; player.setVisible(game.view === 'third'); syncHud(true);
}
craft.onBump = (k) => { fx.shake = Math.max(fx.shake, k); audio.impact(Math.min(1, k)); buzz(20); };
craft.onSlam = (k) => { fx.shake = Math.max(fx.shake, k * .35); audio.land?.(k); };
craft.onCrash = (c, v, wet) => {
  if (c.S.remote) { const s = c.state; for (let i = 0; i < 8; i++) craft.puff(s.x, s.y + .2, s.z, .4, 3); audio.impact(.3); if (c === craft.active) { handBack(c); say('Signal lost. A new drone is on its way.', 'bad'); } return; }
  const mine = c === craft.active, s = c.state, soft = wet && v < 45; if (!wet) { blast.explode(s.x, s.z, { at: s.y }); ruin.hit({ x: s.x, y: s.y, z: s.z, kind: 'blast', power: 2.4 }); } else audio.impact(1); fx.shake = 1; if (!mine) return;
  craft.leave(); game.mode = 'foot'; player.setPose(s.x, s.z, s.h, wet ? -1.4 : s.y); player.setVisible(game.view === 'third'); game.yaw = s.h; camInit = false; combat.hurt(soft ? 35 : 500, s.x, s.z);
};
function hop(to) { swapping = true; $('fadeTitle').textContent = $('fadeText').textContent = ''; $('fade').classList.add('on'); setTimeout(() => { to(); $('fade').classList.remove('on'); swapping = false; }, calm ? 60 : 420); }
const canTravel = () => (missions.active ? (say('Finish or drop the mission first.'), false) : police.level ? (say('Not while the police are after you.', 'bad'), false) : true);
function travel(c) {      // from the phone: straight to a boat or aircraft
  if (c.gone || c === craft.active || !canTravel()) return;
  hop(() => { places.eject(); places.close(); if (game.mode === 'car') toggleCarOut(); if (game.mode === 'craft') { craft.leave(); game.mode = 'foot'; } suit.land(); heroes.clear(); if (Math.hypot(c.state.x - c.home.x, c.state.z - c.home.z) > 3 && !c.air) craft.park(c); const s = c.state, side = c.S.kind === 'boat' ? c.S.W * .5 + 1.4 : (c.S.kind === 'heli' ? 3 : Math.min(6, c.S.span + 1.2)), x = s.x + Math.cos(s.h) * side, z = s.z - Math.sin(s.h) * side; player.setPose(x, z, s.h, city.isWater(x, z) ? -1.6 : city.heightAt(x, z)); player.setVisible(game.view === 'third'); game.yaw = s.h; camInit = false; fx.blend = 1; });
}
// the flight suit: on or off at any moment, even falling out of a plane
const compileNow = (o) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(fxLook.target); try { return renderer.compileAsync(o, camera, scene); } finally { renderer.setRenderTarget(was); } };      // shaders of something made during play, before it is seen
scene.userData.night = () => weather?.state.night || 0;
const suit = createSuit({ scene, player, city, craft, combat, blast, life, mobile, audio, say, onBump: (k) => { fx.shake = Math.max(fx.shake, k); audio.impact(k); buzz(20); }, onBoom: () => { fx.shake = 1; audio.explosion?.(40); const p = player.state; for (let i = 0; i < 40; i++) craft.puff(p.x, p.y + 1, p.z, .9, 14); }, prepare: compileNow, props });
suit.force.ruin = ruin; suit.water.use(debris);
// your own people, and the soldiers at the far end of the airfield
Object.assign(shared, { blast, suit, mobile, craft, game, flying: () => suit.flying || !!heroes?.flying, view: () => facing(), bubble: (who, text) => crew.bubble(who, text) });
crew = shared.crew = createCrew(shared, jobs); army = createArmy(shared); const war = createWar({ scene, city, craft, combat, police, blast, life, audio, camera, say, mobile, ruin: () => ruin, cannon: () => tank }); shared.war = war; police.eyes = () => war.sees; if (police.air) police.air.onWreck = (x, y, z) => { blast.explode(x, z, { y: y + .5 }); ruin.hit({ x, y: y + 1, z, kind: 'blast', power: 2 }); }; suit.force.targets = war; combat.onCrime = (k, x, z) => { army.noise(k, x, z); return police.crime(k, x, z); };
heroes = createHeroes({ scene, player, makeBody: () => createPlayer(people), city, combat, life, blast, suit, debris: () => debris, mobile, say, onBump: (k) => { fx.shake = Math.max(fx.shake, k); }, prepare: compileNow, look: () => facing(), cash: (n) => combat.onCash?.(n), busy: () => game.mode !== 'foot' || !!places.inside,
  onFoot: () => { if (game.mode !== 'foot' || places.inside) { say('On foot, out in the open.', 'bad'); return false; } if (suit.on) suitUp(); player.setVisible(game.view === 'third'); } });
controls = createControls({ game, suit, heroes, craft, mobile });
moves = createMoves({ scene, player, city, life, combat, audio, say, game, car, camera, mobile, suit, street, buzz, places: () => places, aim: (on) => { aimState.held = on; }, danger: () => police.level > 0 || moves.fightNear(), dust: (x, y, z) => craft.puff(x, y, z, .35, .7) });
const arsenal = createArsenal({ scene, combat, blast, player, life, city, ground, audio, mobile, camera, game, car, aimState, moves, suit, craft, say, places: () => places });
shared.arsenal = arsenal;
const heights = createHeights({ scene, player, city, moves, game, combat, audio, say, craft, suit, mobile, buzz, places: () => places, cash: (n) => combat.onCash(n) });
const grab = createHold({ scene, player, city, street, moves, combat, life, game, audio, say, chatter, craft, mobile, buzz, places: () => places });
function pull(x) { if (game.mode === 'craft' && !craft.active?.S.remote) { war.trigger = x && !sheetOpen(); return; } if (game.mode === 'car' && car.type === 'tank') tank.trigger(x && !sheetOpen()); else if (suit.on) suit.trigger(x && !sheetOpen()); else if (heroes.on) heroes.trigger(x && !sheetOpen()); else if (!x || !moves.strike()) combat.trigger(x); }
function suitUp() {
  if (!game.started || resting || swapping || combat.state.dead || player.state.down) return; if (places.inside) return say('Not enough room in here.'); if (heroes.on) heroes.drop();
  if (suit.on) { suit.wear(false); if (!player.state.grounded && player.state.y > 8) heights.bail(suit.vel?.x, suit.vel?.z); document.body.removeAttribute('data-suit'); return; }
  let y = 0, vel = null; if (game.mode === 'craft') { const c = craft.active; y = c.state.alt; vel = c.v.clone(); alight(); if (game.mode === 'craft') { craft.leave(); game.mode = 'foot'; player.setPose(c.state.x, c.state.z, c.state.h, c.state.y); } } else if (game.mode === 'car') { toggleCarOut(); const q = city.resolveCircle(car.state.x + Math.cos(car.state.h) * 1.7, car.state.z - Math.sin(car.state.h) * 1.7, .5); player.setPose(q.x, q.z, car.state.h); } else if (!player.state.grounded) y = 9;
  suit.wear(true); buzz(15); player.setVisible(game.view === 'third'); document.body.dataset.suit = 'on'; if (y > 6) suit.takeoff(vel?.x || 0, vel?.y || 2, vel?.z || 0);
  say(mobile || pad.on ? 'Suit on. Jump to fly.' : 'Suit on. Space to fly, Shift for power, X down, click to blast.', 'good'); syncHud(true);
}
// on foot at the kerb of a street in the middle of a real city, the car parked beside you
function arrive(id, at = null) {
  const s = (at && metro.streetNear(at.x, at.z, 400, 6)) || metro.streetNear(SITES[id].x, SITES[id].z, 900, 10), ox = Math.cos(s.h) * (s.w / 2 + 1.6), oz = -Math.sin(s.h) * (s.w / 2 + 1.6), q = city.resolveCircle(s.x + ox, s.z + oz, .5); player.setPose(q.x, q.z, s.h, 0); if (!carDead) car.setPose(s.x - Math.cos(s.h) * (s.w / 2 - 1.3), s.z + Math.sin(s.h) * (s.w / 2 - 1.3), s.h); game.yaw = s.h; game.pitch = .06; camInit = false;
}
// to one of the real cities, on foot in the middle of a street; it is built first if this is the first visit
function visit(id) {
  if (!canTravel()) return; say('Heading for ' + CITIES[id].name + '.');
  metro.load(id).then(async (C) => { if (C) { const s = metro.streetNear(SITES[id].x, SITES[id].z, 900, 10); await metro.settle(s.x, s.z); } if (!C) return say('That city did not load. Check the connection.', 'bad'); hop(() => { places.eject(); places.close(); if (game.mode === 'car') toggleCarOut(); if (game.mode === 'craft') { craft.leave(); game.mode = 'foot'; }
    suit.land(); heroes.clear(); arrive(id); fx.blend = 1; syncHud(true); }); });
}
function bring(id) {
  if (!canTravel()) return; if (game.mode !== 'foot' || places.inside) return say('Step outside first.');
  const p = player.state; let best = null; for (let r = 4; r < 60 && !best; r += 2) for (let a = 0; a < 6.28; a += .35) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (city.surfaceAt(x, z) === 'asphalt' && !world.resolveCircle(x, z, 2.4).hit) { best = [x, z]; break; } }
  if (!best) return say('No road near enough.'); if (carDead) mended(); car.setType(id); let h = 0; if (city.surfaceAt(best[0] + 6, best[1]) === 'asphalt' && city.surfaceAt(best[0] - 6, best[1]) === 'asphalt') h = Math.PI / 2; car.setPose(best[0], best[1], h); mended(); say(`${FLEET[id].name} is waiting on the road.`, 'good');
}
// G: what this vehicle can do that others cannot
pad = createGamepad({ $, touch, look, pull, aim: (on) => { if (suit.on) suit.guard(on); else { aimState.held = on; moves.guard(on); } }, game, suit, craft, menu, audio, say, sheetOpen, wheelOpen: () => wheel });
function special() { if (game.mode !== 'car' || !game.started) return; if (car.type === 'police' || car.type === 'medic') { car.siren(!car.sirenOn); if (!car.sirenOn) audio.siren(0); say(car.sirenOn ? 'Siren on. Traffic hears you.' : 'Siren off.'); } }
function toggleCar() {
  if (!game.started) return;
  if (game.mode === 'craft') return alight(); { const c = nearCraft(); if (c) return board(c); }
  if (game.mode === 'foot') {
    const pick = reachable(); if (pick === null) return; if (pick === 'own' && wreckage.turned) return wreckage.help(); if (wreckage.tumbling) return;
    const at = pick === 'own' ? car.state : life.cars[pick], side = (player.state.x - at.x) * Math.cos(at.h) - (player.state.z - at.z) * Math.sin(at.h) >= 0 ? 1 : -1; let broke = false;
    if (pick !== 'own' && at.pose) { at.pose = null; at.lift = 0; audio.land(1); return; }      // one left on its roof: heave it back over first
    if (pick !== 'own') {
      broke = wreckage.enter(at, side); const harm = wreckage.facts(), over = wreckage.turned || wreckage.afloat ? { pose: car.object3D.quaternion.clone(), lift: car.state.y } : null;
      const got = life.take(pick, { harm, ...over, x: car.state.x + (places.carAway ? 3000 : 0), z: car.state.z, h: car.state.h, color: car.color, type: car.type, lay: car.fallen ? 1.38 : 0 }), left = life.cars[pick];
      if (carDead) { life.wreck(left); left.paint = ownPaint; carDead = false; }
      for (const b of blast.burning) if (b.own) { b.own = null; b.car = left; }      // the one you left is still on fire
      car.setType(got.type); car.setPose(got.x, got.z, got.h); if (got.lay) car.fall(Math.sign(got.lay)); car.paint(got.color); wreckage.apply(got.harm); damage = 0; tasks.add('cars'); if (got.driven) { say('The driver ran for it.'); combat.onCrime('assault', got.x, got.z); }
    }
    glide(); audio.door(true); buzz(12);
    game.mode = 'car'; fx.lastSpeed = car.state.speed; player.setVisible(!!car.bike && game.view === 'third'); game.carLook = 0; car.setLights(true); if (car.bike) { car.stand(); rider.mount(car); } wreckage.seated(side, broke);
  } else {
    if (wreckage.turned) return wreckage.help();      // the same button puts it back on its wheels, from the seat too
    const v = car.state.speed, fast = Math.abs(v) > 3; if (Math.abs(v) > 22) return;      // stepping out of a moving car hurts, and at speed the door stays shut
    glide(); audio.door(false); buzz(12); rider.dismount(); if (fast) car.fall();
    if (city.isWater(car.state.x, car.state.z)) { const d = car.doorPosition(); player.setPose(d.x, d.z, car.state.h, -1.6); game.yaw = car.state.h; game.mode = 'foot'; player.setVisible(game.view === 'third'); car.setLights(false); syncHud(true); return; }
    let d = car.doorPosition();                       // step out on whichever side is clear
    if (world.resolveCircle(d.x, d.z, 0.45).hit) d.set(2 * car.state.x - d.x, 0, 2 * car.state.z - d.z);
    const out = city.resolveCircle(d.x, d.z, 0.4);
    player.setPose(out.x, out.z, car.state.h); game.yaw = car.state.h; game.pitch = 0.12;
    game.mode = 'foot'; player.setVisible(game.view === 'third'); car.setLights(false);
    if (fast) { combat.hurt(Math.min(70, (Math.abs(v) - 3) * 3.5)); player.ragdoll(Math.sin(car.state.h) * v * .6, 1, Math.cos(car.state.h) * v * .6); }
  }
  syncHud(true);
}
// thrown off the bike: it goes down, you carry on through the air
function spill(hard) {
  const s = car.state, v = Math.max(-28, Math.min(28, fx.wasSpeed || s.speed)), sn = Math.sin(s.h), cs = Math.cos(s.h), x = s.x, z = s.z; glide(); rider.dismount(); car.fall(Math.random() < .5 ? -1 : 1); game.mode = 'foot'; car.setLights(false);
  const q = city.resolveCircle(x - sn * .3, z - cs * .3, .4); player.setPose(q.x, q.z, s.h, city.heightAt(q.x, q.z)); player.setVisible(game.view === 'third'); game.yaw = s.h; player.ragdoll(sn * v * .55, 2.6 + Math.abs(v) * .12, cs * v * .55); combat.hurt(Math.min(85, hard * 2.6)); fx.shake = 1; audio.impact(1); syncHud(true);
}
function toggleView() {
  if (!game.started) return;
  glide(); audio.click();
  game.view = game.view === 'third' ? 'first' : 'third';
  if (game.mode === 'foot' || rider.on) player.setVisible(game.view === 'third');
  syncHud(true); tellCam();
}

// ---------- camera ----------
const eye = new THREE.Vector3(), camPos = new THREE.Vector3(), camTarget = new THREE.Vector3(), want = new THREE.Vector3();
let camInit = false;
function clipCamera(target, pos) {
  // pull the camera towards the target if a building is in the way
  const steps = 7; let t = 1;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps, x = target.x + (pos.x - target.x) * f, z = target.z + (pos.z - target.z) * f;
    if (game.mode === 'foot' && target.y > 4.6 ? !places.inside && city.roofAt(x, z) > Math.max(2.5, target.y + (pos.y - target.y) * f - .2) : (places.inside ? here().resolveCircle(x, z, .2) : street.clip(x, z, .35)).hit) { t = Math.max(0.12, (i - 1) / steps); break; }
  }
  if (t < 1) pos.lerpVectors(target, pos, t);
}
// a job being explained is framed like a film: bars, and a slow walk of the camera round you at head height
const film = { on: false, t: 0, a: 0, from: new THREE.Vector3(), q: new THREE.Quaternion() };
function filmCamera(dt) {
  const s = player.state, y = (s.y || 0) + 1.55; if (!film.t) { film.a = s.h + .9; film.from.copy(camera.position); film.q.copy(camera.quaternion); } film.t += dt;
  const k = Math.min(1, film.t / 1.6), e = k * k * (3 - 2 * k), a = film.a - film.t * .05; let R = 2.5; for (; R > 1; R -= .25) if (!city.resolveCircle(s.x + Math.sin(a) * R, s.z + Math.cos(a) * R, .3).hit) break;
  const x = s.x + Math.sin(a) * R, z = s.z + Math.cos(a) * R; camera.position.set(x, Math.max(y - .1, city.heightAt(x, z) + .5), z); const side = innerWidth > 700 ? .55 : 0; camera.lookAt(s.x + Math.cos(a) * side, y - .04, s.z - Math.sin(a) * side);
  if (e < 1) { const to = camera.quaternion.clone(); camera.position.lerpVectors(film.from, camera.position, e); camera.quaternion.slerpQuaternions(film.q, to, e); }
}
function updateCamera(dt) {
  if (game.mode === 'craft') fx.fov = craft.camera(camera, camPos, dt, game.carLook *= lookId === null && !dragging ? Math.exp(-dt * 1.6) : 1, THREE.MathUtils.clamp(-(game.pitch - .12), -.6, .6) * (game.view === 'first' ? 1 : -1), game.view === 'first', !camInit);
  else if (game.mode === 'foot' && airy().air > .999) { flyCamera(dt); wasAt.copy(player.state); }
  else if (game.mode === 'foot') {
    footCamera(dt); const k = airy().air; if (k > .001) { footPos.copy(camera.position); footQ.copy(camera.quaternion); const fov = fx.fov; keepPos.copy(camPos); flyCamera(dt); camPos.copy(keepPos); camera.position.lerpVectors(footPos, camera.position, k); camera.quaternion.slerp(footQ, 1 - k); fx.fov = fov + (fx.fov - fov) * k; } else suit.far = null;
  } else { carCamera(dt); fx.fov += race.wide; }
  shakeCamera(dt); if (race.open) race.view(camera, dt);
}
const footPos = new THREE.Vector3(), keepPos = new THREE.Vector3(), footQ = new THREE.Quaternion(), wasAt = new THREE.Vector3();
const airy = () => (heroes.on ? heroes : suit);      // whoever is in the air: the suit or a hero
function flyCamera(dt) {
    const p = player.state, cp = Math.cos(game.pitch), sp = Math.sin(game.pitch), v = airy().speed, d = tmpV.set(Math.sin(game.yaw) * cp, -sp, Math.cos(game.yaw) * cp), far = game.view === 'first' ? -.4 : heroes.on ? heroes.far : 4 + Math.min(1, v / 160) * 2; suit.far = (suit.far ?? far) + (far - (suit.far ?? far)) * (1 - Math.exp(-dt * 4));
    camTarget.set(p.x, p.y + 1.35, p.z); let q = suit.far; if (q > 0) for (let i = 1; i <= 8; i++) { const s = q * i / 8, x = p.x - d.x * s, y = camTarget.y + .5 - d.y * s, z = p.z - d.z * s, roof = city.roofAt(x, z); if (roof > 2.5 && y < roof + .3 && p.y > -1) { q = Math.max(.8, q * (i - 1) / 8); break; } }
    camera.position.copy(camTarget).addScaledVector(d, -q); if (q > 0) camera.position.y = Math.max(camera.position.y + .5, city.heightAt(camera.position.x, camera.position.z) + .4, suit.deep ? -99 : .3); camPos.copy(camera.position); camera.lookAt(camTarget.x + d.x * 30, camTarget.y + d.y * 30 + .2, camTarget.z + d.z * 30); fx.fov = 64 + Math.min(1, v / 220) * 26 + THREE.MathUtils.smoothstep(v, 220, 1300) * 15; if (v > 250) fx.shake = Math.max(fx.shake, .05 + THREE.MathUtils.smoothstep(v, 250, 1389) * .13);
}
function footCamera(dt) {
    const p = player.state, fwd = tmpV.set(Math.sin(game.yaw), 0, Math.cos(game.yaw));
    const cp = Math.cos(game.pitch), sp = Math.sin(game.pitch);
    if (game.view === 'first') {
      camera.position.set(p.x + fwd.x * 0.08, p.y + player.eyeHeight, p.z + fwd.z * 0.08);
      camera.lookAt(camera.position.x + fwd.x * cp, camera.position.y - sp, camera.position.z + fwd.z * cp);
      fx.fov = 72;
    } else {
      camTarget.set(p.x, p.y + 1.45, p.z); moves.eye(camTarget); heights.eye(camTarget); grab.eye(camTarget);
      const A = aimState.k, out = aimState.out += ((suit.on || heroes.on ? Math.min(1.7, camera.aspect * 1.6) : armed() ? 1 : 0) - aimState.out) * (1 - Math.exp(-dt * 8)), room = places.inside, dist = (room ? room.cameraDist  : heroes.on ? heroes.far + .5 : suit.on ? 4.7 : 4.2 + heights.k.chute * 4.5) - A * (room ? .9 : 2.1), side = Math.max(out * .5, A * .62); camTarget.x -= fwd.z * side; camTarget.z += fwd.x * side; camTarget.y += A * .12;   // over the right shoulder while aiming
      want.set(camTarget.x - fwd.x * cp * dist, Math.max(p.y + 0.35, camTarget.y + sp * dist + 0.25), camTarget.z - fwd.z * cp * dist);
      if (room) want.y = Math.min(want.y, room.floor + room.ceiling - .25);
      clipCamera(camTarget, want);
      if (!camInit || camPos.distanceTo(want) > 25) camPos.copy(want);   // snap after a teleport
      if (airy().air > .001) camPos.addScaledVector(eye.set(p.x, p.y, p.z).sub(wasAt), airy().air); wasAt.set(p.x, p.y, p.z);      // in the air it goes along with you, so nothing has to catch up afterwards
      camPos.lerp(want, 1 - Math.exp(-dt * 14));
      camera.position.copy(camPos); camera.lookAt(camTarget.x, camTarget.y + 0.1, camTarget.z);
      fx.fov = 62 + Math.min(player.state.speed, 6) * 0.7 - A * 12;
    }
}
function carCamera(dt) {
    const back = !sheetOpen() && keys.has('KeyX'), lookWas = game.carLook; if (back) game.carLook = Math.PI;
    const c = car.state, y0 = world.heightAt(c.x, c.z);
    game.carLook *= (car.type !== 'tank' && lookId === null && document.pointerLockElement !== canvas && !dragging) ? Math.exp(-dt * 2.2) : 1;
    const speedK = Math.min(Math.abs(c.speed) / 60, 1);
    if (game.view === 'first') {
      const h = c.h, s = Math.sin(h), co = Math.cos(h);
      eye.copy(car.eye); eye.x += THREE.MathUtils.clamp(c.lateralG * 0.018, -0.03, 0.03); eye.z += THREE.MathUtils.clamp(-c.longG * 0.022, -0.035, 0.035); eye.y += c.pitch * 0.2;
      camera.position.set(c.x + eye.x * co + eye.z * s, y0 + eye.y, c.z - eye.x * s + eye.z * co);
      const a = h + game.carLook, pitch = THREE.MathUtils.clamp(game.pitch - 0.12, -0.5, 0.5);
      camera.lookAt(camera.position.x + Math.sin(a), camera.position.y - Math.sin(pitch) - 0.035, camera.position.z + Math.cos(a));
      fx.fov = 70 + speedK * 8;
    } else {
      const a = c.h + game.carLook, big = Math.max(0, (car.kit.tall || 1.4) - 1.75), dist = (car.bike ? 4.3 : 5.6) + Math.max(0, car.length - 4.9) * .75 + speedK * 1.5, hgt = 1.75 + big * 1.1 + Math.max(0, game.pitch - 0.12) * 4;
      camTarget.set(c.x, y0 + 0.95 + big * .7, c.z);
      want.set(c.x - Math.sin(a) * dist, y0 + hgt, c.z - Math.cos(a) * dist);
      clipCamera(camTarget, want);
      camPos.add(race.carry); if (!camInit || camPos.distanceTo(want) > 25) camPos.copy(want);   // snap after a teleport
      if (back) camPos.copy(want); camPos.lerp(want, 1 - Math.exp(-dt * 7));
      camera.position.copy(camPos); const ahead = back ? -2 : 2; camera.lookAt(camTarget.x + Math.sin(c.h) * ahead, camTarget.y, camTarget.z + Math.cos(c.h) * ahead);
      fx.fov = 62 + speedK * 12;
    }
    if (back) { game.carLook = 0; camInit = false; } else if (lookWas === Math.PI) game.carLook = 0;
}
function shakeCamera(dt) {
  camInit = !keys.has('KeyX') || game.mode === 'foot';
  // impact shake and landing dip, both decaying
  const calmK = calm ? 0 : 1, t = game.time * 34;
  fx.shake *= Math.exp(-dt * 7); fx.dip *= Math.exp(-dt * 9);
  camera.position.y -= fx.dip * calmK;
  camera.rotateZ(Math.sin(t * 1.3) * fx.shake * 0.02 * calmK); camera.rotateX(Math.sin(t) * fx.shake * 0.018 * calmK);
  if (fx.blend < 1) {
    fx.blend = Math.min(1, fx.blend + dt / (calm ? 0.01 : 0.42)); const e = 1 - Math.pow(1 - fx.blend, 3);
    want.copy(camera.position); camera.position.lerpVectors(fx.from, want, e);
    camera.quaternion.slerpQuaternions(fx.fromQ, camera.quaternion.clone(), e);
  }
  const glass = arsenal.view(dt); if (glass !== 'on') camera.fov += (fx.fov - camera.fov) * (glass ? 1 : 1 - Math.exp(-dt * 8));
  carModel.mats.Glass.opacity = game.mode === 'car' && game.view === 'first' ? 0.07 : 0.42;
  cabin.intensity = game.mode === 'car' && game.view === 'first' ? 1.1 : 0;
  cabin.position.copy(camera.position); cabin.position.y += 0.12;
  camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
}

// ---------- HUD ----------
let placeTill = 0; const hud = { speed: $('speed'), unit: $('unit'), place: $('place'), act: $('act'), actLabel: $('actLabel'), camLabel: $('camLabel') };
const was = {}; function put(id, text) { if (was[id] !== text) { was[id] = text; $(id).textContent = text; } }
let shownSpeed = -1, easedSpeed = 0, shownPlace = '', tellT = 0;
function countSpeed(dt) {            // the number rolls to the real speed instead of jumping
  const v = Math.abs(suit.flying ? suit.shown : game.mode === 'craft' ? (craft.active.S.kind === 'boat' ? craft.active.state.speed : craft.active.v.length()) : car.state.speed) * 3.6;
  easedSpeed += (v - easedSpeed) * (calm ? 1 : 1 - Math.exp(-dt * 14));
  const n = Math.round(easedSpeed);
  if (n !== shownSpeed) { shownSpeed = n; hud.speed.textContent = n; }
}
function tellCam() { $('cam').classList.add('tell'); clearTimeout(tellT); tellT = setTimeout(() => $('cam').classList.remove('tell'), 1600); }
// magnetic lean, mouse only
if (!mobile && !calm) for (const id of ['cam', 'act', 'start']) {
  const b = $(id);
  b.addEventListener('pointermove', (e) => { const q = b.getBoundingClientRect(); b.style.translate = `${(e.clientX - q.left - q.width / 2) * 0.12}px ${(e.clientY - q.top - q.height / 2) * 0.18}px`; });
  b.addEventListener('pointerleave', () => { b.style.translate = '0 0'; });
}
function syncHud(force) {
  document.body.toggleAttribute('data-guns', game.mode === 'craft' && !craft.active.S.remote); document.body.toggleAttribute('data-quick', game.mode === 'car' && FAST.has(car.type)); document.body.toggleAttribute('data-tank', game.mode === 'car' && car.type === 'tank'); document.body.dataset.mode = game.mode === 'foot' ? 'foot' : 'car'; const fly = game.mode === 'craft' ? craft.active : null; document.body.dataset.view = game.view;
  const ask = game.mode === 'foot' ? moves.prompt || places.prompt || (places.inside ? null : ambient.prompt(player.state.x, player.state.z)) : null, inRoom = !!places.inside;
  const can = fly ? true : nearCraft() ? true : game.mode === 'car' ? Math.abs(car.state.speed) <= 22 : ask !== null || (!inRoom && reachable() !== null);
  hud.act.disabled = !can; hud.act.classList.toggle('plain', ask !== null);
  hud.act.classList.toggle('show', can);
  hud.act.classList.toggle('side', game.mode === 'car' && game.view === 'first');
  hud.actLabel.textContent = ask !== null ? ask : game.mode === 'car' ? (wreckage.turned ? 'Roll it over' : Math.abs(car.state.speed) > 3 ? 'Jump out' : 'Get out') : reachable() === 'own' || reachable() === null ? (wreckage.turned ? 'Roll it over' : car.bike ? 'Get on' : 'Get in') : life.cars[reachable()]?.bike ? 'Take bike' : wreckage.locked(life.cars[reachable()]) ? 'Break in' : 'Take car';
  if (fly) hud.actLabel.textContent = fly.S.kind === 'boat' ? 'Get off' : fly.state.alt > 6 ? 'Jump out' : 'Get out'; else if (ask === null && nearCraft()) hud.actLabel.textContent = 'Board ' + nearCraft().S.name.toLowerCase();
  hud.camLabel.textContent = game.view === 'third' ? 'First person' : 'Third person';
    const px = game.mode === 'car' ? car.state.x : player.state.x, pz = game.mode === 'car' ? car.state.z : player.state.z;
  const place = (here().districtAt(px, pz) || '').replace(/[A-Z]{2,}/g, (w) => w[0] + w.slice(1).toLowerCase());
  // what to do next: the story job, the side job, or the way to the next story job
  const next = missions.markers.find((q) => q.kind === 'start'), idle = !jobs.job && next;
  const race = missions.objective ? null : races.objective, way = !missions.objective && !race && !jobs.job && menu.way.on ? menu.way : null, side = race || way;
  const o = missions.objective || (side ? { text: race ? race.text : `Route to ${way.name}`, dist: Math.hypot(side.x - px, side.z - pz) } : idle ? { text: `Next job: ${next.title}`, dist: Math.hypot(next.x - px, next.z - pz) } : jobs.objective(px, pz, game.mode === 'car')), goal = missions.objective || side || (idle ? next : jobs.target), tone = Number.isFinite(o.time) && o.time < 10 ? 'bad' : '', to = goal && metro.wide.way(px, pz, goal), gap = metro.wide.away && to && o.dist > 1 ? to.dist : o.dist;      // in the full-size city the goal may lie in the built middle
  put('money', jobs.sandbox ? 'Sandbox' : '$' + jobs.save.money.toLocaleString('en-US')); put('goal', o.text); put('dist', police.level && missions.objective && !(o.dist > 1) ? '' : gap < 1000 ? Math.round(gap / 5) * 5 + ' m' : (gap / 1000).toFixed(1) + ' km');
  const timed = Number.isFinite(o.time), cargo = Number.isFinite(o.care), prog = Number.isFinite(o.progress);
  put('left', [timed ? `${Math.floor(o.time / 60)}:${String(Math.floor(o.time % 60)).padStart(2, '0')}` : '', cargo ? `${o.cargo || 'parcel'} ${Math.round(o.care)}%` : '', prog ? `${Math.round(o.progress * 100)}%` : ''].filter(Boolean).join('  ·  ')); $('job').dataset.tone = tone;
  camera.getWorldDirection(tmpV); $('arrow').style.transform = `rotate(${(Math.atan2(tmpV.x, tmpV.z) - Math.atan2(to.x, to.z)) * 57.2958}deg)`;
  if (fly) put('health', fly.S.kind === 'boat' ? '' : `${Math.round(fly.state.alt)} m up${fly.S.kind === 'plane' ? `  ·  power ${Math.round(fly.thr * 100)}%` : ''}${fly.stalled && fly.air ? '  ·  STALL, nose down' : ''}`);
  else if (game.mode === 'car' && boost.fuel < .99) put('health', boost.dry ? 'Boost refilling' : `Boost ${Math.round(boost.fuel * 100)}%`);
  else put('health', damage > 25 ? (damage > 75 ? 'Engine failing' : damage > 55 ? 'Engine smoking' : 'Dented') : '');
  // in the real cities: the city's name first, then the street you are on
  if (place === shownPlace && performance.now() > placeTill) { const street = (player.state.y < 40 && metro.streetName(px, pz)) || place; if (hud.place.textContent !== street) hud.place.textContent = street; }
  if (place !== shownPlace) {
    // new district slides in from the side you are heading towards
    const h = game.mode === 'car' ? car.state.h : player.state.h, dir = Math.sin(h - game.yaw) < 0 ? 1 : -1;
    shownPlace = place; hud.place.textContent = place; placeTill = performance.now() + 5000; tasks.visit(place); tasks.set('guns', combat.state.owned.length - 1);
    if (!calm) hud.place.animate([{ transform: `translateX(${dir * 24}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'ease-out' });
  }
}

// ---------- loop ----------
// The size comes from the canvas on the page itself: while an iPhone turns, innerWidth still tells the old shape for a moment,
// and a picture drawn to that shape is stretched. Checked every frame too, so it can never stay wrong.
const shape = { w: 0, h: 0 };
function resize() {
  const q = renderer.domElement, w = q.clientWidth || innerWidth, h = q.clientHeight || innerHeight; shape.w = w; shape.h = h;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
new ResizeObserver(() => { const q = renderer.domElement; if (q.clientWidth !== shape.w || q.clientHeight !== shape.h) resize(); }).observe(renderer.domElement);
for (const t of [screen.orientation, window.visualViewport]) t?.addEventListener?.(t === screen.orientation ? 'change' : 'resize', resize);
addEventListener('orientationchange', () => { for (const ms of [0, 60, 200, 450, 900, 1600]) setTimeout(() => { scrollTo(0, 0); resize(); }, ms); });
// three.js would revisit every object for each picture it draws (view, shadows, reflections). The city never moves, so once
// per frame only what is visible and can move is brought up to date.
scene.updateMatrixWorld(true); scene.matrixWorldAutoUpdate = false;
const sea = city.group.children.filter((o) => o.name === 'water');
function moveWorld() { for (const o of scene.children) if (o !== city.group && o !== metro.group && o.visible && !o.userData.rest) o.updateMatrixWorld(); for (const o of sea) o.updateMatrixWorld(); }
const fxLook = createLook(renderer, scene, camera, { mobile, sun: { position: sunDir } }); if (sharp) fxLook.scale = pixelRatio;

const weather = params.has('bake') ? null : createWeather({ scene, camera, sun, hemi, gi, sky, look: fxLook, city, metro, life, audio, mobile, aim: aimSun }), wind = { y: 0, z: 0 };
race.wire({ craft, board, rider, car, player, life, jobs, say, audio, camera, mended, hop, canTravel, goHome, weather, look: fxLook, place: shared.place, prepare: compileNow, leaveAll() { places.eject(); places.close(); if (game.mode === 'craft') craft.leave(); suit.land(); heroes.clear(); rider.dismount(); } });
metro.wide.wire({ game, car, player, camera, camPos, life, craft, weather, hop, leaveAll() { places.eject(); places.close(); if (game.mode === 'craft') { craft.leave(); game.mode = 'foot'; } suit.land(); heroes.clear(); rider.dismount(); } });
const bystanders = weather && createBystanders({ scene, life, city, street, hold: grab, chatter, suit, weather, player, blast, combat, police, camera, craft, tasks, mobile, hurt: () => damage });
photo = createPhoto({ canvas, camera, game, player, city, places: () => places, fxLook, weather, audio, say, pad: () => pad, may: () => game.started && !sheetOpen() && !resting && !swapping && !wheel && !combat.state.dead, subject: () => { const q = game.mode === 'car' ? car.state : game.mode === 'craft' ? craft.active.state : player.state; return { x: q.x, y: q.y || 0, z: q.z }; }, changed: () => { releaseAll(); last = performance.now(); } });
pad.onBack = () => photo.open(); addEventListener('keydown', (e) => { if (e.code === 'KeyI' && !e.repeat) photo.open(); });
if (weather) weather.onSonic = () => { fx.shake = 1; audio.explosion?.(30); };
/** the street in the paint of your car. On a phone that is a blurred picture of 128 points: only the large still things are drawn into it. Every other kind of thing there
    is one more way of drawing for this frame, and Safari keeps fewer than a hundred of them ready (docs/SMOOTH.md) */
const BIG = /^(wall|ground|hill|water|metro (wall|shell|ground|quay|bridge|landmarks)|wide (ground|far|quay))$/, bigOnes = []; let bigT = 0;
function mirror() {
  if (!mobile) return car.reflect(renderer, scene, hideInCube, 256, 420);
  if (--bigT < 0 || bigOnes.length < 6) { bigT = 20; bigOnes.length = 0; const p = car.state, take = (o) => { if (!o.visible) return; if (BIG.test(o.name) && o.isMesh) { const b = o.boundingSphere || o.geometry.boundingSphere; if (!b || !o.frustumCulled || Math.hypot(b.center.x + o.matrixWorld.elements[12] - p.x, b.center.z + o.matrixWorld.elements[14] - p.z) < 170 + b.radius) bigOnes.push(o); } for (const q of o.children) take(q); }; take(city.group); take(metro.group); for (const o of scene.children) if (o === sky || o.isLight || o === gi) bigOnes.push(o); }
  const all = scene.children; scene.children = bigOnes; try { car.reflect(renderer, scene, hideInCube, 128, 160); } finally { scene.children = all; }
}
const hideInCube = [car.smoke, ...(mobile ? life.walkers.map((k) => k.w.object3D) : [])];
/** a shot strikes a wall: heard from where it happens, in what it is made of. Returns nothing, so the wall still breaks */
function wallSound(x, y, z) { const p = player.state, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), now = performance.now(); if (d > 70 || now - (wallSound.t || 0) < 45) return; wallSound.t = now; audio.hit(city.isWater(x, z) ? 'water' : 'stone', d, -(dx * Math.cos(game.yaw) - dz * Math.sin(game.yaw)) / (d + 1)); }
const snd = { mode: 'foot', firstPerson: false, speed: 0, throttle: 0, slide: 0, shoreDistance: 60 };
function hurt(k) { k *= race.soft; if (car.type === 'tank') k *= .25; damage = Math.min(100, damage + k * k * 34); if (damage >= 100 && !carDead && !blast.burning.some((b) => b.own)) { blast.ignite(null, car); say('The engine is on fire. Get out.', 'bad'); } jobs.damage(k); missions.damage(k); }
let coming = null, last = performance.now(), hudT = 0, frames = 0, span = 0, worst = 0;
let saving = false;      // the computer draws at 30 to save power: said once
const fence = mobile ? createFence(renderer) : null;
const pace = createPace({ calm: mobile, done: fence?.done, min: minRatio, max: maxRatio, start: pixelRatio, apply: (v) => { pixelRatio = v; if (sharp) fxLook.scale = v; else { renderer.setPixelRatio(v); resize(); } } });
const meter = params.has('fps') && document.body.appendChild(Object.assign(document.createElement('output'), { id: 'fps' }));   // add ?fps to the link to read the real frame rate on any device
let codeSum = 0, codeMost = 0, lateN = 0, lateOwn = 0; if (meter) meter.style.cssText = 'white-space:pre;text-align:center;position:fixed;top:env(safe-area-inset-top,0);left:50%;translate:-50% 0;z-index:99;padding:4px 10px;font:600 13px ui-monospace,monospace;color:#f3ece0;background:rgba(20,23,27,.8);border-radius:0 0 12px 12px;pointer-events:none';
// your own car is fifty parts up close; from a distance it is drawn as one, like every other car. Same model, same paint and dents
const ownCar = { x: 0, z: 0, h: 0, lift: 0, pose: new THREE.Quaternion(), type: '', color: '#fff', wid: 2, len: 4.6, tall: 1.4, lod: 1 };
let moreT = 0;
function dressMore(dt) {
  if (!police.level || (moreT -= dt) > 0) return; moreT = .5; for (const [kind, want] of [['police', Math.min(4, police.level + 1)], ['army', police.level > 4 ? 3 : 0]]) { let free = 0, all = 0; for (const a of combat.actors) if (a.kind === kind) { all++; if (!a.active) free++; } if (!free && all < want) { const a = dressOne(kind); if (a) combat.release(a); return; } }
}
function farCar() {
  const o = car.object3D, p = o.position, far = game.mode !== 'car' && o.visible && !car.bike && !car.held && car.type !== 'tank' && (p.x - camera.position.x) ** 2 + (p.z - camera.position.z) ** 2 > (life.own ? 52 : 56) ** 2; if (!far) { life.own = null; return; }
  if (!life.own) { const f = wreckage.facts(), F = FLEET[car.type]; if (!F) return; Object.assign(ownCar, { type: car.type, color: car.color, hurt: f.hurt, dirt: f.dirt, len: F.size.z, wid: F.size.x - .04, tall: F.size.y, lod: 1 }); life.own = ownCar; }
  ownCar.x = p.x; ownCar.z = p.z; ownCar.lift = p.y; ownCar.h = car.state.h; ownCar.pose.copy(o.quaternion);
}
const fewer = mobile && !params.has('allways') ? createFewer(scene, camera, viewList.aside, [city.group, metro.group], horizon) : null;
let boneT = 0, ownMs = 0, ownWas = 0, skipped = 0;      // ownMs: our own code in the last frame; when it was a full one the next mirror picture for the car's paint waits
function draw(dt) {
  turnShadow(photo.on ? null : camera); if (life.own) car.object3D.visible = false; if ((boneT -= dt) < 0) { boneT = 4; quiet(scene, city.group); }
  still.length = 0; still.push(city.group); for (const o of metro.group.children) if (!o.isMesh && o.visible) still.push(o); camera.updateMatrixWorld(); towns.length = 0; if (camera.position.z < 700) towns.push(city.blds); for (const id in metro.cities) if (metro.cities[id].group.visible) towns.push(metro.cities[id].blds); horizon.look(camera.position, towns); viewList.show(still, camera, sun.shadow.camera.far * 2.2); fewer?.before();
  airOf(scene.fog, camera.position.x, camera.position.z, camera.position.z > 11000 && metro.wide.id);
  try { fxLook.render(dt); } finally { viewList.hide(); fewer?.after(); if (life.own) car.object3D.visible = true; turnShadow(null); }
}
function frame(now) {
  const began = performance.now();
  if (pace.skip(now)) { slices.after(began, 5); return; }      // a phone that cannot hold 60 draws every second beat; the city is built in the others
  const raw = Math.min(Math.max((now - last) / 1000, 0), 0.5), dt = Math.min(raw, 0.05) * (photo?.on ? 0 : wheel || heroes.wheelOpen ? .2 : 1) * heroes.slow; last = now;   // the first frame's timestamp can predate the city build
  game.time += dt;
  pad.update(raw); const live = game.started && !sheetOpen();      // a card or the phone holds the whole world still
  if (live) {
    readInput(); pad.apply(input); if (raceHeld) { input.throttle = 0; input.handbrake = true; }
    if (game.mode === 'car') {
      if (damage > 60) input.throttle = Math.min(input.throttle, 1 - (damage - 60) / 70);      // a hurt engine
      props.strike(car, struck);
      if (struck.loss) { car.bump(struck.loss); fx.lastSpeed = car.state.speed - struck.loss * Math.sign(car.state.speed); fx.shake = Math.max(fx.shake, .25 + struck.force * .6); audio.impact(Math.min(1, .3 + struck.force)); buzz(25); hurt(struck.force * .5); }
      boost.fuel = THREE.MathUtils.clamp(boost.fuel + (input.boost ? -dt / 5 : dt / 7), 0, 1); if (boost.fuel <= 0) boost.dry = true; else if (boost.fuel > .25) boost.dry = false; if (input.boost) { fx.shake = Math.max(fx.shake, .12); fx.fov += 9; }
      car.rain = weather?.state.rain || 0; wreckage.update(dt, { driving: true, input }); car.update(dt, input, world); if (car.sirenOn) audio.siren(.7, 0);
      const lost = car.held ? 0 : Math.abs(fx.lastSpeed) - Math.abs(car.state.speed);        // sudden loss beyond braking = a hit
      if (lost > 2.2) { for (const c of life.cars) if (!race.active && !c.wreck && Math.hypot(c.x - car.state.x, c.z - car.state.z) < 5.4) { blast.shotCar(c, lost * 5); break; }
        const k = Math.min(1, lost / 14); fx.shake = Math.max(fx.shake, k); audio.impact(k); buzz(20 + k * 40); hurt(k); const s = Math.sin(car.state.h) * Math.sign(fx.lastSpeed), c = Math.cos(car.state.h) * Math.sign(fx.lastSpeed); if (lost > 5) ruin.hit({ x: car.state.x + s * 2.3, y: .9, z: car.state.z + c * 2.3, kind: 'car', power: Math.min(2, lost / 12) }); props.burst(car.state.x + s * 2.1, .6, car.state.z + c * 2.1, 10 + k * 26 | 0, 4 + k * 5); }
      fx.wasSpeed = fx.lastSpeed; fx.lastSpeed = car.state.speed;
      const p = player.state; if (game.mode === 'car') { p.x = car.state.x; p.z = car.state.z; p.h = car.state.h; }      // unseen inside: no need to pose the body
      if (game.mode === 'car' && rider.on !== !!car.bike) { if (car.bike) { rider.mount(car); player.setVisible(game.view === 'third'); } else { rider.dismount(); player.setVisible(false); } } if (car.bike && game.mode === 'car') { const knocked = car.state.hits !== fx.hits; fx.hits = car.state.hits; if ((lost > 6.5 && knocked) || struck.force > .5) spill(Math.max(lost, 6)); else { player.object3D.visible = game.view === 'third'; rider.update(dt); } }
    } else if (game.mode === 'craft') wreckage.update(dt, { driving: false, input: IDLE }), car.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);      // the body rides along unseen
    else {
      if (rider.on) rider.dismount(); wreckage.update(dt, { driving: false, input: IDLE }); car.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
      const air = !player.state.grounded, vy = player.state.vy;
      if (suit.on && !suit.flying && !places.inside && input.jump && !suit.held0) suit.takeoff(0, 9, 0); suit.held0 = input.jump; if (suit.on && !places.inside && !suit.flying) { input.jump = false; if (input.up < 0) suit.cancel(); }
      if (suit.flying) { const all = raw * dt / Math.max(Math.min(raw, .05), 1e-4); for (let left = all; left > 1e-5 && suit.flying; left -= .05) suit.fly(Math.min(left, .05), input, game.yaw, game.pitch, feet); suit.clocked(all); }      // a slow frame is flown in several steps, so distance never falls behind the clock
      else if (heroes.on && !places.inside) heroes.move(dt, input, game.yaw, game.pitch, feet); else { heights.before(dt, input); grab.before(dt, input); player.update(dt, input, game.yaw, places.inside ? here() : feet); }
      const p = player.state; if (p.splash) { for (let i = 0; i < 12; i++) craft.puff(p.x, -.4, p.z, 1, 2 + p.splash * .4); audio.land(.8); p.splash = 0; }
      if (p.swim && p.speed > .8 && Math.random() < dt * 24) craft.puff(p.x - Math.sin(p.h) * .9 + (Math.random() - .5) * .4, -.5, p.z - Math.cos(p.h) * .9, .9, 1.1);
      if (!air && !p.grounded && p.vy > 0) audio.jump();
      if (air && p.grounded) { const k = Math.min(1, -vy / 7); if (!suit.on && !heroes.on) fx.dip = 0.12 * k; audio.land(k); buzz(8); if (!heroes.on) heights.landed(); }
      if (!places.inside && !suit.flying && !heroes.flying) { feetOn.low = player.low || 0; feetOn.mode = moves.mode; feetOn.boot = suit.on; ruin.touch.foot(p, feetOn); fx.lastStep = p.step; } else if (p.step !== undefined && p.step !== fx.lastStep) { fx.lastStep = p.step; if (p.grounded && p.speed > 0.4) audio.footstep(ground.surfaceAt(p.x, p.z), p.speed > 3); }
    }
  } else if (!game.started && !game.paused) {
    game.yaw += dt * 0.05;     // slow orbit behind the start screen
  }
  craft.hideOwn = false; if (live) craft.update(dt, input, camera.position);
  if (live) { if (heroes.on && (game.mode !== 'foot' || places.inside)) heroes.drop(); heroes.update(dt, camera); }
  if (live) suit.update(dt, camera, input); if (suit.on) { const m = suit.flying ? 'fly' : 'on'; if (document.body.dataset.suit !== m) document.body.dataset.suit = m; if (game.mode !== 'foot' || places.inside) { suit.wear(false); document.body.removeAttribute('data-suit'); } }
  if (game.mode === 'craft' && !craft.active.S.remote) { const s = craft.active.state, p = player.state; p.x = s.x; p.y = s.y; p.z = s.z; p.h = s.h; }
  if (live) rider.craft(game.mode === 'craft' && !craft.active.S.remote ? craft.active : null, dt, game.view === 'third');
  const inCar = game.mode === 'car', flying = game.mode === 'craft' ? craft.active : null, sx = flying ? flying.state : inCar ? car.state : player.state;
  snd.type = flying ? flying.type : car.type; snd.kind = flying ? (flying.S.jet ? 'jet' : flying.S.kind) : ''; snd.rpm = flying ? (flying.S.kind === 'boat' ? 1100 + Math.abs(input.throttle) * 2600 + Math.abs(sx.speed) * 90 : 1200 + flying.spool * 4200) : 0; snd.mode = flying ? 'car' : car.type === 'bicycle' ? 'foot' : game.mode; snd.firstPerson = game.view === 'first'; snd.speed = Math.abs(sx.speed); snd.throttle = inCar ? input.throttle : flying ? (flying.S.kind === 'boat' ? input.throttle : flying.spool) : 0;
  if (suit.flying) { snd.mode = 'car'; snd.type = 'jet'; snd.rpm = 1400 + suit.thrust * 4000; snd.throttle = suit.thrust; snd.speed = suit.speed; }
  snd.slide = inCar ? Math.min(1, car.state.slide || 0) : 0; snd.shoreDistance = Math.max(0, 215 - sx.z);
  { const f = flying ? flying.state : player.state, air = f.x > AIR.x0 && f.x < AIR.x1 && f.z > AIR.z0 && f.z < AIR.z1; snd.x = f.x; snd.y = f.y || 0; snd.z = f.z; snd.yaw = game.yaw; snd.hour = weather?.hour ?? 14; snd.inside = !!places.inside; snd.cars = life.cars; snd.craft = craft.list; snd.own = flying; snd.place = air ? 'airport' : city.isWater(f.x, f.z) && snd.shoreDistance > 80 && !metro.siteAt(f.x, f.z) ? 'sea' : ''; }
  audio.update(dt, snd);
  const riding = game.mode === 'car' && game.started; if (riding !== aboard) { aboard = riding; document.body.toggleAttribute('data-riding', riding); document.body.toggleAttribute('data-police', riding && car.type === 'police'); if (riding) radio.play(station); else radio.stop(); }
  if (aboard) radio.update(dt);
  if (live) {
    failT = missions.card?.kind === 'failed' ? failT + dt : 0; ctx.inside = !!places.inside;
    ctx.mode = game.mode; ctx.alt = flying ? sx.alt : suit.alt; ctx.x = sx.x; ctx.z = sx.z; ctx.yaw = inCar || flying ? sx.h + game.carLook : game.yaw; ctx.pitch = game.pitch; ctx.car = inCar ? car : null; ctx.speed = Math.abs(sx.speed);
    ctx.aiming = !inCar && aimState.held && armed(); aimState.k += ((ctx.aiming ? 1 : 0) - aimState.k) * (1 - Math.exp(-dt * 12)); if (ctx.aiming && !moves.inCover) { const d = game.yaw - player.state.h; player.state.h += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-28 * dt)); }      // the body comes round to the aim in a few frames
    moves.update(dt); tank.update(dt, inCar, facing(), game.pitch); life.mine = car.type; car.driven = inCar && game.view === 'third'; combat.update(dt, ctx); arsenal.update(dt); heights.update(dt); grab.update(dt); if (fired) { fired = false; wreckage.fired(); } if (ctx.aiming && !(moves.inCover && moves.cover.peek < .4)) player.aim(true, game.pitch);      // after combat, which lowers the weapon when nothing is locked
    if (!places.inside) police.update(dt, ctx); if (mobile) dressMore(dt);
    places.update(dt, ctx); crime.update(dt, ctx); missions.update(dt, ctx); ctx.dead = combat.state.dead; crew.update(dt, ctx, camera); army.update(dt, ctx); ctx.y = sx.y ?? player.state.y; war.update(dt, ctx); player.bare?.(suit.on || heroes.on); if (places.inside) chatter.hide(); else chatter.update(dt, { x: ctx.me?.x ?? player.state.x, z: ctx.me?.z ?? player.state.z, mode: game.mode }, police.level > 0 || performance.now() - (life.alarm || -1e9) < 6000); syncSheet(); topLevel = police.level ? Math.max(topLevel, police.level) : topLevel;
    menu.tick(dt); cityplay.update(sx.x, sx.z); lives.street(camera.position.x, camera.position.z, !places.inside && camera.position.y < 90); ambient.update(dt, sx.x, sx.y || 0, sx.z, inCar ? Math.sin(sx.h) * sx.speed : 0, inCar ? Math.cos(sx.h) * sx.speed : 0, !places.inside); if (!places.inside) { raceHeld = races.update(dt, sx.x, sx.z, sx.speed, inCar, car.state); pickups.update(dt, sx.x, sx.z, !inCar); if (race.update(dt, sx.x, sx.z, inCar)) raceHeld = true; }
    if (inCar) tasks.set('speed', Math.abs(sx.speed) * 3.6);
    if (autoAim && (autoAim += dt) > .5 && !places.robbery) { autoAim = 0; aimState.held = false; }      // lower the gun once the till is done
    if (combat.state.dead && !missions.active && !crew.saving(dt)) rest('Knocked out', 'clinic', .08);
    crossT -= dt; hurtK *= Math.exp(-dt * 3); $('hurt').style.opacity = hurtK.toFixed(2); $('cross').classList.toggle('on', (inCar ? combat.state.weapon === 'smg' : armed()) && (!mobile || ctx.aiming)); $('cross').classList.toggle('hit', crossT > 0);
  }
  threat.x = car.state.x; threat.z = car.state.z; threat.h = car.state.h; threat.v = inCar ? Math.abs(car.state.speed) : 0; threat.d = Math.sign(car.state.speed) || 1; threat.w = car.width; threat.len = car.length;
  const outside = !places.inside; city.group.visible = outside;
  if (outside && !sheetOpen()) { life.update(dt, sx.x, sx.z, camera.position, threat); props.update(dt, sx.x, sx.z); if (live) bystanders?.update(dt, ctx); }
  if (live && outside && jobs.update(dt, sx.x, sx.z, car.state.speed, inCar) === 'repaired') { mended(); tasks.add('respray'); }
  if (live && outside) { rigid?.update(dt, inCar && !car.held ? car.state : null); sparks?.update(dt); blast.update(dt, sx.x, sx.z, inCar, sx.y); if (carDead && !inCar && Math.hypot(car.state.x - sx.x, car.state.z - sx.z) > 160) { const q = city.spawn.car; mended(); car.setPose(q.x, q.z, q.h); } }
  car.ail = damage > 55 ? (damage - 55) / 45 : 0;
  metro.update(camera.position); { const c = camera.position; let far = (mobile ? 900 : 1300) + (mobile ? 900 : 1500) * THREE.MathUtils.clamp(Math.max((c.z - 215) / 120, (c.y - 25) / 60), 0, 1) + (mobile ? 700 : 1200) * THREE.MathUtils.clamp((c.y - 120) / 200, 0, 1) ; far *= weather?.state.reach ?? 1; scene.fog.far += (far - scene.fog.far) * Math.min(1, dt * 1.5 + (dt ? 0 : 1)); }      // over open water and from the air you see further
  camera.userData.lines = innerHeight * pixelRatio; city.update(dt, game.time, camera.position); street.update(dt, camera); if (game.mode !== 'craft') street.lend(sx.x, sx.z, game.mode === 'car' ? 12 + Math.abs(car.state.speed) * .6 : mobile ? 27 : 31);
  lens.value = photo.on || game.view === 'first' ? 0 : 3; if (photo.on) photo.update(raw); else if (film.on) filmCamera(raw); else updateCamera(dt); if (live) suit.shot(camera, dt); if (outside) { cullView(); nature?.update(dt, camera); farCar(); wildlife?.update(live ? dt : 0, camera, sx, game.mode); life.pack(camera); } else life.own = null;
  if (live && outside) {      // engines close to the ground blow dust, sand or spray away
    const c = game.mode === 'craft' ? craft.active : null; if (suit.flying) ruin.touch.suit(player.state, suit.thrust, suit.v); else if (heroes.flying && heroes.thrust > .1) ruin.touch.suit(player.state, heroes.thrust, heroes.v); else if (c) ruin.touch.craft(c);
    ruin.update(dt, camera);
  }
  countSpeed(dt); hudT += dt; if (hudT > 0.1) { hudT = 0; syncHud(false); fightHud(); }
  moveWorld();
  if (!params.has('noreflect') && Math.hypot(car.state.x - camera.position.x, car.state.z - camera.position.z) < 25 && (ownMs < 11 || ++skipped > 7)) skipped = 0, mirror();
  fxLook.state.inside = !outside; if (weather) {
    const c = camera.position, vx = (c.x - (wind.x ?? c.x) - race.takeHop()) / (dt || 1), vy = (c.y - wind.y) / (dt || 1), vz = (c.z - wind.z) / (dt || 1), jump = Math.hypot(vx, vy, vz) > (race.fast ? 1e5 : suit.flying ? 1e4 : 900); wind.x = c.x; wind.y = c.y; wind.z = c.z; const v = jump ? 0 : suit.flying ? suit.speed : inCar ? Math.abs(sx.speed) : flying ? flying.v.length() : 0;
    const F = fxLook.state; F.dof = aimState.k * .9; F.focusR = v < 9 || !outside ? 0 : game.view === 'first' ? 1.7 : inCar ? 3.4 : suit.flying ? 1.7 : Math.max(5, (flying?.S.nose || 3) + 3); if (game.view === 'first') F.focus.copy(c); else F.focus.set(sx.x, inCar ? world.heightAt(sx.x, sx.z) + .7 : sx.y + 1, sx.z);
    weather.update(dt, { x: sx.x, y: sx.y || 0, z: sx.z, vx: jump ? 0 : vx, vy: jump ? 0 : vy, vz: jump ? 0 : vz, speed: v, inside: !outside, covered: game.view === 'first' && (inCar || flying), car: inCar ? car.state : null, big: flying ? 2.2 : 1 }); if (inCar || suit.flying) fx.shake = Math.max(fx.shake, weather.state.rush * .16);
  } if (!outside) { hemi.intensity = 2.1; sun.intensity = 0; scene.environmentIntensity = .35 * (weather?.state.envK ?? 1.56); }      // rooms have their own even light, whatever the hour outside
  if (gi) gi.intensity = outside ? weather?.state.gi ?? 1 : 0; heights.after(camera.position); draw(dt); if (pace.steady) fence.mark(); if (photo.on) photo.after();
  ownWas = ownMs; const own = ownMs = performance.now() - began; slices.after(began, coming ? Math.min(20, (coming.fast ? 15 : 6) + (now - coming.at) / 400) : suit.flying ? 5 : 2);      // a city has a deadline: the longer it has been coming, the more of each frame it gets
  if (pace.tick(raw, own)) fxLook.state.rays = false;      // last resort
  if (!mobile) metro.close.ease = (pace.scale - .85) / .25;      // fewer built walls before the picture gets any softer than it has to
  if (!mobile && !saving && pace.beat > .03 && game.started) { saving = true; say('Low Power Mode is halving your frame rate. Plug in, or turn it off in Battery settings.', 'bad'); }
  if (meter) { frames++; span += raw; worst = Math.max(worst, raw); codeSum += ownMs; codeMost = Math.max(codeMost, ownMs); if (raw > .0215) { lateN++; if (ownWas > 14) lateOwn++; } if (span > 1) { meter.textContent = `${Math.round(frames / span)} fps · worst ${Math.round(worst * 1000)} ms · ${Math.round(renderer.info.render.triangles / 1000)}k tris · scale ${pixelRatio.toFixed(2)}\ncode ${(codeSum / frames).toFixed(1)} ms, most ${Math.round(codeMost)} · ${renderer.info.render.calls} draws · late ${Math.round(lateN / frames * 100)}%, by our code ${Math.round(lateOwn / frames * 100)}% · building ${slices.waiting} · ${metro.siteAt(camera.position.x, camera.position.z)?.id || ''}`; worst = frames = span = codeSum = codeMost = lateN = lateOwn = 0; } }
}
renderer.setAnimationLoop(frame);
if (!params.has('bake') && !params.has('nofx') && (!mobile || params.has('jolt'))) createFx(renderer).then((f) => { sparks = f; if (f) fxLook.state.after = (cam) => f.draw(cam); });
// phones put sound to sleep after a call, a lock or a switch of app, and only a touch may wake it
for (const n of ['pointerup', 'touchend', 'keydown']) addEventListener(n, () => { if (game.started && !audio.muted) audio.wake(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { releaseAll(); renderer.setAnimationLoop(null); audio.suspend(); }
  else { last = performance.now(); renderer.setAnimationLoop(frame); if (game.started) audio.resume(); }
});
canvas.addEventListener('webglcontextrestored', () => { if (mobile) return again(); $('lost').hidden = true; resize(); });
const again = () => { boot.keep(); location.reload(); };
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('lost').hidden = false; if (mobile && boot.now) { boot.note(boot.now + ' (graphics lost)', boot.at); boot.keep(); } });      // phones keep no second copy of the city, so there it takes a reload
if (mobile) $('lost').addEventListener('click', again);

if (game.started || params.has('auto')) { game.started = true; document.body.classList.add('playing'); }
if (game.mode === 'car') { player.setVisible(false); car.setLights(true); }
syncHud(true);
// Everything that can ever appear is drawn once, unseen, before you start: shaders and pipelines made on first sight froze the picture for up to two seconds
// a person far away wears simpler skin and cloth than one beside you: show both to the warm-up
function closeUp() { for (const lite of [true, false]) { for (const k of life.walkers) { k.w.object3D.traverse((o) => { o.visible = true; o.frustumCulled = false; }); k.w.update(.001, 0, lite); } fxLook.render(.016); } }      // everyone: bodies differ in their shaders too
async function warm(root = scene) {
  const now = renderer.getRenderTarget(); renderer.setRenderTarget(fxLook.target); try { await renderer.compileAsync(root, camera, root === scene ? null : scene); } catch { /* the drawing below still does it */ } renderer.setRenderTarget(now);
  const undo = [], S = fxLook.state, was = [S.focusR, S.rush, S.inside, fxLook.lampK]; root.traverse((o) => { if (o.isLight || o === scene) return; if (o.isLOD) o.autoUpdate = false; undo.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; if (o.isMesh || o.isPoints || o.isLine) { o.frustumCulled = false; if (o.isInstancedMesh && !o.count && o.instanceMatrix.count) o.count = 1; } });
  canvas.style.visibility = 'hidden'; S.focusR = 1; S.rush = .5; S.inside = false; try { for (let i = 0; i < 2; i++) { fxLook.lampK = 1; fxLook.render(.016); } if (root === scene) closeUp(); if (root === scene) for (let i = 0; i < 8; i++) car.reflect(renderer, scene, hideInCube, mobile ? 128 : 256, mobile ? 160 : 420); } catch (e) { console.warn('warm-up', e.stack); }
  for (const [o, v, f, n] of undo) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = n; if (o.isLOD) o.autoUpdate = true; } [S.focusR, S.rush, S.inside, fxLook.lampK] = was; canvas.style.visibility = ''; last = performance.now();
}
if (mobile) {
  const free = new Set(), tx = new Set(); city.group.traverse((o) => { if (!o.isMesh) return; if (!o.isInstancedMesh && o.name !== 'water' && !free.has(o.geometry)) { free.add(o.geometry); letGo(o.geometry); } });
  for (const t of Object.values(city.maps || {}).flat()) { if (t?.isDataArrayTexture && !tx.has(t)) { tx.add(t); letGoTexture(t); } }
}
// (a THREE.LOD would hide its close-up again by itself, so it is told to keep still)
// a phone cannot take the whole world in one picture: one object of each material at a time, a few per frame, with a breath in between
// things that would meet their shader only in play: trees take the see-through lens once another city is built, the doors are made when you first stand near one
function standIns() { for (const set of Object.values(city.kits || {})) for (const [, m] of set) clearLens(m); lives.street(car.state.x, car.state.z); }
// the clothes of a city's people carry one colour channel more than the gear of Port Calder: the same gear once more with that channel, to be taken away after the warm-up
function cityCloth() {
  let m = null; for (const k of life.walkers) { k.w.object3D.traverse((o) => { if (o.isSkinnedMesh && o.name === 'gear') m ||= o; }); if (m) break; } if (!m) return () => {};
  const g = new THREE.BufferGeometry(), c = m.geometry.attributes.color; for (const k in m.geometry.attributes) g.setAttribute(k, m.geometry.attributes[k]); g.setIndex(m.geometry.index); g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(c.count * 4).fill(65535), 4, true));
  const o = new THREE.SkinnedMesh(g, m.material); o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); m.parent.add(o); o.updateMatrixWorld(true); o.bind(m.skeleton, m.bindMatrix); o.castShadow = m.castShadow; o.receiveShadow = true; return () => { o.removeFromParent(); for (const k in g.attributes) if (k !== 'color') g.deleteAttribute(k); g.setIndex(null); g.dispose(); };
}
// people a fight brings are dressed here: the first patrol used to stop the picture for a third of a second while its vests were cut
const dressOne = (kind) => combat.spawnActor({ kind, outfit: kind === 'enemy' ? 'gang' : kind, x: 0, z: 9000, hp: 1, weapon: 'fists' });
// (ten of them took 200 MB of a phone's memory: there only one officer is made now, and the rest one by one as your wanted level rises)
async function dressExtras() { const L = []; for (const [kind, n] of [['police', mobile ? 3 : 6], ['army', 6], ['enemy', 3]]) for (let i = 0; i < n; i++) { const a = dressOne(kind); if (a) L.push(a); await new Promise((r) => setTimeout(r, 0)); } return () => L.forEach((a) => combat.release(a)); }
async function warmPhone() {
  const breath = () => new Promise((r) => setTimeout(r, 0)), seen = new Set(), one = [], all = [], S = fxLook.state, was = [S.focusR, S.rush, S.inside, fxLook.lampK], undo = [];
  scene.traverse((o) => { if (o.isLight || o === scene) return; if (o.isLOD) o.autoUpdate = false; undo.push([o, o.visible, o.frustumCulled, o.count]); if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { all.push(o); const k = shaderKind(o); if (!seen.has(k)) { seen.add(k); one.push(o); } o.frustumCulled = false; } o.visible = true; });
  // the parked speedboats and helicopters share paint but not shapes: every shape of theirs is sent to the graphics chip now, not when one first comes into view
  { const had = new Set(one.map((o) => o.geometry)); for (const c of craft.list) if (c.type === 'speedboat' || c.type === 'heli') c.object3D.traverse((o) => { if (o.isMesh && !had.has(o.geometry)) { had.add(o.geometry); one.push(o); } }); }
  for (const o of all) o.visible = false;
  canvas.style.visibility = 'hidden'; S.focusR = 1; S.rush = .5; S.inside = false; fxLook.lampK = 1;
  try { for (let i = 0; i < one.length; i += 20) { const L = one.slice(i, i + 20); for (const o of L) { for (let p = o.parent; p && p !== scene; p = p.parent) p.visible = true; o.visible = true; if (o.isInstancedMesh && o.count !== 1 && o.instanceMatrix.count) o.count = 1; } fxLook.render(.016); if (L.some((o) => BIG.test(o.name) || o.parent?.name === "samples")) car.mirror(renderer, scene, 128, 160); for (const o of L) o.visible = false; if (!i) { car.object3D.traverse((o) => { o.visible = true; }); for (let k = 0; k < 8; k++) mirror(); car.object3D.traverse((o) => { o.visible = false; }); } if (i % 40 === 0) $('startLabel').textContent = `Preparing ${Math.round(i / one.length * 100)}%`; await breath(); } } catch (e) { console.warn('warm-up', e.stack); }
  closeUp();
  for (const [o, v, f, n] of undo) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = n; if (o.isLOD) o.autoUpdate = true; } [S.focusR, S.rush, S.inside, fxLook.lampK] = was; canvas.style.visibility = ''; last = performance.now();
}
const wildlife = params.has('bake') || /animals/.test(params.get('off')) ? null : createWildlife({ scene, city, metro, life, blast, audio, debris: () => debris, night: () => weather?.state.night || 0 }, { mobile }); await wildlife?.load();
if (!params.has('bake') && !params.has('cold') && !lite) { $('startLabel').textContent = 'Preparing'; await Promise.race([grab.ready, new Promise((ok) => setTimeout(ok, 8000))]); suit.forge(); await new Promise((ok) => setTimeout(ok, 0)); const release = await dressExtras(); standIns(); const cloth = cityCloth(), away = metro.samples(); fxLook.state.warm = true;      // the sun's rays too, wherever you look
   await (mobile ? warmPhone() : warm()); release(); cloth(); away(); if (mobile) for (const o of scene.children) if (o.name === 'seed') o.visible = false; fxLook.state.warm = false; }
if (lite) { fxLook.state.ao = fxLook.state.rays = fxLook.state.blur = false; }
if (mobile) setTimeout(boot.calm, 40000);
if (boot.last) { $('lastTime').hidden = false; $('lastTime').textContent = 'Last time it stopped while: ' + boot.last; }
if (mobile) setInterval(() => { if (!game.started || document.hidden) return; const p = suit.on || heroes.on || game.mode === 'foot' ? player.state : game.mode === 'craft' ? craft.active?.state || player.state : car.state, v = suit.flying ? suit.vel : heroes.flying ? heroes.v : null, id = hud.place.textContent, C = metro.siteAt(p.x, p.z); boot.note(`${v ? 'flying' : game.mode} ${Math.round((v ? Math.hypot(v.x, v.y || 0, v.z) : Math.abs(p.speed || 0)) * 3.6)} km/h${coming ? ', building ' + SITES[coming.id].name : ''}, height ${Math.round(p.y || 0)}, ${id || Math.round(p.x) + ' ' + Math.round(p.z)}, minute ${Math.round(game.time / 60)}`, C && SITES[C.kin || C.id] ? { id: C.kin || C.id, x: Math.round(p.x), z: Math.round(p.z) } : null); }, 1000);
if (mobile) for (const s of [0, 15, 45, 120]) setTimeout(() => settle(renderer, scene), s * 1000);
// a phone does its heavy work before you start, not while you play: the city round you is put up, and a new version is saved on the device (that is done by the loader in tools/pack.mjs, before the game itself)
slices.start();
// the game begins in New York (?home: in Port Calder, where the tests begin too)
if (!params.has('auto') && !params.has('cold') && !params.has('bake') && !params.has('home') && !game.started) {
  const back = boot.back && SITES[boot.back.id] ? boot.back : null, id = back?.id || 'nyc';      // closed by the phone in the middle of it: back to that street
  $('startLabel').textContent = 'Building ' + SITES[id].name; try { const C = await Promise.race([metro.load(id), new Promise((ok) => setTimeout(ok, 40000))]); if (C) { const s = (back && metro.streetNear(back.x, back.z, 400, 6)) || metro.streetNear(SITES[id].x, SITES[id].z, 900, 10); await Promise.race([metro.settle(s.x, s.z), new Promise((ok) => setTimeout(ok, 15000))]); arrive(id, back); } } catch (e) { console.warn('start in ' + id, e.stack); }
}
if (mobile && !params.has('auto') && !params.has('cold')) {
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), label = (t) => { $('startLabel').textContent = t; }; label('Building the city');
  for (let i = 0, still = 0; i < 90 && still < 6; i++) { await wait(200); still = slices.waiting || coming ? 0 : still + 1; }
}
$('start').disabled = false; $('startLabel').textContent = 'Enter the city';

// tools/bake-gi.js calls this: hide everything that moves, light the still city, hand back the file
if (params.has('bake')) window.__bake = async () => {
  renderer.setAnimationLoop(null); for (const o of scene.children) if (o !== city.group && o !== sky && !o.isLight) o.visible = false;
  city.group.traverse((o) => { o.visible = true; o.frustumCulled = o.isInstancedMesh ? o.frustumCulled : true; }); sky.material.uniforms.disc.value = 0; scene.environmentIntensity *= .55; hemi.intensity = 0; scene.fog.near = 4000; scene.fog.far = 9000;
  const r = await bakeGI({ renderer, scene, sky, sun, inside: (x, y, z) => city.occ.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && y < b[4]), onProgress: (k) => { window.__bakeAt = k; } });
  let t = ''; const u = new Uint8Array(r.file); for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return { data: btoa(t), buried: r.buried, peak: r.peak };
};
// test hooks (used for screenshots)
// cities: the one you are at, then whatever lies on the next fourteen seconds of your path (a city takes seconds to build), so it stands there when you arrive. A phone never keeps more than two
const cityGap = (C, x, z) => Math.hypot(Math.max(C.x0 - x, 0, x - C.x1), Math.max(C.z0 - z, 0, z - C.z1));
let fastAt = -1e9;      // when you were last this fast: a crash into the ground and the building of a city are never in the same moment
function keepCities() {
  const p = game.mode === 'car' ? car.state : game.mode === 'craft' ? craft.active?.state || player.state : player.state, v = suit.flying ? suit.vel : heroes?.flying ? heroes.v : game.mode === 'craft' ? craft.active?.v : null, sp = v ? Math.hypot(v.x, v.z) || 0 : 0, all = metro.cities, held = () => Object.keys(all), most = mobile ? (sp > 300 ? 1 : 2) : 99;
  if (coming && (all[coming.id] || performance.now() - coming.at > 3e4)) coming = null;
  const onWay = (C) => { let d = 1e9; for (let s = 0; s <= (sp > 60 ? 14 : 0); s++) d = Math.min(d, cityGap(C, p.x + v?.x * s || p.x, p.z + v?.z * s || p.z)); return d; }, left = (C) => sp > 300 && [C.x0, C.x1].every((x) => [C.z0, C.z1].every((z) => (x - p.x) * v.x + (z - p.z) * v.z < -40 * sp)), trim = (n) =>      // left: all of it is behind you, and at this speed it is out of reach in a blink
     { const far = (id) => (left(all[id]) ? 1e8 : onWay(all[id])), L = held().sort((a, b) => far(b) - far(a)); while (L.length > n && far(L[0]) > 300 && metro.drop(L[0])) L.shift(); return L.length <= n; };
  metro.hold = () => held().length >= most && !trim(most - 1) && (sp > 300 ? 'wait' : 'drop');      // you stopped: what was being prepared is not needed
  trim(mobile && held().some((id) => !cityGap(all[id], p.x, p.z)) ? 1 : most); if (sp > 300) fastAt = performance.now(); if (sp < 60) { if (mobile && performance.now() - fastAt < 2500) return; if (!coming && (held().length < most || !metro.wants(p.x, p.z, mobile ? 250 : 900) || trim(most - 1))) metro.near(p.x, p.z, mobile ? 1500 : best ? 5200 : 2600, mobile ? 250 : 900); return; }
  if (coming && sp <= 300) return; const due = new Map(); for (let s = 0; s <= 14; s += Math.max(.25, 500 / sp)) for (const [id, gap] of metro.missing(p.x + v.x * s, p.z + v.z * s, sp > 300 ? 300 : 900)) { let d = due.get(id); if (!d) due.set(id, d = { id, s, over: 99 }); if (!gap && d.over > 90) d.over = s; }      // at speed only what you really fly over
  // in the order you reach them, unless one you only pass beside would make the one you fly over late
  let [next, ...others] = due.values(); if (!next) return; const main = others.sort((a, b) => a.over - b.over)[0]; if (next.over > 90 && main?.over < 90 && metro.takes(next.id) + metro.takes(main.id) > main.over * 1000 - 500) next = main;
  if (coming) { metro.ahead(next.id); return; }
  if (held().length >= most && !trim(most - 1) && (next.s > 6 || sp <= 300)) return;      // due within six seconds: it is prepared beside the two that stand, and takes its place when one of them is behind you (metro.hold)
  metro.load(next.id); coming = { id: next.id, at: performance.now(), fast: sp > 300 };
}
setInterval(keepCities, 300); setInterval(() => { const p = game.mode === 'car' ? car.state : game.mode === 'craft' ? craft.active?.state || player.state : player.state; race.near(p.x, p.z, Math.hypot(p.x - (passed.x ?? p.x), p.z - (passed.z ?? p.z))); passed.x = p.x; passed.z = p.z; }, 1000); const passed = {}; if (!mobile) setTimeout(() => { if (!params.has('bake')) metro.loadAll(); }, 1500);
window.__game = { wildlife, tidy, pace, slices, viewList, horizon, fewer, drawOnce: (dt = 0) => draw(dt), mirror, race, bystanders, pad, photo, saveFile, lives, places, ambient, raceFleet, heroes, war, tank, ruin, debris, street, wreckage, mended, rider, cullView, set fine(v) { fine = v; }, drift, crime, hold: grab, heights, arsenal, aimState, moves, crew, army, cityplay, races, pickups, jobs, craft, weather, metro, visit, suit, suitUp, input, keys, audio, radio, craft, board, alight, travel, bring, input, keys, nature, chatter, get sparks() { return sparks; }, get rigid() { return rigid; }, menu, tasks, races, pickups, openWheel, blast, hurt, settle: () => { fx.blend = 1; camInit = false; for (let i = 0; i < 90; i++) updateCamera(1 / 30); cullView(); nature?.update(0, camera); life.pack(camera); moveWorld(); syncHud(true); }, resume: () => { last = performance.now(); renderer.setAnimationLoop(frame); }, game, car, player, world, life, props, jobs, city, combat, police, places, missions, fxLook, act, togglePhone, rest, get damage() { return damage; }, renderer, camera, toggleCar, toggleView, input, keys, sun, scene };
