// BORDERLESS - Port Calder world. Procedural, with optional CC0 photo materials from assets/tex/. See CONTRACT.md / DESIGN.md.
import { hasPics, pic, stack } from './pics.js';
import * as THREE from 'three';
import { createWater } from './water.js';
import { SHOPS } from './story.js';
import { makeRock, rockMaterial } from './rocks.js';
import { ruinPatch, ruinDepth, ruinTwin } from './ruinshader.js';
import { smallNormals, smallColors } from './optimize.js';

/* ------------------------------------------------------------------ utils */
const PI = Math.PI, TAU = PI * 2;
function rngFrom(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.r = (lo, hi) => lo + (hi - lo) * f();
  f.i = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); // a > b allowed
  return t * t * (3 - 2 * t); };
const col = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/* ---------------------------------------------------------------- tunables */
const SUN = [-0.62, 0.26, 0.72];                  // the same direction main.js gives the sun; it never moves
const BAKE = { ao: 0.66, floor: 0.32, bounce: [0.34, 0.19, 0.07], split: 9, diff: 0.11, under: 7 };       // split: only triangles longer than this m, starting below `under` m
// Gerstner waves: direction x,z (towards the shore is -z), length m, height m (amplitude), steepness
const WAVES = [[0.25, -1, 31, 0.13, 0.6], [-0.45, -1, 17, 0.085, 0.6], [0.8, -0.55, 9.5, 0.045, 0.5], [-0.9, -0.3, 6.2, 0.022, 0.4]]
  .map(([x, z, L, A, Q]) => { const l = Math.hypot(x, z), k = Math.PI * 2 / L; return { x: x / l, z: z / l, k, w: Math.sqrt(9.8 * k), A, Q: Q / (k * A * 4) }; });
const SEA_Y = -0.6;
// shopfronts that have a way in: [bay x, bay z] on the wall, out = the way the wall faces
const DOORS = [
  { id: 'safe-netloft', kind: 'safehouse', name: 'THE NET LOFT', site: 'house', bg: '#1f4f5c', fg: '#f4e4bf' },
  { id: 'store-pennytide', kind: 'store', name: 'PENNY TIDE MART', at: [-131.3, 79.4], out: [0, -1], leaf: '#b98a3e', bg: '#e8c467', fg: '#33261a' },
  { id: 'weapons-ballast', kind: 'weapons', name: 'BALLAST ARMS', at: [27.9, -62.3], out: [-1, 0], leaf: '#33383b', bg: '#20262b', fg: '#e8dcc0' },
  { id: 'store-kelpkettle', kind: 'store', name: 'KELP & KETTLE', at: [-175.4, -280.2], out: [1, 0], leaf: '#5b6f54', bg: '#e9dfca', fg: '#1f5f68' },
  { id: 'station', kind: 'station', name: 'CALDER POLICE', site: 'station', bg: '#1b2a44', fg: '#e8edf2' },
];

/* ---------------------------------------------------------------- layout */
const XS = [-420, -334, -246, -164, -78, 14, 98, 188, 270, 346, 420];
const ZS = [-420, -338, -258, -170, -92, -8, 68, 150];
const NX = XS.length - 1, NZ = ZS.length - 1;
const AVE_X = 5, AVE_Z = 7;                       // wider avenues
const hwX = (i) => (i === AVE_X ? 9 : 7);
const hwZ = (j) => (j === AVE_Z ? 9 : 7);
const KERB = 0.05, WALK = 4.4;
const PROM0 = 159, PROM1 = 166;
const PIER = { x0: -98, x1: -86, z0: 163, z1: 304 };
const QUAY = { x0: 262, x1: 440, z0: 159, z1: 238 };
// the airfield: a reclaimed island south of the bay, a causeway from the quay, and a helicopter pad on the beach. craft.js draws it.
export const AIR = { x0: -250, z0: 430, x1: 470, z1: 580, y: 1.4, cx0: 266, cx1: 280, cz: 430, pad: { x0: -74, z0: 176, x1: -58, z1: 192, y: 0.25 }, ramp: (z) => { const t = Math.min(1, Math.max(0, (z - 238) / 26)); return 1.4 * t * t * (3 - 2 * t); } };
export const AIR_BLOCKS = [[50, 554, 140, 574, 9, 'terminal'], [156, 558, 166, 568, 26, 'tower'], [-52, 550, -28, 576, 11, 'hangar'], [-12, 550, 12, 576, 11, 'hangar'], [-166, 550, -138, 576, 12, 'army'], [-202, 550, -174, 576, 12, 'army']];
const EDGE = 447;                                 // perimeter wall
// merged blocks: [i0, j0, i1, j1, kind]
const MERGES = [
  [5, 5, 6, 5, 'green'],      // Customs Green
  [0, 1, 0, 2, 'orchard'],    // hillside park
  [8, 4, 9, 5, 'yard'],       // big shed yard
  [2, 0, 3, 0, 'res'],
  [7, 1, 7, 2, 'res'],
];
const SINGLE = { '1,4': 'plaza', '5,2': 'court' };

const PAL = {
  sand: '#d9cbb4', ink: '#1d2126', coral: '#ff5a3c', concrete: '#cfc4b2', kerb: '#e4dac8',
  foliage: '#3f6b3a', clay: '#a8694c', teal: '#2f7f86', white: '#efe6d6',
  pastels: ['#efe8dc', '#e6bdae', '#b7d0c2', '#b3c9cf', '#ebdcae', '#d99f8b', '#e9e4da', '#efdcc0', '#9dbdb8', '#e3cdbd'],
  hotels: ['#f0ebe0', '#ecd0c3', '#cadfd6', '#f0e2c0', '#e6e8e4', '#e9c0ae'],
  stones: ['#d8cfbf', '#c8bba6', '#b9b2a6', '#e2dbcf', '#aaa49a', '#cbb79f'],
  glassy: ['#ffffff', '#e4f0f2', '#d3e2e4', '#fff1de', '#c4d6dc'],
};

function districtOf(i, j) {
  if (j === 6) return i <= 6 ? 'Palmetto Mile' : 'Ropeyard';
  if (i >= 7 && j >= 4) return 'Ropeyard';
  if (i >= 3 && i <= 6 && j >= 1) return j === 5 ? 'Customs Green' : 'Meridian';
  if (i <= 2 && j >= 3) return 'Saltgate';
  return 'Upper Calder';
}

/* ---------------------------------------------------------------- terrain */
const shore = (x) => 3.2 * Math.sin(x * 0.021) + 1.8 * Math.sin(x * 0.053 + 1.3);
function seabed(x, z) {
  if (z <= PROM1) return 0;
  const w = shore(x) * smooth(PROM1, 200, z);
  const t = z - w;
  if (t <= PROM1) return 0;
  if (t < 215) return -0.6 * Math.pow((t - PROM1) / (215 - PROM1), 1.7);
  return Math.max(-9, -0.6 - (t - 215) * 0.036 - Math.pow(Math.max(0, t - 240) * 0.012, 2));
}
const inRect = (R, x, z) => x >= R.x0 && x <= R.x1 && z >= R.z0 && z <= R.z1;
const airY = (x, z) => (z > 170 && z < 193 && inRect(AIR.pad, x, z) ? AIR.pad.y : z < 238 ? null : inRect(AIR, x, z) ? AIR.y : x > AIR.cx0 && x < AIR.cx1 && z <= AIR.cz ? AIR.ramp(z) : null);
function heightAt(x, z) {
  if (z <= PROM1 || inRect(PIER, x, z) || inRect(QUAY, x, z)) return 0;
  return seabed(x, z);
}


/* --------------------------------------------------------------- textures */
function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  return t;
}
function speckle(g, w, h, n, rng, a = 0.06, s = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rng() < 0.5 ? `rgba(0,0,0,${a * rng()})` : `rgba(255,248,235,${a * rng()})`;
    const k = s * (0.4 + rng());
    g.fillRect(rng() * w, rng() * h, k, k);
  }
}
function normalFrom(hc, strength, out = hc.width) {
  let c = hc;
  if (out !== hc.width) { c = canvas(out, out * hc.height / hc.width); c.getContext('2d').drawImage(hc, 0, 0, c.width, c.height); }
  const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true });
  const src = g.getImageData(0, 0, w, h).data, o = canvas(w, h), og = o.getContext('2d'), im = og.createImageData(w, h), d = im.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = 1 / Math.hypot(dx, dy, 1), k = (y * w + x) * 4;
    d[k] = (dx * l * 0.5 + 0.5) * 255; d[k + 1] = (dy * l * 0.5 + 0.5) * 255; d[k + 2] = (l * 0.5 + 0.5) * 255; d[k + 3] = 255;
  }
  og.putImageData(im, 0, 0);
  return tex(o, { srgb: false, aniso: 4 });
}
class Painter {                               // colour and height together, so both maps line up
  constructor(size, base) { this.s = size; this.c = canvas(size); this.h = canvas(size); this.gc = this.c.getContext('2d'); this.gh = this.h.getContext('2d'); this.rect(0, 0, size, size, base, 0.5); }
  rect(x, y, w, h, c, z) { this.gc.fillStyle = c; this.gc.fillRect(x, y, w, h); const v = z * 255 | 0; this.gh.fillStyle = `rgb(${v},${v},${v})`; this.gh.fillRect(x, y, w, h); }
}
/* ------------------------------------------------------------ surfaces */
/* photo-scanned CC0 surfaces (assets/tex/CREDITS.md), stacked in two texture arrays: one for everything built, one for everything underfoot.
   Each scan is used at its true size and divided by its own average, so the paint colour of a building stays exactly the colour it was given. */
const WALLSET = [['w_paint', 2, 0.85], ['w_stucco', 2, 0.9], ['w_aged', 2.4, 0.6], ['w_peel', 1.7, 0.5], ['w_board', 2.16, 0.9], ['w_ashlar', 2, 1], ['w_redbrick', 1, 1], ['w_palebrick', 2, 1], ['w_corrugated', 2.7, 1], ['w_claytile', 2.5, 1]];   // file, metres per tile, contrast
const GROUNDSET = [['asphalt', 3.2, 1], ['cracked', 3, 1], ['paving', 3, 1], ['sand', 3.4, 0.8], ['grass', 2.2, 0.9], ['planks', 2, 1], ['ripple', 9, 0]];
export async function loadWorldTextures(base = './assets/tex/') {
  const L = new THREE.ImageLoader(), get = (f) => L.loadAsync(base + f), out = {};
  if (hasPics()) try {
    [out.wall, out.ground, out.bark, out.green] = await Promise.all([stack('wall', WALLSET.length), stack('ground', GROUNDSET.length), Promise.all([pic('bark_d', { srgb: true }), pic('bark_n')]), get('leaf_green.webp')]); return out;
  } catch (e) { console.warn('compressed surfaces unavailable, using the pictures', e?.message || e); }
  try {
    const pair = (set) => Promise.all(set.map(async ([n]) => Promise.all([n === 'ripple' ? null : get(n + '_d.jpg'), get(n + '_n.jpg')])));
    [out.wall, out.ground, out.bark, out.green] = await Promise.all([pair(WALLSET), pair(GROUNDSET), Promise.all([get('bark_d.jpg'), get('bark_n.jpg')]), get('leaf_green.webp')]);
    return out;
  } catch (e) { console.warn('world textures unavailable, using plain surfaces', e?.message || e); return null; }
}
/** stack scans into texture arrays: [colour, normal, averages, metres, contrast] */
function layers(set, imgs, size) {
  const info = set.map(([, m, k]) => new THREE.Vector2(1 / m, k)); if (imgs?.d) return { ...imgs, info };      // already stacked, see pics.js
  const n = set.length, c = canvas(size), g = c.getContext('2d', { willReadFrequently: true }), mean = [];
  const fill = (k, srgb) => {
    const data = new Uint8Array(size * size * 4 * n);
    for (let i = 0; i < n; i++) {
      const im = imgs?.[i]?.[k];
      if (im) { g.imageSmoothingQuality = 'high'; g.save(); g.translate(0, size); g.scale(1, -1); g.drawImage(im, 0, 0, size, size); g.restore(); } else { g.fillStyle = k ? 'rgb(128,128,255)' : '#808080'; g.fillRect(0, 0, size, size); }
      const d = g.getImageData(0, 0, size, size).data; data.set(d, i * size * size * 4);
      if (!k) { const m = [0, 0, 0]; let q = 0; for (let p = 0; p < d.length; p += 4 * 97) { q++; for (let j = 0; j < 3; j++) m[j] += Math.pow(d[p + j] / 255, 2.2); } mean.push(new THREE.Vector3(...m.map((v) => Math.max(0.004, v / q)))); }
    }
    const t = new THREE.DataArrayTexture(data, size, size, n); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = size > 512 ? 8 : 4; t.needsUpdate = true; return t;
  };
  return { d: fill(0, true), n: fill(1, false), mean, info };
}
// what each kind of wall surface is, for the shader below. From OLD up they have windows.
const STYLE = { plain: 0, solid: 1, roof: 2, tile: 3, shed: 4, old: 5, punch: 6, brick: 7, band: 8, hotel: 9, glass: 10, metal: 11, shop: 12 };
const GROUND = { asph: 0, road: 1, ave: 1, gutter: 2, kerb: 3, pave: 4, prom: 5, grass: 6, sand: 7, soil: 8, wood: 9 };
const LEAFBOX = [[53, 17, 93, 216], [209, 20, 93, 217], [381, 28, 83, 203], [366, 268, 96, 219], [35, 274, 94, 220], [211, 276, 90, 217]];   // where each scanned leaf lies in leaf_green.webp
const TRIM = ['#ece5d8', '#d9cfbd', '#8f9894', '#4a4f50', '#6d5a48', '#b9b4aa'], SHUT = ['#4f6b5c', '#5f7f8a', '#6b5444', '#e2dccf', '#3f5b57', '#8c9a86'];
const vec3s = (L) => L.map((h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }).join(',');

const SHARED = `
varying vec3 vWp; varying vec3 vWn; varying vec2 vG; varying vec4 vF; varying vec4 vR; flat varying vec4 vS;
uniform sampler2D uGrime; uniform highp sampler2DArray uD, uN; uniform vec3 uMean[LAYERS]; uniform vec2 uInfo[LAYERS];
float sunK=1., aoK=1., glassK=0.;
const vec3 SUN=normalize(vec3(${SUN.join(',')}));
vec4 rh(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); vec4 r=fract(vec4(q.xxyz+q.yzzx)*q.zyxy); return fract(r+vec4(q,q.x)*7.13); }
float bx(float p,float a,float b,float w){ return clamp((min(p+w*.5,b)-max(p-w*.5,a))/w,0.,1.); }      // exact share of a pixel w wide that lies in a..b
vec3 scan(int l, vec2 u, out vec2 nn, float vary, float chroma){
  vec2 a=u*uInfo[l].x; vec3 d=texture(uD,vec3(a,float(l))).rgb; nn=texture(uN,vec3(a,float(l))).xy*2.-1.;
  if(vary>0.){ vec2 b=mat2(.8,.6,-.6,.8)*a*.71+vec2(.37,.61); d=mix(d,texture(uD,vec3(b,float(l))).rgb,vary); nn=mix(nn,(texture(uN,vec3(b,float(l))).xy*2.-1.)*mat2(.8,.6,-.6,.8),vary); }
  d/=uMean[l]; d=mix(vec3(dot(d,vec3(.2126,.7152,.0722))),d,chroma); return clamp(mix(vec3(1.),d,uInfo[l].y),0.,2.6); }
`;

/* Every wall in the city. Windows are worked out per pixel as real openings: the view ray goes into the recess, meets the
   reveal, the frame or the glass, and the low sun is traced back out of the hole, so depth, shadow and parallax are right from any side. */
