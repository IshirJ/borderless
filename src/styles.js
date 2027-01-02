// STYLES - the kinds of ordinary building that really stand in each city, as one table, and the choice of kind for a building. Nothing here draws:
// a kind names a wall style of facade.js, its material, its colours, and what metro.js, masonry.js and closekit.js add to it. No three.js, so node can test it.
// A city without an entry keeps the older, simpler choice (look() in masonry.js).

const fr = (v) => v - Math.floor(v);
/** the same number metro.js uses: same building, same answer, every time */
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------------------------------------------------------------- the table
 st: wall style of facade.js. 0 glass, 1 masonry, 2 ribbon, 3 balconies, 5 grid, 6 stone piers, 9 tall sashes, 10 cast-iron loft, 11 painted house with sunshades
 layer: 1 stucco, 2 aged render, 4 board concrete, 5 cut stone, 6 red brick, 7 pale brick.   fh: floor height (m).   c: wall colours.
 h2,h3,h4: what the wall shader reads from the seed (piers, floor bands, window size, trim); a test keeps only seeds that give the wanted wall.
 base: ground floor in another colour and material [colours, layer].   trim: colour of cornices and copings.   cornice: how far it stands out.
 roof: what stands on a flat one: tiles (a sloping rim of red tiles), crown (a stepped gable over the longest front, Art Deco and shop parades), tank (black drum), cedar (wooden tank on legs), head (stair house), chimney (stacks with pots), mansard (chance of a slate storey)
 escape: chance of iron fire escapes.   rail: iron railings along the pavement.   stoop, porch: at the front door.   balcony: chance a floor has one of its own ('solid' or 'iron') */
