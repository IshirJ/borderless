// Places you can walk into: your home, a corner shop you can rob and the gun shop.
// Each room sits far below the city, is one baked mesh (no lights of its own) and is drawn only while you are in it.
import { createDecor } from './decor.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createPedestrian, WARDROBE, weaponMesh } from './people.js';
import { sleep } from './weather.js';
import { FLEET, streetLevels, streetMaterial, contactShadow } from './fleet.js';

const T = {
  depth: -300, doorReach: 1.8, cameraDist: 2.4,
  robTime: 6, robDrain: 0.5, takeMin: 500, takeMax: 2000, cooldown: 300, aimCone: 0.3, aimRange: 8, wanted: 2,
  garageReach: 35,
};
const SHOP = {
  pistol: { label: 'Pistol and 24 rounds', price: 600, gun: 'pistol', rounds: 24 },
  smg: { label: 'SMG and 60 rounds', price: 2200, gun: 'smg', rounds: 60 },
  bat: { label: 'Bat', price: 120, gun: 'bat', rounds: 0 },
  'ammo-pistol': { label: 'Pistol rounds (24)', price: 80, ammo: 'pistol', rounds: 24, max: 240 },
  'ammo-smg': { label: 'SMG rounds (60)', price: 180, ammo: 'smg', rounds: 60, max: 360 },
  shotgun: { label: 'Shotgun and 16 shells', price: 1500, gun: 'shotgun', rounds: 16 },
  rifle: { label: 'Rifle and 60 rounds', price: 4200, gun: 'rifle', rounds: 60 },
  'ammo-shotgun': { label: 'Shells (16)', price: 140, ammo: 'shotgun', rounds: 16, max: 96 },
  'ammo-rifle': { label: 'Rifle rounds (60)', price: 260, ammo: 'rifle', rounds: 60, max: 360 },
  grenade: { label: 'Grenades (3)', price: 450, gun: 'grenade', rounds: 3 },
  molotov: { label: 'Molotovs (3)', price: 240, gun: 'molotov', rounds: 3 },
  sniper: { label: 'Sniper and 15 rounds', price: 6800, gun: 'sniper', rounds: 15 },
  launcher: { label: 'Launcher and 2 rockets', price: 9500, gun: 'launcher', rounds: 2 },
  'ammo-grenade': { label: 'Grenades (3)', price: 450, ammo: 'grenade', rounds: 3, max: 12 },
  'ammo-molotov': { label: 'Molotovs (3)', price: 240, ammo: 'molotov', rounds: 3, max: 12 },
  'ammo-sniper': { label: 'Sniper rounds (10)', price: 380, ammo: 'sniper', rounds: 10, max: 60 },
  'ammo-launcher': { label: 'Rockets (2)', price: 1200, ammo: 'launcher', rounds: 2, max: 8 },
  armour: { label: 'Body armour', price: 400 },
};
const COATS = [[null, 'Your own clothes'], ['#2f6b4f', 'Harbour green'], ['#1f4f7a', 'Deck blue'], ['#c23418', 'Buoy red'], ['#d9b676', 'Sand'], ['#2b2d33', 'Night shift']];

/* ------------------------------------------------------------ room surfaces: grain, paint, tile and packaging, worked out per pixel */
let surfaces = null;
function roomMaterial() {
  if (surfaces) return surfaces;
  surfaces = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  surfaces.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 fuv; attribute vec2 kd; varying vec4 vF; varying vec2 vK; varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=fuv; vK=kd; vP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = `varying vec4 vF; varying vec2 vK; varying vec3 vP;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 u=vF.xy; float k=vK.x, sd=vK.y*91.; vec3 c=diffuseColor.rgb, N=normalize(cross(dFdx(vP),dFdy(vP))), E=normalize(cameraPosition-vP); float gloss=.03;
        if(k>3.5){ vec2 q=u/vF.zw; float hz=.36; vec3 sk=mix(vec3(1.25,.72,.36),vec3(.30,.44,.62),smoothstep(hz,1.05,q.y)); float sd2=length((q-vec2(.62,hz+.13))*vec2(1.3,1.)); sk+=vec3(2.6,1.7,.8)*smoothstep(.055,.035,sd2)+vec3(.8,.4,.12)*exp(-sd2*6.); sk=mix(sk,sk*vec3(.9,.8,.85),smoothstep(.5,.75,ns(q*vec2(4.,16.)))*.5);
          float dp=max(hz-q.y,0.), gl=exp(-abs(q.x-.62)*(16.-dp*20.))*step(.45,ns(vec2(q.x*30.,140.*dp/(dp+.12)))); vec3 se=mix(vec3(.62,.44,.33),vec3(.07,.17,.22),smoothstep(0.,.3,dp))+vec3(1.9,1.1,.5)*gl; c=q.y>hz?sk:se; gloss=0.; }
        else if(k>2.5){                                   // a row of packets: each with its own colour, label, print and a dark gap
          float n=max(1.,floor(vF.z/.085+.5)), x=u.x/vF.z*n, id=floor(x); vec2 q=vec2(fract(x),u.y/vF.w); float a=h2(vec2(id,sd)), b=h2(vec2(id+7.,sd*1.3)), d=h2(vec2(id+3.,sd*2.1));
          float top=.80+.20*b, l=dot(c,vec3(.3,.6,.1));
          vec3 base=a<.3?vec3(.86,.83,.76):a<.48?vec3(.52,.13,.09):a<.62?vec3(.10,.22,.33):a<.76?vec3(.62,.44,.14):a<.88?vec3(.16,.28,.19):vec3(.30,.20,.14), ink=a<.3?vec3(.45,.12,.10)*(b<.5?1.:.5):vec3(.88,.85,.76);
          vec3 p=base; float band=step(abs(q.y-.55*top),.16+.1*d); p=mix(p,mix(ink,base,.12),band*step(.06,q.x)*step(q.x,.94));
          float line=step(.5,fract(q.y*26.))*step(h2(vec2(floor(q.y*26.),id+sd)),.75)*step(.16,q.x)*step(q.x,.35+.5*h2(vec2(floor(q.y*26.)+4.,id))); p=mix(p,mix(base,ink,1.-band),.75*line*step(q.y,.34));
          p=mix(p,ink,(1.-band)*step(length((q-vec2(.5,.80*top))*vec2(1.,1.6)),.14)*step(.4,d));
          float edge=smoothstep(0.,.07,q.x)*smoothstep(1.,.93,q.x); p*=.45+.55*edge; p*=.9+.2*pow(1.-abs(q.x-.42)*2.,2.)*step(b,.5);
          c=mix(c*.10,p*(l*2.0+.05),step(q.y,top)); gloss=.05;
        } else if(k>1.5){                            // floor tile: grout, tone from tile to tile, worn shine
          vec2 t=vP.xz/.4, f=fract(t); float g=smoothstep(.0,.02,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
          c*=(.86+.2*h2(floor(t)))*(.92+.14*ns(vP.xz*7.))*(.9+.16*ns(vP.xz*1.3)); c=mix(c*.55,c,g); gloss=.10*(.5+ns(vP.xz*2.))*g;
        } else if(k>.5){                             // wood: long grain along the longer side
          vec2 w=vF.z>vF.w?u:u.yx; w.y+=sd; float g=ns(vec2(w.x*2.2,w.y*46.)+ns(w*vec2(1.5,6.))*3.), f=ns(vec2(w.x*9.,w.y*210.)); c*=.72+.42*g+.16*f; gloss=.05;
        } else if(k>-.5){                            // paint: roller texture and faint marks
          vec2 w=vec2(abs(N.x)>.5?vP.z:vP.x, abs(N.y)>.5?vP.z:vP.y); c*=.94+.08*ns(w*1.7)+.05*ns(w*60.)-.05*smoothstep(.62,.8,ns(w*3.1+4.));
        }
        float e=pow(1.-max(dot(E,N*sign(dot(E,N))),0.),4.); c+=gloss*(e*5.+.12)*vec3(1.,.93,.82)*step(-.5,k);
        diffuseColor.rgb=c; }`);
  };
  return surfaces;
}

/* ------------------------------------------------------------ room builder */
// Light is worked out once per corner and stored in the colour: warm lamps, a soft sky term and shading where things meet.
export function builder(W, D, H, lamps, X0 = -W / 2) {
  const X1 = X0 + W, side = (x) => Math.min(x - X0, X1 - x);
  const P = [], C = [], F = [], K = [], colliders = [], shade = [], c = new THREE.Color(), tint = new THREE.Color(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3(), l = new THREE.Vector3();
  const paint = { of: null, runs: [], mesh: null, now: null };      // which corners are wall paint, so the colour can change later
  const lights = lamps.map(([x, y, z, color, power, reach, zone]) => ({ zone, p: new THREE.Vector3(x, y, z), c: new THREE.Color(color), power, reach }));
  function light(p, nrm, base, out) {
    const up = nrm.y * 0.5 + 0.5;
    let r = 0.2 + 0.16 * up, g = 0.19 + 0.16 * up, bl = 0.2 + 0.18 * up;
    for (const q of lights) {
      const o = q.zone; if (o && (p.x < o[0] - 0.02 || p.x > o[1] + 0.02 || p.z < o[2] - 0.02 || p.z > o[3] + 0.02)) continue;
      l.subVectors(q.p, p); const d = l.length() || 1, facing = Math.max(0, nrm.dot(l) / d) * 0.8 + 0.2, k = q.power * facing / (1 + (d / q.reach) ** 2);
      r += q.c.r * k; g += q.c.g * k; bl += q.c.b * k;
    }
    let ao = 1;
    const dim = (d, depth, fall) => { ao *= 1 - depth * Math.exp(-Math.max(0, d) / fall); };
    if (p.y < 0.03 && nrm.y > 0.5) {
      dim(Math.min(side(p.x), D / 2 - Math.abs(p.z)), 0.35, 0.35);
      for (const s of shade) dim(Math.hypot(Math.max(s[0] - p.x, 0, p.x - s[2]), Math.max(s[1] - p.z, 0, p.z - s[3])), 0.45, 0.18);
    } else {
      if (nrm.y < 0.5) dim(p.y, 0.3, 0.22);
      dim(H - p.y, 0.25, 0.3);
      if (Math.abs(nrm.x) < 0.5) dim(side(p.x), 0.25, 0.25);
      if (Math.abs(nrm.z) < 0.5) dim(D / 2 - Math.abs(p.z), 0.25, 0.25);
    }
    out.setRGB(base.r * r * ao, base.g * g * ao, base.b * bl * ao);
  }
  // a flat panel from corner o along u and v; it faces u x v
  function quad(o, u, w, color, { glow = 0, step = 0.45, kind } = {}) {
    const from = P.length;
    a.fromArray(u); b.fromArray(w); n.crossVectors(a, b).normalize();
    const nu = glow ? 1 : Math.max(1, Math.ceil(a.length() / step)), nv = glow ? 1 : Math.max(1, Math.ceil(b.length() / step));
    tint.set(color); const wide = a.length(), tall = b.length(), seed = (Math.abs(Math.sin(o[0] * 12.9 + o[1] * 78.2 + o[2] * 37.7)) * 43758.5) % 1;
    // what it is made of: 0 painted, 1 wood, 2 floor tile, 3 packets on a shelf
    const kd = kind ?? (tint.r > tint.g * 1.25 && tint.g > tint.b * 1.2 && tint.r < 0.45 ? 1 : 0);
    if (!glow) { const grey = tint.r * 0.3 + tint.g * 0.6 + tint.b * 0.1; tint.lerp(c.setRGB(grey, grey, grey), 0.3); }      // nothing indoors is poster-bright
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.fromArray(o).addScaledVector(a, (i + di) / nu).addScaledVector(b, (j + dj) / nv);
      P.push(v.x, v.y, v.z);
      if (glow) c.copy(tint).multiplyScalar(glow); else light(v, n, tint, c);
      C.push(c.r, c.g, c.b); F.push((i + di) / nu * wide, (j + dj) / nv * tall, wide, tall); K.push(glow && kd < 3 ? -1 : kd, seed);
    }
    if (color === paint.of) paint.runs.push(from, P.length);
  }
  // any shape, lit corner by corner like the rest
  const nn = new THREE.Vector3();
  function geom(geo, color, { glow = 0, kind = 0, both = false } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, m = g.attributes.normal, seed = (Math.abs(Math.sin(p.getX(0) * 12.9 + p.getZ(0) * 37.7)) * 43758.5) % 1;
    tint.set(color); if (!glow) { const grey = tint.r * 0.3 + tint.g * 0.6 + tint.b * 0.1; tint.lerp(c.setRGB(grey, grey, grey), 0.22); }
    const put = (i, s) => { v.fromBufferAttribute(p, i); nn.fromBufferAttribute(m, i).multiplyScalar(s); P.push(v.x, v.y, v.z); if (glow) c.copy(tint).multiplyScalar(glow); else light(v, nn, tint, c); C.push(c.r, c.g, c.b); F.push(Math.abs(nn.y) > 0.6 ? v.x : v.x + v.z, Math.abs(nn.y) > 0.6 ? v.z : v.y, 2, 1); K.push(glow ? -1 : kind, seed); };
    for (let i = 0; i < p.count; i += 3) { put(i, 1); put(i + 1, 1); put(i + 2, 1); if (both) { put(i, -1); put(i + 2, -1); put(i + 1, -1); } }
  }
  // x, z at the centre, y at the foot
  function box(x, y, z, w, h, d, color, o = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2, q = { step: o.step ?? 0.5, glow: o.glow, kind: o.kind };
    quad([x0, y1, z1], [w, 0, 0], [0, 0, -d], color, q);
    quad([x0, y, z1], [w, 0, 0], [0, h, 0], color, q);
    quad([x1, y, z0], [-w, 0, 0], [0, h, 0], color, q);
    quad([x1, y, z1], [0, 0, -d], [0, h, 0], color, q);
    quad([x0, y, z0], [0, 0, d], [0, h, 0], color, q);
    if (y > 0.3) quad([x0, y, z0], [w, 0, 0], [0, 0, d], color, q);
  }
  // furniture you bump into; low ones can be seen and shot over
  function solid(x, z, w, d, top = 2) { colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top }); shade.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]); }
  function shell(wall, floor, ceiling, dado, plank = 0, floor2 = floor) {
    // built after the furniture, so the floor knows what stands on it
    if (plank) { for (let i = 0, x = -W / 2; x < W / 2 - 1e-6; i++, x += plank) quad([x, 0, D / 2], [Math.min(plank, W / 2 - x), 0, 0], [0, 0, -D], i % 3 === 1 ? floor2 : floor, { step: 0.3, kind: 1 }); }
    else { const s = 0.8; for (let i = 0; i < W / s; i++) for (let j = 0; j < D / s; j++) { const x = -W / 2 + i * s, z = -D / 2 + j * s; quad([x, 0, Math.min(z + s, D / 2)], [Math.min(s, W / 2 - x), 0, 0], [0, 0, z - Math.min(z + s, D / 2)], (i + j) % 2 ? floor2 : floor, { step: 0.3, kind: 2 }); } }
    quad([-W / 2, H, -D / 2], [W, 0, 0], [0, 0, D], ceiling, { step: 0.8 });
    for (const [o, u] of [[[-W / 2, 0, D / 2], [0, 0, -D]], [[W / 2, 0, -D / 2], [0, 0, D]], [[-W / 2, 0, -D / 2], [W, 0, 0]], [[W / 2, 0, D / 2], [-W, 0, 0]]]) {
      // u x up points into the room
      quad(o, u, [0, 1, 0], dado);
      quad([o[0], 1, o[2]], u, [0, H - 1, 0], wall);
    }
  }
  function mesh() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    geo.setAttribute('fuv', new THREE.Float32BufferAttribute(F, 4)); geo.setAttribute('kd', new THREE.Float32BufferAttribute(K, 2));
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, roomMaterial());
    m.name = 'room'; if (paint.runs.length && !paint.mesh) { paint.mesh = m; paint.now = paint.of; } return m;
  }
  const dry = (hex) => { const q = new THREE.Color(hex), grey = q.r * 0.3 + q.g * 0.6 + q.b * 0.1; return q.lerp(new THREE.Color(grey, grey, grey), 0.3); };
  /** the light on the wall stays, the paint under it changes */
  function repaint(hex) {
    if (!paint.mesh || paint.now === hex) return; const a = dry(paint.now), b = dry(hex), k = [b.r / a.r, b.g / a.g, b.b / a.b], c = paint.mesh.geometry.attributes.color, A = c.array; paint.now = hex;
    for (let i = 0; i < paint.runs.length; i += 2) for (let j = paint.runs[i]; j < paint.runs[i + 1]; j += 3) { A[j] *= k[0]; A[j + 1] *= k[1]; A[j + 2] *= k[2]; } c.needsUpdate = true;
  }
  return { quad, box, geom, solid, shell, mesh, paint, repaint, fresh() { P.length = C.length = F.length = K.length = 0; }, colliders, W, D, H, x0: X0, x1: X1 };
}

