// Every car the game can show. The coupe is the licensed asset; the rest are original shapes lofted here from a few tables.
// Car space: +Z forward, +X is the driver's (left) side, y = 0 is the road.
import * as THREE from 'three';
import { paintMaterial } from './carmodel.js';
import { smallNormals } from './optimize.js';
import { BIKE } from './bikespec.js';
import { buildBike } from './bikes.js';
import { styling, wingInto } from './styling.js';
import { ODD, buildOdd } from './oddities.js';

const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // the car you drive is built lighter there
const C = { dark: '#101215', seal: '#08090b', tyre: '#262524', cabin: '#2b2724', seat: '#5a3d2e', white: '#e8e6e0', sign: '#ffd45a', liner: '#1c1e21', glass: '#0a1013', rim: '#a9aeb5', head: '#e8eef4', tail: '#8c0f08', red: '#d8160c', blue: '#1238e0', amber: '#d9700c', mirror: '#76899a', screen: '#0d2a36', needle: '#ff5a2a', chrome: '#c3c8ce', navy: '#0a1734', gold: '#e2a52c' };

/* ------------------------------------------------------------ pictures: plates, lettering, dials and screens share one picture */
// number plates: six to a row. Each town has three; where the rear one has another colour, it stands three further on. Nothing on them is copied from a real issue
const PLATE_ROWS = [['calder', 'TDE 733', 'MRL 482', 'SPR 65'], ['calder', 'SOL 001', 'CPD 114', 'CAB 027'], ['nyc', 'HXR 4127', 'JKP 8830', 'LDB 2096'], ['miami', 'QX7 41R', 'B09 WTL', 'ZK3 88M'], ['la', '8TRK 402', '7PWD 916', '9CLM 053'], ['dubai', 'K 48213', 'F 7096', 'R 31588'], ['london', 'LX62 KRV', 'GU19 TPN', 'BV70 WEO'], ['londonR', 'LX62 KRV', 'GU19 TPN', 'BV70 WEO'], ['hongkong', 'RK 4826', 'TW 719', 'VH 3054'], ['hongkongR', 'RK 4826', 'TW 719', 'VH 3054'], ['singapore', 'SLK 3074 U', 'SNB 918 T', 'SMR 6620 C'], ['bangalore', 'KX 05 MT 7316', 'KX 01 HB 4092', 'KX 03 NA 8851']];
export const PLATE_GRID = { cols: 6, w: 160, h: 80, du: 164 / 1024, dv: 84 / 1600 };
const PLATE_AT = Object.fromEntries(PLATE_ROWS.map(([t], i) => [t, i * 3]).reverse()), TWO = new Set(['london', 'hongkong']); PLATE_AT.midtown = PLATE_AT.nyc; PLATE_AT.beach = PLATE_AT.miami;
/** which plate a car wears in that town (or none: Calder). n: any number that belongs to the car */
export const plateFor = (town, type, n = 0) => type === 'police' && !(town in PLATE_AT) ? 4 : type === 'taxi' && !(town in PLATE_AT) ? 5 : type === 'coupe' && !(town in PLATE_AT) ? 3 : (PLATE_AT[town] || 0) + Math.abs(Math.floor(n)) % 3 + (TWO.has(town) ? 64 : 0);
/** the plate of the car you drive: [cell, shifted at the back] as the shader takes it */
export const plateNow = { value: new THREE.Vector4(0, 0, 0, 0), set(code) { const k = code % 64; this.value.set(k % 6 * PLATE_GRID.du, -Math.floor(k / 6) * PLATE_GRID.dv, code > 63 ? 3 * PLATE_GRID.du : 0, 0); } };
const NAMES = { sedan: 'MARLIN', van: 'HAULER', suv: 'RIDGEBACK', muscle: 'BRAWLER 440', taxi: 'CITY CAB', pickup: 'DROVER', wedge: 'STILETTO', hyper: 'TEMPEST R', gt: 'CORSAIR', rally: 'GRAVEL FOX', desert: 'DUNE BARON', classic: 'CALYPSO', rod: 'COPPERHEAD', bubble: 'GUPPY', truck: 'PACKHORSE', bus: 'SHORELINER', medic: 'MEDIC 7', roadster: 'MARISOL' };
const ATLAS = 1600, CELLS = {}, SPOT = {};
{ // shelf packing, tallest first is by hand: [name, width, height]
  let x = 0, y = 0, h = 0;
  for (const [n, w, t] of [['speed', 200, 200], ['tach', 200, 200], ['rspeed', 200, 200], ['rtach', 200, 200], ['mesh', 200, 200], ['laptop', 300, 190], ['screen', 300, 170], ['off', 300, 170], ['card', 104, 150], ['aux1', 128, 128], ['aux2', 128, 128], ['aux3', 128, 128], ['calder', 492, 128], ['incl', 128, 128],
    ['plates', 164 * 6, 84 * PLATE_ROWS.length / 2], ['stack', 250, 150], ['radio', 250, 90], ['meter', 250, 90], ['siren', 250, 90], ['police', 380, 90], ['taxi', 220, 80], ['paper', 110, 130], ['badge', 88, 88], ['name_sedan', 200, 40], ['name_van', 200, 40], ['name_suv', 200, 40], ['name_muscle', 200, 40], ['name_taxi', 200, 40], ['name_pickup', 200, 40], ['sport', 330, 116], ...Object.keys(NAMES).slice(6).map((k) => ['name_' + k, 200, 40])]) {
    if (x + w > 1024) { x = 0; y += h + 4; h = 0; }
    SPOT[n] = [x, y, w, t]; CELLS[n] = [(x + 1) / 1024, 1 - (y + t - 1) / ATLAS, (x + w - 1) / 1024, 1 - (y + 1) / ATLAS]; x += w + 4; h = Math.max(h, t);
  }
  { const [px, py] = SPOT.plates; SPOT.plate = [px, py, 160, 80]; CELLS.plate = [(px + 1) / 1024, 1 - (py + 79) / ATLAS, (px + 159) / 1024, 1 - (py + 1) / ATLAS]; }
  if (y + h > ATLAS) console.warn('fleet atlas overflows', y + h);
}
let atlasTex = null;
function drawAtlas() {
  if (atlasTex) return atlasTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = ATLAS; const g = c.getContext('2d'), T = Math.PI * 2;
  const at = (n, f) => { const [x, y, w, h] = SPOT[n]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle'; f(w, h); g.restore(); };
  const box = (x, y, w, h, col, r = 0) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const text = (t, x, y, px, col, font = 'Arial', weight = 700, max) => { g.font = `${weight} ${px}px ${font}, sans-serif`; g.fillStyle = col; g.fillText(t, x, y, max); };
  const mono = 'Menlo, Courier New, monospace';
  // round dial: from 225 degrees round to -45
  const dial = (n, { bg, ink, hot, max, step, minor, label, unit, font, from = 99 }) => at(n, (w) => {
    const r = w / 2; g.translate(r, r); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, r - 1, 0, T); g.fill();
    for (let v = 0; v <= max + 1e-6; v += step / minor) { const a = -Math.PI * 1.25 + v / max * Math.PI * 1.5, big = Math.abs(v / step - Math.round(v / step)) < 1e-6, q = r * (big ? .74 : .82); g.strokeStyle = v >= from ? hot : ink; g.lineWidth = r * (big ? .035 : .016); g.beginPath(); g.moveTo(Math.cos(a) * q, Math.sin(a) * q); g.lineTo(Math.cos(a) * r * .92, Math.sin(a) * r * .92); g.stroke(); if (big) text(String(Math.round(v)), Math.cos(a) * r * .56, Math.sin(a) * r * .56, r * .17, v >= from ? hot : ink, font); }
    text(label, 0, r * .4, r * .13, ink, font, 600); if (unit) text(unit, 0, r * .66, r * .12, hot, font, 600);
  });
  dial('speed', { bg: '#07090c', ink: '#e9f1f5', hot: '#4fc3ff', max: 240, step: 40, minor: 4, label: 'km/h', font: 'Arial' });
  dial('tach', { bg: '#07090c', ink: '#e9f1f5', hot: '#ff4a2a', max: 7, step: 1, minor: 4, label: 'x1000', from: 6, font: 'Arial' });
  dial('rspeed', { bg: '#14110c', ink: '#f3e3bd', hot: '#ff7a2c', max: 240, step: 40, minor: 4, label: 'km/h', unit: 'BRAWLER', font: 'Georgia' });
  dial('rtach', { bg: '#14110c', ink: '#f3e3bd', hot: '#ff7a2c', max: 7, step: 1, minor: 4, label: 'REVS', from: 5.5, font: 'Georgia' });
  ['OIL', 'TEMP', 'FUEL'].forEach((l, i) => at('aux' + (i + 1), (w) => { const r = w / 2; g.translate(r, r); g.fillStyle = '#14110c'; g.beginPath(); g.arc(0, 0, r - 1, 0, T); g.fill(); for (let k = 0; k <= 4; k++) { const a = -2.6 + k * .52; g.strokeStyle = k > 3 ? '#ff7a2c' : '#f3e3bd'; g.lineWidth = 5; g.beginPath(); g.moveTo(Math.cos(a) * r * .66, Math.sin(a) * r * .66); g.lineTo(Math.cos(a) * r * .88, Math.sin(a) * r * .88); g.stroke(); } g.strokeStyle = '#ff5a2a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(-1.9 + i * .5) * r * .7, Math.sin(-1.9 + i * .5) * r * .7); g.stroke(); text(l, 0, r * .45, 24, '#f3e3bd', 'Georgia'); }));
  at('incl', (w) => { const r = w / 2; g.translate(r, r); g.fillStyle = '#0b0d0e'; g.beginPath(); g.arc(0, 0, r - 1, 0, T); g.fill(); g.fillStyle = '#6b4a2b'; g.beginPath(); g.arc(0, 0, r * .8, .12, Math.PI - .12); g.fill(); g.fillStyle = '#7fb4cf'; g.beginPath(); g.arc(0, 0, r * .8, Math.PI + .12, -.12); g.fill(); g.fillStyle = '#f2f2ee'; g.fillRect(-r * .34, -r * .06, r * .68, r * .12); g.fillRect(-r * .2, -r * .24, r * .4, r * .2); for (let k = -3; k <= 3; k++) { const a = -Math.PI / 2 + k * .3; g.fillRect(Math.cos(a) * r * .87 - 2, Math.sin(a) * r * .87 - 2, 5, 5); } });
  at('plates', () => PLATE_ROWS.forEach(([town, ...nos], r) => nos.forEach((no, c) => { g.save(); g.translate((c + (r % 2) * 3) * 164, (r >> 1) * 84); const w = 160, h = 80, rear = /R$/.test(town), wide = (bg, ink, edge, font = 'Arial Narrow, Arial') => { box(0, 20, w, 40, '#0b0c0d', 6); box(2, 22, w - 4, 36, edge, 5); box(4, 24, w - 8, 32, bg, 4); text(no, w / 2, 41, 30, ink, font, 800, w - 18); }, tall = (bg, ink, top, head, foot, sub) => { box(0, 0, w, h, '#0b0c0d', 8); box(3, 3, w - 6, h - 6, bg, 7); box(3, 3, w - 6, 15, top, 6); text(head, w / 2, 11, 11, '#fff8e6'); text(no, w / 2, 43, 36, ink, 'Arial Narrow, Arial', 800, w - 16); text(foot, w / 2, 69, 8, sub); for (const x of [14, w - 14]) { g.fillStyle = '#6d6f70'; g.beginPath(); g.arc(x, 69, 3, 0, T); g.fill(); } };
    if (town === 'calder') { const cop = /^CPD/.test(no), cab = /^CAB/.test(no); tall(cop ? '#f3f3ee' : cab ? '#f0c33c' : '#f4efdf', '#1a2a4a', cop ? '#14264f' : '#1c7f86', cop ? 'CALDER CITY' : 'CALDER COAST', cop ? 'OFFICIAL USE' : cab ? 'FOR HIRE' : 'WHERE THE TIDE TURNS', '#8a4a22'); }
    else if (town === 'nyc') tall('#f2efe4', '#1b2746', '#1b2746', 'NEW YORK', 'FIVE ISLANDS', '#a06a12'); else if (town === 'miami') tall('#f3f4ee', '#1d5a3a', '#e0784a', 'FLORIDA', 'SUN UNTIL LATE', '#1d5a3a'); else if (town === 'la') tall('#f6f6f2', '#1d2c66', '#f6f6f2', '', 'GOLDEN HOUR', '#b3402a');
    else if (town === 'dubai') wide('#f4f4f0', '#15171a', '#c9c9c4'); else if (town === 'singapore') wide('#101113', '#f2f2ee', '#2c2e30'); else if (town === 'bangalore') wide('#f2f2ee', '#15171a', '#8b8c8c'); else wide(rear ? '#f2c21e' : '#f4f4f0', '#15171a', rear ? '#c99c10' : '#d4d4ce'); if (town === 'la') text('CALIFORNIA', w / 2, 12, 13, '#b3402a', 'Georgia', 700); g.restore(); })));
  at('mesh', (w, h) => { box(0, 0, w, h, '#050607'); for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { g.strokeStyle = '#3a3f45'; g.lineWidth = 3.4; g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * T + Math.PI / 6; g.lineTo((i + (j & 1) / 2) * 16 + Math.cos(a) * 8.6, j * 14.4 + Math.sin(a) * 8.6); } g.stroke(); } });
  at('calder', (w, h) => { text('CALDER', w / 2, 36, 52, '#14264f', 'Arial Black, Arial', 900, w - 20); text('POLICE', w / 2, 90, 76, '#14264f', 'Arial Black, Arial', 900, w - 20); });
  at('police', (w, h) => text('POLICE', w / 2, h / 2 + 4, 88, '#f4f4ee', 'Arial Black, Arial', 900, w - 10));
  at('taxi', (w, h) => text('TAXI', w / 2, h / 2 + 4, 74, '#17130a', 'Arial Black, Arial', 900, w - 10));
  at('badge', (w) => { const r = w / 2; g.translate(r, r); g.fillStyle = '#14264f'; g.beginPath(); g.moveTo(0, -42); g.lineTo(36, -26); g.quadraticCurveTo(36, 22, 0, 42); g.quadraticCurveTo(-36, 22, -36, -26); g.fill(); g.strokeStyle = '#e2a52c'; g.lineWidth = 5; g.stroke(); g.lineWidth = 5; for (const y of [-6, 8]) { g.beginPath(); for (let x = -22; x <= 22; x += 2) g.lineTo(x, y + Math.sin(x * .29) * 5); g.stroke(); } });
  const names = NAMES;
  for (const k in names) at('name_' + k, (w, h) => { text(names[k], w / 2 + 1, h / 2 + 3, 32, '#2a2d30', k === 'muscle' ? 'Georgia' : 'Arial', 800, w - 6); text(names[k], w / 2, h / 2 + 1, 32, '#dfe4e8', k === 'muscle' ? 'Georgia' : 'Arial', 800, w - 6); });
  // what glows inside
  at('radio', (w, h) => { box(0, 0, w, h, '#0a0c0e', 6); box(10, 10, w - 20, 44, '#0c2a1e', 4); text('98.6 FM', 80, 33, 28, '#7dffb0', mono); text('NEON 4AM', 184, 33, 17, '#7dffb0', mono); for (let i = 0; i < 6; i++) { box(12 + i * 38.5, 62, 33, 18, '#2b3036', 3); text(String(i + 1), 28 + i * 38.5, 72, 12, '#cfd8dc'); } });
  at('screen', (w, h) => { box(0, 0, w, h, '#0a141c', 8); g.strokeStyle = '#27445a'; g.lineWidth = 7; for (const y of [30, 78, 130]) { g.beginPath(); g.moveTo(0, y); g.lineTo(190, y + 12); g.stroke(); } for (const x of [36, 96, 156]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 8, h); g.stroke(); } g.strokeStyle = '#3fd0ff'; g.beginPath(); g.moveTo(98, h); g.lineTo(101, 86); g.lineTo(190, 92); g.stroke(); box(190, 0, 110, h, '#101f2b'); text('10:24', 245, 28, 28, '#f0f6fa'); text('24 C', 245, 58, 20, '#9fc3d6'); text('NEON 4AM', 245, 96, 16, '#ff9d5c'); box(204, 112, 82, 6, '#27445a', 3); box(204, 112, 44, 6, '#ff9d5c', 3); for (const x of [218, 245, 272]) { g.fillStyle = '#dbe8ef'; g.beginPath(); g.arc(x, 142, 8, 0, T); g.fill(); } });
  at('off', (w, h) => { box(0, 0, w, h, '#10160f', 8); g.strokeStyle = '#4c6b3a'; g.lineWidth = 2.5; for (let k = 0; k < 8; k++) { g.beginPath(); for (let a = 0; a <= T + .1; a += .2) { const r = 14 + k * 15 + Math.sin(a * 3 + k * .5) * (5 + k); g.lineTo(110 + Math.cos(a) * r * 1.2, 88 + Math.sin(a) * r); } g.stroke(); } g.strokeStyle = '#ffb340'; g.lineWidth = 4; g.setLineDash([10, 7]); g.beginPath(); g.moveTo(20, h); g.bezierCurveTo(60, 60, 130, 150, 190, 20); g.stroke(); g.setLineDash([]); box(208, 0, 92, h, '#171f15'); text('ALT', 254, 24, 15, '#9fbf86'); text('142 m', 254, 48, 24, '#eef6e6'); text('4x4 HI', 254, 92, 22, '#ffb340'); text('NNE', 254, 136, 28, '#eef6e6'); });
  at('sport', (w, h) => { box(0, 0, w, h, '#06070a', 6); for (let i = 0; i < 30; i++) { const t = i / 29 ; box(16 + i * 10, 26 - Math.sin(t * Math.PI) * 14, 7, 24, i < 5 ? '#f2f6f8' : i > 24 ? '#7a1a12' : '#2a3138', 2); } for (let i = 0; i < 8; i++) text(String(i), 20 + i * 41.5, 62, 13, i > 5 ? '#ff4a2a' : '#aeb8bf'); text('D', w / 2, 90, 44, '#ff7a3c', 'Arial', 800); text('SPORT', 60, 92, 18, '#4fc3ff'); text('24 C', 268, 82, 16, '#dfe8ee'); text('FUEL', 246, 102, 12, '#aeb8bf'); box(266, 98, 46, 7, '#2a3138', 3); box(266, 98, 34, 7, '#7dffb0', 3); });
  at('laptop', (w, h) => { box(0, 0, w, h, '#0b1730', 4); box(0, 0, w, 24, '#24457f'); text('CALDER DISPATCH', 88, 13, 15, '#ffffff'); text('UNIT 114', 252, 13, 14, '#ffd98a'); for (let i = 0; i < 5; i++) { box(8, 32 + i * 24, 158, 20, i === 1 ? '#7d2420' : '#142a52', 3); g.textAlign = 'left'; text(['10-4 PIER ST', '211 PALMETTO', '415 THE FLOAT', 'TOW HARBOUR', 'CLEAR'][i], 14, 43 + i * 24, 13, '#d9e6ff', mono); g.textAlign = 'center'; } box(174, 32, 118, 116, '#12233f', 3); g.strokeStyle = '#3f6db4'; g.lineWidth = 4; for (const k of [58, 92, 124]) { g.beginPath(); g.moveTo(174, k); g.lineTo(292, k); g.moveTo(k + 126, 32); g.lineTo(k + 126, 148); g.stroke(); } g.fillStyle = '#ff5a4a'; g.beginPath(); g.arc(218, 92, 7, 0, T); g.fill(); g.fillStyle = '#ffd040'; g.beginPath(); g.arc(250, 124, 6, 0, T); g.fill(); box(8, 158, w - 16, 24, '#142a52', 3); text('PLATE CHECK  >_', 80, 171, 13, '#8ec0ff', mono); });
  at('stack', (w, h) => { box(0, 0, w, h, '#101316', 6); for (let i = 0; i < 3; i++) { const y = 6 + i * 48; box(6, y, w - 12, 42, '#1b2024', 4); box(14, y + 7, 100, 26, i === 1 ? '#3a1408' : '#0a2a1a', 3); text(['CH 04', 'TAC 2', 'P.A.'][i], 64, y + 21, 20, i === 1 ? '#ff9a4a' : '#7dffb0', mono); for (let k = 0; k < 3; k++) box(124 + k * 24, y + 12, 18, 16, k === i ? '#ffb340' : '#39424a', 3); g.fillStyle = '#59636b'; g.beginPath(); g.arc(218, y + 21, 14, 0, T); g.fill(); g.fillStyle = '#e8eef2'; g.fillRect(216, y + 8, 4, 10); } });
  at('siren', (w, h) => { box(0, 0, w, h, '#0e1114', 6); ['WAIL', 'YELP', 'HORN', 'LEFT', 'TAKE', 'RIGHT'].forEach((t, i) => { const x = 8 + (i % 3) * 80, y = 8 + (i > 2) * 39; box(x, y, 74, 34, ['#c22418', '#c26a12', '#33404a', '#14489a', '#c22418', '#14489a'][i], 5); text(t, x + 37, y + 18, 17, '#fff6e8'); }); });
  at('meter', (w, h) => { box(0, 0, w, h, '#0c0808', 6); text('$ 14.60', 128, 36, 46, '#ff3a22', mono); text('HIRED   TARIFF 1', 124, 74, 15, '#ffb340'); });
  at('card', (w, h) => { box(0, 0, w, h, '#f3ead2', 6); box(0, 0, w, 26, '#e0a21c', 6); text('CAB LICENCE', w / 2, 14, 13, '#20180a'); box(25, 34, 54, 58, '#9fb7bd', 3); g.fillStyle = '#7a5640'; g.beginPath(); g.arc(55, 56, 13, 0, T); g.fill(); box(34, 72, 42, 20, '#2b4a5c', 6); text('No. 027', w / 2, 108, 17, '#20180a'); text('CALDER CITY', w / 2, 130, 11, '#20180a'); });
  at('paper', (w, h) => { box(0, 0, w, h, '#efece2'); text('DELIVERIES', w / 2, 14, 13, '#26313a'); for (let i = 0; i < 8; i++) { box(8, 28 + i * 12, 8, 8, i < 3 ? '#2b7a4b' : '#c9c5b8'); box(22, 30 + i * 12, 50 + (i * 37 % 30), 4, '#7d848a'); } });
  // clear pixels keep the ink's colour nearby, so edges do not go dark when the picture is seen small
  atlasTex = new THREE.CanvasTexture(c); atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = 8; return atlasTex;
}


// body stations: [z, floor, shoulder, deck centre, half width]
// cabin: [cowl z, cowl y, roof front z, roof rear z, rear base z, rear base y, roof y, base half width, roof half width]
// side: [rear end of the side glass, dark pillars...]
// as: whose fittings it wears. cut: how far the doors are drawn in under the crease, lean: how far the side leans in above it. hump: wings raised over the front and rear wheels,
// valley: the deck lies lower than they do. draw: how much nose and tail narrow. bow: nose and tail curve back at the corners, rake: + leans the face back, - forward. kit: what is bolted on (styling.js)
const SHAPE = {
  sedan: { wheel: { r: .35, x: .83, f: 1.45, b: -1.42, w: .27, spokes: 10 }, doors: [.84, -.24, -1.06], side: [-1.16, -.24], cut: .035, lean: .03, crease: .74, flare: .03, bow: [.14, .08], rake: [.12, -.06], arc: .03,
    body: [[2.34, .20, .66, .71, .89], [2.04, .17, .77, .82, .935], [1.45, .17, .83, .885, .95], [.95, .17, .87, .94, .935], [0, .17, .89, .96, .935], [-1.20, .18, .93, 1.0, .95], [-2.0, .24, .94, 1.02, .94], [-2.32, .36, .90, 1.0, .88]],
    cabin: [.95, .945, .02, -.70, -1.66, 1.03, 1.36, .80, .57], kit: { splitter: .05, skirt: 1, duck: .035, pipes: [.52, .60], diffuser: 3, sidevent: 0 } },
  van: { wheel: { r: .37, x: .89, f: 1.68, b: -1.52, w: .28, spokes: 6 }, doors: [1.52, .45, -1.0], side: [.45], tall: true, solid: true, cut: .03, lean: .02, crease: .62, flare: .045, bow: [.16, .03], rake: [.12, 0],
    body: [[2.52, .24, .90, .98, .93], [2.28, .20, 1.02, 1.10, .985], [1.90, .20, 1.10, 1.19, .995], [1.40, .20, 1.13, 1.21, 1.0], [-2.50, .24, 1.13, 1.21, .995]],
    cabin: [2.05, 1.17, 1.02, -2.20, -2.42, 1.21, 2.08, .89, .80], kit: { splitter: .05, skirt: 1, roofwing: .16, pipes: [.62] } },
  suv: { wheel: { r: .42, x: .89, f: 1.47, b: -1.43, w: .32, spokes: 5 }, doors: [.92, -.18, -1.14], side: [-1.72, -.18, -1.2], flare: .05, clad: true, tall: true, cut: .03, lean: .04, crease: .7, bow: [.16, .1], rake: [.06, -.04], arc: .03,
    body: [[2.34, .42, .96, 1.03, .94], [2.08, .35, 1.03, 1.10, .985], [1.12, .34, 1.07, 1.14, .99], [0, .34, 1.09, 1.16, .985], [-1.43, .35, 1.12, 1.18, 1.0], [-2.34, .46, 1.10, 1.17, .95]],
    cabin: [1.05, 1.14, .16, -1.40, -2.12, 1.18, 1.72, .86, .67], kit: { roofwing: .14, pipes: [.55, .66], rails: 1, hoodvent: 1 } },
  muscle: { wheel: { r: .375, x: .90, f: 1.56, b: -1.34, w: .35, spokes: 5 }, doors: [.30, -.98], side: [-1.12], flare: .06, cut: .035, lean: .02, crease: .8, crisp: true, bow: [.08, .06], rake: [-.16, .12],
    body: [[2.46, .24, .76, .80, .96], [2.20, .18, .83, .87, 1.0], [1.55, .17, .87, .91, 1.01], [.55, .17, .87, .93, .97], [-.50, .17, .87, .94, .97], [-1.35, .19, .97, 1.01, 1.05], [-2.02, .24, .95, 1.03, 1.02], [-2.46, .40, .90, 1.0, .95]],
    cabin: [.30, .92, -.42, -.80, -1.98, 1.02, 1.25, .80, .55], kit: { splitter: .08, pipes: [.5, .62], vents: 1 } },
  taxi: { wheel: { r: .35, x: .82, f: 1.44, b: -1.36, w: .25, spokes: 0 }, doors: [.92, -.14, -1.04], side: [-1.12, -.14], tall: true, cut: .02, lean: .03, crease: .72, flare: .05, bow: [.2, .14], rake: [.05, .1], arc: .04, hump: [.05, .04],
    body: [[2.28, .26, .70, .77, .80], [2.0, .20, .82, .90, .90], [1.40, .19, .91, .98, .935], [.96, .19, .95, 1.02, .93], [-1.42, .20, .98, 1.05, .94], [-1.95, .23, .96, 1.05, .92], [-2.26, .36, .87, .97, .83]],
    cabin: [.96, 1.01, .30, -.98, -1.55, 1.05, 1.56, .80, .64], kit: { skirt: 1, pipes: [.5] } },
  police: { wheel: { r: .365, x: .88, f: 1.55, b: -1.46, w: .31, spokes: 6 }, doors: [.80, -.40, -1.10], side: [-1.22, -.40], flare: .055, cut: .035, lean: .03, crease: .76, crisp: true, bow: [.1, .06], rake: [-.08, .08],
    body: [[2.44, .24, .76, .81, .94], [2.18, .19, .83, .88, .985], [1.60, .18, .88, .93, .99], [.92, .18, .91, .97, .97], [-.6, .18, .92, .99, .97], [-1.45, .20, .98, 1.03, 1.03], [-2.1, .26, .97, 1.05, 1.01], [-2.42, .40, .93, 1.02, .94]],
    cabin: [.88, .97, -.02, -.78, -1.86, 1.04, 1.38, .83, .60], kit: { splitter: .05, skirt: 1, duck: .05, pipes: [.5, .62], hoodvent: 1 } },
  pickup: { wheel: { r: .41, x: .90, f: 1.76, b: -1.62, w: .33, spokes: 6 }, doors: [.92, -.44], side: [-.40], flare: .05, clad: true, tall: true, bed: [-2.52, -.72], bedY: .66, cut: .03, lean: .025, crease: .74, crisp: true, bow: [.1, .02], rake: [-.08, 0],
    body: [[2.68, .36, .96, 1.03, .95], [2.42, .30, 1.02, 1.09, .99], [1.50, .29, 1.05, 1.12, .995], [.98, .29, 1.07, 1.14, .985], [-.60, .29, 1.08, 1.14, .985], [-1.62, .30, 1.10, 1.14, 1.0], [-2.66, .38, 1.08, 1.12, .97]],
    cabin: [.98, 1.13, .22, -.42, -.62, 1.14, 1.68, .86, .69], kit: { splitter: .05, hoodvent: 1, pipes: [.6] } },
  // a flat wedge with the engine behind you
  wedge: { as: 'super', wheel: { r: .335, rb: .355, x: .89, f: 1.33, b: -1.30, w: .32, spokes: 5 }, doors: [.72, -.62], side: [-.86], cut: .06, lean: .05, crease: .58, crisp: true, bow: [.26, .1], rake: [.5, -.16], hump: [.10, .03], draw: [.2, .06], valley: true, flare: .035,
    body: [[2.20, .15, .43, .46, .90], [1.95, .13, .52, .54, .955], [1.33, .12, .64, .65, .985], [.95, .12, .67, .71, .97], [0, .12, .75, .80, .965], [-.9, .13, .85, .90, 1.0], [-1.5, .15, .89, .95, 1.02], [-2.12, .30, .88, .95, .98]],
    cabin: [1.02, .73, -.08, -.52, -1.62, .93, 1.07, .80, .50], kit: { splitter: .1, skirt: 1, intake: [-.62, .36, .2], louvre: 5, wing: [1.13, -2.06, .86, .26], pipes: [.12, .24], diffuser: 5, hoodvent: 1 } },
  // teardrop, with a wing that rises and tilts by itself
  hyper: { as: 'super', wheel: { r: .345, rb: .365, x: .90, f: 1.38, b: -1.34, w: .34, spokes: 7 }, doors: [.82, -.50], side: [-.74], cut: .10, lean: .05, crease: .5, bow: [.34, .18], rake: [.28, .2], hump: [.13, .09], draw: [.16, .1], valley: true, flare: .06, arc: .05,
    body: [[2.28, .14, .45, .46, .88], [2.0, .12, .54, .55, .95], [1.38, .11, .64, .65, .99], [1.0, .11, .68, .71, .95], [0, .11, .73, .78, .91], [-.8, .12, .82, .84, .97], [-1.4, .14, .86, .87, 1.02], [-2.22, .34, .83, .86, .96]],
    cabin: [1.18, .74, .14, -.36, -1.90, .86, 1.10, .74, .42], kit: { splitter: .12, skirt: 1, intake: [-.66, .42, .26], snorkel: 1, pipes: [.09], diffuser: 7, hoodvent: 1, active: [.90, -2.0, .84, .30], canard: 1 } },
  // most of it is bonnet
  gt: { as: 'gt', wheel: { r: .36, x: .87, f: 1.62, b: -1.32, w: .31, spokes: 10 }, doors: [.12, -1.02], side: [-1.14], cut: .04, lean: .05, crease: .7, bow: [.22, .16], rake: [-.05, .14], hump: [.06, .05], draw: [.16, .12], valley: true, flare: .045, arc: .05,
    body: [[2.44, .18, .58, .63, .84], [2.12, .15, .72, .77, .92], [1.62, .15, .79, .85, .95], [.4, .15, .84, .90, .92], [-.5, .15, .86, .93, .92], [-1.32, .17, .93, .96, .99], [-1.95, .22, .90, .97, .95], [-2.30, .36, .86, .94, .87]],
    cabin: [.24, .90, -.52, -.86, -1.94, .975, 1.23, .79, .52], kit: { splitter: .05, skirt: 1, duck: .06, pipes: [.42, .52], diffuser: 3, vents: 2, hoodvent: 2 } },
  // a hot hatch built for loose stones
  rally: { as: 'rally', wheel: { r: .345, x: .87, f: 1.27, b: -1.24, w: .28, spokes: 8 }, doors: [.76, -.30], side: [-1.46, -.30], cut: .03, lean: .03, crease: .72, crisp: true, bow: [.12, .06], rake: [.08, -.03], flare: .085, tall: true, hatch: true,
    body: [[2.0, .27, .70, .76, .86], [1.75, .23, .80, .85, .92], [1.2, .22, .86, .91, .94], [.82, .22, .89, .95, .91], [-1.25, .23, .94, 1.0, .93], [-1.72, .27, .94, 1.0, .92], [-1.96, .36, .90, .98, .87]],
    cabin: [.86, .945, .06, -1.30, -1.80, 1.02, 1.42, .80, .62], kit: { splitter: .07, skirt: 1, roofwing: .3, pod: 4, flaps: 1, scoop: 1, roofscoop: 1, livery: 1, pipes: [.46], hoodvent: 1 } },
  // lifted, for the sand
  desert: { as: 'pickup', wheel: { r: .50, x: .97, f: 1.72, b: -1.58, w: .38, spokes: 6 }, doors: [.92, -.44], side: [-.40], flare: .07, clad: true, tall: true, bed: [-2.38, -.74], bedY: .98, cut: .03, lean: .03, crease: .7, crisp: true, bow: [.14, .03], rake: [.05, 0],
    body: [[2.42, .74, 1.18, 1.25, .84], [2.2, .66, 1.24, 1.32, .92], [1.72, .62, 1.28, 1.36, .94], [1.0, .62, 1.29, 1.37, .93], [-.6, .62, 1.30, 1.37, .93], [-2.50, .74, 1.30, 1.34, .91]],
    cabin: [1.0, 1.36, .30, -.42, -.60, 1.37, 1.92, .82, .68], kit: { bar: 1, spare: 1, hoodvent: 1, bull: 1, flaps: 2, snout: 1 } },
  // sixty years old, chopped, lowered, and better than new
  classic: { as: 'classic', wheel: { r: .345, x: .85, f: 1.66, b: -1.50, w: .24, spokes: 0, white: true }, doors: [.56, -.72], side: [-.98], cut: .03, lean: .03, crease: .66, bow: [.12, .1], rake: [-.12, -.14], flare: .02,
    body: [[2.60, .22, .72, .77, .93], [2.3, .16, .80, .85, .98], [1.6, .15, .84, .89, 1.0], [.7, .15, .86, .92, .98], [-1.4, .16, .88, .94, .99], [-2.2, .21, .89, .95, .97], [-2.66, .33, .86, .92, .92]],
    cabin: [.68, .92, .06, -.66, -1.22, .945, 1.29, .80, .61], kit: { fins: .22, chrome: 1, pipes: [.55, .64], twotone: 1 } },
  // no roof at all: a windscreen, two seats, and the hood folded behind them
  roadster: { as: 'gt', open: true, wheel: { r: .34, x: .86, f: 1.44, b: -1.36, w: .28, spokes: 12 }, doors: [.46, -.66], side: [-.98], cut: .04, lean: .04, crease: .68, bow: [.2, .14], rake: [-.04, .12], hump: [.05, .06], draw: [.16, .12], flare: .045,
    body: [[2.2, .18, .58, .63, .86], [1.9, .15, .71, .76, .93], [1.42, .15, .79, .85, .96], [.6, .15, .84, .90, .94], [-.6, .15, .86, .93, .94], [-1.36, .17, .92, .97, .99], [-1.9, .22, .90, .96, .95], [-2.2, .36, .86, .93, .88]],
    cabin: [.62, .90, .06, -.60, -1.24, .95, 1.27, .80, .56], kit: { skirt: 1, pipes: [.42, .52], vents: 2, duck: .04 } },
  // FOR THE RACE ISLAND. electric, one smooth drop with the cabin far forward
  lumen: { as: 'super', wheel: { r: .35, rb: .36, x: .89, f: 1.46, b: -1.42, w: .31, spokes: 9 }, doors: [.84, -.52], side: [-.82], cut: .07, lean: .05, crease: .5, bow: [.24, .16], rake: [.2, .22], hump: [.07, .05], draw: [.2, .16], valley: true, flare: .05, arc: .05,
    body: [[2.2, .17, .50, .53, .84], [1.94, .14, .60, .63, .92], [1.46, .13, .71, .74, .98], [1.12, .13, .74, .78, .95], [0, .13, .80, .85, .92], [-.9, .14, .87, .91, .98], [-1.46, .16, .90, .93, 1.0], [-2.2, .36, .86, .89, .90]],
    cabin: [1.22, .80, .12, -.52, -1.9, .90, 1.16, .80, .54], kit: { splitter: .05, skirt: 1, diffuser: 5, duck: .05, pipes: [] } },
  // a track car with number plates: every edge moves air
  undertow: { as: 'super', wheel: { r: .335, rb: .355, x: .90, f: 1.40, b: -1.36, w: .35, spokes: 10 }, doors: [.74, -.52], side: [-.76], cut: .12, lean: .04, crease: .56, crisp: true, bow: [.18, .06], rake: [.42, .02], hump: [.16, .12], draw: [.12, .04], valley: true, flare: .08,
    body: [[2.3, .12, .41, .43, .93], [2.02, .11, .53, .54, .98], [1.42, .11, .65, .66, 1.01], [1.02, .11, .66, .69, .94], [0, .11, .71, .76, .90], [-.84, .12, .82, .85, .98], [-1.4, .14, .86, .87, 1.03], [-2.24, .34, .81, .84, 1.0]],
    cabin: [1.12, .735, .12, -.38, -1.76, .86, 1.09, .73, .42], kit: { splitter: .15, skirt: 1, intake: [-.64, .4, .24], snorkel: 1, louvre: 6, wing: [1.2, -2.1, .92, .3], pipes: [.08], diffuser: 9, hoodvent: 2, canard: 1 } },
  // small, light, nothing it does not need
  petrel: { as: 'gt', wheel: { r: .31, x: .80, f: 1.22, b: -1.16, w: .24, spokes: 6 }, doors: [.46, -.62], side: [-.88], cut: .04, lean: .05, crease: .68, bow: [.26, .2], rake: [-.02, .16], hump: [.07, .05], draw: [.16, .13], flare: .05, arc: .04,
    body: [[1.94, .18, .55, .60, .78], [1.68, .15, .68, .72, .86], [1.22, .15, .77, .82, .91], [.6, .15, .81, .87, .88], [-.5, .15, .84, .91, .88], [-1.16, .17, .89, .94, .93], [-1.62, .23, .87, .93, .89], [-1.92, .36, .83, .90, .81]],
    cabin: [.62, .87, -.08, -.6, -1.36, .94, 1.24, .76, .5], kit: { splitter: .03, skirt: 1, duck: .05, pipes: [.3], hoodvent: 1 } },
  medic: { as: 'medic', wheel: { r: .40, x: .92, f: 1.92, b: -1.70, w: .27, spokes: 0 }, doors: [1.70, .62], side: [.62], tall: true, solid: true, cut: .02, crease: .62, flare: .03, bow: [.14, .02], rake: [.1, 0],
    body: [[2.78, .32, .98, 1.06, .95], [2.54, .27, 1.09, 1.17, 1.01], [2.1, .27, 1.16, 1.25, 1.03], [1.5, .27, 1.19, 1.27, 1.04], [-2.84, .32, 1.19, 1.27, 1.04]],
    cabin: [2.2, 1.24, 1.24, -2.70, -2.80, 1.27, 2.50, .95, .92], kit: { rescue: 1 } },
  truck: { as: 'truck', wheel: { r: .46, x: .96, f: 2.18, b: -1.92, w: .34, spokes: 8 }, doors: [2.42, 1.22], side: [1.26], tall: true, clad: true, bed: [-3.2, .85], bedY: .95, cut: .02, crease: .7, flare: .03, crisp: true, bow: [.1, 0], rake: [-.03, 0],
    body: [[3.14, .46, 1.14, 1.2, .98], [2.95, .40, 1.2, 1.27, 1.04], [2.5, .39, 1.22, 1.29, 1.05], [.98, .39, 1.24, 1.30, 1.05], [.9, .55, .98, 1.02, 1.0], [-3.3, .55, .98, 1.02, 1.0]],
    cabin: [2.62, 1.28, 2.08, 1.24, 1.08, 1.30, 2.22, .92, .82], kit: { cargo: [-3.28, .84, 1.12, 1.04, 2.86], stacks: 1, sunvisor: 1 } },
  bus: { as: 'bus', header: .22, wheel: { r: .48, x: 1.04, f: 2.72, b: -2.30, w: .32, spokes: 0 }, doors: [3.95, 3.05, 0, -.95], side: [-4.02, 3.0, 1.75, .5, -.75, -2.0, -3.2], tall: true, cut: .015, crease: .7, bow: [.12, .06], rake: [.05, -.03],
    body: [[4.42, .36, 1.0, 1.06, 1.16], [4.2, .30, 1.08, 1.14, 1.21], [3.4, .30, 1.10, 1.16, 1.22], [-4.0, .30, 1.10, 1.16, 1.22], [-4.42, .40, 1.05, 1.12, 1.16]],
    cabin: [4.30, 1.15, 3.92, -4.10, -4.26, 1.17, 2.86, 1.15, 1.06], eye: [.62, 2.02, 3.2], floor: .78, kit: { coach: 1 } },
  /* EVERYDAY CARS OF THE REAL CITIES (`like`: whose cabin, wheels and lamps it has unless the tables below say otherwise) */
  saloon: { as: 'sedan', like: 'sedan', wheel: { r: .335, x: .8, f: 1.42, b: -1.38, w: .23, spokes: 10 }, doors: [.90, -.12, -1.02], side: [-1.24, -.12], cut: .02, lean: .03, crease: .74, flare: .02, bow: [.2, .1], rake: [.1, -.03], arc: .04,
    body: [[2.30, .24, .70, .77, .84], [2.0, .19, .83, .89, .90], [1.42, .18, .90, .96, .915], [.98, .18, .94, 1.0, .905], [0, .18, .96, 1.03, .91], [-1.2, .19, .99, 1.06, .915], [-1.95, .25, 1.0, 1.08, .90], [-2.32, .36, .95, 1.05, .85]],
    cabin: [1.02, 1.0, .22, -.86, -1.64, 1.09, 1.47, .79, .60], kit: { pipes: [.5] } },
  hatch: { as: 'hatch', like: 'sedan', wheel: { r: .30, x: .76, f: 1.20, b: -1.16, w: .2, spokes: 8 }, doors: [.80, -.20, -.98], side: [-1.40, -.20], cut: .02, lean: .03, crease: .72, flare: .03, tall: true, hatch: true, bow: [.22, .12], rake: [.14, -.05], arc: .03,
    body: [[1.86, .24, .74, .82, .76], [1.6, .20, .88, .95, .82], [1.2, .19, .94, 1.01, .84], [.86, .19, .97, 1.04, .83], [-1.16, .2, 1.01, 1.07, .84], [-1.6, .24, 1.01, 1.07, .83], [-1.84, .34, .96, 1.04, .79]],
    cabin: [.92, 1.03, .18, -1.22, -1.72, 1.09, 1.52, .73, .58], kit: { roofwing: .12, pipes: [.4] } },
  // no engine, no grille: one line from nose to tail
  ev: { as: 'ev', like: 'sedan', wheel: { r: .35, x: .84, f: 1.46, b: -1.42, w: .25, spokes: 10 }, doors: [.98, -.14, -1.08], side: [-1.34, -.14], cut: .04, lean: .04, crease: .66, flare: .035, bow: [.26, .14], rake: [.16, .06], arc: .08,
    body: [[2.30, .20, .62, .69, .86], [2.0, .17, .76, .82, .93], [1.46, .16, .86, .91, .955], [1.1, .16, .89, .95, .94], [0, .16, .93, .99, .94], [-1.4, .17, .98, 1.03, .96], [-2.0, .24, .98, 1.05, .94], [-2.32, .36, .93, 1.02, .87]],
    cabin: [1.16, .96, .06, -.72, -1.88, 1.06, 1.44, .82, .56], kit: { skirt: 1, duck: .02, pipes: [] } },
  // big, bright and never off the boulevard
  lux: { as: 'suv', like: 'suv', wheel: { r: .42, x: .9, f: 1.50, b: -1.46, w: .3, spokes: 10 }, doors: [1.06, -.10, -1.12], side: [-1.74, -.10, -1.08], tall: true, cut: .025, lean: .03, crease: .76, flare: .035, bow: [.14, .05], rake: [-.02, .04], arc: .02,
    body: [[2.44, .34, 1.0, 1.07, .95], [2.16, .29, 1.10, 1.17, 1.0], [1.5, .28, 1.14, 1.21, 1.01], [1.1, .28, 1.15, 1.22, 1.0], [-1.5, .29, 1.18, 1.24, 1.01], [-2.46, .40, 1.16, 1.23, .97]],
    cabin: [1.16, 1.20, .34, -1.72, -2.28, 1.24, 1.84, .88, .72], kit: { roofwing: .14, rails: 1, skirt: 1, pipes: [.55, .66] } },
  // upright, round-eyed, with room for a hat
  cab: { as: 'taxi', like: 'taxi', wheel: { r: .345, x: .82, f: 1.46, b: -1.38, w: .23, spokes: 0 }, doors: [1.0, -.06, -1.04], side: [-1.44, -.06, -1.0], tall: true, cut: .015, lean: .03, crease: .74, flare: .035, bow: [.24, .12], rake: [.04, .06], arc: .03, hump: [.04, .02],
    body: [[2.30, .28, .82, .90, .80], [2.0, .22, .97, 1.04, .90], [1.42, .21, 1.03, 1.10, .93], [1.05, .21, 1.06, 1.12, .925], [-1.42, .22, 1.09, 1.15, .93], [-1.95, .26, 1.07, 1.14, .91], [-2.28, .38, .98, 1.07, .84]],
    cabin: [1.06, 1.11, .54, -1.28, -1.90, 1.15, 1.80, .81, .70], kit: { plain: 1, sign: '#ffb84a', pipes: [.5] } },
  minibus: { as: 'bus', like: 'bus', header: .2, wheel: { r: .38, x: .92, f: 2.2, b: -1.9, w: .24, spokes: 0 }, doors: [3.0, 2.0, .25, -.75], side: [-3.05, 2.1, 1.0, -.1, -1.2, -2.2], tall: true, cut: .015, crease: .7, bow: [.2, .06], rake: [.1, -.02],
    body: [[3.42, .34, 1.0, 1.07, .93], [3.2, .28, 1.11, 1.18, .99], [2.5, .28, 1.15, 1.21, 1.01], [-3.1, .28, 1.15, 1.21, 1.01], [-3.42, .38, 1.10, 1.17, .96]],
    cabin: [3.25, 1.20, 2.82, -3.12, -3.30, 1.22, 2.60, .97, .88], eye: [.5, 1.9, 2.25], kit: { roof: '#a8241c', band: '#a8241c' } },
  school: { as: 'school', like: 'bus', header: .32, wheel: { r: .48, x: 1.0, f: 3.46, b: -2.7, w: .3, spokes: 0 }, doors: [2.5, 1.6], side: [-4.2, 1.7, .8, -.1, -1.0, -1.9, -2.8, -3.6], tall: true, cut: .01, crease: .72, bow: [.12, .03], rake: [0, 0], flare: .0,
    body: [[4.5, .48, 1.06, 1.14, .88], [4.2, .42, 1.22, 1.30, .98], [3.2, .42, 1.30, 1.38, 1.05], [2.98, .42, 1.32, 1.38, 1.17], [2.6, .42, 1.32, 1.38, 1.2], [-4.3, .44, 1.32, 1.38, 1.2], [-4.6, .52, 1.28, 1.36, 1.16]],
    cabin: [2.95, 1.37, 2.5, -4.35, -4.5, 1.39, 2.98, 1.13, 1.02], eye: [.6, 2.12, 1.75], kit: { school: 1, pipes: [] } },
  parcel: { as: 'van', like: 'van', wheel: { r: .40, x: .92, f: 1.85, b: -1.75, w: .27, spokes: 6 }, doors: [1.75, .78, -1.3], side: [.80], tall: true, solid: true, cut: .01, lean: .01, crease: .62, flare: .02, bow: [.12, .02], rake: [.06, 0],
    body: [[2.62, .34, 1.02, 1.10, .98], [2.42, .30, 1.20, 1.28, 1.04], [2.0, .30, 1.28, 1.36, 1.06], [-2.9, .34, 1.28, 1.36, 1.06]],
    cabin: [2.2, 1.34, 1.78, -2.70, -2.82, 1.36, 2.72, .98, .94], kit: { band: '#1c7f86' } },
  fire: { as: 'truck', like: 'truck', wheel: { r: .46, x: .96, f: 2.18, b: -1.92, w: .34, spokes: 8 }, doors: [2.42, 1.22], side: [1.26], tall: true, clad: true, bed: [-3.2, .85], bedY: .95, cut: .02, crease: .7, flare: .03, crisp: true, bow: [.06, 0], rake: [0, 0],
    body: [[3.14, .46, 1.18, 1.24, 1.0], [2.95, .40, 1.24, 1.31, 1.05], [2.5, .39, 1.26, 1.33, 1.05], [.98, .39, 1.28, 1.34, 1.05], [.9, .55, .98, 1.02, 1.0], [-3.3, .55, .98, 1.02, 1.0]],
    cabin: [2.86, 1.32, 2.5, 1.24, 1.08, 1.34, 2.36, .93, .86], kit: { engine: [-3.28, .84, 1.12, 1.0, 2.5] } },
  lorry: { as: 'truck', like: 'truck', wheel: { r: .46, x: .96, f: 2.18, b: -1.92, w: .34, spokes: 0 }, doors: [2.42, 1.22], side: [1.26], tall: true, clad: true, bed: [-3.2, .85], bedY: .95, cut: .01, crease: .7, flare: .03, crisp: true, bow: [.12, 0], rake: [0, 0],
    body: [[3.06, .46, 1.18, 1.24, .96], [2.9, .40, 1.24, 1.31, 1.02], [2.5, .39, 1.26, 1.33, 1.04], [.98, .39, 1.28, 1.34, 1.04], [.9, .55, .98, 1.02, 1.0], [-3.3, .55, .98, 1.02, 1.0]],
    cabin: [2.8, 1.32, 2.5, 1.24, 1.08, 1.34, 2.3, .92, .86], kit: { lorry: [-3.28, .84, 1.12, 1.0, 2.25], sunvisor: 1 } },
};
// the saloon as a taxi: each city has its own roof and its own sign
for (const [id, sign, roof] of [['nycab', '#f4ead0', null], ['hkcab', '#f4f1e6', '#c9cdd1'], ['sgcab', '#8fe08a', null], ['dxbcab', '#f2efe4', '#a8161b']]) SHAPE[id] = { ...SHAPE.saloon, like: 'saloon', kit: { ...SHAPE.saloon.kit, sign, roof } };
const toeOf = (id) => SHAPE[id].cabin[0] + (SHAPE[id].tall ? 0 : .34);      // where the floor ends in front
const eyeFor = (id) => { if (SHAPE[id].eye) return SHAPE[id].eye; const [zc, yc, , , , , yr] = SHAPE[id].cabin; return [.37, Math.min(yc + .3, yr - (yr < 1.4 ? .18 : .14)), zc - (yr < 1.4 ? .9 : 1.02)]; };

/* ------------------------------------------------------------ mesh bag */
// Triangles collected per material key. Curved skins bring their own normals; small parts get smooth normals per block, so block edges stay crisp.
export function bag(police = false, close = true, warp = null) {
  let tag = '';      // which removable part is being built: its triangles are kept together under key@part
  const mk = (k) => (police && k === 'paint' ? 'livery' : k) + tag;
  const out = {}, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tmp = new THREE.Color(), ids = new Map();
  const part = (key) => out[key] || (out[key] = { p: [], n: [], c: [], i: [] });
  function vert(key, color, v, n) { if (police && key === 'paint') color = C.navy; const p = part(mk(key)); tmp.set(color); p.p.push(v[0], v[1], v[2]); p.n.push(n[0], n[1], n[2]); p.c.push(tmp.r, tmp.g, tmp.b); return p.p.length / 3 - 1; }
  function tri(key, i, j, k) {
    key = mk(key); const p = out[key].p; a.fromArray(p, i * 3); b.fromArray(p, j * 3).sub(a); c.fromArray(p, k * 3).sub(a);
    if (b.cross(c).lengthSq() > 1e-12) out[key].i.push(i, j, k);             // slivers with no area are left out
  }
  function add(key, color, pts, idx) {
    const nor = pts.map(() => new THREE.Vector3());
    for (let k = 0; k < idx.length; k += 3) {
      a.fromArray(pts[idx[k]]); b.fromArray(pts[idx[k + 1]]).sub(a); c.fromArray(pts[idx[k + 2]]).sub(a); b.cross(c);
      for (let e = 0; e < 3; e++) nor[idx[k + e]].add(b);
    }
    const at = pts.map((v, k) => { const n = nor[k].normalize(); return vert(key, color, v, [n.x, n.y, n.z]); });
    for (let k = 0; k < idx.length; k += 3) tri(key, at[idx[k]], at[idx[k + 1]], at[idx[k + 2]]);
  }
  // rows of equal length; winding: normal = (next point - point) x (next row - row)
  function grid(key, color, rows) {
    const n = rows[0].length, pts = [], idx = [];
    for (const r of rows) for (const v of r) pts.push(v);
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const s = j * n + i; idx.push(s, s + 1, s + n, s + 1, s + n + 1, s + n); }
    add(key, color, pts, idx);
  }
  // corners anticlockwise seen from outside: bottom left, bottom right, top right, top left
  function patch(key, color, a0, b0, c0, d0) { grid(key, color, [[a0, b0], [d0, c0]]); }
  // box centred at (x,y,z), optionally tipped about X
  function box(key, color, x, y, z, w, h, d, tilt = 0) {
    const s = Math.sin(tilt), co = Math.cos(tilt), P = (i, j, k) => [x + i * w / 2, y + j * h / 2 * co - k * d / 2 * s, z + j * h / 2 * s + k * d / 2 * co];
    patch(key, color, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)); patch(key, color, P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1));
    patch(key, color, P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1)); patch(key, color, P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1));
    patch(key, color, P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)); patch(key, color, P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1));
  }
  // round bar along a list of points
  function tube(key, color, path, r, sides = 6) {
    const up = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), rows = [], L = path.length, end = path[L - 1], hoop = L > 4 && Math.hypot(end[0] - path[0][0], end[1] - path[0][1], end[2] - path[0][2]) < 1e-5, across = new THREE.Vector3();
    if (hoop) { const m = path[L >> 1], q = path[L >> 2]; across.set(q[0] - end[0], q[1] - end[1], q[2] - end[2]).cross(t.set(m[0] - end[0], m[1] - end[1], m[2] - end[2])).normalize(); }   // a closed hoop keeps one steady frame, so it meets itself without a kink
    path.forEach((p, k) => {
      const q = path[hoop && k === L - 1 ? 1 : Math.min(k + 1, L - 1)], o = path[hoop && !k ? L - 2 : Math.max(k - 1, 0)];
      t.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(); if (hoop) up.copy(across); else { up.set(0, 1, 0); if (Math.abs(t.y) > .9) up.set(1, 0, 0); } u.crossVectors(up, t).normalize(); w.crossVectors(t, u);
      rows.push(Array.from({ length: sides + 1 }, (_, i) => { const a1 = i / sides * Math.PI * 2, co = Math.cos(a1) * r, si = Math.sin(a1) * r; return [p[0] + u.x * co + w.x * si, p[1] + u.y * co + w.y * si, p[2] + u.z * co + w.z * si]; }));
    });
    grid(key, color, rows);
  }
  // rings of equal length joined into a solid, closed at both ends; rings turn right-handed about the direction they advance in
  function loft(key, color, rings, caps = true) {
    grid(key, color, rings);
    if (!caps) return;
    for (const [ring, first] of [[rings[0], true], [rings[rings.length - 1], false]]) {
      const n = ring.length - 1, mid = [0, 1, 2].map((q) => ring.slice(0, n).reduce((s, v) => s + v[q], 0) / n), idx = [];
      for (let i = 0; i < (close ? n : n - 1); i++) idx.push(...(first ? [n, (i + 1) % n, i] : [n, i, (i + 1) % n]));
      add(key, color, [...ring.slice(0, n), mid], idx);
    }
  }
  // a picture from the atlas laid over a grid of points: rows run bottom to top, points left to right as the reader sees them
  function decal(key, cell, rows) {
    const [u0, v0, u1, v1] = CELLS[cell], n = rows[0].length, p = part(mk(key)), from = p.p.length / 3; p.u = p.u || [];
    grid(key, '#ffffff', rows); rows.forEach((r, j) => r.forEach((_, i) => p.u.push(u0 + (u1 - u0) * i / (n - 1), v0 + (v1 - v0) * j / (rows.length - 1)))); return from;
  }
  function finish() {
    const g = {};
    for (const k in out) { const p = out[k]; if (!p.i.length) continue; if (warp) warp(p.p, p.n); const q = g[k] = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(p.n, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(p.c, 3)); if (p.u) q.setAttribute('uv', new THREE.Float32BufferAttribute(p.u, 2)); q.setIndex(p.i); }
    return g;
  }
  return { add, vert, tri, grid, patch, box, tube, loft, decal, finish, ids, part: (t) => { tag = t ? '@' + t : ''; } };
}