export const KINDS_OF_HOUSE = {
  /* London */
  georgian: { city: 'london', st: 9, layer: 7, fh: 3.4, c: ['#b39a6c', '#a88f63', '#bca676', '#9d8560'], h4: [0, .7], base: [['#e6e0d0'], 1], trim: '#d8d2c2', cornice: .16, rail: true, roof: { chimney: 1, mansard: .35 } },
  victorian: { city: 'london', st: 9, layer: 6, fh: 3.3, c: ['#8c4632', '#7b3c2c', '#99533a', '#a25f3f'], h3: [0, .6], h4: [.7, 1], trim: '#cbbfa6', cornice: .26, rail: true, roof: { chimney: 1, mansard: .75 } },
  stucco: { city: 'london', st: 9, layer: 1, fh: 3.6, c: ['#ece7da', '#e4ddcb', '#f0ece2', '#ddd6c6'], h4: [0, .7], base: [['#dcd5c3'], 5], trim: '#eeeade', cornice: .34, rail: true, porch: true, balcony: .45, balconyKind: 'iron', roof: { chimney: 1, mansard: .2 } },
  mansion: { city: 'london', st: 1, layer: 6, fh: 3.25, c: ['#94452f', '#863c2b', '#a14e36'], h2: [.46, 1], h3: [.31, .6], h4: [.5, 1], base: [['#d5ccb6', '#cbc2ad'], 5], trim: '#d9d1bd', cornice: .36, rail: true, balcony: .3, balconyKind: 'iron', roof: { chimney: 1, mansard: .4 } },
  council: { city: 'london', st: 3, layer: 6, fh: 2.75, c: ['#8f6a4a', '#7e5b42', '#a58a66', '#9a9488'], h3: [.83, 1], base: [['#6f6a62'], 4], trim: '#b8b4aa', cornice: 0, roof: { head: 1 } },
  officestone: { city: 'london', st: 6, layer: 5, fh: 3.8, c: ['#d3cab5', '#c2b9a4', '#ddd5c2'], h3: [0, .5], base: [['#8f8a7e'], 5], trim: '#ded7c6', cornice: .45, roof: { head: 1 } },
  modern: { city: 'london', st: 2, layer: 7, fh: 3.2, c: ['#b9a57d', '#c9bda2', '#8f8b86', '#d8d6d0'], trim: '#6b6d70', cornice: 0, roof: { head: 1 } },
  /* New York */
  brownstone: { city: 'nyc', st: 1, layer: 5, fh: 3.5, c: ['#7a4a36', '#6b3f30', '#85543c', '#5f3a2e', '#8f6248'], h2: [0, .45], h3: [0, .3], h4: [.46, 1], trim: '#6e4634', cornice: .55, rail: true, stoop: true, roof: { head: 1 } },
  tenement: { city: 'nyc', st: 1, layer: 6, fh: 3.15, c: ['#93442f', '#7d3a2b', '#a25338', '#b07a52', '#6f3a2e'], h2: [0, .45], h3: [0, .3], base: [['#3a3f3a', '#b8ad97', '#5a2f28', '#2f3a48'], 1], trim: '#4c5048', cornice: .62, escape: .75, roof: { cedar: .25, head: 1 } },
  prewar: { city: 'nyc', st: 1, layer: 7, fh: 3.2, c: ['#c2a274', '#b08c62', '#cbb287', '#9c6a4c', '#d0bd98'], h2: [.46, 1], h3: [.61, 1], base: [['#c9c0aa', '#bcb29c'], 5], trim: '#d6cdb6', cornice: .5, escape: .1, roof: { cedar: .65, head: 1 } },
  loft: { city: 'nyc', st: 10, layer: 1, fh: 4.1, c: ['#e2dccb', '#d5cdb9', '#c3c6bd', '#a9876a', '#8d9496', '#efeae0'], trim: '#ded8c8', cornice: .7, escape: .45, roof: { cedar: .4, head: 1 } },
  setback: { city: 'nyc', st: 6, layer: 5, fh: 3.5, c: ['#c7b394', '#b59f80', '#d2c2a4', '#a8876b'], h3: [.51, 1], base: [['#5e554a'], 5], trim: '#d4c6a8', cornice: .4, roof: { cedar: .5, head: 1 } },
  glasstower: { city: 'nyc', st: 0, layer: 1, fh: 3.9, c: ['#8fa3ad', '#6f858f', '#a9b6ba', '#4f6068', '#8a8f86'], trim: '#5c646a', cornice: 0, roof: { head: 1 } },
  /* Bangalore */
  house: { city: 'bangalore', st: 11, layer: 1, fh: 3.05, c: ['#e8c06a', '#dd8f7a', '#9cc3a0', '#8fb6d0', '#e9dcc0', '#d97a4a', '#c9a2c4', '#f0e9dc', '#b4d0c8', '#e6b0a0', '#d9c23e'], base: [['#8a4a36', '#6d6a64', '#a89378', '#7a5a46'], 5], trim: '#ece8dd', cornice: .14, balcony: .6, balconyKind: 'solid', roof: { tank: 1, head: 1, parapet: true } },
  apartment: { city: 'bangalore', st: 3, layer: 1, fh: 3.05, c: ['#ede4d2', '#e6d3b3', '#d9c7c0', '#cfd8d2', '#f2ede4', '#d99a72'], h3: [.52, 1], base: [['#9a5a40', '#7d776c', '#5f6a70'], 5], trim: '#c98a62', cornice: .18, roof: { tank: 3, head: 1 } },
  commercial: { city: 'bangalore', st: 2, layer: 1, fh: 3.3, c: ['#e7ded0', '#d9b48a', '#c4d0cc', '#e4c9b8', '#b9c3cf'], h3: [0, .4], trim: '#efeae0', cornice: .16, roof: { tank: 1, head: 1 } },
  techpark: { city: 'bangalore', st: 0, layer: 1, fh: 3.9, c: ['#7fa7b0', '#6a93a8', '#a8b7b4', '#5d8790'], h2: [.36, 1], h3: [.6, .8], h4: [0, .7], trim: '#d5d8d6', cornice: 0, roof: { head: 1 } },
  /* Midtown, beside what it shares with New York */
  deco: { city: 'nyc', st: 6, layer: 5, fh: 3.6, c: ['#cfc4ac', '#bdb29c', '#d8cdb4', '#a99a80', '#8f7a64'], h3: [0, .5], base: [['#3d3a36', '#5e554a'], 5], trim: '#ddd2ba', cornice: .3, roof: { head: 1 } },
  whitebrick: { city: 'nyc', st: 1, layer: 7, fh: 3.0, c: ['#dcd8cc', '#d2cfc4', '#e2dccd', '#c9c2b0'], h2: [0, .45], h3: [0, .3], h4: [0, .4], base: [['#6a6259', '#4a4d50'], 5], trim: '#bdb8ac', cornice: .14, roof: { cedar: .35, head: 1 } },
  blackglass: { city: 'nyc', st: 0, layer: 1, fh: 3.9, c: ['#2d343a', '#3a3f42', '#243038', '#4a4038'], trim: '#26282b', cornice: 0, roof: { head: 1 } },
  taxpayer: { city: 'nyc', st: 1, layer: 7, fh: 3.8, c: ['#b59c78', '#9a6a50', '#c9b999', '#8a8276'], h2: [0, .45], h3: [0, .3], trim: '#cfc6b0', cornice: .34, roof: { head: 1 } },
  /* Miami */
  condo: { city: 'miami', st: 3, layer: 1, fh: 3.1, c: ['#eeeae0', '#e8e4da', '#f0e6d6', '#dfe6e6', '#e9dccb'], h3: [.52, 1], base: [['#b9b2a4', '#8f9a9c'], 5], trim: '#f1efe8', cornice: 0, roof: { head: 1 } },
  bayglass: { city: 'miami', st: 0, layer: 1, fh: 3.8, c: ['#6fa2ab', '#5d93a6', '#84aeb2', '#557f92', '#9ab3b6'], h2: [.36, 1], trim: '#e4e6e4', cornice: 0, roof: { head: 1 } },
  ribbonwhite: { city: 'miami', st: 2, layer: 1, fh: 3.4, c: ['#eceae2', '#e6dccb', '#d9e0de', '#e9e4d4'], trim: '#f0eee6', cornice: .16, roof: { head: 1 } },
  garage: { st: 4, layer: 4, fh: 3.0, c: ['#b6b0a4', '#c4bfb2', '#a7a7a2', '#cfc6b4'], trim: '#ccc7ba', cornice: 0, roof: {} },
  /* Miami Beach */
  artdeco: { city: 'beach', st: 8, layer: 1, fh: 3.2, c: ['#f2ebdc', '#f1c3bb', '#b6dcd5', '#f3dc9e', '#e6cde2', '#c3dcec', '#f6f0e6', '#f0b49c', '#c6e3c0'], trim: '#f4f1e8', cornice: .2, roof: { head: 1, crown: true } },
  mimo: { city: 'beach', st: 2, layer: 1, fh: 3.05, c: ['#f1ede2', '#bfe0da', '#f3d9c2', '#dfe8ee', '#f4e4a8'], trim: '#f4f2ea', cornice: .14, roof: { head: 1 } },
  medrev: { city: 'beach', st: 7, layer: 1, fh: 3.35, c: ['#e9d3a8', '#dfb48a', '#f0e6cf', '#d99a7c', '#ecdcc0'], base: [['#cdb795', '#b9a384'], 5], trim: '#e9dcc2', cornice: .16, roof: { tiles: true } },
  walkup: { city: 'beach', st: 7, layer: 1, fh: 3.0, c: ['#f3eee0', '#f0cdb4', '#cbe4dc', '#f4e3ae', '#dcd3e6', '#e4ece8'], trim: '#f2efe6', cornice: .18, balcony: .25, balconyKind: 'solid', roof: { head: 1 } },
  /* Los Angeles */
  bungalow: { city: 'la', st: 7, layer: 1, fh: 3.1, c: ['#d9cdb0', '#b9c4b2', '#c9d2d6', '#e3d3b4', '#b89c82', '#8f9e92', '#e8e4d8'], base: [['#8a6a54', '#7d7a72'], 5], trim: '#efe9da', cornice: .22, porch: true, roof: {} },
  spanish: { city: 'la', st: 7, layer: 1, fh: 3.3, c: ['#efe6d2', '#f2ecdf', '#e6d2ae', '#e0bd94', '#ead9bd'], trim: '#d9c8a8', cornice: .1, balcony: .2, balconyKind: 'iron', roof: { tiles: true } },
  dingbat: { city: 'la', st: 5, layer: 1, fh: 2.85, c: ['#e2d8c2', '#cfc3a8', '#d8c4b2', '#c3cbc4', '#eae3d2', '#b9aa94'], h3: [0, .5], base: [['#6d675e', '#8d8475'], 4], trim: '#f0ead8', cornice: .12, balcony: .3, balconyKind: 'solid', roof: {} },
  stripmall: { city: 'la', st: 7, layer: 1, fh: 4.2, c: ['#d8c6a4', '#c9a986', '#e3d8c2', '#c7b9a2', '#b98f74'], trim: '#a85a3c', cornice: .3, roof: { head: 1, crown: true } },
  beaux: { city: 'la', st: 1, layer: 5, fh: 3.7, c: ['#d6c6a4', '#c7b291', '#e0d4b8', '#a9805e', '#b9a488'], h2: [.46, 1], h3: [.31, .6], base: [['#6a5f50', '#8a8272'], 5], trim: '#e4d8be', cornice: .6, escape: .2, roof: { head: 1 } },
  /* every city has these; the colours are the city's own where given */
  mall: { st: 6, layer: 1, fh: 4.6, c: ['#d8d0c0', '#bfc4c4', '#c9a98a'], h3: [0, .5], trim: '#e4ded0', cornice: .3, roof: { head: 1 } },
  school: { st: 5, layer: 6, fh: 3.7, c: ['#a05a42', '#c9a874', '#d9cdb4'], trim: '#e0d8c4', cornice: .25, roof: {} },
  hospital: { st: 2, layer: 1, fh: 3.6, c: ['#e8e8e2', '#dfe4e2', '#e6ddcc'], h3: [0, .4], trim: '#cfd4d4', cornice: 0, roof: { head: 1 } },
  hall: { st: 6, layer: 5, fh: 4.4, c: ['#d6ccb4', '#c6bca6', '#dfd8c6'], h3: [0, .5], base: [['#9c9484'], 5], trim: '#e2dac6', cornice: .6, roof: {} },
};

