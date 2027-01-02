// PACKS - reads the houses of a real city from files on the device or the server instead of from the open map's online squares. The format is written down in docs/CITY-PACKS.md.
// Houses (c) OpenStreetMap contributors, Overture Maps Foundation and others (ODbL 1.0); every pack's index carries the full list. Made by tools/city-packs.mjs.
// Stands alone, without three.js or the page, so that a worker and node can use it too. A pack is a stranger's file: every length is checked before it is believed.

export const VERSION = 1, Z = 14, UNIT = 16384;      // UNIT: steps along one side of a square, 9 to 15 cm each
/** how the height is known */
export const KNOWN = ['estimated', 'derived', 'stated', 'measured'];
export const USES = ['unknown', 'home', 'retail', 'industry', 'civic', 'office', 'hotel', 'worship', 'health', 'school', 'transport', 'parking', 'hut', 'flats', 'roof', 'farm'];
/** the same in the five kinds the streamer knows (see USE in wideworker.js) */
export const USE5 = [0, 1, 2, 3, 4, 5, 5, 4, 4, 4, 3, 3, 3, 1, 3, 3];
export const ROOFS = ['unknown', 'flat', 'gabled', 'hipped', 'half-hipped', 'pyramidal', 'skillion', 'dome', 'round', 'gambrel', 'mansard', 'onion', 'cone', 'sawtooth', 'butterfly', 'saltbox'];
export const SOURCES = ['OpenStreetMap', 'Google Open Buildings', 'Microsoft ML Buildings', 'Esri Community Maps', 'East Asia buildings', 'other'];
export const GUEST = 4, PART = 8, COVERED = 16;
const COLUMNS = 15, MAX_HOUSES = 200000, MAX_TILE = 32e6, MAX_POINTS = 20000;
/** floors where nobody counted them */
export const floorsOf = (h, lo = 0) => Math.max(1, Math.min(200, Math.round((h - lo - .6) / 3.2)));
/** the number everything random about a house starts from: the same on both sides of a border, and the same every time */
export const seedOf = (X, Y) => { let h = Math.imul(X ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Y ^ 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h ^ h >>> 16) >>> 0; };