// painted lettering; without a canvas (tests in node) the sign is simply left off
export function sign(group, text, w, h, x, y, z, ry, bg, fg) {
  if (typeof document === 'undefined') return;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
  const g = cv.getContext('2d'), lines = text.split('|'); g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(10, 10, cv.width - 20, cv.height - 20);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const size = Math.min(cv.height / (lines.length + 0.7), (cv.width - 60) / (Math.max(...lines.map((s) => s.length)) * 0.62));
  g.font = `700 ${size}px ui-monospace, Menlo, monospace`;
  lines.forEach((s, i) => g.fillText(s, cv.width / 2, cv.height / 2 + (i - (lines.length - 1) / 2) * size * 1.15));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: false, color: '#d8d8d8' }));
  m.userData.mine = true; m.position.set(x, y, z); m.rotation.y = ry; group.add(m);
}

// the way out, on the wall behind you as you come in
export function doorway(B, leaf) {
  const z = -B.D / 2;
  B.box(0, 0, z + 0.03, 1.36, 2.35, 0.06, '#e6dccb');
  B.box(0, 0.02, z + 0.07, 1.14, 2.22, 0.04, leaf);
  B.box(0, 1.25, z + 0.1, 0.8, 0.75, 0.02, '#ffcf8f', { glow: 0.75 });
  B.box(0, 1.25, z + 0.115, 0.04, 0.75, 0.02, leaf);
  B.box(0.42, 1.02, z + 0.11, 0.06, 0.12, 0.05, '#c9a24a');
}
export const lampShade = (B, x, z, y, color = '#ffd9a0') => { B.box(x, y + 0.22, z, 0.02, B.H - y - 0.22, 0.02, '#1c1c1c'); B.box(x, y + 0.12, z, 0.2, 0.1, 0.2, '#2c3a3a'); B.box(x, y, z, 0.46, 0.12, 0.46, '#33474a'); B.box(x, y - 0.015, z, 0.34, 0.014, 0.34, color, { glow: 1.5 }); };