// points of a superellipse: n = 2 is an ellipse, larger is squarer. u and v are the half axes as vectors.
export function ring(c, u, v, n, count) {
  return Array.from({ length: count + 1 }, (_, i) => { const a = i / count * Math.PI * 2, co = Math.cos(a), si = Math.sin(a), x = Math.sign(co) * Math.abs(co) ** (2 / n), y = Math.sign(si) * Math.abs(si) ** (2 / n); return [c[0] + u[0] * x + v[0] * y, c[1] + u[1] * x + v[1] * y, c[2] + u[2] * x + v[2] * y]; });
}

// A lofted skin with smooth normals that break only at the listed rows and columns.
// look(j, k) says what the cell is: { key, color, inset, liner } or null for a hole.
function skin(G, P, hardJ, hardK, tag, look) {
  const J = P.length - 1, K = P[0].length - 1, run = (i, hard, n) => { let a = i; while (a > 0 && !hard.has(a)) a--; let b = i + 1; while (b < n && !hard.has(b)) b++; return [a, b]; };
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), norm = (j, k, ja, jb, ka, kb) => {
    for (let near = 0; near < 4; near++) {                                   // where a row has closed to nothing, take the slope from the next one in
      const jj = Math.max(ja, Math.min(jb, j + (j - ja < jb - j ? near : -near)));
      for (let wide = 1; wide < 4; wide++) {
        va.fromArray(P[jj][Math.min(k + wide, kb)]); vb.fromArray(P[jj][Math.max(k - wide, ka)]); va.sub(vb);
        const p = P[Math.min(jj + wide, jb)][k], q = P[Math.max(jj - wide, ja)][k]; vb.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); va.cross(vb);
        if (va.lengthSq() > 1e-8) { va.normalize(); return [va.x, va.y, va.z]; }
      }
    }
    return [0, 1, 0];
  };
  for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
    const L = look(j, k); if (!L) continue;
    const [ja, jb] = run(j, hardJ, J), [ka, kb] = run(k, hardK, K), inset = L.inset || 0;
    const corner = (jj, kk, depth, flip, key, color) => {
      const id = `${tag}|${L.part || ''}|${key}|${color}|${ja}|${ka}|${jj}|${kk}|${depth}|${flip}`; let i = G.ids.get(id);
      if (i === undefined) { const n = norm(jj, kk, ja, jb, ka, kb), p = P[jj][kk]; i = G.vert(key, color, [p[0] - n[0] * depth, p[1] - n[1] * depth, p[2] - n[2] * depth], flip ? [-n[0], -n[1], -n[2]] : n); G.ids.set(id, i); }
      return i;
    };
    const quad = (depth, flip, key, color) => {
      const a = corner(j, k, depth, flip, key, color), b = corner(j, k + 1, depth, flip, key, color), c = corner(j + 1, k, depth, flip, key, color), d = corner(j + 1, k + 1, depth, flip, key, color);
      if (flip) { G.tri(key, a, c, b); G.tri(key, b, c, d); } else { G.tri(key, a, b, c); G.tri(key, b, d, c); }
    };
    if (L.part) G.part(L.part); quad(inset, false, L.key, L.color);
    if (L.liner) quad(.024, true, 'trim', L.liner); if (L.part) G.part('');
  }
}