class Bytes {
  constructor(b) { this.b = b; this.i = 0; }
  num() { let r = 0, m = 1; for (let k = 0; k < 6; k++) { if (this.i >= this.b.length) throw new Error('pack: cut short'); const c = this.b[this.i++]; r += (c & 127) * m; if (c < 128) return r; m *= 128; } throw new Error('pack: number'); }
  zig() { const v = this.num(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  part(n) { if (n > this.b.length - this.i) throw new Error('pack: cut short'); return this.b.subarray(this.i, this.i += n); }
  get end() { return this.i >= this.b.length; }
}
/** the fourth corner of a right-angled house from two corners and its width */
export const across = (dx, dy, w) => { const L = Math.hypot(dx, dy) || 1; return [Math.round(-dy / L * w), Math.round(dx / L * w)]; };

/** one opened square -> houses. Each: rings (whole numbers in UNITs from the square's north-west corner, x y x y .., the outline first and turning right as seen on the map, then its yards),
 *  h and lo in metres, known, use, roof, floors, counted (someone counted the floors), year (0: not known), style, wall and top (0xrrggbb or -1), source, seed, guest, part, covered */
export function decode(raw, x, y) {
  const R = new Bytes(raw), n = R.num(); if (n > MAX_HOUSES) throw new Error('pack: too many houses'); const C = []; for (let k = 0; k < COLUMNS; k++) C.push(new Bytes(R.part(R.num()))); if (!R.end) throw new Error('pack: too long');
  const [kind, what, shape, sx, sy, ex, ey, wide, high, low, flo, year, style, wall, top] = C, out = new Array(n); let X = 0, Y = 0, all = 0; if (kind.b.length !== n || what.b.length !== n || style.b.length !== n) throw new Error('pack: columns');
  for (let i = 0; i < n; i++) {
    const k = kind.b[i], w = what.b[i], rings = []; X += sx.zig(); Y += sy.zig(); let m = shape.num();
    if (!m) { const dx = ex.zig(), dy = ey.zig(), [ax, ay] = across(dx, dy, wide.num()); rings.push([X, Y, X + dx, Y + dy, X + dx + ax, Y + dy + ay, X + ax, Y + ay]); }
    else { let px = X, py = Y; for (let first = true; ; first = false) { const c = m >> 1; if (c < 3 || c > MAX_POINTS || (all += c) > 4e6) throw new Error('pack: outline'); const r = new Array(c * 2); let j = 0; if (first) { r[0] = px; r[1] = py; j = 1; } for (; j < c; j++) { r[j * 2] = px += ex.zig(); r[j * 2 + 1] = py += ey.zig(); } rings.push(r); if (!(m & 1)) break; m = shape.num(); } }
    const h = high.num() / 10; out[i] = { rings, h, lo: 0, known: k & 3, use: w & 15, roof: w >> 4, floors: 0, counted: false, year: 0, style: style.b[i], wall: -1, top: -1, source: k >> 5, seed: seedOf(x * UNIT + X, y * UNIT + Y), guest: !!(k & GUEST), part: !!(k & PART), covered: !!(k & COVERED) };
  }
  const few = (c, put) => { let i = -1; while (!c.end) { i += c.num() + 1; if (i >= n) throw new Error('pack: house number'); put(out[i], c); } };
  few(low, (o, c) => { o.lo = c.num() / 10; }); few(flo, (o, c) => { o.floors = c.num(); o.counted = true; }); few(year, (o, c) => { o.year = 1700 + c.num(); }); few(wall, (o, c) => { const q = c.part(3); o.wall = q[0] << 16 | q[1] << 8 | q[2]; }); few(top, (o, c) => { const q = c.part(3); o.top = q[0] << 16 | q[1] << 8 | q[2]; });
  for (const o of out) if (!o.counted) o.floors = floorsOf(o.h, o.lo); return out;
}

/* ------------------------------------------------------------- the ground: streets, rails, water, land, runways, piers, names (docs/CITY-PACKS.md) */
export const EXT = 4096;     // steps along one side of a square, as in the online squares
const kinds = (layer, type, list) => list.split(' ').map((w) => { const [c, sub] = w.split(':'); return [layer, c, sub || '', type]; });
/** what a thing is: [layer, class, subclass, type: 1 point 2 line 3 area]. The number is the place in this list: only ever add at the end */
export const MAPKINDS = [...kinds('transportation', 2, 'motorway trunk primary secondary tertiary minor minor:living_street service path:pedestrian rail:rail rail:narrow_gauge rail:funicular transit:subway transit:light_rail transit:tram transit:monorail pier'), ...kinds('transportation', 3, 'pier'), ...kinds('aeroway', 2, 'runway taxiway'), ...kinds('water', 3, 'ocean lake river water'),
  ...kinds('landuse', 3, 'residential retail commercial industrial garages railway military school university college education kindergarten hospital stadium pitch cemetery playground zoo recreation_ground'), ...kinds('landcover', 3, 'grass wood farmland wetland sand'), ...kinds('poi', 1, 'poi'), ...kinds('place', 1, 'suburb neighbourhood quarter village town city hamlet borough')];
export const TUNNEL = 1, BRIDGE = 2, RAMP = 4, ONEWAY = 8, INTERMITTENT = 16, NAMED = 32, SUBBED = 64;
/** one opened square of the ground -> [{ kind, flags, name, sub, cls, g: [[x, y, x, y ..], ..] in EXT steps from the north-west corner, a little over the border is usual }] */
export function decodeGround(raw) {
  const R = new Bytes(raw), text = new TextDecoder(), S = []; let n = R.num(); if (n > MAX_HOUSES) throw new Error('pack: too many names'); while (n--) S.push(text.decode(R.part(R.num())));
  n = R.num(); if (n > MAX_HOUSES) throw new Error('pack: too many things'); const out = []; let X = 0, Y = 0, all = 0; const word = () => { const i = R.num(); if (i >= S.length) throw new Error('pack: name'); return S[i]; };
  while (n--) { const kind = R.num(), flags = R.num(); if (kind >= MAPKINDS.length) throw new Error('pack: kind'); const o = { kind, flags, name: flags & NAMED ? word() : '', sub: '', cls: '', g: [] }; if (flags & SUBBED) { o.sub = word(); o.cls = word(); }
    let parts = R.num(); if (parts > MAX_POINTS) throw new Error('pack: outline'); while (parts--) { const c = R.num(); if (c < 1 || c > 200000 || (all += c) > 4e6) throw new Error('pack: outline'); const r = new Array(c * 2); for (let j = 0; j < c; j++) { r[j * 2] = X += R.zig(); r[j * 2 + 1] = Y += R.zig(); } o.g.push(r); } out.push(o); }
  if (!R.end) throw new Error('pack: too long'); return out;
}
/** in the words of layers() in wideworker.js: { layer: [{ p: properties, t: 1 point 2 line 3 area, g: [[x, y ..] in 0..1 of the square] }] }. A street with a name is there twice: in transportation and in transportation_name */
export function asLayers(L) {
  const out = {}, put = (k, v) => (out[k] ||= []).push(v);
  for (const o of L) { const [layer, c, sub, t] = MAPKINDS[o.kind], g = o.g.map((r) => r.map((v) => v / EXT)), p = { class: c };
    if (sub) p.subclass = sub; if (o.flags & SUBBED) { p.subclass = o.sub; p.class = o.cls; } if (o.flags & TUNNEL) p.brunnel = 'tunnel'; else if (o.flags & BRIDGE) p.brunnel = 'bridge'; if (o.flags & TUNNEL) p.layer = -1; if (o.flags & RAMP) p.ramp = 1; if (o.flags & ONEWAY) p.oneway = 1; if (o.flags & INTERMITTENT) p.intermittent = 1;
    if (layer === 'transportation') { put(layer, { p, t, g }); if (o.name) put('transportation_name', { p: { class: p.class, name: o.name }, t, g }); } else { if (o.name) p.name = o.name; put(layer, { p, t, g }); } }
  return out;
}

const TABLE = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ i >>> 1 : i >>> 1; return i; });
export const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
async function unzip(b) {      // never more than MAX_TILE, whatever the file says
  const S = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), L = []; let n = 0; for (;;) { const { done, value } = await S.read(); if (done) break; n += value.length; if (n > MAX_TILE) { S.cancel(); throw new Error('pack: square too big'); } L.push(value); }
  const o = new Uint8Array(n); n = 0; for (const v of L) { o.set(v, n); n += v.length; } return o;
}