/* ------------------------------------------------------------ the Net Loft: living room, kitchen, bedroom, gun wall and a four-car garage */
export const HOUSE = { x0: -8, x1: 15.7, D: 12, H: 3.1, wall: 3.5, back: 0.4, den: -4.6, bays: [5.55, 8.35, 11.15, 13.95], bayZ: 3.1, max: 4 };
const HOOKS = { rifle: [-6.35, 2.42], shotgun: [-6.35, 2.08], smg: [-7.1, 1.7], pistol: [-6.2, 1.7], bat: [-5.15, 2.42], grenade: [-5.35, 1.62], sniper: [-6.35, 1.36], launcher: [-7.28, 2.3], molotov: [-5.1, 1.62] };
function buildHouse(group) {
  const { x0, x1, D, H, wall: W, back: A, den: E } = HOUSE, zf = -D / 2, zb = D / 2;
  // each lamp only lights its own room (the last number leaks a little through the openings)
  const live = [E - 4, W, zf, A], bed = [E, W, A, zb], den = [x0, E, A, zb], gar = [W, x1, zf, zb];
  const B = builder(x1 - x0, D, H, [   // power up a notch: this is a home, not a cellar
    [2.1, 2.3, -2.6, '#ffce96', 0.95, 2.6, live], [-1.2, 2.5, -2.4, '#ffd6a4', 0.7, 2.6, live], [-5.3, 2.05, -3.5, '#ffd9a8', 1.0, 2.0, live], [-7.6, 1.5, -3.5, '#ffe0b4', 0.5, 1.2, live], [3.0, 1.5, -5.4, '#ffb870', 0.7, 1.3, live], [-3.4, 1.7, -5.6, '#cfe0ff', 0.45, 2.0, live],
    [-0.6, 2.5, 3.2, '#ffcf98', 0.8, 2.4, bed], [-3.95, 1.05, 5.5, '#ffb870', 0.75, 1.2, bed], [2.3, 2.5, 2.8, '#ffe0b4', 0.6, 1.5, bed], [1.0, 1.8, 5.7, '#ffd0b0', 0.4, 1.8, bed],
    [-6.3, 2.6, 4.7, '#ffe2b8', 1.15, 1.9, den], [-6.3, 2.4, 1.8, '#ffce96', 0.45, 1.8, den],
    ...[5.55, 9.75, 13.95].flatMap((x) => [[x, 2.9, -2.4, '#f2f4ff', 0.62, 2.9, gar], [x, 2.9, 2.6, '#f2f4ff', 0.62, 2.9, gar]]),
  ].map((l) => { l[4] *= 1.28; l[5] *= 1.12; return l; }), x0);
  const { box, quad, solid, geom } = B, wood = '#9a6b40', dark = '#5a3a26', cream = '#dccfb4', teal = '#3f6f6a', brass = '#c9a24a', steel = '#8d9296', black = '#1d1f22'; B.paint.of = cream;
  const soft = (x, y, z, w, h, d, c, r = 0.06, o = {}) => geom(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).translate(x, y + h / 2, z), c, o);
  const cyl = (x, y, z, r, h, c, o = {}) => geom(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg || 18).translate(x, y + h / 2, z), c, o);
  const legs = (x, z, w, d, h, c, t = 0.05) => { for (const a of [-1, 1]) for (const b of [-1, 1]) box(x + a * (w / 2 - t), 0, z + b * (d / 2 - t), t, h, t, c); };
  const books = (x, y, z, n, along, seed = 0) => { let at = 0; for (let i = 0; i < n; i++) { const h = 0.17 + ((i * 7 + seed) % 5) * 0.022, w = 0.026 + ((i * 3 + seed) % 4) * 0.008, c = ['#7d2f22', '#24475a', '#c9a35c', '#3c5a44', '#d8cfba', '#51382a', '#8a6a86'][(i * 5 + seed) % 7]; if (along === 'x') box(x + at + w / 2, y, z, w, h, 0.15, c, { step: 1, kind: 0 }); else box(x, y, z + at + w / 2, 0.15, h, w, c, { step: 1, kind: 0 }); at += w + 0.004; } };
  const plant = (x, y, z, s, c = '#4d7a4a') => { cyl(x, y, z, 0.1 * s, 0.2 * s, '#b06a45', { r2: 0.13 * s }); for (let i = 0; i < 13; i++) { const t = i * 2.4, l = (0.34 + (i % 4) * 0.09) * s, g = new THREE.PlaneGeometry(0.11 * s, l, 1, 3), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const v = (p.getY(k) + l / 2) / l; p.setXYZ(k, p.getX(k) * (1 - Math.pow(Math.abs(v - 0.4) * 1.6, 2)), v * l * 0.9, v * v * l * 0.75); } g.computeVertexNormals(); geom(g.rotateY(t).translate(x, y + 0.18 * s, z), i % 3 ? c : '#6a9458', { both: true }); } };
  const frame = (x, y, z, w, h, side, c, art) => { const [n, u] = side === 'z+' ? [[0, 0, 1], 1] : side === 'z-' ? [[0, 0, -1], 1] : side === 'x+' ? [[1, 0, 0], 0] : [[-1, 0, 0], 0]; box(x, y, z, u ? w : 0.035, h, u ? 0.035 : w, c); const q = art; box(x + n[0] * 0.012, y + 0.05, z + n[2] * 0.012, u ? w - 0.1 : 0.035, h - 0.1, u ? 0.035 : w - 0.1, '#e9e1d0'); for (const [a, b, ww, hh, cc] of q) box(x + n[0] * 0.018 + (u ? a : 0), y + b, z + n[2] * 0.018 + (u ? 0 : a), u ? ww : 0.03, hh, u ? 0.03 : ww, cc, { kind: 0 }); };
  const boats = [[0, 0.12, 0.44, 0.1, '#2f6f74'], [-0.05, 0.22, 0.22, 0.05, '#c23418'], [-0.03, 0.27, 0.015, 0.2, '#33261a'], [0.04, 0.29, 0.1, 0.13, '#d9c9a8'], [0.14, 0.42, 0.08, 0.08, '#d9a02c']];
  const shade = (x, y, z, r = 0.2, h = 0.22, power = 1.15) => { cyl(x, y, z, r, h, '#ffd9a4', { r2: r * 0.72, glow: power, seg: 20 }); };
  const pendant = (x, z, y, c = '#33474a') => { cyl(x, y + 0.2, z, 0.008, H - y - 0.2, black); cyl(x, y, z, 0.21, 0.2, c, { r2: 0.05, seg: 22 }); cyl(x, y - 0.012, z, 0.18, 0.012, '#ffe0b0', { glow: 1.6, seg: 20 }); };
  const seaWindow = (axis, at, a, b, y0, y1, dir) => {      // a view of the gulf in a deep white frame, with curtains
    const m = (a + b) / 2, w = b - a, h = y1 - y0; if (axis === 'x') { box(at, y0 - 0.06, m, 0.06, h + 0.12, w + 0.12, '#e9e1d0'); if (dir > 0) quad([at + 0.035, y0, b], [0, 0, -w], [0, h, 0], '#ffffff', { glow: 1, kind: 4 }); else quad([at - 0.035, y0, a], [0, 0, w], [0, h, 0], '#ffffff', { glow: 1, kind: 4 }); box(at + dir * 0.05, y0, m, 0.03, h, 0.05, '#e9e1d0'); box(at + dir * 0.05, y0 + h * 0.52, m, 0.03, 0.04, w, '#e9e1d0'); box(at + dir * 0.1, y0 - 0.1, m, 0.22, 0.05, w + 0.2, '#e2d7bd'); }
    else { box(m, y0 - 0.06, at, w + 0.12, h + 0.12, 0.06, '#e9e1d0'); if (dir > 0) quad([a, y0, at + 0.035], [w, 0, 0], [0, h, 0], '#ffffff', { glow: 1, kind: 4 }); else quad([b, y0, at - 0.035], [-w, 0, 0], [0, h, 0], '#ffffff', { glow: 1, kind: 4 }); box(m, y0, at + dir * 0.05, 0.05, h, 0.03, '#e9e1d0'); box(m, y0 + h * 0.52, at + dir * 0.05, w, 0.04, 0.03, '#e9e1d0'); box(m, y0 - 0.1, at + dir * 0.1, w + 0.2, 0.05, 0.22, '#e2d7bd'); }
  };
  const curtain = (axis, at, c0, w, top, c, foot = 0.12) => { for (let i = 0, n = Math.round(w / 0.075); i < n; i++) { const o = c0 - w / 2 + (i + 0.5) * w / n; if (axis === 'x') cyl(at, foot, o, 0.045, top - foot, i % 2 ? c : c, { seg: 8 }); else cyl(o, foot, at, 0.045, top - foot, c, { seg: 8 }); } };

  /* ---- walls inside. Openings: hall to bedroom, living room to the gun wall, living room to the garage */
  const inner = (x, z, w, d, y = 0, h = H, c = cream) => { box(x, y, z, w, h, d, c, { kind: 0 }); };
  const run = (a, b, z) => { inner((a + b) / 2, z, b - a, 0.14); solid((a + b) / 2, z, b - a, 0.14, 3); box((a + b) / 2, 0, z, b - a, 0.11, 0.18, '#e9e1d0', { kind: 0 }); };
  run(x0, -6.95, A); run(-5.65, -0.65, A); run(0.75, W, A); inner(-6.3, A, 1.3, 0.14, 2.25, H - 2.25); inner(0.05, A, 1.4, 0.14, 2.25, H - 2.25);
  for (const [a, b] of [[-6.95, -5.65], [-0.65, 0.75]]) { for (const x of [a, b]) box(x, 0, A, 0.07, 2.3, 0.2, '#e9e1d0'); box((a + b) / 2, 2.22, A, b - a + 0.1, 0.09, 0.2, '#e9e1d0'); }
  inner(E, (A + zb) / 2, 0.14, zb - A); solid(E, (A + zb) / 2, 0.14, zb - A, 3);
  // the wall to the garage: a long window behind the sofa, keys, then the way through
  const gw = (a, b, y = 0, h = H) => { inner(W, (a + b) / 2, 0.16, b - a, y, h); }; gw(zf, -5.5); gw(-5.5, -2.45, 0, 0.95); gw(-5.5, -2.45, 2.35, H - 2.35); gw(-2.45, -0.95); gw(-0.95, A, 2.25, H - 2.25); gw(A, zb); solid(W, (zf - 0.95) / 2, 0.16, -0.95 - zf, 3); solid(W, (A + zb) / 2, 0.16, zb - A, 3);
  for (const z of [-5.5, -4.48, -3.47, -2.45]) box(W, 0.95, z, 0.2, 1.4, 0.05, black); for (const y of [0.93, 2.33]) box(W, y, -3.975, 0.22, 0.05, 3.1, black); for (const z of [-0.95, A - 0.03]) box(W, 0, z, 0.2, 2.3, 0.06, '#e9e1d0'); box(W, 2.22, (A - 0.95) / 2, 0.2, 0.08, 1.4, '#e9e1d0');

  /* ---- living room */
  solid(2.05, -4.5, 2.36, 0.95, 0.85);
  solid(2.05, -2.85, 1.2, 0.62, 0.45);      // sofa, table, rug, armchair, bed cover and curtains: decor.js
  solid(-0.35 - 0.55, -1.5, 0.86, 0.86, 0.8);
  // TV and its low cabinet, on the wall to the bedroom
  solid(2.1, 0.12, 2.1, 0.42, 0.5); soft(2.1, 0.14, 0.12, 2.1, 0.34, 0.4, wood, 0.02, { kind: 1 }); box(2.1, 0, 0.14, 1.9, 0.14, 0.3, dark); for (const x of [1.42, 2.1, 2.78]) { box(x, 0.18, -0.085, 0.64, 0.26, 0.015, '#a97a4c', { kind: 1 }); cyl(x, 0.3, -0.105, 0.014, 0.02, brass, { seg: 8 }); } box(2.1, 0.98, 0.295, 1.56, 0.92, 0.05, black, { kind: 0 }); box(2.1, 0.48, 0.1, 0.84, 0.07, 0.1, black, { kind: 0 }); plant(3.05, 0.48, 0.12, 0.6); books(1.18, 0.48, 0.14, 7, 'x', 2);
  // floor lamp, shelves with books and finds, pictures
  cyl(3.12, 0, -5.55, 0.15, 0.03, black); cyl(3.12, 0.03, -5.55, 0.012, 1.45, brass, { seg: 8 }); shade(3.12, 1.42, -5.55, 0.2, 0.26, 1.2);
  solid(-2.9, 0.18, 2.0, 0.34, 2); box(-2.9, 0, 0.18, 2.0, 0.1, 0.32, dark); for (const y of [0.1, 0.56, 1.02, 1.48, 1.94]) box(-2.9, y, 0.17, 2.0, 0.035, 0.3, wood); for (const x of [-3.88, -2.9, -1.92]) box(x, 0.1, 0.17, 0.035, 1.87, 0.3, wood); box(-2.9, 0.1, 0.32, 2.0, 1.86, 0.02, '#7a5232'); books(-3.8, 0.135, 0.17, 14, 'x', 1); books(-2.8, 0.595, 0.17, 18, 'x', 4); books(-3.8, 1.055, 0.17, 10, 'x', 3); books(-2.45, 1.515, 0.17, 9, 'x', 6); cyl(-3.3, 0.595, 0.15, 0.09, 0.2, '#7fa39a', { r2: 0.05 }); geom(new THREE.SphereGeometry(0.11, 18, 14).translate(-2.4, 1.165, 0.15), '#3f7a7a'); cyl(-2.6, 0.135, 0.15, 0.13, 0.22, '#b59a6a', { r2: 0.15 }); plant(-3.4, 1.515, 0.15, 0.5); soft(-3.15, 1.055, 0.15, 0.3, 0.2, 0.2, '#a8452c', 0.02); box(-2.3, 0.135, 0.15, 0.4, 0.18, 0.22, '#8a7a5c', { kind: 0 });
  frame(-4.75, 1.2, 0.3, 0.8, 0.62, 'z-', dark, boats); frame(1.75, 1.45, zf + 0.03, 0.62, 0.5, 'z+', black, [[0, 0.1, 0.4, 0.12, '#24475a'], [0.08, 0.24, 0.12, 0.12, '#d9a02c']]);
  pendant(-1.2, -2.4, 2.3);
  // by the door: mat, boots, hooks and coats, a bench
  box(0, 0, -5.45, 1.05, 0.014, 0.62, '#5b5345', { kind: 0 }); solid(-1.65, -5.72, 1.1, 0.42, 0.46); box(-1.65, 0.4, -5.72, 1.1, 0.05, 0.4, wood); legs(-1.65, -5.72, 1.04, 0.36, 0.4, dark); for (const x of [-2.0, -1.8]) { soft(x, 0, -5.66, 0.1, 0.09, 0.28, '#2f4a3d', 0.03); cyl(x, 0.05, -5.75, 0.055, 0.27, '#2f4a3d', { seg: 10 }); } box(-1.65, 1.72, zf + 0.03, 1.1, 0.1, 0.03, wood); for (const [x, c] of [[-2.05, '#c9921e'], [-1.6, '#3a4a55'], [-1.22, '#7d3a28']]) { cyl(x, 1.76, zf + 0.09, 0.012, 0.03, brass, { seg: 6 }); soft(x, 0.86, zf + 0.12, 0.32, 0.88, 0.13, c, 0.05); }
  box(3.41, 1.12, -1.68, 0.03, 0.56, 0.84, '#7a5a3a'); for (let i = 0; i < 4; i++) { const z = -1.98 + i * 0.2; cyl(3.37, 1.52, z, 0.008, 0.03, brass, { seg: 6 }); box(3.37, 1.36, z, 0.012, 0.15, 0.03, i === 1 ? '#c9921e' : steel, { kind: 0 }); box(3.37, 1.27, z, 0.018, 0.09, 0.055, ['#7d2f22', '#1d1f22', '#24475a', '#3c5a44'][i], { kind: 0 }); }

  /* ---- kitchen */
  const front = '#4f756e', top = '#d8ccb2';
  solid(-7.67, -3.55, 0.66, 4.5, 0.92); box(-7.68, 0.1, -3.55, 0.6, 0.78, 4.5, '#446660', { kind: 0 }); box(-7.72, 0, -3.55, 0.5, 0.1, 4.5, black, { kind: 0 }); soft(-7.66, 0.88, -3.55, 0.68, 0.045, 4.52, top, 0.012);
  for (let i = 0; i < 7; i++) { const z = -5.46 + i * 0.64; if (i === 4) continue; soft(-7.37, 0.13, z, 0.025, i % 3 ? 0.72 : 0.5, 0.6, front, 0.01); if (!(i % 3)) soft(-7.37, 0.66, z, 0.025, 0.19, 0.6, front, 0.01); geom(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 8).rotateX(Math.PI / 2).translate(-7.335, i % 3 ? 0.79 : 0.76, z), brass); }
  { const z = -2.9; box(-7.37, 0.12, z, 0.03, 0.74, 0.6, steel, { kind: 0 }); box(-7.35, 0.22, z, 0.02, 0.36, 0.46, '#17191c', { kind: 0 }); box(-7.33, 0.62, z, 0.03, 0.025, 0.46, '#cdd2d4', { kind: 0 }); box(-7.66, 0.925, z, 0.52, 0.012, 0.56, '#17191c', { kind: 0 }); for (const a of [-0.13, 0.13]) for (const b of [-0.14, 0.14]) cyl(-7.66 + a, 0.937, z + b, 0.075, 0.006, '#34383c'); cyl(-7.78, 0.945, z + 0.14, 0.085, 0.14, '#a8452c'); cyl(-7.78, 1.085, z + 0.14, 0.088, 0.012, '#8a3a26'); cyl(-7.78, 1.097, z + 0.14, 0.015, 0.025, black, { seg: 8 }); soft(-7.75, 1.95, z, 0.46, 0.28, 0.62, steel, 0.03); box(-7.85, 2.2, z, 0.24, H - 2.2, 0.26, steel, { kind: 0 }); }
  box(-7.64, 0.91, -4.18, 0.42, 0.02, 0.52, steel, { kind: 0 }); box(-7.64, 0.918, -4.18, 0.35, 0.014, 0.44, '#5d6468', { kind: 0 }); cyl(-7.88, 0.925, -4.18, 0.014, 0.28, brass, { seg: 8 }); geom(new THREE.TorusGeometry(0.07, 0.012, 8, 14, Math.PI).translate(-7.81, 1.2, -4.18), brass);
  seaWindow('x', x0 + 0.03, -5.1, -3.4, 1.18, 2.3, 1); plant(-7.82, 0.925, -5.05, 0.42, '#5a8a4a'); cyl(-7.78, 0.925, -4.72, 0.05, 0.13, '#e8e2d2'); for (let i = 0; i < 3; i++) box(-7.78 + (i - 1) * 0.02, 1.04, -4.72 + (i - 1) * 0.02, 0.012, 0.16, 0.03, wood, { kind: 0 });
  for (const y of [1.45, 1.86]) { box(-7.86, y, -1.95, 0.26, 0.03, 1.2, wood); for (let i = 0; i < 6; i++) { const z = -2.45 + i * 0.19; if (y < 1.6) { cyl(-7.86, y + 0.03, z, 0.045, 0.1, i % 2 ? '#e8e2d2' : '#7fa39a'); } else cyl(-7.86, y + 0.03, z, 0.055, 0.17 + (i % 3) * 0.03, ['#c9a35c', '#d8d2c4', '#a8452c'][i % 3], { r2: 0.05 }); } }
  soft(-7.7, 0.925, -2.2, 0.26, 0.2, 0.32, '#c9c2b0', 0.05); for (const a of [-0.05, 0.05]) box(-7.7 + a, 1.115, -2.2, 0.03, 0.02, 0.22, black, { kind: 0 }); soft(-7.7, 0.925, -1.65, 0.22, 0.3, 0.2, black, 0.03); cyl(-7.62, 0.94, -1.65, 0.05, 0.1, '#8fa3a8');
  solid(-7.62, -0.82, 0.76, 0.82, 1.9); soft(-7.62, 0.03, -0.82, 0.7, 1.86, 0.78, '#d8d4c6', 0.05); box(-7.262, 1.22, -0.82, 0.01, 0.012, 0.78, '#6d6a60', { kind: 0 }); for (const y of [0.75, 1.3]) cyl(-7.23, y, -0.52, 0.012, y > 1 ? 0.3 : 0.38, steel, { seg: 8 }); for (const [y, z, c] of [[1.55, -0.95, '#d9a02c'], [1.48, -0.75, '#a8452c'], [1.62, -0.7, '#e8e2d2']]) box(-7.265, y, z, 0.012, 0.1, 0.13, c, { kind: 0 });
  // island, stools, fruit
  solid(-5.35, -3.5, 0.95, 2.1, 0.94); box(-5.35, 0.08, -3.5, 0.78, 0.8, 1.94, '#8a5e3a', { kind: 1 }); box(-5.35, 0, -3.5, 0.68, 0.08, 1.84, black, { kind: 0 }); soft(-5.35, 0.88, -3.5, 0.98, 0.05, 2.14, top, 0.014); for (const z of [-4.12, -3.5, -2.88]) { soft(-4.945, 0.14, z, 0.02, 0.68, 0.58, '#976a43', 0.008, { kind: 1 }); }
  for (const z of [-4.05, -2.95]) { solid(-4.42, z, 0.34, 0.34, 0.68); cyl(-4.42, 0.63, z, 0.18, 0.05, wood); for (let i = 0; i < 4; i++) { const t = i * 1.571 + 0.78; box(-4.42 + Math.sin(t) * 0.13, 0, z + Math.cos(t) * 0.13, 0.026, 0.63, 0.026, black, { kind: 0 }); } geom(new THREE.TorusGeometry(0.15, 0.009, 6, 20).rotateX(Math.PI / 2).translate(-4.42, 0.22, z), brass); }
  cyl(-5.3, 0.93, -3.95, 0.1, 0.07, '#8fa89a', { r2: 0.17 }); for (const [a, b, c] of [[0, 0, '#c9702a'], [0.08, 0.04, '#c9702a'], [-0.06, 0.06, '#8fae44'], [0.02, -0.08, '#a8452c'], [-0.07, -0.05, '#c9702a']]) geom(new THREE.SphereGeometry(0.043, 12, 10).translate(-5.3 + a, 1.02, -3.95 + b), c); box(-5.45, 0.93, -3.1, 0.3, 0.022, 0.42, '#a97a4c', { kind: 1 }); box(-5.42, 0.952, -3.05, 0.1, 0.07, 0.2, '#c49a5a', { kind: 0 }); box(-5.55, 0.952, -3.15, 0.022, 0.012, 0.26, steel, { kind: 0 });
  for (const z of [-4.1, -2.95]) pendant(-5.35, z, 1.95, '#4f756e');
  box(-5.2, 0.9, zf + 0.03, 1.2, 0.03, 0.02, '#e2d7bd'); seaWindow('z', zf + 0.03, -4.6, -2.7, 0.95, 2.3, 1); geom(new THREE.CylinderGeometry(0.014, 0.014, 2.8, 8).rotateZ(Math.PI / 2).translate(-3.65, 2.57, zf + 0.13), brass);

  /* ---- bedroom */
  box(-1.9, 0, 3.7, 2.9, 0.014, 2.3, '#8d8468', { step: 0.35, kind: 0 }); box(-1.9, 0.014, 3.7, 2.7, 0.004, 2.1, '#d2c6a8', { step: 0.35, kind: 0 });
  solid(-2.6, 4.87, 1.96, 2.2, 0.62); soft(-2.6, 0.12, 4.85, 1.92, 0.2, 2.16, wood, 0.03, { kind: 1 }); soft(-2.6, 0.3, 4.85, 1.8, 0.2, 2.06, '#e9e1d0', 0.07); for (const x of [-3.5, -1.7]) for (const z of [3.9, 5.8]) box(x, 0, z, 0.07, 0.13, 0.07, dark);
  for (const x of [-3.95, -1.25]) { solid(x, 5.68, 0.46, 0.42, 0.5); soft(x, 0.12, 5.68, 0.44, 0.38, 0.4, wood, 0.02, { kind: 1 }); box(x, 0.3, 5.475, 0.38, 0.14, 0.012, '#a97a4c'); cyl(x, 0.36, 5.462, 0.012, 0.015, brass, { seg: 8 }); for (const a of [-0.17, 0.17]) box(x + a, 0, 5.68, 0.04, 0.12, 0.3, dark); cyl(x, 0.5, 5.7, 0.05, 0.2, '#7fa39a', { r2: 0.03 }); shade(x, 0.68, 5.7, 0.13, 0.17, 1.1); } box(-1.18, 0.5, 5.56, 0.14, 0.03, 0.19, '#7d2f22', { kind: 0 });
  seaWindow('z', zb - 0.03, -0.55, 1.35, 0.95, 2.35, -1); geom(new THREE.CylinderGeometry(0.014, 0.014, 3.0, 8).rotateZ(Math.PI / 2).translate(0.4, 2.62, zb - 0.14), brass);
  solid(0.4, 5.62, 1.3, 0.46, 0.8); soft(0.4, 0.1, 5.68, 1.3, 0.66, 0.42, wood, 0.02, { kind: 1 }); for (const y of [0.15, 0.45]) for (const x of [0.08, 0.72]) { box(x, y, 5.462, 0.58, 0.26, 0.014, '#a97a4c'); cyl(x, y + 0.13, 5.45, 0.013, 0.014, brass, { seg: 8 }); } plant(0.85, 0.76, 5.7, 0.55); books(-0.15, 0.76, 5.7, 5, 'x', 5); geom(new THREE.TorusGeometry(0.05, 0.02, 8, 16).rotateX(Math.PI / 2).translate(0.35, 0.78, 5.6), brass);
  // open wardrobe: what you can wear is what hangs there
  { const x = 3.1, z0 = 1.75, z1 = 4.35, m = (z0 + z1) / 2, L = z1 - z0; solid(x, m, 0.64, L, 2.2); box(x, 0, m, 0.62, 0.09, L, dark); box(x, 2.2, m, 0.62, 0.05, L, '#8a5e3a'); box(x + 0.28, 0.09, m, 0.03, 2.12, L, '#6f4a2e'); for (const z of [z0, m + 0.45, z1]) box(x, 0.09, z, 0.62, 2.12, 0.04, '#8a5e3a'); geom(new THREE.CylinderGeometry(0.014, 0.014, L, 8).rotateX(Math.PI / 2).translate(x, 1.92, m), brass);
    ['#8a4f2a', '#22242a', '#2c3444', '#e6cf9c', '#d09a1c', '#54533d', '#2f6b4f', '#1f4f7a', '#a83a22'].forEach((c, i) => { const z = z0 + 0.17 + i * 0.165; soft(x - 0.02, 0.98 + (i % 3) * 0.07, z, 0.46, 0.86 - (i % 3) * 0.07, 0.075, c, 0.035); geom(new THREE.TorusGeometry(0.025, 0.004, 5, 10).rotateY(Math.PI / 2).translate(x, 1.885, z), steel); });
    for (const y of [0.42, 0.8, 1.2, 1.6]) box(x, y, (m + 0.45 + z1) / 2, 0.58, 0.03, z1 - m - 0.45, '#8a5e3a'); for (const [y, c] of [[0.45, '#d8d2c4'], [0.83, '#3a6b70'], [1.23, '#a8604a']]) for (let i = 0; i < 3; i++) soft(x - 0.03, y + i * 0.065, (m + 0.45 + z1) / 2, 0.4, 0.06, 0.5, i % 2 ? c : '#b9ad92', 0.025); cyl(x - 0.05, 1.63, 3.85, 0.16, 0.03, '#26343d'); cyl(x - 0.05, 1.66, 3.85, 0.1, 0.09, '#26343d', { r2: 0.085 }); for (let i = 0; i < 4; i++) for (const a of [-0.05, 0.05]) soft(x - 0.06, 0.09, z0 + 0.25 + i * 0.36 + a, 0.27, 0.09, 0.085, ['#4a3524', '#17150f', '#2f4a3d', '#8d8f92'][i], 0.035); }
  frame(2.2, 1.35, A + 0.09, 0.7, 0.56, 'z+', brass, [[0, 0.12, 0.44, 0.14, '#7fa39a'], [-0.08, 0.26, 0.16, 0.12, '#d9c08a']]); pendant(-0.6, 3.2, 2.35, '#d8ccb2');

  /* ---- the gun wall */
  box(-6.3, 1.3, zb - 0.03, 3.1, 1.45, 0.05, '#7f6a4c', { kind: 0 }); for (let i = 0; i < 6; i++) box(-6.3, 1.38 + i * 0.24, zb - 0.058, 3.05, 0.012, 0.008, '#5d4c35', { kind: 0 }); box(-6.3, 2.8, zb - 0.16, 3.0, 0.05, 0.12, black, { kind: 0 }); box(-6.3, 2.79, zb - 0.16, 2.8, 0.012, 0.08, '#ffe6bd', { glow: 1.6 });
  solid(-6.3, 5.62, 3.2, 0.62, 0.95); soft(-6.3, 0.88, 5.62, 3.2, 0.06, 0.64, wood, 0.012, { kind: 1 }); for (const x of [-7.35, -5.25]) { box(x, 0.02, 5.66, 0.9, 0.86, 0.52, '#3f4640', { kind: 0 }); for (let i = 0; i < 3; i++) { box(x, 0.08 + i * 0.27, 5.395, 0.84, 0.24, 0.015, '#4d564d', { kind: 0 }); box(x, 0.24 + i * 0.27, 5.38, 0.26, 0.018, 0.02, steel, { kind: 0 }); } } box(-6.3, 0.16, 5.7, 1.2, 0.03, 0.42, dark); for (let i = 0; i < 4; i++) box(-6.7 + i * 0.27, 0.19, 5.68, 0.22, 0.16, 0.3, ['#4d5a3c', '#5b4a30', '#4d5a3c', '#7d3a28'][i], { kind: 0 });
  box(-6.35, 0.945, 5.55, 1.0, 0.008, 0.36, '#3f5a52', { kind: 0 }); for (let i = 0; i < 6; i++) cyl(-7.5 + i * 0.05, 0.94, 5.5, 0.008, 0.06, brass, { seg: 8 }); soft(-5.1, 0.94, 5.65, 0.34, 0.17, 0.24, '#4d5a3c', 0.02); cyl(-5.55, 0.94, 5.72, 0.03, 0.14, '#c9921e');
  for (const [k, [x, y]] of Object.entries(HOOKS)) { const w = { rifle: 0.62, shotgun: 0.7, smg: 0.34, pistol: 0.12, bat: 0.1, grenade: 0.1, sniper: 0.6, launcher: 0.6, molotov: 0.1 }[k]; for (const s of [-1, 1]) box(x + s * w / 2, y - 0.04, zb - 0.085, 0.018, 0.035, 0.06, black, { kind: 0 }); }
  solid(-7.75, 2.5, 0.46, 1.5, 1.9); for (const y of [0.1, 0.6, 1.1, 1.6]) { box(-7.75, y, 2.5, 0.44, 0.03, 1.5, '#4d564d', { kind: 0 }); for (let i = 0; i < 5; i++) { const h = 0.18 + ((i + y * 10) % 3) * 0.06; if ((i + Math.round(y * 4)) % 4) soft(-7.73, y + 0.03, 1.92 + i * 0.29, 0.34, h, 0.24, ['#4d5a3c', '#7a6a48', '#38424a', '#7d3a28'][(i + Math.round(y * 3)) % 4], 0.015); } } for (const z of [1.76, 3.24]) for (const x of [-7.94, -7.55]) box(x, 0, z, 0.035, 1.9, 0.035, black, { kind: 0 });
  box(-6.3, 0, 3.6, 1.7, 0.012, 1.1, '#5b5345', { kind: 0 }); solid(-4.95, 2.0, 0.42, 0.42, 1); cyl(-4.95, 0, 2.0, 0.19, 0.03, black); cyl(-4.95, 0.03, 2.0, 0.02, 0.95, black, { seg: 8 }); soft(-4.95, 0.95, 2.0, 0.26, 0.5, 0.44, '#54533d', 0.08); for (const z of [1.87, 2.13]) soft(-5.1, 1.0, z, 0.06, 0.18, 0.12, '#46452f', 0.02);

  /* ---- garage: four bays, roller doors to the lane, a bench, tyres */
  for (let i = 0; i < 4; i++) {
    const x = HOUSE.bays[i]; for (const s of [-1.3, 1.3]) if (i === 0 || s > 0) box(x + s, 0.002, HOUSE.bayZ, 0.07, 0.004, 5.2, '#d9b84a', { kind: 0 }); box(x, 0.002, HOUSE.bayZ - 2.6, 2.6, 0.004, 0.07, '#d9b84a', { kind: 0 }); box(x, 0, 5.6, 1.6, 0.1, 0.14, '#c9b04a', { kind: 0 });
    sign(group, String(i + 1), 0.5, 0.5, x, 2.3, zb - 0.02, Math.PI, '#d8d2c4', '#24475a'); box(x, 0.012, HOUSE.bayZ + 0.2, 0.7, 0.002, 0.9, '#4a4844', { kind: 0 });
  }
  for (const [a, b] of [[4.2, 8.9], [10.2, 14.9]]) { const m = (a + b) / 2; box(m, 0, zf + 0.05, b - a + 0.24, 2.75, 0.08, '#4d5350', { kind: 0 }); for (let i = 0; i < 17; i++) geom(new THREE.CylinderGeometry(0.075, 0.075, b - a, 7, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI).translate(m, 0.1 + i * 0.155, zf + 0.08), i > 9 && i < 12 ? '#c9d6d8' : '#9ba39c', i > 9 && i < 12 ? { glow: 0.55 } : {}); box(m, 0.05, zf + 0.16, b - a, 0.05, 0.04, black, { kind: 0 }); box(m, 2.72, zf + 0.2, b - a + 0.3, 0.34, 0.36, '#59615c', { kind: 0 }); }
  for (const x of [5.55, 9.75, 13.95]) for (const z of [-2.4, 2.6]) { box(x, 2.93, z, 0.2, 0.05, 2.3, '#c9cdca', { kind: 0 }); box(x, 2.915, z, 0.12, 0.014, 2.2, '#f6f8ff', { glow: 1.6 }); }
  solid(15.38, -1.6, 0.62, 2.8, 0.92); soft(15.38, 0.86, -1.6, 0.64, 0.06, 2.8, wood, 0.012, { kind: 1 }); for (const z of [-2.7, -0.5]) box(15.4, 0, z, 0.54, 0.86, 0.5, '#8a2f1f', { kind: 0 }); for (const z of [-2.7, -0.5]) for (let i = 0; i < 4; i++) box(15.115, 0.08 + i * 0.2, z, 0.015, 0.17, 0.44, '#a33a27', { kind: 0 }); box(15.66, 1.2, -1.6, 0.03, 1.1, 2.7, '#7f6a4c', { kind: 0 });
  for (let i = 0; i < 9; i++) { const z = -2.75 + i * 0.29, h = 0.2 + (i % 4) * 0.07; box(15.63, 1.65 - h / 2 + (i % 2) * 0.22, z, 0.02, h, 0.028, i % 3 ? steel : '#a8452c', { kind: 0 }); if (i % 2) box(15.63, 1.65 + h / 2 - 0.02, z, 0.024, 0.05, 0.08, steel, { kind: 0 }); } soft(15.35, 0.92, -2.4, 0.3, 0.2, 0.46, '#a83a22', 0.02); cyl(15.4, 0.92, -1.2, 0.06, 0.2, '#4d5a3c'); cyl(15.3, 0.92, -0.95, 0.05, 0.16, '#c9921e'); box(15.4, 0.92, -1.75, 0.2, 0.14, 0.24, '#38424a', { kind: 0 });
  solid(15.2, 1.05 - 5.4, 0.8, 0.8, 0.9); for (let i = 0; i < 4; i++) geom(new THREE.TorusGeometry(0.27, 0.1, 10, 24).rotateX(Math.PI / 2).translate(15.2, 0.1 + i * 0.2, -4.35), '#26262a');
  solid(9.55, -5.55, 0.62, 0.5, 1); cyl(9.42, 0, -5.6, 0.2, 0.62, '#2f5a6a'); cyl(9.42, 0.62, -5.6, 0.2, 0.02, '#23424e'); soft(9.8, 0, -5.55, 0.2, 0.4, 0.34, '#a83a22', 0.03);
  frame(W + 0.1, 1.3, 2.4, 1.1, 0.7, 'x+', black, [[0, 0.1, 0.8, 0.16, '#a8452c'], [0.1, 0.26, 0.4, 0.13, '#a8452c'], [-0.25, 0.07, 0.15, 0.15, '#1d1f22'], [0.25, 0.07, 0.15, 0.15, '#1d1f22']]);
  sign(group, 'KEEP IT DRY|KEEP IT TIDY', 1.4, 0.6, 12.55 - 3.0, 2.05, zf + 0.03, 0, '#e8c467', '#33261a');

  /* ---- floors, outer walls, ceiling: after the furniture, so they know what stands on them */
  const planks = (a, b, z0, z1, w, c1, c2) => { for (let i = 0, x = a; x < b - 1e-6; i++, x += w) quad([x, 0, z1], [Math.min(w, b - x), 0, 0], [0, 0, z0 - z1], i % 3 === 1 ? c2 : c1, { step: 0.3, kind: 1 }); };
  planks(E - 0.0, W, zf, A, 0.24, '#a8744a', '#98683f'); planks(x0, W, A, zb, 0.24, '#9c6c45', '#8f623c');
  quad([x0, 0, A], [E - x0, 0, 0], [0, 0, zf - A], '#b9ad92', { step: 0.3, kind: 2 }); quad([W, 0, zb], [x1 - W, 0, 0], [0, 0, zf - zb], '#8b8a84', { step: 0.4, kind: 0 });
  quad([x0, H, zf], [W - x0, 0, 0], [0, 0, D], '#d9cfb8', { step: 0.6, kind: 0 }); quad([W, H, zf], [x1 - W, 0, 0], [0, 0, D], '#a9aaa4', { step: 0.7, kind: 0 }); for (const x of [-6.2, -3.4, -0.4, 2.4]) box(x, H - 0.16, (zf + A) / 2, 0.14, 0.16, A - zf, '#7a5232');
  const w1 = (o, u, low, high) => { quad(o, u, [0, 1.0, 0], low, { kind: 0 }); quad([o[0], 1.0, o[2]], u, [0, H - 1.0, 0], high, { kind: 0 }); };
  w1([x0, 0, A], [0, 0, zf - A], '#cbbfa4', cream); w1([x0, 0, zb], [0, 0, A - zb], '#5f6b5a', '#c9bfa6'); w1([x0, 0, zf], [W - x0, 0, 0], teal, cream); w1([W, 0, zf], [x1 - W, 0, 0], '#6d7672', '#c4c3ba'); w1([x1, 0, zf], [0, 0, D], '#6d7672', '#c4c3ba'); w1([x1, 0, zb], [W - x1, 0, 0], '#6d7672', '#c4c3ba'); w1([W, 0, zb], [E - W, 0, 0], '#7d9088', cream); w1([E, 0, zb], [x0 - E, 0, 0], '#5f6b5a', '#c9bfa6');
  for (const [o, u] of [[[x0 + 0.01, 0, A], 'x'], [[x0, 0, zf + 0.01], 'z']]) if (u === 'z') box((x0 + W) / 2, 1.0, zf + 0.012, W - x0, 0.05, 0.024, '#e9e1d0');
  doorway(B, '#2f6f74');
  for (const [x, z, c] of [[-0.92, -5.78, '#8fb3bb'], [-0.9, -5.55, '#d99a7c']]) { cyl(x, 0, z, 0.085, 0.19, '#c3c8cb'); cyl(x, 0.19, z, 0.076, 0.004, c); } box(-0.9, 0.2, -5.56, 0.2, 0.014, 0.03, wood);      // paint for the walls
  B.kit = { box, quad, geom, soft, cyl, legs, pendant, curtain };
  sign(group, 'TIDE TABLES|HW 06:12  LW 12:40|HW 18:31  LW 00:55', 0.8, 0.5, 1.0 + 1.75, 1.75, zf + 0.03, 0, '#e9dfca', '#1f4f5c');
  return B;
}