/* ------------------------------------------------------------ the shape of one car */
const smooth01 = (t) => Math.max(0, Math.min(1, t));
function profile(S) {
  const st = [...S.body].sort((a, b) => a[0] - b[0]), z0 = st[0][0], z1 = st[st.length - 1][0];
  const tan = (i, k) => { const a = st[Math.max(0, i - 1)], b = st[Math.min(st.length - 1, i + 1)], p = st[i]; const l = i ? (p[k] - a[k]) / (p[0] - a[0]) : 0, r = i < st.length - 1 ? (b[k] - p[k]) / (b[0] - p[0]) : 0; return l * r <= 0 ? 0 : Math.sign(l) * Math.min(Math.abs(l + r) / 2, 2 * Math.abs(l), 2 * Math.abs(r)); };   // smooth, never overshooting
  const base = (z, k) => { let i = 0; while (i < st.length - 2 && z > st[i + 1][0]) i++; const a = st[i], b = st[i + 1], h = b[0] - a[0], t = smooth01((z - a[0]) / h), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * tan(i, k) + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * tan(i + 1, k); };
  const [zc, yc, , , zr, yr0, , wb] = S.cabin, W = S.wheel, R = W.r + .055, rb = W.rb || W.r, RB = rb + .055, mid = (zc + zr) / 2, half = (zc - zr) / 2;
  const taper = (z) => { const d = Math.min(z1 - z, z - z0); const [df, db] = S.draw || [.12, .12]; return d < .55 ? 1 - (z > 0 ? df : db) * (1 - smooth01(d / .55)) ** 2.4 : 1; };     // nose and tail draw in, seen from above
  const belt = (z) => yc + (yr0 - yc) * smooth01((zc - z) / (zc - zr));
  const beltW = (z) => Math.min(wb * (1 - .035 * Math.min(1, ((z - mid) / half) ** 2)) * taper(z), base(z, 4) * taper(z) - .094 - (S.lean || 0));      // never wider than the deck it stands on
  const arch = (z) => { for (const zw of [W.f, W.b]) { const d = z - zw, q = zw < 0 ? RB : R, r = zw < 0 ? rb : W.r; if (Math.abs(d) <= q + 1e-6) return r + Math.sqrt(Math.max(0, q * q - d * d)); } return -1; };
  // half of the cross-section, from the middle of the floor out and up to the middle of the deck
  const section = (z) => {
    const yb = base(z, 1), a = arch(z), flare = (S.flare || 0) * (Math.exp(-(((z - W.f) / .5) ** 2)) + Math.exp(-(((z - W.b) / .5) ** 2))), hump = S.hump ? S.hump[0] * Math.exp(-(((z - W.f) / .46) ** 2)) + S.hump[1] * Math.exp(-(((z - W.b) / .5) ** 2)) : 0;
    let ys = base(z, 2) + hump; if (a > 0) ys = Math.max(ys, a + (S.valley ? .045 : .085));
    const w = (base(z, 4) + flare) * taper(z), sill = S.clad ? .2 : .09, ycr = yb + (ys - yb) * (S.crease || .7), cut = S.cut || 0, lean = S.lean || 0, deck = base(z, 3);
    let xd, yd, yt, x2, y2;
    if (z <= zc && z >= zr) { xd = beltW(z); yd = belt(z); yt = yd; x2 = xd * .55; y2 = yd; }
    else {
      const front = z > zc, edge = front ? zc : zr, end = front ? z1 : z0, t = smooth01((z - edge) / (end - edge)), away = smooth01(Math.abs(z - edge) / .3);
      xd = beltW(edge) * (1 - t) + base(end, 4) * taper(end) * .76 * t;
      yd = belt(edge) * (1 - away) + (deck - .03) * away; if (!S.valley) yd = Math.max(yd, ys + .004); else if (a > 0) yd = Math.max(yd, Math.min(ys, a + .012));
      yt = S.valley ? Math.min(yd, belt(edge) * (1 - away) + (deck - .03) * away) + .045 * away : yd + .045 * away; x2 = xd * .55; y2 = yd + (yt - yd) * .8;
    }
    xd = Math.min(xd, w - .09 - lean);
    const p = [[0, yb], [w - .14, yb], [w - .035, yb + .03], [w - .012, yb + sill], [w - .001, yb + sill + .06], [w + .012 - cut, (yb + sill + .06 + ycr) / 2], [w + .008, ycr], [w - .022 - lean * .5, (ycr + ys - .048) / 2], [w - .036 - lean, ys - .048], [w - .062 - lean, ys - .014], [w - .11 - lean, ys], [xd, yd], [x2, y2], [0, yt]];
    if (S.bed && z > S.bed[0] && z < S.bed[1]) { p[11] = [w - .14, ys + .006]; p[12] = [w - .16, S.bedY || .74]; p[13] = [0, S.bedY || .74]; }
    const side = (y) => { for (let i = 2; i < 10; i++) if (y <= p[i + 1][1]) { const t = smooth01((y - p[i][1]) / (p[i + 1][1] - p[i][1] || 1)); return p[i][0] + (p[i + 1][0] - p[i][0]) * t; } return p[10][0]; };
    const arched = p.map(([x, y], k) => { if (k > 8 || a < 0 || y >= a + .007 * k) return [x, y]; const up = a + .007 * k; return [k < 2 ? x : side(up), up]; });   // the arch is cut as a clean circle
    const d = Math.min(z1 - z, z - z0), k = d < .11 ? 1 - .09 * (1 - Math.sqrt(Math.max(0, 1 - (1 - d / .11) ** 2))) : 1, cy = (yb + yd) / 2, roll = (y) => cy + (y - cy) * k;
    return { p: arched.map(([x, y]) => [x * k, roll(y)]), side: (y) => side(cy + (y - cy) / k) * k, yb: roll(yb), ys: roll(ys), yd: roll(yd), yt: roll(yt), w: w * k };
  };
  return { section, belt, beltW, arch, base, taper, z0, z1, R, RB };
}

// nose and tail are built flat and then bent: corners swept back seen from above, the face leaned seen from the side. Only what lies outside the wheels moves
function bend(S, F) {
  const [bf, bb] = S.bow || [0, 0], [rf, rr] = S.rake || [0, 0], W = S.wheel; if (!(bf || bb || rf || rr)) return null;
  const ends = [[1, W.f + F.R + .03, F.z1, bf, rf], [-1, -(W.b - F.RB - .03), -F.z0, bb, rr]].map(([d, a, b, bow, rake]) => { const s = F.section(d * b); return { d, a, b, bow, rake, w: s.w, y: (s.yb + s.ys) / 2, span: Math.max(.12, b - a) }; });
  return (p, n) => { for (let i = 0; i < p.length; i += 3) for (const e of ends) {
    const u = p[i + 2] * e.d - e.a; if (u <= 0) continue; const t = Math.min(1, u / e.span), k = t * t, dk = t < 1 ? 2 * t / e.span : 0, x = Math.max(-1.15, Math.min(1.15, p[i] / e.w)), y = p[i + 1] - e.y, f = e.bow * (x * x - .3) + e.rake * y;
    p[i + 2] -= e.d * f * k; const gz = 1 - f * dk, gx = -e.d * e.bow * 2 * x / e.w * k, gy = -e.d * e.rake * k;
    let nz = n[i + 2] / Math.max(.3, gz), nx = n[i] - gx * nz, ny = n[i + 1] - gy * nz; const l = Math.hypot(nx, ny, nz) || 1; n[i] = nx / l; n[i + 1] = ny / l; n[i + 2] = nz / l; } };
}

/* ------------------------------------------------------------ wheels */
function wheelInto(G, W, cx, cy, cz, side, seg, lite, plain) {
  const r = W.r, hw = W.w / 2, ri = r * .66, hoop = (x, rad) => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * Math.PI * 2; return [cx + x * side, cy + Math.cos(a) * rad, cz + Math.sin(a) * rad * side]; });
  const lathe = (key, color, pts) => G.grid(key, color, pts.map(([x, rad]) => hoop(x, rad)));
  if (lite) { lathe('trim', C.tyre, [[-hw, r], [hw, r], [hw, ri]]); lathe('rim', W.spokes ? C.rim : '#7d838a', [[hw, ri], [hw - .03, .02]]); return; }
  if (plain) {
    lathe('trim', C.tyre, [[-hw, r - .03], [-hw * .8, r], [hw * .8, r], [hw, r - .04], [hw, ri]]); lathe(W.spokes ? 'trim' : 'rim', W.spokes ? C.liner : '#868c93', [[hw - .02, ri], [hw - .06, ri * .6], [W.spokes ? hw - .06 : hw + .006, .01]]);
    for (let k = 0; k < W.spokes; k++) { const a = k / W.spokes * Math.PI * 2, w = W.spokes > 8 ? .075 : .21, P = (rad, off, dx) => [cx + (hw - .02 + dx) * side, cy + Math.cos(a + off) * rad, cz + Math.sin(a + off) * rad * side]; G.patch('rim', C.rim, P(ri * .1, -w * 2, .012), P(ri, -w, -.004), P(ri, w, -.004), P(ri * .1, w * 2, .012)); }
    return;
  }
  lathe('trim', C.tyre, [[-hw, .03], [-hw, r - .05], [-hw + .03, r - .012], [-hw * .5, r], [hw * .5, r], [hw - .03, r - .012], [hw, r - .05], [hw - .008, ri + .012]]);
  lathe('rim', C.rim, [[hw - .008, ri + .012], [hw + .006, ri - .006], [hw - .022, ri - .028]]); if (W.white) lathe('trim', '#efece2', [[hw + .003, r - .055], [hw + .003, ri + .02]]);
  if (!W.spokes) { lathe('rim', '#868c93', [[hw - .022, ri - .028], [hw - .055, ri * .66], [hw - .016, ri * .52], [hw + .006, ri * .24], [hw + .012, .004]]); return; }
  lathe('trim', C.liner, [[hw - .022, ri - .028], [hw - .085, ri - .05], [hw - .085, .004]]);
  const n = W.spokes, x = hw - .02;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2, P = (rad, off, dx = 0) => [cx + (x + dx) * side, cy + Math.cos(a + off) * rad, cz + Math.sin(a + off) * rad * side];
    const wide = n > 8 ? .07 : .2;
    G.patch('rim', C.rim, P(ri * .18, -wide * 1.8, .012), P(ri - .03, -wide, -.012), P(ri - .03, wide, -.012), P(ri * .18, wide * 1.8, .012));
  }
  lathe('rim', C.rim, [[hw - .02, ri * .28], [hw + .008, ri * .2], [hw + .012, .004]]);
}