/** reads pieces of files below an address. A server that cannot send a piece sends the whole file: that one is kept, the last two at most */
export function fromServer(base) {
  const whole = new Map(), ask = (name, h) => fetch(new URL(name, base), { headers: h, credentials: 'omit' });
  return { async json(name) { const r = await ask(name); if (!r.ok) throw new Error('pack ' + r.status); return r.json(); },
    async piece(name, at, n) { let w = whole.get(name); if (!w) { const r = await ask(name, { Range: `bytes=${at}-${at + n - 1}` }); if (!r.ok) throw new Error('pack ' + r.status); if (r.status === 206) { const b = new Uint8Array(await r.arrayBuffer()); if (b.length !== n) throw new Error('pack: short answer'); return b; } w = new Uint8Array(await r.arrayBuffer()); whole.set(name, w); while (whole.size > 2) whole.delete(whole.keys().next().value); } if (at + n > w.length) throw new Error('pack: cut short'); return w.subarray(at, at + n); } };
}
const SAFE = /^[a-z0-9-]+\.(bin|json)$/;

/* ------------------------------------------------------------- kept on the device: once a city is visited its whole pack is saved, in pieces, so that reading a square never loads a file whole.
 * The cache is not named borderless-..: sw.js deletes those at an update. Pieces are filed under the file's own checksum, so a newer game only fetches the files that changed */
