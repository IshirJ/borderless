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
 roof: what stands on a flat one: tank (black drum), cedar (wooden tank on legs), head (stair house), chimney (stacks with pots), mansard (chance of a slate storey)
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
CHOOSE.midtown = CHOOSE.nyc;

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