const ROOMS = {
  safehouse: {
    build: buildHouse, cameraDist: 2.9,
    spots: [{ id: 'bed', x: -1.3, z: 2.6, r: 1.3, label: 'Sleep' }, { id: 'wardrobe', x: 2.0, z: 2.6, r: 1.15, label: 'Change clothes' }, { id: 'garage', x: 2.95, z: -1.5, r: 1.0, label: 'Garage keys' }, { id: 'decor', x: -1.5, z: -4.95, r: 0.8, label: 'Decorate' }, { id: 'shelf', x: -3.9, z: 1.9, r: 0.95, label: 'Trophy shelf' }, { id: 'arms', x: -6.3, z: 4.5, r: 1.4, label: 'Weapon wall' }, { id: 'tv', x: 2.1, z: -0.75, r: 0.75, label: 'Change the channel' }, ...HOUSE.bays.map((x, i) => ({ id: 'bay', bay: i, x, z: -0.35, r: 1.25, label: null }))],
    // where the crew spends its time: on the sofa, at the island, among the cars
    hang: [{ x: 1.4, z: -4.42, h: 0.12, y: -0.44, sit: true }, { x: -4.35, z: -2.35, h: -1.9 }, { x: 7.1, z: -1.3, h: 0.5 }],
  },

  store: {
    build(group) {
      const B = builder(10, 8, 3.1, [[-2.5, 2.8, -0.5, '#fff0d8', 0.55, 2.4], [2.2, 2.8, -0.5, '#fff0d8', 0.5, 2.2], [2.8, 2.2, 2.6, '#ffd8a0', 0.45, 1.4], [-4.4, 1.4, 1, '#bfe4ff', 0.35, 1.2]]);
      const goods = ['#c23418', '#e5c46a', '#2f7a78', '#e9e1d0', '#5b6f54', '#c98a1e', '#1f4f7a', '#b9653f'];
      let k = 3; const pick = () => goods[(k = (k * 5 + 3) % 97) % goods.length];
      // two aisles stocked from both sides
      for (const x of [-2.6, -0.6]) {
        B.solid(x, 0.2, 0.7, 3.6); B.box(x, 0, 0.2, 0.08, 1.6, 3.6, '#d8d2c4'); B.box(x, 0, 0.2, 0.7, 0.14, 3.6, '#8d8779');
        for (const y of [0.55, 1.0, 1.45]) B.box(x, y - 0.03, 0.2, 0.7, 0.03, 3.6, '#e8e3d6');
        for (const y of [0.14, 0.55, 1.0, 1.45]) for (const side of [-0.2, 0.2]) for (let i = 0; i < 10; i++) { const h = 0.18 + ((i * 7 + y * 10) % 4) * 0.045; B.box(x + side, y, -1.42 + i * 0.36, 0.24, h, 0.25 + (i % 3) * 0.035, pick(), { step: 1, kind: 3 }); }
      }
      // drinks fridge down the left wall
      B.solid(-4.65, 0.4, 0.7, 4.4); B.box(-4.65, 0, 0.4, 0.66, 2.25, 4.4, '#cfd4d6');
      for (let i = 0; i < 4; i++) {
        const z = -1.25 + i * 1.1;
        B.box(-4.31, 0.2, z, 0.02, 1.85, 0.98, '#bfe6f2', { glow: 0.55 });
        for (const y of [0.3, 0.75, 1.2, 1.65]) { B.box(-4.29, y - 0.04, z, 0.02, 0.025, 0.98, '#7b8a92', { glow: 0.6 }); for (let j = 0; j < 5; j++) B.box(-4.28, y, z - 0.38 + j * 0.19, 0.03, 0.3, 0.11, pick(), { glow: 0.8, kind: 3 }); }
        B.box(-4.27, 0.95, z + 0.45, 0.04, 0.45, 0.04, '#2b3034');
      }
      // counter and till
      B.solid(2.9, 1.75, 2.8, 0.7, 1.05);
      B.box(2.9, 0, 1.75, 2.8, 0.98, 0.62, '#3f6f6a'); B.box(2.9, 0.98, 1.72, 2.94, 0.07, 0.76, '#d9c9a8'); B.box(2.9, 0.42, 1.43, 2.8, 0.18, 0.02, '#e5c46a');
      B.box(3.45, 1.05, 1.8, 0.46, 0.2, 0.4, '#3a3f45'); B.box(3.45, 1.25, 1.92, 0.36, 0.2, 0.1, '#22262a'); B.box(3.45, 1.29, 1.86, 0.28, 0.12, 0.02, '#8fe0a0', { glow: 0.9 });
      for (let i = 0; i < 5; i++) B.box(1.75 + i * 0.22, 1.05, 1.62, 0.16, 0.14 + (i % 2) * 0.06, 0.16, pick(), { kind: 3 });
      // shelves behind the clerk
      for (const y of [1.15, 1.65, 2.15]) { B.box(3.0, y - 0.04, 3.82, 3.4, 0.04, 0.34, '#6b4a30'); for (let i = 0; i < 16; i++) B.box(1.45 + i * 0.205, y, 3.82, 0.12, 0.22 + (i % 3) * 0.07, 0.12, pick(), { step: 1, kind: 3 }); }
      // produce by the door
      B.solid(3.9, -3.2, 1.6, 0.9, 0.8); B.box(3.9, 0, -3.3, 1.6, 0.6, 0.7, '#8a5a38'); for (let i = 0; i < 24; i++) B.box(3.22 + (i % 8) * 0.19, 0.6, -3.52 + Math.floor(i / 8) * 0.2, 0.15, 0.13, 0.15, ['#e08a2a', '#b8cc4a', '#c23418'][Math.floor(i / 8)]);
      for (const [x, z] of [[-2.5, -0.5], [2.2, -0.5]]) { B.box(x, 3.04, z, 0.3, 0.05, 2.2, '#fff6e4', { glow: 1.4 }); B.box(x, 3.06, z, 0.42, 0.03, 2.3, '#8d8779'); }
      doorway(B, '#b98a3e');
      B.shell('#e3d6b8', '#cfc6b2', '#d6ccb6', '#b98a3e', 0, '#8f9e98');
      sign(group, 'PENNY TIDE', 2.6, 0.55, -1.6, 2.55, 3.98, Math.PI, '#e8c467', '#33261a');
      sign(group, 'NO REFUNDS|NO CREDIT|NO PARROTS', 1.2, 0.9, 4.97, 1.85, 0.4, -Math.PI / 2, '#e9dfca', '#8c3a24');
      return B;
    },
    keeper: { x: 3.0, z: 2.75, h: Math.PI, look: 4 },
    spots: [{ id: 'till', x: 3.0, z: 0.7, r: 1.7, label: null }],
  },

  weapons: {
    build(group) {
      const B = builder(8, 7, 3, [[0, 2.4, -0.4, '#ffd6a4', 1.25, 2.8], [-2.2, 2.3, 2.4, '#ffcf98', 1.0, 1.7], [2.2, 2.3, 2.4, '#ffcf98', 1.0, 1.7], [0, 2.5, -2.6, '#cfe0ff', 0.4, 2]]);
      const metal = '#2a2e33', wood = '#8a5a34';
      // counter with a lit glass case
      B.solid(0, 1.35, 4.4, 0.72, 1.05);
      B.box(0, 0, 1.35, 4.4, 0.62, 0.66, '#6b4a30'); B.box(0, 0.62, 1.35, 4.3, 0.02, 0.6, '#d9c9a8', { glow: 0.55 });
      for (let i = 0; i < 6; i++) { const x = -1.7 + i * 0.68; B.box(x, 0.66, 1.3, 0.26, 0.06, 0.09, metal); B.box(x - 0.08, 0.66, 1.4, 0.08, 0.05, 0.14, metal); }
      B.box(0, 0.94, 1.35, 4.5, 0.07, 0.76, '#4a3322'); for (const x of [-2.2, -0.73, 0.73, 2.2]) B.box(x, 0.62, 1.04, 0.05, 0.32, 0.05, '#8b8f94');
      B.box(1.6, 1.01, 1.4, 0.34, 0.16, 0.3, '#47503a'); B.box(-1.5, 1.01, 1.35, 0.4, 0.09, 0.28, '#b98a3e');
      // pegboard and the racked stock
      B.box(0, 0.95, 3.46, 6.6, 1.75, 0.06, '#9b8264');
      const long = (x, y) => { B.box(x, y, 3.39, 0.62, 0.11, 0.07, metal); B.box(x + 0.48, y + 0.025, 3.39, 0.36, 0.05, 0.05, metal); B.box(x - 0.45, y - 0.06, 3.39, 0.32, 0.14, 0.06, wood); B.box(x + 0.05, y - 0.18, 3.39, 0.08, 0.2, 0.06, metal); };
      const hand = (x, y) => { B.box(x, y, 3.39, 0.3, 0.09, 0.07, metal); B.box(x - 0.1, y - 0.16, 3.39, 0.09, 0.18, 0.06, wood); };
      for (const x of [-2.4, -0.9]) { long(x, 2.3); long(x, 1.85); }
      for (let i = 0; i < 4; i++) { hand(0.5 + i * 0.55, 2.35); hand(0.5 + i * 0.55, 1.95); }
      for (let i = 0; i < 3; i++) { const x = 2.75 + i * 0.2; B.box(x, 1.2, 3.39, 0.07, 0.5, 0.07, '#b98a5a'); B.box(x, 1.7, 3.39, 0.11, 0.55, 0.11, '#b98a5a'); }
      for (let i = 0; i < 14; i++) B.box(-2.9 + i * 0.3, 1.05, 3.36, 0.24, 0.16 + (i % 3) * 0.05, 0.16, ['#47503a', '#b98a3e', '#7d2f22'][i % 3]);
      // vests on stands, crates, ammo shelves
      for (const [x, z, cloth] of [[-3.25, -1.4, '#6d7a4e'], [-3.25, -0.2, '#4a5d73']]) {
        B.solid(x, z, 0.4, 0.62); B.box(x, 0, z, 0.4, 0.04, 0.4, metal); B.box(x, 0.04, z, 0.06, 0.95, 0.06, metal);
        B.box(x, 0.95, z, 0.26, 0.34, 0.46, cloth); B.box(x, 1.29, z, 0.28, 0.2, 0.56, cloth); for (const dz of [-0.17, 0.17]) B.box(x, 1.49, z + dz, 0.24, 0.14, 0.11, cloth);
        for (const dz of [-0.13, 0.13]) B.box(x + 0.15, 1.02, z + dz, 0.05, 0.19, 0.19, '#b9a77c');
      }
      for (const [x, y, z, s] of [[3.35, 0, 0.6, 0.8], [3.35, 0.8, 0.6, 0.55], [3.3, 0, 1.6, 0.65]]) { B.box(x, y, z, s, s, s, '#8a6a40'); B.box(x, y + s * 0.42, z, s + 0.02, s * 0.12, s + 0.02, '#5c4428'); }
      B.solid(3.35, 1.05, 0.85, 1.9, 1);
      B.solid(3.65, -1.8, 0.6, 2.0); for (const y of [0.5, 1.05, 1.6]) { B.box(3.7, y - 0.05, -1.8, 0.56, 0.05, 2.0, metal); for (let i = 0; i < 6; i++) B.box(3.66, y, -2.62 + i * 0.32, 0.38, 0.2 + (i % 2) * 0.1, 0.24, ['#47503a', '#7d2f22', '#b98a3e'][(i + Math.round(y)) % 3]); }
      for (const z of [-2.8, -0.8]) B.box(3.66, 0, z, 0.5, 1.9, 0.06, metal);
      B.box(0, 0, -0.2, 2.2, 0.012, 1.3, '#47503a'); B.box(0, 0.012, -0.2, 1.9, 0.006, 1.0, '#7d2f22');
      lampShade(B, 0, -0.4, 2.62); for (const x of [-2.6, 2.6]) lampShade(B, x, 2.4, 2.45, '#ffe2ae');
      doorway(B, '#33383b');
      B.shell('#b9b7a4', '#a27a52', '#b0a690', '#5f6b52', 0.3, '#8e6a48');
      sign(group, 'BALLAST ARMS', 2.6, 0.46, 0, 2.74, 3.47, Math.PI, '#20262b', '#e8dcc0');
      sign(group, 'PAY BEFORE|YOU POINT', 1.1, 0.7, -3.97, 1.8, 1.4, Math.PI / 2, '#e9dfca', '#20262b');
      return B;
    },
    keeper: { x: -0.35, z: 2.3, h: Math.PI, look: 6 },
    spots: [{ id: 'counter', x: 0, z: 0.45, r: 1.3, label: 'Browse the counter' }],
  },
};