const WALL_PARS = `
uniform vec2 uFar;
const vec3 TRIMS[6]=vec3[6](${vec3s(TRIM)}); const vec3 SHUTS[6]=vec3[6](${vec3s(SHUT)});
float boxSh(vec2 p, vec4 r, vec2 v, float aa){                    // does the sun ray from p on the wall cross a slab r that stands out by |v|?
  vec2 s=vec2(abs(v.x)<1e-4?1e-4:v.x,abs(v.y)<1e-4?1e-4:v.y), a=(r.xz-p)/s, b=(r.yw-p)/s, n=min(a,b), m=max(a,b);
  float t0=max(max(n.x,n.y),0.), t1=min(min(m.x,m.y),1.); return clamp((t1-t0)*length(s)/max(aa,.012),0.,1.); }
/* what the glass mirrors: the buildings across the street up to their rooflines, the road, then the photographed sky */
vec3 mirrored(vec3 V, vec3 nW, vec3 N, vec3 T, float seed, float tall){
  vec3 R=reflect(V,nW); float rn=max(dot(R,N),.02), s=24./rn; vec3 h=vWp+R*s; float al=dot(h,T);
  float cell=al/15.; vec4 q=rh(vec2(floor(cell),seed+floor(dot(vWp,N)/40.))); float top=mix(9.,20.,q.x)+tall*q.y*30.;
  vec3 sky=getIBLRadiance(normalize(-(viewMatrix*vec4(V,0.)).xyz), normalize((viewMatrix*vec4(nW,0.)).xyz), .06);
  float lit=step(.12,dot(-N,SUN)); vec3 wall=mix(vec3(.62,.58,.52),q.z<.5?vec3(.66,.52,.42):vec3(.5,.56,.55),.6)*mix(vec3(.30,.33,.38),mix(vec3(1.55,1.12,.74),vec3(1.5,1.4,1.24),smoothstep(.3,.7,SUN.y)),lit*smoothstep(3.,9.,h.y));      // the light over there is the hour's light
  vec2 g=vec2(fract(al/3.3),fract(h.y/3.5)); float fw=clamp(s*.0016,.02,.6);
  wall*=1.-.62*bx(g.x,.3,.7,fw)*bx(g.y,.25,.78,fw); wall=mix(wall,vec3(.13,.12,.11),smoothstep(4.6,3.6,h.y)*.6);
  vec3 low=vec3(.12,.12,.13)*mix(1.,2.4,lit);
  vec3 c=mix(low,wall,smoothstep(-.6,.2,h.y)); float edge=max(.25,s*.004);

#ifdef USE_FOG
  c*=clamp(dot(fogColor,vec3(.33)),.05,1.1);      // and by night the street in the glass is as dark as the street
#endif
  c=mix(c,sky,smoothstep(top-edge,top+edge,h.y)); return mix(c,sky,smoothstep(90.,320.,s)*.8); }
/* a plain room behind the pane: sober colours, dim by day, a few with a lamp on */
vec3 roomAt(vec2 p, vec3 dl, vec2 wh, vec4 a, vec4 b, float lit, float far, bool shop){
  float D=shop?6.5:4.6; vec3 pal=mix(vec3(.50,.47,.43), a.z<.3?vec3(.42,.46,.44):a.z<.6?vec3(.52,.43,.36):vec3(.42,.45,.50), .7);
  vec3 lamp=mix(vec3(1.,.70,.40),vec3(1.,.86,.66),b.z)*(shop?.46:.5)*(.55+.6*a.y); vec3 flatC=pal*(lit>.5?lamp*.55:vec3(.028,.031,.036));
  if(far>=1.) return flatC;
  vec3 r=vec3(abs(dl.x)<1e-4?1e-4:dl.x, abs(dl.y)<1e-4?1e-4:dl.y, dl.z), c; vec3 q0=vec3(p,0.);
  float tx=(step(0.,r.x)*wh.x-p.x)/r.x, ty=(step(0.,r.y)*wh.y-p.y)/r.y, tz=D/r.z, t=min(min(tx,ty),tz); vec3 q=q0+r*t;
  if(t==tz){ c=pal; if(!shop){ c=mix(c,vec3(.10,.075,.055),step(abs(q.x-wh.x*(.2+.6*b.z)),.45)*step(q.y,2.1)); c=mix(c,b.y<.5?vec3(.16,.19,.20):vec3(.42,.38,.31),step(abs(q.x-wh.x*(.3+.4*b.x)),.42)*step(abs(q.y-1.65),.3)); } }
  else if(t==tx) c=pal*.8; else if(r.y<0.) c=mix(vec3(.16,.115,.08),vec3(.26,.25,.23),step(.5,b.w)); else c=vec3(.62,.60,.56);
  if(shop && t!=ty && q.y<2.35){ float s=(t==tz?q.x:q.z), sh=q.y/.46, fr=fract(sh); vec4 g=rh(vec2(floor(s*9.),floor(sh)+a.x*50.)), g2=rh(vec2(floor(s*1.3),floor(sh)+a.y*70.));
    vec3 goods=mix(vec3(.30,.27,.23),g2.x<.35?vec3(.22,.13,.10):g2.x<.7?vec3(.15,.19,.20):vec3(.34,.29,.18),.6)*(.25+.6*g.y);
    float full=step(fr,.30+.55*g.x*g2.y+.1*g.w)*step(.08,fr)*step(.22,g.z)*step(.12,fract(s*9.)); c=mix(vec3(.09,.075,.06),goods,full*(1.-far)); c=mix(c,vec3(.20,.16,.12),step(fr,.08)); }
  float tm=D*(shop?.42:.55)/r.z; if(tm<t){ vec3 m=q0+r*tm; float cx=wh.x*(.25+.5*b.y), hw=wh.x*(shop?.28:.2), top=shop?1.02:.5+.5*b.w; if(m.y<top&&abs(m.x-cx)<hw){ c=mix(vec3(.13,.10,.08),vec3(.20,.21,.22),b.x)*(m.y>top-.06?1.5:1.); q=m; } }
  float day=(shop?.085:.11)*exp(-q.z*.5)+.014; vec2 lc=q.xz-vec2(wh.x*.5,D*.5);
  vec3 light=vec3(.86,.95,1.05)*day; if(lit>.5){ light+=lamp/(1.+.16*dot(lc,lc)+.10*(wh.y-q.y)*(wh.y-q.y)); if(t==ty&&r.y>0.) c+=smoothstep(.42,.3,length(lc))*2.2; }
  return mix(c*light,flatC,far); }
`;
const WALL_MAIN = `
/*ru-0*/{ int st=int(vS.x+.5), ly=int(vS.y+.5); vec3 N=normalize(vWn); bool lvl=abs(N.y)>.995, up=abs(N.y)>.6; float rA=vF.x, rB=vF.y;
  vec3 T=lvl?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),N)), B=lvl?vec3(0.,0.,-1.):cross(N,T); float hz=dot(vWp,T), y=vWp.y;
  vec3 wc=vColor.rgb; vec2 nn=vec2(0.); float ro=.72, aa; aoK=vColor.a;
  float g1=texture2D(uGrime,vec2(hz,lvl?dot(vWp,B):y)*.017+rA).r, g2=texture2D(uGrime,vec2(hz,lvl?dot(vWp,B):y)*.13+rB).r;
  /*ru-1*/bool masonry=ly>4;
  if(st!=1){ vec3 dt=scan(ly,vec2(hz,dot(vWp,B)),nn,masonry?0.:smoothstep(.42,.58,g1),ly==6||ly==7?.6:ly==9?.8:.25); wc*=dt; ro=ly==8?.52:ly==9?.78:.88; nn*=ly==8?.9:masonry?1.1:.7;
    wc*=mix(.92,1.06,g1)*mix(.96,1.03,g2); if(st==2) wc*=mix(.75,1.12,g2); }
  else wc*=mix(.94,1.03,g2);
  bool lap=vS.z>7.5; float tr0=lap?vS.z-8.:vS.z; if(lap&&!up&&st!=1){ float k=fract(y/.17), f=smoothstep(.09,.03,fwidth(y)); wc*=mix(1.,mix(.55,1.,smoothstep(.0,.16,k))*(.96+.08*k),f); nn.y=nn.y*.3-.10*f; ro=.6; }
  if(!up){ // the lowest half metre takes the splash and the street dust
    float bd=smoothstep(.95,.0,y+(g2-.5)*1.1)*step(-.1,y); wc=mix(wc,wc*vec3(.56,.50,.43),bd*.62);
    if(st==4||st==0){ float s1=texture2D(uGrime,vec2(hz*.9,y*.035+rA)).r; wc*=1.-.16*smoothstep(.55,.8,s1); if(st==4) wc=mix(wc,wc*vec3(.80,.50,.33),smoothstep(.62,.85,s1*.7+g2*.35)*.7); } }
  vec3 nW=normalize(N+T*nn.x+B*nn.y), em=vec3(0.); float metal=st==4?.12:0.;
  if(st>4){
    vec2 wh=vF.zw, m=vG*wh, fw=max(fwidth(m),vec2(1e-3)); aa=max(fw.x,fw.y); vec2 id=floor(vG), p=(vG-id)*wh; if(st==12) id.y=0.;
    vec4 a=rh(id+vec2(rA*91.,rB*57.)), b=rh(id.yx+vec2(rB*83.,rA*41.)+5.); vec4 R=vR; vec3 trim=TRIMS[int(tr0+.5)], shut=SHUTS[int(mod(rB*37.,6.))];
    vec3 V=vWp-cameraPosition; float dist=length(V); vec3 d=V/dist, dl=vec3(dot(d,T),dot(d,B),max(-dot(d,N),.03));
    float sn=dot(SUN,N); vec2 sv=sn>.02?vec2(dot(SUN,T),SUN.y)/sn:vec2(0.);
    float D=st==5?.24:st==6?.30:st==7?.22:st==8?.34:st==9?.16:st==10?.07:st==11?.14:.26, fb=.055, pw=(R.y-R.x)*.5, tr=0., R0=.055, blind=.42, litP=.07, wob=.008; float tall=step(abs(vWp.x-10.),180.)*step(vWp.z,-5.); bool shop=st==12, roll=false, door=false;
    if(st==5){ tr=.72; pw=(R.y-R.x)*.5; } else if(st==6){ pw=rA<.5?(R.y-R.x)*.5:(R.y-R.x)/3.; tr=rB<.5?.68:0.; } else if(st==7){ pw=(R.y-R.x)/3.; tr=.5; fb=.05; }
    else if(st==8){ pw=wh.x*.5; R0=.09; } else if(st==9){ pw=(R.y-R.x)/(rA<.5?2.:3.); blind=.62; litP=.09; } else if(st>9&&!shop){ pw=wh.x*.5; R0=st==10?.20:.14; wob=.011; fb=.035; blind=.3; }
    if(shop){ roll=b.w<.16; door=!roll&&b.w<.42; pw=door?(R.y-R.x)/3.:(R.y-R.x)*(a.x<.5?.5:.3334); tr=.80; fb=.07; blind=0.; litP=.62; if(roll) D=.14; }
    if(lap){ litP=9.; blind=.35; } vec3 wallC=wc; float c=bx(p.y,R.z,R.w,fw.y)*(st==8||st==10?1.:bx(p.x,R.x,R.y,fw.x));
    // things that stand proud of the wall: surround, sill, shutters, shop pilasters and fascia
    if(st==10){ trim=mix(TRIMS[2],TRIMS[5],step(.5,rA)); wallC=mix(wallC,vec3(.035,.045,.05)*(.8+.5*rB),1.); }
        if(st>4&&st<8){ float sw=st==7?0.:.13*step(.3,rA); vec4 O=vec4(R.x-sw,R.y+sw,R.z,R.w+sw+.03);
      if(sw>0.){ float s0=bx(p.x,O.x,O.y,fw.x)*bx(p.y,O.z,O.w,fw.y); wallC=mix(wallC,trim*mix(.94,1.,g2),s0); float e=bx(p.x,O.x-.03,O.y+.03,fw.x)*bx(p.y,O.z,O.w+.03,fw.y)-s0; wallC*=1.-.25*clamp(e,0.,1.); }
      else { float s0=bx(p.x,R.x-.1,R.y+.1,fw.x)*bx(p.y,R.w,R.w+.24,fw.y); wallC=mix(wallC,trim*.8*mix(.85,1.,g2),s0); }
      vec4 sl=vec4(R.x-.14,R.y+.14,R.z-.11,R.z); float s1=bx(p.x,sl.x,sl.y,fw.x)*bx(p.y,sl.z,sl.w,fw.y); wallC=mix(wallC,trim*.96,s1);
      float bel=sl.z-p.y, run=texture2D(uGrime,vec2(hz*1.7+rA,y*.03)).r; if(bel>0.){ float in_=bx(p.x,sl.x,sl.y,.06); float ends=smoothstep(.22,.0,min(p.x-sl.x,sl.y-p.x)); wallC*=1.-in_*exp(-bel*1.5)*(.10+.34*smoothstep(.42,.7,run)*(.35+ends)); aoK*=1.-.4*in_*exp(-bel*9.); }
      sunK*=1.-boxSh(p,sl,sv*.11,aa)*(1.-s1);
      if(st==5&&rB>.3){ float sw2=(R.y-R.x)*.5; bool shutd=a.x<.24; vec4 S1=shutd?vec4(R.x,R.x+sw2-.01,R.z+.02,R.w):vec4(R.x-sw2-.04,R.x-.04,R.z+.02,R.w), S2=shutd?vec4(R.x+sw2+.01,R.y,R.z+.02,R.w):vec4(R.y+.04,R.y+sw2+.04,R.z+.02,R.w);
        float k1=bx(p.x,S1.x,S1.y,fw.x)*bx(p.y,S1.z,S1.w,fw.y), k2=bx(p.x,S2.x,S2.y,fw.x)*bx(p.y,S2.z,S2.w,fw.y), k=max(k1,k2); vec4 S=k1>k2?S1:S2;
        if(k>0.){ float in2=bx(p.x,S.x+.06,S.y-.06,fw.x)*bx(p.y,S.z+.07,S.w-.07,fw.y)*(1.-bx(p.y,(S.z+S.w)*.5-.04,(S.z+S.w)*.5+.04,fw.y)); float lv=fract(p.y/.062), lf=smoothstep(.05,.02,fw.y);
          vec3 sc=shut*mix(.82,1.1,g1)*mix(.85,1.05,g2); sc*=mix(1.,mix(.72,mix(.35,1.05,smoothstep(.0,.55,lv)),lf),in2); wallC=mix(wallC,sc,k); nW=normalize(mix(nW,normalize(N+B*in2*lf*.45),k)); ro=mix(ro,.62,k); if(shutd) c*=1.-k; aoK*=1.-.25*in2*k; }
        else sunK*=1.-max(boxSh(p,S1,sv*.055,aa),boxSh(p,S2,sv*.055,aa));
      } }
    if(st==9){ aoK*=mix(.55,1.,smoothstep(wh.y,wh.y-1.5,p.y)); }
    if(shop){ vec3 fc=SHUTS[int(mod(rA*31.+floor(b.z*3.),6.))]; fc=mix(fc,vec3(.05,.055,.06),step(.55,a.w)); float fas=bx(p.x,R.x-.06,R.y+.06,fw.x)*bx(p.y,R.w,R.w+.78,fw.y); wallC=mix(wallC,fc*mix(.85,1.05,g2),fas); if(fas>.5){ nW=N; ro=.5; }
      float lip=bx(p.x,R.x-.06,R.y+.06,fw.x)*bx(p.y,R.w+.72,R.w+.82,fw.y); wallC=mix(wallC,trim,lip); sunK*=1.-boxSh(p,vec4(R.x-.06,R.y+.06,R.w+.72,R.w+.82),sv*.12,aa)*(1.-lip); trim=fc*.9; }
    vec3 diff=wallC; float rough=ro, gK=0.; vec3 nO=nW; float sunW=sunK, aoW=aoK;
    if(c>0.){
      vec2 q=p+dl.xy*(D/dl.z); if(st==8||st==10){ R.x=-60.; R.y=60.; }
      float tx=((dl.x>0.?R.y:R.x)-p.x)/(abs(dl.x)<1e-4?1e-4:dl.x), ty=((dl.y>0.?R.w:R.z)-p.y)/(abs(dl.y)<1e-4?1e-4:dl.y), th=max(min(tx,ty),0.), zh=min(th*dl.z,D); vec2 h=p+dl.xy*th;
      float out_=max(max(R.x-q.x,q.x-R.y),max(R.z-q.y,q.y-R.w)), rev=clamp(out_/aa+.5,0.,1.); vec2 qc=clamp(q,R.xz,R.yw);
      #define EXIT(P,Z) (sn>.02?bx((P).x+sv.x*(Z),R.x,R.y,.05)*bx((P).y+sv.y*(Z),R.z,R.w,.05):0.)
      float x0=(st==8||st==10||st==11)?0.:R.x, cell=(qc.x-x0)/pw, hh=(qc.y-R.z)/(R.w-R.z), mw=st==10?.05:st==9?.07:.045;
      float ox=abs(fract(cell+.5)-.5)*pw, fm=1.-bx(qc.y,R.z+fb,R.w-fb,fw.y)*((st==8||st==10)?1.:bx(qc.x,R.x+fb,R.y-fb,fw.x)); fm=max(fm,bx(ox,-mw*.5,mw*.5,fw.x)); if(tr>0.) fm=max(fm,bx(qc.y,mix(R.z,R.w,tr)-mw*.5,mix(R.z,R.w,tr)+mw*.5,fw.y));
      vec3 gd=vec3(0.), ge=vec3(0.); vec3 frC=trim*(st==10?.8:1.);
      if(shop){ float ris=door&&abs(cell-1.5)<.5?.12:.52; float s0=1.-bx(qc.y,R.z+ris,R.w+9.,fw.y); fm=max(fm,s0); }
      if(roll){ float k=fract(qc.y/.085); vec3 rc=mix(vec3(.50,.48,.44),vec3(.34,.38,.38),rA)*(.7+.35*g2)*mix(1.,mix(.55,1.05,smoothstep(0.,.35,k)),smoothstep(.07,.02,fw.y)); rc=mix(rc,vec3(.16,.15,.14),1.-smoothstep(.0,.1,qc.y-R.z)); diff=mix(diff,rc,c); rough=.5; nO=normalize(N+B*(k-.5)*.5*smoothstep(.07,.02,fw.y)); fm=0.; }
      else if(fm<1.){
        vec2 pid=vec2(floor(cell),tr>0.&&hh>tr?1.:0.)+id*vec2(7.,3.); vec4 w=rh(pid+rA*77.); float far=smoothstep(uFar.x,uFar.y,dist);
        float wv=texture2D(uGrime,vec2(hz,y)*.35+w.xy).r-.5; vec3 nG=normalize(N+T*((w.x-.5)*wob+wv*.0035)+B*((w.y-.5)*wob+wv*.0025)); float ndv=clamp(-dot(d,nG),0.,1.), fr=R0+(1.-R0)*pow(1.-ndv,5.);
        vec2 bay=vec2(floor(qc.x/wh.x),0.), qb=qc-bay*wh; vec4 ra=rh(id+bay+vec2(rB*51.,rA*33.)), rb=rh((id+bay).yx+vec2(rA*13.,rB*71.));
        float fl=rh(vec2(id.y,rA*19.)).x, lit=step(ra.x,litP*(fl<.2?2.6:.7)); if(shop) lit=step(ra.x,litP);
        vec3 room=roomAt(qb,dl,wh,ra,rb,lit,far,shop)*mix(.5,1.,vColor.a);
        float cl=0.; if(rb.w<blind){ if(st==9||(st==5&&rb.x<.6)){ float half_=.12+.38*ra.w, u=(qc.x-R.x)/(R.y-R.x); cl=max(step(u,half_),step(1.-half_*step(.4,rb.y),u)); } else cl=step(1.-(.12+.8*ra.w*ra.w),hh); }
        vec3 cloth=mix(vec3(.62,.58,.50),ra.y<.4?vec3(.70,.68,.63):vec3(.42,.45,.45),.75); if(st==9||st==5) cloth*=.80+.2*sin(qc.x*42.)*smoothstep(.03,.01,fw.x); else cloth*=mix(1.,.78+.3*fract(qc.y/.05),smoothstep(.04,.015,fw.y));
        vec3 tint=st==10?vec3(.50,.60,.60):vec3(.86,.93,.91); gd=cloth*cl*.62*(1.-fr)*tint; if(st==11||st==10) gd*=.55;
        ge=mirrored(d,nG,N,T,rA*9.,tall)*fr*mix(vec3(1.),vec3(.86,.97,1.),step(9.5,float(st)))+room*(1.-cl)*(1.-fr)*tint;
        float dirt=smoothstep(.5,.0,(qc.y-R.z)*2.2+g2)*.10; gd+=vec3(.5,.45,.38)*dirt*.5; }
      if(!roll){ diff=mix(gd,frC,fm); rough=mix(.07,.5,fm); gK=1.-fm; nO=N; }
      em=ge*(1.-fm)*(1.-rev);
      float zf=D; sunK=mix(EXIT(qc,zf),EXIT(h,zh),rev);
      vec3 rn=tx<ty?(dl.x>0.?-T:T):(dl.y>0.?-B:B); vec3 rc=(st==10||st==11||shop)?trim:mix(wc,TRIMS[int(tr0+.5)],st==7?0.:.75); if(ty<=tx&&dl.y<0.) rc=TRIMS[int(tr0+.5)]*.9;
      diff=mix(diff,rc,rev); rough=mix(rough,.85,rev); gK*=1.-rev; if(rev>.5) nO=rn; float dz=zh/D; aoK=aoW*mix(mix(.72,.8,fm),mix(.95,.52,dz)*(rn.y<-.5?.7:1.),rev);
      float inner=min(min(qc.x-R.x,R.y-qc.x),R.w-qc.y); aoK*=mix(mix(.62,1.,smoothstep(0.,.3,inner)),1.,rev);
      diff=mix(wallC,diff,c); rough=mix(ro,rough,c); nO=normalize(mix(nW,nO,c)); em*=c; gK*=c; sunK=mix(sunW,sunK,c); aoK=mix(aoW,aoK,c); /*ru-2*/}
    if(st==10){ // back-painted glass over the floor slab mirrors the street like the panes above it
      vec4 w=rh(id+floor(p.x/(wh.x*.5))*3.+rA*77.); vec3 nG=normalize(N+T*(w.x-.5)*.018+B*(w.y-.5)*.018); float fr=.14+.86*pow(1.-clamp(-dot(d,nG),0.,1.),5.), k=1.-c, ox=abs(fract(p.x/(wh.x*.5)+.5)-.5)*wh.x*.5, mm=max(bx(ox,-.025,.025,fw.x),1.-bx(p.y,.05,R.z-.04,fw.y)); mm*=k;
      em+=mirrored(d,nG,N,T,rA*9.,tall)*fr*(k-mm)*vec3(.86,.97,1.); diff=mix(diff,trim*.8,mm); gK=max(gK,k-mm); rough=mix(rough,.07,k-mm); }
    if(st==11){ float j=abs(fract(p.x/(wh.x/3.)+.5)-.5)*wh.x/3.; diff*=1.-.6*(1.-c)*bx(j,-.012,.012,fw.x); metal=.5*(1.-c); rough=mix(rough,.42,1.-c); }
    wc=diff; ro=rough; nW=nO; glassK=gK; }
  /*ru-3*/diffuseColor.rgb=wc; roughnessFactor=clamp(ro,.05,1.); metalnessFactor=metal; normal=normalize((viewMatrix*vec4(nW,0.)).xyz);
  totalEmissiveRadiance=em; bounceC=wc*(1.-glassK)*vS.w/255.*vec3(.34,.19,.08); }
`;
/* Everything underfoot: road with its paint, repairs, manholes and tyre lanes; gutters, kerb stones, paving, sand, grass, deck. */
const GROUND_MAIN = `
{ int st=int(vS.x+.5); vec3 N=normalize(vWn); vec2 P=vec2(vWp.x,-vWp.z), nn=vec2(0.), n2; vec3 wc=vColor.rgb; float ro=.9; aoK=vColor.a; vec3 V=vWp-cameraPosition; float dist=length(V);
  float g1=texture2D(uGrime,P*.0113).r, g2=texture2D(uGrime,P.yx*.047+.3).r, g3=texture2D(uGrime,P*.31).r; bool wallish=abs(N.y)<.6; vec3 T=vec3(1.,0.,0.), B=vec3(0.,0.,-1.);
  if(st<3){ // ---- asphalt
    vec3 alb=vec3(.108,.104,.099)*wc; bool rd=st==1; float s=vG.x, al=vG.y, L=vF.x, hw=vF.y; vec2 ru=rd?vec2(s,al+vF.z*7.):P;
    vec3 d=scan(0,ru,nn,smoothstep(.4,.6,g2),.3); vec3 dc=scan(1,ru.xy,n2,0.,.2);
    float ck=smoothstep(.53,.64,texture2D(uGrime,ru*.021+vF.z).r)*(st==2?0.:1.); d=mix(d,dc,ck*.8); nn=mix(nn,n2*.8,ck*.8);
    float tex=dot(d,vec3(.333)); wc=alb*d*mix(.80,1.22,g1)*mix(.90,1.1,g2); ro=.93; nn*=.9;
    if(rd){ float e=min(al,L-al), m=abs(s); vec2 fw=max(fwidth(vG),vec2(.002)); bool ave=hw>8.;
      // tyres polish two darker tracks in each lane, engines drip between them, most of all where cars wait
      float l1=ave?2.3:1.9, l2=6.1, w1=abs(abs(m-l1)-.78), w2=ave?abs(abs(m-l2)-.78):9.; float tk=exp(-pow(min(w1,w2)/.27,2.)); tk*=.6+.5*g2; wc*=1.-.17*tk; ro-=.13*tk;
      float oil=exp(-pow(min(abs(m-l1),ave?abs(m-l2):9.)/.24,2.))*smoothstep(.45,.75,texture2D(uGrime,vec2(s*.4,al*.05)).r)*(1.+1.2*smoothstep(26.,5.,e)); wc*=1.-.20*clamp(oil,0.,1.4); ro-=.10*oil;
      // utility trenches and patches, laid square to the road and sealed with bitumen
      for(int i=0;i<2;i++){ float cl=float(i)*9.+17.; vec2 id=vec2(floor(al/cl),float(i)*13.+floor(vF.z*97.)); vec4 r=rh(id); if(r.x<.36){ float cy=(id.x+.3+.4*r.y)*cl, cx=(r.z-.5)*(hw*1.5); vec2 half_=r.w<.35?vec2(hw,.32):vec2(.5+1.1*r.w,.7+2.1*r.y); vec2 q=abs(vec2(s-cx*(r.w<.35?0.:1.),al-cy))-half_+(g3-.5)*.05; float in_=max(q.x,q.y);
          float k=clamp(.5-in_/max(fw.y,.01),0.,1.); wc=mix(wc,wc*(r.y<.5?.70:1.22),k*.75); float sl=bx(in_,-.035,.03,max(fw.x,.02))*smoothstep(.25,.45,g3+.12); wc=mix(wc,vec3(.022,.021,.02),sl*.75); ro=mix(ro,.55,sl*.7); } }
      // paving-machine joints: thin tarred seams that come and go
      float seam=abs(m-(ave?4.0:3.45)+(texture2D(uGrime,vec2(al*.021,.3+vF.z)).r-.5)*.22); float sk=bx(seam,-.014,.014,max(fw.x,.014))*smoothstep(.42,.55,texture2D(uGrime,vec2(al*.033,.7)).r); wc=mix(wc,vec3(.022),sk*.75); ro=mix(ro,.5,sk*.6);
      // paint
      #define BOX(X0,X1,Y0,Y1) (bx(m,X0,X1,fw.x)*bx(e,Y0,Y1,fw.y))
      float white=0., amb=0., sd=al<L-al?s:-s; float c1=ave?.14:.10; amb=bx(m,c1,c1+.11,fw.x)*step(4.8,e);
      white=max(white,bx(sd,.25,hw-.75,fw.x)*bx(e,4.65,5.05,fw.y));
      float st1=fract(s/1.1+.5)*1.1; white=max(white,bx(st1,.28,.82,fw.x)*bx(e,.8,3.7,fw.y)*step(m,hw-.7));
      if(ave){ white=max(white,bx(m,8.2,8.32,fw.x)*step(8.,e)); white=max(white,bx(m,4.19,4.31,fw.x)*bx(fract(al/9.)*9.,2.,5.,fw.y)*step(8.,e)); }
      else if(e>9.){ float py=abs(fract(al/6.)*6.-3.); white=max(white,max(bx(m,4.15,6.35,fw.x)*bx(py,-.05,.05,fw.y),bx(m,4.1,4.2,fw.x)*bx(py,-.55,.55,fw.y))); }
      float wear=texture2D(uGrime,ru*.19+.4).r*.6+texture2D(uGrime,ru*.83).r*.4, chip=smoothstep(.30,.50,wear*.75+tex*.13-.16*tk+.03), fade=mix(.62,.9,g1);
      white*=chip*fade*(1.-ck*.25); amb*=chip*fade; wc=mix(wc,vec3(.56,.55,.51)*mix(.8,1.05,tex*.6+.2),white); wc=mix(wc,vec3(.52,.32,.08)*mix(.8,1.05,tex*.6+.2),amb); ro=mix(ro,.62,max(white,amb)); nn*=1.-.35*max(white,amb);
      // manholes and square valve covers
      { float cl=43.; vec2 id=vec2(floor(al/cl),floor(vF.z*61.)); vec4 r=rh(id+3.); vec2 q=vec2(s-(r.x<.5?-1.:1.)*(1.1+1.7*r.y),al-(id.x+.35+.3*r.z)*cl); float rr=length(q); if(rr<.6&&e>9.){ float aw=max(max(fw.x,fw.y),.004), k=clamp((.36-rr)/aw+.5,0.,1.), rim=bx(rr,.30,.325,aw), pt=smoothstep(.0,.012,abs(fract(q.x/.07)-.5)*.07-.012)*smoothstep(.0,.012,abs(fract(q.y/.07)-.5)*.07-.012);
          wc=mix(wc,mix(vec3(.05,.048,.045),vec3(.13,.12,.11),mix(.6,pt,smoothstep(.03,.008,aw)))*(1.-.6*rim),k); ro=mix(ro,.45,k); wc*=1.-.5*bx(rr,.36,.40,max(aw,.012)); } } }
    float eg=st==2?1.:0.; if(rd) eg=smoothstep(hw-1.5,hw-.4,abs(s)); // sand and dust drift to the edge
    float dst=eg*smoothstep(.35,.75,g2*.6+g3*.4); wc=mix(wc,vec3(.30,.25,.18)*mix(.7,1.1,g3),dst*(rd?.38:.0));
    if(st==2){ // concrete channel along the kerb, with grated drains
      vec2 fw=max(fwidth(vG),vec2(.003)); wc=vec3(.33,.31,.28)*mix(.75,1.1,g3)*mix(.8,1.1,g2)*mix(vec3(1.),d,.35); wc*=1.-.45*bx(fract(al/3.)*3.,0.,.014,max(fw.y,.014)); float k=smoothstep(.26,.0,s); wc=mix(wc,vec3(.085,.072,.055),k*(.45+.5*smoothstep(.35,.7,g3))); wc=mix(wc,vec3(.27,.21,.14),smoothstep(.55,.8,g2)*.5); aoK*=mix(.55,1.,smoothstep(0.,.3,s));
      vec2 q=vec2(s-.21,fract(al/27.)*27.-9.); float in_=bx(q.x,-.18,.18,fw.x)*bx(q.y,-.32,.32,fw.y); float sl=bx(abs(fract(q.y/.07)-.5)*.07,.017,.05,fw.y)*bx(q.x,-.14,.14,fw.x); wc=mix(wc,mix(vec3(.10,.095,.09),vec3(.006),sl),in_); ro=mix(ro,.5,in_); }
  } else if(st==3){ // ---- kerb stones, 0.9 m each: worn arris, tight joints, tyre scuffs
    vec2 fw=max(fwidth(vG),vec2(.003)); vec4 r=rh(vec2(floor(vG.y/.9),7.)); vec3 q=wallish?vec3(dot(vWp,normalize(cross(vec3(0.,1.,0.),N))),vWp.y,0.):vec3(P,0.); vec3 d=scan(0,q.xy*1.7,nn,0.,.0); T=wallish?normalize(cross(vec3(0.,1.,0.),N)):T; B=wallish?vec3(0.,1.,0.):B;
    wc*=mix(vec3(1.),d,.38)*mix(.86,1.06,r.x)*mix(.86,1.08,g2); float j=abs(fract(vG.y/.9+.5)-.5)*.9; wc*=1.-.62*bx(j,-.007,.007,max(fw.y,.012)); nn*=.4; ro=.82;
    if(wallish){ wc*=mix(vec3(.42,.38,.33),vec3(1.),smoothstep(-.09,.045,vWp.y+(g3-.5)*.05)); wc*=1.-.35*smoothstep(.55,.75,texture2D(uGrime,vec2(vG.y*.11,vWp.y*1.2)).r); } else { float ar=smoothstep(.035,.0,vG.x); wc*=1.+.12*ar; wc*=1.-.3*bx(vG.x,.285,.32,max(fw.x,.01)); }
  } else if(st<6||st==8){ // ---- paving, promenade, tree pits
    int l=st==8?3:2; vec3 d=scan(l,P,nn,0.,.25); wc*=d; nn*=st==8?1.2:.85; ro=.84;
    if(st==5){ vec2 u=P/7., fw=max(fwidth(P),vec2(.004)); float x=u.x*6.2831853, k=mod(P.y,1.75); float a=.36*sin(x), b=.63+.19*sin(x+.7), wv=0.; for(int i=-1;i<2;i++) wv=max(wv,bx(k+float(i)*1.75,a,b,fw.y+fw.x*.3)); wc=mix(wc,wc*vec3(.50,.52,.52),wv*mix(.8,1.,g3)); }
    if(st==8){ wc*=.75+.5*g3; ro=1.; }
    else { wc*=mix(.86,1.10,g1)*mix(.90,1.08,g2); float sp=smoothstep(.62,.78,texture2D(uGrime,P*.071+.5).r); wc*=1.-.22*sp; ro-=.10*smoothstep(.5,.8,g2);
      // trodden gum and drips
      vec2 c=floor(P*1.4); vec4 r=rh(c); float gd=length(fract(P*1.4)-.2-.6*r.xy)/1.4; if(r.z<.34&&dist<40.) wc*=1.-.42*smoothstep(.034+.02*r.w,.018,gd); wc=mix(wc,vec3(.40,.33,.23)*mix(.8,1.1,g3),smoothstep(.62,.85,g2*.7+g3*.35)*.35); }
    if(wallish){ T=normalize(cross(vec3(0.,1.,0.),N)); B=vec3(0.,1.,0.); }
  } else if(st==6){ vec3 d=scan(4,P,nn,smoothstep(.4,.6,g2),.8); wc*=d; float dry=smoothstep(.45,.75,g1*.6+g2*.4); wc=mix(wc,wc*vec3(1.35,1.12,.75),dry*.6); wc*=mix(.8,1.12,g2); ro=1.; nn*=1.1; }
  else if(st==7){ // ---- beach: wind ripples, trodden prints, darker and shinier where the sea has been
    vec3 d=scan(3,P,nn,smoothstep(.35,.65,g2),.35); nn*=.65; float near=smoothstep(60.,12.,dist); vec2 rp=texture(uN,vec3(P/7.+vec2(g2*.10),6.)).xy*2.-1., rq=texture(uN,vec3(P/23.,6.)).xy*2.-1.; float wet=smoothstep(.62,.40,wc.r);
    float rm=smoothstep(.36,.62,g1*.5+g2*.5); nn+=rp*mix(.35,1.25,rm)*(1.-wet)+rq*.5; wc*=mix(vec3(1.),d,.8)*mix(.90,1.08,g1)*mix(.94,1.05,g2); wc*=1.+.10*rp.y*(1.-wet);
    if(near>0.&&wet<.9){ for(int i=0;i<2;i++){ float an=i==0?.55:-1.1; vec2 u=mat2(cos(an),sin(an),-sin(an),cos(an))*P; vec2 ln=vec2(u.x/.78+float(i)*.37,u.y/2.6); float row=floor(ln.y); vec4 r=rh(vec2(row,float(i)+4.)); if(r.x>.5) continue; float off=(r.y-.5)*1.2+.25*sin(u.x*.23+r.z*6.); vec2 c=vec2(floor(ln.x),0.); float side=mod(c.x,2.)*2.-1.; vec2 q=vec2((fract(ln.x)-.5)*.78,(fract(ln.y)-.5)*2.6-off-side*.10); vec4 r2=rh(c+row*7.); q+=(r2.xy-.5)*.08; if(texture2D(uGrime,u*.021+r.zw).r<.47) continue;
          vec2 e2=q/vec2(.15,.062); float rr=dot(e2,e2); if(rr<2.6){ float dn=smoothstep(1.5,.5,rr); vec2 g=e2/max(length(e2),.1)*smoothstep(.15,.9,rr)*smoothstep(2.6,1.,rr); vec2 w=transpose(mat2(cos(an),sin(an),-sin(an),cos(an)))*g; nn+=w*.75*near; wc*=1.-.20*dn*near; aoK*=1.-.25*dn*near; } } }
    ro=mix(1.,.34,wet*smoothstep(.2,.6,g2+.25)); nn*=1.-.75*wet; }
  else { // ---- pier deck, boards across the walk
    vec2 u=vec2(vWp.x,vWp.z); vec3 d=scan(5,u,nn,0.,.6); wc*=d*mix(.85,1.1,g2); ro=.82; wc=mix(wc,vec3(.42,.35,.25),smoothstep(.6,.85,g2)*.3); }
  nn*=smoothstep(130.,25.,dist)*.85+.15; vec3 nW=normalize(N+T*nn.x+B*nn.y); diffuseColor.rgb=wc; roughnessFactor=clamp(ro,.05,1.); metalnessFactor=0.; normal=normalize((viewMatrix*vec4(nW,0.)).xyz); bounceC=wc*vS.w/255.*vec3(.34,.19,.08); }
`;
function surfaceMat(kind, set, imgs, size, noise, far, twin = null) {      // twin: { of: the wall material, mobile }: the same surface, able to show damage
  const L = twin?.of.userData.L || layers(set, imgs, size), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }); m.userData.maps = [L.d, L.n]; m.userData.L = L;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGrime: { value: noise }, uD: { value: L.d }, uN: { value: L.n }, uMean: { value: L.mean }, uInfo: { value: L.info }, uFar: { value: new THREE.Vector2(...far) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF, aR, aS; varying vec3 vWp; varying vec3 vWn; varying vec2 vG; varying vec4 vF; varying vec4 vR; flat varying vec4 vS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n/*ru-v*/vWp=(modelMatrix*vec4(transformed,1.)).xyz; vWn=normal; vG=uv; vF=aF; vR=aR; vS=vec4(mod(aS.xy,16.),aS.zw);');
    const put = (at, code) => { if (!s.fragmentShader.includes(at)) console.warn('world.js: three.js changed, missing ' + at); s.fragmentShader = s.fragmentShader.replace(at, code); };
    put('void main() {', `${SHARED.replaceAll('LAYERS', set.length)}\nvec3 bounceC=vec3(0.);\n${kind === 'wall' ? WALL_PARS : ''}\nvoid main() {`);
    put('#include <color_fragment>', '');
    put('#include <normal_fragment_maps>', kind === 'wall' ? WALL_MAIN : GROUND_MAIN);
    // the sky and bounced light are held back by corners and recesses; the sun only by what really stands in its way
    put('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directDiffuse*=sunK; reflectedLight.directSpecular*=sunK; reflectedLight.indirectDiffuse=(reflectedLight.indirectDiffuse+bounceC*.55)*aoK; reflectedLight.indirectSpecular*=aoK*aoK*(1.-glassK);`);
    if (twin) ruinPatch(s, { mobile: twin.mobile, id: HOUSE, full: { '/*ru-0*/': 'ruCut(vWp);\n', '/*ru-1*/': 'ruM=ly==6||ly==7?1.:0.; ', '/*ru-2*/': 'ruG=gK*c; ruP=a.z*.6+a.w*.4; ruE=min(inner,qc.y-R.z); ruF=vec3(wh.y,y-p.y,y-p.y); ', '/*ru-3*/': '{ float gk=ruG, m0=metal; vec3 dw=normalize(vWp-cameraPosition); float pxw=max(length(fwidth(vWp))*.7,.0005); ruin(vRq,dw,N,pxw,wc,nW,ro,m0,em,aoK,.25); metal=m0; if(uRuN>0) glassK=min(glassK,ruG); }\n' } });
  };
  m.customProgramCacheKey = () => 'lt-' + kind + !!twin; return m;
}
const HOUSE = 'floor(aS.x/16.)+16.*floor(aS.y/16.)';      // the spare bits of two small numbers hold which building a corner belongs to
/** cut-out texture whose mips keep the same alpha coverage (stops leaves thinning and crawling) */
function cutoutTex(c, cut, paint = null) {          // paint(g, w, h, level) may redraw a mip instead of averaging it
  let w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  const cover = (px, k) => { let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] * k >= cut * 255) n++; return n / (px.length / 4); };
  const target = cover(d, 1), mips = [];
  const avg = [0, 0, 0, 0]; for (let i = 0; i < d.length; i += 4) { for (let k = 0; k < 3; k++) avg[k] += d[i + k] * d[i + 3]; avg[3] += d[i + 3]; }
  const fill = (px) => { for (let i = 0; i < px.length; i += 4) if (!px[i + 3]) for (let k = 0; k < 3; k++) px[i + k] = avg[k] / avg[3]; return px; };
  let cur = fill(new Uint8Array(d));
  for (;;) {
    let lo = 0.5, hi = 6; for (let q = 0; q < 12; q++) { const m = (lo + hi) / 2; cover(cur, m) < target ? (lo = m) : (hi = m); }
    const out = new Uint8Array(cur); if (mips.length) for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, cur[i] * hi);
    if (paint && mips.length && w >= 4 && h >= 4) { const m = canvas(w, h), q = m.getContext('2d', { willReadFrequently: true }); if (paint(q, w, h, mips.length)) out.set(fill(new Uint8Array(q.getImageData(0, 0, w, h).data))); }
    mips.push({ data: out, width: w, height: h });
    if (w === 1 && h === 1) break;
    const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), nx = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const k = (Math.min(h - 1, y * 2 + j) * w + Math.min(w - 1, x * 2 + i)) * 4, al = cur[k + 3] + 0.01; r += cur[k] * al; g += cur[k + 1] * al; b += cur[k + 2] * al; a += al; }
      nx.set([r / a, g / a, b / a, a / 4], (y * W + x) * 4);
    }
    cur = nx; w = W; h = H;
  }
  const t = new THREE.DataTexture(mips[0].data, c.width, c.height); t.mipmaps = mips; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