/* ------------------------------------------------------------ one car */
const LOOKS = {
  wedge: { head: [.25, .024, 6, .5, .2], tail: [.44, .034, 9, 0, 0], grille: [0, .05, 3, 0] }, hyper: { head: [.20, .036, 3, .8, .35], tail: [.46, .018, 9, 0, 0], grille: [0, .05, 3, 0] },
  lumen: { head: [.17, .022, 6, .3, .12], tail: [.36, .018, 9, 0, 0], grille: [0, .05, 3, 0] }, undertow: { head: [.13, .06, 5, .6, .4], tail: [.12, .05, 7, .3, .2], grille: [0, .05, 3, 0] }, petrel: { head: [.095, .095, 2.1, 0, .06], tail: [.075, .075, 2, 0, 0], grille: [.24, .05, 2.6, 0] },
  roadster: { head: [.105, .085, 2.3, 0, .12], tail: [.10, .055, 2.4, 0, 0], grille: [.30, .085, 2.4, 6] },
  gt: { head: [.15, .055, 2.4, .5, .3], tail: [.30, .024, 5, .3, .1], grille: [.36, .095, 2.6, 5] }, rally: { head: [.135, .062, 4, .3, .12], tail: [.07, .13, 4, 0, 0], grille: [.36, .06, 5, 1] },
  desert: { head: [.11, .085, 4, 0, 0], tail: [.055, .17, 6, 0, 0], grille: [.38, .13, 6, 1] }, classic: { head: [.074, .074, 2, 0, 0], tail: [.12, .04, 3, 0, 0], grille: [.5, .08, 3, 5] },
  truck: { head: [.12, .12, 5, 0, 0], tail: [.1, .05, 6, 0, 0], grille: [.46, .24, 6, 6] }, bus: { head: [.13, .085, 3.5, .2, .1], tail: [.06, .22, 5, 0, 0], grille: [.4, .05, 5, 2] }, medic: { head: [.12, .1, 4, .2, .1], tail: [.055, .22, 5, 0, 0], grille: [.36, .08, 5, 3] },   // front lamp, rear lamp [half width, half height, squareness, taper, sweep]; grille [half width, half height, squareness, slats]
  sedan: { head: [.20, .040, 3.5, .55, .22], tail: [.27, .034, 5, .25, .1], grille: [.30, .065, 4, 3] },
  van: { head: [.15, .065, 4, .4, .2], tail: [.052, .24, 4, 0, 0], grille: [.34, .065, 5, 2] },
  suv: { head: [.20, .036, 6, .3, .1], tail: [.34, .03, 8, 0, 0], grille: [.42, .115, 7, 4] },
  muscle: { head: [.066, .066, 2, 0, 0], tail: [.21, .072, 8, 0, 0], grille: [0, .09, 9, 1] },
  taxi: { head: [.1, .1, 2, 0, 0], tail: [.068, .15, 2.2, 0, 0], grille: [.2, .11, 2.4, 0] },
  police: { head: [.19, .044, 5, .35, .12], tail: [.24, .05, 6, 0, 0], grille: [.36, .08, 6, 3] },
  pickup: { head: [.11, .115, 5, 0, 0], tail: [.062, .2, 6, 0, 0], grille: [.42, .15, 6, 3] },
};
// player: the car you drive. near: every detail, no cabin. mid: the same shape and parts with fewer steps in the curves. far: a few dozen pixels
// bumpers: material, colour, how far proud, lower and upper edge above the floor
const BUMP = { lumen: ['trim', '#17191c', .02, -.01, .09], undertow: ['trim', '#17191c', .04, -.01, .12], petrel: ['paint', C.white, .02, .03, .18], wedge: ['trim', '#17191c', .03, -.01, .11], hyper: ['trim', '#17191c', .03, -.01, .1], gt: ['paint', C.white, .025, .03, .2], roadster: ['rim', C.chrome, .05, .06, .17], rally: ['paint', C.white, .035, .03, .24], desert: ['trim', C.dark, .05, .0, .2], classic: ['rim', C.chrome, .06, .09, .23], truck: ['rim', C.chrome, .06, -.04, .22], bus: ['trim', C.dark, .05, .0, .3], medic: ['trim', C.dark, .05, -.02, .28], sedan: ['paint', C.white, .034, .055, .225], van: ['trim', C.dark, .045, -.02, .25], suv: ['trim', C.dark, .055, .02, .27], muscle: ['rim', C.chrome, .05, .13, .235], taxi: ['rim', C.chrome, .055, .1, .21], police: ['paint', C.white, .034, .055, .25], pickup: ['rim', C.chrome, .07, .03, .25] };
const whole = (steps) => { for (;;) { const r = steps.next(); if (r.done) return r.value; } };
const shape = (...a) => whole(shapeSteps(...a));
// yields between its parts, so that the closest version can be built a few milliseconds at a time while you play
function* shapeSteps(id, level, who = false) {
  const S = SHAPE[id], F = profile(S), G = bag(id === 'police', level === 'player', bend(S, F)), as = S.as || id, KIT = S.kit || {}, far = level === 'far' || level === 'caster', mid = level === 'mid', player = level === 'player', fine = player && !PHONE, W = S.wheel;
  const [zc, yc, zrf, zrr, zr, yr0, yr, wb, wr] = S.cabin, police = id === 'police', { z0, z1, R, RB } = F;
  const gz0 = S.side[0], gz1 = zc - .1, dark = S.solid ? [] : S.side.slice(1);

  /* stations along the car: the arches at even angles, every place the material changes, and an even fill */
  const fixed = [], cabinZ = [zc, zr, zrf, zrr, gz0, gz1];
  const rlo = as === 'suv' ? .2 : as === 'taxi' ? .12 : .05;
  if (S.open) cabinZ.push(zrf - .045);
  cabinZ.push(zc - (zc - zrf) * .05, zc - (zc - zrf) * .93, zr + (zrr - zr) * rlo, zr + (zrr - zr) * .9);
  for (const p of dark) cabinZ.push(p - .045, p + .045);
  for (const zw of [W.f, W.b]) { const n = far ? 3 : fine ? 20 : player ? 12 : mid ? 5 : 8; const Q = zw < 0 ? RB : R; for (let i = 0; i <= n; i++) fixed.push(zw + Q * Math.cos(i / n * Math.PI)); fixed.push(zw + Q + .003, zw - Q - .003); }
  if (S.bed) fixed.push(S.bed[0] - .002, S.bed[0] + .002, S.bed[1] - .002, S.bed[1] + .002);
  if (police) fixed.push(...S.doors);
  const lidF = z1 - zc > .45 ? [zc + .02, z1 - .15] : [0, 0], lidB = !S.solid && !S.bed && !S.hatch && as !== 'suv' && as !== 'bus' && zr - z0 > .3 ? [z0 + .1, zr - .05] : null; if (player) fixed.push(...(lidF[1] ? lidF : []), ...(lidB || []));      // bonnet and boot lid: from where to where
  const tidy = (L, lo, hi) => L.filter((z) => z >= lo - 1e-6 && z <= hi + 1e-6).sort((a, b) => a - b).filter((z, i, A) => !i || z - A[i - 1] > .0015);
  const fill = (lo, hi, step, avoid) => { const L = []; for (let z = lo + step; z < hi - step * .4; z += step) if (!avoid.some((q) => Math.abs(q - z) < step * .35)) L.push(z); return L; };
  const tough = level === 'near' && (id === 'suv' || id === 'desert' || id === 'pickup'), step = far ? 2.4 : fine ? .18 : player ? .46 : mid ? .9 : tough ? .24 : .4;      // big flat sides stand right beside you at the kerb: more rows, or they look folded
  const cabKeys = tidy(far ? cabinZ.slice(0, S.open ? 7 : 6) : [...cabinZ], zr, zc), cab = tidy([...cabKeys, ...fill(zr, zc, far ? 1.4 : fine ? .12 : player ? .38 : mid ? .8 : .45, cabKeys)], zr, zc);
  const keys = [...fixed, ...cab, z0, z1, z1 - .22, z0 + .22, ...(fine ? [.008, .028, .06, .11, .16, .33].flatMap((e) => [z1 - e, z0 + e]) : far ? [] : (mid ? [.04] : [.015, .07]).flatMap((e) => [z1 - e, z0 + e]))];
  const at = tidy([...keys, ...fill(z0, z1, step, keys)], z0, z1);

  /* body skin */
  const cols = far ? [0, 3, 6, 10, 11, 13] : fine ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] : player ? [0, 1, 3, 5, 6, 8, 10, 11, 12, 13] : mid ? [0, 3, 6, 8, 10, 11, 13] : tough ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] : [0, 1, 3, 5, 6, 8, 10, 11, 13];
  const secs = at.map((z) => F.section(z)), m = cols.length - 1;
  const loop = (s, z) => { const L = cols.map((c) => [s.p[c][0], s.p[c][1], z]); for (let i = cols.length - 2; i >= 0; i--) L.push([-s.p[cols[i]][0], s.p[cols[i]][1], z]); return L; };
  const P = secs.map((s, j) => loop(s, at[j]));
  const hardK = new Set(); cols.forEach((c, i) => { if (c === 3 || c === 6 && (S.crisp || !player) || c === 11 || (S.crisp && c === 10)) hardK.add(i), hardK.add(2 * m - i); });
  const hardJ = new Set(); if (S.bed) at.forEach((z, j) => { if (S.bed.some((b) => Math.abs(z - b) < .003)) hardJ.add(j); });
  skin(G, P, hardJ, hardK, 'body', (j, k) => {
    const h = k < m ? k : 2 * m - 1 - k, col = cols[h], z = (at[j] + at[j + 1]) / 2;
    if (col < 3) return { key: 'trim', color: C.dark };
    if (col >= 11 && z > zr && z < zc) return null;                                   // the cabin is open under the glass
    if (S.bed && col >= 11 && z > S.bed[0] && z < S.bed[1]) return { key: 'trim', color: C.liner };
    if (player && col >= 11 && z > lidF[0] && z < lidF[1]) return { key: 'paint', color: C.white, part: 'bonnet' };
    if (player && lidB && col >= 11 && z > lidB[0] && z < lidB[1]) return { key: 'paint', color: C.white, part: 'boot' };
    if (police && col < 10 && z < S.doors[0] && z > S.doors[S.doors.length - 1]) return { key: 'livery', color: C.white };
    return { key: 'paint', color: C.white };
  });

  yield;
  /* glasshouse: one skin of roof, pillars, frames and glass, rounded over the edges */
  const rho0 = S.tall ? .095 : .085;
  const house = (z) => {
    const yb = F.belt(z), xb = F.beltW(z);
    const top = z > zrf ? yr + (yc - yr) * smooth01((z - zrf) / (zc - zrf)) : z < zrr ? yr + (yr0 - yr) * smooth01((zrr - z) / (zrr - zr)) : yr;
    const h = Math.max(0, top - yb), thin = z > zrf ? 1 - .45 * smooth01((z - zrf) / .2) : 1, rho = Math.min(rho0 * thin, h * .45);
    const xAt = (y) => { const t = smooth01((y - yb) / (yr - yb)); return xb + (wr - wb) * t + .016 * Math.sin(Math.PI * t); };
    const y1 = yb + Math.min(.028, h * .2), y4 = yb + h - rho, y3 = Math.max(y1, y4 - Math.min(.026 + (S.header || 0), h * .3)), x4 = xAt(y4), cr = .05 * smooth01(h / .25), bow = z > zrf || z < zrr ? Math.sin(Math.PI * smooth01(z > zrf ? (z - zrf) / (zc - zrf) : (zrr - z) / (zrr - zr))) * (.014 + (S.arc || 0) * .6) : S.arc ? Math.sin(Math.PI * (z - zrr) / (zrf - zrr)) * S.arc * .5 : 0;
    const arc = (a) => [x4 - rho + rho * Math.cos(a), y4 + rho * Math.sin(a)], xt = x4 - rho;
    return { h, pts: [[xb, yb], [xAt(y1), y1], [xAt((y1 + y3) / 2), (y1 + y3) / 2], [xAt(y3), y3], [x4, y4], arc(Math.PI / 6), arc(Math.PI / 3), arc(Math.PI / 2), [xt * .55, top + cr * .75 + bow], [0, top + cr + bow]] };
  };
  const hc = far ? [0, 4, 7, 9] : fine ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : player ? [0, 1, 3, 4, 6, 7, 8, 9] : mid ? [0, 1, 3, 4, 7, 9] : [0, 1, 3, 4, 6, 7, 9], hm = hc.length - 1;
  const hs = cab.map(house);
  const H = hs.map((s, j) => { const L = hc.map((c) => [s.pts[c][0], s.pts[c][1], cab[j]]); for (let i = hm - 1; i >= 0; i--) L.push([-s.pts[hc[i]][0], s.pts[hc[i]][1], cab[j]]); return L; });
  const roofColor = police || KIT.roof ? { key: 'livery', color: KIT.roof || C.white } : { key: 'paint', color: C.white };
  const cells = cab.slice(0, -1).map(() => []);
  for (let j = 0; j < cab.length - 1; j++) for (let k = 0; k < 2 * hm; k++) {
    const half = k < hm ? k : 2 * hm - 1 - k, col = hc[half], z = (cab[j] + cab[j + 1]) / 2, tall = Math.max(hs[j].h, hs[j + 1].h);
    let L = { key: 'paint', color: C.white };
    if (S.open && z < zrf - (col >= 4 ? .044 : 0)) { cells[j][k] = null; continue; }      // the roof is not there
    if (col >= 7) {
      if (z > zrf) { const f = (zc - z) / (zc - zrf); if (f > .05 && f < .93) L = { key: 'glass', color: C.glass }; else if (f >= .93) L = roofColor; }
      else if (z < zrr) { const f = (z - zr) / (zrr - zr); if (f > rlo && f < .9 && !S.solid) L = { key: 'glass', color: C.glass }; else if (f >= .9) L = roofColor; }
      else L = roofColor;
    } else if (col >= (far ? 0 : 1) && col < (far ? 4 : 3) && z > gz0 && z < gz1 && tall > .07) {
      L = dark.some((p) => Math.abs(z - p) < .045) ? S.header ? { key: 'paint', color: C.white } : { key: 'trim', color: C.seal } : { key: 'glass', color: C.glass };
    } else if (police && col >= 4 && z < zrf && z > zr + (zrr - zr) * .9) L = roofColor;
    cells[j][k] = L;
  }
  const isGlass = (j, k) => cells[j]?.[k]?.key === 'glass';
  skin(G, H, new Set(), new Set(), 'house', (j, k) => {
    const L = cells[j][k];
    if (!L || !player && !S.open) return L;
    return L.key === 'glass' ? { ...L, inset: .011 } : { ...L, liner: C.cabin };
  });
  if (player) {                                             // rubber seals close the step down to the inset glass
    const inward = (p) => { const l = Math.hypot(p[0], p[1] - (yc - .1)) || 1; return [p[0] - p[0] / l * .012, p[1] - (p[1] - yc + .1) / l * .012, p[2]]; };
    const seal = (a, b) => { const c = inward(a), d = inward(b); G.patch('trim', C.seal, a, b, d, c); G.patch('trim', C.seal, c, d, b, a); };
    for (let j = 0; j < cab.length - 1; j++) for (let k = 0; k < 2 * hm; k++) {
      if (!isGlass(j, k) || Math.max(hs[j].h, hs[j + 1].h) < .06) continue;
      if (!isGlass(j - 1, k)) seal(H[j][k], H[j][k + 1]);
      if (!isGlass(j + 1, k)) seal(H[j + 1][k + 1], H[j + 1][k]);
      if (!isGlass(j, k - 1)) seal(H[j + 1][k], H[j][k]);
      if (!isGlass(j, k + 1)) seal(H[j][k + 1], H[j + 1][k + 1]);
    }
  }

  if (S.open) openCabin(G, S, F, id, { far, mid, player, who });

  yield;
  /* nose and tail: a gently domed face the lamps are laid onto */
  const A = F.section(z1), B = F.section(z0), ends = { 1: A, [-1]: B };
  const faceZ = (d, x, y) => { const s = ends[d], cy = (s.yb + s.yd) / 2, hh = (s.yd - s.yb) / 2 + .02, t = Math.min(1, Math.max(Math.abs(x) / s.w, Math.abs(y - cy) / hh)); return (d > 0 ? z1 : z0) + d * .016 * (1 - t * t); };
  for (const d of [1, -1]) {
    const s = ends[d], L = loop(s, d > 0 ? z1 : z0), cy = (s.yb + s.yd) / 2;
    // laid in level strips from one side to the other, so the dark lower edge ends in a straight line
    const across = far ? [-1, 0, 1] : [-1, -.9, -.6, -.2, .2, .6, .9, 1], strip = (i) => across.map((t) => { const x = L[i][0] * t * d, y = L[i][1]; return [x, y, faceZ(d, x, y)]; });
    const rows = cols.map((c, i) => strip(i)), k3 = cols.indexOf(3);
    G.grid('trim', C.dark, rows.slice(0, k3 + 1)); G.grid('paint', C.white, rows.slice(k3));
  }
  // flat shapes on a face, `lift` metres proud of it. d = +1 nose, -1 tail
  const on = (d, p, lift) => [p[0], p[1], faceZ(d, p[0], p[1]) + d * lift];
  const outline = (cx, cy, hw, hh, n, count, side = 1, tap = 0, sweep = 0) => ring([0, 0, 0], [1, 0, 0], [0, 1, 0], n, count).map(([ux, uy]) => [cx + ux * hw, cy + uy * hh * (1 + tap * (ux * side - 1) / 2) + ux * side * sweep * hw * .5]);
  const band = (d, key, color, a, la, b, lb) => G.grid(key, color, d > 0 ? [a.map((p) => on(d, p, la)), b.map((p) => on(d, p, lb))] : [b.map((p) => on(d, p, lb)), a.map((p) => on(d, p, la))]);
  const face = (d, key, color, o, lift) => {
    const n = o.length - 1, cx = o.slice(0, n).reduce((s, p) => s + p[0], 0) / n, cy = o.slice(0, n).reduce((s, p) => s + p[1], 0) / n;
    const half = o.map((p) => [(p[0] + cx) / 2, (p[1] + cy) / 2]), mid = o.map(() => [cx, cy]);
    band(d, key, color, o, lift, far ? mid : half, lift); if (!far) band(d, key, color, half, lift, mid, lift);
  };
  const grow = (o, kx, ky = kx) => { const n = o.length - 1, cx = o.slice(0, n).reduce((s, p) => s + p[0], 0) / n, cy = o.slice(0, n).reduce((s, p) => s + p[1], 0) / n; return o.map((p) => [cx + (p[0] - cx) * kx, cy + (p[1] - cy) * ky]); };
  const N = far ? 6 : player ? (fine ? 20 : 8) : mid ? 8 : 12;
  // close up: a bright bowl that falls away behind the lens, a bulb or projector in each, a running light under them, ribs in the tail lens
  function fineLamp(d, s, cx, cy, hw, hh, sweep, inner, key, color, elements) {
    face(d, d > 0 ? 'trim' : key, d > 0 ? '#1d2024' : color, inner, d > 0 ? .004 : .012);
    const put = (ex, ey, ew, eh, en, k = 1) => outline(s * (cx + ex * hw), cy + ey * hh + (d > 0 ? sweep * ex * hw * .5 : 0), ew * hw * k, eh * hh * k, en, N);
    if (d > 0) {
      for (const e of elements) {
        const steps = [[1, .021], [.86, .017], [.62, .009], [.36, .005]];
        band(d, 'rim', C.chrome, put(...e, 1.1), .012, put(...e, 1), .024);
        for (let i = 0; i < 3; i++) band(d, 'rim', i ? '#dfe5ea' : '#b9c0c6', put(...e, steps[i][0]), steps[i][1], put(...e, steps[i + 1][0]), steps[i + 1][1]);
        const r = [.42, .34, .2, .02].map((k) => Math.max(k, .02)); for (let i = 0; i < 3; i++) band(d, key, color, put(e[0], e[1], e[2], e[3], 2, r[i]), .006 + i * .005, put(e[0], e[1], e[2], e[3], 2, r[i + 1]), .011 + i * .005);
      }
      if (hw > hh * 1.5) { const w = hw * .84, yy = (x) => cy - hh * .8 + sweep * (x / hw) * hw * .5; const xs = [-w, 0, w].map((x) => s * cx + x), y = (x) => yy((x - s * cx) * s); band(d, key, color, xs.map((x) => [x, y(x) - .005]), .012, xs.map((x) => [x, y(x) + .005]), .012); }
      band(d, 'glass', C.glass, inner, .02, grow(inner, .8, .7), .029); face(d, 'glass', C.glass, grow(inner, .8, .7), .029);
    } else {
      const wide = hw > hh, n = wide ? 9 : 11, a = (wide ? hw : hh) * .9, b = (wide ? hh : hw) * .78;
      for (let i = 0; i < n; i++) { const t = ((i + .5) / n * 2 - 1) * a, q = a / n * .72, P = (u, v) => (wide ? [s * cx + u, cy + v] : [s * cx + v, cy + u]);
        const L = [[-q, .013], [0, .021], [q, .013]].map(([o, l]) => [P(t + o, -b), P(t + o, b), l]); for (let k = 0; k < 2; k++) { const A1 = [L[k][0], L[k][1]], B1 = [L[k + 1][0], L[k + 1][1]]; if (wide) band(d, key, color, d < 0 ? [A1[0], B1[0]] : A1, L[k][2], [A1[1], B1[1]], L[k + 1][2]); else band(d, key, color, A1, L[k][2], B1, L[k + 1][2]); } }
      for (const [ex, ey, ew, eh, en] of elements) { const o = outline(s * (cx + ex * hw), cy + ey * hh, ew * hw, eh * hh, en, N); face(d, 'rim', C.chrome, o, .023); face(d, 'trim', '#d9d6cc', grow(o, .8), .025); }
      band(d, 'rim', C.chrome, grow(inner, 1 + .006 / hw, 1 + .006 / hh), .02, inner, .024);
    }
  }
  // a lamp set into the body: painted surround, dark return, bright bowl, the lit element and its lens
  function lamp(d, s, cx, cy, hw, hh, n, tap, sweep, elements) {
    const o = outline(s * cx, cy, hw, hh, n, N, s, tap, sweep), key = (d > 0 ? 'head' : 'tail') + (s > 0 ? '_l' : '_r'), color = d > 0 ? C.head : C.tail;
    if (far) { face(d, key, color, o, .016); return; }
    const big = grow(o, 1 + .022 / hw, 1 + .022 / hh), inner = grow(o, 1 - .014 / hw, 1 - .014 / hh);
    band(d, 'paint', C.white, big, .002, o, .022);
    band(d, 'trim', C.seal, o, .022, inner, .006);
    if (player) { fineLamp(d, s, cx, cy, hw, hh, sweep, inner, key, color, elements); return; }
    if (d > 0) { face(d, 'rim', C.chrome, inner, .006); for (const [ex, ey, ew, eh, en] of elements) face(d, key, color, outline(s * (cx + ex * hw), cy + ey * hh + sweep * ex * hw * .5, ew * hw, eh * hh, en, N), .012);
    }
    else { face(d, key, color, inner, .014); for (const [ex, ey, ew, eh, en] of elements) face(d, 'rim', C.chrome, outline(s * (cx + ex * hw), cy + ey * hh, ew * hw, eh * hh, en, N), .018); }
  }
  const K = LOOKS[id], [hw, hh, hn, htap, hsw] = K.head, [tw, th, tn, ttap, tsw] = K.tail, [gw0, gh, gn, slats] = K.grille;
  const fy = (S.lampY || A.ys - .075) - (as === 'pickup' ? .04 : 0), by = B.ys - (S.tailDrop || .09) - (th > .1 ? th - .1 : 0), lx = A.w - hw - .085, bx = B.w - tw - .07;
  const gw = as === 'muscle' ? A.w - .09 : gw0, gy = as === 'pickup' ? fy - .03 : as === 'taxi' || as === 'suv' ? fy - .02 : fy;
  for (const s of [-1, 1]) {
    if (as === 'muscle' || as === 'classic') { lamp(1, s, A.w - .15, fy, hw, hh, 2, 0, 0, [[0, 0, .55, .55, 2]]); lamp(1, s, A.w - .31, fy, hw, hh, 2, 0, 0, [[0, 0, .55, .55, 2]]); }
    else lamp(1, s, lx, fy, hw, hh, hn, htap, hsw, as === 'pickup' || as === 'truck' ? [[0, .45, .72, .38, 4], [0, -.45, .72, .38, 4]] : as === 'taxi' || as === 'van' ? [[0, 0, .6, .6, 2]] : [[.38, 0, .36, .66, 2.4], [-.46, -.1, .34, .5, 2.4]]);
    lamp(-1, s, bx, by, tw, th, tn, ttap, tsw, as === 'muscle' ? [[-.34 * s, 0, .07, .8, 4], [.34 * s, 0, .07, .8, 4]] : id === 'police' || as === 'sedan' ? [[-.55 * s, -.05, .26, .5, 4]] : th > .1 ? [[0, -.3, .55, .2, 4]] : []);
    if (!far && as !== 'super') face(1, 'trim', C.amber, outline(s * (A.w - .1), fy - (hh > .08 ? hh + .05 : hh + .055), .05, .018, 3, 8), .012);
  }
  // grille, lower intake, plates, bumper shuts
  {
    const g = outline(0, gy, gw, gh, gn, far ? 8 : fine && player ? 28 : 16);
    if (gw0 > .02 || as === 'muscle') face(1, 'trim', C.seal, g, as !== 'muscle' || far ? .008 : .007);
    if (!far) {
      if (as === 'taxi' || as === 'pickup' || as === 'classic' || as === 'truck') band(1, 'rim', C.chrome, grow(g, 1 + .024 / gw, 1 + .024 / gh), .004, g, .02); else if (as !== 'muscle' && gw0 > .02) band(1, 'paint', C.white, grow(g, 1 + .016 / gw, 1 + .016 / gh), .002, g, .016);
      const half = (y) => gw * Math.max(0, 1 - Math.abs((y - gy) / gh) ** gn) ** (1 / gn) - .02;
      for (let i = 0; i < slats; i++) { const y = gy - gh + 2 * gh * (i + 1) / (slats + 1), w = as === 'muscle' ? gw - .5 : half(y); band(1, 'rim', C.rim, [[-w, y - .008], [0, y - .008], [w, y - .008]], .016, [[-w, y + .008], [0, y + .008], [w, y + .008]], .016); }
      if (as === 'taxi') for (let i = -3; i <= 3; i++) { const x = i * .052, q = gh * Math.max(0, 1 - Math.abs(x / gw) ** gn) ** (1 / gn) - .014; band(1, 'rim', C.chrome, [[x + .007, gy - q], [x + .007, gy], [x + .007, gy + q]], .016, [[x - .007, gy - q], [x - .007, gy], [x - .007, gy + q]], .016); }
      const low = A.yb + (S.clad ? .13 : .085);
     face(1, 'trim', C.dark, outline(0, low, A.w * .86, S.clad ? .11 : as === 'super' ? .06 : .055, 5, 24), .01);
     face(-1, 'trim', C.dark, outline(0, B.yb + (S.clad ? .12 : .075), B.w * .9, S.clad ? .1 : .05, 6, 24), .01);
     if (!player) { face(1, 'trim', C.white, outline(0, low + .01, .2, .048, 9, 16), .024); face(-1, 'trim', C.white, outline(0, S.bed || th > .1 ? by - .05 : by - .01, .2, .055, 9, 16), .012); }
    }
  }
  if (!far) {
    // shut lines that draw the bumpers, running from each face back to the wheel
    for (const d of [1, -1]) {
      const s = ends[d], y = s.yb + (S.clad ? .27 : .175);
      const xs = Array.from({ length: 13 }, (_, i) => (i / 6 - 1) * (s.w - .03));
      if (d < 0) band(d, 'trim', C.seal, xs.map((x) => [x, y - .006]), .004, xs.map((x) => [x, y + .006]), .004);
    }
    for (const s of KIT.pipes || as === 'van' || as === 'bus' ? [] : [-1, 1]) G.tube('rim', '#6a6f75', [[s * (B.w - .3), B.yb + .03, z0 + .14], [s * (B.w - .3), B.yb + .03, z0 - .07]], .042, 9);
  }

  yield;
  const deckY = (z, x) => { const q = F.section(z).p, a = Math.abs(x); return a > q[12][0] ? q[11][1] + (q[12][1] - q[11][1]) * smooth01((q[11][0] - a) / (q[11][0] - q[12][0])) : q[12][1] + (q[13][1] - q[12][1]) * smooth01((q[12][0] - a) / q[12][0]); };
  /* wheel arches: a lip round each opening, and a dark well behind */
  for (const zw of [W.f, W.b]) for (const s of [-1, 1]) {
    const n = far ? 0 : fine ? 20 : player ? 12 : mid ? 5 : 8; if (!n) continue;
    const Q = zw < 0 ? RB : R, wr0 = Q - .055, deep = [], edge = [], out = [], wide = S.clad ? .085 : .034, proud = S.clad ? .03 : .016;
    const put = (z, y, oz, oy) => { const q = F.section(z), x = q.side(y); deep.push([s * (x - .06), y, z]); edge.push([s * (x + proud), y, z]); out.push([s * (F.section(oz).side(oy) + .003), oy, oz]); };
    const foot = F.base(zw + Q, 1) + .03;
    put(zw + Q, foot, zw + Q + wide, foot);
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI, z = zw + Q * Math.cos(a), y = wr0 + Q * Math.sin(a); put(z, y, zw + (Q + wide) * Math.cos(a), wr0 + (Q + wide) * Math.sin(a)); }
    put(zw - Q, F.base(zw - Q, 1) + .03, zw - Q - wide, F.base(zw - Q, 1) + .03);
    G.grid(S.clad ? 'trim' : 'paint', S.clad ? C.dark : C.white, s > 0 ? [out, edge] : [edge, out]);
    G.grid('trim', C.seal, s > 0 ? [edge, deep] : [deep, edge]);
    const wx = s * (W.x - W.w / 2 - .04), rows = Array.from({ length: n + 1 }, (_, i) => { const a = (n - i) / n * Math.PI, z = zw + Q * Math.cos(a); const lo = Math.max(.2, F.base(zw, 1) - .02); return [[wx, lo, z], [wx, Math.max(lo + .01, Math.min(wr0 + Q * Math.sin(a) + .02, deckY(z, wx) - .015)), z]]; });
    G.grid('trim', C.seal, s > 0 ? rows : rows.reverse());
  }

  yield;
  /* lines along the sides, handles, mirrors */
  const sideLine = (s, zz, y0, h, color = C.seal, lift = player ? .004 : .012) => { const rows = zz.map((z) => { const q = F.section(z), y = typeof y0 === 'function' ? y0(z, q) : y0; return [[s * (q.side(y) + lift), y, z], [s * (q.side(y + h) + lift), y + h, z]]; }); const up = zz[zz.length - 1] > zz[0]; G.grid('trim', color, (s > 0) === up ? rows : rows.reverse()); };
  if (!far) for (const s of [-1, 1]) {
    const floorAt = (z, q) => Math.max(q.yb + (S.clad ? .2 : .1), F.arch(z) + .06);
    if (!player) for (const z of S.doors) { const q = F.section(z), y0 = floorAt(z, q), y1 = q.ys - .014; const rows = [0, .18, .45, .68, .86, 1].map((t) => { const y = y0 + (y1 - y0) * t, x = q.side(y) + (player ? .004 : .012); return [[s * x, y, z + .005 * s], [s * x, y, z - .005 * s]]; }); G.grid('trim', C.seal, rows); }
    const clear = (z) => Math.min(W.f - R - .06, Math.max(W.b + R + .06, z)), a = clear(S.doors[S.doors.length - 1]), b = clear(S.doors[0]);
    sideLine(s, [a, (a + b) / 2, b], (z, q) => q.yb + (S.clad ? .2 : .1), .011);
    for (let k = 1; k < S.doors.length; k++) { const z = S.doors[k] + .17, q = F.section(z), y = q.ys - .15, x = q.side(y); G.loft(player && S.clad ? 'trim' : 'rim', player && S.clad ? C.dark : C.chrome, [ring([s * (x - .004), y, z], [0, 0, s * .085], [0, .019, 0], 3, 10), ring([s * (x + .02), y, z], [0, 0, s * .07], [0, .013, 0], 3, 10)].map((r) => (s > 0 ? r.map((p) => p) : r))); }
  }
  // door mirrors: a tapered rounded shell on a short stalk, bright glass facing back
  {
    const mz = zc - (S.tall ? .1 : .2), mh = S.tall ? .095 : .058, mw = S.tall ? .075 : .095, my = F.belt(mz) + mh + .045, n = far ? 6 : player ? (fine ? 16 : 8) : 6;
    for (const s of [-1, 1]) {
      if (player) G.part(s > 0 ? 'mirrorL' : 'mirrorR');
      const x = s * (F.beltW(mz) + mw + .075), R0 = (dz, kx, ky, dx = 0) => ring([x + s * dx, my, mz + dz], [mw * kx, 0, 0], [0, mh * ky, 0], 2.8, n);
      const paintKey = police || S.clad ? ['trim', C.dark] : ['paint', C.white];
      if (far) { G.box(paintKey[0], paintKey[1], x, my, mz, mw * 1.8, mh * 1.8, .09); continue; }
      G.loft(paintKey[0], paintKey[1], [R0(-.035, .98, .98), R0(0, 1.02, 1.02), R0(.035, .86, .86, -.008), R0(.062, .45, .5, -.02)], false);
      G.loft(paintKey[0], paintKey[1], [R0(.062, .45, .5, -.02), R0(.068, .05, .05, -.022)], false);
      G.loft('trim', C.seal, [R0(-.035, .84, .8), R0(-.035, .98, .98)], false);
      G.loft('rim', C.mirror, [R0(-.038, .03, .03), R0(-.038, .84, .8)], false);
      const base = F.beltW(mz) - .01;
      G.loft('trim', C.dark, [ring([s * base, F.belt(mz) + .03, mz + .01], [0, 0, .045 * s], [0, .016, 0], 2.5, 8), ring([x - s * mw * .7, my - mh * .65, mz + .01], [0, 0, .03 * s], [0, .012, 0], 2.5, 8)]);
    }
    G.part('');
  }
  if (!far && !player) for (const x of as === 'super' ? [-.2] : [-.46, .1]) G.tube('trim', C.seal, [[x, yc + .03, zc - .02], [x + .22, yc + .048, zc - .055], [x + .44, yc + .07, zc - .09]], .009, 4);

  // bumpers of the street versions: the beam only
  if (!far && !player && BUMP[id][0] !== 'paint') { const [bk, bc, bp, b0, b1] = BUMP[id]; for (const d of [1, -1]) { const e = ends[d], end = d > 0 ? z1 : z0, y0 = e.yb + b0, y1 = e.yb + b1, path = [[-1, .3], [-1, .03], ...(mid ? [-.8, 0, .8] : [-.92, -.6, 0, .6, .92]).map((q) => [q, 0]), [1, .03], [1, .3]];
    G.grid(bk, bc, [[y0, .3], [y0 + (y1 - y0) * .25, 1], [y0 + (y1 - y0) * .75, 1], [y1, .3]].map(([y, o]) => path.map(([q, t]) => { const x = q * F.section(end - d * t).side(y); return t ? [d * (x + q * bp * o), y, end - d * t] : [d * x, y, faceZ(d, x, y) + d * bp * o]; }))); } }

  /* what makes each one itself */
  const stripe = (zz, x0, x1, yAt) => G.grid('trim', C.white, zz.map((z) => [[x1, yAt(z, x1) + .009, z], [x0, yAt(z, x0) + .009, z]]));
  if (as === 'muscle') {
    const zz = Array.from({ length: far ? 3 : 22 }, (_, i) => zc + .02 + (z1 - .03 - zc - .02) * i / (far ? 2 : 21)), roofY = (z, x) => { const q = house(z).pts; return q[9][1] + (q[8][1] - q[9][1]) * smooth01(Math.abs(x) / q[8][0]); };
    for (const [a, b] of [[.08, .24], [-.24, -.08]]) { if (player) G.part('bonnet'); stripe(zz, a, b, deckY); G.part(''); stripe([zrr, (zrr + zrf) / 2, zrf], a, b, roofY); stripe([z0 + .05, z0 + .25, zr - .04], a, b, deckY); }
    const sc = (z, k, h) => ring([0, deckY(z, 0) + h * .5, z], [.25 * k, 0, 0], [0, h, 0], 4, far ? 8 : 20);
    if (player) G.part('bonnet'); G.loft('paint', C.white, [sc(.62, .85, .012), sc(.95, 1, .05), sc(1.45, .92, .055)]); fill2(1.45); G.part('');
    function fill2(z) { G.loft('trim', C.seal, [sc(z + .003, .76, .033), sc(z + .006, .02, .001)], false); }
    const sp = (z, x) => ring([x, deckY(z0 + .16, x) + .045, z], [0, 0, .11], [0, .022, 0], 3, far ? 6 : 12);
    G.loft('paint', C.white, [-1, -.5, 0, .5, 1].map((t) => ring([t * (B.w - .06), deckY(z0 + .16, 0) + .04 - .012 * t * t, z0 + .15], [0, .024, 0], [0, 0, .13], 2.6, far ? 6 : 12)).map((r) => r));
    for (const s of [-1, 1]) G.tube('rim', '#8d9298', [[s * (F.section(.8).w - .03), .27, .9], [s * F.section(0).w, .26, 0], [s * (F.section(-.75).w - .03), .27, -.75]], .05, far ? 3 : 10);
  }
  if (as === 'suv' && !far) for (const s of [-1, 1]) G.box('trim', C.dark, s * (F.section(0).w + .01), .33, .02, .14, .04, 1.8);
  if (as === 'van') {
    const panelX = (s, y, z) => { const q = house(z).pts, xb = F.beltW(z); return s * (y < q[4][1] ? xb + (q[4][0] - xb) * (y - q[0][1]) / (q[4][1] - q[0][1]) : q[4][0]) + s * .014; };
    if (!far) for (const s of [-1, 1]) {
      for (const y of [1.45, 1.8]) G.tube('paint', C.white, [.3, -.6, -1.4, -2.2].map((z) => [panelX(s, y, z), y, z]), .014, 5);
      for (const z of [.45, -1.0]) G.tube('trim', C.seal, [1.24, 1.5, 1.8, 2.0].map((y) => [panelX(s, y, z) - s * .006, y, z]), .007, 4);
      G.box('trim', C.dark, s * (F.section(0).w - .01), .56, (W.f + W.b) / 2, .025, .08, W.f - W.b - 2 * R - .14);
    }
    if (!far) {
      const rz = (y) => zr + (zrr - zr) * (y - yr0) / (yr - yr0) - .032;
      for (const s of [-1, 1]) { const o = ring([s * .34, 1.68, 0], [.27, 0, 0], [0, .17, 0], 6, 20).map((p) => [p[0], p[1], rz(p[1])]); G.loft(player ? 'livery' : 'glass', player ? '#11171b' : C.glass, [o.map((p) => [s * .34 + (p[0] - s * .34) * .02, 1.68 + (p[1] - 1.68) * .02, rz(1.68)]), o], false); G.tube('trim', C.seal, o, .012, 4); }
      G.tube('trim', C.seal, [1.25, 1.6, 1.98].map((y) => [0, y, rz(y) - .003]), .008, 4);
      for (const s of [-1, 1]) G.box('rim', C.chrome, s * .09, 1.34, z0 - .045, .1, .03, .025);
    }
  }
  if (as === 'taxi' || KIT.sign) {
    const sign = (y, kx, kz) => ring([0, y, -.14], [kx, 0, 0], [0, 0, -kz], 4, far ? 8 : 20);
    G.loft('trim', C.dark, [sign(yr + .04, .34, .15), sign(yr + .085, .33, .14)]); G.loft('trim', KIT.sign || C.sign, [sign(yr + .085, .3, .11), sign(yr + .17, .29, .1), sign(yr + .2, .22, .06)]);
    if (!far && !KIT.plain && !(KIT.sign && id !== 'nycab')) for (const s of [-1, 1]) for (let k = 0, z = .9; z > -1.0; z -= .12, k++) { const y = (q) => q.ys - .13 - (k % 2) * .055; sideLine(s, [z - .12, z], (zz, q) => y(q), .055, C.dark, .005); }
  }
  if (police) {
    const barY = yr + .05;
    G.loft('trim', C.dark, [ring([0, barY, -.3], [.68, 0, 0], [0, 0, -.14], 5, far ? 6 : player ? 20 : 12), ring([0, barY + .05, -.3], [.66, 0, 0], [0, 0, -.12], 5, far ? 6 : player ? 20 : 12)]);
    for (const s of [-1, 1]) G.loft(s > 0 ? 'red' : 'blue', s > 0 ? C.red : C.blue, [ring([s * .42, barY + .05, -.3], [.22, 0, 0], [0, 0, -.115], 4, far ? 6 : player ? 20 : 12), ring([s * .42, barY + .115, -.3], [.2, 0, 0], [0, 0, -.1], 4, far ? 6 : player ? 20 : 12), ring([s * .42, barY + .14, -.3], [.13, 0, 0], [0, 0, -.06], 4, far ? 6 : player ? 20 : 12)]);
    if (!far) { G.box('rim', C.white, 0, barY + .09, -.3, .24, .06, .16); G.tube('trim', C.dark, [[-.45, yr - .02, zrr - .1], [-.45, yr + .42, zrr - .2]], .006, 4);
      G.tube('trim', C.dark, [[wb - .03, yc + .07, zc - .17], [wb + .03, yc + .15, zc - .17]], .016, 6); G.loft('rim', C.chrome, [ring([wb + .045, yc + .17, zc - .21], [.038, 0, 0], [0, .038, 0], 2, 10), ring([wb + .045, yc + .17, zc - .13], [.024, 0, 0], [0, .024, 0], 2, 10)]); }
    if (!far) for (const s of [-1, 1]) G.tube('trim', C.dark, [[s * .4, A.yb + .02, z1 + .05], [s * .4, A.yb + .3, z1 + .13], [s * .4, A.ys - .02, z1 + .08]], .03, player ? 8 : 5);
    G.tube('trim', C.dark, [[-.52, A.yb + .26, z1 + .1], [-.3, A.yb + .26, z1 + .14], [.3, A.yb + .26, z1 + .14], [.52, A.yb + .26, z1 + .1]], .026, far ? 3 : player ? 8 : 5);
    if (!far && !player) {
      const w = .17, h = .25, t = .045, gap = .27, seg = { a: [0, h - t, w, t], d: [0, 0, w, t], g: [0, (h - t) / 2, w, t], f: [0, h / 2, t, h / 2], e: [0, 0, t, h / 2], b: [w - t, h / 2, t, h / 2], c: [w - t, 0, t, h / 2] };
      for (const s of [-1, 1]) ['abefg', 'abcdef', 'def', 'ef', 'adef', 'adefg'].forEach((L, i) => { for (const k of L) { const [x, y, a, b] = seg[k], z = (u) => -.14 - s * (u + i * gap - gap * 3 + .05), P = (u, v) => { const yy = .56 + v; return [s * (F.section(z(u)).side(yy) + .012), yy, z(u)]; }; G.patch('trim', C.navy, P(x, y), P(x + a, y), P(x + a, y + b), P(x, y + b)); } });
    }
  }
  if (as === 'pickup') {
    const [a, b] = S.bed, rail = F.section(-1.5).ys + .02, hoopY = yr - .1;
    if (!far) { for (const s of [-1, 1]) { G.tube('trim', C.dark, [a + .04, (a + b) / 2, b - .06].map((z) => [s * (F.section(z).w - .12), F.section(z).ys + .022, z]), .034, 7); G.tube('trim', C.dark, [[s * (F.section(1).w + .05), F.section(0).yb - .02, 1.0], [s * (F.section(0).w + .05), F.section(0).yb - .02, -.62]], .05, 9); }
      G.tube('trim', C.dark, [[-.8, rail - .06, b - .1], [-.72, hoopY - .06, b - .05], [-.62, hoopY, b - .04], [.62, hoopY, b - .04], [.72, hoopY - .06, b - .05], [.8, rail - .06, b - .1]], .038, 8);
      for (const s of [-1, 1]) G.tube('trim', C.dark, [[s * .66, hoopY - .02, b - .05], [s * .8, rail - .05, b - .95]], .03, 7); }
    if (!KIT.bar) for (const x of [-.28, 0, .28]) G.box('head_l', C.head, x, hoopY + .06, b - .02, .1, .055, .05);
  }

  yield;
  /* close-up work, only on the car you drive: panel gaps with a caught edge, bumpers, plates, lettering, wipers, trim */
  if (player) {
    const V = (a) => new THREE.Vector3(...a), T = new THREE.Vector3(), A3 = new THREE.Vector3(), nn = new THREE.Vector3();
    // a gap between two panels: a dark slot whose lips are folded edges that catch the light. pts [x,y,z], ns outward normals
    const seam = (pts, ns, w = .0032) => {
      const rows = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); nn.fromArray(ns[i]).normalize(); A3.crossVectors(T, nn).normalize(); const o = (k, l) => [p[0] + A3.x * k + nn.x * l, p[1] + A3.y * k + nn.y * l, p[2] + A3.z * k + nn.z * l]; return [0, o(-w, .0032), o(w, .0032)]; });
      G.grid('trim', C.seal, rows.map((r) => [r[1], r[2]]));
    };
    const sideAt = (s, y, z) => [s * F.section(z).side(y), y, z], sideN = (s, y, z) => { const q = F.section(z), a = (q.side(y + .02) - q.side(y - .02)) / .04; return [s, -a, 0]; };
    const upN = (x, z) => { const a = (deckY(z, x + .02) - deckY(z, x - .02)) / .04, b = (deckY(z + .02, x) - deckY(z - .02, x)) / .04; return [-a, 1, -b]; };
    const foot = (z) => Math.max(F.section(z).yb + (S.clad ? .2 : .1), F.arch(z) + .06), line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
    for (const s of [-1, 1]) {
      for (const z of S.doors) { const ys = line(foot(z), F.section(z).ys - .012, 10); seam(ys.map((y) => sideAt(s, y, z)), ys.map((y) => sideN(s, y, z))); }
      { const z = W.b + .1, y = F.section(z).ys - .16, r = .062; const o = Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), k = (Math.abs(c) ** 5 + Math.abs(q) ** 5) ** -.2; return [z + c * r * k, y + q * r * k]; }); if (s < 0 && y > F.arch(z) + .09) seam(o.map(([a, b]) => sideAt(s, b, a)), o.map(([a, b]) => sideN(s, b, a)), .0025); }
      // bright or black strip under the side glass, and a rubbing strip along the doors
      const zs = line(gz1 + .06, gz0 - .03, 14), bright = as === 'muscle' || as === 'taxi' || as === 'classic';
      G.tube(bright ? 'rim' : 'trim', bright ? C.chrome : C.dark, zs.map((z) => [s * (F.beltW(z) + .004), F.belt(z) + .004, z]), .009, 6);
      if (S.clad || as === 'van') { const a = clampZ(S.doors[S.doors.length - 1] + .03), b = clampZ(S.doors[0] - .03), y = F.section(0).yb + (F.section(0).ys - F.section(0).yb) * (S.clad ? .52 : .46), zz = line(a, b, 8); G.grid('trim', C.liner, (s > 0 ? zz.reverse() : zz).map((z) => [y - .024, y - .018, y + .018, y + .024].map((q, i) => { const p = sideAt(s, q, z); return [p[0] + s * (i % 3 ? .013 : .001), q, z]; })).map((r) => (s > 0 ? r : r)).map((r) => r)); }
    }
    function clampZ(z) { return Math.min(W.f - R - .08, Math.max(W.b + R + .08, z)); }
    // bonnet and boot lid, set in from the shoulders
    const lid = (za, zb, k, n = 12) => { const xAt = (z) => F.section(z).p[11][0] * k; for (const s of [-1, 1]) { const zz = line(za, zb, n); seam(zz.map((z) => [s * xAt(z), deckY(z, xAt(z)), z]), zz.map((z) => upN(s * xAt(z), z))); } const xs = line(-xAt(zb), xAt(zb), 12); seam(xs.map((x) => [x, deckY(zb, x), zb]), xs.map((x) => upN(x, zb))); };
    if (lidF[1]) lid(...lidF, .97); if (lidB) lid(lidB[1], lidB[0], .95);
    if (S.bed || S.solid || S.hatch || as === 'suv' || as === 'taxi') { const w = B.w - .16, y0 = B.yb + (S.clad ? .29 : .24), y1 = B.ys - .02, k = .06, o = [[-w, y1], [-w, y0 + k], [-w + k, y0], [0, y0], [w - k, y0], [w, y0 + k], [w, y1]]; seam(o.map((p) => on(-1, p, 0)), o.map(() => [0, 0, -1])); }
    yield;
    // bumpers: a rounded beam that wraps the corners
    const [bk, bc, bp, b0, b1] = BUMP[id];
    const y1_ = (e) => e.yb + b1 - .012;
    for (const d of [1, -1]) {
      const e = ends[d], end = d > 0 ? z1 : z0, len = Math.min(.42, Math.abs(end - (d > 0 ? W.f : W.b)) - R - .03), path = [];
      G.part(''); { const v = Math.min(y1_(e), e.ys - .1), xs = [-.94, -.5, 0, .5, .94].map((q) => q * e.w), lo = e.yb + b0 + .012; band(d, 'trim', '#17191b', xs.map((x) => [x, lo]), .0032, xs.map((x) => [x, v]), .0032); for (const s of [-1, 1]) G.box('rim', '#5a5f64', s * .48, (lo + v) / 2, end + d * .024, .09, .06, .03); }      // what is left when the bumper has gone: black foam and two brackets
      G.part(d > 0 ? 'bumperF' : 'bumperR'); const y0 = e.yb + b0, y1 = e.yb + b1, prof = [[0, 0], [.72, .05], [1, .2], [1, .5], [1, .8], [.72, .95], [0, 1]];
      const sides = line(len, .035, 6).map((t) => [t, 0]); for (const [t] of sides) path.push([-1, t, null]); for (const q of line(-.97, .97, 14)) path.push([q, 0, 1]); for (const [t] of [...sides].reverse()) path.push([1, t, null]);
      G.grid(bk, bc, prof.map(([o, v]) => { const y = y0 + (y1 - y0) * v; return path.map(([q, t, f], i) => { const amt = bp * o * (i === 0 || i === path.length - 1 ? .15 : 1), z = end - d * t, w = F.section(z).side(y); if (f) { const c = Math.max(0, (Math.abs(q) - .8) / .2) ** 2, x = q * w; return [d * (x + Math.sign(q) * amt * c * .7), y, faceZ(d, x, y) + d * amt * (1 - .35 * c)]; } const c = Math.max(0, 1 - t / .12); return [d * q * (w + amt * (1 - .25 * c)), y, z + d * amt * .55 * c]; }); }));
      if (bk === 'paint') { const xs = line(-B.w * .8, B.w * .8, 8); if (d < 0) for (const s of [-.62, .62]) face(d, d < 0 ? 'tail' + (s > 0 ? '_l' : '_r') : 'trim', C.tail, outline(s, y0 + .035, .075, .012, 5, 10), bp + .003); band(d, 'trim', C.seal, xs.map((x) => [x, y1 + .004]), .004, xs.map((x) => [x, y1 + .012]), .004); }
      if (bk === 'rim') for (const s of [-1, 1]) G.box('trim', C.seal, s * .36, (y0 + y1) / 2, end + d * (bp + .012), .035, (y1 - y0) * 1.25, .03);
      // number plate in its frame
      const pw = .2, ph = .1, py = d > 0 ? (y0 + y1) / 2 - (bk === 'rim' ? .0 : .01) : as === 'super' || as === 'gt' ? y1 + ph + .04 : Math.max(y1 + ph + .03, Math.min(by, B.ys - ph - .1)), lift = (d > 0 ? bp + .008 : .012) + ((S.bow || [0, 0])[d > 0 ? 0 : 1]) * .075;
      const pz = (d > 0 ? z1 : z0) + d * (.016 + lift), h2 = d > 0 ? Math.min(ph, .085) : ph; if (d > 0 && as === 'super') continue; G.box('trim', C.seal, 0, py, pz - d * .004, pw * 2 + .016, h2 * 2 + .016, .016); G.decal('plate', 'plate', [[[-pw * d, py - h2, pz + d * .011], [pw * d, py - h2, pz + d * .011]], [[-pw * d, py + h2, pz + d * .011], [pw * d, py + h2, pz + d * .011]]]);
      if (d < 0) for (const s of [-1, 1]) G.box('head' + (s > 0 ? '_l' : '_r'), C.head, s * .1, py + h2 + .02, pz - .004, .05, .012, .016);
    }
    G.part('');
    yield;
    /* under the lids: a dark tub with an engine in it, and an empty boot with a spare wheel */
    if (who !== 'kerb') for (const [lid, front] of [[lidF[1] ? lidF : null, as !== 'super'], [lidB, as === 'super']]) { if (!lid) continue; const [a, b] = lid, xa = F.section(a + .01).p[11][0] * .985, xb = F.section(b - .01).p[11][0] * .985, ya = deckY(a, 0) - .05, yb = deckY(b, 0) - .05, lo = Math.max(front ? .34 : .42, Math.min(ya, yb) - .46), P = (x, y, z) => [x, y, z], col = front ? '#141517' : '#232427';
      G.patch('trim', col, P(-xa, lo, a), P(-xb, lo, b), P(xb, lo, b), P(xa, lo, a)); G.patch('trim', col, P(xa, lo, a), P(xb, lo, b), P(xb, yb, b), P(xa, ya, a)); G.patch('trim', col, P(-xb, lo, b), P(-xa, lo, a), P(-xa, ya, a), P(-xb, yb, b)); G.patch('trim', col, P(-xa, lo, a), P(xa, lo, a), P(xa, ya, a), P(-xa, ya, a)); G.patch('trim', col, P(xb, lo, b), P(-xb, lo, b), P(-xb, yb, b), P(xb, yb, b));
      const mid = (a + b) / 2, top = Math.min(ya, yb) - .09, L = b - a; if (!front) { const o = (y, r) => ring([-.2, y, mid], [r, 0, 0], [0, 0, -r], 2, seg0), seg0 = PHONE ? 12 : 24; if (L > .5) { G.loft('trim', C.tyre, [o(lo + .01, .24), o(lo + .05, .27), o(lo + .13, .27), o(lo + .16, .23)]); G.loft('rim', C.rim, [o(lo + .165, .15), o(lo + .17, .03)]); } G.box('trim', '#a3261a', .42, lo + .09, mid, .22, .16, .16); continue; }
      const w = Math.min(.5, L * .8); G.box('rim', '#4a4f55', 0, (lo + top) / 2 - .02, mid, .42, top - lo - .08, w); for (const s of [-1, 1]) { G.box('trim', as === 'muscle' || id === 'police' ? '#a8321f' : '#1d2023', s * .15, top - .04, mid, .13, .07, w * .92, 0); for (let k = 0; k < 4; k++) G.tube('trim', '#c0441c', [[s * .2, top - .02, mid + (k - 1.5) * w * .22], [s * .3, top - .05, mid + (k - 1.5) * w * .22], [s * .33, top - .2, mid + (k - 1.5) * w * .2]], .008, 4); }
      G.loft('rim', C.chrome, [ring([0, top - .02, mid], [.16, 0, 0], [0, 0, -.16], 2, PHONE ? 12 : 24), ring([0, top + .035, mid], [.16, 0, 0], [0, 0, -.16], 2, PHONE ? 12 : 24), ring([0, top + .045, mid], [.05, 0, 0], [0, 0, -.05], 2, PHONE ? 12 : 24)]);
      G.box('trim', '#26292d', xa * .72, lo + .2, a + .16, .19, .2, .16); G.box('rim', C.rim, xa * .72 - .05, lo + .31, a + .16, .025, .03, .025); G.box('trim', '#c8ccd0', -xa * .74, lo + .2, a + .15, .16, .18, .14); G.box('trim', '#0b0c0d', 0, (lo + yb) / 2 - .02, b - .05, xb * 1.6, yb - lo - .06, .05); G.tube('trim', C.seal, [[.1, top, mid + w * .3], [.16, top + .03, b - .12], [.3, top - .06, b - .06]], .024, 6); }
    // honeycomb behind the grille bars
    if (gw > .02) { const n = 8, rows = [-.94, -.4, .4, .94].map((v) => { const w = gw * Math.max(0, 1 - Math.abs(v) ** gn) ** (1 / gn) * .98; return Array.from({ length: n + 1 }, (_, i) => on(1, [(i / n * 2 - 1) * Math.max(w, gw * .5), gy + v * gh], .0105)); }); G.decal('decal', 'mesh', rows); }
    // letters that follow the panel under them
    const onSide = (cell, s, za, zb, ya, yb2, lift = .006) => G.decal('decal', cell, line(ya, yb2, 5).map((y) => line(s > 0 ? za : zb, s > 0 ? zb : za, 12).map((z) => { const p = sideAt(s, y, z); return [p[0] + s * lift, y, z]; })));
    const onFace = (cell, x, y, w, h, lift = .008) => G.decal('decal', cell, [-1, 1].map((v) => line(1, -1, 4).map((u) => on(-1, [x + u * w, y + v * h], lift))));
    if (NAMES[id]) onFace('name_' + id, as === 'van' ? -.42 : as === 'suv' ? -.6 : 0, as === 'pickup' ? B.ys - .16 : as === 'suv' || as === 'van' ? B.ys - .06 : B.ys - .035, as === 'pickup' ? .2 : .11, as === 'pickup' ? .04 : .022, .009);
    // a small maker's shield on the nose
    { const y = Math.min(gy + gh + .035, A.ys - .012); G.loft('rim', C.chrome, [ring(on(1, [0, y], .003), [.034, 0, 0], [0, .022, 0], 2.4, 16), ring(on(1, [0, y], .013), [.026, 0, 0], [0, .015, 0], 2.4, 16)]); }
    // wipers: arm, pivot and blade resting on the glass
    for (const x of S.tall ? [-.5, .12] : [-.44, .14]) { const gx = (z) => house(z).pts[9][1], za = zc - .03, zb = zc - (S.tall ? .1 : .16), y = (z) => gx(z) + .012; G.loft('trim', C.dark, [ring([x, yc + .012, zc + .03], [.018, 0, 0], [0, 0, -.018], 2, 10), ring([x, yc + .034, zc + .03], [.014, 0, 0], [0, 0, -.014], 2, 10)]); G.tube('trim', C.dark, [[x, yc + .036, zc + .03], [x + .1, y(za) + .02, za], [x + .3, y((za + zb) / 2) + .018, (za + zb) / 2]], .006, 6); G.tube('trim', C.seal, [[x + .06, y(za) + .003, za], [x + .3, y((za + zb) / 2) + .003, (za + zb) / 2], [x + .54, y(zb) + .001, zb]], .006, 5); }
    // cowl grille under the windscreen, aerial
    { const xs = line(-F.section(zc + .04).p[11][0] * .8, F.section(zc + .04).p[11][0] * .8, 8); G.grid('trim', C.dark, [.015, .075].map((o) => xs.map((x) => [-x, deckY(zc + o, x) + .004, zc + o])).reverse()); }
    if (!police) G.tube('trim', C.dark, [[-.3, yr + .02, zrr + .08], [-.3, yr + .2, zrr - .06]], .004, 5);
    if (police) {
      for (const s of [-1, 1]) {
        const q = F.section(0), lo = q.yb + .2, hi = q.ys - .1, za = .76, zb = -1.04;
        onSide('calder', s, za, zb, lo - .02, hi - .05);
        const zz = line(z0 + .2, z1 - .24, 34); sideLine(s, zz, (z, w) => Math.max(w.ys - .075, F.arch(z) + .012), .02, C.gold, .005);
      }
      onFace('police', 0, B.ys - .05, .2, .042, .009);
      G.part('bonnet'); G.decal('decal', 'police', [z1 - .34, z1 - .47, z1 - .6].map((z) => line(-.34, .34, 8).map((x) => [x, deckY(z, x) + .006, z])));
      G.decal('decal', 'badge', [0, 1].map((v) => line(-.12, .12, 2).map((x) => [x, deckY(z1 - .95 - v * .26, x) + .007, z1 - .95 - v * .26]))); G.part('bumperF');
      // push bar: two uprights with rubber faces, cross rails and a mesh over the lamps
      for (const s of [-1, 1]) { G.box('trim', C.dark, s * .3, A.yb + .3, z1 + .115, .055, .5, .035); G.box('trim', C.seal, s * .3, A.yb + .3, z1 + .137, .03, .46, .014); G.tube('trim', C.dark, [[s * .3, A.yb + .5, z1 + .11], [s * .62, A.yb + .47, z1 + .1], [s * .72, A.yb + .36, z1 + .07], [s * .7, A.yb + .2, z1 + .05]], .02, 8); }
      for (const y of [.05, .5]) G.tube('trim', C.dark, [[-.3, A.yb + y, z1 + .115], [.3, A.yb + y, z1 + .115]], .022, 8); G.part('');
      // more of the light bar: white alley lamps, feet, and grille flashers; two aerials on the boot and roof
      for (const s of [-1, 1]) { G.box('head_l', C.head, s * .665, yr + .13, -.3, .03, .05, .1); G.box('trim', C.dark, s * .5, yr + .02, -.3, .06, .07, .12); G.box(s > 0 ? 'red' : 'blue', C.red, s * .1, gy, z1 + .034, .09, .035, .03); G.box(s > 0 ? 'red' : 'blue', C.red, s * .3, B.ys + .115, zr + .16, .16, .035, .04); }
      G.tube('trim', C.dark, [[.35, deckY(z0 + .4, .35), z0 + .4], [.35, deckY(z0 + .4, .35) + .62, z0 + .28]], .005, 5); G.tube('trim', C.dark, [[.2, yr, zrr], [.2, yr + .1, zrr - .01]], .018, 8);
    }
    if (as === 'taxi' || KIT.sign) for (const f of [1, -1]) G.decal('glow', 'taxi', [0, 1].map((v) => [-1, 1].map((u) => [u * f * .16, yr + .095 + v * .07, -.14 + f * (.112 - v * .008)])));
    if (as === 'pickup' && !KIT.bull || as === 'suv') { for (const s of [-1, 1]) { const o = ring(on(1, [s * .5, A.yb + .13], bp + .01), [.05, 0, 0], [0, .05, 0], 2, 14); G.loft('trim', C.seal, [ring(on(1, [s * .5, A.yb + .13], bp - .01), [.058, 0, 0], [0, .058, 0], 2, 14), o], false); G.loft('head' + (s > 0 ? '_l' : '_r'), C.head, [o, ring(on(1, [s * .5, A.yb + .13], bp + .016), [.004, 0, 0], [0, .004, 0], 2, 14)], false); }
      for (const s of [-.3, .3]) G.tube('rim', as === 'suv' ? '#c5402a' : C.rim, [[s - .03, A.yb + .04, z1 + .03], [s - .03, A.yb + .04, z1 + .1], [s + .03, A.yb + .04, z1 + .1], [s + .03, A.yb + .04, z1 + .03]], .011, 7); }
  }

  yield;
  styling({ G, S, F, id, kit: KIT, ring, on, deckY, house, far, mid, player, fine, z0, z1, A, B, R, RB, W });
  if (player) { yield; yield* interior(G, S, F, id); yield; }
  if (!player && level !== 'caster') for (const s of [-1, 1]) for (const z of [W.f, W.b]) wheelInto(G, z < 0 && W.rb ? { ...W, r: W.rb } : W, s * W.x, z < 0 && W.rb ? W.rb : W.r, z, s, far ? 8 : mid ? 12 : 20, far, mid);
  return G.finish();
}