/* ---------------------------------------------------------------- which kind: use, height, year, footprint */
// use, as metro.js has it: 1 home, 2 retail, 3 shed, 4 civic, 5 office, 0 unknown. area in square metres, 0 when not known (the full-size map)
const pick = (r, L) => { let s = 0; for (const [, w] of L) s += w; r *= s; for (const [v, w] of L) if ((r -= w) <= 0) return v; return L[L.length - 1][0]; };
const civic = (h, area, year, r) => (year && year < 1940) || r < .18 ? 'hall' : h > 17 ? (area > 900 || r < .6 ? 'hospital' : 'hall') : area > 600 || !area ? 'school' : 'hall';
const CHOOSE = {
  london({ h, year, use, area, r }) {
    if (use === 4) return civic(h, area, year, r);
    if (use === 2 && area > 2500 && h < 30) return 'mall';
    if (h > 45) return use === 1 && r < .3 ? 'council' : 'glasstower';
    if (year >= 1990) return h > 24 ? 'glasstower' : 'modern';
    if (year >= 1925 && use === 1 && h < 40) return r < .75 ? 'council' : 'mansion';
    if (year && year < 1840) return r < .7 ? 'georgian' : 'stucco';
    if (year >= 1840 && year < 1925 && h < 16) return r < .55 ? 'victorian' : 'stucco';
    if (use === 5) return h > 24 ? pick(r, [['officestone', 5], ['modern', 3], ['glasstower', 2]]) : pick(r, [['georgian', 3], ['officestone', 4], ['stucco', 2], ['modern', 1]]);
    if (h > 26) return pick(r, [['mansion', 4], ['officestone', 3], ['council', 2], ['modern', 1]]);
    if (h > 16) return pick(r, area && area < 180 ? [['georgian', 5], ['stucco', 2], ['victorian', 2]] : [['mansion', 5], ['georgian', 2], ['officestone', 2], ['council', 1]]);
    return pick(r, [['georgian', 42], ['victorian', 27], ['stucco', 21], ['council', area > 500 ? 14 : 3], ['modern', 5]]);
  },
  nyc({ h, year, use, area, r, id }) {
    const mid = id === 'midtown';
    if (use === 4) return civic(h, area, year, r);
    if (use === 2 && area > 3000 && h < 30) return 'mall';
    if (h > 75) return year && year < 1945 ? 'setback' : r < .68 ? 'glasstower' : 'setback';
    if (year >= 1970) return h > 30 ? 'glasstower' : r < .5 ? 'prewar' : 'glasstower';
    if (h > 34) return pick(r, [['prewar', 5], ['setback', 2], ['glasstower', 2], ['loft', mid ? 2 : 1]]);
    if (h > 24) return pick(r, [['prewar', 5], ['loft', 4], ['tenement', 1]]);
    if (use === 5 || use === 2) return pick(r, [['loft', 4], ['prewar', 3], ['tenement', 3]]);
    if (area > 450) return pick(r, [['loft', 4], ['prewar', 4], ['tenement', 2]]);
    if (h < 19 && area < 260) return pick(r, [['brownstone', mid ? 4 : 3], ['tenement', 5], ['loft', 1]]);
    return pick(r, [['tenement', 6], ['prewar', 2], ['loft', mid ? 1 : 2], ['brownstone', 1]]);
  },
  bangalore({ h, year, use, area, r }) {
    if (use === 4) return civic(h, area, year, r);
    if (use === 2 && area > 2200 && h < 30) return 'mall';
    if (h > 50) return use === 1 && r < .6 ? 'apartment' : 'techpark';
    if (use === 5) return h > 22 || area > 1200 ? pick(r, [['techpark', 6], ['commercial', 3]]) : pick(r, [['commercial', 7], ['house', 2], ['techpark', 1]]);
    if (h > 17 || area > 650) return pick(r, use === 1 ? [['apartment', 8], ['commercial', 1]] : [['apartment', 4], ['commercial', 4]]);
    return pick(r, use === 2 ? [['commercial', 5], ['house', 5]] : [['house', 88], ['commercial', 7], ['apartment', 5]]);
  },
};
CHOOSE.midtown = ({ h, year, use, area, r }) => {
  if (use === 4) return civic(h, area, year, r);
  if (use === 2 && area > 3000 && h > 9 && h < 30) return 'mall';
  if (h > 75) return year && year < 1945 ? 'deco' : pick(r, [['glasstower', 45], ['setback', 20], ['deco', 22], ['blackglass', 13]]);
  if (h > 34) return year >= 1970 ? pick(r, [['glasstower', 6], ['blackglass', 2], ['whitebrick', 2]]) : pick(r, use === 1 ? [['prewar', 4], ['whitebrick', 3], ['deco', 2], ['glasstower', 2]] : [['setback', 3], ['deco', 3], ['prewar', 2], ['glasstower', 2], ['loft', 1]]);
  if (h > 22) return pick(r, [['prewar', 4], ['loft', 4], ['whitebrick', use === 1 ? 3 : 1], ['tenement', 2]]);
  if (h < 10) return 'taxpayer';
  if (area < 260) return pick(r, [['brownstone', 5], ['tenement', 5], ['loft', 1]]);
  return pick(r, [['tenement', 4], ['loft', 4], ['prewar', 3]]);
};
CHOOSE.miami = ({ h, year, use, area, r }) => {
  if (use === 4) return civic(h, area, year, r);
  if (h < 10) return area > 2200 && use === 2 ? 'mall' : pick(r, [['walkup', 3], ['stripmall', 4], ['medrev', 2]]);
  if (h > 45) return use === 5 ? pick(r, [['bayglass', 7], ['ribbonwhite', 2], ['condo', 1]]) : pick(r, [['condo', 6], ['bayglass', 4]]);
  if (area > 900 && h < 28 && use !== 1 && r < .35) return 'garage';
  if (use === 1) return pick(r, [['condo', 6], ['walkup', h < 18 ? 3 : 0], ['ribbonwhite', 1]]);
  return pick(r, [['ribbonwhite', 4], ['condo', 2], ['bayglass', 2], ['medrev', h < 18 ? 1 : 0], ['stripmall', h < 18 ? 1 : 0]]);
};
CHOOSE.beach = ({ h, year, use, area, r }) => {
  if (use === 4) return civic(h, area, year, r);
  if (h > 38) return pick(r, [['condo', 7], ['bayglass', 3]]);
  if (use === 2 && area > 2500 && h < 20) return r < .5 ? 'garage' : 'mall';
  if (h > 24) return pick(r, [['condo', 5], ['mimo', 3], ['artdeco', 2]]);
  if (area && area < 130) return pick(r, [['walkup', 5], ['medrev', 3], ['artdeco', 2]]);
  return pick(r, [['artdeco', 50], ['medrev', 20], ['walkup', 18], ['mimo', 12]]);
};
CHOOSE.la = ({ h, year, use, area, r }) => {
  if (use === 4) return civic(h, area, year, r);
  if (h > 55) return year && year < 1945 ? 'beaux' : pick(r, [['glasstower', 7], ['blackglass', 1], ['ribbonwhite', 2]]);
  if (year && year < 1935 && h > 14) return pick(r, [['beaux', 7], ['loft', area > 600 ? 3 : 1]]);
  if (h > 30) return pick(r, [['ribbonwhite', 3], ['glasstower', 3], ['condo', use === 1 ? 4 : 1], ['beaux', 2]]);
  if (use === 2 && h < 9) return area > 2200 ? 'mall' : 'stripmall';
  if (use === 3 || (area > 1200 && h < 24 && r < .18)) return 'garage';
  if (h < 8) return area > 500 ? pick(r, [['stripmall', 5], ['loft', 2], ['spanish', 2]]) : use === 1 ? pick(r, [['bungalow', 5], ['spanish', 3], ['dingbat', 2]]) : pick(r, [['stripmall', 4], ['spanish', 3], ['bungalow', 2]]);
  if (h < 15) return use === 1 ? pick(r, [['dingbat', 4], ['spanish', 4], ['walkup', 2]]) : pick(r, [['spanish', 2], ['loft', 3], ['beaux', year < 1960 ? 3 : 1], ['stripmall', 2]]);
  return pick(r, [['loft', 3], ['beaux', 2], ['ribbonwhite', 2], ['condo', use === 1 ? 3 : 1]]);
};