const rest = (ms) => new Promise((r) => setTimeout(r, ms));      // saving never hurries: you are playing meanwhile
const KEPT = 'lt-packs', CHUNK = 256 * 1024, HOME = 'https://packs.local/';
/** the bytes of an answer from `skip` on, handed over in blocks as they come; stops reading after `n` of them. A server that ignores Range sends everything: what is before is thrown away */
async function flow(r, skip, n, put) {
  const R = r.body.getReader(); let done = 0; try { while (done < n) { const q = await R.read(); if (q.done) throw new Error('pack: cut short'); let v = q.value; if (skip) { const k = Math.min(skip, v.length); skip -= k; v = v.subarray(k); } if (v.length > n - done) v = v.subarray(0, n - done); if (v.length) { await put(v, done); done += v.length; } } } finally { R.cancel().catch(() => {}); }
}
/** from(name) for openPack(), with save(): fetches whatever of the city is not on the device yet. Without a cache it only reads the server */
export function onDevice(city, base) {
  let index = null, running = null, whole = false;
  const box = () => (globalThis.caches ? caches.open(KEPT).catch(() => null) : Promise.resolve(null)), read = (c, k) => c?.match(HOME + k).catch(() => null);
  const ask = async (name, from = 0, to = '', wait = 0) => { const q = new AbortController(), t = setTimeout(() => q.abort(), wait || 30000); try { const r = await fetch(new URL(name, base), { headers: from || to ? { Range: `bytes=${from}-${to}` } : {}, priority: wait > 1e5 ? 'low' : 'auto', cache: 'no-store', credentials: 'omit', signal: q.signal }); if (!r.ok) throw new Error('pack ' + r.status); return r; } finally { clearTimeout(t); } };
  const sum = (f) => (/^[0-9a-f]{64}$/.test(f.sha256) ? f.sha256.slice(0, 20) : f.name + '-' + f.bytes), fileOf = (name) => { const f = index?.files.find((q) => q.name === name); if (!f) throw new Error('pack: index'); return f; };
  async function json(name) {
    const c = await box(), done = await read(c, name), next = await read(c, 'next-' + name); let fresh = null;
    try { fresh = await (await ask(name, 0, '', done || next ? 4000 : 20000)).json(); } catch (e) { if (!done && !next) throw e; }
    index = fresh || await (done || next).json(); if (fresh) await c?.put(HOME + 'next-' + name, new Response(JSON.stringify(fresh))).catch(() => {}); return index;
  }
  async function piece(name, at, n) {
    const f = fileOf(name), c = await box(), out = new Uint8Array(n);
    let have = !!c; for (let k = Math.floor(at / CHUNK); have && k * CHUNK < at + n; k++) { const r = await read(c, sum(f) + '/' + k); if (!r) { have = false; break; } const b = await r.blob(), a = Math.max(at, k * CHUNK), e = Math.min(at + n, (k + 1) * CHUNK); out.set(new Uint8Array(await b.slice(a - k * CHUNK, e - k * CHUNK).arrayBuffer()), a - at); }
    if (have) return out; const r = await ask(name, at, at + n - 1); await flow(r, r.status === 206 ? 0 : at, n, (v, i) => out.set(v, i)); return out;
  }
  async function fill(c, f) {
    const key = sum(f), count = Math.ceil(f.bytes / CHUNK); let k = 0; while (k < count && await read(c, key + '/' + k)) k++; if (k === count) return false;
    const from = k * CHUNK, r = await ask(f.name, from, f.bytes - 1, 3e5); let b = new Uint8Array(Math.min(CHUNK, f.bytes - from)), used = 0;
    await flow(r, r.status === 206 ? 0 : from, f.bytes - from, async (v) => { while (v.length) { const m = Math.min(v.length, b.length - used); b.set(v.subarray(0, m), used); used += m; v = v.subarray(m); if (used === b.length) { await c.put(HOME + key + '/' + k, new Response(b)); await rest(25); k++; used = 0; if (k < count) b = new Uint8Array(Math.min(CHUNK, f.bytes - k * CHUNK)); } } });
    return true;
  }
  /** every square is read back from the device and compared with its checksum; only then the city counts as saved and older files go */
  async function check(c) {
    for (const [f, o, n, s] of [...Object.values(index.tiles), ...Object.values(index.map?.tiles || {})]) { const F = index.files[f]; if (F && (await rest(4), crc(await piece(F.name, o, n)) !== s)) { await forget(c, sum(F)); throw new Error('pack: saved file is damaged'); } }
  }
  const forget = async (c, key) => { for (const q of await c.keys()) if (q.url.startsWith(HOME + key + '/')) await c.delete(q); };
  async function all() {
    const c = await box(); if (!c || !index) return false; if (whole) return true;
    const name = city + '.json', was = await read(c, name), old = was ? await was.json() : null, had = new Set(old?.files.map(sum)), now = new Set(index.files.map(sum)); let fetched = false;
    for (const f of index.files) fetched = await fill(c, f) || fetched; if (fetched || index.files.some((f) => !had.has(sum(f)))) await check(c);
    await c.put(HOME + name, new Response(JSON.stringify(index))); await c.delete(HOME + 'next-' + name); whole = true; for (const key of had) if (!now.has(key)) await forget(c, key); return true;
  }
  /** -> true once the whole city is on the device. One download at a time; after a failure (no network, no room) it may be asked again a minute later */
  let failed = 0; const save = () => (running ||= Date.now() - failed < 60000 ? null : all().catch(() => { failed = Date.now(); return false; }).finally(() => { running = null; }));
  return { json, piece, save };
}
/** from: fromServer(address), or anything with the same json(name) and piece(name, at, bytes), such as files on the device. -> { index, has(x, y), houses(x, y) } */
export async function openPack(city, from) {
  const index = await from.json(city + '.json'); if (index?.format !== 'borderless-city-pack' || index.version !== VERSION || index.z !== Z || index.unit !== UNIT) throw new Error('pack: another version'); if (!Array.isArray(index.files) || !index.files.every((f) => SAFE.test(f.name) && f.bytes > 0 && f.bytes <= 16 * 2 ** 20)) throw new Error('pack: index');
  const at = (x, y) => (Object.hasOwn(index.tiles, x + '/' + y) ? index.tiles[x + '/' + y] : null);
  const open = async (t) => { const [f, o, n, sum] = t, F = index.files[f]; if (!F || !(o >= 0) || !(n > 0) || o + n > F.bytes) throw new Error('pack: index'); const b = await from.piece(F.name, o, n); if (crc(b) !== sum) throw new Error('pack: damaged'); return unzip(b); };
  const ground = (x, y) => (index.map && Object.hasOwn(index.map.tiles, x + '/' + y) ? index.map.tiles[x + '/' + y] : null);
  return { index, has: (x, y) => !!at(x, y), async houses(x, y) { const t = at(x, y); return t ? decode(await open(t), x, y) : null; },
    hasMap: (x, y) => !!ground(x, y), async map(x, y) { const t = ground(x, y); return t ? asLayers(decodeGround(await open(t))) : null; },
    /** quarters, villages and towns of the whole city, for the search: [{ n, lat, lon, c }], as names() in wideworker.js gives them */
    quarters: () => (index.map?.quarters || []).map(([n, c, lat, lon]) => ({ n, lat, lon, c })) };
}
const two = (v) => '#' + v.toString(16).padStart(6, '0');
/** in the words of housesOf() in wideworker.js: rings in parts of the square, height, where it begins, colour; and what the open map does not say. Houses drawn by their parts are left out */
export const forStreamer = (L) => L.filter((o) => !o.covered).map((o) => ({ g: o.rings.map((r) => r.map((v) => v / UNIT)), h: o.h, lo: o.lo, tint: o.wall < 0 ? 0 : two(o.wall), use: USE5[o.use], what: USES[o.use], roof: ROOFS[o.roof], floors: o.floors, year: o.year, style: o.style, top: o.top < 0 ? 0 : two(o.top), seed: o.seed, known: o.known }));