// what the driver sees and what shows through the glass
// Each cabin is its own: colours, dash shape, dials, what sits in the middle and what is bolted on.
// dash: soft (rolled moulding), flat (tall slab), retro (padded brow over a painted metal face)
const CABIN = {
  lumen: { like: 'sedan', dash: 'soft', top: '#d6d2c8', face: '#e6e2d8', door: '#d6d2c8', seat: '#ece8de', bolster: '#8fb7c4', dials: 'modern', accent: '#8fb7c4', floor: .22 },
  undertow: { like: 'sedan', dash: 'flat', top: '#0e0f11', face: '#17191c', door: '#17191c', seat: '#1b1d20', bolster: '#e06a1a', dials: 'modern', accent: '#e06a1a', floor: .2 },
  petrel: { like: 'muscle', dash: 'retro', top: '#1b1c1e', face: 'paint', door: '#2a2c2f', seat: '#3a4a5e', bolster: '#d8d2c4', dials: 'retro', accent: C.chrome, floor: .28 },
  wedge: { like: 'sedan', dash: 'flat', top: '#0f1012', face: '#1a1b1e', door: '#8f1f16', seat: '#8f1f16', bolster: '#141517', dials: 'modern', accent: '#c8ccd0', floor: .22 },
  hyper: { like: 'sedan', dash: 'soft', top: '#0d1114', face: '#141a1f', door: '#1b2730', seat: '#d9d4c8', bolster: '#1f9aa8', dials: 'modern', accent: '#1f9aa8', floor: .2 },
  gt: { like: 'muscle', dash: 'retro', top: '#1d120b', face: '#6b4022', door: '#7a4a28', seat: '#a4683a', bolster: '#6e4224', dials: 'retro', accent: C.chrome, floor: .28 },
  roadster: { like: 'muscle', dash: 'retro', top: '#6b2f1c', face: 'paint', door: '#c98a55', seat: '#d29a63', bolster: '#8a4a24', dials: 'retro', accent: C.chrome, floor: .28 },
  rally: { like: 'suv', dash: 'flat', top: '#17181a', face: '#202226', door: '#202226', seat: '#1b3f8a', bolster: '#c22418', dials: 'modern', accent: '#e2a52c', cage: true },
  desert: { like: 'suv', dash: 'flat', top: '#1b1a17', face: '#4a4234', door: '#574c3a', seat: '#2a2a28', bolster: '#c26a12', dials: 'modern', accent: '#c26a12', floor: .86 },
  classic: { like: 'pickup', dash: 'retro', top: '#e6dcc4', face: 'paint', door: '#e6dcc4', seat: '#e9e0ca', bolster: '#1f7a80', dials: 'retro', accent: C.chrome, bench: true, floor: .28 },
  truck: { like: 'van', dash: 'flat', top: '#2a2320', face: '#4a3b30', door: '#5a4636', seat: '#7a2d1c', bolster: '#3a2a22', dials: 'modern', accent: C.chrome, floor: .86 },
  bus: { like: 'van', dash: 'flat', top: '#2d3236', face: '#4b5259', door: '#6a7178', seat: '#1f6f78', bolster: '#164f57', dials: 'modern', accent: '#e2a52c', rows: true, floor: .8, dashY: 1.6 },
  medic: { like: 'van', dash: 'flat', top: '#23272b', face: '#3b4147', door: '#dadcd8', seat: '#1f4f8a', bolster: '#d8501c', dials: 'modern', accent: '#d8501c', floor: .66 },
  sedan: { dash: 'soft', top: '#25272a', face: '#37393c', door: '#8d8474', seat: '#7d7568', bolster: '#5c564d', dials: 'modern', accent: '#a58a63' },
  van: { dash: 'flat', top: '#3b4147', face: '#4b5259', door: '#59616a', seat: '#34506a', bolster: '#26394b', dials: 'modern', accent: '#2b3036', bench: true },
  suv: { dash: 'flat', top: '#23261f', face: '#3a3f33', door: '#4a4f40', seat: '#6a5b3e', bolster: '#2b2c26', dials: 'modern', accent: '#d8601c' },
  muscle: { dash: 'retro', top: '#0f0f10', face: '#5a3216', door: '#131314', seat: '#161617', bolster: '#d8d2c4', dials: 'retro', accent: C.chrome },
  taxi: { dash: 'retro', top: '#1c1a17', face: 'paint', door: '#2c2a27', seat: '#1d1c1b', bolster: '#e0a21c', dials: 'retro', accent: C.chrome },
  police: { dash: 'soft', top: '#0c0d0f', face: '#15171a', door: '#1b1d21', seat: '#17191d', bolster: '#20242b', dials: 'modern', accent: '#3a4048' },
  pickup: { dash: 'retro', top: '#4a2f1c', face: 'paint', door: '#8a6640', seat: '#94683d', bolster: '#6a4526', dials: 'retro', accent: C.chrome, bench: true },
};
const NEEDLE = {};
// a car without a roof: the hood folded away behind the seats, and for the street versions a plain cabin, since everybody can look in
function openCabin(G, S, F, id, { far, mid, player, who }) {
  const K = CABIN[id], [zc, yc, zrf, , zr, yr0] = S.cabin, eye = eyeFor(id), n = far ? 5 : mid ? 8 : 14, f = K.floor + .06, zb = zr + .36, w = F.beltW(zr + .2) - .07;
  for (const [y, z, r, x] of far ? [[yr0 + .02, zr + .2, .1, w]] : [[yr0 - .005, zr + .24, .085, w], [yr0 + .045, zr + .16, .075, w - .03], [yr0 + .02, zr + .07, .06, w - .05]]) { const at = (q, k) => ring([q, y - (1 - k) * .03, z], [0, 0, -r * k], [0, r * .62 * k, 0], 2.6, n); G.loft('trim', '#2c211b', [at(-x, .55), at(-x * .9, 1), at(0, 1.06), at(x * .9, 1), at(x, .55)].reverse()); }
  if (player) return;
  const both = (key, col, a, b, c, d) => { G.patch(key, col, a, b, c, d); G.patch(key, col, d, c, b, a); }, wf = F.beltW(zc) - .02, wm = F.beltW(-.3) - .02, wr = F.beltW(zb) - .02;
  G.patch('trim', '#17181a', [-wf, f, zc], [wf, f, zc], [wr, f, zb], [-wr, f, zb]);
  for (const s of [-1, 1]) { both('trim', K.door, [s * wf, f, zc], [s * wm, f, -.3], [s * wm, F.belt(-.3), -.3], [s * wf, F.belt(zc), zc]); both('trim', K.door, [s * wm, f, -.3], [s * wr, f, zb], [s * wr, F.belt(zb), zb], [s * wm, F.belt(-.3), -.3]); }
  both('trim', K.top, [-wr, f, zb], [wr, f, zb], [wr, yr0, zb], [-wr, yr0, zb]); both('trim', K.top, [-wr, yr0 - .01, zb + .01], [wr, yr0 - .01, zb + .01], [wr, yr0 - .01, zr], [-wr, yr0 - .01, zr]);
  const dz = eye[2] + .8, yd = Math.min(eye[1] - .31, yc - .022), ex = eye[0], sy = K.floor + .19; both('trim', K.top, [-wf, yc - .015, zc], [wf, yc - .015, zc], [wf - .02, yd, dz], [-wf + .02, yd, dz]); both('paint', C.white, [-wf + .02, yd, dz], [wf - .02, yd, dz], [wf - .02, yd - .17, dz + .01], [-wf + .02, yd - .17, dz + .01]);
  for (const x of [ex, -ex]) { G.box('trim', K.seat, x, sy, eye[2] + .06, .5, .12, .5); const P = (y, z, a, b) => ring([x, y, z], [a, 0, 0], [0, 0, -b], 4, far ? 5 : n); G.loft('trim', K.seat, [P(sy, eye[2] - .17, .23, .08), P(sy + .32, eye[2] - .24, .25, .08), P(sy + .56, eye[2] - .3, .2, .05)]); }
  if (!far) { const R = HELM[id][0], c = [ex, eye[1] - .4, eye[2] + .62]; G.tube('trim', HELM[id][2], ring(c, [R, 0, 0], [0, R * .95, R * .3], 2, mid ? 10 : 18), .013, 4); G.tube('rim', C.chrome, [[c[0] - R, c[1], c[2]], [c[0] + R, c[1], c[2]]], .01, 4); G.tube('trim', C.dark, [c, [c[0], c[1] - .08, dz]], .025, 5); }
  if (!who) return;      // somebody driving it through town: jacket, arms out to the wheel, sunglasses
  const J = '#e6e0d2', hy = eye[1] - .02, sh = hy - .27, z = eye[2] - .1, m = far ? 5 : 9, t = far ? 3 : 5; G.loft('trim', J, [[sy + .06, .15, .11, .04], [sh - .16, .17, .12, -.02], [sh, .2, .1, -.05], [sh + .07, .09, .07, -.04]].map(([y, a, b, o]) => ring([ex, y, z + o], [a, 0, 0], [0, 0, -b], 2.5, m)));
  const ball = (col, y, dzz, a, b, c) => G.loft('trim', col, [-.98, -.6, 0, .6, .98].map((q) => { const k = Math.sqrt(1 - q * q); return ring([ex, y + q * b, z + dzz], [a * k, 0, 0], [0, 0, -c * k], 2, m); })); ball('#9a6a4c', hy, .0, .085, .125, .1); ball('#2a1d14', hy + .045, -.022, .094, .105, .105); if (!far) G.box('trim', '#0b0c0d', ex, hy + .015, z + .09, .15, .035, .03);
  for (const s of [-1, 1]) { const a = [ex + s * .19, sh - .01, z - .04], h = [ex + s * .165, eye[1] - .38, eye[2] + .6], e = [ex + s * .27, sh - .24, z + .2]; G.tube('trim', J, [a, e], .052, t); G.tube('trim', J, [e, h], .04, t); }
}
function* interior(G, S, F, id) {
  const K = CABIN[id], like = K.like || id, [zc, yc, zrf, , zr, yr0, yr, wb] = S.cabin, floor = K.floor ?? (like === 'suv' ? .46 : like === 'pickup' ? .44 : like === 'van' ? .5 : .3), seatY = floor + .19;
  const eye = eyeFor(id), ex = eye[0], back = S.solid ? S.side[0] : zr, dz = eye[2] + .8, yd = K.dashY || Math.min(eye[1] - .31, yc - .022), fine = !PHONE, seg = fine ? 20 : 8;
  const inside = (z) => Math.min(F.section(z).w - .09, F.beltW(z) - .012), iw = inside((zc + zr) / 2);
  const flat = K.dash === 'flat', retro = K.dash === 'retro', fz = dz - (flat ? .017 : retro ? .006 : .02), faceKey = K.face === 'paint' ? 'paint' : 'trim', faceCol = K.face === 'paint' ? C.white : K.face;
  // flat things that face the driver: (x, y, z) is the middle, tilt leans the top away, yaw turns it to a driver on the left
  const axes = (tilt = 0, yaw = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt); return { r: [-c, 0, -s], u: [-s * st, ct, c * st], n: [s * ct, st, -c * ct] }; };
  const picture = (cell, x, y, z, w, h, tilt, yaw, key = 'glow') => { const { r, u } = axes(tilt, yaw), P = (i, j) => [x + r[0] * i * w / 2 + u[0] * j * h / 2, y + r[1] * i * w / 2 + u[1] * j * h / 2, z + r[2] * i * w / 2 + u[2] * j * h / 2]; G.decal(key, cell, [[P(-1, -1), P(1, -1)], [P(-1, 1), P(1, 1)]]); };
  const slab = (color, x, y, z, w, h, d, tilt, yaw, n = 9, key = 'trim') => { const { r, u, n: N } = axes(tilt, yaw), R1 = (k, o) => ring([x - N[0] * o, y - N[1] * o, z - N[2] * o], r.map((q) => -q * w / 2 * k), u.map((q) => q * h / 2 * k), n, 24); G.loft(key, color, [R1(.97, 0), R1(1, .004), R1(1, d)]); };
  const unit = (cell, color, x, y, z, w, h, d, tilt = 0, yaw = 0) => { slab(color, x, y, z, w + .024, h + .024, d, tilt, yaw); const { n } = axes(tilt, yaw); picture(cell, x + n[0] * .002, y + n[1] * .002, z + n[2] * .002, w, h, tilt, yaw); };
  const knob = (x, y, z, r, color = C.rim, d = .02) => G.loft('rim', color, [ring([x, y, z], [r, 0, 0], [0, -r, 0], 2, seg), ring([x, y, z - d], [r * .82, 0, 0], [0, -r * .82, 0], 2, seg)]);
  const gauge = (cell, x, y, r, z = fz) => { G.loft('trim', C.seal, [ring([x, y, z + .02], [-r * 1.12, 0, 0], [0, r * 1.12, 0], 2, seg).reverse(), ring([x, y, z - .018], [-r * 1.12, 0, 0], [0, r * 1.12, 0], 2, seg).reverse()], false); picture(cell, x, y, z - .006, r * 2, r * 2); G.tube('rim', C.chrome, ring([x, y, z - .018], [r * 1.05, 0, 0], [0, r * 1.05, 0], 2, seg), r * .075, 6); };

  const zf = toeOf(id); G.patch('trim', '#17181a', [-iw, floor, zf], [iw, floor, zf], [iw, floor, zr], [-iw, floor, zr]);      // the footwell reaches in under the cowl
  // door cards: kick panel, armrest, soft upper and a roll that meets the window
  const zz = [zr, zr + (zc - zr) * .25, (zr + zc) / 2, zr + (zc - zr) * .75, zc];
  for (const s of [-1, 1]) {
    const card = (from, to, color, key = 'trim') => { const rows = zz.map((z) => { const x = inside(z), y = F.belt(z); return [[s * x, floor, z], [s * x, y - .3, z], [s * (x - .075), y - .27, z], [s * (x - .07), y - .235, z], [s * (x - .012), y - .215, z], [s * (x - .012), y - .07, z], [s * (x - .03), y - .035, z], [s * (x - .012), y - .006, z], [s * F.beltW(z), y, z]].slice(from, to); }); G.grid(key, color, s > 0 ? rows.reverse() : rows); };
    card(0, 3, K.top); card(2, 5, K.bolster === '#d8d2c4' ? K.seat : K.bolster); card(4, 6, faceKey === 'paint' ? K.door : K.door); card(5, 9, K.top);
    const z = eye[2] + .42, x = inside(z) - .016, y = F.belt(z);
    G.loft('rim', C.chrome, [ring([s * x, y - .13, z], [0, 0, .06 * s], [0, .012, 0], 3, 12), ring([s * (x - .02), y - .13, z], [0, 0, .05 * s], [0, .008, 0], 3, 12)]);
    G.tube('trim', C.dark, ring([s * (x + .002), floor + .2, eye[2] + .55], [0, 0, .1 * s], [0, .1, 0], 2, seg), .012, 4);
    G.tube(K.accent === C.chrome ? 'rim' : 'trim', K.accent, [[s * (inside(eye[2] - .3) - .014), F.belt(0) - .19, eye[2] - .3], [s * (x), y - .19, z + .1]], .006, 5);
    if (retro) { knob(s * (x - .03), y - .3, eye[2] + .2, .014); G.tube('rim', C.chrome, [[s * (x - .02), y - .3, eye[2] + .2], [s * (x - .035), y - .36, eye[2] + .26]], .008, 6); }
  }
  G.patch('trim', C.dark, [iw, floor, zf], [-iw, floor, zf], [-wb + .02, yc - .02, zc], [wb - .02, yc - .02, zc]);
  G.patch('trim', C.dark, [-iw, floor, zr], [iw, floor, zr], [F.beltW(zr), yr0 - .012, zr], [-F.beltW(zr), yr0 - .012, zr]);
  if (!S.solid) G.patch('trim', K.top, [-iw, yr0 - .05, zr + .34], [iw, yr0 - .05, zr + .34], [iw, yr0 - .02, zr], [-iw, yr0 - .02, zr]);
  yield;
  // dash
  const dw = inside(dz) - .006, start = [zc - .012, yc - .016];
  const top = { soft: [start, [dz + .13, yd - .004], [dz + .035, yd - .008], [dz - .012, yd - .03], [dz - .018, yd - .07]], flat: [start, [dz + .1, yd - .002], [dz + .02, yd - .002], [dz - .012, yd - .014], [dz - .017, yd - .03]], retro: [start, [dz + .1, yd - .002], [dz - .03, yd - .001], [dz - .046, yd - .014], [dz - .04, yd - .028], [dz - .006, yd - .032]] }[K.dash];
  const face = { soft: [[dz - .018, yd - .07], [dz, yd - .115]], flat: [[dz - .017, yd - .03], [dz - .017, yd - .17]], retro: [[dz - .006, yd - .032], [dz - .004, yd - .15]] }[K.dash], under = [face[1], [dz + .03, face[1][1] - .06], [dz + .15, yd - .29]];
  const sweep = (key, color, prof) => G.grid(key, color, Array.from({ length: 13 }, (_, i) => { const x = dw - i / 12 * dw * 2; return prof.map(([z, y]) => [x, y, z]); }));
  sweep('trim', K.top, top); sweep(faceKey, faceCol, face); sweep('trim', K.top, under);
  G.tube(K.accent === C.chrome ? 'rim' : 'trim', K.accent, [[dw - .02, face[1][1] + .003, face[1][0] - .004], [-dw + .02, face[1][1] + .003, face[1][0] - .004]], retro ? .007 : .005, 6);
  if (fine && !retro) G.tube('trim', C.dark, [[dw - .03, yd + .001, dz + .03], [-dw + .03, yd + .001, dz + .03]], .003, 4);   // stitched edge
  // dials
  const cy = retro ? yd - .092 : yd - .03, R1 = retro ? .052 : .056;
  if (retro) {
    gauge('rspeed', ex + .075, cy, R1); gauge('rtach', ex - .075, cy, R1);
    if (like === 'muscle') ['aux1', 'aux2', 'aux3'].forEach((c, i) => gauge(c, ex - .3 - i * .088, cy, .034)); else gauge('aux3', ex - .185, cy - .012, .03);
  } else {
    const hood = (z, k) => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * Math.PI; return [ex + Math.cos(a) * .175 * k, yd - .012 + Math.sin(a) ** .6 * .064 * k, z]; });
    G.grid('trim', K.top, [hood(dz - .045, 1), hood(dz + .04, 1.02), hood(dz + .11, .7)]); G.grid('trim', C.seal, [hood(dz + .03, .94), hood(dz - .045, .95)]); G.grid('trim', K.accent, [hood(dz - .046, .94), hood(dz - .046, 1)]);
    G.patch('trim', C.seal, [ex + .165, yd - .09, dz - .022], [ex - .165, yd - .09, dz - .022], [ex - .165, yd + .022, dz - .022], [ex + .165, yd + .022, dz - .022]);
    gauge('speed', ex + .08, cy, R1, dz - .022); gauge('tach', ex - .08, cy, R1, dz - .022);
  }
  { const z = (retro ? fz : dz - .022) - .012; NEEDLE[id] = { at: [ex + (retro ? .075 : .08), cy, z], r: R1 * .82 }; const a = 2.2, q = [ex - (retro ? .075 : .08), cy]; G.tube('trim', C.needle, [[q[0], q[1], z], [q[0] + Math.sin(a) * R1 * .75, q[1] + Math.cos(a) * R1 * .75, z]], .0022, 4); for (const s of [-1, 1]) knob(ex + s * (retro ? .075 : .08), cy, z + .004, .007, C.dark, .01); }
  // vents: slotted, or round balls
  const vent = (x, y, w, h) => { G.tube('trim', K.accent === C.chrome ? C.dark : K.accent, ring([x, y, fz - .003], [w, 0, 0], [0, h, 0], 6, seg), .005, 5); slab(C.seal, x, y, fz - .002, w * 2, h * 2, .004, 0, 0, 6); for (const k of [-.55, 0, .55]) G.box('trim', C.liner, x, y + h * k, fz - .006, w * 1.8, .004, .012, .4); G.box('trim', '#3c4147', x, y, fz - .013, .012, .014, .008); };
  const ball = (x, y, r) => { G.tube('trim', K.accent, ring([x, y, fz - .006], [r, 0, 0], [0, r, 0], 2, seg), .006, 6); slab(C.seal, x, y, fz - .004, r * 1.9, r * 1.9, .004, 0, 0, 2); for (const k of [-.5, 0, .5]) G.box('trim', C.liner, x, y + r * k, fz - .009, r * 1.6 * Math.sqrt(1 - k * k), .005, .012, .4); };
  const vy = flat ? yd - .07 : yd - .055;
  if (like === 'suv') for (const x of [dw - .07, -dw + .07, .075, -.36]) ball(x, vy, .036); else if (!retro) for (const x of [dw - .1, -dw + .1]) vent(x, vy, .064, .024);

  yield;
  /* the middle of the dash */
  const mx = -.13;
  if (like === 'sedan') { unit('screen', '#0d0f11', mx, yd + .012, dz - .05, .235, .135, .02, .16, .12); for (const x of [mx - .07, mx + .07]) vent(x, yd - .085, .058, .018); for (const x of [mx - .06, mx, mx + .06]) knob(x, yd - .135, dz - .012, .017, '#8f959b'); }
  if (like === 'van') { unit('radio', '#14171a', mx, yd - .065, fz - .004, .19, .066, .02); for (const x of [mx - .07, mx, mx + .07]) knob(x, yd - .135, fz, .019, '#6d747b'); vent(mx + .17, vy, .05, .026);
    // papers and a cup in the tray on top
    G.box('trim', C.dark, -.42, yd + .014, dz + .06, .5, .025, .012); G.box('trim', '#8a5a30', -.4, yd + .014, dz + .13, .2, .008, .26); G.decal('decal', 'paper', [[[-.32, yd + .02, dz + .02], [-.48, yd + .02, dz + .02]], [[-.32, yd + .02, dz + .24], [-.48, yd + .02, dz + .24]]]);
    const cup = (y, r) => ring([-.02, yd + y, dz + .07], [r, 0, 0], [0, 0, -r], 2, 16); G.loft('trim', '#e9e2d2', [cup(0, .028), cup(.085, .037)]); G.loft('trim', '#5b3a22', [cup(.03, .0335), cup(.066, .0365)], false); G.loft('trim', '#2c2f33', [cup(.085, .039), cup(.094, .036)]); }
  if (like === 'suv') { unit('off', '#0e100d', mx - .01, yd - .075, fz - .008, .2, .113, .02); for (const s of [0, 1]) { const x = mx + .055 - s * .11; slab('#1b1d18', x, yd + .046, dz + .02, .1, .1, .06, .12, .1, 2.2); picture('incl', x, yd + .046, dz + .017, .084, .084, .12, .1); }
    const hx = -ex - .09; G.tube('trim', C.dark, [[hx + .16, yd - .06, fz], [hx + .15, yd - .06, fz - .05], [hx - .15, yd - .06, fz - .05], [hx - .16, yd - .06, fz]], .015, 10); for (const s of [-1, 1]) knob(hx + s * .16, yd - .06, fz, .024, '#a04a1c', .008);
    for (let k = 0; k < 4; k++) G.box('trim', k === 1 ? '#d8601c' : '#15170f', mx + .075 - k * .05, yd - .152, fz - .004, .034, .018, .014); }
  if (like === 'muscle') { unit('radio', '#1b1b1c', -.36, yd - .092, fz - .004, .17, .058, .02); for (const s of [-1, 1]) knob(-.36 + s * .115, yd - .092, fz, .017, C.chrome); G.tube('rim', C.chrome, [[-.56, yd - .06, fz - .003], [-dw + .05, yd - .06, fz - .003]], .004, 5); for (let k = 0; k < 3; k++) slab('#0b0b0c', -.03, yd - .19 - k * 0, dz - .02, .26, .05, .05, .2, 0); for (let k = 0; k < 4; k++) G.tube('rim', C.chrome, [[.045 - k * .05, yd - .19, dz - .03], [.045 - k * .05, yd - .172, dz - .055]], .005, 6); }
  if (like === 'taxi') { unit('radio', '#1b1b1c', mx - .01, yd - .1, fz - .004, .16, .055, .02); unit('meter', '#17181a', mx - .02, yd + .05, dz + .01, .2, .072, .07, .12, .22); G.box('trim', C.dark, mx - .02, yd + .006, dz + .04, .05, .03, .05); unit('card', '#c9a227', -.37, yd + .05, dz + .02, .088, .12, .008, .3, .3); for (const s of [-1, 1]) knob(mx + s * .1 - .01, yd - .1, fz, .013, C.chrome); }
  if (like === 'pickup') { unit('radio', '#2a2320', mx - .01, yd - .092, fz - .004, .17, .058, .02); for (const s of [-1, 1]) knob(mx - .01 + s * .112, yd - .092, fz, .015, C.chrome); slab('#1a1b1c', mx - .02, yd - .185, dz - .02, .19, .055, .1, .1, .1); for (const s of [-1, 1]) knob(mx - .02 + s * .066, yd - .185, dz - .03, .013, '#c8c2b0'); G.box('trim', '#0d1a10', mx - .02, yd - .185, dz - .024, .07, .025, .006);
    // hand microphone on its curly lead
    slab('#101112', mx - .16, yd - .17, dz - .045, .052, .075, .03, .1, .2, 4); G.tube('trim', C.seal, Array.from({ length: 48 }, (_, i) => { const t = i / 47, a = i * 1.3; return [mx - .16 + t * .1 + Math.cos(a) * .009, yd - .21 - Math.sin(t * Math.PI) * .09, dz - .04 + Math.sin(a) * .009]; }), .003, 4);
    const hx = -ex; slab(K.top, hx, yd - .1, fz - .003, .34, .085, .004, 0, 0, 12); G.box('rim', C.chrome, hx, yd - .072, fz - .01, .05, .012, .012); }
  if (like === 'police') { unit('stack', '#0c0e10', mx + .02, yd - .125, dz - .035, .19, .114, .06, .12, .1); unit('siren', '#0c0e10', mx + .02, yd - .24, dz - .1, .19, .068, .05, .45, .1);
    // laptop on a swing arm, open towards the driver
    const lx = -.22, ly = yd - .03, lz = dz - .13, yw = .42, { r, n } = axes(0, yw); unit('laptop', '#22262b', lx, ly + .1, lz + .02, .27, .171, .012, .22, yw);
    const P = (i, j) => [lx + r[0] * i + n[0] * j, ly + .004, lz + r[2] * i + n[2] * j]; G.patch('trim', '#22262b', P(-.147, .2), P(.147, .2), P(.147, 0), P(-.147, 0)); G.patch('trim', '#22262b', P(-.147, .2).map((q, k) => q - (k === 1 ? .018 : 0)), P(.147, .2).map((q, k) => q - (k === 1 ? .018 : 0)), P(.147, .2), P(-.147, .2));
    for (let j = 0; j < 4; j++) for (let i = 0; i < 11; i++) { const a = P(-.12 + i * .024 - .01, .055 + j * .026 + .02), b = P(-.12 + i * .024 + .01, .055 + j * .026 + .02), c = P(-.12 + i * .024 + .01, .055 + j * .026), d = P(-.12 + i * .024 - .01, .055 + j * .026), l = (p) => [p[0], p[1] + .003, p[2]]; G.patch('trim', '#4a525b', l(a), l(b), l(c), l(d)); }
    G.tube('trim', C.dark, [[lx, ly - .01, lz - .06], [lx + .06, ly - .2, lz - .04], [lx + .12, floor + .05, lz - .02]], .02, 8);
    slab('#0a0b0c', mx + .15, yd - .16, dz - .055, .05, .078, .03, .1, .1, 4); G.tube('trim', C.seal, Array.from({ length: 40 }, (_, i) => { const t = i / 39, a = i * 1.3; return [mx + .15 - t * .06 + Math.cos(a) * .009, yd - .2 - Math.sin(t * Math.PI) * .07, dz - .05 + Math.sin(a) * .009]; }), .003, 4); }

  // column, console and lever
  G.tube('trim', C.dark, [[ex, eye[1] - .46, eye[2] + .72], [ex, yd - .14, dz + .06]], .04, 8);
  for (const s of [-1, 1]) G.tube('trim', C.dark, [[ex, eye[1] - .43, eye[2] + .66], [ex + s * .15, eye[1] - .4, eye[2] + .63]], .008, 6);
  if (!K.bench) {
    G.loft('trim', K.top, [eye[2] - .05, eye[2] + .45, dz].map((z, i) => { const top = i === 2 ? Math.min(floor + (retro ? .32 : .46), yd - .16) : floor + .28, low = floor - .05; return ring([0, (top + low) / 2, z], [.11, 0, 0], [0, (top - low) / 2, 0], 5, 14); }));
    const lever = (x, z, h, key, col, r = .026) => { G.loft('trim', C.seal, [ring([x, floor + .26, z], [.05, 0, 0], [0, 0, -.05], 2, 12), ring([x, floor + .32, z - .01], [.018, 0, 0], [0, 0, -.018], 2, 12)]); G.tube('rim', C.rim, [[x, floor + .28, z], [x, floor + .28 + h, z - .03]], .009, 7); G.loft(key, col, [0, .02, .045].map((o, i) => ring([x, floor + .27 + h + o, z - .032], [r * [.8, 1.05, .6][i], 0, 0], [0, 0, -r * [.8, 1.05, .6][i]], 2, 20))); };
    if (like === 'muscle') { lever(0, eye[2] + .42, .13, 'trim', '#d9d2c0', .02); G.tube('rim', C.chrome, ring([0, floor + .285, eye[2] + .42], [.07, 0, 0], [0, 0, -.09], 3, 20), .006, 5); }
    else if (like === 'suv') { lever(.03, eye[2] + .42, .16, 'trim', '#141512', .03); lever(-.045, eye[2] + .36, .1, 'trim', '#d8601c', .02); }
    else if (like !== 'police') lever(0, eye[2] + .42, .13, 'trim', K.bolster, .026);
  } else if (like === 'van') { G.tube('rim', '#5b6066', [[.02, floor, eye[2] + .62], [.04, floor + .3, eye[2] + .5], [.06, floor + .42, eye[2] + .42]], .009, 7); G.loft('trim', C.seal, [ring([.06, floor + .4, eye[2] + .425], [.024, 0, 0], [0, 0, -.024], 2, 12), ring([.063, floor + .45, eye[2] + .4], [.03, 0, 0], [0, 0, -.03], 2, 12)]); }
  else { G.tube('rim', C.chrome, [[ex - .03, eye[1] - .42, eye[2] + .66], [ex - .2, eye[1] - .34, eye[2] + .6]], .008, 7); G.loft('trim', '#efe8d6', [ring([ex - .19, eye[1] - .35, eye[2] + .6], [0, .014, 0], [0, 0, .014], 2, 10).reverse(), ring([ex - .225, eye[1] - .335, eye[2] + .595], [0, .018, 0], [0, 0, .018], 2, 10).reverse()]); }

  yield;
  // seats: cushion, backrest with side bolsters, headrest; ribs or piping by type
  const tall = Math.min(1, (yr - .09 - seatY) / .81), up = (y) => seatY + (y - seatY) * tall;
  const seat = (x, z, w, head) => {
    const pad = (y, zz, a, b, n = 5) => ring([x, up(y), zz], [a, 0, 0], [0, 0, -b], n, w > .8 ? 32 : seg);
    G.loft('trim', K.seat, [pad(seatY - .07, z + .2, w * .46, .24), pad(seatY + .02, z + .2, w * .5, .26), pad(seatY + .055, z + .2, w * .4 + (w > .8 ? .1 : 0), .21)]);
    G.loft('trim', K.seat, [pad(seatY, z - .03, w * .46, .09), pad(seatY + .3, z - .1, w * .5, .085), pad(seatY + .54, z - .16, w * .42 + (w > .8 ? .1 : 0), .065), pad(seatY + .6, z - .175, w * .26 + (w > .8 ? .3 : 0), .04)]);
    if (w < .8) for (const s of [-1, 1]) G.tube('trim', K.bolster, [[x + s * w * .43, seatY + .05, z + .03], [x + s * w * .47, up(seatY + .28), z - .035], [x + s * w * .39, up(seatY + .5), z - .11]], retro ? .012 : .034, 7);
    const n = w > .8 ? 11 : 4; if (fine) for (let i = 0; i <= n; i++) { const q = x + (i / n - .5) * w * .72; G.tube('trim', K.bolster, [[q, up(seatY + .06), z + .045], [q, up(seatY + .3), z - .015], [q, up(seatY + .52), z - .093]], .005, 4); }
    for (const hx of head) { G.tube('rim', C.rim, [[x + hx, up(seatY + .58), z - .17], [x + hx, up(seatY + .66), z - .19]], .012, 5); const p2 = (y, zz, a, b) => ring([x + hx, up(y), zz], [a, 0, 0], [0, 0, -b], 3, seg); G.loft('trim', K.seat, [p2(seatY + .65, z - .19, .1, .045), p2(seatY + .72, z - .2, .13, .055), p2(seatY + .79, z - .21, .085, .035)]); }
  };
  if (K.rows) seat(ex, eye[2] - .14, .5, [0]); else if (K.bench) seat(0, eye[2] - .14, iw * 1.86, like === 'van' ? [ex, -ex] : []); else { const h = like === 'muscle' ? [] : [0]; seat(ex, eye[2] - .14, .5, h); seat(-ex, eye[2] - .14, .5, h); }
  if (K.rows) { for (let z = eye[2] - 1.5; z > zr + .5; z -= .86) for (const s of [-1, 1]) seat(s * (iw - .46), z, .84, []); for (const s of [-1, 1]) G.tube('rim', '#e2a52c', [[s * .3, yr - .12, eye[2] - .8], [s * .3, yr - .12, zr + .4]], .018, 7); } else if (back < eye[2] - 1.0) seat(0, Math.max(zr + .34, eye[2] - 1.0), iw * 1.75, []);
  if (S.solid) { G.patch('trim', '#6d757c', [-iw, floor, back], [iw, floor, back], [iw - .06, yr - .1, back], [-iw + .06, yr - .1, back]); for (const y of [.35, .6, .85]) G.box('trim', '#59616a', 0, floor + y, back + .008, iw * 1.7, .03, .016); }

  yield;
  /* behind the front seats */
  const bz = eye[2] - .42, bt = yr - .07;
  if (like === 'police') {
    for (let i = 0; i <= 14; i++) { const x = (i / 14 - .5) * iw * 1.7; G.tube('trim', '#30353b', [[x, seatY + .5, bz], [x * .86, bt, bz]], .005, 4); } for (const y of [seatY + .5, (seatY + .5 + bt) / 2, bt]) G.tube('trim', C.dark, [[iw * .87, y, bz], [-iw * .87, y, bz]], .011, 6); G.patch('trim', '#22262b', [iw * .85, floor, bz], [-iw * .85, floor, bz], [-iw * .85, seatY + .5, bz], [iw * .85, seatY + .5, bz]); G.patch('trim', '#22262b', [-iw * .85, floor, bz - .01], [iw * .85, floor, bz - .01], [iw * .85, seatY + .5, bz - .01], [-iw * .85, seatY + .5, bz - .01]);
    // shotgun upright in its rack between the seats
    const gx = -.02, gz = eye[2] + .3, base = floor + .24; G.box('trim', C.dark, gx, base + .02, gz, .1, .05, .1); G.loft('trim', '#5a3a22', [ring([gx, base + .04, gz], [.02, 0, 0], [0, 0, -.05], 4, 12), ring([gx, base + .2, gz], [.017, 0, 0], [0, 0, -.03], 4, 12)]); G.box('rim', '#3a3e42', gx, base + .27, gz, .034, .16, .05); G.tube('rim', '#2c3034', [[gx, base + .34, gz + .01], [gx, base + .72, gz + .01]], .011, 10); G.tube('trim', '#5a3a22', [[gx, base + .4, gz - .016], [gx, base + .54, gz - .016]], .017, 10); G.tube('rim', '#2c3034', [[gx, base + .34, gz - .016], [gx, base + .64, gz - .016]], .009, 8); G.box('rim', '#c2a02a', gx, base + .37, gz + .002, .06, .035, .07); G.tube('trim', C.dark, [[gx, base, gz + .05], [gx, base + .6, gz + .05]], .012, 6);
  }
  if (like === 'taxi') { const h0 = seatY + .52; for (const [a, b] of [[[iw * .85, h0], [-iw * .85, h0]], [[iw * .78, bt], [-iw * .78, bt]], [[iw * .85, h0], [iw * .78, bt]], [[-iw * .85, h0], [-iw * .78, bt]], [[0, h0], [0, bt]]]) G.tube('rim', C.chrome, [[...a, bz], [...b, bz]], .01, 6); G.patch('glass', C.glass, [iw * .85, h0, bz], [-iw * .85, h0, bz], [-iw * .78, bt, bz], [iw * .78, bt, bz]); G.patch('trim', K.seat, [iw * .85, floor, bz], [-iw * .85, floor, bz], [-iw * .85, h0, bz], [iw * .85, h0, bz]); G.patch('trim', K.seat, [-iw * .85, floor, bz - .01], [iw * .85, floor, bz - .01], [iw * .85, h0, bz - .01], [-iw * .85, h0, bz - .01]); G.box('trim', '#3a3d40', -.05, h0 + .04, bz, .16, .07, .1); }
  if (like === 'suv' && id !== 'desert') { for (const s of [-1, 1]) G.tube('trim', '#20231d', [[s * iw * .9, floor, bz], [s * iw * .86, yr - .22, bz], [s * iw * .74, bt - .01, bz]], .026, 10); G.tube('trim', '#20231d', [[iw * .74, bt - .01, bz], [-iw * .74, bt - .01, bz]], .026, 10); G.tube('trim', '#20231d', [[iw * .84, seatY + .5, bz], [-iw * .84, seatY + .5, bz]], .02, 8); }
  if (like === 'pickup' && id !== 'classic') { for (const y of [seatY + .62, seatY + .84]) if (y < bt) for (const s of [-1, 1]) G.box('trim', '#3b2a1b', s * .42, y, zr + .1, .03, .06, .07); G.tube('trim', '#8a5a30', [[.6, seatY + .66, zr + .11], [-.62, seatY + .68, zr + .11]], .011, 8); }   // a fishing rod across the back window
  // rear-view mirror, and what hangs from it
  const my = yr - (yr < 1.4 ? .075 : .105), mir = (d, a, b) => ring([0, my, zrf + .03 + d], [a, 0, 0], [0, b, 0], 3.5, seg);
  G.loft('trim', C.dark, [mir(-.012, .088, .03), mir(.02, .066, .021)]); G.loft('rim', C.mirror, [mir(-.015, .004, .002), mir(-.014, .077, .023)], false);
  G.tube('trim', C.dark, [[0, yr - .1, zrf + .045], [0, yr - .03, zrf + .08]], .009, 5);
  if (like === 'taxi' || like === 'muscle') { const h = like === 'taxi' ? .1 : .07; G.tube('trim', C.white, [[.03, my - .02, zrf + .03], [.03, my - h, zrf + .03]], .002, 3); if (like === 'taxi') { G.loft('trim', '#e9d24a', [ring([.03, my - h - .03, zrf + .026], [-.03, 0, 0], [0, .03, 0], 2, 16), ring([.03, my - h - .03, zrf + .034], [-.03, 0, 0], [0, .03, 0], 2, 16)]); G.loft('trim', '#f6efb4', [ring([.03, my - h - .03, zrf + .025], [-.023, 0, 0], [0, .023, 0], 2, 16), ring([.03, my - h - .03, zrf + .026], [-.023, 0, 0], [0, .023, 0], 2, 16)]); } else for (const s of [0, 1]) G.box('trim', s ? '#f2ede0' : '#b3261a', .03 - s * .03, my - h - .02 - s * .02, zrf + .03 + s * .02, .03, .03, .03, .5 + s); }
}