export function createPlaces(g, jobs, { makePedestrian = g.people ? createPedestrian : null, random = Math.random } = {}) {
  const say = (...a) => g.say?.(...a);
  const built = {}, cooldown = {}, stored = { coat: null, garage: null, cars: [], fit: null, stash: [], away: false, own: [] }, hold = { x: 0, z: 0 };
  const me = { x: 0, z: 0, mode: 'foot', yaw: 0, aiming: false };
  const rob = { progress: 0, going: false, door: null };
  let door = null, room = null, at = null, spot = null, menu = null, pending = false, inside = null;

  /* ---------------- wardrobe: recolour the clothes, leave skin alone */
  const coat = { colour: { value: new THREE.Color() }, mix: { value: 0 } };
  let dressed = false;
  function wear(hex) {
    stored.coat = hex;
    if (g.player?.wear) { g.player.wear(hex); return; }      // (an outfit keeps its own cut; the colour is the shirt under it)
    if (hex) coat.colour.value.set(hex);
    coat.mix.value = hex ? 1 : 0;
    if (dressed || !hex) return;
    g.player?.object3D?.traverse((m) => {
      if (!m.isSkinnedMesh || !m.material.userData.cloth) return;
      const mat = m.material.clone();
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.coatColour = coat.colour; sh.uniforms.coatMix = coat.mix;
        sh.fragmentShader = 'uniform vec3 coatColour;uniform float coatMix;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb; float rg = c.r / max(c.g, 1e-4), gb = c.g / max(c.b, 1e-4);
            float skin = smoothstep(1.2, 1.4, rg) * (1.0 - smoothstep(2.6, 3.0, rg)) * smoothstep(1.02, 1.15, gb) * smoothstep(0.05, 0.11, c.r);
            diffuseColor.rgb = mix(c, coatColour * (0.25 + 2.6 * pow(dot(c, vec3(0.3, 0.6, 0.1)), 0.6)), coatMix * (1.0 - skin)); }`);
      };
      mat.customProgramCacheKey = () => 'wardrobe';
      m.material = mat; dressed = true;
    });
  }

  const nameOf = (type) => (FLEET[type]?.name ? `the ${FLEET[type].name}` : type), Cap = (t) => t[0].toUpperCase() + t.slice(1);
  function fit(id) { const w = WARDROBE[id] || null; stored.fit = w ? id : null; g.player?.outfit?.(w); }
  jobs.extra('places', () => ({ own: [...stored.own], coat: stored.coat, fit: stored.fit, stash: [...stored.stash], cars: stored.cars.map((c) => ({ ...c })), garage: stored.garage, cooldown: { ...cooldown } }), (o) => {
    if (!o) return;
    stored.garage = typeof o.garage === 'string' && FLEET[o.garage] ? o.garage : null;
    // saves from before the garage had room for more held one name
    stored.cars = (Array.isArray(o.cars) ? o.cars : stored.garage ? [{ type: stored.garage }] : []).filter((c) => c && FLEET[c.type]).slice(0, HOUSE.max).map((c) => ({ type: c.type, color: typeof c.color === 'string' && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : null, out: false }));
    stored.stash = Array.isArray(o.stash) ? o.stash.filter((k) => k in HOOKS) : []; stored.own = Array.isArray(o.own) ? o.own.filter((k) => WARDROBE[k]?.shop) : []; if (WARDROBE[o.fit]) fit(o.fit);
    for (const k in o.cooldown) if (Number.isFinite(o.cooldown[k])) cooldown[k] = Math.min(T.cooldown, Math.max(0, o.cooldown[k]));
    if (/^#[0-9a-f]{6}$/i.test(o.coat)) wear(o.coat);
  });
  const decor = createDecor({ jobs, say, audio: g.audio, trophies: () => g.trophies?.() || [] });
  if (g.combat?.serialize) jobs.extra('combat', g.combat.serialize, g.combat.restore);

  /* ---------------- rooms */
  function roomFor(kind, own = null) {
    let r = own ? null : built[kind];
    if (r) return r;
    const def = own || ROOMS[kind], group = new THREE.Group(); group.name = 'room-' + kind; group.visible = false;
    const B = def.build(group); group.add(B.mesh());
    let keeper = null;
    if (def.keeper && makePedestrian) {
      keeper = makePedestrian(g.people, def.keeper.look, { outfit: 'clerk' }); group.add(keeper.object3D);
      keeper.setPose(def.keeper.x, def.keeper.z, def.keeper.h); keeper.update(0.016, 0);
    }
    g.scene.add(group);
    r = { def, group, B, keeper }; if (own) r.own = true; else built[kind] = r;
    return r;
  }

  const floor = () => T.depth;
  const hit = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
  // the same questions the city answers, asked of the room
  const solid = {
    heightAt: (x, z) => (room ? floor() : g.city.heightAt(x, z)),
    isWater: (x, z) => (room ? false : g.city.isWater(x, z)),
    surfaceAt: (x, z) => (room ? (at.kind === 'safehouse' && x - room.group.position.x > HOUSE.wall ? 'concrete' : 'wood') : g.city.surfaceAt(x, z)),
    districtAt: (x, z) => (room ? at.name : g.city.districtAt(x, z)),
    lowAt(x, z) {
      if (!room) return g.city.lowAt?.(x, z) || 0;
      const lx = x - room.group.position.x, lz = z - room.group.position.z;
      for (const b of room.B.colliders) if (b.top < 1.2 && lx > b.x0 - 0.3 && lx < b.x1 + 0.3 && lz > b.z0 - 0.3 && lz < b.z1 + 0.3) return b.top;
      return 0;
    },
    resolveCircle(x, z, r) {
      if (!room) return g.city.resolveCircle(x, z, r);
      const ox = room.group.position.x, oz = room.group.position.z, west = room.B.x0 + r, east = room.B.x1 - r, hd = room.B.D / 2 - r;
      let lx = x - ox, lz = z - oz, nx = 0, nz = 0, bumped = false;
      for (const b of room.B.colliders) {
        const px = lx < b.x0 ? b.x0 : lx > b.x1 ? b.x1 : lx, pz = lz < b.z0 ? b.z0 : lz > b.z1 ? b.z1 : lz, dx = lx - px, dz = lz - pz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        bumped = true;
        if (d > 1e-5) { nx = dx / d; nz = dz / d; lx = px + nx * r; lz = pz + nz * r; continue; }
        const l = lx - b.x0, rr = b.x1 - lx, f = lz - b.z0, k = b.z1 - lz, m = Math.min(l, rr, f, k);
        nx = m === l ? -1 : m === rr ? 1 : 0; nz = nx ? 0 : m === f ? -1 : 1;
        if (nx) lx = nx < 0 ? b.x0 - r : b.x1 + r; else lz = nz < 0 ? b.z0 - r : b.z1 + r;
      }
      if (lx < west) { lx = west; nx = 1; nz = 0; bumped = true; } else if (lx > east) { lx = east; nx = -1; nz = 0; bumped = true; }
      if (lz < -hd) { lz = -hd; nx = 0; nz = 1; bumped = true; } else if (lz > hd) { lz = hd; nx = 0; nz = -1; bumped = true; }
      hit.x = lx + ox; hit.z = lz + oz; hit.hit = bumped; hit.nx = nx; hit.nz = nz;
      return hit;
    },
  };

  const fade = (swap) => { pending = true; api.onFade(() => { pending = false; swap(); }); };

  function enter(d) { fade(() => enterNow(d)); }
  function enterNow(d) {
    {
      door = d; const own = d.live ? g.lives.open(d) : null; room = roomFor(d.kind, own); room.group.position.set(d.x, T.depth, d.z); room.group.visible = true;
      const z = d.z - room.B.D / 2 + 1.0;
      inside = { kind: d.kind, name: d.name, door: d, floor: T.depth, ceiling: room.B.H, cameraDist: room.def.cameraDist || T.cameraDist, yaw: 0, keeper: room.def.keeper ? { x: d.x + room.def.keeper.x, z: d.z + room.def.keeper.z } : null };
      at = d;
      g.player?.setPose?.(d.x, z, 0, T.depth); g.look?.(0);
      me.x = d.x; me.z = z; me.yaw = 0;
      room.keeper?.hands?.(false); if (own) g.lives.enter(d, room);
      way.exit = false; if (d.kind === 'safehouse') openHouse();
      if (d.kind === 'store' && cooldown[d.id] > 0) say('"Till is empty. You know why."');
    }
  }
  // walked out on a half-emptied till: they still saw your face
  function dropRobbery() {
    if (!rob.going) return;
    cooldown[rob.door] = T.cooldown / 2; rob.going = false; rob.progress = 0; alarmPolice();
  }
  function alarmPolice() { if (g.police && g.police.level < T.wanted) g.police.set(T.wanted); }
  // out at once, no fade and no teleport: for respawns and mission retries
  function eject() {
    if (!room) return;
    dropRobbery(); room.group.visible = false; if (room.own) { g.lives.leave(room); room.group.removeFromParent(); room.group.traverse((o) => { if (o.name === 'room' || o.userData.mine) { o.geometry?.dispose(); if (o.userData.mine) { o.material.map?.dispose(); o.material.dispose(); } } }); } room = at = inside = menu = spot = null; pending = false; api.home = null;
  }
  function leave() {
    const d = door; way.block = d; way.said = true;
    fade(() => {
      const x = d.x + Math.sin(d.h) * 0.95, z = d.z + Math.cos(d.h) * 0.95;
      eject();
      g.player?.setPose?.(x, z, d.h); g.look?.(d.h); me.x = x; me.z = z;
    });
  }

  const wanted = () => (g.police?.level || 0) > 0;
  function findDoor() {
    let best = null, bd = T.doorReach;
    for (const d of g.city.doors || []) { const k = Math.hypot(d.x - me.x, d.z - me.z); if (k < bd && ROOMS[d.kind]) { bd = k; best = d; } }
    return best || g.lives?.near(me.x, me.z, bd) || null;
  }
  function findSpot() {
    if (Math.abs(me.z - (at.z - room.B.D / 2 + 0.6)) < 0.75 && Math.abs(me.x - at.x) < 1) return 'exit';
    if (room.own) { const s = g.lives.spot(me.x - at.x, me.z - at.z); if (s) return s; }
    for (const s of room.def.spots) if (s.id === 'bay' && !stored.cars[s.bay]) continue; else if (Math.hypot(at.x + s.x - me.x, at.z + s.z - me.z) < s.r) return s;
    return null;
  }

  function use() {
    if (pending) return false;
    if (menu) { menu = null; return true; }
    if (!room) {
      const d = me.mode === 'foot' ? findDoor() : null;
      if (!d) return false;
      const shut = d.live && g.lives.shut?.(d); if (shut) { say(shut); return true; }
      if (d.kind !== 'store' && wanted()) { say('Not with the police on your heels.', 'bad'); return false; }
      enter(d); return true;
    }
    spot = findSpot();
    if (spot === 'exit') { leave(); return true; }
    if (!spot) return false;
    if (room.own) { const to = g.lives.use(spot); if (to === 'menu') menu = spot.id; else if (to) { const d = door; fade(() => { eject(); enterNow(to); door = d; }); } return true; }
    if (spot.id === 'bed') {
      fade(() => { g.combat?.heal?.(100); const t = sleep(), till = t ? ` until ${t}` : ''; jobs.store(); say(jobs.sandbox ? `Slept${till} like a gull on a bollard. Sandbox: nothing saved.` : `Slept${till}. Game saved.`, 'good'); });
      return true;
    }
    if (spot.id === 'till') return false;
    if (spot.id === 'tv') { channel = (channel + 1) % 3; tvT = 0; g.audio?.click?.(); return true; }
    if (spot.id === 'bay') { const c = stored.cars[spot.bay]; if (c?.out) { say(`${Cap(nameOf(c.type))} is out front.`); return true; } takeOut(spot.bay, true); return true; }
    menu = spot.id; return true;
  }

  /* ---------------- menus: built when asked, so prices and greying are always current */
  function carNear() { return !!(g.car?.state && !stored.away && door && Math.hypot(g.car.state.x - door.x, g.car.state.z - door.z) < T.garageReach); }
  const has = (k) => !!g.combat?.state && (g.combat.state.owned.includes(k) || stored.stash.includes(k));      // sold once; after that only its rounds are on the list
  function blocked(id) {
    const item = SHOP[id], s = g.combat?.state;
    if (!s) return true;
    if (item.gun) return s.owned.includes(item.gun) || stored.stash.includes(item.gun);
    if (item.ammo) return !s.owned.includes(item.ammo) || s.ammo[item.ammo] + item.rounds > item.max;
    return s.armour >= 100;
  }
  function items() {
    if (decor.has(menu)) return decor.items(menu);
    if (room?.own) return g.lives.menu(menu);
    if (menu === 'counter') return { title: 'Ballast Arms', items: Object.entries(SHOP).filter(([, v]) => (v.gun ? !v.rounds || !v.gun || !has(v.gun) || !SHOP['ammo-' + v.gun] : !v.ammo || has(v.ammo))).map(([id, v]) => ({ id, label: v.label, price: v.price, disabled: blocked(id) || jobs.save.money < v.price })) };
    if (menu === 'wardrobe') return { title: 'Wardrobe', items: [
      { id: 'fit:', label: 'What you came in', price: 0, disabled: !stored.fit }, ...Object.entries(WARDROBE).filter(([id, w]) => !w.shop || stored.own.includes(id)).map(([id, w]) => ({ id: 'fit:' + id, label: w.label, price: 0, disabled: stored.fit === id })),
      ...COATS.map(([c, label]) => ({ id: 'wear:' + (c || ''), label: c ? `Shirt: ${label.toLowerCase()}` : 'Shirt: its own colour', price: 0, disabled: stored.coat === c }))] };
    if (menu === 'arms') { const own = g.combat?.state?.owned || [], L = Object.keys(HOOKS).filter(has), N = g.combat?.WEAPONS || {};
      return { title: 'Weapon wall', items: [...L.map((k) => ({ id: (own.includes(k) ? 'leave:' : 'carry:') + k, label: own.includes(k) ? `${N[k]?.name || k}: with you. Hang it up` : `${N[k]?.name || k}: on the wall. Take it`, price: 0, disabled: false })), { id: 'all', label: 'Take everything', price: 0, disabled: !stored.stash.length }] }; }
    const own = g.car?.type, near = carNear(), full = stored.cars.length >= HOUSE.max && !stored.cars.some((c) => c.out && c.type === own), L = stored.cars, lastI = latest();
    return { title: 'Garage', items: [
      { id: 'park', label: !near ? 'Park a car by the door to store it' : full ? 'The garage is full' : `Store your ${FLEET[own]?.name || own || "car"} (${L.length} of ${HOUSE.max} bays used)`, price: 0, disabled: !near || !own || full },
      { id: 'fetch', label: lastI >= 0 ? `Bring out ${nameOf(L[lastI].type)}` : 'The garage is empty', price: 0, disabled: lastI < 0 },
      ...L.flatMap((c, i) => (i === lastI || c.out ? [] : [{ id: 'fetch:' + i, label: `Take ${nameOf(c.type)}, bay ${i + 1}`, price: 0, disabled: false }])),
      ...(full ? L.map((c, i) => ({ id: 'drop:' + i, label: `Give away ${nameOf(c.type)}, bay ${i + 1}`, price: 0, disabled: false })) : []),
    ] };
  }
  // the car last used, if it is in
  function latest() { let b = -1; stored.cars.forEach((c, i) => { if (!c.out && (b < 0 || c.type === stored.garage)) b = i; }); return b; }
  function park() {      // off the street and into a bay
    const type = g.car.type, i = stored.cars.findIndex((c) => c.out && c.type === type), c = { type, color: ownColor(), out: false };
    if (i >= 0) stored.cars[i] = c; else if (stored.cars.length < HOUSE.max) stored.cars.push(c); else return false;
    stored.garage = type; stored.away = true; hold.x = g.car.state.x; hold.z = g.car.state.z; hold.type = type; fillBays(); return true;
  }
  function takeOut(i, drive = false) {
    const c = stored.cars[i]; if (!c || c.out) return;
    if (carNear() && g.car.type) { const j = stored.cars.findIndex((k) => k.out && k.type === g.car.type); if (j >= 0) stored.cars[j].out = false; else if (stored.cars.length < HOUSE.max && !stored.cars.some((k) => k.type === g.car.type && k.color === ownColor())) park(); }      // whatever stood outside comes in
    for (const k of stored.cars) k.out = false; const p = kerbside(), go = () => { stored.away = false; if (g.car?.object3D) g.car.object3D.visible = true; g.car?.setType?.(c.type); g.car?.setPose?.(p.x, p.z, p.h); g.car?.repair?.(); g.mended?.(); if (c.color) g.car?.paint?.(c.color); c.out = true; stored.garage = c.type; menu = null; fillBays(); jobs.store(); };
    if (!drive) { go(); say(`${Cap(nameOf(c.type))} is waiting outside.`, 'good'); return; }
    way.block = door; fade(() => { go(); eject(); g.place?.({ x: p.x, z: p.z, h: p.h, inCar: true }); });
  }

  /* ---------------- what is in the house: cars in the bays, weapons on their hooks, a picture on the TV */
  let bays = null, hooks = null, channel = 0, tvT = 0, tv = null, clock = 0;
  function ownColor() { return typeof g.car.color === 'string' ? g.car.color : g.car.color?.getHexString ? '#' + g.car.color.getHexString() : null; }      // every session starts with the same car outside: an identical one is that car, not another
  function fillBays() {
    const R = built.safehouse; if (!R || !g.carModel) return; bays ||= HOUSE.bays.map((x, i) => { const o = new THREE.Group(); o.position.set(x, 0, HOUSE.bayZ); o.rotation.y = Math.PI; R.group.add(o); return { o, key: '' }; });
    bays.forEach((b, i) => {
      const c = stored.cars[i], key = c && !c.out ? c.type + c.color : ''; if (key === b.key) return; b.key = key; for (const m of b.o.children) if (m.isInstancedMesh) m.dispose(); b.o.clear(); if (!key) return;
      const m = new THREE.InstancedMesh(streetLevels(c.type, g.carModel)[0], fillBays.mat ||= streetMaterial({ parked: true }), 1); m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, new THREE.Color(c.color || FLEET[c.type].paint || '#8d2b1c')); m.frustumCulled = false; b.o.add(m); const S = fillBays.shade ||= contactShadow(), sh = new THREE.Mesh(S.geometry, S.material); S.material.fog = false; S.material.opacity = 0.95; sh.renderOrder = 3; sh.scale.set(FLEET[c.type].size.x * 1.62, 1, FLEET[c.type].size.z * 1.3); b.o.add(sh); b.o.updateMatrixWorld(true);
    });
    R.B.colliders.length = R.B.fixed; stored.cars.forEach((c, i) => { if (!c.out) { const s = FLEET[c.type].size; R.B.colliders.push({ x0: HOUSE.bays[i] - s.x / 2, x1: HOUSE.bays[i] + s.x / 2, z0: HOUSE.bayZ - s.z / 2, z1: HOUSE.bayZ + s.z / 2, top: 1.1 }); } });
  }
  function hangGuns() {
    const R = built.safehouse; if (!R || typeof document === 'undefined') return;
    if (!hooks) { hooks = {}; for (const k in HOOKS) { let m = null; try { m = k === 'grenade' ? new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), new THREE.MeshStandardMaterial({ color: '#3b4530', roughness: 0.55 })) : weaponMesh(k); } catch (e) { m = null; } if (!m) continue; const o = new THREE.Group(), box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3()); m.position.sub(c); const turn = new THREE.Group(); turn.add(m); if (z.z >= z.x && z.z >= z.y) turn.rotation.y = Math.PI / 2; else if (z.y > z.x && k !== 'bat') turn.rotation.z = Math.PI / 2; o.add(turn); o.position.set(HOOKS[k][0], HOOKS[k][1] + 0.02, HOUSE.D / 2 - 0.12); if (k === 'bat') o.position.y -= 0.42; R.group.add(o); hooks[k] = o;
        // the painted outline that shows what is missing
        const g2 = o.clone(); g2.traverse((q) => { if (q.isMesh) q.material = hangGuns.mark ||= new THREE.MeshBasicMaterial({ color: '#3d3223', fog: false }); }); g2.scale.z = 0.05; g2.position.z = HOUSE.D / 2 - 0.062; R.group.add(g2); hooks[k].mark = g2; } R.group.updateMatrixWorld(true); }
    for (const k in hooks) { hooks[k].visible = stored.stash.includes(k); hooks[k].mark.visible = !hooks[k].visible; }
  }
  function openHouse() {
    const R = built.safehouse, near = carNear(); R.B.fixed ??= R.B.colliders.length;
    for (const c of stored.cars) if (c.out && !(near && c.type === g.car.type)) c.out = false;      // left somewhere: a friend drove it home
    fillBays(); hangGuns(); decor.dress(R);
    if (!tv && typeof document !== 'undefined') { const cv = document.createElement('canvas'); cv.width = 384; cv.height = 216; const t = new THREE.CanvasTexture(cv); t.userData.live = true; t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.835), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.position.set(2.1, 1.44, 0.262); m.rotation.y = Math.PI; R.group.add(m); tv = { cv, t, c: cv.getContext('2d') }; R.group.updateMatrixWorld(true); }
    api.home = { x: at.x, z: at.z, floor: T.depth, hang: R.def.hang };
  }
  function drawTV(dt) {
    clock += dt; tvT -= dt; if (!tv || tvT > 0) return; tvT = 0.12; const c = tv.c, w = 384, h = 216, t = clock;
    if (channel === 0) {      // the harbour camera and the late headlines
      const s = c.createLinearGradient(0, 0, 0, 130); s.addColorStop(0, '#30425e'); s.addColorStop(1, '#e0905a'); c.fillStyle = s; c.fillRect(0, 0, w, 130); c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(265, 112, 15, 0, 7); c.fill(); c.fillStyle = '#23424e'; c.fillRect(0, 122, w, 60);
      for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,200,140,${0.15 + 0.3 * Math.abs(Math.sin(t * 1.7 + i * 2.1))})`; c.fillRect(225 + ((i * 37) % 80), 126 + i * 2, 10 + (i % 5) * 6, 1.5); }
      const x = (t * 9) % (w + 90) - 60, y = 131 + Math.sin(t * 1.4) * 1.5; c.fillStyle = '#14181d'; c.fillRect(x, y, 52, 8); c.fillRect(x + 32, y - 13, 12, 13); c.fillRect(x + 13, y - 22, 2, 22); c.fillStyle = '#a5301a'; c.fillRect(0, 170, w, 24); c.fillStyle = '#f2ead8'; c.font = '700 15px ui-monospace,Menlo,monospace'; c.fillText('CALDER NEWS  Harbour camera, live', 12, 187); c.fillStyle = '#14171b'; c.fillRect(0, 194, w, 22); c.fillStyle = '#d8d2c4'; c.font = '600 13px ui-monospace,Menlo,monospace'; const m = 'Ferry late again.   Gulls blamed for missing sandwiches.   Fort Calder denies noise.   Fog by morning.   '; c.fillText(m + m, -((t * 42) % (m.length * 7.8)), 209);
    } else if (channel === 1) {      // a race seen from above
      c.fillStyle = '#48603c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#4a4c50'; c.lineWidth = 34; c.beginPath(); c.ellipse(192, 108, 130, 66, 0, 0, 7); c.stroke(); c.strokeStyle = '#d8d2c4'; c.lineWidth = 1.5; c.setLineDash([8, 9]); c.beginPath(); c.ellipse(192, 108, 130, 66, 0, 0, 7); c.stroke(); c.setLineDash([]);
      ['#c23418', '#d9a02c', '#24608a', '#e8e2d2', '#2f7a58'].forEach((k, i) => { const a = t * (0.9 + i * 0.013) - i * 0.22, r = i % 2 ? 7 : -7, x = 192 + Math.cos(a) * (130 + r), y = 108 + Math.sin(a) * (66 + r); c.save(); c.translate(x, y); c.rotate(Math.atan2(Math.cos(a) * 66, -Math.sin(a) * 130)); c.fillStyle = k; c.fillRect(-8, -4, 16, 8); c.fillStyle = '#15171a'; c.fillRect(-1, -3, 5, 6); c.restore(); }); c.fillStyle = 'rgba(20,23,27,.85)'; c.fillRect(10, 10, 106, 24); c.fillStyle = '#f2ead8'; c.font = '700 14px ui-monospace,Menlo,monospace'; c.fillText(`LAP ${1 + Math.floor(t / 7) % 40} / 40`, 20, 27);
    } else { c.fillStyle = '#0c0e11'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const z = ((i * 73) % 100 / 100 + t * 0.12) % 1, k = 1 / (1.05 - z), a = i * 2.4; c.fillStyle = `rgba(216,226,255,${z})`; const x = 192 + Math.cos(a) * 20 * k, y = 108 + Math.sin(a) * 14 * k; c.fillRect(x, y, 1 + z * 2, 1 + z * 2); } c.fillStyle = '#d8d2c4'; c.font = '600 16px ui-monospace,Menlo,monospace'; c.textAlign = 'center'; c.fillText('THE LONG WAY OUT', 192, 100); c.font = '500 12px ui-monospace,Menlo,monospace'; c.fillText('film continues after the break', 192, 122); c.textAlign = 'left'; }
    tv.t.needsUpdate = true;
  }
  function kerbside() {
    if (door.kind === 'safehouse' && g.city.house?.drive) return { ...g.city.house.drive };
    // the first bit of road straight out from the door
    for (let d = 3; d < 30; d += 0.5) {
      const x = door.x + Math.sin(door.h) * d, z = door.z + Math.cos(door.h) * d;
      if (g.city.surfaceAt(x, z) === 'asphalt') return { x: x + Math.sin(door.h) * 2, z: z + Math.cos(door.h) * 2, h: door.h + Math.PI / 2 };
    }
    return { x: door.x + Math.sin(door.h) * 6, z: door.z + Math.cos(door.h) * 6, h: door.h + Math.PI / 2 };
  }
  /** what comes along and what stays on the wall at home; the loadout screen uses the same two */
  function carry(k) { const s = g.combat.state; if (!stored.stash.includes(k)) return false; if (!s.owned.includes(k)) s.owned.push(k); stored.stash = stored.stash.filter((q) => q !== k); hangGuns(); g.audio?.reload?.(); return true; }
  function stow(k) { const s = g.combat.state; if (!(k in HOOKS) || !s.owned.includes(k)) return false; if (s.weapon === k) g.combat.select?.(s.owned.find((w) => w !== 'fists' && w !== k) || 'fists'); s.owned = s.owned.filter((w) => w !== k); if (!stored.stash.includes(k)) stored.stash.push(k); hangGuns(); g.audio?.reload?.(); return true; }
  function choose(id) {
    if (room?.own) { const to = g.lives.choose(id); if (to === 'stay') return; menu = null; if (to) { const d = door; fade(() => { eject(); enterNow(to); door = d; }); } return; }
    if (!menu) return false;
    const item = items().items.find((i) => i.id === id);
    if (!item || item.disabled) return false;
    if (decor.has(menu)) { const to = decor.choose(menu, id); if (!to) return false; menu = to; }
    else if (menu === 'counter') {
      const v = SHOP[id];
      if (!jobs.spend(v.price)) return false;
      if (v.gun) { g.combat.give(v.gun, v.rounds); g.combat.select?.(v.gun); }
      else if (v.ammo) g.combat.give(v.ammo, v.rounds);
      else g.combat.state.armour = 100;
      g.audio?.cash?.(); say(`${v.label}. $${v.price}`, 'good');
    } else if (menu === 'wardrobe') { if (id.startsWith('fit:')) fit(id.slice(4)); else wear(id.slice(5) || null); }
    else if (menu === 'arms') {
      if (id === 'all') for (const w of [...stored.stash]) carry(w); else if (id.startsWith('carry:')) { carry(id.slice(6)); g.combat.select?.(id.slice(6)); } else stow(id.slice(6));
    } else if (id === 'park') { const type = g.car.type; if (!park()) return false; say(`${Cap(nameOf(type))} is in the garage.`, 'good'); }
    else if (id.startsWith('drop:')) { const [c] = stored.cars.splice(+id.slice(5), 1); fillBays(); say(`${Cap(nameOf(c.type))} has a new owner.`); }
    else takeOut(id === 'fetch' ? latest() : +id.slice(6));
    jobs.store();
    return true;
  }

  /* ---------------- the till */
  const armed = () => { const w = g.combat?.state?.weapon; return w === 'pistol' || w === 'smg' || w === 'shotgun' || w === 'rifle' || w === 'sniper' || w === 'launcher'; };
  function aimedAtKeeper() {
    const k = room.def.keeper, dx = at.x + k.x - me.x, dz = at.z + k.z - me.z, off = Math.atan2(dx, dz) - me.yaw;
    return me.aiming && armed() && Math.hypot(dx, dz) < T.aimRange && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < T.aimCone;
  }
  function robbery(dt) {
    const on = !(cooldown[door.id] > 0) && !g.combat?.state?.dead && aimedAtKeeper();
    if (on && !rob.going) { rob.going = true; rob.door = door.id; g.audio?.alarm?.(); say('"All right! All right. It sticks."'); }
    if (rob.going) room.keeper?.hands?.(true);
    if (!rob.going) return;
    rob.progress = Math.max(0, Math.min(1, rob.progress + (on ? dt : -dt * T.robDrain) / T.robTime));
    if (!on && rob.progress <= 0) { rob.going = false; room.keeper?.hands?.(false); }      // you lost interest: it can start again
    if (rob.progress < 1) return;
    const take = Math.round((T.takeMin + random() * (T.takeMax - T.takeMin)) / 10) * 10;
    cooldown[door.id] = T.cooldown; rob.going = false; rob.progress = 0;
    jobs.earn(take); g.audio?.cash?.(); alarmPolice(); api.onRob(); jobs.store(); say(`Took $${take}. Now leave.`, 'good');
  }

  // Doors open when you walk into them. The one you just used stays shut until you have stepped away, so nobody is caught in it.
  const way = { block: null, exit: false, px: 0, pz: 0, said: false };
  function walkThrough(dt) {
    const p = g.player?.state, moved = Math.hypot(me.x - way.px, me.z - way.pz); way.px = me.x; way.pz = me.z;
    if (pending || menu || me.mode !== 'foot' || !p || !(dt > 0) || g.combat?.state?.dead) return; if (moved > 3) { way.block = near(3.2); return; }
    const into = (h) => Math.cos(p.h - h) > 0.7 && p.speed > 0.6 && !p.down;
    if (room) { const z = me.z - (at.z - room.B.D / 2); if (z > 1.9) way.exit = true; if (way.exit && z < 0.72 && Math.abs(me.x - at.x) < 0.75 && into(Math.PI)) { way.exit = false; leave(); } return; }
    if (way.block && Math.hypot(me.x - way.block.x, me.z - way.block.z) > 2.6) { way.block = null; way.said = false; }
    const d = near(1.4); if (!d || d === way.block || (g.missions?.active && d.kind !== 'safehouse')) return; const dx = me.x - d.x, dz = me.z - d.z, out = dx * Math.sin(d.h) + dz * Math.cos(d.h), lat = Math.abs(dx * Math.cos(d.h) - dz * Math.sin(d.h));
    if (out > 0.75 || lat > 0.75 || !into(d.h + Math.PI) || (p.y ?? 0) > (g.city.heightAt?.(me.x, me.z) ?? 0) + 1) return;
    way.block = d; if (d.kind !== 'store' && wanted()) say('Not with the police on your heels.', 'bad'); else enter(d);
  }
  function near(reach) { let b = null, bd = reach; for (const d of g.city.doors || []) { const k = Math.hypot(d.x - me.x, d.z - me.z); if (k < bd && ROOMS[d.kind]) { bd = k; b = d; } } return b || g.lives?.near(me.x, me.z, bd) || null; }

  function update(dt, ctx) {
    if (ctx) { if (Number.isFinite(ctx.x) && Number.isFinite(ctx.z)) { me.x = ctx.x; me.z = ctx.z; } me.mode = ctx.mode; me.yaw = ctx.yaw || 0; me.aiming = !!ctx.aiming; }
    for (const k in cooldown) if (cooldown[k] > 0) cooldown[k] = Math.max(0, cooldown[k] - dt);
    if (stored.away) { const c = g.car, s = c?.state; if (!s || Math.hypot(s.x - hold.x, s.z - hold.z) > 0.5 || c.type !== hold.type) { stored.away = false; if (c?.object3D) c.object3D.visible = true; } else if (c.object3D) c.object3D.visible = false; }
    walkThrough(dt);
    if (!room) return;
    if (at.kind === 'safehouse') drawTV(Math.min(dt, 0.1));
    room.keeper?.update?.(Math.min(dt, 0.1), 0); if (room.own) g.lives.update(Math.min(dt, 0.1), me);
    spot = findSpot();
    if (at.kind === 'store' && !pending) robbery(Math.min(dt, 0.1));
  }

  function prompt() {
    if (pending || menu) return null;
    if (!room) { const d = me.mode === 'foot' ? findDoor() : null; return d ? (d.live ? g.lives.shut?.(d) || d.ask || `Enter ${d.name}` : `Enter ${d.name}`) : null; }
    if (spot === 'exit') return 'Leave';
    if (!spot) return null;
    if (spot.id === 'till') return cooldown[door.id] > 0 ? 'The till is empty' : rob.going ? 'Keep aiming at the clerk' : armed() ? 'Aim at the clerk to rob the till' : 'Come back armed, or just browse';
    if (spot.id === 'bay') { const c = stored.cars[spot.bay]; return c ? (c.out ? `Bay ${spot.bay + 1}: out front` : `Drive ${nameOf(c.type)}`) : null; }
    return spot.label;
  }

  const api = { onRob: () => {},
    // for the shops in the city: the money, and the wardrobe they add to
    get jobs() { return jobs; }, get owned() { return stored.own; }, give(id) { if (WARDROBE[id]?.shop && !stored.own.includes(id)) stored.own.push(id); }, putOn: (id) => fit(id), shirt: (hex) => wear(hex),
    update, use, choose, solid, eject,
    close() { menu = null; },
    onFade: (swap) => swap(),
    get prompt() { return prompt(); },
    get inside() { return inside; },
    get menu() { return menu ? items() : null; },
    get robbery() { return rob.going ? rob : null; },
    get garage() { return stored.garage; },
    get coat() { return stored.coat; }, get fit() { return stored.fit; }, get cars() { return stored.cars; }, get stash() { return stored.stash; }, carry, stow, get carAway() { return stored.away; }, home: null, outfitLook: () => WARDROBE[stored.fit] || null,
    rooms: built, build: roomFor, decor,
  };
  return api;
}