function latticeNoise(seed) {               // tiny value noise, optional period
  const r = rngFrom(seed), T = new Float32Array(4096); for (let i = 0; i < 4096; i++) T[i] = r();
  return (x, y, p = 64) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), h = (a, b) => T[(((b % p) + p) % p) * 64 + (((a % p) + p) % p)]; return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); };
}
function periodicNoise(n, seed) {
  const N = latticeNoise(seed), c = canvas(n), g = c.getContext('2d'), im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = 0.5; for (let o = 0, p = 4; o < 5; o++, p *= 2) { v += a * N(x / n * p, y / n * p, p); a *= 0.5; } v = clamp((v / 0.97 - 0.5) * 1.9 + 0.5, 0, 1) * 255; im.data.set([v, v, v, 255], (y * n + x) * 4); }
  g.putImageData(im, 0, 0); return c;
}
function makeEnv() {   // warm low-sun sky used only for reflections on glass and water
  const c = canvas(512, 256), g = c.getContext('2d');
  const s = g.createLinearGradient(0, 0, 0, 128);
  s.addColorStop(0, '#3f6fa3'); s.addColorStop(0.45, '#7d99ae'); s.addColorStop(0.78, '#dcb48e'); s.addColorStop(1, '#f2b27a');
  g.fillStyle = s; g.fillRect(0, 0, 512, 128);
  const f = g.createLinearGradient(0, 128, 0, 256);
  f.addColorStop(0, '#8d7660'); f.addColorStop(0.3, '#5d554c'); f.addColorStop(1, '#3c3a38');
  g.fillStyle = f; g.fillRect(0, 128, 512, 128);
  const sx = 0.863 * 512, sy = 97;
  for (const [r, a] of [[150, 0.5], [60, 0.7], [16, 1]]) {
    const q = g.createRadialGradient(sx, sy, 0, sx, sy, r);
    q.addColorStop(0, `rgba(255,226,170,${a})`); q.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = q; g.fillRect(0, 0, 512, 130);
  }
  const rng = rngFrom(77);                                   // hazy skyline so glass reflects "neighbours"
  for (let x = 0; x < 512;) {
    const w = rng.i(5, 18), h = rng() < 0.7 ? rng.i(3, 14) : rng.i(14, 30), k = rng.i(-14, 14);
    g.fillStyle = `rgba(${142 + k},${120 + k},${104 + k},.8)`; g.fillRect(x, 128 - h, w, h); x += w + (rng() < 0.3 ? 8 : 0);
  }
  const t = tex(c); t.mapping = THREE.EquirectangularReflectionMapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function makeMaterials(mobile, T = null) {
  const M = {}, env = makeEnv(), small = mobile, S = 512, B = 128;
  M.env = env;
  let P, rng = rngFrom(18), c, g;
  const noise = tex(periodicNoise(256, 61), { srgb: false, aniso: 4 });
  M.wall = surfaceMat('wall', WALLSET, T?.wall, mobile ? 512 : 1024, noise, mobile ? [14, 38] : [55, 140]);
  M.ground = surfaceMat('ground', GROUNDSET, T?.ground, mobile ? 512 : 1024, noise, [1, 2]);
  M.solid = new THREE.MeshStandardMaterial({ roughness: 0.72, vertexColors: true });
  M.twins = () => { const box = ruinDepth({ mobile, id: '-1.' }), rail = ruinDepth({ mobile, id: '-1. ', like: M.rail }); return [[M.wall, surfaceMat('wall', WALLSET, null, 0, noise, mobile ? [14, 38] : [55, 140], { of: M.wall, mobile }), ruinDepth({ mobile, id: HOUSE, head: 'attribute vec4 aS;' })], [M.sign, ruinTwin(M.sign, { mobile }), box], [M.rail, ruinTwin(M.rail, { mobile }), rail]]; };

  M.glow = new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffa24a', emissiveIntensity: 1.7, roughness: 0.6 });
  // --- signs, 2 x 16 atlas, original names
  c = canvas(512, 1024); g = c.getContext('2d');
  SIGNS.forEach(([t, bg, fg], n) => {
    const x = (n % 2) * 256, y = (n >> 1) * 64;
    g.fillStyle = bg; g.fillRect(x, y, 256, 64); g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, 246, 54); g.globalAlpha = 1;
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 36; do { g.font = `700 ${fs}px "Arial Narrow","Liberation Sans Narrow",Arial,sans-serif`; fs--; } while (g.measureText(t).width > 226);
    g.fillText(t, x + 128, y + 34);
  });
  rng = rngFrom(20); speckle(g, 512, 1024, 7000, rng, 0.14, 2);
  const st = tex(c, { repeat: false }); M.sign = new THREE.MeshStandardMaterial({ map: st, roughness: 0.6, emissiveMap: st, emissive: 0xffd9a8, emissiveIntensity: 0.3 });

  // --- railing (alpha)
  c = canvas(128, 64); g = c.getContext('2d'); g.clearRect(0, 0, 128, 64); g.fillStyle = '#f1ebdf'; g.fillRect(0, 0, 128, 9); g.fillRect(0, 55, 128, 5); for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 5, 64);
  M.rail = new THREE.MeshStandardMaterial({ map: tex(c), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.6, vertexColors: true });

  const mk = (k, o) => new THREE.MeshStandardMaterial({ map: tex(k, o), roughness: 0.88, vertexColors: true });
  const decalMat = (k, o = {}) => new THREE.MeshStandardMaterial({ map: tex(k, o), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 1 });
  c = canvas(512, 128); g = c.getContext('2d'); { const di = g.createImageData(512, 128), N = latticeNoise(37);
    for (let x = 0; x < 512; x++) { const a = x / 512 * TAU, edge = 0.4 + 0.2 * Math.sin(a * 2 + 1) + 0.11 * Math.sin(a * 5);
      for (let y = 0; y < 128; y++) { const t = 1 - y / 127, n = N(x / 16, y / 16, 32) * 0.65 + N(x / 4, y / 4, 64) * 0.35, k = smooth(-0.2, 0.3, edge - t + (n - 0.5) * 0.4); di.data.set([222, 201, 163, 150 * k * smooth(1, 0.8, t)], (y * 512 + x) * 4); } }
    g.putImageData(di, 0, 0); } M.drift = decalMat(c);
  c = canvas(256, 128); g = c.getContext('2d'); { const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, 'rgba(22,16,12,.72)'); q.addColorStop(0.3, 'rgba(22,16,12,.34)'); q.addColorStop(1, 'rgba(22,16,12,0)'); g.fillStyle = q; g.fillRect(0, 0, 124, 128); const d = g.createRadialGradient(192, 64, 4, 192, 64, 60); d.addColorStop(0, 'rgba(22,16,12,.7)'); d.addColorStop(1, 'rgba(22,16,12,0)'); g.fillStyle = d; g.fillRect(130, 0, 126, 128); } M.ao = decalMat(c, { repeat: false });
  // hills / scrub
  c = canvas(256); g = c.getContext('2d'); g.fillStyle = '#e2ddd0'; g.fillRect(0, 0, 256, 256); M.hill = mk(c); M.hill.roughness = 1; M.hill.normalMap = normalFrom(periodicNoise(256, 62), 7); M.hill.normalScale.set(0.7, 0.7);

  // --- foliage: thin leaves. Crown normals point outward, so a tree is lit as one round mass; light from behind comes through the leaf, yellower
  const leafy = (map, cut, thru) => { const m = new THREE.MeshStandardMaterial({ map, alphaTest: cut, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.62, vertexColors: true }); m.defines = { ...m.defines, WRAPS: 'true' };
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 Ls=normalize((viewMatrix*vec4(${SUN.join(',')},0.)).xyz); float through=pow(clamp(dot(-geometryViewDir,Ls),0.,1.),3.)*.9+.35*clamp(.4-dot(normal,Ls)*.6,0.,1.);
reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.0,1.05,.42)*through*${thru}*vColor.g; reflectedLight.indirectSpecular*=.35; }`); };
    m.customProgramCacheKey = () => 'lt-leaf' + thru; return m; };
  { // palm frond: 60 narrow leaflets a side, folded down from the rib, torn and bleached at the tips
    const w = mobile ? 512 : 1024, h = w / 4, r = rngFrom(23); c = canvas(w, h); g = c.getContext('2d', { willReadFrequently: true }); g.scale(w / 1024, h / 256);
    const LL = (t) => 122 * Math.pow(Math.sin(PI * Math.min(1, 0.1 + t * 0.88)), 0.55), n = mobile ? 44 : 58;
    const leaf = (x, y, x2, y2, wd, a, b) => { const dx = x2 - x, dy = y2 - y, l = Math.hypot(dx, dy) || 1, nx = -dy / l * wd, ny = dx / l * wd, q = g.createLinearGradient(x, y, x2, y2); q.addColorStop(0, a); q.addColorStop(0.75, a); q.addColorStop(1, b); g.fillStyle = q; g.beginPath(); g.moveTo(x - nx * 0.5, y - ny * 0.5); g.quadraticCurveTo(x + dx * 0.4 - nx, y + dy * 0.4 - ny, x2, y2); g.quadraticCurveTo(x + dx * 0.4 + nx, y + dy * 0.4 + ny, x + nx * 0.5, y + ny * 0.5); g.fill(); };
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const t = (i + 0.5 * (s > 0)) / n, x = 70 + t * 900, L = Math.min(124, LL(t) * r.r(0.88, 1.04)), k = r.r(0.72, 1.12), sw = 26 + 60 * t; leaf(x, 128, Math.min(1016, x + sw), 128 + s * L, mobile ? 9.5 : 8.6, `rgb(${86 * k | 0},${112 * k | 0},${50 * k | 0})`, `rgb(${134 * k | 0},${132 * k | 0},${72 * k | 0})`); }
    g.fillStyle = '#8f8a55'; g.beginPath(); g.moveTo(0, 121); g.lineTo(1000, 127); g.lineTo(1000, 129); g.lineTo(0, 135); g.fill();
    M.frond = leafy(cutoutTex(c, 0.4), 0.4, '.55');
  }
  const tinted = (i, hex, a) => { const [x, y, w, h] = LEAFBOX[i], q = T.green.width / 512, k = canvas(64, 128), z = k.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(T.green, x * q, y * q, w * q, h * q, 0, 0, 64, 128); z.globalCompositeOperation = 'source-atop'; z.globalAlpha = a; z.fillStyle = hex; z.fillRect(0, 0, 64, 128); return k; };
  { // leafy twigs built from scanned leaves
    const w = mobile ? 256 : 512, r = rngFrom(29); c = canvas(w); g = c.getContext('2d', { willReadFrequently: true }); g.scale(w / 512, w / 512);
    const n = mobile ? 112 : 215, spot = [];
    g.strokeStyle = '#5d4c38'; g.lineCap = 'round'; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + r() * 0.5, L = r.r(130, 215); g.lineWidth = 4; g.beginPath(); g.moveTo(256, 256); const mx = 256 + Math.cos(a + 0.2) * L * 0.5, my = 256 + Math.sin(a + 0.2) * L * 0.5; g.quadraticCurveTo(mx, my, 256 + Math.cos(a) * L, 256 + Math.sin(a) * L); g.stroke(); for (let q = 0; q < n / 7; q++) { const t = Math.sqrt(r.r(0.02, 1)); spot.push([256 + Math.cos(a + 0.2 * (1 - t)) * L * t + r.r(-26, 26), 256 + Math.sin(a + 0.2 * (1 - t)) * L * t + r.r(-26, 26), a + r.r(-1.1, 1.1), t]); } }
    spot.sort((p, q) => p[3] - q[3] + (r() - 0.5) * 0.4);
    spot.forEach(([x, y, a], i) => { const sz = r.r(36, 50) * (mobile ? 1.2 : 1), k = 0.45 + 0.45 * i / spot.length * r.r(0.75, 1.1); g.save(); g.translate(x, y); g.rotate(a + PI / 2);
      if (T?.green) g.drawImage(tinted(1 + r.i(0, 4) % 5, '#16220c', clamp(1 - k, 0.12, 0.62)), -sz * 0.26, -sz * 0.95, sz * 0.52, sz);
      else { g.fillStyle = '#5f7f3c'; g.beginPath(); g.ellipse(0, -sz * 0.45, sz * 0.22, sz * 0.5, 0, 0, TAU); g.fill(); } g.restore(); });
    M.leaf = leafy(cutoutTex(c, 0.42), 0.42, '.6');
  }
  { // litter: dry leaves and a few scraps of paper, 4 x 2 atlas
    c = canvas(512, 256); g = c.getContext('2d', { willReadFrequently: true }); const r = rngFrom(31);
    for (let k = 0; k < 8; k++) { const x = (k % 4) * 128, y = (k >> 2) * 128; if (k < 6 && T?.green) { g.save(); g.translate(x + 64, y + 64); g.rotate(r() * TAU); g.drawImage(tinted([0, 3, 1, 4, 3, 5][k], ['#6b4524', '#7a5a2c', '#5a3a20', '#8a6a35', '#4c3320', '#74512a'][k], 0.72), -24, -54, 48, 108); g.restore(); }
      else { g.save(); g.translate(x + 64, y + 64); g.rotate(r()); g.fillStyle = k % 2 ? '#c9c2b2' : '#a39a86'; g.beginPath(); g.moveTo(-40, -26); g.lineTo(34, -34); g.lineTo(44, 22); g.lineTo(6, 34); g.lineTo(-36, 28); g.fill(); g.strokeStyle = 'rgba(70,60,48,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-30, -10); g.lineTo(38, 4); g.moveTo(-8, -28); g.lineTo(2, 30); g.stroke(); g.restore(); } }
    M.litter = new THREE.MeshStandardMaterial({ map: cutoutTex(c, 0.4), alphaTest: 0.4, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  }
  { const plainImg = (im, srgb) => { if (!im || im.isTexture) return im || null; const t = new THREE.Texture(im); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const bd = plainImg(T?.bark?.[0], true), bn = plainImg(T?.bark?.[1], false);
    M.bark = new THREE.MeshStandardMaterial({ map: bd, normalMap: bn, color: bd ? '#e6ddd0' : '#8d8070', roughness: 0.95, vertexColors: true }); M.trunk = new THREE.MeshStandardMaterial({ map: bd, normalMap: bn, color: bd ? '#a89c8e' : '#6f6355', roughness: 0.95, vertexColors: true }); }

  // container
  P = new Painter(256, '#ffffff');
  for (let x = 0; x < 256; x += 16) { P.rect(x, 0, 8, 256, 'rgba(255,255,255,1)', 0.75); P.rect(x + 8, 0, 8, 256, 'rgba(176,172,166,1)', 0.35); }
  P.rect(0, 0, 256, 14, '#e8e4dc', 0.9); P.rect(0, 242, 256, 14, '#c9c4ba', 0.9); P.rect(0, 0, 8, 256, '#e8e4dc', 0.9); P.rect(248, 0, 8, 256, '#e8e4dc', 0.9);
  for (let i = 0; i < 40; i++) { P.gc.fillStyle = `rgba(110,64,38,${rng() * 0.4})`; P.gc.fillRect(rng() * 256, rng() * 256, rng.r(2, 6), rng.r(6, 40)); }
  M.box = new THREE.MeshStandardMaterial({ map: tex(P.c), normalMap: normalFrom(P.h, 2), roughness: 0.6 });

  for (const k of ['solid', 'rail', 'box']) { M[k].envMap = env; M[k].envMapIntensity = 0.9; }
  // --- water
  M.uTime = { value: 0 }; M.sea = createWater({ waves: WAVES, mobile, random: rngFrom(41), time: M.uTime }); M.water = M.sea.material;
  const an = mobile ? 4 : 8;
  const all = Object.values(M).flatMap((m) => (m && m.isMaterial ? [m.map, m.normalMap] : []));
  for (const t of all) if (t) t.anisotropy = an;
  return M;
}

const SIGNS = [
  ['HALYARD COFFEE', '#23383a', '#f0e2c4'], ['LOW WATER RECORDS', '#d9c08c', '#27302f'], ['TACKLE & ICE', '#e9dfca', '#1f5f68'], ['CALDER LAUNDRY', '#8fb0ae', '#1d2a2c'],
  ['OSPREY DINER', '#6b3d2c', '#f3dfb6'], ['PLUM & PILOT', '#46394a', '#ead9c0'], ['SALTGATE BOOKS', '#2f4a3a', '#ecdfc0'], ['NIGHT HERON BAR', '#1b2027', '#e6b66a'],
  ['DRY DOCK TAILOR', '#e4d5b6', '#4a3626'], ['CITRUS COUNTER', '#dba648', '#33261a'], ['MARINE SUPPLY', '#1f4f5c', '#f0e6d0'], ['CALDER PIER', '#1f4f5c', '#f4e4bf'],
  ['HOTEL PELLIWICK', '#efe5d0', '#1f5f68'], ['THE SLACK TIDE', '#1f4f5c', '#f4e4bf'], ['CASA SALINERA', '#ead2b4', '#6b3d2c'], ['TIDEWAY SUITES', '#24282d', '#f0c67e'],
];

// sixteen more shops from story.js, painted in the same few colours
{ const INK = [['#1f4f5c', '#f4e4bf'], ['#efe5d0', '#6b3d2c'], ['#24282d', '#f0c67e'], ['#2f4a3a', '#ecdfc0'], ['#8a3b2c', '#f3dfb6'], ['#e4d5b6', '#23383a'], ['#46394a', '#ead9c0'], ['#d9c08c', '#27302f']];
  SHOPS.slice(0, 16).forEach((s, i) => SIGNS.push([s.name.toUpperCase(), ...INK[i % INK.length]])); }
const SHOPSIGN = SIGNS.map((_, i) => i).filter((i) => i < 11 || i > 15);      // 11 to 15 belong to the pier and the hotels

/* --------------------------------------------------------- geometry store */
const TAG = { list: [], cur: 0 };                   // what a vertex is made of: { layer, trim, a, b, w, h, r } ; the kind of wall comes from the store it is in
const tag = (o) => { TAG.cur = TAG.list.push(o) - 1; return o; };
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.t = []; }
  v(x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.t.push(TAG.cur); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  /** CCW seen from the normal side */
  quad(a, b, c, d, n, uv, k, k2 = k) {
    const i = this.v(...a, ...n, uv[0], uv[1], k); this.v(...b, ...n, uv[2], uv[1], k); this.v(...c, ...n, uv[2], uv[3], k2); this.v(...d, ...n, uv[0], uv[3], k2);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    smallNormals(g); smallColors(g);
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}
/** several stores with one material each become one mesh: the shader reads what each vertex is made of */
function mergeStores(G, keys, code, layerOf) {
  let n = 0, m = 0; for (const k of keys) if (G[k]) { n += G[k].p.length / 3; m += G[k].i.length; }
  const p = new Float32Array(n * 3), nr = new Int8Array(n * 4), u = new Float32Array(n * 2), c = new Uint16Array(n * 4), F = new Float32Array(n * 4), R = new Float32Array(n * 4), S = new Uint8Array(n * 4), idx = new Uint32Array(m); let o = 0, q = 0;
  for (const k of keys) { const g = G[k]; if (!g) continue; const N = g.p.length / 3;
    p.set(g.p, o * 3); u.set(g.u, o * 2);
    for (let i = 0; i < N; i++) { const j = o + i, t = TAG.list[g.t[i]] || {}, l = Math.hypot(g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]) || 1;
      for (let d = 0; d < 3; d++) { nr[j * 4 + d] = Math.round(g.n[i * 3 + d] / l * 127); c[j * 4 + d] = Math.round(clamp(g.c[i * 3 + d], 0, 1) * 65535); }
      c[j * 4 + 3] = Math.round((g.ao ? g.ao[i] : 1) * 65535);
      F[j * 4] = t.a || 0; F[j * 4 + 1] = t.b || 0; F[j * 4 + 2] = t.w || 0; F[j * 4 + 3] = t.h || 0; if (t.r) R.set(t.r, j * 4);
      const no = layerOf ? t.id || 0 : 0; S[j * 4] = (t.kind ?? code[k]) + (no & 15) * 16; S[j * 4 + 1] = (layerOf ? layerOf(k, t) : 0) + (no >> 4) * 16; S[j * 4 + 2] = t.trim || 0; S[j * 4 + 3] = Math.round(clamp(g.warm ? g.warm[i] : 0, 0, 1) * 255); }
    for (let i = 0; i < g.i.length; i++) idx[q++] = g.i[i] + o; o += N; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
  g.setAttribute('aF', new THREE.BufferAttribute(F, 4)); g.setAttribute('aR', new THREE.BufferAttribute(R, 4)); g.setAttribute('aS', new THREE.BufferAttribute(S, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
const rectPoly = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
function roundPoly(x0, z0, x1, z1, r, seg = 5, only = null) {       // only: corner flags [NW,NE,SE,SW]
  const o = [], C = [[x0 + r, z0 + r, PI], [x1 - r, z0 + r, 1.5 * PI], [x1 - r, z1 - r, 0], [x0 + r, z1 - r, 0.5 * PI]], K = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  C.forEach(([cx, cz, a], k) => { if (only && !only[k]) { o.push(K[k]); return; } for (let i = 0; i <= seg; i++) { const t = a + i / seg * PI / 2; o.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); } });
  return o;
}
function offsetPoly(P, d, closed = true) {
  const n = P.length, o = [];
  for (let i = 0; i < n; i++) {
    const e = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [z / l, -x / l]; };
    const hasP = closed || i > 0, hasN = closed || i < n - 1;
    let a = hasP ? e(P[(i + n - 1) % n], P[i]) : null, b = hasN ? e(P[i], P[(i + 1) % n]) : null; a = a || b; b = b || a;
    const k = 1 / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]);
    o.push([P[i][0] + (a[0] + b[0]) * k * d, P[i][1] + (a[1] + b[1]) * k * d]);
  }
  return o;
}

/* ------------------------------------------------------------ baked light */
/** Sky occlusion and warm bounce, worked out once from building footprints and heights (the sun never moves). */
function bakeLight(G, skip, occ, apart) {          // stores in `apart` keep occlusion and bounce beside their colour (the shader dims only sky light with it)
  const X0 = -460, Z0 = -470, S = 2, W = 460, D = 370, hf = new Float32Array(W * D);
  for (const [x0, z0, x1, z1, h] of occ) for (let j = Math.max(0, Math.round((z0 - Z0) / S)); j < Math.min(D, Math.round((z1 - Z0) / S)); j++) for (let i = Math.max(0, Math.round((x0 - X0) / S)); i < Math.min(W, Math.round((x1 - X0) / S)); i++) hf[j * W + i] = Math.max(hf[j * W + i], h);
  const top = (x, z) => { const i = (x - X0) / S | 0, j = (z - Z0) / S | 0; return i < 0 || j < 0 || i >= W || j >= D ? 0 : hf[j * W + i]; };
  const sl = Math.hypot(SUN[0], SUN[2]), sx = SUN[0] / sl, sz = SUN[2] / sl, rise = SUN[1] / sl, shadeH = new Float32Array(W * D).fill(-1);
  const inShadow = (x, y, z) => {            // lazily: the height below which this cell is in shadow
    const i = clamp((x - X0) / S | 0, 0, W - 1), j = clamp((z - Z0) / S | 0, 0, D - 1), k = j * W + i; let h = shadeH[k];
    if (h < 0) { h = 0; const cx = X0 + (i + 0.5) * S, cz = Z0 + (j + 0.5) * S; for (let d = 2.5; d < 170; d += d < 30 ? 2.5 : 5) h = Math.max(h, top(cx + sx * d, cz + sz * d) - rise * d); shadeH[k] = h; }
    return y < h - 0.3;
  };
  const STEPS = [1, 2.5, 4.5, 7, 10, 14, 20, 28, 40, 56], DIRS = Array.from({ length: 12 }, (_, i) => [Math.cos((i + 0.37) / 12 * TAU), Math.sin((i + 0.37) / 12 * TAU)]);
  const out = [1, 1, 1, 1, 0];
  function light(x, y, z, nx, ny, nz) {
    y = Math.max(y, 0);                      // quay walls and piles run on under the water; light them as at its surface
    const up = ny > 0.7, down = ny < -0.7; let ox = x, oz = z;
    if (!up) { const l = Math.hypot(nx, nz) || 1; ox += nx / l * 1.4; oz += nz / l * 1.4; }
    if (top(ox, oz) > y + 2.5 && up) search: for (let r = 2; r <= 6; r += 2) for (const [a, b] of DIRS) if (top(x + a * r, z + b * r) <= y + 2.5) { ox = x + a * r; oz = z + b * r; break search; }
    let sum = 0, n = 0, wall = 0;
    for (const [dx, dz] of DIRS) {
      if (!up && !down && dx * nx + dz * nz < 0.15) continue;
      let best = 0, at = 0;
      for (const d of STEPS) { const m = (top(ox + dx * d, oz + dz * d) - y) / d; if (m > best) { best = m; at = d; } }
      const v = best * best / (1 + best * best); sum += v; n++;
      // the wall seen that way faces back at us: warm if the sun is on it
      if (best > 0.15 && at < 40 && -(dx * sx + dz * sz) > 0.1 && !inShadow(ox + dx * (at - 2), y + best * at * 0.5, oz + dz * (at - 2))) wall += v * -(dx * sx + dz * sz);
    }
    const vis = 1 - (n ? sum / n : 0); let b = n ? wall / n : 0;
    if (!up && !down && !inShadow(x + nx * 5, 0.2, z + nz * 5)) b += 0.55 * Math.exp(-Math.max(y, 0) / 9);
    let ao = Math.max(BAKE.floor, 1 - (1 - vis) * BAKE.ao); if (down) ao *= 0.6; out[3] = ao; out[4] = Math.min(b, 1); ao = Math.max(ao, 0.5);
    if (!inShadow(ox, y + 0.1, oz) && (up || nx * sx + nz * sz > 0.1)) ao += (1 - ao) * 0.6;     // direct sun is not sky: keep sunlit faces bright
    for (let k = 0; k < 3; k++) out[k] = ao * (1 + Math.min(b, 1) * BAKE.bounce[k]);
    return out;
  }
  let added = 0;
  for (const key in G) {
    if (skip.has(key)) continue;
    const plainOnly = key === 'solid' || key === 'rail' || key === 'roof' || key === 'tile' || key === 'wood' || key === 'sign';
    const g = G[key], P = g.p, N = g.n, U = g.u, C = g.c, L = [], mids = new Map();
    const lit = (v) => L[v] || (L[v] = light(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1], N[v * 3 + 2]).slice());
    const mid = (a, b) => {                 // split only where the light really bends
      const key2 = a < b ? a * 1e7 + b : b * 1e7 + a; let m = mids.get(key2); if (m !== undefined) return m;
      const x = (P[a * 3] + P[b * 3]) / 2, y = (P[a * 3 + 1] + P[b * 3 + 1]) / 2, z = (P[a * 3 + 2] + P[b * 3 + 2]) / 2, la = lit(a), lb = lit(b);
      let nx = N[a * 3] + N[b * 3], ny = N[a * 3 + 1] + N[b * 3 + 1], nz = N[a * 3 + 2] + N[b * 3 + 2]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const l = light(x, y, z, nx, ny, nz); m = -1;
      if (Math.abs(l[1] - (la[1] + lb[1]) / 2) > BAKE.diff) {
        m = P.length / 3; L[m] = l.slice(); P.push(x, y, z); N.push(nx, ny, nz); g.t.push(g.t[a]); U.push((U[a * 2] + U[b * 2]) / 2, (U[a * 2 + 1] + U[b * 2 + 1]) / 2); C.push((C[a * 3] + C[b * 3]) / 2, (C[a * 3 + 1] + C[b * 3 + 1]) / 2, (C[a * 3 + 2] + C[b * 3 + 2]) / 2); added++;
      }
      mids.set(key2, m); return m;
    };
    const len = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    const todo = g.i, done = [];
    while (todo.length) {
      let c = todo.pop(), b = todo.pop(), a = todo.pop();
      const ab = len(a, b), bc = len(b, c), ca = len(c, a), big = Math.max(ab, bc, ca);
      if (big > BAKE.split && !plainOnly && Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) < BAKE.under) {
        if (bc === big) [a, b, c] = [b, c, a]; else if (ca === big) [a, b, c] = [c, a, b];
        const m = mid(a, b); if (m >= 0) { todo.push(a, m, c, m, b, c); continue; }
      }
      done.push(a, b, c);
    }
    g.i = done;
    const count = P.length / 3, ao = [], warm = []; for (let v = 0; v < count; v++) { const l = lit(v); if (apart.has(key)) { ao.push(l[3]); warm.push(l[4]); } else for (let k = 0; k < 3; k++) C[v * 3 + k] = Math.min(1, C[v * 3 + k] * l[k]); }
    if (apart.has(key)) { g.ao = ao; g.warm = warm; }
  }
  return added;
}

/* ---------------------------------------------------------------- erosion */
/** Droplet erosion on a height grid (heights in cell units). Seeded, so the hills are the same every run. */
function erode(h, W, D, drops, seed) {
  const r = rngFrom(seed);
  for (let n = 0; n < drops; n++) {
    let x = r() * (W - 2), y = r() * (D - 2), dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (let life = 0; life < 36; life++) {
      const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * W + i, a = h[k], b = h[k + 1], c = h[k + W], d = h[k + W + 1];
      if (a < -0.1) break;                                   // reached the plain
      dx = dx * 0.1 - ((b - a) * (1 - v) + (d - c) * v) * 0.9; dy = dy * 0.1 - ((c - a) * (1 - u) + (d - b) * u) * 0.9;
      const l = Math.hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l; x += dx; y += dy;
      if (x < 0 || y < 0 || x >= W - 1 || y >= D - 1) break;
      const i2 = x | 0, j2 = y | 0, u2 = x - i2, v2 = y - j2, k2 = j2 * W + i2;
      const dh = (h[k2] * (1 - u2) + h[k2 + 1] * u2) * (1 - v2) + (h[k2 + W] * (1 - u2) + h[k2 + W + 1] * u2) * v2 - (a * (1 - u) + b * u) * (1 - v) - (c * (1 - u) + d * u) * v;
      const cap = Math.max(-dh, 0.01) * speed * water * 3;
      let amt;
      if (sed > cap || dh > 0) { amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.3; sed -= amt; }
      else { amt = -Math.min((cap - sed) * 0.35, -dh); sed -= amt; }
      h[k] += amt * (1 - u) * (1 - v); h[k + 1] += amt * u * (1 - v); h[k + W] += amt * (1 - u) * v; h[k + W + 1] += amt * u * v;
      speed = Math.sqrt(Math.max(0, speed * speed - dh * 4)); water *= 0.97;
    }
  }
}

export function createWorld(scene, { mobile = false, tex: photos = null } = {}) {
  const M = makeMaterials(mobile, photos), group = new THREE.Group(); group.name = 'port-calder';
  const G = {}, geo = (k) => G[k] || (G[k] = new Geo());
  const rng = rngFrom(20260), dens = mobile ? 0.5 : 1;

  /* -------------------------------------------------------- colliders */
  const boxes = [], CS = 12, GX = 96, GZ = 112, OX = -GX * CS / 2, OZ = -636, cells = new Array(GX * GZ);
  function collider(x0, z0, x1, z1, r = 0) {
    const b = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, r, dead: false }, id = boxes.push(b) - 1, pad = 1;
    for (let i = clamp(Math.floor((x0 - pad - OX) / CS), 0, GX - 1); i <= clamp(Math.floor((x1 + pad - OX) / CS), 0, GX - 1); i++)
      for (let j = clamp(Math.floor((z0 - pad - OZ) / CS), 0, GZ - 1); j <= clamp(Math.floor((z1 + pad - OZ) / CS), 0, GZ - 1); j++) (cells[j * GX + i] || (cells[j * GX + i] = [])).push(id);
    return b;
  }
  const blds = []; let houseNo = 0;                  // every building that can be damaged: where it stands, its number, its collider
  function lot(x0, z0, x1, z1, kind, safe = false) { const box = collider(x0, z0, x1, z1), P = rectPoly(x0, z0, x1, z1).map((p) => new THREE.Vector2(p[0], p[1])), b = { P, h: 0, lo: 0, x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, area: (x1 - x0) * (z1 - z0), g: null, box, kind, layer: SK.layer }; b.g = { id: SK.id || 0, parts: [b], x0, x1, z0, z1, h: 0, area: b.area, safe, home: true }; blds.push(b.g); return box; }
  /** a storey block set back from the one below it, for the last lot */
  function tier([x0, z0, x1, z1], lo, h) { const g = blds[blds.length - 1]; if (g.parts.length === 1 && !g.pod) { g.pod = g.parts[0].h = lo; } g.parts.push({ P: rectPoly(x0, z0, x1, z1).map((p) => new THREE.Vector2(p[0], p[1])), lo, h, x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, area: (x1 - x0) * (z1 - z0), g, kind: g.parts[0].kind, layer: SK.layer }); }
  const occ = [];                                    // [x0,z0,x1,z1,height] of buildings, for the baked light
  const low = [];                                    // colliders that can be vaulted, with their height
  const vault = (b, h) => { low.push([b, h]); return b; };
  function lowAt(x, z) { for (let k = 0; k < low.length; k++) { const b = low[k][0]; if (!b.dead && Math.abs(x - b.cx) < b.hx + 0.35 && Math.abs(z - b.cz) < b.hz + 0.35) return low[k][1]; } return 0; }
  const props = [];                                  // breakable street furniture: { kind, x, z, box, parts: [[mesh name, instance index]] }
  const post = (x, z, r) => collider(x - r, z - r, x + r, z + r, r);
  function resolveCircle(x, z, r) {
    let hit = false, nx = 0, nz = 0;
    for (let pass = 0; pass < 4; pass++) {
      let best = 1e-5, bx = 0, bz = 0;
      const i0 = Math.max(0, Math.floor((x - r - OX) / CS)), i1 = Math.min(GX - 1, Math.floor((x + r - OX) / CS));
      const j0 = Math.max(0, Math.floor((z - r - OZ) / CS)), j1 = Math.min(GZ - 1, Math.floor((z + r - OZ) / CS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const L = cells[j * GX + i]; if (!L) continue;
        for (let k = 0; k < L.length; k++) {
          const b = boxes[L[k]]; if (b.dead) continue; const dx = x - b.cx, dz = z - b.cz, qx = Math.abs(dx) - b.hx + b.r, qz = Math.abs(dz) - b.hz + b.r;
          if (qx > b.r + r || qz > b.r + r) continue;
          const sx = dx < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1; let d, ax, az;
          if (qx > 0 && qz > 0) { const l = Math.sqrt(qx * qx + qz * qz) || 1; d = l; ax = sx * qx / l; az = sz * qz / l; }
          else if (qx > qz) { d = qx; ax = sx; az = 0; } else { d = qz; ax = 0; az = sz; }
          const pen = b.r + r - d; if (pen > best) { best = pen; bx = ax; bz = az; }
        }
      }
      if (best <= 1e-5) break;
      x += bx * (best + 1e-4); z += bz * (best + 1e-4); hit = true; nx += bx; nz += bz;
    }
    if (hit) { const l = Math.sqrt(nx * nx + nz * nz); if (l > 1e-6) { nx /= l; nz /= l; } }
    return { x, z, hit, nx, nz };
  }

  /* ---------------------------------------------------- geometry verbs */
  const WHITE = [1, 1, 1];
  function flat(mat, x0, z0, x1, z1, y, s, c = WHITE) { // up-facing quad, world UV / s
    geo(mat).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [x0 / s, -z1 / s, x1 / s, -z0 / s], c);
  }
  function cap(mat, poly, y, s, c, down = false) {
    const g = geo(mat), base = g.p.length / 3; for (const [x, z] of poly) g.v(x, y, z, 0, down ? -1 : 1, 0, x / s, -z / s, c);
    for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(p[0], p[1])), [])) {
      const A = poly[a], B = poly[b], D = poly[d], k = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      (k < 0) !== down ? g.tri(base + a, base + b, base + d) : g.tri(base + a, base + d, base + b);
    }
  }
  const TRIMC = TRIM.map(col);
  const TILE4 = { brick: [3.4, 3.5], metal: [3, 3.8], glass: [3, 3.8], punch: [3.4, 3.5], band: [3.2, 3.6], old: [3.2, 3.4], hotel: [4, 3.2], shed: [4, 4], shop: [4, 4.4] };
  // the building being put up: its surface, trim and two numbers that set its window pattern, shutters and wear. Own random stream, so the city plan never shifts
  const look = rngFrom(777); let SK = { layer: 1, trim: 0, a: 0.4, b: 0.6 };
  const dress = (list, trims = [0, 0, 1, 5]) => { SK = { layer: look.pick(list), trim: look.pick(trims), a: look(), b: look(), id: 1 + houseNo++ % 255 }; tag(SK); return SK; };
  /** the opening in one bay: x0, x1, y0, y1 in metres */
  function opening(mat, w, h) { const { a, b } = SK, mid = (o) => [(w - o) / 2, (w + o) / 2];
    switch (mat) {
      case 'old': return [...mid(1.0 + 0.25 * a), b > 0.8 ? 0.45 : 0.82, h - 0.62];
      case 'punch': return [...mid(1.45 + 0.75 * a), 0.85, h - 0.62];
      case 'brick': return [...mid(1.35 + 0.35 * a), 0.9, h - 0.68];
      case 'band': return h < 2 ? [0, w, 0.12, h - 0.12] : [0, w, 1.05 + 0.2 * a, h - 0.7];
      case 'hotel': return [0.45, w - 0.55 - 0.5 * a, 0.06, h - 0.55];
      case 'glass': return [0, w, 0.95 + 0.15 * a, h - 0.02];
      case 'metal': return [0.18, w - 0.18, 1.1, h - 0.3];
      case 'shop': return [0.3, w - 0.3, 0.02, h * 0.755];
    } return null; }
  const WINDOWED = new Set(['old', 'punch', 'brick']);
  function edgeWall(mat, a, b, y0, y1, c, { floors = null, base = 1, uo = 0, vo = 0, smoothN = null, n = null } = {}) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.01) return;
    const nn = [dz / L, 0, -dx / L]; let u0, u1, v0, v1; const t = TILE4[mat];
    if (t && mat !== 'shed') { const bays = n ?? Math.max(1, Math.round(L / t[0])), fl = floors ?? Math.max(1, Math.round((y1 - y0) / t[1])), w = L / bays, h = (y1 - y0) / fl, r = opening(mat, w, h); u0 = uo; u1 = uo + bays; if (mat === 'shop') { v0 = 0; v1 = 1; } else { v0 = Math.floor(vo); v1 = v0 + fl; }
      tag({ ...SK, w, h, r });
      if (!mobile && WINDOWED.has(mat) && !smoothN) for (let f = 0; f < fl && y0 + f * h < 7; f++) for (let k = 0; k < bays; k++) {   // sills you can see stand out from below, on the floors near the street
        const s0 = (k * w + r[0] - 0.14) / L, s1 = (k * w + r[1] + 0.14) / L, P = (s, o) => [lerp(b[0], a[0], s) + nn[0] * o, lerp(b[1], a[1], s) + nn[2] * o], ys = y0 + f * h + r[2], yb = ys - 0.11, o = 0.12, A = P(s0, 0), B = P(s1, 0), C2 = P(s1, o), D2 = P(s0, o), g = geo('solid'), tc = TRIMC[SK.trim % 8], q = (e, i, y) => [e[0], y, e[1]];
        g.quad(q(D2, 0, yb), q(C2, 0, yb), q(C2, 0, ys), q(D2, 0, ys), nn, [0, 0, 1, 1], tc); g.quad(q(D2, 0, ys), q(C2, 0, ys), q(B, 0, ys), q(A, 0, ys), [0, 1, 0], [0, 0, 1, 1], tc); g.quad(q(A, 0, yb), q(B, 0, yb), q(C2, 0, yb), q(D2, 0, yb), [0, -1, 0], [0, 0, 1, 1], tc);
      } }
    else { u0 = 0; u1 = L / 5; v0 = y0 / 5; v1 = y1 / 5; tag(SK); }
    const g = geo(mat), k = mul(c, base);
    if (smoothN) { if (t) { const w = L / (u1 - u0); tag({ ...SK, w, h: (y1 - y0) / (v1 - v0), r: opening(mat, w, (y1 - y0) / (v1 - v0)) }); } const [na, nb] = smoothN, i = g.v(b[0], y0, b[1], nb[0], 0, nb[1], u0, v0, k); g.v(a[0], y0, a[1], na[0], 0, na[1], u1, v0, k); g.v(a[0], y1, a[1], na[0], 0, na[1], u1, v1, c); g.v(b[0], y1, b[1], nb[0], 0, nb[1], u0, v1, c); g.i.push(i, i + 1, i + 2, i, i + 2, i + 3); }
    else g.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], nn, [u0, v0, u1, v1], k, c);
  }
  /** wall loop. mats: string or per-edge array (null skips) */
  function walls(mats, poly, y0, y1, c, o = {}) {
    { const b = blds.length && blds[blds.length - 1].parts.at(-1); if (b && !b.tint && b.kind) { b.tint = [...c].slice(0, 3); b.skin = Array.isArray(mats) ? mats[0] : mats; } }      // so that a piece breaking off looks like the rest
    const vo = o.vo ?? rng.i(0, 15);
    for (let i = 0; i < poly.length; i++) { const m = Array.isArray(mats) ? mats[i] : mats; if (m) edgeWall(m, poly[i], poly[(i + 1) % poly.length], y0, y1, c, { ...o, uo: o.uo ?? rng.i(0, 15), vo }); }
  }
  /** round / curved walls with smooth normals and continuous bays */
  function drum(mat, poly, y0, y1, c, o = {}) {
    const N = poly.length, nr = poly.map((p, i) => { const a = poly[(i + N - 1) % N], b = poly[(i + 1) % N], x = b[1] - a[1], z = -(b[0] - a[0]), l = Math.hypot(x, z); return [x / l, z / l]; });
    let u = 0; const vo = rng.i(0, 15); for (let i = N - 1; i >= 0; i--) { const j = (i + 1) % N, L = Math.hypot(poly[j][0] - poly[i][0], poly[j][1] - poly[i][1]), n = o.per ?? L / TILE4[mat][0]; edgeWall(mat, poly[i], poly[j], y0, y1, c, { ...o, n, uo: u, vo, smoothN: [nr[i], nr[j]] }); u += n; }
  }
  /** horizontal band following a polyline: cornice, slab, balcony */
  function ledge(line, out, y, th, c, { closed = true, rail = null, mat = 'solid', soffit = true, start = 0 } = {}) {
    const o = offsetPoly(line, out, closed), q = start ? offsetPoly(line, start, closed) : line, n = closed ? line.length : line.length - 1, g = geo(mat), y1 = y + th;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % line.length, a = o[i], b = o[j], ia = q[i], ib = q[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) continue;
      const nn = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L];
      g.quad([b[0], y, b[1]], [a[0], y, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], nn, [0, 0, L / 5, th / 5], c);
      g.quad([b[0], y1, b[1]], [a[0], y1, a[1]], [ia[0], y1, ia[1]], [ib[0], y1, ib[1]], [0, 1, 0], [0, 0, 1, 0.2], c);
      if (soffit) g.quad([ib[0], y, ib[1]], [ia[0], y, ia[1]], [a[0], y, a[1]], [b[0], y, b[1]], [0, -1, 0], [0, 0, 1, 0.2], mul(c, 0.85));
      if (rail) geo('rail').quad([b[0], y1, b[1]], [a[0], y1, a[1]], [a[0], y1 + 1, a[1]], [b[0], y1 + 1, b[1]], nn, [0, 0, Math.max(1, Math.round(L / 1.2)), 1], rail);
    }
    if (!closed) for (const [e, i] of [[0, 1], [line.length - 1, -1]]) {
      const a = o[e], b = q[e], dx = line[e][0] - line[e + i][0], dz = line[e][1] - line[e + i][1], l = Math.hypot(dx, dz), nn = [dx / l, 0, dz / l], [p, r] = i === 1 ? [a, b] : [b, a];
      g.quad([p[0], y, p[1]], [r[0], y, r[1]], [r[0], y1, r[1]], [p[0], y1, p[1]], nn, [0, 0, 1, 0.1], c);
      if (rail) geo('rail').quad([p[0], y1, p[1]], [r[0], y1, r[1]], [r[0], y1 + 1, r[1]], [p[0], y1 + 1, p[1]], nn, [0, 0, 1, 1], rail);
    }
  }
  function box(cx, y0, cz, w, h, d, c, { rot = 0, mat = 'solid', bottom = false } = {}) {
    const g = geo(mat), C = Math.cos(rot), S = Math.sin(rot), T = (x, z) => [cx + x * C + z * S, cz - x * S + z * C], a = T(-w / 2, -d / 2), b = T(w / 2, -d / 2), e = T(w / 2, d / 2), f = T(-w / 2, d / 2), P = [a, b, e, f], y1 = y0 + h;
    for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; g.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], [(q[1] - p[1]) / L, 0, -(q[0] - p[0]) / L], [0, 0, L / 5, h / 5], c); }
    g.quad([f[0], y1, f[1]], [e[0], y1, e[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, 1, 0], [0, 0, w / 5, d / 5], c);
    if (bottom) g.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [e[0], y0, e[1]], [f[0], y0, f[1]], [0, -1, 0], [0, 0, w / 5, d / 5], c);
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
  function beam(a, b, w, h, c, mat = 'solid') { // square bar between two points
    _a.set(...a); _b.set(...b); _d.subVectors(_b, _a).normalize(); _s.set(0, 1, 0); if (Math.abs(_d.y) > 0.98) _s.set(1, 0, 0); _s.cross(_d).normalize(); _t.crossVectors(_d, _s);
    const g = geo(mat), P = (o, i, j) => [o.x + _s.x * i * w / 2 + _t.x * j * h / 2, o.y + _s.y * i * w / 2 + _t.y * j * h / 2, o.z + _s.z * i * w / 2 + _t.z * j * h / 2], K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) { const p = K[k], q = K[(k + 1) % 4], n = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; g.quad(P(_a, ...p), P(_a, ...q), P(_b, ...q), P(_b, ...p), [_s.x * n[0] + _t.x * n[1], _s.y * n[0] + _t.y * n[1], _s.z * n[0] + _t.z * n[1]], [0, 0, 1, 1], c); }
  }
  function sign(n, cx, cy, cz, w, h, nx, nz) {  // facing (nx,nz)
    const rx = nz, rz = -nx, u = (n % 2) * 0.5, v = 1 - ((n >> 1) + 1) / 16;
    geo('sign').quad([cx - rx * w / 2, cy - h / 2, cz - rz * w / 2], [cx + rx * w / 2, cy - h / 2, cz + rz * w / 2], [cx + rx * w / 2, cy + h / 2, cz + rz * w / 2], [cx - rx * w / 2, cy + h / 2, cz - rz * w / 2], [nx, 0, nz], [u + 0.002, v + 0.001, u + 0.498, v + 0.0615], WHITE);
  }

  /* ------------------------------------------------------ building kit */
  const C = { sand: col(PAL.sand), ink: col(PAL.ink), coral: col(PAL.coral), white: col(PAL.white), clay: col(PAL.clay), teal: col(PAL.teal), conc: col(PAL.concrete), metal: col('#8d8f8c'), dark: col('#3a3d40'), bronze: col('#7c6550'), wood: col('#8b6f54') };
  function parapet(poly, y, c, h = 1.0, roofC = col('#b3a896')) {
    const o = offsetPoly(poly, 0.18), q = offsetPoly(poly, -0.3); walls('plain', o, y - 0.35, y + h, c, {}); 
    ledge(q, 0.48, y + h - 0.001, 0.001, c, { soffit: false, mat: 'plain' });
    walls('plain', q.slice().reverse(), y, y + h, mul(c, 0.86), {}); cap('roof', poly, y + 0.02, 6, roofC);
    cap('plain', o, y - 0.35, 5, mul(c, 0.7), true);
  }
  function clutter(x0, z0, x1, z1, y, n) {
    const w = x1 - x0, d = z1 - z0; if (w < 5 || d < 5) return;
    const sx = x0 + w * rng.r(0.25, 0.75), sz = z0 + d * rng.r(0.25, 0.75); box(sx, y, sz, Math.min(5, w * 0.4), 2.8, Math.min(3.6, d * 0.4), C.conc, { mat: 'plain' });
    for (let i = 0; i < n; i++) { const x = rng.r(x0 + 1.6, x1 - 1.6), z = rng.r(z0 + 1.6, z1 - 1.6); if (Math.abs(x - sx) < 4 && Math.abs(z - sz) < 3.4) continue; const s = rng.r(0.9, 1.7); box(x, y + 0.25, z, s * 1.3, s, s, col('#b8b6ae')); flat('solid', x - s * 0.35, z - s * 0.35, x + s * 0.35, z + s * 0.35, y + 0.27 + s, 4, C.dark); }
    if (rng() < 0.4) { const x = rng.r(x0 + 2, x1 - 2), z = rng.r(z0 + 2, z1 - 2); beam([x, y, z], [x, y + rng.r(4, 7), z], 0.09, 0.09, C.metal); beam([x - 0.8, y + 3.6, z], [x + 0.8, y + 3.6, z], 0.06, 0.06, C.metal); }
  }
  /** ground floor with shopfronts on chosen edges + signs + awnings */
  function shopFloor(poly, faces, y0, c, h = 4.4, { awn = 0.6, signs = 0.7, plainMat = 'plain' } = {}) {
    for (let e = 0; e < poly.length; e++) {
      const a = poly[e], b = poly[(e + 1) % poly.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), street = faces.includes(e); if (L < 0.01) continue;
      if (!street || L < 3) { edgeWall(plainMat, a, b, y0, y0 + h, c, { base: 0.72 }); continue; }
      const bays = Math.max(1, Math.round(L / 4)), uo = rng.i(0, 3); edgeWall('shop', a, b, y0, y0 + h, c, { uo, n: bays, base: 0.8 });
      const nx = dz / L, nz = -dx / L, bw = L / bays;
      for (let k = 0; k < bays; k += 1) {
        const t = (k + 0.5) / bays, x = a[0] + dx * t, z = a[1] + dz * t;
        const signed = rng() < signs, sn = signed ? SHOPSIGN[rng.i(0, SHOPSIGN.length - 1)] : -1, shade_ = rng() < awn ? rng.pick(AWN) : null;
        fronts.push({ id: SK.id, x, z, nx, nz, bw, y0, h, sn, shade: shade_, door: -1 });
      }
    }
  }
  const AWN = ['#2f6f74', '#b98a4e', '#5b6f54', '#8c5a44', '#3b4a55'].map(col);
  const shades = [];      // where to stand out of the rain
  function awning(x, z, nx, nz, w, y, c) {
    shades.push({ x, z, h: Math.atan2(nx, nz), w });
    const n = 5, rx = nz, rz = -nx, o = 1.7, dr = 0.75, g = geo('solid'), l = Math.hypot(o, dr), N = [nx * dr / l, o / l, nz * dr / l], N2 = N.map((v) => -v);
    g.quad([x + rx * w / 2 + nx * o, y - dr, z + rz * w / 2 + nz * o], [x - rx * w / 2 + nx * o, y - dr, z - rz * w / 2 + nz * o], [x - rx * w / 2, y, z - rz * w / 2], [x + rx * w / 2, y, z + rz * w / 2], N2, [0, 0, 1, 1], mul(c, 0.8));
    for (let i = 0; i < n; i++) {
      const p = -w / 2 + w * i / n, q = p + w / n, k = i % 2 ? c : C.white;
      const A = [x + rx * p + nx * o, y - dr, z + rz * p + nz * o], B = [x + rx * q + nx * o, y - dr, z + rz * q + nz * o], D = [x + rx * q + nx * 0.05, y, z + rz * q + nz * 0.05], E = [x + rx * p + nx * 0.05, y, z + rz * p + nz * 0.05];
      g.quad(A, B, D, E, N, [0, 0, 1, 1], k);
      const A2 = [A[0], y - dr - 0.22, A[2]], B2 = [B[0], y - dr - 0.22, B[2]]; g.quad(A2, B2, B, A, [nx, 0, nz], [0, 0, 1, 1], k);
    }
  }
  const doors = [], fronts = [];
  /** each door takes the closest real shopfront to its spot: facing the same way, on a clear pavement by a road, no tree in front */
  function fitShops() {
    const trees = [...(inst.treeT || []), ...(inst.palmT || [])];
    DOORS.forEach((D, n) => {
      if (D.site) { doors.push({ id: D.id, kind: D.kind, name: D.name, ...sites[D.site].door }); return; }
      let best = null, bd = 1e9;
      for (const b of fronts) {
        if (b.door >= 0 || b.bw < 3.6 || D.out[0] * b.nx + D.out[1] * b.nz < 0.9) continue;
        const d = Math.hypot(b.x - D.at[0], b.z - D.at[1]); if (d >= bd) continue;
        if (resolveCircle(b.x + b.nx * 1.1, b.z + b.nz * 1.1, 0.5).hit || resolveCircle(b.x + b.nx * 2.2, b.z + b.nz * 2.2, 0.5).hit) continue;
        if (![3, 4, 5, 6, 7].some((r) => surfaceAt(b.x + b.nx * r, b.z + b.nz * r) === 'asphalt')) continue;
        if (trees.some(([x, , z]) => Math.hypot(x - b.x - b.nx * 2.5, z - b.z - b.nz * 2.5) < 3)) continue;
        best = b; bd = d;
      }
      if (best) { best.door = n; doorway(n, best.x, best.z, best.nx, best.nz); }
    });
    for (const b of fronts) {
      if (b.door >= 0) continue;
      if (b.sn >= 0) sign(b.sn, b.x + b.nx * 0.09, b.y0 + b.h * 0.84, b.z + b.nz * 0.09, Math.min(b.bw - 0.7, 3.4), 0.72, b.nx, b.nz);
      if (b.shade) tag({ ...SK, id: b.id }), awning(b.x, b.z, b.nx, b.nz, b.bw - 0.5, b.y0 + b.h * 0.755, b.shade);
    }
  }
  /** a door you can see from across the street: deep frame, painted leaf, lit fanlight, its own sign and two lamps */
  function doorway(n, x, z, nx, nz) {
    const D = DOORS[n], rot = Math.atan2(nx, nz), rx = nz, rz = -nx, leaf = col(D.leaf), trim = col('#efe6d6'), y = KERB;
    const at = (side, out, y0, w, h, d, c, mat = 'solid') => box(x + rx * side + nx * out, y0, z + rz * side + nz * out, w, h, d, c, { rot, mat, bottom: true });
    for (const s of [-1.12, 1.12]) at(s, 0.14, y, 0.3, 3.0, 0.3, trim);
    at(0, 0.16, 3.05, 2.8, 0.28, 0.34, trim); at(0, 0.05, y, 1.96, 3.0, 0.1, C.dark);
    for (const s of [-0.46, 0.46]) { at(s, 0.12, y + 0.06, 0.88, 2.35, 0.08, leaf); at(s, 0.165, y + 1.25, 0.56, 0.9, 0.02, C.ink); at(s, 0.165, y + 0.25, 0.56, 0.7, 0.02, mul(leaf, 0.7)); at(s * 0.2, 0.2, y + 1.0, 0.05, 0.34, 0.06, col('#d8b878')); }
    at(0, 0.11, 2.52, 1.84, 0.42, 0.06, [1, 1, 1], 'glow');
    at(0, 0.34, 0, 2.6, 0.13, 0.7, C.conc);
    for (const s of [-1.45, 1.45]) { at(s, 0.14, 2.35, 0.18, 0.36, 0.18, [1, 1, 1], 'glow'); at(s, 0.14, 2.72, 0.26, 0.08, 0.26, C.ink); }
    at(0, 0.2, 3.38, 3.5, 0.86, 0.14, col(D.bg));
    const g = geo('doorsign'), v1 = 1 - n / 8, v0 = v1 - 0.125, hw = 1.68, p = (s, yy) => [x + rx * s + nx * 0.285, yy, z + rz * s + nz * 0.285];
    g.quad(p(-hw, 3.41), p(hw, 3.41), p(hw, 4.21), p(-hw, 4.21), [nx, 0, nz], [0.002, v0 + 0.004, 0.998, v1 - 0.004], [1, 1, 1]);
    doors.push({ id: D.id, kind: D.kind, name: D.name, x: x + nx * 1.1, z: z + nz * 1.1, h: rot });
  }
  function fins(poly, y0, y1, bay, out, c, w = 0.16) {
    for (let e = 0; e < poly.length; e++) {
      const a = poly[e], b = poly[(e + 1) % poly.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < bay) continue;
      const n = Math.max(1, Math.round(L / bay)), nx = dz / L, nz = -dx / L; for (let k = 0; k <= n; k++) { const X = a[0] + dx * k / n, Z = a[1] + dz * k / n, tx = nz * w / 2, tz = -nx * w / 2, g = geo('solid'), A = [X - tx, Z - tz], B = [X - tx + nx * out, Z - tz + nz * out], D = [X + tx + nx * out, Z + tz + nz * out], E = [X + tx, Z + tz], f = (p, q, m) => g.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], m, [0, 0, 1, 1], c); f(B, D, [nx, 0, nz]); f(D, E, [nz, 0, -nx]); f(A, B, [-nz, 0, nx]); }
    }
  }

  const FL = { brick: 3.5, metal: 3.8, glass: 3.8, punch: 3.5, band: 3.6, old: 3.4, hotel: 3.2 };
  function tower(x0, z0, x1, z1, H, type, faces = [0, 1, 2, 3]) {
    const w = x1 - x0, d = z1 - z0, bk = type === 1 && rng() < 0.55 || type === 3 && rng() < 0.6, stone = bk ? 'brick' : 'punch', st = col(rng.pick(bk ? ['#a5735c', '#96604e', '#c2a58c', '#b39c88', '#8d6f62'] : PAL.stones)), gl = col(rng.pick(PAL.glassy)), skin = type === 0 && rng() < 0.45 ? 'metal' : 'glass';
    if (bk) dress(st[0] > 0.42 ? [7] : [6, 7], [0, 1, 5]); else dress([5, 5, 4, 1], [0, 1, 5, 2]);
    lot(x0, z0, x1, z1, type === 4 ? null : 'tower' + type, type === 4);
    const pod = rectPoly(x0, z0, x1, z1), ph = 5; occ.push([x0, z0, x1, z1, 14], [x0 + 3, z0 + 3, x1 - 3, z1 - 3, H]); shade(pod, 2.4); shopFloor(pod, faces, KERB, st, ph, { awn: 0.12, signs: 0.35 });
    const pf = rng.i(1, 3), pm = type === 1 ? stone : 'band', py = ph + pf * FL[pm]; ledge(pod, 0.35, ph - 0.2, 0.5, mul(st, 1.08)); walls(pm, pod, ph, py, st, { floors: pf }); parapet(pod, py, st, 1.1);
    const ins = Math.min(w, d) * 0.1 + 1, X0 = x0 + ins, Z0 = z0 + ins, X1 = x1 - ins, Z1 = z1 - ins; clutter(x0 + 0.6, z0 + 0.6, X0 + 1, z1 - 1, py, 2);
    let y = py;
    if (type === 4) {                                    // The Calder Lantern: tapering glass shaft, bronze ribs, lit lantern
      let a = [X0 + 1, Z0 + 1, X1 - 1, Z1 - 1]; const parts = [0.46, 0.3, 0.24], tot = H - 26 - y; for (let k = 0; k < 3; k++) { const f = Math.round(tot * parts[k] / 3.8), y1 = y + f * 3.8, P1 = roundPoly(...a, Math.min(a[2] - a[0], a[3] - a[1]) * 0.24, 1); tier(a, y, y1); walls('glass', P1, y, y1, WHITE, { floors: f }); fins(P1, y, y1 + 4, 3, 0.7, C.bronze, 0.22); parapet(P1, y1, C.white, 1); ledge(P1, 0.9, y1 + 3.6, 0.5, C.bronze, { start: -0.1 }); y = y1; const s = Math.min(a[2] - a[0], a[3] - a[1]) * 0.12; a = [a[0] + s, a[1] + s, a[2] - s, a[3] - s]; }
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, r = Math.min(a[2] - a[0], a[3] - a[1]) * 0.42, O = (q) => Array.from({ length: 8 }, (_, i) => [mx + Math.cos((i + 0.5) / 8 * TAU) * q, mz + Math.sin((i + 0.5) / 8 * TAU) * q]);
      walls('glow', O(r * 0.72), y, y + 19, WHITE); cap('roof', O(r * 0.72), y + 19, 6, C.bronze); fins(O(r), y, y + 20, 2.4, 0.6, C.bronze, 0.3); for (let k = 0; k < 4; k++) ledge(O(r), 0.7, y + 1 + k * 6, 0.4, C.bronze, { start: -0.3 }); cone(mx, mz, r + 1.2, y + 20, y + 32, C.teal, 8, 'solid'); beam([mx, y + 31, mz], [mx, y + 48, mz], 0.45, 0.45, C.bronze);
    } else if (type === 0) {                                    // chamfered curtain wall, setback, open crown
      const ch = Math.min(w, d) * 0.12, P1 = roundPoly(X0, Z0, X1, Z1, ch, 1), f1 = Math.round((H - y) * rng.r(0.6, 0.78) / 3.8), y1 = y + f1 * 3.8; tier([X0, Z0, X1, Z1], y, y1); walls(skin, P1, y, y1, gl, { floors: f1 }); fins(P1, y, y1 + 1.4, 6, 0.42, skin === 'metal' ? C.bronze : C.white); parapet(P1, y1, C.white, 1);
      const P2 = roundPoly(X0 + 3, Z0 + 3, X1 - 3, Z1 - 3, ch, 1), f2 = Math.max(3, Math.round((H - y1) / 3.8)), y2 = y1 + f2 * 3.8; tier([X0 + 3, Z0 + 3, X1 - 3, Z1 - 3], y1, y2); walls(skin, P2, y1, y2, gl, { floors: f2 }); fins(P2, y1, y2 + 5, 3, 0.35, C.white, 0.14); parapet(P2, y2, C.white, 1);
      ledge(P2, 0.5, y2 + 4.6, 0.4, C.white, { start: -0.1 }); clutter(X0 + 5, Z0 + 5, X1 - 5, Z1 - 5, y2, 4); const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, mh = H * 0.13; beam([mx, y2, mz], [mx, y2 + mh, mz], 0.7, 0.7, C.white); beam([mx, y2 + mh, mz], [mx, y2 + mh * 1.6, mz], 0.22, 0.22, C.metal);
    } else if (type === 1) {                             // stepped stone tower
      let a = [X0, Z0, X1, Z1]; const steps = H > 90 ? 3 : 2, tot = H - y; for (let k = 0; k < steps; k++) {
        const f = Math.round(tot * [[0.62, 0.38], [0.52, 0.29, 0.19]][steps - 2][k] / 3.5), P1 = rectPoly(...a), y1 = y + f * 3.5; tier(a, y, y1); walls(stone, P1, y, y1, st, { floors: f });
        for (const [cx, cz] of P1) box(cx, y, cz, 1.7, y1 - y + 1.6, 1.7, mul(st, 1.06), { mat: 'plain' }); // corner piers
        for (let q = y + 8 * 3.5; q < y1 - 6; q += 8 * 3.5) ledge(P1, 0.4, q - 0.2, 0.45, mul(st, 1.1)); parapet(P1, y1, mul(st, 1.06), 1.2); ledge(P1, 0.75, y1 - 0.9, 0.5, mul(st, 1.1)); y = y1; const s = Math.min(a[2] - a[0], a[3] - a[1]) * 0.13; clutter(a[0] + 1, a[1] + 1, a[2] - 1, a[3] - 1, y, k === steps - 1 ? 5 : 0); a = [a[0] + s, a[1] + s, a[2] - s, a[3] - s];
      }
    } else if (type === 2) {                             // rounded ribbon tower with sun-shade ledges
      const r = Math.min(X1 - X0, Z1 - Z0) * 0.32, P1 = roundPoly(X0, Z0, X1, Z1, r, 5), f = Math.round((H - y) / 3.6), y1 = y + f * 3.6; tier([X0, Z0, X1, Z1], y, y1); drum('band', P1, y, y1, st, { floors: f }); for (let k = 1; k <= f; k += H > 80 ? 2 : 1) ledge(P1, 0.62, y + k * 3.6 - 0.75, 0.22, mul(st, 1.12)); parapet(P1, y1, st, 1.1);
      const P2 = roundPoly(X0 + 4, Z0 + 4, X1 - 4, Z1 - 4, Math.max(1, r - 3), 4); drum('band', P2, y1, y1 + 3.6, st, { floors: 1 }); parapet(P2, y1 + 3.6, st, 0.7); clutter(X0 + 6, Z0 + 6, X1 - 6, Z1 - 6, y1 + 3.6, 4);
    } else {                                             // two slipped slabs with a glazed notch
      const along = w > d, m = along ? (X0 + X1) / 2 : (Z0 + Z1) / 2, s = 1.5, A = along ? [X0, Z0, m - s, Z1 - 3] : [X0, Z0, X1 - 3, m - s], B2 = along ? [m + s, Z0 + 3, X1, Z1] : [X0 + 3, m + s, X1, Z1], core = along ? [m - s, Z0 + 5, m + s, Z1 - 5] : [X0 + 5, m - s, X1 - 5, m + s];
      [[A, H, 'glass', gl], [B2, H * 0.8, stone, st], [core, H * 0.86, 'glass', mul(gl, 0.8)]].forEach(([R, h, mt, c], k) => { const f = Math.round((h - py) / FL[mt]), P1 = rectPoly(...R), y1 = py + f * FL[mt]; tier(R, py, y1); walls(mt, P1, py, y1, c, { floors: f }); parapet(P1, y1, k === 1 ? st : C.white, 1.2); if (k === 0) fins(P1, py, y1 + 2.2, 3, 0.5, C.bronze, 0.14); if (k === 1) for (let q = py + 14; q < y1 - 4; q += 14) ledge(P1, 0.35, q - 0.2, 0.4, mul(st, 1.1)); if (k < 2) clutter(R[0] + 1, R[1] + 1, R[2] - 1, R[3] - 1, y1, 4); });
    }
  }

  /** attached town house; street = edge index facing the street */
  function house(x0, z0, x1, z1, floors, street, sides, shop) {
    const c = col(rng.pick(PAL.pastels)), P = (dress([0, 1, 1, 2, 2, 2, 3], [0, 0, 1, 5]), rectPoly(x0, z0, x1, z1)), y1 = 4.2 + (floors - 1) * 3.4, back = (street + 2) % 4; lot(x0, z0, x1, z1, 'house'); occ.push([x0, z0, x1, z1, y1 + 1]); { const a = P[street], b = P[(street + 1) % 4], g = geo('ao'), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l * 1.7, nz = -(b[0] - a[0]) / l * 1.7, y = KERB + 0.014; g.quad([b[0] + nx, y, b[1] + nz], [a[0] + nx, y, a[1] + nz], [a[0], y, a[1]], [b[0], y, b[1]], [0, 1, 0], [0.2, 0.01, 0.3, 0.99], WHITE); }
    const mats = [0, 1, 2, 3].map((e) => (e === street || e === back || sides.includes(e) ? 'old' : 'plain'));
    if (shop) shopFloor(P, [street, ...sides], KERB, c, 4.2, { awn: 0.65, signs: 0.8 }); else walls(mats, P, KERB, 4.2, c, { floors: 1, base: 0.78 });
    walls(mats, P, 4.2, y1, c, { floors: floors - 1 });
    const trim = mul(C.white, 0.98); const a = P[street], b = P[(street + 1) % 4], edge = sides.length ? P : [a, b], shut = { closed: !!sides.length }; ledge(edge, 0.16, 4.02, 0.26, trim, shut);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = dz, nz = -dx;
    if (rng() < 0.55) for (let f = 1; f < floors; f++) { const n = Math.max(1, Math.round(L / 3.2)), k = rng.i(0, n - 1), m = rng() < 0.3 ? n : 1, s = m === n ? 0.5 : (k + 0.12) * L / n, e = m === n ? L - 0.5 : (k + 0.88) * L / n; ledge([[a[0] + dx * s, a[1] + dz * s], [a[0] + dx * e, a[1] + dz * e]], 1.0, 4.2 + (f - 1) * 3.4 + 0.42, 0.13, trim, { closed: false, rail: col('#454b4c') }); }
    if (rng() < 0.5) {                                   // hipped clay roof
      const e = offsetPoly(P, 0.55), h = Math.min(x1 - x0, z1 - z0) * 0.24, g = geo('tile'), rc = mul(C.clay, rng.r(0.85, 1.25)); ledge(P, 0.55, y1 - 0.14, 0.14, trim);
      const lx = x1 - x0 > z1 - z0, in2 = Math.min(x1 - x0, z1 - z0) / 2, R1 = lx ? [x0 + in2, (z0 + z1) / 2] : [(x0 + x1) / 2, z0 + in2], R2 = lx ? [x1 - in2, (z0 + z1) / 2] : [(x0 + x1) / 2, z1 - in2];
      const T = lx ? [[R1, R2], [R2, R2], [R2, R1], [R1, R1]] : [[R1, R1], [R1, R2], [R2, R2], [R2, R1]];
      for (let i = 0; i < 4; i++) { const p = e[i], q = e[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], run = in2 + 0.55, sl = Math.hypot(run, h), N = [n[0] * h / sl, run / sl, n[1] * h / sl], [t0, t1] = T[i], uu = (p2) => ((p2[0] - q[0]) * -(q[0] - p[0]) + (p2[1] - q[1]) * -(q[1] - p[1])) / l / 3; const s = g.v(q[0], y1, q[1], ...N, 0, 0, rc); g.v(p[0], y1, p[1], ...N, l / 3, 0, rc); g.v(t0[0], y1 + h, t0[1], ...N, uu(t0), sl / 3, rc); g.v(t1[0], y1 + h, t1[1], ...N, uu(t1), sl / 3, rc); g.i.push(s, s + 1, s + 2, s, s + 2, s + 3); }
    } else { parapet(P, y1, mul(c, 1.04), rng.r(0.7, 1.5)); ledge(edge, 0.42, y1 - 0.5, 0.3, trim, shut); clutter(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y1, 2); }
    if (rng() < 0.6) box(lerp(x0, x1, rng.r(0.25, 0.75)), y1, lerp(z0, z1, 0.3), 0.8, 3.2, 0.8, mul(c, 0.85), { mat: 'plain' });
  }

  function midrise(x0, z0, x1, z1, floors, faces, shop) {
    const type = rng.pick(['punch', 'band', 'hotel', 'brick']), sk = dress(type === 'brick' ? [6, 7, 7] : type === 'punch' ? [5, 1, 2] : type === 'band' ? [4, 0, 1] : [0, 1, 1], type === 'hotel' ? [0, 5, 3] : [0, 1, 2, 5]), c = col(rng.pick(type === 'brick' ? ['#a87760', '#9c6a58', '#c6ab92', '#b7a08c'] : type === 'punch' ? PAL.stones : PAL.hotels)), P = rectPoly(x0, z0, x1, z1), fh = FL[type], y1 = 4.4 + floors * fh; lot(x0, z0, x1, z1, type); shade(P); occ.push([x0, z0, x1, z1, y1 + 1]);
    if (shop) shopFloor(P, faces, KERB, c, 4.4, { awn: 0.3, signs: 0.5 }); else walls('old', P, KERB, 4.4, c, { floors: 1, base: 0.78 });
    ledge(P, 0.3, 4.2, 0.35, mul(c, 1.08)); walls(type, P, 4.4, y1, c, { floors }); parapet(P, y1, c, 1.1); ledge(P, 0.45, y1 - 0.5, 0.35, mul(c, 1.08));
    if (type === 'hotel') for (const e of faces.slice(0, 2)) { const a = P[e], b = P[(e + 1) % 4], q = [[lerp(a[0], b[0], 0.06), lerp(a[1], b[1], 0.06)], [lerp(a[0], b[0], 0.94), lerp(a[1], b[1], 0.94)]]; for (let f = 0; f < floors; f++) ledge(q, 1.25, 4.4 + f * fh - (f ? 0.14 : 0), 0.16, C.white, { closed: false, rail: C.white }); }
    if (floors > 5) { const s = 3.5, Q = rectPoly(x0 + s, z0 + s, x1 - s, z1 - s); if (x1 - x0 > 14 && z1 - z0 > 14 && rng() < 0.6) { walls(type, Q, y1, y1 + fh, c, { floors: 1 }); parapet(Q, y1 + fh, c, 0.7); clutter(x0 + s + 1, z0 + s + 1, x1 - s - 1, z1 - s - 1, y1 + fh, 3); return; } }
    clutter(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y1, 5);
  }

  /** run a builder for its use of the random stream only: whatever it put up is taken away again */
  function unbuilt(f) {
    const was = {}; for (const k in G) was[k] = [G[k].p.length / 3, G[k].i.length]; const n = boxes.length, o = occ.length, r = fronts.length, li = {}; for (const k in inst) li[k] = inst[k].length;
    f(); for (const k in G) { const [v, i] = was[k] || [0, 0], g = G[k]; g.p.length = v * 3; g.n.length = v * 3; g.u.length = v * 2; g.c.length = v * 3; g.t.length = v; g.i.length = i; }
    for (let k = n; k < boxes.length; k++) boxes[k].dead = true; occ.length = o; fronts.length = r; while (blds.length && blds[blds.length - 1].parts[0].box.dead) blds.pop(); for (const k in inst) inst[k].length = li[k] || 0;
  }
  /** clear street furniture, trees and their colliders from a rectangle. Instances are sunk, not removed, because props remember their numbers */
  function clearSite(x0, z0, x1, z1) {
    const inside = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
    for (const k in inst) for (const e of inst[k]) if (inside(e[0], e[2])) { e[1] = -60; e[4] = 0.01; }
    for (const b of boxes) if (b.hx < 1.2 && b.hz < 1.2 && inside(b.cx, b.cz)) b.dead = true;
    for (let k = props.length - 1; k >= 0; k--) if (inside(props[k].x, props[k].z)) props.splice(k, 1);
    for (const n of ['ao', 'soil']) { const g = G[n]; if (g) g.i = g.i.filter((_, q) => { const v = g.i[q - q % 3]; return !inside(g.p[v * 3], g.p[v * 3 + 2]); }); }
  }
  let hotelN = 0, stationLot = null; const floorsAt = [];      // raised floors: [x0, z0, x1, z1, height, surface]
  function hotel(x0, z0, x1, z1, floors) {               // faces the sea (+z)
    dress([0, 1], [0, 5, 3]); const c = col(PAL.hotels[hotelN % PAL.hotels.length]), trim = mul(C.white, 1.02), kind = hotelN % 3, r = kind === 0 ? 6 : 0; lot(x0, z0, x1, z1, 'hotel'); const fh = 3.2, y0 = 5.2, y1 = y0 + floors * fh; occ.push([x0, z0, x1, z1, y1 + 2]);
    const P = r ? roundPoly(x0, z0, x1, z1, r, 5, [0, 0, 1, 1]) : rectPoly(x0, z0, x1, z1), base = rectPoly(x0, z0, x1, z1); shade(base, 3.2);
    shopFloor(base, [0, 1, 2, 3], KERB, c, y0, { awn: 0, signs: 0 }); if (r) cap('roof', base, y0 + 0.01, 6, c);
    ledge(base, 2.4, y0 - 0.45, 0.45, trim, {}); for (let k = 0; k <= 4; k++) box(lerp(x0 + 1, x1 - 1, k / 4), KERB, z1 + 2, 0.45, y0 - 0.45, 0.45, trim);
    if (r) drum('hotel', P, y0, y1, c, { floors }); else walls('hotel', P, y0, y1, c, { floors });
    const S = P.length, front = r ? P.slice(2, 2 + 12) : [P[2], P[3]];
    if (kind === 2) {                                     // paired balcony stacks with solid piers between
      const n = Math.max(2, Math.round((x1 - x0) / 9)); for (let k = 0; k < n; k++) { const b0 = lerp(x1, x0, (k + 0.1) / n), b1 = lerp(x1, x0, (k + 0.9) / n); for (let f = 0; f < floors; f++) ledge([[b0, z1], [b1, z1]], 1.6, y0 + f * fh - (f ? 0.16 : 0), 0.18, trim, { closed: false, rail: trim }); } for (let k = 0; k <= n; k++) box(lerp(x0, x1, k / n), y0, z1 + 0.35, 1.1, y1 - y0 + 2.2, 0.9, trim, { mat: 'plain' });
    } else for (let f = 0; f < floors; f++) ledge(front, 1.6, y0 + f * fh - (f ? 0.16 : 0), 0.18, trim, { closed: false, rail: kind ? C.white : col('#cfd8d4') });
    if (kind === 1) for (let k = 1; k < 5; k++) box(lerp(x0, x1, k / 5), y0, z1 + 0.8, 0.18, y1 - y0, 1.55, trim);
    parapet(P, y1, trim, 1.1);
    const Q = rectPoly(x0 + 5, z0 + 2, x1 - 5, z1 - 5); walls('hotel', Q, y1, y1 + 3.2, c, { floors: 1 }); ledge(Q, 1.6, y1 + 3.2, 0.3, trim, {}); cap('roof', Q, y1 + 3.5, 6, C.conc); clutter(x0 + 6, z0 + 3, x1 - 6, z1 - 6, y1 + 3.5, 4);
    const n = 12 + hotelN % 4, cx = (x0 + x1) / 2; sign(n, cx, y1 + 5.6, z1 - 5.2, 15, 3.7, 0, 1); box(cx, y1 + 3.5, z1 - 5.5, 15.4, 4.1, 0.4, C.dark); sign(n, cx, y0 - 1.05, z1 + 2.42, 7, 1.0, 0, 1); box(cx, y0 - 1.6, z1 + 2.25, 7.3, 1.2, 0.3, C.dark);
    hotelN++;
  }

  function shed(x0, z0, x1, z1, h, ridgeX, num) {        // gabled warehouse, ridge along x or z
    dress([4], [2, 3]); const c = col(rng.pick(['#b9b5aa', '#7f9a99', '#a99c86', '#9b9c98', '#6f8a8e', '#b3a58f'])), P = rectPoly(x0, z0, x1, z1), w = x1 - x0, d = z1 - z0; lot(x0, z0, x1, z1, 'shed'); shade(P, 2.2); occ.push([x0, z0, x1, z1, h + 2]);
    walls('plain', offsetPoly(P, 0.12), KERB, 1.2, C.conc, { base: 0.75 }); ledge(P, 0.12, 1.199, 0.001, C.conc, { soffit: false }); walls('shed', P, 1.2, h, c, {}); 
    const span = ridgeX ? d : w, bays = Math.max(1, Math.round(span / 18)), rh = 0.17 * span / bays * 1.1, g = geo('shed'), rc = mul(c, 0.82);
    for (let k = 0; k < bays; k++) {
      const a = k / bays, b = (k + 1) / bays, m = (a + b) / 2, s = span / bays / 2, l = Math.hypot(s, rh);
      if (ridgeX) { const za = lerp(z0, z1, a) - (k ? 0 : 0.5), zb = lerp(z0, z1, b) + (k === bays - 1 ? 0.5 : 0), zm = lerp(z0, z1, m), X0 = x0 - 0.5, X1 = x1 + 0.5; g.quad([X0, h, zb], [X1, h, zb], [X1, h + rh, zm], [X0, h + rh, zm], [0, s / l, rh / l], [0, 0, w / 16, l / 16], rc); g.quad([X1, h, za], [X0, h, za], [X0, h + rh, zm], [X1, h + rh, zm], [0, s / l, -rh / l], [0, 0, w / 16, l / 16], rc);
        for (const [x, n] of [[x0, -1], [x1, 1]]) { const i = g.v(x, h, n > 0 ? zb : za, n, 0, 0, 0, 0, c); g.v(x, h, n > 0 ? za : zb, n, 0, 0, l / 8, 0, c); g.v(x, h + rh, zm, n, 0, 0, l / 16, rh / 16, c); g.tri(i, i + 1, i + 2); } }
      else { const xa = lerp(x0, x1, a) - (k ? 0 : 0.5), xb = lerp(x0, x1, b) + (k === bays - 1 ? 0.5 : 0), xm = lerp(x0, x1, m), A = z0 - 0.5, B2 = z1 + 0.5; g.quad([xb, h, B2], [xb, h, A], [xm, h + rh, A], [xm, h + rh, B2], [rh / l, s / l, 0], [0, 0, d / 16, l / 16], rc); g.quad([xa, h, A], [xa, h, B2], [xm, h + rh, B2], [xm, h + rh, A], [-rh / l, s / l, 0], [0, 0, d / 16, l / 16], rc);
        for (const [z, n] of [[z0, -1], [z1, 1]]) { const i = g.v(n > 0 ? xa : xb, h, z, 0, 0, n, 0, 0, c); g.v(n > 0 ? xb : xa, h, z, 0, 0, n, l / 8, 0, c); g.v(xm, h + rh, z, 0, 0, n, l / 16, rh / 16, c); g.tri(i, i + 1, i + 2); } }
    }
    const door = (x, z, rot, L) => { const n = Math.max(1, Math.floor(L / 11)); for (let k = 0; k < n; k++) { const o = (k + 0.5) / n * L - L / 2, X = x + Math.cos(rot) * o, Z = z - Math.sin(rot) * o; box(X, KERB, Z, 5.4, 5.2, 0.3, C.dark, { rot }); box(X, KERB, Z, 4.8, 4.8, 0.46, rng.pick([C.teal, col('#b9ae98'), col('#6d7a78'), col('#a98d5e')]), { rot, mat: 'shed' }); box(X, 5.5, Z + 0, 6.2, 0.15, 2.6, C.metal, { rot }); } };
    door((x0 + x1) / 2, z1, 0, w); door((x0 + x1) / 2, z0, 0, w); door(x0, (z0 + z1) / 2, PI / 2, d); door(x1, (z0 + z1) / 2, PI / 2, d);
    for (const [e, y] of [[0, h - 2.2], [2, h - 2.2]]) { const a = P[e], b = P[(e + 1) % 4], n = e ? 1 : -1; edgeWall('band', [a[0], a[1] + n * 0.05], [b[0], b[1] + n * 0.05], y, y + 1.5, mul(c, 1.05), { floors: 1, n: Math.round(w / 3.2) }); }
    if (num) sign(num, (x0 + x1) / 2, h - 3.2 + 4.0 - 2.9, z1 + 0.12, 8.5, 2.1, 0, 1);
  }

  /* decals: contact shade (left half linear, right half radial) and road damage (2x2 atlas) */
  function shade(P, w = 1.9, y = KERB + 0.014) { const o = offsetPoly(P, w), g = geo('ao'); for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; g.quad([o[j][0], y, o[j][1]], [o[i][0], y, o[i][1]], [P[i][0], y, P[i][1]], [P[j][0], y, P[j][1]], [0, 1, 0], [0.2, 0.01, 0.3, 0.99], WHITE); } }
  function blob(x, z, r, y = KERB + 0.028) { geo('ao').quad([x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [x - r, y, z - r], [0, 1, 0], [0.51, 0.01, 0.99, 0.99], WHITE); }
  /* -------------------------------------------------------- instancing */
  const inst = {}, VARY = new Set(['bench', 'boll', 'loung', 'lamp', 'boat']), put = (k, x, y, z, ry = 0, s = 1, tint = null, rx = 0) => { if (VARY.has(k)) { const v = rng.r(0.8, 1.08); tint = mul(tint || [1, 1, 1], v); tint[2] *= rng.r(0.9, 1.02); if (k !== 'lamp') { s *= rng.r(0.95, 1.06); ry += rng.r(-0.04, 0.04); } } (inst[k] || (inst[k] = [])).push([x, y, z, ry, s, tint, rx]); };
  const palm = (x, z, s = 1, y = null) => { const ry = rng() * TAU, h = s * rng.r(0.8, 1.22), Y = y ?? heightAt(x, z), t = rng.r(0.78, 1.2), ln = rng.r(-0.05, 0.05), b = rng.r(0.8, 1.15); put('palmT', x, Y - 0.05, z, ry, h, [b, b, b], ln); put('palmC', x, Y - 0.05, z, ry, h, [t * rng.r(0.92, 1.3), t, t * 0.9], ln); if (y !== null) blob(x, z, 0.9); post(x, z, 0.3); };
  const tree = (x, z, s = 1) => { const ry = rng() * TAU, k = s * rng.r(0.8, 1.25), t = rng.r(0.75, 1.15); put('treeT', x, KERB, z, ry, k); put('treeC', x, KERB, z, ry, k, [t * rng.r(0.9, 1.2), t, t * 0.9]); post(x, z, 0.28); blob(x, z, 0.9); };
  const lamp = (x, z, h) => { put('lamp', x, KERB, z, h); put('lampG', x, KERB, z, h); props.push({ kind: 'lamp', x, z, box: post(x, z, 0.18), parts: [['lamp', inst.lamp.length - 1], ['lampG', inst.lampG.length - 1]] }); if (z < PROM1) blob(x, z, 0.55); };
  const bench = (x, z, h, y = KERB) => { put('bench', x, y, z, h); props.push({ kind: 'bench', x, z, parts: [['bench', inst.bench.length - 1]], box: vault(Math.abs(Math.sin(h)) > 0.7 ? collider(x - 0.3, z - 0.95, x + 0.3, z + 0.95) : collider(x - 0.95, z - 0.3, x + 0.95, z + 0.3), 0.9) }); };
  const shrub = (x, z, s) => put('shrub', x, KERB, z, rng() * TAU, s * rng.r(0.8, 1.3), [rng.r(0.8, 1.2), rng.r(0.8, 1.1), 0.8]);
  const planter = (x, z, w, d) => { box(x, KERB, z, w, 0.55, d, C.conc, { mat: 'plain' }); vault(collider(x - w / 2, z - d / 2, x + w / 2, z + d / 2), 0.95); const n = Math.max(1, Math.round(Math.max(w, d) / 1.1)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n - 0.5; put('shrub', x + (w > d ? t * w : 0), KERB + 0.4, z + (w > d ? 0 : t * d), rng() * TAU, 0.75 * rng.r(0.8, 1.2), [rng.r(0.8, 1.2), 1, 0.8]); } };

  /* ------------------------------------------------------------ blocks */
  const cell = Array.from({ length: NX }, () => new Array(NZ).fill(null)), blocks = [];
  for (const [i0, j0, i1, j1, kind] of MERGES) { const b = { i0, j0, i1, j1, kind }; blocks.push(b); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) cell[i][j] = b; }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) if (!cell[i][j]) { const d = districtOf(i, j), b = { i0: i, j0: j, i1: i, j1: j, kind: SINGLE[`${i},${j}`] || { Meridian: 'tower', Saltgate: 'old', 'Palmetto Mile': 'strip', Ropeyard: 'shed', 'Upper Calder': 'res', 'Customs Green': 'mix' }[d] }; blocks.push(b); cell[i][j] = b; }
  for (const b of blocks) { b.x0 = XS[b.i0] + hwX(b.i0); b.x1 = XS[b.i1 + 1] - hwX(b.i1 + 1); b.z0 = ZS[b.j0] + hwZ(b.j0); b.z1 = ZS[b.j1 + 1] - hwZ(b.j1 + 1); }

  /* roads */
  const vRoad = (i, j) => j >= 0 && j < NZ && !(i > 0 && i < NX && cell[i - 1][j] === cell[i][j]);
  const hRoad = (i, j) => i >= 0 && i < NX && !(j > 0 && j < NZ && cell[i][j - 1] === cell[i][j]);
  const GUT = 0.08, CH = 0.45;                      // the channel beside every kerb falls this far, over this width, so kerb stones stand 13 cm proud of it
  let roadN = 0;
  const seg = (vert, c, half, a, b) => {
    const h = half - CH, L = b - a, g = geo('road'); tag({ a: L, b: half, w: (roadN++ * 0.618) % 1 });
    if (vert) g.quad([c - h, 0, b], [c + h, 0, b], [c + h, 0, a], [c - h, 0, a], [0, 1, 0], [-h, L, h, 0], WHITE);
    else { const s = g.v(a, 0, c + h, 0, 1, 0, -h, 0, WHITE); g.v(b, 0, c + h, 0, 1, 0, -h, L, WHITE); g.v(b, 0, c - h, 0, 1, 0, h, L, WHITE); g.v(a, 0, c - h, 0, 1, 0, h, 0, WHITE); g.i.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  };
  /** kerb stones and channel along a line of points; the road lies on the outer side */
  function kerb(line, closed, c, w = 0.3) {
    const o = offsetPoly(line, CH, closed), k = offsetPoly(line, -w, closed), n = closed ? line.length : line.length - 1, g = geo('kerb'), q = geo('gutter'); let s = 0; tag({});
    const quad = (G, P, uv, N) => { const i = G.v(...P[0], ...N, ...uv[0], c); for (let j = 1; j < 4; j++) G.v(...P[j], ...N, ...uv[j], c); G.i.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    for (let i = 0; i < n; i++) { const j = (i + 1) % line.length, a = line[i], b = line[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) continue; const N = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L], t = s + L, U = [0, 1, 0];
      quad(g, [[b[0], -GUT, b[1]], [a[0], -GUT, a[1]], [a[0], KERB, a[1]], [b[0], KERB, b[1]]], [[0, t], [0, s], [0, s], [0, t]], N);
      quad(g, [[b[0], KERB, b[1]], [a[0], KERB, a[1]], [k[i][0], KERB, k[i][1]], [k[j][0], KERB, k[j][1]]], [[0, t], [0, s], [w, s], [w, t]], U);
      quad(q, [[o[j][0], 0, o[j][1]], [o[i][0], 0, o[i][1]], [a[0], -GUT, a[1]], [b[0], -GUT, b[1]]], [[CH, t], [CH, s], [0, s], [0, t]], U); s = t; }
  }
  for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) if (vRoad(i, j)) seg(true, XS[i], hwX(i), ZS[j] + hwZ(j), ZS[j + 1] - hwZ(j + 1));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) if (hRoad(i, j)) seg(false, ZS[j], hwZ(j), XS[i] + hwX(i), XS[i + 1] - hwX(i + 1));
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) flat('asph', XS[i] - hwX(i) + (hRoad(i - 1, j) ? 0 : CH), ZS[j] - hwZ(j) + (vRoad(i, j - 1) ? 0 : CH), XS[i] + hwX(i) - (hRoad(i, j) ? 0 : CH), ZS[j] + hwZ(j) - (vRoad(i, j) ? 0 : CH), 0, 14);

  const decal = () => {};
  for (let n = 0; n < 760 * dens; n++) {               // the road shader draws its own damage now; this loop only keeps the random stream, and so the city plan, as it was
    const v = rng() < 0.5, k = rng() < 0.3 ? 3 : rng.i(0, 3), sz = [2.6, 4.5, 1.6, 5.5][k] * rng.r(0.7, 1.3);
    if (v) { const i = rng.i(0, NX), j = rng.i(0, NZ - 1); if (vRoad(i, j)) decal(k, XS[i] + rng.r(-hwX(i) + 2, hwX(i) - 2), rng.r(ZS[j] + 18, ZS[j + 1] - 18), sz, sz * rng.r(0.8, 1.6), k === 0 ? 0 : rng() * TAU, 0.014 + (n % 5) * 0.001); }
    else { const j = rng.i(0, NZ), i = rng.i(0, NX - 1); if (hRoad(i, j)) decal(k, rng.r(XS[i] + 18, XS[i + 1] - 18), ZS[j] + rng.r(-hwZ(j) + 2, hwZ(j) - 2), sz, sz * rng.r(0.8, 1.6), k === 0 ? 0 : rng() * TAU, 0.014 + (n % 5) * 0.001); }
  }
  /* pavements */
  const GRASS = col('#6f7a42'), SOIL = col('#6e5c48');
  const KC = col('#bdb6a9'), WC = col('#c0b7a8'), IC = col('#b8afa1');
  function ring(P0, P1, y, mat, s, c) { const g = geo(mat), n = P0.length, b = g.p.length / 3; for (let i = 0; i < n; i++) { g.v(P0[i][0], y, P0[i][1], 0, 1, 0, P0[i][0] / s, -P0[i][1] / s, c); g.v(P1[i][0], y, P1[i][1], 0, 1, 0, P1[i][0] / s, -P1[i][1] / s, c); } for (let i = 0; i < n; i++) { const a = b + i * 2, d = b + ((i + 1) % n) * 2; g.i.push(a, a + 1, d, d, a + 1, d + 1); } }
  function pavement(b, inner, s, c) {
    const R = 5, o = roundPoly(b.x0, b.z0, b.x1, b.z1, R, 5), k = roundPoly(b.x0 + 0.3, b.z0 + 0.3, b.x1 - 0.3, b.z1 - 0.3, R - 0.3, 5), w = roundPoly(b.x0 + WALK, b.z0 + WALK, b.x1 - WALK, b.z1 - WALK, 0.6, 5);
    rng.i(0, 15); for (let q = 0; q < o.length; q++) rng.i(0, 15); kerb(o, true, KC); tag({}); ring(k, w, KERB, 'pave', 8, WC); cap(inner, w, KERB, s, c);
    const Q = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]], g = geo('asph'), O2 = offsetPoly(o, CH), D4 = [[-1, 0, 0, -1], [0, -1, 1, 0], [1, 0, 0, 1], [0, 1, -1, 0]]; Q.forEach((q, n) => { const V = (x, z) => g.v(x, 0, z, 0, 1, 0, 0, 0, WHITE), s0 = V(q[0], q[1]), [ax, az, bx, bz] = D4[n]; V(q[0] + ax * CH, q[1] + az * CH); for (let i = 0; i <= 5; i++) V(...O2[n * 6 + i]); V(q[0] + bx * CH, q[1] + bz * CH); for (let i = 0; i < 7; i++) g.tri(s0, s0 + 1 + i, s0 + 2 + i); });   // wound to face up, or the corner is a hole
  }
  /* street furniture on a block's pavement */
  function furnish(b, { treeStep = 0, lampStep = 30, usePalm = false } = {}) {
    const m = 1.15, sides = [[b.x0, b.x1, b.z0 + m, 0, 1], [b.x0, b.x1, b.z1 - m, 0, 0], [b.z0, b.z1, b.x0 + m, 1, 1], [b.z0, b.z1, b.x1 - m, 1, 0]];
    for (const [a, e, c, v, lo] of sides) {
      const L = e - a - 24, at = (t) => (v ? [c, t] : [t, c]), h = v ? (lo ? -PI / 2 : PI / 2) : (lo ? PI : 0), nl = Math.max(1, Math.round(L / (lampStep * 1.15) * (mobile ? 0.6 : 1)));
      if (b.j1 === NZ - 1 && !v && !lo) continue;
      for (let k = 0; k < nl; k++) { const [x, z] = at(a + 12 + L * (k + 0.5) / nl + (lo ? 5 : -5)); lamp(x, z, h); }
      if (treeStep) { const n = Math.max(1, Math.round(L / (treeStep * 1.2 / dens))); for (let k = 0; k <= n; k++) { const t = a + 12 + L * k / n, [x, z] = at(t); if (rng() < 0.12) continue; let near = false; for (let q = 0; q < nl; q++) if (Math.abs(a + 12 + L * (q + 0.5) / nl + (lo ? 5 : -5) - t) < 2.2) near = true; if (near) continue; flat('soil', x - 0.75, z - 0.75, x + 0.75, z + 0.75, KERB + 0.012, 8, SOIL); usePalm ? palm(x, z, 0.85, KERB) : tree(x, z, 0.8); } }
    }
  }
  function split(x0, z0, x1, z1, min, gap, out = [], depth = 0) {
    const w = x1 - x0, d = z1 - z0, sx = w > min * 2 + gap, sz = d > min * 2 + gap; if ((!sx && !sz) || (depth > 1 && rng() < 0.25)) { out.push([x0, z0, x1, z1]); return out; }
    const t = rng.r(0.42, 0.58); if (sx && (!sz || w > d * rng.r(0.8, 1.2))) { const m = x0 + w * t; split(x0, z0, m - gap / 2, z1, min, gap, out, depth + 1); split(m + gap / 2, z0, x1, z1, min, gap, out, depth + 1); } else { const m = z0 + d * t; split(x0, z0, x1, m - gap / 2, min, gap, out, depth + 1); split(x0, m + gap / 2, x1, z1, min, gap, out, depth + 1); } return out;
  }

  let tw = 0;
  function oldBlock(b, lo = 2, hi = 5, dep = 12) {
    pavement(b, 'grass', 9, GRASS); b.lawn = true; furnish(b, { treeStep: 17, lampStep: 26 });
    const X0 = b.x0 + WALK, X1 = b.x1 - WALK, Z0 = b.z0 + WALK, Z1 = b.z1 - WALK;
    const run = (a, e, f) => { let t = a; const gapAt = rng.r(a + 15, e - 15); let g = false; while (t < e - 0.1) { let w = rng.r(7.5, 13.5); if (e - t - w < 7) w = e - t; if (w > 15) w /= 2; if (!g && t + w > gapAt && e - t - w > 11) { g = true; f(t, t + w, false, false); t += w + 3.2; continue; } f(t, t + w, t === a, t + w > e - 0.1); t += w; } };
    run(X0, X1, (p, q, s, e) => house(p, Z0, q, Z0 + dep, rng.i(lo, hi), 0, [...(s ? [3] : []), ...(e ? [1] : [])], rng() < 0.6));
    run(X0, X1, (p, q, s, e) => house(p, Z1 - dep, q, Z1, rng.i(lo, hi), 2, [...(s ? [3] : []), ...(e ? [1] : [])], rng() < 0.75));
    if (Z1 - Z0 > dep * 2 + 22) { run(Z0 + dep + 3, Z1 - dep - 3, (p, q) => house(X0, p, X0 + dep, q, rng.i(lo, hi), 3, [], rng() < 0.5)); run(Z0 + dep + 3, Z1 - dep - 3, (p, q) => house(X1 - dep, p, X1, q, rng.i(lo, hi), 1, [], rng() < 0.5)); }
    for (let k = 0; k < 6 * dens; k++) tree(rng.r(X0 + dep + 3, X1 - dep - 3), rng.r(Z0 + dep + 3, Z1 - dep - 3), 0.9);
  }
  for (const b of blocks) {
    const X0 = b.x0 + WALK, X1 = b.x1 - WALK, Z0 = b.z0 + WALK, Z1 = b.z1 - WALK, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (b.kind === 'tower') {
      pavement(b, 'pave', 8, IC); furnish(b, { treeStep: b.i0 === 4 || b.i0 === 5 ? 14 : 19, lampStep: 26, usePalm: b.i0 === 5 && b.j0 > 2 });
      const L = b.i0 === 4 && b.j0 === 3 ? [[X0 + 5, Z0 + 5, X1 - 5, Z1 - 5]] : split(X0 + 0.5, Z0 + 0.5, X1 - 0.5, Z1 - 0.5, 24, 6); const core = 1 - clamp(Math.hypot(cx - 10, cz + 150) / 230, 0, 1);
      L.forEach((r, k) => { let H = lerp(56, 128, core) * rng.r(0.62, 1.28); if (b.i0 === 4 && b.j0 === 3 && k === 0) H = 162; tower(...r, clamp(H, 56, 162), H === 162 ? 4 : [0, 1, 2, 3, 1, 0, 2, 1][tw++ % 8]); });
    } else if (b.kind === 'old') oldBlock(b);
    else if (b.kind === 'mix') {
      pavement(b, 'pave', 8, IC); furnish(b, { treeStep: 15 }); for (const r of split(X0, Z0, X1, Z1, 21, 5)) midrise(...r, rng.i(4, 9), [0, 1, 2, 3], true);
    } else if (b.kind === 'res') {
      if (rng() < 0.3) { oldBlock(b, 2, 4, 13); continue; }
      pavement(b, 'grass', 9, GRASS); b.lawn = true; furnish(b, { treeStep: 16 });
      for (const r of split(X0 + 1, Z0 + 1, X1 - 1, Z1 - 1, 20, 9)) midrise(...r, rng.i(3, b.j0 === 0 ? 7 : 11), [2, 0, 1, 3], rng() < 0.5);
      for (let k = 0; k < 5 * dens; k++) { const x = rng.r(X0 + 2, X1 - 2), z = rng.r(Z0 + 2, Z1 - 2); if (!resolveCircle(x, z, 2.2).hit) tree(x, z, 1); }
    } else if (b.kind === 'strip') {
      pavement(b, 'pave', 8, IC); furnish(b, { treeStep: 18, usePalm: true });
      const mid = Z1 - 26, W = X1 - X0, n = W > 72 ? 2 : W > 60 && rng() < 0.6 ? 2 : 2, g = 7; let x = X0 + 1; const t = rng.r(0.42, 0.58), ws = [(W - 2 - g) * t, (W - 2 - g) * (1 - t)];
      for (let k = 0; k < n; k++) { hotel(x, mid + 1, x + ws[k], Z1 - 6.5, rng.i(6, 12)); for (let q = 0; q < 3; q++) planter(x + ws[k] * (0.2 + 0.3 * q), Z1 - 1.6, 5, 1.2); x += ws[k] + g; }
      palm(X0 + 1 + ws[0] + g / 2, Z1 - 5, 0.9, KERB); palm(X0 + 1 + ws[0] + g / 2, Z1 - 13, 1, KERB);
      for (const r of split(X0, Z0, X1, mid - 7, 19, 4)) { const up = () => midrise(...r, rng.i(3, 6), [0, 1, 3], true); if (b.i0 === 5 && r[0] < X0 + 1 && r[1] < Z0 + 1) { stationLot = r; unbuilt(up); } else up(); }
    } else if (b.kind === 'shed' || b.kind === 'yard') {
      pavement(b, 'asph', 14, WHITE); furnish(b, { lampStep: 34 });
      const L = b.kind === 'yard' ? [[X0 + 2, Z0 + 2, cx - 8, cz - 7], [cx + 8, Z0 + 2, X1 - 2, cz - 16], [X0 + 2, cz + 9, X1 - 40, Z1 - 2]] : split(X0 + 1, Z0 + 1, X1 - 1, Z1 - 1, 27, 9);
      L.forEach((r) => shed(...r, rng.r(8, 12.5), rng() < 0.5, rng() < 0.5 ? rng.pick([2, 10]) : 0));
      if (b.kind === 'yard') for (let k = 0; k < 5; k++) stack(X1 - 26, cz + 14 + k * 11, 0, rng.i(1, 3));
    } else if (b.kind === 'green' || b.kind === 'orchard') {
      pavement(b, 'grass', 9, GRASS); b.lawn = true; furnish(b, { treeStep: 13 });
      const Y = KERB + 0.03, PC = col('#b3a68d'); flat('pave', X0, cz - 2.2, X1, cz + 2.2, Y, 8, PC); for (const x of b.kind === 'green' ? [lerp(X0, X1, 0.25), cx, lerp(X0, X1, 0.75)] : [cx]) { flat('pave', x - 1.8, Z0, x + 1.8, cz - 2.2, Y, 8, PC); flat('pave', x - 1.8, cz + 2.2, x + 1.8, Z1, Y, 8, PC); }
      if (b.kind === 'green') { bandstand(cx, cz - 17); pond(cx + 42, cz + 14, 13); }
      if (b.kind === 'orchard') waterTower(cx + 16, cz - 22);
      const clear = (x, z) => !(b.kind === 'orchard' && Math.hypot(x - cx - 16, z - cz + 22) < 12) && Math.abs(z - cz) > 4 && [0.25, 0.5, 0.75].every((k) => Math.abs(x - lerp(X0, X1, k)) > 3.6) && !(b.kind === 'green' && (Math.hypot(x - cx, z - cz + 17) < 12 || Math.hypot(x - cx - 42, z - cz - 14) < 16));
      for (let k = 0; k < 90 * dens; k++) { const x = rng.r(X0 + 3, X1 - 3), z = rng.r(Z0 + 3, Z1 - 3); if (clear(x, z)) rng() < 0.72 ? tree(x, z, 1.15) : shrub(x, z, 1.2); }
      for (let x = X0 + 10; x < X1 - 6; x += 16) { bench(x, cz - 2.9, 0); bench(x + 7, cz + 2.9, PI); }
    } else if (b.kind === 'plaza') {                      // old quarter square with arcade houses on the north side
      pavement(b, 'prom', 7, col('#bfb5a3')); furnish(b, { treeStep: 12, usePalm: false });
      fountain(cx, cz + 6); for (const [dx, dz] of [[-18, -8], [18, -8], [-18, 20], [18, 20]]) { planter(cx + dx, cz + dz, 6, 2.2); palm(cx + dx * 1.35, cz + dz, 1.05, KERB); bench(cx + dx * 0.62, cz + dz, dx > 0 ? -PI / 2 : PI / 2); }
      let x = X0; while (x < X1 - 6) { const w = Math.min(rng.r(9, 13), X1 - x); house(x, Z0, x + w, Z0 + 12, rng.i(3, 5), 2, x === X0 ? [3] : x + w > X1 - 6 ? [1] : [], true); x += w; } 
    } else if (b.kind === 'court') {                      // downtown plaza
      pavement(b, 'prom', 7, col('#b9b1a4')); furnish(b, { treeStep: 14 });
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const gx = cx + dx * 17, gz = cz + dz * 17; box(gx, KERB, gz, 17, 0.45, 17, C.conc, { mat: 'plain' }); flat('grass', gx - 8, gz - 8, gx + 8, gz + 8, KERB + 0.47, 9, GRASS); collider(gx - 8.5, gz - 8.5, gx + 8.5, gz + 8.5); for (let k = 0; k < 4; k++) put('treeT', gx + (k % 2 ? 4 : -4), 0.5, gz + (k > 1 ? 4 : -4), k, 0.9), put('treeC', gx + (k % 2 ? 4 : -4), 0.5, gz + (k > 1 ? 4 : -4), k, 0.9, [1, 1, 0.9]); }
      for (let k = 0; k < 5; k++) { const a = k * 0.42; box(cx, 1 + k * 2.6, cz, 6.5 - k * 0.9, 2.2, 1.1, k % 2 ? C.bronze : C.teal, { rot: a, bottom: true }); } box(cx, KERB, cz, 5, 1, 5, C.conc, { mat: 'plain' }); collider(cx - 3, cz - 3, cx + 3, cz + 3);
    }
  }
  SK = { layer: 4, trim: 0, a: 0.4, b: 0.6 }; tag(SK);   // walls, planters and quays from here on are plain concrete
  function disc(mat, cx, cz, r, y, c, s = 8, n = 28) { cap(mat, Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cz + Math.sin(i / n * TAU) * r]), y, s, c); }
  function cyl(cx, cz, r, y0, y1, c, mat = 'plain', n = 20) { const P = Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cz + Math.sin(i / n * TAU) * r]); for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], f = (p) => [(p[0] - cx) / r, (p[1] - cz) / r]; edgeWall(mat, a, b, y0, y1, c, { smoothN: [f(a), f(b)] }); } return P; }
  function cone(cx, cz, r, y0, y1, c, n = 8, mat = 'tile') { const g = geo(mat), sl = Math.hypot(r, y1 - y0); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, m = (a + b) / 2, N = [Math.cos(m) * (y1 - y0) / sl, r / sl, Math.sin(m) * (y1 - y0) / sl], s = g.v(cx + Math.cos(b) * r, y0, cz + Math.sin(b) * r, ...N, 0, 0, c); g.v(cx + Math.cos(a) * r, y0, cz + Math.sin(a) * r, ...N, r / 3, 0, c); g.v(cx, y1, cz, ...N, r / 6, sl / 3, c); g.tri(s, s + 1, s + 2); } }
  function waterTower(x, z) {
    const y = 34, wb = col('#e8dcc4'), bl = col('#3f7f86'); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, b = (k + 1) / 6 * TAU, p = (t, r, h) => [x + Math.cos(t) * r, h, z + Math.sin(t) * r]; beam(p(a, 8.5, 0), p(a, 6, y), 0.7, 0.7, wb); post(x + Math.cos(a) * 8.4, z + Math.sin(a) * 8.4, 0.6); for (const h of [11, 22.5]) { const r = lerp(8.5, 6, h / y), r2 = lerp(8.5, 6, (h + 11) / y); beam(p(a, r, h), p(b, r, h), 0.35, 0.35, wb); beam(p(a, r, h), p(b, r2, h + 11), 0.14, 0.14, C.metal); } }
    cyl(x, z, 0.9, 0, y, wb, 'plain', 10); post(x, z, 1); const Q = cyl(x, z, 8, y, y + 3.4, bl, 'plain', 24); cap('plain', Q, y, 5, C.conc, true); cyl(x, z, 8, y + 3.4, y + 7, wb, 'plain', 24); cyl(x, z, 8, y + 7, y + 10, bl, 'plain', 24); ledge(Q, 1.3, y, 0.25, wb, { rail: wb }); ledge(Q, 0.4, y + 9.8, 0.3, wb); cone(x, z, 8.5, y + 10, y + 15, C.clay, 24, 'tile'); beam([x, y + 14.5, z], [x, y + 21, z], 0.2, 0.2, C.metal);
  }
  function fountain(x, z) { const P = cyl(x, z, 5, KERB, 0.7, C.conc); ledge(P, 0.2, 0.6, 0.12, C.white, { start: -0.4 }); disc('glassy', x, z, 4.7, 0.5, WHITE); cyl(x, z, 0.5, 0.5, 2.2, C.conc); const Q = cyl(x, z, 1.7, 2.0, 2.3, C.white); cap('glassy', Q, 2.3, 4, WHITE); cap('plain', Q, 2.0, 4, C.conc, true); post(x, z, 5.2); }
  function pond(x, z, r) { const P = Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU, k = r * (1 + 0.16 * Math.sin(a * 2 + 1) + 0.08 * Math.sin(a * 3)); return [x + Math.cos(a) * k, z + Math.sin(a) * k * 0.72]; }); ledge(P, 0.6, KERB, 0.16, C.conc, { start: -0.3, mat: 'plain' }); cap('glassy', P, KERB + 0.06, 8, WHITE); for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, k = (r + .1) * (1 + 0.16 * Math.sin(a * 2 + 1) + 0.08 * Math.sin(a * 3)), X = x + Math.cos(a) * k, Z = z + Math.sin(a) * k * 0.72; collider(X - .75, Z - .75, X + .75, Z + .75, .75); } }      // what stops you is the rim itself, all the way round
  function bandstand(x, z) { const P = cyl(x, z, 5.6, KERB, 0.7, C.conc, 'plain', 8); cap('wood', P, 0.7, 3, WHITE); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, X = x + Math.cos(a) * 5, Z = z + Math.sin(a) * 5; box(X, 0.7, Z, 0.22, 3.4, 0.22, C.white); } ledge(P, 0.35, 4.1, 0.35, C.white, { start: -0.8 }); cone(x, z, 6.2, 4.4, 7.4, mul(C.clay, 1.1)); cone(x, z, 1, 7.2, 8.6, C.white, 8, 'solid'); post(x, z, 5.6); }
  function stack(x, z, vert, n) { occ.push(vert ? [x - 1.2, z - 6, x + 1.2, z + 6, n * 2.6] : [x - 6, z - 1.2, x + 6, z + 1.2, n * 2.6]); const cols = ['#2f7f86', '#c2b69c', '#3c4a55', '#5d7a5a', '#7d5a42', '#8fa7a8', '#b08a4e', '#d8cfbd'].map(col); for (let k = 0; k < n; k++) put('box', x, KERB + k * 2.6, z, vert ? PI / 2 : 0, 1, rng.pick(cols)); vert ? collider(x - 1.22, z - 6.1, x + 1.22, z + 6.1) : collider(x - 6.1, z - 1.22, x + 6.1, z + 1.22); }

  /* traffic signals on Meridian + boulevard junctions */
  for (let i = 3; i <= 7; i++) for (let j = 1; j <= 7; j++) { const x = XS[i], z = ZS[j], a = hwX(i) + 0.9, b = hwZ(j) + 0.9; if (mobile && (i + j) % 2) continue;
    if (j < 7 && cell[i][j] === cell[i - 1][j]) continue;
    for (const [sx, sz, h] of [[1, -1, PI], [-1, 1, 0]]) { const X = x + sx * (a + 0.6), Z = z + sz * (b + 0.6); if (Z > PROM0 - 0.2 && Z < PROM0 + 0.5) continue; put('sig', X, KERB, Z, h); put('sigG', X, KERB, Z, h, 1, null); props.push({ kind: 'sig', x: X, z: Z, box: post(X, Z, 0.16), parts: [['sig', inst.sig.length - 1], ['sigG', inst.sigG.length - 1]] }); } }

  /* ------------------------------------------------------- outskirts */
  const OUT = 1900, SC = col('#807a4e'); let hillMs = 0;
  { const e = XS[NX] + 7, k = e + 0.3, w = e + WALK, zN = ZS[0] - 7;
    for (const s of [-1, 1]) { const q = (a, b) => (s < 0 ? [-b, -a] : [a, b]), [a0, a1] = q(e, k), [b0, b1] = q(k, w), [c0, c1] = q(w, OUT); flat('pave', b0, zN - 0, b1, PROM0, KERB, 8, WC); flat('grass', c0, zN - WALK, c1, PROM1, KERB - 0.01, 14, SC);
      const A = [s * e, zN], B2 = [s * e, PROM0]; kerb(s > 0 ? [B2, A] : [A, B2], false, KC); }
    flat('pave', -w, zN - WALK, w, zN - 0.3, KERB, 8, WC); flat('grass', -OUT, -OUT, OUT, zN - WALK, KERB - 0.01, 14, SC); kerb([[w, zN], [-w, zN]], false, KC);
    // low perimeter wall
    const W = EDGE, T = 0.5, wc = col('#cbbfa9'); const bar = (x0, z0, x1, z1) => { box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 1.05, z1 - z0, wc, { mat: 'plain' }); box((x0 + x1) / 2, 1.05, (z0 + z1) / 2, x1 - x0 + 0.16, 0.14, z1 - z0 + 0.16, C.white, { mat: 'plain' }); collider(x0 - 0.4, z0 - 0.4, x1 + 0.4, z1 + 0.4); };
    bar(-W - T, -W - T, W + T, -W); bar(-W - T, -W, -W, 172); bar(W, -W, W + T, 159);
    for (let k = 0; k < 150 * dens; k++) { const s = rng.i(0, 2), t = rng.r(-440, s ? 150 : 440), o = rng.r(EDGE + 5, EDGE + 130); s === 0 ? tree(t, -o, 1.3) : tree(s === 1 ? -o : o, t, 1.3); }
    for (let x = -400; x <= 400; x += mobile ? 64 : 34) lamp(x, zN - 1.1, 0);
    for (let z = -390; z <= 120; z += mobile ? 68 : 34) { lamp(-e - 1.1, z, PI / 2); lamp(e + 1.1, z, -PI / 2); }
  }
  { // ridged, domain-warped hills, then worn by water: a fine height grid carries the erosion, a painted map shows it between the mesh points
    const t0 = performance.now(), GW = mobile ? 192 : 256, GD = mobile ? 108 : 146, x0 = -OUT, x1 = OUT, z0 = -OUT, z1 = 260, cs = (x1 - x0) / (GW - 1), dz = (z1 - z0) / (GD - 1), N = latticeNoise(91);
    const ridge = (x, z) => { let v = 0, a = 0.5, f = 1 / 330, w = 1; const wx = (N(x / 260, z / 260) - 0.5) * 190, wz = (N(x / 260 + 9, z / 260 + 5) - 0.5) * 190; for (let o = 0; o < 5; o++) { let r = 1 - Math.abs(2 * N((x + wx) * f + o * 7.3, (z + wz) * f + o * 3.1) - 1); r *= r * w; v += r * a; w = clamp(r * 1.7, 0.15, 1); a *= 0.52; f *= 2.1; } return v; };
    const H = (x, z) => { const d = Math.max(Math.abs(x) - 590, -z - 600, 0), r = smooth(0, 620, d), c = 1 - smooth(-120, 200, z); return -3 + (r * (12 + 215 * ridge(x, z)) + smooth(0, 90, d) * 12 * N(x / 60, z / 60)) * c; };
    const h = new Float32Array(GW * GD); for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) h[j * GW + i] = H(x0 + i * cs, z0 + j * dz) / cs;
    const raw = h.slice(); erode(h, GW, GD, mobile ? 14000 : 30000, 4711);
    for (let k = 0; k < h.length; k++) if (raw[k] < -0.1) h[k] = raw[k];          // the plain by the city stays exactly as it was
    const at = (A, x, z) => { const fx = clamp((x - x0) / cs, 0, GW - 1.001), fz = clamp((z - z0) / dz, 0, GD - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * GW + i; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + GW] * (1 - u) + A[k + GW + 1] * u) * v; };
    const hy = (x, z) => at(h, x, z) * cs, slopeN = (x, z, e) => { const nx = hy(x - e, z) - hy(x + e, z), nz = hy(x, z - e) - hy(x, z + e), l = Math.hypot(nx, 2 * e, nz); return [nx / l, 2 * e / l, nz / l]; };
    // colour map: rock where steep, scrub where flat, darker in the gullies water cut, pale where it dropped its load
    const TW = 512, TH = 292, cv = canvas(TW, TH), cg = cv.getContext('2d'), im = cg.createImageData(TW, TH), rgb = (s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16));
    const scrub = rgb('#737c4c'), dry = rgb('#9c8c5e'), rock = rgb('#a08a70'), pale = rgb('#c4ac8a'), dark = rgb('#4c5c37'), plain = rgb('#8a8258'), cut = new Float32Array(GW * GD); for (let k = 0; k < h.length; k++) cut[k] = h[k] - raw[k];
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const X = x0 + (x + 0.5) / TW * (x1 - x0), Z = z0 + (y + 0.5) / TH * (z1 - z0), ny = slopeN(X, Z, 9)[1], n1 = N(X / 90 + 3, Z / 90), n2 = N(X / 34, Z / 34 + 7), n3 = N(X / 13 + 1, Z / 13);
      const sl = smooth(0.88, 0.70, ny + (n3 - 0.5) * 0.12), k = smooth(0.35, 0.7, n1), bush = smooth(0.45, 0.85, N(X / 70, Z / 70 + 7) * 0.8 + n2 * 0.2) * (1 - sl), e = at(cut, X, Z) * cs, gully = smooth(0.4, 6, -e), silt = smooth(0.4, 5, e), band = 0.9 + 0.2 * N(hy(X, Z) / 7, 0.5);
      const o = (y * TW + x) * 4;
      const low = 1 - smooth(10, 130, hy(X, Z));             // the foot of the hills takes the colour of the plain it grows from
      for (let c = 0; c < 3; c++) { let v = lerp(lerp(scrub[c], dry[c], k), dark[c], bush * 0.4); v = lerp(v, rock[c] * band, sl); v = lerp(v, pale[c], silt * 0.3); v *= 1 - gully * 0.34; v = lerp(v, plain[c], low * 0.85); im.data[o + c] = v * 0.86; }
      im.data[o + 3] = 255;
    }
    cg.putImageData(im, 0, 0);
    const map = tex(cv, { repeat: false }); map.flipY = false; map.anisotropy = mobile ? 4 : 8;
    M.hill.map.dispose(); M.hill.map = map; M.hill.normalMap.repeat.set((x1 - x0) / 70, (z1 - z0) / 70);
    const nx = mobile ? 64 : 124, nz = mobile ? 34 : 66, g = geo('hill'), X = (i) => lerp(x0, x1, i / nx), Z = (j) => lerp(z0, z1, j / nz);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = X(i), z = Z(j), n = slopeN(x, z, 18); g.v(x, hy(x, z), z, ...n, i / nx, j / nz, WHITE); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = j * (nx + 1) + i, q = p + nx + 1; if ([p, p + 1, q, q + 1].every((k) => g.p[k * 3 + 1] < -1)) continue; g.i.push(p, q, p + 1, p + 1, q, q + 1); }
    hillMs = performance.now() - t0;
  }

  /* sand blown over kerbs near the water */
  { const g = geo('drift'), strip = (x0, z0, x1, z1, y, v) => { const L = v ? z1 - z0 : x1 - x0, r = rng() * 5; if (y < 0.03) return; const i = g.v(x0, y, z1, 0, 1, 0, 0, 0, WHITE); g.v(x1, y, z1, 0, 1, 0, 0, 0, WHITE); g.v(x1, y, z0, 0, 1, 0, 0, 0, WHITE); g.v(x0, y, z0, 0, 1, 0, 0, 0, WHITE);
      [[0, 1], [1, 1], [1, 0], [0, 0]].forEach(([a, b], k) => { const across = v ? (v > 0 ? 1 - a : a) : 1 - b, al = v ? b : a; g.u[(i + k) * 2] = al * L / 14 + r; g.u[(i + k) * 2 + 1] = across; }); g.i.push(i, i + 1, i + 2, i, i + 2, i + 3); };  // v=0 at the kerb
    for (let k = 0; k < NX; k++) { const a = XS[k], b = XS[k + 1]; strip(a, PROM0 - 3.2, b, PROM0, 0.022, 0); if (a < QUAY.x0) strip(a, PROM1 - 4.6, Math.min(b, QUAY.x0), PROM1 - 0.4, KERB + 0.006, 0); }
    for (let i = 0; i <= NX; i++) for (const j of [5, 6]) if (vRoad(i, j)) { const h = hwX(i), a = ZS[j] + hwZ(j) + 5, b = ZS[j + 1] - hwZ(j + 1) - 5; strip(XS[i] + h - 2.2, a, XS[i] + h, b, 0.022, 1); strip(XS[i] - h, a, XS[i] - h + 2.2, b, 0.022, -1); }
  }
  /* -------------------------------------------------- promenade + beach */
  { const x0 = -XS[NX] - 7 - WALK, x1 = QUAY.x0; flat('prom', x0, PROM0 + 0.3, x1, PROM1 - 0.4, KERB, 7, col('#bfb5a3')); kerb([[x0, PROM0], [431.4, PROM0]], false, KC); flat('pave', x0, PROM1 - 0.4, x1, PROM1, KERB, 8, C.white); edgeWall('pave', [x1, PROM1], [x0, PROM1], -0.2, KERB, KC, {}); edgeWall('pave', [x0, PROM1], [x1, PROM1], -0.2, KERB, KC, {});
    const axis = (x, w) => XS.some((a) => Math.abs(x - a) < w); const free = (x) => !axis(x, 9) && !(x > PIER.x0 - 5 && x < PIER.x1 + 5) && !(x > -152 && x < -138);
    const st = 12 / dens; for (let x = -424, k = 0; x < x1 - 6; x += st, k++) { if (free(x)) { flat('soil', x - 0.9, 160.7, x + 0.9, 162.5, KERB + 0.012, 8, SOIL); palm(x, 161.6, 1.1, KERB); }
      const l = x + 6; if (k % (mobile ? 1 : 2) === 0 && free(l)) lamp(l, 160.4, PI); if (k % (mobile ? 1 : 2) === 1 && free(l)) bench(l, 164.9, PI); }
    for (let x = -422; x < x1 - 8; x += 3 / dens) if (free(x) || (x > -152 && x < -138)) { put('boll', x, KERB, PROM1 - 0.75, 0); props.push({ kind: 'boll', x, z: PROM1 - 0.75, box: vault(post(x, PROM1 - 0.75, 0.13), 0.86), parts: [['boll', inst.boll.length - 1]] }); }
    for (let k = 0; k < 34 * dens; k++) { const x = rng.r(-430, 240); if (Math.abs(x + 92) > 12 && !axis(x, 11)) palm(x, rng.r(169, 186), rng.r(0.8, 1.15), heightAt(x, 178) - 0.05); }
    // parasols and loungers in loose clusters
    for (let q = 0; q < 9; q++) { const bx = -390 + q * 74 + rng.r(-14, 14); if (Math.abs(bx + 92) < 34) continue; for (let k = 0; k < 9 * dens; k++) { const x = bx + (k % 5) * 6 + rng.r(-1, 1) - 12, z = 190 + Math.floor(k / 5) * 7 + rng.r(-1, 1), t = axis(x, 6) ? null : rng.pick([col('#e9dcc2'), col('#3b8288'), col('#d9b676'), col('#8fb0ae')]), y = heightAt(x, z); if (!t) continue; put('para', x, y, z, rng() * TAU, 1, t); props.push({ kind: 'para', x, z, box: post(x, z, 0.12), parts: [['para', inst.para.length - 1]] }); put('loung', x - 1.3, y, z + 0.4, rng.r(-0.15, 0.15), 1, C.white); put('loung', x + 1.3, y, z + 0.4, rng.r(-0.15, 0.15), 1, C.white); } }
    for (const x of [-290, -20, 170]) { const z = 196, y = heightAt(x, z); for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]) beam([x + a * 1.2, y - 0.2, z + b * 1.2], [x + a, y + 2.3, z + b], 0.2, 0.2, C.white); box(x, y + 2.3, z, 4.6, 0.2, 4.6, C.wood, { bottom: true }); box(x, y + 2.5, z - 0.4, 3, 2.3, 2.6, col('#7fb0ad')); box(x, y + 3.3, z + 0.95, 2.2, 1, 0.1, C.dark); ledge(rectPoly(x - 2.3, z - 2.3, x + 2.3, z + 2.3), 0.01, y + 2.5, 0.01, C.white, { rail: C.white }); box(x, y + 4.8, z, 4.4, 0.18, 4, C.white, { bottom: true }); beam([x, y - 0.2, z + 5], [x, y + 2.4, z + 2.3], 0.9, 0.12, C.wood); collider(x - 2.1, z - 2.1, x + 2.1, z + 2.1); }
  }
  { // sand + wet edge
    const g = geo('sand'), dry = col('#e0cfae'), wet = col('#9c8a6e'), deep = col('#6b7f6c'), rows = [166, 172, 178, 184, 190, 196, 201, 205, 208, 211, 214, 217, 221, 226, 234, 246, 264, 300, 380, 520], sheet = (xa, xb, n) => { const base = g.p.length / 3; for (const z of rows) for (let i = 0; i <= n; i++) { const x = lerp(xa, xb, i / n), y = seabed(x, z), e = 1.5, N = new THREE.Vector3(seabed(x - e, z) - seabed(x + e, z), 2 * e, seabed(x, z - e) - seabed(x, z + e)).normalize(), d = z - 215 - shore(x), w = smooth(-9, -1, d), q = smooth(8, 50, d), bump = z > 167 && z < 200 ? 0.12 * Math.sin(x * 0.35 + z) * Math.sin(z * 0.4) : 0; g.v(x, y + bump * 0.5 - (z === 166 ? 0 : 0.03), z, N.x, N.y, N.z, x / 7, -z / 7, [0, 1, 2].map((k) => lerp(lerp(dry[k], wet[k], w), deep[k], q))); } for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const p = base + j * (n + 1) + i, r = p + n + 1; g.i.push(p, r, p + 1, p + 1, r, r + 1); } };
    sheet(-448, QUAY.x0, mobile ? 90 : 160); sheet(-OUT, -448, 40); sheet(QUAY.x1, OUT, 50);
  }
  { // groyne at the western end, rock armour round the quay
    const rocks = (x0, z0, x1, z1, n, s) => { for (let k = 0; k < n; k++) { const t = rng(), x = lerp(x0, x1, t) + rng.r(-1, 1) * s * 1.3, z = lerp(z0, z1, t) + rng.r(-1, 1) * s * 0.9; put('rock', x, Math.max(-1.6, seabed(x, z)) - 0.2, z, rng() * TAU, s * rng.r(0.6, 1.3), mul([1, 0.95, 0.87], rng.r(0.7, 1.05)), rng()); } };
    rocks(-448, 168, -450, 262, 90 * dens, 2.1); collider(-452, 172, -447.2, 262, 1); rocks(452, 160, 520, 236, 60 * dens, 2.4); collider(447.4, 158, 449.5, 240, 1); rocks(446, 164, 447, 244, 70 * dens, 2);
  }
  clearSite(AIR.pad.x0 - 2, AIR.pad.z0 - 2, AIR.pad.x1 + 2, AIR.pad.z1 + 2);
  /* -------------------------------------------------------------- pier */
  { const { x0, x1, z1 } = PIER, za = PROM1, y = KERB + 0.01, cx = (x0 + x1) / 2, rc = col('#e9dfcc'); flat('wood', x0, za, x1, z1, y, 2, col('#a08a70')); box(cx, y - 0.45, (za + z1) / 2, x1 - x0, 0.44, z1 - za, C.wood, { bottom: true });
    const head = [cx - 15, z1 - 4, cx + 15, z1 + 22]; PIER.head = head;
    flat('wood', head[0], z1, head[2], head[3], y, 2, col('#a08a70')); flat('wood', head[0], head[1], x0, z1, y, 2, col('#a08a70')); flat('wood', x1, head[1], head[2], z1, y, 2, col('#a08a70')); box(cx, y - 0.45, (head[1] + head[3]) / 2, 30, 0.44, 26, C.wood, { bottom: true });
    const rail = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 3)), nn = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L]; geo('rail').quad([b[0], y, b[1]], [a[0], y, a[1]], [a[0], y + 1.1, a[1]], [b[0], y + 1.1, b[1]], nn, [0, 0, Math.round(L / 1.2), 1], rc); for (let k = 0; k <= n; k++) box(lerp(a[0], b[0], k / n), y, lerp(a[1], b[1], k / n), 0.16, 1.25, 0.16, rc); collider(Math.min(a[0], b[0]) - 0.12, Math.min(a[1], b[1]) - 0.12, Math.max(a[0], b[0]) + 0.12, Math.max(a[1], b[1]) + 0.12); };
    rail([x0, za + 6], [x0, head[1]]); rail([x1, za + 6], [x1, head[1]]); rail([x0, head[1]], [head[0], head[1]]); rail([x1, head[1]], [head[2], head[1]]); rail([head[0], head[1]], [head[0], head[3]]); rail([head[2], head[1]], [head[2], head[3]]); rail([head[0], head[3]], [head[2], head[3]]);
    for (let z = 176; z < z1; z += 9) for (const x of [x0 + 0.8, cx, x1 - 0.8]) box(x, -7, z, 0.5, 6.7, 0.5, mul(C.wood, 0.6)); for (let x = head[0] + 1; x <= head[2]; x += 7) for (let z = head[1] + 2; z <= head[3]; z += 7) box(x, -9, z, 0.55, 8.6, 0.55, mul(C.wood, 0.6));
    for (let z = 184; z < z1 - 6; z += 22 / dens) { lamp(x0 + 0.5, z, PI / 2); lamp(x1 - 0.5, z + 11, -PI / 2); bench(x1 - 0.7, z, -PI / 2, y); }
    // pavilion at the pier head
    const pz = z1 + 9, O = (r) => Array.from({ length: 8 }, (_, i) => [cx + Math.cos((i + 0.5) / 8 * TAU) * r, pz + Math.sin((i + 0.5) / 8 * TAU) * r]); walls('shop', O(6), y, 4.3, col('#dfe8e0'), { n: 1 }); ledge(O(6), 2.4, 4.1, 0.25, C.white); for (const [px, pq] of O(8)) box(px, y, pq, 0.2, 4.1, 0.2, C.white); cone(cx, pz, 9, 4.35, 7.6, col('#6f9a98'), 8, 'tile'); walls('glass', O(2.2), 7, 8.8, C.white, { floors: 1, n: 1 }); cone(cx, pz, 3.1, 8.8, 11.4, col('#6f9a98'), 8, 'tile'); beam([cx, 11.2, pz], [cx, 14, pz], 0.12, 0.12, C.white); post(cx, pz, 6.1);
    // entrance gate
    for (const x of [x0 + 0.3, x1 - 0.3]) { box(x, KERB, za + 0.6, 0.8, 5.4, 0.8, C.white, { mat: 'plain' }); collider(x - 0.4, za + 0.2, x + 0.4, za + 1); } box(cx, 5.2, za + 0.6, 13.4, 1.5, 0.5, col('#1f4f5c'), { bottom: true }); sign(PIERSIGN, cx, 5.95, za + 0.33, 8, 1.3, 0, -1); sign(PIERSIGN, cx, 5.95, za + 0.87, 8, 1.3, 0, 1);
  }
  /* ----------------------------------------------------------- harbour */
  { const { x0, x1, z1 } = QUAY, zq = PROM0 + 0.3; flat('asph', x0, zq, x1, z1 - 2.5, KERB, 14, WHITE); flat('pave', x0, z1 - 2.5, x1, z1, KERB, 8, C.sand); flat('grass', x1, PROM0, OUT, PROM1, KERB - 0.01, 14, SC);
    edgeWall('plain', [x1, z1], [x0, z1], -9, KERB, C.conc, { base: 0.5 }); edgeWall('plain', [x0, z1], [x0, PROM0], -9, KERB, C.conc, { base: 0.5 }); edgeWall('plain', [x1, PROM0], [x1, z1], -9, KERB, C.conc, { base: 0.5 });
    for (let x = x0 + 6; x < x1; x += 11) { box(x, -1.4, z1 + 0.25, 0.9, 1.3, 0.5, C.ink); box(x + 5, KERB, z1 - 0.9, 0.45, 0.55, 0.45, C.ink); }
    const zr = [z1 - 5, z1 - 25]; for (const z of zr) for (const o of [-0.12, 0.12]) box((x0 + x1) / 2, KERB - 0.02, z + o * 4, x1 - x0 - 8, 0.05, 0.1, C.dark);
    for (let k = 0; k < 5; k++) flat('solid', x0 + 16, zq + 5.6 + k * 9.4, x1 - 14, zq + 5.75 + k * 9.4, KERB + 0.02, 4, col('#cda24e')); for (let x = x0 + 16; x < x1 - 14; x += 8) flat('solid', x, z1 - 27.6, x + 4, z1 - 27.3, KERB + 0.02, 4, C.white);
    const crane = (cx, boomUp) => { const c = C.coral, H = 31, a = 8.5, [zf, zb] = zr, k = 1.3;
      for (const x of [cx - a, cx + a]) { for (const z of zr) { beam([x, 1.4, z], [x, H, z], k, k, c); box(x, 0.3, z, 4.6, 1.2, 1.3, C.dark); collider(x - 2.3, z - 0.8, x + 2.3, z + 0.8); } beam([x, 9, zf], [x, 9, zb], 0.9, 1.1, c); beam([x, H, zf + 0.6], [x, H, zb - 0.6], 1, 1.3, c); beam([x, 9.4, zb], [x, H - 0.6, zf], 0.55, 0.55, c); beam([x, H, zf], [cx + (x - cx) * 0.3, H + 19, zf - 3], 0.8, 0.8, c); beam([x, H, zb], [cx + (x - cx) * 0.3, H + 19, zf - 3], 0.5, 0.5, c); }
      for (const z of zr) { beam([cx - a, 9, z], [cx + a, 9, z], 0.9, 1.1, c); beam([cx - a, H, z], [cx + a, H, z], 1, 1.3, c); }
      const y = H + 2, tip = boomUp ? [38 * 0.35, 38 * 0.94] : [44, 0]; for (const o of [-2.2, 2.2]) { beam([cx + o, y, zb - 16], [cx + o, y, zf + 2], 0.8, 1.5, c); beam([cx + o, y, zf + 2], [cx + o, y + tip[1], zf + 2 + tip[0]], 0.8, 1.4, c); beam([cx + o, H + 19, zf - 3], [cx + o, y + tip[1] * 0.6, zf + 2 + tip[0] * 0.6], 0.22, 0.22, C.dark); beam([cx + o, H + 19, zf - 3], [cx + o, y + tip[1] * 0.96, zf + 2 + tip[0] * 0.96], 0.22, 0.22, C.dark); beam([cx + o, H + 19, zf - 3], [cx + o, y, zb - 14], 0.22, 0.22, C.dark); for (let z = zb - 14; z < zf; z += 7) if (o > 0) beam([cx - 2.2, y, z], [cx + 2.2, y, z], 0.4, 0.5, c); }
      if (boomUp) for (let t = 0.1; t < 1; t += 0.15) beam([cx - 2.2, y + tip[1] * t, zf + 2 + tip[0] * t], [cx + 2.2, y + tip[1] * t, zf + 2 + tip[0] * t], 0.4, 0.5, c); else for (let t = 0.1; t < 1.01; t += 0.15) beam([cx - 2.2, y, zf + 2 + 44 * t], [cx + 2.2, y, zf + 2 + 44 * t], 0.4, 0.5, c);
      box(cx, H + 2.8, zb - 8, 6, 4, 9, C.white); box(cx, H + 6.8, zb - 8, 6.4, 0.3, 9.4, C.dark); beam([cx - 2.4, H + 19, zf - 3], [cx + 2.4, H + 19, zf - 3], 0.9, 0.9, c);
      if (!boomUp) { const tz = zf + 20; box(cx, y - 2.4, tz, 4, 1.4, 4, C.dark, { bottom: true }); box(cx + 3.4, y - 3.8, tz, 2, 2.4, 2.4, C.white, { bottom: true }); for (const o of [-1.4, 1.4]) beam([cx + o, y - 2, tz], [cx + o, 17, tz], 0.08, 0.08, C.dark); box(cx, 16.4, tz, 12, 0.6, 2.2, col('#d9b14a'), { bottom: true }); put('box', cx, 13.8, tz, 0, 1, col('#2f7f86')); } };
    crane(312, false); crane(384, true);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) for (let q = 0; q < 2; q++) { if (rng() < 0.13) continue; const x = x0 + 26 + c * 20.5 + (c > 3 ? 6 : 0), z = zq + 11 + r * 9.4 + q * 2.6; if (z < z1 - 28) stack(x, z, 0, rng.i(1, mobile ? 3 : 4)); }
    for (const x of [x0 + 10, 338, x1 - 8]) for (const z of [168, 206]) { beam([x, 0, z], [x, 16, z], 0.35, 0.35, C.metal); box(x, 16, z, 2.4, 0.4, 0.8, C.dark); put('flood', x, 15.9, z); post(x, z, 0.3); }
    // moored coaster
    const sx0 = 286, sx1 = 402, sz = z1 + 14, hb = 10, hull = (o) => [[sx0 + o, sz - hb + o], [sx1 - 18, sz - hb + o], [sx1 - 7, sz - hb * 0.55], [sx1 - o * 2, sz], [sx1 - 7, sz + hb * 0.55], [sx1 - 18, sz + hb - o], [sx0 + o, sz + hb - o]], Hc = col('#24484f'); walls('plain', hull(0.4), -1.2, 0.2, col('#6b4a3a')); walls('plain', hull(0.2), 0.2, 5.6, Hc, {}); ledge(hull(0.2), 0.12, 5.4, 0.35, C.white, { mat: 'solid' }); cap('roof', hull(0.2), 5.6, 6, col('#8a7a66'));
    const bx = sx0 + 12; for (let k = 0; k < 4; k++) { const s = k * 0.6, P = rectPoly(bx - 7 + s, sz - 8 + s, bx + 6 - s, sz + 8 - s); walls('hotel', P, 5.6 + k * 3.2, 8.8 + k * 3.2, C.white, { floors: 1 }); ledge(P, 0.9, 8.7 + k * 3.2, 0.15, C.white, { rail: k < 3 ? C.white : null }); cap('roof', P, 8.85 + k * 3.2, 6, C.white); } box(bx - 3, 18.4, sz, 4, 5, 3.4, col('#2f7f86')); box(bx - 3, 23.4, sz, 4.2, 0.8, 3.6, C.ink); beam([bx + 3, 18, sz], [bx + 3, 27, sz], 0.25, 0.25, C.white);
    for (let c = 0; c < 5; c++) for (let q = 0; q < 6; q++) { const n = rng.i(1, 3); for (let k = 0; k < n; k++) put('box', sx0 + 32 + c * 13.2, 5.7 + k * 2.6, sz - 6.4 + q * 2.55, 0, 1, rng.pick(['#2f7f86', '#c2b69c', '#3c4a55', '#5d7a5a', '#7d5a42', '#8fa7a8', '#b08a4e'].map(col))); }
    for (const [a, b, w] of [[sx0, sx1 - 18, hb], [sx1 - 18, sx1 - 12, hb * .8], [sx1 - 12, sx1 - 7, hb * .62], [sx1 - 7, sx1 - 2.5, hb * .32]]) collider(a, sz - w, b, sz + w, 2);
    // breakwater + light
    const bxx = 470, L = [[bxx, 236], [452, 340], [380, 384]]; for (let s = 0; s < 2; s++) { const [a, b] = [L[s], L[s + 1]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (mobile ? 4 : 2.2)); for (let k = 0; k <= n; k++) for (const o of [-1, 1]) { const t = k / n; put('rock', lerp(a[0], b[0], t) + o * 2.6 + rng.r(-1, 1), -1.4 + rng.r(-0.4, 0.4), lerp(a[1], b[1], t) + o * (s ? 2.8 : 0.4) + rng.r(-1, 1), rng() * TAU, rng.r(2, 3.6), mul([1, 0.95, 0.87], rng.r(0.7, 1.05)), rng()); } for (let k = 0; k < n; k += 2) post(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), 4); }
    const [lx, lz] = [380, 384], U = 5.4, T0 = 2.2 + 5 * U; cyl(lx, lz, 6, -3, 2.2, C.conc); disc('plain', lx, lz, 6, 2.2, C.conc); for (let k = 0; k < 5; k++) cyl(lx, lz, 3.4 - k * 0.3, 2.2 + k * U, 2.2 + (k + 1) * U, k % 2 ? C.teal : C.white); const P = cyl(lx, lz, 2.2, T0 + 0.0, T0 + 0.2, C.white); ledge(P, 0.9, T0 + 0.0, 0.25, C.white, { rail: C.white, start: -0.5 }); cyl(lx, lz, 1.4, T0 + 0.2, T0 + 2.2, C.white, 'solid', 10); put('beacon', lx, T0 + 1.2, lz); cone(lx, lz, 2.2, T0 + 2.2, T0 + 4.0, C.teal, 12, 'solid'); post(lx, lz, 6);
  }
  // small moored boats off the beach and pier
  for (const [x, z, h] of [[-60, 262, 0.4], [-34, 286, 0.7], [-128, 272, -0.5], [-150, 300, 0.2], [40, 296, 1.1], [118, 276, 0.3], [150, 312, -0.4], [205, 290, 0.9], [-240, 300, 0.6], [236, 262, 0.1], [240, 246, 0.1]]) { put('boat', x, -0.6, z, h, rng.r(0.85, 1.25), rng.pick([C.white, col('#a9c9c8'), col('#e8e2d2'), col('#3f7480')])); post(x, z, 1.6); }

  /* ------------------------------------------------ the player's house, the police station */
  const sites = {};
  const plate = (n, x, y, z, w, h, nx, nz) => { const v1 = 1 - n / 8, rx = nz, rz = -nx, p = (s, yy) => [x + rx * s * w / 2, y + yy * h / 2, z + rz * s * w / 2]; geo('doorsign').quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), [nx, 0, nz], [0.004, v1 - 0.123, 0.996, v1 - 0.002], WHITE); };
  const blueLamp = (x, y, z, s) => { const g = geo('doorsign'), i0 = g.u.length; const save = G.solid; G.solid = g; box(x, y, z, s, s * 1.35, s, WHITE, { bottom: true }); G.solid = save; for (let k = i0; k < g.u.length; k += 2) { g.u[k] = 0.5; g.u[k + 1] = 0.31; } box(x, y + s * 1.35, z, s * 1.35, 0.06, s * 1.35, C.ink); box(x, y - 0.06, z, s * 1.2, 0.06, s * 1.2, C.ink); };
  { // THE NET LOFT: a white weatherboard beach house with a sea-green tin roof, across the promenade from where the car stands
    const x0 = -146.2, x1 = -135.4, z0 = 172.4, z1 = 181.4, F = 0.16, H = 3.2, dx = -142.15, vz = 169.7, white = col('#e9e6dc'), trim = col('#f1eee6'), roof = col('#6f9a94'), deck = col('#a08a70'), P = rectPoly(x0, z0, x1, z1), W = 2.7;
    clearSite(-152.4, 159.4, -146.6, 184); clearSite(-146.7, 164.3, -133.4, 184.5);
    SK = { layer: 0, trim: 8, a: 0.5, b: 0.44 }; tag(SK); lot(x0, z0, x1, z1, null, true); occ.push([x0, z0, x1, z1, H + 1.4], [x0, vz, x1, z0, 2.6, true]);
    walls('plain', offsetPoly(P, 0.06), -0.3, F, C.conc); edgeWall('old', P[0], P[1], F, H, white, { n: 4, floors: 1, uo: 3, vo: 2 }); edgeWall('old', P[1], P[2], F, H, white, { n: 3, floors: 1, uo: 9, vo: 2 }); edgeWall('old', P[2], P[3], F, H, white, { n: 4, floors: 1, uo: 21, vo: 2 }); edgeWall('old', P[3], P[0], F, H, white, { n: 3, floors: 1, uo: 30, vo: 2 });
    for (const [x, z] of P) box(x, F - 0.1, z, 0.22, H - F + 0.1, 0.22, trim);
    const zm = (z0 + z1) / 2, rise = 2.3, o = 0.55, ex0 = x0 - o, ex1 = x1 + o, sl = Math.hypot(zm - z0, rise), ny = (zm - z0) / sl, nz = rise / sl, dy = o * rise / (zm - z0), y = H + 0.05, yr = y + rise;
    { const g = geo('plain'); for (const [x, n] of [[x0, -1], [x1, 1]]) { const i = g.v(x, H, n > 0 ? z1 : z0, n, 0, 0, 0, 0, white); g.v(x, H, n > 0 ? z0 : z1, n, 0, 0, 1, 0, white); g.v(x, H + rise, zm, n, 0, 0, 0.5, 1, white); g.tri(i, i + 1, i + 2); box(x + n * 0.03, H + 0.75, zm, 0.08, 0.8, 0.7, C.dark); box(x + n * 0.05, H + 1.55, zm, 0.1, 0.09, 0.9, trim); box(x + n * 0.05, H + 0.68, zm, 0.12, 0.09, 0.9, trim); } }
    tag({ ...SK, trim: 0 });
    { const g = geo('shed'), q = (a, b, c, d, n, k = roof, m = g) => m.quad(a, b, c, d, n, [0, 0, 1, 1], k), A = z0 - o, B = z1 + o, ye = y - dy, u = geo('solid');
      q([ex1, ye, A], [ex0, ye, A], [ex0, yr, zm], [ex1, yr, zm], [0, ny, -nz]); q([ex0, ye, B], [ex1, ye, B], [ex1, yr, zm], [ex0, yr, zm], [0, ny, nz]);
      q([ex0, ye - 0.1, A], [ex1, ye - 0.1, A], [ex1, yr - 0.1, zm], [ex0, yr - 0.1, zm], [0, -ny, nz], trim, u); q([ex1, ye - 0.1, B], [ex0, ye - 0.1, B], [ex0, yr - 0.1, zm], [ex1, yr - 0.1, zm], [0, -ny, -nz], trim, u);
      for (const x of [ex0, ex1]) { beam([x, ye - 0.08, A], [x, yr - 0.08, zm], 0.07, 0.22, trim); beam([x, ye - 0.08, B], [x, yr - 0.08, zm], 0.07, 0.22, trim); } box((ex0 + ex1) / 2, ye - 0.16, B, ex1 - ex0, 0.16, 0.06, trim); box((ex0 + ex1) / 2, yr - 0.03, zm, ex1 - ex0, 0.09, 0.3, mul(roof, 0.85));
      // veranda roof on posts
      const f = vz - 0.35, yf = 2.62, yb = 3.0, l = Math.hypot(z0 - f, yb - yf); q([ex1, yf, f], [ex0, yf, f], [ex0, yb, z0], [ex1, yb, z0], [0, (z0 - f) / l, -(yb - yf) / l]); q([ex0, yf - 0.07, f], [ex1, yf - 0.07, f], [ex1, yb - 0.07, z0], [ex0, yb - 0.07, z0], [0, -1, 0], mul(trim, 0.95), u); box((ex0 + ex1) / 2, yf - 0.2, f + 0.03, ex1 - ex0, 0.22, 0.06, trim); }
    // floor, step, posts, rail
    flat('wood', x0, vz, x1, z0, F, 2, deck); box((x0 + x1) / 2, -0.25, vz + 0.03, x1 - x0, F + 0.24, 0.06, mul(deck, 0.8)); box(x0 + 0.03, -0.25, (vz + z0) / 2, 0.06, F + 0.24, z0 - vz, mul(deck, 0.8)); box(x1 - 0.03, -0.25, (vz + z0) / 2, 0.06, F + 0.24, z0 - vz, mul(deck, 0.8));
    box(dx, -0.2, vz - 0.2, 2.2, 0.28, 0.42, mul(deck, 0.95)); floorsAt.push([x0, vz, x1, z0, F, 'wood'], [dx - 1.1, vz - 0.4, dx + 1.1, vz, 0.08, 'wood']);
    const gap = 1.05; for (const x of [x0 + 0.1, dx - gap, dx + gap, lerp(dx + gap, x1, 0.5), x1 - 0.1]) { box(x, F, vz + 0.1, 0.13, 2.4, 0.13, trim); post(x, vz + 0.1, 0.09); }
    const rail = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L]; geo('rail').quad([b[0], F, b[1]], [a[0], F, a[1]], [a[0], F + 0.95, a[1]], [b[0], F + 0.95, b[1]], n, [0, 0, Math.round(L / 1.1), 1], trim); box((a[0] + b[0]) / 2, F + 0.93, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) + 0.08, 0.06, Math.abs(b[1] - a[1]) + 0.08, trim); vault(collider(Math.min(a[0], b[0]) - 0.04, Math.min(a[1], b[1]) - 0.04, Math.max(a[0], b[0]) + 0.04, Math.max(a[1], b[1]) + 0.04), 0.95); };
    rail([x0 + 0.1, vz + 0.1], [dx - gap, vz + 0.1]); rail([dx + gap, vz + 0.1], [x1 - 0.1, vz + 0.1]); rail([x0 + 0.05, z0], [x0 + 0.05, vz + 0.1]); rail([x1 - 0.05, vz + 0.1], [x1 - 0.05, z0]);
    // front door, porch lamp, name board, chair and pots
    box(dx, F, z0 - 0.07, 1.5, 2.55, 0.16, trim); box(dx, F + 0.02, z0 - 0.12, 1.06, 2.1, 0.12, col('#2f6f74')); for (const [yy, hh] of [[0.25, 0.7], [1.15, 0.75]]) box(dx, F + yy, z0 - 0.185, 0.66, hh, 0.02, yy > 1 ? [0.05, 0.06, 0.07] : mul(col('#2f6f74'), 0.7)); box(dx, F + 2.17, z0 - 0.13, 1.06, 0.26, 0.12, WHITE, { mat: 'glow' }); box(dx + 0.42, F + 1.0, z0 - 0.21, 0.05, 0.14, 0.06, col('#d8b878')); box(dx + 1.0, F + 1.75, z0 - 0.12, 0.15, 0.26, 0.15, WHITE, { mat: 'glow', bottom: true }); box(dx + 1.0, F + 2.01, z0 - 0.1, 0.22, 0.05, 0.22, C.ink); box(dx, F, z0 - 0.75, 1.1, 0.025, 0.6, col('#7d6a4e'));
    box(dx, 2.5, vz - 0.4, 2.5, 0.56, 0.07, col('#1f4f5c'), { bottom: true }); plate(0, dx, 2.78, vz - 0.445, 2.4, 0.5, 0, -1);
    for (const [cx, r] of [[-138.4, 0.25], [-136.9, -0.3]]) { const T = (a, b) => [cx + a * Math.cos(r) + b * Math.sin(r), 171.3 - a * Math.sin(r) + b * Math.cos(r)], wd = col('#8c6a48'), p = T(0, 0), q = T(0, 0.3); box(p[0], F + 0.36, p[1], 0.6, 0.06, 0.58, wd, { rot: r, bottom: true }); box(q[0], F + 0.4, q[1], 0.6, 0.62, 0.06, wd, { rot: r }); for (const a of [-0.27, 0.27]) for (const b of [-0.25, 0.25]) { const k = T(a, b); box(k[0], F, k[1], 0.05, 0.6, 0.05, wd, { rot: r }); } vault(collider(cx - 0.3, 171, cx + 0.3, 171.6), 0.5); }
    for (const [px, pz, py] of [[dx - 1.25, 172, F], [x0 + 0.45, 172, F], [dx - 1.5, 169.3, 0.02], [dx + 1.5, 169.3, 0.02]]) { cyl(px, pz, 0.2, py, py + 0.38, col('#a8694c'), 'solid', 10); put('shrub', px, py + 0.25, pz, look() * TAU, 0.62, [0.95, 1.05, 0.8]); }
    // drive across the promenade to a carport, path to the steps
    const cx = -149.2, slab = col('#b4aea2'); flat('pave', cx - 2, PROM0 + 0.3, cx + 2, PROM1, KERB + 0.014, 8, slab); flat('pave', cx - 2, PROM1, cx + 2, 177.6, 0.055, 8, slab); box(cx, -0.4, 171.8, 4, 0.45, 11.6, slab); flat('pave', dx - 0.95, PROM1, dx + 0.95, vz - 0.4, 0.05, 8, slab); box(dx, -0.3, 167.7, 1.9, 0.345, 3.2, slab);
    floorsAt.push([cx - 2, PROM1, cx + 2, 177.6, 0.05, 'stone'], [dx - 0.95, PROM1, dx + 0.95, vz - 0.4, 0.05, 'stone']);
    for (const x of [cx - 1.95, cx + 1.95]) for (const z of [170.6, 174, 177.4]) { box(x, 0, z, 0.14, 2.5, 0.14, trim); post(x, z, 0.09); } box(cx, 2.5, 174, 4.5, 0.2, 7.6, trim, { bottom: true }); flat('shed', cx - 2.2, 170.25, cx + 2.2, 177.75, 2.71, 4, roof); occ.push([cx - 2, 170.4, cx + 2, 177.6, 2.6, true]);
    // picket fence, letterbox, planting
    const fence = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L], k = Math.max(1, Math.round(L / 1.9)); geo('rail').quad([b[0], -0.04, b[1]], [a[0], -0.04, a[1]], [a[0], 0.88, a[1]], [b[0], 0.88, b[1]], n, [0, 0, Math.round(L / 1.2), 1], trim); for (let q = 0; q <= k; q++) box(lerp(a[0], b[0], q / k), -0.1, lerp(a[1], b[1], q / k), 0.1, 1.08, 0.1, trim); vault(collider(Math.min(a[0], b[0]) - 0.05, Math.min(a[1], b[1]) - 0.05, Math.max(a[0], b[0]) + 0.05, Math.max(a[1], b[1]) + 0.05), 0.9); };
    fence([-147, 166.7], [dx - 1.15, 166.7]); fence([dx + 1.15, 166.7], [-133.8, 166.7]); fence([-133.8, 166.7], [-133.8, 183.6]); fence([-133.8, 183.6], [-151.6, 183.6]);
    box(dx + 1.55, 0, 166.25, 0.09, 1.02, 0.09, trim); box(dx + 1.55, 1.02, 166.25, 0.24, 0.24, 0.46, col('#2f6f74'), { bottom: true }); box(dx + 1.7, 1.1, 166.3, 0.03, 0.26, 0.05, C.coral); post(dx + 1.55, 166.25, 0.13);
    for (let k = 0; k < 13; k++) { const f = k / 12; if (k < 5) put('shrub', lerp(-146.6, dx - 1.8, k / 4), -0.05, 167.3 + look() * 0.5, look() * TAU, look.r(0.8, 1.25), [look.r(0.8, 1.1), 1, 0.8]); else put('shrub', lerp(dx + 1.9, -134.4, (k - 5) / 7), -0.05, 167.3 + look() * 0.6, look() * TAU, look.r(0.8, 1.35), [look.r(0.8, 1.15), 1, 0.8]); }
    put('palmT', -134.9, -0.1, 169.2, 1.2, 0.78, [1, 1, 1], 0.05); put('palmC', -134.9, -0.1, 169.2, 1.2, 0.78, [1, 1, 0.9], 0.05); post(-134.9, 169.2, 0.3);
    shade(P, 1.4, -0.0); 
    sites.house = { door: { x: dx, z: z0 - 1.1, h: PI }, at: { x: (x0 + x1) / 2, z: zm, h: PI, drive: { x: cx, z: 173.6, h: PI } } };
  }
  { // CALDER POLICE: pale stone, a columned entrance up two steps, blue lamps, flag. It stands on the corner lot by the avenue and faces the side street
    const [lx0, lz0, lx1, lz1] = stationLot, x0 = lx0, x1 = lx1, z0 = lz0 + 5, z1 = lz1, cx = (x0 + x1) / 2, st = col('#d3cbbb'), hi = col('#e4ddd0'), F = 0.3, H = 12.1, hw = Math.min(6.4, (x1 - x0) * 0.32), P = rectPoly(x0, z0, x1, z1), navy = col('#1b2a44');
    clearSite(x0 - 5.4, lz0 - 4.4, x1 + 0.4, lz0 + 5.5); SK = { layer: 5, trim: 1, a: 0.35, b: 0.4 }; tag(SK);
    lot(x0, z0, x1, z1, null, true); occ.push([x0, z0, x1, z1, H + 1], [cx - hw, z0 - 3.4, cx + hw, z0, 5.8, true]); shade(P);
    walls('plain', offsetPoly(P, 0.12), KERB, 1.1, mul(st, 0.85)); ledge(offsetPoly(P, 0.1), 0.06, 1.1, 0.12, hi); walls('punch', P, KERB + 0.3, H, st, { floors: 3 }); ledge(P, 0.18, 4.15, 0.28, hi); ledge(P, 0.7, H - 0.5, 0.5, hi); parapet(P, H, st, 1.2); clutter(x0 + 2, z0 + 3, x1 - 2, z1 - 2, H, 5);
    for (const x of [x0 + 0.4, x1 - 0.4]) box(x, KERB, z0 - 0.02, 1.2, H - 0.5, 0.5, hi, { mat: 'plain' });
    // forecourt, steps, portico
    const pz = z0 - 3.4; flat('pave', x0, lz0, x1, z0, KERB + 0.012, 8, col('#c2b8a8')); for (let k = 0; k < 2; k++) box(cx, 0, (pz - 0.7 + k * 0.38 + z0) / 2, hw * 2 + 1.4 - k * 0.76, KERB + (k + 1) * 0.125, z0 - pz + 0.7 - k * 0.38, hi, { mat: 'plain' });
    floorsAt.push([cx - hw - 0.32, pz - 0.32, cx + hw + 0.32, z0, F, 'stone'], [cx - hw - 0.7, pz - 0.7, cx + hw + 0.7, z0, 0.175, 'stone']);
    for (const t of [-1, -0.42, 0.42, 1]) { const x = cx + t * (hw - 0.7); box(x, F, pz + 0.65, 1.0, 0.2, 1.0, hi, { mat: 'plain' }); cyl(x, pz + 0.65, 0.38, F + 0.2, 4.75, hi, 'solid', mobile ? 10 : 16); box(x, 4.75, pz + 0.65, 0.98, 0.22, 0.98, hi, { bottom: true }); post(x, pz + 0.65, 0.45); }
    box(cx, 4.97, (pz + z0) / 2 - 0.02, hw * 2 + 0.3, 1.25, z0 - pz + 0.1, hi, { mat: 'plain', bottom: true }); ledge(rectPoly(cx - hw - 0.15, pz - 0.05, cx + hw + 0.15, z0), 0.28, 6.1, 0.22, hi);
    { const g = geo('plain'), a = cx - hw - 0.3, b = cx + hw + 0.3, r = 1.75, y = 6.3, l = Math.hypot(hw + 0.3, r), z = pz - 0.1, i = g.v(b, y, z, 0, 0, -1, 0, 0, st); g.v(a, y, z, 0, 0, -1, 1, 0, st); g.v(cx, y + r, z, 0, 0, -1, 0.5, 1, st); g.tri(i, i + 1, i + 2); for (const s of [-1, 1]) { const e = s < 0 ? a : b, n = [s * r / l, (hw + 0.3) / l, 0], q = [[e, y, z - 0.25], [cx, y + r, z - 0.25], [cx, y + r, z0], [e, y, z0]]; if (s < 0) q.reverse(); geo('roof').quad(q[3], q[2], q[1], q[0], n, [0, 0, 1, 1], col('#8f9a96')); beam([e, y - 0.02, z - 0.12], [cx, y + r - 0.02, z - 0.12], 0.3, 0.2, hi); } box(cx, y + 0.35, z - 0.04, 0.95, 0.95, 0.06, navy, { rot: 0 }); }
    box(cx, 5.13, pz - 0.1, hw * 1.72, 0.92, 0.1, navy, { bottom: true }); plate(4, cx, 5.59, pz - 0.16, hw * 1.66, 0.84, 0, -1);
    box(cx, F, z0 - 0.06, 3.3, 3.35, 0.2, hi); box(cx, F, z0 - 0.12, 2.7, 3.0, 0.16, C.ink); for (const s of [-1, 1]) { box(cx + s * 0.66, F + 0.08, z0 - 0.19, 1.2, 2.3, 0.06, navy); box(cx + s * 0.66, F + 0.95, z0 - 0.23, 0.85, 1.2, 0.02, [0.04, 0.05, 0.06]); box(cx + s * 0.14, F + 0.95, z0 - 0.27, 0.05, 0.5, 0.06, C.metal); } box(cx, F + 2.5, z0 - 0.2, 2.5, 0.4, 0.05, WHITE, { mat: 'glow' });
    for (const s of [-1, 1]) { blueLamp(cx + s * 2.1, F + 2.2, z0 - 0.32, 0.34); const lx = cx + s * (hw + 1.5), lz = pz - 0.4; box(lx, KERB, lz, 0.5, 0.35, 0.5, hi); beam([lx, 0.3, lz], [lx, 2.7, lz], 0.13, 0.13, C.ink); blueLamp(lx, 2.75, lz, 0.42); post(lx, lz, 0.28); planter(cx + s * (hw + 3.1), z0 - 1.3, 2.4, 1.1); }
    { const fx = x0 + 1.3, fz = lz0 + 1.2; cyl(fx, fz, 0.45, KERB, 0.45, hi, 'plain', 10); cyl(fx, fz, 0.06, 0.4, 9.6, col('#c9cbc8'), 'solid', 6); post(fx, fz, 0.45); const g = geo('solid'), W2 = 6; for (let k = 0; k < W2; k++) for (const [y0, y1, c] of [[8.1, 8.75, navy], [8.75, 8.95, C.white], [8.95, 9.5, col('#2f7f86')]]) { const p = (q) => [fx + 0.06 + q * 0.36, fz + Math.sin(q * 1.25) * 0.13 * Math.min(1, q / 2)], a = p(k), b = p(k + 1), n = [-(b[1] - a[1]) / 0.38, 0, 1]; g.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, [0, 0, 1, 1], c); g.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [-n[0], 0, -1], [0, 0, 1, 1], c); } }
    const bz = ZS[6] + 5.3; sites.station = { door: { x: cx, z: z0 - 1.1, h: PI }, at: { x: cx, z: (z0 + z1) / 2, h: PI, front: { x: cx, z: lz0 - 1.6, h: PI }, bays: [-1.5, -0.5, 0.5, 1.5].map((k) => ({ x: Math.max(cx, XS[5] + hwX(5) + 24) + k * 6.4, z: bz, h: PI / 2 })) } };
  }
  SK = { layer: 4, trim: 0, a: 0.4, b: 0.6 }; tag(SK);

  /* --------------------------------------------------- instanced geometry */
  const mg = (f) => { const k = G; const saved = { ...k }; for (const q in k) delete k[q]; f(); const out = {}; for (const q in k) { out[q] = k[q].build(); delete k[q]; } Object.assign(k, saved); return out; };
  const IG = {};
  { // palm trunk (8 m, gentle lean) + crown
    const g = new Geo(), rings = 7, rad = 6, LX = (t) => 0.9 * t * t; for (let j = 0; j <= rings; j++) { const t = j / rings, r = lerp(0.24, 0.13, t) + (j === 0 ? 0.1 : 0); for (let i = 0; i <= rad; i++) { const a = i / rad * TAU; g.v(LX(t) + Math.cos(a) * r, t * 8, Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), i / rad, t * 6, WHITE); } } for (let j = 0; j < rings; j++) for (let i = 0; i < rad; i++) { const p = j * (rad + 1) + i, q = p + rad + 1; g.i.push(p, q, p + 1, p + 1, q, q + 1); } IG.palmT = [g.build(), M.bark];
    const f = new Geo(), r2 = rngFrom(9), nF = mobile ? 10 : 13, dead = mobile ? 0 : 2; TAG.cur = 0;
    for (let k = 0; k < nF + dead; k++) { const old = k >= nF, a = k * 2.39996 + r2() * 0.35, el = old ? r2.r(-1.0, -0.8) : lerp(1.15, -0.45, Math.pow(k / nF, 0.85)), L = old ? r2.r(1.6, 2.3) : r2.r(3.1, 4.0), n = old ? 3 : 4, ca = Math.cos(a), sa = Math.sin(a), tw = r2.r(-0.25, 0.25); let x = 0.08, y = 0, th = el;
      const kc = old ? [0.95, 0.62, 0.42] : mul([1, 1, 0.95], lerp(1.05, 0.7, k / nF)); for (let j = 0; j <= n; j++) { const t = j / n, w = (old ? 0.3 : 0.74) * (0.35 + 0.65 * Math.sin(PI * clamp(0.1 + t * 0.8, 0, 1))) * 1.12, px = 0.9 + ca * x, py = 8 + y, pz = sa * x, dr = w * (0.35 + 0.35 * t), up = [ca * 0.45 - Math.sin(th) * ca * 0.4, 0.85, sa * 0.45 - Math.sin(th) * sa * 0.4], kk = mul(kc, 0.62 + 0.38 * smooth(0, 0.35, t));
        f.v(px - sa * w, py - dr + tw * w, pz + ca * w, up[0] - sa * 0.55, up[1], up[2] + ca * 0.55, t, 0, kk); f.v(px, py, pz, ...up, t, 0.5, kk); f.v(px + sa * w, py - dr - tw * w, pz - ca * w, up[0] + sa * 0.55, up[1], up[2] - ca * 0.55, t, 1, kk);
        if (j) { const p = f.p.length / 3 - 6; f.i.push(p, p + 3, p + 1, p + 1, p + 3, p + 4, p + 1, p + 4, p + 2, p + 2, p + 4, p + 5); } x += Math.cos(th) * L / n; y += Math.sin(th) * L / n; th -= (old ? 0.12 : 1.75 / n) * (0.6 + 0.8 * t); } }
    IG.palmC = [f.build(), M.frond];
    /** a crown: leafy twigs set around a few boughs. Normals point out of the whole crown, inner and lower twigs sit in its own shade */
    const crown = (boughs, n, size, seed) => { const q = new Geo(), r = rngFrom(seed), cy = boughs.reduce((v, b) => v + b[1], 0) / boughs.length;
      for (let k = 0; k < n; k++) { const [bx, by, bz, R] = boughs[k % boughs.length], u = lerp(-0.75, 1, r()), a = r() * TAU, s = Math.sqrt(1 - u * u), rr = R * r.r(0.5, 1), P = new THREE.Vector3(bx + Math.cos(a) * s * rr, by + u * rr * 0.75, bz + Math.sin(a) * s * rr), N = new THREE.Vector3(P.x, (P.y - cy) * 1.2 + 0.7, P.z).normalize().add(new THREE.Vector3(Math.cos(a) * s, u, Math.sin(a) * s).multiplyScalar(0.7)).normalize();
        const face = N.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.7)).normalize(), X = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(face).normalize(), Y = face.clone().cross(X), h = size * r.r(0.8, 1.2) / 2, c = (i, j) => [P.x + (X.x * i + Y.x * j) * h, P.y + (X.y * i + Y.y * j) * h, P.z + (X.z * i + Y.z * j) * h];
        const v = 0.42 + 0.58 * smooth(-0.9, 0.8, (P.y - cy) / R * 0.6 + (rr / R - 0.75)); q.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1), [N.x, N.y, N.z], [0, 0, 1, 1], [v, v, v]); } return q.build(); };
    const BOUGH = [[0, 5.55, 0, 1.45], [1.25, 4.85, 0.35, 1.2], [-0.95, 5.0, 0.95, 1.2], [-0.45, 4.7, -1.2, 1.25], [0.75, 4.75, -1.0, 1.05]];
    IG.treeC = [crown(BOUGH, mobile ? 17 : 30, mobile ? 2.35 : 2.0, 4), M.leaf]; IG.shrub = [crown([[0, 0.35, 0, 0.45], [0.2, 0.3, 0.15, 0.4]], mobile ? 7 : 12, 0.85, 5), M.leaf];
    const t = new Geo(), limb = (a, b, r0, r1, sides) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), Z = D.clone().normalize(), X = new THREE.Vector3(0.3, 0.1, 1).cross(Z).normalize(), Y = Z.clone().cross(X), base = t.p.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i <= sides; i++) { const w = i / sides * TAU, n = X.clone().multiplyScalar(Math.cos(w)).addScaledVector(Y, Math.sin(w)), r = j ? r1 : r0; t.v(a[0] + D.x * j + n.x * r, a[1] + D.y * j + n.y * r, a[2] + D.z * j + n.z * r, n.x, n.y, n.z, i / sides, j * D.length() * 0.6, j ? [0.6, 0.6, 0.6] : WHITE); } for (let i = 0; i < sides; i++) t.i.push(base + i, base + i + 1, base + i + sides + 1, base + i + 1, base + i + sides + 2, base + i + sides + 1); };
    limb([0, 0, 0], [0.05, mobile ? 4.6 : 2.7, 0.03], 0.2, mobile ? 0.09 : 0.135, mobile ? 5 : 7); for (const [x, y, z] of mobile ? [] : BOUGH.slice(1, 3)) limb([0.05, 2.6, 0.03], [x * 0.85, y - 0.2, z * 0.85], 0.1, 0.04, 3); IG.treeT = [t.build(), M.trunk];
  }
  const solo = (k, f, m = M.solid) => { IG[k] = [mg(f).solid, m]; };
  const POLE = col('#4b5250');
  solo('lamp', () => { cyl(0, 0, 0.13, 0, 0.9, POLE, 'solid', 6); cyl(0, 0, 0.075, 0.9, 6.6, POLE, 'solid', 5); beam([0, 6.5, 0], [0, 7.0, 0.5], 0.09, 0.09, POLE); beam([0, 7.0, 0.5], [0, 7.05, 1.9], 0.08, 0.08, POLE); box(0, 6.98, 1.85, 0.34, 0.14, 0.85, POLE); });
  solo('lampG', () => box(0, 6.9, 1.85, 0.26, 0.08, 0.7, WHITE, { bottom: true }), new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ff9f45', emissiveIntensity: 2.2 }));
  solo('bench', () => { const w = C.wood; for (const z of [-0.18, 0, 0.18]) box(0, 0.42, z, 1.8, 0.05, 0.15, w); for (const y of [0.6, 0.78]) box(0, y, -0.29, 1.8, 0.12, 0.05, w); for (const x of [-0.75, 0.75]) { box(x, 0, 0, 0.07, 0.42, 0.5, C.dark); box(x, 0.42, -0.26, 0.06, 0.5, 0.06, C.dark); } });
  solo('boll', () => { cyl(0, 0, 0.11, 0, 0.75, C.white, 'solid', 7); cone(0, 0, 0.13, 0.75, 0.86, C.dark, 7, 'solid'); });
  solo('para', () => { cyl(0, 0, 0.035, 0, 2.35, [0.9, 0.86, 0.78], 'solid', 4); cone(0, 0, 1.5, 1.95, 2.5, WHITE, 8, 'solid'); const g = geo('solid'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU, s = g.v(Math.cos(a) * 1.5, 1.95, Math.sin(a) * 1.5, 0, -1, 0, 0, 0, [0.6, 0.6, 0.6]); g.v(Math.cos(b) * 1.5, 1.95, Math.sin(b) * 1.5, 0, -1, 0, 0, 0, [0.6, 0.6, 0.6]); g.v(0, 2.4, 0, 0, -1, 0, 0, 0, [0.6, 0.6, 0.6]); g.tri(s, s + 1, s + 2); } });
  solo('loung', () => { box(0, 0.28, 0.25, 0.62, 0.07, 1.35, WHITE); beam([0, 0.3, -0.4], [0, 0.72, -0.95], 0.62, 0.07, WHITE); for (const z of [-0.3, 0.8]) box(0, 0, z, 0.56, 0.28, 0.06, C.metal); });
  solo('sig', () => { cyl(0, 0, 0.1, 0, 5.6, POLE, 'solid', 6); beam([0, 5.5, 0], [3.6, 5.7, 0], 0.11, 0.11, POLE); for (const [x, y] of [[3.3, 5.0], [0.22, 2.7]]) box(x, y, 0, 0.32, 0.95, 0.24, C.ink, { bottom: true }); });
  solo('sigG', () => { for (const [x, y] of [[3.3, 5.0], [0.22, 2.7]]) for (const s of [-1, 1]) [['#50140c', 0.72], ['#4d3508', 0.42], ['#59ffc0', 0.12]].forEach(([c, o]) => geo('solid').quad([x - s * 0.1, y + o, s * 0.13], [x + s * 0.1, y + o, s * 0.13], [x + s * 0.1, y + o + 0.18, s * 0.13], [x - s * 0.1, y + o + 0.18, s * 0.13], [0, 0, s], [0, 0, 1, 1], col(c))); }, new THREE.MeshBasicMaterial({ vertexColors: true }));
  solo('flood', () => { box(0, -0.12, 0, 2, 0.12, 0.6, WHITE, { bottom: true }); }, new THREE.MeshStandardMaterial({ color: '#ffe2b8', emissive: '#ffb765', emissiveIntensity: 2 }));
  solo('beacon', () => box(0, -0.4, 0, 0.7, 0.8, 0.7, WHITE), new THREE.MeshStandardMaterial({ color: '#ffe2b8', emissive: '#ffc46b', emissiveIntensity: 4 }));
  solo('boat', () => {                              // a small wooden fishing boat: flared bow, sheer line, rubbing strake, wheelhouse with windows, mast and a furled sail
    const st = [[-3.7, 1.05, 0.8, 0.95], [-2, 1.4, 1.1, 0.86], [0, 1.5, 1.15, 0.86], [1.8, 1.25, 0.8, 1.0], [3.2, 0.7, 0.32, 1.22], [4.5, 0.03, 0.02, 1.5]], g = geo('solid'), W3 = [[0.62, 0.66, 0.68], WHITE], N = (s) => [s * 0.9, 0.25, 0.15], R = (k, s, j) => { const [z, d, w, h] = st[k]; return j === 0 ? [s * w * 0.8, -0.45, z] : j === 1 ? [s * w, 0.12, z] : j === 2 ? [s * d, h, z] : [s * (d - 0.12) * 0.98, h, z]; };
    for (const s of [-1, 1]) for (let k = 0; k < st.length - 1; k++) for (let j = 0; j < 3; j++) { const P = [R(k, s, j), R(k + 1, s, j), R(k + 1, s, j + 1), R(k, s, j + 1)], c = j === 0 ? [0.30, 0.10, 0.08] : j === 1 ? WHITE : [0.55, 0.42, 0.3]; if (s > 0) P.reverse(); g.quad(...P, j === 2 ? [0, 1, 0] : N(s), [0, 0, 1, 1], c); }
    g.quad([-0.8, -0.4, -3.7], [-1.05, 0.95, -3.7], [1.05, 0.95, -3.7], [0.8, -0.4, -3.7], [0, 0, -1], [0, 0, 1, 1], WHITE); for (let k = 0; k < 5; k++) { const a = st[k], b = st[k + 1]; g.quad([-a[1] + 0.1, 0.72, a[0]], [a[1] - 0.1, 0.72, a[0]], [Math.max(b[1] - 0.1, 0.01), 0.72, b[0]], [-Math.max(b[1] - 0.1, 0.01), 0.72, b[0]], [0, 1, 0], [0, 0, 1, 1], [0.42, 0.34, 0.26]); for (const s of [-1, 1]) beam([s * a[1], a[3] - 0.1, a[0]], [s * b[1], b[3] - 0.1, b[0]], 0.09, 0.1, [0.32, 0.22, 0.14]); }
    const cab = [0.88, 0.86, 0.8]; box(0, 0.72, 0.5, 1.5, 0.95, 1.9, cab); for (const [x, z] of [[-0.68, -0.38], [0.68, -0.38], [-0.68, 1.38], [0.68, 1.38], [0, 1.38]]) box(x, 1.67, z, 0.1, 0.6, 0.1, cab); box(0, 1.67, 0.5, 1.36, 0.6, 1.76, [0.05, 0.07, 0.08]); box(0, 2.27, 0.5, 1.8, 0.1, 2.3, cab, { bottom: true });
    beam([0, 0.7, -1], [0, 5.6, -1.1], 0.1, 0.1, [0.5, 0.38, 0.25]); beam([0, 1.9, -1.1], [0, 2.25, -3.6], 0.08, 0.08, [0.5, 0.38, 0.25]); beam([0, 2.0, -1.2], [0, 2.33, -3.4], 0.26, 0.22, [0.62, 0.36, 0.24]); for (const p of [[0, 1.5, 4.4], [1.35, 0.9, -1.4], [-1.35, 0.9, -1.4], [0, 1, -3.6]]) beam([0, 5.5, -1.1], p, 0.02, 0.02, C.dark); box(0, 0.72, -2.7, 1.1, 0.4, 0.8, [0.2, 0.33, 0.34]);
  });
  { const g = new THREE.BoxGeometry(12.19, 2.59, 2.44); g.translate(0, 1.3, 0); IG.box = [g, M.box]; const stone = rockMaterial({ base: SEA_Y - 0.5, waterline: 0.8 });      // five shapes, shared by the groyne, the quay and the breakwater
    for (let v = 0; v < 5; v++) IG['rock' + v] = [makeRock({ seed: v + 1, size: 1.8, detail: 'far' }).translate(0, -0.7, 0), stone];
    (inst.rock || []).forEach((r, n) => (inst['rock' + n % 5] ||= []).push(r)); delete inst.rock; }

  fitShops();
  { // fallen leaves under the trees and along the walls, a few scraps in the gutter
    const g = geo('litter'), drop = (x, z, y, n) => { const s = n > 5 ? look.r(0.05, 0.11) : look.r(0.05, 0.1), a = look() * TAU, c = Math.cos(a) * s, d = Math.sin(a) * s, u = (n % 4) / 4, v = (n >> 2) / 2; g.quad([x - c - d, y, z + d - c], [x + c - d, y, z - d - c], [x + c + d, y, z - d + c], [x - c + d, y, z + d + c].map((q) => q), [0, 1, 0], [u + 0.01, v + 0.01, u + 0.24, v + 0.49], WHITE); };
    for (const [x, , z] of inst.treeT || []) if (Math.abs(x) < 435 && z > -435) for (let k = 0; k < (mobile ? 2 : 5); k++) { const a = look() * TAU, r = 0.4 + 2.6 * Math.sqrt(look()), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, s = surfaceAt(X, Z); drop(X, Z, s === 'asphalt' ? 0.012 : KERB + 0.008, look.i(0, 5)); }
    for (const b of fronts) for (let k = 0; k < (mobile ? 0 : 1); k++) { const t = look.r(-0.5, 0.5) * b.bw, o = 0.08 + 0.5 * look() * look(); drop(b.x + b.nz * t + b.nx * o, b.z - b.nx * t + b.nz * o, KERB + 0.008, look.i(0, 6)); }
    for (const b of blocks) for (let k = 0; k < (mobile ? 6 : 16); k++) { const t = look(), o = 0.5 + look() * look() * 1.6, e = look.i(0, 3); drop(e < 2 ? lerp(b.x0 + 6, b.x1 - 6, t) : e === 2 ? b.x0 - o : b.x1 + o, e < 2 ? (e ? b.z1 + o : b.z0 - o) : lerp(b.z0 + 6, b.z1 - 6, t), 0.012, look.i(0, 7)); }
  }
  /* ----------------------------------------------------------- assemble */
  { const c = canvas(512, 1024), g = c.getContext('2d');         // door signs, one row each; row 5 is the blue of the police lamps
    g.fillStyle = '#4f9dff'; g.fillRect(0, 640, 512, 128);
    DOORS.forEach((D, n) => { const y = n * 128; g.fillStyle = D.bg; g.fillRect(0, y, 512, 128); g.strokeStyle = D.fg; g.lineWidth = 3; g.strokeRect(9, y + 9, 494, 110); g.fillStyle = D.fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 74; do { g.font = `700 ${fs}px "Arial Narrow","Liberation Sans Narrow",Arial,sans-serif`; fs--; } while (g.measureText(D.name).width > 460); g.fillText(D.name, 256, y + 68); });
    const t = tex(c, { repeat: false }); M.doorsign = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissiveMap: t, emissive: 0xffe2b8, emissiveIntensity: 0.55 }); }
  const WALLK = Object.keys(STYLE), GROUNDK = Object.keys(GROUND), apart = new Set([...WALLK, ...GROUNDK]);
  const t1 = performance.now(), added = bakeLight(G, new Set(['sign', 'doorsign', 'ao', 'litter', 'drift', 'glow', 'rail', 'glassy', 'hill', 'sand']), occ, apart);
  const stats = { bakeMs: Math.round(performance.now() - t1), bakeVerts: added, hillMs: Math.round(hillMs) };
  M.glassy = new THREE.MeshStandardMaterial({ color: '#23545a', roughness: 0.1, metalness: 0, normalMap: M.sea.texture, normalScale: new THREE.Vector2(0.25, 0.25) });
  const addMesh = (k, g, m, casts) => { const o = new THREE.Mesh(g, m); o.name = k; o.castShadow = casts; o.receiveShadow = true; o.renderOrder = { drift: 2, ao: 3 }[k] || 0; o.matrixAutoUpdate = false; group.add(o); };
  addMesh('wall', mergeStores(G, WALLK, STYLE, (k, t) => ({ solid: 0, roof: 4, tile: 9, shed: 8, glass: 0, metal: 0 }[k] ?? t.layer ?? 4)), M.wall, true);
  addMesh('ground', mergeStores(G, GROUNDK, GROUND), M.ground, false);
  const lit = new Set(['doorsign', 'sign', 'glassy', 'drift', 'glow', 'ao', 'litter']);
  for (const k in G) if (!apart.has(k)) addMesh(k, G[k].build(), M[k], !lit.has(k));
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color(), _p = new THREE.Vector3(), _sc = new THREE.Vector3();
  for (const k in inst) { const L = inst[k], [g, mat] = IG[k], m = new THREE.InstancedMesh(g, mat, L.length); m.name = k; L.forEach(([x, y, z, ry, s, tint, rx], i) => { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, 0, 'YXZ')), _sc.setScalar(s)); m.setMatrixAt(i, _m); if (tint) m.setColorAt(i, _c.setRGB(...tint)); }); m.castShadow = !['lampG', 'sigG', 'flood', 'beacon', 'shrub'].includes(k); m.receiveShadow = m.castShadow || k === 'shrub'; m.computeBoundingSphere(); group.add(m); }
  // a grid that is fine around the camera and coarse far out, carried along with it; the shader keeps it seaward of z = 200
  const sea = (() => {
    const n = mobile ? 72 : 144, R = 3300, g = new THREE.PlaneGeometry(2, 2, n, n), p = g.attributes.position, warp = (s) => Math.sign(s) * R * (0.05 * Math.abs(s) + 0.95 * Math.pow(Math.abs(s), 4));
    for (let i = 0; i < p.count; i++) p.setXY(i, warp(p.getX(i)), warp(p.getY(i)));
    g.rotateX(-PI / 2); g.computeVertexNormals();
    const w = new THREE.Mesh(g, M.water); w.name = 'water'; w.receiveShadow = true; w.renderOrder = 1; w.frustumCulled = false; w.position.set(0, SEA_Y, 420); M.sea.attach(w); group.add(w); return w;
  })();
  scene.add(group);
  // the top of whatever is built at each spot, read from the finished shapes: what aircraft hit and what they can land on
  const RC = 1.5, RW = Math.ceil(GX * CS / RC), RH = Math.ceil(GZ * CS / RC), roofs = new Float32Array(RW * RH);
  for (const o of group.children) {
    if (!['wall', 'glassy', 'glow'].includes(o.name)) continue; const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, at = (i) => (ix ? ix.getX(i) : i);
    for (let i = 0; i < n; i += 3) {
      const a = at(i), b = at(i + 1), c = at(i + 2), ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b), by = p.getY(b), bz = p.getZ(b), cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c); if (Math.max(ay, by, cy) < 2.6) continue;
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-4) continue;      // walls standing upright cover no ground
      const x0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - OX) / RC)), x1 = Math.min(RW - 1, Math.floor((Math.max(ax, bx, cx) - OX) / RC)), z0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - OZ) / RC)), z1 = Math.min(RH - 1, Math.floor((Math.max(az, bz, cz) - OZ) / RC));
      for (let j = z0; j <= z1; j++) for (let k = x0; k <= x1; k++) { const x = OX + (k + .5) * RC, z = OZ + (j + .5) * RC, u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u < -.02 || v < -.02 || u + v > 1.02) continue; const y = u * ay + v * by + (1 - u - v) * cy, q = j * RW + k; if (y > roofs[q]) roofs[q] = y; }
    }
  }
  for (const g of blds) { for (let x = g.x0 + 1; x < g.x1; x += 2) for (let z = g.z0 + 1; z < g.z1; z += 2) { const k = Math.floor((z - OZ) / RC) * RW + Math.floor((x - OX) / RC); g.h = Math.max(g.h, roofs[k] || 0); } if (!g.pod) g.parts[0].h = g.h; }
  function roofAt(x, z) { for (const b of AIR_BLOCKS) if (x > b[0] && x < b[2] && z > b[1] && z < b[3]) return b[4] + AIR.y; const i = Math.floor((x - OX) / RC), j = Math.floor((z - OZ) / RC); if (i < 0 || j < 0 || i >= RW || j >= RH) return 0; const own = roofs[j * RW + i]; if (own < 2.5) return own;
    // a pitched roof: between the middles of the cells the height runs straight, so feet neither sink nor float; an edge keeps its own height
    const u = (x - OX) / RC - 0.5, w = (z - OZ) / RC - 0.5, a = Math.floor(u), b = Math.floor(w); if (a < 0 || b < 0 || a + 1 >= RW || b + 1 >= RH) return own; const p = roofs[b * RW + a], q = roofs[b * RW + a + 1], r = roofs[(b + 1) * RW + a], s = roofs[(b + 1) * RW + a + 1];
    if (Math.max(p, q, r, s) - Math.min(p, q, r, s) > 1.2) return own; const f = u - a, g = w - b; return (p * (1 - f) + q * f) * (1 - g) + (r * (1 - f) + s * f) * g; }

  function onHead(x, z) { const h = PIER.head; return x >= h[0] && x <= h[2] && z >= h[1] && z <= h[3]; }
  for (const b of AIR_BLOCKS) { lot(b[0], b[1], b[2], b[3], null, true); const g = blds[blds.length - 1]; g.h = g.parts[0].h = b[4] + AIR.y; }
  for (const x of [AIR.cx0 + 0.15, AIR.cx1 - 0.15]) collider(x - 0.15, 240, x + 0.15, AIR.cz);
  function height(x, z) { const a = airY(x, z); if (a !== null) return a; for (const f of floorsAt) if (x > f[0] && x < f[2] && z > f[1] && z < f[3]) return f[4]; return onHead(x, z) ? 0 : heightAt(x, z); }
  function districtAt(x, z) {
    if (z > 238 && airY(x, z) !== null) return x < -105 ? 'Fort Calder' : 'Calder Airfield';
    if (inRect(PIER, x, z) || onHead(x, z)) return 'Calder Pier';
    if (z > PROM0) { if (x >= QUAY.x0 && z <= QUAY.z1) return 'Calder Docks'; return height(x, z) < -0.6 ? 'Calder Gulf' : z < PROM1 ? 'Palmetto Mile' : 'Lantern Beach'; }
    let i = 0, j = 0; while (i < NX - 1 && x > XS[i + 1]) i++; while (j < NZ - 1 && z > ZS[j + 1]) j++; return districtOf(i, j);
  }
  // what a tyre or shoe is touching
  /** grass inside a block, behind its pavement: only what digs up the ground needs to know */
  function lawnAt(x, z) { if (z > PROM0) return false; let i = 0, j = 0; while (i < NX - 1 && x > XS[i + 1]) i++; while (j < NZ - 1 && z > ZS[j + 1]) j++; const c = cell[i][j]; if (!c?.lawn) return false; return x > XS[c.i0] + hwX(c.i0) + WALK && x < XS[c.i1 + 1] - hwX(c.i1 + 1) - WALK && z > ZS[c.j0] + hwZ(c.j0) + WALK && z < ZS[c.j1 + 1] - hwZ(c.j1 + 1) - WALK; }
  function surfaceAt(x, z) {
    if (airY(x, z) !== null) return z > 430 && (z < 448 || z > 549) ? 'grass' : 'asphalt';
    if (inRect(PIER, x, z) || onHead(x, z)) return 'wood';
    for (const f of floorsAt) if (x > f[0] && x < f[2] && z > f[1] && z < f[3]) return f[5];
    if (z > PROM0) { if (x >= QUAY.x0 && z <= QUAY.z1) return 'stone'; return z < PROM1 ? 'stone' : height(x, z) < -0.45 ? 'water' : 'sand'; }
    let i = 0, j = 0; while (i < NX - 1 && x > XS[i + 1]) i++; while (j < NZ - 1 && z > ZS[j + 1]) j++;
    const west = vRoad(i, j) && x < XS[i] + hwX(i), east = vRoad(i + 1, j) && x > XS[i + 1] - hwX(i + 1), south = hRoad(i, j) && z < ZS[j] + hwZ(j), north = hRoad(i, j + 1) && z > ZS[j + 1] - hwZ(j + 1);
    if (west || east || south || north) return 'asphalt';
    const c = cell[i][j]; if (c && (c.kind === 'green' || c.kind === 'orchard') && x > XS[i] + hwX(i) + WALK && x < XS[i + 1] - hwX(i + 1) - WALK) return 'grass';
    return 'stone';
  }
  // junctions a car can really reach, walked outwards from the sea road
  const nodes = [], seen = new Set(), walk = [[3, NZ]];
  while (walk.length) { const [i, j] = walk.pop(), k = i + ',' + j; if (i < 0 || j < 0 || i > NX || j > NZ || seen.has(k)) continue; seen.add(k); nodes.push({ x: XS[i], z: ZS[j] });
    if (i < NX && hRoad(i, j)) walk.push([i + 1, j]); if (i > 0 && hRoad(i - 1, j)) walk.push([i - 1, j]); if (j < NZ && vRoad(i, j)) walk.push([i, j + 1]); if (j > 0 && vRoad(i, j - 1)) walk.push([i, j - 1]); }
  function waveAt(x, z, t = M.uTime.value) {          // the drawn sea surface height at (x, z)
    const sd = z - 215 - shore(x), amp = 0.12 + 0.88 * smooth(0, 38, sd); let px = x, pz = z, y = 0;
    for (let pass = 0; pass < 3; pass++) {             // waves also slide the surface sideways, so walk back to the point that ends up here
      let ox = 0, oz = 0; y = 0;
      for (const w of WAVES) { const ph = w.k * (w.x * px + w.z * pz) - w.w * t; ox += w.x * w.Q * w.A * Math.cos(ph); oz += w.z * w.Q * w.A * Math.cos(ph); y += w.A * Math.sin(ph); }
      px = x - ox * amp; pz = z - oz * amp;
    }
    return SEA_Y + y * amp;
  }
  for (const k in G) for (const q in G[k]) if (Array.isArray(G[k][q])) G[k][q].length = 0;      // the building lists are copied to the graphics chip: keeping them held some 60 MB for nothing
  return {
    boxes, blds, twins: M.twins(), props, occ, surfaceAt, lawnAt, nodes, lowAt, doors, waveAt, roofAt, stats, shades,
    sea: M.sea, maps: { wall: M.wall.userData.maps, ground: M.ground.userData.maps }, kits: { leaf: [IG.treeT, IG.treeC], palm: [IG.palmT, IG.palmC] }, group, heightAt: height, resolveCircle, isWater: (x, z) => height(x, z) < -0.6, districtAt,
    occ: occ.filter((o) => !o[5]),      // solid buildings only: open porches (sixth entry) shade the bake but do not stop bounced light
    house: sites.house.at, station: sites.station.at,
    spawn: { player: { x: sites.house.door.x, z: 165, h: PI }, car: { x: -145, z: 155.6, h: PI / 2 } },
    update(dt, time, cam) { M.uTime.value = time; if (cam) { const q = 330 / (mobile ? 72 : 144); sea.position.set(Math.round(cam.x / q) * q, SEA_Y, Math.max(200, Math.round(cam.z / q) * q)); }; },
  };
}
const PIERSIGN = 11;