// one wheel and the steering wheel, for the car you drive
const S_TALL = new Set(['taxi', 'desert', 'classic', 'truck', 'bus', 'medic']);
const RIMS = {
  lumen: { n: 9, a: .03, b: .045, dish: .008, color: '#c9ccd0', cap: '#17191c', cal: '#8fb7c4' }, undertow: { n: 10, a: .018, b: .02, dish: .03, color: '#2b2e31', cap: '#e06a1a', cal: '#e06a1a' }, petrel: { n: 6, a: .034, b: .026, dish: .025, color: '#d3d7da', cap: '#1a1c1f', cal: '#6b6f74' },
  wedge: { n: 5, a: .06, b: .05, dish: .03, color: '#c9a44a', cap: '#1a1c1f', cal: '#c22418' }, hyper: { n: 7, a: .024, b: .03, dish: .018, color: '#3a3f45', cap: '#1f9aa8', cal: '#1f9aa8' }, gt: { n: 12, a: .014, b: .011, dish: .03, color: '#c3c8ce', cap: C.chrome, cal: '#7d8186' }, roadster: { n: 12, a: .012, b: .010, dish: .035, color: '#d3d7da', cap: C.chrome, cal: '#8a2a1c' },
  rally: { n: 8, a: .024, b: .028, dish: .02, color: '#ece9e0', cap: '#1a1c1f', cal: '#b3261a' }, desert: { n: 6, a: .05, b: .055, dish: .07, color: '#2b2e31', cap: '#c26a12', cal: '#6b6f74' }, classic: { steel: 0, color: '#d3d7da', cap: C.chrome, cal: '#6b6f74' },
  truck: { n: 8, a: .05, b: .05, dish: .09, color: '#b4bac0', cap: C.chrome, cal: '#6b6f74' }, bus: { steel: 10, color: '#b4bac0', cap: C.chrome, cal: '#6b6f74' }, medic: { steel: 8, color: '#c9ccd0', cap: C.chrome, cal: '#6b6f74' },   // spokes, half width at the root and tip, dish, colour, cap; `steel` is a pressed wheel with holes
  sedan: { n: 10, a: .020, b: .015, dish: .012, color: '#b4bac0', cap: C.chrome, cal: '#7d8186' }, van: { n: 6, a: .036, b: .04, dish: .03, color: '#5b6066', cap: '#1a1c1f', cal: '#6b6f74' },
  suv: { n: 6, a: .042, b: .05, dish: .02, color: '#4d5257', cap: '#1a1c1f', cal: '#6b6f74' }, muscle: { n: 5, a: .05, b: .036, dish: .05, color: '#8d9399', cap: C.chrome, cal: '#b3261a' },
  taxi: { steel: 0, color: '#d3d7da', cap: C.chrome, cal: '#6b6f74' }, police: { n: 6, a: .045, b: .04, dish: .035, color: '#24272b', cap: C.chrome, cal: '#8a8e93' }, pickup: { n: 8, a: .028, b: .034, dish: .035, color: '#aab0b6', cap: '#22252a', cal: '#6b6f74' },
};
function wheelParts(id, side, back = false) {
  const W0 = SHAPE[id].wheel, W = back && W0.rb ? { ...W0, r: W0.rb } : W0, K = RIMS[id], G = bag(), r = W.r, hw = W.w / 2, ri = r * (S_TALL.has(id) ? .62 : .69), seg = PHONE ? 20 : 48, rough = id === 'desert' || id === 'rally';
  const lathe = (key, color, pts, n = seg, wob) => G.grid(key, color, pts.map(([x, rad], j) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2, q = rad - (wob ? wob(j, i) : 0); return [x * side, Math.cos(a) * q, Math.sin(a) * q * side]; })));
  // tyre: shoulders cut into blocks, grooves round the tread, a ridge and a raised band on the wall
  const grooves = PHONE ? [] : [-.52, -.02, .48].flatMap((g) => [[g * hw - .011, r], [g * hw - .006, r - .011], [g * hw + .006, r - .011], [g * hw + .011, r]]), sh = r - (rough ? .02 : .012);
  const pts = [[-hw * .6, ri], [-hw, ri + .02], [-hw, r - .05], [-hw + .022, sh], [-hw + .04, r - .002], ...grooves, [hw - .04, r - .002], [hw - .02, sh], [hw - .004, r - .04], [hw + .002, r - .055], [hw + .003, ri + (r - ri) * .52], [hw - .002, ri + (r - ri) * .45], [hw + .001, ri + .024], [hw - .006, ri + .008]], m = pts.length;
  lathe('tyre', C.tyre, pts, seg, PHONE ? null : (j, i) => ((j === 3 || j === 4 || j === m - 7 || j === m - 8) && i % 4 < 2 ? (rough ? .016 : .009) : 0));
  // rim: rolled lip, barrel, and the disc turning behind the spokes
  const hub = hw - .03 - (K.dish || 0);
  lathe('rim', K.steel === undefined ? '#cfd4d8' : K.color, [[hw - .006, ri + .01], [hw + .004, ri + .004], [hw + .003, ri - .008], [hw - .014, ri - .014], [hw - .03, ri - .026]]);
  if (K.steel === undefined) {
    lathe('rim', '#33373b', [[hw - .03, ri - .026], [-hw * .5, ri - .034]]); lathe('trim', C.seal, [[-hw * .5, ri - .034], [-hw * .5, .03]], 20);
    const dx = hub - .06; lathe('rim', '#7f858a', [[dx - .02, ri * .8], [dx, ri * .8], [dx, ri * .62], [dx + .001, ri * .42]], PHONE ? 20 : 32); lathe('rim', '#4b4f53', [[dx + .001, ri * .42], [dx + .03, ri * .38], [dx + .03, .02]], 20);
    const twin = id === 'sedan', n = K.n;
    for (let k = 0; k < n; k++) for (const off of twin ? [-.07, .07] : [0]) {
      const a = k / n * Math.PI * 2, at = (rad, w, th, x, o) => { const b = a + o, c = Math.cos(b), s = Math.sin(b); return ring([x * side, c * rad, s * rad * side], [0, -s * w, c * w * side], [side * th, 0, 0], 4, PHONE ? 6 : 10); };
      G.loft('rim', K.color, [at(ri * .16, K.a * 1.15, .012, hub, 0), at(ri * .42, K.a * (twin ? .5 : .9), .013, hub + .006, off * .6), at(ri * .78, K.b * (twin ? .55 : 1), .013, hub + (hw - .03 - hub) * .7, off), at(ri - .012, K.b * (twin ? .75 : 1.25), .012, hw - .024, off)], false);
    }
    lathe('rim', K.color, [[hub - .01, ri * .3], [hub + .014, ri * .27], [hub + .018, ri * .15]], 24);
  } else {
    lathe('rim', K.color, [[hw - .03, ri - .026], [hw - .062, ri - .034], [hw - .07, ri * .74], [hw - .04, ri * .6], [hw - .036, ri * .4], [hw - .05, ri * .3], [hw - .05, .02]], PHONE ? 20 : 36);
    for (let k = 0; k < K.steel; k++) { const a = k / K.steel * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = ri * .72, X = hw - .064; const o = (kx, x) => ring([x * side, c * q, s * q * side], [0, -s * .016 * kx, c * .016 * kx * side], [0, c * .021 * kx, s * .021 * kx * side], 2, 10); const A = o(1.3, X - .004), B = o(1, X + .004), D = o(.03, X + .004); G.loft('rim', K.color, side > 0 ? [B, A].map((x) => [...x].reverse()).reverse() : [A, B], false); G.loft('trim', C.seal, side > 0 ? [B, D].map((x) => [...x].reverse()) : [B, D].map((x) => [...x].reverse()), false); }
    if (W.white) lathe('trim', '#efece2', [[hw + .004, r - .05], [hw + .006, r - .06], [hw + .006, ri + .04], [hw + .004, ri + .03]]);
    if (id === 'taxi' || id === 'classic') { lathe('rim', C.chrome, [[hw - .04, ri * .84], [hw - .022, ri * .8], [hw - .01, ri * .6], [hw - .004, ri * .5]], 32); lathe('trim', C.gold, [[hw - .004, ri * .5], [hw - .001, ri * .36]], 32); lathe('rim', C.chrome, [[hw - .001, ri * .36], [hw + .012, ri * .28], [hw + .02, ri * .12], [hw + .021, .004]], 32); }
  }
  const cx = K.steel === undefined ? hub + .016 : hw - .05;
  if (id !== 'taxi' && id !== 'classic') { lathe('rim', K.cap, [[cx, ri * .17], [cx + .016, ri * .155], [cx + .022, ri * .09], [cx + .023, .003]], 18); for (let k = 0; k < 5; k++) { const a = (k + .5) / 5 * Math.PI * 2, q = ri * .235, o = (kk, x) => ring([x * side, Math.cos(a) * q, Math.sin(a) * q * side], [0, .009 * kk, 0], [0, 0, .009 * kk * side], 2, 6); G.loft('rim', '#8b9095', [o(1, cx - .006), o(.85, cx + .008)]); } }
  return G.finish();
}
// the caliper stays put while the wheel turns; only seen through open spokes
function brakeParts(id, side) {
  const W = SHAPE[id].wheel, K = RIMS[id]; if (K.steel !== undefined) return {};
  const G = bag(), ri = W.r * (S_TALL.has(id) ? .62 : .69), x = W.w / 2 - .03 - K.dish - .06, sec = (a, k) => { const c = Math.cos(a), s = Math.sin(a), q = ri * .68; return ring([(x + .004) * side, s * q, -c * q], [0, s * ri * .17 * k, -c * ri * .17 * k], [side * .03 * k, 0, 0], 5, 12); };
  const L = [-.5, -.42, 0, .42, .5].map((a, i) => sec(a, i % 4 ? 1 : .8)); G.loft('rim', K.cal, side > 0 ? L : L.map((r) => [...r].reverse())); return G.finish();
}