/** seeds whose wall is what the kind wants, worked out once */
const SEEDS = new Map();
function seedsOf(k) {
  let L = SEEDS.get(k); if (L) return L; L = []; const ok = (v, range) => !range || (v >= range[0] && v <= range[1]);
  for (let n = 0; n < 256; n++) { const s = n / 256; if (ok(fr(s * 7.31), k.h2) && ok(fr(s * 13.7), k.h3) && ok(fr(s * 23.1), k.h4)) L.push(s); }
  if (!L.length) L = [.37]; SEEDS.set(k, L); return L;
}

const CELL = 46;
/** THE ONE FUNCTION: id of the city, what is known of a building ({ h, H, year, use, area, levels, mat, x, z }), and its number.
 *  -> { name, kind, st, layer, fh, col: '#rrggbb', seed, base: { col, layer } | null }, or null where the city has no table yet.
 *  mat: 1 glass, 2 brick, 3 stone, 5 panels, when the map says. x, z (metres) let neighbours agree, as terraces do; leave them out where not known. */
export function dress(id, f, n) {
  const choose = CHOOSE[id]; if (!choose || f.use === 3) return null;
  const near = f.x !== undefined && hash(n, 71) < .68, r = near ? hash(Math.floor(f.x / CELL) * 1.31 + 7, Math.floor(f.z / CELL) * 2.17 + 3) : hash(n, 3);
  let name = choose({ ...f, area: f.area || 0, r, id });
  if (f.mat === 1) name = id === 'bangalore' ? 'techpark' : 'glasstower';
  const k = KINDS_OF_HOUSE[name], mapped = f.mat === 2 || f.mat === 3, layer = f.mat === 2 && k.st !== 0 ? (k.layer === 7 ? 7 : 6) : f.mat === 3 && k.st !== 0 ? 5 : k.layer;
  const S = seedsOf(k), seed = S[Math.floor(hash(n, 17) * S.length)], col = k.c[Math.floor((near ? fr(r * 13.7 + hash(n, 9) * .45) : hash(n, 9)) * k.c.length)];
  // floor height: the counted floors where they make sense, else the kind's own
  const H = f.H, gh = f.lo > 1 || H <= 9 ? 0 : 4.6,      // a part that does not touch the ground has no tall ground floor
     room = H - gh - .55; let fh = f.levels > 1 ? room / Math.max(1, f.levels - (gh ? 1 : 0)) : 0; if (fh < 2.5 || fh > 5.4) fh = room / Math.max(1, Math.round(room / k.fh)); fh = Math.min(5.6, Math.max(2.4, fh)) * .9985;
  const base = k.base && !mapped ? { col: k.base[0][Math.floor(hash(n, 29) * k.base[0].length)], layer: k.base[1] } : null;
  return { name, kind: k, st: k.st, layer, fh, col, seed, base };
}