// drawn a little down the column from the group's origin, so the whole boss sits in view and clear of the dash
const HELM = {   // radius, grip thickness, grip colour, spoke angles, spoke style, boss
  lumen: [.165, .02, '#e6e2d8', [0, Math.PI], 'pad', '#d6d2c8'], undertow: [.15, .023, '#141517', [-.2, Math.PI + .2], 'pad', '#e06a1a'], petrel: [.175, .015, '#17181a', [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6], 'metal', '#111112'],
  wedge: [.16, .021, '#141517', [-.1, Math.PI + .1, -Math.PI / 2], 'pad', '#8f1f16'], hyper: [.155, .022, '#1a1f24', [-.25, Math.PI + .25], 'pad', '#1f9aa8'], gt: [.182, .013, '#7a4020', [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6], 'metal', '#111112'], rally: [.165, .02, '#1b1d20', [-.1, Math.PI + .1, -Math.PI / 2], 'pad', '#c22418'],
  roadster: [.182, .012, '#6b3a1c', [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6], 'metal', '#2a1a12'],
  desert: [.18, .021, '#1b1b18', [.1, Math.PI - .1, -Math.PI / 2], 'pad', '#c26a12'], classic: [.205, .011, '#f0e8d2', [0, Math.PI, -Math.PI / 2], 'metal', '#1f7a80'], truck: [.22, .013, '#17181a', [-.5, Math.PI + .5], 'pad', '#25292d'], bus: [.235, .014, '#17181a', [-.4, Math.PI + .4], 'pad', '#25292d'], medic: [.19, .016, '#17181a', [-.3, Math.PI + .3], 'pad', '#25292d'],
  sedan: [.168, .019, '#1c1d1f', [-.12, Math.PI + .12, -Math.PI / 2], 'pad', '#2b2d30'], van: [.2, .013, '#17181a', [-.5, Math.PI + .5], 'pad', '#25292d'], suv: [.176, .022, '#1b1c18', [.1, Math.PI - .1, -1.1, -2.04], 'pad', '#2f3329'],
  muscle: [.178, .014, '#6b3a18', [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6], 'metal', '#111112'], taxi: [.195, .011, '#efe6cf', [0, Math.PI], 'metal', '#e0a21c'], police: [.17, .021, '#0f1012', [-.2, Math.PI + .2, -Math.PI / 2 - .25, -Math.PI / 2 + .25], 'pad', '#17191d'], pickup: [.196, .013, '#2a1a10', [-.35, Math.PI + .35, -Math.PI / 2], 'metal', '#4a2f1c'],
};
Object.assign(LOOKS, {
  saloon: { head: [.17, .058, 4, .5, .25], tail: [.15, .065, 4, .3, .15], grille: [.34, .075, 5, 4] }, hatch: { head: [.13, .075, 3, .5, .4], tail: [.07, .13, 3, 0, 0], grille: [.3, .05, 5, 2] },
  ev: { head: [.19, .032, 5, .5, .3], tail: [.40, .02, 8, 0, 0], grille: [0, .05, 3, 0] }, lux: { head: [.17, .05, 6, .2, .05], tail: [.06, .16, 6, 0, 0], grille: [.46, .17, 7, 7] },
  minibus: { head: [.12, .09, 3.5, .3, .15], tail: [.05, .18, 5, 0, 0], grille: [.34, .05, 5, 2] }, school: { head: [.1, .1, 2.2, 0, 0], tail: [.085, .085, 2, 0, 0], grille: [.42, .2, 5, 7] },
  parcel: { head: [.1, .1, 2.4, 0, 0], tail: [.05, .14, 5, 0, 0], grille: [.5, .12, 6, 5] }, fire: { head: [.14, .09, 6, 0, 0], tail: [.1, .05, 6, 0, 0], grille: [.4, .17, 6, 5] }, lorry: { head: [.1, .1, 2, 0, 0], tail: [.1, .05, 6, 0, 0], grille: [.5, .2, 6, 6] } });
Object.assign(BUMP, { lux: ['paint', C.white, .045, .0, .26], cab: ['trim', C.dark, .05, .04, .22], school: ['trim', C.seal, .07, -.04, .24], fire: ['rim', C.chrome, .1, -.06, .24], lorry: ['trim', '#c9a21c', .07, -.04, .22] });
Object.assign(CABIN, { lux: { like: 'sedan', dash: 'soft', top: '#3a2418', face: '#6b4426', door: '#c9ad85', seat: '#d6bd95', bolster: '#8a6440', dials: 'modern', accent: '#c9b07a', floor: .46 }, ev: { like: 'sedan', dash: 'soft', top: '#1d1f22', face: '#d9d6cd', door: '#e2dfd6', seat: '#e6e3da', bolster: '#c9c5b9', dials: 'modern', accent: '#9aa0a6' },
  cab: { like: 'taxi', dash: 'flat', top: '#17181a', face: '#232528', door: '#3a3c3f', seat: '#1f2a3a', bolster: '#14181d', dials: 'modern', accent: '#8b9095' }, hatch: { dash: 'soft', top: '#232528', face: '#4a4d51', door: '#5d6064', seat: '#4a4f57', bolster: '#33373d', dials: 'modern', accent: '#9aa0a6' },
  minibus: { like: 'van', dash: 'flat', top: '#2d3236', face: '#4b5259', door: '#7a8187', seat: '#7a2f2a', bolster: '#4f1e1b', dials: 'modern', accent: '#e2a52c', rows: true, floor: .7, dashY: 1.5 }, school: { like: 'van', dash: 'flat', top: '#23272b', face: '#3b4147', door: '#a9a79c', seat: '#3b5a45', bolster: '#274031', dials: 'modern', accent: '#e2a52c', rows: true, floor: .92, dashY: 1.7 } });
Object.assign(RIMS, { lux: { n: 10, a: .024, b: .03, dish: .02, color: '#c9ced3', cap: '#17191c', cal: '#8a8e93' }, ev: { n: 5, a: .055, b: .075, dish: .01, color: '#8d9297', cap: '#17191c', cal: '#8a8e93' }, hatch: { steel: 8, color: '#a7adb3', cap: C.chrome, cal: '#6b6f74' }, saloon: { n: 7, a: .03, b: .034, dish: .014, color: '#b9bec3', cap: '#26292c', cal: '#7d8186' }, cab: { steel: 8, color: '#a7adb3', cap: '#3a3d40', cal: '#6b6f74' }, minibus: { steel: 8, color: '#b4bac0', cap: C.chrome, cal: '#6b6f74' }, school: { steel: 10, color: '#17181a', cap: '#3a3d40', cal: '#6b6f74' }, parcel: { steel: 8, color: '#d3d5d6', cap: '#3a3d40', cal: '#6b6f74' }, lorry: { steel: 8, color: '#b3261a', cap: '#e2a52c', cal: '#6b6f74' } });
for (const id in SHAPE) { const k = SHAPE[id].like; if (k) for (const T of [LOOKS, BUMP, CABIN, RIMS, HELM]) T[id] ||= T === CABIN ? { ...T[k], like: T[k].like || k } : T[k]; if (/^(school|parcel|minibus|cab|hatch)$/.test(id)) S_TALL.add(id); }
function steerParts(id) {
  const G = bag(), at = .2, seg = PHONE ? 18 : 40, sides = PHONE ? 6 : 10, [R, t, grip, spokes, kind, boss] = HELM[id], metal = kind === 'metal';
  G.tube('trim', grip, Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * Math.PI * 2; return [Math.cos(a) * R, Math.sin(a) * R, at]; }), t, sides);
  for (const a of spokes) {
    const c = Math.cos(a), s = Math.sin(a), r = (d, w, h) => ring([c * d, s * d, at + .008], [-s * w, c * w, 0], [0, 0, h], 3, 10);
    G.loft(metal ? 'rim' : 'trim', metal ? C.chrome : C.liner, metal ? [r(.03, .02, .004), r(R * .6, .013, .004), r(R - .002, .017, .004)] : [r(.045, .034, .014), r(.11, .021, .011), r(R - .006, .026, .012)]);
    if (metal && (id === 'muscle' || id === 'gt')) for (const k of [.42, .58, .74]) G.loft('trim', C.seal, [ring([c * R * k, s * R * k, at + .0032], [.0055, 0, 0], [0, -.0055, 0], 2, 10), ring([c * R * k, s * R * k, at + .0028], [.0002, 0, 0], [0, -.0002, 0], 2, 10)], false);
    if (!metal) G.tube('rim', C.rim, [[c * .065, s * .065, at - .006], [c * .125, s * .125, at - .004]], .006, 5);
  }
  const k = metal ? [.03, .046, .04] : [.05, .072, .066], hub = (z, a, b) => ring([0, -.004, z], [a, 0, 0], [0, b, 0], metal ? 2 : 3.2, PHONE ? 16 : 24);
  G.loft('trim', boss, [hub(at - .024, k[0], metal ? k[0] : .034), hub(at - .012, k[1], metal ? k[1] : .052), hub(at + .03, k[2], metal ? k[2] : .048)]);
  G.tube('rim', C.chrome, ring([0, -.004, at - .026], [.02, 0, 0], [0, .02, 0], 2, 16), .0035, 5);
  if (id === 'taxi' || id === 'pickup') G.tube('rim', C.chrome, Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * Math.PI * 2; return [Math.cos(a) * R * .62, Math.sin(a) * R * .62, at + .006]; }), .004, 5);   // horn ring
  G.tube('trim', C.dark, [[0, 0, at + .02], [0, 0, at + .09]], .035, 8);
  return G.finish();
}

/* ------------------------------------------------------------ the fleet */
// wheels stand flush with the skin of their arches, whatever was done to the body
for (const id in SHAPE) { const S = SHAPE[id], W = S.wheel, F = profile(S), at = (z, r) => F.section(z).side(r * 2 + .06) - W.w / 2 - .004; W.x = Math.min(at(W.f, W.r), at(W.b, W.rb || W.r)); }
const wingGeo = (id) => { const G = bag(); wingInto(G, SHAPE[id].kit.active, ring); return G.finish(); };
const make = (id) => (level = 'near') => {
  if (level === 'player') return full(id, shape(id, 'player'));
  if (level !== 'caster') return { geo: shape(id, level.replace('+', ''), level.endsWith('+')) };
  const g = shape(id, 'far'); return { geo: g };
};
const full = (id, geo) => ({ geo, wheel: [wheelParts(id, 1), wheelParts(id, -1), ...(SHAPE[id].wheel.rb ? [wheelParts(id, 1, true), wheelParts(id, -1, true)] : [])], wing: SHAPE[id].kit.active ? wingGeo(id) : null, wingAt: SHAPE[id].kit.active, brake: [brakeParts(id, 1), brakeParts(id, -1)], steer: steerParts(id), steerR: HELM[id][0], needle: NEEDLE[id] });
// the same in small steps, without the engine nobody sees: what closecars.js packs for the cars round you
const kerbside = (id) => function* () { const geo = yield* shapeSteps(id, 'player', 'kerb'); return full(id, geo); };
const car = (id, name, cls, value, seats, size, tune) => ({ name, cls, value, seats, size: { x: size[0], y: size[1], z: size[2] }, tune, open: !!SHAPE[id]?.open, toe: SHAPE[id] ? toeOf(id) : undefined, wheels: SHAPE[id]?.wheel, eye: SHAPE[id] ? eyeFor(id) : null, build: SHAPE[id] ? make(id) : () => null, steps: SHAPE[id] ? kerbside(id) : null });
const two = (id, name, cls, value, seats) => ({ name, cls, value, seats, bike: true, size: { x: BIKE[id].wid, y: BIKE[id].tall, z: BIKE[id].len }, wheels: { f: BIKE[id].front, b: BIKE[id].rear, r: BIKE[id].r, x: .2, w: .12 }, eye: BIKE[id].eye, build: (l) => buildBike(id)(l) });
// tune: mass kg, power and grip and steer as a share of the coupe's, top speed m/s; cg height, rear tyre share, spring stiffness
export const FLEET = {      // the ones marked late below are only built when the first of them stands somewhere
  coupe: car('coupe', 'Solano GT', 'sports', 42000, 2, [2.0, 1.24, 4.6], { mass: 1420, power: 1, grip: 1, top: 69.6, steer: 1, cg: .44, rear: 1, spring: 1 }),
  sedan: car('sedan', 'Marlin', 'sports saloon', 26000, 4, [1.92, 1.37, 4.68], { mass: 1500, power: .6, grip: .93, top: 54, steer: 1, cg: .5, rear: 1, spring: .9 }),
  van: car('van', 'Hauler', 'van', 14000, 2, [2.02, 2.1, 5.08], { mass: 2350, power: .62, grip: .8, top: 40, steer: .84, cg: .74, rear: 1.02, spring: .85 }),
  suv: car('suv', 'Ridgeback', 'off-road', 29000, 5, [2.08, 1.75, 4.72], { mass: 2150, power: .84, grip: .87, top: 50, steer: .92, cg: .66, rear: 1, spring: .8 }),
  muscle: car('muscle', 'Brawler 440', 'muscle', 34000, 2, [2.16, 1.27, 4.94], { mass: 1620, power: 1.22, grip: .97, top: 66, steer: .95, cg: .46, rear: .93, spring: .95 }),
  taxi: car('taxi', 'City cab', 'taxi', 13000, 5, [1.9, 1.78, 4.56], { mass: 1650, power: .5, grip: .9, top: 46, steer: 1.12, cg: .6, rear: 1, spring: .75 }),
  police: car('police', 'Interceptor', 'police', 30000, 4, [2.08, 1.54, 5.0], { mass: 1780, power: .8, grip: .98, top: 64, steer: 1.03, cg: .48, rear: 1.02, spring: 1.15 }),
  pickup: car('pickup', 'Drover', 'pickup', 22000, 2, [2.1, 1.7, 5.4], { mass: 2050, power: .74, grip: .83, top: 47, steer: .88, cg: .68, rear: .96, spring: 1.05 }),
  wedge: car('wedge', 'Stiletto', 'supercar', 118000, 2, [2.06, 1.09, 4.4], { mass: 1380 }), hyper: car('hyper', 'Tempest R', 'hypercar', 260000, 2, [2.08, 1.14, 4.6], { mass: 1290 }),
  roadster: car('roadster', 'Marisol', 'convertible', 54000, 2, [2.0, 1.29, 4.44], { mass: 1290 }),
  gt: car('gt', 'Corsair', 'grand tourer', 86000, 2, [2.0, 1.26, 4.8], { mass: 1560 }), rally: car('rally', 'Gravel Fox', 'rally hatch', 47000, 2, [2.02, 1.5, 4.0], { mass: 1260 }),
  desert: car('desert', 'Dune Baron', 'desert truck', 64000, 2, [2.24, 2.06, 5.0], { mass: 2300 }), classic: car('classic', 'Calypso', 'custom classic', 58000, 3, [2.02, 1.3, 5.3], { mass: 1780 }),
  lumen: car('lumen', 'Lumen E', 'electric supercar', 164000, 2, [2.06, 1.18, 4.42], { mass: 1890 }), undertow: car('undertow', 'Undertow', 'track supercar', 228000, 2, [2.1, 1.25, 4.56], { mass: 1120 }), petrel: car('petrel', 'Petrel', 'light sports car', 31000, 2, [1.9, 1.26, 3.88], { mass: 1180 }),
  truck: car('truck', 'Packhorse', 'lorry', 38000, 2, [2.3, 2.9, 6.5], { mass: 5200 }), bus: car('bus', 'Shoreliner', 'bus', 72000, 12, [2.5, 3.06, 8.9], { mass: 8800 }), medic: car('medic', 'Medic 7', 'ambulance', 52000, 2, [2.12, 2.66, 5.7], { mass: 3300 }),
  saloon: car('saloon', 'Heron', 'family saloon', 18000, 4, [1.88, 1.49, 4.66], { mass: 1420 }), hatch: car('hatch', 'Sparrow', 'small hatchback', 9000, 4, [1.76, 1.54, 3.74], { mass: 980 }), ev: car('ev', 'Volta', 'electric saloon', 46000, 4, [1.98, 1.46, 4.66], { mass: 1900 }), lux: car('lux', 'Majlis', 'luxury off-roader', 98000, 4, [2.08, 1.88, 4.98], { mass: 2450 }),
  cab: car('cab', 'Hackney', 'taxi', 32000, 5, [1.92, 2.0, 4.62], { mass: 1850 }), nycab: car('nycab', 'Avenue cab', 'taxi', 19000, 4, [1.88, 1.69, 4.66], { mass: 1480 }), hkcab: car('hkcab', 'Harbour taxi', 'taxi', 19000, 4, [1.88, 1.69, 4.66], { mass: 1480 }), sgcab: car('sgcab', 'Marina taxi', 'taxi', 19000, 4, [1.88, 1.69, 4.66], { mass: 1480 }), dxbcab: car('dxbcab', 'Creek taxi', 'taxi', 19000, 4, [1.88, 1.69, 4.66], { mass: 1480 }),
  minibus: car('minibus', 'Hopper', 'minibus', 34000, 10, [2.06, 2.64, 6.9], { mass: 3900 }), school: car('school', 'First Bell', 'school bus', 58000, 12, [2.46, 3.1, 9.2], { mass: 8200 }), parcel: car('parcel', 'Doorstep', 'delivery van', 27000, 2, [2.16, 2.76, 5.56], { mass: 3100 }), fire: car('fire', 'Engine 9', 'fire engine', 190000, 2, [2.3, 2.9, 6.6], { mass: 9200 }), lorry: car('lorry', 'Rani', 'painted lorry', 24000, 2, [2.3, 2.6, 6.5], { mass: 5600 }),
  ...Object.fromEntries(Object.keys(ODD).map((id) => { const O = ODD[id]; return [id, { name: O.name, cls: O.cls, value: O.value, seats: O.seats, size: { x: O.size[0], y: O.size[1], z: O.size[2] }, tune: { mass: O.mass }, wheels: O.wheels, eye: O.eye, odd: O, open: !!O.open, build: (l) => buildOdd(id)(l) }]; })),
  moto: two('moto', 'Sandpiper 650', 'motorbike', 9500, 1), scooter: two('scooter', 'Clementine scooter', 'scooter', 2400, 1), bicycle: two('bicycle', 'Boardwalk bicycle', 'bicycle', 300, 1),
};
for (const id of ['lumen', 'undertow', 'petrel', 'squall', 'rick', 'decker', ...Object.keys(SHAPE).filter((k) => SHAPE[k].like)]) FLEET[id].late = true;
/** whose handling, sound and seats a city car borrows */
export const KIN = { saloon: 'sedan', hatch: 'sedan', ev: 'sedan', lux: 'suv', cab: 'taxi', nycab: 'taxi', hkcab: 'taxi', sgcab: 'taxi', dxbcab: 'taxi', minibus: 'van', school: 'bus', parcel: 'van', fire: 'truck', lorry: 'truck' };

/* ------------------------------------------------------------ materials */
// pictures for the licensed coupe: its instrument screen and a plate. corners: bottom left, bottom right, top left, top right as the reader sees them
export function coupePicture(cell, a, b, c, d) { const G = bag(); G.decal('decal', cell, [[a, b], [c, d]]); return G.finish().decal; }
export const PAINT_KEY = 'Paint 1 fleet';
// What makes a car look parked outdoors by the sea instead of fresh from a shop: a lacquer that is not optically flat, road dust that thickens
// towards the sills, a film of salt dust on level panels, and older coats that have lost their shine on top. All in car space, no textures.
const NOISE = `
float h31( vec3 p ) { p = fract( p * vec3( .1031, .1030, .0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float n31( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( mix( h31( i ), h31( i + vec3( 1, 0, 0 ) ), f.x ), mix( h31( i + vec3( 0, 1, 0 ) ), h31( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( h31( i + vec3( 0, 0, 1 ) ), h31( i + vec3( 1, 0, 1 ) ), f.x ), mix( h31( i + vec3( 0, 1, 1 ) ), h31( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;
// kind: painted 0..1, glazed 0..1, tyre 0..1 and age 0..1 as GLSL expressions
// grime: 0 washed .. 1 filthy. It climbs from the sills, lies on level panels and is thickest behind the wheels
function weather(s, { paint = '1.', glazed = '0.', rubber = '0.', age = '0.', dust = 1, grime = '.35' }) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;\nvarying float vUp;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position; vUp = normal.y;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vCar;\nvarying float vUp;\n${NOISE}`)
    .replace('#include <roughnessmap_fragment>', `
      float isPaint = ${paint}, isGlass = ${glazed}, isTyre = ${rubber}, age = ${age}, far = clamp( length( vViewPosition ) / 26., 0., 1. );
      float mottled = far < 1. ? mix( n31( vCar * 7. ) * .6 + n31( vCar * 31. ) * .4, .5, far ) : .5;
      float low = smoothstep( .78, .12, vCar.y + ( mottled - .5 ) * .5 ), flatTop = smoothstep( .55, .98, vUp );
      float dust = clamp( low * .62 + flatTop * ( .1 + .22 * age ) * ( .5 + mottled ), 0., .8 ) * ${dust.toFixed(2)} * ( isGlass > .5 ? .3 : isTyre > .5 ? .4 : 1. );
      float grime = ${grime}, mud = 0.; if ( grime > .02 ) { mud = smoothstep( .1 + grime * 1.05, .1, vCar.y + ( mottled - .5 ) * .75 ) * .95 + ( flatTop * .4 + .12 ) * grime * smoothstep( .3, .8, mottled + grime * .3 ); mud = clamp( mud * min( 1., grime * 1.7 ), 0., .93 ) * ( isGlass > .5 ? .35 : 1. ); }
      dust = max( dust * ( .35 + .65 * min( 1., grime * 3. ) ), mud );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .37, .29, .2 ) * ( isTyre > .5 ? .5 : .85 ), dust );
      #include <roughnessmap_fragment>
      roughnessFactor = mix( roughnessFactor, .95, dust );`)
    .replace('#include <clearcoat_normal_fragment_begin>', `#ifdef USE_CLEARCOAT
      { // metallic coats darken as they turn away, which is what gives a curved panel its depth
        float facing = abs( dot( normal, normalize( vViewPosition ) ) ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * mix( vec3( .42 ), vec3( 1. ), facing * facing ) * .9, isPaint * ( 1. - dust ) );
      }
      { // metal flake: each speck under the lacquer leans its own way. Fades out before the specks get smaller than a pixel
        vec3 cell = vCar * 520.; float speck = isPaint * smoothstep( 1.1, .25, length( fwidth( cell ) ) ); if ( speck > 0. ) { cell = floor( cell ); normal = normalize( normal + ( vec3( h31( cell ), h31( cell + 17.3 ), h31( cell + 41.9 ) ) - .5 ) * .5 * speck ); }
      }
      #endif
      #include <clearcoat_normal_fragment_begin>
      #ifdef USE_CLEARCOAT
      if ( far < 1. && isTyre < .5 ) {                                       // orange peel close up, slow panel waves further off
        vec3 q = vCar * 9.; float e = .12, w0 = n31( q ); vec3 wave = vec3( n31( q + vec3( e, 0, 0 ) ), n31( q + vec3( 0, e, 0 ) ), n31( q + vec3( 0, 0, e ) ) ) - w0;
        q = vCar * 210.; e = .35; w0 = n31( q ); vec3 peel = vec3( n31( q + vec3( e, 0, 0 ) ), n31( q + vec3( 0, e, 0 ) ), n31( q + vec3( 0, 0, e ) ) ) - w0;
        clearcoatNormal = normalize( clearcoatNormal + wave * .11 * ( 1. - far ) + peel * .05 * smoothstep( .3, .02, far ) );
      }
      #endif`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular ) && defined( USE_CLEARCOAT )
      { // the sky picture knows no street: what would mirror the houses and the road is dimmed, which draws the dark band along a car's flank
        vec3 r = inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix );
        float ragged = ( n31( vec3( atan( r.x, r.z ) * 5., 2., 1. ) ) - .5 ) * .22, open = smoothstep( .1, .3, r.y + ragged );
        vec3 street = mix( vec3( .3, .27, .24 ), vec3( .16, .15, .15 ), smoothstep( .02, -.12, r.y ) );
        clearcoatRadiance *= mix( street, vec3( 1. ), open ); radiance *= mix( street + .25, vec3( 1. ), open );
      }
      #endif`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
      material.clearcoat *= clamp( isPaint * ( 1. - age * flatTop * .5 ) + isGlass * .35, 0., 1. ) * ( 1. - dust );
      material.clearcoatRoughness = clamp( material.clearcoatRoughness + .02 + dust * .4 + age * .06, .03, .9 );
      #endif
      if ( isGlass > .5 ) material.specularColor = material.specularColorBlended = vec3( .065, .07, .075 ) * ( 1. - dust );`);      // tinted glass against a dark cabin mirrors the sky more than bare glass would
}
function plateMaterial(m) { m.onBeforeCompile = (s) => { s.uniforms.uPlate = plateNow; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uPlate;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv += uPlate.xy; if ( position.z < 0. ) vMapUv.x += uPlate.z;'); }; m.customProgramCacheKey = () => 'number-plate'; return m; }
export function playerMaterials(glass) {
  const std = (o) => new THREE.MeshStandardMaterial(o), paint = paintMaterial('#c23418');
  const grime = { value: .15 }; paint.onBeforeCompile = (s) => { weather(s, { dust: .34, grime: 'uGrime' }); s.uniforms.uGrime = grime; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGrime;'); }; paint.customProgramCacheKey = () => 'fleet-paint';
  const livery = paintMaterial('#ffffff'); livery.vertexColors = true; livery.metalness = .12; livery.onBeforeCompile = paint.onBeforeCompile; livery.customProgramCacheKey = () => 'fleet-paint';
  const rubber = std({ vertexColors: true, roughness: .94 }), atlas = drawAtlas();
  return {
    grime, paint, glass, trim: std({ vertexColors: true, roughness: .7, metalness: .02 }), rim: std({ vertexColors: true, roughness: .24, metalness: .9 }), tyre: rubber, livery,
    plate: plateMaterial(std({ map: atlas, transparent: true, alphaTest: .3, roughness: .45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })), decal: std({ map: atlas, transparent: true, depthWrite: false, roughness: .5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), glow: std({ map: atlas, transparent: true, depthWrite: false, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: .85, roughness: .35 }),
    head: std({ color: '#c9d2da', emissive: '#ffe6c4', emissiveIntensity: .3, roughness: .08, metalness: .7 }), tail: std({ color: '#7a0c08', emissive: '#ff2010', emissiveIntensity: .25, roughness: .12 }),
    red: std({ color: '#70100a', emissive: '#ff1a10', emissiveIntensity: .15, roughness: .25 }), blue: std({ color: '#0a1a70', emissive: '#2050ff', emissiveIntensity: .15, roughness: .25 }),
    needle: new THREE.MeshBasicMaterial({ color: '#ff5a2a' }), broken: std({ color: '#1b1d20', roughness: .9, metalness: .2 }), under: std({ color: '#22252a', roughness: .8, side: THREE.BackSide }),
  };
}

// street cars are one draw each: paint, trim, glass and lamps share one material, told apart per vertex. parked: lamps off, older paint
// what is broken on one car, as a sum: side glass left 1, right 2, rear glass 4, windscreen 8, head lamps left 16, right 32, tail lamps 64, 128
export const HURT = { glassL: 1, glassR: 2, glassB: 4, glassF: 8, headL: 16, headR: 32, tailL: 64, tailR: 128 };
// close: 'body' or 'glass' of the version you see within a few metres (closecars.js): packed corners, turning wheels, lettering, glass you can look through
const CLOSE_VERTEX = `attribute vec4 part;\nattribute vec4 ride;\nattribute vec4 axle;\nattribute vec2 at;\nvarying vec2 vAt;\nvarying vec4 vMark;
vec3 turnX( vec3 v, float a ) { float s = sin( a ), c = cos( a ); return vec3( v.x, c * v.y - s * v.z, s * v.y + c * v.z ); }
vec3 turnY( vec3 v, float a ) { float s = sin( a ), c = cos( a ); return vec3( c * v.x + s * v.z, v.y, c * v.z - s * v.x ); }`;
export function streetMaterial({ parked = false, close = '' } = {}) {
  const m = paintMaterial('#ffffff'); m.vertexColors = true; if (close === 'glass') { m.transparent = true; m.depthWrite = false; } const atlas = { value: close ? drawAtlas() : null };
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf;\nattribute float hurt;\nvarying vec4 vSurf;\nvarying float vAge;\nvarying float vHurt;\nvarying vec2 vFace;')
      .replace('#include <color_vertex>', `#include <color_vertex>\nvSurf = surf * 2.; vHurt = hurt; vFace = normal.xz; vAge = ${parked ? 'fract( dot( vColor.rgb / max( color.rgb, vec3( .01 ) ), vec3( 37.7, 61.3, 89.1 ) ) )' : '.15'};\nif ( vSurf.x < .75 ) vColor.rgb = color.rgb;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSurf;\nvarying float vAge;\nvarying float vHurt;\nvarying vec2 vFace;\nbool harmed( float b ) { return mod( floor( ( vHurt + .5 ) / b ), 2. ) > .5; }');
    weather(s, { paint: 'step( .65, vSurf.x )', glazed: 'step( .4, vSurf.x ) * step( vSurf.x, .6 )', rubber: 'step( .2, vSurf.x ) * step( vSurf.x, .3 )', age: 'vAge * step( .75, vSurf.x )', dust: .62, grime: 'max( .25, fract( vHurt ) * 2.2 )' });
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `float roughnessFactor = vSurf.y, whole = 1.;
      if ( vHurt > .5 ) {
        float left = step( 0., vCar.x );
        if ( isGlass > .5 ) { bool side = abs( vFace.x ) > .62; float bit = side ? 2. - left : vFace.y > 0. ? 8. : 4.;
          if ( harmed( bit ) ) { if ( bit > 6. ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .5 ), smoothstep( .06, .0, abs( n31( vCar * vec3( 7., 7., 3. ) ) - .5 ) ) * .8 ); else if ( n31( vCar * 11. ) < .74 ) { diffuseColor.rgb = vec3( .008 ); roughnessFactor = 1.; whole = 0.; } } }
        else if ( vSurf.w > 1. && harmed( vSurf.w > 1.6 ? 32. - 16. * left : 128. - 64. * left ) ) { diffuseColor.rgb = vec3( .03 ) + .1 * step( .7, n31( vCar * 40. ) ); roughnessFactor = .8; whole = 0.; }
        isGlass *= whole;
      }`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.z * ( 1. - dust );')
      .replace('#include <emissivemap_fragment>', parked ? '' : 'totalEmissiveRadiance += vColor.rgb * vSurf.w * whole;');
    if (close) closeShader(s, atlas, close === 'glass');
  };
  m.customProgramCacheKey = () => 'street-car-' + parked + close;
  return m;
}
// part: 1 front wheel, 2 rear wheel, 3 somebody at the wheel · printed (1 a letter, 2 it glows) · number plate · how far out the wheel's pivot is, in centimetres
// ride: how far the wheels have rolled, how far they are turned, how clear the glass is, 1 if driven + 2 x which plate. axle: height and place of the front and the rear axle
function closeShader(s, atlas, glass) {
  const swap = (a, b) => { if (!s.vertexShader.includes(a)) console.warn('closeShader', a); s.vertexShader = s.vertexShader.replace(a, b); }, put = (a, b) => { if (!s.fragmentShader.includes(a)) console.warn('closeShader', a); s.fragmentShader = s.fragmentShader.replace(a, b); }; s.uniforms.uAtlas = atlas;
  swap('#include <common>', '#include <common>\n' + CLOSE_VERTEX);
  swap('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nfloat isWheel = step( .5, part.x ) * step( part.x, 2.5 ), isRear = step( 1.5, part.x ); if ( isWheel > .5 ) { objectNormal = turnX( objectNormal, ride.x ); if ( isRear < .5 ) objectNormal = turnY( objectNormal, ride.y ); }`);
  swap('vCar = position;', `vCar = position * 8.; transformed = vCar; vAt = at; vMark = vec4( part.y, part.z, mod( ride.w, 2. ), ride.z );
    if ( isWheel > .5 ) { vec2 ax = isRear > .5 ? axle.zw : axle.xy; vec3 o = vec3( sign( position.x ) * part.w * .01, ax.x, ax.y ); transformed = turnX( transformed - o, ride.x ); if ( isRear < .5 ) transformed = turnY( transformed, ride.y ); transformed += o; }
    if ( part.x > 2.5 && mod( ride.w, 2. ) < .5 ) transformed = vec3( 0., .6, 0. );
    if ( part.z > .5 ) { float k = floor( ride.w * .5 ); vAt += vec2( mod( k, ${PLATE_GRID.cols}. ) * ${PLATE_GRID.du.toFixed(6)}, -floor( k / ${PLATE_GRID.cols}. ) * ${PLATE_GRID.dv.toFixed(6)} ); }`);
  put('#include <common>', '#include <common>\nuniform sampler2D uAtlas;\nvarying vec2 vAt;\nvarying vec4 vMark;');
  put('#include <color_fragment>', `#include <color_fragment>\nvec3 lit = vec3( 0. ); if ( vMark.x > .5 ) { vec4 ink = texture2D( uAtlas, vAt ); if ( ink.a < .45 ) discard; diffuseColor.rgb = ink.rgb; if ( vMark.x > 1.5 ) lit = ink.rgb * .35; }`);
  put('totalEmissiveRadiance += vColor.rgb * vSurf.w * whole;', 'totalEmissiveRadiance += vColor.rgb * vSurf.w * whole * mix( .06, .7, vMark.z ) + lit;');
  // the nearer you are the more you see of the cabin; flat against the view it still mirrors the sky
  if (glass) { put('diffuseColor.rgb = vec3( .008 ); roughnessFactor = 1.; whole = 0.;', 'discard;'); put('#include <opaque_fragment>', `float facing2 = 1. - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ); diffuseColor.a = mix( 1., .64 + .34 * facing2 * facing2 * facing2, vMark.w ); diffuseColor.a = max( diffuseColor.a, min( 1., dot( outgoingLight, vec3( .8 ) ) ) * .8 );\n#include <opaque_fragment>`); }
}
// a soft dark patch for under a car or a street object: unit square on the ground, scale it to the footprint. The edge fades, the middle is nearly black
export function contactShadow() {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = Math.abs(x / (n - 1) * 2 - 1), v = Math.abs(y / (n - 1) * 2 - 1), k = Math.max(0, 1 - (u ** 3 + v ** 3) ** (1 / 3)); d[(y * n + x) * 4 + 3] = 255 * Math.min(1, k * 2.1) ** 1.6; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return { geometry: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, .02, 0), material: new THREE.MeshBasicMaterial({ color: '#0b0908', map: t, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }) };
}
// surf = [painted 1 / glass .5 / tyre .25 / other 0, roughness, metalness, glow]
const SURF = { paint: [1, .36, .4, 0], livery: [.7, .32, .1, 0], glass: [.5, .07, 0, 0], tyre: [.25, .93, 0, 0], trim: [0, .68, .02, 0], rim: [0, .34, .85, 0], head: [0, .15, .2, 1.8], tail: [0, .25, .1, 1.4], red: [0, .25, .1, .25], blue: [0, .25, .1, .25], decal: [0, .5, 0, 0], glow: [0, .4, 0, 0], plate: [0, .45, 0, 0], needle: [0, .6, 0, 0] };
export const BYTES = Object.fromEntries(Object.entries(SURF).map(([k, v]) => [k, v.map((x) => Math.round(x * 127.5))]));      // as sent to the graphics card, in halves
const RUBBER = new THREE.Color(C.tyre);
// merge [kind, geometry, colour?] parts into one street geometry
export function streetGeometry(parts) {
  let nv = 0, ni = 0; for (const [, g] of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), surf = new Uint8Array(nv * 4), idx = new (nv < 65536 ? Uint16Array : Uint32Array)(ni), c = new THREE.Color();
  let v = 0, i = 0;
  for (const [kind, g, color] of parts) {
    const P = g.attributes.position, N = g.attributes.normal, K = g.attributes.color, s = BYTES[kind.split(/[_#]/)[0]], n = P.count; if (color) c.set(color);
    for (let k = 0; k < n; k++, v++) {
      pos.set([P.getX(k), P.getY(k), P.getZ(k)], v * 3); nor.set([N.getX(k), N.getY(k), N.getZ(k)], v * 3); surf.set(kind === 'trim' && K && Math.abs(K.getX(k) - RUBBER.r) + Math.abs(K.getY(k) - RUBBER.g) + Math.abs(K.getZ(k) - RUBBER.b) < 1e-4 ? BYTES.tyre : s, v * 4);
      col.set(color ? [c.r, c.g, c.b] : K ? [K.getX(k), K.getY(k), K.getZ(k)] : [1, 1, 1], v * 3);
    }
    const m = g.index ? g.index.count : n; for (let k = 0; k < m; k++) idx[i++] = v - n + (g.index ? g.index.getX(k) : k);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('surf', new THREE.BufferAttribute(surf, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  return smallNormals(g);
}
// near, mid and far street versions of any type (null: the one before it will do); the coupe comes from the loaded asset
export function streetLevels(id, model) {
  if (id !== 'coupe') return ['near', 'mid', 'far'].map((l) => { const [, name, mark] = /^(.*?)([-+#]?)$/.exec(id); return l === 'mid' && FLEET[name].bike ? null : streetGeometry(Object.entries(FLEET[name].build(l + mark).geo)); });      // a + means with somebody in the saddle
  return [model.near, null, model.far].map((parts) => parts && streetGeometry(parts.map(([m, g]) => {
    const k = m.name; if (/Paint 1/.test(k)) return ['paint', g, '#ffffff']; if (/Glass/.test(k)) return ['glass', g, C.glass]; if (/Rim1/.test(k)) return ['rim', g, C.rim];
    if (/Brake/.test(k)) return ['tail', g, C.tail]; if (/Head/.test(k)) return ['head', g, C.head]; return ['trim', g, C.dark];
  })));
}
/** the same in small steps, for a kind that is made while you play */
export function* streetSteps(id) {
  const who = id.endsWith('+') ? '+' : '', name = who ? id.slice(0, -1) : id, out = []; for (const l of ['near', 'mid', 'far']) { const geo = SHAPE[name] ? yield* shapeSteps(name, l, !!who) : FLEET[name].bike && l === 'mid' ? null : FLEET[name].build(l + who).geo; yield; out.push(geo && streetGeometry(Object.entries(geo))); yield; } return out;
}
export const triangles = (geo) => Object.values(geo).reduce((n, g) => n + g.index.count / 3, 0);
